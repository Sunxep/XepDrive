import type { ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDataTransferVerticalIcon,
  Cancel01Icon,
  Clock01Icon,
  Download01Icon,
  Refresh01Icon,
  Share01Icon,
  Upload01Icon,
} from "@hugeicons/core-free-icons";
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem } from "@/components/liquid-glass";
import { formatBytes } from "@/lib/format";
import {
  cancelResumableUploadAction,
  cancelTransferAction,
  clearFinishedTransfers,
  discardResumableDownloadAction,
  loadResumableTransfers,
  sharePath,
} from "@/state/flow";
import { useApp, type TransferRecord } from "@/state/store";
import type { ResumableDownload, ResumableUpload } from "../../bindings/TDrive/backend/services/file/models";

function SectionHeading({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 pb-2">
      <h2 className="text-[11px] font-semibold tracking-wider text-white/40 uppercase">{title}</h2>
      {action}
    </div>
  );
}

function ProgressBar({ percent }: { percent: number }) {
  const value = Math.max(0, Math.min(100, percent));
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]"
    >
      <div
        className="h-full origin-left rounded-full bg-gradient-to-r from-sky-400 to-teal-300 transition-transform duration-200 ease-out will-change-transform motion-reduce:transition-none"
        style={{ transform: `scaleX(${value / 100})` }}
      />
    </div>
  );
}

function TransferRow({ record }: { record: TransferRecord }) {
  const isUpload = record.kind === "upload";
  const active = record.status === "active";
  const tone =
    active
      ? "text-sky-300"
      : record.status === "done"
        ? "text-emerald-300"
        : record.status === "error"
          ? "text-red-300"
          : "text-white/40";
  const meta = active
    ? `${isUpload ? "Uploading" : "Downloading"} · ${record.percent}%`
    : record.status === "done"
      ? record.message || "Completed"
      : record.status === "canceled"
        ? "Canceled"
        : `Failed${record.message ? ` · ${record.message}` : ""}`;

  return (
    <li className="rounded-2xl border border-white/10 bg-white/[0.035] p-3.5">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
          <HugeiconsIcon
            icon={isUpload ? Upload01Icon : Download01Icon}
            className={`size-5 ${tone}`}
          />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 flex-1 truncate text-sm font-medium text-white/95">
              {record.name}
            </p>
            {active && (
              <GlassButton
                size="sm"
                className="shrink-0"
                onClick={() => void cancelTransferAction(record.id)}
                icon={<HugeiconsIcon icon={Cancel01Icon} />}
                iconPosition="start"
              >
                Cancel
              </GlassButton>
            )}
            {!active && record.status === "done" && record.savedPath && (
              <GlassButton
                size="sm"
                className="shrink-0"
                onClick={() => void sharePath(record.savedPath!)}
                icon={<HugeiconsIcon icon={Share01Icon} />}
                iconPosition="start"
              >
                Share
              </GlassButton>
            )}
          </div>
          <p className={`mt-0.5 truncate text-xs ${record.status === "error" ? "text-red-300/90" : "text-white/45"}`}>
            {meta}
          </p>
          {active && <ProgressBar percent={record.percent} />}
        </div>
      </div>
    </li>
  );
}

function ResumableUploadRow({ job }: { job: ResumableUpload }) {
  const percent =
    job.stored_size > 0 ? Math.round((job.confirmed_bytes / job.stored_size) * 100) : 0;
  return (
    <li className="rounded-2xl border border-white/10 bg-white/[0.035] p-3.5">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
          <HugeiconsIcon icon={Clock01Icon} className="size-5 text-amber-300" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 flex-1 truncate text-sm font-medium text-white/95">{job.name}</p>
            <GlassButton
              size="sm"
              className="shrink-0"
              onClick={() => void cancelResumableUploadAction(job)}
              icon={<HugeiconsIcon icon={Cancel01Icon} />}
              iconPosition="start"
            >
              Cancel
            </GlassButton>
          </div>
          <p className="mt-0.5 text-xs text-white/45">
            Upload · {formatBytes(job.confirmed_bytes)} of {formatBytes(job.stored_size || job.size)}
            {job.status ? ` · ${job.status}` : ""}
            {job.error ? ` · ${job.error}` : ""}
          </p>
          <ProgressBar percent={percent} />
        </div>
      </div>
    </li>
  );
}

