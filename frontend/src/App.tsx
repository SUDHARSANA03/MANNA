import React, { useCallback, useEffect, useRef, useState } from "react";
import { Menu } from "lucide-react";
import { DashboardPage } from "./components/DashboardPage";
import { GoldEntryPage } from "./components/GoldEntryPage";
import { HistoryPage } from "./components/HistoryPage";
import { LoginPage } from "./components/LoginPage";
import { SettingsPage } from "./components/SettingsPage";
import { Sidebar } from "./components/Sidebar";
import { TurnoverPage } from "./components/TurnoverPage";
import {
  api,
  clearAuth,
  getStoredToken,
  getStoredUser,
  setUnauthorizedHandler,
  storeAuth,
} from "./lib/api";
import type { AppSettings, NavSection, User } from "./types";

const DEFAULT_APP_SETTINGS: AppSettings = {
  company_name: "MANNA",
  software_name: "MANNA",
  subtitle: "Gold Processing & Record Management System",
};

export const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(() => {
    const token = getStoredToken();
    return token ? getStoredUser() : null;
  });
  const [activeSection, setActiveSection] = useState<NavSection>("dashboard");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const beforeNavigateRef = useRef<(() => Promise<void>) | null>(null);

  const registerFlushHandler = useCallback((fn: (() => Promise<void>) | null) => {
    beforeNavigateRef.current = fn;
  }, []);

  const handleNavigate = useCallback(async (section: NavSection) => {
    if (beforeNavigateRef.current) {
      await beforeNavigateRef.current();
    }
    setActiveSection(section);
  }, []);

  useEffect(() => {
    document.title = appSettings.software_name || "MANNA";
  }, [appSettings.software_name]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void (async () => {
      try {
        const [me, cfg] = await Promise.all([api.me(), api.getSettings()]);
        if (!cancelled) {
          setUser(me);
          setAppSettings(cfg);
        }
      } catch {
        // handled by unauthorized handler or offline mode
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const handleLoginSuccess = (token: string, loggedInUser: User) => {
    storeAuth(token, loggedInUser);
    setUser(loggedInUser);
    setActiveSection("dashboard");
  };

  const handleLogout = () => {
    clearAuth();
    setUser(null);
  };

  if (!user) {
    return <LoginPage onSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="flex min-h-screen bg-ivory-50 text-charcoal-900">
      <Sidebar
        active={activeSection}
        onNavigate={(section) => void handleNavigate(section)}
        user={user}
        appSettings={appSettings}
        onLogout={handleLogout}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-ivory-200 bg-white/95 px-4 py-3 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-md border border-ivory-200 p-1.5 text-charcoal-700 hover:bg-ivory-100 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <div className="text-sm font-bold text-charcoal-900">
                {appSettings.company_name}
              </div>
              <div className="text-[11px] text-charcoal-500">{appSettings.subtitle}</div>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs text-charcoal-600">
            <span className="h-2 w-2 rounded-full bg-gold-500" />
            <span className="font-medium text-charcoal-800">{appSettings.software_name}</span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          {activeSection === "dashboard" && (
            <DashboardPage onNavigate={(section) => void handleNavigate(section)} />
          )}
          {activeSection === "gold-entry" && (
            <GoldEntryPage user={user} registerFlushHandler={registerFlushHandler} />
          )}
          {activeSection === "turnover" && <TurnoverPage />}
          {activeSection === "history" && <HistoryPage />}
          {activeSection === "settings" && (
            <SettingsPage
              user={user}
              appSettings={appSettings}
              onSettingsUpdated={setAppSettings}
            />
          )}
        </main>
      </div>
    </div>
  );
};

export default App;

