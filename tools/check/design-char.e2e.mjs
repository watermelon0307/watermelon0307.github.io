/* 夢境和小劇場用 TA 綁定的模型，真的瀏覽器、真的外殼和頁內後端（手機 390×844、iPad 820×1180）：node tools/check/design-char.e2e.mjs
   DESIGN_SHOTS=資料夾 存截圖。後端的服務商連線換成假的（不連外），記下每個請求落在哪個服務、哪個模型、帶了哪些計價標記。
   - 兩個服務商（預設、角色服務）；沈硯綁定「角色服務・m-bound」、林見沒綁定、阿默綁定的服務後來刪掉了
   - 夢境：沈硯的夢每一句都落在角色服務、帶 characterId、計價標記跟聊天一樣；設定頁寫「用 TA 綁定的模型」；林見的夢落在預設服務
   - 綁定的服務刪掉了：設定頁和夢的開頭照實寫「綁定的模型沒用上」，請求落在預設服務
   - 角色刪掉了：舊的夢只供回看，保留原文，不送模型請求。小劇場的番外可重新生成
   - 小劇場：一位角色用 TA 綁定的模型；兩位一起寫用預設，畫面寫明
   - 每個畫面：沒有左右捲動、按鈕至少 44px、字至少 11px、新的字沒有「他／她」 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.DESIGN_SHOTS ? resolve(process.env.DESIGN_SHOTS) : mkdtempSync(join(tmpdir(), 'design-char-'));
mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function loadPlaywright() {
  for (const p of ['playwright', process.env.PLAYWRIGHT_MODULE, '/opt/node-tools/node_modules/playwright/index.mjs']) {
    if (!p) continue;
    try { const m = await import(p.startsWith('/') ? pathToFileURL(p).href : p); return m.chromium || (m.default && m.default.chromium); } catch (e) { /* 試下一個 */ }
  }
  console.error('找不到 Playwright。請先執行：npm i --no-save playwright && npx playwright install chromium');
  process.exit(2);
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
function serve() {
  const srv = createServer((req, res) => {
    let p;
    try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400).end(); return; }
    let f = resolve(ROOT, '.' + p);
    if (f !== ROOT && !f.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
    try { if (statSync(f).isDirectory()) f = join(f, 'index.html'); } catch (e) { /* 404 */ }
    let st; try { st = statSync(f); } catch (e) { res.writeHead(404).end(); return; }
    if (!st.isFile()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[extname(f).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache' });
    if (req.method === 'HEAD') { res.end(); return; }
    createReadStream(f).pipe(res);
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

let pass = 0, fail = 0; const failed = [];
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 500))); } };
async function until(fn, label, ms = 15000) {
  const t = Date.now(); let last;
  while (Date.now() - t < ms) { try { last = await fn(); if (last) return last; } catch (e) { last = e && e.message; } await sleep(120); }
  throw new Error('等不到：' + label + (last ? '（' + String(last).slice(0, 160) + '）' : ''));
}

