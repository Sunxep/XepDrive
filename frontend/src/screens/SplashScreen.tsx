export default function SplashScreen() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3">
      <div className="x-panel-strong flex size-14 items-center justify-center rounded-2xl text-lg font-semibold text-[var(--x-text)]">
        X
      </div>
      <div className="animate-pulse text-2xl font-semibold tracking-tight text-[var(--x-text)] motion-reduce:animate-none">
        XepDrive
      </div>
      <div className="text-sm text-[var(--x-muted)]">Starting your drive…</div>
    </div>
  );
}
