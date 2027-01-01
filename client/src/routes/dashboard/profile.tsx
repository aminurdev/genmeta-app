import { createFileRoute } from "@tanstack/react-router";
import Profile from "@/components/dashboard/profile";
import { ProfileSkeleton } from "@/components/dashboard/profile-skeleton";
import { createMetadata } from "@/lib/seo";

export const Route = createFileRoute("/dashboard/profile")({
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
