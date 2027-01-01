import { Suspense } from "react";
import { createFileRoute } from "@tanstack/react-router";
import DashboardStats from "@/components/admin/app/AdminDashboardStats";
import { AdminDashboardSkeleton } from "@/components/admin/admin-dashboard-skeleton";
import { createMetadata } from "@/lib/seo";

export const Route = createFileRoute("/admin/")({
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
