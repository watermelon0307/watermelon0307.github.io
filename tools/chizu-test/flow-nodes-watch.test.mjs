// 要自己聽或定時去看的觸發器：第一次不補舊的、關掉再開不重複、尊重對方的頻率、需要允許時給按鈕、停得掉。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withLab } from './flow-nodes-kit.mjs';

// 頁面裡：W.on(觸發器) → { got, state(), stop }
const watcher = async () => { const { db } = await import('/chizu/core/db.mjs'); window.W = { db, on(trigger, id = 'f1') { const got = [], ctl = new AbortController(), stop = T.triggerType(trigger.type).watch({ trigger: { ...T.defaultsOf(T.triggerType(trigger.type)), ...trigger }, flow: { id }, emit: (d) => got.push(T.plain(d)), signal: ctl.signal }); return { got, state: () => { const s = T.N.watching.peek().get(id); return s && { ok: s.ok, text: s.text, need: s.need?.label || null }; }, press: () => T.N.watching.peek().get(id)?.need?.run(), stop: () => { ctl.abort(); stop?.(); } }; }, until: async (fn, ms = 6000) => { const t = Date.now(); while (!fn() && Date.now() - t < ms) await T.sleep(40); return !!fn(); }, back: async (key, hours = 3) => { const s = await db.kvGet(key); await db.kvSet(key, { ...s, at: new Date(Date.now() - hours * 3600e3).toISOString() }); return s; } }; };
// 語音模組一載入就會記住辨識器，所以假的要在頁面最前面就放好
const EARS = () => { window.SpeechRecognition = window.webkitSpeechRecognition = class extends EventTarget { start() { window.rec = this; setTimeout(() => this.onstart?.(), 0); } stop() { setTimeout(() => this.onend?.(), 0); } abort() { this.onend?.(); } }; };
const lab = (fn, o) => withLab(async (page, open) => { await page.evaluate(watcher); await fn(page, open); }, o);

test('訂閱：第一次只記下來，之後只送新的，重開不重複', () => lab(async (page) => {
  const r = await page.evaluate(async () => {
    const feed = (list) => new Response(`<rss version="2.0"><channel><title>站</title>${list.map((n) => `<item><title>第 ${n} 篇</title><link>https://b.example.com/${n}</link><guid>g${n}</guid><pubDate>${new Date(Date.UTC(2026, 11, n)).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`, { headers: { 'content-type': 'application/rss+xml' } }); let list = [2, 1]; T.net({ 'b.example.com': () => feed(list) }); const t = { type: 'rss', url: 'https://b.example.com/feed' };
    const a = W.on(t); await W.until(() => /記下/.test(a.state()?.text)); const first = [a.got.length, a.state().text]; a.stop(); list = [4, 3, 2, 1]; const calls = T.calls.length, soon = W.on(t); await W.until(() => /沒有漏掉/.test(soon.state()?.text)); soon.stop(); const early = T.calls.length - calls;
    await W.back('flow.watch:f1:rss'); const b = W.on(t); await W.until(() => b.got.length >= 2); b.stop(); await W.back('flow.watch:f1:rss'); const c = W.on(t); await W.until(() => /沒有新的/.test(c.state()?.text)); c.stop(); return { first, early, titles: b.got.map((x) => x.title), keys: Object.keys(b.got[0]), again: c.got.length, after: T.N.watching.peek().has('f1') };
  });
  assert.equal(r.first[0], 0); assert.match(r.first[1], /2 篇/); assert.equal(r.early, 0, '還沒到時間不會又去抓'); assert.deepEqual(r.titles, ['第 3 篇', '第 4 篇'], '舊的先'); for (const k of ['item', 'title', 'link', 'text', 'at']) assert.ok(r.keys.includes(k)); assert.equal(r.again, 0); assert.equal(r.after, false, '停掉就不留狀況');
}));

test('GitHub：帶上次的 ETag、沒變就 304、照對方說的間隔；沒有網路先等', () => lab(async (page) => {
  const r = await page.evaluate(async () => {
    const ev = (id, type, payload) => ({ id: String(id), type, payload, actor: { login: 'mei' }, created_at: '2026-12-23T00:00:00Z' }); let list = [ev(1, 'WatchEvent', { action: 'started' })], tag = 'W/"1"'; T.net({ 'api.github.com': (u, init) => (new Headers(init.headers).get('if-none-match') === tag ? new Response(null, { status: 304, headers: { 'x-poll-interval': '60' } }) : new Response(JSON.stringify(list), { headers: { etag: tag, 'x-poll-interval': '60', 'content-type': 'application/json' } })) });
    const t = { type: 'github', repo: 'https://github.com/owner/name', events: ['push', 'issues'] }, a = W.on(t); await W.until(() => /開始看/.test(a.state()?.text)); a.stop(); await W.back('flow.watch:f1:github'); const same = W.on(t); await W.until(() => /沒有新的/.test(same.state()?.text)); same.stop(); const asked = T.calls.at(-1).headers['if-none-match'];
    list = [ev(4, 'PushEvent', { ref: 'refs/heads/main', before: 'a'.repeat(40), head: 'b'.repeat(40) }), ev(3, 'IssuesEvent', { action: 'opened', issue: { number: 7, title: '壞了', body: '內容', html_url: 'https://github.com/owner/name/issues/7' } }), ev(2, 'WatchEvent', { action: 'started' }), ...list]; tag = 'W/"2"'; await W.back('flow.watch:f1:github'); const b = W.on(t); await W.until(() => b.got.length >= 2); b.stop();
    T.net({ 'api.github.com': () => new Response('{"message":"API rate limit exceeded"}', { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 1800) } }) }); await W.back('flow.watch:f1:github'); const c = W.on(t); await W.until(() => c.state()?.ok === false); const limited = c.state(); c.stop(); return { url: T.calls[0].url, asked, got: b.got.map((x) => [x.event.type, x.title, x.by, x.url]), limited };
  });
  assert.match(r.url, /repos\/owner\/name\/events/); assert.equal(r.asked, 'W/"1"'); assert.deepEqual(r.got.map((x) => x[0]), ['issues', 'push'], '沒選的種類不送'); assert.match(r.got[0][1], /新增議題 #7 壞了/); assert.match(r.got[1][1], /main/); assert.match(r.got[1][3], /compare/); assert.match(r.limited.text, /分鐘後再試/);
}));

