"use client";

import React, { useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Microscope,
  Sparkles,
  UserSearch,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatBytes, formatNumber } from "@/lib/apify/schemas";
import type { NormalizedAssetRecord } from "@/lib/apify/types";

interface AssetDetailDialogProps {
  asset: NormalizedAssetRecord | null;
  onClose: () => void;
  onAnalyzeAsset: (assetId: string) => void;
  onScrapeCreator: (creatorId: string) => void;
}

export function AssetDetailDialog({
  asset,
  onClose,
  onAnalyzeAsset,
  onScrapeCreator,
}: AssetDetailDialogProps) {
  const [showRawJson, setShowRawJson] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!asset) return null;

  const copyText = async (text: string, label: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast.success(`Copied ${label}`);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      toast.error("Failed to copy to clipboard");
    }
  };

  return (
    <Dialog
      open={Boolean(asset)}
      onOpenChange={(open) => {
        if (!open) {
          setShowRawJson(false);
          onClose();
        }
      }}
    >
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <Badge variant="outline" className="font-mono text-[11px]">
              #{asset.assetId || "N/A"}
            </Badge>
            <Badge variant="secondary">{asset.assetKind}</Badge>
            {asset.aiStatus === "generative_ai" && (
              <Badge className="gap-1 bg-violet-600 text-white hover:bg-violet-600">
                <Sparkles className="h-3 w-3" />
                Generative AI
              </Badge>
            )}
            {asset.isTransparent && (
              <Badge variant="outline">Transparent BG</Badge>
            )}
            {asset.premiumLevelId != null && asset.premiumLevelId > 1 && (
              <Badge
                variant="outline"
                className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400"
              >
                Premium (L{asset.premiumLevelId})
              </Badge>
            )}
          </div>
          <DialogTitle className="mt-1 text-base leading-snug sm:text-lg">
            {asset.title}
          </DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span>
              Creator:{" "}
              <strong className="font-medium text-foreground">
                {asset.creatorName}
              </strong>
              {asset.creatorId ? ` (#${asset.creatorId})` : ""}
            </span>
            {asset.countryName && <span>· {asset.countryName}</span>}
            {asset.categoryName && <span>· {asset.categoryName}</span>}
          </DialogDescription>
        </DialogHeader>

        {/* Preview Stage */}
        <div className="overflow-hidden rounded-lg border border-border bg-muted/40">
          {asset.videoPreviewUrl ? (
            <video
              src={asset.videoPreviewUrl}
              poster={asset.largeThumbUrl ?? asset.thumbUrl ?? undefined}
              controls
              playsInline
              preload="metadata"
              className="max-h-80 w-full bg-black object-contain"
            />
          ) : asset.largeThumbUrl || asset.thumbUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={asset.largeThumbUrl ?? asset.thumbUrl ?? ""}
              alt={asset.title}
              referrerPolicy="no-referrer"
              className="max-h-80 w-full object-contain"
            />
          ) : (
            <div className="flex h-40 items-center justify-center text-xs text-muted-foreground">
              No preview URL returned for this asset
            </div>
          )}
        </div>

        {/* Action Row */}
        <div className="flex flex-wrap items-center gap-2">
          {asset.detailsUrl && (
            <Button asChild size="sm" className="gap-1.5">
              <a
                href={asset.detailsUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open on Adobe Stock
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </Button>
          )}
          {asset.assetId && asset.source === "scraper" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                onClose();
                onAnalyzeAsset(asset.assetId);
              }}
            >
              <Microscope className="h-3.5 w-3.5" />
              Deep Analyze Asset
            </Button>
          )}
          {asset.creatorId && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                onClose();
                onScrapeCreator(asset.creatorId);
              }}
            >
              <UserSearch className="h-3.5 w-3.5" />
              Scrape Creator Portfolio
            </Button>
          )}
          {asset.assetId && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="gap-1.5"
              onClick={() => copyText(asset.assetId, "Asset ID", "id")}
            >
              {copiedKey === "id" ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Copy ID
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-auto gap-1.5 text-xs text-muted-foreground"
            onClick={() => setShowRawJson((prev) => !prev)}
          >
            <Code2 className="h-3.5 w-3.5" />
            {showRawJson ? "Hide Raw JSON" : "Raw JSON"}
          </Button>
        </div>

        {/* Metadata Grid */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-lg border border-border bg-muted/20 p-3">
            <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <Download className="h-3 w-3" /> Downloads
            </p>
            <p className="mt-1 font-mono text-sm font-semibold">
              {formatNumber(asset.downloadCount)}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-muted/20 p-3">
            <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <Eye className="h-3 w-3" /> Views
            </p>
            <p className="mt-1 font-mono text-sm font-semibold">
              {asset.viewCount !== null && asset.viewCount > 0
                ? formatNumber(asset.viewCount)
                : "—"}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-muted/20 p-3">
            <p className="text-[11px] text-muted-foreground">Dimensions</p>
            <p className="mt-1 font-mono text-sm font-semibold">
              {asset.width && asset.height
                ? `${asset.width} × ${asset.height}`
                : "—"}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-muted/20 p-3">
            <p className="text-[11px] text-muted-foreground">Format / Size</p>
            <p className="mt-1 font-mono text-sm font-semibold">
              {asset.fileFormat || asset.contentType || "—"}
              {asset.sizeBytes ? ` · ${formatBytes(asset.sizeBytes)}` : ""}
            </p>
          </div>
        </div>

        {/* Secondary Metadata */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-border p-3 text-xs sm:grid-cols-3">
          <div>
            <span className="text-muted-foreground">Created: </span>
            <span className="font-mono text-foreground">
              {asset.createdAt ? asset.createdAt.slice(0, 10) : "—"}
            </span>
          </div>
          <div>
            <span className="text-muted-foreground">Uploaded: </span>
            <span className="font-mono text-foreground">
              {asset.uploadDate ? asset.uploadDate.slice(0, 10) : "—"}
            </span>
          </div>
          <div>
            <span className="text-muted-foreground">AI Status: </span>
            <span className="font-mono text-foreground">{asset.aiStatus}</span>
          </div>
          {asset.duration != null && (
            <div>
              <span className="text-muted-foreground">Duration: </span>
              <span className="font-mono text-foreground">
                {asset.duration}s
              </span>
            </div>
          )}
          {asset.framerate != null && (
            <div>
              <span className="text-muted-foreground">Framerate: </span>
              <span className="font-mono text-foreground">
                {asset.framerate} fps
              </span>
            </div>
          )}
          {asset.isLoop !== null && (
            <div>
              <span className="text-muted-foreground">Loop: </span>
              <span className="font-mono text-foreground">
                {asset.isLoop ? "Yes" : "No"}
              </span>
            </div>
          )}
        </div>

        {/* Keywords */}
        {asset.keywords.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold text-foreground">
                Keywords ({asset.keywords.length})
              </h4>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 gap-1.5 text-xs"
                onClick={() =>
                  copyText(asset.keywords.join(", "), "all keywords", "kw")
                }
              >
                {copiedKey === "kw" ? (
                  <Check className="h-3 w-3 text-emerald-500" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                Copy All Keywords
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {asset.keywords.map((kw, idx) => (
                <button
                  key={`${kw}-${idx}`}
                  type="button"
                  onClick={() => copyText(kw, `"${kw}"`, `kw-${idx}`)}
                  className="rounded-md border border-border bg-muted/40 px-2 py-0.5 text-xs text-foreground transition-colors hover:border-foreground/40 hover:bg-muted"
                  title="Click to copy keyword"
                >
                  {kw}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Raw JSON */}
        {showRawJson && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">
                Raw Apify Dataset Item
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() =>
                  copyText(
                    JSON.stringify(asset.raw, null, 2),
                    "raw JSON",
                    "raw"
                  )
                }
              >
                Copy JSON
              </Button>
            </div>
            <pre className="max-h-60 overflow-auto rounded-lg border border-border bg-muted/40 p-3 font-mono text-[11px] leading-relaxed text-foreground">
              {JSON.stringify(asset.raw, null, 2)}
            </pre>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
