import { createFileRoute } from "@tanstack/react-router";
import { AdminErrorsDashboard } from "@/features/admin/errors/errors-dashboard";
import { ErrorsSkeleton } from "@/features/admin/errors/errors-skeleton";
import { createMetadata } from "@/lib/seo";

export const Route = createFileRoute("/admin/errors")({
  head: () =>
    createMetadata({
      title: "Process Errors",
      description: "Monitor and resolve application processing errors.",
      path: "/admin/errors",
      noIndex: true,
    }),
  pendingComponent: ErrorsSkeleton,
  component: AdminErrorsDashboard,
});
