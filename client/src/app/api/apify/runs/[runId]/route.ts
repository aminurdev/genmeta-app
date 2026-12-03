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
  context: { params: Promise<{ runId: string }> }
) {
  const originCheck = verifySameOrigin(request);
  if (!originCheck.ok) {
    return secureJsonResponse({ error: originCheck.error }, 403);
  }

  const rl = checkRateLimit(request, "apify-poll-run", 120, 60_000);
  if (!rl.allowed) {
    return secureJsonResponse(
      { error: `Polling rate limit exceeded. Retry in ${rl.retryAfterSecs}s.` },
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

  const { runId } = await context.params;
  if (!validateApifyResourceId(runId)) {
    return secureJsonResponse({ error: "Invalid Apify run ID format." }, 400);
  }

  try {
    const res = await fetch(
      `${getApifyApiBase()}/actor-runs/${encodeURIComponent(runId)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${tokenResult.token}`,
          Accept: "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      }
    );

    const json = await res.json().catch(() => null);

    if (!res.ok) {
      const safeDetail = extractSafeApifyErrorMessage(json);
      const mapped = mapApifyHttpError(res.status, safeDetail);
      return secureJsonResponse({ error: mapped.message }, mapped.status);
    }

    const d = json?.data ?? {};
    return secureJsonResponse({
      run: {
        id: String(d.id || runId),
        actId: String(d.actId || ""),
        status: d.status || "RUNNING",
        statusMessage: typeof d.statusMessage === "string" ? d.statusMessage : null,
        startedAt: typeof d.startedAt === "string" ? d.startedAt : null,
        finishedAt: typeof d.finishedAt === "string" ? d.finishedAt : null,
        defaultDatasetId:
          typeof d.defaultDatasetId === "string" ? d.defaultDatasetId : null,
        defaultKeyValueStoreId:
          typeof d.defaultKeyValueStoreId === "string"
            ? d.defaultKeyValueStoreId
            : null,
        defaultRequestQueueId:
          typeof d.defaultRequestQueueId === "string"
            ? d.defaultRequestQueueId
            : null,
        usageTotalUsd:
          typeof d.usageTotalUsd === "number" ? d.usageTotalUsd : null,
        stats: d.stats
          ? {
              durationMillis: d.stats.durationMillis,
              runTimeSecs: d.stats.runTimeSecs,
              computeUnits: d.stats.computeUnits,
            }
          : undefined,
      },
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === "TimeoutError";
    return secureJsonResponse(
      {
        error: isTimeout
          ? "Timed out checking Apify run status."
          : "Network error while checking Apify run status.",
      },
      504
    );
  }
}
