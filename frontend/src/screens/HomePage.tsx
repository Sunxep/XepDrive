import { useEffect, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowLeft01Icon,
  Download01Icon,
  FolderAddIcon,
  Search01Icon,
  Upload01Icon,
} from "@hugeicons/core-free-icons";
import { GlassButton } from "@/components/liquid-glass";
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogFooter,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import ActiveDriveHeader from "@/components/ActiveDriveHeader";
import EmptyDriveState from "@/components/EmptyDriveState";
import FileList from "@/components/FileList";
import { useBackHandler } from "@/lib/back";
import { formatBytes, formatWhen } from "@/lib/format";
import {
  createFolderAction,
  deleteFileAction,
  deleteFolderAction,
  downloadFileAction,
  navigateInto,
  navigateToCrumb,
  pickAndUpload,
  renameFileAction,
  renameFolderAction,
} from "@/state/flow";
import { useApp } from "@/state/store";
import type { FileMetaData, Folder } from "../../bindings/TDrive/backend/models";

type RenamingTarget =
  | { kind: "folder"; id: string; name: string }
  | { kind: "file"; msgID: number; name: string };

function RecentStrip({
  files,
  onDownload,
}: {
  files: FileMetaData[];
  onDownload: (file: FileMetaData) => void;
}) {
  return (
    <section aria-label="Recent files" className="pb-3">
      <h2 className="px-1 pb-2 text-[11px] font-semibold tracking-wider text-white/40 uppercase">
        Recent files
      </h2>
      <div className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {files.map((file) => (
          <button
            key={file.msg_id}
            type="button"
            onClick={() => onDownload(file)}
            aria-label={`Download ${file.name}`}
            className="flex w-40 shrink-0 cursor-pointer flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.035] p-3 text-left outline-none transition-colors hover:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-sky-400/60"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="truncate text-[11px] font-semibold tracking-wide text-sky-300/80 uppercase">
                {file.name.includes(".") ? file.name.split(".").pop()?.toUpperCase() : "FILE"}
              </span>
              <HugeiconsIcon icon={Download01Icon} className="size-4 shrink-0 text-white/45" />
            </span>
            <span className="truncate text-[13px] font-medium text-white/90">{file.name}</span>
            <span className="truncate text-[11px] text-white/40">
              {formatBytes(file.size)}
              {formatWhen(file.upload_time) ? ` · ${formatWhen(file.upload_time)}` : ""}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

export default function HomePage() {
  const app = useApp();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [renaming, setRenaming] = useState<RenamingTarget | null>(null);
  const [renameValue, setRenameValue] = useState("");

  useBackHandler(newFolderOpen, () => {
    setNewFolderOpen(false);
    return true;
  });
  useBackHandler(renaming !== null, () => {
    setRenaming(null);
    return true;
  });

  // Close local overlays when the user moves to another tab so they never
  // reappear over a different page (the tab panes stay mounted to keep state).
  useEffect(() => {
    if (app.tab !== "home") {
      setSearchOpen(false);
      setNewFolderOpen(false);
      setRenaming(null);
    }
  }, [app.tab]);

  // A folder change starts with a fresh filter.
  useEffect(() => {
    setQuery("");
  }, [app.nav.length, app.nav[app.nav.length - 1]?.id]);

  const insets = app.safeArea;
  const active = app.activeChannelId > 0;
  const entries = app.entries;
  const itemCount = entries
    ? (entries.folders?.length ?? 0) + (entries.files?.length ?? 0)
    : null;

  const storedRecentIDs = app.recentFiles
    .filter((item) => item.channelID === app.activeChannelId)
    .map((item) => item.msgID);
  const recentFiles = (entries?.files ?? [])
    .slice()
    .sort((a, b) => {
      const ai = storedRecentIDs.indexOf(a.msg_id);
      const bi = storedRecentIDs.indexOf(b.msg_id);
      if (ai >= 0 && bi >= 0) return ai - bi;
      if (ai >= 0) return -1;
      if (bi >= 0) return 1;
      return (b.upload_time || 0) - (a.upload_time || 0);
    })
    .slice(0, 5);

  const openRenameFolder = (folder: Folder) => {
    setRenaming({ kind: "folder", id: folder.id, name: folder.name });
    setRenameValue(folder.name);
  };
  const openRenameFile = (file: FileMetaData) => {
    setRenaming({ kind: "file", msgID: file.msg_id, name: file.name });
    setRenameValue(file.name);
  };

  return (
    <div
      className="flex h-full flex-col"
      style={{
        paddingTop: insets.top + 12,
        paddingLeft: insets.left + 16,
        paddingRight: insets.right + 16,
      }}
    >
      <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col">
        <ActiveDriveHeader
          itemCount={itemCount}
          loading={app.entriesLoading}
          onToggleSearch={() => {
            setSearchOpen((open) => {
              if (open) setQuery("");
              return !open;
            });
          }}
          onNewFolder={() => {
            setNewFolderName("");
            setNewFolderOpen(true);
          }}
        />

        {!active ? (
          <EmptyDriveState />
        ) : (
          <>
            <div className="flex gap-2 pb-3">
              <GlassButton
                size="lg"
                material="tinted"
                className="flex-1 bg-[#4f7fe0] text-white shadow-[0_8px_24px_rgba(59,130,246,0.22)]"
                icon={<HugeiconsIcon icon={Upload01Icon} />}
                iconPosition="start"
                onClick={() => void pickAndUpload()}
              >
                Upload
              </GlassButton>
              <GlassButton
                size="lg"
                className="flex-1"
                icon={<HugeiconsIcon icon={FolderAddIcon} />}
                iconPosition="start"
                onClick={() => {
                  setNewFolderName("");
                  setNewFolderOpen(true);
                }}
              >
                New folder
              </GlassButton>
            </div>

            {searchOpen && (
              <div className="pb-3">
                <GlassInput
                  value={query}
                  onValueChange={setQuery}
                  placeholder="Search this folder"
                  aria-label="Search this folder"
                  start={<HugeiconsIcon icon={Search01Icon} className="size-4" />}
                  className="w-full"
                  clearLabel="Clear search"
                />
              </div>
            )}

            {app.nav.length > 0 && (
              <div className="flex min-w-0 items-center gap-1 pb-2">
                <button
                  type="button"
                  aria-label="Back to parent folder"
                  onClick={() => navigateToCrumb(app.nav.length - 2)}
                  className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/60 outline-none transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:ring-2 focus-visible:ring-sky-400/70"
                >
                  <HugeiconsIcon icon={ArrowLeft01Icon} className="size-5" />
                </button>
                <nav
                  aria-label="Breadcrumb"
                  className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto text-sm whitespace-nowrap [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  <button
                    type="button"
                    onClick={() => navigateToCrumb(-1)}
                    className="cursor-pointer text-white/55 hover:text-white"
                  >
                    Root
                  </button>
                  {app.nav.map((crumb, index) => (
                    <span key={crumb.id} className="flex items-center gap-1">
                      <span className="text-white/25">/</span>
                      <button
                        type="button"
                        onClick={() => navigateToCrumb(index)}
                        className={
                          index === app.nav.length - 1
                            ? "cursor-pointer font-semibold text-white"
                            : "cursor-pointer text-white/55 hover:text-white"
                        }
                      >
                        {crumb.name}
                      </button>
                    </span>
                  ))}
                </nav>
              </div>
            )}

            <main
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-0.5 [-webkit-overflow-scrolling:touch]"
              style={{ paddingBottom: insets.bottom + 104 }}
            >
              {app.nav.length === 0 && query.trim() === "" && recentFiles.length > 0 && (
                <RecentStrip files={recentFiles} onDownload={(file) => void downloadFileAction(file)} />
              )}
              <FileList
                folders={entries?.folders ?? []}
                files={entries?.files ?? []}
                loading={app.entriesLoading && entries === null}
                query={query}
                emptyTitle={query.trim() ? "No matching files" : "This folder is empty"}
                emptyHint={
                  query.trim()
                    ? "Try a different name."
                    : "Use Upload or New folder to add files to this XepDrive."
                }
                onOpenFolder={navigateInto}
                onDownloadFile={(file) => void downloadFileAction(file)}
                onRenameFolder={openRenameFolder}
                onRenameFile={openRenameFile}
                onDeleteFolder={(folder) => void deleteFolderAction(folder.id, folder.name)}
                onDeleteFile={(file) => void deleteFileAction(file.msg_id, file.name)}
              />
            </main>
          </>
        )}
      </div>

      <GlassDialog
        open={newFolderOpen}
        onOpenChange={(open) => {
          if (!open) setNewFolderOpen(false);
          else setNewFolderOpen(true);
        }}
      >
        <GlassDialogContent>
          <GlassDialogTitle>New folder</GlassDialogTitle>
          <form
            className="mt-3 flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const name = newFolderName;
              setNewFolderOpen(false);
              setNewFolderName("");
              void createFolderAction(name);
            }}
          >
            <GlassInput
              value={newFolderName}
              onValueChange={setNewFolderName}
              placeholder="Folder name"
              aria-label="Folder name"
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
            className="mt-3 flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const target = renaming;
              const name = renameValue;
              setRenaming(null);
              if (!target) return;
              if (target.kind === "folder") {
                void renameFolderAction(target.id, name);
              } else {
                void renameFileAction(target.msgID, name);
              }
            }}
          >
            <GlassInput
              value={renameValue}
              onValueChange={setRenameValue}
              placeholder="New name"
              aria-label="New name"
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
