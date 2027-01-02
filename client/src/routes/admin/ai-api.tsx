import { createFileRoute, redirect } from "@tanstack/react-router";
import { AiApiDashboard } from "@/features/admin/ai-api/ai-api-dashboard";
import { AiApiSkeleton } from "@/features/admin/ai-api/ai-api-skeleton";
import { createMetadata } from "@/lib/seo";
import { aiApiKeysQueryOptions } from "@/services/queries/super-admin";

export const Route = createFileRoute("/admin/ai-api")({
  beforeLoad: ({ context }) => {
    if (context.user.role !== "superAdmin") {
      throw redirect({ to: "/admin" });
    }
  },
  loader: async ({ context }) => {
    await context.queryClient.prefetchQuery(aiApiKeysQueryOptions());
  },
  head: () =>
    createMetadata({
      title: "AI API Keys",
      description: "Manage AI API keys and usage.",
      path: "/admin/ai-api",
      noIndex: true,
    }),
  pendingComponent: AiApiSkeleton,
  component: AiApiDashboard,
});
