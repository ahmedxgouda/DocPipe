import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CheckSquare,
  Columns2,
  Crop,
  Eye,
  EyeOff,
  FileCode2,
  FileText,
  FolderOpen,
  Grid2x2,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  RotateCw,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { PRESET_DEFINITIONS } from "@/constants/pipeline";
import { TRANSLATIONS } from "@/lib/i18n";
import { buildPreviewHtml, getPageSizeFactor } from "@/lib/markdown-preview";
import { getAssetImageUrl } from "@/lib/tauri-api";
import { cn, formatBytes } from "@/lib/utils";
import type { CanvasItem } from "@/types/canvas-item";
import type { CenterView } from "@/types/center-view";
import type { ImageTransformOp } from "@/types/image-transform-op";
import type { MarkdownOptions } from "@/types/markdown-options";
import type { MarkdownPdfResult } from "@/types/markdown-pdf-result";
import type { PdfMetadata } from "@/types/pdf-metadata";
import type { PipelinePreset } from "@/types/pipeline-preset";
import type { UiLocale } from "@/types/ui-locale";

interface CenterCanvasProps {
  preset: PipelinePreset;
  uiLocale: UiLocale;
  centerView: CenterView;
  onCenterViewChange: (view: CenterView) => void;
  markdownText: string;
  onMarkdownTextChange: (text: string) => void;
  markdownOpts: MarkdownOptions;
  tocPages?: number[];
  lastPdfResult: MarkdownPdfResult | null;
  onContinueToImages: () => void;
  pdfMeta: PdfMetadata | null;
  items: CanvasItem[];
  pendingSkeletonCount: number;
  focusedIndex: number;
  onFocusIndex: (idx: number) => void;
  onToggleSelect: (id: string) => void;
  onSelectAll: (selected: boolean) => void;
  onInvertSelection: () => void;
  onRemoveItem: (id: string) => void;
  onClearItems: () => void;
  onTransformItem: (id: string, op: ImageTransformOp) => void;
  onTransformSelected: (op: ImageTransformOp) => void;
  isDraggingOver: boolean;
  onFileDropBrowser: (files: FileList) => void;
  onBrowseAny: () => void;
  onLoadSampleMarkdown: (lang: "ar" | "en") => void;
  isRunning: boolean;
}

