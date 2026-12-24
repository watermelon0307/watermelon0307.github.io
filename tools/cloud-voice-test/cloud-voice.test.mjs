// 硅基流動、阿里雲百煉的雲端聲音：請求長什麼樣子、金鑰用哪一把、錯誤怎麼分、分段、變速不變調、簡體、情緒。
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

// ---------- 做一段正弦波當作聲音 ----------
const SR = 24000;
const tone = (hz, sec, amp = 0.5, sr = SR) => Float32Array.from({ length: Math.round(sr * sec) }, (_, i) => amp * Math.sin(2 * Math.PI * hz * i / sr));
const wav = (pcm, sr = SR) => X.writeWav(pcm, sr);
const peak = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
/** 主要的音高：在附近找能量最大的頻率 */
const pitch = (x, sr = SR) => { let best = 0, at = 0; for (let hz = 80; hz <= 700; hz += 2) { let a = 0, b = 0; for (let i = 0; i < x.length; i += 2) { const w = 2 * Math.PI * hz * i / sr; a += x[i] * Math.cos(w); b += x[i] * Math.sin(w); } const e = a * a + b * b; if (e > best) { best = e; at = hz; } } return at; };

// ==================== 硅基流動 ====================
await test('硅基流動：網址、標頭、模型、聲音、說話方式、簡體、語速音量', async () => {
  reset(() => new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'audio/mpeg' } }));
  const r = await A.speak('siliconflow', { key: 'k1', region: 'cn', text: '妳睡著了嗎？頭髮還沒乾。', voice: { provider: 'siliconflow', voiceId: 'claire', rate: 1.2, volume: 3, language: 'zh-TW', instruct: '輕聲、帶點笑意' }, stream: true });
  assert.equal(calls.length, 1);
  const c = calls[0];
  assert.equal(c.url, 'https://api.siliconflow.cn/v1/audio/speech'); assert.equal(c.init.headers.authorization, 'Bearer k1');
  assert.deepEqual(plain(c.body), { model: 'FunAudioLLM/CosyVoice2-0.5B', input: '用这样的语气说：轻声、带点笑意<|endofprompt|>妳睡着了吗？头发还没干。', voice: 'FunAudioLLM/CosyVoice2-0.5B:claire', response_format: 'mp3', stream: true, speed: 1.2, gain: 3 });
  assert.equal(r.ext, 'mp3'); assert.equal(r.mime, 'audio/mpeg'); assert.equal((await r.res.arrayBuffer()).byteLength, 3);
});
await test('硅基流動：沒寫說話方式就不加說明；粵語；自己做的聲音；國際站；正文裡的控制標記拿掉', async () => {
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
await test('硅基流動：已經確認要走 relay 的才走 relay，而且只送一次', async () => {
  reset(() => new Response('x')); let via = 0;
  box.ywFx = Object.assign(async () => { via++; return new Response('y'); }, { need: {} });
  await A.speak('siliconflow', { key: 'k', region: 'cn', text: '早', voice: { voiceId: 'alex' } }); assert.deepEqual([calls.length, via], [1, 0]);
  box.ywFx.need['api.siliconflow.cn'] = 1;
  await A.speak('siliconflow', { key: 'k', region: 'cn', text: '早', voice: { voiceId: 'alex' } }); assert.deepEqual([calls.length, via], [1, 1]);
  delete box.ywFx;
});
await test('錯誤分得出來：額度用完、金鑰壞了、還沒實名、太忙、內容不肯唸', async () => {
  const sf = (body, st) => { reset(() => json(body, st)); return status(A.speak('siliconflow', { key: 'k', region: 'cn', text: '早', voice: { voiceId: 'alex' } })); };
  assert.equal(await sf({ code: 30001, message: 'Sorry, your account balance is insufficient' }, 403), 402);
  assert.equal(await sf({ code: 30001, message: 'Sorry, your account balance is insufficient' }, 402), 402);
  assert.equal(await sf({ code: 30011, message: 'Paid models require paid balance' }, 403), 402);
  assert.equal(await sf({ code: 30014, message: 'Real-name verification required' }, 403), 403);
  assert.equal(await sf({ message: 'Invalid token' }, 401), 401);
  assert.equal(await sf({ message: 'Request was rejected due to rate limiting. Details: TPM limit reached.' }, 429), 429);
  assert.equal(await sf({ message: 'Internal' }, 500), 500);
  const bl = (body, st) => { reset(() => json(body, st)); return status(A.speak('bailian', { key: 'k', region: 'cn', text: '早', voice: { provider: 'bailian', voiceId: 'Dylan' } })); };
  assert.equal(await bl({ code: 'Arrearage', message: 'Access denied, please make sure your account is in good standing.' }, 400), 402);
  assert.equal(await bl({ code: 'AllocationQuota.FreeTierOnly', message: 'The free tier of the model has been exhausted.' }, 403), 402);
  assert.equal(await bl({ code: 'DataInspectionFailed', message: 'Input data may contain inappropriate content.' }, 400), 451);
  assert.equal(await bl({ code: 'InvalidApiKey', message: 'Invalid API-key provided.' }, 401), 401);
  assert.equal(await bl({ code: 'AccessDenied.Unpurchased', message: 'Access to model denied.' }, 403), 403);
  assert.equal(await bl({ code: 'Throttling.RateQuota', message: 'Requests rate limit exceeded' }, 429), 429);
  assert.equal(await bl({ code: 'Throttling.AllocationQuota', message: 'Allocated quota exceeded, please increase your quota limit.' }, 429), 429);
  assert.equal(await bl({ code: 'Arrearage' }, 200), 402, '回 200 但沒有聲音，看代碼');
  assert.equal(await bl({ output: {} }, 200), 502);
  assert.equal(A.cloudStatus(401, '', '{"detail":{"status":"quota_exceeded","message":"This request exceeds your quota"}}'), 402, 'ElevenLabs 的額度用完也看得出來');
  assert.equal(A.cloudStatus(401, '', '{"detail":{"status":"invalid_api_key","message":"Invalid API key"}}'), 401);
  assert.equal(A.cloudStatus(404, '', 'voice not found'), 404);
});

// ==================== 阿里雲百煉 ====================
const file = wav(tone(220, 0.6));
const bailian = (over = {}) => (c) => c.init.method === 'POST' ? (over.post ? over.post(c) : json({ output: { audio: { url: 'http://dashscope-result.oss-cn-beijing.aliyuncs.com/a.wav?Expires=1' } } })) : new Response(over.file || file, { headers: { 'content-type': 'audio/wav' } });
const say = (voice, text = '早安。', region = 'cn') => A.speak('bailian', { key: 'kb', region, text, voice: { provider: 'bailian', voiceId: 'Dylan', ...voice } });
await test('百煉：網址、標頭、模型、語言、下載連結改 https；不用調的時候原封不動', async () => {
  reset(bailian());
  const r = await say({ voiceId: 'Cherry', language: 'zh-TW' }, '頭髮乾了嗎？');
  assert.equal(calls[0].url, 'https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation');
  assert.deepEqual(plain(calls[0].init.headers), { authorization: 'Bearer kb', 'content-type': 'application/json' });
  assert.deepEqual(plain(calls[0].body), { model: 'qwen3-tts-flash', input: { text: '头发干了吗？', voice: 'Cherry', language_type: 'Chinese' } });
  assert.equal(calls[1].url, 'https://dashscope-result.oss-cn-beijing.aliyuncs.com/a.wav?Expires=1'); assert.equal(calls[1].init.headers, undefined, '下載連結不帶金鑰');
  assert.equal(r.ext, 'wav'); assert.equal(r.mime, 'audio/wav'); assert.deepEqual(Buffer.from(await r.res.arrayBuffer()), Buffer.from(file));
  await say({}, 'Good night.', 'intl'); assert.match(calls[2].url, /^https:\/\/dashscope-intl\./); assert.equal(calls[2].body.input.language_type, 'Auto');
  await say({ language: 'en-US' }, 'Good night.'); assert.equal(calls[4].body.input.language_type, 'English');
  await say({ language: 'ja-JP' }, 'おやすみ。'); assert.equal(calls[6].body.input.language_type, 'Japanese'); assert.equal(calls[6].body.input.text, 'おやすみ。');
  await say({ language: 'ko-KR' }, '잘 자요.'); assert.equal(calls[8].body.input.language_type, 'Korean');
});
await test('百煉：聽得懂說明的聲音才送說明，用另一個模型；其他的不送', async () => {
  reset(bailian());
  await say({ voiceId: 'Cherry', instruct: '撒嬌一點' }); assert.equal(calls[0].body.model, 'qwen3-tts-instruct-flash'); assert.equal(calls[0].body.input.instructions, '用这样的语气说：撒娇一点'); assert.equal(calls[0].body.input.optimize_instructions, true);
  await say({ voiceId: 'Dylan', instruct: '撒嬌一點' }); assert.equal(calls[2].body.model, 'qwen3-tts-flash'); assert.equal(calls[2].body.input.instructions, undefined);
});
await test('百煉：分段唸的接成一個檔；語速改了音高不變；音量改了不破音', async () => {
  reset(bailian());
  const long = Array.from({ length: 60 }, (_, i) => `這是第${i + 1}句，窗外的雨一直沒有停。`).join('');
  const r = await say({}, long), w = X.readWav(new Uint8Array(await r.res.arrayBuffer())), posts = calls.filter((c) => c.init.method === 'POST');
  assert.ok(posts.length >= 3); posts.forEach((c) => assert.ok(new TextEncoder().encode(c.body.input.text).length <= 590));
  assert.equal(posts.map((c) => c.body.input.text).join(''), H.say(long), '一個字都沒有少，順序也對');
  assert.ok(Math.abs(w.pcm.length / SR - (posts.length * 0.6 + (posts.length - 1) * 0.08)) < 0.01, '接起來的長度');
  reset(bailian({ file: wav(tone(220, 2)) }));
  for (const rate of [0.7, 1.3]) { const p = X.readWav(new Uint8Array(await (await say({ rate })).res.arrayBuffer())).pcm; assert.ok(Math.abs(p.length / SR - 2 / rate) < 0.02, '長度 ' + rate); assert.ok(Math.abs(pitch(p.subarray(6000, 30000)) - 220) <= 4, '音高 ' + pitch(p.subarray(6000, 30000))); }
  const up = X.readWav(new Uint8Array(await (await say({ volume: 6 })).res.arrayBuffer())).pcm, dn = X.readWav(new Uint8Array(await (await say({ volume: -6 })).res.arrayBuffer())).pcm;
  assert.ok(peak(up) <= 1 && rms(up) > rms(tone(220, 2)) * 1.5, '變大聲'); assert.ok(Math.abs(rms(dn) / rms(tone(220, 2)) - 0.501) < 0.01, '變小聲');
});
await test('百煉：聽得懂說明的模型不能用 → 退回一般的，十分鐘內不再每句都先試', async () => {
  reset(bailian({ post: (c) => c.body.model === 'qwen3-tts-instruct-flash' ? json({ code: 'AccessDenied.Unpurchased' }, 403) : json({ output: { audio: { url: 'https://x.test/a.wav' } } }) }));
  await say({ voiceId: 'Cherry', instruct: '開心' }); assert.deepEqual(calls.filter((c) => c.body).map((c) => c.body.model), ['qwen3-tts-instruct-flash', 'qwen3-tts-flash']);
  calls.length = 0; await say({ voiceId: 'Cherry', instruct: '開心' }); assert.deepEqual(calls.filter((c) => c.body).map((c) => c.body.model), ['qwen3-tts-flash']);
});
await test('百煉：檔案下載不到、停止朗讀', async () => {
  reset((c) => c.init.method === 'POST' ? json({ output: { audio: { url: 'https://x.test/a.wav' } } }) : new Response('', { status: 403 }));
  assert.equal(await status(say({})), 502);
  const ctl = new AbortController(); ctl.abort(); reset(bailian());
  await assert.rejects(A.speak('bailian', { key: 'k', region: 'cn', text: '早', voice: { voiceId: 'Dylan' }, signal: ctl.signal }), (e) => e.name === 'AbortError');
  assert.equal(await status(A.speak('nobody', {})), 404);
});
await test('分段：在句子結束的地方切，太長的句子退到逗號，再不行才照字切，不切壞表情符號', () => {
  const size = (s) => new TextEncoder().encode(s).length, P = (t, m) => plain(X.pieces(t, m));
  assert.deepEqual(P('早安。今天好冷！要不要喝湯？', 20), ['早安。', '今天好冷！', '要不要喝湯？']);
  assert.deepEqual(P('早安。今天好冷！要不要喝湯？', 24), ['早安。今天好冷！', '要不要喝湯？'], '放得下就不多切');
  assert.deepEqual(P('一二三四五，六七八九十，一二三四五六七八', 24), ['一二三四五，', '六七八九十，', '一二三四五六七八']);
  const none = '雨'.repeat(300) + '🌧️'.repeat(20), got = P(none, 590); assert.equal(got.join(''), none); got.forEach((x) => { assert.ok(size(x) <= 590); assert.ok(!x.includes('\ufffd')); });
  assert.deepEqual(P('短短一句', 590), ['短短一句']); assert.deepEqual(P('   ', 590), []);
});
await test('WAV：立體聲轉單聲道、長度欄位寫錯、看不懂的格式', () => {
  const st = new Uint8Array(44 + 8), d = new DataView(st.buffer); st.set(wav(new Float32Array(4)).subarray(0, 44)); d.setUint16(22, 2, true); d.setUint32(40, 0xffffffff, true);
  [16384, 0, -16384, -16384].forEach((v, i) => d.setInt16(44 + i * 2, v, true));
  assert.deepEqual(plain([...X.readWav(st).pcm]), [0.25, -0.5]);
  d.setUint16(34, 8, true); assert.equal(X.readWav(st), null);
  assert.equal(X.sniff(new Uint8Array([0x49, 0x44, 0x33, 4])).ext, 'mp3'); assert.equal(X.sniff(file).ext, 'wav');
});

// ==================== 金鑰 ====================
await test('金鑰：自己填的優先，沒填就沿用「AI 服務」同一家的；包月方案的不拿來用', () => {
  const dec = (x) => String(x || '').replace(/^enc:/, ''), K = (saved, providers) => plain(A.cloudKeys(saved, dec, providers));
  const sf = { apiKey: 'ai-sf', baseUrl: 'https://api.siliconflow.cn/v1' }, bl = { apiKey: 'ai-bl', baseUrl: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1' };
  assert.deepEqual(K({}, []), { siliconflow: { key: '', region: 'cn', own: false, shared: false }, bailian: { key: '', region: 'cn', own: false, shared: false } });
  assert.deepEqual(K({}, [sf, bl]), { siliconflow: { key: 'ai-sf', region: 'cn', own: false, shared: true }, bailian: { key: 'ai-bl', region: 'intl', own: false, shared: true } });
  assert.deepEqual(K({ siliconflowKey: 'enc:mine', siliconflowRegion: 'intl' }, [sf]).siliconflow, { key: 'mine', region: 'intl', own: true, shared: true });
  const from = (baseUrl) => K({}, [{ apiKey: 'z', baseUrl }]).bailian;
  assert.deepEqual([from('https://maas.qianwenaiapi.com/compatible-mode/v1').key, from('https://ws1.cn-beijing.maas.aliyuncs.com/compatible-mode/v1').region, from('https://ws1.ap-southeast-1.maas.aliyuncs.com/v1').region], ['z', 'cn', 'intl']);
  for (const no of ['https://coding.dashscope.aliyuncs.com/v1', 'https://coding-intl.dashscope.aliyuncs.com/v1', 'https://token-plan.cn-beijing.maas.aliyuncs.com/v1', 'https://dashscope.aliyuncs.com.evil.test/v1', 'https://evil.test/dashscope.aliyuncs.com', '']) assert.equal(from(no).key, '', no);
  assert.equal(K({}, [{ apiKey: 'z', baseUrl: 'https://api.siliconflow.cn.evil.test/v1' }]).siliconflow.key, '');
  assert.equal(K({}, [{ apiKey: '', baseUrl: sf.baseUrl }]).siliconflow.key, '');
});
await test('存金鑰之前先試：國內站不收就試國際站；兩邊都不收才說沒被接受；連不上照實說', async () => {
  const go = (p, fn) => { reset(fn); return X.tryKey(p, 'k').then(plain); };
  assert.deepEqual(await go('siliconflow', () => json({ data: [] })), { ok: true, region: 'cn' }); assert.match(calls[0].url, /siliconflow\.cn\/v1\/models\?type=audio$/); assert.equal(calls[0].init.method, 'GET');
  assert.deepEqual(await go('siliconflow', (c) => /\.com\//.test(c.url) ? json({ data: [] }) : json({}, 401)), { ok: true, region: 'intl' });
  assert.deepEqual(await go('siliconflow', () => json({}, 401)), { ok: false, reason: 'denied' });
  assert.deepEqual(await go('bailian', () => json({ output: { task_status: 'UNKNOWN' } })), { ok: true, region: 'cn' }); assert.match(calls[0].url, /dashscope\.aliyuncs\.com\/api\/v1\/tasks\/[0-9a-f-]{36}$/);
  assert.deepEqual(await go('bailian', () => json({ code: 'InvalidApiKey' }, 401)), { ok: false, reason: 'denied' });
  assert.equal((await go('bailian', () => { throw new TypeError('offline'); })).reason, 'network');
});

// ==================== 聲音效果與情緒 ====================
const V = (provider, voiceId, o = {}) => ({ provider, voiceId, rate: 1, pitch: 1, ...o });
await test('聲音標記：硅基流動只有笑聲和呼吸聲，其他的拿掉；百煉全部拿掉；都不會被唸出來', () => {
  const sf = V('siliconflow', 'alex'), bl = V('bailian', 'Cherry');
  assert.equal(F.fxStyle(sf, T.tagStyle(sf)), 'cosy'); assert.equal(F.fxStyle(bl, T.tagStyle(bl)), ''); assert.equal(F.fxStyle(V('elevenlabs', 'x', { model: 'eleven_v3' }), 'eleven'), 'eleven');
  const line = '〔笑〕好啊。〔打哈欠〕我想睡了〔咳〕。', to = (v) => T.forTts(F.toTts(line, F.fxStyle(v, T.tagStyle(v))), v).replace(/\s+/g, ' ').trim();
  assert.match(to(sf), /^\[laughter\] ?好啊。 ?\[breath\] ?我想睡了。?$/); assert.doesNotMatch(to(bl), /[\[〔]/);
  const rule = F.rule({ fx: 'cosy', sing: false, mood: true }); assert.match(rule, /〔笑〕/); assert.doesNotMatch(rule, /〔咳〕/);
});
await test('情緒：硅基流動和百煉寫成一句中文說話方式，接上使用者自己寫的；不會演的只調語速', () => {
  const kind = (v) => F.moodKind(v, T.tagStyle(v));
  assert.equal(kind(V('siliconflow', 'alex')), 'cosy'); assert.equal(kind(V('bailian', 'Cherry')), 'qwen'); assert.equal(kind(V('bailian', 'Dylan')), 'shape');
  const m = F.moodVoice('開心', V('siliconflow', 'alex', { instruct: '輕聲' }), 'cosy'); assert.equal(m.voice.instruct, F.HOW['開心'] + '，輕聲'); assert.equal(m.pre, ''); assert.equal(m.voice.rate, 1);
  assert.equal(F.moodVoice('生氣', V('bailian', 'Dylan'), 'shape').voice.instruct, undefined);
  for (const [name] of F.MOODS) { assert.ok(F.HOW[name], '每一種情緒都有說話方式：' + name); assert.equal(H.say(F.HOW[name]), F.HOW[name], '寫的是簡體：' + name); assert.match(F.HOW[name], /^用/); }
  assert.match(F.moodNote(V('siliconflow', 'alex'), '').text, /硅基流動/); assert.match(F.moodNote(V('bailian', 'Dylan'), '').text, /不會演情緒/);
});
await test('送去唸的字換成簡體，但不換用語；讀音不同的字不會換錯', () => {
  for (const [a, b] of [['捷運上遇到阿嬤', '捷运上遇到阿嬷'], ['這本名著的著作權', '这本名著的著作权'], ['跟著作者走', '跟着作者走'], ['乾隆年間，扭轉乾坤', '乾隆年间，扭转乾坤'], ['衣服乾了', '衣服干了'], ['我瞭解', '我了解'], ['桜の木', '桜の木'], ['사랑해', '사랑해']]) assert.equal(H.say(a), b);
  assert.equal(H.conv('便利商店的名著'), '便利店的名著', '畫面上照樣換用語，「著」也不會寫錯');
});

// ==================== 清單 ====================
await test('聲音清單：代號不重複、音色標籤都認得、聽得懂說明的名字都對得到', () => {
  const all = [...LIB.list, ...LIB.cloud]; assert.equal(new Set(all.map((e) => e.k)).size, all.length);
  assert.deepEqual([LIB.cloud.filter((e) => e.p === 'siliconflow').length, LIB.cloud.filter((e) => e.p === 'bailian').length], [8, 36]);
  for (const e of LIB.cloud) { assert.ok(e.n && e.d && e.id && /^[fmn]$/.test(e.g) && /^(teen|young|adult)$/.test(e.a) && /^(zh-CN|zh-HK|en-US|ja-JP|ko-KR)$/.test(e.l), e.k); assert.ok(e.t.length && e.t.every((t) => LIB.TAGS.includes(t)), e.k); assert.equal(e.pv, undefined); }
  const act = LIB.cloud.filter((e) => A.acts({ provider: e.p, voiceId: e.id })); assert.equal(act.filter((e) => e.p === 'bailian').length, 19); assert.equal(act.filter((e) => e.p === 'siliconflow').length, 8);
  assert.ok(!act.some((e) => e.w), '方言的聲音不會演');
});
console.log(`全部通過（${n} 項）`);
