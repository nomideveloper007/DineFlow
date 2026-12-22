import {
  requireBranchAccess,
  requireCurrentUser,
  supabaseAuthorizationRepository,
  type AuthorizationRepository,
} from "@/lib/authorization/authorization.server";
import { NotFoundError, ValidationError } from "@/lib/errors/app-error";
import { enforceRateLimit } from "@/lib/security/rate-limit.server";
import { parseWithSchema } from "@/lib/validation/parse";
import { generateQrToken, hashOpaqueToken } from "@/modules/security/session-cookie.server";
import {
  supabaseTableRepository,
  type TableRepository,
} from "@/modules/tables/table.repository.server";
import { supabaseQrRepository, type QrRepository } from "./qr.repository.server";
import { generateQrSchema, revokeQrSchema, validateQrTokenSchema } from "./qr.schema";
import type { GeneratedQrResult, QrValidationResult } from "./qr.types";

export interface QrServiceDeps {
  authRepo?: AuthorizationRepository | undefined;
  tableRepo?: TableRepository | undefined;
  qrRepo?: QrRepository | undefined;
  now?: (() => Date) | undefined;
}

function resolveScanBaseUrl(request?: Request | null): string {
  const configured = process.env["APP_URL"]?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  if (request?.url) {
    try {
      return new URL(request.url).origin;
    } catch {
      // ignore malformed url
    }
  }
  return "http://localhost:5173";
}

export async function generateOrRegenerateTableQr(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: QrServiceDeps = {},
): Promise<GeneratedQrResult> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const tableRepo = deps.tableRepo ?? supabaseTableRepository;
  const qrRepo = deps.qrRepo ?? supabaseQrRepository;
  const now = deps.now ? deps.now() : new Date();

  const { user } = await requireCurrentUser(request, authRepo);
  enforceRateLimit({
    bucket: "qr:generate",
    key: user.id,
    limit: 30,
    windowMs: 60_000,
    nowMs: now.getTime(),
  });

  const input = parseWithSchema(generateQrSchema, rawInput);
  const table = await tableRepo.findById(input.tableId);
  if (!table) {
    throw new NotFoundError("Table not found.");
  }

  await requireBranchAccess(user.id, table.branchId, ["owner", "manager"], authRepo);

  const { rawToken, tokenHash } = generateQrToken();
  const expiresAt = input.expiresInDays
    ? new Date(now.getTime() + input.expiresInDays * 24 * 60 * 60 * 1000).toISOString()
    : null;

  const created = await qrRepo.regenerateAtomic({
    actorId: user.id,
    tableId: table.id,
    tokenHash,
    expiresAt,
  });

  const scanPath = `/scan/${rawToken}`;
  const scanUrl = `${resolveScanBaseUrl(request)}${scanPath}`;

  return {
    qrTokenId: created.qrTokenId,
    tableId: created.tableId,
    branchId: created.branchId,
    restaurantId: created.restaurantId,
    status: "active",
    expiresAt,
    revokedPreviousCount: created.revokedPreviousCount,
    rawToken,
    scanPath,
    scanUrl,
  };
}

export async function revokeTableQr(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: QrServiceDeps = {},
): Promise<{ qrTokenId: string; revoked: true }> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const qrRepo = deps.qrRepo ?? supabaseQrRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(revokeQrSchema, rawInput);

  const existing = await qrRepo.findById(input.qrTokenId);
  if (!existing) {
    throw new NotFoundError("QR token not found.");
  }
  if (existing.status !== "active") {
    throw new ValidationError(`QR token is already ${existing.status}.`);
  }

  await requireBranchAccess(user.id, existing.branchId, ["owner", "manager"], authRepo);
  await qrRepo.revoke(existing.id, user.id);

  return {
    qrTokenId: existing.id,
    revoked: true,
  };
}

export async function validateQrToken(
  rawToken: string,
  deps: Pick<QrServiceDeps, "qrRepo" | "now"> = {},
): Promise<QrValidationResult> {
  const qrRepo = deps.qrRepo ?? supabaseQrRepository;
  const now = deps.now ? deps.now() : new Date();

  const parsed = validateQrTokenSchema.safeParse({ token: rawToken });
  if (!parsed.success) {
    return {
      valid: false,
      reason: "invalid_token",
      message: "This QR code is invalid or unrecognized.",
    };
  }

  let tokenHash: string;
  try {
    tokenHash = hashOpaqueToken(parsed.data.token, "QR token");
  } catch {
    return {
      valid: false,
      reason: "invalid_token",
      message: "This QR code is invalid or unrecognized.",
    };
  }

  const record = await qrRepo.findLookupByTokenHash(tokenHash);
  if (!record) {
    return {
      valid: false,
      reason: "invalid_token",
      message: "This QR code is invalid or no longer exists.",
    };
  }

  if (record.status === "revoked") {
    return {
      valid: false,
      reason: "revoked",
      message:
        "This table QR code has been replaced or revoked. Please scan the latest QR code on your table.",
      qr: record,
    };
  }

  if (
    record.status === "expired" ||
    (record.expiresAt && new Date(record.expiresAt).getTime() <= now.getTime())
  ) {
    if (record.status === "active") {
      await qrRepo.markExpired(record.id);
    }
    return {
      valid: false,
      reason: "expired",
      message: "This table QR code has expired. Please ask a staff member for assistance.",
      qr: record,
    };
  }

  if (record.restaurant.status !== "active") {
    return {
      valid: false,
      reason: "restaurant_inactive",
      message: "This restaurant is currently unavailable for table sessions.",
      qr: record,
    };
  }

  if (record.branch.status !== "active") {
    return {
      valid: false,
      reason: "branch_inactive",
      message: "This restaurant branch is currently inactive.",
      qr: record,
    };
  }

  if (record.table.status !== "active") {
    return {
      valid: false,
      reason: "table_inactive",
      message: "This table is currently deactivated. Please ask a staff member for assistance.",
      qr: record,
    };
  }

  return {
    valid: true,
    qr: record,
  };
}
