use crate::cancel::CancelToken;
use crate::markdown::{
    default_callout_title, normalize_headings, strip_obsidian_comments, strip_yaml_frontmatter,
    VaultImageResolver,
};
use crate::types::{
    MarkdownLayoutMetrics, MarkdownOptions, MarkdownPdfResult, PageMargins, PageSize, PdfTheme,
    PipelineError, PipelineStage, Result, StageProgressEvent,
};
use pulldown_cmark::{Alignment, CodeBlockKind, Event, HeadingLevel, Options, Parser, Tag, TagEnd};
use regex::Regex;
use std::collections::HashMap;
use std::path::Path;
use std::sync::LazyLock;
use typst::diag::{FileError, FileResult};
use typst::foundations::{Bytes, Datetime, Duration, Label, NativeElement, Selector, StyleChain};
use typst::model::HeadingElem;
use typst::syntax::{FileId, RootedPath, Source, VirtualPath, VirtualRoot};
use typst::text::{Font, FontBook};
use typst::utils::{LazyHash, PicoStr};
use typst::{Library, LibraryExt, World};
use typst_layout::PagedDocument;
use typst_pdf::PdfOptions;

// Embedded open-source (OFL / Bitstream) Arabic & Latin fonts — zero OS font dependencies!
static EMBEDDED_FONT_BYTES: &[&[u8]] = &[
    include_bytes!("../assets/fonts/Amiri-Regular.ttf"),
    include_bytes!("../assets/fonts/Amiri-Bold.ttf"),
    include_bytes!("../assets/fonts/Amiri-Italic.ttf"),
    include_bytes!("../assets/fonts/AmiriQuran.ttf"),
    include_bytes!("../assets/fonts/NotoKufiArabic-Regular.ttf"),
    include_bytes!("../assets/fonts/NotoKufiArabic-Bold.ttf"),
    include_bytes!("../assets/fonts/DejaVuSans.ttf"),
    include_bytes!("../assets/fonts/DejaVuSans-Bold.ttf"),
    include_bytes!("../assets/fonts/DejaVuSansMono.ttf"),
];

struct EmbeddedFontStore {
    book: LazyHash<FontBook>,
    fonts: Vec<Font>,
}

static FONT_STORE: LazyLock<EmbeddedFontStore> = LazyLock::new(|| {
    let mut book = FontBook::new();
    let mut fonts = Vec::new();
    for &raw in EMBEDDED_FONT_BYTES {
        let bytes = Bytes::new(raw);
        for font in Font::iter(bytes) {
            book.push(font.info().clone());
            fonts.push(font);
        }
    }
    EmbeddedFontStore {
        book: LazyHash::new(book),
        fonts,
    }
});

static TYPST_LIBRARY: LazyLock<LazyHash<Library>> =
    LazyLock::new(|| LazyHash::new(Library::default()));

struct DocPipeWorld {
    main_id: FileId,
    source: Source,
    files: HashMap<FileId, Bytes>,
}

impl DocPipeWorld {
    fn new(typst_source: String, virtual_files: HashMap<String, Vec<u8>>) -> Self {
        let main_id = RootedPath::new(
            VirtualRoot::Project,
            VirtualPath::new("main.typ").expect("valid main.typ path"),
        )
        .intern();
        let source = Source::new(main_id, typst_source);
        let mut files = HashMap::with_capacity(virtual_files.len());
        for (vpath, data) in virtual_files {
            if let Ok(vp) = VirtualPath::new(vpath) {
                let fid = RootedPath::new(VirtualRoot::Project, vp).intern();
                files.insert(fid, Bytes::new(data));
            }
        }
        Self {
            main_id,
            source,
            files,
        }
    }
}

impl World for DocPipeWorld {
    fn library(&self) -> &LazyHash<Library> {
        &TYPST_LIBRARY
    }

    fn book(&self) -> &LazyHash<FontBook> {
        &FONT_STORE.book
    }

    fn main(&self) -> FileId {
        self.main_id
    }

    fn source(&self, id: FileId) -> FileResult<Source> {
        if id == self.main_id {
            Ok(self.source.clone())
        } else {
            Err(FileError::NotFound(
                id.vpath().get_without_slash().into(),
            ))
        }
    }

    fn file(&self, id: FileId) -> FileResult<Bytes> {
        if id == self.main_id {
            Ok(Bytes::from_string(self.source.text().to_string()))
        } else if let Some(b) = self.files.get(&id) {
            Ok(b.clone())
        } else {
            Err(FileError::NotFound(
                id.vpath().get_without_slash().into(),
            ))
        }
    }

    fn font(&self, index: usize) -> Option<Font> {
        FONT_STORE.fonts.get(index).cloned()
    }

    fn today(&self, _offset: Option<Duration>) -> Option<Datetime> {
        None
    }
}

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

