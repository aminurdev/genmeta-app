"use client";

import React from "react";
import { formatDistanceToNow } from "date-fns";
import {
  AlertCircle,
  Bell,
  CreditCard,
  Lock,
  Mail,
  Megaphone,
  RotateCcw,
} from "lucide-react";

import {
  useSuperAdminEmailSettingsQuery,
  useUpdateSuperAdminEmailSettingsMutation,
} from "@/services/queries/super-admin";
import type { EmailNotificationCategoryKey } from "@/types/admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

interface SuperAdminEmailSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const CATEGORY_ITEMS: Array<{
  key: EmailNotificationCategoryKey;
  label: string;
  description: string;
}> = [
  {
    key: "plan",
    label: "Plan & Credits",
    description:
      "Plan expiry reminders (3d / 1d), auto-downgrade notices, and desktop license suspend/reactivate emails.",
  },
  {
    key: "referral",
    label: "Referrals",
    description:
      "Commission earned alerts, new withdrawal requests (admins), and withdrawal approval/rejection notices.",
  },
  {
    key: "security",
    label: "Security Alerts",
    description:
      "Password changed alerts, account disabled/re-enabled notices, and payment fraud/mismatch alerts (admins).",
  },
  {
    key: "system",
    label: "System Alerts",
    description:
      "Daily maintenance failure alerts and weekly database backup failure alerts (SuperAdmins).",
  },
  {
    key: "billing",
    label: "Billing Alerts",
    description: "General billing notification emails.",
  },
  {
    key: "announcement",
    label: "Announcements",
    description: "Announcement notification emails.",
  },
];

function formatRelativeTime(value?: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return formatDistanceToNow(parsed, { addSuffix: true });
}

