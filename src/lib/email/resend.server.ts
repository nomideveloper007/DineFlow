import { getPublicAppUrl } from "@/config/env.server";

export interface SendInvitationEmailInput {
  toEmail: string;
  restaurantName: string;
  role: "owner" | "manager";
  rawToken: string;
  expiresAt: string;
  requestUrl?: string | undefined;
}

export interface EmailDeliveryResult {
  delivered: boolean;
  mode: "resend" | "dev_fallback" | "failed";
  inviteUrl: string;
  providerMessageId?: string | undefined;
  errorMessage?: string | undefined;
}

export function buildInvitationAcceptUrl(rawToken: string, requestUrl?: string): string {
  const baseUrl = getPublicAppUrl(requestUrl);
  const url = new URL("/accept-invitation", `${baseUrl}/`);
  url.searchParams.set("token", rawToken);
  return url.toString();
}

export async function sendInvitationEmail(
  input: SendInvitationEmailInput,
  fetchImpl: typeof fetch = fetch,
): Promise<EmailDeliveryResult> {
  const inviteUrl = buildInvitationAcceptUrl(input.rawToken, input.requestUrl);
  const resendApiKey = process.env["RESEND_API_KEY"]?.trim();
  const fromEmail =
    process.env["INVITATION_FROM_EMAIL"]?.trim() || "DineFlow <onboarding@resend.dev>";

  if (!resendApiKey) {
    return {
      delivered: false,
      mode: "dev_fallback",
      inviteUrl,
    };
  }

  const roleLabel = input.role === "owner" ? "Restaurant Owner" : "Branch Manager";
  const expiresFormatted = new Date(input.expiresAt).toUTCString();

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px 24px; color: #0f172a;">
      <div style="font-size: 13px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: #2563eb; margin-bottom: 12px;">
        DineFlow Invitation
      </div>
      <h1 style="font-size: 22px; font-weight: 700; margin: 0 0 16px; color: #0f172a;">
        You've been invited to join ${escapeHtml(input.restaurantName)}
      </h1>
      <p style="font-size: 15px; line-height: 1.6; color: #334155; margin: 0 0 24px;">
        You have been invited as <strong>${roleLabel}</strong> for <strong>${escapeHtml(input.restaurantName)}</strong> on DineFlow.
        Use the secure single-use button below to activate your account and accept access.
      </p>
      <div style="margin: 0 0 24px;">
        <a href="${escapeHtml(inviteUrl)}" style="display: inline-block; background-color: #2563eb; color: #ffffff; font-weight: 600; font-size: 14px; text-decoration: none; padding: 12px 20px; border-radius: 8px;">
          Accept Invitation
        </a>
      </div>
      <p style="font-size: 13px; color: #64748b; margin: 0;">
        This invitation is bound to <strong>${escapeHtml(input.toEmail)}</strong> and expires on ${escapeHtml(expiresFormatted)}.
      </p>
    </div>
  `.trim();

  let lastError = "Unknown email delivery error";
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [input.toEmail],
          subject: `DineFlow: Your ${roleLabel} invitation for ${input.restaurantName}`,
          html,
        }),
      });

      if (response.ok) {
        const body = (await response.json()) as { id?: string };
        return {
          delivered: true,
          mode: "resend",
          inviteUrl,
          ...(body.id ? { providerMessageId: body.id } : {}),
        };
      }

      const errorText = await response.text();
      lastError = `Resend HTTP ${response.status}: ${errorText.slice(0, 200)}`;
      // Do not retry 4xx client errors other than 429
      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        break;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }

    if (attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 200 * (attempt + 1)));
    }
  }

  console.error(`[DineFlow Email] Failed to deliver invitation email: ${lastError}`);
  return {
    delivered: false,
    mode: "failed",
    inviteUrl,
    errorMessage: lastError,
  };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
