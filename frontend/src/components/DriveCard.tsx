import { HugeiconsIcon } from "@hugeicons/react";
import {
  Copy01Icon,
  Edit01Icon,
  HardDriveIcon,
  InformationCircleIcon,
  Logout01Icon,
  MoreHorizontalIcon,
  Tick02Icon,
  UserGroupIcon,
  Delete02Icon,
} from "@hugeicons/core-free-icons";
import { GlassButton } from "@/components/liquid-glass";
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
} from "@/components/liquid-glass/glass-dropdown-menu";
import type { ChannelInfo } from "../../bindings/TDrive/internal/app/models";

type Props = {
  channel: ChannelInfo;
  active: boolean;
  busyLabel: string;
  onSwitch: () => void;
  onCopyInvite: () => void;
  onRename: () => void;
  onDetails: () => void;
  onRemove: () => void;
  onLeave: () => void;
};

export default function DriveCard({
  channel,
  active,
  busyLabel,
  onSwitch,
  onCopyInvite,
  onRename,
  onDetails,
  onRemove,
  onLeave,
}: Props) {
  const isPersonal = channel.kind === "personal";

  return (
    <div
      className={`rounded-2xl border p-3.5 transition-colors ${
        active
          ? "border-[var(--x-border-strong)] bg-[var(--x-panel-strong)]"
          : "border-[var(--x-border)] bg-[var(--x-panel)]"
      }`}
    >
      <div className="flex items-start gap-3">
        <span className="x-icon-tile size-10">
          <HugeiconsIcon icon={isPersonal ? HardDriveIcon : UserGroupIcon} className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-[var(--x-text)]">
              {channel.title}
            </h3>
            {active && (
              <span className="x-chip x-chip-active shrink-0">
                <HugeiconsIcon icon={Tick02Icon} className="size-3" />
                Active
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate text-xs text-[var(--x-muted)]">
            {isPersonal ? "Personal drive" : "Shared drive"} · ID {channel.id}
          </p>
        </div>
        <GlassDropdownMenu>
          <GlassDropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Actions for ${channel.title}`}
              className="x-menu-btn -mt-1 size-9"
            >
              <HugeiconsIcon icon={MoreHorizontalIcon} className="size-5" />
            </button>
          </GlassDropdownMenuTrigger>
          <GlassDropdownMenuContent align="end">
            <GlassDropdownMenuItem onSelect={onRename}>
              <HugeiconsIcon icon={Edit01Icon} />
              Rename
            </GlassDropdownMenuItem>
            <GlassDropdownMenuItem onSelect={onDetails}>
              <HugeiconsIcon icon={InformationCircleIcon} />
              Details
            </GlassDropdownMenuItem>
            {channel.invite_link && (
              <GlassDropdownMenuItem onSelect={onCopyInvite}>
                <HugeiconsIcon icon={Copy01Icon} />
                Copy invite link
              </GlassDropdownMenuItem>
            )}
            {!isPersonal && (
              <>
                <GlassDropdownMenuSeparator />
                <GlassDropdownMenuItem onSelect={onRemove}>
                  <HugeiconsIcon icon={Delete02Icon} />
                  Remove from XepDrive
                </GlassDropdownMenuItem>
                <GlassDropdownMenuItem destructive onSelect={onLeave}>
                  <HugeiconsIcon icon={Logout01Icon} />
                  Leave drive
                </GlassDropdownMenuItem>
              </>
            )}
          </GlassDropdownMenuContent>
        </GlassDropdownMenu>
      </div>

      {!active && (
        <div className="mt-3 flex justify-end">
          <GlassButton
            size="md"
            material="tinted"
            className="bg-[var(--x-accent)]! text-[var(--x-accent-ink)]!"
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
