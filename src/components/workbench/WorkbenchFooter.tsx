import React from "react";
import { BottomStatusBar } from "@/components/BottomStatusBar";
import { usePipeline } from "@/context/PipelineContext";

export const WorkbenchFooter: React.FC = () => {
  const {
    preset,
    uiLocale,
    ankiStatus,
    refreshAnki,
    selectedCardCount,
    estimatedMdPages,
    isRunning,
    isCancelling,
    canRun,
    statusBanner,
    runPrimaryAction,
    cancelPipeline,
  } = usePipeline();

  return (
    <BottomStatusBar
      preset={preset}
      uiLocale={uiLocale}
      ankiStatus={ankiStatus}
      onRefreshAnki={refreshAnki}
      selectedCardCount={selectedCardCount}
      estimatedMdPages={estimatedMdPages}
      isRunning={isRunning}
      isCancelling={isCancelling}
      canRun={canRun}
      statusBanner={statusBanner}
      onRunPrimaryAction={runPrimaryAction}
      onCancelPipeline={cancelPipeline}
    />
  );
};
