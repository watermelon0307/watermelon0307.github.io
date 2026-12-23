#!/usr/bin/env node
/* 角色生命檔案（2026-12-17）：在真的瀏覽器裡走一遍（Playwright／Chromium）
   用法
     node tools/lifefile-test/life.e2e.mjs                    （找不到 Playwright 時設 PLAYWRIGHT_MODULE）
     LIFE_SHOTS=資料夾 node tools/lifefile-test/life.e2e.mjs  截圖存到指定資料夾（沒給就放系統暫存）
   只連這個測試自己開的本機伺服器（其他網址一律擋掉）；沒有接模型，後端用內建的離線示範模型，而且這裡讀的東西都不該叫到它。
   1. 人生時間軸來回（手機 390 寬）：詳細創建填背景故事＋時間軸 → 建好 → 假裝這台沒有留建立時的內容 → 角色設定讀回節點、
      背景故事欄只剩本文 → 改別的欄位存、改時間軸存，都只有一段；舊角色（只有背景故事那段文字）讀回節點；讀不懂的舊背景一個字都不動
   2. GET /api/characters/:id/life（真的後端）：只讀（這位角色的資料沒被寫、沒有叫模型；用寫入的路由對照，確定攔得到）、
      翻頁、種類篩選、誰寫的、固定句不給內文、資料為什麼是空的、找不到回 404；匯出（/api/export）含足跡
   3. 重置關係（手機 390×844、iPad 820×1180）：確認畫面預設不清 TA 自己的生活、列出會清掉／會留著、版面不溢出、按鈕夠大；
      按重置之後生活紀錄還在；勾了「也一起清掉」再重置才清 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.LIFE_SHOTS ? resolve(process.env.LIFE_SHOTS) : mkdtempSync(join(tmpdir(), 'life-file-'));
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
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
function serve() {
  const srv = createServer((req, res) => {
    let p;
    try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400).end(); return; }
    let f = resolve(ROOT, '.' + p);
    if (f !== ROOT && !f.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
    try { if (statSync(f).isDirectory()) f = join(f, 'index.html'); } catch (e) { /* 下面會回 404 */ }
    let st; try { st = statSync(f); } catch (e) { res.writeHead(404).end(); return; }
    if (!st.isFile()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[extname(f).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache' });
    if (req.method === 'HEAD') { res.end(); return; }
    createReadStream(f).pipe(res);
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

/* ---------- 結果 ---------- */
let pass = 0, fail = 0; const failed = [];
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)))); } };
const eq = (a, b, label) => ok(JSON.stringify(a) === JSON.stringify(b), label, JSON.stringify(a) + '\n      應該：' + JSON.stringify(b));
const count = (s, part) => String(s).split(part).length - 1;

