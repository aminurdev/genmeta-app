import { NextRequest } from "next/server";
import { z } from "zod";
import { ALLOWED_ACTORS } from "@/lib/apify/types";
import {
  checkRateLimit,
  extractApifyToken,
  getApifyApiBase,
  secureJsonResponse,
  validateApifyResourceId,
  verifySameOrigin,
} from "@/lib/apify/server-security";

export const dynamic = "force-dynamic";

const cleanupSchema = z.object({
  runId: z.string().trim().optional(),
  datasetId: z.string().trim().optional(),
  keyValueStoreId: z.string().trim().optional(),
  requestQueueId: z.string().trim().optional(),
  purgeAllAdobeStockRuns: z.boolean().optional(),
});

const TERMINAL_STATUSES = new Set([
  "SUCCEEDED",
  "FAILED",
  "TIMED-OUT",
  "ABORTED",
]);

async function deleteResource(url: string, token: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok || res.status === 204 || res.status === 404;
  } catch {
    return false;
  }
}

async function deleteSingleRunAndStorages(
  token: string,
  ids: {
    runId?: string;
    datasetId?: string;
    keyValueStoreId?: string;
    requestQueueId?: string;
  }
) {
  const base = getApifyApiBase();
  let { datasetId, keyValueStoreId, requestQueueId } = ids;
  const { runId } = ids;

  // If runId is provided and any storage ID is missing, look it up so nothing is missed
  if (
    runId &&
    validateApifyResourceId(runId) &&
    (!datasetId || !keyValueStoreId || !requestQueueId)
  ) {
    try {
      const runRes = await fetch(
        `${base}/actor-runs/${encodeURIComponent(runId)}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
          cache: "no-store",
          signal: AbortSignal.timeout(8_000),
        }
      );
      if (runRes.ok) {
        const json = await runRes.json().catch(() => null);
        const d = json?.data;
        if (d) {
          datasetId = datasetId || d.defaultDatasetId;
          keyValueStoreId = keyValueStoreId || d.defaultKeyValueStoreId;
          requestQueueId = requestQueueId || d.defaultRequestQueueId;
        }
      }
    } catch {
      // Proceed with whatever IDs we already have
    }
  }

  // Step 1: Delete all default storages explicitly (Apify does NOT cascade-delete them with the run)
  const [datasetDeleted, kvsDeleted, queueDeleted] = await Promise.all([
    datasetId && validateApifyResourceId(datasetId)
      ? deleteResource(
          `${base}/datasets/${encodeURIComponent(datasetId)}`,
          token
        )
      : Promise.resolve(false),
    keyValueStoreId && validateApifyResourceId(keyValueStoreId)
      ? deleteResource(
          `${base}/key-value-stores/${encodeURIComponent(keyValueStoreId)}`,
          token
        )
      : Promise.resolve(false),
    requestQueueId && validateApifyResourceId(requestQueueId)
      ? deleteResource(
          `${base}/request-queues/${encodeURIComponent(requestQueueId)}`,
          token
        )
      : Promise.resolve(false),
  ]);

  // Step 2: Delete the finished actor run record + execution log (retry once if transitioning)
  let runDeleted = false;
  if (runId && validateApifyResourceId(runId)) {
    const runUrl = `${base}/actor-runs/${encodeURIComponent(runId)}`;
    runDeleted = await deleteResource(runUrl, token);
    if (!runDeleted) {
      await new Promise((r) => setTimeout(r, 600));
      runDeleted = await deleteResource(runUrl, token);
    }
  }

  return {
    dataset: datasetDeleted,
    keyValueStore: kvsDeleted,
    requestQueue: queueDeleted,
    run: runDeleted,
  };
}

export async function POST(request: NextRequest) {
  const originCheck = verifySameOrigin(request);
  if (!originCheck.ok) {
    return secureJsonResponse({ error: originCheck.error }, 403);
  }

  const rl = checkRateLimit(request, "apify-cleanup", 30, 60_000);
  if (!rl.allowed) {
    return secureJsonResponse(
      { error: `Rate limit reached. Retry in ${rl.retryAfterSecs}s.` },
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

  const parsed = cleanupSchema.safeParse(body);
  if (!parsed.success) {
    return secureJsonResponse({ error: "Invalid cleanup parameters." }, 400);
  }

  const token = tokenResult.token;
  const base = getApifyApiBase();

  // Optional: purge all finished Adobe Stock Scraper & Analyzer runs/storages in the user's Apify account
  if (parsed.data.purgeAllAdobeStockRuns) {
    let deletedRuns = 0;
    let deletedStorages = 0;

    for (const actorConfig of Object.values(ALLOWED_ACTORS)) {
      try {
        const listRes = await fetch(
          `${base}/acts/${encodeURIComponent(actorConfig.apiId)}/runs?limit=50&desc=true`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "application/json",
            },
            cache: "no-store",
            signal: AbortSignal.timeout(12_000),
          }
        );
        if (!listRes.ok) continue;
        const json = await listRes.json().catch(() => null);
        const items: Array<Record<string, unknown>> = Array.isArray(
          json?.data?.items
        )
          ? json.data.items
          : [];

        const finished = items.filter(
          (item) =>
            typeof item.status === "string" &&
            TERMINAL_STATUSES.has(item.status)
        );

        // Process in small batches of 5 to stay well within Apify API limits
        for (let i = 0; i < finished.length; i += 5) {
          const batch = finished.slice(i, i + 5);
          const results = await Promise.all(
            batch.map((run) =>
              deleteSingleRunAndStorages(token, {
                runId: typeof run.id === "string" ? run.id : undefined,
                datasetId:
                  typeof run.defaultDatasetId === "string"
                    ? run.defaultDatasetId
                    : undefined,
                keyValueStoreId:
                  typeof run.defaultKeyValueStoreId === "string"
                    ? run.defaultKeyValueStoreId
                    : undefined,
                requestQueueId:
                  typeof run.defaultRequestQueueId === "string"
                    ? run.defaultRequestQueueId
                    : undefined,
              })
            )
          );
          for (const res of results) {
            if (res.run) deletedRuns += 1;
            if (res.dataset) deletedStorages += 1;
            if (res.keyValueStore) deletedStorages += 1;
            if (res.requestQueue) deletedStorages += 1;
          }
        }
      } catch {
        // Continue to next actor
      }
    }

    return secureJsonResponse({
      purged: {
        runs: deletedRuns,
        storages: deletedStorages,
      },
    });
  }

  const cleaned = await deleteSingleRunAndStorages(token, {
    runId: parsed.data.runId,
    datasetId: parsed.data.datasetId,
    keyValueStoreId: parsed.data.keyValueStoreId,
    requestQueueId: parsed.data.requestQueueId,
  });

  return secureJsonResponse({ cleaned });
}
