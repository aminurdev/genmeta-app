import { createFileRoute } from "@tanstack/react-router";
import AdminUsersPage from "@/features/admin/users/users-page";
import { UsersManagementSkeleton } from "@/components/admin/users/users-skeleton";
import { createMetadata } from "@/lib/seo";

export const Route = createFileRoute("/admin/users/")({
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
