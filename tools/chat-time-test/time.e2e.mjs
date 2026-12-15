#!/usr/bin/env node
/* 聊天的時間感 · 在真的瀏覽器裡走一遍（Playwright／Chromium，390×844，假模型不連外）
   用法：node tools/chat-time-test/time.e2e.mjs（TIME_SHOTS=資料夾 可以指定截圖位置）
   起因（12/14 內測）：早上剛傳的表情包，TA 說成「昨天那隻小病貓」——聊天紀錄每則都沒有時間，模型分不出剛剛和昨天。
   做法：把瀏覽器的時鐘撥到昨晚 22:05 聊幾句，再撥到今天早上 08:29 傳「早安」，看送出去的請求：
     · 昨晚那段前面標〔昨天 22:05〕、今天這段前面標〔今天 08:29〕，同一段裡不重複標
     · 標記一律在對方（user）那一側，不會變成 TA 自己說的話
     · 情境裡有說明這種標記、叫 TA 不要寫出來
     · TA 照抄了標記：畫面上看不到 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.TIME_SHOTS ? resolve(process.env.TIME_SHOTS) : mkdtempSync(join(tmpdir(), 'chat-time-'));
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
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900))); } };

const MOCK_HOST = 'llm.time.invalid';
const LLM = { calls: [], reply: '嗯，我在。' };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const str = (c) => typeof c === 'string' ? c : JSON.stringify(c);
const sse = (model, text) => 'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model, choices: [{ index: 0, delta: { content: text }, finish_reason: null }] }) + '\n\n' +
  'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) + '\n\ndata: [DONE]\n\n';
async function mockModel(ctx) {
  await ctx.route('**/' + MOCK_HOST + '/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (/\/models/.test(req.url())) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ object: 'list', data: [{ id: 'time-test', object: 'model' }] }) });
    if (!/\/chat\/completions/.test(req.url())) return route.fulfill({ status: 404, headers: cors, body: '{}' });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
    const msgs = body.messages || [], sys = msgs.filter((m) => m.role === 'system').map((m) => str(m.content)).join('\n');
    const json = !!body.response_format || /JSON/.test(sys.slice(0, 400));
    let text = json ? '{}' : '嗯。';
    if (!json && body.stream && /「小雪」/.test(sys)) { LLM.calls.push({ at: Date.now(), msgs, sys }); text = LLM.reply; }
    if (body.stream) return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', ...cors }, body: sse(body.model, text) });
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', ...cors }, body: JSON.stringify({ id: 'x', object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) });
  });
}
const frameOf = (p, name) => p.frames().find((f) => f.url().indexOf('/os/' + name) >= 0) || null;
async function waitFrame(p, name) { let fr = null; for (let i = 0; i < 150 && !fr; i++) { fr = frameOf(p, name); if (!fr) await sleep(100); } if (!fr) throw new Error('沒有打開 ' + name); return fr; }
const api = (p, path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, opt || null]);
const thread = (mf) => mf.evaluate(() => { const i = WOS.instance(); return (i.state.threads[i.state.who] || []).map((m) => ({ from: m.from, text: m.text || (m.voice && m.voice.tx) || '' })); });
async function waitThread(mf, fn, label) { for (let i = 0; i < 120; i++) { const t = await thread(mf); if (fn(t)) return t; await sleep(250); } ok(false, label + '（等太久）', (await thread(mf)).slice(-5)); return thread(mf); }
async function sendText(mf, t) {
  for (let k = 0; k < 3; k++) {
    await mf.fill('#draft', t); await mf.press('#draft', 'Enter');
    for (let i = 0; i < 12; i++) { if ((await thread(mf)).some((m) => m.from === 'me' && m.text === t)) return; await sleep(100); }
  }
  ok(false, '送不出去：' + t);
}
const lastCall = (said) => LLM.calls.filter((c) => c.msgs.some((m) => m.role === 'user' && str(m.content).indexOf(said) >= 0)).pop();
const pad = (n) => String(n).padStart(2, '0');

