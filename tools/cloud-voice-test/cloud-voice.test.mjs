// 用「AI 服務」金鑰的雲端聲音（SiliconFlow）：請求長什麼樣子、金鑰用哪一把、錯誤怎麼分、簡體、情緒；拿掉的那一家不會再送出去。
// 不連外、不用金鑰（上游是測試裡的假的）。用法：node tools/cloud-voice-test/cloud-voice.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../../', import.meta.url), read = (f) => readFileSync(new URL(f, root), 'utf8');
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('ok ' + name); };

// ---------- 把外殼的四個檔放進一個乾淨的環境 ----------
const calls = []; let answer = () => new Response('{}', { status: 500 });
const box = { console, URL, Response, Headers, Request, AbortController, TextEncoder, TextDecoder, setTimeout, clearTimeout, crypto: globalThis.crypto, performance,
  document: { addEventListener() {}, body: null, querySelectorAll: () => [], documentElement: { getAttribute: () => '' } }, localStorage: { getItem: () => 'zh-Hant', setItem() {} },
  fetch: async (url, init = {}) => { const c = { url: String(url), init, body: typeof init.body === 'string' ? JSON.parse(init.body) : null }; calls.push(c); if (init.signal?.aborted) throw new DOMException('Aborted', 'AbortError'); return answer(c, calls.length); } };
box.window = box.self = box.globalThis = box; box.addEventListener = () => {};
vm.createContext(box);
for (const f of ['yw-hans.js', 'yw-say.js', 'yw-vfx.js', 'yw-call-turn.js', 'yw-voice-api.js', 'os/voice-lib.js']) vm.runInContext(read(f), box, { filename: f });
const { YWVoiceAPI: A, YWVfx: F, YWTurn: T, YWHans: H, YWVoiceLib: LIB } = box, X = A._test;
const reset = (fn) => { calls.length = 0; answer = fn; };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const status = (p) => p.then(() => 0, (e) => { assert.match(e.message, /^語音服務錯誤 \d{3}$/, '錯誤不帶上游的原文'); return e.status; });
const plain = (o) => JSON.parse(JSON.stringify(o));

