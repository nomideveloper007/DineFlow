import { RateLimitError, ValidationError } from "@/lib/errors/app-error";
import { parseWithSchema } from "@/lib/validation/parse";
import {
  supabaseMarketingRepository,
  type MarketingRepository,
} from "./marketing.repository.server";
import {
  demoRequestSchema,
  type DemoRequestReceipt,
  type PublicPricingPlan,
} from "./marketing.schema";

export interface MarketingServiceDeps {
  repo?: MarketingRepository | undefined;
  now?: (() => number) | undefined;
}

const recentSubmissionsByEmail = new Map<string, number>();
const SUBMISSION_COOLDOWN_MS = 60_000;

export async function getPublicPricingPlans(
  deps: MarketingServiceDeps = {},
): Promise<PublicPricingPlan[]> {
  const repo = deps.repo ?? supabaseMarketingRepository;
  return repo.listActivePublicPlans();
}

export async function submitDemoRequest(
  rawInput: unknown,
  deps: MarketingServiceDeps = {},
): Promise<DemoRequestReceipt> {
  const repo = deps.repo ?? supabaseMarketingRepository;
  const nowMs = (deps.now ?? Date.now)();

  const parsed = parseWithSchema(demoRequestSchema, rawInput);
  if (parsed.website && parsed.website.length > 0) {
    throw new ValidationError("Unable to submit demo request.");
  }

  const lastAt = recentSubmissionsByEmail.get(parsed.email);
  if (lastAt && nowMs - lastAt < SUBMISSION_COOLDOWN_MS) {
    throw new RateLimitError(
      60,
      "A demo request was just submitted for this email. Please wait a moment before trying again.",
    );
  }

  const saved = await repo.createDemoRequest(parsed);
  recentSubmissionsByEmail.set(parsed.email, nowMs);

  // Best-effort notification email if Resend is configured
  const resendApiKey = process.env["RESEND_API_KEY"]?.trim();
  const adminEmail = process.env["INITIAL_SUPER_ADMIN_EMAIL"]?.trim();
  if (resendApiKey && adminEmail) {
    const fromEmail =
      process.env["INVITATION_FROM_EMAIL"]?.trim() || "DineFlow <onboarding@resend.dev>";
    void fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [adminEmail],
        subject: `New DineFlow Demo Request: ${parsed.restaurantName} (${parsed.city})`,
        text: [
          `Restaurant: ${parsed.restaurantName}`,
          `Owner: ${parsed.ownerName}`,
          `Email: ${parsed.email}`,
          `Phone: ${parsed.phone}`,
          `City: ${parsed.city}`,
          `Branches: ${parsed.branchCount}`,
          parsed.message ? `Message: ${parsed.message}` : null,
        ]
          .filter(Boolean)
          .join("\n"),
      }),
    }).catch(() => {});
  }

  return {
    id: saved.id,
    restaurantName: parsed.restaurantName,
    submittedAt: saved.createdAt,
  };
}
