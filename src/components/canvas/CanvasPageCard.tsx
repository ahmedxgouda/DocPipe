import React from "react";
import {
  Crop,
  Eye,
  EyeOff,
  Loader2,
  Maximize2,
  RotateCw,
  Trash2,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { CanvasPageCardProps } from "@/interfaces/props/canvas-page-card-props";
import { TRANSLATIONS } from "@/lib/i18n";
import { getAssetImageUrl } from "@/lib/tauri-api";
import { cn, formatBytes } from "@/lib/utils";

export const CanvasPageCard: React.FC<CanvasPageCardProps> = ({
  item,
  uiLocale,
  isFocused,
  onFocus,
  onOpenLightbox,
  onToggleSelect,
  onTransformItem,
  onRemoveItem,
}) => {
  const t = TRANSLATIONS[uiLocale];

  return (
    <div
      onClick={onFocus}
      onDoubleClick={onOpenLightbox}
      className={cn(
        "group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border bg-panel transition-all duration-150",
        item.selected
          ? "border-primary/60 shadow-sm shadow-primary/10"
          : "border-border opacity-55 hover:opacity-85",
        isFocused && "ring-2 ring-primary ring-offset-2 ring-offset-background"
      )}
    >
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-background/80">
        <img
          src={getAssetImageUrl(
            item.path,
            item.thumbnailDataUrl,
            item.revision ?? item.sizeBytes
          )}
          alt={item.name}
          loading="lazy"
          decoding="async"
          onError={(e) => {
            if (e.currentTarget.src !== item.thumbnailDataUrl) {
              e.currentTarget.src = item.thumbnailDataUrl;
            }
          }}
          className={cn(
            "h-full w-full object-contain transition-transform duration-150",
            item.transforming && "scale-95 opacity-40"
          )}
        />

        {item.transforming && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/30">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        )}

        <div
          className="absolute start-2.5 top-2.5 z-10"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(item.id);
          }}
        >
          <Checkbox checked={item.selected} />
        </div>

        <div className="absolute end-2.5 top-2.5 z-10 flex items-center gap-1">
          <span className="rounded-md bg-black/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white backdrop-blur-sm">
            P.{String(item.pageNumber).padStart(2, "0")}
          </span>
          {item.cropped && (
            <span className="rounded-md bg-[#10B981]/85 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-white">
              CROP
            </span>
          )}
        </div>

        {/* Hover Quick-Actions Overlay */}
        <div className="absolute inset-x-2 bottom-2 z-10 flex items-center justify-center gap-1 rounded-lg border border-border/80 bg-panel/90 p-1 opacity-0 shadow-lg backdrop-blur-md transition-opacity duration-150 group-hover:opacity-100">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onTransformItem(item.id, "rotate90-cw");
                }}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-elevated hover:text-foreground"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>{t.rotate90}</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onTransformItem(item.id, "auto-crop-margins");
                }}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-elevated hover:text-foreground"
              >
                <Crop className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>{t.autoCrop}</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenLightbox();
                }}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-elevated hover:text-foreground"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>{t.fullSizePreview}</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSelect(item.id);
                }}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-elevated hover:text-foreground"
              >
                {item.selected ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5 text-primary" />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent>
              {item.selected ? t.excludeCard : t.includeCard}
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveItem(item.id);
                }}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>{t.removeBtn}</TooltipContent>
          </Tooltip>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-border/80 px-2.5 py-2">
        <span className="truncate font-mono text-[11px] text-foreground">
          {item.name}
        </span>
        <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
          {item.dpi ? `${item.dpi}dpi · ` : ""}
          {formatBytes(item.sizeBytes)}
        </span>
      </div>
    </div>
  );
};
