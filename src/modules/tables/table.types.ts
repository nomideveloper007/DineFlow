import type { CustomerSessionStatus, QrTokenStatus, TableStatus } from "@/types/domain";

export interface TableRecord {
  id: string;
  restaurantId: string;
  branchId: string;
  tableNumber: string;
  displayName: string;
  capacity: number;
  status: TableStatus;
  createdAt: string;
  updatedAt: string;
}

export interface TableQrSummary {
  id: string;
  status: QrTokenStatus;
  expiresAt: string | null;
  createdAt: string;
}

export interface TableActiveSessionSummary {
  id: string;
  status: CustomerSessionStatus;
  verificationStatus: string;
  riskScore: number;
  createdAt: string;
  expiresAt: string;
}

export interface TableWithStatus extends TableRecord {
  activeQr: TableQrSummary | null;
  activeSessionCount: number;
  pendingApprovalCount: number;
  latestSession: TableActiveSessionSummary | null;
}

export interface RestaurantTableOverview {
  totalTables: number;
  activeTables: number;
  inactiveTables: number;
  tablesWithActiveQr: number;
  tablesWithoutQr: number;
  pendingStaffApprovals: number;
  activeGuestSessions: number;
}
