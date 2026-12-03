import { NextRequest } from "next/server";
import {
  checkRateLimit,
  extractApifyToken,
  extractSafeApifyErrorMessage,
  getApifyApiBase,
  mapApifyHttpError,
  secureJsonResponse,
  verifySameOrigin,
} from "@/lib/apify/server-security";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const originCheck = verifySameOrigin(request);
  if (!originCheck.ok) {
    return secureJsonResponse({ error: originCheck.error }, 403);
  }

  const rl = checkRateLimit(request, "apify-verify", 20, 60_000);
  if (!rl.allowed) {
    return secureJsonResponse(
      { error: `Too many verification attempts. Retry in ${rl.retryAfterSecs}s.` },
      429
    );
  }

  const tokenResult = extractApifyToken(request);
  if (!tokenResult.token) {
    return secureJsonResponse(
      { error: tokenResult.error || "Invalid token" },
      tokenResult.status || 401
    );
  }

  try {
    const res = await fetch(`${getApifyApiBase()}/users/me`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${tokenResult.token}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });

    const json = await res.json().catch(() => null);

    if (!res.ok) {
      const safeDetail = extractSafeApifyErrorMessage(json);
      const mapped = mapApifyHttpError(res.status, safeDetail);
      return secureJsonResponse({ error: mapped.message }, mapped.status);
    }

    const userData = json?.data ?? {};
    return secureJsonResponse({
      valid: true,
      user: {
        id: String(userData.id || ""),
        username: String(userData.username || userData.profile?.name || "Apify User"),
        planName:
          typeof userData.plan?.id === "string"
            ? userData.plan.id
            : typeof userData.plan?.description === "string"
              ? userData.plan.description
              : undefined,
      },
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === "TimeoutError";
    return secureJsonResponse(
      {
        error: isTimeout
          ? "Timed out connecting to Apify. Please try again."
          : "Could not reach Apify API. Check your network and try again.",
      },
      504
    );
  }
}
