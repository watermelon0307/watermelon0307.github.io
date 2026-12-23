#!/usr/bin/env node
/* 角色設定 · 在真的瀏覽器裡走一遍（Playwright／Chromium）
   用法
     node tools/char-test/settings.e2e.mjs                 全部跑一次（390 寬手機＋1280 寬桌機的版面）
     CHAR_SHOTS=資料夾 node tools/char-test/settings.e2e.mjs   截圖存到指定資料夾（沒給就放系統暫存）
   做的事：自己開一個只送本專案檔案的本機伺服器 → 用示範帳號進 App →
     建立角色 → 從三個入口（建立完成的畫面、聊天室的資料卡、角色搜尋的角色頁）各進一次「角色設定」→
     改名字、人設、背景、說話風格、關係、開場白 → 回聊天傳一句話，確認送給 AI 的人設已經是新的（假的模型，只在測試瀏覽器裡）→ 重新整理後還在 → 還原 → 刪除要先確認。
     另外：匯入角色卡之後能改、沒有留到建立內容的舊角色能讀回欄位、內建角色說明為什麼不能改＋複製成自己的、
     角色年齡限制生效、手機與桌機都不溢出、新加的按鈕都至少 44px 高。
     只跑改人設到聊天引用：REPLY_ONLY=1，加上 CHAR_REPLY=text 可改測文字氣泡，預設測語音逐字稿。
     「自主行為」（2026-12-17）：建角的「TA 自己會做的事」、免打擾預設照後端真的會做的顯示（主動打電話新角色預設關、建角就寫 proactiveCallOff）；關掉的真的寫進角色資料
     （proactiveCallOff／autoOff／quietOff），「誰可以主動找你」看得到同一份；角色設定讀得回來、改得回去；舊角色沒有這些欄位＝全部開著、只改別的不會多寫欄位。
     390×844 與 820×1180 都截圖。只跑這段：AUTO_ONLY=1 node tools/char-test/settings.e2e.mjs
     「多維人格、平常的情緒」（2026-12-17）：拉滑桿時預覽照實寫空閒時比較常做什麼、心情底色；建好之後存成 data.dims／data.emotionBase，
     引擎（char_state）真的從那個底色開始；角色設定讀回數字、數字優先；舊角色從人設文字讀回、照實說還沒接到引擎，只改別的不寫欄位，
     按「照這組數字」或動一格才寫。390×844 與 820×1180 都截圖。只跑這段：C2_ONLY=1 node tools/char-test/settings.e2e.mjs
   需要 Playwright（Chromium）：本機沒有的話 npm i --no-save playwright && npx playwright install chromium。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.CHAR_SHOTS ? resolve(process.env.CHAR_SHOTS) : mkdtempSync(join(tmpdir(), 'char-settings-'));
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
let pass = 0, fail = 0; const failed = [];
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)))); } };
const eq = (a, b, label) => ok(JSON.stringify(a) === JSON.stringify(b), label, a);

/* ---------- 假的 AI 模型：只在這個測試的瀏覽器裡，把送給模型的內容記下來、回一句固定的話（不連外、不用真的金鑰） ---------- */
const MOCK_HOST = 'llm.chartest.invalid';
const LLM = { calls: [] };
async function mockModel(ctx) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await ctx.route('**/' + MOCK_HOST + '/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (/\/models/.test(req.url())) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ object: 'list', data: [{ id: 'char-test', object: 'model' }] }) });
    if (!/\/chat\/completions/.test(req.url())) return route.fulfill({ status: 404, headers: cors, body: '{}' });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
    const msgs = body.messages || [], sys = msgs.filter((m) => m.role === 'system').map((m) => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n');
    const wantsJson = !!body.response_format || /JSON/.test(sys.slice(0, 400));
    LLM.calls.push({ sys, json: wantsJson, stream: !!body.stream });
    const text = wantsJson ? '{}' : '嗯，我在。';
    if (body.stream) {
      const sse = 'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: { content: text }, finish_reason: null }] }) + '\n\n' +
        'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) + '\n\ndata: [DONE]\n\n';
      return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', ...cors }, body: sse });
    }
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', ...cors }, body: JSON.stringify({ id: 'x', object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) });
  });
}
/** 角色聊天用的那一份人設（系統提示）：開頭是「你是「名字」」 */
const chatPrompts = (name) => LLM.calls.filter((c) => !c.json && c.sys.indexOf('「' + name + '」') >= 0 && /人設|個性|你是/.test(c.sys));

