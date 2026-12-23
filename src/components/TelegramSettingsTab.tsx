import React, { useState } from 'react';
import { 
  Send, 
  Search, 
  Copy, 
  Check, 
  RefreshCw, 
  ExternalLink, 
  Bell, 
  CheckCircle2,
  Globe,
  AlertTriangle,
  Sparkles,
  Bot
} from 'lucide-react';
import { ForwardingSettings } from '../types';
import { testBotToken, detectRecentChat, getChatNickname, sendTelegramMessage, setBotMetadata, setBotProfilePhoto } from '../services/telegram';
import { TelegramMessageBubble } from './TelegramMessageBubble';
import { Language, tr, LOCALE_CODES } from '../utils/i18n';
import { getBotProfileCopy, deriveBotName, normalizeTelegramNickname } from '../utils/botProfile';

interface TelegramSettingsTabProps {
  settings: ForwardingSettings;
  onUpdateSettings: (newSettings: ForwardingSettings) => void;
  onShowToast: (msg: string, type?: 'success' | 'error') => void;
  lang: Language;
}

export const TelegramSettingsTab: React.FC<TelegramSettingsTabProps> = ({
  settings,
  onUpdateSettings,
  onShowToast,
  lang,
}) => {
  const [apiEndpoint, setApiEndpoint] = useState(settings.telegramApiEndpoint || 'https://api.telegram.org');
  const [botToken, setBotToken] = useState(settings.telegramBotToken);
  const [chatId, setChatId] = useState(settings.telegramChatId);
  const [apiKey, setApiKey] = useState(settings.gatewayApiKey);
  const [proxyEnabled, setProxyEnabled] = useState(settings.telegramProxyEnabled ?? false);
  const [proxyType, setProxyType] = useState<'http' | 'socks'>(settings.telegramProxyType ?? 'http');
  const [proxyHost, setProxyHost] = useState(settings.telegramProxyHost ?? '');
  const [proxyPort, setProxyPort] = useState(String(settings.telegramProxyPort ?? 1080));
  const [proxyUsername, setProxyUsername] = useState(settings.telegramProxyUsername ?? '');
  const [proxyPassword, setProxyPassword] = useState(settings.telegramProxyPassword ?? '');
  const [isVerifyingToken, setIsVerifyingToken] = useState(false);
  const [verifiedBotName, setVerifiedBotName] = useState<string | null>(null);
  const [isDetectingChat, setIsDetectingChat] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [copiedApiUrl, setCopiedApiUrl] = useState(false);
  const [isSettingUpBot, setIsSettingUpBot] = useState(false);
  const [botSetupSuccess, setBotSetupSuccess] = useState<string | null>(null);
  const [botAppliedName, setBotAppliedName] = useState<string | null>(null);
  const [userNickname, setUserNickname] = useState<string | null>(null);
  const [tokenTestStatus, setTokenTestStatus] = useState<{ success: boolean; message: string } | null>(null);
  const [messageTestStatus, setMessageTestStatus] = useState<{ success: boolean; message: string } | null>(null);
  const avatarTimestamp = React.useMemo(() => Date.now(), []);
  const isNativeAndroid = typeof window !== 'undefined' && Boolean(window.AndroidBridge?.isNativeApp?.());
  const botCopy = getBotProfileCopy(lang);
  const botNamePreview = botAppliedName || deriveBotName(userNickname) || '<nickname>push';

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    (window as any).__onTelegramTokenResult = (success: boolean, message: string) => {
      setTokenTestStatus({ success, message });
      onShowToast(message, success ? 'success' : 'error');
    };
    (window as any).__onTelegramMessageResult = (success: boolean, message: string) => {
      setMessageTestStatus({ success, message });
      onShowToast(message, success ? 'success' : 'error');
    };
    return () => {
      delete (window as any).__onTelegramTokenResult;
      delete (window as any).__onTelegramMessageResult;
    };
  }, [onShowToast]);

  const webhookUrl = `${window.location.origin}/api/forward?key=${apiKey}`;
  const cleanEndpoint = (apiEndpoint || 'https://api.telegram.org').replace(/\/+$/, '');
  const isValidChatId = Boolean(chatId && /^(@[a-zA-Z0-9_]{5,32}|-?\d+)$/.test(chatId.trim()));
  const displayChatId = isValidChatId ? chatId.trim() : '<CHAT_ID>';
  const telegramChatApiUrl = `${cleanEndpoint}/bot${botToken ? botToken.substring(0, 10) + '...' : '<BOT_TOKEN>'}/sendMessage?chat_id=${displayChatId}`;

  const handleSaveApiSettings = () => {
    onUpdateSettings({
      ...settings,
      telegramApiEndpoint: apiEndpoint.trim(),
      telegramBotToken: botToken.trim(),
      telegramChatId: chatId.trim(),
      gatewayApiKey: apiKey.trim(),
      telegramProxyEnabled: proxyEnabled,
      telegramProxyType: proxyType,
      telegramProxyHost: proxyHost.trim(),
      telegramProxyPort: Math.max(1, Math.min(65535, Number(proxyPort) || 1080)),
      telegramProxyUsername: proxyUsername.trim(),
      telegramProxyPassword: proxyPassword,
    });
    onShowToast(tr(lang, 'Настройки API Telegram чата сохранены', 'Telegram API settings saved'), 'success');
  };

  const handleTestToken = async () => {
    if (!botToken.trim()) {
      onShowToast(tr(lang, 'Введите токен бота', 'Enter the bot token'), 'error');
      return;
    }
    if (isNativeAndroid && window.AndroidBridge?.testTelegramToken) {
      handleSaveApiSettings();
      setTokenTestStatus({ success: true, message: tr(lang, 'Проверка запущена…', 'Checking…') });
      window.AndroidBridge.testTelegramToken();
      return;
    }
    setIsVerifyingToken(true);
    setVerifiedBotName(null);
    setTokenTestStatus(null);
    try {
      const res = await testBotToken(botToken, apiEndpoint);
      if (res.success && res.bot) {
        setVerifiedBotName(`@${res.bot.username} (${res.bot.first_name})`);
        setTokenTestStatus({ success: true, message: `${tr(lang, 'Токен верный', 'Token is valid')}: @${res.bot.username}` });
        onShowToast(`${tr(lang, 'Токен верный! Бот', 'Token is valid! Bot')}: @${res.bot.username}`, 'success');
      } else {
        const message = res.error || tr(lang, 'Неверный токен или недоступен API эндпоинт', 'Invalid token or API endpoint unavailable');
        setTokenTestStatus({ success: false, message });
        onShowToast(message, 'error');
      }
    } finally {
      setIsVerifyingToken(false);
    }
  };

  const handleDetectChatId = async () => {
    if (!botToken.trim()) {
      onShowToast(tr(lang, 'Сначала укажите токен бота', 'First enter the bot token'), 'error');
      return;
    }
    setIsDetectingChat(true);
    try {
      const res = await detectRecentChat(botToken, apiEndpoint);
      if (res.success && res.user) {
        setChatId(res.user.chatId);
        if (res.user.username) setUserNickname(normalizeTelegramNickname(res.user.username) ?? null);
        onUpdateSettings({
          ...settings,
          telegramApiEndpoint: apiEndpoint.trim(),
          telegramBotToken: botToken.trim(),
          telegramChatId: res.user.chatId,
        });
        const name = res.user.firstName || res.user.username || res.user.chatId;
        onShowToast(`${tr(lang, 'Chat ID успешно определён', 'Chat ID detected')}: ${res.user.chatId} (${name})`, 'success');
      } else {
        onShowToast(res.error || tr(lang, 'Отправьте боту команду /start в Telegram и повторите попытку!', 'Send the bot the /start command in Telegram and try again!'), 'error');
      }
    } finally {
      setIsDetectingChat(false);
    }
  };

  const handleSendTestMessage = async () => {
    if (!botToken.trim() || !chatId.trim()) {
      onShowToast(tr(lang, 'Укажите токен бота и Chat ID', 'Enter the bot token and Chat ID'), 'error');
      return;
    }
    if (isNativeAndroid && window.AndroidBridge?.sendTestTelegram) {
      handleSaveApiSettings();
      setMessageTestStatus({ success: true, message: tr(lang, 'Отправка через Android…', 'Sending via Android…') });
      window.AndroidBridge.sendTestTelegram();
      return;
    }
    setIsSendingTest(true);
    setMessageTestStatus(null);
    try {
      const opName = settings.sim1OperatorName || tr(lang, 'МТС', 'Carrier');
      const timeStr = new Date().toLocaleTimeString(LOCALE_CODES[lang]);
      const testText = `🤖 <b>${tr(lang, 'Тестовое сообщение от SMS Forwarder', 'Test message from SMS Forwarder')}</b>\n\n${tr(lang, 'API чата в Telegram настроен успешно!', 'Telegram chat API is configured successfully!')}\n\n🔑 ${tr(lang, 'Проверочный код', 'Test code')}: <code>9842</code>\n\n<pre>📶 ${opName}  ·  ⏰ ${timeStr}</pre>`;
      const res = await sendTelegramMessage(botToken, chatId, testText, false, apiEndpoint);
      if (res.success) {
        setMessageTestStatus({ success: true, message: tr(lang, 'Тестовое сообщение доставлено в Telegram', 'Test message delivered to Telegram') });
        onShowToast(tr(lang, 'Тестовое сообщение успешно доставлено в Telegram!', 'Test message delivered to Telegram successfully!'), 'success');
      } else {
        const errHint = res.error?.includes('chat not found')
          ? tr(lang, 'Bad Request: chat not found (Обязательно откройте бота в Telegram и нажмите /start!)', 'Bad Request: chat not found (be sure to open the bot in Telegram and press /start!)')
          : res.error;
        setMessageTestStatus({ success: false, message: errHint || tr(lang, 'Ошибка отправки', 'Send error') });
        onShowToast(`${tr(lang, 'Ошибка отправки', 'Send error')}: ${errHint}`, 'error');
      }
    } finally {
      setIsSendingTest(false);
    }
  };

  const handleRegenerateApiKey = () => {
    const newKey = 'smsf_' + Math.random().toString(36).substring(2, 12);
    setApiKey(newKey);
    onUpdateSettings({ ...settings, gatewayApiKey: newKey });
    onShowToast(tr(lang, 'Новый API-ключ шлюза сгенерирован', 'New gateway API key generated'), 'success');
  };

  const handleSetupBotProfile = async () => {
    if (!botToken.trim()) {
      onShowToast(tr(lang, 'Сначала укажите токен бота', 'First enter the bot token'), 'error');
      return;
    }

    setIsSettingUpBot(true);
    setBotSetupSuccess(null);

    try {
      const copy = getBotProfileCopy(lang);

      // The bot name is derived from the user's Telegram nickname:
      // @vegych -> vegychpush. This runs only on explicit button press.
      let nickname = userNickname;
      if (!nickname) {
        try {
          const detected = await detectRecentChat(botToken, apiEndpoint);
          if (detected.success && detected.user?.username) {
            nickname = normalizeTelegramNickname(detected.user.username) ?? null;
            if (nickname) setUserNickname(nickname);
          }
        } catch {
          // The bot may use a webhook, so getUpdates can be unavailable.
        }
        if (!nickname && chatId.trim()) {
          try {
            const chatNickname = await getChatNickname(botToken, chatId, apiEndpoint);
            nickname = normalizeTelegramNickname(chatNickname) ?? null;
            if (nickname) setUserNickname(nickname);
          } catch {
            // Keep the current bot name if the chat cannot be resolved.
          }
        }
      }
      const botName = deriveBotName(nickname);
      setBotAppliedName(botName ?? null);

      const nicknameHint = tr(
        lang,
        'Ваш @никнейм не найден, поэтому имя бота оставлено прежним. Откройте бота в Telegram, нажмите START и повторите.',
        'Your @username was not found, so the bot name was left unchanged. Open the bot in Telegram, press START and retry.'
      );

      // 1. Try the server endpoint first (name + descriptions + avatar).
      try {
        const res = await fetch('/api/telegram/setup-bot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: botToken.trim(),
            apiEndpoint: apiEndpoint.trim(),
            lang,
            name: botName ?? '',
            shortDescription: copy.shortDescription,
            description: copy.description,
          }),
        });
        const data = await res.json();
        if (data && data.success) {
          const msg = tr(lang, 'Профиль бота обновлён в Telegram!', 'Bot profile updated in Telegram!');
          setBotSetupSuccess(`${msg}${botName ? '' : ` ${nicknameHint}`}`);
          onShowToast(msg, 'success');
          if (!botName) onShowToast(nicknameHint, 'error');
          return;
        }
      } catch {
        // Fallback to client-side direct calls if the server is offline or in the standalone APK.
      }

      // 2. Direct client-side calls.
      let metaOk = false;
      let nameOk = false;
      try {
        const metaRes = await setBotMetadata(botToken, {
          ...(botName ? { name: botName } : {}),
          description: copy.description,
          shortDescription: copy.shortDescription,
        }, apiEndpoint);
        metaOk = metaRes.success;
        nameOk = Boolean(metaRes.results.name);
      } catch {}

      let photoOk = false;
      try {
        const photoFetch = await fetch('./bot-avatar.jpg');
        if (photoFetch.ok) {
          const blob = await photoFetch.blob();
          const photoRes = await setBotProfilePhoto(botToken, blob, apiEndpoint);
          photoOk = photoRes.success;
        }
      } catch {}

      if (photoOk || metaOk) {
        const msg = tr(lang, 'Профиль бота обновлён в Telegram!', 'Bot profile updated in Telegram!');
        setBotSetupSuccess(`${msg}${botName && nameOk ? '' : ` ${nicknameHint}`}`);
        onShowToast(msg, 'success');
        if (!botName || !nameOk) onShowToast(nicknameHint, 'error');
      } else {
        onShowToast(
          tr(lang, 'Не удалось обновить профиль бота. Проверьте токен бота.', 'Could not update the bot profile. Check the bot token.'),
          'error'
        );
      }
    } finally {
      setIsSettingUpBot(false);
    }
  };

  const handleCopyWebhook = () => {
    navigator.clipboard.writeText(webhookUrl);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 2000);
    onShowToast(tr(lang, 'Webhook URL скопирован в буфер обмена', 'Webhook URL copied to clipboard'), 'success');
  };

  const handleCopyApiUrl = () => {
    const full = `${cleanEndpoint}/bot${botToken}/sendMessage?chat_id=${chatId}`;
    navigator.clipboard.writeText(full);
    setCopiedApiUrl(true);
    setTimeout(() => setCopiedApiUrl(false), 2000);
    onShowToast(tr(lang, 'URL вызова Chat API скопирован', 'Chat API URL copied'), 'success');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Main Settings Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Telegram Chat API & Gateway (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* SECTION: API ЧАТА В TELEGRAM (Requested explicitly by user) */}
          <div className="p-6 rounded-2xl bg-slate-900 border border-sky-500/30 space-y-5 shadow-lg shadow-sky-950/10">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <Globe className="w-5 h-5 text-sky-400" />
                <h3 className="font-bold text-white text-base">{tr(lang, 'API чата в Telegram', 'Telegram chat API')}</h3>
              </div>
              <a
                href="https://t.me/BotFather"
                target="_blank"
                rel="noreferrer"
                className="text-xs text-sky-400 hover:text-sky-300 flex items-center gap-1 transition-colors"
              >
                @BotFather
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              {tr(lang, 'Настройте параметры вызова Telegram Bot API для отправки сообщений в нужный чат, группу или канал:', 'Configure the Telegram Bot API to send messages to the desired chat, group or channel:')}
            </p>

            {/* Warning banner about /start */}
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs space-y-1">
              <div className="font-semibold flex items-center gap-1.5 text-amber-400">
                <span>⚠️ {tr(lang, 'Важное правило Telegram для ботов:', 'Important Telegram rule for bots:')}</span>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-300">
                {tr(lang, 'Чтобы бот мог отправлять вам сообщения, откройте вашего бота в Telegram и обязательно нажмите кнопку', 'For the bot to send you messages, open your bot in Telegram and be sure to press the button')} <code className="text-amber-400 font-mono bg-slate-950 px-1 py-0.5 rounded">/start</code>. {tr(lang, 'Если отправка в канал или группу — добавьте бота в подписчики/админы. Без этого Telegram заблокирует отправку с ошибкой', 'If forwarding to a channel or group, add the bot as a subscriber/admin. Otherwise Telegram will block sending with the error')} <i>Bad Request: chat not found</i>.
              </p>
            </div>

            {/* 1. Endpoint */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label className="font-semibold text-slate-300 uppercase tracking-wider text-[11px]">
                  {tr(lang, 'URL эндпоинта Telegram API', 'Telegram API endpoint URL')}
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setApiEndpoint('https://api.telegram.org')}
                    className="text-[11px] text-sky-400 hover:underline"
                  >
                    {tr(lang, 'По умолчанию (api.telegram.org)', 'Default (api.telegram.org)')}
                  </button>
                </div>
              </div>
              <input
                type="text"
                value={apiEndpoint}
                onChange={(e) => setApiEndpoint(e.target.value)}
                placeholder="https://api.telegram.org"
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-800 border border-slate-700 text-white font-mono text-xs focus:outline-none focus:border-sky-500"
              />
            </div>

            {/* Proxy */}
            <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span>
                  <span className="block text-xs font-semibold text-slate-200">
                    {tr(lang, 'Прокси для Telegram', 'Telegram proxy')}
                  </span>
                  <span className="block text-[11px] text-slate-400 mt-0.5">
                    {tr(
                      lang,
                      'HTTP или SOCKS5-прокси для запросов к Bot API. Применяется в Android-приложении.',
                      'HTTP or SOCKS5 proxy for Bot API requests. Used by the Android app.'
                    )}
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={proxyEnabled}
                  onChange={(event) => setProxyEnabled(event.target.checked)}
                  className="rounded border-slate-700 bg-slate-800 text-sky-500 focus:ring-sky-500 w-4 h-4"
                />
              </label>

              {proxyEnabled && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="text-xs">
                    <span className="block font-semibold text-slate-300 mb-1">{tr(lang, 'Тип', 'Type')}</span>
                    <select
                      value={proxyType}
                      onChange={(event) => setProxyType(event.target.value as 'http' | 'socks')}
                      className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-xs"
                    >
                      <option value="http">HTTP</option>
                      <option value="socks">SOCKS5</option>
                    </select>
                  </label>
                  <label className="text-xs">
                    <span className="block font-semibold text-slate-300 mb-1">{tr(lang, 'Порт', 'Port')}</span>
                    <input
                      type="number"
                      min={1}
                      max={65535}
                      value={proxyPort}
                      onChange={(event) => setProxyPort(event.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-xs font-mono"
                    />
                  </label>
                  <label className="text-xs sm:col-span-2">
                    <span className="block font-semibold text-slate-300 mb-1">{tr(lang, 'Хост', 'Host')}</span>
                    <input
                      type="text"
                      value={proxyHost}
                      onChange={(event) => setProxyHost(event.target.value)}
                      placeholder="127.0.0.1"
                      className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-xs font-mono"
                    />
                  </label>
                  <label className="text-xs">
                    <span className="block font-semibold text-slate-300 mb-1">{tr(lang, 'Логин (опционально)', 'Username (optional)')}</span>
                    <input
                      type="text"
                      value={proxyUsername}
                      onChange={(event) => setProxyUsername(event.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-xs"
                    />
                  </label>
                  <label className="text-xs">
                    <span className="block font-semibold text-slate-300 mb-1">{tr(lang, 'Пароль', 'Password')}</span>
                    <input
                      type="password"
                      value={proxyPassword}
                      onChange={(event) => setProxyPassword(event.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-xs"
                    />
                  </label>
                  <div className="sm:col-span-2 flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleTestToken}
                      disabled={!botToken.trim() || isVerifyingToken}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs font-medium border border-slate-700"
                    >
                      {tr(lang, 'Проверить прокси', 'Test proxy')}
                    </button>
                    <span className="text-[11px] text-slate-400">
                      {tr(lang, 'Проверяет getMe через прокси и сохранённый токен.', 'Checks getMe through the proxy and saved token.')}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Bot Token */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label className="font-semibold text-slate-300 uppercase tracking-wider text-[11px]">
                  {tr(lang, 'Токен бота (Bot Token)', 'Bot Token')}
                </label>
                {verifiedBotName && (
                  <span className="text-[11px] text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    {verifiedBotName}
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={botToken}
                  onChange={(e) => setBotToken(e.target.value)}
                  placeholder="1234567890:ABCdefGHIjklMNOpqrSTUvwxYZ"
                  className="flex-1 px-3.5 py-2.5 rounded-lg bg-slate-800 border border-slate-700 text-white font-mono text-xs focus:outline-none focus:border-sky-500 placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={handleTestToken}
                  disabled={isVerifyingToken || !botToken.trim()}
                  className="px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  {isVerifyingToken ? tr(lang, 'Проверка...', 'Checking...') : tr(lang, 'Проверить токен', 'Check token')}
                </button>
              </div>
              {tokenTestStatus && (
                <p
                  role={tokenTestStatus.success ? 'status' : 'alert'}
                  className={`text-[11px] rounded-lg px-2.5 py-1.5 border flex items-center gap-1.5 ${
                    tokenTestStatus.success
                      ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30'
                      : 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/30'
                  }`}
                >
                  {tokenTestStatus.success ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                  {tokenTestStatus.message}
                </p>
              )}
            </div>

            {/* 3. Chat ID */}
            <div className="space-y-1.5">
              <label className="block font-semibold text-slate-300 uppercase tracking-wider text-[11px]">
                {tr(lang, 'ID чата получателя (Chat ID / Channel ID)', 'Recipient Chat ID / Channel ID')}
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={chatId}
                  onChange={(e) => setChatId(e.target.value)}
                  placeholder={tr(lang, 'Например: 123456789 или -100123456789', 'For example: 123456789 or -100123456789')}
                  className="flex-1 px-3.5 py-2.5 rounded-lg bg-slate-800 border border-slate-700 text-white font-mono text-xs focus:outline-none focus:border-sky-500 placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={handleDetectChatId}
                  disabled={isDetectingChat || !botToken.trim()}
                  className="px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold disabled:opacity-50 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-sm shadow-sky-600/20"
                  title={tr(lang, 'Автоматически найти Chat ID по команде /start в боте', 'Find the Chat ID automatically using the /start command in the bot')}
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{isDetectingChat ? tr(lang, 'Поиск...', 'Searching...') : tr(lang, 'Автоопределить ID', 'Auto-detect ID')}</span>
                </button>
              </div>
              {chatId && !isValidChatId && (
                <p className="text-[11px] text-amber-400 font-medium pt-1 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{tr(lang, 'Введённый текст не является валидным Chat ID (должен состоять из цифр, например 123456789, или быть юзернеймом канала @channel).', 'The entered text is not a valid Chat ID (it must contain digits, e.g. 123456789, or be a channel username @channel).')}</span>
                </p>
              )}
            </div>

            {/* Chat API preview */}
            <div className="pt-2 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="font-semibold uppercase tracking-wider">{tr(lang, 'Формат вызова Telegram Chat API:', 'Telegram Chat API call format:')}</span>
                <button
                  type="button"
                  onClick={handleCopyApiUrl}
                  disabled={!botToken || !chatId}
                  className="text-sky-400 hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  {copiedApiUrl ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{tr(lang, 'Скопировать URL API', 'Copy API URL')}</span>
                </button>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-400 break-all select-all">
                {telegramChatApiUrl}
              </div>
            </div>

            {/* Save & Test Buttons */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={handleSaveApiSettings}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-sky-600 hover:bg-sky-500 text-white transition-colors cursor-pointer shadow-sm shadow-sky-600/20"
              >
                {tr(lang, 'Сохранить параметры API чата', 'Save chat API settings')}
              </button>
              <button
                type="button"
                onClick={handleSendTestMessage}
                disabled={isSendingTest || !botToken.trim() || !chatId.trim()}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-white disabled:opacity-50 transition-colors flex items-center gap-1.5 cursor-pointer border border-slate-700"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSendingTest ? tr(lang, 'Отправка...', 'Sending...') : tr(lang, 'Отправить тест в чат', 'Send test to chat')}</span>
              </button>
            </div>
            {messageTestStatus && (
              <p
                role={messageTestStatus.success ? 'status' : 'alert'}
                className={`text-[11px] rounded-lg px-2.5 py-1.5 border flex items-center gap-1.5 ${
                  messageTestStatus.success
                    ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30'
                    : 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/30'
                }`}
              >
                {messageTestStatus.success ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                {messageTestStatus.message}
              </p>
            )}
          </div>

          {/* SECTION: BOT PROFILE */}
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4 shadow-lg shadow-sky-950/5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-sky-500/10 text-sky-400">
                  <Bot className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-sm">
                    {tr(lang, 'Оформление бота в Telegram', 'Telegram bot appearance')}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {tr(lang, 'Официальная аватарка, имя и описание бота на языке приложения', 'Official avatar, name and description in the app language')}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {/* 1. Avatar info */}
              <div className="flex items-center gap-3.5 p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                <img
                  src={`./bot-avatar.jpg?v=${avatarTimestamp}`}
                  alt="Default Bot Avatar"
                  className="w-12 h-12 rounded-full ring-2 ring-sky-500/30 object-cover shadow-md shrink-0"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = './icon.png';
                  }}
                />
                <div className="text-xs space-y-0.5">
                  <div className="font-semibold text-slate-200">
                    {tr(lang, 'Аватарка бота', 'Bot avatar')}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {tr(lang, 'Фирменный значок PushToWeb', 'PushToWeb brand icon')}
                  </p>
                </div>
              </div>

              {/* 2. Bot name */}
              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5 text-xs">
                <span className="font-semibold text-slate-200">
                  {tr(lang, 'Имя бота', 'Bot name')}
                </span>
                <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-sky-300 font-medium select-all">
                  {botNamePreview}
                </div>
                <p className="text-[10px] text-slate-500">
                  {tr(lang, 'Имя формируется из вашего @ника в Telegram: @ник → никpush', 'Bot name is built from your Telegram @username: @nick → nickpush')}
                </p>
              </div>

              {/* 3. Bot description */}
              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5 text-xs">
                <span className="font-semibold text-slate-200">
                  {tr(lang, 'Краткое описание бота', 'Bot short description')}
                </span>
                <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-sky-300 font-medium select-all">
                  {botCopy.shortDescription}
                </div>
                <div className="p-2 rounded-lg bg-slate-900/60 border border-slate-800 text-[10px] text-slate-400 leading-relaxed select-all">
                  {botCopy.description}
                </div>
              </div>
            </div>

            {botSetupSuccess && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{botSetupSuccess}</span>
              </div>
            )}

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-800">
              <span className="text-[11px] text-slate-400">
                {tr(lang, 'Применяется только по нажатию кнопки, через Telegram Bot API:', 'Applied only when you press the button, via Telegram Bot API:')}
              </span>
              <button
                type="button"
                onClick={handleSetupBotProfile}
                disabled={isSettingUpBot || !botToken.trim()}
                className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold disabled:opacity-50 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-sky-950/20 whitespace-nowrap self-stretch sm:self-auto"
              >
                {isSettingUpBot ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>{tr(lang, 'Установка в Telegram...', 'Setting up in Telegram...')}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{tr(lang, 'Установить по умолчанию', 'Set defaults')}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Webhook & Gateway API Key */}
          <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <h3 className="font-semibold text-white text-base">{tr(lang, 'Шлюз для смартфона (Webhook URL)', 'Gateway for smartphone (Webhook URL)')}</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              {tr(lang, 'Прямой HTTP Webhook адрес для внешних интеграций и передачи уведомлений:', 'Direct HTTP Webhook address for external integrations and notification delivery:')}
            </p>

            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={webhookUrl}
                  className="flex-1 px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-sky-300 font-mono text-xs focus:outline-none select-all"
                />
                <button
                  type="button"
                  onClick={handleCopyWebhook}
                  className="px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium border border-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedWebhook ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedWebhook ? tr(lang, 'Скопировано', 'Copied') : tr(lang, 'Копировать', 'Copy')}</span>
                </button>
              </div>

              <div className="flex items-center justify-between pt-1 text-xs text-slate-400">
                <div className="flex items-center gap-2">
                  <span>{tr(lang, 'API Ключ:', 'API Key:')}</span>
                  <code className="text-slate-300 font-mono bg-slate-800 px-2 py-0.5 rounded">
                    {apiKey}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={handleRegenerateApiKey}
                  className="text-slate-400 hover:text-sky-400 transition-colors flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" /> {tr(lang, 'Перегенерировать', 'Regenerate')}
                </button>
              </div>
            </div>
          </div>

          {/* Global Safety Rules */}
          <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <h3 className="font-semibold text-white text-base">{tr(lang, 'Фильтры и безопасность', 'Filters and security')}</h3>

            <div className="space-y-3 text-xs">
              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-800/40 border border-slate-800 cursor-pointer">
                <div>
                  <div className="font-semibold text-slate-200">
                    {tr(lang, 'Маскировать номера банковских карт', 'Mask bank card numbers')}
                  </div>
                  <div className="text-slate-400 text-[11px]">
                    {tr(lang, 'Заменять 16-значные номера на формат 4276 **** **** 9012', 'Replace 16-digit numbers with the format 4276 **** **** 9012')}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.maskSensitiveDigits}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, maskSensitiveDigits: e.target.checked })
                  }
                  className="rounded border-slate-700 bg-slate-800 text-sky-500 focus:ring-sky-500 w-4 h-4 cursor-pointer"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Right Column: Live Telegram Preview & Appearance (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4 sticky top-24">
            <h3 className="font-semibold text-white text-base flex items-center gap-2">
              <Bell className="w-5 h-5 text-sky-400" />
              <span>{tr(lang, 'Предпросмотр сообщения в Telegram чате', 'Message preview in Telegram chat')}</span>
            </h3>

            <p className="text-xs text-slate-400 leading-relaxed">
              {tr(lang, 'Так уведомления будут приходить в ваш чат через настроенный Bot API:', 'This is how notifications will arrive in your chat via the configured Bot API:')}
            </p>

            <div className="pt-2">
              <TelegramMessageBubble
                appDisplayName={tr(lang, 'СберБанк', 'Bank')}
                sender="900"
                title={tr(lang, 'Покупка в магазине', 'Store purchase')}
                text={tr(lang, 'Карта 4276 **** **** 5678: Покупка 1,450 RUB в MAGNIT. Доступно: 18,240 RUB.', 'Card 4276 **** **** 5678: Purchase of 1,450 RUB at MAGNIT. Available: 18,240 RUB.')}
                otpCode="8291"
                operator={settings.showOperator ? settings.sim1OperatorName || tr(lang, 'МТС', 'Carrier') : undefined}
                timestamp={Date.now()}
                lang={lang}
              />
            </div>

            <div className="pt-4 border-t border-slate-800 space-y-2.5 text-xs text-slate-300">
              <span className="font-semibold text-slate-400 block uppercase tracking-wider text-[11px]">
                {tr(lang, 'Отображение в сообщении:', 'Message display:')}
              </span>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.showOperator}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, showOperator: e.target.checked })
                  }
                  className="rounded border-slate-700 bg-slate-800 text-sky-500 focus:ring-sky-500 w-4 h-4 cursor-pointer"
                />
                <span>{tr(lang, 'Показывать имя оператора связи', 'Show carrier name')} (📶 {settings.sim1OperatorName || tr(lang, 'МТС', 'Carrier')})</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.showTimestamp}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, showTimestamp: e.target.checked })
                  }
                  className="rounded border-slate-700 bg-slate-800 text-sky-500 focus:ring-sky-500 w-4 h-4 cursor-pointer"
                />
                <span>{tr(lang, 'Показывать дату и время', 'Show date and time')} (⏰ {new Date().toLocaleString(LOCALE_CODES[lang], { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })})</span>
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
