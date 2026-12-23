// 禮物：五檔心意禮物（通話與聊天都能送）、禮物商城、操作編號防重複扣款。
//   用法：PLAYWRIGHT_MODULE=… node tools/call-test/gifts.e2e.mjs      截圖：SHOT_DIR；W、H、TONE（mist／night）、TAG 可換尺寸與色調
// 模型是假的（只在這個瀏覽器裡）。扣款與份數看的是真的資料：背包、錢包餘額、聊天訊息。
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {localBrowser} from '../check/browser-fixture.mjs';

const SHOTS = process.env.SHOT_DIR || join(tmpdir(), 'warmth-gifts'); mkdirSync(SHOTS, {recursive: true});
const W = +(process.env.W || 390), H = +(process.env.H || 844), TAG = process.env.TAG || 'p';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0; const bad = [];
const ok = (c, label, detail) => { if (c) { pass++; console.log('  ✓ ' + label); } else { bad.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + JSON.stringify(detail).slice(0, 900))); } };
const until = async (fn, n) => { for (let i = 0; i < (n || 60); i++) { const v = await fn(); if (v) return v; await sleep(200); } return null; };

const {base, browser, context, page: p, srv} = await localBrowser({width: W, height: H}, ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']);
const HOST = 'llm.gifts.invalid', LLM = {calls: [], replies: []};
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
  const hit = [...LLM.replies].reverse().find((r) => t.includes(r[0])), text = json ? '{}' : hit ? hit[1] : '嗯，我在。';
  if (b.stream) return route.fulfill({status: 200, headers: {'content-type': 'text/event-stream; charset=utf-8', ...cors}, body: 'data: ' + JSON.stringify({id: 'x', object: 'chat.completion.chunk', model: b.model, choices: [{index: 0, delta: {content: text}, finish_reason: null}]}) + '\n\ndata: ' + JSON.stringify({id: 'x', object: 'chat.completion.chunk', model: b.model, choices: [{index: 0, delta: {}, finish_reason: 'stop'}]}) + '\n\ndata: [DONE]\n\n'});
  return route.fulfill({status: 200, headers: {'content-type': 'application/json', ...cors}, body: JSON.stringify({id: 'x', object: 'chat.completion', model: b.model, choices: [{index: 0, message: {role: 'assistant', content: text}, finish_reason: 'stop'}]})});
});
const errs = []; p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 240)));
await p.addInitScript((tone) => {
  if (window !== top) return;
  Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', {get: () => ({}), set() {}});
  if (sessionStorage.getItem('__s')) return;
  Object.assign(localStorage, {'warmth.intro.v3': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', yw_call_idle: 'off', 'warmth.dream.ui': 'off', 'warmth.ui.tone': tone,
    'warmth.intro.settings': JSON.stringify({v: 3, theme: 'gothic'}), yowen_session: JSON.stringify({id: 'u_test', login: 'tester', nick: '測試'})});
  sessionStorage.setItem('__s', '1'); sessionStorage.setItem('warmth.intro.session', '1');
}, process.env.TONE || 'mist');
const boot = async () => { await p.goto(base + '/index.html?from=intro'); await p.waitForFunction(() => window.WarmthOS && window.__yuwenLocal && document.querySelector('.wos-win.ready'), null, {timeout: 60000}); await sleep(800); };
const api = (path, body, method) => p.evaluate(async ([path, body, method]) => { const r = await fetch(path, body || method ? {method: method || 'POST', headers: {'Content-Type': 'application/json'}, body: body ? JSON.stringify(body) : undefined} : undefined); let j = null; try { j = await r.json(); } catch { j = null; } return {status: r.status, body: j}; }, [path, body || null, method || '']);
const btn = (re) => p.evaluate((re) => { const b = [...document.querySelectorAll('#root .call button')].find((x) => new RegExp(re).test(x.textContent || '')); if (!b) return false; b.click(); return true; }, re);
const say = async (t) => { if (!(await p.$('#root .call input[placeholder^="打字"]'))) { await btn('^打字$'); await sleep(350); } await p.fill('#root .call input[placeholder^="打字"]', t); await p.press('#root .call input[placeholder^="打字"]', 'Enter'); };
const callNow = (id) => api('/api/calls/' + id).then((r) => r.body);
const shot = async (n) => { await p.evaluate(() => document.querySelectorAll('.ywt-hint').forEach((h) => { h.style.display = 'none'; })); await sleep(250); await p.screenshot({path: join(SHOTS, TAG + '-' + n + '.png')}); };
const small = () => p.evaluate(() => [...document.querySelectorAll('#root .call button')].filter((b) => b.offsetParent && getComputedStyle(b).visibility !== 'hidden').map((b) => { const r = b.getBoundingClientRect(); return [b.textContent.trim().slice(0, 8), Math.round(r.width), Math.round(r.height), Math.round(r.left), Math.round(r.right)]; }).filter((r) => r[1] < 40 || r[2] < 40 || r[3] < 0 || r[4] > innerWidth));

