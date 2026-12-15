"use client";

import React, { useState } from "react";
import { AlertTriangle, Laptop, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { useUpdateUserDeviceLimitMutation } from "@/services/queries/admin-dashboard";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export interface DeviceLimitTargetUser {
  userId?: string;
  username: string;
  name?: string;
  email?: string;
  maxDevices?: number;
  devicesCount?: number;
}

interface UpdateDeviceLimitDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: DeviceLimitTargetUser | null;
  onSuccess?: () => void;
}

const PRESET_LIMITS = [1, 2, 3, 5] as const;

function UpdateDeviceLimitForm({
  user,
  onClose,
  onSuccess,
}: {
  user: DeviceLimitTargetUser;
  onClose: () => void;
  onSuccess?: () => void;
}) {
  const currentMaxDevices = Math.min(20, Math.max(1, user.maxDevices ?? 2));
  const boundDevicesCount = Math.max(0, user.devicesCount ?? 0);

  const [maxDevices, setMaxDevices] = useState(String(currentMaxDevices));
  const [trimExcessDevices, setTrimExcessDevices] = useState(true);

  const updateDeviceLimitMutation = useUpdateUserDeviceLimitMutation();

  const parsedLimit = Number.parseInt(maxDevices, 10);
  const isValidLimit =
    Number.isInteger(parsedLimit) && parsedLimit >= 1 && parsedLimit <= 20;
  const exceedsBoundCount = isValidLimit && boundDevicesCount > parsedLimit;
  const excessCount = exceedsBoundCount ? boundDevicesCount - parsedLimit : 0;

  const isUnchanged =
    isValidLimit &&
    parsedLimit === currentMaxDevices &&
    (!exceedsBoundCount || !trimExcessDevices);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isValidLimit) {
      toast.error("Enter a valid device limit between 1 and 20");
      return;
    }

    try {
      const res = await updateDeviceLimitMutation.mutateAsync({
        ...(user.userId ? { userId: user.userId } : {}),
        username: user.username,
        maxDevices: parsedLimit,
        trimExcessDevices: exceedsBoundCount ? trimExcessDevices : false,
      });

      if (!res.success) {
        toast.error(res.message || "Failed to update device limit");
        return;
      }

      toast.success(
        res.message ||
          `Device limit updated to ${parsedLimit} device${parsedLimit === 1 ? "" : "s"}`
      );
      onSuccess?.();
      onClose();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update device limit"
      );
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* User Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="text-sm font-medium truncate">
            {user.name || user.username}
          </p>
          <p className="text-xs text-muted-foreground truncate">
            {user.email || user.username}
          </p>
        </div>
        <Badge variant="outline" className="font-mono text-xs gap-1.5 shrink-0">
          <Laptop className="h-3.5 w-3.5 text-primary" />
          {boundDevicesCount} / {currentMaxDevices} Devices
        </Badge>
      </div>

      {/* Limit Input + Quick Presets */}
      <div className="space-y-2.5">
        <Label htmlFor="user-max-devices">Max Desktop Devices (1–20)</Label>
        <Input
          id="user-max-devices"
          type="number"
          min="1"
          max="20"
          step="1"
          value={maxDevices}
          onChange={(e) => setMaxDevices(e.target.value)}
          disabled={updateDeviceLimitMutation.isPending}
          required
        />
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {PRESET_LIMITS.map((preset) => {
            const isSelected = isValidLimit && parsedLimit === preset;
            return (
              <Button
                key={preset}
                type="button"
                variant={isSelected ? "default" : "outline"}
                size="sm"
                className={cn("h-7 px-2.5 text-xs")}
                onClick={() => setMaxDevices(String(preset))}
                disabled={updateDeviceLimitMutation.isPending}
              >
                {preset} Device{preset === 1 ? "" : "s"}
              </Button>
            );
          })}
        </div>
      </div>

      {/* Excess bound devices warning */}
      {exceedsBoundCount && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 space-y-2.5">
          <div className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              This user currently has{" "}
              <span className="font-semibold">
                {boundDevicesCount} bound device
                {boundDevicesCount === 1 ? "" : "s"}
              </span>
              , which exceeds the new limit of{" "}
              <span className="font-semibold">{parsedLimit}</span> by{" "}
              <span className="font-semibold">
                {excessCount} device{excessCount === 1 ? "" : "s"}
              </span>
              .
            </span>
          </div>
          <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
            <Checkbox
              checked={trimExcessDevices}
              onCheckedChange={(checked) =>
                setTrimExcessDevices(Boolean(checked))
              }
              disabled={updateDeviceLimitMutation.isPending}
            />
            <span>
              Trim excess device{excessCount === 1 ? "" : "s"} (keeps the{" "}
              {parsedLimit} most recently active)
            </span>
          </label>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Changes only this user&apos;s desktop device limit. Their active plan,
        expiry date, and credits remain untouched.
      </p>

      <DialogFooter className="gap-2 pt-1">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={updateDeviceLimitMutation.isPending}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={
            updateDeviceLimitMutation.isPending || !isValidLimit || isUnchanged
          }
          className="gap-1.5"
        >
          {updateDeviceLimitMutation.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : (
            <>
              <Laptop className="h-4 w-4" />
              Update Device Limit
            </>
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function UpdateDeviceLimitDialog({
  open,
  onOpenChange,
  user,
  onSuccess,
}: UpdateDeviceLimitDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Laptop className="h-5 w-5 text-primary" />
            Change Device Limit
          </DialogTitle>
          <DialogDescription>
            Update the maximum number of desktop devices this user can sign in
            with, without changing their plan.
          </DialogDescription>
        </DialogHeader>
        {open && user && (
          <UpdateDeviceLimitForm
            key={`${user.userId || user.username}-${user.maxDevices ?? 2}-${user.devicesCount ?? 0}`}
            user={user}
            onClose={() => onOpenChange(false)}
            onSuccess={onSuccess}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
