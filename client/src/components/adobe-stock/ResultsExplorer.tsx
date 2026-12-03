"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  Film,
  LayoutGrid,
  Microscope,
  Search,
  ShieldCheck,
  Square,
  Table2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCompactNumber, formatNumber } from "@/lib/apify/schemas";
import type { ActorKey, NormalizedAssetRecord } from "@/lib/apify/types";
import { AssetDetailDialog } from "./AssetDetailDialog";

interface ResultsExplorerProps {
  actor: ActorKey;
  items: NormalizedAssetRecord[];
  totalInDataset?: number;
  cleanedApifyStorage?: boolean;
  usageTotalUsd?: number | null;
  requestedLimit?: number;
  isLoading?: boolean;
  loadingStatusText?: string;
  onFetchMore?: (nextLimit: number) => void;
  onSendToAnalyzer: (assetIds: string[]) => void;
  onScrapeCreator: (creatorId: string) => void;
}

type SortKey =
  | "default"
  | "downloads_desc"
  | "views_desc"
  | "newest"
  | "largest";
type AiViewFilter = "all" | "generative_ai" | "not_ai";

function buildPageNumbers(
  current: number,
  total: number
): Array<number | "ellipsis"> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push("ellipsis");
  pages.push(total);
  return pages;
}

export function ResultsExplorer({
  actor,
  items,
  totalInDataset,
  cleanedApifyStorage,
  usageTotalUsd,
  requestedLimit,
  isLoading = false,
  loadingStatusText,
  onFetchMore,
  onSendToAnalyzer,
  onScrapeCreator,
}: ResultsExplorerProps) {
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [searchTerm, setSearchTerm] = useState("");
  const [aiFilter, setAiFilter] = useState<AiViewFilter>("all");
  const [sortBy, setSortBy] = useState<SortKey>("default");
  const [pageSize, setPageSize] = useState<number>(24);
  const [page, setPage] = useState<number>(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [inspectAsset, setInspectAsset] =
    useState<NormalizedAssetRecord | null>(null);

  const resultsTopRef = useRef<HTMLDivElement | null>(null);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = items.filter((item) => {
      if (aiFilter !== "all" && item.aiStatus !== aiFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.assetId.toLowerCase().includes(q) ||
        item.creatorName.toLowerCase().includes(q) ||
        item.categoryName.toLowerCase().includes(q) ||
        item.keywords.some((kw) => kw.toLowerCase().includes(q))
      );
    });

    if (sortBy === "default") return list;
    return [...list].sort((a, b) => {
      if (sortBy === "downloads_desc") {
        return (b.downloadCount ?? -1) - (a.downloadCount ?? -1);
      }
      if (sortBy === "views_desc") {
        return (b.viewCount ?? -1) - (a.viewCount ?? -1);
      }
      if (sortBy === "newest") {
        const da = a.uploadDate || a.createdAt || "";
        const db = b.uploadDate || b.createdAt || "";
        return db.localeCompare(da);
      }
      if (sortBy === "largest") {
        const areaA = (a.width ?? 0) * (a.height ?? 0);
        const areaB = (b.width ?? 0) * (b.height ?? 0);
        return areaB - areaA;
      }
      return 0;
    });
  }, [items, searchTerm, aiFilter, sortBy]);

  const totalDownloads = useMemo(
    () =>
      filteredItems.reduce((sum, item) => sum + (item.downloadCount ?? 0), 0),
    [filteredItems]
  );

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, filteredItems.length);
  const paginatedItems = useMemo(
    () => filteredItems.slice(startIndex, endIndex),
    [filteredItems, startIndex, endIndex]
  );

  const goToPage = (nextPage: number) => {
    const clamped = Math.min(totalPages, Math.max(1, nextPage));
    setPage(clamped);
    resultsTopRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const toggleSelect = (assetId: string) => {
    if (!assetId) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(assetId)) next.delete(assetId);
      else next.add(assetId);
      return next;
    });
  };

  const toggleSelectCurrentPage = () => {
    const pageIds = paginatedItems.map((i) => i.assetId).filter(Boolean);
    if (pageIds.length === 0) return;
    const allSelected = pageIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        for (const id of pageIds) next.delete(id);
      } else {
        for (const id of pageIds) next.add(id);
      }
      return next;
    });
  };

  // Loading Skeleton Grid (feels like live search engine!)
  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{loadingStatusText || "Searching Adobe Stock..."}</span>
          <span className="font-mono">Live Apify run</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 12 }).map((_, idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-lg border border-border bg-card"
            >
              <Skeleton className="aspect-[4/3] w-full rounded-none" />
              <div className="space-y-2 p-3">
                <Skeleton className="h-3.5 w-4/5" />
                <div className="flex items-center justify-between">
                  <Skeleton className="h-3 w-1/3" />
                  <Skeleton className="h-3 w-1/4" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return null;
  }

  const allOnPageSelected =
    paginatedItems.length > 0 &&
    paginatedItems.every((i) => !i.assetId || selectedIds.has(i.assetId));

  const isFilteredLocally = searchTerm.trim() !== "" || aiFilter !== "all";
  const allCount = totalInDataset && totalInDataset > items.length
    ? totalInDataset
    : items.length;

  // Suggest next fetch tier if user hit their requested cap
  const nextFetchLimit =
    actor === "scraper" &&
    onFetchMore &&
    requestedLimit &&
    requestedLimit > 0 &&
    requestedLimit < 1000 &&
    items.length >= requestedLimit
      ? requestedLimit < 100
        ? 100
        : requestedLimit < 250
          ? 250
          : requestedLimit < 500
            ? 500
            : 1000
      : null;

  return (
    <div ref={resultsTopRef} className="space-y-4 scroll-mt-20">
      {/* Compact Results Status & Control Bar */}
      <div className="flex flex-col gap-2.5 border-b border-border pb-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: Result Count & Summary */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className="font-medium text-foreground">
            {filteredItems.length === 0 ? (
              "0 matching results"
            ) : (
              <>
                Showing{" "}
                <span className="font-mono">
                  {formatNumber(startIndex + 1)}–{formatNumber(endIndex)}
                </span>{" "}
                of{" "}
                <span className="font-mono">
                  {formatNumber(filteredItems.length)}
                </span>{" "}
                {isFilteredLocally ? "matching" : "results"}
              </>
            )}
          </span>

          {isFilteredLocally && (
            <span className="text-muted-foreground">
              (<span className="font-mono">{formatNumber(allCount)}</span> total)
            </span>
          )}

          {totalDownloads > 0 && (
            <span className="hidden text-muted-foreground sm:inline">
              ·{" "}
              <span className="font-mono text-foreground">
                {formatCompactNumber(totalDownloads)}
              </span>{" "}
              downloads
            </span>
          )}

          {typeof usageTotalUsd === "number" && (
            <span className="hidden font-mono text-[11px] text-muted-foreground md:inline">
              · ${usageTotalUsd.toFixed(4)}
            </span>
          )}

          {cleanedApifyStorage && (
            <span
              title="Temporary Apify dataset, key-value store, and run record were automatically deleted"
              className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Apify storage cleared</span>
            </span>
          )}
        </div>

        {/* Right: Quick Filter, Sort, Page Size, View Toggle */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-52">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              placeholder="Filter loaded results..."
              className="h-8 pl-8 pr-7 text-xs"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  setPage(1);
                }}
                aria-label="Clear local filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <Select
            value={aiFilter}
            onValueChange={(v) => {
              setAiFilter(v as AiViewFilter);
              setPage(1);
            }}
          >
            <SelectTrigger className="h-8 w-[108px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">
                All AI
              </SelectItem>
              <SelectItem value="not_ai" className="text-xs">
                Non-AI
              </SelectItem>
              <SelectItem value="generative_ai" className="text-xs">
                Gen AI
              </SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={sortBy}
            onValueChange={(v) => {
              setSortBy(v as SortKey);
              setPage(1);
            }}
          >
            <SelectTrigger className="h-8 w-[132px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default" className="text-xs">
                Result Order
              </SelectItem>
              <SelectItem value="downloads_desc" className="text-xs">
                Most Downloads
              </SelectItem>
              <SelectItem value="views_desc" className="text-xs">
                Most Views
              </SelectItem>
              <SelectItem value="newest" className="text-xs">
                Newest
              </SelectItem>
              <SelectItem value="largest" className="text-xs">
                Largest Size
              </SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={String(pageSize)}
            onValueChange={(v) => {
              setPageSize(Number(v));
              setPage(1);
            }}
          >
            <SelectTrigger className="h-8 w-[84px] font-mono text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="24" className="text-xs">
                24 / pg
              </SelectItem>
              <SelectItem value="48" className="text-xs">
                48 / pg
              </SelectItem>
              <SelectItem value="96" className="text-xs">
                96 / pg
              </SelectItem>
            </SelectContent>
          </Select>

          <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-label="Grid view"
              className={`rounded px-2 py-1 transition-colors ${
                viewMode === "grid"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              aria-label="Table view"
              className={`rounded px-2 py-1 transition-colors ${
                viewMode === "table"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Contextual Selection Bar (only appears when items are selected) */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-foreground/20 bg-muted/40 px-3 py-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-mono font-medium text-foreground">
              {selectedIds.size} selected
            </span>
            <button
              type="button"
              onClick={toggleSelectCurrentPage}
              className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              {allOnPageSelected ? "Unselect page" : "Select page"}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              className="h-7 gap-1.5 text-xs"
              onClick={() => {
                onSendToAnalyzer(Array.from(selectedIds));
                setSelectedIds(new Set());
              }}
            >
              <Microscope className="h-3.5 w-3.5" />
              Deep Analyze ({selectedIds.size})
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-xs text-muted-foreground"
              onClick={() => setSelectedIds(new Set())}
            >
              Clear
            </Button>
          </div>
        </div>
      )}

      {/* Results Content */}
      {filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
          No assets match &ldquo;{searchTerm}&rdquo;.{" "}
          <button
            type="button"
            onClick={() => {
              setSearchTerm("");
              setAiFilter("all");
              setPage(1);
            }}
            className="font-medium text-foreground underline underline-offset-4"
          >
            Clear filter
          </button>
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {paginatedItems.map((item, idx) => {
            const key = item.assetId || `row-${startIndex + idx}`;
            const isSelected = Boolean(
              item.assetId && selectedIds.has(item.assetId)
            );
            return (
              <article
                key={key}
                className={`group flex flex-col overflow-hidden rounded-lg border bg-card transition-colors ${
                  isSelected
                    ? "border-foreground ring-1 ring-foreground"
                    : "border-border hover:border-foreground/30"
                }`}
              >
                {/* Visual Preview */}
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted/40">
                  {item.error ? (
                    <div className="flex h-full flex-col items-center justify-center gap-1.5 p-4 text-center text-xs text-destructive">
                      <AlertCircle className="h-4 w-4" />
                      <span>{item.error}</span>
                    </div>
                  ) : item.thumbUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.thumbUrl}
                      alt={item.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onClick={() => setInspectAsset(item)}
                      className="h-full w-full cursor-pointer object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <div
                      onClick={() => setInspectAsset(item)}
                      className="flex h-full cursor-pointer items-center justify-center text-xs text-muted-foreground"
                    >
                      No preview
                    </div>
                  )}

                  {/* Top-left: Checkbox (visible on hover or selected) + Media badge */}
                  <div className="absolute left-2 top-2 flex items-center gap-1.5">
                    {item.assetId && (
                      <button
                        type="button"
                        onClick={() => toggleSelect(item.assetId)}
                        aria-label={`Select asset ${item.assetId}`}
                        className={`flex h-6 w-6 items-center justify-center rounded border transition-opacity ${
                          isSelected
                            ? "border-foreground bg-foreground text-background opacity-100"
                            : "border-white/40 bg-black/55 text-white opacity-0 group-hover:opacity-100 focus:opacity-100"
                        }`}
                      >
                        {isSelected ? (
                          <CheckSquare className="h-3.5 w-3.5" />
                        ) : (
                          <Square className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                    {item.videoPreviewUrl && (
                      <span className="inline-flex items-center gap-1 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-white">
                        <Film className="h-2.5 w-2.5" />
                        Video
                      </span>
                    )}
                    {item.aiStatus === "generative_ai" && (
                      <span className="rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white">
                        AI
                      </span>
                    )}
                  </div>

                  {/* Top-right: Quick actions on hover */}
                  <div className="absolute right-2 top-2 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                    {actor === "scraper" && item.assetId && (
                      <button
                        type="button"
                        onClick={() => onSendToAnalyzer([item.assetId])}
                        title="Deep analyze asset (views, file size, full metadata)"
                        className="flex h-6 w-6 items-center justify-center rounded bg-black/65 text-white hover:bg-black/85"
                      >
                        <Microscope className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {item.detailsUrl && (
                      <a
                        href={item.detailsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open on Adobe Stock"
                        className="flex h-6 w-6 items-center justify-center rounded bg-black/65 text-white hover:bg-black/85"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Clean 2-Row Card Metadata */}
                <div className="flex flex-1 flex-col gap-1.5 p-2.5">
                  <button
                    type="button"
                    onClick={() => setInspectAsset(item)}
                    className="line-clamp-1 text-left text-xs font-medium text-foreground hover:underline"
                    title={item.title}
                  >
                    {item.title}
                  </button>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    {item.creatorId ? (
                      <button
                        type="button"
                        onClick={() => onScrapeCreator(item.creatorId)}
                        className="max-w-[55%] truncate text-left hover:text-foreground hover:underline"
                        title={`Search creator #${item.creatorId}`}
                      >
                        {item.creatorName}
                      </button>
                    ) : (
                      <span className="max-w-[55%] truncate">
                        {item.creatorName}
                      </span>
                    )}

                    <div className="flex shrink-0 items-center gap-2 font-mono">
                      {item.downloadCount !== null && (
                        <span
                          title={`${formatNumber(item.downloadCount)} downloads`}
                          className="inline-flex items-center gap-0.5 text-foreground"
                        >
                          <Download className="h-3 w-3 text-muted-foreground" />
                          {formatCompactNumber(item.downloadCount)}
                        </span>
                      )}
                      {item.viewCount !== null && item.viewCount > 0 && (
                        <span
                          title={`${formatNumber(item.viewCount)} views`}
                          className="inline-flex items-center gap-0.5"
                        >
                          <Eye className="h-3 w-3" />
                          {formatCompactNumber(item.viewCount)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* Clean Data Table */
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/30">
                  <TableHead className="w-9">
                    <button
                      type="button"
                      onClick={toggleSelectCurrentPage}
                      aria-label="Select all on page"
                      className="flex items-center justify-center"
                    >
                      {allOnPageSelected ? (
                        <CheckSquare className="h-4 w-4" />
                      ) : (
                        <Square className="h-4 w-4 text-muted-foreground" />
                      )}
                    </button>
                  </TableHead>
                  <TableHead className="w-16">Preview</TableHead>
                  <TableHead className="min-w-[220px]">Asset</TableHead>
                  <TableHead>Creator</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Downloads</TableHead>
                  <TableHead className="text-right">Views</TableHead>
                  <TableHead>Dimensions</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedItems.map((item, idx) => {
                  const key = item.assetId || `trow-${startIndex + idx}`;
                  const isSelected = Boolean(
                    item.assetId && selectedIds.has(item.assetId)
                  );
                  return (
                    <TableRow key={key}>
                      <TableCell>
                        {item.assetId && (
                          <button
                            type="button"
                            onClick={() => toggleSelect(item.assetId)}
                            aria-label={`Select asset ${item.assetId}`}
                          >
                            {isSelected ? (
                              <CheckSquare className="h-4 w-4" />
                            ) : (
                              <Square className="h-4 w-4 text-muted-foreground" />
                            )}
                          </button>
                        )}
                      </TableCell>
                      <TableCell>
                        {item.thumbUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.thumbUrl}
                            alt={item.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onClick={() => setInspectAsset(item)}
                            className="h-9 w-12 cursor-pointer rounded border border-border object-cover"
                          />
                        ) : (
                          <div className="flex h-9 w-12 items-center justify-center rounded border border-border bg-muted text-[10px] text-muted-foreground">
                            —
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => setInspectAsset(item)}
                          className="line-clamp-1 max-w-[300px] text-left text-xs font-medium text-foreground hover:underline"
                          title={item.title}
                        >
                          {item.title}
                        </button>
                        <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                          <span>#{item.assetId || "—"}</span>
                          {item.aiStatus === "generative_ai" && (
                            <Badge variant="outline" className="h-4 px-1 text-[9px]">
                              AI
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        {item.creatorId ? (
                          <button
                            type="button"
                            onClick={() => onScrapeCreator(item.creatorId)}
                            className="hover:underline"
                          >
                            {item.creatorName}
                          </button>
                        ) : (
                          item.creatorName
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {item.assetKind}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {formatNumber(item.downloadCount)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-muted-foreground">
                        {item.viewCount !== null && item.viewCount > 0
                          ? formatNumber(item.viewCount)
                          : "—"}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {item.width && item.height
                          ? `${item.width}×${item.height}`
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() => setInspectAsset(item)}
                          >
                            Details
                          </Button>
                          {actor === "scraper" && item.assetId && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              onClick={() => onSendToAnalyzer([item.assetId])}
                            >
                              Analyze
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {/* Clean Pagination Bar */}
      {filteredItems.length > 0 && (
        <div className="flex flex-col items-center justify-between gap-3 border-t border-border pt-4 sm:flex-row">
          <p className="text-xs text-muted-foreground">
            Page <strong className="font-mono text-foreground">{safePage}</strong>{" "}
            of <strong className="font-mono text-foreground">{totalPages}</strong>{" "}
            ·{" "}
            <strong className="font-mono text-foreground">
              {formatNumber(filteredItems.length)}
            </strong>{" "}
            {isFilteredLocally
              ? `matching of ${formatNumber(allCount)} total`
              : "total results"}
          </p>

          <div className="flex flex-wrap items-center gap-1.5">
            {totalPages > 1 && (
              <nav aria-label="Search results pagination" className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => goToPage(safePage - 1)}
                  className="h-8 gap-1 px-2.5 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </Button>

                {buildPageNumbers(safePage, totalPages).map((entry, idx) =>
                  entry === "ellipsis" ? (
                    <span
                      key={`e-${idx}`}
                      className="px-1.5 text-xs text-muted-foreground"
                    >
                      …
                    </span>
                  ) : (
                    <Button
                      key={entry}
                      type="button"
                      variant={entry === safePage ? "default" : "outline"}
                      size="sm"
                      onClick={() => goToPage(entry)}
                      className="h-8 min-w-8 px-2 font-mono text-xs"
                    >
                      {entry}
                    </Button>
                  )
                )}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() => goToPage(safePage + 1)}
                  className="h-8 gap-1 px-2.5 text-xs"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </nav>
            )}

            {nextFetchLimit && safePage === totalPages && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onFetchMore?.(nextFetchLimit)}
                className="ml-1 h-8 text-xs"
              >
                Load up to {nextFetchLimit} results
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Asset Inspector Modal */}
      <AssetDetailDialog
        asset={inspectAsset}
        onClose={() => setInspectAsset(null)}
        onAnalyzeAsset={(id) => onSendToAnalyzer([id])}
        onScrapeCreator={onScrapeCreator}
      />
    </div>
  );
}