/// Escape plain text safely for Typst markup content mode.
fn escape_typst(text: &str) -> String {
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
fn escape_typst_string(text: &str) -> String {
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
fn format_text_with_obsidian(text: &str) -> String {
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
fn format_callout_line(
    line: &str,
    resolver: &mut VaultImageResolver,
    vfiles: &mut HashMap<String, Vec<u8>>,
    is_rtl: bool,
) -> String {
    let wiki_img_re =
        Regex::new(r"!\[\[([^\]|]+?)(?:\|([^\]]*))?\]\]").expect("valid wiki img regex");
    let md_img_re = Regex::new(r"!\[([^\]]*)\]\(([^)\s]+)(?:\s+[^)]*)?\)")
        .expect("valid md img regex");

    // Check if the line is primarily an embedded image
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

fn emit_typst_image(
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

#[derive(Debug, Clone)]
struct ThemePalette {
    paper_bg: &'static str,
    text_col: &'static str,
    heading_col: &'static str,
    subheading_col: &'static str,
    accent: &'static str,
    muted: &'static str,
    cover_bg: &'static str,
    cover_border: &'static str,
    cover_title: &'static str,
    cover_desc: &'static str,
    mark_bg: &'static str,
    mark_fg: &'static str,
    code_bg: &'static str,
    code_border: &'static str,
    code_fg: &'static str,
    quote_bg: &'static str,
    quote_border: &'static str,
    table_hdr_bg: &'static str,
    table_border: &'static str,
    quran_bg: &'static str,
    quran_border: &'static str,
    quran_hdr: &'static str,
    quran_text: &'static str,
    bullet_1: &'static str,
    bullet_2: &'static str,
    bullet_3: &'static str,
    bullet_4: &'static str,
    list_guide: &'static str,
    strong_col: &'static str,
    body_font: &'static str,
    heading_font: &'static str,
    is_dark: bool,
    is_arabic_style: bool,
}

fn theme_palette(theme: PdfTheme) -> ThemePalette {
    match theme {
        PdfTheme::ArabicBook => ThemePalette {
            paper_bg: "#ffffff",
            text_col: "#1c1c1c",
            heading_col: "#123a2c",
            subheading_col: "#1d4a3a",
            accent: "#d4af37",
            muted: "#a07d35",
            cover_bg: "#123a2c",
            cover_border: "#d4af37",
            cover_title: "#f0cf6e",
            cover_desc: "#f6efd9",
            mark_bg: "#f4e29a",
            mark_fg: "#1c1c1c",
            code_bg: "#f8f5ec",
            code_border: "#e2d5b5",
            code_fg: "#123a2c",
            quote_bg: "#f7f1e1",
            quote_border: "#d4af37",
            table_hdr_bg: "#fbf6e6",
            table_border: "#e2d5b5",
            quran_bg: "#fbf6e6",
            quran_border: "#d4af37",
            quran_hdr: "#123a2c",
            quran_text: "#262626",
            bullet_1: "#123a2c",
            bullet_2: "#c9a227",
            bullet_3: "#8a6d2f",
            bullet_4: "#a07d35",
            list_guide: "#e2d5b5",
            strong_col: "#123a2c",
            body_font: "\"Amiri\", \"DejaVu Sans\"",
            heading_font: "\"Noto Kufi Arabic\", \"Amiri\", \"DejaVu Sans\"",
            is_dark: false,
            is_arabic_style: true,
        },
        PdfTheme::ArabicBookDark => ThemePalette {
            paper_bg: "#0f1115",
            text_col: "#eae6dc",
            heading_col: "#6ee7b7",
            subheading_col: "#a7f3d0",
            accent: "#d4af37",
            muted: "#d4af37",
            cover_bg: "#0b1a14",
            cover_border: "#d4af37",
            cover_title: "#f5d77f",
            cover_desc: "#eae6dc",
            mark_bg: "#5a4612",
            mark_fg: "#fef3c7",
            code_bg: "#161920",
            code_border: "#262b36",
            code_fg: "#e2e8f0",
            quote_bg: "#161b22",
            quote_border: "#d4af37",
            table_hdr_bg: "#161920",
            table_border: "#262b36",
            quran_bg: "#151e1a",
            quran_border: "#d4af37",
            quran_hdr: "#d4af37",
            quran_text: "#f8f5ec",
            bullet_1: "#6ee7b7",
            bullet_2: "#d4af37",
            bullet_3: "#a7f3d0",
            bullet_4: "#fbbf24",
            list_guide: "#323c3a",
            strong_col: "#fef3c7",
            body_font: "\"Amiri\", \"DejaVu Sans\"",
            heading_font: "\"Noto Kufi Arabic\", \"Amiri\", \"DejaVu Sans\"",
            is_dark: true,
            is_arabic_style: true,
        },
        PdfTheme::MinimalDark => ThemePalette {
            paper_bg: "#0f1115",
            text_col: "#e2e8f0",
            heading_col: "#c7d2fe",
            subheading_col: "#e2e8f0",
            accent: "#6366f1",
            muted: "#94a3b8",
            cover_bg: "#11141c",
            cover_border: "#6366f1",
            cover_title: "#eef2ff",
            cover_desc: "#cbd5e1",
            mark_bg: "#4c3b11",
            mark_fg: "#fef3c7",
            code_bg: "#161920",
            code_border: "#262b36",
            code_fg: "#e2e8f0",
            quote_bg: "#161920",
            quote_border: "#6366f1",
            table_hdr_bg: "#161920",
            table_border: "#262b36",
            quran_bg: "#151e1a",
            quran_border: "#d4af37",
            quran_hdr: "#d4af37",
            quran_text: "#f8f5ec",
            bullet_1: "#818cf8",
            bullet_2: "#38bdf8",
            bullet_3: "#34d399",
            bullet_4: "#94a3b8",
            list_guide: "#2e3545",
            strong_col: "#f8fafc",
            body_font: "\"DejaVu Sans\", \"Amiri\"",
            heading_font: "\"DejaVu Sans\", \"Noto Kufi Arabic\"",
            is_dark: true,
            is_arabic_style: false,
        },
        PdfTheme::CompactStudySheet => ThemePalette {
            paper_bg: "#ffffff",
            text_col: "#111827",
            heading_col: "#312e81",
            subheading_col: "#1f2937",
            accent: "#4f46e5",
            muted: "#64748b",
            cover_bg: "#1e293b",
            cover_border: "#6366f1",
            cover_title: "#f8fafc",
            cover_desc: "#cbd5e1",
            mark_bg: "#fef08a",
            mark_fg: "#111827",
            code_bg: "#f9fafb",
            code_border: "#e5e7eb",
            code_fg: "#111827",
            quote_bg: "#f8fafc",
            quote_border: "#4f46e5",
            table_hdr_bg: "#f3f4f6",
            table_border: "#d1d5db",
            quran_bg: "#fbf6e6",
            quran_border: "#d4af37",
            quran_hdr: "#123a2c",
            quran_text: "#262626",
            bullet_1: "#4f46e5",
            bullet_2: "#0ea5e9",
            bullet_3: "#10b981",
            bullet_4: "#64748b",
            list_guide: "#cbd5e1",
            strong_col: "#0f172a",
            body_font: "\"DejaVu Sans\", \"Amiri\"",
            heading_font: "\"DejaVu Sans\", \"Noto Kufi Arabic\"",
            is_dark: false,
            is_arabic_style: false,
        },
        PdfTheme::AcademicClean => ThemePalette {
            paper_bg: "#ffffff",
            text_col: "#18181b",
            heading_col: "#0f172a",
            subheading_col: "#334155",
            accent: "#6366f1",
            muted: "#64748b",
            cover_bg: "#1e293b",
            cover_border: "#6366f1",
            cover_title: "#f8fafc",
            cover_desc: "#cbd5e1",
            mark_bg: "#fef08a",
            mark_fg: "#18181b",
            code_bg: "#f8fafc",
            code_border: "#e2e8f0",
            code_fg: "#0f172a",
            quote_bg: "#f8fafc",
            quote_border: "#6366f1",
            table_hdr_bg: "#f1f5f9",
            table_border: "#e2e8f0",
            quran_bg: "#fbf6e6",
            quran_border: "#d4af37",
            quran_hdr: "#123a2c",
            quran_text: "#262626",
            bullet_1: "#4f46e5",
            bullet_2: "#0ea5e9",
            bullet_3: "#10b981",
            bullet_4: "#64748b",
            list_guide: "#cbd5e1",
            strong_col: "#0f172a",
            body_font: "\"DejaVu Sans\", \"Amiri\"",
            heading_font: "\"DejaVu Sans\", \"Noto Kufi Arabic\"",
            is_dark: false,
            is_arabic_style: false,
        },
    }
}

fn callout_colors(ctype: &str, is_dark: bool) -> (&'static str, &'static str) {
    match ctype {
        "info" | "note" => {
            if is_dark {
                ("#38bdf8", "#161920")
            } else {
                ("#1d5c8a", "#eff6ff")
            }
        }
        "tip" | "hint" | "important" | "success" | "check" | "done" => {
            if is_dark {
                ("#10b981", "#13201b")
            } else {
                ("#0e7a5f", "#ecfdf5")
            }
        }
        "warning" | "caution" | "attention" => {
            if is_dark {
                ("#f59e0b", "#1e1910")
            } else {
                ("#b07d2b", "#fffbeb")
            }
        }
        "danger" | "error" | "bug" => {
            if is_dark {
                ("#ef4444", "#211316")
            } else {
                ("#b91c1c", "#fef2f2")
            }
        }
        _ => {
            if is_dark {
                ("#6366f1", "#161920")
            } else {
                ("#4f46e5", "#eef2ff")
            }
        }
    }
}

struct TypstBuildOutput {
    source: String,
    vfiles: HashMap<String, Vec<u8>>,
    toc_entry_count: usize,
}

/// Convert raw Markdown + Obsidian syntax into a complete, self-contained Typst document.
fn build_typst_document(
    markdown: &str,
    opts: &MarkdownOptions,
    include_body: bool,
) -> TypstBuildOutput {
    let is_rtl = opts.rtl || matches!(opts.theme, PdfTheme::ArabicBook | PdfTheme::ArabicBookDark);
    let pal = theme_palette(opts.theme);
    let sc = effective_scale(opts);

    let paper = match opts.page_size {
        PageSize::A5 => "a5",
        PageSize::A4 => "a4",
        PageSize::Letter => "us-letter",
    };

    let (mx, my) = match (opts.theme, opts.margins) {
        (PdfTheme::CompactStudySheet, _) => ("11mm", "11mm"),
        (_, PageMargins::Compact) => ("12mm", "12mm"),
        (_, PageMargins::Normal) => ("16mm", "18mm"),
        (_, PageMargins::Wide) => ("22mm", "24mm"),
    };

    let body_base = if opts.theme == PdfTheme::CompactStudySheet {
        9.2
    } else if pal.is_arabic_style {
        10.5
    } else {
        10.2
    };

    let dir_val = if is_rtl { "rtl" } else { "ltr" };
    let lang_val = if is_rtl { "ar" } else { "en" };
    let side_border_key = if is_rtl { "right" } else { "left" };

    // Preamble with reusable styled components (Zero overlap, native HarfBuzz RTL, dark/light support)
    let mut typ = format!(
        r##"#set document(title: "{title_esc}")
#set text(
  font: ({body_font}),
  size: {body_pt},
  fill: rgb("{text_col}"),
  lang: "{lang_val}",
  dir: {dir_val},
)
#set par(
  justify: {justify},
  leading: {leading},
  spacing: {par_spacing},
)
#set page(
  paper: "{paper}",
  margin: (x: {mx}, y: {my}),
  fill: rgb("{paper_bg}"),
  header: align({hdr_align}, text(size: {hdr_pt}, fill: rgb("{muted}"))[{title_content}]),
  footer: context align(center, text(size: {hdr_pt}, fill: rgb("{muted}"))[#counter(page).display()]),
)

#let hl(body) = highlight(fill: rgb("{mark_bg}"), extent: 1.5pt, radius: 2pt, text(fill: rgb("{mark_fg}"))[#body])
#let wlink(body) = underline(stroke: (paint: rgb("{accent}"), dash: "dashed", thickness: 0.7pt), offset: 2pt, text(fill: rgb("{accent}"))[#body])
#let inline_code(s) = box(fill: rgb("{code_bg}"), stroke: 0.5pt + rgb("{code_border}"), inset: (x: 3pt, y: 1.5pt), outset: (y: 1pt), radius: 2.5pt, text(font: "DejaVu Sans Mono", size: {code_pt}, fill: rgb("{code_fg}"), dir: ltr)[#raw(s)])
#let code_block(s) = block(
  width: 100%,
  fill: rgb("{code_bg}"),
  stroke: 0.7pt + rgb("{code_border}"),
  inset: 3.5mm,
  radius: 4pt,
  breakable: true,
  align(left, text(font: "DejaVu Sans Mono", size: {code_pt}, fill: rgb("{code_fg}"), dir: ltr)[#raw(s, block: true)])
)
#let quote_box(body) = block(
  width: 100%,
  fill: rgb("{quote_bg}"),
  stroke: ({side_border_key}: 2.5pt + rgb("{quote_border}")),
  inset: (x: 4.5mm, y: 3mm),
  radius: 2.5pt,
  breakable: false,
  body
)
#let quran_box(hdr, body) = block(
  width: 100%,
  fill: rgb("{quran_bg}"),
  stroke: (rest: 0.6pt + rgb("{quran_border}"), right: 3.5pt + rgb("{quran_border}")),
  inset: (x: 5.5mm, y: 4mm),
  radius: 3pt,
  breakable: false,
  align(center)[
    #if hdr != [] [
      #text(font: ({heading_font}), size: {qc_hdr_pt}, weight: "bold", fill: rgb("{quran_hdr}"))[#hdr]
      #v(2mm)
    ]
    #text(font: ("Amiri Quran", "Amiri"), size: {qc_txt_pt}, fill: rgb("{quran_text}"), dir: rtl)[#body]
  ]
)
#let callout_box(border_hex, bg_hex, hdr, body) = block(
  width: 100%,
  fill: rgb(bg_hex),
  stroke: ({side_border_key}: 3pt + rgb(border_hex)),
  inset: (x: 4.5mm, y: 3mm),
  radius: 3pt,
  breakable: false,
  [
    #if hdr != [] [
      #text(font: ({heading_font}), size: {oc_hdr_pt}, weight: "bold", fill: rgb(border_hex))[#hdr]
      #v(1.2mm)
    ]
    #body
  ]
)
#let missing_img(msg) = block(
  width: 100%,
  fill: rgb("#fbf2f2"),
  stroke: (paint: rgb("#c98080"), dash: "dashed", thickness: 0.8pt),
  inset: 2.5mm,
  radius: 3pt,
  align(center, text(size: {hdr_pt}, fill: rgb("#a04040"))[#msg])
)
#let fancy_hr() = align(center)[
  #v(2.5mm)
  #box(width: 38%)[
    #line(length: 100%, stroke: 0.8pt + rgb("{accent}"))
  ]
  #v(2.5mm)
]

#show strong: set text(fill: rgb("{strong_col}"))

#show heading: set par(justify: false)
#show heading.where(level: 1): it => {{
  set text(font: ({heading_font}), size: {h1_pt}, weight: "bold", fill: rgb("{heading_col}"), spacing: {heading_word_spacing})
  block(above: 6mm, below: 4.5mm, sticky: true)[
    #it.body
    #v(-1.2mm)
    #line(length: 100%, stroke: 1.4pt + rgb("{accent}"))
  ]
}}
#show heading.where(level: 2): it => {{
  set text(font: ({heading_font}), size: {h2_pt}, weight: "bold", fill: rgb("{heading_col}"), spacing: {heading_word_spacing})
  block(above: 6mm, below: 4mm, sticky: true)[
    #it.body
    #v(-1.2mm)
    #line(length: 100%, stroke: 1pt + rgb("{accent}"))
  ]
}}
#show heading.where(level: 3): it => {{
  set text(font: ({heading_font}), size: {h3_pt}, weight: "bold", fill: rgb("{subheading_col}"), spacing: {heading_word_spacing})
  block(above: 5.5mm, below: 3.8mm, sticky: true, stroke: ({side_border_key}: 2.5pt + rgb("{accent}")), inset: ({side_border_key}: 3mm, y: 1mm))[#it.body]
}}
#show heading.where(level: 4): it => {{
  set text(font: ({heading_font}), size: {h4_pt}, weight: "bold", fill: rgb("{subheading_col}"), spacing: {heading_word_spacing})
  block(above: 5mm, below: 3.5mm, sticky: true)[#it.body]
}}
#show heading.where(level: 5): it => {{
  set text(font: ({heading_font}), size: {h5_pt}, weight: "bold", fill: rgb("{subheading_col}"), spacing: {heading_word_spacing})
  block(above: 4.5mm, below: 3.2mm, sticky: true)[#it.body]
}}
#show heading.where(level: 6): it => {{
  set text(font: ({heading_font}), size: {h6_pt}, weight: "bold", fill: rgb("{muted}"), spacing: {heading_word_spacing})
  block(above: 4mm, below: 3mm, sticky: true)[#it.body]
}}

