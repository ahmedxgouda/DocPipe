export interface PipelineCallControl {
  runId?: string | null;
  signal?: AbortSignal;
}
