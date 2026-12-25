use super::template::build_typst_document;
use super::{measure_markdown_layout, render_markdown_to_pdf_typst};
use crate::themes::{resolve_theme, ALL_THEMES};
use crate::types::{CoverImageFit, MarkdownOptions, PageMargins, PageSize, PdfTheme};

#[test]
fn theme_registry_resolves_all_builtin_themes_consistently() {
    let variants = [
        (PdfTheme::ArabicBook, "arabic-book", false, true, true),
        (
            PdfTheme::ArabicBookDark,
            "arabic-book-dark",
            true,
            true,
            true,
        ),
        (
            PdfTheme::ArabicParchment,
            "arabic-parchment",
            false,
            true,
            true,
        ),
        (PdfTheme::ArabicAndalus, "arabic-andalus", false, true, true),
        (PdfTheme::ArabicCrimson, "arabic-crimson", false, true, true),
        (
            PdfTheme::ArabicMidnight,
            "arabic-midnight",
            true,
            true,
            true,
        ),
        (
            PdfTheme::ArabicOliveDark,
            "arabic-olive-dark",
            true,
            true,
            true,
        ),
        (
            PdfTheme::AcademicClean,
            "academic-clean",
            false,
            false,
            false,
        ),
        (
            PdfTheme::EditorialSerif,
            "editorial-serif",
            false,
            false,
            false,
        ),
        (PdfTheme::SepiaReader, "sepia-reader", false, false, false),
        (PdfTheme::ForestSage, "forest-sage", false, false, false),
        (PdfTheme::MinimalDark, "minimal-dark", true, false, false),
        (PdfTheme::NordSlate, "nord-slate", true, false, false),
        (
            PdfTheme::ObsidianAmber,
            "obsidian-amber",
            true,
            false,
            false,
        ),
        (
            PdfTheme::CompactStudySheet,
            "compact-study-sheet",
            false,
            false,
            false,
        ),
    ];

    assert_eq!(ALL_THEMES.len(), variants.len());
    for (variant, expected_id, is_dark, is_rtl_default, page_break_on_h2) in variants {
        let spec = resolve_theme(variant);
        assert_eq!(spec.id, expected_id);
        assert_eq!(spec.layout.is_dark, is_dark);
        assert_eq!(spec.layout.is_rtl_default, is_rtl_default);
        assert_eq!(spec.layout.page_break_on_h2, page_break_on_h2);
    }

    assert_eq!(
        resolve_theme(PdfTheme::CompactStudySheet).resolve_margins(PageMargins::Wide),
        ("11mm", "11mm")
    );
    assert_eq!(
        resolve_theme(PdfTheme::AcademicClean).resolve_margins(PageMargins::Wide),
        ("22mm", "24mm")
    );
}

#[test]
fn cover_page_font_sizes_ignore_user_font_scale() {
    let md = "## الفصل الأول\n\nنص للمعاينة.\n";
    let base_opts = MarkdownOptions {
        title: "عنوان الكتاب".to_string(),
        description: "وصف الكتاب".to_string(),
        theme: PdfTheme::ArabicParchment,
        page_size: PageSize::A5,
        include_cover: true,
        include_toc: false,
        rtl: true,
        font_scale: 0.8,
        ..Default::default()
    };
    let large_opts = MarkdownOptions {
        font_scale: 1.8,
        ..base_opts.clone()
    };

    let small_doc = build_typst_document(md, &base_opts, true);
    let large_doc = build_typst_document(md, &large_opts, true);

    // Body text scales with user font_scale (11.2 * 0.8 = 8.96pt vs 11.2 * 1.8 = 20.16pt)
    assert!(small_doc.source.contains("size: 8.96pt"));
    assert!(large_doc.source.contains("size: 20.16pt"));

    // Built-in cover uses Islamic ornamental SVGs and classical Amiri font
    for built in [&small_doc, &large_doc] {
        assert!(built.vfiles.contains_key("docpipe_cover_frame.svg"));
        assert!(built.vfiles.contains_key("docpipe_cover_divider.svg"));
        assert!(built
            .source
            .contains("font: (\"Amiri\", \"DejaVu Sans\"), size: 29.00pt, weight: \"bold\""));
        assert!(built
            .source
            .contains("font: (\"Amiri Quran\", \"Amiri\"), size: 20.50pt, fill: rgb(\"#d4a84f\")"));
        assert!(built
            .source
            .contains("size: 12.50pt, fill: rgb(\"#f5ebda\")"));
    }
}

