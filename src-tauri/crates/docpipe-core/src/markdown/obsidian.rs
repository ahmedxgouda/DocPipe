use super::image_resolver::VaultImageResolver;
use regex::{Captures, Regex};

pub(super) fn escape_html(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

pub(super) fn unescape_html_entities(s: &str) -> String {
    s.replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
}

pub(crate) fn default_callout_title(ctype: &str, is_rtl: bool) -> &'static str {
    if is_rtl {
        match ctype {
            "info" => "معلومة",
            "note" => "ملاحظة",
            "tip" => "إرشاد",
            "hint" => "تلميح",
            "important" => "مهم",
            "warning" => "تحذير",
            "caution" => "احتراز",
            "attention" => "انتباه",
            "danger" => "خطر",
            "error" => "خطأ",
            "bug" => "خلل",
            "success" => "نجاح",
            "check" => "صحيح",
            "done" => "تم",
            "question" => "سؤال",
            "help" => "مساعدة",
            "faq" => "أسئلة شائعة",
            "quote" | "cite" => "اقتباس",
            "example" => "مثال",
            "abstract" | "summary" => "ملخص",
            "tldr" => "خلاصة",
            _ => "",
        }
    } else {
        match ctype {
            "info" => "Info",
            "note" => "Note",
            "tip" => "Tip",
            "hint" => "Hint",
            "important" => "Important",
            "warning" => "Warning",
            "caution" => "Caution",
            "attention" => "Attention",
            "danger" => "Danger",
            "error" => "Error",
            "bug" => "Bug",
            "success" => "Success",
            "check" => "Check",
            "done" => "Done",
            "question" => "Question",
            "help" => "Help",
            "faq" => "FAQ",
            "quote" | "cite" => "Quote",
            "example" => "Example",
            "abstract" | "summary" => "Summary",
            "tldr" => "TL;DR",
            _ => "",
        }
    }
}

/// Strip YAML frontmatter (`---\n...\n---`) at the start of an Obsidian note.
pub(crate) fn strip_yaml_frontmatter(text: &str) -> String {
    let trimmed = text.trim_start_matches('\u{feff}');
    if let Some(rest) = trimmed
        .strip_prefix("---\n")
        .or_else(|| trimmed.strip_prefix("---\r\n"))
    {
        if let Some(end_idx) = rest.find("\n---") {
            let after = &rest[end_idx + 4..];
            return after.trim_start_matches(['\r', '\n']).to_string();
        }
    }
    trimmed.to_string()
}

/// Strip Obsidian `%% ... %%` comments outside fenced code blocks.
pub(crate) fn strip_obsidian_comments(text: &str) -> String {
    let re = Regex::new(r"%%[^%]*%%").expect("valid obsidian comment regex");
    let mut out = Vec::new();
    let mut in_fence = false;
    for line in text.lines() {
        let trimmed = line.trim_start();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            in_fence = !in_fence;
            out.push(line.to_string());
            continue;
        }
        if in_fence {
            out.push(line.to_string());
        } else {
            out.push(re.replace_all(line, "").to_string());
        }
    }
    out.join("\n")
}

/// Strip up to 3 leading spaces from ATX headings and ensure blank lines around them.
pub(crate) fn normalize_headings(text: &str) -> String {
    let atx_re = Regex::new(r"^[ ]{1,3}(#{1,6})(?:\s|$)").expect("valid atx regex");
    let lines: Vec<&str> = text.lines().collect();
    let mut out: Vec<String> = Vec::with_capacity(lines.len() + 8);
    let mut in_code_fence = false;

    for (i, line) in lines.iter().enumerate() {
        let trimmed = line.trim_start();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            in_code_fence = !in_code_fence;
            out.push((*line).to_string());
            continue;
        }
        if !in_code_fence && atx_re.is_match(line) {
            if let Some(prev) = out.last() {
                if !prev.trim().is_empty() {
                    out.push(String::new());
                }
            }
            out.push(line.trim_start().to_string());
            let next = lines.get(i + 1).copied().unwrap_or("");
            if !next.trim().is_empty() {
                out.push(String::new());
            }
        } else {
            out.push((*line).to_string());
        }
    }
    out.join("\n")
}

