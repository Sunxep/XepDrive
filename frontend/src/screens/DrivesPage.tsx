import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Add01Icon,
  CloudServerIcon,
  Refresh01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { toast } from "@/components/liquid-glass/glass-toast";
import { GlassButton } from "@/components/liquid-glass";
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";
import CreateDriveDialog from "@/components/CreateDriveDialog";
import DriveCard from "@/components/DriveCard";
import { useBackHandler } from "@/lib/back";
import { copyText } from "@/lib/clipboard";
import { formatBytes, formatWhen } from "@/lib/format";
import {
  checkPendingJoinAction,
  leaveSharedDriveAction,
  loadDriveCandidates,
  recoverDriveAction,
  refreshDrives,
  removePendingJoinAction,
  switchChannel,
} from "@/state/flow";
import { useApp } from "@/state/store";
import type { ChannelInfo } from "../../bindings/TDrive/internal/app/models";

function SectionHeading({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 pb-2">
      <h2 className="text-[11px] font-semibold tracking-wider text-white/40 uppercase">{title}</h2>
      {action}
    </div>
  );
}

export default function DrivesPage() {
  const app = useApp();
  const [createOpen, setCreateOpen] = useState(false);
  const [leaving, setLeaving] = useState<ChannelInfo | null>(null);

  useBackHandler(leaving !== null, () => {
    setLeaving(null);
    return true;
  });

  // The pane stays mounted across tabs; close its dialogs when it is left.
  useEffect(() => {
    if (app.tab !== "drives") {
      setCreateOpen(false);
      setLeaving(null);
    }
  }, [app.tab]);

  const insets = app.safeArea;
  const busy = app.driveBusy;

  const copyInvite = async (channel: ChannelInfo) => {
    if (!channel.invite_link) return;
    if (await copyText(channel.invite_link)) {
      toast.success("Invite link copied");
    } else {
      toast.error("Could not copy the invite link");
    }
  };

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
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[22px] leading-tight font-semibold tracking-[-0.01em] text-white">
              Drives
            </h1>
            <p className="mt-0.5 truncate text-[13px] text-white/45">
              {app.channels.length} {app.channels.length === 1 ? "drive" : "drives"} ·{" "}
              {formatBytes(app.storageUsed)} used
            </p>
          </div>
          <GlassButton
            size="md"
            material="tinted"
            className="bg-[#4f7fe0] text-white"
            icon={<HugeiconsIcon icon={Add01Icon} />}
            iconPosition="start"
            onClick={() => setCreateOpen(true)}
          >
            New XepDrive
          </GlassButton>
        </header>

        {app.driveError && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-2xl border border-red-400/20 bg-red-400/[0.07] p-3.5 text-sm text-red-300"
          >
            <p className="min-w-0 flex-1 break-words">{app.driveError}</p>
            <button
              type="button"
              onClick={() => {
                void refreshDrives();
                void loadDriveCandidates();
              }}
              className="shrink-0 cursor-pointer text-xs font-semibold text-red-200/90 hover:text-white"
            >
              Retry
            </button>
          </div>
        )}

        <section>
          <SectionHeading title="Your drives" />
          {app.channels.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-8 text-center">
              <HugeiconsIcon icon={CloudServerIcon} className="size-7 text-white/35" />
              <p className="text-sm font-medium text-white/70">No drives yet</p>
              <p className="max-w-xs text-xs text-white/40">
                Create a personal or shared XepDrive, or recover an existing Telegram channel
                below.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {app.channels.map((channel) => {
                const isActive = Number(channel.id) === app.activeChannelId;
                const switching = busy === `switch:${channel.id}`;
                return (
                  <DriveCard
                    key={channel.id}
                    channel={channel}
                    active={isActive}
                    busyLabel={switching ? "Switching…" : ""}
                    onSwitch={() => void switchChannel(Number(channel.id))}
                    onCopyInvite={() => void copyInvite(channel)}
                    onLeave={() => setLeaving(channel)}
                  />
                );
              })}
            </div>
          )}
        </section>

        {app.pendingJoins.length > 0 && (
          <section>
            <SectionHeading title="Waiting for approval" />
            <div className="flex flex-col gap-2">
              {app.pendingJoins.map((pending) => {
                const checking = busy === `check:${pending.invite_hash}`;
                return (
                  <div
                    key={pending.invite_hash}
                    className="rounded-2xl border border-amber-300/20 bg-amber-300/[0.05] p-3.5"
                  >
                    <p className="truncate text-sm font-semibold text-white">{pending.title}</p>
                    <p className="mt-0.5 truncate text-xs text-white/45">
                      {pending.status === "pending" ? "Request pending" : pending.status}
                      {pending.last_error ? ` · ${pending.last_error}` : ""}
                    </p>
                    <div className="mt-3 flex justify-end gap-2">
                      <GlassButton
                        size="sm"
                        disabled={busy !== ""}
                        onClick={() => void removePendingJoinAction(pending)}
                      >
                        Forget
                      </GlassButton>
                      <GlassButton
                        size="sm"
                        material="tinted"
                        className="bg-[#3d63b8]/85 text-white"
                        disabled={busy !== ""}
                        onClick={() => void checkPendingJoinAction(pending)}
                      >
                        {checking ? "Checking…" : "Check status"}
                      </GlassButton>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <section>
          <SectionHeading
            title="Recover an existing channel"
            action={
              <GlassButton
                size="sm"
                className="w-9! px-0!"
                aria-label="Reload existing channels"
                icon={<HugeiconsIcon icon={Refresh01Icon} />}
                onClick={() => void loadDriveCandidates()}
              />
            }
          />
          {app.driveCandidatesLoading && app.driveCandidates.length === 0 ? (
            <p className="px-1 py-4 text-sm text-white/40">Looking for channels you created…</p>
          ) : app.driveCandidatesError ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-red-400/20 bg-red-400/[0.07] p-3.5 text-sm text-red-300">
              <p className="min-w-0 flex-1 break-words">{app.driveCandidatesError}</p>
              <button
                type="button"
                onClick={() => void loadDriveCandidates()}
                className="shrink-0 cursor-pointer text-xs font-semibold text-red-200/90 hover:text-white"
              >
                Retry
              </button>
            </div>
          ) : app.driveCandidates.length === 0 ? (
            <p className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-4 text-sm leading-relaxed text-white/45">
              No other channels found. Broadcast channels you own on Telegram show up here so
              they can be recovered as your drive.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {app.driveCandidates.map((candidate) => {
                const recovering = busy === `recover:${candidate.id}`;
                return (
                  <li
                    key={candidate.id}
                    className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.035] p-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="min-w-0 truncate text-sm font-semibold text-white">
                          {candidate.title}
                        </p>
                        {candidate.recommended && (
                          <span className="flex shrink-0 items-center gap-1 rounded-full border border-emerald-300/25 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                            <HugeiconsIcon icon={Tick02Icon} className="size-3" />
                            Suggested
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-white/45">
                        {candidate.created_at > 0
                          ? `Created ${formatWhen(candidate.created_at)}`
                          : "Existing channel"}
                        {candidate.has_activity ? " · Has files" : " · Empty"} · ID {candidate.id}
                      </p>
                    </div>
                    <GlassButton
                      size="md"
                      material="tinted"
                      className="shrink-0 bg-[#3d63b8]/85 text-white"
                      disabled={busy !== ""}
                      onClick={() => void recoverDriveAction(candidate)}
                    >
                      {recovering ? "Opening…" : "Use this drive"}
                    </GlassButton>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <CreateDriveDialog open={createOpen} onOpenChange={setCreateOpen} />

      <GlassDialog
        open={leaving !== null}
        onOpenChange={(open) => {
          if (!open) setLeaving(null);
        }}
      >
        <GlassDialogContent>
          <GlassDialogTitle>Leave this drive?</GlassDialogTitle>
          <GlassDialogDescription>
            You will leave “{leaving?.title}” in Telegram and its files are removed from this
            device. The channel itself is not deleted.
          </GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>Cancel</GlassDialogClose>
            <GlassDialogClose
              variant="destructive"
              onClick={() => {
                if (!leaving) return;
                const target = leaving;
                setLeaving(null);
                void leaveSharedDriveAction(Number(target.id), target.title);
              }}
            >
              Leave drive
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </div>
  );
}
