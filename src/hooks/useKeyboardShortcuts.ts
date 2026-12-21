import { useEffect } from "react";
import type { CanvasItem } from "@/types/canvas-item";
import type { PipelinePreset } from "@/types/pipeline-preset";

interface UseKeyboardShortcutsOptions {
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

export function useKeyboardShortcuts({
  isRunning,
  shortcutsOpen,
  missingDialogOpen,
  items,
  focusedIndex,
  onRunPrimaryAction,
  onCancelPipeline,
  onToggleShortcuts,
  onSelectPreset,
  onToggleSelectItem,
  onFocusIndex,
}: UseKeyboardShortcutsOptions) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      // Ctrl/Cmd + Enter always runs the pipeline
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        onRunPrimaryAction();
        return;
      }

      // Esc cancels any running pipeline (unless a modal dialog is open)
      if (
        e.key === "Escape" &&
        isRunning &&
        !shortcutsOpen &&
        !missingDialogOpen &&
        !document.querySelector('[role="dialog"]')
      ) {
        e.preventDefault();
        onCancelPipeline();
        return;
      }

      if (isEditable) return;

      if (e.key === "?") {
        e.preventDefault();
        onToggleShortcuts();
        return;
      }

      if (e.altKey) {
        if (e.key === "1") onSelectPreset("full-flow");
        if (e.key === "2") onSelectPreset("pdf-to-anki");
        if (e.key === "3") onSelectPreset("images-to-anki");
        if (e.key === "4") onSelectPreset("md-to-pdf");
        return;
      }

      if (items.length === 0) return;

      if (e.key === " ") {
        e.preventDefault();
        const focused = items[focusedIndex];
        if (focused) {
          onToggleSelectItem(focused.id);
        }
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        onFocusIndex((i) => Math.min(items.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        onFocusIndex((i) => Math.max(0, i - 1));
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        onFocusIndex((i) => Math.min(items.length - 1, i + 3));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        onFocusIndex((i) => Math.max(0, i - 3));
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    focusedIndex,
    isRunning,
    items,
    missingDialogOpen,
    onCancelPipeline,
    onFocusIndex,
    onRunPrimaryAction,
    onSelectPreset,
    onToggleSelectItem,
    onToggleShortcuts,
    shortcutsOpen,
  ]);
}
