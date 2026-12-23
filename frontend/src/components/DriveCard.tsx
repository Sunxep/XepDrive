import { HugeiconsIcon } from "@hugeicons/react";
import {
  Copy01Icon,
  HardDriveIcon,
  MoreHorizontalIcon,
  Tick02Icon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons";
import { GlassButton } from "@/components/liquid-glass";
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuTrigger,
} from "@/components/liquid-glass/glass-dropdown-menu";
import type { ChannelInfo } from "../../bindings/TDrive/internal/app/models";

type Props = {
  channel: ChannelInfo;
  active: boolean;
  busyLabel: string;
  onSwitch: () => void;
  onCopyInvite: () => void;
  onLeave: () => void;
};

export default function DriveCard({
  channel,
  active,
  busyLabel,
  onSwitch,
  onCopyInvite,
  onLeave,
}: Props) {
  const isPersonal = channel.kind === "personal";
  const hasMenu = !isPersonal || !!channel.invite_link;

  return (
    <div
      className={`rounded-2xl border p-3.5 transition-colors ${
        active
          ? "border-sky-400/35 bg-sky-400/[0.07]"
          : "border-white/10 bg-white/[0.035]"
      }`}
    >
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
          <HugeiconsIcon
            icon={isPersonal ? HardDriveIcon : UserGroupIcon}
            className={`size-5 ${active ? "text-sky-300" : "text-white/60"}`}
          />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-white">
              {channel.title}
            </h3>
            {active && (
              <span className="flex shrink-0 items-center gap-1 rounded-full border border-sky-300/25 bg-sky-400/15 px-2 py-0.5 text-[11px] font-semibold text-sky-200">
                <HugeiconsIcon icon={Tick02Icon} className="size-3" />
                Active
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate text-xs text-white/45">
            {isPersonal ? "Personal drive" : "Shared drive"} · ID {channel.id}
          </p>
        </div>
        {hasMenu && (
          <GlassDropdownMenu>
            <GlassDropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={`Actions for ${channel.title}`}
                className="-mt-1 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/45 outline-none transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:ring-2 focus-visible:ring-sky-400/70"
              >
                <HugeiconsIcon icon={MoreHorizontalIcon} className="size-5" />
              </button>
            </GlassDropdownMenuTrigger>
            <GlassDropdownMenuContent align="end">
              {channel.invite_link && (
                <GlassDropdownMenuItem onSelect={onCopyInvite}>
                  <HugeiconsIcon icon={Copy01Icon} />
                  Copy invite link
                </GlassDropdownMenuItem>
              )}
              {!isPersonal && (
                <GlassDropdownMenuItem destructive onSelect={onLeave}>
                  <HugeiconsIcon icon={UserGroupIcon} />
                  Leave drive
                </GlassDropdownMenuItem>
              )}
            </GlassDropdownMenuContent>
          </GlassDropdownMenu>
        )}
      </div>

      {!active && (
        <div className="mt-3 flex justify-end">
          <GlassButton
            size="md"
            material="tinted"
            className="bg-[#3d63b8]/85 text-white"
            disabled={busyLabel !== ""}
            onClick={onSwitch}
          >
            {busyLabel || "Use this drive"}
          </GlassButton>
        </div>
      )}
    </div>
  );
}
