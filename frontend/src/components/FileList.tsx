import type { ComponentProps } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Delete02Icon,
  Download01Icon,
  Edit01Icon,
  File01Icon,
  FileArchiveIcon,
  Folder01Icon,
  FolderOpenIcon,
  Image01Icon,
  MoreHorizontalIcon,
  Music01Icon,
  TextIcon,
  Video01Icon,
} from "@hugeicons/core-free-icons";
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuTrigger,
} from "@/components/liquid-glass/glass-dropdown-menu";
import { formatBytes, formatWhen } from "@/lib/format";
import type { FileMetaData, Folder } from "../../bindings/TDrive/backend/models";

type IconType = ComponentProps<typeof HugeiconsIcon>["icon"];

const IMAGE_EXT = new Set(["jpg", "jpeg", "png", "gif", "webp", "heic", "heif", "avif", "bmp", "svg"]);
const VIDEO_EXT = new Set(["mp4", "mkv", "mov", "avi", "webm", "m4v", "3gp", "ts"]);
const AUDIO_EXT = new Set(["mp3", "m4a", "m4b", "flac", "wav", "ogg", "opus", "aac", "wma"]);
const ARCHIVE_EXT = new Set(["zip", "rar", "7z", "tar", "gz", "tgz", "bz2", "xz", "iso"]);
const TEXT_EXT = new Set(["txt", "md", "json", "csv", "log", "xml", "yml", "yaml", "ini", "srt"]);

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

function fileVisual(name: string): { icon: IconType; tone: string; label: string } {
  const ext = extensionOf(name);
  const label = ext ? ext.toUpperCase() : "FILE";
  if (IMAGE_EXT.has(ext)) return { icon: Image01Icon, tone: "text-sky-300", label };
  if (VIDEO_EXT.has(ext)) return { icon: Video01Icon, tone: "text-indigo-300", label };
  if (AUDIO_EXT.has(ext)) return { icon: Music01Icon, tone: "text-teal-300", label };
  if (ARCHIVE_EXT.has(ext)) return { icon: FileArchiveIcon, tone: "text-amber-300", label };
  if (TEXT_EXT.has(ext) || ext === "pdf") return { icon: TextIcon, tone: "text-cyan-300", label };
  return { icon: File01Icon, tone: "text-white/65", label };
}

function fileMeta(file: FileMetaData): string {
  const { label } = fileVisual(file.name);
  const parts = [label, formatBytes(file.size)];
  const when = formatWhen(file.upload_time);
  if (when) parts.push(when);
  return parts.join(" · ");
}

export type FileListProps = {
  folders: Folder[];
  files: FileMetaData[];
  loading: boolean;
  query: string;
  emptyTitle: string;
  emptyHint: string;
  onOpenFolder: (folder: Folder) => void;
  onDownloadFile: (file: FileMetaData) => void;
  onRenameFolder: (folder: Folder) => void;
  onRenameFile: (file: FileMetaData) => void;
  onDeleteFolder: (folder: Folder) => void;
  onDeleteFile: (file: FileMetaData) => void;
};

function IconTile({ icon, tone }: { icon: IconType; tone: string }) {
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
      <HugeiconsIcon icon={icon} className={`size-5 ${tone}`} />
    </span>
  );
}