#let dp_markers = (
  text(fill: rgb("{bullet_1}"), weight: "bold")[•],
  text(fill: rgb("{bullet_2}"), weight: "bold")[◦],
  text(fill: rgb("{bullet_3}"))[▪],
  text(fill: rgb("{bullet_4}"))[–],
)
#let dp_list(depth, body) = {{
  let is_sub = depth > 0
  let marker = dp_markers.at(calc.min(depth, dp_markers.len() - 1))
  let body_gap = if is_sub {{ 1.6mm }} else {{ 1.9mm }}
  if is_sub {{
    let content = block(
      width: 100%,
      breakable: true,
      stroke: ({side_border_key}: 0.8pt + rgb("{list_guide}")),
      inset: ({side_border_key}: 2.1mm, y: 0.4mm),
      above: {list_sub_above},
      below: {list_sub_below},
    )[
      #set list(
        spacing: {list_spacing},
        indent: 0mm,
        body-indent: body_gap,
        marker: marker,
      )
      #set enum(
        spacing: {list_spacing},
        indent: 0mm,
        body-indent: body_gap,
        numbering: (..nums) => text(fill: rgb("{bullet_1}"), weight: "bold")[#numbering("1.", ..nums)],
      )
      #body
    ]
    block(
      width: 100%,
      breakable: true,
      above: {list_sub_above},
      below: {list_sub_below},
      pad({side_border_key}: -2.5mm)[#content],
    )
  }} else {{
    block(
      width: 100%,
      breakable: true,
      above: 0.85em,
      below: 0.85em,
    )[
      #set list(
        spacing: {list_spacing},
        indent: 2mm,
        body-indent: body_gap,
        marker: marker,
      )
      #set enum(
        spacing: {list_spacing},
        indent: 2mm,
        body-indent: body_gap,
        numbering: (..nums) => text(fill: rgb("{bullet_1}"), weight: "bold")[#numbering("1.", ..nums)],
      )
      #body
    ]
  }}
}}

