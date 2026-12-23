import { useEffect, useMemo } from "react";
import type { ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AlertCircleIcon,
  ArrowDataTransferVerticalIcon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Download01Icon,
  PauseIcon,
  PlayIcon,
  Refresh01Icon,
  Share01Icon,
  Upload01Icon,
} from "@hugeicons/core-free-icons";
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem } from "@/components/liquid-glass";
import { errText, formatBytes } from "@/lib/format";
import {
  cancelResumableUploadAction,
  cancelTransferAction,
  clearFinishedTransfers,
  discardResumableDownloadAction,
  loadResumableTransfers,
  pauseResumableDownloadAction,
  pauseResumableUploadAction,
  resumeResumableDownloadAction,
  resumeResumableUploadAction,
  retryTransferAction,
  sharePath,
} from "@/state/flow";
import { useApp, type TransferRecord } from "@/state/store";
import type { ResumableDownload, ResumableUpload } from "../../bindings/TDrive/backend/services/file/models";

function SectionHeading({ title, count, action }: { title: string; count: number; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 pb-2">
      <h2 className="x-section-label">
        {title} <span className="ml-1 opacity-70">{count}</span>
      </h2>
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
      className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--x-panel-strong)]"
    >
      <div
        className="h-full origin-left rounded-full bg-[var(--x-silver)] transition-transform duration-200 ease-out will-change-transform motion-reduce:transition-none"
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
      ? "text-[var(--x-silver)]"
      : record.status === "done"
        ? "text-[var(--x-ok)]"
        : record.status === "error"
          ? "text-[var(--x-danger)]"
          : "text-[var(--x-faint)]";
  const meta = active
    ? record.message || `${isUpload ? "Uploading" : "Downloading"} · ${record.percent}%`
    : record.status === "done"
      ? record.message || "Completed"
      : record.status === "canceled"
        ? "Canceled"
        : `Failed${record.message ? ` · ${record.message}` : ""}`;

  return (
    <li className="x-panel p-3.5">
      <div className="flex items-start gap-3">
        <span className="x-icon-tile size-10">
          <HugeiconsIcon icon={isUpload ? Upload01Icon : Download01Icon} className={`size-5 ${tone}`} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--x-text)]">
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
            {!active && record.status === "error" && record.kind === "download" && record.retryFile && (
              <GlassButton size="sm" className="shrink-0" onClick={() => void retryTransferAction(record)}>
                Retry
              </GlassButton>
            )}
          </div>
          <p
            className={`mt-0.5 text-xs break-words ${
              record.status === "error" ? "text-[var(--x-danger)]" : "text-[var(--x-muted)]"
            }`}
          >
            {meta}
          </p>
          {!active && record.status === "error" && record.kind === "upload" && (
            <p className="mt-1 text-xs leading-relaxed text-[var(--x-faint)]">
              Start the upload again from Home to retry it; the local source file was not retained.
            </p>
          )}
          {active && <ProgressBar percent={record.percent} />}
        </div>
      </div>
    </li>
  );
}

const UPLOAD_LABELS: Record<string, string> = {
  paused: "Paused",
  uploading: "Uploading",
  needs_source: "Source file unavailable",
  uncertain: "Upload state uncertain",
  uncertain_manifest: "Upload needs verification",
  restart_required: "Restart required",
  waiting_network: "Waiting for connection",
  completed: "Completed",
  canceling: "Canceling…",
};

const DOWNLOAD_LABELS: Record<string, string> = {
  paused: "Paused",
  downloading: "Downloading",
  waiting_network: "Waiting for connection",
  waiting_unlock: "Waiting for encryption unlock",
  needs_destination: "Destination unavailable",
  source_changed: "Source changed on Telegram",
  verifying: "Verifying download",
  saving: "Saving file",
  completed: "Completed",
  error: "Failed",
};

function uploadExplanation(job: ResumableUpload): string {
  if (job.error) return errText(job.error);
  switch (job.status) {
    case "needs_source":
      return "The original local file is missing or changed. Upload it again from Home.";
    case "uncertain":
    case "uncertain_manifest":
      return "Telegram's response was unclear. Retry to verify existing parts before sending more data.";
    case "restart_required":
      return "Parts on Telegram don't match the original file. Cancel and upload the file again.";
    case "waiting_network":
      return "The connection dropped. Resume when you're back online.";
    case "canceling":
      return "Cleaning up uploaded parts on Telegram…";
    default:
      return "";
  }
}

