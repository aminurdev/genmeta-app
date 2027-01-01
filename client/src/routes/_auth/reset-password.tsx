import { createFileRoute } from "@tanstack/react-router";
import EmailVerification from "@/components/auth/email-verification";
import { AuthShell } from "@/components/auth/auth-shell";
import { createMetadata } from "@/lib/seo";

interface ResetPasswordSearch {
  step?: string;
  email?: string;
}

export const Route = createFileRoute("/_auth/reset-password")({
  validateSearch: (search: Record<string, unknown>): ResetPasswordSearch => ({
    step: typeof search.step === "string" ? search.step : undefined,
    email: typeof search.email === "string" ? search.email : undefined,
  }),
  head: () =>
    createMetadata({
      title: "Reset Password | GenMeta",
      description: "Reset your GenMeta account password.",
      path: "/reset-password",
    }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  return (
    <AuthShell mode="reset">
      <EmailVerification />
    </AuthShell>
  );
}
