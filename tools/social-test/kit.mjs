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
process.env.TZ ||= 'Asia/Taipei';   // 測試裡的時間都照台灣寫，不能跟著機器跑
import { take, give } from './slots.mjs';
import { audit } from './audit.mjs';
export { audit };
let browser = null;
/** FAILSHOT=名字：沒過的時候留下每個人當時的畫面（SHOTS/fail-名字-0.png …），找原因用 */
const people = []; if (process.env.FAILSHOT) process.prependOnceListener('uncaughtException', async (e) => { console.error(e); for (const [i, x] of people.entries()) await x.shot('fail-' + process.env.FAILSHOT + '-' + i).catch(() => {}); process.exit(1); });

// 沒有設定語系的機器上，Chromium 會把中文檔名換成 download，所以固定語系
export async function launch() { if (!browser) await take(); browser ||= await chromium.launch({ env: { ...process.env, LC_ALL: 'C.UTF-8' }, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] }); return browser; }
/** 測完了。還有連線留著、程序自己不會結束的，等一下就收掉（unref：沒有東西留著就不會等） */
export async function done() { await browser?.close(); browser = null; give(); setTimeout(() => process.exit(process.exitCode || 0), 1500).unref(); }
export async function account(nick, avatar) {
  const cred = { email: randomUUID() + '@example.com', password: randomUUID() };
  const session = await (await fetch(API + '/auth/v1/signup', { method: 'POST', headers, body: JSON.stringify({ ...cred, data: { nick } }) })).json();
  if (!session.access_token) throw new Error(JSON.stringify(session));
  const call = async (fn, args = {}) => {
    const r = await fetch(API + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { ...headers, Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify(args) });
    const j = await r.json().catch(() => null); if (!r.ok) throw Object.assign(new Error(fn + ': ' + j?.message), { body: j }); return whole(j);
  };
  const rpc = (n, a) => call('warmth_link_' + n, a);
  return { nick, session, call, rpc, me: await rpc('hello', { p_nick: nick, p_avatar: avatar || null }) };
}
/** 小程式的東西：伺服器會省略空的欄位，畫面那邊由 store.mjs 補回來；測試直接問伺服器，一樣補好再比 */
function whole(j) {
  if (Array.isArray(j)) j.forEach(whole);
  else if (j && typeof j === 'object') { if ('ver' in j && 'marks' in j && 'app' in j) for (const [k, v] of [['state', ''], ['slot', ''], ['parent', null], ['due', null], ['opens', null], ['duty', null]]) if (!(k in j)) j[k] = v; Object.values(j).forEach(whole); }
  return j;
}
export async function befriend(a, b) { await a.rpc('request', { p_code: b.me.code, p_note: '嗨' }); const r = await b.rpc('requests'); const q = r.incoming.find((x) => x.from.id === a.me.id); return (await b.rpc('respond', { p_id: q.id, p_accept: true })).room; }
/** Opens the real shell, signed in as this account. */
export async function open(a, { width = 390, height = 844, scale = 1, seed, reduced = false } = {}) {
  await launch();
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, isMobile: width < 700, hasTouch: true, serviceWorkers: 'block', locale: 'zh-TW', reducedMotion: reduced ? 'reduce' : 'no-preference', permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await ctx.newPage(); p.setDefaultTimeout(7000); a.errors = [];
  p.on('pageerror', (e) => { a.errors.push(e.message); console.log('[pageerror ' + a.nick + ']', e.message.slice(0, 200), (e.stack || '').split('\n').slice(1, 3).join(' | ').slice(0, 260)); });
  p.on('console', (m) => { if (m.type() === 'warning' && /^\[(mini|social|link|profile|den|moments)/.test(m.text())) console.log('[warn ' + a.nick + ']', m.text().slice(0, 500)); if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) console.log('[console ' + a.nick + ']', m.text().slice(0, 300)); });
  await ctx.route('**/*', (route) => { const u = route.request().url(); return u.startsWith(WEB + '/') || u.startsWith(API + '/') || u.startsWith('blob:') || u.startsWith('data:') ? route.continue() : route.abort(); });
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
  await p.goto(WEB + '/index.html?from=intro');
  await p.waitForFunction(() => window.WarmthOS && window.__yuwenLocal && window.YowenID?.session()?.id, null, { timeout: 45000 });
  await p.waitForSelector('iframe[src*="Home.dc.html"]');
  await sleep(900);
  for (const s of ['#ywn footer [data-n="close"]', '.wos-beta .wos-beta-skip']) { const l = p.locator(s); if (await l.isVisible().catch(() => false)) await l.click().catch(() => {}); }
  await p.addLocatorHandler(p.locator('#ywn footer [data-n="close"]'), (l) => l.click());
  a.nav = async (page, params) => {
    const file = '/' + String(page).split(/[#?]/)[0], here = () => p.frames().find((f) => f.url().includes(file)), old = here(), was = old?.url();
    await p.evaluate(([x, y]) => WarmthOS.nav(x, y || {}), [page, params]); await sleep(700);
    // 已經開在同一個網址：外殼不會重開，頁面停在上次那一層。測試要的是「重新走進來」
    if (old && here() === old && old.url() === was && was.endsWith(String(page)) && page.includes('#')) { await old.evaluate(() => dispatchEvent(new HashChangeEvent('hashchange'))).catch(() => {}); await sleep(500); }
  };
  a.frame = (part) => p.frames().filter((f) => f.url().includes(part)).at(-1);
  /** 換色調：'mist' 霧、'night' 夜、'sakura' 粉、'mint' 薄荷、'deep'、'graphite' */
  /** 等看得到的畫面淡完：換色調、剛打開的時候，底色還在變，量出來的對比不是真的 */
  a.still = async (ms = 2500) => { await Promise.all(p.frames().map((f) => Promise.race([f.evaluate((ms) => Promise.race([Promise.allSettled(document.getAnimations().filter((x) => x instanceof CSSTransition && x.playState === 'running').map((x) => x.finished)), new Promise((ok) => setTimeout(ok, ms))]).then(() => {}), ms), sleep(ms + 500)]).catch(() => {}))); await sleep(60); };
  a.tone = async (t) => { await p.evaluate((t) => { const old = localStorage.getItem('warmth.ui.tone'); if (t === 'mist') localStorage.removeItem('warmth.ui.tone'); else localStorage.setItem('warmth.ui.tone', t); window.dispatchEvent(new StorageEvent('storage', { key: 'warmth.ui.tone', oldValue: old, newValue: t })); }, t); await sleep(260); await a.still(); };
  a.size = async (w, hh) => { await p.setViewportSize({ width: w, height: hh }); await sleep(500); };
  /** 同一個畫面在幾種色調下的樣子，拼成一張 <name>.png；看完回到霧 */
  a.tones = async (name, list = ['mist', 'night', 'sakura', 'mint']) => { const fs = []; for (const t of list) { await a.tone(t); fs.push(await a.shot(name + '~' + t)); } await a.tone('mist'); const out = await sheet(fs, SHOTS + '/' + name + '.png'); const { unlinkSync } = await import('node:fs'); fs.forEach((f) => unlinkSync(f)); return out; };
  /** 現在這個畫面的檢查（超出、切字、按不到、字太小、對比）；part＝哪一頁，例如 'Social.html' */
  a.audit = async (part) => {
    const look = () => audit(part ? a.frame(part) : p); let bad = await look();
    for (let i = 0; bad.length && i < 3; i++) { await a.still(); await sleep(500); bad = await look(); }   // 過場還沒走完、圖還在解開的時候量到的不算；真的有問題，停下來還是一樣
    return bad;
  };
  if (process.env.FAILSHOT) people.push(a);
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
