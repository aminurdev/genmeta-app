"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  Loader2,
  Palette,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Square,
  User,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  AI_FILTER_OPTIONS,
  ASSET_TYPE_OPTIONS,
  ICON_OPTIONS,
  ORDER_OPTIONS,
  ORIENTATION_OPTIONS,
  PRICE_FILTER_OPTIONS,
  estimateRunCostUsd,
  parseAssetIdsInput,
  sanitizeHexColors,
} from "@/lib/apify/schemas";
import type {
  ActorKey,
  AiFilterOption,
  AnalyzerActorInput,
  AssetTypeOption,
  IconOption,
  OrderOption,
  OrientationOption,
  PriceFilterOption,
  ScraperActorInput,
} from "@/lib/apify/types";

export interface ScraperFormValues {
  query: string;
  creatorId: string;
  maxItems: string;
  assetType: AssetTypeOption;
  priceFilter: PriceFilterOption;
  orientation: OrientationOption;
  aiFilter: AiFilterOption;
  order: OrderOption;
  panoramic: boolean;
  isolated: boolean;
  transparent: boolean;
  copySpace: boolean;
  iconOption: IconOption;
  minWidth: string;
  minHeight: string;
  minMegapixels: string;
  colors: string;
  timeoutSecs: string;
  requestTimeoutSecs: string;
  useApifyProxy: boolean;
  proxyGroup: "AUTO" | "RESIDENTIAL";
}

export const DEFAULT_SCRAPER_FORM: ScraperFormValues = {
  query: "",
  creatorId: "",
  maxItems: "50",
  assetType: "all",
  priceFilter: "all",
  orientation: "all",
  aiFilter: "all",
  order: "relevance",
  panoramic: false,
  isolated: false,
  transparent: false,
  copySpace: false,
  iconOption: "all",
  minWidth: "",
  minHeight: "",
  minMegapixels: "",
  colors: "",
  timeoutSecs: "300",
  requestTimeoutSecs: "30",
  useApifyProxy: true,
  proxyGroup: "AUTO",
};

export interface AnalyzerFormValues {
  rawAssetIds: string;
  maxItems: string;
  timeoutSecs: string;
  requestTimeoutSecs: string;
  useApifyProxy: boolean;
  proxyGroup: "AUTO" | "RESIDENTIAL";
}

export const DEFAULT_ANALYZER_FORM: AnalyzerFormValues = {
  rawAssetIds: "",
  maxItems: "0",
  timeoutSecs: "300",
  requestTimeoutSecs: "30",
  useApifyProxy: true,
  proxyGroup: "AUTO",
};

const COLOR_PRESETS = [
  { hex: "ff0000", label: "Red" },
  { hex: "ff7a00", label: "Orange" },
  { hex: "ffd000", label: "Yellow" },
  { hex: "00b894", label: "Green" },
  { hex: "0070f3", label: "Blue" },
  { hex: "7928ca", label: "Purple" },
  { hex: "ff0080", label: "Pink" },
  { hex: "171717", label: "Black" },
  { hex: "ffffff", label: "White" },
];

const LIMIT_OPTIONS = [
  { value: "25", label: "25 results" },
  { value: "50", label: "50 results" },
  { value: "100", label: "100 results" },
  { value: "250", label: "250 results" },
  { value: "500", label: "500 results" },
  { value: "1000", label: "1,000 results" },
  { value: "0", label: "All results" },
];

interface SearchCommandBarProps {
  mode: ActorKey;
  scraperValues: ScraperFormValues;
  onScraperChange: (next: ScraperFormValues) => void;
  onRunScraper: (input: ScraperActorInput, label: string) => void;
  analyzerValues: AnalyzerFormValues;
  onAnalyzerChange: (next: AnalyzerFormValues) => void;
  onRunAnalyzer: (input: AnalyzerActorInput, label: string) => void;
  isRunning: boolean;
  isAborting: boolean;
  onAbort: () => void;
  hasApiKey: boolean;
  onRequireKey: () => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
}