function RowMenu({
  name,
  isFile,
  onDownload,
  onRename,
  onDelete,
}: {
  name: string;
  isFile: boolean;
  onDownload?: () => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  return (
    <GlassDropdownMenu>
      <GlassDropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Actions for ${name}`}
          className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/45 outline-none transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:ring-2 focus-visible:ring-sky-400/70"
        >
          <HugeiconsIcon icon={MoreHorizontalIcon} className="size-5" />
        </button>
      </GlassDropdownMenuTrigger>
      <GlassDropdownMenuContent align="end">
        {isFile && onDownload && (
          <GlassDropdownMenuItem onSelect={onDownload}>
            <HugeiconsIcon icon={Download01Icon} />
            Download
          </GlassDropdownMenuItem>
        )}
        <GlassDropdownMenuItem onSelect={onRename}>
          <HugeiconsIcon icon={Edit01Icon} />
          Rename
        </GlassDropdownMenuItem>
        <GlassDropdownMenuItem destructive onSelect={onDelete}>
          <HugeiconsIcon icon={Delete02Icon} />
          Delete
        </GlassDropdownMenuItem>
      </GlassDropdownMenuContent>
    </GlassDropdownMenu>
  );
}

export default function FileList({
  folders,
  files,
  loading,
  query,
  emptyTitle,
  emptyHint,
  onOpenFolder,
  onDownloadFile,
  onRenameFolder,
  onRenameFile,
  onDeleteFolder,
  onDeleteFile,
}: FileListProps) {
  if (loading) {
    return (
      <div className="flex flex-col gap-1 px-1 py-1" aria-busy="true" aria-label="Loading files">
        {[0, 1, 2, 3, 4].map((index) => (
          <div key={index} className="flex animate-pulse items-center gap-3 px-1 py-2.5 motion-reduce:animate-none">
            <span className="size-10 rounded-xl bg-white/[0.05]" />
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <span className="h-3.5 w-2/3 rounded bg-white/[0.06]" />
              <span className="h-3 w-1/3 rounded bg-white/[0.04]" />
            </span>
          </div>
        ))}
      </div>
    );
  }

  const queryLower = query.trim().toLowerCase();
  const sortedFolders = folders
    .filter((folder) => !queryLower || folder.name.toLowerCase().includes(queryLower))
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name));
  const sortedFiles = files
    .filter((file) => !queryLower || file.name.toLowerCase().includes(queryLower))
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name));

  const total = sortedFolders.length + sortedFiles.length;

  if (total === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
        <div className="flex size-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.035]">
          <HugeiconsIcon
            icon={queryLower ? FolderOpenIcon : Folder01Icon}
            className="size-6 text-white/40"
          />
        </div>
        <p className="text-sm font-medium text-white/70">
          {queryLower ? "No matching files" : emptyTitle}
        </p>
        <p className="max-w-xs text-xs leading-relaxed text-white/40">
          {queryLower ? "Try a different name." : emptyHint}
        </p>
      </div>
    );
  }

  return (
    <ul className="flex flex-col">
      {sortedFolders.map((folder) => (
        <li key={`folder-${folder.id}`} className="flex items-center gap-1 border-b border-white/[0.06] last:border-b-0">
          <button
            type="button"
            onClick={() => onOpenFolder(folder)}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl px-1 py-2.5 text-left outline-none transition-colors hover:bg-white/[0.035] focus-visible:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-sky-400/60 active:bg-white/[0.06]"
          >
            <IconTile icon={Folder01Icon} tone="text-sky-300" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-medium text-white/95">
                {folder.name}
              </span>
              <span className="mt-0.5 block truncate text-[12.5px] text-white/45">Folder</span>
            </span>
          </button>
          <RowMenu
            name={folder.name}
            isFile={false}
            onRename={() => onRenameFolder(folder)}
            onDelete={() => onDeleteFolder(folder)}
          />
        </li>
      ))}
      {sortedFiles.map((file) => {
        const visual = fileVisual(file.name);
        return (
          <li key={`file-${file.msg_id}`} className="flex items-center gap-1 border-b border-white/[0.06] last:border-b-0">
            <button
              type="button"
              onClick={() => onDownloadFile(file)}
              aria-label={`Download ${file.name}`}
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl px-1 py-2.5 text-left outline-none transition-colors hover:bg-white/[0.035] focus-visible:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-sky-400/60 active:bg-white/[0.06]"
            >
              <IconTile icon={visual.icon} tone={visual.tone} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium text-white/95">
                  {file.name}
                </span>
                <span className="mt-0.5 block truncate text-[12.5px] text-white/45">
                  {fileMeta(file)}
                </span>
              </span>
            </button>
            <button
              type="button"
              aria-label={`Download ${file.name}`}
              onClick={() => onDownloadFile(file)}
              className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/45 outline-none transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:ring-2 focus-visible:ring-sky-400/70"
            >
              <HugeiconsIcon icon={Download01Icon} className="size-[19px]" />
            </button>
            <RowMenu
              name={file.name}
              isFile
              onDownload={() => onDownloadFile(file)}
              onRename={() => onRenameFile(file)}
              onDelete={() => onDeleteFile(file)}
            />
          </li>
        );
      })}
    </ul>
  );
}
