import { useEffect, useState } from "react";
import { readImageDataUrl } from "@/lib/tauri-api";

/**
 * Resolves `markdownOpts.customCoverImage` (local file path in Tauri or data URL in browser)
 * into a safe `data:image/...` URI usable inside the live `<iframe srcDoc>` preview and sidebar thumbnail.
 */
export function useCustomCoverPreview(customCoverImage: string | null): string | null {
  const [resolved, setResolved] = useState<{
    source: string;
    url: string | null;
  } | null>(null);

  useEffect(() => {
    if (!customCoverImage || customCoverImage.startsWith("data:image/")) {
      return;
    }

    let cancelled = false;
    void readImageDataUrl(customCoverImage).then((url) => {
      if (!cancelled) {
        setResolved({ source: customCoverImage, url });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [customCoverImage]);

  if (!customCoverImage) return null;
  if (customCoverImage.startsWith("data:image/")) return customCoverImage;
  return resolved?.source === customCoverImage ? resolved.url : null;
}
