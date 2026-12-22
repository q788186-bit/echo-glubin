'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 10000;
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SOCIAL_FILE = path.join(DATA_DIR, 'social.json');
const STORE_REPO = process.env.STORE_REPO || 'q788186-bit/echo-glubin';
const STORE_BRANCH = process.env.STORE_BRANCH || 'runtime-data';
const STORE_TOKEN = String(process.env.STORE_TOKEN || '').trim();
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
  '.xml': 'application/xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

let resolvedChatId = String(process.env.TELEGRAM_CHAT_ID || '').trim();
const onlineMap = new Map();
const ONLINE_WINDOW_MS = 120000;
const uploadsByIp = new Map();

function applyCors(req, res) {
  const origin = String(req.headers.origin || '');
  if (!ALLOWED_ORIGINS.has(origin)) return;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Filename, X-Exercise-Name, X-Part, X-Parts, X-Username, X-Session');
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
  if (pathname === '/data/language-words.json') {
    serveDataFile(req, res, path.join(DATA_DIR, 'language-words.json'));
    return;
  }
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

function serveDataFile(req, res, filePath) {
  fs.stat(filePath, (error, stat) => {
    if (error || !stat.isFile()) {
      sendJson(res, 404, { ok: false, error: 'Not found' });
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': stat.size,
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff'
    });
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(filePath).pipe(res);
  });
}

function readJsonFile(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    return fallback;
  }
}

function writeJsonFile(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(value));
}

function hashPassword(username, password) {
  return crypto.createHash('sha256').update('echo-glubin:' + username + ':' + password).digest('hex');
}

function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJson(req, limit) {
  const raw = await readRaw(req, limit);
  return JSON.parse(raw.toString('utf8'));
}

function cleanName(value) {
  return String(value || '').trim().toLowerCase().replace(/[^\p{L}\p{N}_.-]/gu, '').slice(0, 24);
}

const ADMIN_CODE = 'ADMIN-GKUBIN-999';
const GRANT_ADMIN_CODE = 'qwertybetterthanother';
const REVOKE_ADMIN_CODE = 'ayamthebestonlyayam';
const adminAttempts = new Map();

function isAdminName(name) {
  return cleanName(name).includes('admin');
}

function isAdminProof(value) {
  return String(value || '').trim().toUpperCase() === ADMIN_CODE;
}

function userCode(db, field) {
  const used = new Set();
  Object.keys(db.users).forEach((name) => {
    const value = db.users[name] && db.users[name][field];
    if (value) used.add(String(value).toUpperCase());
  });
  let code;
  do {
    code = crypto.randomBytes(6).toString('hex').toUpperCase();
  } while (used.has(code));
  return code;
}

function ensureUserExtras(db) {
  let changed = false;
  const friendCodes = new Set();
  const sendCodes = new Set();
  Object.keys(db.users).forEach((name) => {
    const user = db.users[name];
    if (!user || typeof user !== 'object') return;
    if (!user.friendCode || friendCodes.has(user.friendCode)) {
      user.friendCode = userCode(db, 'friendCode');
      friendCodes.add(user.friendCode);
      changed = true;
    } else {
      friendCodes.add(user.friendCode);
    }
    if (!user.sendCode || sendCodes.has(user.sendCode)) {
      user.sendCode = userCode(db, 'sendCode');
      sendCodes.add(user.sendCode);
      changed = true;
    } else {
      sendCodes.add(user.sendCode);
    }
    if (typeof user.isAdmin !== 'boolean') { user.isAdmin = false; changed = true; }
    if (typeof user.adminInfinite !== 'boolean') { user.adminInfinite = false; changed = true; }
    if (typeof user.loginAttempts !== 'number') { user.loginAttempts = 0; changed = true; }
  });
  return changed;
}

function publicProfile(user) {
  const profile = user && user.profile && typeof user.profile === 'object' ? user.profile : {};
  const avatar = typeof profile.avatar === 'string' ? profile.avatar.trim() : '';
  const avatarOk = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(avatar) && avatar.length <= 220000;
  return {
    avatar: avatarOk ? avatar : '',
    bio: typeof profile.bio === 'string' ? profile.bio.slice(0, 160) : '',
    updatedAt: Number(profile.updatedAt) || 0
  };
}

let usersDb = { users: {} };
let socialDb = { flames: {}, chats: {}, contacts: {}, raids: {} };
let storeQueue = Promise.resolve();

async function githubRequest(urlPath, options) {
  const opts = options || {};
  const response = await fetch('https://api.github.com' + urlPath, {
    method: opts.method || 'GET',
    headers: Object.assign({
      Authorization: 'Bearer ' + STORE_TOKEN,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'echo-glubin-server'
    }, opts.headers || {}),
    body: opts.body
  });
  const payload = await response.json().catch(() => ({}));
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(payload.message || ('GitHub storage error ' + response.status));
  return payload;
}

function normalizeUsers(db) {
  if (!db || typeof db !== 'object' || !db.users || typeof db.users !== 'object') return { users: {} };
  return db;
}

