import { AuthenticationError, ValidationError } from "@/lib/errors/app-error";
import { enforceRateLimit, getClientIdentifier } from "@/lib/security/rate-limit.server";
import { parseWithSchema } from "@/lib/validation/parse";
import { supabaseQrRepository, type QrRepository } from "@/modules/qr-codes/qr.repository.server";
import { validateQrToken } from "@/modules/qr-codes/qr.service.server";
import {
  buildGuestSessionSetCookieHeader,
  DEFAULT_GUEST_SESSION_TTL_MINUTES,
  extractGuestSessionCookie,
  generateGuestSessionToken,
  hashClientValue,
  hashOpaqueToken,
} from "@/modules/security/session-cookie.server";
import {
  supabaseGuestSessionRepository,
  type GuestSessionRepository,
} from "./guest-session.repository.server";
import { scanQrRequestSchema } from "./guest-session.schema";
import type {
  GuestSessionContext,
  PublicGuestSessionView,
  ScanQrSessionResult,
} from "./guest-session.types";

export interface GuestSessionServiceDeps {
  qrRepo?: QrRepository | undefined;
  sessionRepo?: GuestSessionRepository | undefined;
  now?: (() => Date) | undefined;
}

export function toPublicGuestSessionView(session: GuestSessionContext): PublicGuestSessionView {
  return {
    sessionId: session.id,
    status: session.status,
    verificationStatus: session.verificationStatus,
    riskReasons: session.riskReasons,
    expiresAt: session.expiresAt,
    decisionNote: session.decisionNote,
    restaurant: {
      name: session.restaurantName,
      slug: session.restaurantSlug,
      logoUrl: session.restaurantLogoUrl ?? null,
      orderingEnabled: session.restaurantOrderingEnabled ?? true,
      taxRatePercent: session.restaurantTaxRatePercent ?? 0,
      serviceChargePercent: session.restaurantServiceChargePercent ?? 0,
    },
    branch: {
      name: session.branchName,
      address: session.branchAddress,
      geofenceRadiusM: session.branchGeofenceRadiusM,
      timezone: session.branchTimezone,
      orderingEnabled: session.branchOrderingEnabled ?? true,
    },
    table: {
      tableNumber: session.tableNumber,
      displayName: session.tableDisplayName,
      capacity: session.tableCapacity,
    },
  };
}

export async function startGuestSessionFromQr(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: GuestSessionServiceDeps = {},
): Promise<ScanQrSessionResult> {
  const qrRepo = deps.qrRepo ?? supabaseQrRepository;
  const sessionRepo = deps.sessionRepo ?? supabaseGuestSessionRepository;
  const now = deps.now ? deps.now() : new Date();

  const clientId = getClientIdentifier(request);
  const ipHash = hashClientValue(clientId);

  enforceRateLimit({
    bucket: "guest:qr-scan",
    key: clientId,
    limit: 25,
    windowMs: 60_000,
    nowMs: now.getTime(),
  });

  const input = parseWithSchema(scanQrRequestSchema, rawInput);
  const validation = await validateQrToken(input.token, { qrRepo, now: () => now });

  if (!validation.valid) {
    await sessionRepo.recordSecurityEvent({
      restaurantId: validation.qr?.restaurantId ?? null,
      branchId: validation.qr?.branchId ?? null,
      tableId: validation.qr?.tableId ?? null,
      eventType: "qr.invalid_scan",
      severity: validation.reason === "invalid_token" ? "medium" : "low",
      ipHash,
      metadata: { reason: validation.reason },
    });
    throw new ValidationError(validation.message);
  }

  const { qr } = validation;

  // Duplicate session request protection: reuse an existing unexpired session for the same table & QR token
  const existingCookieToken = extractGuestSessionCookie(request);
  if (existingCookieToken) {
    try {
      const existingHash = hashOpaqueToken(existingCookieToken, "Session token");
      const existing = await sessionRepo.findBySessionTokenHash(existingHash);
      if (
        existing &&
        existing.tableId === qr.tableId &&
        existing.qrTokenId === qr.id &&
        new Date(existing.expiresAt).getTime() > now.getTime() &&
        ["pending_verification", "active", "pending_staff_approval"].includes(existing.status)
      ) {
        await sessionRepo.touchActivity(existing.id);
        return {
          session: toPublicGuestSessionView(existing),
          reusedExistingSession: true,
        };
      }
    } catch {
      // Ignore malformed stale cookie and issue a fresh session
    }
  }

  const { rawToken, tokenHash, expiresAt, maxAgeSeconds } = generateGuestSessionToken(
    DEFAULT_GUEST_SESSION_TTL_MINUTES,
    now,
  );
  const userAgent = request?.headers.get("user-agent")?.slice(0, 300) ?? null;
  const clientFingerprintHash = hashClientValue(input.clientFingerprint);

  const created = await sessionRepo.createSession({
    restaurantId: qr.restaurantId,
    branchId: qr.branchId,
    tableId: qr.tableId,
    qrTokenId: qr.id,
    sessionTokenHash: tokenHash,
    clientFingerprintHash,
    ipHash,
    userAgent,
    expiresAt,
  });

  await sessionRepo.recordTableSessionEvent({
    restaurantId: qr.restaurantId,
    branchId: qr.branchId,
    tableId: qr.tableId,
    sessionId: created.id,
    eventType: "session.created",
    metadata: { qr_token_id: qr.id },
  });

  const setCookieHeader = buildGuestSessionSetCookieHeader(rawToken, maxAgeSeconds, request);

  return {
    session: toPublicGuestSessionView(created),
    reusedExistingSession: false,
    setCookieHeader,
  };
}

export async function getActiveGuestSessionContext(
  request: Request | null | undefined,
  deps: Pick<GuestSessionServiceDeps, "sessionRepo" | "now"> = {},
): Promise<GuestSessionContext> {
  const sessionRepo = deps.sessionRepo ?? supabaseGuestSessionRepository;
  const now = deps.now ? deps.now() : new Date();

  const rawToken = extractGuestSessionCookie(request);
  if (!rawToken) {
    throw new AuthenticationError("No active table session found. Please scan the table QR code.");
  }

  let tokenHash: string;
  try {
    tokenHash = hashOpaqueToken(rawToken, "Session token");
  } catch {
    throw new AuthenticationError("Invalid table session. Please scan the table QR code again.");
  }

  const session = await sessionRepo.findBySessionTokenHash(tokenHash);
  if (!session) {
    throw new AuthenticationError("Table session not found. Please scan the table QR code again.");
  }

  if (
    new Date(session.expiresAt).getTime() <= now.getTime() &&
    ["pending_verification", "active", "pending_staff_approval"].includes(session.status)
  ) {
    await sessionRepo.markExpired(session.id);
    return {
      ...session,
      status: "expired",
    };
  }

  return session;
}

export async function getPublicGuestSession(
  request: Request | null | undefined,
  deps: Pick<GuestSessionServiceDeps, "sessionRepo" | "now"> = {},
): Promise<PublicGuestSessionView> {
  const session = await getActiveGuestSessionContext(request, deps);
  return toPublicGuestSessionView(session);
}
