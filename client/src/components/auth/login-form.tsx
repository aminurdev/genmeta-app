"use client";

import { useMemo, useState, useTransition } from "react";
import type * as z from "zod";
import { Input } from "@/components/ui/input";
import { Link, useLocation, useRouter } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useForm } from "react-hook-form";
import { loginSchema } from "@/schemas";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Eye, EyeOff, Loader2, Mail, Lock, ArrowRight } from "lucide-react";
import { FormError } from "./form-error";
import { FormSuccess } from "./form-success";
import Social from "./social";
import { loginUser, resendVerificationEmail } from "@/services/auth-services";
import { useAuth } from "@/components/providers/auth-provider";
import { sanitizeRedirectPath } from "@/lib/auth-constants";

const LoginForm = () => {
  const searchStr = useLocation({ select: (l) => l.searchStr });
  const searchParams = useMemo(() => new URLSearchParams(searchStr), [searchStr]);
  const redirect = searchParams.get("redirectPath");
  const safeRedirect = sanitizeRedirectPath(redirect, "/dashboard");
  const errorMessage = searchParams.get("error");
  const message = searchParams.get("message") ?? "";

  const [error, setError] = useState<string | undefined>(
    errorMessage ?? undefined
  );
  const [success, setSuccess] = useState<string | undefined>(message ?? "");
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);
  const [isShow, setIsShow] = useState<boolean>(false);
  const [isPending, setTransition] = useTransition();
  const router = useRouter();
  const { setUser, refreshUser } = useAuth();

  const form = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const onSubmit = async (values: z.infer<typeof loginSchema>) => {
    setError("");
    setSuccess("");
    setUnverifiedEmail(null);

    setTransition(async () => {
      try {
        const res = await loginUser(values);
        if (res?.success) {
          setSuccess(res.message || "Signed in successfully");
          if (res.data?.user) {
            setUser(res.data.user);
          } else {
            await refreshUser();
          }
          await router.navigate({ href: safeRedirect, replace: true });
          await router.invalidate();
        } else {
          setError(res?.message || "Invalid email or password");
          if (res?.code === "EMAIL_NOT_VERIFIED") {
            const emailFromRes =
              typeof res.data?.email === "string"
                ? res.data.email
                : values.email;
            setUnverifiedEmail(emailFromRes);
          }
        }
      } catch (err: unknown) {
        console.error(err);
        setError("Failed to sign in. Please try again.");
      }
    });
  };

  const handleResendAndVerify = async () => {
    if (!unverifiedEmail) return;
    setIsResending(true);
    try {
      await resendVerificationEmail(unverifiedEmail);
    } finally {
      setIsResending(false);
      await router.navigate({
        to: "/verify-email",
        search: { email: unverifiedEmail },
      });
    }
  };

  return (
    <div className="w-full rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-xs">
      {/* Heading */}
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-[-0.03em] text-foreground">
          Welcome back
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Sign in to your GenMeta account to continue
        </p>
      </div>

      {/* Social login */}
      <Social />

      {/* Divider */}
      <div className="relative my-6 flex items-center justify-center">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t border-border" />
        </div>
        <span className="relative bg-card px-3 text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
          or continue with email
        </span>
      </div>

      {/* Form */}
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <FormField
            name="email"
            control={form.control}
            render={({ field }) => (
              <FormItem className="space-y-1.5">
                <FormLabel className="text-xs font-medium text-foreground">
                  Email address
                </FormLabel>
                <FormControl>
                  <div className="relative">
                    <Input
                      {...field}
                      disabled={isPending}
                      type="email"
                      autoComplete="email"
                      placeholder="name@example.com"
                      className="pl-10 h-11 rounded-lg border-border bg-background focus-visible:ring-1 focus-visible:ring-foreground/20 text-sm"
                    />
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  </div>
                </FormControl>
                <FormMessage className="text-xs" />
              </FormItem>
            )}
          />

          <FormField
            name="password"
            control={form.control}
            render={({ field }) => (
              <FormItem className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <FormLabel className="text-xs font-medium text-foreground">
                    Password
                  </FormLabel>
                  <Link
                    to="/reset-password"
                    className="text-xs text-muted-foreground hover:text-foreground underline-offset-4 hover:underline transition-colors"
                  >
                    Forgot password?
                  </Link>
                </div>
                <FormControl>
                  <div className="relative">
                    <Input
                      {...field}
                      disabled={isPending}
                      type={isShow ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      className="pl-10 pr-10 h-11 rounded-lg border-border bg-background focus-visible:ring-1 focus-visible:ring-foreground/20 text-sm"
                    />
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8 p-0 text-muted-foreground hover:text-foreground hover:bg-transparent"
                      onClick={() => setIsShow((prev) => !prev)}
                    >
                      {isShow ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                      <span className="sr-only">
                        {isShow ? "Hide password" : "Show password"}
                      </span>
                    </Button>
                  </div>
                </FormControl>
                <FormMessage className="text-xs" />
              </FormItem>
            )}
          />

          <FormError message={error} />

          {unverifiedEmail && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-700 dark:text-amber-300 flex items-center justify-between gap-2">
              <span>Need a new verification code?</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-xs shrink-0"
                onClick={handleResendAndVerify}
                disabled={isResending}
              >
                {isResending ? "Sending..." : "Verify Email"}
              </Button>
            </div>
          )}

          <FormSuccess message={success} />

          <Button
            disabled={isPending}
            type="submit"
            className="group w-full h-11 rounded-full font-medium mt-2 gap-2"
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Signing in...</span>
              </>
            ) : (
              <>
                <span>Sign in</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </>
            )}
          </Button>
        </form>
      </Form>

      {/* Switch link */}
      <p className="mt-6 text-center text-xs text-muted-foreground">
        Don&apos;t have an account?{" "}
        <Link
          to="/signup"
          search={redirect ? { redirectPath: safeRedirect } : {}}
          className="font-medium text-foreground underline underline-offset-4 hover:opacity-80 transition-opacity"
        >
          Sign up
        </Link>
      </p>

      {/* Legal disclaimer */}
      <p className="mt-4 text-center text-[11px] leading-relaxed text-muted-foreground/80">
        By continuing, you agree to our{" "}
        <Link
          to="/terms"
          className="underline underline-offset-2 hover:text-foreground transition-colors"
        >
          Terms
        </Link>{" "}
        and{" "}
        <Link
          to="/privacy-policy"
          className="underline underline-offset-2 hover:text-foreground transition-colors"
        >
          Privacy Policy
        </Link>
        .
      </p>
    </div>
  );
};

export default LoginForm;