#set list(
  spacing: {list_spacing},
  indent: 2mm,
  body-indent: 1.9mm,
  marker: dp_markers,
)
#set enum(
  spacing: {list_spacing},
  indent: 2mm,
  body-indent: 1.9mm,
  numbering: (..nums) => text(fill: rgb("{bullet_1}"), weight: "bold")[#numbering("1.", ..nums)],
)

#show outline.entry: it => {{
  let entry_col = if it.level <= 2 {{ rgb("{heading_col}") }} else {{ rgb("{text_col}") }}
  let entry_weight = if it.level <= 2 {{ "bold" }} else {{ "regular" }}
  let entry_size = if it.level <= 2 {{ {toc_l2_pt} }} else {{ {toc_entry_pt} }}
  link(
    it.element.location(),
    block(width: 100%, inset: (y: 2.5pt), below: 1.5pt)[
      #set par(justify: false)
      #set text(font: ({body_font}), size: entry_size, weight: entry_weight, fill: entry_col)
      #it.indented(
        it.prefix(),
        it.body() + [ ] + box(width: 1fr, repeat(text(fill: rgb("{muted}"))[. ])) + [ ] + text(fill: rgb("{muted}"), weight: "bold")[#it.page()]
      )
    ]
  )
}}
"##,
        title_esc = escape_typst_string(&opts.title),
        title_content = escape_typst(&opts.title),
        body_font = pal.body_font,
        heading_font = pal.heading_font,
        body_pt = pt(body_base, sc),
        text_col = pal.text_col,
        lang_val = lang_val,
        dir_val = dir_val,
        justify = if pal.is_arabic_style { "true" } else { "false" },
        leading = if pal.is_arabic_style { "0.85em" } else { "0.68em" },
        par_spacing = if opts.theme == PdfTheme::CompactStudySheet {
            "0.65em"
        } else {
            "0.95em"
        },
        paper = paper,
        mx = mx,
        my = my,
        paper_bg = pal.paper_bg,
        hdr_align = if is_rtl { "center" } else { "right" },
        hdr_pt = pt(8.5, sc),
        muted = pal.muted,
        mark_bg = pal.mark_bg,
        mark_fg = pal.mark_fg,
        accent = pal.accent,
        code_bg = pal.code_bg,
        code_border = pal.code_border,
        code_fg = pal.code_fg,
        code_pt = pt(8.6, sc),
        quote_bg = pal.quote_bg,
        quote_border = pal.quote_border,
        side_border_key = side_border_key,
        quran_bg = pal.quran_bg,
        quran_border = pal.quran_border,
        quran_hdr = pal.quran_hdr,
        quran_text = pal.quran_text,
        qc_hdr_pt = pt(9.5, sc),
        qc_txt_pt = pt(13.5, sc),
        oc_hdr_pt = pt(9.8, sc),
        heading_col = pal.heading_col,
        subheading_col = pal.subheading_col,
        h1_pt = pt(18.5, sc),
        h2_pt = pt(15.0, sc),
        h3_pt = pt(12.8, sc),
        h4_pt = pt(11.4, sc),
        h5_pt = pt(10.6, sc),
        h6_pt = pt(10.0, sc),
        toc_l2_pt = pt(11.2, sc),
        toc_entry_pt = pt(10.2, sc),
        bullet_1 = pal.bullet_1,
        bullet_2 = pal.bullet_2,
        bullet_3 = pal.bullet_3,
        bullet_4 = pal.bullet_4,
        list_guide = pal.list_guide,
        list_spacing = if pal.is_arabic_style { "1.25em" } else { "1.05em" },
        list_sub_above = if pal.is_arabic_style { "1.1em" } else { "0.85em" },
        list_sub_below = if pal.is_arabic_style { "0.85em" } else { "0.6em" },
        strong_col = pal.strong_col,
        heading_word_spacing = if pal.is_arabic_style { "62%" } else { "100%" },
    );

    // ==================== COVER PAGE (Full-bleed, Zero Overlap, Tight Arabic Word Spacing) ====================
    if opts.include_cover {
        let kicker_block = if is_rtl {
            format!(
                r#"#text(font: "Amiri", size: {kicker_pt}, fill: rgb("{border}"))[﷽]
                #v(7mm)"#,
                kicker_pt = pt(21.0, sc),
                border = pal.cover_border,
            )
        } else {
            String::new()
        };

        typ.push_str(&format!(
            r#"
#page(paper: "{paper}", margin: 0pt, fill: rgb("{cover_bg}"), header: none, footer: none)[
  #set par(justify: false, leading: 0.65em)
  #pad(11mm)[
    #rect(width: 100%, height: 100%, stroke: 2.2pt + rgb("{cover_border}"), radius: 2mm, inset: 3pt)[
      #rect(width: 100%, height: 100%, stroke: 0.7pt + rgb("{cover_border}"), radius: 1.2mm, inset: 12mm)[
        #align(center + top)[#v(2mm)#rotate(45deg)[#rect(width: 7pt, height: 7pt, fill: rgb("{cover_border}"), stroke: none)]]
        #place(center + horizon)[
          #box(width: 92%)[
            #align(center)[
              {kicker_block}
              #text(font: ({heading_font}), size: {cover_title_pt}, weight: "bold", fill: rgb("{cover_title}"), spacing: {cover_word_spacing})[{title_text}]
              #v(7mm)
              #stack(dir: ltr, spacing: 4mm,
                align(horizon, line(length: 22mm, stroke: 0.9pt + rgb("{cover_border}"))),
                align(horizon, rotate(45deg)[#rect(width: 6pt, height: 6pt, fill: rgb("{cover_border}"), stroke: none)]),
                align(horizon, line(length: 22mm, stroke: 0.9pt + rgb("{cover_border}"))),
              )
              #v(7mm)
              #text(font: ({body_font}), size: {cover_desc_pt}, fill: rgb("{cover_desc}"))[{desc_text}]
            ]
          ]
        ]
        #place(center + bottom)[#rotate(45deg)[#rect(width: 7pt, height: 7pt, fill: rgb("{cover_border}"), stroke: none)]#v(2mm)]
      ]
    ]
  ]
]
"#,
            paper = paper,
            cover_bg = pal.cover_bg,
            cover_border = pal.cover_border,
            kicker_block = kicker_block,
            heading_font = pal.heading_font,
            cover_title_pt = pt(23.0, sc),
            cover_title = pal.cover_title,
            cover_word_spacing = if is_rtl { "55%" } else { "100%" },
            title_text = escape_typst(&opts.title),
            body_font = pal.body_font,
            cover_desc_pt = pt(12.0, sc),
            cover_desc = pal.cover_desc,
            desc_text = escape_typst(&opts.description),
        ));
    }

    // Parse body Markdown to count TOC entries & render Typst body
    let source_path = opts.source_file_path.as_deref().map(Path::new);
    let custom_images_dir = opts.images_dir.as_deref().map(Path::new);
    let mut resolver = VaultImageResolver::new(source_path, custom_images_dir, is_rtl);
    let mut vfiles: HashMap<String, Vec<u8>> = HashMap::new();

    let (body_typst, toc_entry_count) =
        markdown_to_typst_body(markdown, opts, &pal, &mut resolver, &mut vfiles, is_rtl);

    // ==================== INDEX / TABLE OF CONTENTS PAGE ====================
    if opts.include_toc && toc_entry_count > 0 {
        let toc_title = if is_rtl {
            "فهرس المحتويات"
        } else {
            "Table of Contents"
        };
        typ.push_str(&format!(
            r#"
#page(
  paper: "{paper}",
  margin: (x: {mx}, y: {my}),
  fill: rgb("{paper_bg}"),
  header: none,
  footer: context align(center, text(size: {hdr_pt}, fill: rgb("{muted}"))[#counter(page).display("i")]),
)[
  #align(center)[
    #text(font: ({heading_font}), size: {toc_title_pt}, weight: "bold", fill: rgb("{heading_col}"))[{toc_title}]
  ]
  #line(length: 100%, stroke: 1.5pt + rgb("{accent}"))
  #v(4mm)
  #outline(title: none, indent: 6mm, depth: 6)
]
"#,
            paper = paper,
            mx = mx,
            my = my,
            paper_bg = pal.paper_bg,
            hdr_pt = pt(8.5, sc),
            muted = pal.muted,
            heading_font = pal.heading_font,
            toc_title_pt = pt(18.0, sc),
            heading_col = pal.heading_col,
            toc_title = toc_title,
            accent = pal.accent,
        ));
    }

    if include_body {
        typ.push_str("\n#metadata(\"body-start\") <docpipe-body-start>\n");
        typ.push_str(&body_typst);
    }

    TypstBuildOutput {
        source: typ,
        vfiles,
        toc_entry_count,
    }
}