export function SearchCommandBar({
  mode,
  scraperValues,
  onScraperChange,
  onRunScraper,
  analyzerValues,
  onAnalyzerChange,
  onRunAnalyzer,
  isRunning,
  isAborting,
  onAbort,
  hasApiKey,
  onRequireKey,
  searchInputRef,
}: SearchCommandBarProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const [bulkExpanded, setBulkExpanded] = useState(false);
  const localInputRef = useRef<HTMLInputElement | null>(null);
  const inputRef = searchInputRef ?? localInputRef;

  const activeColors = useMemo(
    () =>
      scraperValues.colors
        .split(",")
        .map((c) => c.trim().replace(/^#/, "").toLowerCase())
        .filter((c) => /^[0-9a-f]{6}$/.test(c)),
    [scraperValues.colors]
  );

  const parsedAnalyzer = useMemo(
    () => parseAssetIdsInput(analyzerValues.rawAssetIds),
    [analyzerValues.rawAssetIds]
  );

  const moreFiltersCount = [
    scraperValues.panoramic,
    scraperValues.isolated,
    scraperValues.transparent,
    scraperValues.copySpace,
    scraperValues.iconOption !== "all",
    scraperValues.minWidth.trim() !== "",
    scraperValues.minHeight.trim() !== "",
    scraperValues.minMegapixels.trim() !== "",
  ].filter(Boolean).length;

  const hasAnyNonDefaultFilter =
    scraperValues.creatorId.trim() !== "" ||
    scraperValues.assetType !== "all" ||
    scraperValues.priceFilter !== "all" ||
    scraperValues.orientation !== "all" ||
    scraperValues.aiFilter !== "all" ||
    scraperValues.order !== "relevance" ||
    activeColors.length > 0 ||
    moreFiltersCount > 0;

  const parsedLimit = Number(scraperValues.maxItems);
  const scraperEstCost =
    Number.isInteger(parsedLimit) && parsedLimit > 0
      ? estimateRunCostUsd("scraper", parsedLimit)
      : null;

  const analyzerEstCost =
    parsedAnalyzer.valid.length > 0
      ? estimateRunCostUsd("analyzer", parsedAnalyzer.valid.length)
      : null;

  const toggleColor = (hex: string) => {
    const exists = activeColors.includes(hex);
    const next = exists
      ? activeColors.filter((c) => c !== hex)
      : [...activeColors, hex].slice(0, 5);
    onScraperChange({ ...scraperValues, colors: next.join(",") });
  };

  const handleScraperSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!hasApiKey) {
      onRequireKey();
      return;
    }

    // Support inline creator:123456 syntax inside the search input
    let rawQuery = scraperValues.query.trim();
    let creatorIdStr = scraperValues.creatorId.trim();
    const inlineCreatorMatch = rawQuery.match(/\bcreator:(\d{3,15})\b/i);
    if (inlineCreatorMatch) {
      creatorIdStr = inlineCreatorMatch[1];
      rawQuery = rawQuery.replace(inlineCreatorMatch[0], "").trim();
      onScraperChange({
        ...scraperValues,
        query: rawQuery,
        creatorId: creatorIdStr,
      });
    }

    const maxItems = Number(scraperValues.maxItems);
    if (!Number.isInteger(maxItems) || maxItems < 0 || maxItems > 1000) {
      setFormError("Result limit must be between 0 and 1,000.");
      return;
    }

    const creatorIdNum = creatorIdStr ? Number(creatorIdStr) : undefined;
    if (
      creatorIdNum !== undefined &&
      (!Number.isInteger(creatorIdNum) || creatorIdNum <= 0)
    ) {
      setFormError("Creator ID must be a valid number.");
      return;
    }

    const minWidthNum = scraperValues.minWidth.trim()
      ? Number(scraperValues.minWidth.trim())
      : undefined;
    const minHeightNum = scraperValues.minHeight.trim()
      ? Number(scraperValues.minHeight.trim())
      : undefined;
    const minMpNum = scraperValues.minMegapixels.trim()
      ? Number(scraperValues.minMegapixels.trim())
      : undefined;

    const cleanedColors = scraperValues.colors.trim()
      ? sanitizeHexColors(scraperValues.colors)
      : undefined;
    if (scraperValues.colors.trim() && !cleanedColors) {
      setFormError("Use 6-digit hex colors without #, e.g. ff0000.");
      return;
    }

    const payload: ScraperActorInput = {
      maxItems,
      query: rawQuery || undefined,
      creatorId: creatorIdNum,
      assetType: scraperValues.assetType,
      priceFilter: scraperValues.priceFilter,
      orientation: scraperValues.orientation,
      panoramic: scraperValues.panoramic,
      isolated: scraperValues.isolated,
      transparent: scraperValues.transparent,
      copySpace: scraperValues.copySpace,
      aiFilter: scraperValues.aiFilter,
      iconOption: scraperValues.iconOption,
      minWidth:
        minWidthNum && Number.isInteger(minWidthNum) && minWidthNum > 0
          ? minWidthNum
          : undefined,
      minHeight:
        minHeightNum && Number.isInteger(minHeightNum) && minHeightNum > 0
          ? minHeightNum
          : undefined,
      minMegapixels:
        minMpNum !== undefined && Number.isFinite(minMpNum) && minMpNum >= 0
          ? minMpNum
          : undefined,
      colors: cleanedColors,
      order: scraperValues.order,
      timeoutSecs: Math.min(
        3600,
        Math.max(30, Number(scraperValues.timeoutSecs) || 300)
      ),
      requestTimeoutSecs: Math.min(
        120,
        Math.max(5, Number(scraperValues.requestTimeoutSecs) || 30)
      ),
      proxyConfiguration: scraperValues.useApifyProxy
        ? scraperValues.proxyGroup === "RESIDENTIAL"
          ? { useApifyProxy: true, apifyProxyGroups: ["RESIDENTIAL"] }
          : { useApifyProxy: true }
        : { useApifyProxy: false },
    };

    const labelParts: string[] = [];
    if (payload.query) labelParts.push(payload.query);
    if (payload.creatorId) labelParts.push(`Creator #${payload.creatorId}`);
    if (labelParts.length === 0) labelParts.push("All Adobe Stock");

    onRunScraper(payload, labelParts.join(" · "));
  };

  const handleAnalyzerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!hasApiKey) {
      onRequireKey();
      return;
    }

    if (parsedAnalyzer.valid.length === 0) {
      setFormError(
        "Enter at least one Adobe Stock numeric ID or stock.adobe.com URL."
      );
      return;
    }

    if (parsedAnalyzer.valid.length > 1000) {
      setFormError("Maximum 1,000 unique IDs per lookup.");
      return;
    }

    const payload: AnalyzerActorInput = {
      assetIds: parsedAnalyzer.valid,
      maxItems: 0,
      timeoutSecs: Math.min(
        3600,
        Math.max(30, Number(analyzerValues.timeoutSecs) || 300)
      ),
      requestTimeoutSecs: Math.min(
        120,
        Math.max(5, Number(analyzerValues.requestTimeoutSecs) || 30)
      ),
      proxyConfiguration: analyzerValues.useApifyProxy
        ? analyzerValues.proxyGroup === "RESIDENTIAL"
          ? { useApifyProxy: true, apifyProxyGroups: ["RESIDENTIAL"] }
          : { useApifyProxy: true }
        : { useApifyProxy: false },
    };

    const label =
      parsedAnalyzer.valid.length === 1
        ? `Asset #${parsedAnalyzer.valid[0].replace(/^.*\//, "")}`
        : `${parsedAnalyzer.valid.length} Assets`;

    onRunAnalyzer(payload, label);
  };

  if (mode === "analyzer") {
    const isMultiline =
      bulkExpanded || analyzerValues.rawAssetIds.includes("\n");

    return (
      <form onSubmit={handleAnalyzerSubmit} className="space-y-2.5">
        <div className="rounded-xl border border-border bg-card shadow-xs focus-within:border-foreground/40 focus-within:ring-2 focus-within:ring-ring/20">
          {isMultiline ? (
            <div className="p-2.5">
              <Textarea
                rows={4}
                value={analyzerValues.rawAssetIds}
                onChange={(e) => {
                  setFormError(null);
                  onAnalyzerChange({
                    ...analyzerValues,
                    rawAssetIds: e.target.value,
                  });
                }}
                placeholder="Paste Adobe Stock IDs or stock.adobe.com URLs (one per line or comma-separated)..."
                className="min-h-[84px] resize-y border-0 bg-transparent p-1 font-mono text-xs shadow-none focus-visible:ring-0"
                disabled={isRunning}
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-mono text-foreground">
                    {parsedAnalyzer.valid.length} valid
                  </span>
                  {parsedAnalyzer.invalid.length > 0 && (
                    <span className="text-amber-600 dark:text-amber-400">
                      · {parsedAnalyzer.invalid.length} ignored
                    </span>
                  )}
                  {analyzerEstCost !== null && (
                    <span className="font-mono">
                      · ~${analyzerEstCost.toFixed(4)}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setBulkExpanded(false)}
                    className="h-8 text-xs text-muted-foreground"
                  >
                    Compact
                  </Button>
                  {analyzerValues.rawAssetIds && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isRunning}
                      onClick={() =>
                        onAnalyzerChange({ ...analyzerValues, rawAssetIds: "" })
                      }
                      className="h-8 text-xs text-muted-foreground"
                    >
                      Clear
                    </Button>
                  )}
                  {isRunning ? (
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={isAborting}
                      onClick={onAbort}
                      className="h-8 gap-1.5 px-3.5 text-xs"
                    >
                      <Square className="h-3 w-3 fill-current" />
                      Stop
                    </Button>
                  ) : (
                    <Button
                      type="submit"
                      size="sm"
                      disabled={parsedAnalyzer.valid.length === 0}
                      className="h-8 gap-1.5 px-4 text-xs"
                    >
                      Analyze {parsedAnalyzer.valid.length || ""}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 p-1.5">
              <Search className="ml-2.5 h-4 w-4 shrink-0 text-muted-foreground" />
              <input
                type="text"
                value={analyzerValues.rawAssetIds}
                onChange={(e) => {
                  setFormError(null);
                  onAnalyzerChange({
                    ...analyzerValues,
                    rawAssetIds: e.target.value,
                  });
                }}
                placeholder="Paste Adobe Stock asset ID or URL (e.g. 841165203 or stock.adobe.com/images/...)"
                disabled={isRunning}
                className="h-9 min-w-0 flex-1 bg-transparent px-1.5 font-mono text-xs text-foreground placeholder:font-sans placeholder:text-muted-foreground focus:outline-hidden sm:text-sm"
              />
              {parsedAnalyzer.valid.length > 0 && (
                <span className="hidden rounded-md bg-muted px-2 py-1 font-mono text-[11px] text-foreground sm:inline-block">
                  {parsedAnalyzer.valid.length} ID
                  {parsedAnalyzer.valid.length === 1 ? "" : "s"}
                </span>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setBulkExpanded(true)}
                className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground"
              >
                Bulk paste
              </Button>
              {isRunning ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={isAborting}
                  onClick={onAbort}
                  className="h-9 gap-1.5 rounded-lg px-4 text-xs"
                >
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Stop
                </Button>
              ) : (
                <Button
                  type="submit"
                  size="sm"
                  className="h-9 gap-1.5 rounded-lg px-4 text-xs font-medium"
                >
                  Analyze
                </Button>
              )}
            </div>
          )}
        </div>

        {formError && (
          <p role="alert" className="text-xs text-destructive">
            {formError}
          </p>
        )}
      </form>
    );
  }

  return (
    <form onSubmit={handleScraperSubmit} className="space-y-2.5">
      {/* Unified Heavy Functional Search Field */}
      <div className="flex flex-col rounded-xl border border-border bg-card shadow-xs transition-shadow focus-within:border-foreground/40 focus-within:ring-2 focus-within:ring-ring/20 sm:flex-row sm:items-center sm:p-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2 sm:py-0">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            type="text"
            value={scraperValues.query}
            onChange={(e) => {
              setFormError(null);
              onScraperChange({ ...scraperValues, query: e.target.value });
            }}
            placeholder='Search Adobe Stock... (press "/" to focus, or type creator:205216144)'
            disabled={isRunning}
            className="h-9 min-w-0 flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-hidden"
            aria-label="Search Adobe Stock"
          />
          {scraperValues.query && !isRunning && (
            <button
              type="button"
              onClick={() => onScraperChange({ ...scraperValues, query: "" })}
              aria-label="Clear search query"
              className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Inline Type + Limit + Search Button */}
        <div className="flex items-center gap-1.5 border-t border-border px-2 py-1.5 sm:border-l sm:border-t-0 sm:py-0 sm:pl-2 sm:pr-0">
          <Select
            value={scraperValues.assetType}
            onValueChange={(v) =>
              onScraperChange({
                ...scraperValues,
                assetType: v as AssetTypeOption,
              })
            }
            disabled={isRunning}
          >
            <SelectTrigger className="h-9 w-[124px] border-0 bg-transparent px-2 text-xs font-medium shadow-none focus:ring-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ASSET_TYPE_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value} className="text-xs">
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="h-5 w-px bg-border" />

          <Select
            value={scraperValues.maxItems}
            onValueChange={(v) =>
              onScraperChange({ ...scraperValues, maxItems: v })
            }
            disabled={isRunning}
          >
            <SelectTrigger className="h-9 w-[112px] border-0 bg-transparent px-2 font-mono text-xs shadow-none focus:ring-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LIMIT_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value} className="text-xs">
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {isRunning ? (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isAborting}
              onClick={onAbort}
              className="ml-auto h-9 gap-1.5 rounded-lg px-4 text-xs sm:ml-1"
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Stop
            </Button>
          ) : (
            <Button
              type="submit"
              size="sm"
              className="ml-auto h-9 gap-1.5 rounded-lg px-5 text-xs font-medium sm:ml-1"
            >
              Search
            </Button>
          )}
        </div>
      </div>

      {/* Compact Single-Line Filter Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        {/* Sort */}
        <Select
          value={scraperValues.order}
          onValueChange={(v) =>
            onScraperChange({ ...scraperValues, order: v as OrderOption })
          }
          disabled={isRunning}
        >
          <SelectTrigger className="h-8 w-auto gap-1.5 rounded-lg border-border bg-background px-2.5 text-xs">
            <span className="text-muted-foreground">Sort:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ORDER_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value} className="text-xs">
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* AI Filter */}
        <Select
          value={scraperValues.aiFilter}
          onValueChange={(v) =>
            onScraperChange({ ...scraperValues, aiFilter: v as AiFilterOption })
          }
          disabled={isRunning}
        >
          <SelectTrigger
            className={`h-8 w-auto gap-1.5 rounded-lg px-2.5 text-xs ${
              scraperValues.aiFilter !== "all"
                ? "border-foreground/50 bg-muted/60 font-medium"
                : "border-border bg-background"
            }`}
          >
            <span className="text-muted-foreground">AI:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {AI_FILTER_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value} className="text-xs">
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Price Filter */}
        <Select
          value={scraperValues.priceFilter}
          onValueChange={(v) =>
            onScraperChange({
              ...scraperValues,
              priceFilter: v as PriceFilterOption,
            })
          }
          disabled={isRunning}
        >
          <SelectTrigger
            className={`h-8 w-auto gap-1.5 rounded-lg px-2.5 text-xs ${
              scraperValues.priceFilter !== "all"
                ? "border-foreground/50 bg-muted/60 font-medium"
                : "border-border bg-background"
            }`}
          >
            <span className="text-muted-foreground">Price:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PRICE_FILTER_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value} className="text-xs">
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Orientation */}
        <Select
          value={scraperValues.orientation}
          onValueChange={(v) =>
            onScraperChange({
              ...scraperValues,
              orientation: v as OrientationOption,
            })
          }
          disabled={isRunning}
        >
          <SelectTrigger
            className={`h-8 w-auto gap-1.5 rounded-lg px-2.5 text-xs ${
              scraperValues.orientation !== "all"
                ? "border-foreground/50 bg-muted/60 font-medium"
                : "border-border bg-background"
            }`}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ORIENTATION_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value} className="text-xs">
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Creator ID Popover */}
        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isRunning}
              className={`h-8 gap-1.5 rounded-lg px-2.5 text-xs font-normal ${
                scraperValues.creatorId
                  ? "border-foreground/50 bg-muted/60 font-medium"
                  : ""
              }`}
            >
              <User className="h-3.5 w-3.5 text-muted-foreground" />
              {scraperValues.creatorId
                ? `Creator #${scraperValues.creatorId}`
                : "Creator"}
              <ChevronDown className="h-3 w-3 opacity-60" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-64 p-3">
            <div className="space-y-2">
              <Label htmlFor="pop-creator-id" className="text-xs font-medium">
                Adobe Stock Creator ID
              </Label>
              <Input
                id="pop-creator-id"
                inputMode="numeric"
                value={scraperValues.creatorId}
                onChange={(e) =>
                  onScraperChange({
                    ...scraperValues,
                    creatorId: e.target.value.replace(/[^\d]/g, ""),
                  })
                }
                placeholder="e.g. 205216144"
                className="h-8 font-mono text-xs"
              />
              <p className="text-[11px] text-muted-foreground">
                Leave search blank to pull their entire portfolio, or combine
                with a keyword.
              </p>
            </div>
          </PopoverContent>
        </Popover>

        {/* Color Popover */}
        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isRunning}
              className={`h-8 gap-1.5 rounded-lg px-2.5 text-xs font-normal ${
                activeColors.length > 0
                  ? "border-foreground/50 bg-muted/60 font-medium"
                  : ""
              }`}
            >
              {activeColors.length > 0 ? (
                <span className="flex items-center -space-x-1">
                  {activeColors.slice(0, 3).map((hex) => (
                    <span
                      key={hex}
                      className="h-3 w-3 rounded-full border border-background"
                      style={{ backgroundColor: `#${hex}` }}
                    />
                  ))}
                </span>
              ) : (
                <Palette className="h-3.5 w-3.5 text-muted-foreground" />
              )}
              Color
              <ChevronDown className="h-3 w-3 opacity-60" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-64 p-3">
            <div className="space-y-2.5">
              <Label className="text-xs font-medium">Dominant Colors</Label>
              <div className="flex flex-wrap gap-2">
                {COLOR_PRESETS.map((preset) => {
                  const selected = activeColors.includes(preset.hex);
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      onClick={() => toggleColor(preset.hex)}
                      title={`${preset.label} (#${preset.hex})`}
                      className={`h-6 w-6 rounded-full border transition-transform hover:scale-110 ${
                        selected
                          ? "ring-2 ring-foreground ring-offset-2 ring-offset-background"
                          : "border-border"
                      }`}
                      style={{ backgroundColor: `#${preset.hex}` }}
                    />
                  );
                })}
              </div>
              <Input
                value={scraperValues.colors}
                onChange={(e) =>
                  onScraperChange({ ...scraperValues, colors: e.target.value })
                }
                placeholder="Hex without #, e.g. ff0000"
                className="h-8 font-mono text-xs"
              />
            </div>
          </PopoverContent>
        </Popover>

        {/* More Filters Popover */}
        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isRunning}
              className={`h-8 gap-1.5 rounded-lg px-2.5 text-xs font-normal ${
                moreFiltersCount > 0
                  ? "border-foreground/50 bg-muted/60 font-medium"
                  : ""
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-muted-foreground" />
              More
              {moreFiltersCount > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-foreground px-1 font-mono text-[10px] text-background">
                  {moreFiltersCount}
                </span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80 p-4">
            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-foreground">
                  Composition
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { key: "panoramic" as const, label: "Panoramic" },
                    { key: "isolated" as const, label: "Isolated" },
                    { key: "transparent" as const, label: "Transparent" },
                    { key: "copySpace" as const, label: "Copy space" },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="flex cursor-pointer items-center justify-between rounded-md border border-border px-2.5 py-1.5 text-xs"
                    >
                      <span>{item.label}</span>
                      <Switch
                        checked={scraperValues[item.key]}
                        onCheckedChange={(checked) =>
                          onScraperChange({
                            ...scraperValues,
                            [item.key]: checked,
                          })
                        }
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-foreground">
                  Dimensions &amp; Icons
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <Label className="text-[11px] text-muted-foreground">
                      Min W (px)
                    </Label>
                    <Input
                      type="number"
                      min={1}
                      placeholder="3000"
                      value={scraperValues.minWidth}
                      onChange={(e) =>
                        onScraperChange({
                          ...scraperValues,
                          minWidth: e.target.value,
                        })
                      }
                      className="mt-1 h-8 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px] text-muted-foreground">
                      Min H (px)
                    </Label>
                    <Input
                      type="number"
                      min={1}
                      placeholder="2000"
                      value={scraperValues.minHeight}
                      onChange={(e) =>
                        onScraperChange({
                          ...scraperValues,
                          minHeight: e.target.value,
                        })
                      }
                      className="mt-1 h-8 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px] text-muted-foreground">
                      Min MP
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      step="0.5"
                      placeholder="10"
                      value={scraperValues.minMegapixels}
                      onChange={(e) =>
                        onScraperChange({
                          ...scraperValues,
                          minMegapixels: e.target.value,
                        })
                      }
                      className="mt-1 h-8 font-mono text-xs"
                    />
                  </div>
                </div>
                <Select
                  value={scraperValues.iconOption}
                  onValueChange={(v) =>
                    onScraperChange({
                      ...scraperValues,
                      iconOption: v as IconOption,
                    })
                  }
                >
                  <SelectTrigger className="h-8 w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ICON_OPTIONS.map((opt) => (
                      <SelectItem
                        key={opt.value}
                        value={opt.value}
                        className="text-xs"
                      >
                        Icon: {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2 border-t border-border pt-3">
                <p className="text-xs font-semibold text-foreground">
                  Proxy &amp; Timeout
                </p>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Use Apify Proxy</span>
                  <Switch
                    checked={scraperValues.useApifyProxy}
                    onCheckedChange={(checked) =>
                      onScraperChange({
                        ...scraperValues,
                        useApifyProxy: checked,
                      })
                    }
                  />
                </div>
                {scraperValues.useApifyProxy && (
                  <Select
                    value={scraperValues.proxyGroup}
                    onValueChange={(v) =>
                      onScraperChange({
                        ...scraperValues,
                        proxyGroup: v as "AUTO" | "RESIDENTIAL",
                      })
                    }
                  >
                    <SelectTrigger className="h-8 w-full text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="AUTO" className="text-xs">
                        Datacenter Proxy (Fast)
                      </SelectItem>
                      <SelectItem value="RESIDENTIAL" className="text-xs">
                        Residential Proxy (Stealth)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>
          </PopoverContent>
        </Popover>

        {hasAnyNonDefaultFilter && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isRunning}
            onClick={() =>
              onScraperChange({
                ...DEFAULT_SCRAPER_FORM,
                query: scraperValues.query,
                maxItems: scraperValues.maxItems,
              })
            }
            className="h-8 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </Button>
        )}

        {/* Quiet right-aligned cost transparency */}
        <span className="ml-auto hidden font-mono text-[11px] text-muted-foreground md:inline">
          {parsedLimit === 0
            ? "$0.30 / 1k results (unlimited)"
            : scraperEstCost !== null
              ? `Est. max ~$${scraperEstCost.toFixed(4)}`
              : ""}
        </span>
      </div>

      {formError && (
        <p role="alert" className="text-xs text-destructive">
          {formError}
        </p>
      )}
    </form>
  );
}