/* ---------- 開瀏覽器、進 App ---------- */
let BR, BASE;
async function open(w, h, extra) {
  const ctx = await BR.newContext({ viewport: { width: w, height: h }, locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block' });
  await mockModel(ctx);
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  // 不自動跳出「先建立角色」、不看開場（這裡自己打開角色創建）
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }), ...(extra || {}) };
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  await boot(p);
  return { ctx, p, errs };
}
async function boot(p) {
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 });
  await sleep(1200);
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
async function waitFrame(p, name) { let fr = null; for (let i = 0; i < 100 && !fr; i++) { fr = frameOf(p, name); if (!fr) await sleep(100); } if (!fr) throw new Error('沒有打開 ' + name); return fr; }
const home = async (p) => { await p.evaluate(() => WarmthOS.home && WarmthOS.home()); await sleep(900); };
/** 按返回，直到最上面是某一頁（聲音頁自己有兩層，要按兩次） */
async function backTo(p, pg) {
  for (let i = 0; i < 4; i++) {
    const top = await p.evaluate(() => { const w = document.querySelector('.wos-win.top'); return w ? w.getAttribute('data-page') : ''; });
    if (top === pg) return;
    await p.evaluate(() => WarmthOS.back()); await sleep(1100);
  }
  throw new Error('回不到 ' + pg);
}
let shotN = 0;
const shot = async (p, name) => { shotN++; await sleep(350); await p.screenshot({ path: join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png') }); };
const api = (p, path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, opt || null]);
const chars = async (p) => (await api(p, '/api/characters')).body;
const byName = async (p, n) => (await chars(p)).find((c) => c.name === n) || null;
const text = (fr, sel) => fr.evaluate((s) => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
const toastOf = (fr) => text(fr, '#toast');
const hubReady = (fr) => fr.waitForSelector('.ce-set .ce-head', { timeout: 15000 });
/** 版面：不能左右溢出；看得到的按鈕都至少 44px 高（量的是頁面自己的座標，不受外殼縮放影響） */
const layout = (fr, sel) => fr.evaluate((sel) => {
  const root = document.querySelector('[data-wos-root]') || document.body, rw = root.clientWidth, bad = [], small = [];
  root.querySelectorAll('#main *, #foot *, #bar *, #sheet *').forEach((el) => { if (!el.offsetParent) return; const r = el.getBoundingClientRect(), rr = root.getBoundingClientRect(); const k = rr.width / rw || 1; if ((r.right - rr.left) / k > rw + 1 || (r.left - rr.left) / k < -1) { if (!el.closest('.cr-nav')) bad.push(el.className || el.tagName); } });
  document.querySelectorAll(sel).forEach((el) => { if (!el.offsetParent) return; if (el.offsetHeight < 44 || el.offsetWidth < 44) small.push((el.innerText || el.getAttribute('aria-label') || el.className).slice(0, 12) + ' ' + el.offsetWidth + 'x' + el.offsetHeight); });
  return { over: bad.slice(0, 5), small: small.slice(0, 8), w: rw };
}, sel);
const MINE = '.ce-row[data-act], .cr-btn.ce-b, .ce-pill';

/* ---------- 共用的幾步 ---------- */
async function quickCreate(p, name, intro, opening) {
  const fr = await page(p, 'Create.html');
  if (!(await fr.$('[data-act="quick"]'))) { await fr.evaluate(() => { const C = window.YWCreate; C.S.edit = null; C.S.d = null; C.S.view = 'entry'; C.render(); }); await sleep(200); }
  await fr.click('[data-act="quick"]'); await sleep(300);
  await fr.fill('[data-f="name"]', name); await fr.fill('[data-f="age"]', '24');
  await fr.click('[data-act="next"]'); await sleep(250);
  await fr.fill('[data-f="intro"]', intro);
  await fr.click('[data-act="next"]'); await sleep(250);
  await fr.click('[data-act="next"]'); await sleep(250);
  await fr.fill('[data-f="opening"]', opening);
  await fr.click('[data-act="create"]');
  await fr.waitForSelector('.cr-done', { timeout: 15000 });
  await sleep(600);
  return fr;
}
async function openSection(fr, k) { await fr.click('.ce-row[data-act="csec"][data-v="' + k + '"]'); await fr.waitForSelector('.cr-nav', { timeout: 8000 }); await sleep(250); }
async function saveForm(fr) { await fr.click('#foot [data-act="esave"]'); await fr.waitForSelector('.ce-ok', { timeout: 15000 }); await sleep(300); }
async function chatHeaderName(p) { const mf = frameOf(p, 'Main.dc.html'); return mf ? mf.evaluate(() => { const b = [...document.querySelectorAll('button[aria-label^="查看 "]')].find((x) => x.offsetParent); return b ? b.getAttribute('aria-label') : ''; }) : ''; }

/* ================= 手機 390 寬：整段流程 ================= */
async function phone() {
  console.log('\n手機 390 寬：建立 → 三個入口 → 改 → 聊天生效 → 重新整理 → 還原 → 刪除');
  const { ctx, p, errs } = await open(390, 844);
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'char-test-dummy', model: 'char-test', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);

  // ---- 建立（手動填）----
  let fr = await quickCreate(p, '阿澈', '話不多的咖啡店店員，記得每個常客的口味。', '今天也是老樣子嗎？');
  let me = await byName(p, '阿澈');
  ok(!!me && me.kind === 'custom', '手動填的角色建好了');
  ok(!!(await fr.$('.cr-done [data-act="cset"]')), '入口一：建立完成的畫面有「角色設定」');
  eq((await text(fr, '.cr-done [data-act="cset"]')).trim(), '角色設定', '入口的名字就叫「角色設定」');
  await shot(p, 'done-with-settings');

  // ---- 入口一 → 角色設定 ----
  await fr.click('.cr-done [data-act="cset"]'); await hubReady(fr);
  ok(/阿澈/.test(await text(fr, '.ce-head')) && /你建立的角色/.test(await text(fr, '.ce-head')), '從建立完成進到角色設定，是這位角色');
  eq(await text(fr, '#bar .t b'), '角色設定', '畫面標題是「角色設定」');
  let lay = await layout(fr, MINE);
  eq(lay.over, [], '角色設定：沒有左右溢出'); eq(lay.small, [], '角色設定：每一顆都至少 44px');
  await shot(p, 'settings-hub');
  await fr.evaluate(() => { document.querySelector('#main').scrollTop = 99999; }); await shot(p, 'settings-hub-bottom');
  ok(/只會存在你這台裝置上的這一份/.test(await text(fr, '.ce-lib')), '有說清楚：這裡改的只是這台的這一份，角色庫那一份不會跟著變');
  await fr.evaluate(() => { document.querySelector('#main').scrollTop = 0; });

  // ---- 改名字、人設、開場白（同一份表單）----
  await openSection(fr, 'basic');
  eq(await fr.inputValue('[data-f="name"]'), '阿澈', '表單裡是建立時填的名字');
  eq(await fr.inputValue('[data-f="age"]'), '24', '表單裡是建立時填的年齡');
  if (process.env.EDIT_ONLY) {
    await fr.fill('[data-f="name"]','測試恢復');
    const checks=await fr.evaluate(()=>{
      const key='warmth.char.src', C=YWCreate, E=C.S.edit;
      const old=JSON.parse(localStorage[key]);
      old.other={at:0,wip:{name:'其他草稿'}};
      for(let i=0;i<40;i++)old['test'+i]={at:i+1};
      localStorage[key]=JSON.stringify(old);
      window.dispatchEvent(new Event('pagehide'));
      const rec=JSON.parse(localStorage[key]);
      const set=C.lsSet;
      try {
        C.lsSet=()=>false;
        E.d.name='新的草稿';
        C.EXT.editDirty(true);
        const failed=document.querySelector('[data-saved]').textContent.includes('失敗');
        C.EXT.back.cset();
        return [rec[E.id].wip.name==='測試恢復',rec.other.wip.name==='其他草稿',failed,C.S.edit===E];
      } finally { C.lsSet=set; }
    });
    eq(checks,[true,true,true,true],'隱藏時寫入、保留其他草稿、失敗提示並阻止遺失');
    await fr.evaluate(()=>{document.dispatchEvent(new Event('wos:hidden'));YWCreate.EXT.back.cset();});
    await fr.click('.cr-done [data-act="cset"]'); await hubReady(fr);
    await openSection(fr,'basic');
    eq(await fr.inputValue('[data-f="name"]'),'新的草稿','重試後重新開啟恢復編輯');
    ok(await fr.evaluate(()=>{
      const C=YWCreate,E=C.S.edit;
      E.d=JSON.parse(JSON.stringify(E.base));
      C.EXT.editDirty(false);
      C.EXT.back.cset();
      return !JSON.parse(localStorage['warmth.char.src'])[E.id].wip;
    }),'改回原值後立即返回會清除舊草稿');
    eq(errs,[],'角色編輯無頁面錯誤');
    await ctx.close(); return;
  }
  await fr.fill('[data-f="name"]', '阿澈二號');
  ok(/還沒儲存/.test(await text(fr, '[data-saved]')), '改了之後馬上標出「有還沒儲存的修改」');
  lay = await layout(fr, MINE);
  eq(lay.over, [], '表單：沒有左右溢出'); eq(lay.small, [], '表單：儲存、還原、上下節都至少 44px');
  await shot(p, 'form-basic-dirty');
  await fr.click('.cr-nav [data-v="persona"]'); await sleep(300);
  // 人設簡介在「人格特質」沒有欄位（建立時是快速創建第二步的「角色簡介」）：角色設定裡要改得到
  ok(!!(await fr.$('[data-f="intro"]')), '人設簡介在角色設定裡改得到');
  eq(await fr.inputValue('[data-f="intro"]'), '話不多的咖啡店店員，記得每個常客的口味。', '人設是建立時寫的那一段');
  await fr.fill('[data-f="intro"]', '其實很愛講話的咖啡店店員，只是對不熟的人才安靜。');
  await fr.click('.cr-nav [data-v="life"]'); await sleep(300);
  await fr.fill('[data-f="background"]', '在海邊小鎮長大，十八歲一個人搬來城裡開咖啡店。');
  await fr.click('.cr-nav [data-v="speech"]'); await sleep(300);
  await fr.selectOption('select[data-f="style"]', '毒舌吐槽'); await sleep(200);
  await fr.click('.cr-nav [data-v="rel"]'); await sleep(300);
  await fr.click('[data-act="rel"][data-v="custom"]'); await sleep(250);
  await fr.fill('[data-f="relText"]', '每天早上來買咖啡的老客人');
  await fr.click('.cr-nav [data-v="ooc"]'); await sleep(300);
  await fr.fill('[data-f="opening"]', '欸，你來啦。老位子幫你留著。');
  ok(/已經傳出去/.test(await text(fr, '#main')), '開場白有照實說明：已經傳出去的那一則不會變');
  await shot(p, 'form-opening');
  const before = (await api(p, '/api/characters/' + me.id)).body;
  eq(before.name, '阿澈', '還沒按儲存：角色沒有被偷偷改掉');
  await saveForm(fr);
  ok(/已儲存/.test(await text(fr, '.ce-ok')), '存好之後畫面上寫「已儲存」');
  const after = (await api(p, '/api/characters/' + me.id)).body;
  eq(after.name, '阿澈二號', '名字真的存進去了');
  ok(after.data.persona.indexOf('其實很愛講話') === 0, '人設真的存進去了', after.data.persona);
  eq(after.data.opening, '欸，你來啦。老位子幫你留著。', '開場白真的存進去了');
  ok(/海邊小鎮/.test(after.data.background) && after.data.relation === '每天早上來買咖啡的老客人', '背景、關係真的存進去了', [after.data.background, after.data.relation]);
  eq(after.data.voice, before.data.voice, '沒改的項目（聲音）原封不動');
  eq(after.data.age, before.data.age, '沒改的項目（年齡）原封不動');
  await shot(p, 'saved');

  // ---- 回聊天確認生效；入口二：聊天室 ----
  await fr.click('[data-act="cs-chat"]');
  const mf = await waitFrame(p, 'Main.dc.html'); await sleep(1500);
  let hdr = '';
  for (let i = 0; i < 30; i++) { hdr = await chatHeaderName(p).catch(() => ''); if (/阿澈二號/.test(hdr)) break; await sleep(200); }
  ok(/阿澈二號/.test(hdr), '回到聊天室：標題列已經是新名字', hdr);
  await shot(p, 'chat-new-name');
  // 改了人設 → 回到聊天 → 傳一句話：送給 AI 的人設已經是新的
  LLM.calls.length = 0;
  const useVoice=process.env.CHAR_REPLY!=='text';
  await p.evaluate(voice=>{
    const {alive,chat}=YWVecMemApp.data.tuning;
    alive.quoteChance=alive.quoteBurstChance=1;
    chat.voiceMessageChance=voice?1:0;
  },useVoice);
  await mf.fill('#draft', '今天店裡忙嗎？');
  await mf.press('#draft', 'Enter');
  let cp = [];
  for (let i = 0; i < 60 && !cp.length; i++) { await sleep(250); cp = chatPrompts('阿澈二號'); }
  ok(cp.length > 0, '回到聊天傳一句話：TA 真的去問 AI 了（用新名字）', LLM.calls.map((c) => c.sys.slice(0, 60)));
  const sp = cp.length ? cp[cp.length - 1].sys : '';
  ok(sp.indexOf('其實很愛講話的咖啡店店員，只是對不熟的人才安靜。') >= 0, '送給 AI 的人設是剛改好的新人設', sp.slice(0, 300));
  ok(sp.indexOf('話不多的咖啡店店員') < 0, '送給 AI 的人設裡已經沒有舊人設', sp.slice(0, 300));
  ok(!/「阿澈」/.test(sp), '送給 AI 的名字是新名字，不是舊名字');
  ok(/海邊小鎮長大/.test(sp), '送給 AI 的背景是新改的', sp.slice(0, 200));
  ok(/毒舌吐槽/.test(sp), '送給 AI 的說話風格是新改的', sp.slice(0, 200));
  ok(/每天早上來買咖啡的老客人/.test(sp), '送給 AI 的關係是新改的', sp.slice(0, 200));
  // A voice transcript or text bubble can be followed by an out-of-line
  // quote of the question. Match the message identity instead of searching
  // the tail of the entire document after the last copy of that question.
  const replied = () => mf.evaluate(voice => {
    const { threads, who } = WOS.instance().state;
    const list = threads[who] || [];
    const i = list.findIndex(m => m.from === 'me' && m.text === '今天店裡忙嗎？');
    if (i < 0 || !list[i].sid) return null;
    const msg = list.slice(i+1).find(m => m.from === 'npc' && m.sid && (m.voice?.tx || m.text) === '嗯，我在。');
    if (!msg || !!msg.voice !== voice) return null;
    const bubble = [...document.querySelectorAll(voice ? '.cr-their .xp-voice' : '.cr-their .xp-bub')]
      .find(el => el.dataset.xmid === String(msg.id) && el.getClientRects().length);
    if (!bubble) return null;
    const row = bubble.closest('.cr-row');
    const quote = [...row.querySelectorAll('.xq')].find(q => q.getClientRects().length && q.innerText.includes('今天店裡忙嗎'));
    const shown = voice ? row.querySelector('.xp-vtx') : bubble;
    if (!quote || !shown?.getClientRects().length || !shown.innerText.includes('嗯，我在。')) return null;
    return { question: list[i].sid, reply: msg.sid };
  }, useVoice);
  let pair;
  for (let i = 0; i < 60 && !pair; i++) { pair = await replied(); if (!pair) await sleep(250); }
  ok(!!pair, 'TA 的回覆出現在聊天室（' + (useVoice ? '語音逐字稿' : '文字') + '和原問句引用同時可見）');
  const persisted = pair && await p.evaluate(({ question, reply, actor, kind }) => {
    const row = YWVecMemApp.db.get(
      'SELECT a.sender,a.kind,a.content,q.sender AS asker,q.content AS question FROM messages a JOIN messages q ON q.conversation_id=a.conversation_id WHERE a.id=? AND q.id=? AND a.created_at>=q.created_at',
      reply, question
    );
    return row?.sender===actor && row.kind===kind && row.content==='嗯，我在。' && row.asker==='user' && row.question==='今天店裡忙嗎？';
  }, { ...pair, actor: me.id, kind: useVoice ? 'voice' : 'text' });
  ok(!!persisted, '回覆和原問句的編號、發送者、會話與文字都符合已存訊息');
  await shot(p, 'chat-reply-new-persona');
  if (process.env.REPLY_ONLY) { await ctx.close(); return; }
  await mf.click('button[aria-label^="查看 阿澈二號"]'); await sleep(900);
  const entry = await mf.$('button[aria-label="角色設定"]');
  ok(!!entry, '入口二：聊天室點頭像，資料卡上有「角色設定」');
  const box = entry ? await mf.evaluate((el) => ({ h: el.offsetHeight, w: el.offsetWidth, t: el.querySelector('b').textContent }), entry) : {};
  ok(box.h >= 44 && box.t === '角色設定', '聊天室的入口至少 44px、名字一樣', box);
  ok(await mf.evaluate(() => { const d = document.querySelector('[role="dialog"][aria-label$="的資料卡"]'), r = d.getBoundingClientRect(), root = document.querySelector('[data-wos-root]') || document.body, rr = root.getBoundingClientRect(); return r.bottom <= rr.bottom + 1 && d.scrollWidth <= d.clientWidth + 1; }), '資料卡多一列之後沒有超出畫面');
  await shot(p, 'chat-profile-entry');
  await entry.click(); fr = await waitFrame(p, 'Create.html'); await hubReady(fr); await sleep(600);
  let headTxt = '';
  for (let i = 0; i < 25; i++) { headTxt = await text(fr, '.ce-head').catch(() => ''); if (/阿澈二號/.test(headTxt)) break; await sleep(200); }
  ok(/阿澈二號/.test(headTxt), '從聊天室進到的是同一位的角色設定', headTxt.slice(0, 60));
  await shot(p, 'settings-from-chat');

  // ---- 重新整理後還在；入口三：角色搜尋（取代舊的角色庫）的角色頁 ----
  await boot(p);   // 整個 App 重新載入（資料庫從這台重新讀）
  const re = (await api(p, '/api/characters/' + me.id)).body;
  ok(re.name === '阿澈二號' && re.data.opening === '欸，你來啦。老位子幫你留著。' && re.data.persona.indexOf('其實很愛講話') === 0, '重新整理之後，改的內容都還在');
  let lf = await page(p, 'Library.html');
  await lf.waitForFunction(() => window.YWHub && YWHub.S.st.mine === 'ready', null, { timeout: 15000 });
  const myId = await lf.evaluate(() => (YWHub.S.list.find((c) => c.src === 'mine' && /阿澈二號/.test(c.name)) || {}).id);
  ok(!!myId, '角色搜尋裡有自己的角色，名字是新的');
  await lf.fill('#lbq', '阿澈二號'); await lf.press('#lbq', 'Enter');
  await lf.waitForSelector('#hbmain .hb-card[data-id="' + myId + '"]', { timeout: 10000 });
  ok(await lf.evaluate(() => { const r = document.querySelector('#lbroot'); return r.scrollWidth <= r.clientWidth + 1; }), '角色搜尋的結果沒有左右溢出');
  await shot(p, 'library-my-characters');
  await lf.evaluate((id) => YWHub.openDetail(id), myId);
  await lf.waitForSelector('.hb-page [data-a="cset"]', { timeout: 10000 }); await sleep(700);
  const setBtn = await lf.$('.hb-page [data-a="cset"]');
  ok(!!setBtn && (await lf.evaluate((el) => el.offsetHeight >= 44 && el.textContent === '角色設定', setBtn)), '入口三：角色搜尋的角色頁上有「角色設定」（至少 44px）');
  await shot(p, 'library-card-sheet');
  await lf.click('.hb-page [data-a="cset"]'); fr = await waitFrame(p, 'Create.html'); await hubReady(fr); await sleep(500);
  ok(/阿澈二號/.test(await text(fr, '.ce-head')), '從角色搜尋進到的是同一位的角色設定');
  await openSection(fr, 'persona');
  eq(await fr.inputValue('[data-f="intro"]'), '其實很愛講話的咖啡店店員，只是對不熟的人才安靜。', '重新整理後表單裡是上次存的人設');

  // ---- 還原：還沒儲存的修改 → 還原成上一次儲存的內容 ----
  await fr.fill('[data-f="intro"]', '亂改一通');
  p.once('dialog', (d) => d.accept());   // 還原會先問「放棄目前的修改？」
  await fr.click('#foot [data-act="erevert"]'); await sleep(400);
  eq(await fr.inputValue('[data-f="intro"]'), '其實很愛講話的咖啡店店員，只是對不熟的人才安靜。', '「還原成上一次儲存的內容」把還沒存的修改拿掉');
  ok(/已還原/.test(await toastOf(fr)), '還原之後有說「已還原成上一次儲存的內容」');
  await fr.click('#foot [data-act="erevert"]'); await sleep(300);
  ok(/沒有要還原的/.test(await toastOf(fr)), '沒有東西可以還原時，按了也會說明（不是沒反應）');
  // 改到一半離開，下次接著改
  await fr.fill('[data-f="intro"]', '改到一半');
  await fr.click('#bar [data-act="back"]'); await sleep(400);
  ok(/還沒儲存的修改/.test(await text(fr, '.ce-dirty')), '回到角色設定：提醒有還沒儲存的修改，可以儲存或還原');
  await shot(p, 'hub-unsaved');
  p.once('dialog', (d) => d.accept());   // 還原會先問「放棄目前的修改？」
  await fr.click('.ce-dirty [data-act="erevert"]'); await sleep(400);
  ok(!(await fr.$('.ce-dirty')), '在角色設定也能還原成上一次儲存的內容');
  eq((await api(p, '/api/characters/' + me.id)).body.data.persona.indexOf('其實很愛講話'), 0, '還原只動畫面上還沒存的內容，存好的沒有被改');

  // ---- 還原：回到上一次儲存之前 ----
  ok(!!(await fr.$('[data-act="cs-undo"]')), '存過之後有「回到這次儲存之前的內容」');
  await fr.click('[data-act="cs-undo"]'); await sleep(400);
  await shot(p, 'undo-confirm');
  await fr.click('#sheet [data-act="cs-undo-yes"]'); await fr.waitForSelector('.ce-ok', { timeout: 15000 }); await sleep(300);
  const un = (await api(p, '/api/characters/' + me.id)).body;
  ok(un.name === '阿澈' && un.data.opening === '今天也是老樣子嗎？' && un.data.persona.indexOf('話不多的咖啡店店員') === 0 && !/海邊小鎮/.test(un.data.background || '') && un.data.relation !== '每天早上來買咖啡的老客人', '回到儲存之前：名字、人設、背景、關係、開場白都變回來了', [un.name, un.data.opening, un.data.persona, un.data.background, un.data.relation]);
  await openSection(fr, 'basic');
  eq(await fr.inputValue('[data-f="name"]'), '阿澈', '表單也跟著變回來');
  await fr.click('#bar [data-act="back"]'); await sleep(300);

  // ---- 年齡限制需清楚說明，無效組合不得寫入或破壞原先設定 ----
  await openSection(fr, 'basic'); await fr.fill('[data-f="age"]', '16');
  await fr.click('.cr-nav [data-v="rel"]'); await sleep(300);
  await fr.click('[data-act="rel"][data-v="lover"]'); await sleep(300);
  ok(/必須年滿 18 歲/.test(await text(fr, '[data-relwarn]')), '表單明確警告角色年齡不符');
  await fr.click('#foot [data-act="esave"]'); await sleep(900);
  const g0 = (await api(p, '/api/characters/' + me.id)).body;
  eq([g0.data.age, g0.data.relation, g0.data.growth], [un.data.age, un.data.relation, un.data.growth],
    '年齡不符時擋下儲存，原本的年齡、關係與成長設定全部保留');
  await fr.click('[data-act="rel"][data-v="family"]'); await sleep(300);
  ok(/家人線只能在建立角色的時候選/.test(await toastOf(fr)), '家人線不能事後改（選了就鎖住的規則不變）');
  p.once('dialog', (d) => d.accept());   // 還原會先問「放棄目前的修改？」
  await fr.click('#foot [data-act="erevert"]'); await sleep(300);
  await fr.click('#bar [data-act="back"]'); await sleep(300);

  // ---- 別的設定頁：標出目前的值並連過去 ----
  const ext = await text(fr, '.ce-set');
  ok(/聲音與調聲[\s\S]*現在：/.test(ext) && /記憶[\s\S]*記得 \d+ 件事/.test(ext) && /聊天設定[\s\S]*人設貼合：標準/.test(ext), '聲音、記憶、人設貼合：標出目前的值', ext.slice(0, 80));
  await fr.click('[data-act="cs-voice"]'); const vf = await waitFrame(p, 'Voice.html'); await sleep(1500);
  ok(/阿澈/.test(await vf.evaluate(() => document.body.innerText.slice(0, 400))), '「聲音與調聲」連到這位角色的聲音頁');
  await shot(p, 'link-voice');
  await backTo(p, 'Create');
  fr = frameOf(p, 'Create.html');
  await fr.click('[data-act="cs-chatset"]'); await waitFrame(p, 'Main.dc.html');
  await sleep(1500);
  const mains = p.frames().filter((f) => f.url().indexOf('/os/Main.dc.html') >= 0);
  let sheetTxt = '';
  for (let i = 0; i < 40 && !sheetTxt; i++) {
    for (const f of mains) { const t = await f.evaluate(() => { const q = (r) => { const e = r.querySelector('.xm-sheet.in[aria-label="聊天設定"]'); if (e?.querySelector('[data-xm="save"]')) return e.innerText; for (const x of r.querySelectorAll('*')) if (x.shadowRoot) { const v = q(x.shadowRoot); if (v) return v; } return ''; }; return q(document); }).catch(() => ''); if (t) sheetTxt = t; }
    if (!sheetTxt) await sleep(200);
  }
  ok(/人設貼合/.test(sheetTxt), '「聊天設定」打開聊天室並直接開好聊天設定', sheetTxt.slice(0, 60));
  await shot(p, 'link-chat-settings');
  await home(p);

  // ---- 匯入角色卡 → 之後也能改 ----
  fr = await page(p, 'Create.html');
  await fr.evaluate(() => { const C = window.YWCreate; C.S.edit = null; C.S.d = null; C.S.view = 'entry'; C.render(); }); await sleep(300);
  ok(!!(await fr.$('[data-act="cslist"]')), '創作入口有「我的角色・角色設定」');
  await shot(p, 'create-entry');
  await fr.click('[data-act="import"]'); await sleep(300);
  const card = join(SHOTS, 'card.json');
  writeFileSync(card, JSON.stringify({ spec: 'chara_card_v2', spec_version: '2.0', data: { name: '林晚', description: '在舊書店打工的大學生，喜歡把書頁折角。', personality: '安靜、觀察力強', first_mes: '這本你也在找嗎？', mes_example: '<START>\n你: 今天有新書嗎\n林晚: 有，在最裡面那一櫃。', tags: ['溫柔', 'bookstore'], system_prompt: '林晚講話不超過兩句。' } }));
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), fr.click('[data-act="impfile"]')]);
  await fc.setFiles(card);
  await fr.waitForSelector('[data-act="impgo"]', { timeout: 15000 });
  await fr.click('[data-act="impgo"]'); await fr.waitForSelector('.cr-done', { timeout: 15000 }); await sleep(500);
  const imp = await byName(p, '林晚');
  ok(!!imp, '匯入的角色卡建好了');
  await fr.click('.cr-done [data-act="cset"]'); await hubReady(fr);
  await openSection(fr, 'speech');
  ok((await fr.inputValue('[data-f="examples.0.q"]')) === '今天有新書嗎', '匯入的對話範例在角色設定裡看得到、改得到');
  await fr.fill('[data-f="callUser"]', '同學');
  await saveForm(fr);
  const imp2 = (await api(p, '/api/characters/' + imp.id)).body;
  // 角色卡的 system_prompt 刻意不自動套用（第六十四批：隔離第三方提示指令），匯入預覽會標「未自動套用」
  const impJson = JSON.stringify(imp2.data);
  ok(imp2.data.speech.callUser === '同學' && /今天有新書嗎/.test(impJson), '匯入的角色改了稱呼，原本的對話範例還在', imp2.data.speech);
  ok(!/林晚講話不超過兩句/.test(impJson), '角色卡裡的 system_prompt 沒有被偷偷套用');
  await shot(p, 'imported-saved');

  // ---- 舊角色（這台沒有留建立時的內容）：欄位讀得回來，改一項不會弄丟其他的 ----
  fr = await page(p, 'Create.html');
  await fr.evaluate(() => { const C = window.YWCreate; C.S.edit = null; C.S.view = 'entry'; C.render(); C.start('adv'); }); await sleep(300);
  await fr.fill('[data-f="name"]', '舊角色小禾'); await fr.fill('[data-f="age"]', '27');
  await fr.click('.cr-nav [data-v="persona"]'); await sleep(250);
  await fr.selectOption('[data-f="mbti"]', 'INFJ');
  await fr.click('[data-act="multi"][data-v="溫柔"]'); await fr.click('[data-act="multi"][data-v="理性"]'); await fr.click('[data-act="multi"][data-v="幽默"]'); await fr.click('[data-act="multi"][data-v="認真"]');
  await fr.click('.cr-nav [data-v="speech"]'); await sleep(250);
  await fr.click('[data-act="ladd"][data-f="examples"]'); await sleep(200);
  await fr.fill('[data-f="examples.0.q"]', '你今天好嗎'); await fr.fill('[data-f="examples.0.a"]', '嗯，還行。你呢？');
  await fr.click('[data-act="one"][data-f="tone"][data-v="柔和"]');
  await fr.click('.cr-nav [data-v="world"]'); await sleep(250);
  await fr.fill('[data-f="worldNote"]', '住在海邊的小鎮。\n每週三休息。');
  await fr.click('.cr-nav [data-v="ooc"]'); await sleep(250);
  await fr.click('[data-act="ladd"][data-f="rules"]'); await sleep(200);
  await fr.fill('[data-f="rules.0"]', '不說謊');
  await fr.click('#foot [data-act="create"]'); await fr.waitForSelector('.cr-done', { timeout: 15000 }); await sleep(400);
  const old = await byName(p, '舊角色小禾');
  await fr.evaluate(() => { localStorage.removeItem('warmth.char.src'); });   // 假裝是這個功能之前建的角色：這台沒有留建立時填的內容
  await fr.click('.cr-done [data-act="cset"]'); await hubReady(fr);
  ok(!(await fr.$('.ce-left')) || !/沒辦法拆回/.test(await text(fr, '.ce-set')), '舊角色：建立時的細節能照格式讀回來，不用整段留原文');
  await openSection(fr, 'persona');
  eq(await fr.inputValue('[data-f="mbti"]'), 'INFJ', '舊角色：MBTI 讀回來了');
  eq(await fr.evaluate(() => [...document.querySelectorAll('[data-act="multi"][data-f="tags"][aria-pressed="true"]')].map((b) => b.textContent)), ['溫柔', '理性', '幽默', '認真'], '舊角色：四個性格標籤都讀回來（後端只留三個，從人設那段補回來）');
  await fr.click('.cr-nav [data-v="speech"]'); await sleep(250);
  eq(await fr.inputValue('[data-f="examples.0.a"]'), '嗯，還行。你呢？', '舊角色：對話範例讀回來了');
  await fr.click('.cr-nav [data-v="world"]'); await sleep(250);
  eq(await fr.inputValue('[data-f="worldNote"]'), '住在海邊的小鎮。\n每週三休息。', '舊角色：世界設定（兩行）讀回來了');
  await fr.click('.cr-nav [data-v="basic"]'); await sleep(250);
  await fr.fill('[data-f="occupation"]', '燈塔管理員');
  await saveForm(fr);
  const old2 = (await api(p, '/api/characters/' + old.id)).body;
  ok(old2.data.occupation === '燈塔管理員' && old2.data.systemExtra === old.data.systemExtra && old2.data.persona === old.data.persona && JSON.stringify(old2.data.personality) === JSON.stringify(old.data.personality), '舊角色：只改職業，人設、性格數值、補充設定一個字都沒變', { p: old2.data.persona, x: old2.data.systemExtra === old.data.systemExtra });

  // 補充設定不是這份表單寫的（例如別處匯入的）：原文整段留著，新填的接在後面
  const raw = (await api(p, '/api/characters', { body: { name: '外來的角色', kind: 'custom', data: { persona: '很安靜。', age: '30', relation: '筆友', systemExtra: '【世界觀】雨一直下的城市。\n她只在晚上回信。', speech: { catchphrases: [], emojis: [], length: 'short', callUser: '', notes: '每句話都很短' } } } })).body.character;
  await fr.evaluate((id) => window.YWCharSet.open(id, 'ext'), raw.id); await hubReady(fr);
  ok(/原本有一段補充設定/.test(await text(fr, '.ce-set')), '不是這份表單寫的補充設定：照實說「拆不回欄位，原文都還在」');
  await openSection(fr, 'speech');
  await fr.click('[data-act="one"][data-f="tone"][data-v="冷淡"]'); await sleep(200);
  await saveForm(fr);
  const raw2 = (await api(p, '/api/characters/' + raw.id)).body;
  ok(raw2.data.systemExtra.indexOf('【世界觀】雨一直下的城市。\n她只在晚上回信。') === 0 && /後來修改的設定/.test(raw2.data.systemExtra) && /語氣冷淡/.test(raw2.data.systemExtra), '原文原封不動，新改的語氣接在後面', raw2.data.systemExtra);
  eq(raw2.data.relation, '筆友', '沒動到的關係維持原樣');

  // ---- 內建角色：說明為什麼不能改＋複製成我的角色 ----
  // 新帳號一開始沒有內建角色、沒有聊天室：到角色庫認識一位才有；認識之前可以改開場白和 TA 怎麼叫你
  ok(!(await chars(p)).some((c) => c.kind === 'official'), '新帳號一開始沒有內建角色（要自己認識才有）');
  const met = (await api(p, '/api/officials/official_shenyan/add', { body: { opening: '測試開場白第一行\n第二行', callUser: '小瓜' } })).body;
  const metMsgs = (await api(p, '/api/conversations/' + met.conversationId + '/messages')).body;
  const metTxt = JSON.stringify(metMsgs);
  ok(/測試開場白第一行/.test(metTxt) && /第二行/.test(metTxt), '認識時改的開場白就是 TA 傳來的第一句', metTxt.slice(0, 200));
  eq(met.character.data.speech.callUser, '小瓜', '認識時填的「TA 怎麼叫你」有存進去');
  const off = (await chars(p)).find((c) => c.kind === 'official');
  await fr.evaluate((id) => window.YWCharSet.open(id, 'ext'), off.id); await hubReady(fr);
  // 2026-12-08 起內建角色也可以改：改的是只屬於這位玩家的那一份（劇情角色才鎖住，os/create-edit.js 的 locked）
  ok(!(await fr.$('.ce-why')) && /只屬於你的這一份/.test(await text(fr, '.ce-lib')), '內建角色：寫明改的是只屬於你的這一份，不是「不能改」');
  ok(!!(await fr.$('.ce-row[data-act="csec"]')) && /內建角色・你的這一份/.test(await text(fr, '.ce-head')), '內建角色：人設那幾項點得進去改');
  await shot(p, 'official-editable');
  const offAfter = (await api(p, '/api/characters/' + off.id)).body;
  ok(offAfter.name === off.name && offAfter.data.persona === off.data.persona && JSON.stringify(offAfter.data.speech.catchphrases) === JSON.stringify(off.data.speech.catchphrases), '內建角色：只是打開設定，內容沒有被動到');
  await fr.click('[data-act="cs-copy"]'); await sleep(400);
  ok(/聊天記錄、記憶、好感度不會帶過去/.test(await text(fr, '#sheet')), '複製之前先說清楚：聊天記錄和記憶不會帶過去');
  await shot(p, 'official-copy-confirm');
  await fr.click('#sheet [data-act="cs-copy-yes"]'); await sleep(2500); await hubReady(fr);
  const copy = await byName(p, off.name + '（我的版本）');
  ok(!!copy && copy.kind === 'custom' && copy.data.persona === off.data.persona, '複製成我的角色：多了一位可以改的');
  ok(!!(await fr.$('.ce-row[data-act="csec"]')) && /（我的版本）/.test(await text(fr, '.ce-head')), '複製完直接進到新那一位的角色設定，每一項都能點');
  ok((await byName(p, off.name)).kind === 'official', '原本的內建角色還在、沒有被改');
  await shot(p, 'official-copied');

  // ---- 刪除：要先確認，並且照實說聊天記錄會怎樣 ----
  await fr.evaluate((id) => window.YWCharSet.open(id, 'ext'), me.id); await hubReady(fr);
  const convBefore = (await api(p, '/api/conversations')).body.filter((c) => (c.members || []).includes(me.id)).length;
  await fr.evaluate(() => { document.querySelector('#main').scrollTop = 99999; });
  await fr.click('[data-act="cs-del"]'); await sleep(500);
  const sh = await text(fr, '#sheet');
  ok(/要刪除「阿澈」嗎/.test(sh) && /一對一的聊天記錄/.test(sh) && /群聊[\s\S]*訊息都還在/.test(sh), '刪除先跳確認，寫明聊天記錄會一起刪、群聊的訊息留著');
  ok(!!(await byName(p, '阿澈')), '還沒確認之前，角色還在');
  lay = await layout(fr, '#sheet .cr-btn');
  eq(lay.small, [], '確認視窗的兩顆按鈕至少 44px');
  await shot(p, 'delete-confirm');
  await fr.click('#sheet [data-act="cs-close"]'); await sleep(500);
  ok(!!(await byName(p, '阿澈')), '按「先不要」：角色沒有被刪');
  await fr.click('[data-act="cs-del"]'); await sleep(500);
  await fr.click('#sheet [data-act="cs-del-yes"]'); await sleep(1500);
  ok(!(await byName(p, '阿澈')), '確認之後才真的刪掉');
  ok(/已刪除「阿澈」/.test(await toastOf(fr)), '刪掉之後有說「已刪除」');
  const convAfter = (await api(p, '/api/conversations')).body.filter((c) => (c.members || []).includes(me.id)).length;
  ok(convBefore === 1 && convAfter === 0, '照畫面上寫的：一對一的聊天室跟著刪掉了', [convBefore, convAfter]);
  ok(/我的角色/.test(await text(fr, '#bar .t b')) && !/阿澈/.test(await text(fr, '#main').then((t) => t.replace(/舊角色小禾|外來的角色/g, ''))), '刪完回到「我的角色」，清單裡沒有 TA 了');
  await shot(p, 'after-delete-list');
  await fr.evaluate((id) => window.YWCharSet.open(id, 'ext'), me.id); await sleep(1200);
  ok(/找不到這位角色/.test(await text(fr, '#main')), '已經刪掉的角色再打開：說找不到，不會壞掉');
  await home(p);
  const mf2 = await page(p, 'Main.dc.html');
  ok(!(await mf2.evaluate(() => [...document.querySelectorAll('button[aria-label]')].some((b) => /^阿澈/.test(b.getAttribute('aria-label')) || b.getAttribute('aria-label') === '和 阿澈 聊天'))), '聊天列表裡也沒有 TA 了');
  await shot(p, 'chat-list-after-delete');

  // ---- 多重身分：留在這台的內容用的是會自動分身分的 localStorage 鍵 ----
  const keys = await fr.evaluate(() => Object.keys(localStorage).filter((k) => /char\.(src|rev)/.test(k)));
  ok(keys.every((k) => /^warmth\.char\.(src|rev)$/.test(k)), '這台留的內容存在一般的身分資料鍵（副身分會自動加上自己的前綴）', keys);
  eq(errs, [], '整段流程沒有程式錯誤');
  await ctx.close();
}

