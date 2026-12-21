use crate::types::{PdfMetadata, PipelineError, Result};
use hayro::hayro_syntax::Pdf;
use std::path::Path;
use std::sync::Arc;

/// Inspect a PDF file in 100% pure Rust using `hayro` (zero external `pdfinfo` CLI needed).
pub fn inspect_pdf(pdf_path: &Path) -> Result<PdfMetadata> {
    if !pdf_path.is_file() {
        return Err(PipelineError::PdfRaster(format!(
            "PDF file not found: {}",
            pdf_path.display()
        )));
    }

    let bytes = std::fs::read(pdf_path)?;
    let file_size_bytes = bytes.len() as u64;
    let file_name = pdf_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("document.pdf")
        .to_string();

    let pdf = Pdf::new(Arc::new(bytes))
        .map_err(|e| PipelineError::PdfRaster(format!("Failed to parse PDF: {e:?}")))?;

    let page_count = (pdf.pages().len() as u32).max(1);
    let title = pdf
        .metadata()
        .title
        .as_deref()
        .map(|b| String::from_utf8_lossy(b).trim().to_string())
        .filter(|s| !s.is_empty());

    let front_matter_pages = pdf
        .metadata()
        .keywords
        .as_deref()
        .and_then(|b| {
            let text = String::from_utf8_lossy(b);
            text.split(|c: char| c == ',' || c == ';' || c.is_whitespace())
                .find_map(|tok| tok.trim().strip_prefix("docpipe-front-matter:"))
                .and_then(|n| n.parse::<u32>().ok())
        })
        .map(|n| n.min(page_count.saturating_sub(1)))
        .unwrap_or(0);

    Ok(PdfMetadata {
        path: pdf_path.to_string_lossy().to_string(),
        file_name,
        page_count,
        file_size_bytes,
        title,
        front_matter_pages,
    })
}
