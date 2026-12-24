use super::markup::{
    count_br_tags, count_only_br_tags, emit_typst_image, escape_typst, escape_typst_string,
    format_callout_line, format_text_with_obsidian, preserve_multi_spaces_typst,
};
use crate::markdown::{
    default_callout_title, isolate_standalone_br_lines, normalize_headings,
    strip_obsidian_comments, strip_yaml_frontmatter, VaultImageResolver,
};
use crate::themes::ThemeSpec;
use crate::types::MarkdownOptions;
use pulldown_cmark::{Alignment, CodeBlockKind, Event, HeadingLevel, Options, Parser, Tag, TagEnd};
use regex::Regex;
use std::collections::HashMap;

/// Replace Obsidian `![[image|width]]` and `[[Note|Alias]]` tokens inside a non-code text chunk
/// with deterministic placeholders so `pulldown-cmark` does not split brackets across events.
#[allow(clippy::too_many_arguments)]
fn replace_wiki_tokens_in_chunk(
    chunk: &str,
    wiki_img_re: &Regex,
    wiki_link_re: &Regex,
    resolver: &mut VaultImageResolver,
    vfiles: &mut HashMap<String, Vec<u8>>,
    is_rtl: bool,
    img_placeholders: &mut Vec<String>,
    link_placeholders: &mut Vec<String>,
) -> String {
    let mut with_imgs = String::new();
    let mut last = 0;
    for caps in wiki_img_re.captures_iter(chunk) {
        let m = caps.get(0).unwrap();
        with_imgs.push_str(&chunk[last..m.start()]);
        let name = caps[1].trim();
        let extra = caps.get(2).map(|c| c.as_str()).unwrap_or("");
        let img_typ = emit_typst_image(name, extra, resolver, vfiles, is_rtl);
        let idx = img_placeholders.len();
        img_placeholders.push(img_typ);
        with_imgs.push_str(&format!("DOCPIPEIMGPLACEHOLDER{idx}END"));
        last = m.end();
    }
    with_imgs.push_str(&chunk[last..]);

    let mut with_links = String::new();
    let mut last2 = 0;
    for caps in wiki_link_re.captures_iter(&with_imgs) {
        let m = caps.get(0).unwrap();
        with_links.push_str(&with_imgs[last2..m.start()]);
        let display = caps
            .get(2)
            .map(|c| c.as_str().trim())
            .unwrap_or_else(|| caps[1].trim());
        let idx = link_placeholders.len();
        link_placeholders.push(format!("#wlink[{}]", escape_typst(display)));
        with_links.push_str(&format!("DOCPIPELINKPLACEHOLDER{idx}END"));
        last2 = m.end();
    }
    with_links.push_str(&with_imgs[last2..]);
    with_links
}

