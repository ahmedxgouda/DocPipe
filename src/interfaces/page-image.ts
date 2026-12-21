import type { ImageFormat } from "@/types/image-format";

export interface PageImage {
  id: string;
  pageNumber: number;
  name: string;
  path: string;
  thumbnailDataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  format: ImageFormat;
  dpi: number | null;
  rotation: number;
  cropped: boolean;
}
