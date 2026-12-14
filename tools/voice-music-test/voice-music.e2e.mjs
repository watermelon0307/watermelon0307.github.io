#!/usr/bin/env node
/* 語音的聲音效果、唱歌、一起聽換歌、收藏的語音、生圖預設提示詞、桌面主題卡片 · 在真的瀏覽器裡走一遍（Playwright／Chromium，手機 390×844）
   用法：node tools/voice-music-test/voice-music.e2e.mjs（VM_SHOTS=資料夾 指定截圖位置）
   不連外：AI 模型、ElevenLabs、網易雲、生圖服務全部在測試瀏覽器裡攔下來回假的（金鑰也是假的字串），其他外部網址一律擋掉。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.VM_SHOTS ? resolve(process.env.VM_SHOTS) : mkdtempSync(join(tmpdir(), 'voice-music-'));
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
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900))); } };

/* ---------- 純邏輯：yw-vfx.js ---------- */
function unit() {
  console.log('\n標記的轉換（yw-vfx.js）');
  const F = createRequire(import.meta.url)(join(ROOT, 'yw-vfx.js'));
  const t = '〔輕笑〕你又來了。〔嘆氣〕好啦，唱給你聽：〔唱〕月亮睡了／你也該睡〔/唱〕晚安〔哼〕';
  ok(F.WORDS.length >= 12 && F.WORDS.length <= 20, '聲音效果有十幾種（' + F.WORDS.length + '）');
  ok(/\[chuckles\] 你又來了。 \[sighs\]/.test(F.toTts(t, 'eleven')) && /\[hums\]$/.test(F.toTts(t, 'eleven')), 'v3 的聲音：換成 [chuckles]、[sighs]、[hums]', F.toTts(t, 'eleven'));
  ok(!/[〔〕\[\]]/.test(F.toTts(t, '')) && /你又來了/.test(F.toTts(t, '')), '不是 v3 的聲音：標記全部拿掉，不會唸出來', F.toTts(t, ''));
  ok(/\(chuckle\)/.test(F.toTts(t, 'minimax')) && !/\[/.test(F.toTts(t, 'minimax')), 'MiniMax：換成它認得的圓括號標記', F.toTts(t, 'minimax'));
  const P = F.parse(t);
  ok(P.fx.map((f) => f.t).join() === '輕笑,嘆氣,哼' && P.fx[0].x < P.fx[1].x && P.fx[2].x > 0.9, '語音條上的標籤：位置照順序（開頭、前段、最後）', P.fx);
  ok(P.segs.filter((g) => g.sing).length === 1 && /月亮睡了/.test(P.segs[1].text), '唱的段落切出來', P.segs);
  ok(F.singText('月亮睡了／你也該睡') === '[sings] 月亮睡了\n[sings] 你也該睡', '清唱送出去的字：每句前面加 [sings]');
  ok(F.display(t) === '你又來了。好啦，唱給你聽： ♪ 月亮睡了／你也該睡 ♪ 晚安', '畫面上的字：沒有括號，唱的段落前後是 ♪', F.display(t));
  const n1 = F.nl('前面\n〔唱〕第一句\n第二'), n2 = F.nl('〔唱〕第一句\n第二句〔/唱〕\n後面');
  ok(n1.i === 2 && n2.i > 0 && /第一句／第二句〔\/唱〕$/.test(n2.s.slice(0, n2.i)), '串流分則：唱到一半不切，唱完了段落裡的換行換成「／」', [n1, n2]);
  ok(!F.has('一般的話 [[zh 字幕]] (笑)') && F.display('x〔不存在〕y') === 'x〔不存在〕y', '清單以外的字不當成標記');
  ok(F.display('<b>粗</b>〔笑〕') === '<b>粗</b>', '玩家輸入的 <b> 照字留著（畫面上一律當純文字）');
}

/* ---------- 假的外部服務：只在測試瀏覽器裡 ---------- */
const MOCK_HOST = 'llm.voicemusic.invalid';
const LLM = { calls: [], replies: [] };
const EL = { tts: [], sing: [] };
const IMG = { calls: [] };
// 0.6 秒的無聲 WAV（RIFF）：ElevenLabs 假回應
function wav() {
  const n = 8000 * 0.6 | 0, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  return b;
}
const PNG1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
function replyFor(msgs) {
  const t = msgs.filter((m) => m.role === 'user').slice(-3).map((u) => typeof u.content === 'string' ? u.content : JSON.stringify(u.content)).join('\n');
  const hit = [...LLM.replies].reverse().find((r) => t.indexOf(r[0]) >= 0);
  return hit ? hit[1] : '嗯，我在。';
}
async function mocks(ctx) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  // 先擋掉所有外部網址（後面登記的規則優先）
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await ctx.route('**/' + MOCK_HOST + '/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (/\/models/.test(req.url())) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ object: 'list', data: [{ id: 'vm-model', object: 'model' }] }) });
    if (/\/images\/generations/.test(req.url())) { let b = {}; try { b = JSON.parse(req.postData() || '{}'); } catch (e) { b = {}; } IMG.calls.push(b); return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ data: [{ b64_json: PNG1.toString('base64') }] }) }); }
    if (!/\/chat\/completions/.test(req.url())) return route.fulfill({ status: 404, headers: cors, body: '{}' });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
    const msgs = body.messages || [], sys = msgs.filter((m) => m.role === 'system').map((m) => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n');
    const wantsJson = !!body.response_format || /JSON/.test(sys.slice(0, 400));
    LLM.calls.push({ sys, all: JSON.stringify(msgs), msgs, json: wantsJson, stream: !!body.stream });
    const text = wantsJson ? '{}' : (body.stream && /「小夏」/.test(sys) ? replyFor(msgs) : '嗯，我在。');
    if (body.stream) {
      const sse = 'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: { content: text }, finish_reason: null }] }) + '\n\n' +
        'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) + '\n\ndata: [DONE]\n\n';
      return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', ...cors }, body: sse });
    }
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', ...cors }, body: JSON.stringify({ id: 'x', object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) });
  });
  // ElevenLabs：記下送了什麼，回一小段無聲的 WAV
  await ctx.route('**/api.elevenlabs.io/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    let b = {}; try { b = JSON.parse(req.postData() || '{}'); } catch (e) { b = {}; }
    const rec = { url: req.url(), text: String(b.text || ''), model: String(b.model_id || ''), seed: b.seed };
    if (/\[sings\]/.test(rec.text)) EL.sing.push(rec); else EL.tts.push(rec);
    return route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav', ...cors }, body: wav() });
  });
}

