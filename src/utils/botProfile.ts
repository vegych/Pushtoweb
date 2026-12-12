import type { Language } from './i18n';

export interface BotProfileCopy {
  /** Shown on the bot profile and in the share link. Telegram limit: 120 chars. */
  shortDescription: string;
  /** Shown in an empty chat before the first message. Telegram limit: 512 chars. */
  description: string;
}

/**
 * Localized bot profile texts. The app applies these only when the user
 * explicitly presses the setup button, never on launch.
 */
const BOT_PROFILE_COPY: Record<Language, BotProfileCopy> = {
  ru: {
    shortDescription: '🔔 Пересылка SMS, кодов подтверждения и пуш-уведомлений Android',
    description:
      'PushToWeb пересылает SMS, коды подтверждения и push-уведомления Android прямо в Telegram. Откройте приложение, укажите токен этого бота и Chat ID — и сообщения начнут приходить сюда.',
  },
  en: {
    shortDescription: '🔔 SMS, 2FA codes and Android push notifications forwarded to Telegram',
    description:
      'PushToWeb forwards SMS, 2FA codes and Android push notifications straight to Telegram. Open the app, set this bot token and your Chat ID, and messages will start arriving here.',
  },
  es: {
    shortDescription: '🔔 SMS, códigos 2FA y push de Android reenviados a Telegram',
    description:
      'PushToWeb reenvía SMS, códigos 2FA y notificaciones push de Android directamente a Telegram. Abre la app, indica el token de este bot y tu Chat ID, y los mensajes empezarán a llegar aquí.',
  },
  de: {
    shortDescription: '🔔 SMS, 2FA-Codes und Android-Push-Nachrichten an Telegram',
    description:
      'PushToWeb leitet SMS, 2FA-Codes und Android-Push-Nachrichten direkt an Telegram weiter. Öffne die App, trage den Token dieses Bots und deine Chat-ID ein — dann kommen die Nachrichten hier an.',
  },
  fr: {
    shortDescription: '🔔 SMS, codes 2FA et notifications Android transférés vers Telegram',
    description:
      "PushToWeb transfère les SMS, les codes 2FA et les notifications push Android directement vers Telegram. Ouvrez l'application, indiquez le jeton de ce bot et votre Chat ID, et les messages arriveront ici.",
  },
  pt: {
    shortDescription: '🔔 SMS, códigos 2FA e push do Android encaminhados ao Telegram',
    description:
      'O PushToWeb encaminha SMS, códigos 2FA e notificações push do Android direto para o Telegram. Abra o app, informe o token deste bot e o seu Chat ID, e as mensagens começarão a chegar aqui.',
  },
  tr: {
    shortDescription: '🔔 SMS, 2FA kodları ve Android bildirimleri Telegram’a',
    description:
      'PushToWeb; SMS, 2FA kodları ve Android bildirimlerini doğrudan Telegram’a iletir. Uygulamayı açın, bu botun tokenini ve Chat ID’nizi girin — mesajlar buraya gelmeye başlayacak.',
  },
  zh: {
    shortDescription: '🔔 将短信、2FA 验证码和安卓推送转发到 Telegram',
    description:
      'PushToWeb 可将短信、2FA 验证码和安卓推送通知直接转发到 Telegram。打开应用，填写此机器人的 Token 和 Chat ID，消息就会开始发送到这里。',
  },
};

export function getBotProfileCopy(lang: Language): BotProfileCopy {
  return BOT_PROFILE_COPY[lang] || BOT_PROFILE_COPY.en;
}

/**
 * Extracts a clean Telegram @username without the leading @ and any
 * characters Telegram does not allow in usernames.
 */
export function normalizeTelegramNickname(raw?: string | null): string | undefined {
  const cleaned = (raw || '').trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '');
  return cleaned.length >= 3 ? cleaned.toLowerCase() : undefined;
}

/**
 * Builds the bot display name from the user's Telegram nickname:
 * "@vegych" -> "vegychpush". Telegram allows up to 64 characters.
 */
export function deriveBotName(nickname?: string | null): string | undefined {
  const clean = normalizeTelegramNickname(nickname);
  if (!clean) return undefined;
  return `${clean.slice(0, 60)}push`;
}
