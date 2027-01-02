#!/usr/bin/env node
/* 聊天室：連發、思路、聯網搜索、動效、選項卡 · 在真的瀏覽器裡走一遍（Playwright／Chromium）
   用法：node tools/chat-live-test/chat-live.e2e.mjs（CHAT_SHOTS=資料夾 可以指定截圖位置）
   假的模型（只在測試瀏覽器裡）照你說的話回固定的內容：[[think]]、[[choice]]、web_search 工具呼叫、[[ref]]；
   維基百科也換成假的回應（不連外）。做的事：
   - 連發（自動）：一口氣傳三則，只問模型一次、三則都在、有「連著傳了 3 則」的提示；等待中有藥丸
   - 還在打字：TA 先不回；停下來才回
   - 連發（手動）：不按不回，按「說完了」才回；連發（關）：每則都回
   - 思路：[[think]] 那一行不出現在泡泡裡，回覆上方有折起來的思路，點開看得到，想起的記憶也在
   - 聯網搜索：工具真的被叫、卡片寫出搜了什麼、引用了第幾條、展開全部結果
   - 選項卡：一張張擺開、單選與多選、發出後卡片變成已回答、你的選擇變成訊息傳給 TA
   - 動效：新訊息有升起的 class、表情面板有冒出來的動畫
   - 聊天設定裡的開關；關掉思路就不顯示 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.CHAT_SHOTS ? resolve(process.env.CHAT_SHOTS) : mkdtempSync(join(tmpdir(), 'chat-live-'));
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

let pass = 0, fail = 0; const failed = [];
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600))); } };

/* ---------- 假的模型 ---------- */
const MOCK_HOST = 'llm.chatlive.invalid';
const LLM = { calls: [] };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const str = (c) => typeof c === 'string' ? c : JSON.stringify(c);
function sse(model, deltas, finish) {
  return deltas.map((d) => 'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model, choices: [{ index: 0, delta: d, finish_reason: null }] }) + '\n\n').join('') +
    'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model, choices: [{ index: 0, delta: {}, finish_reason: finish || 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) + '\n\ndata: [DONE]\n\n';
}
async function mockModel(ctx) {
  await ctx.route('**/' + MOCK_HOST + '/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (/\/models/.test(req.url())) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ object: 'list', data: [{ id: 'live-test', object: 'model' }] }) });
    if (!/\/chat\/completions/.test(req.url())) return route.fulfill({ status: 404, headers: cors, body: '{}' });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
    const msgs = body.messages || [], sys = msgs.filter((m) => m.role === 'system').map((m) => str(m.content)).join('\n');
    const json = !!body.response_format || /JSON/.test(sys.slice(0, 400));
    const users = msgs.filter((m) => m.role === 'user').map((m) => str(m.content));
    const lastMessage = users.filter((u) => u.indexOf('導演提示') < 0).at(-1) || '';
    const lastU = lastMessage.split('\n').filter(Boolean).slice(-1)[0] || '';
    const hasTool = msgs.some((m) => m.role === 'tool');
    // 聊天回覆才算（背景的朋友圈動態、主動訊息也用同一份人設，但最後只有導演提示、沒有你說的話）
    const chat = !json && !!body.stream && /「小雪」/.test(sys) && !!lastU;
    if (!json) (LLM.raw = LLM.raw || []).push({ at: Date.now(), stream: !!body.stream, xue: /「小雪」/.test(sys), u: lastU, s0: sys.slice(0, 80) });
    if (chat) LLM.calls.push({ sys, all: JSON.stringify(msgs), lastU, hasTool, tools: (body.tools || []).map((t) => t.function && t.function.name), at: Date.now() });
    let text = json ? '{}' : '嗯，我在。', tool = null;
    if (chat && LLM.holdManual && /手動二/.test(lastU)) {
      LLM.holdManual.started.resolve();
      await LLM.holdManual.done.promise;
    }
    if (chat) {
      if (/鏡像測試|今天買了杯奶茶/.test(lastU)) text = '[[think text=禁止進入鏡像]]\n<analysis>\n禁止外洩文字\n</analysis>\n[[os text=禁止\n禁止顯示]]\n這杯奶茶是哪一家的？還是老樣子半糖嗎？\n這句應該被打斷';
      else if (/合併預覽/.test(lastU)) text='明天再聊 ☕\n晚安 👩🏽‍💻';
      else if (/週三的閱讀清單/.test(lastU)) text='這段是文章的標題';
      else if (/螢幕用例471/.test(lastU)) text='這張圖有兩個按鈕';
      else if (/通知設定/.test(lastMessage)) text='點第二列的「通知設定」，就在顯示與文字下面。';
      else if (/看完了/.test(lastU)) text='好，這張看完了';
      else if (/換個話題/.test(lastU)) text = '好啊，換個話題\n你說';
      else if (/電影/.test(lastU)) {
        if (hasTool) text = '查到了，那部是 2026 年 3 月上映的 [[ref n=2]]\n要不要一起去看';
        else tool = { name: 'web_search', args: JSON.stringify({ query: '沙丘 第三部 上映日期' }) };
      } else if (/晚餐/.test(lastU) && !/我選/.test(lastU)) text = '[[think text=她在問晚餐，給她幾個選項讓她挑]]\n[[choice q=晚餐吃什麼 options=火鍋|拉麵|壽司]]\n你挑一個？';
      else if (/週末/.test(lastU) && !/我選/.test(lastU)) text = '[[choice q=週末想做什麼 options=看電影|爬山|逛街|在家耍廢 multi=1]]\n可以多選喔';
      else if (/好累/.test(lastU)) text = '[[think text=她今天好像很累，又在加班，先別鬧她]]\n辛苦了\n早點休息好不好';
      else if (/第三句|第一句|第二句/.test(lastU)) text = '你一口氣說了好多，我都看到了';
      else if (/打字測試/.test(lastU)) text = '我等你說完了';
      else if (/手動/.test(lastU)) text = '好，我一起回你';
      else if (/每則/.test(lastU)) text = '收到這一則';
      // 自動偵測（沒照格式寫）
      else if (/自動選項/.test(lastU)) text = '今晚想吃哪個？\nA. 火鍋\nB. 拉麵\nC. 燒肉';
      else if (/不是選項/.test(lastU)) text = '今天做了兩件事\n1. 早上去跑步然後順便買了早餐回家慢慢吃完\n2. 下午開了一整個下午的會';
      else if (/還是測試/.test(lastU)) text = '好啊\n你想吃火鍋還是拉麵？';
      else if (/心想測試/.test(lastU)) text = '（心想：她今天好像有點不開心）\n怎麼啦';
      else if (/分析測試/.test(lastU)) text = '回覆構思：先安慰她再問原因\n抱抱你';
      else if (/導演是誰/.test(lastU)) text = '是丹尼·維勒納夫執導的，第三部預計 2026 年 3 月上映';
      else if (/就這樣/.test(lastU)) text = '好，我聽完了';
      else if (/吃飽了嗎/.test(lastU)) text = '吃飽啦';
    }
    if (body.stream) {
      const out = tool ? sse(body.model, [{ tool_calls: [{ index: 0, id: 'call_1', type: 'function', function: { name: tool.name, arguments: tool.args } }] }], 'tool_calls') : sse(body.model, [{ content: text }]);
      return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', ...cors }, body: out });
    }
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', ...cors }, body: JSON.stringify({ id: 'x', object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) });
  });
  // 假的維基百科
  const WIKI = { query: { search: [
    { title: '沙丘 (2021年電影)', snippet: '《<span>沙丘</span>》是一部 2021 年的美國科幻電影', timestamp: '2026-11-02T00:00:00Z' },
    { title: '沙丘：第三部', snippet: '《沙丘：第三部》預計於 2026 年 3 月上映，由丹尼·維勒納夫執導', timestamp: '2026-12-01T00:00:00Z' },
    { title: '沙丘 (小說)', snippet: '法蘭克·赫伯特的科幻小說', timestamp: '2026-10-11T00:00:00Z' }
  ] } };
  await ctx.route('**/*.wikipedia.org/**', (route) => { LLM.wiki = (LLM.wiki || 0) + 1; return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify(WIKI) }); });
}

