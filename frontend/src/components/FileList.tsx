import { HugeiconsIcon } from "@hugeicons/react";
import {
  Delete02Icon,
  Download01Icon,
  Edit01Icon,
  Folder01Icon,
  FolderOpenIcon,
  InformationCircleIcon,
  MoreHorizontalIcon,
  Move01Icon,
  ViewIcon,
} from "@hugeicons/core-free-icons";
import type { ComponentProps } from "react";
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
} from "@/components/liquid-glass/glass-dropdown-menu";
import { fileMeta, fileVisual } from "@/lib/fileTypes";
import type { ViewMode } from "@/lib/preferences";
import type { FileMetaData, Folder } from "../../bindings/TDrive/backend/models";

type IconType = ComponentProps<typeof HugeiconsIcon>["icon"];

export type FileListProps = {
  folders: Folder[];
  files: FileMetaData[];
  loading: boolean;
  viewMode: ViewMode;
  foldersFirst?: boolean;
  emptyTitle: string;
  emptyHint: string;
  onOpenFolder: (folder: Folder) => void;
  onOpenFile: (file: FileMetaData) => void;
  onDownloadFile: (file: FileMetaData) => void;
  onRenameFolder: (folder: Folder) => void;
  onRenameFile: (file: FileMetaData) => void;
  onDeleteFolder: (folder: Folder) => void;
  onDeleteFile: (file: FileMetaData) => void;
  onMoveFolder: (folder: Folder) => void;
  onMoveFile: (file: FileMetaData) => void;
  onDetailsFolder: (folder: Folder) => void;
  onDetailsFile: (file: FileMetaData) => void;
};

function IconTile({ icon, large = false }: { icon: IconType; large?: boolean }) {
  return (
    <span className={`x-icon-tile ${large ? "size-12 rounded-2xl" : "size-10"}`}>
      <HugeiconsIcon icon={icon} className={large ? "size-6" : "size-5"} />
    </span>
  );
}

