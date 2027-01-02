import { createFileRoute } from "@tanstack/react-router";
import PricingPage from "@/features/pricing/pricing-page";
import { createMetadata } from "@/lib/seo";
import { allPricingQueryOptions } from "@/services/queries/pricing";

export const Route = createFileRoute("/_public/pricing")({
  loader: async ({ context }) => {
    await context.queryClient.prefetchQuery(allPricingQueryOptions());
  },
  head: () =>
    createMetadata({
      title: "Pricing & Plans — Free and Premium Stock Metadata | GenMeta",
      description:
        "Explore transparent pricing plans for GenMeta. Start free with 50 credits, or upgrade to Pro or Unlimited for high-volume batch stock metadata generation.",
      path: "/pricing",
      keywords: [
        "GenMeta pricing",
        "stock metadata generator pricing",
        "microstock keywording plans",
        "AI metadata credits",
      ],
    }),
  component: PricingPage,
});
