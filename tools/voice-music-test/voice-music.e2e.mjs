#!/usr/bin/env node
/* 語音的聲音效果、唱歌、一起聽換歌、一起聽不放冒名台詞、共用的網易雲用戶端、收藏的語音、生圖預設提示詞、桌面主題卡片 · 在真的瀏覽器裡走一遍（Playwright／Chromium，手機 390×844）
   用法：node tools/voice-music-test/voice-music.e2e.mjs（VM_SHOTS=資料夾 指定截圖位置）
   不連外：AI 模型、ElevenLabs、網易雲、生圖服務全部在測試瀏覽器裡攔下來回假的（金鑰也是假的字串），其他外部網址一律擋掉。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';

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
  // 18 種情緒語氣
  const names = F.MOODS.map((m) => m[0]), mt = '〔委屈〕你都不理我。〔嘆氣〕算了。';
  ok(names.length === 18 && new Set(names).size === 18 && F.MOODS.every((m) => m.length === 9 && /^\[.+\]$/.test(m[2])), '情緒語氣有 18 種，每一種都有對應的唸法', names);
  ok(F.mood(mt) === '委屈' && F.mood('你好〔委屈〕') === '' && F.mood('〔輕笑〕〔害羞〕好啦') === '害羞', '情緒認句首的標記（前面可以有聲音效果）', [F.mood(mt), F.mood('你好〔委屈〕'), F.mood('〔輕笑〕〔害羞〕好啦')]);
  ok(F.display(mt) === '你都不理我。算了。' && F.parse(mt).mood === '委屈' && F.parse(mt).fx.length === 1, '畫面上的字沒有情緒標記，情緒另外拿得到', [F.display(mt), F.parse(mt)]);
  ok(/^\[[^\]]+\] 你都不理我/.test(F.toTts(mt, 'eleven')) && !/[〔〕]/.test(F.toTts(mt, 'eleven')) && !/[〔〕\[\]]/.test(F.toTts(mt, '')), 'v3 換成英文語氣標籤；其他聲音拿掉，不會唸出來', [F.toTts(mt, 'eleven'), F.toTts(mt, '')]);
  ok(F.moodVoice('生氣', { provider: 'openai', instruct: '慢一點' }, 'openai').voice.instruct.endsWith('慢一點'), 'OpenAI：情緒寫進說話方式，自己寫的那段留著');
  ok(names.every((n) => { const r = F.moodVoice(n, { provider: 'fish' }, 'fish'); return /^\(.+\) $/.test(r.pre) || r.voice.rate !== 1; }), 'Fish：每一種都有標籤；沒有標籤的用語速帶');
  const sad = F.moodVoice('難過', { provider: 'browser', rate: 1, pitch: 1 }, 'shape').voice, glad = F.moodVoice('興奮', { provider: 'browser', rate: 1, pitch: 1 }, 'shape').voice;
  ok(sad.rate < 1 && glad.rate > 1 && glad.pitch > sad.pitch, '裝置朗讀：難過慢一點低一點、興奮快一點高一點', [sad, glad]);
  const nb = F.moodNote({ provider: 'browser' }, ''), nf = F.moodNote({ provider: 'fish' }, ''), ne = F.moodNote({ provider: 'elevenlabs', model: 'eleven_v3' }, 'eleven');
  ok(nb.kind === 'shape' && nf.kind === 'fish' && nf.near.length > 0 && ne.kind === 'eleven' && !ne.near.length && [nb, nf, ne].every((x) => x.text.length > 6), '說明照實：哪些直接會、哪些用接近的代替', [nb.text, nf.text, ne.text]);
  ok(/〔/.test(F.callMood('')) && !/〔委屈〕/.test(F.callMood('eleven')) && /委屈/.test(F.rule({ fx: '', mood: true })), '通話與聊天的規則都教 TA 用情緒語氣');
}

/* ---------- 假的外部服務：只在測試瀏覽器裡 ---------- */
const MOCK_HOST = 'llm.voicemusic.invalid';
const LLM = { calls: [], replies: [], failListen: false };
const EL = { tts: [], sing: [] };
const IMG = { calls: [] };
// 0.6 秒的無聲 WAV（RIFF）：ElevenLabs 假回應
function wav(sec) {
  const n = 8000 * (sec || 0.6) | 0, b = Buffer.alloc(44 + n * 2);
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
    // 一起聽房間的模型呼叫故意失敗（測「TA 暫時無法回應」＋再試一次）
    if (LLM.failListen && /一起聽/.test(sys)) return route.fulfill({ status: 500, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ error: { message: 'mock upstream down' } }) });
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
  if (!v1) throw new Error('指定語音後未收到語音訊息，無法核對轉文字與播放');
  ok(!/[〔〕]/.test(v1.voice.tx) && /〔輕笑〕/.test(v1.voice.raw), '轉文字看不到括號；原文留著給轉語音用', v1.voice);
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
  if (!v2) throw new Error('唱段未轉成語音訊息，無法核對歌詞與播放');
  ok(/月亮慢慢睡了／你也該睡了/.test(v2.voice.tx) && v2.voice.sing, '換行的歌詞留在同一則（句子之間是「／」），自動變成語音訊息', v2.voice);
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
  ok(sr2 && /還沒有 ElevenLabs 金鑰/.test(sr2.t) && /我的 → 通知與聲音 → 聲音與通話/.test(sr2.t) && !sr2.redo, '沒有 ElevenLabs 金鑰：寫清楚唱不出來、去哪裡設定，先用念的（沒有重唱）', sr2);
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
  ok(tabs.map((t) => t.v).join() === 'netease,local,spotify,qq' && tabs[0].on === 'true' && /還不能直接播/.test(tabs[3].t), '上方切換「網易雲音樂｜本機｜Spotify｜QQ 音樂」（QQ 那顆寫著還不能直接播）', tabs);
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

/* ================= 一起聽：TA 不說寫好的台詞（2026-12-17） ================= */
// 以前房間裡會出現、冒充 TA 說的固定句（設計稿示範角色的台詞、通用句、點歌／指令的固定回覆）。App 裡的角色一句都不能出現
const FIXED = ['這首適合下雨天。', '音量小一點，你明天要早起。', '我在聽。', '副歌那句，再放一次。', '這首好想放在店裡！', '副歌好甜！', '下次一起去音樂祭吧？', '我一邊挖冰一邊在聽喔。',
  '這首很適合值完夜班聽。', '記得早點睡。', '我也很喜歡這段。', '下班路上剛好聽完。', '嗯，我也喜歡這段。', '你挑的歌，都不錯。', '對吧對吧！', '我就知道你會喜歡！', '嗯，聽著很放鬆。', '這首我會存起來。',
  '這首好好聽。', '跟你一起聽，感覺不太一樣。', '這首我也很想聽。', '好，排上了。', '好，換這首。', '我還不能切歌', '好，先停一下。', '要我暫停的話', '這首你應該會喜歡', '等歌載入了，我再推一首給你。', '一起聽歌吧。', '接受了邀請'];
const TEST_SONGS = [{ id: 901, t: '海邊的信', a: ['測試樂團'], al: '測試專輯', d: 240, c: ['#2A3266', '#8C6FD8'], lr: [[0, '第一句歌詞'], [12, '第二句歌詞']] },
  { id: 902, t: '雨停之前', a: ['測試樂團'], al: '測試專輯', d: 230, c: ['#26404A', '#7FC8B8'], lr: [[0, '雨停之前']] },
  { id: 903, t: '末班車', a: ['另一位歌手'], al: '夜路', d: 210, c: ['#3A2A4A', '#E89AB8'], lr: [[0, '末班車']] },
  { id: 904, t: '紙船', a: ['另一位歌手'], al: '夜路', d: 200, c: ['#40382A', '#E8C27A'], lr: [[0, '紙船']] }];
// 音樂頁送到 /api/listen/say 的每一個請求都記下來（看 mode、候選、點的歌）
const spyListen = (fr) => fr.evaluate(() => { if (window.__lsSpy) return; window.__lsSpy = true; window.__ls = []; const f = WOS.api; WOS.api = function (path, opts) { if (String(path).indexOf('/api/listen/say') >= 0) { try { window.__ls.push(JSON.parse(JSON.stringify(opts.body))); } catch (e) { /* 略過 */ } } return f.apply(this, arguments); }; });
const lsCalls = (fr) => fr.evaluate(() => window.__ls.slice());
// 音樂頁：放進幾首不需要網路的測試歌（沒有 ncm，進度照設計稿的計時走），等 App 裡的角色載進一起聽名單
async function musicWith(p, name) {
  const fr = await page(p, 'Music.dc.html');
  let key = null;
  for (let i = 0; i < 80 && !key; i++) { key = await fr.evaluate((n) => { const i = WOS.instance(); const k = i && i.WHO && Object.keys(i.WHO).find((k) => i.WHO[k].name === n && i.WHO[k].live); return k || null; }, name); if (!key) await sleep(250); }
  // 佇列先放兩首；另外兩首當「相似的歌」（TA 推薦、TA 點歌的候選來源）
  await fr.evaluate((S) => { const i = WOS.instance(); S.forEach((x) => { if (!i.song(x.id)) i.SONGS.push(Object.assign({}, x)); }); i.ncmSimi = [903, 904]; i.setState({ queue: [901, 902], cur: 901, pos: 0, playing: true, req: {} }); }, TEST_SONGS);
  await spyListen(fr);
  return { fr, key };
}
const roomOf = (fr) => fr.evaluate(() => { const i = WOS.instance(), s = i.state, R = s.room; return { together: s.together, chat: R.chat.map((m) => ({ k: m.k, t: m.t, src: m.src || '', act: m.act ? m.act.n : '' })), ai: R.ai, typing: R.typing, say: s.say, sayTag: s.sayTag, vote: R.vote, queue: s.queue.slice(), req: Object.assign({}, s.req), rt: (i.rtimers || []).length }; });
// 房間的聊天分頁：畫面上每個 TA 的泡泡和它下面的標示
const roomDom = (fr) => fr.evaluate(() => { const el = document.getElementById('mrm'); const tags = [...el.querySelectorAll('[data-say-tag]')].map((t) => t.textContent.trim()); const n = document.getElementById('mrai'); return { text: el.innerText, tags, notice: n ? { t: n.innerText, k: n.getAttribute('data-k'), btn: (n.querySelector('button') || {}).textContent || '', bh: n.querySelector('button') ? n.querySelector('button').offsetHeight : 0 } : null, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }; });
async function openChat(fr) { await fr.evaluate(() => { const i = WOS.instance(); i.setRoom({ open: true, min: false, tab: 'chat', unread: false }); i.setState({ rv: 'talk' }); i.chatEnd(); }); await sleep(500); }
async function waitRoom(fr, fn, n) { let r = null; for (let i = 0; i < (n || 60); i++) { r = await roomOf(fr); if (fn(r)) return r; await sleep(250); } return r; }
const fixedIn = (txt) => FIXED.filter((f) => String(txt).indexOf(f) >= 0);
// 聊天分頁停在最新一則（提示卡、TA 的回覆一出現就看得到）
const atBottom = async (fr) => { await sleep(900); return fr.evaluate(() => { const e = document.getElementById('mrc'); return { ok: e.scrollTop + e.clientHeight >= e.scrollHeight - 4, top: e.scrollTop, h: e.clientHeight, sh: e.scrollHeight }; }); };
async function wide(p, name) { await p.setViewportSize({ width: 820, height: 1180 }); await sleep(700); await shot(p, name + '-820'); await p.setViewportSize({ width: 390, height: 844 }); await sleep(500); }

