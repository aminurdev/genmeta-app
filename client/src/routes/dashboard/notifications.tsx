import { createFileRoute } from "@tanstack/react-router";
import { NotificationCenter } from "@/components/notifications/notification-center";
import { Skeleton } from "@/components/ui/skeleton";
import { createMetadata } from "@/lib/seo";

function NotificationPageFallback() {
  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-44 w-full" />
    </div>
  );
}

export const Route = createFileRoute("/dashboard/notifications")({
  head: () =>
    createMetadata({
      title: "Notifications",
      description: "View your GenMeta account notifications.",
      path: "/dashboard/notifications",
      noIndex: true,
    }),
  pendingComponent: NotificationPageFallback,
  component: DashboardNotificationsPage,
});

function DashboardNotificationsPage() {
  const { user } = Route.useRouteContext();
  return <NotificationCenter scope="user" userRole={user?.role ?? "user"} />;
}
