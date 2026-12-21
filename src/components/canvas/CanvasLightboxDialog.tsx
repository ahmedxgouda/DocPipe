import React from "react";
import { Crop, RotateCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { CanvasLightboxDialogProps } from "@/interfaces/props/canvas-lightbox-dialog-props";
import { TRANSLATIONS } from "@/lib/i18n";
import { getAssetImageUrl } from "@/lib/tauri-api";
import { formatBytes } from "@/lib/utils";

export const CanvasLightboxDialog: React.FC<CanvasLightboxDialogProps> = ({
  item,
  uiLocale,
  onClose,
  onTransformItem,
  onToggleSelect,
}) => {
  const t = TRANSLATIONS[uiLocale];

  return (
    <Dialog
      open={item !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-4xl">
        {item && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 font-mono text-sm">
                <span>{item.name}</span>
                <Badge variant="default" className="font-mono">
                  P.{String(item.pageNumber).padStart(2, "0")}
                </Badge>
              </DialogTitle>
              <DialogDescription className="font-mono">
                {item.width}×{item.height}px · {item.format.toUpperCase()} ·{" "}
                {formatBytes(item.sizeBytes)}
              </DialogDescription>
            </DialogHeader>

            <div className="flex max-h-[72vh] items-center justify-center overflow-auto rounded-xl border border-border bg-background p-3">
              <img
                src={getAssetImageUrl(
                  item.path,
                  item.thumbnailDataUrl,
                  item.revision ?? item.sizeBytes
                )}
                alt={item.name}
                decoding="async"
                onError={(e) => {
                  if (e.currentTarget.src !== item.thumbnailDataUrl) {
                    e.currentTarget.src = item.thumbnailDataUrl;
                  }
                }}
                className="max-h-[68vh] w-auto rounded-lg object-contain"
              />
            </div>

            <div className="flex items-center justify-between">
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onTransformItem(item.id, "rotate90-cw")}
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  {t.rotate90}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onTransformItem(item.id, "auto-crop-margins")}
                >
                  <Crop className="h-3.5 w-3.5" />
                  {t.autoCrop}
                </Button>
              </div>
              <Button
                size="sm"
                variant={item.selected ? "outline" : "default"}
                onClick={() => onToggleSelect(item.id)}
              >
                {item.selected ? t.excludeCard : t.includeCard}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};
