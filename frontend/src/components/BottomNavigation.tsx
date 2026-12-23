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
      <div className="pointer-events-auto relative flex h-[66px] items-center rounded-full border border-white/[0.12] bg-[#0b1120]/72 p-1.5 shadow-[0_18px_48px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.10)] backdrop-blur-xl backdrop-saturate-150">
        <span
          aria-hidden
          className="pointer-events-none absolute top-1.5 bottom-1.5 left-1.5 rounded-full bg-gradient-to-b from-white/[0.17] to-white/[0.06] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_4px_18px_rgba(59,130,246,0.18)] ring-1 ring-white/15 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform motion-reduce:transition-none"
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
              className={`relative z-10 flex h-full min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-full text-[11px] font-medium transition-[color,transform] duration-200 outline-none select-none focus-visible:ring-2 focus-visible:ring-sky-400/70 active:scale-[0.94] motion-reduce:transform-none ${
                active ? "text-white" : "text-white/48 hover:text-white/75 active:text-white/80"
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
