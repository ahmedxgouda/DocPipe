import React from "react";
import {
  ArrowDownCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  FileCode2,
  FileText,
  Image as ImageIcon,
  Keyboard,
  Languages,
  Layers,
  Loader2,
  Moon,
  Square,
  Sun,
} from "lucide-react";
import docpipeIcon from "../../docpipe-icon.svg";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { PIPELINE_STAGES, PRESET_DEFINITIONS } from "@/constants/pipeline";
import type { HeaderPipelineBarProps } from "@/interfaces/props/header-pipeline-bar-props";
import { TRANSLATIONS } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { PipelinePreset } from "@/types/pipeline-preset";
import type { PipelineStage } from "@/types/pipeline-stage";

const STAGE_ICONS: Record<
  PipelineStage,
  React.ComponentType<{ className?: string }>
> = {
  markdown: FileCode2,
  pdf: FileText,
  images: ImageIcon,
  anki: Layers,
};

const PRESET_ORDER: PipelinePreset[] = [
  "full-flow",
  "pdf-to-anki",
  "images-to-anki",
  "md-to-pdf",
];

export const HeaderPipelineBar: React.FC<HeaderPipelineBarProps> = ({
  preset,
  onSelectPreset,
  themeMode,
  onToggleTheme,
  uiLocale,
  onToggleLocale,
  isRunning,
  isCancelling,
  onCancelPipeline,
  progress,
  completedStages,
  onOpenShortcuts,
  updateState,
  onOpenUpdater,
}) => {
  const t = TRANSLATIONS[uiLocale];
  const activeStages = new Set(PRESET_DEFINITIONS[preset].stages);
  const ConnectorArrow = uiLocale === "ar" ? ArrowLeft : ArrowRight;

  const handleStageNodeClick = (stage: PipelineStage) => {
    if (isRunning) return;
    if (stage === "markdown") {
      onSelectPreset(preset === "full-flow" ? "md-to-pdf" : "full-flow");
    } else if (stage === "pdf") {
      onSelectPreset("pdf-to-anki");
    } else if (stage === "images") {
      onSelectPreset("images-to-anki");
    } else if (stage === "anki") {
      onSelectPreset(preset === "md-to-pdf" ? "full-flow" : preset);
    }
  };

  return (
    <header className="flex flex-col border-b border-border bg-panel/95 select-none">
      {/* Main Top Bar */}
      <div className="flex h-14 items-center justify-between gap-4 px-4">
        {/* Brand */}
        <div className="flex items-center gap-2.5 shrink-0">
          <img
            src={docpipeIcon}
            alt="DocPipe"
            draggable={false}
            className="h-9 w-9 shrink-0 rounded-lg object-contain select-none"
          />
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-semibold tracking-tight text-foreground">
                DocPipe
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {t.brandSubtitle}
            </p>
          </div>
        </div>

        {/* Center: Unified Interactive Pipeline Flow Bar */}
        <div className="flex flex-1 items-center justify-center max-w-2xl">
          <div
            className={cn(
              "relative flex items-center gap-1.5 rounded-xl border px-3 py-1.5 transition-all duration-200",
              isRunning
                ? "border-primary/50 bg-primary/[0.06] shadow-[0_0_24px_-6px_rgba(99,102,241,0.45)] w-full max-w-xl justify-between"
                : "border-border bg-background/80"
            )}
          >
            {PIPELINE_STAGES.map((stage, idx) => {
              const Icon = STAGE_ICONS[stage];
              const isActive = activeStages.has(stage);
              const isStageRunning =
                isRunning &&
                progress?.stage === stage &&
                progress.status === "running";
              const isStageDone =
                completedStages.has(stage) ||
                (isRunning &&
                  progress?.stage === stage &&
                  progress.status === "completed");

              const nextStage = PIPELINE_STAGES[idx + 1];
              const connectorActive =
                isActive && nextStage && activeStages.has(nextStage);

              return (
                <React.Fragment key={stage}>
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => handleStageNodeClick(stage)}
                    className={cn(
                      "group relative flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all duration-150",
                      isStageRunning &&
                        "bg-primary text-primary-foreground shadow-md shadow-primary/35 ring-2 ring-primary/40",
                      !isStageRunning &&
                        isStageDone &&
                        isActive &&
                        "bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/35",
                      !isStageRunning &&
                        !isStageDone &&
                        isActive &&
                        "bg-primary/12 text-foreground border border-primary/40 shadow-[0_0_12px_-3px_rgba(99,102,241,0.55)] hover:bg-primary/20",
                      !isActive &&
                        "opacity-35 text-muted-foreground border border-transparent hover:opacity-65 hover:bg-elevated"
                    )}
                  >
                    {isStageRunning ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : isStageDone && isActive ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Icon
                        className={cn(
                          "h-3.5 w-3.5 transition-colors",
                          isActive ? "text-primary" : "text-muted-foreground"
                        )}
                      />
                    )}
                    <span>{t.stages[stage]}</span>
                  </button>

                  {idx < PIPELINE_STAGES.length - 1 && (
                    <ConnectorArrow
                      className={cn(
                        "h-3.5 w-3.5 shrink-0 transition-all duration-150",
                        connectorActive
                          ? "text-primary/80"
                          : "text-muted-foreground/30"
                      )}
                    />
                  )}
                </React.Fragment>
              );
            })}

            {/* Live Progress Overlay Strip */}
            {isRunning && progress && (
              <div className="absolute -bottom-[1px] left-2 right-2 h-[2px] overflow-hidden rounded-full bg-border/60">
                <div
                  className="h-full bg-primary transition-all duration-200"
                  style={{
                    width: `${Math.max(8, Math.min(100, progress.percent))}%`,
                  }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Right Controls: Update Checker, Arabic/English UI Toggle, Shortcuts & Dark/Light Toggle */}
        <div className="flex items-center gap-1.5 shrink-0">
          <Tooltip>
            <TooltipTrigger asChild>
              {updateState.status === "available" ||
              updateState.status === "installed" ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onOpenUpdater}
                  className="gap-1.5 border-[#10B981]/45 bg-[#10B981]/12 px-2.5 text-[#10B981] hover:bg-[#10B981]/20"
                >
                  <ArrowDownCircle className="h-3.5 w-3.5" />
                  <span className="font-mono text-[11px] font-semibold">
                    {updateState.latestVersion
                      ? `v${updateState.latestVersion}`
                      : t.updateAvailableBadge}
                  </span>
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onOpenUpdater}
                  aria-label={t.checkForUpdates}
                >
                  {updateState.status === "checking" ||
                  updateState.status === "downloading" ||
                  updateState.status === "installing" ? (
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  ) : (
                    <ArrowDownCircle className="h-4 w-4" />
                  )}
                </Button>
              )}
            </TooltipTrigger>
            <TooltipContent>
              {updateState.status === "available" && updateState.latestVersion
                ? `${t.updaterAvailableTitle}: v${updateState.latestVersion}`
                : `${t.checkForUpdates} (v${updateState.currentVersion})`}
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                onClick={onToggleLocale}
                className="gap-1.5 px-2.5 font-medium"
              >
                <Languages className="h-3.5 w-3.5 text-primary" />
                <span className="text-xs">
                  {uiLocale === "ar" ? "EN" : "عربي"}
                </span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {uiLocale === "ar"
                ? "Switch interface to English"
                : "تبديل واجهة البرنامج إلى العربية"}
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                onClick={onOpenShortcuts}
                aria-label={t.shortcutsTitle}
              >
                <Keyboard className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t.shortcutsTitle} (?)</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                onClick={onToggleTheme}
                className="gap-1.5 px-2.5"
              >
                {themeMode === "dark" ? (
                  <>
                    <Sun className="h-3.5 w-3.5 text-amber-400" />
                    <span className="text-xs">{t.light}</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5 text-primary" />
                    <span className="text-xs">{t.dark}</span>
                  </>
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {themeMode === "dark" ? t.light : t.dark}
            </TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Secondary Strip: 4 Quick-Preset Pills & Live Status Text */}
      <div className="flex h-10 items-center justify-between gap-3 border-t border-border/70 bg-background/50 px-4">
        <div className="flex items-center gap-1.5">
          <span className="me-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            {t.presets}
          </span>
          {PRESET_ORDER.map((id) => {
            const def = PRESET_DEFINITIONS[id];
            const selected = preset === id;
            return (
              <button
                key={id}
                type="button"
                disabled={isRunning}
                onClick={() => onSelectPreset(id)}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all duration-150",
                  selected
                    ? "bg-primary text-primary-foreground shadow-sm shadow-primary/30"
                    : "bg-panel/80 text-muted-foreground border border-border/80 hover:border-primary/40 hover:text-foreground"
                )}
              >
                <span>{t.presetLabels[id]}</span>
                <span
                  className={cn(
                    "hidden lg:inline font-mono text-[10px]",
                    selected
                      ? "text-primary-foreground/80"
                      : "text-muted-foreground/75"
                  )}
                >
                  {def.shortLabel}
                </span>
              </button>
            );
          })}
        </div>

        {/* Live execution feedback message & inline cancel button */}
        <div className="flex items-center gap-2 text-xs text-muted-foreground min-w-0">
          {isRunning ? (
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex items-center gap-1.5 font-mono text-[11px] text-primary min-w-0">
                <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                <span className="truncate">
                  {isCancelling
                    ? t.cancelling
                    : progress
                      ? `${progress.message} (${Math.round(progress.percent)}%)`
                      : t.runningPipeline}
                </span>
              </span>
              <Button
                type="button"
                variant="destructive"
                size="xs"
                disabled={isCancelling}
                onClick={onCancelPipeline}
                className="h-6 shrink-0 gap-1 px-2 text-[11px]"
              >
                <Square className="h-2.5 w-2.5 fill-current" />
                <span>{isCancelling ? t.cancelling : t.cancelBtn}</span>
              </Button>
            </div>
          ) : (
            <span className="font-mono text-[11px] text-muted-foreground/85 truncate">
              {PRESET_DEFINITIONS[preset].description}
            </span>
          )}
        </div>
      </div>
    </header>
  );
};
