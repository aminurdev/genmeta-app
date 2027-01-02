import { createFileRoute, redirect } from "@tanstack/react-router";
import SuperAdminDashboardPage from "@/features/admin/super-admin/super-admin-page";
import { SuperAdminDashboardSkeleton } from "@/components/admin/super-admin-skeleton";
import { createMetadata } from "@/lib/seo";
import {
  adminListQueryOptions,
  superAdminEmailSettingsQueryOptions,
  superAdminOverviewQueryOptions,
} from "@/services/queries/super-admin";

export const Route = createFileRoute("/admin/super-admin")({
  beforeLoad: ({ context }) => {
    if (context.user.role !== "superAdmin") {
      throw redirect({ to: "/admin" });
    }
  },
  loader: async ({ context }) => {
    await Promise.allSettled([
      context.queryClient.prefetchQuery(superAdminOverviewQueryOptions()),
      context.queryClient.prefetchQuery(adminListQueryOptions()),
      context.queryClient.prefetchQuery(superAdminEmailSettingsQueryOptions()),
    ]);
  },
  head: () =>
    createMetadata({
      title: "Super Admin",
      description: "Manage admins, system controls, and infrastructure.",
      path: "/admin/super-admin",
      noIndex: true,
    }),
  pendingComponent: SuperAdminDashboardSkeleton,
  component: SuperAdminDashboardPage,
});
