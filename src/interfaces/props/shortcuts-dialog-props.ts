import type { UiLocale } from "@/types/ui-locale";

export interface ShortcutsDialogProps {
  open: boolean;
  uiLocale: UiLocale;
  onOpenChange: (open: boolean) => void;
}
