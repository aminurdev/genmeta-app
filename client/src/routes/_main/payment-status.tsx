import { createFileRoute } from "@tanstack/react-router";
import { PaymentStatusClient } from "@/features/payment-status/payment-status-client";
import PaymentStatusLoading from "@/features/payment-status/payment-status-skeleton";
import { createMetadata } from "@/lib/seo";

function optString(val: unknown): string | undefined {
  return typeof val === "string" ? val : undefined;
}

interface PaymentStatusSearch {
  invoice?: string;
  message?: string;
  amount?: string;
  plan?: string;
  status?: string;
  planType?: string;
  duration?: string;
  credit?: string;
  trxID?: string;
}

export const Route = createFileRoute("/_main/payment-status")({
  validateSearch: (search: Record<string, unknown>): PaymentStatusSearch => ({
    invoice: optString(search.invoice),
    message: optString(search.message),
    amount: optString(search.amount),
    plan: optString(search.plan),
    status: optString(search.status),
    planType: optString(search.planType),
    duration: optString(search.duration),
    credit: optString(search.credit),
    trxID: optString(search.trxID),
  }),
  head: () =>
    createMetadata({
      title: "Payment Status",
      description:
        "View your GenMeta payment verification status, plan activation details, and digital receipt.",
      path: "/payment-status",
      noIndex: true,
    }),
  pendingComponent: PaymentStatusLoading,
  component: PaymentStatusRoute,
});

function PaymentStatusRoute() {
  const search = Route.useSearch();
  const { user } = Route.useRouteContext();

  return (
    <PaymentStatusClient
      invoice={search.invoice}
      initialStatus={search.status}
      initialMessage={search.message}
      legacyAmount={search.amount}
      legacyPlan={search.plan}
      legacyPlanType={search.planType}
      legacyDuration={search.duration}
      legacyCredit={search.credit}
      legacyTrxID={search.trxID}
      customerName={user?.name ?? null}
      customerEmail={user?.email ?? null}
    />
  );
}
