// Application flow: startup, the auth state machine, drive bring-up, folder
// navigation and every file action — plus the Wails event stream that carries
// login results and transfer progress. Screens only call these and read the
// store; the store only changes here.

import { toast } from "@/components/liquid-glass/glass-toast";
import { api, type LogoutMode } from "@/lib/api";
import { onRuntimeEvent } from "@/lib/events";
import { errText } from "@/lib/format";
import { getState, set, type NavCrumb } from "./store";
import type { ChannelInfo, OperationResult } from "../../bindings/TDrive/internal/app/models";
import type { FileMetaData, Folder } from "../../bindings/TDrive/backend/models";

function opErrText(result: OperationResult): string {
  return result.error?.message ?? "The operation failed.";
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

// --- startup and auth -------------------------------------------------------

export async function initialize(): Promise<void> {
  set({ view: "splash", fatal: "" });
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

export async function prepareAndContinue(): Promise<void> {
  try {
    const setup = await api.preparePersonalDrive();
    if (setup.status === "ready") {
      await openDashboard();
      return;
    }
    if (setup.status === "selection_required") {
      set({ view: "drive-setup", driveSetupError: "" });
      try {
        const candidates = await api.discoverPersonalDrives();
        set({ driveCandidates: candidates });
      } catch (err) {
        set({ driveSetupError: errText(err) });
      }
      return;
    }
    set({
      view: "fatal",
      fatal: `XepDrive could not prepare your personal drive (unexpected status "${setup.status}").`,
    });
  } catch (err) {
    // A saved drive could not be opened: offer the recovery screen with the
    // real cause instead of a dead end.
    set({ view: "drive-setup", driveSetupError: errText(err) });
  }
}

export async function selectDrive(channelID: string): Promise<void> {
  try {
    await api.selectPersonalDrive(channelID);
  } catch (err) {
    set({ driveSetupError: errText(err) });
    return;
  }
  await openDashboard();
}

export async function createDrive(): Promise<void> {
  try {
    await api.createPersonalDrive();
  } catch (err) {
    set({ driveSetupError: errText(err) });
    return;
  }
  await openDashboard();
}

// --- dashboard ---------------------------------------------------------------

export async function openDashboard(): Promise<void> {
  set({ view: "dashboard", nav: [], entries: null, driveSetupError: "" });
  const [channels, activeId, userId] = await Promise.all([
    api.listChannels().catch(() => [] as ChannelInfo[]),
    api.activeChannelID().catch(() => 0),
    api.myUserID().catch(() => 0),
  ]);
  set({
    channels,
    activeChannelId: Number(activeId) || 0,
    myUserId: Number(userId) || 0,
  });
  void api.me().then((user) => set({ selfUser: user })).catch(() => {});
  void api.getStorageUsed().then((n) => set({ storageUsed: Number(n) || 0 })).catch(() => {});
  void api.safeAreaInsets().then((insets) => set({ safeArea: insets })).catch(() => {});
  await loadFolder("");
}

export async function loadFolder(parentId: string): Promise<void> {
  set({ entriesLoading: true });
  try {
    const entries = await api.getFolderContents(parentId);
    set({ entries, entriesLoading: false });
  } catch (err) {
    set({ entriesLoading: false });
    toast.error("Could not open this folder", { description: errText(err) });
  }
}

/** Reload whatever folder is open, ignoring failures (used after events). */
async function reloadCurrentFolderQuietly(): Promise<void> {
  if (getState().view !== "dashboard") return;
  try {
    const entries = await api.getFolderContents(currentParentId());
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
  void loadFolder(index < 0 ? "" : nav[nav.length - 1].id);
}

export async function switchChannel(channelID: number): Promise<void> {
  if (channelID === getState().activeChannelId) return;
  set({ activeChannelId: channelID, nav: [], entries: null });
  await loadFolder("");
}

export async function refreshActive(): Promise<void> {
  const { activeChannelId } = getState();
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
  const requestID = crypto.randomUUID();
  const toastID = `dl-${requestID}`;
  toast.loading(`Downloading ${file.name}`, { id: toastID, duration: Infinity });
  try {
    // Drive-filesystem files carry their message id in both id slots.
    const result = await api.downloadFile(channelID, file.msg_id, file.msg_id, requestID);
    if (!result.result.ok) throw new Error(opErrText(result.result));
    toast.update(toastID, {
      title: `Downloaded ${file.name}`,
      description: "Saved to XepDrive's downloads.",
      type: "success",
      duration: 8000,
      action: { label: "Share", onAction: () => api.shareFile(result.saved_path) },
    });
  } catch (err) {
    toast.update(toastID, {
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
      toast.loading(`Uploading ${String(name ?? "file")}`, {
        id: `upload-${String(id)}`,
        duration: Infinity,
      });
    }),
    onRuntimeEvent("upload_progress", (id, percent) => {
      toast.update(`upload-${String(id)}`, {
        description: `${Math.round(Number(percent) || 0)}%`,
      });
    }),
    onRuntimeEvent("upload_complete", (id, name) => {
      toast.update(`upload-${String(id)}`, {
        title: `Uploaded ${String(name ?? "file")}`,
        description: "",
        type: "success",
        duration: 4000,
      });
      void reloadCurrentFolderQuietly();
    }),
    onRuntimeEvent("upload_error", (id, name, message) => {
      toast.update(`upload-${String(id)}`, {
        title: `Upload failed: ${String(name ?? "file")}`,
        description: String(message ?? ""),
        type: "error",
        duration: Infinity,
      });
    }),
    onRuntimeEvent("download_progress", (percent, requestId) => {
      toast.update(`dl-${String(requestId)}`, {
        description: `${Math.round(Number(percent) || 0)}%`,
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