function downloadExplanation(job: ResumableDownload): string {
  if (job.error) return errText(job.error);
  switch (job.status) {
    case "needs_destination":
      return "The original save location is no longer available. Cancel and download again to choose a new place.";
    case "source_changed":
      return "The file changed on Telegram after the download started. Cancel and download it again.";
    case "waiting_network":
      return "The connection dropped. Resume when you're back online.";
    case "waiting_unlock":
      return "Unlock your XepDrive encryption to continue this download.";
    case "error":
      return "The download stopped before finishing. Retry to continue from verified bytes.";
    default:
      return "";
  }
}

function resumableUploadBucket(status: string): "active" | "completed" | "failed" {
  if (status === "completed") return "completed";
  if (
    status === "needs_source" ||
    status === "restart_required" ||
    status === "uncertain" ||
    status === "uncertain_manifest"
  ) {
    return "failed";
  }
  return "active";
}

function resumableDownloadBucket(status: string): "active" | "completed" | "failed" {
  if (status === "completed") return "completed";
  if (
    status === "error" ||
    status === "needs_destination" ||
    status === "source_changed"
  ) {
    return "failed";
  }
  return "active";
}

function JobActions({ children }: { children: ReactNode }) {
  return <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">{children}</div>;
}

function ResumableUploadRow({ job }: { job: ResumableUpload }) {
  const percent =
    job.stored_size > 0 ? Math.round((job.confirmed_bytes / job.stored_size) * 100) : 0;
  const bucket = resumableUploadBucket(job.status);
  const canPause = job.status === "uploading";
  const canResume =
    job.status === "paused" ||
    job.status === "waiting_network" ||
    job.status === "uncertain" ||
    job.status === "uncertain_manifest";
  const explanation = uploadExplanation(job);

  return (
    <li className="x-panel p-3.5">
      <div className="flex items-start gap-3">
        <span className="x-icon-tile size-10">
          <HugeiconsIcon
            icon={
              bucket === "completed"
                ? CheckmarkCircle02Icon
                : bucket === "failed"
                  ? AlertCircleIcon
                  : Upload01Icon
            }
            className={`size-5 ${
              bucket === "failed"
                ? "text-[var(--x-danger)]"
                : bucket === "completed"
                  ? "text-[var(--x-ok)]"
                  : "text-[var(--x-silver)]"
            }`}
          />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--x-text)]">
              {job.name}
            </p>
            <JobActions>
              {canPause && (
                <GlassButton
                  size="sm"
                  onClick={() => void pauseResumableUploadAction(job)}
                  icon={<HugeiconsIcon icon={PauseIcon} />}
                  iconPosition="start"
                >
                  Pause
                </GlassButton>
              )}
              {canResume && (
                <GlassButton
                  size="sm"
                  onClick={() => void resumeResumableUploadAction(job)}
                  icon={<HugeiconsIcon icon={PlayIcon} />}
                  iconPosition="start"
                >
                  Resume
                </GlassButton>
              )}
              {bucket !== "completed" && job.status !== "canceling" && (
                <GlassButton
                  size="sm"
                  onClick={() => void cancelResumableUploadAction(job)}
                  icon={<HugeiconsIcon icon={Cancel01Icon} />}
                  iconPosition="start"
                >
                  Cancel
                </GlassButton>
              )}
            </JobActions>
          </div>
          <p className="mt-0.5 text-xs text-[var(--x-muted)]">
            Upload · {formatBytes(job.confirmed_bytes)} of {formatBytes(job.stored_size || job.size)}
            {job.status ? ` · ${UPLOAD_LABELS[job.status] ?? job.status}` : ""}
          </p>
          {explanation && (
            <p
              className={`mt-1 text-xs leading-relaxed ${
                bucket === "failed" ? "text-[var(--x-danger)]" : "text-[var(--x-faint)]"
              }`}
            >
              {explanation}
            </p>
          )}
          {bucket === "active" && <ProgressBar percent={percent} />}
        </div>
      </div>
    </li>
  );
}

