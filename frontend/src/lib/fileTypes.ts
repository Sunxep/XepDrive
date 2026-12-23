// Small helpers for file classification, sorting and formatting.

import type { ComponentProps } from "react";
import {
  File01Icon,
  FileArchiveIcon,
  Folder01Icon,
  Image01Icon,
  Music01Icon,
  Pdf01Icon,
  TextIcon,
  Video01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { formatBytes, formatWhen } from "@/lib/format";
import type { FileMetaData } from "../../bindings/TDrive/backend/models";
import type { SortDirection, SortKey } from "@/lib/preferences";

export type IconType = ComponentProps<typeof HugeiconsIcon>["icon"];
export type FileCategory = "image" | "video" | "audio" | "archive" | "pdf" | "text" | "other";

const IMAGE_EXT = new Set(["jpg", "jpeg", "png", "gif", "webp", "heic", "heif", "avif", "bmp", "svg"]);
const VIDEO_EXT = new Set(["mp4", "mkv", "mov", "avi", "webm", "m4v", "3gp", "ts"]);
const AUDIO_EXT = new Set(["mp3", "m4a", "m4b", "flac", "wav", "ogg", "opus", "aac", "wma"]);
const ARCHIVE_EXT = new Set(["zip", "rar", "7z", "tar", "gz", "tgz", "bz2", "xz", "iso"]);
const TEXT_EXT = new Set(["txt", "md", "json", "csv", "log", "xml", "yml", "yaml", "ini", "srt"]);

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

export function categoryOf(name: string): FileCategory {
  const ext = extensionOf(name);
  if (IMAGE_EXT.has(ext)) return "image";
  if (VIDEO_EXT.has(ext)) return "video";
  if (AUDIO_EXT.has(ext)) return "audio";
  if (ARCHIVE_EXT.has(ext)) return "archive";
  if (ext === "pdf") return "pdf";
  if (TEXT_EXT.has(ext)) return "text";
  return "other";
}

export function fileVisual(name: string): { icon: IconType; label: string; category: FileCategory } {
  const category = categoryOf(name);
  const ext = extensionOf(name);
  const label = ext ? ext.toUpperCase() : "FILE";
  switch (category) {
    case "image":
      return { icon: Image01Icon, label, category };
    case "video":
      return { icon: Video01Icon, label, category };
    case "audio":
      return { icon: Music01Icon, label, category };
    case "archive":
      return { icon: FileArchiveIcon, label, category };
    case "pdf":
      return { icon: Pdf01Icon, label, category };
    case "text":
      return { icon: TextIcon, label, category };
    default:
      return { icon: File01Icon, label, category };
  }
}

export function fileMeta(file: FileMetaData): string {
  const { label } = fileVisual(file.name);
  const parts = [label, formatBytes(file.size)];
  const when = formatWhen(file.upload_time);
  if (when) parts.push(when);
  return parts.join(" · ");
}

export function fileTypeLabel(name: string): string {
  const category = categoryOf(name);
  switch (category) {
    case "image":
      return "Image";
    case "video":
      return "Video";
    case "audio":
      return "Audio";
    case "archive":
      return "Archive";
    case "pdf":
      return "PDF document";
    case "text":
      return "Text file";
    default: {
      const ext = extensionOf(name);
      return ext ? `${ext.toUpperCase()} file` : "File";
    }
  }
}

export function folderIcon(): IconType {
  return Folder01Icon;
}

export function sortFiles(
  files: FileMetaData[],
  key: SortKey,
  direction: SortDirection,
): FileMetaData[] {
  const sign = direction === "asc" ? 1 : -1;
  return files.slice().sort((a, b) => {
    let cmp = 0;
    switch (key) {
      case "size":
        cmp = (a.size || 0) - (b.size || 0);
        break;
      case "upload":
      case "modified":
        // The projection stores upload_time; it is the only timestamp the
        // backend exposes for a file, so both date sorts use it honestly.
        cmp = (a.upload_time || 0) - (b.upload_time || 0);
        break;
      case "type": {
        const ac = categoryOf(a.name) + ":" + extensionOf(a.name);
        const bc = categoryOf(b.name) + ":" + extensionOf(b.name);
        cmp = ac.localeCompare(bc);
        break;
      }
      case "name":
      default:
        cmp = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
        break;
    }
    if (cmp === 0) {
      cmp = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
    }
    return cmp * sign;
  });
}
