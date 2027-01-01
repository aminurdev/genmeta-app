import { Suspense } from "react";
import { createFileRoute } from "@tanstack/react-router";
import AppUserDetailsPage from "@/features/admin/users/user-details";
import { UserProfileSkeleton } from "@/components/admin/users/users-skeleton";
import { createMetadata } from "@/lib/seo";

export const Route = createFileRoute("/admin/users/$userId")({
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
