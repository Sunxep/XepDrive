// Application flow: startup, the auth state machine, drive bring-up and
// management, folder navigation, file actions, transfer tracking and the Wails
// event stream. Screens only call these and read the store; the store only
// changes here.

import { toast } from "@/components/liquid-glass/glass-toast";
import { canSaveToDownloads, saveToDownloads } from "@/lib/android-downloads";
import { interceptBack } from "@/lib/back";
import { api, type LogoutMode } from "@/lib/api";
import { onRuntimeEvent } from "@/lib/events";
import { errText, formatBytes, opErrText } from "@/lib/format";
import { normalizeSafeAreaInsets } from "@/lib/safe-area";
import {
  applyPreferencesToDocument,
  savePreferences,
  type Preferences,
} from "@/lib/preferences";
import {
  getState,
  set,
  type NavCrumb,
  type RecentFile,
  type SearchScope,
  type Tab,
  type TransferRecord,
} from "./store";
import type {
  ChannelInfo,
  OperationResult,
  PendingJoinInfo,
  PersonalDriveCandidate,
  TrashEntry,
} from "../../bindings/TDrive/internal/app/models";
import type {
  FileMetaData,
  Folder,
  SearchResult,
} from "../../bindings/TDrive/backend/models";
import type {
  ResumableDownload,
  ResumableUpload,
} from "../../bindings/TDrive/backend/services/file/models";

function opMessage(result: OperationResult | null | undefined): string {
  return opErrText(result) || "The operation failed.";
}