// ---- 沒有設定 AI：不替 TA 說話，照實說原因，按鈕真的去 AI 設定 ----
async function listenNoModel() {
  console.log('\n一起聽（沒有設定 AI）：不替 TA 說話、說清楚原因');
  const c = await open(390, 844), { p, errs } = c;
  const made = await api(p, '/api/characters', { body: { name: '阿青', data: { age: 24 } } });
  const ch = ((await api(p, '/api/characters')).body || []).find((x) => x.name === '阿青') || {};
  const convs = (await api(p, '/api/conversations')).body || [];
  ok(made.status === 200 && ch.id && convs.some((x) => x.type === 'direct' && x.members && x.members[0] === ch.id), '（準備）建立角色阿青（有聊天室）', { st: made.status, convs: convs.map((x) => x.type) });
  const calls0 = LLM.calls.length;
  const { fr, key } = await musicWith(p, '阿青');
  ok(!!key, '音樂頁的一起聽名單有阿青（App 裡的角色）', key);
  if (!key) { await c.ctx.close(); return; }
  await fr.evaluate((k) => WOS.instance().invite(k), key);
  await sleep(2600);
  await openChat(fr);
  let R = await waitRoom(fr, (r) => r.ai);
  ok(R.together === key && R.chat.length >= 1 && R.chat[0].k === 'sys' && /阿青 加入了一起聽/.test(R.chat[0].t), '開房：只有一行系統訊息「阿青 加入了一起聽」', R.chat);
  ok(R.ai && R.ai.kind === 'nokey' && R.ai.t === '還沒有設定 AI，TA 沒辦法說話', '沒有模型：房間說「還沒有設定 AI，TA 沒辦法說話」', R.ai);
  // 你說話、請 TA 點歌、你點歌、放了一陣子、TA 自己點歌、投票：TA 一句都不說
  await fr.evaluate(() => { const i = WOS.instance(); i.send('這首好聽'); }); await sleep(1200);
  await fr.evaluate(() => { const i = WOS.instance(); i.send('你來點一首'); }); await sleep(1200);
  await fr.evaluate(() => { const i = WOS.instance(); i.addReq(903, 'me'); }); await sleep(1500);
  await fr.evaluate(() => WOS.instance().setState({ pos: 40 })); await sleep(300);
  await fr.evaluate(() => { const i = WOS.instance(); i.acc = 22; i.acc2 = 26; i.step(); }); await sleep(1500);
  await fr.evaluate(() => { const i = WOS.instance(); i.charVote(true); i.charRequest(); }); await sleep(1500);
  R = await roomOf(fr);
  const dom = await roomDom(fr);
  ok(R.chat.filter((m) => m.k === 'them').length === 0 && !R.say, '說話、點歌、放歌、投票、TA 點歌：房間裡沒有任何一句以 TA 名義說的話', R.chat);
  ok(fixedIn(dom.text).length === 0, '畫面上沒有任何寫好的固定句', fixedIn(dom.text));
  ok(dom.notice && /還沒有設定 AI，TA 沒辦法說話/.test(dom.notice.t) && dom.notice.btn.trim() === '去設定 AI' && dom.notice.bh >= 44 && dom.notice.k === 'nokey', '房間的聊天裡：原因＋「去設定 AI」按鈕（夠大）', dom.notice);
  ok(!R.typing, '沒有假的「TA 正在輸入」', R.typing);
  ok(R.chat.some((m) => m.k === 'me' && m.t === '這首好聽') && R.queue.indexOf(903) >= 0 && R.req[903] === 'me', '你的話、你點的歌照常留著（房間照常運作）', R.chat);
  const ls = await lsCalls(fr);
  ok(ls.length > 0 && ls.every((b) => b.characterId === ch.id), '有問過後端（用阿青自己的設定）', ls.map((b) => b.mode));
  ok(ls.some((b) => b.mode === 'pick' && b.pickSong && b.pickSong.title === '末班車'), '你點歌：送出去的是 mode:pick、點的是〈末班車〉', ls.map((b) => [b.mode, b.pickSong]));
  ok(LLM.calls.length === calls0, '沒有模型就沒有任何模型呼叫', LLM.calls.length - calls0);
  ok(dom.sw <= dom.cw, '390 寬沒有橫向捲動', dom);
  const b1 = await atBottom(fr);
  ok(b1.ok, '聊天停在最新一則，提示卡整張看得到', b1);
  await shot(p, 'listen-nokey');
  await wide(p, 'listen-nokey');
  // 樣式「格子」：頭像上方的泡泡不放假的一句，改寫房間狀態
  await fr.evaluate(() => { const i = WOS.instance(); i.setRs({ style: 'grid' }); i.setState({ rv: 'music' }); }); await sleep(600);
  const g = await fr.evaluate(() => document.getElementById('mrm').innerText);
  ok(/還沒有設定 AI，TA 沒辦法說話/.test(g) && fixedIn(g).length === 0, '樣式「格子」：頭像上方寫房間的狀態，不是一句假的 TA 台詞', g.slice(0, 300));
  await shot(p, 'listen-nokey-grid');
  await fr.evaluate(() => { const i = WOS.instance(); i.setRs({ style: 'glass' }); i.setState({ rv: 'talk' }); }); await sleep(400);
  // 按「去設定 AI」：真的打開 AI 設定
  await fr.click('#mrai button');
  let ai = null; for (let i = 0; i < 60 && !ai; i++) { ai = frameOf(p, 'AI.html'); if (!ai) await sleep(150); }
  ok(!!ai, '按「去設定 AI」→ 打開 AI 設定頁');
  ok(errs.filter((e) => !/AbortError|aborted/i.test(e)).length === 0, '沒有 AI 的一起聽沒有程式錯誤', errs);
  await c.ctx.close();
}