test('收外部資料：沒同意不連、JSON 會拆開、同一筆不重複', () => lab(async (page) => {
  const r = await page.evaluate(async () => {
    const made = []; window.EventSource = class { constructor(u) { this.url = String(u); this.readyState = 1; made.push(this); setTimeout(() => this.onopen?.(), 5); } close() { this.readyState = 2; } }; const send = (o) => made.at(-1).onmessage({ data: JSON.stringify({ event: 'message', time: 1766500000, topic: 'abc', ...o }) });
    const no = W.on({ type: 'webhook', topic: 'chizu-abc123def456', agree: false }); await W.until(() => no.state()); const refused = no.state(); no.stop(); const t = { type: 'webhook', topic: 'chizu-abc123def456', agree: true }, a = W.on(t); await W.until(() => a.state()?.text === '正在聽'); send({ id: 'm1', message: '{"order":5}', title: '新訂單' }); await W.until(() => a.got.length === 1); send({ id: 'm1', message: '{"order":5}' }); send({ id: 'm2', message: '一般文字' }); await W.until(() => a.got.length === 2); await T.sleep(100); a.stop(); const b = W.on(t); await W.until(() => made.length >= 2 && b.state()?.text === '正在聽'); send({ id: 'm2', message: '一般文字' }); await T.sleep(150); b.stop();
    return { refused, got: a.got, url: made[0].url, since: new URL(made.at(-1).url).searchParams.get('since'), repeat: b.got.length, closed: made.every((m) => m.readyState === 2) };
  });
  assert.match(r.refused.text, /同意/); assert.match(r.url, /^https:\/\/ntfy\.sh\/chizu-abc123def456\/sse/); assert.deepEqual(r.got.map((g) => [g.data, g.title]), [[{ order: 5 }, '新訂單'], [{ text: '一般文字' }, '']]); assert.equal(r.since, 'm2'); assert.equal(r.repeat, 0); assert.ok(r.closed);
}));

test('位置：走進範圍才算到達，邊緣晃動不重複；沒允許時給按鈕', () => lab(async (page, open) => {
  const go = async (lat, lng) => { await page.context().setGeolocation({ latitude: lat, longitude: lng, accuracy: 10 }); await page.waitForTimeout(350); }; await go(25.1, 121.6);
  await page.evaluate(async () => { window.L = W.on({ type: 'location', lat: 25.033, lng: 121.565, radius: 200, on: 'arrive', name: '公司' }); window.V = W.on({ type: 'location', lat: 25.033, lng: 121.565, radius: 200, on: 'leave' }, 'f2'); await W.until(() => /公里/.test(L.state()?.text)); }); await go(25.0331, 121.5651); await go(25.0349, 121.565); await go(25.0331, 121.565); await go(25.05, 121.6); const r = await page.evaluate(() => { const o = { in: L.got, out: V.got }; L.stop(); V.stop(); return o; });
  assert.equal(r.in.length, 1); assert.equal(r.in[0].place, '公司'); assert.equal(r.out.length, 1);
  const other = await open({ size: 'phone', path: '/chizu/DEV.md' }); assert.ok(other);
}, { permissions: ['geolocation'] }));

