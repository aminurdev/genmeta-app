import type {
  ActorKey,
  AnalyzerActorInput,
  ApifyRunInfo,
  ApifyUserSummary,
  ScraperActorInput,
} from "./types";

export class ApifyClientError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApifyClientError";
    this.status = status;
  }
}

async function parseResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : `Request failed with status ${res.status}`;
    throw new ApifyClientError(message, res.status);
  }
  return data as T;
}

function authHeaders(token: string, json = false): HeadersInit {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token.trim()}`,
    Accept: "application/json",
  };
  if (json) {
    headers["Content-Type"] = "application/json";
  }
  return headers;
}

export async function verifyApifyToken(
  token: string,
  signal?: AbortSignal
): Promise<{ valid: boolean; user: ApifyUserSummary }> {
  const res = await fetch("/api/apify/verify", {
    method: "POST",
    headers: authHeaders(token),
    cache: "no-store",
    signal,
  });
  return parseResponse(res);
}

export async function startActorRun(
  token: string,
  payload:
    | { actor: "scraper"; input: ScraperActorInput }
    | { actor: "analyzer"; input: AnalyzerActorInput },
  signal?: AbortSignal
): Promise<{ run: ApifyRunInfo }> {
  const res = await fetch("/api/apify/runs", {
    method: "POST",
    headers: authHeaders(token, true),
    body: JSON.stringify(payload),
    cache: "no-store",
    signal,
  });
  return parseResponse(res);
}

export async function getActorRunStatus(
  token: string,
  runId: string,
  signal?: AbortSignal
): Promise<{ run: ApifyRunInfo }> {
  const res = await fetch(`/api/apify/runs/${encodeURIComponent(runId)}`, {
    method: "GET",
    headers: authHeaders(token),
    cache: "no-store",
    signal,
  });
  return parseResponse(res);
}

export async function abortActorRun(
  token: string,
  runId: string
): Promise<{ run: ApifyRunInfo }> {
  const res = await fetch(`/api/apify/runs/${encodeURIComponent(runId)}/abort`, {
    method: "POST",
    headers: authHeaders(token),
    cache: "no-store",
  });
  return parseResponse(res);
}

export async function fetchDatasetItems(
  token: string,
  datasetId: string,
  options?: { limit?: number; offset?: number; signal?: AbortSignal }
): Promise<{
  items: Record<string, unknown>[];
  total: number;
  count: number;
  offset: number;
  limit: number;
}> {
  const limit = options?.limit ?? 1000;
  const offset = options?.offset ?? 0;
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });
  const res = await fetch(
    `/api/apify/datasets/${encodeURIComponent(datasetId)}?${params.toString()}`,
    {
      method: "GET",
      headers: authHeaders(token),
      cache: "no-store",
      signal: options?.signal,
    }
  );
  return parseResponse(res);
}

export async function cleanupApifyRunStorage(
  token: string,
  ids: {
    runId?: string | null;
    datasetId?: string | null;
    keyValueStoreId?: string | null;
    requestQueueId?: string | null;
  }
): Promise<{
  cleaned: {
    dataset: boolean;
    keyValueStore: boolean;
    requestQueue: boolean;
    run: boolean;
  };
}> {
  const res = await fetch("/api/apify/cleanup", {
    method: "POST",
    headers: authHeaders(token, true),
    body: JSON.stringify({
      runId: ids.runId || undefined,
      datasetId: ids.datasetId || undefined,
      keyValueStoreId: ids.keyValueStoreId || undefined,
      requestQueueId: ids.requestQueueId || undefined,
    }),
    cache: "no-store",
    keepalive: true,
  });
  return parseResponse(res);
}

export async function purgeAllAdobeStockApifyStorage(
  token: string
): Promise<{ purged: { runs: number; storages: number } }> {
  const res = await fetch("/api/apify/cleanup", {
    method: "POST",
    headers: authHeaders(token, true),
    body: JSON.stringify({ purgeAllAdobeStockRuns: true }),
    cache: "no-store",
  });
  return parseResponse(res);
}

export type StartRunPayload =
  | { actor: "scraper"; input: ScraperActorInput }
  | { actor: "analyzer"; input: AnalyzerActorInput };

export function isTerminalRunStatus(status: ApifyRunInfo["status"]): boolean {
  return (
    status === "SUCCEEDED" ||
    status === "FAILED" ||
    status === "TIMED-OUT" ||
    status === "ABORTED"
  );
}

export function getActorLabel(actor: ActorKey): string {
  return actor === "scraper" ? "Adobe Stock Scraper" : "Adobe Stock Analyzer";
}