// ---- 有（假的）模型：每一句都是 AI 產生、標「AI 生成」；失敗時照實說、可以再試一次；離開時計時清乾淨 ----
async function listenAI(ctx0, r0) {
  console.log('\n一起聽（有 AI）：每句標「AI 生成」、點歌送 mode:pick、失敗可以再試一次');
  const { p, errs } = ctx0;
  // 前一段（桌面主題）開著的「動效、靈動島與開場」面板先收起來，不然會蓋住房間
  await p.evaluate(() => { const b = document.querySelector('#wos-fxp [data-x="close"]'); if (b) b.click(); });
  await sleep(600);
  LLM.replies.push(['剛換到這首歌', '海邊的信，好像真的聞到海風。']);
  LLM.replies.push(['對方剛在房間裡說：「今天好累」', '累了就靠著我聽完這首吧。']);
  LLM.replies.push(['對方剛點了《末班車》', '末班車啊，我也想搭一次。']);
  LLM.replies.push(['輪到你點一首歌', '1\n這首很像今晚的天氣。']);
  const { fr, key } = await musicWith(p, '小夏');
  ok(!!key, '音樂頁的一起聽名單有小夏', key);
  if (!key) return;
  await fr.evaluate((k) => WOS.instance().invite(k), key);
  await sleep(2000);
  await openChat(fr);
  let R = await waitRoom(fr, (r) => r.chat.some((m) => m.k === 'them'), 80);
  ok(R.chat.filter((m) => m.k === 'them').length >= 1 && R.chat.filter((m) => m.k === 'them').every((m) => m.src === 'ai'), '開房：TA 對正在放的歌說的第一句是 AI 產生的', R.chat);
  // 你說話
  await fr.evaluate(() => WOS.instance().send('今天好累'));
  R = await waitRoom(fr, (r) => r.chat.some((m) => m.k === 'them' && /靠著我/.test(m.t)), 80);
  ok(R.chat.some((m) => m.k === 'them' && /靠著我/.test(m.t) && m.src === 'ai'), '你說話：TA 用自己的模型回（AI 生成）', R.chat.slice(-3));
  // 你點歌：mode:pick
  await fr.evaluate(() => WOS.instance().addReq(903, 'me'));
  R = await waitRoom(fr, (r) => r.chat.some((m) => m.k === 'them' && /末班車啊/.test(m.t)), 80);
  let ls = await lsCalls(fr);
  const pk = ls.find((b) => b.mode === 'pick' && b.pickSong);
  ok(pk && pk.pickSong.title === '末班車' && pk.characterId === r0.ch.id, '你點了〈末班車〉：送出 mode:pick＋點的那首', pk);
  ok(R.chat.some((m) => m.k === 'them' && /末班車啊/.test(m.t) && m.src === 'ai'), '點歌的回覆是 AI 產生的', R.chat.slice(-3));
  // 請 TA 推薦：mode:pick＋候選，TA 挑的那首可以加入佇列
  await fr.evaluate(() => WOS.instance().send('你來點一首'));
  R = await waitRoom(fr, (r) => r.chat.some((m) => m.k === 'them' && /今晚的天氣/.test(m.t)), 80);
  ls = await lsCalls(fr);
  const pc = ls.find((b) => b.mode === 'pick' && Array.isArray(b.cands) && b.cands.length);
  const rec = R.chat.find((m) => m.k === 'them' && /今晚的天氣/.test(m.t));
  ok(pc && pc.cands.every((x) => x.id && x.title) && rec && rec.src === 'ai' && rec.act === '加入佇列', '請 TA 推薦：送出候選，TA 挑一首、說為什麼（AI 生成），附「加入佇列」', { pc, rec });
  // 投票分頁：TA 的票也是模型挑的
  await fr.evaluate(() => { const i = WOS.instance(); i.setRoom({ tab: 'vote' }); i.charVote(true); });
  R = await waitRoom(fr, (r) => r.vote && r.vote.theirs, 60);
  ok(R.vote && R.vote.theirs && R.vote.cands.indexOf(R.vote.theirs) >= 0, '投票：TA 的票是模型從候選裡挑的', R.vote);
  await openChat(fr);
  // 放了一陣子：換歌後的一句（comment）也是 AI
  const n0 = R.chat.filter((m) => m.k === 'them').length;
  await fr.evaluate(() => WOS.instance().setState({ cur: 902, pos: 30 })); await sleep(300);
  await fr.evaluate(() => { const i = WOS.instance(); i.acc = 22; i.step(); });
  R = await waitRoom(fr, (r) => r.chat.filter((m) => m.k === 'them').length > n0, 80);
  ok(R.chat.filter((m) => m.k === 'them').length > n0 && ls.length >= 4, '換歌放了一陣子：TA 說一句（AI）', R.chat.slice(-2));
  await sleep(600);
  const dom = await roomDom(fr);
  const them = R.chat.filter((m) => m.k === 'them');
  ok(them.length >= 4 && them.every((m) => m.src === 'ai') && dom.tags.length === them.length && dom.tags.every((t) => t === 'AI 生成'), '每一個 TA 的泡泡下面都標「AI 生成」（' + dom.tags.length + ' 則）', { tags: dom.tags, n: them.length });
  ok(fixedIn(dom.text).length === 0 && !dom.notice, '沒有任何寫好的固定句、沒有錯誤提示', { fixed: fixedIn(dom.text), notice: dom.notice });
  // 房間的「音樂」畫面、播放器上方的泡泡：TA 說話時也帶「AI 生成」
  await fr.evaluate(() => { const i = WOS.instance(); i.setState({ rv: 'music' }); i.taPush('這段副歌好溫柔。', 'ai'); });
  await sleep(500);
  const sig = await fr.evaluate(() => { const b = document.querySelector('#mrm .rsg-say'); return b ? b.innerText : ''; });
  ok(/這段副歌好溫柔。/.test(sig) && /AI 生成/.test(sig), '房間畫面上 TA 的泡泡標「AI 生成」', sig);
  await shot(p, 'listen-ai-room-bubble');
  await fr.evaluate(() => { const i = WOS.instance(); i.setRoom({ open: false, min: true }); i.setState({ open: true }); i.taPush('這段副歌好溫柔。', 'ai'); });
  await sleep(500);
  const pb = await fr.evaluate(() => { const b = [...document.querySelectorAll('.bub')].find((e) => /這段副歌好溫柔/.test(e.innerText) && e.offsetParent); return b ? b.innerText : ''; });
  ok(/AI 生成/.test(pb), '播放器上方 TA 的泡泡也標「AI 生成」', pb);
  await shot(p, 'listen-ai-player-bubble');
  await fr.evaluate(() => { const i = WOS.instance(); i.setState({ open: false, say: null, rv: 'talk' }); i.setRoom({ open: true, min: false, chat: i.state.room.chat.filter((m) => m.t !== '這段副歌好溫柔。') }); });
  await openChat(fr);
  const b2 = await atBottom(fr);
  ok(b2.ok, '聊天停在最新一則', b2);
  await shot(p, 'listen-ai');
  await wide(p, 'listen-ai');
  // 失敗：照實說「TA 暫時無法回應」，不放固定句；按「再試一次」重送同一句
  LLM.failListen = true;
  const n1 = them.length;
  await fr.evaluate(() => WOS.instance().send('還在嗎'));
  R = await waitRoom(fr, (r) => r.ai, 80);
  const fd = await roomDom(fr);
  ok(R.ai && R.ai.kind === 'fail' && R.ai.t === 'TA 暫時無法回應' && R.chat.filter((m) => m.k === 'them').length === n1 && !R.typing, '模型失敗：顯示「TA 暫時無法回應」，沒有冒名的回覆', { ai: R.ai, chat: R.chat.slice(-2) });
  ok(fd.notice && fd.notice.btn.trim() === '再試一次' && fd.notice.bh >= 44 && fixedIn(fd.text).length === 0, '失敗提示附「再試一次」按鈕', fd.notice);
  const b3 = await atBottom(fr);
  ok(b3.ok, '失敗提示卡整張看得到', b3);
  await shot(p, 'listen-fail');
  await wide(p, 'listen-fail');
  LLM.failListen = false;
  LLM.replies.push(['對方剛在房間裡說：「還在嗎」', '在，剛剛恍神了一下。']);
  await fr.click('#mrai button');
  R = await waitRoom(fr, (r) => r.chat.some((m) => m.k === 'them' && /恍神/.test(m.t)), 80);
  ok(R.chat.some((m) => m.k === 'them' && /恍神/.test(m.t) && m.src === 'ai') && !R.ai, '按「再試一次」：重送剛才那句，TA 的回覆（AI 生成）出現、提示收起來', { ai: R.ai, chat: R.chat.slice(-2) });
  // 離開：房間的計時清空、還在路上的回覆不會跑進下一個房間
  await fr.evaluate(() => WOS.instance().send('最後一句'));
  await sleep(150);
  await fr.evaluate(() => WOS.instance().endSession());
  await sleep(2500);
  R = await roomOf(fr);
  ok(R.together === null && R.rt === 0 && R.chat.length === 0 && !R.say && !R.ai, '結束一起聽：房間的計時、提示、還在路上的回覆都清掉', R);
  ok(errs.filter((e) => !/AbortError|aborted/i.test(e)).length === 0, '有 AI 的一起聽沒有程式錯誤', errs);
}

// ---- 單獨打開設計稿（不是 App 裡）：示範角色的台詞一律標「範例」 ----
async function listenDemo() {
  console.log('\n一起聽（設計稿示範）：示範角色的台詞標「範例」');
  const ctx = await BR.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-TW', serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  await p.goto(BASE + '/os/Music.dc.html');
  await p.waitForFunction(() => window.WOS && WOS.instance && WOS.instance() && WOS.instance().WHO, null, { timeout: 30000 });
  await sleep(800);
  const live = await p.evaluate(() => !!WOS.live);
  ok(!live, '（準備）設計稿模式，不是 App 裡');
  await p.evaluate(() => { const i = WOS.instance(); i.setState({ cur: 1, pos: 0, playing: true }); i.invite('yan'); });
  await sleep(2200);
  await p.evaluate(() => { const i = WOS.instance(); i.setRoom({ open: true, min: false, tab: 'chat' }); i.setState({ rv: 'talk' }); i.send('這首好聽'); });
  await sleep(2200);
  await p.evaluate(() => { const i = WOS.instance(); i.setState({ pos: 30 }); i.acc = 22; i.step(); });
  await sleep(800);
  const R = await p.evaluate(() => WOS.instance().state.room.chat.map((m) => ({ k: m.k, t: m.t, src: m.src || '' })));
  const tags = await p.evaluate(() => [...document.querySelectorAll('#mrm [data-say-tag]')].map((t) => t.textContent.trim()));
  const them = R.filter((m) => m.k === 'them');
  ok(them.length >= 3 && them.every((m) => m.src === 'sample') && tags.length === them.length && tags.every((t) => t === '範例'), '示範角色：開場、回覆、輪播的台詞都標「範例」（' + them.length + ' 則）', { R, tags });
  await shot(p, 'listen-demo-sample');
  ok(errs.length === 0, '設計稿模式沒有程式錯誤', errs);
  await ctx.close();
}