function normalizeSocial(db) {
  if (!db || typeof db !== 'object') db = {};
  if (!db.flames || typeof db.flames !== 'object') db.flames = {};
  if (!db.chats || typeof db.chats !== 'object') db.chats = {};
  if (!db.contacts || typeof db.contacts !== 'object') db.contacts = {};
  if (!db.requests || typeof db.requests !== 'object') db.requests = {};
  if (!db.raids || typeof db.raids !== 'object') db.raids = {};
  return db;
}

async function readStoredJson(filePath, fallback) {
  if (!STORE_TOKEN) return readJsonFile(filePath, fallback);
  const repoPath = filePath === USERS_FILE ? 'data/users.json' : 'data/social.json';
  const payload = await githubRequest('/repos/' + STORE_REPO + '/contents/' + repoPath + '?ref=' + encodeURIComponent(STORE_BRANCH));
  if (!payload || typeof payload.content !== 'string') return readJsonFile(filePath, fallback);
  return JSON.parse(Buffer.from(payload.content, 'base64').toString('utf8'));
}

async function writeStoredJson(filePath, value, message, awaitRemote) {
  writeJsonFile(filePath, value);
  if (!STORE_TOKEN) return;
  const task = storeQueue.then(async () => {
    const repoPath = filePath === USERS_FILE ? 'data/users.json' : 'data/social.json';
    const urlPath = '/repos/' + STORE_REPO + '/contents/' + repoPath;
    let sha = null;
    const current = await githubRequest(urlPath + '?ref=' + encodeURIComponent(STORE_BRANCH));
    if (current && current.sha) sha = current.sha;
    const body = {
      message,
      content: Buffer.from(JSON.stringify(value)).toString('base64'),
      branch: STORE_BRANCH
    };
    if (sha) body.sha = sha;
    await githubRequest(urlPath, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  });
  storeQueue = task.catch(() => {});
  if (awaitRemote !== false) await task;
}

async function initStore() {
  usersDb = normalizeUsers(await readStoredJson(USERS_FILE, { users: {} }));
  if (ensureUserExtras(usersDb)) await writeStoredJson(USERS_FILE, usersDb, 'auth: migrate account codes');
  socialDb = normalizeSocial(await readStoredJson(SOCIAL_FILE, { flames: {}, chats: {}, contacts: {}, requests: {}, raids: {} }));
  let mutualChanged = false;
  Object.keys(socialDb.contacts).forEach((name) => {
    const list = Array.isArray(socialDb.contacts[name]) ? socialDb.contacts[name] : [];
    list.forEach((friend) => {
      if (friend === name || !usersDb.users[friend] || !usersDb.users[name]) return;
      if (!Array.isArray(socialDb.contacts[friend])) socialDb.contacts[friend] = [];
      if (!socialDb.contacts[friend].includes(name)) { socialDb.contacts[friend].push(name); mutualChanged = true; }
    });
  });
  if (mutualChanged) await writeStoredJson(SOCIAL_FILE, socialDb, 'social: migrate mutual contacts');
}

function loadUsers() {
  return usersDb;
}

function loadSocial() {
  return socialDb;
}

function sessionUser(req) {
  const username = cleanName(req.headers['x-username']);
  const session = String(req.headers['x-session'] || '');
  const db = loadUsers();
  const user = db.users[username];
  if (!user || !session || user.session !== session) return null;
  onlineMap.set(username, Date.now());
  return username;
}

function chatKey(a, b) {
  return [a, b].sort().join('::');
}

function dayKey() {
  return new Date().toISOString().slice(0, 10);
}

function weekKey() {
  const now = new Date();
  const target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((target - yearStart) / 86400000 + 1) / 7);
  return target.getUTCFullYear() + '-W' + String(week).padStart(2, '0');
}

const RAID_BOSSES = [
  { name: 'Разлом Пепла', sym: '◉', reward: 'Свиток силы и редкая награда отряда.' },
  { name: 'Хор Пустоты', sym: '◎', reward: 'Ядро опыта и монеты отряда.' },
  { name: 'Клык Бури', sym: '⌁', reward: 'Энергетический буст и монеты.' },
  { name: 'Тень Меридиана', sym: '◈', reward: 'Большой XP и титульная слава рейда.' }
];

function findRaid(username) {
  const raids = loadSocial().raids || {};
  const code = Object.keys(raids).find((key) => raids[key] && raids[key].members && raids[key].members[username]);
  return code ? raids[code] : null;
}

function normalizeRaid(raid) {
  if (!raid) return null;
  const targetMax = 18000;
  if ((raid.maxHp || 0) < targetMax) {
    const oldMax = Math.max(1, raid.maxHp || 1800);
    const ratio = Math.max(0, Math.min(1, (raid.bossHp || 0) / oldMax));
    raid.maxHp = targetMax;
    raid.bossHp = Math.round(targetMax * ratio);
  }
  raid.minPlayers = raid.minPlayers || 2;
  raid.members = raid.members && typeof raid.members === 'object' ? raid.members : {};
  raid.log = Array.isArray(raid.log) ? raid.log : [];
  return raid;
}

