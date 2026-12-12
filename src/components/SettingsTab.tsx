import React, { useRef, useState } from 'react';
import { 
  Power, 
  Bell, 
  Sun,
  Moon,
  Laptop,
  Sparkles,
  Download, 
  Upload, 
  RotateCcw, 
  BellOff,
  CheckCircle2,
  FileJson,
  Zap,
  AlertTriangle,
  Image,
  ShieldCheck,
  LogOut
} from 'lucide-react';
import { ForwardingSettings, AppFilterRule } from '../types';
import { Language, LanguageMode, Theme, ThemeMode, translations, tr } from '../utils/i18n';
import { DEFAULT_SETTINGS, PREDEFINED_APPS } from '../data/predefinedApps';
import { SwitchButton } from './ui/Switch';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { useAuth } from './AuthGate';

interface SettingsTabProps {
  settings: ForwardingSettings;
  rules: AppFilterRule[];
  onUpdateSettings: (newSettings: ForwardingSettings) => void;
  onUpdateRules: (newRules: AppFilterRule[]) => void;
  onShowToast: (msg: string, type?: 'success' | 'error') => void;
  lang: Language;
  langMode: LanguageMode;
  onSetLangMode: (mode: LanguageMode) => void;
  theme: Theme;
  themeMode: ThemeMode;
  onSetThemeMode: (mode: ThemeMode) => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  rules,
  onUpdateSettings,
  onUpdateRules,
  onShowToast,
  lang,
  langMode,
  onSetLangMode,
  theme,
  themeMode,
  onSetThemeMode,
}) => {
  const t = translations[lang];
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isNativeAndroid = typeof window !== 'undefined' && Boolean(window.AndroidBridge?.isNativeApp?.());
  const { required: authRequired, logout } = useAuth();
  const [includeSecrets, setIncludeSecrets] = useState(false);
  const [isResetOpen, setIsResetOpen] = useState(false);
  const [importError, setImportError] = useState('');

  const [hasNotifPermission, setHasNotifPermission] = React.useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.AndroidBridge?.isNotificationAccessGranted) {
      return Boolean(window.AndroidBridge.isNotificationAccessGranted());
    }
    return true;
  });

  const [isBatteryIgnored, setIsBatteryIgnored] = React.useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.AndroidBridge?.isBatteryOptimizationIgnored) {
      return Boolean(window.AndroidBridge.isBatteryOptimizationIgnored());
    }
    return true;
  });

  React.useEffect(() => {
    if (isNativeAndroid) {
      const check = () => {
        if (window.AndroidBridge?.isNotificationAccessGranted) {
          setHasNotifPermission(Boolean(window.AndroidBridge.isNotificationAccessGranted()));
        }
        if (window.AndroidBridge?.isBatteryOptimizationIgnored) {
          setIsBatteryIgnored(Boolean(window.AndroidBridge.isBatteryOptimizationIgnored()));
        }
      };
      check();
      window.addEventListener('focus', check);
      const interval = setInterval(check, 3000);
      return () => {
        window.removeEventListener('focus', check);
        clearInterval(interval);
      };
    }
  }, [isNativeAndroid]);

  // Toggle handlers with Android Bridge sync
  const handleToggleShowNotifWhenStopped = () => {
    const nextVal = !settings.showNotificationWhenStopped;
    const updated = { ...settings, showNotificationWhenStopped: nextVal };
    onUpdateSettings(updated);

    if (window.AndroidBridge?.updateServiceStatus) {
      window.AndroidBridge.updateServiceStatus(
        settings.serviceRunning !== false,
        settings.forwardSmsEnabled,
        settings.forwardPushEnabled,
        nextVal
      );
    }
  };

  const handleToggleShowStatusBarNotification = () => {
    const nextVal = !settings.showStatusBarNotification;
    const updated = { ...settings, showStatusBarNotification: nextVal };
    onUpdateSettings(updated);

    if (window.AndroidBridge?.updateServiceStatus) {
      window.AndroidBridge.updateServiceStatus(
        settings.serviceRunning !== false,
        settings.forwardSmsEnabled,
        settings.forwardPushEnabled,
        settings.showNotificationWhenStopped ?? false
      );
    }
  };

  // Export Backup JSON
  const handleExportBackup = () => {
    const settingsToExport = includeSecrets
      ? settings
      : {
          ...settings,
          telegramBotToken: '',
          telegramChatId: '',
          gatewayApiKey: '',
          customWebhookUrl: '',
        };
    const backupData = {
      version: '2.0',
      exportedAt: new Date().toISOString(),
      includesSecrets: includeSecrets,
      settings: settingsToExport,
      rules,
    };

    const fileName = `pushtoweb_backup_${new Date().toISOString().slice(0, 10)}.json`;
    const jsonString = JSON.stringify(backupData, null, 2);

    // If running inside native Android App, call native Share/Save file dialog
    if (typeof window !== 'undefined' && window.AndroidBridge?.saveBackupJson) {
      window.AndroidBridge.saveBackupJson(jsonString, fileName);
      onShowToast(t.backupSuccess, 'success');
      return;
    }

    // Web browser download fallback
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    onShowToast(t.backupSuccess, 'success');
  };

  // Import Backup JSON
  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const parsed = JSON.parse(content);

        if (!parsed || typeof parsed !== 'object') {
          throw new Error(tr(lang, 'Файл не содержит объект настроек', 'The file does not contain a settings object'));
        }
        if (parsed.settings && typeof parsed.settings !== 'object') {
          throw new Error(tr(lang, 'Поле settings имеет неверный формат', 'The settings field has an invalid format'));
        }
        if (parsed.rules !== undefined && !Array.isArray(parsed.rules)) {
          throw new Error(tr(lang, 'Поле rules должно быть массивом', 'The rules field must be an array'));
        }

        const nextSettings = parsed.settings
          ? { ...DEFAULT_SETTINGS, ...parsed.settings }
          : null;
        if (nextSettings) {
          if (typeof nextSettings.telegramBotToken !== 'string' || typeof nextSettings.telegramChatId !== 'string') {
            throw new Error(tr(lang, 'Токен и Chat ID должны быть строками', 'Token and Chat ID must be strings'));
          }
          onUpdateSettings(nextSettings);
        }
        if (Array.isArray(parsed.rules)) {
          const validRules = parsed.rules.filter(
            (rule: unknown) => rule && typeof rule === 'object' && typeof (rule as AppFilterRule).packageName === 'string'
          );
          onUpdateRules(validRules);
        }

        onShowToast(t.importSuccess, 'success');
      } catch (err) {
        const message = err instanceof Error ? err.message : t.importError;
        setImportError(message);
        onShowToast(`${t.importError}: ${message}`, 'error');
      } finally {
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
    };
    reader.readAsText(file);
  };

  // Reset to Defaults
  const handleResetSettings = () => {
    onUpdateSettings(DEFAULT_SETTINGS);
    onUpdateRules(PREDEFINED_APPS);
    onShowToast(t.resetSuccess, 'success');
  };



  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 py-5 space-y-6">
      {/* 1. Android Background & Notification Settings */}
      <div className="p-4 sm:p-5 rounded-2xl dark:bg-slate-900 bg-white border dark:border-slate-800 border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center gap-2 border-b dark:border-slate-800 border-slate-200 pb-3">
          <Power className="w-4 h-4 text-sky-500" />
          <h2 className="text-sm font-bold dark:text-white text-slate-900">
            {t.backgroundSection}
          </h2>
        </div>

        <div className="space-y-3">
          {/* Item 1: Battery Consumption & Background Unrestricted */}
          <div className="p-3.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/40 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                isBatteryIgnored
                  ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-500'
                  : 'bg-amber-500/10 border border-amber-500/20 text-amber-500'
              }`}>
                <Zap className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold dark:text-white text-slate-900 flex flex-wrap items-center gap-2">
                  <span>{t.batteryUnrestrictedTitle}</span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-md font-medium border ${
                    isBatteryIgnored
                      ? 'dark:bg-emerald-950/80 bg-emerald-100/80 dark:text-emerald-300 text-emerald-700 dark:border-emerald-600/50 border-emerald-300'
                      : 'dark:bg-amber-950/80 bg-amber-100/80 dark:text-amber-300 text-amber-700 dark:border-amber-600/50 border-amber-300'
                  }`}>
                    {isBatteryIgnored ? t.batteryStatusGranted : t.batteryStatusRestricted}
                  </span>
                </div>
                <p className="text-[11px] dark:text-slate-400 text-slate-500 mt-0.5 leading-relaxed">
                  {t.batteryUnrestrictedDesc}
                </p>
              </div>
            </div>

            <div className="shrink-0 flex items-center gap-2 pl-11 sm:pl-0">
              <button
                type="button"
                onClick={() => {
                  window.AndroidBridge?.requestBatteryOptimizationExemption?.();
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95 ${
                  isBatteryIgnored
                    ? 'dark:bg-slate-800 bg-slate-200 hover:dark:bg-slate-700 hover:bg-slate-300 dark:text-slate-300 text-slate-700'
                    : 'bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>{isBatteryIgnored ? t.batteryBtnOpenSettings : t.batteryBtnGrant}</span>
              </button>
            </div>
          </div>

          {/* Item 2: Notification Listener Access */}
          <div className="p-3.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/40 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                hasNotifPermission
                  ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-500'
                  : 'bg-amber-500/10 border border-amber-500/20 text-amber-500'
              }`}>
                <Bell className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold dark:text-white text-slate-900 flex flex-wrap items-center gap-2">
                  <span>{t.notifAccessSection}</span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-md font-medium border ${
                    hasNotifPermission
                      ? 'dark:bg-emerald-950/80 bg-emerald-100/80 dark:text-emerald-300 text-emerald-700 dark:border-emerald-600/50 border-emerald-300'
                      : 'dark:bg-amber-950/80 bg-amber-100/80 dark:text-amber-300 text-amber-700 dark:border-amber-600/50 border-amber-300'
                  }`}>
                    {hasNotifPermission ? t.notifAccessGranted : t.notifAccessMissing}
                  </span>
                </div>
                <p className="text-[11px] dark:text-slate-400 text-slate-500 mt-0.5 leading-relaxed">
                  {hasNotifPermission ? t.notifAccessGranted : t.notifAccessMissing}
                </p>
              </div>
            </div>

            <div className="shrink-0 flex items-center gap-2 pl-11 sm:pl-0">
              <button
                type="button"
                onClick={() => {
                  window.AndroidBridge?.requestNotificationAccess?.();
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95 ${
                  hasNotifPermission
                    ? 'dark:bg-slate-800 bg-slate-200 hover:dark:bg-slate-700 hover:bg-slate-300 dark:text-slate-300 text-slate-700'
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold'
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                <span>{hasNotifPermission ? t.batteryBtnOpenSettings : t.notifAccessBtn}</span>
              </button>
            </div>
          </div>
          {/* Toggle 1: Work when disabled / Notification when stopped */}
          <div 
            onClick={handleToggleShowNotifWhenStopped}
            className="p-3.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/40 bg-slate-50/70 hover:dark:bg-slate-800/50 hover:bg-slate-100/80 transition-all cursor-pointer flex items-start justify-between gap-3 select-none"
          >
            <div className="flex items-start gap-3 min-w-0">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                settings.showNotificationWhenStopped 
                  ? 'bg-amber-500/10 border border-amber-500/20 text-amber-500' 
                  : 'dark:bg-slate-800 bg-slate-200 text-slate-400'
              }`}>
                {settings.showNotificationWhenStopped ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold dark:text-white text-slate-900">
                  {t.showNotifWhenStopped}
                </div>
                <p className="text-[11px] dark:text-slate-400 text-slate-500 mt-0.5 leading-relaxed">
                  {t.showNotifWhenStoppedSubtext}
                </p>
              </div>
            </div>

            <div className="shrink-0 pt-1">
              <div className={`w-11 h-6 flex items-center rounded-full p-0.5 transition-colors duration-200 ${
                settings.showNotificationWhenStopped ? 'bg-sky-500' : 'dark:bg-slate-700 bg-slate-300'
              }`}>
                <div className={`bg-white w-5 h-5 rounded-full shadow transform transition-transform duration-200 ${
                  settings.showNotificationWhenStopped ? 'translate-x-5' : 'translate-x-0'
                }`} />
              </div>
            </div>
          </div>

          {/* Toggle 2: Persistent status bar notification while running */}
          <div 
            onClick={handleToggleShowStatusBarNotification}
            className="p-3.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/40 bg-slate-50/70 hover:dark:bg-slate-800/50 hover:bg-slate-100/80 transition-all cursor-pointer flex items-start justify-between gap-3 select-none"
          >
            <div className="flex items-start gap-3 min-w-0">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                settings.showStatusBarNotification !== false 
                  ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-500' 
                  : 'dark:bg-slate-800 bg-slate-200 text-slate-400'
              }`}>
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold dark:text-white text-slate-900">
                  {t.showStatusBarNotif}
                </div>
                <p className="text-[11px] dark:text-slate-400 text-slate-500 mt-0.5 leading-relaxed">
                  {t.showStatusBarNotifSubtext}
                </p>
              </div>
            </div>

            <div className="shrink-0 pt-1">
              <div className={`w-11 h-6 flex items-center rounded-full p-0.5 transition-colors duration-200 ${
                settings.showStatusBarNotification !== false ? 'bg-emerald-500' : 'dark:bg-slate-700 bg-slate-300'
              }`}>
                <div className={`bg-white w-5 h-5 rounded-full shadow transform transition-transform duration-200 ${
                  settings.showStatusBarNotification !== false ? 'translate-x-5' : 'translate-x-0'
                }`} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Filtering & protection */}
      <div className="p-4 sm:p-5 rounded-2xl dark:bg-slate-900 bg-white border dark:border-slate-800 border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center gap-2 border-b dark:border-slate-800 border-slate-200 pb-3">
          <ShieldCheck className="w-4 h-4 text-emerald-500" aria-hidden="true" />
          <h2 className="text-sm font-bold dark:text-white text-slate-900">
            {tr(lang, 'Фильтрация и защита', 'Filtering and protection')}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="text-xs">
            <span className="block font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              {tr(lang, 'Режим списка приложений', 'App list mode')}
            </span>
            <select
              value={settings.globalFilterMode}
              onChange={(event) =>
                onUpdateSettings({
                  ...settings,
                  globalFilterMode: event.target.value as ForwardingSettings['globalFilterMode'],
                })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="whitelist">{tr(lang, 'Белый список: только выбранные', 'Whitelist: selected apps only')}</option>
              <option value="blacklist">{tr(lang, 'Чёрный список: все, кроме выбранных', 'Blacklist: all except selected')}</option>
            </select>
          </label>

          <label className="text-xs">
            <span className="block font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              {tr(lang, 'Фильтр SIM-карт', 'SIM filter')}
            </span>
            <select
              value={settings.simFilter}
              onChange={(event) =>
                onUpdateSettings({
                  ...settings,
                  simFilter: event.target.value as ForwardingSettings['simFilter'],
                })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="all">{tr(lang, 'Все SIM', 'All SIMs')}</option>
              <option value="sim1">SIM 1</option>
              <option value="sim2">SIM 2</option>
            </select>
          </label>

          <label className="text-xs">
            <span className="block font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              {tr(lang, 'Окно подавления дубликатов, сек', 'Duplicate suppression window, sec')}
            </span>
            <input
              type="number"
              min={0}
              max={600}
              value={settings.blockDuplicatesSec}
              onChange={(event) =>
                onUpdateSettings({
                  ...settings,
                  blockDuplicatesSec: Math.max(0, Math.min(600, Number(event.target.value) || 0)),
                })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
            />
          </label>

          <div className="flex flex-col justify-end gap-2">
            <SwitchButton
              checked={settings.otpOnlyGlobal}
              onChange={(checked) => onUpdateSettings({ ...settings, otpOnlyGlobal: checked })}
              label={tr(lang, 'Только 2FA / OTP', '2FA / OTP only')}
              description={tr(lang, 'Пересылать только сообщения с кодом подтверждения', 'Forward only messages containing a verification code')}
              color="emerald"
            />
            <SwitchButton
              checked={settings.ignoreOngoing}
              onChange={(checked) => onUpdateSettings({ ...settings, ignoreOngoing: checked })}
              label={tr(lang, 'Игнорировать постоянные уведомления', 'Ignore ongoing notifications')}
              description={tr(lang, 'Музыка, загрузки, foreground-сервисы', 'Music, downloads, foreground services')}
              color="sky"
            />
          </div>
        </div>
      </div>

      {/* 4. Appearance & Language */}
      <div className="p-4 sm:p-5 rounded-2xl dark:bg-slate-900 bg-white border dark:border-slate-800 border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center gap-2 border-b dark:border-slate-800 border-slate-200 pb-3">
          <Sun className="w-4 h-4 text-amber-500" />
          <h2 className="text-sm font-bold dark:text-white text-slate-900">
            {t.appearanceSection}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Theme Selector */}
          <div className="p-3.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/40 bg-slate-50/70 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold dark:text-white text-slate-900">
              <span>{t.themeSetting}</span>
              <span className="text-[11px] dark:text-slate-400 text-slate-500 font-normal">
                ({themeMode === 'auto' ? `${t.themeAuto} (${theme === 'dark' ? t.themeDark : t.themeLight})` : themeMode === 'dark' ? t.themeDark : t.themeLight})
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl dark:bg-slate-900 bg-slate-200/80 border dark:border-slate-800 border-slate-300 text-xs">
              <button
                type="button"
                onClick={() => onSetThemeMode('auto')}
                className={`py-2 px-2 rounded-lg font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  themeMode === 'auto'
                    ? 'dark:bg-slate-800 bg-white dark:text-sky-400 text-sky-600 shadow-sm border dark:border-slate-700 border-slate-300 font-semibold'
                    : 'dark:text-slate-400 text-slate-600 hover:dark:text-white hover:text-slate-900'
                }`}
              >
                <Laptop className="w-3.5 h-3.5" />
                <span>{t.themeAuto}</span>
              </button>

              <button
                type="button"
                onClick={() => onSetThemeMode('light')}
                className={`py-2 px-2 rounded-lg font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  themeMode === 'light'
                    ? 'dark:bg-slate-800 bg-white dark:text-amber-500 text-amber-600 shadow-sm border dark:border-slate-700 border-slate-300 font-semibold'
                    : 'dark:text-slate-400 text-slate-600 hover:dark:text-white hover:text-slate-900'
                }`}
              >
                <Sun className="w-3.5 h-3.5 text-amber-500" />
                <span>{t.themeLight}</span>
              </button>

              <button
                type="button"
                onClick={() => onSetThemeMode('dark')}
                className={`py-2 px-2 rounded-lg font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  themeMode === 'dark'
                    ? 'dark:bg-slate-800 bg-white dark:text-sky-400 text-sky-600 shadow-sm border dark:border-slate-700 border-slate-300 font-semibold'
                    : 'dark:text-slate-400 text-slate-600 hover:dark:text-white hover:text-slate-900'
                }`}
              >
                <Moon className="w-3.5 h-3.5 text-sky-400" />
                <span>{t.themeDark}</span>
              </button>
            </div>
          </div>

          {/* Language Selector */}
          <div className="p-3.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/40 bg-slate-50/70 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold dark:text-white text-slate-900">
              <span>{t.langSetting}</span>
              <span className="text-[11px] dark:text-slate-400 text-slate-500 font-normal">
                ({langMode === 'auto' ? `${t.langAuto} (${lang.toUpperCase()})` : lang.toUpperCase()})
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl dark:bg-slate-900 bg-slate-200/80 border dark:border-slate-800 border-slate-300 text-xs">
              <button
                type="button"
                onClick={() => onSetLangMode('auto')}
                className={`py-2 px-2 rounded-lg font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  langMode === 'auto'
                    ? 'dark:bg-slate-800 bg-white dark:text-sky-400 text-sky-600 shadow-sm border dark:border-slate-700 border-slate-300 font-semibold'
                    : 'dark:text-slate-400 text-slate-600 hover:dark:text-white hover:text-slate-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                <span>{t.langAuto}</span>
              </button>

              <button
                type="button"
                onClick={() => onSetLangMode('ru')}
                className={`py-2 px-2 rounded-lg font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  langMode === 'ru'
                    ? 'dark:bg-slate-800 bg-white dark:text-sky-400 text-sky-600 shadow-sm border dark:border-slate-700 border-slate-300 font-semibold'
                    : 'dark:text-slate-400 text-slate-600 hover:dark:text-white hover:text-slate-900'
                }`}
              >
                <span>RU</span>
              </button>

              <button
                type="button"
                onClick={() => onSetLangMode('en')}
                className={`py-2 px-2 rounded-lg font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  langMode === 'en'
                    ? 'dark:bg-slate-800 bg-white dark:text-sky-400 text-sky-600 shadow-sm border dark:border-slate-700 border-slate-300 font-semibold'
                    : 'dark:text-slate-400 text-slate-600 hover:dark:text-white hover:text-slate-900'
                }`}
              >
                <span>EN</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Backup & Restore & Reset */}
      <div className="p-4 sm:p-5 rounded-2xl dark:bg-slate-900 bg-white border dark:border-slate-800 border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center gap-2 border-b dark:border-slate-800 border-slate-200 pb-3">
          <FileJson className="w-4 h-4 text-emerald-500" />
          <h2 className="text-sm font-bold dark:text-white text-slate-900">
            {t.backupSection}
          </h2>
        </div>

        <label className="flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-300">
          <input
            type="checkbox"
            checked={includeSecrets}
            onChange={(event) => setIncludeSecrets(event.target.checked)}
            className="mt-0.5 rounded border-slate-300 dark:border-slate-700"
          />
          <span>
            {tr(
              lang,
              'Включить в бэкап Bot Token, Chat ID и API-ключ. Не отправляйте такой файл третьим лицам.',
              'Include Bot Token, Chat ID and API key in the backup. Do not share such a file with anyone.'
            )}
          </span>
        </label>

        {importError && (
          <div role="alert" className="text-[11px] text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
            {importError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Export JSON */}
          <button
            type="button"
            onClick={handleExportBackup}
            className="p-3.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/40 bg-slate-50/70 hover:dark:bg-slate-800 hover:bg-slate-100 transition-all text-left flex flex-col justify-between gap-3 cursor-pointer group"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-500 shrink-0">
                <Download className="w-4 h-4 group-hover:scale-110 transition-transform" />
              </div>
              <span className="text-xs font-semibold dark:text-white text-slate-900">
                {t.exportBackup}
              </span>
            </div>
            <p className="text-[11px] dark:text-slate-400 text-slate-500 leading-relaxed">
              {t.exportBackupSubtext}
            </p>
          </button>

          {/* Import JSON */}
          <div className="relative">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleImportBackup}
              accept=".json"
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full h-full p-3.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/40 bg-slate-50/70 hover:dark:bg-slate-800 hover:bg-slate-100 transition-all text-left flex flex-col justify-between gap-3 cursor-pointer group"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-500 shrink-0">
                  <Upload className="w-4 h-4 group-hover:scale-110 transition-transform" />
                </div>
                <span className="text-xs font-semibold dark:text-white text-slate-900">
                  {t.importBackup}
                </span>
              </div>
              <p className="text-[11px] dark:text-slate-400 text-slate-500 leading-relaxed">
                {t.importBackupSubtext}
              </p>
            </button>
          </div>

          {/* Reset Settings */}
          <button
            type="button"
            onClick={handleResetSettings}
            className="p-3.5 rounded-xl border dark:border-red-900/40 border-red-200 dark:bg-red-950/10 bg-red-50/50 hover:dark:bg-red-950/30 hover:bg-red-100/60 transition-all text-left flex flex-col justify-between gap-3 cursor-pointer group"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-500 shrink-0">
                <RotateCcw className="w-4 h-4 group-hover:rotate-[-45deg] transition-transform" />
              </div>
              <span className="text-xs font-semibold dark:text-red-300 text-red-700">
                {t.resetSettings}
              </span>
            </div>
            <p className="text-[11px] dark:text-red-400/80 text-red-600/80 leading-relaxed">
              {t.resetSettingsSubtext}
            </p>
          </button>
        </div>
      </div>
    </div>
  );
};
