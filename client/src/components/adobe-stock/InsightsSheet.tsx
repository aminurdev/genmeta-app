"use client";

import React, { useMemo } from "react";
import { Copy } from "lucide-react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatCompactNumber, formatNumber } from "@/lib/apify/schemas";
import type { NormalizedAssetRecord } from "@/lib/apify/types";

interface InsightsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: NormalizedAssetRecord[];
  label: string;
}

export function InsightsSheet({
  open,
  onOpenChange,
  items,
  label,
}: InsightsSheetProps) {
  const stats = useMemo(() => {
    const valid = items.filter((i) => !i.error);
    let totalDownloads = 0;
    let downloadsCount = 0;
    let totalViews = 0;
    let viewsCount = 0;
    let aiCount = 0;
    let nonAiCount = 0;
    const creators = new Set<string>();
    const kwMap = new Map<string, number>();
    const catMap = new Map<string, number>();
    const kindMap = new Map<string, number>();

    for (const item of valid) {
      if (item.downloadCount !== null) {
        totalDownloads += item.downloadCount;
        downloadsCount += 1;
      }
      if (item.viewCount !== null && item.viewCount > 0) {
        totalViews += item.viewCount;
        viewsCount += 1;
      }
      if (item.aiStatus === "generative_ai") aiCount += 1;
      else if (item.aiStatus === "not_ai") nonAiCount += 1;

      if (item.creatorId || item.creatorName) {
        creators.add(item.creatorId || item.creatorName);
      }
      if (item.categoryName) {
        catMap.set(item.categoryName, (catMap.get(item.categoryName) || 0) + 1);
      }
      if (item.assetKind) {
        kindMap.set(item.assetKind, (kindMap.get(item.assetKind) || 0) + 1);
      }
      for (const kw of item.keywords) {
        const lower = kw.toLowerCase();
        kwMap.set(lower, (kwMap.get(lower) || 0) + 1);
      }
    }

    const topKeywords = Array.from(kwMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 30)
      .map(([keyword, count]) => ({ keyword, count }));

    const categories = Array.from(catMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);

    const kinds = Array.from(kindMap.entries()).sort((a, b) => b[1] - a[1]);
    const aiKnown = aiCount + nonAiCount;

    return {
      total: valid.length,
      totalDownloads,
      avgDownloads:
        downloadsCount > 0 ? Math.round(totalDownloads / downloadsCount) : null,
      totalViews,
      viewsCount,
      aiPercent: aiKnown > 0 ? Math.round((aiCount / aiKnown) * 100) : null,
      aiCount,
      nonAiCount,
      uniqueCreators: creators.size,
      topKeywords,
      categories,
      kinds,
    };
  }, [items]);

  const handleCopyKeywords = async () => {
    const text = stats.topKeywords.map((k) => k.keyword).join(", ");
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`Copied top ${stats.topKeywords.length} keywords`);
    } catch {
      toast.error("Failed to copy keywords");
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader className="border-b border-border pb-4">
          <SheetTitle className="text-base">Dataset Insights</SheetTitle>
          <SheetDescription className="text-xs">
            Computed live from {formatNumber(stats.total)} assets ({label})
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 p-4">
          {/* Summary Grid */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-lg border border-border p-3">
              <p className="text-[11px] text-muted-foreground">Total Downloads</p>
              <p className="mt-1 font-mono text-lg font-semibold">
                {formatCompactNumber(stats.totalDownloads)}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Avg {formatNumber(stats.avgDownloads)} / asset
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-[11px] text-muted-foreground">Total Views</p>
              <p className="mt-1 font-mono text-lg font-semibold">
                {stats.viewsCount > 0
                  ? formatCompactNumber(stats.totalViews)
                  : "—"}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {stats.viewsCount > 0
                  ? `${stats.viewsCount} assets with views`
                  : "Use Analyze IDs for views"}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-[11px] text-muted-foreground">Generative AI</p>
              <p className="mt-1 font-mono text-lg font-semibold">
                {stats.aiPercent !== null ? `${stats.aiPercent}%` : "—"}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {stats.aiCount} AI · {stats.nonAiCount} Non-AI
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-[11px] text-muted-foreground">Creators</p>
              <p className="mt-1 font-mono text-lg font-semibold">
                {formatNumber(stats.uniqueCreators)}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Unique contributors
              </p>
            </div>
          </div>

          {/* Keyword Frequency Chart */}
          {stats.topKeywords.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-foreground">
                  Top Keywords
                </h3>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCopyKeywords}
                  className="h-7 gap-1.5 text-xs"
                >
                  <Copy className="h-3 w-3" />
                  Copy Top {stats.topKeywords.length}
                </Button>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={stats.topKeywords.slice(0, 12)}
                    layout="vertical"
                    margin={{ top: 0, right: 12, left: 0, bottom: 0 }}
                  >
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="keyword"
                      width={100}
                      tick={{ fontSize: 11, fill: "var(--foreground)" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <RechartsTooltip
                      cursor={{ fill: "var(--muted)", opacity: 0.45 }}
                      contentStyle={{
                        backgroundColor: "var(--popover)",
                        borderColor: "var(--border)",
                        borderRadius: "8px",
                        fontSize: "12px",
                        color: "var(--popover-foreground)",
                      }}
                    />
                    <Bar
                      dataKey="count"
                      name="Assets"
                      fill="var(--brand)"
                      radius={[0, 4, 4, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Media Kinds */}
          {stats.kinds.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-foreground">
                Media Types
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {stats.kinds.map(([kind, count]) => (
                  <Badge
                    key={kind}
                    variant="secondary"
                    className="gap-1.5 font-normal"
                  >
                    <span>{kind}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {count}
                    </span>
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {/* Categories */}
          {stats.categories.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-foreground">
                Categories
              </h3>
              <div className="space-y-2">
                {stats.categories.map(([cat, count]) => {
                  const pct =
                    stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
                  return (
                    <div key={cat} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="truncate">{cat}</span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-foreground/80"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
