import { useEffect, type ReactNode } from "react";
import { GlassButton } from "@/components/liquid-glass";
import { GlassToaster } from "@/components/liquid-glass/glass-toast";
import BottomNavigation from "@/components/BottomNavigation";
import { appBack, connectAppEvents, initialize } from "@/state/flow";
import { useApp, type Tab } from "@/state/store";
import AccountPage from "@/screens/AccountPage";
import AuthScreens from "@/screens/AuthScreens";
import DrivesPage from "@/screens/DrivesPage";
import HomePage from "@/screens/HomePage";
import SetupScreen from "@/screens/SetupScreen";
import SplashScreen from "@/screens/SplashScreen";
import TransfersPage from "@/screens/TransfersPage";

declare global {
  interface Window {
    __tdriveHandleBack?: () => boolean;
  }
}

function FatalScreen({ message }: { message: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-xl font-semibold">XepDrive could not start</h1>
      <p className="max-w-sm text-sm text-white/60">{message}</p>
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
    return () => {
      delete window.__tdriveHandleBack;
      disconnect();
    };
  }, []);

  return (
    <div className="h-full overflow-hidden">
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
