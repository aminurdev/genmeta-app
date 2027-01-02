import type { ReactNode } from "react";
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
} from "@tanstack/react-router";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import type { RouterContext } from "@/router";
import appCss from "@/styles/globals.css?url";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { AuthProvider } from "@/components/providers/auth-provider";
import { AutoRevalidateListener } from "@/components/providers/auto-revalidate";
import {
  AnalyticsNoScript,
  AnalyticsScripts,
  PageViewTracker,
} from "@/lib/analytics";
import {
  SITE_NAME,
  SITE_URL,
  getOrganizationSchema,
  getSoftwareSchema,
  getWebSiteSchema,
} from "@/lib/seo";
import { NotFound } from "@/components/not-found";

const DEFAULT_TITLE =
  "GenMeta — AI Metadata Generator for Stock Images & Vectors";
const DEFAULT_DESCRIPTION =
  "Generate titles, descriptions, keywords and categories for stock images, vectors and videos with GenMeta. Batch process your files and prepare metadata for leading microstock platforms.";

export const Route = createRootRouteWithContext<RouterContext>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: DEFAULT_TITLE },
      { name: "description", content: DEFAULT_DESCRIPTION },
      { name: "author", content: "GenMeta Technologies" },
      { name: "creator", content: "GenMeta Technologies" },
      { name: "publisher", content: "GenMeta Technologies" },
      {
        name: "keywords",
        content: [
          "AI metadata generator",
          "stock metadata generator",
          "microstock metadata generator",
          "AI keyword generator for stock photos",
          "stock photo keyword generator",
          "AI stock photo metadata generator",
          "microstock keyword generator",
          "AI image keyword generator",
          "stock photo metadata generator",
          "AI metadata generator for Adobe Stock",
          "Adobe Stock keyword generator",
          "Shutterstock keyword generator",
          "Shutterstock metadata generator",
          "Freepik metadata generator",
          "AI keywords for stock images",
          "bulk metadata generator",
          "stock video keyword generator",
          "vector metadata generator",
        ].join(", "),
      },
      { property: "og:type", content: "website" },
      { property: "og:locale", content: "en_US" },
      { property: "og:url", content: SITE_URL },
      { property: "og:site_name", content: SITE_NAME },
      { property: "og:title", content: DEFAULT_TITLE },
      { property: "og:description", content: DEFAULT_DESCRIPTION },
      { property: "og:image", content: `${SITE_URL}/Assets/app-dark.png` },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      {
        property: "og:image:alt",
        content: "GenMeta Desktop AI Metadata Generator for Stock Content",
      },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: DEFAULT_TITLE },
      { name: "twitter:description", content: DEFAULT_DESCRIPTION },
      { name: "twitter:image", content: `${SITE_URL}/Assets/app-dark.png` },
      { name: "twitter:creator", content: "@genmeta_app" },
      {
        name: "robots",
        content:
          "index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/Assets/SVG/icon.svg", type: "image/svg+xml" },
      { rel: "shortcut icon", href: "/Assets/SVG/icon.svg" },
      { rel: "apple-touch-icon", href: "/Assets/SVG/icon.svg" },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify(getSoftwareSchema()),
      },
      {
        type: "application/ld+json",
        children: JSON.stringify(getOrganizationSchema()),
      },
      {
        type: "application/ld+json",
        children: JSON.stringify(getWebSiteSchema()),
      },
    ],
  }),
  notFoundComponent: NotFound,
  component: RootComponent,
});

function RootComponent() {
  return (
    <RootDocument>
      <ThemeProvider
        attribute="class"
        defaultTheme="light"
        enableSystem
        disableTransitionOnChange
      >
        <TooltipProvider>
          <AuthProvider>
            <AutoRevalidateListener />
            <Outlet />
            <AnalyticsScripts />
            <PageViewTracker />
            <Toaster richColors />
          </AuthProvider>
        </TooltipProvider>
      </ThemeProvider>
      {import.meta.env.DEV && (
        <>
          <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-left" />
          <TanStackRouterDevtools position="bottom-right" />
        </>
      )}
    </RootDocument>
  );
}

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className="h-full scroll-smooth antialiased"
      suppressHydrationWarning
    >
      <head>
        <HeadContent />
      </head>
      <body
        className="flex min-h-full flex-col bg-background font-sans"
        suppressHydrationWarning
      >
        <AnalyticsNoScript />
        {children}
        <Scripts />
      </body>
    </html>
  );
}
