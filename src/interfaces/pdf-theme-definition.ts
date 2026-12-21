import type { PdfTheme } from "@/types/pdf-theme";

export interface PdfThemeDefinition {
  id: PdfTheme;
  name: string;
  subtitle: string;
  badge: string;
  isRtl: boolean;
  isDark: boolean;
  swatches: [string, string, string];
}
