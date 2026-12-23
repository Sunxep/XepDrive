import { useEffect, useState } from "react";
import type { ComponentProps, ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AlertCircleIcon,
  ArrowDown01Icon,
  ArrowRight01Icon,
  ArrowUp01Icon,
  CloudServerIcon,
  ComputerIcon,
  Delete02Icon,
  Folder01Icon,
  HardDriveIcon,
  HelpCircleIcon,
  InformationCircleIcon,
  LockKeyIcon,
  Logout01Icon,
  Moon02Icon,
  Notification01Icon,
  Refresh01Icon,
  RotateLeft01Icon,
  Shield01Icon,
  Sun03Icon,
  TrashIcon,
  UserAccountIcon,
} from "@hugeicons/core-free-icons";
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem } from "@/components/liquid-glass";
import { Switch } from "@/components/liquid-glass/controls/Switch";
import { Checkbox } from "@/components/liquid-glass/controls/Checkbox";
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";
import DeleteConfirmDialog, { type DeleteTarget } from "@/components/DeleteConfirmDialog";
import { useBackHandler } from "@/lib/back";
import { formatBytes, formatDateTime, formatMillis } from "@/lib/format";
import type { GlassIntensity, ThemePreference } from "@/lib/preferences";
import {
  deleteTrashPermanentlyAction,
  emptyTrashAction,
  loadDriveCandidates,
  loadStorageBreakdown,
  loadTrash,
  logoutAction,
  recoverDriveAction,
  refreshAccount,
  restoreTrashAction,
  setTab,
  updatePreferences,
} from "@/state/flow";
import { useApp } from "@/state/store";
import type {
  PersonalDriveCandidate,
  SelfUser,
  TrashEntry,
} from "../../bindings/TDrive/internal/app/models";

type IconType = ComponentProps<typeof HugeiconsIcon>["icon"];

function initialsOf(user: SelfUser | null): string {
  const name = user?.display_name?.trim() || user?.username?.trim() || "";
  if (!name) return "X";
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function photoURL(user: SelfUser | null): string | null {
  const raw = user?.photo_base64?.trim();
  if (!raw) return null;
  if (raw.startsWith("data:")) return raw;
  return `data:image/jpeg;base64,${raw}`;
}

function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="flex items-center justify-between gap-2 pb-2">
        <h2 className="x-section-label">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function SettingRow({
  icon,
  title,
  subtitle,
  trailing,
  onClick,
  disabled,
}: {
  icon?: IconType;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
}) {
  const body = (
    <>
      {icon && <HugeiconsIcon icon={icon} className="size-5 shrink-0 text-[var(--x-silver)]" />}
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-sm font-medium text-[var(--x-text)]">{title}</span>
        {subtitle && (
          <span className="mt-0.5 block text-xs leading-relaxed text-[var(--x-muted)]">
            {subtitle}
          </span>
        )}
      </span>
      {trailing}
    </>
  );
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className="x-row-btn flex min-h-12 w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left disabled:cursor-wait disabled:opacity-60"
      >
        {body}
      </button>
    );
  }
  return <div className="flex min-h-12 w-full items-center gap-3 px-4 py-2.5">{body}</div>;
}

