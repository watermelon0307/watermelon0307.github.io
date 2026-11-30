/* WARMTH OS — 角色狀態引擎（模擬參數，不是心理診斷）
 *
 * 把後端現成的訊號（心情花瓣、心情潮汐、安全感、精力與需求、關係階段、記憶）
 * 換算成心象美術館要用的 24 項 0–100 數值。每一項都附上「是從哪些訊號算出來的」，
 * 方便在介面上顯示來源；數值會存成快照（IndexedDB），給時間軸／歷史曲線用。
 *
 *   WarmthState.DEFS                 24 項定義（key、中英文名、分類、顏色）
 *   WarmthState.compute(cid)         → Promise<Snapshot>（不存檔）
 *   WarmthState.capture(cid, why)    → Promise<Snapshot>（算完，有變化才存一筆快照）
 *   WarmthState.history(cid, from, to) → Promise<Snapshot[]>
 *   WarmthState.latest(cid)          → Promise<Snapshot|null>
 *   WarmthState.watch(W)             聊天頁用：角色回話後（防抖）自動存一筆
 *
 * 一律標示為「角色模擬參數」，不代表 AI 有真實情緒。
 */
(function () {
  'use strict';
  if (window.WarmthState) return;
  var W = window.WOS;

  var GROUPS = [
    { key: 'basic', zh: '基礎情緒', en: 'BASIC' },
    { key: 'social', zh: '社交', en: 'SOCIAL' },
    { key: 'mind', zh: '心理', en: 'PSYCHE' },
    { key: 'think', zh: '思維', en: 'THOUGHT' },
    { key: 'life', zh: '生活', en: 'LIFE' },
    { key: 'axis', zh: '全局軸', en: 'AXES' }
  ];
  var DEFS = [
    { key: 'delight', zh: '喜悅', en: 'DELIGHT', g: 'basic', c: '#F1CE89' },
    { key: 'sadness', zh: '悲傷', en: 'SADNESS', g: 'basic', c: '#7A88B5' },
    { key: 'anger', zh: '憤怒', en: 'ANGER', g: 'basic', c: '#A84150' },
    { key: 'surprise', zh: '驚訝', en: 'SURPRISE', g: 'basic', c: '#CDB9F4' },
    { key: 'serenity', zh: '平靜', en: 'SERENITY', g: 'basic', c: '#B1D3CD' },
    { key: 'sharing', zh: '分享意願', en: 'SHARING', g: 'social', c: '#E0ADB9' },
    { key: 'communication', zh: '交流意願', en: 'COMMUNICATION', g: 'social', c: '#A1BFDF' },
    { key: 'trust', zh: '信任', en: 'TRUST', g: 'social', c: '#527F9F' },
    { key: 'familiarity', zh: '熟悉度', en: 'FAMILIARITY', g: 'social', c: '#C9AA7C' },
    { key: 'security', zh: '安全感', en: 'SECURITY', g: 'mind', c: '#9DBCA6' },
    { key: 'confidence', zh: '自信', en: 'CONFIDENCE', g: 'mind', c: '#D4B677' },
    { key: 'uneasiness', zh: '焦慮', en: 'UNEASINESS', g: 'mind', c: '#9C89B4' },
    { key: 'pressure', zh: '壓力', en: 'PRESSURE', g: 'mind', c: '#717986' },
    { key: 'curiosity', zh: '好奇', en: 'CURIOSITY', g: 'think', c: '#91B1E6' },
    { key: 'reflection', zh: '反思', en: 'REFLECTION', g: 'think', c: '#77748D' },
    { key: 'focus', zh: '專注', en: 'FOCUS', g: 'think', c: '#548E91' },
    { key: 'inspiration', zh: '創作靈感', en: 'INSPIRATION', g: 'think', c: '#D5A6DA' },
    { key: 'fatigue', zh: '疲倦', en: 'FATIGUE', g: 'life', c: '#A8A3AD' },
    { key: 'vitality', zh: '活力', en: 'VITALITY', g: 'life', c: '#EDB172' },
    { key: 'drowsiness', zh: '睡意', en: 'DROWSINESS', g: 'life', c: '#AAA3C7' },
    { key: 'contentment', zh: '滿足感', en: 'CONTENTMENT', g: 'life', c: '#E4D4B9' },
    { key: 'valence', zh: '愉悅度', en: 'VALENCE', g: 'axis', c: '#E8D1A4' },
    { key: 'arousal', zh: '喚醒度', en: 'AROUSAL', g: 'axis', c: '#95B9E7' },
    { key: 'stability', zh: '穩定度', en: 'STABILITY', g: 'axis', c: '#CBD5E5' }
  ];
  var BY = {}; DEFS.forEach(function (d, i) { d.i = i; BY[d.key] = d; });
  var NOTICE = '這些是角色的模擬參數，用來讓畫面有溫度；不是心理診斷，也不代表 AI 有真實的情緒。';

  function clamp(x) { return Math.max(0, Math.min(1, x)); }
  function pct(x) { return Math.round(clamp(x) * 100); }
  function r2(x) { return Math.round(x * 100) / 100; }
  function api(p) { return W && W.api ? W.api(p).catch(function () { return null; }) : Promise.resolve(null); }

  // ---------- 讀後端訊號 ----------
  function signals(cid) {
    var id = encodeURIComponent(cid);
    return Promise.all([
      api('/api/characters/' + id + '/state'),
      api('/api/characters/' + id + '/inner'),
      api('/api/characters/' + id + '/relationship'),
      api('/api/characters/' + id + '/memories')
    ]).then(function (r) { return { st: r[0], inner: r[1], rel: r[2], mem: r[3] }; });
  }

  var AROUSAL_BAND = { '靜': 0.2, '低': 0.25, '緩': 0.3, '平': 0.45, '中': 0.5, '動': 0.65, '高': 0.78, '激': 0.9 };
  var FOCUS_ACT = /(work|study|create|write|read|draw|code|practice|craft|cook|工作|讀書|學習|創作|寫|畫|練|做)/i;

  function derive(sig, now) {
    now = now || Date.now();
    var st = sig.st || {}, inner = sig.inner || {}, rel = sig.rel || {}, mem = sig.mem || {};
    var pet = {}; (st.petals || []).forEach(function (p) { pet[p.key] = { v: +p.level || 0, sated: !!p.sated, label: p.label }; });
    function P(k) { return pet[k] ? pet[k].v : 0; }
    var needs = {}; ((inner.now && inner.now.needs) || []).forEach(function (n) { needs[n.name] = (+n.value || 0) / 100; });
    function N(k) { return needs[k] == null ? 0.5 : needs[k]; }
    var tide = (st.tide || []).filter(function (t) { return t && typeof t.v === 'number'; });
    var val = tide.length ? tide[tide.length - 1].v : 0.5;
    var energy = inner.now && typeof inner.now.energy === 'number' ? inner.now.energy / 100 : 0.6;
    var asleep = !!(inner.now && inner.now.asleep);
    var action = inner.now ? String(inner.now.action || '') + ' ' + String(inner.now.label || '') : '';
    var security = typeof st.security === 'number' ? st.security : 0.55;
    var confidence = typeof st.confidence === 'number' ? st.confidence : 0.55;
    var grudge = st.grudge ? 1 : 0;
    var aBand = AROUSAL_BAND[st.arousalBand];
    var arousal = clamp((aBand == null ? 0.45 : aBand) * 0.55 + Math.max(P('anger'), P('jealousy'), P('hurt')) * 0.25 + P('share') * 0.1 + (energy - 0.5) * 0.2 + 0.05);
    var sated = (st.petals || []).filter(function (p) { return p.sated; }).length;
    var satedF = (st.petals || []).length ? sated / st.petals.length : 0;
    var stage = typeof rel.stage === 'number' ? rel.stage : 1;
    var days = typeof rel.days === 'number' ? rel.days : 1;
    var mems = (mem.memories || []);
    var memN = mems.length;
    var fresh = mems.filter(function (m) { return now - (m.createdAt || 0) < 864e5; }).length;
    var novelty = clamp(fresh / 5);
    var hour = new Date(now).getHours() + new Date(now).getMinutes() / 60;
    var night = hour >= 23 || hour < 6 ? 1 : hour >= 21 ? (hour - 21) / 2 : hour < 8 ? (8 - hour) / 2 : 0;
    var recent = tide.slice(-12).map(function (t) { return t.v; });
    var mean = recent.reduce(function (a, b) { return a + b; }, 0) / Math.max(1, recent.length);
    var sd = Math.sqrt(recent.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / Math.max(1, recent.length));
    var focusAct = FOCUS_ACT.test(action) ? 0.78 : asleep ? 0.05 : 0.35;

    function src(label, v, isPct) { return label + ' ' + (isPct ? Math.round(v * 100) + '%' : r2(v)); }
    var out = {};
    function put(key, v, sources) { out[key] = { v: pct(v), sources: sources }; }
    var S = {
      tide: src('心情潮汐', val), sec: src('安全感', security), conf: src('自信', confidence), energy: src('精力', energy),
      ar: src('喚醒（推算）', arousal), stage: '關係：' + (rel.stageName || ('第 ' + stage + ' 階')), days: '相識 ' + days + ' 天'
    };
    function pp(k, zh) { return src(zh || (pet[k] && pet[k].label) || k, P(k), true); }
    function nn(k) { return src('需求・' + k, N(k), true); }

    put('delight', 0.62 * val + 0.22 * P('share') + 0.12 * satedF - 0.25 * P('hurt') + 0.04, [S.tide, pp('share'), pp('hurt')]);
    put('sadness', 0.5 * (1 - val) + 0.42 * P('hurt') + 0.16 * P('miss') - 0.05, [S.tide, pp('hurt'), pp('miss')]);
    put('anger', 0.86 * P('anger') + 0.18 * P('jealousy') + 0.12 * grudge, [pp('anger'), pp('jealousy')].concat(grudge ? ['心裡還有一點疙瘩'] : []));
    put('surprise', 0.08 + 0.3 * P('curious') + 0.32 * novelty + 0.2 * arousal, [pp('curious'), '最近一天新記下 ' + fresh + ' 件事', S.ar]);
    put('serenity', 0.45 * (1 - arousal) + 0.35 * security + 0.22 * (1 - Math.max(P('anger'), P('hurt'), P('worry'))) - 0.02, [S.ar, S.sec, pp('worry')]);
    put('sharing', 0.7 * P('share') + 0.3 * val + 0.04, [pp('share'), S.tide]);
    put('communication', 0.45 * N('社交') + 0.32 * P('miss') + 0.18 * (st.presence === 'free' ? 1 : 0.4) + 0.04, [nn('社交'), pp('miss'), '現在' + (st.presence === 'free' ? '有空' : '在忙')]);
    put('trust', 0.12 * stage + 0.4 * security + 0.04, [S.stage, S.sec]);
    put('familiarity', 0.14 * Math.log2(1 + days) + 0.07 * Math.log2(1 + memN) + 0.06 * stage, [S.days, '記得 ' + memN + ' 件事', S.stage]);
    put('security', security, [S.sec]);
    put('confidence', confidence, [S.conf]);
    put('uneasiness', 0.6 * P('worry') + 0.3 * P('jealousy') + 0.22 * (1 - security) - 0.04, [pp('worry'), pp('jealousy'), S.sec]);
    put('pressure', 0.34 * N('放鬆') + 0.24 * (1 - energy) + 0.2 * P('worry') + 0.18 * P('anger'), [nn('放鬆'), S.energy, pp('worry')]);
    put('curiosity', 0.58 * P('curious') + 0.4 * N('好奇') + 0.04, [pp('curious'), nn('好奇')]);
    put('reflection', 0.62 * N('反思') + 0.3 * (1 - arousal) + 0.1 * P('hurt') - 0.04, [nn('反思'), S.ar]);
    put('focus', 0.6 * focusAct + 0.4 * energy, ['正在：' + ((inner.now && inner.now.label) || '—'), S.energy]);
    put('inspiration', 0.58 * N('創作') + 0.24 * val + 0.16 * P('curious') + 0.02, [nn('創作'), S.tide, pp('curious')]);
    put('fatigue', asleep ? Math.max(0.55, 1 - energy) : 1 - energy, [S.energy].concat(asleep ? ['正在睡覺'] : []));
    put('vitality', 0.8 * energy + 0.2 * arousal - (asleep ? 0.3 : 0), [S.energy, S.ar]);
    put('drowsiness', asleep ? 0.92 : 0.55 * night + 0.45 * (1 - energy), [asleep ? '正在睡覺' : '時間 ' + Math.floor(hour) + ' 點', S.energy]);
    put('contentment', 0.4 * val + 0.3 * security + 0.3 * satedF + 0.02, [S.tide, S.sec, '被滿足的心情 ' + sated + ' 項']);
    put('valence', val, [S.tide]);
    put('arousal', arousal, [st.arousalBand ? '喚醒帶：' + st.arousalBand : '喚醒（推算）', S.energy]);
    put('stability', 0.72 * (1 - clamp(sd * 4)) + 0.28 * (1 - grudge) - 0.02, ['近 ' + recent.length + ' 筆潮汐的起伏 ' + r2(sd)].concat(grudge ? ['心裡還有一點疙瘩'] : []));

    return {
      at: now,
      values: DEFS.map(function (d) { return out[d.key].v; }),
      sources: DEFS.map(function (d) { return out[d.key].sources; }),
      mood: st.label || '', moodEmoji: st.emoji || '', lines: st.lines || [],
      doing: inner.now ? { label: inner.now.label, emoji: inner.now.emoji, asleep: asleep } : null,
      enabled: !!(st.enabled || inner.enabled)
    };
  }

  // ---------- 快照存放（IndexedDB） ----------
  var DBP = null;
  function db() {
    if (DBP) return DBP;
    DBP = new Promise(function (res) {
      try {
        var rq = indexedDB.open('warmth-state', 1);
        rq.onupgradeneeded = function () { var s = rq.result.createObjectStore('snaps', { keyPath: 'k' }); s.createIndex('cid', 'cid'); };
        rq.onsuccess = function () { res(rq.result); };
        rq.onerror = function () { res(null); };
      } catch (e) { res(null); }
    });
    return DBP;
  }
  function tx(mode, fn) {
    return db().then(function (d) {
      if (!d) return null;
      return new Promise(function (res) {
        try { var t = d.transaction('snaps', mode), s = t.objectStore('snaps'), r = fn(s); t.oncomplete = function () { res(r && r.result !== undefined ? r.result : r); }; t.onerror = function () { res(null); }; }
        catch (e) { res(null); }
      });
    });
  }
  function history(cid, from, to) {
    from = from || 0; to = to || Date.now() + 1;
    return db().then(function (d) {
      if (!d) return [];
      return new Promise(function (res) {
        var out = [];
        try {
          var rg = IDBKeyRange.bound(cid + '|' + String(from).padStart(14, '0'), cid + '|' + String(to).padStart(14, '0'));
          var cur = d.transaction('snaps').objectStore('snaps').openCursor(rg);
          cur.onsuccess = function () { var c = cur.result; if (c) { out.push(c.value); c.continue(); } else res(out); };
          cur.onerror = function () { res(out); };
        } catch (e) { res(out); }
      });
    });
  }
  function latest(cid) {
    return db().then(function (d) {
      if (!d) return null;
      return new Promise(function (res) {
        try {
          var rg = IDBKeyRange.bound(cid + '|', cid + '|~');
          var cur = d.transaction('snaps').objectStore('snaps').openCursor(rg, 'prev');
          cur.onsuccess = function () { res(cur.result ? cur.result.value : null); };
          cur.onerror = function () { res(null); };
        } catch (e) { res(null); }
      });
    });
  }
  var KEEP = 90 * 864e5, GAP = 20 * 60e3, DELTA = 4;
  function save(cid, snap, why) {
    var rec = { k: cid + '|' + String(snap.at).padStart(14, '0'), cid: cid, at: snap.at, v: snap.values, why: why || '' };
    return tx('readwrite', function (s) { s.put(rec); }).then(function () {
      // 順手清掉 90 天前的
      return db().then(function (d) {
        if (!d) return;
        try {
          var rg = IDBKeyRange.bound(cid + '|', cid + '|' + String(Date.now() - KEEP).padStart(14, '0'));
          var cur = d.transaction('snaps', 'readwrite').objectStore('snaps').openCursor(rg);
          cur.onsuccess = function () { var c = cur.result; if (c) { c.delete(); c.continue(); } };
        } catch (e) { /* 略過 */ }
      });
    }).then(function () { return rec; });
  }

  function compute(cid) { return signals(cid).then(function (sig) { return derive(sig); }); }
  function capture(cid, why) {
    return Promise.all([compute(cid), latest(cid)]).then(function (r) {
      var snap = r[0], last = r[1];
      if (last && last.v) {
        snap.dir = snap.values.map(function (v, i) { var d = v - (last.v[i] || 0); return d > 1 ? 'up' : d < -1 ? 'down' : 'flat'; });
        snap.prevAt = last.at;
      } else snap.dir = snap.values.map(function () { return 'flat'; });
      var changed = !last || snap.at - last.at > GAP || snap.values.some(function (v, i) { return Math.abs(v - (last.v[i] || 0)) >= DELTA; });
      if (!changed) { snap.saved = false; return snap; }
      return save(cid, snap, why).then(function () { snap.saved = true; return snap; });
    });
  }

  var timers = {};
  function watch(Wb) {
    if (!Wb || !Wb.on || watch.on) return;
    watch.on = true;
    Wb.on(function (ev) {
      if (!ev || ev.type !== 'message' || !ev.message) return;
      var who = ev.message.sender;
      if (!who || who === 'user' || who === 'system') return;
      clearTimeout(timers[who]);
      timers[who] = setTimeout(function () { capture(who, '聊天').catch(function () {}); }, 8000);
    });
  }

  window.WarmthState = {
    DEFS: DEFS, GROUPS: GROUPS, BY: BY, NOTICE: NOTICE,
    compute: compute, capture: capture, derive: derive, history: history, latest: latest, watch: watch,
    band: function (v) { return v < 20 ? '很低' : v < 40 ? '偏低' : v < 60 ? '中等' : v < 80 ? '偏高' : '很高'; }
  };
})();