#[test]
fn renders_custom_cover_image_modes_and_falls_back_when_missing() {
    let dir = tempfile::tempdir().unwrap();
    let cover_png = dir.path().join("my_cover.png");
    let img = image::RgbaImage::from_pixel(300, 420, image::Rgba([18, 58, 44, 255]));
    img.save(&cover_png).unwrap();

    let md = "## الفصل الأول\n\nمحتوى الكتاب.\n";

    // 1. Custom cover (cover fit, no overlay)
    let opts_cover = MarkdownOptions {
        title: "كتاب النحو الواضح".to_string(),
        description: "شرح ميسر".to_string(),
        theme: PdfTheme::ArabicBook,
        page_size: PageSize::A5,
        include_cover: true,
        custom_cover_image: Some(cover_png.to_string_lossy().to_string()),
        custom_cover_fit: CoverImageFit::Cover,
        custom_cover_overlay_text: false,
        include_toc: true,
        rtl: true,
        ..Default::default()
    };
    let built = build_typst_document(md, &opts_cover, true);
    assert!(built.vfiles.contains_key("docpipe_custom_cover.png"));
    assert!(built.source.contains(
        "image(\"docpipe_custom_cover.png\", width: 100%, height: 100%, fit: \"cover\")"
    ));
    assert!(!built.source.contains("transparentize"));

    let out_pdf = dir.path().join("custom_cover.pdf");
    let rendered = render_markdown_to_pdf_typst(md, &opts_cover, &out_pdf, String::new()).unwrap();
    assert_eq!(rendered.front_matter_pages, 2);
    assert_eq!(rendered.body_start_page, 3);

    // 2. Custom cover (contain fit + Islamic framed text overlay)
    let opts_overlay = MarkdownOptions {
        custom_cover_fit: CoverImageFit::Contain,
        custom_cover_overlay_text: true,
        ..opts_cover.clone()
    };
    let built_overlay = build_typst_document(md, &opts_overlay, true);
    assert!(built_overlay.source.contains("fit: \"contain\""));
    assert!(built_overlay.source.contains("transparentize(18%)"));
    assert!(built_overlay
        .vfiles
        .contains_key("docpipe_cover_divider.svg"));

    let out_overlay_pdf = dir.path().join("custom_cover_overlay.pdf");
    let rendered_overlay =
        render_markdown_to_pdf_typst(md, &opts_overlay, &out_overlay_pdf, String::new()).unwrap();
    assert_eq!(rendered_overlay.front_matter_pages, 2);

    // 3. Missing custom cover path falls back gracefully to built-in Islamic cover
    let opts_missing = MarkdownOptions {
        custom_cover_image: Some(
            dir.path()
                .join("does_not_exist.png")
                .to_string_lossy()
                .to_string(),
        ),
        ..opts_cover
    };
    let built_fallback = build_typst_document(md, &opts_missing, true);
    assert!(built_fallback
        .vfiles
        .contains_key("docpipe_cover_frame.svg"));
    let out_fallback_pdf = dir.path().join("fallback_cover.pdf");
    render_markdown_to_pdf_typst(md, &opts_missing, &out_fallback_pdf, String::new()).unwrap();
}

