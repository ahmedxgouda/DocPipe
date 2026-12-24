mod html_compiler;
mod image_resolver;
mod obsidian;
mod theme_css;
mod toc;

#[cfg(test)]
mod tests;

pub use html_compiler::{
    compile_markdown_document, find_missing_images, markdown_to_html_document, CompiledDocument,
};
pub use theme_css::build_theme_css;
pub use toc::TocEntry;

pub(crate) use image_resolver::VaultImageResolver;
pub(crate) use obsidian::{
    default_callout_title, isolate_standalone_br_lines, normalize_headings,
    strip_obsidian_comments, strip_yaml_frontmatter,
};

use crate::cancel::CancelToken;
use crate::types::{
    MarkdownOptions, MarkdownPdfResult, PipelineStage, Result, StageProgressEvent,
};
use crate::typst_engine::render_markdown_to_pdf_typst_with_cancel;
use std::path::Path;

/// Render Markdown content to a Book PDF (with Cover + Index/TOC if enabled) in 100% pure Rust
/// via embedded `typst` + `typst-pdf` and bundled Arabic/Latin fonts (zero external CLI tools!).
pub fn render_markdown_to_pdf(
    markdown: &str,
    opts: &MarkdownOptions,
    output_pdf_path: &Path,
) -> Result<MarkdownPdfResult> {
    render_markdown_to_pdf_with_progress(markdown, opts, output_pdf_path, |_| {})
}

/// Render Markdown content to a Book PDF while emitting stage progress updates across compilation phases.
pub fn render_markdown_to_pdf_with_progress<F>(
    markdown: &str,
    opts: &MarkdownOptions,
    output_pdf_path: &Path,
    on_progress: F,
) -> Result<MarkdownPdfResult>
where
    F: FnMut(StageProgressEvent),
{
    render_markdown_to_pdf_with_cancel(
        markdown,
        opts,
        output_pdf_path,
        &CancelToken::new(),
        on_progress,
    )
}

/// Render Markdown content to a Book PDF while streaming progress updates and respecting cancellation.
pub fn render_markdown_to_pdf_with_cancel<F>(
    markdown: &str,
    opts: &MarkdownOptions,
    output_pdf_path: &Path,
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
        current: 0,
        total: 6,
        percent: 10.0,
        message: "Compiling Markdown & theme stylesheet...".to_string(),
    });
    let html_preview = markdown_to_html_document(markdown, opts);
    cancel.check()?;
    render_markdown_to_pdf_typst_with_cancel(
        markdown,
        opts,
        output_pdf_path,
        html_preview,
        cancel,
        on_progress,
    )
}
