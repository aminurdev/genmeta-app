import { createFileRoute } from "@tanstack/react-router";
import VerifyEmailPage from "@/features/auth/verify-email-page";
import { createMetadata } from "@/lib/seo";

interface VerifyEmailSearch {
  token?: string;
  email?: string;
}

export const Route = createFileRoute("/_auth/verify-email")({
  validateSearch: (search: Record<string, unknown>): VerifyEmailSearch => ({
    token: typeof search.token === "string" ? search.token : undefined,
    email: typeof search.email === "string" ? search.email : undefined,
  }),
  head: () =>
    createMetadata({
      title: "Verify Email | GenMeta",
      description: "Verify your GenMeta email address.",
      path: "/verify-email",
      noIndex: true,
    }),
  component: VerifyEmailRoute,
});

function VerifyEmailRoute() {
  const { token, email } = Route.useSearch();
  return <VerifyEmailPage token={token} email={email} />;
}