function ItemMenu({
  name,
  kind,
  canPreview,
  onOpen,
  onPreview,
  onDownload,
  onMove,
  onDetails,
  onRename,
  onDelete,
}: {
  name: string;
  kind: "file" | "folder";
  canPreview: boolean;
  onOpen: () => void;
  onPreview?: () => void;
  onDownload?: () => void;
  onMove: () => void;
  onDetails: () => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  return (
    <GlassDropdownMenu>
      <GlassDropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Actions for ${name}`}
          className="x-menu-btn size-9"
          onClick={(event) => event.stopPropagation()}
        >
          <HugeiconsIcon icon={MoreHorizontalIcon} className="size-5" />
        </button>
      </GlassDropdownMenuTrigger>
      <GlassDropdownMenuContent align="end">
        {kind === "folder" ? (
          <GlassDropdownMenuItem onSelect={onOpen}>
            <HugeiconsIcon icon={FolderOpenIcon} />
            Open
          </GlassDropdownMenuItem>
        ) : (
          canPreview &&
          onPreview && (
            <GlassDropdownMenuItem onSelect={onPreview}>
              <HugeiconsIcon icon={ViewIcon} />
              Preview
            </GlassDropdownMenuItem>
          )
        )}
        {kind === "file" && onDownload && (
          <GlassDropdownMenuItem onSelect={onDownload}>
            <HugeiconsIcon icon={Download01Icon} />
            Download
          </GlassDropdownMenuItem>
        )}
        <GlassDropdownMenuItem onSelect={onMove}>
          <HugeiconsIcon icon={Move01Icon} />
          Move to…
        </GlassDropdownMenuItem>
        <GlassDropdownMenuItem onSelect={onDetails}>
          <HugeiconsIcon icon={InformationCircleIcon} />
          Details
        </GlassDropdownMenuItem>
        <GlassDropdownMenuItem onSelect={onRename}>
          <HugeiconsIcon icon={Edit01Icon} />
          Rename
        </GlassDropdownMenuItem>
        <GlassDropdownMenuSeparator />
        <GlassDropdownMenuItem destructive onSelect={onDelete}>
          <HugeiconsIcon icon={Delete02Icon} />
          Delete
        </GlassDropdownMenuItem>
      </GlassDropdownMenuContent>
    </GlassDropdownMenu>
  );
}

/** Previewable categories handled by FilePreviewDialog. */
export function isPreviewable(name: string): boolean {
  const category = fileVisual(name).category;
  return (
    category === "image" ||
    category === "video" ||
    category === "audio" ||
    category === "pdf" ||
    category === "text"
  );
}

function Skeleton({ viewMode }: { viewMode: ViewMode }) {
  if (viewMode === "grid") {
    return (
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-busy="true" aria-label="Loading files">
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <div key={index} className="x-panel h-[108px] animate-pulse p-3.5 motion-reduce:animate-none">
            <span className="block size-10 rounded-xl bg-[var(--x-panel-strong)]" />
            <span className="mt-3 block h-3 w-2/3 rounded bg-[var(--x-panel-strong)]" />
            <span className="mt-2 block h-2.5 w-1/2 rounded bg-[var(--x-panel)]" />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1 px-1 py-1" aria-busy="true" aria-label="Loading files">
      {[0, 1, 2, 3, 4].map((index) => (
        <div key={index} className="flex animate-pulse items-center gap-3 px-1 py-2.5 motion-reduce:animate-none">
          <span className="size-10 rounded-xl bg-[var(--x-panel-strong)]" />
          <span className="flex min-w-0 flex-1 flex-col gap-2">
            <span className="h-3.5 w-2/3 rounded bg-[var(--x-panel-strong)]" />
            <span className="h-3 w-1/3 rounded bg-[var(--x-panel)]" />
          </span>
        </div>
      ))}
    </div>
  );
}

export default function FileList({
  folders,
  files,
  loading,
  viewMode,
  foldersFirst = true,
  emptyTitle,
  emptyHint,
  onOpenFolder,
  onOpenFile,
  onDownloadFile,
  onRenameFolder,
  onRenameFile,
  onDeleteFolder,
  onDeleteFile,
  onMoveFolder,
  onMoveFile,
  onDetailsFolder,
  onDetailsFile,
}: FileListProps) {
  if (loading) return <Skeleton viewMode={viewMode} />;

  if (folders.length + files.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
        <div className="x-icon-tile size-12 rounded-2xl">
          <HugeiconsIcon icon={FolderOpenIcon} className="size-6" />
        </div>
        <p className="text-sm font-medium text-[var(--x-text)]">{emptyTitle}</p>
        <p className="max-w-xs text-xs leading-relaxed text-[var(--x-muted)]">{emptyHint}</p>
      </div>
    );
  }

  if (viewMode === "grid") {
    const folderCards = folders.map((folder) => (
      <div key={`folder-${folder.id}`} className="x-panel relative flex flex-col p-3">
        <button
          type="button"
          onClick={() => onOpenFolder(folder)}
          className="flex min-w-0 cursor-pointer flex-col items-start gap-3 rounded-xl p-0.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--x-ring)]"
        >
          <span className="flex w-full items-start justify-between gap-2">
            <IconTile icon={Folder01Icon} large />
            <span className="x-chip mt-0.5">Folder</span>
          </span>
          <span className="min-w-0 w-full">
            <span className="block truncate text-[14px] font-medium text-[var(--x-text)]">
              {folder.name}
            </span>
            <span className="mt-0.5 block truncate text-xs text-[var(--x-muted)]">Open folder</span>
          </span>
        </button>
        <div className="absolute top-2.5 right-2">
          <ItemMenu
            name={folder.name}
            kind="folder"
            canPreview={false}
            onOpen={() => onOpenFolder(folder)}
            onMove={() => onMoveFolder(folder)}
            onDetails={() => onDetailsFolder(folder)}
            onRename={() => onRenameFolder(folder)}
            onDelete={() => onDeleteFolder(folder)}
          />
        </div>
      </div>
    ));

    const fileCards = files.map((file) => {
      const visual = fileVisual(file.name);
      return (
        <div key={`file-${file.msg_id}`} className="x-panel relative flex flex-col p-3">
          <button
            type="button"
            onClick={() => onOpenFile(file)}
            className="flex min-w-0 cursor-pointer flex-col items-start gap-3 rounded-xl p-0.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--x-ring)]"
          >
            <span className="flex w-full items-start justify-between gap-2">
              <IconTile icon={visual.icon} large />
              <span className="x-chip mt-0.5">{visual.label}</span>
            </span>
            <span className="min-w-0 w-full">
              <span className="block truncate text-[14px] font-medium text-[var(--x-text)]">
                {file.name}
              </span>
              <span className="mt-0.5 block truncate text-xs text-[var(--x-muted)]">
                {fileMeta(file)}
              </span>
            </span>
          </button>
          <div className="absolute top-2.5 right-2">
            <ItemMenu
              name={file.name}
              kind="file"
              canPreview={isPreviewable(file.name)}
              onOpen={() => onOpenFile(file)}
              onPreview={() => onOpenFile(file)}
              onDownload={() => onDownloadFile(file)}
              onMove={() => onMoveFile(file)}
              onDetails={() => onDetailsFile(file)}
              onRename={() => onRenameFile(file)}
              onDelete={() => onDeleteFile(file)}
            />
          </div>
        </div>
      );
    });

    return (
      <div className="grid grid-cols-2 gap-2 pb-2 sm:grid-cols-3">
        {foldersFirst ? folderCards : fileCards}
        {foldersFirst ? fileCards : folderCards}
      </div>
    );
  }

  const folderRows = folders.map((folder) => (
    <li
      key={`folder-${folder.id}`}
      className="flex items-center gap-1 border-b border-[var(--x-border)] last:border-b-0"
    >
      <button
        type="button"
        onClick={() => onOpenFolder(folder)}
        className="x-row-btn flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-1.5 py-2.5 text-left"
      >
        <IconTile icon={Folder01Icon} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium text-[var(--x-text)]">
            {folder.name}
          </span>
          <span className="mt-0.5 block truncate text-[12.5px] text-[var(--x-muted)]">Folder</span>
        </span>
      </button>
      <ItemMenu
        name={folder.name}
        kind="folder"
        canPreview={false}
        onOpen={() => onOpenFolder(folder)}
        onMove={() => onMoveFolder(folder)}
        onDetails={() => onDetailsFolder(folder)}
        onRename={() => onRenameFolder(folder)}
        onDelete={() => onDeleteFolder(folder)}
      />
    </li>
  ));

  const fileRows = files.map((file) => {
    const visual = fileVisual(file.name);
    return (
      <li
        key={`file-${file.msg_id}`}
        className="flex items-center gap-1 border-b border-[var(--x-border)] last:border-b-0"
      >
        <button
          type="button"
          onClick={() => onOpenFile(file)}
          aria-label={`Open ${file.name}`}
          className="x-row-btn flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-1.5 py-2.5 text-left"
        >
          <IconTile icon={visual.icon} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-medium text-[var(--x-text)]">
              {file.name}
            </span>
            <span className="mt-0.5 block truncate text-[12.5px] text-[var(--x-muted)]">
              {fileMeta(file)}
            </span>
          </span>
        </button>
        <button
          type="button"
          aria-label={`Download ${file.name}`}
          onClick={() => onDownloadFile(file)}
          className="x-menu-btn size-9"
        >
          <HugeiconsIcon icon={Download01Icon} className="size-[18px]" />
        </button>
        <ItemMenu
          name={file.name}
          kind="file"
          canPreview={isPreviewable(file.name)}
          onOpen={() => onOpenFile(file)}
          onPreview={() => onOpenFile(file)}
          onDownload={() => onDownloadFile(file)}
          onMove={() => onMoveFile(file)}
          onDetails={() => onDetailsFile(file)}
          onRename={() => onRenameFile(file)}
          onDelete={() => onDeleteFile(file)}
        />
      </li>
    );
  });

  return (
    <ul className="flex flex-col">
      {foldersFirst ? folderRows : fileRows}
      {foldersFirst ? fileRows : folderRows}
    </ul>
  );
}
