use crate::markdown::VaultImageResolver;
use crate::types::{MarkdownOptions, PageSize};
use regex::Regex;
use std::collections::HashMap;

pub(super) fn page_size_scale(page_size: PageSize) -> f32 {
    match page_size {
        PageSize::A5 => 1.0,
        PageSize::A4 => 1.24,
        PageSize::Letter => 1.26,
    }
}

pub(super) fn effective_scale(opts: &MarkdownOptions) -> f32 {
    let user_scale = if opts.font_scale.is_finite() && opts.font_scale > 0.0 {
        opts.font_scale.clamp(0.75, 2.0)
    } else {
        1.0
    };
    page_size_scale(opts.page_size) * user_scale
}

pub(super) fn pt(base: f32, scale: f32) -> String {
    format!("{:.2}pt", base * scale)
}

/// Escape plain text safely for Typst markup content mode.
pub(super) fn escape_typst(text: &str) -> String {
    let mut out = String::with_capacity(text.len() + 8);
    for ch in text.chars() {
        match ch {
            '\\' | '#' | '$' | '*' | '_' | '`' | '<' | '>' | '@' | '[' | ']' | '~' | '/' => {
                out.push('\\');
                out.push(ch);
            }
            _ => out.push(ch),
        }
    }
    out
}

/// Escape text for a Typst double-quoted string literal `"..."`.
pub(super) fn escape_typst_string(text: &str) -> String {
    let mut out = String::with_capacity(text.len() + 8);
    for ch in text.chars() {
        match ch {
            '\\' => out.push_str("\\\\"),
            '"' => out.push_str("\\\""),
            '\n' => out.push_str("\\n"),
            '\r' => {}
            _ => out.push(ch),
        }
    }
    out
}

/// Format inline Obsidian syntax (`==highlight==`, `[[Note|Alias]]`) inside plain text segments into Typst content.
pub(super) fn format_text_with_obsidian(text: &str) -> String {
    let token_re = Regex::new(
        r"==(\S(?:.*?\S)?)==|==(\S)==|\[\[([^\]|]+?)(?:\|([^\]]+))?\]\]",
    )
    .expect("valid obsidian inline regex");

    let mut out = String::with_capacity(text.len() + 16);
    let mut last = 0;

    for caps in token_re.captures_iter(text) {
        let m = caps.get(0).unwrap();
        out.push_str(&escape_typst(&text[last..m.start()]));

        if let Some(hl) = caps.get(1).or_else(|| caps.get(2)) {
            out.push_str(&format!("#hl[{}]", escape_typst(hl.as_str())));
        } else if let Some(target) = caps.get(3) {
            let display = caps
                .get(4)
                .map(|a| a.as_str().trim())
                .unwrap_or_else(|| target.as_str().trim());
            out.push_str(&format!("#wlink[{}]", escape_typst(display)));
        }
        last = m.end();
    }

    out.push_str(&escape_typst(&text[last..]));
    out
}

/// Format inline markdown/obsidian inside callout bodies (bold, inline code, `==highlight==`, `[[wikilink]]`, `![[image]]`).
pub(super) fn format_callout_line(
    line: &str,
    resolver: &mut VaultImageResolver,
    vfiles: &mut HashMap<String, Vec<u8>>,
    is_rtl: bool,
) -> String {
    let wiki_img_re =
        Regex::new(r"!\[\[([^\]|]+?)(?:\|([^\]]*))?\]\]").expect("valid wiki img regex");
    let md_img_re = Regex::new(r"!\[([^\]]*)\]\(([^)\s]+)(?:\s+[^)]*)?\)")
        .expect("valid md img regex");

    if let Some(caps) = wiki_img_re.captures(line.trim()) {
        if caps.get(0).unwrap().as_str() == line.trim() {
            let name = caps[1].trim();
            let extra = caps.get(2).map(|m| m.as_str()).unwrap_or("");
            return emit_typst_image(name, extra, resolver, vfiles, is_rtl);
        }
    }
    if let Some(caps) = md_img_re.captures(line.trim()) {
        if caps.get(0).unwrap().as_str() == line.trim() {
            let alt = caps[1].trim();
            let target = caps[2].trim().replace("%20", " ");
            return emit_typst_image(&target, alt, resolver, vfiles, is_rtl);
        }
    }

    let bold_code_re = Regex::new(r"\*\*(.+?)\*\*|`([^`]+)`").expect("valid bold/code regex");
    let mut out = String::new();
    let mut last = 0;
    for caps in bold_code_re.captures_iter(line) {
        let m = caps.get(0).unwrap();
        out.push_str(&format_text_with_obsidian(&line[last..m.start()]));
        if let Some(bold) = caps.get(1) {
            out.push_str(&format!("#strong[{}]", format_text_with_obsidian(bold.as_str())));
        } else if let Some(code) = caps.get(2) {
            out.push_str(&format!(
                "#inline_code(\"{}\")",
                escape_typst_string(code.as_str())
            ));
        }
        last = m.end();
    }
    out.push_str(&format_text_with_obsidian(&line[last..]));
    out
}

pub(super) fn emit_typst_image(
    name: &str,
    extra: &str,
    resolver: &mut VaultImageResolver,
    vfiles: &mut HashMap<String, Vec<u8>>,
    is_rtl: bool,
) -> String {
    let size_re = Regex::new(r"(?i)^(\d+)(?:\s*x\s*(\d+))?$").expect("valid size regex");
    let mut width_arg = String::from("width: 92%");
    let trimmed_extra = extra.trim();
    if let Some(caps) = size_re.captures(trimmed_extra) {
        if let Ok(w_px) = caps[1].parse::<f32>() {
            let w_pt = (w_px * 0.75).clamp(40.0, 460.0);
            width_arg = format!("width: {w_pt:.1}pt");
        }
    }

    if let Some(path) = resolver.find(name) {
        if let Ok(bytes) = std::fs::read(&path) {
            let ext = path
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("png")
                .to_lowercase();
            let safe_ext = match ext.as_str() {
                "jpg" | "jpeg" => "jpg",
                "gif" => "gif",
                "svg" => "svg",
                _ => "png",
            };
            // Convert WebP to PNG in-memory if needed so Typst always decodes cleanly
            let (final_bytes, final_ext) = if ext == "webp" {
                match image::load_from_memory(&bytes) {
                    Ok(img) => {
                        let mut buf = std::io::Cursor::new(Vec::new());
                        if img.write_to(&mut buf, image::ImageFormat::Png).is_ok() {
                            (buf.into_inner(), "png")
                        } else {
                            (bytes, safe_ext)
                        }
                    }
                    Err(_) => (bytes, safe_ext),
                }
            } else {
                (bytes, safe_ext)
            };

            let vname = format!("img_{}.{}", vfiles.len(), final_ext);
            vfiles.insert(vname.clone(), final_bytes);
            return format!("\n#align(center)[#image(\"{vname}\", {width_arg})]\n");
        }
    }

    let label = if is_rtl {
        "الصورة غير موجودة"
    } else {
        "Image not found"
    };
    format!(
        "\n#missing_img[\"{}: {}\"]\n",
        escape_typst(label),
        escape_typst(name)
    )
}
