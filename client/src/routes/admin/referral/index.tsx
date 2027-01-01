import { createFileRoute } from "@tanstack/react-router";
import { AdminReferralDashboard } from "@/features/admin/referral/admin-referral";
import { ReferralSkeleton } from "@/features/admin/referral/referral-skeleton";
import { createMetadata } from "@/lib/seo";

export const Route = createFileRoute("/admin/referral/")({
  head: () =>
    createMetadata({
      title: "Referral Management",
      description: "Manage referral earnings and withdrawals.",
      path: "/admin/referral",
      noIndex: true,
    }),
  pendingComponent: ReferralSkeleton,
  component: AdminReferralDashboard,
});
