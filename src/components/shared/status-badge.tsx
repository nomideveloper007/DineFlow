import { cn } from "@/lib/utils";
import type {
  BranchStatus,
  CustomerSessionStatus,
  InvitationStatus,
  OrderPaymentStatus,
  QrTokenStatus,
  RestaurantRole,
  RestaurantStatus,
  SessionVerificationStatus,
  TableStatus,
} from "@/types/domain";

const STATUS_STYLES: Record<string, string> = {
  active: "border-emerald-200 bg-emerald-50 text-emerald-700",
  accepted: "border-emerald-200 bg-emerald-50 text-emerald-700",
  verified: "border-emerald-200 bg-emerald-50 text-emerald-700",
  staff_approved: "border-emerald-200 bg-emerald-50 text-emerald-700",
  paid: "border-emerald-200 bg-emerald-50 text-emerald-700",
  partially_refunded: "border-amber-200 bg-amber-50 text-amber-700",
  refunded: "border-rose-200 bg-rose-50 text-rose-700",
  void: "border-slate-200 bg-slate-100 text-slate-600",
  pending: "border-amber-200 bg-amber-50 text-amber-700",
  pending_verification: "border-blue-200 bg-blue-50 text-blue-700",
  pending_staff_approval: "border-amber-200 bg-amber-50 text-amber-700",
  unverified: "border-slate-200 bg-slate-100 text-slate-600",
  suspended: "border-rose-200 bg-rose-50 text-rose-700",
  revoked: "border-rose-200 bg-rose-50 text-rose-700",
  rejected: "border-rose-200 bg-rose-50 text-rose-700",
  staff_rejected: "border-rose-200 bg-rose-50 text-rose-700",
  failed: "border-rose-200 bg-rose-50 text-rose-700",
  expired: "border-slate-200 bg-slate-100 text-slate-600",
  inactive: "border-slate-200 bg-slate-100 text-slate-600",
};

const DOT_STYLES: Record<string, string> = {
  active: "bg-emerald-500",
  accepted: "bg-emerald-500",
  verified: "bg-emerald-500",
  staff_approved: "bg-emerald-500",
  paid: "bg-emerald-500",
  partially_refunded: "bg-amber-500",
  refunded: "bg-rose-500",
  void: "bg-slate-400",
  pending: "bg-amber-500",
  pending_verification: "bg-blue-500",
  pending_staff_approval: "bg-amber-500",
  unverified: "bg-slate-400",
  suspended: "bg-rose-500",
  revoked: "bg-rose-500",
  rejected: "bg-rose-500",
  staff_rejected: "bg-rose-500",
  failed: "bg-rose-500",
  expired: "bg-slate-400",
  inactive: "bg-slate-400",
};

export function StatusBadge({
  status,
  className,
}: {
  status:
    | RestaurantStatus
    | BranchStatus
    | InvitationStatus
    | TableStatus
    | QrTokenStatus
    | CustomerSessionStatus
    | SessionVerificationStatus
    | OrderPaymentStatus;
  className?: string | undefined;
}) {
  const pillStyle = STATUS_STYLES[status] ?? STATUS_STYLES["inactive"];
  const dotStyle = DOT_STYLES[status] ?? DOT_STYLES["inactive"];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize",
        pillStyle,
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", dotStyle)} />
      {status.replace(/_/g, " ")}
    </span>
  );
}

const ROLE_STYLES: Record<string, string> = {
  super_admin: "border-blue-200 bg-blue-50 text-blue-700",
  owner: "border-indigo-200 bg-indigo-50 text-indigo-700",
  manager: "border-sky-200 bg-sky-50 text-sky-700",
  staff: "border-slate-200 bg-slate-100 text-slate-700",
  kitchen: "border-orange-200 bg-orange-50 text-orange-700",
};

export function RoleBadge({
  role,
  className,
}: {
  role: RestaurantRole | "super_admin";
  className?: string | undefined;
}) {
  const label = role === "super_admin" ? "Super Admin" : role;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold capitalize",
        ROLE_STYLES[role] ?? ROLE_STYLES["staff"],
        className,
      )}
    >
      {label}
    </span>
  );
}
