export type PipelineStage = "markdown" | "pdf" | "images" | "anki";

export type PipelinePreset =
  | "full-flow"
  | "pdf-to-anki"
  | "images-to-anki"
  | "md-to-pdf";

export type PdfTheme =
  | "arabic-book"
  | "arabic-book-dark"
  | "academic-clean"
  | "minimal-dark"
  | "compact-study-sheet";

export type PageSize = "a4" | "a5" | "letter";
export type PageMargins = "compact" | "normal" | "wide";
export type ImageFormat = "png" | "webp";
export type ImageTransformOp =
  | "rotate90-cw"
  | "rotate90-ccw"
  | "auto-crop-margins";

export interface MarkdownOptions {
  title: string;
  description: string;
  theme: PdfTheme;
  pageSize: PageSize;
  margins: PageMargins;
  fontScale: number;
  rtl: boolean;
  includeCover: boolean;
  includeToc: boolean;
  dropFirstH1: boolean;
  sourceFilePath: string | null;
  imagesDir: string | null;
}

export interface ImageOptions {
  dpi: number;
  format: ImageFormat;
  resizeEnabled: boolean;
  maxWidth: number;
  compressEnabled: boolean;
  quality: number;
}

export interface FieldMapping {
  imageField: string;
  promptField: string;
  extraField: string | null;
}

export interface AnkiOptions {
  deckName: string;
  modelName: string;
  fieldMapping: FieldMapping;
  tags: string[];
  allowDuplicate: boolean;
  embedDedupeMarker: boolean;
}

export interface PageImage {
  id: string;
  pageNumber: number;
  name: string;
  path: string;
  thumbnailDataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  format: ImageFormat;
  dpi: number | null;
  rotation: number;
  cropped: boolean;
}

export interface CanvasItem extends PageImage {
  selected: boolean;
  frontText: string;
  backText: string;
  extraText: string;
  transforming?: boolean;
  /** Bumped after in-place disk transforms (rotate/crop) to bust asset protocol cache. */
  revision?: number;
}

export interface CardSubmission {
  id: string;
  imagePath: string;
  imageName: string;
  frontText: string;
  backText: string;
  extraText: string | null;
}

export interface PdfMetadata {
  path: string;
  fileName: string;
  pageCount: number;
  fileSizeBytes: number;
  title: string | null;
  frontMatterPages?: number;
}

export interface MarkdownPdfResult {
  pdfPath: string;
  pageCount: number;
  frontMatterPages: number;
  bodyStartPage: number;
  tocEntryCount: number;
  engineUsed: string;
  htmlPreview: string;
}

export interface MarkdownLayoutMetrics {
  pageCount: number;
  frontMatterPages: number;
  tocPages: number[];
}

export interface AnkiStatus {
  connected: boolean;
  version: number | null;
  deckCount: number;
  error: string | null;
}

export interface AnkiMetadata {
  decks: string[];
  models: string[];
  modelFields: Record<string, string[]>;
}

export interface AnkiPushSummary {
  added: number;
  skippedDuplicates: number;
  failed: number;
  errors: string[];
  deckName: string;
}

export interface ApkgExportSummary {
  outputPath: string;
  cardCount: number;
  sizeBytes: number;
  deckName: string;
}

export interface StageProgressEvent {
  stage: PipelineStage;
  status: "running" | "completed" | "error" | "cancelled";
  current: number;
  total: number;
  percent: number;
  message: string;
}

export interface ImageReadyEvent {
  image: PageImage;
  index: number;
  total: number;
}

export interface UserPreferences {
  lastPreset: PipelinePreset;
  themeMode: "dark" | "light";
  uiLocale: "en" | "ar";
  markdown: MarkdownOptions;
  images: ImageOptions;
  anki: AnkiOptions;
  ankiConnectUrl: string;
}

export const PIPELINE_STAGES: PipelineStage[] = [
  "markdown",
  "pdf",
  "images",
  "anki",
];

