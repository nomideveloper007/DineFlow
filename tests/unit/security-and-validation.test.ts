import { afterEach, describe, expect, it } from "vitest";
import { AuthorizationError, RateLimitError, ValidationError } from "@/lib/errors/app-error";
import { enforceSameOrigin } from "@/lib/security/origin.server";
import { enforceRateLimit, resetRateLimits } from "@/lib/security/rate-limit.server";
import { generateInvitationToken, hashInvitationToken } from "@/lib/security/tokens.server";
import { createBranchSchema } from "@/modules/branches/branch.schema";
import {
  createRestaurantSchema,
  slugifyRestaurantName,
} from "@/modules/restaurants/restaurant.schema";

describe("Security primitives & validation schemas", () => {
  afterEach(() => {
    resetRateLimits();
  });

  it("generates cryptographically random 256-bit tokens and deterministic 64-char SHA-256 hashes", () => {
    const first = generateInvitationToken(72, new Date("2026-12-21T00:00:00.000Z"));
    const second = generateInvitationToken(72, new Date("2026-12-21T00:00:00.000Z"));

    expect(first.rawToken).toHaveLength(64);
    expect(second.rawToken).toHaveLength(64);
    expect(first.rawToken).not.toBe(second.rawToken);

    expect(first.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(first.tokenHash).not.toBe(first.rawToken);
    expect(hashInvitationToken(first.rawToken)).toBe(first.tokenHash);
    expect(first.expiresAt).toBe("2026-12-24T00:00:00.000Z");
  });

  it("rejects short or malformed invitation tokens before hashing", () => {
    expect(() => hashInvitationToken("short-token")).toThrow(ValidationError);
  });

  it("enforces sliding-window rate limits on sensitive buckets", () => {
    for (let i = 0; i < 3; i++) {
      enforceRateLimit({
        bucket: "test:sensitive",
        key: "ip-1",
        limit: 3,
        windowMs: 60_000,
        nowMs: 1_000 + i * 100,
      });
    }

    expect(() =>
      enforceRateLimit({
        bucket: "test:sensitive",
        key: "ip-1",
        limit: 3,
        windowMs: 60_000,
        nowMs: 2_000,
      }),
    ).toThrow(RateLimitError);
  });

  it("blocks cross-origin state-changing HTTP requests while allowing same-origin requests", () => {
    const attackerReq = new Request("http://localhost:5173/api/admin/restaurants", {
      method: "POST",
      headers: { Origin: "https://evil.example.com" },
    });
    expect(() => enforceSameOrigin(attackerReq)).toThrow(AuthorizationError);

    const missingOriginReq = new Request("http://localhost:5173/api/admin/restaurants", {
      method: "POST",
    });
    expect(() => enforceSameOrigin(missingOriginReq)).toThrow(AuthorizationError);

    const validReq = new Request("http://localhost:5173/api/admin/restaurants", {
      method: "POST",
      headers: { Origin: "http://localhost:5173" },
    });
    expect(() => enforceSameOrigin(validReq)).not.toThrow();
  });

  it("rejects invalid branch coordinates, geofence radii, and unknown IANA timezones", () => {
    const baseBranch = {
      restaurantId: "550e8400-e29b-41d4-a716-446655440000",
      name: "Downtown Branch",
      address: "123 Main St",
      latitude: 24.8607,
      longitude: 67.0011,
      timezone: "Asia/Karachi",
      geofenceRadiusM: 150,
    };

    expect(createBranchSchema.safeParse(baseBranch).success).toBe(true);
    expect(createBranchSchema.safeParse({ ...baseBranch, latitude: 95 }).success).toBe(false);
    expect(createBranchSchema.safeParse({ ...baseBranch, latitude: -91 }).success).toBe(false);
    expect(createBranchSchema.safeParse({ ...baseBranch, longitude: 185 }).success).toBe(false);
    expect(createBranchSchema.safeParse({ ...baseBranch, longitude: -181 }).success).toBe(false);
    expect(createBranchSchema.safeParse({ ...baseBranch, geofenceRadiusM: 0 }).success).toBe(false);
    expect(createBranchSchema.safeParse({ ...baseBranch, geofenceRadiusM: 5001 }).success).toBe(
      false,
    );
    expect(
      createBranchSchema.safeParse({ ...baseBranch, timezone: "Mars/Olympus_Mons" }).success,
    ).toBe(false);
  });

  it("validates restaurant creation fields and normalizes slugs safely", () => {
    expect(slugifyRestaurantName("  Spice & Garden!! Fine Dining  ")).toBe(
      "spice-garden-fine-dining",
    );

    const invalidSlug = createRestaurantSchema.safeParse({
      name: "Spice Garden",
      slug: "Invalid_Slug--Here",
      email: "hello@spicegarden.com",
      phone: "",
      address: "",
      branchName: "Main Branch",
      branchAddress: "",
      latitude: 24.86,
      longitude: 67.0,
      timezone: "UTC",
      geofenceRadiusM: 100,
      ownerEmail: "owner@spicegarden.com",
    });

    expect(invalidSlug.success).toBe(false);
  });
});
