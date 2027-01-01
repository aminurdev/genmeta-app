import { createFileRoute, redirect } from "@tanstack/react-router";
import { SchedulerDashboard } from "@/features/admin/scheduler/scheduler-dashboard";
import { SchedulerSkeleton } from "@/features/admin/scheduler/scheduler-skeleton";
import { createMetadata } from "@/lib/seo";

export const Route = createFileRoute("/admin/scheduler")({
  beforeLoad: ({ context }) => {
    if (context.user.role !== "superAdmin") {
      throw redirect({ to: "/admin" });
    }
  },
  head: () =>
    createMetadata({
      title: "Scheduler",
      description: "Manage automated background maintenance jobs.",
      path: "/admin/scheduler",
      noIndex: true,
    }),
  pendingComponent: SchedulerSkeleton,
  component: SchedulerDashboard,
});