function ChoiceRow({
  options,
  value,
  onChange,
}: {
  options: { value: string; label: string; icon?: IconType }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div
      role="group"
      className="grid gap-1.5"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={`flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--x-ring)] ${
              selected
                ? "border-[var(--x-border-strong)] bg-[var(--x-panel-strong)] text-[var(--x-text)]"
                : "border-[var(--x-border)] bg-transparent text-[var(--x-muted)] hover:bg-[var(--x-panel)] hover:text-[var(--x-text)]"
            }`}
          >
            {option.icon && <HugeiconsIcon icon={option.icon} className="size-4" />}
            <span className="truncate">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

const THEME_OPTIONS: { value: ThemePreference; label: string; icon: IconType }[] = [
  { value: "dark", label: "Dark", icon: Moon02Icon },
  { value: "light", label: "Light", icon: Sun03Icon },
  { value: "system", label: "System", icon: ComputerIcon },
];

const GLASS_OPTIONS: { value: GlassIntensity; label: string }[] = [
  { value: "soft", label: "Soft" },
  { value: "balanced", label: "Balanced" },
  { value: "vivid", label: "Vivid" },
];

const TYPE_LABELS: Record<string, string> = {
  images: "Images",
  videos: "Videos",
  audio: "Audio",
  documents: "Documents",
  archives: "Archives",
  other: "Other",
};

export default function AccountPage() {
  const app = useApp();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [deleteData, setDeleteData] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [purgeEntry, setPurgeEntry] = useState<TrashEntry | null>(null);
  const [emptyOpen, setEmptyOpen] = useState(false);
  const [emptyStage, setEmptyStage] = useState<1 | 2>(1);
  const [emptyBusy, setEmptyBusy] = useState(false);
  const [busyKey, setBusyKey] = useState("");

  useBackHandler(logoutOpen, () => {
    setLogoutOpen(false);
    return true;
  });
  useBackHandler(aboutOpen, () => {
    setAboutOpen(false);
    return true;
  });
  useBackHandler(helpOpen, () => {
    setHelpOpen(false);
    return true;
  });
  useBackHandler(privacyOpen, () => {
    setPrivacyOpen(false);
    return true;
  });
  useBackHandler(emptyOpen, () => {
    if (emptyBusy) return true;
    if (emptyStage === 2) {
      setEmptyStage(1);
      return true;
    }
    setEmptyOpen(false);
    return true;
  });

  // The pane stays mounted across tabs; drop transient dialogs when leaving.
  useEffect(() => {
    if (app.tab !== "account") {
      setLogoutOpen(false);
      setDeleteData(false);
      setTrashOpen(false);
      setRecoveryOpen(false);
      setAboutOpen(false);
      setHelpOpen(false);
      setPrivacyOpen(false);
      setPurgeEntry(null);
      setEmptyOpen(false);
    }
  }, [app.tab]);

  useEffect(() => {
    if (app.tab === "account") {
      void refreshAccount();
      void loadStorageBreakdown();
    }
  }, [app.tab]);

  useEffect(() => {
    if (recoveryOpen) void loadDriveCandidates();
  }, [recoveryOpen]);

  useEffect(() => {
    if (trashOpen) void loadTrash();
  }, [trashOpen, app.activeChannelId]);

  const insets = app.safeArea;
  const user = app.selfUser;
  const avatar = photoURL(user);
  const displayName = user?.display_name?.trim() || (user ? "Telegram user" : "Loading account…");
  const breakdown = app.storageBreakdown;
  const activeDrive = app.channels.find((c) => Number(c.id) === app.activeChannelId);
  const version = app.appVersion?.version || "1.0.0";

  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    await Promise.all([refreshAccount(), loadStorageBreakdown()]);
    setRefreshing(false);
  };

  const runBusy = async (key: string, action: () => Promise<void>) => {
    if (busyKey) return;
    setBusyKey(key);
    try {
      await action();
    } finally {
      setBusyKey("");
    }
  };

  const recover = async (candidate: PersonalDriveCandidate) => {
    await runBusy(`recover:${candidate.id}`, () => recoverDriveAction(candidate));
  };

  const restore = async (entry: TrashEntry) => {
    await runBusy(`restore:${entry.object_id}`, async () => {
      await restoreTrashAction(entry);
    });
  };

  const confirmPurge = async (target: DeleteTarget): Promise<boolean> => {
    const entry = purgeEntry;
    if (!entry) return false;
    setBusyKey(`purge:${entry.object_id}`);
    try {
      const ok = await deleteTrashPermanentlyAction(entry);
      if (ok) setPurgeEntry(null);
      return ok;
    } finally {
      setBusyKey("");
    }
  };

  const confirmEmpty = async () => {
    if (emptyBusy) return;
    setEmptyBusy(true);
    const ok = await emptyTrashAction();
    setEmptyBusy(false);
    if (!ok) return;
    setEmptyOpen(false);
    setEmptyStage(1);
  };

  const usedBytes = breakdown?.used_bytes ?? app.storageUsed;
  const typeMax = Math.max(1, ...(breakdown?.by_type ?? []).map((t) => t.bytes));
  const totalForTypes = Math.max(
    1,
    (breakdown?.by_type ?? []).reduce((sum, item) => sum + item.bytes, 0),
  );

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
            <h1 className="x-page-title">Account</h1>
            <p className="mt-0.5 truncate text-[13px] text-[var(--x-muted)]">
              Profile, preferences, storage and support
            </p>
          </div>
          <GlassButtonGroup aria-label="Account actions" size="md" className="shrink-0">
            <GlassButtonGroupItem aria-label="Refresh account" onClick={() => void refresh()}>
              <HugeiconsIcon icon={Refresh01Icon} className={refreshing ? "animate-spin" : ""} />
            </GlassButtonGroupItem>
          </GlassButtonGroup>
        </header>

        {/* Profile ---------------------------------------------------------- */}
        <section className="x-panel p-4">
          <div className="flex items-center gap-3.5">
            {avatar ? (
              <img
                src={avatar}
                alt=""
                className="size-14 shrink-0 rounded-full border border-[var(--x-border-strong)] object-cover"
              />
            ) : (
              <span className="x-icon-tile size-14 rounded-full text-lg font-semibold">
                {initialsOf(user)}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-semibold text-[var(--x-text)]">{displayName}</p>
              {user?.username && (
                <p className="mt-0.5 truncate text-sm text-[var(--x-silver)]">@{user.username}</p>
              )}
              <p className="mt-0.5 truncate text-xs text-[var(--x-faint)]">
                Telegram ID {user?.user_id || app.myUserId || "…"}
                {activeDrive ? ` · ${activeDrive.title}` : ""}
              </p>
            </div>
          </div>
        </section>

        {/* Appearance ------------------------------------------------------- */}
        <Section title="Theme & Appearance">
          <div className="x-panel flex flex-col gap-4 p-4">
            <div>
              <p className="mb-2 text-[13px] font-medium text-[var(--x-text)]">Theme</p>
              <ChoiceRow
                options={THEME_OPTIONS.map((option) => ({ ...option, value: option.value }))}
                value={app.prefs.theme}
                onChange={(value) => updatePreferences({ theme: value as ThemePreference })}
              />
            </div>
            <div className="x-divider" />
            <div>
              <p className="mb-2 text-[13px] font-medium text-[var(--x-text)]">Glass intensity</p>
              <ChoiceRow
                options={GLASS_OPTIONS.map((option) => ({ ...option, value: option.value }))}
                value={app.prefs.glassIntensity}
                onChange={(value) => updatePreferences({ glassIntensity: value as GlassIntensity })}
              />
              <p className="mt-2 text-xs leading-relaxed text-[var(--x-faint)]">
                Controls how strongly the liquid-glass surfaces blur and saturate the backdrop.
              </p>
            </div>
          </div>
        </Section>

        {/* Notifications ---------------------------------------------------- */}
        <Section title="Notifications">
          <div className="x-panel overflow-hidden">
            <div className="flex items-center gap-3 px-4 py-3">
              <HugeiconsIcon icon={Notification01Icon} className="size-5 shrink-0 text-[var(--x-silver)]" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-[var(--x-text)]">Completed transfers</p>
                <p className="mt-0.5 text-xs text-[var(--x-muted)]">
                  In-app notice when an upload or download finishes.
                </p>
              </div>
              <Switch
                checked={app.prefs.notifyComplete}
                onChange={(checked) => updatePreferences({ notifyComplete: checked })}
                label=""
                color="#8f959e"
                size="sm"
              />
            </div>
            <div className="x-divider" />
            <div className="flex items-center gap-3 px-4 py-3">
              <HugeiconsIcon icon={AlertCircleIcon} className="size-5 shrink-0 text-[var(--x-silver)]" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-[var(--x-text)]">Transfer errors</p>
                <p className="mt-0.5 text-xs text-[var(--x-muted)]">
                  In-app notice with the reason when a transfer fails.
                </p>
              </div>
              <Switch
                checked={app.prefs.notifyErrors}
                onChange={(checked) => updatePreferences({ notifyErrors: checked })}
                label=""
                color="#8f959e"
                size="sm"
              />
            </div>
            <div className="x-divider" />
            <p className="px-4 py-3 text-xs leading-relaxed text-[var(--x-faint)]">
              These preferences control in-app notices only. System notification permissions and
              background alerts are not supported in this build.
            </p>
          </div>
        </Section>

        {/* Storage ---------------------------------------------------------- */}
        <Section
          title="Storage Information"
          action={
            <button
              type="button"
              onClick={() => void loadStorageBreakdown()}
              disabled={app.storageBreakdownLoading}
              className="cursor-pointer text-xs font-semibold text-[var(--x-silver)] hover:text-[var(--x-text)] disabled:opacity-50"
            >
              {app.storageBreakdownLoading ? "Updating…" : "Refresh"}
            </button>
          }
        >
          <div className="x-panel flex flex-col gap-4 p-4">
            <div className="flex items-center gap-3">
              <span className="x-icon-tile size-10">
                <HugeiconsIcon icon={CloudServerIcon} className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-[var(--x-muted)]">
                  {activeDrive ? `${activeDrive.title} · stored in Telegram` : "Stored in Telegram"}
                </p>
                <p className="text-lg font-semibold text-[var(--x-text)]">
                  {app.storageBreakdownLoading && !breakdown
                    ? "Loading…"
                    : formatBytes(usedBytes)}
                </p>
              </div>
            </div>

            {app.storageBreakdownError && (
              <div role="alert" className="x-alert-error flex items-center justify-between gap-2 px-3 py-2 text-xs">
                <span className="min-w-0 break-words">{app.storageBreakdownError}</span>
                <button
                  type="button"
                  onClick={() => void loadStorageBreakdown()}
                  className="shrink-0 cursor-pointer font-semibold underline underline-offset-2"
                >
                  Retry
                </button>
              </div>
            )}

            {breakdown ? (
              <>
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-2xl border border-[var(--x-border)] bg-[var(--x-panel)] p-3">
                    <p className="text-[11px] text-[var(--x-muted)]">Files</p>
                    <p className="mt-1 text-base font-semibold text-[var(--x-text)]">
                      {breakdown.file_count ?? 0}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[var(--x-border)] bg-[var(--x-panel)] p-3">
                    <p className="text-[11px] text-[var(--x-muted)]">Folders</p>
                    <p className="mt-1 text-base font-semibold text-[var(--x-text)]">
                      {breakdown.folder_count ?? 0}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[var(--x-border)] bg-[var(--x-panel)] p-3">
                    <p className="text-[11px] text-[var(--x-muted)]">In trash</p>
                    <p className="mt-1 text-base font-semibold text-[var(--x-text)]">
                      {formatBytes(breakdown.trash_bytes ?? 0)}
                    </p>
                    <p className="mt-0.5 text-[10px] text-[var(--x-faint)]">
                      {breakdown.trash_count ?? 0} items
                    </p>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-[var(--x-faint)]">
                  Available space is not shown: Telegram does not expose an account storage quota
                  to XepDrive.
                </p>

                {(breakdown.by_type ?? []).length > 0 && (
                  <div>
                    <p className="pb-2 text-xs font-semibold text-[var(--x-muted)]">By type</p>
                    <ul className="flex flex-col gap-2.5">
                      {(breakdown.by_type ?? []).map((stat) => {
                        const share = Math.round((stat.bytes / totalForTypes) * 100);
                        const width = Math.max(4, Math.round((stat.bytes / typeMax) * 100));
                        return (
                          <li key={stat.kind}>
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="truncate font-medium text-[var(--x-text)]">
                                {TYPE_LABELS[stat.kind] ?? stat.kind}
                                <span className="ml-1.5 font-normal text-[var(--x-faint)]">
                                  {stat.files} files
                                </span>
                              </span>
                              <span className="shrink-0 text-[var(--x-muted)]">
                                {formatBytes(stat.bytes)} · {share}%
                              </span>
                            </div>
                            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--x-panel-strong)]">
                              <div
                                className="h-full rounded-full bg-[var(--x-silver)]"
                                style={{ width: `${width}%` }}
                              />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {(breakdown.large_files ?? []).length > 0 && (
                  <div>
                    <p className="pb-2 text-xs font-semibold text-[var(--x-muted)]">Largest files</p>
                    <ul className="flex flex-col">
                      {(breakdown.large_files ?? []).map((file) => (
                        <li
                          key={file.msg_id}
                          className="flex items-center gap-3 border-b border-[var(--x-border)] py-2 last:border-b-0"
                        >
                          <HugeiconsIcon
                            icon={Folder01Icon}
                            className="size-4 shrink-0 text-[var(--x-faint)]"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-medium text-[var(--x-text)]">
                              {file.name}
                            </span>
                            <span className="block truncate text-[11px] text-[var(--x-faint)]">
                              {formatDateTime(file.upload_time)}
                              {file.encrypted ? " · Encrypted" : ""}
                            </span>
                          </span>
                          <span className="shrink-0 text-xs font-medium text-[var(--x-muted)]">
                            {formatBytes(file.size)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {(breakdown.drives ?? []).length > 0 && (
                  <div>
                    <p className="pb-2 text-xs font-semibold text-[var(--x-muted)]">Per drive</p>
                    <ul className="flex flex-col">
                      {(breakdown.drives ?? []).map((drive) => (
                        <li
                          key={drive.channel_id}
                          className="flex items-center gap-3 border-b border-[var(--x-border)] py-2 last:border-b-0"
                        >
                          <HugeiconsIcon
                            icon={drive.kind === "personal" ? HardDriveIcon : UserAccountIcon}
                            className="size-4 shrink-0 text-[var(--x-faint)]"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-medium text-[var(--x-text)]">
                              {drive.title || `Drive ${drive.channel_id}`}
                              {drive.channel_id === app.activeChannelId ? " · Active" : ""}
                            </span>
                            <span className="block truncate text-[11px] text-[var(--x-faint)]">
                              {drive.kind === "personal" ? "Personal" : "Shared"} · {drive.files} files ·{" "}
                              {drive.folders} folders
                            </span>
                          </span>
                          <span className="shrink-0 text-xs font-medium text-[var(--x-muted)]">
                            {formatBytes(drive.bytes)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : !app.storageBreakdownLoading ? (
              <p className="text-xs text-[var(--x-faint)]">
                Open a drive and refresh to see storage details.
              </p>
            ) : null}
          </div>
        </Section>

        {/* Settings --------------------------------------------------------- */}
        <Section title="Settings">
          <div className="x-panel overflow-hidden">
            <SettingRow
              icon={HardDriveIcon}
              title="Manage drives"
              subtitle="Switch, create, rename or leave drives."
              trailing={<HugeiconsIcon icon={ArrowRight01Icon} className="size-4 shrink-0 text-[var(--x-faint)]" />}
              onClick={() => setTab("drives")}
            />
            <div className="x-divider" />
            <SettingRow
              icon={Refresh01Icon}
              title={refreshing ? "Refreshing…" : "Refresh account & storage"}
              subtitle="Reload profile, drive list and storage totals."
              onClick={() => void refresh()}
              disabled={refreshing}
            />
          </div>
        </Section>

        {/* Advanced settings ------------------------------------------------ */}
        <Section title="Advanced Settings">
          <div className="flex flex-col gap-2">
            {/* Trash */}
            <div className="x-panel overflow-hidden">
              <button
                type="button"
                aria-expanded={trashOpen}
                onClick={() => setTrashOpen((open) => !open)}
                className="x-row-btn flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-none px-4 py-2.5 text-left"
              >
                <HugeiconsIcon icon={TrashIcon} className="size-5 shrink-0 text-[var(--x-silver)]" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-[var(--x-text)]">Trash</span>
                  <span className="mt-0.5 block text-xs text-[var(--x-muted)]">
                    Restore deleted files and folders, or remove them permanently.
                  </span>
                </span>
                <HugeiconsIcon
                  icon={trashOpen ? ArrowUp01Icon : ArrowDown01Icon}
                  className="size-4 shrink-0 text-[var(--x-faint)]"
                />
              </button>
              {trashOpen && (
                <div className="border-t border-[var(--x-border)] p-3">
                  {app.activeChannelId <= 0 ? (
                    <p className="px-1 py-2 text-xs text-[var(--x-muted)]">
                      Open a drive first to manage its trash.
                    </p>
                  ) : app.trashLoading && app.trash.length === 0 ? (
                    <p className="px-1 py-3 text-center text-xs text-[var(--x-muted)]">
                      Loading trash…
                    </p>
                  ) : app.trashError ? (
                    <div role="alert" className="x-alert-error flex items-center justify-between gap-2 px-3 py-2 text-xs">
                      <span className="min-w-0 break-words">{app.trashError}</span>
                      <button
                        type="button"
                        onClick={() => void loadTrash()}
                        className="shrink-0 cursor-pointer font-semibold underline underline-offset-2"
                      >
                        Retry
                      </button>
                    </div>
                  ) : app.trash.length === 0 ? (
                    <p className="px-1 py-3 text-center text-xs text-[var(--x-faint)]">
                      Trash is empty.
                    </p>
                  ) : (
                    <>
                      <ul className="flex flex-col">
                        {app.trash.map((entry) => (
                          <li
                            key={entry.object_id}
                            className="flex items-center gap-2.5 border-b border-[var(--x-border)] py-2.5 last:border-b-0"
                          >
                            <span className="x-icon-tile size-9 rounded-xl">
                              <HugeiconsIcon
                                icon={entry.kind === "folder" ? Folder01Icon : TrashIcon}
                                className="size-4"
                              />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[13px] font-medium text-[var(--x-text)]">
                                {entry.name}
                              </span>
                              <span className="block truncate text-[11px] text-[var(--x-faint)]">
                                {entry.kind === "folder" ? "Folder" : formatBytes(entry.size)}
                                {entry.parent_path ? ` · from ${entry.parent_path}` : " · from root"}
                                {entry.deleted_at > 0 ? ` · deleted ${formatMillis(entry.deleted_at)}` : ""}
                              </span>
                            </span>
                            <button
                              type="button"
                              aria-label={`Restore ${entry.name}`}
                              disabled={busyKey !== ""}
                              onClick={() => void restore(entry)}
                              className="x-menu-btn size-9 disabled:opacity-40"
                            >
                              <HugeiconsIcon icon={RotateLeft01Icon} className="size-[18px]" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${entry.name} permanently`}
                              disabled={busyKey !== ""}
                              onClick={() => setPurgeEntry(entry)}
                              className="x-menu-btn size-9 text-[var(--x-danger)] disabled:opacity-40"
                            >
                              <HugeiconsIcon icon={Delete02Icon} className="size-[18px]" />
                            </button>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-3 flex justify-end">
                        <GlassButton
                          size="sm"
                          className="text-[var(--x-danger)]!"
                          icon={<HugeiconsIcon icon={Delete02Icon} />}
                          iconPosition="start"
                          onClick={() => {
                            setEmptyStage(1);
                            setEmptyOpen(true);
                          }}
                        >
                          Empty trash
                        </GlassButton>
                      </div>
                      <p className="mt-2 text-[11px] leading-relaxed text-[var(--x-faint)]">
                        Restoring returns an item to its original folder when that folder still
                        exists. Permanently deleting removes the item from this drive and its
                        Telegram storage and cannot be undone.
                      </p>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Channel recovery */}
            <div className="x-panel overflow-hidden">
              <button
                type="button"
                aria-expanded={recoveryOpen}
                onClick={() => setRecoveryOpen((open) => !open)}
                className="x-row-btn flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-none px-4 py-2.5 text-left"
              >
                <HugeiconsIcon icon={RotateLeft01Icon} className="size-5 shrink-0 text-[var(--x-silver)]" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-[var(--x-text)]">
                    Recover a Telegram channel
                  </span>
                  <span className="mt-0.5 block text-xs text-[var(--x-muted)]">
                    Find a channel you created earlier and use it as your XepDrive.
                  </span>
                </span>
                <HugeiconsIcon
                  icon={recoveryOpen ? ArrowUp01Icon : ArrowDown01Icon}
                  className="size-4 shrink-0 text-[var(--x-faint)]"
                />
              </button>
              {recoveryOpen && (
                <div className="border-t border-[var(--x-border)] p-3">
                  {app.driveCandidatesError && (
                    <div role="alert" className="x-alert-error mb-2 flex items-center justify-between gap-2 px-3 py-2 text-xs">
                      <span className="min-w-0 break-words">{app.driveCandidatesError}</span>
                      <button
                        type="button"
                        onClick={() => void loadDriveCandidates()}
                        className="shrink-0 cursor-pointer font-semibold underline underline-offset-2"
                      >
                        Retry
                      </button>
                    </div>
                  )}
                  {app.driveCandidatesLoading ? (
                    <p className="px-1 py-3 text-center text-xs text-[var(--x-muted)]">
                      Looking for channels you created…
                    </p>
                  ) : app.driveCandidates.length === 0 ? (
                    <p className="px-1 py-3 text-center text-xs text-[var(--x-faint)]">
                      {app.driveCandidatesError
                        ? "Could not load candidate channels."
                        : "No other channels created by this account were found."}
                    </p>
                  ) : (
                    <ul className="flex flex-col">
                      {app.driveCandidates.map((candidate) => (
                        <li
                          key={candidate.id}
                          className="flex items-center gap-2.5 border-b border-[var(--x-border)] py-2.5 last:border-b-0"
                        >
                          <span className="x-icon-tile size-9 rounded-xl">
                            <HugeiconsIcon icon={HardDriveIcon} className="size-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-medium text-[var(--x-text)]">
                              {candidate.title || `Channel ${candidate.id}`}
                            </span>
                            <span className="block truncate text-[11px] text-[var(--x-faint)]">
                              {candidate.recommended ? "Recommended · " : ""}
                              {candidate.has_activity ? "Has activity" : "No indexed activity"}
                              {candidate.created_at > 0
                                ? ` · created ${formatDateTime(candidate.created_at)}`
                                : ""}
                            </span>
                          </span>
                          <GlassButton
                            size="sm"
                            disabled={busyKey !== "" || app.driveBusy !== ""}
                            onClick={() => void recover(candidate)}
                          >
                            {busyKey === `recover:${candidate.id}` ? "Recovering…" : "Use channel"}
                          </GlassButton>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-2 text-[11px] leading-relaxed text-[var(--x-faint)]">
                    Recovery only reads channels your Telegram account created and never modifies
                    their contents. The active drive switches to the selected channel.
                  </p>
                </div>
              )}
            </div>
          </div>
        </Section>

        {/* About and support ------------------------------------------------ */}
        <Section title="About & Support">
          <div className="x-panel overflow-hidden">
            <SettingRow
              icon={InformationCircleIcon}
              title="About XepDrive"
              subtitle={`Version ${version}`}
              trailing={<HugeiconsIcon icon={ArrowRight01Icon} className="size-4 shrink-0 text-[var(--x-faint)]" />}
              onClick={() => setAboutOpen(true)}
            />
            <div className="x-divider" />
            <SettingRow
              icon={HelpCircleIcon}
              title="Help & Support"
              subtitle="How files, drives and Telegram work together."
              trailing={<HugeiconsIcon icon={ArrowRight01Icon} className="size-4 shrink-0 text-[var(--x-faint)]" />}
              onClick={() => setHelpOpen(true)}
            />
            <div className="x-divider" />
            <SettingRow
              icon={Shield01Icon}
              title="Privacy Policy"
              subtitle="What stays on this device and what goes to Telegram."
              trailing={<HugeiconsIcon icon={ArrowRight01Icon} className="size-4 shrink-0 text-[var(--x-faint)]" />}
              onClick={() => setPrivacyOpen(true)}
            />
          </div>
        </Section>

        <GlassButton
          size="lg"
          className="w-full justify-start text-[var(--x-danger)]!"
          icon={<HugeiconsIcon icon={Logout01Icon} />}
          iconPosition="start"
          onClick={() => setLogoutOpen(true)}
        >
          Log out
        </GlassButton>

        <p className="pb-1 text-center text-xs text-[var(--x-faint)]">
          XepDrive {version} · Personal Telegram-backed file manager
        </p>
      </div>

      {/* Logout dialog --------------------------------------------------- */}
      <GlassDialog
        open={logoutOpen}
        onOpenChange={(open) => {
          if (!open) {
            setLogoutOpen(false);
            setDeleteData(false);
          }
        }}
      >
        <GlassDialogContent>
          <GlassDialogTitle>Log out of XepDrive?</GlassDialogTitle>
          <GlassDialogDescription>
            The local session ends. You can sign in again with your Telegram phone number.
          </GlassDialogDescription>
          <div className="mt-4">
            <Checkbox
              checked={deleteData}
              onChange={setDeleteData}
              label="Also delete local data on this device"
              description="Removes the cached index, staged uploads, preferences and Telegram API setup from this device. Files in Telegram are untouched, and you will need your API ID and hash to sign in again."
            />
          </div>
          <GlassDialogFooter>
            <GlassDialogClose>Cancel</GlassDialogClose>
            <GlassDialogClose
              variant="destructive"
              onClick={() => void logoutAction(deleteData ? "full" : "soft")}
            >
              Log out
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

      {/* Permanent purge dialog ------------------------------------------- */}
      <DeleteConfirmDialog
        target={
          purgeEntry
            ? {
                kind: purgeEntry.kind === "folder" ? "folder" : "file",
                id: purgeEntry.object_id,
                name: purgeEntry.name,
                size: purgeEntry.kind === "file" ? purgeEntry.size : undefined,
              }
            : null
        }
        mode="permanent"
        onOpenChange={(open) => {
          if (!open) setPurgeEntry(null);
        }}
        onConfirm={confirmPurge}
      />

      {/* Empty trash dialog ---------------------------------------------- */}
      <GlassDialog
        open={emptyOpen}
        onOpenChange={(open) => {
          if (emptyBusy) return;
          if (!open) {
            setEmptyOpen(false);
            setEmptyStage(1);
          }
        }}
      >
        <GlassDialogContent>
          <div className="flex items-start gap-3">
            <span className="x-icon-tile size-10 rounded-xl text-[var(--x-danger)]">
              <HugeiconsIcon icon={AlertCircleIcon} className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <GlassDialogTitle>
                {emptyStage === 1 ? "Empty trash?" : "Permanently delete all trash?"}
              </GlassDialogTitle>
              <GlassDialogDescription className="mt-1">
                {emptyStage === 1
                  ? `${app.trash.length} ${app.trash.length === 1 ? "item" : "items"} in trash will be reviewed before permanent deletion.`
                  : "This cannot be undone. Every item in Trash will be removed from this drive and its Telegram storage."}
              </GlassDialogDescription>
            </div>
          </div>
          <GlassDialogFooter>
            {emptyStage === 1 ? (
              <>
                <GlassDialogClose>Cancel</GlassDialogClose>
                <GlassButton
                  size="md"
                  material="tinted"
                  className="bg-[var(--x-danger)]! text-white!"
                  onClick={() => setEmptyStage(2)}
                >
                  Continue
                </GlassButton>
              </>
            ) : (
              <>
                <GlassButton size="md" disabled={emptyBusy} onClick={() => setEmptyStage(1)}>
                  Back
                </GlassButton>
                <GlassButton
                  size="md"
                  material="tinted"
                  className="bg-[var(--x-danger)]! text-white!"
                  disabled={emptyBusy}
                  onClick={() => void confirmEmpty()}
                >
                  {emptyBusy ? "Emptying…" : "Delete permanently"}
                </GlassButton>
              </>
            )}
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

      {/* About dialog ----------------------------------------------------- */}
      <GlassDialog
        open={aboutOpen}
        onOpenChange={(open) => {
          if (!open) setAboutOpen(false);
        }}
      >
        <GlassDialogContent>
          <div className="flex items-center gap-3">
            <span className="x-icon-tile size-11 rounded-2xl">
              <HugeiconsIcon icon={LockKeyIcon} className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <GlassDialogTitle>XepDrive</GlassDialogTitle>
              <GlassDialogDescription>
                Version {version}
                {app.appVersion?.dev_build ? " · Development build" : ""}
              </GlassDialogDescription>
            </div>
          </div>
          <dl className="mt-4 divide-y divide-[var(--x-border)] rounded-2xl border border-[var(--x-border)] bg-[var(--x-panel)] px-3.5 text-[13px]">
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-[var(--x-muted)]">Platform</dt>
              <dd className="min-w-0 truncate text-right font-medium text-[var(--x-text)]">
                {app.appVersion
                  ? `${app.appVersion.os || "unknown"} · ${app.appVersion.arch || "unknown"}`
                  : "Unknown"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-[var(--x-muted)]">Store managed</dt>
              <dd className="text-right font-medium text-[var(--x-text)]">
                {app.appVersion?.store_managed ? "Yes" : "No"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-[var(--x-muted)]">Analytics</dt>
              <dd className="text-right font-medium text-[var(--x-text)]">Off</dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-[var(--x-muted)]">Drives</dt>
              <dd className="text-right font-medium text-[var(--x-text)]">
                {app.channels.length}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-[var(--x-muted)]">
            XepDrive stores files in Telegram channels you control. The app UI, preferences and
            local index run on this device; no separate XepDrive cloud account exists.
          </p>
          <GlassDialogFooter>
            <GlassDialogClose>Done</GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

      {/* Help dialog ------------------------------------------------------ */}
      <GlassDialog
        open={helpOpen}
        onOpenChange={(open) => {
          if (!open) setHelpOpen(false);
        }}
      >
        <GlassDialogContent>
          <GlassDialogTitle>Help & Support</GlassDialogTitle>
          <GlassDialogDescription>Practical answers for this build.</GlassDialogDescription>
          <div className="x-scroll mt-3 flex max-h-[52vh] flex-col gap-3 overflow-y-auto pr-1 text-[13px] leading-relaxed text-[var(--x-muted)]">
            <div>
              <p className="font-semibold text-[var(--x-text)]">Where are my files stored?</p>
              <p className="mt-0.5">
                In Telegram channels owned by your Telegram account. XepDrive keeps a local index
                to browse, search and sync them.
              </p>
            </div>
            <div>
              <p className="font-semibold text-[var(--x-text)]">Why do I need Telegram credentials?</p>
              <p className="mt-0.5">
                XepDrive talks to Telegram directly using an API ID and hash you create at
                my.telegram.org/apps. Those credentials stay on this device.
              </p>
            </div>
            <div>
              <p className="font-semibold text-[var(--x-text)]">How does deleting work?</p>
              <p className="mt-0.5">
                Deleting from a drive moves items to Trash. Restore or permanently remove them from
                Account → Advanced Settings → Trash. Permanent deletion removes the item from
                Telegram as well and cannot be undone.
              </p>
            </div>
            <div>
              <p className="font-semibold text-[var(--x-text)]">What if a transfer fails?</p>
              <p className="mt-0.5">
                Open Transfers to see whether the item can be resumed or retried. Rate limits and
                connection failures show plain-language explanations with retry guidance.
              </p>
            </div>
            <div>
              <p className="font-semibold text-[var(--x-text)]">Does XepDrive have support contacts?</p>
              <p className="mt-0.5">
                This build is a personal app and does not embed a support desk or invented contact
                details. Keep your Telegram credentials and channel access safe.
              </p>
            </div>
          </div>
          <GlassDialogFooter>
            <GlassDialogClose>Close</GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

      {/* Privacy dialog --------------------------------------------------- */}
      <GlassDialog
        open={privacyOpen}
        onOpenChange={(open) => {
          if (!open) setPrivacyOpen(false);
        }}
      >
        <GlassDialogContent>
          <GlassDialogTitle>Privacy Policy</GlassDialogTitle>
          <GlassDialogDescription>How XepDrive handles your data in this build.</GlassDialogDescription>
          <div className="x-scroll mt-3 flex max-h-[52vh] flex-col gap-3 overflow-y-auto pr-1 text-[13px] leading-relaxed text-[var(--x-muted)]">
            <div>
              <p className="font-semibold text-[var(--x-text)]">Your files and messages</p>
              <p className="mt-0.5">
                Files and folders you add are sent to Telegram through your own Telegram account
                and stored in channels you choose. XepDrive does not run a separate file server.
              </p>
            </div>
            <div>
              <p className="font-semibold text-[var(--x-text)]">On this device</p>
              <p className="mt-0.5">
                XepDrive keeps a local index, a Telegram session, transfer journals and UI
                preferences on this device. Encrypted drives keep encryption keys in protected
                app memory and never log passwords or keys.
              </p>
            </div>
            <div>
              <p className="font-semibold text-[var(--x-text)]">What XepDrive does not do</p>
              <p className="mt-0.5">
                Analytics and tracking are off. XepDrive does not sell data, does not send your
                credentials anywhere except Telegram's own servers, and does not invent sharing
                links or cloud accounts.
              </p>
            </div>
            <div>
              <p className="font-semibold text-[var(--x-text)]">Logging out</p>
              <p className="mt-0.5">
                A normal logout ends the local session. Choosing to also delete local data removes
                the local index, staged sources and preferences from this device; your files remain
                in Telegram until you delete them yourself.
              </p>
            </div>
          </div>
          <GlassDialogFooter>
            <GlassDialogClose>Close</GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </div>
  );
}
