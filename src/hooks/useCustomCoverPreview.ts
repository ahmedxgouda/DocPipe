import { useEffect, useState } from "react";
import { readImageDataUrl } from "@/lib/tauri-api";

/**
 * Resolves `markdownOpts.customCoverImage` (local file path in Tauri or data URL in browser)
 * into a safe `data:image/...` URI usable inside the live `<iframe srcDoc>` preview and sidebar thumbnail.
 */
export function useCustomCoverPreview(customCoverImage: string | null): string | null {
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    customCoverImage?.startsWith("data:image/") ? customCoverImage : null
  );

  useEffect(() => {
    if (!customCoverImage) {
      setPreviewUrl(null);
      return;
    }
    if (customCoverImage.startsWith("data:image/")) {
      setPreviewUrl(customCoverImage);
      return;
    }

    let cancelled = false;
    void readImageDataUrl(customCoverImage).then((url) => {
      if (!cancelled) {
        setPreviewUrl(url);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [customCoverImage]);

  return previewUrl;
}
