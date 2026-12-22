/* 兩件看得見的事（真的瀏覽器）：node tools/chat-more-test/photo-wall.e2e.mjs
   1. TA 畫好的照片（網址存在 meta.action.image）在聊天裡真的畫出來，不是只有漸層底色
   2. 給「每一位」TA 單獨換的照片背景，重開聊天後還在，而且不會跑到別人的聊天室 */
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = createServer((q, r) => {
  let f = resolve(ROOT, '.' + decodeURIComponent(new URL(q.url, 'http://x').pathname));
  try { if (f !== ROOT && !f.startsWith(ROOT + sep)) throw 0; if (statSync(f).isDirectory()) f = join(f, 'index.html'); r.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream', 'content-length': statSync(f).size }); createReadStream(f).pipe(r); } catch { r.writeHead(404).end(); }
}).listen(0, '127.0.0.1');
await new Promise((ok) => srv.once('listening', ok));
const base = 'http://127.0.0.1:' + srv.address().port, browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const PIC = '/avatars/gen.webp', WALL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-TW', serviceWorkers: 'block' });
  await ctx.route((u) => u.origin !== base && !/^(data|blob):/.test(u.protocol), (r) => r.abort());
  const p = await ctx.newPage(), errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => { try { if (window.top === window) { for (const [k, v] of Object.entries({ 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) })) localStorage.setItem(k, v); sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return null; }, set() {} }); } catch { /* 略過 */ } });
  await p.goto(base + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root')?.children.length, null, { timeout: 60000 });
  const api = (path, body) => p.evaluate(async ([path, body]) => { const r = await fetch(path, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return r.json(); }, [path, body]);
  const made = {};
  for (const name of ['小雪', '阿海']) made[name] = await api('/api/characters', { name, kind: 'custom', data: { age: '24', relation: '朋友', persona: '話不多。', opening: '晚安。' } });
  const convs = await api('/api/conversations'), snow = convs.find((c) => c.title === '小雪' || JSON.stringify(c).includes('小雪'));
  assert.ok(snow, '找得到小雪的聊天');
  // 換成生好圖之後的樣子：只有 image，沒有 url
  await p.evaluate(({ id, pic }) => { const { db } = YWVecMemApp; db.run("UPDATE messages SET kind='action', content='傳了一張照片：窗邊', meta=? WHERE conversation_id=? AND sender<>'user'", JSON.stringify({ action: { type: 'photo', caption: '窗邊', gradient: ['#334', '#112'], image: pic } }), id); }, { id: snow.id, pic: PIC });
  const openMain = async () => { await p.evaluate(() => WarmthOS.nav('Main.dc.html', {})); let f; for (let i = 0; i < 100 && !(f = p.frames().find((x) => x.url().includes('/os/Main.dc.html'))); i++) await p.waitForTimeout(100); await f.waitForFunction(() => window.WOS?.instance?.()?.state && Object.keys(WOS.instance().state.threads || {}).length > 0, null, { timeout: 30000 }); return f; };
  let f = await openMain();
  const enter = (name) => f.evaluate(async (name) => { const I = WOS.instance(); for (let i = 0; i < 60; i++) { const key = Object.keys(I.CH || {}).find((k) => I.CH[k].name === name); if (key) { I.setState({ view: 'chat', who: key }); return key; } await new Promise((r) => setTimeout(r, 200)); } return Object.keys(I).filter((k) => /^[A-Z]/.test(k)).join(); }, name);
  const key = await enter('小雪');
  await f.waitForSelector('.xp-pic', { timeout: 20000 });
  assert.match(await f.evaluate(() => getComputedStyle(document.querySelector('.xp-pic')).backgroundImage + document.querySelector('.xp-pic').innerHTML), /gen\.webp/, 'TA 的照片要真的畫出來');
  console.log('✓ TA 畫好的照片畫得出來');
  await f.evaluate(({ key, WALL }) => { const I = WOS.instance(); localStorage.setItem('warmth.chat.wallimg.' + key, WALL); I.lookSet((o) => { o.wall[key] = { k: 'custom', blur: 0, dim: 0 }; return o; }); }, { key, WALL });
  await p.goto(base + '/index.html?from=intro'); await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS, null, { timeout: 60000 });
  f = await openMain(); const key2 = await enter('小雪'); assert.equal(key2, key);
  assert.deepEqual(await f.evaluate((k) => { const v = WOS.instance().wallVals(k); return [v.on, v.bg.includes('data:image/png')]; }, key), [true, true], '單獨換的照片背景重開後還在');
  const other = await enter('阿海'); assert.equal(await f.evaluate((k) => WOS.instance().wallVals(k).on, other), false, '別人的聊天室不會被換');
  console.log('✓ 每位 TA 的照片背景重開後還在，也不會跑到別人那裡');
  assert.deepEqual(errors, []);
} finally { await browser.close(); srv.close(); }
