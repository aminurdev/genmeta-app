import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { AppSidebar } from "@/components/app-sidebar";
import { DynamicBreadcrumb } from "@/components/dynamic-breadcrumb";
import { Separator } from "@/components/ui/separator";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { getSessionUserFn } from "@/server/auth";

export const Route = createFileRoute("/admin")({
  beforeLoad: async ({ location }) => {
    const user = await getSessionUserFn();
    if (!user) {
      throw redirect({
        to: "/login",
        search: { redirectPath: location.href },
      });
    }
    const isAdmin = user.role === "admin" || user.role === "superAdmin";
    if (!isAdmin) {
      throw redirect({ to: "/dashboard" });
    }
    return { user };
  },
  headers: () => ({
    "Cache-Control": "private, no-store",
  }),
  component: AdminLayout,
});

function AdminLayout() {
  const { user } = Route.useRouteContext();
  return (
    <SidebarProvider>
      <AppSidebar user={user} type="admin" />
      <SidebarInset className="min-w-0">
        <header className="flex h-16 shrink-0 items-center justify-between gap-2 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12 border-b px-4">
          <div className="flex items-center gap-2">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="mr-2 h-4" />
            <DynamicBreadcrumb />
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell scope="admin" />
          </div>
        </header>
        <div className="min-w-0 flex-1 p-4 sm:p-5 lg:p-6">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