/// Convert Markdown + Obsidian callouts/highlights/wikilinks/images into Typst body markup.
fn markdown_to_typst_body(
    markdown: &str,
    opts: &MarkdownOptions,
    pal: &ThemePalette,
    resolver: &mut VaultImageResolver,
    vfiles: &mut HashMap<String, Vec<u8>>,
    is_rtl: bool,
) -> (String, usize) {
    let cleaned = normalize_headings(&strip_obsidian_comments(&strip_yaml_frontmatter(markdown)));

    // Split out Obsidian callouts (> [!type] Title) cleanly outside fenced code blocks into placeholders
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
                let mut body_lines = Vec::new();
                i += 1;
                while i < lines.len() && lines[i].trim_start().starts_with('>') {
                    let line_clean = quote_prefix_re.replace(lines[i], "");
                    if !line_clean.trim().is_empty() {
                        body_lines.push(format_callout_line(
                            line_clean.as_ref(),
                            resolver,
                            vfiles,
                            is_rtl,
                        ));
                    }
                    i += 1;
                }

                let joined_body = body_lines.join(" \\\n");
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
                    let (border_hex, bg_hex) = callout_colors(&ctype, pal.is_dark);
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

    // Also resolve Obsidian ![[image.png|300]] and [[Note|Alias]] wikilinks outside code spans/fences
    // before pulldown-cmark splits `[` and `]` into separate text events!
    let wiki_img_re =
        Regex::new(r"!\[\[([^\]|]+?)(?:\|([^\]]*))?\]\]").expect("valid wiki img regex");
    let wiki_link_re =
        Regex::new(r"\[\[([^\]|]+?)(?:\|([^\]]+))?\]\]").expect("valid wiki link regex");
    let code_span_re = Regex::new(r"`[^`]+`").expect("valid code span regex");
    let mut img_placeholders: Vec<String> = Vec::new();
    let mut link_placeholders: Vec<String> = Vec::new();
    let mut final_md_lines: Vec<String> = Vec::with_capacity(processed_md.len());
    in_fence = false;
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
            let mut s1 = String::new();
            let mut last = 0;
            for caps in wiki_img_re.captures_iter(chunk) {
                let m = caps.get(0).unwrap();
                s1.push_str(&chunk[last..m.start()]);
                let name = caps[1].trim();
                let extra = caps.get(2).map(|c| c.as_str()).unwrap_or("");
                let img_typ = emit_typst_image(name, extra, resolver, vfiles, is_rtl);
                let idx = img_placeholders.len();
                img_placeholders.push(img_typ);
                s1.push_str(&format!("DOCPIPEIMGPLACEHOLDER{idx}END"));
                last = m.end();
            }
            s1.push_str(&chunk[last..]);

            let mut s2 = String::new();
            let mut last2 = 0;
            for caps in wiki_link_re.captures_iter(&s1) {
                let m = caps.get(0).unwrap();
                s2.push_str(&s1[last2..m.start()]);
                let display = caps
                    .get(2)
                    .map(|c| c.as_str().trim())
                    .unwrap_or_else(|| caps[1].trim());
                let idx = link_placeholders.len();
                link_placeholders.push(format!("#wlink[{}]", escape_typst(display)));
                s2.push_str(&format!("DOCPIPELINKPLACEHOLDER{idx}END"));
                last2 = m.end();
            }
            s2.push_str(&s1[last2..]);
            rebuilt.push_str(&s2);
            rebuilt.push_str(cm.as_str());
            span_last = cm.end();
        }
        let tail = &line[span_last..];
        let mut s1 = String::new();
        let mut last = 0;
        for caps in wiki_img_re.captures_iter(tail) {
            let m = caps.get(0).unwrap();
            s1.push_str(&tail[last..m.start()]);
            let name = caps[1].trim();
            let extra = caps.get(2).map(|c| c.as_str()).unwrap_or("");
            let img_typ = emit_typst_image(name, extra, resolver, vfiles, is_rtl);
            let idx = img_placeholders.len();
            img_placeholders.push(img_typ);
            s1.push_str(&format!("DOCPIPEIMGPLACEHOLDER{idx}END"));
            last = m.end();
        }
        s1.push_str(&tail[last..]);
        let mut s2 = String::new();
        let mut last2 = 0;
        for caps in wiki_link_re.captures_iter(&s1) {
            let m = caps.get(0).unwrap();
            s2.push_str(&s1[last2..m.start()]);
            let display = caps
                .get(2)
                .map(|c| c.as_str().trim())
                .unwrap_or_else(|| caps[1].trim());
            let idx = link_placeholders.len();
            link_placeholders.push(format!("#wlink[{}]", escape_typst(display)));
            s2.push_str(&format!("DOCPIPELINKPLACEHOLDER{idx}END"));
            last2 = m.end();
        }
        s2.push_str(&s1[last2..]);
        rebuilt.push_str(&s2);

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
                    if pal.is_arabic_style && h2_seen > 0 {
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
            Event::Start(Tag::Paragraph) => {}
            Event::End(TagEnd::Paragraph) => {
                if !in_cell {
                    if list_stack.is_empty() {
                        target.push_str("\n\n");
                    } else {
                        target.push('\n');
                    }
                }
            }
            Event::Start(Tag::BlockQuote(_)) => {
                target.push_str("\n#quote_box[\n");
            }
            Event::End(TagEnd::BlockQuote(_)) => {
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
                target.push_str(&format!("#inline_code(\"{}\")", escape_typst_string(&c)));
            }
            Event::Rule => {
                target.push_str("\n#fancy_hr()\n\n");
            }
            Event::SoftBreak => target.push(' '),
            Event::HardBreak => target.push_str(" \\\n"),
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
                    tbl_border = pal.table_border,
                    tbl_hdr = pal.table_hdr_bg,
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
                            target.push_str(block);
                            continue;
                        }
                    }
                }
                // Replace any inline image / wikilink placeholders inside this text node
                if inline_ph_re.is_match(s) {
                    let mut last = 0;
                    for caps in inline_ph_re.captures_iter(s) {
                        let m = caps.get(0).unwrap();
                        target.push_str(&format_text_with_obsidian(&s[last..m.start()]));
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
                    target.push_str(&format_text_with_obsidian(&s[last..]));
                } else {
                    target.push_str(&format_text_with_obsidian(s));
                }
            }
            Event::Html(_) | Event::InlineHtml(_) => {}
            _ => {}
        }
    }

    (out, toc_count)
}

