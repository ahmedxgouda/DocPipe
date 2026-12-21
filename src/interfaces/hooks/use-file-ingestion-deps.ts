import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { ActivePipelineRun } from "@/interfaces/active-pipeline-run";
import type { CanvasItem } from "@/interfaces/canvas-item";
import type { MarkdownOptions } from "@/interfaces/markdown-options";
import type { MarkdownPdfResult } from "@/interfaces/markdown-pdf-result";
import type { PdfMetadata } from "@/interfaces/pdf-metadata";
import type { PipelineCallControl } from "@/interfaces/pipeline-call-control";
import type { StageProgressEvent } from "@/interfaces/stage-progress-event";
import type { StatusBanner } from "@/interfaces/status-banner";
import type { CenterView } from "@/types/center-view";
import type { PipelinePreset } from "@/types/pipeline-preset";
import type { PipelineStage } from "@/types/pipeline-stage";
import type { ThemeMode } from "@/types/theme-mode";
import type { UiLocale } from "@/types/ui-locale";

export interface UseFileIngestionDeps {
  preset: PipelinePreset;
  setPreset: Dispatch<SetStateAction<PipelinePreset>>;
  activeStages: Set<PipelineStage>;
  themeMode: ThemeMode;
  uiLocale: UiLocale;
  markdownText: string;
  setMarkdownText: Dispatch<SetStateAction<string>>;
  setMarkdownFilePath: Dispatch<SetStateAction<string | null>>;
  markdownOpts: MarkdownOptions;
  setMarkdownOpts: Dispatch<SetStateAction<MarkdownOptions>>;
  setLastPdfResult: Dispatch<SetStateAction<MarkdownPdfResult | null>>;
  setCenterView: Dispatch<SetStateAction<CenterView>>;
  setPdfMeta: Dispatch<SetStateAction<PdfMetadata | null>>;
  setPageRange: Dispatch<SetStateAction<string>>;
  items: CanvasItem[];
  setItems: Dispatch<SetStateAction<CanvasItem[]>>;
  setPendingSkeletonCount: Dispatch<SetStateAction<number>>;
  activeRunRef: MutableRefObject<ActivePipelineRun | null>;
  beginPipelineRun: () => PipelineCallControl & {
    runId: string;
    signal: AbortSignal;
  };
  endPipelineRun: (runId: string) => void;
  handlePipelineError: (err: unknown, signal?: AbortSignal) => void;
  notify: (kind: StatusBanner["kind"], text: string) => void;
  setProgress: (ev: StageProgressEvent | null) => void;
  markStageCompleted: (stage: PipelineStage) => void;
  setStatusBanner: (banner: StatusBanner | null) => void;
  runRasterizePdf: (
    targetPdfPath: string,
    rangeExpr: string,
    expectedCount: number,
    titleHint?: string,
    control?: PipelineCallControl
  ) => Promise<CanvasItem[]>;
  missingDialogOpen: boolean;
  setMissingDialogOpen: Dispatch<SetStateAction<boolean>>;
  setMissingImages: Dispatch<SetStateAction<string[]>>;
  pendingExportAfterImages: boolean;
  setPendingExportAfterImages: Dispatch<SetStateAction<boolean>>;
  onMissingImagesDetected: (missing: string[], pendingExport: boolean) => void;
  executePrimaryAction: (
    overrideMdOpts?: MarkdownOptions,
    skipImageCheck?: boolean
  ) => Promise<void>;
}
