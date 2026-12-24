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
    updateState,
    setUpdateDialogOpen,
    checkForUpdates,
  } = usePipeline();

  const handleOpenUpdater = () => {
    setUpdateDialogOpen(true);
    if (
      updateState.status === "idle" ||
      updateState.status === "up-to-date" ||
      updateState.status === "error"
    ) {
      void checkForUpdates(false);
    }
  };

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
      updateState={updateState}
      onOpenUpdater={handleOpenUpdater}
    />
  );
};
