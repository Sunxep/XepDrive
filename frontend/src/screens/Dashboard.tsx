import { useState, type ComponentProps } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Add01Icon,
  Download01Icon,
  File01Icon,
  FileArchiveIcon,
  Folder01Icon,
  Image01Icon,
  More01Icon,
  Music01Icon,
  Refresh01Icon,
  Settings01Icon,
  TextIcon,
  Video01Icon,
} from "@hugeicons/core-free-icons";
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem } from "@/components/liquid-glass";
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogFooter,
  GlassDialogTitle,
  GlassDialogTrigger,
} from "@/components/liquid-glass/glass-dialog";
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuTrigger,
} from "@/components/liquid-glass/glass-dropdown-menu";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { GlassSelect } from "@/components/liquid-glass/glass-select";
import { Checkbox } from "@/components/liquid-glass/controls/Checkbox";
import { formatBytes } from "@/lib/format";
import {
  createFolderAction,
  deleteFileAction,
  deleteFolderAction,
  downloadFileAction,
  logoutAction,
  navigateInto,
  navigateToCrumb,
  pickAndUpload,
  refreshActive,
  renameFileAction,
  renameFolderAction,
  switchChannel,
} from "@/state/flow";
import { useApp } from "@/state/store";
import type { FileMetaData, Folder } from "../../bindings/TDrive/backend/models";

type IconType = ComponentProps<typeof HugeiconsIcon>["icon"];

const IMAGE_EXT = new Set(["jpg", "jpeg", "png", "gif", "webp", "heic", "heif", "avif", "bmp", "svg"]);
const VIDEO_EXT = new Set(["mp4", "mkv", "mov", "avi", "webm", "m4v", "3gp", "ts"]);
const AUDIO_EXT = new Set(["mp3", "m4a", "m4b", "flac", "wav", "ogg", "opus", "aac", "wma"]);
const ARCHIVE_EXT = new Set(["zip", "rar", "7z", "tar", "gz", "tgz", "bz2", "xz", "iso"]);
const TEXT_EXT = new Set(["txt", "md", "json", "csv", "log", "xml", "yml", "yaml", "ini", "srt"]);

function iconForRow(name: string): IconType {
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
  if (IMAGE_EXT.has(ext)) return Image01Icon;
  if (VIDEO_EXT.has(ext)) return Video01Icon;
  if (AUDIO_EXT.has(ext)) return Music01Icon;
  if (ARCHIVE_EXT.has(ext)) return FileArchiveIcon;
  if (TEXT_EXT.has(ext)) return TextIcon;
  return File01Icon;
}

type Row = { kind: "folder"; folder: Folder } | { kind: "file"; file: FileMetaData };

type RenamingTarget =
  | { kind: "folder"; id: string; name: string }
  | { kind: "file"; msgID: number; name: string };

