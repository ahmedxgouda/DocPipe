import type { MarkdownPdfResult } from "@/interfaces/markdown-pdf-result";
import type { CenterView } from "@/types/center-view";
import type { PipelinePreset } from "@/types/pipeline-preset";
import type { UiLocale } from "@/types/ui-locale";

export interface CanvasToolbarProps {
  preset: PipelinePreset;
  uiLocale: UiLocale;
  centerView: CenterView;
  onCenterViewChange: (view: CenterView) => void;
  itemCount: number;
  includeToc: boolean;
  tocHeadingCount: number;
  lastPdfResult: MarkdownPdfResult | null;
  onContinueToImages: () => void;
  isRunning: boolean;
}
