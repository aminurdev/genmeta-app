import { createFileRoute } from "@tanstack/react-router";
import Overview from "@/components/dashboard/overview";
import { UserDashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { createMetadata } from "@/lib/seo";

export const Route = createFileRoute("/dashboard/")({
  head: () =>
    createMetadata({
      title: "Dashboard",
      description: "Manage your GenMeta credits, usage, and subscription.",
      path: "/dashboard",
      noIndex: true,
    }),
  pendingComponent: UserDashboardSkeleton,
  component: Overview,
});
