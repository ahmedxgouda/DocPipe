import type { UiLocale } from "@/types/ui-locale";

export interface CanvasEmptyViewProps {
  uiLocale: UiLocale;
  onBrowseAny: () => void;
  onLoadSampleMarkdown: (lang: "ar" | "en") => void;
}
