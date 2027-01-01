import { createFileRoute, redirect } from "@tanstack/react-router";
import { BackupDashboard } from "@/features/admin/backup/backup-dashboard";
import { BackupSkeleton } from "@/features/admin/backup/backup-skeleton";
import { createMetadata } from "@/lib/seo";

export const Route = createFileRoute("/admin/backup")({
  beforeLoad: ({ context }) => {
    if (context.user.role !== "superAdmin") {
      throw redirect({ to: "/admin" });
    }
  },
  head: () =>
    createMetadata({
      title: "Database Backup",
      description: "Manage database backups and restore logs.",
      path: "/admin/backup",
      noIndex: true,
    }),
  pendingComponent: BackupSkeleton,
  component: BackupDashboard,
});