/// Convert Obsidian `==highlight==` spans and `[[Page|Alias]]` wikilinks on already-escaped text.
pub(super) fn format_inline_obsidian(escaped: &str) -> String {
    let highlight_re = Regex::new(r"==(\S(?:.*?\S)?)==|==(\S)==").expect("valid highlight regex");
    let with_marks = highlight_re.replace_all(escaped, |caps: &Captures| {
        let inner = caps
            .get(1)
            .or_else(|| caps.get(2))
            .map(|m| m.as_str())
            .unwrap_or("");
        format!("<mark>{inner}</mark>")
    });

    let wikilink_re =
        Regex::new(r"\[\[([^\]|]+?)(?:\|([^\]]+))?\]\]").expect("valid wikilink regex");
    let with_links = wikilink_re.replace_all(&with_marks, |caps: &Captures| {
        let display = caps
            .get(2)
            .map(|m| m.as_str().trim())
            .unwrap_or_else(|| caps[1].trim());
        format!(r#"<span class="wikilink">{display}</span>"#)
    });

    let bold_re = Regex::new(r"\*\*(.+?)\*\*").expect("valid bold regex");
    let with_bold = bold_re.replace_all(&with_links, "<strong>$1</strong>");
    let code_re = Regex::new(r"`([^`]+)`").expect("valid inline code regex");
    code_re
        .replace_all(&with_bold, "<code>$1</code>")
        .to_string()
}

/// Apply `==highlight==` and `[[wikilink|alias]]` across Markdown while preserving fenced AND inline code.
pub(super) fn preprocess_obsidian_inline_syntax(text: &str) -> String {
    let highlight_re = Regex::new(r"==(\S(?:.*?\S)?)==|==(\S)==").expect("valid highlight regex");
    let wikilink_re =
        Regex::new(r"\[\[([^\]|]+?)(?:\|([^\]]+))?\]\]").expect("valid wikilink regex");
    let code_span_re = Regex::new(r"`[^`]+`").expect("valid inline code span regex");

    let mut out = Vec::new();
    let mut in_code_fence = false;

    for line in text.lines() {
        let trimmed = line.trim_start();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            in_code_fence = !in_code_fence;
            out.push(line.to_string());
            continue;
        }
        if in_code_fence {
            out.push(line.to_string());
            continue;
        }

        let mut rebuilt = String::with_capacity(line.len());
        let mut last = 0;
        for m in code_span_re.find_iter(line) {
            let chunk = &line[last..m.start()];
            rebuilt.push_str(&transform_obsidian_chunk(
                chunk,
                &highlight_re,
                &wikilink_re,
            ));
            rebuilt.push_str(m.as_str());
            last = m.end();
        }
        rebuilt.push_str(&transform_obsidian_chunk(
            &line[last..],
            &highlight_re,
            &wikilink_re,
        ));
        out.push(rebuilt);
    }

    out.join("\n")
}

