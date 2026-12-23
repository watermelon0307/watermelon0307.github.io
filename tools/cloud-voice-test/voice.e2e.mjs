// 硅基流動、阿里雲百煉：在真的外殼、真的設定頁走一遍（連接 → 挑聲音 → 調聲 → 情緒 → 存 → 說話）。
// 上游是測試裡的假的（攔截網路），不連外、不用金鑰；沒有用真的金鑰驗過。
// 用法：node tools/cloud-voice-test/voice.e2e.mjs；VOICE_SHOTS=資料夾 會留截圖，VOICE_SIZE=820x1180 換大小，VOICE_NIGHT=1 看夜晚。
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { localBrowser } from '../check/browser-fixture.mjs';

const shots = process.env.VOICE_SHOTS; if (shots) mkdirSync(shots, { recursive: true });
const [vw, vh] = (process.env.VOICE_SIZE || '390x844').split('x').map(Number);
const { browser, context, page, base, srv } = await localBrowser({ width: vw, height: vh }, ['--autoplay-policy=no-user-gesture-required'], shots ? { mobileTouch: true } : {});
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what, ms = 15000) { const t = Date.now(); let v; while (Date.now() - t < ms) { try { v = await fn(); } catch { v = null; } if (v) return v; await wait(80); } throw Error('等不到：' + what); }
const step = (t) => console.log('ok ' + t);
let shotN = 0; const shot = async (name) => { shotN++; if (!shots) return; await wait(450); await page.screenshot({ path: `${shots}/${String(shotN).padStart(2, '0')}-${name}.png` }); };

