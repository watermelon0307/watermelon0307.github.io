// The monitoring collector on its own: percentiles, daily roll-ups shared by
// two tabs, availability rules, goal verdicts, privacy filters and failures.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source = readFileSync(new URL('../../os/monitor-core.js', import.meta.url), 'utf8');

function storage(shared = new Map()) {
  const api = {
    fail: false, writes: 0,
    getItem: k => shared.has(k) ? shared.get(k) : null,
    setItem(k, v) { if (api.fail) throw Object.assign(new Error('quota'), {name: 'QuotaExceededError'}); api.writes++; shared.set(k, String(v)); },
    removeItem: k => { shared.delete(k); }
  };
  return api;
}
function tab({store = storage(), now = Date.UTC(2026, 11, 17, 4), heap, tasks} = {}) {
  const listeners = {}, timers = new Map();
  let clock = now, id = 0;
  const document = {
    hidden: false,
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    querySelector: () => ({getAttribute: () => 'test-build'}),
    getElementsByTagName: () => []
  };
  const ctx = vm.createContext({
    document, localStorage: store, console, Math, JSON, Number, Object, String, Set, Map, Uint8Array,
    Date: class extends Date { constructor(...a) { super(...(a.length ? a : [clock])); } static now() { return clock; } },
    performance: {now: () => clock - now, memory: heap ? {get usedJSHeapSize() { return heap.used; }, jsHeapSizeLimit: 4096 * 1048576} : undefined},
    crypto: globalThis.crypto,
    setTimeout(fn, ms) { timers.set(++id, {fn, at: clock + ms}); return id; },
    clearTimeout: n => timers.delete(n), setInterval: () => 0, clearInterval() {},
    addEventListener(type, fn) { (listeners['window:' + type] ||= []).push(fn); }
  });
  ctx.window = ctx;
  if (tasks) ctx.WarmthTasks = {snapshot: () => ({...tasks})};
  vm.runInContext(source, ctx);
  return {
    monitor: ctx.WarmthMonitor, store, document,
    advance(ms) { clock += ms; for (const [key, t] of [...timers]) if (t.at <= clock) { timers.delete(key); t.fn(); } },
    fire(type) { for (const fn of listeners[type] || []) fn(); },
    timers
  };
}
const plain = value => JSON.parse(JSON.stringify(value));
// The collector keys days by the device's local date.
const localDay = ms => { const d = new Date(ms), p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
const TODAY = localDay(Date.UTC(2026, 11, 17, 4));

{
  const {monitor} = tab();
  // 100 samples from 1 to 100 ms: exact P50 50, P95 95.
  for (let i = 1; i <= 100; i++) monitor.observe('open', i);
  const open = monitor.snapshot('session').hist.open;
  assert.equal(open.n, 100);
  assert.equal(open.max, 100);
  assert.ok(Math.abs(open.p50 - 50) <= 12.5, 'P50 stays inside its bucket: ' + open.p50);
  assert.ok(open.p95 > 75 && open.p95 <= 100, 'P95 stays inside its bucket: ' + open.p95);
  assert.ok(open.p99 <= open.max);
  assert.equal(open.mean, 50.5);
  // One slow outlier is reported as the maximum and never invented below it.
  monitor.observe('send-visible', 7);
  monitor.observe('send-visible', 123456);
  const send = monitor.snapshot('session').hist['send-visible'];
  assert.equal(send.max, 123456);
  assert.equal(send.p99, 123456);
  // Unknown metrics, negative and non-finite values are ignored.
  monitor.observe('password', 5); monitor.observe('open', -1); monitor.observe('open', NaN); monitor.observe('open', Infinity);
  assert.equal(monitor.snapshot('session').hist.open.n, 100);
  assert.equal(monitor.snapshot('session').hist.password, undefined);
  console.log('✓ 分桶百分位落在所屬區間內，不超過實測最大值，忽略未登記的指標與無效數值');
}

{
  // Two tabs add to the same day. Neither overwrites the other.
  const shared = new Map(), a = tab({store: storage(shared)}), b = tab({store: storage(shared)});
  for (let i = 0; i < 30; i++) a.monitor.observe('open', 80);
  for (let i = 0; i < 10; i++) b.monitor.observe('open', 400);
  assert.equal(a.monitor.flush(), true);
  assert.equal(b.monitor.flush(), true);
  const merged = a.monitor.snapshot('today').hist.open;
  assert.equal(merged.n, 40);
  assert.equal(merged.max, 400);
  assert.equal(b.monitor.snapshot('week').hist.open.n, 40);
  // A second flush without new samples writes nothing.
  const writes = a.store.writes;
  a.monitor.flush();
  assert.equal(a.store.writes, writes);
  // Unsaved samples are part of the period view before the next flush.
  a.monitor.observe('open', 90);
  assert.equal(a.monitor.snapshot('today').hist.open.n, 41);
  // The timer saves after 20 seconds while visible and is not rescheduled per sample.
  for (let i = 0; i < 50; i++) a.monitor.observe('api', 3);
  assert.equal(a.timers.size, 1);
  a.advance(20000);
  assert.equal(JSON.parse(shared.get('warmth.diag.monitor.v1')).days[TODAY].h.api.n, 50);
  console.log('✓ 兩個分頁的當日統計相加，未存檔的樣本仍計入，20 秒合併寫入一次');
}

{
  // Old days expire, damaged records are replaced, the newest 30 days stay.
  const shared = new Map(), days = {};
  const day = n => localDay(Date.UTC(2026, 11, 17, 4) - n * 864e5);
  for (let i = 0; i < 45; i++) days[day(i)] = {h: {open: {n: 1, s: 100, m: 100, b: {8: 1}}}, m: {ok: 1}};
  days['not-a-day'] = {h: {}};
  days[day(3)].h.secret = {n: 1, s: 1, m: 1, b: {0: 1}};
  days[day(4)].h.open = {n: 'x', b: []};
  days[day(5)].e = {'<script>': 9, TypeError: 2};
  shared.set('warmth.diag.monitor.v1', JSON.stringify({v: 1, days}));
  const t = tab({store: storage(shared)});
  const month = t.monitor.snapshot('month');
  assert.equal(month.days.length, 30);
  assert.equal(month.hist.open.n, 29, 'the damaged histogram is skipped');
  assert.equal(month.model.ok, 30);
  assert.deepEqual(plain(month.errors), {TypeError: 2});
  assert.equal(month.hist.secret, undefined);
  t.monitor.observe('open', 10);
  t.monitor.flush();
  const kept = Object.keys(JSON.parse(shared.get('warmth.diag.monitor.v1')).days);
  assert.equal(kept.length, 30);
  assert.ok(!kept.includes('not-a-day') && !kept.includes(day(30)));
  shared.set('warmth.diag.monitor.v1', '{broken');
  assert.equal(t.monitor.snapshot('month').hist.open, undefined);
  t.monitor.observe('open', 10);
  assert.equal(t.monitor.flush(), true);
  assert.equal(JSON.parse(shared.get('warmth.diag.monitor.v1')).v, 1);
  console.log('✓ 只保留最近 30 天，損壞或未登記的欄位不讀入，壞掉的存檔可重新開始');
}

{
  const {monitor} = tab();
  // 997 answered, 2 upstream failures, 1 timeout: availability 99.7%.
  for (let i = 0; i < 997; i++) monitor.model({purpose: 'chat', ok: true, ms: 900, ttft: 300, official: true});
  monitor.model({purpose: 'chat', ok: false, kind: 'official_down', ms: 50, official: true});
  monitor.model({purpose: 'chat', ok: false, kind: 'server', ms: 50, official: true});
  monitor.model({purpose: 'memory', ok: false, kind: 'timeout', ms: 60000, official: true});
  // Not service failures: quota, sign-in, a wrong key, cancelling, being offline.
  for (const kind of ['quota', 'login', 'auth', 'offline', 'filter']) monitor.model({purpose: 'chat', ok: false, kind, official: true});
  monitor.model({purpose: 'chat', ok: false, aborted: true, kind: 'timeout', official: true});
  monitor.model({purpose: 'chat', ok: false, kind: 'sk-live-secret-value', official: true});
  monitor.fallback();
  // A custom provider counts in the total, not in the official service.
  monitor.model({purpose: 'chat', ok: true, ms: 100, official: false});
  monitor.model({purpose: 'chat', ok: false, kind: 'network', official: false});
  const s = monitor.snapshot('session');
  assert.deepEqual([s.official.ok, s.official.fail, s.official.client, s.official.cancel, s.official.fb], [997, 3, 6, 1, 1]);
  assert.equal(s.official.valid, 1000);
  assert.equal(s.official.rate, 99.7);
  assert.equal(s.official.k.unknown, 1);
  assert.equal(s.official.k['sk-live-secret-value'], undefined);
  assert.deepEqual([s.model.ok, s.model.fail, s.model.valid], [998, 4, 1002]);
  assert.equal(s.hist.reply.n, 998, 'only answered chat replies are timed');
  const goal = s.goals.find(g => g.id === 'availability');
  assert.deepEqual([goal.state, goal.value, goal.n, goal.official], ['fail', 99.7, 1000, true]);
  assert.equal(s.models.length, 80);
  assert.equal(s.models[0].outcome, 'fail');
  console.log('✓ 可用性只以有效請求為分母，取消、額度、登入與金鑰問題另計，官方與自訂服務分開');
}

{
  const {monitor} = tab();
  let goals = monitor.snapshot('session').goals;
  assert.deepEqual(plain(goals.map(g => g.state)), ['nodata', 'nodata', 'nodata', 'nodata']);
  // Three fast opens are a direction, not a verdict.
  for (let i = 0; i < 3; i++) monitor.observe('open', 60);
  goals = monitor.snapshot('session').goals;
  assert.deepEqual([goals[1].state, goals[1].ok, goals[1].n], ['early', true, 3]);
  for (let i = 0; i < 17; i++) monitor.observe('open', 60);
  assert.equal(monitor.snapshot('session').goals[1].state, 'pass');
  // Two slow ones out of 22 move P95 past 150 ms.
  monitor.observe('open', 900); monitor.observe('open', 900);
  const open = monitor.snapshot('session').goals[1];
  assert.equal(open.state, 'fail');
  assert.ok(open.value > 150);
  for (let i = 0; i < 20; i++) monitor.observe('send-visible', 40);
  assert.equal(monitor.snapshot('session').goals[2].state, 'pass');
  // 16.7 ms frames are 60 FPS, 34 ms frames are not.
  for (let i = 0; i < 120; i++) monitor.observe('frame', 16.7);
  let s = monitor.snapshot('session');
  assert.deepEqual([s.fps, s.slowFrames, s.goals[0].state], [60, 0, 'pass']);
  for (let i = 0; i < 120; i++) monitor.observe('frame', 50);
  s = monitor.snapshot('session');
  assert.deepEqual([s.fps, s.slowFrames, s.goals[0].state], [30, 120, 'fail']);
  // A handful of requests cannot prove 99.9%.
  for (let i = 0; i < 12; i++) monitor.model({purpose: 'chat', ok: true, ms: 10});
  const service = monitor.snapshot('session').goals[3];
  assert.deepEqual([service.state, service.value, service.ok, service.official], ['early', 100, true, false]);
  console.log('✓ 樣本不足時只標示方向，達到樣本數才判定達標或未達標');
}

{
  const shared = new Map(), t = tab({store: storage(shared), tasks: {completed: 4, failed: 1, retried: 2, cancelled: 3}});
  const {monitor} = t, secret = 'https://example.test/v1/chat?key=sk-abcdef1234567890';
  monitor.trace('window.open', 120, {page: 'Main', reused: true, url: secret, note: '私人對話內容', 'Bad Key': 1, depth: 2.5});
  monitor.trace('made.up', 5, {});
  monitor.trace('api.local', 80, {route: 'GET /api/conversations/*/messages'});
  monitor.trace('api.local', 80, {route: secret});
  // Labels that look like a key, a record id, a host or a file are dropped too.
  monitor.trace('search.index', 5, {a: 'sk-abcdef1234567890abcdef', b: 'room_1730000000000', c: 'example.test', d: 'a@b', e: 'Main.dc.html', kind: 'rooms'});
  monitor.error('TypeError'); monitor.error(secret);
  monitor.job('proactive', 40, true); monitor.job(secret, 30, false);
  monitor.observe('send-visible', 45);
  t.advance(2000);
  monitor.model({purpose: 'chat', ok: true, ms: 1500, ttft: 400, official: true, text: secret});
  const s = monitor.snapshot('session');
  const all = JSON.stringify([s, monitor.report(), monitor.otlp()]);
  monitor.flush();
  assert.ok(!all.includes('sk-abcdef') && !all.includes('example.test') && !all.includes('私人'), 'no free text survives');
  assert.ok(![...shared.values()].join('').includes('sk-abcdef'));
  assert.deepEqual(plain(s.errors), {TypeError: 1, RuntimeError: 1});
  assert.deepEqual(plain(s.jobs), {ok: 1, fail: 1});
  assert.deepEqual(plain(s.taskTotals), {c: 4, f: 1, r: 2, x: 3});
  const open = s.spans.find(x => x.name === 'window.open');
  assert.deepEqual(plain(open.attrs), {page: 'Main', reused: true, depth: 2.5});
  assert.equal(s.spans.filter(x => x.name === 'api.local')[0].attrs.route, undefined);
  assert.equal(s.spans.filter(x => x.name === 'api.local')[1].attrs.route, 'GET /api/conversations/*/messages');
  assert.deepEqual(plain(s.spans.find(x => x.name === 'search.index').attrs), {kind: 'rooms'});
  assert.equal(s.spans.find(x => x.name === 'job.run' && x.attrs.ok === false).attrs.type, 'other');
  // The reply joins the turn that became visible two seconds earlier.
  const sent = s.spans.find(x => x.name === 'chat.send_visible'), reply = s.spans.find(x => x.name === 'model.request');
  assert.equal(reply.traceId, sent.traceId);
  assert.equal(reply.parentId, sent.spanId);
  const export_ = monitor.otlp().resourceSpans[0];
  assert.equal(export_.resource.attributes[0].value.stringValue, 'warmth-web');
  const out = export_.scopeSpans[0].spans;
  assert.ok(out.every(x => /^[0-9a-f]{32}$/.test(x.traceId) && /^[0-9a-f]{16}$/.test(x.spanId) && /^\d+$/.test(x.startTimeUnixNano)));
  assert.equal(out.find(x => x.name === 'model.request').parentSpanId, sent.spanId);
  assert.equal(out.find(x => x.name === 'job.run' && x.attributes.some(a => a.key === 'ok' && a.value.boolValue === false)).status.code, 2);
  assert.ok(BigInt(out[0].endTimeUnixNano) >= BigInt(out[0].startTimeUnixNano));
  for (let i = 0; i < 400; i++) monitor.trace('db.save', 1, {});
  assert.equal(monitor.otlp().resourceSpans[0].scopeSpans[0].spans.length, 240);
  // Task counters are deltas: reading twice does not count them twice.
  assert.deepEqual(plain(monitor.snapshot('session').taskTotals), {c: 4, f: 1, r: 2, x: 3});
  console.log('✓ 追蹤與報告只留固定標籤和數值，回覆接在同一輪送出之後，匯出符合 OTLP 欄位');
}

{
  const shared = new Map(), store = storage(shared), heap = {used: 50 * 1048576};
  const t = tab({store, heap}), {monitor} = t;
  assert.equal(monitor.snapshot('session').memory.heapMiB, 50);
  heap.used = 82.4 * 1048576;
  monitor.snapshot('session');
  assert.equal(monitor.snapshot('session').heapMax, 82);
  // A full disk keeps the numbers in memory and reports the failure once asked.
  monitor.observe('open', 70);
  store.fail = true;
  assert.equal(monitor.flush(), false);
  assert.equal(monitor.snapshot('today').storeFailed, true);
  assert.equal(monitor.snapshot('today').hist.open.n, 1);
  store.fail = false;
  assert.equal(monitor.flush(), true);
  assert.equal(monitor.snapshot('today').storeFailed, false);
  assert.equal(JSON.parse(shared.get('warmth.diag.monitor.v1')).days[TODAY].h.open.n, 1);
  // Hidden documents save at once and do not arm the timer.
  monitor.observe('open', 70);
  t.document.hidden = true;
  t.fire('visibilitychange');
  assert.equal(JSON.parse(shared.get('warmth.diag.monitor.v1')).days[TODAY].h.open.n, 2);
  monitor.observe('open', 70);
  assert.equal(t.timers.size, 0);
  t.document.hidden = false;
  // Pausing stops every collector and survives a reload of the module.
  assert.equal(monitor.setEnabled(false), true);
  assert.equal(shared.get('warmth.diag.monitor.off'), '1');
  monitor.observe('open', 70); monitor.model({purpose: 'chat', ok: true, ms: 5}); monitor.error('TypeError'); monitor.trace('db.save', 1, {});
  monitor.job('proactive', 5, true); monitor.fallback();
  const paused = monitor.snapshot('today');
  assert.deepEqual([paused.enabled, paused.hist.open.n, paused.model.ok, paused.jobs.ok], [false, 3, 0, 0]);
  assert.equal(tab({store}).monitor.enabled, false);
  assert.equal(monitor.setEnabled(true), true);
  assert.equal(shared.has('warmth.diag.monitor.off'), false);
  // Clearing removes the stored days and this session's samples.
  assert.equal(monitor.clear(), true);
  assert.equal(shared.has('warmth.diag.monitor.v1'), false);
  const empty = monitor.snapshot('month');
  assert.deepEqual([Object.keys(empty.hist).length, empty.model.valid, empty.spans.length, empty.heap.length <= 1], [0, 0, 0, true]);
  console.log('✓ 空間不足時保留記憶體內統計並可重試，切到背景立即存檔，暫停與清除確實生效');
}

{
  // 監控資料只留在這台裝置：雲端存檔與匯出檔各有一份「不帶走」的規則，兩份都要蓋到監控用的鍵。
  // 以前鍵名不在規則裡：每日統計跟著存檔上傳，還原到另一台後數字一變又再上傳一次。
  const keys = [.../const KEY = '([^']+)', OFF = '([^']+)'/.exec(source).slice(1)];
  assert.equal(keys.length, 2);
  const rule = (file, name) => {
    const text = readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
    const line = text.split('\n').find(row => row.includes(name + ' = /'));
    assert.ok(line, file + ' 裡找不到 ' + name);
    const body = line.slice(line.indexOf('= /') + 3, line.lastIndexOf('/;'));
    return new RegExp(body);
  };
  const cloud = rule('yw-cloud-save.js', 'const EXCL'), exported = rule('yw-idn.js', 'var OMIT_EXPORT');
  for (const key of keys) {
    assert.equal(cloud.test(key), true, '雲端存檔不能帶走 ' + key);
    assert.equal(exported.test(key), true, '匯出檔不能帶走 ' + key);
  }
  // 對照：一般設定不在排除規則裡（規則沒有被寫成什麼都排除）。
  assert.equal(cloud.test('warmth.monitor.v1') || exported.test('warmth.monitor.v1'), false);
  console.log('✓ 監控資料的兩個鍵都被雲端存檔與匯出檔排除');
}