/** Request id echoed by download_progress events; works without secure-context UUIDs. */
function newRequestID(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  if (c && typeof c.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    c.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Telegram sometimes prefixes the cloud-password hint with "hint:"; strip it. */
function normalizeHint(hint: unknown): string {
  const text = String(hint ?? "").trim();
  const normalized = text.replace(/^(hint\s*:?[\s\u00A0]*)+/i, "").trim();
  if (!normalized || normalized.toLowerCase().includes("no hint")) return "";
  return normalized;
}

export function currentParentId(): string {
  const nav = getState().nav;
  return nav.length === 0 ? "" : nav[nav.length - 1].id;
}

// --- preferences -----------------------------------------------------------

export function updatePreferences(patch: Partial<Preferences>): void {
  const next: Preferences = { ...getState().prefs, ...patch };
  savePreferences(next);
  applyPreferencesToDocument(next);
  set({ prefs: next });
}

let sortPrefSeq = 0;
let drivesSeq = 0;

/** Sorting is a browsing preference: keep local prefs and the backend copy in sync. */
export function setSortPreference(patch: Partial<Pick<Preferences, "sortKey" | "sortDirection" | "foldersFirst">>): void {
  sortPrefSeq += 1;
  const next: Preferences = { ...getState().prefs, ...patch };
  savePreferences(next);
  applyPreferencesToDocument(next);
  set({ prefs: next });
  const key = next.sortKey === "modified" || next.sortKey === "upload" ? "date" : next.sortKey;
  void api
    .setFileSortPreference({ key, direction: next.sortDirection })
    .catch(() => {
      // A local-only preference still works for this device session.
    });
}

export function updateViewMode(viewMode: Preferences["viewMode"]): void {
  updatePreferences({ viewMode });
}

export function setOnline(online: boolean): void {
  if (getState().online !== online) set({ online });
}

// --- recent files (local, per device) ---------------------------------------

const RECENTS_KEY = "xepdrive.recentFiles";
const RECENTS_LIMIT = 12;

function loadStoredRecents(): RecentFile[] {
  try {
    const raw = window.localStorage.getItem(RECENTS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is RecentFile =>
          !!item &&
          typeof item === "object" &&
          typeof (item as RecentFile).name === "string" &&
          typeof (item as RecentFile).msgID === "number" &&
          typeof (item as RecentFile).channelID === "number",
      )
      .slice(0, RECENTS_LIMIT);
  } catch {
    return [];
  }
}

function saveRecents(list: RecentFile[]): void {
  try {
    window.localStorage.setItem(RECENTS_KEY, JSON.stringify(list.slice(0, RECENTS_LIMIT)));
  } catch {
    // Private storage being full or disabled must not break downloads.
  }
}

function rememberRecentFile(file: FileMetaData, channelID: number): void {
  const entry: RecentFile = {
    name: file.name,
    msgID: file.msg_id,
    size: file.size,
    channelID,
    at: Date.now(),
  };
  const rest = getState().recentFiles.filter(
    (item) => !(item.channelID === channelID && item.msgID === file.msg_id),
  );
  const next = [entry, ...rest].slice(0, RECENTS_LIMIT);
  saveRecents(next);
  set({ recentFiles: next });
}

// --- search -----------------------------------------------------------------

let searchTimer: number | undefined;
let searchSeq = 0;

function cancelSearchTimer(): void {
  if (searchTimer !== undefined) {
    window.clearTimeout(searchTimer);
    searchTimer = undefined;
  }
  searchSeq += 1;
}

async function executeDriveSearch(query: string, seq: number, channelID: number): Promise<void> {
  try {
    const results = await api.search(query, 100);
    if (seq !== searchSeq || channelID !== getState().activeChannelId) return;
    set({ searchResults: results, searchLoading: false, searchError: "" });
  } catch (err) {
    if (seq !== searchSeq || channelID !== getState().activeChannelId) return;
    set({
      searchResults: [],
      searchLoading: false,
      searchError: errText(err),
    });
  }
}

function startDriveSearch(query: string): void {
  cancelSearchTimer();
  const trimmed = query.trim();
  if (!trimmed) {
    set({ searchResults: [], searchLoading: false, searchError: "" });
    return;
  }
  const channelID = getState().activeChannelId;
  if (channelID <= 0) {
    set({ searchResults: [], searchLoading: false, searchError: "" });
    return;
  }
  const seq = searchSeq;
  set({ searchLoading: true, searchError: "", searchResults: [] });
  searchTimer = window.setTimeout(() => {
    searchTimer = undefined;
    void executeDriveSearch(trimmed, seq, channelID);
  }, 280);
}

export function setSearchQuery(query: string): void {
  set({ searchQuery: query });
  if (getState().searchScope === "drive") {
    startDriveSearch(query);
  } else if (getState().searchResults.length > 0 || getState().searchError) {
    set({ searchResults: [], searchLoading: false, searchError: "" });
  }
}

export function setSearchScope(scope: SearchScope): void {
  if (getState().searchScope === scope) return;
  set({ searchScope: scope, searchResults: [], searchLoading: false, searchError: "" });
  if (scope === "drive") {
    startDriveSearch(getState().searchQuery);
  } else {
    cancelSearchTimer();
  }
}

export function clearSearch(): void {
  cancelSearchTimer();
  set({
    searchQuery: "",
    searchResults: [],
    searchLoading: false,
    searchError: "",
  });
}

export function retrySearch(): void {
  if (getState().searchScope === "drive") startDriveSearch(getState().searchQuery);
}

/**
 * Resolve a live folder chain before navigating, so a deleted folder cannot
 * leave Home with breadcrumbs that disagree with the folder being loaded.
 */
async function navigateToLocation(targetID: string, errorTitle: string): Promise<void> {
  try {
    const crumbs = await api.getFolderPath(targetID);
    if (targetID && crumbs[crumbs.length - 1]?.id !== targetID) {
      toast.error(errorTitle, { description: "That folder is no longer in this drive." });
      return;
    }
    const nav: NavCrumb[] = crumbs.map((crumb) => ({ id: crumb.id, name: crumb.name }));
    set({ tab: "home", nav, entries: null });
    await loadFolder(targetID);
  } catch (err) {
    toast.error(errorTitle, { description: errText(err) });
  }
}

/** Navigate to the containing folder of a drive-wide search hit. */
export async function revealSearchResult(result: SearchResult): Promise<void> {
  const targetID = result.type === "folder" ? result.id : result.parent_id;
  clearSearch();
  await navigateToLocation(targetID, "Could not open that location");
}

/** Open a folder by id (used by search, move and recent navigation). */
export async function openFolderLocation(folderID: string): Promise<void> {
  await navigateToLocation(folderID, "Could not open this folder");
}

// --- startup and auth -------------------------------------------------------

export async function initialize(): Promise<void> {
  applyPreferencesToDocument(getState().prefs);
  set({
    view: "splash",
    fatal: "",
    recentFiles: loadStoredRecents(),
    online: typeof navigator === "undefined" ? true : navigator.onLine !== false,
  });
  try {
    await api.waitForBackendReady();
    const status = await api.checkSystemStatus();
    if (status === "NEEDS_SETUP") {
      set({ view: "setup" });
      return;
    }
    const loggedIn = await api.checkLoginStatus();
    if (!loggedIn) {
      set({ view: "auth", authStep: "phone", authError: "" });
      return;
    }
    await prepareAndContinue();
  } catch (err) {
    set({ view: "fatal", fatal: errText(err) });
  }
}

/**
 * After sign-in the app opens directly. A missing personal drive is not a
 * dead end: the dashboard shows the empty state and drives are created or
 * picked from the Drives tab.
 */
export async function prepareAndContinue(): Promise<void> {
  let setupError = "";
  try {
    const setup = await api.preparePersonalDrive();
    if (setup.status !== "ready" && setup.status !== "selection_required") {
      setupError = `XepDrive could not prepare your personal drive (unexpected status "${setup.status}").`;
    }
  } catch (err) {
    // A saved drive could not be opened: enter the app anyway and surface the
    // real cause on the Drives tab so the user can recover or switch.
    setupError = errText(err);
  }
  await openDashboard(setupError);
}

export async function openDashboard(error = ""): Promise<void> {
  clearSearch();
  set({
    view: "dashboard",
    tab: "home",
    nav: [],
    entries: null,
    entriesLoading: false,
    driveError: error,
    driveSetupError: error,
    driveBusy: "",
    searchQuery: "",
    searchResults: [],
    searchLoading: false,
    searchError: "",
  });
  const dashSeq = ++drivesSeq;
  const [channels, activeId, userId, storage] = await Promise.all([
    api.listChannels().catch(() => [] as ChannelInfo[]),
    api.activeChannelID().catch(() => 0),
    api.myUserID().catch(() => 0),
    api.getStorageUsed().catch(() => 0),
  ]);
  const activeChannelId = normalizeActiveID(channels, Number(activeId) || 0);
  if (dashSeq !== drivesSeq) return;
  set({
    channels,
    activeChannelId,
    myUserId: Number(userId) || 0,
    storageUsed: Number(storage) || 0,
  });
  void api.me().then((user) => set({ selfUser: user })).catch(() => {});
  void refreshSafeAreaInsets();
  void api
    .appVersion()
    .then((info) => set({ appVersion: info }))
    .catch(() => {});
  const sortSeq = ++sortPrefSeq;
  void api
    .getFileSortPreference()
    .then((pref) => {
      if (!pref || sortSeq !== sortPrefSeq) return;
      // The backend stores one "date" key for both Modified and Uploaded.
      // Keep an explicit Uploaded choice when the backend cannot distinguish it.
      const localKey = getState().prefs.sortKey;
      const key: Preferences["sortKey"] =
        pref.key === "date"
          ? localKey === "upload"
            ? "upload"
            : "modified"
          : (pref.key as Preferences["sortKey"]);
      if (!["name", "size", "modified", "upload", "type"].includes(key)) return;
      const direction: Preferences["sortDirection"] = pref.direction === "desc" ? "desc" : "asc";
      const prefs: Preferences = { ...getState().prefs, sortKey: key, sortDirection: direction };
      savePreferences(prefs);
      set({ prefs });
    })
    .catch(() => {});
  if (activeChannelId > 0) {
    await loadFolder("");
    void loadStorageBreakdown();
  }
}

// --- navigation -------------------------------------------------------------

export function setTab(tab: Tab): void {
  if (getState().tab === tab) return;
  set({ tab });
  if (tab === "drives") {
    void refreshDrives();
    void loadDriveCandidates();
  } else if (tab === "transfers") {
    void loadResumableTransfers();
  } else if (tab === "account") {
    void refreshAccount();
    void loadStorageBreakdown();
  }
}

/** Android back press: overlays → folder crumbs → Home tab → leave the app. */
export function appBack(): boolean {
  if (interceptBack()) return true;
  const state = getState();
  if (state.view !== "dashboard") return false;
  if (state.nav.length > 0) {
    navigateToCrumb(state.nav.length - 2);
    return true;
  }
  if (state.tab !== "home") {
    set({ tab: "home" });
    return true;
  }
  return false;
}

// --- drives -----------------------------------------------------------------

/** An active id must still exist locally; a stale id after leaving/cleanup is 0. */
function normalizeActiveID(channels: ChannelInfo[], activeID: number): number {
  if (activeID <= 0) return 0;
  return channels.some((channel) => Number(channel.id) === activeID) ? activeID : 0;
}

export async function refreshDrives(): Promise<void> {
  const seq = ++drivesSeq;
  try {
    const [channels, activeId, pending, storage, breakdown] = await Promise.all([
      api.listChannels(),
      api.activeChannelID(),
      api.listPendingJoins().catch(() => [] as PendingJoinInfo[]),
      api.getStorageUsed().catch(() => getState().storageUsed),
      api.getStorageBreakdown().catch(() => null),
    ]);
    if (seq !== drivesSeq) return;
    const activeChannelId = normalizeActiveID(channels, Number(activeId) || 0);
    set({
      channels,
      activeChannelId,
      pendingJoins: pending,
      storageUsed: Number(storage) || 0,
      ...(breakdown
        ? {
            storageBreakdown: breakdown,
            storageBreakdownLoading: false,
            storageBreakdownError: "",
          }
        : {}),
      driveError: "",
    });
  } catch (err) {
    if (seq !== drivesSeq) return;
    set({ driveError: errText(err) });
  }
}

export async function refreshAccount(): Promise<void> {
  const [user, userId, storage, version] = await Promise.all([
    api.me().catch(() => getState().selfUser),
    api.myUserID().catch(() => getState().myUserId),
    api.getStorageUsed().catch(() => getState().storageUsed),
    api.appVersion().catch(() => getState().appVersion),
  ]);
  set({
    selfUser: user ?? getState().selfUser,
    myUserId: Number(userId) || getState().myUserId,
    storageUsed: Number(storage) || 0,
    appVersion: version ?? getState().appVersion,
  });
}

let storageBreakdownSeq = 0;

export async function loadStorageBreakdown(): Promise<void> {
  if (getState().storageBreakdownLoading) return;
  const seq = ++storageBreakdownSeq;
  const channelID = getState().activeChannelId;
  set({ storageBreakdownLoading: true, storageBreakdownError: "" });
  try {
    const breakdown = await api.getStorageBreakdown();
    // Ignore stale results after a drive switch or another refresh started.
    if (seq !== storageBreakdownSeq || getState().activeChannelId !== channelID) return;
    set({
      storageBreakdown: breakdown,
      storageBreakdownLoading: false,
      storageUsed: numberOr(breakdown.used_bytes, getState().storageUsed),
    });
  } catch (err) {
    if (seq !== storageBreakdownSeq || getState().activeChannelId !== channelID) return;
    set({
      storageBreakdownLoading: false,
      storageBreakdownError: errText(err),
    });
  }
}

function numberOr(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export async function refreshSafeAreaInsets(): Promise<void> {
  try {
    const insets = await api.safeAreaInsets();
    set({ safeArea: normalizeSafeAreaInsets(insets) });
  } catch {
    // Keep the last known insets; layout remains usable with zeros.
  }
}

export async function loadDriveCandidates(): Promise<void> {
  set({ driveCandidatesLoading: true, driveCandidatesError: "" });
  try {
    const candidates: PersonalDriveCandidate[] = await api.discoverPersonalDrives();
    set({ driveCandidates: candidates, driveCandidatesLoading: false });
  } catch (err) {
    set({
      driveCandidatesLoading: false,
      driveCandidatesError: errText(err),
    });
  }
}

async function activateChangedDrive(tab: Tab = "home"): Promise<void> {
  const seq = ++drivesSeq;
  clearSearch();
  const [channels, activeId, storage, breakdown] = await Promise.all([
    api.listChannels().catch(() => getState().channels),
    api.activeChannelID().catch(() => 0),
    api.getStorageUsed().catch(() => getState().storageUsed),
    api.getStorageBreakdown().catch(() => null),
  ]);
  if (seq !== drivesSeq) return;
  const activeChannelId = normalizeActiveID(channels, Number(activeId) || 0);
  set({
    channels,
    activeChannelId,
    storageUsed: Number(storage) || 0,
    storageBreakdown: breakdown ?? null,
    storageBreakdownLoading: false,
    storageBreakdownError: "",
    tab,
    nav: [],
    entries: null,
    entriesLoading: false,
    trash: [],
    trashError: "",
    resumableUploads: [],
    resumableDownloads: [],
    resumableLoading: false,
    resumableError: "",
  });
  if (activeChannelId > 0) {
    await loadFolder("");
  }
}

export async function switchChannel(channelID: number): Promise<void> {
  const state = getState();
  if (channelID === state.activeChannelId) {
    set({ tab: "home" });
    return;
  }
  if (state.driveBusy) return;
  set({ driveBusy: `switch:${channelID}`, driveError: "" });
  try {
    await api.setActiveChannel(channelID);
    await activateChangedDrive("home");
  } catch (err) {
    const message = errText(err);
    set({ driveError: message });
    toast.error("Could not switch drive", { description: message });
  } finally {
    set({ driveBusy: "" });
  }
}

/** Recover an existing Telegram broadcast channel as the personal drive. */
export async function recoverDriveAction(candidate: PersonalDriveCandidate): Promise<void> {
  if (getState().driveBusy) return;
  set({ driveBusy: `recover:${candidate.id}`, driveError: "", driveSetupError: "" });
  try {
    await api.selectPersonalDrive(candidate.id);
    toast.success(`Now using "${candidate.title}"`);
    await activateChangedDrive("home");
    void refreshDrives();
  } catch (err) {
    const message = errText(err);
    set({ driveError: message, driveSetupError: message });
    toast.error("Could not use this drive", { description: message });
  } finally {
    set({ driveBusy: "" });
  }
}

/** Create the personal drive with a user-chosen name. The name survives failures. */
export async function createPersonalDriveAction(title: string): Promise<boolean> {
  if (getState().driveBusy) return false;
  const trimmed = title.trim();
  if (!trimmed) {
    toast.error("Enter a name for your XepDrive");
    return false;
  }
  set({ driveBusy: "create-personal", driveError: "", driveSetupError: "" });
  let ok = false;
  try {
    await api.createPersonalDriveNamed(trimmed);
    ok = true;
    toast.success(`Created "${trimmed}"`);
    await activateChangedDrive("home");
    void refreshDrives();
  } catch (err) {
    const message = errText(err);
    set({ driveError: message, driveSetupError: message });
    toast.error("Could not create XepDrive", { description: message });
  } finally {
    set({ driveBusy: "" });
  }
  return ok;
}

/** Backwards-compatible default creation used by older callers. */
export async function createDrive(): Promise<boolean> {
  return createPersonalDriveAction("XepDrive");
}

export async function createSharedDriveAction(
  title: string,
  requireApproval: boolean,
): Promise<boolean> {
  const trimmed = title.trim();
  if (!trimmed || getState().driveBusy) return false;
  set({ driveBusy: "create-shared", driveError: "" });
  let ok = false;
  try {
    const channel = await api.createSharedDrive(trimmed, requireApproval);
    ok = true;
    toast.success(`Created "${channel.title || trimmed}"`);
    await activateChangedDrive("home");
    void refreshDrives();
  } catch (err) {
    const message = errText(err);
    set({ driveError: message });
    toast.error("Could not create shared drive", { description: message });
  } finally {
    set({ driveBusy: "" });
  }
  return ok;
}

export async function joinSharedDriveAction(inviteLink: string): Promise<boolean> {
  const trimmed = inviteLink.trim();
  if (!trimmed || getState().driveBusy) return false;
  set({ driveBusy: "join", driveError: "" });
  let ok = false;
  try {
    const result = await api.joinSharedDrive(trimmed);
    ok = true;
    if (result.status === "joined" && result.channel) {
      toast.success(`Joined "${result.channel.title}"`);
      // The join may leave the active drive untouched; switch explicitly.
      if (Number(result.channel.id) !== getState().activeChannelId) {
        try {
          await api.setActiveChannel(Number(result.channel.id));
        } catch {
          // The channel is joined; the Drives tab still lists it for switching.
        }
      }
      await activateChangedDrive("home");
    } else {
      toast.success("Join request sent", {
        description: "This drive needs approval. Check it from Drives.",
      });
    }
    await refreshDrives();
  } catch (err) {
    const message = errText(err);
    set({ driveError: message });
    toast.error("Could not join drive", { description: message });
  } finally {
    set({ driveBusy: "" });
  }
  return ok;
}

export async function renameDriveAction(channelID: number, title: string): Promise<boolean> {
  const trimmed = title.trim();
  if (!trimmed || getState().driveBusy) return false;
  set({ driveBusy: `rename:${channelID}`, driveError: "" });
  let ok = false;
  try {
    const updated = await api.renameDrive(channelID, trimmed);
    ok = true;
    set({
      channels: getState().channels.map((channel) =>
        Number(channel.id) === channelID
          ? { ...channel, title: updated.title || trimmed }
          : channel,
      ),
    });
    toast.success(`Renamed to "${updated.title || trimmed}"`);
  } catch (err) {
    const message = errText(err);
    set({ driveError: message });
    toast.error("Could not rename the drive", { description: message });
  } finally {
    set({ driveBusy: "" });
  }
  return ok;
}

export async function removeSharedDriveAction(channelID: number, title: string): Promise<void> {
  if (getState().driveBusy) return;
  const previousActive = getState().activeChannelId;
  set({ driveBusy: `remove:${channelID}`, driveError: "" });
  try {
    await api.removeSharedDrive(channelID);
    toast.success(`Removed "${title}" from XepDrive`, {
      description: "The Telegram channel was left untouched.",
    });
    if (previousActive === channelID) {
      await activateChangedDrive("home");
    } else {
      await refreshDrives();
    }
  } catch (err) {
    const message = errText(err);
    set({ driveError: message });
    toast.error("Could not remove the drive", { description: message });
  } finally {
    set({ driveBusy: "" });
  }
}

export async function checkPendingJoinAction(pending: PendingJoinInfo): Promise<void> {
  if (getState().driveBusy) return;
  set({ driveBusy: `check:${pending.invite_hash}` });
  try {
    const result = await api.checkPendingJoin(pending.invite_hash);
    if (result.status === "joined" && result.channel) {
      toast.success(`Joined "${result.channel.title}"`);
      try {
        await api.setActiveChannel(Number(result.channel.id));
      } catch {
        // Listed below for manual switching if activation fails.
      }
      await refreshDrives();
      await activateChangedDrive("home");
    } else {
      toast.info("Still waiting for approval");
      await refreshDrives();
    }
  } catch (err) {
    toast.error("Could not check the request", { description: errText(err) });
  } finally {
    set({ driveBusy: "" });
  }
}

export async function removePendingJoinAction(pending: PendingJoinInfo): Promise<void> {
  try {
    await api.removePendingJoin(pending.invite_hash);
    set({
      pendingJoins: getState().pendingJoins.filter(
        (item) => item.invite_hash !== pending.invite_hash,
      ),
    });
  } catch (err) {
    toast.error("Could not forget the request", { description: errText(err) });
  }
}

export async function leaveSharedDriveAction(channelID: number, title: string): Promise<void> {
  if (getState().driveBusy) return;
  const previousActive = getState().activeChannelId;
  set({ driveBusy: `leave:${channelID}`, driveError: "" });
  try {
    await api.leaveSharedDrive(channelID);
    toast.success(`Left "${title}"`);
    const [channels, activeId] = await Promise.all([
      api.listChannels().catch(() => getState().channels),
      api.activeChannelID().catch(() => 0),
    ]);
    const activeChannelId = normalizeActiveID(channels, Number(activeId) || 0);
    const wasActive = previousActive === channelID || activeChannelId !== previousActive;
    set({ channels, activeChannelId, driveBusy: "" });
    if (wasActive) {
      clearSearch();
      set({
        nav: [],
        entries: null,
        storageBreakdown: null,
        storageBreakdownLoading: false,
        storageBreakdownError: "",
      });
      if (activeChannelId > 0) {
        await loadFolder("");
      }
    }
    void refreshDrives();
  } catch (err) {
    const message = errText(err);
    set({ driveError: message });
    toast.error("Could not leave the drive", { description: message });
  } finally {
    set({ driveBusy: "" });
  }
}

// --- dashboard / folders ----------------------------------------------------

let folderLoadSeq = 0;

export async function loadFolder(parentId: string): Promise<void> {
  const seq = ++folderLoadSeq;
  const channelID = getState().activeChannelId;
  if (channelID <= 0) {
    set({ entries: null, entriesLoading: false });
    return;
  }
  set({ entriesLoading: true });
  try {
    const entries = await api.getFolderContents(parentId);
    // A drive or folder switch while the request was in flight must not paint stale rows.
    if (
      seq !== folderLoadSeq ||
      getState().activeChannelId !== channelID ||
      currentParentId() !== parentId
    ) {
      return;
    }
    set({ entries, entriesLoading: false });
  } catch (err) {
    if (
      seq !== folderLoadSeq ||
      getState().activeChannelId !== channelID ||
      currentParentId() !== parentId
    ) {
      return;
    }
    set({ entriesLoading: false });
    toast.error("Could not open this folder", { description: errText(err) });
  }
}

/** Reload whatever folder is open, ignoring failures (used after events). */
async function reloadCurrentFolderQuietly(): Promise<void> {
  const state = getState();
  if (state.view !== "dashboard" || state.activeChannelId <= 0) return;
  const channelID = state.activeChannelId;
  const parentId = currentParentId();
  try {
    const entries = await api.getFolderContents(parentId);
    if (getState().activeChannelId !== channelID || currentParentId() !== parentId) return;
    set({ entries });
  } catch {
    // The user can always refresh by hand; a quiet reload must not spam toasts.
  }
}

export function navigateInto(folder: Folder): void {
  clearSearch();
  const crumb: NavCrumb = { id: folder.id, name: folder.name };
  set({ nav: [...getState().nav, crumb], entries: null });
  void loadFolder(folder.id);
}

/** index -1 is the drive root; otherwise the crumb at index. */
export function navigateToCrumb(index: number): void {
  clearSearch();
  const nav = getState().nav.slice(0, index + 1);
  set({ nav, entries: null });
  void loadFolder(index < 0 || nav.length === 0 ? "" : nav[nav.length - 1].id);
}

export async function refreshActive(): Promise<void> {
  const { activeChannelId } = getState();
  if (activeChannelId <= 0) return;
  try {
    await api.syncChannel(activeChannelId);
    await loadFolder(currentParentId());
    void api.getStorageUsed().then((n) => set({ storageUsed: Number(n) || 0 })).catch(() => {});
    void loadStorageBreakdown();
  } catch (err) {
    toast.error("Refresh failed", { description: errText(err) });
  }
}

// --- file actions ------------------------------------------------------------

export async function createFolderAction(name: string): Promise<boolean> {
  const trimmed = name.trim();
  if (!trimmed) return false;
  const { activeChannelId } = getState();
  if (activeChannelId <= 0) return false;
  try {
    await api.createFolderForDrive(trimmed, currentParentId(), activeChannelId);
    toast.success(`Created "${trimmed}"`);
    await reloadCurrentFolderQuietly();
    return true;
  } catch (err) {
    toast.error("Could not create the folder", { description: errText(err) });
    return false;
  }
}

export async function renameFileAction(msgID: number, name: string): Promise<boolean> {
  const trimmed = name.trim();
  if (!trimmed) return false;
  try {
    const result = await api.renameFile(msgID, trimmed);
    if (!result.ok) throw new Error(opMessage(result));
    toast.success("Renamed");
    await reloadCurrentFolderQuietly();
    return true;
  } catch (err) {
    toast.error("Could not rename the file", { description: errText(err) });
    return false;
  }
}

export async function renameFolderAction(folderID: string, name: string): Promise<boolean> {
  const trimmed = name.trim();
  if (!trimmed) return false;
  try {
    const result = await api.renameFolder(folderID, trimmed);
    if (!result.ok) throw new Error(opMessage(result));
    toast.success("Renamed");
    await reloadCurrentFolderQuietly();
    return true;
  } catch (err) {
    toast.error("Could not rename the folder", { description: errText(err) });
    return false;
  }
}

/** Deletion goes to the drive's trash: recoverable until it is purged. */
export async function deleteFileAction(msgID: number, name: string): Promise<boolean> {
  try {
    const result = await api.deleteFile(msgID);
    if (!result.ok) throw new Error(opMessage(result));
    toast.success(`Moved "${name}" to Trash`, {
      description: "You can restore it from Account → Advanced settings → Trash.",
    });
    await reloadCurrentFolderQuietly();
    void loadStorageBreakdown();
    return true;
  } catch (err) {
    toast.error("Could not delete the file", { description: errText(err) });
    return false;
  }
}

export async function deleteFolderAction(folderID: string, name: string): Promise<boolean> {
  try {
    const result = await api.deleteFolder(folderID);
    if (!result.ok) throw new Error(opMessage(result));
    toast.success(`Moved "${name}" to Trash`, {
      description: "You can restore it from Account → Advanced settings → Trash.",
    });
    await reloadCurrentFolderQuietly();
    void loadStorageBreakdown();
    return true;
  } catch (err) {
    toast.error("Could not delete the folder", { description: errText(err) });
    return false;
  }
}

export async function moveItemAction(
  kind: "file" | "folder",
  id: string | number,
  destParentID: string,
  name: string,
): Promise<boolean> {
  try {
    const result =
      kind === "file"
        ? await api.moveFile(Number(id), destParentID)
        : await api.moveFolder(String(id), destParentID);
    if (!result.ok) throw new Error(opMessage(result));
    toast.success(`Moved "${name}"`);
    await reloadCurrentFolderQuietly();
    return true;
  } catch (err) {
    toast.error("Could not move the item", { description: errText(err) });
    return false;
  }
}

async function finishDownloadMove(
  resultSavedPath: string,
  resultJobID: string,
  channelID: number,
): Promise<{ savedPath: string; note: string }> {
  let savedPath = resultSavedPath;
  let note = "Saved to XepDrive's downloads.";
  if (canSaveToDownloads()) {
    try {
      const location = savedPath ? await saveToDownloads(savedPath, resultJobID) : "";
      if (!location) throw new Error("Downloads did not confirm a save location");
      note = `Saved to ${location}`;
      savedPath = "";
      if (resultJobID) {
        await api.discardResumableDownload(channelID, resultJobID).catch(() => {});
        set({
          resumableDownloads: getState().resumableDownloads.filter(
            (job) => job.job_id !== resultJobID,
          ),
        });
      }
    } catch {
      note = "Saved inside XepDrive, not in Downloads.";
    }
  } else if (savedPath) {
    note = `Saved to ${savedPath}`;
  }
  return { savedPath, note };
}

async function runDownload(params: {
  channelID: number;
  name: string;
  requestID: string;
  jobID?: string;
  file?: FileMetaData;
  run: () => Promise<{ result: OperationResult; saved_path: string; job_id: string }>;
}): Promise<void> {
  const { channelID, name, requestID, jobID, file, run } = params;
  const recordID = `dl-${requestID}`;
  upsertTransfer({
    id: recordID,
    kind: "download",
    name,
    percent: 0,
    status: "active",
    message: "",
    startedAt: Date.now(),
    finishedAt: 0,
    requestID,
    channelID,
    jobID,
    retryFile: file,
    fileMsgID: file?.msg_id,
  });
  if (file) rememberRecentFile(file, channelID);
  toast.loading(`Downloading ${name}`, { id: recordID, duration: Infinity });
  try {
    const result = await run();
    if (!result.result.ok) throw new Error(opMessage(result.result));
    const { savedPath, note } = await finishDownloadMove(
      result.saved_path,
      result.job_id || jobID || "",
      channelID,
    );
    updateTransfer(recordID, {
      percent: 100,
      status: "done",
      finishedAt: Date.now(),
      message: note,
      savedPath: savedPath || undefined,
      jobID: result.job_id || jobID,
    });
    if (getState().prefs.notifyComplete) {
      toast.update(recordID, {
        title: `Downloaded ${name}`,
        description: note,
        type: "success",
        duration: 8000,
        action: savedPath
          ? { label: "Share", onAction: () => void sharePath(savedPath) }
          : undefined,
      });
    } else {
      toast.dismiss(recordID);
    }
    void loadStorageBreakdown();
  } catch (err) {
    const current = findTransfer(recordID);
    if (current?.status === "canceled") {
      toast.dismiss(recordID);
      return;
    }
    const message = errText(err);
    updateTransfer(recordID, {
      status: "error",
      message,
      finishedAt: Date.now(),
    });
    if (getState().prefs.notifyErrors) {
      toast.update(recordID, {
        title: "Download failed",
        description: message,
        type: "error",
        duration: Infinity,
        action: {
          label: "Retry",
          onAction: () => {
            const current = findTransfer(recordID);
            if (current) void retryTransferAction(current);
          },
        },
      });
    } else {
      toast.dismiss(recordID);
    }
  }
}

export async function downloadFileAction(
  file: FileMetaData,
  channelID = getState().activeChannelId,
): Promise<void> {
  if (channelID <= 0) return;
  const requestID = newRequestID();
  await runDownload({
    channelID,
    name: file.name,
    requestID,
    file,
    run: () => api.downloadFile(channelID, file.msg_id, file.msg_id, requestID),
  });
}

export async function downloadFolderAction(folder: Folder): Promise<void> {
  const channelID = getState().activeChannelId;
  if (channelID <= 0) return;
  const requestID = newRequestID();
  const recordID = `dl-${requestID}`;
  upsertTransfer({
    id: recordID,
    kind: "download",
    name: `${folder.name} (folder)`,
    percent: 0,
    status: "active",
    message: "",
    startedAt: Date.now(),
    finishedAt: 0,
    requestID,
    channelID,
    parentID: folder.id,
  });
  toast.loading(`Downloading ${folder.name}`, { id: recordID, duration: Infinity });
  try {
    const result = await api.downloadFolder(channelID, folder.id, requestID);
    if (!result.result.ok) throw new Error(opMessage(result.result));
    // On Android the folder starts in the app sandbox; move it to public
    // Downloads just like single-file downloads before reporting success.
    const { savedPath, note } = await finishDownloadMove(result.saved_path, "", channelID);
    updateTransfer(recordID, {
      percent: 100,
      status: "done",
      finishedAt: Date.now(),
      message: note,
      savedPath: savedPath || undefined,
    });
    if (getState().prefs.notifyComplete) {
      toast.update(recordID, {
        title: `Downloaded ${folder.name}`,
        description: note,
        type: "success",
        duration: 8000,
        action: savedPath
          ? { label: "Share", onAction: () => void sharePath(savedPath) }
          : undefined,
      });
    } else {
      toast.dismiss(recordID);
    }
  } catch (err) {
    const current = findTransfer(recordID);
    if (current?.status === "canceled") {
      toast.dismiss(recordID);
      return;
    }
    const message = errText(err);
    updateTransfer(recordID, {
      status: "error",
      message,
      finishedAt: Date.now(),
    });
    if (getState().prefs.notifyErrors) {
      toast.update(recordID, {
        title: "Download failed",
        description: message,
        type: "error",
        duration: Infinity,
      });
    } else {
      toast.dismiss(recordID);
    }
  }
}

/** Upload a set of local paths to the active drive's current folder. */
export async function uploadPathsAction(paths: string[]): Promise<void> {
  if (!paths || paths.length === 0) return;
  const parentID = currentParentId();
  const channelID = getState().activeChannelId;
  if (channelID <= 0) {
    toast.error("Create or open a drive before uploading");
    return;
  }
  try {
    const result = await api.uploadToDriveFS(paths, paths.map(() => parentID), false);
    if (!result.result.ok) throw new Error(opMessage(result.result));
    if (result.failures && result.failures.length > 0) {
      const failure = result.failures[0];
      toast.error("Some files could not be uploaded", {
        description: errText(failure.message || failure.code),
      });
    }
  } catch (err) {
    toast.error("Upload failed", { description: errText(err) });
  }
  if (getState().activeChannelId === channelID && currentParentId() === parentID) {
    await reloadCurrentFolderQuietly();
  }
  void loadStorageBreakdown();
}

export async function pickAndUpload(): Promise<void> {
  let paths: string[] | null;
  try {
    paths = await api.selectFiles();
  } catch (err) {
    toast.error("Could not open the picker", { description: errText(err) });
    return;
  }
  if (!paths || paths.length === 0) return;
  await uploadPathsAction(paths);
}

export async function sharePath(path: string): Promise<void> {
  try {
    const result = await api.shareFile(path);
    if (!result.ok) throw new Error(opMessage(result));
  } catch (err) {
    toast.error("Could not share the file", { description: errText(err) });
  }
}

export async function logoutAction(mode: LogoutMode): Promise<void> {
  try {
    await api.logout(mode);
  } catch (err) {
    toast.error("Could not log out", { description: errText(err) });
    return;
  }
  if (mode === "full") {
    try {
      window.localStorage.removeItem("xepdrive.preferences.v1");
      window.localStorage.removeItem("xepdrive.recentFiles");
    } catch {
      // Storage may be unavailable; the backend data is already cleared.
    }
  }
  // A fresh load runs the auth gate again and lands on the phone screen.
  window.location.reload();
}

// --- trash -------------------------------------------------------------------

export async function loadTrash(): Promise<void> {
  const channelID = getState().activeChannelId;
  set({ trashLoading: true, trashError: "" });
  try {
    const entries = await api.listTrash();
    if (getState().activeChannelId !== channelID) {
      set({ trashLoading: false });
      return;
    }
    set({ trash: entries, trashLoading: false });
  } catch (err) {
    if (getState().activeChannelId !== channelID) {
      set({ trashLoading: false });
      return;
    }
    set({ trashLoading: false, trashError: errText(err) });
  }
}

export async function restoreTrashAction(entry: TrashEntry): Promise<boolean> {
  const channelID = getState().activeChannelId;
  if (channelID <= 0) return false;
  try {
    const result = await api.restoreFromTrash(channelID, entry.object_id);
    if (!result.ok) throw new Error(opMessage(result));
    toast.success(`Restored "${entry.name}"`);
    await loadTrash();
    await loadFolder(currentParentId());
    void loadStorageBreakdown();
    return true;
  } catch (err) {
    toast.error("Could not restore the item", { description: errText(err) });
    return false;
  }
}

export async function deleteTrashPermanentlyAction(entry: TrashEntry): Promise<boolean> {
  try {
    const result = await api.deleteFromTrashPermanently(entry.object_id);
    if (!result.ok) throw new Error(opMessage(result));
    toast.success(`Permanently deleted "${entry.name}"`);
    await loadTrash();
    void loadStorageBreakdown();
    return true;
  } catch (err) {
    toast.error("Could not permanently delete the item", { description: errText(err) });
    return false;
  }
}

export async function emptyTrashAction(): Promise<boolean> {
  try {
    const result = await api.emptyTrash();
    if (!result.ok) throw new Error(opMessage(result));
    toast.success("Trash emptied");
    await loadTrash();
    void loadStorageBreakdown();
    return true;
  } catch (err) {
    toast.error("Could not empty the trash", { description: errText(err) });
    return false;
  }
}

// --- transfers ---------------------------------------------------------------

function findTransfer(id: string): TransferRecord | undefined {
  return getState().transfers.find((record) => record.id === id);
}

function upsertTransfer(record: TransferRecord): void {
  const existing = getState().transfers;
  const index = existing.findIndex((item) => item.id === record.id);
  const next =
    index >= 0
      ? existing.map((item) => (item.id === record.id ? { ...item, ...record } : item))
      : [record, ...existing].slice(0, 100);
  set({ transfers: next });
}

function updateTransfer(id: string, patch: Partial<TransferRecord>): void {
  const existing = getState().transfers;
  if (!existing.some((item) => item.id === id)) return;
  set({
    transfers: existing.map((item) => (item.id === id ? { ...item, ...patch } : item)),
  });
}

/** Stop one in-flight upload/download or abandon a saved resumable job. */
export async function cancelTransferAction(id: string): Promise<void> {
  const record = findTransfer(id);
  if (!record || record.status !== "active") return;
  try {
    if (record.jobID) {
      if (record.kind === "upload") {
        const result = await api.cancelResumableUpload(record.jobID);
        if (!result.ok) throw new Error(opMessage(result));
        set({
          resumableUploads: getState().resumableUploads.filter(
            (job) => job.job_id !== record.jobID,
          ),
        });
      } else {
        const channelID = record.channelID ?? getState().activeChannelId;
        const result = await api.discardResumableDownload(channelID, record.jobID);
        if (!result.ok) throw new Error(opMessage(result));
        set({
          resumableDownloads: getState().resumableDownloads.filter(
            (job) => job.job_id !== record.jobID,
          ),
        });
      }
      updateTransfer(id, { status: "canceled", message: "Canceled", finishedAt: Date.now() });
      return;
    }
    if (record.kind === "upload") {
      if (record.uploadID !== undefined) {
        await api.cancelUploadByID(record.uploadID);
      } else {
        await api.cancelUpload();
      }
      updateTransfer(id, {
        status: "canceled",
        message: "Canceled",
        finishedAt: Date.now(),
      });
      toast.dismiss(id);
    } else {
      await api.cancelDownload();
      updateTransfer(id, {
        status: "canceled",
        message: "Canceled",
        finishedAt: Date.now(),
      });
      toast.dismiss(id);
    }
  } catch (err) {
    toast.error("Could not cancel the transfer", { description: errText(err) });
  }
}

export function clearFinishedTransfers(): void {
  set({
    transfers: getState().transfers.filter((record) => record.status === "active"),
  });
}

export async function loadResumableTransfers(): Promise<void> {
  const channelID = getState().activeChannelId;
  set({ resumableLoading: true, resumableError: "" });
  let uploads: ResumableUpload[] = [];
  let downloads: ResumableDownload[] = [];
  const errors: string[] = [];
  try {
    const result = await api.listResumableUploads();
    uploads =
      channelID > 0 ? result.filter((job) => !job.channel_id || job.channel_id === channelID) : result;
  } catch (err) {
    errors.push(`Uploads: ${errText(err)}`);
  }
  if (channelID > 0) {
    try {
      const result = await api.listResumableDownloads(channelID);
      if (result.result.ok) {
        downloads = result.jobs ?? [];
      } else {
        errors.push(`Downloads: ${opErrText(result.result) || "Could not load saved downloads."}`);
      }
    } catch (err) {
      errors.push(`Downloads: ${errText(err)}`);
    }
  }
  if (getState().activeChannelId !== channelID) {
    set({ resumableLoading: false });
    return;
  }
  set({
    resumableUploads: uploads,
    resumableDownloads: downloads,
    resumableLoading: false,
    resumableError: errors.join(" "),
  });
}

export async function cancelResumableUploadAction(job: ResumableUpload): Promise<void> {
  try {
    const result = await api.cancelResumableUpload(job.job_id);
    if (!result.ok) throw new Error(opMessage(result));
    set({
      resumableUploads: getState().resumableUploads.filter((item) => item.job_id !== job.job_id),
    });
    toast.success("Upload canceled");
  } catch (err) {
    toast.error("Could not cancel the upload", { description: errText(err) });
  }
}

export async function pauseResumableUploadAction(job: ResumableUpload): Promise<void> {
  try {
    const result = await api.pauseResumableUpload(job.job_id);
    if (!result.ok) throw new Error(opMessage(result));
    toast.success("Upload paused");
    await loadResumableTransfers();
  } catch (err) {
    toast.error("Could not pause the upload", { description: errText(err) });
  }
}

export async function resumeResumableUploadAction(job: ResumableUpload): Promise<void> {
  try {
    const result = await api.resumeResumableUpload(job.job_id, "");
    if (!result.result.ok) throw new Error(opMessage(result.result));
    toast.success(`Resumed ${job.name}`);
    await loadResumableTransfers();
    await reloadCurrentFolderQuietly();
    void loadStorageBreakdown();
  } catch (err) {
    toast.error("Could not resume the upload", { description: errText(err) });
  }
}

export async function discardResumableDownloadAction(
  channelID: number,
  jobID: string,
): Promise<void> {
  try {
    const result = await api.discardResumableDownload(channelID, jobID);
    if (!result.ok) throw new Error(opMessage(result));
    set({
      resumableDownloads: getState().resumableDownloads.filter((item) => item.job_id !== jobID),
    });
    toast.success("Download canceled");
  } catch (err) {
    toast.error("Could not cancel the download", { description: errText(err) });
  }
}

export async function pauseResumableDownloadAction(job: ResumableDownload): Promise<void> {
  const channelID = job.channel_id || getState().activeChannelId;
  try {
    const result = await api.pauseResumableDownload(channelID, job.job_id);
    if (!result.ok) throw new Error(opMessage(result));
    toast.success("Download paused");
    await loadResumableTransfers();
  } catch (err) {
    toast.error("Could not pause the download", { description: errText(err) });
  }
}

export async function resumeResumableDownloadAction(job: ResumableDownload): Promise<void> {
  const channelID = job.channel_id || getState().activeChannelId;
  if (channelID <= 0) return;
  const requestID = newRequestID();
  const file: FileMetaData = {
    name: job.name,
    size: job.total_bytes,
    msg_id: job.logical_msg_id,
    parent_id: "",
    upload_time: 0,
    uploader_id: 0,
  };
  await runDownload({
    channelID,
    name: job.name,
    requestID,
    jobID: job.job_id,
    file,
    run: () => api.resumeDownload(channelID, job.job_id, requestID),
  });
}

/** Retry a failed download from Home's Transfers section, when we have a file ref. */
export async function retryTransferAction(record: TransferRecord): Promise<void> {
  if (record.status !== "error") return;
  if (record.kind === "download" && record.retryFile) {
    await downloadFileAction(record.retryFile, record.channelID ?? getState().activeChannelId);
    return;
  }
  toast.info("Start this upload again from Home to retry it", {
    description: "Non-resumable uploads do not keep a reusable local copy.",
  });
}

// --- event stream --------------------------------------------------------------

export function connectAppEvents(): () => void {
  const disconnectors = [
    onRuntimeEvent("login-success", () => {
      void prepareAndContinue();
    }),
    onRuntimeEvent("login-password-required", () => {
      set({ view: "auth", authStep: "password", authError: "" });
    }),
    // The backend keeps the attempt alive: keep the entered code visible so
    // the user can correct it without requesting another code.
    onRuntimeEvent("login-code-invalid", () => {
      set({
        view: "auth",
        authStep: "code",
        authError: "That code was incorrect. Check the Telegram message and try again.",
      });
    }),
    onRuntimeEvent("login-error", (message) => {
      set({ authError: errText(message || "Try again.") });
    }),
    onRuntimeEvent("gothint", (hint) => {
      set({ authHint: normalizeHint(hint) });
    }),

    onRuntimeEvent("upload_start", (id, name) => {
      const key = `upload-${String(id)}`;
      const uploadID = Number(id);
      upsertTransfer({
        id: key,
        kind: "upload",
        name: String(name ?? "file"),
        percent: 0,
        status: "active",
        message: "",
        startedAt: Date.now(),
        finishedAt: 0,
        channelID: getState().activeChannelId,
        uploadID: Number.isFinite(uploadID) ? uploadID : undefined,
      });
      toast.loading(`Uploading ${String(name ?? "file")}`, {
        id: key,
        duration: Infinity,
      });
    }),
    onRuntimeEvent("upload_progress", (id, percent) => {
      const key = `upload-${String(id)}`;
      if (!findTransfer(key)) return;
      const value = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
      updateTransfer(key, { percent: value });
      toast.update(key, {
        description: `${value}%`,
      });
    }),
    onRuntimeEvent("upload_accepted", (id) => {
      const key = `upload-${String(id)}`;
      if (!findTransfer(key)) return;
      updateTransfer(key, { percent: 100, message: "Saving to drive index…" });
      toast.update(key, { description: "Saving to drive index…" });
    }),
    onRuntimeEvent("upload_complete", (id, name) => {
      const key = `upload-${String(id)}`;
      updateTransfer(key, {
        percent: 100,
        status: "done",
        finishedAt: Date.now(),
      });
      if (getState().prefs.notifyComplete) {
        toast.update(key, {
          title: `Uploaded ${String(name ?? "file")}`,
          description: "",
          type: "success",
          duration: 4000,
        });
      } else {
        toast.dismiss(key);
      }
      void reloadCurrentFolderQuietly();
      void loadStorageBreakdown();
    }),
    onRuntimeEvent("upload_error", (id, name, message) => {
      const key = `upload-${String(id)}`;
      const current = findTransfer(key);
      if (current?.status === "canceled") {
        toast.dismiss(key);
        return;
      }
      const friendly = errText(message || "Upload failed");
      updateTransfer(key, {
        status: "error",
        message: friendly,
        finishedAt: Date.now(),
      });
      if (getState().prefs.notifyErrors) {
        toast.update(key, {
          title: `Upload failed: ${String(name ?? "file")}`,
          description: friendly,
          type: "error",
          duration: Infinity,
        });
      } else {
        toast.dismiss(key);
      }
    }),
    onRuntimeEvent("download_progress", (percent, requestId) => {
      const value = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
      const key = `dl-${String(requestId)}`;
      const current = findTransfer(key);
      if (!current || current.status !== "active") return;
      updateTransfer(key, { percent: value });
      toast.update(key, {
        description: `${value}%`,
      });
    }),
    onRuntimeEvent("resumable_upload_changed", (updated) => {
      const job = updated as ResumableUpload | null | undefined;
      if (!job || typeof job !== "object" || !job.job_id) return;
      const activeChannelId = getState().activeChannelId;
      if (job.channel_id && activeChannelId > 0 && job.channel_id !== activeChannelId) return;
      const existing = getState().resumableUploads;
      const found = existing.some((item) => item.job_id === job.job_id);
      set({
        resumableUploads: found
          ? existing.map((item) => (item.job_id === job.job_id ? { ...item, ...job } : item))
          : [job, ...existing],
      });
    }),
    onRuntimeEvent("download_resume_progress", (jobID, verified, total) => {
      const key = String(jobID ?? "");
      if (!key) return;
      const verifiedBytes = Math.max(0, Number(verified) || 0);
      const totalBytes = Math.max(0, Number(total) || 0);
      const percent =
        totalBytes > 0 ? Math.max(0, Math.min(100, Math.round((verifiedBytes / totalBytes) * 100))) : 0;
      const active = getState().transfers.find(
        (record) => record.status === "active" && record.jobID === key,
      );
      if (active) {
        updateTransfer(active.id, { percent });
        toast.update(active.id, { description: `${percent}%` });
      }
      const jobs = getState().resumableDownloads;
      if (jobs.some((job) => job.job_id === key)) {
        set({
          resumableDownloads: jobs.map((job) =>
            job.job_id === key
              ? {
                  ...job,
                  verified_bytes: Math.min(verifiedBytes, job.total_bytes || totalBytes || verifiedBytes),
                }
              : job,
          ),
        });
      }
    }),
  ];
  let connected = true;
  return () => {
    if (!connected) return;
    connected = false;
    for (const disconnect of disconnectors) disconnect();
  };
}

// Re-export a few helpers that screens used to import from format directly.
export { formatBytes };
