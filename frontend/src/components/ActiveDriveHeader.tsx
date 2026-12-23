import { HugeiconsIcon } from "@hugeicons/react";
import {
  Add01Icon,
  ArrowDown01Icon,
  HardDriveIcon,
  MoreHorizontalIcon,
  Refresh01Icon,
  Search01Icon,
  Settings01Icon,
  Tick02Icon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons";
import { GlassButtonGroup, GlassButtonGroupItem } from "@/components/liquid-glass";
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
} from "@/components/liquid-glass/glass-dropdown-menu";
import { refreshActive, setTab, switchChannel } from "@/state/flow";
import { useApp } from "@/state/store";

type Props = {
  itemCount: number | null;
  loading: boolean;
  onToggleSearch: () => void;
  onNewFolder: () => void;
};

export default function ActiveDriveHeader({
  itemCount,
  loading,
  onToggleSearch,
  onNewFolder,
}: Props) {
  const app = useApp();
  const active = app.channels.find((c) => Number(c.id) === app.activeChannelId);
  const kindLabel = active ? (active.kind === "personal" ? "Personal" : "Shared") : "";
  const countLabel = loading
    ? "Loading…"
    : itemCount === null
      ? "—"
      : `${itemCount} ${itemCount === 1 ? "item" : "items"}`;
  const subtitle = active ? `${kindLabel} · ${countLabel}` : "No drive selected";

  const titleBlock = (
    <>
      <h1 className="truncate text-[22px] leading-tight font-semibold tracking-[-0.01em] text-white">
        {active?.title ?? "XepDrive"}
      </h1>
      <p className="mt-0.5 truncate text-[13px] text-white/45">{subtitle}</p>
    </>
  );

  return (
    <div className="flex items-start justify-between gap-2 pb-3">
      <div className="min-w-0 flex-1">
        {app.channels.length > 0 ? (
          <GlassDropdownMenu>
            <GlassDropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Switch drive"
                className="flex min-w-0 max-w-full cursor-pointer items-center gap-1.5 rounded-xl text-left outline-none transition-transform duration-150 active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-sky-400/70 motion-reduce:transform-none"
              >
                <span className="min-w-0">{titleBlock}</span>
                <HugeiconsIcon icon={ArrowDown01Icon} className="mt-1 size-4 shrink-0 text-white/45" />
              </button>
            </GlassDropdownMenuTrigger>
            <GlassDropdownMenuContent align="start">
              {app.channels.map((channel) => {
                const isActive = Number(channel.id) === app.activeChannelId;
                return (
                  <GlassDropdownMenuItem
                    key={channel.id}
                    onSelect={() => void switchChannel(Number(channel.id))}
                  >
                    <HugeiconsIcon
                      icon={channel.kind === "personal" ? HardDriveIcon : UserGroupIcon}
                      className="text-white/60"
                    />
                    <span className="min-w-0 flex-1 truncate">{channel.title}</span>
                    {isActive && <HugeiconsIcon icon={Tick02Icon} className="text-sky-300" />}
                  </GlassDropdownMenuItem>
                );
              })}
              <GlassDropdownMenuSeparator />
              <GlassDropdownMenuItem onSelect={() => setTab("drives")}>
                <HugeiconsIcon icon={Settings01Icon} />
                Manage drives…
              </GlassDropdownMenuItem>
            </GlassDropdownMenuContent>
          </GlassDropdownMenu>
        ) : (
          <div className="min-w-0">{titleBlock}</div>
        )}
      </div>

      {active && (
        <GlassDropdownMenu>
          <GlassButtonGroup aria-label="Home actions" size="md" className="shrink-0">
            <GlassButtonGroupItem aria-label="Search files" onClick={onToggleSearch}>
              <HugeiconsIcon icon={Search01Icon} />
            </GlassButtonGroupItem>
            <GlassButtonGroupItem aria-label="Refresh drive" onClick={() => void refreshActive()}>
              <HugeiconsIcon icon={Refresh01Icon} />
            </GlassButtonGroupItem>
            <GlassDropdownMenuTrigger asChild>
              <GlassButtonGroupItem aria-label="More actions">
                <HugeiconsIcon icon={MoreHorizontalIcon} />
              </GlassButtonGroupItem>
            </GlassDropdownMenuTrigger>
          </GlassButtonGroup>
          <GlassDropdownMenuContent align="end">
            <GlassDropdownMenuItem onSelect={onNewFolder}>
              <HugeiconsIcon icon={Add01Icon} />
              New folder
            </GlassDropdownMenuItem>
            <GlassDropdownMenuItem onSelect={() => setTab("drives")}>
              <HugeiconsIcon icon={HardDriveIcon} />
              Manage drives
            </GlassDropdownMenuItem>
            <GlassDropdownMenuItem onSelect={() => setTab("account")}>
              <HugeiconsIcon icon={Settings01Icon} />
              Account
            </GlassDropdownMenuItem>
          </GlassDropdownMenuContent>
        </GlassDropdownMenu>
      )}
    </div>
  );
}
