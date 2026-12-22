import type { PageSize } from "@/types/page-size";

function pageDimensionsMm(pageSize: PageSize): [number, number] {
  switch (pageSize) {
    case "a4":
      return [210, 297];
    case "letter":
      return [215.9, 279.4];
    case "a5":
    default:
      return [148, 210];
  }
}

function star8Points(cx: number, cy: number, rOut: number, rIn: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 16; i++) {
    const angle = i * (Math.PI / 8);
    const r = i % 2 === 0 ? rOut : rIn;
    pts.push(`${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`);
  }
  return pts.join(" ");
}

function rubElHizbMarkup(
  cx: number,
  cy: number,
  r: number,
  stroke: string,
  sw: number
): string {
  const half = r * 0.7071;
  return (
    `<rect x="${(cx - half).toFixed(2)}" y="${(cy - half).toFixed(2)}" width="${(half * 2).toFixed(2)}" height="${(half * 2).toFixed(2)}" fill="none" stroke="${stroke}" stroke-width="${sw.toFixed(2)}"/>` +
    `<polygon points="${cx.toFixed(2)},${(cy - r).toFixed(2)} ${(cx + r).toFixed(2)},${cy.toFixed(2)} ${cx.toFixed(2)},${(cy + r).toFixed(2)} ${(cx - r).toFixed(2)},${cy.toFixed(2)}" fill="none" stroke="${stroke}" stroke-width="${sw.toFixed(2)}"/>`
  );
}

/**
 * Generate the full-page vector Islamic illuminated book cover frame SVG,
 * matching `docpipe-core/src/themes/islamic_cover.rs`.
 */
