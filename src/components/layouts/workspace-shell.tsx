import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
  Activity,
  Banknote,
  BarChart3,
  Building2,
  ChefHat,
  CreditCard,
  Flame,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PlusCircle,
  QrCode,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Store,
  Table2,
  Users,
  UtensilsCrossed,
  X,
  type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { RoleBadge, StatusBadge } from "@/components/shared/status-badge";
import { DashboardLoadingSkeleton, SupabaseSetupBanner } from "@/components/shared/page-states";
import { signOutCurrentUser, useViewerSession } from "@/lib/auth/client-auth";
import { cn } from "@/lib/utils";
import type { RestaurantStatus } from "@/types/domain";

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  exact?: boolean | undefined;
}

export const SUPER_ADMIN_NAV: NavItem[] = [
  { label: "Dashboard", to: "/super-admin/dashboard", icon: LayoutDashboard, exact: true },
  { label: "Restaurants", to: "/super-admin/restaurants", icon: Store },
  { label: "Create Restaurant", to: "/super-admin/restaurants/new", icon: PlusCircle, exact: true },
  { label: "Subscription Plans", to: "/super-admin/plans", icon: Package, exact: true },
  { label: "Subscriptions & Billing", to: "/super-admin/subscriptions", icon: CreditCard, exact: true },
  { label: "Platform Users", to: "/super-admin/users", icon: Users, exact: true },
  { label: "Audit Logs", to: "/super-admin/audit-logs", icon: Activity, exact: true },
];

export const OWNER_NAV: NavItem[] = [
  { label: "Overview", to: "/owner/dashboard", icon: LayoutDashboard, exact: true },
  { label: "Kitchen & Orders", to: "/owner/kitchen", icon: Flame, exact: true },
  { label: "Payments & Receipts", to: "/owner/payments", icon: Banknote, exact: true },
  { label: "Reports & Analytics", to: "/owner/reports", icon: BarChart3, exact: true },
  { label: "Branches", to: "/owner/branches", icon: Building2, exact: true },
  { label: "Menu Management", to: "/owner/menu", icon: ChefHat },
  { label: "Tables & QR", to: "/owner/tables", icon: QrCode, exact: true },
  { label: "Session Approvals", to: "/owner/approvals", icon: ShieldAlert, exact: true },
  { label: "Team & Staff", to: "/owner/staff", icon: Users, exact: true },
  { label: "Table Assignments", to: "/owner/table-assignments", icon: Table2, exact: true },
  { label: "Subscription", to: "/owner/subscription", icon: CreditCard, exact: true },
  { label: "Settings", to: "/owner/settings", icon: Settings, exact: true },
];

interface WorkspaceShellProps {
  workspaceTitle: string;
  workspaceSubtitle: string;
  roleBadge: "super_admin" | "owner" | "manager" | "staff" | "kitchen";
  restaurantStatus?: RestaurantStatus | undefined;
  userFullName: string;
  userEmail: string;
  navItems: NavItem[];
  children: ReactNode;
}

export function WorkspaceShell({
  workspaceTitle,
  workspaceSubtitle,
  roleBadge,
  restaurantStatus,
  userFullName,
  userEmail,
  navItems,
  children,
}: WorkspaceShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOutCurrentUser();
    await navigate({ to: "/login" });
  };

  const isNavActive = (item: NavItem) => {
    if (item.exact) {
      return location.pathname === item.to;
    }
    if (
      item.to === "/super-admin/restaurants" &&
      location.pathname === "/super-admin/restaurants/new"
    ) {
      return false;
    }
    return location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col overflow-hidden bg-sidebar">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-sidebar-border px-5">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-2xs">
            <UtensilsCrossed className="h-4 w-4" />
          </div>
          <div>
            <span className="text-base font-bold tracking-tight text-foreground">DineFlow</span>
            <span className="ml-1.5 rounded bg-accent px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-primary uppercase">
              SaaS
            </span>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-md p-1 text-muted-foreground hover:bg-secondary lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="shrink-0 border-b border-sidebar-border px-5 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-sm font-semibold text-foreground">{workspaceTitle}</p>
          {restaurantStatus ? <StatusBadge status={restaurantStatus} /> : null}
        </div>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">{workspaceSubtitle}</p>
        <div className="mt-2">
          <RoleBadge role={roleBadge} />
        </div>
      </div>

      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-3" aria-label="Workspace navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item);
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-sidebar-accent text-primary shadow-2xs"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground",
              )}
            >
              <Icon className={cn("h-4 w-4 shrink-0", active ? "text-primary" : "")} />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-sidebar-border p-3.5">
        <div className="rounded-lg bg-secondary/70 p-2.5">
          <p className="truncate text-xs font-semibold text-foreground">{userFullName}</p>
          <p className="truncate text-xs text-muted-foreground">{userEmail}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => void handleSignOut()}
          className="mt-1.5 w-full justify-start text-muted-foreground hover:text-foreground"
        >
          <LogOut className="mr-2 h-4 w-4" />
          Sign out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-card px-4 lg:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg border border-border p-1.5 text-foreground hover:bg-secondary"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-bold text-foreground">{workspaceTitle}</span>
        </div>
        <RoleBadge role={roleBadge} />
      </header>

      {/* Mobile drawer overlay */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-2xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 w-72 max-w-[82vw] border-r border-sidebar-border bg-sidebar shadow-xl">
            {renderSidebarContent()}
          </aside>
        </div>
      ) : null}

      {/* Desktop fixed sidebar */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 border-r border-sidebar-border bg-sidebar lg:block">
        {renderSidebarContent()}
      </aside>

      {/* Main content canvas */}
      <main className="lg:pl-64">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</div>
      </main>
    </div>
  );
}

