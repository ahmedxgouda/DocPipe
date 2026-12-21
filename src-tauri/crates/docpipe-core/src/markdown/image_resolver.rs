use super::obsidian::{escape_html, format_inline_obsidian};
use regex::Regex;
use std::collections::HashMap;
use std::path::{Path, PathBuf};

const VAULT_SKIP_DIRS: &[&str] = &[".obsidian", ".git", ".trash", ".stfolder", "node_modules"];

/// Resolves Obsidian `![[image.png]]` and Markdown `![alt](image.png)` images using the lookup order:
/// 1. Directory of the `.md` file
/// 2. `./images` (and `./Images`, `./attachments`, `./assets`) subdirectory next to the `.md` file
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
            found = direct_abs
                .canonicalize()
                .ok()
                .or_else(|| Some(direct_abs.to_path_buf()));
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

        // 2. ./images (and ./Images, ./attachments, ./assets) subdirectory next to the .md file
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

    pub(super) fn img_html(&mut self, name: &str, extra: &str) -> String {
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

        if name.starts_with("http://") || name.starts_with("https://") || name.starts_with("data:")
        {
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

    pub(super) fn render_inline(&mut self, text: &str) -> String {
        let wiki_img_re =
            Regex::new(r"!\[\[([^\]|]+?)(?:\|([^\]]*))?\]\]").expect("valid wikilink image regex");

        let mut step1 = String::new();
        let mut last = 0;
        for caps in wiki_img_re.captures_iter(text) {
            let m = caps.get(0).unwrap();
            step1.push_str(&text[last..m.start()]);
            let name = caps[1].trim();
            let extra = caps.get(2).map(|c| c.as_str()).unwrap_or("");
            step1.push_str(&format!("__IMG_PLACEHOLDER__{name}__{extra}__"));
            last = m.end();
        }
        step1.push_str(&text[last..]);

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
        out
    }

    pub(super) fn resolve_document_images(&mut self, text: &str) -> String {
        let wiki_img_re =
            Regex::new(r"!\[\[([^\]|]+?)(?:\|([^\]]*))?\]\]").expect("valid wikilink image regex");
        let md_img_re =
            Regex::new(r"!\[([^\]]*)\]\(([^)]+)\)").expect("valid markdown image regex");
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

            let mut step2 = String::with_capacity(step1.len());
            let mut last2 = 0;
            for caps in md_img_re.captures_iter(&step1) {
                let m = caps.get(0).unwrap();
                step2.push_str(&step1[last2..m.start()]);
                let alt = caps[1].trim();
                let raw_target = caps[2].trim();
                let target = if raw_target.starts_with('<') {
                    raw_target
                        .split('>')
                        .next()
                        .unwrap_or(raw_target)
                        .trim_start_matches('<')
                } else {
                    raw_target.split_whitespace().next().unwrap_or(raw_target)
                };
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
