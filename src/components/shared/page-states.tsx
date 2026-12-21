import {
  AlertCircle,
  Check,
  Copy,
  Database,
  Inbox,
  MailCheck,
  type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string | undefined;
  title: string;
  description?: string | undefined;
  actions?: ReactNode | undefined;
}) {
  return (
    <div className="flex flex-col gap-4 border-b border-border/80 pb-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        {eyebrow ? (
          <p className="text-xs font-semibold tracking-wider text-primary uppercase">{eyebrow}</p>
        ) : null}
        <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2.5">{actions}</div> : null}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  accentClassName,
}: {
  label: string;
  value: number | string;
  hint?: string | undefined;
  icon: LucideIcon;
  accentClassName?: string | undefined;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-2xs transition-shadow hover:shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {label}
          </p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-foreground">{value}</p>
          {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
        </div>
        <div
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent text-primary",
            accentClassName,
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
}: {
  icon?: LucideIcon | undefined;
  title: string;
  description: string;
  action?: ReactNode | undefined;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-foreground">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function ErrorAlert({
  title = "Unable to complete request",
  message,
  onRetry,
}: {
  title?: string | undefined;
  message: string;
  onRetry?: (() => void) | undefined;
}) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50/90 p-4 text-sm text-rose-900"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
      <div className="flex-1">
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5 text-rose-800">{message}</p>
      </div>
      {onRetry ? (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      ) : null}
    </div>
  );
}

export function DashboardLoadingSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-80" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
      </div>
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}

export function SupabaseSetupBanner() {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-4 text-sm text-amber-950">
      <div className="flex items-start gap-3">
        <Database className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        <div className="space-y-1">
          <p className="font-semibold">Supabase Connection Required</p>
          <p className="text-amber-800">
            Add your Supabase project URL, publishable/anon key, and service-role key to{" "}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">.env</code>{" "}
            (using{" "}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">
              .env.example
            </code>{" "}
            as a template) and apply{" "}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">
              supabase/migrations/
            </code>
            , then restart the dev server.
          </p>
        </div>
      </div>
    </div>
  );
}

export function InvitationDeliveryBanner({
  delivered,
  mode,
  inviteUrl,
  recipientEmail,
  onDismiss,
}: {
  delivered: boolean;
  mode: "resend" | "dev_fallback" | "failed";
  inviteUrl: string;
  recipientEmail: string;
  onDismiss?: (() => void) | undefined;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-4 text-sm text-slate-900">
      <div className="flex items-start gap-3">
        <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-foreground">
              {delivered
                ? `Invitation emailed to ${recipientEmail}`
                : mode === "dev_fallback"
                  ? `Secure single-use invitation created for ${recipientEmail} (Dev Mode)`
                  : `Invitation saved for ${recipientEmail} (Email provider returned an error — share link below)`}
            </p>
            {onDismiss ? (
              <button
                type="button"
                onClick={onDismiss}
                className="text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                Dismiss
              </button>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">
            Only the SHA-256 hash of this token is stored in PostgreSQL. Copy this one-time
            activation link now if you want to share or test it directly:
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="text"
              readOnly
              value={inviteUrl}
              aria-label="Single-use invitation URL"
              className="flex-1 truncate rounded-lg border border-blue-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-800"
            />
            <Button type="button" size="sm" variant="outline" onClick={() => void handleCopy()}>
              {copied ? (
                <>
                  <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="mr-1.5 h-3.5 w-3.5" />
                  Copy Link
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
