import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Mail, Send, ShieldCheck } from 'lucide-react';
import { ForwardingSettings } from '../types';
import { Language, tr } from '../utils/i18n';
import { SwitchButton } from './ui/Switch';

interface SmtpSettingsTabProps {
  settings: ForwardingSettings;
  onUpdateSettings: (newSettings: ForwardingSettings) => void;
  onShowToast: (msg: string, type?: 'success' | 'error') => void;
  lang: Language;
}

export const SmtpSettingsTab: React.FC<SmtpSettingsTabProps> = ({
  settings,
  onUpdateSettings,
  onShowToast,
  lang,
}) => {
  const isNativeAndroid = typeof window !== 'undefined' && Boolean(window.AndroidBridge?.isNativeApp?.());
  const configured = Boolean(settings.smtpHost && settings.smtpTo);
  const [testStatus, setTestStatus] = useState<{ success: boolean; message: string } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    (window as any).__onSmtpTestResult = (success: boolean, message: string) => {
      setTestStatus({ success, message });
      onShowToast(message, success ? 'success' : 'error');
    };
    return () => {
      delete (window as any).__onSmtpTestResult;
    };
  }, [onShowToast]);

  const handleTestSmtp = async () => {
    setTestStatus({ success: true, message: tr(lang, 'Проверка SMTP…', 'Checking SMTP…') });
    if (isNativeAndroid && window.AndroidBridge?.sendTestSmtp) {
      window.AndroidBridge.sendTestSmtp();
      return;
    }
    try {
      const response = await fetch('/api/smtp/test', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || `HTTP ${response.status}`);
      }
      const message = tr(lang, 'Тестовое письмо отправлено', 'Test email sent');
      setTestStatus({ success: true, message });
      onShowToast(message, 'success');
    } catch (error) {
      const message = `${tr(lang, 'Ошибка SMTP', 'SMTP error')}: ${error instanceof Error ? error.message : error}`;
      setTestStatus({ success: false, message });
      onShowToast(message, 'error');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 py-4 sm:py-5 space-y-4">
      <section className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <Mail className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {tr(lang, 'SMTP / Email', 'SMTP / Email')}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              {tr(
                lang,
                'Копия каждого разрешённого сообщения может уходить на email. Канал можно включить отдельно или вместе с Telegram.',
                'A copy of each allowed message can be sent by email. Enable it alone or together with Telegram.'
              )}
            </p>
          </div>
        </div>

        <SwitchButton
          checked={settings.smtpEnabled}
          onChange={(checked) => onUpdateSettings({ ...settings, smtpEnabled: checked })}
          label={tr(lang, 'Включить SMTP-канал', 'Enable SMTP channel')}
          description={tr(
            lang,
            'Этот же переключатель доступен на главной в блоке «Куда отправлять».',
            'The same switch is available on the dashboard in the “Delivery channels” block.'
          )}
          color="emerald"
        />

        {!settings.smtpEnabled && (
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
            {tr(lang, 'Канал выключен. Включите его здесь или на главной.', 'The channel is off. Enable it here or on the dashboard.')}
          </div>
        )}

        {settings.smtpEnabled && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs">
                <span className="block font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  {tr(lang, 'SMTP-сервер', 'SMTP host')}
                </span>
                <input
                  type="text"
                  value={settings.smtpHost}
                  onChange={(event) => onUpdateSettings({ ...settings, smtpHost: event.target.value })}
                  placeholder="smtp.yandex.ru"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono text-xs"
                />
              </label>
              <label className="text-xs">
                <span className="block font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  {tr(lang, 'Порт', 'Port')}
                </span>
                <input
                  type="number"
                  min={1}
                  max={65535}
                  value={settings.smtpPort}
                  onChange={(event) =>
                    onUpdateSettings({
                      ...settings,
                      smtpPort: Math.max(1, Math.min(65535, Number(event.target.value) || 465)),
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono text-xs"
                />
              </label>
              <label className="text-xs">
                <span className="block font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  {tr(lang, 'Шифрование', 'Encryption')}
                </span>
                <select
                  value={settings.smtpSecurity}
                  onChange={(event) =>
                    onUpdateSettings({
                      ...settings,
                      smtpSecurity: event.target.value as ForwardingSettings['smtpSecurity'],
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-xs"
                >
                  <option value="ssl">SSL / TLS</option>
                  <option value="starttls">STARTTLS</option>
                  <option value="none">{tr(lang, 'Без шифрования', 'No encryption')}</option>
                </select>
              </label>
              <label className="text-xs">
                <span className="block font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  {tr(lang, 'Логин', 'Username')}
                </span>
                <input
                  type="text"
                  value={settings.smtpUsername}
                  onChange={(event) => onUpdateSettings({ ...settings, smtpUsername: event.target.value })}
                  autoComplete="username"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-xs"
                />
              </label>
              <label className="text-xs">
                <span className="block font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  {tr(lang, 'Пароль приложения', 'App password')}
                </span>
                <input
                  type="password"
                  value={settings.smtpPassword}
                  onChange={(event) => onUpdateSettings({ ...settings, smtpPassword: event.target.value })}
                  autoComplete="current-password"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-xs"
                />
              </label>
              <label className="text-xs">
                <span className="block font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  {tr(lang, 'От кого', 'From')}
                </span>
                <input
                  type="email"
                  value={settings.smtpFrom}
                  onChange={(event) => onUpdateSettings({ ...settings, smtpFrom: event.target.value })}
                  placeholder="pushtoweb@example.com"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-xs"
                />
              </label>
              <label className="text-xs">
                <span className="block font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  {tr(lang, 'Кому', 'To')}
                </span>
                <input
                  type="email"
                  value={settings.smtpTo}
                  onChange={(event) => onUpdateSettings({ ...settings, smtpTo: event.target.value })}
                  placeholder="you@example.com"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-xs"
                />
              </label>
              <label className="text-xs sm:col-span-2">
                <span className="block font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  {tr(lang, 'Префикс темы письма', 'Email subject prefix')}
                </span>
                <input
                  type="text"
                  value={settings.smtpSubjectPrefix}
                  onChange={(event) => onUpdateSettings({ ...settings, smtpSubjectPrefix: event.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-xs"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTestSmtp}
                className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                {tr(lang, 'Отправить тестовое письмо', 'Send test email')}
              </button>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {tr(lang, 'Для Gmail/Yandex используйте пароль приложения.', 'Use an app password for Gmail/Yandex.')}
              </span>
            </div>

            {testStatus && (
              <p
                role={testStatus.success ? 'status' : 'alert'}
                className={`text-[11px] rounded-lg px-2.5 py-1.5 border flex items-center gap-1.5 ${
                  testStatus.success
                    ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30'
                    : 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/30'
                }`}
              >
                {testStatus.success ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                {testStatus.message}
              </p>
            )}

            {!configured && (
              <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-[11px] flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                {tr(lang, 'Укажите SMTP-сервер и получателя, иначе отправка не сработает.', 'Set the SMTP host and recipient, otherwise delivery will fail.')}
              </div>
            )}

            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-2">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-500" aria-hidden="true" />
              {tr(
                lang,
                'Пароль хранится только на устройстве. Для Gmail/Yandex создайте отдельный пароль приложения.',
                'The password is stored only on the device. Create a separate app password for Gmail/Yandex.'
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
};