function ResumableDownloadRow({ job }: { job: ResumableDownload }) {
  const percent =
    job.total_bytes > 0 ? Math.round((job.verified_bytes / job.total_bytes) * 100) : 0;
  const bucket = resumableDownloadBucket(job.status);
  const channelID = job.channel_id;
  const canPause = job.status === "downloading";
  const canResume =
    job.status === "paused" || job.status === "error" || job.status === "waiting_network";
  const explanation = downloadExplanation(job);
  const done = job.status === "completed";

  return (
    <li className="x-panel p-3.5">
      <div className="flex items-start gap-3">
        <span className="x-icon-tile size-10">
          <HugeiconsIcon
            icon={
              done
                ? CheckmarkCircle02Icon
                : bucket === "failed"
                  ? AlertCircleIcon
                  : job.status === "paused"
                    ? Clock01Icon
                    : Download01Icon
            }
            className={`size-5 ${
              done
                ? "text-[var(--x-ok)]"
                : bucket === "failed"
                  ? "text-[var(--x-danger)]"
                  : "text-[var(--x-silver)]"
            }`}
          />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--x-text)]">
              {job.name}
            </p>
            <JobActions>
              {canPause && (
                <GlassButton
                  size="sm"
                  onClick={() => void pauseResumableDownloadAction(job)}
                  icon={<HugeiconsIcon icon={PauseIcon} />}
                  iconPosition="start"
                >
                  Pause
                </GlassButton>
              )}
              {canResume && (
                <GlassButton
                  size="sm"
                  onClick={() => void resumeResumableDownloadAction(job)}
                  icon={<HugeiconsIcon icon={PlayIcon} />}
                  iconPosition="start"
                >
                  Resume
                </GlassButton>
              )}
              {done && job.saved_path && (
                <GlassButton
                  size="sm"
                  onClick={() => void sharePath(job.saved_path!)}
                  icon={<HugeiconsIcon icon={Share01Icon} />}
                  iconPosition="start"
                >
                  Share
                </GlassButton>
              )}
              {!done && (
                <GlassButton
                  size="sm"
                  onClick={() => void discardResumableDownloadAction(channelID, job.job_id)}
                  icon={<HugeiconsIcon icon={Cancel01Icon} />}
                  iconPosition="start"
                >
                  Cancel
                </GlassButton>
              )}
            </JobActions>
          </div>
          <p className="mt-0.5 text-xs text-[var(--x-muted)]">
            Download · {formatBytes(job.verified_bytes)} of {formatBytes(job.total_bytes)}
            {job.status ? ` · ${DOWNLOAD_LABELS[job.status] ?? job.status}` : ""}
          </p>
          {explanation && !done && (
            <p
              className={`mt-1 text-xs leading-relaxed ${
                bucket === "failed" ? "text-[var(--x-danger)]" : "text-[var(--x-faint)]"
              }`}
            >
              {explanation}
            </p>
          )}
          {done && job.saved_path && (
            <p className="mt-1 truncate text-xs text-[var(--x-faint)]">{job.saved_path}</p>
          )}
          {bucket === "active" && <ProgressBar percent={percent} />}
        </div>
      </div>
    </li>
  );
}

function EmptySection({ text }: { text: string }) {
  return <p className="x-panel px-3.5 py-4 text-center text-xs text-[var(--x-faint)]">{text}</p>;
}

