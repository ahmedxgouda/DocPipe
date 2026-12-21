import React from "react";
import { HeaderPipelineBar } from "@/components/HeaderPipelineBar";
import { usePipeline } from "@/context/PipelineContext";

export const WorkbenchHeader: React.FC = () => {
  const {
    preset,
    selectPreset,
    themeMode,
    toggleTheme,
    uiLocale,
    toggleLocale,
    isRunning,
    isCancelling,
    cancelPipeline,
    progress,
    completedStages,
    setShortcutsOpen,
  } = usePipeline();

  return (
    <HeaderPipelineBar
      preset={preset}
      onSelectPreset={selectPreset}
      themeMode={themeMode}
      onToggleTheme={toggleTheme}
      uiLocale={uiLocale}
      onToggleLocale={toggleLocale}
      isRunning={isRunning}
      isCancelling={isCancelling}
      onCancelPipeline={cancelPipeline}
      progress={progress}
      completedStages={completedStages}
      onOpenShortcuts={() => setShortcutsOpen(true)}
    />
  );
};
