import type { PipelinePreset } from "@/types/pipeline-preset";
import type { ThemeMode } from "@/types/theme-mode";
import type { UiLocale } from "@/types/ui-locale";
import type { AnkiOptions } from "./anki-options";
import type { ImageOptions } from "./image-options";
import type { MarkdownOptions } from "./markdown-options";

export interface UserPreferences {
  lastPreset: PipelinePreset;
  themeMode: ThemeMode;
  uiLocale: UiLocale;
  markdown: MarkdownOptions;
  images: ImageOptions;
  anki: AnkiOptions;
  ankiConnectUrl: string;
}