// ==================== SiliconFlow ====================
await test('SiliconFlow：網址、標頭、模型、聲音、說話方式、簡體、語速音量', async () => {
  reset(() => new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'audio/mpeg' } }));
  const r = await A.speak('siliconflow', { key: 'k1', region: 'cn', text: '妳睡著了嗎？頭髮還沒乾。', voice: { provider: 'siliconflow', voiceId: 'claire', rate: 1.2, volume: 3, language: 'zh-TW', instruct: '輕聲、帶點笑意' }, stream: true });
  assert.equal(calls.length, 1);
  const c = calls[0];
  assert.equal(c.url, 'https://api.siliconflow.cn/v1/audio/speech'); assert.equal(c.init.headers.authorization, 'Bearer k1');
  assert.deepEqual(plain(c.body), { model: 'FunAudioLLM/CosyVoice2-0.5B', input: '用这样的语气说：轻声、带点笑意<|endofprompt|>妳睡着了吗？头发还没干。', voice: 'FunAudioLLM/CosyVoice2-0.5B:claire', response_format: 'mp3', stream: true, speed: 1.2, gain: 3 });
  assert.equal(r.ext, 'mp3'); assert.equal(r.mime, 'audio/mpeg'); assert.equal((await r.res.arrayBuffer()).byteLength, 3);
});
await test('SiliconFlow：沒寫說話方式就不加說明；粵語；自己做的聲音；國際站；正文裡的控制標記拿掉', async () => {
  reset(() => new Response('x'));
  const go = (voice, text = '早安', region = 'cn') => A.speak('siliconflow', { key: 'k', region, text, voice: { provider: 'siliconflow', ...voice } });
  await go({ voiceId: 'alex' }); assert.equal(calls[0].body.input, '早安'); assert.equal(calls[0].body.speed, 1); assert.equal(calls[0].body.gain, 0); assert.equal(calls[0].body.stream, false);
  await go({ voiceId: 'alex', language: 'zh-HK' }); assert.equal(calls[1].body.input, '用粤语说这句话<|endofprompt|>早安');
  await go({ voiceId: 'alex', language: 'zh-HK', instruct: '開心' }); assert.equal(calls[2].body.input, '用粤语说这句话，用这样的语气说：开心<|endofprompt|>早安');
  await go({ voiceId: 'speech:mine:abc' }, '早安', 'intl'); assert.equal(calls[3].body.voice, 'speech:mine:abc'); assert.equal(calls[3].url, 'https://api.siliconflow.com/v1/audio/speech');
  await go({ voiceId: 'alex', instruct: '壞<|endofprompt|>東西' }, '前面<|endofprompt|>後面'); assert.equal(calls[4].body.input.split('<|endofprompt|>').length, 2);
  assert.equal(calls[4].body.input.split('<|endofprompt|>')[1], '前面后面');
  await go({ voiceId: 'alex', rate: 9, volume: 99 }); assert.equal(calls[5].body.speed, 2); assert.equal(calls[5].body.gain, 10);
});
await test('SiliconFlow：已經確認要走 relay 的才走 relay，而且只送一次', async () => {
  reset(() => new Response('x')); let via = 0;
  box.ywFx = Object.assign(async () => { via++; return new Response('y'); }, { need: {} });
  await A.speak('siliconflow', { key: 'k', region: 'cn', text: '早', voice: { voiceId: 'alex' } }); assert.deepEqual([calls.length, via], [1, 0]);
  box.ywFx.need['api.siliconflow.cn'] = 1;
  await A.speak('siliconflow', { key: 'k', region: 'cn', text: '早', voice: { voiceId: 'alex' } }); assert.deepEqual([calls.length, via], [1, 1]);
  delete box.ywFx;
});
await test('錯誤分得出來：額度用完、金鑰壞了、還沒實名、太忙', async () => {
  const sf = (body, st) => { reset(() => json(body, st)); return status(A.speak('siliconflow', { key: 'k', region: 'cn', text: '早', voice: { voiceId: 'alex' } })); };
  assert.equal(await sf({ code: 30001, message: 'Sorry, your account balance is insufficient' }, 403), 402);
  assert.equal(await sf({ code: 30001, message: 'Sorry, your account balance is insufficient' }, 402), 402);
  assert.equal(await sf({ code: 30011, message: 'Paid models require paid balance' }, 403), 402);
  assert.equal(await sf({ code: 30014, message: 'Real-name verification required' }, 403), 403);
  assert.equal(await sf({ message: 'Invalid token' }, 401), 401);
  assert.equal(await sf({ message: 'Request was rejected due to rate limiting. Details: TPM limit reached.' }, 429), 429);
  assert.equal(await sf({ message: 'Internal' }, 500), 500);
  assert.equal(A.cloudStatus(401, '', '{"detail":{"status":"quota_exceeded","message":"This request exceeds your quota"}}'), 402, 'ElevenLabs 的額度用完也看得出來');
  assert.equal(A.cloudStatus(401, '', '{"detail":{"status":"invalid_api_key","message":"Invalid API key"}}'), 401);
  assert.equal(A.cloudStatus(404, '', 'voice not found'), 404);
});

