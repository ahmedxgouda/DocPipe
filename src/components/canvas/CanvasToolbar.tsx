import React from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Columns2,
  FileCode2,
  Grid2x2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { CanvasToolbarProps } from "@/interfaces/props/canvas-toolbar-props";
import { TRANSLATIONS } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export const CanvasToolbar: React.FC<CanvasToolbarProps> = ({
  preset,
  uiLocale,
  centerView,
  onCenterViewChange,
  itemCount,
  includeToc,
  tocHeadingCount,
  lastPdfResult,
  onContinueToImages,
  isRunning,
}) => {
  if (preset !== "full-flow" && !lastPdfResult) return null;

  const t = TRANSLATIONS[uiLocale];
  const ContinueArrow = uiLocale === "ar" ? ArrowLeft : ArrowRight;

  return (
    <div className="flex items-center justify-between gap-3 border-b border-border/80 bg-panel/60 px-4 py-2">
      <div className="flex items-center gap-2">
        {preset === "full-flow" && (
          <div className="inline-flex rounded-lg border border-border bg-background/80 p-0.5">
            <button
              type="button"
              onClick={() => onCenterViewChange("split")}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                centerView === "split"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Columns2 className="h-3.5 w-3.5" />
              {t.mdSplitTab}
            </button>
            <button
              type="button"
              onClick={() => onCenterViewChange("grid")}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                centerView === "grid"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Grid2x2 className="h-3.5 w-3.5" />
              {t.pagesGridTab}
              {itemCount > 0 && (
                <span className="ms-0.5 rounded bg-black/20 px-1 font-mono text-[10px]">
                  {itemCount}
                </span>
              )}
            </button>
          </div>
        )}

        {preset === "md-to-pdf" && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <FileCode2 className="h-3.5 w-3.5 text-primary" />
            <span>{t.liveBookPreview}</span>
            {includeToc && (
              <Badge variant="default" className="font-mono text-[10px]">
                {t.indexHeadingsBadge}: {tocHeadingCount}
              </Badge>
            )}
          </div>
        )}
      </div>

      {/* Post-export PDF Banner with "Continue to Images ->" */}
      {lastPdfResult && (
        <div className="flex items-center gap-2.5 rounded-lg border border-[#10B981]/35 bg-[#10B981]/10 px-2.5 py-1">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
          <span className="font-mono text-[11px] text-foreground">
            PDF ({lastPdfResult.pageCount} pg
            {lastPdfResult.frontMatterPages > 0
              ? ` · -${lastPdfResult.frontMatterPages} cover/index`
              : ""}
            )
          </span>
          {preset === "md-to-pdf" && (
            <Button
              size="xs"
              variant="success"
              onClick={onContinueToImages}
              disabled={isRunning}
              className="h-6 gap-1 px-2 text-[11px]"
            >
              {t.continueToImages}
              <ContinueArrow className="h-3 w-3" />
            </Button>
          )}
        </div>
      )}
    </div>
  );
};