export function buildIslamicCoverFrameSvg(
  coverBg: string,
  coverBorder: string,
  pageSize: PageSize
): string {
  const [w, h] = pageDimensionsMm(pageSize);
  const s = w / 148;
  const bg = coverBg;
  const gold = coverBorder;

  const m1 = 7.5 * s;
  const m2 = 9.4 * s;
  const mBand = 11.4 * s;
  const m3 = 13.4 * s;
  const m4 = 15.2 * s;
  const notch = 10.5 * s;

  const chunks: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w.toFixed(2)} ${h.toFixed(2)}" preserveAspectRatio="none">`,
    `<rect x="0" y="0" width="${w.toFixed(2)}" height="${h.toFixed(2)}" fill="${bg}"/>`,
  ];

  // 1. Subtle Islamic geometric 8-pointed star tessellation
  chunks.push(
    `<g opacity="0.075" fill="none" stroke="${gold}" stroke-width="${(0.34 * s).toFixed(2)}">`
  );
  const cell = 16.5 * s;
  const patX0 = m4 + 6 * s;
  const patX1 = w - m4 - 6 * s;
  const patY0 = m4 + 6 * s;
  const patY1 = h - m4 - 6 * s;
  const cols = Math.max(1, Math.floor((patX1 - patX0) / cell));
  const rows = Math.max(1, Math.floor((patY1 - patY0) / cell));
  const offX = (w - cols * cell) * 0.5;
  const offY = (h - rows * cell) * 0.5;
  const starR = 5.2 * s;

  for (let rIdx = 0; rIdx <= rows; rIdx++) {
    const cy = offY + rIdx * cell;
    for (let cIdx = 0; cIdx <= cols; cIdx++) {
      const cx = offX + cIdx * cell;
      const nearX = cx < m4 + 10 * s || cx > w - m4 - 10 * s;
      const nearY = cy < m4 + 10 * s || cy > h - m4 - 10 * s;
      if (nearX && nearY) continue;
      chunks.push(rubElHizbMarkup(cx, cy, starR, gold, 0.34 * s));
      if (cIdx < cols) {
        const mx = cx + cell * 0.5;
        const d = 2.1 * s;
        chunks.push(
          `<polygon points="${mx.toFixed(2)},${(cy - d).toFixed(2)} ${(mx + d).toFixed(2)},${cy.toFixed(2)} ${mx.toFixed(2)},${(cy + d).toFixed(2)} ${(mx - d).toFixed(2)},${cy.toFixed(2)}"/>`
        );
      }
      if (rIdx < rows) {
        const my = cy + cell * 0.5;
        const d = 2.1 * s;
        chunks.push(
          `<polygon points="${cx.toFixed(2)},${(my - d).toFixed(2)} ${(cx + d).toFixed(2)},${my.toFixed(2)} ${cx.toFixed(2)},${(my + d).toFixed(2)} ${(cx - d).toFixed(2)},${my.toFixed(2)}"/>`
        );
      }
    }
  }
  chunks.push("</g>");

  // 2. Outer double gold border
  chunks.push(
    `<rect x="${m1.toFixed(2)}" y="${m1.toFixed(2)}" width="${(w - 2 * m1).toFixed(2)}" height="${(h - 2 * m1).toFixed(2)}" rx="${(1.6 * s).toFixed(2)}" fill="none" stroke="${gold}" stroke-width="${(1.15 * s).toFixed(2)}"/>`,
    `<rect x="${m2.toFixed(2)}" y="${m2.toFixed(2)}" width="${(w - 2 * m2).toFixed(2)}" height="${(h - 2 * m2).toFixed(2)}" rx="${(1.2 * s).toFixed(2)}" fill="none" stroke="${gold}" stroke-width="${(0.42 * s).toFixed(2)}" stroke-opacity="0.85"/>`,
    `<rect x="${m3.toFixed(2)}" y="${m3.toFixed(2)}" width="${(w - 2 * m3).toFixed(2)}" height="${(h - 2 * m3).toFixed(2)}" rx="${(0.9 * s).toFixed(2)}" fill="none" stroke="${gold}" stroke-width="${(0.42 * s).toFixed(2)}" stroke-opacity="0.85"/>`
  );

  // 3. Geometric diamond bead chain inside border channel
  chunks.push(`<g fill="${gold}" fill-opacity="0.72" stroke="none">`);
  const step = 4.6 * s;
  const dr = 0.85 * s;
  for (let x = m3 + 2.5 * s; x <= w - m3 - 2.5 * s; x += step) {
    for (const y of [mBand, h - mBand]) {
      chunks.push(
        `<polygon points="${x.toFixed(2)},${(y - dr).toFixed(2)} ${(x + dr * 1.35).toFixed(2)},${y.toFixed(2)} ${x.toFixed(2)},${(y + dr).toFixed(2)} ${(x - dr * 1.35).toFixed(2)},${y.toFixed(2)}"/>`
      );
    }
  }
  for (let y = m3 + 2.5 * s; y <= h - m3 - 2.5 * s; y += step) {
    for (const bx of [mBand, w - mBand]) {
      chunks.push(
        `<polygon points="${bx.toFixed(2)},${(y - dr * 1.35).toFixed(2)} ${(bx + dr).toFixed(2)},${y.toFixed(2)} ${bx.toFixed(2)},${(y + dr * 1.35).toFixed(2)} ${(bx - dr).toFixed(2)},${y.toFixed(2)}"/>`
      );
    }
  }
  chunks.push("</g>");

  // 4. Inner invected-corner frame
  const x0 = m4;
  const x1 = w - m4;
  const y0 = m4;
  const y1 = h - m4;
  chunks.push(
    `<path d="M ${(x0 + notch).toFixed(2)},${y0.toFixed(2)} L ${(x1 - notch).toFixed(2)},${y0.toFixed(2)} A ${notch.toFixed(2)},${notch.toFixed(2)} 0 0,0 ${x1.toFixed(2)},${(y0 + notch).toFixed(2)} L ${x1.toFixed(2)},${(y1 - notch).toFixed(2)} A ${notch.toFixed(2)},${notch.toFixed(2)} 0 0,0 ${(x1 - notch).toFixed(2)},${y1.toFixed(2)} L ${(x0 + notch).toFixed(2)},${y1.toFixed(2)} A ${notch.toFixed(2)},${notch.toFixed(2)} 0 0,0 ${x0.toFixed(2)},${(y1 - notch).toFixed(2)} L ${x0.toFixed(2)},${(y0 + notch).toFixed(2)} A ${notch.toFixed(2)},${notch.toFixed(2)} 0 0,0 ${(x0 + notch).toFixed(2)},${y0.toFixed(2)} Z" fill="none" stroke="${gold}" stroke-width="${(0.75 * s).toFixed(2)}"/>`
  );

  const inset = 1.8 * s;
  const n2 = notch - 0.8 * s;
  const ix0 = x0 + inset;
  const ix1 = x1 - inset;
  const iy0 = y0 + inset;
  const iy1 = y1 - inset;
  chunks.push(
    `<path d="M ${(ix0 + n2).toFixed(2)},${iy0.toFixed(2)} L ${(ix1 - n2).toFixed(2)},${iy0.toFixed(2)} A ${n2.toFixed(2)},${n2.toFixed(2)} 0 0,0 ${ix1.toFixed(2)},${(iy0 + n2).toFixed(2)} L ${ix1.toFixed(2)},${(iy1 - n2).toFixed(2)} A ${n2.toFixed(2)},${n2.toFixed(2)} 0 0,0 ${(ix1 - n2).toFixed(2)},${iy1.toFixed(2)} L ${(ix0 + n2).toFixed(2)},${iy1.toFixed(2)} A ${n2.toFixed(2)},${n2.toFixed(2)} 0 0,0 ${ix0.toFixed(2)},${(iy1 - n2).toFixed(2)} L ${ix0.toFixed(2)},${(iy0 + n2).toFixed(2)} A ${n2.toFixed(2)},${n2.toFixed(2)} 0 0,0 ${(ix0 + n2).toFixed(2)},${iy0.toFixed(2)} Z" fill="none" stroke="${gold}" stroke-width="${(0.35 * s).toFixed(2)}" stroke-opacity="0.55"/>`
  );

  // 5. Four illuminated corner arabesque medallions
  const cornerStar = star8Points(4.4, 4.4, 3.0, 1.45);
  const cornerTransforms = [
    `translate(${x0.toFixed(2)},${y0.toFixed(2)}) scale(${s.toFixed(4)},${s.toFixed(4)})`,
    `translate(${x1.toFixed(2)},${y0.toFixed(2)}) scale(${(-s).toFixed(4)},${s.toFixed(4)})`,
    `translate(${x0.toFixed(2)},${y1.toFixed(2)}) scale(${s.toFixed(4)},${(-s).toFixed(4)})`,
    `translate(${x1.toFixed(2)},${y1.toFixed(2)}) scale(${(-s).toFixed(4)},${(-s).toFixed(4)})`,
  ];
  for (const tf of cornerTransforms) {
    chunks.push(
      `<g transform="${tf}">` +
        `<path d="M 0,0 L 10.5,0 A 10.5,10.5 0 0,1 0,10.5 Z" fill="${gold}" fill-opacity="0.14" stroke="${gold}" stroke-width="0.55"/>` +
        `<path d="M 0,0 L 7.8,0 Q 7.4,7.4 0,7.8 Z" fill="none" stroke="${gold}" stroke-width="0.35" stroke-opacity="0.75"/>` +
        `<polygon points="${cornerStar}" fill="${gold}" fill-opacity="0.28" stroke="${gold}" stroke-width="0.45"/>` +
        `<circle cx="4.4" cy="4.4" r="0.85" fill="${gold}"/>` +
        `<path d="M 10.5,0 C 13.5,0 15.2,2.1 18.2,1.6 C 15.6,3.4 13.2,2.6 11.4,4.2" fill="none" stroke="${gold}" stroke-width="0.52"/>` +
        `<path d="M 0,10.5 C 0,13.5 2.1,15.2 1.6,18.2 C 3.4,15.6 2.6,13.2 4.2,11.4" fill="none" stroke="${gold}" stroke-width="0.52"/>` +
        `<circle cx="19.6" cy="1.7" r="0.7" fill="${gold}"/>` +
        `<circle cx="1.7" cy="19.6" r="0.7" fill="${gold}"/>` +
        `<polygon points="10.2,10.2 12.2,9.2 11.2,11.2 9.2,12.2" fill="${gold}" fill-opacity="0.85"/>` +
        `</g>`
    );
  }

  // 6. Top & Bottom pointed Islamic Taj / Crown Arch Finials
  const cx = w * 0.5;
  const tajStar = star8Points(0, 8.2, 4.2, 2.0);
  const tajTransforms = [
    `translate(${cx.toFixed(2)},${y0.toFixed(2)}) scale(${s.toFixed(4)},${s.toFixed(4)})`,
    `translate(${cx.toFixed(2)},${y1.toFixed(2)}) scale(${s.toFixed(4)},${(-s).toFixed(4)})`,
  ];
  for (const tf of tajTransforms) {
    chunks.push(
      `<g transform="${tf}">` +
        `<path d="M -26,0 C -17,0 -13,2.2 -9.5,6.8 C -6.5,10.8 -3.0,13.2 0,16.8 C 3.0,13.2 6.5,10.8 9.5,6.8 C 13,2.2 17,0 26,0 Z" fill="${bg}" stroke="none"/>` +
        `<path d="M -26,0 C -17,0 -13,2.2 -9.5,6.8 C -6.5,10.8 -3.0,13.2 0,16.8 C 3.0,13.2 6.5,10.8 9.5,6.8 C 13,2.2 17,0 26,0 Z" fill="${gold}" fill-opacity="0.13" stroke="${gold}" stroke-width="0.72"/>` +
        `<path d="M -20.5,1.2 C -13.5,1.4 -10.5,3.5 -7.5,7.2 C -5.0,10.2 -2.2,12.0 0,14.6 C 2.2,12.0 5.0,10.2 7.5,7.2 C 10.5,3.5 13.5,1.4 20.5,1.2" fill="none" stroke="${gold}" stroke-width="0.38" stroke-opacity="0.8"/>` +
        `<polygon points="${tajStar}" fill="${gold}" fill-opacity="0.24" stroke="${gold}" stroke-width="0.5"/>` +
        `<circle cx="0" cy="8.2" r="1.15" fill="${gold}"/>` +
        `<circle cx="-13.5" cy="3.6" r="0.85" fill="${gold}"/>` +
        `<circle cx="13.5" cy="3.6" r="0.85" fill="${gold}"/>` +
        `<polygon points="0,17.8 1.3,19.4 0,21.0 -1.3,19.4" fill="${gold}"/>` +
        `<circle cx="-29.5" cy="0" r="0.9" fill="${gold}"/>` +
        `<circle cx="29.5" cy="0" r="0.9" fill="${gold}"/>` +
        `</g>`
    );
  }

  // 7. Left & Right midpoint ornamental scalloped side medallions
  const cy = h * 0.5;
  const sideStar = star8Points(4.2, 0, 2.3, 1.15);
  const sideTransforms = [
    `translate(${x0.toFixed(2)},${cy.toFixed(2)}) scale(${s.toFixed(4)},${s.toFixed(4)})`,
    `translate(${x1.toFixed(2)},${cy.toFixed(2)}) scale(${(-s).toFixed(4)},${s.toFixed(4)})`,
  ];
  for (const tf of sideTransforms) {
    chunks.push(
      `<g transform="${tf}">` +
        `<path d="M 0,-13.5 C 0,-8.5 2.0,-6.2 4.8,-4.2 C 7.0,-2.6 8.2,-1.2 10.2,0 C 8.2,1.2 7.0,2.6 4.8,4.2 C 2.0,6.2 0,8.5 0,13.5 Z" fill="${bg}" stroke="none"/>` +
        `<path d="M 0,-13.5 C 0,-8.5 2.0,-6.2 4.8,-4.2 C 7.0,-2.6 8.2,-1.2 10.2,0 C 8.2,1.2 7.0,2.6 4.8,4.2 C 2.0,6.2 0,8.5 0,13.5 Z" fill="${gold}" fill-opacity="0.14" stroke="${gold}" stroke-width="0.62"/>` +
        `<polygon points="${sideStar}" fill="${gold}" fill-opacity="0.25" stroke="${gold}" stroke-width="0.4"/>` +
        `<circle cx="4.2" cy="0" r="0.7" fill="${gold}"/>` +
        `<circle cx="12.0" cy="0" r="0.65" fill="${gold}"/>` +
        `</g>`
    );
  }

  chunks.push("</svg>");
  return chunks.join("");
}

