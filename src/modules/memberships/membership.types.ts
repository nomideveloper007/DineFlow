import type { AuditLogEntry, RestaurantMembership, RestaurantRole } from "@/types/domain";

export interface RestaurantMemberDetail {
  id: string;
  userId: string;
  restaurantId: string;
  role: RestaurantRole;
  status: "active" | "inactive";
  createdAt: string;
  fullName: string;
  phone: string | null;
}

export interface OwnerWorkspaceOverview {
  membership: RestaurantMembership;
  totalBranches: number;
  activeBranches: number;
  inactiveBranches: number;
  totalMembers: number;
  pendingInvitations: number;
  recentBranches: Array<{
    id: string;
    name: string;
    address: string | null;
    timezone: string;
    geofenceRadiusM: number;
    latitude: number;
    longitude: number;
    status: "active" | "inactive";
    createdAt: string;
  }>;
  recentActivity: AuditLogEntry[];
}
