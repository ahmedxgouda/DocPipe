import type { PdfThemeDefinition } from "@/interfaces/pdf-theme-definition";
import type { PresetDefinition } from "@/interfaces/preset-definition";
import type { UserPreferences } from "@/interfaces/user-preferences";
import type { PipelinePreset } from "@/types/pipeline-preset";
import type { PipelineStage } from "@/types/pipeline-stage";

export const PIPELINE_STAGES: PipelineStage[] = [
  "markdown",
  "pdf",
  "images",
  "anki",
];

export const PRESET_DEFINITIONS: Record<PipelinePreset, PresetDefinition> = {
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

export const PDF_THEMES: PdfThemeDefinition[] = [
  {
    id: "arabic-book",
    name: "Arabic Book (RTL)",
    subtitle: "Primary · Amiri serif, emerald & gold borders",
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
    id: "arabic-parchment",
    name: "Arabic Parchment (RTL)",
    subtitle: "Warm ivory manuscript · Sepia walnut & bronze gold",
    badge: "RTL · Warm",
    isRtl: true,
    isDark: false,
    swatches: ["#FBF7EE", "#5C3A21", "#B8860B"],
  },
  {
    id: "arabic-andalus",
    name: "Arabic Andalus (RTL)",
    subtitle: "Royal navy & burnished gold on crisp white paper",
    badge: "RTL · Navy",
    isRtl: true,
    isDark: false,
    swatches: ["#FFFFFF", "#1B365D", "#C89B3C"],
  },
  {
    id: "arabic-crimson",
    name: "Arabic Crimson (RTL)",
    subtitle: "Classic leather-bound burgundy & antique gold",
    badge: "RTL · Classic",
    isRtl: true,
    isDark: false,
    swatches: ["#FFFDF9", "#6B1D2F", "#C99738"],
  },
  {
    id: "arabic-midnight",
    name: "Arabic Midnight (RTL)",
    subtitle: "Deep obsidian navy · Sky headings & warm gold",
    badge: "RTL · Dark",
    isRtl: true,
    isDark: true,
    swatches: ["#0C1220", "#7DD3FC", "#E0B354"],
  },
  {
    id: "arabic-olive-dark",
    name: "Arabic Olive Dark (RTL)",
    subtitle: "Calm espresso olive · Sage headings & sand gold",
    badge: "RTL · Dark",
    isRtl: true,
    isDark: true,
    swatches: ["#141612", "#A3C987", "#D4A84F"],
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
