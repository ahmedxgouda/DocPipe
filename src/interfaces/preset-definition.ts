import type { PipelinePreset } from "@/types/pipeline-preset";
import type { PipelineStage } from "@/types/pipeline-stage";

export interface PresetDefinition {
  id: PipelinePreset;
  label: string;
  shortLabel: string;
  stages: PipelineStage[];
  description: string;
}
