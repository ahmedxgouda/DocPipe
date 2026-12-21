import type { ImageFormat } from "@/types/image-format";

export interface ImageOptions {
  dpi: number;
  format: ImageFormat;
  resizeEnabled: boolean;
  maxWidth: number;
  compressEnabled: boolean;
  quality: number;
}
