// Android reports window insets in device pixels; the UI uses CSS pixels.
// iOS reports points (CSS px). Desktop returns zeros.
import { System } from "@wailsio/runtime";
import type { SafeAreaInsets } from "../../bindings/TDrive/internal/app/models";

export function normalizeSafeAreaInsets(insets: SafeAreaInsets): SafeAreaInsets {
  if (typeof window === "undefined" || !System.IsAndroid()) return insets;
  const scale = window.devicePixelRatio || 1;
  if (scale <= 0) return insets;
  return {
    top: insets.top / scale,
    bottom: insets.bottom / scale,
    left: insets.left / scale,
    right: insets.right / scale,
  };
}