/**
 * Generate the Islamic arabesque ornamental divider SVG with central 8-pointed Rub el Hizb star.
 */
export function buildIslamicDividerSvg(goldHex: string): string {
  const starPts = star8Points(120, 14, 9.2, 4.4);
  const innerPts = star8Points(120, 14, 4.8, 2.5);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 28">` +
    `<g fill="none" stroke="${goldHex}" stroke-linecap="round" stroke-linejoin="round">` +
    `<line x1="12" y1="14" x2="92" y2="14" stroke-width="1.05"/>` +
    `<line x1="24" y1="11.2" x2="86" y2="11.2" stroke-width="0.45" stroke-opacity="0.65"/>` +
    `<line x1="24" y1="16.8" x2="86" y2="16.8" stroke-width="0.45" stroke-opacity="0.65"/>` +
    `<line x1="148" y1="14" x2="228" y2="14" stroke-width="1.05"/>` +
    `<line x1="154" y1="11.2" x2="216" y2="11.2" stroke-width="0.45" stroke-opacity="0.65"/>` +
    `<line x1="154" y1="16.8" x2="216" y2="16.8" stroke-width="0.45" stroke-opacity="0.65"/>` +
    `<path d="M 92,14 C 97,6 104,5.5 109,10.5 C 105,13 102,11.5 100,14 C 102,16.5 105,15 109,17.5 C 104,22.5 97,22 92,14 Z" fill="${goldHex}" fill-opacity="0.16" stroke-width="0.9"/>` +
    `<path d="M 148,14 C 143,6 136,5.5 131,10.5 C 135,13 138,11.5 140,14 C 138,16.5 135,15 131,17.5 C 136,22.5 143,22 148,14 Z" fill="${goldHex}" fill-opacity="0.16" stroke-width="0.9"/>` +
    `<polygon points="${starPts}" fill="${goldHex}" fill-opacity="0.22" stroke-width="1.0"/>` +
    `<polygon points="${innerPts}" fill="${goldHex}" fill-opacity="0.35" stroke-width="0.6"/>` +
    `</g>` +
    `<g fill="${goldHex}" stroke="none">` +
    `<circle cx="120" cy="14" r="1.9"/>` +
    `<polygon points="8,14 12,11.2 16,14 12,16.8"/>` +
    `<polygon points="224,14 228,11.2 232,14 228,16.8"/>` +
    `<circle cx="3" cy="14" r="1.4"/>` +
    `<circle cx="237" cy="14" r="1.4"/>` +
    `<polygon points="99,14 102,12 105,14 102,16"/>` +
    `<polygon points="135,14 138,12 141,14 138,16"/>` +
    `</g>` +
    `</svg>`
  );
}
