import type { AnkiMetadata } from "@/interfaces/anki-metadata";
import type { AnkiOptions } from "@/interfaces/anki-options";
import type { ImageOptions } from "@/interfaces/image-options";
import type { MarkdownOptions } from "@/interfaces/markdown-options";
import type { PdfMetadata } from "@/interfaces/pdf-metadata";
import type { PipelinePreset } from "@/types/pipeline-preset";
import type { UiLocale } from "@/types/ui-locale";

export interface LeftSidebarProps {
  width: number;
  preset: PipelinePreset;
  uiLocale: UiLocale;
  // Markdown
  markdownFilePath: string | null;
  markdownOpts: MarkdownOptions;
  customCoverPreviewUrl: string | null;
  onMarkdownOptsChange: (next: MarkdownOptions) => void;
  onBrowseMarkdown: () => void;
  onBrowseImagesDir: () => void;
  onBrowseCoverImage: () => void;
  onLoadSampleMarkdown: (lang: "ar" | "en") => void;
  // PDF
  pdfMeta: PdfMetadata | null;
  pageRange: string;
  onPageRangeChange: (expr: string) => void;
  onBrowsePdf: () => void;
  onRasterizeNow: () => void;
  // Images
  imageOpts: ImageOptions;
  onImageOptsChange: (next: ImageOptions) => void;
  onBrowseImages: () => void;
  // Anki
  ankiOpts: AnkiOptions;
  onAnkiOptsChange: (next: AnkiOptions) => void;
  ankiMeta: AnkiMetadata;
  ankiConnected: boolean;
  onRefreshAnki: () => void;
  onCreateDeck: (deckName: string) => Promise<void>;
  isRunning: boolean;
}