function SettingsItem() {
  const app = useApp();
  const [deleteData, setDeleteData] = useState(false);

  return (
    <GlassDialog>
      <GlassDialogTrigger asChild>
        <GlassButtonGroupItem aria-label="Settings">
          <HugeiconsIcon icon={Settings01Icon} />
        </GlassButtonGroupItem>
      </GlassDialogTrigger>
      <GlassDialogContent>
        <GlassDialogTitle>Account</GlassDialogTitle>
        <dl className="mt-3 flex flex-col gap-2 text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-white/55">Signed in as</dt>
            <dd className="min-w-0 truncate font-medium">{app.selfUser?.display_name || "…"}</dd>
          </div>
          {app.selfUser?.username && (
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-white/55">Username</dt>
              <dd className="min-w-0 truncate font-medium">@{app.selfUser.username}</dd>
            </div>
          )}
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-white/55">User ID</dt>
            <dd className="font-medium">{app.myUserId}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-white/55">Storage used</dt>
            <dd className="font-medium">{formatBytes(app.storageUsed)}</dd>
          </div>
        </dl>
        <div className="mt-4">
          <Checkbox
            checked={deleteData}
            onChange={setDeleteData}
            label="Also delete local data on this device"
          />
        </div>
        <GlassDialogFooter>
          <GlassDialogClose>Cancel</GlassDialogClose>
          <GlassDialogClose
            variant="solid"
            onClick={() => void logoutAction(deleteData ? "full" : "soft")}
          >
            Log out
          </GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}

function NewFolderItem() {
  const [name, setName] = useState("");
  return (
    <GlassDialog>
      <GlassDialogTrigger asChild>
        <GlassButton size="md" aria-label="New folder" className="w-10! px-0!" icon={<HugeiconsIcon icon={Add01Icon} />} />
      </GlassDialogTrigger>
      <GlassDialogContent>
        <GlassDialogTitle>New folder</GlassDialogTitle>
        <form
          method="dialog"
          className="mt-3 flex flex-col gap-3"
          onSubmit={() => {
            void createFolderAction(name);
          }}
        >
          <GlassInput
            value={name}
            onValueChange={setName}
            placeholder="Folder name"
            required
            className="w-full"
            clearLabel="Clear folder name"
          />
          <GlassDialogFooter>
            <GlassDialogClose>Cancel</GlassDialogClose>
            <GlassDialogClose type="submit" variant="solid">
              Create
            </GlassDialogClose>
          </GlassDialogFooter>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  );
}

export default function Dashboard() {
  const app = useApp();
  const [renaming, setRenaming] = useState<RenamingTarget | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const activeChannel = app.channels.find((c) => Number(c.id) === app.activeChannelId);
  const entries = app.entries;
  const rows: Row[] = [
    ...(entries?.folders ?? [])
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((folder) => ({ kind: "folder" as const, folder })),
    ...(entries?.files ?? [])
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((file) => ({ kind: "file" as const, file })),
  ];

  const openRename = (target: RenamingTarget) => {
    setRenaming(target);
    setRenameValue(target.name);
  };

  return (
    <div
      className="flex h-full flex-col gap-3"
      style={{
        paddingTop: app.safeArea.top + 12,
        paddingBottom: app.safeArea.bottom + 12,
        paddingLeft: app.safeArea.left + 12,
        paddingRight: app.safeArea.right + 12,
      }}
    >
      {/* Top bar: the drive name at one end, the main control between, actions at the other */}
      <header className="flex items-center justify-between gap-2">
        <h1 className="min-w-0 flex-1 truncate text-lg font-semibold tracking-wide">
          {activeChannel?.title ?? "XepDrive"}
        </h1>
        <GlassButton size="lg" onClick={() => void pickAndUpload()}>
          Upload
        </GlassButton>
        <GlassButtonGroup aria-label="Drive actions" size="lg">
          <GlassButtonGroupItem aria-label="Refresh" onClick={() => void refreshActive()}>
            <HugeiconsIcon icon={Refresh01Icon} />
          </GlassButtonGroupItem>
          <SettingsItem />
        </GlassButtonGroup>
      </header>

      <GlassSelect
        label="Drive"
        options={app.channels.map((c) => ({ value: String(c.id), label: c.title }))}
        value={app.activeChannelId ? String(app.activeChannelId) : null}
        onValueChange={(value) => {
          if (value) void switchChannel(Number(value));
        }}
        className="w-full"
      />

      {/* Breadcrumb row: the path, and the folder's own action */}
      <div className="flex items-center gap-2">
        <nav
          aria-label="Breadcrumb"
          className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto text-sm whitespace-nowrap"
        >
          <button
            type="button"
            onClick={() => navigateToCrumb(-1)}
            className={
              app.nav.length === 0
                ? "font-semibold text-white"
                : "text-white/60 hover:text-white"
            }
          >
            {activeChannel?.title ?? "Drive"}
          </button>
          {app.nav.map((crumb, index) => (
            <span key={crumb.id} className="flex items-center gap-1">
              <span className="text-white/30">/</span>
              <button
                type="button"
                onClick={() => navigateToCrumb(index)}
                className={
                  index === app.nav.length - 1
                    ? "font-semibold text-white"
                    : "text-white/60 hover:text-white"
                }
              >
                {crumb.name}
              </button>
            </span>
          ))}
        </nav>
        <NewFolderItem />
      </div>

      {/* Plain panel: the file list is content, not glass */}
      <main className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-white/10 bg-black/25 p-1.5">
        {app.entriesLoading ? (
          <p className="animate-pulse px-3 py-8 text-center text-sm text-white/40">Loading…</p>
        ) : rows.length === 0 ? (
          <div className="px-3 py-10 text-center">
            <p className="text-sm text-white/55">This folder is empty</p>
            <p className="mt-1 text-xs text-white/35">
              Use Upload or New folder to add files to this drive.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col">
            {rows.map((row) => {
              const isFolder = row.kind === "folder";
              const name = isFolder ? row.folder.name : row.file.name;
              const key = isFolder ? `f-${row.folder.id}` : `m-${row.file.msg_id}`;
              return (
                <li key={key} className="flex items-center gap-1 rounded-lg pr-1 hover:bg-white/5">
                  {isFolder ? (
                    <button
                      type="button"
                      onClick={() => navigateInto(row.folder)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-2.5 text-left"
                    >
                      <HugeiconsIcon icon={Folder01Icon} className="size-5 shrink-0 text-sky-300/80" />
                      <span className="min-w-0 flex-1 truncate">{name}</span>
                    </button>
                  ) : (
                    <div className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-2.5">
                      <HugeiconsIcon icon={iconForRow(name)} className="size-5 shrink-0 text-white/60" />
                      <span className="min-w-0 flex-1 truncate">{name}</span>
                      <span className="shrink-0 text-xs text-white/45">
                        {formatBytes(row.file.size)}
                      </span>
                    </div>
                  )}
                  {row.kind === "file" && (
                    <button
                      type="button"
                      aria-label={`Download ${name}`}
                      onClick={() => void downloadFileAction(row.file)}
                      className="rounded-lg p-2 text-white/55 hover:bg-white/10 hover:text-white"
                    >
                      <HugeiconsIcon icon={Download01Icon} className="size-5" />
                    </button>
                  )}
                  <GlassDropdownMenu>
                    <GlassDropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label={`Actions for ${name}`}
                        className="rounded-lg p-2 text-white/55 hover:bg-white/10 hover:text-white"
                      >
                        <HugeiconsIcon icon={More01Icon} className="size-5" />
                      </button>
                    </GlassDropdownMenuTrigger>
                    <GlassDropdownMenuContent align="end">
                      {row.kind === "file" && (
                        <GlassDropdownMenuItem onSelect={() => void downloadFileAction(row.file)}>
                          Download
                        </GlassDropdownMenuItem>
                      )}
                      <GlassDropdownMenuItem
                        onSelect={() =>
                          openRename(
                            row.kind === "folder"
                              ? { kind: "folder", id: row.folder.id, name }
                              : { kind: "file", msgID: row.file.msg_id, name },
                          )
                        }
                      >
                        Rename
                      </GlassDropdownMenuItem>
                      <GlassDropdownMenuItem
                        onSelect={() => {
                          if (row.kind === "folder") {
                            void deleteFolderAction(row.folder.id, name);
                          } else {
                            void deleteFileAction(row.file.msg_id, name);
                          }
                        }}
                      >
                        Delete
                      </GlassDropdownMenuItem>
                    </GlassDropdownMenuContent>
                  </GlassDropdownMenu>
                </li>
              );
            })}
          </ul>
        )}
      </main>

      {/* Rename: opened from a row menu, so it is controlled */}
      <GlassDialog
        open={renaming !== null}
        onOpenChange={(open) => {
          if (!open) setRenaming(null);
        }}
      >
        <GlassDialogContent>
          <GlassDialogTitle>
            {renaming?.kind === "folder" ? "Rename folder" : "Rename file"}
          </GlassDialogTitle>
          <form
            method="dialog"
            className="mt-3 flex flex-col gap-3"
            onSubmit={() => {
              if (!renaming) return;
              if (renaming.kind === "folder") {
                void renameFolderAction(renaming.id, renameValue);
              } else {
                void renameFileAction(renaming.msgID, renameValue);
              }
            }}
          >
            <GlassInput
              value={renameValue}
              onValueChange={setRenameValue}
              placeholder="New name"
              required
              className="w-full"
              clearLabel="Clear name"
            />
            <GlassDialogFooter>
              <GlassDialogClose>Cancel</GlassDialogClose>
              <GlassDialogClose type="submit" variant="solid">
                Rename
              </GlassDialogClose>
            </GlassDialogFooter>
          </form>
        </GlassDialogContent>
      </GlassDialog>
    </div>
  );
}
