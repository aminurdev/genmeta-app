import { createFileRoute } from "@tanstack/react-router";
import Cart from "@/features/cart/cart";
import CartLoading from "@/features/cart/cart-skeleton";
import { createMetadata } from "@/lib/seo";
import { allPricingQueryOptions } from "@/services/queries/pricing";

interface CartSearch {
  planId?: string;
  planType?: string;
  currency?: string;
}

export const Route = createFileRoute("/_public/cart")({
  validateSearch: (search: Record<string, unknown>): CartSearch => ({
    planId: typeof search.planId === "string" ? search.planId : undefined,
    planType: typeof search.planType === "string" ? search.planType : undefined,
    currency: typeof search.currency === "string" ? search.currency : undefined,
  }),
  loader: async ({ context }) => {
    await context.queryClient.prefetchQuery(allPricingQueryOptions());
  },
  head: () =>
    createMetadata({
      title: "Checkout",
      description: "Complete your GenMeta plan purchase.",
      path: "/cart",
      noIndex: true,
    }),
  pendingComponent: CartLoading,
  component: CartRoute,
});

function CartRoute() {
  const { planId } = Route.useSearch();
  return <Cart planId={planId} />;
}