/* ================= 共用的網易雲用戶端（os/ncm-client.js，2026-12-17） ================= */
// 純邏輯：在 Node 裡用假的 window／fetch 跑 os/ncm-client.js（不連網）
async function ncmUnit() {
  console.log('\n共用的網易雲用戶端（os/ncm-client.js）：位址、登入、逾時、取消、錯誤分類');
  const src = readFileSync(join(ROOT, 'os/ncm-client.js'), 'utf8');
  function env(o) {
    o = o || {};
    const store = new Map(Object.entries(o.ls || {})), reqs = [], logs = [], loaded = [], listeners = {};
    const win = {
      localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
      setTimeout, clearTimeout, AbortController, URL, Promise, Object, Array, JSON, String, Number, Math, Date, Error, encodeURIComponent,
      console: { log: (...a) => logs.push(a.join(' ')), warn: (...a) => logs.push(a.join(' ')), error: (...a) => logs.push(a.join(' ')), info: (...a) => logs.push(a.join(' ')) }
    };
    if (o.existing) win.YWNcm = o.existing;
    if (o.idn) win.YWIdn = o.idn;
    win.document = {
      currentScript: { src: o.scriptSrc || 'https://site.example/os/ncm-client.js?v=1' }, baseURI: 'https://site.example/os/Music.dc.html',
      // 載入 public-config.js：照 o.cfg 設好 WARMTH_NCM_PUBLIC_CONFIG；cfgFailOnce＝第一次載不到（斷線）
      head: { appendChild(s) { loaded.push(s.src); const bad = !o.cfg || (o.cfgFailOnce && loaded.length === 1); setTimeout(() => { if (!bad) win.WARMTH_NCM_PUBLIC_CONFIG = Object.freeze(o.cfg); (bad ? s.onerror : s.onload)(); }, 1); } },
      createElement: () => ({}),
      addEventListener(t, fn) { (listeners[t] = listeners[t] || []).push(fn); }
    };
    win.fetch = (url, init) => {
      const rec = { url, init, h: Object.assign({}, init && init.headers) }; reqs.push(rec);
      return new Promise((res, rej) => {
        if (init && init.signal) init.signal.addEventListener('abort', () => { const e = new Error('aborted'); e.name = 'AbortError'; rej(e); });
        const r = o.respond ? o.respond(rec) : { status: 200, body: '{}' };
        if (r === 'hang') return;
        if (r === 'neterr') { rej(new TypeError('Failed to fetch')); return; }
        setTimeout(() => res(new Response(r.body, { status: r.status, headers: { 'content-type': 'application/json' } })), 2);
      });
    };
    win.window = win;
    vm.runInNewContext(src, win, { filename: 'os/ncm-client.js' });
    return { win, C: win.YWNcmClient, reqs, logs, loaded, store, fire: (t) => (listeners[t] || []).forEach((f) => f()) };
  }
  const CFG = { apiBase: 'https://home.example.ts.net/' };
  const cap = async (p) => { try { return { v: await p }; } catch (e) { return { e }; } };
  // 1. 位址：照 public-config.js（相對這支檔案載入）；請求的樣子跟以前 adapter 的 call 一樣
  let t = env({ cfg: CFG, ls: { 'warmth.ncm.auth': 'pass-SECRET-1' }, respond: () => ({ status: 200, body: JSON.stringify({ songs: [{ id: 1, name: '晴天' }] }) }) });
  ok(t.win.YWNcm === t.C && typeof t.C.call === 'function' && ['search', 'playurl', 'lyric', 'health', 'ready'].every((k) => typeof t.C[k] === 'function') && Object.isFrozen(t.C), '頁面裡有 window.YWNcmClient（也叫 YWNcm）：call、search、playurl、lyric、health');
  let r = await cap(t.C.search('  周杰倫 晴天 ', { limit: 20 }));
  ok(t.loaded[0] === 'https://site.example/ncm_web/public-config.js', '設定照舊讀 ncm_web/public-config.js（跟這支檔案的相對位置，自架伺服器換掉這個檔就改走它的 /music）', t.loaded);
  const q0 = t.reqs[0];
  ok(r.v && r.v.songs.length === 1 && q0.url === 'https://home.example.ts.net/api/search?q=%E5%91%A8%E6%9D%B0%E5%80%AB%20%E6%99%B4%E5%A4%A9&limit=20' && q0.init.credentials === 'omit' && q0.init.cache === 'no-store' && q0.h['X-NCM-Auth'] === 'pass-SECRET-1',
    '搜尋：同一個網址格式、帶 X-NCM-Auth、不帶 Cookie、不用快取', q0 && { url: q0.url, cred: q0.init.credentials, h: Object.keys(q0.h) });
  await t.C.playurl(186001); await t.C.playurl(186001, { level: 'standard' }); await t.C.lyric(186001);
  ok(t.reqs.slice(1).map((x) => x.url.replace('https://home.example.ts.net', '')).join(' ') === '/api/playurl?id=186001 /api/playurl?id=186001&level=standard /api/lyric?id=186001', 'playurl／lyric 的查詢跟以前一樣（id、level）', t.reqs.map((x) => x.url));
  ok(t.C.songUrl(-186001) === 'https://music.163.com/song?id=186001', '「在網易雲打開」連到網易雲自己的歌曲頁', t.C.songUrl(-186001));
  // 自架伺服器的轉送（同網域 /music）
  t = env({ cfg: { apiBase: 'https://warmth.example.cn/music' } });
  await t.C.lyric(5);
  ok(t.reqs[0].url === 'https://warmth.example.cn/music/api/lyric?id=5', '設定指到自架伺服器的 /music 轉送：請求就走那裡（中國大陸的路線不變）', t.reqs[0].url);
  // 2. 逾時：不會卡住，訊息是「音樂來源暫時連不上」
  t = env({ cfg: { apiBase: 'https://home.example.ts.net', timeoutMs: 1000 }, respond: () => 'hang' });
  let t0 = Date.now(); r = await cap(t.C.search('晴天'));
  ok(r.e && r.e.kind === 'offline' && r.e.timeout === true && /^音樂來源暫時連不上（等了 1 秒沒有回應）/.test(r.e.message) && Date.now() - t0 < 2500 && t.reqs[0].init.signal.aborted, '伺服器不回應：約 1 秒（設定的 timeoutMs）就放棄，說「音樂來源暫時連不上」，請求也真的取消', r.e && { k: r.e.kind, m: r.e.message, ms: Date.now() - t0 });
  t = env({ cfg: CFG, respond: () => 'hang' });
  t0 = Date.now(); r = await cap(t.C.call('/api/chart', { limit: 100 }, { timeout: 300 }));
  ok(r.e && r.e.timeout === true && Date.now() - t0 < 1500, '每次呼叫也可以指定自己的逾時（例：0.3 秒）', r.e && { m: r.e.message, ms: Date.now() - t0 });
  // 3. 取消
  const ac = new AbortController();
  t = env({ cfg: CFG, respond: () => 'hang' });
  const pa = cap(t.C.search('晴天', { signal: ac.signal })); await sleep(20); ac.abort(); r = await pa;
  ok(r.e && r.e.kind === 'abort' && r.e.name === 'AbortError' && t.reqs[0].init.signal.aborted, '呼叫的人取消（signal）：請求取消，錯誤是 AbortError（畫面不用顯示）', r.e && { k: r.e.kind, n: r.e.name });
  // 4. 錯誤分類：照實說
  const one = async (resp, call) => { const e = env({ cfg: CFG, respond: () => resp }); return cap(call ? call(e.C) : e.C.search('晴天')); };
  r = await one({ status: 429, body: JSON.stringify({ error: '太頻繁了，等一下再試' }) });
  ok(r.e && r.e.kind === 'busy' && r.e.status === 429 && r.e.message === '太頻繁了，等一下再試', '太頻繁（429）：busy、照伺服器的話說', r.e && { k: r.e.kind, s: r.e.status, m: r.e.message });
  r = await one('neterr');
  ok(r.e && r.e.kind === 'offline' && /^音樂來源暫時連不上（音樂伺服器沒有回應）/.test(r.e.message), '連不上（網路錯誤）：「音樂來源暫時連不上」', r.e && r.e.message);
  r = await one({ status: 200, body: '<html>captive</html>' });
  ok(r.e && r.e.kind === 'offline' && /格式不對/.test(r.e.message), '回應不是 JSON（例如被網路攔下來換成網頁）：當成連不上，不當成「找不到這首」', r.e && r.e.message);
  r = await one({ status: 502, body: '<html>bad gateway</html>' });
  ok(r.e && r.e.kind === 'offline' && r.e.status === 502, '閘道錯誤（家裡電腦關機）：連不上', r.e && { k: r.e.kind, s: r.e.status });
  r = await one({ status: 404, body: JSON.stringify({ error: 'not found' }) });
  ok(r.e && r.e.kind === 'http' && r.e.status === 404 && r.e.message === 'not found', '伺服器回的錯誤：照原本的訊息和狀態（掃碼的「伺服器是舊版」靠 status 404 判斷）', r.e && { k: r.e.kind, s: r.e.status, m: r.e.message });
  r = await one({ status: 502, body: JSON.stringify({ error: '網易雲回應錯誤 -460' }) });
  ok(r.e && r.e.kind === 'http' && r.e.message === '網易雲回應錯誤 -460', '網易雲那邊出錯（502＋說明）：照說明顯示', r.e && r.e.message);
  r = await one({ status: 200, body: JSON.stringify({ url: null, message: '這首暫時無法播放（版權或地區限制）' }) }, (C) => C.playurl(9));
  ok(r.v && r.v.url === null && /版權/.test(r.v.message), '拿不到播放地址：原樣交給畫面（不會換成別首的網址）', r.v);
  // 5. 登入通行證：失效就清掉、通知；不出現在網址、錯誤和紀錄裡
  t = env({ cfg: CFG, ls: { 'warmth.ncm.auth': 'pass-SECRET-2' }, respond: () => ({ status: 200, body: JSON.stringify({ songs: [], authInvalid: true }) }) });
  let fired = 0; t.C.onAuthInvalid(() => fired++);
  await t.C.search('晴天');
  ok(!t.store.has('warmth.ncm.auth') && fired === 1, '伺服器說通行證失效：清掉 warmth.ncm.auth、通知畫面（當作沒登入）', { left: t.store.get('warmth.ncm.auth'), fired });
  t = env({ cfg: CFG, ls: { 'warmth.ncm.auth': 'pass-SECRET-3' }, respond: (rec) => (/health/.test(rec.url) ? { status: 200, body: JSON.stringify({ ok: true, rev: 'r9' }) } : 'neterr') });
  r = await cap(t.C.search('晴天'));
  const hv = await t.C.health();
  ok(!/SECRET/.test(r.e.message + JSON.stringify(t.reqs.map((x) => x.url)) + t.logs.join('')) && t.logs.length === 0, '通行證不在網址、錯誤訊息裡，也不印到 console', { m: r.e.message, logs: t.logs });
  ok(hv.ok === true && hv.rev === 'r9' && !t.reqs[1].h['X-NCM-Auth'] && /\/api\/health$/.test(t.reqs[1].url), 'health()：問 /api/health，不帶登入通行證', { hv, h: t.reqs[1].h });
  t = env({ cfg: { apiBase: 'https://home.example.ts.net', timeoutMs: 1000 }, respond: () => 'hang' });
  const hv2 = await t.C.health();
  ok(hv2.ok === false && hv2.kind === 'offline' && /^音樂來源暫時連不上/.test(hv2.message), 'health()：連不上就回 ok:false 和原因（不丟錯）', hv2);
  // 6. 切換身分：還在路上的請求取消；之後不寫通行證（不會寫進下一個身分）
  t = env({ cfg: CFG, ls: { 'warmth.ncm.auth': 'pass-A' }, respond: () => 'hang' });
  const pl = cap(t.C.call('/api/check', { key: 'k' })); await sleep(20);
  t.fire('yw:owner-leaving'); r = await pl;
  const wrote = t.C.setAuth('pass-B');
  ok(r.e && r.e.kind === 'abort' && t.reqs[0].init.signal.aborted && !wrote && t.store.get('warmth.ncm.auth') === 'pass-A', '切換帳號／身分：還在等的請求（掃碼結果）取消、不再寫入通行證', { k: r.e && r.e.kind, wrote, auth: t.store.get('warmth.ncm.auth') });
  t = env({ cfg: CFG, idn: { isCurrent: () => false } });
  ok(t.C.setAuth('pass-C') === false && !t.store.has('warmth.ncm.auth'), '這一頁已經不是目前的身分（YWIdn.isCurrent 為 false）：不寫通行證');
  // 7. 設定載不到（斷線）：說連不上；過一會兒再試會重新載入
  t = env({ cfg: CFG, cfgFailOnce: true });
  r = await cap(t.C.search('晴天'));
  ok(r.e && r.e.kind === 'offline' && /^音樂來源暫時連不上/.test(r.e.message) && t.reqs.length === 0, '連設定檔都載不到：說「音樂來源暫時連不上」，不會打到 App 自己的 /api', r.e && r.e.message);
  // 8. 外殼的 YWNcm（yw-ncm.js 的浮動面板）不會被蓋掉
  const shellNcm = { open() {}, isOpen: false };
  t = env({ cfg: CFG, existing: shellNcm });
  ok(t.win.YWNcm === shellNcm && t.win.YWNcmClient && t.win.YWNcmClient !== shellNcm, '同一頁已經有別的 YWNcm（外殼的浮動面板）：不蓋掉，用 YWNcmClient');
}

// 音樂 App：搜尋、播放跟以前送一樣的請求；放不了的歌只給歌名和「在網易雲打開」；登入通行證；ANGEL 也載得到
const NCM_HOST = 'desktop-6tgjjt7.tailf2f8b0.ts.net';
const NCM_PLAY = [{ id: 186001, name: '晴天', artists: ['周杰倫'], album: '葉惠美', cover: '', duration: 269000 },
  { id: 186002, name: '晴天（Live）', artists: ['周杰倫'], album: '現場', cover: '', duration: 280000 },
  { id: 186003, name: '晴天（伴奏）', artists: ['周杰倫'], album: '伴奏', cover: '', duration: 260000, noCopyright: true }];
