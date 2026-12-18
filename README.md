# PushToWeb

PushToWeb forwards SMS messages and app notifications from an Android phone to Telegram. You can also send a copy by email over SMTP, filter out marketing messages, and pull verification codes out of the message text.

There are two parts. The Android app reads incoming SMS and notifications and can send them on its own. The Node.js server serves the same web panel in a browser and accepts webhook posts from other automation apps.

## Requirements

- Android 8.0 or newer
- Node.js 20.19+ and npm, only if you want to run the server yourself
- A Telegram bot token from [@BotFather](https://t.me/BotFather) and a chat, group, or channel ID

## What it does

- Forwards SMS and app notifications to Telegram. SMS and push forwarding can be switched on and off separately.
- Sends to Telegram, email over SMTP, or both. If both channels are off, nothing is delivered.
- Filters apps with a whitelist or blacklist. Messages can also be filtered by keywords, regular expressions, sender, and SIM slot. The "2FA / OTP only" mode forwards messages that contain a verification code. Ongoing notifications such as music, downloads, and foreground services are ignored by default.
- Extracts 4–8 digit codes and wraps them in `<code>` tags so they can be copied with one tap.
- Masks 16-digit bank card numbers when that option is enabled.
- Shows the carrier name and time in the message. Message templates can be changed in the Message Templates tab.
- Keeps a log of forwarded, blocked, and failed messages. You can search it and retry delivery to Telegram or SMTP separately.
- Supports an HTTP or SOCKS5 proxy for Telegram Bot API requests.
- Has a backup export and import in JSON. Secrets are only included if you tick the box.
- The interface is available in Russian, English, Spanish, German, French, Portuguese (Brazil), Turkish, and Simplified Chinese.
- The bot profile card sets the bot's avatar, description, and name from your Telegram username (`@name` becomes `namepush`). This runs only when you press the button.

## Settings that matter

You need the bot token and the chat ID before Telegram delivery can work. Open the bot in Telegram and press START first, otherwise Telegram returns `Bad Request: chat not found`.

To forward notifications from other apps, grant notification access and allow PushToWeb to run in the background. On Xiaomi, Samsung, and other phones with aggressive battery management, also disable battery optimization for the app.

If you expose the web panel to a network you do not fully trust, set `PANEL_PASSWORD`. Requests to `/api/forward` are checked against the gateway API key.

## Quick start

1. Create a bot with [@BotFather](https://t.me/BotFather), copy the token, open the bot in Telegram, and press START.
2. Find your Chat ID. You can ask [@userinfobot](https://t.me/userinfobot), or add the bot to a group or channel and use the ID of that chat.
3. Open the Telegram & Gateway tab, paste the bot token and Chat ID, and save. The default API endpoint is `https://api.telegram.org`. Send a test message to confirm delivery.
4. Install the Android app, grant SMS and notification permissions, and disable battery optimization.
5. In App Filters, choose the apps whose notifications should be forwarded. Then send another test from the dashboard or the relevant app.
6. Optionally, open the SMTP / Email tab, fill in the server details and recipient, enable the channel, and send a test email.

## Webhook API

You can post messages to the server from MacroDroid, Tasker, or a script.

**Endpoint:** `POST /api/forward?key=<gatewayApiKey>`

**Headers:** `Content-Type: application/json`

```json
{
  "type": "sms",
  "sender": "900",
  "text": "Card *4276: Purchase 1,250 RUB at SUPERMARKET. Balance: 14,200 RUB. Code: 7491",
  "appName": "SberBank",
  "packageName": "ru.sberbankmobile",
  "title": "Payment Authorization",
  "simSlot": 1,
  "operator": "MTS",
  "isOngoing": false
}
```

A successful request returns the Telegram message ID and the log record ID:

```json
{
  "success": true,
  "forwarded": true,
  "telegramMessageId": 1428,
  "logId": "log_1728562300000_a1b2c"
}
```

## Run the server locally

```bash
git clone https://github.com/vegych/Pushtoweb.git
cd Pushtoweb
npm install
npm run dev
```

The server starts at `http://localhost:3000`. For a production build, run `npm run build` and then `npm start`. The available environment variables are listed in `.env.example`: `HOST`, `PORT`, `NODE_ENV`, and `PANEL_PASSWORD`.

## Build the Android app

The Android project lives in `android/`. Open it in Android Studio, or run the Gradle wrapper with JDK 17:

```bash
cd android
./gradlew assembleRelease
```

Release signing is configured through environment variables or Gradle properties (`PUSHTOWEB_KEYSTORE`, `PUSHTOWEB_KEYSTORE_PASSWORD`, `PUSHTOWEB_KEY_ALIAS`, `PUSHTOWEB_KEY_PASSWORD`). The keystore itself is not part of the repository. GitHub Actions builds a signed APK on tags and publishes it to Releases when the signing secrets are set.

## Privacy

PushToWeb sends no analytics or telemetry. Bot tokens, chat IDs, filter rules, and logs stay on your device or on the server you run. Backups can contain the bot token, chat ID, and gateway API key; keep those files private.

## License

MIT
---

# PushToWeb — документация на русском

PushToWeb пересылает входящие SMS и уведомления приложений Android в Telegram. Копию сообщения можно отправлять на email через SMTP, рекламные уведомления отсекать фильтрами, а коды подтверждения вытаскивать из текста.

Проект состоит из двух частей. Android-приложение читает входящие SMS и уведомления и может отправлять их само. Сервер на Node.js отдаёт ту же веб-панель в браузере и принимает вебхуки от MacroDroid, Tasker и других автоматизаций.

## Что нужно

- Android 8.0 или новее
- Node.js 20.19+ и npm, если запускаете сервер сами
- Токен бота от [@BotFather](https://t.me/BotFather) и ID чата, группы или канала

## Что умеет

- Пересылает SMS и уведомления приложений в Telegram. Пересылку SMS и push можно включать отдельно.
- Отправляет в Telegram, на email через SMTP или в оба канала сразу. Если оба канала выключены, сообщения никуда не уходят.
- Фильтрует приложения по белому или чёрному списку. Есть фильтры по ключевым словам, регулярным выражениям, отправителю и слоту SIM. Режим «Только 2FA / OTP» пропускает сообщения с кодом подтверждения. Постоянные уведомления (музыка, загрузки, foreground-сервисы) по умолчанию игнорируются.
- Находит коды из 4–8 цифр и оборачивает их в тег `<code>`, чтобы код можно было скопировать одним нажатием.
- Маскирует 16-значные номера банковских карт, если включить эту опцию.
- Показывает в сообщении оператора связи и время. Шаблоны сообщений меняются во вкладке «Шаблоны сообщений».
- Ведёт журнал пересланных, заблокированных и ошибочных сообщений. В нём есть поиск и отдельная повторная отправка в Telegram и SMTP.
- Поддерживает HTTP- и SOCKS5-прокси для запросов к Telegram Bot API.
- Сохраняет и восстанавливает настройки в JSON. Секреты попадают в файл только при включённом флажке.
- Интерфейс переведён на русский, английский, испанский, немецкий, французский, португальский (Бразилия), турецкий и упрощённый китайский.
- Карточка профиля бота ставит аватарку, описание и имя из вашего Telegram-username (`@name` превращается в `namepush`). Это происходит только по нажатию кнопки.

## Что важно знать

Для доставки в Telegram нужны токен бота и Chat ID. Сначала откройте бота в Telegram и нажмите START, иначе Telegram вернёт `Bad Request: chat not found`.

Чтобы пересылать уведомления других приложений, выдайте доступ к уведомлениям и разрешите PushToWeb работать в фоне. На Xiaomi, Samsung и других телефонах с жёстким управлением батареей отключите для приложения оптимизацию батареи.

Если панель доступна из недоверенной сети, задайте `PANEL_PASSWORD`. Запросы к `/api/forward` проверяются по API-ключу шлюза.

## Быстрый старт

1. Создайте бота через [@BotFather](https://t.me/BotFather), скопируйте токен, откройте бота в Telegram и нажмите START.
2. Узнайте Chat ID. Можно написать [@userinfobot](https://t.me/userinfobot) или добавить бота в группу либо канал и взять ID этого чата.
3. Откройте вкладку «Телеграм и шлюз», вставьте токен и Chat ID и сохраните. Адрес API по умолчанию: `https://api.telegram.org`. Отправьте тестовое сообщение.
4. Установите APK, выдайте разрешения на SMS и уведомления, отключите оптимизацию батареи.
5. Во вкладке «Фильтр приложений» выберите приложения, уведомления которых нужно пересылать. После этого отправьте ещё один тест из приложения или из нужного мессенджера.
6. При желании откройте вкладку «SMTP / Email», заполните сервер, получателя, включите канал и отправьте тестовое письмо.

## Webhook API

Сообщения на сервер можно отправлять из MacroDroid, Tasker или скрипта.

**Адрес:** `POST /api/forward?key=<gatewayApiKey>`

**Заголовок:** `Content-Type: application/json`

```json
{
  "type": "sms",
  "sender": "900",
  "text": "Карта *4276: Покупка 1 250 RUB в SUPERMARKET. Баланс: 14 200 RUB. Код: 7491",
  "appName": "СберБанк",
  "packageName": "ru.sberbankmobile",
  "title": "Подтверждение платежа",
  "simSlot": 1,
  "operator": "МТС",
  "isOngoing": false
}
```

При успешной отправке возвращаются ID сообщения в Telegram и ID записи в журнале:

```json
{
  "success": true,
  "forwarded": true,
  "telegramMessageId": 1428,
  "logId": "log_1728562300000_a1b2c"
}
```

## Локальный запуск сервера

```bash
git clone https://github.com/vegych/Pushtoweb.git
cd Pushtoweb
npm install
npm run dev
```

Сервер поднимется на `http://localhost:3000`. Для production-сборки выполните `npm run build`, затем `npm start`. Переменные окружения перечислены в `.env.example`: `HOST`, `PORT`, `NODE_ENV` и `PANEL_PASSWORD`.

## Сборка Android-приложения

Android-проект лежит в папке `android/`. Его можно открыть в Android Studio или собрать через Gradle с JDK 17:

```bash
cd android
./gradlew assembleRelease
```

Подпись релиза настраивается через переменные окружения или свойства Gradle (`PUSHTOWEB_KEYSTORE`, `PUSHTOWEB_KEYSTORE_PASSWORD`, `PUSHTOWEB_KEY_ALIAS`, `PUSHTOWEB_KEY_PASSWORD`). Хранилище ключей в репозиторий не входит. GitHub Actions собирает подписанный APK по тегам и публикует его в Releases, если секреты подписи заданы.

## Приватность

PushToWeb не отправляет аналитику и телеметрию. Токены ботов, Chat ID, правила фильтрации и журналы остаются на устройстве или на вашем сервере. В резервной копии могут оказаться токен бота, Chat ID и API-ключ, поэтому не делитесь такими файлами.

## Лицензия

MIT
