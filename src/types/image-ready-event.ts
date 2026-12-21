import type { PageImage } from "./page-image";

export interface ImageReadyEvent {
  image: PageImage;
  index: number;
  total: number;
}
