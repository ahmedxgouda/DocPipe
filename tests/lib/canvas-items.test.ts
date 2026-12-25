import type { PageImage } from "@/interfaces/page-image";
import { pageImageToCanvasItem } from "@/lib/canvas-items";

describe("pageImageToCanvasItem", () => {
  it("wraps a PageImage into a selected CanvasItem with empty captions", () => {
    const page: PageImage = {
      id: "page-1",
      pageNumber: 1,
      name: "page-001.png",
      path: "/tmp/docpipe/page-001.png",
      thumbnailDataUrl: "data:image/png;base64,AAA",
      width: 1200,
      height: 1600,
      sizeBytes: 42000,
      format: "png",
      dpi: 200,
      rotation: 0,
      cropped: false,
    };

    expect(pageImageToCanvasItem(page)).toEqual({
      ...page,
      selected: true,
      frontText: "",
      backText: "",
      extraText: "",
    });
  });
});
