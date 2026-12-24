import type { CenterView } from "@/types/center-view";
import type { ImageTransformOp } from "@/types/image-transform-op";
import type { PipelinePreset } from "@/types/pipeline-preset";
import type { PipelineStage } from "@/types/pipeline-stage";
import type { ThemeMode } from "@/types/theme-mode";
import type { UiLocale } from "@/types/ui-locale";
import type { AnkiMetadata } from "./anki-metadata";
import type { AnkiOptions } from "./anki-options";
import type { AnkiStatus } from "./anki-status";
import type { AppUpdateState } from "./app-update-state";
import type { CanvasItem } from "./canvas-item";
import type { ImageOptions } from "./image-options";
import type { MarkdownOptions } from "./markdown-options";
import type { MarkdownPdfResult } from "./markdown-pdf-result";
import type { PanelLayoutSizes } from "./panel-layout-sizes";
import type { PdfMetadata } from "./pdf-metadata";
import type { StageProgressEvent } from "./stage-progress-event";
import type { StatusBanner } from "./status-banner";

export interface PipelineContextValue {
  // Preferences & UI appearance
  preset: PipelinePreset;
  selectPreset: (preset: PipelinePreset) => void;
  activeStages: Set<PipelineStage>;
  themeMode: ThemeMode;
  toggleTheme: () => void;
  uiLocale: UiLocale;
  toggleLocale: () => void;
  markdownOpts: MarkdownOptions;
  setMarkdownOpts: (next: MarkdownOptions) => void;
  imageOpts: ImageOptions;
  setImageOpts: (next: ImageOptions) => void;
  ankiOpts: AnkiOptions;
  setAnkiOpts: (next: AnkiOptions) => void;

  // Workspace content
  centerView: CenterView;
  setCenterView: (view: CenterView) => void;
  markdownText: string;
  setMarkdownText: (text: string) => void;
  markdownFilePath: string | null;
  customCoverPreviewUrl: string | null;
  lastPdfResult: MarkdownPdfResult | null;
  tocPages: number[] | undefined;
  estimatedMdPages: number;
  pdfMeta: PdfMetadata | null;
  pageRange: string;
  setPageRange: (range: string) => void;
  items: CanvasItem[];
  pendingSkeletonCount: number;
  focusedIndex: number;
  setFocusedIndex: (idx: number) => void;
  selectedCardCount: number;
  excludedFrontMatterPages: number;

  // Anki status & actions
  ankiStatus: AnkiStatus;
  ankiMeta: AnkiMetadata;
  refreshAnki: () => Promise<void>;
  createDeck: (name: string) => Promise<void>;

  // Execution & notifications
  isRunning: boolean;
  isCancelling: boolean;
  canRun: boolean;
  progress: StageProgressEvent | null;
  completedStages: Set<PipelineStage>;
  statusBanner: StatusBanner | null;
  runPrimaryAction: () => void;
  continueExportWithoutMissingImages: () => void;
  cancelPipeline: () => void;
  rasterizeNow: () => Promise<void>;
  continueToImages: () => Promise<void>;

  // Item manipulation
  toggleSelectItem: (id: string) => void;
  selectAllItems: (selected: boolean) => void;
  invertItemSelection: () => void;
  removeItem: (id: string) => void;
  clearItems: () => void;
  excludeItem: (id: string) => void;
  updateCardText: (
    id: string,
    field: "frontText" | "backText",
    value: string
  ) => void;
  focusItemById: (id: string) => void;
  transformItem: (id: string, op: ImageTransformOp) => Promise<void>;
  transformSelected: (op: ImageTransformOp) => Promise<void>;

  // File ingestion & samples
  isDraggingOver: boolean;
  setIsDraggingOver: (dragging: boolean) => void;
  handleBrowserFileDrop: (fileList: FileList) => Promise<void>;
  triggerFileBrowser: (
    kind: "markdown" | "pdf" | "images" | "any"
  ) => Promise<void>;
  loadSampleMarkdown: (lang: "ar" | "en") => void;
  browseImagesDir: () => Promise<void>;
  browseCoverImage: () => Promise<void>;

  // Resizable panel layout
  panelSizes: PanelLayoutSizes;
  setLeftSidebarWidth: (width: number) => void;
  resetLeftSidebarWidth: () => void;
  setRightRailWidth: (width: number) => void;
  resetRightRailWidth: () => void;
  setMarkdownSplitRatio: (ratio: number) => void;
  resetMarkdownSplitRatio: () => void;
  isResizingPanel: boolean;
  setIsResizingPanel: (resizing: boolean) => void;

  // App updates
  updateState: AppUpdateState;
  updateDialogOpen: boolean;
  setUpdateDialogOpen: (open: boolean) => void;
  checkForUpdates: (silent?: boolean) => Promise<void>;
  installAppUpdate: () => Promise<void>;
  relaunchApp: () => Promise<void>;

  // Dialogs
  shortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
  missingImages: string[];
  missingDialogOpen: boolean;
  setMissingDialogOpen: (open: boolean) => void;
}
