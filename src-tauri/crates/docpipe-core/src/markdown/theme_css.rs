use crate::themes::resolve_theme;
use crate::types::{MarkdownOptions, PageSize};

fn escape_css_string(s: &str) -> String {
    s.replace('\\', "\\\\")
        .replace('"', "\\\"")
        .replace('\n', " ")
}

fn page_size_scale(page_size: PageSize) -> f32 {
    match page_size {
        PageSize::A5 => 1.0,
        PageSize::A4 => 1.24,
        PageSize::Letter => 1.26,
    }
}

/// Smart scale multiplier combining page-size baseline (A4/Letter are wider than A5) and user font_scale.
fn effective_scale(opts: &MarkdownOptions) -> f32 {
    let user_scale = if opts.font_scale.is_finite() && opts.font_scale > 0.0 {
        opts.font_scale.clamp(0.75, 2.0)
    } else {
        1.0
    };
    page_size_scale(opts.page_size) * user_scale
}

fn pt(base: f32, scale: f32) -> String {
    format!("{:.2}pt", base * scale)
}

/// Build the print/preview CSS stylesheet driven directly by [`crate::themes::ThemeSpec`].
pub fn build_theme_css(opts: &MarkdownOptions) -> String {
    let theme = resolve_theme(opts.theme);
    let pal = &theme.colors;
    let typo = &theme.typography;
    let is_rtl = theme.is_rtl(opts.rtl);
    let is_dark = theme.layout.is_dark;

    let page_size = opts.page_size.css_value();
    let (mx, my) = theme.resolve_margins(opts.margins);
    let margins = format!("{my} {mx} {my} {mx}");
    let title_css = escape_css_string(&opts.title);
    let dir_css = if is_rtl { "rtl" } else { "ltr" };
    let sc = effective_scale(opts);
    let cover_sc = page_size_scale(opts.page_size);

    let (cover_w, cover_h) = match opts.page_size {
        PageSize::A5 => ("148mm", "210mm"),
        PageSize::A4 => ("210mm", "297mm"),
        PageSize::Letter => ("215.9mm", "279.4mm"),
    };

    let (info_border, info_bg) = theme.callout_colors("info");
    let (tip_border, tip_bg) = theme.callout_colors("tip");
    let (warn_border, warn_bg) = theme.callout_colors("warning");
    let (danger_border, danger_bg) = theme.callout_colors("danger");
    let (default_oc_border, default_oc_bg) = theme.callout_colors("default");

    let h2_break_css = if theme.layout.page_break_on_h2 {
        "break-before: page;"
    } else {
        ""
    };
    let text_align = if typo.justify { "justify" } else { "start" };
    let line_height = if typo.justify { "1.9" } else { "1.65" };

    // Theme body rules come first; named `@page cover` and `@page toc` follow so cover `margin: 0` always wins.
    let theme_body = format!(
        r#"
@page {{
  size: {page_size};
  margin: {margins};
  background: {paper_bg};
  @top-center {{ content: "{title_css}"; font-family: {body_font}, serif; font-size: {hdr_pt}; color: {muted}; }}
  @bottom-center {{ content: counter(page); font-family: {body_font}, serif; font-size: {ftr_pt}; color: {muted}; }}
}}
html, body {{
  direction: {dir_css};
  font-family: {body_font}, system-ui, serif;
  text-align: {text_align};
  line-height: {line_height};
  font-size: {body_pt};
  color: {text_col};
  background: {paper_bg};
}}
h1, h2, h3, h4, h5, h6 {{
  font-family: {heading_font}, system-ui, serif;
  color: {heading_col};
  font-weight: bold;
  line-height: 1.5;
}}
.content h1 {{ font-size: {h1_pt}; margin: 0 0 4.5mm; padding-bottom: 2mm; border-bottom: 2px solid {accent}; break-after: avoid; }}
.content h2 {{ font-size: {h2_pt}; margin: 5mm 0 3.5mm; break-after: avoid; {h2_break_css} padding-bottom: 2mm; border-bottom: 1.5px solid {accent}; }}
.content h2:first-of-type {{ break-before: auto; }}
.content h3 {{ font-size: {h3_pt}; margin: 5.5mm 0 2mm; break-after: avoid; color: {subheading_col}; border-inline-start: 3px solid {accent}; padding-inline-start: 3mm; }}
.content h4 {{ font-size: {h4_pt}; color: {subheading_col}; margin: 4.5mm 0 1.5mm; break-after: avoid; }}
.content h5 {{ font-size: {h5_pt}; color: {subheading_col}; margin: 4mm 0 1.5mm; break-after: avoid; }}
.content h6 {{ font-size: {h6_pt}; color: {subheading_col}; margin: 3.5mm 0 1.2mm; break-after: avoid; }}
p {{ margin: 2.2mm 0; }}
strong {{ color: {strong_col}; }}
mark {{ background: {mark_bg}; color: {mark_fg}; padding: 0 0.8mm; border-radius: 2px; }}
.content ul, .content ol {{ margin: 3mm 0; padding-inline-start: 5mm; }}
.content li {{ margin: 2.2mm 0; font-size: {li_pt}; line-height: {line_height}; }}
.content li > ul {{ margin: 1.8mm 0; padding-inline-start: 3.5mm; border-inline-start: 0.8pt solid {list_guide}; }}
.content li > ol {{ margin: 1.8mm 0; padding-inline-start: 5mm; border-inline-start: 0.8pt solid {list_guide}; }}
.content ul > li::marker {{ content: "•  "; color: {bullet_1}; }}
.content ul ul > li::marker {{ content: "◦  "; color: {bullet_2}; }}
.content ul ul ul > li::marker {{ content: "▪  "; color: {bullet_3}; }}
blockquote {{ border-inline-start: 3px solid {quote_border}; background: {quote_bg}; color: {text_col}; border-radius: 3px; }}
hr {{ border: none; height: 1px; background: {accent}; margin: 6mm 31%; width: 38%; position: relative; }}
hr::after {{ content: ""; position: absolute; top: -3px; left: 50%; width: 7px; height: 7px; background: {accent}; transform: translateX(-50%) rotate(45deg); }}
.quran-callout {{ margin: 5mm 0; background: {quran_bg}; border: 1px solid {quran_border}; border-right: 4px solid {quran_border}; border-radius: 4px; padding: 4mm 6mm; text-align: center; }}
.quran-callout .qc-header {{ font-family: {heading_font}, serif; font-size: {qc_hdr_pt}; color: {quran_hdr}; font-weight: bold; margin-bottom: 2mm; }}
.quran-callout .qc-text {{ font-family: "Amiri Quran", "Amiri", serif; font-size: {qc_txt_pt}; color: {quran_text}; line-height: 2.15; direction: rtl; }}
.obsidian-callout {{ margin: 4.5mm 0; padding: 3mm 4.5mm; background: {default_oc_bg}; color: {text_col}; border-inline-start: 3px solid {default_oc_border}; border-radius: 4px; }}
.oc-header {{ font-family: {heading_font}, serif; font-size: {oc_hdr_pt}; font-weight: bold; color: {default_oc_border}; margin-bottom: 1.5mm; }}
.oc-body {{ line-height: 1.75; }}
.oc-info, .oc-note {{ background: {info_bg}; border-inline-start-color: {info_border}; }}
.oc-info .oc-header, .oc-note .oc-header {{ color: {info_border}; }}
.oc-tip, .oc-hint, .oc-important, .oc-success, .oc-check, .oc-done {{ background: {tip_bg}; border-inline-start-color: {tip_border}; }}
.oc-tip .oc-header, .oc-hint .oc-header, .oc-important .oc-header {{ color: {tip_border}; }}
.oc-warning, .oc-caution, .oc-attention {{ background: {warn_bg}; border-inline-start-color: {warn_border}; }}
.oc-warning .oc-header, .oc-caution .oc-header, .oc-attention .oc-header {{ color: {warn_border}; }}
.oc-danger, .oc-error, .oc-bug {{ background: {danger_bg}; border-inline-start-color: {danger_border}; }}
.oc-danger .oc-header, .oc-error .oc-header, .oc-bug .oc-header {{ color: {danger_border}; }}
table {{ width: 100%; border-collapse: collapse; margin: 4.5mm 0; font-size: {tbl_pt}; }}
th, td {{ border: 1px solid {table_border}; padding: 2mm 3mm; text-align: start; }}
th {{ background: {table_hdr_bg}; color: {heading_col}; font-family: {heading_font}, serif; }}
code {{ font-family: "JetBrains Mono", "DejaVu Sans Mono", monospace; font-size: {code_pt}; background: {code_bg}; color: {code_fg}; border: 0.5pt solid {code_border}; padding: 0.4mm 1.2mm; border-radius: 3px; direction: ltr; unicode-bidi: embed; }}
pre {{ background: {code_bg}; border: 1px solid {code_border}; border-radius: 5px; font-size: {code_pt}; color: {code_fg}; }}
"#,
        paper_bg = pal.paper_bg,
        body_font = typo.body_font,
        heading_font = typo.heading_font,
        text_col = pal.text_col,
        heading_col = pal.heading_col,
        subheading_col = pal.subheading_col,
        accent = pal.accent,
        muted = pal.muted,
        strong_col = pal.strong_col,
        mark_bg = pal.mark_bg,
        mark_fg = pal.mark_fg,
        list_guide = pal.list_guide,
        bullet_1 = pal.bullet_1,
        bullet_2 = pal.bullet_2,
        bullet_3 = pal.bullet_3,
        quote_bg = pal.quote_bg,
        quote_border = pal.quote_border,
        quran_bg = pal.quran_bg,
        quran_border = pal.quran_border,
        quran_hdr = pal.quran_hdr,
        quran_text = pal.quran_text,
        table_hdr_bg = pal.table_hdr_bg,
        table_border = pal.table_border,
        code_bg = pal.code_bg,
        code_border = pal.code_border,
        code_fg = pal.code_fg,
        hdr_pt = pt(8.5, sc),
        ftr_pt = pt(9.0, sc),
        body_pt = pt(typo.body_base_pt, sc),
        h1_pt = pt(19.0, sc),
        h2_pt = pt(15.0, sc),
        h3_pt = pt(12.8, sc),
        h4_pt = pt(11.4, sc),
        h5_pt = pt(10.6, sc),
        h6_pt = pt(10.0, sc),
        li_pt = pt(typo.body_base_pt + 0.3, sc),
        qc_hdr_pt = pt(9.5, sc),
        qc_txt_pt = pt(14.0, sc),
        oc_hdr_pt = pt(9.8, sc),
        tbl_pt = pt(9.5, sc),
        code_pt = pt(8.8, sc),
    );

    let toc_text_col = if is_dark {
        pal.text_col
    } else {
        pal.heading_col
    };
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
  background: {paper_bg};
  @top-left {{ content: none; }}
  @top-center {{ content: none; }}
  @top-right {{ content: none; }}
  @bottom-left {{ content: none; }}
  @bottom-center {{ content: counter(page, lower-roman); color: {muted}; font-size: {hdr_pt}; }}
  @bottom-right {{ content: none; }}
}}

