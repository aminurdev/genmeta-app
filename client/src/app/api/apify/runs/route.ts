import { NextRequest } from "next/server";
import { startRunRequestSchema } from "@/lib/apify/schemas";
import { ALLOWED_ACTORS } from "@/lib/apify/types";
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

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== "") {
      out[k] = v;
    }
  }
  return out;
}

export async function POST(request: NextRequest) {
  const originCheck = verifySameOrigin(request);
  if (!originCheck.ok) {
    return secureJsonResponse({ error: originCheck.error }, 403);
  }

  const rl = checkRateLimit(request, "apify-start-run", 15, 60_000);
  if (!rl.allowed) {
    return secureJsonResponse(
      { error: `Rate limit reached. Please wait ${rl.retryAfterSecs}s before starting another run.` },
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return secureJsonResponse({ error: "Invalid JSON payload." }, 400);
  }

  const parsed = startRunRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return secureJsonResponse(
      {
        error: firstIssue
          ? `${firstIssue.path.join(".") || "input"}: ${firstIssue.message}`
          : "Invalid actor input parameters.",
      },
      400
    );
  }

  const { actor, input } = parsed.data;
  const actorConfig = ALLOWED_ACTORS[actor];
  const cleanedInput = stripUndefined(input as Record<string, unknown>);

  try {
    const res = await fetch(
      `${getApifyApiBase()}/acts/${encodeURIComponent(actorConfig.apiId)}/runs`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenResult.token}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(cleanedInput),
        cache: "no-store",
        signal: AbortSignal.timeout(25_000),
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
        id: String(d.id || ""),
        actId: String(d.actId || actorConfig.apiId),
        actorKey: actor,
        status: d.status || "READY",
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
          ? "Timed out starting the Apify actor run."
          : "Failed to contact Apify API to start the run.",
      },
      504
    );
  }
}
