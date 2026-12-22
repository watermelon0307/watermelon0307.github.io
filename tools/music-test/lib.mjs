/* 音樂測試共用：開本機伺服器、開瀏覽器進餘溫、攔下所有外部請求（AI、音樂伺服器、唱歌服務都回假的），不連外。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const SHOTS = process.env.MUSIC_SHOTS ? resolve(process.env.MUSIC_SHOTS) : mkdtempSync(join(tmpdir(), 'music-'));
mkdirSync(SHOTS, { recursive: true });
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };

let pass = 0; const failed = [];
export const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900))); } };
export const report = () => { console.log(`\n${pass} 通過，${failed.length} 失敗${failed.length ? '：\n  - ' + failed.join('\n  - ') : ''}`); return failed.length; };

async function playwright() {
  for (const p of [process.env.PLAYWRIGHT_MODULE, 'playwright', '/opt/node-tools/node_modules/playwright/index.mjs']) {
    if (!p) continue;
    try { const m = await import(p.startsWith('/') ? pathToFileURL(p).href : p); return m.chromium || m.default?.chromium; } catch { /* 試下一個 */ }
  }
  console.error('找不到 Playwright'); process.exit(2);
}
function serve() {
  const srv = createServer((req, res) => {
    let f; try { f = resolve(ROOT, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname)); } catch { res.writeHead(400).end(); return; }
    if (f !== ROOT && !f.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
    let st; try { st = statSync(f); if (st.isDirectory()) { f = join(f, 'index.html'); st = statSync(f); } } catch { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[extname(f).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache' });
    createReadStream(f).pipe(res);
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv)));
}
/** 單聲道 16 位元 WAV：gen(t 秒) 回 -1~1 */
export function wav(sec = 2, gen = () => 0, sr = 11025) {
  const n = Math.round(sec * sr), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(gen(i / sr) * 32767))), 44 + i * 2);
  return b;
}
/** 敲拍子的測試音：每拍一下衰減的 220Hz，前半小聲後半大聲 */
export const beatWav = (bpm = 96, sec = 24) => wav(sec, (t) => { const p = (t % (60 / bpm)); return Math.sin(2 * Math.PI * 220 * t) * Math.exp(-p * 9) * (t < sec / 2 ? 0.18 : 0.7); });

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
/** 開一個進到餘溫的視窗。llm(body, sys, msgs) 回字串；ncm(pathname, params) 回物件或 { status, body } */
export async function boot({ width = 390, height = 844, dark = false, llm, ncm, eleven, touch = false } = {}) {
  const srv = await serve(), base = 'http://127.0.0.1:' + srv.address().port, br = await (await playwright()).launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await br.newContext({ viewport: { width, height }, locale: 'zh-TW', colorScheme: dark ? 'dark' : 'light', serviceWorkers: 'block', hasTouch: touch, deviceScaleFactor: 2 });
  const log = { llm: [], ncm: [], eleven: [], outside: [] };
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => { log.outside.push(r.request().url()); return r.abort(); });
  await ctx.route('**/mock-ai.test/**', async (route) => {
    const req = route.request(); if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (/\/models/.test(req.url())) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ object: 'list', data: [{ id: 'm1', object: 'model' }] }) });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch { body = {}; }
    const msgs = body.messages || [], sys = msgs.filter((m) => m.role === 'system').map((m) => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n');
    log.llm.push({ sys, all: JSON.stringify(msgs) });
    const text = String((llm && await llm(body, sys, msgs)) ?? (body.response_format ? '{}' : '嗯，我在。'));
    if (body.stream) return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', ...cors }, body: 'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: 'm1', choices: [{ index: 0, delta: { content: text }, finish_reason: null }] }) + '\n\ndata: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: 'm1', choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] }) + '\n\ndata: [DONE]\n\n' });
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', ...cors }, body: JSON.stringify({ id: 'x', object: 'chat.completion', model: 'm1', choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) });
  });
  await ctx.route(/tailf2f8b0\.ts\.net\//, async (route) => {
    const u = new URL(route.request().url()); if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (u.pathname === '/test-audio.wav') return route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav', ...cors }, body: wav(20) });
    log.ncm.push({ path: u.pathname, q: Object.fromEntries(u.searchParams) });
    const r = (ncm && ncm(u.pathname, Object.fromEntries(u.searchParams), u.origin)) || {};
    return route.fulfill({ status: r.status || 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify(r.status ? r.body || {} : r) });
  });
  await ctx.route('**/api.elevenlabs.io/**', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    let b = {}; try { b = JSON.parse(route.request().postData() || '{}'); } catch { b = {}; } log.eleven.push(b);
    return route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav', ...cors }, body: (eleven && eleven(b)) || wav(4, (t) => Math.sin(2 * Math.PI * 330 * t) * 0.3) });
  });
  await ctx.route(/music\.126\.net\//, (route) => route.fulfill({ status: 200, headers: { 'content-type': 'image/svg+xml' }, body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#7d6aa8"/><circle cx="6" cy="4" r="3" fill="#f0c6b4"/></svg>' }));
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e.stack || e.message).slice(0, 400)));
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', ...(dark ? { 'warmth.ui.tone': 'night' } : {}), yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch { /* 略過 */ } }, ls);
  await p.goto(base + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root')?.children.length, null, { timeout: 90000 });
  await sleep(1200);
  let n = 0;
  const T = {
    p, ctx, errs, log, base,
    api: (path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch { j = null; } return { status: r.status, body: j }; }, [path, opt || null]),
    frame: (name) => p.frames().find((f) => f.url().includes('/os/' + name)) || null,
    async open(name, wait = 1500) { await p.evaluate((n) => WarmthOS.nav(n, {}), name); const key = name.split(/[?#]/)[0]; let f = null; for (let i = 0; i < 150 && !f; i++) { f = T.frame(key); if (!f) await sleep(100); } if (!f) throw new Error('沒有打開 ' + name); await sleep(wait); return f; },
    async shot(name) { n++; await sleep(350); await p.screenshot({ path: join(SHOTS, name + '.png') }); },
    async close() { await br.close(); srv.close(); },
  };
  return T;
}
/** 下一次傳訊息：後端真的收到了，但回應在路上斷掉（弱網路最常見的重複來源） */
export const dropNext = (T) => T.p.evaluate(() => { const real = window.fetch; window.fetch = function (u, o) { const url = String((u && u.url) || u), m = String((o && o.method) || (u && u.method) || 'GET'); if (!/\/api\/conversations\/[^/]+\/messages/.test(url) || m.toUpperCase() !== 'POST') return real.apply(this, arguments); window.fetch = real; return real.apply(this, arguments).then(() => { throw new TypeError('Failed to fetch'); }); }; });
/** 接上假的 AI、建一位角色；回 { id, conv } */
export async function role(T, name = '沈嶼', extra = {}) {
  const pr = await T.api('/api/providers', { body: { kind: 'openai', name: '測試', baseUrl: 'https://mock-ai.test/v1', apiKey: 'test', model: 'm1', makeDefault: true } });
  const c = await T.api('/api/characters', { body: { name, data: { persona: '會彈琴、說話很輕的人。', ...extra } } });
  const id = c.body?.id || c.body?.character?.id;
  await T.api('/api/characters/' + id + '/memories');
  const l = await T.api('/api/conversations'), conv = (l.body || []).find((x) => x.type === 'direct' && x.members[0] === id);
  return { id, conv: conv?.id, provider: pr };
}
