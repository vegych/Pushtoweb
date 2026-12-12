import React, { useState, useEffect, useCallback } from 'react';
import { Header, ActiveTab } from './components/Header';
import { DashboardTab } from './components/DashboardTab';
import { SidebarDrawer } from './components/SidebarDrawer';
import { DesktopSidebar } from './components/DesktopSidebar';
import { AppFiltersTab } from './components/AppFiltersTab';
import { TelegramSettingsTab } from './components/TelegramSettingsTab';
import { SmtpSettingsTab } from './components/SmtpSettingsTab';
import { TemplateEditorTab } from './components/TemplateEditorTab';
import { LogsTab } from './components/LogsTab';
import { SettingsTab } from './components/SettingsTab';
import { UpdateModal } from './components/UpdateModal';
import { AuthGate } from './components/AuthGate';
import { AppFilterRule, ForwardedMessageLog, ForwardingSettings } from './types';
import { Language, LanguageMode, Theme, ThemeMode, translations, detectSystemLanguage, detectSystemTheme } from './utils/i18n';
import { 
  loadSettings, 
  saveSettings, 
  loadRules, 
  saveRules, 
  loadLogs, 
  saveLogs 
} from './services/storage';
import { syncDeviceApps } from './utils/appScanner';
import { sendTelegramMessage } from './services/telegram';
import { checkAppUpdate, VersionInfo } from './utils/version';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

const TABS: ActiveTab[] = ['dashboard', 'filters', 'telegram', 'smtp', 'templates', 'logs', 'settings'];

