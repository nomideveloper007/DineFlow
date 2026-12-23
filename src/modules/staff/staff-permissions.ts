import type { RestaurantRole, StaffRole } from "@/types/domain";
import type { StaffCapabilities } from "./staff.types";

export function mapStaffRoleToMembershipRole(staffRole: StaffRole): RestaurantRole {
  switch (staffRole) {
    case "restaurant_manager":
      return "manager";
    case "kitchen_staff":
    case "kitchen_manager":
      return "kitchen";
    case "waiter":
    case "floor_staff":
    case "cashier":
      return "staff";
  }
}

export function getStaffCapabilities(staffRole: StaffRole): StaffCapabilities {
  switch (staffRole) {
    case "waiter":
    case "floor_staff":
      return {
        canAccessOwnerDashboard: false,
        canManageStaff: false,
        canAccessAnalytics: false,
        canViewAssignedTables: true,
        canMarkOrderServed: true,
        canViewKitchenOrders: false,
        canUpdateKitchenPrep: false,
        canCancelKitchenOrders: false,
        canCollectCashPayments: false,
        isKitchenPortalRole: false,
        isWaiterPortalRole: true,
      };
    case "kitchen_staff":
      return {
        canAccessOwnerDashboard: false,
        canManageStaff: false,
        canAccessAnalytics: false,
        canViewAssignedTables: false,
        canMarkOrderServed: false,
        canViewKitchenOrders: true,
        canUpdateKitchenPrep: true,
        canCancelKitchenOrders: false,
        canCollectCashPayments: false,
        isKitchenPortalRole: true,
        isWaiterPortalRole: false,
      };
    case "kitchen_manager":
      return {
        canAccessOwnerDashboard: false,
        canManageStaff: false,
        canAccessAnalytics: false,
        canViewAssignedTables: false,
        canMarkOrderServed: false,
        canViewKitchenOrders: true,
        canUpdateKitchenPrep: true,
        canCancelKitchenOrders: true,
        canCollectCashPayments: false,
        isKitchenPortalRole: true,
        isWaiterPortalRole: false,
      };
    case "cashier":
      return {
        canAccessOwnerDashboard: false,
        canManageStaff: false,
        canAccessAnalytics: false,
        canViewAssignedTables: true,
        canMarkOrderServed: true,
        canViewKitchenOrders: false,
        canUpdateKitchenPrep: false,
        canCancelKitchenOrders: false,
        canCollectCashPayments: true,
        isKitchenPortalRole: false,
        isWaiterPortalRole: true,
      };
    case "restaurant_manager":
      return {
        canAccessOwnerDashboard: true,
        canManageStaff: true,
        canAccessAnalytics: true,
        canViewAssignedTables: true,
        canMarkOrderServed: true,
        canViewKitchenOrders: true,
        canUpdateKitchenPrep: true,
        canCancelKitchenOrders: true,
        canCollectCashPayments: true,
        isKitchenPortalRole: true,
        isWaiterPortalRole: true,
      };
  }
}

export const STAFF_ROLE_LABELS: Record<StaffRole, string> = {
  waiter: "Waiter",
  floor_staff: "Floor Staff",
  kitchen_staff: "Kitchen Staff",
  kitchen_manager: "Kitchen Manager",
  cashier: "Cashier",
  restaurant_manager: "Restaurant Manager",
};

export function isKitchenStaffRole(role: StaffRole): boolean {
  return role === "kitchen_staff" || role === "kitchen_manager";
}
