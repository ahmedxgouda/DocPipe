use super::markdown_converter::markdown_to_typst_body;
use super::markup::{effective_scale, escape_typst, escape_typst_string, page_size_scale, pt};
use crate::markdown::VaultImageResolver;
use crate::themes::islamic_cover::{
    build_islamic_cover_frame_svg, build_islamic_divider_svg, load_custom_cover_for_typst,
};
use crate::themes::{resolve_theme, ThemeSpec};
use crate::types::{CoverImageFit, MarkdownOptions, PageSize};
use std::collections::HashMap;
use std::path::Path;

pub(super) struct TypstBuildOutput {
    pub(super) source: String,
    pub(super) vfiles: HashMap<String, Vec<u8>>,
    pub(super) toc_entry_count: usize,
}

fn paper_name(page_size: PageSize) -> &'static str {
    match page_size {
        PageSize::A5 => "a5",
        PageSize::A4 => "a4",
        PageSize::Letter => "us-letter",
    }
}

fn render_preamble(
    opts: &MarkdownOptions,
    theme: &ThemeSpec,
    is_rtl: bool,
    paper: &str,
    mx: &str,
    my: &str,
    sc: f32,
) -> String {
    let pal = &theme.colors;
    let typo = &theme.typography;
    let dir_val = if is_rtl { "rtl" } else { "ltr" };
    let lang_val = if is_rtl { "ar" } else { "en" };
    let side_border_key = if is_rtl { "right" } else { "left" };

    format!(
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
  set text(font: ({heading_font}), size: {h6_pt}, weight: "bold", fill: rgb("{subheading_col}"), spacing: {heading_word_spacing})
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
        body_font = typo.body_font,
        heading_font = typo.heading_font,
        body_pt = pt(typo.body_base_pt, sc),
        text_col = pal.text_col,
        lang_val = lang_val,
        dir_val = dir_val,
        justify = if typo.justify { "true" } else { "false" },
        leading = typo.leading,
        par_spacing = typo.par_spacing,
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
        list_spacing = typo.list_spacing,
        list_sub_above = typo.list_sub_above,
        list_sub_below = typo.list_sub_below,
        strong_col = pal.strong_col,
        heading_word_spacing = typo.heading_word_spacing,
    )
}