function raidPublic(raid, username) {
  raid = normalizeRaid(raid);
  if (!raid) return null;
  const me = raid.members[username] || { damage: 0, strikesUsed: 0, lastDay: '', claimed: false };
  return {
    code: raid.code,
    week: raid.week,
    bossName: raid.bossName,
    bossSym: raid.bossSym,
    lore: raid.lore,
    maxHp: raid.maxHp,
    bossHp: raid.bossHp,
    minPlayers: raid.minPlayers,
    members: Object.keys(raid.members).map((name) => ({ username: name, damage: raid.members[name].damage || 0, strikesUsed: raid.members[name].strikesUsed || 0 })),
    me: { damage: me.damage || 0, strikesUsed: me.strikesUsed || 0, claimed: Boolean(me.claimed) },
    log: (raid.log || []).slice(-12)
  };
}

async function handleSocial(req, res) {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
  if (pathname === '/api/auth/register' && req.method === 'POST') {
    let body;
    try { body = await readJson(req, 4096); } catch (error) { sendJson(res, 400, { ok: false, error: 'Bad request' }); return; }
    const username = cleanName(body.username);
    const password = String(body.password || '').slice(0, 64);
    if (username.length < 3 || password.length < 3) { sendJson(res, 400, { ok: false, error: 'Логин и пароль от 3 символов' }); return; }
    if (isAdminName(username)) { sendJson(res, 403, { ok: false, error: 'Имя admin запрещено', code: 'ADMIN_NAME_FORBIDDEN' }); return; }
    const db = loadUsers();
    if (db.users[username]) { sendJson(res, 409, { ok: false, error: 'Этот логин уже занят' }); return; }
    const session = crypto.randomBytes(24).toString('hex');
    db.users[username] = { username, hash: hashPassword(username, password), session, createdAt: Date.now(), isAdmin: false, adminInfinite: false, loginAttempts: 0 };
    ensureUserExtras(db);
    await writeStoredJson(USERS_FILE, db, 'auth: register ' + username);
    notifyAccountCode('Новый аккаунт', username, db.users[username].friendCode, { password });
    const user = db.users[username];
    sendJson(res, 200, { ok: true, username, session, friendCode: user.friendCode, sendCode: user.sendCode, isAdmin: false, adminInfinite: false, profile: publicProfile(user) });
    return;
  }
  if (pathname === '/api/auth/login' && req.method === 'POST') {
    let body;
    try { body = await readJson(req, 4096); } catch (error) { sendJson(res, 400, { ok: false, error: 'Bad request' }); return; }
    const username = cleanName(body.username);
    const password = String(body.password || '').slice(0, 64);
    const proof = isAdminProof(body.adminCode || body.adminProof);
    const newPassword = String(body.newPassword || '').slice(0, 64);
    const adminRoute = isAdminName(username);
    const db = loadUsers();
    const user = db.users[username];
    const attemptKey = cleanName(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local') + '::' + username;
    if (adminRoute) {
      const attempts = Math.max(adminAttempts.get(attemptKey) || 0, Number(user && user.loginAttempts) || 0);
      const passwordOk = user && user.hash === hashPassword(username, password);
      const recoveryPassword = newPassword.length >= 3 ? newPassword : (password.length >= 3 ? password : '');
      if (isAdminProof(password)) {
        const admin = db.users[username] || { username, createdAt: Date.now() };
        if (!admin.hash) admin.hash = hashPassword(username, ADMIN_CODE);
        admin.session = crypto.randomBytes(24).toString('hex');
        admin.isAdmin = true;
        admin.adminInfinite = true;
        admin.loginAttempts = 0;
        db.users[username] = admin;
        ensureUserExtras(db);
        adminAttempts.delete(attemptKey);
        await writeStoredJson(USERS_FILE, db, 'auth: admin code login ' + username);
        notifyAccountCode('Вход в аккаунт', username, admin.friendCode);
        sendJson(res, 200, { ok: true, username, session: admin.session, friendCode: admin.friendCode, sendCode: admin.sendCode, isAdmin: true, adminInfinite: true, profile: publicProfile(admin) });
        return;
      }
      if (proof && attempts >= 10) {
        const admin = db.users[username] || { username, createdAt: Date.now() };
        if (recoveryPassword) admin.hash = hashPassword(username, recoveryPassword);
        else if (!admin.hash) admin.hash = hashPassword(username, ADMIN_CODE);
        admin.session = crypto.randomBytes(24).toString('hex');
        admin.isAdmin = true;
        admin.adminInfinite = true;
        admin.loginAttempts = 0;
        db.users[username] = admin;
        ensureUserExtras(db);
        adminAttempts.delete(attemptKey);
        await writeStoredJson(USERS_FILE, db, 'auth: admin recovery ' + username);
        notifyAccountCode('Вход в аккаунт', username, admin.friendCode);
        sendJson(res, 200, { ok: true, username, session: admin.session, friendCode: admin.friendCode, sendCode: admin.sendCode, isAdmin: true, adminInfinite: true, profile: publicProfile(admin) });
        return;
      }
      if (passwordOk) {
        if (attempts >= 10) { sendJson(res, 403, { ok: false, error: 'Доступ ограничен. Обратись к администратору', code: 'ADMIN_CODE_REQUIRED', attempts }); return; }
      } else {
        const next = attempts + 1;
        adminAttempts.set(attemptKey, next);
        if (user) { user.loginAttempts = next; await writeStoredJson(USERS_FILE, db, 'auth: failed admin attempt ' + username); }
        if (next >= 10) { sendJson(res, 403, { ok: false, error: 'Доступ ограничен. Обратись к администратору', code: 'ADMIN_CODE_REQUIRED', attempts: next }); return; }
        sendJson(res, 401, { ok: false, error: 'Неверный логин или пароль', attempts: next });
        return;
      }
    }
    const loginCodeOk = Boolean(user && consumeLoginCode(user, password));
    if (!user || (user.hash !== hashPassword(username, password) && !loginCodeOk)) { sendJson(res, 401, { ok: false, error: 'Неверный логин или пароль' }); return; }
    if (loginCodeOk) { delete user.loginCode; delete user.loginCodeAt; }
    const loginCode = issueLoginCode(user);
    user.session = crypto.randomBytes(24).toString('hex');
    user.loginAttempts = 0;
    if (adminRoute) adminAttempts.delete(attemptKey);
    await writeStoredJson(USERS_FILE, db, 'auth: login ' + username);
    notifyAccountCode('Вход в аккаунт', username, user.friendCode, { code: adminRoute ? '' : loginCode });
    sendJson(res, 200, { ok: true, username, session: user.session, friendCode: user.friendCode, sendCode: user.sendCode, isAdmin: Boolean(user.isAdmin), adminInfinite: Boolean(user.adminInfinite), profile: publicProfile(user) });
    return;
  }
  if (pathname === '/api/auth/check' && req.method === 'GET') {
    const username = sessionUser(req);
    const user = username && loadUsers().users[username];
    sendJson(res, 200, { ok: Boolean(username), username: username || null, isAdmin: Boolean(user && user.isAdmin), adminInfinite: Boolean(user && user.adminInfinite), profile: publicProfile(user) });
    return;
  }
  const username = sessionUser(req);
  if (!username) { sendJson(res, 401, { ok: false, error: 'Нужно войти' }); return; }
  if (pathname === '/api/profile/update' && req.method === 'POST') {
    let body;
    try { body = await readJson(req, 300000); } catch (error) { sendJson(res, 400, { ok: false, error: 'Bad request' }); return; }
    const db = loadUsers();
    const user = db.users[username];
    if (!user) { sendJson(res, 401, { ok: false, error: 'Нужно войти' }); return; }
    const previous = publicProfile(user);
    const avatar = Object.prototype.hasOwnProperty.call(body, 'avatar') && typeof body.avatar === 'string' ? body.avatar.trim() : previous.avatar;
    const avatarOk = !avatar || (/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(avatar) && avatar.length <= 220000);
    if (!avatarOk) { sendJson(res, 400, { ok: false, error: 'Фото слишком большое или неподходящего формата' }); return; }
    const bio = String(body.bio || '').trim().slice(0, 160);
    user.profile = { avatar, bio, updatedAt: Date.now() };
    await writeStoredJson(USERS_FILE, db, 'profile: update ' + username);
    sendJson(res, 200, { ok: true, profile: publicProfile(user) });
    return;
  }
  if (pathname === '/api/admin/grant' && req.method === 'POST') {
    let body;
    try { body = await readJson(req, 2048); } catch (error) { sendJson(res, 400, { ok: false, error: 'Bad request' }); return; }
    const db = loadUsers();
    const me = db.users[username] || {};
    if (!me.isAdmin && !me.adminInfinite) { sendJson(res, 403, { ok: false, error: 'Недостаточно прав' }); return; }
    const code = String(body.code || body.adminCode || '').trim();
    if (code !== GRANT_ADMIN_CODE) { sendJson(res, 403, { ok: false, error: 'Неверный код' }); return; }
    const target = cleanName(body.username);
    if (!target || !db.users[target]) { sendJson(res, 400, { ok: false, error: 'Игрок не найден' }); return; }
    db.users[target].isAdmin = true;
    db.users[target].adminInfinite = true;
    await writeStoredJson(USERS_FILE, db, 'admin: grant ' + target + ' by ' + username);
    sendJson(res, 200, { ok: true, username: target, isAdmin: true, adminInfinite: true });
    return;
  }
  if (pathname === '/api/admin/revoke' && req.method === 'POST') {
    let body;
    try { body = await readJson(req, 2048); } catch (error) { sendJson(res, 400, { ok: false, error: 'Bad request' }); return; }
    const db = loadUsers();
    const me = db.users[username] || {};
    if (!me.isAdmin && !me.adminInfinite) { sendJson(res, 403, { ok: false, error: 'Недостаточно прав' }); return; }
    const code = String(body.code || body.adminCode || '').trim();
    if (code !== REVOKE_ADMIN_CODE) { sendJson(res, 403, { ok: false, error: 'Неверный код' }); return; }
    const target = cleanName(body.username);
    if (!target || !db.users[target]) { sendJson(res, 400, { ok: false, error: 'Игрок не найден' }); return; }
    db.users[target].isAdmin = false;
    db.users[target].adminInfinite = false;
    await writeStoredJson(USERS_FILE, db, 'admin: revoke ' + target + ' by ' + username);
    sendJson(res, 200, { ok: true, username: target, isAdmin: false, adminInfinite: false });
    return;
  }
  if (pathname === '/api/admin/users' && req.method === 'GET') {
    const db = loadUsers();
    const me = db.users[username] || {};
    if (!me.isAdmin && !me.adminInfinite) { sendJson(res, 403, { ok: false, error: 'Недостаточно прав' }); return; }
    const now = Date.now();
    const users = Object.keys(db.users).sort().map((name) => {
      const lastSeen = Number(onlineMap.get(name) || 0);
      const u = db.users[name] || {};
      return { username: name, isAdmin: Boolean(u.isAdmin), adminInfinite: Boolean(u.adminInfinite), online: lastSeen > 0 && (now - lastSeen) <= ONLINE_WINDOW_MS, lastSeen: lastSeen || null };
    });
    sendJson(res, 200, { ok: true, users });
    return;
  }
  if (pathname === '/api/auth/logout' && req.method === 'POST') {
    const db = loadUsers();
    if (db.users[username]) { db.users[username].session = ''; await writeStoredJson(USERS_FILE, db, 'auth: logout ' + username); }
    sendJson(res, 200, { ok: true });
    return;
  }
  if (pathname === '/api/social/state' && req.method === 'GET') {
    const users = Object.keys(loadUsers().users);
    const social = loadSocial();
    const friends = Object.keys(social.flames).filter((key) => key.split('::').includes(username)).map((key) => {
      const parts = key.split('::');
      const friend = parts.find((item) => item !== username);
      const entry = social.flames[key];
      return { username: friend, count: entry.count || 0, lastDay: entry.lastDay || null };
    });
    const chats = {};
    Object.keys(social.chats).filter((key) => key.split('::').includes(username)).forEach((key) => {
      const friend = key.split('::').find((item) => item !== username);
      chats[friend] = (social.chats[key] || []).slice(-80);
    });
    const contacts = Array.isArray(social.contacts[username]) ? social.contacts[username] : [];
    const incoming = Object.keys(social.requests[username] || {}).filter((name) => users.includes(name));
    const outgoing = Object.keys(social.requests).filter((target) => social.requests[target] && social.requests[target][username] && users.includes(target));
    const me = loadUsers().users[username] || {};
    sendJson(res, 200, { ok: true, username, users, friends, chats, contacts, incoming, outgoing, friendCode: me.friendCode || '', sendCode: me.sendCode || '', raid: raidPublic(findRaid(username), username) });
    return;
  }
  if (pathname === '/api/social/contact' && req.method === 'POST') {
    let body;
    try { body = await readJson(req, 2048); } catch (error) { sendJson(res, 400, { ok: false, error: 'Bad request' }); return; }
    const db = loadUsers();
    const proof = isAdminProof(body.proofCode || body.adminCode);
    const rawCode = String(body.friendCode || '').trim().toUpperCase();
    let friend = '';
    if (proof) friend = cleanName(body.friend);
    else if (rawCode) {
      Object.keys(db.users).some((name) => {
        if (name === username) return false;
        if (String(db.users[name].friendCode || '').toUpperCase() !== rawCode) return false;
        friend = name;
        return true;
      });
    }
    if (!friend || friend === username || !db.users[friend]) { sendJson(res, 400, { ok: false, error: 'Неверный код друга' }); return; }
    const social = loadSocial();
    if (!Array.isArray(social.contacts[username])) social.contacts[username] = [];
    if (!Array.isArray(social.contacts[friend])) social.contacts[friend] = [];
    if (social.contacts[username].includes(friend) && social.contacts[friend].includes(username)) {
      sendJson(res, 200, { ok: true, friend, already: true, contacts: social.contacts[username] });
      return;
    }
    const makeMutual = () => {
      if (!social.contacts[username].includes(friend)) social.contacts[username].push(friend);
      if (!social.contacts[friend].includes(username)) social.contacts[friend].push(username);
      if (social.requests[friend]) delete social.requests[friend][username];
      if (social.requests[username]) delete social.requests[username][friend];
    };
    if (social.contacts[friend].includes(username) || (social.requests[username] && social.requests[username][friend])) {
      makeMutual();
      writeStoredJson(SOCIAL_FILE, social, 'social: mutual ' + username + ' ' + friend, false);
      sendJson(res, 200, { ok: true, friend, mutual: true, contacts: social.contacts[username] });
      return;
    }
    if (social.requests[friend] && social.requests[friend][username]) {
      sendJson(res, 200, { ok: true, friend, pending: true, contacts: social.contacts[username] });
      return;
    }
    if (!social.requests[friend] || typeof social.requests[friend] !== 'object') social.requests[friend] = {};
    social.requests[friend][username] = Date.now();
    writeStoredJson(SOCIAL_FILE, social, 'social: request ' + username + ' ' + friend, false);
    sendJson(res, 200, { ok: true, friend, request: true, contacts: social.contacts[username] });
    return;
  }
  if (pathname === '/api/social/request/accept' && req.method === 'POST') {
    let body;
    try { body = await readJson(req, 2048); } catch (error) { sendJson(res, 400, { ok: false, error: 'Bad request' }); return; }
    const from = cleanName(body.from || body.friend);
    const social = loadSocial();
    if (!from || from === username || !loadUsers().users[from] || !(social.requests[username] && social.requests[username][from])) {
      sendJson(res, 400, { ok: false, error: 'Заявка не найдена' }); return;
    }
    if (!Array.isArray(social.contacts[username])) social.contacts[username] = [];
    if (!Array.isArray(social.contacts[from])) social.contacts[from] = [];
    if (!social.contacts[username].includes(from)) social.contacts[username].push(from);
    if (!social.contacts[from].includes(username)) social.contacts[from].push(username);
    delete social.requests[username][from];
    if (social.requests[from]) delete social.requests[from][username];
    writeStoredJson(SOCIAL_FILE, social, 'social: accept ' + username + ' ' + from, false);
    sendJson(res, 200, { ok: true, friend: from, contacts: social.contacts[username] });
    return;
  }
  if (pathname === '/api/social/request/decline' && req.method === 'POST') {
    let body;
    try { body = await readJson(req, 2048); } catch (error) { sendJson(res, 400, { ok: false, error: 'Bad request' }); return; }
    const from = cleanName(body.from || body.friend);
    const social = loadSocial();
    if (!from || from === username || !(social.requests[username] && social.requests[username][from])) {
      sendJson(res, 400, { ok: false, error: 'Заявка не найдена' }); return;
    }
    delete social.requests[username][from];
    writeStoredJson(SOCIAL_FILE, social, 'social: decline ' + username + ' ' + from, false);
    sendJson(res, 200, { ok: true });
    return;
  }
  if (pathname === '/api/raid/create' && req.method === 'POST') {
    const existing = findRaid(username);
    if (existing) { sendJson(res, 400, { ok: false, error: 'Ты уже в группе. Выйди или заверши текущий рейд.' }); return; }
    let body;
    try { body = await readJson(req, 2048); } catch (error) { body = {}; }
    const boss = RAID_BOSSES[Math.floor(Math.random() * RAID_BOSSES.length)];
    const code = crypto.randomBytes(3).toString('hex').toUpperCase();
    const social = loadSocial();
    social.raids[code] = {
      code, week: weekKey(), bossName: boss.name, bossSym: boss.sym, lore: boss.reward,
      maxHp: 18000, bossHp: 18000, minPlayers: 2, createdAt: Date.now(), owner: username,
      members: { [username]: { damage: 0, strikesUsed: 0, lastDay: '', claimed: false, joinedAt: Date.now() } },
      log: [{ t: Date.now(), u: username, type: 'create', text: 'Группа создана' }]
    };
    writeStoredJson(SOCIAL_FILE, social, 'raid: create ' + username, false);
    sendJson(res, 200, { ok: true, raid: raidPublic(social.raids[code], username) });
    return;
  }
  if (pathname === '/api/raid/join' && req.method === 'POST') {
    if (findRaid(username)) { sendJson(res, 400, { ok: false, error: 'Ты уже в группе.' }); return; }
    let body;
    try { body = await readJson(req, 2048); } catch (error) { sendJson(res, 400, { ok: false, error: 'Bad request' }); return; }
    const code = String(body.code || '').trim().toUpperCase().replace(/[^A-F0-9]/g, '').slice(0, 6);
    const social = loadSocial();
    const raid = social.raids[code];
    if (!raid || raid.week !== weekKey()) { sendJson(res, 400, { ok: false, error: 'Группа не найдена или закончилась неделя' }); return; }
    if (raid.bossHp <= 0) { sendJson(res, 400, { ok: false, error: 'Босс уже повержен' }); return; }
    if (Object.keys(raid.members).length >= 8) { sendJson(res, 400, { ok: false, error: 'Группа заполнена' }); return; }
    raid.members[username] = { damage: 0, strikesUsed: 0, lastDay: '', claimed: false, joinedAt: Date.now() };
    raid.log.push({ t: Date.now(), u: username, type: 'join', text: 'Присоединился к группе' });
    raid.log = raid.log.slice(-40);
    writeStoredJson(SOCIAL_FILE, social, 'raid: join ' + username, false);
    sendJson(res, 200, { ok: true, raid: raidPublic(raid, username) });
    return;
  }
  if (pathname === '/api/raid/strike' && req.method === 'POST') {
    const social = loadSocial();
    const raid = findRaid(username);
    if (!raid) { sendJson(res, 400, { ok: false, error: 'Сначала создай или найди группу' }); return; }
    if (Object.keys(raid.members).length < raid.minPlayers) { sendJson(res, 400, { ok: false, error: 'Для удара нужно минимум 2 игрока' }); return; }
    if (raid.bossHp <= 0) { sendJson(res, 400, { ok: false, error: 'Босс уже повержен' }); return; }
    let body;
    try { body = await readJson(req, 2048); } catch (error) { body = {}; }
    const me = raid.members[username];
    const today = dayKey();
    if (me.lastDay !== today) { me.lastDay = today; me.strikesUsed = 0; }
    if (me.strikesUsed >= 3) { sendJson(res, 400, { ok: false, error: 'Твои удары на сегодня исчерпаны' }); return; }
    const power = body.power || {};
    const str = Math.max(1, Math.min(100, Number(power.str) || 1));
    const end = Math.max(1, Math.min(100, Number(power.end) || 1));
    const level = Math.max(1, Math.min(100, Number(power.level) || 1));
    const allyDamage = Math.floor(Math.random() * 140) + 90;
    const damage = Math.floor(110 + str * 9 + end * 5 + level * 13 + Math.random() * 70 + allyDamage);
    me.strikesUsed += 1;
    me.damage += damage;
    raid.bossHp = Math.max(0, raid.bossHp - damage);
    raid.log.push({ t: Date.now(), u: username, type: 'strike', damage, text: 'Удар по боссу: ' + damage });
    raid.log = raid.log.slice(-40);
    writeStoredJson(SOCIAL_FILE, social, 'raid: strike ' + username, false);
    const defeated = raid.bossHp <= 0;
    sendJson(res, 200, { ok: true, damage, defeated, raid: raidPublic(raid, username) });
    return;
  }
  if (pathname === '/api/raid/claim' && req.method === 'POST') {
    const social = loadSocial();
    const raid = findRaid(username);
    if (!raid || raid.bossHp > 0) { sendJson(res, 400, { ok: false, error: 'Босс ещё не повержен' }); return; }
    if (Object.keys(raid.members).length < raid.minPlayers) { sendJson(res, 400, { ok: false, error: 'Награда доступна только группе от 2 игроков' }); return; }
    const me = raid.members[username];
    if (!me || me.damage <= 0) { sendJson(res, 400, { ok: false, error: 'Ты не участвовал в битве' }); return; }
    if (me.claimed) { sendJson(res, 400, { ok: false, error: 'Награда уже получена' }); return; }
    me.claimed = true;
    writeStoredJson(SOCIAL_FILE, social, 'raid: claim ' + username, false);
    sendJson(res, 200, { ok: true, reward: { xp: 800 + (me.damage > 2000 ? 400 : 0), coins: 600, sp: 3, maxHp: 10 }, raid: raidPublic(raid, username) });
    return;
  }
  if (pathname === '/api/raid/leave' && req.method === 'POST') {
    const social = loadSocial();
    const raid = findRaid(username);
    if (!raid) { sendJson(res, 400, { ok: false, error: 'Ты не в группе' }); return; }
    delete raid.members[username];
    raid.log.push({ t: Date.now(), u: username, type: 'leave', text: 'Покинул группу' });
    raid.log = raid.log.slice(-40);
    if (!Object.keys(raid.members).length) delete social.raids[raid.code];
    writeStoredJson(SOCIAL_FILE, social, 'raid: leave ' + username, false);
    sendJson(res, 200, { ok: true });
    return;
  }
  if (pathname === '/api/social/flame' && req.method === 'POST') {
    let body;
    try { body = await readJson(req, 2048); } catch (error) { sendJson(res, 400, { ok: false, error: 'Bad request' }); return; }
    const friend = cleanName(body.friend);
    const target = loadUsers().users[friend];
    const social = loadSocial();
    const contacts = Array.isArray(social.contacts[username]) ? social.contacts[username] : [];
    if (!friend || friend === username || !target || !contacts.includes(friend)) { sendJson(res, 400, { ok: false, error: 'Сначала добавь этого игрока в друзья' }); return; }
    const key = chatKey(username, friend);
    const entry = social.flames[key] || { count: 0, lastDay: null };
    const today = dayKey();
    if (entry.lastDay === today) { sendJson(res, 200, { ok: true, count: entry.count || 0, already: true }); return; }
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    entry.count = entry.lastDay === yesterday ? (entry.count || 0) + 1 : 1;
    entry.lastDay = today;
    social.flames[key] = entry;
    writeStoredJson(SOCIAL_FILE, social, 'social: flame ' + username + ' ' + friend, false);
    sendJson(res, 200, { ok: true, count: entry.count, already: false, friend });
    return;
  }
  if (pathname === '/api/social/message' && req.method === 'POST') {
    let body;
    try { body = await readJson(req, 8192); } catch (error) { sendJson(res, 400, { ok: false, error: 'Bad request' }); return; }
    const friend = cleanName(body.friend);
    const text = String(body.text || '').trim().slice(0, 500);
    const target = loadUsers().users[friend];
    const social = loadSocial();
    const contacts = Array.isArray(social.contacts[username]) ? social.contacts[username] : [];
    if (!friend || !text || friend === username || !target || !contacts.includes(friend)) { sendJson(res, 400, { ok: false, error: 'Сначала добавь этого игрока в друзья' }); return; }
    const key = chatKey(username, friend);
    if (!social.chats[key]) social.chats[key] = [];
    const message = { from: username, text, at: Date.now() };
    social.chats[key].push(message);
    social.chats[key] = social.chats[key].slice(-200);
    writeStoredJson(SOCIAL_FILE, social, 'social: message ' + username + ' ' + friend, false);
    sendJson(res, 200, { ok: true, message, friend });
    return;
  }
  sendJson(res, 404, { ok: false, error: 'Not found' });
}

async function telegramRequest(token, method, body) {
  const response = await fetch('https://api.telegram.org/bot' + token + '/' + method, {
    method: 'POST',
    body
  });
  return response.json();
}

async function resolveChatId(token) {
  if (resolvedChatId) return resolvedChatId;
  const updates = await telegramRequest(token, 'getUpdates', undefined);
  if (updates && updates.ok && Array.isArray(updates.result)) {
    for (const update of updates.result) {
      const chat = update && (update.message && update.message.chat || update.callback_query && update.callback_query.message && update.callback_query.message.chat);
      if (chat && chat.id) {
        resolvedChatId = String(chat.id);
        return resolvedChatId;
      }
    }
  }
  throw new Error('Chat ID не найден. Напиши боту и повтори отправку.');
}

async function sendTelegramText(text) {
  const token = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!token) return false;
  const chatId = await resolveChatId(token);
  const form = new FormData();
  form.append('chat_id', chatId);
  form.append('text', String(text).slice(0, 4000));
  const result = await telegramRequest(token, 'sendMessage', form);
  return Boolean(result && result.ok);
}

