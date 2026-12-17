// WARMTH performance monitoring centre: the shell-level collector.
// Shared with same-origin windows through window.top.WarmthMonitor.
// It keeps numbers and fixed labels only. Never text, URLs, SQL, prompts,
// account, provider or model identifiers. Nothing here leaves the device:
// the daily roll-ups live in this browser's localStorage for 30 days and the
// span export is a file the user saves by hand.
(() => {
  'use strict';
  if (window.WarmthMonitor) return;
  // 兩個鍵都放在 warmth.diag. 底下：雲端存檔（yw-cloud-save.js 的 EXCL）與匯出檔（yw-idn.js 的 OMIT_EXPORT）
  // 都把這個開頭當成「只留在這台裝置」。換名字之前先確認兩邊都排除，不然每日統計會跟著存檔上傳、還原到別台。
  const KEY = 'warmth.diag.monitor.v1', OFF = 'warmth.diag.monitor.off', KEEP_DAYS = 30;
  // Upper bucket bounds in ms. One fixed scale lets days and tabs be merged.
  const BOUNDS = Object.freeze([4, 8, 12, 17, 25, 34, 50, 75, 100, 150, 200, 300, 500, 750,
    1000, 1500, 2500, 4000, 6000, 10000, 15000, 30000, 60000]);
  const METRICS = new Set(['open', 'open-new', 'open-warm', 'navigation', 'send-visible', 'input',
    'api', 'ttft', 'reply', 'save', 'longtask', 'job', 'queue', 'frame', 'chat-render', 'stream', 'sched']);
  // Development targets from the 2027 plan. They are goals, not measurements.
  const TARGETS = Object.freeze({
    fps: Object.freeze({ min: 60, pass: 58, need: 120 }),
    open: Object.freeze({ p95: 150, need: 20 }),
    send: Object.freeze({ p95: 100, need: 20 }),
    availability: Object.freeze({ min: 99.9, need: 1000 })
  });
  // Outcomes that count against availability: the service did not answer a
  // valid request. Sign-in, quota, key, model name or content problems are the
  // request's own and stay out of the denominator, as do user cancellations.
  const SERVICE_FAIL = new Set(['official_busy', 'official_down', 'server', 'timeout', 'network', 'rate']);
  const KINDS = new Set(['official_busy', 'official_down', 'official_cfg', 'official_off', 'server', 'timeout',
    'network', 'offline', 'rate', 'login', 'relogin', 'auth', 'quota', 'coins', 'balance', 'model', 'url',
    'request', 'context', 'filter', 'empty', 'region', 'cors', 'billing_pending', 'charge_conflict', 'adult', 'unknown']);
  const ERRORS = new Set(['TypeError', 'SyntaxError', 'RangeError', 'ReferenceError', 'QuotaExceededError',
    'SecurityError', 'AbortError', 'TimeoutError', 'NetworkError', 'Promise', '資源載入失敗', 'RuntimeError']);
  const SPANS = new Set(['window.open', 'chat.send_visible', 'model.request', 'api.local', 'db.save',
    'job.run', 'task.run', 'search.index']);
  // A label has no dot, colon, long token or long number, so it cannot spell
  // a URL, host, address, file name, key or record id.
  const LABEL = /^[A-Za-z0-9_*\/ -]{1,48}$/;
  const labelOk = v => LABEL.test(v) && !/[A-Za-z0-9_-]{21,}/.test(v) && (v.match(/\d/g) || []).length <= 4;

  const clock = () => performance.now();
  const wall = () => Date.now();
  function dayOf(ms) {
    const d = new Date(ms);
    const pad = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  // ---------- histograms ----------
  function bucket(ms) {
    let lo = 0, hi = BOUNDS.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (ms <= BOUNDS[mid]) hi = mid; else lo = mid + 1; }
    return lo;   // BOUNDS.length is the overflow bucket
  }
  const emptyHist = () => ({ n: 0, s: 0, m: 0, b: {} });
  function addSample(h, ms) {
    h.n++; h.s += ms; if (ms > h.m) h.m = ms;
    const i = bucket(ms);
    h.b[i] = (h.b[i] || 0) + 1;
  }
  function validHist(h) {
    return !!h && Number.isFinite(h.n) && h.n >= 0 && Number.isFinite(h.s) && Number.isFinite(h.m) &&
      !!h.b && typeof h.b === 'object' && !Array.isArray(h.b);
  }
  function mergeHist(into, from) {
    if (!validHist(from)) return into;
    into.n += from.n; into.s += from.s; if (from.m > into.m) into.m = from.m;
    for (const k of Object.keys(from.b)) {
      const i = Number(k), c = from.b[k];
      if (Number.isInteger(i) && i >= 0 && i <= BOUNDS.length && Number.isFinite(c) && c > 0) into.b[i] = (into.b[i] || 0) + c;
    }
    return into;
  }
  // Nearest-rank bucket, linear inside it, never above the recorded maximum.
  function quantile(h, q) {
    if (!h.n) return null;
    const rank = Math.max(1, Math.ceil(h.n * q));
    let seen = 0;
    for (let i = 0; i <= BOUNDS.length; i++) {
      const c = h.b[i] || 0;
      if (!c) continue;
      if (seen + c >= rank) {
        const low = i ? BOUNDS[i - 1] : 0, high = i < BOUNDS.length ? BOUNDS[i] : h.m;
        return Math.min(h.m, low + (Math.max(high, low) - low) * ((rank - seen) / c));
      }
      seen += c;
    }
    return h.m;
  }
  function summary(h) {
    if (!h || !h.n) return null;
    const r = v => Math.round(v * 10) / 10;
    return { n: h.n, mean: r(h.s / h.n), p50: r(quantile(h, .5)), p95: r(quantile(h, .95)), p99: r(quantile(h, .99)), max: r(h.m) };
  }

  // ---------- one day of roll-up ----------
  const emptyModel = () => ({ ok: 0, fail: 0, client: 0, cancel: 0, fb: 0, k: {} });
  const emptyDay = () => ({ h: {}, m: emptyModel(), o: emptyModel(), e: {}, j: { ok: 0, fail: 0 }, t: { c: 0, f: 0, r: 0, x: 0 }, heap: 0 });
  const count = v => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  function mergeModel(into, from) {
    if (!from || typeof from !== 'object') return;
    for (const k of ['ok', 'fail', 'client', 'cancel', 'fb']) into[k] += count(from[k]);
    if (from.k && typeof from.k === 'object') for (const k of Object.keys(from.k)) if (KINDS.has(k)) into.k[k] = (into.k[k] || 0) + count(from.k[k]);
  }
  function mergeDay(into, from) {
    if (!from || typeof from !== 'object') return into;
    if (from.h && typeof from.h === 'object') for (const k of Object.keys(from.h)) {
      if (METRICS.has(k)) mergeHist(into.h[k] || (into.h[k] = emptyHist()), from.h[k]);
    }
    mergeModel(into.m, from.m); mergeModel(into.o, from.o);
    if (from.e && typeof from.e === 'object') for (const k of Object.keys(from.e)) if (ERRORS.has(k)) into.e[k] = (into.e[k] || 0) + count(from.e[k]);
    if (from.j) { into.j.ok += count(from.j.ok); into.j.fail += count(from.j.fail); }
    if (from.t) for (const k of ['c', 'f', 'r', 'x']) into.t[k] += count(from.t[k]);
    if (Number.isFinite(from.heap) && from.heap > into.heap) into.heap = Math.round(from.heap);
    return into;
  }

  // ---------- state ----------
  let enabled = true;
  try { enabled = localStorage.getItem(OFF) !== '1'; } catch { /* storage may be blocked */ }
  const since = wall();
  const session = emptyDay();
  let pending = new Map(), dirty = false, flushTimer = 0, storeFailed = false;
  const heap = [], spans = [], models = [];
  let lastTasks = null, lastSend = null;

  function slot(at) {
    const key = dayOf(at);
    let day = pending.get(key);
    if (!day) pending.set(key, day = emptyDay());
    return day;
  }
  function touch() {
    dirty = true;
    if (flushTimer || document.hidden) return;
    flushTimer = setTimeout(() => { flushTimer = 0; flush(); }, 20000);
  }
  function readStore() {
    try {
      const data = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (data && data.v === 1 && data.days && typeof data.days === 'object' && !Array.isArray(data.days)) return data.days;
    } catch { /* a damaged record starts over */ }
    return {};
  }
  function prune(days, now) {
    const oldest = dayOf(now - (KEEP_DAYS - 1) * 864e5);
    for (const key of Object.keys(days)) if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || key < oldest) delete days[key];
    return days;
  }
  function taskDelta() {
    let now = null;
    try { now = window.WarmthTasks?.snapshot() || null; } catch { now = null; }
    if (!now) return;
    const prev = lastTasks || { completed: 0, failed: 0, retried: 0, cancelled: 0 };
    lastTasks = { completed: now.completed, failed: now.failed, retried: now.retried, cancelled: now.cancelled };
    const d = { c: now.completed - prev.completed, f: now.failed - prev.failed, r: now.retried - prev.retried, x: now.cancelled - prev.cancelled };
    if (!(d.c > 0 || d.f > 0 || d.r > 0 || d.x > 0)) return;
    for (const target of [session, slot(wall())]) for (const k of ['c', 'f', 'r', 'x']) target.t[k] += count(d[k]);
    dirty = true;
  }
  // Add this tab's deltas to what any tab has stored. A failed write keeps
  // the deltas in memory and is retried on the next flush.
  function flush() {
    clearTimeout(flushTimer); flushTimer = 0;
    if (enabled) taskDelta();
    if (!dirty) return true;
    try {
      const days = prune(readStore(), wall());
      for (const [key, delta] of pending) days[key] = mergeDay(mergeDay(emptyDay(), days[key]), delta);
      prune(days, wall());
      let raw = JSON.stringify({ v: 1, days });
      try { localStorage.setItem(KEY, raw); }
      catch {
        // Out of space: keep the most recent week before giving up.
        const keep = Object.keys(days).sort().slice(-7), small = {};
        for (const key of keep) small[key] = days[key];
        raw = JSON.stringify({ v: 1, days: small });
        localStorage.setItem(KEY, raw);
      }
      pending = new Map(); dirty = false; storeFailed = false;
      return true;
    } catch { storeFailed = true; return false; }
  }

  // ---------- collectors ----------
  function observe(metric, ms) {
    if (!enabled || !METRICS.has(metric) || !Number.isFinite(ms) || ms < 0) return;
    const value = Math.min(ms, 6e5), at = wall();
    addSample(session.h[metric] || (session.h[metric] = emptyHist()), value);
    const day = slot(at);
    addSample(day.h[metric] || (day.h[metric] = emptyHist()), value);
    touch();
    if (metric === 'send-visible') lastSend = pushSpan('chat.send_visible', value, {}, null);
    else if (metric === 'save') pushSpan('db.save', value, {}, null);
  }
  function model(event) {
    if (!enabled || !event || typeof event !== 'object') return;
    const chat = event.purpose === 'chat', official = event.official === true;
    const ms = Number.isFinite(event.ms) && event.ms >= 0 ? event.ms : null;
    const ttft = Number.isFinite(event.ttft) && event.ttft >= 0 ? event.ttft : null;
    let outcome, kind = '';
    if (event.ok === true) outcome = 'ok';
    else if (event.aborted === true) outcome = 'cancel';
    else {
      kind = KINDS.has(event.kind) ? event.kind : 'unknown';
      outcome = SERVICE_FAIL.has(kind) ? 'fail' : 'client';
    }
    const at = wall();
    for (const day of [session, slot(at)]) for (const group of official ? [day.m, day.o] : [day.m]) {
      group[outcome]++;
      if (kind) group.k[kind] = (group.k[kind] || 0) + 1;
    }
    if (outcome === 'ok' && chat && ms !== null) observe('reply', ms);
    models.push({ at, chat, official, outcome, kind, ms: ms === null ? null : Math.round(ms), ttft: ttft === null ? null : Math.round(ttft) });
    if (models.length > 80) models.shift();
    // A chat reply that starts soon after a visible send belongs to that turn.
    const parent = chat && lastSend && at - lastSend.at < 30000 ? lastSend : null;
    if (parent) lastSend = null;
    const attrs = { purpose: chat ? 'chat' : 'task', outcome, official };
    if (kind) attrs.kind = kind;
    if (ttft !== null) attrs.ttft_ms = Math.round(ttft);
    pushSpan('model.request', ms === null ? 0 : ms, attrs, parent);
    touch();
  }
  // The official route answered with its backup model. Still one request.
  function fallback() {
    if (!enabled) return;
    for (const day of [session, slot(wall())]) { day.m.fb++; day.o.fb++; }
    touch();
  }
  function error(category) {
    if (!enabled) return;
    const key = ERRORS.has(category) ? category : 'RuntimeError';
    for (const day of [session, slot(wall())]) day.e[key] = (day.e[key] || 0) + 1;
    touch();
  }
  function job(type, ms, ok) {
    if (!enabled) return;
    for (const day of [session, slot(wall())]) day.j[ok ? 'ok' : 'fail']++;
    if (Number.isFinite(ms) && ms >= 0) {
      observe('sched', ms);
      pushSpan('job.run', ms, { type: typeof type === 'string' && /^[a-z][a-z0-9_:-]{0,23}$/.test(type) ? type : 'other', ok: !!ok }, null);
    }
    touch();
  }

  // ---------- spans (OpenTelemetry-shaped, local only) ----------
  function hex(bytes) {
    const a = new Uint8Array(bytes);
    try { crypto.getRandomValues(a); } catch { for (let i = 0; i < bytes; i++) a[i] = Math.floor(Math.random() * 256); }
    let out = '';
    for (const v of a) out += v.toString(16).padStart(2, '0');
    return out;
  }
  function cleanAttrs(input) {
    const out = {};
    if (!input || typeof input !== 'object') return out;
    for (const key of Object.keys(input).slice(0, 8)) {
      if (!/^[a-z][a-z0-9_.]{0,23}$/.test(key)) continue;
      const v = input[key];
      if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) out[key] = v;
      else if (typeof v === 'string' && labelOk(v)) out[key] = v;
    }
    return out;
  }
  // A completed span that ends now. Callers already measured the duration.
  function pushSpan(name, ms, attrs, parent) {
    if (!SPANS.has(name) || !Number.isFinite(ms) || ms < 0) return null;
    const end = wall();
    const span = { name, traceId: parent ? parent.traceId : hex(16), spanId: hex(8), parentId: parent ? parent.spanId : '',
      at: end - ms, ms: Math.round(ms * 10) / 10, attrs: cleanAttrs(attrs) };
    spans.push(span);
    if (spans.length > 240) spans.shift();
    return span;
  }
  function trace(name, ms, attrs) {
    if (!enabled) return;
    pushSpan(name, ms, attrs, null);
  }
  function build() {
    try { return document.querySelector('meta[name="yw-build"]')?.getAttribute('content') || ''; } catch { return ''; }
  }
  function otlp() {
    const value = v => typeof v === 'boolean' ? { boolValue: v } : typeof v === 'number'
      ? (Number.isInteger(v) ? { intValue: String(v) } : { doubleValue: v }) : { stringValue: String(v) };
    const nano = ms => String(Math.round(ms)) + '000000';
    return { resourceSpans: [{
      resource: { attributes: [
        { key: 'service.name', value: { stringValue: 'warmth-web' } },
        { key: 'service.version', value: { stringValue: build() } }] },
      scopeSpans: [{ scope: { name: 'warmth.monitor', version: '1' }, spans: spans.map(s => ({
        traceId: s.traceId, spanId: s.spanId, ...(s.parentId ? { parentSpanId: s.parentId } : {}),
        name: s.name, kind: 1, startTimeUnixNano: nano(s.at), endTimeUnixNano: nano(s.at + s.ms),
        attributes: Object.keys(s.attrs).map(key => ({ key, value: value(s.attrs[key]) })),
        status: { code: s.attrs.outcome === 'fail' || s.attrs.ok === false ? 2 : 1 }
      })) }]
    }] };
  }

  // ---------- memory ----------
  let heapTimer = 0;
  function sampleHeap() {
    const used = performance.memory?.usedJSHeapSize;
    if (!enabled || !Number.isFinite(used) || used <= 0) return;
    const mib = Math.round(used / 1048576 * 10) / 10;
    heap.push({ at: wall(), mib });
    if (heap.length > 240) heap.shift();
    for (const day of [session, slot(wall())]) if (mib > day.heap) day.heap = Math.round(mib);
    dirty = true;
  }
  function heapLoop() {
    clearInterval(heapTimer); heapTimer = 0;
    if (document.hidden || !enabled || !performance.memory) return;
    sampleHeap();
    heapTimer = setInterval(sampleHeap, 30000);
  }

  // ---------- reading ----------
  function availability(group) {
    const valid = group.ok + group.fail;
    return { ...group, k: { ...group.k }, valid, rate: valid ? Math.round(group.ok / valid * 1e5) / 1e3 : null };
  }
  function view(day) {
    const hist = {};
    for (const key of Object.keys(day.h)) { const s = summary(day.h[key]); if (s) hist[key] = s; }
    const frames = day.h.frame;
    const out = { hist, model: availability(day.m), official: availability(day.o), errors: { ...day.e },
      jobs: { ...day.j }, taskTotals: { ...day.t }, heapMax: day.heap || null };
    if (frames && frames.n && frames.s > 0) {
      out.fps = Math.round(frames.n * 1000 / frames.s);
      let slow = 0;
      for (const k of Object.keys(frames.b)) if (Number(k) > bucket(34)) slow += frames.b[k];
      out.slowFrames = slow;
    }
    return out;
  }
  function range(daysBack) {
    const now = wall(), stored = readStore(), total = emptyDay(), rows = [];
    for (let i = daysBack - 1; i >= 0; i--) {
      const key = dayOf(now - i * 864e5);
      const day = mergeDay(mergeDay(emptyDay(), stored[key]), pending.get(key));
      mergeDay(total, day);
      const v = view(day);
      rows.push({ day: key, rate: v.model.rate, valid: v.model.valid, fail: v.model.fail,
        open: v.hist.open?.p95 ?? null, send: v.hist['send-visible']?.p95 ?? null, errors: Object.values(v.errors).reduce((a, b) => a + b, 0),
        heap: v.heapMax });
    }
    return { ...view(total), days: rows };
  }
  function evaluate(v) {
    // Below the sample floor a goal is neither met nor missed: 'early' with
    // the current direction in ok. A verdict needs enough samples.
    const goal = (id, value, n, need, ok, extra) => ({ id, value, n, need, ok: !!n && ok,
      state: !n ? 'nodata' : n < need ? 'early' : ok ? 'pass' : 'fail', ...extra });
    const frames = v.hist.frame, open = v.hist.open, send = v.hist['send-visible'];
    const service = v.official.valid ? v.official : v.model;
    return [
      goal('fps', v.fps ?? null, frames?.n || 0, TARGETS.fps.need, (v.fps ?? 0) >= TARGETS.fps.pass),
      goal('open', open?.p95 ?? null, open?.n || 0, TARGETS.open.need, (open?.p95 ?? Infinity) <= TARGETS.open.p95),
      goal('send', send?.p95 ?? null, send?.n || 0, TARGETS.send.need, (send?.p95 ?? Infinity) <= TARGETS.send.p95),
      goal('availability', service.rate, service.valid, TARGETS.availability.need,
        (service.rate ?? 0) >= TARGETS.availability.min, { official: !!v.official.valid })
    ];
  }
  function memory() {
    const out = { heapMiB: null, limitMiB: null, windows: null, frames: 0, nodes: 0 };
    const m = performance.memory;
    if (m && Number.isFinite(m.usedJSHeapSize)) {
      out.heapMiB = Math.round(m.usedJSHeapSize / 1048576 * 10) / 10;
      if (Number.isFinite(m.jsHeapSizeLimit) && m.jsHeapSizeLimit > 0) out.limitMiB = Math.round(m.jsHeapSizeLimit / 1048576);
    }
    try {
      out.nodes = document.getElementsByTagName('*').length;
      for (const frame of document.getElementsByTagName('iframe')) {
        out.frames++;
        try { out.nodes += frame.contentDocument?.getElementsByTagName('*').length || 0; } catch { /* cross-origin */ }
      }
    } catch { /* detached document */ }
    try { out.windows = window.WarmthOS?.depth ?? null; } catch { out.windows = null; }
    return out;
  }
  // period: 'session' | 'today' | 'week' | 'month'
  function snapshot(period = 'session') {
    if (enabled) { taskDelta(); if (!heapTimer) sampleHeap(); }
    const data = period === 'session' ? { ...view(session), days: [] }
      : range(period === 'today' ? 1 : period === 'week' ? 7 : KEEP_DAYS);
    let tasks = null, fluid = null;
    try { tasks = window.WarmthTasks?.snapshot() || null; } catch { tasks = null; }
    try { fluid = window.WarmthFluid?.snapshot() || null; } catch { fluid = null; }
    return { at: wall(), since, build: build(), enabled, period, storeFailed, targets: TARGETS, ...data,
      goals: evaluate(data), memory: memory(), heap: heap.map(p => ({ ...p })),
      models: models.map(e => ({ ...e })).reverse(), spans: spans.slice(-60).map(s => ({ ...s, attrs: { ...s.attrs } })).reverse(),
      tasks, slow: fluid?.recent || [] };
  }
  function setEnabled(on) {
    const next = !!on;
    try {
      if (next) localStorage.removeItem(OFF); else localStorage.setItem(OFF, '1');
      if ((localStorage.getItem(OFF) === '1') === next) return false;
    } catch { return false; }
    if (!next) flush();
    enabled = next;
    heapLoop();
    return true;
  }
  function clear() {
    pending = new Map(); dirty = false;
    for (const key of Object.keys(session.h)) delete session.h[key];
    Object.assign(session, emptyDay());
    heap.length = spans.length = models.length = 0; lastSend = null;
    try { localStorage.removeItem(KEY); return localStorage.getItem(KEY) === null; } catch { return false; }
  }
  function report() {
    const pick = period => { const s = snapshot(period); return { goals: s.goals, hist: s.hist, model: s.model, official: s.official,
      errors: s.errors, jobs: s.jobs, taskTotals: s.taskTotals, fps: s.fps ?? null, heapMax: s.heapMax, days: s.days }; };
    return { build: build(), at: new Date().toISOString(), targets: TARGETS, session: pick('session'), month: pick('month'), memory: memory() };
  }

  window.WarmthMonitor = Object.freeze({
    observe, model, fallback, error, job, trace, snapshot, flush, clear, report, otlp,
    get enabled() { return enabled; }, setEnabled, targets: TARGETS, bounds: BOUNDS
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); heapLoop(); });
  window.addEventListener('pagehide', flush);
  heapLoop();
})();