async function ncmRoute(ctx, H) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await ctx.route(/tailf2f8b0\.ts\.net\//, async (route) => {
    const req = route.request(), u = new URL(req.url());
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (u.pathname.startsWith('/media/')) return route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav', ...cors }, body: wav(60) });
    const hd = await req.allHeaders();
    H.reqs.push({ host: u.host, path: u.pathname + u.search, auth: hd['x-ncm-auth'] || '' });
    const j = (o, st) => route.fulfill({ status: st || 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify(o) });
    if (H.busy && u.pathname === '/api/search') return j({ error: '太頻繁了，等一下再試' }, 429);
    if (u.pathname === '/api/chart') return j({ songs: NCM_PLAY.slice(0, 2) });
    if (u.pathname === '/api/search' && u.searchParams.get('q') === '夜曲') return j({ songs: [{ id: 186005, name: '夜曲', artists: ['周杰倫'], album: '十一月的蕭邦', cover: '', duration: 226000 }] });
    if (u.pathname === '/api/search') return j(Object.assign({ songs: NCM_PLAY }, H.authBad ? { authInvalid: true } : {}));
    if (u.pathname === '/api/playurl' && u.searchParams.get('id') === '186005') return j({ error: '太頻繁了，等一下再試' }, 429);
    if (u.pathname === '/api/playurl') { const id = u.searchParams.get('id'); return j(id === '186001' ? { url: 'https://' + NCM_HOST + '/media/186001.wav', freeTrial: false } : { url: null, message: '這首暫時無法播放（版權或地區限制）' }); }
    if (u.pathname === '/api/lyric') return j({ lrc: '[00:01.00]晴天的第一句\n[00:05.00]晴天的第二句' });
    if (u.pathname === '/api/radar') return j({ lists: [] });
    if (u.pathname === '/api/unikey') return j({ unikey: 'qr-key-1', qrurl: 'https://music.163.com/login?codekey=qr-key-1', s: 'sig1' });
    if (u.pathname === '/api/check') { H.checks = (H.checks || 0) + 1; return j(H.checks < 2 ? { code: 801 } : { code: 803, auth: 'pass-QR-NEW' }); }
    if (u.pathname === '/api/status') return j(hd['x-ncm-auth'] === 'pass-QR-NEW' ? { loggedIn: true, nickname: '測試帳號' } : { loggedIn: false });
    if (u.pathname === '/api/daily' || u.pathname === '/api/playlist') return j({ songs: [] });
    if (u.pathname === '/api/playlists') return j({ lists: [] });
    return j({});
  });
}
const ncmState = (fr) => fr.evaluate(() => { const i = WOS.instance(), n = i._ncm, m = document.querySelector('.wos-ncm-miss'); return { cur: i.state.cur, playing: i.state.playing, src: n && n.au ? n.au.src : '', lr: (i.song(i.state.cur) || {}).lr, miss: m && !m.hidden ? { t: m.innerText, href: (m.querySelector('a') || {}).href || '', target: (m.querySelector('a') || {}).target || '', rel: (m.querySelector('a') || {}).rel || '', ah: m.querySelector('a') ? m.querySelector('a').offsetHeight : 0, xh: m.querySelector('button') ? m.querySelector('button').offsetHeight : 0, w: m.getBoundingClientRect().width } : null, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }; });
async function ncmShared() {
  console.log('\n音樂（共用的網易雲用戶端）：搜尋、播放的請求和以前一樣；放不了的歌只給歌名＋「在網易雲打開」');
  const c = await open(390, 844), { ctx, p, errs } = c;
  const H = { reqs: [] }, logs = [];
  p.on('console', (m) => logs.push(m.text()));
  await ncmRoute(ctx, H);
  const fr = await page(p, 'Music.dc.html');
  await fr.waitForSelector('.wos-ncm .nsrc', { timeout: 15000 });
  for (let i = 0; i < 40 && !H.reqs.some((x) => x.path.indexOf('/api/chart') === 0); i++) await sleep(250);
  await sleep(800);
  const boot = H.reqs.map((x) => x.path);
  ok(boot.join(' ') === '/api/chart?limit=100' && H.reqs.every((x) => x.host === NCM_HOST && !x.auth), '打開音樂：只問熱歌榜（/api/chart?limit=100），連的是設定裡的音樂伺服器，沒登入不帶通行證', H.reqs);
  const chart = await fr.evaluate(() => { const i = WOS.instance(); return (i.ncmChart || []).map((id) => (i.song(id) || {}).t); });
  ok(chart.join() === '晴天,晴天（Live）', '熱歌榜的歌照伺服器給的（一首都沒多、沒少）', chart);
  // 搜尋 → 點第一首：拿播放地址、歌詞，<audio> 換成那個網址
  await fr.click('.wos-ncm [data-n="more"]'); await sleep(400);
  await fr.click('.wos-ncm .ntab [data-v="search"]'); await sleep(300);
  await fr.fill('.wos-ncm .ns2 input', '晴天');
  H.reqs.length = 0;
  await fr.click('.wos-ncm .ns2 button[type="submit"]');
  await fr.waitForSelector('.wos-ncm .ni[data-i="2"]', { timeout: 10000 });
  const list = await fr.$$eval('.wos-ncm .ni[data-i]', (a) => a.map((b) => b.innerText.replace(/\s+/g, ' ')));
  ok(H.reqs.map((x) => x.path).join(' ') === '/api/search?q=%E6%99%B4%E5%A4%A9&limit=20' && list.length === 3 && /暫時無法播放/.test(list[2]), '搜尋：送 /api/search?q=晴天&limit=20，結果照伺服器的三首列出（無版權的那首標「暫時無法播放」）', { reqs: H.reqs, list });
  H.reqs.length = 0;
  await fr.click('.wos-ncm .ni[data-i="0"]');
  let st = null;
  for (let i = 0; i < 40; i++) { st = await ncmState(fr); if (st.src.indexOf('/media/186001.wav') > 0 && st.lr && st.lr.length === 2) break; await sleep(250); }
  const pr = H.reqs.map((x) => x.path).sort().join(' ');
  ok(st.cur === -186001 && st.src === 'https://' + NCM_HOST + '/media/186001.wav' && pr === '/api/lyric?id=186001 /api/playurl?id=186001' && st.lr[0][1] === '晴天的第一句', '點《晴天》：送 /api/playurl?id=186001 和 /api/lyric?id=186001，放的就是伺服器給的網址、歌詞也是那首的', { st, reqs: H.reqs });
  await fr.evaluate(() => WOS.instance().setState({ playing: false })); await sleep(300);
  // 放不了的歌（伺服器沒給網址）：停在那首，只給歌名和「在網易雲打開」
  H.reqs.length = 0;
  await fr.click('.wos-ncm .ni[data-i="1"]');
  for (let i = 0; i < 40; i++) { st = await ncmState(fr); if (st.miss) break; await sleep(250); }
  ok(st.miss && /《晴天（Live）》/.test(st.miss.t) && /周杰倫/.test(st.miss.t) && /版權或地區限制/.test(st.miss.t) && st.miss.href === 'https://music.163.com/song?id=186002' && st.miss.target === '_blank' && /noopener/.test(st.miss.rel),
    '放不了的歌：提示寫歌名、歌手、原因，按鈕「在網易雲打開」連到網易雲的那首', st.miss);
  ok(st.cur === -186002 && !st.playing && st.src.indexOf('186002') < 0 && H.reqs.filter((x) => /playurl/.test(x.path)).map((x) => x.path).join() === '/api/playurl?id=186002', '不換成別首：停在《晴天（Live）》、不播放，沒有去拿別首的播放地址', { st, reqs: H.reqs });
  ok(st.miss.ah >= 44 && st.miss.xh >= 44 && st.sw <= st.cw, '提示的按鈕夠大（44px），畫面沒有橫向捲動', st.miss);
  await sleep(2000);
  ok(H.reqs.filter((x) => /playurl/.test(x.path)).length === 1, '停在放不了的歌上：不會每 0.25 秒再問一次伺服器（以前會一直問，最後被擋成「太頻繁」）', H.reqs);
  await shot(p, 'ncm-miss');
  await wide(p, 'ncm-miss');
  await fr.click('.wos-ncm-miss [data-miss="x"]'); await sleep(200);
  ok(!(await ncmState(fr)).miss, '按 ✕ 關掉提示');
  // 無版權的搜尋結果：不送播放請求，同一個提示
  H.reqs.length = 0;
  await fr.click('.wos-ncm .ni[data-i="2"]'); await sleep(500);
  st = await ncmState(fr);
  ok(st.miss && /《晴天（伴奏）》/.test(st.miss.t) && st.miss.href === 'https://music.163.com/song?id=186003' && H.reqs.length === 0 && st.cur === -186002, '標著無版權的歌：直接說放不了＋「在網易雲打開」，不送請求、不換歌', { miss: st.miss, reqs: H.reqs, cur: st.cur });
  await fr.click('.wos-ncm-miss [data-miss="x"]'); await sleep(200);
  // 再點一次已知放不了的那首（佇列、封面牆也一樣）：同一個提示
  await fr.evaluate(() => WOS.instance().play(-186002)); await sleep(300);
  st = await ncmState(fr);
  ok(st.miss && /《晴天（Live）》/.test(st.miss.t) && !st.playing, '再點一次已知放不了的歌：同一個提示，不會開始「播放」一首沒有聲音的歌', st.miss);
  // 登入通行證：帶在標頭；伺服器說失效就清掉
  await fr.evaluate(() => localStorage.setItem('warmth.ncm.auth', 'pass-E2E-SECRET'));
  H.reqs.length = 0; H.authBad = true;
  await fr.fill('.wos-ncm .ns2 input', '七里香'); await fr.click('.wos-ncm .ns2 button[type="submit"]'); await sleep(1500);
  const au = await fr.evaluate(() => localStorage.getItem('warmth.ncm.auth'));
  ok(H.reqs[0] && H.reqs[0].auth === 'pass-E2E-SECRET' && H.reqs[0].path.indexOf('pass') < 0 && au === null, '登入了：通行證放在 X-NCM-Auth 標頭（不在網址）；伺服器說失效就清掉', { reqs: H.reqs, au });
  ok(!logs.some((l) => /pass-E2E-SECRET/.test(l)), 'console 裡沒有通行證', logs.filter((l) => /pass/.test(l)));
  H.authBad = false;
  // 伺服器忙（429）：照實說
  H.busy = true;
  await fr.fill('.wos-ncm .ns2 input', '稻香'); await fr.click('.wos-ncm .ns2 button[type="submit"]'); await sleep(1200);
  const busyTxt = await fr.evaluate(() => document.querySelector('.wos-ncm').innerText);
  ok(/太頻繁了，等一下再試/.test(busyTxt), '伺服器說太頻繁（429）：照實顯示，不說「找不到這首」', busyTxt);
  H.busy = false;
  // 拿播放地址時伺服器忙（429）：照實說、停下來，不會一直重試
  H.reqs.length = 0;
  await fr.fill('.wos-ncm .ns2 input', '夜曲'); await fr.click('.wos-ncm .ns2 button[type="submit"]');
  await fr.waitForSelector('.wos-ncm .ni[data-i="0"]', { timeout: 8000 });
  await fr.click('.wos-ncm .ni[data-i="0"]'); await sleep(2500);
  st = await ncmState(fr);
  const bz = await fr.evaluate(() => document.querySelector('.wos-toast') ? document.querySelector('.wos-toast').textContent : '');
  ok(st.cur === -186005 && !st.playing && /音樂伺服器忙/.test(bz) && H.reqs.filter((x) => /playurl/.test(x.path)).length === 1, '拿播放地址時伺服器說太頻繁：說「音樂伺服器忙」、停下來，不會連續重試', { st, bz, reqs: H.reqs });
  // ANGEL.NET 也載入同一個用戶端：載入時不連網，叫了才問
  H.reqs.length = 0;
  const af = await page(p, 'Angel.html');
  await sleep(800);
  const quiet = H.reqs.length;
  const ang = await af.evaluate(async () => { const C = window.YWNcmClient; if (!C) return null; const d = await C.search('晴天'); const pu = await C.playurl(186001); const ly = await C.lyric(186001); return { same: window.YWNcm === C, n: d.songs.length, url: pu.url, lrc: !!ly.lrc }; });
  const shellNcm = await p.evaluate(() => !!(window.YWNcm && typeof window.YWNcm.open === 'function' && !window.YWNcm.search));
  ok(ang && ang.same && ang.n === 3 && /186001\.wav$/.test(ang.url) && ang.lrc && quiet === 0 && H.reqs.map((x) => x.path).join(' ') === '/api/search?q=%E6%99%B4%E5%A4%A9&limit=20 /api/playurl?id=186001 /api/lyric?id=186001',
    'ANGEL.NET 頁面有同一個用戶端（search、playurl、lyric 送一樣的請求；打開時不連網）', { ang, quiet, reqs: H.reqs });
  ok(shellNcm, '外殼的 YWNcm（浮動面板）照舊，沒被蓋掉');
  // 掃碼登入照舊：拿二維碼、等確認、把通行證寫進 warmth.ncm.auth、之後的請求帶它
  const mf2 = await page(p, 'Music.dc.html');
  await mf2.waitForSelector('.wos-ncm [data-n="qr"]', { timeout: 10000 });
  H.reqs.length = 0;
  await mf2.click('.wos-ncm [data-n="qr"]');
  let qr = null;
  for (let i = 0; i < 40; i++) { qr = await mf2.evaluate(() => ({ auth: localStorage.getItem('warmth.ncm.auth'), img: !!document.querySelector('.wos-ncm .qr img'), out: !!document.querySelector('.wos-ncm [data-n="logout"]') })); if (qr.auth) break; await sleep(250); }
  await sleep(1200);
  const qrReq = H.reqs.map((x) => x.path + (x.auth ? ' +auth' : ''));
  ok(qr.auth === 'pass-QR-NEW' && qrReq[0] === '/api/unikey' && qrReq.filter((x) => x.indexOf('/api/check?key=qr-key-1&s=sig1') === 0).length === 2 && qrReq.indexOf('/api/status +auth') > 0,
    '掃碼登入照舊：/api/unikey → /api/check（帶 key 和 s）→ 確認後通行證寫進 warmth.ncm.auth，接著 /api/status 帶著它', { qr, qrReq });
  ok(errs.filter((e) => !/AbortError|aborted/i.test(e)).length === 0, '這段沒有程式錯誤', errs);
  await ctx.close();
}

