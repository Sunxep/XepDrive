import { useEffect, useMemo, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDataTransferVerticalIcon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Folder01Icon,
  FolderAddIcon,
  GridViewIcon,
  HardDriveIcon,
  ListViewIcon,
  Loading03Icon,
  Search01Icon,
  SortByDown01Icon,
  SortByUp01Icon,
  Tick02Icon,
  Upload01Icon,
} from "@hugeicons/core-free-icons";
import { GlassButton } from "@/components/liquid-glass";
import { toast } from "@/components/liquid-glass/glass-toast";
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogFooter,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
} from "@/components/liquid-glass/glass-dropdown-menu";
import ActiveDriveHeader from "@/components/ActiveDriveHeader";
import CreateDriveDialog from "@/components/CreateDriveDialog";
import DeleteConfirmDialog, { type DeleteTarget } from "@/components/DeleteConfirmDialog";
import EmptyDriveState from "@/components/EmptyDriveState";
import FileDetailsDialog, { type DetailsTarget } from "@/components/FileDetailsDialog";
import FileList, { isPreviewable } from "@/components/FileList";
import FilePreviewDialog from "@/components/FilePreviewDialog";
import MoveDialog, { type MoveTarget } from "@/components/MoveDialog";
import { api } from "@/lib/api";
import { useBackHandler } from "@/lib/back";
import { onRuntimeEvent } from "@/lib/events";
import { fileVisual, sortFiles } from "@/lib/fileTypes";
import { formatBytes, formatWhen } from "@/lib/format";
import {
  setSortPreference,
  updateViewMode,
} from "@/state/flow";
import {
  clearSearch,
  createFolderAction,
  deleteFileAction,
  deleteFolderAction,
  downloadFileAction,
  moveItemAction,
  navigateInto,
  navigateToCrumb,
  pickAndUpload,
  renameFileAction,
  renameFolderAction,
  retrySearch,
  revealSearchResult,
  setSearchQuery,
  setSearchScope,
  setTab,
  uploadPathsAction,
} from "@/state/flow";
import { getState, useApp } from "@/state/store";
import type { FileMetaData, Folder } from "../../bindings/TDrive/backend/models";
import type { SortKey } from "@/lib/preferences";

type RenamingTarget =
  | { kind: "folder"; id: string; name: string }
  | { kind: "file"; msgID: number; name: string };

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "size", label: "Size" },
  { key: "modified", label: "Modified" },
  { key: "upload", label: "Uploaded" },
  { key: "type", label: "Type" },
];

function sortFolders(folders: Folder[], direction: "asc" | "desc"): Folder[] {
  const sign = direction === "asc" ? 1 : -1;
  return folders.slice().sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }) * sign);
}