// ==================== 金鑰 ====================
await test('金鑰：以前填過的優先，沒有就用「AI 服務」裡的；假網址不給', () => {
  const dec = (x) => String(x || '').replace(/^enc:/, ''), K = (saved, providers) => plain(A.cloudKeys(saved, dec, providers));
  const sf = { apiKey: 'ai-sf', baseUrl: 'https://api.siliconflow.cn/v1' };
  assert.deepEqual(K({}, []), { siliconflow: { key: '', region: 'cn', own: false, shared: false } });
  assert.deepEqual(K({}, [sf]), { siliconflow: { key: 'ai-sf', region: 'cn', own: false, shared: true } });
  assert.equal(K({}, [{ apiKey: 'z', baseUrl: 'https://api.siliconflow.com/v1' }]).siliconflow.region, 'intl');
  assert.deepEqual(K({ siliconflowKey: 'enc:mine', siliconflowRegion: 'intl' }, [sf]).siliconflow, { key: 'mine', region: 'intl', own: true, shared: true }, '以前另外填過的照樣用');
  assert.equal(K({}, [{ apiKey: 'z', baseUrl: 'https://api.siliconflow.cn.evil.test/v1' }]).siliconflow.key, '');
  assert.equal(K({}, [{ apiKey: '', baseUrl: sf.baseUrl }]).siliconflow.key, '');
});
// ==================== 聲音效果與情緒 ====================
const V = (provider, voiceId, o = {}) => ({ provider, voiceId, rate: 1, pitch: 1, ...o });
await test('聲音標記：SiliconFlow 只有笑聲和呼吸聲，其他的拿掉；都不會被唸出來', () => {
  const sf = V('siliconflow', 'alex'), bl = V('bailian', 'Cherry');   // 停用的聲音：後端會改用裝置朗讀，標記要全部拿掉
  assert.equal(F.fxStyle(sf, T.tagStyle(sf)), 'cosy'); assert.equal(F.fxStyle(bl, T.tagStyle(bl)), ''); assert.equal(F.fxStyle(V('elevenlabs', 'x', { model: 'eleven_v3' }), 'eleven'), 'eleven');
  const line = '〔笑〕好啊。〔打哈欠〕我想睡了〔咳〕。', to = (v) => T.forTts(F.toTts(line, F.fxStyle(v, T.tagStyle(v))), v).replace(/\s+/g, ' ').trim();
  assert.match(to(sf), /^\[laughter\] ?好啊。 ?\[breath\] ?我想睡了。?$/); assert.doesNotMatch(to(bl), /[\[〔]/);
  const rule = F.rule({ fx: 'cosy', sing: false, mood: true }); assert.match(rule, /〔笑〕/); assert.doesNotMatch(rule, /〔咳〕/);
});
await test('情緒：寫成一句中文說話方式，接上使用者自己寫的；不會演的只調語速', () => {
  const kind = (v) => F.moodKind(v, T.tagStyle(v));
  assert.equal(kind(V('siliconflow', 'alex')), 'cosy'); assert.equal(kind(V('bailian', 'Cherry')), 'shape');
  const m = F.moodVoice('開心', V('siliconflow', 'alex', { instruct: '輕聲' }), 'cosy'); assert.equal(m.voice.instruct, F.HOW['開心'] + '，輕聲'); assert.equal(m.pre, ''); assert.equal(m.voice.rate, 1);
  assert.equal(F.moodVoice('生氣', V('bailian', 'Dylan'), 'shape').voice.instruct, undefined);
  for (const [name] of F.MOODS) { assert.ok(F.HOW[name], '每一種情緒都有說話方式：' + name); assert.equal(H.say(F.HOW[name]), F.HOW[name], '寫的是簡體：' + name); assert.match(F.HOW[name], /^用/); }
  for (const v of [V('siliconflow', 'alex'), V('openai', 'coral'), V('fish', 'x'), V('elevenlabs', 'x'), V('bailian', 'Dylan'), V('browser')]) assert.doesNotMatch(F.moodNote(v, 'gpt-4o-mini-tts').text, /硅基|百煉|OpenAI/, '不提是哪一家');
  assert.match(F.moodNote(V('siliconflow', 'alex'), '').text, /^18 種情緒都會演/); assert.match(F.moodNote(V('bailian', 'Dylan'), '').text, /不會演情緒/);
});
await test('送去唸的字換成簡體，但不換用語；讀音不同的字不會換錯', () => {
  for (const [a, b] of [['捷運上遇到阿嬤', '捷运上遇到阿嬷'], ['這本名著的著作權', '这本名著的著作权'], ['跟著作者走', '跟着作者走'], ['乾隆年間，扭轉乾坤', '乾隆年间，扭转乾坤'], ['衣服乾了', '衣服干了'], ['我瞭解', '我了解'], ['桜の木', '桜の木'], ['사랑해', '사랑해']]) assert.equal(H.say(a), b);
  assert.equal(H.conv('便利商店的名著'), '便利店的名著', '畫面上照樣換用語，「著」也不會寫錯');
});

await test('拿掉的那一家：不會再送出去', async () => {
  reset(() => new Response('x')); assert.equal(await status(A.speak('bailian', { key: 'k', text: '早', voice: { provider: 'bailian', voiceId: 'Dylan' } })), 404); assert.equal(calls.length, 0);
  assert.equal(A.acts({ provider: 'bailian', voiceId: 'Cherry' }), false);
});

// ==================== 清單 ====================
await test('聲音清單：代號不重複、音色標籤都認得、每個都有一句短特色', () => {
  const all = [...LIB.list, ...LIB.cloud]; assert.equal(new Set(all.map((e) => e.k)).size, all.length);
  assert.deepEqual([...LIB.cloud.map((e) => e.p + '/' + e.id)], ['alex', 'benjamin', 'charles', 'david', 'anna', 'bella', 'claire', 'diana'].map((x) => 'siliconflow/' + x));
  for (const e of LIB.cloud) { assert.ok(e.n && e.d && e.s && [...e.s].length <= 12 && /^[fmn]$/.test(e.g) && /^(teen|young|adult)$/.test(e.a) && e.l === 'zh-CN', e.k); assert.ok(e.t.length && e.t.every((t) => LIB.TAGS.includes(t)), e.k); assert.equal(e.pv, undefined); assert.ok(A.acts({ provider: e.p, voiceId: e.id })); }
  const by = Object.fromEntries(LIB.cloud.map((e) => [e.n, e.s])); assert.deepEqual([by.Claire, by.Diana, by.Bella], ['溫柔', '元氣甜美・適合撒嬌', '元氣清亮・情感飽滿']);
});
console.log(`全部通過（${n} 項）`);
