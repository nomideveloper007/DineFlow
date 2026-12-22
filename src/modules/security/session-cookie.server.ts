import { createHash, randomBytes } from "node:crypto";
import { ValidationError } from "@/lib/errors/app-error";

export const GUEST_SESSION_COOKIE_NAME = "dineflow_guest_session";
export const DEFAULT_GUEST_SESSION_TTL_MINUTES = 180; // 3 hours

export function hashOpaqueToken(rawToken: string, label = "Token"): string {
  const normalized = rawToken.trim();
  if (normalized.length < 24 || normalized.length > 256) {
    throw new ValidationError(`${label} is malformed or incomplete.`);
  }
  return createHash("sha256").update(normalized, "utf8").digest("hex");
}

/**
 * Generates a 256-bit cryptographically random URL-safe opaque token for QR codes.
 * Only the SHA-256 hash is persisted in PostgreSQL.
 */
export function generateQrToken(): { rawToken: string; tokenHash: string } {
  const rawToken = randomBytes(32).toString("base64url");
  const tokenHash = hashOpaqueToken(rawToken, "QR token");
  return { rawToken, tokenHash };
}

/**
 * Generates a 256-bit cryptographically random guest session token.
 * Raw token is stored ONLY in an HTTP-only cookie; database stores only session_token_hash.
 */
export function generateGuestSessionToken(
  ttlMinutes = DEFAULT_GUEST_SESSION_TTL_MINUTES,
  now = new Date(),
): { rawToken: string; tokenHash: string; expiresAt: string; maxAgeSeconds: number } {
  const rawToken = randomBytes(32).toString("base64url");
  const tokenHash = hashOpaqueToken(rawToken, "Session token");
  const maxAgeSeconds = ttlMinutes * 60;
  const expiresAt = new Date(now.getTime() + maxAgeSeconds * 1000).toISOString();
  return { rawToken, tokenHash, expiresAt, maxAgeSeconds };
}

export function hashClientValue(value: string | null | undefined): string | null {
  if (!value) return null;
  const normalized = value.trim();
  if (!normalized) return null;
  return createHash("sha256").update(`dineflow:client:${normalized}`, "utf8").digest("hex");
}

export function parseCookieHeader(cookieHeader: string | null | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(";")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

export function extractGuestSessionCookie(request?: Request | null): string | null {
  if (!request) return null;
  const cookies = parseCookieHeader(request.headers.get("cookie"));
  const token = cookies[GUEST_SESSION_COOKIE_NAME];
  return token && token.trim().length >= 24 ? token.trim() : null;
}

export function buildGuestSessionSetCookieHeader(
  rawToken: string,
  maxAgeSeconds: number,
  request?: Request | null,
): string {
  const isHttps =
    process.env["NODE_ENV"] === "production" ||
    (request?.url ? request.url.startsWith("https://") : false);

  const parts = [
    `${GUEST_SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/",
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ];

  if (isHttps) {
    parts.push("Secure");
  }

  return parts.join("; ");
}

export function buildClearGuestSessionCookieHeader(request?: Request | null): string {
  return buildGuestSessionSetCookieHeader("", 0, request);
}
