import { createFileRoute } from "@tanstack/react-router";
import SignUpForm from "@/components/auth/signup-form";
import { AuthShell } from "@/components/auth/auth-shell";
import { createMetadata } from "@/lib/seo";

interface SignupSearch {
  redirectPath?: string;
  referral?: string;
  ref?: string;
  plan?: string;
  step?: string;
  email?: string;
}

export const Route = createFileRoute("/_auth/signup")({
  validateSearch: (search: Record<string, unknown>): SignupSearch => ({
    redirectPath:
      typeof search.redirectPath === "string" ? search.redirectPath : undefined,
    referral: typeof search.referral === "string" ? search.referral : undefined,
    ref: typeof search.ref === "string" ? search.ref : undefined,
    plan: typeof search.plan === "string" ? search.plan : undefined,
    step: typeof search.step === "string" ? search.step : undefined,
    email: typeof search.email === "string" ? search.email : undefined,
  }),
  head: () =>
    createMetadata({
      title: "Sign Up | GenMeta",
      description: "Create your free GenMeta account.",
      path: "/signup",
    }),
  component: SignUpPage,
});

function SignUpPage() {
  return (
    <AuthShell mode="signup">
      <SignUpForm />
    </AuthShell>
  );
}