fn transform_obsidian_chunk(chunk: &str, highlight_re: &Regex, wikilink_re: &Regex) -> String {
    let step1 = highlight_re.replace_all(chunk, |caps: &Captures| {
        let inner = caps
            .get(1)
            .or_else(|| caps.get(2))
            .map(|m| m.as_str())
            .unwrap_or("");
        format!("<mark>{inner}</mark>")
    });
    wikilink_re
        .replace_all(&step1, |caps: &Captures| {
            let display = caps
                .get(2)
                .map(|m| m.as_str().trim())
                .unwrap_or_else(|| caps[1].trim());
            format!(r#"<span class="wikilink">{}</span>"#, escape_html(display))
        })
        .to_string()
}

/// Convert `<br>`, `<br/>`, `<br />` tags (outside inline code spans) into `<br/>`,
/// while escaping all other HTML and applying Obsidian inline formatting (`==mark==`, `[[link]]`, `**bold**`, `` `code` ``).
pub(super) fn format_inline_obsidian_with_br(raw: &str) -> String {
    let code_span_re = Regex::new(r"`[^`]+`").expect("valid inline code span regex");
    let br_re = Regex::new(r"(?i)<br\s*/?>").expect("valid br regex");

    let mut out = String::with_capacity(raw.len() + 16);
    let mut last = 0;

    for cm in code_span_re.find_iter(raw) {
        let chunk = &raw[last..cm.start()];
        append_non_code_with_br(&mut out, chunk, &br_re);
        let code_inner = &cm.as_str()[1..cm.as_str().len() - 1];
        out.push_str("<code>");
        out.push_str(&escape_html(code_inner));
        out.push_str("</code>");
        last = cm.end();
    }
    append_non_code_with_br(&mut out, &raw[last..], &br_re);
    out
}

/// Preserve runs of 2+ consecutive ASCII spaces using non-breaking spaces so HTML does not collapse them.
pub(super) fn preserve_multi_spaces_html(text: &str) -> String {
    let multi_sp_re = Regex::new(r" {2,}").expect("valid multi-space regex");
    if !multi_sp_re.is_match(text) {
        return text.to_string();
    }
    multi_sp_re
        .replace_all(text, |caps: &Captures| "\u{00A0}".repeat(caps[0].len()))
        .into_owned()
}

fn append_non_code_with_br(out: &mut String, chunk: &str, br_re: &Regex) {
    let mut pos = 0;
    for m in br_re.find_iter(chunk) {
        let piece = preserve_multi_spaces_html(&chunk[pos..m.start()]);
        out.push_str(&format_inline_obsidian(&escape_html(&piece)));
        out.push_str("<br/>");
        pos = m.end();
    }
    let tail = preserve_multi_spaces_html(&chunk[pos..]);
    out.push_str(&format_inline_obsidian(&escape_html(&tail)));
}

/// Returns `Some(n)` if `line` consists solely of whitespace and `n >= 1` `<br>` tags.
fn count_only_br_tags(line: &str) -> Option<usize> {
    let br_re = Regex::new(r"(?i)<br\s*/?>").expect("valid br regex");
    let count = br_re.find_iter(line).count();
    if count > 0 && br_re.replace_all(line, "").trim().is_empty() {
        Some(count)
    } else {
        None
    }
}

/// Prevent standalone `<br>` lines at the start of a block (after a blank line or document start)
/// from opening a CommonMark Type 7 HTML block that swallows subsequent Markdown lines.
pub(crate) fn isolate_standalone_br_lines(text: &str) -> String {
    let prefix_re = Regex::new(r"^((?:\s*>\s?)*)").expect("valid quote prefix regex");
    let lines: Vec<&str> = text.lines().collect();
    let mut out: Vec<String> = Vec::with_capacity(lines.len() + 8);
    let mut in_fence = false;

    for (i, line) in lines.iter().enumerate() {
        let trimmed = line.trim_start();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            in_fence = !in_fence;
            out.push((*line).to_string());
            continue;
        }
        if in_fence {
            out.push((*line).to_string());
            continue;
        }

        out.push((*line).to_string());

        let prefix = prefix_re.find(line).map(|m| m.as_str()).unwrap_or("");
        let rest = &line[prefix.len()..];
        if count_only_br_tags(rest).is_some() {
            let prev_is_blank = if i == 0 {
                true
            } else {
                let prev = lines[i - 1];
                let prev_prefix = prefix_re.find(prev).map(|m| m.as_str()).unwrap_or("");
                prev[prev_prefix.len()..].trim().is_empty()
            };
            if prev_is_blank {
                if let Some(next) = lines.get(i + 1) {
                    let next_prefix = prefix_re.find(next).map(|m| m.as_str()).unwrap_or("");
                    let same_quote_depth = prefix.chars().filter(|&c| c == '>').count()
                        == next_prefix.chars().filter(|&c| c == '>').count();
                    if same_quote_depth && !next[next_prefix.len()..].trim().is_empty() {
                        out.push(prefix.trim_end().to_string());
                    }
                }
            }
        }
    }

    out.join("\n")
}

