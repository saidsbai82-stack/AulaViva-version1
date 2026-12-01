import { useEffect, useState } from "react";
import { DashboardView } from "./components/DashboardView";
import { GrammarView } from "./components/GrammarView";
import { ListeningView } from "./components/ListeningView";
import { OnboardingView } from "./components/OnboardingView";
import { ProductionView } from "./components/ProductionView";
import { ProfileModal } from "./components/ProfileModal";
import { ReadingView } from "./components/ReadingView";
import { TopNav } from "./components/TopNav";
import { VideoLearningView } from "./components/VideoLearningView";
import {
  createUserProfile,
  getActiveUserId,
  loadUsers,
  setActiveUserId,
  updateUserInStorage,
} from "./storage";
import type { CefrLevel, NavSection, UiLanguage, UserProfile } from "./types";

const THEME_STORAGE_KEY = "aulaviva_theme_v1";

export default function App() {
  const [users, setUsers] = useState<UserProfile[]>(() => loadUsers());
  const [activeUserId, setActiveId] = useState<string | null>(() => {
    const savedId = getActiveUserId();
    const list = loadUsers();
    if (savedId && list.some((u) => u.id === savedId)) return savedId;
    return null;
  });
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    const savedId = getActiveUserId();
    const list = loadUsers();
    return !(savedId && list.some((u) => u.id === savedId));
  });
  const [previewLang, setPreviewLang] = useState<UiLanguage>("ar");
  const [activeSection, setActiveSection] = useState<NavSection>("dashboard");
  const [grammarFilterOverride, setGrammarFilterOverride] = useState<"all" | CefrLevel>("all");
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === "dark";
    } catch {
      return false;
    }
  });

  const activeUser = users.find((u) => u.id === activeUserId) || null;
  const currentLang: UiLanguage = activeUser ? activeUser.language : previewLang;
  const isRtl = currentLang === "ar";

  useEffect(() => {
    document.documentElement.lang = currentLang;
    document.documentElement.dir = isRtl ? "rtl" : "ltr";
  }, [currentLang, isRtl]);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const handleRegister = (name: string, language: UiLanguage, level: CefrLevel) => {
    const created = createUserProfile(name, language, level);
    setUsers(loadUsers());
    setActiveId(created.id);
    setShowOnboarding(false);
    setActiveSection("dashboard");
  };

  const handleSelectExisting = (userId: string) => {
    setActiveUserId(userId);
    setActiveId(userId);
    setShowOnboarding(false);
    setActiveSection("dashboard");
  };

  const handleQuickTrial = (language: UiLanguage) => {
    const guestLabel =
      language === "ar"
        ? "زائر"
        : language === "es"
        ? "Invitado"
        : language === "fr"
        ? "Invité"
        : "Guest";
    const existingGuest = users.find((u) => u.name === guestLabel);
    if (existingGuest) {
      setActiveUserId(existingGuest.id);
      setActiveId(existingGuest.id);
    } else {
      const created = createUserProfile(guestLabel, language, "A1");
      setUsers(loadUsers());
      setActiveId(created.id);
    }
    setShowOnboarding(false);
    setGrammarFilterOverride("A1");
    setActiveSection("grammar");
  };

  const handleLogout = () => {
    setActiveUserId(null);
    setActiveId(null);
    setShowOnboarding(true);
  };

  const handleUpdateUser = (updated: UserProfile) => {
    const nextUsers = updateUserInStorage(updated);
    setUsers(nextUsers);
  };

  const handleCreateNewUser = () => {
    setProfileModalOpen(false);
    setShowOnboarding(true);
  };

  const handleNavigate = (section: NavSection) => {
    if (section === "grammar") {
      setGrammarFilterOverride("all");
    }
    setActiveSection(section);
  };

  const handleNavigateToGrammarLevel = (lvl: CefrLevel | "all") => {
    setGrammarFilterOverride(lvl);
    setActiveSection("grammar");
  };

  if (showOnboarding || !activeUser) {
    return (
      <OnboardingView
        existingUsers={users}
        initialLanguage={previewLang}
        onRegister={handleRegister}
        onSelectExisting={handleSelectExisting}
        onQuickTrial={handleQuickTrial}
        onPreviewLanguageChange={setPreviewLang}
      />
    );
  }

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className="min-h-screen bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-800 dark:text-slate-100 flex flex-col transition-colors duration-300"
    >
      <TopNav
        user={activeUser}
        activeSection={activeSection}
        onNavigate={handleNavigate}
        onOpenProfileModal={() => setProfileModalOpen(true)}
        onLogout={handleLogout}
      />

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-28 lg:pt-8 lg:pb-28">
        {activeSection === "dashboard" && (
          <DashboardView
            user={activeUser}
            onUpdateUser={handleUpdateUser}
            onNavigate={handleNavigate}
            onSelectGrammarLevel={handleNavigateToGrammarLevel}
          />
        )}
        {activeSection === "grammar" && (
          <GrammarView
            user={activeUser}
            initialLevelFilter={grammarFilterOverride}
            onUpdateUser={handleUpdateUser}
          />
        )}
        {activeSection === "reading" && (
          <ReadingView user={activeUser} onUpdateUser={handleUpdateUser} />
        )}
        {activeSection === "listening" && (
          <ListeningView user={activeUser} onUpdateUser={handleUpdateUser} />
        )}
        {activeSection === "production" && (
          <ProductionView user={activeUser} onUpdateUser={handleUpdateUser} />
        )}
        {activeSection === "videos" && (
          <VideoLearningView user={activeUser} onUpdateUser={handleUpdateUser} />
        )}
      </main>

      {profileModalOpen && (
        <ProfileModal
          user={activeUser}
          allUsers={users}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onClose={() => setProfileModalOpen(false)}
          onUpdateUser={handleUpdateUser}
          onSwitchUser={handleSelectExisting}
          onCreateNewUser={handleCreateNewUser}
        />
      )}
    </div>
  );
}