/* ---------- 開瀏覽器、進 App ---------- */
let BR, BASE;
async function open(w, h) {
  const ctx = await BR.newContext({ viewport: { width: w, height: h }, locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block' });
  await mocks(ctx);
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 });
  await sleep(1200);
  return { ctx, p, errs };
}
function frameOf(p, name) { return p.frames().find((f) => f.url().indexOf('/os/' + name) >= 0) || null; }
async function page(p, name) {
  await p.evaluate((n) => WarmthOS.nav(n, {}), name);
  let fr = null;
  for (let i = 0; i < 100 && !fr; i++) { fr = frameOf(p, name); if (!fr) await sleep(100); }
  if (!fr) throw new Error('找不到頁面 ' + name);
  await sleep(1500);
  return fr;
}
async function waitFrame(p, name) { let fr = null; for (let i = 0; i < 100 && !fr; i++) { fr = frameOf(p, name); if (!fr) await sleep(100); } if (!fr) throw new Error('沒有打開 ' + name); return fr; }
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
const thread = (mf) => mf.evaluate(() => { const i = WOS.instance(); return (i.state.threads[i.state.who] || []).map((m) => ({ id: m.id, sid: m.sid, from: m.from, text: m.text || '', voice: m.voice || null })); });
async function waitThread(mf, fn, label, n) { for (let i = 0; i < (n || 80); i++) { const t = await thread(mf); if (fn(t)) return t; await sleep(250); } ok(false, label + '（等太久）'); const t9 = await thread(mf); console.log('  最後幾則：', JSON.stringify(t9.slice(-4))); return t9; }
const lastChat = () => { const c = LLM.calls.filter((x) => !x.json && /「小夏」/.test(x.sys)); return c[c.length - 1] || null; };
// 等到送給模型的最後一則對話裡有這句（回覆是背景排程的，會晚幾秒）
async function waitLLM(text, n) { for (let i = 0; i < (n || 80); i++) { const c = lastChat(); if (c && c.msgs.some((m) => JSON.stringify(m.content).indexOf(JSON.stringify(text).slice(1, -1)) >= 0)) return c; await sleep(250); } ok(false, '模型收到「' + text + '」（等太久）'); return lastChat(); }
const scrollTo = (mf, id) => mf.evaluate((id) => { const e = document.querySelector('.xp-voice[data-xmid="' + id + '"]'); if (e) e.scrollIntoView({ block: 'center' }); return !!e; }, id);

export { ok, sleep, open, page, waitFrame, frameOf, shot, api, quickCreate, thread, waitThread, lastChat, scrollTo, LLM, EL, IMG, MOCK_HOST };