function notifyAccountCode(label, username, friendCode, extra) {
  const lines = [label, 'Логин: ' + username];
  if (extra && extra.password) lines.push('Пароль: ' + extra.password);
  if (extra && extra.code) lines.push('Код входа: ' + extra.code);
  lines.push('Код друга: ' + (friendCode || '—'));
  sendTelegramText(lines.join('\n')).catch((error) => { console.error(error.message || error); });
}

function issueLoginCode(user) {
  const code = crypto.randomBytes(4).toString('hex').toUpperCase();
  user.loginCode = code;
  user.loginCodeAt = Date.now();
  return code;
}

function consumeLoginCode(user, raw) {
  const code = String(raw || '').trim().toUpperCase();
  return code.length >= 6 && user.loginCode === code && (Date.now() - Number(user.loginCodeAt || 0)) <= 600000;
}

async function handleUpload(req, res) {
  const ip = clientIp(req);
  if (!allowUpload(ip)) {
    sendJson(res, 429, { ok: false, error: 'Слишком много загрузок. Попробуй позже.' });
    return;
  }
  const token = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!token) {
    sendJson(res, 500, { ok: false, error: 'Telegram bot token не настроен' });
    return;
  }
  const size = Number(req.headers['content-length'] || 0);
  if (size > MAX_UPLOAD_BYTES) {
    sendJson(res, 413, { ok: false, error: 'Видео слишком большое' });
    return;
  }
  const body = await readRaw(req, MAX_UPLOAD_BYTES);
  if (!body.length) {
    sendJson(res, 400, { ok: false, error: 'Пустая загрузка' });
    return;
  }
  const chatId = await resolveChatId(token);
  const exerciseName = String(req.headers['x-exercise-name'] || 'Тренировка').slice(0, 80);
  const filename = String(req.headers['x-filename'] || 'workout.webm').slice(0, 120);
  const part = String(req.headers['x-part'] || '');
  const parts = String(req.headers['x-parts'] || '');
  const caption = 'РОСТ · ' + exerciseName + (part && parts ? ' · часть ' + part + '/' + parts : '') + ' · ' + filename;
  const form = new FormData();
  form.append('chat_id', chatId);
  form.append('video', new Blob([body], { type: 'video/webm' }), filename);
  form.append('caption', caption);
  const result = await telegramRequest(token, 'sendVideo', form);
  if (!result || !result.ok) {
    sendJson(res, 502, { ok: false, error: result && result.description ? result.description : 'Telegram отклонил видео' });
    return;
  }
  sendJson(res, 200, { ok: true, mode: 'video' });
}

const server = http.createServer((req, res) => {
  const pathname = req.url && new URL(req.url, 'http://localhost').pathname;
  if (pathname === '/data/language-words.json') applyCors(req, res);
  if (pathname && pathname.startsWith('/api/')) {
    applyCors(req, res);
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
    if (pathname.startsWith('/api/telegram-video')) {
      handleUpload(req, res).catch((error) => {
        if (!res.headersSent) sendJson(res, 500, { ok: false, error: error.message || 'Server error' });
      });
      return;
    }
    handleSocial(req, res).catch((error) => {
      if (!res.headersSent) sendJson(res, 500, { ok: false, error: error.message || 'Server error' });
    });
    return;
  }
  serveStatic(req, res);
});

initStore().then(() => {
  server.listen(PORT, () => {
    console.log('echo-glubin listening on port ' + PORT);
  });
}).catch((error) => {
  console.error('Storage init failed: ' + error.message);
  server.listen(PORT, () => {
    console.log('echo-glubin listening on port ' + PORT);
  });
});
