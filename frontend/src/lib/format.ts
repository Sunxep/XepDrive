// Small display helpers shared across screens.

import type { OperationResult } from "../../bindings/TDrive/internal/app/models";

export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "—";
  if (n < 1024) return `${n} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = n / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const rounded = value.toFixed(1).replace(/\.0$/, "");
  return `${rounded} ${units[unit]}`;
}

/** Telegram timestamps are seconds since the epoch. */
export function formatWhen(unixSeconds: number): string {
  if (!Number.isFinite(unixSeconds) || unixSeconds <= 0) return "";
  const date = new Date(unixSeconds * 1000);
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatDateTime(unixSeconds: number): string {
  if (!Number.isFinite(unixSeconds) || unixSeconds <= 0) return "—";
  return new Date(unixSeconds * 1000).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Millisecond timestamps (trash entries) formatted for display. */
export function formatMillis(millis: number): string {
  if (!Number.isFinite(millis) || millis <= 0) return "—";
  return new Date(millis).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function retrySeconds(text: string): number | null {
  const flood = text.match(/(?:flood[_\s-]*wait|FLOOD_WAIT)[^\d]*(\d+)\s*(s|sec|secs|seconds?)?/i);
  if (flood) {
    const n = Number(flood[1]);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  const wait = text.match(/wait\s+(?:of\s+)?(\d+)\s*(s|sec|secs|seconds?)/i);
  if (wait) {
    const n = Number(wait[1]);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return null;
}

/** Translate raw backend/Telegram failures into plain language. */
export function friendlyErrorMessage(raw: string): string {
  const text = raw.trim();
  if (!text) return "Something went wrong.";
  const seconds = retrySeconds(text);
  if (seconds !== null) {
    return seconds <= 1
      ? "Telegram asked XepDrive to slow down. Try again in a second."
      : `Telegram rate limit reached. Try again in ${seconds} seconds.`;
  }
  if (/timed?\s*out|deadline exceeded|i\/o timeout/i.test(text)) {
    return "The request timed out. Check your internet connection and try again.";
  }
  if (
    /no such host|network is unreachable|connection refused|connection reset|dial tcp|network unavailable|primary network|offline/i.test(
      text,
    )
  ) {
    return "Connection unavailable. Check your internet connection and try again.";
  }
  if (/AUTH_KEY|SESSION_REVOKED|SESSION_EXPIRED|not authorized|session expired/i.test(text)) {
    return "Your Telegram session is no longer valid. Log out and sign in again.";
  }
  if (/PHONE_CODE_INVALID|PHONE_CODE_EXPIRED|CODE_INVALID/i.test(text)) {
    return "That login code was incorrect or expired. Check Telegram and try again.";
  }
  if (/PASSWORD_HASH_INVALID/i.test(text)) {
    return "That Telegram password is incorrect.";
  }
  if (/PHONE_NUMBER_INVALID/i.test(text)) {
    return "Enter a valid phone number with its country code.";
  }
  if (/already exists|duplicate|name conflict/i.test(text)) {
    return "An item with that name already exists in this folder.";
  }
  if (/not found|no rows|deleted or not found|message deleted|does not exist/i.test(text)) {
    return "This item no longer exists in the drive.";
  }
  if (/permission|forbidden|not enough rights|CHAT_ADMIN_REQUIRED/i.test(text)) {
    return "You don't have permission to do that in this drive.";
  }
  if (/disk|no space|ENOSPC|insufficient storage|free space/i.test(text)) {
    return "There isn't enough free space on this device.";
  }
  if (/encryption password|password required|locked/i.test(text)) {
    return "This content is encrypted. Unlock your XepDrive encryption first.";
  }
  if (/invalid encryption|wrong password/i.test(text)) {
    return "That encryption password is incorrect.";
  }
  if (/file too large|too large|FILE_PARTS_INVALID/i.test(text)) {
    return "This file is too large for Telegram to store.";
  }
  return text;
}

/**
 * Wails rejects bindings with a plain string as often as an Error. Keep the
 * raw technical detail in the console for diagnostics, but show understandable
 * text to the user.
 */
export function errText(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? "").trim();
  if (!raw) return "Something went wrong.";
  console.warn("[XepDrive operation]", raw);
  return friendlyErrorMessage(raw);
}

/** Readable failure text for an OperationResult, branching on stable codes. */
export function opErrText(result: OperationResult | null | undefined): string {
  if (!result || result.ok) return "";
  const code = result.error?.code ?? "";
  const message = result.error?.message ?? "";
  switch (code) {
    case "backend_unavailable":
      return "XepDrive is still starting. Try again in a moment.";
    case "encryption_password_required":
      return "This content is encrypted. Unlock your XepDrive encryption first.";
    case "invalid_encryption_password":
      return "That encryption password is incorrect.";
    case "encryption_password_already_set":
      return "An encryption password is already set for this XepDrive.";
    case "encryption_policy_unavailable":
      return "Encryption settings are not available for this drive.";
    case "canceled":
      return "The operation was canceled.";
    case "deadline_exceeded":
      return "The request timed out. Check your connection and try again.";
    case "not_found":
      return "This item no longer exists in the drive.";
    case "permission_denied":
      return "You don't have permission to do that.";
    case "already_exists":
      return "An item with that name already exists in this folder.";
    case "insufficient_storage":
      return "There isn't enough free space on this device.";
    case "network_unavailable":
      return "Connection unavailable. Check your internet connection and try again.";
    case "file_too_large":
      return "This file is too large for Telegram to store.";
    default:
      return errText(message || "The operation failed.");
  }
}
