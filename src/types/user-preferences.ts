import type { AnkiOptions } from "./anki-options";
import type { ImageOptions } from "./image-options";
import type { MarkdownOptions } from "./markdown-options";
import type { PipelinePreset } from "./pipeline-preset";
import type { ThemeMode } from "./theme-mode";
import type { UiLocale } from "./ui-locale";

export interface UserPreferences {
  lastPreset: PipelinePreset;
  themeMode: ThemeMode;
  uiLocale: UiLocale;
  markdown: MarkdownOptions;
  images: ImageOptions;
  anki: AnkiOptions;
  ankiConnectUrl: string;
}
