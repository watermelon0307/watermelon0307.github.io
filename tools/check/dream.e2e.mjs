/* 夢境資料安全，真的瀏覽器（手機 390×844、iPad 820×1180）：node tools/check/dream.e2e.mjs
   DREAM_SHOTS=資料夾 存截圖。模型請求在外殼的 fetch 攔下（不連外）：/api/providers 假裝接了自己的模型，/api/ai/design 由測試決定什麼時候回。
   - 已經有 40 個夢，從畫面做第 41 個：41 個都在，跳出「夢存得有點多了」＋「匯出 JSON」「封存舊的夢」
   - 匯出 JSON 真的下載一個檔案（含封存）；封存舊的夢、封存的夢清單、拿回來
   - 換一個回覆：等待中舊的那句還在；「■ 停」讓外殼 fetch 的 signal 變成 aborted（AbortSignal 從 iframe 傳到外殼也有效），舊的留著
   - 9 千字的角色設定：送出的系統提示第一段是【分級】，夢裡寫「部分設定因長度未送出」
   - 刪除的確認寫明會同步到雲端存檔；回到夢裡先問、小記留著；示範句標「示範」
   - 每個畫面：沒有左右捲動、新加的按鈕至少 44px、字至少 11px
   - 世界線（2026-12-17）：聊天資料卡「進入夢境」寫真的世界線數、打開 TA 的世界線；換一條後兩條的對話分開；開一條新的「現代」（標「範例」）；
     生命檔案的「TA 的其他世界線」列出來、點一條在夢境打開那一條。
   - 每條世界線自己記得的事（2026-12-17）：很長的校園線照實說前面幾句 TA 看不到；「讓 AI 整理」先說費用、存成 AI 生成；
     選這條線的性格版本（真的 /versions 建的）和人格調配槽（外殼真的 YWPersona）；校園線送出的帶自己的經歷、版本、槽，【分級】第一段；
     換到奇幻線送出的沒有校園線的經歷；自己寫的標「作者設定」；新的世界線可以選人格。
   - 世界書（2026-12-17）：在世界書（真的 WorldBook.html）把詞條綁到校園線，存進真的資料庫；夢裡回覆前問真的 /api/world-studio/dream：
     校園線送出的帶綁了這條線和「校園」的詞條，奇幻線的沒有，沒綁的主線設定兩條都不帶；刪掉的線在世界書寫「這條線已刪除」、綁定留著；
     觸發測試裡主線聊天看到「只用在夢境的世界線」；從世界書改了綁定回到夢裡會重數。
   DREAM_ONLY=safety、lines、memo 或 world 只跑其中一段 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.DREAM_SHOTS ? resolve(process.env.DREAM_SHOTS) : mkdtempSync(join(tmpdir(), 'dream-'));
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
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 400))); } };
async function until(fn, label, ms = 12000) {
  const t = Date.now(); let last;
  while (Date.now() - t < ms) { try { last = await fn(); if (last) return last; } catch (e) { last = e && e.message; } await sleep(120); }
  throw new Error('等不到：' + label + (last ? '（' + String(last).slice(0, 160) + '）' : ''));
}

let BR, BASE;
async function open(w, h) {
  const ctx = await BR.newContext({ viewport: { width: w, height: h }, locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block', acceptDownloads: true });
  await ctx.route('**/*', (r) => { const u = r.request().url(); if (u.startsWith(BASE + '/') || u.startsWith('data:') || u.startsWith('blob:')) return r.continue(); return r.abort(); });
  const p = await ctx.newPage(), errs = [];
  p.setDefaultTimeout(15000);
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', 'warmth.tutorial': JSON.stringify({ steps: {}, hints: false }), yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 });
  await sleep(1200);
  // 外殼的 fetch：模型請求由測試決定什麼時候回，記下 signal
  await p.evaluate(() => {
    const orig = window.fetch, Q = window.__dr = { reqs: [], auto: null };
    const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'Content-Type': 'application/json' } });
    window.fetch = function (input, init) {
      const u = typeof input === 'string' ? input : input && input.url;
      if (u === '/api/providers') return Promise.resolve(json({ providers: [{ id: 'p1', name: '測試模型', preset: 'openai', baseUrl: 'https://example.invalid' }], defaultId: 'p1', active: { provider: 'openai' } }));
      if (u === '/api/ai/design') {
        const body = JSON.parse(init.body);
        return new Promise((res, rej) => {
          const r = { body, signal: init.signal || null, aborted: false, done: false };
          r.reply = (text) => { if (r.done) return; r.done = true; res(json({ text })); };
          if (init.signal) init.signal.addEventListener('abort', () => { r.aborted = true; if (!r.done) { r.done = true; rej(new DOMException('aborted', 'AbortError')); } });
          Q.reqs.push(r);
          if (Q.auto) setTimeout(() => r.reply(Q.auto(body)), 60);
        });
      }
      return orig.apply(this, arguments);
    };
  });
  return { ctx, p, errs };
}
const api = (p, path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, opt || null]);
function frameOf(p, name) { return p.frames().find((f) => f.url().indexOf('/os/' + name) >= 0) || null; }
let shotN = 0;
const shot = async (p, name) => { shotN++; await sleep(450); const f = join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png'); await p.screenshot({ path: f }); return f; };
const reqs = (p) => p.evaluate(() => window.__dr.reqs.map((r) => ({ aborted: r.aborted, done: r.done, hasSignal: !!r.signal, sigAborted: !!(r.signal && r.signal.aborted), system: r.body.system, prompt: r.body.prompt })));
const replyLast = (p, text) => p.evaluate((t) => { const q = window.__dr.reqs; q[q.length - 1].reply(t); }, text);
// 夢的存檔：搬進資料庫之後讀寫 YWDream.storage()（資料庫那一份；HANDOVER 7ax），不是 localStorage
const stored = (fr) => fr.evaluate(() => JSON.parse(YWDream.storage().getItem('warmth.dream.v1') || 'null'));
const storedArc = (fr) => fr.evaluate(() => JSON.parse(YWDream.storage().getItem('warmth.dream.archive.v1') || 'null'));
// These historical fixtures deliberately predate the test run. Use the
// original character birth for their owner, as for an imported save. A
// later re-creation is covered separately in dream-identity.e2e.mjs.
const backdateFixtureOwners = (p, ids) => p.evaluate(ids=>{
  YWVecMemApp.db.tx(()=>{
    for(const id of ids) YWVecMemApp.db.run('UPDATE characters SET created_at=? WHERE id=?',1600000000000,id);
  });
},[...new Set(ids)]);
const seedDreams = async (p, ds) => {
  await backdateFixtureOwners(p,ds.map(d=>d.cid));
  await p.evaluate(ds=>YWDream.storage().setItem('warmth.dream.v1',JSON.stringify({v:1,dreams:ds,mem:{}})),ds);
};
const tap = async (fr, sel) => { await fr.locator(sel).first().click(); await sleep(250); };
const sheetText = (fr) => fr.evaluate(() => (document.querySelector('#drsheet .dr-sheet') || {}).innerText || '');
const layout = (fr) => fr.evaluate(() => {
  const vw = innerWidth, root = document.getElementById('drroot'), view = document.getElementById('drview');
  const over = view.scrollWidth > view.clientWidth + 1 || document.documentElement.scrollWidth > vw + 1;
  const sel = '.dr-over .dr-link, .dr-row, .dr-retry .dr-inl, .dr-wake .dr-inl, .dr-sheet .dr-btn, .dr-sheet .dr-ghost';
  const small = [...root.querySelectorAll(sel)].filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.height < 43.5 || r.width < 43.5); }).map((b) => (b.textContent || '').trim().slice(0, 12) + ' ' + Math.round(b.getBoundingClientRect().width) + '×' + Math.round(b.getBoundingClientRect().height));
  const tiny = [...root.querySelectorAll('.dr-tag, .dr-cut, .dr-cut *, .dr-oldnote, .dr-over p, .dr-row small, .dr-wake small')].filter((e) => e.getBoundingClientRect().width && parseFloat(getComputedStyle(e).fontSize) < 11).map((e) => e.className + ' ' + getComputedStyle(e).fontSize).slice(0, 5);
  const heShe = /[他她]/.test(root.innerText.replace(/其他/g, ''));
  return { over, small, tiny, heShe };
});
async function checkLayout(fr, label) {
  const L = await layout(fr);
  ok(!L.over, label + '：沒有左右捲動', L);
  ok(!L.small.length, label + '：按鈕至少 44px', L.small);
  ok(!L.tiny.length, label + '：字至少 11px', L.tiny);
  ok(!L.heShe, label + '：沒有「他／她」');
}
const dream = (i, cid, cname, extra) => Object.assign({ id: 'seed' + i, cid, cname, at: 1700000000000 + i * 3600000, upd: 1700000000000 + i * 3600000, len: 'daily', wall: ['abyss', 'vapor', 'gothic-live', 'valentine'][i % 4], hue: '170,160,240', world: { tpl: 'custom', name: '舊夢 ' + (i + 1), desc: '測試用的夢', me: '旅人', ta: '嚮導', open: '雨夜', style: 'warm' }, msgs: [{ id: 'mu' + i, r: 'u', t: '你好', at: 1 }, { id: 'ma' + i, r: 'a', t: '（抬頭看你）「你來了。」', at: 2 }] }, extra || {});

