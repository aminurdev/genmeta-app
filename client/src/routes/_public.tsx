import { Outlet, createFileRoute } from "@tanstack/react-router";
import { Navigation } from "@/components/navigation";
import { Footer } from "@/components/Home";
import { getSessionUserFn } from "@/server/auth";

export const Route = createFileRoute("/_public")({
  staleTime: 30_000,
  loader: async () => {
    const user = await getSessionUserFn();
    return { user };
  },
  component: PublicLayout,
});

function PublicLayout() {
  const { user } = Route.useLoaderData();
  return (
    <div>
      <Navigation propUser={user} />
      <main className="flex-1">
        <Outlet />
        <Footer />
      </main>
    </div>
  );
}
