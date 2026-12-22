import type {
  CustomerSessionStatus,
  GpsCheckStatus,
  SessionVerificationStatus,
} from "@/types/domain";

export interface SessionVerificationHistoryItem {
  id: string;
  attemptNumber: number;
  latitude: number | null;
  longitude: number | null;
  accuracyM: number | null;
  distanceM: number | null;
  geofenceRadiusM: number;
  gpsStatus: GpsCheckStatus;
  result: "verified" | "pending_staff_approval" | "failed";
  riskScore: number;
  riskReasons: string[];
  createdAt: string;
}

export interface StaffSessionReviewItem {
  id: string;
  restaurantId: string;
  branchId: string;
  branchName: string;
  tableId: string;
  tableNumber: string;
  tableDisplayName: string;
  status: CustomerSessionStatus;
  verificationStatus: SessionVerificationStatus;
  riskScore: number;
  riskReasons: string[];
  decisionNote: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  rejectedBy: string | null;
  rejectedAt: string | null;
  expiresAt: string;
  createdAt: string;
  lastActivityAt: string;
  verifications: SessionVerificationHistoryItem[];
}

export interface StaffDecisionResult {
  sessionId: string;
  status: CustomerSessionStatus;
  verificationStatus: SessionVerificationStatus;
}