/* ---------- 開 App ---------- */
let BR, BASE;
async function open(w, h) {
  const ctx = await BR.newContext({ viewport: { width: w, height: h }, locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block' });
  await ctx.route('**/*', route => new URL(route.request().url()).origin === BASE ? route.continue() : route.abort());
  await mockModel(ctx);
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  // A streamed response with an explicit gate between sentences. Playwright's
  // route.fulfill otherwise delivers the entire SSE body in a single chunk.
  if (process.env.NATURAL_TEST) await p.addInitScript(({host,first,tail})=>{
    const fetchImpl=window.fetch.bind(window);
    window.fetch=(url,init)=>{
      if (!window.holdMirrorStream || !String(url?.url||url).includes(host) ||
          !String(init?.body).includes('串流分段驗證')) return fetchImpl(url,init);
      window.holdMirrorStream=false;
      const encode=s=>new TextEncoder().encode(s);
      const stream=new ReadableStream({start(c){
        c.enqueue(encode(first));
        window.releaseMirrorStream=()=>{
          window.streamEnded=true;
          c.enqueue(encode(tail));c.close();
        };
      }});
      return Promise.resolve(new Response(stream,{headers:{'content-type':'text/event-stream'}}));
    };
  },{
    host:MOCK_HOST,
    first:sse('chat-live-model',[
      {reasoning_content:'禁止輸出推理欄位'},{content:'<analy'},{content:'sis>禁止輸出標記\n'},
      {content:'禁止輸出第二行</analysis>\n這是公'},{content:'開第一句\n'}
    ]).split('\n\n').slice(0,5).join('\n\n')+'\n\n',
    tail:sse('chat-live-model',[{content:'這是公開第二句'}])
  });
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 });
  await sleep(1200);
  return { ctx, p, errs };
}
function frameOf(p, name) { return p.frames().find((f) => f.url().indexOf('/os/' + name) >= 0) || null; }
async function waitFrame(p, name) { let fr = null; for (let i = 0; i < 100 && !fr; i++) { fr = frameOf(p, name); if (!fr) await sleep(100); } if (!fr) throw new Error('沒有打開 ' + name); return fr; }
async function page(p, name) { await p.evaluate((n) => WarmthOS.nav(n, {}), name); const fr = await waitFrame(p, name); await sleep(1200); return fr; }
let shotN = 0;
const shot = async (p, name) => { shotN++; await sleep(400); await p.screenshot({ path: join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png') }); };
const api = (p, path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, opt || null]);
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
const thread = (mf) => mf.evaluate(() => { const i = WOS.instance(); return (i.state.threads[i.state.who] || []).map((m) => ({ id: m.id, sid: m.sid, from: m.from, xk: m.xk || '', text: m.text || (m.voice && m.voice.tx) || '', think: m.think || null, search: m.search || null, choice: m.choice || null })); });
async function waitThread(mf, fn, label, ms) { for (let i = 0; i < (ms || 80); i++) { const t = await thread(mf); if (fn(t)) return t; await sleep(250); } ok(false, label + '（等太久）'); const t9 = await thread(mf); console.log('  最後幾則：', JSON.stringify(t9.slice(-5)).slice(0, 900)); return t9; }
async function sendText(mf, t) {
  for (let k = 0; k < 3; k++) {
    await mf.fill('#draft', t); await mf.press('#draft', 'Enter');
    for (let i = 0; i < 12; i++) { if ((await thread(mf)).some((m) => m.from === 'me' && m.text === t)) return; await sleep(100); }
  }
  ok(false, '送不出去：' + t);
}
const convId = (p) => p.evaluate(async () => { const r = await fetch('/api/conversations'); const l = await r.json(); return (l.find((c) => c.type === 'direct') || {}).id; });
const callsSince = (t0) => LLM.calls.filter((c) => c.at >= t0);
async function setConv(p, mf, cid, settings) {
  await api(p, '/api/conversations/' + cid, { method: 'PUT', body: { settings } });
  await mf.evaluate((s) => { const L = WOS.instance().__live; const k = WOS.instance().state.who; const c = L.convOf[k]; c.settings = Object.assign({}, c.settings, s); }, settings);
}

async function run() {
  console.log('\n聊天室：連發、思路、聯網搜索、動效、選項卡');
  const { ctx, p, errs } = await open(390, 844);
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'chat-live-dummy', model: 'chat-live-model', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  const fr = await quickCreate(p, '小雪', '冷淡但很照顧人的大學學姊。', '今天下班好晚，你呢？');
  await fr.click('.cr-done [data-act="cset"]'); await fr.waitForSelector('.ce-set .ce-head', { timeout: 15000 });
  await fr.click('[data-act="cs-chat"]');
  const mf = await waitFrame(p, 'Main.dc.html');
  await mf.waitForFunction(()=>window.WOS?.instance()?.__live && !!document.querySelector('#draft'));
  const cid = await convId(p);
  ok(!!cid, '（準備）有一段私聊', cid);
  await waitThread(mf, (t) => t.some((m) => m.from === 'npc' && /下班/.test(m.text) && m.sid), '開場白出現');
  await mf.waitForFunction(()=>WOS.instance()?.__xl && !!document.querySelector('link[href="chat-live.css"]')?.sheet);
  ok(await mf.evaluate(() => !!document.querySelector('link[href="chat-live.css"]') && !!window.__xlChat), '聊天室載入了 chat-live.js／chat-live.css');

  if (process.env.NATURAL_TEST) {
    await mf.evaluate(()=>{const inst=WOS.instance(); inst.__chatSettings(inst.state.who);});
    await mf.click('.xn-card>summary');
    await mf.check('[data-xn=mirror]');
    await mf.check('[data-xn=interrupt]');
    await mf.selectOption('[data-xn=pace]','110');
    await mf.selectOption('[data-xn=gap]','1000');
    await mf.selectOption('[data-xn=style]','3');
    await mf.uncheck('[data-xn=emoji]');
    const beforeDemo=LLM.calls.length;
    await mf.click('.xn-try',{timeout:4000});
    await mf.waitForFunction(()=>document.querySelector('.xn-try').textContent==='體驗輸入動效',null,{timeout:5000});
    ok(LLM.calls.length===beforeDemo && (await mf.innerText('.xn-example div')).includes('奶茶本人呢') &&
      !(await mf.innerText('.xn-example div')).includes('🧋'),'語氣動效範例不請求模型，遵守 Emoji 設定');
    await mf.click('.xn-advanced summary');
    await mf.fill('[data-dna=habit]','真的欸');
    await mf.click('.xn-advanced summary');
    await mf.locator('.xn-card>summary').scrollIntoViewIfNeeded();
    await shot(p,'natural');
    await mf.click('[data-xm=natural-save]');
    await mf.waitForSelector('.xm-sheet.in',{state:'detached',timeout:5000});
    const room=(await api(p,'/api/conversations/'+cid)).body;
    ok(room.settings.mirror && room.settings.interrupt && room.settings.pace===110 && room.settings.gap===1000,'鏡像與節奏已儲存',room.settings);
    await setConv(p,mf,cid,{voiceMessages:false});
    await mf.evaluate(()=>{window.previews=[];WOS.on(e=>{if(e.type==='typing_mirror')previews.push(e.text)});});
    await sendText(mf,'今天買了杯奶茶');
    await mf.waitForSelector('.xn-mirror',{timeout:10000});
    await shot(p,'mirror');
    const partial=await mf.innerText('.xn-mirror div');
    ok(partial && '這杯奶茶是哪一家的？還是老樣子半糖嗎？'.startsWith(partial),'逐字顯示公開文字',partial);
    ok(LLM.calls.some(c=>/幽默吐槽/.test(c.sys)&&/真的欸/.test(c.sys)&&!c.all.includes('[[think text=')),'角色語言設定已套用');
    await mf.click('.xn-mirror button');
    ok(!(await mf.isVisible('.xn-mirror div')),'收起預覽');
    await mf.click('.xn-mirror button');
    await waitThread(mf,t=>t.some(m=>/這杯奶茶/.test(m.text)),'第一顆氣泡');
    await sendText(mf,'換個話題');
    await waitThread(mf,t=>t.some(m=>m.from==='npc' && m.text==='你說'),'打斷後的新回覆');
    const list=await thread(mf), shown=await mf.evaluate(()=>previews);
    ok(!list.some(m=>/應該被打斷/.test(m.text)) && list.some(m=>/好啊/.test(m.text)),'插話取消未送氣泡',list.slice(-5));
    ok(!shown.join('').match(/禁止|think|應該被打斷/),'鏡像不含私有標記或取消的文字',shown);
    await sendText(mf,'鏡像測試二');
    await mf.waitForSelector('.xn-mirror',{timeout:10000});
    await mf.click('.xp-stopgen');
    await mf.waitForSelector('.xn-mirror',{state:'detached',timeout:1000});
    await sleep(2700);
    ok((await thread(mf)).filter(m=>/這杯奶茶/.test(m.text)).length===1,'停止後沒有遲到的氣泡');
    const previous=list.find(m=>m.from==='npc' && m.text==='你說');
    const original=(await api(p,'/api/messages/'+previous.sid)).body;
    await mf.evaluate(()=>{
      window.reviewed=[];
      Object.defineProperty(navigator,'share',{configurable:true,value:async payload=>{
        reviewed.push(payload);
        if (reviewed.length===1) throw new DOMException('cancel','AbortError');
      }});
    });
    const bubble=mf.locator('.xp-bub[data-xmid="'+previous.id+'"]').first();
    await bubble.click({button:'right',timeout:4000});
    await mf.click('.xm-sheet.in [data-xm=draft-share]',{timeout:4000});
    await mf.fill('[data-in=share]','確認過的文字');
    ok(await mf.evaluate(()=>!reviewed.length),'編輯草稿不會分享');
    await mf.click('[data-xm=draft-send]');
    ok((await mf.inputValue('[data-in=share]'))==='確認過的文字','取消後保留草稿');
    await mf.click('[data-xm=draft-send]');
    await mf.waitForSelector('.xm-sheet.in',{state:'detached'});
    ok(await mf.evaluate(()=>reviewed.length===2 && reviewed.every(p=>JSON.stringify(p)===JSON.stringify({text:'確認過的文字'}))),'只分享確認過的文字');
    await mf.locator('.xp-bub[data-xmid="'+previous.id+'"]').first().click({button:'right',timeout:4000});
    await mf.click('.xm-sheet.in [data-xm=edit]',{timeout:4000});
    await mf.fill('.xm-sheet.in [data-in=t]','我在聽');
    await mf.click('.xm-sheet.in [data-xm=save]');
    await mf.waitForFunction(()=>!document.querySelector('.xm-sheet.in') || document.querySelector('.xm-sheet.in [role=alert]'),null,{timeout:4000});
    const editError=await mf.evaluate(()=>document.querySelector('.xm-sheet.in [role=alert]')?.textContent);
    if (editError) throw Error(editError);
    await waitThread(mf,t=>t.some(m=>m.text==='我在聽'),'編輯後顯示新版本',24);
    const versions=(await api(p,'/api/turns/'+original.turnId)).body;
    ok(versions.count===2 && versions.active===1,'保留舊版與使用者編輯版',versions);
    const stale=await api(p,'/api/messages/'+previous.sid+'/revision',{body:{conversationId:cid,previous:'你說',text:'過期修改'}});
    ok(stale.status===409,'拒絕修改已切換的版本');
    const edited=(await thread(mf)).find(m=>m.text==='我在聽');
    await mf.locator('.xp-bub[data-xmid="'+edited.id+'"]').first().click({button:'right',timeout:4000});
    await mf.click('.xm-sheet.in [data-xm=var][data-v="0"]',{timeout:4000});
    await mf.waitForSelector('.xm-sheet.in',{state:'detached',timeout:4000});
    await waitThread(mf,t=>t.some(m=>m.text==='你說')&&!t.some(m=>m.text==='我在聽'),'切回原版',24);
    ok((await api(p,'/api/turns/'+original.turnId)).body.active===0,'從訊息選單切回原版');
    await api(p,'/api/turns/'+original.turnId+'/variant',{body:{variant:1}});
    await waitThread(mf,t=>t.some(m=>m.text==='我在聽')&&!t.some(m=>m.text==='你說'),'同步切換版本',24);
    ok((await api(p,'/api/turns/'+original.turnId)).body.active===1,'收到版本更新時重讀完整回合');
    await setConv(p,mf,cid,{single:true,mirror:false});
    const n=shown.length;
    await sendText(mf,'換個話題二');
    await waitThread(mf,t=>t.some(m=>/好啊.*你說/.test(m.text)),'多行合併成單一氣泡',24);
    ok((await mf.evaluate(()=>previews.length))===n+2,'關閉預覽不送鏡像事件');
    await setConv(p,mf,cid,{burst:'off',mirror:true,single:true,pace:30});
    const events=await mf.evaluate(()=>previews.length);
    await sendText(mf,'合併預覽');
    await waitThread(mf,t=>t.some(m=>m.text==='明天再聊 晚安'),'單氣泡只傳送預覽過的完整文字',28);
    const next=await mf.evaluate(n=>previews.slice(n),events);
    ok(next.length===2 && next[0]==='明天再聊 晚安' && next[1]==='','合併預覽與關閉 Emoji 生效',next);
    await setConv(p,mf,cid,{mirror:false});
    const capture=await p.evaluate(async conversationId=>{
      const mod=await YWNative.screen(), canvas=document.createElement('canvas');
      canvas.getContext('2d').fillRect(0,0,30,50);
      const blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg'));
      return mod.send({conversationId,shot:{blob,text:'螢幕用例471'},removeAfter:false,replyAs:'text'});
    },cid);
    ok(capture.meta.screen && !!capture.meta.noMem,'聊天截圖標示為不納入記憶');
    await waitThread(mf,t=>t.some(m=>m.text==='這張圖有兩個按鈕'),'螢幕感知進入聊天回合',32);
    const screenCall=LLM.calls.find(c=>/螢幕用例471/.test(c.all));
    ok(!!screenCall && !screenCall.tools.length && /【螢幕感知】/.test(screenCall.sys),'畫面分析不開放工具呼叫');
    const count=LLM.calls.length;
    await sendText(mf,'看完了');
    await waitThread(mf,t=>t.some(m=>m.text==='好，這張看完了'),'再聊下一句',32);
    ok(LLM.calls.length>count && !LLM.calls.slice(count).some(c=>/螢幕用例471/.test(c.all)),'下輪不再附上保留的舊截圖與辨識文字');
    const ocrResponse=await p.evaluate(async conversationId=>{
      const mod=await YWNative.screen(), canvas=document.createElement('canvas');
      const blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg'));
      return mod.send({conversationId,shot:{blob,text:'週三的閱讀清單',app:{label:'不該出現的名稱'}},textOnly:true,mode:'整理',removeAfter:false,replyAs:'text'});
    },cid);
    ok(ocrResponse.kind==='text' && ocrResponse.meta.ocr==='週三的閱讀清單' && ocrResponse.meta.screen && !!ocrResponse.meta.noMem,'只傳文字保留來源與記憶限制');
    await waitThread(mf,t=>t.some(m=>m.text==='這段是文章的標題'),'無圖辨識文字已送交模型',32);
    const ocrCall=LLM.calls.find(c=>/週三的閱讀清單/.test(c.all));
    ok(ocrCall && !ocrCall.tools.length && !/不該出現的名稱|image_url|螢幕用例471/.test(ocrCall.all),'純文字請求不含圖片、應用名稱或上次辨識結果');
    const other=await api(p,'/api/conversations/'+cid+'/messages',{body:{text:'只讀文字',screen:'once',screenCharacterId:'wrong',ocrOnly:true,ocr:'畫面文字'}});
    ok(other.status===409,'分享對象改變時拒絕傳送');
    const characterId=await mf.evaluate(()=>{const i=WOS.instance();return i.__live.charOf[i.state.who].id;});
    const guideStart=LLM.calls.length;
    await p.evaluate(async ({conversationId,characterId})=>{
      const canvas=document.createElement('canvas');
      canvas.width=620;canvas.height=540;
      const g=canvas.getContext('2d');
      g.fillStyle='#eef3fa';g.fillRect(0,0,620,540);
      g.fillStyle='#182847';g.font='bold 39px sans-serif';g.fillText('偏好設定',38,75);
      g.fillStyle='white';g.beginPath();g.roundRect(25,111,570,406,32);g.fill();
      const labels=['顯示與文字','通知設定','語音和字幕','儲存空間'];
      const lines=labels.map((text,i)=>{
        const y=174+i*98;
        g.fillStyle=['#6182cc','#dc8352','#569989','#ab80be'][i];
        g.beginPath();g.roundRect(54,y-41,54,54,15);g.fill();
        g.strokeStyle='#ffffff';g.lineWidth=3;
        const path=['M-13 -10 H13 V7 H-13 Z M0 7 V13 M-8 13 H8','M-12 7 Q-9 3 -9 -5 A9 9 0 0 1 9 -5 Q9 3 12 7 Z M-3 11 H3',
          'M-12 -6 V6 M-6 -10 V10 M0 -15 V15 M6 -9 V9 M12 -5 V5','M-12 -9 H12 V11 H-12 Z M-7 -3 H7 M-7 4 H4'][i];
        g.save();g.translate(81,y-14);g.stroke(new Path2D(path));g.restore();
        g.fillStyle='#263250';g.font='30px sans-serif';g.fillText(text,140,y);
        g.fillStyle='#94a3b8';g.font='44px sans-serif';g.fillText('›',534,y);
        if (i!==3) {g.fillStyle='#e0e7f2';g.fillRect(134,y+34,434,2);}
        return {text,bbox:{x0:138,y0:y-32,x1:142+30*text.length,y1:y+6}};
      });
      window.Tesseract={createWorker:()=>({recognize:async()=>({data:{text:labels.join('\n'),lines}})})};
      const img=await new Promise(r=>canvas.toBlob(r,'image/png'));
      await YWScreen.openShare({conversationId,characterId,name:'小雪',mode:'下一步',shot:{blob:img}});
    },{conversationId:cid,characterId});
    await p.waitForSelector('[data-t=guide]',{timeout:4500});
    ok(!await p.isChecked('[data-t=guide]'),'螢幕指引預設不保留標示視窗');
    await p.check('[data-t=textOnly]');
    await p.check('[data-t=guide]');
    await p.click('[data-s=send]');
    try { await p.waitForSelector('.yw-scr-guide i',{timeout:8000}); }
    catch (error) {
      await shot(p,'guide-failure');
      console.error('指引未出現',await p.locator('.yw-scr-body').first().textContent({timeout:1200}).catch(()=>''),LLM.calls.at(-1)?.lastU,errs);
      throw error;
    }
    const overlay=await p.innerText('.yw-scr-instruction');
    ok(/已標出「通知設定」/.test(overlay) && /第二列/.test(overlay),'這一輪的公開回答能對照選中的截圖',overlay);
    const localGuide=LLM.calls.slice(guideStart);
    ok(localGuide.length===1 && !localGuide[0].tools.length && !/image_url|bbox|x0/.test(localGuide[0].all),
      '文字版操作指引只問模型一次，截圖與按鈕座標留在裝置');
    await shot(p,'local-guide');
    await p.click('[data-mark]');
    ok(!await p.isVisible('.yw-scr-guide i'),'可以隱藏位置標示，對照原圖');
    await p.click('.yw-scr-body [data-x=close]');
    await p.waitForSelector('.yw-scr-sheet',{state:'detached'});
    await setConv(p,mf,cid,{mirror:true,single:false,pace:65,gap:0});
    const beforeStream=await mf.evaluate(()=>previews.length);
    await p.evaluate(()=>{window.holdMirrorStream=true;});
    await sendText(mf,'串流分段驗證');
    await mf.waitForSelector('.xn-mirror',{timeout:9000});
    ok(await p.evaluate(()=>!!window.releaseMirrorStream && !window.streamEnded),'串流尚未結束就能預覽完整第一句');
    await p.evaluate(()=>window.releaseMirrorStream());
    await waitThread(mf,t=>t.some(m=>m.text==='這是公開第二句'),'串流第二句抵達',32);
    const publicLines=await mf.evaluate(n=>previews.slice(n).filter(Boolean),beforeStream);
    ok(publicLines.join('|')==='這是公開第一句|這是公開第二句' && !(await thread(mf)).some(m=>/禁止輸出/.test(JSON.stringify(m))),
      '跨區塊的推理欄位和私有標記不進入預覽或訊息',publicLines);
    ok(errs.length === 0,'沒有程式錯誤',errs);
    await ctx.close();
    return;
  }
  // ---- 1 連發（自動）：三則只回一次 ----
  let t0 = Date.now();
  await sendText(mf, '第一句'); await sleep(500);
  await sendText(mf, '第二句'); await sleep(500);
  await sendText(mf, '第三句'); await sleep(700);
  const pillTxt = await mf.evaluate(() => { const e = document.querySelector('.xl-burst.on .xl-bt'); return e ? e.textContent : ''; });
  ok(/連發 3 則/.test(pillTxt), '連發中：輸入框上方的藥丸寫著已經傳了 3 則', pillTxt);
  ok(callsSince(t0).length === 0, '連發中：TA 還沒回（模型還沒被問）', callsSince(t0).length);
  await shot(p, 'burst-pill');
  await waitThread(mf, (t) => t.some((m) => /一口氣/.test(m.text)), 'TA 一起回了');
  let cs = callsSince(t0);
  if (process.env.DBG) console.log('DBG burst', JSON.stringify(cs.map((c) => ({ u: c.lastU, dt: c.at - t0, tail: c.all.slice(-300) }))));
  ok(cs.length === 1, '三則連發只問模型一次', cs.length);
  ok(cs[0] && /第一句/.test(cs[0].all) && /第二句/.test(cs[0].all) && /第三句/.test(cs[0].all), '那一次三則都在對話裡');
  ok(cs[0] && /連著傳了 3 則/.test(cs[0].all + cs[0].sys), '有「連著傳了 3 則，看完一起回」的提示');
  await sleep(600);
  ok(!(await mf.$('.xl-burst.on')), '回了之後藥丸收起來');
  await shot(p, 'burst-reply');

  // ---- 2 還在打字：先不回 ----
  t0 = Date.now();
  await sendText(mf, '打字測試');
  for (let i = 0; i < 8; i++) { await mf.type('#draft', '嗯', { delay: 30 }); await sleep(450); }
  ok(callsSince(t0).length === 0, '你還在輸入框打字（4 秒）：TA 等著不回', callsSince(t0).length);
  await mf.fill('#draft', ''); await mf.evaluate(() => { const d = document.getElementById('draft'); d.dispatchEvent(new Event('input', { bubbles: true })); });
  await waitThread(mf, (t) => t.some((m) => /我等你說完了/.test(m.text)), '停下來之後 TA 回了');

  // ---- 3 連發（手動）：按「說完了」才回 ----
  await setConv(p, mf, cid, { burst: 'manual' });
  t0 = Date.now();
  await sendText(mf, '手動一'); await sleep(300); await sendText(mf, '手動二');
  await sleep(4000);
  ok(callsSince(t0).length === 0, '手動：4 秒後 TA 還在等', callsSince(t0).length);
  const man = await mf.evaluate(() => { const e = document.querySelector('.xl-burst.on'); return e ? e.textContent : ''; });
  ok(/在等你說完/.test(man) && /說完了/.test(man), '手動：藥丸寫「在等你說完」＋「說完了」', man);
  { const g = await mf.evaluate(() => { const p = document.querySelector('.xl-burst.on'), rows = [...document.querySelectorAll('.cr-row.cr-mine')], r = rows[rows.length - 1], L = document.getElementById('msglist'); L.scrollTop = L.scrollHeight; return new Promise((ok) => setTimeout(() => { const a = p.getBoundingClientRect(), b = r.getBoundingClientRect(); ok({ pTop: Math.round(a.top), rowBottom: Math.round(b.bottom) }); }, 300)); }); ok(g.rowBottom <= g.pTop + 2, '藥丸不蓋住最後一則訊息', g); }
  await shot(p, 'burst-manual');
  LLM.holdManual = {started:Promise.withResolvers(),done:Promise.withResolvers()};
  let timer;
  try {
    await mf.click('.xl-burst .xl-bgo');
    await Promise.race([LLM.holdManual.started.promise,new Promise((_,fail)=>{
      timer=setTimeout(()=>fail(Error('Manual reply did not start')),12000);
    })]);
    const replay=await api(p, '/api/conversations/'+cid+'/burst', {body:{}});
    ok(replay.status===200 && replay.body.went===false,'手動：回覆尚未完成，重送「說完了」不再啟動模型');
  } finally {
    clearTimeout(timer);
    LLM.holdManual.done.resolve();
    LLM.holdManual=null;
  }
  await waitThread(mf, (t) => t.some((m) => /一起回你/.test(m.text)), '按「說完了」TA 才回');
  ok(callsSince(t0).length === 1 && /手動一/.test(callsSince(t0)[0].all) && /手動二/.test(callsSince(t0)[0].all), '手動：只問一次，兩則都在');

  // ---- 4 連發（關）：每則都回 ----
  await setConv(p, mf, cid, { burst: 'off' });
  t0 = Date.now();
  await sendText(mf, '每則一'); await sleep(200); await sendText(mf, '每則二');
  await waitThread(mf, (t) => t.filter((m) => /收到這一則/.test(m.text)).length >= 2, '關掉連發：每則都回', 60);
  ok(callsSince(t0).length === 2, '關掉連發：問了模型兩次', callsSince(t0).length);
  // The settings editor only writes changed values. Seed an explicit web
  // preference so we can verify that saving "think" preserves that value.
  await setConv(p, mf, cid, { burst: 'auto', web: true });

  // ---- 5 思路：[[think]] 折起來，想起的記憶也在 ----
  const ch = (await api(p, '/api/characters')).body.find((c) => c.name === '小雪');
  const mem = await api(p, '/api/characters/' + ch.id + '/memories', { body: { content: '她最近工作壓力很大，常常加班到很晚', importance: 4 } });
  ok(mem.status === 200, '（準備）記一段記憶', mem.status);
  t0 = Date.now();
  await sendText(mf, '今天又加班，好累');
  let t = await waitThread(mf, (t) => t.some((m) => /早點休息/.test(m.text)) && t.some((m) => m.xk === 'think' && m.think && m.think.note), '思路卡片和回覆都出現');
  cs = callsSince(t0);
  ok(cs[0] && /\[\[think text=/.test(cs[0].sys + cs[0].all), '系統提示有「第一行寫 [[think …]]」的說明');
  ok(cs[0] && /\[\[choice/.test(cs[0].sys + cs[0].all), '系統提示有選項卡的說明');
  ok(!t.some((m) => /\[\[|think text/.test(m.text)), '[[think]] 那一行沒有出現在泡泡裡');
  const th = t.filter((m) => m.xk === 'think').slice(-1)[0];
  ok(th && /先別鬧她/.test(th.think.note), '思路卡片裡是 TA 心裡那句', th && th.think);
  ok(th && th.think.mems.some((x) => /加班/.test(x)), '思路卡片裡有這一輪想起的記憶', th && th.think.mems);
  const ti = t.findIndex((m) => m === th), ri = t.findIndex((m) => /辛苦了/.test(m.text));
  ok(ti >= 0 && ri > ti, '思路在回覆上方', [ti, ri]);
  const hd = await mf.evaluate(() => { const e = [...document.querySelectorAll('.xt-hd')].slice(-1)[0]; return e ? { t: e.textContent, ex: e.getAttribute('aria-expanded') } : null; });
  ok(hd && hd.ex === 'false' && /思路/.test(hd.t) && /想起 1 段記憶/.test(hd.t), '平常是折起來的一行：思路＋想起幾段記憶', hd);
  await shot(p, 'think-folded');
  await mf.locator('.xt-hd').last().click(); await sleep(400);
  const body = await mf.evaluate(() => { const e = [...document.querySelectorAll('.xt-body')].slice(-1)[0]; return e ? e.innerText : ''; });
  ok(/先別鬧她/.test(body) && /想起了/.test(body) && /加班到很晚/.test(body), '點開看得到思路和想起的記憶', body);
  await shot(p, 'think-open');

  // ---- 6 聯網搜索 ----
  await mf.evaluate(() => { window.top.__opened = []; window.top.open = (u) => { window.top.__opened.push(u); return {}; }; });
  t0 = Date.now();
  await sendText(mf, '沙丘第三部電影什麼時候上映？');
  t = await waitThread(mf, (t) => t.some((m) => /要不要一起去看/.test(m.text)) && t.some((m) => m.xk === 'search' && m.search && m.search.done), '搜尋卡片和回覆都出現');
  cs = callsSince(t0);
  ok(cs[0] && cs[0].tools.indexOf('web_search') >= 0, '模型拿得到 web_search 工具', cs[0] && cs[0].tools);
  ok(cs.some((c) => c.hasTool && /沙丘：第三部/.test(c.all)), '搜尋結果有送回給模型', cs.map((c) => c.hasTool));
  ok(cs[0] && /對方這句在問需要查證的事/.test(cs[0].all), '自動判斷：這句在問上映日期 → 提醒模型先用 web_search 查', cs[0] && cs[0].all.slice(-400));
  ok((LLM.wiki || 0) >= 1, '沒有官方搜尋時查了維基百科');
  const sc = t.filter((m) => m.xk === 'search').slice(-1)[0];
  ok(sc && sc.search.q === '沙丘 第三部 上映日期' && sc.search.items.length === 3, '卡片記著搜了什麼、找到 3 條', sc && sc.search);
  ok(sc && JSON.stringify(sc.search.cited) === '[2]', '卡片記著引用了第 2 條（[[ref n=2]]）', sc && sc.search.cited);
  ok(!t.some((m) => /\[\[ref/.test(m.text)), '[[ref]] 沒有出現在泡泡裡');
  const card = await mf.evaluate(() => { const e = [...document.querySelectorAll('.xw-card')].slice(-1)[0]; return e ? e.innerText : ''; });
  ok(/小雪 搜了/.test(card) && /沙丘 第三部 上映日期/.test(card) && /引用了第 2 條/.test(card) && /沙丘：第三部/.test(card) && /維基百科/.test(card), '卡片寫清楚：誰搜了什麼、用哪個搜尋、引用了哪條', card);
  await shot(p, 'search-card');
  await mf.locator('.xw-more').last().click(); await sleep(400);
  const items = await mf.$$eval('.xw-card:last-of-type .xw-list li, .xw-list li', (l) => l.map((x) => x.className + '|' + x.innerText.replace(/\s+/g, ' ')));
  ok(items.length >= 3 && items.filter((x) => /^xw-c/.test(x)).length === 1, '展開全部結果：3 條，引用的那條有標出來', items);
  await shot(p, 'search-list');
  await mf.locator('.xw-cite').last().click(); await sleep(300);
  const opened = await p.evaluate(() => window.__opened || []);
  ok(opened.length === 1 && /zh\.wikipedia\.org\/wiki\//.test(opened[0]), '點引用的來源打開原網頁', opened);

  // ---- 7 選項卡（單選） ----
  t0 = Date.now();
  await sendText(mf, '晚餐吃什麼好');
  t = await waitThread(mf, (t) => t.some((m) => m.xk === 'choice' && m.choice && m.choice.q === '晚餐吃什麼'), '選項卡出現');
  const cc = t.filter((m) => m.xk === 'choice').slice(-1)[0];
  ok(cc && JSON.stringify(cc.choice.opts) === '["火鍋","拉麵","壽司"]' && !cc.choice.multi, '選項卡：題目、三個選項、單選', cc && cc.choice);
  ok(!t.some((m) => /\[\[choice/.test(m.text)), '[[choice]] 沒有出現在泡泡裡');
  await sleep(600);
  const opts = await mf.$$eval('.xc-card:last-of-type .xc-opt, .xc-opt', (l) => l.map((x) => x.innerText.replace(/\s+/g, '')));
  ok(opts.slice(-3).join(',') === 'A火鍋,B拉麵,C壽司', '一張張擺開：A 火鍋、B 拉麵、C 壽司', opts);
  const sendDis = await mf.evaluate(() => { const b = [...document.querySelectorAll('.xc-send')].slice(-1)[0]; return b ? b.getAttribute('aria-disabled') : ''; });
  ok(sendDis === 'true', '還沒選時「發出」是灰的', sendDis);
  await shot(p, 'choice-open');
  await mf.locator('.xc-opt', { hasText: '拉麵' }).last().click(); await sleep(250);
  await mf.locator('.xc-opt', { hasText: '火鍋' }).last().click(); await sleep(250);
  const sel = await mf.$$eval('.xc-opt[aria-pressed="true"]', (l) => l.map((x) => x.innerText.replace(/\s+/g, '')));
  ok(sel.length === 1 && /火鍋/.test(sel[0]), '單選：換選另一張，只留最後選的', sel);
  await shot(p, 'choice-picked');
  await mf.locator('.xc-send').last().click();
  t = await waitThread(mf, (t) => t.some((m) => m.from === 'me' && /「晚餐吃什麼」我選：火鍋/.test(m.text)) && t.some((m) => m.xk === 'choice' && m.choice.q === '晚餐吃什麼' && m.choice.st === 'done'), '發出後：你的選擇變成訊息、卡片變成已回答');
  await sleep(400);
  const done = await mf.evaluate(() => { const e = [...document.querySelectorAll('.xc-card')].find((x) => /晚餐吃什麼/.test(x.innerText)); return e ? { cls: e.className, t: e.innerText.replace(/\s+/g, ' ') } : null; });
  ok(done && /xc-done/.test(done.cls) && /已回答/.test(done.t) && /你選了：火鍋/.test(done.t) && !/發出/.test(done.t), '卡片寫著「已回答 · 你選了：火鍋」，沒有發出鍵', done);
  const again = await api(p, '/api/messages/' + cc.sid + '/choice', { body: { pick: [1] } });
  ok(again.status === 409, '同一題不能回答兩次', again.status);
  await waitThread(mf, (t) => t.filter((m) => m.from === 'npc').length && t[t.length - 1].from !== 'me', 'TA 收到選擇後回了');
  ok(callsSince(t0).some((c) => /我選：火鍋/.test(c.all)), 'TA 收到「我選：火鍋」');
  await shot(p, 'choice-done');

  // ---- 8 選項卡（多選） ----
  await sendText(mf, '週末要幹嘛');
  t = await waitThread(mf, (t) => t.some((m) => m.xk === 'choice' && m.choice.q === '週末想做什麼'), '多選的選項卡出現');
  await sleep(600);
  ok(await mf.evaluate(() => [...document.querySelectorAll('.xc-card')].some((x) => /週末想做什麼/.test(x.innerText) && /可多選/.test(x.innerText))), '多選的卡片標著「可多選」');
  await mf.locator('.xc-opt', { hasText: '爬山' }).last().click(); await sleep(200);
  await mf.locator('.xc-opt', { hasText: '在家耍廢' }).last().click(); await sleep(200);
  ok((await mf.$$('.xc-card:not(.xc-done) .xc-opt[aria-pressed="true"]')).length === 2, '多選：可以選兩個');
  await shot(p, 'choice-multi');
  await mf.locator('.xc-send').last().click();
  await waitThread(mf, (t) => t.some((m) => m.from === 'me' && /「週末想做什麼」我選：爬山、在家耍廢/.test(m.text)), '多選送出：「我選：爬山、在家耍廢」');

  // ---- 9 動效 ----
  await sendText(mf, '動效測試');
  await sleep(120);
  const rise = await mf.evaluate(() => { const r = [...document.querySelectorAll('.cr-row.cr-mine')].slice(-1)[0]; return r ? { cls: r.className, an: getComputedStyle(r).animationName } : null; });
  ok(rise && /xm-rise/.test(rise.cls) && /xm-me/.test(rise.cls) && rise.an === 'xl-fly', '你的新訊息從輸入框飛上去（xl-fly）', rise);
  await waitThread(mf, (t) => t.findIndex((m) => m.text === '動效測試') < t.length - 1 && t.slice(t.findIndex((m) => m.text === '動效測試')).some((m) => m.from === 'npc'), 'TA 回了');
  { const tt = await thread(mf), at = tt.findIndex((m) => m.text === '動效測試'); ok(!tt.slice(at).some((m) => m.xk === 'think'), '跟記憶無關的話：不會冒出「想起了記憶」', tt.slice(at).map((m) => m.xk || m.text)); }
  await sleep(80);
  const old = await mf.evaluate(() => { const r = [...document.querySelectorAll('.cr-row.cr-mine')][0]; return r ? r.className : ''; });
  ok(!/xm-rise/.test(old), '舊訊息不會再動一次', old);
  await mf.click('[data-emo="toggle"]'); await sleep(150);
  const emo = await mf.evaluate(() => { const e = document.querySelector('.emop'), c = document.querySelector('.emop .emoc'); return e ? { p: getComputedStyle(e).animationName, c: c ? getComputedStyle(c).animationName : '' } : null; });
  ok(emo && emo.p === 'xl-panel' && emo.c === 'xl-emo', '表情面板冒出來、表情一顆顆跳出來', emo);
  await sleep(500); await shot(p, 'emoji-panel');
  await mf.click('[data-emo="toggle"]'); await sleep(300);

  // ---- 10 聊天設定的開關 ----
  await mf.evaluate((w) => WOS.instance().__chatSettings(w), await mf.evaluate(() => WOS.instance().state.who));
  await mf.waitForSelector('.xm-sheet.in', { timeout: 6000 }); await sleep(400);
  const secs = await mf.$$eval('.xm-sheet .xm-sec', (l) => l.map((x) => x.firstChild ? x.firstChild.textContent : x.textContent));
  ok(['連發', '思路', '選項卡', '聯網搜索'].every((k) => secs.indexOf(k) >= 0), '聊天設定有：連發、思路、選項卡、聯網搜索', secs);
  await shot(p, 'settings');
  await mf.click('.xm-sheet .xm-chip[data-k="think"][data-v="off"]'); await sleep(200);
  await mf.click('.xm-sheet [data-xm="save"]');
  // 等真的存進去（機器忙的時候超過 0.9 秒，固定等會偶發失敗）
  let conv = null;
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    conv = (await api(p, '/api/conversations')).body.find((c) => c.id === cid);
    if (conv && conv.settings && conv.settings.think === false) break;
  }
  ok(conv && conv.settings.think === false && conv.settings.burst === 'auto' && conv.settings.web === true, '存進對話設定：think=false，其他照舊', conv && conv.settings);
  ok((await mf.$$('.xt-wrap')).length === 0, '關掉思路：思路卡片不顯示');
  t0 = Date.now();
  await sendText(mf, '晚餐又要吃什麼');
  for (let i = 0; i < 60 && !callsSince(t0).length; i++) await sleep(250);
  await waitThread(mf, (t) => t.filter((m) => m.xk === 'choice' && m.choice.q === '晚餐吃什麼').length >= 2, '再出一次題');
  ok((await mf.$$('.xt-wrap')).length === 0, '關掉思路後的新回覆也沒有思路卡片');
  { const c0 = callsSince(t0)[0], all0 = c0 ? c0.sys + c0.all : '', at0 = all0.indexOf('[[think text='); ok(c0 && at0 < 0, '關掉思路後：系統提示不再要 [[think]]', at0 >= 0 ? all0.slice(Math.max(0, at0 - 300), at0 + 80) : c0); }

  // ---- 11 自動偵測：模型沒照格式寫 ----
  await setConv(p, mf, cid, { think: true });
  await sendText(mf, '自動選項');
  t = await waitThread(mf, (t) => t.some((m) => m.xk === 'choice' && m.choice && m.choice.q === '今晚想吃哪個？'), '一般文字的「A. 火鍋／B. 拉麵」變成選項卡');
  { const c = t.filter((m) => m.xk === 'choice').slice(-1)[0]; ok(c && JSON.stringify(c.choice.opts) === '["火鍋","拉麵","燒肉"]', '自動選項卡：三個選項', c && c.choice); }
  ok(!t.some((m) => /^[ABC]\.\s/.test(m.text || '')), '「A. 火鍋」那幾行不再當成泡泡送出', t.slice(-5).map((m) => m.text));
  ok(t.some((m) => m.from === 'npc' && m.text === '今晚想吃哪個？'), '題目那句照樣是一則訊息');
  await sleep(500); await shot(p, 'auto-choice');
  await sendText(mf, '不是選項');
  t = await waitThread(mf, (t) => t.some((m) => /下午開了/.test(m.text || '')), '一般的條列照常送出');
  ok(t.some((m) => /早上去跑步/.test(m.text || '')) && !t.some((m) => m.xk === 'choice' && /兩件事/.test(m.choice.q)), '沒有在問的條列（1. 2.）：不變成選項卡', t.slice(-3).map((m) => m.text));
  await sendText(mf, '還是測試');
  t = await waitThread(mf, (t) => t.some((m) => m.xk === 'choice' && m.choice && /火鍋還是拉麵/.test(m.choice.q)), '最後一句「火鍋還是拉麵？」也擺成選項卡');
  { const c = t.filter((m) => m.xk === 'choice').slice(-1)[0]; ok(c && JSON.stringify(c.choice.opts) === '["火鍋","拉麵"]', '「還是」選項卡：火鍋、拉麵', c && c.choice); }
  ok(t.some((m) => m.from === 'npc' && /你想吃火鍋還是拉麵？/.test(m.text || '')), '那句話照樣留著');
  await sendText(mf, '心想測試');
  t = await waitThread(mf, (t) => t.some((m) => /怎麼啦/.test(m.text || '')) && t.some((m) => m.xk === 'think' && m.think && /不開心/.test(m.think.note || '')), '「（心想：…）」變成思路');
  ok(!t.some((m) => m.from === 'npc' && /心想/.test(m.text || '')), '「（心想：…）」沒有出現在 TA 的泡泡裡', t.slice(-4).map((m) => m.from + ':' + m.text));
  await sendText(mf, '分析測試');
  t = await waitThread(mf, (t) => t.some((m) => /抱抱你/.test(m.text || '')) && t.some((m) => m.xk === 'think' && m.think && /先安慰她/.test(m.think.thinking || '')), '漏出來的分析句收進思路');
  ok(!t.some((m) => /回覆構思/.test(m.text || '')), '分析句沒有出現在泡泡裡');
  await sleep(400); await mf.locator('.xt-hd').last().click(); await sleep(400); await shot(p, 'auto-think');

  // ---- 12 聯網搜索：沒說「查一下」也會自己查（服務商不能用工具時先查好） ----
  await api(p, '/api/characters/' + ch.id, { method: 'PUT', body: { data: { toolsOff: true } } });
  const w0 = LLM.wiki || 0;
  t0 = Date.now();
  await sendText(mf, '沙丘第三部的導演是誰？');
  t = await waitThread(mf, (t) => t.some((m) => /維勒納夫執導/.test(m.text || '')) && t.some((m) => m.xk === 'search' && m.search && m.search.auto && m.search.done), '自動查了、TA 也回了');
  cs = callsSince(t0);
  ok((LLM.wiki || 0) > w0 && cs[0] && cs[0].tools.indexOf('web_search') < 0 && /沙丘：第三部/.test(cs[0].all), '不能用工具：先查好，結果放進這一輪', cs[0] && cs[0].tools);
  { const sc2 = t.filter((m) => m.xk === 'search').slice(-1)[0]; ok(sc2 && /沙丘第三部的導演是誰/.test(sc2.search.q) && (sc2.search.cited || []).indexOf(2) >= 0, '自動搜尋卡片：查了什麼、引用了第 2 條', sc2 && sc2.search); }
  { await sleep(400); const card2 = await mf.evaluate(() => { const e = [...document.querySelectorAll('.xw-card')].slice(-1)[0]; return e ? e.innerText : ''; }); ok(/小雪 自己去查了/.test(card2), '卡片寫「自己去查了」', card2); }
  await shot(p, 'auto-search');
  const w1 = LLM.wiki || 0;
  await sendText(mf, '你喜歡吃什麼？');
  await waitThread(mf, (t) => t[t.length - 1].from === 'npc' && t.findIndex((m) => m.text === '你喜歡吃什麼？') >= 0, 'TA 回了');
  ok((LLM.wiki || 0) === w1, '問 TA 自己的事：不上網查', (LLM.wiki || 0) - w1);
  await api(p, '/api/characters/' + ch.id, { method: 'PUT', body: { data: { toolsOff: false } } });

  // ---- 13 連發：看最後一句像不像說完了 ----
  t0 = Date.now();
  await sendText(mf, '我跟你說，');
  await sleep(3500);
  ok(callsSince(t0).length === 0, '逗號結尾（話還沒說完）：3.5 秒後 TA 還在等', callsSince(t0).length);
  const pm = await mf.evaluate(() => { const e = document.querySelector('.xl-burst.on .xl-bt'); return e ? e.textContent : ''; });
  ok(/等你說下去/.test(pm), '只傳一則也顯示「等你說下去…」', pm);
  await shot(p, 'burst-more');
  const t1 = Date.now();
  await sendText(mf, '就這樣');
  await waitThread(mf, (t) => t.some((m) => /我聽完了/.test(m.text || '')), '「就這樣」→ TA 馬上回');
  cs = callsSince(t0);
  ok(cs.length === 1 && /我跟你說/.test(cs[0].all) && cs[0].at - t1 < 2500, '「就這樣」之後很快就問模型，兩則一起', cs.map((c) => c.at - t1));
  await sleep(1500);
  const t2 = Date.now();
  await sendText(mf, '吃飽了嗎？');
  for (let i = 0; i < 40 && !callsSince(t2).length; i++) await sleep(100);
  ok(callsSince(t2).length === 1 && callsSince(t2)[0].at - t2 < 2600, '問號結尾：不用等滿 2.5 秒', callsSince(t2).map((c) => c.at - t2));
  await waitThread(mf, (t) => t.some((m) => /吃飽啦/.test(m.text || '')), 'TA 回了');

  if (process.env.DBG) { console.log('DBG raw', JSON.stringify((LLM.raw || []).filter((r) => r.at >= t0))); console.log('DBG th', JSON.stringify((await thread(mf)).slice(-4)).slice(0, 900)); }
  if (process.env.DBG) console.log('DBG last', JSON.stringify(LLM.calls.slice(-3).map((c) => ({ u: c.lastU, dt: c.at - t0 }))));
  ok(errs.length === 0, '沒有程式錯誤', errs);
  await ctx.close();
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try { await run(); }
catch (e) { fail++; failed.push('測試中斷：' + (e && e.message)); console.log('  ✗ 測試中斷：' + (e && e.stack || e)); }
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
console.log('結果：' + pass + ' 項通過，' + fail + ' 項失敗' + (fail ? '\n沒過的：\n  ' + failed.join('\n  ') : ''));
process.exit(fail ? 1 : 0);