.cover {{
  position: relative;
  display: block;
  width: {cover_w};
  height: {cover_h};
  margin: 0;
  padding: 0;
  background: {cover_bg};
  color: {cover_desc};
  overflow: hidden;
}}
.cover-ornament-bg {{
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}}
.cover-ornament-bg svg {{
  width: 100%;
  height: 100%;
  display: block;
}}
.custom-cover-img {{
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  border-radius: 0;
  display: block;
}}
.custom-cover-img.fit-cover {{ object-fit: cover; }}
.custom-cover-img.fit-contain {{ object-fit: contain; }}
.cover-overlay-card {{
  position: absolute;
  top: 50%;
  left: 11%;
  right: 11%;
  transform: translateY(-50%);
  text-align: center;
  direction: {dir_css};
  background: {cover_bg};
  opacity: 0.92;
  border: 1.5pt solid {cover_border};
  border-radius: 3mm;
  padding: 8mm 9mm;
}}
.cover-content {{
  position: absolute;
  top: 50%;
  left: 14%;
  right: 14%;
  transform: translateY(-50%);
  text-align: center;
  direction: {dir_css};
  z-index: 2;
}}
.cover-kicker {{
  display: block;
  font-family: "Amiri Quran", "Amiri", serif;
  font-size: {kicker_pt};
  color: {cover_border};
  text-align: center;
  line-height: 1.5;
  margin: 0 0 5mm;
}}
.cover-title {{
  display: block;
  font-family: {heading_font}, serif;
  font-size: {cover_title_pt};
  font-weight: bold;
  color: {cover_title};
  line-height: 1.52;
  margin: 4mm 2mm;
  text-align: center;
  overflow-wrap: break-word;
}}
.cover-divider-svg {{
  display: block;
  width: 76%;
  margin: 2mm auto;
}}
.cover-divider-svg svg {{
  width: 100%;
  height: auto;
  display: block;
}}
.cover-description {{
  display: block;
  font-family: {body_font}, serif;
  font-size: {cover_desc_pt};
  color: {cover_desc};
  line-height: 1.85;
  margin: 4mm 4mm 0;
  text-align: center;
  overflow-wrap: break-word;
}}

