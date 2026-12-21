import React from "react";
import {
  Download,
  FileDown,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  Square,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { TRANSLATIONS } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { AnkiStatus } from "@/types/anki-status";
import type { PipelinePreset } from "@/types/pipeline-preset";
import type { StatusBanner } from "@/types/status-banner";
import type { UiLocale } from "@/types/ui-locale";

interface BottomStatusBarProps {
  preset: PipelinePreset;
  uiLocale: UiLocale;
  ankiStatus: AnkiStatus;
  onRefreshAnki: () => void;
  selectedCardCount: number;
  estimatedMdPages: number;
  isRunning: boolean;
  isCancelling: boolean;
  canRun: boolean;
  statusBanner: StatusBanner | null;
  onRunPrimaryAction: () => void;
  onCancelPipeline: () => void;
}

export const BottomStatusBar: React.FC<BottomStatusBarProps> = ({
  preset,
  uiLocale,
  ankiStatus,
  onRefreshAnki,
  selectedCardCount,
  estimatedMdPages,
  isRunning,
  isCancelling,
  canRun,
  statusBanner,
  onRunPrimaryAction,
  onCancelPipeline,
}) => {
  const t = TRANSLATIONS[uiLocale];

  const getCtaLabel = () => {
    if (isRunning) return t.runningPipeline;
    if (preset === "md-to-pdf") {
      if (estimatedMdPages <= 0) return t.exportPdf;
      return `${t.exportPdf} (${estimatedMdPages} ${estimatedMdPages === 1 ? t.pageUnit : t.pagesUnit})`;
    }
    if (preset === "full-flow") {
      if (selectedCardCount > 0) {
        return ankiStatus.connected
          ? `${t.buildAndPush} (${selectedCardCount})`
          : `${t.buildAndExport} (${selectedCardCount})`;
      }
      return ankiStatus.connected ? t.buildAndPush : t.buildAndExport;
    }
    if (ankiStatus.connected) {
      return `${t.pushCards} (${selectedCardCount})`;
    }
    return `${t.exportApkg} (${selectedCardCount})`;
  };

  const CtaIcon = isRunning
    ? Loader2
    : preset === "md-to-pdf"
      ? FileDown
      : !ankiStatus.connected
        ? Download
        : preset === "full-flow"
          ? Sparkles
          : Send;

  return (
    <footer className="flex h-12 shrink-0 items-center justify-between gap-4 border-t border-border bg-panel px-4 select-none">
      {/* Start: Live AnkiConnect Status Dot */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className={cn(
            "flex items-center gap-2 rounded-lg border px-2.5 py-1 text-xs font-medium",
            ankiStatus.connected
              ? "border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]"
              : "border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#F59E0B]"
          )}
        >
          <span
            className={cn(
              "h-2 w-2 rounded-full",
              ankiStatus.connected
                ? "bg-[#10B981] shadow-[0_0_8px_#10B981]"
                : "border border-[#F59E0B]"
            )}
          />
          {ankiStatus.connected ? (
            <span className="truncate">
              {t.connected}{" "}
              <span className="font-mono text-[10.5px] opacity-80">
                v{ankiStatus.version} · {ankiStatus.deckCount} {t.decksUnit}
              </span>
            </span>
          ) : (
            <span className="truncate">{t.offlineApkg}</span>
          )}
        </div>

        <button
          type="button"
          onClick={onRefreshAnki}
          className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-elevated hover:text-foreground"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Center: Notification Banner or Keyboard Shortcut Hints */}
      <div className="hidden md:flex flex-1 items-center justify-center truncate">
        {statusBanner ? (
          <div
            className={cn(
              "flex items-center gap-2 rounded-lg border px-3 py-1 text-xs font-medium truncate max-w-md",
              statusBanner.kind === "success" &&
                "border-[#10B981]/35 bg-[#10B981]/12 text-[#10B981]",
              statusBanner.kind === "error" &&
                "border-destructive/40 bg-destructive/12 text-destructive",
              statusBanner.kind === "info" &&
                "border-primary/35 bg-primary/10 text-primary"
            )}
          >
            <span className="truncate">{statusBanner.text}</span>
          </div>
        ) : isRunning ? (
          <div className="flex items-center gap-3 font-mono text-[10.5px] text-muted-foreground">
            <span>
              <kbd className="rounded border border-border bg-elevated px-1.5 py-0.5 text-[10px]">
                Esc
              </kbd>{" "}
              {t.cancelHint}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-3 font-mono text-[10.5px] text-muted-foreground">
            <span>
              <kbd className="rounded border border-border bg-elevated px-1.5 py-0.5 text-[10px]">
                Space
              </kbd>{" "}
              {t.togglePageHint}
            </span>
            <span>
              <kbd className="rounded border border-border bg-elevated px-1.5 py-0.5 text-[10px]">
                ↑↓←→
              </kbd>{" "}
              {t.navigateHint}
            </span>
            <span>
              <kbd className="rounded border border-border bg-elevated px-1.5 py-0.5 text-[10px]">
                Ctrl+Enter
              </kbd>{" "}
              {t.runPipelineHint}
            </span>
          </div>
        )}
      </div>

      {/* End: Adaptive Primary CTA or Cancel Button */}
      {isRunning ? (
        <Button
          size="sm"
          variant="destructive"
          disabled={isCancelling}
          onClick={onCancelPipeline}
          className="h-8 gap-2 px-4 font-semibold"
        >
          {isCancelling ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Square className="h-3 w-3 fill-current" />
          )}
          <span>{isCancelling ? t.cancelling : t.cancelPipeline}</span>
        </Button>
      ) : (
        <Button
          size="sm"
          disabled={!canRun}
          onClick={onRunPrimaryAction}
          className="h-8 gap-2 px-4 font-semibold"
        >
          <CtaIcon className="h-3.5 w-3.5" />
          <span>{getCtaLabel()}</span>
        </Button>
      )}
    </footer>
  );
};
