import type { PipelineStage } from "@/types/pipeline-stage";

export interface StageProgressEvent {
  stage: PipelineStage;
  status: "running" | "completed" | "error" | "cancelled";
  current: number;
  total: number;
  percent: number;
  message: string;
}
