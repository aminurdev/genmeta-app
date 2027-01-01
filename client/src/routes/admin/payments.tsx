import { Suspense } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PaymentHistoryPage } from "@/features/admin/payments/payments";
import { PaymentsSkeleton } from "@/features/admin/payments/payments-skeleton";
import { createMetadata } from "@/lib/seo";

export const Route = createFileRoute("/admin/payments")({
  head: () =>
    createMetadata({
      title: "Payments Management",
      description: "Manage GenMeta payments and transactions.",
      path: "/admin/payments",
      noIndex: true,
    }),
  pendingComponent: PaymentsSkeleton,
  component: AdminPaymentsPage,
});

function AdminPaymentsPage() {
  return (
    <Suspense fallback={<PaymentsSkeleton />}>
      <PaymentHistoryPage />
    </Suspense>
  );
}
