import React from "react";
import {
  CheckSquare,
  Crop,
  Grid2x2,
  RotateCw,
  Square,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import type { CanvasGridActionBarProps } from "@/interfaces/props/canvas-grid-action-bar-props";
import { TRANSLATIONS } from "@/lib/i18n";

export const CanvasGridActionBar: React.FC<CanvasGridActionBarProps> = ({
  uiLocale,
  selectedCount,
  isRunning,
  gridCols,
  onGridColsChange,
  onSelectAll,
  onInvertSelection,
  onTransformSelected,
  onClearItems,
}) => {
  const t = TRANSLATIONS[uiLocale];

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-4">
      <div className="glass-bar pointer-events-auto flex items-center gap-2 rounded-xl border border-border/90 px-3 py-1.5 shadow-2xl shadow-black/40">
        <Button
          variant="ghost"
          size="xs"
          onClick={() => onSelectAll(true)}
          className="gap-1"
        >
          <CheckSquare className="h-3.5 w-3.5 text-primary" />
          {t.allBtn}
        </Button>
        <Button
          variant="ghost"
          size="xs"
          onClick={() => onSelectAll(false)}
          className="gap-1"
        >
          <Square className="h-3.5 w-3.5" />
          {t.noneBtn}
        </Button>
        <Button variant="ghost" size="xs" onClick={onInvertSelection}>
          {t.invertBtn}
        </Button>

        <div className="h-4 w-px bg-border" />

        <Button
          variant="ghost"
          size="xs"
          disabled={selectedCount === 0 || isRunning}
          onClick={() => onTransformSelected("rotate90-cw")}
          className="gap-1"
        >
          <RotateCw className="h-3.5 w-3.5" />
          {t.rotateBtn}
        </Button>
        <Button
          variant="ghost"
          size="xs"
          disabled={selectedCount === 0 || isRunning}
          onClick={() => onTransformSelected("auto-crop-margins")}
          className="gap-1"
        >
          <Crop className="h-3.5 w-3.5" />
          {t.cropBtn}
        </Button>

        <div className="h-4 w-px bg-border" />

        <div className="hidden items-center gap-2 px-1 sm:flex">
          <Grid2x2 className="h-3.5 w-3.5 text-muted-foreground" />
          <Slider
            className="w-16"
            value={[gridCols]}
            min={2}
            max={5}
            step={1}
            onValueChange={([v]) => onGridColsChange(v)}
          />
        </div>

        <div className="h-4 w-px bg-border" />

        <Button
          variant="ghost"
          size="xs"
          onClick={onClearItems}
          className="text-muted-foreground hover:text-destructive"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
};
