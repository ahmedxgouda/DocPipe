import type { CanvasItem } from "@/interfaces/canvas-item";
import type { ImageTransformOp } from "@/types/image-transform-op";
import type { UiLocale } from "@/types/ui-locale";

export interface CanvasLightboxDialogProps {
  item: CanvasItem | null;
  uiLocale: UiLocale;
  onClose: () => void;
  onTransformItem: (id: string, op: ImageTransformOp) => void;
  onToggleSelect: (id: string) => void;
}
