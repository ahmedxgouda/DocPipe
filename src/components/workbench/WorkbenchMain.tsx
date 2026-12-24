import React, { useEffect, useRef, useState } from "react";
import { ResizeHandle } from "@/components/ui/resize-handle";
import { WorkbenchCanvas } from "@/components/workbench/WorkbenchCanvas";
import { WorkbenchCardQueue } from "@/components/workbench/WorkbenchCardQueue";
import { WorkbenchSidebar } from "@/components/workbench/WorkbenchSidebar";
import { PANEL_SIZE_BOUNDS } from "@/constants/layout";
import { usePipeline } from "@/context/PipelineContext";
import { TRANSLATIONS } from "@/lib/i18n";

export const WorkbenchMain: React.FC = () => {
  const {
    activeStages,
    uiLocale,
    panelSizes,
    setLeftSidebarWidth,
    resetLeftSidebarWidth,
    setRightRailWidth,
    resetRightRailWidth,
    setIsResizingPanel,
  } = usePipeline();

  const t = TRANSLATIONS[uiLocale];
  const containerRef = useRef<HTMLDivElement>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const [activeEdge, setActiveEdge] = useState<"left" | "right" | null>(null);
  const showRightRail = activeStages.has("anki");

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
    };
  }, []);

  const beginSidebarResize = (
    edge: "left" | "right",
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (e.button !== 0) return;
    e.preventDefault();
    cleanupRef.current?.();

    const startX = e.clientX;
    const startWidth =
      edge === "left" ? panelSizes.leftSidebarWidth : panelSizes.rightRailWidth;
    const otherWidth =
      edge === "left"
        ? showRightRail
          ? panelSizes.rightRailWidth
          : 0
        : panelSizes.leftSidebarWidth;
    const containerWidth =
      containerRef.current?.getBoundingClientRect().width ?? window.innerWidth;
    const availableMax = Math.max(
      edge === "left"
        ? PANEL_SIZE_BOUNDS.leftSidebar.min
        : PANEL_SIZE_BOUNDS.rightRail.min,
      containerWidth - otherWidth - PANEL_SIZE_BOUNDS.centerCanvasMinWidth
    );
    const dirSign = uiLocale === "ar" ? -1 : 1;

    setActiveEdge(edge);
    setIsResizingPanel(true);

    const onPointerMove = (moveEvent: PointerEvent) => {
      const deltaX = moveEvent.clientX - startX;
      if (edge === "left") {
        const target = Math.min(
          availableMax,
          startWidth + deltaX * dirSign
        );
        setLeftSidebarWidth(target);
      } else {
        const target = Math.min(
          availableMax,
          startWidth - deltaX * dirSign
        );
        setRightRailWidth(target);
      }
    };

    const stopResize = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", stopResize);
      window.removeEventListener("pointercancel", stopResize);
      cleanupRef.current = null;
      setActiveEdge(null);
      setIsResizingPanel(false);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", stopResize);
    window.addEventListener("pointercancel", stopResize);
    cleanupRef.current = stopResize;
  };

  const dirSign = uiLocale === "ar" ? -1 : 1;

  return (
    <div ref={containerRef} className="flex flex-1 min-h-0 overflow-hidden">
      <WorkbenchSidebar />
      <ResizeHandle
        orientation="horizontal"
        label={t.resizeSettingsHandle}
        resetHint={t.resizeSettingsHandle}
        isActive={activeEdge === "left"}
        onResizeStart={(e) => beginSidebarResize("left", e)}
        onReset={resetLeftSidebarWidth}
        onStep={(delta) =>
          setLeftSidebarWidth(panelSizes.leftSidebarWidth + delta * 16 * dirSign)
        }
      />
      <WorkbenchCanvas />
      {showRightRail && (
        <>
          <ResizeHandle
            orientation="horizontal"
            label={t.resizeCardQueueHandle}
            resetHint={t.resizeCardQueueHandle}
            isActive={activeEdge === "right"}
            onResizeStart={(e) => beginSidebarResize("right", e)}
            onReset={resetRightRailWidth}
            onStep={(delta) =>
              setRightRailWidth(panelSizes.rightRailWidth - delta * 16 * dirSign)
            }
          />
          <WorkbenchCardQueue />
        </>
      )}
    </div>
  );
};
