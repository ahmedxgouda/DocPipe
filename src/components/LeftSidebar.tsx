import React, { useEffect, useState } from "react";
import {
  BookOpen,
  FileCode2,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Type,
  X,
} from "lucide-react";
import { CoverSettingsCard } from "@/components/CoverSettingsCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { PDF_THEMES, PRESET_DEFINITIONS } from "@/constants/pipeline";
import type { LeftSidebarProps } from "@/interfaces/props/left-sidebar-props";
import { TRANSLATIONS } from "@/lib/i18n";
import { getPageSizeFactor } from "@/lib/markdown-preview";
import { cn, formatBytes, validatePageRange } from "@/lib/utils";
import type { PageMargins } from "@/types/page-margins";
import type { PageSize } from "@/types/page-size";

const SectionHeader: React.FC<{
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  badge?: string;
}> = ({ icon: Icon, title, badge }) => (
  <div className="flex items-center justify-between mb-3">
    <div className="flex items-center gap-2">
      <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/12 text-primary">
        <Icon className="h-3.5 w-3.5" />
      </div>
      <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
        {title}
      </h3>
    </div>
    {badge && (
      <Badge variant="default" className="font-mono text-[10px]">
        {badge}
      </Badge>
    )}
  </div>
);

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  width,
  preset,
  uiLocale,
  markdownFilePath,
  markdownOpts,
  customCoverPreviewUrl,
  onMarkdownOptsChange,
  onBrowseMarkdown,
  onBrowseImagesDir,
  onBrowseCoverImage,
  onLoadSampleMarkdown,
  pdfMeta,
  pageRange,
  onPageRangeChange,
  onBrowsePdf,
  onRasterizeNow,
  imageOpts,
  onImageOptsChange,
  onBrowseImages,
  ankiOpts,
  onAnkiOptsChange,
  ankiMeta,
  ankiConnected,
  onRefreshAnki,
  onCreateDeck,
  isRunning,
}) => {
  const t = TRANSLATIONS[uiLocale];
  const activeStages = new Set(PRESET_DEFINITIONS[preset].stages);
  const [newTag, setNewTag] = useState("");
  const [newDeckName, setNewDeckName] = useState("");
  const [showNewDeckInput, setShowNewDeckInput] = useState(false);
  const [themeFilter, setThemeFilter] = useState<"all" | "en" | "ar">("all");
  const [titleDraft, setTitleDraft] = useState(markdownOpts.title);
  const [descriptionDraft, setDescriptionDraft] = useState(
    markdownOpts.description
  );

  useEffect(() => {
    setTitleDraft(markdownOpts.title);
  }, [markdownOpts.title]);

  useEffect(() => {
    setDescriptionDraft(markdownOpts.description);
  }, [markdownOpts.description]);

  const commitTitle = () => {
    if (titleDraft !== markdownOpts.title) {
      onMarkdownOptsChange({ ...markdownOpts, title: titleDraft });
    }
  };

  const commitDescription = () => {
    if (descriptionDraft !== markdownOpts.description) {
      onMarkdownOptsChange({ ...markdownOpts, description: descriptionDraft });
    }
  };

  const rangeCheck = validatePageRange(pageRange, pdfMeta?.pageCount ?? 0);
  const availableFields = ankiMeta.modelFields[ankiOpts.modelName] ?? [
    "Front",
    "Back",
  ];

  const effectiveScalePct = Math.round(
    getPageSizeFactor(markdownOpts.pageSize) *
      (markdownOpts.fontScale || 1) *
      100
  );

  const handleAddTag = () => {
    const cleaned = newTag.trim().replace(/\s+/g, "-");
    if (!cleaned || ankiOpts.tags.includes(cleaned)) {
      setNewTag("");
      return;
    }
    onAnkiOptsChange({ ...ankiOpts, tags: [...ankiOpts.tags, cleaned] });
    setNewTag("");
  };

  const handleRemoveTag = (tag: string) => {
    onAnkiOptsChange({
      ...ankiOpts,
      tags: ankiOpts.tags.filter((tg) => tg !== tag),
    });
  };

  const handleCreateDeckSubmit = async () => {
    const trimmed = newDeckName.trim();
    if (!trimmed) return;
    await onCreateDeck(trimmed);
    onAnkiOptsChange({ ...ankiOpts, deckName: trimmed });
    setNewDeckName("");
    setShowNewDeckInput(false);
  };

  return (
    <aside
      style={{ width: `${width}px` }}
      className="flex shrink-0 flex-col bg-panel overflow-y-auto"
    >
      <div className="flex flex-col divide-y divide-border/80">
        {/* ======================== STAGE 1: MARKDOWN ======================== */}
        {activeStages.has("markdown") && (
          <section className="p-4 space-y-3.5">
            <SectionHeader
              icon={FileCode2}
              title={t.secMarkdown}
              badge={markdownOpts.rtl ? "RTL" : "LTR"}
            />

            {/* Source File / Sample Actions */}
            <div className="space-y-2">
              <Button
                variant="secondary"
                size="sm"
                className="w-full justify-start gap-2 font-normal"
                onClick={onBrowseMarkdown}
                disabled={isRunning}
              >
                <FolderOpen className="h-3.5 w-3.5 text-primary shrink-0" />
                <span className="truncate font-mono text-[11px]">
                  {markdownFilePath
                    ? markdownFilePath.split(/[\\/]/).pop()
                    : t.openMd}
                </span>
              </Button>

              {/* Pasted Images Folder Picker */}
              <div className="space-y-1">
                <label className="text-[10.5px] font-medium text-muted-foreground">
                  {t.imagesDirLabel}
                </label>
                <div className="flex gap-1">
                  <Button
                    variant="outline"
                    size="xs"
                    className="flex-1 justify-start gap-1.5 font-normal overflow-hidden"
                    onClick={onBrowseImagesDir}
                    disabled={isRunning}
                    title={markdownOpts.imagesDir || t.imagesDirAuto}
                  >
                    <ImageIcon className="h-3 w-3 text-primary shrink-0" />
                    <span className="truncate font-mono text-[10.5px]">
                      {markdownOpts.imagesDir
                        ? markdownOpts.imagesDir.split(/[\\/]/).pop()
                        : t.imagesDirAuto}
                    </span>
                  </Button>
                  {markdownOpts.imagesDir && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 shrink-0"
                      onClick={() =>
                        onMarkdownOptsChange({ ...markdownOpts, imagesDir: null })
                      }
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => onLoadSampleMarkdown("ar")}
                  className="gap-1 text-[11px]"
                >
                  <BookOpen className="h-3 w-3 text-[#D4AF37]" />
                  {t.sampleAr}
                </Button>
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => onLoadSampleMarkdown("en")}
                  className="gap-1 text-[11px]"
                >
                  <Sparkles className="h-3 w-3 text-primary" />
                  {t.sampleEn}
                </Button>
              </div>
            </div>

            {/* Document Title & Cover Description */}
            <div className="space-y-2">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted-foreground">
                  {t.bookTitle}
                </label>
                <Input
                  dir={uiLocale === "ar" ? "rtl" : "ltr"}
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={commitTitle}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder={t.bookTitlePlaceholder}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted-foreground">
                  {t.coverDesc}
                </label>
                <Input
                  dir={uiLocale === "ar" ? "rtl" : "ltr"}
                  value={descriptionDraft}
                  onChange={(e) => setDescriptionDraft(e.target.value)}
                  onBlur={commitDescription}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder={t.coverDescPlaceholder}
                />
              </div>
            </div>

            {/* Built-in CSS / PDF Themes */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-medium text-muted-foreground">
                  {t.pdfTheme}
                </label>
                <div className="inline-flex rounded-md border border-border bg-background/60 p-0.5">
                  {(
                    [
                      ["all", t.themeFilterAll],
                      ["en", t.themeFilterEn],
                      ["ar", t.themeFilterAr],
                    ] as const
                  ).map(([filterKey, label]) => (
                    <button
                      key={filterKey}
                      type="button"
                      onClick={() => setThemeFilter(filterKey)}
                      className={cn(
                        "rounded px-1.5 py-0.5 text-[10px] transition-colors",
                        themeFilter === filterKey
                          ? "bg-primary text-primary-foreground font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="max-h-[290px] space-y-1.5 overflow-y-auto pe-1">
                {PDF_THEMES.filter((themeItem) =>
                  themeFilter === "all"
                    ? true
                    : themeFilter === "ar"
                      ? themeItem.isRtl
                      : !themeItem.isRtl
                ).map((themeItem) => {
                  const selected = markdownOpts.theme === themeItem.id;
                  return (
                    <button
                      key={themeItem.id}
                      type="button"
                      onClick={() =>
                        onMarkdownOptsChange({
                          ...markdownOpts,
                          theme: themeItem.id,
                          rtl: themeItem.isRtl,
                        })
                      }
                      className={cn(
                        "w-full rounded-xl border p-2.5 text-start transition-all duration-150",
                        selected
                          ? "border-primary bg-primary/10 shadow-sm shadow-primary/15"
                          : "border-border/80 bg-background/50 hover:border-border hover:bg-elevated/60"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-foreground">
                          {themeItem.name}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="flex items-center gap-0.5">
                            {themeItem.swatches.map((hex, i) => (
                              <span
                                key={i}
                                className="h-2.5 w-2.5 rounded-full border border-white/20"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </span>
                          <span
                            className={cn(
                              "rounded px-1.5 py-0.5 font-mono text-[9px]",
                              themeItem.isDark
                                ? "bg-indigo-500/20 text-indigo-300"
                                : themeItem.isRtl
                                  ? "bg-amber-500/15 text-amber-400"
                                  : "bg-elevated text-muted-foreground"
                            )}
                          >
                            {themeItem.badge}
                          </span>
                        </div>
                      </div>
                      <p className="mt-0.5 text-[10.5px] text-muted-foreground leading-snug">
                        {themeItem.subtitle}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Page Size & Margins */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-muted-foreground">
                  {t.pageSize}
                </label>
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-background/60 p-0.5">
                  {(["a5", "a4", "letter"] as PageSize[]).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() =>
                        onMarkdownOptsChange({ ...markdownOpts, pageSize: sz })
                      }
                      className={cn(
                        "rounded-md py-1 font-mono text-[10px] uppercase transition-colors",
                        markdownOpts.pageSize === sz
                          ? "bg-primary text-primary-foreground font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-muted-foreground">
                  {t.margins}
                </label>
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-background/60 p-0.5">
                  {(["compact", "normal", "wide"] as PageMargins[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() =>
                        onMarkdownOptsChange({ ...markdownOpts, margins: m })
                      }
                      className={cn(
                        "rounded-md py-1 text-[10px] transition-colors",
                        markdownOpts.margins === m
                          ? "bg-primary text-primary-foreground font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {m === "compact"
                        ? t.marginSm
                        : m === "normal"
                          ? t.marginMd
                          : t.marginLg}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Text Scale Control (Fixes small text on A4 / Letter!) */}
            <div className="rounded-xl border border-border/80 bg-background/50 p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11px] font-medium text-foreground">
                  <Type className="h-3.5 w-3.5 text-primary" />
                  {t.textScale}
                </span>
                <span className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[10.5px] text-primary">
                  {Math.round((markdownOpts.fontScale || 1) * 100)}%
                  {markdownOpts.pageSize !== "a5" && (
                    <span className="text-muted-foreground">
                      {" "}
                      (eff {effectiveScalePct}%)
                    </span>
                  )}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1 rounded-lg border border-border bg-panel/70 p-0.5">
                {[0.85, 1.0, 1.2, 1.4].map((sc) => {
                  const active = Math.abs((markdownOpts.fontScale || 1) - sc) < 0.02;
                  return (
                    <button
                      key={sc}
                      type="button"
                      onClick={() =>
                        onMarkdownOptsChange({ ...markdownOpts, fontScale: sc })
                      }
                      className={cn(
                        "rounded-md py-0.5 font-mono text-[10px] transition-colors",
                        active
                          ? "bg-primary text-primary-foreground font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {Math.round(sc * 100)}%
                    </button>
                  );
                })}
              </div>

              <Slider
                value={[Math.round((markdownOpts.fontScale || 1) * 100)]}
                min={75}
                max={175}
                step={5}
                onValueChange={([pct]) =>
                  onMarkdownOptsChange({
                    ...markdownOpts,
                    fontScale: pct / 100,
                  })
                }
              />
              <p className="text-[10px] text-muted-foreground leading-snug">
                {t.textScaleHint}
              </p>
            </div>

            {/* Book Structure & RTL Toggles */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-foreground">
                    {t.includeToc}
                  </div>
                  <div className="text-[10.5px] text-muted-foreground">
                    {t.includeTocSub}
                  </div>
                </div>
                <Switch
                  checked={markdownOpts.includeToc}
                  onCheckedChange={(includeToc) =>
                    onMarkdownOptsChange({ ...markdownOpts, includeToc })
                  }
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-foreground">
                    {t.includeCover}
                  </div>
                  <div className="text-[10.5px] text-muted-foreground">
                    {t.includeCoverSub}
                  </div>
                </div>
                <Switch
                  checked={markdownOpts.includeCover}
                  onCheckedChange={(includeCover) =>
                    onMarkdownOptsChange({ ...markdownOpts, includeCover })
                  }
                />
              </div>

              {markdownOpts.includeCover && (
                <CoverSettingsCard
                  uiLocale={uiLocale}
                  markdownOpts={markdownOpts}
                  customCoverPreviewUrl={customCoverPreviewUrl}
                  onMarkdownOptsChange={onMarkdownOptsChange}
                  onBrowseCoverImage={onBrowseCoverImage}
                  isRunning={isRunning}
                />
              )}

              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-foreground">
                    {t.rtlDirection}
                  </div>
                  <div className="text-[10.5px] text-muted-foreground">
                    {t.rtlDirectionSub}
                  </div>
                </div>
                <Switch
                  checked={markdownOpts.rtl}
                  onCheckedChange={(rtl) =>
                    onMarkdownOptsChange({ ...markdownOpts, rtl })
                  }
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-foreground">
                    {t.omitH1}
                  </div>
                  <div className="text-[10.5px] text-muted-foreground">
                    {t.omitH1Sub}
                  </div>
                </div>
                <Switch
                  checked={markdownOpts.dropFirstH1}
                  onCheckedChange={(dropFirstH1) =>
                    onMarkdownOptsChange({ ...markdownOpts, dropFirstH1 })
                  }
                />
              </div>
            </div>
          </section>
        )}

        {/* ======================== STAGE 2: PDF ======================== */}
        {activeStages.has("pdf") && (
          <section className="p-4 space-y-3">
            <SectionHeader
              icon={FileText}
              title={t.secPdf}
              badge={pdfMeta ? `${pdfMeta.pageCount} pg` : undefined}
            />

            {preset === "pdf-to-anki" ? (
              <button
                type="button"
                onClick={onBrowsePdf}
                disabled={isRunning}
                className="flex w-full items-center gap-2.5 rounded-xl border border-dashed border-border bg-background/50 p-3 text-start transition-all duration-150 hover:border-primary/60 hover:bg-primary/[0.04]"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-mono text-xs text-foreground">
                    {pdfMeta ? pdfMeta.fileName : t.dropPdf}
                  </div>
                  <div className="font-mono text-[10.5px] text-muted-foreground">
                    {pdfMeta
                      ? `${pdfMeta.pageCount} ${t.pagesUnit} · ${formatBytes(pdfMeta.fileSizeBytes)}`
                      : t.clickSelectPdf}
                  </div>
                </div>
              </button>
            ) : (
              <div className="rounded-xl border border-border/80 bg-background/50 px-3 py-2 text-[11px] text-muted-foreground">
                {pdfMeta ? (
                  <div className="flex items-center justify-between gap-2 font-mono">
                    <span className="truncate text-foreground">
                      {pdfMeta.fileName}
                    </span>
                    <Badge variant="success">{pdfMeta.pageCount}p</Badge>
                  </div>
                ) : (
                  t.pdfAutoFromMd
                )}
              </div>
            )}

            {/* Page Range Selector */}
            {activeStages.has("images") && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    {t.pageRange}
                  </label>
                  {pdfMeta && rangeCheck.valid && (
                    <span className="font-mono text-[10px] text-primary">
                      {rangeCheck.pages.length} {t.selectedCount}
                    </span>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <Input
                    dir="ltr"
                    className={cn(
                      "font-mono text-xs",
                      !rangeCheck.valid &&
                        "border-destructive focus-visible:ring-destructive"
                    )}
                    value={pageRange}
                    onChange={(e) => onPageRangeChange(e.target.value)}
                    placeholder={t.pageRangePlaceholder}
                  />
                  {pdfMeta && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={isRunning || !rangeCheck.valid}
                      onClick={onRasterizeNow}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
                {!rangeCheck.valid && (
                  <p className="text-[10.5px] text-destructive">
                    {rangeCheck.error}
                  </p>
                )}
              </div>
            )}
          </section>
        )}

        {/* ======================== STAGE 3: IMAGES ======================== */}
        {activeStages.has("images") && (
          <section className="p-4 space-y-3.5">
            <SectionHeader
              icon={ImageIcon}
              title={t.secImages}
              badge={`${imageOpts.dpi} DPI`}
            />

            {preset === "images-to-anki" && (
              <Button
                variant="secondary"
                size="sm"
                className="w-full justify-center gap-2"
                onClick={onBrowseImages}
                disabled={isRunning}
              >
                <FolderOpen className="h-3.5 w-3.5 text-primary" />
                {t.importImages}
              </Button>
            )}

            {/* DPI Quick Pills + Slider */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-medium text-muted-foreground">
                  {t.dpiLabel}
                </label>
                <span className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[10.5px] text-primary">
                  {imageOpts.dpi} DPI
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-background/60 p-0.5">
                {[150, 200, 300].map((dpi) => (
                  <button
                    key={dpi}
                    type="button"
                    onClick={() => onImageOptsChange({ ...imageOpts, dpi })}
                    className={cn(
                      "rounded-md py-1 font-mono text-[11px] transition-colors",
                      imageOpts.dpi === dpi
                        ? "bg-primary text-primary-foreground font-semibold"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {dpi}
                  </button>
                ))}
              </div>
              <Slider
                value={[imageOpts.dpi]}
                min={100}
                max={350}
                step={25}
                onValueChange={([dpi]) =>
                  onImageOptsChange({ ...imageOpts, dpi })
                }
              />
            </div>

            {/* Format Toggle */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-muted-foreground">
                {t.outputFormat}
              </label>
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-background/60 p-0.5">
                {(["png", "webp"] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() =>
                      onImageOptsChange({ ...imageOpts, format: fmt })
                    }
                    className={cn(
                      "rounded-md py-1 font-mono text-xs uppercase transition-colors",
                      imageOpts.format === fmt
                        ? "bg-primary text-primary-foreground font-semibold"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Resize & Compress */}
            <div className="space-y-2.5 pt-0.5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-foreground">
                  {t.resizeMaxWidth}
                </span>
                <Switch
                  checked={imageOpts.resizeEnabled}
                  onCheckedChange={(resizeEnabled) =>
                    onImageOptsChange({ ...imageOpts, resizeEnabled })
                  }
                />
              </div>
              {imageOpts.resizeEnabled && (
                <div className="space-y-1.5 rounded-lg border border-border/80 bg-background/50 p-2.5">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-muted-foreground">{t.maxWidth}</span>
                    <span className="font-mono text-foreground">
                      {imageOpts.maxWidth}px
                    </span>
                  </div>
                  <Slider
                    value={[imageOpts.maxWidth]}
                    min={800}
                    max={2400}
                    step={100}
                    onValueChange={([maxWidth]) =>
                      onImageOptsChange({ ...imageOpts, maxWidth })
                    }
                  />
                </div>
              )}

              <div className="flex items-center justify-between">
                <span className="text-xs text-foreground">
                  {t.compressOutput}
                </span>
                <Switch
                  checked={imageOpts.compressEnabled}
                  onCheckedChange={(compressEnabled) =>
                    onImageOptsChange({ ...imageOpts, compressEnabled })
                  }
                />
              </div>
              {imageOpts.compressEnabled && (
                <div className="space-y-1.5 rounded-lg border border-border/80 bg-background/50 p-2.5">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-muted-foreground">{t.quality}</span>
                    <span className="font-mono text-foreground">
                      {imageOpts.quality}%
                    </span>
                  </div>
                  <Slider
                    value={[imageOpts.quality]}
                    min={50}
                    max={100}
                    step={5}
                    onValueChange={([quality]) =>
                      onImageOptsChange({ ...imageOpts, quality })
                    }
                  />
                </div>
              )}
            </div>
          </section>
        )}

        {/* ======================== STAGE 4: ANKI ======================== */}
        {activeStages.has("anki") && (
          <section className="p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <SectionHeader icon={Layers} title={t.secAnki} />
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 -mt-3"
                onClick={onRefreshAnki}
              >
                <RefreshCw className="h-3 w-3" />
              </Button>
            </div>

            {/* Deck Dropdown + Create New Deck */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-medium text-muted-foreground">
                  {t.targetDeck}
                </label>
                <button
                  type="button"
                  onClick={() => setShowNewDeckInput((v) => !v)}
                  className="flex items-center gap-0.5 text-[10.5px] text-primary hover:underline"
                >
                  <Plus className="h-3 w-3" />
                  {t.newDeck}
                </button>
              </div>

              {showNewDeckInput ? (
                <div className="flex gap-1.5">
                  <Input
                    dir="auto"
                    className="font-mono text-xs"
                    placeholder="Parent::Subdeck"
                    value={newDeckName}
                    onChange={(e) => setNewDeckName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleCreateDeckSubmit();
                    }}
                  />
                  <Button size="sm" onClick={handleCreateDeckSubmit}>
                    {t.addBtn}
                  </Button>
                </div>
              ) : (
                <Select
                  value={ankiOpts.deckName}
                  onValueChange={(deckName) =>
                    onAnkiOptsChange({ ...ankiOpts, deckName })
                  }
                >
                  <SelectTrigger className="font-mono text-xs">
                    <SelectValue placeholder={t.targetDeck} />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from(
                      new Set([ankiOpts.deckName, ...ankiMeta.decks])
                    ).map((deck) => (
                      <SelectItem
                        key={deck}
                        value={deck}
                        className="font-mono text-xs"
                      >
                        {deck}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {!ankiConnected && (
                <p className="text-[10.5px] text-[#F59E0B]">
                  {t.offlineApkgHint}
                </p>
              )}
            </div>

            {/* Note Type Dropdown */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-muted-foreground">
                {t.noteType}
              </label>
              <Select
                value={ankiOpts.modelName}
                onValueChange={(modelName) => {
                  const fields = ankiMeta.modelFields[modelName] ?? [
                    "Front",
                    "Back",
                  ];
                  onAnkiOptsChange({
                    ...ankiOpts,
                    modelName,
                    fieldMapping: {
                      imageField: fields[0] ?? "Front",
                      promptField: fields[1] ?? fields[0] ?? "Back",
                      extraField: fields[2] ?? null,
                    },
                  });
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t.noteType} />
                </SelectTrigger>
                <SelectContent>
                  {Array.from(
                    new Set([ankiOpts.modelName, ...ankiMeta.models])
                  ).map((model) => (
                    <SelectItem key={model} value={model}>
                      {model}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Field Mapping */}
            <div className="rounded-xl border border-border/80 bg-background/50 p-2.5 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <SlidersHorizontal className="h-3 w-3 text-primary" />
                {t.fieldMapping}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">
                    {t.imageTo}
                  </span>
                  <Select
                    value={ankiOpts.fieldMapping.imageField}
                    onValueChange={(imageField) =>
                      onAnkiOptsChange({
                        ...ankiOpts,
                        fieldMapping: { ...ankiOpts.fieldMapping, imageField },
                      })
                    }
                  >
                    <SelectTrigger className="h-7 text-[11px] font-mono">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {availableFields.map((f) => (
                        <SelectItem key={f} value={f} className="font-mono">
                          {f}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">
                    {t.promptTo}
                  </span>
                  <Select
                    value={ankiOpts.fieldMapping.promptField}
                    onValueChange={(promptField) =>
                      onAnkiOptsChange({
                        ...ankiOpts,
                        fieldMapping: { ...ankiOpts.fieldMapping, promptField },
                      })
                    }
                  >
                    <SelectTrigger className="h-7 text-[11px] font-mono">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {availableFields.map((f) => (
                        <SelectItem key={f} value={f} className="font-mono">
                          {f}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {/* Tags Input */}
            <div className="space-y-1.5">
              <label className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                <Tag className="h-3 w-3" />
                {t.tags}
              </label>
              <div className="flex flex-wrap gap-1.5 mb-1.5">
                {ankiOpts.tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/12 px-2 py-0.5 font-mono text-[10.5px] text-primary"
                  >
                    {tag}
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      className="hover:text-foreground"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-1.5">
                <Input
                  className="font-mono text-xs"
                  placeholder={t.addTagPlaceholder}
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddTag();
                    }
                  }}
                />
                <Button variant="secondary" size="sm" onClick={handleAddTag}>
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            {/* Duplicate Protection Marker */}
            <div className="flex items-center justify-between pt-1">
              <div>
                <div className="text-xs font-medium text-foreground">
                  {t.dedupeGuard}
                </div>
                <div className="text-[10.5px] text-muted-foreground">
                  {t.dedupeGuardSub}
                </div>
              </div>
              <Switch
                checked={ankiOpts.embedDedupeMarker}
                onCheckedChange={(embedDedupeMarker) =>
                  onAnkiOptsChange({ ...ankiOpts, embedDedupeMarker })
                }
              />
            </div>
          </section>
        )}
      </div>
    </aside>
  );
};
