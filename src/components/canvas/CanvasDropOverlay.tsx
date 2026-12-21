import React from "react";
import { Upload } from "lucide-react";
import type { CanvasDropOverlayProps } from "@/interfaces/props/canvas-drop-overlay-props";
import { TRANSLATIONS } from "@/lib/i18n";

export const CanvasDropOverlay: React.FC<CanvasDropOverlayProps> = ({
  visible,
  uiLocale,
}) => {
  if (!visible) return null;

  const t = TRANSLATIONS[uiLocale];

  return (
    <div className="pointer-events-none absolute inset-3 z-40 flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-primary bg-background/85 backdrop-blur-md">
      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 text-primary shadow-lg shadow-primary/20">
        <Upload className="h-7 w-7" />
      </div>
      <p className="text-base font-semibold text-foreground">
        {t.dropAutoDetect}
      </p>
      <p className="mt-1 font-mono text-xs text-muted-foreground">
        {t.dropHint}
      </p>
    </div>
  );
};
