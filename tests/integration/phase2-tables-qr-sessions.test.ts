import { beforeEach, describe, expect, it } from "vitest";
import {
  AuthenticationError,
  AuthorizationError,
  ConflictError,
  RateLimitError,
  ValidationError,
} from "@/lib/errors/app-error";
import { resetRateLimits } from "@/lib/security/rate-limit.server";
import {
  getPublicGuestSession,
  startGuestSessionFromQr,
} from "@/modules/guest-sessions/guest-session.service.server";
import { acceptInvitation } from "@/modules/invitations/invitation.service.server";
import { verifyGuestLocation } from "@/modules/location-verification/location.service.server";
import {
  generateOrRegenerateTableQr,
  revokeTableQr,
  validateQrToken,
} from "@/modules/qr-codes/qr.service.server";
import { createRestaurant } from "@/modules/restaurants/restaurant.service.server";
import { GUEST_SESSION_COOKIE_NAME } from "@/modules/security/session-cookie.server";
import {
  decideSuspiciousSession,
  listSessionsForStaffReview,
} from "@/modules/session-approval/approval.service.server";
import {
  createTable,
  getBranchTables,
  setTableStatus,
} from "@/modules/tables/table.service.server";
import { InMemoryPhase2Harness } from "../helpers/in-memory-phase2";

function extractCookieToken(setCookieHeader?: string): string {
  if (!setCookieHeader) throw new Error("Expected Set-Cookie header");
  const match = setCookieHeader.match(new RegExp(`${GUEST_SESSION_COOKIE_NAME}=([^;]+)`));
  if (!match?.[1]) throw new Error("Missing guest session cookie token");
  return decodeURIComponent(match[1]);
}

function guestRequest(
  path: string,
  options?: { cookieToken?: string; ip?: string; method?: string },
): Request {
  const headers: Record<string, string> = {
    Origin: "http://localhost:5173",
    "x-forwarded-for": options?.ip ?? "203.0.113.10",
  };
  if (options?.cookieToken) {
    headers["Cookie"] = `${GUEST_SESSION_COOKIE_NAME}=${options.cookieToken}`;
  }
  return new Request(`http://localhost:5173${path}`, {
    method: options?.method ?? "POST",
    headers,
  });
}

