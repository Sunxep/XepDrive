import { useState } from "react";
import { GlassActionButton } from "@/components/liquid-glass";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { api } from "@/lib/api";
import { errText } from "@/lib/format";

// First run: XepDrive talks to Telegram through an application the user owns.
// The credentials come from my.telegram.org/apps and stay on this device.
export default function SetupScreen() {
  const [apiId, setApiId] = useState("");
  const [apiHash, setApiHash] = useState("");
  const [error, setError] = useState("");

  return (
    <div
      className="x-scroll flex h-full flex-col items-center justify-center gap-4 overflow-y-auto p-6"
      style={{
        paddingTop: "max(1.5rem, env(safe-area-inset-top))",
        paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
      }}
    >
      <span className="x-panel-strong flex size-14 items-center justify-center rounded-2xl text-lg font-semibold text-[var(--x-text)]">
        X
      </span>
      <h1 className="x-heading text-2xl font-semibold">Set up XepDrive</h1>
      <p className="max-w-sm text-center text-sm leading-relaxed text-[var(--x-muted)]">
        XepDrive keeps your files in a private Telegram channel. Create an application at
        my.telegram.org/apps and paste its credentials below. They stay on this device.
      </p>

      <label className="flex w-full max-w-sm flex-col gap-1.5 text-sm text-[var(--x-muted)]">
        API ID
        <GlassInput
          value={apiId}
          onValueChange={setApiId}
          inputMode="numeric"
          placeholder="1234567"
          className="w-full max-w-sm"
          clearLabel="Clear API ID"
        />
      </label>
      <label className="flex w-full max-w-sm flex-col gap-1.5 text-sm text-[var(--x-muted)]">
        API hash
        <GlassInput
          value={apiHash}
          onValueChange={setApiHash}
          placeholder="0123456789abcdef0123456789abcdef"
          className="w-full max-w-sm"
          clearLabel="Clear API hash"
        />
      </label>

      {error && (
        <p role="alert" className="x-alert-error max-w-sm px-3 py-2 text-center text-sm">
          {error}
        </p>
      )}

      <GlassActionButton
        material="tinted"
        className="bg-[var(--x-accent)] text-[var(--x-accent-ink)]"
        size="lg"
        pendingLabel="Saving"
        successLabel="Saved"
        onAction={async () => {
          setError("");
          const idText = apiId.trim();
          const id = Number(idText);
          if (!/^\d+$/.test(idText) || !Number.isSafeInteger(id) || id <= 0) {
            throw new Error("Enter the numeric API ID from my.telegram.org/apps.");
          }
          if (!apiHash.trim()) {
            throw new Error("Enter the API hash from my.telegram.org/apps.");
          }
          const result = await api.saveSetup(id, apiHash.trim());
          if (result !== "Success") throw new Error(result || "Telegram rejected the credentials.");
          // A fresh load re-runs the system check and lands on the phone screen.
          window.location.reload();
        }}
        onActionError={(err) => setError(errText(err))}
      >
        Save and continue
      </GlassActionButton>
    </div>
  );
}