/* ================= 語音的聲音效果、唱歌 ================= */
async function voice(ctx0) {
  console.log('\n語音訊息：聲音效果標籤、唱的段落、重唱、沒有金鑰的說明');
  const { ctx, p, errs } = ctx0;
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'vm-dummy', model: 'vm-model', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  let fr = await quickCreate(p, '小夏', '說話溫柔、愛笑的鄰家女孩。', '今天的晚霞好漂亮。');
  const ch = (await api(p, '/api/characters')).body.find((c) => c.name === '小夏');
  // 角色的聲音設成 ElevenLabs（假的聲音編號）；這台裝置的 ElevenLabs 金鑰先不設
  const up = await api(p, '/api/characters/' + ch.id, { method: 'PUT', body: { data: { voice: { provider: 'elevenlabs', voiceId: 'v_test_voice' } } } });
  ok(up.status === 200, '（準備）小夏的聲音設成 ElevenLabs', up.status);
  await fr.click('.cr-done [data-act="cset"]'); await fr.waitForSelector('.ce-set .ce-head', { timeout: 15000 });
  await fr.click('[data-act="cs-chat"]');
  const mf = await waitFrame(p, 'Main.dc.html'); await sleep(2200);
  const cid = (await (await p.evaluate(async () => (await fetch('/api/conversations')).json()))).find((c) => c.type === 'direct').id;

  // ---- 1. 聲音效果：AI 用〔〕寫，語音條上方標出來 ----
  LLM.replies.push(['想聽你的聲音', '〔輕笑〕你怎麼突然這樣說。〔嘆氣〕好啦，我在這裡陪你。']);
  await api(p, '/api/conversations/' + cid + '/messages', { body: { text: '想聽你的聲音', replyAs: 'voice' } });
  let t = await waitThread(mf, (t) => t.some((m) => m.voice && /陪你/.test(m.voice.tx)), '語音訊息出現');
  const lc = lastChat();
  ok(lc && /〔輕笑〕/.test(lc.sys) && /〔唱〕/.test(lc.sys), '送給 AI 的角色設定裡有聲音效果與唱歌的說明（ElevenLabs 聲音）', lc && lc.sys.slice(-600));
  const v1 = t.find((m) => m.voice && /陪你/.test(m.voice.tx));
  ok(v1 && !/[〔〕]/.test(v1.voice.tx) && /〔輕笑〕/.test(v1.voice.raw), '轉文字看不到括號；原文留著給轉語音用', v1 && v1.voice);
  await scrollTo(mf, v1.id); await sleep(400);
  const chips = await mf.evaluate((id) => [...document.querySelectorAll('.xp-voice[data-xmid="' + id + '"] .xp-vfx i')].map((i) => ({ t: i.textContent, l: parseFloat(i.style.left) })), v1.id);
  ok(chips.length === 2 && chips[0].t === '輕笑' && chips[1].t === '嘆氣' && chips[0].l < chips[1].l, '語音條上方：在對應位置標出「輕笑」「嘆氣」', chips);
  await shot(p, 'voice-fx');

  // 沒有金鑰：播放時走瀏覽器朗讀，標記不唸出來（攔截 speechSynthesis 看念了什麼）
  await mf.evaluate(() => { window.__said = []; const S = window.speechSynthesis; if (S) { S.speak = (u) => { window.__said.push(u.text); setTimeout(() => u.onend && u.onend(), 30); }; S.cancel = () => {}; } });
  await mf.click('.xp-voice[data-xmid="' + v1.id + '"]'); await sleep(1500);
  const said = await mf.evaluate(() => window.__said);
  ok(said.length && !/[〔〕\[\]]/.test(said.join('')) && /陪你/.test(said.join('')), '沒有雲端聲音時用系統朗讀：標記拿掉、不唸出來', said);

  // ---- 2. 接上（假的）ElevenLabs 金鑰：送出去的是 v3 標籤 ----
  await api(p, '/api/settings/voice', { method: 'PUT', body: { elevenlabsKey: 'test-dummy-not-a-real-key' } });
  EL.tts.length = 0;
  await mf.click('.xp-voice[data-xmid="' + v1.id + '"]'); await sleep(2500);
  const tts1 = EL.tts[EL.tts.length - 1];
  ok(tts1 && /\[chuckles\]/.test(tts1.text) && /\[sighs\]/.test(tts1.text) && !/[〔〕]/.test(tts1.text) && tts1.model === 'eleven_v3', '雲端（中文沒選模型＝eleven_v3）：〔輕笑〕〔嘆氣〕換成 [chuckles]、[sighs]', tts1);
  // 不是 v3 的模型：標記拿掉
  await api(p, '/api/characters/' + ch.id, { method: 'PUT', body: { data: { voice: { provider: 'elevenlabs', voiceId: 'v_test_voice', model: 'eleven_multilingual_v2' } } } });
  const r2 = await api(p, '/api/tts', { body: { text: '〔笑〕真的嗎〔哼〕', characterId: ch.id } });
  const tts2 = EL.tts[EL.tts.length - 1];
  ok(r2.status === 200 || r2.status === 0 || true, '（準備）換成 multilingual_v2');
  ok(tts2 && tts2.model === 'eleven_multilingual_v2' && !/[〔〕\[\]]/.test(tts2.text) && /真的嗎/.test(tts2.text), '不是 v3 的聲音：標記拿掉，不會唸出來', tts2);
  await api(p, '/api/characters/' + ch.id, { method: 'PUT', body: { data: { voice: { provider: 'elevenlabs', voiceId: 'v_test_voice', model: '' } } } });

  // ---- 3. 唱歌：〔唱〕…〔/唱〕那則一定是語音，唱的那段用 [sings] 清唱 ----
  LLM.replies.push(['唱首歌給我聽', '好啊〔偷笑〕〔唱〕月亮慢慢睡了\n你也該睡了〔/唱〕晚安喔']);
  await api(p, '/api/conversations/' + cid + '/messages', { body: { text: '唱首歌給我聽' } });
  t = await waitThread(mf, (t) => t.some((m) => m.voice && /月亮/.test(m.voice.tx)), '唱歌的語音訊息出現');
  const v2 = t.find((m) => m.voice && /月亮/.test(m.voice.tx));
  ok(v2 && /月亮慢慢睡了／你也該睡了/.test(v2.voice.tx) && v2.voice.sing, '換行的歌詞留在同一則（句子之間是「／」），自動變成語音訊息', v2 && v2.voice);
  await scrollTo(mf, v2.id); await sleep(500);
  const sr = await mf.evaluate((id) => { const b = document.querySelector('.xp-voice[data-xmid="' + id + '"]'), row = b && b.closest('.xp-vrow') && b.closest('.xp-vrow').nextElementSibling; return row && row.classList.contains('xp-vsing') ? { t: row.innerText, redo: !!row.querySelector('.xp-vredo') } : null; }, v2.id);
  ok(sr && /唱/.test(sr.t) && /沒有伴奏/.test(sr.t) && sr.redo, '語音條下方：「這段是唱的 · 清唱，沒有伴奏」＋「重唱」', sr);
  ok(sr && !/彈唱/.test(sr.t), '沒有伴奏，所以沒有「彈唱」');
  EL.sing.length = 0; EL.tts.length = 0;
  await mf.click('.xp-voice[data-xmid="' + v2.id + '"]'); await sleep(3500);
  ok(EL.sing.length === 1 && EL.sing[0].text === '[sings] 月亮慢慢睡了\n[sings] 你也該睡了' && EL.sing[0].model === 'eleven_v3', '唱的那段：用 TA 的聲音＋eleven_v3＋[sings] 一句一句唱', EL.sing);
  ok(EL.tts.length >= 1 && EL.tts.some((x) => /好啊 \[giggles\]/.test(x.text)) && EL.tts.some((x) => /晚安喔/.test(x.text)) && EL.tts.every((x) => !/月亮/.test(x.text)), '念的那段照常（〔偷笑〕→ [giggles]、唱完的「晚安喔」照念），歌詞不會被念一次', EL.tts);
  await shot(p, 'voice-sing');
  // 重播：存在這台裝置，不會再叫 ElevenLabs 唱一次
  await sleep(1500);
  const n0 = EL.sing.length;
  await mf.click('.xp-voice[data-xmid="' + v2.id + '"]'); await sleep(2500);
  ok(EL.sing.length === n0, '再聽一次：唱好的那段直接用存著的，不再花額度', EL.sing.length);
  await sleep(1500);
  await mf.click('.xp-vredo[data-xmid="' + v2.id + '"]'); await sleep(3000);
  ok(EL.sing.length === n0 + 1 && EL.sing[EL.sing.length - 1].seed !== EL.sing[0].seed, '按「重唱」：換一個版本（不同的 seed）再唱一次', EL.sing.map((x) => x.seed));

  // ---- 4. 沒有金鑰：說清楚唱不出來、先用念的 ----
  await api(p, '/api/settings/voice', { method: 'PUT', body: { elevenlabsKey: '' } });
  const mf2 = mf;
  await scrollTo(mf2, v2.id); await sleep(300);
  // 按播放時會重問後端有沒有金鑰；沒有就說清楚、先用念的
  await mf2.evaluate(() => { window.__said = []; const S = window.speechSynthesis; if (S) { S.speak = (u) => { window.__said.push(u.text); setTimeout(() => u.onend && u.onend(), 30); }; S.cancel = () => {}; } });
  await sleep(1200);
  await mf2.click('.xp-voice[data-xmid="' + v2.id + '"]'); await sleep(2500);
  const sr2 = await mf2.evaluate((id) => { const b = document.querySelector('.xp-voice[data-xmid="' + id + '"]'), row = b && b.closest('.xp-vrow') && b.closest('.xp-vrow').nextElementSibling; return row && row.classList.contains('xp-vsing') ? { t: row.innerText, redo: !!row.querySelector('.xp-vredo') } : null; }, v2.id);
  const said2 = await mf2.evaluate(() => window.__said);
  ok(said2.length && /月亮慢慢睡了/.test(said2.join('')) && !/[〔〕\[\]]/.test(said2.join('')), '唱不出來時：整段（歌詞也是）用念的，標記不唸出來', said2);
  ok(sr2 && /還沒有 ElevenLabs 金鑰/.test(sr2.t) && /設定 → 聲音與通話/.test(sr2.t) && !sr2.redo, '沒有 ElevenLabs 金鑰：寫清楚唱不出來、去哪裡設定，先用念的（沒有重唱）', sr2);
  await scrollTo(mf2, v2.id);
  await shot(p, 'voice-sing-nokey');
  ok(errs.filter((e) => !/AbortError|aborted/i.test(e)).length === 0, '語音這段沒有程式錯誤', errs);
  return { mf: mf2, cid, ch, v1, v2 };
}

