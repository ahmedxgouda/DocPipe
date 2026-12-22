import React from "react";
import { Image as ImageIcon, RotateCcw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { CoverSettingsCardProps } from "@/interfaces/props/cover-settings-card-props";
import { TRANSLATIONS } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { CoverImageFit } from "@/types/cover-image-fit";

function extractCoverLabel(customCoverImage: string | null, fallback: string): string {
  if (!customCoverImage) return fallback;
  if (customCoverImage.startsWith("data:image/")) {
    return "Custom Cover Image";
  }
  return customCoverImage.split(/[\\/]/).pop() || fallback;
}

export const CoverSettingsCard: React.FC<CoverSettingsCardProps> = ({
  uiLocale,
  markdownOpts,
  customCoverPreviewUrl,
  onMarkdownOptsChange,
  onBrowseCoverImage,
  isRunning,
}) => {
  const t = TRANSLATIONS[uiLocale];
  const hasCustomCover = Boolean(markdownOpts.customCoverImage);
  const fileName = extractCoverLabel(
    markdownOpts.customCoverImage,
    t.builtInIslamicCover
  );

  return (
    <div className="rounded-xl border border-border/80 bg-background/55 p-2.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-muted-foreground">
          {t.coverSourceLabel}
        </span>
        {hasCustomCover && (
          <button
            type="button"
            disabled={isRunning}
            onClick={() =>
              onMarkdownOptsChange({
                ...markdownOpts,
                customCoverImage: null,
              })
            }
            className="flex items-center gap-1 text-[10.5px] text-muted-foreground hover:text-foreground transition-colors"
          >
            <RotateCcw className="h-3 w-3" />
            {t.useBuiltInCover}
          </button>
        )}
      </div>

      {/* Preview Row: Built-in Islamic Ornament vs User Custom Cover */}
      <div className="flex items-center gap-2.5">
        <div className="relative h-12 w-9 shrink-0 overflow-hidden rounded-md border border-border bg-panel flex items-center justify-center">
          {hasCustomCover && customCoverPreviewUrl ? (
            <img
              src={customCoverPreviewUrl}
              alt={fileName}
              className="h-full w-full object-cover"
            />
          ) : (
            <Sparkles className="h-4 w-4 text-[#D4AF37]" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="truncate text-[11px] font-medium text-foreground">
            {hasCustomCover ? fileName : t.builtInIslamicCover}
          </div>
          <Button
            variant="outline"
            size="xs"
            className="w-full justify-start gap-1.5 text-[10.5px]"
            onClick={onBrowseCoverImage}
            disabled={isRunning}
          >
            <ImageIcon className="h-3 w-3 text-primary shrink-0" />
            <span className="truncate">
              {hasCustomCover ? t.changeCustomCover : t.chooseCustomCover}
            </span>
          </Button>
        </div>
      </div>

      {/* Fit Mode & Optional Title Overlay (shown when a custom cover is active) */}
      {hasCustomCover && (
        <div className="space-y-2 border-t border-border/70 pt-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-medium text-muted-foreground">
              {t.coverFitLabel}
            </span>
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-panel/70 p-0.5">
              {(["cover", "contain"] as CoverImageFit[]).map((fit) => (
                <button
                  key={fit}
                  type="button"
                  onClick={() =>
                    onMarkdownOptsChange({
                      ...markdownOpts,
                      customCoverFit: fit,
                    })
                  }
                  className={cn(
                    "rounded-md px-2 py-0.5 text-[10px] transition-colors",
                    markdownOpts.customCoverFit === fit
                      ? "bg-primary text-primary-foreground font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {fit === "cover" ? t.coverFitFill : t.coverFitFit}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-foreground">
                {t.coverOverlayText}
              </div>
              <div className="text-[10px] text-muted-foreground leading-snug">
                {t.coverOverlayTextSub}
              </div>
            </div>
            <Switch
              checked={markdownOpts.customCoverOverlayText}
              onCheckedChange={(customCoverOverlayText) =>
                onMarkdownOptsChange({
                  ...markdownOpts,
                  customCoverOverlayText,
                })
              }
            />
          </div>
        </div>
      )}
    </div>
  );
};
