import { createFileRoute } from "@tanstack/react-router";
import HomePage from "@/components/Home";
import { getLatestRelease } from "@/lib/release-info";
import { createMetadata } from "@/lib/seo";

export const Route = createFileRoute("/_public/")({
  loader: async () => {
    const releaseInfo = await getLatestRelease();
    return { releaseInfo };
  },
  staleTime: 60 * 60 * 1000,
  head: () =>
    createMetadata({
      title: "GenMeta — AI Metadata Generator for Adobe Stock & Microstock",
      description:
        "Generate titles, descriptions, keywords and categories for stock images, vectors and videos with GenMeta. Batch process your files and prepare metadata for leading microstock platforms.",
      path: "/",
      keywords: [
        "Free AI metadata generator",
        "AI metadata generator",
        "stock metadata generator",
        "microstock metadata generator",
        "AI keyword generator for stock photos",
        "stock photo keyword generator",
        "stock photo metadata generator",
        "Adobe Stock metadata generator",
        "Shutterstock keyword generator",
        "Freepik metadata generator",
      ],
    }),
  component: HomeRoute,
});

function HomeRoute() {
  const { releaseInfo } = Route.useLoaderData();
  return <HomePage releaseInfo={releaseInfo} />;
}