function ResumableDownloadRow({
  job,
  channelID,
}: {
  job: ResumableDownload;
  channelID: number;
}) {
  const percent =
    job.total_bytes > 0 ? Math.round((job.verified_bytes / job.total_bytes) * 100) : 0;
  return (
    <li className="rounded-2xl border border-white/10 bg-white/[0.035] p-3.5">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
          <HugeiconsIcon icon={Clock01Icon} className="size-5 text-amber-300" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 flex-1 truncate text-sm font-medium text-white/95">{job.name}</p>
            <GlassButton
              size="sm"
              className="shrink-0"
              onClick={() => void discardResumableDownloadAction(channelID, job.job_id)}
              icon={<HugeiconsIcon icon={Cancel01Icon} />}
              iconPosition="start"
            >
              Cancel
            </GlassButton>
          </div>
          <p className="mt-0.5 text-xs text-white/45">
            Download · {formatBytes(job.verified_bytes)} of {formatBytes(job.total_bytes)}
            {job.status ? ` · ${job.status}` : ""}
            {job.error ? ` · ${job.error}` : ""}
          </p>
          <ProgressBar percent={percent} />
        </div>
      </div>
    </li>
  );
}

export default function TransfersPage() {
  const app = useApp();
  const insets = app.safeArea;
  const activeDrive = app.channels.find((c) => Number(c.id) === app.activeChannelId);

  const active = app.transfers.filter((record) => record.status === "active");
  const history = app.transfers
    .filter((record) => record.status !== "active")
    .slice()
    .sort((a, b) => b.finishedAt - a.finishedAt);

  const activeUploadIDs = new Set(
    active
      .filter((record) => record.kind === "upload" && record.uploadID !== undefined)
      .map((record) => record.uploadID),
  );
  const resumableUploads = app.resumableUploads.filter(
    (job) => job.upload_id == null || !activeUploadIDs.has(job.upload_id),
  );
  const resumableDownloads = app.activeChannelId > 0 ? app.resumableDownloads : [];
  const hasSaved = resumableUploads.length > 0 || resumableDownloads.length > 0;
  const isEmpty = active.length === 0 && history.length === 0 && !hasSaved && !app.resumableLoading;

  return (
    <div
      className="h-full overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]"
      style={{
        paddingTop: insets.top + 12,
        paddingLeft: insets.left + 16,
        paddingRight: insets.right + 16,
        paddingBottom: insets.bottom + 104,
      }}
    >
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[22px] leading-tight font-semibold tracking-[-0.01em] text-white">
              Transfers
            </h1>
            <p className="mt-0.5 truncate text-[13px] text-white/45">
              {activeDrive ? activeDrive.title : "No drive selected"}
            </p>
          </div>
          <GlassButtonGroup aria-label="Transfer actions" size="md" className="shrink-0">
            <GlassButtonGroupItem
              aria-label="Reload transfers"
              onClick={() => void loadResumableTransfers()}
            >
              <HugeiconsIcon icon={Refresh01Icon} />
            </GlassButtonGroupItem>
          </GlassButtonGroup>
        </header>

        {app.resumableLoading && isEmpty ? (
          <p className="px-1 py-8 text-center text-sm text-white/40">Checking transfers…</p>
        ) : isEmpty ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-16 text-center">
            <div className="flex size-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.035]">
              <HugeiconsIcon
                icon={ArrowDataTransferVerticalIcon}
                className="size-7 text-white/40"
              />
            </div>
            <p className="text-sm font-medium text-white/70">No transfers yet</p>
            <p className="max-w-xs text-xs leading-relaxed text-white/40">
              Uploads and downloads you start from any XepDrive appear here with live progress.
            </p>
          </div>
        ) : (
          <>
            {active.length > 0 && (
              <section aria-label="Active transfers">
                <SectionHeading title="Active" />
                <ul className="flex flex-col gap-2">
                  {active.map((record) => (
                    <TransferRow key={record.id} record={record} />
                  ))}
                </ul>
              </section>
            )}

            {hasSaved && (
              <section aria-label="Incomplete transfers">
                <SectionHeading title="Saved for later" />
                <ul className="flex flex-col gap-2">
                  {resumableUploads.map((job) => (
                    <ResumableUploadRow key={`job-${job.job_id}`} job={job} />
                  ))}
                  {resumableDownloads.map((job) => (
                    <ResumableDownloadRow
                      key={`dl-job-${job.job_id}`}
                      job={job}
                      channelID={app.activeChannelId}
                    />
                  ))}
                </ul>
              </section>
            )}

            {history.length > 0 && (
              <section aria-label="Recent transfers">
                <SectionHeading
                  title="Recent"
                  action={
                    <button
                      type="button"
                      onClick={clearFinishedTransfers}
                      className="cursor-pointer text-xs font-semibold text-white/45 hover:text-white"
                    >
                      Clear
                    </button>
                  }
                />
                <ul className="flex flex-col gap-2">
                  {history.map((record) => (
                    <TransferRow key={record.id} record={record} />
                  ))}
                </ul>
              </section>
            )}
          </>
        )}

        <p className="sr-only" aria-live="polite">
          {active.length > 0 ? `${active.length} active transfers` : ""}
        </p>
      </div>
    </div>
  );
}