fn render_cover_page(
    opts: &MarkdownOptions,
    theme: &ThemeSpec,
    is_rtl: bool,
    paper: &str,
    sc: f32,
    vfiles: &mut HashMap<String, Vec<u8>>,
) -> String {
    let pal = &theme.colors;
    let typo = &theme.typography;

    let kicker_block = if is_rtl {
        format!(
            r#"#text(font: ("Amiri Quran", "Amiri"), size: {kicker_pt}, fill: rgb("{border}"))[﷽]
            #v(5mm)"#,
            kicker_pt = pt(20.5, sc),
            border = pal.cover_border,
        )
    } else {
        String::new()
    };

    let desc_trimmed = opts.description.trim();
    let desc_block = if desc_trimmed.is_empty() {
        String::new()
    } else {
        format!(
            r#"#v(5.5mm)
            #text(font: ({body_font}), size: {cover_desc_pt}, fill: rgb("{cover_desc}"))[{desc_text}]"#,
            body_font = typo.body_font,
            cover_desc_pt = pt(12.5, sc),
            cover_desc = pal.cover_desc,
            desc_text = escape_typst(desc_trimmed),
        )
    };

    // Option A: User-selected custom cover image
    if let Some(ref src) = opts.custom_cover_image {
        if let Some((img_bytes, ext)) = load_custom_cover_for_typst(src) {
            let vname = format!("docpipe_custom_cover.{ext}");
            vfiles.insert(vname.clone(), img_bytes);
            let fit_mode = match opts.custom_cover_fit {
                CoverImageFit::Cover => "cover",
                CoverImageFit::Contain => "contain",
            };

            let overlay_block = if opts.custom_cover_overlay_text {
                let divider_svg = build_islamic_divider_svg(pal.cover_border);
                vfiles.insert(
                    "docpipe_cover_divider.svg".to_string(),
                    divider_svg.into_bytes(),
                );
                format!(
                    r#"
  #place(center + horizon)[
    #box(
      width: 78%,
      fill: rgb("{cover_bg}").transparentize(18%),
      stroke: (
        thickness: 1.4pt,
        paint: rgb("{cover_border}"),
      ),
      radius: 3mm,
      inset: (x: 9mm, y: 8mm),
    )[
      #set par(justify: false, leading: 0.78em)
      #align(center)[
        {kicker_block}
        #text(font: ({heading_font}), size: {cover_title_pt}, weight: "bold", fill: rgb("{cover_title}"))[{title_text}]
        #v(4.5mm)
        #image("docpipe_cover_divider.svg", width: 72%)
        {desc_block}
      ]
    ]
  ]"#,
                    cover_bg = pal.cover_bg,
                    cover_border = pal.cover_border,
                    kicker_block = kicker_block,
                    heading_font = typo.heading_font,
                    cover_title_pt = pt(25.0, sc),
                    cover_title = pal.cover_title,
                    title_text = escape_typst(&opts.title),
                    desc_block = desc_block,
                )
            } else {
                String::new()
            };

            return format!(
                r#"
#page(paper: "{paper}", margin: 0pt, fill: rgb("{cover_bg}"), header: none, footer: none)[
  #place(top + left)[#image("{vname}", width: 100%, height: 100%, fit: "{fit_mode}")]
  {overlay_block}
]
"#,
                paper = paper,
                cover_bg = pal.cover_bg,
                vname = vname,
                fit_mode = fit_mode,
                overlay_block = overlay_block,
            );
        }
    }

    // Option B: Built-in illuminated Islamic ornamental cover
    let frame_svg = build_islamic_cover_frame_svg(pal, opts.page_size);
    let divider_svg = build_islamic_divider_svg(pal.cover_border);
    vfiles.insert(
        "docpipe_cover_frame.svg".to_string(),
        frame_svg.into_bytes(),
    );
    vfiles.insert(
        "docpipe_cover_divider.svg".to_string(),
        divider_svg.into_bytes(),
    );

    format!(
        r#"
#page(paper: "{paper}", margin: 0pt, fill: rgb("{cover_bg}"), header: none, footer: none)[
  #set par(justify: false, leading: 0.80em)
  #place(top + left)[#image("docpipe_cover_frame.svg", width: 100%, height: 100%)]
  #place(center + horizon)[
    #box(width: 72%)[
      #align(center)[
        {kicker_block}
        #image("docpipe_cover_divider.svg", width: 72%)
        #v(5.5mm)
        #text(font: ({heading_font}), size: {cover_title_pt}, weight: "bold", fill: rgb("{cover_title}"), spacing: {cover_word_spacing})[{title_text}]
        #v(5.5mm)
        #image("docpipe_cover_divider.svg", width: 78%)
        {desc_block}
      ]
    ]
  ]
]
"#,
        paper = paper,
        cover_bg = pal.cover_bg,
        kicker_block = kicker_block,
        heading_font = typo.heading_font,
        cover_title_pt = pt(29.0, sc),
        cover_title = pal.cover_title,
        cover_word_spacing = typo.heading_word_spacing,
        title_text = escape_typst(&opts.title),
        desc_block = desc_block,
    )
}

fn render_toc_page(
    theme: &ThemeSpec,
    is_rtl: bool,
    paper: &str,
    mx: &str,
    my: &str,
    sc: f32,
) -> String {
    let pal = &theme.colors;
    let typo = &theme.typography;
    let toc_title = if is_rtl {
        "فهرس المحتويات"
    } else {
        "Table of Contents"
    };

    format!(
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
        heading_font = typo.heading_font,
        toc_title_pt = pt(18.0, sc),
        heading_col = pal.heading_col,
        toc_title = toc_title,
        accent = pal.accent,
    )
}

/// Convert raw Markdown + Obsidian syntax into a complete, self-contained Typst document.
pub(super) fn build_typst_document(
    markdown: &str,
    opts: &MarkdownOptions,
    include_body: bool,
) -> TypstBuildOutput {
    let theme = resolve_theme(opts.theme);
    let is_rtl = theme.is_rtl(opts.rtl);
    let sc = effective_scale(opts);
    let cover_sc = page_size_scale(opts.page_size);
    let paper = paper_name(opts.page_size);
    let (mx, my) = theme.resolve_margins(opts.margins);

    let mut typ = render_preamble(opts, theme, is_rtl, paper, mx, my, sc);
    let mut vfiles: HashMap<String, Vec<u8>> = HashMap::new();

    if opts.include_cover {
        typ.push_str(&render_cover_page(
            opts,
            theme,
            is_rtl,
            paper,
            cover_sc,
            &mut vfiles,
        ));
    }

    let source_path = opts.source_file_path.as_deref().map(Path::new);
    let custom_images_dir = opts.images_dir.as_deref().map(Path::new);
    let mut resolver = VaultImageResolver::new(source_path, custom_images_dir, is_rtl);

    let (body_typst, toc_entry_count) =
        markdown_to_typst_body(markdown, opts, theme, &mut resolver, &mut vfiles, is_rtl);

    if opts.include_toc && toc_entry_count > 0 {
        typ.push_str(&render_toc_page(theme, is_rtl, paper, mx, my, sc));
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