/// Convert ALL Obsidian `> [!type][+-]? Title` callouts into single-line HTML blocks surrounded
/// by blank lines so CommonMark never swallows surrounding text, code blocks, or blockquotes.
pub(super) fn preprocess_callouts(
    text: &str,
    resolver: &mut VaultImageResolver,
    is_rtl: bool,
) -> String {
    let callout_re =
        Regex::new(r"^>\s*\[!([a-zA-Z-]+)\]([+-]?)\s*(.*)$").expect("valid callout regex");
    let quote_prefix_re = Regex::new(r"^\s*>\s?").expect("valid quote prefix regex");
    let cls_clean_re = Regex::new(r"[^a-z0-9-]").expect("valid class clean regex");

    let lines: Vec<&str> = text.lines().collect();
    let mut out: Vec<String> = Vec::with_capacity(lines.len() + 16);
    let mut i = 0;
    let mut in_fence = false;

    while i < lines.len() {
        let trimmed = lines[i].trim_start();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            in_fence = !in_fence;
            out.push(lines[i].to_string());
            i += 1;
            continue;
        }
        if !in_fence {
            if let Some(caps) = callout_re.captures(lines[i]) {
                let ctype = caps[1].to_lowercase();
                let header = caps[3].trim();
                let mut body_lines = Vec::new();
                i += 1;
                while i < lines.len() && lines[i].trim_start().starts_with('>') {
                    let cleaned = quote_prefix_re.replace(lines[i], "");
                    body_lines.push(cleaned.to_string());
                    i += 1;
                }

                if out.last().map(|s| !s.trim().is_empty()).unwrap_or(false) {
                    out.push(String::new());
                }

                let first_non_empty = body_lines.iter().position(|v| !v.trim().is_empty());
                let last_non_empty = body_lines.iter().rposition(|v| !v.trim().is_empty());
                let mut parts: Vec<String> = Vec::new();
                if let (Some(start), Some(end)) = (first_non_empty, last_non_empty) {
                    for line in &body_lines[start..=end] {
                        if line.trim().is_empty() {
                            parts.push(String::new());
                        } else if let Some(br_count) = count_only_br_tags(line) {
                            for _ in 0..br_count {
                                parts.push(String::new());
                            }
                        } else {
                            parts.push(resolver.render_inline(line));
                        }
                    }
                }

                if ctype == "quran" {
                    let header_html = format_inline_obsidian(&escape_html(header));
                    out.push(format!(
                        r#"<div class="quran-callout"><div class="qc-header">{header_html}</div><div class="qc-text">{}</div></div>"#,
                        parts.join("<br/>")
                    ));
                } else {
                    let cls = format!("oc-{}", cls_clean_re.replace_all(&ctype, ""));
                    let title = if !header.is_empty() {
                        header.to_string()
                    } else {
                        default_callout_title(&ctype, is_rtl).to_string()
                    };
                    let header_html = if title.is_empty() {
                        String::new()
                    } else {
                        format!(
                            r#"<div class="oc-header">{}</div>"#,
                            format_inline_obsidian(&escape_html(&title))
                        )
                    };
                    let body_html = if parts.is_empty() {
                        String::new()
                    } else {
                        format!(r#"<div class="oc-body">{}</div>"#, parts.join("<br/>"))
                    };
                    out.push(format!(
                        r#"<div class="obsidian-callout {cls}">{header_html}{body_html}</div>"#
                    ));
                }

                out.push(String::new());
                continue;
            }
        }
        out.push(lines[i].to_string());
        i += 1;
    }

    out.join("\n")
}

/// Insert blank lines around blockquotes and fenced code blocks so they never merge or collide.
pub(super) fn separate_blockquotes_and_fences(text: &str) -> String {
    let lines: Vec<&str> = text.lines().collect();
    let mut out = Vec::with_capacity(lines.len() + 16);
    let mut in_fence = false;

    for (i, line) in lines.iter().enumerate() {
        let trimmed = line.trim_start();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            if !in_fence {
                if out
                    .last()
                    .map(|s: &String| !s.trim().is_empty())
                    .unwrap_or(false)
                {
                    out.push(String::new());
                }
                out.push((*line).to_string());
                in_fence = true;
            } else {
                out.push((*line).to_string());
                in_fence = false;
                let next = lines.get(i + 1).copied().unwrap_or("");
                if !next.trim().is_empty() {
                    out.push(String::new());
                }
            }
            continue;
        }

        if in_fence {
            out.push((*line).to_string());
            continue;
        }

        out.push((*line).to_string());
        if trimmed.starts_with('>') {
            let next = lines.get(i + 1).copied().unwrap_or("");
            if !next.trim().is_empty() && !next.trim_start().starts_with('>') {
                out.push(String::new());
            }
        }
    }
    out.join("\n")
}

/// Ensure blank lines around `---` / `***` / `___` so they are never misparsed as Setext headings.
pub(super) fn fix_horizontal_rules(text: &str) -> String {
    let rule_re = Regex::new(r"^\s*(?:-{3,}|\*{3,}|_{3,})\s*$").expect("valid rule regex");
    let lines: Vec<&str> = text.lines().collect();
    let mut out: Vec<String> = Vec::with_capacity(lines.len() + 8);
    let mut in_code_fence = false;

    for (i, line) in lines.iter().enumerate() {
        let trimmed = line.trim_start();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            in_code_fence = !in_code_fence;
            out.push((*line).to_string());
            continue;
        }
        if !in_code_fence && rule_re.is_match(line) {
            if let Some(prev) = out.last() {
                if !prev.trim().is_empty() && !rule_re.is_match(prev) {
                    out.push(String::new());
                }
            }
            out.push((*line).to_string());
            let next = lines.get(i + 1).copied().unwrap_or("");
            if !next.trim().is_empty() && !rule_re.is_match(next) {
                out.push(String::new());
            }
        } else {
            out.push((*line).to_string());
        }
    }

    out.join("\n")
}
