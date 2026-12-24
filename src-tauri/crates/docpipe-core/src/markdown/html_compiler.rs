use super::image_resolver::VaultImageResolver;
use super::obsidian::{
    escape_html, fix_horizontal_rules, isolate_standalone_br_lines, normalize_headings,
    preprocess_callouts, preprocess_obsidian_inline_syntax, preserve_multi_spaces_html,
    separate_blockquotes_and_fences, strip_obsidian_comments, strip_yaml_frontmatter,
};
use super::theme_css::build_theme_css;
use super::toc::{add_heading_ids, build_toc_html, TocEntry};
use crate::themes::islamic_cover::{
    build_islamic_cover_frame_svg, build_islamic_divider_svg, load_custom_cover_data_url,
};
use crate::themes::resolve_theme;
use crate::types::{CoverImageFit, MarkdownOptions};
use pulldown_cmark::{html, Event, Options, Parser, Tag, TagEnd};
use regex::Regex;
use std::path::Path;

#[derive(Debug, Clone)]
pub struct CompiledDocument {
    pub full_html: String,
    pub front_matter_only_html: Option<String>,
    pub toc_entries: Vec<TocEntry>,
}

/// Compile Markdown + Obsidian syntax into a complete book HTML document (with optional Cover & Index/TOC).
pub fn compile_markdown_document(markdown: &str, opts: &MarkdownOptions) -> CompiledDocument {
    let (doc, _) = compile_markdown_with_missing(markdown, opts);
    doc
}

/// Inspect a Markdown document and return any referenced local image names that could NOT be found
/// under the `.md` folder, `./images`, `opts.images_dir`, or the Obsidian vault.
pub fn find_missing_images(markdown: &str, opts: &MarkdownOptions) -> Vec<String> {
    let (_, missing) = compile_markdown_with_missing(markdown, opts);
    missing
}

pub fn markdown_to_html_document(markdown: &str, opts: &MarkdownOptions) -> String {
    compile_markdown_document(markdown, opts).full_html
}

