use crate::themes::ThemeColors;
use crate::types::PageSize;
use base64::Engine;
use std::fmt::Write;
use std::path::Path;

/// Return `(width_mm, height_mm)` for the given [`PageSize`].
pub fn page_dimensions_mm(page_size: PageSize) -> (f32, f32) {
    match page_size {
        PageSize::A5 => (148.0, 210.0),
        PageSize::A4 => (210.0, 297.0),
        PageSize::Letter => (215.9, 279.4),
    }
}

/// Build an 8-pointed Islamic star (Rub el Hizb / Khatam) centered at `(cx, cy)` with outer radius `r`.
#[allow(clippy::too_many_arguments)]
fn push_rub_el_hizb(
    out: &mut String,
    cx: f32,
    cy: f32,
    r: f32,
    stroke: &str,
    sw: f32,
    fill: &str,
    fill_opacity: f32,
) {
    let half = r * std::f32::consts::FRAC_1_SQRT_2;
    let _ = write!(
        out,
        r#"<rect x="{:.2}" y="{:.2}" width="{:.2}" height="{:.2}" fill="{fill}" fill-opacity="{fill_opacity:.2}" stroke="{stroke}" stroke-width="{sw:.2}"/>"#,
        cx - half,
        cy - half,
        half * 2.0,
        half * 2.0
    );
    let _ = write!(
        out,
        r#"<polygon points="{:.2},{:.2} {:.2},{:.2} {:.2},{:.2} {:.2},{:.2}" fill="{fill}" fill-opacity="{fill_opacity:.2}" stroke="{stroke}" stroke-width="{sw:.2}"/>"#,
        cx,
        cy - r,
        cx + r,
        cy,
        cx,
        cy + r,
        cx - r,
        cy
    );
}

/// Build an 8-pointed sharp star outline polygon centered at `(cx, cy)` with outer radius `r_out` and inner radius `r_in`.
fn star8_points(cx: f32, cy: f32, r_out: f32, r_in: f32) -> String {
    let mut pts = String::with_capacity(160);
    for i in 0..16 {
        let angle = (i as f32) * std::f32::consts::FRAC_PI_8;
        let r = if i % 2 == 0 { r_out } else { r_in };
        let x = cx + r * angle.cos();
        let y = cy + r * angle.sin();
        if i > 0 {
            pts.push(' ');
        }
        let _ = write!(pts, "{x:.2},{y:.2}");
    }
    pts
}