.toc-title {{
  font-family: {heading_font}, serif;
  font-size: {toc_title_pt};
  color: {heading_col};
  text-align: center;
  margin: 0 0 6mm;
  padding-bottom: 3mm;
  border-bottom: 2px solid {accent};
}}
ul.toc-list {{ list-style: none; margin: 0; padding: 0; }}
ul.toc-list li {{ margin: 1.6mm 0; line-height: 1.6; }}
.toc-link {{ display: block; text-decoration: none; color: {toc_text_col}; }}
.toc-link::after {{
  content: leader('.  ') target-counter(attr(href url), page);
  color: {muted}; font-weight: bold;
}}
.toc-text {{ color: {toc_text_col}; }}
.toc-l2 {{ font-size: {toc_l2_pt}; font-weight: bold; margin-top: 2.5mm; }}
.toc-l3 {{ font-size: {toc_l3_pt}; padding-inline-start: 6mm; }}
.toc-l4 {{ font-size: {toc_l4_pt}; padding-inline-start: 12mm; }}
.toc-l5 {{ font-size: {toc_l5_pt}; padding-inline-start: 18mm; }}
.toc-l6 {{ font-size: {toc_l6_pt}; padding-inline-start: 24mm; }}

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
  color: {accent};
  border-bottom: 1px dashed {accent};
  padding-bottom: 0.3mm;
}}
"#,
        cover_bg = pal.cover_bg,
        cover_border = pal.cover_border,
        cover_title = pal.cover_title,
        cover_desc = pal.cover_desc,
        paper_bg = pal.paper_bg,
        heading_col = pal.heading_col,
        accent = pal.accent,
        muted = pal.muted,
        body_font = typo.body_font,
        heading_font = typo.heading_font,
        hdr_pt = pt(8.5, sc),
        kicker_pt = pt(20.5, cover_sc),
        cover_title_pt = pt(29.0, cover_sc),
        cover_desc_pt = pt(12.5, cover_sc),
        toc_title_pt = pt(18.5, sc),
        toc_l2_pt = pt(11.5, sc),
        toc_l3_pt = pt(10.5, sc),
        toc_l4_pt = pt(10.0, sc),
        toc_l5_pt = pt(9.5, sc),
        toc_l6_pt = pt(9.0, sc),
    );

    format!("{theme_body}\n{named_pages_and_cover_css}")
}
