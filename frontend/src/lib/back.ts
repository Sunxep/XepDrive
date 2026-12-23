// In-app back stack. Dialogs and sheets register a handler while they are open;
// the Android shell calls window.__tdriveHandleBack() (see MainActivity.java)
// and gets `true` when the page consumed the back press.

import { useEffect, useRef } from "react";

export type BackHandler = () => boolean;

const stack: BackHandler[] = [];

export function registerBackHandler(handler: BackHandler): () => void {
  stack.push(handler);
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    const index = stack.lastIndexOf(handler);
    if (index >= 0) stack.splice(index, 1);
  };
}

/** Run the topmost open overlay. Returns true when something consumed the press. */
export function interceptBack(): boolean {
  for (let i = stack.length - 1; i >= 0; i -= 1) {
    try {
      if (stack[i]()) return true;
    } catch {
      // A broken overlay handler must not trap the back button.
    }
  }
  return false;
}

/** Close an open dialog when the Android back button is pressed. */
export function useBackHandler(active: boolean, handler: BackHandler): void {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!active) return;
    return registerBackHandler(() => ref.current());
  }, [active]);
}
