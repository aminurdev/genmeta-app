import { createFileRoute } from "@tanstack/react-router";
import { NotificationCenter } from "@/components/notifications/notification-center";
import { Skeleton } from "@/components/ui/skeleton";
import { createMetadata } from "@/lib/seo";

function NotificationPageFallback() {
  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-10 w-72" />
      <Skeleton className="h-44 w-full" />
    </div>
  );
}

export const Route = createFileRoute("/admin/notifications")({
  head: () =>
    createMetadata({
      title: "Admin Notifications",
      description: "View and broadcast system notifications.",
      path: "/admin/notifications",
      noIndex: true,
    }),
  pendingComponent: NotificationPageFallback,
  component: AdminNotificationsPage,
});

function AdminNotificationsPage() {
  const { user } = Route.useRouteContext();
  return <NotificationCenter scope="admin" userRole={user?.role ?? "admin"} />;
}
