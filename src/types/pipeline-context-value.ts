import type { AnkiMetadata } from "./anki-metadata";
import type { AnkiOptions } from "./anki-options";
import type { AnkiStatus } from "./anki-status";
import type { CanvasItem } from "./canvas-item";
import type { CenterView } from "./center-view";
import type { ImageOptions } from "./image-options";
import type { ImageTransformOp } from "./image-transform-op";
import type { MarkdownOptions } from "./markdown-options";
import type { MarkdownPdfResult } from "./markdown-pdf-result";
import type { PdfMetadata } from "./pdf-metadata";
import type { PipelinePreset } from "./pipeline-preset";
import type { PipelineStage } from "./pipeline-stage";
import type { StageProgressEvent } from "./stage-progress-event";
import type { StatusBanner } from "./status-banner";
import type { ThemeMode } from "./theme-mode";
import type { UiLocale } from "./ui-locale";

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

  // Dialogs
  shortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
  missingImages: string[];
  missingDialogOpen: boolean;
  setMissingDialogOpen: (open: boolean) => void;
}
