import type { CanvasItem } from "@/interfaces/canvas-item";
import type { MarkdownPdfResult } from "@/interfaces/markdown-pdf-result";
import type { PdfMetadata } from "@/interfaces/pdf-metadata";
import type { ImageTransformOp } from "@/types/image-transform-op";
import type { UiLocale } from "@/types/ui-locale";

export interface PagesGridViewProps {
  uiLocale: UiLocale;
  pdfMeta: PdfMetadata | null;
  lastPdfResult: MarkdownPdfResult | null;
  items: CanvasItem[];
  selectedCount: number;
  pendingSkeletonCount: number;
  focusedIndex: number;
  onFocusIndex: (idx: number) => void;
  onOpenLightbox: (id: string) => void;
  onToggleSelect: (id: string) => void;
  onSelectAll: (selected: boolean) => void;
  onInvertSelection: () => void;
  onRemoveItem: (id: string) => void;
  onClearItems: () => void;
  onTransformItem: (id: string, op: ImageTransformOp) => void;
  onTransformSelected: (op: ImageTransformOp) => void;
  isRunning: boolean;
}
