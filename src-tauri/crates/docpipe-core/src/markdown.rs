use crate::cancel::CancelToken;
use crate::types::{
    MarkdownOptions, MarkdownPdfResult, PageSize, PdfTheme, PipelineStage, Result,
    StageProgressEvent,
};
use crate::typst_engine::render_markdown_to_pdf_typst_with_cancel;
use pulldown_cmark::{html, Options, Parser};
use regex::{Captures, Regex};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

const VAULT_SKIP_DIRS: &[&str] = &[".obsidian", ".git", ".trash", ".stfolder", "node_modules"];

#[derive(Debug, Clone)]
pub struct TocEntry {
    pub level: u8,
    pub id: String,
    pub text: String,
}

#[derive(Debug, Clone)]
pub struct CompiledDocument {
    pub full_html: String,
    pub front_matter_only_html: Option<String>,
    pub toc_entries: Vec<TocEntry>,
}

/// Resolves Obsidian `![[image.png]]` and Markdown `![alt](image.png)` images using the exact lookup order:
/// 1. Directory of the `.md` file
/// 2. `./images` subdirectory next to the `.md` file
/// 3. User-specified `images_dir` (direct & recursive)
/// 4. Closest Obsidian vault root (`.obsidian` ancestor)
pub(crate) struct VaultImageResolver {
    base_dir: Option<PathBuf>,
    custom_images_dir: Option<PathBuf>,
    vault_root: Option<PathBuf>,
    cache: HashMap<String, Option<PathBuf>>,
    pub(crate) missing: Vec<String>,
    is_rtl: bool,
}

impl VaultImageResolver {
    pub(crate) fn new(
        source_md_path: Option<&Path>,
        custom_images_dir: Option<&Path>,
        is_rtl: bool,
    ) -> Self {
        let base_dir = source_md_path.and_then(|p| p.parent().map(Path::to_path_buf));
        let vault_root = source_md_path.and_then(|p| {
            p.ancestors()
                .skip(1)
                .find(|dir| dir.join(".obsidian").is_dir())
                .map(Path::to_path_buf)
        });
        Self {
            base_dir,
            custom_images_dir: custom_images_dir
                .filter(|p| !p.as_os_str().is_empty())
                .map(Path::to_path_buf),
            vault_root,
            cache: HashMap::new(),
            missing: Vec::new(),
            is_rtl,
        }
    }

    pub(crate) fn find(&mut self, raw_name: &str) -> Option<PathBuf> {
        let name = raw_name.trim().trim_matches('<').trim_matches('>');
        if name.is_empty()
            || name.starts_with("http://")
            || name.starts_with("https://")
            || name.starts_with("data:")
            || name.starts_with("file://")
        {
            return None;
        }

        if let Some(cached) = self.cache.get(name) {
            return cached.clone();
        }

        let clean_rel = name.trim_start_matches("./").trim_start_matches(".\\");
        let file_name_only = Path::new(clean_rel)
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or(clean_rel);

        let mut found: Option<PathBuf> = None;

        // 0. If absolute path directly exists
        let direct_abs = Path::new(name);
        if direct_abs.is_absolute() && direct_abs.is_file() {
            found = direct_abs.canonicalize().ok().or_else(|| Some(direct_abs.to_path_buf()));
        }

        // 1. Directory of the .md file
        if found.is_none() {
            if let Some(ref base) = self.base_dir {
                for cand in [base.join(clean_rel), base.join(file_name_only)] {
                    if cand.is_file() {
                        found = cand.canonicalize().ok().or(Some(cand));
                        break;
                    }
                }
            }
        }

        // 2. ./images (and ./Images) subdirectory next to the .md file
        if found.is_none() {
            if let Some(ref base) = self.base_dir {
                for sub in ["images", "Images", "attachments", "assets"] {
                    let images_sub = base.join(sub);
                    if images_sub.is_dir() {
                        for cand in [images_sub.join(clean_rel), images_sub.join(file_name_only)] {
                            if cand.is_file() {
                                found = cand.canonicalize().ok().or(Some(cand));
                                break;
                            }
                        }
                        if found.is_none() {
                            found = find_in_dir_recursive(&images_sub, clean_rel, file_name_only);
                        }
                        if found.is_some() {
                            break;
                        }
                    }
                }
            }
        }

        // 3. User-provided custom images directory
        if found.is_none() {
            if let Some(ref custom) = self.custom_images_dir {
                if custom.is_dir() {
                    for cand in [custom.join(clean_rel), custom.join(file_name_only)] {
                        if cand.is_file() {
                            found = cand.canonicalize().ok().or(Some(cand));
                            break;
                        }
                    }
                    if found.is_none() {
                        found = find_in_dir_recursive(custom, clean_rel, file_name_only);
                    }
                }
            }
        }

        // 4. Closest Obsidian vault root
        if found.is_none() {
            if let Some(ref vault) = self.vault_root {
                found = find_in_dir_recursive(vault, clean_rel, file_name_only);
            }
        }

        if found.is_none() && !self.missing.iter().any(|m| m == name) {
            self.missing.push(name.to_string());
        }

        self.cache.insert(name.to_string(), found.clone());
        found
    }

