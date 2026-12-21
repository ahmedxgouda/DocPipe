export interface PdfMetadata {
  path: string;
  fileName: string;
  pageCount: number;
  fileSizeBytes: number;
  title: string | null;
  frontMatterPages?: number;
}