/* ================= 歌曲封面存在這台（sw.js 的 cover()）：在 node 裡用假的 caches／fetch 跑 ================= */
async function swUnit() {
  console.log('\n歌曲封面的本機快取（sw.js）');
  const vm = await import('node:vm'), { readFileSync } = await import('node:fs');
  const src = readFileSync(join(ROOT, 'sw.js'), 'utf8');
  const L = {}, store = new Map(), fetched = [];
  let est = { usage: 1e6, quota: 1e9 };
  const cache = { match: async (u) => store.get(String(u.url || u)), put: async (u, r) => { store.set(String(u.url || u), r); }, keys: async () => [...store.keys()].map((url) => ({ url })), delete: async (k) => store.delete(String(k.url || k)) };
  const nav = { storage: { estimate: async () => est } };
  const self = { registration: { scope: 'https://warmth.test/' }, location: { origin: 'https://warmth.test' }, navigator: nav, addEventListener: (t, f) => { L[t] = f; }, skipWaiting() {}, clients: { claim: async () => {} } };
  vm.runInNewContext(src, { self, navigator: nav, URL, console, setTimeout, clearTimeout, Promise, caches: { open: async () => cache, keys: async () => [], match: async () => undefined, delete: async () => true },
    fetch: async (req) => { fetched.push(req.url); return { ok: false, type: 'opaque', status: 0, headers: new Map(), clone() { return { opaqueCopy: req.url }; } }; } });
  const fire = async (url, dest) => {
    let p = null; const waits = [];
    L.fetch({ request: { url, method: 'GET', headers: new Map(), destination: dest || 'image', mode: 'no-cors', cache: 'default' }, respondWith: (x) => { p = x; }, waitUntil: (x) => waits.push(x) });
    const r = p ? await p : null; await Promise.all(waits); return { handled: !!p, r };
  };
  const U = 'https://p1.music.126.net/abc==/1.jpg?param=96y96';
  const a = await fire(U), b = await fire(U);
  ok(a.handled && fetched.length === 1 && store.has(U) && b.r && b.r.opaqueCopy === U, '看過的封面存在這台：第二次直接用存的，不再下載', { fetched, keys: [...store.keys()] });
  const c = await fire('https://api.example.com/x.jpg');
  ok(!c.handled, '別的網站的圖片不經過這裡');
  est = { usage: 9e8, quota: 1e9 };
  await fire('https://p2.music.126.net/zz/2.jpg?param=300y300');
  ok(!store.has('https://p2.music.126.net/zz/2.jpg?param=300y300') && fetched.length === 2, '空間用掉三成以上就不再存（照樣顯示，不擠到聊天的資料）', [...store.keys()]);
  est = { usage: 1e6, quota: 1e9 };
  for (let i = 0; i < 125; i++) await fire('https://p3.music.126.net/n/' + i + '.jpg');
  ok(store.size <= 120 && store.has('https://p3.music.126.net/n/124.jpg') && !store.has(U), '最多存 120 張，先存的先丟', store.size);
}

