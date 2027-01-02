import { createFileRoute } from "@tanstack/react-router";
import AdminUsersPage from "@/features/admin/users/users-page";
import { UsersManagementSkeleton } from "@/components/admin/users/users-skeleton";
import { createMetadata } from "@/lib/seo";
import {
  globalDeviceSettingsQueryOptions,
  userStatsQueryOptions,
} from "@/services/queries/admin-dashboard";

export const Route = createFileRoute("/admin/users/")({
  loader: async ({ context }) => {
    await Promise.allSettled([
      context.queryClient.prefetchQuery(userStatsQueryOptions()),
      context.queryClient.prefetchQuery(globalDeviceSettingsQueryOptions()),
    ]);
  },
  head: () =>
    createMetadata({
      title: "Users Management",
      description: "Manage GenMeta application users.",
      path: "/admin/users",
      noIndex: true,
    }),
  pendingComponent: UsersManagementSkeleton,
  component: AdminUsersPage,
});
