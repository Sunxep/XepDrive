import { HugeiconsIcon } from "@hugeicons/react";
import { CheckmarkBadge01Icon } from "@hugeicons/core-free-icons";
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";
import { useBackHandler } from "@/lib/back";
import { fileTypeLabel } from "@/lib/fileTypes";
import { formatBytes, formatDateTime } from "@/lib/format";
import type { FileMetaData, Folder } from "../../bindings/TDrive/backend/models";

export type DetailsTarget =
  | { kind: "file"; file: FileMetaData }
  | { kind: "folder"; folder: Folder };

type Props = {
  target: DetailsTarget | null;
  onOpenChange: (open: boolean) => void;
};

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-[13px] text-[var(--x-muted)]">{label}</dt>
      <dd className="min-w-0 max-w-[65%] text-right text-[13px] font-medium break-words text-[var(--x-text)]">
        {value}
      </dd>
    </div>
  );
}

/** Real metadata only: nothing here is inferred beyond what the projection exposes. */
export default function FileDetailsDialog({ target, onOpenChange }: Props) {
  const open = target !== null;
  useBackHandler(open, () => {
    onOpenChange(false);
    return true;
  });

  const isFile = target?.kind === "file";
  const file = target?.kind === "file" ? target.file : null;
  const folder = target?.kind === "folder" ? target.folder : null;
  const title = isFile ? file?.name : folder?.name;

  return (
    <GlassDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onOpenChange(false);
      }}
    >
      <GlassDialogContent>
        <GlassDialogTitle className="truncate">{title ?? "Details"}</GlassDialogTitle>
        <GlassDialogDescription>
          {isFile ? "File details from this drive's index." : "Folder details from this drive's index."}
        </GlassDialogDescription>

        {file && (
          <dl className="mt-4 divide-y divide-[var(--x-border)] rounded-2xl border border-[var(--x-border)] bg-[var(--x-panel)] px-3.5">
            <DetailRow label="Type" value={fileTypeLabel(file.name)} />
            <DetailRow label="Size" value={formatBytes(file.size)} />
            {(file.encrypted ?? false) && file.plaintext_size ? (
              <DetailRow label="Original size" value={formatBytes(file.plaintext_size ?? 0)} />
            ) : null}
            <DetailRow
              label="Uploaded"
              value={file.upload_time > 0 ? formatDateTime(file.upload_time) : "Not recorded"}
            />
            <DetailRow
              label="Uploader"
              value={file.uploader_id > 0 ? String(file.uploader_id) : "Not recorded"}
            />
            <DetailRow label="Message ID" value={String(file.msg_id)} />
            <DetailRow label="Revision" value={String(file.revision ?? 1)} />
            <DetailRow label="Folder" value={file.parent_id || "Drive root"} />
            <DetailRow label="Encryption" value={file.encrypted ? "Encrypted in this drive" : "Not encrypted"} />
          </dl>
        )}

        {folder && (
          <dl className="mt-4 divide-y divide-[var(--x-border)] rounded-2xl border border-[var(--x-border)] bg-[var(--x-panel)] px-3.5">
            <DetailRow label="Type" value="Folder" />
            <DetailRow label="Folder ID" value={folder.id} />
            <DetailRow label="Located in" value={folder.parent_id || "Drive root"} />
          </dl>
        )}

        {file?.encrypted && (
          <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-[var(--x-muted)]">
            <HugeiconsIcon icon={CheckmarkBadge01Icon} className="mt-0.5 size-3.5 shrink-0" />
            This file is stored encrypted in your XepDrive. Previews and downloads decrypt it on this
            device after your encryption password is unlocked.
          </p>
        )}

        <GlassDialogFooter>
          <GlassDialogClose>Done</GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}
