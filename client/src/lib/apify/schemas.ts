import { z } from "zod";
import {
  ALLOWED_ACTORS,
  type ActorKey,
  type AnalyzerAssetItem,
  type NormalizedAssetRecord,
  type ScraperAssetItem,
} from "./types";

export const ASSET_TYPE_OPTIONS = [
  { value: "all", label: "All Assets" },
  { value: "images", label: "Images (Photo + Illus + Vector)" },
  { value: "photo", label: "Photos" },
  { value: "illustration", label: "Illustrations" },
  { value: "vector", label: "Vectors" },
  { value: "videos", label: "Videos (Group)" },
  { value: "video", label: "Video" },
  { value: "templates", label: "Templates (Group)" },
  { value: "template", label: "Template" },
  { value: "3d", label: "3D Assets" },
  { value: "audio", label: "Audio" },
] as const;

export const PRICE_FILTER_OPTIONS = [
  { value: "all", label: "All Prices" },
  { value: "standard", label: "Standard" },
  { value: "premium", label: "Premium Only" },
] as const;

export const ORIENTATION_OPTIONS = [
  { value: "all", label: "Any Orientation" },
  { value: "horizontal", label: "Horizontal" },
  { value: "vertical", label: "Vertical" },
  { value: "square", label: "Square" },
] as const;

export const AI_FILTER_OPTIONS = [
  { value: "all", label: "Include All" },
  { value: "exclude", label: "Exclude Generative AI" },
  { value: "only", label: "Generative AI Only" },
] as const;

export const ICON_OPTIONS = [
  { value: "all", label: "All" },
  { value: "single_icon", label: "Single Icon" },
  { value: "icon_sheet", label: "Icon Sheet" },
] as const;

export const ORDER_OPTIONS = [
  { value: "relevance", label: "Relevance" },
  { value: "downloads", label: "Most Downloads" },
  { value: "newest", label: "Newest" },
  { value: "featured", label: "Featured" },
  { value: "undiscovered", label: "Undiscovered" },
] as const;

const proxyConfigurationSchema = z
  .object({
    useApifyProxy: z.boolean().optional(),
    apifyProxyGroups: z.array(z.string().trim().min(1).max(64)).max(5).optional(),
    apifyProxyCountry: z
      .string()
      .trim()
      .regex(/^[A-Z]{2}$/, "Use a 2-letter ISO country code")
      .optional(),
  })
  .strict()
  .optional();

export const scraperInputSchema = z.object({
  maxItems: z.number().int().min(0).max(1000).default(50),
  query: z.string().trim().max(250).optional(),
  creatorId: z.number().int().positive().max(999999999999).optional(),
  assetType: z
    .enum([
      "all",
      "images",
      "videos",
      "templates",
      "3d",
      "photo",
      "illustration",
      "vector",
      "video",
      "template",
      "audio",
    ])
    .default("all"),
  priceFilter: z.enum(["all", "standard", "premium"]).default("all"),
  orientation: z.enum(["all", "horizontal", "vertical", "square"]).default("all"),
  panoramic: z.boolean().default(false),
  isolated: z.boolean().default(false),
  transparent: z.boolean().default(false),
  copySpace: z.boolean().default(false),
  aiFilter: z.enum(["all", "only", "exclude"]).default("all"),
  iconOption: z.enum(["all", "icon_sheet", "single_icon"]).default("all"),
  minWidth: z.number().int().min(1).max(100000).optional(),
  minHeight: z.number().int().min(1).max(100000).optional(),
  minMegapixels: z.number().min(0).max(10000).optional(),
  colors: z
    .string()
    .trim()
    .regex(
      /^([0-9a-fA-F]{6})(,[0-9a-fA-F]{6}){0,4}$/,
      "Use comma-separated 6-character hex colors without # (e.g. ff0000,00ff00)"
    )
    .optional(),
  order: z
    .enum(["relevance", "downloads", "newest", "featured", "undiscovered"])
    .default("relevance"),
  timeoutSecs: z.number().int().min(30).max(3600).default(300),
  requestTimeoutSecs: z.number().int().min(5).max(120).default(30),
  proxyConfiguration: proxyConfigurationSchema,
});

