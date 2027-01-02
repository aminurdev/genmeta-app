import { Suspense } from "react";
import { createFileRoute } from "@tanstack/react-router";
import AdminUserReferralDashboard from "@/features/admin/referral/user-referral-details";
import { ReferralDetailSkeleton } from "@/features/admin/referral/referral-skeleton";
import { createMetadata } from "@/lib/seo";
import { referralByUserQueryOptions } from "@/services/queries/admin-dashboard";

export const Route = createFileRoute("/admin/referral/$userId")({
  loader: async ({ context, params }) => {
    await context.queryClient.prefetchQuery(
      referralByUserQueryOptions(decodeURIComponent(params.userId))
    );
  },
  head: () =>
    createMetadata({
      title: "User Referral Details",
      description: "Inspect user referral history and payouts.",
      noIndex: true,
    }),
  pendingComponent: ReferralDetailSkeleton,
  component: ReferralUserRoute,
});

function ReferralUserRoute() {
  const { userId } = Route.useParams();
  return (
    <Suspense fallback={<ReferralDetailSkeleton />}>
      <AdminUserReferralDashboard userId={decodeURIComponent(userId)} />
    </Suspense>
  );
}
