/* 朋友圈接上 App 裡真的角色（os/moments-live.js）＋刪角色之後各處一起清（os/char-gone.js）
   用法：node tools/moments-test/moments.e2e.mjs（MOM_SHOTS=資料夾 可以指定截圖位置）
   做的事：本機伺服器 → 示範帳號進 App → 先打開朋友圈（存下設計稿的示範動態）→ 刪掉所有官方角色、建一位自己的角色 →
   再打開朋友圈：好友名單、「誰會發動態」、動態、通知、分組都只剩自己的角色；示範好友（玄、喬安、媽媽、林主任）不再出現 →
   角色寫的朋友圈（/api/feed）拉進來、留言同步、你的公開動態送到後端 → 刪掉這位角色：朋友圈本機資料一起清、論壇補刪排進佇列。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.MOM_SHOTS ? resolve(process.env.MOM_SHOTS) : mkdtempSync(join(tmpdir(), 'moments-'));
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

const DEMO_NAMES = ['沈硯', '江逾白', '顧聞舟', '玄', '喬安', '媽媽', '林主任'];
const DEMO_KEYS = ['yan', 'bai', 'zhou', 'xuan', 'qiao', 'mom', 'boss'];
let BR, BASE;
async function open() {
  const ctx = await BR.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-TW', serviceWorkers: 'block' });
  // 不連外：模型、雲端一律擋掉
  await ctx.route(/\.invalid\//, (r) => r.abort());
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  p.on('frameattached', () => {});
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', 'warmth.guide.offer.v1': '1', 'warmth.beta.welcome.v1': '1', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && window.YWCharGone, null, { timeout: 60000 });
  await sleep(1500);
  return { ctx, p, errs };
}
const api = (p, path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, opt || null]);
function frameOf(p, name) { return p.frames().find((f) => f.url().indexOf('/os/' + name) >= 0) || null; }
async function moments(p) {
  await p.evaluate(() => WarmthOS.nav('Moments.dc.html', {}));
  let fr = null;
  for (let i = 0; i < 100 && !fr; i++) { fr = frameOf(p, 'Moments'); if (!fr) await sleep(100); }
  if (!fr) throw new Error('沒有打開朋友圈');
  await fr.waitForFunction(() => window.WOS && WOS.instance && WOS.instance() && WOS.instance().state && WOS.instance().state.data, null, { timeout: 20000 });
  await sleep(2200);
  return fr;
}
const home = async (p) => { await p.evaluate(() => WarmthOS.home && WarmthOS.home()); await sleep(900); };
let shotN = 0;
const shot = async (p, name) => { shotN++; await sleep(400); await p.screenshot({ path: join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png') }); };
const snap = (fr) => fr.evaluate(() => {
  const I = WOS.instance(), d = I.state.data, ks = new Set();
  d.posts.forEach((p) => { ks.add(p.by); p.likes.forEach((k) => ks.add(k)); p.seen.forEach((k) => ks.add(k)); p.comments.forEach((c) => { ks.add(c.by); if (c.to) ks.add(c.to); }); });
  (d.notes || []).forEach((n) => ks.add(n.by));
  (d.groups || []).forEach((g) => g.mem.forEach((k) => ks.add(k)));
  return { npcs: I.NPCS.slice(), who: Object.keys(I.WHO).map((k) => k + ':' + I.WHO[k].who), keys: [...ks], posts: d.posts.map((p) => ({ id: p.id, by: p.by, srv: p.srv || '', text: p.text, comments: p.comments.map((c) => c.by + '>' + c.text) })) };
});

async function run() {
  console.log('\n朋友圈：好友換成 App 裡真的角色、刪掉的角色各處一起清');
  const { p, errs } = await open();

  // ---- 01 先打開一次朋友圈：存下設計稿的示範資料（模擬以前就用過朋友圈的人） ----
  let fr = await moments(p);
  await fr.evaluate(() => { const I = WOS.instance(); I.persist(); });
  await sleep(600);
  await home(p);

  // ---- 02 刪掉所有官方角色、建一位自己的角色 ----
  // 示範帳號一開始可能沒有官方角色：先建一位叫「沈硯」的（名字對上設計稿內建的那位），之後刪掉
  const mk0 = await api(p, '/api/characters', { body: { name: '沈硯', data: { age: 28, relation: '朋友', occupation: '建築師' } } });
  ok(mk0.status === 200, '（準備）建立「沈硯」', mk0);
  const chars = (await api(p, '/api/characters')).body || [];
  const officials = chars.filter((c) => c.kind !== 'npc');
  ok(officials.length > 0, '（準備）帳號裡有角色可以刪', officials.map((c) => c.name));
  for (const c of officials) await api(p, '/api/characters/' + encodeURIComponent(c.id), { method: 'DELETE' });
  const left = ((await api(p, '/api/characters')).body || []).filter((c) => c.kind !== 'npc');
  ok(left.length === 0, '官方角色都刪掉了', left.map((c) => c.name));
  const pend = await p.evaluate(() => window.YWCharGone.pending());
  ok(officials.every((c) => pend.indexOf(c.name) >= 0), '論壇裡用這些角色名字發的貼文留言排進補刪佇列（沒連雲端，等登入後送出）', pend);
  const mk = await api(p, '/api/characters', { body: { name: '小雪', data: { age: 24, relation: '朋友', persona: '冷淡但很照顧人的大學學姊。', occupation: '研究生' } } });
  ok(mk.status === 200 && mk.body && mk.body.character, '（準備）建立自己的角色「小雪」', mk.status);
  const xueId = mk.body.character.id;

  // ---- 03 再打開朋友圈 ----
  fr = await moments(p);
  let s = await snap(fr);
  const xueKey = s.npcs[0];
  ok(s.npcs.length === 1 && /^c/.test(xueKey), '好友名單只剩自己的角色', s.npcs);
  ok(s.who.some((w) => w.endsWith(':小雪')) && !s.who.some((w) => DEMO_NAMES.some((n) => w.endsWith(':' + n))), 'WHO 裡沒有示範好友，有小雪', s.who);
  ok(!s.keys.some((k) => DEMO_KEYS.indexOf(k) >= 0), '動態、按讚、留言、通知、分組裡都沒有示範好友', s.keys);
  ok(!s.posts.some((x) => typeof x.id === 'number' && x.id <= 50), '設計稿一開始塞的示範動態（連「我」名下那幾則）也拿掉了', s.posts);
  const un = await fr.evaluate(() => { const d = WOS.instance().state.data; return { unread: d.unread, notes: (d.notes || []).length }; });
  ok(un.unread <= un.notes, '通知的未讀數跟著清掉的通知一起減少', un);
  const html = await fr.evaluate(() => document.body.innerText);
  const hits = DEMO_NAMES.map((n) => { const i = html.indexOf(n); return i >= 0 ? html.slice(Math.max(0, i - 30), i + 20).replace(/\s+/g, ' ') : ''; }).filter(Boolean);
  ok(!hits.length, '畫面上看不到任何示範好友的名字', hits);
  await shot(p, 'feed-after-delete');

  // 「誰會發動態」
  await fr.evaluate(() => { const I = WOS.instance(); I.cfgSet('mode', 1); I.setState({ panel: 'rules' }); });
  await sleep(500);
  const perTxt = await fr.evaluate(() => { const a = [...document.querySelectorAll('aside')].find((e) => /誰會發動態/.test(e.innerText)); return a ? a.innerText : ''; });
  ok(perTxt.indexOf('小雪') >= 0 && !DEMO_NAMES.some((n) => perTxt.indexOf(n) >= 0), '「指定角色」的名單畫出來是小雪、沒有示範好友', perTxt.slice(0, 300));
  const setTxt = await fr.evaluate(() => { const I = WOS.instance(); return I.state.data.cfg.per ? Object.keys(I.state.data.cfg.per) : []; });
  ok(!setTxt.some((k) => DEMO_KEYS.indexOf(k) >= 0), '「誰會發動態」的設定裡沒有示範好友', setTxt);
  const chars2 = await fr.evaluate(() => { const I = WOS.instance(); return I.NPCS.map((k) => I.WHO[k].who); });
  ok(chars2.length === 1 && chars2[0] === '小雪', '「誰會發動態」名單是小雪', chars2);
  // 打開設定的「誰會發動態」區塊截圖
  await fr.evaluate(() => { const el = [...document.querySelectorAll('*')].find((e) => e.children.length === 0 && /誰會發動態/.test(e.textContent)); if (el) el.scrollIntoView({ block: 'start' }); });
  await shot(p, 'settings-who-posts');
  await fr.evaluate(() => { const I = WOS.instance(); I.cfgSet('mode', 0); I.setState({ panel: '' }); });
  await sleep(400);

  // ---- 04 角色寫的朋友圈（/api/feed）拉進來 ----
  const now = Date.now();
  await fr.evaluate(([xueId, now]) => {
    const real = WOS.api.bind(WOS);
    window.__feed = [{ id: 'p_test1', authorType: 'character', authorId: xueId, content: '實驗室的燈又只剩我這一盞。', images: [], likes: [], createdAt: now - 60000,
      comments: [{ id: 'cm_n1', authorType: 'netizen', authorId: 'n1', content: '路人留言', replyTo: null, createdAt: now - 50000 }] }];
    WOS.api = function (path, opt) { if (path === '/api/feed') return Promise.resolve(JSON.parse(JSON.stringify(window.__feed))); return real(path, opt); };
  }, [xueId, now]);
  await fr.evaluate(() => WOS.instance().refresh());
  await sleep(400);
  const tst = await fr.evaluate(() => WOS.instance().state.toast);
  ok(tst && tst.text === '有新動態', '下拉更新拉到角色新寫的動態：提示「有新動態」', tst);
  await sleep(800);
  s = await snap(fr);
  const imp = s.posts.find((x) => x.srv === 'p_test1');
  ok(imp && imp.by === xueKey && imp.text.indexOf('實驗室') >= 0, '小雪寫的朋友圈出現在動態裡', s.posts.slice(0, 3));
  ok(imp && imp.comments.length === 0, '路人（netizen）的留言不放進來（朋友圈只看得到好友）', imp && imp.comments);
  await shot(p, 'feed-char-post');

  // 你在小雪的動態底下留言 → 送到後端（這裡攔下來看）
  const calls = [];
  await fr.evaluate(() => { const prev = WOS.api; window.__calls = []; WOS.api = function (path, opt) { if (/^\/api\/posts/.test(path)) { window.__calls.push([path, opt]); return Promise.resolve({ ok: true, id: 'p_mine1' }); } return prev(path, opt); }; });
  await fr.evaluate((id) => { const I = WOS.instance(); I.openReply(id, null); I.setState({ rtext: '早點回家。' }); I.sendRt(); }, imp.id);
  await sleep(500);
  let sent = await fr.evaluate(() => window.__calls);
  ok(sent.some((c) => c[0] === '/api/posts/p_test1/comments' && c[1].body.content === '早點回家。'), '在角色動態底下留言會送到後端（角色照人設回覆）', sent);
  await sleep(2600);
  s = await snap(fr);
  const imp2 = s.posts.find((x) => x.srv === 'p_test1');
  ok(imp2.comments.length === 1, '自己的角色沒有罐頭台詞：不會自動冒出設計稿的示範回覆', imp2.comments);

  // 後端寫好的回覆同步回來，不重複自己的留言
  await fr.evaluate(([now]) => { window.__feed[0].comments.push({ id: 'cm_me1', authorType: 'user', authorId: 'user', content: '早點回家。', replyTo: null, createdAt: now - 1000 }, { id: 'cm_x1', authorType: 'character', authorId: window.__feed[0].authorId, content: '嗯，快好了。', replyTo: 'cm_me1', createdAt: Date.now() }); }, [now]);
  await fr.evaluate(() => WOS.instance().refresh());
  await sleep(1200);
  s = await snap(fr);
  const imp3 = s.posts.find((x) => x.srv === 'p_test1');
  ok(imp3.comments.length === 2 && imp3.comments[1] === xueKey + '>嗯，快好了。', '角色的回覆同步進來，自己的留言沒有重複', imp3.comments);
  await fr.evaluate(() => WOS.instance().setState({ reply: null, kb: Object.assign({}, WOS.instance().state.kb, { on: false }) }));
  await shot(p, 'feed-reply');

  // 你發的公開動態送一份到後端
  await fr.evaluate(() => { const I = WOS.instance(); I.publishPost({ by: 'me', t: 'text', text: '今天下雨了。', imgs: [], vis: 0, likes: [], comments: [], hide: [], seen: [], at: Date.now() }); });
  await sleep(800);
  sent = await fr.evaluate(() => window.__calls);
  ok(sent.some((c) => c[0] === '/api/posts' && c[1].body.content === '今天下雨了。'), '自己發的公開動態送到後端（角色會來留言）', sent.map((c) => c[0]));
  s = await snap(fr);
  ok(s.posts.some((x) => x.by === 'me' && x.text === '今天下雨了。' && x.srv === 'p_mine1'), '本機動態記下後端那份的編號（之後的留言對得上）', s.posts.filter((x) => x.by === 'me').slice(0, 2));
  await fr.evaluate(() => { const I = WOS.instance(); I.publishPost({ by: 'me', t: 'text', text: '只給自己看', imgs: [], vis: 2, likes: [], comments: [], hide: ['x'], seen: [], at: Date.now() }); });
  await sleep(500);
  sent = await fr.evaluate(() => window.__calls);
  ok(!sent.some((c) => c[1] && c[1].body && c[1].body.content === '只給自己看'), '僅自己可見的動態不送去後端', sent.map((c) => c[0]));
  await sleep(4000);
  await fr.evaluate(() => WOS.instance().persist());
  await sleep(600);

  // ---- 05 刪掉小雪：朋友圈本機資料一起清 ----
  await home(p);
  await api(p, '/api/characters/' + encodeURIComponent(xueId), { method: 'DELETE' });
  await sleep(500);
  const stored = await p.evaluate((k) => { const m = JSON.parse(localStorage.getItem('warmth.moments') || '{}'); const ks = new Set(); (m.posts || []).forEach((p) => { ks.add(p.by); p.likes.forEach((x) => ks.add(x)); p.comments.forEach((c) => ks.add(c.by)); }); (m.notes || []).forEach((n) => ks.add(n.by)); return { has: ks.has(k), n: (m.posts || []).length }; }, xueKey);
  ok(!stored.has, '刪掉小雪後，存在這台裝置的朋友圈裡沒有 TA 的動態、讚、留言、通知', stored);
  ok((await p.evaluate(() => window.YWCharGone.pending())).indexOf('小雪') >= 0, '論壇補刪佇列有小雪');
  fr = await moments(p);
  s = await snap(fr);
  ok(s.npcs.length === 0 && !s.keys.includes(xueKey), '再打開朋友圈：一位好友都沒有，小雪的東西都不在', { npcs: s.npcs, keys: s.keys });
  await shot(p, 'feed-empty');

  const bad = errs.filter((e) => !/ResizeObserver|\.invalid|net::|Failed to fetch/.test(e));
  ok(!bad.length, '過程中沒有程式錯誤', bad);
}

const srv = await serve();
BASE = 'http://127.0.0.1:' + srv.address().port;
const chromium = await loadPlaywright();
BR = await chromium.launch();
try { await run(); } catch (e) { fail++; failed.push('執行中斷：' + e.message); console.log('  ✗ 執行中斷：' + (e.stack || e.message)); }
await BR.close(); srv.close();
console.log('\n' + pass + ' 通過，' + fail + ' 失敗' + (fail ? '：\n  - ' + failed.join('\n  - ') : '') + '\n截圖：' + SHOTS);
process.exit(fail ? 1 : 0);
