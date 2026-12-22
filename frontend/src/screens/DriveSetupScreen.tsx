import { useState } from "react";
import { GlassActionButton, GlassBadge, GlassButton } from "@/components/liquid-glass";
import { createDrive, prepareAndContinue, selectDrive } from "@/state/flow";
import { useApp } from "@/state/store";

export default function DriveSetupScreen() {
  const app = useApp();
  const [busyId, setBusyId] = useState<string | null>(null);

  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 overflow-y-auto p-6">
      <h1 className="text-2xl font-semibold">Choose your drive</h1>
      <p className="max-w-sm text-center text-sm text-white/60">
        XepDrive keeps your files in a private Telegram channel. Recover an existing channel
        as your drive, or create a new one.
      </p>

      {app.driveSetupError && (
        <p role="alert" className="max-w-sm text-center text-sm text-red-300">
          {app.driveSetupError}
        </p>
      )}

      {app.driveCandidates.length > 0 && (
        <ul className="flex w-full max-w-sm flex-col gap-1 rounded-xl border border-white/10 bg-black/25 p-2">
          {app.driveCandidates.map((candidate) => (
            <li key={candidate.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5">
              <span className="min-w-0 flex-1 truncate">{candidate.title}</span>
              {candidate.recommended && <GlassBadge>Suggested</GlassBadge>}
              <GlassButton
                size="md"
                disabled={busyId !== null}
                onClick={() => {
                  setBusyId(candidate.id);
                  void selectDrive(candidate.id).finally(() => setBusyId(null));
                }}
              >
                Select
              </GlassButton>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center gap-3 text-xs tracking-wide text-white/40 uppercase">
        <span className="h-px w-10 bg-white/15" />
        or
        <span className="h-px w-10 bg-white/15" />
      </div>

      <GlassActionButton
        material="tinted"
        className="bg-teal-600 text-white"
        size="lg"
        pendingLabel="Creating"
        successLabel="Created"
        onAction={() => createDrive()}
      >
        Create new drive
      </GlassActionButton>

      {(app.driveSetupError || app.driveCandidates.length === 0) && (
        <GlassButton size="md" onClick={() => void prepareAndContinue()}>
          Look again
        </GlassButton>
      )}
    </div>
  );
}
