#!/usr/bin/env node
/* 內建輸入法 · 在真的瀏覽器裡測（Playwright／Chromium）
   用法
     node tools/ime/browser-test.mjs                 全部跑一次
     node tools/ime/browser-test.mjs --only messages,fail   只跑幾組（messages pages langs fail bigram offline speed skins sysapi）
     node tools/ime/browser-test.mjs --shots 資料夾   順便存截圖（390 寬、2 倍）
     node tools/ime/browser-test.mjs --only speed --no-bigram   量速度時不載上下文詞組（比較「加之前／加之後」用）
   做的事：自己開一個只送本專案檔案的本機伺服器 → 用示範帳號進 App → 真的去按鍵盤上的鍵。
   手寫是用 tools/device-test/ime-lib.js 的合成筆跡，一筆一筆用滑鼠畫在手寫板上。
   引擎本身的正確率在 tools/device-test/ime-*.test.js（不用瀏覽器）；這裡只確認「接到四個頁面之後真的能用」。
   需要 Playwright（Chromium）：本機沒有的話 npm i --no-save playwright && npx playwright install chromium。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const T = createRequire(import.meta.url)('../device-test/ime-lib.js');
const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : ''; };
const ONLY = opt('--only') ? opt('--only').split(',') : null;
const SHOTS = opt('--shots') ? resolve(opt('--shots')) : '';
const NO_BIGRAM = argv.includes('--no-bigram');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function loadPlaywright() {
  for (const p of ['playwright', process.env.PLAYWRIGHT_MODULE, '/opt/node-tools/node_modules/playwright/index.mjs']) {
    if (!p) continue;
    try { const m = await import(p.startsWith('/') ? pathToFileURL(p).href : p); return m.chromium || (m.default && m.default.chromium); } catch (e) { /* 試下一個 */ }
  }
  console.error('找不到 Playwright。請先執行：npm i --no-save playwright && npx playwright install chromium');
  process.exit(2);
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.bin': 'application/octet-stream' };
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
let pass = 0, fail = 0; const failed = [], notes = [];
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)))); } };
const eq = (a, b, label) => ok(JSON.stringify(a) === JSON.stringify(b), label, a);
const note = (s) => { notes.push(s); console.log('  · ' + s); };

