import { buildIslamicCoverFrameSvg, buildIslamicDividerSvg } from "@/lib/islamic-cover-svg";

describe("islamic-cover-svg", () => {
  it("generates full-page SVG frames with exact paper viewBoxes", () => {
    const a5 = buildIslamicCoverFrameSvg("#FFFFFF", "#D4AF37", "a5");
    expect(a5).toContain('viewBox="0 0 148.00 210.00"');
    expect(a5).toContain('fill="#FFFFFF"');
    expect(a5).toContain('stroke="#D4AF37"');
    expect(a5.endsWith("</svg>")).toBe(true);

    const a4 = buildIslamicCoverFrameSvg("#0F1115", "#C89B3C", "a4");
    expect(a4).toContain('viewBox="0 0 210.00 297.00"');

    const letter = buildIslamicCoverFrameSvg("#FBF7EE", "#B8860B", "letter");
    expect(letter).toContain('viewBox="0 0 215.90 279.40"');
  });

  it("generates an ornamental divider SVG using the given gold color", () => {
    const svg = buildIslamicDividerSvg("#D4AF37");
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg.endsWith("</svg>")).toBe(true);
    expect(svg).toContain("#D4AF37");
  });
});
