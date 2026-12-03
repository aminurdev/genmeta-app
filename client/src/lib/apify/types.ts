export type ActorKey = "scraper" | "analyzer";

export const ALLOWED_ACTORS: Record<
  ActorKey,
  {
    apiId: string;
    slug: string;
    name: string;
    shortName: string;
    pricingPer1000Usd: number;
    storeUrl: string;
  }
> = {
  scraper: {
    apiId: "kawsar~adobe-stock-scraper",
    slug: "kawsar/adobe-stock-scraper",
    name: "Adobe Stock Scraper",
    shortName: "Scraper",
    pricingPer1000Usd: 0.3,
    storeUrl: "https://apify.com/kawsar/adobe-stock-scraper",
  },
  analyzer: {
    apiId: "kawsar~adobe-stock-analyzer",
    slug: "kawsar/adobe-stock-analyzer",
    name: "Adobe Stock Analyzer",
    shortName: "Analyzer",
    pricingPer1000Usd: 0.2,
    storeUrl: "https://apify.com/kawsar/adobe-stock-analyzer",
  },
};

export type AssetTypeOption =
  | "all"
  | "images"
  | "videos"
  | "templates"
  | "3d"
  | "photo"
  | "illustration"
  | "vector"
  | "video"
  | "template"
  | "audio";

export type PriceFilterOption = "all" | "standard" | "premium";
export type OrientationOption = "all" | "horizontal" | "vertical" | "square";
export type AiFilterOption = "all" | "only" | "exclude";
export type IconOption = "all" | "icon_sheet" | "single_icon";
export type OrderOption =
  | "relevance"
  | "downloads"
  | "newest"
  | "featured"
  | "undiscovered";

export interface ProxyConfigurationInput {
  useApifyProxy?: boolean;
  apifyProxyGroups?: string[];
  apifyProxyCountry?: string;
}

export interface ScraperActorInput {
  maxItems: number;
  query?: string;
  creatorId?: number;
  assetType: AssetTypeOption;
  priceFilter: PriceFilterOption;
  orientation: OrientationOption;
  panoramic: boolean;
  isolated: boolean;
  transparent: boolean;
  copySpace: boolean;
  aiFilter: AiFilterOption;
  iconOption: IconOption;
  minWidth?: number;
  minHeight?: number;
  minMegapixels?: number;
  colors?: string;
  order: OrderOption;
  timeoutSecs: number;
  requestTimeoutSecs: number;
  proxyConfiguration?: ProxyConfigurationInput;
}

export interface AnalyzerActorInput {
  assetIds: string[];
  maxItems: number;
  timeoutSecs: number;
  requestTimeoutSecs: number;
  proxyConfiguration?: ProxyConfigurationInput;
}

export interface ApifyUserSummary {
  id: string;
  username: string;
  planName?: string;
}

export type ApifyRunStatus =
  | "READY"
  | "RUNNING"
  | "SUCCEEDED"
  | "FAILED"
  | "TIMING-OUT"
  | "TIMED-OUT"
  | "ABORTING"
  | "ABORTED";

export interface ApifyRunInfo {
  id: string;
  actId: string;
  actorKey?: ActorKey;
  status: ApifyRunStatus;
  statusMessage?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  defaultDatasetId?: string | null;
  defaultKeyValueStoreId?: string | null;
  defaultRequestQueueId?: string | null;
  usageTotalUsd?: number | null;
  stats?: {
    durationMillis?: number;
    runTimeSecs?: number;
    computeUnits?: number;
  };
}

export interface ScraperKeywordItem {
  name: string;
}

export interface ScraperAssetItem {
  assetId?: number | string;
  stockId?: number | string;
  assetTitle?: string;
  detailsUrl?: string;
  creatorId?: number | string;
  creatorName?: string;
  countryName?: string;
  pixelWidth?: number;
  pixelHeight?: number;
  contentType?: string;
  mediaTypeId?: number;
  categoryInfo?: {
    id?: number | string;
    name?: string;
  } | null;
  premiumLevelId?: number;
  keywordList?: Array<ScraperKeywordItem | string>;
  keywords?: string[];
  createdAt?: string;
  thumbUrl?: string;
  thumb500Url?: string;
  thumb1000Url?: string;
  compUrl?: string;
  downloadCount?: number;
  viewCount?: number;
  isGenerativeAi?: boolean;
  isTransparent?: boolean;
  iconOption?: string | null;
  duration?: number | null;
  framerate?: number | null;
  videoPreviewUrl?: string | null;
  videoPreviewWidth?: number | null;
  videoPreviewHeight?: number | null;
  [key: string]: unknown;
}

export interface AnalyzerAssetItem {
  assetId?: string | number;
  assetTitle?: string;
  assetKind?: string;
  contentType?: string;
  fileFormat?: string;
  creatorName?: string;
  creatorId?: string | number;
  countryName?: string;
  uploadDate?: string;
  creationDate?: string;
  downloadCount?: number;
  viewCount?: number;
  assetUrl?: string;
  thumbnailUrl?: string;
  dimensions?: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
  categoryName?: string;
  categoryId?: string | number;
  aiStatus?: "generative_ai" | "not_ai" | "unknown" | string;
  isGentech?: boolean | null;
  isTransparent?: boolean | null;
  isLoop?: boolean | null;
  premiumLevelId?: number | null;
  mediaTypeId?: number | null;
  stockId?: string | number;
  compUrl?: string;
  keywords?: string[];
  vectorType?: string | null;
  duration?: number | null;
  framerate?: number | null;
  videoPreviewUrl?: string | null;
  videoPreviewWidth?: number | null;
  videoPreviewHeight?: number | null;
  templateTypeId?: string | number | null;
  templateCategoryIds?: Array<string | number> | null;
  error?: string;
  [key: string]: unknown;
}

export interface NormalizedAssetRecord {
  source: ActorKey;
  assetId: string;
  title: string;
  creatorName: string;
  creatorId: string;
  countryName: string;
  assetKind: string;
  contentType: string;
  fileFormat: string;
  categoryName: string;
  downloadCount: number | null;
  viewCount: number | null;
  width: number | null;
  height: number | null;
  sizeBytes: number | null;
  isGenerativeAi: boolean | null;
  aiStatus: "generative_ai" | "not_ai" | "unknown";
  isTransparent: boolean | null;
  isLoop: boolean | null;
  premiumLevelId: number | null;
  createdAt: string | null;
  uploadDate: string | null;
  thumbUrl: string | null;
  largeThumbUrl: string | null;
  detailsUrl: string | null;
  compUrl: string | null;
  videoPreviewUrl: string | null;
  duration: number | null;
  framerate: number | null;
  keywords: string[];
  error: string | null;
  raw: Record<string, unknown>;
}

export interface SessionRunRecord {
  id: string;
  actor: ActorKey;
  label: string;
  startedAt: string;
  finishedAt?: string | null;
  status: ApifyRunStatus;
  datasetId?: string | null;
  itemCount: number;
  totalInDataset?: number;
  cleanedApifyStorage?: boolean;
  usageTotalUsd?: number | null;
  items: NormalizedAssetRecord[];
}
