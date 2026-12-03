import { NextRequest } from "next/server";
import {
  checkRateLimit,
  extractApifyToken,
  extractSafeApifyErrorMessage,
  getApifyApiBase,
  mapApifyHttpError,
  secureJsonResponse,
  validateApifyResourceId,
  verifySameOrigin,
} from "@/lib/apify/server-security";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ datasetId: string }> }
) {
  const originCheck = verifySameOrigin(request);
  if (!originCheck.ok) {
    return secureJsonResponse({ error: originCheck.error }, 403);
  }

  const rl = checkRateLimit(request, "apify-dataset", 60, 60_000);
  if (!rl.allowed) {
    return secureJsonResponse(
      { error: `Too many dataset requests. Retry in ${rl.retryAfterSecs}s.` },
      429
    );
  }

  const tokenResult = extractApifyToken(request);
  if (!tokenResult.token) {
    return secureJsonResponse(
      { error: tokenResult.error || "Missing API token" },
      tokenResult.status || 401
    );
  }

  const { datasetId } = await context.params;
  if (!validateApifyResourceId(datasetId)) {
    return secureJsonResponse({ error: "Invalid Apify dataset ID format." }, 400);
  }

  const rawLimit = Number(request.nextUrl.searchParams.get("limit") || "1000");
  const rawOffset = Number(request.nextUrl.searchParams.get("offset") || "0");
  const limit = Number.isFinite(rawLimit)
    ? Math.min(1000, Math.max(1, Math.floor(rawLimit)))
    : 1000;
  const offset = Number.isFinite(rawOffset)
    ? Math.max(0, Math.floor(rawOffset))
    : 0;

  try {
    const url = `${getApifyApiBase()}/datasets/${encodeURIComponent(
      datasetId
    )}/items?clean=true&limit=${limit}&offset=${offset}`;

    const res = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${tokenResult.token}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      const safeDetail = extractSafeApifyErrorMessage(errJson);
      const mapped = mapApifyHttpError(res.status, safeDetail);
      return secureJsonResponse({ error: mapped.message }, mapped.status);
    }

    const items = await res.json().catch(() => []);
    const safeItems = Array.isArray(items) ? items : [];
    const totalHeader = Number(res.headers.get("x-apify-pagination-total"));
    const total = Number.isFinite(totalHeader) ? totalHeader : safeItems.length;

    return secureJsonResponse({
      items: safeItems,
      total,
      count: safeItems.length,
      offset,
      limit,
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === "TimeoutError";
    return secureJsonResponse(
      {
        error: isTimeout
          ? "Timed out fetching dataset items from Apify."
          : "Network error while fetching Apify dataset items.",
      },
      504
    );
  }
}
