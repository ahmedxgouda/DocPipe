import { useCallback, useEffect, useState } from "react";
import {
  DEFAULT_PANEL_SIZES,
  PANEL_LAYOUT_STORAGE_KEY,
  PANEL_SIZE_BOUNDS,
} from "@/constants/layout";
import type { PanelLayoutSizes } from "@/interfaces/panel-layout-sizes";

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function loadSavedPanelSizes(): PanelLayoutSizes {
  if (typeof window === "undefined") return DEFAULT_PANEL_SIZES;
  try {
    const raw = window.localStorage.getItem(PANEL_LAYOUT_STORAGE_KEY);
    if (!raw) return DEFAULT_PANEL_SIZES;
    const parsed = JSON.parse(raw) as Partial<PanelLayoutSizes>;
    return {
      leftSidebarWidth:
        typeof parsed.leftSidebarWidth === "number" &&
        Number.isFinite(parsed.leftSidebarWidth)
          ? clamp(
              parsed.leftSidebarWidth,
              PANEL_SIZE_BOUNDS.leftSidebar.min,
              PANEL_SIZE_BOUNDS.leftSidebar.max
            )
          : DEFAULT_PANEL_SIZES.leftSidebarWidth,
      rightRailWidth:
        typeof parsed.rightRailWidth === "number" &&
        Number.isFinite(parsed.rightRailWidth)
          ? clamp(
              parsed.rightRailWidth,
              PANEL_SIZE_BOUNDS.rightRail.min,
              PANEL_SIZE_BOUNDS.rightRail.max
            )
          : DEFAULT_PANEL_SIZES.rightRailWidth,
      markdownSplitRatio:
        typeof parsed.markdownSplitRatio === "number" &&
        Number.isFinite(parsed.markdownSplitRatio)
          ? clamp(
              parsed.markdownSplitRatio,
              PANEL_SIZE_BOUNDS.markdownSplit.min,
              PANEL_SIZE_BOUNDS.markdownSplit.max
            )
          : DEFAULT_PANEL_SIZES.markdownSplitRatio,
    };
  } catch {
    return DEFAULT_PANEL_SIZES;
  }
}

export function usePanelLayout() {
  const [panelSizes, setPanelSizes] =
    useState<PanelLayoutSizes>(loadSavedPanelSizes);
  const [isResizingPanel, setIsResizingPanel] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        PANEL_LAYOUT_STORAGE_KEY,
        JSON.stringify(panelSizes)
      );
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }, [panelSizes]);

  useEffect(() => {
    if (!isResizingPanel) return;
    document.body.classList.add("select-none");
    return () => {
      document.body.classList.remove("select-none");
    };
  }, [isResizingPanel]);

  const setLeftSidebarWidth = useCallback((width: number) => {
    setPanelSizes((prev) => ({
      ...prev,
      leftSidebarWidth: Math.round(
        clamp(
          width,
          PANEL_SIZE_BOUNDS.leftSidebar.min,
          PANEL_SIZE_BOUNDS.leftSidebar.max
        )
      ),
    }));
  }, []);

  const resetLeftSidebarWidth = useCallback(() => {
    setPanelSizes((prev) => ({
      ...prev,
      leftSidebarWidth: DEFAULT_PANEL_SIZES.leftSidebarWidth,
    }));
  }, []);

  const setRightRailWidth = useCallback((width: number) => {
    setPanelSizes((prev) => ({
      ...prev,
      rightRailWidth: Math.round(
        clamp(
          width,
          PANEL_SIZE_BOUNDS.rightRail.min,
          PANEL_SIZE_BOUNDS.rightRail.max
        )
      ),
    }));
  }, []);

  const resetRightRailWidth = useCallback(() => {
    setPanelSizes((prev) => ({
      ...prev,
      rightRailWidth: DEFAULT_PANEL_SIZES.rightRailWidth,
    }));
  }, []);

  const setMarkdownSplitRatio = useCallback((ratio: number) => {
    setPanelSizes((prev) => ({
      ...prev,
      markdownSplitRatio: Number(
        clamp(
          ratio,
          PANEL_SIZE_BOUNDS.markdownSplit.min,
          PANEL_SIZE_BOUNDS.markdownSplit.max
        ).toFixed(4)
      ),
    }));
  }, []);

  const resetMarkdownSplitRatio = useCallback(() => {
    setPanelSizes((prev) => ({
      ...prev,
      markdownSplitRatio: DEFAULT_PANEL_SIZES.markdownSplitRatio,
    }));
  }, []);

  return {
    panelSizes,
    setLeftSidebarWidth,
    resetLeftSidebarWidth,
    setRightRailWidth,
    resetRightRailWidth,
    setMarkdownSplitRatio,
    resetMarkdownSplitRatio,
    isResizingPanel,
    setIsResizingPanel,
  };
}
