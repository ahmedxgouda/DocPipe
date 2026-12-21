import type { CanvasItem } from "@/interfaces/canvas-item";
import type { ImageTransformOp } from "@/types/image-transform-op";
import type { UiLocale } from "@/types/ui-locale";

export interface CanvasPageCardProps {
  item: CanvasItem;
  uiLocale: UiLocale;
  isFocused: boolean;
  onFocus: () => void;
  onOpenLightbox: () => void;
  onToggleSelect: (id: string) => void;
  onTransformItem: (id: string, op: ImageTransformOp) => void;
  onRemoveItem: (id: string) => void;
}
