import { RateLimitError } from "@/lib/errors/app-error";

interface BucketEntry {
  timestamps: number[];
}

const buckets = new Map<string, BucketEntry>();

export interface RateLimitOptions {
  bucket: string;
  key: string;
  limit: number;
  windowMs: number;
  nowMs?: number | undefined;
}

export function getClientIdentifier(request?: Request | null): string {
  if (!request) return "local";
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "anonymous";
}

export function enforceRateLimit(options: RateLimitOptions): void {
  const now = options.nowMs ?? Date.now();
  const compositeKey = `${options.bucket}:${options.key}`;
  const cutoff = now - options.windowMs;

  const existing = buckets.get(compositeKey);
  const activeTimestamps = (existing?.timestamps ?? []).filter((ts) => ts > cutoff);

  if (activeTimestamps.length >= options.limit) {
    const oldest = activeTimestamps[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
    buckets.set(compositeKey, { timestamps: activeTimestamps });
    throw new RateLimitError(retryAfterSeconds);
  }

  activeTimestamps.push(now);
  buckets.set(compositeKey, { timestamps: activeTimestamps });
}

export function resetRateLimits(): void {
  buckets.clear();
}
