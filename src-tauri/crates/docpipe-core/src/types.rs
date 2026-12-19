use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum PipelineError {
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),
    #[error("Invalid page range: {0}")]
    InvalidPageRange(String),
    #[error("Markdown to PDF conversion failed: {0}")]
    MarkdownPdf(String),
    #[error("PDF rasterization failed: {0}")]
    PdfRaster(String),
    #[error("Image processing failed: {0}")]
    ImageProcess(String),
    #[error("AnkiConnect error: {0}")]
    AnkiConnect(String),
    #[error("APKG export failed: {0}")]
    ApkgExport(String),
    #[error("Serialization error: {0}")]
    Serde(#[from] serde_json::Error),
    #[error("HTTP error: {0}")]
    Http(#[from] reqwest::Error),
    #[error("Pipeline cancelled")]
    Cancelled,
}

pub type Result<T> = std::result::Result<T, PipelineError>;

/// The 4 composable stages of the unified pipeline bar.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum PipelineStage {
    Markdown,
    Pdf,
    Images,
    Anki,
}

/// Quick-preset workflows matching the 4 pills in the header.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum PipelinePreset {
    FullFlow,
    PdfToAnki,
    ImagesToAnki,
    MdToPdf,
}

impl PipelinePreset {
    pub fn stages(&self) -> Vec<PipelineStage> {
        match self {
            Self::FullFlow => vec![
                PipelineStage::Markdown,
                PipelineStage::Pdf,
                PipelineStage::Images,
                PipelineStage::Anki,
            ],
            Self::PdfToAnki => vec![
                PipelineStage::Pdf,
                PipelineStage::Images,
                PipelineStage::Anki,
            ],
            Self::ImagesToAnki => vec![PipelineStage::Images, PipelineStage::Anki],
            Self::MdToPdf => vec![PipelineStage::Markdown, PipelineStage::Pdf],
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum PdfTheme {
    ArabicBook,
    ArabicBookDark,
    AcademicClean,
    MinimalDark,
    CompactStudySheet,
}

impl Default for PdfTheme {
    fn default() -> Self {
        Self::ArabicBook
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum PageSize {
    A4,
    A5,
    Letter,
}

impl Default for PageSize {
    fn default() -> Self {
        Self::A5
    }
}

impl PageSize {
    pub fn css_value(&self) -> &'static str {
        match self {
            Self::A4 => "A4",
            Self::A5 => "A5",
            Self::Letter => "Letter",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum PageMargins {
    Compact,
    Normal,
    Wide,
}

impl Default for PageMargins {
    fn default() -> Self {
        Self::Normal
    }
}

impl PageMargins {
    pub fn css_value(&self) -> &'static str {
        match self {
            Self::Compact => "12mm 12mm 12mm 12mm",
            Self::Normal => "18mm 16mm 18mm 16mm",
            Self::Wide => "24mm 22mm 24mm 22mm",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MarkdownOptions {
    pub title: String,
    pub description: String,
    pub theme: PdfTheme,
    pub page_size: PageSize,
    pub margins: PageMargins,
    #[serde(default = "default_font_scale")]
    pub font_scale: f32,
    pub rtl: bool,
    pub include_cover: bool,
    pub include_toc: bool,
    pub drop_first_h1: bool,
    pub source_file_path: Option<String>,
    #[serde(default)]
    pub images_dir: Option<String>,
}

fn default_font_scale() -> f32 {
    1.0
}

impl Default for MarkdownOptions {
    fn default() -> Self {
        Self {
            title: "مذكرة دراسية".to_string(),
            description: "ملخص منظم للمراجعة والحفظ".to_string(),
            theme: PdfTheme::ArabicBook,
            page_size: PageSize::A5,
            margins: PageMargins::Normal,
            font_scale: 1.0,
            rtl: true,
            include_cover: true,
            include_toc: true,
            drop_first_h1: true,
            source_file_path: None,
            images_dir: None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ImageFormat {
    Png,
    Webp,
}

impl Default for ImageFormat {
    fn default() -> Self {
        Self::Png
    }
}

impl ImageFormat {
    pub fn extension(&self) -> &'static str {
        match self {
            Self::Png => "png",
            Self::Webp => "webp",
        }
    }

    pub fn mime_type(&self) -> &'static str {
        match self {
            Self::Png => "image/png",
            Self::Webp => "image/webp",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageOptions {
    pub dpi: u32,
    pub format: ImageFormat,
    pub resize_enabled: bool,
    pub max_width: u32,
    pub compress_enabled: bool,
    pub quality: u8,
}

impl Default for ImageOptions {
    fn default() -> Self {
        Self {
            dpi: 200,
            format: ImageFormat::Png,
            resize_enabled: false,
            max_width: 1600,
            compress_enabled: false,
            quality: 85,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FieldMapping {
    pub image_field: String,
    pub prompt_field: String,
    pub extra_field: Option<String>,
}

impl Default for FieldMapping {
    fn default() -> Self {
        Self {
            image_field: "Front".to_string(),
            prompt_field: "Back".to_string(),
            extra_field: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnkiOptions {
    pub deck_name: String,
    pub model_name: String,
    pub field_mapping: FieldMapping,
    pub tags: Vec<String>,
    pub allow_duplicate: bool,
    pub embed_dedupe_marker: bool,
}

impl Default for AnkiOptions {
    fn default() -> Self {
        Self {
            deck_name: "Default".to_string(),
            model_name: "Basic".to_string(),
            field_mapping: FieldMapping::default(),
            tags: vec!["image-note".to_string()],
            allow_duplicate: false,
            embed_dedupe_marker: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PageImage {
    pub id: String,
    pub page_number: u32,
    pub name: String,
    pub path: String,
    pub thumbnail_data_url: String,
    pub width: u32,
    pub height: u32,
    pub size_bytes: u64,
    pub format: ImageFormat,
    pub dpi: Option<u32>,
    pub rotation: u16,
    pub cropped: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CardSubmission {
    pub id: String,
    pub image_path: String,
    pub image_name: String,
    pub front_text: String,
    pub back_text: String,
    pub extra_text: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PdfMetadata {
    pub path: String,
    pub file_name: String,
    pub page_count: u32,
    pub file_size_bytes: u64,
    pub title: Option<String>,
    #[serde(default)]
    pub front_matter_pages: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MarkdownPdfResult {
    pub pdf_path: String,
    pub page_count: u32,
    pub front_matter_pages: u32,
    pub body_start_page: u32,
    pub toc_entry_count: usize,
    pub engine_used: String,
    pub html_preview: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MarkdownLayoutMetrics {
    pub page_count: u32,
    pub front_matter_pages: u32,
    pub toc_pages: Vec<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnkiStatus {
    pub connected: bool,
    pub version: Option<u32>,
    pub deck_count: usize,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnkiMetadata {
    pub decks: Vec<String>,
    pub models: Vec<String>,
    pub model_fields: HashMap<String, Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnkiPushSummary {
    pub added: usize,
    pub skipped_duplicates: usize,
    pub failed: usize,
    pub errors: Vec<String>,
    pub deck_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApkgExportSummary {
    pub output_path: String,
    pub card_count: usize,
    pub size_bytes: u64,
    pub deck_name: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ImageTransformOp {
    Rotate90Cw,
    Rotate90Ccw,
    AutoCropMargins,
}

/// Emitted as `pipeline://stage-progress` during background execution.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StageProgressEvent {
    pub stage: PipelineStage,
    pub status: String, // "running" | "completed" | "error" | "cancelled"
    pub current: usize,
    pub total: usize,
    pub percent: f32,
    pub message: String,
}

/// Emitted as `pipeline://image-ready` as each page/image becomes ready.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageReadyEvent {
    pub image: PageImage,
    pub index: usize,
    pub total: usize,
}

/// Persisted user preferences saved locally in app config directory.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserPreferences {
    pub last_preset: PipelinePreset,
    pub theme_mode: String, // "dark" | "light"
    #[serde(default = "default_ui_locale")]
    pub ui_locale: String, // "en" | "ar"
    pub markdown: MarkdownOptions,
    pub images: ImageOptions,
    pub anki: AnkiOptions,
    pub anki_connect_url: String,
}

fn default_ui_locale() -> String {
    "en".to_string()
}

impl Default for UserPreferences {
    fn default() -> Self {
        Self {
            last_preset: PipelinePreset::FullFlow,
            theme_mode: "dark".to_string(),
            ui_locale: "en".to_string(),
            markdown: MarkdownOptions::default(),
            images: ImageOptions::default(),
            anki: AnkiOptions::default(),
            anki_connect_url: "http://127.0.0.1:8765".to_string(),
        }
    }
}
