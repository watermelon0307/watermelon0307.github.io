#!/usr/bin/env node
/* 角色生命檔案的頁面（os/LifeFile.html，2026-12-17）：在真的瀏覽器裡走一遍（Playwright／Chromium）
   用法
     node tools/lifefile-test/lifefile.e2e.mjs                            （找不到 Playwright 時設 PLAYWRIGHT_MODULE）
     LIFEFILE_SHOTS=資料夾 node tools/lifefile-test/lifefile.e2e.mjs      截圖存到指定資料夾（沒給就放系統暫存）
   只連這個測試自己開的本機伺服器（開機會叫的字型、天氣外站擋掉並記下，其他外站算失敗）；沒有接模型，後端用內建的離線示範模型。
   手機 390×844、iPad 820×1180 各開一個乾淨的瀏覽器：
   1. 一位有完整內心生活（TA 眼中的自己三版、七週興趣、目標、作品、夢）、73 筆經歷的角色：從聊天室的角色資料卡按「生命檔案」進來
   2. 五個分頁都有內容；每一塊都標出處（作者設定／AI 生成（模擬）／依資料整理）；固定句不當成 TA 的話；夢境自己一頁、寫明「這只是夢」，不混進經歷；
      打開頁面、看遍五個分頁都不叫模型（不叫 /api/ai/*、/inner，模型的任何方法都沒被呼叫）
   3. 經歷：先 60 筆，捲到底自動載入更早的（全部，不重複），按種類篩選
   4. 「這不像 TA」：重新整理頁面之後還在（後端也記著），再復原
   5. 從沒聊過的角色（右上角「換一位角色」換過去）：照實說「你們還沒在私聊說過話」，按「去跟 TA 聊天」真的打開那位的聊天室
   6. 每個分頁：沒有左右捲動、按鈕至少 44px、字至少 11px、頁面上沒有「他／她」；截圖（手機另有夜間主題一張）
   7.（手機）請 AI 依背景整理成時間軸：沒按不叫模型；按了叫一次、標「AI 生成」、還沒存；按「存成我的版本」先問一次，
      「再想想」不存；「確定存」（連按兩下）才寫一次 data.timeline，背景故事一個字都不改
   8.（手機）角色搜尋的角色頁、記憶館「看完整成長」也進得來（記憶館直接開「成長」）、網址 ?c= 也行；
      上次看的角色已經不在了，就改看角色清單上的第一位 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.LIFEFILE_SHOTS ? resolve(process.env.LIFEFILE_SHOTS) : mkdtempSync(join(tmpdir(), 'life-file-page-'));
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
async function until(fn, label, ms = 12000) {
  const t = Date.now();
  let last;
  while (Date.now() - t < ms) { try { last = await fn(); if (last) return last; } catch (e) { last = e && e.message; } await sleep(150); }
  throw new Error('等不到：' + label + (last ? '（' + String(last).slice(0, 160) + '）' : ''));
}

/* ---------- 開瀏覽器、進 App ---------- */
const PRE_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'api.open-meteo.com'];
let BR, BASE;
async function open(w, h) {
  const ctx = await BR.newContext({ viewport: { width: w, height: h }, locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block' });
  const outside = [];
  await ctx.route('**/*', (r) => { const u = r.request().url(); if (u.startsWith(BASE + '/') || u.startsWith('data:') || u.startsWith('blob:')) return r.continue(); outside.push(u.slice(0, 80)); return r.abort(); });
  const p = await ctx.newPage(), errs = [];
  p.setDefaultTimeout(15000);
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', 'warmth.tutorial': JSON.stringify({ steps: {}, hints: false }), yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.YWVecMemApp && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 });
  await sleep(1500);
  return { ctx, p, errs, outside };
}
function frameOf(p, name) { return p.frames().find((f) => f.url().indexOf('/os/' + name) >= 0) || null; }
async function waitFrame(p, name) {
  let fr = null;
  for (let i = 0; i < 150 && !fr; i++) { fr = frameOf(p, name); if (!fr) await sleep(100); }
  if (!fr) throw new Error('找不到頁面 ' + name);
  return fr;
}
async function page(p, name) {
  await p.evaluate((n) => WarmthOS.nav(n, {}), name);
  const fr = await waitFrame(p, name);
  await sleep(1200);
  return fr;
}
let shotN = 0;
const shot = async (p, name) => { shotN++; await sleep(450); const f = join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png'); await p.screenshot({ path: f }); return f; };
const api = (p, path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, opt || null]);
const createChar = async (p, name, data) => { const r = await api(p, '/api/characters', { body: { name, kind: 'custom', data } }); if (r.status !== 200) throw new Error('建立角色失敗 ' + r.status + ' ' + JSON.stringify(r.body)); return r.body.character || r.body; };
async function chatOf(p, name) {
  const mf = await page(p, 'Main.dc.html');
  await sleep(1000);
  let k = null;
  for (let i = 0; i < 40 && !k; i++) {
    k = await mf.evaluate((n) => { const I = WOS.instance(), L = I && I.__live; if (!L || !L.charOf) return null; const k = Object.keys(L.charOf).find((x) => L.charOf[x] && L.charOf[x].name === n); if (k) I.openChat(k); return k || null; }, name);
    if (!k) await sleep(250);
  }
  if (!k) throw new Error('聊天列表裡找不到 ' + name);
  await sleep(1200);
  return { mf, k };
}

/* ---------- 測試資料 ---------- */
const DAY = 864e5;
const A_DATA = {
  age: '24', relation: '朋友', birthday: '07-18', occupation: '咖啡店店員，也接攝影案', district: '台北大稻埕', persona: '話不多，記得每個人的口味。',
  background: '在基隆港邊長大，爸爸是漁船的輪機員，常常一出海就是半個月。高中時拿到第一台底片相機，開始拍港口的清晨。大學到台北念設計，畢業後在大稻埕一間老咖啡店工作，休假時接婚禮和商品攝影。\n人生時間軸：\n童年：在基隆港邊長大，常在漁會門口等爸爸回來\n高中：拿到第一台底片相機，開始拍港口的清晨\n大學：到台北念設計，第一次自己租房子\n現在：在大稻埕的老咖啡店上班，休假時接攝影案',
  timeline: [{ p: '童年', t: '在基隆港邊長大，常在漁會門口等爸爸回來' }, { p: '高中', t: '拿到第一台底片相機，開始拍港口的清晨' }, { p: '大學', t: '到台北念設計，第一次自己租房子' }, { p: '現在', t: '在大稻埕的老咖啡店上班，休假時接攝影案' }],
  circle: [{ name: '阿嬤', role: '家人', personaLine: '住在基隆，每週打電話問有沒有吃飯' }, { name: '小鹿', role: '同事', personaLine: '咖啡店的另一個店員，愛講冷笑話' }],
  likes: ['底片攝影', '手沖咖啡', '港口的清晨'], dislikes: ['香菜', '被催促'],
  secrets: [{ text: '其實很怕深水，雖然在港邊長大', revealed: true }, { text: '這一句還沒說出口', revealed: false }]
};
const B_BG = '在山城長大，大學學設計，畢業後在台中開了一間花店。';
const B_DATA = { age: '27', relation: '朋友', persona: '安靜，喜歡花。', background: B_BG };
// 內心生活：TA 眼中的自己三版（舊的沒有來源＝改版前、固定句、AI 寫的）、七週興趣、目標、作品（AI／固定句）、夢（AI／固定句）
function lifeDoc(now) {
  const T0 = now - 46 * DAY, snaps = [];
  for (let w = 0; w < 7; w++) snaps.push({ at: T0 + w * 7 * DAY, interests: [{ name: '攝影', value: 52 + w * 4, loved: w >= 3 }, { name: '手沖咖啡', value: 70 - w, loved: w < 3 }, { name: '老歌', value: 20 + w * 3, loved: false }, { name: '散步', value: 44 - w * 2, loved: false }, { name: '植物', value: 10 + w * 2, loved: false }] });
  return {
    version: 1, bornAt: T0, cursor: now - DAY, interestsAt: now - DAY, interests: { 攝影: 78, 手沖咖啡: 64, 老歌: 41, 散步: 31, 植物: 22 }, interestHistory: snaps,
    goals: [{ id: 'g-mf', type: '技能', title: '學會用中片幅相機', progress: 3, total: 8, deadline: now + 20 * DAY, createdAt: now - 10 * DAY }],
    artifacts: [
      { id: 'ar-tpl', title: '一篇沒寫成的筆記', form: '短文', text: '固定句的作品內文', at: now - 20 * DAY, goalId: 'g-old', goalType: '創作', src: 'template' },
      { id: 'ar-port', title: '清晨六點的港口', form: '短文', text: '六點的港口還沒醒，只有漁會的燈亮著。我把底片相機舉起來，又放下，覺得有些畫面只適合用眼睛記。', at: now - 5 * DAY, goalId: 'g-port', goalType: '創作', src: 'ai' }
    ],
    self: [
      { version: 1, base: '我是慢熱的人，習慣先觀察再說話。', current: '最近比較常主動開口了。', unsure: '不確定這樣是不是太黏人。', at: now - 40 * DAY, vetoed: false },
      { version: 2, base: '固定句的自我介紹', current: '', unsure: '', at: now - 25 * DAY, vetoed: false, src: 'template' },
      { version: 3, base: '我是會把別人的口味記在心上的人。', current: '這陣子開始願意讓人看見自己拍的照片。', unsure: '', at: now - 8 * DAY, vetoed: false, src: 'ai' }
    ],
    dreams: [
      { id: 'dr-ship', kind: 'dream', depth: 'deep', dream: '夢見爸爸的船在霧裡靠岸，甲板上全是剛曬好的床單。', image: '霧裡的船', residue: '', at: now - 9 * DAY, wokeAt: null, src: 'ai' },
      { id: 'dr-tpl', kind: 'dream', depth: 'light', dream: '固定句的夢', image: '固定句的畫面', residue: '', at: now - 6 * DAY, wokeAt: null, src: 'template' },
      { id: 'dr-cam', kind: 'dream', depth: 'light', dream: '夢到港口的燈塔變成一台很大的相機，快門一直按不下去。', image: '燈塔', residue: '醒來手指還在找快門', at: now - 2 * DAY, wokeAt: null, mentionedAt: now - 2 * DAY + 3 * 36e5, src: 'ai' }
    ],
    preoccupations: [], valenceShift: 0, thoughts: { fleeting: [], lingering: [] }
  };
}
const LIFE = [['散步', '沿著河堤走到大橋下，風有點大，回來的路上買了烤地瓜。'], ['煮咖啡', '試了新的淺焙豆子，酸得剛好，記下水溫 91 度。'], ['拍照', '在迪化街拍了一整卷底片，最後一張留給老闆的貓。'], ['看老電影', '重看了一部老電影，看到火車進站那段又停下來。'], ['整理照片', '把上個月的底片掃描進電腦，挑了十二張。'], ['澆花', '陽台的薄荷長得太快，剪了一些泡茶。']];
const OTHER = [['memory', '記下了 2 件事', '你說最近在準備面試'], ['diary', '寫了 12-10 的日記', ''], ['call', '和你通了 12 分鐘的電話', ''], ['home', '在留言匣留了一張紙條', ''], ['post', '發了一則動態', '今天的港口沒有霧。'], ['message', '主動找你聊天', ''], ['plan', '監督你：早點睡', ''], ['tool', '幫你查了明天的天氣', ''], ['order', '收到你送的禮物', ''], ['world', '和小鹿去了夜市', '']];
function footprints(id, now) {
  const rows = [];
  for (let i = 0; i < 70; i++) {
    const at = now - 46 * DAY + Math.round(i * 15.6 * 36e5);
    if (i % 2 === 0) { const L = LIFE[(i / 2) % LIFE.length]; rows.push(['fp_life_t_' + id + '_' + String(i).padStart(3, '0'), 'life', L[0], L[1], at, i % 10 === 4 ? 'template' : i < 12 ? null : 'ai']); }
    else { const O = OTHER[((i - 1) / 2) % OTHER.length]; rows.push(['fp_t_' + id + '_' + String(i).padStart(3, '0'), O[0], O[1], O[2], at, i < 12 ? null : 'record']); }
  }
  rows.push(['fp_goal_' + id + '_g-port', 'growth', '完成了目標：拍完一卷港口的底片', '創作・5/5', now - 6 * DAY, 'record']);
  rows.push(['fp_art_' + id + '_g-port', 'artifact', '寫了一篇短文：清晨六點的港口', '六點的港口還沒醒，只有漁會的燈亮著。', now - 5 * DAY, 'ai']);
  rows.push(['fp_goal_' + id + '_g-call', 'growth', '目標到期，先放下了：每週跟阿嬤通一次電話', '生活・2/4', now - 2 * DAY, 'record']);
  return rows;
}
async function seed(p, id, now) {
  await p.evaluate(({ id, now, doc, fps, DAY }) => {
    const db = YWVecMemApp.db;
    db.run('INSERT INTO inner_state(character_id, data, updated_at) VALUES(?,?,?) ON CONFLICT(character_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at', id, JSON.stringify(doc), now);
    for (const [fid, kind, title, detail, at, src] of fps) db.run('INSERT OR IGNORE INTO footprints(id, character_id, kind, title, detail, created_at, src) VALUES(?,?,?,?,?,?,?)', fid, id, kind, title, detail, at, src);
    const log = [{ at: now - 30 * DAY, key: 'deep', reason: '聊得很深入', delta: 6 }, { at: now - 12 * DAY, key: 'gift', reason: '收到你的禮物', delta: 4 }, { at: now - DAY, key: 'deep', reason: '聊得很深入', delta: 5 }];
    db.run('INSERT INTO relationship(character_id, points, stage, stage_since, events) VALUES(?,?,?,?,?) ON CONFLICT(character_id) DO UPDATE SET points = excluded.points, stage = excluded.stage, stage_since = excluded.stage_since, events = excluded.events', id, 268, 2, now - 18 * DAY, JSON.stringify(log));
    const c = db.get("SELECT id FROM conversations WHERE type = 'direct' AND members = ?", JSON.stringify([id]));
    if (c) db.run('INSERT INTO messages(id, conversation_id, sender, kind, content, meta, created_at) VALUES(?,?,?,?,?,?,?)', 'm_seed_' + id, c.id, 'user', 'text', '早安，今天港口有霧嗎？', '{}', now - 46 * DAY);
  }, { id, now, doc: lifeDoc(now), fps: footprints(id, now), DAY });
}

/* ---------- 生命檔案頁面的小工具 ---------- */
// 用輪詢（不用 waitForFunction）：頁面重新整理時舊的執行環境會不見，輪詢會自己重試
const waitLife = (fr, name) => until(() => fr.evaluate((n) => { const h = document.querySelector('.lf-cv-n h2'); return !!(h && h.textContent === n && document.querySelector('#lf-panel .lf-sh')); }, name), '生命檔案打開「' + name + '」', 20000);
// 重新整理這一頁（等一下再重新整理，evaluate 才不會被導航打斷）；給 qid 就改成網址 ?c=qid、忘掉上次看的那位
async function reload(fr, qid) {
  await fr.evaluate((qid) => { if (qid) { history.replaceState(null, '', location.pathname + '?c=' + encodeURIComponent(qid)); localStorage.removeItem('warmth.life.last'); } setTimeout(() => location.reload(), 30); }, qid || '');
  await sleep(900);
}
async function tab(fr, t) {
  // Sample the actual hit area while pressed and during the spring. A
  // stationary measurement after the animation can miss a 41px-high tab.
  await fr.evaluate(t => {
    const button = document.getElementById('lf-t-' + t);
    window.tabTouch = new Promise(resolve => {
      const missed = setTimeout(() => resolve({ min: 0, frames: 0 }), 10000);
      button.addEventListener('pointerdown', () => {
        clearTimeout(missed);
        const start = performance.now();
        let min = Infinity, frames = 0;
        function measure() {
          const box = button.getBoundingClientRect();
          min = Math.min(min, box.width, box.height);
          frames++;
          if (performance.now() - start < 380) requestAnimationFrame(measure);
          else resolve({ min, frames });
        }
        measure();
      }, { once: true });
    });
  }, t);
  await fr.click('#lf-t-' + t);
  const touch = await fr.evaluate(async () => {
    const measured = await window.tabTouch;
    delete window.tabTouch;
    return measured;
  });
  ok(touch.frames > 1 && touch.min >= 43.5, '切換 ' + t + ' 時觸控範圍保持 44×44', touch);
  await fr.waitForFunction((t) => document.getElementById('lf-t-' + t).getAttribute('aria-selected') === 'true' && !!document.querySelector('#lf-panel .lf-sh'), t);
}
const panelText = (fr) => fr.evaluate(() => document.getElementById('lf-panel').innerText);
// 每一張卡片右上角都有出處章
const cardsSrc = (fr) => fr.evaluate(() => [...document.querySelectorAll('#lf-panel .lf-card')].map((c) => [(c.querySelector('h3') || {}).textContent || '', ((c.querySelector(':scope > .lf-ch .lf-src') || {}).textContent || '').trim()]));
// 版面：沒有左右捲動、沒有東西跑出畫面、按鈕至少 44×44（圓按鈕看得到 38～40、摸得到多 6）、字至少 11px、沒有「他／她」
const layout = (fr) => fr.evaluate(() => {
  const sc = document.getElementById('lf-scroll'), vw = innerWidth;
  const over = sc.scrollWidth > sc.clientWidth + 1 || document.documentElement.scrollWidth > vw + 1;
  const out = [...document.querySelectorAll('#lf *')].filter((e) => { if (e.closest('.lf-kinds, .lf-tbl-w, .lf-sheet')) return false; const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > vw + 1 || r.left < -1); }).map((e) => String(e.className || e.tagName)).slice(0, 6);
  const small = [...document.querySelectorAll('#lf button, #lf summary')].filter((b) => { const r = b.getBoundingClientRect(); if (!r.width) return false; const pad = b.classList.contains('wk-round') ? 6 : 0; return r.height + pad < 43.5 || r.width + pad < 43.5; }).map((b) => (b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 14) + ' ' + Math.round(b.getBoundingClientRect().width) + '×' + Math.round(b.getBoundingClientRect().height));
  const tiny = [...document.querySelectorAll('#lf *')].filter((e) => { if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return false; const r = e.getBoundingClientRect(); return r.width > 0 && parseFloat(getComputedStyle(e).fontSize) < 11; }).map((e) => String(e.className || e.tagName) + ' ' + getComputedStyle(e).fontSize).slice(0, 6);
  return { over, out, small, tiny, heShe: /[他她]/.test(document.getElementById('lf').innerText.replace(/其他/g, '')) };
});
async function checkLayout(fr, label) {
  const L = await layout(fr);
  ok(!L.over && !L.out.length, label + '：沒有左右捲動、沒有東西跑出畫面', L);
  ok(!L.small.length, label + '：按鈕至少 44×44', L.small);
  ok(!L.tiny.length, label + '：字至少 11px', L.tiny);
  ok(!L.heShe, label + '：頁面上沒有「他／她」');
}
async function scrollBottom(fr) { await fr.evaluate(() => { const s = document.getElementById('lf-scroll'); s.scrollTop = s.scrollHeight; }); }
const lifeOf = async (p, id, q) => (await api(p, '/api/characters/' + id + '/life' + (q ? '?' + q : ''))).body;

/* ================= 每個尺寸走一遍 ================= */
async function run(w, h, full) {
  const tag = w + 'x' + h;
  console.log('\n' + (w < 600 ? '手機' : 'iPad') + ' ' + w + '×' + h);
  const { ctx, p, errs, outside } = await open(w, h);
  const now = Date.now();
  // Keep the empty fixture empty even when the background scheduler runs.
  // living-soul.e2e also verifies an unchatted role with real simulation data.
  const A = await createChar(p, '林知夏', A_DATA), B = await createChar(p, '沒聊過的阿澄', { ...B_DATA, proactiveOff:true });
  await seed(p, A.id, now);

  // ---- 1. 聊天室資料卡 → 生命檔案 ----
  const { mf } = await chatOf(p, '林知夏');
  await mf.evaluate(() => WOS.instance().setState({ prof: true }));
  const card = mf.locator('[role="dialog"][aria-label$=" 的資料卡"]');
  await card.waitFor({ timeout: 10000 });
  await sleep(600); await card.locator('button[aria-label^="TA 的世界"]').click();
  const btn = mf.locator('.yq-s.tw.in [data-q="it"][data-v="life"]');
  await btn.scrollIntoViewIfNeeded();
  await sleep(400);
  ok(await btn.isVisible(), '聊天室資料卡 → TA 的世界，有「角色檔案」');
  ok(/生命檔案/.test(await btn.innerText()), '副標寫著「生命檔案」，找得到原本的名字');
  if (full) await shot(p, tag + '-profile-card');
  // 從這裡開始記：外殼收到的 /api 請求、模型的每一次呼叫（/life 只會讀 llm.get().name 判斷有沒有接上模型，那不算呼叫）
  await p.evaluate(() => {
    const app = YWVecMemApp;
    window.__spy = { model: [], api: [] };
    if (!window.__spyOn) {
      window.__spyOn = 1;
      const f = window.fetch;
      window.fetch = function (input, init) { try { const u = typeof input === 'string' ? input : input && input.url; if (u && u.indexOf('/api/') >= 0) window.__spy.api.push(((init && init.method) || 'GET') + ' ' + String(u).replace(location.origin, '')); } catch (e) { /* 略過 */ } return f.apply(this, arguments); };
      const get = app.llm.get.bind(app.llm);
      app.llm.get = (o) => { const pv = get(o); return new Proxy(pv, { get(t, k) { const v = t[k]; if (typeof v !== 'function') return v; return (...a) => { window.__spy.model.push(String(k) + ' ' + String((a[0] && a[0].system) || '').slice(0, 40)); return v.apply(t, a); }; } }); };
    }
  });
  await btn.click();
  const fr = await waitFrame(p, 'LifeFile.html');
  await waitLife(fr, '林知夏');
  await sleep(400);
  const life0 = await lifeOf(p, A.id, 'limit=1'), total = life0.experiences.total;
  ok(total >= 73, '這位角色的經歷超過 60 筆（' + total + ' 筆）', total);

  const cover = await fr.evaluate(() => ({ tabs: [...document.querySelectorAll('#lf-tabs [role="tab"]')].map((b) => b.textContent), facts: [...document.querySelectorAll('.lf-cv-f div')].map((d) => d.querySelector('dt').textContent + '＝' + d.querySelector('dd').textContent), src: [...document.querySelectorAll('.lf-cover .lf-src')].map((s) => s.textContent.trim()), status: (document.querySelector('.lf-cv-s') || {}).textContent || '', title: document.getElementById('lf-title').textContent }));
  eq(cover.tabs, ['人生故事', '成長', '經歷', '興趣與目標', '夢境'], '五個分頁：人生故事／成長／經歷／興趣與目標／夢境');
  eq(cover.facts, ['生日＝7 月 18 日', '年紀＝24 歲', '職業＝咖啡店店員，也接攝影案', '住在＝台北大稻埕'], '封面：作者寫的生日、年紀、職業、住在');
  eq(cover.src, ['作者設定'], '封面的資料標「作者設定」');
  ok(/認識第 \d+ 天/.test(cover.status) && /開始記錄 TA 自己的生活/.test(cover.status), '封面一句話：認識第幾天、從哪天開始記錄 TA 自己的生活', cover.status);
  await shot(p, tag + '-1-story-cover');

  // ---- 2. 五個分頁 ----
  // i. 人生故事
  let t = await panelText(fr);
  ok(t.indexOf('在基隆港邊長大') >= 0 && t.indexOf('人生時間軸：') < 0, '背景故事照作者寫的（時間軸那段不重複出現在背景故事裡）');
  eq(await fr.evaluate(() => [...document.querySelectorAll('.lf-tl li .lf-tl-p')].map((x) => x.textContent)), ['童年', '高中', '大學', '現在'], '人生時間軸四個時期');
  ok(t.indexOf('阿嬤') >= 0 && t.indexOf('小鹿') >= 0, '身邊的人');
  ok(t.indexOf('其實很怕深水') >= 0 && t.indexOf('這一句還沒說出口') < 0 && t.indexOf('還有 1 個秘密 TA 還沒跟你說。') >= 0, '秘密只給說出口的，沒說的只說還有幾個');
  let src = await cardsSrc(fr);
  ok(src.length >= 5 && src.every((x) => x[1] === '作者設定'), '人生故事每一塊都標「作者設定」', src);
  await checkLayout(fr, '人生故事');
  await fr.evaluate(() => { const s = document.getElementById('lf-scroll'); s.scrollTop = s.clientHeight * 0.9; });
  await shot(p, tag + '-1-story-more');

  // ii. 成長
  await tab(fr, 'growth');
  await fr.waitForSelector('.lf-ms li', { timeout: 10000 });
  t = await panelText(fr);
  ok(t.indexOf('現在是「朋友」') >= 0 && (await fr.evaluate(() => (document.querySelector('.lf-steps li.on span') || {}).textContent)) === '朋友', '和你的關係：階段走到「朋友」');
  eq(await fr.evaluate(() => document.querySelectorAll('.lf-log li').length), 3, '關係最近的變化（3 筆）');
  const vers = await fr.evaluate(() => [...document.querySelectorAll('.lf-ver')].map((v) => [+v.dataset.ver, (v.querySelector('.lf-ver-st') || {}).textContent || '', ((v.querySelector('.lf-src') || {}).textContent || '').trim()]));
  eq(vers, [[3, 'TA 現在用這一版', ''], [2, '', 'AI 沒有寫成，只有紀錄'], [1, '', '']], 'TA 眼中的自己：新到舊、第 3 版在用、固定句那版標「AI 沒有寫成，只有紀錄」');
  ok(t.indexOf('固定句的自我介紹') < 0 && t.indexOf('我是慢熱的人') >= 0 && t.indexOf('我是會把別人的口味記在心上的人') >= 0, '固定句不當成 TA 的話；改版前的（沒有來源）照樣顯示');
  eq(await fr.evaluate(() => [document.querySelectorAll('.lf-spark li').length, document.querySelectorAll('.lf-tbl tbody tr').length, document.querySelectorAll('.lf-spark .lf-sp-w[role="img"][aria-label]').length]), [5, 7, 5], '興趣的變化：五個興趣各一條線（有文字說明）、每週的數字表 7 列');
  eq(await fr.evaluate(() => [...document.querySelectorAll('.lf-ms li b')].map((b) => b.textContent)), ['目標到期，先放下了：每週跟阿嬤通一次電話', '完成了目標：拍完一卷港口的底片'], '達成與放下的目標');
  src = await cardsSrc(fr);
  eq(src.map((x) => x[1]), ['依資料整理', 'AI 生成（模擬）', '依資料整理', '依資料整理'], '成長每一塊都標出處（關係、興趣、目標＝依資料整理；TA 眼中的自己＝AI 生成（模擬））');
  await checkLayout(fr, '成長');
  await shot(p, tag + '-2-growth');
  await fr.evaluate(() => document.querySelector('.lf-spark').scrollIntoView({ block: 'center' }));
  await shot(p, tag + '-2-growth-interests');

  // ---- 4. 「這不像 TA」：重新整理之後還在，再復原 ----
  await fr.evaluate(() => document.querySelector('.lf-ver[data-ver="3"]').scrollIntoView({ block: 'center' }));
  await fr.click('.lf-ver[data-ver="3"] [data-a="veto"]');
  await fr.waitForSelector('.lf-ver[data-ver="3"].vetoed', { timeout: 10000 });
  ok((await fr.evaluate(() => document.querySelector('.lf-ver[data-ver="3"] .lf-ver-st').textContent)) === '你說這不像 TA', '按「這不像 TA」：那一版標「你說這不像 TA」');
  ok((await lifeOf(p, A.id, 'limit=1')).growth.self.find((x) => x.version === 3).vetoed === true, '後端記下了（第 3 版 vetoed）');
  await reload(fr);
  await waitLife(fr, '林知夏');
  await tab(fr, 'growth');
  ok(await fr.evaluate(() => { const v = document.querySelector('.lf-ver[data-ver="3"]'); return !!(v && v.classList.contains('vetoed') && /你說這不像 TA/.test(v.textContent) && v.querySelector('[data-a="veto"]').textContent === '復原'); }), '重新整理頁面之後還是「你說這不像 TA」，按鈕變成「復原」');
  if (full) { await fr.evaluate(() => document.querySelector('.lf-ver[data-ver="3"]').scrollIntoView({ block: 'center' })); await shot(p, tag + '-4-vetoed-after-reload'); }
  await fr.click('.lf-ver[data-ver="3"] [data-a="veto"]');
  await fr.waitForFunction(() => { const v = document.querySelector('.lf-ver[data-ver="3"]'); return v && !v.classList.contains('vetoed') && /TA 現在用這一版/.test(v.textContent); }, null, { timeout: 10000 });
  ok((await lifeOf(p, A.id, 'limit=1')).growth.self.find((x) => x.version === 3).vetoed === false, '按「復原」：又變回 TA 現在用的那一版（後端也是）');

  // iii. 經歷
  await tab(fr, 'exp');
  const ex0 = await fr.evaluate(() => ({ n: document.querySelectorAll('.lf-ex').length, count: (document.querySelector('#lf-more .lf-count') || {}).textContent || '', kinds: [...document.querySelectorAll('.lf-kinds [role="radio"]')].map((b) => [b.dataset.k || '', b.getAttribute('aria-checked')]), head: (document.querySelector('.lf-sh-src .lf-src') || {}).textContent || '' }));
  eq([ex0.n, ex0.count], [60, '已顯示 60／' + total + ' 筆'], '經歷先載 60 筆，寫出總共幾筆');
  ok(ex0.kinds[0][0] === '' && ex0.kinds[0][1] === 'true' && ex0.kinds.length >= 8, '種類篩選：「全部」選著，下面每種一個', ex0.kinds);
  ok(ex0.head.trim() === '依資料整理', '經歷整段標「依資料整理」');
  await checkLayout(fr, '經歷');
  await shot(p, tag + '-3-exp');
  await scrollBottom(fr);
  await until(() => fr.evaluate((n) => document.querySelectorAll('.lf-ex').length >= n, total), '捲到底自動載入更早的經歷', 12000);
  await sleep(300);
  const ex1 = await fr.evaluate(() => { const ids = [...document.querySelectorAll('.lf-ex')].map((x) => x.dataset.id); return { n: ids.length, uniq: new Set(ids).size, end: (document.querySelector('#lf-more .lf-end') || {}).textContent || '', months: [...document.querySelectorAll('.lf-mo-h')].map((m) => m.textContent), more: !!document.querySelector('#lf-more [data-a="more"]') }; });
  eq([ex1.n, ex1.uniq, ex1.more], [total, total, false], '捲到底載入更早的：全部 ' + total + ' 筆、沒有重複、沒有「載入更早的」了');
  ok(/^最早的一筆在 /.test(ex1.end) && ex1.months.length >= 2, '最後寫最早的一筆在哪一天；照月份分段', ex1);
  const ai = await fr.evaluate((id) => {
    const row = (fid) => document.querySelector('.lf-ex[data-id="' + fid + '"]');
    const tpl = row('fp_life_t_' + id + '_004'), aiRow = row('fp_life_t_' + id + '_020'), old = row('fp_life_t_' + id + '_000'), rec = row('fp_t_' + id + '_001');
    const s = (r) => r ? ((r.querySelector('.lf-src') || {}).textContent || '').trim() : 'MISSING';
    return { tpl: [s(tpl), !!(tpl && tpl.querySelector('p'))], ai: s(aiRow), old: s(old), rec: s(rec) };
  }, A.id);
  eq(ai, { tpl: ['AI 沒有寫成，只有紀錄', false], ai: 'AI 生成（模擬）', old: 'AI 生成（模擬）', rec: '' }, '每筆經歷：AI 寫的標「AI 生成（模擬）」（改版前的也是）、固定句只留標題日期、紀錄不另外標');
  await shot(p, tag + '-3-exp-all');
  await fr.click('.lf-kinds [data-k="life"]');
  await until(() => fr.evaluate(() => { const r = [...document.querySelectorAll('.lf-ex')]; return r.length > 0 && r.every((x) => x.dataset.kind === 'life') && document.querySelector('.lf-kinds [data-k="life"]').getAttribute('aria-checked') === 'true'; }), '只看生活');
  const lifeN = life0.experiences.counts.life;
  eq(await fr.evaluate(() => document.querySelectorAll('.lf-ex').length), Math.min(60, lifeN), '只看「生活」：' + lifeN + ' 筆全是生活');
  await fr.click('.lf-kinds [data-k=""]');
  await until(() => fr.evaluate(() => document.querySelectorAll('.lf-ex').length === 60 && document.querySelector('.lf-kinds [data-k=""]').getAttribute('aria-checked') === 'true'), '回到全部');
  ok(true, '回到「全部」：重新從最新的 60 筆開始');

  // iv. 興趣與目標
  await tab(fr, 'aims');
  t = await panelText(fr);
  // 封面的六項生命指標與分頁裡的興趣量表共用樣式，只計算目前分頁。
  eq(await fr.evaluate(() => [document.querySelectorAll('#lf-panel .lf-meters li').length, (document.querySelector('.lf-goals [role="progressbar"]') || { getAttribute() { return null; } }).getAttribute('aria-valuenow'), document.querySelectorAll('.lf-art').length]), [5, '3', 2], '興趣五個、目標進度 3／8、作品兩篇');
  ok(t.indexOf('六點的港口還沒醒') >= 0 && t.indexOf('固定句的作品內文') < 0 && t.indexOf('一篇沒寫成的筆記') >= 0, '作品：AI 寫的照登；固定句的只留標題日期');
  src = await cardsSrc(fr);
  eq(src.map((x) => x[1]), ['依資料整理', '依資料整理', 'AI 生成（模擬）'], '興趣、目標＝依資料整理；作品＝AI 生成（模擬）');
  await checkLayout(fr, '興趣與目標');
  await shot(p, tag + '-4-aims');

  // v. 夢境（跟經歷分開）
  await tab(fr, 'exp');
  await scrollBottom(fr);
  await until(() => fr.evaluate((n) => document.querySelectorAll('.lf-ex').length >= n, total), '經歷全部載入（看有沒有混進夢）', 12000);
  t = await panelText(fr);
  ok(['霧裡的船', '燈塔', '固定句的夢'].every((x) => t.indexOf(x) < 0) && !(await fr.$('.lf-dnote')), '夢不混進經歷');
  await tab(fr, 'dreams');
  t = await panelText(fr);
  eq(await fr.evaluate(() => document.querySelector('.lf-dnote p').textContent), '這只是夢，不是真的發生過的事。', '夢的最上面寫「這只是夢，不是真的發生過的事。」');
  eq(await fr.evaluate(() => [...document.querySelectorAll('.lf-dream')].map((d) => ((d.querySelector('.lf-src') || {}).textContent || '').trim())), ['AI 生成（模擬）', 'AI 沒有寫成，只有紀錄', 'AI 生成（模擬）'], '三個夢都標出處');
  ok(t.indexOf('燈塔') >= 0 && t.indexOf('固定句的夢') < 0 && t.indexOf('固定句的畫面') < 0 && t.indexOf('TA 跟你提過這個夢。') >= 0, '固定句的夢不顯示內容；提過的夢寫明');
  await checkLayout(fr, '夢境');
  await shot(p, tag + '-5-dreams');
  {
    const sp = await p.evaluate(() => window.__spy);
    const bad = sp.api.filter((x) => /\/api\/ai\/|\/inner(\?|$)/.test(x));
    ok(!bad.length, '打開生命檔案、看遍五個分頁：沒有叫 /api/ai/*、/inner', bad);
    ok(sp.api.some((x) => x.indexOf('/api/characters/' + A.id + '/life') >= 0), '讀的是只讀的 /life', sp.api.slice(0, 8));
    ok(!sp.model.length, '打開生命檔案、看遍五個分頁：模型一次都沒被呼叫', sp.model);
  }
  if (full) {
    await fr.evaluate(() => document.documentElement.classList.add('wk-night'));
    await tab(fr, 'growth');
    await shot(p, tag + '-night-growth');
    await fr.evaluate(() => document.documentElement.classList.remove('wk-night'));
    await tab(fr, 'dreams');
  }

  // ---- 5. 從沒聊過的角色（換一位角色）----
  await fr.click('#lf-who');
  await fr.waitForSelector('.lf-sheet.on [data-a="pick"][data-id="' + B.id + '"]', { timeout: 10000 });
  await sleep(450);
  await checkLayout(fr, '換一位角色的抽屜');
  if (full) await shot(p, tag + '-6-switch-sheet');
  await fr.click('.lf-sheet.on [data-a="pick"][data-id="' + B.id + '"]');
  await waitLife(fr, '沒聊過的阿澄');
  await sleep(300);
  const empty = (await api(p, '/api/characters/' + B.id + '/life')).body;
  eq([empty.engine.chatted,empty.engine.started,empty.soul.status],[false,false,'off'],'未私聊且自主活動已關閉，沒有產生生活紀錄');
  eq(await fr.evaluate(() => document.querySelector('.lf-cv-s').textContent), 'TA 還沒有生活紀錄。你們還沒在私聊說過話。', '封面分開說明生活紀錄與私聊狀態');
  t = await panelText(fr);
  ok(t.indexOf('你們還沒在私聊說過話') >= 0 && !!(await fr.$('#lf-panel [data-a="chat"]')), '夢（換角色時留在同一頁）：照實說原因，有「去跟 TA 聊天」');
  await tab(fr, 'exp');
  t = await panelText(fr);
  ok(t.indexOf('你們還沒在私聊說過話') >= 0 && t.indexOf('你還沒在私聊跟 TA 說過話') >= 0, '經歷是空的：照實說是因為你們還沒在私聊說過話');
  eq(await fr.evaluate(() => (document.querySelector('#lf-panel [data-a="chat"]') || {}).textContent), '去跟 TA 聊天', '空的經歷有真的動作：「去跟 TA 聊天」');
  await checkLayout(fr, '沒聊過的角色');
  await shot(p, tag + '-7-unchatted-exp');

  if (full) {
    // ---- 7. 請 AI 依背景整理成時間軸 ----
    await p.evaluate(() => {
      const app = YWVecMemApp;
      window.__design = { calls: 0, last: null, text: '童年：在山城長大\n大學：學設計\n現在：畢業後在台中開了一間花店' };
      const get = app.llm.get.bind(app.llm);
      app.llm.get = (o) => { const pv = get(o); return new Proxy(pv, { get(t, k) { const v = t[k]; if (k === 'stream') return (opt, ...rest) => { if (String(opt && opt.system || '').indexOf('照時間先後整理成人生時間軸') >= 0) { window.__design.calls++; window.__design.last = JSON.stringify(opt.messages || '').slice(0, 400); return Promise.resolve(window.__design.text); } return v.apply(t, [opt, ...rest]); }; return typeof v === 'function' ? v.bind(t) : v; } }); };
    });
    await tab(fr, 'story');
    eq(await fr.evaluate(() => (document.querySelector('#lf-panel [data-a="draft"]') || {}).textContent), '請 AI 依背景整理成時間軸', '沒有時間軸、有背景故事：有「請 AI 依背景整理成時間軸」');
    for (const k of ['growth', 'exp', 'aims', 'dreams', 'story']) await tab(fr, k);
    eq(await p.evaluate(() => window.__design.calls), 0, '沒按之前：看遍五個分頁都沒有叫模型整理');
    await shot(p, tag + '-8-timeline-empty');
    await fr.click('#lf-panel [data-a="draft"]');
    await fr.waitForSelector('.lf-draft .lf-tl li', { timeout: 15000 });
    await sleep(300);
    const dr = await fr.evaluate(() => ({ tag: (document.querySelector('.lf-draft .lf-ch .lf-src') || {}).textContent || '', nodes: [...document.querySelectorAll('.lf-draft .lf-tl li .lf-tl-p')].map((x) => x.textContent), save: (document.querySelector('[data-a="draft-save"]') || {}).textContent || '', drop: (document.querySelector('[data-a="draft-drop"]') || {}).textContent || '' }));
    eq([dr.tag.trim(), dr.nodes, dr.save, dr.drop], ['AI 生成', ['童年', '大學', '現在'], '存成我的版本', '不要這份草稿'], '按了才整理：結果標「AI 生成」（草稿還沒存），有「存成我的版本」「不要這份草稿」');
    const d1 = await p.evaluate(() => ({ calls: window.__design.calls, prompt: window.__design.last }));
    ok(d1.calls === 1 && d1.prompt.indexOf('在山城長大') >= 0, '只叫了一次模型，帶的是這位角色的背景故事', d1);
    const notYet = (await api(p, '/api/characters/' + B.id)).body.data;
    ok(!(notYet.timeline && notYet.timeline.length) && notYet.background === B_BG, '還沒按「存成我的版本」：角色資料一個字都沒動');
    await checkLayout(fr, 'AI 生成的草稿');
    await fr.evaluate(() => document.querySelector('.lf-draft').scrollIntoView({ block: 'center' }));
    await shot(p, tag + '-8-timeline-draft');
    // 「存成我的版本」先問一次；「再想想」回到草稿、不存
    await p.evaluate(() => { window.__spy.api = []; });
    await fr.click('[data-a="draft-save"]');
    await fr.waitForSelector('.lf-ask [data-a="draft-yes"]', { timeout: 5000 });
    const ask = await fr.evaluate(() => document.querySelector('.lf-ask').innerText);
    ok(/存成.*人生時間軸？/.test(ask) && ask.indexOf('背景故事一個字都不改') >= 0, '按「存成我的版本」先問一次，說清楚只加時間軸、背景故事不改', ask);
    await checkLayout(fr, '存之前問一次');
    if (full) { await fr.evaluate(() => document.querySelector('.lf-ask').scrollIntoView({ block: 'center' })); await shot(p, tag + '-8-timeline-confirm'); }
    await fr.click('[data-a="draft-no"]');
    await fr.waitForSelector('[data-a="draft-save"]', { timeout: 5000 });
    ok(!(await p.evaluate(() => window.__spy.api.some((x) => /^PUT /.test(x)))) && !((await api(p, '/api/characters/' + B.id)).body.data.timeline || []).length, '按「再想想」：回到草稿，什麼都沒存');
    await fr.click('[data-a="draft-save"]');
    await fr.waitForSelector('.lf-ask [data-a="draft-yes"]', { timeout: 5000 });
    await fr.evaluate(() => { const b = document.querySelector('[data-a="draft-yes"]'); b.click(); b.click(); });   // 連按兩下
    const saved = await until(async () => { const d = (await api(p, '/api/characters/' + B.id)).body.data; return d.timeline && d.timeline.length ? d : null; }, '存成我的版本', 10000);
    eq(saved.timeline, [{ p: '童年', t: '在山城長大' }, { p: '大學', t: '學設計' }, { p: '現在', t: '畢業後在台中開了一間花店' }], '按「存成我的版本」：時間軸存進角色（data.timeline）');
    eq(saved.background, B_BG, '背景故事一個字都沒改（只存 data.timeline）');
    await sleep(500);
    eq(await p.evaluate((id) => window.__spy.api.filter((x) => x === 'PUT /api/characters/' + id).length, B.id), 1, '「確定存」連按兩下也只存一次');
    await until(() => fr.evaluate(() => !document.querySelector('.lf-draft') && document.querySelectorAll('#lf-panel .lf-tl li').length === 3), '存好之後重新讀取');
    eq((await cardsSrc(fr)).find((x) => x[0] === '人生時間軸'), ['人生時間軸', '作者設定'], '存好之後是你的版本（作者設定），不再是草稿');
    eq(await p.evaluate(() => window.__design.calls), 1, '存檔不會再叫模型');
  }

  // 「去跟 TA 聊天」真的打開那位角色的聊天室
  await tab(fr, 'exp');
  await fr.click('#lf-panel [data-a="chat"]');
  const opened = await until(() => { const m = frameOf(p, 'Main.dc.html'); return m && m.evaluate((n) => { const I = WOS.instance(), L = I && I.__live; return !!(I && L && I.state.view === 'chat' && L.charOf[I.state.who] && L.charOf[I.state.who].name === n); }, '沒聊過的阿澄'); }, '打開沒聊過的阿澄的聊天室', 15000);
  ok(!!opened, '按「去跟 TA 聊天」：打開的是這位角色的聊天室');

  if (full) {
    // ---- 8. 其他入口 ----
    const hf = await page(p, 'Library.html');
    await until(() => hf.evaluate(() => window.YWHub && YWHub.S.list.length > 0 && !!YWHub.S.byId), '角色搜尋載入', 30000);
    await until(() => hf.evaluate((id) => !!YWHub.S.byId['me:' + id], A.id), '角色搜尋裡有自己的角色', 15000);
    await hf.evaluate((id) => YWHub.openDetail('me:' + id), A.id);
    await hf.waitForSelector('.hb-page .hb-lifef', { timeout: 10000 });
    await hf.evaluate(() => document.querySelector('.hb-page .hb-lifef').scrollIntoView({ block: 'center' }));
    await shot(p, tag + '-9-hub-entry');
    await hf.click('.hb-page .hb-lifef');
    await waitLife(fr, '林知夏');
    ok(true, '角色搜尋的角色頁按「生命檔案」：打開這位角色的生命檔案');

    await p.evaluate((id) => sessionStorage.setItem('warmth.memory.char', id), A.id);
    const mm = await page(p, 'Memory.html');
    // 記憶館首頁是各展廳的入口（.mm-hall），分頁列（.mm-chip）在展廳裡才有
    await mm.waitForSelector('[data-m="go"][data-v="notes"]', { timeout: 20000 });
    await mm.click('[data-m="go"][data-v="notes"]');
    await mm.waitForSelector('[data-m="life"]', { timeout: 20000 });
    eq(await mm.evaluate(() => document.querySelector('[data-m="life"]').textContent), '看完整成長 ›', '記憶館「TA 眼中的自己」下面有「看完整成長」');
    ok(await mm.evaluate(() => { const s = [...document.querySelectorAll('.mm-paper')].find((x) => /TA 眼中的自己/.test(x.textContent)); return !!s && s.textContent.indexOf('固定句的自我介紹') < 0; }), '記憶館也不把固定句當成 TA 眼中的自己');
    await mm.evaluate(() => document.querySelector('[data-m="life"]').scrollIntoView({ block: 'center' }));
    await shot(p, tag + '-9-memory-entry');
    await mm.click('[data-m="life"]');
    await until(() => fr.evaluate(() => document.getElementById('lf-t-growth').getAttribute('aria-selected') === 'true' && !!document.querySelector('.lf-ver')), '記憶館進來直接開「成長」', 15000);
    ok(true, '按「看完整成長」：打開生命檔案的「成長」');

    // 網址 ?c=（自己開這一頁）
    await reload(fr, B.id);
    await waitLife(fr, '沒聊過的阿澄');
    ok(true, '網址 ?c=角色編號 打開那一位');

    // 情緒引擎關著：照實說，「打開情緒引擎」真的打開（網址 &tab= 直接開「夢境」）
    const emo = await api(p, '/api/characters/' + B.id, { method: 'PUT', body: { data: { emotion: { off: true } } } });
    ok(emo.status === 200, '（準備）把阿澄的情緒引擎關掉', emo.status);
    await fr.evaluate((id) => { history.replaceState(null, '', location.pathname + '?c=' + encodeURIComponent(id) + '&tab=dreams'); setTimeout(() => location.reload(), 30); }, B.id);
    await sleep(900);
    await waitLife(fr, '沒聊過的阿澄');
    const off = await fr.evaluate(() => ({ tab: document.getElementById('lf-t-dreams').getAttribute('aria-selected'), cover: document.querySelector('.lf-cv-s').textContent, panel: document.getElementById('lf-panel').innerText, btn: (document.querySelector('#lf-panel [data-a="emotion-on"]') || {}).textContent || '' }));
    ok(off.tab === 'true' && /情緒引擎關著/.test(off.cover) && /情緒引擎關著/.test(off.panel) && off.btn === '打開情緒引擎', '情緒引擎關著：照實說，有「打開情緒引擎」（網址 &tab=dreams 直接開夢境）', off);
    await fr.click('#lf-panel [data-a="emotion-on"]');
    await until(async () => { const d = (await api(p, '/api/characters/' + B.id)).body.data; return d.emotion && d.emotion.off === false; }, '情緒引擎打開了', 10000);
    await until(() => fr.evaluate(() => !/情緒引擎關著/.test(document.querySelector('.lf-cv-s').textContent)), '封面不再說情緒引擎關著', 10000);
    ok(true, '按「打開情緒引擎」：真的打開了，頁面重新讀過');

    // 上次看的那位已經刪掉了：直接看角色清單上的第一位，不停在「找不到這位角色」
    await fr.evaluate(() => { history.replaceState(null, '', location.pathname); localStorage.setItem('warmth.life.last', 'ch_gone_life_test'); setTimeout(() => location.reload(), 30); });
    await sleep(900);
    const first = (await api(p, '/api/characters?view=schedule')).body.filter((c) => c && c.id && c.kind !== 'npc')[0];
    await waitLife(fr, first.name);
    ok(await fr.evaluate(() => document.body.textContent.indexOf('找不到這位角色') < 0 && localStorage.getItem('warmth.life.last') !== 'ch_gone_life_test'), '上次看的角色已經不在了：改看角色清單上的第一位（' + first.name + '）');
  }

  ok(!errs.length, '沒有頁面錯誤', errs);
  const bad = outside.filter((u) => !PRE_HOSTS.some((h) => u.indexOf('//' + h + '/') >= 0));
  ok(!bad.length, '沒有連到其他外站', bad);
  await ctx.close();
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  await run(390, 844, true);
  await run(820, 1180, false);
} catch (e) {
  fail++; failed.push('執行中斷：' + (e && e.message));
  console.log('  ✗ 執行中斷：' + (e && e.stack || e));
} finally {
  await BR.close(); srv.close();
}
console.log('\n截圖：' + SHOTS);
console.log(`\n${pass} 項通過，${fail} 項失敗`);
if (fail) { console.log('失敗：\n  - ' + failed.join('\n  - ')); process.exit(1); }
