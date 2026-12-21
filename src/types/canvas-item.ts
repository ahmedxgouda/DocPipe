import type { PageImage } from "./page-image";

export interface CanvasItem extends PageImage {
  selected: boolean;
  frontText: string;
  backText: string;
  extraText: string;
  transforming?: boolean;
  /** Bumped after in-place disk transforms (rotate/crop) to bust asset protocol cache. */
  revision?: number;
}
