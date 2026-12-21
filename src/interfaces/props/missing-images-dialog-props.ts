import type { UiLocale } from "@/types/ui-locale";

export interface MissingImagesDialogProps {
  open: boolean;
  uiLocale: UiLocale;
  missingImages: string[];
  onSelectFolder: () => void;
  onContinueAnyway: () => void;
  onOpenChange: (open: boolean) => void;
}