fn compile_typst_to_paged(
    typst_source: String,
    vfiles: HashMap<String, Vec<u8>>,
) -> Result<PagedDocument> {
    let world = DocPipeWorld::new(typst_source, vfiles);
    let warned = typst::compile::<PagedDocument>(&world);
    warned.output.map_err(|errors| {
        let joined = errors
            .iter()
            .map(|e| e.message.to_string())
            .collect::<Vec<_>>()
            .join("; ");
        PipelineError::MarkdownPdf(format!("Typst compile error: {joined}"))
    })
}

/// Inspect the already-compiled Typst document to determine the exact number of front-matter pages
/// (Cover + all TOC pages, even when the TOC spans multiple pages).
fn detect_front_matter_pages(
    doc: &PagedDocument,
    opts: &MarkdownOptions,
    toc_entry_count: usize,
    page_count: u32,
) -> u32 {
    if !opts.include_cover && !(opts.include_toc && toc_entry_count > 0) {
        return 0;
    }

    let intro = doc.introspector();
    Label::new(PicoStr::intern("docpipe-body-start"))
        .and_then(|lbl| intro.elements().query_label(lbl).ok())
        .and_then(|c| c.location())
        .and_then(|loc| intro.position(loc))
        .map(|pos| {
            (pos.page.get() as u32)
                .saturating_sub(1)
                .min(page_count.saturating_sub(1))
        })
        .unwrap_or_else(|| {
            ((opts.include_cover as u32)
                + ((opts.include_toc && toc_entry_count > 0) as u32))
                .min(page_count.saturating_sub(1))
        })
}