#[test]
fn renders_nested_lists_with_guide_lines_across_themes_and_directions() {
    let dir = tempfile::tempdir().unwrap();

    let en_md = r#"## Nested Bullets

- Level 1 item with a longer sentence that wraps cleanly across multiple lines to verify that wrapped text stays aligned and never collides with the vertical shadow line of nested levels.
  - Level 2 child A
    - Level 3 grandchild A1
      - Level 4 great-grandchild A1a
      - Level 4 great-grandchild A1b
    - Level 3 grandchild A2
  - Level 2 child B with wrapped text that also spans more than one line inside a nested level to check spacing and guide continuity.
- Level 1 item 2 (ordered children)
  1. Ordered step one
     - Bullet inside ordered step
       - Deep nested bullet
  2. Ordered step two
- Level 1 task items
  - [x] Completed task
  - [ ] Pending task
- Level 1 many ordered items
  1. Item 1
  2. Item 2
  3. Item 3
  4. Item 4
  5. Item 5
  6. Item 6
  7. Item 7
  8. Item 8
  9. Item 9
  10. Item 10
      - Sub-bullet under double-digit ordered item
"#;

    let ar_md = r#"## القوائم المتداخلة

- عنصر من المستوى الأول بنص طويل نسبياً يلتف على أكثر من سطر للتحقق من عدم تداخل النص الملتف مع خط التظليل العمودي للمستويات الفرعية.
  - عنصر فرعي من المستوى الثاني (أ)
    - عنصر فرعي من المستوى الثالث (أ-١)
      - عنصر فرعي من المستوى الرابع
      - عنصر فرعي آخر من المستوى الرابع
    - عنصر فرعي من المستوى الثالث (أ-٢)
  - عنصر فرعي من المستوى الثاني (ب) بنص طويل يلتف على سطرين للتأكد من وضوح المسافة البادئة واستمرارية الخط.
- عنصر من المستوى الأول يحتوي على قائمة مرقمة
  1. الخطوة الأولى
     - نقطة داخل قائمة مرقمة
       - نقطة متداخلة أعمق
  2. الخطوة الثانية
"#;

    let built_en = build_typst_document(
        en_md,
        &MarkdownOptions {
            title: "Nested List Test".to_string(),
            theme: PdfTheme::AcademicClean,
            page_size: PageSize::A5,
            include_cover: false,
            include_toc: false,
            rtl: false,
            ..Default::default()
        },
        true,
    );
    assert!(built_en.source.contains("#dp_list(0)["));
    assert!(built_en.source.contains("#dp_list(1)["));
    assert!(built_en.source.contains("#dp_list(2)["));
    assert!(built_en.source.contains("#dp_list(3)["));

    let cases = [
        (
            "en_academic_clean.pdf",
            en_md,
            PdfTheme::AcademicClean,
            false,
        ),
        (
            "en_editorial_serif.pdf",
            en_md,
            PdfTheme::EditorialSerif,
            false,
        ),
        ("en_sepia_reader.pdf", en_md, PdfTheme::SepiaReader, false),
        ("en_forest_sage.pdf", en_md, PdfTheme::ForestSage, false),
        ("en_minimal_dark.pdf", en_md, PdfTheme::MinimalDark, false),
        ("en_nord_slate.pdf", en_md, PdfTheme::NordSlate, false),
        (
            "en_obsidian_amber.pdf",
            en_md,
            PdfTheme::ObsidianAmber,
            false,
        ),
        ("en_compact.pdf", en_md, PdfTheme::CompactStudySheet, false),
        ("ar_book.pdf", ar_md, PdfTheme::ArabicBook, true),
        ("ar_book_dark.pdf", ar_md, PdfTheme::ArabicBookDark, true),
        ("ar_parchment.pdf", ar_md, PdfTheme::ArabicParchment, true),
        ("ar_andalus.pdf", ar_md, PdfTheme::ArabicAndalus, true),
        ("ar_crimson.pdf", ar_md, PdfTheme::ArabicCrimson, true),
        ("ar_midnight.pdf", ar_md, PdfTheme::ArabicMidnight, true),
        ("ar_olive_dark.pdf", ar_md, PdfTheme::ArabicOliveDark, true),
    ];

    // Also verify multi-page list breaking preserves guide lines across pages
    let mut long_md = String::from("## Long Nested List\n\n");
    for i in 1..=22 {
        long_md.push_str(&format!(
            "- Parent item {i}\n  - Child item {i}.1\n    - Grandchild item {i}.1.1\n"
        ));
    }
    let long_pdf = dir.path().join("en_multipage.pdf");
    let long_res = render_markdown_to_pdf_typst(
        &long_md,
        &MarkdownOptions {
            title: "Multi-page List".to_string(),
            theme: PdfTheme::AcademicClean,
            page_size: PageSize::A5,
            include_cover: false,
            include_toc: false,
            rtl: false,
            ..Default::default()
        },
        &long_pdf,
        String::new(),
    )
    .unwrap();
    assert!(
        long_res.page_count >= 2,
        "expected long list to break across pages"
    );

    for (fname, md, theme, rtl) in cases {
        let out_pdf = dir.path().join(fname);
        let res = render_markdown_to_pdf_typst(
            md,
            &MarkdownOptions {
                title: fname.to_string(),
                theme,
                page_size: PageSize::A5,
                include_cover: false,
                include_toc: false,
                rtl,
                ..Default::default()
            },
            &out_pdf,
            String::new(),
        )
        .unwrap_or_else(|e| panic!("failed rendering {fname}: {e}"));
        assert!(res.page_count >= 1);
        assert!(std::fs::metadata(&out_pdf).unwrap().len() > 1024);
    }
}