describe("DineFlow Phase 2 — Tables, Secure QR, Guest Sessions, GPS Geofence & Staff Approval", () => {
  let p2: InMemoryPhase2Harness;
  let ownerA: ReturnType<InMemoryPhase2Harness["base"]["registerUser"]>;
  let staffA: ReturnType<InMemoryPhase2Harness["base"]["registerUser"]>;
  let ownerB: ReturnType<InMemoryPhase2Harness["base"]["registerUser"]>;
  let tenantA: { restaurantId: string; branchId: string };
  let tenantB: { restaurantId: string; branchId: string };

  beforeEach(async () => {
    resetRateLimits();
    process.env["APP_URL"] = "http://localhost:5173";
    p2 = new InMemoryPhase2Harness();

    const superAdmin = p2.base.registerUser({
      email: "superadmin@dineflow.io",
      fullName: "Platform Admin",
      isPlatformAdmin: true,
    });
    ownerA = p2.base.registerUser({ email: "owner-a@spicegarden.com", fullName: "Owner A" });
    staffA = p2.base.registerUser({ email: "staff-a@spicegarden.com", fullName: "Staff A" });
    ownerB = p2.base.registerUser({ email: "owner-b@oceanbreeze.com", fullName: "Owner B" });

    const createdA = await createRestaurant(
      superAdmin.request(),
      {
        name: "Spice Garden",
        slug: "spice-garden",
        email: "info@spicegarden.com",
        phone: "+92 21 35870000",
        address: "Clifton, Karachi",
        branchName: "Clifton Main",
        branchAddress: "Block 4, Clifton",
        latitude: 24.8138,
        longitude: 67.0303,
        timezone: "Asia/Karachi",
        geofenceRadiusM: 150,
        ownerEmail: "owner-a@spicegarden.com",
      },
      {
        authRepo: p2.base.authRepo,
        restaurantRepo: p2.base.restaurantRepo,
        sendEmail: p2.base.sendEmail,
      },
    );
    const createdB = await createRestaurant(
      superAdmin.request(),
      {
        name: "Ocean Breeze",
        slug: "ocean-breeze",
        email: "info@oceanbreeze.com",
        phone: "+92 21 35871111",
        address: "DHA, Karachi",
        branchName: "DHA Phase 6",
        branchAddress: "Khayaban-e-Shahbaz",
        latitude: 24.793,
        longitude: 67.064,
        timezone: "Asia/Karachi",
        geofenceRadiusM: 120,
        ownerEmail: "owner-b@oceanbreeze.com",
      },
      {
        authRepo: p2.base.authRepo,
        restaurantRepo: p2.base.restaurantRepo,
        sendEmail: p2.base.sendEmail,
      },
    );

    const tokenA = new URL(createdA.emailDelivery.inviteUrl).searchParams.get("token")!;
    const tokenB = new URL(createdB.emailDelivery.inviteUrl).searchParams.get("token")!;

    await acceptInvitation(
      ownerA.request(),
      { token: tokenA },
      { authRepo: p2.base.authRepo, invitationRepo: p2.base.invitationRepo },
    );
    await acceptInvitation(
      ownerB.request(),
      { token: tokenB },
      { authRepo: p2.base.authRepo, invitationRepo: p2.base.invitationRepo },
    );

    // Assign Staff A to Tenant A
    p2.base.memberships.push({
      id: "00000000-0000-4000-8000-000000000001",
      restaurantId: createdA.restaurantId,
      userId: staffA.user.id,
      role: "staff",
      status: "active",
      createdAt: new Date().toISOString(),
    });

    tenantA = { restaurantId: createdA.restaurantId, branchId: createdA.branchId };
    tenantB = { restaurantId: createdB.restaurantId, branchId: createdB.branchId };
  });

  it("1. creates branch tables, prevents duplicate table numbers, and enforces cross-tenant isolation", async () => {
    const t1 = await createTable(
      ownerA.request(),
      {
        branchId: tenantA.branchId,
        tableNumber: "T-01",
        displayName: "Window Booth 1",
        capacity: 4,
      },
      { authRepo: p2.base.authRepo, tableRepo: p2.tableRepo },
    );
    expect(t1.tableNumber).toBe("T-01");
    expect(t1.restaurantId).toBe(tenantA.restaurantId);

    // Duplicate table number (case-insensitive) in same branch -> ConflictError
    await expect(
      createTable(
        ownerA.request(),
        {
          branchId: tenantA.branchId,
          tableNumber: "t-01",
          displayName: "Duplicate Table",
          capacity: 2,
        },
        { authRepo: p2.base.authRepo, tableRepo: p2.tableRepo },
      ),
    ).rejects.toBeInstanceOf(ConflictError);

    // Cross-tenant isolation: Owner B cannot read or create tables in Tenant A's branch
    await expect(
      getBranchTables(
        ownerB.request("GET"),
        { branchId: tenantA.branchId },
        { authRepo: p2.base.authRepo, tableRepo: p2.tableRepo },
      ),
    ).rejects.toBeInstanceOf(AuthorizationError);

    await expect(
      createTable(
        ownerB.request(),
        {
          branchId: tenantA.branchId,
          tableNumber: "T-99",
          displayName: "Injected Table",
          capacity: 4,
        },
        { authRepo: p2.base.authRepo, tableRepo: p2.tableRepo },
      ),
    ).rejects.toBeInstanceOf(AuthorizationError);

    // Unauthorized role: Staff A cannot create tables (owner/manager only)
    await expect(
      createTable(
        staffA.request(),
        {
          branchId: tenantA.branchId,
          tableNumber: "T-02",
          displayName: "Staff Created",
          capacity: 2,
        },
        { authRepo: p2.base.authRepo, tableRepo: p2.tableRepo },
      ),
    ).rejects.toBeInstanceOf(AuthorizationError);
  });

  it("2. generates hashed QR tokens, invalidates old tokens on regeneration, and rejects invalid/expired/deactivated QR scans", async () => {
    const table = await createTable(
      ownerA.request(),
      {
        branchId: tenantA.branchId,
        tableNumber: "T-05",
        displayName: "Patio Table 5",
        capacity: 6,
      },
      { authRepo: p2.base.authRepo, tableRepo: p2.tableRepo },
    );

    const qr1 = await generateOrRegenerateTableQr(
      ownerA.request(),
      { tableId: table.id, expiresInDays: 7 },
      { authRepo: p2.base.authRepo, tableRepo: p2.tableRepo, qrRepo: p2.qrRepo },
    );

    // Only SHA-256 hash stored, never raw token
    const storedQr1 = p2.qrTokens.get(qr1.qrTokenId);
    expect(storedQr1?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(storedQr1?.tokenHash).not.toBe(qr1.rawToken);

    // Valid token validates cleanly
    const valid1 = await validateQrToken(qr1.rawToken, { qrRepo: p2.qrRepo });
    expect(valid1.valid).toBe(true);

    // Expired QR token check (advance clock 10 days)
    const futureNow = () => new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
    const expiredCheck = await validateQrToken(qr1.rawToken, {
      qrRepo: p2.qrRepo,
      now: futureNow,
    });
    expect(expiredCheck.valid).toBe(false);
    if (!expiredCheck.valid) expect(expiredCheck.reason).toBe("expired");

    // Regenerate QR -> old token invalidated immediately, new token active
    const qr2 = await generateOrRegenerateTableQr(
      ownerA.request(),
      { tableId: table.id },
      { authRepo: p2.base.authRepo, tableRepo: p2.tableRepo, qrRepo: p2.qrRepo },
    );
    expect(qr2.rawToken).not.toBe(qr1.rawToken);

    const valid2 = await validateQrToken(qr2.rawToken, { qrRepo: p2.qrRepo });
    expect(valid2.valid).toBe(true);

    // Invalid QR token -> rejected
    const invalidCheck = await validateQrToken("totally-invalid-token-123456789012345", {
      qrRepo: p2.qrRepo,
    });
    expect(invalidCheck.valid).toBe(false);
    if (!invalidCheck.valid) expect(invalidCheck.reason).toBe("invalid_token");

    // Deactivated table blocks new QR scans
    await setTableStatus(
      ownerA.request(),
      { tableId: table.id, status: "inactive" },
      { authRepo: p2.base.authRepo, tableRepo: p2.tableRepo },
    );
    const deactivatedCheck = await validateQrToken(qr2.rawToken, { qrRepo: p2.qrRepo });
    expect(deactivatedCheck.valid).toBe(false);
    if (!deactivatedCheck.valid) expect(deactivatedCheck.reason).toBe("table_inactive");

    // Revoking QR explicitly works and blocks validation
    await setTableStatus(
      ownerA.request(),
      { tableId: table.id, status: "active" },
      { authRepo: p2.base.authRepo, tableRepo: p2.tableRepo },
    );
    await revokeTableQr(
      ownerA.request(),
      { qrTokenId: qr2.qrTokenId },
      { authRepo: p2.base.authRepo, qrRepo: p2.qrRepo },
    );
    const revokedCheck = await validateQrToken(qr2.rawToken, { qrRepo: p2.qrRepo });
    expect(revokedCheck.valid).toBe(false);
    if (!revokedCheck.valid) expect(revokedCheck.reason).toBe("revoked");
  });

  it("3. creates HTTP-only guest sessions, reuses duplicate scan sessions, verifies GPS inside geofence, and handles session expiration & revocation", async () => {
    const table = await createTable(
      ownerA.request(),
      {
        branchId: tenantA.branchId,
        tableNumber: "T-10",
        displayName: "Main Hall 10",
        capacity: 4,
      },
      { authRepo: p2.base.authRepo, tableRepo: p2.tableRepo },
    );
    const qr = await generateOrRegenerateTableQr(
      ownerA.request(),
      { tableId: table.id },
      { authRepo: p2.base.authRepo, tableRepo: p2.tableRepo, qrRepo: p2.qrRepo },
    );

    // First scan creates temporary guest session + sets HTTP-only cookie
    const scan1 = await startGuestSessionFromQr(
      guestRequest("/api/guest/scan"),
      { token: qr.rawToken },
      { qrRepo: p2.qrRepo, sessionRepo: p2.sessionRepo },
    );
    expect(scan1.reusedExistingSession).toBe(false);
    expect(scan1.session.status).toBe("pending_verification");
    expect(scan1.setCookieHeader).toContain("HttpOnly");
    const cookieToken = extractCookieToken(scan1.setCookieHeader);

    // Duplicate session request with same cookie reuses existing session instead of creating duplicates
    const scan2 = await startGuestSessionFromQr(
      guestRequest("/api/guest/scan", { cookieToken }),
      { token: qr.rawToken },
      { qrRepo: p2.qrRepo, sessionRepo: p2.sessionRepo },
    );
    expect(scan2.reusedExistingSession).toBe(true);
    expect(scan2.session.sessionId).toBe(scan1.session.sessionId);

    // Mocked GPS coordinates INSIDE 150m geofence with good accuracy -> auto-verified active
    const verified = await verifyGuestLocation(
      guestRequest("/api/guest/verify-location", { cookieToken }),
      {
        outcome: "coordinates",
        latitude: 24.814,
        longitude: 67.0303,
        accuracyM: 15,
      },
      { sessionRepo: p2.sessionRepo },
    );
    expect(verified.outcome).toBe("verified");
    expect(verified.gpsStatus).toBe("ok");
    expect(verified.session.status).toBe("active");

    // Session expiration check (advance clock 4 hours past 3-hour TTL)
    const expiredView = await getPublicGuestSession(
      guestRequest("/api/guest/session", { cookieToken, method: "GET" }),
      {
        sessionRepo: p2.sessionRepo,
        now: () => new Date(Date.now() + 4 * 60 * 60 * 1000),
      },
    );
    expect(expiredView.status).toBe("expired");

    // Create a fresh session and test staff revocation
    const scan3 = await startGuestSessionFromQr(
      guestRequest("/api/guest/scan", { ip: "203.0.113.11" }),
      { token: qr.rawToken },
      { qrRepo: p2.qrRepo, sessionRepo: p2.sessionRepo },
    );
    const cookie3 = extractCookieToken(scan3.setCookieHeader);
    await verifyGuestLocation(
      guestRequest("/api/guest/verify-location", { cookieToken: cookie3, ip: "203.0.113.11" }),
      { outcome: "coordinates", latitude: 24.8138, longitude: 67.0303, accuracyM: 10 },
      { sessionRepo: p2.sessionRepo },
    );

    const revoked = await decideSuspiciousSession(
      staffA.request(),
      { sessionId: scan3.session.sessionId, decision: "revoke", note: "Guests left table" },
      { authRepo: p2.base.authRepo, approvalRepo: p2.approvalRepo },
    );
    expect(revoked.status).toBe("revoked");

    await expect(
      verifyGuestLocation(
        guestRequest("/api/guest/verify-location", { cookieToken: cookie3 }),
        { outcome: "coordinates", latitude: 24.8138, longitude: 67.0303, accuracyM: 10 },
        { sessionRepo: p2.sessionRepo },
      ),
    ).rejects.toBeInstanceOf(AuthorizationError);
  });

  it("4. flags outside-geofence, permission-denied, and poor-accuracy GPS for staff approval, enforces authorization on approval, and records audit logs", async () => {
    const table = await createTable(
      ownerA.request(),
      {
        branchId: tenantA.branchId,
        tableNumber: "T-20",
        displayName: "Terrace 20",
        capacity: 4,
      },
      { authRepo: p2.base.authRepo, tableRepo: p2.tableRepo },
    );
    const qr = await generateOrRegenerateTableQr(
      ownerA.request(),
      { tableId: table.id },
      { authRepo: p2.base.authRepo, tableRepo: p2.tableRepo, qrRepo: p2.qrRepo },
    );

    // Case A: GPS outside geofence (~1.1km away)
    const scanOutside = await startGuestSessionFromQr(
      guestRequest("/api/guest/scan", { ip: "198.51.100.1" }),
      { token: qr.rawToken },
      { qrRepo: p2.qrRepo, sessionRepo: p2.sessionRepo },
    );
    const cookieOutside = extractCookieToken(scanOutside.setCookieHeader);
    const resOutside = await verifyGuestLocation(
      guestRequest("/api/guest/verify-location", {
        cookieToken: cookieOutside,
        ip: "198.51.100.1",
      }),
      { outcome: "coordinates", latitude: 24.824, longitude: 67.0303, accuracyM: 20 },
      { sessionRepo: p2.sessionRepo },
    );
    expect(resOutside.outcome).toBe("pending_staff_approval");
    expect(resOutside.gpsStatus).toBe("outside_geofence");
    expect(resOutside.session.status).toBe("pending_staff_approval");

    // Case B: GPS permission denied
    const scanDenied = await startGuestSessionFromQr(
      guestRequest("/api/guest/scan", { ip: "198.51.100.2" }),
      { token: qr.rawToken },
      { qrRepo: p2.qrRepo, sessionRepo: p2.sessionRepo },
    );
    const cookieDenied = extractCookieToken(scanDenied.setCookieHeader);
    const resDenied = await verifyGuestLocation(
      guestRequest("/api/guest/verify-location", { cookieToken: cookieDenied, ip: "198.51.100.2" }),
      { outcome: "permission_denied" },
      { sessionRepo: p2.sessionRepo },
    );
    expect(resDenied.outcome).toBe("pending_staff_approval");
    expect(resDenied.gpsStatus).toBe("permission_denied");

    // Case C: Poor GPS accuracy (500m error radius)
    const scanPoor = await startGuestSessionFromQr(
      guestRequest("/api/guest/scan", { ip: "198.51.100.3" }),
      { token: qr.rawToken },
      { qrRepo: p2.qrRepo, sessionRepo: p2.sessionRepo },
    );
    const cookiePoor = extractCookieToken(scanPoor.setCookieHeader);
    const resPoor = await verifyGuestLocation(
      guestRequest("/api/guest/verify-location", { cookieToken: cookiePoor, ip: "198.51.100.3" }),
      { outcome: "coordinates", latitude: 24.8138, longitude: 67.0303, accuracyM: 500 },
      { sessionRepo: p2.sessionRepo },
    );
    expect(resPoor.outcome).toBe("pending_staff_approval");
    expect(resPoor.gpsStatus).toBe("poor_accuracy");

    // Customer cannot approve their own session (unauthenticated)
    await expect(
      decideSuspiciousSession(
        guestRequest("/api/staff/sessions", { cookieToken: cookieOutside }),
        { sessionId: scanOutside.session.sessionId, decision: "approve" },
        { authRepo: p2.base.authRepo, approvalRepo: p2.approvalRepo },
      ),
    ).rejects.toBeInstanceOf(AuthenticationError);

    // Cross-tenant Owner B cannot view or approve Tenant A's suspicious sessions
    await expect(
      listSessionsForStaffReview(
        ownerB.request("GET"),
        { restaurantId: tenantA.restaurantId, statusFilter: "pending_staff_approval" },
        { authRepo: p2.base.authRepo, approvalRepo: p2.approvalRepo },
      ),
    ).rejects.toBeInstanceOf(AuthorizationError);

    await expect(
      decideSuspiciousSession(
        ownerB.request(),
        { sessionId: scanOutside.session.sessionId, decision: "approve" },
        { authRepo: p2.base.authRepo, approvalRepo: p2.approvalRepo },
      ),
    ).rejects.toBeInstanceOf(AuthorizationError);

    // Authorized Staff A lists pending sessions and approves one, rejects another
    const queue = await listSessionsForStaffReview(
      staffA.request("GET"),
      { restaurantId: tenantA.restaurantId, statusFilter: "pending_staff_approval" },
      { authRepo: p2.base.authRepo, approvalRepo: p2.approvalRepo },
    );
    expect(queue).toHaveLength(3);

    const approved = await decideSuspiciousSession(
      staffA.request(),
      {
        sessionId: scanOutside.session.sessionId,
        decision: "approve",
        note: "Verified guest seated at Terrace 20",
      },
      { authRepo: p2.base.authRepo, approvalRepo: p2.approvalRepo },
    );
    expect(approved.status).toBe("active");
    expect(approved.verificationStatus).toBe("staff_approved");

    const rejected = await decideSuspiciousSession(
      staffA.request(),
      {
        sessionId: scanDenied.session.sessionId,
        decision: "reject",
        note: "Table is empty",
      },
      { authRepo: p2.base.authRepo, approvalRepo: p2.approvalRepo },
    );
    expect(rejected.status).toBe("rejected");
    expect(rejected.verificationStatus).toBe("staff_rejected");

    // Audit log recorded both staff decisions
    expect(
      p2.base.auditLogs.some(
        (l) =>
          l.action === "session.staff_approved" && l.entityId === scanOutside.session.sessionId,
      ),
    ).toBe(true);
    expect(
      p2.base.auditLogs.some(
        (l) => l.action === "session.staff_rejected" && l.entityId === scanDenied.session.sessionId,
      ),
    ).toBe(true);
  });

  it("5. enforces rate limiting on QR scan abuse", async () => {
    const attackerIp = "198.51.100.99";
    for (let i = 0; i < 25; i++) {
      await expect(
        startGuestSessionFromQr(
          guestRequest("/api/guest/scan", { ip: attackerIp }),
          { token: `invalid-probing-token-${String(i).padStart(16, "0")}` },
          { qrRepo: p2.qrRepo, sessionRepo: p2.sessionRepo },
        ),
      ).rejects.toBeInstanceOf(ValidationError);
    }

    // 26th request within the same minute must hit RateLimitError
    await expect(
      startGuestSessionFromQr(
        guestRequest("/api/guest/scan", { ip: attackerIp }),
        { token: "invalid-probing-token-0000000000000026" },
        { qrRepo: p2.qrRepo, sessionRepo: p2.sessionRepo },
      ),
    ).rejects.toBeInstanceOf(RateLimitError);
  });
});
