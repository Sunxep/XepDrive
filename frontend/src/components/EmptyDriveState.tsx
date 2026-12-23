import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, FolderAddIcon } from "@hugeicons/core-free-icons";
import { GlassButton } from "@/components/liquid-glass";
import { createDrive, setTab } from "@/state/flow";
import { useApp } from "@/state/store";

/** Shown on Home when the signed-in account has no active drive yet. */
export default function EmptyDriveState() {
  const app = useApp();
  const creating = app.driveBusy === "create-personal";

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 px-2 pb-24 text-center">
      <div className="relative flex size-24 items-center justify-center rounded-[28px] border border-white/12 bg-white/[0.045] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_20px_50px_rgba(0,0,0,0.35)]">
        <div className="absolute inset-0 rounded-[28px] bg-gradient-to-br from-sky-400/20 via-transparent to-teal-400/15" />
        <HugeiconsIcon icon={FolderAddIcon} className="relative size-10 text-sky-200" />
      </div>
      <div>
        <h2 className="text-xl font-semibold text-white">No XepDrive yet</h2>
        <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-white/55">
          Create your first XepDrive to keep files in your own Telegram channel, or recover an
          existing drive.
        </p>
      </div>
      {app.driveSetupError && (
        <p role="alert" className="max-w-xs text-sm text-red-300">
          {app.driveSetupError}
        </p>
      )}
      <GlassButton
        size="lg"
        material="tinted"
        className="bg-[#4f7fe0] text-white shadow-[0_10px_30px_rgba(59,130,246,0.28)]"
        icon={<HugeiconsIcon icon={Add01Icon} />}
        iconPosition="start"
        disabled={creating || app.driveBusy !== ""}
        onClick={() => void createDrive()}
      >
        {creating ? "Creating…" : "Create New XepDrive"}
      </GlassButton>
      <button
        type="button"
        onClick={() => setTab("drives")}
        className="cursor-pointer text-sm font-medium text-sky-300/90 hover:text-sky-200"
      >
        Recover or join a drive
      </button>
    </div>
  );
}