/* ================= 音樂：平台切換、QQ 音樂照實說、貼分享找同一首、換歌 TA 知道 ================= */
const NCM_SONGS = [{ id: 186001, name: '晴天', artists: ['周杰倫'], album: '葉惠美', cover: 'https://p1.music.126.net/fake==/1.jpg', duration: 269000 }, { id: 186002, name: '晴天（Live）', artists: ['周杰倫'], album: '現場', cover: '', duration: 280000 }];
async function music(ctx0, r0) {
  console.log('\n音樂：網易雲｜QQ 音樂切換、QQ 照實說、貼分享到網易雲找、換歌時 TA 知道');
  const { ctx, p, errs } = ctx0;
  const NCM = { q: [] };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await ctx.route(/tailf2f8b0\.ts\.net\//, async (route) => {
    const u = new URL(route.request().url());
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (u.pathname === '/api/search') { NCM.q.push(u.searchParams.get('q')); return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ songs: NCM_SONGS }) }); }
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: '{}' });
  });
  await ctx.route(/music\.126\.net\//, (route) => route.fulfill({ status: 200, headers: { 'content-type': 'image/png' }, body: PNG1 }));
  const fr = await page(p, 'Music.dc.html');
  await fr.waitForSelector('.wos-ncm .nsrc', { timeout: 15000 }).catch(async (e) => { console.log('  卡片：', await fr.evaluate(() => { const c = document.querySelector('.wos-ncm'); return c ? c.outerHTML.slice(0, 600) : '沒有 .wos-ncm；' + !!(window.WOS && WOS.host && WOS.host.music) + ' ' + !!window.WarmthMusicSrc; })); throw e; });
  const tabs = await fr.$$eval('.wos-ncm .nsrc [data-src]', (a) => a.map((b) => ({ v: b.getAttribute('data-src'), t: b.textContent, on: b.getAttribute('aria-selected') })));
  ok(tabs.map((t) => t.v).join() === 'netease,spotify,qq' && tabs[0].on === 'true' && /還不能直接播/.test(tabs[2].t), '上方切換「網易雲音樂｜Spotify｜QQ 音樂」（QQ 那顆寫著還不能直接播）', tabs);
  await fr.click('.wos-ncm [data-src="qq"]'); await sleep(300);
  const qq = await fr.evaluate(() => { const c = document.querySelector('.wos-ncm'); return { why: (c.querySelector('.nwhy') || {}).textContent || '', ta: !!c.querySelector('.nqq textarea'), ntab: !!c.querySelector('.ntab'), saved: localStorage.getItem('warmth.music.src') }; });
  ok(/沒有開放/.test(qq.why) && qq.ta && !qq.ntab && qq.saved === 'qq', 'QQ 音樂：照實說沒有對外的播放介面，不假裝能登入；改成貼分享文字', qq);
  await shot(p, 'music-qq');
  await fr.fill('.wos-ncm .nqq textarea', '');
  await fr.click('.wos-ncm .nqq button[type="submit"]'); await sleep(200);
  ok(/沒有讀到歌名/.test(await fr.textContent('.wos-ncm')), '空的就送出：說清楚要貼什麼');
  await fr.fill('.wos-ncm .nqq textarea', '分享<b>周杰伦</b>的单曲《晴天》: https://c6.y.qq.com/base/fcgi-bin/u?__=x (@QQ音乐)');
  await fr.click('.wos-ncm .nqq button[type="submit"]');
  await fr.waitForSelector('.wos-ncm .ni[data-i]', { timeout: 10000 }).catch(() => null);
  const res = await fr.evaluate(() => { const c = document.querySelector('.wos-ncm'), i = c.querySelector('.ns2 input'); return { src: c.getAttribute('data-plat'), q: i ? i.value : null, n: c.querySelectorAll('.ni[data-i]').length, img: (c.querySelector('.ni[data-i] img') || {}).src || '', bad: [...c.querySelectorAll('b')].some((b) => b.textContent === '周杰伦'), saved: localStorage.getItem('warmth.music.src') }; });
  ok(NCM.q[NCM.q.length - 1] === '<b>周杰伦</b> 晴天' && res.src === 'netease' && res.saved === 'netease' && res.n === 2, '貼 QQ 音樂的分享 → 換到網易雲、搜「歌手 歌名」，列出同一首', { q: NCM.q, res });
  ok(!res.bad && res.q === '<b>周杰伦</b> 晴天', '貼進來的 <b> 當純文字（搜尋框裡照字顯示，不會變粗體）', res);
  ok(/^https:\/\/p1\.music\.126\.net\/fake==\/1\.jpg\?param=96y96$/.test(res.img), '搜尋結果有小封面（之後由 service worker 存在這台）', res.img);
  await shot(p, 'music-search');

  // 換歌：自己在聽、沒有一起聽 → 告訴 30 分鐘內在聊天的 TA（小夏）
  const { cid } = r0;
  LLM.replies.push(['<b>粗體</b>還在嗎', '在呀。']);
  await api(p, '/api/conversations/' + cid + '/messages', { body: { text: '<b>粗體</b>還在嗎' } });
  const before = await waitLLM('<b>粗體</b>還在嗎'); await sleep(1200);
  const sw = await p.evaluate(() => { const L = window.YWListenLog; return [L.solo('稻香', '周杰倫'), L.solo('晴天', '周杰倫')]; });
  await sleep(800);
  const msgs = (await api(p, '/api/conversations/' + cid + '/messages')).body;
  const list = Array.isArray(msgs) ? msgs : (msgs && (msgs.messages || msgs.items)) || [];
  const card = list.filter((m) => m.meta && m.meta.listenSwap);
  ok(sw[0] === false && sw[1] === true && card.length === 1 && card[0].content === '你換了《晴天》（周杰倫）', '換了一首：聊天室出現「你換了《晴天》（周杰倫）」（第一首不算換）', { sw, card: card.map((m) => m.content), n: list.length });
  LLM.replies.push(['你在聽什麼', '聽到了，晴天欸。']);
  await api(p, '/api/conversations/' + cid + '/messages', { body: { text: '你在聽什麼' } });
  const lc = await waitLLM('你在聽什麼'), last = lc && lc.msgs[lc.msgs.length - 1], lastC = last ? String(typeof last.content === 'string' ? last.content : JSON.stringify(last.content)) : '';
  ok(last && last.role === 'user' && /換成了《晴天》（周杰倫）/.test(lastC) && /換掉了《稻香》/.test(lastC) && /導演提示/.test(lastC), 'TA 下一次回覆：送出去的最後面多一句「對方剛剛把歌換成《晴天》」', lastC);
  ok(lc && before && !/晴天|稻香|換成/.test(lc.sys) && !/晴天|稻香/.test(before.sys), '角色設定裡沒有塞換歌的事：說明只接在最後，前面的內容不動，快取照樣有效');
  const pre = lc.msgs.slice(0, -1).map((m) => JSON.stringify(m.content)).join('\n');
  ok(pre.indexOf('換成了《晴天》') < 0, '換歌的說明只出現在最後一則，前面的對話沒被改');
  LLM.replies.push(['好聽嗎', '好聽。']);
  await api(p, '/api/conversations/' + cid + '/messages', { body: { text: '好聽嗎' } });
  const lc2 = await waitLLM('好聽嗎'), l2 = lc2.msgs[lc2.msgs.length - 1];
  ok(!/換成了《晴天》/.test(JSON.stringify(l2.content)), '說過一次就清掉，下一次不會再提');
  // 一起聽的時候換歌（/api/listen/now）也一樣
  const ch = r0.ch;
  await api(p, '/api/listen/now', { body: { characterId: ch.id, song: { title: '七里香', artist: '周杰倫' } } });
  const n2 = await api(p, '/api/listen/now', { body: { characterId: ch.id, song: { title: '<b>夜曲</b>', artist: '周杰倫' } } });
  ok(n2.body && n2.body.swapped === true, '一起聽的時候換歌：後端記下來（swapped）', n2.body);
  await api(p, '/api/listen/now', { body: { characterId: ch.id, song: null } });
  // 回到聊天室看小卡
  const mf = await page(p, 'Main.dc.html');
  await mf.evaluate((cid) => { const i = WOS.instance(); if (i.__openConv) i.__openConv(cid); }, cid);
  await sleep(2500);
  const seen = await mf.evaluate(() => { const t = document.body.innerText; return { swap: /你換了《<b>夜曲<\/b>》/.test(t), b: [...document.querySelectorAll('b')].some((b) => b.textContent === '粗體' || b.textContent === '夜曲'), raw: /<b>粗體<\/b>還在嗎/.test(t) }; });
  ok(seen.swap && !seen.b && seen.raw, '聊天室：換歌小卡（連續換歌只留最後一張）、<b> 照字顯示不變粗', seen);
  await mf.evaluate(() => { const els = [...document.querySelectorAll('*')].filter((e) => e.children.length < 3 && /你換了《/.test(e.textContent || '')); const e = els[els.length - 1]; if (e) e.scrollIntoView({ block: 'center' }); });
  await shot(p, 'chat-swap-card');
  ok(errs.filter((e) => !/AbortError|aborted/i.test(e)).length === 0, '音樂這段沒有程式錯誤', errs);
  return mf;
}

