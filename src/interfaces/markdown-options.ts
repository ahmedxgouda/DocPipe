import type { PageMargins } from "@/types/page-margins";
import type { PageSize } from "@/types/page-size";
import type { PdfTheme } from "@/types/pdf-theme";

export interface MarkdownOptions {
  title: string;
  description: string;
  theme: PdfTheme;
  pageSize: PageSize;
  margins: PageMargins;
  fontScale: number;
  rtl: boolean;
  includeCover: boolean;
  includeToc: boolean;
  dropFirstH1: boolean;
  sourceFilePath: string | null;
  imagesDir: string | null;
}
