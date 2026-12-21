use crate::types::{AnkiOptions, CardSubmission};
use sha1::{Digest, Sha1};
use std::collections::HashMap;
use std::path::Path;

pub fn content_addressed_filename(original_name: &str, bytes: &[u8]) -> String {
    let mut hasher = Sha1::new();
    hasher.update(bytes);
    let digest = hex::encode(hasher.finalize());
    let short_hash = &digest[..12];

    let path = Path::new(original_name);
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("card");
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("png");

    format!("{stem}-{short_hash}.{ext}")
}

pub fn build_note_fields(
    card: &CardSubmission,
    opts: &AnkiOptions,
    media_filename: &str,
) -> HashMap<String, String> {
    let mut fields = HashMap::new();
    let img_tag = format!(r#"<img src="{media_filename}" />"#);

    let marker = if opts.embed_dedupe_marker {
        let escaped = html_escape(&format!("{}/{}", opts.deck_name, card.image_name));
        format!(r#"<span style="display:none">{escaped}</span>"#)
    } else {
        String::new()
    };

    let image_field = &opts.field_mapping.image_field;
    let prompt_field = &opts.field_mapping.prompt_field;

    let front_html = nl2br(&card.front_text);
    let back_html = nl2br(&card.back_text);

    if image_field == prompt_field {
        let combined = join_non_empty(&[&marker, &front_html, &img_tag, &back_html]);
        fields.insert(image_field.clone(), combined);
    } else {
        let img_side_text = if image_field.eq_ignore_ascii_case("front") {
            &front_html
        } else {
            &back_html
        };
        let prompt_side_text = if prompt_field.eq_ignore_ascii_case("front") {
            &front_html
        } else {
            &back_html
        };

        fields.insert(
            image_field.clone(),
            join_non_empty(&[&marker, img_side_text, &img_tag]),
        );
        fields.insert(prompt_field.clone(), prompt_side_text.clone());
    }

    if let Some(ref extra_name) = opts.field_mapping.extra_field {
        if !extra_name.is_empty() && extra_name != image_field && extra_name != prompt_field {
            if let Some(ref extra_val) = card.extra_text {
                fields.insert(extra_name.clone(), nl2br(extra_val));
            }
        }
    }

    fields
}

fn join_non_empty(parts: &[&str]) -> String {
    parts
        .iter()
        .copied()
        .filter(|s| !s.trim().is_empty())
        .collect::<Vec<_>>()
        .join("<br/>")
}

fn html_escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn nl2br(s: &str) -> String {
    if s.trim().is_empty() {
        return String::new();
    }
    html_escape(s.trim()).replace('\n', "<br/>")
}
