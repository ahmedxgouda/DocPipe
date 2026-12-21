import type { ImageTransformOp } from "@/types/image-transform-op";
import type { UiLocale } from "@/types/ui-locale";

export interface CanvasGridActionBarProps {
  uiLocale: UiLocale;
  selectedCount: number;
  isRunning: boolean;
  gridCols: number;
  onGridColsChange: (cols: number) => void;
  onSelectAll: (selected: boolean) => void;
  onInvertSelection: () => void;
  onTransformSelected: (op: ImageTransformOp) => void;
  onClearItems: () => void;
}
