import React from "react";
import { MissingImagesDialog } from "@/components/MissingImagesDialog";
import { ShortcutsDialog } from "@/components/ShortcutsDialog";
import { UpdateDialog } from "@/components/UpdateDialog";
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
    updateState,
    updateDialogOpen,
    setUpdateDialogOpen,
    checkForUpdates,
    installAppUpdate,
    relaunchApp,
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

      <UpdateDialog
        open={updateDialogOpen}
        uiLocale={uiLocale}
        updateState={updateState}
        onCheckForUpdates={() => void checkForUpdates(false)}
        onInstallUpdate={() => void installAppUpdate()}
        onRelaunchApp={() => void relaunchApp()}
        onOpenChange={setUpdateDialogOpen}
      />
    </>
  );
};
