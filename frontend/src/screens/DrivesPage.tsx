import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Add01Icon,
  CloudServerIcon,
  Copy01Icon,
  HardDriveIcon,
  UserGroupIcon,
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
import { GlassInput } from "@/components/liquid-glass/glass-input";
import CreateDriveDialog from "@/components/CreateDriveDialog";
import DriveCard from "@/components/DriveCard";
import { useBackHandler } from "@/lib/back";
import { copyText } from "@/lib/clipboard";
import { formatBytes } from "@/lib/format";
import {
  checkPendingJoinAction,
  leaveSharedDriveAction,
  refreshDrives,
  removePendingJoinAction,
  removeSharedDriveAction,
  renameDriveAction,
  switchChannel,
} from "@/state/flow";
import { useApp } from "@/state/store";
import type { ChannelInfo } from "../../bindings/TDrive/internal/app/models";

function SectionHeading({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 pb-2">
      <h2 className="x-section-label">{title}</h2>
      {action}
    </div>
  );
}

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

export default function DrivesPage() {
  const app = useApp();
  const [createOpen, setCreateOpen] = useState(false);
  const [leaving, setLeaving] = useState<ChannelInfo | null>(null);
  const [removing, setRemoving] = useState<ChannelInfo | null>(null);
  const [renaming, setRenaming] = useState<ChannelInfo | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renameBusy, setRenameBusy] = useState(false);
  const [details, setDetails] = useState<ChannelInfo | null>(null);

  useBackHandler(leaving !== null, () => {
    setLeaving(null);
    return true;
  });
  useBackHandler(removing !== null, () => {
    setRemoving(null);
    return true;
  });
  useBackHandler(renaming !== null, () => {
    setRenaming(null);
    return true;
  });
  useBackHandler(details !== null, () => {
    setDetails(null);
    return true;
  });

  // The pane stays mounted across tabs; close its dialogs when it is left.
  useEffect(() => {
    if (app.tab !== "drives") {
      setCreateOpen(false);
      setLeaving(null);
      setRemoving(null);
      setRenaming(null);
      setDetails(null);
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
      className="x-scroll h-full overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]"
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
            <h1 className="x-page-title">Drives</h1>
            <p className="mt-0.5 truncate text-[13px] text-[var(--x-muted)]">
              {app.channels.length} {app.channels.length === 1 ? "drive" : "drives"} ·{" "}
              {formatBytes(app.storageUsed)} used
            </p>
          </div>
          <GlassButton
            size="md"
            material="tinted"
            className="shrink-0 bg-[var(--x-accent)]! text-[var(--x-accent-ink)]!"
            icon={<HugeiconsIcon icon={Add01Icon} />}
            iconPosition="start"
            onClick={() => setCreateOpen(true)}
          >
            New XepDrive
          </GlassButton>
        </header>

        {app.driveError && (
          <div role="alert" className="x-alert-error flex items-start justify-between gap-3 p-3.5 text-sm">
            <p className="min-w-0 flex-1 break-words">{app.driveError}</p>
            <button
              type="button"
              onClick={() => void refreshDrives()}
              className="shrink-0 cursor-pointer text-xs font-semibold underline underline-offset-2 hover:opacity-80"
            >
              Retry
            </button>
          </div>
        )}

        <section>
          <SectionHeading title="Your drives" />
          {app.channels.length === 0 ? (
            <div className="x-panel flex flex-col items-center gap-2 px-4 py-8 text-center">
              <HugeiconsIcon icon={CloudServerIcon} className="size-7 text-[var(--x-faint)]" />
              <p className="text-sm font-medium text-[var(--x-text)]">No drives yet</p>
              <p className="max-w-xs text-xs leading-relaxed text-[var(--x-muted)]">
                Create a personal or shared XepDrive, or recover an existing Telegram channel from
                Account → Advanced settings.
              </p>
              <GlassButton
                size="md"
                material="tinted"
                className="mt-2 bg-[var(--x-accent)]! text-[var(--x-accent-ink)]!"
                icon={<HugeiconsIcon icon={Add01Icon} />}
                iconPosition="start"
                onClick={() => setCreateOpen(true)}
              >
                New XepDrive
              </GlassButton>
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
                    onRename={() => {
                      setRenameValue(channel.title);
                      setRenaming(channel);
                    }}
                    onDetails={() => setDetails(channel)}
                    onRemove={() => setRemoving(channel)}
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
                    className="rounded-2xl border border-[var(--x-border)] bg-[var(--x-panel)] p-3.5"
                  >
                    <p className="truncate text-sm font-semibold text-[var(--x-text)]">
                      {pending.title}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[var(--x-muted)]">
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
                        className="bg-[var(--x-accent)]! text-[var(--x-accent-ink)]!"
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

        <p className="px-1 text-xs leading-relaxed text-[var(--x-faint)]">
          Renaming updates the Telegram channel title. Leaving or removing a shared drive never
          deletes the Telegram group. Channel recovery and Trash live in Account → Advanced
          settings.
        </p>
      </div>

      <CreateDriveDialog open={createOpen} onOpenChange={setCreateOpen} initialMode="personal" />

      <GlassDialog
        open={renaming !== null}
        onOpenChange={(open) => {
          if (!open) setRenaming(null);
        }}
      >
        <GlassDialogContent>
          <GlassDialogTitle className="truncate">Rename drive</GlassDialogTitle>
          <GlassDialogDescription>
            Updates the title of this channel on Telegram and in XepDrive.
          </GlassDialogDescription>
          <form
            className="mt-3 flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const target = renaming;
              const name = renameValue.trim();
              if (!target || !name || renameBusy) return;
              setRenameBusy(true);
              void renameDriveAction(Number(target.id), name).then((ok) => {
                setRenameBusy(false);
                if (ok) setRenaming(null);
              });
            }}
          >
            <GlassInput
              value={renameValue}
              onValueChange={setRenameValue}
              aria-label="Drive name"
              placeholder="Drive name"
              required
              maxLength={128}
              className="w-full"
              clearLabel="Clear drive name"
              autoFocus
            />
            <GlassDialogFooter>
              <GlassDialogClose>Cancel</GlassDialogClose>
              <GlassButton
                size="md"
                type="submit"
                material="tinted"
                className="bg-[var(--x-accent)]! text-[var(--x-accent-ink)]!"
                disabled={renameBusy || busy !== "" || !renameValue.trim()}
              >
                {renameBusy ? "Saving…" : "Rename"}
              </GlassButton>
            </GlassDialogFooter>
          </form>
        </GlassDialogContent>
      </GlassDialog>

      <GlassDialog
        open={details !== null}
        onOpenChange={(open) => {
          if (!open) setDetails(null);
        }}
      >
        <GlassDialogContent>
          <div className="flex items-center gap-3">
            <span className="x-icon-tile size-11">
              <HugeiconsIcon
                icon={details?.kind === "personal" ? HardDriveIcon : UserGroupIcon}
                className="size-5"
              />
            </span>
            <div className="min-w-0 flex-1">
              <GlassDialogTitle className="truncate">{details?.title}</GlassDialogTitle>
              <GlassDialogDescription>Drive details</GlassDialogDescription>
            </div>
          </div>
          {details && (
            <>
              <dl className="mt-4 divide-y divide-[var(--x-border)] rounded-2xl border border-[var(--x-border)] bg-[var(--x-panel)] px-3.5">
                <DetailRow label="Type" value={details.kind === "personal" ? "Personal XepDrive" : "Shared XepDrive"} />
                <DetailRow label="Status" value={Number(details.id) === app.activeChannelId ? "Active drive" : "Available to switch"} />
                <DetailRow label="Telegram channel ID" value={String(details.id)} />
                <DetailRow
                  label="Invite link"
                  value={details.invite_link ? "Available" : "Not cached in XepDrive"}
                />
              </dl>
              {details.invite_link && (
                <div className="mt-3 flex items-center gap-2">
                  <GlassButton
                    size="sm"
                    icon={<HugeiconsIcon icon={Copy01Icon} />}
                    iconPosition="start"
                    onClick={() => void copyInvite(details)}
                  >
                    Copy invite link
                  </GlassButton>
                </div>
              )}
              <p className="mt-3 text-xs leading-relaxed text-[var(--x-muted)]">
                XepDrive can rename, leave, or remove shared drives locally. Permanently deleting
                the underlying Telegram channel isn&apos;t supported in the app yet — manage the
                channel itself in Telegram if you need to delete it.
              </p>
            </>
          )}
          <GlassDialogFooter>
            <GlassDialogClose>Done</GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

      <GlassDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
      >
        <GlassDialogContent>
          <GlassDialogTitle>Remove from XepDrive?</GlassDialogTitle>
          <GlassDialogDescription>
            “{removing?.title}” will be removed from XepDrive&apos;s index and local data on this
            device. You stay a member of the Telegram group, and the channel and its files are left
            untouched on Telegram. You can join it again with its invite link.
          </GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>Cancel</GlassDialogClose>
            <GlassButton
              size="md"
              material="tinted"
              className="bg-[var(--x-danger)]! text-white!"
              disabled={busy !== ""}
              onClick={() => {
                if (!removing) return;
                const target = removing;
                setRemoving(null);
                void removeSharedDriveAction(Number(target.id), target.title);
              }}
            >
              Remove from XepDrive
            </GlassButton>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

      <GlassDialog
        open={leaving !== null}
        onOpenChange={(open) => {
          if (!open) setLeaving(null);
        }}
      >
        <GlassDialogContent>
          <GlassDialogTitle>Leave this drive?</GlassDialogTitle>
          <GlassDialogDescription>
            You will leave “{leaving?.title}” in Telegram, so you lose access to it unless you are
            invited again. The channel itself is not deleted, and files stay on Telegram for other
            members. Its local XepDrive index is removed from this device.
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
