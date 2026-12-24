import type { AppUpdateState } from "@/interfaces/app-update-state";
import type { StageProgressEvent } from "@/interfaces/stage-progress-event";
import type { PipelinePreset } from "@/types/pipeline-preset";
import type { PipelineStage } from "@/types/pipeline-stage";
import type { ThemeMode } from "@/types/theme-mode";
import type { UiLocale } from "@/types/ui-locale";

export interface HeaderPipelineBarProps {
  preset: PipelinePreset;
  onSelectPreset: (preset: PipelinePreset) => void;
  themeMode: ThemeMode;
  onToggleTheme: () => void;
  uiLocale: UiLocale;
  onToggleLocale: () => void;
  isRunning: boolean;
  isCancelling: boolean;
  onCancelPipeline: () => void;
  progress: StageProgressEvent | null;
  completedStages: Set<PipelineStage>;
  onOpenShortcuts: () => void;
  updateState: AppUpdateState;
  onOpenUpdater: () => void;
}
