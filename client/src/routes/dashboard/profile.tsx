import { createFileRoute } from "@tanstack/react-router";
import Profile from "@/components/dashboard/profile";
import { ProfileSkeleton } from "@/components/dashboard/profile-skeleton";
import { createMetadata } from "@/lib/seo";
import {
  activeSessionsQueryOptions,
  profileQueryOptions,
} from "@/services/queries/dashboard";

export const Route = createFileRoute("/dashboard/profile")({
  loader: async ({ context }) => {
    await Promise.allSettled([
      context.queryClient.prefetchQuery(profileQueryOptions()),
      context.queryClient.prefetchQuery(activeSessionsQueryOptions()),
    ]);
  },
  head: () =>
    createMetadata({
      title: "Profile",
      description: "Manage your GenMeta profile, password, and active sessions.",
      path: "/dashboard/profile",
      noIndex: true,
    }),
  pendingComponent: ProfileSkeleton,
  component: Profile,
});