// ---------- 假的上游 ----------
const mp3 = (await readFile(new URL('../../os/ost/afternoon-tea.mp3', import.meta.url))).subarray(0, 36000);
const wav = (sec, sr = 24000) => { const n = Math.round(sec * sr), b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(9000 * Math.sin(2 * Math.PI * 220 * i / sr)), 44 + i * 2); return b; };
const UP = { sf: [], bl: [], get: [], file: 0, fail: null };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const J = (route, o, status = 200) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(o) });
await context.route(/^https:\/\/(api\.siliconflow\.(cn|com)|dashscope(-intl)?\.aliyuncs\.com|voice-result\.test)\//, async (route) => {
  const q = route.request(), u = new URL(q.url()), auth = q.headers().authorization || '';
  if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  if (u.host === 'voice-result.test') { UP.file++; assert.equal(auth, ''); return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'audio/wav' }, body: wav(0.8) }); }
  const good = u.host === 'api.siliconflow.cn' ? auth === 'Bearer sk-test-sf' : u.host === 'dashscope.aliyuncs.com' ? auth === 'Bearer sk-test-bl' : u.host === 'dashscope-intl.aliyuncs.com' ? auth === 'Bearer sk-test-abroad' : false;
  if (q.method() === 'GET') {
    UP.get.push(u.host + u.pathname);
    if (!good) return J(route, { code: 'InvalidApiKey', message: 'Invalid API-key provided.' }, 401);
    if (/voice\/list/.test(u.pathname)) return J(route, { result: [{ model: 'FunAudioLLM/CosyVoice2-0.5B', customName: '我錄的聲音', uri: 'speech:mine:abc:def' }] });
    return J(route, u.host.startsWith('api.') ? { data: [] } : { output: { task_status: 'UNKNOWN' } });
  }
  const body = JSON.parse(q.postData() || '{}');
  (u.host.startsWith('api.') ? UP.sf : UP.bl).push(body);
  if (!good) return J(route, { code: 'InvalidApiKey', message: 'Invalid API-key provided.' }, 401);
  if (UP.fail) return J(route, UP.fail.body, UP.fail.status);
  if (u.host.startsWith('api.')) return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'audio/mpeg' }, body: mp3 });
  return J(route, { output: { audio: { url: 'http://voice-result.test/a.wav?Expires=1' } } });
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
  const clean = async (what) => { const t = await page.evaluate(() => [document, ...[...document.querySelectorAll('iframe')].map((x) => { try { return x.contentDocument; } catch { return null; } })].filter(Boolean).map((d) => d.documentElement.outerHTML.replace(/<script[\s\S]*?<\/script>/g, '')).join('\n')); for (const bad of ['sk-test', 'CosyVoice', 'FunAudioLLM', 'qwen3-tts', 'speech:mine', 'Eldric', 'InvalidApiKey', 'Arrearage']) assert.ok(!t.includes(bad), what + '：畫面和 DOM 裡不能有「' + bad + '」'); };

  // ── 聲音服務：連接硅基流動 ──
  await until(() => f.evaluate(() => /小雪/.test(document.body.innerText)), '角色清單'); await act('go-services').click();
  await until(async () => /硅基流動/.test(await seen()) && /阿里雲百煉/.test(await seen()), '聲音服務清單');
  const rowOf = (name) => f.locator('[data-act="svc"]', { hasText: name });
  assert.match(await rowOf('硅基流動').innerText(), /在國內可以直接連[\s\S]*未連接/); await tidy('聲音服務'); await shot('services');
  await rowOf('硅基流動').click(); const keyIn = f.locator('#keyIn'), save = f.locator('[data-act="key-save"]'); await keyIn.waitFor();
  await wait(1600); assert.equal(await page.locator('.ywt-hint').count(), 0, '第一次來的小提示不會蓋住抽屜');
  assert.match(await f.locator('#sheet').innerText(), /到硅基流動的網站建立一把金鑰/); await tidy('連接'); await shot('connect');
  await keyIn.fill('sk-wrong'); await save.click(); await until(async () => /這把金鑰沒有被接受/.test(await f.locator('#sheet').innerText()), '壞的金鑰'); assert.deepEqual(UP.get.map((x) => x.split('/')[0]), ['api.siliconflow.cn', 'api.siliconflow.com'], '國內站不收就試國際站');
  assert.equal((await api('settings/voice')).body.siliconflowKey, '', '沒被接受的金鑰不存');
  await keyIn.fill('sk-test-sf'); await save.click(); await until(async () => /已連接。挑聲音的「精選」裡多了 8 個聲音/.test(await f.locator('#sheet').innerText()), '連接成功'); await tidy('連好了'); await shot('connected');
  const saved = (await api('settings/voice')).body; assert.match(saved.siliconflowKey, /…|•/); assert.equal(saved.shared.siliconflow, false);
  const raw = await page.evaluate(() => JSON.stringify(YWVecMemApp.db.getSetting('voice_keys', {}))); assert.ok(!raw.includes('sk-test-sf'), '金鑰加密保存'); assert.match(raw, /"siliconflowRegion":"cn"/);
  await clean('聲音服務'); assert.match(await rowOf('硅基流動').innerText(), /已連接/); step('連接硅基流動：壞的不存、好的加密存好、畫面上看不到');

  // ── 挑聲音 ──
  f = await nav('Voice.html#c=' + encodeURIComponent(cid)); await until(() => act('pick').isVisible(), '角色的聲音頁'); await act('pick').click();
  const sheet = f.locator('.vp-ov .vp-sheet'); await until(async () => /現在就能用 8 個/.test(await sheet.innerText()), '精選分成兩段');
  const lib = await sheet.innerText(); assert.match(lib, /連上 ElevenLabs、Fish Audio 之後能用 \d+ 個/); assert.match(lib, /硅基流動沒有現成的試聽檔：點一下會用你的額度唸一句/); assert.match(lib, /會演情緒/);
  const top3 = await f.evaluate(() => [...document.querySelectorAll('.vp-match .vp-row b')].map((b) => b.textContent)); assert.equal(top3.length, 3); assert.equal(top3[0], 'Claire', '溫柔的年輕女生 → Claire，只從連上的那家挑 ' + top3);
  await wait(350); await tidy('精選'); await shot('library');
  UP.sf.length = 0; await sheet.locator('.vp-row', { hasText: 'Claire' }).first().click(); await until(() => UP.sf.length === 1, '點一下會唸');
  assert.deepEqual(UP.sf[0], { model: 'FunAudioLLM/CosyVoice2-0.5B', input: '妳睡着了吗？', voice: 'FunAudioLLM/CosyVoice2-0.5B:claire', response_format: 'mp3', stream: false, speed: 1, gain: 0 });
  await until(() => f.evaluate(() => !!document.querySelector('.vp-row [data-vpk][data-st="play"]')), '真的播出來了'); await sheet.locator('.vp-tab', { hasText: '我的聲音' }).click();
  await until(async () => /我錄的聲音/.test(await sheet.innerText()), '自己在硅基流動做的聲音'); assert.match(await sheet.innerText(), /內建的 8 個聲音在「精選」裡/); await tidy('我的聲音'); await shot('mine');
  await sheet.locator('[data-vp="golib"]').click(); await until(async () => /現在就能用 8 個/.test(await sheet.innerText()), '回到精選');
  await sheet.locator('.vp-row', { hasText: 'Claire' }).first().click(); await wait(200); await sheet.locator('[data-vp="ok"]').click(); await until(async () => !(await sheet.isVisible()), '關上挑聲音'); assert.equal(UP.sf.length, 1, '唸過的那一句不再花額度');
  await clean('挑聲音'); assert.match(await act('pick').innerText(), /Claire/); step('挑聲音：分成現在能用／之後能用，點一下就唸，唸過的不再花額度');

  // ── 調聲、情緒、儲存 ──
  const tune = f.locator('#vtune'); await until(async () => /說話的樣子/.test(await tune.innerText()) && /音量/.test(await tune.innerText()), '硅基流動可以寫說話的樣子、調音量'); assert.doesNotMatch(await tune.innerText(), /音高|穩定度/);
  await tune.locator('[data-vpt="instruct"]').fill('輕聲，慢一點'); await tune.locator('[data-vpr="volume"]').evaluate((e) => { e.value = 4; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await tune.locator('[data-vp="tplay"]').click(); await until(() => UP.sf.length === 2, '調聲試聽'); assert.equal(UP.sf[1].input, '用这样的语气说：轻声，慢一点<|endofprompt|>妳睡着了吗？'); assert.equal(UP.sf[1].gain, 4); await tidy('調聲'); await shot('tune');
  assert.match(await seen(), /18 種情緒會寫成一句說話方式交給硅基流動/);
  await f.locator('[data-mood="開心"]').scrollIntoViewIfNeeded(); await f.locator('[data-mood="開心"]').click(); await until(() => UP.sf.length === 3, '情緒試聽'); assert.equal(UP.sf[2].input, '用开心的语气说，声音带着笑，輕聲，慢一點<|endofprompt|>妳睡着了吗？'.replace('輕聲，慢一點', '轻声，慢一点')); await shot('mood');
  UP.fail = { status: 403, body: { code: 30001, message: 'Sorry, your account balance is insufficient', data: null } };
  await f.locator('[data-mood="生氣"]').click(); await until(async () => /硅基流動的額度用完了/.test(await f.locator('#toast').innerText()), '額度用完說清楚'); await shot('no-credit');
  UP.fail = { status: 403, body: { code: 30014, message: 'Real-name verification required' } };
  await f.locator('[data-mood="委屈"]').click(); await until(async () => /完成實名認證/.test(await f.locator('#toast').innerText()), '還沒實名說清楚'); UP.fail = null; await clean('錯誤');
  await f.locator('[data-act="save"]').click(); await until(async () => (await api('characters/' + cid)).body.data.voice.provider === 'siliconflow', '存好了');
  const v = (await api('characters/' + cid)).body.data.voice; assert.deepEqual([v.voiceId, v.voiceName, v.lib, v.instruct, v.volume, v.model], ['claire', 'Claire', 'sf-claire', '輕聲，慢一點', 4, undefined]);
  step('調聲與情緒：寫進說話方式；額度用完、還沒實名各有說明；存得起來');

  // ── 說話：聲音標記、串流、快取 ──
  UP.sf.length = 0; let r = await tts({ text: '〔笑〕你回來啦。〔咳〕我等你很久了', characterId: cid, stream: true }); assert.deepEqual([r.status, r.type, r.stream, r.size], [200, 'audio/mpeg', '1', 36000]);
  assert.match(UP.sf[0].input, /<\|endofprompt\|>\[laughter\] ?你回来啦。 ?我等你很久了$/); assert.equal(UP.sf[0].stream, true);
  r = await tts({ text: '〔笑〕你回來啦。〔咳〕我等你很久了', characterId: cid, stream: true }); assert.deepEqual([r.status, r.stream, r.size, UP.sf.length], [200, null, 36000, 1]); step('說話：邊收邊播；唸過的直接用存好的');

  // ── 阿里雲百煉：沿用「AI 服務」裡的那把 ──
  await nav('AI.html'); await wait(700);
  assert.equal((await api('providers', { kind: 'openai', name: '通義千問', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', apiKey: 'sk-test-bl', model: 'qwen-plus' })).status < 300, true);
  assert.equal((await api('settings/voice')).body.shared.bailian, true); assert.deepEqual((await api('voices/caps')).body.keys, { elevenlabs: false, fish: false, openai: false, siliconflow: true, bailian: true });
  const say = (text, voice) => tts({ text, voice: { provider: 'bailian', voiceId: 'Cherry', rate: 1, language: 'zh-TW', ...voice } });
  r = await say('窗外下雨了。'); assert.deepEqual([r.status, r.type, r.head, r.stream], [200, 'audio/wav', 'RIFF', null]); assert.deepEqual(UP.bl[0], { model: 'qwen3-tts-flash', input: { text: '窗外下雨了。', voice: 'Cherry', language_type: 'Chinese' } });
  r = await say('窗外下雨了。'); assert.deepEqual([r.type, r.head, UP.bl.length, UP.file], ['audio/wav', 'RIFF', 1, 1], '唸過的不再花額度，格式也對');
  const quick = await say('窗外下雨了。', { rate: 1.3 }); assert.ok(Math.abs((quick.size - 44) / 2 / 24000 - 0.8 / 1.3) < 0.02, '語速真的變了');
  r = await say('〔開心〕窗外下雨了。'); assert.deepEqual([UP.bl.at(-1).model, UP.bl.at(-1).input.instructions], ['qwen3-tts-instruct-flash', '用开心的语气说，声音带着笑']);
  UP.fail = { status: 400, body: { code: 'Arrearage', message: 'Access denied, please make sure your account is in good standing.' } }; r = await say('這一句沒錢唸。'); assert.equal(r.status, 502); assert.match(r.err, /語音服務錯誤 402/); assert.doesNotMatch(r.err, /good standing/); UP.fail = null;
  f = await nav('Voice.html#services'); await until(async () => /用「AI 服務」裡的那把金鑰/.test(await seen()), '照實寫是沿用的'); await rowOf('阿里雲百煉').click(); await keyIn.waitFor(); assert.match(await f.locator('#sheet').innerText(), /正在用「AI 服務」裡阿里雲百煉的那把金鑰/); assert.equal(await f.locator('[data-act="key-remove"]').count(), 0); await tidy('沿用的金鑰'); await shot('shared');
  await keyIn.fill('sk-test-abroad'); await save.click(); await until(async () => /已連接（國際站）。挑聲音的「精選」裡多了 36 個聲音/.test(await f.locator('#sheet').innerText()), '國際站的金鑰'); await f.locator('[data-act="key-remove"]').click(); await until(async () => /改用「AI 服務」裡阿里雲百煉的那一把/.test(await f.locator('#sheet').innerText()), '移除之後會怎樣說清楚'); await f.locator('[data-act="key-remove-ok"]').click();
  await until(async () => (await api('settings/voice')).body.bailianKey === '', '移除'); r = await say('換回國內的那把。'); assert.equal(r.status, 200); await clean('百煉'); step('百煉：沿用 AI 服務的金鑰、WAV 存對、語速、情緒、欠費、國內站與國際站');

  // ── 百煉的聲音清單 ──
  f = await nav('Voice.html#c=' + encodeURIComponent(cid)); await until(() => act('pick').isVisible(), '角色的聲音頁'); await act('pick').click(); await until(async () => /現在就能用 44 個/.test(await sheet.innerText()), '兩家都在'); await wait(300);
  await sheet.locator('.vp-row', { hasText: '晴兒' }).scrollIntoViewIfNeeded(); assert.match(await sheet.locator('.vp-row', { hasText: '晴兒' }).innerText(), /四川話/); await shot('bailian'); await sheet.locator('.vp-row', { hasText: '晴兒' }).click(); await until(() => UP.bl.at(-1).input.voice === 'Sunny', '唸四川話那一位'); await sheet.locator('[data-vp="ok"]').click(); await until(async () => !(await sheet.isVisible()), '關上');
  await until(async () => /音量/.test(await tune.innerText()), '調聲'); assert.doesNotMatch(await tune.innerText(), /說話的樣子/, '不會演的聲音就沒有「說話的樣子」'); assert.match(await seen(), /百煉的這個聲音不會演情緒/); await clean('百煉的聲音'); step('百煉的聲音：方言寫清楚，不會演的不擺沒用的欄位');

  // ── 建立角色：自動配的聲音從連上的那幾家挑，先講會用到額度 ──
  const auto = await f.evaluate(() => { const P = YWVoicePick, m = P.match({ gender: '男', age: '32', tags: ['沉穩'], lang: 'zh-TW' }, 3, P.pool({ siliconflow: true, bailian: true })); return { p: m.map((x) => x.e.p), w: m.some((x) => x.e.w), g: m.map((x) => x.e.g), none: P.pool({}) === P.lib.list, dialect: P.match({ gender: '女', age: '22', text: '在成都長大，講四川話', lang: 'zh-CN' }, 1, P.pool({ bailian: true }))[0].e.n }; });
  assert.deepEqual([auto.g, auto.w, auto.none, auto.dialect], [['m', 'm', 'm'], false, true, '晴兒']);
  f = await nav('Create.html'); await until(() => f.evaluate(() => !!(window.YWVoicePick && window.YWCreate && document.querySelector('[data-act="quick"]'))), '建立角色'); await until(() => page.evaluate(() => !!document.querySelector('.ywt-hint.on')), '第一次進來的小提示'); await f.locator('[data-act="quick"]').click();
  await until(() => page.evaluate(() => !document.querySelector('.ywt-hint')), '選好方式之後，小提示要自己收起來');
  await f.locator('[data-f="name"]').fill('阿樹'); await f.locator('[data-f="age"]').fill('24'); await f.locator('[data-act="next"]').click(); const sum = f.locator('[data-vsum]').first();
  await until(async () => /說話時用你(硅基流動|阿里雲百煉)的額度/.test(await sum.innerText()), '聲音摘要說清楚用誰的額度'); assert.match(await sum.innerText(), /AI 照性別、年齡和個性挑的|先照語言挑一個/); await sum.scrollIntoViewIfNeeded(); await tidy('建立角色的聲音卡'); await shot('create'); await clean('建立角色'); step('自動配聲音：只從連上的挑、方言不亂配');

  assert.deepEqual(errors, [], '沒有程式錯誤'); console.log('全部通過');
} finally { await browser.close(); srv.close(); }
