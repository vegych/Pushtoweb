# PushToWeb — Контекст проекта для переноса в другой ИИ (`AI_HANDOFF.md`)

> **Назначение файла:** этот документ содержит полное техническое описание архитектуры, файлов, контрактов между Web-частью и нативным Android-кодом, правил сборки и текущего состояния проекта **PushToWeb** для быстрого старта работы в другом ИИ-ассистенте.

---

## 1. Общая информация о проекте

- **Название:** PushToWeb (`pushtoweb`)
- **Текущая версия:** `1.5.0`
- **Репозиторий GitHub:** `vegych/PushToWeb`
- **Назначение:** Автономный шлюз и панель управления для пересылки входящих SMS и Push-уведомлений Android-устройства в Telegram (личный бот / группа / канал) и на кастомные Webhook-эндпоинты в реальном времени, с умным выделением 2FA/OTP-кодов и нулевой телеметрией.
- **Язык интерфейса:** Русский (основной), Английский, Испанский, Немецкий, Французский, Португальский (BR), Турецкий и Китайский (упрощённый) (`src/utils/i18n.ts`, `src/utils/locales/*`, автоопределение по системе или выбор в настройках).
- **Темы оформления:** Dark (по умолчанию), Light, Auto (`pushtoweb_theme_mode`).

---

## 2. Стек технологий

### Web / Backend (`/`):
- **Frontend:** React 19, TypeScript, Vite 8 (`@vitejs/plugin-react`), Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`, `motion`
- **Backend / Dev Server:** Express 4 (`server.ts`, запуск через `tsx server.ts` на порту `3000`)
- **Утилиты:** `jszip` (генерация архивов для экспорта в `server.ts`), `dotenv`
- **Скрипты (`package.json`):**
  - `npm run dev` — запуск `tsx server.ts` (Express + Vite middleware)
  - `npm run build` — сборка SPA в `dist/`
  - `npm run lint` — проверка типов `tsc --noEmit`
  - `npm start` — production-запуск `tsx server.ts`

### Android (`/android`):
- **Язык:** Kotlin
- **Android SDK:** `minSdk = 26`, `targetSdk = 34`, `compileSdk = 34`
- **Package / Application ID:** `ru.pushtoweb.app`
- **Gradle:** 8.7 (`android/build.gradle.kts`, `android/app/build.gradle.kts`)
- **UI-оболочка:** Нативный `WebView` + `androidx.webkit.WebViewAssetLoader` (грузит локальные веб-ассеты из `android/app/src/main/assets/web/` по виртуальному origin `https://appassets.androidplatform.net/assets/web/index.html`)
- **Сеть:** `OkHttpClient` (connection pool + `sendMessage` / `sendPhoto` multipart)
- **Ключ подписи релизов:** `android/app/release.p12` / `release.jks` (восстанавливается в CI из Base64)

---

## 3. Структура ключевых файлов