/// Generate a crisp, full-page vector SVG Islamic illuminated book cover frame matching the page aspect ratio.
///
/// Includes:
/// - Subtle embossed Islamic 8-pointed star geometric lattice background
/// - Triple stepped gilded border with diamond bead band
/// - Invected scalloped inner frame corners
/// - Four symmetric illuminated arabesque corner medallions with Rub el Hizb stars
/// - Top & bottom pointed Islamic dome/taj arch finials
/// - Left & right midpoint ornamental side rosettes
pub fn build_islamic_cover_frame_svg(colors: &ThemeColors, page_size: PageSize) -> String {
    let (w, h) = page_dimensions_mm(page_size);
    let s = w / 148.0;
    let bg = colors.cover_bg;
    let gold = colors.cover_border;

    let m1 = 7.5 * s; // Outer heavy rule
    let m2 = 9.4 * s; // Outer companion hairline
    let m_band = 11.4 * s; // Centerline of geometric bead/diamond band
    let m3 = 13.4 * s; // Inner companion hairline
    let m4 = 15.2 * s; // Inner invected frame
    let notch = 10.5 * s; // Invected corner arc radius

    let mut svg = String::with_capacity(16_384);
    let _ = write!(
        svg,
        r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.2} {h:.2}" width="{w:.2}mm" height="{h:.2}mm">
  <rect x="0" y="0" width="{w:.2}" height="{h:.2}" fill="{bg}"/>
"##
    );

    // 1. Subtle Islamic geometric 8-pointed star tessellation inside the inner frame
    svg.push_str(&format!(
        r##"  <g opacity="0.075" fill="none" stroke="{gold}" stroke-width="{:.2}">"##,
        0.34 * s
    ));
    let cell = 16.5 * s;
    let pat_x0 = m4 + 6.0 * s;
    let pat_x1 = w - m4 - 6.0 * s;
    let pat_y0 = m4 + 6.0 * s;
    let pat_y1 = h - m4 - 6.0 * s;
    let cols = (((pat_x1 - pat_x0) / cell).floor() as i32).max(1);
    let rows = (((pat_y1 - pat_y0) / cell).floor() as i32).max(1);
    let off_x = (w - (cols as f32) * cell) * 0.5;
    let off_y = (h - (rows as f32) * cell) * 0.5;
    let star_r = 5.2 * s;
    for r_idx in 0..=rows {
        let cy = off_y + (r_idx as f32) * cell;
        for c_idx in 0..=cols {
            let cx = off_x + (c_idx as f32) * cell;
            // Skip tiny cells right inside the corner medallions
            let near_x = cx < m4 + 10.0 * s || cx > w - m4 - 10.0 * s;
            let near_y = cy < m4 + 10.0 * s || cy > h - m4 - 10.0 * s;
            if near_x && near_y {
                continue;
            }
            push_rub_el_hizb(&mut svg, cx, cy, star_r, gold, 0.34 * s, "none", 0.0);
            if c_idx < cols {
                let mx = cx + cell * 0.5;
                let d = 2.1 * s;
                let _ = write!(
                    svg,
                    r#"<polygon points="{:.2},{:.2} {:.2},{:.2} {:.2},{:.2} {:.2},{:.2}"/>"#,
                    mx,
                    cy - d,
                    mx + d,
                    cy,
                    mx,
                    cy + d,
                    mx - d,
                    cy
                );
            }
            if r_idx < rows {
                let my = cy + cell * 0.5;
                let d = 2.1 * s;
                let _ = write!(
                    svg,
                    r#"<polygon points="{:.2},{:.2} {:.2},{:.2} {:.2},{:.2} {:.2},{:.2}"/>"#,
                    cx,
                    my - d,
                    cx + d,
                    my,
                    cx,
                    my + d,
                    cx - d,
                    my
                );
            }
        }
    }
    svg.push_str("\n  </g>\n");

    // 2. Outer double gold border
    let _ = write!(
        svg,
        r##"  <rect x="{m1:.2}" y="{m1:.2}" width="{:.2}" height="{:.2}" rx="{:.2}" fill="none" stroke="{gold}" stroke-width="{:.2}"/>
  <rect x="{m2:.2}" y="{m2:.2}" width="{:.2}" height="{:.2}" rx="{:.2}" fill="none" stroke="{gold}" stroke-width="{:.2}" stroke-opacity="0.85"/>
  <rect x="{m3:.2}" y="{m3:.2}" width="{:.2}" height="{:.2}" rx="{:.2}" fill="none" stroke="{gold}" stroke-width="{:.2}" stroke-opacity="0.85"/>
"##,
        w - 2.0 * m1,
        h - 2.0 * m1,
        1.6 * s,
        1.15 * s,
        w - 2.0 * m2,
        h - 2.0 * m2,
        1.2 * s,
        0.42 * s,
        w - 2.0 * m3,
        h - 2.0 * m3,
        0.9 * s,
        0.42 * s,
    );

    // 3. Geometric gilded diamond chain inside the border channel (between m2 and m3)
    svg.push_str(&format!(
        r##"  <g fill="{gold}" fill-opacity="0.72" stroke="none">"##
    ));
    let step = 4.6 * s;
    let dr = 0.85 * s;
    // Top & Bottom chains
    let mut x = m3 + 2.5 * s;
    while x <= w - m3 - 2.5 * s {
        for &y in &[m_band, h - m_band] {
            let _ = write!(
                svg,
                r#"<polygon points="{:.2},{:.2} {:.2},{:.2} {:.2},{:.2} {:.2},{:.2}"/>"#,
                x,
                y - dr,
                x + dr * 1.35,
                y,
                x,
                y + dr,
                x - dr * 1.35,
                y
            );
        }
        x += step;
    }
    // Left & Right chains
    let mut y = m3 + 2.5 * s;
    while y <= h - m3 - 2.5 * s {
        for &bx in &[m_band, w - m_band] {
            let _ = write!(
                svg,
                r#"<polygon points="{:.2},{:.2} {:.2},{:.2} {:.2},{:.2} {:.2},{:.2}"/>"#,
                bx,
                y - dr * 1.35,
                bx + dr,
                y,
                bx,
                y + dr * 1.35,
                bx - dr,
                y
            );
        }
        y += step;
    }
    svg.push_str("\n  </g>\n");

    // 4. Inner invected-corner classical Islamic manuscript frame (m4)
    let x0 = m4;
    let x1 = w - m4;
    let y0 = m4;
    let y1 = h - m4;
    let _ = writeln!(
        svg,
        r##"  <path d="M {:.2},{:.2} L {:.2},{:.2} A {notch:.2},{notch:.2} 0 0,0 {:.2},{:.2} L {:.2},{:.2} A {notch:.2},{notch:.2} 0 0,0 {:.2},{:.2} L {:.2},{:.2} A {notch:.2},{notch:.2} 0 0,0 {:.2},{:.2} L {:.2},{:.2} A {notch:.2},{notch:.2} 0 0,0 {:.2},{:.2} Z" fill="none" stroke="{gold}" stroke-width="{:.2}"/>"##,
        x0 + notch,
        y0,
        x1 - notch,
        y0,
        x1,
        y0 + notch,
        x1,
        y1 - notch,
        x1 - notch,
        y1,
        x0 + notch,
        y1,
        x0,
        y1 - notch,
        x0,
        y0 + notch,
        x0 + notch,
        y0,
        0.75 * s
    );

    // Subtle secondary parallel invected hairline just inside m4
    let inset = 1.8 * s;
    let n2 = notch - 0.8 * s;
    let ix0 = x0 + inset;
    let ix1 = x1 - inset;
    let iy0 = y0 + inset;
    let iy1 = y1 - inset;
    let _ = writeln!(
        svg,
        r##"  <path d="M {:.2},{:.2} L {:.2},{:.2} A {n2:.2},{n2:.2} 0 0,0 {:.2},{:.2} L {:.2},{:.2} A {n2:.2},{n2:.2} 0 0,0 {:.2},{:.2} L {:.2},{:.2} A {n2:.2},{n2:.2} 0 0,0 {:.2},{:.2} L {:.2},{:.2} A {n2:.2},{n2:.2} 0 0,0 {:.2},{:.2} Z" fill="none" stroke="{gold}" stroke-width="{:.2}" stroke-opacity="0.55"/>"##,
        ix0 + n2,
        iy0,
        ix1 - n2,
        iy0,
        ix1,
        iy0 + n2,
        ix1,
        iy1 - n2,
        ix1 - n2,
        iy1,
        ix0 + n2,
        iy1,
        ix0,
        iy1 - n2,
        ix0,
        iy0 + n2,
        ix0 + n2,
        iy0,
        0.35 * s
    );

    // 5. Four illuminated Islamic corner arabesque medallions (mirrored symmetrically)
    let corner_transforms = [
        format!("translate({x0:.2},{y0:.2}) scale({s:.4},{s:.4})"),
        format!("translate({x1:.2},{y0:.2}) scale({:.4},{s:.4})", -s),
        format!("translate({x0:.2},{y1:.2}) scale({s:.4},{:.4})", -s),
        format!("translate({x1:.2},{y1:.2}) scale({:.4},{:.4})", -s, -s),
    ];
    let corner_star = star8_points(4.4, 4.4, 3.0, 1.45);
    for tf in &corner_transforms {
        let _ = write!(
            svg,
            r##"  <g transform="{tf}">
    <path d="M 0,0 L 10.5,0 A 10.5,10.5 0 0,1 0,10.5 Z" fill="{gold}" fill-opacity="0.14" stroke="{gold}" stroke-width="0.55"/>
    <path d="M 0,0 L 7.8,0 Q 7.4,7.4 0,7.8 Z" fill="none" stroke="{gold}" stroke-width="0.35" stroke-opacity="0.75"/>
    <polygon points="{corner_star}" fill="{gold}" fill-opacity="0.28" stroke="{gold}" stroke-width="0.45"/>
    <circle cx="4.4" cy="4.4" r="0.85" fill="{gold}"/>
    <path d="M 10.5,0 C 13.5,0 15.2,2.1 18.2,1.6 C 15.6,3.4 13.2,2.6 11.4,4.2" fill="none" stroke="{gold}" stroke-width="0.52"/>
    <path d="M 0,10.5 C 0,13.5 2.1,15.2 1.6,18.2 C 3.4,15.6 2.6,13.2 4.2,11.4" fill="none" stroke="{gold}" stroke-width="0.52"/>
    <circle cx="19.6" cy="1.7" r="0.7" fill="{gold}"/>
    <circle cx="1.7" cy="19.6" r="0.7" fill="{gold}"/>
    <polygon points="10.2,10.2 12.2,9.2 11.2,11.2 9.2,12.2" fill="{gold}" fill-opacity="0.85"/>
  </g>
"##
        );
    }

    // 6. Top & Bottom pointed Islamic Taj / Crown Arch Finials
    let cx = w * 0.5;
    let taj_star = star8_points(0.0, 8.2, 4.2, 2.0);
    let taj_transforms = [
        format!("translate({cx:.2},{y0:.2}) scale({s:.4},{s:.4})"),
        format!("translate({cx:.2},{y1:.2}) scale({s:.4},{:.4})", -s),
    ];
    for tf in &taj_transforms {
        let _ = write!(
            svg,
            r##"  <g transform="{tf}">
    <path d="M -26,0 C -17,0 -13,2.2 -9.5,6.8 C -6.5,10.8 -3.0,13.2 0,16.8 C 3.0,13.2 6.5,10.8 9.5,6.8 C 13,2.2 17,0 26,0 Z" fill="{bg}" stroke="none"/>
    <path d="M -26,0 C -17,0 -13,2.2 -9.5,6.8 C -6.5,10.8 -3.0,13.2 0,16.8 C 3.0,13.2 6.5,10.8 9.5,6.8 C 13,2.2 17,0 26,0 Z" fill="{gold}" fill-opacity="0.13" stroke="{gold}" stroke-width="0.72"/>
    <path d="M -20.5,1.2 C -13.5,1.4 -10.5,3.5 -7.5,7.2 C -5.0,10.2 -2.2,12.0 0,14.6 C 2.2,12.0 5.0,10.2 7.5,7.2 C 10.5,3.5 13.5,1.4 20.5,1.2" fill="none" stroke="{gold}" stroke-width="0.38" stroke-opacity="0.8"/>
    <polygon points="{taj_star}" fill="{gold}" fill-opacity="0.24" stroke="{gold}" stroke-width="0.5"/>
    <circle cx="0" cy="8.2" r="1.15" fill="{gold}"/>
    <circle cx="-13.5" cy="3.6" r="0.85" fill="{gold}"/>
    <circle cx="13.5" cy="3.6" r="0.85" fill="{gold}"/>
    <polygon points="0,17.8 1.3,19.4 0,21.0 -1.3,19.4" fill="{gold}"/>
    <circle cx="-29.5" cy="0" r="0.9" fill="{gold}"/>
    <circle cx="29.5" cy="0" r="0.9" fill="{gold}"/>
  </g>
"##
        );
    }

    // 7. Left & Right midpoint ornamental scalloped side medallions
    let cy = h * 0.5;
    let side_star = star8_points(4.2, 0.0, 2.3, 1.15);
    let side_transforms = [
        format!("translate({x0:.2},{cy:.2}) scale({s:.4},{s:.4})"),
        format!("translate({x1:.2},{cy:.2}) scale({:.4},{s:.4})", -s),
    ];
    for tf in &side_transforms {
        let _ = write!(
            svg,
            r##"  <g transform="{tf}">
    <path d="M 0,-13.5 C 0,-8.5 2.0,-6.2 4.8,-4.2 C 7.0,-2.6 8.2,-1.2 10.2,0 C 8.2,1.2 7.0,2.6 4.8,4.2 C 2.0,6.2 0,8.5 0,13.5 Z" fill="{bg}" stroke="none"/>
    <path d="M 0,-13.5 C 0,-8.5 2.0,-6.2 4.8,-4.2 C 7.0,-2.6 8.2,-1.2 10.2,0 C 8.2,1.2 7.0,2.6 4.8,4.2 C 2.0,6.2 0,8.5 0,13.5 Z" fill="{gold}" fill-opacity="0.14" stroke="{gold}" stroke-width="0.62"/>
    <polygon points="{side_star}" fill="{gold}" fill-opacity="0.25" stroke="{gold}" stroke-width="0.4"/>
    <circle cx="4.2" cy="0" r="0.7" fill="{gold}"/>
    <circle cx="12.0" cy="0" r="0.65" fill="{gold}"/>
  </g>
"##
        );
    }

    svg.push_str("</svg>\n");
    svg
}

