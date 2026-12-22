import type { MarkdownOptions } from "@/interfaces/markdown-options";
import type { UiLocale } from "@/types/ui-locale";

export interface CoverSettingsCardProps {
  uiLocale: UiLocale;
  markdownOpts: MarkdownOptions;
  customCoverPreviewUrl: string | null;
  onMarkdownOptsChange: (next: MarkdownOptions) => void;
  onBrowseCoverImage: () => void;
  isRunning: boolean;
}
