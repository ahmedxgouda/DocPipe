export interface MarkdownPdfResult {
  pdfPath: string;
  pageCount: number;
  frontMatterPages: number;
  bodyStartPage: number;
  tocEntryCount: number;
  engineUsed: string;
  htmlPreview: string;
}
