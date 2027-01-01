import { createFileRoute } from "@tanstack/react-router";
import VerifyGooglePage from "@/features/auth/verify-google-page";
import { createMetadata } from "@/lib/seo";

interface VerifyGoogleSearch {
  code?: string;
  redirectPath?: string;
  ref?: string;
}

export const Route = createFileRoute("/_auth/verify-google")({
  validateSearch: (search: Record<string, unknown>): VerifyGoogleSearch => ({
    code: typeof search.code === "string" ? search.code : undefined,
    redirectPath:
      typeof search.redirectPath === "string" ? search.redirectPath : undefined,
    ref: typeof search.ref === "string" ? search.ref : undefined,
  }),
  head: () =>
    createMetadata({
      title: "Google Sign In | GenMeta",
      description: "Completing your Google sign in to GenMeta.",
      path: "/verify-google",
      noIndex: true,
    }),
  component: VerifyGooglePage,
});
