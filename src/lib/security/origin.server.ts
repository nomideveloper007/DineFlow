import { AuthorizationError } from "@/lib/errors/app-error";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function enforceSameOrigin(request: Request): void {
  if (SAFE_METHODS.has(request.method.toUpperCase())) {
    return;
  }

  const originHeader = request.headers.get("origin");
  const refererHeader = request.headers.get("referer");
  const candidate = originHeader ?? refererHeader;

  if (!candidate) {
    throw new AuthorizationError("Cross-site request blocked: missing Origin header.");
  }

  let candidateOrigin: string;
  try {
    candidateOrigin = new URL(candidate).origin;
  } catch {
    throw new AuthorizationError("Cross-site request blocked: malformed Origin header.");
  }

  const requestOrigin = new URL(request.url).origin;
  const configuredAppUrl = process.env["APP_URL"]?.trim();
  let configuredOrigin: string | null = null;
  if (configuredAppUrl) {
    try {
      configuredOrigin = new URL(configuredAppUrl).origin;
    } catch {
      configuredOrigin = null;
    }
  }

  if (candidateOrigin !== requestOrigin && candidateOrigin !== configuredOrigin) {
    throw new AuthorizationError("Cross-site request blocked: untrusted origin.");
  }
}
