import { useEffect, useState } from "react";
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
import { createDrive, createSharedDriveAction, joinSharedDriveAction } from "@/state/flow";
import { useApp } from "@/state/store";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** Creates a personal or shared XepDrive, or joins one with an invite link. */
export default function CreateDriveDialog({ open, onOpenChange }: Props) {
  const app = useApp();
  const [title, setTitle] = useState("");
  const [requireApproval, setRequireApproval] = useState(false);
  const [inviteLink, setInviteLink] = useState("");

  useBackHandler(open, () => {
    onOpenChange(false);
    return true;
  });

  const busy = app.driveBusy;
  const hasPersonal = app.channels.some((channel) => channel.kind === "personal");

  useEffect(() => {
    if (!open) {
      setTitle("");
      setRequireApproval(false);
      setInviteLink("");
    }
  }, [open]);

  const close = () => {
    setTitle("");
    setRequireApproval(false);
    setInviteLink("");
    onOpenChange(false);
  };

  return (
    <GlassDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
        else onOpenChange(true);
      }}
    >
      <GlassDialogContent>
        <div className="max-h-[72vh] overflow-y-auto pr-0.5">
          <GlassDialogTitle>New XepDrive</GlassDialogTitle>
          <GlassDialogDescription>
            Create a private drive, start a shared drive, or join one with an invite link.
          </GlassDialogDescription>

          {!hasPersonal && (
            <section className="mt-4 flex flex-col gap-2">
              <h3 className="text-[11px] font-semibold tracking-wider text-white/40 uppercase">
                Personal drive
              </h3>
              <p className="text-[13px] leading-relaxed text-white/55">
                A private channel in your Telegram account, visible only to you.
              </p>
              <GlassButton
                size="lg"
                material="tinted"
                className="mt-1 w-full bg-[#4f7fe0] text-white"
                disabled={busy !== ""}
                onClick={() => {
                  void createDrive().then((ok) => {
                    if (ok) close();
                  });
                }}
              >
                {busy === "create-personal" ? "Creating…" : "Create New XepDrive"}
              </GlassButton>
            </section>
          )}

          {!hasPersonal && <div className="my-4 h-px bg-white/10" />}

          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void createSharedDriveAction(title, requireApproval).then((ok) => {
                if (ok) close();
              });
            }}
          >
            <h3 className="text-[11px] font-semibold tracking-wider text-white/40 uppercase">
              Shared drive
            </h3>
            <GlassInput
              value={title}
              onValueChange={setTitle}
              placeholder="Drive name"
              aria-label="Shared drive name"
              required
              className="w-full"
              clearLabel="Clear drive name"
            />
            <Checkbox
              checked={requireApproval}
              onChange={setRequireApproval}
              label="Require approval to join"
            />
            <GlassButton
              size="md"
              type="submit"
              className="self-end"
              disabled={busy !== "" || !title.trim()}
            >
              {busy === "create-shared" ? "Creating…" : "Create shared drive"}
            </GlassButton>
          </form>

          <div className="my-4 h-px bg-white/10" />

          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void joinSharedDriveAction(inviteLink).then((ok) => {
                if (ok) close();
              });
            }}
          >
            <h3 className="text-[11px] font-semibold tracking-wider text-white/40 uppercase">
              Join a drive
            </h3>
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
            <GlassButton
              size="md"
              type="submit"
              className="self-end"
              disabled={busy !== "" || !inviteLink.trim()}
            >
              {busy === "join" ? "Joining…" : "Join drive"}
            </GlassButton>
          </form>
        </div>

        <GlassDialogFooter>
          <GlassDialogClose>Cancel</GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}