    fn img_html(&mut self, name: &str, extra: &str) -> String {
        let size_re = Regex::new(r"(?i)^(\d+)(?:\s*x\s*(\d+))?$").expect("valid size regex");
        let mut alt = String::new();
        let mut style = String::new();

        let trimmed_extra = extra.trim();
        if !trimmed_extra.is_empty() {
            if let Some(caps) = size_re.captures(trimmed_extra) {
                style.push_str(&format!("width:{}px", &caps[1]));
                if let Some(h) = caps.get(2) {
                    style.push_str(&format!(";height:{}px", h.as_str()));
                }
                alt = Path::new(name)
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or(name)
                    .to_string();
            } else {
                alt = trimmed_extra.to_string();
            }
        }

        if name.starts_with("http://") || name.starts_with("https://") || name.starts_with("data:") {
            let style_attr = if style.is_empty() {
                String::new()
            } else {
                format!(r#" style="{style}""#)
            };
            return format!(
                r#"<img src="{}" alt="{}"{} />"#,
                escape_html(name),
                escape_html(&alt),
                style_attr
            );
        }

        if let Some(path) = self.find(name) {
            let uri = path_to_file_uri(&path);
            let style_attr = if style.is_empty() {
                String::new()
            } else {
                format!(r#" style="{style}""#)
            };
            format!(
                r#"<img src="{}" alt="{}"{} />"#,
                escape_html(&uri),
                escape_html(&alt),
                style_attr
            )
        } else {
            let label = if self.is_rtl {
                "الصورة غير موجودة"
            } else {
                "Image not found"
            };
            format!(
                r#"<span class="missing-image">{label}: {}</span>"#,
                escape_html(name)
            )
        }
    }

    fn render_inline(&mut self, text: &str) -> String {
        let wiki_img_re =
            Regex::new(r"!\[\[([^\]|]+?)(?:\|([^\]]*))?\]\]").expect("valid wikilink image regex");
        let md_img_re = Regex::new(r"!\[([^\]]*)\]\(([^)\s]+)(?:\s+[^)]*)?\)")
            .expect("valid markdown image regex");

        let mut step1 = String::new();
        let mut last = 0;
        for caps in wiki_img_re.captures_iter(text) {
            let m = caps.get(0).unwrap();
            step1.push_str(&text[last..m.start()]);
            let name = caps[1].trim();
            let extra = caps.get(2).map(|c| c.as_str()).unwrap_or("");
            step1.push_str(&format!("__IMG_PLACEHOLDER__{}__{}__", name, extra));
            last = m.end();
        }
        step1.push_str(&text[last..]);

        // Also handle standard Markdown images ![alt](path) inside callouts
        let mut out = String::new();
        let mut pos = 0;
        let combined_re = Regex::new(
            r"__IMG_PLACEHOLDER__(.*?)__(.*?)__|!\[([^\]]*)\]\(([^)\s]+)(?:\s+[^)]*)?\)",
        )
        .expect("valid combined image regex");
        for caps in combined_re.captures_iter(&step1) {
            let m = caps.get(0).unwrap();
            let prefix = &step1[pos..m.start()];
            out.push_str(&format_inline_obsidian(&escape_html(prefix)));
            if let Some(w_name) = caps.get(1) {
                let extra = caps.get(2).map(|c| c.as_str()).unwrap_or("");
                out.push_str(&self.img_html(w_name.as_str(), extra));
            } else if let Some(md_url) = caps.get(4) {
                let alt = caps.get(3).map(|c| c.as_str()).unwrap_or("");
                out.push_str(&self.img_html(md_url.as_str(), alt));
            }
            pos = m.end();
        }
        out.push_str(&format_inline_obsidian(&escape_html(&step1[pos..])));
        let _ = md_img_re;
        out
    }

    fn resolve_document_images(&mut self, text: &str) -> String {
        let wiki_img_re =
            Regex::new(r"!\[\[([^\]|]+?)(?:\|([^\]]*))?\]\]").expect("valid wikilink image regex");
        let md_img_re = Regex::new(r"!\[([^\]]*)\]\(([^)]+)\)")
            .expect("valid markdown image regex");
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
                continue;
            }

            // 1. Resolve Obsidian ![[image.png|300]]
            let mut step1 = String::with_capacity(line.len());
            let mut last = 0;
            for caps in wiki_img_re.captures_iter(line) {
                let m = caps.get(0).unwrap();
                step1.push_str(&line[last..m.start()]);
                let name = caps[1].trim();
                let extra = caps.get(2).map(|c| c.as_str()).unwrap_or("");
                step1.push_str(&self.img_html(name, extra));
                last = m.end();
            }
            step1.push_str(&line[last..]);

            // 2. Resolve standard Markdown ![alt](image.png)
            let mut step2 = String::with_capacity(step1.len());
            let mut last2 = 0;
            for caps in md_img_re.captures_iter(&step1) {
                let m = caps.get(0).unwrap();
                step2.push_str(&step1[last2..m.start()]);
                let alt = caps[1].trim();
                let raw_target = caps[2].trim();
                // Strip optional title `"title"` from `path "title"`
                let target = if raw_target.starts_with('<') {
                    raw_target
                        .split('>')
                        .next()
                        .unwrap_or(raw_target)
                        .trim_start_matches('<')
                } else {
                    raw_target.split_whitespace().next().unwrap_or(raw_target)
                };
                // Decode URL-encoded spaces (%20) common in pasted Markdown links
                let decoded_target = target.replace("%20", " ");
                step2.push_str(&self.img_html(&decoded_target, alt));
                last2 = m.end();
            }
            step2.push_str(&step1[last2..]);
            out.push(step2);
        }

        out.join("\n")
    }
}

fn find_in_dir_recursive(dir: &Path, full_rel: &str, file_name: &str) -> Option<PathBuf> {
    let entries = std::fs::read_dir(dir).ok()?;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            let name = entry.file_name();
            if let Some(s) = name.to_str() {
                if VAULT_SKIP_DIRS.contains(&s) {
                    continue;
                }
            }
            if let Some(found) = find_in_dir_recursive(&path, full_rel, file_name) {
                return Some(found);
            }
        } else if path.is_file() {
            if let Some(fname) = path.file_name().and_then(|s| s.to_str()) {
                if fname == file_name || path.ends_with(full_rel) {
                    return path.canonicalize().ok().or(Some(path));
                }
            }
        }
    }
    None
}

