import type { GpsCheckStatus } from "@/types/domain";

export const POOR_GPS_ACCURACY_THRESHOLD_M = 150;
export const VERY_POOR_GPS_ACCURACY_THRESHOLD_M = 500;
export const STAFF_APPROVAL_RISK_THRESHOLD = 40;
export const MAX_RECENT_IP_SESSIONS_THRESHOLD = 4;
export const MAX_CONFLICTING_TABLE_SESSIONS_THRESHOLD = 3;
export const MAX_FAILED_ATTEMPTS_THRESHOLD = 2;

export interface RiskAssessmentInput {
  gpsStatus: GpsCheckStatus;
  distanceMeters: number | null;
  geofenceRadiusM: number;
  accuracyMeters: number | null;
  previousFailedAttempts: number;
  recentSessionsFromIp: number;
  activeSessionsOnTable: number;
  recentInvalidQrScansFromIp: number;
}

export interface RiskAssessmentResult {
  riskScore: number;
  riskReasons: string[];
  outcome: "verified" | "pending_staff_approval" | "failed";
}

/**
 * Evaluates session risk using server-side telemetry only.
 * Browser GPS is never treated as cryptographic proof of physical presence;
 * suspicious signals route the session to staff approval rather than blindly trusting GPS.
 */
export function assessSessionRisk(input: RiskAssessmentInput): RiskAssessmentResult {
  let score = 0;
  const reasons: string[] = [];

  if (input.gpsStatus === "outside_geofence") {
    score += 55;
    const dist = input.distanceMeters !== null ? `${Math.round(input.distanceMeters)}m` : "unknown";
    reasons.push(
      `GPS coordinates are outside the ${input.geofenceRadiusM}m branch geofence (${dist} away).`,
    );
  } else if (input.gpsStatus === "permission_denied") {
    score += 50;
    reasons.push("Customer denied browser location permission.");
  } else if (input.gpsStatus === "position_unavailable") {
    score += 45;
    reasons.push("Device location was unavailable during verification.");
  } else if (input.gpsStatus === "timeout") {
    score += 45;
    reasons.push("Location verification timed out before acquiring coordinates.");
  } else if (input.gpsStatus === "poor_accuracy") {
    score += 45;
    const acc = input.accuracyMeters !== null ? `${Math.round(input.accuracyMeters)}m` : "unknown";
    reasons.push(
      `GPS accuracy is too poor (${acc} error radius exceeds ${POOR_GPS_ACCURACY_THRESHOLD_M}m threshold).`,
    );
  }

  if (
    input.accuracyMeters !== null &&
    input.accuracyMeters > VERY_POOR_GPS_ACCURACY_THRESHOLD_M &&
    input.gpsStatus !== "poor_accuracy"
  ) {
    score += 20;
    reasons.push(`Extremely low GPS precision (${Math.round(input.accuracyMeters)}m).`);
  }

  if (input.previousFailedAttempts >= MAX_FAILED_ATTEMPTS_THRESHOLD) {
    score += 25;
    reasons.push(
      `Repeated verification failures (${input.previousFailedAttempts} previous failed attempts).`,
    );
  }

  if (input.recentSessionsFromIp >= MAX_RECENT_IP_SESSIONS_THRESHOLD) {
    score += 30;
    reasons.push(
      `Unusual session creation velocity from the same network (${input.recentSessionsFromIp} recent sessions).`,
    );
  }

  if (input.activeSessionsOnTable >= MAX_CONFLICTING_TABLE_SESSIONS_THRESHOLD) {
    score += 25;
    reasons.push(
      `Conflicting concurrent session activity detected on this table (${input.activeSessionsOnTable} active sessions).`,
    );
  }

  if (input.recentInvalidQrScansFromIp >= 3) {
    score += 30;
    reasons.push(
      `Suspected QR token probing (${input.recentInvalidQrScansFromIp} recent invalid QR scans from this source).`,
    );
  }

  const clampedScore = Math.min(100, Math.max(0, score));

  if (clampedScore >= STAFF_APPROVAL_RISK_THRESHOLD) {
    return {
      riskScore: clampedScore,
      riskReasons: reasons,
      outcome: "pending_staff_approval",
    };
  }

  return {
    riskScore: clampedScore,
    riskReasons: reasons,
    outcome: "verified",
  };
}