/* ---------- 開瀏覽器、進 App、進某一頁 ---------- */
let BR, BASE;
async function open(o) {
  o = o || {};
  const ctx = await BR.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, locale: o.locale || 'zh-TW', colorScheme: o.scheme || 'light', serviceWorkers: o.sw ? 'allow' : 'block' });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  // 範本裡還沒填值的 {{…}} 會讓瀏覽器抱怨 SVG 屬性（各頁本來就有，和輸入法無關）、被擋掉的請求也會記一筆：這兩種不算
  p.on('console', (m) => { if (m.type() === 'error' && !/attribute [\w-]+: Expected .*\{\{|Failed to load resource|ERR_INTERNET_DISCONNECTED|ERR_FAILED|blocked by CORS policy/.test(m.text())) errs.push('CONSOLE ' + m.text().slice(0, 240)); });
  const ls = Object.assign({ 'warmth.intro.v3': '1', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', 'warmth.studio.hint.v1': '1', 'warmth.intro.seen': '1', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) }, o.ls || {});
  // 只在這個分頁第一次載入時放進去（重新整理不會把使用者後來改的設定蓋回去）
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  if (o.before) await o.before(ctx, p);
  await boot(p);
  return { ctx, p, errs };
}
async function boot(p) {
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 });
  await sleep(1200);
}
async function page(p, name) {
  await p.evaluate((n) => WarmthOS.nav(n, {}), name);
  let fr = null;
  for (let i = 0; i < 100 && !fr; i++) { fr = p.frames().find((f) => f.url().indexOf(name) >= 0); if (!fr) await sleep(100); }
  if (!fr) throw new Error('找不到頁面 ' + name);
  await fr.waitForFunction(() => window.WarmthIME && window.WarmthIME._comp && window.WarmthIME._comp.state && window.WarmthIME._comp.state.kbc, null, { timeout: 30000 });
  await sleep(700);
  return fr;
}
async function messages(p) {
  const fr = await page(p, 'Messages.dc.html');
  // New profiles have no demo friends. This built-in local conversation
  // is present across locales and can hold the same unsent IME draft.
  await fr.waitForFunction(() => window.WOS?.instance()?.state.data?.convs?.otp);
  await fr.evaluate(() => WOS.instance().open('otp'));
  await sleep(900);
  await fr.evaluate(() => WarmthIME._comp.focusComposer());
  await fr.locator('#kbroot').waitFor({ timeout: 8000 });
  await sleep(400);
  return fr;
}
/* ---------- 鍵盤 ---------- */
const KINDS = ['space', 'del', 'ret', 'globe', 'n123', 'abc', 'sym', 'shift', 'jmode', 'hwundo', 'hwclr', 'kao'];
const keyLoc = (fr, t) => KINDS.indexOf(t) >= 0 ? fr.locator('#kbroot button.k-' + t).first() : fr.locator('#kbroot button.key.k-ch').filter({ has: fr.locator('span.kch', { hasText: new RegExp('^' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') }) }).first();
const tap = (fr, t, o) => keyLoc(fr, t).click(Object.assign({ timeout: 5000 }, o || {}));
async function type(fr, keys, gap) { for (const k of keys) { await tap(fr, k === ' ' ? 'space' : k); await sleep(gap || 25); } }
const bar = (fr) => fr.evaluate(() => {
  const h = document.querySelector('#kbroot .kime'); if (!h) return { none: true, cands: [], menu: [], pre: '', msg: '' };
  const pre = h.querySelector('.kime-pre'), msg = h.querySelector('.kime-msg'), pad = h.querySelector('.kime-pad');
  return { pre: pre ? pre.textContent : '', cands: [...h.querySelectorAll('.kime-bar .kime-c')].map((x) => x.textContent), msg: msg ? msg.textContent : '', btns: [...h.querySelectorAll('.kime-bar button[data-act]')].map((x) => x.textContent), menu: [...h.querySelectorAll('.kime-menu button')].map((x) => x.textContent), pad: !!pad && !pad.hidden, space: (document.querySelector('#kbroot .k-space .kch') || {}).textContent || '' };
});
const draft = (fr) => fr.evaluate(() => WarmthIME._comp.kbGet().t);
const cfg = (fr) => fr.evaluate(() => WarmthIME._comp.state.kbc.ime);
const ready = (fr, id) => fr.waitForFunction((id) => { const st = WarmthIME._comp.__ime; return st && st.ready[id]; }, id, { timeout: 30000 });
const biState = (fr) => fr.evaluate(() => WarmthIME.bigramState());
const wipe = (fr) => fr.evaluate(() => { const c = WarmthIME._comp; WarmthIME.select(c, c.state.kbc.ime.cur); c.kbPut('', 0); });   // 放棄組到一半的字、清空輸入框（不送出，所以也不會被「學習」記下來）
const biOn = (fr) => fr.waitForFunction(() => WarmthIME.bigramState() === 'on', null, { timeout: 30000 });   // 上下文詞組（zh-bi.bin）在背景掛好了
const longGlobe = async (fr) => {
  // Wait for the menu while the pointer is actually down. Under load,
  // an automation-side click delay can finish before a frame runs.
  const mouse = fr.page().mouse;
  await keyLoc(fr,'globe').hover();
  await mouse.down();
  try { await fr.locator('#kbroot .kime-menu button').first().waitFor({ timeout: 5000 }); }
  finally { await mouse.up(); }
};
const menuPick = async (fr, text) => { await fr.locator('#kbroot .kime-menu button', { hasText: text }).first().click(); await sleep(350); };
async function use(fr, id) {   // 測試用：直接把六個輸入法都打開並切到 id
  await fr.evaluate((id) => { const c = WarmthIME._comp, ime = c.state.kbc.ime; c.kbCfg({ ime: Object.assign({}, ime, { on: ['zhuyin', 'pinyin', 'hand', 'ja', 'ko', 'en'], cur: id }) }); WarmthIME.select(c, id); }, id);
  if (id !== 'en') await ready(fr, id);
  await sleep(250);
}
const HW = T.data('hw');
async function write(p, fr, ch, seed, sloppy) {   // 在手寫板上寫一個字
  const i = HW.s.code.indexOf(ch.charCodeAt(0)), st = T.hwWrite(T.hwStrokes(HW, i), seed || 5, !!sloppy);
  const box = await fr.locator('#kbroot .kime-pad').boundingBox();
  const k = Math.min(box.width, box.height) / 240, ox = box.x + (box.width - 220 * k) / 2, oy = box.y + (box.height - 220 * k) / 2;
  for (const s of st) {
    await p.mouse.move(ox + s[0][0] * k, oy + s[0][1] * k); await p.mouse.down();
    for (let j = 1; j < s.length; j++) await p.mouse.move(ox + s[j][0] * k, oy + s[j][1] * k);
    await p.mouse.up();
  }
}
const shot = async (p, name, wait) => { if (!SHOTS) return; await sleep(wait === undefined ? 600 : wait); await p.screenshot({ path: join(SHOTS, name + '.png') }); };   // 等按鍵的泡泡消失再拍（手寫要趁還沒自動送出時拍：wait 給 0）
const ZY = (s) => [...s];

/* ================= 各組測試 ================= */
const SUITES = {};

SUITES.messages = async () => {
  console.log('\n短信：每個輸入法打一小段、地球鍵切換、長按選單');
  const { ctx, p, errs } = await open();
  const fr = await messages(p);
  let b = await bar(fr);
  eq((await cfg(fr)).on, ['zhuyin', 'pinyin', 'hand', 'en'], '繁體中文的預設：注音、拼音、手寫、English');
  await ready(fr, 'zhuyin'); b = await bar(fr);
  eq(b.space, '注音', '空白鍵上顯示目前的輸入法「注音」');
  // 注音
  await type(fr, ZY('ㄨㄛˇㄒㄧㄤˇㄋㄧˇ'));
  b = await bar(fr);
  ok(b.pre.indexOf('ㄨㄛˇ') >= 0 && b.cands[0] === '我想你', '注音：ㄨㄛˇㄒㄧㄤˇㄋㄧˇ → 第一候選「我想你」', b);
  await shot(p, '01-zhuyin-composing');
  await tap(fr, 'space'); await sleep(150);
  eq(await draft(fr), '我想你', '注音：空白鍵送出第一候選');
  await tap(fr, '，'); await sleep(100);
  eq(await draft(fr), '我想你，', '注音：中文逗號');
  // 地球鍵點一下 → 拼音
  await tap(fr, 'globe'); await ready(fr, 'pinyin'); await sleep(250);
  eq((await bar(fr)).space, '拼音', '地球鍵點一下 → 下一個輸入法「拼音」');
  await type(fr, [...'jintiantianqihenhao']);
  b = await bar(fr);
  ok(b.cands[0] === '今天天氣很好', '拼音：jintiantianqihenhao → 第一候選「今天天氣很好」', b);
  await shot(p, '02-pinyin-composing');
  await tap(fr, 'space'); await sleep(150);
  eq(await draft(fr), '我想你，今天天氣很好', '拼音：空白鍵送出整句');
  await type(fr, [...'xian']); b = await bar(fr);
  ok(b.cands.includes('先') && b.cands.includes('西安'), '拼音：xian 的候選同時有「先」和「西安」', b.cands.slice(0, 12));
  await tap(fr, 'del'); await tap(fr, 'del'); await tap(fr, 'del'); await tap(fr, 'del'); await sleep(100);
  eq([(await bar(fr)).pre, await draft(fr)], ['', '我想你，今天天氣很好'], '拼音：倒退鍵只刪還沒送出的拼音，不動已經送出的字');
  await type(fr, [...'nh']); b = await bar(fr);
  ok(b.cands.includes('你好'), '拼音：簡拼 nh → 候選有「你好」', b.cands.slice(0, 8));
  await fr.locator('#kbroot .kime-bar .kime-c', { hasText: /^你好$/ }).first().click(); await sleep(150);
  eq(await draft(fr), '我想你，今天天氣很好你好', '拼音：點候選字送出');
  // → 手寫
  await tap(fr, 'globe'); await ready(fr, 'hand'); await sleep(300);
  b = await bar(fr);
  ok(b.pad && b.space === '手寫', '地球鍵 → 「手寫」，出現手寫板', b);
  await write(p, fr, '嗎', 11); await sleep(200);
  b = await bar(fr);
  ok(b.cands[0] === '嗎', '手寫：寫「嗎」→ 第一候選「嗎」', b.cands.slice(0, 8));
  note('手寫辨識一次（這台機器、沒有降速）：' + (await fr.evaluate(() => Math.round(WarmthIME._comp.__ime.hw.ms * 10) / 10)) + ' ms');
  await shot(p, '03-handwriting-written', 0);
  await sleep(1100);
  eq(await draft(fr), '我想你，今天天氣很好你好嗎', '手寫：停筆一下自動送出第一候選');
  // The preceding assertion exercises the normal auto-commit delay.
  // Give the two distinct undo/clear gestures the longest supported
  // pause so a busy browser cannot auto-commit before the first tap.
  const pause = (await cfg(fr)).pause;
  const setPause = ms => fr.evaluate(value => {
    const c = WarmthIME._comp;
    c.kbCfg({ ime: { ...c.state.kbc.ime, pause: value } });
  }, ms);
  await setPause(2000);
  await write(p, fr, '我', 12); await tap(fr, 'hwundo'); await tap(fr, 'hwclr');
  await setPause(pause); await sleep(150);
  eq([(await bar(fr)).cands.filter((x) => x === '我').length, await draft(fr)], [0, '我想你，今天天氣很好你好嗎'], '手寫：復原一筆、清除 → 板子清空，不送出任何字');
  await tap(fr, '。'); await sleep(100);
  eq((await draft(fr)).slice(-1), '。', '手寫：標點鍵');
  await tap(fr, 'del'); await sleep(100);
  // → English → 回到注音
  await tap(fr, 'globe'); await sleep(350);
  await type(fr, [...'ok']);
  eq((await draft(fr)).slice(-2), 'ok', '地球鍵 → English，照原本的方式打字');
  await tap(fr, 'del'); await tap(fr, 'del');
  await tap(fr, 'globe'); await sleep(350);
  eq((await bar(fr)).space, '注音', '地球鍵再點一下 → 繞回第一個「注音」');
  // 長按：選單
  await longGlobe(fr); b = await bar(fr);
  eq(b.menu, ['✓注音', '拼音', '中文手寫', 'English', '＋ 日本語', '＋ 한국어', '系統輸入法'], '長按地球鍵：已開啟的輸入法＋還沒開的＋系統輸入法');
  await shot(p, '04-language-menu');
  await menuPick(fr, '日本語'); await ready(fr, 'ja'); await sleep(250);
  eq([(await bar(fr)).space, (await cfg(fr)).on], ['日本語', ['zhuyin', 'pinyin', 'hand', 'ja', 'en']], '選單裡點「＋ 日本語」→ 開啟並切過去');
  await type(fr, [...'kyouhaiitenkidesune']);
  b = await bar(fr);
  ok(b.pre === 'きょうはいいてんきですね' && b.cands[0] === '今日はいい天気ですね', '日文：羅馬字邊打邊變假名，第一候選「今日はいい天気ですね」', b);
  await shot(p, '05-japanese-composing');
  await tap(fr, 'space'); await sleep(120); await tap(fr, 'ret'); await sleep(150);
  ok((await draft(fr)).endsWith('今日はいい天気ですね'), '日文：空白變換、Enter 確定', await draft(fr));
  await type(fr, [...'arigatou']); await tap(fr, 'ret'); await sleep(120);
  ok((await draft(fr)).endsWith('ありがとう'), '日文：不變換直接 Enter → 送出假名', await draft(fr));
  await longGlobe(fr); await menuPick(fr, '한국어'); await sleep(300);
  await type(fr, ZY('ㅇㅏㄴㄴㅕㅇㅎㅏㅅㅔㅇㅛ'));
  ok((await draft(fr)).endsWith('안녕하세요'), '韓文：ㅇㅏㄴㄴㅕㅇㅎㅏㅅㅔㅇㅛ → 안녕하세요', await draft(fr));
  await shot(p, '06-korean-composing');
  await tap(fr, 'del'); await sleep(100);
  ok((await draft(fr)).endsWith('안녕하세ㅇ'), '韓文：倒退鍵一次退一個字母', await draft(fr));
  await longGlobe(fr); await menuPick(fr, '系統輸入法'); await sleep(300);
  eq(await fr.evaluate(() => !!WarmthIME._comp.state.kb.native), true, '選單裡點「系統輸入法」→ 改用裝置自己的輸入法（原本的功能還在）');
  eq(errs, [], '過程中沒有程式錯誤');
  await ctx.close();
};

SUITES.pages = async () => {
  console.log('\n其他三頁：鍵盤工作室、朋友圈、手帳');
  const { ctx, p, errs } = await open();
  // 鍵盤工作室
  let fr = await page(p, 'Keyboard.dc.html');
  await fr.locator('#kbroot').waitFor({ timeout: 8000 });
  await use(fr, 'pinyin');
  const before = await draft(fr);
  await type(fr, [...'nihao']); await tap(fr, 'space'); await sleep(150);
  eq((await draft(fr)).slice(before.length), '你好', '鍵盤工作室：拼音 nihao → 你好');
  await use(fr, 'ko'); await type(fr, ZY('ㅎㅏㄴㄱㅡㄹ')); await sleep(100);
  ok((await draft(fr)).endsWith('한글'), '鍵盤工作室：韓文 → 한글', await draft(fr));
  await fr.getByRole('tab', { name: '設定' }).first().click(); await sleep(500);
  const rows = () => fr.evaluate(() => [...document.querySelectorAll('[data-ime-set] .imrow')].map((r) => r.querySelector('span').firstChild.textContent + (r.dataset.on === 'true' ? '' : '（關）')));
  eq(await rows(), ['注音', '拼音', '中文手寫', '日本語', '한국어', 'English'], '設定 →「輸入法」：列出六個輸入法');
  await fr.evaluate(() => { const el = document.querySelector('[data-ime-set]'); if (el) el.scrollIntoView({ block: 'start' }); }); await sleep(300);
  await shot(p, '07-settings-ime-section');
  await fr.getByRole('switch', { name: '啟用日本語' }).click(); await sleep(200);
  await fr.getByRole('button', { name: '把中文手寫往前排' }).click(); await sleep(200);
  eq((await cfg(fr)).on, ['zhuyin', 'hand', 'pinyin', 'ko', 'en'], '關掉日本語、把手寫往前排 → 順序存進設定');
  eq(await fr.getByRole('switch', { name: '啟用English' }).isDisabled(), true, 'English 不能關');
  await fr.getByRole('button', { name: '简体' }).click(); await sleep(200);
  await fr.locator('[data-ime-set] input[type=range]').evaluate((el) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '1200'); el.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(200);
  const saved = await fr.evaluate(() => JSON.parse(localStorage.getItem('warmth.kb')));
  eq([saved.v, saved.ime.script, saved.ime.pause], [1, 'hans', 1200], '繁／簡與手寫停筆時間存進 warmth.kb（版本仍是 1）');
  await use(fr, 'pinyin'); await type(fr, [...'tianqi']);
  eq((await bar(fr)).cands[0], '天气', '輸出改成簡體 → tianqi 出「天气」');
  await tap(fr, 'space'); await sleep(150);
  ok(await fr.evaluate(() => WarmthIME.learnCount()) > 0, '選過候選字 → 學習記錄有東西', await fr.evaluate(() => WarmthIME.learnCount()));
  await fr.evaluate(() => { const el = document.querySelector('[data-ime-set]'); if (el) el.scrollIntoView({ block: 'end' }); }); await sleep(200);
  await fr.getByRole('button', { name: /清除輸入法學到的字詞/ }).click(); await sleep(200);
  eq(await fr.evaluate(() => WarmthIME.learnCount()), 0, '「清除輸入法學到的字詞」→ 清空');
  // 朋友圈
  fr = await page(p, 'Moments.dc.html');
  await fr.getByRole('button', { name: '評論' }).first().evaluate((el) => el.click());   // 動態牆有進場動畫，直接點
  await fr.locator('#kbroot').waitFor({ timeout: 8000 }); await sleep(400);
  await fr.evaluate(() => { const c = WarmthIME._comp; c.kbCfg({ ime: Object.assign({}, c.state.kbc.ime, { script: 'hant' }) }); });   // 剛才在工作室改成簡體了（設定是四頁共用的），改回來
  await use(fr, 'zhuyin'); await type(fr, ZY('ㄏㄠˇㄎㄜˇㄞˋ'));
  let b = await bar(fr);
  ok(b.cands[0] === '好可愛', '朋友圈（回覆）：注音 ㄏㄠˇㄎㄜˇㄞˋ → 好可愛', b);
  await tap(fr, 'space'); await sleep(150);
  eq(await draft(fr), '好可愛', '朋友圈：送進回覆框');
  await use(fr, 'ja'); await type(fr, [...'kawaii']); await tap(fr, 'space'); await tap(fr, 'ret'); await sleep(150);
  ok(/好可愛(可愛い|かわいい|カワイイ)/.test(await draft(fr)), '朋友圈：日文 kawaii → 可愛い', await draft(fr));
  // 手帳
  fr = await page(p, 'Diary.dc.html');
  await fr.getByRole('button', { name: /^打開《/ }).first().click(); await sleep(2200);
  const tid = await fr.evaluate(() => { const c = WarmthIME._comp, pg = c.page && c.page(); const it = pg && pg.items.find((x) => x.k === 'text' && !x.lock); if (it) { c.editText(it.id); return it.id; } return ''; });
  if (!tid) ok(false, '手帳：找不到可以編輯的文字方塊');
  else {
    await fr.locator('#kbroot').waitFor({ timeout: 8000 }); await sleep(400);
    const b0 = await draft(fr);
    await use(fr, 'pinyin');
    await type(fr, [...'wanan']); await tap(fr, 'space'); await sleep(150);
    eq((await draft(fr)).slice(b0.length), '晚安', '手帳（文字方塊）：拼音 wanan → 晚安');
    await use(fr, 'hand'); await write(p, fr, '月', 21); await sleep(1200);
    ok((await draft(fr)).endsWith('月'), '手帳：手寫「月」', await draft(fr));
  }
  // 介面工作室的「鍵盤」分頁（把鍵盤工作室整個嵌在裡面）
  await p.evaluate(() => WarmthOS.nav('Studio.dc.html', {}));
  let sf = null; for (let i = 0; i < 100 && !sf; i++) { sf = p.frames().find((f) => /Studio\.dc\.html/.test(f.url())); if (!sf) await sleep(100); }
  await sleep(2500);
  await sf.locator('button, [role=tab]').filter({ hasText: /^\s*鍵盤\s*$/ }).first().evaluate((el) => el.click());
  let kf = null; for (let i = 0; i < 150 && !kf; i++) { kf = p.frames().find((f) => /Keyboard\.dc\.html\?embed=1/.test(f.url())); if (!kf) await sleep(100); }
  ok(!!kf, '介面工作室 →「鍵盤」分頁：嵌入的鍵盤工作室有載入');
  if (kf) {
    await kf.waitForFunction(() => window.WarmthIME && window.WarmthIME._comp && window.WarmthIME._comp.state && window.WarmthIME._comp.state.kbc, null, { timeout: 30000 });
    await kf.locator('#kbroot').waitFor({ timeout: 8000 }); await sleep(500);
    const d0 = await draft(kf);
    await use(kf, 'pinyin'); await type(kf, [...'nihao']); await tap(kf, 'space'); await sleep(150);
    eq((await draft(kf)).slice(d0.length), '你好', '嵌在介面工作室裡：拼音 nihao → 你好');
  }
  eq(errs, [], '過程中沒有程式錯誤');
  await ctx.close();
};

SUITES.langs = async () => {
  console.log('\nApp 語言的預設、從舊設定搬過來');
  for (const [lang, on, cur, sample] of [['zh-Hans', ['pinyin', 'hand', 'en'], '拼音', ['tianqi', '天气']], ['ja', ['ja', 'en'], '日本語', ['nihongo', '日本語']], ['ko', ['ko', 'en'], '한국어', null], ['en', ['en'], null, null]]) {
    const { ctx, p } = await open({ ls: { 'warmth.lang': lang } });
    const fr = await messages(p);
    eq((await cfg(fr)).on, on, lang + ' 的預設：' + on.join('、'));
    if (cur) { await ready(fr, on[0]); eq((await bar(fr)).space, cur, lang + '：一打開就是「' + cur + '」'); }
    if (sample) { await type(fr, [...sample[0]]); eq((await bar(fr)).cands[0], sample[1], lang + '：' + sample[0] + ' → ' + sample[1]); }
    if (lang === 'en') { await type(fr, [...'hi']); eq(await draft(fr), 'hi', 'en：只有 English，照原本的方式打字'); await longGlobe(fr); ok((await bar(fr)).menu.includes('＋ 注音'), 'en：長按地球鍵仍然可以加入其他輸入法', (await bar(fr)).menu); }
    await ctx.close();
  }
  {
    const { ctx, p } = await open({ locale: 'ja-JP' });
    const fr = await messages(p);
    eq((await cfg(fr)).on, ['ja', 'en'], '沒存過語言、瀏覽器是日文 → 日本語、English');
    await ctx.close();
  }
  {
    const { ctx, p } = await open({ locale: 'en-US' });
    const fr = await messages(p);
    eq((await cfg(fr)).on, ['zhuyin', 'pinyin', 'hand', 'en'], '沒存過語言、瀏覽器是英文 → 當成繁體中文（App 本身是繁體中文）');
    await ctx.close();
  }
  const old = { v: 1, skin: 'strawberry', snd: false, vol: 35, learn: true, hist: ['hello', 'warmth'], clips: ['剪貼簿裡的一句話'], fav: ['(｡•ᴗ•｡)'], hand: 'r', app: { msg: 'pearl' }, mine: [{ id: 'm_1', n: '我的皮膚', base: 'midnight', ov: {} }] };
  const { ctx, p, errs } = await open({ ls: { 'warmth.kb': JSON.stringify(old) } });
  const fr = await messages(p);
  await ready(fr, 'zhuyin');
  await tap(fr, 'globe'); await sleep(400);   // 動一下設定，讓它存檔
  const now = await fr.evaluate(() => JSON.parse(localStorage.getItem('warmth.kb')));
  const kept = Object.keys(old).filter((k) => JSON.stringify(now[k]) === JSON.stringify(old[k]));
  eq(kept, Object.keys(old), '舊的 warmth.kb（v1）：皮膚、音效、剪貼簿、常用字、自訂皮膚…全部原封不動');
  eq([now.v, now.ime.on, now.ime.cur], [1, ['zhuyin', 'pinyin', 'hand', 'en'], 'pinyin'], '補上輸入法設定，並記住剛切到的輸入法');
  eq(await fr.evaluate(() => /pearl|珍珠/i.test(document.getElementById('kbroot').getAttribute('aria-label'))), true, '短信專屬皮膚（白色珍珠）照樣套用');
  eq(errs, [], '過程中沒有程式錯誤');
  await ctx.close();
};

SUITES.fail = async () => {
  console.log('\n資料下載中、下載失敗、重試');
  let mode = 'slow';
  const { ctx, p, errs } = await open({ before: (ctx) => ctx.route('**/ime/data/*.bin*', async (r) => { if (mode === 'fail') return r.abort('failed'); if (mode === 'slow') await sleep(2500); return r.continue(); }) });
  const fr = await messages(p);
  await sleep(500);
  let b = await bar(fr);
  ok(/下載輸入法資料/.test(b.msg), '第一次用：顯示「下載輸入法資料…」', b);
  await shot(p, '08-downloading');
  await ready(fr, 'zhuyin'); await sleep(200);
  await type(fr, ZY('ㄏㄠˇ')); eq((await bar(fr)).cands[0], '好', '下載完就能打');
  await tap(fr, 'space');
  mode = 'fail';
  await tap(fr, 'globe'); await tap(fr, 'globe'); await sleep(900);   // 注音 → 拼音（同一份資料）→ 手寫（另一份，會失敗）
  b = await bar(fr);
  ok(/下載失敗/.test(b.msg) && b.btns.includes('重試') && b.btns.includes('先用 English'), '資料下載失敗：說清楚，給「重試」和「先用 English」', b);
  await shot(p, '09-download-failed');
  await fr.locator('#kbroot .kime-bar button[data-act="useen"]').click(); await sleep(300);
  await type(fr, [...'hi']);
  eq(await draft(fr), '好hi', '失敗時 English 照樣能打');
  await longGlobe(fr); await menuPick(fr, '中文手寫'); await sleep(900);
  ok(/下載失敗/.test((await bar(fr)).msg), '再切回去：還是失敗（不會假裝好了）', await bar(fr));
  mode = 'ok';
  await fr.locator('#kbroot .kime-bar button[data-act="retry"]').click();
  await ready(fr, 'hand'); await sleep(300);
  await write(p, fr, '好', 3); await sleep(200);
  eq((await bar(fr)).cands[0], '好', '網路恢復後按「重試」→ 手寫可以用');
  eq(errs, [], '過程中沒有程式錯誤');
  await ctx.close();
};

SUITES.bigram = async () => {
  console.log('\n上下文詞組（zh-bi.bin）：背景下載、掛上去之後同音字照前後文選；下載不到就照舊');
  // (1) 這個檔下載不到：打字不受影響（只看詞頻的結果）、不顯示錯誤；之後連得上了會自己再試
  {
    let mode = 'fail', hits = 0;
    const { ctx, p, errs } = await open({ before: (ctx) => ctx.route('**/ime/data/zh-bi.bin*', (r) => { hits++; return mode === 'fail' ? r.abort('failed') : r.continue(); }) });
    const fr = await messages(p);
    // Exercise one transient failure, not the separate three-failure
    // circuit breaker. A zero delay used to burn all attempts on the
    // first few keys, before the test actually restored the connection.
    await fr.evaluate(() => { WarmthIME.BI_RETRY_MS = 60000; });
    await use(fr, 'pinyin');
    await fr.waitForFunction(() => WarmthIME.bigramState() !== 'none' && WarmthIME.bigramState() !== 'loading', null, { timeout: 15000 });
    eq(await biState(fr), 'retry', '下載失敗：記下來，之後再試');
    await type(fr, [...'tazaishuijiao']);
    let b = await bar(fr);
    eq(b.cands[0], '他再睡覺', '沒有上下文詞組：拼音照樣能打（只看詞頻的結果）');
    ok(!b.msg, '候選列沒有錯誤訊息（這個檔是加分用的，沒有也不吵使用者）', b.msg);
    await wipe(fr);
    eq(await biState(fr), 'retry', '重試冷卻中：繼續當作沒有');
    eq(hits, 1, '冷卻期間不因按鍵連發請求');
    mode = 'ok';
    const before = hits;
    // Move the test frame's wall clock past the backoff without
    // changing the delay on the request that is about to succeed.
    await fr.evaluate(() => {
      window.beforeBackoff = Date.now;
      Date.now = () => window.beforeBackoff() + WarmthIME.BI_RETRY_MS + 1;
    });
    try { await type(fr, [...'ni']); await tap(fr, 'space'); }
    finally { await fr.evaluate(() => { Date.now = window.beforeBackoff; delete window.beforeBackoff; }); }
    let on = true; try { await biOn(fr); } catch (e) { on = false; }
    ok(on && hits > before, '連得上之後自己重新下載、掛上去（不用使用者按什麼）', await biState(fr));
    await wipe(fr);
    await type(fr, [...'tazaishuijiao']);
    eq((await bar(fr)).cands[0], '他在睡覺', '掛上之後：同一串拼音 → 他在睡覺');
    await wipe(fr);
    eq(errs, [], '過程中沒有程式錯誤');
    await ctx.close();
  }
  // (2) 下載到的不是資料檔（例如被換成一頁 HTML）：不用它、不存它，打字照舊
  {
    const { ctx, p, errs } = await open({ before: (ctx) => ctx.route('**/ime/data/zh-bi.bin*', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html>請先登入 Wi-Fi</html>' })) });
    const fr = await messages(p);
    await use(fr, 'pinyin');
    await fr.waitForFunction(() => WarmthIME.bigramState() !== 'none' && WarmthIME.bigramState() !== 'loading', null, { timeout: 15000 });
    ok(['retry', 'off'].includes(await biState(fr)), '內容不對：不掛', await biState(fr));
    await type(fr, [...'nihao']);
    eq((await bar(fr)).cands[0], '你好', '打字照舊');
    await tap(fr, 'space'); await sleep(400);
    const keys = await fr.evaluate(async () => (await (await caches.open('yw-ime-data')).keys()).map((k) => k.url.replace(/^.*\/os\//, 'os/')).sort());
    eq(keys, ['os/ime/data/zh.bin?v=1'], '壞掉的那份沒有留在快取裡（下次會重新下載）');
    eq(errs, [], '過程中沒有程式錯誤');
    await ctx.close();
  }
  // (3) 正常：掛上之後，注音／拼音、剛送出的詞、輸入框裡游標前的字都算上下文
  {
    const { ctx, p, errs } = await open();
    const fr = await messages(p);
    await use(fr, 'pinyin'); await biOn(fr);
    await type(fr, [...'tashuodetaikuaile']);
    eq((await bar(fr)).cands[0], '他說得太快了', '拼音：tashuodetaikuaile → 他說得太快了');
    await wipe(fr);
    await type(fr, [...'dengyixia']); await tap(fr, 'space');
    await type(fr, [...'zai']);
    eq((await bar(fr)).cands[0], '再', '剛送出「等一下」：接著打 zai → 再');
    await tap(fr, 'space');
    eq(await draft(fr), '等一下再', '輸入框裡是 等一下再');
    await fr.evaluate(() => { const c = WarmthIME._comp; c.kbPut('我今天會晚一點，你等一下', 12); });
    await type(fr, [...'zai']);
    eq((await bar(fr)).cands[0], '再', '輸入框裡本來就有字（游標前是「等一下」）：zai → 再');
    await wipe(fr);
    await fr.evaluate(() => { const c = WarmthIME._comp; c.kbPut('他跑', 2); });
    await type(fr, [...'dekuai']);
    eq((await bar(fr)).cands[0], '得快', '游標前是「跑」：dekuai → 得快');
    await wipe(fr);
    await fr.evaluate(() => { const c = WarmthIME._comp; c.kbPut('run', 3); });
    await type(fr, [...'dekuai']);
    eq((await bar(fr)).cands[0], '的快', '游標前是英文：不猜（跟沒有上下文一樣 → 的快）');
    await wipe(fr);
    await type(fr, [...'jintian']); await tap(fr, 'space');
    const pred = (await bar(fr)).cands;
    ok(pred.includes('晚上') && !pred.includes('安門'), '聯想詞：「今天」後面是 晚上、早上…（不是 安門）', pred);
    await wipe(fr);
    await use(fr, 'zhuyin');
    await type(fr, ZY('ㄊㄚㄗㄞˋㄕㄨㄟˋㄐㄧㄠˋ'));
    eq((await bar(fr)).cands[0], '他在睡覺', '注音：ㄊㄚㄗㄞˋㄕㄨㄟˋㄐㄧㄠˋ → 他在睡覺');
    await wipe(fr);
    await fr.evaluate(() => { const c = WarmthIME._comp; const ime = c.state.kbc.ime; c.kbCfg({ ime: Object.assign({}, ime, { script: 'hans' }) }); });
    await sleep(300);
    await use(fr, 'pinyin');
    await type(fr, [...'tashuodetaikuaile']);
    eq((await bar(fr)).cands[0], '他说得太快了', '簡體：他说得太快了');
    await wipe(fr);
    eq(errs, [], '過程中沒有程式錯誤');
    await ctx.close();
  }
};

SUITES.offline = async () => {
  console.log('\n用過一次之後離線');
  // (1) 資料檔：第二次不再碰網路（把資料檔的網路請求全部擋掉，還是能用）
  {
    let n = 0, block = false;
    const { ctx, p } = await open({ before: (ctx) => ctx.route('**/ime/data/*.bin*', (r) => { n++; return block ? r.abort('internetdisconnected') : r.continue(); }) });
    let fr = await messages(p);
    await use(fr, 'pinyin'); await use(fr, 'ja'); await use(fr, 'hand');
    await biOn(fr);     // 上下文詞組是詞庫好了之後才在背景下載的：等它
    await sleep(800);   // 等資料寫進這台的快取
    const first = n; block = true;
    await boot(p); fr = await messages(p);
    await use(fr, 'pinyin'); await type(fr, [...'nihao']);
    eq((await bar(fr)).cands[0], '你好', '資料檔的網路全擋掉、重開 App：拼音照樣能用（資料來自這台的快取）');
    await tap(fr, 'space');
    await biOn(fr); await type(fr, [...'tazaishuijiao']);
    eq((await bar(fr)).cands[0], '他在睡覺', '同上：上下文詞組也是從快取來的'); await wipe(fr);
    await use(fr, 'ja'); await type(fr, [...'nihongo']); eq((await bar(fr)).cands[0], '日本語', '同上：日文'); await tap(fr, 'ret');
    await use(fr, 'hand'); await write(p, fr, '你', 5); await sleep(200); eq((await bar(fr)).cands[0], '你', '同上：手寫');
    eq([first, n], [4, 4], '四份資料各只下載一次，第二次開沒有再發請求');
    const keys = await fr.evaluate(async () => (await (await caches.open('yw-ime-data')).keys()).map((k) => k.url.replace(/^.*\/os\//, 'os/')).sort());
    eq(keys, ['os/ime/data/hw.bin?v=1', 'os/ime/data/ja.bin?v=1', 'os/ime/data/zh-bi.bin?v=1', 'os/ime/data/zh.bin?v=1'], '快取 yw-ime-data 裡就是這四個檔');
    await ctx.close();
  }
  // (2) 整台斷網（有 service worker）：用過一次的頁面與輸入法都還能開
  {
    const { ctx, p } = await open({ sw: true });
    await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 30000 }).catch(() => {});
    await boot(p);   // 第二次載入才是由 service worker 經手（順便存檔）
    let fr = await messages(p);
    await use(fr, 'pinyin'); await type(fr, [...'nihao']); await tap(fr, 'space'); await use(fr, 'hand'); await biOn(fr); await sleep(1500);
    await ctx.setOffline(true);
    let opened = true;
    try { await boot(p); fr = await messages(p); } catch (e) { opened = false; note('斷網後重開失敗：' + String(e.message).slice(0, 160)); }
    ok(opened, '斷網後重新整理：App 與短信還開得起來（service worker 存的那份）');
    if (opened) {
      await use(fr, 'pinyin'); await type(fr, [...'wanan']);
      eq((await bar(fr)).cands[0], '晚安', '斷網：拼音能用');
      await tap(fr, 'space');
      let on = true; try { await biOn(fr); } catch (e) { on = false; }
      ok(on, '斷網：上下文詞組也在（用過一次就存在這台）', await biState(fr));
      await use(fr, 'hand'); await write(p, fr, '好', 9); await sleep(200);
      eq((await bar(fr)).cands[0], '好', '斷網：手寫能用');
      await fr.evaluate(() => { const c = WarmthIME._comp; WarmthIME.select(c, 'ja'); }); await sleep(1200);
      ok(/下載失敗/.test((await bar(fr)).msg), '斷網：沒用過的日文 → 老實說下載失敗（不會卡住）', await bar(fr));
    }
    await ctx.close();
  }
};

SUITES.speed = async () => {
  console.log('\n速度：把 CPU 降速（模擬手機）之後，按一個鍵到候選字出來要多久');
  const { ctx, p } = await open({ before: (ctx) => (NO_BIGRAM ? ctx.route('**/ime/data/zh-bi.bin*', (r) => r.abort('failed')) : null) });
  const fr = await messages(p);
  const cdp = await ctx.newCDPSession(p);
  await use(fr, 'pinyin');
  if (NO_BIGRAM) note('--no-bigram：這次沒有載上下文詞組（只看詞頻）'); else { await biOn(fr); note('上下文詞組已經掛上（下面拼音、注音的數字是有它的）'); }
  const press = (keys) => fr.evaluate((keys) => {
    const out = [], rootEl = document.getElementById('kbroot');
    for (const t of keys) {
      const el = t === 'SPACE' ? rootEl.querySelector('button.k-space') : [...rootEl.querySelectorAll('button.key.k-ch')].find((b) => { const s = b.querySelector('span.kch'); return s && s.textContent === t; });
      if (!el) { out.push(-1); continue; }
      const r = el.getBoundingClientRect(), o = { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
      const t0 = performance.now();
      el.dispatchEvent(new PointerEvent('pointerdown', o)); el.dispatchEvent(new PointerEvent('pointerup', o));
      void rootEl.offsetHeight; const barEl = rootEl.querySelector('.kime-bar'); if (barEl) void barEl.getBoundingClientRect();   // 連排版一起算
      out.push(performance.now() - t0);
    }
    return out;
  }, keys);
  const stat = (a) => { const s = a.filter((x) => x >= 0).sort((x, y) => x - y); return { n: s.length, avg: s.reduce((x, y) => x + y, 0) / s.length, p95: s[Math.min(s.length - 1, Math.floor(s.length * 0.95))], max: s[s.length - 1] }; };
  const say = (x) => '平均 ' + x.avg.toFixed(1) + ' ms、95% 在 ' + x.p95.toFixed(1) + ' ms 內、最慢 ' + x.max.toFixed(1) + ' ms（' + x.n + ' 鍵）';
  const PY = [...'jintiantianqihenhao', 'SPACE', ...'womenyiqiquchifanba', 'SPACE', ...'nizaijiama', 'SPACE', ...'zhegedianyinghenhaokan', 'SPACE'];
  const PY2 = [...'tashuodetaikuailewotingbudong', 'SPACE', ...'xiacizaiyuebamingtianwoyaojiaban', 'SPACE', ...'nizuodecaihenhaochiwohaixiangzaichiyiwan', 'SPACE'];   // 長句（25–40 個字母）：上下文詞組最花時間的情況
  const ZHU = [...'ㄨㄛˇㄒㄧㄤˇㄋㄧˇ', 'SPACE', ...'ㄐㄧㄣㄊㄧㄢㄏㄠˇㄌㄟˋ', 'SPACE', ...'ㄋㄧˇㄔㄈㄢˋㄌㄜ˙ㄇㄚ˙', 'SPACE'];
  const JA = [...'kyouhaiitenkidesune', 'SPACE', 'SPACE', ...'arigatougozaimasu', 'SPACE', ...'nihongowobenkyoushiteimasu', 'SPACE'];
  const KO = [...'ㅇㅏㄴㄴㅕㅇㅎㅏㅅㅔㅇㅛ', 'SPACE', ...'ㄱㅏㅁㅅㅏㅎㅏㅂㄴㅣㄷㅏ'];
  const EN = [...'hello', 'SPACE', ...'warmth'];
  for (const rate of [1, 4, 6]) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    const row = {};
    await use(fr, 'en'); row.en = stat(await press(EN));
    await use(fr, 'pinyin'); row.pinyin = stat(await press(PY)); row.pinyinLong = stat(await press(PY2));
    await use(fr, 'zhuyin'); row.zhuyin = stat(await press(ZHU));
    await use(fr, 'ja'); row.ja = stat(await press(JA));
    await use(fr, 'ko'); row.ko = stat(await press(KO));
    await use(fr, 'hand');
    const hw = [];
    for (const [i, ch] of [...'你好我愛想謝電話學習龍鬱'].entries()) { await write(p, fr, ch, 30 + i, i % 2 === 1); await sleep(60); hw.push(await fr.evaluate(() => WarmthIME._comp.__ime.hw.ms)); await tap(fr, 'hwclr'); await sleep(40); }
    row.hand = stat(hw);
    console.log('  CPU ×' + rate + (rate === 1 ? '（這台機器原本的速度）' : ''));
    for (const k of ['en', 'pinyin', 'pinyinLong', 'zhuyin', 'ja', 'ko']) note('×' + rate + ' ' + (k === 'pinyinLong' ? 'pinyin（長句）' : k) + '：' + say(row[k]));
    note('×' + rate + ' 手寫辨識一次：' + say(row.hand).replace('鍵', '個字'));
    if (rate === 4) {
      ok(row.pinyin.p95 < 100 && row.pinyinLong.p95 < 100 && row.zhuyin.p95 < 100 && row.ja.p95 < 100 && row.ko.p95 < 100, 'CPU 降到 1/4：按鍵到候選字，95% 在 100 ms 內');
      ok(row.hand.max < 500, 'CPU 降到 1/4：手寫辨識一次不到 0.5 秒', row.hand);
    }
  }
  if (!NO_BIGRAM) {
    /* 上下文詞組讓每一鍵多花多少：同一頁裡「關／開」輪流各量幾輪（這台機器當下忙不忙，兩邊都一樣，差距才看得準）。
       量的時候把「學習」關掉，免得前一輪送出的詞影響後一輪。 */
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await fr.evaluate(() => { const c = WarmthIME._comp; c.kbCfg({ learn: false }); });
    const sw = (on) => fr.evaluate((on) => { const lex = WarmthIME._lex; if (!lex.__bi) lex.__bi = lex.bi; lex.bi = on ? lex.__bi : null; }, on);
    const med = (a) => { const b = a.slice().sort((x, y) => x - y); return b[b.length >> 1]; };
    for (const [id, name, seq] of [['pinyin', '拼音', PY.concat(PY2)], ['zhuyin', '注音', ZHU]]) {
      await use(fr, id);
      const all = { off: [], on: [] }, avgs = { off: [], on: [] };
      for (let r = 0; r < 6; r++) for (const mode of r % 2 ? ['on', 'off'] : ['off', 'on']) {
        await sw(mode === 'on'); await wipe(fr);
        const ms = (await press(seq)).filter((x) => x >= 0);
        all[mode].push(...ms); avgs[mode].push(ms.reduce((x, y) => x + y, 0) / ms.length);
      }
      await sw(true);
      const off = stat(all.off), on = stat(all.on), d = med(avgs.on) - med(avgs.off);
      note('×4 ' + name + '，關掉上下文詞組：' + say(off));
      note('×4 ' + name + '，打開上下文詞組：' + say(on));
      note('×4 ' + name + '：每一鍵平均多 ' + d.toFixed(1) + ' ms（各 6 輪，取每輪平均的中位數相減）；95% 那一鍵 ' + (on.p95 - off.p95 >= 0 ? '多 ' : '少 ') + Math.abs(on.p95 - off.p95).toFixed(1) + ' ms');
      ok(d < 5, 'CPU 降到 1/4：' + name + '加了上下文詞組，每一鍵平均多不到 5 ms', d);
    }
    await fr.evaluate(() => { const c = WarmthIME._comp; c.kbCfg({ learn: true }); });
  }
  // 第一次載入（解壓縮＋建索引）在降速下要多久：不含下載
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await use(fr, 'en');   // 重開之後停在 English：什麼資料都還沒載
  await boot(p); const fr2 = await messages(p);
  for (const id of ['pinyin', 'ja', 'hand']) {
    const ms = await fr2.evaluate(async (id) => { const c = WarmthIME._comp; c.kbCfg({ ime: Object.assign({}, c.state.kbc.ime, { on: ['zhuyin', 'pinyin', 'hand', 'ja', 'ko', 'en'], cur: id }) }); const t0 = performance.now(); WarmthIME.select(c, id); while (!c.__ime.ready[id]) await new Promise((r) => setTimeout(r, 10)); return performance.now() - t0; }, id);
    note('×4 第一次切到 ' + id + '（本機讀檔＋解壓縮＋建索引，不含真的下載）：' + Math.round(ms) + ' ms');
  }
  if (!NO_BIGRAM) {
    // 上下文詞組掛上去要多久（在背景做，不擋打字；這裡另外開一份詞庫量，才量得到每一步）
    await biOn(fr2);
    const bi = await fr2.evaluate(async () => {
      const Z = window.WarmthIMEZh, lex = Z.open(await WarmthIME.fetchData('zh')), d = await WarmthIME.fetchData('zh-bi');
      const t0 = performance.now(); const okay = lex.setBigram(d); const t1 = performance.now(); lex.ctxOf('我'); const t2 = performance.now(); lex.biRep(); const t3 = performance.now();
      return { okay, attach: t1 - t0, text: t2 - t1, rep: t3 - t2 };
    });
    ok(bi.okay, '上下文詞組掛得上');
    note('×4 上下文詞組：掛上去 ' + Math.round(bi.attach) + ' ms（一次做完）；「文字→詞」的索引總共 ' + Math.round(bi.text + bi.rep) + ' ms（實際在背景分成每段約 8 ms 做，這裡是一次做完的時間）');
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await ctx.close();
};

SUITES.skins = async () => {
  console.log('\n換皮膚：候選列、手寫板、選單跟著鍵盤皮膚（淺色、深色、花樣）');
  for (const [skin, name] of [['pearl', '白色珍珠（淺）'], ['midnight', '午夜都市（深）'], ['strawberry', '草莓牛奶'], ['cyber', '賽博訊號']]) {
    const { ctx, p, errs } = await open({ ls: { 'warmth.kb': JSON.stringify({ v: 1, skin }) }, scheme: skin === 'midnight' || skin === 'cyber' ? 'dark' : 'light' });
    const fr = await messages(p);
    await use(fr, 'pinyin'); await type(fr, [...'womenmingtianjian']);
    const css = await fr.evaluate(() => { const h = document.querySelector('#kbroot .kime'), c = h.querySelector('.kime-bar .kime-c'), cs = getComputedStyle(c), ks = getComputedStyle(document.getElementById('kbroot')); return { cand: cs.color, kb: ks.color }; });
    eq(css.cand, css.kb, name + '：候選字的顏色＝鍵盤的字色（' + css.kb + '）');
    await shot(p, '10-skin-' + skin + '-pinyin');
    await fr.locator('#kbroot .kime-bar button[data-act="more"]').click(); await sleep(250);
    ok(await fr.evaluate(() => !document.querySelector('#kbroot .kime-panel').hidden && document.querySelectorAll('#kbroot .kime-panel .kime-c').length > 8), name + '：展開全部候選');
    await shot(p, '11-skin-' + skin + '-expanded');
    await fr.locator('#kbroot .kime-bar button[data-act="more"]').click(); await sleep(150);
    await tap(fr, 'space');
    await use(fr, 'hand'); await write(p, fr, '愛', 8); await sleep(200);
    eq((await bar(fr)).cands[0], '愛', name + '：手寫「愛」');
    await shot(p, '12-skin-' + skin + '-handwriting', 0);
    await tap(fr, 'hwclr'); await longGlobe(fr);
    ok((await bar(fr)).menu.length >= 5, name + '：長按選單');
    await shot(p, '13-skin-' + skin + '-menu');
    eq(errs, [], name + '：沒有程式錯誤');
    await ctx.close();
  }
};

SUITES.sysapi = async () => {
  console.log('\n瀏覽器自己有手寫辨識（Handwriting Recognition API，目前主要是 ChromeOS）時：用假的 API 確認接法');
  for (const kind of ['works', 'rejects']) {
    const { ctx, p, errs } = await open({ before: (ctx) => ctx.addInitScript((kind) => {
      window.__hwCalls = [];
      window.HandwritingStroke = class { constructor() { this.pts = []; } addPoint(pt) { this.pts.push(pt); } getPoints() { return this.pts; } };
      navigator.createHandwritingRecognizer = (c) => { window.__hwCalls.push(JSON.stringify(c)); return kind === 'rejects' ? Promise.reject(new Error('NotSupportedError')) : Promise.resolve({ startDrawing: () => { const st = []; return { addStroke: (x) => st.push(x), getPrediction: () => Promise.resolve([{ text: '龘' }, { text: '兩個字' }, { text: '好' }]) }; }, finish() {} }); };
    }, kind) });
    const fr = await messages(p);
    await use(fr, 'hand'); await write(p, fr, '好', 4); await sleep(300);
    const b = await bar(fr), calls = await fr.evaluate(() => window.__hwCalls);
    eq(calls.slice(0, 1), ['{"languages":["zh-Hant"]}'], (kind === 'works' ? '有 API' : 'API 說不支援') + '：有去問（語言 zh-Hant）');
    if (kind === 'works') ok(b.cands[0] === '龘' && b.cands[1] === '好' && !b.cands.includes('兩個字') && b.cands.filter((x) => x === '好').length === 1, '有 API：它的單字結果排前面，離線比對的接在後面，不重複', b.cands);
    else eq(b.cands[0], '好', 'API 說不支援：安靜地只用離線比對');
    eq(errs, [], '沒有程式錯誤');
    await ctx.close();
  }
};

/* ================= 跑 ================= */
const chromium = await loadPlaywright();
const srv = await serve();
BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch();
const t0 = Date.now();
try {
  for (const name of Object.keys(SUITES)) {
    if (ONLY && !ONLY.includes(name)) continue;
    try { await SUITES[name](); } catch (e) { fail++; failed.push(name + '（中斷）'); console.log('  ✗ ' + name + ' 中斷：' + String((e && e.stack) || e).slice(0, 900)); }
  }
} finally { await BR.close(); srv.close(); }
console.log('\n共 ' + pass + ' 過、' + fail + ' 失敗，用時 ' + Math.round((Date.now() - t0) / 1000) + ' 秒' + (SHOTS ? '；截圖在 ' + SHOTS : ''));
if (fail) { console.log('失敗的：\n  ' + failed.join('\n  ')); process.exit(1); }