/* ================= 桌機 1280 寬：版面 ================= */
async function desktop() {
  console.log('\n桌機 1280 寬：角色設定、表單、聊天室入口、角色庫都不溢出');
  const { ctx, p, errs } = await open(1280, 800);
  let fr = await quickCreate(p, '桌機測試', '桌機上建立的角色。', '嗨。');
  await shot(p, 'desktop-done');
  await fr.click('.cr-done [data-act="cset"]'); await hubReady(fr);
  let lay = await layout(fr, MINE);
  eq(lay.over, [], '桌機・角色設定：沒有左右溢出'); eq(lay.small, [], '桌機・角色設定：每一顆都至少 44px');
  await shot(p, 'desktop-hub');
  await openSection(fr, 'basic'); await fr.fill('[data-f="name"]', '桌機測試改');
  lay = await layout(fr, MINE);
  eq(lay.over, [], '桌機・表單：沒有左右溢出'); eq(lay.small, [], '桌機・表單：每一顆都至少 44px');
  ok(await fr.evaluate(() => { const f = document.querySelector('#foot'), b = [...f.querySelectorAll('.row')].map((r) => [...r.children].map((c) => c.getBoundingClientRect())); return b.every((row) => row.every((r, i) => i === 0 || r.left >= row[i - 1].right - 0.5)); }), '桌機・表單底部的按鈕沒有互相重疊');
  await shot(p, 'desktop-form');
  await saveForm(fr);
  eq((await byName(p, '桌機測試改')) ? 1 : 0, 1, '桌機：改名存得進去');
  await fr.click('[data-act="cs-chat"]'); const mf = await waitFrame(p, 'Main.dc.html'); await sleep(2500);
  await mf.click('button[aria-label^="查看 桌機測試改"]'); await sleep(900);
  ok(await mf.evaluate(() => { const b = document.querySelector('button[aria-label="角色設定"]'), d = b && b.closest('[role="dialog"]'); if (!b || !d) return false; const r = b.getBoundingClientRect(), dr = d.getBoundingClientRect(); return b.offsetHeight >= 44 && r.left >= dr.left && r.right <= dr.right + 0.5; }), '桌機・聊天室資料卡的「角色設定」在卡片裡、至少 44px');
  await shot(p, 'desktop-chat-profile');
  await home(p);
  const lf = await page(p, 'Library.html');
  await lf.waitForFunction(() => window.YWHub && YWHub.S.st.mine === 'ready', null, { timeout: 15000 });
  const dId = await lf.evaluate(() => (YWHub.S.list.find((c) => c.src === 'mine' && /桌機測試改/.test(c.name)) || {}).id);
  await lf.evaluate((id) => YWHub.openDetail(id), dId);
  await lf.waitForSelector('.hb-page [data-a="cset"]', { timeout: 10000 }); await sleep(700);
  await lf.waitForFunction(() => { const r = document.querySelector('#lbroot'); return r.scrollWidth <= r.clientWidth + 1; }, null, { timeout: 8000 }).catch(() => {});   // 等角色頁滑進來（滑的時候整頁會暫時比較寬）
  ok(await lf.evaluate(() => { const r = document.querySelector('#lbroot'), b = document.querySelector('.hb-page [data-a="cset"]'); return r.scrollWidth <= r.clientWidth + 1 && b.offsetHeight >= 44; }), '桌機・角色搜尋的角色頁不溢出，「角色設定」至少 44px');
  await shot(p, 'desktop-library');
  eq(errs, [], '桌機：沒有程式錯誤');
  await ctx.close();
}

