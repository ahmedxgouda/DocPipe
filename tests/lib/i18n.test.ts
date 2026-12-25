import { PIPELINE_STAGES, PRESET_DEFINITIONS } from "@/constants/pipeline";
import { TRANSLATIONS } from "@/lib/i18n";

function collectLeafKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...collectLeafKeys(v as Record<string, unknown>, path));
    } else {
      keys.push(path);
    }
  }
  return keys.sort();
}

function getAtPath(obj: Record<string, unknown>, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, seg) => {
    if (acc && typeof acc === "object") {
      return (acc as Record<string, unknown>)[seg];
    }
    return undefined;
  }, obj);
}

describe("i18n translations", () => {
  it("keeps English and Arabic translation keys strictly in sync", () => {
    const enKeys = collectLeafKeys(TRANSLATIONS.en as unknown as Record<string, unknown>);
    const arKeys = collectLeafKeys(TRANSLATIONS.ar as unknown as Record<string, unknown>);
    expect(arKeys).toEqual(enKeys);
  });

  it("has non-empty string values for every key in both locales", () => {
    for (const locale of ["en", "ar"] as const) {
      const dict = TRANSLATIONS[locale] as unknown as Record<string, unknown>;
      for (const key of collectLeafKeys(dict)) {
        const val = getAtPath(dict, key);
        expect(typeof val).toBe("string");
        expect((val as string).trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("covers all pipeline stages and presets in both locales", () => {
    for (const locale of ["en", "ar"] as const) {
      for (const stage of PIPELINE_STAGES) {
        expect(TRANSLATIONS[locale].stages[stage]).toBeTruthy();
      }
      for (const preset of Object.keys(PRESET_DEFINITIONS) as Array<
        keyof typeof PRESET_DEFINITIONS
      >) {
        expect(TRANSLATIONS[locale].presetLabels[preset]).toBeTruthy();
      }
    }
  });
});
