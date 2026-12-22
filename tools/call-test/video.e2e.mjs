// 視訊通話：外語原文與中文並列、彈幕、讓 TA 看見我、留影與抓拍、TA 打視訊來。
//   用法：PLAYWRIGHT_MODULE=… node tools/call-test/video.e2e.mjs      截圖：SHOT_DIR
// 模型是假的（只在這個瀏覽器裡），把送出去的內容記下來——「關掉就一張都不傳」看的是真的送出去的東西。
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {localBrowser} from '../check/browser-fixture.mjs';

const SHOTS = process.env.SHOT_DIR || join(tmpdir(), 'warmth-video'); mkdirSync(SHOTS, {recursive: true});
const W = +(process.env.W || 390), H = +(process.env.H || 844), TAG = process.env.TAG || 'p';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0; const bad = [];
const ok = (c, label, detail) => { if (c) { pass++; console.log('  ✓ ' + label); } else { bad.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + JSON.stringify(detail).slice(0, 900))); } };
const until = async (fn, n) => { for (let i = 0; i < (n || 60); i++) { const v = await fn(); if (v) return v; await sleep(200); } return null; };

const {base, browser, context, page: p, srv} = await localBrowser({width: W, height: H}, ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']);
const HOST = 'llm.video.invalid', LLM = {calls: [], replies: [], slow: 0};
const cors = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*'};
await context.route('**/' + HOST + '/**', async (route) => {
  const req = route.request();
  if (req.method() === 'OPTIONS') return route.fulfill({status: 204, headers: cors});
  if (/\/models/.test(req.url())) return route.fulfill({status: 200, headers: {'content-type': 'application/json', ...cors}, body: JSON.stringify({object: 'list', data: [{id: 'gpt-4o', object: 'model'}]})});
  let b = {}; try { b = JSON.parse(req.postData() || '{}'); } catch { b = {}; }
  const m = b.messages || [], sys = m.filter((x) => x.role === 'system').map((x) => typeof x.content === 'string' ? x.content : JSON.stringify(x.content)).join('\n'), last = m.filter((x) => x.role === 'user').slice(-1)[0] || {content: ''};
  const imgs = JSON.stringify(m).split('"image_url"').length - 1, t = typeof last.content === 'string' ? last.content : JSON.stringify(last.content);
  const json = !!b.response_format;
  LLM.calls.push({sys, t, imgs: Math.round(imgs / 2) || (imgs ? 1 : 0), raw: imgs, stream: !!b.stream});
  if (LLM.slow && b.stream) await sleep(LLM.slow);
  const hit = [...LLM.replies].reverse().find((r) => t.includes(r[0])), text = json ? '{}' : hit ? hit[1] : '嗯，我在。';
  if (b.stream) return route.fulfill({status: 200, headers: {'content-type': 'text/event-stream; charset=utf-8', ...cors}, body: 'data: ' + JSON.stringify({id: 'x', object: 'chat.completion.chunk', model: b.model, choices: [{index: 0, delta: {content: text}, finish_reason: null}]}) + '\n\ndata: ' + JSON.stringify({id: 'x', object: 'chat.completion.chunk', model: b.model, choices: [{index: 0, delta: {}, finish_reason: 'stop'}]}) + '\n\ndata: [DONE]\n\n'});
  return route.fulfill({status: 200, headers: {'content-type': 'application/json', ...cors}, body: JSON.stringify({id: 'x', object: 'chat.completion', model: b.model, choices: [{index: 0, message: {role: 'assistant', content: text}, finish_reason: 'stop'}]})});
});
const errs = []; p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 240)));
await p.addInitScript(() => {
  if (window !== top) return;
  Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', {get: () => ({}), set() {}});
  if (sessionStorage.getItem('__s')) return;
  Object.assign(localStorage, {'warmth.intro.v3': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', yw_call_idle: 'off',
    'warmth.intro.settings': JSON.stringify({v: 3, theme: 'gothic'}), yowen_session: JSON.stringify({id: 'u_test', login: 'tester', nick: '測試'})});
  sessionStorage.setItem('__s', '1'); sessionStorage.setItem('warmth.intro.session', '1');
});
const boot = async () => { await p.goto(base + '/index.html?from=intro'); await p.waitForFunction(() => window.WarmthOS && window.__yuwenLocal && document.querySelector('.wos-win.ready'), null, {timeout: 60000}); await sleep(800); };
const api = (path, body, method) => p.evaluate(async ([path, body, method]) => { const r = await fetch(path, body || method ? {method: method || 'POST', headers: {'Content-Type': 'application/json'}, body: body ? JSON.stringify(body) : undefined} : undefined); let j = null; try { j = await r.json(); } catch { j = null; } return {status: r.status, body: j}; }, [path, body || null, method || '']);
const btn = (re) => p.evaluate((re) => { const b = [...document.querySelectorAll('#root .call button')].find((x) => new RegExp(re).test(x.textContent || '')); if (!b) return false; b.click(); return true; }, re);
const say = async (t) => { if (!(await p.$('#root .call input[placeholder^="打字"]'))) { await btn('^打字$'); await sleep(350); } await p.fill('#root .call input[placeholder^="打字"]', t); await p.press('#root .call input[placeholder^="打字"]', 'Enter'); };
const X = () => p.evaluate(() => window.YWCallExtra.state);
const callNow = (id) => api('/api/calls/' + id).then((r) => r.body);
const shot = async (n) => { await p.evaluate(() => document.querySelectorAll('.ywt-hint').forEach((h) => { h.style.display = 'none'; })); await sleep(250); await p.screenshot({path: join(SHOTS, TAG + '-' + n + '.png')}); };
const small = () => p.evaluate(() => [...document.querySelectorAll('#root .call button')].filter((b) => b.offsetParent && getComputedStyle(b).visibility !== 'hidden').map((b) => { const r = b.getBoundingClientRect(); return [b.textContent.trim().slice(0, 8), Math.round(r.width), Math.round(r.height), Math.round(r.left), Math.round(r.right)]; }).filter((r) => r[1] < 40 || r[2] < 40 || r[3] < 0 || r[4] > innerWidth));

