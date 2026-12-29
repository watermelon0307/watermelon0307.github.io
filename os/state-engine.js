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
 *   WarmthState.historyStats(cid, from, to) → Promise<{count,bytes}> (UTF-8 JSON)
 *   WarmthState.latest(cid)          → Promise<Snapshot|null>
 *   WarmthState.watch(W)             聊天頁用：角色回話後（防抖）自動存一筆
 *
 *   WarmthState.event(cid, {kind,text})  提交一個合法的模擬事件（聊天、稱讚、休息、創作…），由引擎更新相關狀態（V2）
 *   WarmthState.profile(cid)         → Promise<{persona, base, sens, cap, regress}>：這位角色的基準值／敏感度／變化上限／回歸速度
 *   WarmthState.mode() / setMode(m)  即時 realtime／節能 eco／靜態 static 三種更新模式（存在 localStorage）
 *   WarmthState.explain(cid)         → Promise<string> 一段話說明數值怎麼來
 *
 * 數值的算法（PART 13）：目標狀態＝原始狀態（後端訊號推算）＋事件影響（依角色敏感度與人設加權、隨回歸速度衰減）＋人格權重，
 * 限制在 0–100；再對上一筆快照做平滑插值（每項有變化上限）。不因使用者離線、未回覆、未登入而扣分。
 * 快照格式 V2 只新增欄位（snapshotId、characterId、schemaVersion、timestamp、eventReferences、sourceType、generationSeed），舊欄位 k／cid／at／v／why 不變。
 *
 * 一律標示為「角色模擬參數」，不代表 AI 有真實情緒。
 */
