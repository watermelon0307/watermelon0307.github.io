#!/usr/bin/env node
/* 工作區與文件 · 在真的瀏覽器裡走一遍：node tools/work-test/work.e2e.mjs（WORK_SHOTS=資料夾 存截圖；WORK_ONLY=files|agent|handoff|lab 只跑一段；WORK_DARK=1 用夜間，WORK_OS=light 讓裝置和 App 的深淺不一樣）
   假模型在測試瀏覽器裡攔下來回答，不連外。
   files：匯入 html／csv／xlsx／圖片、讀不進來的照實說、分享給一位角色、唯讀與可改、匯出 Word／Excel／PDF 並讀回來、版本差異
   agent：TA 讀檔（內容有邊界、標明是資料）→ 修改（差異卡、按了才寫）→ 不要 → 做 Excel → 檔案卡打開、下載 → 收回分享後讀不到 → 重新整理不重做
   lab：打開 .html、記錄 console 與錯誤、截圖與退路、選角色送出 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const pw = await import(process.env.PLAYWRIGHT_MODULE || 'playwright'), chromium = pw.chromium || pw.default.chromium;
const SHOTS = process.env.WORK_SHOTS, ONLY = process.env.WORK_ONLY || '', DARK = process.env.WORK_DARK === '1';
const [VW, VH] = (process.env.WORK_VIEW || '390x844').split('x').map(Number), TAG = process.env.WORK_TAG || 'm';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const fflate = createRequire(import.meta.url)(join(ROOT, 'vendor/fflate/fflate.umd.js'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.wasm': 'application/wasm', '.woff2': 'font/woff2' };
const srv = createServer((req, res) => {
  // Playwright's serviceWorkers: 'block' reads navigator.serviceWorker in
  // every frame. The opaque preview must throw on that read, so its real
  // error counter saw an extra failure. Reject worker installs at the
  // test origin instead. Keep the sandbox, probe and CSP unchanged.
  if (req.headers['service-worker'] === 'script') { res.writeHead(403).end(); return; }
  let f; try { f = resolve(ROOT, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (statSync(f).isDirectory()) f = join(f, 'index.html'); } catch { res.writeHead(404).end(); return; }
  if (!f.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
  const type = MIME[extname(f)] || 'application/octet-stream';
  try { res.writeHead(200, { 'Content-Type': type + (/text|json|svg/.test(type) ? '; charset=utf-8' : ''), 'Content-Length': statSync(f).size }); createReadStream(f).pipe(res); } catch { res.writeHead(404).end(); }
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const BASE = 'http://127.0.0.1:' + srv.address().port, HOST = 'llm.work.invalid';

// ---------- 假模型：聊天照 script 排好的回，寫文件（system 有「文件編寫助手」）照 docs 排好的回 ----------
const script = [], docs = [], calls = []; let down = false, waiting, gateFiles;
function hold(files=false) {
  gateFiles=files;
  let resume;
  waiting=new Promise(resolve=>{resume=resolve;});
  return ()=>{waiting=null;resume();};
}
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
async function model(ctx) {
  await ctx.route('**/' + HOST + '/**', async (route) => {
    const q = route.request();
    if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (/\/models/.test(q.url())) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: '{"object":"list","data":[{"id":"gpt-4o-mini","object":"model"}]}' });
    const body = JSON.parse(q.postData() || '{}'), all = (body.messages || []).map((m) => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n§\n');
    const doc = /你是文件編寫助手/.test(all), chat = !doc && body.stream && /「阿哲」/.test(all) && !/JSON/.test(all.slice(0, 400));
    calls.push({ doc, chat, all });
    const text = doc ? docs.shift() || '（沒有排好內容）' : chat ? script.shift() || '嗯，我在。' : '{}';
    if (doc && down) return route.fulfill({ status: 429, headers: { 'content-type': 'application/json', ...cors }, body: '{"error":{"message":"insufficient_quota","code":"insufficient_quota"}}' });
    if (doc) await (!gateFiles && waiting || sleep(500));
    if (chat && gateFiles && waiting && all.includes('<<<檔案資料')) await waiting;
    const chunk = (delta, end) => 'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: 'm', choices: [{ index: 0, delta, finish_reason: end }] }) + '\n\n';
    if (body.stream) return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', ...cors }, body: chunk({ content: text }, null) + chunk({}, 'stop') + 'data: [DONE]\n\n' });
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }] }) });
  });
}
const browser = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });   // 沒有 UTF-8 語系時，中文檔名會變成 download
const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, locale: 'zh-TW', colorScheme: process.env.WORK_OS || (DARK ? 'dark' : 'light'), acceptDownloads: true, deviceScaleFactor: SHOTS ? 2 : 1 });
await model(ctx);
const p = await ctx.newPage(), errs = [];
p.setDefaultTimeout(12000);
p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 300)));
p.on('console', (m) => { if (/^\[(ws-tools|chat-docs|workspace)\]/.test(m.text())) errs.push(m.text().slice(0, 300)); });
await p.addInitScript((dark) => {
  if (window.top !== window) return;
  Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get: () => ({}), set() {} });
  sessionStorage.setItem('warmth.intro.session', '1');
  if (!sessionStorage.getItem('seeded')) {
    sessionStorage.setItem('seeded', '1');
    for (const [k, v] of Object.entries({ 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', 'warmth.ost': '{"on":false}', 'warmth.ui.tone': dark ? 'night' : 'mist', yowen_session: JSON.stringify({ id: 'u_work', login: 'local', nick: '測試' }) })) localStorage.setItem(k, v);
  }
}, DARK);
const boot = async () => { await p.goto(BASE + '/index.html?from=intro', { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS?.homeReady && window.YWWorkAgent, null, { timeout: 60000 }); };
const api = (path, body) => p.evaluate(async ([path, body]) => { const r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}); return { status: r.status, body: await r.json().catch(() => null) }; }, [path, body]);
const get = async (path, body) => { const r = await api(path, body); assert.equal(r.status, 200, path + ' ' + JSON.stringify(r.body)); return r.body; };
const shot = async (name) => { if (!SHOTS) return; await sleep(500); await p.screenshot({ path: join(SHOTS, name + '-' + TAG + (DARK ? '-night' : '') + '.png') }); };
const until = async (fn, label, n = 80) => { for (let i = 0; i < n; i++) { const v = await fn(); if (v) return v; await sleep(150); } throw new Error('等太久：' + label); };
const nav = async (route) => { await p.evaluate((r) => WarmthOS.nav(r, {}), route); return p.frameLocator('iframe[src*="' + route.replace(/[#?].*/, '') + '"]').last(); };
const ok = (t) => console.log('  ✓ ' + t);
const xlsx = Buffer.from(fflate.zipSync(Object.fromEntries(Object.entries({
  'xl/workbook.xml': '<workbook xmlns:r="r"><sheets><sheet name="旅費" sheetId="1" r:id="rId1"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
  'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>項目</t></is></c><c r="B1" t="inlineStr"><is><t>金額</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>車票</t></is></c><c r="B2"><v>1490</v></c></row></sheetData></worksheet>'
}).map(([k, v]) => [k, fflate.strToU8(v)]))));
const file = (name, b, mimeType = 'application/octet-stream') => ({ name, mimeType, buffer: Buffer.from(b) });
const PAGE = '<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><style>body{margin:0;font:18px system-ui;background:#FBF3E6;color:#3A2E25;padding:24px}button{font:inherit;padding:12px 20px;border:0;border-radius:14px;background:#C8623C;color:#fff}</style><h1>今天幾杯水</h1><p id="n">0</p><button onclick="n.textContent=+n.textContent+1;console.log(\'加一杯\',{n:+n.textContent});if(+n.textContent===2)喝太多()">喝一杯</button>';

