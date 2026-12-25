use super::*;
use crate::types::{PageSize, PdfTheme};

#[test]
fn converts_quran_callout_obsidian_highlights_and_toc() {
    let md = "---\ntags: [arabic]\n---\n# العنوان\n\n## الفصل الأول\n\nنص ==مهم جداً== ورابط [[ملاحظة|الدرس السابق]] %%تعليق مخفي%%\n\n> [!quran] سورة الفاتحة\n> بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ\n\n> [!info] فائدة\n> محتوى ==مظلل==\n";
    let compiled = compile_markdown_document(md, &MarkdownOptions::default());
    assert!(compiled.full_html.contains("class=\"cover\""));
    assert!(compiled.full_html.contains("class=\"toc-page\""));
    assert!(compiled.full_html.contains("فهرس المحتويات"));
    assert!(compiled.full_html.contains("class=\"quran-callout\""));
    assert!(compiled.full_html.contains("<mark>مهم جداً</mark>"));
    assert!(compiled.full_html.contains("الدرس السابق"));
    assert!(!compiled.full_html.contains("تعليق مخفي"));
    assert!(compiled
        .full_html
        .contains("class=\"obsidian-callout oc-info\""));
    assert_eq!(
        compiled.toc_entries.iter().filter(|e| e.level >= 2).count(),
        1
    );
}

#[test]
fn preserves_inline_and_fenced_code_without_obsidian_mangling() {
    let md = "## Code Test\n\nInline `==not_mark==` and `[[not_link]]`.\n\n```rust\n// > [!tip] should remain code\nlet eq = a == b;\n```\n\n> A standard quote right after code.\n";
    let html = markdown_to_html_document(
        md,
        &MarkdownOptions {
            theme: PdfTheme::AcademicClean,
            rtl: false,
            include_cover: false,
            include_toc: false,
            ..Default::default()
        },
    );
    assert!(html.contains("<code>==not_mark==</code>"));
    assert!(html.contains("<code>[[not_link]]</code>"));
    assert!(html.contains("&gt; [!tip] should remain code"));
    assert!(html.contains("<blockquote>"));
}

#[test]
fn resolves_images_from_md_dir_images_subdir_and_custom_dir() {
    let root = tempfile::tempdir().unwrap();
    let md_dir = root.path().join("notes");
    let images_sub = md_dir.join("images");
    let custom_dir = root.path().join("my_custom_pics");
    std::fs::create_dir_all(&images_sub).unwrap();
    std::fs::create_dir_all(&custom_dir).unwrap();

    let md_file = md_dir.join("lesson.md");
    std::fs::write(&md_file, "").unwrap();
    std::fs::write(md_dir.join("next_to_md.png"), b"png").unwrap();
    std::fs::write(images_sub.join("in_images_sub.png"), b"png").unwrap();
    std::fs::write(custom_dir.join("in_custom_dir.png"), b"png").unwrap();

    let md = "![[next_to_md.png]]\n\n![sub](in_images_sub.png)\n\n![[in_custom_dir.png|240]]\n\n![[still_missing.png]]\n";

    let opts_no_custom = MarkdownOptions {
        source_file_path: Some(md_file.to_string_lossy().to_string()),
        images_dir: None,
        ..Default::default()
    };
    let missing_before = find_missing_images(md, &opts_no_custom);
    assert_eq!(
        missing_before,
        vec![
            "in_custom_dir.png".to_string(),
            "still_missing.png".to_string()
        ]
    );

    let opts_with_custom = MarkdownOptions {
        source_file_path: Some(md_file.to_string_lossy().to_string()),
        images_dir: Some(custom_dir.to_string_lossy().to_string()),
        ..Default::default()
    };
    let missing_after = find_missing_images(md, &opts_with_custom);
    assert_eq!(missing_after, vec!["still_missing.png".to_string()]);
}