```text
├── package.json                     # Версия (1.5.0), зависимости, скрипты
├── server.ts                        # Express API (/api/version, /api/forward, /api/settings, /api/rules, /api/logs, /api/telegram/*, /api/avatar/*, генератор ZIP)
├── CHANGELOG.md                     # История изменений (используется GitHub Actions для Release Notes!)
├── README.md                        # Документация проекта (EN / RU)
├── .github/workflows/build-apk.yml  # CI/CD сборки APK и публикации GitHub Release
├── public/                          # Иконки (icon.png, icon.svg, bot-avatar.jpg)
│
├── src/
│   ├── App.tsx                      # Корневой компонент, вкладки, синхронизация с AndroidBridge и /api/*
│   ├── types/index.ts               # Типы (ForwardingSettings, AppFilterRule, ForwardedMessageLog, AndroidNativeBridge)
│   ├── data/predefinedApps.ts       # DEFAULT_SETTINGS (PREDEFINED_APPS пуст — список берется только с устройства)
│   ├── services/
│   │   ├── storage.ts               # localStorage + sync на /api/* и AndroidBridge.syncAppRules
│   │   └── telegram.ts              # Клиентская работа с Telegram Bot API (для веб-режима и теста)
│   ├── utils/
│   │   ├── appScanner.ts            # Синхронизация установленных приложений с AndroidBridge.getInstalledApps()
│   │   ├── filterEngine.ts          # Логика фильтрации, извлечения OTP, маскирования карт и рендера шаблонов (JS)
│   │   ├── i18n.ts                  # Словарь переводов RU/EN
│   │   └── version.ts               # CURRENT_VERSION = '1.3.1', проверка обновлений через GitHub Releases API + fallback /api/version
│   └── components/
│       ├── Header.tsx               # Верхняя панель, кнопка меню, бейдж доступного обновления, статус Telegram
│       ├── SidebarDrawer.tsx        # Выдвижное боковое меню (вкладки, тест Telegram, отображение версии)
│       ├── DashboardTab.tsx         # «Главная»: компактный тумблер сервиса, тумблеры SMS/Push, счетчики, лента последних событий, баннеры разрешений Android
│       ├── AppFiltersTab.tsx        # Фильтры приложений (сканируются с устройства через AndroidBridge)
│       ├── FilterEditModal.tsx      # Модалка настройки правила для конкретного приложения
│       ├── TelegramSettingsTab.tsx  # Токен бота, Chat ID, автоопределение, API endpoint, Webhook, настройка аватарки/шапки бота
│       ├── TemplateEditorTab.tsx    # Конструктор шаблонов SMS / Push (включая тумблер «Прикреплять картинку / фото из Push» и превью)
│       ├── TelegramMessageBubble.tsx# Превью сообщения в стиле Telegram
│       ├── LogsTab.tsx              # Журнал пересылки с поиском, фильтрами и автообновлением каждые 4 сек
│       ├── SettingsTab.tsx          # Настройки фоновой работы, батареи, языка, темы, экспорта/импорта бэкапа
│       └── UpdateModal.tsx          # Модальное окно обновления и скачивания/установки APK прямо из приложения
│
└── android/app/src/main/
    ├── AndroidManifest.xml          # Разрешения (RECEIVE_SMS, READ_SMS, BIND_NOTIFICATION_LISTENER_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, REQUEST_INSTALL_PACKAGES, QUERY_ALL_PACKAGES)
    ├── assets/web/                  # Скомпилированный frontend (`dist/*`), упакованный внутрь APK
    └── java/ru/pushtoweb/app/
        ├── Config.kt                # Константы (APP_WEB_URL, TELEGRAM_*, WEBHOOK_URL, APP_VERSION_NAME = "1.3.1")
        ├── MainActivity.kt          # WebView + WebViewAssetLoader, загрузка/установка APK, FilePicker бэкапа
        ├── AndroidBridge.kt         # @JavascriptInterface мост между React-UI и Android
        ├── ForwarderForegroundService.kt # Постоянный Foreground Service (уведомление в шторке)
        ├── NotificationForwarderService.kt # NotificationListenerService (перехват Push + фильтрация + картинки + оператор)
        ├── NotificationDeduplicator.kt # Извлечение только новых сообщений (delta) из сгруппированных уведомлений
        ├── SmsBroadcastReceiver.kt  # BroadcastReceiver для SMS_RECEIVED (priority=999)
        ├── SmsAssembler.kt          # Склейка multipart SMS с debounce 1.2 сек перед отправкой
        ├── RecentMessageCache.kt    # Кэш на 60 сек для исключения дублей (SMS vs пуш приложения «Сообщения»)
        ├── TelegramSender.kt        # Отправка HTTP POST (Webhook + Telegram sendMessage/sendPhoto) + запись логов в SharedPreferences
        └── BootReceiver.kt          # Автозапуск сервиса после перезагрузки устройства (BOOT_COMPLETED)
```

---

## 4. Архитектура и потоки данных

У приложения есть **два режима работы UI**:
1. **Внутри Android APK (основной):** React-интерфейс работает оффлайн из `assets/web/` и общается с нативным Kotlin через `window.AndroidBridge`. При этом фоновый перехват работает полностью автономно даже при закрытом UI/WebView.
2. **Веб-браузер + Express-сервер (`server.ts`):** Для локального превью/разработки или приема внешних HTTP-вебхуков от MacroDroid/Tasker (`POST /api/forward?key=...`).

### Цепочка пересылки на Android:
1. **SMS:**
   `SmsBroadcastReceiver` (проверяет `key_service_running` и `key_sms_enabled`)
   → `SmsAssembler` (собирает сегменты длинных SMS, ждет 1.2 сек)
   → `RecentMessageCache.recordSentSms(...)`
   → `TelegramSender.forwardPayloadSync(context, type="sms", ...)`
   → при успехе сохраняет лог в `SharedPreferences("pushtoweb_logs")`.
2. **Push-уведомления:**
   `NotificationForwarderService.onNotificationPosted`
   → отсекает системные/ongoing/foreground-уведомления
   → проверяет `key_service_running`, `key_push_enabled` и JSON-правила из `pushtoweb_rules`
   → проверяет `key_attach_push_photos` (извлекает `EXTRA_PICTURE` или `EXTRA_LARGE_ICON`)
   → `NotificationDeduplicator.processNotification(sbn)` (берет только новые строки)
   → `RecentMessageCache.isDuplicateOfRecentSms(...)` (не дублирует SMS из приложения «Сообщения»)
   → считывает имя оператора через `TelephonyManager.networkOperatorName`
   → `TelegramSender.forwardPayload(context, type="notification", ...)`
   → при успехе сохраняет лог в `SharedPreferences("pushtoweb_logs")`.

### Хранение данных (SharedPreferences на Android и localStorage в Web):
- **Android `SharedPreferences`:**
  - `"forwarder_service_prefs"`: `key_service_running` (Boolean), `key_sms_enabled` (Boolean), `key_push_enabled` (Boolean), `key_show_notif_when_stopped` (Boolean), `key_attach_push_photos` (Boolean, default `true`).
  - `"pushtoweb_config"`: `bot_token`, `chat_id`, `api_endpoint`, `webhook_url`.
  - `"pushtoweb_rules"`: `key_app_rules_json` (JSON-массив `AppFilterRule[]`).
  - `"pushtoweb_logs"`: `key_logs_json` (JSON-массив до 200 записей `ForwardedMessageLog[]`).
- **Web `localStorage` (`src/services/storage.ts`):**
  - `smsf_settings_v1`, `smsf_rules_v1`, `smsf_logs_v1`
  - `pushtoweb_theme_mode`, `pushtoweb_lang_mode`

### Методы `window.AndroidBridge` (`AndroidBridge.kt` & `src/types/index.ts`):
- Статус и права: `isNativeApp()`, `isServiceRunning()`, `isNotificationAccessGranted()`, `isSmsPermissionGranted()`, `isBatteryOptimizationIgnored()`, `requestSmsPermissions()`, `requestNotificationAccess()`, `requestBatteryOptimizationExemption()`, `openAppSettings()`
- Управление сервисом: `toggleService(bool)`, `toggleSms(bool)`, `togglePush(bool)`, `updateServiceStatus(running, sms, push, showNotif)`
- Конфиги и правила: `saveTelegramConfig(token, chatId, endpoint, webhook)`, `getTelegramConfig()`, `savePushConfig(attachPushPhotos)`, `syncAppRules(rulesJson)`, `getInstalledApps()`, `sendTestTelegram()`
- Логи и бэкапы: `getForwardedLogs()`, `recordForwardedLog(logJson)`, `clearForwardedLogs()`, `saveBackupJson(jsonContent, fileName)`
- Версия и обновления: `getAppVersionName()`, `openExternalUrl(url)`, `downloadAndInstallApk(apkUrl, fileName)`, `cancelApkDownload()`, `deleteDownloadedApk()`

---

## 5. Важные правила и нюансы при доработке

1. **ОБЯЗАТЕЛЬНАЯ СИНХРОНИЗАЦИЯ WEB → ANDROID ASSETS:**
   APK загружает React-приложение из папки `android/app/src/main/assets/web/`.
   После **любых** изменений в `src/` нужно пересобрать фронтенд и скопировать `dist/` в `android/app/src/main/assets/web/`:
   ```bash
   npm run build && cp -r dist/. android/app/src/main/assets/web/
   ```
   *(В GitHub Actions это выполняется автоматически при сборке APK, но в локальном репозитории их также нужно держать синхронизированными).*

2. **Где нужно менять номер версии при релизе:**
   При повышении версии (например, до `1.3.2` или `1.4.0`) необходимо обновить **все 6 мест**:
   - `package.json` → `"version"`
   - `src/utils/version.ts` → `CURRENT_VERSION`
   - `android/app/src/main/java/ru/pushtoweb/app/Config.kt` → `APP_VERSION_NAME`
   - `android/app/build.gradle.kts` → fallback в `parsedVersionName`
   - `server.ts` → `/api/version` (`version`, `latestVersion`, `releaseNotes`) и `APP_VERSION_NAME` внутри ZIP-экспорта (строка ~699)
   - `CHANGELOG.md` → добавить секцию `## [vX.Y.Z] - YYYY-MM-DD` сверху (ее парсит Python-скрипт в `.github/workflows/build-apk.yml` для описания релиза на GitHub!).

3. **Как CI/CD определяет версию при сборке (`.github/workflows/build-apk.yml`):**
   - При ручном запуске (`workflow_dispatch`) берется `inputs.version`.
   - При пуше тега `v*` берется имя тега без `v`.
   - При обычном пуше в `main`/`master` берется `major.minor` из `android/app/build.gradle.kts` и подставляется `github.run_number` как patch (`major.minor.<run_number>`). Поэтому для точной версии релиза лучше пушить тег `v1.3.1` или запускать `workflow_dispatch`.

4. **Разница между форматированием в Web-шаблонах и нативном `TelegramSender.kt`:**
   - В интерфейсе (`TemplateEditorTab.tsx`) и в `server.ts` (`filterEngine.ts`) сообщения форматируются по настраиваемым шаблонам (`smsTemplate`, `pushTemplate`, `showOperator`, `showTimestamp`, `maskSensitiveDigits`).
   - В нативном Android (`TelegramSender.kt`) текст сообщения сейчас собирается напрямую через `buildString { ... }` (не парсит `smsTemplate`/`pushTemplate` из `localStorage`, но учитывает `key_attach_push_photos`, `operator`, `title`, `text`).
   - Если понадобится, чтобы нативный Android-сервис полностью соблюдал пользовательские переключатели из `TemplateEditorTab.tsx` (скрытие заголовка/отправителя/оператора/времени, выделение 2FA-кода `<code>...</code>`, маскирование карт), нужно пробросить эти настройки в `SharedPreferences` через новый `@JavascriptInterface` метод и использовать их в `TelegramSender.kt`.

5. **Состояние `TemplateEditorTab.tsx` и `TemplatesTab.tsx`:**
   - В `src/components/` присутствует старый файл `TemplatesTab.tsx` и актуальный `TemplateEditorTab.tsx` (в `App.tsx` используется `TemplateEditorTab`).

---

## 6. Последние выполненные изменения (до `v1.3.1`)

- **v1.2.0:**
  - Обновлен визуальный конструктор шаблонов (`TemplateEditorTab.tsx`), убраны лишние блоки ручного формата 2FA (выделение кода работает по умолчанию в формате `🔑 Код: <code>1234</code>`), добавлен тумблер отключения отправки картинок из Push (`attachPushPhotos` → `AndroidBridge.savePushConfig` → `key_attach_push_photos`).
  - Главный экран (`DashboardTab.tsx`): очищена карточка «Сервис пересылки» от лишних статусных бейджей, первая вкладка переименована в «Главная».
- **v1.3.0:**
  - Реализовано нативное сохранение пересланных логов в `SharedPreferences("pushtoweb_logs")` из `TelegramSender.kt` (передача `context` из `NotificationForwarderService` и `SmsAssembler`).
  - Добавлены методы `getForwardedLogs()`, `recordForwardedLog()`, `clearForwardedLogs()` в `AndroidBridge.kt` и синхронизация с `App.tsx` / `LogsTab.tsx`.
  - Исправлен fallback в `AndroidBridge.getAppVersionName()` (вместо старого `"1.1.0"` используется `Config.APP_VERSION_NAME`).
- **v1.3.1:**
  - В `NotificationForwarderService.kt` добавлено получение имени оператора через `TelephonyManager.networkOperatorName` для передачи в `TelegramSender`.
  - Карточка главного тумблера «Сервис пересылки» в `DashboardTab.tsx` сделана компактной (размер и отступы приведены к единому виду с тумблерами SMS и Push).
  - Обновлен `CHANGELOG.md` и пересобраны веб-ассеты в `android/app/src/main/assets/web/`.

---

## 7. Идеи / задачи, которые обсуждались на будущее

- **Дублирование на Email (SMTP):** обсуждалась концепция отправки копии перехваченных SMS и Push на электронную почту параллельно с Telegram (настройка SMTP-сервера, порта, логина и пароля приложения в UI + отправка из нативного сервиса). Пока **не реализовывалось** — пользователь только интересовался, как это будет работать.
- **Синхронизация всех опций шаблонов с нативным `TelegramSender.kt`:** сейчас нативный `TelegramSender.kt` формирует фиксированный HTML-формат и не выделяет 2FA-код в `<code>...</code>` так же, как это делает JS-движок `filterEngine.ts`, а также не учитывает чекбоксы скрытия оператора/времени/отправителя из конструктора шаблонов. Это хороший кандидат для следующего улучшения.

---

## 8. Инструкция для нового ИИ-ассистента

Если пользователь просит внести изменения в приложение:
1. Определи, затрагивает ли задача **Web UI (`src/`)**, **Backend (`server.ts`)** или **Нативный Android (`android/.../*.kt`)** (часто изменения в настройках или шаблонах требуют правки и в React, и в `AndroidBridge.kt` / `TelegramSender.kt`).
2. После правок в `src/` обязательно запускай `npm run lint` (`tsc --noEmit`) и пересобирай веб-ассеты в Android (`npm run build && cp -r dist/. android/app/src/main/assets/web/`).
3. Если готовится релиз — обновляй версию во всех 6 местах (см. раздел 5.2) и дописывай актуальный раздел в `CHANGELOG.md`.
