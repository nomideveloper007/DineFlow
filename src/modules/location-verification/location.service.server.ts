import { AuthorizationError, ValidationError } from "@/lib/errors/app-error";
import { enforceRateLimit, getClientIdentifier } from "@/lib/security/rate-limit.server";
import { parseWithSchema } from "@/lib/validation/parse";
import {
  supabaseGuestSessionRepository,
  type GuestSessionRepository,
} from "@/modules/guest-sessions/guest-session.repository.server";
import {
  getActiveGuestSessionContext,
  toPublicGuestSessionView,
} from "@/modules/guest-sessions/guest-session.service.server";
import { evaluateGeofence } from "@/modules/security/geofence";
import {
  assessSessionRisk,
  POOR_GPS_ACCURACY_THRESHOLD_M,
} from "@/modules/security/risk-assessment.server";
import { hashClientValue } from "@/modules/security/session-cookie.server";
import type { GpsCheckStatus } from "@/types/domain";
import { verifyLocationSchema } from "./location.schema";
import type { LocationVerificationResult } from "./location.types";

export interface LocationVerificationDeps {
  sessionRepo?: GuestSessionRepository | undefined;
  now?: (() => Date) | undefined;
}

export async function verifyGuestLocation(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: LocationVerificationDeps = {},
): Promise<LocationVerificationResult> {
  const sessionRepo = deps.sessionRepo ?? supabaseGuestSessionRepository;
  const now = deps.now ? deps.now() : new Date();

  const session = await getActiveGuestSessionContext(request, { sessionRepo, now: () => now });

  if (session.status === "expired") {
    throw new ValidationError("Your table session has expired. Please scan the QR code again.");
  }
  if (session.status === "revoked") {
    throw new AuthorizationError("This table session has been revoked by restaurant staff.");
  }
  if (session.status === "rejected") {
    throw new AuthorizationError("This table session was rejected by restaurant staff.");
  }

  enforceRateLimit({
    bucket: "guest:verify-location",
    key: session.id,
    limit: 10,
    windowMs: 60_000,
    nowMs: now.getTime(),
  });

  const input = parseWithSchema(verifyLocationSchema, rawInput);
  const clientId = getClientIdentifier(request);
  const ipHash = hashClientValue(clientId);
  const fifteenMinAgoIso = new Date(now.getTime() - 15 * 60_000).toISOString();

  let gpsStatus: GpsCheckStatus;
  let latitude: number | null = null;
  let longitude: number | null = null;
  let accuracyM: number | null = null;
  let distanceM: number | null = null;

  if (input.outcome === "coordinates") {
    latitude = input.latitude;
    longitude = input.longitude;
    accuracyM = input.accuracyM;

    const geo = evaluateGeofence(
      { latitude: session.branchLatitude, longitude: session.branchLongitude },
      { latitude, longitude },
      session.branchGeofenceRadiusM,
    );
    distanceM = geo.distanceMeters;

    if (!geo.withinGeofence) {
      gpsStatus = "outside_geofence";
    } else if (accuracyM > POOR_GPS_ACCURACY_THRESHOLD_M) {
      gpsStatus = "poor_accuracy";
    } else {
      gpsStatus = "ok";
    }
  } else {
    gpsStatus = input.outcome;
  }

  const [attempts, recentSessionsFromIp, activeSessionsOnTable, recentInvalidQrScansFromIp] =
    await Promise.all([
      sessionRepo.countVerificationAttempts(session.id),
      ipHash ? sessionRepo.countRecentSessionsFromIp(ipHash, fifteenMinAgoIso) : Promise.resolve(0),
      sessionRepo.countActiveSessionsOnTable(session.tableId, now.toISOString(), session.id),
      ipHash
        ? sessionRepo.countRecentInvalidQrScansFromIp(ipHash, fifteenMinAgoIso)
        : Promise.resolve(0),
    ]);

  const risk = assessSessionRisk({
    gpsStatus,
    distanceMeters: distanceM,
    geofenceRadiusM: session.branchGeofenceRadiusM,
    accuracyMeters: accuracyM,
    previousFailedAttempts: attempts.failed,
    recentSessionsFromIp,
    activeSessionsOnTable,
    recentInvalidQrScansFromIp,
  });

  const nextStatus = risk.outcome === "verified" ? "active" : ("pending_staff_approval" as const);
  const nextVerificationStatus = risk.outcome === "verified" ? "verified" : ("failed" as const);

  await sessionRepo.recordVerificationAttempt({
    restaurantId: session.restaurantId,
    branchId: session.branchId,
    sessionId: session.id,
    attemptNumber: attempts.total + 1,
    latitude,
    longitude,
    accuracyM,
    distanceM,
    geofenceRadiusM: session.branchGeofenceRadiusM,
    gpsStatus,
    result: risk.outcome,
    riskScore: risk.riskScore,
    riskReasons: risk.riskReasons,
    metadata:
      input.outcome !== "coordinates" && input.errorMessage
        ? { errorMessage: input.errorMessage }
        : {},
  });

  const updated = await sessionRepo.updateAfterVerification({
    sessionId: session.id,
    status: nextStatus,
    verificationStatus: nextVerificationStatus,
    riskScore: risk.riskScore,
    riskReasons: risk.riskReasons,
  });

  await sessionRepo.recordTableSessionEvent({
    restaurantId: session.restaurantId,
    branchId: session.branchId,
    tableId: session.tableId,
    sessionId: session.id,
    eventType:
      risk.outcome === "verified" ? "session.verified" : "session.flagged_for_staff_approval",
    metadata: {
      gps_status: gpsStatus,
      distance_m: distanceM,
      accuracy_m: accuracyM,
      risk_score: risk.riskScore,
    },
  });

  if (risk.outcome !== "verified") {
    await sessionRepo.recordSecurityEvent({
      restaurantId: session.restaurantId,
      branchId: session.branchId,
      tableId: session.tableId,
      sessionId: session.id,
      eventType: "session.suspicious_verification",
      severity: risk.riskScore >= 70 ? "high" : "medium",
      ipHash,
      metadata: {
        gps_status: gpsStatus,
        distance_m: distanceM,
        accuracy_m: accuracyM,
        risk_score: risk.riskScore,
        risk_reasons: risk.riskReasons,
      },
    });
  }

  return {
    session: toPublicGuestSessionView(updated),
    gpsStatus,
    distanceMeters: distanceM,
    geofenceRadiusM: session.branchGeofenceRadiusM,
    accuracyMeters: accuracyM,
    outcome: risk.outcome,
    riskScore: risk.riskScore,
    riskReasons: risk.riskReasons,
  };
}
