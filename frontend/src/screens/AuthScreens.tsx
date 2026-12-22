import { useState } from "react";
import { GlassActionButton, GlassButton } from "@/components/liquid-glass";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { api } from "@/lib/api";
import { errText } from "@/lib/format";
import { getState, set, useApp } from "@/state/store";

function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold">XepDrive</h1>
      {children}
    </div>
  );
}

function PhoneStep() {
  const app = useApp();
  const [phone, setPhone] = useState(app.phone);

  return (
    <AuthShell>
      <p className="max-w-sm text-center text-sm text-white/60">
        Enter the phone number for your Telegram account. XepDrive sends a login code to it.
      </p>
      <label className="flex w-full max-w-sm flex-col gap-1.5 text-sm text-white/70">
        Phone number
        <GlassInput
          value={phone}
          onValueChange={setPhone}
          type="tel"
          inputMode="tel"
          placeholder="+1 555 0100"
          className="w-full max-w-sm"
          clearLabel="Clear phone number"
        />
      </label>
      {app.authError && (
        <p role="alert" className="max-w-sm text-center text-sm text-red-300">
          {app.authError}
        </p>
      )}
      <GlassActionButton
        material="tinted"
        className="bg-teal-600 text-white"
        size="lg"
        pendingLabel="Sending"
        successLabel="Code sent"
        onAction={async () => {
          set({ authError: "" });
          const trimmed = phone.trim();
          if (!trimmed) throw new Error("Enter the phone number for your Telegram account.");
          await api.loginPhoneNumber(trimmed);
          // A very fast Telegram failure can arrive before this promise
          // resolves; do not advance over an inline error in that case.
          if (getState().authError) return;
          set({ authStep: "code", phone: trimmed });
        }}
        onActionError={(err) => set({ authError: errText(err) })}
      >
        Send code
      </GlassActionButton>
    </AuthShell>
  );
}

function CodeStep() {
  const app = useApp();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const verify = async () => {
    const trimmed = code.trim();
    if (!trimmed) {
      set({ authError: "Enter the login code Telegram sent you." });
      return;
    }
    set({ authError: "" });
    setBusy(true);
    try {
      // The bridge call only queues the code; the result arrives over the
      // event stream (success, password-required or code-invalid).
      await api.submitCode(trimmed);
    } catch (err) {
      set({ authError: errText(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <p className="max-w-sm text-center text-sm text-white/60">
        XepDrive sent a login code to {app.phone}. Enter it below.
      </p>
      <label className="flex w-full max-w-sm flex-col gap-1.5 text-sm text-white/70">
        Login code
        <GlassInput
          value={code}
          onValueChange={setCode}
          inputMode="numeric"
          placeholder="12345"
          className="w-full max-w-sm"
          clearLabel="Clear code"
        />
      </label>
      {app.authError && (
        <p role="alert" className="max-w-sm text-center text-sm text-red-300">
          {app.authError}
        </p>
      )}
      <div className="flex items-center gap-2">
        <GlassButton
          size="lg"
          onClick={() => {
            set({ authStep: "phone", authError: "" });
          }}
        >
          Change number
        </GlassButton>
        <GlassButton
          size="lg"
          material="tinted"
          className="bg-teal-600 text-white"
          disabled={busy}
          onClick={() => void verify()}
        >
          Verify
        </GlassButton>
      </div>
    </AuthShell>
  );
}

function PasswordStep() {
  const app = useApp();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const unlock = async () => {
    if (!password) {
      set({ authError: "Enter your Telegram password." });
      return;
    }
    set({ authError: "" });
    setBusy(true);
    try {
      // As with the code, the terminal result arrives over the event stream.
      await api.submitPassword(password);
    } catch (err) {
      set({ authError: errText(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <p className="max-w-sm text-center text-sm text-white/60">
        This account has two-step verification. Enter your Telegram password.
      </p>
      {app.authHint && (
        <p className="max-w-sm text-center text-sm text-white/50">Hint: {app.authHint}</p>
      )}
      <label className="flex w-full max-w-sm flex-col gap-1.5 text-sm text-white/70">
        Password
        <GlassInput
          value={password}
          onValueChange={setPassword}
          type="password"
          className="w-full max-w-sm"
          clearLabel="Clear password"
        />
      </label>
      {app.authError && (
        <p role="alert" className="max-w-sm text-center text-sm text-red-300">
          {app.authError}
        </p>
      )}
      <GlassButton
        size="lg"
        material="tinted"
        className="bg-teal-600 text-white"
        disabled={busy}
        onClick={() => void unlock()}
      >
        Unlock
      </GlassButton>
    </AuthShell>
  );
}

export default function AuthScreens() {
  const app = useApp();
  if (app.authStep === "code") return <CodeStep />;
  if (app.authStep === "password") return <PasswordStep />;
  return <PhoneStep />;
}
