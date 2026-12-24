import type { AnkiOptions } from "@/interfaces/anki-options";
import type { CanvasItem } from "@/interfaces/canvas-item";
import type { UiLocale } from "@/types/ui-locale";

export interface RightCardQueueProps {
  visible: boolean;
  width: number;
  uiLocale: UiLocale;
  items: CanvasItem[];
  ankiOpts: AnkiOptions;
  excludedFrontMatterPages: number;
  focusedIndex: number;
  onFocusItem: (id: string) => void;
  onExcludeItem: (id: string) => void;
  onUpdateCardText: (
    id: string,
    field: "frontText" | "backText",
    value: string
  ) => void;
}
