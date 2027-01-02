import { queryOptions, useQuery } from "@tanstack/react-query";
import { getAllPricing } from "../pricing";
import { QUERY_KEYS } from "../constants";

export const allPricingQueryOptions = () =>
  queryOptions({
    queryKey: QUERY_KEYS.allPricing,
    queryFn: () => getAllPricing(),
    staleTime: 60 * 1000, // 1 minute fresh cache
    gcTime: 15 * 60 * 1000, // 15 minutes in memory
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });

export function useAllPricing() {
  return useQuery(allPricingQueryOptions());
}
