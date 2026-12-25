import { DEFAULT_PANEL_SIZES, PANEL_SIZE_BOUNDS } from "@/constants/layout";
import {
  DEFAULT_PREFERENCES,
  PDF_THEMES,
  PIPELINE_STAGES,
  PRESET_DEFINITIONS,
} from "@/constants/pipeline";

describe("pipeline constants", () => {
  it("defines the 4 ordered pipeline stages", () => {
    expect(PIPELINE_STAGES).toEqual(["markdown", "pdf", "images", "anki"]);
  });

  it("defines presets whose stages are valid subsets of PIPELINE_STAGES", () => {
    const validStages = new Set(PIPELINE_STAGES);
    for (const [id, preset] of Object.entries(PRESET_DEFINITIONS)) {
      expect(preset.id).toBe(id);
      expect(preset.stages.length).toBeGreaterThanOrEqual(2);
      for (const stage of preset.stages) {
        expect(validStages.has(stage)).toBe(true);
      }
    }
  });

  it("exposes all 15 built-in themes (7 RTL + 8 LTR) with unique IDs and valid hex swatches", () => {
    expect(PDF_THEMES).toHaveLength(15);
    const ids = new Set(PDF_THEMES.map((t) => t.id));
    expect(ids.size).toBe(PDF_THEMES.length);

    const rtlThemes = PDF_THEMES.filter((t) => t.isRtl);
    const ltrThemes = PDF_THEMES.filter((t) => !t.isRtl);
    expect(rtlThemes).toHaveLength(7);
    expect(ltrThemes).toHaveLength(8);

    for (const theme of PDF_THEMES) {
      expect(theme.swatches).toHaveLength(3);
      for (const hex of theme.swatches) {
        expect(hex).toMatch(/^#[0-9A-Fa-f]{6}$/);
      }
    }
  });

  it("keeps DEFAULT_PREFERENCES consistent with defined presets and themes", () => {
    expect(PRESET_DEFINITIONS[DEFAULT_PREFERENCES.lastPreset]).toBeDefined();
    expect(PDF_THEMES.some((t) => t.id === DEFAULT_PREFERENCES.markdown.theme)).toBe(true);
  });

  it("keeps DEFAULT_PANEL_SIZES within PANEL_SIZE_BOUNDS", () => {
    expect(DEFAULT_PANEL_SIZES.leftSidebarWidth).toBeGreaterThanOrEqual(
      PANEL_SIZE_BOUNDS.leftSidebar.min
    );
    expect(DEFAULT_PANEL_SIZES.leftSidebarWidth).toBeLessThanOrEqual(
      PANEL_SIZE_BOUNDS.leftSidebar.max
    );
    expect(DEFAULT_PANEL_SIZES.rightRailWidth).toBeGreaterThanOrEqual(
      PANEL_SIZE_BOUNDS.rightRail.min
    );
    expect(DEFAULT_PANEL_SIZES.rightRailWidth).toBeLessThanOrEqual(PANEL_SIZE_BOUNDS.rightRail.max);
    expect(DEFAULT_PANEL_SIZES.markdownSplitRatio).toBeGreaterThanOrEqual(
      PANEL_SIZE_BOUNDS.markdownSplit.min
    );
    expect(DEFAULT_PANEL_SIZES.markdownSplitRatio).toBeLessThanOrEqual(
      PANEL_SIZE_BOUNDS.markdownSplit.max
    );
  });
});
