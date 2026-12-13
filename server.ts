import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs';
import os from 'os';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { PREDEFINED_APPS, DEFAULT_SETTINGS } from './src/data/predefinedApps.js';
import { evaluateMessage } from './src/utils/filterEngine.js';
import { formatTelegramMessage } from './src/utils/filterEngine.js';
import { sendTelegramMessage, testBotToken, detectRecentChat, setBotMetadata, setBotProfilePhoto } from './src/services/telegram.js';
import { getBotProfileCopy } from './src/utils/botProfile.js';
import { sendSmtpMessage } from './server/smtp.js';
import { execSync } from 'child_process';
import { ForwardedMessageLog, ForwardingSettings, AppFilterRule, IncomingMessagePayload } from './src/types/index.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const APP_VERSION: string = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf-8')).version || '1.3.1';
  } catch {
    return '1.3.1';
  }
})();

const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT) || 3000;
const PANEL_PASSWORD = (process.env.PANEL_PASSWORD || '').trim();
const AUTH_COOKIE = 'pushtoweb_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 12;
const STATE_DIR = path.join(__dirname, 'data');
const STATE_FILE = path.join(STATE_DIR, 'state.json');
const sessions = new Map<string, number>();
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const forwardAttempts = new Map<string, { count: number; resetAt: number }>();

interface PersistedState {
  settings?: ForwardingSettings;
  rules?: AppFilterRule[];
  logs?: ForwardedMessageLog[];
}

