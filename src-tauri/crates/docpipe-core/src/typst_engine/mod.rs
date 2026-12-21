mod layout;
mod markdown_converter;
mod markup;
mod template;
mod world;

#[cfg(test)]
mod tests;

pub use layout::measure_markdown_layout;

use crate::cancel::CancelToken;
use crate::types::{
    MarkdownOptions, MarkdownPdfResult, PipelineError, PipelineStage, Result, StageProgressEvent,
};
use layout::detect_front_matter_pages;
use std::path::Path;
use template::build_typst_document;
use typst_pdf::PdfOptions;
use world::compile_typst_to_paged;

/// Compile Markdown + Obsidian syntax directly to a PDF file in 100% pure Rust via embedded `typst` + `typst-pdf`
/// (zero external `weasyprint` or `chromium` CLI required!).
pub fn render_markdown_to_pdf_typst(
    markdown: &str,
    opts: &MarkdownOptions,
    output_pdf_path: &Path,
    html_preview: String,
) -> Result<MarkdownPdfResult> {
    render_markdown_to_pdf_typst_with_progress(
        markdown,
        opts,
        output_pdf_path,
        html_preview,
        |_| {},
    )
}

/// Compile Markdown + Obsidian syntax directly to a PDF file while streaming real milestone progress events.
pub fn render_markdown_to_pdf_typst_with_progress<F>(
    markdown: &str,
    opts: &MarkdownOptions,
    output_pdf_path: &Path,
    html_preview: String,
    on_progress: F,
) -> Result<MarkdownPdfResult>
where
    F: FnMut(StageProgressEvent),
{
    render_markdown_to_pdf_typst_with_cancel(
        markdown,
        opts,
        output_pdf_path,
        html_preview,
        &CancelToken::new(),
        on_progress,
    )
}

/// Compile Markdown + Obsidian syntax directly to a PDF file while streaming progress events and checking cancellation.
pub fn render_markdown_to_pdf_typst_with_cancel<F>(
    markdown: &str,
    opts: &MarkdownOptions,
    output_pdf_path: &Path,
    html_preview: String,
    cancel: &CancelToken,
    mut on_progress: F,
) -> Result<MarkdownPdfResult>
where
    F: FnMut(StageProgressEvent),
{
    cancel.check()?;
    on_progress(StageProgressEvent {
        stage: PipelineStage::Markdown,
        status: "running".to_string(),
        current: 1,
        total: 6,
        percent: 22.0,
        message: "Converting Markdown & resolving embedded images...".to_string(),
    });
    let full = build_typst_document(markdown, opts, true);

    cancel.check()?;
    on_progress(StageProgressEvent {
        stage: PipelineStage::Pdf,
        status: "running".to_string(),
        current: 2,
        total: 6,
        percent: 38.0,
        message: "Laying out paginated PDF document...".to_string(),
    });
    let mut doc = compile_typst_to_paged(full.source, full.vfiles)?;
    cancel.check()?;
    let page_count = (doc.pages().len() as u32).max(1);

    // Measure exact front-matter pages (Cover + all TOC pages, including multi-page TOCs) directly
    // from the compiled full document via the `<docpipe-body-start>` marker.
    let front_matter_pages =
        detect_front_matter_pages(&doc, opts, full.toc_entry_count, page_count);
    let body_start_page = (front_matter_pages + 1).min(page_count);

    // Embed front-matter count in PDF keywords so re-opening this PDF in "PDF to Anki" also excludes Cover & TOC
    if front_matter_pages > 0 {
        doc.info_mut()
            .keywords
            .push(format!("docpipe-front-matter:{front_matter_pages}").into());
    }

    cancel.check()?;
    on_progress(StageProgressEvent {
        stage: PipelineStage::Pdf,
        status: "running".to_string(),
        current: 3,
        total: 6,
        percent: 72.0,
        message: format!("Exporting PDF ({page_count} pages)..."),
    });
    let pdf_bytes = typst_pdf::pdf(&doc, &PdfOptions::default()).map_err(|errors| {
        let joined = errors
            .iter()
            .map(|e| e.message.to_string())
            .collect::<Vec<_>>()
            .join("; ");
        PipelineError::MarkdownPdf(format!("Typst PDF export error: {joined}"))
    })?;

    cancel.check()?;
    on_progress(StageProgressEvent {
        stage: PipelineStage::Pdf,
        status: "running".to_string(),
        current: 4,
        total: 6,
        percent: 90.0,
        message: "Writing PDF file to disk...".to_string(),
    });
    if let Some(parent) = output_pdf_path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    cancel.check()?;
    std::fs::write(output_pdf_path, &pdf_bytes)?;

    Ok(MarkdownPdfResult {
        pdf_path: output_pdf_path.to_string_lossy().to_string(),
        page_count,
        front_matter_pages,
        body_start_page,
        toc_entry_count: full.toc_entry_count,
        engine_used: "typst-embedded".to_string(),
        html_preview,
    })
}