const frame = (n) => until(() => p.frames().find((f) => f.url().includes('/os/' + n)), 100);
const inv = async () => (await api('/api/life/inventory')).body;
const bal = async () => (await api('/api/life/mall')).body.balance;
const targets = (f, sel) => f.evaluate((sel) => [...document.querySelectorAll(sel)].filter((b) => b.offsetParent).map((b) => { const r = b.getBoundingClientRect(); return [(b.getAttribute('aria-label') || b.textContent).trim().slice(0, 12), Math.round(r.width), Math.round(r.height), r.right <= innerWidth + 1]; }).filter((x) => x[1] < 40 || x[2] < 40), sel);

try {
  await boot();
  await api('/api/providers', {kind: 'openai', name: '測試模型', baseUrl: 'https://' + HOST + '/v1', apiKey: 'dummy', model: 'gpt-4o', vision: true, makeDefault: true});
  await api('/api/user', {onboarded: true}, 'PUT'); await sleep(900); await boot();
  const c = (await api('/api/characters', {name: '小雪', data: {opening: '你好。', persona: '冷淡但很照顧人。'}})).body, zh = c.character, conv = c.conversationId; await sleep(700);
  const msgs = async () => { const r = (await api('/api/conversations/' + conv + '/messages')).body; return Array.isArray(r) ? r : r.messages || []; };

  console.log('\n資料與防重複');
  const L = (await api('/api/life/gift-live')).body;
  ok(L.items.length === 5 && L.items.every((g) => g.price === 0) && new Set(L.items.map((g) => g.tier)).size === 5, '五檔，價格欄位都在、現在全部是 0', L.items);
  const b0 = await bal(), op = 'test-op-buy-0001';
  const buy = {itemId: 'gift01', to: zh.id, note: '測試', opId: op};
  const [r1, r2] = await Promise.all([api('/api/life/mall/buy', buy), api('/api/life/mall/buy', buy)]);
  ok(r1.status === 200 && r2.status === 200 && (await bal()) === b0 - 120 && (await inv()).filter((x) => x.item === '手寫卡片組').length === 1, '商城：同一個操作編號連送兩次，只扣一次、只有一份', [b0, await bal(), r1.status, r2.status]);
  await api('/api/life/mall/buy', {...buy, opId: 'test-op-buy-0002'});
  ok((await bal()) === b0 - 240, '換一個編號才是第二份');
  const big = await api('/api/life/mall/buy', {itemId: 'tech03', to: 'me', opId: 'test-op-buy-0003'});
  ok(big.status === 400 && /還差|不夠|元/.test(big.body.error) && (await bal()) === b0 - 240, '錢不夠：不扣款，說得出原因', big);
  ok((await api('/api/life/gift-live', {giftId: 'lamp', characterId: zh.id, opId: 'x'})).status === 400, '編號不對會擋下來');

  console.log('\n聊天裡送');
  await sleep(900);
  await p.evaluate((id) => WarmthOS.nav('Main.dc.html', {who: id, chat: id, id}), zh.id);
  const m = await frame('Main.dc.html');
  await until(() => m.evaluate(() => !!(window.WOS && WOS.instance && WOS.instance() && WOS.instance().__gf && WOS.instance().__live)), 100);
  await until(() => m.evaluate((id) => { const I = WOS.instance(), C = I.__live.charOf || {}, k = Object.keys(C).find((x) => String(C[x].id) === String(id)); if (!k) return false; if (I.openChat) I.openChat(k); else I.setState({who: k}); return true; }, zh.id), 60);
  await sleep(1500);
  ok(await until(() => m.evaluate(() => /手寫卡片組/.test(document.querySelector('.xp-card.xp-gift')?.innerText || ''))), '商城送的禮物在聊天裡是一張卡片', await m.evaluate(() => document.body.innerText.slice(-300)));
  await m.locator('button.cr-plus:visible').first().click(); await sleep(600);
  const tool = m.getByText('送禮物', {exact: true}).first();
  ok(await tool.count() === 1, '「＋」面板有「送禮物」'); await tool.scrollIntoViewIfNeeded(); await sleep(300); await shot('gift-tool'); await tool.click();
  await until(() => m.$('.ywgs-go')); await sleep(3400);
  ok(await m.evaluate(() => document.querySelectorAll('.ywgs-g button').length === 5 && /免費/.test(document.querySelector('.ywgs-w').innerText) && /禮物商城/.test(document.querySelector('.ywgs-f').innerText)), '抽屜：五份、價格、去商城的按鈕');
  const t1 = await targets(m, '.ywgs button'); ok(!t1.length, '抽屜的按鈕都至少 40px', t1);
  await shot('gift-chat-sheet');
  await m.click('.ywgs-g [data-id="stars"]'); await m.fill('.ywgs-n', '每一顆都是想你的時候摺的');
  LLM.calls.length = 0; LLM.replies.push(['一罐紙星', '你摺了多久？……我收好了。']);
  await m.evaluate(() => { const b = document.querySelector('.ywgs-go'); b.click(); b.click(); b.click(); });
  await until(() => m.$('.ywg')); await sleep(2300); await shot('gift-anim');
  ok(await m.evaluate(() => /一罐紙星/.test(document.querySelector('.ywg').innerText) && /每一顆/.test(document.querySelector('.ywg').innerText)), '送出就播動畫，附的話也在上面');
  await until(async () => !(await m.$('.ywg')), 60);
  const gifts = async () => (await inv()).filter((x) => x.live === 'stars');
  ok((await gifts()).length === 1 && (await bal()) === b0 - 240, '連按三下只送出一份，沒有扣錢', await gifts());
  const card = await until(() => m.evaluate(() => { const c = [...document.querySelectorAll('.xp-card.xp-glive')].pop(); return c ? {t: c.innerText, bg: getComputedStyle(c.querySelector('.xp-cart')).backgroundImage.slice(0, 20), a: c.getAttribute('aria-label')} : null; }));
  ok(card && /一罐紙星/.test(card.t) && /看動畫/.test(card.t) && /data:image/.test(card.bg), '聊天裡有會看動畫的卡片，小圖畫得出來', card);
  const rp = await until(async () => LLM.calls.find((x) => (x.t + x.sys).includes('一罐紙星')) || null, 120);
  ok(rp && /不是指令/.test(rp.t + rp.sys), 'TA 會收到這件事並回應，附的話標明是資料', rp && rp.t.slice(-300));
  await sleep(1800); await shot('gift-chat-card');
  await m.evaluate(() => [...document.querySelectorAll('.xp-card.xp-glive')].pop().click());
  ok(await until(() => m.evaluate(() => /一罐紙星/.test(document.querySelector('.ywg')?.innerText || ''))), '點卡片重看一次'); await sleep(400);
  await m.click('.ywg-x'); ok(await until(async () => !(await m.$('.ywg'))), '可以跳過'); await sleep(300);

  console.log('\n禮物商城');
  await m.evaluate(() => WOS.instance().__giveGift(WOS.instance().state.who)); await until(() => m.$('.ywgs-m')); await sleep(300);
  await m.click('.ywgs-m');
  const g = await frame('Gifts.html'); await until(() => g.$('.gf-it')); await sleep(900);
  ok(await g.evaluate(() => document.querySelectorAll('.gf-lv').length === 5 && document.querySelectorAll('.gf-it').length === 60 && /小雪/.test(document.querySelector('.gf-who[aria-checked=true]').innerText)), '從聊天進商城：已經選好送給這位，商品都在');
  const over = await g.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1); const t2 = await targets(g, '#gf button'); ok(!t2.length && !over, '按鈕至少 40px，沒有橫向溢出', [t2, over]);
  await shot('mall');
  const b1 = await bal(); await g.click('[data-item="gift13"]'); await sleep(500);
  await g.fill('#gf-note', '下雨記得帶'); await g.evaluate(() => { const b = document.querySelector('[data-a=buy]'); b.click(); b.click(); });
  await until(async () => (await bal()) !== b1); await sleep(700);
  ok((await bal()) === b1 - 360 && (await inv()).filter((x) => x.item === '雨傘').length === 1 && await g.evaluate(() => !document.querySelector('.gf-sheet.on')), '確認單連按兩下：扣一次、送一份', [b1, await bal()]);
  await g.click('[data-item="tech03"]'); await sleep(400);
  ok(await g.evaluate(() => /還差/.test(document.querySelector('.gf-err').innerText) && document.querySelector('[data-a=buy]').disabled), '錢不夠：寫還差多少，不能按'); await g.click('#gf-sheet-x'); await sleep(450);
  await g.click('[data-cat="自己做一個"]'); await g.fill('[data-own=name]', '巷口的肉桂捲'); await g.fill('[data-own=price]', '45'); await g.click('[data-a=own]'); await sleep(400);
  const b2 = await bal(); await g.click('[data-a=buy]'); await until(async () => (await bal()) !== b2);
  ok((await bal()) === b2 - 45 && (await inv()).some((x) => x.item === '巷口的肉桂捲'), '自己做的禮物也送得出去'); await sleep(500);
  await g.click('#gf-t-bag'); await until(() => g.$('.gf-bag li')); await sleep(300);
  ok(await g.evaluate(() => /一罐紙星/.test(document.querySelector('.gf-bag').innerText) && /送給 小雪/.test(document.querySelector('.gf-bag').innerText) && !!document.querySelector('.gf-play')), '我的物品：看得到送給誰，心意禮物能重看'); await shot('mall-bag');
  await g.click('[data-f=got]'); ok(await g.evaluate(() => /這一類還沒有/.test(document.querySelector('#gf-main').innerText)), '沒有的分類照實寫沒有');

  console.log('\n其他入口');
  await p.evaluate(() => WarmthOS.nav('Pay.html', {})); const pay = await frame('Pay.html'); await until(() => pay.$('[data-a=mall]')); await sleep(600); await shot('pay-entry');
  ok(await pay.evaluate(() => /送禮物/.test(document.querySelector('[data-a=mall]').innerText)), '餘溫錢包有入口');
  ok(await p.evaluate(async () => /gifts: \{ n: '禮物商城'/.test(await (await fetch('os/Home.dc.html')).text())), '主畫面登記了這個 App');

  console.log('\n通話裡送');
  const ring = (await api('/api/characters/' + zh.id + '/call-me', {})).body;
  await p.evaluate((id) => WarmthOS.openApp('#/call/' + id), ring.id);
  await until(() => p.evaluate(() => [...document.querySelectorAll('#root .call button')].some((b) => /接聽/.test(b.textContent)))); await sleep(500); await btn('接聽');
  ok(await until(() => p.$('#root .call .yx-give'), 100), '接通後有「送禮」鍵'); await sleep(2600); await shot('call-gift-btn');
  await p.click('.yx-give'); await until(() => p.$('.call .ywgs-go')); await sleep(400);
  await p.click('.ywgs-g [data-id="lanterns"]'); await sleep(5200); await shot('call-gift-sheet');
  const sm = await targets(p, '.ywgs button'); ok(!sm.length && await p.evaluate(() => !document.querySelector('.ywgs-m')), '通話裡的抽屜：按鈕夠大，不會把人帶離通話', sm);
  LLM.calls.length = 0; LLM.replies.push(['整夜的天燈', '〔驚喜〕好亮。你什麼時候準備的？']);
  await p.fill('.ywgs-n', '抬頭看'); await p.evaluate(() => { const b = document.querySelector('.ywgs-go'); b.click(); b.click(); });
  await until(() => p.$('.call .ywg')); await sleep(4200); await shot('call-gift-anim');
  const rec = await until(async () => { const r = await callNow(ring.id); return r.transcript.some((l) => /好亮/.test(l.text)) ? r : null; }, 120);
  ok(rec && rec.gifts.length === 1 && rec.transcript.filter((l) => /整夜的天燈/.test(l.text)).length === 1, '通話紀錄裡有這份禮物，只送一次，TA 接著說話', rec && rec.transcript.slice(-3));
  ok(!(await msgs()).some((x) => /整夜的天燈/.test(x.content)), '通話裡送的不會在聊天另外冒出一則');
  await until(async () => !(await p.$('.ywg')), 60);
  const quick = await api('/api/life/gift-live', {giftId: 'umbrella', characterId: zh.id, callId: ring.id, note: '帶著', opId: 'test-op-quick-01'});   // TA 還沒聽到就掛斷
  await p.evaluate(() => { const g = window.YWGifts; g.play('lanterns', {host: document.querySelector('#root .call'), title: '整夜的天燈'}); }); await sleep(500);
  const on1 = await p.evaluate(() => window.YWGifts.playing);
  await btn('^掛斷$'); const done = await until(async () => { const r = await callNow(ring.id); return r.status === 'ended' ? r : null; }); await sleep(700);
  ok(quick.status === 200 && done && done.transcript.filter((l) => /雨天的傘/.test(l.text) && /帶著/.test(l.text)).length === 1 && done.transcript.filter((l) => /整夜的天燈/.test(l.text)).length === 1, '剛送出就掛斷：這份禮物一樣留在通話紀錄', done && done.transcript.slice(-3));
  ok(on1 && await p.evaluate(() => !window.YWGifts.playing && !document.querySelector('.ywg') && !window.ywCam?.on), '動畫演到一半就掛斷：動畫馬上停');
  ok((await api('/api/life/gift-live', {giftId: 'lamp', characterId: zh.id, callId: ring.id, opId: 'test-op-late-01'})).status === 409, '掛掉之後不能再往那通電話送');

  console.log('\n減少動態');
  await p.emulateMedia({reducedMotion: 'reduce'});
  await p.evaluate(() => window.YWGifts.play('letter', {title: '會開花的信'})); await sleep(400);
  const h = () => p.evaluate(() => { const c = document.querySelector('.ywg canvas'); return c.toDataURL().length; }), h1 = await h(); await sleep(700);
  ok(h1 === await h(), '系統開了減少動態：直接是完成的樣子，不會動');

  console.log('\n重開之後、沒接 AI');
  const i0 = (await inv()).length, m0 = await bal(); await sleep(2500); await boot();
  ok((await inv()).length === i0 && (await bal()) === m0 && (await callNow(ring.id)).transcript.some((l) => /雨天的傘/.test(l.text)), '重新打開：禮物、餘額、通話紀錄都在', [i0, (await inv()).length, m0, await bal()]);
  const re = await api('/api/life/mall/buy', buy);
  ok(re.status === 200 && re.body.again === true && (await bal()) === m0 && (await inv()).length === i0, '重開之後同一個編號再送：還是不會多扣一次', re);
  for (const v of [(await api('/api/providers')).body].flatMap((x) => Array.isArray(x) ? x : x?.providers || x?.items || [])) await api('/api/providers/' + v.id, null, 'DELETE');
  const n0 = (await msgs()).length, off = await api('/api/life/gift-live', {giftId: 'letter', characterId: zh.id, opId: 'test-op-noai-01'}); await sleep(2500);
  const after = (await msgs()).slice(n0);
  ok(off.status === 200 && after.some((x) => /會開花的信/.test(x.content)) && (await inv()).length === i0 + 1, '沒接 AI：禮物照樣送到、留在聊天和我的物品', [off, after.map((x) => [x.sender, x.kind, x.content.slice(0, 60)])]);
  console.log('    沒接 AI 時聊天裡：' + JSON.stringify(after.map((x) => [x.sender === 'user' ? '你' : 'TA', x.kind, x.content.slice(0, 60)])));
  ok(!errs.length, '沒有程式錯誤', errs.slice(0, 4));
} catch (e) { bad.push('測試中斷：' + (e && e.message)); console.error(e); await shot('crash').catch(() => {}); }
await browser.close(); srv.close();
console.log('\n截圖：' + SHOTS + '\n結果：' + pass + ' 項通過，' + bad.length + ' 項失敗');
if (bad.length) console.log('沒過的：\n  ' + bad.join('\n  '));
process.exit(bad.length ? 1 : 0);