function loadState(): PersistedState {
  try {
    if (!fs.existsSync(STATE_FILE)) return {};
    const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (error) {
    console.error('Failed to read persisted state:', error);
    return {};
  }
}

function persistState(): void {
  try {
    fs.mkdirSync(STATE_DIR, { recursive: true });
    const payload: PersistedState = {
      settings: serverSettings,
      rules: serverRules,
      logs: serverLogs.slice(0, 200),
    };
    const tmp = `${STATE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), { encoding: 'utf-8', mode: 0o600 });
    fs.renameSync(tmp, STATE_FILE);
  } catch (error) {
    console.error('Failed to persist state:', error);
  }
}

const persisted = loadState();

function createGatewayKey(): string {
  return `smsf_${crypto.randomBytes(18).toString('base64url')}`;
}

let serverSettings: ForwardingSettings = {
  ...DEFAULT_SETTINGS,
  ...(persisted.settings || {}),
  gatewayApiKey: persisted.settings?.gatewayApiKey || createGatewayKey(),
};
let serverRules: AppFilterRule[] = Array.isArray(persisted.rules) ? persisted.rules : [...PREDEFINED_APPS];
let serverLogs: ForwardedMessageLog[] = Array.isArray(persisted.logs) ? persisted.logs.slice(0, 200) : [];
const recentHashes = new Map<string, number>();

function isLoopback(req: express.Request): boolean {
  const address = req.socket.remoteAddress || '';
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

function parseCookies(req: express.Request): Record<string, string> {
  const header = req.headers.cookie || '';
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) result[key] = decodeURIComponent(value);
  }
  return result;
}

function hasValidSession(req: express.Request): boolean {
  const token = parseCookies(req)[AUTH_COOKIE];
  if (!token) return false;
  const expiresAt = sessions.get(token);
  if (!expiresAt || expiresAt < Date.now()) {
    sessions.delete(token);
    return false;
  }
  return true;
}

function isAuthenticated(req: express.Request): boolean {
  if (!PANEL_PASSWORD) return isLoopback(req);
  return hasValidSession(req);
}

function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction): void {
  if (!isAuthenticated(req)) {
    res.status(401).json({
      success: false,
      error: 'Требуется авторизация в панели. Set PANEL_PASSWORD and sign in.',
      authRequired: true,
    });
    return;
  }

  // SameSite=Strict already blocks most CSRF; also reject cross-site mutating requests.
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const origin = req.headers.origin;
    if (origin) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== req.headers.host) {
          res.status(403).json({ success: false, error: 'Cross-origin request rejected' });
          return;
        }
      } catch {
        res.status(403).json({ success: false, error: 'Invalid Origin header' });
        return;
      }
    }
  }

  next();
}

function consumeRateLimit(
  store: Map<string, { count: number; resetAt: number }>,
  key: string,
  limit: number,
  windowMs: number
): boolean {
  const now = Date.now();
  const entry = store.get(key);
  if (!entry || entry.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  entry.count += 1;
  return entry.count <= limit;
}

function sanitizeSettingsPatch(input: unknown): Partial<ForwardingSettings> {
  if (!input || typeof input !== 'object') return {};
  const allowed = new Set(Object.keys(DEFAULT_SETTINGS));
  const patch: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (allowed.has(key)) patch[key] = value;
  }
  return patch as Partial<ForwardingSettings>;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  // JSON and URL-encoded body parser with generous limit for custom avatar uploads
  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: true, limit: '15mb' }));

  // Security headers. CSP is only enabled for the production build because
  // Vite's dev middleware needs inline/eval helpers.
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (process.env.NODE_ENV === 'production') {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' https://api.telegram.org; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
      );
    }
    next();
  });

  // --- Auth (public) ---
  app.get('/api/auth/status', (req, res) => {
    res.json({
      required: Boolean(PANEL_PASSWORD),
      authenticated: isAuthenticated(req),
      localhost: isLoopback(req),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const ip = req.socket.remoteAddress || 'unknown';
    if (!consumeRateLimit(loginAttempts, ip, 10, 15 * 60 * 1000)) {
      res.status(429).json({ success: false, error: 'Слишком много попыток входа. Повторите позже.' });
      return;
    }
    if (!PANEL_PASSWORD) {
      res.status(400).json({ success: false, error: 'PANEL_PASSWORD не задан на сервере' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const a = Buffer.from(password);
    const b = Buffer.from(PANEL_PASSWORD);
    const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (!ok) {
      res.status(401).json({ success: false, error: 'Неверный пароль' });
      return;
    }
    const token = crypto.randomBytes(32).toString('base64url');
    sessions.set(token, Date.now() + SESSION_TTL_MS);
    res.setHeader(
      'Set-Cookie',
      `${AUTH_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${req.protocol === 'https' ? '; Secure' : ''}`
    );
    res.json({ success: true });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = parseCookies(req)[AUTH_COOKIE];
    if (token) sessions.delete(token);
    res.setHeader('Set-Cookie', `${AUTH_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`);
    res.json({ success: true });
  });

  // Everything below /api (except the public routes) requires a panel session.
  app.use('/api', (req, res, next) => {
    const publicPaths = new Set([
      '/health',
      '/version',
      '/forward',
      '/auth/status',
      '/auth/login',
      '/auth/logout',
      '/telegram/bot-avatar',
    ]);
    if (publicPaths.has(req.path)) {
      next();
      return;
    }
    requireAdmin(req, res, next);
  });

  // --- API Routes ---

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      configured: Boolean(serverSettings.telegramBotToken && serverSettings.telegramChatId),
      logsCount: serverLogs.length,
      timestamp: Date.now(),
    });
  });

  // App version check
  app.get('/api/version', (_req, res) => {
    res.json({
      version: APP_VERSION,
      latestVersion: APP_VERSION,
      downloadUrl: 'https://github.com/vegych/PushToWeb/releases/latest',
      releaseNotes: '• Актуальная версия PushToWeb',
    });
  });

  // Settings sync
  app.get('/api/settings', (_req, res) => {
    res.json(serverSettings);
  });

  app.post('/api/settings', (req, res) => {
    serverSettings = { ...serverSettings, ...sanitizeSettingsPatch(req.body) };
    persistState();
    res.json({ success: true, settings: serverSettings });
  });

  // Rules sync
  app.get('/api/rules', (_req, res) => {
    res.json(serverRules);
  });

  app.post('/api/rules', (req, res) => {
    if (Array.isArray(req.body)) {
      serverRules = req.body;
      persistState();
    }
    res.json({ success: true, count: serverRules.length });
  });

  // Logs
  app.get('/api/logs', (_req, res) => {
    res.json(serverLogs.slice(0, 100));
  });

  app.post('/api/logs/clear', (_req, res) => {
    serverLogs = [];
    persistState();
    res.json({ success: true });
  });

  // Resend a single log entry through a specific channel.
  app.post('/api/logs/resend', async (req, res) => {
    const log = req.body?.log;
    const channel = String(req.body?.channel || '');
    if (!log || (channel !== 'telegram' && channel !== 'smtp')) {
      res.status(400).json({ success: false, error: 'log and channel=telegram|smtp are required' });
      return;
    }

    try {
      if (channel === 'telegram') {
        if (!serverSettings.telegramBotToken || !serverSettings.telegramChatId) {
          res.status(400).json({ success: false, error: 'Telegram не настроен' });
          return;
        }
        const formatted = formatTelegramMessage({
          appDisplayName: log.appName || 'PushToWeb',
          title: log.title || '',
          text: log.text || '',
          sender: log.sender || '',
          otpCode: log.otpCode,
          operator: log.operator,
          simSlot: log.simSlot,
          timestamp: log.timestamp || Date.now(),
          settings: serverSettings,
          isSms: log.type === 'sms',
        });
        const result = await sendTelegramMessage(
          serverSettings.telegramBotToken,
          serverSettings.telegramChatId,
          formatted,
          false,
          serverSettings.telegramApiEndpoint || 'https://api.telegram.org'
        );
        res.status(result.success ? 200 : 400).json(result);
        return;
      }

      if (!serverSettings.smtpHost || !serverSettings.smtpTo) {
        res.status(400).json({ success: false, error: 'SMTP не настроен' });
        return;
      }
      const escapeHtml = (value: string) =>
        value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const result = await sendSmtpMessage(
        serverSettings,
        `${serverSettings.smtpSubjectPrefix || 'PushToWeb'} · ${log.appName || 'Message'}`,
        `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5">${escapeHtml(log.text || '')}</div>`
      );
      res.status(result.success ? 200 : 400).json(result);
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Resend failed',
      });
    }
  });

  // Apps Sync endpoint: device can send full package list
  app.post('/api/apps/sync', (req, res) => {
    const incomingApps = req.body.apps;
    if (Array.isArray(incomingApps)) {
      const existingMap = new Map(serverRules.map((r) => [r.packageName.toLowerCase(), r]));
      for (const item of incomingApps) {
        if (!item.packageName) continue;
        const pkgLower = item.packageName.toLowerCase();
        if (existingMap.has(pkgLower)) {
          const rule = existingMap.get(pkgLower)!;
          rule.installedOnDevice = true;
          if (item.name && rule.name.includes('.')) rule.name = item.name;
        } else {
          const newRule: AppFilterRule = {
            id: 'dev_' + Math.random().toString(36).substring(2, 9),
            name: item.name || item.packageName,
            packageName: item.packageName,
            category: item.category || 'custom',
            enabled: item.enabled ?? false,
            filterMode: 'all',
            keywords: [],
            excludeKeywords: [],
            extractOtp: true,
            silent: false,
            discoveredFromDevice: true,
            installedOnDevice: true,
          };
          serverRules.push(newRule);
          existingMap.set(pkgLower, newRule);
        }
      }
    }
    res.json({ success: true, total: serverRules.length });
    persistState();
  });

  // Telegram bot test
  app.post('/api/telegram/test', async (req, res) => {
    const token = req.body.token || serverSettings.telegramBotToken;
    const chatId = req.body.chatId || serverSettings.telegramChatId;
    const endpoint = req.body.apiEndpoint || serverSettings.telegramApiEndpoint || 'https://api.telegram.org';
    const text = req.body.text || '🔔 <b>PushToWeb test notification</b>\n\nBot and forwarding are configured correctly. You will receive messages in this chat.';

    const tokenRes = await testBotToken(token, endpoint);
    if (!tokenRes.success) {
      res.status(400).json(tokenRes);
      return;
    }

    if (!chatId) {
      res.json({ success: true, bot: tokenRes.bot, warning: 'Chat ID не указан для тестового сообщения' });
      return;
    }

    const sendRes = await sendTelegramMessage(token, chatId, text, false, endpoint);
    res.json({
      success: sendRes.success,
      bot: tokenRes.bot,
      messageId: sendRes.messageId,
      error: sendRes.error,
    });
  });

  // Auto-detect chat ID
  app.get('/api/telegram/detect', async (req, res) => {
    const token = (req.query.token as string) || serverSettings.telegramBotToken;
    const endpoint = (req.query.apiEndpoint as string) || serverSettings.telegramApiEndpoint || 'https://api.telegram.org';
    const detectRes = await detectRecentChat(token, endpoint);
    res.json(detectRes);
  });

  // Provide bot avatar JPEG image file
  app.get('/api/telegram/bot-avatar', (_req, res) => {
    const avatarPath = path.join(__dirname, 'public', 'bot-avatar.jpg');
    if (fs.existsSync(avatarPath)) {
      res.setHeader('Content-Type', 'image/jpeg');
      fs.createReadStream(avatarPath).pipe(res);
    } else {
      res.status(404).json({ error: 'Avatar not found' });
    }
  });

  // Setup bot profile: avatar photo
  app.post('/api/telegram/setup-bot', async (req, res) => {
    const token = req.body.token || serverSettings.telegramBotToken;
    const endpoint = req.body.apiEndpoint || serverSettings.telegramApiEndpoint || 'https://api.telegram.org';

    if (!token) {
      res.status(400).json({ success: false, error: 'Токен бота не указан' });
      return;
    }

    // 1. Verify token
    const tokenRes = await testBotToken(token, endpoint);
    if (!tokenRes.success) {
      res.status(400).json({ success: false, error: tokenRes.error });
      return;
    }

    const report: {
      avatar?: boolean;
      name?: boolean;
      description?: boolean;
      shortDescription?: boolean;
      errors: string[];
    } = { errors: [] };

    // 2. Localized name + descriptions. The client passes the language
    // currently selected in the app; the name is derived from the user's
    // Telegram nickname. Nothing here runs automatically on app launch.
    const lang = typeof req.body.lang === 'string' ? req.body.lang : 'ru';
    const copy = getBotProfileCopy(lang as any);
    const botName = typeof req.body.name === 'string' ? req.body.name.trim().slice(0, 64) : '';
    const description = typeof req.body.description === 'string' ? req.body.description : copy.description;
    const shortDescription = typeof req.body.shortDescription === 'string' ? req.body.shortDescription : copy.shortDescription;

    try {
      const metaRes = await setBotMetadata(token, {
        ...(botName ? { name: botName } : {}),
        description,
        shortDescription,
      }, endpoint);
      report.name = metaRes.results.name;
      report.description = metaRes.results.description;
      report.shortDescription = metaRes.results.shortDescription;
      if (metaRes.error) {
        report.errors.push(`Профиль бота: ${metaRes.error}`);
      }
    } catch (err: any) {
      report.errors.push(`Профиль бота: ${err.message}`);
    }

    // 3. Set profile photo (avatar)
    const avatarPath = path.join(__dirname, 'public', 'bot-avatar.jpg');
    if (fs.existsSync(avatarPath)) {
      try {
        const fileBuffer = fs.readFileSync(avatarPath);
        const blob = new Blob([fileBuffer], { type: 'image/jpeg' });
        const photoRes = await setBotProfilePhoto(token, blob, endpoint);
        report.avatar = photoRes.success;
        if (!photoRes.success && photoRes.error) {
          report.errors.push(`Аватарка: ${photoRes.error}`);
        }
      } catch (err: any) {
        report.avatar = false;
        report.errors.push(`Аватарка: ${err.message}`);
      }
    } else {
      report.avatar = false;
      report.errors.push('Файл аватарки не найден на сервере');
    }

    const overallSuccess = Boolean(report.avatar || report.name || report.description || report.shortDescription);
    res.json({
      success: overallSuccess,
      report,
      bot: tokenRes.bot,
    });
  });

  /**
   * Upload custom avatar / app icon
   * Allows the user to upload any generated picture or photo directly
   */
  app.post('/api/avatar/upload', async (req, res) => {
    try {
      const { image } = req.body;
      if (!image || typeof image !== 'string') {
        res.status(400).json({ success: false, error: 'Изображение не передано (Image data missing)' });
        return;
      }

      // Extract base64
      const matches = image.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
      let buffer: Buffer;
      if (matches && matches.length === 3) {
        buffer = Buffer.from(matches[2], 'base64');
      } else {
        buffer = Buffer.from(image, 'base64');
      }

      const tempUploadPath = path.join(os.tmpdir(), `pushtoweb_avatar_${Date.now()}.png`);
      fs.writeFileSync(tempUploadPath, buffer);

      const publicDir = path.join(__dirname, 'public');
      const distDir = path.join(__dirname, 'dist');
      const androidDir = path.join(__dirname, 'android', 'app', 'src', 'main');

      // 1. High quality 640x640 JPEG for Telegram avatar
      execSync(`ffmpeg -y -i "${tempUploadPath}" -vf "scale=640:640:force_original_aspect_ratio=decrease,pad=640:640:(ow-iw)/2:(oh-ih)/2" -q:v 2 "${path.join(publicDir, 'bot-avatar.jpg')}"`);

      // 2. 512x512 PNG for PWA icon
      execSync(`ffmpeg -y -i "${tempUploadPath}" -vf "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2" "${path.join(publicDir, 'icon.png')}"`);

      // 3. SVG embedding the PNG
      const b64 = fs.readFileSync(path.join(publicDir, 'icon.png')).toString('base64');
      const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><image href="data:image/png;base64,${b64}" width="512" height="512"/></svg>`;
      fs.writeFileSync(path.join(publicDir, 'icon.svg'), svgContent, 'utf-8');

      // 4. Copy to dist if dist exists
      if (fs.existsSync(distDir)) {
        fs.copyFileSync(path.join(publicDir, 'bot-avatar.jpg'), path.join(distDir, 'bot-avatar.jpg'));
        fs.copyFileSync(path.join(publicDir, 'icon.png'), path.join(distDir, 'icon.png'));
        fs.writeFileSync(path.join(distDir, 'icon.svg'), svgContent, 'utf-8');
      }

      // 5. Android launcher icons
      const mipmaps = [
        { folder: 'mipmap-mdpi', size: 48 },
        { folder: 'mipmap-hdpi', size: 72 },
        { folder: 'mipmap-xhdpi', size: 96 },
        { folder: 'mipmap-xxhdpi', size: 144 },
        { folder: 'mipmap-xxxhdpi', size: 192 },
      ];

      for (const m of mipmaps) {
        const targetPath = path.join(androidDir, 'res', m.folder, 'ic_launcher.png');
        if (fs.existsSync(path.dirname(targetPath))) {
          execSync(`ffmpeg -y -i "${tempUploadPath}" -vf "scale=${m.size}:${m.size}:force_original_aspect_ratio=decrease,pad=${m.size}:${m.size}:(ow-iw)/2:(oh-ih)/2" "${targetPath}"`);
        }
      }

      const androidWebAvatar = path.join(androidDir, 'assets', 'web', 'bot-avatar.jpg');
      if (fs.existsSync(path.dirname(androidWebAvatar))) {
        fs.copyFileSync(path.join(publicDir, 'bot-avatar.jpg'), androidWebAvatar);
      }

      res.json({ success: true, timestamp: Date.now() });
    } catch (err: any) {
      console.error('Avatar upload error:', err);
      res.status(500).json({ success: false, error: err.message || 'Ошибка обработки изображения' });
    }
  });

  /**
   * Main Webhook Endpoint for mobile devices (MacroDroid, Tasker, custom script)
   * URL: POST /api/forward?key=<gatewayApiKey>
   */
  app.post('/api/forward', async (req, res) => {
    // Device webhooks are intentionally public with the gateway key; allow CORS
    // only for this endpoint so browser-based clients can post messages.
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-API-Key');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }

    const ip = req.socket.remoteAddress || 'unknown';
    if (!consumeRateLimit(forwardAttempts, ip, 240, 60 * 1000)) {
      res.status(429).json({ success: false, error: 'Слишком много сообщений. Повторите позже.' });
      return;
    }

    const providedKey = (req.query.key as string) || req.headers['x-api-key'] || req.body.apiKey;

    // Validate gateway API key if one is set
    if (serverSettings.gatewayApiKey && serverSettings.gatewayApiKey.trim() !== '') {
      const expected = Buffer.from(serverSettings.gatewayApiKey);
      const actual = Buffer.from(String(providedKey || ''));
      const valid = expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
      if (!valid) {
        res.status(401).json({
          success: false,
          error: 'Неверный API ключ шлюза (Invalid Gateway API key)',
        });
        return;
      }
    }

    // Never store the gateway key inside log payloads.
    if (req.body && typeof req.body === 'object' && 'apiKey' in req.body) {
      delete (req.body as Record<string, unknown>).apiKey;
    }

    const payload: IncomingMessagePayload = {
      type: req.body.type || (req.body.sender ? 'sms' : 'notification'),
      packageName: req.body.packageName || req.body.package || req.body.appPackage,
      appName: req.body.appName || req.body.app_name || req.body.app,
      sender: req.body.sender || req.body.from || req.body.contact,
      title: req.body.title || req.body.header || '',
      text: req.body.text || req.body.body || req.body.message || '',
      timestamp: req.body.timestamp ? Number(req.body.timestamp) : Date.now(),
      simSlot: req.body.simSlot ? Number(req.body.simSlot) : req.body.sim ? Number(req.body.sim) : undefined,
      operator: req.body.operator || req.body.simOperator || req.body.carrier || req.body.sim_operator,
      isOngoing: Boolean(req.body.isOngoing || req.body.ongoing),
    };

    if (!payload.text && !payload.title) {
      res.status(400).json({
        success: false,
        error: 'Отсутствует текст сообщения (text or title is required)',
      });
      return;
    }

    // Evaluate message against filters
    const filterRes = evaluateMessage(payload, serverRules, serverSettings, recentHashes);

    // Save hash for duplicate detection if allowed
    const textHash = `${payload.packageName || payload.type}_${payload.sender}_${payload.text}`;
    recentHashes.set(textHash, Date.now());

    // Clean up old hashes (> 5 minutes)
    if (recentHashes.size > 500) {
      const now = Date.now();
      for (const [k, time] of recentHashes.entries()) {
        if (now - time > 300000) recentHashes.delete(k);
      }
    }

    const logEntry: ForwardedMessageLog = {
      id: 'log_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
      timestamp: payload.timestamp || Date.now(),
      type: payload.type || 'notification',
      packageName: payload.packageName || '',
      appName: payload.appName || filterRes.matchedRule?.name || (payload.type === 'sms' ? 'SMS' : 'Уведомление'),
      sender: payload.sender || '',
      title: payload.title || '',
      text: payload.text,
      otpCode: filterRes.otpCode,
      simSlot: payload.simSlot,
      operator: payload.operator || (payload.simSlot === 2 ? serverSettings.sim2OperatorName : serverSettings.sim1OperatorName || 'МТС'),
      status: filterRes.allowed ? 'forwarded' : 'blocked',
      blockedReason: filterRes.allowed ? undefined : filterRes.reason,
      matchedRuleId: filterRes.matchedRule?.id,
      rawPayload: req.body,
    };

    if (!filterRes.allowed) {
      serverLogs.unshift(logEntry);
      if (serverLogs.length > 200) serverLogs.pop();
      persistState();

      res.json({
        success: true,
        forwarded: false,
        reason: filterRes.reason,
        logId: logEntry.id,
      });
      return;
    }

    // Forward to Telegram and/or SMTP
    const telegramConfigured = Boolean(serverSettings.telegramDeliveryEnabled) &&
      Boolean(serverSettings.telegramBotToken && serverSettings.telegramChatId);
    const smtpConfigured = Boolean(serverSettings.smtpEnabled) &&
      Boolean(serverSettings.smtpHost && serverSettings.smtpTo);
    if (!telegramConfigured && !smtpConfigured) {
      logEntry.status = 'error';
      logEntry.errorDetails = !serverSettings.telegramDeliveryEnabled && !serverSettings.smtpEnabled
        ? 'Не выбран ни один канал доставки'
        : 'Не настроены выбранные каналы доставки (Telegram / SMTP)';
      serverLogs.unshift(logEntry);
      if (serverLogs.length > 200) serverLogs.pop();
      persistState();

      res.status(500).json({
        success: false,
        forwarded: false,
        error: logEntry.errorDetails,
        logId: logEntry.id,
      });
      return;
    }

    // Auto-discover package from incoming device message if new
    if (payload.packageName) {
      const exists = serverRules.some(
        (r) => r.packageName.toLowerCase() === payload.packageName!.toLowerCase()
      );
      if (!exists) {
        serverRules.push({
          id: 'dev_' + Math.random().toString(36).substring(2, 9),
          name: payload.appName || payload.packageName,
          packageName: payload.packageName,
          category: payload.type === 'sms' ? 'sms' : 'custom',
          enabled: true,
          filterMode: 'all',
          keywords: [],
          excludeKeywords: [],
          extractOtp: true,
          silent: false,
          discoveredFromDevice: true,
          installedOnDevice: true,
        });
        persistState();
      }
    }

    let telegramMessageId: number | undefined;
    let telegramError: string | undefined;
    if (telegramConfigured) {
      const tgRes = await sendTelegramMessage(
        serverSettings.telegramBotToken,
        serverSettings.telegramChatId,
        filterRes.formattedText,
        filterRes.silent,
        serverSettings.telegramApiEndpoint || 'https://api.telegram.org'
      );
      telegramMessageId = tgRes.messageId;
      telegramError = tgRes.error;
    }

    let smtpError: string | undefined;
    if (smtpConfigured) {
      const appDisplayName = payload.appName || filterRes.matchedRule?.name || (payload.type === 'sms' ? 'SMS' : 'Уведомление');
      const smtpRes = await sendSmtpMessage(
        serverSettings,
        `${serverSettings.smtpSubjectPrefix || 'PushToWeb'} · ${appDisplayName}`,
        filterRes.formattedText
      );
      if (!smtpRes.success) smtpError = smtpRes.error;
    }

    const telegramOk = telegramConfigured && !telegramError;
    const smtpOk = smtpConfigured && !smtpError;
    const delivered = telegramOk || smtpOk;

    logEntry.status = delivered ? 'forwarded' : 'error';
    logEntry.telegramMessageId = telegramMessageId;
    logEntry.deliveredVia = telegramOk && smtpOk
      ? 'both'
      : telegramOk
      ? 'telegram'
      : smtpOk
      ? 'smtp'
      : undefined;
    logEntry.telegramStatus = !serverSettings.telegramDeliveryEnabled
      ? 'disabled'
      : telegramOk
      ? 'sent'
      : 'error';
    logEntry.smtpStatus = !serverSettings.smtpEnabled
      ? 'disabled'
      : smtpOk
      ? 'sent'
      : 'error';
    logEntry.telegramError = telegramConfigured && telegramError ? telegramError : undefined;
    logEntry.smtpError = smtpConfigured && smtpError ? smtpError : undefined;
    if (telegramConfigured && telegramError) {
      logEntry.errorDetails = `Telegram: ${telegramError}`;
    }
    if (smtpConfigured && smtpError) {
      logEntry.errorDetails = `${logEntry.errorDetails ? `${logEntry.errorDetails}; ` : ''}SMTP: ${smtpError}`;
    }
    if (delivered && logEntry.errorDetails) {
      logEntry.status = 'forwarded';
    }

    serverLogs.unshift(logEntry);
    if (serverLogs.length > 200) serverLogs.pop();
    persistState();

    res.json({
      success: delivered,
      forwarded: delivered,
      otpCode: filterRes.otpCode,
      telegramMessageId,
      smtp: smtpConfigured ? { success: smtpOk, error: smtpError } : undefined,
      error: delivered ? logEntry.errorDetails : (telegramError || smtpError),
      logId: logEntry.id,
    });
  });

  // SMTP test endpoint
  app.post('/api/smtp/test', async (req, res) => {
    const settings = { ...serverSettings, ...sanitizeSettingsPatch(req.body) };
    const result = await sendSmtpMessage(
      settings,
      `${settings.smtpSubjectPrefix || 'PushToWeb'} · SMTP test`,
      '<b>PushToWeb SMTP test</b><br>SMTP connection is working.'
    );
    res.status(result.success ? 200 : 400).json(result);
  });

  // MacroDroid ready-to-import configuration file download
  app.get('/api/export/macrodroid', (req, res) => {
    const host = req.get('host') || 'localhost:3000';
    const protocol = req.protocol === 'https' || req.get('x-forwarded-proto') === 'https' ? 'https' : 'http';
    const webhookUrl = `${protocol}://${host}/api/forward?key=${serverSettings.gatewayApiKey}`;

    const macroTemplate = {
      name: "SMS & Push to Telegram Forwarder",
      description: "Автоматическая пересылка СМС и уведомлений в Telegram через шлюз " + host,
      exportedAt: new Date().toISOString(),
      webhookUrl: webhookUrl,
      apiKey: serverSettings.gatewayApiKey,
      instructions: [
        "1. Установите бесплатное приложение MacroDroid из Google Play",
        "2. Создайте макрос с Триггерами: 'Получено SMS' и 'Получено уведомление'",
        "3. Добавьте Действие: 'HTTP-запрос (POST)' на URL: " + webhookUrl,
        "4. В теле запроса выберите JSON и добавьте поля: text, sender, appName, packageName"
      ],
      samplePayload: {
        type: "{trigger_type}",
        packageName: "{package_name}",
        appName: "{app_name}",
        sender: "{sms_from}",
        title: "{notification_title}",
        text: "{sms_body}{notification_text}",
        simSlot: 1,
        operator: "{sim_operator_name}"
      }
    };

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename="sms_forwarder_macrodroid.json"');
    res.send(JSON.stringify(macroTemplate, null, 2));
  });

  // Vite middleware in dev or static files in production
  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`PushToWeb server running on http://${HOST}:${PORT}`);
    if (HOST !== '127.0.0.1' && HOST !== 'localhost' && !PANEL_PASSWORD) {
      console.warn('WARNING: server is reachable from the network without PANEL_PASSWORD. Set PANEL_PASSWORD before exposing it.');
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
});