/* ================= 自主行為：建角的開關接到真的後端（2026-12-17） ================= */
const swState = (fr) => fr.evaluate(() => Object.fromEntries([...document.querySelectorAll('.cr-sw[data-f]')].map((b) => [b.dataset.f, b.getAttribute('aria-checked') === 'true'])));
/** 自主行為那一節的兩張截圖：「TA 自己會做的事」那張卡、免打擾與「聊天時的樣子」 */
async function autoShots(fr, p, name) {
  await fr.evaluate(() => document.querySelector('.cr-sw[data-f="auto.share"]').scrollIntoView({ block: 'start' })); await sleep(200); await fr.evaluate(() => { const m = document.querySelector('.cr-sw[data-f="auto.share"]'); let el = m.parentElement; while (el && el.scrollHeight <= el.clientHeight + 1) el = el.parentElement; if (el) el.scrollTop -= 70; });
  await shot(p, name + '-auto-own');
  await fr.evaluate(() => document.querySelector('.cr-sw[data-f="dnd"]').scrollIntoView({ block: 'center' }));
  await shot(p, name + '-auto-dnd');
}
async function autonomy(w, h, full) {
  console.log('\n自主行為 ' + w + '×' + h + '：預設照實、關掉的真的存進去、角色設定讀回來');
  const { ctx, p, errs } = await open(w, h, { 'warmth.tutorial': JSON.stringify({ steps: {}, hints: false }) });
  const tag = w + 'x' + h;
  let fr = await page(p, 'Create.html');
  await fr.evaluate(() => { const C = window.YWCreate; C.S.edit = null; C.S.d = null; C.S.view = 'entry'; C.render(); C.start('adv'); }); await sleep(300);
  const nm = '自主' + w;
  await fr.fill('[data-f="name"]', nm); await fr.fill('[data-f="age"]', '26');
  await fr.click('.cr-nav [data-v="auto"]'); await sleep(400);
  for (let i = 0; i < 30; i++) { if (/目前 \d\d:\d\d–/.test(await text(fr, '[data-f="dnd"] small'))) break; await sleep(150); }
  const s0 = await swState(fr);
  eq([s0['auto.share'], s0['auto.music'], s0['auto.moments'], s0['auto.diary'], s0['auto.calls'], s0['auto.world'], s0.dnd, s0['auto.shopping']],
    [true, true, true, true, false, true, true, false], tag + ' 建角：預設就是後端本來會做的，只有主動打電話新角色預設關（聊到購物也預設關）');
  const dndTxt = await text(fr, '[data-f="dnd"] small');
  ok(/跟著你的作息（目前 \d\d:\d\d–(隔天 )?\d\d:\d\d/.test(dndTxt) && !/22:00 到隔天 08:00/.test(dndTxt), tag + ' 免打擾寫的是你現在真的作息時間，不是固定的 22:00–08:00', dndTxt);
  ok(/只寫進 TA 的人設/.test(await text(fr, '[data-f="auto.shopping"]')), tag + ' 「聊到購物與外出」照實說只影響聊天');
  let lay = await layout(fr, '.cr-sw');
  eq(lay.over, [], tag + ' 建角・自主行為：沒有左右溢出'); eq(lay.small, [], tag + ' 建角・自主行為：每個開關至少 44px');
  await shot(p, tag + '-create-auto');
  await autoShots(fr, p, tag + '-create');
  for (const f of ['auto.moments', 'auto.diary', 'dnd']) { await fr.click('.cr-sw[data-f="' + f + '"]'); await sleep(120); }
  await fr.click('#bar [data-act="create"]'); await fr.waitForSelector('.cr-done', { timeout: 15000 }); await sleep(400);
  const me = await byName(p, nm);
  ok(!!me, tag + ' 角色建好了');
  if (!me) { await ctx.close(); return; }
  eq([me.data.proactiveCallOff, me.data.autoOff, me.data.quietOff], [true, { moments: true, diary: true }, true], tag + ' 關掉的寫進角色資料：不打電話、不發朋友圈、不寫日記、睡覺時間也可能找你');
  ok(/自己會做的事：主動分享生活、推薦音樂、參與世界事件；?/.test(me.data.systemExtra || '') && !/22:00 到 08:00/.test(me.data.systemExtra || ''), tag + ' 提示詞那一句跟著開關，沒有固定時段', me.data.systemExtra);
  if (full) {
    // 「誰可以主動找你」看到同一份
    const pf = await page(p, 'Proactive.html');
    await pf.waitForSelector('[data-cid="' + me.id + '"]', { timeout: 15000 }); await sleep(300);
    const r = await pf.evaluate((id) => { const el = document.querySelector('[data-cid="' + id + '"]'); const c = el.querySelector('[data-b="call"]'); return { call: c ? c.checked : null, own: (el.querySelector('.pv-own') || {}).innerText || '' }; }, me.id);
    ok(r.call === false, tag + ' 「誰可以主動找你」：建角時關掉的主動打電話，這裡的「允許來電」也是關的', r);
    ok(/不發朋友圈/.test(r.own) && /不寫日記/.test(r.own) && /睡覺的時間也可能找你/.test(r.own), tag + ' 「誰可以主動找你」：寫出角色設定裡關掉的那幾項', r.own);
    ok(await pf.evaluate((id) => { const b = document.querySelector('[data-cid="' + id + '"] .pv-own-go'); return !!b && b.offsetHeight >= 44; }, me.id), tag + ' 「到角色設定改」至少 44px');
    await pf.evaluate((id) => document.querySelector('[data-cid="' + id + '"]').scrollIntoView({ block: 'center' }), me.id);
    await shot(p, tag + '-proactive-own');
    await pf.click('[data-cid="' + me.id + '"] .pv-own-go');
    fr = await waitFrame(p, 'Create.html'); await hubReady(fr); await sleep(400);
    let head = '';
    for (let i = 0; i < 25; i++) { head = await text(fr, '.ce-head').catch(() => ''); if (head.indexOf(nm) >= 0) break; await sleep(200); }
    ok(head.indexOf(nm) >= 0, tag + ' 「到角色設定改」打開的是這位角色的角色設定', head.slice(0, 40));
  } else {
    await fr.evaluate((id) => window.YWCharSet.open(id, 'ext'), me.id); await hubReady(fr);
  }
  { const sum = await fr.evaluate(() => (document.querySelector('.ce-row[data-act="csec"][data-v="auto"]') || {}).innerText || '');
    ok(/不發布朋友圈、不寫日記、不打電話/.test(sum) && /睡覺時間也可能找你/.test(sum), tag + ' 角色設定總覽寫出關掉的事', sum); }
  await openSection(fr, 'auto'); await sleep(300);
  const s1 = await swState(fr);
  eq([s1['auto.share'], s1['auto.music'], s1['auto.moments'], s1['auto.diary'], s1['auto.calls'], s1['auto.world'], s1.dnd, s1['auto.shopping']],
    [true, true, false, false, false, true, false, false], tag + ' 角色設定讀回來：跟建角時關的一樣');
  lay = await layout(fr, '.cr-sw');
  eq(lay.over, [], tag + ' 角色設定・自主行為：沒有左右溢出'); eq(lay.small, [], tag + ' 角色設定・自主行為：每個開關至少 44px');
  await autoShots(fr, p, tag + '-edit');
  // 改回來＋改別的：打電話、朋友圈、免打擾打開；分享生活、世界事件關掉；聊到購物打開
  for (const f of ['auto.calls', 'auto.moments', 'dnd', 'auto.share', 'auto.world', 'auto.shopping']) { await fr.click('.cr-sw[data-f="' + f + '"]'); await sleep(120); }
  await saveForm(fr);
  const me2 = (await api(p, '/api/characters/' + me.id)).body;
  eq([me2.data.proactiveCallOff, me2.data.autoOff, me2.data.quietOff], [undefined, { share: true, diary: true, world: true }, undefined], tag + ' 角色設定改的真的存進去（打開的欄位拿掉，關掉的寫上）');
  ok(/模擬購物與外出/.test(me2.data.systemExtra || '') && /對方睡覺的時間不主動打擾/.test(me2.data.systemExtra || '') && !/主動分享生活/.test(me2.data.systemExtra || ''), tag + ' 提示詞那一句也跟著改', me2.data.systemExtra);
  await hubReady(fr);   // 存好之後回到角色設定總覽
  await openSection(fr, 'auto'); await sleep(300);
  const s2 = await swState(fr);
  eq([s2['auto.share'], s2['auto.music'], s2['auto.moments'], s2['auto.diary'], s2['auto.calls'], s2['auto.world'], s2.dnd, s2['auto.shopping']],
    [false, true, true, false, true, false, true, true], tag + ' 再打開一次：每個開關都是剛存的樣子');
  await fr.click('#bar [data-act="back"]'); await sleep(300);
  if (full) {
    // 「誰可以主動找你」的允許來電改了，角色設定也跟著
    const put = await api(p, '/api/proactive', { method: 'PUT', body: { chars: [{ id: me.id, callOff: true }] } });
    ok(put.status === 200, tag + ' （準備）在「誰可以主動找你」關掉來電', put.status);
    await fr.evaluate((id) => window.YWCharSet.open(id, 'ext'), me.id); await hubReady(fr);
    await openSection(fr, 'auto'); await sleep(300);
    eq((await swState(fr))['auto.calls'], false, tag + ' 在「誰可以主動找你」關掉來電，角色設定的「主動打電話」也是關的');
    await fr.click('#bar [data-act="back"]'); await sleep(300);
    // 舊角色（沒有這些欄位）：全部開著；只改職業，不會多寫欄位、行為不變
    const legacy = (await api(p, '/api/characters', { body: { name: '舊的自主角色', kind: 'custom', data: { persona: '很安靜。', age: '30', relation: '朋友' } } })).body.character;
    await fr.evaluate((id) => window.YWCharSet.open(id, 'ext'), legacy.id); await hubReady(fr);
    await openSection(fr, 'auto'); await sleep(300);
    const s3 = await swState(fr);
    eq([s3['auto.share'], s3['auto.music'], s3['auto.moments'], s3['auto.diary'], s3['auto.calls'], s3['auto.world'], s3.dnd],
      [true, true, true, true, true, true, true], tag + ' 舊角色沒有這些欄位：角色設定照實顯示全部開著（後端本來就會做）');
    await fr.click('.cr-nav [data-v="basic"]'); await sleep(250);
    await fr.fill('[data-f="occupation"]', '花店老闆');
    await saveForm(fr);
    const lg = (await api(p, '/api/characters/' + legacy.id)).body;
    eq([lg.data.occupation, lg.data.proactiveCallOff, lg.data.autoOff, lg.data.quietOff, lg.data.systemExtra || ''], ['花店老闆', undefined, undefined, undefined, legacy.data.systemExtra || ''], tag + ' 舊角色只改職業：沒有多寫自主行為的欄位，補充設定也沒動');
  }
  eq(errs, [], tag + ' 自主行為：沒有程式錯誤');
  await ctx.close();
}