export default function TransfersPage() {
  const app = useApp();
  const insets = app.safeArea;
  const activeDrive = app.channels.find((c) => Number(c.id) === app.activeChannelId);
  // Refresh saved jobs when this tab becomes active (setTab also triggers it;
  // this covers direct state changes and returning from a drive switch).
  useEffect(() => {
    if (app.tab === "transfers") void loadResumableTransfers();
  }, [app.tab]);

  const active = useMemo(() => app.transfers.filter((r) => r.status === "active"), [app.transfers]);
  const completedTransient = useMemo(
    () =>
      app.transfers
        .filter((r) => r.status === "done")
        .slice()
        .sort((a, b) => b.finishedAt - a.finishedAt),
    [app.transfers],
  );
  const failedTransient = useMemo(
    () =>
      app.transfers
        .filter((r) => r.status === "error" || r.status === "canceled")
        .slice()
        .sort((a, b) => b.finishedAt - a.finishedAt),
    [app.transfers],
  );

  const representedJobIDs = useMemo(
    () => new Set(app.transfers.map((r) => r.jobID).filter((id): id is string => !!id)),
    [app.transfers],
  );
  const transientUploadIDs = useMemo(
    () =>
      new Set(
        app.transfers
          .filter((r) => r.kind === "upload" && r.uploadID !== undefined)
          .map((r) => r.uploadID as number),
      ),
    [app.transfers],
  );

  const resumableUploads = useMemo(
    () =>
      app.resumableUploads.filter(
        (job) =>
          !representedJobIDs.has(job.job_id) &&
          !(job.upload_id != null && transientUploadIDs.has(job.upload_id)),
      ),
    [app.resumableUploads, representedJobIDs, transientUploadIDs],
  );
  const resumableDownloads = useMemo(
    () => app.resumableDownloads.filter((job) => !representedJobIDs.has(job.job_id)),
    [app.resumableDownloads, representedJobIDs],
  );

  const activeUploadJobs = resumableUploads.filter((j) => resumableUploadBucket(j.status) === "active");
  const failedUploadJobs = resumableUploads.filter((j) => resumableUploadBucket(j.status) === "failed");
  const completedUploadJobs = resumableUploads.filter(
    (j) => resumableUploadBucket(j.status) === "completed",
  );
  const activeDownloadJobs = resumableDownloads.filter(
    (j) => resumableDownloadBucket(j.status) === "active",
  );
  const failedDownloadJobs = resumableDownloads.filter(
    (j) => resumableDownloadBucket(j.status) === "failed",
  );
  const completedDownloadJobs = resumableDownloads.filter(
    (j) => resumableDownloadBucket(j.status) === "completed",
  );

  const activeCount = active.length + activeUploadJobs.length + activeDownloadJobs.length;
  const completedCount =
    completedTransient.length + completedUploadJobs.length + completedDownloadJobs.length;
  const failedCount = failedTransient.length + failedUploadJobs.length + failedDownloadJobs.length;
  const isEmpty =
    activeCount === 0 &&
    completedCount === 0 &&
    failedCount === 0 &&
    !app.resumableLoading &&
    !app.resumableError;

  return (
    <div
      className="x-scroll h-full overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]"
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
            <h1 className="x-page-title">Transfers</h1>
            <p className="mt-0.5 truncate text-[13px] text-[var(--x-muted)]">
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

        {app.resumableError && (
          <div role="alert" className="x-alert-error flex items-start justify-between gap-3 p-3.5 text-sm">
            <p className="min-w-0 flex-1 break-words">{app.resumableError}</p>
            <button
              type="button"
              onClick={() => void loadResumableTransfers()}
              className="shrink-0 cursor-pointer text-xs font-semibold underline underline-offset-2 hover:opacity-80"
            >
              Retry
            </button>
          </div>
        )}

        {app.resumableLoading && isEmpty ? (
          <p className="px-1 py-8 text-center text-sm text-[var(--x-muted)]">Checking transfers…</p>
        ) : isEmpty ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-16 text-center">
            <div className="x-icon-tile size-14 rounded-2xl">
              <HugeiconsIcon
                icon={ArrowDataTransferVerticalIcon}
                className="size-7 text-[var(--x-silver)]"
              />
            </div>
            <p className="text-sm font-medium text-[var(--x-text)]">No transfers yet</p>
            <p className="max-w-xs text-xs leading-relaxed text-[var(--x-muted)]">
              Uploads and downloads you start from any XepDrive appear here with live progress.
            </p>
          </div>
        ) : (
          <>
            <section aria-label="Active Transfers">
              <SectionHeading title="Active Transfers" count={activeCount} />
              {activeCount === 0 ? (
                <EmptySection text="Nothing is transferring right now." />
              ) : (
                <ul className="flex flex-col gap-2">
                  {active.map((record) => (
                    <TransferRow key={record.id} record={record} />
                  ))}
                  {activeUploadJobs.map((job) => (
                    <ResumableUploadRow key={`job-${job.job_id}`} job={job} />
                  ))}
                  {activeDownloadJobs.map((job) => (
                    <ResumableDownloadRow key={`dl-job-${job.job_id}`} job={job} />
                  ))}
                </ul>
              )}
            </section>

            <section aria-label="Completed">
              <SectionHeading title="Completed" count={completedCount} />
              {completedCount === 0 ? (
                <EmptySection text="Finished transfers appear here." />
              ) : (
                <ul className="flex flex-col gap-2">
                  {completedTransient.map((record) => (
                    <TransferRow key={record.id} record={record} />
                  ))}
                  {completedUploadJobs.map((job) => (
                    <ResumableUploadRow key={`job-${job.job_id}`} job={job} />
                  ))}
                  {completedDownloadJobs.map((job) => (
                    <ResumableDownloadRow key={`dl-job-${job.job_id}`} job={job} />
                  ))}
                </ul>
              )}
            </section>

            <section aria-label="Failed and Cancelled">
              <SectionHeading title="Failed & Cancelled" count={failedCount} />
              {failedCount === 0 ? (
                <EmptySection text="Failed or canceled transfers appear here with an explanation." />
              ) : (
                <ul className="flex flex-col gap-2">
                  {failedTransient.map((record) => (
                    <TransferRow key={record.id} record={record} />
                  ))}
                  {failedUploadJobs.map((job) => (
                    <ResumableUploadRow key={`job-${job.job_id}`} job={job} />
                  ))}
                  {failedDownloadJobs.map((job) => (
                    <ResumableDownloadRow key={`dl-job-${job.job_id}`} job={job} />
                  ))}
                </ul>
              )}
            </section>

            {(completedTransient.length > 0 || failedTransient.length > 0) && (
              <div>
                <GlassButton size="sm" onClick={clearFinishedTransfers}>
                  Clear finished history
                </GlassButton>
              </div>
            )}
          </>
        )}

        <p className="sr-only" aria-live="polite">
          {activeCount > 0 ? `${activeCount} active transfers` : ""}
        </p>
      </div>
    </div>
  );
}
