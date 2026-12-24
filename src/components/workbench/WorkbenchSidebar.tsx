import React from "react";
import { LeftSidebar } from "@/components/LeftSidebar";
import { usePipeline } from "@/context/PipelineContext";

export const WorkbenchSidebar: React.FC = () => {
  const {
    panelSizes,
    preset,
    uiLocale,
    markdownFilePath,
    markdownOpts,
    customCoverPreviewUrl,
    setMarkdownOpts,
    triggerFileBrowser,
    browseImagesDir,
    browseCoverImage,
    loadSampleMarkdown,
    pdfMeta,
    pageRange,
    setPageRange,
    rasterizeNow,
    imageOpts,
    setImageOpts,
    ankiOpts,
    setAnkiOpts,
    ankiMeta,
    ankiStatus,
    refreshAnki,
    createDeck,
    isRunning,
  } = usePipeline();

  return (
    <LeftSidebar
      width={panelSizes.leftSidebarWidth}
      preset={preset}
      uiLocale={uiLocale}
      markdownFilePath={markdownFilePath}
      markdownOpts={markdownOpts}
      customCoverPreviewUrl={customCoverPreviewUrl}
      onMarkdownOptsChange={setMarkdownOpts}
      onBrowseMarkdown={() => triggerFileBrowser("markdown")}
      onBrowseImagesDir={browseImagesDir}
      onBrowseCoverImage={browseCoverImage}
      onLoadSampleMarkdown={loadSampleMarkdown}
      pdfMeta={pdfMeta}
      pageRange={pageRange}
      onPageRangeChange={setPageRange}
      onBrowsePdf={() => triggerFileBrowser("pdf")}
      onRasterizeNow={rasterizeNow}
      imageOpts={imageOpts}
      onImageOptsChange={setImageOpts}
      onBrowseImages={() => triggerFileBrowser("images")}
      ankiOpts={ankiOpts}
      onAnkiOptsChange={setAnkiOpts}
      ankiMeta={ankiMeta}
      ankiConnected={ankiStatus.connected}
      onRefreshAnki={refreshAnki}
      onCreateDeck={createDeck}
      isRunning={isRunning}
    />
  );
};
