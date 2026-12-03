"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { ApifyUserSummary } from "@/lib/apify/types";

interface ApiKeyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  apiKey: string;
  verifiedUser: ApifyUserSummary | null;
  encryptedAtRest: boolean;
  autoCleanupApify: boolean;
  onAutoCleanupChange: (enabled: boolean) => void;
  onSaveAndVerify: (token: string) => Promise<boolean>;
  onWipeKey: () => Promise<void>;
  onPurgeApifyHistory: () => Promise<void>;
}

export function ApiKeyDialog({
  open,
  onOpenChange,
  apiKey,
  verifiedUser,
  encryptedAtRest,
  autoCleanupApify,
  onAutoCleanupChange,
  onSaveAndVerify,
  onWipeKey,
  onPurgeApifyHistory,
}: ApiKeyDialogProps) {
  const [draftKey, setDraftKey] = useState(apiKey);
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [wiping, setWiping] = useState(false);
  const [purging, setPurging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync draft when dialog opens
  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setDraftKey(apiKey);
      setError(null);
      setShowKey(false);
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftKey.trim();
    if (!trimmed) {
      setError("Paste your personal Apify API token first.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const ok = await onSaveAndVerify(trimmed);
      if (ok) {
        onOpenChange(false);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to verify Apify token."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleWipe = async () => {
    setWiping(true);
    setError(null);
    try {
      await onWipeKey();
      setDraftKey("");
    } finally {
      setWiping(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <KeyRound className="h-4 w-4" />
            Apify API Key
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            Your key is encrypted locally in your browser&apos;s IndexedDB
            (AES-GCM 256-bit) and is never stored on our servers.{" "}
            <a
              href="https://console.apify.com/settings/integrations"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 font-medium text-foreground underline underline-offset-4 hover:opacity-80"
            >
              Get token
              <ExternalLink className="h-3 w-3" />
            </a>
          </DialogDescription>
        </DialogHeader>

        {verifiedUser && (
          <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-xs">
            <span className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Connected as <strong>@{verifiedUser.username}</strong>
                {verifiedUser.planName ? ` · ${verifiedUser.planName}` : ""}
              </span>
            </span>
            {encryptedAtRest && (
              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-muted-foreground">
                <Database className="h-3 w-3" />
                AES-256
              </span>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="vault-apify-token" className="text-xs font-medium">
              Personal API Token
            </Label>
            <div className="relative">
              <Input
                id="vault-apify-token"
                type={showKey ? "text" : "password"}
                value={draftKey}
                onChange={(e) => {
                  setDraftKey(e.target.value);
                  setError(null);
                }}
                placeholder="apify_api_..."
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                data-lpignore="true"
                className="h-10 pr-10 font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? "Hide token" : "Show token"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <div className="space-y-2.5 rounded-lg border border-border bg-muted/30 p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <Label
                  htmlFor="vault-auto-cleanup"
                  className="cursor-pointer text-xs font-medium text-foreground"
                >
                  Auto-delete Apify storage after each search
                </Label>
                <p className="text-[11px] leading-snug text-muted-foreground">
                  Apify always creates temporary storage during a run. When enabled,
                  we immediately delete the dataset, key-value store, request queue,
                  and run record as soon as results load.
                </p>
              </div>
              <Switch
                id="vault-auto-cleanup"
                checked={autoCleanupApify}
                onCheckedChange={onAutoCleanupChange}
              />
            </div>

            {apiKey && (
              <div className="flex items-center justify-between border-t border-border pt-2.5">
                <span className="text-[11px] text-muted-foreground">
                  Clear past Adobe Stock runs from Apify?
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={purging || saving || wiping}
                  onClick={async () => {
                    setPurging(true);
                    setError(null);
                    try {
                      await onPurgeApifyHistory();
                    } catch (err) {
                      setError(
                        err instanceof Error
                          ? err.message
                          : "Failed to purge Apify storage."
                      );
                    } finally {
                      setPurging(false);
                    }
                  }}
                  className="h-7 gap-1.5 px-2.5 text-[11px]"
                >
                  {purging ? (
                    <>
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Purging...
                    </>
                  ) : (
                    <>
                      <Trash2 className="h-3 w-3" />
                      Purge Now
                    </>
                  )}
                </Button>
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            {apiKey ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={wiping || saving}
                onClick={handleWipe}
                className="gap-1.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                {wiping ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                Remove Key
              </Button>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Zero server storage
              </span>
            )}

            <Button type="submit" disabled={saving || !draftKey.trim()} size="sm" className="h-9 px-4">
              {saving ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Verifying...
                </>
              ) : (
                "Verify & Save Locally"
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
