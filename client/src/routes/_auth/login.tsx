import { createFileRoute } from "@tanstack/react-router";
import LoginForm from "@/components/auth/login-form";
import { AuthShell } from "@/components/auth/auth-shell";
import { createMetadata } from "@/lib/seo";

interface LoginSearch {
  redirectPath?: string;
  referral?: string;
  ref?: string;
  error?: string;
  message?: string;
}

export const Route = createFileRoute("/_auth/login")({
  validateSearch: (search: Record<string, unknown>): LoginSearch => ({
    redirectPath:
      typeof search.redirectPath === "string" ? search.redirectPath : undefined,
    referral: typeof search.referral === "string" ? search.referral : undefined,
    ref: typeof search.ref === "string" ? search.ref : undefined,
    error: typeof search.error === "string" ? search.error : undefined,
    message: typeof search.message === "string" ? search.message : undefined,
  }),
  head: () =>
    createMetadata({
      title: "Log In | GenMeta",
      description: "Sign in to your GenMeta account.",
      path: "/login",
    }),
  component: LoginPage,
});

function LoginPage() {
  return (
    <AuthShell mode="login">
      <LoginForm />
    </AuthShell>
  );
}
