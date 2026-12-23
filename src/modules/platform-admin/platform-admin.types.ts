import type { AuditLogEntry, RestaurantRole, RestaurantStatus } from "@/types/domain";

export interface PlatformDashboardMetrics {
  totalRestaurants: number;
  activeRestaurants: number;
  suspendedRestaurants: number;
  pendingRestaurants: number;
  inactiveRestaurants: number;
  totalBranches: number;
  trialSubscriptions: number;
  activeSubscriptions: number;
  pastDueSubscriptions: number;
  expiredSubscriptions: number;
  pendingPaymentVerifications: number;
  monthlyRecurringRevenuePkr: number;
  recentActivity: Array<
    AuditLogEntry & {
      restaurantName: string | null;
      actorName: string | null;
    }
  >;
  recentRestaurants: Array<{
    id: string;
    name: string;
    slug: string;
    email: string;
    status: RestaurantStatus;
    branchCount: number;
    createdAt: string;
  }>;
}

export interface PlatformUserOverviewItem {
  userId: string;
  fullName: string;
  phone: string | null;
  createdAt: string;
  isPlatformAdmin: boolean;
  memberships: Array<{
    restaurantId: string;
    restaurantName: string;
    restaurantSlug: string;
    role: RestaurantRole;
    status: string;
  }>;
}
