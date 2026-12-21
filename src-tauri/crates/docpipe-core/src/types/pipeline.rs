use super::{AnkiOptions, ImageOptions, MarkdownOptions, PageImage};
use serde::{Deserialize, Serialize};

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
