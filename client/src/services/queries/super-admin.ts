import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { QUERY_KEYS } from "@/services/constants";
import {
  createAiApiKey,
  deleteAiApiKey,
  getAdminList,
  getAiApiKeys,
  getSuperAdminEmailSettings,
  getSuperAdminOverview,
  toggleUserStatus,
  updateAiApiKey,
  updateSuperAdminEmailSettings,
  updateUserRole,
  type ToggleStatusPayload,
  type UpdateRolePayload,
} from "@/services/super-admin";
import type {
  CreateAiApiKeyPayload,
  UpdateAiApiKeyPayload,
  UpdateSuperAdminEmailSettingsPayload,
} from "@/types/admin";

export const superAdminOverviewQueryOptions = () =>
  queryOptions({
    queryKey: QUERY_KEYS.superAdminOverview,
    queryFn: () => getSuperAdminOverview(),
    staleTime: 30 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchInterval: 30 * 1000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: 1,
  });

export const adminListQueryOptions = () =>
  queryOptions({
    queryKey: QUERY_KEYS.superAdminStaff,
    queryFn: () => getAdminList(),
    staleTime: 30 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: 1,
  });

export const aiApiKeysQueryOptions = () =>
  queryOptions({
    queryKey: QUERY_KEYS.superAdminAiKeys,
    queryFn: () => getAiApiKeys(),
    staleTime: 30 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: 1,
  });

export const superAdminEmailSettingsQueryOptions = () =>
  queryOptions({
    queryKey: QUERY_KEYS.superAdminEmailSettings,
    queryFn: () => getSuperAdminEmailSettings(),
    staleTime: 30 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: 1,
  });

export function useSuperAdminOverviewQuery() {
  return useQuery(superAdminOverviewQueryOptions());
}

export function useAdminListQuery() {
  return useQuery(adminListQueryOptions());
}

export function useAiApiKeysQuery() {
  return useQuery(aiApiKeysQueryOptions());
}

export function useSuperAdminEmailSettingsQuery(enabled = true) {
  return useQuery({
    ...superAdminEmailSettingsQueryOptions(),
    enabled,
  });
}

export function useUpdateSuperAdminEmailSettingsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateSuperAdminEmailSettingsPayload) =>
      updateSuperAdminEmailSettings(payload),
    onSuccess: (res) => {
      if (res.success) {
        queryClient.setQueryData(QUERY_KEYS.superAdminEmailSettings, res);
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.superAdminOverview,
        });
        toast.success(res.message || "Email notification settings updated");
      } else {
        toast.error(res.message || "Failed to update email settings");
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to update email settings");
    },
  });
}

export function useRefreshSuperAdminMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const [overviewRes, staffRes] = await Promise.all([
        getSuperAdminOverview({ refresh: true }),
        getAdminList({ refresh: true }),
      ]);
      return { overviewRes, staffRes };
    },
    onSuccess: ({ overviewRes, staffRes }) => {
      if (overviewRes.success) {
        queryClient.setQueryData(QUERY_KEYS.superAdminOverview, overviewRes);
      }
      if (staffRes.success) {
        queryClient.setQueryData(QUERY_KEYS.superAdminStaff, staffRes);
      }
    },
  });
}

export function useCreateAiApiKeyMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateAiApiKeyPayload) => createAiApiKey(payload),
    onSuccess: (data) => {
      if (data.success) {
        toast.success(data.message || "AI API key created successfully");
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.superAdminAiKeys });
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.superAdminOverview,
        });
      } else {
        toast.error(data.message || "Failed to create AI API key");
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || "An unexpected error occurred");
    },
  });
}

export function useUpdateAiApiKeyMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateAiApiKeyPayload) => updateAiApiKey(payload),
    onSuccess: (data) => {
      if (data.success) {
        toast.success(data.message || "AI API key updated successfully");
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.superAdminAiKeys });
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.superAdminOverview,
        });
      } else {
        toast.error(data.message || "Failed to update AI API key");
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || "An unexpected error occurred");
    },
  });
}

export function useDeleteAiApiKeyMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deleteAiApiKey(id),
    onSuccess: (data) => {
      if (data.success) {
        toast.success(data.message || "AI API key deleted successfully");
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.superAdminAiKeys });
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.superAdminOverview,
        });
      } else {
        toast.error(data.message || "Failed to delete AI API key");
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || "An unexpected error occurred");
    },
  });
}

export function useUpdateUserRoleMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateRolePayload) => updateUserRole(payload),
    onSuccess: (data) => {
      if (data.success) {
        toast.success(data.message || "User role updated successfully");
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.superAdminStaff });
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.superAdminOverview,
        });
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.usersStats });
      } else {
        toast.error(data.message || "Failed to update user role");
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || "An unexpected error occurred");
    },
  });
}

export function useToggleUserStatusMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: ToggleStatusPayload) => toggleUserStatus(payload),
    onSuccess: (data) => {
      if (data.success) {
        toast.success(data.message || "Account status updated");
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.superAdminStaff });
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.superAdminOverview,
        });
      } else {
        toast.error(data.message || "Failed to update account status");
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || "An unexpected error occurred");
    },
  });
}