/// Compile Markdown in-memory with Typst (without PDF serialization) to measure the exact
/// total page count, front-matter page count, and exact 1-based page number of each TOC heading (`h2..h6`).
pub fn measure_markdown_layout(
    markdown: &str,
    opts: &MarkdownOptions,
) -> Result<MarkdownLayoutMetrics> {
    if markdown.trim().is_empty() {
        return Ok(MarkdownLayoutMetrics {
            page_count: 0,
            front_matter_pages: 0,
            toc_pages: Vec::new(),
        });
    }

    let full = build_typst_document(markdown, opts, true);
    let doc = compile_typst_to_paged(full.source, full.vfiles)?;
    let page_count = (doc.pages().len() as u32).max(1);
    let intro = doc.introspector();

    let heading_selector = Selector::Elem(HeadingElem::ELEM, None);
    let mut toc_pages = Vec::new();
    for elem in intro.elements().query(&heading_selector) {
        if let Some(h) = elem.to_packed::<HeadingElem>() {
            let lvl = h.resolve_level(StyleChain::default()).get();
            if lvl >= 2 {
                if let Some(loc) = elem.location() {
                    if let Some(pos) = intro.position(loc) {
                        toc_pages.push(pos.page.get() as u32);
                    }
                }
            }
        }
    }

    let front_matter_pages =
        detect_front_matter_pages(&doc, opts, full.toc_entry_count, page_count);

    Ok(MarkdownLayoutMetrics {
        page_count,
        front_matter_pages,
        toc_pages,
    })
}

