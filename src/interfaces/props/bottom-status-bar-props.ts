import type { AnkiStatus } from "@/interfaces/anki-status";
import type { StatusBanner } from "@/interfaces/status-banner";
import type { PipelinePreset } from "@/types/pipeline-preset";
import type { UiLocale } from "@/types/ui-locale";

export interface BottomStatusBarProps {
  preset: PipelinePreset;
  uiLocale: UiLocale;
  ankiStatus: AnkiStatus;
  onRefreshAnki: () => void;
  selectedCardCount: number;
  estimatedMdPages: number;
  isRunning: boolean;
  isCancelling: boolean;
  canRun: boolean;
  statusBanner: StatusBanner | null;
  onRunPrimaryAction: () => void;
  onCancelPipeline: () => void;
}
