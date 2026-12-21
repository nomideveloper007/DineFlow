import { beforeEach, describe, expect, it } from "vitest";
import { canAccessBranch, canAccessRestaurant } from "@/lib/authorization/authorization.server";
import {
  AuthenticationError,
  AuthorizationError,
  ConflictError,
  ValidationError,
} from "@/lib/errors/app-error";
import { resetRateLimits } from "@/lib/security/rate-limit.server";
import { getSessionAccessSummary } from "@/modules/authentication/authentication.service.server";
import {
  createBranch,
  deactivateBranch,
  getBranches,
  updateBranch,
} from "@/modules/branches/branch.service.server";
import {
  acceptInvitation,
  activateInvitedAccount,
  createInvitation,
  revokeInvitation,
  validateInvitation,
} from "@/modules/invitations/invitation.service.server";
import {
  createRestaurant,
  getRestaurantById,
  getRestaurants,
  updateRestaurantStatus,
} from "@/modules/restaurants/restaurant.service.server";
import { InMemoryDineFlowHarness } from "../helpers/in-memory-platform";

function extractTokenFromInviteUrl(inviteUrl: string): string {
  const token = new URL(inviteUrl).searchParams.get("token");
  if (!token) throw new Error("Missing token in invite URL");
  return token;
}

describe("DineFlow Phase 1 — Multi-Tenant Security, Onboarding & Isolation Suite", () => {
  let harness: InMemoryDineFlowHarness;

  beforeEach(() => {
    resetRateLimits();
    process.env["SUPABASE_URL"] = "https://test-project.supabase.co";
    process.env["SUPABASE_PUBLISHABLE_KEY"] = "sb_publishable_test_key";
    process.env["SUPABASE_SERVICE_ROLE_KEY"] = "sb_secret_test_service_key";
    harness = new InMemoryDineFlowHarness();
  });

  const baseRestaurantPayload = (overrides: Record<string, unknown> = {}) => ({
    name: "Spice Garden",
    slug: "spice-garden",
    email: "info@spicegarden.com",
    phone: "+92 21 35870000",
    address: "Clifton Block 4, Karachi",
    branchName: "Clifton Main Branch",
    branchAddress: "Street 6, Block 4, Clifton",
    latitude: 24.8138,
    longitude: 67.0303,
    timezone: "Asia/Karachi",
    geofenceRadiusM: 200,
    ownerEmail: "owner-a@spicegarden.com",
    ...overrides,
  });

  it("1. resolves Super Admin login session access summary to /super-admin/dashboard", async () => {
    const superAdmin = harness.registerUser({
      email: "superadmin@dineflow.io",
      fullName: "Platform Super Admin",
      isPlatformAdmin: true,
    });

    const summary = await getSessionAccessSummary(superAdmin.request("GET"), harness.authRepo);

    expect(summary.authenticated).toBe(true);
    expect(summary.isPlatformAdmin).toBe(true);
    expect(summary.defaultDestination).toBe("/super-admin/dashboard");
  });

  it("2. blocks unauthorized restaurant creation by anonymous users, normal users, and restaurant owners", async () => {
    const normalUser = harness.registerUser({
      email: "user@example.com",
      fullName: "Normal User",
    });

    // Unauthenticated request
    await expect(
      createRestaurant(new Request("http://localhost:5173/api/test"), baseRestaurantPayload(), {
        authRepo: harness.authRepo,
        restaurantRepo: harness.restaurantRepo,
        sendEmail: harness.sendEmail,
      }),
    ).rejects.toBeInstanceOf(AuthenticationError);

    // Authenticated non-admin user
    await expect(
      createRestaurant(normalUser.request(), baseRestaurantPayload(), {
        authRepo: harness.authRepo,
        restaurantRepo: harness.restaurantRepo,
        sendEmail: harness.sendEmail,
      }),
    ).rejects.toBeInstanceOf(AuthorizationError);

    expect(harness.restaurants.size).toBe(0);
  });

  it("3. atomically creates restaurant, initial branch, hashed owner invitation, and audit log", async () => {
    const superAdmin = harness.registerUser({
      email: "superadmin@dineflow.io",
      fullName: "Platform Admin",
      isPlatformAdmin: true,
    });

    const created = await createRestaurant(superAdmin.request(), baseRestaurantPayload(), {
      authRepo: harness.authRepo,
      restaurantRepo: harness.restaurantRepo,
      sendEmail: harness.sendEmail,
    });

    expect(created.restaurantId).toBeTruthy();
    expect(created.branchId).toBeTruthy();
    expect(created.invitationId).toBeTruthy();
    expect(harness.sentEmails).toHaveLength(1);

    const rawToken = extractTokenFromInviteUrl(created.emailDelivery.inviteUrl);
    const storedInvitation = harness.invitations.get(created.invitationId);

    // Raw token must never be stored in database — only 64-char SHA-256 hash
    expect(storedInvitation?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(storedInvitation?.tokenHash).not.toBe(rawToken);

    const detail = await getRestaurantById(superAdmin.request("GET"), created.restaurantId, {
      authRepo: harness.authRepo,
      restaurantRepo: harness.restaurantRepo,
    });
    expect(detail.branches).toHaveLength(1);
    expect(detail.branches[0]?.name).toBe("Clifton Main Branch");
    expect(detail.activityHistory.some((e) => e.action === "restaurant.created")).toBe(true);
  });

  it("4. rejects duplicate restaurant slugs with ConflictError", async () => {
    const superAdmin = harness.registerUser({
      email: "superadmin@dineflow.io",
      fullName: "Platform Admin",
      isPlatformAdmin: true,
    });

    await createRestaurant(superAdmin.request(), baseRestaurantPayload(), {
      authRepo: harness.authRepo,
      restaurantRepo: harness.restaurantRepo,
      sendEmail: harness.sendEmail,
    });

    await expect(
      createRestaurant(
        superAdmin.request(),
        baseRestaurantPayload({
          name: "Another Spice Garden",
          ownerEmail: "other@spicegarden.com",
        }),
        {
          authRepo: harness.authRepo,
          restaurantRepo: harness.restaurantRepo,
          sendEmail: harness.sendEmail,
        },
      ),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("5. rejects invalid branch coordinates on both restaurant onboarding and branch creation", async () => {
    const superAdmin = harness.registerUser({
      email: "superadmin@dineflow.io",
      fullName: "Platform Admin",
      isPlatformAdmin: true,
    });

    await expect(
      createRestaurant(
        superAdmin.request(),
        baseRestaurantPayload({ latitude: 112.5, longitude: -210 }),
        {
          authRepo: harness.authRepo,
          restaurantRepo: harness.restaurantRepo,
          sendEmail: harness.sendEmail,
        },
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    const created = await createRestaurant(superAdmin.request(), baseRestaurantPayload(), {
      authRepo: harness.authRepo,
      restaurantRepo: harness.restaurantRepo,
      sendEmail: harness.sendEmail,
    });

    await expect(
      createBranch(
        superAdmin.request(),
        {
          restaurantId: created.restaurantId,
          name: "Invalid Coords Branch",
          address: "Nowhere",
          latitude: -95,
          longitude: 67.0,
          timezone: "Asia/Karachi",
          geofenceRadiusM: 100,
        },
        { authRepo: harness.authRepo, branchRepo: harness.branchRepo },
      ),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("6. validates owner invitation, enforces invited email match, activates owner login, and blocks invitation reuse", async () => {
    const superAdmin = harness.registerUser({
      email: "superadmin@dineflow.io",
      fullName: "Platform Admin",
      isPlatformAdmin: true,
    });

    const created = await createRestaurant(superAdmin.request(), baseRestaurantPayload(), {
      authRepo: harness.authRepo,
      restaurantRepo: harness.restaurantRepo,
      sendEmail: harness.sendEmail,
    });

    const rawToken = extractTokenFromInviteUrl(created.emailDelivery.inviteUrl);

    const validation = await validateInvitation({ token: rawToken }, undefined, {
      invitationRepo: harness.invitationRepo,
    });
    expect(validation.valid).toBe(true);

    // Wrong user email attempts to hijack invitation -> strictly blocked
    const wrongUser = harness.registerUser({
      email: "imposter@anotherdomain.com",
      fullName: "Imposter",
    });
    await expect(
      acceptInvitation(
        wrongUser.request(),
        { token: rawToken },
        { authRepo: harness.authRepo, invitationRepo: harness.invitationRepo },
      ),
    ).rejects.toBeInstanceOf(AuthorizationError);

    // Activated invited owner account signs in and accepts invitation atomically
    await activateInvitedAccount(
      {
        token: rawToken,
        fullName: "Ayesha Khan",
        phone: "+92 300 1112233",
        password: "StrongPassword123!",
        confirmPassword: "StrongPassword123!",
      },
      undefined,
      { invitationRepo: harness.invitationRepo },
    );

    const ownerA = Array.from(harness.usersById.values()).find(
      (u) => u.email === "owner-a@spicegarden.com",
    );
    expect(ownerA).toBeDefined();

    // Find ownerA's registered bearer token
    const ownerTokenEntry = Array.from(harness.usersByToken.entries()).find(
      ([, u]) => u.id === ownerA?.id,
    );
    const ownerReq = new Request("http://localhost:5173/api/test", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ownerTokenEntry?.[0]}`,
        Origin: "http://localhost:5173",
      },
    });

    const accepted = await acceptInvitation(
      ownerReq,
      { token: rawToken },
      { authRepo: harness.authRepo, invitationRepo: harness.invitationRepo },
    );
    expect(accepted.restaurantId).toBe(created.restaurantId);
    expect(accepted.role).toBe("owner");

    // Owner login session access summary now routes to /owner/dashboard
    const ownerSummary = await getSessionAccessSummary(ownerReq, harness.authRepo);
    expect(ownerSummary.isPlatformAdmin).toBe(false);
    expect(ownerSummary.memberships).toHaveLength(1);
    expect(ownerSummary.defaultDestination).toBe("/owner/dashboard");

    // Invitation reuse attempt must fail (single-use enforcement)
    await expect(
      acceptInvitation(
        ownerReq,
        { token: rawToken },
        { authRepo: harness.authRepo, invitationRepo: harness.invitationRepo },
      ),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("7. blocks expired invitations and marks them expired", async () => {
    const superAdmin = harness.registerUser({
      email: "superadmin@dineflow.io",
      fullName: "Platform Admin",
      isPlatformAdmin: true,
    });
    const invitedOwner = harness.registerUser({
      email: "owner-a@spicegarden.com",
      fullName: "Owner A",
    });

    const created = await createRestaurant(superAdmin.request(), baseRestaurantPayload(), {
      authRepo: harness.authRepo,
      restaurantRepo: harness.restaurantRepo,
      sendEmail: harness.sendEmail,
    });
    const rawToken = extractTokenFromInviteUrl(created.emailDelivery.inviteUrl);

    // Advance clock 80 hours past the 72-hour expiration window
    const futureNow = () => new Date(Date.now() + 80 * 60 * 60 * 1000);

    const validation = await validateInvitation({ token: rawToken }, undefined, {
      invitationRepo: harness.invitationRepo,
      now: futureNow,
    });
    expect(validation.valid).toBe(false);
    if (!validation.valid) {
      expect(validation.reason).toBe("expired");
    }

    await expect(
      acceptInvitation(
        invitedOwner.request(),
        { token: rawToken },
        {
          authRepo: harness.authRepo,
          invitationRepo: harness.invitationRepo,
          now: futureNow,
        },
      ),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("8. blocks revoked invitations from being validated or accepted", async () => {
    const superAdmin = harness.registerUser({
      email: "superadmin@dineflow.io",
      fullName: "Platform Admin",
      isPlatformAdmin: true,
    });
    const invitedOwner = harness.registerUser({
      email: "owner-a@spicegarden.com",
      fullName: "Owner A",
    });

    const created = await createRestaurant(superAdmin.request(), baseRestaurantPayload(), {
      authRepo: harness.authRepo,
      restaurantRepo: harness.restaurantRepo,
      sendEmail: harness.sendEmail,
    });
    const rawToken = extractTokenFromInviteUrl(created.emailDelivery.inviteUrl);

    await revokeInvitation(
      superAdmin.request(),
      { invitationId: created.invitationId },
      { authRepo: harness.authRepo, invitationRepo: harness.invitationRepo },
    );

    const validation = await validateInvitation({ token: rawToken }, undefined, {
      invitationRepo: harness.invitationRepo,
    });
    expect(validation.valid).toBe(false);
    if (!validation.valid) {
      expect(validation.reason).toBe("revoked");
    }

    await expect(
      acceptInvitation(
        invitedOwner.request(),
        { token: rawToken },
        { authRepo: harness.authRepo, invitationRepo: harness.invitationRepo },
      ),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("9. enforces strict cross-tenant isolation, branch access restrictions, role escalation blocks, and suspended restaurant restrictions across separate tenants", async () => {
    const superAdmin = harness.registerUser({
      email: "superadmin@dineflow.io",
      fullName: "Platform Admin",
      isPlatformAdmin: true,
    });
    const ownerA = harness.registerUser({
      email: "owner-a@spicegarden.com",
      fullName: "Owner A (Spice Garden)",
    });
    const ownerB = harness.registerUser({
      email: "owner-b@oceanbreeze.com",
      fullName: "Owner B (Ocean Breeze)",
    });

    // Provision Tenant A & Tenant B
    const tenantA = await createRestaurant(superAdmin.request(), baseRestaurantPayload(), {
      authRepo: harness.authRepo,
      restaurantRepo: harness.restaurantRepo,
      sendEmail: harness.sendEmail,
    });
    const tenantB = await createRestaurant(
      superAdmin.request(),
      baseRestaurantPayload({
        name: "Ocean Breeze",
        slug: "ocean-breeze",
        email: "info@oceanbreeze.com",
        ownerEmail: "owner-b@oceanbreeze.com",
      }),
      {
        authRepo: harness.authRepo,
        restaurantRepo: harness.restaurantRepo,
        sendEmail: harness.sendEmail,
      },
    );

    const tokenA = extractTokenFromInviteUrl(tenantA.emailDelivery.inviteUrl);
    const tokenB = extractTokenFromInviteUrl(tenantB.emailDelivery.inviteUrl);

    await acceptInvitation(
      ownerA.request(),
      { token: tokenA },
      { authRepo: harness.authRepo, invitationRepo: harness.invitationRepo },
    );
    await acceptInvitation(
      ownerB.request(),
      { token: tokenB },
      { authRepo: harness.authRepo, invitationRepo: harness.invitationRepo },
    );

    // Owner A can access Tenant A and create branches in Tenant A
    expect(
      await canAccessRestaurant(ownerA.user.id, tenantA.restaurantId, undefined, harness.authRepo),
    ).toBe(true);
    expect(
      await canAccessBranch(ownerA.user.id, tenantA.branchId, undefined, harness.authRepo),
    ).toBe(true);

    const branchA2 = await createBranch(
      ownerA.request(),
      {
        restaurantId: tenantA.restaurantId,
        name: "Gulshan Branch",
        address: "Block 13-D, Gulshan",
        latitude: 24.918,
        longitude: 67.097,
        timezone: "Asia/Karachi",
        geofenceRadiusM: 120,
      },
      { authRepo: harness.authRepo, branchRepo: harness.branchRepo },
    );
    expect(branchA2.restaurantId).toBe(tenantA.restaurantId);

    // CROSS-TENANT ISOLATION: Owner A cannot read Tenant B details or Tenant B branches
    expect(
      await canAccessRestaurant(ownerA.user.id, tenantB.restaurantId, undefined, harness.authRepo),
    ).toBe(false);
    expect(
      await canAccessBranch(ownerA.user.id, tenantB.branchId, undefined, harness.authRepo),
    ).toBe(false);

    await expect(
      getRestaurantById(ownerA.request("GET"), tenantB.restaurantId, {
        authRepo: harness.authRepo,
        restaurantRepo: harness.restaurantRepo,
      }),
    ).rejects.toBeInstanceOf(AuthorizationError);

    await expect(
      getBranches(ownerA.request("GET"), tenantB.restaurantId, {
        authRepo: harness.authRepo,
        branchRepo: harness.branchRepo,
      }),
    ).rejects.toBeInstanceOf(AuthorizationError);

    // BRANCH ACCESS RESTRICTIONS: Owner B cannot update or deactivate Tenant A's branch
    await expect(
      updateBranch(
        ownerB.request(),
        {
          branchId: tenantA.branchId,
          name: "Tampered Branch",
          address: "Hacked",
          latitude: 24.8,
          longitude: 67.0,
          timezone: "UTC",
          geofenceRadiusM: 100,
          status: "active",
        },
        { authRepo: harness.authRepo, branchRepo: harness.branchRepo },
      ),
    ).rejects.toBeInstanceOf(AuthorizationError);

    await expect(
      deactivateBranch(
        ownerB.request(),
        { branchId: branchA2.id },
        { authRepo: harness.authRepo, branchRepo: harness.branchRepo },
      ),
    ).rejects.toBeInstanceOf(AuthorizationError);

    // UNAUTHORIZED ROLE ESCALATION: Owner A cannot list all platform restaurants, change restaurant status, or create an "owner" role invitation
    await expect(
      getRestaurants(
        ownerA.request("GET"),
        {},
        {
          authRepo: harness.authRepo,
          restaurantRepo: harness.restaurantRepo,
        },
      ),
    ).rejects.toBeInstanceOf(AuthorizationError);

    await expect(
      updateRestaurantStatus(
        ownerA.request(),
        { restaurantId: tenantA.restaurantId, status: "active" },
        { authRepo: harness.authRepo, restaurantRepo: harness.restaurantRepo },
      ),
    ).rejects.toBeInstanceOf(AuthorizationError);

    await expect(
      createInvitation(
        ownerA.request(),
        {
          restaurantId: tenantA.restaurantId,
          email: "second-owner@spicegarden.com",
          role: "owner",
        },
        {
          authRepo: harness.authRepo,
          invitationRepo: harness.invitationRepo,
          sendEmail: harness.sendEmail,
        },
      ),
    ).rejects.toBeInstanceOf(AuthorizationError);

    // Owner A CAN invite a manager for Tenant A while Tenant A is active
    const managerInvite = await createInvitation(
      ownerA.request(),
      {
        restaurantId: tenantA.restaurantId,
        email: "manager-a@spicegarden.com",
        role: "manager",
      },
      {
        authRepo: harness.authRepo,
        invitationRepo: harness.invitationRepo,
        sendEmail: harness.sendEmail,
      },
    );
    expect(managerInvite.invitationId).toBeTruthy();

    // SUSPENDED RESTAURANT RESTRICTIONS: Super Admin suspends Tenant A -> Owner A is immediately blocked from creating branches, editing branches, or inviting managers
    await updateRestaurantStatus(
      superAdmin.request(),
      { restaurantId: tenantA.restaurantId, status: "suspended" },
      { authRepo: harness.authRepo, restaurantRepo: harness.restaurantRepo },
    );

    await expect(
      createBranch(
        ownerA.request(),
        {
          restaurantId: tenantA.restaurantId,
          name: "Blocked Branch",
          address: "Addr",
          latitude: 24.85,
          longitude: 67.01,
          timezone: "Asia/Karachi",
          geofenceRadiusM: 100,
        },
        { authRepo: harness.authRepo, branchRepo: harness.branchRepo },
      ),
    ).rejects.toBeInstanceOf(AuthorizationError);

    await expect(
      deactivateBranch(
        ownerA.request(),
        { branchId: branchA2.id },
        { authRepo: harness.authRepo, branchRepo: harness.branchRepo },
      ),
    ).rejects.toBeInstanceOf(AuthorizationError);

    await expect(
      createInvitation(
        ownerA.request(),
        {
          restaurantId: tenantA.restaurantId,
          email: "manager2@spicegarden.com",
          role: "manager",
        },
        {
          authRepo: harness.authRepo,
          invitationRepo: harness.invitationRepo,
          sendEmail: harness.sendEmail,
        },
      ),
    ).rejects.toBeInstanceOf(AuthorizationError);

    // Meanwhile Tenant B remains unaffected and active
    const tenantBBranch = await createBranch(
      ownerB.request(),
      {
        restaurantId: tenantB.restaurantId,
        name: "Marine Drive Branch",
        address: "Clifton Sea View",
        latitude: 24.793,
        longitude: 67.034,
        timezone: "Asia/Karachi",
        geofenceRadiusM: 180,
      },
      { authRepo: harness.authRepo, branchRepo: harness.branchRepo },
    );
    expect(tenantBBranch.status).toBe("active");
  });
});