function SuperAdminEmailSettingsContent({ onClose }: { onClose: () => void }) {
  const {
    data: settingsRes,
    isPending: isLoading,
    error,
    refetch,
  } = useSuperAdminEmailSettingsQuery(true);
  const updateMutation = useUpdateSuperAdminEmailSettingsMutation();

  const settings = settingsRes?.success ? settingsRes.data : null;
  const isBusy = updateMutation.isPending;

  if (isLoading && !settings) {
    return (
      <div className="space-y-3 py-2">
        <Skeleton className="h-18 w-full rounded-lg" />
        <Skeleton className="h-44 w-full rounded-lg" />
        <Skeleton className="h-24 w-full rounded-lg" />
      </div>
    );
  }

  if (error || (settingsRes && !settingsRes.success) || !settings) {
    return (
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-dashed border-destructive/40 p-4">
        <div className="flex items-center gap-2.5 text-sm">
          <AlertCircle className="h-4 w-4 text-destructive shrink-0" />
          <span className="text-muted-foreground">
            {(settingsRes && !settingsRes.success
              ? settingsRes.message
              : null) ||
              (error instanceof Error ? error.message : null) ||
              "Unable to load email notification settings."}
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

  const lastUpdatedRelative = formatRelativeTime(settings.updatedAt);

  return (
    <>
      <div className="space-y-4 py-1">
        {/* Master Switch */}
        <div
          className={cn(
            "flex items-center justify-between gap-4 rounded-lg border p-4 transition-colors",
            settings.enabled
              ? "border-emerald-500/30 bg-emerald-500/5"
              : "border-amber-500/30 bg-amber-500/5"
          )}
        >
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Label
                htmlFor="sa-email-master"
                className="text-sm font-semibold cursor-pointer"
              >
                Enable Email Notifications
              </Label>
              <Badge
                variant="outline"
                className={cn(
                  "text-[11px]",
                  settings.enabled
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                    : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                )}
              >
                {settings.enabled ? "Active" : "Paused Globally"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Master switch for all notification emails sent via{" "}
              <code className="font-mono text-[11px]">
                notifications@genmeta.app
              </code>
              . In-app dashboard notifications remain active.
            </p>
            {lastUpdatedRelative && (
              <p className="text-[11px] text-muted-foreground">
                Last updated {lastUpdatedRelative}
              </p>
            )}
          </div>
          <Switch
            id="sa-email-master"
            checked={settings.enabled}
            disabled={isBusy}
            onCheckedChange={(checked) =>
              updateMutation.mutate({ enabled: checked })
            }
          />
        </div>

        {/* Notification Categories */}
        <div
          className={cn(
            "rounded-lg border divide-y transition-opacity",
            !settings.enabled && "opacity-60"
          )}
        >
          <div className="px-4 py-2.5 bg-muted/30 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Bell className="h-3.5 w-3.5" />
              Notification Email Categories
            </span>
            <span className="text-[11px] text-muted-foreground font-mono">
              {Object.values(settings.categories).filter(Boolean).length}/
              {CATEGORY_ITEMS.length} enabled
            </span>
          </div>

          {CATEGORY_ITEMS.map((item) => {
            const checked = settings.categories[item.key] !== false;
            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-4 px-4 py-3"
              >
                <div className="space-y-0.5 min-w-0">
                  <Label
                    htmlFor={`sa-email-cat-${item.key}`}
                    className="text-sm font-medium cursor-pointer"
                  >
                    {item.label}
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    {item.description}
                  </p>
                </div>
                <Switch
                  id={`sa-email-cat-${item.key}`}
                  checked={checked}
                  disabled={isBusy || !settings.enabled}
                  onCheckedChange={(next) =>
                    updateMutation.mutate({
                      categories: { [item.key]: next },
                    })
                  }
                />
              </div>
            );
          })}

          {/* Admin Broadcast Emails */}
          <div className="flex items-center justify-between gap-4 px-4 py-3 bg-muted/15">
            <div className="space-y-0.5 min-w-0">
              <Label
                htmlFor="sa-email-broadcasts"
                className="text-sm font-medium cursor-pointer flex items-center gap-1.5"
              >
                <Megaphone className="h-3.5 w-3.5 text-muted-foreground" />
                Admin Broadcast Emails
              </Label>
              <p className="text-xs text-muted-foreground">
                Allow email delivery when administrators send bulk broadcast
                announcements.
              </p>
            </div>
            <Switch
              id="sa-email-broadcasts"
              checked={settings.broadcasts}
              disabled={isBusy || !settings.enabled}
              onCheckedChange={(checked) =>
                updateMutation.mutate({ broadcasts: checked })
              }
            />
          </div>
        </div>

        {/* Transactional Emails */}
        <div className="rounded-lg border divide-y">
          <div className="px-4 py-2.5 bg-muted/30">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <CreditCard className="h-3.5 w-3.5" />
              Direct Transactional Emails
            </span>
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <div className="space-y-0.5 min-w-0">
              <Label
                htmlFor="sa-email-payment-receipt"
                className="text-sm font-medium cursor-pointer"
              >
                Payment Confirmation Receipts
              </Label>
              <p className="text-xs text-muted-foreground">
                Send itemized receipts from{" "}
                <code className="font-mono text-[11px]">
                  billing@genmeta.app
                </code>{" "}
                after completed PayStation checkouts (controlled independently
                of notification switch).
              </p>
            </div>
            <Switch
              id="sa-email-payment-receipt"
              checked={settings.paymentConfirmationEmail}
              disabled={isBusy}
              onCheckedChange={(checked) =>
                updateMutation.mutate({ paymentConfirmationEmail: checked })
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3 bg-muted/20">
            <div className="space-y-0.5 min-w-0">
              <p className="text-sm font-medium flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                Account Verification &amp; Password Reset OTP
              </p>
              <p className="text-xs text-muted-foreground">
                Sent from{" "}
                <code className="font-mono text-[11px]">auth@genmeta.app</code>{" "}
                for signup verification and forgot-password codes. Always active
                to prevent account lockouts.
              </p>
            </div>
            <Badge variant="secondary" className="text-[11px] shrink-0">
              Always On
            </Badge>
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
          Done
        </Button>
      </DialogFooter>
    </>
  );
}

export function SuperAdminEmailSettingsDialog({
  open,
  onOpenChange,
}: SuperAdminEmailSettingsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-primary" />
            Email Notification Controls
          </DialogTitle>
          <DialogDescription>
            Enable or disable outgoing notification and receipt emails across
            the platform. Changes apply immediately.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <SuperAdminEmailSettingsContent
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
