import { es } from './locales/es';
import { de } from './locales/de';
import { fr } from './locales/fr';
import { pt } from './locales/pt';
import { trLocale } from './locales/tr';
import { zh } from './locales/zh';

export type Language = 'ru' | 'en' | 'es' | 'de' | 'fr' | 'pt' | 'tr' | 'zh';
export type LanguageMode = 'auto' | Language;
export type ThemeMode = 'auto' | 'dark' | 'light';
export type Theme = 'dark' | 'light';

/** Languages selectable in Settings, in menu order. */
export const SUPPORTED_LANGUAGES: Language[] = ['ru', 'en', 'es', 'de', 'fr', 'pt', 'tr', 'zh'];

/** Native language names shown in the picker. */
export const LANGUAGE_LABELS: Record<Language, string> = {
  ru: 'Русский',
  en: 'English',
  es: 'Español',
  de: 'Deutsch',
  fr: 'Français',
  pt: 'Português (BR)',
  tr: 'Türkçe',
  zh: '中文（简体）',
};

/** Compact codes shown on the language buttons. */
export const LANGUAGE_SHORT: Record<Language, string> = {
  ru: 'RU',
  en: 'EN',
  es: 'ES',
  de: 'DE',
  fr: 'FR',
  pt: 'PT',
  tr: 'TR',
  zh: '中文',
};

/** BCP-47 locale used for date/time formatting. */
export const LOCALE_CODES: Record<Language, string> = {
  ru: 'ru-RU',
  en: 'en-US',
  es: 'es-ES',
  de: 'de-DE',
  fr: 'fr-FR',
  pt: 'pt-BR',
  tr: 'tr-TR',
  zh: 'zh-CN',
};

/**
 * Translations for languages added after the original RU/EN pair.
 * Keys are the English source strings, so existing `tr(lang, ru, en)`
 * call sites keep working without a key-based refactor.
 */
const EXTRA_LOCALES: Partial<Record<Language, Record<string, string>>> = {
  es,
  de,
  fr,
  pt,
  tr: trLocale,
  zh,
};

export function isLanguageMode(value: string | null | undefined): value is LanguageMode {
  return value === 'auto' || SUPPORTED_LANGUAGES.includes(value as Language);
}

export function tr(lang: Language, ru: string, en: string): string {
  if (lang === 'ru') return ru;
  if (lang === 'en') return en;
  return EXTRA_LOCALES[lang]?.[en] ?? en;
}

export function detectSystemLanguage(): Language {
  if (typeof navigator === 'undefined') return 'ru';
  const lang = (navigator.language || (navigator.languages && navigator.languages[0]) || '').toLowerCase();
  if (lang.startsWith('ru') || lang.startsWith('be') || lang.startsWith('uk') || lang.startsWith('kk')) return 'ru';
  if (lang.startsWith('es')) return 'es';
  if (lang.startsWith('de')) return 'de';
  if (lang.startsWith('fr')) return 'fr';
  if (lang.startsWith('pt')) return 'pt';
  if (lang.startsWith('tr')) return 'tr';
  if (lang.startsWith('zh')) return 'zh';
  return 'en';
}

