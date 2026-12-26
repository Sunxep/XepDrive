import { useEffect, type ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { WifiOff01Icon } from "@hugeicons/core-free-icons";
import { GlassToaster } from "@/components/liquid-glass/glass-toast";
import BottomNavigation from "@/components/BottomNavigation";
import {
  applyPreferencesToDocument,
  watchSystemTheme,
} from "@/lib/preferences";
import { appBack, connectAppEvents, initialize, refreshSafeAreaInsets, setOnline } from "@/state/flow";
import { getState, useApp, type Tab } from "@/state/store";
import AccountPage from "@/screens/AccountPage";
import AuthScreens from "@/screens/AuthScreens";
import DrivesPage from "@/screens/DrivesPage";
import HomePage from "@/screens/HomePage";
import SetupScreen from "@/screens/SetupScreen";
import SplashScreen from "@/screens/SplashScreen";
import TransfersPage from "@/screens/TransfersPage";
import { GlassButton } from "@/components/liquid-glass";

declare global {
  interface Window {
    __tdriveHandleBack?: () => boolean;
  }
}

function FatalScreen({ message }: { message: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="x-heading text-xl">XepDrive could not start</h1>
      <p className="x-muted max-w-sm text-sm">{message}</p>
      <GlassButton size="lg" onClick={() => void initialize()}>
        Retry
      </GlassButton>
    </div>
  );
}

/**
 * All four tabs stay mounted so folder navigation, search and scroll position
 * survive switching. The active pane fades/slides in with transform + opacity
 * only, and inactive panes are inert so they cannot take focus or clicks.
 */
function TabPane({ tab, active, children }: { tab: Tab; active: boolean; children: ReactNode }) {
  return (
    <section
      aria-label={tab}
      data-tab-pane={tab}
      data-active={active ? "true" : "false"}
      aria-hidden={active ? undefined : true}
      inert={active ? undefined : true}
      className="tab-pane"
    >
      {children}
    </section>
  );
}

export default function App() {
  const app = useApp();
  const dashboard = app.view === "dashboard";

  useEffect(() => {
    // Events first: login results can arrive while startup is still running.
    const disconnect = connectAppEvents();
    void initialize();
    // MainActivity.java asks the page whether back was handled in-app.
    window.__tdriveHandleBack = appBack;
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    const onResize = () => void refreshSafeAreaInsets();
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      delete window.__tdriveHandleBack;
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
      disconnect();
    };
  }, []);

  useEffect(() => {
    applyPreferencesToDocument(app.prefs);
  }, [app.prefs]);

  useEffect(() => {
    if (app.prefs.theme !== "system") return;
    return watchSystemTheme(() => applyPreferencesToDocument(getState().prefs));
  }, [app.prefs.theme]);

  return (
    <div className="app-shell h-full overflow-hidden">
      {!app.online && (
        <div className="x-offline-banner x-glass-surface" role="status">
          <HugeiconsIcon icon={WifiOff01Icon} className="size-4" />
          <span>You're offline. XepDrive will show errors until the connection returns.</span>
        </div>
      )}
      {app.view === "splash" && <SplashScreen />}
      {app.view === "setup" && <SetupScreen />}
      {app.view === "auth" && <AuthScreens />}
      {dashboard && (
        <>
          <div className="relative h-full overflow-hidden">
            <TabPane tab="home" active={app.tab === "home"}>
              <HomePage />
            </TabPane>
            <TabPane tab="drives" active={app.tab === "drives"}>
              <DrivesPage />
            </TabPane>
            <TabPane tab="transfers" active={app.tab === "transfers"}>
              <TransfersPage />
            </TabPane>
            <TabPane tab="account" active={app.tab === "account"}>
              <AccountPage />
            </TabPane>
          </div>
          <BottomNavigation />
        </>
      )}
      {app.view === "fatal" && <FatalScreen message={app.fatal} />}
      <GlassToaster
        side="bottom"
        align="center"
        offset={dashboard ? app.safeArea.bottom + 92 : 20}
      />
    </div>
  );
}
