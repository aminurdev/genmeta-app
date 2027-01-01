import { createFileRoute } from "@tanstack/react-router";
import { SITE_URL } from "@/lib/seo";

interface SitemapEntry {
  path: string;
  changeFrequency: "daily" | "weekly" | "monthly" | "yearly";
  priority: number;
}

const SITEMAP_ENTRIES: SitemapEntry[] = [
  { path: "/", changeFrequency: "daily", priority: 1.0 },
  { path: "/ai-metadata-generator", changeFrequency: "weekly", priority: 0.95 },
  {
    path: "/ai-stock-keyword-generator",
    changeFrequency: "weekly",
    priority: 0.9,
  },
  { path: "/for-adobe-stock", changeFrequency: "weekly", priority: 0.9 },
  { path: "/for-shutterstock", changeFrequency: "weekly", priority: 0.9 },
  { path: "/for-freepik", changeFrequency: "weekly", priority: 0.85 },
  { path: "/for-vectors", changeFrequency: "weekly", priority: 0.85 },
  { path: "/for-stock-video", changeFrequency: "weekly", priority: 0.85 },
  {
    path: "/microstock-metadata-generator",
    changeFrequency: "weekly",
    priority: 0.85,
  },
  { path: "/download", changeFrequency: "weekly", priority: 0.9 },
  { path: "/pricing", changeFrequency: "weekly", priority: 0.8 },
  { path: "/about", changeFrequency: "monthly", priority: 0.6 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.6 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.4 },
  { path: "/privacy-policy", changeFrequency: "yearly", priority: 0.4 },
  { path: "/refund-policy", changeFrequency: "yearly", priority: 0.4 },
];

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const lastMod = new Date().toISOString();
        const urls = SITEMAP_ENTRIES.map(
          (entry) => `  <url>
    <loc>${SITE_URL}${entry.path}</loc>
    <lastmod>${lastMod}</lastmod>
    <changefreq>${entry.changeFrequency}</changefreq>
    <priority>${entry.priority.toFixed(2)}</priority>
  </url>`
        ).join("\n");

        const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>`;

        return new Response(xml, {
          status: 200,
          headers: {
            "Content-Type": "application/xml; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
