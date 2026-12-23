import { useEffect, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon, Delete02Icon } from "@hugeicons/core-free-icons";
import { GlassButton } from "@/components/liquid-glass";
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";
import { useBackHandler } from "@/lib/back";
import { formatBytes } from "@/lib/format";

export type DeleteTarget = {
  kind: "file" | "folder";
  id: string | number;
  name: string;
  size?: number;
};

type Props = {
  target: DeleteTarget | null;
  mode?: "trash" | "permanent";
  onOpenChange: (open: boolean) => void;
  onConfirm: (target: DeleteTarget) => Promise<boolean>;
};

/**
 * Two-stage delete confirmation. Stage one summarizes the target; stage two
 * spells out where it goes and whether it can be recovered.
 */
export default function DeleteConfirmDialog({
  target,
  mode = "trash",
  onOpenChange,
  onConfirm,
}: Props) {
  const open = target !== null;
  const [stage, setStage] = useState<1 | 2>(1);
  const [busy, setBusy] = useState(false);
  const permanent = mode === "permanent";

  useBackHandler(open, () => {
    if (busy) return true;
    if (stage === 2) {
      setStage(1);
      return true;
    }
    onOpenChange(false);
    return true;
  });

  useEffect(() => {
    if (open) {
      setStage(1);
      setBusy(false);
    }
  }, [open, target?.kind, target?.id, mode]);

  const confirm = async () => {
    if (!target || busy) return;
    setBusy(true);
    const ok = await onConfirm(target);
    setBusy(false);
    if (ok) onOpenChange(false);
  };

  return (
    <GlassDialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        if (!next) onOpenChange(false);
      }}
    >
      <GlassDialogContent>
        <div className="flex items-start gap-3">
          <span className="x-icon-tile size-10 rounded-xl text-[var(--x-danger)]">
            <HugeiconsIcon icon={permanent ? Alert02Icon : Delete02Icon} className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <GlassDialogTitle className="truncate">
              {permanent
                ? "Permanently delete this item?"
                : stage === 1
                  ? "Delete this item?"
                  : "Confirm deletion"}
            </GlassDialogTitle>
            <GlassDialogDescription className="mt-1">
              {permanent
                ? "This action cannot be undone. The item will be removed from the drive and Telegram storage."
                : "Review the item before moving it to Trash."}
            </GlassDialogDescription>
          </div>
        </div>

        {target && (
          <div className="mt-4 rounded-2xl border border-[var(--x-border)] bg-[var(--x-panel)] p-3.5">
            <p className="truncate text-sm font-semibold text-[var(--x-text)]">{target.name}</p>
            <p className="mt-0.5 text-xs text-[var(--x-muted)]">
              {target.kind === "folder" ? "Folder" : "File"}
              {target.kind === "file" && target.size !== undefined
                ? ` · ${formatBytes(target.size)}`
                : ""}
            </p>
            {stage === 2 && (
              <p className="mt-3 border-t border-[var(--x-border)] pt-3 text-xs leading-relaxed text-[var(--x-muted)]">
                {permanent
                  ? "Deleting permanently removes the item immediately. It will not be available in Trash afterwards."
                  : target.kind === "folder"
                    ? "The folder and its contents move to Trash. You can restore them from Account → Advanced settings → Trash until Trash is emptied or purged."
                    : "The file moves to Trash. You can restore it from Account → Advanced settings → Trash until Trash is emptied or purged."}
              </p>
            )}
          </div>
        )}

        <GlassDialogFooter>
          {stage === 1 ? (
            <>
              <GlassDialogClose>Cancel</GlassDialogClose>
              <GlassButton
                size="md"
                material="tinted"
                className="bg-[var(--x-danger)]! text-white!"
                onClick={() => setStage(2)}
              >
                Continue
              </GlassButton>
            </>
          ) : (
            <>
              <GlassButton size="md" disabled={busy} onClick={() => setStage(1)}>
                Back
              </GlassButton>
              <GlassButton
                size="md"
                material="tinted"
                className="bg-[var(--x-danger)]! text-white!"
                disabled={busy}
                onClick={() => void confirm()}
              >
                {busy ? "Deleting…" : permanent ? "Delete permanently" : "Move to Trash"}
              </GlassButton>
            </>
          )}
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}
