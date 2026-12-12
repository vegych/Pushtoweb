import React from 'react';
import {
  BarChart3,
  ClipboardList,
  FileText,
  Globe,
  Mail,
  Settings as SettingsIcon,
  Sliders,
} from 'lucide-react';
import { ActiveTab } from './Header';
import { Language, translations } from '../utils/i18n';

export interface NavItem {
  id: ActiveTab;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
  badge?: string;
  badgeColor?: string;
}

interface BuildNavItemsArgs {
  lang: Language;
  enabledAppsCount: number;
  totalRules: number;
  logsCount: number;
  isBotConfigured: boolean;
  smtpEnabled: boolean;
}

export function buildNavItems({
  lang,
  enabledAppsCount,
  totalRules,
  logsCount,
  isBotConfigured,
  smtpEnabled,
}: BuildNavItemsArgs): NavItem[] {
  const t = translations[lang];
  return [
    {
      id: 'dashboard',
      label: t.tabDashboard,
      description: lang === 'ru' ? 'Общая сводка и состояние сервиса' : 'Overview and service health',
      icon: BarChart3,
    },
    {
      id: 'filters',
      label: t.tabFilters,
      description: lang === 'ru' ? 'Приложения, правила и антиспам' : 'Apps, rules and anti-spam',
      icon: Sliders,
      badge: `${enabledAppsCount} / ${totalRules}`,
      badgeColor: 'text-sky-700 bg-sky-100 border-sky-300 dark:text-sky-300 dark:bg-sky-950/80 dark:border-sky-800/60',
    },
    {
      id: 'telegram',
      label: t.tabTelegram,
      description: lang === 'ru' ? 'Токен, чат и webhook' : 'Bot token, chat and webhook',
      icon: Globe,
      badge: isBotConfigured
        ? (lang === 'ru' ? 'Подключен' : 'Connected')
        : (lang === 'ru' ? 'Не настроен' : 'Not set'),
      badgeColor: isBotConfigured
        ? 'text-emerald-700 bg-emerald-100 border-emerald-300 dark:text-emerald-400 dark:bg-emerald-950/80 dark:border-emerald-800/60'
        : 'text-amber-700 bg-amber-100 border-amber-300 dark:text-amber-400 dark:bg-amber-950/80 dark:border-amber-800/60',
    },
    {
      id: 'smtp',
      label: t.tabSmtp,
      description: lang === 'ru' ? 'Почта, SMTP и тест письма' : 'Email, SMTP and test message',
      icon: Mail,
      badge: smtpEnabled
        ? (lang === 'ru' ? 'Вкл' : 'On')
        : (lang === 'ru' ? 'Выкл' : 'Off'),
      badgeColor: smtpEnabled
        ? 'text-emerald-700 bg-emerald-100 border-emerald-300 dark:text-emerald-400 dark:bg-emerald-950/80 dark:border-emerald-800/60'
        : 'text-slate-700 bg-slate-200 border-slate-300 dark:text-slate-300 dark:bg-slate-800 dark:border-slate-700',
    },
    {
      id: 'templates',
      label: t.tabTemplates,
      description: lang === 'ru' ? 'Формат SMS, push и операторов' : 'SMS, push and carrier styles',
      icon: FileText,
    },
    {
      id: 'logs',
      label: t.tabLogs,
      description: lang === 'ru' ? 'История всех SMS и push' : 'History of all forwarded events',
      icon: ClipboardList,
      badge: `${logsCount}`,
      badgeColor: 'text-slate-700 bg-slate-200 border-slate-300 dark:text-slate-300 dark:bg-slate-800 dark:border-slate-700',
    },
    {
      id: 'settings',
      label: t.tabSettings,
      description: lang === 'ru' ? 'Фоновая работа, язык и бэкап' : 'Background work, language and backup',
      icon: SettingsIcon,
    },
  ];
}