/* ---------- 開瀏覽器、進 App ---------- */
let BR, BASE;
async function open(w, h) {
  const ctx = await BR.newContext({ viewport: { width: w, height: h }, locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block' });
  const outside = [];
  await ctx.route('**/*', (r) => { const u = r.request().url(); if (u.startsWith(BASE + '/') || u.startsWith('data:') || u.startsWith('blob:')) return r.continue(); outside.push(u.slice(0, 80)); return r.abort(); });
  const p = await ctx.newPage(), errs = [];
  p.setDefaultTimeout(15000);
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.YWVecMemApp && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 });
  await sleep(1500);
  return { ctx, p, errs, outside };
}
function frameOf(p, name) { return p.frames().find((f) => f.url().indexOf('/os/' + name) >= 0) || null; }
async function page(p, name) {
  await p.evaluate((n) => WarmthOS.nav(n, {}), name);
  let fr = null;
  for (let i = 0; i < 100 && !fr; i++) { fr = frameOf(p, name); if (!fr) await sleep(100); }
  if (!fr) throw new Error('找不到頁面 ' + name);
  await fr.waitForLoadState('load', { timeout: 30000 }); await sleep(1200);   // 機器忙的時候，程式檔可能還沒載完
  return fr;
}
let shotN = 0;
const shot = async (p, name) => { shotN++; await sleep(400); const f = join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png'); await p.screenshot({ path: f }); return f; };
const api = (p, path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, opt || null]);
const byName = async (p, n) => ((await api(p, '/api/characters')).body || []).find((c) => c.name === n) || null;
const hubReady = (fr) => fr.waitForSelector('.ce-set .ce-head', { timeout: 15000 });
async function openSection(fr, k) { await fr.click('.ce-row[data-act="csec"][data-v="' + k + '"]'); await fr.waitForSelector('.cr-nav', { timeout: 8000 }); await sleep(250); }
async function saveForm(fr) { await fr.click('#foot [data-act="esave"]'); await fr.waitForSelector('.ce-ok', { timeout: 15000 }); await sleep(300); }
/** 打開某位角色的角色設定，而且這台沒有留建立時的內容（舊裝置、換手機、這個功能之前建的角色）：表單照角色資料讀回 */
async function openFresh(fr, id) {
  await fr.evaluate(() => localStorage.removeItem('warmth.char.src'));
  await fr.evaluate((id) => window.YWCharSet.open(id, 'ext'), id);
  await hubReady(fr); await sleep(300);
}
const tlFields = (fr) => fr.evaluate(() => [...document.querySelectorAll('[data-f^="timeline."][data-f$=".t"]')].map((t) => ({ p: (document.querySelector('[data-f="' + t.getAttribute('data-f').replace(/\.t$/, '.p') + '"]') || {}).value || '', t: t.value })));
const createChar = async (p, name, data) => { const r = await api(p, '/api/characters', { body: { name, kind: 'custom', data: { age: '24', relation: '朋友', persona: '話不多，記得每個人的口味。', ...data } } }); if (r.status !== 200) throw new Error('建立角色失敗 ' + r.status + ' ' + JSON.stringify(r.body)); return r.body.character || r.body; };

