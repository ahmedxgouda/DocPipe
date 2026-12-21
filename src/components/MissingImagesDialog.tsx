import React from "react";
import { AlertTriangle, FolderOpen, Image as ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TRANSLATIONS } from "@/lib/i18n";
import type { UiLocale } from "@/types/ui-locale";

interface MissingImagesDialogProps {
  open: boolean;
  uiLocale: UiLocale;
  missingImages: string[];
  onSelectFolder: () => void;
  onContinueAnyway: () => void;
  onOpenChange: (open: boolean) => void;
}

export const MissingImagesDialog: React.FC<MissingImagesDialogProps> = ({
  open,
  uiLocale,
  missingImages,
  onSelectFolder,
  onContinueAnyway,
  onOpenChange,
}) => {
  const t = TRANSLATIONS[uiLocale];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-foreground">
            <AlertTriangle className="h-4 w-4 text-[#F59E0B]" />
            {t.missingImagesTitle}
          </DialogTitle>
          <DialogDescription>{t.missingImagesDesc}</DialogDescription>
        </DialogHeader>

        <div className="max-h-44 overflow-y-auto rounded-xl border border-border bg-background/70 p-2 space-y-1">
          {missingImages.map((img) => (
            <div
              key={img}
              className="flex items-center gap-2 rounded-lg bg-panel/70 px-2.5 py-1.5 font-mono text-[11px] text-foreground"
            >
              <ImageIcon className="h-3.5 w-3.5 text-[#F59E0B] shrink-0" />
              <span className="truncate">{img}</span>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button variant="outline" size="sm" onClick={onContinueAnyway}>
            {t.continueAnyway}
          </Button>
          <Button size="sm" onClick={onSelectFolder} className="gap-1.5">
            <FolderOpen className="h-3.5 w-3.5" />
            {t.selectImagesFolder}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