/// Extract Obsidian callout blocks (`> [!type] Title`) outside code fences into placeholders.
fn extract_obsidian_callouts(
    cleaned: &str,
    theme: &ThemeSpec,
    resolver: &mut VaultImageResolver,
    vfiles: &mut HashMap<String, Vec<u8>>,
    is_rtl: bool,
) -> (Vec<String>, Vec<String>) {
    let callout_re =
        Regex::new(r"^>\s*\[!([a-zA-Z-]+)\]([+-]?)\s*(.*)$").expect("valid callout regex");
    let quote_prefix_re = Regex::new(r"^\s*>\s?").expect("valid quote prefix regex");

    let lines: Vec<&str> = cleaned.lines().collect();
    let mut processed_md: Vec<String> = Vec::with_capacity(lines.len());
    let mut callout_blocks: Vec<String> = Vec::new();
    let mut i = 0;
    let mut in_fence = false;

    while i < lines.len() {
        let trimmed = lines[i].trim_start();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            in_fence = !in_fence;
            processed_md.push(lines[i].to_string());
            i += 1;
            continue;
        }
        if !in_fence {
            if let Some(caps) = callout_re.captures(lines[i]) {
                let ctype = caps[1].to_lowercase();
                let header = caps[3].trim();
                let mut raw_body_lines = Vec::new();
                i += 1;
                while i < lines.len() && lines[i].trim_start().starts_with('>') {
                    let line_clean = quote_prefix_re.replace(lines[i], "");
                    raw_body_lines.push(line_clean.into_owned());
                    i += 1;
                }

                // Trim leading and trailing purely-empty lines while preserving interior blank lines & `<br>` spacers.
                let first_non_empty = raw_body_lines.iter().position(|l| !l.trim().is_empty());
                let last_non_empty = raw_body_lines.iter().rposition(|l| !l.trim().is_empty());
                let mut body_lines = Vec::new();
                if let (Some(start), Some(end)) = (first_non_empty, last_non_empty) {
                    for line_clean in &raw_body_lines[start..=end] {
                        if line_clean.trim().is_empty() {
                            body_lines.push("#sym.zws".to_string());
                        } else if let Some(br_count) = count_only_br_tags(line_clean) {
                            for _ in 0..br_count {
                                body_lines.push("#sym.zws".to_string());
                            }
                        } else {
                            body_lines.push(format_callout_line(
                                line_clean,
                                resolver,
                                vfiles,
                                is_rtl,
                            ));
                        }
                    }
                }

                let joined_body = body_lines.join("#linebreak()\n");
                let typst_callout = if ctype == "quran" {
                    format!(
                        "\n#quran_box([{}], [{}])\n",
                        format_text_with_obsidian(header),
                        joined_body
                    )
                } else {
                    let title = if !header.is_empty() {
                        header
                    } else {
                        default_callout_title(&ctype, is_rtl)
                    };
                    let (border_hex, bg_hex) = theme.callout_colors(&ctype);
                    format!(
                        "\n#callout_box(\"{border_hex}\", \"{bg_hex}\", [{}], [{}])\n",
                        format_text_with_obsidian(title),
                        joined_body
                    )
                };

                let idx = callout_blocks.len();
                callout_blocks.push(typst_callout);
                processed_md.push(String::new());
                processed_md.push(format!("DOCPIPECALLOUTPLACEHOLDER{idx}END"));
                processed_md.push(String::new());
                continue;
            }
        }
        processed_md.push(lines[i].to_string());
        i += 1;
    }

    (processed_md, callout_blocks)
}

