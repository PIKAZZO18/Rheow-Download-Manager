/** Matches Rust `updater::UpdatePhase` (`#[serde(rename_all = "camelCase")]`). */
export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'needsPause'
  | 'installing'
  | 'upToDate'
  | 'error';

/** Matches Rust `updater::UpdateInfo` (`#[serde(rename_all = "camelCase")]`). */
export interface UpdateInfo {
  version: string;
  notes: string;
  publishedAt?: string | null;
}

/** Matches Rust `updater::UpdateProgress` (`#[serde(rename_all = "camelCase")]`). */
export interface UpdateProgress {
  downloaded: number;
  total?: number | null;
  percent: number;
}

/** Matches Rust `settings::UpdaterSettings` (`#[serde(rename_all = "camelCase")]`). */
export interface UpdaterSettings {
  autoCheck: boolean;
  lastCheckAt?: string | null;
  dismissedVersion?: string | null;
  pendingNotesVersion?: string | null;
  pendingNotes?: string | null;
}

/** Matches Rust `updater::UpdateState` (`#[serde(rename_all = "camelCase")]`). */
export interface UpdateState {
  phase: UpdatePhase;
  currentVersion: string;
  info?: UpdateInfo | null;
  progress?: UpdateProgress | null;
  activeDownloads: number;
  error?: string | null;
  manual: boolean;
  settings: UpdaterSettings;
  dismissed: boolean;
}

export const DEFAULT_UPDATER_SETTINGS: UpdaterSettings = {
  autoCheck: true,
  lastCheckAt: null,
  dismissedVersion: null,
  pendingNotesVersion: null,
  pendingNotes: null,
};