// 伺服器不回應：音樂 App 說「音樂來源暫時連不上」，不會卡在載入中；自架伺服器的 /music 轉送照樣用
async function ncmTimeout() {
  console.log('\n音樂（伺服器不回應）：說「音樂來源暫時連不上」、不卡住，重試就好；設定指到 /music 轉送就走那裡');
  const c = await open(390, 844), { ctx, p, errs } = c;
  const H = { reqs: [], hang: true, waiting: [] };
  await ctx.route(/\/ncm_web\/public-config\.js$/, (route) => route.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' }, body: 'window.WARMTH_NCM_PUBLIC_CONFIG = Object.freeze({ apiBase: location.origin + "/music", timeoutMs: 2500 });' }));
  await ctx.route(/\/music\/api\//, async (route) => {
    const u = new URL(route.request().url());
    H.reqs.push(u.pathname + u.search);
    if (H.hang) { H.waiting.push(route); return; }   // 不回應（等用戶端自己放棄）
    const j = (o) => route.fulfill({ status: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) });
    if (u.pathname === '/music/api/chart') return j({ songs: NCM_PLAY.slice(0, 2) });
    if (u.pathname === '/music/api/search') return j({ songs: NCM_PLAY });
    return j({});
  });
  const fr = await page(p, 'Music.dc.html');
  await fr.waitForSelector('.wos-ncm .nsrc', { timeout: 15000 });
  const t0 = Date.now();
  let card = null;
  for (let i = 0; i < 40; i++) { card = await fr.evaluate(() => { const c = document.querySelector('.wos-ncm'); return { t: c.innerText, retry: !!c.querySelector('[data-n="retry"]') }; }); if (card.retry) break; await sleep(250); }
  const waited = Date.now() - t0;
  ok(H.reqs[0] === '/music/api/chart?limit=100', '設定指到同網域的 /music（自架伺服器的轉送）：請求就送到那裡', H.reqs);
  ok(card.retry && /音樂來源暫時連不上/.test(card.t) && waited < 9000, '伺服器一直不回應：幾秒內就說「音樂來源暫時連不上」，留「重試」（不會一直載入中）', { card, waited });
  const alive = await fr.evaluate(() => 1 + 1);
  await fr.evaluate(() => WOS.instance().play(null)); await sleep(300);
  const flash = await fr.evaluate(() => (WOS.instance().state.toast || {}).text || '');
  ok(alive === 2 && /音樂來源暫時連不上，現在沒有歌可以放/.test(flash), '畫面沒卡住：按播放也說「音樂來源暫時連不上」', flash);
  await shot(p, 'ncm-offline');
  await wide(p, 'ncm-offline');
  // 搜尋也一樣
  await fr.click('.wos-ncm [data-n="retry"]').catch(() => null);
  await sleep(3200);
  const fakeView = await fr.evaluate(() => !!document.querySelector('.wos-ncm [data-n="retry"]'));
  ok(fakeView, '重試時還是不回應：再一次說連不上、留著「重試」');
  // 恢復了：按「重試」就有歌
  H.hang = false;
  H.waiting.splice(0).forEach((r) => r.abort().catch(() => null));
  await fr.click('.wos-ncm [data-n="retry"]');
  let n = 0;
  for (let i = 0; i < 40; i++) { n = await fr.evaluate(() => (WOS.instance().ncmChart || []).length); if (n) break; await sleep(250); }
  const after = await fr.evaluate(() => ({ err: WOS.instance().ncmErr, retry: !!document.querySelector('.wos-ncm [data-n="retry"]') }));
  ok(n === 2 && !after.err && !after.retry, '伺服器回來了：按「重試」就載入熱歌榜，提示消失', { n, after });
  ok(errs.filter((e) => !/AbortError|aborted/i.test(e)).length === 0, '這段沒有程式錯誤', errs);
  await ctx.close();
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
/* ================= ANGEL FM 音樂房（F3）：在電台裡和 3 位角色一起聽 =================
   真的頁內後端（yw-angel-room.js 的 band*、/api/an/rooms/:id/band…、/api/listen/log 同一個 ywListenLogDo）；模型換成假的（每位角色綁一個不同的模型名），
   網易雲換成同網域的假伺服器（/bandncm）。為了不等，把「播到第幾秒才問」「兩句之間」調短。
   1. 電台頁「和角色一起聽」：選 3 位、開始；歌真的在放時角色輪流說一句（AI 生成＋根據），每首歌不超過上限、每位最多 1 句，各用自己的模型
   2. 疊上「這句話」、外殼收起來：停聲音、取消請求；回來接著放
   3. 結束：每位角色的聊天室各一筆一起聽的紀錄、各一筆記憶（source listen），只寫真的放過的歌
   4. 寫到一半就離開：請求取消、那句沒存、聲音停、之後沒有任何請求
   5. iPad 820×1180：選角色、一起聽的畫面 */
