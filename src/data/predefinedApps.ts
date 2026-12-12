import { AppFilterRule, ForwardingSettings } from '../types';

export const PREDEFINED_APPS: AppFilterRule[] = [];

function generateGatewayKey(): string {
  const bytes = new Uint8Array(18);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return `smsf_${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

export const DEFAULT_SETTINGS: ForwardingSettings = {
  serviceRunning: false, // Главный переключатель работы сервиса пересылки (по умолчанию выключен)
  forwardSmsEnabled: true, // Включить пересылку SMS (по умолчанию включено при старте сервиса)
  forwardPushEnabled: true, // Включить пересылку уведомлений (push) (по умолчанию включено при старте сервиса)
  telegramDeliveryEnabled: true,
  telegramApiEndpoint: 'https://api.telegram.org', // API чата в Telegram
  telegramBotToken: '',
  telegramChatId: '',
  telegramProxyEnabled: false,
  telegramProxyType: 'http',
  telegramProxyHost: '',
  telegramProxyPort: 1080,
  telegramProxyUsername: '',
  telegramProxyPassword: '',
  gatewayApiKey: generateGatewayKey(),
  customWebhookUrl: '',
  smtpEnabled: false,
  smtpHost: '',
  smtpPort: 465,
  smtpSecurity: 'ssl',
  smtpUsername: '',
  smtpPassword: '',
  smtpFrom: '',
  smtpTo: '',
  smtpSubjectPrefix: 'PushToWeb',
  globalFilterMode: 'whitelist',
  otpOnlyGlobal: false,
  blockDuplicatesSec: 10,
  ignoreOngoing: true,
  simFilter: 'all',
  sim1OperatorName: '',
  sim2OperatorName: '',
  showOperator: true,
  showTimestamp: true,
  maskSensitiveDigits: true,
  smsTemplate: '💬 <b>[SMS]</b> {sender}\n{text}\n\n{otp_block}{meta_footer}',
  pushTemplate: '📲 <b>[{app_name}]</b>\n{sender_info}\n{text}\n\n{otp_block}',
  otpHighlightTemplate: '🔑 Код: <code>{otp_code}</code>',
  showStatusBarNotification: true,
  showNotificationWhenStopped: false,
  attachPushPhotos: true,
};
