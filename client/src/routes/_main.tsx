import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { Footer } from "@/components/Home";
import { Navigation } from "@/components/navigation";
import { getSessionUserFn } from "@/server/auth";

export const Route = createFileRoute("/_main")({
  beforeLoad: async ({ location }) => {
    const user = await getSessionUserFn();
    if (!user) {
      throw redirect({
        to: "/login",
        search: { redirectPath: location.href },
      });
    }
    return { user };
  },
  headers: () => ({
    "Cache-Control": "private, no-store",
  }),
  component: MainLayout,
});

function MainLayout() {
  const { user } = Route.useRouteContext();
  return (
    <>
      <div className="print:hidden">
        <Navigation propUser={user} />
      </div>
      <main className="flex-1">
        <Outlet />
      </main>
      <div className="print:hidden">
        <Footer />
      </div>
    </>
  );
}