export function detectSystemTheme(): Theme {
  if (typeof window === 'undefined') return 'dark';
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export const baseTranslations = {
  ru: {
    // Header & Brand
    appTitle: 'PushToWeb',
    menu: 'Меню',
    connected: 'Telegram подключен',
    notConfigured: 'Настроить Telegram',
    testBtn: 'Тест связи',
    testing: 'Отправка...',
    quickTest: 'Тест в Telegram',
    testSent: 'Тестовое уведомление доставлено в Telegram!',
    testError: 'Ошибка отправки в Telegram: ',

    // Tabs
    tabDashboard: 'Главная',
    tabFilters: 'Фильтр приложений',
    tabTelegram: 'Телеграм и шлюз',
    tabSmtp: 'SMTP / Email',
    tabTemplates: 'Шаблоны сообщений',
    tabLogs: 'Журнал пересылки',
    tabSetup: 'Инструкция Android',
    tabSettings: 'Настройки',

    // Dashboard
    forwardingService: 'Сервис пересылки',
    serviceRunning: 'ЗАПУЩЕН (24/7)',
    serviceStopped: 'ОСТАНОВЛЕН',
    botReady: 'Бот готов',
    botNotConfigured: 'Бот не настроен',
    smsForwarding: 'Пересылка SMS',
    smsSubtextOn: 'SMS и коды 2FA пересылаются',
    smsSubtextOff: 'Отключено',
    pushForwarding: 'Пересылка уведомлений',
    pushSubtextOn: 'Активно',
    pushSubtextOff: 'Отключено',
    appsCountSuffix: 'приложений',
    on: 'ВКЛ',
    off: 'ВЫКЛ',
    processedTotal: 'Всего обработано',
    delivered: 'Доставлено в Telegram',
    successRate: 'Успешность',
    blockedSpam: 'Заблокировано (Спам)',
    recentActivity: 'Лента последних событий',
    viewAllLogs: 'Весь журнал',
    noLogsYet: 'Сообщений пока нет. Они появятся здесь после пересылки.',
    sendTestFirst: 'Отправить первый тест',
    allActive: 'Все активные',

    // Filters
    filtersTitle: 'Фильтрация приложений',
    filtersDesc: 'Выбирайте, от каких приложений принимать пуши и как отсекать спам',
    searchApps: 'Поиск по названию или пакету...',
    categoryAll: 'Все',
    categoryBanking: 'Банки & Финансы',
    categoryMessenger: 'Мессенджеры',
    categoryMarketplace: 'Маркетплейсы',
    categorySystem: 'Системные',
    categoryCustom: 'Свои правила',
    addCustomRule: 'Добавить приложение',
    enabledApps: 'активно из',

    // Telegram Tab
    tgSettingsTitle: 'Настройки Telegram и шлюза',
    tgBotToken: 'Токен бота (Bot Token)',
    tgChatId: 'Chat ID или ID канала',
    tgEndpoint: 'Эндпоинт Telegram API',
    apiKeyTitle: 'API-ключ шлюза',
    webhookTitle: 'Webhook URL для внешних устройств',
    saveSettings: 'Сохранить настройки',
    settingsSaved: 'Настройки сохранены',
    botAutoSetupTitle: 'Аватарка Telegram бота',
    botAutoSetupDesc: 'Установка официальной аватарки бота',
    botAutoSetupBtn: 'Установить аватарку бота',
    botAutoSetupRunning: 'Установка...',
    botAutoSetupSuccess: 'Аватарка бота успешно установлена!',

    // Templates Tab
    templatesTitle: 'Конструктор оформления сообщений',
    templatesDesc: 'Выберите готовый стиль или настройте внешний вид под себя',
    presetClassic: '🌟 Классика',
    presetCompact: '⚡ Компактный',
    presetOtpOnly: '🛡️ Только код',
    presetDetailed: '📋 Подробный',
    codeHighlight: 'Выделение 2FA кода',
    simOperator: 'Операторы SIM-карт',
    previewTitle: 'Предпросмотр сообщения в Telegram',

    // Logs Tab
    logsTitle: 'Журнал пересылки',
    clearLogs: 'Очистить журнал',
    refreshLogs: 'Обновить',
    searchLogs: 'Поиск по тексту или отправителю...',
    noMatchingLogs: 'Совпадений не найдено',

    // Android Tab
    setupTitle: 'Подключение Android устройства',
    setupDesc: 'Инструкция по настройке перехватчика SMS и уведомлений',
    nativeAppTitle: 'Нативное приложение (APK)',
    macrodroidTitle: 'Шаблон MacroDroid / Tasker',
    webhookDirect: 'Прямой HTTP Webhook',

    // Drawer & Settings
    sections: 'Разделы приложения',
    forwardingStatus: 'Статус пересылки:',
    copyUrl: 'Копировать',
    copied: 'Скопировано',
    themeSetting: 'Тема оформления',
    themeAuto: 'Авто',
    themeLight: 'Светлая',
    themeDark: 'Темная',
    langSetting: 'Язык приложения',
    langAuto: 'Авто',
    langRu: 'Русский',
    langEn: 'English',
    showNotifWhenStopped: 'Уведомление при остановке',
    showNotifWhenStoppedSubtext: 'Оставлять значок «на паузе» в строке состояния Android, когда сервис выключен',
    showNotifWhenStoppedOn: 'Показывать значок паузы',
    showNotifWhenStoppedOff: 'Скрывать при остановке',
    settingsTitle: 'Настройки приложения',
    settingsDesc: 'Параметры фоновой работы Android и резервное копирование',
    backgroundSection: 'Фоновая работа и уведомления',
    showStatusBarNotif: 'Уведомление при работе сервиса',
    showStatusBarNotifSubtext: 'Показывать постоянный значок активности сервиса пересылки в строке состояния Android',
    attachPushPhotosTitle: 'Пересылка изображений из Push',
    attachPushPhotosSubtext: 'Прикреплять обложки постов и фото из push-уведомлений приложений при пересылке в Telegram',
    appearanceSection: 'Внешний вид и язык',
    batterySection: 'Работа в фоне и батарея',
    batteryUnrestrictedTitle: 'Снять ограничения расхода заряда в фоне',
    batteryUnrestrictedDesc: 'Разрешите приложению работу в фоновом режиме без оптимизации батареи, чтобы система Android не останавливала и не усыпляла PushToWeb.',
    batteryStatusGranted: 'Ограничения сняты (работа в фоне без задержек)',
    batteryStatusRestricted: 'Ограничено системой (Android может усыплять сервис)',
    batteryBtnGrant: 'Снять ограничения батареи',
    batteryBtnDismiss: 'Не напоминать',
    batteryBtnOpenSettings: 'Настройки приложения',
    notifAccessSection: 'Доступ к чтению уведомлений',
    notifAccessGranted: 'Доступ к уведомлениям предоставлен',
    notifAccessMissing: 'Доступ не предоставлен (пуши не перехватываются)',
    notifAccessBtn: 'Разрешить доступ в настройках',
    backupSection: 'Резервное копирование и сброс',
    exportBackup: 'Экспорт настроек (JSON)',
    exportBackupSubtext: 'Скачать резервную копию всех настроек и правил фильтрации',
    importBackup: 'Импорт настроек',
    importBackupSubtext: 'Восстановить настройки и правила из файла JSON',
    resetSettings: 'Сбросить все настройки',
    resetSettingsSubtext: 'Вернуть параметры и правила к исходным значениям по умолчанию',
    resetConfirm: 'Вы уверены, что хотите сбросить все настройки и правила?',
    backupSuccess: 'Резервная копия скачана',
    importSuccess: 'Настройки и правила успешно восстановлены',
    importError: 'Ошибка при чтении файла резервной копии',
    resetSuccess: 'Настройки сброшены к значениям по умолчанию'
  },
  en: {
    // Header & Brand
    appTitle: 'PushToWeb',
    menu: 'Menu',
    connected: 'Telegram Connected',
    notConfigured: 'Configure Telegram',
    testBtn: 'Test Connection',
    testing: 'Sending...',
    quickTest: 'Test in Telegram',
    testSent: 'Test notification delivered to Telegram!',
    testError: 'Telegram delivery error: ',

    // Tabs
    tabDashboard: 'Dashboard',
    tabFilters: 'App Filters',
    tabTelegram: 'Telegram & Gateway',
    tabSmtp: 'SMTP / Email',
    tabTemplates: 'Message Templates',
    tabLogs: 'Forwarding Logs',
    tabSetup: 'Android Setup',
    tabSettings: 'Settings',

    // Dashboard
    forwardingService: 'Forwarding Service',
    serviceRunning: 'RUNNING (24/7)',
    serviceStopped: 'STOPPED',
    botReady: 'Bot ready',
    botNotConfigured: 'Bot not configured',
    smsForwarding: 'SMS Forwarding',
    smsSubtextOn: 'SMS & 2FA codes forwarded',
    smsSubtextOff: 'Disabled',
    pushForwarding: 'Push Notifications',
    pushSubtextOn: 'Active',
    pushSubtextOff: 'Disabled',
    appsCountSuffix: 'apps',
    on: 'ON',
    off: 'OFF',
    processedTotal: 'Total Processed',
    delivered: 'Delivered to Telegram',
    successRate: 'Success Rate',
    blockedSpam: 'Blocked (Spam)',
    recentActivity: 'Live Activity Feed',
    viewAllLogs: 'View Full Log',
    noLogsYet: 'No forwarded messages yet. They will appear here once processed.',
    sendTestFirst: 'Send First Test',
    allActive: 'All active',

    // Filters
    filtersTitle: 'App Filters & Rules',
    filtersDesc: 'Choose which apps forward notifications and block unwanted marketing spam',
    searchApps: 'Search by app name or package...',
    categoryAll: 'All',
    categoryBanking: 'Banks & Finance',
    categoryMessenger: 'Messengers',
    categoryMarketplace: 'Marketplaces',
    categorySystem: 'System',
    categoryCustom: 'Custom Rules',
    addCustomRule: 'Add Custom App',
    enabledApps: 'active of',

    // Telegram Tab
    tgSettingsTitle: 'Telegram & Gateway Settings',
    tgBotToken: 'Bot Token',
    tgChatId: 'Chat ID or Channel ID',
    tgEndpoint: 'Telegram API Endpoint',
    apiKeyTitle: 'Gateway API Key',
    webhookTitle: 'Webhook URL for external devices',
    saveSettings: 'Save Settings',
    settingsSaved: 'Settings saved successfully',
    botAutoSetupTitle: 'Telegram Bot Avatar',
    botAutoSetupDesc: 'Set official bot profile avatar image',
    botAutoSetupBtn: 'Set Bot Avatar',
    botAutoSetupRunning: 'Setting up...',
    botAutoSetupSuccess: 'Bot avatar updated successfully!',

    // Templates Tab
    templatesTitle: 'Message Format Designer',
    templatesDesc: 'Choose a pre-made compact style or customize formatting options',
    presetClassic: '🌟 Classic',
    presetCompact: '⚡ Compact',
    presetOtpOnly: '🛡️ OTP Only',
    presetDetailed: '📋 Detailed',
    codeHighlight: '2FA Code Highlighting',
    simOperator: 'SIM Card Carriers',
    previewTitle: 'Telegram Message Preview',

    // Logs Tab
    logsTitle: 'Forwarding History Log',
    clearLogs: 'Clear Log',
    refreshLogs: 'Refresh',
    searchLogs: 'Search message text or sender...',
    noMatchingLogs: 'No matching records found',

    // Android Tab
    setupTitle: 'Android Device Connection',
    setupDesc: 'Setup guide for intercepting SMS and push notifications',
    nativeAppTitle: 'Native App (APK)',
    macrodroidTitle: 'MacroDroid / Tasker Template',
    webhookDirect: 'Direct HTTP Webhook',

    // Drawer & Settings
    sections: 'Application Sections',
    forwardingStatus: 'Forwarding Status:',
    copyUrl: 'Copy',
    copied: 'Copied',
    themeSetting: 'Theme',
    themeAuto: 'Auto',
    themeLight: 'Light',
    themeDark: 'Dark',
    langSetting: 'Language',
    langAuto: 'Auto',
    langRu: 'Русский',
    langEn: 'English',
    showNotifWhenStopped: 'Notification when stopped',
    showNotifWhenStoppedSubtext: 'Keep "paused" icon in status bar when service is stopped',
    showNotifWhenStoppedOn: 'Show paused icon',
    showNotifWhenStoppedOff: 'Hide when stopped',
    settingsTitle: 'Application Settings',
    settingsDesc: 'Manage Android background operation and backup/restore',
    backgroundSection: 'Background Operation & Notifications',
    showStatusBarNotif: 'Notification while service is running',
    showStatusBarNotifSubtext: 'Display persistent service icon in status bar while active',
    attachPushPhotosTitle: 'Forward Images from Push',
    attachPushPhotosSubtext: 'Attach post covers and photos from push notifications when forwarding to Telegram',
    appearanceSection: 'Appearance & Language',
    batterySection: 'Background Operation & Battery',
    batteryUnrestrictedTitle: 'Ignore Battery Optimizations',
    batteryUnrestrictedDesc: 'Allow background activity without battery optimization so Android does not kill or throttle PushToWeb in deep sleep.',
    batteryStatusGranted: 'Unrestricted background operation (No battery throttles)',
    batteryStatusRestricted: 'Restricted by system (Android may put app to sleep)',
    batteryBtnGrant: 'Remove Battery Restrictions',
    batteryBtnDismiss: 'Dismiss',
    batteryBtnOpenSettings: 'App System Settings',
    notifAccessSection: 'Notification Listener Access',
    notifAccessGranted: 'Notification access granted',
    notifAccessMissing: 'Notification access not granted (Push cannot be intercepted)',
    notifAccessBtn: 'Grant Access in Android',
    backupSection: 'Backup & Reset',
    exportBackup: 'Export Settings (JSON)',
    exportBackupSubtext: 'Download a backup file containing all settings and app filter rules',
    importBackup: 'Import Settings',
    importBackupSubtext: 'Restore settings and rules from a JSON file',
    resetSettings: 'Reset All Settings',
    resetSettingsSubtext: 'Restore settings and rules to default factory values',
    resetConfirm: 'Are you sure you want to reset all settings and rules to default?',
    backupSuccess: 'Backup downloaded',
    importSuccess: 'Settings and rules restored successfully',
    importError: 'Error reading backup file',
    resetSuccess: 'Settings reset to default values'
  }
} as const;

export type TranslationKey = keyof typeof baseTranslations.en;
export type TranslationDict = Record<TranslationKey, string>;

/**
 * Builds a full dictionary for a new language from the English base:
 * every English value is looked up in the locale map, falling back to
 * English for strings that were intentionally left untranslated.
 */
function buildDictionary(locale: Record<string, string>): TranslationDict {
  const result = {} as Record<string, string>;
  for (const [key, englishValue] of Object.entries(baseTranslations.en)) {
    result[key] = locale[englishValue] ?? englishValue;
  }
  return result as TranslationDict;
}

export const translations: Record<Language, TranslationDict> = {
  ru: baseTranslations.ru as unknown as TranslationDict,
  en: baseTranslations.en,
  es: buildDictionary(es),
  de: buildDictionary(de),
  fr: buildDictionary(fr),
  pt: buildDictionary(pt),
  tr: buildDictionary(trLocale),
  zh: buildDictionary(zh),
};