/// Compile Markdown + Obsidian syntax directly to a PDF file in 100% pure Rust via embedded `typst` + `typst-pdf`
/// (zero external `weasyprint` or `chromium` CLI required!).
pub fn render_markdown_to_pdf_typst(
    markdown: &str,
    opts: &MarkdownOptions,
    output_pdf_path: &Path,
    html_preview: String,
) -> Result<MarkdownPdfResult> {
    render_markdown_to_pdf_typst_with_progress(markdown, opts, output_pdf_path, html_preview, |_| {})
}

/// Compile Markdown + Obsidian syntax directly to a PDF file while streaming real milestone progress events.
pub fn render_markdown_to_pdf_typst_with_progress<F>(
    markdown: &str,
    opts: &MarkdownOptions,
    output_pdf_path: &Path,
    html_preview: String,
    on_progress: F,
) -> Result<MarkdownPdfResult>
where
    F: FnMut(StageProgressEvent),
{
    render_markdown_to_pdf_typst_with_cancel(
        markdown,
        opts,
        output_pdf_path,
        html_preview,
        &CancelToken::new(),
        on_progress,
    )
}

/// Compile Markdown + Obsidian syntax directly to a PDF file while streaming progress events and checking cancellation.
pub fn render_markdown_to_pdf_typst_with_cancel<F>(
    markdown: &str,
    opts: &MarkdownOptions,
    output_pdf_path: &Path,
    html_preview: String,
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
        current: 1,
        total: 6,
        percent: 22.0,
        message: "Converting Markdown & resolving embedded images...".to_string(),
    });
    let full = build_typst_document(markdown, opts, true);

    cancel.check()?;
    on_progress(StageProgressEvent {
        stage: PipelineStage::Pdf,
        status: "running".to_string(),
        current: 2,
        total: 6,
        percent: 38.0,
        message: "Laying out paginated PDF document...".to_string(),
    });
    let mut doc = compile_typst_to_paged(full.source, full.vfiles)?;
    cancel.check()?;
    let page_count = (doc.pages().len() as u32).max(1);

    // Measure exact front-matter pages (Cover + all TOC pages, including multi-page TOCs) directly
    // from the compiled full document via the `<docpipe-body-start>` marker.
    let front_matter_pages =
        detect_front_matter_pages(&doc, opts, full.toc_entry_count, page_count);
    let body_start_page = (front_matter_pages + 1).min(page_count);

    // Embed front-matter count in PDF keywords so re-opening this PDF in "PDF to Anki" also excludes Cover & TOC
    if front_matter_pages > 0 {
        doc.info_mut()
            .keywords
            .push(format!("docpipe-front-matter:{front_matter_pages}").into());
    }

    cancel.check()?;
    on_progress(StageProgressEvent {
        stage: PipelineStage::Pdf,
        status: "running".to_string(),
        current: 3,
        total: 6,
        percent: 72.0,
        message: format!("Exporting PDF ({page_count} pages)..."),
    });
    let pdf_bytes = typst_pdf::pdf(&doc, &PdfOptions::default()).map_err(|errors| {
        let joined = errors
            .iter()
            .map(|e| e.message.to_string())
            .collect::<Vec<_>>()
            .join("; ");
        PipelineError::MarkdownPdf(format!("Typst PDF export error: {joined}"))
    })?;

    cancel.check()?;
    on_progress(StageProgressEvent {
        stage: PipelineStage::Pdf,
        status: "running".to_string(),
        current: 4,
        total: 6,
        percent: 90.0,
        message: "Writing PDF file to disk...".to_string(),
    });
    if let Some(parent) = output_pdf_path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    cancel.check()?;
    std::fs::write(output_pdf_path, &pdf_bytes)?;

    Ok(MarkdownPdfResult {
        pdf_path: output_pdf_path.to_string_lossy().to_string(),
        page_count,
        front_matter_pages,
        body_start_page,
        toc_entry_count: full.toc_entry_count,
        engine_used: "typst-embedded".to_string(),
        html_preview,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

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
            ("en_academic_clean.pdf", en_md, PdfTheme::AcademicClean, false),
            ("en_minimal_dark.pdf", en_md, PdfTheme::MinimalDark, false),
            ("en_compact.pdf", en_md, PdfTheme::CompactStudySheet, false),
            ("ar_book.pdf", ar_md, PdfTheme::ArabicBook, true),
            ("ar_book_dark.pdf", ar_md, PdfTheme::ArabicBookDark, true),
        ];

        // Also verify multi-page list breaking preserves guide lines across pages
        let mut long_md = String::from("## Long Nested List\n\n");
        for i in 1..=22 {
            long_md.push_str(&format!("- Parent item {i}\n  - Child item {i}.1\n    - Grandchild item {i}.1.1\n"));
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
        assert!(long_res.page_count >= 2, "expected long list to break across pages");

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
            render_markdown_to_pdf_typst(&md, &opts_toc_only, &pdf_toc_only, String::new())
                .unwrap();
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
}
