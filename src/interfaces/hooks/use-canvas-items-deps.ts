import type { MutableRefObject } from "react";
import type { ActivePipelineRun } from "@/interfaces/active-pipeline-run";
import type { PipelineCallControl } from "@/interfaces/pipeline-call-control";
import type { StageProgressEvent } from "@/interfaces/stage-progress-event";
import type { StatusBanner } from "@/interfaces/status-banner";

export interface UseCanvasItemsDeps {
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
