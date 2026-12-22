// The whole Stage-1 app state in one small external store. Components read it
// with useApp(); state/flow.ts owns every mutation so screens stay declarative.

import { useSyncExternalStore } from "react";
import type {
  ChannelInfo,
  PersonalDriveCandidate,
  SelfUser,
} from "../../bindings/TDrive/internal/app/models";
import type { FileSystem } from "../../bindings/TDrive/backend/models";

export type View = "splash" | "setup" | "auth" | "drive-setup" | "dashboard" | "fatal";
export type AuthStep = "phone" | "code" | "password";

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

export interface AppState {
  view: View;
  fatal: string;

  // Auth flow
  authStep: AuthStep;
  authError: string;
  authHint: string;
  phone: string;

  // Drive setup
  driveSetupError: string;
  driveCandidates: PersonalDriveCandidate[];

  // Dashboard
  channels: ChannelInfo[];
  activeChannelId: number;
  myUserId: number;
  selfUser: SelfUser | null;
  nav: NavCrumb[];
  entries: FileSystem | null;
  entriesLoading: boolean;
  storageUsed: number;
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
  channels: [],
  activeChannelId: 0,
  myUserId: 0,
  selfUser: null,
  nav: [],
  entries: null,
  entriesLoading: false,
  storageUsed: 0,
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
