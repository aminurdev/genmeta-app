import { ENV } from "./env";

export const SITE_URL = ENV.appUrl || "https://genmeta.app";
export const SITE_NAME = "GenMeta";

export interface CreateMetadataOptions {
  title: string;
  description: string;
  path?: string;
  keywords?: string[];
  image?: string;
  noIndex?: boolean;
  /** Skip appending "| GenMeta" template suffix when title already includes brand */
  absoluteTitle?: boolean;
}

export interface RouteHeadConfig {
  meta: Array<Record<string, string | undefined>>;
  links?: Array<Record<string, string | undefined>>;
}

const DEFAULT_KEYWORDS = [
  "AI metadata generator",
  "stock metadata generator",
  "microstock metadata generator",
  "stock photo keyword generator",
  "AI stock photo metadata generator",
  "microstock keyword generator",
  "Adobe Stock keyword generator",
  "Shutterstock keyword generator",
  "Freepik metadata generator",
  "stock video keyword generator",
  "vector metadata generator",
  "bulk metadata generator",
  "IPTC metadata generator",
  "XMP metadata generator",
];

function formatTitle(title: string, absoluteTitle?: boolean): string {
  if (absoluteTitle || title.includes(SITE_NAME)) {
    return title;
  }
  return `${title} | ${SITE_NAME}`;
}

export function createMetadata({
  title,
  description,
  path,
  keywords = [],
  image = "/Assets/app-dark.png",
  noIndex = false,
  absoluteTitle = false,
}: CreateMetadataOptions): RouteHeadConfig {
  const fullTitle = formatTitle(title, absoluteTitle);
  const canonicalUrl = path
    ? `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`
    : undefined;
  const imageUrl = image.startsWith("http")
    ? image
    : `${SITE_URL}${image.startsWith("/") ? image : `/${image}`}`;

  const mergedKeywords = Array.from(new Set([...keywords, ...DEFAULT_KEYWORDS]));

  const meta: Array<Record<string, string | undefined>> = [
    { title: fullTitle },
    { name: "description", content: description },
    { name: "keywords", content: mergedKeywords.join(", ") },
    {
      name: "robots",
      content: noIndex
        ? "noindex, nofollow"
        : "index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1",
    },
    { property: "og:title", content: fullTitle },
    { property: "og:description", content: description },
    { property: "og:site_name", content: SITE_NAME },
    { property: "og:locale", content: "en_US" },
    { property: "og:type", content: "website" },
    { property: "og:image", content: imageUrl },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { property: "og:image:alt", content: fullTitle },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: fullTitle },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: imageUrl },
    { name: "twitter:creator", content: "@genmeta_app" },
  ];

  if (canonicalUrl) {
    meta.push({ property: "og:url", content: canonicalUrl });
  }

  const links: Array<Record<string, string | undefined>> = [];
  if (canonicalUrl) {
    links.push({ rel: "canonical", href: canonicalUrl });
  }

  return {
    meta,
    ...(links.length > 0 ? { links } : {}),
  };
}

export function getSoftwareSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "GenMeta",
    operatingSystem: "Windows 10, Windows 11 (64-bit)",
    applicationCategory: "MultimediaApplication",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
      description: "Free plan with 50 credits included",
    },
    description:
      "AI-powered desktop metadata generator for microstock creators. Generate titles, descriptions, and keywords for stock photos, vectors, and videos.",
    url: SITE_URL,
    downloadUrl: `${SITE_URL}/download`,
    featureList: [
      "AI Metadata Generator for Stock Photos, Vectors & Videos",
      "Stock photo keyword generator with relevance-ranking",
      "Batch metadata generation for hundreds of creative files",
      "Metadata embedding directly into EXIF, IPTC and XMP",
      "Agency-formatted CSV exports for Adobe Stock, Shutterstock, Freepik, iStock",
      "Local desktop processing with complete file privacy",
    ],
  };
}

export function getOrganizationSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "GenMeta Technologies",
    url: SITE_URL,
    logo: `${SITE_URL}/Assets/SVG/icon.svg`,
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      email: "support@genmeta.app",
    },
  };
}

export function getWebSiteSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "GenMeta",
    url: SITE_URL,
    description:
      "Generate titles, descriptions, keywords and categories for stock images, vectors and videos with GenMeta.",
  };
}

export function getFaqSchema(faqs: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

export function getBreadcrumbSchema(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: `${SITE_URL}${item.path.startsWith("/") ? item.path : `/${item.path}`}`,
    })),
  };
}
