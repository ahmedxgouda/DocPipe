import type { UpdateStatus } from "@/types/update-status";

export interface AppUpdateState {
  status: UpdateStatus;
  currentVersion: string;
  latestVersion: string | null;
  latestTag: string | null;
  releaseName: string | null;
  releaseNotes: string | null;
  publishedAt: string | null;
  releaseUrl: string | null;
  canAutoInstall: boolean;
  downloadPercent: number;
  downloadedBytes: number;
  totalBytes: number | null;
  error: string | null;
  checkedAt: number | null;
}