/* ================= 1. 人生時間軸來回 ================= */
async function timeline(p) {
  console.log('\n1. 人生時間軸：建立 → 角色設定（這台沒有留建立內容）→ 存（手機 390 寬）');
  let fr = await page(p, 'Create.html');
  await fr.evaluate(() => { const C = window.YWCreate; C.S.edit = null; C.S.d = null; C.S.view = 'entry'; C.render(); C.start('adv'); }); await sleep(300);
  await fr.fill('[data-f="name"]', '時間軸小澄'); await fr.fill('[data-f="age"]', '26');
  await fr.click('.cr-nav [data-v="life"]'); await sleep(250);
  await fr.fill('[data-f="background"]', '在港口長大，後來去台北念書。');
  await fr.fill('[data-f="timeline.0.t"]', '在外婆家的漁港長大');
  await fr.fill('[data-f="timeline.2.t"]', '第一次拿起相機\n拍了很多夜景');
  await shot(p, 'create-timeline');
  await fr.click('#bar [data-act="create"]'); await fr.waitForSelector('.cr-done', { timeout: 15000 }); await sleep(500);
  const ch = await byName(p, '時間軸小澄');
  const want = [{ p: '童年時期 · 0–6 歲', t: '在外婆家的漁港長大' }, { p: '少年時期 · 13–18 歲', t: '第一次拿起相機\n拍了很多夜景' }];
  ok(!!ch, '用詳細創建建好角色');
  eq(ch.data.timeline, want, '建立：時間軸存成 data.timeline（空的節點不存）');
  eq(ch.data.background, '在港口長大，後來去台北念書。\n人生時間軸：\n童年時期 · 0–6 歲：在外婆家的漁港長大\n少年時期 · 13–18 歲：第一次拿起相機\n拍了很多夜景', '建立：背景故事後面照舊接一段時間軸（聊天的提示詞讀得到）');

  await fr.evaluate(() => localStorage.removeItem('warmth.char.src'));
  await fr.click('.cr-done [data-act="cset"]'); await hubReady(fr);
  await openSection(fr, 'life');
  eq(await fr.inputValue('[data-f="background"]'), '在港口長大，後來去台北念書。', '角色設定：背景故事欄只剩本文（時間軸不會在背景故事裡再出現一次）');
  eq(await tlFields(fr), want, '角色設定：時間軸讀回兩個節點（時期、內容都對）');
  await shot(p, 'settings-timeline');

  await fr.click('.cr-nav [data-v="basic"]'); await sleep(250);
  await fr.fill('[data-f="occupation"]', '攝影助理');
  await saveForm(fr);
  let c2 = (await api(p, '/api/characters/' + ch.id)).body;
  eq([c2.data.occupation, c2.data.background, c2.data.timeline], ['攝影助理', ch.data.background, want], '只改職業再存：背景故事、時間軸一個字都沒變');

  await openFresh(fr, ch.id); await openSection(fr, 'life');
  eq(await tlFields(fr), want, '再打開一次：還是兩個節點');
  await fr.fill('[data-f="timeline.1.t"]', '迷上底片相機');
  await fr.click('[data-act="ladd"][data-f="timeline"]'); await sleep(200);
  await fr.fill('[data-f="timeline.2.p"]', '現在'); await fr.fill('[data-f="timeline.2.t"]', '在咖啡店打工，假日去拍港口');
  await saveForm(fr);
  c2 = (await api(p, '/api/characters/' + ch.id)).body;
  const want2 = [want[0], { p: '少年時期 · 13–18 歲', t: '迷上底片相機' }, { p: '現在', t: '在咖啡店打工，假日去拍港口' }];
  eq(c2.data.timeline, want2, '改時間軸再存：data.timeline 是新的三段');
  eq(c2.data.background, '在港口長大，後來去台北念書。\n人生時間軸：\n童年時期 · 0–6 歲：在外婆家的漁港長大\n少年時期 · 13–18 歲：迷上底片相機\n現在：在咖啡店打工，假日去拍港口', '背景故事：本文不動、時間軸只有一段（換成新的）');
  await openFresh(fr, ch.id); await openSection(fr, 'life');
  eq([await fr.inputValue('[data-f="background"]'), await tlFields(fr)], ['在港口長大，後來去台北念書。', want2], '存完再打開：一樣讀得回來');
  await fr.click('.cr-nav [data-v="basic"]'); await sleep(250);
  await fr.fill('[data-f="occupation"]', '攝影師');
  await saveForm(fr);
  c2 = (await api(p, '/api/characters/' + ch.id)).body;
  eq([count(c2.data.background, '人生時間軸：'), c2.data.timeline], [1, want2], '再存一次：還是只有一段');

  console.log('\n   舊角色（改版前建的，只有背景故事那段文字）');
  const legacyBg = '在海邊長大。\n人生時間軸：\n童年：在漁港長大\n大學：學攝影\n第二行';
  const old = await createChar(p, '舊時間軸阿禾', { background: legacyBg });
  ok(old.data.timeline === undefined, '（準備）角色資料沒有 data.timeline');
  await openFresh(fr, old.id); await openSection(fr, 'life');
  eq(await fr.inputValue('[data-f="background"]'), '在海邊長大。', '讀得懂的那段拆回節點，背景故事欄只剩本文');
  eq(await tlFields(fr), [{ p: '童年', t: '在漁港長大' }, { p: '大學', t: '學攝影\n第二行' }], '兩個節點（內容可以有好幾行）');
  await fr.click('.cr-nav [data-v="basic"]'); await sleep(250);
  await fr.fill('[data-f="occupation"]', '漁港導覽員');
  await saveForm(fr);
  let o2 = (await api(p, '/api/characters/' + old.id)).body;
  eq([o2.data.background, o2.data.timeline], [legacyBg, undefined], '只改職業：背景故事一個字都沒變，也沒有多存 data.timeline');
  await openFresh(fr, old.id); await openSection(fr, 'life');
  await fr.fill('[data-f="timeline.0.t"]', '在漁港長大，常幫忙補網');
  await saveForm(fr);
  o2 = (await api(p, '/api/characters/' + old.id)).body;
  eq(o2.data.timeline, [{ p: '童年', t: '在漁港長大，常幫忙補網' }, { p: '大學', t: '學攝影\n第二行' }], '改了時間軸：這時起存成 data.timeline');
  eq(o2.data.background, '在海邊長大。\n人生時間軸：\n童年：在漁港長大，常幫忙補網\n大學：學攝影\n第二行', '背景故事：還是只有一段');

  const messyBg = '本文。\n人生時間軸：\n這段是隨手寫的筆記沒有冒號\n童年：在海邊';
  const messy = await createChar(p, '讀不懂的阿青', { background: messyBg });
  await openFresh(fr, messy.id); await openSection(fr, 'life');
  eq(await fr.inputValue('[data-f="background"]'), messyBg, '讀不懂的那段：背景故事欄照原文整段顯示');
  ok((await tlFields(fr)).every((x) => !x.t), '時間軸是空白的預設節點（沒有亂拆）', await tlFields(fr));
  await fr.click('.cr-nav [data-v="basic"]'); await sleep(250);
  await fr.fill('[data-f="occupation"]', '書店店員');
  await saveForm(fr);
  const m2 = (await api(p, '/api/characters/' + messy.id)).body;
  eq([m2.data.background, m2.data.timeline], [messyBg, undefined], '存了之後：原文一個字都不動');
  return ch;
}

