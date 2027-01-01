import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { getSessionUserFn } from "@/server/auth";

const GUEST_ONLY_PATHS = new Set(["/login", "/signup", "/reset-password"]);

export const Route = createFileRoute("/_auth")({
  beforeLoad: async ({ location }) => {
    if (GUEST_ONLY_PATHS.has(location.pathname)) {
      const user = await getSessionUserFn();
      if (user) {
        throw redirect({ to: "/dashboard" });
      }
    }
  },
  component: AuthLayout,
});

function AuthLayout() {
  return (
    <div>
      <Outlet />
    </div>
  );
}