fn compile_markdown_with_missing(
    markdown: &str,
    opts: &MarkdownOptions,
) -> (CompiledDocument, Vec<String>) {
    let theme = resolve_theme(opts.theme);
    let is_rtl = theme.is_rtl(opts.rtl);
    let source_path = opts.source_file_path.as_deref().map(Path::new);
    let custom_images_dir = opts.images_dir.as_deref().map(Path::new);
    let mut resolver = VaultImageResolver::new(source_path, custom_images_dir, is_rtl);

    let step0 = strip_obsidian_comments(&strip_yaml_frontmatter(markdown));
    let step1 = isolate_standalone_br_lines(&normalize_headings(&step0));
    let step2 = preprocess_callouts(&step1, &mut resolver, is_rtl);
    let step3 = resolver.resolve_document_images(&step2);
    let step4 = preprocess_obsidian_inline_syntax(&step3);
    let step5 = fix_horizontal_rules(&separate_blockquotes_and_fences(&step4));

    let mut parser_opts = Options::empty();
    parser_opts.insert(Options::ENABLE_TABLES);
    parser_opts.insert(Options::ENABLE_FOOTNOTES);
    parser_opts.insert(Options::ENABLE_STRIKETHROUGH);
    parser_opts.insert(Options::ENABLE_TASKLISTS);

    let br_re = Regex::new(r"(?i)<br\s*/?>").expect("valid br regex");
    let mut blockquote_depth: usize = 0;
    let mut last_was_break = false;
    let parser = Parser::new_ext(&step5, parser_opts).filter_map(|event| match event {
        Event::Start(Tag::BlockQuote(kind)) => {
            blockquote_depth += 1;
            last_was_break = false;
            Some(Event::Start(Tag::BlockQuote(kind)))
        }
        Event::End(TagEnd::BlockQuote(kind)) => {
            blockquote_depth = blockquote_depth.saturating_sub(1);
            last_was_break = false;
            Some(Event::End(TagEnd::BlockQuote(kind)))
        }
        Event::Start(Tag::Paragraph) => {
            last_was_break = false;
            Some(Event::Start(Tag::Paragraph))
        }
        Event::End(TagEnd::Paragraph) => {
            last_was_break = false;
            Some(Event::End(TagEnd::Paragraph))
        }
        Event::SoftBreak if blockquote_depth > 0 => {
            if last_was_break {
                None
            } else {
                last_was_break = true;
                Some(Event::HardBreak)
            }
        }
        Event::HardBreak => {
            last_was_break = true;
            Some(Event::HardBreak)
        }
        Event::InlineHtml(html_seg) => {
            if br_re.is_match(html_seg.as_ref()) {
                last_was_break = true;
            }
            Some(Event::InlineHtml(html_seg))
        }
        Event::Text(text) if blockquote_depth > 0 => {
            if !text.trim().is_empty() {
                last_was_break = false;
            }
            let preserved = preserve_multi_spaces_html(text.as_ref());
            Some(Event::Text(preserved.into()))
        }
        Event::Code(code) => {
            last_was_break = false;
            Some(Event::Code(code))
        }
        other => Some(other),
    });
    let mut raw_body_html = String::new();
    html::push_html(&mut raw_body_html, parser);

    let (mut body_html, toc_entries) = add_heading_ids(&raw_body_html);

    if opts.drop_first_h1 {
        let h1_re = Regex::new(r"(?s)<h1\b[^>]*>.*?</h1>").expect("valid h1 regex");
        body_html = h1_re.replace(&body_html, "").to_string();
    }

    let css = build_theme_css(opts);
    let lang = if is_rtl { "ar" } else { "en" };
    let dir = if is_rtl { "rtl" } else { "ltr" };

    let cover_section = if opts.include_cover {
        let kicker = if is_rtl {
            r#"<div class="cover-kicker">﷽</div>"#
        } else {
            ""
        };
        let desc_html = if opts.description.trim().is_empty() {
            String::new()
        } else {
            format!(
                r#"<div class="cover-description">{}</div>"#,
                escape_html(opts.description.trim())
            )
        };
        let divider_svg = build_islamic_divider_svg(theme.colors.cover_border);

        let custom_data_url = opts
            .custom_cover_image
            .as_deref()
            .and_then(load_custom_cover_data_url);

        if let Some(data_url) = custom_data_url {
            let fit_cls = match opts.custom_cover_fit {
                CoverImageFit::Cover => "fit-cover",
                CoverImageFit::Contain => "fit-contain",
            };
            let overlay = if opts.custom_cover_overlay_text {
                format!(
                    r#"<div class="cover-overlay-card">
    {kicker}
    <div class="cover-title">{}</div>
    <div class="cover-divider-svg">{divider_svg}</div>
    {desc_html}
  </div>"#,
                    escape_html(&opts.title)
                )
            } else {
                String::new()
            };
            format!(
                r#"<section class="cover custom-cover">
  <img class="custom-cover-img {fit_cls}" src="{data_url}" alt="{}" />
  {overlay}
</section>"#,
                escape_html(&opts.title)
            )
        } else {
            let frame_svg = build_islamic_cover_frame_svg(&theme.colors, opts.page_size);
            format!(
                r#"<section class="cover">
  <div class="cover-ornament-bg">{frame_svg}</div>
  <div class="cover-content">
    {kicker}
    <div class="cover-divider-svg">{divider_svg}</div>
    <div class="cover-title">{}</div>
    <div class="cover-divider-svg">{divider_svg}</div>
    {desc_html}
  </div>
</section>"#,
                escape_html(&opts.title)
            )
        }
    } else {
        String::new()
    };

    let toc_html = build_toc_html(&toc_entries);
    let toc_section = if opts.include_toc && !toc_html.is_empty() {
        let toc_heading = if is_rtl {
            "فهرس المحتويات"
        } else {
            "Table of Contents"
        };
        format!(
            r#"<section class="toc-page">
  <h1 class="toc-title">{toc_heading}</h1>
  {toc_html}
</section>"#
        )
    } else {
        String::new()
    };

    let wrap_html = |inner: &str| -> String {
        format!(
            r#"<!DOCTYPE html>
<html lang="{lang}" dir="{dir}">
<head>
  <meta charset="utf-8" />
  <title>{}</title>
  <style>{css}</style>
</head>
<body>
{inner}
</body>
</html>"#,
            escape_html(&opts.title)
        )
    };

    let full_inner = format!(
        "{cover_section}\n{toc_section}\n<section class=\"content\">\n{body_html}\n</section>"
    );
    let full_html = wrap_html(&full_inner);

    let front_matter_only_html = if !cover_section.is_empty() || !toc_section.is_empty() {
        Some(wrap_html(&format!("{cover_section}\n{toc_section}")))
    } else {
        None
    };

    (
        CompiledDocument {
            full_html,
            front_matter_only_html,
            toc_entries,
        },
        resolver.missing,
    )
}