async function run(w, h) {
  const tag = w + 'x' + h;
  console.log('\n' + (w < 600 ? '手機' : 'iPad') + ' ' + w + '×' + h);
  const { ctx, p, errs } = await open(w, h);
  // 一位 9 千字設定的角色＋一位普通的
  const long = (n, s) => s.repeat(Math.ceil(n / s.length)).slice(0, n);
  const mk = async (name, data) => { const r = await api(p, '/api/characters', { body: { name, kind: 'custom', data } }); return r.body.character || r.body; };
  const big = await mk('長設定的澄', { age: '27', personality: long(3000, '安靜、慢熱、記得每個細節。'), background: long(3000, '在海邊小鎮長大，後來到城市做修復師。'), story: long(3000, '十年前的夏天，TA 錯過了一班船。'), speech: '說話很慢' });
  const plain = await mk('林見', { age: '25', personality: '開朗，愛吐槽' });
  ok(big && big.id && plain && plain.id, '建立兩位測試角色');
  // 40 個舊夢（第 41 個從畫面做）
  // 40 個舊夢放在 localStorage（還沒搬的使用者）：搬進資料庫、核對一樣，localStorage 的原檔留著
  await backdateFixtureOwners(p,[plain.id]);
  const seed40 = JSON.stringify({ v: 1, dreams: Array.from({ length: 40 }, (_, i) => dream(i, plain.id, plain.name)), mem: {} });
  await p.evaluate((raw) => localStorage.setItem('warmth.dream.v1', raw), seed40);
  const mv = await p.evaluate(() => { const w = YWDreamDB.move(); return { w, info: YWDreamDB.info() }; });
  ok(mv.w === 'db' && mv.info.db.lines === 40 && mv.info.db.msgs === 80 && mv.info.local.lines === 40 && mv.info.local.msgs === 80, '40 個夢搬進資料庫：條數、句數跟 localStorage 那份一樣', mv);
  ok(await p.evaluate((raw) => localStorage.getItem('warmth.dream.v1') === raw && YWDream.where() === 'db', seed40), 'localStorage 的原檔一個字都沒動，夢境改讀資料庫');
  await p.evaluate(() => WarmthOS.nav('Dream.html', {}));
  const fr = await until(() => frameOf(p, 'Dream.html'), '打開夢境');
  await fr.waitForFunction(() => document.querySelector('#drview .dr-list'), null, { timeout: 20000 });
  await sleep(600);
  ok(await fr.evaluate(() => !document.querySelector('.dr-over')), '40 個夢：還沒超過，沒有提示');
  await checkLayout(fr, '我的夢');

  // ---------- 第 41 個夢 ----------
  await tap(fr, '[data-t=new]');
  await tap(fr, `[data-t=pick][data-id="${plain.id}"]`);
  await tap(fr, '[data-t=next]');
  await tap(fr, '[data-t=tpl][data-id=campus]');
  await tap(fr, '[data-t=start]');
  await until(async () => (await reqs(p)).length === 1, '開場送出');
  await replyLast(p, '（社團博覽會的攤位前，林見蹲下來幫你撿傳單。）「欸，你也是被學長抓來顧攤的？」');
  await until(() => fr.evaluate(() => /夢存得有點多了/.test((document.querySelector('#drsheet') || {}).innerText || '')), '跳出超過上限的提示', 8000);
  let s = await stored(fr);
  ok(s.dreams.length === 41 && s.dreams.some((d) => d.id === 'seed0'), '第 41 個夢：41 個都在、最舊的沒被刪', s.dreams.length);
  const st = await sheetText(fr);
  ok(/41 個夢/.test(st) && /沒有刪掉任何一個/.test(st) && /匯出 JSON/.test(st) && /封存舊的夢/.test(st), '提示照實說：41 個、沒刪；兩個動作', st.slice(0, 160));
  await checkLayout(fr, '超過上限的提示');
  await shot(p, tag + '-over-prompt');
  // 匯出 JSON
  const dl = p.waitForEvent('download', { timeout: 8000 });
  await tap(fr, '#drsheet [data-s=export]');
  const file = await dl;
  ok(/^warmth-dreams-\d{4}-\d{2}-\d{2}\.json$/.test(file.suggestedFilename()), '匯出 JSON：下載 ' + file.suggestedFilename());
  const got = JSON.parse(readFileSync(await file.path(), 'utf8'));
  ok(got.app === 'warmth.dream' && got.dreams.length === 41 && Array.isArray(got.archive), '匯出的檔案有 41 個夢＋封存', { app: got.app, n: got.dreams && got.dreams.length });
  // 封存舊的夢
  await tap(fr, '#drsheet [data-s=tidy]');
  s = await stored(fr); let a = await storedArc(fr);
  ok(s.dreams.length === 35 && a.dreams.length === 6 && a.dreams.some((d) => d.id === 'seed0'), '封存舊的夢：最舊的 6 個移到封存（不刪）', [s.dreams.length, a && a.dreams.length]);
  ok(s.dreams.some((d) => d.world.name === '校園'), '剛做的夢留在我的夢');
  await shot(p, tag + '-after-archive');

  // ---------- 換一個回覆＋■ 停 ----------
  const before = (await stored(fr)).dreams.find((d) => d.world.name === '校園');
  await fr.locator('#drmsg').fill('那你呢？');
  await tap(fr, '.dr-send');
  await until(async () => (await reqs(p)).length === 2, '你的那句送出');
  await replyLast(p, '（林見把最後一張傳單塞給你。）「我？我是自願的。騙你的。」');
  await until(() => fr.evaluate(() => !!document.querySelector('[data-t=regen]')), '出現「換一個回覆」');
  await tap(fr, '[data-t=regen]');
  await until(async () => (await reqs(p)).length === 3, '換一個回覆送出');
  s = await stored(fr);
  let cur = s.dreams.find((d) => d.id === before.id);
  ok(cur.msgs.length === 3 && /騙你的/.test(cur.msgs[2].t), '換一個回覆等待中：舊的那句還在存檔裡', cur.msgs.length);
  ok(await fr.evaluate(() => !!document.querySelector('.dr-old') && /正在換一個回覆/.test(document.getElementById('drview').innerText) && !!document.querySelector('[data-t=stop]')), '等待中：舊的那句照樣顯示、有「■ 停」');
  await checkLayout(fr, '換一個回覆等待中');
  await shot(p, tag + '-regen-wait');
  await tap(fr, '[data-t=stop]');
  const r3 = (await reqs(p))[2];
  ok(r3.hasSignal && r3.sigAborted && r3.aborted, '「■ 停」：外殼收到的 signal 真的中止了', r3);
  s = await stored(fr); cur = s.dreams.find((d) => d.id === before.id);
  ok(cur.msgs.length === 3 && /騙你的/.test(cur.msgs[2].t) && !cur.msgs[2].alts, '停了：舊的回覆原封不動');
  ok(await fr.evaluate(() => !document.querySelector('[data-t=stop]') && !!document.querySelector('[data-t=regen]') && !document.querySelector('.dr-typing')), '停了：停按鈕、打字動畫都收起，「換一個回覆」回來');
  await p.evaluate(() => { const q = window.__dr.reqs; q[2].reply('晚到的'); });
  await sleep(300);
  ok(!(await stored(fr)).dreams.find((d) => d.id === before.id).msgs.some((m) => m.t === '晚到的'), '晚到的回覆不會寫進夢裡');
  ok(await fr.evaluate(() => { const c = new AbortController(), r = new top.Request(location.origin + '/x', { signal: c.signal }); c.abort(); return r.signal.aborted; }), 'iframe 的 AbortSignal 傳進外殼的 Request 也會中止（後端 /api/ai/design 靠它停掉模型）');
  await shot(p, tag + '-regen-stopped');

  // ---------- 刪除的確認、回到夢裡 ----------
  await tap(fr, '#drside[data-t=menu]');
  await tap(fr, '#drsheet [data-s=del]');
  ok(/雲端和你其他裝置上的也會一起刪掉/.test(await sheetText(fr)), '刪除確認：寫明會同步到雲端存檔');
  await checkLayout(fr, '刪除確認');
  await shot(p, tag + '-delete-confirm');
  await tap(fr, '#drsheet .dr-ghost[data-s=x]');
  await p.evaluate(() => { window.__dr.auto = () => '雨停的社團教室\n\n你醒來的時候，手裡好像還握著那疊傳單。林見說的那句「騙你的」還在耳邊。\n\nTA：好像有人陪我顧了一整天的攤位。'; });
  await tap(fr, '#drside[data-t=menu]');
  await tap(fr, '#drsheet [data-s=wake]');
  ok(await fr.locator('#drsheet [data-s=keep]').getAttribute('aria-pressed')==='false','回到主線的夢境記憶預設關閉');
  await tap(fr, '#drsheet [data-s=ok]');
  await until(() => fr.evaluate(() => !!document.querySelector('.dr-wake') && document.getElementById('drbusy').hidden), '醒來的小記');
  ok(!((await stored(fr)).mem?.[before.cid]||[]).some(x=>x.id===before.id),'未授權時不把夢寫進主線');
  ok(await fr.evaluate(() => /AI 生成/.test(document.querySelector('.dr-wake').innerText)), '醒來的小記標「AI 生成」');
  await tap(fr, '[data-t=resume]');
  const rs = await sheetText(fr);
  ok(/不會刪掉/.test(rs) && (await stored(fr)).dreams.find((d) => d.id === before.id).woke, '回到夢裡：先問，存檔還沒動', rs.slice(0, 120));
  await checkLayout(fr, '回到夢裡的確認');
  await shot(p, tag + '-resume-confirm');
  await tap(fr, '#drsheet [data-s=ok]');
  cur = (await stored(fr)).dreams.find((d) => d.id === before.id);
  ok(!cur.woke && cur.wakes && cur.wakes.length === 1 && /傳單/.test(cur.wakes[0].text), '回到夢裡：小記留在 wakes');
  await fr.evaluate(() => { const v = document.getElementById('drview'); v.scrollTop = v.scrollHeight; });
  ok(await fr.evaluate(() => !!document.querySelector('.dr-wake.past')), '夢裡看得到「上次醒來」的小記');
  await checkLayout(fr, '上次醒來的小記');
  await shot(p, tag + '-past-wake');
  await p.evaluate(() => { window.__dr.auto = null; });

  // ---------- 9 千字設定：分級第一段、畫面寫截掉了 ----------
  await p.evaluate(([cid, cname]) => {
    const db = JSON.parse(YWDream.storage().getItem('warmth.dream.v1'));
    db.dreams.unshift({ id: 'bigd', cid, cname, at: Date.now(), upd: Date.now(), len: 'daily', wall: 'abyss', hue: '170,160,240', world: { tpl: 'custom', name: '長設定的夢', desc: '海邊的修復工作室', me: '來修東西的人', ta: '修復師', open: '傍晚，門上的鈴響了。', style: 'warm' },
      msgs: [{ id: 'b1', r: 'u', t: '請問還開著嗎？', at: 1 }, { id: 'b2', r: 'a', t: '示範句：（抬頭）「開著。」', at: 2, demo: true }, { id: 'b3', r: 'u', t: '我想修一支錶。', at: 3 }] });
    YWDream.storage().setItem('warmth.dream.v1', JSON.stringify(db));
  }, [big.id, big.name]);
  await tap(fr, '[data-t=back]');
  await until(() => fr.evaluate(() => !!document.querySelector('[data-t=open][data-id=bigd]')), '清單裡有長設定的夢');
  await tap(fr, '[data-t=open][data-id=bigd]');
  ok(await fr.evaluate(() => /部分設定因長度未送出/.test(document.querySelector('.dr-open').innerText)), '9 千字設定：夢裡寫「部分設定因長度未送出」');
  ok(await fr.evaluate(() => /示範/.test((document.querySelector('.dr-msg.ta .dr-tag.demo') || {}).textContent || '')), '示範句標「示範」');
  await checkLayout(fr, '長設定的夢');
  await shot(p, tag + '-truncated');
  await tap(fr, '[data-t=reply]');
  await until(async () => (await reqs(p)).length >= 5, '長設定送出');
  const rq = (await reqs(p)).slice(-1)[0];
  ok(rq.system.startsWith('【分級】\n') && rq.system.length <= 7900 && /界線不變/.test(rq.system), '送出的系統提示：第一段【分級】、整段、≤7900 字', { head: rq.system.slice(0, 30), len: rq.system.length });
  ok(/示範模式的內建句/.test(rq.prompt), '示範句送給模型時照實標成不是 TA 說的');
  await replyLast(p, '（接過錶，翻到背面）「這支錶停在三點十分。」');
  await sleep(2800);

  // ---------- 封存的夢：清單、拿回來 ----------
  await tap(fr, '[data-t=back]');
  await until(() => fr.evaluate(() => !!document.querySelector('[data-t=arch]')), '清單最下面有「封存的夢」');
  await fr.evaluate(() => { const v = document.getElementById('drview'); v.scrollTop = v.scrollHeight; });
  await checkLayout(fr, '我的夢（含存檔區）');
  await shot(p, tag + '-list-bottom');
  await tap(fr, '[data-t=arch]');
  ok(await fr.evaluate(() => document.querySelectorAll('[data-t=arc]').length === 6), '封存的夢：6 個');
  await checkLayout(fr, '封存的夢');
  await shot(p, tag + '-archive-list');
  await tap(fr, '[data-t=arc][data-id=seed0]');
  await shot(p, tag + '-archive-item');
  await tap(fr, '#drsheet [data-s=back]');
  s = await stored(fr); a = await storedArc(fr);
  ok(s.dreams.some((d) => d.id === 'seed0') && a.dreams.length === 5, '拿回來：回到我的夢、封存剩 5 個');
  // 清單上方的提示：超過了一直看得到（按過「之後再說」也一樣）
  await p.evaluate(([cid, cname, extra]) => { const db = JSON.parse(YWDream.storage().getItem('warmth.dream.v1')); db.dreams = db.dreams.concat(extra); YWDream.storage().setItem('warmth.dream.v1', JSON.stringify(db)); },
    [plain.id, plain.name, Array.from({ length: 8 }, (_, i) => dream(100 + i, plain.id, plain.name))]);
  await tap(fr, '[data-t=back]');
  await until(() => fr.evaluate(() => !!document.querySelector('.dr-over')), '清單上方的超過提示');
  ok(await fr.evaluate(() => /每一個夢、每一句都還在/.test(document.querySelector('.dr-over').innerText) && !!document.querySelector('.dr-over [data-t=export]') && !!document.querySelector('.dr-over [data-t=tidy]')), '清單上方：照實說沒刪、有「匯出 JSON」「封存舊的夢」');
  await fr.evaluate(() => { document.getElementById('drview').scrollTop = 0; });
  await checkLayout(fr, '清單上方的超過提示');
  await shot(p, tag + '-list-over');

  // ---------- 搬家前的那一份：照實說、先存成檔案、按了才移除（HANDOVER 7ax） ----------
  await fr.evaluate(() => { const v = document.getElementById('drview'); v.scrollTop = v.scrollHeight; });
  const box = await fr.evaluate(() => (document.querySelector('.dr-store') || {}).innerText || '');
  ok(/搬家前的那一份還留著/.test(box) && /40 個夢/.test(box) && /80 句，一句不少/.test(box) && /之後的變更都只存在資料庫/.test(box) && /沒有刪/.test(box), '存檔區照實說：搬進資料庫、核對過、舊的那份還在沒刪', box);
  ok(await fr.evaluate(() => [...document.querySelectorAll('.dr-h')].some((h) => /在這台裝置的 App 資料庫/.test(h.innerText)) && !!document.querySelector('[data-t=import]')), '存檔區寫「在這台裝置的 App 資料庫」、有「匯入 JSON」');
  const tb = await fr.evaluate(() => { const r = document.querySelector('.dr-store [data-t=droplocal]').getBoundingClientRect(); return [r.width, r.height]; });
  ok(tb[0] >= 44 && tb[1] >= 44, '「移除搬家前的那一份」至少 44px', tb);
  await checkLayout(fr, '搬家前的那一份');
  await shot(p, tag + '-store-local');
  await tap(fr, '[data-t=droplocal]');
  const ds = await sheetText(fr);
  ok(/會移除這台瀏覽器 localStorage 裡搬家前的那一份（40 個夢/.test(ds) && /移除前會再核對一次/.test(ds) && /沒辦法復原/.test(ds) && /先把舊的那一份存成檔案/.test(ds), '確認先說清楚：移除什麼、資料庫有什麼、會先核對、不能復原', ds.slice(0, 200));
  await checkLayout(fr, '移除的確認');
  await shot(p, tag + '-store-confirm');
  const dl2 = p.waitForEvent('download', { timeout: 8000 });
  await tap(fr, '#drsheet [data-s=save]');
  const f2 = await dl2, old = JSON.parse(readFileSync(await f2.path(), 'utf8'));
  ok(/^warmth-dreams-localstorage-\d{4}-\d{2}-\d{2}\.json$/.test(f2.suggestedFilename()) && old.app === 'warmth.dream' && old.dreams.length === 40 && old.from === 'localStorage', '先存成檔案：下載搬家前的原檔（40 個夢）', f2.suggestedFilename());
  ok(await p.evaluate((raw) => localStorage.getItem('warmth.dream.v1') === raw, seed40), '存成檔案不會動到原檔');
  const n0 = (await stored(fr)).dreams.length;
  await tap(fr, '#drsheet [data-s=ok]');
  ok(await p.evaluate(() => localStorage.getItem('warmth.dream.v1') === null && localStorage.getItem('warmth.dream.archive.v1') === null), '按了「移除」：localStorage 裡搬家前的那一份拿掉了');
  ok((await stored(fr)).dreams.length === n0 && await fr.evaluate(() => !document.querySelector('.dr-store') && document.querySelectorAll('[data-t=open]').length > 40), '資料庫那份完整，畫面不再提舊的那份');
  // 匯入 JSON：剛剛存的原檔再匯入，已經有的不重複
  const chooser = p.waitForEvent('filechooser', { timeout: 8000 });
  await tap(fr, '[data-t=import]');
  await (await chooser).setFiles(await f2.path());
  await until(() => fr.evaluate(() => /都已經在了（40 個）/.test(document.getElementById('drtoast').textContent)), '匯入：已經有的不重複', 8000);
  ok((await stored(fr)).dreams.length === n0, '匯入同一份：一個都沒重複');
  ok(errs.length === 0, '沒有頁面錯誤', errs);
  await ctx.close();
}

