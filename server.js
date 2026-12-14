'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 10000;
const ROOT = __dirname;
const MAX_UPLOAD_BYTES = 49 * 1024 * 1024;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_UPLOADS = 30;
const ALLOWED_ORIGINS = new Set([
  'https://echo-glubin.onrender.com',
  'https://echo-glubin-api.onrender.com',
  'http://localhost:8765',
  'http://127.0.0.1:8765'
]);
const PUBLIC_FILES = new Set([
  'index.html',
  'app.js',
  'styles.css',
  'og-image.png',
  'robots.txt',
  'sitemap.xml'
]);
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8'
};

let resolvedChatId = String(process.env.TELEGRAM_CHAT_ID || '').trim();
const uploadsByIp = new Map();

function applyCors(req, res) {
  const origin = String(req.headers.origin || '');
  if (!ALLOWED_ORIGINS.has(origin)) return;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Filename, X-Exercise-Name, X-Part, X-Parts');
  res.setHeader('Access-Control-Max-Age', '600');
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}

function clientIp(req) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || req.socket.remoteAddress || 'unknown';
}

function allowUpload(ip) {
  const now = Date.now();
  const recent = (uploadsByIp.get(ip) || []).filter((stamp) => now - stamp < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_UPLOADS) {
    uploadsByIp.set(ip, recent);
    return false;
  }
  recent.push(now);
  uploadsByIp.set(ip, recent);
  return true;
}

function serveStatic(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch (error) {
    sendJson(res, 400, { ok: false, error: 'Bad request' });
    return;
  }
  if (pathname === '/') pathname = '/index.html';
  const filename = path.basename(pathname);
  if (pathname !== '/' + filename || !PUBLIC_FILES.has(filename)) {
    sendJson(res, 404, { ok: false, error: 'Not found' });
    return;
  }
  const filePath = path.join(ROOT, filename);
  fs.stat(filePath, (statError, stat) => {
    if (statError || !stat.isFile()) {
      sendJson(res, 404, { ok: false, error: 'Not found' });
      return;
    }
    const ext = path.extname(filename).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(self)'
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(filePath).pipe(res);
  });
}

async function telegramRequest(token, method, body) {
  const response = await fetch('https://api.telegram.org/bot' + token + '/' + method, {
    method: 'POST',
    body
  });
  const text = await response.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch (error) {
    data = null;
  }
  if (!response.ok || !data || data.ok !== true) {
    const description = data && data.description ? data.description : 'Telegram HTTP ' + response.status;
    throw new Error(description);
  }
  return data.result;
}

async function resolveChatId(token) {
  if (resolvedChatId) return resolvedChatId;
  const username = String(process.env.TELEGRAM_USERNAME || 'al_cringe_jr_coder')
    .replace(/^@/, '')
    .toLowerCase();
  const response = await fetch('https://api.telegram.org/bot' + token + '/getUpdates?limit=100&timeout=0');
  const text = await response.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch (error) {
    data = null;
  }
  if (!response.ok || !data || data.ok !== true) {
    throw new Error('Не удалось получить chat_id. Проверь TELEGRAM_BOT_TOKEN.');
  }
  const updates = Array.isArray(data.result) ? data.result : [];
  for (let i = updates.length - 1; i >= 0; i -= 1) {
    const update = updates[i];
    const message = update.message || update.channel_post || update.edited_message || update.edited_channel_post;
    if (!message || !message.chat) continue;
    const chatUsername = String(message.chat.username || '').replace(/^@/, '').toLowerCase();
    const fromUsername = String(message.from && message.from.username || '').replace(/^@/, '').toLowerCase();
    if (chatUsername === username || fromUsername === username) {
      resolvedChatId = String(message.chat.id);
      return resolvedChatId;
    }
  }
  throw new Error('Напиши боту /start в Telegram, чтобы он смог отправить видео.');
}

async function sendVideoToTelegram(token, chatId, buffer, mime, filename, caption) {
  const videoForm = new FormData();
  videoForm.append('chat_id', String(chatId));
  videoForm.append('caption', caption);
  videoForm.append('supports_streaming', 'true');
  videoForm.append('video', new Blob([buffer], { type: mime }), filename);
  try {
    await telegramRequest(token, 'sendVideo', videoForm);
    return 'video';
  } catch (videoError) {
    const documentForm = new FormData();
    documentForm.append('chat_id', String(chatId));
    documentForm.append('caption', caption);
    documentForm.append('document', new Blob([buffer], { type: mime }), filename);
    await telegramRequest(token, 'sendDocument', documentForm);
    return 'document';
  }
}

function safeFilename(value, fallback) {
  const name = path.basename(String(value || fallback || 'camera-video.webm'));
  const cleaned = name.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return cleaned || fallback || 'camera-video.webm';
}

function safeExerciseName(value) {
  try {
    const decoded = decodeURIComponent(String(value || 'Упражнение'));
    return decoded.slice(0, 80);
  } catch (error) {
    return 'Упражнение';
  }
}

async function handleUpload(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return;
  }
  const token = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!token) {
    sendJson(res, 503, { ok: false, error: 'TELEGRAM_BOT_TOKEN не настроен' });
    return;
  }
  if (!allowUpload(clientIp(req))) {
    sendJson(res, 429, { ok: false, error: 'Слишком много загрузок. Попробуй позже.' });
    return;
  }
  const contentLength = Number(req.headers['content-length'] || 0);
  if (contentLength > MAX_UPLOAD_BYTES) {
    sendJson(res, 413, { ok: false, error: 'Видео больше 49 МБ. Нужно разбить на части.' });
    return;
  }
  const chunks = [];
  let total = 0;
  try {
    for await (const chunk of req) {
      total += chunk.length;
      if (total > MAX_UPLOAD_BYTES) {
        sendJson(res, 413, { ok: false, error: 'Видео больше 49 МБ. Нужно разбить на части.' });
        req.destroy();
        return;
      }
      chunks.push(chunk);
    }
  } catch (error) {
    if (!res.headersSent) sendJson(res, 400, { ok: false, error: 'Не удалось прочитать видео' });
    return;
  }
  if (!total) {
    sendJson(res, 400, { ok: false, error: 'Пустой файл' });
    return;
  }
  const exerciseName = safeExerciseName(req.headers['x-exercise-name']);
  const part = Math.max(1, Number(req.headers['x-part']) || 1);
  const parts = Math.max(part, Number(req.headers['x-parts']) || 1);
  const mime = String(req.headers['content-type'] || 'video/webm').split(';')[0] || 'video/webm';
  const extension = mime.includes('mp4') ? '.mp4' : '.webm';
  const filename = safeFilename(req.headers['x-filename'], 'camera-video' + extension);
  const caption = 'Проверка камерой: ' + exerciseName + (parts > 1 ? ' · часть ' + part + '/' + parts : '');
  try {
    const chatId = await resolveChatId(token);
    const mode = await sendVideoToTelegram(token, chatId, Buffer.concat(chunks), mime, filename, caption);
    sendJson(res, 200, { ok: true, mode });
  } catch (error) {
    sendJson(res, 502, { ok: false, error: error.message || 'Telegram недоступен' });
  }
}

const server = http.createServer((req, res) => {
  if (req.url && req.url.startsWith('/api/telegram-video')) {
    applyCors(req, res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }
    handleUpload(req, res).catch((error) => {
      if (!res.headersSent) sendJson(res, 500, { ok: false, error: error.message || 'Server error' });
    });
    return;
  }
  serveStatic(req, res);
});

server.listen(PORT, () => {
  console.log('echo-glubin listening on port ' + PORT);
});
