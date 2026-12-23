import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, FolderAddIcon } from "@hugeicons/core-free-icons";
import { GlassButton } from "@/components/liquid-glass";
import CreateDriveDialog from "@/components/CreateDriveDialog";
import { setTab } from "@/state/flow";
import { useApp } from "@/state/store";

/** Shown on Home when the signed-in account has no active drive yet. */
export default function EmptyDriveState() {
  const app = useApp();
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 px-2 pb-24 text-center">
      <div className="x-panel-strong relative flex size-24 items-center justify-center rounded-[28px]">
        <div
          aria-hidden
          className="absolute inset-0 rounded-[28px] bg-gradient-to-br from-white/12 via-transparent to-transparent"
        />
        <HugeiconsIcon icon={FolderAddIcon} className="relative size-10 text-[var(--x-silver)]" />
      </div>
      <div>
        <h2 className="x-heading text-xl font-semibold">Create your XepDrive</h2>
        <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-[var(--x-muted)]">
          XepDrive keeps your files in a private Telegram channel of your own. Create one to start
          uploading, or recover an existing channel from Account settings.
        </p>
      </div>
      {app.driveSetupError && (
        <p role="alert" className="x-alert-error max-w-xs px-3 py-2 text-sm">
          {app.driveSetupError}
        </p>
      )}
      <GlassButton
        size="lg"
        material="tinted"
        className="bg-[var(--x-accent)]! text-[var(--x-accent-ink)]!"
        icon={<HugeiconsIcon icon={Add01Icon} />}
        iconPosition="start"
        onClick={() => setCreateOpen(true)}
      >
        Create New XepDrive
      </GlassButton>
      <button
        type="button"
        onClick={() => setTab("account")}
        className="x-input-link text-sm font-medium"
      >
        Recover an existing channel
      </button>
      <CreateDriveDialog open={createOpen} onOpenChange={setCreateOpen} initialMode="personal" />
    </div>
  );
}
