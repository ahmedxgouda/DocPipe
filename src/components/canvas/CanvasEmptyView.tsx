import React from "react";
import {
  BookOpen,
  FileCode2,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Sparkles,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CanvasEmptyViewProps } from "@/interfaces/props/canvas-empty-view-props";
import { TRANSLATIONS } from "@/lib/i18n";

export const CanvasEmptyView: React.FC<CanvasEmptyViewProps> = ({
  uiLocale,
  onBrowseAny,
  onLoadSampleMarkdown,
}) => {
  const t = TRANSLATIONS[uiLocale];

  return (
    <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
      <div className="w-full max-w-lg rounded-xl border border-dashed border-border bg-panel/60 p-8 transition-all duration-150 hover:border-primary/50">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/30 bg-primary/10 text-primary shadow-md shadow-primary/10">
          <Upload className="h-6 w-6" />
        </div>
        <h2 className="text-base font-semibold text-foreground">
          {t.emptyTitle}
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
          {t.emptyBody}
        </p>

        {/* File type badges */}
        <div className="mt-5 grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-border/80 bg-background/70 p-2.5">
            <FileCode2 className="mx-auto mb-1 h-4 w-4 text-primary" />
            <div className="font-mono text-[11px] font-medium text-foreground">
              .md
            </div>
            <div className="text-[10px] text-muted-foreground">
              {t.presetLabels["full-flow"]}
            </div>
          </div>
          <div className="rounded-lg border border-border/80 bg-background/70 p-2.5">
            <FileText className="mx-auto mb-1 h-4 w-4 text-[#10B981]" />
            <div className="font-mono text-[11px] font-medium text-foreground">
              .pdf
            </div>
            <div className="text-[10px] text-muted-foreground">
              {t.presetLabels["pdf-to-anki"]}
            </div>
          </div>
          <div className="rounded-lg border border-border/80 bg-background/70 p-2.5">
            <ImageIcon className="mx-auto mb-1 h-4 w-4 text-[#F59E0B]" />
            <div className="font-mono text-[11px] font-medium text-foreground">
              .png / .webp
            </div>
            <div className="text-[10px] text-muted-foreground">
              {t.presetLabels["images-to-anki"]}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <Button size="sm" onClick={onBrowseAny}>
            <FolderOpen className="h-3.5 w-3.5" />
            {t.browseFiles}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onLoadSampleMarkdown("ar")}
          >
            <BookOpen className="h-3.5 w-3.5 text-[#D4AF37]" />
            {t.tryArabicSample}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onLoadSampleMarkdown("en")}
          >
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            {t.tryEnglishSample}
          </Button>
        </div>
      </div>
    </div>
  );
};
