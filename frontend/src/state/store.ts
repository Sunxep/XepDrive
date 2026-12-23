// The whole app state in one small external store. Components read it with
// useApp(); state/flow.ts owns every mutation so screens stay declarative.

import { useSyncExternalStore } from "react";
import type {
  ChannelInfo,
  PendingJoinInfo,
  PersonalDriveCandidate,
  SelfUser,
} from "../../bindings/TDrive/internal/app/models";
import type { FileSystem } from "../../bindings/TDrive/backend/models";
import type { ResumableDownload, ResumableUpload } from "../../bindings/TDrive/backend/services/file/models";

export type View = "splash" | "setup" | "auth" | "dashboard" | "fatal";
export type AuthStep = "phone" | "code" | "password";
export type Tab = "home" | "drives" | "transfers" | "account";

export interface NavCrumb {
  id: string;
  name: string;
}

export interface SafeArea {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export type TransferKind = "upload" | "download";
export type TransferStatus = "active" | "done" | "error" | "canceled";

export interface TransferRecord {
  /** Stable React key: `upload-<id>`, `dl-<requestID>` or `job-<jobID>`. */
  id: string;
  kind: TransferKind;
  name: string;
  percent: number;
  status: TransferStatus;
  message: string;
  startedAt: number;
  finishedAt: number;
  /** Upload id from upload_start events, for CancelUploadByID. */
  uploadID?: number;
  /** Download request id, echoed by download_progress events. */
  requestID?: string;
  /** Saved path of a completed download, offered via Share. */
  savedPath?: string;
  /** Drive the transfer belongs to, captured when it started. */
  channelID?: number;
  /** Backend resumable job, when the record came from ListResumable*. */
  jobID?: string;
}

export interface RecentFile {
  name: string;
  msgID: number;
  size: number;
  channelID: number;
  at: number;
}

export interface AppState {
  view: View;
  fatal: string;

  // Auth flow
  authStep: AuthStep;
  authError: string;
  authHint: string;
  phone: string;

  // Drive setup / management
  driveSetupError: string;
  driveCandidates: PersonalDriveCandidate[];
  driveCandidatesLoading: boolean;
  driveCandidatesError: string;
  pendingJoins: PendingJoinInfo[];
  driveBusy: string;
  driveError: string;

  // Navigation
  tab: Tab;
  nav: NavCrumb[];

  // Active drive and files
  channels: ChannelInfo[];
  activeChannelId: number;
  myUserId: number;
  selfUser: SelfUser | null;
  entries: FileSystem | null;
  entriesLoading: boolean;
  storageUsed: number;
  recentFiles: RecentFile[];

  // Transfers
  transfers: TransferRecord[];
  resumableUploads: ResumableUpload[];
  resumableDownloads: ResumableDownload[];
  resumableLoading: boolean;

  safeArea: SafeArea;
}

const initial: AppState = {
  view: "splash",
  fatal: "",
  authStep: "phone",
  authError: "",
  authHint: "",
  phone: "",
  driveSetupError: "",
  driveCandidates: [],
  driveCandidatesLoading: false,
  driveCandidatesError: "",
  pendingJoins: [],
  driveBusy: "",
  driveError: "",
  tab: "home",
  nav: [],
  channels: [],
  activeChannelId: 0,
  myUserId: 0,
  selfUser: null,
  entries: null,
  entriesLoading: false,
  storageUsed: 0,
  recentFiles: [],
  transfers: [],
  resumableUploads: [],
  resumableDownloads: [],
  resumableLoading: false,
  safeArea: { top: 0, bottom: 0, left: 0, right: 0 },
};

let state: AppState = initial;
const listeners = new Set<() => void>();

export function getState(): AppState {
  return state;
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function set(patch: Partial<AppState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

export function useApp(): AppState {
  return useSyncExternalStore(subscribe, getState, getState);
}