export function SuperAdminGuard({ children }: { children: ReactNode }) {
  const viewer = useViewerSession();

  if (viewer.isLoading) {
    return (
      <div className="mx-auto max-w-7xl p-6 lg:p-10">
        <DashboardLoadingSkeleton />
      </div>
    );
  }

  if (viewer.data && !viewer.data.configured) {
    return (
      <div className="mx-auto max-w-2xl p-6 lg:p-12">
        <SupabaseSetupBanner />
      </div>
    );
  }

  if (!viewer.data?.authenticated || !viewer.data.user) {
    return (
      <UnauthorizedAccessCard
        title="Sign in required"
        description="Please sign in with a Platform Super Admin account to access the DineFlow control plane."
        ctaLabel="Go to Sign In"
        ctaTo="/login"
      />
    );
  }

  if (!viewer.data.isPlatformAdmin) {
    return (
      <UnauthorizedAccessCard
        title="Super Admin access required"
        description="Your account does not have Platform Super Admin privileges. Restaurant owners can only access their assigned restaurant workspace."
        ctaLabel={viewer.data.memberships.length > 0 ? "Open Owner Workspace" : "Back to Sign In"}
        ctaTo={viewer.data.memberships.length > 0 ? "/owner/dashboard" : "/login"}
      />
    );
  }

  return (
    <WorkspaceShell
      workspaceTitle="Platform Control Plane"
      workspaceSubtitle="Multi-Tenant SaaS Administration"
      roleBadge="super_admin"
      userFullName={viewer.data.user.fullName}
      userEmail={viewer.data.user.email}
      navItems={SUPER_ADMIN_NAV}
    >
      {children}
    </WorkspaceShell>
  );
}

export function OwnerGuard({ children }: { children: ReactNode }) {
  const viewer = useViewerSession();

  if (viewer.isLoading) {
    return (
      <div className="mx-auto max-w-7xl p-6 lg:p-10">
        <DashboardLoadingSkeleton />
      </div>
    );
  }

  if (viewer.data && !viewer.data.configured) {
    return (
      <div className="mx-auto max-w-2xl p-6 lg:p-12">
        <SupabaseSetupBanner />
      </div>
    );
  }

  if (!viewer.data?.authenticated || !viewer.data.user) {
    return (
      <UnauthorizedAccessCard
        title="Sign in required"
        description="Sign in with your invited Restaurant Owner or Branch Manager account to manage your restaurant."
        ctaLabel="Go to Sign In"
        ctaTo="/login"
      />
    );
  }

  const primaryMembership = viewer.data.memberships.find(
    (m) =>
      m.role === "owner" || m.role === "manager" || m.role === "staff" || m.role === "kitchen",
  );

  if (!primaryMembership) {
    return (
      <UnauthorizedAccessCard
        title="No assigned restaurant workspace"
        description={
          viewer.data.isPlatformAdmin
            ? "You are signed in as Platform Super Admin. Open the Platform Control Plane to manage restaurants."
            : "Your account is not yet linked to a restaurant. Restaurant onboarding is invite-only — open your owner invitation link to activate access."
        }
        ctaLabel={viewer.data.isPlatformAdmin ? "Open Super Admin Dashboard" : "Back to Sign In"}
        ctaTo={viewer.data.isPlatformAdmin ? "/super-admin/dashboard" : "/login"}
      />
    );
  }

  const isSuspended = primaryMembership.restaurant.status !== "active";
  const navItems =
    primaryMembership.role === "kitchen"
      ? OWNER_NAV.filter((item) => item.to === "/owner/kitchen" || item.to === "/owner/settings")
      : primaryMembership.role === "staff"
        ? OWNER_NAV.filter(
            (item) =>
              item.to === "/owner/kitchen" ||
              item.to === "/owner/payments" ||
              item.to === "/owner/approvals" ||
              item.to === "/owner/settings",
          )
        : OWNER_NAV;

  return (
    <WorkspaceShell
      workspaceTitle={primaryMembership.restaurant.name}
      workspaceSubtitle={`/${primaryMembership.restaurant.slug}`}
      roleBadge={
        primaryMembership.role === "owner"
          ? "owner"
          : primaryMembership.role === "manager"
            ? "manager"
            : primaryMembership.role === "kitchen"
              ? "kitchen"
              : "staff"
      }
      restaurantStatus={primaryMembership.restaurant.status}
      userFullName={viewer.data.user.fullName}
      userEmail={viewer.data.user.email}
      navItems={navItems}
    >
      {isSuspended ? (
        <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <p className="font-semibold">
            Restaurant account is currently {primaryMembership.restaurant.status}
          </p>
          <p className="mt-0.5 text-rose-800">
            Creating or modifying branches and invitations is disabled while the restaurant status
            is {primaryMembership.restaurant.status}. Contact DineFlow Platform Support for
            assistance.
          </p>
        </div>
      ) : null}
      {children}
    </WorkspaceShell>
  );
}

function UnauthorizedAccessCard({
  title,
  description,
  ctaLabel,
  ctaTo,
}: {
  title: string;
  description: string;
  ctaLabel: string;
  ctaTo: string;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent text-primary">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-foreground">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{description}</p>
        <div className="mt-6">
          <Link
            to={ctaTo}
            className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-2xs transition-colors hover:bg-primary/90"
          >
            {ctaLabel}
          </Link>
        </div>
      </div>
    </div>
  );
}
