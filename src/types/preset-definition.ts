import type { PipelinePreset } from "./pipeline-preset";
import type { PipelineStage } from "./pipeline-stage";

export interface PresetDefinition {
  id: PipelinePreset;
  label: string;
  shortLabel: string;
  stages: PipelineStage[];
  description: string;
}
