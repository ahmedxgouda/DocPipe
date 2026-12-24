import React from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  RotateCw,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { UpdateDialogProps } from "@/interfaces/props/update-dialog-props";
import { TRANSLATIONS } from "@/lib/i18n";
import { formatBytes } from "@/lib/utils";

export const UpdateDialog: React.FC<UpdateDialogProps> = ({
  open,
  uiLocale,
  updateState,
  onCheckForUpdates,
  onInstallUpdate,
  onRelaunchApp,
  onOpenChange,
}) => {
  const t = TRANSLATIONS[uiLocale];
  const isBusy =
    updateState.status === "checking" ||
    updateState.status === "downloading" ||
    updateState.status === "installing";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-foreground">
            <Sparkles className="h-4 w-4 text-primary" />
            {t.updaterTitle}
          </DialogTitle>
          <DialogDescription>{t.updaterDesc}</DialogDescription>
        </DialogHeader>

        {/* Version Comparison */}
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-background/60 p-3">
          <div className="space-y-0.5">
            <div className="text-[10.5px] text-muted-foreground">
              {t.currentVersionLabel}
            </div>
            <div className="font-mono text-sm font-semibold text-foreground">
              v{updateState.currentVersion}
            </div>
          </div>
          <div className="space-y-0.5">
            <div className="text-[10.5px] text-muted-foreground">
              {t.latestReleaseLabel}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-sm font-semibold text-primary">
                {updateState.latestVersion
                  ? `v${updateState.latestVersion}`
                  : "—"}
              </span>
              {updateState.status === "available" && (
                <Badge variant="default" className="text-[10px]">
                  {t.updateAvailableBadge}
                </Badge>
              )}
            </div>
          </div>
        </div>

        {/* Status Card */}
        {updateState.status === "checking" && (
          <div className="flex items-center gap-2.5 rounded-xl border border-primary/30 bg-primary/10 px-3 py-2.5 text-xs text-primary">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            <span>{t.updaterChecking}</span>
          </div>
        )}

        {updateState.status === "up-to-date" && (
          <div className="flex items-center gap-2.5 rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 px-3 py-2.5 text-xs text-[#10B981]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{t.updaterUpToDate}</span>
          </div>
        )}

        {updateState.status === "available" && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-primary/35 bg-primary/10 px-3 py-2 text-xs font-medium text-primary">
              <span>
                {updateState.releaseName ||
                  `${t.updaterAvailableTitle}: v${updateState.latestVersion}`}
              </span>
              {updateState.publishedAt && (
                <span className="font-mono text-[10px] opacity-80">
                  {updateState.publishedAt.slice(0, 10)}
                </span>
              )}
            </div>

            {!updateState.canAutoInstall && (
              <div className="rounded-xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-3 py-2 text-[11px] leading-relaxed text-[#F59E0B]">
                {t.updaterManualHint}
              </div>
            )}
          </div>
        )}

        {(updateState.status === "downloading" ||
          updateState.status === "installing") && (
          <div className="space-y-2 rounded-xl border border-primary/30 bg-background/70 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-medium text-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                {updateState.status === "installing"
                  ? t.updaterInstalling
                  : t.updaterDownloading}
              </span>
              <span className="font-mono text-[11px] text-primary">
                {updateState.downloadPercent}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-elevated">
              <div
                className="h-full bg-primary transition-all duration-150"
                style={{ width: `${Math.max(4, updateState.downloadPercent)}%` }}
              />
            </div>
            {updateState.downloadedBytes > 0 && (
              <div className="font-mono text-[10.5px] text-muted-foreground">
                {formatBytes(updateState.downloadedBytes)}
                {updateState.totalBytes
                  ? ` / ${formatBytes(updateState.totalBytes)}`
                  : ""}
              </div>
            )}
          </div>
        )}

        {updateState.status === "installed" && (
          <div className="flex items-center gap-2.5 rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 px-3 py-2.5 text-xs text-[#10B981]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{t.updaterInstalled}</span>
          </div>
        )}

        {updateState.status === "error" && updateState.error && (
          <div className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="break-words">{updateState.error}</span>
          </div>
        )}

        {/* Release Notes */}
        {updateState.releaseNotes && (
          <div className="space-y-1">
            <div className="text-[11px] font-medium text-muted-foreground">
              {t.updaterReleaseNotes}
            </div>
            <div className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-xl border border-border bg-background/70 p-2.5 font-mono text-[11px] leading-relaxed text-foreground/90">
              {updateState.releaseNotes}
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <Button
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={onCheckForUpdates}
            className="gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t.updaterCheckAgain}
          </Button>

          {updateState.status === "available" && updateState.canAutoInstall && (
            <Button
              size="sm"
              onClick={onInstallUpdate}
              className="gap-1.5 font-semibold"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              {t.updaterDownloadInstall}
            </Button>
          )}

          {updateState.status === "available" &&
            !updateState.canAutoInstall &&
            updateState.releaseUrl && (
              <Button size="sm" asChild className="gap-1.5 font-semibold">
                <a
                  href={updateState.releaseUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {t.updaterOpenGithub}
                </a>
              </Button>
            )}

          {updateState.status === "installed" && (
            <Button
              size="sm"
              onClick={onRelaunchApp}
              className="gap-1.5 font-semibold"
            >
              <RotateCw className="h-3.5 w-3.5" />
              {t.updaterRestartNow}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