// ---------- 世界線（2026-12-17）：聊天資料卡 → TA 的世界線 → 換一條；生命檔案列出世界線、點一條打開 ----------
async function waitFrame(p, name) { return until(() => frameOf(p, name), '打開 ' + name, 15000); }
async function chatOf(p, name) {
  await p.evaluate(() => WarmthOS.nav('Main.dc.html', {}));
  const mf = await waitFrame(p, 'Main.dc.html');
  await sleep(1800);
  await until(() => mf.evaluate((n) => { const I = WOS.instance(), L = I && I.__live; if (!L || !L.charOf) return false; const k = Object.keys(L.charOf).find((x) => L.charOf[x] && L.charOf[x].name === n); if (k) I.openChat(k); return !!k; }, name), '聊天列表裡的 ' + name, 15000);
  await sleep(1200);
  return mf;
}
const lineLayout = (fr) => fr.evaluate(() => {
  const vw = innerWidth, root = document.getElementById('drroot'), view = document.getElementById('drview');
  const over = view.scrollWidth > view.clientWidth + 1 || document.documentElement.scrollWidth > vw + 1;
  const sel = '.dr-pc, .dr-card, .dr-lh .dr-btn, .dr-sw, .dr-line, .dr-sheet .dr-row, .dr-sheet .dr-ghost, .dr-row[data-t]';
  const small = [...root.querySelectorAll(sel)].filter((b) => { const r = b.getBoundingClientRect(); const vis = r.width && r.right > 0 && r.left < vw; return vis && (r.height < 43.5 || r.width < 43.5); }).map((b) => (b.textContent || '').trim().slice(0, 12) + ' ' + Math.round(b.getBoundingClientRect().width) + '×' + Math.round(b.getBoundingClientRect().height));
  const tiny = [...root.querySelectorAll('.dr-pc, .dr-pc em, .dr-tag, .dr-meta, .dr-lh small, .dr-lh p, .dr-wsrc, .dr-line small')].filter((e) => e.getBoundingClientRect().width && parseFloat(getComputedStyle(e).fontSize) < 11).map((e) => e.className + ' ' + getComputedStyle(e).fontSize).slice(0, 5);
  const heShe = /[他她]/.test(root.innerText.replace(/其他/g, ''));
  const rowOut = [...root.querySelectorAll('.dr-castrow')].some((r) => r.getBoundingClientRect().right > vw + 1 || r.getBoundingClientRect().left < -1);
  return { over, small, tiny, heShe, rowOut };
});
async function checkLines(fr, label) {
  const L = await lineLayout(fr);
  ok(!L.over && !L.rowOut, label + '：沒有左右捲動（角色列在自己的格子裡滑）', L);
  ok(!L.small.length, label + '：按鈕至少 44px', L.small);
  ok(!L.tiny.length, label + '：字至少 11px', L.tiny);
  ok(!L.heShe, label + '：沒有「他／她」');
}
async function worldLines(w, h) {
  const tag = w + 'x' + h;
  console.log('\n世界線 ' + (w < 600 ? '手機' : 'iPad') + ' ' + w + '×' + h);
  const { ctx, p, errs } = await open(w, h);
  await p.evaluate(() => { window.__dr.auto = (b) => /醒來後的小記/.test(b.prompt) ? '醒來\n\n小記\n\nTA：片段' : '（' + (b.prompt.match(/【使用者剛剛說／做】\n([^\n]+)/) || [0, '開場'])[1] + '）「我聽到了。」'; });
  const mk = async (name, data) => { const r = await api(p, '/api/characters', { body: { name, kind: 'custom', data } }); return r.body.character || r.body; };
  const A = await mk('沈硯', { age: '28', personality: '話少，記得每個細節' }), B = await mk('林見', { age: '25', personality: '開朗' });
  ok(A && A.id && B && B.id, '建立兩位角色');
  const T0 = Date.now() - 5 * 864e5, mkd = (id, cid, cname, tpl, name, wall, k, extra) => Object.assign({ id, cid, cname, at: T0 + k * 36e5, upd: T0 + k * 36e5, len: 'daily', wall, hue: '200,180,240',
    world: { tpl, name, desc: name + '的世界設定', me: '你', ta: 'TA', open: name + '的開場', style: 'warm' }, msgs: [{ id: id + 'u', r: 'u', t: name + '線：你的第一句', at: 1 }, { id: id + 'a', r: 'a', t: '（' + name + '線）「' + name + '線的回覆」', at: 2 }] }, extra || {});
  const seeded = [mkd('wl1', A.id, A.name, 'campus', '社團博覽會', 'valentine-live', 30), mkd('wl2', A.id, A.name, 'modern', '末班捷運', 'christmas-live', 20), mkd('wl3', A.id, A.name, 'ancient', '上元燈節', 'abyss', 10),
    mkd('wl4', A.id, A.name, 'modern', '末班捷運（分支 1）', 'christmas-live', 5, { from: { id: 'wl2', n: 1 } }), mkd('wl5', B.id, B.name, 'fantasy', '公會委託', 'gothic-live', 25)];
  await seedDreams(p, seeded);

  // 1. 聊天資料卡：「進入夢境」的副標寫真的世界線數，點了打開 TA 的世界線
  const mf = await chatOf(p, A.name);
  await mf.evaluate(() => WOS.instance().setState({ prof: true }));
  const card = mf.locator('[role="dialog"][aria-label$=" 的資料卡"]');
  await card.waitFor({ timeout: 10000 });
  await sleep(600); await card.locator('button[aria-label^="TA 的世界"]').click();
  const btn = mf.locator('.yq-s.tw.in [data-v="dream"]');
  await btn.scrollIntoViewIfNeeded(); await sleep(400);
  const sub = await btn.innerText();
  ok(/4 條世界線/.test(sub) && /上次在「社團博覽會」/.test(sub), '資料卡「進入夢境」：寫真的世界線數和上次在哪一條', sub);
  await shot(p, tag + '-lines-profile-card');
  await btn.click();
  const fr = await waitFrame(p, 'Dream.html');
  await until(() => fr.evaluate(() => document.getElementById('drtitle').textContent === '沈硯的世界線' && document.querySelectorAll('#drview .dr-card').length === 4), '打開沈硯的世界線', 20000);
  ok(await fr.evaluate(() => ['wl1', 'wl2', 'wl3', 'wl4'].every((id) => !!document.querySelector('[data-t=open][data-id=' + id + ']')) && !document.querySelector('[data-id=wl5]')), '只有沈硯的 4 條（林見的不在）');
  ok(await fr.evaluate(() => /上次在這裡/.test(document.querySelector('.dr-card.cur').innerText) && document.querySelector('.dr-card.cur').getAttribute('data-id') === 'wl1'), '最近有動的那條標「上次在這裡」');
  ok(await fr.evaluate(() => { const s = document.querySelector('.dr-card.sub'); return s && s.getAttribute('data-id') === 'wl4' && s.previousElementSibling.getAttribute('data-id') === 'wl2'; }), '分支縮排在原本那條（末班捷運）下面');
  await checkLines(fr, 'TA 的世界線');
  await shot(p, tag + '-lines-list');

  // 2. 打開校園線說一句，再換到現代線說一句：兩條的對話分開
  await tap(fr, '[data-t=open][data-id=wl1]');
  await fr.locator('#drmsg').fill('校園線新的一句');
  await tap(fr, '.dr-send');
  await until(async () => (await stored(fr)).dreams.find((d) => d.id === 'wl1').msgs.length === 4, '校園線 TA 回了');
  await sleep(2800);
  ok(await fr.evaluate(() => /沈硯的世界線：4 條・換一條/.test(document.querySelector('.dr-open').innerText) && /作者設定/.test(document.querySelector('.dr-open .dr-wsrc').innerText)), '夢的開頭：「換一條」入口、世界設定標「作者設定」');
  await fr.evaluate(() => { document.getElementById('drview').scrollTop = 0; });
  await checkLines(fr, '夢裡（換一條的入口）');
  await shot(p, tag + '-lines-in-dream');
  await tap(fr, '[data-t=switch]');
  ok(/現在這條/.test(await sheetText(fr)) && await fr.evaluate(() => document.querySelectorAll('#drsheet [data-s=go]').length === 3), '換一條世界線：列出另外 3 條、現在這條標出來');
  const hl = await fr.evaluate(() => { const st = (e) => e && getComputedStyle(e).boxShadow + '|' + getComputedStyle(e).backgroundColor; return { on: st(document.querySelector('#drsheet .dr-line.on')), other: st(document.querySelector('#drsheet .dr-line:not(.on)')) }; });
  ok(hl.on && hl.on !== hl.other, '換一條世界線：現在這條的外框和底色跟別條不一樣', hl);
  await checkLines(fr, '換一條世界線');
  await shot(p, tag + '-lines-switch-sheet');
  await tap(fr, '#drsheet [data-s=go][data-id=wl2]');
  ok(await fr.evaluate(() => document.getElementById('drtitle').textContent === '末班捷運' && /末班捷運線的回覆/.test(document.getElementById('drview').innerText) && !/校園線新的一句/.test(document.getElementById('drview').innerText)), '換到現代線：畫面是現代線自己的對話');
  const n0 = (await reqs(p)).length;
  await fr.locator('#drmsg').fill('現代線新的一句');
  await tap(fr, '.dr-send');
  await until(async () => (await stored(fr)).dreams.find((d) => d.id === 'wl2').msgs.length === 4, '現代線 TA 回了');
  const rq = (await reqs(p))[n0];
  ok(rq && /現代線新的一句/.test(rq.prompt) && !/校園線/.test(rq.prompt) && rq.system.startsWith('【分級】'), '現代線送出的只有現代線的對話、【分級】第一段');
  const s = await stored(fr), m = {}; s.dreams.forEach((d) => { m[d.id] = d; });
  ok(m.wl1.msgs.map((x) => x.t).indexOf('校園線新的一句') === 2 && !m.wl1.msgs.some((x) => /現代線新的一句/.test(x.t)), '校園線：自己的那幾句，沒有混進現代線');
  ok(m.wl2.msgs[2].t === '現代線新的一句' && !m.wl2.msgs.some((x) => /校園線新的一句/.test(x.t)) && m.wl2.seen > 0, '現代線：自己的那幾句、記了 seen');
  ok(m.wl3.msgs.length === 2 && m.wl4.msgs.length === 2 && m.wl5.msgs.length === 2 && s.dreams.length === 5, '其他世界線一句都沒動、5 個夢都在');
  await sleep(2800);
  await tap(fr, '[data-t=back]');
  ok(await fr.evaluate(() => document.getElementById('drtitle').textContent === '沈硯的世界線' && document.querySelector('.dr-card.cur').getAttribute('data-id') === 'wl2'), '返回：沈硯的世界線，上次在現代線');

  // 3. 開一條新的「現代」世界線：模板文字標「範例」
  await tap(fr, '[data-t=newfor]');
  ok(await fr.evaluate(() => !!document.querySelector('[data-t=tpl][data-id=modern]') && !document.querySelector('[data-t=tpl][data-id=contract]') && /第 5 條世界線/.test(document.getElementById('drsub').textContent)), '開新的一條：有「現代」、一般向沒有戀愛模板、寫第 5 條');
  await checkLines(fr, '選世界（含現代）');
  await shot(p, tag + '-lines-pick-modern');
  await tap(fr, '[data-t=tpl][data-id=modern]');
  ok(await fr.evaluate(() => /範例/.test(document.querySelector('.dr-wsrc.form').innerText) && /不是沈硯寫的/.test(document.querySelector('.dr-wsrc.form').innerText)), '設定頁：「現代」的欄位標「範例」、不是 TA 寫的');
  await checkLines(fr, '現代的設定');
  await shot(p, tag + '-lines-modern-form');
  await tap(fr, '[data-t=start]');
  await until(async () => (await stored(fr)).dreams.some((d) => d.world.tpl === 'modern' && d.world.name === '現代' && d.msgs.length === 1), '現代線開場');
  await sleep(2800);
  ok(await fr.evaluate(() => /範例/.test(document.querySelector('.dr-open .dr-wsrc').innerText) && /不是沈硯說的話/.test(document.querySelector('.dr-open .dr-wsrc').innerText) && getComputedStyle(document.getElementById('drbg')).backgroundImage.indexOf('christmas-live') >= 0), '新的現代線：開頭標「範例」、桌布載得到');
  const wallOk = await fr.evaluate(() => fetch('dream-wall/christmas-live.webp').then((r) => r.ok));
  ok(wallOk, '「現代」的桌布檔案存在');
  await fr.evaluate(() => { document.getElementById('drview').scrollTop = 0; });
  await shot(p, tag + '-lines-modern-dream');
  await tap(fr, '[data-t=back]');
  ok(await fr.evaluate(() => document.getElementById('drtitle').textContent === '沈硯的世界線' && document.querySelectorAll('#drview .dr-card').length === 5), '返回：沈硯的世界線多了一條（5 條）');
  await tap(fr, '[data-t=back]');
  ok(await fr.evaluate(() => document.getElementById('drtitle').textContent === '夢境' && !!document.querySelector('.dr-castrow [data-t=lines]')), '再返回：「我的夢」上方有角色列');
  await checkLines(fr, '我的夢（角色列）');
  await shot(p, tag + '-lines-all');

  // 4. 生命檔案：「TA 的其他世界線」只讀列出、點一條在夢境打開那一條
  await p.evaluate((id) => { sessionStorage.setItem('warmth.life.char', id); WarmthOS.nav('LifeFile.html', {}); }, A.id);
  const lf = await waitFrame(p, 'LifeFile.html');
  await until(() => lf.evaluate((n) => { const h2 = document.querySelector('.lf-cv-n h2'); return !!(h2 && h2.textContent === n && document.querySelector('#lf-panel .lf-sh')); }, A.name), '生命檔案打開沈硯', 20000);
  await lf.click('#lf-t-dreams');
  await until(() => lf.evaluate(() => !!document.querySelector('.lf-lines')), '夢境分頁的世界線', 8000);
  const lt = await lf.evaluate(() => ({ h: document.querySelector('.lf-lines h3').textContent, src: document.querySelector('.lf-lines .lf-src').textContent.trim(), rows: [...document.querySelectorAll('.lf-lines [data-a=wl]')].map((b) => b.getAttribute('data-id')), cur: (document.querySelector('.lf-lines [data-a=wl]') || {}).innerText || '' }));
  ok(lt.h === 'TA 的其他世界線' && lt.src === '依資料整理' && lt.rows.length === 5 && lt.rows.indexOf('wl5') < 0, '生命檔案：「TA 的其他世界線」列出沈硯的 5 條、標「依資料整理」', lt);
  const ll = await lf.evaluate(() => {
    const vw = innerWidth, sc = document.getElementById('lf-scroll');
    const small = [...document.querySelectorAll('.lf-lines button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.height < 43.5 || r.width < 43.5); }).map((b) => b.textContent.trim().slice(0, 10));
    return { over: sc.scrollWidth > sc.clientWidth + 1 || document.documentElement.scrollWidth > vw + 1, small, heShe: /[他她]/.test(document.getElementById('lf').innerText.replace(/其他/g, '')) };
  });
  ok(!ll.over && !ll.small.length && !ll.heShe, '生命檔案的世界線：沒有左右捲動、按鈕至少 44px、沒有「他／她」', ll);
  await lf.evaluate(() => document.querySelector('.lf-lines').scrollIntoView({ block: 'start' }));
  await shot(p, tag + '-lines-lifefile');
  const apiBefore = await p.evaluate(() => window.__dr.reqs.length);
  await lf.click('.lf-lines [data-a=wl][data-id=wl3]');
  await until(() => { const d = frameOf(p, 'Dream.html'); return d && d.evaluate(() => document.getElementById('drtitle').textContent === '上元燈節' && /上元燈節線的回覆/.test(document.getElementById('drview').innerText)); }, '從生命檔案打開古風線', 12000);
  ok(true, '生命檔案點古風線：夢境直接打開那一條');
  ok((await p.evaluate(() => window.__dr.reqs.length)) === apiBefore, '只是打開：沒有叫模型');
  await shot(p, tag + '-lines-from-lifefile');
  ok(errs.length === 0, '世界線：沒有頁面錯誤', errs);
  await ctx.close();
}

// ---------- 每條世界線自己記得的事（2026-12-17）：經歷、關係、人格 ----------
const memoLayout = (fr) => fr.evaluate(() => {
  const vw = innerWidth, root = document.getElementById('drroot'), view = document.getElementById('drview');
  const over = view.scrollWidth > view.clientWidth + 1 || document.documentElement.scrollWidth > vw + 1;
  const sel = '.dr-memo, .dr-sheet .dr-row, .dr-sheet .dr-btn, .dr-sheet .dr-ghost, .dr-sheet .dr-link, .dr-chips.pz .dr-chip, .dr-card';
  const small = [...root.querySelectorAll(sel)].filter((b) => { const r = b.getBoundingClientRect(); return r.width && r.right > 0 && r.left < vw && (r.height < 43.5 || r.width < 43.5); }).map((b) => (b.textContent || '').trim().slice(0, 12) + ' ' + Math.round(b.getBoundingClientRect().width) + '×' + Math.round(b.getBoundingClientRect().height));
  const tiny = [...root.querySelectorAll('.dr-memo small, .dr-memo-r, .dr-memo-need, .dr-mbox p, .dr-mbox small, .dr-cnt, .dr-card-rel, .dr-sub, .dr-tag, .dr-sheet .dr-note, .dr-row small')].filter((e) => e.getBoundingClientRect().width && parseFloat(getComputedStyle(e).fontSize) < 11).map((e) => e.className + ' ' + getComputedStyle(e).fontSize).slice(0, 5);
  const sh = document.querySelector('#drsheet .dr-sheet'), shOver = !!sh && sh.scrollWidth > sh.clientWidth + 1;
  const heShe = /[他她]/.test(root.innerText.replace(/其他/g, ''));
  return { over, shOver, small, tiny, heShe };
});
async function checkMemo(fr, label) {
  const L = await memoLayout(fr);
  ok(!L.over && !L.shOver, label + '：沒有左右捲動', L);
  ok(!L.small.length, label + '：按鈕至少 44px', L.small);
  ok(!L.tiny.length, label + '：字至少 11px', L.tiny);
  ok(!L.heShe, label + '：沒有「他／她」');
}
async function lineMemo(w, h) {
  const tag = w + 'x' + h;
  console.log('\n這條線記得的事 ' + (w < 600 ? '手機' : 'iPad') + ' ' + w + '×' + h);
  const { ctx, p, errs } = await open(w, h);
  await p.evaluate(() => { window.__dr.auto = (b) => /整理一條世界線/.test(b.system) ? '經歷：你們在社團博覽會撿傳單、一起顧攤到傍晚，沈硯答應期中考前陪你去圖書館，可是那天下了大雨，約定還沒兌現。\n關係：一起顧過攤的社團同學，開始會等對方下課' : '（' + (b.prompt.match(/【使用者剛剛說／做】\n([^\n]+)/) || [0, '開場'])[1] + '）「我聽到了。」'; });
  // 角色：建好之後真的用 /versions 存一個版本（「原本的樣子」留著原本的個性），現在用的這一版改成別的個性
  const r0 = await api(p, '/api/characters', { body: { name: '沈硯', kind: 'custom', data: { age: '28', persona: '原本的人設：安靜、記得每個細節' } } });
  const A = r0.body.character || r0.body;
  const rv = await api(p, '/api/characters/' + A.id + '/versions', { body: { op: 'create', name: '社會人' } });
  const rp = await api(p, '/api/characters/' + A.id, { method: 'PUT', body: { data: { persona: '社會人版本的人設：忙碌、嘴硬' } } });
  const ch = (await api(p, '/api/characters')).body;
  const me = (Array.isArray(ch) ? ch : ch.characters || []).find((c) => c.id === A.id) || {};
  const vers = (me.data && me.data.versions) || [];
  ok(rv.status === 200 && rp.status === 200 && vers.length === 2 && vers.some((v) => v.fields && /原本的人設/.test(JSON.stringify(v.fields))), '角色有兩個性格版本（真的 /versions 建的）', { rv: rv.status, rp: rp.status, n: vers.length });
  const v1 = vers.find((v) => v.fields && /原本的人設/.test(JSON.stringify(v.fields))) || {};
  // 外殼真的人格調配：兩個槽，聊天正在用第一個
  const slots = await p.evaluate((cid) => { const P = window.YWPersona, a = P.store.put(cid, { name: '傲嬌調配', recipe: { traits: [{ id: 'A01', w: 100, k: 70 }] } }), b = P.store.put(cid, { name: '溫柔調配', recipe: { traits: [{ id: 'D01', w: 100, k: 70 }] } }); P.store.setActive(cid, a.id); return [a.id, b.id]; }, A.id);
  ok(slots[0] && slots[1], '外殼的人格調配有兩個槽');
  const T0 = Date.now() - 2 * 864e5, long = [];
  for (let i = 0; i < 60; i++) long.push({ id: 'cm' + i, r: i % 2 ? 'a' : 'u', t: (i % 2 ? '（沈硯）「第 ' + i + ' 句」' : '你的第 ' + i + ' 句') + '：' + '雨一直下，社團教室的窗戶起了霧。'.repeat(18), at: i });
  const ds = [{ id: 'mc', cid: A.id, cname: A.name, at: T0, upd: T0 + 9e5, len: 'daily', wall: 'valentine-live', hue: '200,170,255', world: { tpl: 'campus', name: '社團博覽會', desc: '一所大學的校園', me: '同系的同學', ta: '社團的學長', open: '開學第一週', style: 'daily' }, msgs: long },
    { id: 'mf', cid: A.id, cname: A.name, at: T0, upd: T0, len: 'daily', wall: 'gothic-live', hue: '230,190,140', world: { tpl: 'fantasy', name: '公會委託', desc: '劍與魔法的大陸', me: '冒險者', ta: '騎士', open: '公會的布告欄前', style: 'adventure' }, msgs: [{ id: 'f1', r: 'u', t: '奇幻線的第一句', at: 1 }, { id: 'f2', r: 'a', t: '（奇幻線）「出發吧。」', at: 2 }] }];
  await seedDreams(p, ds);
  await p.evaluate((id) => { sessionStorage.setItem('warmth.dream.char', id); WarmthOS.nav('Dream.html', {}); }, A.id);
  const fr = await until(() => frameOf(p, 'Dream.html'), '打開夢境');
  await until(() => fr.evaluate(() => document.querySelectorAll('#drview .dr-card').length === 2), 'TA 的世界線', 20000);

  // 1. 很長的校園線：開頭照實說前面幾句 TA 看不到
  await tap(fr, '[data-t=open][data-id=mc]');
  await fr.evaluate(() => { document.getElementById('drview').scrollTop = 0; });
  const mt = await fr.evaluate(() => (document.querySelector('.dr-memo') || {}).innerText || '');
  ok(/這條線記得的事/.test(mt) && /前面有 \d+ 句沈硯回覆時已經看不到/.test(mt) && /不帶人格調配/.test(mt), '很長的校園線：「這條線記得的事」照實說前面幾句看不到、舊夢不帶人格調配', mt);
  await checkMemo(fr, '夢的開頭（這條線記得的事）');
  await shot(p, tag + '-memo-card');
  // 2. 讓 AI 整理：先問、寫費用
  await tap(fr, '.dr-memo');
  ok(/只屬於這條世界線/.test(await sheetText(fr)) && /還有 \d+ 句沒整理進經歷/.test(await sheetText(fr)), '抽屜：只在這條線、還有幾句沒整理');
  await checkMemo(fr, '這條線記得的事');
  await shot(p, tag + '-memo-sheet');
  const n0 = (await reqs(p)).length;
  await tap(fr, '#drsheet [data-s=gen]');
  const cs = await sheetText(fr);
  ok(/讓 AI 整理這條線？/.test(cs) && /整理一次算一句「短」的回覆/.test(cs) && /這次先整理到第 \d+ 句/.test(cs) && (await reqs(p)).length === n0, '整理前先問：寫費用、分次，還沒送', cs.slice(0, 160));
  await checkMemo(fr, '整理的確認');
  await shot(p, tag + '-memo-confirm');
  await tap(fr, '#drsheet [data-s=ok]');
  await until(async () => { const d = (await stored(fr)).dreams.find((x) => x.id === 'mc'); return d.saga && d.saga.by === 'ai'; }, '經歷存好了', 12000);
  const gq = (await reqs(p))[n0];
  ok(gq && gq.system.startsWith('【分級】\n') && /只用在這條線/.test(gq.system), '整理的請求：【分級】第一段、只用在這條線');
  await until(() => fr.evaluate(() => /AI 生成/.test((document.querySelector('#drsheet .dr-mbox') || {}).innerText || '')), '抽屜標 AI 生成', 6000);
  let st = await stored(fr);
  const mc = st.dreams.find((x) => x.id === 'mc');
  ok(/圖書館/.test(mc.saga.text) && /社團同學/.test(mc.rel.text) && mc.saga.upto > 20 && JSON.stringify(st.mem) === '{}', '存在校園線：經歷、關係（AI 生成），主線的記憶沒動', { upto: mc.saga.upto });
  await checkMemo(fr, '整理好的經歷');
  await shot(p, tag + '-memo-done');
  // 3. 這條線的人格：原本的樣子＋溫柔調配
  await tap(fr, '#drsheet [data-s=pz]');
  const pt = await sheetText(fr);
  ok(/原本的樣子/.test(pt) && /社會人/.test(pt) && /溫柔調配/.test(pt) && /傲嬌調配/.test(pt) && /不會改它們/.test(pt), '人格抽屜：真的性格版本和人格調配槽、寫明只讀', pt.slice(0, 200));
  await checkMemo(fr, '這條線用哪個人格');
  await shot(p, tag + '-memo-persona');
  await tap(fr, `#drsheet [data-s=ver][data-id="${v1.id}"]`);
  await tap(fr, `#drsheet [data-s=mix][data-id="${slots[1]}"]`);
  st = await stored(fr);
  const pp = st.dreams.find((x) => x.id === 'mc').persona;
  ok(pp && pp.ver === v1.id && pp.mix === slots[1] && !st.dreams.find((x) => x.id === 'mf').persona, '存在校園線：原本的樣子＋溫柔調配（奇幻線沒變）', pp);
  ok(await p.evaluate(([cid, a]) => window.YWPersona.store.of(cid).active === a && window.YWPersona.store.of(cid).slots.length === 2, [A.id, slots[0]]), '外殼的人格調配沒被改（聊天照樣用傲嬌調配）');
  await shot(p, tag + '-memo-persona-picked');
  await tap(fr, '#drsheet [data-s=back]');
  await tap(fr, '#drsheet .dr-ghost[data-s=x]');
  // 4. 校園線送一句：帶自己的經歷、版本、槽
  const n1 = (await reqs(p)).length;
  await fr.locator('#drmsg').fill('校園線新的一句');
  await tap(fr, '.dr-send');
  await until(async () => (await reqs(p)).length > n1, '校園線送出');
  const cq = (await reqs(p))[n1];
  ok(cq.system.startsWith('【分級】') && cq.system.length <= 7900 && /【這條世界線到目前為止[^】]*】\n你們在社團博覽會/.test(cq.system) && /一起顧過攤的社團同學/.test(cq.system), '校園線送出的：【分級】第一段、帶這條線的經歷和關係', cq.system.length);
  ok(/原本的人設/.test(cq.system) && !/社會人版本的人設/.test(cq.system) && /溫柔調配/.test(cq.system) && !/傲嬌調配/.test(cq.system), '校園線送出的：原本的樣子的人設、溫柔調配（不是聊天正在用的）');
  await until(async () => (await stored(fr)).dreams.find((x) => x.id === 'mc').msgs.length === 62, '校園線 TA 回了');
  await sleep(2800);
  // 5. 換到奇幻線：送出去的沒有校園線的經歷
  await fr.evaluate(() => { document.getElementById('drview').scrollTop = 0; });
  await tap(fr, '[data-t=switch]');
  await tap(fr, '#drsheet [data-s=go][data-id=mf]');
  const ft = await fr.evaluate(() => (document.querySelector('.dr-memo') || {}).innerText || '');
  ok(/還沒有整理這條線的經歷/.test(ft) && !/圖書館|社團同學/.test(ft), '奇幻線的「這條線記得的事」是空的', ft);
  const n2 = (await reqs(p)).length;
  await fr.locator('#drmsg').fill('奇幻線新的一句');
  await tap(fr, '.dr-send');
  await until(async () => (await reqs(p)).length > n2, '奇幻線送出');
  const fq = (await reqs(p))[n2];
  ok(fq.system.startsWith('【分級】') && !/圖書館|社團同學|社團博覽會/.test(fq.system + fq.prompt) && !/【這條世界線到目前為止/.test(fq.system), '奇幻線送出的：沒有校園線的經歷和關係');
  ok(/社會人版本的人設/.test(fq.system) && !/溫柔調配/.test(fq.system), '奇幻線（舊夢）：人設跟著聊天、不帶人格調配');
  await until(async () => (await stored(fr)).dreams.find((x) => x.id === 'mf').msgs.length === 4, '奇幻線 TA 回了');
  await sleep(2800);
  // 6. 自己寫：作者設定
  await fr.evaluate(() => { document.getElementById('drview').scrollTop = 0; });
  await tap(fr, '.dr-memo');
  await tap(fr, '#drsheet [data-s=edit]');
  await fr.locator('#drsaga').fill('你們一起接下了公會最後一張委託，要去北方的遺跡找一把斷掉的劍。');
  await fr.locator('#drrel').fill('臨時組隊的冒險夥伴');
  ok(/\d+／600 字/.test(await fr.evaluate(() => document.getElementById('drsagan').textContent)), '自己寫：經歷的字數照實顯示');
  await checkMemo(fr, '自己寫');
  await shot(p, tag + '-memo-edit');
  await tap(fr, '#drsheet [data-s=ok]');
  st = await stored(fr);
  ok(st.dreams.find((x) => x.id === 'mf').saga.by === 'user' && /作者設定/.test(await fr.evaluate(() => document.querySelector('.dr-memo').innerText)) && /圖書館/.test(st.dreams.find((x) => x.id === 'mc').saga.text), '奇幻線自己寫的：標「作者設定」；校園線的沒被蓋掉');
  await shot(p, tag + '-memo-own');
  // 7. TA 的世界線：卡片上寫著每條線自己的關係
  await tap(fr, '[data-t=back]');
  await until(() => fr.evaluate(() => document.querySelectorAll('.dr-card-rel').length === 2), '卡片上的關係');
  const rels = await fr.evaluate(() => [...document.querySelectorAll('.dr-card')].map((c) => c.getAttribute('data-id') + ':' + ((c.querySelector('.dr-card-rel') || {}).innerText || '')));
  ok(rels.some((x) => /^mc:.*社團同學/.test(x)) && rels.some((x) => /^mf:.*冒險夥伴/.test(x)), 'TA 的世界線：每張卡片寫著自己那條線的關係', rels);
  await checkMemo(fr, 'TA 的世界線（關係）');
  await shot(p, tag + '-memo-lines');
  // 8. 新的世界線：可以選人格
  await tap(fr, '[data-t=newfor]');
  await tap(fr, '[data-t=tpl][data-id=modern]');
  await fr.evaluate(() => { const c = document.querySelector('.dr-chips.pz'); if (c) c.scrollIntoView({ block: 'center' }); });
  ok(await fr.evaluate(() => document.querySelectorAll('.dr-chips.pz [data-t=pver]').length === 3 && document.querySelectorAll('.dr-chips.pz [data-t=pmix]').length === 4), '新的世界線：可以選性格版本（跟著聊天＋2）和人格調配（跟著聊天、不用＋2）');
  await tap(fr, `.dr-chips.pz [data-t=pmix][data-id="${slots[1]}"]`);
  await checkMemo(fr, '新的世界線的人格');
  await shot(p, tag + '-memo-form');
  await tap(fr, '[data-t=start]');
  await until(async () => (await stored(fr)).dreams.some((d) => d.world.tpl === 'modern' && d.persona && d.persona.mix === slots[1] && d.persona.ver === 'chat'), '新的現代線記下人格');
  ok(true, '新的現代線：人格存在這條線（溫柔調配、版本跟著聊天）');
  ok(errs.length === 0, '這條線記得的事：沒有頁面錯誤', errs);
  await ctx.close();
}

// ---------- 世界書：只帶綁了這條線的詞條（2026-12-17） ----------
const studioLayout = (fr) => fr.evaluate(() => {
  const vw = innerWidth, over = document.documentElement.scrollWidth > vw + 1 || document.body.scrollWidth > vw + 1;
  const small = [...document.querySelectorAll('#dreambind, #dreamsim')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && r.height < 43.5; }).map((b) => b.id + ' ' + Math.round(b.getBoundingClientRect().height));
  const tiny = [...document.querySelectorAll('.fine, .item small')].filter((e) => e.getBoundingClientRect().width && parseFloat(getComputedStyle(e).fontSize) < 11).map((e) => e.className + ' ' + getComputedStyle(e).fontSize).slice(0, 5);
  const heShe = /[他她]/.test(document.body.innerText.replace(/其他/g, ''));
  return { over, small, tiny, heShe };
});
async function checkStudio(fr, label) {
  const L = await studioLayout(fr);
  ok(!L.over, label + '：沒有左右捲動', L);
  ok(!L.small.length, label + '：選單至少 44px', L.small);
  ok(!L.tiny.length, label + '：字至少 11px', L.tiny);
  ok(!L.heShe, label + '：沒有「他／她」');
}
async function worldBook(w, h) {
  const tag = w + 'x' + h;
  console.log('\n世界書・這條線 ' + (w < 600 ? '手機' : 'iPad') + ' ' + w + '×' + h);
  const { ctx, p, errs } = await open(w, h);
  await p.evaluate(() => { window.__dr.auto = () => '（TA 推開門）「到了。」'; });
  const r0 = await api(p, '/api/characters', { body: { name: '沈硯', kind: 'custom', data: { age: '28', persona: '安靜、記得每個細節' } } });
  const A = r0.body.character || r0.body;
  const T0 = Date.now() - 864e5;
  const ds = [{ id: 'wa', cid: A.id, cname: A.name, at: T0, upd: T0 + 9e5, len: 'daily', wall: 'valentine-live', hue: '200,170,255', world: { tpl: 'campus', name: '社團博覽會', desc: '一所大學的校園', me: '同系的同學', ta: '社團的學長', open: '開學第一週', style: 'daily' }, msgs: [{ id: 'a1', r: 'u', t: '校園線的第一句', at: 1 }, { id: 'a2', r: 'a', t: '（校園線）「你來了。」', at: 2 }] },
    { id: 'wf', cid: A.id, cname: A.name, at: T0, upd: T0, len: 'daily', wall: 'gothic-live', hue: '230,190,140', world: { tpl: 'fantasy', name: '公會委託', desc: '劍與魔法的大陸', me: '冒險者', ta: '騎士', open: '公會的布告欄前', style: 'adventure' }, msgs: [{ id: 'f1', r: 'u', t: '奇幻線的第一句', at: 1 }, { id: 'f2', r: 'a', t: '（奇幻線）「出發吧。」', at: 2 }] }];
  await seedDreams(p, ds);
  const E = (id, title, content, extra) => Object.assign({ id, title, keys: '', content, category: '世界觀', enabled: true, constant: true, whole: false, semantic: false, threshold: 65, scan: 4, prob: 100, priority: 50, order: 0, position: 1, depth: 3, limit: 2048, sticky: 0, cooldown: 0 }, extra || {});
  const put = await api(p, '/api/world-studio', { method: 'PUT', body: { revision: 0, budget: 2048, books: [{ id: 'bk1', title: '校園的世界書', type: '平行世界', enabled: true, entries: [
    E('e1', '社團教室', '社團教室在舊大樓三樓，窗戶關不緊。', { category: '地理' }),
    E('e2', '宿舍門禁', '宿舍晚上十二點鎖門，要刷學生證。', { constant: false, keys: '宿舍', dreamKind: 'campus' }),
    E('e3', '主線的城市', '主線的城市叫新霓市。'),
    E('e4', '舊線的設定', '這條不應該出現在任何一個夢裡。', { dream: 'gone1', dreamName: '被刪掉的線', dreamCid: A.id })] }] } });
  ok(put.status === 200, '世界書存進資料庫', put);

  // 1. 世界書：清單照實寫綁定；刪掉的線寫「這條線已刪除」
  await p.evaluate(() => WarmthOS.nav('WorldBook.html', {}));
  const ws = await waitFrame(p, 'WorldBook.html');
  await until(() => ws.evaluate(() => !!document.querySelector('.card')), '世界書書庫', 20000);
  await ws.locator('.card').first().click();
  await until(() => ws.evaluate(() => document.querySelectorAll('[data-action=edit]').length === 4), '詞條清單');
  const items = await ws.evaluate(() => [...document.querySelectorAll('[data-action=edit]')].map((b) => b.innerText.replace(/\s+/g, ' ')));
  ok(items.some((t) => /舊線的設定.*這條線已刪除・原本是「被刪掉的線」/.test(t)) && items.some((t) => /宿舍門禁.*每一條「校園」夢境/.test(t)) && !items.some((t) => /主線的城市.*夢境/.test(t)), '詞條清單：綁定照實寫，刪掉的線寫「這條線已刪除」', items);
  // 2. 把「社團教室」綁到校園線（從畫面選）
  await ws.locator('[data-action=edit]').filter({ hasText: '社團教室' }).first().click();
  await ws.locator('[data-action=tab][data-i="3"]').first().click();
  await ws.locator('#dreambind').scrollIntoViewIfNeeded();
  const opts = await ws.evaluate(() => [...document.querySelectorAll('#dreambind option')].map((o) => o.value + '=' + o.textContent));
  ok(opts.some((o) => /^id:wa=社團博覽會（校園）/.test(o)) && opts.some((o) => /^id:wf=公會委託（西幻）/.test(o)) && opts.some((o) => /^kind:campus=每一條「校園」夢境/.test(o)) && /不綁/.test(opts[0]), '「只用在夢境的世界線」列出 TA 的每一條和每一種世界', opts);
  await ws.locator('#dreambind').selectOption('id:wa');
  await until(() => ws.evaluate(() => /已儲存/.test(document.getElementById('status').textContent)), '綁定存好了', 8000);
  await checkStudio(ws, '世界書：綁定');
  await shot(p, tag + '-world-bind');
  let data = (await api(p, '/api/world-studio')).body;
  const e1 = data.books[0].entries.find((x) => x.id === 'e1');
  ok(e1.dream === 'wa' && e1.dreamName === '社團博覽會' && e1.dreamCid === A.id && !e1.dreamKind, '存進資料庫：綁到校園線（詞條自己的 JSON）', e1);
  // 刪掉的線那條：編輯畫面照實說、綁定留著
  await ws.locator('.mobile [data-action=list]').first().click().catch(() => {});
  await ws.locator('[data-action=edit]').filter({ hasText: '舊線的設定' }).first().click();
  await ws.locator('[data-action=tab][data-i="3"]').first().click();
  const goneTxt = await ws.evaluate(() => document.querySelector('article').innerText);
  ok(/這條線已刪除（或不在這台裝置上）/.test(goneTxt) && /這條線已刪除・原本是「被刪掉的線」 · 保留綁定/.test(goneTxt), '刪掉的線：編輯畫面照實說、選單保留原本的綁定', goneTxt.slice(0, 300));
  await checkStudio(ws, '世界書：刪掉的線');
  await shot(p, tag + '-world-gone');
  // 3. 觸發測試：主線聊天看不到綁了線的；模擬校園線看得到
  await ws.locator(w < 841 ? '.mobile [data-action=test]' : 'aside [data-action=test]').first().click();
  await until(() => ws.evaluate(() => /命中/.test((document.getElementById('results') || {}).textContent || '')), '觸發測試');
  const main = await ws.evaluate(() => document.getElementById('results').innerText);
  ok(/社團教室[\s\S]*只用在夢境的世界線/.test(main) && /主線的城市[\s\S]*常駐/.test(main), '觸發測試（主線聊天）：綁了線的寫「只用在夢境的世界線」，沒綁的照常', main.slice(0, 300));
  await ws.locator('#dreamsim').selectOption('id:wa|campus');
  await until(() => ws.evaluate(() => /社團教室[\s\S]*常駐/.test(document.getElementById('results').innerText) && /主線的城市[\s\S]*沒有綁這條世界線/.test(document.getElementById('results').innerText)), '模擬校園線');
  await ws.locator('#dreamsim').selectOption('id:wf|fantasy');
  await until(() => ws.evaluate(() => /社團教室[\s\S]*綁的是別條世界線/.test(document.getElementById('results').innerText)), '模擬奇幻線');
  ok(true, '觸發測試：模擬校園線帶、模擬奇幻線不帶');
  await checkStudio(ws, '世界書：觸發測試');
  await shot(p, tag + '-world-test');
  data = (await api(p, '/api/world-studio')).body;
  ok(!data.testCases && !(await p.evaluate(() => fetch('/api/world-studio/hits?entry=e1').then((r) => r.json()))).length, '觸發測試沒有寫任何紀錄');

  // 4. 夢境：校園線
  await p.evaluate((cid) => { sessionStorage.setItem('warmth.dream.open', JSON.stringify({ id: 'wa', cid })); WarmthOS.nav('Dream.html', {}); }, A.id);
  const fr = await waitFrame(p, 'Dream.html');
  await until(() => fr.evaluate(() => /綁了 2 條/.test((document.querySelector('.dr-wbc') || {}).innerText || '')), '夢的開頭：世界書綁了 2 條', 20000);
  ok(/作者設定/.test(await fr.evaluate(() => document.querySelector('.dr-wbc').innerText)), '夢的開頭：世界書標「作者設定」');
  await fr.evaluate(() => { document.getElementById('drview').scrollTop = 0; });
  await checkMemo(fr, '夢的開頭（世界書）');
  await shot(p, tag + '-world-dream');
  const n0 = (await reqs(p)).length;
  await fr.locator('#drmsg').fill('我們去宿舍看看');
  await tap(fr, '.dr-send');
  await until(async () => (await reqs(p)).length > n0, '校園線送出');
  const cq = (await reqs(p))[n0];
  ok(cq.system.startsWith('【分級】') && cq.system.length <= 7900, '校園線：【分級】第一段、≤7900');
  ok(/社團教室在舊大樓三樓/.test(cq.system) && /宿舍晚上十二點鎖門/.test(cq.system) && !/新霓市/.test(cq.system) && !/不應該出現/.test(cq.system), '校園線送出的：綁了這條線和「校園」的都帶；沒綁的、綁到刪掉的線的都不帶');
  await until(async () => (await stored(fr)).dreams.find((x) => x.id === 'wa').msgs.length === 4, '校園線 TA 回了');
  await sleep(2600);
  await fr.evaluate(() => { document.getElementById('drview').scrollTop = 0; });
  await until(() => fr.evaluate(() => /上一句帶了 2 條/.test((document.querySelector('.dr-wbc') || {}).innerText || '')), '上一句帶了 2 條');
  await tap(fr, '.dr-wbc');
  const sh = await sheetText(fr);
  ok(/綁了這條線的（2 條）/.test(sh) && /上一句帶了（2 條）/.test(sh) && /主線聊天、群聊和沈硯的別條世界線都不會帶/.test(sh), '世界書抽屜：綁了幾條、上一句帶了哪些、照實說只在這條線', sh.slice(0, 240));
  await checkMemo(fr, '世界書抽屜');
  await shot(p, tag + '-world-sheet');
  await tap(fr, '#drsheet .dr-ghost[data-s=x]');
  ok(!/社團教室在舊大樓|宿舍晚上/.test(JSON.stringify(await stored(fr))), '世界書的內容沒有寫進夢的存檔');
  // 5. 換到奇幻線：一條都不帶
  await fr.evaluate(() => { document.getElementById('drview').scrollTop = 0; });
  await tap(fr, '[data-t=switch]');
  await tap(fr, '#drsheet [data-s=go][data-id=wf]');
  await sleep(600);
  ok(!(await fr.evaluate(() => !!document.querySelector('.dr-wbc'))), '奇幻線沒有綁：夢的開頭沒有世界書那張卡');
  const n1 = (await reqs(p)).length;
  await fr.locator('#drmsg').fill('宿舍和社團教室在哪裡');
  await tap(fr, '.dr-send');
  await until(async () => (await reqs(p)).length > n1, '奇幻線送出');
  const fq = (await reqs(p))[n1];
  ok(fq.system.startsWith('【分級】') && !/【世界書/.test(fq.system) && !/社團教室在舊大樓|宿舍晚上十二點|新霓市|不應該出現/.test(fq.system), '奇幻線送出的：沒有校園線的世界書（就算說到「宿舍」也不帶）');
  await until(async () => (await stored(fr)).dreams.find((x) => x.id === 'wf').msgs.length === 4, '奇幻線 TA 回了');
  await sleep(2600);
  // 6. 到世界書把「主線的城市」綁到奇幻線，回到夢裡會重數
  await p.evaluate(() => WarmthOS.nav('WorldBook.html', {}));
  await sleep(800);
  await ws.locator('.mobile [data-action=list]').first().click().catch(() => {});
  await ws.locator('[data-action=edit]').filter({ hasText: '主線的城市' }).first().click();
  await ws.locator('[data-action=tab][data-i="3"]').first().click();
  await ws.locator('#dreambind').selectOption('id:wf');
  await until(() => ws.evaluate(() => /已儲存/.test(document.getElementById('status').textContent)), '改綁存好了', 8000);
  await p.evaluate(() => WarmthOS.nav('Dream.html', {}));
  await until(() => fr.evaluate(() => /綁了 1 條/.test((document.querySelector('.dr-wbc') || {}).innerText || '')), '回到夢裡：奇幻線綁了 1 條', 12000);
  ok(true, '從世界書改了綁定，回到夢裡重數');
  ok(errs.length === 0, '世界書・這條線：沒有頁面錯誤', errs);
  await ctx.close();
}

const chromium = await loadPlaywright();
const srv = await serve();
BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch();
try {
  if (!process.env.DREAM_ONLY || /safety/.test(process.env.DREAM_ONLY)) { await run(390, 844); await run(820, 1180); }
  if (!process.env.DREAM_ONLY || /lines/.test(process.env.DREAM_ONLY)) { await worldLines(390, 844); await worldLines(820, 1180); }
  if (!process.env.DREAM_ONLY || /memo/.test(process.env.DREAM_ONLY)) { await lineMemo(390, 844); await lineMemo(820, 1180); }
  if (!process.env.DREAM_ONLY || /world/.test(process.env.DREAM_ONLY)) { await worldBook(390, 844); await worldBook(820, 1180); }
} catch (e) { fail++; failed.push(String(e && e.message || e)); console.log('  ✗ ' + (e && e.stack || e)); }
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
console.log(fail ? '\n✗ ' + fail + ' 項沒過：\n  ' + failed.join('\n  ') : '\n✓ 全部 ' + pass + ' 項通過');
process.exit(fail ? 1 : 0);
