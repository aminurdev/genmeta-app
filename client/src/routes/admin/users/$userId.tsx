import { Suspense } from "react";
import { createFileRoute } from "@tanstack/react-router";
import AppUserDetailsPage from "@/features/admin/users/user-details";
import { UserProfileSkeleton } from "@/components/admin/users/users-skeleton";
import { createMetadata } from "@/lib/seo";
import { appUserDetailsQueryOptions } from "@/services/queries/admin-dashboard";

export const Route = createFileRoute("/admin/users/$userId")({
  loader: async ({ context, params }) => {
    await context.queryClient.prefetchQuery(
      appUserDetailsQueryOptions(decodeURIComponent(params.userId))
    );
  },
  head: () =>
    createMetadata({
      title: "User Details",
      description: "View and manage user profile and devices.",
      noIndex: true,
    }),
  pendingComponent: UserProfileSkeleton,
  component: UserDetailsRoute,
});

function UserDetailsRoute() {
  const { userId } = Route.useParams();
  return (
    <Suspense fallback={<UserProfileSkeleton />}>
      <AppUserDetailsPage userId={decodeURIComponent(userId)} />
    </Suspense>
  );
}