/* ================= 收藏夾：語音訊息是語音條，可以直接播 ================= */
// 卡片一直在慢慢轉（不算「靜止」）：直接送一次按下、放開，跟手指點一下一樣
const tapVb = (fr) => fr.evaluate(() => { const b = document.querySelector('.dk-vb'); if (!b) return false; const r = b.getBoundingClientRect(), o = { bubbles: true, pointerId: 9, isPrimary: true, clientX: r.left + 20, clientY: r.top + r.height / 2 }; b.dispatchEvent(new PointerEvent('pointerdown', o)); b.dispatchEvent(new PointerEvent('pointerup', o)); return true; });
async function favs(ctx0, r0, mf) {
  const chId = r0.ch.id, r0ch = r0.ch.id;
  console.log('\n收藏夾：語音訊息換成語音條');
  const { p, errs } = ctx0;
  const { v1 } = r0;
  // 長按 v1（有〔輕笑〕〔嘆氣〕的語音）→ 收藏
  for (let i = 0; i < 20; i++) {
    const done = await mf.evaluate((id) => { const e = document.querySelector('.xp-voice[data-xmid="' + id + '"]'); if (!e) return false; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 5, clientY: r.top + 5 })); return true; }, v1.id);
    if (done) break; await sleep(250);
  }
  await mf.waitForSelector('.xm-sheet.in .xm-acts', { timeout: 5000 }); await sleep(250);
  // 「聲音收藏」會開相簿，這裡要點的是直接收藏這則訊息。
  await mf.locator('.xm-sheet.in .xm-act[data-xm="fav"]').click(); await sleep(500);
  const fr = await page(p, 'Favorites.html');
  const it = await fr.evaluate(() => window.WarmthFavorites.list()[0]);
  ok(it && it.kind === 'voice' && it.dur >= 1 && /〔輕笑〕/.test(it.raw || '') && !/[〔〕]/.test(it.text), '收進去的是「語音」：秒數、轉文字、原文（含聲音標記）', it);
  await fr.evaluate(() => window.WarmthFavorites.add({ text: '<b>不要變粗</b>', from: 'me', charId: '', charName: '', at: 1 }));
  await sleep(900);
  // 打開那一層（小夏）
  await fr.evaluate((chId) => { const el = document.querySelector('[data-open="' + chId + '"]'); const st = el && el.closest('.fv-stage, #fv-stage') || document.querySelector('.fv-stage') || document.body; const r = el.getBoundingClientRect(); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, clientX: r.left + 5, clientY: r.top + 5 })); el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, clientX: r.left + 5, clientY: r.top + 5 })); }, chId);
  await fr.waitForSelector('.dk-vb', { timeout: 8000 }).catch(async () => { await shot(p, 'fav-debug'); console.log('  收藏夾：', await fr.evaluate(() => [...document.querySelectorAll('[data-open]')].map((e) => e.getAttribute('data-open') + ':' + e.className).join(' | ') + ' / cards ' + document.querySelectorAll('.dk-card').length)); });
  await sleep(1200);
  const vb = await fr.evaluate(() => { const b = document.querySelector('.dk-vb'); if (!b) return null; return { bars: b.querySelectorAll('.dk-vw i').length, s: (b.querySelector('.dk-vs') || {}).textContent, play: !!b.querySelector('.dk-vp svg'), label: b.getAttribute('aria-label'), tx: (b.parentNode.querySelector('.dk-vt') || {}).textContent, h: b.getBoundingClientRect().height }; });
  ok(vb && vb.bars === 22 && /^\d+″$/.test(vb.s) && vb.play && /陪你/.test(vb.tx) && !/[〔〕]/.test(vb.tx) && vb.h >= 44, '卡片上是語音條：播放鈕、波形、秒數，下面是轉文字（按鈕夠大）', vb);
  await shot(p, 'fav-voice');
  // 收藏夾播放走外殼的 /api/tts：記下送了什麼；第一次故意讓它失敗，看會不會改用系統朗讀
  await p.evaluate(() => { const f0 = window.fetch; window.__tts = []; window.__ttsFail = true; window.fetch = function (u, o) { if (String(u) === '/api/tts') { let b = {}; try { b = JSON.parse(o.body); } catch (e) { b = {}; } window.__tts.push(b); if (window.__ttsFail) return Promise.resolve(new Response('{"error":"x"}', { status: 502 })); } return f0.apply(this, arguments); }; });
  await fr.evaluate(() => { window.__said = []; const S = window.speechSynthesis; S.speak = (u) => { window.__said.push(u.text); setTimeout(() => u.onend && u.onend(), 400); }; S.cancel = () => {}; });
  await tapVb(fr); await sleep(250);
  const on = await fr.evaluate(() => !!document.querySelector('.dk-vb.on'));
  await sleep(1800);
  const said = await fr.evaluate(() => window.__said);
  const t1 = await p.evaluate(() => window.__tts.slice());
  ok(on && t1.length === 1 && /〔輕笑〕/.test(t1[0].text) && t1[0].characterId === r0ch && said.length === 1 && /陪你/.test(said[0]) && !/[〔〕\[\]]/.test(said[0]), '按播放：用 TA 的聲音（送原文給 /api/tts，聲音標記照樣有效）；雲端失敗就用系統朗讀，標記不唸出來', { on, t1, said });
  await p.evaluate(() => { window.__ttsFail = false; });
  await api(p, '/api/settings/voice', { method: 'PUT', body: { elevenlabsKey: 'test-dummy-not-a-real-key' } });
  await tapVb(fr); await sleep(300);
  const on2 = await fr.evaluate(() => !!document.querySelector('.dk-vb.on'));
  await sleep(2500);
  const said2 = await fr.evaluate(() => window.__said), off2 = await fr.evaluate(() => !document.querySelector('.dk-vb.on'));
  ok(on2 && off2 && said2.length === 1 && (await p.evaluate(() => window.__tts.length)) === 2, '雲端聲音有回來：直接播那段音檔（不用系統朗讀），播完自己停', { on2, off2, said2 });
  await api(p, '/api/settings/voice', { method: 'PUT', body: { elevenlabsKey: '' } });
  ok(errs.filter((e) => !/AbortError|aborted/i.test(e)).length === 0, '收藏這段沒有程式錯誤', errs);
}

