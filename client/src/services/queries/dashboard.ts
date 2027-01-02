import { QUERY_KEYS } from "@/services/constants";
import {
  getActiveSessions,
  logoutAllSessions,
  revokeSession,
} from "@/services/auth-services";
import {
  getOverview,
  getProfile,
  getReferralDetails,
  removeDesktopDevice,
  requestWithdraw,
} from "@/services/dashboard";
import { RequestWithdrawPayload } from "@/types/dashboard";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

export const overviewQueryOptions = () =>
  queryOptions({
    queryKey: QUERY_KEYS.overview,
    queryFn: getOverview,
    staleTime: 30 * 1000, // 30s fresh cache, auto-revalidates on tab return
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: 1,
  });

export const profileQueryOptions = () =>
  queryOptions({
    queryKey: QUERY_KEYS.profile,
    queryFn: getProfile,
    staleTime: 30 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: 1,
  });

export const activeSessionsQueryOptions = () =>
  queryOptions({
    queryKey: QUERY_KEYS.activeSessions,
    queryFn: getActiveSessions,
    staleTime: 30 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: 1,
  });

export const referralDetailsQueryOptions = () =>
  queryOptions({
    queryKey: QUERY_KEYS.referralDetails,
    queryFn: getReferralDetails,
    staleTime: 30 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: 1,
  });

export function useOverviewQuery() {
  return useQuery(overviewQueryOptions());
}

export function useProfileQuery() {
  return useQuery(profileQueryOptions());
}

export function useActiveSessionsQuery() {
  return useQuery(activeSessionsQueryOptions());
}

export function useReferralDetailsQuery() {
  return useQuery(referralDetailsQueryOptions());
}

export function useInvalidateDashboard() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.overview });
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.profile });
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.activeSessions });
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.referralDetails });
  };
}

export function useRemoveDesktopDeviceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (deviceId: string) => removeDesktopDevice(deviceId),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.overview });
    },
  });
}

export function useRevokeSessionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => revokeSession(sessionId),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.activeSessions });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.profile });
    },
  });
}

export function useLogoutAllSessionsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => logoutAllSessions(),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.activeSessions });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.profile });
    },
  });
}

export function useRequestWithdrawMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: RequestWithdrawPayload) => requestWithdraw(payload),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.referralDetails });
    },
  });
}
