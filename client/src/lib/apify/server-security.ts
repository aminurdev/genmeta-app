import { NextRequest, NextResponse } from "next/server";

const APIFY_API_BASE = "https://api.apify.com/v2";
const TOKEN_FORMAT_REGEX = /^[A-Za-z0-9._-]{16,256}$/;
const RESOURCE_ID_REGEX = /^[A-Za-z0-9]{10,40}$/;

// Lightweight in-memory sliding-window rate limiter per IP + bucket
const rateLimitStore = new Map<string, number[]>();
const MAX_RATE_LIMIT_KEYS = 5000;

export function getApifyApiBase(): string {
  return APIFY_API_BASE;
}

export function secureJsonResponse<T>(data: T, status = 200): NextResponse<T> {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, private",
      Pragma: "no-cache",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
    },
  });
}

export function verifySameOrigin(request: NextRequest): {
  ok: boolean;
  error?: string;
} {
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (
    secFetchSite &&
    secFetchSite !== "same-origin" &&
    secFetchSite !== "same-site" &&
    secFetchSite !== "none"
  ) {
    return { ok: false, error: "Cross-site requests are not permitted." };
  }

  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) {
        return { ok: false, error: "Request origin does not match host." };
      }
    } catch {
      return { ok: false, error: "Invalid request origin header." };
    }
  }

  return { ok: true };
}

export function extractApifyToken(request: NextRequest): {
  token?: string;
  error?: string;
  status?: number;
} {
  // Reject tokens passed via query string so credentials never appear in URL logs
  if (request.nextUrl.searchParams.has("token")) {
    return {
      error:
        "Do not send Apify tokens in URL query parameters. Use the Authorization: Bearer header.",
      status: 400,
    };
  }

  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return {
      error: "Missing Apify API token. Enter your personal Apify API token first.",
      status: 401,
    };
  }

  const token = authHeader.slice(7).trim();
  if (!TOKEN_FORMAT_REGEX.test(token)) {
    return {
      error:
        "Invalid Apify API token format. Tokens usually start with 'apify_api_' and contain no spaces.",
      status: 400,
    };
  }

  return { token };
}

export function validateApifyResourceId(id: string): boolean {
  return RESOURCE_ID_REGEX.test(id);
}

export function checkRateLimit(
  request: NextRequest,
  bucket: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSecs?: number } {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local";

  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const windowStart = now - windowMs;

  if (rateLimitStore.size > MAX_RATE_LIMIT_KEYS) {
    for (const [k, timestamps] of rateLimitStore.entries()) {
      const active = timestamps.filter((t) => t > windowStart);
      if (active.length === 0) rateLimitStore.delete(k);
      else rateLimitStore.set(k, active);
    }
  }

  const existing = (rateLimitStore.get(key) || []).filter((t) => t > windowStart);
  if (existing.length >= maxRequests) {
    const oldest = existing[0] ?? now;
    const retryAfterSecs = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    return { allowed: false, retryAfterSecs };
  }

  existing.push(now);
  rateLimitStore.set(key, existing);
  return { allowed: true };
}

export function mapApifyHttpError(
  status: number,
  fallbackDetail?: string
): { message: string; status: number } {
  if (status === 401) {
    return {
      status: 401,
      message:
        "Authentication failed: your Apify API token is invalid or has been revoked.",
    };
  }
  if (status === 402) {
    return {
      status: 402,
      message:
        "Apify usage limit reached or insufficient credits on your Apify account.",
    };
  }
  if (status === 403) {
    return {
      status: 403,
      message:
        "Your Apify API token does not have permission to access this actor or resource.",
    };
  }
  if (status === 404) {
    return {
      status: 404,
      message: "Requested Apify run or dataset was not found.",
    };
  }
  if (status === 429) {
    return {
      status: 429,
      message: "Apify API rate limit reached. Please wait a few seconds and try again.",
    };
  }
  if (status >= 400 && status < 500) {
    return {
      status,
      message: fallbackDetail || "Apify rejected the request parameters.",
    };
  }
  return {
    status: 502,
    message: "Apify service returned an unexpected error. Please try again.",
  };
}

export function extractSafeApifyErrorMessage(payload: unknown): string | undefined {
  if (
    payload &&
    typeof payload === "object" &&
    "error" in payload &&
    payload.error &&
    typeof payload.error === "object" &&
    "message" in payload.error &&
    typeof payload.error.message === "string"
  ) {
    // Strip anything resembling an Apify token if ever echoed back
    return payload.error.message
      .replace(/apify_api_[A-Za-z0-9._-]+/g, "[REDACTED]")
      .slice(0, 300);
  }
  return undefined;
}
