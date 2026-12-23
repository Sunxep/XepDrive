import { useEffect, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Add01Icon,
  Link04Icon,
  UserGroupIcon,
  UserIcon,
} from "@hugeicons/core-free-icons";
import { GlassButton } from "@/components/liquid-glass";
import { Checkbox } from "@/components/liquid-glass/controls/Checkbox";
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { useBackHandler } from "@/lib/back";
import {
  createPersonalDriveAction,
  createSharedDriveAction,
  joinSharedDriveAction,
} from "@/state/flow";
import { useApp } from "@/state/store";

export type CreateDriveMode = "personal" | "shared" | "join";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMode?: CreateDriveMode;
};

const TABS: { mode: CreateDriveMode; label: string; icon: typeof UserIcon }[] = [
  { mode: "personal", label: "Personal", icon: UserIcon },
  { mode: "shared", label: "Shared", icon: UserGroupIcon },
  { mode: "join", label: "Join", icon: Link04Icon },
];

/**
 * New XepDrive: create a personal drive with a chosen name, start a shared
 * drive, or join one with an invite link. Failed requests keep the entered
 * name so the user can retry without retyping it.
 */
export default function CreateDriveDialog({ open, onOpenChange, initialMode = "personal" }: Props) {
  const app = useApp();
  const [mode, setMode] = useState<CreateDriveMode>(initialMode);
  const [personalTitle, setPersonalTitle] = useState("XepDrive");
  const [sharedTitle, setSharedTitle] = useState("");
  const [requireApproval, setRequireApproval] = useState(false);
  const [inviteLink, setInviteLink] = useState("");
  const [attempted, setAttempted] = useState(false);

  useBackHandler(open, () => {
    onOpenChange(false);
    return true;
  });

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setPersonalTitle("XepDrive");
      setSharedTitle("");
      setRequireApproval(false);
      setInviteLink("");
      setAttempted(false);
    }
  }, [open, initialMode]);

  const busy = app.driveBusy;
  const hasPersonal = app.channels.some((channel) => channel.kind === "personal");
  const inlineError = attempted ? app.driveError : "";

  return (
    <GlassDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onOpenChange(false);
      }}
    >
      <GlassDialogContent>
        <div className="x-scroll max-h-[72vh] overflow-y-auto pr-0.5">
          <GlassDialogTitle>New XepDrive</GlassDialogTitle>
          <GlassDialogDescription>
            A XepDrive is stored in a Telegram channel you control. Nothing leaves Telegram.
          </GlassDialogDescription>

          <div
            role="tablist"
            aria-label="Drive type"
            className="mt-4 grid grid-cols-3 gap-1 rounded-2xl border border-[var(--x-border)] bg-[var(--x-panel)] p-1"
          >
            {TABS.map((tab) => {
              const active = mode === tab.mode;
              return (
                <button
                  key={tab.mode}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setMode(tab.mode);
                    setAttempted(false);
                  }}
                  className={`flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl text-[13px] font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--x-ring)] ${
                    active
                      ? "border border-[var(--x-border-strong)] bg-[var(--x-panel-strong)] text-[var(--x-text)]"
                      : "text-[var(--x-muted)] hover:text-[var(--x-text)]"
                  }`}
                >
                  <HugeiconsIcon icon={tab.icon} className="size-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {mode === "personal" && (
            <div className="mt-4 flex flex-col gap-3">
              <p className="text-[13px] leading-relaxed text-[var(--x-muted)]">
                {hasPersonal
                  ? "Your account already has a personal XepDrive. Creating another one makes a new private Telegram channel and switches to it."
                  : "Creates a private Telegram channel for your files and switches to it automatically."}
              </p>
              <form
                className="flex flex-col gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  setAttempted(true);
                  void createPersonalDriveAction(personalTitle).then((ok) => {
                    if (ok) onOpenChange(false);
                  });
                }}
              >
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-[var(--x-muted)]">XepDrive name</span>
                  <GlassInput
                    value={personalTitle}
                    onValueChange={setPersonalTitle}
                    placeholder="e.g. My XepDrive"
                    aria-label="XepDrive name"
                    required
                    maxLength={128}
                    className="w-full"
                    clearLabel="Clear drive name"
                  />
                </label>
                {inlineError && (
                  <p role="alert" className="x-alert-error px-3 py-2 text-sm">
                    {inlineError}
                  </p>
                )}
                <div className="flex items-center justify-end gap-2">
                  <GlassButton size="md" type="button" onClick={() => onOpenChange(false)}>
                    Cancel
                  </GlassButton>
                  <GlassButton
                    size="md"
                    type="submit"
                    material="tinted"
                    className="bg-[var(--x-accent)]! text-[var(--x-accent-ink)]!"
                    icon={<HugeiconsIcon icon={Add01Icon} />}
                    iconPosition="start"
                    disabled={busy !== "" || !personalTitle.trim()}
                  >
                    {busy === "create-personal"
                      ? "Creating…"
                      : inlineError
                        ? "Retry create"
                        : "Create XepDrive"}
                  </GlassButton>
                </div>
              </form>
            </div>
          )}

          {mode === "shared" && (
            <div className="mt-4 flex flex-col gap-3">
              <p className="text-[13px] leading-relaxed text-[var(--x-muted)]">
                Shared drives are Telegram groups with an invite link. Members can add and manage
                files according to their permissions.
              </p>
              <form
                className="flex flex-col gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  setAttempted(true);
                  void createSharedDriveAction(sharedTitle, requireApproval).then((ok) => {
                    if (ok) onOpenChange(false);
                  });
                }}
              >
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-[var(--x-muted)]">Drive name</span>
                  <GlassInput
                    value={sharedTitle}
                    onValueChange={setSharedTitle}
                    placeholder="Shared drive name"
                    aria-label="Shared drive name"
                    required
                    maxLength={128}
                    className="w-full"
                    clearLabel="Clear drive name"
                  />
                </label>
                <Checkbox
                  checked={requireApproval}
                  onChange={setRequireApproval}
                  label="Require approval to join"
                />
                {inlineError && (
                  <p role="alert" className="x-alert-error px-3 py-2 text-sm">
                    {inlineError}
                  </p>
                )}
                <div className="flex items-center justify-end gap-2">
                  <GlassButton size="md" type="button" onClick={() => onOpenChange(false)}>
                    Cancel
                  </GlassButton>
                  <GlassButton
                    size="md"
                    type="submit"
                    material="tinted"
                    className="bg-[var(--x-accent)]! text-[var(--x-accent-ink)]!"
                    disabled={busy !== "" || !sharedTitle.trim()}
                  >
                    {busy === "create-shared"
                      ? "Creating…"
                      : inlineError
                        ? "Retry create"
                        : "Create shared drive"}
                  </GlassButton>
                </div>
              </form>
            </div>
          )}

          {mode === "join" && (
            <div className="mt-4 flex flex-col gap-3">
              <p className="text-[13px] leading-relaxed text-[var(--x-muted)]">
                Paste a Telegram invite link to join a shared XepDrive. If the drive requires
                approval, the request appears on Drives until an admin accepts it.
              </p>
              <form
                className="flex flex-col gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  setAttempted(true);
                  void joinSharedDriveAction(inviteLink).then((ok) => {
                    if (ok) onOpenChange(false);
                  });
                }}
              >
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-[var(--x-muted)]">Invite link</span>
                  <GlassInput
                    value={inviteLink}
                    onValueChange={setInviteLink}
                    placeholder="https://t.me/+…"
                    aria-label="Invite link"
                    inputMode="url"
                    required
                    className="w-full"
                    clearLabel="Clear invite link"
                  />
                </label>
                {inlineError && (
                  <p role="alert" className="x-alert-error px-3 py-2 text-sm">
                    {inlineError}
                  </p>
                )}
                <div className="flex items-center justify-end gap-2">
                  <GlassButton size="md" type="button" onClick={() => onOpenChange(false)}>
                    Cancel
                  </GlassButton>
                  <GlassButton
                    size="md"
                    type="submit"
                    material="tinted"
                    className="bg-[var(--x-accent)]! text-[var(--x-accent-ink)]!"
                    disabled={busy !== "" || !inviteLink.trim()}
                  >
                    {busy === "join"
                      ? "Joining…"
                      : inlineError
                        ? "Retry join"
                        : "Join drive"}
                  </GlassButton>
                </div>
              </form>
            </div>
          )}
        </div>

        <GlassDialogFooter>
          <GlassDialogClose>Close</GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}