(function () {
  'use strict';
  if (window.WarmthState) return;
  var W = window.WOS;

  var GROUPS = [
    { key: 'basic', zh: '基礎情緒', en: 'PRIMARY' },
    { key: 'social', zh: '社交', en: 'SOCIAL' },
    { key: 'mind', zh: '心理', en: 'PSYCHOLOGICAL' },
    { key: 'think', zh: '思維', en: 'COGNITIVE' },
    { key: 'life', zh: '生活', en: 'VITAL' },
    { key: 'axis', zh: '全局軸', en: 'EMOTIONAL AXES' }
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
    if (!currentAccount()) return Promise.resolve({incomplete:true});
    var id = encodeURIComponent(cid);
    return Promise.all([
      api('/api/characters/' + id + '/state'),
      api('/api/characters/' + id + '/inner'),
      api('/api/characters/' + id + '/relationship'),
      api('/api/characters/' + id + '/memories?view=activity'),
      charOf(cid)
    ]).then(function (r) {
      return { st: r[0], inner: r[1], rel: r[2], mem: r[3], ch: r[4], incomplete: r.some(function (x) { return !x; }) };
    });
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
    // 舊版後端會忽略 view，仍可用原始清單推算同一組訊號。
    var mems = mem.memories || [], activity = mem.activity;
    var memN = activity ? activity.total : mems.length;
    var fresh = activity ? activity.fresh : mems.filter(function (m) { return now - (m.createdAt || 0) < 864e5; }).length;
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
    put('sadness', 0.5 * (1 - val) + 0.42 * P('hurt') - 0.02, [S.tide, pp('hurt')]);
    put('anger', 0.86 * P('anger') + 0.18 * P('jealousy') + 0.12 * grudge, [pp('anger'), pp('jealousy')].concat(grudge ? ['心裡還有一點疙瘩'] : []));
    put('surprise', 0.08 + 0.3 * P('curious') + 0.32 * novelty + 0.2 * arousal, [pp('curious'), '最近一天新記下 ' + fresh + ' 件事', S.ar]);
    put('serenity', 0.45 * (1 - arousal) + 0.35 * security + 0.22 * (1 - Math.max(P('anger'), P('hurt'), P('worry'))) - 0.02, [S.ar, S.sec, pp('worry')]);
    put('sharing', 0.7 * P('share') + 0.3 * val + 0.04, [pp('share'), S.tide]);
    put('communication', 0.5 * N('社交') + 0.2 * (st.presence === 'free' ? 1 : 0.4) + 0.12 * val + 0.06, [nn('社交'), '現在' + (st.presence === 'free' ? '有空' : '在忙'), S.tide]);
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
      doing: doingOf(inner, asleep),
      enabled: !!(st.enabled || inner.enabled)
    };
  }

  // ---------- TA 現在在做什麼（L3）：行程（/inner 的 schedule，跟 TA 的一天同一份）＋生活模擬的細節（/inner 的 now） ----------
  // 畫面一律寫「行程：上班・此刻：休息一下（模擬）」：只有行程就只寫行程，只有模擬就只寫「此刻：…（模擬）」。
  function doingOf(inner, asleep) {
    var n = inner && inner.now, sc = inner && inner.schedule;
    var sched = sc && typeof sc.activity === 'string' && sc.activity ? { time: String(sc.time || ''), activity: sc.activity, place: String(sc.place || ''), busy: !!sc.busy } : null;
    if (!n && !sched) return null;
    var d = { label: n ? n.label : '', emoji: n ? n.emoji : '', asleep: !!asleep, sched: sched };
    d.text = doingText(d);
    return d;
  }
  function doingText(d) {
    if (!d) return '';
    var a = d.sched && d.sched.activity ? '行程：' + d.sched.activity : '', b = d.label ? '此刻：' + d.label + '（模擬）' : '';
    return a && b ? a + '・' + b : a || b;
  }

  // ---------- 角色人格與事件（PART 13：每位角色獨立的基準值、敏感度、事件權重、變化上限、回歸速度） ----------
  function charOf(cid) {
    if (!currentAccount()) return Promise.resolve(null);
    // 每次取該角色當下的人格，角色編輯或切換身分後不沿用舊清單。
    return api('/api/characters/' + encodeURIComponent(cid) + '?view=persona').then(function (ch) {
      return ch && ch.id === cid && currentAccount() ? ch : null;
    });
  }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function hrand(seed, n) { var h = hash(seed + ':' + n); return ((h % 10000) / 10000) * 2 - 1; }   // −1…1，同一個種子永遠同一個值
  // 五個性格軸（0–100）→ 0–1；角色沒有設定時，用角色 id 雜湊出一組穩定的氣質，不是全部 0.5
  function persona(cid, ch) {
    var pe = ch && ch.data && ch.data.personality || null, out = {}, noSet = !pe;
    ['rational', 'humor', 'empathy', 'clingy', 'candor'].forEach(function (k, i) {
      var v = pe && typeof pe[k] === 'number' ? pe[k] / 100 : 0.5 + hrand(cid, 'p' + i) * 0.28;
      out[k] = Math.max(0, Math.min(1, v));
    });
    out.derived = noSet; return out;
  }
  // 每個性格軸對每項狀態的「人格權重」（點數，−1…1 的 z 值乘上去）；沒列到的項目是 0
  var PW = {
    delight: { humor: 9, empathy: 3, rational: -3 }, sadness: { empathy: 6, rational: -6, clingy: 3 }, anger: { candor: 9, rational: -8, humor: -2 },
    surprise: { humor: 4, rational: -5 }, serenity: { rational: 7, clingy: -4, candor: -2 },
    sharing: { candor: 8, humor: 5, clingy: 3 }, communication: { humor: 6, clingy: 6, empathy: 4, rational: -2 }, trust: { empathy: 6, candor: 3 }, familiarity: { clingy: 4 },
    security: { clingy: -7, rational: 4, empathy: 2 }, confidence: { candor: 7, rational: 4, clingy: -4 }, uneasiness: { clingy: 7, rational: -6, empathy: 2 }, pressure: { rational: -3, clingy: 3 },
    curiosity: { humor: 4, rational: 3 }, reflection: { rational: 8, empathy: 3, humor: -3 }, focus: { rational: 8, humor: -3 }, inspiration: { humor: 5, empathy: 3, rational: -2 },
    fatigue: {}, vitality: { humor: 5, candor: 3 }, drowsiness: {}, contentment: { clingy: -3, rational: 2 },
    valence: { humor: 5, empathy: 2 }, arousal: { candor: 4, humor: 4, rational: -5 }, stability: { rational: 8, clingy: -6, candor: -3 }
  };
  var SENS_AXIS = { basic: { empathy: 0.45, rational: -0.35 }, social: { empathy: 0.35, clingy: 0.3 }, mind: { clingy: 0.35, rational: -0.3 }, think: { rational: 0.15, humor: 0.2 }, life: {}, axis: { rational: -0.25 } };
  function profileOf(cid, ch) {
    var p = persona(cid, ch), z = function (k) { return (p[k] - 0.5) * 2; };
    var base = [], sens = [], cap = [], regress = [];
    DEFS.forEach(function (d, i) {
      var off = 0, w = PW[d.key] || {};
      Object.keys(w).forEach(function (k) { off += w[k] * z(k); });
      off += hrand(cid, 'b' + i) * (p.derived ? 5 : 2.5);                   // 每位角色一點自己的氣質（穩定、不隨機）
      base.push(Math.round(off * 10) / 10);
      var sx = SENS_AXIS[d.g] || {}, s = 1;
      Object.keys(sx).forEach(function (k) { s += sx[k] * z(k); });
      sens.push(Math.max(0.55, Math.min(1.6, Math.round(s * 100) / 100)));
      cap.push(Math.round((i >= 21 ? 7 : 12) + 8 * (1 - p.rational) + 4 * (z('empathy') > 0 ? z('empathy') : 0)));
      regress.push(Math.round((0.14 + 0.2 * p.rational - 0.06 * p.clingy + (d.g === 'life' ? 0.06 : 0)) * 100) / 100);
    });
    return { persona: p, base: base, sens: sens, cap: cap, regress: regress };
  }
  // 事件種類（只接受這些「合法的模擬事件」）：基本影響點數；bias 是性格軸對這種事件的反應加成（0.5 為中性）
  var EVENTS = {
    chat: { zh: '聊天', d: { communication: 5, sharing: 3, delight: 3, familiarity: 1 }, bias: { humor: 0.5, clingy: 0.4 } },
    praise: { zh: '被稱讚', d: { delight: 9, confidence: 7, contentment: 5, trust: 3 }, bias: { empathy: 0.4, candor: -0.2 } },
    conflict: { zh: '起了爭執', d: { anger: 10, pressure: 8, uneasiness: 7, security: -6, serenity: -8 }, bias: { candor: 0.7, rational: -0.6 } },
    comfort: { zh: '被安慰', d: { security: 8, serenity: 7, trust: 5, sadness: -6 }, bias: { empathy: 0.4, clingy: 0.3 } },
    rest: { zh: '好好休息', d: { fatigue: -12, vitality: 8, serenity: 5, pressure: -6 }, bias: {} },
    work: { zh: '工作或學習', d: { focus: 10, fatigue: 5, curiosity: 3, pressure: 4 }, bias: { rational: 0.5 } },
    create: { zh: '創作', d: { inspiration: 12, focus: 6, delight: 4 }, bias: { humor: 0.3, empathy: 0.3 } },
    social: { zh: '社交活動', d: { communication: 8, sharing: 6, delight: 5, vitality: 4 }, bias: { humor: 0.5, clingy: 0.3, rational: -0.2 } },
    surprise: { zh: '意外的消息', d: { surprise: 14, curiosity: 6 }, bias: { rational: -0.4 } },
    loss: { zh: '失落的事', d: { sadness: 12, delight: -8, vitality: -6 }, bias: { empathy: 0.5, rational: -0.4 } }
  };
  var EVKEY = function (cid) { return 'warmth.state.ev.' + cid; };
  function evList(cid) {
    if (!currentAccount()) return [];
    try {
      var rows = JSON.parse(localStorage.getItem(EVKEY(cid)) || '[]');
      return Array.isArray(rows) ? rows : [];
    } catch (e) { return []; }
  }
  function evSave(cid, l) { try { localStorage.setItem(EVKEY(cid), JSON.stringify(l.slice(-60))); } catch (e) { /* 略過 */ } }
  function biasOf(kind, p) { var b = (EVENTS[kind] || {}).bias || {}, m = 1; Object.keys(b).forEach(function (k) { m += b[k] * (p[k] - 0.5) * 2; }); return Math.max(0.45, Math.min(1.8, m)); }
  // 事件影響：每件事的影響依「敏感度×人設加成」放大，再隨回歸速度指數衰減
  function eventImpact(prof, evs, now) {
    var imp = DEFS.map(function () { return 0; }), refs = [];
    evs.forEach(function (e) {
      var def = EVENTS[e.kind]; if (!def) return;
      var hrs = Math.max(0, (now - e.at) / 3.6e6), m = biasOf(e.kind, prof.persona), used = false;
      Object.keys(def.d).forEach(function (key) {
        var i = BY[key].i, dec = Math.exp(-prof.regress[i] * hrs); if (dec < 0.03) return;
        imp[i] += def.d[key] * prof.sens[i] * m * Math.min(1.6, 0.7 + 0.3 * (e.n || 1)) * dec; used = true;
      });
      if (used) refs.push(e.id);
    });
    return { imp: imp, refs: refs };
  }
  // 目標狀態 ＝ 原始狀態 ＋ 事件影響 ＋ 人格權重；限制 0–100；再對上一筆做平滑（每項有變化上限）
  function shape(cid, snap, ch, last, now) {
    var prof = profileOf(cid, ch), ev = eventImpact(prof, evList(cid), now), raw = snap.values.slice();
    var target = raw.map(function (v, i) { return Math.max(0, Math.min(100, v + ev.imp[i] + prof.base[i])); });
    var out = target.map(function (t, i) {
      if (!last || !last.v || typeof last.v[i] !== 'number') return Math.round(t);
      var dtH = Math.max(0, (now - last.at) / 3.6e6), lim = prof.cap[i] * (0.5 + Math.min(3, dtH)), step = t - last.v[i];
      return Math.round(Math.max(0, Math.min(100, last.v[i] + Math.max(-lim, Math.min(lim, step)))));
    });
    snap.raw = raw; snap.values = out; snap.target = target.map(Math.round); snap.eventRefs = ev.refs;
    snap.sources = snap.sources.map(function (s, i) {
      var a = s.slice(), d = Math.round(prof.base[i] + ev.imp[i]);
      if (Math.abs(d) >= 1) a.push((d > 0 ? '＋' : '−') + Math.abs(d) + '（人設與近期事件）');
      return a;
    });
    snap.persona = prof.persona;
    return snap;
  }
  // 更新模式：realtime 事件一發生就存；eco 合併 10 分鐘內的多次更新；static 暫停更新、保留最後有效快照
  function mode() { try { var m = localStorage.getItem('warmth.state.mode'); return m === 'eco' || m === 'static' ? m : 'realtime'; } catch (e) { return 'realtime'; } }
  function setMode(m) { try { localStorage.setItem('warmth.state.mode', m === 'eco' || m === 'static' ? m : 'realtime'); } catch (e) { /* 略過 */ } }
  function event(cid, e) {
    if (!currentAccount()) return Promise.resolve({ ok: false, why: '已切換帳號' });
    e = e || {};
    if (!EVENTS[e.kind]) return Promise.resolve({ ok: false, why: '不是合法的模擬事件種類' });
    var l = evList(cid), now = e.at || Date.now(), lastE = l[l.length - 1];
    if (lastE && lastE.kind === e.kind && now - lastE.at < 5 * 60e3) { lastE.n = Math.min(4, (lastE.n || 1) + 1); lastE.at = now; }   // 短時間同種事件合併，不疊加成爆衝
    else l.push({ id: 'e' + now.toString(36) + Math.floor(Math.random() * 1296).toString(36), kind: e.kind, text: String(e.text || EVENTS[e.kind].zh).slice(0, 60), at: now, n: 1 });
    evSave(cid, l);
    return e.capture === false ? Promise.resolve({ ok: true }) : capture(cid, e.text || EVENTS[e.kind].zh).then(function (s) { return { ok: true, snap: s }; });
  }
  function events(cid, from, to) { return evList(cid).filter(function (x) { return x.at >= (from || 0) && x.at <= (to || Date.now() + 1); }); }
  function profile(cid) { return charOf(cid).then(function (ch) { var p = profileOf(cid, ch); p.name = ch && ch.name; return p; }); }
  function explain(cid, options) {
    return profile(cid).then(function (p) {
      var pe = p.persona, hi = DEFS.map(function (d, i) { return { d: d, b: p.base[i] }; }).sort(function (a, b) { return Math.abs(b.b) - Math.abs(a.b); }).slice(0, 3);
      return '數值怎麼來：先用後端的心情、精力、需求、關係與記憶算出「原始狀態」，加上近期事件的影響（依' + (options?.hideName ? '這位角色' : p.name || '這位角色') + '的敏感度與人設放大或縮小，之後照各自的回歸速度慢慢淡去），再加上人格權重，限制在 0–100，最後和上一筆做平滑，每一項有變化上限，所以畫面不會突然閃爍。' +
        (pe.derived ? '這位角色沒有填性格設定，用角色編號推出一組固定的氣質。' : '人設傾向：理性 ' + Math.round(pe.rational * 100) + '、幽默 ' + Math.round(pe.humor * 100) + '、共感 ' + Math.round(pe.empathy * 100) + '、黏人 ' + Math.round(pe.clingy * 100) + '、坦率 ' + Math.round(pe.candor * 100) + '。') +
        '人格權重最明顯的是' + hi.map(function (x) { return x.d.zh + (x.b > 0 ? '＋' : '−') + Math.abs(Math.round(x.b)); }).join('、') + '。不會因為你離線、沒回覆或沒登入而扣分。';
    });
  }

  // ---------- 快照存放（IndexedDB） ----------
  var DBP = null;
  function db() {
    if (DBP) return DBP;
    DBP = new Promise(function (res) {
      try {
        var rq = indexedDB.open('warmth-state', 1);
        rq.onupgradeneeded = function () { var s = rq.result.createObjectStore('snaps', { keyPath: 'k' }); s.createIndex('cid', 'cid'); };
        rq.onsuccess = function () {
          var d = rq.result;
          d.onversionchange = function () { d.close(); DBP = null; };
          d.onclose = function () { DBP = null; };
          res(d);
        };
        rq.onerror = function () { res(null); };
      } catch (e) { res(null); }
    });
    var opened = DBP;
    opened.then(function (d) { if (!d && DBP === opened) DBP = null; });
    return opened;
  }
  function currentAccount() {
    // 舊視窗在帳號切換和桌面重新載入之間也不能再讀寫事件。
    if (window.YWIdn?.isCurrent?.() === false) return false;
    return W?.isCurrentProfile?.() !== false;
  }
  // 交易可能在 request 的 success 事件期間被取消。後續要求同步丟出的錯誤
  // 要傳回原本的 Promise，不能當成頁面錯誤或繼續提交部分結果。
  function transactionStep(tx, reject, work) {
    return function () {
      try { work(); }
      catch (error) {
        try { tx.abort(); } catch (_) {}
        reject(error);
      }
    };
  }
  // Scan in the same transaction and range used by chart/export. For
  // settings, retain two counters instead of the entire history and its
  // serialized copy. Count UTF-8 bytes including separators and brackets.
  function readHistory(cid,from,to){return scanHistory(cid,from,to,false);}
  function historyStats(cid,from,to){return scanHistory(cid,from,to,true);}
  function scanHistory(cid, from, to, summary) {
    var result=summary ? {count:0,bytes:2} : [];
    var encoder=summary && typeof TextEncoder!=='undefined' ? new TextEncoder() : null;
    if (!cid) return Promise.resolve(result);
    from = Math.max(0, Math.ceil(from || 0));
    to = Math.floor(to == null ? Date.now() + 1 : to);
    if (from > to) return Promise.resolve(result);
    return db().then(function (d) {
      if (!d || !currentAccount()) throw Error('快照儲存區不可用');
      return new Promise(function (resolve, reject) {
        var limit = 128, complete = false;
        var lo = cid + '|' + String(from).padStart(14, '0'), hi = cid + '|' + String(to).padStart(14, '0');
        var tx = d.transaction('snaps'), store = tx.objectStore('snaps');
        tx.onabort = function () { reject(tx.error || Error('快照讀取中斷')); };
        tx.oncomplete = function () {
          if (complete && currentAccount()) resolve(result);
          else reject(Error('快照讀取不完整'));
        };
        var page=[];
        function flush() {
          if (!page.length) return;
          var json=JSON.stringify(page);
          var bytes=encoder ? encoder.encode(json).length : new Blob([json]).size;
          result.bytes+=bytes-2+(result.count?1:0);
          result.count+=page.length;
          page.length=0;
        }
        function keep(row) {
          if (!row || row.cid!==cid || !Array.isArray(row.v) || !(row.at>=from && row.at<=to)) return;
          if (!summary) result.push(row);
          else {
            page.push(row);
            if (page.length>=limit) flush();
          }
        }
        function batch(start, open) {
          var range = IDBKeyRange.bound(start, hi, open);
          if (!store.getAll) {
            var cursor = store.openCursor(range);
            cursor.onsuccess = transactionStep(tx, reject, function () {
              var c = cursor.result;
              if (!c) { flush(); complete = true; return; }
              keep(c.value);
              c.continue();
            });
            return;
          }
          var q = store.getAll(range, limit);
          q.onsuccess = transactionStep(tx, reject, function () {
            var rows = q.result;
            rows.forEach(keep);
            if (rows.length < limit || rows[limit - 1].k === hi) { flush(); complete = true; return; }
            batch(rows[limit - 1].k, true);
          });
        }
        batch(lo, false);
      });
    });
  }
  // 圖表可以顯示空白狀態。匯出必須完整讀取成功，否則不產出檔案。
  function history(cid, from, to) {
    return readHistory(cid, from, to).catch(function () { return []; });
  }
  function latest(cid) {
    return db().then(function (d) {
      if (!d) return null;
      return new Promise(function (res) {
        try {
          var rg = IDBKeyRange.bound(cid + '|', cid + '|~');
          var cur = d.transaction('snaps').objectStore('snaps').openCursor(rg, 'prev');
          cur.onsuccess = function () {
            var c = cur.result;
            if (!c || !currentAccount()) { res(null); return; }
            if (c.value.cid !== cid) { c.continue(); return; }
            res(c.value);
          };
          cur.onerror = function () { res(null); };
        } catch (e) { res(null); }
      });
    });
  }
  var KEEP = 90 * 864e5, GAP = 20 * 60e3, DELTA = 4;
  var clearing = new Set(), captures = new Set(), queued = new Map();
  var historyCleared = 'warmth:state-history-cleared';
  function cancelPending(cid) {
    clearTimeout(timers[cid]); delete timers[cid];
    var pending = queued.get(cid);
    if (pending) { pending.abort(); queued.delete(cid); }
    captures.forEach(function (t) {
      if (t.cid !== cid) return;
      t.cancelled = true;
      // 另一個同源視窗可能在清除交易執行時排入儲存交易。
      if (t.tx) try { t.tx.abort(); } catch (_) {}
    });
  }
  // 聊天與美術館各自載入引擎。交給橋接層在視窗卸載時解除訂閱。
  if (W && W.listenHost) W.listenHost(historyCleared, function (e) {
    var data = e.detail;
    if (data && data.cid && currentAccount() && data.scope === (window.YWIdn?.scope || '')) cancelPending(data.cid);
  });
  function clearHistory(cid, confirmed) {
    if (!cid || typeof confirmed !== 'function' || clearing.has(cid) || !currentAccount() || !confirmed()) {
      return Promise.reject(Error('請再次確認要清除的角色'));
    }
    clearing.add(cid);
    return db().then(function (d) {
      if (!d || !currentAccount() || !confirmed()) throw Error('無法確認要清除的角色');
      var batch = 128;
      return new Promise(function (resolve, reject) {
        var tx = d.transaction('snaps', 'readwrite'), store = tx.objectStore('snaps'), complete = false;
        tx.onabort = function () { reject(tx.error || Error('快照清除失敗')); };
        tx.oncomplete = function () {
          if (!complete) { reject(Error('未能完成清除')); return; }
          // 必須等交易完成才清除本角色的事件。發生錯誤時保留原始資料。
          cancelPending(cid);
          if (currentAccount()) {
            try {
              window.top.dispatchEvent(new CustomEvent(historyCleared, {detail:{cid:cid, scope:window.YWIdn?.scope || ''}}));
            } catch (_) {}
          }
          var removed = true;
          try { localStorage.removeItem(EVKEY(cid)); } catch (e) { removed = false; }
          resolve({ eventsRemoved: removed });
        };
        // 用 cid 索引逐批取主鍵，編號包含分隔符號時也不會刪到相鄰角色。
        var index = store.index('cid');
        if (index.getAllKeys) {
          function next() {
            var q = index.getAllKeys(IDBKeyRange.only(cid), batch);
            q.onsuccess = transactionStep(tx, reject, function () {
              q.result.forEach(function (k) { store.delete(k); });
              if (q.result.length === batch) next();
              else complete = true;
            });
          }
          next();
        } else {
          var cursor = index.openCursor(IDBKeyRange.only(cid));
          cursor.onsuccess = transactionStep(tx, reject, function () {
            var c = cursor.result;
            if (c) { c.delete(); c.continue(); }
            else complete = true;
          });
        }
      });
    }).finally(function () { clearing.delete(cid); });
  }
  function save(cid, snap, why, ticket) {
    var rec = { k: cid + '|' + String(snap.at).padStart(14, '0'), cid: cid, at: snap.at, v: snap.values, why: why || '', sv: 2, sid: snap.snapshotId, src: snap.sourceType, ev: snap.eventRefs || [], seed: snap.generationSeed };
    return db().then(function (d) {
      if (!d || !currentAccount() || clearing.has(cid) || ticket.cancelled) return false;
      return new Promise(function (resolve) {
        try {
          var t = ticket.tx = d.transaction('snaps', 'readwrite');
          t.onabort = function () { resolve(false); };
          t.oncomplete = function () {
            resolve(true);
            // 清理是獨立交易，沿用 90 日期限。只移除這位角色的舊快照。
            try {
              var rg = IDBKeyRange.bound(cid + '|', cid + '|' + String(Date.now() - KEEP).padStart(14, '0'));
              var cursor = d.transaction('snaps', 'readwrite').objectStore('snaps').openCursor(rg);
              cursor.onsuccess = function () {
                var c = cursor.result;
                if (c) { if (c.value.cid === cid) c.delete(); c.continue(); }
              };
            } catch (e) { /* 下次儲存再清理 */ }
          };
          t.objectStore('snaps').put(rec);
        } catch (e) {
          if (t) { t.oncomplete = null; try { t.abort(); } catch (_) {} }
          resolve(false);
        }
      });
    });
  }

  function stamp(cid, snap, hasEv) {
    snap.schemaVersion = 2; snap.characterId = cid; snap.timestamp = snap.at; snap.snapshotId = cid + '|' + snap.at;
    snap.sourceType = hasEv ? 'derived+events' : 'derived'; snap.generationSeed = hash(cid + ':seed') % 100000 + 1; snap.eventReferences = snap.eventRefs || [];
    return snap;
  }
  function computeWith(cid, last, reading) {
    return (reading || signals(cid)).then(function (sig) {
      var s = stamp(cid, shape(cid, derive(sig), sig.ch, last, Date.now()), true);
      s.sourceType = s.eventRefs && s.eventRefs.length ? 'derived+events' : 'derived';
      if (sig.incomplete || !currentAccount()) s.incomplete = true;
      return s;
    });
  }
  function compute(cid) {
    var historyRead = latest(cid), reading = signals(cid);
    return historyRead.then(function (last) { return computeWith(cid, last, reading); });
  }
  function capture(cid, why) {
    var ticket = {cid: cid, cancelled: clearing.has(cid)};
    captures.add(ticket);
    // 兩次讀取沒有相依性。靜態模式先找舊快照，命中時不請求新訊號。
    var historyRead = latest(cid), frozen = mode() === 'static', reading = frozen ? null : signals(cid);
    return historyRead.then(function (last) {
      // 靜態模式：不更新，保留最後有效快照
      if (frozen && last) return Object.assign(stamp(cid, { at: last.at, values: last.v.slice(), sources: DEFS.map(function () { return ['靜態模式：保留最後有效快照']; }), eventRefs: last.ev || [] }, false), { saved: false, frozen: true, dir: last.v.map(function () { return 'flat'; }), mood: '', moodEmoji: '', lines: [], doing: null, enabled: true, generationSeed: last.seed || hash(cid + ':seed') % 100000 + 1 });
      return computeWith(cid, last, reading).then(function (snap) { return [snap, last]; });
    }).then(function (r) {
      if (!Array.isArray(r)) return r;
      var snap = r[0], last = r[1];
      if (last && last.v) {
        snap.dir = snap.values.map(function (v, i) { var d = v - (last.v[i] || 0); return d > 1 ? 'up' : d < -1 ? 'down' : 'flat'; });
        snap.prevAt = last.at;
      } else snap.dir = snap.values.map(function () { return 'flat'; });
      var eco = mode() === 'eco', gap = eco ? 3 * GAP : GAP, delta = eco ? DELTA * 2 : DELTA;
      var changed = !last || snap.at - last.at > gap || snap.values.some(function (v, i) { return Math.abs(v - (last.v[i] || 0)) >= delta; });
      if (!changed || snap.incomplete || ticket.cancelled || clearing.has(cid) || !currentAccount()) { snap.saved = false; return snap; }
      return save(cid, snap, why, ticket).then(function (saved) {
        snap.saved = saved;
        if (!saved && !ticket.cancelled && !clearing.has(cid)) {
          snap.saveFailed = true;
          if (currentAccount() && W && W.toast) W.toast('角色狀態快照未能儲存，請檢查可用空間後重試');
        }
        return snap;
      });
    }).finally(function () { captures.delete(ticket); });
  }

  var timers = Object.create(null);
  function watch(Wb) {
    if (!Wb || !Wb.on || watch.on) return;
    watch.on = true;
    var tasks = window.WarmthTasks;
    try { if (!tasks) tasks = window.top.WarmthTasks; } catch (e) {}
    function stopWatching() {
      Object.keys(timers).forEach(cancelPending);
      queued.forEach(function (_, cid) { cancelPending(cid); });
      if (tasks) tasks.cancelOwner(timers);
    }
    window.addEventListener('pagehide', stopWatching);
    window.addEventListener('wos:discard', stopWatching);
    Wb.on(function (ev) {
      if (!ev || ev.type !== 'message' || !ev.message) return;
      var who = ev.message.sender;
      if (!who || who === 'user' || who === 'system') return;
      clearTimeout(timers[who]);
      timers[who] = setTimeout(function () {
        delete timers[who];
        if (!currentAccount()) return;
        // 事件時間不受排隊影響。快照整理交由共用排程，讓目前的聊天和通話先執行。
        event(who, { kind: 'chat', text: '聊天', capture: false }).then(function () {
          function collect(signal) {
            if (currentAccount() && !(signal && signal.aborted)) return capture(who, '聊天');
          }
          if (!tasks) return collect();
          if (queued.has(who)) return;
          var job = new AbortController();
          queued.set(who, job);
          return tasks.run(collect, {owner: timers, key: who, tag: 'state', priority: 4, signal: job.signal})
            .finally(function () { if (queued.get(who) === job) queued.delete(who); });
        }).catch(function () {});
      }, 8000);
    });
  }

  window.WarmthState = {
    DEFS: DEFS, GROUPS: GROUPS, BY: BY, NOTICE: NOTICE,
    compute: compute, capture: capture, derive: derive, doingText: doingText, history: history, readHistory: readHistory, historyStats: historyStats, clearHistory: clearHistory, latest: latest, watch: watch,
    event: event, events: events, EVENTS: EVENTS, profile: profile, explain: explain, mode: mode, setMode: setMode, hash: hash,
    band: function (v) { return v < 20 ? '很低' : v < 40 ? '偏低' : v < 60 ? '中等' : v < 80 ? '偏高' : '很高'; }
  };
})();
