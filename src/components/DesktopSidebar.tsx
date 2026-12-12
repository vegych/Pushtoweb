import React from 'react';
import { LogOut, MessageSquareText, Send, Sparkles } from 'lucide-react';
import { ActiveTab } from './Header';
import { ForwardingSettings, AppFilterRule } from '../types';
import { Language, translations } from '../utils/i18n';
import { buildNavItems } from './navItems';
import { getInstalledVersion } from '../utils/version';
import { useAuth } from './AuthGate';

interface DesktopSidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  settings: ForwardingSettings;
  rules: AppFilterRule[];
  logsCount: number;
  onQuickTest: () => void;
  isTesting: boolean;
  lang: Language;
  onOpenUpdateModal?: () => void;
  hasUpdate?: boolean;
  updateVersion?: string;
}

export const DesktopSidebar: React.FC<DesktopSidebarProps> = ({
  activeTab,
  onSelectTab,
  settings,
  rules,
  logsCount,
  onQuickTest,
  isTesting,
  lang,
  onOpenUpdateModal,
  hasUpdate,
  updateVersion,
}) => {
  const t = translations[lang];
  const { required, logout } = useAuth();
  const enabledAppsCount = rules.filter((rule) => rule.enabled).length;
  const isBotConfigured = Boolean(settings.telegramBotToken && settings.telegramChatId);
  const navItems = buildNavItems({
    lang,
    enabledAppsCount,
    totalRules: rules.length,
    logsCount,
    isBotConfigured,
    smtpEnabled: settings.smtpEnabled,
  });

  return (
    <aside className="hidden lg:flex w-72 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 h-screen">
      <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-500">
          <MessageSquareText className="w-5 h-5" aria-hidden="true" />
        </div>
        <div>
          <div className="font-bold text-sm tracking-tight text-slate-900 dark:text-white">
            <span className="text-sky-500">Push</span>ToWeb
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'ru' ? 'Панель управления' : 'Control Panel'}
          </div>
        </div>
      </div>

      <nav aria-label={t.sections} className="flex-1 overflow-y-auto p-3 space-y-1">
        <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          {t.sections}
        </div>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectTab(item.id)}
              className={`w-full p-3 rounded-xl text-left transition-colors flex items-start gap-3 ${
                isActive
                  ? 'bg-sky-50 text-sky-700 border border-sky-300 dark:bg-sky-600/15 dark:text-sky-300 dark:border-sky-500/40'
                  : 'border border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <Icon
                className={`w-4 h-4 mt-0.5 shrink-0 ${isActive ? 'text-sky-500' : 'text-slate-400'}`}
                aria-hidden="true"
              />
              <span className="flex-1 min-w-0">
                <span className="flex items-center justify-between gap-1.5">
                  <span className="font-semibold text-xs truncate">{item.label}</span>
                  {item.badge && (
                    <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border shrink-0 ${item.badgeColor || ''}`}>
                      {item.badge}
                    </span>
                  )}
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {item.description}
                </span>
              </span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs bg-slate-50/70 dark:bg-slate-950/40">
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span>{t.forwardingStatus}</span>
          <div className="flex items-center gap-2">
            <span className={settings.forwardSmsEnabled ? 'text-sky-600 dark:text-sky-400 font-semibold' : 'text-slate-400'}>
              SMS {settings.forwardSmsEnabled ? '✓' : '✗'}
            </span>
            <span className={settings.forwardPushEnabled ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-slate-400'}>
              Push {settings.forwardPushEnabled ? '✓' : '✗'}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onQuickTest}
          disabled={isTesting}
          className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold text-xs transition-colors flex items-center justify-center gap-1.5"
        >
          <Send className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isTesting ? t.testing : t.quickTest}</span>
        </button>

        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span className="font-medium">
            {lang === 'ru' ? 'Версия' : 'Version'}:{' '}
            <span className="font-mono text-slate-700 dark:text-slate-300 font-semibold">v{getInstalledVersion()}</span>
          </span>
          {onOpenUpdateModal && (
            <button
              type="button"
              onClick={onOpenUpdateModal}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold transition-colors ${
                hasUpdate
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20'
                  : 'text-sky-600 dark:text-sky-400 hover:underline'
              }`}
            >
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              {hasUpdate
                ? (lang === 'ru' ? `Обновить до v${updateVersion}` : `Update to v${updateVersion}`)
                : (lang === 'ru' ? 'Проверить' : 'Check')}
            </button>
          )}
        </div>

        {required && (
          <button
            type="button"
            onClick={() => void logout()}
            className="w-full py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            {lang === 'ru' ? 'Выйти' : 'Sign out'}
          </button>
        )}
      </div>
    </aside>
  );
};
