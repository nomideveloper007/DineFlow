import { createHash, randomBytes } from "node:crypto";
import { ValidationError } from "@/lib/errors/app-error";

export const INVITATION_EXPIRY_HOURS = 72;

export interface GeneratedInvitationToken {
  rawToken: string;
  tokenHash: string;
  expiresAt: string;
}

export function hashInvitationToken(rawToken: string): string {
  const normalized = rawToken.trim();
  if (normalized.length < 32) {
    throw new ValidationError("Invitation token is malformed or incomplete.");
  }
  return createHash("sha256").update(normalized, "utf8").digest("hex");
}

export function generateInvitationToken(
  expiryHours = INVITATION_EXPIRY_HOURS,
  now = new Date(),
): GeneratedInvitationToken {
  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = hashInvitationToken(rawToken);
  const expiresAt = new Date(now.getTime() + expiryHours * 60 * 60 * 1000).toISOString();

  return {
    rawToken,
    tokenHash,
    expiresAt,
  };
}
