import type { PdfTheme } from "./pdf-theme";

export interface PdfThemeDefinition {
  id: PdfTheme;
  name: string;
  subtitle: string;
  badge: string;
  isRtl: boolean;
  isDark: boolean;
  swatches: [string, string, string];
}