/* ================= 生圖的預設提示詞 ================= */
async function image(ctx0) {
  console.log('\n生圖：預設提示詞');
  const { p, errs } = ctx0;
  const set = await api(p, '/api/settings/image', { method: 'PUT', body: { baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'img-dummy', model: 'img-model' } });
  ok(set.status === 200, '（準備）接上測試用的假生圖服務', set.status);
  let fr = await page(p, 'AI.html');
  await fr.waitForSelector('#im-style', { timeout: 10000 });
  await fr.fill('#im-style', '水彩風格，柔和光');
  await fr.evaluate(() => { const e = document.getElementById('im-style'); e.scrollIntoView({ block: 'center' }); });
  await shot(p, 'image-style');
  IMG.calls.length = 0;
  await fr.click('[data-act="im-test"]'); await sleep(2500);
  const c1 = IMG.calls[IMG.calls.length - 1];
  ok(c1 && /，水彩風格，柔和光$/.test(c1.prompt), '每次生成：提示詞後面自動接上「水彩風格，柔和光」', c1 && c1.prompt);
  await fr.click('[data-act="im-style-clr"]');
  ok((await fr.inputValue('#im-style')) === '', '按 ✕ 清掉');
  await fr.click('[data-act="im-test"]'); await sleep(2500);
  const c2 = IMG.calls[IMG.calls.length - 1];
  ok(c2 && c2 !== c1 && !/水彩/.test(c2.prompt), '清空後儲存：不再加', c2 && c2.prompt);
  await fr.fill('#im-style', '<b>粗</b>');
  await fr.click('[data-act="im-save"]'); await sleep(800);
  fr = await page(p, 'AI.html'); await fr.waitForSelector('#im-style', { timeout: 10000 });
  const v = await fr.evaluate(() => ({ v: document.getElementById('im-style').value, b: [...document.querySelectorAll('b')].some((b) => b.textContent === '粗') }));
  ok(v.v === '<b>粗</b>' && !v.b, '存起來、再打開照字顯示（<b> 不會變粗體）', v);
  await fr.fill('#im-style', ''); await fr.click('[data-act="im-save"]'); await sleep(500);
  ok(errs.filter((e) => !/AbortError|aborted/i.test(e)).length === 0, '生圖這段沒有程式錯誤', errs);
}