/// Convert Markdown + Obsidian callouts/highlights/wikilinks/images into Typst body markup.
pub(super) fn markdown_to_typst_body(
    markdown: &str,
    opts: &MarkdownOptions,
    theme: &ThemeSpec,
    resolver: &mut VaultImageResolver,
    vfiles: &mut HashMap<String, Vec<u8>>,
    is_rtl: bool,
) -> (String, usize) {
    let cleaned = isolate_standalone_br_lines(&normalize_headings(&strip_obsidian_comments(
        &strip_yaml_frontmatter(markdown),
    )));
    let (processed_md, callout_blocks) =
        extract_obsidian_callouts(&cleaned, theme, resolver, vfiles, is_rtl);

    let wiki_img_re =
        Regex::new(r"!\[\[([^\]|]+?)(?:\|([^\]]*))?\]\]").expect("valid wiki img regex");
    let wiki_link_re =
        Regex::new(r"\[\[([^\]|]+?)(?:\|([^\]]+))?\]\]").expect("valid wiki link regex");
    let code_span_re = Regex::new(r"`[^`]+`").expect("valid code span regex");

    let mut img_placeholders: Vec<String> = Vec::new();
    let mut link_placeholders: Vec<String> = Vec::new();
    let mut final_md_lines: Vec<String> = Vec::with_capacity(processed_md.len());
    let mut in_fence = false;

    for line in &processed_md {
        let trimmed = line.trim_start();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            in_fence = !in_fence;
            final_md_lines.push(line.clone());
            continue;
        }
        if in_fence {
            final_md_lines.push(line.clone());
            continue;
        }

        // Preserve inline code spans `...`
        let mut rebuilt = String::new();
        let mut span_last = 0;
        for cm in code_span_re.find_iter(line) {
            let chunk = &line[span_last..cm.start()];
            rebuilt.push_str(&replace_wiki_tokens_in_chunk(
                chunk,
                &wiki_img_re,
                &wiki_link_re,
                resolver,
                vfiles,
                is_rtl,
                &mut img_placeholders,
                &mut link_placeholders,
            ));
            rebuilt.push_str(cm.as_str());
            span_last = cm.end();
        }
        rebuilt.push_str(&replace_wiki_tokens_in_chunk(
            &line[span_last..],
            &wiki_img_re,
            &wiki_link_re,
            resolver,
            vfiles,
            is_rtl,
            &mut img_placeholders,
            &mut link_placeholders,
        ));
        final_md_lines.push(rebuilt);
    }

    let md_for_parser = final_md_lines.join("\n");
    let mut parser_opts = Options::empty();
    parser_opts.insert(Options::ENABLE_TABLES);
    parser_opts.insert(Options::ENABLE_FOOTNOTES);
    parser_opts.insert(Options::ENABLE_STRIKETHROUGH);
    parser_opts.insert(Options::ENABLE_TASKLISTS);

    let parser = Parser::new_ext(&md_for_parser, parser_opts);
    let mut out = String::with_capacity(md_for_parser.len() * 2);

    let mut dropped_first_h1 = false;
    let mut skipping_h1 = false;
    let mut toc_count = 0usize;
    let mut h2_seen = 0usize;
    let mut in_code_block = false;
    let mut code_buf = String::new();
    let mut list_stack: Vec<Option<u64>> = Vec::new();
    let mut blockquote_depth: usize = 0;
    let mut last_was_break = false;

    // Table builder state
    let mut in_table = false;
    let mut in_table_head = false;
    let mut table_alignments: Vec<Alignment> = Vec::new();
    let mut table_headers: Vec<String> = Vec::new();
    let mut table_rows: Vec<Vec<String>> = Vec::new();
    let mut current_row: Vec<String> = Vec::new();
    let mut current_cell = String::new();
    let mut in_cell = false;

    // Image link state for standard Markdown ![alt](url)
    let mut pending_md_image: Option<String> = None;
    let mut pending_md_image_alt = String::new();

    let callout_ph_re = Regex::new(r"DOCPIPECALLOUTPLACEHOLDER(\d+)END").unwrap();
    let inline_ph_re = Regex::new(r"DOCPIPE(IMG|LINK)PLACEHOLDER(\d+)END").unwrap();

    for event in parser {
        if skipping_h1 {
            if matches!(event, Event::End(TagEnd::Heading(HeadingLevel::H1))) {
                skipping_h1 = false;
            }
            continue;
        }

        if let Some(ref _img_url) = pending_md_image {
            match event {
                Event::Text(t) | Event::Code(t) => pending_md_image_alt.push_str(&t),
                Event::End(TagEnd::Image) => {
                    let url = pending_md_image.take().unwrap();
                    let decoded = url.replace("%20", " ");
                    let img_typ = emit_typst_image(
                        &decoded,
                        &pending_md_image_alt,
                        resolver,
                        vfiles,
                        is_rtl,
                    );
                    pending_md_image_alt.clear();
                    if in_cell {
                        current_cell.push_str(&img_typ);
                    } else {
                        out.push_str(&img_typ);
                    }
                }
                _ => {}
            }
            continue;
        }

        if in_code_block {
            match event {
                Event::Text(t) => code_buf.push_str(&t),
                Event::End(TagEnd::CodeBlock) => {
                    in_code_block = false;
                    out.push_str(&format!(
                        "\n#code_block(\"{}\")\n\n",
                        escape_typst_string(code_buf.trim_end_matches('\n'))
                    ));
                    code_buf.clear();
                }
                _ => {}
            }
            continue;
        }

        let target: &mut String = if in_cell { &mut current_cell } else { &mut out };

        match event {
            Event::Start(Tag::Heading { level, .. }) => {
                if level == HeadingLevel::H1 && opts.drop_first_h1 && !dropped_first_h1 {
                    dropped_first_h1 = true;
                    skipping_h1 = true;
                    continue;
                }
                let lvl_num = match level {
                    HeadingLevel::H1 => 1,
                    HeadingLevel::H2 => 2,
                    HeadingLevel::H3 => 3,
                    HeadingLevel::H4 => 4,
                    HeadingLevel::H5 => 5,
                    HeadingLevel::H6 => 6,
                };
                if lvl_num >= 2 {
                    toc_count += 1;
                }
                if lvl_num == 2 {
                    if theme.layout.page_break_on_h2 && h2_seen > 0 {
                        target.push_str("\n#pagebreak(weak: true)\n");
                    }
                    h2_seen += 1;
                }
                target.push('\n');
                for _ in 0..lvl_num {
                    target.push('=');
                }
                target.push(' ');
            }
            Event::End(TagEnd::Heading(_)) => {
                target.push_str("\n\n");
            }
            Event::Start(Tag::Paragraph) => {
                last_was_break = false;
            }
            Event::End(TagEnd::Paragraph) => {
                last_was_break = false;
                if !in_cell {
                    if list_stack.is_empty() {
                        target.push_str("\n\n");
                    } else {
                        target.push('\n');
                    }
                }
            }
            Event::Start(Tag::BlockQuote(_)) => {
                blockquote_depth += 1;
                last_was_break = false;
                target.push_str("\n#quote_box[\n");
            }
            Event::End(TagEnd::BlockQuote(_)) => {
                blockquote_depth = blockquote_depth.saturating_sub(1);
                last_was_break = false;
                target.push_str("\n]\n\n");
            }
            Event::Start(Tag::CodeBlock(CodeBlockKind::Fenced(_)))
            | Event::Start(Tag::CodeBlock(CodeBlockKind::Indented)) => {
                in_code_block = true;
                code_buf.clear();
            }
            Event::Start(Tag::List(start)) => {
                if !target.ends_with('\n') {
                    target.push('\n');
                }
                let depth = list_stack.len();
                if depth > 0 {
                    target.push_str("  ");
                }
                target.push_str(&format!("#dp_list({depth})[\n"));
                list_stack.push(start);
            }
            Event::End(TagEnd::List(_)) => {
                list_stack.pop();
                if !target.ends_with('\n') {
                    target.push('\n');
                }
                target.push_str("]\n");
                if list_stack.is_empty() {
                    target.push('\n');
                }
            }
            Event::Start(Tag::Item) => {
                let is_ordered = list_stack.last().copied().flatten().is_some();
                if is_ordered {
                    target.push_str("+ ");
                } else {
                    target.push_str("- ");
                }
            }
            Event::End(TagEnd::Item) => {
                if !target.ends_with('\n') {
                    target.push('\n');
                }
            }
            Event::TaskListMarker(checked) => {
                target.push_str(if checked { "☑ " } else { "☐ " });
            }
            Event::Start(Tag::Strong) => target.push_str("#strong["),
            Event::End(TagEnd::Strong) => target.push(']'),
            Event::Start(Tag::Emphasis) => target.push_str("#emph["),
            Event::End(TagEnd::Emphasis) => target.push(']'),
            Event::Start(Tag::Strikethrough) => target.push_str("#strike["),
            Event::End(TagEnd::Strikethrough) => target.push(']'),
            Event::Start(Tag::Link { dest_url, .. }) => {
                target.push_str(&format!("#link(\"{}\")[", escape_typst_string(&dest_url)));
            }
            Event::End(TagEnd::Link) => target.push(']'),
            Event::Start(Tag::Image { dest_url, .. }) => {
                pending_md_image = Some(dest_url.to_string());
                pending_md_image_alt.clear();
            }
            Event::Code(c) => {
                last_was_break = false;
                target.push_str(&format!("#inline_code(\"{}\")", escape_typst_string(&c)));
            }
            Event::Rule => {
                last_was_break = false;
                target.push_str("\n#fancy_hr()\n\n");
            }
            Event::SoftBreak => {
                if blockquote_depth > 0 {
                    if !last_was_break {
                        target.push_str("#linebreak()\n");
                        last_was_break = true;
                    }
                } else if !last_was_break {
                    target.push(' ');
                }
            }
            Event::HardBreak => {
                if last_was_break {
                    target.push_str("#sym.zws#linebreak()\n");
                } else {
                    target.push_str("#linebreak()\n");
                }
                last_was_break = true;
            }
            Event::Start(Tag::Table(aligns)) => {
                in_table = true;
                table_alignments = aligns;
                table_headers.clear();
                table_rows.clear();
            }
            Event::End(TagEnd::Table) => {
                in_table = false;
                let cols = table_headers
                    .len()
                    .max(table_rows.first().map(|r| r.len()).unwrap_or(1))
                    .max(1);
                let align_str = if table_alignments.is_empty() {
                    if is_rtl { "right" } else { "left" }.to_string()
                } else {
                    let list: Vec<&str> = table_alignments
                        .iter()
                        .map(|a| match a {
                            Alignment::Center => "center",
                            Alignment::Right => "right",
                            Alignment::Left => "left",
                            Alignment::None => {
                                if is_rtl {
                                    "right"
                                } else {
                                    "left"
                                }
                            }
                        })
                        .collect();
                    format!("({},)", list.join(", "))
                };

                out.push_str(&format!(
                    "\n#table(\n  columns: (1fr,) * {cols},\n  align: {align_str},\n  inset: 2.5mm,\n  stroke: 0.6pt + rgb(\"{tbl_border}\"),\n  fill: (_, y) => if y == 0 {{ rgb(\"{tbl_hdr}\") }} else {{ none }},\n",
                    tbl_border = theme.colors.table_border,
                    tbl_hdr = theme.colors.table_hdr_bg,
                ));
                if !table_headers.is_empty() {
                    out.push_str("  table.header(\n");
                    for h in &table_headers {
                        out.push_str(&format!("    [*{}*],\n", h.trim()));
                    }
                    out.push_str("  ),\n");
                }
                for row in &table_rows {
                    for cell in row {
                        out.push_str(&format!("  [{}],\n", cell.trim()));
                    }
                }
                out.push_str(")\n\n");
            }
            Event::Start(Tag::TableHead) => {
                in_table_head = true;
                current_row.clear();
            }
            Event::End(TagEnd::TableHead) => {
                in_table_head = false;
                table_headers = std::mem::take(&mut current_row);
            }
            Event::Start(Tag::TableRow) => {
                current_row.clear();
            }
            Event::End(TagEnd::TableRow) => {
                if in_table && !in_table_head {
                    table_rows.push(std::mem::take(&mut current_row));
                }
            }
            Event::Start(Tag::TableCell) => {
                in_cell = true;
                current_cell.clear();
            }
            Event::End(TagEnd::TableCell) => {
                in_cell = false;
                current_row.push(std::mem::take(&mut current_cell));
            }
            Event::Text(t) => {
                let s = t.as_ref();
                if let Some(caps) = callout_ph_re.captures(s.trim()) {
                    if let Ok(idx) = caps[1].parse::<usize>() {
                        if let Some(block) = callout_blocks.get(idx) {
                            last_was_break = false;
                            target.push_str(block);
                            continue;
                        }
                    }
                }
                if !s.trim().is_empty() {
                    last_was_break = false;
                }
                let format_chunk = |chunk: &str| -> String {
                    let formatted = format_text_with_obsidian(chunk);
                    if blockquote_depth > 0 {
                        preserve_multi_spaces_typst(&formatted)
                    } else {
                        formatted
                    }
                };
                if inline_ph_re.is_match(s) {
                    let mut last = 0;
                    for caps in inline_ph_re.captures_iter(s) {
                        let m = caps.get(0).unwrap();
                        target.push_str(&format_chunk(&s[last..m.start()]));
                        let kind = &caps[1];
                        if let Ok(idx) = caps[2].parse::<usize>() {
                            if kind == "IMG" {
                                if let Some(img_typ) = img_placeholders.get(idx) {
                                    target.push_str(img_typ);
                                }
                            } else if kind == "LINK" {
                                if let Some(link_typ) = link_placeholders.get(idx) {
                                    target.push_str(link_typ);
                                }
                            }
                        }
                        last = m.end();
                    }
                    target.push_str(&format_chunk(&s[last..]));
                } else {
                    target.push_str(&format_chunk(s));
                }
            }
            Event::InlineHtml(html) => {
                let br_count = count_br_tags(html.as_ref());
                for _ in 0..br_count {
                    if last_was_break {
                        target.push_str("#sym.zws#linebreak()");
                    } else {
                        target.push_str("#linebreak()");
                    }
                    last_was_break = true;
                }
            }
            Event::Html(html) => {
                let br_count = count_br_tags(html.as_ref());
                if br_count > 0 {
                    for _ in 0..br_count {
                        target.push_str("\n#v(0.9em)\n");
                    }
                    last_was_break = false;
                }
            }
            _ => {}
        }
    }

    (out, toc_count)
}
