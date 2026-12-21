use super::template::build_typst_document;
use super::world::compile_typst_to_paged;
use crate::types::{MarkdownLayoutMetrics, MarkdownOptions, Result};
use typst::foundations::{Label, NativeElement, Selector, StyleChain};
use typst::model::HeadingElem;
use typst::utils::PicoStr;
use typst_layout::PagedDocument;

/// Inspect the already-compiled Typst document to determine the exact number of front-matter pages
/// (Cover + all TOC pages, even when the TOC spans multiple pages).
pub(super) fn detect_front_matter_pages(
    doc: &PagedDocument,
    opts: &MarkdownOptions,
    toc_entry_count: usize,
    page_count: u32,
) -> u32 {
    if !opts.include_cover && !(opts.include_toc && toc_entry_count > 0) {
        return 0;
    }

    let intro = doc.introspector();
    Label::new(PicoStr::intern("docpipe-body-start"))
        .and_then(|lbl| intro.elements().query_label(lbl).ok())
        .and_then(|c| c.location())
        .and_then(|loc| intro.position(loc))
        .map(|pos| {
            (pos.page.get() as u32)
                .saturating_sub(1)
                .min(page_count.saturating_sub(1))
        })
        .unwrap_or_else(|| {
            ((opts.include_cover as u32)
                + ((opts.include_toc && toc_entry_count > 0) as u32))
                .min(page_count.saturating_sub(1))
        })
}

/// Compile Markdown in-memory with Typst (without PDF serialization) to measure the exact
/// total page count, front-matter page count, and exact 1-based page number of each TOC heading (`h2..h6`).
pub fn measure_markdown_layout(
    markdown: &str,
    opts: &MarkdownOptions,
) -> Result<MarkdownLayoutMetrics> {
    if markdown.trim().is_empty() {
        return Ok(MarkdownLayoutMetrics {
            page_count: 0,
            front_matter_pages: 0,
            toc_pages: Vec::new(),
        });
    }

    let full = build_typst_document(markdown, opts, true);
    let doc = compile_typst_to_paged(full.source, full.vfiles)?;
    let page_count = (doc.pages().len() as u32).max(1);
    let intro = doc.introspector();

    let heading_selector = Selector::Elem(HeadingElem::ELEM, None);
    let mut toc_pages = Vec::new();
    for elem in intro.elements().query(&heading_selector) {
        if let Some(h) = elem.to_packed::<HeadingElem>() {
            let lvl = h.resolve_level(StyleChain::default()).get();
            if lvl >= 2 {
                if let Some(loc) = elem.location() {
                    if let Some(pos) = intro.position(loc) {
                        toc_pages.push(pos.page.get() as u32);
                    }
                }
            }
        }
    }

    let front_matter_pages =
        detect_front_matter_pages(&doc, opts, full.toc_entry_count, page_count);

    Ok(MarkdownLayoutMetrics {
        page_count,
        front_matter_pages,
        toc_pages,
    })
}
