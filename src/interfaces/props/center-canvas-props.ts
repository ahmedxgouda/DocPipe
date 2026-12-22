import type { CanvasItem } from "@/interfaces/canvas-item";
import type { MarkdownOptions } from "@/interfaces/markdown-options";
import type { MarkdownPdfResult } from "@/interfaces/markdown-pdf-result";
import type { PdfMetadata } from "@/interfaces/pdf-metadata";
import type { CenterView } from "@/types/center-view";
import type { ImageTransformOp } from "@/types/image-transform-op";
import type { PipelinePreset } from "@/types/pipeline-preset";
import type { UiLocale } from "@/types/ui-locale";

export interface CenterCanvasProps {
  preset: PipelinePreset;
  uiLocale: UiLocale;
  centerView: CenterView;
  onCenterViewChange: (view: CenterView) => void;
  markdownText: string;
  onMarkdownTextChange: (text: string) => void;
  markdownOpts: MarkdownOptions;
  customCoverPreviewUrl: string | null;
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
