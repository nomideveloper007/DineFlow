import type {
  MembershipStatus,
  OrderStatus,
  RestaurantRole,
  StaffRole,
} from "@/types/domain";

export interface StaffCapabilities {
  canAccessOwnerDashboard: boolean;
  canManageStaff: boolean;
  canAccessAnalytics: boolean;
  canViewAssignedTables: boolean;
  canMarkOrderServed: boolean;
  canViewKitchenOrders: boolean;
  canUpdateKitchenPrep: boolean;
  canCancelKitchenOrders: boolean;
  canCollectCashPayments: boolean;
  isKitchenPortalRole: boolean;
  isWaiterPortalRole: boolean;
}

export interface StaffRecordView {
  id: string;
  restaurantId: string;
  userId: string;
  fullName: string;
  email: string;
  staffRole: StaffRole;
  membershipRole: RestaurantRole;
  status: MembershipStatus;
  mustChangePassword: boolean;
  branchIds: string[];
  branchNames: string[];
  assignedTableIds: string[];
  assignedTableNumbers: string[];
  createdAt: string;
  updatedAt: string;
}

export interface TableAssignmentSlotView {
  tableId: string;
  branchId: string;
  branchName: string;
  tableNumber: string;
  displayName: string;
  capacity: number;
  status: "active" | "inactive";
  assignedStaffId: string | null;
  assignedStaffName: string | null;
  assignedStaffRole: StaffRole | null;
  assignedAt: string | null;
}

export interface StaffInvitationView {
  id: string;
  restaurantId: string;
  branchId: string;
  branchName: string;
  email: string;
  staffRole: StaffRole;
  status: "pending" | "accepted" | "revoked" | "expired";
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface CreateStaffInvitationResult {
  invitation: StaffInvitationView;
  inviteUrl: string;
}

export interface StaffInvitationValidationView {
  valid: boolean;
  reason?: "invalid" | "expired" | "revoked" | "accepted" | undefined;
  message: string;
  invitation?: {
    restaurantId: string;
    restaurantName: string;
    branchId: string;
    branchName: string;
    email: string;
    staffRole: StaffRole;
    expiresAt: string;
  } | undefined;
}

export interface StaffActivityLogView {
  id: string;
  restaurantId: string;
  branchId: string | null;
  staffId: string | null;
  actorId: string | null;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, string | number | boolean | null>;
  createdAt: string;
}

export interface WaiterOrderSummaryView {
  id: string;
  orderNumber: string;
  tableId: string;
  tableNumber: string;
  status: OrderStatus;
  totalAmount: number;
  placedAt: string;
  itemsSummary: string[];
}

export interface WaiterDashboardPayload {
  staff: StaffRecordView;
  restaurantName: string;
  restaurantSlug: string;
  branchNames: string[];
  assignedTables: TableAssignmentSlotView[];
  activeOrders: WaiterOrderSummaryView[];
  readyToServeCount: number;
}

export interface KitchenPortalContext {
  restaurantId: string;
  restaurantName: string;
  restaurantSlug: string;
  restaurantStatus: string;
  staffRole: StaffRole | "owner" | "manager";
  branchIds: string[];
  branchNames: string[];
  capabilities: StaffCapabilities;
}
