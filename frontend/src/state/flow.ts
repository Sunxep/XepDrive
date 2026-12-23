// Application flow: startup, the auth state machine, drive bring-up and
// management, folder navigation, file actions, transfer tracking and the Wails
// event stream. Screens only call these and read the store; the store only
// changes here.

import { toast } from "@/components/liquid-glass/glass-toast";
import { canSaveToDownloads, saveToDownloads } from "@/lib/android-downloads";
import { interceptBack } from "@/lib/back";
import { api, type LogoutMode } from "@/lib/api";
import { onRuntimeEvent } from "@/lib/events";
import { errText } from "@/lib/format";
import { getState, set, type NavCrumb, type RecentFile, type Tab, type TransferRecord } from "./store";
import type {
  ChannelInfo,
  OperationResult,
  PendingJoinInfo,
  PersonalDriveCandidate,
  ResumableDownloadsResult,
} from "../../bindings/TDrive/internal/app/models";
import type { FileMetaData, Folder } from "../../bindings/TDrive/backend/models";
import type { ResumableUpload } from "../../bindings/TDrive/backend/services/file/models";

function opErrText(result: OperationResult): string {
  return result.error?.message ?? "The operation failed.";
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

// --- startup and auth -------------------------------------------------------

export async function initialize(): Promise<void> {
  set({ view: "splash", fatal: "", recentFiles: loadStoredRecents() });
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
  set({
    view: "dashboard",
    tab: "home",
    nav: [],
    entries: null,
    entriesLoading: false,
    driveError: error,
    driveSetupError: error,
    driveBusy: "",
  });
  const [channels, activeId, userId, storage] = await Promise.all([
    api.listChannels().catch(() => [] as ChannelInfo[]),
    api.activeChannelID().catch(() => 0),
    api.myUserID().catch(() => 0),
    api.getStorageUsed().catch(() => 0),
  ]);
  const activeChannelId = normalizeActiveID(channels, Number(activeId) || 0);
  set({
    channels,
    activeChannelId,
    myUserId: Number(userId) || 0,
    storageUsed: Number(storage) || 0,
  });
  void api.me().then((user) => set({ selfUser: user })).catch(() => {});
  void api.safeAreaInsets().then((insets) => set({ safeArea: insets })).catch(() => {});
  if (activeChannelId > 0) {
    await loadFolder("");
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
  try {
    const [channels, activeId, pending, storage] = await Promise.all([
      api.listChannels(),
      api.activeChannelID(),
      api.listPendingJoins().catch(() => [] as PendingJoinInfo[]),
      api.getStorageUsed().catch(() => getState().storageUsed),
    ]);
    const activeChannelId = normalizeActiveID(channels, Number(activeId) || 0);
    set({
      channels,
      activeChannelId,
      pendingJoins: pending,
      storageUsed: Number(storage) || 0,
      driveError: "",
    });
  } catch (err) {
    set({ driveError: errText(err) });
  }
}

export async function refreshAccount(): Promise<void> {
  const [user, userId, storage] = await Promise.all([
    api.me().catch(() => getState().selfUser),
    api.myUserID().catch(() => getState().myUserId),
    api.getStorageUsed().catch(() => getState().storageUsed),
  ]);
  set({
    selfUser: user ?? getState().selfUser,
    myUserId: Number(userId) || getState().myUserId,
    storageUsed: Number(storage) || 0,
  });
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
  const [channels, activeId, storage] = await Promise.all([
    api.listChannels().catch(() => getState().channels),
    api.activeChannelID().catch(() => 0),
    api.getStorageUsed().catch(() => getState().storageUsed),
  ]);
  const activeChannelId = normalizeActiveID(channels, Number(activeId) || 0);
  set({
    channels,
    activeChannelId,
    storageUsed: Number(storage) || 0,
    tab,
    nav: [],
    entries: null,
    entriesLoading: false,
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
    toast.success(`Using "${candidate.title}"`);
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

export async function createDrive(): Promise<boolean> {
  if (getState().driveBusy) return false;
  set({ driveBusy: "create-personal", driveError: "", driveSetupError: "" });
  let ok = false;
  try {
    await api.createPersonalDrive();
    ok = true;
    toast.success("XepDrive created");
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
      set({ nav: [], entries: null });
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

export async function loadFolder(parentId: string): Promise<void> {
  const channelID = getState().activeChannelId;
  if (channelID <= 0) {
    set({ entries: null, entriesLoading: false });
    return;
  }
  set({ entriesLoading: true });
  try {
    const entries = await api.getFolderContents(parentId);
    // A drive switch while the request was in flight must not paint stale rows.
    if (getState().activeChannelId !== channelID || currentParentId() !== parentId) return;
    set({ entries, entriesLoading: false });
  } catch (err) {
    if (getState().activeChannelId !== channelID) return;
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
  const crumb: NavCrumb = { id: folder.id, name: folder.name };
  set({ nav: [...getState().nav, crumb], entries: null });
  void loadFolder(folder.id);
}

/** index -1 is the drive root; otherwise the crumb at index. */
export function navigateToCrumb(index: number): void {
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
  } catch (err) {
    toast.error("Refresh failed", { description: errText(err) });
  }
}

// --- file actions ------------------------------------------------------------

export async function createFolderAction(name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;
  const { activeChannelId } = getState();
  if (activeChannelId <= 0) return;
  try {
    await api.createFolderForDrive(trimmed, currentParentId(), activeChannelId);
    toast.success(`Created "${trimmed}"`);
    await reloadCurrentFolderQuietly();
  } catch (err) {
    toast.error("Could not create the folder", { description: errText(err) });
  }
}

export async function renameFileAction(msgID: number, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;
  try {
    const result = await api.renameFile(msgID, trimmed);
    if (!result.ok) throw new Error(opErrText(result));
    toast.success("Renamed");
    await reloadCurrentFolderQuietly();
  } catch (err) {
    toast.error("Could not rename the file", { description: errText(err) });
  }
}

export async function renameFolderAction(folderID: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;
  try {
    const result = await api.renameFolder(folderID, trimmed);
    if (!result.ok) throw new Error(opErrText(result));
    toast.success("Renamed");
    await reloadCurrentFolderQuietly();
  } catch (err) {
    toast.error("Could not rename the folder", { description: errText(err) });
  }
}

/** Deletion goes to the drive's trash: undoable there, so no confirmation. */
export async function deleteFileAction(msgID: number, name: string): Promise<void> {
  try {
    const result = await api.deleteFile(msgID);
    if (!result.ok) throw new Error(opErrText(result));
    toast.success(`Moved "${name}" to trash`);
    await reloadCurrentFolderQuietly();
  } catch (err) {
    toast.error("Could not delete the file", { description: errText(err) });
  }
}

export async function deleteFolderAction(folderID: string, name: string): Promise<void> {
  try {
    const result = await api.deleteFolder(folderID);
    if (!result.ok) throw new Error(opErrText(result));
    toast.success(`Moved "${name}" to trash`);
    await reloadCurrentFolderQuietly();
  } catch (err) {
    toast.error("Could not delete the folder", { description: errText(err) });
  }
}

export async function downloadFileAction(file: FileMetaData): Promise<void> {
  const channelID = getState().activeChannelId;
  if (channelID <= 0) return;
  const requestID = newRequestID();
  const recordID = `dl-${requestID}`;
  const startedAt = Date.now();
  upsertTransfer({
    id: recordID,
    kind: "download",
    name: file.name,
    percent: 0,
    status: "active",
    message: "",
    startedAt,
    finishedAt: 0,
    requestID,
    channelID,
  });
  rememberRecentFile(file, channelID);
  toast.loading(`Downloading ${file.name}`, { id: recordID, duration: Infinity });
  try {
    // Drive-filesystem files carry their message id in both id slots.
    const result = await api.downloadFile(channelID, file.msg_id, file.msg_id, requestID);
    if (!result.result.ok) throw new Error(opErrText(result.result));

    // Android writes downloads into the app's private sandbox, which no file
    // manager can browse. Move the finished file into public Downloads before
    // telling the user where it is; keep the sandbox path for Share if the
    // move fails or the bridge is missing.
    let savedPath = result.saved_path;
    let note = "Saved to XepDrive's downloads.";
    if (canSaveToDownloads()) {
      try {
        const location = savedPath ? await saveToDownloads(savedPath, result.job_id) : "";
        if (!location) throw new Error("Downloads did not confirm a save location");
        note = `Saved to ${location}`;
        savedPath = "";
        if (result.job_id) {
          await api.discardResumableDownload(channelID, result.job_id).catch(() => {});
          set({
            resumableDownloads: getState().resumableDownloads.filter(
              (job) => job.job_id !== result.job_id,
            ),
          });
        }
      } catch {
        note = "Saved inside XepDrive, not in Downloads.";
      }
    }

    updateTransfer(recordID, {
      percent: 100,
      status: "done",
      finishedAt: Date.now(),
      message: note,
      savedPath: savedPath || undefined,
    });
    toast.update(recordID, {
      title: `Downloaded ${file.name}`,
      description: note,
      type: "success",
      duration: 8000,
      action: savedPath
        ? { label: "Share", onAction: () => void sharePath(savedPath) }
        : undefined,
    });

  } catch (err) {
    const current = findTransfer(recordID);
    if (current?.status === "canceled") {
      toast.dismiss(recordID);
      return;
    }
    updateTransfer(recordID, {
      status: "error",
      message: errText(err),
      finishedAt: Date.now(),
    });
    toast.update(recordID, {
      title: "Download failed",
      description: errText(err),
      type: "error",
      duration: Infinity,
    });
  }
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
  const parentID = currentParentId();
  const channelID = getState().activeChannelId;
  if (channelID <= 0) return;
  try {
    const result = await api.uploadToDriveFS(paths, paths.map(() => parentID), false);
    // Per-file progress and failures arrive as events; only aggregate
    // rejections land here.
    if (!result.result.ok) throw new Error(opErrText(result.result));
  } catch (err) {
    toast.error("Upload failed", { description: errText(err) });
  }
  if (getState().activeChannelId === channelID && currentParentId() === parentID) {
    await reloadCurrentFolderQuietly();
  }
}

export async function sharePath(path: string): Promise<void> {
  try {
    const result = await api.shareFile(path);
    if (!result.ok) throw new Error(opErrText(result));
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
  // A fresh load runs the auth gate again and lands on the phone screen.
  window.location.reload();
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
        if (!result.ok) throw new Error(opErrText(result));
        set({
          resumableUploads: getState().resumableUploads.filter(
            (job) => job.job_id !== record.jobID,
          ),
        });
      } else {
        const channelID = record.channelID ?? getState().activeChannelId;
        const result = await api.discardResumableDownload(channelID, record.jobID);
        if (!result.ok) throw new Error(opErrText(result));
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
  set({ resumableLoading: true });
  try {
    const [uploads, downloads] = await Promise.all([
      api
        .listResumableUploads()
        .catch(() => [] as ResumableUpload[])
        .then((list) =>
          channelID > 0
            ? list.filter((job) => !job.channel_id || job.channel_id === channelID)
            : list,
        ),
      channelID > 0
        ? api
            .listResumableDownloads(channelID)
            .catch(
              (): ResumableDownloadsResult => ({
                result: { ok: false },
                jobs: [],
              }),
            )
            .then((result) => (result.result.ok ? (result.jobs ?? []) : []))
        : Promise.resolve([]),
    ]);
    if (getState().activeChannelId !== channelID) return;
    set({
      resumableUploads: uploads,
      resumableDownloads: downloads,
      resumableLoading: false,
    });
  } catch {
    set({ resumableLoading: false });
  }
}

export async function cancelResumableUploadAction(job: ResumableUpload): Promise<void> {
  try {
    const result = await api.cancelResumableUpload(job.job_id);
    if (!result.ok) throw new Error(opErrText(result));
    set({
      resumableUploads: getState().resumableUploads.filter((item) => item.job_id !== job.job_id),
    });
    toast.success("Upload canceled");
  } catch (err) {
    toast.error("Could not cancel the upload", { description: errText(err) });
  }
}

export async function discardResumableDownloadAction(
  channelID: number,
  jobID: string,
): Promise<void> {
  try {
    const result = await api.discardResumableDownload(channelID, jobID);
    if (!result.ok) throw new Error(opErrText(result));
    set({
      resumableDownloads: getState().resumableDownloads.filter((item) => item.job_id !== jobID),
    });
    toast.success("Download discarded");
  } catch (err) {
    toast.error("Could not cancel the download", { description: errText(err) });
  }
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
      const value = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
      updateTransfer(`upload-${String(id)}`, { percent: value });
      toast.update(`upload-${String(id)}`, {
        description: `${value}%`,
      });
    }),
    onRuntimeEvent("upload_complete", (id, name) => {
      const key = `upload-${String(id)}`;
      updateTransfer(key, {
        percent: 100,
        status: "done",
        finishedAt: Date.now(),
      });
      toast.update(key, {
        title: `Uploaded ${String(name ?? "file")}`,
        description: "",
        type: "success",
        duration: 4000,
      });
      void reloadCurrentFolderQuietly();
    }),
    onRuntimeEvent("upload_error", (id, name, message) => {
      const key = `upload-${String(id)}`;
      const current = findTransfer(key);
      if (current?.status === "canceled") {
        toast.dismiss(key);
        return;
      }
      updateTransfer(key, {
        status: "error",
        message: String(message ?? ""),
        finishedAt: Date.now(),
      });
      toast.update(key, {
        title: `Upload failed: ${String(name ?? "file")}`,
        description: String(message ?? ""),
        type: "error",
        duration: Infinity,
      });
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
  ];
  let connected = true;
  return () => {
    if (!connected) return;
    connected = false;
    for (const disconnect of disconnectors) disconnect();
  };
}
