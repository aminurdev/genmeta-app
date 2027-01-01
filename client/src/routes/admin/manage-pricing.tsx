import { createFileRoute } from "@tanstack/react-router";
import { PricingDashboard } from "@/components/admin/app/pricing-dashboard";
import { createMetadata } from "@/lib/seo";

export const Route = createFileRoute("/admin/manage-pricing")({
  head: () =>
    createMetadata({
      title: "Manage Pricing",
      description: "Manage GenMeta pricing plans and promo codes.",
      path: "/admin/manage-pricing",
      noIndex: true,
    }),
  component: PricingDashboard,
});
