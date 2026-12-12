import React from 'react';
import { Menu, CheckCircle2, AlertTriangle, Sparkles } from 'lucide-react';
import { ForwardingSettings } from '../types';
import { Language, translations } from '../utils/i18n';

export type ActiveTab = 'dashboard' | 'filters' | 'telegram' | 'smtp' | 'templates' | 'logs' | 'settings';

interface HeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onOpenMenu: () => void;
  isConfigured: boolean;
  settings: ForwardingSettings;
  lang: Language;
  onOpenUpdateModal?: () => void;
  hasUpdate?: boolean;
  updateVersion?: string;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onTabChange,
  onOpenMenu,
  isConfigured,
  settings,
  lang,
  onOpenUpdateModal,
  hasUpdate,
  updateVersion,
}) => {
  const t = translations[lang];

  const TAB_TITLES: Record<ActiveTab, string> = {
    dashboard: t.tabDashboard,
    filters: t.tabFilters,
    telegram: t.tabTelegram,
    smtp: t.tabSmtp,
    templates: t.tabTemplates,
    logs: t.tabLogs,
    settings: t.tabSettings,
  };

  return (
    <header className="border-b dark:border-slate-800 border-slate-200 dark:bg-slate-950/90 bg-white/90 backdrop-blur-md sticky top-0 z-40 transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
        {/* Left: Menu toggle + Brand title */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <button
            onClick={onOpenMenu}
            aria-label={t.menu}
            className="tap-target p-2 rounded-xl dark:bg-slate-900 bg-slate-100 hover:dark:bg-slate-800 hover:bg-slate-200 border dark:border-slate-800 border-slate-200 dark:text-slate-200 text-slate-700 hover:dark:text-white hover:text-slate-900 transition-colors flex items-center gap-2 shadow-sm active:scale-95 lg:hidden"
          >
            <Menu className="w-5 h-5 text-sky-500" aria-hidden="true" />
            <span className="hidden sm:inline text-xs font-semibold">{t.menu}</span>
          </button>

          <button
            onClick={() => onTabChange('dashboard')}
            aria-label="PushToWeb — Dashboard"
            className="text-left font-bold text-base sm:text-lg tracking-tight dark:text-white text-slate-900 hover:text-sky-500 dark:hover:text-sky-400 transition-colors whitespace-nowrap flex items-center"
          >
            <span className="text-sky-500">Push</span><span>ToWeb</span>
          </button>

          <div className="hidden sm:flex items-center gap-2 text-xs dark:text-slate-400 text-slate-500 pl-2.5 border-l dark:border-slate-800 border-slate-200">
            <span className="dark:text-slate-300 text-slate-700 font-medium truncate max-w-[200px]">
              {TAB_TITLES[activeTab] || t.tabDashboard}
            </span>
          </div>
        </div>

        {/* Right: Clean status indicator + Update notice ONLY if there is a new update */}
        <div className="flex items-center gap-2.5 sm:gap-3 text-xs">
          {hasUpdate && onOpenUpdateModal && (
            <button
              onClick={onOpenUpdateModal}
              className="flex items-center gap-1.5 px-2 py-1.5 sm:px-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-400 font-semibold text-[11px] sm:text-xs transition-colors shadow-sm shadow-emerald-500/10"
              title={lang === 'ru' ? `Доступно обновление v${updateVersion || ''}` : `Update v${updateVersion || ''} available`}
              aria-label={lang === 'ru' ? `Доступно обновление v${updateVersion || ''}` : `Update v${updateVersion || ''} available`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{lang === 'ru' ? `Обновление v${updateVersion}` : `Update v${updateVersion}`}</span>
            </button>
          )}

          {isConfigured ? (
            <span className="flex items-center gap-1.5 dark:text-emerald-400 text-emerald-600 font-medium text-[11px] sm:text-xs">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{t.connected}</span>
              <span className="sm:hidden">Telegram</span>
            </span>
          ) : (
            <button
              onClick={() => onTabChange('telegram')}
              className="flex items-center gap-1.5 dark:text-amber-400 text-amber-600 hover:underline font-medium text-[11px] sm:text-xs"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{t.notConfigured}</span>
              <span className="sm:hidden">{lang === 'ru' ? 'Настроить' : 'Set up'}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
