import React, { useMemo, useState } from 'react';
import { CheckCircle2, FlaskConical, Play, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import { AppFilterRule, ForwardingSettings } from '../types';
import { evaluateMessage } from '../utils/filterEngine';
import { FilterResult } from '../types';
import { Language, tr } from '../utils/i18n';
import { sanitizeTelegramHtml } from '../utils/sanitizeHtml';

interface MessageSandboxProps {
  settings: ForwardingSettings;
  rules: AppFilterRule[];
  lang: Language;
}

const SAMPLE_SMS = 'СберБанк: Покупка 1 250 RUB в SUPERMARKET. Карта 4276 1234 5678 9012. Баланс 14 200 RUB. Код подтверждения: 7491';
const SAMPLE_PUSH = 'Перевод 3 500 RUB от Иван И. Баланс: 48 230 RUB. Код подтверждения 7193';

export const MessageSandbox: React.FC<MessageSandboxProps> = ({ settings, rules, lang }) => {
  const [type, setType] = useState<'sms' | 'notification'>('sms');
  const [sender, setSender] = useState('900');
  const [title, setTitle] = useState('');
  const [text, setText] = useState(SAMPLE_SMS);
  const [appPackage, setAppPackage] = useState('');
  const [result, setResult] = useState<FilterResult | null>(null);

  const appOptions = useMemo(
    () => rules.filter((rule) => rule.enabled).slice(0, 100),
    [rules]
  );

  const run = () => {
    const selected = rules.find((rule) => rule.packageName === appPackage);
    const payload = {
      type,
      sender,
      title,
      text,
      packageName: selected?.packageName || (type === 'sms' ? 'com.android.sms' : appPackage),
      appName: selected?.name || (type === 'sms' ? 'SMS' : 'Push'),
      simSlot: 1,
      operator: settings.sim1OperatorName || 'MTS',
      isOngoing: false,
    };
    setResult(evaluateMessage(payload, rules, settings));
  };

  return (
    <section className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-violet-500/10 border border-violet-500/20 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
          <FlaskConical className="w-4 h-4" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {tr(lang, 'Песочница сообщения', 'Message sandbox')}
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
            {tr(
              lang,
              'Проверьте, пройдёт ли сообщение фильтры и как оно будет выглядеть в Telegram — до того, как доверять реальный трафик.',
              'Check whether a message passes the filters and how it will look in Telegram before trusting real traffic.'
            )}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <label className="text-xs">
          <span className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">{tr(lang, 'Тип', 'Type')}</span>
          <select
            value={type}
            onChange={(event) => setType(event.target.value as 'sms' | 'notification')}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value="sms">SMS</option>
            <option value="notification">Push</option>
          </select>
        </label>
        <label className="text-xs">
          <span className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">{tr(lang, 'Отправитель', 'Sender')}</span>
          <input
            value={sender}
            onChange={(event) => setSender(event.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
        </label>
        <label className="text-xs">
          <span className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">{tr(lang, 'Приложение', 'App')}</span>
          <select
            value={appPackage}
            onChange={(event) => setAppPackage(event.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value="">{tr(lang, 'Без правила', 'No matching rule')}</option>
            {appOptions.map((rule) => (
              <option key={rule.id} value={rule.packageName}>
                {rule.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {type === 'notification' && (
        <label className="block text-xs">
          <span className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">{tr(lang, 'Заголовок пуша', 'Push title')}</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
        </label>
      )}

      <label className="block text-xs">
        <span className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">{tr(lang, 'Текст сообщения', 'Message text')}</span>
        <textarea
          rows={3}
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono text-xs leading-relaxed"
        />
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={run}
          className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5"
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          {tr(lang, 'Проверить сообщение', 'Test message')}
        </button>
        <button
          type="button"
          onClick={() => {
            setType('sms');
            setSender('900');
            setTitle('');
            setText(SAMPLE_SMS);
            setAppPackage('');
          }}
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          {tr(lang, 'Пример SMS', 'SMS example')}
        </button>
        <button
          type="button"
          onClick={() => {
            setType('notification');
            setSender('Tinkoff');
            setTitle('Операция по карте');
            setText(SAMPLE_PUSH);
            setAppPackage(appOptions.find((rule) => rule.category === 'banking')?.packageName || '');
          }}
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          {tr(lang, 'Пример Push', 'Push example')}
        </button>
      </div>

      {result && (
        <div className="space-y-3" aria-live="polite">
          <div
            className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
              result.allowed
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
            }`}
          >
            {result.allowed ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div>
              <div className="font-semibold">
                {result.allowed
                  ? tr(lang, 'Сообщение будет переслано', 'The message will be forwarded')
                  : tr(lang, 'Сообщение будет заблокировано', 'The message will be blocked')}
              </div>
              <div className="mt-0.5 leading-relaxed">{result.reason}</div>
              {result.otpCode && (
                <div className="mt-1 flex items-center gap-1 font-mono font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  OTP: {result.otpCode}
                </div>
              )}
            </div>
          </div>

          {result.allowed && result.formattedText && (
            <div className="rounded-xl bg-[#1e2c3a] border border-slate-700/50 p-3 text-slate-100 text-xs">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1.5">
                {tr(lang, 'Предпросмотр Telegram', 'Telegram preview')}
              </div>
              <div
                className="whitespace-pre-wrap break-words leading-relaxed [&_b]:font-bold [&_code]:bg-sky-950/80 [&_code]:text-sky-300 [&_code]:px-1 [&_code]:rounded [&_pre]:bg-slate-900/60 [&_pre]:p-1 [&_pre]:rounded"
                dangerouslySetInnerHTML={{ __html: sanitizeTelegramHtml(result.formattedText) }}
              />
            </div>
          )}

          {!result.allowed && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
              {tr(lang, 'Измените правило или текст и проверьте снова.', 'Change the rule or text and test again.')}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