export const PRESET_DEFINITIONS: Record<
  PipelinePreset,
  {
    id: PipelinePreset;
    label: string;
    shortLabel: string;
    stages: PipelineStage[];
    description: string;
  }
> = {
  "full-flow": {
    id: "full-flow",
    label: "Full Flow",
    shortLabel: "MD → Anki",
    stages: ["markdown", "pdf", "images", "anki"],
    description: "Markdown → PDF → Images → Anki",
  },
  "pdf-to-anki": {
    id: "pdf-to-anki",
    label: "PDF to Anki",
    shortLabel: "PDF → Anki",
    stages: ["pdf", "images", "anki"],
    description: "PDF → Images → Anki",
  },
  "images-to-anki": {
    id: "images-to-anki",
    label: "Images to Anki",
    shortLabel: "Images → Anki",
    stages: ["images", "anki"],
    description: "Images → Anki",
  },
  "md-to-pdf": {
    id: "md-to-pdf",
    label: "MD to PDF",
    shortLabel: "MD → PDF",
    stages: ["markdown", "pdf"],
    description: "Markdown → PDF",
  },
};

export const PDF_THEMES: Array<{
  id: PdfTheme;
  name: string;
  subtitle: string;
  badge: string;
  isRtl: boolean;
  isDark: boolean;
  swatches: [string, string, string];
}> = [
  {
    id: "arabic-book",
    name: "Arabic Book (RTL)",
    subtitle: "Primary · Amiri serif, gold borders & Quran callouts",
    badge: "RTL · Primary",
    isRtl: true,
    isDark: false,
    swatches: ["#FFFFFF", "#123A2C", "#D4AF37"],
  },
  {
    id: "arabic-book-dark",
    name: "Arabic Book Dark (RTL)",
    subtitle: "Night mode · Charcoal paper, emerald & antique gold",
    badge: "RTL · Dark",
    isRtl: true,
    isDark: true,
    swatches: ["#0F1115", "#6EE7B7", "#D4AF37"],
  },
  {
    id: "academic-clean",
    name: "Academic Clean",
    subtitle: "Crisp white paper, indigo headings, clear tables",
    badge: "LTR",
    isRtl: false,
    isDark: false,
    swatches: ["#FFFFFF", "#0F172A", "#6366F1"],
  },
  {
    id: "minimal-dark",
    name: "Minimal Dark",
    subtitle: "Low-glare Obsidian canvas for Anki Night Mode",
    badge: "Dark",
    isRtl: false,
    isDark: true,
    swatches: ["#0F1115", "#E2E8F0", "#6366F1"],
  },
  {
    id: "compact-study-sheet",
    name: "Compact Study Sheet",
    subtitle: "High-density cheat sheet layout with tight margins",
    badge: "Dense",
    isRtl: false,
    isDark: false,
    swatches: ["#FFFFFF", "#312E81", "#4F46E5"],
  },
];

export const DEFAULT_PREFERENCES: UserPreferences = {
  lastPreset: "full-flow",
  themeMode: "dark",
  uiLocale: "en",
  markdown: {
    title: "مذكرة دراسية",
    description: "ملخص منظم للمراجعة والحفظ",
    theme: "arabic-book",
    pageSize: "a5",
    margins: "normal",
    fontScale: 1.0,
    rtl: true,
    includeCover: true,
    includeToc: true,
    dropFirstH1: true,
    sourceFilePath: null,
    imagesDir: null,
  },
  images: {
    dpi: 200,
    format: "png",
    resizeEnabled: false,
    maxWidth: 1600,
    compressEnabled: false,
    quality: 85,
  },
  anki: {
    deckName: "Study::Notes",
    modelName: "Basic",
    fieldMapping: {
      imageField: "Front",
      promptField: "Back",
      extraField: null,
    },
    tags: ["image-note"],
    allowDuplicate: false,
    embedDedupeMarker: true,
  },
  ankiConnectUrl: "http://127.0.0.1:8765",
};
