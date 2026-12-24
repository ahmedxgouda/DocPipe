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
    #[error("Update check failed: {0}")]
    UpdateCheck(String),
    #[error("Pipeline cancelled")]
    Cancelled,
}

pub type Result<T> = std::result::Result<T, PipelineError>;