/* ================= 2. GET /api/characters/:id/life ================= */
const DAY = 864e5;
async function seedLife(p, id, T0) {
  await p.evaluate(({ id, T0, DAY }) => {
    const db = YWVecMemApp.db;
    const doc = {
      version: 1, bornAt: T0, cursor: T0, interestsAt: T0, interests: { 攝影: 72, 咖啡: 31 }, interestHistory: [{ at: T0, interests: [{ name: '攝影', value: 60, loved: true }] }],
      goals: [{ id: 'goal-life-1', type: '技能', title: '把攝影練得更好', progress: 2, total: 6, deadline: T0 + 40 * DAY, createdAt: T0 }],
      artifacts: [{ id: 'ar-a', title: '港口的夜', form: '短文', text: '那天港口很安靜。', at: T0 + DAY, goalId: 'goal-a', goalType: '創作', src: 'ai' }, { id: 'ar-b', title: '固定的一篇', form: '短文', text: '固定句', at: T0 + 2 * DAY, goalId: 'goal-b', goalType: '創作', src: 'template' }],
      self: [{ version: 1, base: '我是慢熱的人', current: '最近常笑', unsure: '', at: T0, vetoed: false }, { version: 2, base: '固定的一句', current: '', unsure: '', at: T0 + DAY, vetoed: false, src: 'template' }],
      dreams: [{ id: 'dr-1', kind: 'dream', depth: 'light', dream: '夢到港口', image: '燈塔', residue: '', at: T0 + DAY, wokeAt: null }],
      preoccupations: [{ text: '你說工作很累', createdAt: T0, weight: 0.5 }], valenceShift: -0.1,
      thoughts: { fleeting: [{ text: '不知道「面試」後來怎麼樣了', source: 'hook', at: T0 }], lingering: [] }
    };
    db.run('INSERT INTO inner_state(character_id, data, updated_at) VALUES(?,?,?) ON CONFLICT(character_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at', id, JSON.stringify(doc), T0);
    const fp = [['fp_life_' + id + '_a', 'life', T0 + 10, null, '沿著河堤走'], ['fp_life_' + id + '_b', 'life', T0 + 10, 'template', '固定句'], ['fp_life_' + id + '_c', 'life', T0 + 10, 'ai', '拍了晚霞'], ['fp_art_' + id + '_goal-a', 'artifact', T0 + 20, 'ai', '那天港口很安靜。'], ['fp_goal_' + id + '_goal-a', 'growth', T0 + 30, 'record', '創作・5/5'], ['fp_out_' + id, 'outing', T0 + 40, null, '一起去看海']];
    for (const [fid, kind, at, src, detail] of fp) db.run('INSERT OR IGNORE INTO footprints(id, character_id, kind, title, detail, created_at, src) VALUES(?,?,?,?,?,?,?)', fid, id, kind, kind + '的標題', detail, at, src);
    db.run('INSERT INTO relationship(character_id, points, stage, stage_since, events) VALUES(?,?,?,?,?) ON CONFLICT(character_id) DO UPDATE SET points = excluded.points', id, 120, 1, T0, '[]');
  }, { id, T0, DAY });
}
/** 只在這一段時間記下：寫資料庫的 SQL（帶著參數）、叫模型的次數 */
const spyOn = (p) => p.evaluate(() => {
  const app = YWVecMemApp, db = app.db;
  window.__spy = { writes: [], llm: 0 };
  if (!window.__spyInstalled) {
    window.__spyInstalled = true;
    const run = db.run.bind(db), exec = db.raw.exec.bind(db.raw), get = app.llm.get.bind(app.llm);
    db.run = (s, ...a) => { if (window.__spy) window.__spy.writes.push([String(s).slice(0, 120), a.map((x) => String(x).slice(0, 60))]); return run(s, ...a); };
    db.raw.exec = (s, ...a) => { if (window.__spy && !/^\s*(BEGIN|COMMIT|SAVEPOINT|RELEASE|ROLLBACK)/i.test(s)) window.__spy.writes.push([String(s).slice(0, 120), []]); return exec(s, ...a); };
    app.llm.get = (o) => { const pv = get(o); return new Proxy(pv, { get(t, k) { const v = t[k]; if (typeof v === 'function') return (...a) => { if (['stream', 'complete', 'chat', 'generate', 'embed', 'simulateTools'].includes(k) && window.__spy) window.__spy.llm++; return v.apply(t, a); }; return v; } }); };
  }
});
const spied = (p, id) => p.evaluate((id) => { const s = window.__spy || { writes: [], llm: 0 }; window.__spy = null; return { llm: s.llm, mine: s.writes.filter((w) => w[1].some((x) => x.indexOf(id) >= 0) || w[0].indexOf(id) >= 0), all: s.writes.length }; }, id);
const rowsOf = (p, id) => p.evaluate((id) => { const db = YWVecMemApp.db; return JSON.stringify([db.all('SELECT * FROM inner_state WHERE character_id = ?', id), db.all('SELECT * FROM footprints WHERE character_id = ? ORDER BY id', id), db.all('SELECT * FROM relationship WHERE character_id = ?', id)]); }, id);

