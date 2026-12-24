import React from "react";
import { CenterCanvas } from "@/components/CenterCanvas";
import { usePipeline } from "@/context/PipelineContext";

export const WorkbenchCanvas: React.FC = () => {
  const {
    preset,
    uiLocale,
    centerView,
    setCenterView,
    markdownText,
    setMarkdownText,
    markdownOpts,
    customCoverPreviewUrl,
    tocPages,
    lastPdfResult,
    continueToImages,
    pdfMeta,
    items,
    pendingSkeletonCount,
    focusedIndex,
    setFocusedIndex,
    toggleSelectItem,
    selectAllItems,
    invertItemSelection,
    removeItem,
    clearItems,
    transformItem,
    transformSelected,
    isDraggingOver,
    handleBrowserFileDrop,
    triggerFileBrowser,
    loadSampleMarkdown,
    isRunning,
    panelSizes,
    setMarkdownSplitRatio,
    resetMarkdownSplitRatio,
    isResizingPanel,
    setIsResizingPanel,
  } = usePipeline();

  return (
    <CenterCanvas
      preset={preset}
      uiLocale={uiLocale}
      centerView={centerView}
      onCenterViewChange={setCenterView}
      markdownText={markdownText}
      onMarkdownTextChange={setMarkdownText}
      markdownOpts={markdownOpts}
      customCoverPreviewUrl={customCoverPreviewUrl}
      tocPages={tocPages}
      lastPdfResult={lastPdfResult}
      onContinueToImages={continueToImages}
      pdfMeta={pdfMeta}
      items={items}
      pendingSkeletonCount={pendingSkeletonCount}
      focusedIndex={focusedIndex}
      onFocusIndex={setFocusedIndex}
      onToggleSelect={toggleSelectItem}
      onSelectAll={selectAllItems}
      onInvertSelection={invertItemSelection}
      onRemoveItem={removeItem}
      onClearItems={clearItems}
      onTransformItem={transformItem}
      onTransformSelected={transformSelected}
      isDraggingOver={isDraggingOver}
      onFileDropBrowser={handleBrowserFileDrop}
      onBrowseAny={() => triggerFileBrowser("any")}
      onLoadSampleMarkdown={loadSampleMarkdown}
      isRunning={isRunning}
      markdownSplitRatio={panelSizes.markdownSplitRatio}
      onMarkdownSplitRatioChange={setMarkdownSplitRatio}
      onResetMarkdownSplitRatio={resetMarkdownSplitRatio}
      isResizingPanel={isResizingPanel}
      onResizingPanelChange={setIsResizingPanel}
    />
  );
};
