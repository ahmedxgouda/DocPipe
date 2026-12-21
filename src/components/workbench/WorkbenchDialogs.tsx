import React from "react";
import { MissingImagesDialog } from "@/components/MissingImagesDialog";
import { ShortcutsDialog } from "@/components/ShortcutsDialog";
import { usePipeline } from "@/context/PipelineContext";

export const WorkbenchDialogs: React.FC = () => {
  const {
    uiLocale,
    shortcutsOpen,
    setShortcutsOpen,
    missingImages,
    missingDialogOpen,
    setMissingDialogOpen,
    browseImagesDir,
    continueExportWithoutMissingImages,
  } = usePipeline();

  return (
    <>
      <ShortcutsDialog
        open={shortcutsOpen}
        uiLocale={uiLocale}
        onOpenChange={setShortcutsOpen}
      />

      <MissingImagesDialog
        open={missingDialogOpen}
        uiLocale={uiLocale}
        missingImages={missingImages}
        onSelectFolder={browseImagesDir}
        onContinueAnyway={continueExportWithoutMissingImages}
        onOpenChange={setMissingDialogOpen}
      />
    </>
  );
};
