import { Suspense } from "react";
import { createFileRoute } from "@tanstack/react-router";
import DashboardStats from "@/components/admin/app/AdminDashboardStats";
import { AdminDashboardSkeleton } from "@/components/admin/admin-dashboard-skeleton";
import { createMetadata } from "@/lib/seo";
import { adminOverviewQueryOptions } from "@/services/queries/admin-dashboard";

export const Route = createFileRoute("/admin/")({
  loader: async ({ context }) => {
    await context.queryClient.prefetchQuery(adminOverviewQueryOptions());
  },
  head: () =>
    createMetadata({
      title: "Admin Dashboard",
      description: "GenMeta administration overview.",
      path: "/admin",
      noIndex: true,
    }),
  pendingComponent: AdminDashboardSkeleton,
  component: AdminOverviewPage,
});

function AdminOverviewPage() {
  return (
    <Suspense fallback={<AdminDashboardSkeleton />}>
      <DashboardStats />
    </Suspense>
  );
}
