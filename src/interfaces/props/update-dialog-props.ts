import type { AppUpdateState } from "@/interfaces/app-update-state";
import type { UiLocale } from "@/types/ui-locale";

export interface UpdateDialogProps {
  open: boolean;
  uiLocale: UiLocale;
  updateState: AppUpdateState;
  onCheckForUpdates: () => void;
  onInstallUpdate: () => void;
  onRelaunchApp: () => void;
  onOpenChange: (open: boolean) => void;
}
