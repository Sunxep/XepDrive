import { Events } from "@wailsio/runtime";
import { useEffect, useRef } from "react";

export type Unsubscribe = () => void;

/**
 * Subscribe to one Wails runtime event. The backend emits payloads as an
 * array; it is spread back out to the callback so handlers receive the same
 * argument order the Go side emits.
 */
export function onRuntimeEvent(
  name: string,
  callback: (...args: unknown[]) => void,
): Unsubscribe {
  let unsubscribe: unknown;
  try {
    unsubscribe = Events.On(name, (event) => {
      const data = Array.isArray(event.data)
        ? event.data
        : event.data == null
          ? []
          : [event.data];
      callback(...(data as unknown[]));
    });
  } catch (cause) {
    // Outside a Wails shell (plain browser preview) the event bridge does not
    // exist; the UI keeps working without live updates.
    console.warn(`Events.On(${name}) failed:`, cause);
    return () => {};
  }
  if (typeof unsubscribe !== "function") return () => {};
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    (unsubscribe as () => void)();
  };
}

/**
 * Subscribe for the lifetime of a component. The handler ref keeps the latest
 * closure values without resubscribing on every render.
 */
export function useWailsEvent(
  name: string,
  handler: (...args: unknown[]) => void,
): void {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => onRuntimeEvent(name, (...args) => ref.current(...args)), [name]);
}