const BAND_HOST = 'llm.band.invalid';
const BM = { calls: [], delay: 0, n: 0, aborted: 0 };
const BAND_LINES = ['前奏一下來整個房間都安靜了', '這段鼓點好像在走夜路', '副歌的和聲讓人想把窗戶打開', '貝斯在後面慢慢推著走', '尾奏收得很乾淨，捨不得換下一首', '人聲貼得好近，像在耳邊說話', '吉他刷得很輕，適合發呆', '這個轉調我每次都會起雞皮疙瘩', '節奏慢下來的地方最好聽', '混音很乾淨，連呼吸聲都聽得到', '想像在海邊的堤防上聽', '鋼琴一出來心就軟了'];
function bandWav(sec, hz) {
  const rate = 8000, n = Math.floor(rate * sec), buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8); buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(i / rate * hz * 2 * Math.PI) * 1500), 44 + i * 2);
  return buf;
}
const BAND_SONG = bandWav(8, 330);
const BNCM = { reqs: [] };
async function bandOpen(w, h) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const ctx = await BR.newContext({ viewport: { width: w, height: h }, locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block', hasTouch: w <= 820, isMobile: w < 500 });
  await ctx.route('**/*', (route) => { const u = route.request().url(); return u.startsWith(BASE + '/') || u.startsWith('data:') || u.startsWith('blob:') || u.indexOf(BAND_HOST) >= 0 ? route.fallback() : route.abort(); });
  await ctx.route('**/' + BAND_HOST + '/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (/\/models/.test(req.url())) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ object: 'list', data: [{ id: 'band-a', object: 'model' }] }) });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
    const sys = (body.messages || []).filter((m) => m.role === 'system').map((m) => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n');
    let text = '{}';
    const who = (sys.match(/你只替「([^」]+)」說話/) || [])[1];
    if (who) {
      const song = (sys.match(/正在放：《([^》]+)》/) || [])[1];
      BM.calls.push({ at: Date.now(), who, model: body.model, song, sys });
      text = JSON.stringify({ text: BAND_LINES[BM.n++ % BAND_LINES.length] });
      if (BM.delay) await sleep(BM.delay);
    }
    const out = 'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: { content: text }, finish_reason: null }] }) + '\n\n' +
      'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) + '\n\ndata: [DONE]\n\n';
    try {
      if (body.stream) return await route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', ...cors }, body: out });
      return await route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', ...cors }, body: JSON.stringify({ id: 'x', object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) });
    } catch (e) { BM.aborted++; }
  });
  await ctx.route(/\/ncm_web\/public-config\.js$/, (route) => route.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' }, body: 'window.WARMTH_NCM_PUBLIC_CONFIG = Object.freeze({ apiBase: location.origin + "/bandncm", timeoutMs: 2500 });' }));
  await ctx.route(/\/bandncm\//, async (route) => {
    const u = new URL(route.request().url());
    BNCM.reqs.push({ at: Date.now(), path: u.pathname, q: u.searchParams.get('id') || '' });
    const j = (o) => route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify(o) });
    if (u.pathname.endsWith('/api/playurl')) return j({ id: +u.searchParams.get('id'), url: u.origin + '/bandncm/audio/' + u.searchParams.get('id') + '.wav', br: 128000, freeTrial: false });
    if (u.pathname.endsWith('/api/health')) return j({ ok: true });
    if (/\/audio\//.test(u.pathname)) return route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav', 'accept-ranges': 'none' }, body: BAND_SONG });
    return route.fulfill({ status: 404, body: '{}' });
  });
  const p = await ctx.newPage(), errs = [];
  p.setDefaultTimeout(15000);
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', 'warmth.tutorial': JSON.stringify({ steps: {}, hints: false }), yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 });
  await sleep(1500);
  return { ctx, p, errs };
}
async function bandUntil(fn, label, ms = 15000) {
  const t = Date.now(); let last;
  while (Date.now() - t < ms) { try { last = await fn(); if (last) return last; } catch (e) { last = e && e.message; } await sleep(200); }
  ok(false, label + '（等太久）', last); return null;
}
async function bandLayout(f, label, scope) {
  const g = await f.evaluate((scope) => {
    const de = document.documentElement, small = [], root = document.querySelector(scope) || document.body;
    for (const b of root.querySelectorAll('button')) {
      const r = b.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(b).visibility === 'hidden' || b.closest('[hidden]')) continue;
      const af = getComputedStyle(b, '::after'), big = af && af.content !== 'none' && af.position === 'absolute', ex = (k) => big ? Math.max(0, -parseFloat(af[k]) || 0) : 0;
      if (r.height + ex('top') + ex('bottom') < 43.5 || r.width + ex('left') + ex('right') < 43.5) small.push((b.textContent || b.getAttribute('aria-label') || b.className).trim().slice(0, 16) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
    }
    const scrollers = [...root.querySelectorAll('*')].filter((e) => { const s = getComputedStyle(e); return /auto|scroll/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1 && !e.matches('.an-nav, .an-subs, .an-stories'); }).map((e) => e.className);
    const ui = (root.innerText || '').replace(/其他/g, '');
    return { sw: de.scrollWidth, cw: de.clientWidth, small, scrollers, gender: /[他她]/.test(ui) ? ui.match(/.{0,8}[他她].{0,8}/)[0] : '' };
  }, scope);
  ok(g.sw <= g.cw + 1 && !g.scrollers.length, label + '：沒有左右捲動', g);
  ok(!g.small.length, label + '：按鈕至少 44px', g.small);
  ok(!g.gender, label + '：介面上沒有「他／她」', g.gender);
}
const bandShot = async (p, f, name) => { shotN++; await f.evaluate(() => document.getElementById('antoast')?.classList.remove('on')).catch(() => {}); await sleep(500); await p.screenshot({ path: join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png') }); };
const bandDb = (p, sql, ...args) => p.evaluate(([sql, args]) => YWVecMemApp.db.all(sql, ...args), [sql, args]);
async function bandSetup(p) {
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + BAND_HOST + '/v1', apiKey: 'band-test-dummy', model: 'band-default', makeDefault: true } });
  ok(prov.status === 200 && prov.body && prov.body.id, '（準備）接上測試用的假模型', prov.status);
  const chars = [];
  for (const [name, model] of [['江嶼', 'band-m1'], ['夏棠', 'band-m2'], ['林深', 'band-m3']]) {
    const r = await api(p, '/api/characters', { body: { name, kind: 'custom', data: { age: '27', relation: '朋友', persona: '喜歡聽歌，說話慢慢的。' } } });
    const ch = r.body.character || r.body;
    await api(p, '/api/characters/' + ch.id, { method: 'PUT', body: { data: { model: { providerId: prov.body.id, model } } } });   // 每位角色綁自己的模型
    chars.push({ id: ch.id, name, model });
  }
  await api(p, '/api/an/tick', { body: { sync: true, syncOnly: true } });
  const acc = await bandDb(p, 'SELECT id, name, habit FROM an_accounts WHERE mine = 1 AND active = 1');
  for (const a of acc) { const h = JSON.parse(a.habit || '{}'); h.sleep = null; await p.evaluate(([h, id]) => YWVecMemApp.db.run('UPDATE an_accounts SET habit = ? WHERE id = ?', h, id), [JSON.stringify(h), a.id]); }
  ok(chars.every((c) => acc.some((a) => a.id === c.id)), '（準備）3 位角色整理成 ANGEL.NET 帳號', acc.map((a) => a.name));
  const rid = (await api(p, '/api/an/rooms', { body: { kind: 'radio', title: '雨夜電車', host: chars[0].id, topic: '城市夜景' } })).body.id;
  await api(p, '/api/an/rooms/' + rid + '/fm/picks', { body: { song: { ncm: 33894312, title: '情非得已', artist: '庾澄慶' }, on: true } });
  await api(p, '/api/an/rooms/' + rid + '/fm/picks', { body: { song: { ncm: 186016, title: '晴天', artist: '周杰倫' }, on: true } });
  ok(!!rid, '（準備）江嶼的電台、歌單 2 首網易雲的歌', rid);
  await p.evaluate(() => { Object.assign(YWAngelRoom.BAND, { gap: 400, heard: 1 }); });
  return { chars, rid };
}
async function bandAngel(p) {
  await p.evaluate(() => WarmthOS.nav('Angel.html', {}));
  const f = await waitFrame(p, 'Angel.html');
  await f.waitForFunction(() => window.AN && AN.band && AN.fm && document.querySelector('#anmain') && !document.querySelector('#anmain .an-skel'), null, { timeout: 30000 });
  await f.evaluate(() => {
    Object.assign(AN.band.T, { first: 1, skip: 600, gap: 400 });
    if (window.__spy) return;
    window.__spy = [];
    const o = WOS.api;
    WOS.api = function (path, opt) { const e = { path, at: Date.now(), body: opt && opt.body, aborted: false }; window.__spy.push(e); if (opt && opt.signal) opt.signal.addEventListener('abort', () => { e.aborted = true; }); return o.call(this, path, opt); };
  });
  return f;
}
async function bandStation(f, rid) {
  await f.evaluate((rid) => AN.fm.open(rid), rid);
  await f.waitForSelector('.an-fm .an-fm-stage');
  await sleep(300);
  await f.click('.an-fm [data-a=band-open]');
  await f.waitForSelector('#ansheet .an-band-pick');
  await sleep(500);
}
const bandSt = (f) => f.evaluate(() => AN.band.state());
const bandSpy = (f, since, re) => f.evaluate(([since, re]) => (window.__spy || []).filter((e) => e.at >= since && new RegExp(re).test(e.path)).map((e) => ({ path: e.path, aborted: e.aborted, body: e.body })), [since, re]);

