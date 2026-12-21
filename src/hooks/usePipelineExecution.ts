import { useCallback, useEffect, useRef, useState } from "react";
import { TRANSLATIONS } from "@/lib/i18n";
import { cancelPipeline, isPipelineCancelledError } from "@/lib/tauri-api";
import type { ActivePipelineRun } from "@/interfaces/active-pipeline-run";
import type { PipelineCallControl } from "@/interfaces/pipeline-call-control";
import type { StageProgressEvent } from "@/interfaces/stage-progress-event";
import type { StatusBanner } from "@/interfaces/status-banner";
import type { PipelineStage } from "@/types/pipeline-stage";
import type { UiLocale } from "@/types/ui-locale";

export function usePipelineExecution(uiLocale: UiLocale) {
  const [isRunning, setIsRunning] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const activeRunRef = useRef<ActivePipelineRun | null>(null);
  const runSeqRef = useRef(0);
  const [progress, setProgress] = useState<StageProgressEvent | null>(null);
  const [pendingSkeletonCount, setPendingSkeletonCount] = useState<number>(0);
  const [completedStages, setCompletedStages] = useState<Set<PipelineStage>>(
    new Set()
  );
  const [statusBanner, setStatusBanner] = useState<StatusBanner | null>(null);

  const notify = useCallback((kind: StatusBanner["kind"], text: string) => {
    setStatusBanner({ kind, text });
  }, []);

  // Auto-dismiss info/success banners after 6 seconds
  useEffect(() => {
    if (!statusBanner || statusBanner.kind === "error") return;
    const t = setTimeout(() => setStatusBanner(null), 6000);
    return () => clearTimeout(t);
  }, [statusBanner]);

  const beginPipelineRun = useCallback((): PipelineCallControl & {
    runId: string;
    signal: AbortSignal;
  } => {
    const runId = `run-${Date.now()}-${++runSeqRef.current}`;
    const controller = new AbortController();
    activeRunRef.current = { runId, controller };
    setIsRunning(true);
    setIsCancelling(false);
    return { runId, signal: controller.signal };
  }, []);

  const endPipelineRun = useCallback((runId: string) => {
    if (activeRunRef.current?.runId === runId) {
      activeRunRef.current = null;
    }
    setIsRunning(false);
    setIsCancelling(false);
    setProgress(null);
    setPendingSkeletonCount(0);
  }, []);

  const cancelActiveRun = useCallback(() => {
    const current = activeRunRef.current;
    if (!current) {
      void cancelPipeline(null);
      return;
    }
    if (current.controller.signal.aborted) return;
    setIsCancelling(true);
    current.controller.abort();
    void cancelPipeline(current.runId);
  }, []);

  const handlePipelineError = useCallback(
    (err: unknown, signal?: AbortSignal) => {
      if (isPipelineCancelledError(err) || signal?.aborted) {
        notify("info", TRANSLATIONS[uiLocale].pipelineCancelled);
      } else {
        notify("error", String(err));
      }
    },
    [notify, uiLocale]
  );

  const markStageCompleted = useCallback((stage: PipelineStage) => {
    setCompletedStages((prev) => new Set(prev).add(stage));
  }, []);

  return {
    isRunning,
    isCancelling,
    activeRunRef,
    progress,
    setProgress,
    pendingSkeletonCount,
    setPendingSkeletonCount,
    completedStages,
    setCompletedStages,
    markStageCompleted,
    statusBanner,
    setStatusBanner,
    notify,
    beginPipelineRun,
    endPipelineRun,
    cancelActiveRun,
    handlePipelineError,
  };
}
