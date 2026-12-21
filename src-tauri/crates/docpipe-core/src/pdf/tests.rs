use super::*;
use crate::cancel::CancelToken;
use crate::markdown::render_markdown_to_pdf;
use crate::types::{ImageOptions, MarkdownOptions, PdfTheme, PipelineError};

#[test]
fn cancels_pdf_rasterization_mid_loop() {
    let dir = tempfile::tempdir().unwrap();
    let pdf_path = dir.path().join("multi.pdf");
    let md = "# Test\n\n## Page One\n\nFirst section.\n\n## Page Two\n\nSecond section.\n\n## Page Three\n\nThird section.\n";
    let rendered = render_markdown_to_pdf(
        md,
        &MarkdownOptions {
            title: "Multi".to_string(),
            theme: PdfTheme::ArabicBook,
            include_cover: true,
            include_toc: false,
            rtl: false,
            ..Default::default()
        },
        &pdf_path,
    )
    .unwrap();
    assert!(rendered.page_count >= 3);

    let out_dir = dir.path().join("pages");
    let cancel = CancelToken::new();
    let cancel_after_first = cancel.clone();
    let mut emitted = 0usize;

    let res = rasterize_pdf_streaming_with_cancel(
        &pdf_path,
        &out_dir,
        "",
        &ImageOptions {
            dpi: 96,
            ..Default::default()
        },
        &cancel,
        |_| {},
        |_| {
            emitted += 1;
            cancel_after_first.cancel();
        },
    );
    assert!(matches!(res, Err(PipelineError::Cancelled)));
    assert_eq!(
        emitted, 1,
        "should stop immediately after first page when cancelled"
    );
}