async function lifeApi(p) {
  console.log('\n2. GET /api/characters/:id/life（真的後端）');
  const T0 = Date.now() - 20 * DAY;
  const ch = await createChar(p, '生命檔案小禾', { background: '在山城長大。\n人生時間軸：\n童年：在山城長大\n大學：學設計', likes: ['攝影'], secrets: [{ text: '說出口的秘密', revealed: true }, { text: '還沒說的', revealed: false }] });
  await seedLife(p, ch.id, T0);
  const before = await rowsOf(p, ch.id);
  await spyOn(p);
  const r = await api(p, '/api/characters/' + ch.id + '/life?limit=2');
  const sp = await spied(p, ch.id);
  ok(r.status === 200, '讀得到（200）', r.status);
  eq([sp.llm, sp.mine], [0, []], '只讀：沒有叫模型、沒有寫這位角色的任何資料');
  eq(await rowsOf(p, ch.id), before, '內心生活、足跡、關係那幾列跟讀之前一模一樣');
  const v = r.body;
  eq([v.story.background, v.story.timeline, v.story.timelineFrom], ['在山城長大。', [{ p: '童年', t: '在山城長大' }, { p: '大學', t: '學設計' }], 'background'], '人生故事：背景故事與時間軸（舊角色從背景故事讀）');
  eq([v.story.secrets, v.story.secretsKept], [[{ text: '說出口的秘密' }], 1], '秘密只給已經說出口的');
  eq(v.growth.self.map((x) => [x.version, x.src, x.base, !!x.hidden]), [[2, 'template', '', true], [1, 'unknown', '我是慢熱的人', false]], 'TA 眼中的自己：新到舊；固定句不給內文；舊的標 unknown');
  ok(v.growth.relationship && v.growth.relationship.started === true && v.growth.relationship.points === 120 && Array.isArray(v.growth.relationship.stageNames), '關係：進度、階段名稱（照存著的那一列算）', v.growth.relationship);
  eq(v.growth.interestHistory.length, 1, '興趣每週紀錄');
  eq([v.experiences.items.map((x) => x.kind), v.experiences.total], [['outing', 'growth'], 6], '經歷：新到舊、一頁 2 筆、總共 6 筆');
  let pg = v.experiences, seen = [];
  while (pg) { seen.push(...pg.items.map((x) => x.id)); pg = pg.next ? (await api(p, '/api/characters/' + ch.id + '/life?limit=2&before=' + encodeURIComponent(pg.next))).body.experiences : null; }
  eq(seen, ['fp_out_' + ch.id, 'fp_goal_' + ch.id + '_goal-a', 'fp_art_' + ch.id + '_goal-a', 'fp_life_' + ch.id + '_c', 'fp_life_' + ch.id + '_b', 'fp_life_' + ch.id + '_a'], '翻頁：同一毫秒的三筆也不漏不重複');
  const lf = (await api(p, '/api/characters/' + ch.id + '/life?kinds=life')).body.experiences.items;
  eq(lf.map((x) => [x.src, x.detail, !!x.hidden]), [['ai', '拍了晚霞', false], ['template', '', true], ['unknown', '沿著河堤走', false]], '只看生活足跡；每筆標誰寫的，固定句只留標題日期');
  eq(v.artifacts.map((x) => [x.id, x.src, x.text, !!x.hidden]), [['ar-b', 'template', '', true], ['ar-a', 'ai', '那天港口很安靜。', false]], '作品：新到舊，固定句不給內文');
  eq([v.interests[0], v.goals[0].title, v.goals[0].progress, v.dreams.length, v.dreams[0].src], [{ name: '攝影', value: 72, loved: true }, '把攝影練得更好', 2, 1, 'unknown'], '興趣、目標進度、夢');
  ok(v.engine.why.includes('unchatted') && v.engine.why.includes('noModel') && v.engine.started === true, '資料可能是空的原因：還沒在私聊說過話、沒接上真的模型', v.engine);
  eq((await api(p, '/api/characters/nobody_here/life')).status, 404, '找不到的角色回 404');

  // 對照：寫入的路由確實攔得到（證明上面「沒有寫」不是攔不到）
  await spyOn(p);
  await api(p, '/api/characters/' + ch.id, { method: 'PUT', body: { data: { occupation: '設計師' } } });
  const ctl = await spied(p, ch.id);
  ok(ctl.mine.length > 0, '（對照）改角色資料的路由會被記到寫入', ctl);

  const ex = await api(p, '/api/export');
  ok(ex.status === 200 && Array.isArray(ex.body.footprints) && ex.body.footprints.some((f) => f.id === 'fp_goal_' + ch.id + '_goal-a' && f.src === 'record'), '匯出（/api/export）含足跡（連同誰寫的）');
  return ch;
}