try {
  await boot();
  ok((await api('/api/providers', {kind: 'openai', name: '測試模型', baseUrl: 'https://' + HOST + '/v1', apiKey: 'dummy', model: 'gpt-4o', vision: true, makeDefault: true})).status === 200, '（準備）假模型');
  await api('/api/user', {onboarded: true}, 'PUT'); await sleep(900);
  await boot();
  const zh = (await api('/api/characters', {name: '小雪', data: {opening: '你好。', persona: '冷淡但很照顧人。'}})).body.character;
  const jp = (await api('/api/characters', {name: '葵', data: {opening: 'こんにちは。', persona: '明るい。', nativeLang: {code: 'ja', only: true, subs: true}}})).body.character;
  await sleep(600);

  // ---------- TA 打視訊來 ----------
  console.log('\nTA 打視訊來');
  LLM.replies.push(['你打電話給對方', '〔開心〕看到你了。']);
  LLM.replies.push(['芒果', '〔撒嬌〕芒果又把紙箱咬爛了喔？牠真的很會。你有沒有唸牠？']);
  const ring = (await api('/api/characters/' + zh.id + '/call-me', {video: true})).body;
  ok(ring && ring.video === true && ring.status === 'ringing', '這通是視訊', ring);
  await until(() => p.$('[data-a="answerVideo"]')); await sleep(900);
  const isl = await until(() => p.evaluate(() => { const b = document.querySelector('[data-a="answerVideo"]'); return b ? {t: b.closest('.isl-v').innerText, n: b.closest('.isl-acts').querySelectorAll('button').length, w: b.offsetWidth} : null; }));
  ok(isl && /視訊來電|靜音視訊/.test(isl.t) && isl.n === 3 && isl.w >= 40, '靈動島：看得出是視訊（勿擾時段也是），拒絕、只用語音、開鏡頭三個選擇', isl);
  await shot('ring-island');
  await p.evaluate((id) => WarmthOS.openApp('#/call/' + id), ring.id);
  const inv = await until(() => p.evaluate(() => { const c = document.querySelector('#root .call'); return c && /視訊接聽/.test(c.innerText) ? c.innerText : null; }));
  ok(inv && /邀請你視訊通話/.test(inv) && /語音接聽/.test(inv) && /拒接/.test(inv), '來電畫面寫「視訊」，可以只用語音接', inv);
  await shot('ring-screen');
  await btn('視訊接聽');
  ok(await until(async () => (await X()).on, 80), '按「視訊接聽」：接通後鏡頭自己打開', await X());
  let s = await until(async () => { const x = await X(); return x.bubbles.some((b) => /看到你了/.test(b.t)) ? x : null; });
  ok(s && s.sight === 'on', '看得到的時候寫「TA 看得到」', s);
  ok(await p.evaluate(() => document.querySelector('.call').classList.contains('yx-danmu') && document.querySelector('.yx-see').innerText.includes('TA 看得到')), '說的話變成彈幕、眼睛鍵寫清楚現在看得到');
  ok(s && s.bubbles[0].t.includes('開心') && !/[〔〕]/.test(s.bubbles[0].t), '彈幕帶著這一句的情緒，沒有標記符號', s && s.bubbles);
  const y0 = (await X()).bubbles[0].y; await sleep(900); const y1 = (await X()).bubbles[0]?.y ?? 999;
  ok(y1 > y0 + 4, '彈幕一直慢慢往上飄', [y0, y1]);

  // ---------- 說話、看得到 ----------
  LLM.calls.length = 0;
  await say('芒果今天又把紙箱咬爛了');
  await until(() => LLM.calls.some((c) => c.t.includes('芒果')));
  let c = LLM.calls.find((x) => x.t.includes('芒果'));
  ok(c && c.raw > 0 && /這一刻的畫面/.test(c.t), '開著：這一句帶了一張當下的畫面', c && [c.raw, c.t.slice(-120)]);
  s = await until(async () => { const x = await X(); return x.bubbles.some((b) => /唸牠/.test(b.t)) && x.bubbles.some((b) => b.me) ? x : null; });
  ok(!!s, '你說的和 TA 說的都在彈幕上', s);
  ok(s && s.bubbles.every((b, i, a) => !i || a[i - 1].y > b.y), '新的在下面，舊的被往上推，不會疊在一起', s && s.bubbles.map((b) => b.y));
  await sleep(500); await shot('danmaku');
  ok(!(await small()).length, '按鍵都在畫面裡而且至少 40px', await small());

  // ---------- 關掉「讓 TA 看見我」 ----------
  console.log('\n讓 TA 看見我');
  await p.click('.yx-see'); await sleep(300);
  s = await X();
  ok(s.sight === 'off' && await p.evaluate(() => localStorage.getItem('yw_call_see') === 'off' && /TA 看不到/.test(document.querySelector('.yx-see').innerText)), '點一下眼睛：寫「TA 看不到」', s);
  await shot('see-off');
  LLM.calls.length = 0; LLM.replies.push(['你看得到我嗎', '現在看不到你。']);
  await say('你看得到我嗎');
  c = await until(() => LLM.calls.find((x) => x.t.includes('你看得到我嗎')));
  ok(c && c.raw === 0 && /關掉了/.test(c.t), '關著：一張圖都沒有送出去，而且告訴 TA 看不到', c && [c.raw, c.t.slice(-160)]);
  await sleep(1200);

  // ---------- 留影 ----------
  console.log('\n通話留影');
  await p.click('.yx-cam');
  s = await until(async () => { const x = await X(); return x.shots === 1 ? x : null; });
  ok(s && await p.evaluate(() => /TA 看不到/.test(document.querySelector('.yx-tray').innerText)), '關著拍：照片留著，寫「TA 看不到」', s && await p.evaluate(() => document.querySelector('.yx-tray')?.innerText));
  await p.click('.yx-see'); await sleep(300);
  ok(await p.evaluate(() => /跟下一句一起給 TA 看/.test(document.querySelector('.yx-tray').innerText)), '再打開：改成「跟下一句一起給 TA 看」');
  await p.click('.yx-cam'); await until(async () => (await X()).shots === 2);
  await sleep(500); await shot('photo-tray');
  await p.click('.yx-pic button[data-i="0"]');
  await until(async () => (await X()).shots === 1);
  let rec = await callNow(ring.id);
  ok(rec.shots.length === 1 && rec.shots[0].st === 'wait', '按 ✕：那張從這通電話刪掉', rec.shots);
  LLM.calls.length = 0; LLM.replies.push(['這件好看嗎', '〔害羞〕好看啦……[[snap]]']);
  await say('這件好看嗎');
  c = await until(() => LLM.calls.find((x) => x.t.includes('這件好看嗎')));
  ok(c && c.raw > 0 && /按相機拍下來給你看的照片/.test(c.t), '下一句帶著照片一起送', c && [c.raw, c.t.slice(-120)]);
  ok(!/\[\[snap\]\]/.test(c.sys), '沒打開抓拍：提示詞裡沒有這個能力');
  await until(async () => (await callNow(ring.id)).transcript.some((l) => /好看啦/.test(l.text)));
  rec = await callNow(ring.id);
  let ln = rec.transcript.find((l) => /這件好看嗎/.test(l.text));
  ok(ln && ln.shots.length === 1 && ln.shots[0].seen === 1 && (await X()).shots === 0, '紀錄裡那一句帶著照片，而且記得 TA 真的看過', ln);
  await sleep(800);
  ok(!(await callNow(ring.id)).shots.some((x) => x.by === 'char'), '抓拍沒開：TA 寫了標記也不會拍');

  // ---------- TA 抓拍 ----------
  await p.evaluate(() => localStorage.setItem('yw_call_snap', 'on'));
  LLM.replies.push(['看我這邊', '別動，我拍一張。[[snap]]']); LLM.calls.length = 0;
  await say('看我這邊');
  ok(await until(() => p.evaluate(() => !!document.querySelector('.yx-snap.in'))), '打開抓拍：TA 拍了會跳出那一張');
  ok(/\[\[snap\]\]/.test((LLM.calls.find((x) => x.t.includes('看我這邊')) || {}).sys || ''), '打開之後提示詞才教 TA 怎麼拍');
  await sleep(500); await shot('ta-snap');
  rec = await callNow(ring.id);
  ok(rec.transcript.some((l) => l.who === 'char' && (l.shots || []).some((x) => x.by === 'char')) && !rec.transcript.some((l) => /snap/.test(l.text)), 'TA 拍的也留在紀錄，字幕沒有標記', rec.transcript.slice(-2));
  await p.click('.yx-snap [data-k="del"]');
  ok(await until(async () => !(await callNow(ring.id)).shots.some((x) => x.by === 'char')), '按「刪掉」：TA 拍的那張不見了');
  await sleep(600);
  const alb = await p.evaluate(() => window.WarmthAlbum.all().then((l) => l.map((x) => [x.origin, x.name])));
  ok(alb.length === 1 && /視訊時拍的/.test(alb[0][1]), '相簿只剩留著的那一張', alb);

  // ---------- TA 剛拍完就被打斷：照片不會跟著那句話不見 ----------
  await sleep(300);
  await p.evaluate(async (id) => { const r = await fetch('/api/calls/' + id); const c = await r.json(); return c; }, ring.id);
  const up = await p.evaluate(async (id) => { const c = document.createElement('canvas'); c.width = 40; c.height = 40; const b = await new Promise((r) => c.toBlob(r, 'image/jpeg')); const f = new FormData(); f.append('file', new File([b], 'x.jpg', {type: 'image/jpeg'})); return (await (await fetch('/api/upload', {method: 'POST', body: f})).json()).url; }, ring.id);
  await p.evaluate(() => { const n = Date.now; window.__now = n; Date.now = () => n() + 7e4; });      // 離上一張夠久才拍得了
  const cs = await api('/api/calls/' + ring.id + '/shot', {url: up, by: 'char'});
  await p.evaluate(() => { Date.now = window.__now; });
  ok(cs.status === 200, '（準備）TA 又拍了一張', cs);
  await p.evaluate(async (id) => { const r = await fetch('/api/calls/' + id + '/say', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({stream: true, text: '等等', heard: ''})}); await r.text(); }, ring.id);
  rec = await callNow(ring.id);
  ok(rec.transcript.some((l) => (l.shots || []).some((x) => x.url === up)), 'TA 拍完那句還沒唸就被打斷：照片還在紀錄裡', rec.transcript.slice(-4));
  await api('/api/calls/' + ring.id + '/shot/delete', {url: up});

  // ---------- 通話縮小 ----------
  await p.click('.yx-cam'); await until(async () => (await X()).shots === 1);
  const mini = await p.evaluate(() => { const b = [...document.querySelectorAll('.wos-pill, .wos-pill button')].find((x) => /縮小/.test(x.innerText)); if (b) b.click(); return !!b; });
  ok(mini && await until(() => p.evaluate(() => window.YWCall.viewHidden)), '縮小通話：看不到通話畫面了'); LLM.calls.length = 0;
  await p.evaluate(async (id) => { const r = await fetch('/api/calls/' + id + '/say', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({stream: true, idle: 1})}); await r.text(); }, ring.id);
  ok(LLM.calls.length > 0 && LLM.calls.every((x) => x.raw === 0) && !/\[\[snap\]\]/.test(LLM.calls[0].sys), '縮小的時候看不到「TA 看得到」的標示：一張畫面都不傳，也不能抓拍', LLM.calls.map((x) => [x.raw, x.t.slice(-80)]));
  const b0 = (await X()).bubbles.map((b) => b.y); await sleep(700); ok(JSON.stringify(b0) === JSON.stringify((await X()).bubbles.map((b) => b.y)), '縮小的時候彈幕不動（不耗電）', b0);
  await p.evaluate((id) => WarmthOS.openApp('#/call/' + id), ring.id);
  ok(await until(() => p.evaluate(() => !window.YWCall.viewHidden)) && await until(async () => (await X()).shots === 1) && await p.$('.yx-tray .yx-pic'), '回到通話：還沒送的照片還擺在那裡，可以拿掉', await X());
  if (!(await X()).on) { await btn('鏡頭關'); await until(async () => (await X()).on); }
  await sleep(400); await shot('back');
  // 重新掛上通話畫面（例如切身分頁、重新整理）：等著的照片從資料再擺出來
  await p.evaluate(() => { const v = window.YWCall.viewNode; document.dispatchEvent(new Event('yw:call-end')); window.YWCallExtra.view(); return !!v; });
  ok(await until(async () => (await X()).shots === 1), '畫面重掛：等著的照片會再擺出來，不會偷偷跟著送出去', await X());
  for (let i = 0; i < 3; i++) { await p.click('.yx-cam'); await until(async () => (await X()).shots === i + 2); }
  await p.click('.yx-cam'); await sleep(500);
  ok((await X()).shots === 4 && await p.evaluate(() => /一次最多給 TA 看 4 張/.test(document.querySelector('.yx-tray p')?.innerText || '')), '一次最多四張，滿了會說'); await shot('tray-full');
  LLM.calls.length = 0; await say('這四張你都看看');
  c = await until(() => LLM.calls.find((x) => x.t.includes('這四張')));
  ok(c && c.raw === (c.t.split('"image_url"').length - 1) && (c.t.match(/data:image/g) || []).length === 4, '四張都真的送給 TA', c && [c.raw, c.t.length]);
  ln = await until(async () => { const l = (await callNow(ring.id)).transcript.find((x) => /這四張/.test(x.text)); return l && l.shots.every((x) => x.seen) ? l : null; });
  ok(ln && ln.shots.length === 4, 'TA 回了之後才記成「看過」', ln);
  for (const x of (ln ? ln.shots : [])) { await api('/api/calls/' + ring.id + '/shot/delete', {url: x.url}); await p.evaluate((u) => window.YWCallExtra.forget(u), x.url); }

  // ---------- 沒等到回覆、關著的時候拍的 ----------
  const mk = (id) => p.evaluate(async (id) => { const c = document.createElement('canvas'); c.width = 60; c.height = 80; c.getContext('2d').fillRect(0, 0, 60, 80); const b = await new Promise((r) => c.toBlob(r, 'image/jpeg')); const f = new FormData(); f.append('file', new File([b], 'x.jpg', {type: 'image/jpeg'})); const u = (await (await fetch('/api/upload', {method: 'POST', body: f})).json()).url; await fetch('/api/calls/' + id + '/shot', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({url: u, by: 'user'})}); return u; }, id);
  const raw = (text, ms) => p.evaluate(async ([id, text, ms]) => { const a = new AbortController(); if (ms) setTimeout(() => a.abort(), ms); try { const r = await fetch('/api/calls/' + id + '/say', {method: 'POST', signal: a.signal, headers: {'content-type': 'application/json'}, body: JSON.stringify({stream: true, text, night: false})}); await r.text(); } catch { /* 中斷 */ } }, [ring.id, text, ms || 0]);
  const pics = (c) => c ? (c.t.match(/data:image/g) || []).length : -1, find = (s) => until(() => LLM.calls.find((x) => x.t.includes(s)), 20);
  const shotsOf = async (re) => (await callNow(ring.id)).transcript.filter((l) => l.who === 'user' && re.test(l.text)).flatMap((l) => l.shots || []);
  let u1 = await mk(ring.id); LLM.slow = 2500; LLM.calls.length = 0;
  await raw('斷線那句', 900); await find('斷線那句'); await sleep(300);
  let sh = await shotsOf(/斷線那句/);
  ok(sh.length === 1 && sh[0].sent && !sh[0].seen, '傳出去了但沒等到回覆：紀錄照實記「傳過」，不會說只留給自己', sh);
  LLM.slow = 0; await sleep(2600); LLM.calls.length = 0; await raw('剛剛斷掉了');
  ok(pics(await find('剛剛斷掉了')) === 1, '下一句再把那張一起給 TA', LLM.calls.map(pics));
  sh = await shotsOf(/斷線那句/); ok(sh[0] && sh[0].seen, 'TA 這次看到了，才記成看過', sh);
  await p.evaluate(() => localStorage.setItem('yw_call_see', 'off')); const u2 = await mk(ring.id); LLM.slow = 2500; LLM.calls.length = 0;
  await raw('關著拍的', 900); await find('關著拍的'); LLM.slow = 0; await sleep(2600);
  await p.evaluate(() => localStorage.removeItem('yw_call_see')); await sleep(200);
  await p.evaluate(async (id) => { const r = await fetch('/api/calls/' + id + '/say', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({stream: true, text: '關著拍的，後來又打開', join: 1})}); await r.text(); }, ring.id);
  sh = await shotsOf(/後來又打開/);
  ok(sh.length === 1 && sh[0].own && !sh[0].sent && !sh[0].seen && LLM.calls.every((x) => pics(x) < 2), '關著的時候說的那句帶的照片：之後打開也不會補送', [sh, LLM.calls.map(pics)]);
  for (const u of [u1, u2]) await api('/api/calls/' + ring.id + '/shot/delete', {url: u});
  // 裝置空間滿了、設定存不進去：關掉還是要真的關掉
  await p.evaluate(() => { const s = Storage.prototype.setItem; window.__set = s; Storage.prototype.setItem = function (k) { if (k === 'yw_call_see') throw new DOMException('full', 'QuotaExceededError'); return s.apply(this, arguments); }; });
  await p.click('.yx-see'); await sleep(200); LLM.calls.length = 0; await raw('存不進去');
  ok((await X()).sight === 'off' && pics(await find('存不進去')) === 0, '空間滿了、設定存不下：關掉還是一張都不傳', [await X(), LLM.calls.map(pics)]);
  await p.evaluate(() => { Storage.prototype.setItem = window.__set; }); await p.click('.yx-see'); await sleep(300);
  ok((await X()).sight === 'on', '再打開照常'); await sleep(300);

  // ---------- 掛斷之後的紀錄 ----------
  await p.click('.yx-cam'); await until(async () => (await X()).shots === 1);
  await btn('^掛斷$');
  rec = await until(async () => { const r = await callNow(ring.id); return r.status === 'ended' ? r : null; });
  ok(rec && rec.transcript.at(-1).text === '（拍了一張照片）' && rec.transcript.at(-1).shots.length === 1, '拍了還沒說話就掛斷：照片留在紀錄最後', rec && rec.transcript.at(-1));
  const cid = (await api('/api/conversations')).body.find((x) => x.type === 'direct' && x.members[0] === zh.id).id;
  await p.evaluate((n) => { sessionStorage.setItem('warmth.open.chat', n); WarmthOS.home && WarmthOS.home(); }, zh.id); await sleep(900);
  await p.evaluate((id) => WarmthOS.nav('Main.dc.html', {who: id, chat: id, id}), zh.id);
  const mf = await until(() => p.frames().find((f) => f.url().includes('/os/Main.dc.html')), 80); await sleep(2500);
  await mf.evaluate((id) => { const I = WOS.instance(), L = I.__live, k = Object.keys(L.charOf).find((x) => String(L.charOf[x].id) === String(id)); if (I.openChat) I.openChat(k); else I.setState({who: k, view: 'chat'}); }, zh.id); await sleep(1800);
  await mf.evaluate((id) => WOS.instance().__callRecord(WOS.instance().state.who, {id, dur: 0, lines: null, video: true, out: false, ts: Date.now()}, false), ring.id);
  await mf.waitForSelector('.kc-shot img', {timeout: 10000}); await sleep(900);
  const rc = await mf.evaluate(() => { const c = document.querySelector('.xm-sheet.in .xm-card'); const l = c.querySelector('.kc-log'); l.scrollTop = l.scrollHeight; return {t: c.innerText, n: c.querySelectorAll('.kc-shot').length, loaded: [...c.querySelectorAll('.kc-shot img')].every((i) => i.naturalWidth > 0)}; });
  ok(rc.n === 2 && rc.loaded && /視訊通話/.test(rc.t) && /你給 小雪 看的/.test(rc.t) && /只留給你自己/.test(rc.t), '聊天裡的通話紀錄看得到兩張照片，寫清楚誰看過', rc);
  await sleep(300); await shot('record');
  await mf.click('.kc-shot:last-child .kc-sdel >> nth=-1'); await sleep(200); await mf.evaluate(() => document.querySelector('.kc-sdel.sure').click());
  ok(await until(async () => (await callNow(ring.id)).shots.length === 1), '紀錄裡刪一張：真的刪掉');
  const ms = (await api('/api/conversations/' + cid + '/messages?limit=20')).body.find((m) => m.kind === 'call');
  ok(ms && ms.meta.video === true && ms.meta.transcript.reduce((n, l) => n + (l.shots || []).length, 0) === 1, '聊天裡那張通話卡片的內容也一起更新', ms && ms.meta.transcript.map((l) => [l.text, l.shots]));
  ok(await until(async () => (await p.evaluate(() => window.WarmthAlbum.all().then((l) => l.length))) === 1), '相簿那一張也一起刪掉');

  // ---------- 外語：原文與中文並列 ----------
  console.log('\n外語角色');
  LLM.replies.push(['對方打電話給你', '〔開心〕もしもし、会いたかったよ。[[zh 喂，我好想見你。]]']);
  const jc = (await api('/api/calls', {characterId: jp.id})).body;
  await p.evaluate(([id, line]) => { sessionStorage.setItem('yw.call.line.' + id, line); WarmthOS.openApp('#/call/' + id); }, [jc.call.id, jc.line]);
  const two = await until(() => p.evaluate(() => { const o = document.querySelector('.call .yc-orig'), b = document.querySelector('.call .subs>div:first-child'); return o && b && b.textContent ? {o: o.textContent, z: b.textContent, up: o.getBoundingClientRect().top < b.getBoundingClientRect().top, lang: o.lang} : null; }));
  ok(two && /会いたかった/.test(two.o) && /好想見你/.test(two.z) && two.up, '語音通話：原文小字在上、中文在下，同時看得到', two);
  await shot('bilingual');
  await btn('鏡頭關'); await until(async () => (await X()).on, 60); await sleep(400);
  LLM.replies.push(['吃飯了嗎', '〔調皮〕まだだよ。[[zh 還沒呢。]] 一緒に食べる？[[zh 要一起吃嗎？]]']);
  await say('吃飯了嗎');
  s = await until(async () => { const x = await X(); return x.bubbles.some((b) => /一緒に/.test(b.t) && /一起吃/.test(b.t)) ? x : null; });
  ok(!!s, '視訊的彈幕：同一顆裡原文和中文並列', s || await X());
  await sleep(400); await shot('danmaku-ja');
  await p.evaluate(() => { localStorage.setItem('yw_call_danmu', 'off'); dispatchEvent(new StorageEvent('storage', {key: 'yw_call_danmu'})); }); await sleep(300);
  ok(await p.evaluate(() => !document.querySelector('.yx-dm') && document.querySelector('.call .subs').getBoundingClientRect().height > 20), '關掉彈幕：回到固定的字幕');
  await btn('^掛斷$'); await sleep(900);

  // ---------- 主動來電改用視訊的開關 ----------
  console.log('\n可以打視訊的開關');
  let pv = (await api('/api/proactive')).body.chars.find((x) => x.id === zh.id);
  ok(pv && pv.videoOff === false, '預設：打來時可以是視訊', pv);
  const put = await api('/api/proactive', {chars: [{id: zh.id, videoOff: true}]}, 'PUT');
  pv = (await api('/api/proactive')).body.chars.find((x) => x.id === zh.id);
  const r2 = (await api('/api/characters/' + zh.id + '/call-me', {video: true})).body;
  ok(put.status === 200 && pv.videoOff === true && r2 && !r2.video, '關掉之後，TA 打來一律是語音', [put.status, pv.videoOff, r2]);
  await api('/api/calls/' + r2.id + '/decline', {});
  const zc = (await api('/api/conversations')).body.find((x) => x.type === 'direct' && x.members[0] === zh.id).id;
  LLM.calls.length = 0; await api('/api/conversations/' + zc + '/messages', {text: '打視訊過來'});
  const ask = await until(() => LLM.calls.find((x) => (x.sys + x.t).includes('打電話給對方（你答應了') || (x.sys + x.t).includes('打視訊給對方（你答應了')), 80);
  ok(ask && !/打視訊給對方（你答應了/.test(ask.sys + ask.t), '關掉之後請 TA 打視訊：TA 只會答應打電話，不會說了做不到', ask && ask.t.slice(-200));
  LLM.replies.push(['回覆前提醒', '〔心疼〕\n快進來。\n我去煮薑茶']); await sleep(1200);
  await api('/api/conversations/' + zc + '/messages', {text: '外面好冷'});
  await until(async () => { const l = (await api('/api/conversations/' + zc + '/messages?limit=8')).body.filter((m) => m.sender === zh.id && /快進來|薑茶|心疼/.test(m.content)); return l.some((m) => /薑茶/.test(m.content)); }, 100); await sleep(1500);
  const now = (await api('/api/conversations/' + zc + '/messages?limit=8')).body.filter((m) => m.sender === zh.id && /快進來|薑茶|心疼/.test(m.content));
  ok(now.length === 2 && now.every((m) => m.content.replace(/〔[^〕]*〕/g, '').trim() && (m.kind === 'voice' || !/[〔〕]/.test(m.content))), '聊天：情緒語氣自己放一行也不會變成空的一則，文字訊息看不到標記', [now.map((m) => [m.kind, m.content]), (await api('/api/conversations/' + zc + '/messages?limit=8')).body.map((m) => [m.sender, m.kind, m.content.slice(0, 40)]), LLM.calls.slice(-3).map((x) => x.t.slice(-80))]);
  ok(!errs.length, '沒有程式錯誤', errs.slice(0, 4));
} catch (e) { bad.push('測試中斷：' + (e && e.message)); console.error(e); await shot('crash').catch(() => {}); }
await browser.close(); srv.close();
console.log('\n截圖：' + SHOTS + '\n結果：' + pass + ' 項通過，' + bad.length + ' 項失敗');
if (bad.length) console.log('沒過的：\n  ' + bad.join('\n  '));
process.exit(bad.length ? 1 : 0);