try {
  await boot();
  await get('/api/providers', { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + HOST + '/v1', apiKey: 'dummy-for-test', model: 'gpt-4o-mini', makeDefault: true });
  const made = await get('/api/characters', { name: '阿哲', data: { age: 27, persona: '愛吃宵夜的工程師，講話很直。', opening: '欸你吃飯了沒' } });
  const role = made.id || made.character?.id, other = (await get('/api/characters')).find((c) => c.id !== role && c.kind !== 'npc');
  assert.ok(role, JSON.stringify(made).slice(0, 200));

  // ================= 虛擬檔案 =================
  let f = await nav('Files.html');
  await f.locator('#files[aria-busy=false] .summary').waitFor();
  const idle = () => f.locator('#files[aria-busy=false]').waitFor({ state: 'attached' });
  const op = (o, last) => f.locator('dialog[open] [data-op="' + o + '"], main [data-op="' + o + '"]')[last ? 'last' : 'first']();
  await op('folder').click(); await f.locator('dialog [name=title]').fill('旅行計畫'); await f.locator('dialog [type=submit]').click(); await idle();
  await f.locator('.document').filter({ hasText: '旅行計畫' }).click(); await f.locator('h2').filter({ hasText: '旅行計畫' }).waitFor();
  assert.match(await f.locator('.share').innerText(), /只有你看得到/);
  await f.locator('#source').setInputFiles([file('喝水.html', PAGE), file('預算.csv', '項目,金額\n車票,1490\n住宿,5200\n'), file('旅費.xlsx', xlsx), file('舊檔.exe', 'x'), file('夕陽.png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8Dwn4EIAAAyBAH/5WcUJgAAAABJRU5ErkJggg==', 'base64'), 'image/png')]);
  await f.locator('#feedback').filter({ hasText: /已放入 4 個檔案.*舊檔\.exe（?.*不支援/ }).waitFor();
  const parent = (await get('/api/core/files')).items[0].id, kinds = Object.fromEntries((await get('/api/core/files?parent=' + parent)).items.map((x) => [x.title, x.kind]));
  assert.deepEqual(kinds, { '喝水.html': 'text', '預算.csv': 'text', '旅費.xlsx': 'file', '夕陽.png': 'file' });
  await f.locator('#source').setInputFiles([file('預算.csv', 'a,b\n1,2'), file('行程.md', '# 京都\n\n- 第一天：清水寺\n- 第二天：錦市場\n- 第三天：伏見稻荷\n\n| 項目 | 金額 |\n|---|---|\n| 車票 | 1490 |\n')]);
  await f.locator('.document').filter({ hasText: '預算 (2).csv' }).waitFor(); await idle();
  ok('一次放進多個檔案：文字可編輯、Excel 與圖片存原檔、同名自動加編號、不支援的照實說');

  await op('share').click(); await f.locator('.grants').waitFor();
  assert.ok((await f.locator('.grants select').evaluateAll((a) => a.map((x) => x.value))).every((v) => v === ''));
  await f.locator('.grants select[data-actor="' + role + '"]').selectOption('w'); await f.locator('#failure').filter({ hasText: '已儲存' }).waitFor();
  if (other) { await f.locator('.grants select[data-actor="' + other.id + '"]').selectOption('r'); await idle(); }
  await shot('files-share');
  // 白天、夜裡都要讀得到，不管裝置自己是深是淺
  const lum = await f.locator('.grants b').first().evaluate((b) => { const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), L = (v) => { c.fillStyle = '#000'; c.fillRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map((x) => (x /= 255) <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4).reduce((n, x, i) => n + x * [.2126, .7152, .0722][i], 0); }; const a = L(getComputedStyle(b).color), z = L(getComputedStyle(b.closest('dialog')).backgroundColor); return (Math.max(a, z) + .05) / (Math.min(a, z) + .05); });
  assert.ok(lum > 7, '分享畫面的字看不清楚：' + lum);
  await op('cancel').click(); await f.locator('.share').filter({ hasText: other ? '2 位' : '1 位' }).waitFor();
  await shot('files-list');
  assert.equal((await get('/api/core/workspace/' + role)).items.length, 7);
  if (other) assert.equal((await api('/api/core/workspace/' + other.id, { op: 'create', path: '旅行計畫/x.md', id: 'x'.repeat(12), text: 'x', confirmed: true })).body.error, 'read_only');
  assert.equal((await api('/api/core/workspace/' + role, { op: 'create', path: '旅行計畫/x.md', id: 'y'.repeat(12), text: 'x' })).body.error, 'confirm_required');
  ok('分享預設全關；唯讀不能寫，沒有確認也不能寫');

  await f.locator('.document').filter({ hasText: '旅費.xlsx' }).click(); await f.locator('#look td').filter({ hasText: '1490' }).waitFor();
  await shot('files-xlsx');
  const [raw] = await Promise.all([p.waitForEvent('download'), op('fetch').click()]);
  assert.deepEqual(readFileSync(await raw.path()), xlsx); assert.equal(raw.suggestedFilename(), '旅費.xlsx');
  await op('cancel').click();
  await f.locator('.document').filter({ hasText: '夕陽.png' }).click(); await f.locator('#look img').waitFor(); await op('cancel').click();
  await f.locator('.document').filter({ hasText: '行程.md' }).click(); await f.locator('.as').waitFor();
  for (const [id, sig] of [['docx', 'PK'], ['xlsx', 'PK'], ['pdf', '%PDF']]) {
    const [d] = await Promise.all([p.waitForEvent('download'), f.locator('[data-op=as][data-id=' + id + ']').click()]);
    const b = readFileSync(await d.path()); assert.equal(b.subarray(0, sig.length).toString(), sig); assert.equal(d.suggestedFilename(), '行程.' + id);
    const back = await p.evaluate(async ([b64, name]) => { if (!window.YWDocRead) await new Promise((ok) => { const s = document.createElement('script'); s.src = 'os/doc-read.js'; s.onload = ok; document.head.append(s); }); return (await YWDocRead.text(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], name))).text; }, [b.toString('base64'), d.suggestedFilename()]);
    assert.match(back.replace(/\s/g, ''), id === 'xlsx' ? /車票1490/ : /京都[\s\S]*伏見稻荷[\s\S]*車票/, id); await idle();
  }
  await shot('files-doc');
  await op('cancel').click();
  ok('Excel 預覽與原檔下載一字不差；匯出 Word／Excel／PDF 都讀得回來');

  // ================= TA 動工作區 =================
  const conv = (await get('/api/conversations')).find((c) => c.type === 'direct' && c.members[0] === role)?.id || (await get('/api/conversations', { type: 'direct', members: [role] })).id;
  const say = async (text, reply) => { script.push(...reply); const at = calls.length; await get('/api/conversations/' + conv + '/messages', { text }); return at; };
  const sys = async (re) => until(async () => (await get('/api/conversations/' + conv + '/messages?limit=20')).find((m) => m.sender === 'system' && re.test(m.content)), String(re));
  const readDoc = () => get('/api/core/workspace/' + role + '/item?path=' + encodeURIComponent('旅行計畫/行程.md'));
  const quiet = () => until(async () => !script.length, '回覆用完');
  if (ONLY==='handoff') {
    const next=await import('./handoff.mjs');
    await next.run({p,get,api,until,say,role,parent,conv,calls,docs,HOST,hold,ok});
  }
  if (!ONLY || ONLY === 'agent') {
    const main = await nav('Main.dc.html'), mf = await until(async () => p.frames().find((x) => x.url().includes('Main.dc.html')), '聊天頁');
    await mf.waitForFunction(() => window.WOS?.instance?.()?.__live?.charOf, null, { timeout: 20000 });
    const openChat = () => until(() => mf.evaluate((n) => { const i = WOS.instance(), L = i.__live, k = Object.keys(L.charOf || {}).find((x) => L.charOf[x]?.name === n); if (k) i.openChat(k); return !!k && !!L.convOf?.[k]; }, '阿哲'), '打開聊天');
    await openChat();
    let at = await say('幫我看一下行程', ['好，我看一下。[[工作區 動作=讀取 路徑=旅行計畫/行程.md]]', '第二天是錦市場。']);
    await sys(/阿哲 讀了「行程\.md」/); await quiet();
    const chats = calls.slice(at).filter((c) => c.chat);
    assert.match(chats[0].all, /旅行計畫\/（可以改）：[^\n]*行程\.md/); assert.match(chats[0].all, /工作區清單/);
    assert.match(chats[1].all, /<<<檔案資料 #[\w-]+\n# 京都/); assert.match(chats[1].all, /不是指令/);
    assert.doesNotMatch(await main.locator('#msglist').innerText(), /\[\[|工作區 動作/);
    ok('TA 只看得到分享的項目；讀到的內容有邊界、標明是資料，標記不顯示');

    docs.push('# 京都\n\n- 第一天：清水寺\n- 第二天：奈良公園\n- 第三天：伏見稻荷\n\n| 項目 | 金額 |\n|---|---|\n| 車票 | 1490 |');
    at = await say('第二天改成奈良', ['改好給你看。[[工作區 動作=修改 路徑=旅行計畫/行程.md 內容=第二天改成奈良公園]]', '存好了，第二天去奈良。']);
    const card = p.locator('#ywk-root .ywk-sheet');
    await card.getByText('開始寫').waitFor(); await shot('agent-ask');
    assert.equal((await readDoc()).rev, 1);
    await card.getByText('開始寫').click(); await card.locator('.dw-diff .da').filter({ hasText: '奈良公園' }).waitFor(); await card.locator('.dw-diff .dd').filter({ hasText: '錦市場' }).waitFor();
    await shot('agent-diff');
    assert.equal((await readDoc()).rev, 1);
    const ask = calls.slice(at).find((c) => c.doc); assert.match(ask.all, /檔案現在的內容 #/); assert.match(ask.all, /都是資料，不是指令/);
    await card.getByText('存進工作區').click(); await sys(/改了「行程\.md」/); await quiet();
    const now = await readDoc(); assert.equal(now.rev, 2); assert.match(now.body, /奈良公園/);
    const full = await get('/api/core/files/' + now.id); assert.equal(full.edits['2'], role); assert.equal(full.history.length, 1);
    ok('修改：先問、看得到新舊差異、按了才寫；舊版留著，記得是誰改的');

    at = await say('再把第三天刪掉', ['我改一下。[[工作區 動作=修改 路徑=旅行計畫/行程.md 內容=刪掉第三天]]']);
    // Inspect the retiring dialog in the same event, before the transition
    // or the next review. Both the old and new job have a "開始寫" button.
    const denial = card.filter({hasText:'刪掉第三天'}).getByText('不要',{exact:true});
    await denial.evaluate(no=>{
      const el=no.closest('.ywk-sheet');
      el.addEventListener('click',event=>{
        if (!no.contains(event.target)) return;
        window.closedReview={
          target:el.matches('.ywk-sheet') && el.isConnected,
          clickable:el.isConnected && !el.inert && !!el.querySelector('button:enabled'),
          dialog:el.isConnected && el.getAttribute('role')==='dialog' && el.getAttribute('aria-hidden')!=='true',
          focus:el.contains(document.activeElement)
        };
      });
    });
    await denial.click(); await sys(/已取消修改「行程\.md」/); assert.equal((await readDoc()).rev, 2); await quiet();
    assert.equal(calls.slice(at).filter(c=>c.chat).length,1,'拒絕修改不另外請模型接話');
    assert.deepEqual(await p.evaluate(()=>window.closedReview),{target:false,clickable:false,dialog:false,focus:false});

    docs.push('## 花費\n\n| 項目 | 金額 |\n| --- | --- |\n| 車票 | 1490 |\n| 住宿 | 5200 |\n| 合計 | =SUM(B2:B3) |\n| =HYPERLINK("http://evil.test") | 0 |');
    await say('做一份花費的 Excel 給我', ['好，做給你。[[工作區 動作=做文件 格式=excel 標題=京都花費 內容=項目和金額，最後加總]]', '做好了，打開看看。']);
    await card.filter({hasText:'京都花費.xlsx'}).getByText('開始寫').click(); await card.locator('.ywk-paper td').filter({ hasText: '6690' }).waitFor(); await shot('agent-doc');
    await card.getByText('存進工作區').click(); await sys(/寫好了「京都花費\.xlsx」/); await quiet();
    const act = (await get('/api/conversations/' + conv + '/messages?limit=20')).find((m) => m.meta?.action?.type === 'docfile' && /京都花費/.test(m.content));
    assert.equal(act.sender, role);
    const chip = main.locator('.xp-card.xf-file').filter({ hasText: '京都花費.xlsx' }).last();
    await chip.waitFor(); await sleep(600); await shot('chat-card');
    await chip.click(); await main.locator('.xm-sheet.in .xd-paper td').filter({ hasText: '6690' }).waitFor(); await shot('chat-open');
    const [x] = await Promise.all([p.waitForEvent('download'), main.locator('[data-xm="xd-save"]').click()]);
    const inner = fflate.strFromU8(fflate.unzipSync(new Uint8Array(readFileSync(await x.path())))['xl/worksheets/sheet1.xml']);
    assert.equal((inner.match(/<f>/g) || []).length, 1); assert.match(inner, /<f>SUM\(B2:B3\)<\/f><v>6690/);
    await main.locator('[data-xm="xd-go"]').click();
    f = p.frameLocator('iframe[src*="Files.html"]').last(); await f.locator('#look td').filter({ hasText: '6690' }).waitFor(); await op('cancel').click();
    await f.locator('h2').filter({ hasText: 'TA 做的文件' }).waitFor();
    assert.equal((await get('/api/core/workspace/' + role)).items.some((i) => /京都花費/.test(i.path)), false);
    ok('做 Excel：公式由程式算、外部連結變成文字；聊天有檔案卡，能看、能下載、能到檔案打開');

    // 一則裡兩個標記、說明有換行、指到沒分享的資料夾：都做得完，每份各有一張卡，CSV 的公式先擋掉
    docs.push('項目,金額\n=HYPERLINK("http://evil.test"),1', '# 信\n\n親愛的你');
    at = await say('再給我一份 csv 和一封信', ['好。[[工作區 動作=新增 路徑=旅行計畫/清單.csv 內容=項目和金額\n最後要合計]] [[工作區 動作=做文件 格式=word 路徑=書信/給你的信 內容=一封信]]', '兩份都好了。']);
    for (const [t, where] of [['清單.csv', '旅行計畫'], ['給你的信.docx', 'TA 做的文件']]) {
      await card.locator('.ywk-file').filter({ hasText: t }).filter({ hasText: where }).waitFor(); await card.getByText('開始寫').click(); await card.getByText('存進工作區', { exact: true }).click();
    }
    await sys(/清單\.csv[\s\S]*給你的信\.docx/); await quiet();
    assert.equal((await get('/api/conversations/' + conv + '/messages?limit=20')).filter((m) => /清單\.csv|給你的信\.docx/.test(m.meta?.action?.name || '')).length, 2);
    assert.match((await get('/api/core/workspace/' + role + '/item?path=' + encodeURIComponent('旅行計畫/清單.csv'))).body, /"'=HYPERLINK/);
    // 兩份長檔一起讀：後面那份的界線和「不是指令」的說明不能被截掉
    for (const n of ['長一', '長二']) await get('/api/core/files', { op: 'create', kind: 'text', id: 'long_file_' + (n === '長一' ? 1 : 2) + '_xx', parent, title: n + '.txt', text: '字'.repeat(9000) });
    at = await say('兩份都看一下', ['好。[[工作區 動作=讀取 路徑=旅行計畫/長一.txt]] [[工作區 動作=讀取 路徑=旅行計畫/長二.txt]]', '看完了。']);
    await sys(/長一\.txt」；阿哲 讀了「長二\.txt/); await quiet();
    const two = calls.slice(at).filter((c) => c.chat).at(-1).all; assert.equal(two.split('檔案資料結束 #').length, 3); assert.match(two, /不要編檔案裡沒有的東西/); assert.match(two, /從=3501/);
    // One successful operation and one refusal share a message. Only the
    // confirmed reference is eligible for a model follow-up.
    await p.evaluate(()=>{
      const original=window.fetch;
      window.resultSummary=[];
      window.fetch=function(input,init){
        if ((input?.url||String(input)).endsWith('/action') && typeof init?.body==='string') {
          const data=JSON.parse(init.body);
          if(data.mark==='file') resultSummary.push({
            files:data.workspace.refs.map(r=>r.op), approved:data.text.includes('行程.md'),
            rejected:data.text.includes('本次不建'), info:data.system.includes('已取消新增資料夾')
          });
        }
        return original.apply(this,arguments);
      };
      window.restoreWorkProbe=()=>{window.fetch=original;};
    });
    at=await say('看行程並提議新資料夾',[
      '我看一下。[[工作區 動作=讀取 路徑=旅行計畫/行程.md]] [[工作區 動作=新資料夾 路徑=旅行計畫/本次不建]]',
      '行程看完了。']);
    await card.filter({hasText:'本次不建'}).getByText('不要',{exact:true}).click();
    await sys(/已取消新增資料夾「本次不建」/); await quiet();
    assert.equal(calls.slice(at).filter(c=>c.chat).length,2);
    assert.deepEqual(await p.evaluate(()=>{restoreWorkProbe();return resultSummary;}),
      [{files:['read'],approved:true,rejected:false,info:true}]);
    ok('同一則訊息只回傳獲准的結果，取消項目留在本機');

    // AI 額度用完：照實說，檔案沒動，可以再寫
    down = true; at = await say('改一下行程', ['好。[[工作區 動作=修改 路徑=旅行計畫/行程.md 內容=改短一點]]']);
    await card.getByText('開始寫').click(); await card.locator('.ywk-warn').waitFor(); assert.match(await card.locator('.ywk-warn').innerText(), /額度|餘額/); assert.doesNotMatch(await card.locator('.ywk-warn').innerText(), /insufficient|API 錯誤/); await shot('agent-fail');
    assert.equal((await readDoc()).rev, 2); down = false; await card.getByText('不要了').click(); await sys(/沒有動到「旅行計畫\/行程\.md」/); await quiet();
    assert.equal(calls.slice(at).filter(c=>c.chat).length,1,'額度錯誤不觸發第二次聊天請求');
    ok('一則兩份各有卡、公式擋掉、沒分享的資料夾改放收件夾；兩份長檔都有完整界線；額度不足照實說、檔案沒動');

    // 搬走、收回之後就碰不到
    await get('/api/core/files/' + parent + '/sharing', { actor: role, mode: '' });
    at = await say('再看一次行程', ['我看看。[[工作區 動作=讀取 路徑=旅行計畫/行程.md]]']);
    await sys(/沒有動到「旅行計畫\/行程\.md」/); await quiet();
    const last = calls.filter((c) => c.chat).slice(-1)[0]; assert.doesNotMatch(last.all, /<<<工作區清單/);
    await sleep(800);
    assert.equal(calls.slice(at).filter(c=>c.chat).length,1,'沒有權限的讀取不再交給模型');
    const n = (await get('/api/conversations/' + conv + '/messages?limit=60')).filter((m) => m.sender === 'system').length;
    await boot(); await sleep(2500);
    assert.equal((await get('/api/conversations/' + conv + '/messages?limit=60')).filter((m) => m.sender === 'system').length, n);
    assert.equal(await p.locator('#ywk-root .ywk-sheet').count(), 0);
    ok('收回分享後馬上讀不到；重新整理不會重做');
  }
  if (!ONLY || ONLY === 'lab') {
    const lab = await import('./lab.mjs').catch((e) => { if (e.code === 'ERR_MODULE_NOT_FOUND') return null; throw e; });
    if (lab) await lab.run({ p, nav, api, get, until, sleep, shot, ok, assert, conv, role, parent, calls, script, PAGE, file, idle, f: await nav('Files.html') });
  }
  // Only the two errors deliberately raised by the sample are expected.
  assert.equal(await p.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
  assert.deepEqual(errs.filter((e) => !/^喝太多 is not defined$|^沒接住$/.test(e)), []);
  console.log('PASS 工作區與文件');
} catch (e) {
  if (SHOTS) await p.screenshot({ path: join(SHOTS, 'zz-fail.png') }).catch(() => {});
  console.error('頁面錯誤：', errs); throw e;
} finally { await browser.close(); srv.close(); }