/* ================= 3. 重置關係 ================= */
async function chatOf(p, name) {
  const mf = await page(p, 'Main.dc.html');
  await sleep(1200);
  let k = null;
  for (let i = 0; i < 40 && !k; i++) {
    k = await mf.evaluate((n) => { const I = WOS.instance(), L = I && I.__live; if (!L || !L.charOf) return null; const k = Object.keys(L.charOf).find((x) => L.charOf[x] && L.charOf[x].name === n); if (k) I.openChat(k); return k || null; }, name);
    if (!k) await sleep(250);
  }
  if (!k) throw new Error('聊天列表裡找不到 ' + name);
  await sleep(1200);
  return { mf, k };
}
async function openReset(mf, k) {
  await mf.evaluate((k) => WOS.instance().__relSheet(k), k);
  await mf.waitForSelector('.xm-sheet.in [data-xm="reset"]', { timeout: 8000 }); await sleep(300);
  await mf.click('.xm-sheet.in [data-xm="reset"]');
  await mf.waitForSelector('.xm-sheet.in .xm-tg[data-k="life"]', { timeout: 8000 }); await sleep(800);
}
const sheetState = (mf) => mf.evaluate(() => {
  const s = document.querySelector('.xm-sheet.in'), card = s && s.querySelector('.xm-card');
  if (!card) return null;
  const lists = [...card.querySelectorAll('.xm-rl')].map((u) => ({ lose: u.classList.contains('lose'), items: [...u.querySelectorAll('li')].map((li) => li.textContent) }));
  const small = [...card.querySelectorAll('button')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 44).map((b) => (b.textContent || '').trim().slice(0, 12) + ' ' + Math.round(b.getBoundingClientRect().height));
  const cr = card.getBoundingClientRect(), over = [...card.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > cr.right + 1 || r.left < cr.left - 1); }).map((e) => e.className || e.tagName).slice(0, 5);
  return { life: card.querySelector('.xm-tg[data-k="life"]').getAttribute('aria-checked'), lifeLabel: card.querySelector('.xm-tg[data-k="life"] b').textContent, mem: card.querySelector('.xm-tg[data-k="mem"]').getAttribute('aria-checked'), lose: (lists.find((l) => l.lose) || {}).items, kept: (lists.find((l) => !l.lose) || {}).items, small, over, hscroll: card.scrollWidth > card.clientWidth + 1, text: card.innerText };
});
const LIFE = 'TA 自己的生活紀錄：興趣、目標、作品、TA 眼中的自己、夢、生活足跡';
const PRE_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'api.open-meteo.com'];