#[test]
fn end_to_end_english_a4_and_arabic_dark_pdfs() {
    let dir = tempfile::tempdir().unwrap();

    let ar_pdf = dir.path().join("arabic_dark.pdf");
    let ar_md = "# قواعد النحو\n\n## الفصل الأول\n\nنص ==مهم== للمراجعة.\n\n> [!quran] سورة الإخلاص\n> قُلْ هُوَ اللَّهُ أَحَدٌ\n\n## الفصل الثاني\n\n> [!info] فائدة\n> محتوى الفصل الثاني.\n";
    let ar_res = render_markdown_to_pdf(
        ar_md,
        &MarkdownOptions {
            title: "قواعد النحو".to_string(),
            description: "نسخة ليلية للمراجعة".to_string(),
            theme: PdfTheme::ArabicBookDark,
            page_size: PageSize::A5,
            font_scale: 1.0,
            include_cover: true,
            include_toc: true,
            rtl: true,
            ..Default::default()
        },
        &ar_pdf,
    )
    .unwrap();
    assert_eq!(ar_res.front_matter_pages, 2);
    assert_eq!(ar_res.body_start_page, 3);

    let en_pdf = dir.path().join("english_a4.pdf");
    let en_md = "# Distributed Systems Engineering Notes\n\n## Architecture & Code\n\nHere is a paragraph with ==highlighted concepts== and inline `let x == y;`.\n\n> [!tip] Important Principle\n> Always separate blockquotes, callouts, and code blocks cleanly.\n\n> \"Simplicity is prerequisite for reliability.\" — Edsger W. Dijkstra\n\n```rust\npub fn process_very_long_pipeline_stage_name_that_must_wrap_cleanly_in_pdf(input: &str) -> Result<String, String> {\n    Ok(format!(\"Processed: {input} == done\"))\n}\n```\n\n## Tables & Lists\n\n| Metric | A4 Value | Notes |\n| --- | --- | --- |\n| Font Scale | 1.24x | Auto-scaled for readability |\n";
    let en_res = render_markdown_to_pdf(
        en_md,
        &MarkdownOptions {
            title: "Distributed Systems Engineering Notes".to_string(),
            description: "A4 Technical Handbook with Code, Quotes & Callouts".to_string(),
            theme: PdfTheme::AcademicClean,
            page_size: PageSize::A4,
            font_scale: 1.15,
            include_cover: true,
            include_toc: true,
            rtl: false,
            ..Default::default()
        },
        &en_pdf,
    )
    .unwrap();
    assert_eq!(
        en_res.front_matter_pages, 2,
        "English A4 Cover + TOC must stay exactly 2 pages without overflowing!"
    );
    assert_eq!(en_res.body_start_page, 3);
}

#[test]
fn emits_monotonic_pdf_render_progress_milestones() {
    let dir = tempfile::tempdir().unwrap();
    let pdf_path = dir.path().join("progress_test.pdf");
    let md = "# Progress Test\n\n## Section 1\n\n- Top level item\n  - Sub item\n";
    let mut percents = Vec::new();
    let res = render_markdown_to_pdf_with_progress(
        md,
        &MarkdownOptions {
            title: "Progress Test".to_string(),
            theme: PdfTheme::AcademicClean,
            include_cover: true,
            include_toc: true,
            rtl: false,
            ..Default::default()
        },
        &pdf_path,
        |ev| percents.push(ev.percent),
    )
    .unwrap();
    assert!(res.page_count >= 1);
    assert!(
        percents.len() >= 5,
        "expected multiple progress milestones, got {percents:?}"
    );
    for w in percents.windows(2) {
        assert!(
            w[1] > w[0],
            "expected strictly increasing progress milestones, got {percents:?}"
        );
    }
}

#[test]
fn cancels_markdown_pdf_render_without_writing_output() {
    let dir = tempfile::tempdir().unwrap();
    let pdf_path = dir.path().join("should_not_exist.pdf");
    let md = "# Cancel Test\n\n## Section 1\n\nBody text.\n";
    let cancel = CancelToken::new();
    let trigger = cancel.clone();

    let res = render_markdown_to_pdf_with_cancel(
        md,
        &MarkdownOptions {
            title: "Cancel Test".to_string(),
            theme: PdfTheme::AcademicClean,
            include_cover: false,
            include_toc: false,
            rtl: false,
            ..Default::default()
        },
        &pdf_path,
        &cancel,
        move |ev| {
            if ev.percent >= 20.0 {
                trigger.cancel();
            }
        },
    );
    assert!(matches!(res, Err(crate::types::PipelineError::Cancelled)));
    assert!(
        !pdf_path.exists(),
        "cancelled PDF render must not write output file"
    );
}

#[test]
fn translates_br_and_blank_lines_inside_blockquotes_and_callouts_in_html() {
    let md = "> Line 1<br>Line 2<br/><br />Line 3\n\n> Para 1\n>\n> <br>\n> **Para 2**\n\n> [!note] Breaks\n> Alpha<br>Beta\n> <br>\n> Gamma\n>\n> Delta with `<br>` code\n\n> بيت يجمع المفاعيل\n> ضربتُ ضربًا خالدًا يوم حبا      والنيلَ خوفًا المفاعيل انصبا\n";
    let html = markdown_to_html_document(
        md,
        &MarkdownOptions {
            theme: PdfTheme::SepiaReader,
            rtl: false,
            include_cover: false,
            include_toc: false,
            ..Default::default()
        },
    );
    assert!(html.contains("Line 1<br>Line 2<br/><br />Line 3"));
    assert!(html.contains("<strong>Para 2</strong>"));
    assert!(html.contains(
        "Alpha<br/>Beta<br/><br/>Gamma<br/><br/>Delta with <code>&lt;br&gt;</code> code"
    ));
    assert!(
        html.contains("بيت يجمع المفاعيل<br />\nضربتُ ضربًا خالدًا يوم حبا\u{00A0}\u{00A0}\u{00A0}\u{00A0}\u{00A0}\u{00A0}والنيلَ خوفًا المفاعيل انصبا"),
        "expected blockquote newline to render as <br /> and preserve 6-space poetry gap, got:\n{html}"
    );
}
