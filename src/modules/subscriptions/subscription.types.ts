import type {
  SubscriptionBillingCycle,
  SubscriptionPaymentMethod,
  SubscriptionPaymentStatus,
  SubscriptionStatus,
} from "@/types/domain";

export interface SubscriptionPlanFeatures {
  kitchen_display: boolean;
  cash_payments: boolean;
  analytics: boolean;
}

export interface SubscriptionPlanView {
  id: string;
  code: string;
  name: string;
  description: string | null;
  monthlyPricePkr: number;
  yearlyPricePkr: number;
  maxBranches: number;
  maxTables: number;
  maxMenuItems: number;
  maxStaff: number;
  features: SubscriptionPlanFeatures;
  trialDays: number;
  gracePeriodDays: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RestaurantSubscriptionView {
  id: string;
  restaurantId: string;
  restaurantName: string;
  restaurantSlug: string;
  restaurantStatus: string;
  planId: string;
  planCode: string;
  planName: string;
  monthlyPricePkr: number;
  yearlyPricePkr: number;
  billingCycle: SubscriptionBillingCycle;
  status: SubscriptionStatus;
  effectiveStatus: SubscriptionStatus;
  trialEndsAt: string | null;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  gracePeriodEndsAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionPaymentView {
  id: string;
  restaurantId: string;
  restaurantName: string;
  subscriptionId: string;
  planId: string;
  planName: string;
  billingCycle: SubscriptionBillingCycle;
  submittedAmountPkr: number;
  verifiedAmountPkr: number | null;
  paymentMethod: SubscriptionPaymentMethod;
  paymentReference: string;
  proofNote: string | null;
  status: SubscriptionPaymentStatus;
  submittedBy: string | null;
  submittedByName: string | null;
  submittedAt: string;
  reviewedBy: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
}

export interface RestaurantUsageCounts {
  branches: number;
  tables: number;
  menuItems: number;
  staff: number;
}

export interface SubscriptionEntitlementEvaluation {
  effectiveStatus: SubscriptionStatus;
  canOperateWrites: boolean;
  canReadHistoricalData: boolean;
  inGracePeriod: boolean;
  statusMessage: string;
  renewalInstructions: string;
}

export interface OwnerSubscriptionOverview {
  subscription: RestaurantSubscriptionView | null;
  plan: SubscriptionPlanView | null;
  availablePlans: SubscriptionPlanView[];
  usage: RestaurantUsageCounts;
  entitlement: SubscriptionEntitlementEvaluation;
  payments: SubscriptionPaymentView[];
}
