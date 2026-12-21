import { ConfigurationError } from "@/lib/errors/app-error";

export interface ServerEnv {
  supabaseUrl: string;
  supabasePublishableKey: string;
  supabaseServiceRoleKey: string;
  appUrl: string;
  initialSuperAdminEmail: string | null;
  resendApiKey: string | null;
  invitationFromEmail: string;
}

export function isSupabaseServerConfigured(): boolean {
  const url = process.env["SUPABASE_URL"]?.trim() || process.env["VITE_SUPABASE_URL"]?.trim();
  const pub =
    process.env["SUPABASE_PUBLISHABLE_KEY"]?.trim() ||
    process.env["VITE_SUPABASE_PUBLISHABLE_KEY"]?.trim();
  const service = process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim();
  return Boolean(url && pub && service);
}

export function getPublicAppUrl(requestUrl?: string): string {
  const configured = process.env["APP_URL"]?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  if (requestUrl) {
    try {
      return new URL(requestUrl).origin;
    } catch {
      // fall through
    }
  }
  return "http://localhost:5173";
}

export function getServerEnv(): ServerEnv {
  const supabaseUrl =
    process.env["SUPABASE_URL"]?.trim() || process.env["VITE_SUPABASE_URL"]?.trim() || "";
  const supabasePublishableKey =
    process.env["SUPABASE_PUBLISHABLE_KEY"]?.trim() ||
    process.env["VITE_SUPABASE_PUBLISHABLE_KEY"]?.trim() ||
    "";
  const supabaseServiceRoleKey = process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim() || "";

  const missing: string[] = [];
  if (!supabaseUrl) missing.push("SUPABASE_URL");
  if (!supabasePublishableKey) missing.push("SUPABASE_PUBLISHABLE_KEY");
  if (!supabaseServiceRoleKey) missing.push("SUPABASE_SERVICE_ROLE_KEY");

  if (missing.length > 0) {
    throw new ConfigurationError(
      `Missing required Supabase server environment variable(s): ${missing.join(", ")}. Copy .env.example to .env and add your Supabase project credentials.`,
    );
  }

  const initialAdmin = process.env["INITIAL_SUPER_ADMIN_EMAIL"]?.trim().toLowerCase() || null;
  const resendApiKey = process.env["RESEND_API_KEY"]?.trim() || null;
  const invitationFromEmail =
    process.env["INVITATION_FROM_EMAIL"]?.trim() || "DineFlow <onboarding@resend.dev>";

  return {
    supabaseUrl: supabaseUrl.replace(/\/+$/, ""),
    supabasePublishableKey,
    supabaseServiceRoleKey,
    appUrl: getPublicAppUrl(),
    initialSuperAdminEmail: initialAdmin,
    resendApiKey,
    invitationFromEmail,
  };
}
