import type { ComponentProps } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDataTransferVerticalIcon,
  HardDriveIcon,
  Home01Icon,
  UserAccountIcon,
} from "@hugeicons/core-free-icons";
import { setTab } from "@/state/flow";
import { useApp, type Tab } from "@/state/store";

type IconType = ComponentProps<typeof HugeiconsIcon>["icon"];

const ITEMS: { tab: Tab; label: string; icon: IconType }[] = [
  { tab: "home", label: "Home", icon: Home01Icon },
  { tab: "drives", label: "Drives", icon: HardDriveIcon },
  { tab: "transfers", label: "Transfers", icon: ArrowDataTransferVerticalIcon },
  { tab: "account", label: "Account", icon: UserAccountIcon },
];

/**
 * Floating liquid-glass tab bar, positioned above the Android system gesture
 * area. A single soft highlight slides between the four tabs.
 */
export default function BottomNavigation() {
  const app = useApp();
  const activeIndex = Math.max(
    0,
    ITEMS.findIndex((item) => item.tab === app.tab),
  );

  return (
    <nav
      aria-label="Sections"
      className="pointer-events-none fixed left-1/2 z-40 -translate-x-1/2 px-4"
      style={{
        bottom: app.safeArea.bottom + 12,
        width: "min(100%, 27rem)",
      }}
    >
      <div className="x-nav-glass x-glass-surface pointer-events-auto relative flex h-[66px] items-center rounded-full p-1.5">
        <span
          aria-hidden
          className="x-nav-active pointer-events-none absolute top-1.5 bottom-1.5 left-1.5 rounded-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform motion-reduce:transition-none"
          style={{
            width: `calc((100% - 0.75rem) / ${ITEMS.length})`,
            transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
          }}
        />
        {ITEMS.map((item) => {
          const active = item.tab === app.tab;
          return (
            <button
              key={item.tab}
              type="button"
              onClick={() => setTab(item.tab)}
              aria-label={item.label}
              aria-current={active ? "page" : undefined}
              className={`relative z-10 flex h-full min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-full text-[11px] font-medium transition-[color,transform] duration-200 outline-none select-none focus-visible:ring-2 focus-visible:ring-[var(--x-ring)] active:scale-[0.94] motion-reduce:transform-none ${
                active
                  ? "text-[var(--x-text)]"
                  : "text-[var(--x-muted)] hover:text-[var(--x-text)]"
              }`}
            >
              <HugeiconsIcon
                icon={item.icon}
                className={`size-[21px] transition-transform duration-200 ease-out will-change-transform motion-reduce:transition-none ${
                  active ? "scale-105" : ""
                }`}
              />
              <span className="leading-none">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
