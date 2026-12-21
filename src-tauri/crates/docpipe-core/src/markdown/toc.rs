use super::obsidian::{escape_html, unescape_html_entities};
use regex::{Captures, Regex};

#[derive(Debug, Clone)]
pub struct TocEntry {
    pub level: u8,
    pub id: String,
    pub text: String,
}

/// Attach unique IDs (`sec-1`, `sec-2`, ...) to every heading and collect TOC entries (`h2`..`h6`).
pub(super) fn add_heading_ids(body_html: &str) -> (String, Vec<TocEntry>) {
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

pub(super) fn build_toc_html(entries: &[TocEntry]) -> String {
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
