import type { CanvasItem } from "@/interfaces/canvas-item";
import type { PipelinePreset } from "@/types/pipeline-preset";

export interface UseKeyboardShortcutsOptions {
  isRunning: boolean;
  shortcutsOpen: boolean;
  missingDialogOpen: boolean;
  items: CanvasItem[];
  focusedIndex: number;
  onRunPrimaryAction: () => void;
  onCancelPipeline: () => void;
  onToggleShortcuts: () => void;
  onSelectPreset: (preset: PipelinePreset) => void;
  onToggleSelectItem: (id: string) => void;
  onFocusIndex: (updater: number | ((prev: number) => number)) => void;
}
