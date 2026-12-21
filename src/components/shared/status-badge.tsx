import { cn } from "@/lib/utils";
import type {
  BranchStatus,
  InvitationStatus,
  RestaurantRole,
  RestaurantStatus,
} from "@/types/domain";

const STATUS_STYLES: Record<string, string> = {
  active: "border-emerald-200 bg-emerald-50 text-emerald-700",
  accepted: "border-emerald-200 bg-emerald-50 text-emerald-700",
  pending: "border-amber-200 bg-amber-50 text-amber-700",
  suspended: "border-rose-200 bg-rose-50 text-rose-700",
  revoked: "border-rose-200 bg-rose-50 text-rose-700",
  expired: "border-slate-200 bg-slate-100 text-slate-600",
  inactive: "border-slate-200 bg-slate-100 text-slate-600",
};

const DOT_STYLES: Record<string, string> = {
  active: "bg-emerald-500",
  accepted: "bg-emerald-500",
  pending: "bg-amber-500",
  suspended: "bg-rose-500",
  revoked: "bg-rose-500",
  expired: "bg-slate-400",
  inactive: "bg-slate-400",
};

export function StatusBadge({
  status,
  className,
}: {
  status: RestaurantStatus | BranchStatus | InvitationStatus;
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
      {status}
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
