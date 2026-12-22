import { describe, expect, it } from "vitest";
import { generateQrSvgString } from "@/modules/qr-codes/qr-svg";
import { calculateDistanceMeters, evaluateGeofence } from "@/modules/security/geofence";
import { assessSessionRisk } from "@/modules/security/risk-assessment.server";
import {
  buildGuestSessionSetCookieHeader,
  extractGuestSessionCookie,
  generateGuestSessionToken,
  generateQrToken,
  GUEST_SESSION_COOKIE_NAME,
  hashOpaqueToken,
} from "@/modules/security/session-cookie.server";
import { createTableSchema } from "@/modules/tables/table.schema";

describe("Phase 2 — Geofence, Risk Assessment, QR & Session Security Unit Tests", () => {
  it("calculates accurate server-side Haversine distances and geofence boundaries", () => {
    const branch = { latitude: 24.8138, longitude: 67.0303 };

    // Same point -> 0m
    expect(calculateDistanceMeters(branch, branch)).toBe(0);

    // ~50m north (0.00045 degrees latitude ~ 50m)
    const inside = evaluateGeofence(branch, { latitude: 24.81425, longitude: 67.0303 }, 150);
    expect(inside.withinGeofence).toBe(true);
    expect(inside.distanceMeters).toBeGreaterThan(40);
    expect(inside.distanceMeters).toBeLessThan(60);

    // ~1.1km north (0.01 degrees latitude ~ 1112m)
    const outside = evaluateGeofence(branch, { latitude: 24.8238, longitude: 67.0303 }, 150);
    expect(outside.withinGeofence).toBe(false);
    expect(outside.distanceMeters).toBeGreaterThan(1000);
  });

  it("auto-verifies low-risk GPS sessions inside geofence and flags suspicious sessions", () => {
    const normal = assessSessionRisk({
      gpsStatus: "ok",
      distanceMeters: 22,
      geofenceRadiusM: 150,
      accuracyMeters: 18,
      previousFailedAttempts: 0,
      recentSessionsFromIp: 1,
      activeSessionsOnTable: 0,
      recentInvalidQrScansFromIp: 0,
    });
    expect(normal.outcome).toBe("verified");
    expect(normal.riskScore).toBe(0);
    expect(normal.riskReasons).toHaveLength(0);

    const outside = assessSessionRisk({
      gpsStatus: "outside_geofence",
      distanceMeters: 820,
      geofenceRadiusM: 150,
      accuracyMeters: 25,
      previousFailedAttempts: 0,
      recentSessionsFromIp: 1,
      activeSessionsOnTable: 0,
      recentInvalidQrScansFromIp: 0,
    });
    expect(outside.outcome).toBe("pending_staff_approval");
    expect(outside.riskScore).toBeGreaterThanOrEqual(55);
    expect(outside.riskReasons[0]).toMatch(/outside the 150m branch geofence/i);

    const poorAccuracy = assessSessionRisk({
      gpsStatus: "poor_accuracy",
      distanceMeters: 30,
      geofenceRadiusM: 150,
      accuracyMeters: 420,
      previousFailedAttempts: 0,
      recentSessionsFromIp: 1,
      activeSessionsOnTable: 0,
      recentInvalidQrScansFromIp: 0,
    });
    expect(poorAccuracy.outcome).toBe("pending_staff_approval");
    expect(poorAccuracy.riskReasons.some((r) => /accuracy/i.test(r))).toBe(true);

    const permissionDenied = assessSessionRisk({
      gpsStatus: "permission_denied",
      distanceMeters: null,
      geofenceRadiusM: 150,
      accuracyMeters: null,
      previousFailedAttempts: 0,
      recentSessionsFromIp: 1,
      activeSessionsOnTable: 0,
      recentInvalidQrScansFromIp: 0,
    });
    expect(permissionDenied.outcome).toBe("pending_staff_approval");
    expect(permissionDenied.riskReasons.some((r) => /denied/i.test(r))).toBe(true);
  });

  it("generates cryptographically random QR & session tokens and sets secure HTTP-only cookies", () => {
    const qr1 = generateQrToken();
    const qr2 = generateQrToken();
    expect(qr1.rawToken).not.toBe(qr2.rawToken);
    expect(qr1.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(qr1.tokenHash).toBe(hashOpaqueToken(qr1.rawToken));

    const session = generateGuestSessionToken(120);
    expect(session.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(session.tokenHash).not.toBe(session.rawToken);

    const httpsReq = new Request("https://dineflow.example.com/api/guest/scan");
    const cookieHeader = buildGuestSessionSetCookieHeader(
      session.rawToken,
      session.maxAgeSeconds,
      httpsReq,
    );
    expect(cookieHeader).toContain(`${GUEST_SESSION_COOKIE_NAME}=`);
    expect(cookieHeader).toContain("HttpOnly");
    expect(cookieHeader).toContain("SameSite=Lax");
    expect(cookieHeader).toContain("Path=/");
    expect(cookieHeader).toContain("Secure");

    const parsedReq = new Request("https://dineflow.example.com/api/guest/session", {
      headers: { Cookie: `${GUEST_SESSION_COOKIE_NAME}=${session.rawToken}` },
    });
    expect(extractGuestSessionCookie(parsedReq)).toBe(session.rawToken);
  });

  it("renders valid scannable QR SVG markup for opaque scan URLs", () => {
    const { rawToken } = generateQrToken();
    const svg = generateQrSvgString(`https://dineflow.example.com/scan/${rawToken}`);
    expect(svg.startsWith("<svg ")).toBe(true);
    expect(svg).toContain('role="img"');
    expect(svg).toContain("<path d=");
    expect(svg.endsWith("</svg>")).toBe(true);
  });

  it("validates table creation inputs strictly", () => {
    const invalid = createTableSchema.safeParse({
      branchId: "not-a-uuid",
      tableNumber: "T 01!",
      displayName: "",
      capacity: 0,
    });
    expect(invalid.success).toBe(false);
  });
});
