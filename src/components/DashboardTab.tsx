import React from 'react';
import { 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  MessageSquareText, 
  Bell, 
  ArrowRight, 
  Activity, 
  Clock,
  Power,
  Send,
  Radio,
  Sparkles,
  Smartphone,
  Zap,
  X,
  ShieldCheck,
  Inbox,
  Wifi,
  Mail,
  Minus
} from 'lucide-react';
import { AppFilterRule, ForwardedMessageLog, ForwardingSettings } from '../types';
import { ActiveTab } from './Header';
import { translations, Language, tr } from '../utils/i18n';
import { SwitchTrack } from './ui/Switch';

interface DashboardTabProps {
  settings: ForwardingSettings;
  rules: AppFilterRule[];
  logs: ForwardedMessageLog[];
  onNavigate: (tab: ActiveTab) => void;
  onUpdateSettings: (newSettings: ForwardingSettings) => void;
  onShowToast: (msg: string, type?: 'success' | 'error') => void;
  onQuickTest: () => void;
  isTesting: boolean;
  lang?: Language;
}

interface OnboardingStep {
  title: string;
  done: boolean;
  skipped?: boolean;
  action: () => void;
  label: string;
  disabled?: boolean;
  skipAction?: () => void;
}

export const DashboardTab: React.FC<DashboardTabProps> = ({
  settings,
  rules,
  logs,
  onNavigate,
  onUpdateSettings,
  onShowToast,
  onQuickTest,
  isTesting,
  lang = 'ru',
}) => {
  const t = translations[lang];
  const isServiceRunning = settings.serviceRunning !== false;
  const isBotConfigured = Boolean(settings.telegramBotToken && settings.telegramChatId);
  const telegramChannelEnabled = settings.telegramDeliveryEnabled !== false;
  const smtpChannelEnabled = settings.smtpEnabled === true;
  const smtpChannelConfigured = Boolean(settings.smtpHost && settings.smtpTo);
  const noDeliveryChannel = !telegramChannelEnabled && !smtpChannelEnabled;
  const isNativeAndroid = typeof window !== 'undefined' && Boolean(window.AndroidBridge?.isNativeApp?.());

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

  const [isBatteryDismissed, setIsBatteryDismissed] = React.useState<boolean>(() => {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem('pushtoweb_battery_dismissed') === 'true';
    }
    return false;
  });

  const [isOnboardingDismissed, setIsOnboardingDismissed] = React.useState<boolean>(() => {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem('pushtoweb_onboarding_dismissed') === 'true';
    }
    return false;
  });

  const [queueSize, setQueueSize] = React.useState<number>(0);

  React.useEffect(() => {
    if (typeof window === 'undefined' || !window.AndroidBridge?.getQueueSize) return;
    const update = () => setQueueSize(window.AndroidBridge?.getQueueSize?.() || 0);
    update();
    const interval = setInterval(update, 5000);
    return () => clearInterval(interval);
  }, []);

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

  const handleDismissBatteryPrompt = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('pushtoweb_battery_dismissed', 'true');
    }
    setIsBatteryDismissed(true);
  };

  const handleDismissOnboarding = () => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('pushtoweb_onboarding_dismissed', 'true');
    }
    setIsOnboardingDismissed(true);
  };

  // Master Service switch handler
  const handleToggleService = () => {
    const nextVal = !isServiceRunning;
    const smsVal = nextVal && !settings.forwardSmsEnabled && !settings.forwardPushEnabled ? true : settings.forwardSmsEnabled;
    const pushVal = nextVal && !settings.forwardSmsEnabled && !settings.forwardPushEnabled ? true : settings.forwardPushEnabled;

    onUpdateSettings({ 
      ...settings, 
      serviceRunning: nextVal,
      forwardSmsEnabled: smsVal,
      forwardPushEnabled: pushVal
    });

    if (window.AndroidBridge?.updateServiceStatus) {
      window.AndroidBridge.updateServiceStatus(
        nextVal,
        smsVal,
        pushVal,
        settings.showNotificationWhenStopped ?? false
      );
    } else if (window.AndroidBridge?.toggleService) {
      window.AndroidBridge.toggleService(nextVal);
    }
  };

  // Sub-switches handlers
  const handleToggleSms = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextVal = !settings.forwardSmsEnabled;
    onUpdateSettings({ ...settings, forwardSmsEnabled: nextVal });
    if (window.AndroidBridge?.updateServiceStatus) {
      window.AndroidBridge.updateServiceStatus(
        isServiceRunning,
        nextVal,
        settings.forwardPushEnabled,
        settings.showNotificationWhenStopped ?? false
      );
    } else if (window.AndroidBridge?.toggleSms) {
      window.AndroidBridge.toggleSms(nextVal);
    }
  };

  const handleTogglePush = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextVal = !settings.forwardPushEnabled;
    onUpdateSettings({ ...settings, forwardPushEnabled: nextVal });
    if (window.AndroidBridge?.updateServiceStatus) {
      window.AndroidBridge.updateServiceStatus(
        isServiceRunning,
        settings.forwardSmsEnabled,
        nextVal,
        settings.showNotificationWhenStopped ?? false
      );
    } else if (window.AndroidBridge?.togglePush) {
      window.AndroidBridge.togglePush(nextVal);
    }
  };

  const handleToggleShowNotifWhenStopped = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextVal = !settings.showNotificationWhenStopped;
    onUpdateSettings({ ...settings, showNotificationWhenStopped: nextVal });
    if (window.AndroidBridge?.updateServiceStatus) {
      window.AndroidBridge.updateServiceStatus(
        isServiceRunning,
        settings.forwardSmsEnabled,
        settings.forwardPushEnabled,
        nextVal
      );
    }
  };

  // Dynamic Status Bar Notification Text
  const statusBarText = !isServiceRunning
    ? tr(lang, 'Сервис на паузе (SMS: выкл · Push: выкл)', 'Service paused (SMS: off · Push: off)')
    : settings.forwardSmsEnabled && settings.forwardPushEnabled
    ? tr(lang, 'Активен: SMS вкл · Push вкл', 'Active: SMS on · Push on')
    : settings.forwardSmsEnabled && !settings.forwardPushEnabled
    ? tr(lang, 'Активен: SMS вкл · Push выкл', 'Active: SMS on · Push off')
    : !settings.forwardSmsEnabled && settings.forwardPushEnabled
    ? tr(lang, 'Активен: Push вкл · SMS выкл', 'Active: Push on · SMS off')
    : tr(lang, 'Сервис включён, но SMS и Push выключены', 'Service is on, but SMS and Push are off');

  // Stats calculation
  const totalCount = logs.length;
  const forwardedCount = logs.filter((l) => l.status === 'forwarded').length;
  const blockedCount = logs.filter((l) => l.status === 'blocked').length;
  const errorCount = logs.filter((l) => l.status === 'error').length;
  const queuedCount = logs.filter((l) => l.status === 'queued').length;
  const telegramSentCount = logs.filter(
    (l) =>
      l.telegramStatus === 'sent' ||
      (!l.telegramStatus && !l.smtpStatus && l.status === 'forwarded')
  ).length;
  const smtpSentCount = logs.filter((l) => l.smtpStatus === 'sent').length;
  const attemptedCount = forwardedCount + errorCount;
  const successRate = attemptedCount > 0 ? Math.round((forwardedCount / attemptedCount) * 100) : null;
  const enabledAppsCount = rules.filter((r) => r.enabled).length;
  const lastError = logs.find((l) => l.status === 'error');
  const lastForwarded = logs.find((l) => l.status === 'forwarded');
  const showOnboarding = !isOnboardingDismissed && (!isBotConfigured || rules.length === 0);
  const readyForWork =
    isBotConfigured &&
    rules.length > 0 &&
    enabledAppsCount > 0 &&
    hasNotifPermission &&
    isBatteryIgnored &&
    (!smtpChannelEnabled || smtpChannelConfigured);

  // Recent logs (up to 6 for compactness)
  const recentLogs = logs.slice(0, 6);

  const onboardingSteps: OnboardingStep[] = [
    {
      title: tr(lang, '1. Подключить Telegram', '1. Connect Telegram'),
      done: isBotConfigured,
      skipped: !telegramChannelEnabled,
      action: () => onNavigate('telegram'),
      label: tr(lang, 'Открыть', 'Open'),
      skipAction: () => {
        onUpdateSettings({ ...settings, telegramDeliveryEnabled: false });
        onShowToast(tr(lang, 'Шаг Telegram пропущен. Включить можно позже.', 'Telegram step skipped. You can enable it later.'), 'success');
      },
    },
    {
      title: tr(lang, '2. Разрешения Android', '2. Android permissions'),
      done: hasNotifPermission && isBatteryIgnored,
      action: () => window.AndroidBridge?.requestNotificationAccess?.(),
      label: tr(lang, 'Разрешить', 'Allow'),
      disabled: !isNativeAndroid,
    },
    {
      title: tr(lang, '3. Выбрать приложения', '3. Choose apps'),
      done: rules.length > 0 && enabledAppsCount > 0,
      action: () => onNavigate('filters'),
      label: tr(lang, 'Выбрать', 'Choose'),
    },
    {
      title: tr(lang, '4. Отправить тест', '4. Send a test'),
      done: false,
      action: onQuickTest,
      label: tr(lang, 'Проверить', 'Test'),
      disabled: !isBotConfigured,
    },
    {
      title: tr(lang, '5. Настроить SMTP (опционально)', '5. Set up SMTP (optional)'),
      done: smtpChannelConfigured,
      skipped: !smtpChannelEnabled,
      action: () => onNavigate('smtp'),
      label: tr(lang, 'Настроить', 'Set up'),
      skipAction: () => {
        onUpdateSettings({ ...settings, smtpEnabled: false });
        onShowToast(tr(lang, 'Шаг SMTP пропущен. Включить можно позже.', 'SMTP step skipped. You can enable it later.'), 'success');
      },
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-5 space-y-3.5">
      {/* Notification access warning */}
      {isNativeAndroid && !hasNotifPermission && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-800 dark:text-amber-300 text-xs space-y-2.5 shadow-md">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-amber-700 dark:text-amber-400 text-sm">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{tr(lang, 'Доступ к уведомлениям не предоставлен', 'Notification access is not granted')}</span>
            </div>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800 shrink-0">
              {tr(lang, 'Внимание', 'Attention')}
            </span>
          </div>

          <p className="text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
            {tr(
              lang,
              'Для перехвата push-уведомлений банков и мессенджеров разрешите «Доступ к уведомлениям» для PushToWeb в настройках Android.',
              'To intercept bank and messenger push notifications, allow “Notification access” for PushToWeb in Android settings.'
            )}
          </p>

          <button
            type="button"
            onClick={() => {
              window.AndroidBridge?.requestNotificationAccess?.();
            }}
            className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <Bell className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{tr(lang, 'Разрешить доступ в настройках Android', 'Grant access in Android settings')}</span>
          </button>
        </div>
      )}

      {/* ⚡ BATTERY CONSUMPTION & BACKGROUND OPERATION PROMPT (One-time dismissible banner) */}
      {isNativeAndroid && !isBatteryIgnored && !isBatteryDismissed && (
        <div className="p-4 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-200 text-xs space-y-2.5 shadow-md animate-in fade-in">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-sky-400 text-sm">
              <Zap className="w-4 h-4 shrink-0 text-sky-400" />
              <span>{t.batteryUnrestrictedTitle}</span>
            </div>
            <button
              type="button"
              onClick={handleDismissBatteryPrompt}
              aria-label={t.batteryBtnDismiss}
              className="tap-target text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white p-1 rounded-lg hover:bg-slate-800/60 transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <p className="text-[11px] leading-relaxed text-slate-300">
            {t.batteryUnrestrictedDesc}
          </p>

          <div className="flex items-center gap-2 pt-1 flex-wrap">
            <button
              type="button"
              onClick={() => {
                window.AndroidBridge?.requestBatteryOptimizationExemption?.();
              }}
              className="px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{t.batteryBtnGrant}</span>
            </button>

            <button
              type="button"
              onClick={handleDismissBatteryPrompt}
              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition-colors cursor-pointer"
            >
              <span>{t.batteryBtnDismiss}</span>
            </button>
          </div>
        </div>
      )}

      {/* Onboarding for a fresh install */}
      {showOnboarding && (
        <section className="p-4 rounded-xl border border-sky-500/30 bg-sky-500/5 dark:bg-sky-950/20 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-sky-500" aria-hidden="true" />
                {tr(lang, 'Быстрый старт', 'Quick start')}
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                {tr(
                  lang,
                  'Четыре шага, чтобы начать получать SMS и push в Telegram.',
                  'Four steps to start receiving SMS and push in Telegram.'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={handleDismissOnboarding}
              aria-label={tr(lang, 'Скрыть подсказку', 'Dismiss quick start')}
              className="tap-target p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <ol className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3 text-xs">
            {onboardingSteps.map((step) => (
              <li key={step.title} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-2">
                <span className="flex items-center gap-2 min-w-0">
                  {step.done ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
                  ) : step.skipped ? (
                    <Minus className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <span className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate text-slate-700 dark:text-slate-300">
                    {step.title}
                    {step.skipped && !step.done && (
                      <span className="ml-1 text-[10px] text-slate-400 dark:text-slate-500">
                        · {tr(lang, 'пропущено', 'skipped')}
                      </span>
                    )}
                  </span>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  {step.skipAction && !step.done && !step.skipped && (
                    <button
                      type="button"
                      onClick={step.skipAction}
                      className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:underline"
                    >
                      {tr(lang, 'Пропустить', 'Skip')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={step.action}
                    disabled={step.disabled}
                    className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline disabled:opacity-40 shrink-0"
                  >
                    {step.label}
                  </button>
                </span>
              </li>
            ))}
          </ol>

          <button
            type="button"
            onClick={handleDismissOnboarding}
            className="mt-2 text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 underline"
          >
            {tr(lang, 'Пропустить настройку и перейти к приложению', 'Skip setup and go to the app')}
          </button>
        </section>
      )}

      {/* Master service switch */}
      <button
        type="button"
        role="switch"
        aria-checked={isServiceRunning}
        onClick={handleToggleService}
        className={`w-full p-3 sm:p-3.5 rounded-xl border transition-colors duration-200 text-left flex items-center justify-between gap-3 shadow-sm hover:shadow-md ${
          isServiceRunning
            ? 'dark:bg-gradient-to-r dark:from-emerald-950/40 dark:via-slate-900 dark:to-sky-950/30 bg-gradient-to-r from-emerald-50 via-white to-sky-50/60 dark:border-emerald-500/40 border-emerald-300/80 shadow-emerald-500/5'
            : 'dark:bg-slate-900/90 bg-white dark:border-slate-800 border-slate-200 opacity-90'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
              isServiceRunning
                ? 'dark:bg-emerald-500/20 bg-emerald-100 dark:text-emerald-400 text-emerald-600 dark:border-emerald-500/40 border-emerald-300'
                : 'dark:bg-slate-800 bg-slate-100 dark:text-slate-500 text-slate-400 dark:border-slate-700 border-slate-200'
            }`}
          >
            <Power className="w-4 h-4" aria-hidden="true" />
          </span>

          <span className="min-w-0">
            <span className="block font-bold dark:text-white text-slate-900 text-xs sm:text-sm">
              {t.forwardingService}
            </span>
            <span className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] dark:text-slate-400 text-slate-500">
              <span className="flex items-center gap-1">
                <span className={`w-1.5 h-1.5 rounded-full ${isBotConfigured ? 'bg-emerald-500' : 'bg-amber-500'}`} aria-hidden="true" />
                <span>{isBotConfigured ? t.botReady : t.botNotConfigured}</span>
              </span>
              <span className="hidden sm:inline text-slate-400 dark:text-slate-500">·</span>
              <span className="hidden sm:inline">{statusBarText}</span>
            </span>
          </span>
        </span>

        <SwitchTrack checked={isServiceRunning} color="emerald" />
      </button>

      {/* SMS and Push switches */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={settings.forwardSmsEnabled}
          onClick={handleToggleSms}
          className={`p-3 sm:p-3.5 rounded-xl border transition-colors duration-200 text-left flex items-center justify-between gap-3 ${
            settings.forwardSmsEnabled && isServiceRunning
              ? 'dark:bg-sky-950/25 bg-sky-50/60 dark:border-sky-500/40 border-sky-300 shadow-sm'
              : 'dark:bg-slate-900/60 bg-white dark:border-slate-800 border-slate-200 opacity-75'
          }`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                settings.forwardSmsEnabled && isServiceRunning
                  ? 'dark:bg-sky-500/20 bg-sky-100 dark:text-sky-400 text-sky-600 dark:border-sky-500/30 border-sky-300'
                  : 'dark:bg-slate-800 bg-slate-100 dark:text-slate-500 text-slate-400 dark:border-slate-700 border-slate-200'
              }`}
            >
              <MessageSquareText className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block font-semibold dark:text-white text-slate-900 text-xs sm:text-sm">
                {t.smsForwarding}
              </span>
              <span className="block text-[11px] dark:text-slate-400 text-slate-500 truncate">
                {settings.forwardSmsEnabled ? t.smsSubtextOn : t.smsSubtextOff}
              </span>
            </span>
          </span>

          <SwitchTrack checked={settings.forwardSmsEnabled} size="sm" color="sky" />
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={settings.forwardPushEnabled}
          onClick={handleTogglePush}
          className={`p-3 sm:p-3.5 rounded-xl border transition-colors duration-200 text-left flex items-center justify-between gap-3 ${
            settings.forwardPushEnabled && isServiceRunning
              ? 'dark:bg-emerald-950/25 bg-emerald-50/60 dark:border-emerald-500/40 border-emerald-300 shadow-sm'
              : 'dark:bg-slate-900/60 bg-white dark:border-slate-800 border-slate-200 opacity-75'
          }`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                settings.forwardPushEnabled && isServiceRunning
                  ? 'dark:bg-emerald-500/20 bg-emerald-100 dark:text-emerald-400 text-emerald-600 dark:border-emerald-500/30 border-emerald-300'
                  : 'dark:bg-slate-800 bg-slate-100 dark:text-slate-500 text-slate-400 dark:border-slate-700 border-slate-200'
              }`}
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block font-semibold dark:text-white text-slate-900 text-xs sm:text-sm">
                {t.pushForwarding}
              </span>
              <span className="block text-[11px] dark:text-slate-400 text-slate-500 truncate">
                {settings.forwardPushEnabled ? `${t.pushSubtextOn} (${enabledAppsCount} ${t.appsCountSuffix})` : t.pushSubtextOff}
              </span>
            </span>
          </span>

          <SwitchTrack checked={settings.forwardPushEnabled} size="sm" color="emerald" />
        </button>
      </div>

      {/* Delivery channels */}
      <section className="p-3.5 sm:p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-3">
        <div className="flex items-center gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
          <Send className="w-3.5 h-3.5 text-sky-500" aria-hidden="true" />
          <h2 className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm">
            {tr(lang, 'Куда отправлять', 'Delivery channels')}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            role="switch"
            aria-checked={telegramChannelEnabled}
            onClick={() => onUpdateSettings({ ...settings, telegramDeliveryEnabled: !telegramChannelEnabled })}
            className={`p-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors ${
              telegramChannelEnabled
                ? 'border-sky-300 bg-sky-50/70 dark:border-sky-500/40 dark:bg-sky-950/20'
                : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/40 opacity-80'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <Send className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-slate-900 dark:text-white">Telegram</span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {telegramChannelEnabled
                    ? (isBotConfigured ? tr(lang, 'Сообщения в Telegram', 'Messages to Telegram') : tr(lang, 'Не настроен', 'Not configured'))
                    : tr(lang, 'Выключено', 'Disabled')}
                </span>
              </span>
            </span>
            <SwitchTrack checked={telegramChannelEnabled} size="sm" color="sky" />
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={smtpChannelEnabled}
            onClick={() => onUpdateSettings({ ...settings, smtpEnabled: !smtpChannelEnabled })}
            className={`p-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors ${
              smtpChannelEnabled
                ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-500/40 dark:bg-emerald-950/20'
                : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/40 opacity-80'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Mail className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-slate-900 dark:text-white">SMTP / Email</span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {smtpChannelEnabled
                    ? (smtpChannelConfigured ? tr(lang, 'Копия на email', 'Email copy') : tr(lang, 'Не настроен', 'Not configured'))
                    : tr(lang, 'Выключено', 'Disabled')}
                </span>
              </span>
            </span>
            <SwitchTrack checked={smtpChannelEnabled} size="sm" color="emerald" />
          </button>
        </div>

        {noDeliveryChannel && (
          <div className="p-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-[11px] flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
            {tr(lang, 'Оба канала выключены — сообщения не будут отправляться.', 'Both channels are off — messages will not be delivered.')}
          </div>
        )}
        {telegramChannelEnabled && !isBotConfigured && (
          <button
            type="button"
            onClick={() => onNavigate('telegram')}
            className="w-full text-left text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1.5 hover:underline"
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="flex-1">
              {tr(lang, 'Telegram не настроен: укажите токен и Chat ID.', 'Telegram is not configured: set the token and Chat ID.')}
            </span>
            <span className="font-semibold shrink-0">{tr(lang, 'Настроить', 'Set up')}</span>
          </button>
        )}
        {smtpChannelEnabled && !smtpChannelConfigured && (
          <button
            type="button"
            onClick={() => onNavigate('smtp')}
            className="w-full text-left text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1.5 hover:underline"
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="flex-1">
              {tr(lang, 'SMTP не настроен: укажите сервер и получателя.', 'SMTP is not configured: set the host and recipient.')}
            </span>
            <span className="font-semibold shrink-0">{tr(lang, 'Настроить', 'Set up')}</span>
          </button>
        )}
      </section>

      {settings.forwardPushEnabled && enabledAppsCount === 0 && (
        <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            {tr(
              lang,
              'Push включён, но ни одно приложение не выбрано. Откройте «Фильтр приложений» и включите нужные приложения.',
              'Push is enabled, but no apps are selected. Open “App Filters” and enable the apps you need.'
            )}
          </span>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl dark:bg-slate-900 bg-white dark:border-slate-800 border-slate-200 border shadow-sm">
          <span className="text-[11px] font-semibold dark:text-slate-400 text-slate-500 uppercase tracking-wider block">
            {t.processedTotal}
          </span>
          <div className="text-2xl font-bold font-mono dark:text-white text-slate-900 tabular-nums tracking-tight mt-0.5">
            {totalCount}
          </div>
          <div className="text-[11px] dark:text-slate-400 text-slate-500 mt-0.5">
            {tr(lang, 'Входящих SMS и push', 'Incoming SMS & push')}
          </div>
        </div>

        <div className="p-3.5 rounded-xl dark:bg-slate-900 bg-white dark:border-emerald-500/30 border-emerald-300 border shadow-sm">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-semibold dark:text-emerald-400 text-emerald-700 uppercase tracking-wider">
              {tr(lang, 'Доставлено', 'Delivered')}
            </span>
            <span className="text-[10px] font-mono font-bold dark:text-emerald-400 text-emerald-700 dark:bg-emerald-950/80 bg-emerald-100 px-1.5 py-0.5 rounded border dark:border-emerald-600/40 border-emerald-300 tabular-nums">
              {successRate === null ? '—' : `${successRate}%`}
            </span>
          </div>
          <div className="text-2xl font-bold font-mono dark:text-emerald-400 text-emerald-600 tabular-nums tracking-tight mt-0.5">
            {forwardedCount}
          </div>
          <div className="text-[11px] dark:text-slate-400 text-slate-500 mt-0.5">
            {tr(lang, 'Telegram', 'Telegram')}: {telegramSentCount} · Email: {smtpSentCount}
          </div>
        </div>

        <div className="p-3.5 rounded-xl dark:bg-slate-900 bg-white dark:border-slate-800 border-slate-200 border shadow-sm">
          <div className="flex items-center gap-1.5">
            <XCircle className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
            <span className="text-[11px] font-semibold dark:text-slate-400 text-slate-500 uppercase tracking-wider">
              {tr(lang, 'Отфильтровано', 'Filtered')}
            </span>
          </div>
          <div className="text-2xl font-bold font-mono dark:text-amber-400 text-amber-600 tabular-nums tracking-tight mt-0.5">
            {blockedCount}
          </div>
          <div className="text-[11px] dark:text-slate-400 text-slate-500 mt-0.5">
            {tr(lang, 'Правилами и антиспамом', 'By rules and anti-spam')}
          </div>
        </div>

        <div className="p-3.5 rounded-xl dark:bg-slate-900 bg-white dark:border-slate-800 border-slate-200 border shadow-sm">
          <div className="flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-500" aria-hidden="true" />
            <span className="text-[11px] font-semibold dark:text-slate-400 text-slate-500 uppercase tracking-wider">
              {tr(lang, 'Ошибки', 'Errors')}
            </span>
          </div>
          <div className="text-2xl font-bold font-mono dark:text-rose-400 text-rose-600 tabular-nums tracking-tight mt-0.5">
            {errorCount}
          </div>
          <div className="text-[11px] dark:text-slate-400 text-slate-500 mt-0.5">
            {queuedCount > 0
              ? tr(lang, `В очереди: ${queuedCount}`, `Queued: ${queuedCount}`)
              : tr(lang, 'Доставка без ошибок', 'No delivery errors')}
          </div>
        </div>
      </div>

      {/* Health summary */}
      <div className="p-3.5 sm:p-4 rounded-xl dark:bg-slate-900 bg-white dark:border-slate-800 border-slate-200 border shadow-sm">
        <div className="flex items-center gap-2 pb-2 border-b dark:border-slate-800 border-slate-200">
          <Activity className="w-3.5 h-3.5 text-sky-500" aria-hidden="true" />
          <h3 className="font-bold dark:text-white text-slate-900 text-xs sm:text-sm">
            {tr(lang, 'Состояние сервиса', 'Service health')}
          </h3>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 text-xs">
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{tr(lang, 'Очередь', 'Queue')}</div>
            <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
              {queueSize} {tr(lang, 'сообщений', 'messages')}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{tr(lang, 'Последняя доставка', 'Last delivery')}</div>
            <div className="font-medium text-slate-900 dark:text-white mt-0.5">
              {lastForwarded
                ? new Date(lastForwarded.timestamp).toLocaleTimeString(lang === 'ru' ? 'ru-RU' : 'en-US', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : tr(lang, 'Пока нет', 'None yet')}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{tr(lang, 'Последняя ошибка', 'Last error')}</div>
            <div className="font-medium text-rose-600 dark:text-rose-400 mt-0.5 truncate" title={lastError?.errorDetails}>
              {lastError?.errorDetails || tr(lang, 'Нет', 'None')}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{tr(lang, 'Разрешения', 'Permissions')}</div>
            <div className="flex items-center gap-2 mt-0.5">
              <span className={`inline-flex items-center gap-1 ${hasNotifPermission ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                {hasNotifPermission ? tr(lang, 'OK', 'OK') : tr(lang, 'Нет', 'Missing')}
              </span>
              <span className={`inline-flex items-center gap-1 ${isBatteryIgnored ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                {isBatteryIgnored ? tr(lang, 'OK', 'OK') : tr(lang, 'Нет', 'Missing')}
              </span>
            </div>
          </div>
        </div>
        <div className={`mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 text-[11px] flex items-center gap-1.5 ${
          readyForWork ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
        }`}>
          {readyForWork ? (
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          {readyForWork
            ? tr(lang, 'Готово к работе: каналы и разрешения настроены.', 'Ready: channels and permissions are configured.')
            : tr(lang, 'Не всё настроено. Проверьте шаги в «Быстром старте».', 'Not fully configured. Check the steps in Quick start.')}
        </div>
      </div>

      {/* Recent Activity Feed - Compact */}
      <div className="p-3.5 sm:p-4 rounded-xl dark:bg-slate-900 bg-white dark:border-slate-800 border-slate-200 border space-y-2.5 shadow-sm">
        <div className="flex items-center justify-between pb-2 border-b dark:border-slate-800 border-slate-200">
          <div className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-sky-500" />
            <h3 className="font-bold dark:text-white text-slate-900 text-xs sm:text-sm">
              {t.recentActivity}
            </h3>
          </div>
          <button
            onClick={() => onNavigate('logs')}
            className="text-xs text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1 transition-colors cursor-pointer"
          >
            <span>{t.viewAllLogs} ({totalCount})</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="space-y-1.5">
          {recentLogs.map((log) => {
            const timeStr = new Date(log.timestamp).toLocaleTimeString(lang === 'ru' ? 'ru-RU' : 'en-US', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            });
            const dateStr = new Date(log.timestamp).toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-US', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
            });

            return (
              <div
                key={log.id}
                role="button"
                tabIndex={0}
                onClick={() => onNavigate('logs')}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onNavigate('logs');
                  }
                }}
                className="p-2.5 rounded-lg dark:bg-slate-950/60 bg-slate-50 dark:border-slate-800/80 border-slate-200 hover:border-sky-400 dark:hover:border-slate-700 transition-colors duration-150 flex items-center justify-between gap-3 text-xs group"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="shrink-0">
                    {log.status === 'forwarded' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                    ) : log.status === 'blocked' ? (
                      <XCircle className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                    ) : log.status === 'queued' ? (
                      <Clock className="w-3.5 h-3.5 text-sky-500" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-500" aria-hidden="true" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 dark:text-slate-300 text-slate-700">
                      <span className="font-semibold dark:text-white text-slate-900 truncate group-hover:text-sky-600 dark:group-hover:text-sky-300 transition-colors">
                        {log.appName || (log.type === 'sms' ? 'SMS' : 'Push')}
                      </span>
                      {log.sender && (
                        <>
                          <span className="text-slate-400 dark:text-slate-600">·</span>
                          <span className="dark:text-slate-400 text-slate-500 truncate italic">
                            {log.sender}
                          </span>
                        </>
                      )}
                      {log.otpCode && (
                        <>
                          <span className="text-slate-400 dark:text-slate-600">·</span>
                          <span className="dark:text-emerald-400 text-emerald-600 font-mono font-semibold">
                            OTP: {log.otpCode}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="dark:text-slate-400 text-slate-500 truncate text-[11px]">
                      {log.title ? `${log.title}: ${log.text}` : log.text}
                    </p>
                  </div>
                </div>

                <span className="dark:text-slate-500 text-slate-400 font-mono text-[11px] tabular-nums shrink-0 text-right">
                  <span className="block">{dateStr}</span>
                  <span className="block">{timeStr}</span>
                </span>
              </div>
            );
          })}

          {recentLogs.length === 0 && (
            <div className="py-6 text-center text-slate-500 dark:text-slate-400 text-xs space-y-2">
              <p>{t.noLogsYet}</p>
              <button
                type="button"
                onClick={onQuickTest}
                disabled={!isBotConfigured || isTesting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-semibold text-xs"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                {t.sendTestFirst}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