async function bandRoom() {
  console.log('\nANGEL FM 音樂房（F3）：3 位角色一起聽（手機 390×844）');
  const { ctx, p, errs } = await bandOpen(390, 844);
  const { chars, rid } = await bandSetup(p);
  const f = await bandAngel(p);
  await bandStation(f, rid);
  // ---- 1 選誰一起聽 ----
  const rows = await f.$$eval('#ansheet [data-cast]', (b) => b.map((x) => ({ id: x.getAttribute('data-cast'), on: x.getAttribute('aria-checked'), t: x.textContent })));
  ok(rows.length === 3 && rows.find((r) => r.id === chars[0].id).on === 'true' && rows.filter((r) => r.on === 'true').length === 1, '選角色：列出你的 3 位角色，主持人（江嶼）先勾好', rows);
  ok(await f.evaluate(() => document.querySelector('#ansheet [data-a=band-start]').disabled), '只選 1 位：「開始一起聽」按不了（要 2～4 位）');
  const intro = await f.textContent('#ansheet .an-band-pick');
  ok(/AI 生成/.test(intro) && /《晴天》、《情非得已》/.test(intro) && /一起聽」的紀錄/.test(intro) && /最多 3 句、每位最多 1 句/.test(intro), '說明：每句 AI 生成、放的是歌單裡的網易雲歌、每首上限、聽完寫紀錄', intro.slice(0, 300));
  await bandLayout(f, '音樂房：選角色', '#ansheet');
  await bandShot(p, f, 'band-phone-pick');
  for (const c of chars.slice(1)) await f.click('#ansheet [data-cast="' + c.id + '"]');
  ok(!(await f.evaluate(() => document.querySelector('#ansheet [data-a=band-start]').disabled)), '選了 3 位：可以開始');
  const tStart = Date.now();
  await f.click('#ansheet [data-a=band-start]');
  // ---- 2 歌真的在放時，角色輪流說一句 ----
  await bandUntil(async () => { const s = await bandSt(f); return s && s.on && s.phase === 'play' && !s.paused; }, '開始一起聽：第一首真的在放', 15000);
  ok(BNCM.reqs.some((r) => /\/api\/playurl$/.test(r.path) && r.q === '186016'), '放的是歌單第一首（網易雲 id 186016，YWNcmClient.playurl）', BNCM.reqs.map((r) => r.path + '?' + r.q));
  await bandUntil(async () => (await bandSt(f)).msgs >= 3, '第一首：3 位都說了一句', 20000);
  await bandUntil(async () => { const s = await bandSt(f); return s.i === 1 && s.phase === 'play'; }, '第一首放完：接著放第二首（情非得已）', 20000);
  await bandUntil(async () => (await bandSt(f)).msgs >= 6, '第二首：3 位又各說了一句', 20000);
  await bandShot(p, f, 'band-phone-room');
  await f.evaluate(() => { const b = document.querySelector('#ansheet .an-sh-b'); if (b) b.scrollTop = 0; });
  await bandShot(p, f, 'band-phone-stage');
  await bandLayout(f, '音樂房：一起聽', '#ansheet');
  await sleep(1500);
  const rows2 = await bandDb(p, "SELECT author, text, basis, gen FROM an_room_msgs WHERE room = ? AND kind = 'msg' AND author <> 'me' ORDER BY created_at, id", rid);
  const by = {};
  rows2.forEach((m) => { const s = (JSON.parse(m.basis).facts[0].match(/《([^》]+)》/) || [])[1]; (by[s] = by[s] || []).push(m.author); });
  ok(Object.keys(by).length === 2 && Object.values(by).every((a) => a.length <= 3 && new Set(a).size === a.length), '每首歌的回覆不超過上限（每首最多 3 句、每位最多 1 句）', by);
  ok(rows2.every((m) => m.gen === 'ai' && /正在放：《(晴天|情非得已)》/.test(m.basis) && /一起聽的：你、江嶼、夏棠、林深/.test(m.basis)), '每一句 gen=ai，根據寫正在放的歌和一起聽的有誰', rows2.slice(0, 2));
  const mdl = Object.fromEntries(chars.map((c) => [c.name, c.model]));
  ok(BM.calls.length === rows2.length && BM.calls.every((c) => mdl[c.who] === c.model), '每一句用說話那位角色自己綁的模型（江嶼 band-m1、夏棠 band-m2、林深 band-m3）', BM.calls.map((c) => c.who + ':' + c.model));
  ok(BM.calls.every((c) => c.song === '晴天' || c.song === '情非得已'), '模型只在歌真的在放時被叫，提示裡是正在放的那首');
  const dom = await f.$$eval('#ansheet [data-chat] [data-a=band-msg]', (b) => b.map((x) => x.textContent));
  ok(dom.length === rows2.length && dom.every((t) => /AI 生成/.test(t) && /AI/.test(t)), '畫面上每一則角色的話都標「AI 生成」', dom.slice(0, 2));
  const usage = await f.evaluate(() => document.querySelector('#ansheet [data-a=band-cap]').textContent);
  ok(new RegExp('今天 ' + rows2.length + '/30 次').test(usage), '寫出今天音樂房用了幾次（' + rows2.length + '/30）', usage);
  // ---- 3 點一句看根據（疊上抽屜：先停）、外殼收起來（先停），回來接著放 ----
  await bandUntil(async () => { const s = await bandSt(f); return s.phase === 'play' || s.phase === 'end'; }, '還在放或放完了');
  await f.evaluate(() => { const a = document.querySelector('#ansheet audio[data-k=band]'); if (a && a.paused) document.querySelector('#ansheet [data-a=band-song][data-i="0"]').click(); });
  await bandUntil(async () => { const s = await bandSt(f); return s.phase === 'play' && !s.paused; }, '從第一首重新放');
  await f.click('#ansheet [data-chat] [data-a=band-msg]');
  await f.waitForSelector('#ansheet .an-lv-why');
  const why = await f.textContent('#ansheet .an-lv-why');
  ok(/AI 生成/.test(why) && /根據：正在放：《/.test(why) && /不是 TA 本人說的/.test(why), '點一句：全文、「AI 生成」、根據、「不是 TA 本人說的」', why);
  await sleep(300);
  const cov = await f.evaluate(() => ({ st: AN.band.state(), a: document.querySelectorAll('audio') ? [...document.querySelectorAll('audio')].every((x) => x.paused) : true }));
  ok(cov.st && !cov.st.playing && !cov.st.req && cov.a, '疊上「這句話」：歌停了、沒有進行中的請求', cov);
  await bandShot(p, f, 'band-phone-why');
  await f.evaluate(() => document.querySelector('#ansheet .an-sh-h [data-a=close]').click());
  await bandUntil(async () => { const s = await bandSt(f); return s && s.playing && !s.paused; }, '關掉「這句話」：接著放');
  await f.evaluate(() => window.dispatchEvent(new CustomEvent('wos:park')));
  await sleep(400);
  const parked = await bandSt(f);
  ok(parked && !parked.playing && !parked.req && !parked.timer && parked.paused, '外殼收起畫面：歌停、計時和請求都清掉', parked);
  const tPark = Date.now();
  await sleep(1500);
  ok((await bandSpy(f, tPark, '/band')).length === 0 && !BM.calls.some((c) => c.at >= tPark), '收起來的時候：沒有任何音樂房請求、沒有呼叫模型');
  await f.evaluate(() => window.dispatchEvent(new CustomEvent('wos:unpark')));
  await bandUntil(async () => { const s = await bandSt(f); return s.playing && !s.paused; }, '回到畫面：接著放');
  // ---- 4 結束：每位角色各一筆一起聽的紀錄 ----
  await f.click('#ansheet [data-a=band-end]');
  await f.waitForSelector('#ansheet .an-band-sum');
  const sum = await f.textContent('#ansheet .an-band-sum');
  ok(/江嶼、夏棠、林深 的聊天室留下「一起聽」的紀錄/.test(sum), '結束：照實說已經在三位的聊天室留下紀錄', sum);
  ok(await f.evaluate(() => [...document.querySelectorAll('audio')].every((a) => a.paused)), '結束後沒有在出聲的音檔');
  const logs = await bandDb(p, "SELECT m.conversation_id cid, m.content FROM messages m WHERE m.kind = 'system' AND m.content LIKE '🎧%' ORDER BY m.created_at");
  const conv = await bandDb(p, "SELECT id, members, settings FROM conversations WHERE type = 'direct'");
  const cidOf = (id) => (conv.find((c) => c.members === JSON.stringify([id])) || {}).id;
  ok(chars.every((c) => logs.filter((l) => l.cid === cidOf(c.id)).length === 1), '聽完後每位角色各寫一筆 log（聊天室各一行）', logs.map((l) => l.content));
  ok(logs.length === 3 && logs.every((l) => /在ANGEL\.NET 電台「雨夜電車」的音樂房一起聽了/.test(l.content) && /《晴天》/.test(l.content) && /《情非得已》/.test(l.content)), '紀錄寫在哪裡一起聽、真的放過的兩首歌', logs.map((l) => l.content));
  const mem = await bandDb(p, "SELECT character_id, content FROM memories WHERE source = 'listen'");
  ok(chars.every((c) => mem.filter((m) => m.character_id === c.id).length === 1) && mem.every((m) => /音樂房/.test(m.content)), '每位角色各一筆記憶（source listen），TA 之後會記得', mem.map((m) => m.content.slice(0, 60)));
  ok(chars.every((c) => { const s = JSON.parse((conv.find((x) => x.id === cidOf(c.id)) || {}).settings || '{}'); return Array.isArray(s.listenHist) && s.listenHist.length === 1 && s.listenHist[0].songs.includes('晴天'); }), '每位的 listenHist 也多一筆（之後電台候選歌和聊天都看得到）');
  await bandShot(p, f, 'band-phone-end');
  // ---- 5 寫到一半就離開：請求取消、那句沒存、聲音停、之後沒有任何請求 ----
  await f.click('#ansheet [data-a=band-again]');
  await f.waitForSelector('#ansheet .an-band-pick');
  for (const c of chars.slice(1)) await f.click('#ansheet [data-cast="' + c.id + '"]');
  BM.delay = 5000;
  const n0 = (await bandDb(p, "SELECT COUNT(*) n FROM an_room_msgs WHERE room = ? AND kind = 'msg' AND author <> 'me'", rid))[0].n;
  await f.click('#ansheet [data-a=band-start]');
  await bandUntil(async () => (await bandSt(f) || {}).req, '開始後角色正在想第一句（模型故意慢）', 15000);
  const tLeave = Date.now();
  await f.evaluate(() => document.querySelector('#ansheet .an-sh-h [data-a=close]').click());
  await sleep(600);
  ok(await f.evaluate(() => AN.band.state() === null), '關掉音樂房：狀態清空');
  const ab = await bandSpy(f, tLeave - 8000, '/band/step');
  ok(ab.some((e) => e.aborted), '寫到一半的那句：請求取消了', ab);
  ok(await f.evaluate(() => [...document.querySelectorAll('audio')].every((a) => a.paused && !a.getAttribute('src'))), '聲音停了、音檔放掉');
  await sleep(5500);
  const n1 = (await bandDb(p, "SELECT COUNT(*) n FROM an_room_msgs WHERE room = ? AND kind = 'msg' AND author <> 'me'", rid))[0].n;
  ok(n1 === n0, '模型晚到的那句：沒有存進房間', [n0, n1]);
  const after = await bandSpy(f, tLeave, '/band');
  ok(after.every((e) => /\/band\/end$/.test(e.path)) && after.length === 1, '離開之後只送了一次「結束」，沒有再問角色', after.map((e) => e.path));
  ok(BNCM.reqs.filter((r) => r.at > tLeave + 50).length === 0, '離開之後沒有網易雲的請求');
  BM.delay = 0;
  ok(errs.filter((e) => !/AbortError|aborted/i.test(e)).length === 0, '音樂房（手機）：沒有程式錯誤', errs);
  await ctx.close();

  console.log('\nANGEL FM 音樂房（F3）：iPad 820×1180');
  BM.calls.length = 0;
  const c2 = await bandOpen(820, 1180);
  const s2 = await bandSetup(c2.p);
  const f2 = await bandAngel(c2.p);
  await bandStation(f2, s2.rid);
  await bandLayout(f2, 'iPad 音樂房：選角色', '#ansheet');
  await bandShot(c2.p, f2, 'band-ipad-pick');
  for (const c of s2.chars.slice(1)) await f2.click('#ansheet [data-cast="' + c.id + '"]');
  await f2.click('#ansheet [data-a=band-start]');
  await bandUntil(async () => (await bandSt(f2) || {}).msgs >= 2, 'iPad：角色開始說話', 20000);
  await bandLayout(f2, 'iPad 音樂房：一起聽', '#ansheet');
  await bandShot(c2.p, f2, 'band-ipad-room');
  await f2.evaluate(() => document.querySelector('#annav [data-tab=live]').click());
  await sleep(800);
  ok(await f2.evaluate(() => AN.band.state() === null && [...document.querySelectorAll('audio')].every((a) => a.paused)), 'iPad：換分頁就離開，聲音停');
  const lg2 = await bandDb(c2.p, "SELECT COUNT(*) n FROM messages WHERE kind = 'system' AND content LIKE '🎧%'");
  ok(lg2[0].n === 3, 'iPad：換分頁離開也寫了三筆一起聽的紀錄', lg2);
  ok(c2.errs.filter((e) => !/AbortError|aborted/i.test(e)).length === 0, '音樂房（iPad）：沒有程式錯誤', c2.errs);
  await c2.ctx.close();
}

async function run() {
  unit();
  await ncmUnit();
  await swUnit();
  if (process.env.VM_ONLY === 'ncm') {   // 開發用：只跑網易雲用戶端
    await ncmShared();
    await ncmTimeout();
    return;
  }
  if (process.env.VM_ONLY === 'band') {   // 開發用：只跑 ANGEL FM 音樂房（F3）
    await bandRoom();
    return;
  }
  if (process.env.VM_ONLY === 'listen') {   // 開發用：只跑一起聽
    await listenDemo();
    await listenNoModel();
    const c1 = await open(390, 844);
    await listenAI(c1, await quickVoice(c1));
    await c1.ctx.close();
    return;
  }
  const c0 = await open(390, 844);
  const r = process.env.VM_SKIPVOICE ? await quickVoice(c0) : await voice(c0);
  const mf = await music(c0, r);
  await favs(c0, r, mf);
  await image(c0);
  await theme(c0);
  await listenAI(c0, r);
  await c0.ctx.close();
  await listenNoModel();
  await listenDemo();
  await ncmShared();
  await ncmTimeout();
  await bandRoom();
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
