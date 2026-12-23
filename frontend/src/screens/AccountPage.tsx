import { useEffect, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowRight01Icon,
  CloudServerIcon,
  HardDriveIcon,
  Logout01Icon,
  Refresh01Icon,
  UserAccountIcon,
} from "@hugeicons/core-free-icons";
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem } from "@/components/liquid-glass";
import { Checkbox } from "@/components/liquid-glass/controls/Checkbox";
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";
import { useBackHandler } from "@/lib/back";
import { formatBytes } from "@/lib/format";
import { logoutAction, refreshAccount, setTab } from "@/state/flow";
import { useApp } from "@/state/store";
import type { SelfUser } from "../../bindings/TDrive/internal/app/models";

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

export default function AccountPage() {
  const app = useApp();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [deleteData, setDeleteData] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useBackHandler(logoutOpen, () => {
    setLogoutOpen(false);
    return true;
  });

  useEffect(() => {
    if (app.tab !== "account") {
      setLogoutOpen(false);
      setDeleteData(false);
    }
  }, [app.tab]);

  const insets = app.safeArea;
  const user = app.selfUser;
  const avatar = photoURL(user);
  const displayName = user?.display_name?.trim() || (user ? "Telegram user" : "Loading account…");

  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    await refreshAccount();
    setRefreshing(false);
  };

  return (
    <div
      className="h-full overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]"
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
            <h1 className="text-[22px] leading-tight font-semibold tracking-[-0.01em] text-white">
              Account
            </h1>
            <p className="mt-0.5 truncate text-[13px] text-white/45">Profile, storage and session</p>
          </div>
          <GlassButtonGroup aria-label="Account actions" size="md" className="shrink-0">
            <GlassButtonGroupItem
              aria-label="Refresh account"
              onClick={() => void refresh()}
            >
              <HugeiconsIcon
                icon={Refresh01Icon}
                className={refreshing ? "animate-spin" : ""}
              />
            </GlassButtonGroupItem>
          </GlassButtonGroup>
        </header>

        <section className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
          <div className="flex items-center gap-3.5">
            {avatar ? (
              <img
                src={avatar}
                alt=""
                className="size-14 shrink-0 rounded-full border border-white/15 object-cover"
              />
            ) : (
              <span className="flex size-14 shrink-0 items-center justify-center rounded-full border border-white/15 bg-gradient-to-br from-sky-500/30 to-teal-400/20 text-lg font-semibold text-white">
                {initialsOf(user)}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-semibold text-white">{displayName}</p>
              {user?.username && (
                <p className="mt-0.5 truncate text-sm text-sky-300/85">@{user.username}</p>
              )}
              <p className="mt-0.5 truncate text-xs text-white/40">
                Telegram ID {user?.user_id || app.myUserId || "…"}
              </p>
            </div>
          </div>
        </section>

        <section>
          <h2 className="pb-2 text-[11px] font-semibold tracking-wider text-white/40 uppercase">
            Storage
          </h2>
          <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
                <HugeiconsIcon icon={CloudServerIcon} className="size-5 text-sky-300" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-white/55">Storage used</p>
                <p className="text-lg font-semibold text-white">
                  {formatBytes(app.storageUsed)}
                </p>
              </div>
            </div>
            <p className="mt-2 text-xs text-white/40">Across your personal and shared XepDrives.</p>
          </div>
        </section>

        <section>
          <h2 className="pb-2 text-[11px] font-semibold tracking-wider text-white/40 uppercase">
            Settings
          </h2>
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035]">
            <button
              type="button"
              onClick={() => setTab("drives")}
              className="flex min-h-12 w-full cursor-pointer items-center gap-3 px-4 text-left outline-none hover:bg-white/[0.04] focus-visible:bg-white/[0.05]"
            >
              <HugeiconsIcon icon={HardDriveIcon} className="size-5 shrink-0 text-white/55" />
              <span className="min-w-0 flex-1 text-sm text-white/85">Manage drives</span>
              <HugeiconsIcon icon={ArrowRight01Icon} className="size-4 shrink-0 text-white/35" />
            </button>
            <div className="h-px bg-white/[0.07]" />
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={refreshing}
              className="flex min-h-12 w-full cursor-pointer items-center gap-3 px-4 text-left outline-none hover:bg-white/[0.04] focus-visible:bg-white/[0.05] disabled:cursor-wait disabled:opacity-60"
            >
              <HugeiconsIcon icon={Refresh01Icon} className="size-5 shrink-0 text-white/55" />
              <span className="min-w-0 flex-1 text-sm text-white/85">
                {refreshing ? "Refreshing…" : "Refresh account & storage"}
              </span>
            </button>
            <div className="h-px bg-white/[0.07]" />
            <div className="flex min-h-12 items-center gap-3 px-4">
              <HugeiconsIcon
                icon={UserAccountIcon}
                className="size-5 shrink-0 text-white/55"
              />
              <span className="min-w-0 flex-1 text-sm text-white/85">XepDrive</span>
              <span className="shrink-0 text-xs text-white/40">1.0.0</span>
            </div>
          </div>
        </section>

        <GlassButton
          size="lg"
          className="w-full justify-start text-red-300!"
          icon={<HugeiconsIcon icon={Logout01Icon} />}
          iconPosition="start"
          onClick={() => setLogoutOpen(true)}
        >
          Log out
        </GlassButton>

        <p className="pb-1 text-center text-xs text-white/30">
          XepDrive 1.0.0 · Personal Telegram-backed file manager
        </p>
      </div>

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
    </div>
  );
}