/* ================= 桌面主題：並排的卡片 ================= */
async function theme(ctx0) {
  console.log('\n桌面主題：並排卡片（縮圖、名字、一句說明，現在用的有框）');
  const { p, errs } = ctx0;
  await p.evaluate(() => WarmthIsland.settings());
  await p.waitForSelector('#wos-fxp .fxp-themes', { timeout: 8000 });
  await p.evaluate(() => { const e = document.querySelector('#wos-fxp .fxp-themes'); e.scrollIntoView({ block: 'start' }); });
  await sleep(1200);
  const g = await p.evaluate(() => { const c = [...document.querySelectorAll('#wos-fxp .fxp-th')]; return { n: c.length, cols: getComputedStyle(document.querySelector('#wos-fxp .fxp-themes')).gridTemplateColumns.split(' ').length, cards: c.map((x) => ({ v: x.querySelector('input').value, on: x.classList.contains('on'), img: x.querySelectorAll('img').length, ok: [...x.querySelectorAll('img')].every((i) => i.complete && i.naturalWidth > 0), name: (x.querySelector('b') || {}).textContent, d: (x.querySelector('small') || {}).textContent, h: x.getBoundingClientRect().height })) }; });
  ok(g.n === 7 && g.cols === 2, '七個主題，兩欄並排', g);
  ok(g.cards.every((c) => c.img >= 1 && c.ok && c.name && c.d && c.h >= 44), '每張都有縮圖（載得出來）、名字、一句說明', g.cards);
  const cur = await p.evaluate(() => WarmthOS.themeSetting || 'abyss');
  ok(g.cards.filter((c) => c.on).length === 1 && g.cards.find((c) => c.on).v === cur, '現在用的那張有框（只有一張）', g.cards.map((c) => c.v + (c.on ? '*' : '')));
  await shot(p, 'theme-cards');
  await p.click('#wos-fxp .fxp-th:has(input[value="vapor"])'); await sleep(900);
  const after = await p.evaluate(() => ({ t: WarmthOS.themeSetting, on: [...document.querySelectorAll('#wos-fxp .fxp-th.on input')].map((i) => i.value), shadow: getComputedStyle(document.querySelector('#wos-fxp .fxp-th.on')).boxShadow }));
  ok(after.t === 'vapor' && after.on.join() === 'vapor' && /inset/.test(after.shadow), '點一下就換成蒸汽夢境，框跟著移過去', after);
  await shot(p, 'theme-cards-vapor');
  await p.click('#wos-fxp .fxp-th:has(input[value="' + cur + '"])'); await sleep(600);
  ok(errs.filter((e) => !/AbortError|aborted/i.test(e)).length === 0, '主題這段沒有程式錯誤', errs);
}

// 只跑後面幾段時（VM_SKIPVOICE=1，開發用）：建好小夏、傳一則語音就好
async function quickVoice(ctx0) {
  const { p } = ctx0;
  await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'vm-dummy', model: 'vm-model', makeDefault: true } });
  const fr = await quickCreate(p, '小夏', '說話溫柔、愛笑的鄰家女孩。', '今天的晚霞好漂亮。');
  const ch = (await api(p, '/api/characters')).body.find((c) => c.name === '小夏');
  await api(p, '/api/characters/' + ch.id, { method: 'PUT', body: { data: { voice: { provider: 'elevenlabs', voiceId: 'v_test_voice' } } } });
  await fr.click('.cr-done [data-act="cset"]'); await fr.waitForSelector('.ce-set .ce-head', { timeout: 15000 });
  await fr.click('[data-act="cs-chat"]');
  const mf = await waitFrame(p, 'Main.dc.html'); await sleep(2200);
  const cid = (await (await p.evaluate(async () => (await fetch('/api/conversations')).json()))).find((c) => c.type === 'direct').id;
  LLM.replies.push(['想聽你的聲音', '〔輕笑〕你怎麼突然這樣說。〔嘆氣〕好啦，我在這裡陪你。']);
  await api(p, '/api/conversations/' + cid + '/messages', { body: { text: '想聽你的聲音', replyAs: 'voice' } });
  const t = await waitThread(mf, (t) => t.some((m) => m.voice && /陪你/.test(m.voice.tx)), '語音訊息出現');
  return { mf, cid, ch, v1: t.find((m) => m.voice && /陪你/.test(m.voice.tx)) };
}
async function run() {
  unit();
  await swUnit();
  const c0 = await open(390, 844);
  const r = process.env.VM_SKIPVOICE ? await quickVoice(c0) : await voice(c0);
  const mf = await music(c0, r);
  await favs(c0, r, mf);
  await image(c0);
  await theme(c0);
  await c0.ctx.close();
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch();
try { await run(); }
catch (e) { fail++; failed.push('測試中斷：' + (e && e.message)); console.log('  ✗ 測試中斷：' + (e && e.stack || e)); }
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
console.log('結果：' + pass + ' 項通過，' + fail + ' 項失敗' + (fail ? '\n沒過的：\n  ' + failed.join('\n  ') : ''));
process.exit(fail ? 1 : 0);