/// Generate a crisp vector SVG Islamic arabesque ornamental divider with a central 8-pointed Rub el Hizb star.
pub fn build_islamic_divider_svg(gold_hex: &str) -> String {
    let star_pts = star8_points(120.0, 14.0, 9.2, 4.4);
    let inner_pts = star8_points(120.0, 14.0, 4.8, 2.5);
    format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 28" width="240" height="28">
  <g fill="none" stroke="{gold}" stroke-linecap="round" stroke-linejoin="round">
    <line x1="12" y1="14" x2="92" y2="14" stroke-width="1.05"/>
    <line x1="24" y1="11.2" x2="86" y2="11.2" stroke-width="0.45" stroke-opacity="0.65"/>
    <line x1="24" y1="16.8" x2="86" y2="16.8" stroke-width="0.45" stroke-opacity="0.65"/>
    <line x1="148" y1="14" x2="228" y2="14" stroke-width="1.05"/>
    <line x1="154" y1="11.2" x2="216" y2="11.2" stroke-width="0.45" stroke-opacity="0.65"/>
    <line x1="154" y1="16.8" x2="216" y2="16.8" stroke-width="0.45" stroke-opacity="0.65"/>
    <path d="M 92,14 C 97,6 104,5.5 109,10.5 C 105,13 102,11.5 100,14 C 102,16.5 105,15 109,17.5 C 104,22.5 97,22 92,14 Z" fill="{gold}" fill-opacity="0.16" stroke-width="0.9"/>
    <path d="M 148,14 C 143,6 136,5.5 131,10.5 C 135,13 138,11.5 140,14 C 138,16.5 135,15 131,17.5 C 136,22.5 143,22 148,14 Z" fill="{gold}" fill-opacity="0.16" stroke-width="0.9"/>
    <polygon points="{star_pts}" fill="{gold}" fill-opacity="0.22" stroke-width="1.0"/>
    <polygon points="{inner_pts}" fill="{gold}" fill-opacity="0.35" stroke-width="0.6"/>
  </g>
  <g fill="{gold}" stroke="none">
    <circle cx="120" cy="14" r="1.9"/>
    <polygon points="8,14 12,11.2 16,14 12,16.8"/>
    <polygon points="224,14 228,11.2 232,14 228,16.8"/>
    <circle cx="3" cy="14" r="1.4"/>
    <circle cx="237" cy="14" r="1.4"/>
    <polygon points="99,14 102,12 105,14 102,16"/>
    <polygon points="135,14 138,12 141,14 138,16"/>
  </g>
</svg>
"##,
        gold = gold_hex
    )
}

