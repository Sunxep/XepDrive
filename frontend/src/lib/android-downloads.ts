// Moves a finished Android download out of the app's private sandbox and into
// the phone's public Downloads collection through the host bridge. Until this
// runs the file is unreachable from any file manager on Android 11+.

import { callBridge, hasBridgeMethod } from "./android-bridge";

/** Whether this build can move a download into public storage. */
export function canSaveToDownloads(): boolean {
  return hasBridgeMethod("saveToDownloads");
}

/**
 * Moves the file at a sandbox path into public Downloads and resolves with
 * where it landed (for example "Download/plan.pdf"). Resolves with "" when the
 * host could not report a destination.
 */
export async function saveToDownloads(path: string, jobId?: string): Promise<string> {
  if (!path) return "";
  const raw = await callBridge(
    "saveToDownloads",
    [JSON.stringify(jobId ? { path, jobID: jobId } : { path })],
    "This build cannot save to Downloads.",
  );
  if (!raw) return "";
  const parsed = JSON.parse(raw) as { location?: unknown };
  return String(parsed.location ?? "");
}