async function resetFlow(p, ch, tag) {
  console.log('\n3. 重置關係（' + tag + '）');
  const T0 = Date.now() - 20 * DAY;
  await seedLife(p, ch.id, T0);
  const { mf, k } = await chatOf(p, ch.name);
  await openReset(mf, k);
  let s = await sheetState(mf);
  eq([s.life, s.mem], ['false', 'true'], '「TA 自己的生活紀錄…也一起清掉」預設不勾；「保留 TA 記得的事」預設勾著');
  eq(s.lifeLabel, 'TA 自己的生活紀錄（興趣、作品、TA 眼中的自己、夢）也一起清掉', '開關的字照規格');
  eq(s.lose, ['好感和關係進度', '你們的約定', 'TA 現在的情緒', 'TA 心裡和你有關的心事、念頭，還有想問你後來怎麼樣的事', '聊天紀錄'], '「會清掉」逐項列出');
  eq(s.kept, ['TA 記得的事', LIFE, '角色設定（人設、背景故事、人生時間軸）'], '「會留著」：記得的事、TA 自己的生活紀錄、角色設定');
  ok(!/[他她]/.test(s.text), '文案不用他／她', s.text);
  eq([s.small, s.over, s.hscroll], [[], [], false], '版面：每顆按鈕至少 44px 高、沒有東西超出卡片、不能左右捲');
  await shot(p, 'reset-default-' + tag);
  await mf.evaluate(() => { const c = document.querySelector('.xm-sheet.in .xm-card'); c.scrollTop = c.scrollHeight; }); await shot(p, 'reset-default-bottom-' + tag);
  await mf.click('.xm-sheet.in .xm-tg[data-k="life"]'); await sleep(300);
  s = await sheetState(mf);
  eq([s.life, s.lose[s.lose.length - 1], s.kept], ['true', LIFE, ['TA 記得的事', '角色設定（人設、背景故事、人生時間軸）']], '打開開關：生活紀錄移到「會清掉」');
  await mf.click('.xm-sheet.in .xm-tg[data-k="mem"]'); await sleep(300);
  s = await sheetState(mf);
  eq([s.mem, s.lose.includes('TA 記得的事'), s.kept], ['false', true, ['角色設定（人設、背景故事、人生時間軸）']], '關掉「保留 TA 記得的事」：記得的事也移到「會清掉」');
  await mf.evaluate(() => { const c = document.querySelector('.xm-sheet.in .xm-card'); c.scrollTop = 0; });
  await shot(p, 'reset-both-on-' + tag);
  await mf.click('.xm-sheet.in .xm-tg[data-k="life"]'); await sleep(200);
  await mf.click('.xm-sheet.in .xm-tg[data-k="mem"]'); await sleep(200);
  s = await sheetState(mf);
  eq([s.life, s.mem], ['false', 'true'], '兩個開關都能切回來');
  if (tag !== 'phone') { await mf.click('.xm-sheet.in [data-xm="close"][data-first]'); await sleep(400); return; }

  // 預設（不勾）按重置：TA 自己的生活還在
  await mf.click('.xm-sheet.in [data-xm="ok"]');
  await sleep(1500);
  let v = (await api(p, '/api/characters/' + ch.id + '/life')).body;
  ok(v.engine.started && v.interests.length === 2 && v.artifacts.length === 2 && v.growth.self.length === 2 && v.dreams.length === 1 && v.goals.length === 1, '按重置（沒勾）：興趣、目標、作品、TA 眼中的自己、夢都還在', { i: v.interests, a: v.artifacts.length, s: v.growth.self.length, d: v.dreams.length, g: v.goals.length });
  eq(v.experiences.total, 6, '足跡都還在');
  ok(v.growth.relationship.started === false && v.growth.relationship.points === 0, '關係進度回到剛認識', v.growth.relationship);
  const inner = await p.evaluate((id) => JSON.parse(YWVecMemApp.db.get('SELECT data FROM inner_state WHERE character_id = ?', id).data), ch.id);
  eq([inner.preoccupations, inner.thoughts.fleeting.filter((x) => x.source === 'hook')], [[], []], '內心生活裡和你有關的心事、想追問你的念頭清掉了');

  // 勾了再重置：整份清掉
  await openReset(mf, k);
  await mf.click('.xm-sheet.in .xm-tg[data-k="life"]'); await sleep(250);
  await mf.click('.xm-sheet.in [data-xm="ok"]');
  await sleep(1500);
  v = (await api(p, '/api/characters/' + ch.id + '/life')).body;
  eq([v.engine.started, v.interests, v.artifacts, v.growth.self, v.dreams, v.goals], [false, [], [], [], [], []], '勾了「也一起清掉」再重置：TA 自己的生活紀錄清掉了');
  eq(v.experiences.items.map((x) => x.kind), ['outing'], '引擎寫的生活／作品／成長足跡刪掉；一起去看海的足跡還在');
  await shot(p, 'reset-after-' + tag);
}

/* ================= 跑 ================= */
const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const A = await open(390, 844);
  await timeline(A.p);
  const ch = await lifeApi(A.p);
  await resetFlow(A.p, ch, 'phone');
  eq(A.errs, [], '手機：沒有程式錯誤');
  // 測試把所有外連都擋掉；字型與天氣是 App 原本就有的外連（和這次改動無關），其他主機一個都不該出現
  eq([...new Set(A.outside.map((u) => new URL(u).host))].filter((h) => !PRE_HOSTS.includes(h)), [], '除了原本就有的字型、天氣，沒有連到本機以外的地方');
  await A.ctx.close();

  const B = await open(820, 1180);
  const pad = await createChar(B.p, '平板上的小禾', {});
  await resetFlow(B.p, pad, 'ipad');
  eq(B.errs, [], 'iPad：沒有程式錯誤');
  await B.ctx.close();
} catch (e) { fail++; failed.push('測試中斷：' + (e && e.message)); console.log('  ✗ 測試中斷：' + (e && e.stack || e)); }
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
console.log('結果：' + pass + ' 項通過，' + fail + ' 項失敗' + (fail ? '\n沒過的：\n  ' + failed.join('\n  ') : ''));
process.exit(fail ? 1 : 0);
