import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import { AdobeStockStudio } from "@/components/adobe-stock/AdobeStockStudio";

export const metadata: Metadata = createMetadata({
  title: "Adobe Stock Research & Analyzer Studio (BYOK) | GenMeta",
  description:
    "Security-first Adobe Stock scraper and asset analyzer workbench powered by Apify. Research keywords, downloads, views, creator portfolios, and generative AI signals using your own Apify API token.",
  path: "/adobe-stock-research",
  keywords: [
    "Adobe Stock scraper",
    "Adobe Stock analyzer",
    "Adobe Stock keyword research",
    "Adobe Stock download checker",
    "Adobe Stock portfolio analyzer",
    "Apify Adobe Stock tool",
    "microstock competitor analysis",
  ],
});

export default function AdobeStockResearchPage() {
  return <AdobeStockStudio />;
}