export const CenterCanvas: React.FC<CenterCanvasProps> = ({
  preset,
  uiLocale,
  centerView,
  onCenterViewChange,
  markdownText,
  onMarkdownTextChange,
  markdownOpts,
  tocPages,
  lastPdfResult,
  onContinueToImages,
  pdfMeta,
  items,
  pendingSkeletonCount,
  focusedIndex,
  onFocusIndex,
  onToggleSelect,
  onSelectAll,
  onInvertSelection,
  onRemoveItem,
  onClearItems,
  onTransformItem,
  onTransformSelected,
  isDraggingOver,
  onFileDropBrowser,
  onBrowseAny,
  onLoadSampleMarkdown,
  isRunning,
}) => {
  const t = TRANSLATIONS[uiLocale];
  const activeStages = new Set(PRESET_DEFINITIONS[preset].stages);
  const [gridCols, setGridCols] = useState<number>(3);
  const [lightboxId, setLightboxId] = useState<string | null>(null);

  const selectedCount = useMemo(
    () => items.filter((it) => it.selected).length,
    [items]
  );

  const previewHtml = useMemo(
    () => buildPreviewHtml(markdownText, markdownOpts, tocPages),
    [markdownText, markdownOpts, tocPages]
  );

  // Explicit layout key guarantees WebKitGTK / Tauri WebView repaints immediately on ANY layout change
  const tocPagesKey = markdownOpts.includeToc ? (tocPages?.join(",") ?? "") : "";
  const previewLayoutKey = `${markdownOpts.theme}-${markdownOpts.pageSize}-${markdownOpts.margins}-${markdownOpts.fontScale}-${markdownOpts.rtl}-${markdownOpts.includeCover}-${markdownOpts.includeToc}-${markdownOpts.dropFirstH1}-${markdownOpts.title}-${markdownOpts.description}-${tocPagesKey}`;

  const effectivePct = Math.round(
    getPageSizeFactor(markdownOpts.pageSize) *
      (markdownOpts.fontScale || 1) *
      100
  );

  const tocHeadingCount = useMemo(() => {
    const matches = markdownText.match(/^#{2,6}\s+.+$/gm);
    return matches ? matches.length : 0;
  }, [markdownText]);

  const lightboxItem = useMemo(
    () => items.find((i) => i.id === lightboxId) ?? null,
    [items, lightboxId]
  );

  const showSplitView =
    preset === "md-to-pdf" ||
    (preset === "full-flow" && centerView === "split");

  const hasContent =
    (activeStages.has("markdown") && markdownText.trim().length > 0) ||
    items.length > 0 ||
    pendingSkeletonCount > 0 ||
    pdfMeta !== null;

  const insertSnippet = (snippet: string) => {
    onMarkdownTextChange(markdownText.trimEnd() + "\n\n" + snippet + "\n");
  };

  const ContinueArrow = uiLocale === "ar" ? ArrowLeft : ArrowRight;

  return (
    <main
      className="relative flex flex-1 flex-col overflow-hidden bg-background"
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files?.length) {
          onFileDropBrowser(e.dataTransfer.files);
        }
      }}
    >
      {/* Smart File Drop Overlay */}
      {isDraggingOver && (
        <div className="pointer-events-none absolute inset-3 z-40 flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-primary bg-background/85 backdrop-blur-md">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 text-primary mb-3 shadow-lg shadow-primary/20">
            <Upload className="h-7 w-7" />
          </div>
          <p className="text-base font-semibold text-foreground">
            {t.dropAutoDetect}
          </p>
          <p className="mt-1 font-mono text-xs text-muted-foreground">
            {t.dropHint}
          </p>
        </div>
      )}

      {/* Top Sub-Toolbar inside Canvas */}
      {(preset === "full-flow" || lastPdfResult) && (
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
                  {items.length > 0 && (
                    <span className="ms-0.5 rounded bg-black/20 px-1 font-mono text-[10px]">
                      {items.length}
                    </span>
                  )}
                </button>
              </div>
            )}

            {preset === "md-to-pdf" && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <FileCode2 className="h-3.5 w-3.5 text-primary" />
                <span>{t.liveBookPreview}</span>
                {markdownOpts.includeToc && (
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
              <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981] shrink-0" />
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
      )}

      {/* ======================== EMPTY STATE ======================== */}
      {!hasContent ? (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <div className="max-w-lg w-full rounded-xl border border-dashed border-border bg-panel/60 p-8 transition-all duration-150 hover:border-primary/50">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/30 bg-primary/10 text-primary shadow-md shadow-primary/10">
              <Upload className="h-6 w-6" />
            </div>
            <h2 className="text-base font-semibold text-foreground">
              {t.emptyTitle}
            </h2>
            <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
              {t.emptyBody}
            </p>

            {/* File type badges */}
            <div className="mt-5 grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-border/80 bg-background/70 p-2.5">
                <FileCode2 className="mx-auto h-4 w-4 text-primary mb-1" />
                <div className="font-mono text-[11px] font-medium text-foreground">
                  .md
                </div>
                <div className="text-[10px] text-muted-foreground">
                  {t.presetLabels["full-flow"]}
                </div>
              </div>
              <div className="rounded-lg border border-border/80 bg-background/70 p-2.5">
                <FileText className="mx-auto h-4 w-4 text-[#10B981] mb-1" />
                <div className="font-mono text-[11px] font-medium text-foreground">
                  .pdf
                </div>
                <div className="text-[10px] text-muted-foreground">
                  {t.presetLabels["pdf-to-anki"]}
                </div>
              </div>
              <div className="rounded-lg border border-border/80 bg-background/70 p-2.5">
                <ImageIcon className="mx-auto h-4 w-4 text-[#F59E0B] mb-1" />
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
      ) : showSplitView ? (
        /* ======================== LIVE MD <-> PDF SPLIT VIEW ======================== */
        <div className="grid flex-1 grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x rtl:lg:divide-x-reverse divide-border overflow-hidden">
          {/* Left: Markdown / Obsidian Source Editor */}
          <div className="flex flex-col overflow-hidden bg-background">
            <div className="flex items-center justify-between border-b border-border/80 bg-panel/50 px-3 py-1.5">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[11px] font-medium text-foreground">
                  {t.mdSourceHeader}
                </span>
                <Badge variant="secondary" className="font-mono text-[10px]">
                  {t.obsidianReady}
                </Badge>
              </div>
              {/* Quick Obsidian Snippet Inserters */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    insertSnippet(
                      "> [!quran] سورة الإخلاص\n> قُلْ هُوَ اللَّهُ أَحَدٌ\n> اللَّهُ الصَّمَدُ"
                    )
                  }
                  className="rounded-md border border-border bg-elevated/80 px-1.5 py-0.5 font-mono text-[10px] text-[#D4AF37] hover:border-[#D4AF37]/60 transition-colors"
                >
                  + [!quran]
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertSnippet("> [!info] فائدة\n> أضف ==معلومة مهمة== هنا.")
                  }
                  className="rounded-md border border-border bg-elevated/80 px-1.5 py-0.5 font-mono text-[10px] text-primary hover:border-primary/60 transition-colors"
                >
                  + Callout
                </button>
              </div>
            </div>

            <textarea
              dir={markdownOpts.rtl ? "rtl" : "ltr"}
              value={markdownText}
              onChange={(e) => onMarkdownTextChange(e.target.value)}
              spellCheck={false}
              placeholder="Write or drop Obsidian Markdown here..."
              className="flex-1 w-full resize-none bg-transparent p-4 font-mono text-[13px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/50"
            />

            <div className="flex items-center justify-between border-t border-border/70 bg-panel/40 px-3 py-1 font-mono text-[10.5px] text-muted-foreground">
              <span>
                {markdownText.split("\n").length} lines ·{" "}
                {markdownText.trim().split(/\s+/).filter(Boolean).length} words
              </span>
              <span>
                {t.indexHeadingsBadge}: {tocHeadingCount}
              </span>
            </div>
          </div>

          {/* Right: Crisp Live Book / PDF Preview (re-mounts cleanly on layout changes!) */}
          <div className="flex flex-col overflow-hidden bg-background/80">
            <div className="flex items-center justify-between border-b border-border/80 bg-panel/50 px-3 py-1.5">
              <div className="flex items-center gap-1.5">
                <Eye className="h-3.5 w-3.5 text-primary" />
                <span className="font-mono text-[11px] font-medium text-foreground">
                  {t.livePdfPreviewHeader}
                </span>
              </div>
              <div className="flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
                <Badge variant="default" className="font-mono text-[10px] uppercase">
                  {markdownOpts.pageSize}
                </Badge>
                <Badge variant="secondary" className="font-mono text-[10px]">
                  {effectivePct}%
                </Badge>
                <span className="hidden xl:inline">{markdownOpts.theme}</span>
              </div>
            </div>
            <div className="flex-1 overflow-hidden p-2">
              <iframe
                key={previewLayoutKey}
                title="Markdown Live PDF Preview"
                srcDoc={previewHtml}
                className="h-full w-full rounded-xl border border-border bg-panel shadow-inner"
              />
            </div>
          </div>
        </div>
      ) : (
        /* ======================== RENDERED PAGES / IMAGES GRID ======================== */
        <div className="relative flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 pb-24">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {pdfMeta ? pdfMeta.fileName : t.importedImagesTitle}
                </h2>
                <Badge variant="default" className="font-mono">
                  {selectedCount} / {items.length} {t.selectedCount}
                </Badge>
                {(lastPdfResult?.frontMatterPages ??
                  pdfMeta?.frontMatterPages ??
                  0) > 0 && (
                  <Badge variant="warning" className="font-mono text-[10px]">
                    -
                    {lastPdfResult?.frontMatterPages ??
                      pdfMeta?.frontMatterPages}{" "}
                    Cover/Index
                  </Badge>
                )}
              </div>
              <span className="font-mono text-[10.5px] text-muted-foreground">
                {t.gridKeyHint}
              </span>
            </div>

            <div
              className="grid gap-3.5"
              style={{
                gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
              }}
            >
              {items.map((item, idx) => {
                const isFocused = idx === focusedIndex;
                return (
                  <div
                    key={item.id}
                    onClick={() => onFocusIndex(idx)}
                    onDoubleClick={() => setLightboxId(item.id)}
                    className={cn(
                      "group relative flex flex-col overflow-hidden rounded-xl border bg-panel transition-all duration-150 cursor-pointer",
                      item.selected
                        ? "border-primary/60 shadow-sm shadow-primary/10"
                        : "border-border opacity-55 hover:opacity-85",
                      isFocused &&
                        "ring-2 ring-primary ring-offset-2 ring-offset-background"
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
                          item.transforming && "opacity-40 scale-95"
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
                                setLightboxId(item.id);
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
              })}

              {Array.from({ length: pendingSkeletonCount }).map((_, i) => (
                <div
                  key={`skeleton-${i}`}
                  className="flex flex-col overflow-hidden rounded-xl border border-border bg-panel"
                >
                  <div className="aspect-[3/4] w-full skeleton-shimmer" />
                  <div className="flex items-center justify-between border-t border-border/80 px-2.5 py-2">
                    <div className="h-3 w-20 rounded skeleton-shimmer" />
                    <div className="h-3 w-12 rounded skeleton-shimmer" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Floating Translucent Action Bar */}
          {items.length > 0 && (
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

                <div className="hidden sm:flex items-center gap-2 px-1">
                  <Grid2x2 className="h-3.5 w-3.5 text-muted-foreground" />
                  <Slider
                    className="w-16"
                    value={[gridCols]}
                    min={2}
                    max={5}
                    step={1}
                    onValueChange={([v]) => setGridCols(v)}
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
          )}
        </div>
      )}

      {/* Full-Size Lightbox Preview Modal */}
      <Dialog
        open={lightboxItem !== null}
        onOpenChange={(open) => {
          if (!open) setLightboxId(null);
        }}
      >
        <DialogContent className="max-w-4xl">
          {lightboxItem && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 font-mono text-sm">
                  <span>{lightboxItem.name}</span>
                  <Badge variant="default" className="font-mono">
                    P.{String(lightboxItem.pageNumber).padStart(2, "0")}
                  </Badge>
                </DialogTitle>
                <DialogDescription className="font-mono">
                  {lightboxItem.width}×{lightboxItem.height}px ·{" "}
                  {lightboxItem.format.toUpperCase()} ·{" "}
                  {formatBytes(lightboxItem.sizeBytes)}
                </DialogDescription>
              </DialogHeader>
              <div className="flex max-h-[72vh] items-center justify-center overflow-auto rounded-xl border border-border bg-background p-3">
                <img
                  src={getAssetImageUrl(
                    lightboxItem.path,
                    lightboxItem.thumbnailDataUrl,
                    lightboxItem.revision ?? lightboxItem.sizeBytes
                  )}
                  alt={lightboxItem.name}
                  decoding="async"
                  onError={(e) => {
                    if (e.currentTarget.src !== lightboxItem.thumbnailDataUrl) {
                      e.currentTarget.src = lightboxItem.thumbnailDataUrl;
                    }
                  }}
                  className="max-h-[68vh] w-auto rounded-lg object-contain"
                />
              </div>
              <div className="flex items-center justify-between">
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      onTransformItem(lightboxItem.id, "rotate90-cw")
                    }
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    {t.rotate90}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      onTransformItem(lightboxItem.id, "auto-crop-margins")
                    }
                  >
                    <Crop className="h-3.5 w-3.5" />
                    {t.autoCrop}
                  </Button>
                </div>
                <Button
                  size="sm"
                  variant={lightboxItem.selected ? "outline" : "default"}
                  onClick={() => onToggleSelect(lightboxItem.id)}
                >
                  {lightboxItem.selected ? t.excludeCard : t.includeCard}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </main>
  );
};
