import { useEffect, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowLeft01Icon,
  Folder01Icon,
  FolderOpenIcon,
  Loading03Icon,
} from "@hugeicons/core-free-icons";
import { GlassButton } from "@/components/liquid-glass";
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";
import { api } from "@/lib/api";
import { useBackHandler } from "@/lib/back";
import { errText } from "@/lib/format";
import type { Folder } from "../../bindings/TDrive/backend/models";

export type MoveTarget =
  | { kind: "file"; id: number; name: string; parentID: string }
  | { kind: "folder"; id: string; name: string; parentID: string };

type Props = {
  target: MoveTarget | null;
  onOpenChange: (open: boolean) => void;
  onMove: (destParentID: string) => Promise<boolean>;
};

/** Destination picker inside the active drive (never crosses drives). */
export default function MoveDialog({ target, onOpenChange, onMove }: Props) {
  const open = target !== null;
  const [path, setPath] = useState<Folder[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [moving, setMoving] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const currentID = path.length === 0 ? "" : path[path.length - 1].id;

  useBackHandler(open, () => {
    onOpenChange(false);
    return true;
  });

  useEffect(() => {
    if (!open) {
      setPath([]);
      setFolders([]);
      setError("");
      setMoving(false);
      return;
    }
    setPath([]);
    setError("");
  }, [open, target?.kind, target?.id]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    api
      .getFolderContents(currentID)
      .then((contents) => {
        if (cancelled) return;
        setFolders(contents.folders ?? []);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setFolders([]);
        setError(errText(err));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, currentID, reloadKey]);

  const isSameParent = target?.parentID === currentID;
  const isInsideSelf = target?.kind === "folder" && target.id === currentID;
  const canMove = !!target && !isSameParent && !isInsideSelf && !moving;

  const submit = async () => {
    if (!target || !canMove) return;
    setMoving(true);
    const ok = await onMove(currentID);
    setMoving(false);
    if (ok) onOpenChange(false);
  };

  return (
    <GlassDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onOpenChange(false);
      }}
    >
      <GlassDialogContent>
        <GlassDialogTitle className="truncate">Move “{target?.name}”</GlassDialogTitle>
        <GlassDialogDescription>
          Choose a destination in this drive. Moving stays inside the active XepDrive.
        </GlassDialogDescription>

        <div className="mt-4 flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            aria-label="Back"
            disabled={path.length === 0}
            onClick={() => setPath((p) => p.slice(0, -1))}
            className="x-menu-btn size-9 disabled:opacity-30"
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} className="size-5" />
          </button>
          <div className="x-no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto text-[13px] whitespace-nowrap">
            <button
              type="button"
              onClick={() => setPath([])}
              className={`cursor-pointer ${path.length === 0 ? "font-semibold text-[var(--x-text)]" : "text-[var(--x-muted)] hover:text-[var(--x-text)]"}`}
            >
              Root
            </button>
            {path.map((crumb, index) => (
              <span key={crumb.id} className="flex items-center gap-1">
                <span className="text-[var(--x-faint)]">/</span>
                <button
                  type="button"
                  onClick={() => setPath(path.slice(0, index + 1))}
                  className={`cursor-pointer ${index === path.length - 1 ? "font-semibold text-[var(--x-text)]" : "text-[var(--x-muted)] hover:text-[var(--x-text)]"}`}
                >
                  {crumb.name}
                </button>
              </span>
            ))}
          </div>
        </div>

        <div className="x-scroll mt-3 max-h-60 min-h-32 overflow-y-auto rounded-2xl border border-[var(--x-border)] bg-[var(--x-panel)] p-1.5">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-[var(--x-muted)]">
              <HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin motion-reduce:animate-none" />
              Loading folders…
            </div>
          ) : error ? (
            <div className="flex flex-col items-center gap-2 py-6 text-center">
              <p className="text-sm text-[var(--x-danger)]">{error}</p>
              <GlassButton size="sm" onClick={() => setReloadKey((n) => n + 1)}>
                Retry
              </GlassButton>
            </div>
          ) : folders.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8 text-center">
              <HugeiconsIcon icon={FolderOpenIcon} className="size-6 text-[var(--x-faint)]" />
              <p className="text-xs text-[var(--x-muted)]">No subfolders here.</p>
            </div>
          ) : (
            <ul className="flex flex-col">
              {folders.map((folder) => {
                const blocked = target?.kind === "folder" && folder.id === target.id;
                return (
                  <li key={folder.id}>
                    <button
                      type="button"
                      disabled={blocked}
                      onClick={() => setPath((p) => [...p, folder])}
                      className="x-row-btn flex w-full cursor-pointer items-center gap-2.5 px-2 py-2 text-left disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <span className="x-icon-tile size-8 rounded-lg">
                        <HugeiconsIcon icon={Folder01Icon} className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm text-[var(--x-text)]">
                        {folder.name}
                      </span>
                      {blocked ? (
                        <span className="shrink-0 text-[11px] text-[var(--x-faint)]">Current item</span>
                      ) : (
                        <HugeiconsIcon icon={FolderOpenIcon} className="size-4 text-[var(--x-faint)]" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {isSameParent && (
          <p className="mt-2 text-xs text-[var(--x-muted)]">
            This item is already in this folder. Open a subfolder to choose a new destination.
          </p>
        )}

        <GlassDialogFooter>
          <GlassDialogClose>Cancel</GlassDialogClose>
          <GlassButton
            size="md"
            material="tinted"
            className="bg-[var(--x-accent)]! text-[var(--x-accent-ink)]!"
            disabled={!canMove}
            onClick={() => void submit()}
          >
            {moving ? "Moving…" : "Move here"}
          </GlassButton>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}
