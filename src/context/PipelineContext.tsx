import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import { useAnkiConnection } from "@/hooks/useAnkiConnection";
import { useAppUpdater } from "@/hooks/useAppUpdater";
import { useCanvasItems } from "@/hooks/useCanvasItems";
import { useCustomCoverPreview } from "@/hooks/useCustomCoverPreview";
import { useFileIngestion } from "@/hooks/useFileIngestion";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { useMarkdownLayout } from "@/hooks/useMarkdownLayout";
import { usePanelLayout } from "@/hooks/usePanelLayout";
import { usePipelineActions } from "@/hooks/usePipelineActions";
import { usePipelineExecution } from "@/hooks/usePipelineExecution";
import { useUserPreferences } from "@/hooks/useUserPreferences";
import type { MarkdownPdfResult } from "@/interfaces/markdown-pdf-result";
import type { PdfMetadata } from "@/interfaces/pdf-metadata";
import type { PipelineContextValue } from "@/interfaces/pipeline-context-value";
import type { CenterView } from "@/types/center-view";
import type { PipelinePreset } from "@/types/pipeline-preset";

const PipelineContext = createContext<PipelineContextValue | null>(null);

export const PipelineProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const prefs = useUserPreferences();
  const anki = useAnkiConnection(prefs.ankiUrl);
  const updater = useAppUpdater();
  const execution = usePipelineExecution(prefs.uiLocale);
  const panelLayout = usePanelLayout();

  // Workspace document state
  const [centerView, setCenterView] = useState<CenterView>("split");
  const [markdownText, setMarkdownText] = useState<string>("");
  const [markdownFilePath, setMarkdownFilePath] = useState<string | null>(null);
  const [lastPdfResult, setLastPdfResult] = useState<MarkdownPdfResult | null>(
    null
  );
  const [pdfMeta, setPdfMeta] = useState<PdfMetadata | null>(null);
  const [pageRange, setPageRange] = useState<string>("");

  // UI overlay & dialog state
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [missingImages, setMissingImages] = useState<string[]>([]);
  const [missingDialogOpen, setMissingDialogOpenState] = useState(false);
  const [pendingExportAfterImages, setPendingExportAfterImages] =
    useState(false);

  const onMissingImagesDetected = useCallback(
    (missing: string[], pendingExport: boolean) => {
      setMissingImages(missing);
      setPendingExportAfterImages(pendingExport);
      setMissingDialogOpenState(true);
    },
    []
  );

  const setMissingDialogOpen = useCallback((open: boolean) => {
    setMissingDialogOpenState(open);
    if (!open) setPendingExportAfterImages(false);
  }, []);

  const canvas = useCanvasItems({
    activeRunRef: execution.activeRunRef,
    beginPipelineRun: execution.beginPipelineRun,
    endPipelineRun: execution.endPipelineRun,
    handlePipelineError: execution.handlePipelineError,
    notify: execution.notify,
    setProgress: execution.setProgress,
    setStatusBanner: execution.setStatusBanner,
  });

  const { setItems } = canvas;
  const clearItems = useCallback(() => {
    setItems([]);
    setPdfMeta(null);
  }, [setItems]);

  const actions = usePipelineActions({
    preset: prefs.preset,
    setPreset: prefs.setPreset,
    centerView,
    setCenterView,
    markdownText,
    markdownOpts: prefs.markdownOpts,
    imageOpts: prefs.imageOpts,
    ankiOpts: prefs.ankiOpts,
    ankiUrl: prefs.ankiUrl,
    ankiStatus: anki.ankiStatus,
    pdfMeta,
    setPdfMeta,
    pageRange,
    setPageRange,
    lastPdfResult,
    setLastPdfResult,
    items: canvas.items,
    setItems: canvas.setItems,
    setPendingSkeletonCount: execution.setPendingSkeletonCount,
    setFocusedIndex: canvas.setFocusedIndex,
    isRunning: execution.isRunning,
    activeRunRef: execution.activeRunRef,
    beginPipelineRun: execution.beginPipelineRun,
    endPipelineRun: execution.endPipelineRun,
    handlePipelineError: execution.handlePipelineError,
    notify: execution.notify,
    setProgress: execution.setProgress,
    setCompletedStages: execution.setCompletedStages,
    markStageCompleted: execution.markStageCompleted,
    setStatusBanner: execution.setStatusBanner,
    onMissingImagesDetected,
  });

  const ingestion = useFileIngestion({
    preset: prefs.preset,
    setPreset: prefs.setPreset,
    activeStages: prefs.activeStages,
    themeMode: prefs.themeMode,
    uiLocale: prefs.uiLocale,
    markdownText,
    setMarkdownText,
    setMarkdownFilePath,
    markdownOpts: prefs.markdownOpts,
    setMarkdownOpts: prefs.setMarkdownOpts,
    setLastPdfResult,
    setCenterView,
    setPdfMeta,
    setPageRange,
    items: canvas.items,
    setItems: canvas.setItems,
    setPendingSkeletonCount: execution.setPendingSkeletonCount,
    activeRunRef: execution.activeRunRef,
    beginPipelineRun: execution.beginPipelineRun,
    endPipelineRun: execution.endPipelineRun,
    handlePipelineError: execution.handlePipelineError,
    notify: execution.notify,
    setProgress: execution.setProgress,
    markStageCompleted: execution.markStageCompleted,
    setStatusBanner: execution.setStatusBanner,
    runRasterizePdf: actions.runRasterizePdf,
    missingDialogOpen,
    setMissingDialogOpen: setMissingDialogOpenState,
    setMissingImages,
    pendingExportAfterImages,
    setPendingExportAfterImages,
    onMissingImagesDetected,
    executePrimaryAction: actions.executePrimaryAction,
  });

  const { estimatedMdPages, tocPages } = useMarkdownLayout(
    prefs.activeStages.has("markdown"),
    markdownText,
    prefs.markdownOpts
  );

  const customCoverPreviewUrl = useCustomCoverPreview(
    prefs.markdownOpts.customCoverImage
  );

  const { setPreset } = prefs;
  const selectPreset = useCallback(
    (next: PipelinePreset) => {
      setPreset(next);
      if (next === "md-to-pdf") setCenterView("split");
      if (next === "pdf-to-anki" || next === "images-to-anki") {
        setCenterView("grid");
      }
    },
    [setPreset]
  );

  const { executePrimaryAction } = actions;
  const continueExportWithoutMissingImages = useCallback(() => {
    setMissingDialogOpenState(false);
    if (pendingExportAfterImages) {
      setPendingExportAfterImages(false);
      void executePrimaryAction(undefined, true);
    }
  }, [executePrimaryAction, pendingExportAfterImages]);

  const toggleShortcuts = useCallback(() => {
    setShortcutsOpen((v) => !v);
  }, []);

  useKeyboardShortcuts({
    isRunning: execution.isRunning,
    shortcutsOpen,
    missingDialogOpen,
    items: canvas.items,
    focusedIndex: canvas.focusedIndex,
    onRunPrimaryAction: actions.handleRunPrimaryAction,
    onCancelPipeline: execution.cancelActiveRun,
    onToggleShortcuts: toggleShortcuts,
    onSelectPreset: prefs.setPreset,
    onToggleSelectItem: canvas.toggleSelect,
    onFocusIndex: canvas.setFocusedIndex,
  });

  const canRun = useMemo(() => {
    if (prefs.preset === "md-to-pdf") return markdownText.trim().length > 0;
    if (prefs.preset === "full-flow") {
      return markdownText.trim().length > 0 || canvas.selectedCardCount > 0;
    }
    return canvas.selectedCardCount > 0;
  }, [canvas.selectedCardCount, markdownText, prefs.preset]);

  const excludedFrontMatterPages =
    lastPdfResult?.frontMatterPages ?? pdfMeta?.frontMatterPages ?? 0;

  const value: PipelineContextValue = {
    preset: prefs.preset,
    selectPreset,
    activeStages: prefs.activeStages,
    themeMode: prefs.themeMode,
    toggleTheme: prefs.toggleTheme,
    uiLocale: prefs.uiLocale,
    toggleLocale: prefs.toggleLocale,
    markdownOpts: prefs.markdownOpts,
    setMarkdownOpts: prefs.setMarkdownOpts,
    imageOpts: prefs.imageOpts,
    setImageOpts: prefs.setImageOpts,
    ankiOpts: prefs.ankiOpts,
    setAnkiOpts: prefs.setAnkiOpts,
    centerView,
    setCenterView,
    markdownText,
    setMarkdownText,
    markdownFilePath,
    customCoverPreviewUrl,
    lastPdfResult,
    tocPages,
    estimatedMdPages,
    pdfMeta,
    pageRange,
    setPageRange,
    items: canvas.items,
    pendingSkeletonCount: execution.pendingSkeletonCount,
    focusedIndex: canvas.focusedIndex,
    setFocusedIndex: canvas.setFocusedIndex,
    selectedCardCount: canvas.selectedCardCount,
    excludedFrontMatterPages,
    ankiStatus: anki.ankiStatus,
    ankiMeta: anki.ankiMeta,
    refreshAnki: anki.refreshAnki,
    createDeck: anki.createDeck,
    isRunning: execution.isRunning,
    isCancelling: execution.isCancelling,
    canRun,
    progress: execution.progress,
    completedStages: execution.completedStages,
    statusBanner: execution.statusBanner,
    runPrimaryAction: actions.handleRunPrimaryAction,
    continueExportWithoutMissingImages,
    cancelPipeline: execution.cancelActiveRun,
    rasterizeNow: actions.handleRasterizeNow,
    continueToImages: actions.handleContinueToImages,
    toggleSelectItem: canvas.toggleSelect,
    selectAllItems: canvas.selectAll,
    invertItemSelection: canvas.invertSelection,
    removeItem: canvas.removeItem,
    clearItems,
    excludeItem: canvas.excludeItem,
    updateCardText: canvas.updateCardText,
    focusItemById: canvas.focusItemById,
    transformItem: canvas.transformItem,
    transformSelected: canvas.transformSelected,
    isDraggingOver,
    setIsDraggingOver,
    handleBrowserFileDrop: ingestion.handleBrowserFileDrop,
    triggerFileBrowser: ingestion.triggerFileBrowser,
    loadSampleMarkdown: ingestion.handleLoadSampleMarkdown,
    browseImagesDir: ingestion.handleBrowseImagesDir,
    browseCoverImage: ingestion.handleBrowseCoverImage,
    panelSizes: panelLayout.panelSizes,
    setLeftSidebarWidth: panelLayout.setLeftSidebarWidth,
    resetLeftSidebarWidth: panelLayout.resetLeftSidebarWidth,
    setRightRailWidth: panelLayout.setRightRailWidth,
    resetRightRailWidth: panelLayout.resetRightRailWidth,
    setMarkdownSplitRatio: panelLayout.setMarkdownSplitRatio,
    resetMarkdownSplitRatio: panelLayout.resetMarkdownSplitRatio,
    isResizingPanel: panelLayout.isResizingPanel,
    setIsResizingPanel: panelLayout.setIsResizingPanel,
    updateState: updater.updateState,
    updateDialogOpen: updater.updateDialogOpen,
    setUpdateDialogOpen: updater.setUpdateDialogOpen,
    checkForUpdates: updater.checkForUpdates,
    installAppUpdate: updater.installAppUpdate,
    relaunchApp: updater.relaunchApp,
    shortcutsOpen,
    setShortcutsOpen,
    missingImages,
    missingDialogOpen,
    setMissingDialogOpen,
  };

  return (
    <PipelineContext.Provider value={value}>
      {children}
    </PipelineContext.Provider>
  );
};

export function usePipeline(): PipelineContextValue {
  const ctx = useContext(PipelineContext);
  if (!ctx) {
    throw new Error("usePipeline must be used within a PipelineProvider");
  }
  return ctx;
}