function RecentStrip({
  files,
  onOpen,
}: {
  files: FileMetaData[];
  onOpen: (file: FileMetaData) => void;
}) {
  return (
    <section aria-label="Recent files" className="pb-4">
      <h2 className="x-section-label px-1 pb-2">Recent files</h2>
      <div className="x-no-scrollbar flex gap-2 overflow-x-auto px-0.5 pb-1">
        {files.map((file) => {
          const visual = fileVisual(file.name);
          return (
            <button
              key={file.msg_id}
              type="button"
              onClick={() => onOpen(file)}
              aria-label={`Open ${file.name}`}
              className="x-panel flex w-44 shrink-0 cursor-pointer flex-col gap-2 p-3 text-left outline-none transition-colors hover:bg-[var(--x-panel-strong)] focus-visible:ring-2 focus-visible:ring-[var(--x-ring)]"
            >
              <span className="flex w-full items-center justify-between gap-2">
                <span className="x-chip">{visual.label}</span>
                <HugeiconsIcon icon={visual.icon} className="size-4 shrink-0 text-[var(--x-silver)]" />
              </span>
              <span className="block w-full truncate text-[13px] font-medium text-[var(--x-text)]">
                {file.name}
              </span>
              <span className="block w-full truncate text-[11px] text-[var(--x-muted)]">
                {formatBytes(file.size)}
                {formatWhen(file.upload_time) ? ` · ${formatWhen(file.upload_time)}` : ""}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function QuickAction({
  icon,
  label,
  onClick,
  disabled,
}: {
  icon: typeof Upload01Icon;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="x-panel flex min-w-0 cursor-pointer flex-col items-center gap-1.5 px-2 py-2.5 text-center outline-none transition-colors hover:bg-[var(--x-panel-strong)] focus-visible:ring-2 focus-visible:ring-[var(--x-ring)] active:scale-[0.98] motion-reduce:active:scale-100 disabled:cursor-not-allowed disabled:opacity-45"
    >
      <span className="x-icon-tile size-9 rounded-xl">
        <HugeiconsIcon icon={icon} className="size-[18px]" />
      </span>
      <span className="w-full text-[11.5px] leading-tight font-medium text-[var(--x-text)]">
        {label}
      </span>
    </button>
  );
}

export default function HomePage() {
  const app = useApp();
  const [searchOpen, setSearchOpen] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [renaming, setRenaming] = useState<RenamingTarget | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [previewFile, setPreviewFile] = useState<FileMetaData | null>(null);
  const [detailsTarget, setDetailsTarget] = useState<DetailsTarget | null>(null);
  const [moveTarget, setMoveTarget] = useState<MoveTarget | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [folderBusy, setFolderBusy] = useState(false);
  const [renameBusy, setRenameBusy] = useState(false);

  useBackHandler(searchOpen, () => {
    clearSearch();
    setSearchOpen(false);
    return true;
  });
  useBackHandler(newFolderOpen, () => {
    setNewFolderOpen(false);
    return true;
  });
  useBackHandler(renaming !== null, () => {
    setRenaming(null);
    return true;
  });
  useBackHandler(createOpen, () => {
    setCreateOpen(false);
    return true;
  });

  // Close local overlays when the user moves to another tab so they never
  // reappear over a different page (the tab panes stay mounted to keep state).
  useEffect(() => {
    if (app.tab !== "home") {
      setSearchOpen(false);
      clearSearch();
      setNewFolderOpen(false);
      setRenaming(null);
      setCreateOpen(false);
      setPreviewFile(null);
      setDetailsTarget(null);
      setMoveTarget(null);
      setDeleteTarget(null);
    }
  }, [app.tab]);

  // A folder change starts with a fresh search.
  const lastCrumbID = app.nav[app.nav.length - 1]?.id ?? "";
  useEffect(() => {
    clearSearch();
  }, [app.nav.length, lastCrumbID]);

  // Desktop drag-and-drop: the Wails host forwards dropped absolute paths.
  useEffect(() => {
    void api.setFileDropEnabled(true).catch(() => {});
    const disconnect = onRuntimeEvent("files_dropped", (payload) => {
      const data = payload as { paths?: unknown } | null | undefined;
      const paths = Array.isArray(data?.paths)
        ? data.paths.filter((item): item is string => typeof item === "string")
        : [];
      if (paths.length === 0) return;
      const state = getState();
      if (state.view !== "dashboard") return;
      if (state.tab !== "home") {
        toast.info("Switch to Home to upload files");
        return;
      }
      if (state.activeChannelId > 0) {
        void uploadPathsAction(paths);
      }
    });
    return () => {
      disconnect();
      void api.setFileDropEnabled(false).catch(() => {});
    };
  }, []);

  const insets = app.safeArea;
  const active = app.activeChannelId > 0;
  const entries = app.entries;
  const itemCount = entries ? (entries.folders?.length ?? 0) + (entries.files?.length ?? 0) : null;
  const isRoot = app.nav.length === 0;
  const query = app.searchQuery;
  const trimmedQuery = query.trim();
  const isDriveSearch = app.searchScope === "drive";

  const recentFiles = useMemo(() => {
    if (!isRoot || trimmedQuery !== "") return [];
    const storedRecentIDs = app.recentFiles
      .filter((item) => item.channelID === app.activeChannelId)
      .map((item) => item.msgID);
    return (entries?.files ?? [])
      .slice()
      .sort((a, b) => {
        const ai = storedRecentIDs.indexOf(a.msg_id);
        const bi = storedRecentIDs.indexOf(b.msg_id);
        if (ai >= 0 && bi >= 0) return ai - bi;
        if (ai >= 0) return -1;
        if (bi >= 0) return 1;
        return (b.upload_time || 0) - (a.upload_time || 0);
      })
      .slice(0, 6);
  }, [isRoot, trimmedQuery, app.recentFiles, app.activeChannelId, entries]);

  const visibleFolders = useMemo(() => {
    const list = (entries?.folders ?? []).filter(
      (folder) => !trimmedQuery || folder.name.toLowerCase().includes(trimmedQuery.toLowerCase()),
    );
    return sortFolders(list, app.prefs.sortDirection);
  }, [entries, trimmedQuery, app.prefs.sortDirection]);

  const visibleFiles = useMemo(() => {
    const list = (entries?.files ?? []).filter(
      (file) => !trimmedQuery || file.name.toLowerCase().includes(trimmedQuery.toLowerCase()),
    );
    return sortFiles(list, app.prefs.sortKey, app.prefs.sortDirection);
  }, [entries, trimmedQuery, app.prefs.sortKey, app.prefs.sortDirection]);

  const openFile = (file: FileMetaData) => {
    if (isPreviewable(file.name)) setPreviewFile(file);
    else void downloadFileAction(file);
  };

  const openRenameFolder = (folder: Folder) => {
    setRenaming({ kind: "folder", id: folder.id, name: folder.name });
    setRenameValue(folder.name);
  };
  const openRenameFile = (file: FileMetaData) => {
    setRenaming({ kind: "file", msgID: file.msg_id, name: file.name });
    setRenameValue(file.name);
  };

  const sortLabel = SORT_OPTIONS.find((option) => option.key === app.prefs.sortKey)?.label ?? "Name";
  const SortIcon = app.prefs.sortDirection === "desc" ? SortByDown01Icon : SortByUp01Icon;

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
              if (open) clearSearch();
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
            <div className="grid grid-cols-4 gap-2 pb-3">
              <QuickAction
                icon={Upload01Icon}
                label="Upload"
                onClick={() => void pickAndUpload()}
              />
              <QuickAction
                icon={FolderAddIcon}
                label="New folder"
                onClick={() => {
                  setNewFolderName("");
                  setNewFolderOpen(true);
                }}
              />
              <QuickAction
                icon={HardDriveIcon}
                label="New XepDrive"
                onClick={() => setCreateOpen(true)}
              />
              <QuickAction
                icon={ArrowDataTransferVerticalIcon}
                label="Transfers"
                onClick={() => setTab("transfers")}
              />
            </div>

            {searchOpen && (
              <div className="x-panel mb-3 flex flex-col gap-2 p-2.5">
                <GlassInput
                  value={query}
                  onValueChange={setSearchQuery}
                  placeholder={isDriveSearch ? "Search entire drive" : "Search this folder"}
                  aria-label={isDriveSearch ? "Search entire drive" : "Search this folder"}
                  start={<HugeiconsIcon icon={Search01Icon} className="size-4" />}
                  className="w-full"
                  clearLabel="Clear search"
                  autoFocus
                />
                <div className="flex items-center gap-1 rounded-xl border border-[var(--x-border)] bg-[var(--x-panel)] p-1">
                  {(
                    [
                      { scope: "folder", label: "This folder" },
                      { scope: "drive", label: "Entire drive" },
                    ] as const
                  ).map((option) => {
                    const selected = app.searchScope === option.scope;
                    return (
                      <button
                        key={option.scope}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setSearchScope(option.scope)}
                        className={`h-8 flex-1 cursor-pointer rounded-lg text-xs font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--x-ring)] ${
                          selected
                            ? "border border-[var(--x-border-strong)] bg-[var(--x-panel-strong)] text-[var(--x-text)]"
                            : "text-[var(--x-muted)] hover:text-[var(--x-text)]"
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex min-w-0 flex-wrap items-center gap-2 pb-2">
              {app.nav.length > 0 && (
                <button
                  type="button"
                  aria-label="Back to parent folder"
                  onClick={() => navigateToCrumb(app.nav.length - 2)}
                  className="x-menu-btn size-9 shrink-0"
                >
                  <HugeiconsIcon icon={ArrowLeft01Icon} className="size-5" />
                </button>
              )}
              <nav
                aria-label="Breadcrumb"
                className="x-no-scrollbar flex min-h-9 min-w-0 flex-1 items-center gap-1 overflow-x-auto text-sm whitespace-nowrap"
              >
                <button
                  type="button"
                  onClick={() => navigateToCrumb(-1)}
                  className={`cursor-pointer outline-none focus-visible:underline ${
                    app.nav.length === 0
                      ? "font-semibold text-[var(--x-text)]"
                      : "text-[var(--x-muted)] hover:text-[var(--x-text)]"
                  }`}
                >
                  {active ? (
                    <span className="inline-flex items-center gap-1.5">
                      <HugeiconsIcon icon={HardDriveIcon} className="size-4" />
                      Root
                    </span>
                  ) : (
                    "Root"
                  )}
                </button>
                {app.nav.map((crumb, index) => (
                  <span key={crumb.id} className="flex items-center gap-1">
                    <span className="text-[var(--x-faint)]">/</span>
                    <button
                      type="button"
                      onClick={() => navigateToCrumb(index)}
                      className={`max-w-40 cursor-pointer truncate outline-none focus-visible:underline ${
                        index === app.nav.length - 1
                          ? "font-semibold text-[var(--x-text)]"
                          : "text-[var(--x-muted)] hover:text-[var(--x-text)]"
                      }`}
                    >
                      {crumb.name}
                    </button>
                  </span>
                ))}
              </nav>

              <div className="flex shrink-0 items-center gap-1">
                <div className="flex items-center rounded-full border border-[var(--x-border)] bg-[var(--x-panel)] p-0.5">
                  <button
                    type="button"
                    aria-label="List view"
                    aria-pressed={app.prefs.viewMode === "list"}
                    onClick={() => updateViewMode("list")}
                    className={`flex size-8 cursor-pointer items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--x-ring)] ${
                      app.prefs.viewMode === "list"
                        ? "bg-[var(--x-panel-strong)] text-[var(--x-text)]"
                        : "text-[var(--x-muted)] hover:text-[var(--x-text)]"
                    }`}
                  >
                    <HugeiconsIcon icon={ListViewIcon} className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Grid view"
                    aria-pressed={app.prefs.viewMode === "grid"}
                    onClick={() => updateViewMode("grid")}
                    className={`flex size-8 cursor-pointer items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--x-ring)] ${
                      app.prefs.viewMode === "grid"
                        ? "bg-[var(--x-panel-strong)] text-[var(--x-text)]"
                        : "text-[var(--x-muted)] hover:text-[var(--x-text)]"
                    }`}
                  >
                    <HugeiconsIcon icon={GridViewIcon} className="size-4" />
                  </button>
                </div>

                <GlassDropdownMenu>
                  <GlassDropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label={`Sort by ${sortLabel}`}
                      className="x-chip x-chip-active h-9 cursor-pointer gap-1.5 px-3 text-xs outline-none focus-visible:ring-2 focus-visible:ring-[var(--x-ring)]"
                    >
                      <HugeiconsIcon icon={SortIcon} className="size-3.5" />
                      <span className="hidden sm:inline">{sortLabel}</span>
                    </button>
                  </GlassDropdownMenuTrigger>
                  <GlassDropdownMenuContent align="end">
                    {SORT_OPTIONS.map((option) => (
                      <GlassDropdownMenuItem
                        key={option.key}
                        onSelect={() => setSortPreference({ sortKey: option.key })}
                      >
                        <span className="min-w-0 flex-1">{option.label}</span>
                        {app.prefs.sortKey === option.key && (
                          <HugeiconsIcon icon={Tick02Icon} className="size-4" />
                        )}
                      </GlassDropdownMenuItem>
                    ))}
                    <GlassDropdownMenuSeparator />
                    <GlassDropdownMenuItem
                      onSelect={() =>
                        setSortPreference({
                          sortDirection: app.prefs.sortDirection === "asc" ? "desc" : "asc",
                        })
                      }
                    >
                      <span className="min-w-0 flex-1">
                        {app.prefs.sortDirection === "asc" ? "Ascending" : "Descending"}
                      </span>
                      <HugeiconsIcon icon={SortIcon} className="size-4" />
                    </GlassDropdownMenuItem>
                    <GlassDropdownMenuItem
                      onSelect={() =>
                        setSortPreference({ foldersFirst: !app.prefs.foldersFirst })
                      }
                    >
                      <span className="min-w-0 flex-1">Folders first</span>
                      {app.prefs.foldersFirst && (
                        <HugeiconsIcon icon={Tick02Icon} className="size-4" />
                      )}
                    </GlassDropdownMenuItem>
                  </GlassDropdownMenuContent>
                </GlassDropdownMenu>
              </div>
            </div>

            <main
              className="x-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-0.5 [-webkit-overflow-scrolling:touch]"
              style={{ paddingBottom: insets.bottom + 104 }}
            >
              {isDriveSearch && trimmedQuery !== "" ? (
                <section aria-label="Search results" className="pb-4">
                  {app.searchLoading ? (
                    <div className="flex items-center justify-center gap-2 py-12 text-sm text-[var(--x-muted)]">
                      <HugeiconsIcon
                        icon={Loading03Icon}
                        className="size-4 animate-spin motion-reduce:animate-none"
                      />
                      Searching this drive…
                    </div>
                  ) : app.searchError ? (
                    <div className="x-alert-error flex flex-col items-center gap-2 p-4 text-center text-sm">
                      <p>{app.searchError}</p>
                      <GlassButton size="sm" onClick={() => retrySearch()}>
                        Retry
                      </GlassButton>
                    </div>
                  ) : app.searchResults.length === 0 ? (
                    <div className="flex flex-col items-center gap-1.5 px-4 py-12 text-center">
                      <div className="x-icon-tile size-12 rounded-2xl">
                        <HugeiconsIcon icon={Search01Icon} className="size-5" />
                      </div>
                      <p className="text-sm font-medium text-[var(--x-text)]">No matches in this drive</p>
                      <p className="max-w-xs text-xs leading-relaxed text-[var(--x-muted)]">
                        Try a different name. Search covers folders and nested files in the active
                        drive only.
                      </p>
                    </div>
                  ) : (
                    <ul className="flex flex-col">
                      {app.searchResults.map((result) => {
                        const isFolder = result.type === "folder";
                        const visual = isFolder ? null : fileVisual(result.name);
                        return (
                          <li
                            key={`${result.type}-${result.id}`}
                            className="border-b border-[var(--x-border)] last:border-b-0"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                void revealSearchResult(result);
                              }}
                              className="x-row-btn flex w-full cursor-pointer items-center gap-3 px-1.5 py-2.5 text-left"
                            >
                              <span className="x-icon-tile size-10">
                                <HugeiconsIcon
                                  icon={isFolder ? Folder01Icon : (visual?.icon ?? Folder01Icon)}
                                  className="size-5"
                                />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[15px] font-medium text-[var(--x-text)]">
                                  {result.name}
                                </span>
                                <span className="mt-0.5 block truncate text-xs text-[var(--x-muted)]">
                                  {result.path || "Drive root"}
                                  {!isFolder && result.size > 0 ? ` · ${formatBytes(result.size)}` : ""}
                                </span>
                              </span>
                              <HugeiconsIcon
                                icon={ArrowRight01Icon}
                                className="size-4 shrink-0 text-[var(--x-faint)]"
                              />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              ) : (
                <>
                  {recentFiles.length > 0 && (
                    <RecentStrip files={recentFiles} onOpen={openFile} />
                  )}
                  <FileList
                    folders={visibleFolders}
                    files={visibleFiles}
                    loading={app.entriesLoading && entries === null}
                    viewMode={app.prefs.viewMode}
                    foldersFirst={app.prefs.foldersFirst}
                    emptyTitle={trimmedQuery ? "No matching files" : "This folder is empty"}
                    emptyHint={
                      trimmedQuery
                        ? "Try a different name, or switch search to Entire drive."
                        : "Use Upload or New folder to add files to this XepDrive."
                    }
                    onOpenFolder={navigateInto}
                    onOpenFile={openFile}
                    onDownloadFile={(file) => void downloadFileAction(file)}
                    onRenameFolder={openRenameFolder}
                    onRenameFile={openRenameFile}
                    onDeleteFolder={(folder) =>
                      setDeleteTarget({ kind: "folder", id: folder.id, name: folder.name })
                    }
                    onDeleteFile={(file) =>
                      setDeleteTarget({
                        kind: "file",
                        id: file.msg_id,
                        name: file.name,
                        size: file.size,
                      })
                    }
                    onMoveFolder={(folder) =>
                      setMoveTarget({
                        kind: "folder",
                        id: folder.id,
                        name: folder.name,
                        parentID: folder.parent_id,
                      })
                    }
                    onMoveFile={(file) =>
                      setMoveTarget({
                        kind: "file",
                        id: file.msg_id,
                        name: file.name,
                        parentID: file.parent_id,
                      })
                    }
                    onDetailsFolder={(folder) =>
                      setDetailsTarget({ kind: "folder", folder })
                    }
                    onDetailsFile={(file) => setDetailsTarget({ kind: "file", file })}
                  />
                </>
              )}
            </main>
          </>
        )}
      </div>

      <CreateDriveDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        initialMode="personal"
      />

      <GlassDialog
        open={newFolderOpen}
        onOpenChange={(open) => {
          if (!open) setNewFolderOpen(false);
        }}
      >
        <GlassDialogContent>
          <GlassDialogTitle>New folder</GlassDialogTitle>
          <form
            className="mt-3 flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (folderBusy || !newFolderName.trim()) return;
              setFolderBusy(true);
              void createFolderAction(newFolderName).then((ok) => {
                setFolderBusy(false);
                if (ok) {
                  setNewFolderOpen(false);
                  setNewFolderName("");
                }
              });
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
              autoFocus
            />
            <GlassDialogFooter>
              <GlassDialogClose>Cancel</GlassDialogClose>
              <GlassButton
                size="md"
                type="submit"
                material="tinted"
                className="bg-[var(--x-accent)]! text-[var(--x-accent-ink)]!"
                disabled={folderBusy || !newFolderName.trim()}
              >
                {folderBusy ? "Creating…" : "Create"}
              </GlassButton>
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
              if (!target || renameBusy || !name.trim()) return;
              setRenameBusy(true);
              const run =
                target.kind === "folder"
                  ? renameFolderAction(target.id, name)
                  : renameFileAction(target.msgID, name);
              void run.then((ok) => {
                setRenameBusy(false);
                if (ok) setRenaming(null);
              });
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
              autoFocus
            />
            <GlassDialogFooter>
              <GlassDialogClose>Cancel</GlassDialogClose>
              <GlassButton
                size="md"
                type="submit"
                material="tinted"
                className="bg-[var(--x-accent)]! text-[var(--x-accent-ink)]!"
                disabled={renameBusy || !renameValue.trim()}
              >
                {renameBusy ? "Renaming…" : "Rename"}
              </GlassButton>
            </GlassDialogFooter>
          </form>
        </GlassDialogContent>
      </GlassDialog>

      <FilePreviewDialog
        file={previewFile}
        onOpenChange={(open) => {
          if (!open) setPreviewFile(null);
        }}
        onDownload={(file) => void downloadFileAction(file)}
      />

      <FileDetailsDialog
        target={detailsTarget}
        onOpenChange={(open) => {
          if (!open) setDetailsTarget(null);
        }}
      />

      <MoveDialog
        target={moveTarget}
        onOpenChange={(open) => {
          if (!open) setMoveTarget(null);
        }}
        onMove={async (destParentID) => {
          if (!moveTarget) return false;
          return moveItemAction(
            moveTarget.kind,
            moveTarget.id,
            destParentID,
            moveTarget.name,
          );
        }}
      />

      <DeleteConfirmDialog
        target={deleteTarget}
        mode="trash"
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        onConfirm={async (target) => {
          if (target.kind === "file") {
            return deleteFileAction(Number(target.id), target.name);
          }
          return deleteFolderAction(String(target.id), target.name);
        }}
      />
    </div>
  );
}
