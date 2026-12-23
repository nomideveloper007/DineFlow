import { describe, expect, it } from "vitest";
import { RateLimitError, ValidationError } from "@/lib/errors/app-error";
import {
  DEFAULT_CONFIGURED_PLANS,
  type MarketingRepository,
} from "@/modules/marketing/marketing.repository.server";
import { demoRequestSchema } from "@/modules/marketing/marketing.schema";
import {
  getPublicPricingPlans,
  submitDemoRequest,
} from "@/modules/marketing/marketing.service.server";

describe("Marketing Website — Pricing & Demo Request Validation", () => {
  it("validates demo request inputs and rejects invalid payloads", () => {
    const valid = demoRequestSchema.safeParse({
      restaurantName: "Cafe Dozy",
      ownerName: "Noman Ahmad",
      email: "Owner@CafeDozy.pk",
      phone: "+92 300 1234567",
      city: "Lahore",
      branchCount: "2",
      message: "Interested in Starter plan.",
      website: "",
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.email).toBe("owner@cafedozy.pk");
      expect(valid.data.branchCount).toBe(2);
    }

    const badEmail = demoRequestSchema.safeParse({
      restaurantName: "Cafe Dozy",
      ownerName: "Noman",
      email: "not-an-email",
      phone: "03001234567",
      city: "Lahore",
      branchCount: 1,
    });
    expect(badEmail.success).toBe(false);
  });

  it("blocks honeypot spam submissions and rapid duplicate requests", async () => {
    const created: string[] = [];
    const repo: MarketingRepository = {
      async listActivePublicPlans() {
        return DEFAULT_CONFIGURED_PLANS;
      },
      async createDemoRequest(input) {
        created.push(input.email);
        return { id: "demo-1", createdAt: new Date().toISOString() };
      },
    };

    await expect(
      submitDemoRequest(
        {
          restaurantName: "Bot Cafe",
          ownerName: "Bot",
          email: "bot@example.com",
          phone: "03001234567",
          city: "Karachi",
          branchCount: 1,
          website: "https://spam.example.com",
        },
        { repo, now: () => 100_000 },
      ),
    ).rejects.toThrow(ValidationError);

    const receipt = await submitDemoRequest(
      {
        restaurantName: "Real Bistro",
        ownerName: "Ali",
        email: "ali@realbistro.pk",
        phone: "+92 300 9998887",
        city: "Lahore",
        branchCount: 3,
      },
      { repo, now: () => 100_000 },
    );
    expect(receipt.restaurantName).toBe("Real Bistro");
    expect(created).toEqual(["ali@realbistro.pk"]);

    await expect(
      submitDemoRequest(
        {
          restaurantName: "Real Bistro",
          ownerName: "Ali",
          email: "ali@realbistro.pk",
          phone: "+92 300 9998887",
          city: "Lahore",
          branchCount: 3,
        },
        { repo, now: () => 120_000 },
      ),
    ).rejects.toThrow(RateLimitError);
  });

  it("returns configured Launch, Starter, and Growth plans", async () => {
    const plans = await getPublicPricingPlans({
      repo: {
        async listActivePublicPlans() {
          return DEFAULT_CONFIGURED_PLANS;
        },
        async createDemoRequest() {
          return { id: "1", createdAt: new Date().toISOString() };
        },
      },
    });
    expect(plans.map((p) => p.code)).toEqual(["launch", "starter", "growth"]);
    expect(plans.map((p) => p.monthlyPricePkr)).toEqual([4999, 9999, 14999]);
  });
});
