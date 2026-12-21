import type { MarkdownOptions } from "@/interfaces/markdown-options";
import type { UiLocale } from "@/types/ui-locale";

export interface MarkdownSplitViewProps {
  uiLocale: UiLocale;
  markdownText: string;
  onMarkdownTextChange: (text: string) => void;
  markdownOpts: MarkdownOptions;
  tocPages?: number[];
  tocHeadingCount: number;
}