async function main() {
  const chromium = await loadPlaywright();
  const srv = await serve(), BASE = 'http://127.0.0.1:' + srv.address().port, br = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const now = new Date(), y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 22, 5, 0), m = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 8, 29, 0);
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-TW', serviceWorkers: 'block' });
    await ctx.clock.install({ time: y });
    await mockModel(ctx);
    const p = await ctx.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 240)));
    const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
    await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
    await p.goto(BASE + '/index.html?from=intro');
    await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 });
    await sleep(1200);
    const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'time-dummy', model: 'time-model', makeDefault: true } });
    ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);

    // 建角色、打開聊天（時間：昨晚 22:05）
    await p.evaluate(() => WarmthOS.nav('Create.html', {}));
    const fr = await waitFrame(p, 'Create.html'); await sleep(1200);
    if (!(await fr.$('[data-act="quick"]'))) { await fr.evaluate(() => { const C = window.YWCreate; C.S.edit = null; C.S.d = null; C.S.view = 'entry'; C.render(); }); await sleep(200); }
    await fr.click('[data-act="quick"]'); await sleep(300);
    await fr.fill('[data-f="name"]', '小雪'); await fr.fill('[data-f="age"]', '24');
    await fr.click('[data-act="next"]'); await sleep(250);
    await fr.fill('[data-f="intro"]', '冷淡但很照顧人的大學學姊。');
    await fr.click('[data-act="next"]'); await sleep(250);
    await fr.click('[data-act="next"]'); await sleep(250);
    await fr.fill('[data-f="opening"]', '今天下班好晚，你呢？');
    await fr.click('[data-act="create"]');
    await fr.waitForSelector('.cr-done', { timeout: 15000 }); await sleep(600);
    await fr.click('.cr-done [data-act="cset"]'); await fr.waitForSelector('.ce-set .ce-head', { timeout: 15000 });
    await fr.click('[data-act="cs-chat"]');
    const mf = await waitFrame(p, 'Main.dc.html'); await sleep(2000);
    await waitThread(mf, (t) => t.some((x) => x.from === 'npc' && /下班/.test(x.text)), '開場白出現');

    const scenario = await api(p, '/api/world-studio', {method:'PUT',body:{revision:0,budget:2048,books:[{enabled:true,entries:[
      {id:'wb-a',enabled:true,title:'季節',content:'十月初霜',keys:'感冒',scan:1},
      {id:'wb-b',enabled:true,title:'秘密',content:'絕密資料',character:'other',constant:true}
    ]}]}});
    ok(scenario.status===200,'準備角色隔離世界書');
    LLM.reply = '那你早點睡。';
    await sendText(mf, '我好像感冒了，好難受');
    await waitThread(mf, (t) => t.some((x) => x.from === 'npc' && /早點睡/.test(x.text)), 'TA 回了昨晚那句');
    const R0 = lastCall('我好像感冒了');
    const all0 = R0 ? R0.msgs.filter((x) => x.role !== 'system').map((x) => str(x.content)).join('\n') : '';
    ok(all0.includes('十月初霜') && !all0.includes('絕密資料') && !R0.sys.includes('十月初霜'),'世界書命中並排除其他角色，資料不進系統層',all0);
    ok(R0 && (all0.match(/〔/g) || []).length === 1 && all0.indexOf('〔今天 22:0') >= 0, '同一段對話只在開頭標一次時間（〔今天 22:0x〕）', all0.slice(0, 400));

    // 撥到今天早上 08:29
    await ctx.clock.setSystemTime(m);
    await sleep(800);
    LLM.reply = '〔今天 08:29〕早安，好點沒？';
    await sendText(mf, '早安');
    const t2 = await waitThread(mf, (t) => t.some((x) => x.from === 'npc' && /好點沒/.test(x.text)), 'TA 回了今天早上那句');
    const R1 = lastCall('早安');
    ok(!JSON.stringify(R1).includes('十月初霜'),'超過掃描範圍不注入');
    const ms = R1 ? R1.msgs.filter((x) => x.role !== 'system') : [];
    const joined = ms.map((x) => x.role + '｜' + str(x.content)).join('\n');
    const iY = joined.indexOf('〔昨天 22:0'), iCold = joined.indexOf('我好像感冒了'), iT = joined.indexOf('〔今天 08:29〕'), iMorning = joined.lastIndexOf('早安');
    ok(iY >= 0 && iY < iCold, '昨晚那段前面標〔昨天 22:0x〕', joined.slice(0, 500));
    ok(iT > iCold && iT < iMorning, '今天的「早安」前面標〔今天 08:29〕（在昨晚那段後面）', joined.slice(-400));
    ok((joined.match(/〔/g) || []).length === 2, '總共只有兩個標記（同一段不重複標）', (joined.match(/〔[^〕]*〕/g) || []));
    ok(ms.filter((x) => x.role === 'assistant').every((x) => !/〔/.test(str(x.content))), '標記都在對方（user）那一側，不在 TA 自己的話裡', ms.filter((x) => x.role === 'assistant').map((x) => str(x.content)));
    ok(R1 && /系統標的傳送時間/.test(R1.sys) && /不要寫出這種標記/.test(R1.sys), '情境裡說明了時間標記，也叫 TA 不要寫出來');
    // 隨機貼圖可能緊接在回覆之後，核對最後一則有文字或語音轉錄的回覆。
    const npcLast = t2.filter((x) => x.from === 'npc' && x.text).pop();
    ok(npcLast && !/〔/.test(npcLast.text) && /早安，好點沒/.test(npcLast.text), 'TA 照抄了標記：畫面上拿掉了', npcLast);
    const conv=await mf.evaluate(()=>{const inst=WOS.instance();return inst.__live.convOf[inst.state.who].id});
    const update=await api(p,'/api/conversations/'+conv,{method:'PUT',body:{settings:{contextSize:6}}});
    ok(update.status===200,'將聊天歷史視窗設為六則');
    const study=await api(p,'/api/world-studio');
    study.body.books[0].entries.push(
      {id:'long',enabled:true,title:'館藏',content:'館藏編號藍七',keys:'標本甲',scan:30},
      {id:'hidden',enabled:true,title:'撤回',content:'錯誤館藏乙',keys:'標本乙',scan:30}
    );
    await api(p,'/api/world-studio',{method:'PUT',body:study.body});
    await p.evaluate(conv=>{
      const db=YWVecMem._app().db, now=Date.now();
      const add=(i,text,meta)=>db.run('INSERT INTO messages(id,conversation_id,variant,sender,kind,content,meta,created_at) VALUES(?,?,0,?,?,?,?,?)',
        'world-long-'+i,conv,'user','text',text,JSON.stringify(meta),now-60000+i);
      add(0,'標本甲，原文只供本機檢索',{});add(1,'標本乙',{recalled:true});
      for(let i=2;i<16;i++)add(i,'借閱紀錄 '+i,{});
      for(const [id,caption] of [['visible-image','可見圖片說明'],['removed-image','已收回圖片內容甲']]){
        db.run('INSERT INTO messages(id,conversation_id,variant,sender,kind,content,meta,created_at) VALUES(?,?,0,?,?,?,?,?)',
          id,conv,'user','image','/uploads/'+id+'.png',JSON.stringify({caption,ocr:caption+'辨識文字'}),now-1000);
      }
    },conv);
    const recall=await api(p,'/api/messages/removed-image/recall',{body:{}});
    ok(recall.status===200,'透過訊息 API 撤回圖片');
    LLM.reply='我找到借閱卡了。';
    await sendText(mf,'請核對借閱卡');
    await waitThread(mf,t=>t.some(x=>x.from==='npc'&&/找到借閱卡/.test(x.text)),'長對話收到回覆');
    const long=lastCall('請核對借閱卡'), outgoing=JSON.stringify(long?.msgs||[]);
    ok(outgoing.includes('館藏編號藍七')&&!outgoing.includes('原文只供本機檢索'),'本機掃描超過六則，送出的聊天歷史仍受限');
    ok(!outgoing.includes('錯誤館藏乙'),'已撤回文字不觸發世界書');
    ok(outgoing.includes('可見圖片說明')&&outgoing.includes('撤回了一則訊息')&&!outgoing.includes('已收回圖片內容甲'),'模型能看到保留的圖片說明，撤回圖片只留下撤回提示');
    await p.screenshot({ path: join(SHOTS, 'chat.png') });
    ok(!errs.length, '沒有程式錯誤', errs);
  } finally { await br.close(); srv.close(); }
  console.log('\n截圖：' + SHOTS);
  console.log(`結果：${pass} 項通過，${fail} 項失敗` + (fail ? '\n  ' + failed.join('\n  ') : ''));
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
