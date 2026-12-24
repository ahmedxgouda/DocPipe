import React, { useMemo, useState } from "react";
import { CanvasDropOverlay } from "@/components/canvas/CanvasDropOverlay";
import { CanvasEmptyView } from "@/components/canvas/CanvasEmptyView";
import { CanvasLightboxDialog } from "@/components/canvas/CanvasLightboxDialog";
import { CanvasToolbar } from "@/components/canvas/CanvasToolbar";
import { MarkdownSplitView } from "@/components/canvas/MarkdownSplitView";
import { PagesGridView } from "@/components/canvas/PagesGridView";
import { PRESET_DEFINITIONS } from "@/constants/pipeline";
import type { CenterCanvasProps } from "@/interfaces/props/center-canvas-props";

export const CenterCanvas: React.FC<CenterCanvasProps> = ({
  preset,
  uiLocale,
  centerView,
  onCenterViewChange,
  markdownText,
  onMarkdownTextChange,
  markdownOpts,
  customCoverPreviewUrl,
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
  markdownSplitRatio,
  onMarkdownSplitRatioChange,
  onResetMarkdownSplitRatio,
  isResizingPanel,
  onResizingPanelChange,
}) => {
  const activeStages = new Set(PRESET_DEFINITIONS[preset].stages);
  const [lightboxId, setLightboxId] = useState<string | null>(null);

  const selectedCount = useMemo(
    () => items.filter((it) => it.selected).length,
    [items]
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

  return (
    <main
      className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-background"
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
      <CanvasDropOverlay visible={isDraggingOver} uiLocale={uiLocale} />

      <CanvasToolbar
        preset={preset}
        uiLocale={uiLocale}
        centerView={centerView}
        onCenterViewChange={onCenterViewChange}
        itemCount={items.length}
        includeToc={markdownOpts.includeToc}
        tocHeadingCount={tocHeadingCount}
        lastPdfResult={lastPdfResult}
        onContinueToImages={onContinueToImages}
        isRunning={isRunning}
      />

      {!hasContent ? (
        <CanvasEmptyView
          uiLocale={uiLocale}
          onBrowseAny={onBrowseAny}
          onLoadSampleMarkdown={onLoadSampleMarkdown}
        />
      ) : showSplitView ? (
        <MarkdownSplitView
          uiLocale={uiLocale}
          markdownText={markdownText}
          onMarkdownTextChange={onMarkdownTextChange}
          markdownOpts={markdownOpts}
          customCoverPreviewUrl={customCoverPreviewUrl}
          tocPages={tocPages}
          tocHeadingCount={tocHeadingCount}
          splitRatio={markdownSplitRatio}
          onSplitRatioChange={onMarkdownSplitRatioChange}
          onResetSplitRatio={onResetMarkdownSplitRatio}
          isResizingPanel={isResizingPanel}
          onResizingPanelChange={onResizingPanelChange}
        />
      ) : (
        <PagesGridView
          uiLocale={uiLocale}
          pdfMeta={pdfMeta}
          lastPdfResult={lastPdfResult}
          items={items}
          selectedCount={selectedCount}
          pendingSkeletonCount={pendingSkeletonCount}
          focusedIndex={focusedIndex}
          onFocusIndex={onFocusIndex}
          onOpenLightbox={setLightboxId}
          onToggleSelect={onToggleSelect}
          onSelectAll={onSelectAll}
          onInvertSelection={onInvertSelection}
          onRemoveItem={onRemoveItem}
          onClearItems={onClearItems}
          onTransformItem={onTransformItem}
          onTransformSelected={onTransformSelected}
          isRunning={isRunning}
        />
      )}

      <CanvasLightboxDialog
        item={lightboxItem}
        uiLocale={uiLocale}
        onClose={() => setLightboxId(null)}
        onTransformItem={onTransformItem}
        onToggleSelect={onToggleSelect}
      />
    </main>
  );
};