const ASSET_ID_OR_URL_REGEX =
  /^(?:\d{4,15}|https?:\/\/(?:[a-z0-9-]+\.)?stock\.adobe\.com\/[^\s]{1,500})$/i;

export const analyzerInputSchema = z.object({
  assetIds: z
    .array(
      z
        .string()
        .trim()
        .min(4)
        .max(512)
        .regex(
          ASSET_ID_OR_URL_REGEX,
          "Each entry must be a numeric Adobe Stock asset ID or a stock.adobe.com URL"
        )
    )
    .min(1, "Provide at least one Adobe Stock asset ID or URL")
    .max(1000, "Maximum 1,000 asset IDs per run in the web interface"),
  maxItems: z.number().int().min(0).max(100000).default(100),
  timeoutSecs: z.number().int().min(30).max(3600).default(300),
  requestTimeoutSecs: z.number().int().min(5).max(120).default(30),
  proxyConfiguration: proxyConfigurationSchema,
});

export const startRunRequestSchema = z.discriminatedUnion("actor", [
  z.object({
    actor: z.literal("scraper"),
    input: scraperInputSchema,
  }),
  z.object({
    actor: z.literal("analyzer"),
    input: analyzerInputSchema,
  }),
]);

export function parseAssetIdsInput(raw: string): {
  valid: string[];
  invalid: string[];
} {
  const tokens = raw
    .split(/[\r\n,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const valid: string[] = [];
  const invalid: string[] = [];

  for (const token of tokens) {
    if (ASSET_ID_OR_URL_REGEX.test(token)) {
      const key = token.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        valid.push(token);
      }
    } else {
      invalid.push(token);
    }
  }

  return { valid, invalid };
}

export function sanitizeExternalUrl(url: unknown): string | null {
  if (typeof url !== "string" || !url.trim()) return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

export function sanitizeHexColors(raw: string): string | undefined {
  const cleaned = raw
    .split(",")
    .map((part) => part.trim().replace(/^#/, "").toLowerCase())
    .filter((part) => /^[0-9a-f]{6}$/.test(part))
    .slice(0, 5);
  return cleaned.length > 0 ? cleaned.join(",") : undefined;
}

export function estimateRunCostUsd(actor: ActorKey, itemCount: number): number | null {
  if (itemCount <= 0) return null;
  const rate = ALLOWED_ACTORS[actor].pricingPer1000Usd;
  return (itemCount / 1000) * rate;
}

const MEDIA_TYPE_LABELS: Record<number, string> = {
  1: "Photo",
  2: "Illustration",
  3: "Vector",
  4: "Video",
  6: "Audio",
  7: "Template",
  8: "3D",
};

function deriveAssetKind(item: ScraperAssetItem): string {
  if (typeof item.mediaTypeId === "number" && MEDIA_TYPE_LABELS[item.mediaTypeId]) {
    return MEDIA_TYPE_LABELS[item.mediaTypeId];
  }
  const ct = String(item.contentType || "").toLowerCase();
  if (ct.includes("video")) return "Video";
  if (ct.includes("audio")) return "Audio";
  if (ct.includes("svg") || ct.includes("eps") || ct.includes("illustrator")) return "Vector";
  if (ct.includes("image")) return "Photo";
  return "Asset";
}

function extractKeywordsFromRaw(
  keywordList?: Array<{ name: string } | string>,
  keywords?: string[]
): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  const pushWord = (w: unknown) => {
    if (typeof w !== "string") return;
    const trimmed = w.trim();
    if (!trimmed) return;
    const lower = trimmed.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      result.push(trimmed);
    }
  };

  if (Array.isArray(keywords)) {
    for (const k of keywords) pushWord(k);
  }
  if (Array.isArray(keywordList)) {
    for (const k of keywordList) {
      if (typeof k === "string") pushWord(k);
      else if (k && typeof k === "object" && "name" in k) pushWord(k.name);
    }
  }
  return result;
}

function toFiniteNumber(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string" && val.trim() !== "") {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function normalizeDatasetItem(
  actor: ActorKey,
  rawItem: Record<string, unknown>
): NormalizedAssetRecord {
  if (actor === "scraper") {
    const item = rawItem as ScraperAssetItem;
    const assetId = String(item.assetId ?? item.stockId ?? "");
    const isAi =
      typeof item.isGenerativeAi === "boolean" ? item.isGenerativeAi : null;
    const aiStatus =
      isAi === true ? "generative_ai" : isAi === false ? "not_ai" : "unknown";
    const thumb =
      sanitizeExternalUrl(item.thumb500Url) ??
      sanitizeExternalUrl(item.thumbUrl) ??
      sanitizeExternalUrl(item.thumb1000Url);
    const largeThumb =
      sanitizeExternalUrl(item.thumb1000Url) ??
      sanitizeExternalUrl(item.compUrl) ??
      thumb;

    return {
      source: "scraper",
      assetId,
      title: typeof item.assetTitle === "string" ? item.assetTitle : "Untitled Asset",
      creatorName:
        typeof item.creatorName === "string" && item.creatorName.trim()
          ? item.creatorName
          : "Unknown creator",
      creatorId: item.creatorId != null ? String(item.creatorId) : "",
      countryName: typeof item.countryName === "string" ? item.countryName : "",
      assetKind: deriveAssetKind(item),
      contentType: typeof item.contentType === "string" ? item.contentType : "",
      fileFormat:
        typeof item.contentType === "string" && item.contentType.includes("/")
          ? item.contentType.split("/")[1].toUpperCase()
          : "",
      categoryName:
        item.categoryInfo && typeof item.categoryInfo.name === "string"
          ? item.categoryInfo.name
          : "",
      downloadCount: toFiniteNumber(item.downloadCount),
      viewCount: toFiniteNumber(item.viewCount),
      width: toFiniteNumber(item.pixelWidth),
      height: toFiniteNumber(item.pixelHeight),
      sizeBytes: null,
      isGenerativeAi: isAi,
      aiStatus,
      isTransparent:
        typeof item.isTransparent === "boolean" ? item.isTransparent : null,
      isLoop: null,
      premiumLevelId: toFiniteNumber(item.premiumLevelId),
      createdAt: typeof item.createdAt === "string" ? item.createdAt : null,
      uploadDate: null,
      thumbUrl: thumb,
      largeThumbUrl: largeThumb,
      detailsUrl:
        sanitizeExternalUrl(item.detailsUrl) ??
        (assetId ? `https://stock.adobe.com/${encodeURIComponent(assetId)}` : null),
      compUrl: sanitizeExternalUrl(item.compUrl),
      videoPreviewUrl: sanitizeExternalUrl(item.videoPreviewUrl),
      duration: toFiniteNumber(item.duration),
      framerate: toFiniteNumber(item.framerate),
      keywords: extractKeywordsFromRaw(item.keywordList, item.keywords),
      error: typeof rawItem.error === "string" ? rawItem.error : null,
      raw: rawItem,
    };
  }

  const item = rawItem as AnalyzerAssetItem;
  const assetId = String(item.assetId ?? item.stockId ?? "");
  const isAi =
    typeof item.isGentech === "boolean"
      ? item.isGentech
      : item.aiStatus === "generative_ai"
        ? true
        : item.aiStatus === "not_ai"
          ? false
          : null;
  const aiStatus: "generative_ai" | "not_ai" | "unknown" =
    item.aiStatus === "generative_ai" || isAi === true
      ? "generative_ai"
      : item.aiStatus === "not_ai" || isAi === false
        ? "not_ai"
        : "unknown";
  const thumb = sanitizeExternalUrl(item.thumbnailUrl);
  const comp = sanitizeExternalUrl(item.compUrl);

  return {
    source: "analyzer",
    assetId,
    title: typeof item.assetTitle === "string" ? item.assetTitle : "Untitled Asset",
    creatorName:
      typeof item.creatorName === "string" && item.creatorName.trim()
        ? item.creatorName
        : "Unknown creator",
    creatorId: item.creatorId != null ? String(item.creatorId) : "",
    countryName: typeof item.countryName === "string" ? item.countryName : "",
    assetKind:
      typeof item.assetKind === "string" && item.assetKind.trim()
        ? item.assetKind
        : "Asset",
    contentType: typeof item.contentType === "string" ? item.contentType : "",
    fileFormat: typeof item.fileFormat === "string" ? item.fileFormat : "",
    categoryName: typeof item.categoryName === "string" ? item.categoryName : "",
    downloadCount: toFiniteNumber(item.downloadCount),
    viewCount: toFiniteNumber(item.viewCount),
    width: toFiniteNumber(item.width),
    height: toFiniteNumber(item.height),
    sizeBytes: toFiniteNumber(item.sizeBytes),
    isGenerativeAi: isAi,
    aiStatus,
    isTransparent:
      typeof item.isTransparent === "boolean" ? item.isTransparent : null,
    isLoop: typeof item.isLoop === "boolean" ? item.isLoop : null,
    premiumLevelId: toFiniteNumber(item.premiumLevelId),
    createdAt: typeof item.creationDate === "string" ? item.creationDate : null,
    uploadDate: typeof item.uploadDate === "string" ? item.uploadDate : null,
    thumbUrl: thumb,
    largeThumbUrl: comp ?? thumb,
    detailsUrl:
      sanitizeExternalUrl(item.assetUrl) ??
      (assetId ? `https://stock.adobe.com/${encodeURIComponent(assetId)}` : null),
    compUrl: comp,
    videoPreviewUrl: sanitizeExternalUrl(item.videoPreviewUrl),
    duration: toFiniteNumber(item.duration),
    framerate: toFiniteNumber(item.framerate),
    keywords: extractKeywordsFromRaw(undefined, item.keywords),
    error: typeof item.error === "string" ? item.error : null,
    raw: rawItem,
  };
}

/**
 * RFC 4180 CSV cell escaping with Excel/Sheets formula injection neutralization.
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let str = String(value);
  // Prevent CSV formula injection (=, +, -, @, tab, CR)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvExport(items: NormalizedAssetRecord[]): string {
  const headers = [
    "Asset ID",
    "Title",
    "Type",
    "Category",
    "Downloads",
    "Views",
    "Creator Name",
    "Creator ID",
    "Country",
    "Dimensions",
    "File Format",
    "Size (Bytes)",
    "Generative AI",
    "Transparent",
    "Created / Upload Date",
    "Keywords",
    "Adobe Stock URL",
    "Thumbnail URL",
  ];

  const rows = items.map((item) => [
    item.assetId,
    item.title,
    item.assetKind,
    item.categoryName,
    item.downloadCount ?? "",
    item.viewCount ?? "",
    item.creatorName,
    item.creatorId,
    item.countryName,
    item.width && item.height ? `${item.width}x${item.height}` : "",
    item.fileFormat,
    item.sizeBytes ?? "",
    item.aiStatus,
    item.isTransparent === null ? "" : item.isTransparent ? "Yes" : "No",
    item.uploadDate ?? item.createdAt ?? "",
    item.keywords.join(", "),
    item.detailsUrl ?? "",
    item.thumbUrl ?? "",
  ]);

  return [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((r) => r.map(escapeCsvCell).join(",")),
  ].join("\r\n");
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes <= 0) return "—";
  const units = ["B", "KB", "MB", "GB"];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function formatNumber(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("en-US").format(n);
}

export function formatCompactNumber(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(n);
}