/* ================= 多維人格、平常的情緒：存成數字、引擎在用（2026-12-17） ================= */
const setRange = (fr, f, v) => fr.evaluate(([f, v]) => { const el = document.querySelector('input[type="range"][data-f="' + f + '"]'); el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); }, [f, v]);
const rangeVals = (fr, pre) => fr.evaluate((pre) => Object.fromEntries([...document.querySelectorAll('input[type="range"][data-f^="' + pre + '."]')].map((el) => [el.dataset.f.slice(pre.length + 1), +el.value])), pre);
/** 引擎真的在用：叫一次 GET /state（第一次會建情緒狀態），再從這台的資料庫讀 char_state */
const engineState = async (p, id) => { await api(p, '/api/characters/' + id + '/state'); return p.evaluate((id) => { const r = window.YWVecMemApp && YWVecMemApp.db.get('SELECT data FROM char_state WHERE character_id = ?', id); return r ? JSON.parse(r.data) : null; }, id); };
const noGender = (t) => !/[他她]/.test(t);
/** 截圖前把預覽那一塊捲到下方按鈕列的上面（整塊看得到） */
const showEng = (fr, sel) => fr.evaluate((sel) => { const el = document.querySelector(sel), sc = document.querySelector('#main'), foot = document.querySelector('#foot'); const r = el.getBoundingClientRect(), k = sc.getBoundingClientRect().height / sc.clientHeight || 1, fb = foot && foot.getBoundingClientRect().height ? foot.getBoundingClientRect().top : innerHeight; sc.scrollTop += (r.bottom - fb) / k + 16; }, sel).then(() => sleep(200));
const OLD_EXTRA = '【角色詳細設定（創建時填寫）】\n多維人格（0–100，越高越偏右）：外向程度 30（內向↔外向）、情感表達 35（含蓄↔直接）、理性程度 65（感性↔理性）、情緒穩定 55（敏感↔平穩）、社交主動 40（被動↔主動）、幽默程度 35（嚴肅↔幽默）、生活秩序 70（隨性↔規律）、好奇程度 80（保守↔好奇）\n說話方式：說話風格：自然日常；訊息形式：自動判斷；emoji：自然；敬語：隨意；動作描寫：少量；文字：日常口語\n世界觀：現代都市\n平常的情緒（0–100）：愉悅 40、平靜 80、好奇 60、疲倦 35、壓力 25、難過 30、生氣 5。情緒會隨生活和聊天慢慢變，但絕不用負面情緒逼對方回覆、花錢或一直在線。';
async function personalityC2(w, h, full) {
  console.log('\n多維人格、平常的情緒 ' + w + '×' + h + '：存成數字、引擎照它走、角色設定讀回來、舊角色不變');
  const { ctx, p, errs } = await open(w, h, { 'warmth.tutorial': JSON.stringify({ steps: {}, hints: false }) });
  const tag = w + 'x' + h;
  let fr = await page(p, 'Create.html');
  await fr.evaluate(() => { const C = window.YWCreate; C.S.edit = null; C.S.d = null; C.S.view = 'entry'; C.render(); C.start('adv'); }); await sleep(300);
  const nm = '人格' + w;
  await fr.fill('[data-f="name"]', nm); await fr.fill('[data-f="age"]', '26');
  await fr.click('.cr-nav [data-v="persona"]'); await sleep(350);
  { const t0 = await text(fr, '[data-dimpv]'); ok(/照這組數字，TA 會/.test(t0) && /空閒時比較常\s*沒有特別偏好/.test(t0) && /心情起伏\s*跟一般差不多/.test(t0), tag + ' 建角・多維人格：預設照實說「沒有特別偏好」「跟一般差不多」', t0); }
  const DM = { ext: 92, emo: 50, rat: 50, stab: 20, soc: 88, hum: 50, ord: 85, cur: 20 };
  for (const k of Object.keys(DM)) await setRange(fr, 'dims.' + k, DM[k]);
  await sleep(150);
  const dpv = await text(fr, '[data-dimpv]');
  ok(/空閒時比較常\s*[^\n]*出門走走/.test(dpv) && /整理家裡/.test(dpv), tag + ' 拉了滑桿，預覽馬上寫出空閒時比較常出門走走、整理家裡', dpv);
  ok(/心情起伏\s*大一點，也平復得比較慢/.test(dpv), tag + ' 情緒穩定低：寫「心情起伏大一點，也平復得比較慢」', dpv);
  await setRange(fr, 'dims.ext', 8); await setRange(fr, 'dims.soc', 10); await sleep(120);
  const dpv2 = await text(fr, '[data-dimpv]');
  ok(/比較少\s*[^\n]*出門走走/.test(dpv2) && !/空閒時比較常[^\n]*出門走走/.test(dpv2), tag + ' 改成內向、被動：出門走走換到「比較少」', dpv2);
  await setRange(fr, 'dims.ext', DM.ext); await setRange(fr, 'dims.soc', DM.soc); await sleep(120);
  ok(noGender(dpv) && !(await fr.$('[data-dimpv] [data-act="dimsreal"]')), tag + ' 新角色：預覽沒有「他／她」，也沒有「照這組數字」（新角色本來就照）', dpv);
  let lay = await layout(fr, '[data-dimpv] button, input[type="range"]');
  eq(lay.over, [], tag + ' 多維人格：沒有左右溢出');
  await showEng(fr, '[data-dimpv]'); await shot(p, tag + '-c2-dims');
  await fr.click('.cr-nav [data-v="emo"]'); await sleep(350);
  ok(/心情\s*跟一般差不多/.test(await text(fr, '[data-emopv]')), tag + ' 建角・平常的情緒：預設七格＝跟一般差不多', await text(fr, '[data-emopv]'));
  const MD = { joy: 20, calm: 35, curious: 30, tired: 70, stress: 60, sad: 80, angry: 30 };
  for (const k of Object.keys(MD)) await setRange(fr, 'mood.' + k, MD[k]);
  await sleep(150);
  const epv = await text(fr, '[data-emopv]');
  ok(/心情\s*明顯比一般低沉/.test(epv) && /精神\s*明顯比一般慵懶|精神\s*比一般慵懶一點/.test(epv), tag + ' 調成低沉：預覽寫「明顯比一般低沉」、精神比較懶', epv);
  ok(/最低就到這裡：TA 平常不會一直停在低落或煩躁/.test(epv) && noGender(epv), tag + ' 拉到底：照實說底色有下限，平常不會一直低落（沒有「他／她」）', epv);
  lay = await layout(fr, '[data-emopv] button, input[type="range"]');
  eq(lay.over, [], tag + ' 平常的情緒：沒有左右溢出');
  await showEng(fr, '[data-emopv]'); await shot(p, tag + '-c2-emo');
  await fr.click('#bar [data-act="create"]'); await fr.waitForSelector('.cr-done', { timeout: 15000 }); await sleep(400);
  const me = await byName(p, nm);
  ok(!!me, tag + ' 角色建好了');
  if (!me) { await ctx.close(); return; }
  eq(me.data.dims, DM, tag + ' 八個人格維度存成數字（data.dims）');
  eq(me.data.emotionBase, MD, tag + ' 平常的情緒七格存成數字（data.emotionBase）');
  ok(/外向程度 92（/.test(me.data.systemExtra || '') && /愉悅 20、/.test(me.data.systemExtra || ''), tag + ' 人設裡那兩行文字照舊也寫了（提示詞看得到）');
  const st = await engineState(p, me.id);
  ok(!!st && Math.abs(st.valence - 0.40) < 1e-9 && st.arousal < 0.3, tag + ' 引擎真的照它：第一次的心情就從低沉的底色開始（愉快度 ' + (st && st.valence) + '，一般是 0.55）', st && [st.valence, st.arousal]);
  // 角色設定讀回來
  await fr.evaluate((id) => window.YWCharSet.open(id, 'ext'), me.id); await hubReady(fr);
  const sum = await fr.evaluate(() => (document.querySelector('.ce-row[data-act="csec"][data-v="emo"]') || {}).innerText || '');
  ok(/心情底色偏低沉/.test(sum), tag + ' 角色設定總覽：寫出心情底色偏低沉', sum);
  await openSection(fr, 'persona');
  eq(await rangeVals(fr, 'dims'), DM, tag + ' 角色設定：八個人格滑桿讀回存的數字');
  ok(!(await fr.$('[data-dimpv] .old')), tag + ' 角色設定：新角色沒有「改版前建的」說明');
  await fr.click('.cr-nav [data-v="emo"]'); await sleep(300);
  eq(await rangeVals(fr, 'mood'), MD, tag + ' 角色設定：七格情緒讀回存的數字');
  if (full) {
    await fr.click('.cr-nav [data-v="persona"]'); await sleep(300);
    await setRange(fr, 'dims.ext', 30); await sleep(150);
    await saveForm(fr);
    const me2 = (await api(p, '/api/characters/' + me.id)).body;
    eq(me2.data.dims, { ...DM, ext: 30 }, tag + ' 角色設定改了外向：數字真的存進去');
    ok(/外向程度 30（/.test(me2.data.systemExtra || '') && JSON.stringify(me2.data.emotionBase) === JSON.stringify(MD), tag + ' 人設那一行跟著改、沒動的情緒不變');
    // 數字優先：別的地方改了數字（例如性格版本），角色設定照數字顯示
    const put = await api(p, '/api/characters/' + me.id, { method: 'PUT', body: { data: { dims: { ...DM, ext: 77 } } } });
    ok(put.status === 200, tag + ' （準備）直接改角色資料的 dims', put.status);
    await fr.evaluate((id) => window.YWCharSet.open(id, 'ext'), me.id); await hubReady(fr);
    await openSection(fr, 'persona');
    eq((await rangeVals(fr, 'dims')).ext, 77, tag + ' 角色資料的數字跟人設文字不一樣時：照數字（引擎在用的那個）');
    await fr.click('#bar [data-act="back"]'); await sleep(300);
    // 亂寫的值：後端整理
    const bad = await api(p, '/api/characters/' + me.id, { method: 'PUT', body: { data: { dims: { ext: 900, cur: 'x', stab: -4, zz: 3 }, emotionBase: 'oops' } } });
    const bd = (await api(p, '/api/characters/' + me.id)).body.data;
    ok(bad.status === 200 && JSON.stringify(bd.dims) === JSON.stringify({ ext: 100, stab: 0 }) && bd.emotionBase === undefined, tag + ' 亂寫的 dims／emotionBase：後端只留認得的、夾回 0–100，讀不懂的拿掉', { dims: bd.dims, eb: bd.emotionBase });
    await api(p, '/api/characters/' + me.id, { method: 'PUT', body: { data: { dims: DM, emotionBase: MD } } });

    // ---- 舊角色：沒有數字，表單照文字讀回來；只改別的不會多寫欄位；按「照這組數字」或動一格才寫 ----
    const legacy = (await api(p, '/api/characters', { body: { name: '舊的人格角色', kind: 'custom', data: { persona: '很安靜。', age: '30', relation: '朋友', systemExtra: OLD_EXTRA } } })).body.character;
    const stOld = await engineState(p, legacy.id);
    ok(!!stOld && stOld.valence === 0.55 && stOld.arousal === 0.3, '舊角色：引擎照舊用一般的底色（0.55／0.3）', stOld && [stOld.valence, stOld.arousal]);
    await fr.evaluate((id) => window.YWCharSet.open(id, 'ext'), legacy.id); await hubReady(fr);
    const sumOld = await fr.evaluate(() => (document.querySelector('.ce-row[data-act="csec"][data-v="emo"]') || {}).innerText || '');
    ok(/心情底色照一般/.test(sumOld), '舊角色：總覽照實寫「心情底色照一般」', sumOld);
    await openSection(fr, 'persona');
    eq(await rangeVals(fr, 'dims'), { ext: 30, emo: 35, rat: 65, stab: 55, soc: 40, hum: 35, ord: 70, cur: 80 }, '舊角色：人格滑桿從人設文字讀回來');
    const oldTxt = await text(fr, '[data-dimpv]');
    ok(/改版前建的：這些數字現在只寫在人設裡/.test(oldTxt) && /套用之後，TA 會/.test(oldTxt) && noGender(oldTxt), '舊角色：照實說這些數字還沒接到引擎', oldTxt);
    lay = await layout(fr, '[data-dimpv] button');
    eq(lay.small, [], '舊角色：「照這組數字」至少 44px'); eq(lay.over, [], '舊角色・多維人格：沒有左右溢出');
    await showEng(fr, '[data-dimpv]'); await shot(p, tag + '-c2-legacy-dims');
    await fr.click('.cr-nav [data-v="emo"]'); await sleep(300);
    eq(await rangeVals(fr, 'mood'), { joy: 40, calm: 80, curious: 60, tired: 35, stress: 25, sad: 30, angry: 5 }, '舊角色：情緒滑桿從人設文字讀回來');
    ok(/改版前建的/.test(await text(fr, '[data-emopv]')), '舊角色・平常的情緒：也照實說還沒接到引擎');
    await showEng(fr, '[data-emopv]'); await shot(p, tag + '-c2-legacy-emo');
    await fr.click('.cr-nav [data-v="basic"]'); await sleep(250);
    await fr.fill('[data-f="occupation"]', '燈塔管理員');
    await saveForm(fr);
    const lg1 = (await api(p, '/api/characters/' + legacy.id)).body;
    eq([lg1.data.occupation, lg1.data.dims, lg1.data.emotionBase, lg1.data.systemExtra], ['燈塔管理員', undefined, undefined, OLD_EXTRA], '舊角色只改職業：沒有多寫 dims／emotionBase，人設文字一個字都沒變');
    const stOld2 = await engineState(p, legacy.id);
    ok(stOld2 && stOld2.valence === 0.55, '舊角色只改職業：引擎的底色還是一般的', stOld2 && stOld2.valence);
    await openSection(fr, 'persona');
    await fr.click('[data-dimpv] [data-act="dimsreal"]'); await sleep(250);
    ok(/照這組數字，TA 會/.test(await text(fr, '[data-dimpv]')) && !(await fr.$('[data-dimpv] .old')), '按「照這組數字」：說明換成「照這組數字，TA 會」');
    ok(/還沒儲存/.test(await text(fr, '[data-saved]')), '按了之後標出有還沒儲存的修改');
    await saveForm(fr);
    const lg2 = (await api(p, '/api/characters/' + legacy.id)).body;
    eq([lg2.data.dims, lg2.data.emotionBase, lg2.data.systemExtra], [{ ext: 30, emo: 35, rat: 65, stab: 55, soc: 40, hum: 35, ord: 70, cur: 80 }, undefined, OLD_EXTRA], '存了之後：人格寫成數字（就是人設裡寫的那組），情緒沒動、人設文字不變');
    await openSection(fr, 'emo');
    await setRange(fr, 'mood.joy', 50); await sleep(150);
    ok(!(await fr.$('[data-emopv] .old')), '動了一格情緒：「改版前建的」說明拿掉了');
    await saveForm(fr);
    const lg3 = (await api(p, '/api/characters/' + legacy.id)).body;
    eq(lg3.data.emotionBase, { joy: 50, calm: 80, curious: 60, tired: 35, stress: 25, sad: 30, angry: 5 }, '動了一格情緒再存：七格都寫成數字（其他六格是人設裡寫的）');
    ok(/愉悅 50、/.test(lg3.data.systemExtra || ''), '人設裡那一行也跟著改成 50', lg3.data.systemExtra);
    // 情緒引擎關著：照實說，連到生命檔案打開
    await api(p, '/api/characters/' + legacy.id, { method: 'PUT', body: { data: { emotion: { off: true, showMood: true } } } });
    await fr.evaluate((id) => window.YWCharSet.open(id, 'ext'), legacy.id); await hubReady(fr);
    await openSection(fr, 'emo');
    const offTxt = await text(fr, '[data-emopv]');
    ok(/情緒引擎現在關著/.test(offTxt) && noGender(offTxt), '情緒引擎關著的角色：照實說心情不會跟著變', offTxt);
    lay = await layout(fr, '[data-emopv] button');
    eq(lay.small, [], '「到生命檔案打開情緒引擎」至少 44px');
    await fr.click('[data-emopv] [data-act="emolife"]');
    const lf = await waitFrame(p, 'LifeFile.html'); await sleep(1500);
    ok(/情緒引擎關著/.test(await lf.evaluate(() => document.body.innerText)), '按了打開的是這位角色的生命檔案，那裡有「打開情緒引擎」');
  }
  eq(errs, [], tag + ' 多維人格、平常的情緒：沒有程式錯誤');
  await ctx.close();
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
// 每一段自己接住錯誤：前面一段中斷，後面的照樣跑（失敗一樣會讓整支是紅的）
async function part(name, run) { try { await run(); } catch (e) { fail++; failed.push(name + '測試中斷：' + (e && e.message)); console.log('  ✗ ' + name + '測試中斷：' + (e && e.stack || e)); } }
const ONLY = process.env.C2_ONLY ? 'c2' : process.env.AUTO_ONLY ? 'auto' : process.env.EDIT_ONLY ? 'edit' : process.env.REPLY_ONLY ? 'reply' : '';
if (!ONLY || ONLY === 'edit' || ONLY === 'reply') { await part('手機：', phone); if (!ONLY) await part('桌機：', desktop); }
if (!ONLY || ONLY === 'auto') { await part('自主行為 390：', () => autonomy(390, 844, true)); await part('自主行為 820：', () => autonomy(820, 1180, false)); }
if (!ONLY || ONLY === 'c2') { await part('人格 390：', () => personalityC2(390, 844, true)); await part('人格 820：', () => personalityC2(820, 1180, false)); }
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
console.log('結果：' + pass + ' 項通過，' + fail + ' 項失敗' + (fail ? '\n沒過的：\n  ' + failed.join('\n  ') : ''));
process.exit(fail ? 1 : 0);
