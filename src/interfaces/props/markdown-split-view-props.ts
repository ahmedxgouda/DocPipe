import type { MarkdownOptions } from "@/interfaces/markdown-options";
import type { UiLocale } from "@/types/ui-locale";

export interface MarkdownSplitViewProps {
  uiLocale: UiLocale;
  markdownText: string;
  onMarkdownTextChange: (text: string) => void;
  markdownOpts: MarkdownOptions;
  customCoverPreviewUrl: string | null;
  tocPages?: number[];
  tocHeadingCount: number;
  splitRatio: number;
  onSplitRatioChange: (ratio: number) => void;
  onResetSplitRatio: () => void;
  isResizingPanel: boolean;
  onResizingPanelChange: (resizing: boolean) => void;
}
