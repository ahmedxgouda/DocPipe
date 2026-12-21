import { type MutableRefObject, useCallback, useMemo, useState } from "react";
import { transformDataUrlLocally } from "@/lib/canvas-items";
import {
  isPipelineCancelledError,
  PipelineCancelledError,
  transformImage,
} from "@/lib/tauri-api";
import { isTauriRuntime } from "@/lib/utils";
import type { ActivePipelineRun } from "@/types/active-pipeline-run";
import type { CanvasItem } from "@/types/canvas-item";
import type { ImageTransformOp } from "@/types/image-transform-op";
import type { PipelineCallControl } from "@/types/pipeline-call-control";
import type { StageProgressEvent } from "@/types/stage-progress-event";
import type { StatusBanner } from "@/types/status-banner";

interface UseCanvasItemsDeps {
  activeRunRef: MutableRefObject<ActivePipelineRun | null>;
  beginPipelineRun: () => PipelineCallControl & {
    runId: string;
    signal: AbortSignal;
  };
  endPipelineRun: (runId: string) => void;
  handlePipelineError: (err: unknown, signal?: AbortSignal) => void;
  notify: (kind: StatusBanner["kind"], text: string) => void;
  setProgress: (ev: StageProgressEvent | null) => void;
  setStatusBanner: (banner: StatusBanner | null) => void;
}

export function useCanvasItems({
  activeRunRef,
  beginPipelineRun,
  endPipelineRun,
  handlePipelineError,
  notify,
  setProgress,
  setStatusBanner,
}: UseCanvasItemsDeps) {
  const [items, setItems] = useState<CanvasItem[]>([]);
  const [focusedIndex, setFocusedIndex] = useState<number>(0);

  const selectedCardCount = useMemo(
    () => items.filter((i) => i.selected).length,
    [items]
  );

  const toggleSelect = useCallback((id: string) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, selected: !it.selected } : it))
    );
  }, []);

  const selectAll = useCallback((selected: boolean) => {
    setItems((prev) => prev.map((it) => ({ ...it, selected })));
  }, []);

  const invertSelection = useCallback(() => {
    setItems((prev) => prev.map((it) => ({ ...it, selected: !it.selected })));
  }, []);

  const removeItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  }, []);

  const excludeItem = useCallback((id: string) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, selected: false } : it))
    );
  }, []);

  const updateCardText = useCallback(
    (id: string, field: "frontText" | "backText", value: string) => {
      setItems((prev) =>
        prev.map((it) => (it.id === id ? { ...it, [field]: value } : it))
      );
    },
    []
  );

  const focusItemById = useCallback(
    (id: string) => {
      const idx = items.findIndex((i) => i.id === id);
      if (idx >= 0) setFocusedIndex(idx);
    },
    [items]
  );

  const transformItem = useCallback(
    async (
      id: string,
      op: ImageTransformOp,
      control?: PipelineCallControl
    ) => {
      const target = items.find((i) => i.id === id);
      if (!target) return;
      if (control?.signal?.aborted) {
        throw new PipelineCancelledError();
      }
      setItems((prev) =>
        prev.map((it) => (it.id === id ? { ...it, transforming: true } : it))
      );

      try {
        if (isTauriRuntime()) {
          const updated = await transformImage(target.path, op, control);
          setItems((prev) =>
            prev.map((it) =>
              it.id === id
                ? {
                    ...it,
                    thumbnailDataUrl: updated.thumbnailDataUrl,
                    width: updated.width,
                    height: updated.height,
                    sizeBytes: updated.sizeBytes,
                    rotation: (it.rotation + updated.rotation) % 360,
                    cropped: it.cropped || updated.cropped,
                    revision: (it.revision ?? 0) + 1,
                    transforming: false,
                  }
                : it
            )
          );
        } else {
          const local = await transformDataUrlLocally(
            target.thumbnailDataUrl,
            op
          );
          if (control?.signal?.aborted) {
            throw new PipelineCancelledError();
          }
          setItems((prev) =>
            prev.map((it) =>
              it.id === id
                ? {
                    ...it,
                    thumbnailDataUrl: local.dataUrl,
                    width: local.width,
                    height: local.height,
                    rotation:
                      op === "rotate90-cw"
                        ? (it.rotation + 90) % 360
                        : op === "rotate90-ccw"
                          ? (it.rotation + 270) % 360
                          : it.rotation,
                    cropped: it.cropped || op === "auto-crop-margins",
                    transforming: false,
                  }
                : it
            )
          );
        }
      } catch (err) {
        setItems((prev) =>
          prev.map((it) => (it.id === id ? { ...it, transforming: false } : it))
        );
        if (isPipelineCancelledError(err) || control?.signal?.aborted) {
          throw new PipelineCancelledError();
        }
        notify("error", `Transform failed: ${String(err)}`);
      }
    },
    [items, notify]
  );

  const transformSelected = useCallback(
    async (op: ImageTransformOp) => {
      if (activeRunRef.current) return;
      const selected = items.filter((i) => i.selected);
      if (selected.length === 0) return;
      const control = beginPipelineRun();
      setStatusBanner(null);
      try {
        for (let i = 0; i < selected.length; i++) {
          if (control.signal.aborted) throw new PipelineCancelledError();
          const item = selected[i];
          setProgress({
            stage: "images",
            status: "running",
            current: i,
            total: selected.length,
            percent: (i / selected.length) * 100,
            message: `Transforming image ${i + 1}/${selected.length} (${item.name})...`,
          });
          await transformItem(item.id, op, control);
        }
      } catch (err) {
        handlePipelineError(err, control.signal);
      } finally {
        endPipelineRun(control.runId);
      }
    },
    [
      activeRunRef,
      beginPipelineRun,
      endPipelineRun,
      handlePipelineError,
      items,
      setProgress,
      setStatusBanner,
      transformItem,
    ]
  );

  return {
    items,
    setItems,
    focusedIndex,
    setFocusedIndex,
    selectedCardCount,
    toggleSelect,
    selectAll,
    invertSelection,
    removeItem,
    excludeItem,
    updateCardText,
    focusItemById,
    transformItem,
    transformSelected,
  };
}
