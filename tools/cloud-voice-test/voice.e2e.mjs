// 挑聲音：在真的外殼、真的設定頁走一遍（推薦 → 篩選 → 挑 → 調聲 → 情緒 → 存 → 說話；我的、搜尋、描述、錄音；停用的聲音；建立角色）。
// 使用者 2026-12-24 的版面：精選｜我的｜搜尋｜描述｜錄音；畫面上沒有「硅基流動、阿里雲百煉、OpenAI」。
// 上游是測試裡的假的（攔截網路），不連外、不用金鑰；沒有用真的金鑰驗過。
// 用法：node tools/cloud-voice-test/voice.e2e.mjs；VOICE_SHOTS=資料夾 會留截圖，VOICE_SIZE=820x1180 換大小，VOICE_NIGHT=1 看夜晚。
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { localBrowser } from '../check/browser-fixture.mjs';

const shots = process.env.VOICE_SHOTS; if (shots) mkdirSync(shots, { recursive: true });
const [vw, vh] = (process.env.VOICE_SIZE || '390x844').split('x').map(Number);
const { browser, context, page, base, srv } = await localBrowser({ width: vw, height: vh }, ['--autoplay-policy=no-user-gesture-required'], shots ? { mobileTouch: true } : {});
page.setDefaultTimeout(9000); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what, ms = 15000) { const t = Date.now(); let v; while (Date.now() - t < ms) { try { v = await fn(); } catch { v = null; } if (v) return v; await wait(80); } throw Error('等不到：' + what); }
const step = (t) => console.log('ok ' + t);
let shotN = 0; const shot = async (name) => { shotN++; if (!shots) return; await wait(450); await page.screenshot({ path: `${shots}/${String(shotN).padStart(2, '0')}-${name}.png` }); };

// ---------- 假的上游 ----------
const mp3 = (await readFile(new URL('../../os/ost/afternoon-tea.mp3', import.meta.url))).subarray(0, 36000);
const UP = { sf: [], other: [], fail: null };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const J = (route, o, status = 200) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(o) });
await context.route(/^https:\/\/(api\.siliconflow\.(cn|com)|dashscope(-intl)?\.aliyuncs\.com|api\.elevenlabs\.io)\//, async (route) => {
  const q = route.request(), u = new URL(q.url()), auth = q.headers().authorization || '';
  if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  if (u.host === 'api.elevenlabs.io') return /\/voices/.test(u.pathname) ? J(route, { voices: [{ voice_id: 'elMine123456', name: '深夜的我', category: 'cloned', labels: { gender: 'female', age: 'young' } }], has_more: false }) : J(route, {}, 404);
  if (u.host !== 'api.siliconflow.cn') { UP.other.push(u.href); return J(route, {}, 500); }
  if (auth !== 'Bearer sk-test-sf') return J(route, { message: 'Invalid token' }, 401);
  if (q.method() === 'GET') return J(route, /voice\/list/.test(u.pathname) ? { result: [{ model: 'FunAudioLLM/CosyVoice2-0.5B', customName: '我錄的聲音', uri: 'speech:mine:abc:def' }] } : { data: [] });
  UP.sf.push(JSON.parse(q.postData() || '{}'));
  if (UP.fail) return J(route, UP.fail.body, UP.fail.status);
  return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'audio/mpeg' }, body: mp3 });
});

