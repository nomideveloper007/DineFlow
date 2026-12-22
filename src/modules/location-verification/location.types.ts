import type { GpsCheckStatus } from "@/types/domain";
import type { PublicGuestSessionView } from "@/modules/guest-sessions/guest-session.types";

export interface LocationVerificationResult {
  session: PublicGuestSessionView;
  gpsStatus: GpsCheckStatus;
  distanceMeters: number | null;
  geofenceRadiusM: number;
  accuracyMeters: number | null;
  outcome: "verified" | "pending_staff_approval" | "failed";
  riskScore: number;
  riskReasons: string[];
}
