import { useEffect } from "react";
import { GlassButton } from "@/components/liquid-glass";
import { GlassToaster } from "@/components/liquid-glass/glass-toast";
import { connectAppEvents, initialize } from "@/state/flow";
import { useApp } from "@/state/store";
import AuthScreens from "@/screens/AuthScreens";
import Dashboard from "@/screens/Dashboard";
import DriveSetupScreen from "@/screens/DriveSetupScreen";
import SetupScreen from "@/screens/SetupScreen";
import SplashScreen from "@/screens/SplashScreen";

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

export default function App() {
  const app = useApp();

  useEffect(() => {
    // Events first: login results can arrive while startup is still running.
    const disconnect = connectAppEvents();
    void initialize();
    return disconnect;
  }, []);

  return (
    <div className="h-full">
      {app.view === "splash" && <SplashScreen />}
      {app.view === "setup" && <SetupScreen />}
      {app.view === "auth" && <AuthScreens />}
      {app.view === "drive-setup" && <DriveSetupScreen />}
      {app.view === "dashboard" && <Dashboard />}
      {app.view === "fatal" && <FatalScreen message={app.fatal} />}
      <GlassToaster side="bottom" align="center" />
    </div>
  );
}