try {
  await page.addInitScript(([origin, night]) => {
    if (top !== window || location.origin !== origin) return;
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get: () => ({}), set() {} });
    sessionStorage.setItem('warmth.intro.session', '1');
    for (const [k, v] of Object.entries({ 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', ...(night ? { 'warmth.ui.tone': 'night' } : {}), yowen_session: JSON.stringify({ id: 'voice_test', login: 'tester', nick: '測試' }) })) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);
  }, [new URL(base).origin, process.env.VOICE_NIGHT || '']);
  await page.goto(base + '/index.html?from=intro', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__yuwenLocal?.ok && window.YWVoiceAPI && window.WarmthOS?.homeReady, null, { timeout: 60000 });
  const api = (p, body, method) => page.evaluate(async ([p, body, method]) => { const r = await fetch('/api/' + p, body || method ? { method: method || 'POST', headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) } : {}); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { j = t; } return { status: r.status, body: j }; }, [p, body, method]);
  const tts = (body) => page.evaluate(async (b) => { const r = await fetch('/api/tts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); const x = new Uint8Array(await r.arrayBuffer()); return { status: r.status, type: r.headers.get('content-type'), stream: r.headers.get('x-yw-tts-stream'), size: x.length, head: String.fromCharCode(...x.slice(0, 4)), err: r.status >= 400 ? new TextDecoder().decode(x) : '' }; }, body);
  const made = await api('characters', { name: '小雪', kind: 'custom', data: { age: '24', gender: '女', persona: '說話溫柔，喜歡在深夜聊天。', tags: { core: ['溫柔', '黏人'] }, opening: '你回來啦。', voiceSamples: ['妳睡著了嗎？'] } });
  const cid = (made.body.character || made.body).id; assert.ok(cid, '建好角色');

  const frame = (name) => until(() => page.frames().filter((f) => f.url().includes('/os/' + name)).at(-1), name);
  const nav = async (n) => { await page.evaluate((x) => WarmthOS.nav(x), n); return frame(n.split('#')[0]); };
  let f = await nav('Voice.html');
  const act = (a, i) => f.locator(`[data-act="${a}"]${i == null ? '' : `[data-i="${i}"]`}`).first();
  const seen = () => f.evaluate(() => document.body.innerText);
  // 換頁、抽屜滑進來的時候位置還在動：停下來才算數
  const tidy = async (what) => { let r; for (let k = 0; k < 30; k++) { r = await spill(); if (r.over <= 1 && !r.out.length) return; await wait(100); } assert.fail(what + ' 不能左右溢出 ' + JSON.stringify(r)); };
  const spill = () => f.evaluate(() => { const box = document.querySelector('.vp-ov .vp-sheet') || document.querySelector('#sheet .sheet') || document.querySelector('#sub:not([hidden])') || document.scrollingElement; const w = box.getBoundingClientRect(); return { over: document.documentElement.scrollWidth - innerWidth, out: [...box.querySelectorAll('button,input,textarea,p,b,small')].filter((e) => e.offsetParent && !e.closest('.vp-tabs,.vp-chips') && (e.getBoundingClientRect().right > Math.min(innerWidth, w.right) + 1 || e.getBoundingClientRect().left < w.left - 1)).map((e) => (e.textContent || e.className).slice(0, 24)) }; });
  const clean = async (what) => { const t = await page.evaluate(() => [...document.querySelectorAll('iframe')].filter((x) => /\/(Voice|Create)\.html/.test(x.src) || /\/(Voice|Create)\.html/.test(x.contentWindow.location.href)).map((x) => x.contentDocument).filter(Boolean).map((d) => d.documentElement.outerHTML.replace(/<script[\s\S]*?<\/script>/g, '')).join('\n')); for (const bad of ['sk-test', 'CosyVoice', 'FunAudioLLM', 'speech:mine', 'elMine', 'Invalid token', '硅基', '百煉', 'OpenAI', 'SiliconFlow']) assert.ok(!t.includes(bad), what + '：畫面和 DOM 裡不能有「' + bad + '」'); };

  // ── 聲音服務：只有 ElevenLabs、Fish Audio；以前另外存的別家金鑰只留「移除」 ──
  await until(() => f.evaluate(() => /小雪/.test(document.body.innerText)), '角色清單'); await tidy('聲音與通話'); await clean('聲音與通話'); await shot('hub'); await act('go-services').click();
  await until(async () => /Fish Audio/.test(await seen()), '聲音服務清單'); assert.deepEqual(await f.evaluate(() => [...document.querySelectorAll('[data-act="svc"] b')].map((b) => b.textContent)), ['ElevenLabs', 'Fish Audio']); assert.equal(await f.locator('[data-act="svc-old"]').count(), 0, '沒有存過就不出現');
  await tidy('聲音服務'); await clean('聲音服務'); await shot('services');
  await page.evaluate(() => { const a = YWVecMemApp; a.db.setSetting('voice_keys', { siliconflowKey: a.box.encrypt('sk-test-old'), siliconflowRegion: 'cn', bailianKey: a.box.encrypt('sk-test-bl'), bailianRegion: 'cn' }); });
  assert.equal((await api('settings/voice', { elevenlabsKey: '' }, 'PUT')).status, 200); assert.ok(await page.evaluate(() => { const k = YWVecMemApp.db.getSetting('voice_keys', {}); return !!k.siliconflowKey && !!k.bailianKey && k.siliconflowRegion === 'cn'; }), '存別把金鑰時，以前那兩把不會被清掉');
  await f.evaluate(() => { location.hash = '#services'; location.reload(); }); await wait(600); f = await frame('Voice.html'); await until(() => act('svc-old').isVisible(), '以前存的金鑰'); await act('svc-old').click();
  await until(async () => /移除以前存的金鑰？/.test(await f.locator('#sheet').innerText()), '移除前先問'); await tidy('移除'); await shot('old-key'); await f.locator('[data-act="key-remove-ok"]').click();
  await until(async () => (await api('settings/voice')).body.old === false, '移除了'); assert.equal((await api('settings/voice')).body.siliconflowKey, ''); await until(async () => !(await act('svc-old').count()), '那一列跟著消失'); step('聲音服務：只剩兩家；以前存的金鑰不會被洗掉，也移除得了');

  // ── 什麼都沒連的時候 ──
  const tabTo = async (n) => { await sh.locator('.vp-tab', { hasText: n }).click(); await until(async () => (await sh.locator('.vp-tab[aria-selected="true"]').innerText()) === n, n); }, openPick = async () => { f = await nav('Voice.html#c=' + encodeURIComponent(cid)); await f.evaluate(() => location.reload()); await wait(500); f = await frame('Voice.html'); await until(() => act('pick').isVisible(), '角色的聲音頁'); await act('pick').click(); await until(async () => /推薦聲音/.test(await f.locator('.vp-ov .vp-sheet').innerText()), '挑聲音'); await wait(350); };
  await openPick(); let sh = f.locator('.vp-ov .vp-sheet'); assert.match(await sh.innerText(), /要連接 ElevenLabs、Fish Audio/); assert.doesNotMatch(await sh.innerText(), /Claire/, '沒有金鑰就不列'); await tidy('還沒連'); await clean('還沒連'); await shot('none');

  // ── 「AI 服務」裡有金鑰 → 8 個聲音出現在精選 ──
  await nav('AI.html'); await wait(700);
  assert.equal((await api('providers', { kind: 'openai', name: '聊天', baseUrl: 'https://api.siliconflow.cn/v1', apiKey: 'sk-test-sf', model: 'deepseek-ai/DeepSeek-V3' })).status < 300, true);
  assert.deepEqual((await api('voices/caps')).body.keys, { elevenlabs: false, fish: false, openai: false, siliconflow: true });
  await openPick(); sh = f.locator('.vp-ov .vp-sheet'); const T = () => sh.innerText();
  await until(async () => /Claire/.test(await T()), '8 個聲音');
  assert.equal(await sh.locator('h3').innerText(), '小雪的聲音'); assert.deepEqual(await sh.locator('.vp-tab').allInnerTexts(), ['精選', '我的', '搜尋', '描述', '錄音']);
  assert.equal(await sh.locator('.vp-match h4').innerText(), '推薦聲音'); assert.equal(await sh.locator('.vp-match > p').innerText(), '青年女聲・國語・可表達情緒');
  assert.deepEqual(await sh.locator('.vp-match .vp-row .vp-t').evaluateAll((l) => l.map((x) => [x.querySelector('b').textContent, x.querySelector('small').textContent])), [['Claire', '溫柔'], ['Diana', '元氣甜美・適合撒嬌'], ['Bella', '元氣清亮・情感飽滿']]);
  assert.equal(await sh.locator('[data-vp="best"]').innerText(), '使用推薦音色'); assert.equal(await sh.locator('.vp-foot').innerText(), '', '還沒挑，下面不佔位子');
  assert.deepEqual(await sh.locator('.vp-filt .vp-fr').evaluateAll((l) => l.map((x) => x.firstChild.textContent + '：' + [...x.querySelectorAll('.vp-chip')].map((c) => c.textContent).join('｜'))), ['聲線：全部｜女聲｜男聲｜中性', '年齡感：全部｜少年少女｜青年｜成熟', '語言：全部｜國語｜粵語｜日語｜韓語｜英語']);
  if (vw >= 390) assert.deepEqual(await sh.locator('.vp-filt .vp-chips').evaluateAll((l) => l.map((x) => x.scrollWidth - x.clientWidth)), [0, 0, 0], '每一排都放得下，不用左右滑');
  assert.match(await T(), /8 個聲音・試聽會用一點額度/); await tidy('精選'); await clean('精選'); await shot('library');
  const chipBtn = (n) => sh.locator('.vp-filt .vp-chip', { hasText: n }); await chipBtn('男聲').click(); await chipBtn('成熟').click(); await until(async () => /3 個聲音/.test(await T()), '篩選'); assert.deepEqual(await sh.locator('[aria-label="精選聲音"] b').allInnerTexts(), ['Alex', 'Benjamin', 'Charles']); assert.match(await T(), /低沉磁性・適合深夜・成熟男聲・國語/); await sh.locator('.vp-filt').scrollIntoViewIfNeeded(); await tidy('篩選'); await shot('filter');
  await chipBtn('中性').click(); await chipBtn('韓語').click(); await until(async () => /沒有符合的聲音/.test(await T()), '沒有符合的'); await sh.locator('[data-vp="fclear"]').click(); await until(async () => /8 個聲音/.test(await T()), '清除篩選'); step('精選：版面、用字跟指定的一樣；三排篩選都有用');

  // ── 挑：點一下就唸，按「使用推薦音色」用點過的那一個 ──
  const rec = (n) => sh.locator('.vp-match .vp-row', { hasText: n }); await rec('Diana').click(); await until(() => UP.sf.length === 1, '點一下會唸');
  assert.deepEqual(UP.sf[0], { model: 'FunAudioLLM/CosyVoice2-0.5B', input: '妳睡着了吗？', voice: 'FunAudioLLM/CosyVoice2-0.5B:diana', response_format: 'mp3', stream: await f.evaluate(()=>window.YWVoiceStream.supported()), speed: 1, gain: 0 });
  await until(() => f.evaluate(() => !!document.querySelector('.vp-row [data-vpk][data-st="play"]')), '真的播出來了'); assert.match(await sh.locator('.vp-foot').innerText(), /用小雪的話試聽[\s\S]*使用這個聲音/); await tidy('挑了'); await shot('picked');
  await sh.locator('[data-vp="best"]').click(); await until(async () => !(await sh.isVisible()), '關上挑聲音'); assert.match(await act('pick').innerText(), /Diana/); assert.equal(UP.sf.length, 1, '唸過的那一句不再花額度');
  await act('pick').click(); await until(async () => /使用中/.test(await T()), '使用中'); assert.equal(await sh.locator('[data-vp="best"]').isDisabled(), false, '最像的還是 Claire'); await wait(300); await sh.locator('[data-vp="best"]').click(); await until(async () => !(await sh.isVisible()), '關上'); assert.match(await act('pick').innerText(), /Claire/);
  step('挑聲音：點一下就唸，按鈕用點過的那一個，沒點過就用最像的');

  // ── 我的（含這台裝置）、搜尋、描述、錄音 ──
  await act('pick').click(); await until(async () => /推薦聲音/.test(await T()), '挑聲音'); await tabTo('我的'); await until(async () => /我錄的聲音/.test(await T()) && /這台裝置・免費/.test(await T()), '自己做的、這台裝置'); await tidy('我的'); await clean('我的'); await shot('mine');
  for (const [n, re] of [['搜尋', /搜尋公開聲音庫/], ['描述', /用文字描述聲音/], ['錄音', /用錄音做聲音/]]) { await tabTo(n); await until(async () => re.test(await T()), n); await tidy(n); await clean(n); await shot('tab-' + n); }
  await sh.locator('[data-vp="x"], .vp-x').first().click(); await until(async () => !(await sh.isVisible()), '關上'); step('我的、搜尋、描述、錄音：沒連上時一句話說清楚');

  // ── 調聲、情緒、儲存 ──
  const tune = f.locator('#vtune'); await until(async () => /說話的樣子/.test(await tune.innerText()) && /音量/.test(await tune.innerText()), '可以寫說話的樣子、調音量'); assert.doesNotMatch(await tune.innerText(), /音高|穩定度/);
  UP.sf.length = 0; await tune.locator('[data-vpt="instruct"]').fill('輕聲，慢一點'); await tune.locator('[data-vpr="volume"]').evaluate((e) => { e.value = 4; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await tune.locator('[data-vp="tplay"]').click(); await until(() => UP.sf.length === 1, '調聲試聽'); assert.equal(UP.sf[0].input, '用这样的语气说：轻声，慢一点<|endofprompt|>妳睡着了吗？'); assert.equal(UP.sf[0].gain, 4); await tidy('調聲'); await shot('tune');
  assert.match(await seen(), /18 種情緒都會演/);
  await f.locator('[data-mood="開心"]').scrollIntoViewIfNeeded(); await f.locator('[data-mood="開心"]').click(); await until(() => UP.sf.length === 2, '情緒試聽'); assert.equal(UP.sf[1].input, '用开心的语气说，声音带着笑，轻声，慢一点<|endofprompt|>妳睡着了吗？'); await shot('mood');
  UP.fail = { status: 403, body: { code: 30001, message: 'Sorry, your account balance is insufficient', data: null } };
  await f.locator('[data-mood="生氣"]').click(); await until(async () => /AI 服務的額度用完了/.test(await f.locator('#toast').innerText()), '額度用完說清楚'); await shot('no-credit');
  UP.fail = { status: 403, body: { code: 30014, message: 'Real-name verification required' } };
  await f.locator('[data-mood="委屈"]').click(); await until(async () => /完成實名認證/.test(await f.locator('#toast').innerText()), '還沒實名說清楚'); UP.fail = null; await clean('調聲');
  await f.locator('[data-act="save"]').click(); await until(async () => (await api('characters/' + cid)).body.data.voice.provider === 'siliconflow', '存好了');
  const v = (await api('characters/' + cid)).body.data.voice; assert.deepEqual([v.voiceId, v.voiceName, v.lib, v.instruct, v.volume, v.model], ['claire', 'Claire', 'sf-claire', '輕聲，慢一點', 4, undefined]);
  step('調聲與情緒：寫進說話方式；額度用完、還沒實名各有說明；存得起來');

  // ── 說話：聲音標記、串流、快取 ──
  UP.sf.length = 0; let r = await tts({ text: '〔笑〕你回來啦。〔咳〕我等你很久了', characterId: cid, stream: true }); assert.deepEqual([r.status, r.type, r.stream, r.size], [200, 'audio/mpeg', '1', 36000]);
  assert.match(UP.sf[0].input, /<\|endofprompt\|>\[laughter\] ?你回来啦。 ?我等你很久了$/); assert.equal(UP.sf[0].stream, true);
  r = await tts({ text: '〔笑〕你回來啦。〔咳〕我等你很久了', characterId: cid, stream: true }); assert.deepEqual([r.status, r.stream, r.size, UP.sf.length], [200, null, 36000, 1]); step('說話：邊收邊播；唸過的直接用存好的');

  // ── 以前選了停用的那一家：資料不動，改用裝置的聲音，請使用者換 ──
  const gone = { provider: 'bailian', voiceId: 'Cherry', voiceName: '芊悅', lib: 'bl-cherry', rate: 1, pitch: 1, language: 'zh-TW' }, d0 = (await api('characters/' + cid)).body.data;
  assert.equal((await api('characters/' + cid, { data: { ...d0, voice: gone } }, 'PUT')).status, 200); r = await tts({ text: '晚安。', characterId: cid }); assert.equal(r.status, 204, '沒有聲音檔 → 頁面改用裝置朗讀'); assert.deepEqual(UP.other, [], '不會再連過去');
  const fresh = async (hash) => { f = await nav('Voice.html'); await f.evaluate((h) => { history.replaceState(null, '', location.pathname + location.search + h); location.reload(); }, hash); await wait(500); f = await frame('Voice.html'); };
  await fresh(''); await until(async () => /已停用/.test(await seen()), '清單'); await shot('gone-hub'); await fresh('#c=' + encodeURIComponent(cid)); await until(async () => /這個聲音停用了/.test(await seen()), '說清楚停用了'); await tidy('停用'); await clean('停用'); await shot('gone');
  await act('pick').click(); sh = f.locator('.vp-ov .vp-sheet'); await until(async () => /推薦聲音/.test(await T()), '直接到精選'); assert.equal((await api('characters/' + cid)).body.data.voice.lib, 'bl-cherry', '沒有動使用者的資料'); step('停用的聲音：改用裝置的聲音，資料不動，請使用者換');

  // ── 連上 ElevenLabs：我的聲音、代碼、搜尋、描述、錄音的表單 ──
  assert.equal((await api('settings/voice', { elevenlabsKey: 'el-test-dummy' }, 'PUT')).status, 200);
  await openPick(); sh = f.locator('.vp-ov .vp-sheet'); await until(async () => /要連接 Fish Audio/.test(await T()), '能用的變多'); await tidy('兩種都有'); await shot('library-el');
  await tabTo('我的'); await until(async () => /深夜的我/.test(await T()), 'ElevenLabs 帳號裡的聲音'); await sh.locator('[data-vp="code"], .vp-fold-h').first().click(); await wait(200); await tidy('我的＋代碼'); await clean('我的＋代碼'); await shot('mine-el');
  for (const n of ['搜尋', '描述', '錄音']) { await tabTo(n); await wait(250); await tidy(n + '表單'); await clean(n + '表單'); await shot('form-' + n); }
  assert.match(await T(), /只能用自己的，或本人同意的聲音/); assert.equal(await sh.locator('.vp-consent input').isChecked(), false); step('連上 ElevenLabs：每一頁的表單都放得下');

  // ── 建立角色：自動配的聲音從連上的那幾家挑，先講會用到額度 ──
  const auto = await f.evaluate(() => { const P = YWVoicePick, m = P.match({ gender: '男', age: '32', tags: ['沉穩'], lang: 'zh-TW' }, 3, P.pool({ siliconflow: true })); return { p: m.map((x) => x.e.p), g: m.map((x) => x.e.g), none: P.pool({}) === P.lib.list }; });
  assert.deepEqual([auto.p, auto.g, auto.none], [['siliconflow', 'siliconflow', 'siliconflow'], ['m', 'm', 'm'], true]);
  await api('settings/voice', { elevenlabsKey: '' }, 'PUT');
  f = await nav('Create.html'); await until(() => f.evaluate(() => !!(window.YWVoicePick && window.YWCreate && document.querySelector('[data-act="quick"]'))), '建立角色'); await until(() => page.evaluate(() => !!document.querySelector('.ywt-hint.on')), '第一次進來的小提示'); await f.locator('[data-act="quick"]').click();
  await until(() => page.evaluate(() => !document.querySelector('.ywt-hint')), '選好方式之後，小提示要自己收起來');
  await f.locator('[data-f="name"]').fill('阿樹'); await f.locator('[data-f="age"]').fill('24'); await f.locator('[data-act="next"]').click(); const sum = f.locator('[data-vsum]').first();
  await until(async () => /會用到額度/.test(await sum.innerText()), '聲音摘要說會用到額度'); assert.match(await sum.innerText(), /AI 推薦|先照語言挑/); await sum.scrollIntoViewIfNeeded(); await tidy('建立角色的聲音卡'); await shot('create'); await clean('建立角色'); step('建立角色：自動配聲音，先說會用到額度');

  assert.deepEqual(errors, [], '沒有程式錯誤'); console.log('全部通過');
} finally { await browser.close(); srv.close(); }