#[test]
fn measures_exact_page_count_and_toc_heading_pages() {
    let dir = tempfile::tempdir().unwrap();

    // Empty markdown yields 0 pages
    let empty = measure_markdown_layout("   \n  ", &MarkdownOptions::default()).unwrap();
    assert_eq!(empty.page_count, 0);
    assert!(empty.toc_pages.is_empty());

    // Document with 2 headings on the same page, then a new chapter on a later page
    let md = r#"# Book Title

## Chapter 1

Short intro paragraph.

### Section 1.1

Another short paragraph on the exact same page as Chapter 1.

## Chapter 2

Second chapter content (starts a new page in ArabicBook theme).
"#;

    let opts_with_fm = MarkdownOptions {
        title: "Book Title".to_string(),
        theme: PdfTheme::ArabicBook,
        page_size: PageSize::A5,
        include_cover: true,
        include_toc: true,
        rtl: true,
        ..Default::default()
    };

    let metrics = measure_markdown_layout(md, &opts_with_fm).unwrap();
    let pdf_path = dir.path().join("measured.pdf");
    let rendered =
        render_markdown_to_pdf_typst(md, &opts_with_fm, &pdf_path, String::new()).unwrap();

    assert_eq!(metrics.page_count, rendered.page_count);
    assert_eq!(metrics.front_matter_pages, rendered.front_matter_pages);
    // 3 TOC headings: Chapter 1 (p.3), Section 1.1 (same page p.3!), Chapter 2 (p.4)
    assert_eq!(metrics.toc_pages.len(), 3);
    assert_eq!(metrics.toc_pages[0], rendered.body_start_page);
    assert_eq!(
        metrics.toc_pages[1], metrics.toc_pages[0],
        "two short headings on the same page must share the same page number, got {:?}",
        metrics.toc_pages
    );
    assert!(
        metrics.toc_pages[2] > metrics.toc_pages[1],
        "Chapter 2 should appear on a later page, got {:?}",
        metrics.toc_pages
    );

    // Without Cover & TOC, page_count and every TOC heading page shift down by front_matter_pages
    let opts_no_fm = MarkdownOptions {
        include_cover: false,
        include_toc: false,
        ..opts_with_fm
    };
    let metrics_no_fm = measure_markdown_layout(md, &opts_no_fm).unwrap();
    assert_eq!(metrics_no_fm.front_matter_pages, 0);
    assert_eq!(
        metrics_no_fm.page_count + metrics.front_matter_pages,
        metrics.page_count
    );
    assert_eq!(metrics_no_fm.toc_pages[0], 1);
    assert_eq!(metrics_no_fm.toc_pages[1], 1);
    assert!(metrics_no_fm.toc_pages[2] >= 2);
}

