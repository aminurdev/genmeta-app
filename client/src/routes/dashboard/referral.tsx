import { createFileRoute } from "@tanstack/react-router";
import { ReferralDashboard } from "@/components/dashboard/referral";
import { ReferralDashboardSkeleton } from "@/components/dashboard/referral-skeleton";
import { createMetadata } from "@/lib/seo";

export const Route = createFileRoute("/dashboard/referral")({
  head: () =>
    createMetadata({
      title: "Referral Program",
      description: "Share your referral link and track your GenMeta earnings.",
      path: "/dashboard/referral",
      noIndex: true,
    }),
  pendingComponent: ReferralDashboardSkeleton,
  component: ReferralDashboard,
});
