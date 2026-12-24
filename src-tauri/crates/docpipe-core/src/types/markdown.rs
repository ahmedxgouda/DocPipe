use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum PdfTheme {
    ArabicBook,
    ArabicBookDark,
    ArabicParchment,
    ArabicAndalus,
    ArabicCrimson,
    ArabicMidnight,
    ArabicOliveDark,
    AcademicClean,
    EditorialSerif,
    SepiaReader,
    ForestSage,
    MinimalDark,
    NordSlate,
    ObsidianAmber,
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

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum CoverImageFit {
    Cover,
    Contain,
}

impl Default for CoverImageFit {
    fn default() -> Self {
        Self::Cover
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
    #[serde(default)]
    pub custom_cover_image: Option<String>,
    #[serde(default)]
    pub custom_cover_fit: CoverImageFit,
    #[serde(default)]
    pub custom_cover_overlay_text: bool,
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
            custom_cover_image: None,
            custom_cover_fit: CoverImageFit::Cover,
            custom_cover_overlay_text: false,
            include_toc: true,
            drop_first_h1: true,
            source_file_path: None,
            images_dir: None,
        }
    }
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