#[test]
fn excludes_full_multipage_toc_and_persists_front_matter_metadata() {
    let dir = tempfile::tempdir().unwrap();

    // Generate 45 headings so the A5 Table of Contents spans multiple pages (>= 2 TOC pages)
    let mut md = String::from("# Comprehensive Study Book\n\n");
    for i in 1..=45 {
        md.push_str(&format!(
            "### Topic {i}: Detailed Study Concept Heading\n\nSummary text for topic {i}.\n\n"
        ));
    }

    // 1. Cover + Multi-page TOC
    let opts_cover_toc = MarkdownOptions {
        title: "Comprehensive Study Book".to_string(),
        theme: PdfTheme::AcademicClean,
        page_size: PageSize::A5,
        include_cover: true,
        include_toc: true,
        rtl: false,
        ..Default::default()
    };
    let pdf_path = dir.path().join("multipage_toc.pdf");
    let rendered =
        render_markdown_to_pdf_typst(&md, &opts_cover_toc, &pdf_path, String::new()).unwrap();
    let metrics = measure_markdown_layout(&md, &opts_cover_toc).unwrap();

    assert!(
        rendered.front_matter_pages >= 3,
        "expected Cover (1) + multi-page TOC (>=2) >= 3 front-matter pages, got {}",
        rendered.front_matter_pages
    );
    assert_eq!(rendered.front_matter_pages, metrics.front_matter_pages);
    assert_eq!(rendered.body_start_page, rendered.front_matter_pages + 1);
    assert_eq!(
        rendered.body_start_page, metrics.toc_pages[0],
        "body_start_page must match exact first body heading page"
    );

    // Re-inspecting the exported PDF must recover the exact front-matter count for PDF-to-Anki
    let inspected = crate::pdf::inspect_pdf(&pdf_path).unwrap();
    assert_eq!(inspected.page_count, rendered.page_count);
    assert_eq!(inspected.front_matter_pages, rendered.front_matter_pages);

    // 2. Multi-page TOC WITHOUT Cover
    let opts_toc_only = MarkdownOptions {
        include_cover: false,
        ..opts_cover_toc
    };
    let pdf_toc_only = dir.path().join("toc_only.pdf");
    let rendered_toc_only =
        render_markdown_to_pdf_typst(&md, &opts_toc_only, &pdf_toc_only, String::new()).unwrap();
    let metrics_toc_only = measure_markdown_layout(&md, &opts_toc_only).unwrap();
    assert!(
        rendered_toc_only.front_matter_pages >= 2,
        "expected multi-page TOC without cover to have >=2 front-matter pages, got {}",
        rendered_toc_only.front_matter_pages
    );
    assert_eq!(
        rendered_toc_only.body_start_page,
        metrics_toc_only.toc_pages[0]
    );
    let inspected_toc_only = crate::pdf::inspect_pdf(&pdf_toc_only).unwrap();
    assert_eq!(
        inspected_toc_only.front_matter_pages,
        rendered_toc_only.front_matter_pages
    );
}

#[test]
fn translates_br_line_breaks_and_spaces_in_blockquotes_and_callouts() {
    let dir = tempfile::tempdir().unwrap();
    let md = r#"## Blockquotes with Line Breaks

> First line<br>Second line<br/><br />Third line after blank space.

> Paragraph A
>
> <br>
> **Paragraph B** after standalone br.

> Use `<br>` inside inline code safely.

> [!quote] Callout Breaks
> Alpha<br>Beta
> <br>
> Gamma
>
> Delta after empty quote line and `<br>` code.

> بيت يجمع المفاعيل
> ضربتُ ضربًا خالدًا يوم حبا      والنيلَ خوفًا المفاعيل انصبا
"#;

    let opts = MarkdownOptions {
        title: "Blockquote BR Test".to_string(),
        theme: PdfTheme::EditorialSerif,
        page_size: PageSize::A5,
        include_cover: false,
        include_toc: false,
        rtl: false,
        ..Default::default()
    };

    let built = build_typst_document(md, &opts, true);
    assert!(
        built.source.contains("First line#linebreak()Second line#linebreak()#sym.zws#linebreak()Third line after blank space."),
        "expected inline <br> and <br/><br /> in standard blockquote to translate to Typst linebreaks, got:\n{}",
        built.source
    );
    assert!(
        built.source.contains("#v(0.9em)") && built.source.contains("#strong[Paragraph B]"),
        "expected standalone <br> in blockquote to emit spacing without swallowing **Paragraph B**, got:\n{}",
        built.source
    );
    assert!(
        built.source.contains("#inline_code(\"<br>\")"),
        "expected inline code `<br>` to stay literal"
    );
    assert!(
        built.source.contains("Alpha#linebreak()Beta#linebreak()\n#sym.zws#linebreak()\nGamma#linebreak()\n#sym.zws#linebreak()\nDelta"),
        "expected callout <br> and blank quote lines to translate to Typst breaks, got:\n{}",
        built.source
    );
    assert!(
        built.source.contains("بيت يجمع المفاعيل#linebreak()\nضربتُ ضربًا خالدًا يوم حبا#h(1.92em)والنيلَ خوفًا المفاعيل انصبا"),
        "expected multi-line blockquote soft break to emit #linebreak() and preserve multi-space poetry gap, got:\n{}",
        built.source
    );
    assert!(
        !built.source.contains("\\<br\\>"),
        "raw escaped <br> must never leak into rendered Typst output"
    );

    let out_pdf = dir.path().join("blockquote_br.pdf");
    let rendered = render_markdown_to_pdf_typst(md, &opts, &out_pdf, String::new()).unwrap();
    assert!(rendered.page_count >= 1);
    assert!(std::fs::metadata(&out_pdf).unwrap().len() > 1024);
}
