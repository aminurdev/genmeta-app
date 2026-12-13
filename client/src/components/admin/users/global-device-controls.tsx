"use client";

import React, { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import {
  AlertTriangle,
  Check,
  Laptop,
  Loader2,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";

import {
  useGlobalDeviceSettingsQuery,
  useResetAllUsersDevicesMutation,
  useUpdateAllUsersDeviceLimitMutation,
} from "@/services/queries/admin-dashboard";
import type { GlobalDeviceLimit } from "@/types/admin";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface GlobalDeviceControlsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function formatRelativeTime(value?: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return formatDistanceToNow(parsed, { addSuffix: true });
}

function GlobalDeviceControlsContent({ onClose }: { onClose: () => void }) {
  const {
    data: settingsRes,
    isPending: isLoading,
    error,
    refetch,
  } = useGlobalDeviceSettingsQuery();
  const resetAllMutation = useResetAllUsersDevicesMutation();
  const updateLimitMutation = useUpdateAllUsersDeviceLimitMutation();

  const [pendingLimit, setPendingLimit] = useState<GlobalDeviceLimit | null>(
    null
  );
  const [trimExcessDevices, setTrimExcessDevices] = useState(true);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [clearCooldown, setClearCooldown] = useState(true);

  const settings = settingsRes?.success ? settingsRes.data : null;
  const currentDefaultLimit: GlobalDeviceLimit =
    settings?.defaultMaxDevices === 1 ? 1 : 2;
  const stats = settings?.stats;

  const totalAppUsers = stats?.totalAppUsers ?? 0;
  const usersWithDevices = stats?.usersWithDevices ?? 0;
  const totalBoundDevices = stats?.totalBoundDevices ?? 0;
  const usersWithLimitOne = stats?.usersWithLimitOne ?? 0;
  const usersWithLimitTwo = stats?.usersWithLimitTwo ?? 0;
  const usersWithOtherLimit = stats?.usersWithOtherLimit ?? 0;
  const usersExceedingOneDevice = stats?.usersExceedingOneDevice ?? 0;

  const lastResetRelative = formatRelativeTime(
    settings?.lastGlobalDeviceResetAt
  );
  const lastLimitUpdateRelative = formatRelativeTime(
    settings?.lastDeviceLimitUpdatedAt
  );

  const isBusy = resetAllMutation.isPending || updateLimitMutation.isPending;

  const handleOpenLimitDialog = (limit: GlobalDeviceLimit) => {
    setTrimExcessDevices(true);
    setPendingLimit(limit);
  };

  const handleConfirmLimitChange = async () => {
    if (!pendingLimit) return;
    try {
      const res = await updateLimitMutation.mutateAsync({
        maxDevices: pendingLimit,
        trimExcessDevices,
      });
      if (res.success) {
        toast.success(
          res.message ||
            `All users' device limit set to ${pendingLimit} device${pendingLimit === 1 ? "" : "s"}`
        );
        setPendingLimit(null);
      } else {
        toast.error(res.message || "Failed to update device limit");
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update device limit"
      );
    }
  };

  const handleConfirmResetAll = async () => {
    try {
      const res = await resetAllMutation.mutateAsync({ clearCooldown });
      if (res.success) {
        toast.success(
          res.message || "All users' login devices reset successfully"
        );
        setResetDialogOpen(false);
      } else {
        toast.error(res.message || "Failed to reset all users' login devices");
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Failed to reset all users' login devices"
      );
    }
  };

  if (isLoading && !settings) {
    return (
      <div className="space-y-4 py-2">
        <Skeleton className="h-28 w-full rounded-lg" />
        <Skeleton className="h-28 w-full rounded-lg" />
      </div>
    );
  }

  if (error || (settingsRes && !settingsRes.success)) {
    return (
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-dashed border-destructive/40 p-4">
        <div className="flex items-center gap-2.5 text-sm">
          <AlertTriangle className="h-4 w-4 text-destructive shrink-0" />
          <span className="text-muted-foreground">
            {(settingsRes && !settingsRes.success
              ? settingsRes.message
              : null) ||
              (error instanceof Error ? error.message : null) ||
              "Unable to load global device settings."}
          </span>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          className="gap-1.5 self-start sm:self-auto"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Retry
        </Button>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-4 py-1">
        {/* Current Default Summary */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3.5 py-2.5 text-xs">
          <span className="text-muted-foreground">
            Active Default for New Accounts
          </span>
          <Badge variant="outline" className="font-mono text-xs gap-1.5">
            <Laptop className="h-3.5 w-3.5 text-primary" />
            {currentDefaultLimit} Device{currentDefaultLimit === 1 ? "" : "s"}
          </Badge>
        </div>

        {/* Section 1: Global Device Limit (1 or 2) */}
        <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium">All Users Device Limit</p>
                <Badge variant="secondary" className="text-[11px] font-mono">
                  {usersWithLimitOne.toLocaleString()} on 1 ·{" "}
                  {usersWithLimitTwo.toLocaleString()} on 2
                  {usersWithOtherLimit > 0
                    ? ` · ${usersWithOtherLimit.toLocaleString()} custom`
                    : ""}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Applies to all {totalAppUsers.toLocaleString()} app users and
                sets the default for new accounts.
              </p>
              {lastLimitUpdateRelative && (
                <p className="text-[11px] text-muted-foreground">
                  Last updated {lastLimitUpdateRelative}
                </p>
              )}
            </div>

            <div className="flex items-center gap-1.5 rounded-lg border bg-background p-1 shrink-0 self-start">
              {([1, 2] as const).map((limitOption) => {
                const isCurrentDefault = currentDefaultLimit === limitOption;
                const allMatchOption =
                  limitOption === 1
                    ? usersWithLimitTwo === 0 && usersWithOtherLimit === 0
                    : usersWithLimitOne === 0 && usersWithOtherLimit === 0;
                const isUniformActive = isCurrentDefault && allMatchOption;

                return (
                  <Button
                    key={limitOption}
                    type="button"
                    size="sm"
                    variant={isCurrentDefault ? "default" : "ghost"}
                    disabled={isBusy}
                    onClick={() => handleOpenLimitDialog(limitOption)}
                    className={cn(
                      "h-8 px-3 text-xs gap-1.5",
                      !isCurrentDefault &&
                        "text-muted-foreground hover:text-foreground"
                    )}
                    title={
                      isUniformActive
                        ? `All users already have a ${limitOption}-device limit`
                        : `Set all users to ${limitOption} device${limitOption === 1 ? "" : "s"}`
                    }
                  >
                    {isUniformActive && <Check className="h-3.5 w-3.5" />}
                    {limitOption} Device{limitOption === 1 ? "" : "s"}
                  </Button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Section 2: Reset All Users Login Devices */}
        <div className="space-y-3 rounded-lg border border-destructive/25 bg-destructive/5 p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium">
                  Reset All Users&apos; Login Devices
                </p>
                <Badge
                  variant="outline"
                  className="text-[11px] font-mono border-destructive/30 text-destructive bg-background/80"
                >
                  {totalBoundDevices.toLocaleString()} bound across{" "}
                  {usersWithDevices.toLocaleString()} user
                  {usersWithDevices === 1 ? "" : "s"}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Unlinks every bound desktop computer and forces all users to
                sign in again.
              </p>
              {lastResetRelative && (
                <p className="text-[11px] text-muted-foreground">
                  Last global reset {lastResetRelative}
                </p>
              )}
            </div>

            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isBusy}
              onClick={() => {
                setClearCooldown(true);
                setResetDialogOpen(true);
              }}
              className="gap-1.5 shrink-0 self-start sm:self-center"
            >
              {resetAllMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" />
              )}
              Reset All Devices
            </Button>
          </div>
        </div>
      </div>

      <DialogFooter className="pt-2">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={isBusy}
        >
          Close
        </Button>
      </DialogFooter>

      {/* Confirmation Dialog: Set All Users Device Limit */}
      <AlertDialog
        open={pendingLimit !== null}
        onOpenChange={(open) => {
          if (!open && !updateLimitMutation.isPending) {
            setPendingLimit(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Laptop className="h-5 w-5 text-primary" />
              Set Device Limit to {pendingLimit} Device
              {pendingLimit === 1 ? "" : "s"} for All Users?
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-sm text-muted-foreground">
                <p>
                  This will update the maximum desktop login device limit to{" "}
                  <span className="font-semibold text-foreground">
                    {pendingLimit} device{pendingLimit === 1 ? "" : "s"}
                  </span>{" "}
                  for all{" "}
                  <span className="font-semibold text-foreground">
                    {totalAppUsers.toLocaleString()}
                  </span>{" "}
                  app users and save it as the global default for all new users.
                </p>

                {pendingLimit === 1 && usersExceedingOneDevice > 0 && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 space-y-2.5 text-left">
                    <div className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>
                        <span className="font-semibold">
                          {usersExceedingOneDevice.toLocaleString()} user
                          {usersExceedingOneDevice === 1 ? "" : "s"}
                        </span>{" "}
                        currently have more than 1 bound desktop device.
                      </span>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                      <Checkbox
                        checked={trimExcessDevices}
                        onCheckedChange={(checked) =>
                          setTrimExcessDevices(Boolean(checked))
                        }
                      />
                      <span>
                        Trim excess devices (keeps each user&apos;s most
                        recently active device)
                      </span>
                    </label>
                  </div>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={updateLimitMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmLimitChange();
              }}
              disabled={updateLimitMutation.isPending}
              className="gap-1.5"
            >
              {updateLimitMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Updating...
                </>
              ) : (
                `Apply ${pendingLimit} Device${pendingLimit === 1 ? "" : "s"} Limit`
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmation Dialog: Reset All Users Login Devices */}
      <AlertDialog
        open={resetDialogOpen}
        onOpenChange={(open) => {
          if (!open && !resetAllMutation.isPending) {
            setResetDialogOpen(false);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <ShieldAlert className="h-5 w-5" />
              Reset Login Devices for All Users?
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-sm text-muted-foreground">
                <p>
                  This will immediately clear{" "}
                  <span className="font-semibold text-foreground">
                    {totalBoundDevices.toLocaleString()} bound desktop device
                    {totalBoundDevices === 1 ? "" : "s"}
                  </span>{" "}
                  across{" "}
                  <span className="font-semibold text-foreground">
                    {usersWithDevices.toLocaleString()} user
                    {usersWithDevices === 1 ? "" : "s"}
                  </span>
                  . All desktop app users will be revoked and required to log in
                  again.
                </p>

                <label className="flex items-center gap-2 rounded-lg border bg-muted/40 p-3 text-xs text-foreground cursor-pointer">
                  <Checkbox
                    checked={clearCooldown}
                    onCheckedChange={(checked) =>
                      setClearCooldown(Boolean(checked))
                    }
                  />
                  <span>
                    Also clear 24-hour self-service device removal cooldowns
                  </span>
                </label>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={resetAllMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmResetAll();
              }}
              disabled={resetAllMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 gap-1.5"
            >
              {resetAllMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Resetting...
                </>
              ) : (
                "Reset All Login Devices"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function GlobalDeviceControlsDialog({
  open,
  onOpenChange,
}: GlobalDeviceControlsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5 text-primary" />
            Global Login Device Controls
          </DialogTitle>
          <DialogDescription>
            Configure the desktop device limit (1 or 2) across all users or
            reset every user&apos;s active login devices.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <GlobalDeviceControlsContent onClose={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}
