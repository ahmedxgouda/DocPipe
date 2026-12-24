import React, { useEffect, useMemo, useRef, useState } from "react";
import { Eye } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ResizeHandle } from "@/components/ui/resize-handle";
import type { MarkdownSplitViewProps } from "@/interfaces/props/markdown-split-view-props";
import { TRANSLATIONS } from "@/lib/i18n";
import { buildPreviewHtml, getPageSizeFactor } from "@/lib/markdown-preview";
import { cn } from "@/lib/utils";

export const MarkdownSplitView: React.FC<MarkdownSplitViewProps> = ({
  uiLocale,
  markdownText,
  onMarkdownTextChange,
  markdownOpts,
  customCoverPreviewUrl,
  tocPages,
  tocHeadingCount,
  splitRatio,
  onSplitRatioChange,
  onResetSplitRatio,
  isResizingPanel,
  onResizingPanelChange,
}) => {
  const t = TRANSLATIONS[uiLocale];
  const splitRef = useRef<HTMLDivElement>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [isHorizontal, setIsHorizontal] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(min-width: 1024px)").matches
      : true
  );

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = (e: MediaQueryListEvent) => setIsHorizontal(e.matches);
    setIsHorizontal(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
    };
  }, []);

  const previewHtml = useMemo(
    () =>
      buildPreviewHtml(
        markdownText,
        markdownOpts,
        tocPages,
        customCoverPreviewUrl
      ),
    [markdownText, markdownOpts, tocPages, customCoverPreviewUrl]
  );

  // Explicit layout key guarantees WebKitGTK / Tauri WebView repaints immediately on ANY layout change
  const tocPagesKey = markdownOpts.includeToc
    ? (tocPages?.join(",") ?? "")
    : "";
  const coverKey = `${markdownOpts.includeCover}-${markdownOpts.customCoverImage ?? ""}-${markdownOpts.customCoverFit}-${markdownOpts.customCoverOverlayText}-${customCoverPreviewUrl ? customCoverPreviewUrl.length : 0}`;
  const previewLayoutKey = `${markdownOpts.theme}-${markdownOpts.pageSize}-${markdownOpts.margins}-${markdownOpts.fontScale}-${markdownOpts.rtl}-${coverKey}-${markdownOpts.includeToc}-${markdownOpts.dropFirstH1}-${markdownOpts.title}-${markdownOpts.description}-${tocPagesKey}`;

  const effectivePct = Math.round(
    getPageSizeFactor(markdownOpts.pageSize) *
      (markdownOpts.fontScale || 1) *
      100
  );

  const insertSnippet = (snippet: string) => {
    onMarkdownTextChange(markdownText.trimEnd() + "\n\n" + snippet + "\n");
  };

  const beginSplitResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    cleanupRef.current?.();

    const rect = splitRef.current?.getBoundingClientRect();
    if (!rect) return;
    const totalPx = isHorizontal ? rect.width : rect.height;
    if (totalPx <= 0) return;

    const startX = e.clientX;
    const startY = e.clientY;
    const startRatio = splitRatio;
    const dirSign = uiLocale === "ar" ? -1 : 1;

    setIsDraggingSplit(true);
    onResizingPanelChange(true);

    const onPointerMove = (moveEvent: PointerEvent) => {
      const delta = isHorizontal
        ? (moveEvent.clientX - startX) * dirSign
        : moveEvent.clientY - startY;
      onSplitRatioChange(startRatio + delta / totalPx);
    };

    const stopResize = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", stopResize);
      window.removeEventListener("pointercancel", stopResize);
      cleanupRef.current = null;
      setIsDraggingSplit(false);
      onResizingPanelChange(false);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", stopResize);
    window.addEventListener("pointercancel", stopResize);
    cleanupRef.current = stopResize;
  };

  const dirSign = uiLocale === "ar" ? -1 : 1;

  return (
    <div
      ref={splitRef}
      className={cn(
        "flex flex-1 min-h-0 min-w-0 overflow-hidden",
        isHorizontal ? "flex-row" : "flex-col"
      )}
    >
      {/* Pane 1: Markdown / Obsidian Source Editor */}
      <div
        style={{ flexBasis: `${(splitRatio * 100).toFixed(2)}%` }}
        className="flex min-h-0 min-w-0 shrink-0 grow-0 flex-col overflow-hidden bg-background"
      >
        <div className="flex items-center justify-between border-b border-border/80 bg-panel/50 px-3 py-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="truncate font-mono text-[11px] font-medium text-foreground">
              {t.mdSourceHeader}
            </span>
            <Badge variant="secondary" className="shrink-0 font-mono text-[10px]">
              {t.obsidianReady}
            </Badge>
          </div>

          {/* Quick Obsidian Snippet Inserters */}
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() =>
                insertSnippet(
                  "> [!quran] سورة الإخلاص\n> قُلْ هُوَ اللَّهُ أَحَدٌ\n> اللَّهُ الصَّمَدُ"
                )
              }
              className="rounded-md border border-border bg-elevated/80 px-1.5 py-0.5 font-mono text-[10px] text-[#D4AF37] transition-colors hover:border-[#D4AF37]/60"
            >
              + [!quran]
            </button>
            <button
              type="button"
              onClick={() =>
                insertSnippet("> [!info] فائدة\n> أضف ==معلومة مهمة== هنا.")
              }
              className="rounded-md border border-border bg-elevated/80 px-1.5 py-0.5 font-mono text-[10px] text-primary transition-colors hover:border-primary/60"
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
          placeholder={t.mdEditorPlaceholder}
          className="w-full flex-1 resize-none bg-transparent p-4 font-mono text-[13px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/50"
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

      {/* Draggable Split Resize Handle */}
      <ResizeHandle
        orientation={isHorizontal ? "horizontal" : "vertical"}
        label={t.resizeSplitHandle}
        resetHint={t.resizeSplitHandle}
        isActive={isDraggingSplit}
        onResizeStart={beginSplitResize}
        onReset={onResetSplitRatio}
        onStep={(delta) =>
          onSplitRatioChange(
            splitRatio + delta * 0.04 * (isHorizontal ? dirSign : 1)
          )
        }
      />

      {/* Pane 2: Crisp Live Book / PDF Preview (re-mounts cleanly on layout changes!) */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background/80">
        <div className="flex items-center justify-between border-b border-border/80 bg-panel/50 px-3 py-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <Eye className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span className="truncate font-mono text-[11px] font-medium text-foreground">
              {t.livePdfPreviewHeader}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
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
            className={cn(
              "h-full w-full rounded-xl border border-border bg-panel shadow-inner",
              isResizingPanel && "pointer-events-none"
            )}
          />
        </div>
      </div>
    </div>
  );
};