/// Load a user-chosen custom cover image (either a local file path or a `data:image/...;base64,...` URI)
/// into `(raw_bytes, safe_ext)` suitable for embedding in Typst (`png`, `jpg`, `gif`, or `svg`).
/// WebP images are transparently decoded and re-encoded to PNG so Typst always embeds them cleanly.
pub fn load_custom_cover_for_typst(source: &str) -> Option<(Vec<u8>, &'static str)> {
    let trimmed = source.trim();
    if trimmed.is_empty() {
        return None;
    }

    let (raw_bytes, ext_hint) = if let Some(rest) = trimmed.strip_prefix("data:") {
        let (meta, payload) = rest.split_once(',')?;
        let mime = meta.split(';').next()?.trim().to_lowercase();
        let bytes = if meta.contains(";base64") {
            base64::engine::general_purpose::STANDARD
                .decode(payload.trim())
                .ok()?
        } else {
            payload.as_bytes().to_vec()
        };
        let ext = match mime.as_str() {
            "image/jpeg" | "image/jpg" => "jpg",
            "image/gif" => "gif",
            "image/svg+xml" => "svg",
            "image/webp" => "webp",
            _ => "png",
        };
        (bytes, ext.to_string())
    } else {
        let path = Path::new(trimmed);
        if !path.is_file() {
            return None;
        }
        let bytes = std::fs::read(path).ok()?;
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("png")
            .to_lowercase();
        (bytes, ext)
    };

    if raw_bytes.is_empty() {
        return None;
    }

    match ext_hint.as_str() {
        "svg" => Some((raw_bytes, "svg")),
        "jpg" | "jpeg" => Some((raw_bytes, "jpg")),
        "gif" => Some((raw_bytes, "gif")),
        "webp" => {
            let img = image::load_from_memory(&raw_bytes).ok()?;
            let mut buf = std::io::Cursor::new(Vec::new());
            img.write_to(&mut buf, image::ImageFormat::Png).ok()?;
            Some((buf.into_inner(), "png"))
        }
        _ => Some((raw_bytes, "png")),
    }
}

/// Load a user-chosen custom cover image as a `data:<mime>;base64,...` URI for HTML preview embedding.
pub fn load_custom_cover_data_url(source: &str) -> Option<String> {
    let trimmed = source.trim();
    if trimmed.is_empty() {
        return None;
    }
    if trimmed.starts_with("data:image/") {
        return Some(trimmed.to_string());
    }
    let path = Path::new(trimmed);
    if !path.is_file() {
        return None;
    }
    let bytes = std::fs::read(path).ok()?;
    if bytes.is_empty() {
        return None;
    }
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("png")
        .to_lowercase();
    let mime = match ext.as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "svg" => "image/svg+xml",
        _ => "image/png",
    };
    let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
    Some(format!("data:{mime};base64,{b64}"))
}
