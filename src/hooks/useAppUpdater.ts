import { useCallback, useEffect, useRef, useState } from "react";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import type { AppUpdateState } from "@/interfaces/app-update-state";
import { checkLatestReleaseTag, getAppVersion } from "@/lib/tauri-api";
import { isTauriRuntime } from "@/lib/utils";

const GITHUB_RELEASES_BASE = "https://github.com/ahmedxgouda/DocPipe/releases";

const INITIAL_STATE: AppUpdateState = {
  status: "idle",
  currentVersion: "0.3.0",
  latestVersion: null,
  latestTag: null,
  releaseName: null,
  releaseNotes: null,
  publishedAt: null,
  releaseUrl: GITHUB_RELEASES_BASE,
  canAutoInstall: false,
  downloadPercent: 0,
  downloadedBytes: 0,
  totalBytes: null,
  error: null,
  checkedAt: null,
};

export function useAppUpdater() {
  const [updateState, setUpdateState] = useState<AppUpdateState>(INITIAL_STATE);
  const [updateDialogOpen, setUpdateDialogOpen] = useState(false);
  const pendingUpdateRef = useRef<Update | null>(null);
  const isBusyRef = useRef(false);

  const closePendingUpdate = useCallback(() => {
    const prev = pendingUpdateRef.current;
    pendingUpdateRef.current = null;
    if (prev) {
      void prev.close().catch(() => {});
    }
  }, []);

  useEffect(() => {
    let active = true;
    getAppVersion().then((version) => {
      if (!active) return;
      setUpdateState((prev) => ({ ...prev, currentVersion: version }));
    });
    return () => {
      active = false;
      closePendingUpdate();
    };
  }, [closePendingUpdate]);

  const checkForUpdates = useCallback(
    async (silent = false) => {
      if (isBusyRef.current) return;
      isBusyRef.current = true;
      closePendingUpdate();

      const currentVersion = await getAppVersion();

      if (!silent) {
        setUpdateState((prev) => ({
          ...prev,
          status: "checking",
          currentVersion,
          error: null,
          downloadPercent: 0,
          downloadedBytes: 0,
          totalBytes: null,
        }));
      }

      try {
        // 1. Primary path: Tauri v2 Updater plugin (signed latest.json manifest)
        let tauriUpdate: Update | null = null;
        let updaterPluginErr: unknown = null;
        if (isTauriRuntime()) {
          try {
            tauriUpdate = await check();
          } catch (err) {
            updaterPluginErr = err;
          }
        }

        // 2. Also query latest GitHub release/tag so we always know the latest tag & release metadata
        let tagInfo = null;
        let tagErr: unknown = null;
        try {
          tagInfo = await checkLatestReleaseTag();
        } catch (err) {
          tagErr = err;
        }

        const now = Date.now();

        if (tauriUpdate) {
          pendingUpdateRef.current = tauriUpdate;
          const version = tauriUpdate.version.replace(/^v/i, "");
          const tag = tagInfo?.latestTag ?? tauriUpdate.version;
          setUpdateState({
            status: "available",
            currentVersion: tauriUpdate.currentVersion || currentVersion,
            latestVersion: version,
            latestTag: tag,
            releaseName: tagInfo?.releaseName ?? `DocPipe ${tag}`,
            releaseNotes: tauriUpdate.body || tagInfo?.releaseNotes || null,
            publishedAt: tauriUpdate.date || tagInfo?.publishedAt || null,
            releaseUrl:
              tagInfo?.releaseUrl || `${GITHUB_RELEASES_BASE}/tag/${tag}`,
            canAutoInstall: true,
            downloadPercent: 0,
            downloadedBytes: 0,
            totalBytes: null,
            error: null,
            checkedAt: now,
          });
          return;
        }

        if (tagInfo) {
          setUpdateState({
            status: tagInfo.hasUpdate ? "available" : "up-to-date",
            currentVersion: tagInfo.currentVersion,
            latestVersion: tagInfo.latestVersion,
            latestTag: tagInfo.latestTag,
            releaseName: tagInfo.releaseName,
            releaseNotes: tagInfo.releaseNotes,
            publishedAt: tagInfo.publishedAt,
            releaseUrl: tagInfo.releaseUrl,
            canAutoInstall: false,
            downloadPercent: 0,
            downloadedBytes: 0,
            totalBytes: null,
            error: null,
            checkedAt: now,
          });
          return;
        }

        if (!updaterPluginErr && !tagErr) {
          setUpdateState((prev) => ({
            ...prev,
            status: "up-to-date",
            currentVersion,
            latestVersion: currentVersion,
            latestTag: currentVersion,
            canAutoInstall: false,
            error: null,
            checkedAt: now,
          }));
          return;
        }

        if (!silent) {
          const message = String(tagErr ?? updaterPluginErr ?? "Unknown error");
          setUpdateState((prev) => ({
            ...prev,
            status: "error",
            currentVersion,
            canAutoInstall: false,
            error: message,
            checkedAt: now,
          }));
        }
      } finally {
        isBusyRef.current = false;
      }
    },
    [closePendingUpdate]
  );

  // Quiet background update check shortly after startup
  useEffect(() => {
    const timer = setTimeout(() => {
      void checkForUpdates(true);
    }, 3500);
    return () => clearTimeout(timer);
  }, [checkForUpdates]);

  const installAppUpdate = useCallback(async () => {
    const update = pendingUpdateRef.current;
    if (!update || isBusyRef.current) return;
    isBusyRef.current = true;

    let downloaded = 0;
    let total: number | null = null;

    setUpdateState((prev) => ({
      ...prev,
      status: "downloading",
      downloadPercent: 0,
      downloadedBytes: 0,
      totalBytes: null,
      error: null,
    }));

    try {
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") {
          total = event.data.contentLength ?? null;
          setUpdateState((prev) => ({
            ...prev,
            status: "downloading",
            totalBytes: total,
            downloadedBytes: 0,
            downloadPercent: 0,
          }));
        } else if (event.event === "Progress") {
          downloaded += event.data.chunkLength;
          const pct =
            total && total > 0
              ? Math.min(99, Math.round((downloaded / total) * 100))
              : 50;
          setUpdateState((prev) => ({
            ...prev,
            status: "downloading",
            downloadedBytes: downloaded,
            totalBytes: total,
            downloadPercent: pct,
          }));
        } else if (event.event === "Finished") {
          setUpdateState((prev) => ({
            ...prev,
            status: "installing",
            downloadPercent: 100,
          }));
        }
      });

      pendingUpdateRef.current = null;
      setUpdateState((prev) => ({
        ...prev,
        status: "installed",
        downloadPercent: 100,
        error: null,
      }));
    } catch (err) {
      setUpdateState((prev) => ({
        ...prev,
        status: "error",
        error: String(err),
      }));
    } finally {
      isBusyRef.current = false;
    }
  }, []);

  const relaunchApp = useCallback(async () => {
    if (!isTauriRuntime()) return;
    await relaunch();
  }, []);

  return {
    updateState,
    updateDialogOpen,
    setUpdateDialogOpen,
    checkForUpdates,
    installAppUpdate,
    relaunchApp,
  };
}
