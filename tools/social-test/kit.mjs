// 兩個帳號一起測的工具：開帳號、互加好友、打開真的外殼。只連 127.0.0.1，其他網址一律擋掉。
//   const a = await account('Haru'), b = await account('藍瀨'); const room = await befriend(a, b);
//   await open(a); await a.nav('Link.html#room=' + room); const page = a.frame('Link.html'); … await a.shot('chat'); await done();
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const pw = async () => { for (const at of [process.env.PLAYWRIGHT_MODULE, 'playwright']) { try { if (at) { const m = await import(at); return m.chromium ? m : m.default; } } catch { /* 換下一個地方 */ } } return createRequire('/opt/node22/lib/node_modules/')('playwright'); };
const { chromium } = await pw();
export const WEB = process.env.LOCAL_WEB_URL || 'http://127.0.0.1:27555', API = process.env.LOCAL_SUPABASE_URL || 'http://127.0.0.1:27556';
const headers = { apikey: 'local-public', 'Content-Type': 'application/json' };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const SHOTS = process.env.SHOTS || join(tmpdir(), 'warmth-social-shots');
mkdirSync(SHOTS, { recursive: true });
import { take, give } from './slots.mjs';
let browser = null;
export async function launch() { if (!browser) await take(); browser ||= await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] }); return browser; }
export async function done() { await browser?.close(); browser = null; give(); }
/** fresh：只註冊，還沒用過好友功能（伺服器上沒有好友的個人資料） */
export async function account(nick, avatar, { fresh = false } = {}) {
  const cred = { email: randomUUID() + '@example.com', password: randomUUID() };
  const session = await (await fetch(API + '/auth/v1/signup', { method: 'POST', headers, body: JSON.stringify({ ...cred, data: { nick } }) })).json();
  if (!session.access_token) throw new Error(JSON.stringify(session));
  const call = async (fn, args = {}) => {
    const r = await fetch(API + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { ...headers, Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify(args) });
    const j = await r.json().catch(() => null); if (!r.ok) throw Object.assign(new Error(fn + ': ' + j?.message), { body: j }); return j;
  };
  const rpc = (n, a) => call('warmth_link_' + n, a);
  return { nick, session, cred, call, rpc, me: fresh ? null : await rpc('hello', { p_nick: nick, p_avatar: avatar || null }) };
}
export async function befriend(a, b) { await a.rpc('request', { p_code: b.me.code, p_note: '嗨' }); const r = await b.rpc('requests'); const q = r.incoming.find((x) => x.from.id === a.me.id); return (await b.rpc('respond', { p_id: q.id, p_accept: true })).room; }
/** Opens the real shell, signed in as this account. */
export async function open(a, { width = 390, height = 844, scale = 1, seed, reduced = false } = {}) {
  await launch();
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, isMobile: width < 700, hasTouch: true, serviceWorkers: 'block', locale: 'zh-TW', reducedMotion: reduced ? 'reduce' : 'no-preference', permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await ctx.newPage(); p.setDefaultTimeout(+process.env.WAIT || 7000); a.errors = [];
  p.on('pageerror', (e) => { a.errors.push(e.message); console.log('[pageerror ' + a.nick + ']', e.message.slice(0, 200), (e.stack || '').split('\n').slice(1, 3).join(' | ').slice(0, 260)); });
  p.on('console', (m) => { if (m.type() === 'warning' && /^\[(mini|social|link|profile|den|moments)/.test(m.text())) console.log('[warn ' + a.nick + ']', m.text().slice(0, 500)); if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) console.log('[console ' + a.nick + ']', m.text().slice(0, 300)); });
  await ctx.route('**/*', (route) => { const u = route.request().url(); if (a.cutOff && u.startsWith(API + '/')) return route.abort('internetdisconnected'); return u.startsWith(WEB + '/') || u.startsWith(API + '/') || u.startsWith('blob:') || u.startsWith('data:') ? route.continue() : route.abort(); });
  // a.cut(true)：伺服器連不上（網站本身照常打得開，就像已經裝進手機的 App 沒有網路）；a.cut(false) 恢復
  const lines = new Set(); a.cutOff = false;
  await ctx.routeWebSocket((u) => String(u).startsWith(API.replace(/^http/, 'ws')), (ws) => { if (a.cutOff) { ws.close(); return; } const far = ws.connectToServer(); lines.add(ws); ws.onClose(() => { lines.delete(ws); far.close(); }); far.onClose(() => { lines.delete(ws); ws.close(); }); ws.onMessage((m) => far.send(m)); far.onMessage((m) => ws.send(m)); });
  a.cut = (on) => { a.cutOff = on; if (on) for (const ws of [...lines]) { lines.delete(ws); ws.close().catch(() => {}); } };
  await p.addInitScript(({ API, session, seed }) => {
    if (!location.origin.startsWith('http://127.0.0.1:')) return;
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { configurable: true, get() { return { provider: 'supabase', supabaseUrl: API, supabasePublishableKey: 'local-public', friendIceServers: [] }; }, set() {} });
    if (window === window.top && !localStorage.getItem('dev.seeded')) {
      localStorage.setItem('yowen_supabase_auth_v1', JSON.stringify(session));
      for (const [k, v] of Object.entries({ 'warmth.create.auto': 'off', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', ...(seed || {}) })) localStorage.setItem(k, v);
      localStorage.setItem('dev.seeded', '1');
    }
    if (window === window.top) sessionStorage.setItem('warmth.intro.session', '1');
  }, { API, session: a.session, seed });
  a.p = p; a.ctx = ctx;
  await p.addInitScript(() => { if (window === window.top) addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '#ywclt,#ywn,.wos-beta{display:none!important}'; document.head.appendChild(s); }); });
  await p.goto(WEB + '/index.html?from=intro', { timeout: 45000 });
  await p.waitForFunction(() => window.WarmthOS && window.__yuwenLocal && window.YowenID?.session()?.id, null, { timeout: 45000 });
  await p.waitForSelector('iframe[src*="Home.dc.html"]');
  await sleep(900);
  for (const s of ['#ywn footer [data-n="close"]', '.wos-beta .wos-beta-skip']) { const l = p.locator(s); if (await l.isVisible().catch(() => false)) await l.click().catch(() => {}); }
  await p.addLocatorHandler(p.locator('#ywn footer [data-n="close"]'), (l) => l.click());
  // 機器忙的時候視窗會晚一點才出現：等到那一頁的框真的在了再往下走（被合併到別頁的，最多等 8 秒）
  a.nav = async (page, params) => { await p.evaluate(([x, y]) => WarmthOS.nav(x, y || {}), [page, params]); const file = page.split(/[?#]/)[0], end = Date.now() + 8000; while (!a.frame(file) && Date.now() < end) await sleep(100); await sleep(700); };
  a.frame = (part) => p.frames().filter((f) => f.url().includes(part)).at(-1);
  a.shot = async (name) => { const f = SHOTS + '/' + name + '.png'; await p.screenshot({ path: f }); return f; };
  a.api = (path, body, method) => p.evaluate(async ([path, body, method]) => { const r = await fetch(path, body || method ? { method: method || 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined } : undefined); return r.json(); }, [path, body, method]);
  return a;
}
/** Joins several screenshots side by side into one file so they can be reviewed together. */
export async function sheet(files, out, { gap = 12, bg = '#20242c', cols } = {}) {
  await launch(); const { readFileSync } = await import('node:fs'); const n = cols || files.length;
  const page = await browser.newPage({ viewport: { width: 400, height: 400 } });
  await page.setContent(`<body style="margin:0;background:${bg};display:inline-grid;grid-template-columns:repeat(${n},auto);gap:${gap}px;padding:${gap}px">` + files.map((f) => `<img src="data:image/png;base64,${readFileSync(f).toString('base64')}">`).join('') + '</body>');
  const box = await page.locator('body').boundingBox(); await page.setViewportSize({ width: Math.ceil(box.width), height: Math.ceil(box.height) });
  await page.screenshot({ path: out }); await page.close(); return out;
}