let BR, BASE;
async function open(w, h) {
  const ctx = await BR.newContext({ viewport: { width: w, height: h }, locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block' });
  await ctx.route('**/*', (r) => { const u = r.request().url(); if (u.startsWith(BASE + '/') || u.startsWith('data:') || u.startsWith('blob:')) return r.continue(); return r.abort(); });
  const p = await ctx.newPage(), errs = [];
  p.setDefaultTimeout(15000);
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', 'warmth.tutorial': JSON.stringify({ steps: {}, hints: false }), yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {} , configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && window.YWVecMem && window.YWVecMem._app && window.YWVecMem._app(), null, { timeout: 60000 });
  await sleep(1200);
  // 頁內後端的服務商連線換成假的：記下落在哪個服務、哪個模型、計價標記；外殼的 fetch 只記下 /api/ai/design 的 body（照常交給後端）
  await p.evaluate(() => {
    const app = window.YWVecMem._app(), Q = window.__dc = { calls: [], bodies: [] };
    app.llm.create = (cfg, model) => ({ name: 'openai', model, vision: true, tools: true, ywExtra: null,
      async stream(o) { Q.calls.push({ pid: cfg.id, name: cfg.name, model, ywK: o.ywK || '', ywLen: o.ywLen || '', purpose: o.purpose, system: String(o.system || '') }); await new Promise((r) => setTimeout(r, 80)); return /JSON 陣列/.test(String(o.system)) ? '[]' : '（' + cfg.name + '寫的）「嗯，我在。」\n\n今天的風很輕，像是有人在遠處說了一句什麼。'; } });
    app.llm.reset();
    const orig = window.fetch;
    window.fetch = function (input, init) {
      const u = typeof input === 'string' ? input : input && input.url;
      if (u === '/api/ai/design' && init && init.body) { try { Q.bodies.push(JSON.parse(init.body)); } catch (e) { /* 略過 */ } }
      return orig.apply(this, arguments);
    };
  });
  return { ctx, p, errs };
}
const api = (p, path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, opt || null]);
function frameOf(p, name) { return p.frames().find((f) => f.url().indexOf('/os/' + name) >= 0) || null; }
let shotN = 0;
const shot = async (p, name) => { shotN++; await sleep(450); const f = join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png'); await p.screenshot({ path: f }); return f; };
const calls = (p) => p.evaluate(() => window.__dc.calls.slice());
const bodies = (p) => p.evaluate(() => window.__dc.bodies.slice());
const tap = async (fr, sel) => { await fr.locator(sel).first().click(); await sleep(260); };
const text = (fr, sel) => fr.evaluate((s) => (document.querySelector(s) || {}).innerText || '', sel);
const layout = (fr, rootId, viewId, sel, small) => fr.evaluate(([rootId, viewId, sel, smallSel]) => {
  const vw = innerWidth, root = document.getElementById(rootId), view = document.getElementById(viewId);
  const over = view.scrollWidth > view.clientWidth + 1 || document.documentElement.scrollWidth > vw + 1;
  const smallB = [...root.querySelectorAll(sel)].filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.height < 43.5 || r.width < 43.5); }).map((b) => (b.textContent || '').trim().slice(0, 12) + ' ' + Math.round(b.getBoundingClientRect().width) + '×' + Math.round(b.getBoundingClientRect().height));
  const tiny = [...root.querySelectorAll(smallSel)].filter((e) => e.getBoundingClientRect().width && parseFloat(getComputedStyle(e).fontSize) < 11).map((e) => e.className + ' ' + getComputedStyle(e).fontSize).slice(0, 5);
  const notes = [...root.querySelectorAll('.dr-route, .th-route')].map((e) => e.innerText).join('\n');
  return { over, small: smallB, tiny, heShe: /[他她]/.test(notes.replace(/其他/g, '')) };
}, [rootId, viewId, sel, small]);
async function checkDream(fr, label) {
  const L = await layout(fr, 'drroot', 'drview', '.dr-route .dr-link, .dr-btn, .dr-link', '.dr-route, .dr-route *, .dr-info p, .dr-info h3');
  ok(!L.over, label + '：沒有左右捲動', L);
  ok(!L.small.length, label + '：按鈕至少 44px', L.small);
  ok(!L.tiny.length, label + '：字至少 11px', L.tiny);
  ok(!L.heShe, label + '：新的說明沒有「他／她」');
}
async function checkTheater(fr, label) {
  const L = await layout(fr, 'throot', 'thview', '.th-route .th-link, .th-go .th-btn', '.th-route, .th-route *, .th-info p, .th-info h3');
  ok(!L.over, label + '：沒有左右捲動', L);
  ok(!L.small.length, label + '：按鈕至少 44px', L.small);
  ok(!L.tiny.length, label + '：字至少 11px', L.tiny);
  ok(!L.heShe, label + '：新的說明沒有「他／她」');
}

async function newDream(p, fr, cid) {
  await fr.evaluate(() => { const b = document.querySelector('[data-t=back]'); return b; });
  await tap(fr, '[data-t=side]');
  if (!(await fr.locator(`[data-t=pick][data-id="${cid}"]`).count())) await tap(fr, '[data-t=side]');
  await tap(fr, `[data-t=pick][data-id="${cid}"]`);
  await tap(fr, '[data-t=next]');
  await tap(fr, '[data-t=tpl][data-id=campus]');
}

