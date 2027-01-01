import { createFileRoute, redirect } from "@tanstack/react-router";
import { AiApiDashboard } from "@/features/admin/ai-api/ai-api-dashboard";
import { AiApiSkeleton } from "@/features/admin/ai-api/ai-api-skeleton";
import { createMetadata } from "@/lib/seo";

export const Route = createFileRoute("/admin/ai-api")({
  beforeLoad: ({ context }) => {
    if (context.user.role !== "superAdmin") {
      throw redirect({ to: "/admin" });
    }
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