test('NFC、電量、網路、快速鍵、打開頁面、語音口令', () => lab(async (page) => {
  const r = await page.evaluate(async () => {
    const out = {}; const nf = W.on({ type: 'nfc' }); await W.until(() => nf.state()); out.noNfc = nf.state().text; nf.stop(); window.NDEFReader = class { async scan() { window.reader = this; } }; const n = W.on({ type: 'nfc', serial: '04:A2' }); await W.until(() => n.state()?.need); out.need = n.state().need; await n.press(); const tag = (s) => reader.onreading({ serialNumber: s, message: { records: [{ recordType: 'text', data: new TextEncoder().encode('早安') }] } }); tag('04:a2'); tag('04:a2'); tag('ff:ff'); out.nfc = n.got; n.stop();
    const bat = Object.assign(new EventTarget(), { level: 0.5, charging: false }); navigator.getBattery = async () => bat; const set = (level, charging = false) => { Object.assign(bat, { level, charging }); bat.dispatchEvent(new Event('levelchange')); }; const b = W.on({ type: 'device', what: 'battery', below: 20 }); await W.until(() => /50%/.test(b.state()?.text)); set(0.19); set(0.18); set(0.6, true); set(0.1); out.battery = b.got.map((x) => x.level); b.stop();
    out.key = W.on({ type: 'hotkey', keys: 'mod+shift+k' }, 'k'); window.K = out.key; delete out.key; window.R = W.on({ type: 'app.open', moduleId: 'tasks' }, 'r'); window.O = W.on({ type: 'app.open' }, 'o'); await W.until(() => K.state() && R.state() && O.got.length); out.open = O.got.length; const twice = W.on({ type: 'app.open' }, 'o'); await T.sleep(150); out.twice = twice.got.length; location.hash = '#/tasks'; await W.until(() => R.got.length); location.hash = '#/tasks/x'; await T.sleep(80); out.enter = R.got.map((x) => x.moduleId);
    const v = W.on({ type: 'voice', phrase: '開始工作' }, 'v'); await W.until(() => v.state()?.need || window.rec); if (!window.rec) await v.press(); await W.until(() => window.rec); const hear = (text, isFinal = false) => window.rec.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: text, confidence: 1 }], { isFinal })] }); hear('嗯 开始工作'); await W.until(() => v.got.length); out.voice = v.got.length; hear('嗯 开始工作 謝謝', true); await T.sleep(150); out.voiceAgain = v.got.length; v.stop(); return T.plain(out);
  });
  await page.keyboard.press('Control+Shift+K'); await page.keyboard.press('k'); const keys = await page.evaluate(() => K.got.length); await page.evaluate(() => { K.stop(); R.stop(); O.stop(); });
  assert.match(r.noNfc, /Android/); assert.match(r.need, /NFC/); assert.deepEqual(r.nfc.map((x) => [x.serial, x.text]), [['04:a2', '早安']]); assert.deepEqual(r.battery, [19, 10], '充過電才會再提醒'); assert.equal(keys, 1); assert.deepEqual([r.open, r.twice], [1, 0]); assert.deepEqual(r.enter, ['tasks']); assert.equal(r.voice, 1); assert.equal(r.voiceAgain, 1);
}, { init: EARS, permissions: ['microphone'] }));

test('斷網再回來、還沒設定好的都說得出原因', () => lab(async (page) => {
  await page.evaluate(() => { window.N = W.on({ type: 'device', what: 'online' }); }); await page.waitForTimeout(200); await page.context().setOffline(true); await page.waitForTimeout(100); await page.context().setOffline(false); const back = await page.evaluate(async () => { await W.until(() => N.got.length, 5000); N.stop(); return N.got; });
  const why = await page.evaluate(async () => { const o = {}; for (const t of [{ type: 'rss' }, { type: 'github' }, { type: 'mail' }, { type: 'webhook' }, { type: 'location' }, { type: 'voice' }, { type: 'hotkey' }]) { const w = W.on(t, 'x-' + t.type); await W.until(() => w.state()); o[t.type] = w.state(); w.stop(); } return o; });
  assert.equal(back.length, 1); for (const [k, s] of Object.entries(why)) { assert.equal(s.ok, false, k); assert.match(s.text, /還沒|太短/, k); }
}));