async function run(w, h) {
  const tag = w + 'x' + h;
  console.log('\n' + (w < 600 ? '手機' : 'iPad') + ' ' + w + '×' + h);
  const { ctx, p, errs } = await open(w, h);
  // 服務商：預設、角色服務、之後會刪掉的那個
  const pv = await p.evaluate(() => {
    const llm = window.YWVecMem._app().llm;
    const a = llm.save({ kind: 'openai', preset: 'custom', name: '預設服務', baseUrl: 'https://p1.invalid/v1', model: 'm-default', apiKey: 'sk-test-default-0001' });
    const b = llm.save({ kind: 'openai', preset: 'custom', name: '角色服務', baseUrl: 'https://p2.invalid/v1', model: 'm-p2', apiKey: 'sk-test-bound-0002' });
    const c = llm.save({ kind: 'openai', preset: 'custom', name: '舊服務', baseUrl: 'https://p3.invalid/v1', model: 'm-old', apiKey: 'sk-test-old-0003' });
    llm.setDefault(a.id);
    return { p1: a.id, p2: b.id, p3: c.id };
  });
  const mk = async (name, data) => { const r = await api(p, '/api/characters', { body: { name, kind: 'custom', data } }); return r.body.character || r.body; };
  const bound = await mk('沈硯', { age: '28', personality: '安靜、慢熱' });
  const plain = await mk('林見', { age: '25', personality: '開朗，愛吐槽' });
  const gone = await mk('阿默', { age: '30', personality: '話很少' });
  await api(p, '/api/characters/' + bound.id, { method: 'PUT', body: { data: { model: { providerId: pv.p2, model: 'm-bound' } } } });
  await api(p, '/api/characters/' + gone.id, { method: 'PUT', body: { data: { model: { providerId: pv.p3, model: 'm-old' } } } });
  await api(p, '/api/providers/' + pv.p3, { method: 'DELETE' });
  const pr = await api(p, '/api/providers');
  ok(pr.body && pr.body.defaultId === pv.p1 && !pr.body.providers.some((x) => x.id === pv.p3), '設定：預設服務、角色服務；舊服務已刪', pr.body && pr.body.providers.map((x) => x.name));

  // ---------- 夢境：沈硯（綁定角色服務） ----------
  await p.evaluate(() => WarmthOS.nav('Dream.html', {}));
  const fr = await until(() => frameOf(p, 'Dream.html'), '打開夢境');
  await fr.waitForFunction(() => document.querySelector('#drview .dr-in [data-t], #drview .dr-hero'), null, { timeout: 20000 });
  await sleep(500);
  await newDream(p, fr, bound.id);
  await until(() => fr.evaluate(() => /用你自己的 AI（角色服務・m-bound）/.test(document.getElementById('drview').innerText)), '設定頁寫用角色服務');
  ok(/跟聊天一樣，用沈硯綁定的模型/.test(await text(fr, '#drview')), '夢的設定頁：寫「跟聊天一樣，用沈硯綁定的模型」、不扣虹幣');
  await checkDream(fr, '夢的設定（綁定的模型）');
  await fr.evaluate(() => { const i = document.querySelector('.dr-info'); if (i) i.scrollIntoView({ block: 'center' }); });
  await shot(p, tag + '-dream-bound-setup');
  let n0 = (await calls(p)).length;
  await tap(fr, '[data-t=start]');
  await until(async () => (await calls(p)).length > n0, '開場送出');
  let c = (await calls(p)).slice(-1)[0], b = (await bodies(p)).slice(-1)[0];
  ok(c.pid === pv.p2 && c.model === 'm-bound', '沈硯的夢：開場落在角色服務・m-bound', c);
  ok(b.characterId === bound.id && b.len === 'daily', '送出的 body 帶 characterId（沈硯）和聊天長度', b && { cid: b.characterId, len: b.len });
  ok(c.ywK === 'chat' && c.ywLen === 'daily' && c.purpose === 'task', '計價標記跟一般聊天一樣（ywK=chat、ywLen=daily）', c);
  ok(c.system.indexOf('【分級】') === 0, '系統提示第一段仍是【分級】', c.system.slice(0, 20));
  await until(() => fr.evaluate(() => document.querySelectorAll('.dr-msg.ta').length >= 1 && !document.querySelector('.dr-typing')), 'TA 的開場出現', 8000);
  await sleep(2800);
  await fr.locator('#drmsg').fill('你在等誰？');
  n0 = (await calls(p)).length;
  await tap(fr, '.dr-send');
  await until(async () => (await calls(p)).length > n0, '你的那句送出');
  c = (await calls(p)).slice(-1)[0];
  ok(c.pid === pv.p2 && c.model === 'm-bound', '沈硯的夢：每一句都落在角色服務', c);
  ok(!(await fr.evaluate(() => !!document.querySelector('.dr-open .dr-route'))), '綁定的模型用上了：夢的開頭不多寫提示');

  // ---------- 林見（沒綁定）→ 預設服務 ----------
  await sleep(2800);
  await tap(fr, '[data-t=back]');
  await newDream(p, fr, plain.id);
  ok(/用你自己的 AI（預設服務）/.test(await text(fr, '#drview')) && !/綁定的模型/.test(await text(fr, '#drview')), '林見（沒綁定）：設定頁寫預設服務，不提綁定');
  n0 = (await calls(p)).length;
  await tap(fr, '[data-t=start]');
  await until(async () => (await calls(p)).length > n0, '林見的開場送出');
  c = (await calls(p)).slice(-1)[0]; b = (await bodies(p)).slice(-1)[0];
  ok(c.pid === pv.p1 && c.model === 'm-default' && b.characterId === plain.id && c.ywK === 'chat', '林見的夢：落在預設服務・m-default（帶 characterId，計價一樣）', c);

  // ---------- 阿默（綁定的服務刪掉了）→ 預設服務，照實寫 ----------
  await sleep(2800);
  await tap(fr, '[data-t=back]');
  await newDream(p, fr, gone.id);
  await until(() => fr.evaluate(() => !!document.querySelector('.dr-info.dr-route')), '設定頁照實寫綁定的沒用上');
  const note = await text(fr, '.dr-info.dr-route');
  ok(/阿默綁定的模型沒用上/.test(note) && /已經刪掉了/.test(note) && /預設服務/.test(note) && /TA 用的模型/.test(note), '設定頁：寫綁定的服務刪了、改用預設服務、去哪裡重選', note);
  await checkDream(fr, '夢的設定（綁定的服務刪了）');
  await fr.evaluate(() => { const i = document.querySelector('.dr-info.dr-route'); if (i) i.scrollIntoView({ block: 'center' }); });
  await shot(p, tag + '-dream-fallback-setup');
  n0 = (await calls(p)).length;
  await tap(fr, '[data-t=start]');
  await until(async () => (await calls(p)).length > n0, '阿默的開場送出');
  c = (await calls(p)).slice(-1)[0];
  ok(c.pid === pv.p1 && c.ywK === 'chat', '阿默的夢：落在預設服務，計價照聊天', c);
  await until(() => fr.evaluate(() => !!document.querySelector('.dr-open .dr-route')), '夢的開頭寫綁定的沒用上', 8000);
  ok(/阿默綁定的模型沒用上/.test(await text(fr, '.dr-open .dr-route')), '夢的開頭：一直寫著綁定的模型沒用上');
  await sleep(2800);
  await fr.evaluate(() => { document.getElementById('drview').scrollTop = 0; });
  await checkDream(fr, '夢裡（綁定的服務刪了）');
  await shot(p, tag + '-dream-fallback-chat');
  const dreamId = await fr.evaluate(() => JSON.parse(YWDream.storage().getItem('warmth.dream.v1')).dreams.find((d) => d.world.name === '校園' && d.cname === '阿默').id);

  // ---------- 小劇場：一位（沈硯）→ 角色服務；兩位 → 預設 ----------
  await p.evaluate(() => WarmthOS.nav('Theater.html', {}));
  const tf = await until(() => frameOf(p, 'Theater.html'), '打開小劇場');
  await tf.waitForFunction(() => document.querySelector('#thview [data-t=pick]'), null, { timeout: 20000 });
  await sleep(500);
  await tap(tf, `[data-t=pick][data-id="${bound.id}"]`);
  await until(() => tf.evaluate(() => /用你自己的 AI（角色服務・m-bound）/.test(document.getElementById('thview').innerText)), '小劇場一位：寫用角色服務');
  ok(/跟聊天一樣，用沈硯綁定的模型/.test(await text(tf, '#thview')), '小劇場一位：寫「跟聊天一樣，用沈硯綁定的模型」');
  await tap(tf, '[data-t=src][data-k=chat]');   // 不讀聊天（測試角色沒有聊天），寫一句點子
  await tf.locator('#thidea').fill('下雨天一起被困在便利商店');
  n0 = (await calls(p)).length;
  await tap(tf, '[data-t=write]');
  await until(async () => (await calls(p)).length > n0, '小劇場一位：送出');
  c = (await calls(p)).slice(-1)[0]; b = (await bodies(p)).slice(-1)[0];
  ok(c.pid === pv.p2 && c.model === 'm-bound' && b.characterId === bound.id && c.ywK === 'chat' && c.ywLen === 'detailed', '小劇場一位：落在角色服務・m-bound，帶 characterId，計價照聊天長度', { c, cid: b.characterId });
  await until(() => tf.evaluate(() => document.querySelector('#thbusy') && document.querySelector('#thbusy').hidden), '寫好了', 10000);
  await tap(tf, '[data-t=side]');   // 我的作品
  await tap(tf, '[data-t=side]');   // 寫新的
  if (!(await tf.locator('[data-t=pick]').count())) await tap(tf, '[data-t=new]');
  const sel = await tf.evaluate(() => [...document.querySelectorAll('[data-t=pick][aria-pressed=true]')].map((x) => x.getAttribute('data-id')));
  if (sel.indexOf(bound.id) < 0) await tap(tf, `[data-t=pick][data-id="${bound.id}"]`);
  await tap(tf, `[data-t=pick][data-id="${plain.id}"]`);
  await until(() => tf.evaluate(() => !!document.querySelector('.th-info.th-route')), '兩位：寫明用預設');
  const tn = await text(tf, '.th-info.th-route');
  ok(/幾位角色一起寫：用預設的 AI/.test(tn) && /沈硯綁定的模型只在單獨寫/.test(tn) && /預設服務/.test(tn), '小劇場兩位：寫明綁定的模型這篇不用、用預設服務', tn);
  await checkTheater(tf, '小劇場兩位');
  await tf.evaluate(() => { const i = document.querySelector('.th-info.th-route'); if (i) i.scrollIntoView({ block: 'center' }); });
  await shot(p, tag + '-theater-multi');
  n0 = (await calls(p)).length;
  await tap(tf, '[data-t=write]');
  await until(async () => (await calls(p)).length > n0, '小劇場兩位：送出');
  c = (await calls(p)).slice(-1)[0]; b = (await bodies(p)).slice(-1)[0];
  ok(c.pid === pv.p1 && !b.characterId && c.ywK === 'chat', '小劇場兩位：落在預設服務、不帶 characterId', { c, cid: b.characterId });
  await until(() => tf.evaluate(() => document.querySelector('#thbusy').hidden), '寫好了', 10000);
  // 阿默一位的番外（綁定的服務刪了）：設定頁照實寫
  await tap(tf, '[data-t=side]'); await tap(tf, '[data-t=side]');
  if (!(await tf.locator('[data-t=pick]').count())) await tap(tf, '[data-t=new]');
  for (const id of await tf.evaluate(() => [...document.querySelectorAll('[data-t=pick][aria-pressed=true]')].map((x) => x.getAttribute('data-id')))) await tap(tf, `[data-t=pick][data-id="${id}"]`);
  await tap(tf, `[data-t=pick][data-id="${gone.id}"]`);
  await until(() => tf.evaluate(() => /阿默綁定的模型沒用上/.test((document.querySelector('.th-info.th-route') || {}).innerText || '')), '小劇場：阿默綁定的沒用上');
  await checkTheater(tf, '小劇場一位（綁定的服務刪了）');
  await tf.evaluate(() => { const i = document.querySelector('.th-info.th-route'); if (i) i.scrollIntoView({ block: 'center' }); });
  await shot(p, tag + '-theater-fallback');
  if (await tf.evaluate(() => { const b = document.querySelector('[data-t=src][data-k=chat]'); return b && b.getAttribute('aria-pressed') === 'true'; })) await tap(tf, '[data-t=src][data-k=chat]');
  await tf.locator('#thidea').fill('一起等末班車');
  n0 = (await calls(p)).length;
  await tap(tf, '[data-t=write]');
  await until(async () => (await calls(p)).length > n0, '阿默的番外送出');
  await until(() => tf.evaluate(() => document.querySelector('#thbusy').hidden), '寫好了', 10000);
  const itemId = await tf.evaluate((cid) => JSON.parse(localStorage.getItem('warmth.theater.v1')).items.find((x) => x.cids.length === 1 && x.cids[0] === cid).id, gone.id);

  // ---------- 阿默刪掉了：番外用預設服務。原來的夢只供回看 ----------
  const del = await api(p, '/api/characters/' + gone.id, { method: 'DELETE' });
  ok(del.status === 200, '刪掉阿默', del.status);
  await p.evaluate(() => WarmthOS.nav('Theater.html', {}));
  await sleep(1200);
  await tf.evaluate(() => document.dispatchEvent(new Event('wos:shown')));
  await sleep(900);
  await tap(tf, '[data-t=side]');
  if (!(await tf.locator(`[data-t=open][data-id="${itemId}"]`).count())) await tap(tf, '[data-t=side]');
  await tap(tf, `[data-t=open][data-id="${itemId}"]`);
  await tap(tf, '[data-t=regen]');
  n0 = (await calls(p)).length;
  await tap(tf, '#thsheet [data-s=ok]');
  await until(async () => (await calls(p)).length > n0, '刪掉的角色：番外重新生成送出');
  c = (await calls(p)).slice(-1)[0]; b = (await bodies(p)).slice(-1)[0];
  ok(c.pid === pv.p1 && b.characterId === gone.id, '刪掉的角色：番外重新生成用預設服務（id 照帶，後端當成沒帶）', c);
  await until(() => tf.evaluate(() => document.querySelector('#thbusy').hidden), '重新寫好了', 10000);
  ok(await until(() => tf.evaluate(() => /已經沒有這位角色/.test(document.getElementById('thtoast').textContent)), '小劇場提醒找不到這位角色', 9000), '刪掉的角色：小劇場重新寫好，並提醒「找不到這位角色，改用預設」');
  ok(await tf.evaluate((id) => { const it = JSON.parse(localStorage.getItem('warmth.theater.v1')).items.find((x) => x.id === id); return !!(it && it.old && it.text); }, itemId), '刪掉的角色：新的一版存好了，舊的一版留著');

  await p.evaluate(() => WarmthOS.nav('Dream.html', {}));
  await sleep(1200);
  await fr.evaluate(() => document.dispatchEvent(new Event('wos:shown')));
  await sleep(900);
  if (!(await fr.locator(`[data-t=open][data-id="${dreamId}"]`).count())) await tap(fr, '[data-t=back]');
  if (!(await fr.locator(`[data-t=open][data-id="${dreamId}"]`).count())) await tap(fr, '[data-t=side]');
  const line = `[data-t=open][data-id="${dreamId}"]`;
  const prior = await fr.evaluate(id => {
    const data = JSON.parse(YWDream.storage().getItem('warmth.dream.v1'));
    return data.dreams.find(d => d.id === id).msgs.map(m => m.t);
  }, dreamId);
  ok(prior.some(t => t.includes('今天的風很輕')), '原夢確實保存了開場');
  n0 = (await calls(p)).length;
  const sent = (await bodies(p)).length;
  ok(/只供回看/.test(await text(fr, line)), '角色刪除後，夢境清單標明只供回看');
  await tap(fr, line);
  await fr.locator('.dr-open').filter({ hasText: '只供回看' }).waitFor();
  const past = await fr.locator('#drview .dr-msg').allTextContents();
  const compact = t => t.replace(/\s+/g, '');
  ok(past.length === prior.length && prior.every((t, i) => compact(past[i]).includes(compact(t))), '回看保留全部原文和順序');
  ok(!await fr.locator('#drmsg, .dr-send, .dr-open .dr-route').count(), '回看不提供續寫輸入框、送出或替代模型');
  ok((await calls(p)).length === n0 && (await bodies(p)).length === sent, '回看沒有送出請求或啟動模型');
  await fr.evaluate(() => { document.getElementById('drview').scrollTop = 0; });
  await checkDream(fr, '夢裡（角色刪掉了）');
  await shot(p, tag + '-dream-char-gone');

  ok(errs.length === 0, '沒有頁面錯誤', errs);
  await ctx.close();
}

const chromium = await loadPlaywright();
const srv = await serve();
BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch();
try {
  await run(390, 844);
  await run(820, 1180);
} catch (e) { fail++; failed.push(String(e && e.message || e)); console.log('  ✗ ' + (e && e.stack || e)); }
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
console.log(fail ? '\n✗ ' + fail + ' 項沒過：\n  ' + failed.join('\n  ') : '\n✓ 全部 ' + pass + ' 項通過');
process.exit(fail ? 1 : 0);
