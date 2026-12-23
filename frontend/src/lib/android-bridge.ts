// Calls the Android host's JavaScript bridge methods (for example
// `saveToDownloads`), which live on `window.wails` and answer asynchronously
// through `window._wailsAndroidCallback`. The callback chains onto whatever
// Wails installed instead of replacing it, so other bridge calls keep working.

type CallbackTable = Record<string, (result: string | null, error: string | null) => void>;

interface BridgeWindow {
  wails?: Record<string, unknown>;
  _wailsAndroidCallback?: (id: string, result: string | null, error: string | null) => void;
  _tdriveBridgeCallbacks?: CallbackTable;
}

/** Whether the host exposes a given bridge method at all. */
export function hasBridgeMethod(name: string): boolean {
  if (typeof window === "undefined") return false;
  return typeof (window as BridgeWindow).wails?.[name] === "function";
}

function registerCallback(
  id: string,
  resolve: (result: string) => void,
  reject: (error: Error) => void,
): void {
  const host = window as BridgeWindow;
  const table: CallbackTable = host._tdriveBridgeCallbacks ?? {};
  host._tdriveBridgeCallbacks = table;
  table[id] = (result, error) => {
    delete table[id];
    if (error) reject(new Error(error));
    else resolve(result ?? "");
  };

  const chained = host._wailsAndroidCallback as
    | ((callbackId: string, result: string | null, error: string | null) => void) & {
        tdriveChained?: boolean;
      }
    | undefined;
  if (!chained || !chained.tdriveChained) {
    const previous = host._wailsAndroidCallback;
    const next = (callbackId: string, result: string | null, error: string | null) => {
      const mine = host._tdriveBridgeCallbacks?.[callbackId];
      if (mine) {
        mine(result, error);
        return;
      }
      previous?.(callbackId, result, error);
    };
    (next as { tdriveChained?: boolean }).tdriveChained = true;
    host._wailsAndroidCallback = next;
  }
}

/** Calls a bridge method, rejecting with `unavailable` where the host has none. */
export function callBridge(name: string, args: string[], unavailable: string): Promise<string> {
  const host = window as BridgeWindow;
  const method = host.wails?.[name];
  if (typeof method !== "function") return Promise.reject(new Error(unavailable));
  const id = `xepdrive:${name}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
  return new Promise<string>((resolve, reject) => {
    registerCallback(id, resolve, reject);
    try {
      (method as (...callArgs: string[]) => void).call(host.wails, id, ...args);
    } catch (cause) {
      delete host._tdriveBridgeCallbacks?.[id];
      reject(cause instanceof Error ? cause : new Error(String(cause)));
    }
  });
}