function tabFromHash(): ActiveTab {
  if (typeof window === 'undefined') return 'dashboard';
  const value = window.location.hash.replace(/^#\/?/, '').trim();
  return TABS.includes(value as ActiveTab) ? (value as ActiveTab) : 'dashboard';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>(tabFromHash);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [settings, setSettings] = useState<ForwardingSettings>(loadSettings);
  const [rules, setRules] = useState<AppFilterRule[]>(loadRules);
  const [logs, setLogs] = useState<ForwardedMessageLog[]>(loadLogs);
  const [isTesting, setIsTesting] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error'; id: number } | null>(null);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<VersionInfo | null>(null);

  // Background check for newer app version
  useEffect(() => {
    checkAppUpdate()
      .then((info) => {
        setUpdateInfo(info);
      })
      .catch(() => {});
  }, []);

  // Automatic language state with system detection
  const [langMode, setLangMode] = useState<LanguageMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('pushtoweb_lang_mode') as LanguageMode | null;
      if (saved === 'auto' || saved === 'ru' || saved === 'en') return saved;
      const legacy = localStorage.getItem('pushtoweb_lang') as LanguageMode | null;
      if (legacy === 'ru' || legacy === 'en') return legacy;
    }
    return 'auto';
  });

  const [systemLang, setSystemLang] = useState<Language>(detectSystemLanguage);
  const lang: Language = langMode === 'auto' ? systemLang : langMode;

  // Listen for system language changes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleLangChange = () => {
      setSystemLang(detectSystemLanguage());
    };
    window.addEventListener('languagechange', handleLangChange);
    return () => window.removeEventListener('languagechange', handleLangChange);
  }, []);

  // Theme state defaulting to dark
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('pushtoweb_theme_mode') as ThemeMode | null;
      if (saved === 'auto' || saved === 'dark' || saved === 'light') return saved;
      const legacy = localStorage.getItem('pushtoweb_theme') as ThemeMode | null;
      if (legacy === 'dark' || legacy === 'light') return legacy;
    }
    return 'dark';
  });

  const [systemTheme, setSystemTheme] = useState<Theme>(detectSystemTheme);
  const effectiveTheme: Theme = themeMode === 'auto' ? systemTheme : themeMode;

  // Listen for system color scheme changes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleThemeChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? 'dark' : 'light');
    };
    setSystemTheme(mediaQuery.matches ? 'dark' : 'light');
    mediaQuery.addEventListener('change', handleThemeChange);
    return () => mediaQuery.removeEventListener('change', handleThemeChange);
  }, []);

  // Apply dark mode class to document element
  useEffect(() => {
    if (typeof document !== 'undefined') {
      if (effectiveTheme === 'dark') {
        document.documentElement.classList.add('dark');
        document.documentElement.classList.remove('light');
      } else {
        document.documentElement.classList.remove('dark');
        document.documentElement.classList.add('light');
      }
    }
  }, [effectiveTheme]);

  // Persist language mode
  useEffect(() => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('pushtoweb_lang_mode', langMode);
    }
  }, [langMode]);

  // Persist theme mode
  useEffect(() => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('pushtoweb_theme_mode', themeMode);
    }
  }, [themeMode]);

  // URL hash routing keeps browser back/forward and deep links working.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!window.location.hash) {
      window.history.replaceState(null, '', '#/dashboard');
    }
    const handleHashChange = () => setActiveTab(tabFromHash());
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const handleTabChange = useCallback((tab: ActiveTab) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined' && window.location.hash !== `#/${tab}`) {
      window.history.pushState(null, '', `#/${tab}`);
    }
  }, []);

  // Keep the document language, title and theme-color in sync with the UI.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = lang;
    document.documentElement.dir = 'ltr';
    const tabTitle = translations[lang][
      activeTab === 'dashboard'
        ? 'tabDashboard'
        : activeTab === 'filters'
        ? 'tabFilters'
        : activeTab === 'telegram'
        ? 'tabTelegram'
        : activeTab === 'smtp'
        ? 'tabSmtp'
        : activeTab === 'templates'
        ? 'tabTemplates'
        : activeTab === 'logs'
        ? 'tabLogs'
        : 'tabSettings'
    ];
    document.title = `PushToWeb — ${tabTitle}`;
    const themeColor = document.querySelector('meta[name="theme-color"]');
    themeColor?.setAttribute('content', effectiveTheme === 'dark' ? '#0284c7' : '#0ea5e9');
  }, [lang, activeTab, effectiveTheme]);

  const t = translations[lang];

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type, id: Date.now() });
  }, []);

  // Auto-dismiss toast. Errors stay longer so they can be read.
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), toast.type === 'error' ? 7000 : 3500);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Sync settings and rules with backend or Android Native Bridge on mount
  useEffect(() => {
    // 1. Scan installed apps from Android device if running inside native APK
    if (typeof window !== 'undefined' && window.AndroidBridge?.getInstalledApps) {
      setRules((prevRules) => {
        const { updatedRules } = syncDeviceApps(prevRules, true);
        saveRules(updatedRules);
        return updatedRules;
      });
    }

    // Check if running inside native Android App
    if (typeof window !== 'undefined' && window.AndroidBridge?.getTelegramConfig) {
      try {
        const raw = window.AndroidBridge.getTelegramConfig();
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed.botToken || parsed.chatId) {
            setSettings((prev) => ({
              ...prev,
              telegramBotToken: parsed.botToken || prev.telegramBotToken,
              telegramChatId: parsed.chatId || prev.telegramChatId,
              telegramApiEndpoint: parsed.apiEndpoint || prev.telegramApiEndpoint,
              customWebhookUrl: parsed.webhookUrl || prev.customWebhookUrl,
            }));
          }
        }
      } catch (e) {
        // ignore
      }
    }

    // Initial sync of filter rules to Android Native Bridge
    if (typeof window !== 'undefined' && window.AndroidBridge?.syncAppRules) {
      try {
        window.AndroidBridge.syncAppRules(JSON.stringify(rules));
      } catch (e) {
        // ignore
      }
    }

    if (typeof window !== 'undefined' && window.AndroidBridge?.syncForwardingSettings) {
      try {
        window.AndroidBridge.syncForwardingSettings(JSON.stringify(settings));
      } catch (e) {
        // ignore
      }
    }

    fetch('/api/settings')
      .then((res) => res.json())
      .then((backendSettings) => {
        if (backendSettings && backendSettings.telegramBotToken) {
          setSettings((prev) => ({ ...prev, ...backendSettings }));
        } else {
          fetch('/api/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(settings),
          }).catch(() => {});
        }
      })
      .catch(() => {});

    fetch('/api/rules')
      .then((res) => res.json())
      .then((backendRules) => {
        if (Array.isArray(backendRules) && backendRules.length > 0) {
          setRules(backendRules);
        } else {
          fetch('/api/rules', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(rules),
          }).catch(() => {});
        }
      })
      .catch(() => {});

    // Load logs from native Android bridge if running inside native APK
    if (typeof window !== 'undefined' && window.AndroidBridge?.getForwardedLogs) {
      try {
        const rawLogs = window.AndroidBridge.getForwardedLogs();
        if (rawLogs) {
          const parsedLogs = JSON.parse(rawLogs);
          if (Array.isArray(parsedLogs) && parsedLogs.length > 0) {
            setLogs(parsedLogs);
            saveLogs(parsedLogs);
          }
        }
      } catch (e) {
        // ignore
      }
    }

    fetch('/api/logs')
      .then((res) => res.json())
      .then((backendLogs) => {
        if (Array.isArray(backendLogs) && backendLogs.length > 0) {
          setLogs(backendLogs);
        }
      })
      .catch(() => {});
  }, []);

  // Handlers for state updates
  const handleUpdateSettings = (newSettings: ForwardingSettings) => {
    setSettings(newSettings);
    saveSettings(newSettings);

    // Sync directly to Android native config if running inside APK
    if (typeof window !== 'undefined' && window.AndroidBridge?.saveTelegramConfig) {
      try {
        window.AndroidBridge.saveTelegramConfig(
          newSettings.telegramBotToken || '',
          newSettings.telegramChatId || '',
          newSettings.telegramApiEndpoint || '',
          newSettings.customWebhookUrl || ''
        );
      } catch (e) {
        // ignore
      }
    }

    // Keep the native formatter/filter engine in sync with every UI change.
    if (typeof window !== 'undefined' && window.AndroidBridge?.syncForwardingSettings) {
      try {
        window.AndroidBridge.syncForwardingSettings(JSON.stringify(newSettings));
      } catch (e) {
        // ignore
      }
    }
  };

  const handleUpdateRules = (newRules: AppFilterRule[]) => {
    setRules(newRules);
    saveRules(newRules);
  };

  const handleRefreshLogs = useCallback(() => {
    if (typeof window !== 'undefined' && window.AndroidBridge?.getForwardedLogs) {
      try {
        const rawLogs = window.AndroidBridge.getForwardedLogs();
        if (rawLogs) {
          const parsedLogs = JSON.parse(rawLogs);
          if (Array.isArray(parsedLogs)) {
            setLogs(parsedLogs);
            saveLogs(parsedLogs);
            return;
          }
        }
      } catch (e) {
        // ignore
      }
    }

    fetch('/api/logs')
      .then((res) => res.json())
      .then((backendLogs) => {
        if (Array.isArray(backendLogs)) {
          setLogs(backendLogs);
          saveLogs(backendLogs);
        }
      })
      .catch(() => {});
  }, []);

  const handleClearLogs = () => {
    setLogs([]);
    saveLogs([]);
    if (typeof window !== 'undefined' && window.AndroidBridge?.clearForwardedLogs) {
      try {
        window.AndroidBridge.clearForwardedLogs();
      } catch (e) {
        // ignore
      }
    }
    fetch('/api/logs/clear', { method: 'POST' }).catch(() => {});
    showToast(lang === 'ru' ? 'Журнал сообщений успешно очищен' : 'Forwarding history log cleared', 'success');
  };

  const isConfigured = Boolean(settings.telegramBotToken && settings.telegramChatId);

  // Quick test button in Header / Drawer
  const handleQuickTest = async () => {
    if (!settings.telegramBotToken || !settings.telegramChatId) {
      setActiveTab('telegram');
      showToast(lang === 'ru' ? 'Укажите токен бота и Chat ID для отправки теста' : 'Enter bot token and Chat ID to send test', 'error');
      return;
    }

    setIsTesting(true);
    try {
      const timeStr = new Date().toLocaleTimeString(lang === 'ru' ? 'ru-RU' : 'en-US');
      const opName = settings.sim1OperatorName || (lang === 'ru' ? 'МТС' : 'Carrier');
      const testMsg = `🔔 <b>PushToWeb · Test Message</b>\n\nTelegram forwarding connection is working properly!\n\n🔑 2FA Code Sample: <code>${Math.floor(1000 + Math.random() * 9000)}</code>\n\n<pre>📶 ${opName}  ·  ⏰ ${timeStr}</pre>`;

      const res = await sendTelegramMessage(
        settings.telegramBotToken,
        settings.telegramChatId,
        testMsg,
        false,
        settings.telegramApiEndpoint
      );
      if (res.success) {
        showToast(t.testSent, 'success');
      } else {
        const errHint = res.error?.includes('chat not found')
          ? `${res.error} (Сначала нажмите /start в вашем боте в Telegram!)`
          : res.error;
        showToast(`${t.testError}${errHint}`, 'error');
      }
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <AuthGate lang={lang}>
      <div className="min-h-screen flex flex-col lg:flex-row dark:bg-slate-950 bg-slate-50 dark:text-slate-100 text-slate-900 font-sans selection:bg-sky-500/20 selection:text-sky-400 transition-colors duration-200">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-sky-600 focus:text-white focus:text-sm focus:font-semibold"
        >
          {lang === 'ru' ? 'Перейти к содержимому' : 'Skip to content'}
        </a>

        {/* Toast Notification Container */}
        {toast && (
          <div
            className="fixed bottom-6 right-4 sm:right-6 z-[70] max-w-[calc(100vw-2rem)]"
            role={toast.type === 'error' ? 'alert' : 'status'}
            aria-live={toast.type === 'error' ? 'assertive' : 'polite'}
            aria-atomic="true"
          >
            <div
              className={`flex items-start gap-3 px-4 py-3 rounded-xl shadow-2xl border text-sm font-medium ${
                toast.type === 'success'
                  ? 'dark:bg-slate-900 bg-white border-emerald-500/50 text-emerald-700 dark:text-emerald-300 shadow-emerald-500/10'
                  : 'dark:bg-slate-900 bg-white border-rose-500/50 text-rose-700 dark:text-rose-300 shadow-rose-500/10'
              }`}
            >
              {toast.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span className="break-words max-w-sm">{toast.message}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label={lang === 'ru' ? 'Закрыть уведомление' : 'Dismiss notification'}
                className="tap-target -m-2 ml-0 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Desktop navigation */}
        <DesktopSidebar
          activeTab={activeTab}
          onSelectTab={handleTabChange}
          settings={settings}
          rules={rules}
          logsCount={logs.length}
          onQuickTest={handleQuickTest}
          isTesting={isTesting}
          lang={lang}
          onOpenUpdateModal={() => setIsUpdateModalOpen(true)}
          hasUpdate={Boolean(updateInfo?.hasUpdate)}
          updateVersion={updateInfo?.latestVersion}
        />

        {/* Mobile slide-out menu */}
        <SidebarDrawer
          isOpen={isMenuOpen}
          onClose={() => setIsMenuOpen(false)}
          activeTab={activeTab}
          onSelectTab={handleTabChange}
          settings={settings}
          rules={rules}
          logsCount={logs.length}
          onQuickTest={handleQuickTest}
          isTesting={isTesting}
          onShowToast={showToast}
          lang={lang}
          onOpenUpdateModal={() => setIsUpdateModalOpen(true)}
          hasUpdate={Boolean(updateInfo?.hasUpdate)}
          updateVersion={updateInfo?.latestVersion}
        />

        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Header with Hamburger menu button & Status indicator */}
          <Header
            activeTab={activeTab}
            onTabChange={handleTabChange}
            onOpenMenu={() => setIsMenuOpen(true)}
            isConfigured={isConfigured}
            settings={settings}
            lang={lang}
            onOpenUpdateModal={() => setIsUpdateModalOpen(true)}
            hasUpdate={Boolean(updateInfo?.hasUpdate)}
            updateVersion={updateInfo?.latestVersion}
          />

          {/* Main Content Body */}
          <main id="main-content" tabIndex={-1} className="flex-1 pb-6 focus:outline-none">
            {activeTab === 'dashboard' && (
              <DashboardTab
                settings={settings}
                rules={rules}
                logs={logs}
                onNavigate={handleTabChange}
                onUpdateSettings={handleUpdateSettings}
                onShowToast={showToast}
                onQuickTest={handleQuickTest}
                isTesting={isTesting}
                lang={lang}
              />
            )}

            {activeTab === 'filters' && (
              <AppFiltersTab
                rules={rules}
                settings={settings}
                onUpdateRules={handleUpdateRules}
                onUpdateSettings={handleUpdateSettings}
                onShowToast={showToast}
                lang={lang}
              />
            )}

            {activeTab === 'telegram' && (
              <TelegramSettingsTab
                settings={settings}
                onUpdateSettings={handleUpdateSettings}
                onShowToast={showToast}
                lang={lang}
              />
            )}

            {activeTab === 'smtp' && (
              <SmtpSettingsTab
                settings={settings}
                onUpdateSettings={handleUpdateSettings}
                onShowToast={showToast}
                lang={lang}
              />
            )}

            {activeTab === 'templates' && (
              <TemplateEditorTab
                settings={settings}
                onUpdateSettings={handleUpdateSettings}
                onShowToast={showToast}
                lang={lang}
              />
            )}

            {activeTab === 'logs' && (
              <LogsTab
                logs={logs}
                settings={settings}
                onClearLogs={handleClearLogs}
                onRefreshLogs={handleRefreshLogs}
                onShowToast={showToast}
                lang={lang}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsTab
                settings={settings}
                rules={rules}
                onUpdateSettings={handleUpdateSettings}
                onUpdateRules={handleUpdateRules}
                onShowToast={showToast}
                lang={lang}
                langMode={langMode}
                onSetLangMode={setLangMode}
                theme={effectiveTheme}
                themeMode={themeMode}
                onSetThemeMode={setThemeMode}
              />
            )}
          </main>
        </div>

        {/* App Update Checker Modal */}
        <UpdateModal
          isOpen={isUpdateModalOpen}
          onClose={() => setIsUpdateModalOpen(false)}
          lang={lang}
          onShowToast={showToast}
        />
      </div>
    </AuthGate>
  );
}
