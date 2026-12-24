import type { PanelLayoutSizes } from "@/interfaces/panel-layout-sizes";

export const PANEL_LAYOUT_STORAGE_KEY = "docpipe.panel-layout.v1";

export const DEFAULT_PANEL_SIZES: PanelLayoutSizes = {
  leftSidebarWidth: 310,
  rightRailWidth: 285,
  markdownSplitRatio: 0.5,
};

export const PANEL_SIZE_BOUNDS = {
  leftSidebar: { min: 220, max: 540 },
  rightRail: { min: 210, max: 480 },
  markdownSplit: { min: 0.2, max: 0.8 },
  centerCanvasMinWidth: 320,
} as const;
