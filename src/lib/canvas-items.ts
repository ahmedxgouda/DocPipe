import type { CanvasItem } from "@/interfaces/canvas-item";
import type { PageImage } from "@/interfaces/page-image";
import type { ImageTransformOp } from "@/types/image-transform-op";

export function pageImageToCanvasItem(img: PageImage): CanvasItem {
  return {
    ...img,
    selected: true,
    frontText: "",
    backText: "",
    extraText: "",
  };
}

/** Client-side canvas fallback for rotate/crop in pure browser preview mode. */
export async function transformDataUrlLocally(
  dataUrl: string,
  op: ImageTransformOp
): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Canvas unavailable"));

      if (op === "rotate90-cw" || op === "rotate90-ccw") {
        canvas.width = img.height;
        canvas.height = img.width;
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate(((op === "rotate90-cw" ? 90 : -90) * Math.PI) / 180);
        ctx.drawImage(img, -img.width / 2, -img.height / 2);
      } else {
        // Trim 6% margin around edges in browser preview
        const mx = Math.round(img.width * 0.06);
        const my = Math.round(img.height * 0.06);
        const cw = Math.max(32, img.width - mx * 2);
        const ch = Math.max(32, img.height - my * 2);
        canvas.width = cw;
        canvas.height = ch;
        ctx.drawImage(img, mx, my, cw, ch, 0, 0, cw, ch);
      }

      resolve({
        dataUrl: canvas.toDataURL("image/png"),
        width: canvas.width,
        height: canvas.height,
      });
    };
    img.onerror = reject;
    img.src = dataUrl;
  });
}
