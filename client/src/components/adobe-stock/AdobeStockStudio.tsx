"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Copy,
  Download,
  FileJson,
  FileSpreadsheet,
  History,
  KeyRound,
  Microscope,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  abortActorRun,
  cleanupApifyRunStorage,
  fetchDatasetItems,
  getActorRunStatus,
  isTerminalRunStatus,
  purgeAllAdobeStockApifyStorage,
  startActorRun,
  verifyApifyToken,
  type StartRunPayload,
} from "@/lib/apify/client-api";
import {
  buildCsvExport,
  normalizeDatasetItem,
  sanitizeHexColors,
} from "@/lib/apify/schemas";
import {
  clearEncryptedApifyKey,
  loadEncryptedApifyKey,
  saveEncryptedApifyKey,
  updateVaultAutoCleanup,
} from "@/lib/apify/vault-db";
import {
  ALLOWED_ACTORS,
  type ActorKey,
  type AnalyzerActorInput,
  type ApifyRunInfo,
  type ApifyUserSummary,
  type ScraperActorInput,
  type SessionRunRecord,
} from "@/lib/apify/types";
import { ApiKeyDialog } from "./ApiKeyDialog";
import {
  DEFAULT_ANALYZER_FORM,
  DEFAULT_SCRAPER_FORM,
  SearchCommandBar,
  type AnalyzerFormValues,
  type ScraperFormValues,
} from "./SearchCommandBar";
import { ResultsExplorer } from "./ResultsExplorer";
import { InsightsSheet } from "./InsightsSheet";

const QUICK_SEARCH_SUGGESTIONS = [
  "minimalist workspace",
  "abstract 3d glass",
  "business team meeting",
  "aerial mountain landscape",
];

function formatElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function AdobeStockStudio() {
  // Encrypted IndexedDB API key vault state
  const [apiKey, setApiKey] = useState("");
  const [verifiedUser, setVerifiedUser] = useState<ApifyUserSummary | null>(
    null
  );
  const [encryptedAtRest, setEncryptedAtRest] = useState(true);
  const [autoCleanupApify, setAutoCleanupApify] = useState(true);
  const [vaultHydrated, setVaultHydrated] = useState(false);
  const [keyDialogOpen, setKeyDialogOpen] = useState(false);

  // Mode & forms
  const [mode, setMode] = useState<ActorKey>("scraper");
  const [scraperForm, setScraperForm] =
    useState<ScraperFormValues>(DEFAULT_SCRAPER_FORM);
  const [analyzerForm, setAnalyzerForm] =
    useState<AnalyzerFormValues>(DEFAULT_ANALYZER_FORM);

  // Live run state
  const [activeRun, setActiveRun] = useState<ApifyRunInfo | null>(null);
  const [activeRunActor, setActiveRunActor] = useState<ActorKey>("scraper");
  const [isStarting, setIsStarting] = useState(false);
  const [isAborting, setIsAborting] = useState(false);
  const [loadingStage, setLoadingStage] = useState<string>("");
  const [runError, setRunError] = useState<string | null>(null);
  const [elapsedSecs, setElapsedSecs] = useState(0);
  const [lastRequestedLimit, setLastRequestedLimit] = useState<
    number | undefined
  >(undefined);

  // Insights drawer & session run history
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [history, setHistory] = useState<SessionRunRecord[]>([]);
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(
    null
  );

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const pollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollAbortRef = useRef<AbortController | null>(null);
  const runStartEpochRef = useRef<number | null>(null);

  // Hydrate encrypted API key from local IndexedDB
  useEffect(() => {
    let active = true;
    loadEncryptedApifyKey()
      .then((loaded) => {
        if (!active) return;
        if (loaded) {
          setApiKey(loaded.token);
          setVerifiedUser(loaded.user);
          setEncryptedAtRest(loaded.encryptedAtRest);
          setAutoCleanupApify(loaded.autoCleanupApify);
        }
      })
      .finally(() => {
        if (active) setVaultHydrated(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Keyboard shortcut: "/" focuses search input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !(
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement
        )
      ) {
        e.preventDefault();
        setMode("scraper");
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Cleanup active polling on unmount
  useEffect(() => {
    return () => {
      if (pollTimeoutRef.current) clearTimeout(pollTimeoutRef.current);
      if (pollAbortRef.current) pollAbortRef.current.abort();
    };
  }, []);

  const isRunInFlight =
    isStarting ||
    Boolean(loadingStage) ||
    (activeRun !== null && !isTerminalRunStatus(activeRun.status));

  // Elapsed timer while searching
  useEffect(() => {
    if (!isRunInFlight) return;
    if (!runStartEpochRef.current) {
      runStartEpochRef.current = Date.now();
    }
    const interval = setInterval(() => {
      if (runStartEpochRef.current) {
        setElapsedSecs(
          Math.max(
            0,
            Math.floor((Date.now() - runStartEpochRef.current) / 1000)
          )
        );
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [isRunInFlight]);

  const handleSaveAndVerifyKey = async (token: string): Promise<boolean> => {
    const res = await verifyApifyToken(token);
    const saved = await saveEncryptedApifyKey({
      token,
      user: res.user,
      autoCleanupApify,
    });
    setApiKey(token);
    setVerifiedUser(res.user);
    setEncryptedAtRest(saved.encryptedAtRest);
    toast.success(`Saved & verified @${res.user.username} in local browser DB`);
    return true;
  };

  const handleWipeKey = async () => {
    await clearEncryptedApifyKey();
    setApiKey("");
    setVerifiedUser(null);
    toast.success("API key wiped from local browser DB");
  };

  const handleAutoCleanupChange = async (enabled: boolean) => {
    setAutoCleanupApify(enabled);
    if (apiKey) {
      await updateVaultAutoCleanup(enabled).catch(() => undefined);
    }
  };

  const handlePurgeApifyHistory = async () => {
    if (!apiKey.trim()) return;
    const res = await purgeAllAdobeStockApifyStorage(apiKey.trim());
    toast.success(
      `Deleted ${res.purged.runs} Adobe Stock run(s) and ${res.purged.storages} storage(s) from Apify`
    );
  };

  const finalizeRunWithDataset = useCallback(
    async (
      token: string,
      runInfo: ApifyRunInfo,
      actor: ActorKey,
      label: string,
      shouldAutoCleanup: boolean
    ) => {
      let normalized: ReturnType<typeof normalizeDatasetItem>[] = [];
      let totalInDataset = 0;
      let fetchSucceeded = false;

      try {
        if (runInfo.defaultDatasetId) {
          setLoadingStage("Loading results...");
          const firstBatch = await fetchDatasetItems(
            token,
            runInfo.defaultDatasetId,
            { limit: 1000, offset: 0 }
          );

          let allRaw = [...firstBatch.items];
          totalInDataset = firstBatch.total;

          if (totalInDataset > allRaw.length && allRaw.length === 1000) {
            const secondBatch = await fetchDatasetItems(
              token,
              runInfo.defaultDatasetId,
              { limit: 1000, offset: 1000 }
            );
            allRaw = [...allRaw, ...secondBatch.items];
          }

          normalized = allRaw.map((raw) => normalizeDatasetItem(actor, raw));
          fetchSucceeded = true;
        } else if (runInfo.status !== "SUCCEEDED") {
          setRunError(
            runInfo.statusMessage ||
              `Run ended (${runInfo.status}) with no results.`
          );
        }
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Failed to load results from Apify.";
        setRunError(message);
        toast.error(message);
      }

      // Always clean up all 4 Apify resources (Dataset, KV Store, Request Queue, Run)
      // on every terminal state when autoCleanup is enabled
      let cleanedStorage = false;
      if (shouldAutoCleanup) {
        setLoadingStage("Wiping temporary Apify storage...");
        try {
          const cleanupRes = await cleanupApifyRunStorage(token, {
            runId: runInfo.id,
            datasetId: runInfo.defaultDatasetId,
            keyValueStoreId: runInfo.defaultKeyValueStoreId,
            requestQueueId: runInfo.defaultRequestQueueId,
          });
          cleanedStorage =
            cleanupRes.cleaned.dataset ||
            cleanupRes.cleaned.keyValueStore ||
            cleanupRes.cleaned.requestQueue ||
            cleanupRes.cleaned.run;
        } catch {
          cleanedStorage = false;
        }
      }

      if (fetchSucceeded) {
        const record: SessionRunRecord = {
          id: runInfo.id,
          actor,
          label,
          startedAt: runInfo.startedAt || new Date().toISOString(),
          finishedAt: runInfo.finishedAt || new Date().toISOString(),
          status: runInfo.status,
          datasetId: cleanedStorage ? null : runInfo.defaultDatasetId,
          itemCount: normalized.length,
          totalInDataset,
          cleanedApifyStorage: cleanedStorage,
          usageTotalUsd: runInfo.usageTotalUsd,
          items: normalized,
        };

        setHistory((prev) => [
          record,
          ...prev.filter((r) => r.id !== record.id),
        ]);
        setSelectedHistoryId(record.id);

        if (runInfo.status !== "SUCCEEDED") {
          toast.warning(
            `Run ended (${runInfo.status}). Showing ${normalized.length} partial results.`
          );
        }
      }

      setLoadingStage("");
    },
    []
  );

  const pollRun = useCallback(
    async (
      token: string,
      runId: string,
      actor: ActorKey,
      label: string,
      shouldAutoCleanup: boolean
    ) => {
      const controller = new AbortController();
      pollAbortRef.current = controller;

      try {
        while (!controller.signal.aborted) {
          const { run } = await getActorRunStatus(
            token,
            runId,
            controller.signal
          );
          if (controller.signal.aborted) return;

          setActiveRun({ ...run, actorKey: actor });
          setLoadingStage(
            actor === "scraper"
              ? `Searching Adobe Stock (${run.status.toLowerCase()})...`
              : `Analyzing Adobe Stock assets (${run.status.toLowerCase()})...`
          );

          if (isTerminalRunStatus(run.status)) {
            if (
              run.status === "FAILED" ||
              run.status === "TIMED-OUT" ||
              run.status === "ABORTED"
            ) {
              setRunError(
                run.statusMessage || `Run ended with status ${run.status}`
              );
            }
            await finalizeRunWithDataset(
              token,
              run,
              actor,
              label,
              shouldAutoCleanup
            );
            return;
          }

          await new Promise<void>((resolve) => {
            pollTimeoutRef.current = setTimeout(resolve, 2000);
          });
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        const message =
          err instanceof Error ? err.message : "Lost connection to Apify.";
        setRunError(message);
        setActiveRun(null);
        setLoadingStage("");
      }
    },
    [finalizeRunWithDataset]
  );

  const launchRun = useCallback(
    async (payload: StartRunPayload, label: string) => {
      const trimmedToken = apiKey.trim();
      if (!trimmedToken) {
        setKeyDialogOpen(true);
        return;
      }

      if (pollTimeoutRef.current) clearTimeout(pollTimeoutRef.current);
      if (pollAbortRef.current) pollAbortRef.current.abort();

      setRunError(null);
      setIsStarting(true);
      setIsAborting(false);
      setActiveRunActor(payload.actor);
      setLoadingStage(
        payload.actor === "scraper"
          ? "Connecting to Adobe Stock..."
          : "Starting asset analysis..."
      );
      setElapsedSecs(0);
      runStartEpochRef.current = Date.now();
      setLastRequestedLimit(
        payload.actor === "scraper" ? payload.input.maxItems : undefined
      );

      try {
        const { run } = await startActorRun(trimmedToken, payload);
        setActiveRun({ ...run, actorKey: payload.actor });

        if (isTerminalRunStatus(run.status)) {
          await finalizeRunWithDataset(
            trimmedToken,
            run,
            payload.actor,
            label,
            autoCleanupApify
          );
        } else {
          pollTimeoutRef.current = setTimeout(() => {
            void pollRun(
              trimmedToken,
              run.id,
              payload.actor,
              label,
              autoCleanupApify
            );
          }, 1800);
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Failed to start search.";
        setRunError(message);
        setActiveRun(null);
        setLoadingStage("");
        if (
          err instanceof Error &&
          err.message.toLowerCase().includes("token")
        ) {
          setKeyDialogOpen(true);
        }
      } finally {
        setIsStarting(false);
      }
    },
    [apiKey, autoCleanupApify, finalizeRunWithDataset, pollRun]
  );

  const handleRunScraper = useCallback(
    (input: ScraperActorInput, label: string) => {
      void launchRun({ actor: "scraper", input }, label);
    },
    [launchRun]
  );

  const handleRunAnalyzer = useCallback(
    (input: AnalyzerActorInput, label: string) => {
      void launchRun({ actor: "analyzer", input }, label);
    },
    [launchRun]
  );

  const handleAbortRun = async () => {
    if (!activeRun || !apiKey.trim()) return;
    setIsAborting(true);
    try {
      const { run } = await abortActorRun(apiKey.trim(), activeRun.id);
      setActiveRun({ ...run, actorKey: activeRunActor });
      setLoadingStage("Stopping search...");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to stop run.");
    } finally {
      setIsAborting(false);
    }
  };

  const handleQuickSuggestion = (query: string) => {
    const nextForm = { ...scraperForm, query };
    setScraperForm(nextForm);
    setMode("scraper");
    if (!apiKey.trim()) {
      setKeyDialogOpen(true);
      return;
    }
    const payload: ScraperActorInput = {
      maxItems: Number(nextForm.maxItems) || 50,
      query,
      assetType: nextForm.assetType,
      priceFilter: nextForm.priceFilter,
      orientation: nextForm.orientation,
      panoramic: nextForm.panoramic,
      isolated: nextForm.isolated,
      transparent: nextForm.transparent,
      copySpace: nextForm.copySpace,
      aiFilter: nextForm.aiFilter,
      iconOption: nextForm.iconOption,
      order: nextForm.order,
      timeoutSecs: 300,
      requestTimeoutSecs: 30,
      proxyConfiguration: { useApifyProxy: nextForm.useApifyProxy },
    };
    handleRunScraper(payload, query);
  };

  const handleFetchMore = (nextLimit: number) => {
    const nextForm = { ...scraperForm, maxItems: String(nextLimit) };
    setScraperForm(nextForm);
    const cleanedColors = nextForm.colors.trim()
      ? sanitizeHexColors(nextForm.colors)
      : undefined;
    const payload: ScraperActorInput = {
      maxItems: nextLimit,
      query: nextForm.query.trim() || undefined,
      creatorId: nextForm.creatorId.trim()
        ? Number(nextForm.creatorId.trim())
        : undefined,
      assetType: nextForm.assetType,
      priceFilter: nextForm.priceFilter,
      orientation: nextForm.orientation,
      panoramic: nextForm.panoramic,
      isolated: nextForm.isolated,
      transparent: nextForm.transparent,
      copySpace: nextForm.copySpace,
      aiFilter: nextForm.aiFilter,
      iconOption: nextForm.iconOption,
      minWidth: nextForm.minWidth.trim()
        ? Number(nextForm.minWidth.trim())
        : undefined,
      minHeight: nextForm.minHeight.trim()
        ? Number(nextForm.minHeight.trim())
        : undefined,
      minMegapixels: nextForm.minMegapixels.trim()
        ? Number(nextForm.minMegapixels.trim())
        : undefined,
      colors: cleanedColors,
      order: nextForm.order,
      timeoutSecs: 300,
      requestTimeoutSecs: 30,
      proxyConfiguration: nextForm.useApifyProxy
        ? nextForm.proxyGroup === "RESIDENTIAL"
          ? { useApifyProxy: true, apifyProxyGroups: ["RESIDENTIAL"] }
          : { useApifyProxy: true }
        : { useApifyProxy: false },
    };
    handleRunScraper(
      payload,
      payload.query ||
        (payload.creatorId ? `Creator #${payload.creatorId}` : "All Adobe Stock")
    );
  };

  const handleSendToAnalyzer = (assetIds: string[]) => {
    const existing = analyzerForm.rawAssetIds
      .split(/[\r\n,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const merged = Array.from(new Set([...assetIds, ...existing]));
    setAnalyzerForm({ ...analyzerForm, rawAssetIds: merged.join("\n") });
    setMode("analyzer");
    toast.success(
      `Ready to analyze ${assetIds.length} asset${assetIds.length === 1 ? "" : "s"}`
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleScrapeCreator = (creatorId: string) => {
    const nextForm: ScraperFormValues = {
      ...scraperForm,
      query: "",
      creatorId,
      order: "downloads",
    };
    setScraperForm(nextForm);
    setMode("scraper");
    toast.info(`Loaded Creator #${creatorId}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const currentRecord =
    history.find((r) => r.id === selectedHistoryId) || history[0] || null;

  // Export helpers
  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    if (!currentRecord) return;
    const csv = buildCsvExport(currentRecord.items);
    const slug =
      currentRecord.label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .slice(0, 40) || "adobe-stock";
    downloadFile(csv, `${slug}.csv`, "text/csv;charset=utf-8");
    toast.success(`Exported ${currentRecord.items.length} rows to CSV`);
  };

  const handleExportJson = () => {
    if (!currentRecord) return;
    const json = JSON.stringify(
      currentRecord.items.map((i) => i.raw),
      null,
      2
    );
    const slug =
      currentRecord.label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .slice(0, 40) || "adobe-stock";
    downloadFile(json, `${slug}.json`, "application/json;charset=utf-8");
    toast.success(`Exported ${currentRecord.items.length} items to JSON`);
  };

  const handleCopyTopKeywords = async () => {
    if (!currentRecord) return;
    const counts = new Map<string, number>();
    for (const item of currentRecord.items) {
      for (const kw of item.keywords) {
        const lower = kw.toLowerCase();
        counts.set(lower, (counts.get(lower) || 0) + 1);
      }
    }
    const sorted = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 50)
      .map(([kw]) => kw);
    if (sorted.length === 0) {
      toast.info("No keywords in current results");
      return;
    }
    try {
      await navigator.clipboard.writeText(sorted.join(", "));
      toast.success(`Copied top ${sorted.length} keywords`);
    } catch {
      toast.error("Failed to copy keywords");
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-background">
      <div className="mx-auto max-w-325 md:border-x border-border">
        {/* Compact Sticky Search Header — Zero Scroll Bloat */}
        <div className="border-b border-border bg-background/95 px-4 py-4 backdrop-blur-sm sm:px-6 md:px-10">
          {/* Row 1: Mode Switcher + Compact Controls */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <h1 className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
                Adobe Stock
              </h1>

              {/* Clean Segmented Mode Switch */}
              <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5">
                <button
                  type="button"
                  onClick={() => setMode("scraper")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    mode === "scraper"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Search className="h-3.5 w-3.5" />
                  Search
                </button>
                <button
                  type="button"
                  onClick={() => setMode("analyzer")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    mode === "analyzer"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Microscope className="h-3.5 w-3.5" />
                  Analyze IDs
                </button>
              </div>
            </div>

            {/* Right Utility Controls */}
            <div className="flex items-center gap-1.5">
              {currentRecord && currentRecord.items.length > 0 && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setInsightsOpen(true)}
                    className="h-8 gap-1.5 px-2.5 text-xs"
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Insights</span>
                  </Button>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1.5 px-2.5 text-xs"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Export</span>
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuLabel className="text-xs">
                        Export {currentRecord.items.length} results
                      </DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={handleExportCsv}
                        className="gap-2 text-xs"
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5" />
                        Download CSV
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={handleExportJson}
                        className="gap-2 text-xs"
                      >
                        <FileJson className="h-3.5 w-3.5" />
                        Download JSON
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={handleCopyTopKeywords}
                        className="gap-2 text-xs"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy Top Keywords
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </>
              )}

              {history.length > 1 && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1.5 px-2.5 text-xs"
                    >
                      <History className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">
                        History ({history.length})
                      </span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-64">
                    <DropdownMenuLabel className="text-xs">
                      Recent Searches (This Tab)
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {history.map((run) => (
                      <DropdownMenuItem
                        key={run.id}
                        onClick={() => setSelectedHistoryId(run.id)}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="truncate font-medium">
                          {run.label}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                          {ALLOWED_ACTORS[run.actor].shortName} · {run.itemCount}
                        </span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}

              {/* Compact Encrypted API Key Pill */}
              <Button
                type="button"
                variant={apiKey ? "outline" : "default"}
                size="sm"
                onClick={() => setKeyDialogOpen(true)}
                className="h-8 gap-1.5 px-3 text-xs"
              >
                {apiKey ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span className="max-w-[120px] truncate">
                      {verifiedUser ? `@${verifiedUser.username}` : "Key saved"}
                    </span>
                  </>
                ) : (
                  <>
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>{vaultHydrated ? "Add API Key" : "Loading..."}</span>
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Row 2 & 3: Heavy Functional Search Field + Single-Line Filter Strip */}
          <SearchCommandBar
            mode={mode}
            scraperValues={scraperForm}
            onScraperChange={setScraperForm}
            onRunScraper={handleRunScraper}
            analyzerValues={analyzerForm}
            onAnalyzerChange={setAnalyzerForm}
            onRunAnalyzer={handleRunAnalyzer}
            isRunning={isRunInFlight}
            isAborting={isAborting}
            onAbort={handleAbortRun}
            hasApiKey={apiKey.trim().length > 0}
            onRequireKey={() => setKeyDialogOpen(true)}
            searchInputRef={searchInputRef}
          />
        </div>

        {/* Results Canvas — Immediately Below Search Bar! */}
        <div className="px-4 py-5 sm:px-6 md:px-10">
          {runError && (
            <div
              role="alert"
              className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive"
            >
              <span className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {runError}
              </span>
              <button
                type="button"
                onClick={() => setRunError(null)}
                className="text-xs underline underline-offset-4"
              >
                Dismiss
              </button>
            </div>
          )}

          {isRunInFlight ? (
            <ResultsExplorer
              actor={activeRunActor}
              items={[]}
              isLoading={true}
              loadingStatusText={`${loadingStage || "Searching Adobe Stock..."} (${formatElapsed(elapsedSecs)})`}
              onSendToAnalyzer={handleSendToAnalyzer}
              onScrapeCreator={handleScrapeCreator}
            />
          ) : currentRecord ? (
            <ResultsExplorer
              key={currentRecord.id}
              actor={currentRecord.actor}
              items={currentRecord.items}
              totalInDataset={currentRecord.totalInDataset}
              cleanedApifyStorage={currentRecord.cleanedApifyStorage}
              usageTotalUsd={currentRecord.usageTotalUsd}
              requestedLimit={lastRequestedLimit}
              onFetchMore={handleFetchMore}
              onSendToAnalyzer={handleSendToAnalyzer}
              onScrapeCreator={handleScrapeCreator}
            />
          ) : (
            /* Minimal, Clean Search-First Empty State */
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <p className="text-sm font-medium text-foreground">
                Search Adobe Stock photos, vectors, videos, and creator
                portfolios
              </p>
              <p className="mt-1 max-w-md text-xs text-muted-foreground">
                Live data fetched directly through your Apify API key—encrypted
                locally in your browser DB with automatic Apify storage cleanup.
              </p>

              {!apiKey && vaultHydrated && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setKeyDialogOpen(true)}
                  className="mt-4 h-9 gap-1.5 px-4 text-xs"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Connect Apify API Key
                </Button>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5">
                <span className="mr-1 text-xs text-muted-foreground">Try:</span>
                {QUICK_SEARCH_SUGGESTIONS.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => handleQuickSuggestion(term)}
                    className="rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modals & Drawers */}
      <ApiKeyDialog
        open={keyDialogOpen}
        onOpenChange={setKeyDialogOpen}
        apiKey={apiKey}
        verifiedUser={verifiedUser}
        encryptedAtRest={encryptedAtRest}
        autoCleanupApify={autoCleanupApify}
        onAutoCleanupChange={handleAutoCleanupChange}
        onSaveAndVerify={handleSaveAndVerifyKey}
        onWipeKey={handleWipeKey}
        onPurgeApifyHistory={handlePurgeApifyHistory}
      />

      {currentRecord && (
        <InsightsSheet
          open={insightsOpen}
          onOpenChange={setInsightsOpen}
          items={currentRecord.items}
          label={currentRecord.label}
        />
      )}
    </div>
  );
}