fn path_to_file_uri(path: &Path) -> String {
    let s = path.to_string_lossy().replace('\\', "/");
    if s.starts_with('/') {
        format!("file://{s}")
    } else {
        format!("file:///{s}")
    }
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
fn format_inline_obsidian(escaped: &str) -> String {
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
    code_re.replace_all(&with_bold, "<code>$1</code>").to_string()
}

/// Apply `==highlight==` and `[[wikilink|alias]]` across Markdown while preserving fenced AND inline code.
fn preprocess_obsidian_inline_syntax(text: &str) -> String {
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

        // Transform only non-code segments of the line
        let mut rebuilt = String::with_capacity(line.len());
        let mut last = 0;
        for m in code_span_re.find_iter(line) {
            let chunk = &line[last..m.start()];
            rebuilt.push_str(&transform_obsidian_chunk(chunk, &highlight_re, &wikilink_re));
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

/// Convert ALL Obsidian `> [!type][+-]? Title` callouts into single-line HTML blocks surrounded
/// by blank lines so CommonMark never swallows surrounding text, code blocks, or blockquotes.
fn preprocess_callouts(text: &str, resolver: &mut VaultImageResolver, is_rtl: bool) -> String {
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

                // Force blank line before HTML block
                if out.last().map(|s| !s.trim().is_empty()).unwrap_or(false) {
                    out.push(String::new());
                }

                if ctype == "quran" {
                    let verses: Vec<String> = body_lines
                        .iter()
                        .filter(|v| !v.trim().is_empty())
                        .map(|v| resolver.render_inline(v))
                        .collect();
                    let header_html = format_inline_obsidian(&escape_html(header));
                    out.push(format!(
                        r#"<div class="quran-callout"><div class="qc-header">{header_html}</div><div class="qc-text">{}</div></div>"#,
                        verses.join("<br/>")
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
                    let parts: Vec<String> = body_lines
                        .iter()
                        .filter(|v| !v.trim().is_empty())
                        .map(|v| resolver.render_inline(v))
                        .collect();
                    let body_html = if parts.is_empty() {
                        String::new()
                    } else {
                        format!(r#"<div class="oc-body">{}</div>"#, parts.join("<br/>"))
                    };
                    out.push(format!(
                        r#"<div class="obsidian-callout {cls}">{header_html}{body_html}</div>"#
                    ));
                }

                // Force blank line after HTML block so subsequent markdown parses cleanly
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
fn separate_blockquotes_and_fences(text: &str) -> String {
    let lines: Vec<&str> = text.lines().collect();
    let mut out = Vec::with_capacity(lines.len() + 16);
    let mut in_fence = false;

    for (i, line) in lines.iter().enumerate() {
        let trimmed = line.trim_start();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            if !in_fence {
                if out.last().map(|s: &String| !s.trim().is_empty()).unwrap_or(false) {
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
fn fix_horizontal_rules(text: &str) -> String {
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
                if !prev.trim().is_empty() && !rule_re.match_is_empty_safe(prev, &rule_re) {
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

trait StrRuleExt {
    fn match_is_empty_safe(&self, s: &str, re: &Regex) -> bool;
}

impl StrRuleExt for Regex {
    fn match_is_empty_safe(&self, s: &str, re: &Regex) -> bool {
        re.is_match(s)
    }
}

/// Attach unique IDs (`sec-1`, `sec-2`, ...) to every heading and collect TOC entries (`h2`..`h6`).
fn add_heading_ids(body_html: &str) -> (String, Vec<TocEntry>) {
    let heading_re = Regex::new(r"(?s)<(h[1-6])>(.*?)</h[1-6]>").expect("valid heading regex");
    let strip_tags_re = Regex::new(r"<[^>]+>").expect("valid strip tags regex");
    let mut counter = 0usize;
    let mut entries = Vec::new();

    let new_html = heading_re
        .replace_all(body_html, |caps: &Captures| {
            counter += 1;
            let tag = &caps[1];
            let inner = &caps[2];
            let id = format!("sec-{counter}");
            let level = tag[1..].parse::<u8>().unwrap_or(2);
            let plain = unescape_html_entities(&strip_tags_re.replace_all(inner, ""))
                .trim()
                .to_string();
            entries.push(TocEntry {
                level,
                id: id.clone(),
                text: plain,
            });
            format!(r#"<{tag} id="{id}">{inner}</{tag}>"#)
        })
        .to_string();

    (new_html, entries)
}

fn build_toc_html(entries: &[TocEntry]) -> String {
    let items: Vec<String> = entries
        .iter()
        .filter(|e| e.level >= 2)
        .map(|e| {
            format!(
                r##"<li class="toc-l{}"><a href="#{}" class="toc-link"><span class="toc-text">{}</span></a></li>"##,
                e.level,
                e.id,
                escape_html(&e.text)
            )
        })
        .collect();

    if items.is_empty() {
        return String::new();
    }
    format!("<ul class=\"toc-list\">\n{}\n</ul>", items.join("\n"))
}

fn escape_html(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn unescape_html_entities(s: &str) -> String {
    s.replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
}

fn escape_css_string(s: &str) -> String {
    s.replace('\\', "\\\\")
        .replace('"', "\\\"")
        .replace('\n', " ")
}

/// Smart scale multiplier combining page-size baseline (A4/Letter are wider than A5) and user font_scale.
fn effective_scale(opts: &MarkdownOptions) -> f32 {
    let page_factor = match opts.page_size {
        PageSize::A5 => 1.0,
        PageSize::A4 => 1.24,
        PageSize::Letter => 1.26,
    };
    let user_scale = if opts.font_scale.is_finite() && opts.font_scale > 0.0 {
        opts.font_scale.clamp(0.75, 2.0)
    } else {
        1.0
    };
    page_factor * user_scale
}

fn pt(base: f32, scale: f32) -> String {
    format!("{:.2}pt", base * scale)
}

/// Build the print/PDF CSS stylesheet for the chosen theme with rock-solid cover, code, quote,
/// callout, TOC, and proportional page-size font scaling.
pub fn build_theme_css(opts: &MarkdownOptions) -> String {
    let page_size = opts.page_size.css_value();
    let margins = opts.margins.css_value();
    let title_css = escape_css_string(&opts.title);
    let is_rtl = opts.rtl || matches!(opts.theme, PdfTheme::ArabicBook | PdfTheme::ArabicBookDark);
    let is_dark = matches!(opts.theme, PdfTheme::ArabicBookDark | PdfTheme::MinimalDark);
    let dir_css = if is_rtl { "rtl" } else { "ltr" };
    let sc = effective_scale(opts);

    // Exact physical page dimensions (edge-to-edge with `@page cover { margin: 0 }`)
    let (cover_w, cover_h) = match opts.page_size {
        PageSize::A5 => ("148mm", "210mm"),
        PageSize::A4 => ("210mm", "297mm"),
        PageSize::Letter => ("215.9mm", "279.4mm"),
    };

    let (cover_bg, cover_border, cover_title_col, cover_text_col) = match opts.theme {
        PdfTheme::ArabicBook => ("#123a2c", "#d4af37", "#f0cf6e", "#f6efd9"),
        PdfTheme::ArabicBookDark => ("#0b1a14", "#d4af37", "#f5d77f", "#eae6dc"),
        PdfTheme::MinimalDark => ("#11141c", "#6366f1", "#eef2ff", "#cbd5e1"),
        PdfTheme::AcademicClean | PdfTheme::CompactStudySheet => {
            ("#1e293b", "#6366f1", "#f8fafc", "#cbd5e1")
        }
    };

    let toc_accent = if matches!(opts.theme, PdfTheme::ArabicBook | PdfTheme::ArabicBookDark) {
        "#d4af37"
    } else {
        "#6366f1"
    };
    let toc_heading_col = match opts.theme {
        PdfTheme::ArabicBook => "#123a2c",
        PdfTheme::ArabicBookDark => "#6ee7b7",
        PdfTheme::MinimalDark => "#c7d2fe",
        _ => "#1e293b",
    };
    let toc_text_col = if is_dark { "#e2e8f0" } else { "#123a2c" };
    let toc_leader_col = if matches!(opts.theme, PdfTheme::ArabicBook | PdfTheme::ArabicBookDark) {
        "#a07d35"
    } else {
        "#6366f1"
    };

    // Named page rules & cover/TOC styles placed AFTER theme `@page` so `@page cover { margin: 0 }`
    // always wins over every theme (ArabicBook, AcademicClean, CompactStudySheet, MinimalDark).
    let named_pages_and_cover_css = format!(
        r#"* {{ box-sizing: border-box; }}
html, body {{ margin: 0; padding: 0; }}

.cover {{ page: cover; break-after: page; }}
@page cover {{
  size: {page_size};
  margin: 0;
  background: {cover_bg};
  @top-left {{ content: none; }}
  @top-center {{ content: none; }}
  @top-right {{ content: none; }}
  @bottom-left {{ content: none; }}
  @bottom-center {{ content: none; }}
  @bottom-right {{ content: none; }}
}}

.toc-page {{ page: toc; break-after: page; }}
@page toc {{
  size: {page_size};
  margin: {margins};
  {toc_page_bg}
  @top-left {{ content: none; }}
  @top-center {{ content: none; }}
  @top-right {{ content: none; }}
  @bottom-left {{ content: none; }}
  @bottom-center {{ content: counter(page, lower-roman); color: {toc_leader_col}; font-size: {hdr_pt}; }}
  @bottom-right {{ content: none; }}
}}

/* ============================ Cover (md_to_book proven layout — Zero Overlap) ============================ */
.cover {{
  position: relative;
  display: block;
  width: {cover_w};
  height: {cover_h};
  margin: 0;
  padding: 0;
  background: {cover_bg};
  color: {cover_text_col};
  overflow: hidden;
}}
.cover-frame {{
  box-sizing: border-box;
  position: absolute;
  top: 11mm;
  left: 11mm;
  right: 11mm;
  bottom: 11mm;
  border: 1.4mm double {cover_border};
  border-radius: 2mm;
}}
.cover-frame::before, .cover-frame::after {{
  content: "";
  position: absolute;
  left: 50%;
  width: 10px;
  height: 10px;
  background: {cover_border};
  transform: translateX(-50%) rotate(45deg);
}}
.cover-frame::before {{ top: 14mm; }}
.cover-frame::after  {{ bottom: 14mm; }}
.cover-content {{
  position: absolute;
  top: 50%;
  left: 8mm;
  right: 8mm;
  transform: translateY(-50%);
  text-align: center;
  direction: {dir_css};
}}
.cover-kicker {{
  display: block;
  font-family: "Amiri", "Noto Kufi Arabic", serif;
  font-size: {kicker_pt};
  color: {cover_border};
  text-align: center;
  line-height: 1.5;
  margin: 0 0 9mm;
}}
.cover-title {{
  display: block;
  font-family: "Noto Kufi Arabic", "Amiri", "Inter", serif;
  font-size: {cover_title_pt};
  font-weight: bold;
  color: {cover_title_col};
  line-height: 1.48;
  margin: 0 4mm;
  text-align: center;
  overflow-wrap: break-word;
}}
.cover-divider {{
  display: block;
  text-align: center;
  margin: 9mm 0;
  white-space: nowrap;
  line-height: 1;
}}
.cover-divider .line {{
  display: inline-block;
  width: 24mm;
  vertical-align: middle;
  border-top: 1px solid {cover_border};
  height: 0;
}}
.cover-divider .diamond {{
  display: inline-block;
  width: 9px;
  height: 9px;
  background: {cover_border};
  transform: rotate(45deg);
  margin: 0 5mm;
  vertical-align: middle;
}}
.cover-description {{
  display: block;
  font-family: "Amiri", "Inter", serif;
  font-size: {cover_desc_pt};
  color: {cover_text_col};
  line-height: 1.9;
  margin: 0 6mm;
  text-align: center;
  overflow-wrap: break-word;
}}

/* ============================ Table of contents ============================ */
.toc-title {{
  font-family: "Noto Kufi Arabic", "Amiri", "Inter", serif;
  font-size: {toc_title_pt};
  color: {toc_heading_col};
  text-align: center;
  margin: 0 0 6mm;
  padding-bottom: 3mm;
  border-bottom: 2px solid {toc_accent};
}}
ul.toc-list {{ list-style: none; margin: 0; padding: 0; }}
ul.toc-list li {{ margin: 1.6mm 0; line-height: 1.6; }}
.toc-link {{ display: block; text-decoration: none; color: {toc_text_col}; }}
.toc-link::after {{
  content: leader('.  ') target-counter(attr(href url), page);
  color: {toc_leader_col}; font-weight: bold;
}}
.toc-text {{ color: {toc_text_col}; }}
.toc-l2 {{ font-size: {toc_l2_pt}; font-weight: bold; margin-top: 2.5mm; }}
.toc-l3 {{ font-size: {toc_l3_pt}; padding-inline-start: 6mm; }}
.toc-l4 {{ font-size: {toc_l4_pt}; padding-inline-start: 12mm; }}
.toc-l5 {{ font-size: {toc_l5_pt}; padding-inline-start: 18mm; }}
.toc-l6 {{ font-size: {toc_l6_pt}; padding-inline-start: 24mm; }}

/* ============================ Shared Safe Block & Code Layout ============================ */
.content {{ display: block; width: 100%; }}
p, li, td, th, blockquote, pre {{ overflow-wrap: break-word; word-wrap: break-word; }}
pre {{
  display: block;
  clear: both;
  width: 100%;
  max-width: 100%;
  margin: 4.5mm 0;
  padding: 3.5mm 4mm;
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
  line-height: 1.5;
  break-inside: avoid;
  direction: ltr;
  text-align: left;
}}
pre code {{
  display: block;
  background: transparent !important;
  border: none !important;
  padding: 0 !important;
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.5;
}}
blockquote {{
  display: block;
  clear: both;
  margin: 4.5mm 0;
  padding: 3mm 5mm;
  break-inside: avoid;
}}
blockquote p {{ margin: 1.2mm 0; }}
.obsidian-callout, .quran-callout {{
  display: block;
  clear: both;
  break-inside: avoid;
}}
img {{ max-width: 100%; height: auto; display: block; margin: 3.5mm auto; border-radius: 2mm; }}
.missing-image {{
  display: block; text-align: center; color: #a04040; background: #fbf2f2;
  border: 1px dashed #c98080; border-radius: 3px; padding: 2mm 3mm; margin: 3mm 0; font-size: {hdr_pt};
}}
.wikilink {{
  color: {toc_accent};
  border-bottom: 1px dashed {toc_accent};
  padding-bottom: 0.3mm;
}}
"#,
        toc_page_bg = if is_dark { "background: #0f1115;" } else { "" },
        hdr_pt = pt(8.5, sc),
        kicker_pt = pt(21.0, sc),
        cover_title_pt = pt(24.0, sc),
        cover_desc_pt = pt(12.0, sc),
        toc_title_pt = pt(18.5, sc),
        toc_l2_pt = pt(11.5, sc),
        toc_l3_pt = pt(10.5, sc),
        toc_l4_pt = pt(10.0, sc),
        toc_l5_pt = pt(9.5, sc),
        toc_l6_pt = pt(9.0, sc),
    );

    let theme_body = match opts.theme {
        PdfTheme::ArabicBook => format!(
            r#"
@page {{
  size: {page_size};
  margin: {margins};
  @top-center {{ content: "{title_css}"; font-family: "Amiri", serif; font-size: {hdr_pt}; color: #a07d35; }}
  @bottom-center {{ content: counter(page); font-family: "Amiri", serif; font-size: {ftr_pt}; color: #a07d35; }}
}}
html {{ direction: rtl; }}
body {{
  font-family: "Amiri", "Noto Naskh Arabic", serif;
  direction: rtl; text-align: justify; line-height: 1.9;
  font-size: {body_pt}; color: #1c1c1c; background: #ffffff;
}}
h1, h2, h3, h4, h5, h6 {{ font-family: "Noto Kufi Arabic", "Amiri", serif; color: #123a2c; font-weight: bold; line-height: 1.5; }}
.content h1 {{ font-size: {h1_pt}; margin: 0 0 4.5mm; padding-bottom: 2mm; border-bottom: 2px solid #d4af37; break-after: avoid; }}
.content h2 {{ font-size: {h2_pt}; margin: 0 0 4mm; break-after: avoid; break-before: page; padding-bottom: 2.5mm; border-bottom: 1.5px solid #d4af37; }}
.content h2:first-of-type {{ break-before: auto; }}
.content h3 {{ font-size: {h3_pt}; margin: 6mm 0 2mm; break-after: avoid; color: #1d4a3a; border-right: 3px solid #d4af37; padding-right: 3mm; }}
.content h4 {{ font-size: {h4_pt}; color: #1d4a3a; margin: 5mm 0 1.5mm; break-after: avoid; }}
p {{ margin: 2mm 0; }}
mark {{ background: #f4e29a; color: #1c1c1c; padding: 0 0.8mm; border-radius: 2px; }}
.content ul, .content ol {{ margin: 3mm 0; padding-right: 5mm; padding-left: 0; }}
.content li {{ margin: 2.5mm 0; font-size: {li_pt}; line-height: 1.95; }}
.content li > ul {{ margin: 1.8mm 0; padding-right: 3.5mm; padding-left: 0; border-right: 0.8pt solid #e2d5b5; }}
.content li > ol {{ margin: 1.8mm 0; padding-right: 5mm; padding-left: 0; border-right: 0.8pt solid #e2d5b5; }}
ul > li::marker {{ content: "•  "; color: #123a2c; }}
ul ul > li::marker {{ content: "◦  "; color: #c9a227; }}
ul ul ul > li::marker {{ content: "▪  "; color: #8a6d2f; }}
blockquote {{ border-right: 3px solid #d4af37; background: #f7f1e1; color: #333333; }}
hr {{ border: none; height: 1px; background: #d4af37; margin: 6mm 31%; width: 38%; position: relative; }}
hr::after {{ content: ""; position: absolute; top: -3px; left: 50%; width: 7px; height: 7px; background: #d4af37; transform: translateX(-50%) rotate(45deg); }}
.quran-callout {{ margin: 5.5mm 0; background: #fbf6e6; border: 1px solid #dcc792; border-right: 4px solid #d4af37; border-radius: 3px; padding: 4mm 6mm; text-align: center; }}
.quran-callout .qc-header {{ font-family: "Noto Kufi Arabic", "Amiri", serif; font-size: {qc_hdr_pt}; color: #123a2c; font-weight: bold; margin-bottom: 2mm; }}
.quran-callout .qc-text {{ font-family: "Amiri Quran", "Amiri", serif; font-size: {qc_txt_pt}; color: #262626; line-height: 2.15; direction: rtl; }}
.obsidian-callout {{ margin: 5mm 0; padding: 3mm 5mm; background: #f5f4ec; color: #333333; border-right: 3px solid #4a7c59; border-radius: 2px; }}
.oc-header {{ font-family: "Noto Kufi Arabic", "Amiri", serif; font-size: {oc_hdr_pt}; font-weight: bold; color: #2c5a41; margin-bottom: 1.5mm; }}
.oc-body {{ line-height: 1.85; }}
.oc-info, .oc-note {{ border-right-color: #1d5c8a; }}
.oc-info .oc-header, .oc-note .oc-header {{ color: #1d5c8a; }}
.oc-tip, .oc-hint, .oc-important {{ border-right-color: #0e7a5f; }}
.oc-tip .oc-header, .oc-hint .oc-header, .oc-important .oc-header {{ color: #0e7a5f; }}
.oc-warning, .oc-caution, .oc-attention {{ background: #faf5e8; border-right-color: #b07d2b; }}
.oc-warning .oc-header, .oc-caution .oc-header, .oc-attention .oc-header {{ color: #8a6d2f; }}
.oc-danger, .oc-error, .oc-bug {{ background: #fbf2f2; border-right-color: #a04040; }}
.oc-danger .oc-header, .oc-error .oc-header, .oc-bug .oc-header {{ color: #a04040; }}
table {{ width: 100%; border-collapse: collapse; margin: 4.5mm 0; font-size: {tbl_pt}; }}
th, td {{ border: 1px solid #e2d5b5; padding: 2mm 3mm; text-align: right; }}
th {{ background: #fbf6e6; color: #123a2c; font-family: "Noto Kufi Arabic", serif; }}
code {{ font-family: "JetBrains Mono", monospace; font-size: {code_pt}; background: #f3efe4; color: #123a2c; padding: 0.4mm 1.2mm; border-radius: 3px; direction: ltr; unicode-bidi: embed; }}
pre {{ background: #f8f5ec; border: 1px solid #e2d5b5; border-radius: 4px; font-size: {code_pt}; color: #1c1c1c; }}
"#,
            hdr_pt = pt(8.5, sc),
            ftr_pt = pt(9.0, sc),
            body_pt = pt(10.0, sc),
            h1_pt = pt(19.0, sc),
            h2_pt = pt(16.0, sc),
            h3_pt = pt(13.5, sc),
            h4_pt = pt(12.0, sc),
            li_pt = pt(11.0, sc),
            qc_hdr_pt = pt(9.5, sc),
            qc_txt_pt = pt(14.0, sc),
            oc_hdr_pt = pt(10.0, sc),
            tbl_pt = pt(9.5, sc),
            code_pt = pt(8.8, sc),
        ),
        PdfTheme::ArabicBookDark => format!(
            r#"
@page {{
  size: {page_size};
  margin: {margins};
  background: #0f1115;
  @top-center {{ content: "{title_css}"; font-family: "Amiri", serif; font-size: {hdr_pt}; color: #d4af37; }}
  @bottom-center {{ content: counter(page); font-family: "Amiri", serif; font-size: {ftr_pt}; color: #d4af37; }}
}}
html, body {{
  direction: rtl; font-family: "Amiri", "Noto Naskh Arabic", serif;
  text-align: justify; line-height: 1.9; font-size: {body_pt};
  color: #eae6dc; background: #0f1115;
}}
h1, h2, h3, h4, h5, h6 {{ font-family: "Noto Kufi Arabic", "Amiri", serif; color: #6ee7b7; font-weight: bold; line-height: 1.5; }}
.content h1 {{ font-size: {h1_pt}; margin: 0 0 4.5mm; padding-bottom: 2mm; border-bottom: 2px solid #d4af37; break-after: avoid; }}
.content h2 {{ font-size: {h2_pt}; margin: 0 0 4mm; break-after: avoid; break-before: page; padding-bottom: 2.5mm; border-bottom: 1.5px solid #d4af37; }}
.content h2:first-of-type {{ break-before: auto; }}
.content h3 {{ font-size: {h3_pt}; margin: 6mm 0 2mm; break-after: avoid; color: #a7f3d0; border-right: 3px solid #d4af37; padding-right: 3mm; }}
p {{ margin: 2mm 0; color: #e2dfd7; }}
strong {{ color: #fef3c7; }}
mark {{ background: #5a4612; color: #fef3c7; padding: 0 0.8mm; border-radius: 2px; }}
.content ul, .content ol {{ margin: 3mm 0; padding-right: 5mm; padding-left: 0; }}
.content li {{ margin: 2.5mm 0; font-size: {li_pt}; line-height: 1.95; }}
.content li > ul {{ margin: 1.8mm 0; padding-right: 3.5mm; padding-left: 0; border-right: 0.8pt solid #323c3a; }}
.content li > ol {{ margin: 1.8mm 0; padding-right: 5mm; padding-left: 0; border-right: 0.8pt solid #323c3a; }}
ul > li::marker {{ content: "•  "; color: #6ee7b7; }}
ul ul > li::marker {{ content: "◦  "; color: #d4af37; }}
blockquote {{ border-right: 3px solid #d4af37; background: #161b22; color: #d6d3cb; }}
hr {{ border: none; height: 1px; background: #d4af37; opacity: 0.7; margin: 6mm 31%; width: 38%; position: relative; }}
hr::after {{ content: ""; position: absolute; top: -3px; left: 50%; width: 7px; height: 7px; background: #d4af37; transform: translateX(-50%) rotate(45deg); }}
.quran-callout {{ margin: 5.5mm 0; background: #151e1a; border: 1px solid #354b40; border-right: 4px solid #d4af37; border-radius: 4px; padding: 4mm 6mm; text-align: center; }}
.quran-callout .qc-header {{ font-family: "Noto Kufi Arabic", "Amiri", serif; font-size: {qc_hdr_pt}; color: #d4af37; font-weight: bold; margin-bottom: 2mm; }}
.quran-callout .qc-text {{ font-family: "Amiri Quran", "Amiri", serif; font-size: {qc_txt_pt}; color: #f8f5ec; line-height: 2.15; direction: rtl; }}
.obsidian-callout {{ margin: 5mm 0; padding: 3mm 5mm; background: #161920; color: #e2dfd7; border-right: 3px solid #6366f1; border-radius: 4px; }}
.oc-header {{ font-family: "Noto Kufi Arabic", "Amiri", serif; font-size: {oc_hdr_pt}; font-weight: bold; color: #818cf8; margin-bottom: 1.5mm; }}
.oc-body {{ line-height: 1.85; }}
.oc-info, .oc-note {{ border-right-color: #38bdf8; }}
.oc-info .oc-header, .oc-note .oc-header {{ color: #38bdf8; }}
.oc-tip, .oc-hint, .oc-important {{ border-right-color: #10b981; }}
.oc-tip .oc-header, .oc-hint .oc-header {{ color: #34d399; }}
.oc-warning, .oc-caution {{ background: #1e1910; border-right-color: #f59e0b; }}
.oc-warning .oc-header {{ color: #fbbf24; }}
.oc-danger, .oc-error {{ background: #211316; border-right-color: #ef4444; }}
.oc-danger .oc-header {{ color: #f87171; }}
table {{ width: 100%; border-collapse: collapse; margin: 4.5mm 0; font-size: {tbl_pt}; }}
th, td {{ border: 1px solid #262b36; padding: 2mm 3mm; text-align: right; }}
th {{ background: #161920; color: #6ee7b7; font-family: "Noto Kufi Arabic", serif; }}
code {{ font-family: "JetBrains Mono", monospace; font-size: {code_pt}; background: #1c2029; color: #818cf8; padding: 0.4mm 1.2mm; border-radius: 3px; direction: ltr; unicode-bidi: embed; }}
pre {{ background: #161920; border: 1px solid #262b36; border-radius: 6px; font-size: {code_pt}; color: #e2e8f0; }}
"#,
            hdr_pt = pt(8.5, sc),
            ftr_pt = pt(9.0, sc),
            body_pt = pt(10.0, sc),
            h1_pt = pt(19.0, sc),
            h2_pt = pt(16.0, sc),
            h3_pt = pt(13.5, sc),
            li_pt = pt(11.0, sc),
            qc_hdr_pt = pt(9.5, sc),
            qc_txt_pt = pt(14.0, sc),
            oc_hdr_pt = pt(10.0, sc),
            tbl_pt = pt(9.5, sc),
            code_pt = pt(8.8, sc),
        ),
        PdfTheme::MinimalDark => format!(
            r#"
@page {{
  size: {page_size};
  margin: {margins};
  background: #0f1115;
  @top-right {{ content: "{title_css}"; font-family: "Inter", sans-serif; font-size: {hdr_pt}; color: #94a3b8; }}
  @bottom-center {{ content: counter(page); font-family: "JetBrains Mono", monospace; font-size: {hdr_pt}; color: #6366f1; }}
}}
html, body {{ font-family: "Inter", system-ui, sans-serif; color: #e2e8f0; background: #0f1115; font-size: {body_pt}; line-height: 1.68; direction: {dir_css}; }}
h1 {{ font-size: {h1_pt}; font-weight: 700; color: #f8fafc; margin: 0 0 5mm; border-bottom: 1.5px solid #6366f1; padding-bottom: 2.5mm; break-after: avoid; }}
h2 {{ font-size: {h2_pt}; font-weight: 650; color: #c7d2fe; margin: 7mm 0 3mm; border-bottom: 1px solid #262b36; padding-bottom: 1.5mm; break-after: avoid; }}
h3 {{ font-size: {h3_pt}; font-weight: 600; color: #e2e8f0; margin: 5mm 0 2mm; break-after: avoid; }}
p {{ margin: 2.4mm 0; color: #cbd5e1; }}
.content ul, .content ol {{ margin: 3mm 0; padding-inline-start: 5mm; }}
.content li {{ margin: 2.2mm 0; line-height: 1.7; }}
.content li > ul {{ margin: 1.8mm 0; padding-inline-start: 3.5mm; border-inline-start: 0.8pt solid #2e3545; }}
.content li > ol {{ margin: 1.8mm 0; padding-inline-start: 5mm; border-inline-start: 0.8pt solid #2e3545; }}
mark {{ background: #4c3b11; color: #fef3c7; padding: 0 3px; border-radius: 3px; }}
code {{ font-family: "JetBrains Mono", monospace; font-size: {code_pt}; background: #1c2029; color: #818cf8; padding: 0.4mm 1.2mm; border-radius: 4px; }}
pre {{ background: #161920; border: 1px solid #262b36; border-radius: 6px; font-size: {code_pt}; color: #e2e8f0; }}
blockquote {{ border-inline-start: 3px solid #6366f1; background: #161920; color: #cbd5e1; border-radius: 4px; }}
hr {{ border: none; border-top: 1px solid #262b36; margin: 6mm 0; }}
table {{ width: 100%; border-collapse: collapse; margin: 4.5mm 0; font-size: {tbl_pt}; }}
th, td {{ border: 1px solid #262b36; padding: 2.2mm 3mm; text-align: start; }}
th {{ background: #161920; color: #f8fafc; }}
.quran-callout {{ margin: 5mm 0; background: #151e1a; border: 1px solid #354b40; border-right: 4px solid #d4af37; border-radius: 6px; padding: 4mm 6mm; text-align: center; }}
.quran-callout .qc-header {{ color: #d4af37; font-weight: 700; font-size: {oc_hdr_pt}; margin-bottom: 1.5mm; }}
.quran-callout .qc-text {{ font-family: "Amiri Quran", "Amiri", serif; font-size: {qc_txt_pt}; color: #f8f5ec; line-height: 2.1; direction: rtl; }}
.obsidian-callout {{ margin: 4.5mm 0; padding: 3mm 4.5mm; border-radius: 6px; border-inline-start: 3px solid #6366f1; background: #161920; }}
.oc-header {{ font-weight: 650; font-size: {oc_hdr_pt}; color: #818cf8; margin-bottom: 1.5mm; }}
.oc-body {{ line-height: 1.65; color: #cbd5e1; }}
.oc-tip, .oc-hint, .oc-important {{ border-inline-start-color: #10b981; }}
.oc-tip .oc-header, .oc-hint .oc-header {{ color: #34d399; }}
.oc-warning, .oc-caution {{ border-inline-start-color: #f59e0b; }}
.oc-warning .oc-header {{ color: #fbbf24; }}
.oc-danger, .oc-error {{ border-inline-start-color: #ef4444; }}
.oc-danger .oc-header {{ color: #f87171; }}
"#,
            hdr_pt = pt(8.5, sc),
            body_pt = pt(10.5, sc),
            h1_pt = pt(19.0, sc),
            h2_pt = pt(14.5, sc),
            h3_pt = pt(12.0, sc),
            code_pt = pt(9.0, sc),
            tbl_pt = pt(9.5, sc),
            oc_hdr_pt = pt(9.8, sc),
            qc_txt_pt = pt(14.0, sc),
        ),
        PdfTheme::CompactStudySheet => format!(
            r#"
@page {{
  size: {page_size};
  margin: 10mm 11mm 11mm 11mm;
  @top-left {{ content: "{title_css}"; font-family: "Inter", sans-serif; font-size: {hdr_pt}; font-weight: 600; color: #4f46e5; }}
  @top-right {{ content: "P." counter(page); font-family: "JetBrains Mono", monospace; font-size: {hdr_pt}; color: #64748b; }}
}}
html, body {{ font-family: "Inter", system-ui, sans-serif; color: #111827; background: #ffffff; font-size: {body_pt}; line-height: 1.48; direction: {dir_css}; }}
h1 {{ font-size: {h1_pt}; font-weight: 700; color: #111827; margin: 0 0 3.5mm; border-bottom: 1.5px solid #4f46e5; padding-bottom: 1.5mm; break-after: avoid; }}
h2 {{ font-size: {h2_pt}; font-weight: 700; color: #312e81; margin: 4.5mm 0 2mm; background: #eef2ff; padding: 1.2mm 2.5mm; border-radius: 4px; break-after: avoid; }}
h3 {{ font-size: {h3_pt}; font-weight: 650; color: #1f2937; margin: 3.5mm 0 1.2mm; break-after: avoid; }}
p {{ margin: 1.8mm 0; }}
.content ul, .content ol {{ margin: 2.4mm 0; padding-inline-start: 4.5mm; }}
.content li {{ margin: 1.6mm 0; }}
.content li > ul {{ margin: 1.4mm 0; padding-inline-start: 3.2mm; border-inline-start: 0.8pt solid #cbd5e1; }}
.content li > ol {{ margin: 1.4mm 0; padding-inline-start: 4.5mm; border-inline-start: 0.8pt solid #cbd5e1; }}
mark {{ background: #fef08a; padding: 0 2px; border-radius: 2px; }}
code {{ font-family: "JetBrains Mono", monospace; font-size: {code_pt}; background: #f3f4f6; padding: 0.3mm 1mm; border-radius: 3px; color: #312e81; }}
pre {{ background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 4px; padding: 2.5mm 3mm; font-size: {code_pt}; color: #111827; margin: 3.5mm 0; }}
blockquote {{ border-inline-start: 2.5px solid #4f46e5; background: #f8fafc; color: #334155; padding: 2mm 3.5mm; margin: 3.5mm 0; }}
hr {{ border: none; border-top: 1px solid #cbd5e1; margin: 4mm 0; }}
table {{ width: 100%; border-collapse: collapse; margin: 3.5mm 0; font-size: {tbl_pt}; }}
th, td {{ border: 1px solid #d1d5db; padding: 1.4mm 2.2mm; text-align: start; }}
th {{ background: #f3f4f6; }}
.quran-callout {{ margin: 4mm 0; background: #fbf6e6; border: 1px solid #dcc792; border-right: 4px solid #d4af37; border-radius: 3px; padding: 3mm 4mm; text-align: center; }}
.quran-callout .qc-header {{ color: #123a2c; font-weight: 700; font-size: {oc_hdr_pt}; margin-bottom: 1mm; }}
.quran-callout .qc-text {{ font-family: "Amiri Quran", "Amiri", serif; font-size: {qc_txt_pt}; color: #262626; line-height: 1.9; direction: rtl; }}
.obsidian-callout {{ margin: 3.5mm 0; padding: 2.5mm 3.5mm; border-radius: 4px; border-inline-start: 2.5px solid #4f46e5; background: #eef2ff; }}
.oc-header {{ font-weight: 700; font-size: {oc_hdr_pt}; color: #3730a3; margin-bottom: 1mm; }}
"#,
            hdr_pt = pt(7.8, sc),
            body_pt = pt(9.2, sc),
            h1_pt = pt(15.0, sc),
            h2_pt = pt(11.5, sc),
            h3_pt = pt(10.0, sc),
            code_pt = pt(8.2, sc),
            tbl_pt = pt(8.5, sc),
            oc_hdr_pt = pt(8.8, sc),
            qc_txt_pt = pt(12.5, sc),
        ),
        PdfTheme::AcademicClean => format!(
            r#"
@page {{
  size: {page_size};
  margin: {margins};
  @top-right {{ content: "{title_css}"; font-family: "Inter", sans-serif; font-size: {hdr_pt}; color: #64748b; }}
  @bottom-center {{ content: counter(page) " / " counter(pages); font-family: "JetBrains Mono", monospace; font-size: {hdr_pt}; color: #64748b; }}
}}
html, body {{ font-family: "Inter", "Georgia", system-ui, sans-serif; color: #18181b; background: #ffffff; font-size: {body_pt}; line-height: 1.68; direction: {dir_css}; }}
h1 {{ font-size: {h1_pt}; font-weight: 700; color: #0f172a; margin: 0 0 5mm; border-bottom: 2px solid #6366f1; padding-bottom: 2.5mm; break-after: avoid; }}
h2 {{ font-size: {h2_pt}; font-weight: 650; color: #1e293b; margin: 7mm 0 3mm; border-bottom: 1px solid #e2e8f0; padding-bottom: 1.5mm; break-after: avoid; }}
h3 {{ font-size: {h3_pt}; font-weight: 600; color: #334155; margin: 5mm 0 2mm; break-after: avoid; }}
p {{ margin: 2.4mm 0; }}
.content ul, .content ol {{ margin: 3mm 0; padding-inline-start: 5mm; }}
.content li {{ margin: 2.2mm 0; line-height: 1.7; }}
.content li > ul {{ margin: 1.8mm 0; padding-inline-start: 3.5mm; border-inline-start: 0.8pt solid #cbd5e1; }}
.content li > ol {{ margin: 1.8mm 0; padding-inline-start: 5mm; border-inline-start: 0.8pt solid #cbd5e1; }}
mark {{ background: #fef08a; color: #18181b; padding: 0 3px; border-radius: 3px; }}
code {{ font-family: "JetBrains Mono", monospace; font-size: {code_pt}; background: #f1f5f9; color: #4338ca; padding: 0.4mm 1.2mm; border-radius: 4px; }}
pre {{ background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; font-size: {code_pt}; color: #0f172a; }}
blockquote {{ border-inline-start: 3px solid #6366f1; background: #f8fafc; color: #334155; border-radius: 4px; }}
hr {{ border: none; border-top: 1px solid #cbd5e1; margin: 6mm 0; }}
table {{ width: 100%; border-collapse: collapse; margin: 4.5mm 0; font-size: {tbl_pt}; }}
th, td {{ border: 1px solid #e2e8f0; padding: 2.2mm 3mm; text-align: start; }}
th {{ background: #f1f5f9; font-weight: 600; }}
.quran-callout {{ margin: 5mm 0; background: #fbf6e6; border: 1px solid #dcc792; border-right: 4px solid #d4af37; border-radius: 4px; padding: 4mm 6mm; text-align: center; }}
.quran-callout .qc-header {{ color: #123a2c; font-weight: 700; font-size: {oc_hdr_pt}; margin-bottom: 1.5mm; }}
.quran-callout .qc-text {{ font-family: "Amiri Quran", "Amiri", serif; font-size: {qc_txt_pt}; color: #262626; line-height: 2.1; direction: rtl; }}
.obsidian-callout {{ margin: 4.5mm 0; padding: 3mm 4.5mm; border-radius: 6px; border-inline-start: 3.5px solid #6366f1; background: #eef2ff; }}
.oc-header {{ font-weight: 650; font-size: {oc_hdr_pt}; color: #3730a3; margin-bottom: 1.5mm; }}
.oc-body {{ line-height: 1.65; color: #1e293b; }}
.oc-tip, .oc-hint, .oc-important {{ border-inline-start-color: #10b981; background: #ecfdf5; }}
.oc-tip .oc-header {{ color: #065f46; }}
.oc-warning, .oc-caution {{ border-inline-start-color: #f59e0b; background: #fffbeb; }}
.oc-warning .oc-header {{ color: #92400e; }}
.oc-danger, .oc-error {{ border-inline-start-color: #ef4444; background: #fef2f2; }}
.oc-danger .oc-header {{ color: #991b1b; }}
"#,
            hdr_pt = pt(8.5, sc),
            body_pt = pt(10.5, sc),
            h1_pt = pt(19.5, sc),
            h2_pt = pt(14.5, sc),
            h3_pt = pt(12.0, sc),
            code_pt = pt(9.0, sc),
            tbl_pt = pt(9.5, sc),
            oc_hdr_pt = pt(9.8, sc),
            qc_txt_pt = pt(14.0, sc),
        ),
    };

    // Emit theme `@page` rules FIRST, then `@page cover` / `@page toc` so cover `margin: 0` always wins!
    format!("{theme_body}\n{named_pages_and_cover_css}")
}

/// Compile Markdown + Obsidian syntax into a complete book HTML document (with optional Cover & Index/TOC),
/// plus an optional front-matter-only HTML used to measure the exact number of Cover + Index pages.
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

fn compile_markdown_with_missing(
    markdown: &str,
    opts: &MarkdownOptions,
) -> (CompiledDocument, Vec<String>) {
    let is_rtl = opts.rtl || matches!(opts.theme, PdfTheme::ArabicBook | PdfTheme::ArabicBookDark);
    let source_path = opts.source_file_path.as_deref().map(Path::new);
    let custom_images_dir = opts.images_dir.as_deref().map(Path::new);
    let mut resolver = VaultImageResolver::new(source_path, custom_images_dir, is_rtl);

    let step0 = strip_obsidian_comments(&strip_yaml_frontmatter(markdown));
    let step1 = normalize_headings(&step0);
    let step2 = preprocess_callouts(&step1, &mut resolver, is_rtl);
    let step3 = resolver.resolve_document_images(&step2);
    let step4 = preprocess_obsidian_inline_syntax(&step3);
    let step5 = fix_horizontal_rules(&separate_blockquotes_and_fences(&step4));

    let mut parser_opts = Options::empty();
    parser_opts.insert(Options::ENABLE_TABLES);
    parser_opts.insert(Options::ENABLE_FOOTNOTES);
    parser_opts.insert(Options::ENABLE_STRIKETHROUGH);
    parser_opts.insert(Options::ENABLE_TASKLISTS);

    let parser = Parser::new_ext(&step5, parser_opts);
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
        format!(
            r#"<section class="cover">
  <div class="cover-frame">
    <div class="cover-content">
      {kicker}
      <div class="cover-title">{}</div>
      <div class="cover-divider">
        <span class="line"></span>
        <span class="diamond"></span>
        <span class="line"></span>
      </div>
      <div class="cover-description">{}</div>
    </div>
  </div>
</section>"#,
            escape_html(&opts.title),
            escape_html(&opts.description)
        )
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

pub fn markdown_to_html_document(markdown: &str, opts: &MarkdownOptions) -> String {
    compile_markdown_document(markdown, opts).full_html
}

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

#[cfg(test)]
mod tests {
    use super::*;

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
        assert!(compiled.full_html.contains("class=\"obsidian-callout oc-info\""));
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

        // Without custom images_dir: 2 images missing (in_custom_dir.png and still_missing.png)
        let opts_no_custom = MarkdownOptions {
            source_file_path: Some(md_file.to_string_lossy().to_string()),
            images_dir: None,
            ..Default::default()
        };
        let missing_before = find_missing_images(md, &opts_no_custom);
        assert_eq!(
            missing_before,
            vec!["in_custom_dir.png".to_string(), "still_missing.png".to_string()]
        );

        // With custom images_dir: only still_missing.png remains missing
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

        // 1. Arabic Dark A5 Book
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

        // 2. English A4 Book with Cover + Index + Long Code Blocks + Quotes + Callouts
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
        assert_eq!(en_res.front_matter_pages, 2, "English A4 Cover + TOC must stay exactly 2 pages without overflowing!");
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
        assert!(!pdf_path.exists(), "cancelled PDF render must not write output file");
    }
}
