/* WARMTH OS · ROUND TABLE 會議室與發言引擎
   上半：環形圓桌（主持人坐後方正中、你坐最前面）；下半：目前發言（一次只有一位在說，不冒一堆氣泡）。
   流程：入座 → 主持人開場 → 每輪依座位（或隨機）發言、主持人在輪與輪之間引導 → 主持人總結 → 封存成 WARMTH ARCHIVE。
   AI：每位角色一次呼叫 POST /api/ai/design（system＝人設＋會議＋規則，prompt＝最近的逐字稿）；觀點另外請 AI 抽成 JSON 給思想關聯圖。
   示範模式（沒有設定 AI）：照 roundtable-data.js 的原創腳本，用實際角色名字代入。
   立體會議室：上半部的圓桌、座位與場景插畫可以換成 3D 場景（roundtable-3d.js，延遲載入）。這個檔案只負責掛上去、把座位狀態傳過去、
   讓座位按鈕與名牌跟著 3D 的位置；載不到、不支援 WebGL2 或跑太慢，就維持原本的 2D 畫面。開關在「聲音與動態」（偏好 d3，預設開）。 */
(function () {
  'use strict';
  var RT = window.RT, D = RT.D, S = RT.S, P = RT.P, SND = window.RTSound, W = window.WOS || null, DM = D.DEMO;
  var esc = RT.esc, ic = RT.ic, av = RT.av, pad = RT.pad, mmss = RT.mmss, clip = RT.clip;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* 圓桌的透視：桌面與座位環用同一個扁度（約 0.39），座位環比桌緣大一圈；後排的椅背會被桌子擋住 */
  var STAGE_H = 268, TBL = { cx: 195, cy: 138, rx: 114, ry: 44 },
    G0 = { cx: 195, cy: 138, rx: 152, ry: 66, smin: 0.74 }, GM = { cx: 195, cy: 138, rx: 164, ry: 72, smin: 0.72 }, G = G0;
  var VIEWS = [['table', '圓桌', 'TABLE'], ['focus', '聚焦', 'FOCUS'], ['transcript', '逐字', 'TRANSCRIPT'], ['atlas', '關聯', 'ATLAS'], ['listen', '旁聽', 'LISTEN']];
  var M = null, mounted = false;
  var E = null;
  function resetE() {
    if (E) { clearTimeout(E.gapT); clearInterval(E.clockT); if (E.rev) clearTimeout(E.rev.t); }
    E = { mode: 'live', busy: false, phase: 'idle', step: null, entry: null, tok: (E ? E.tok : 0) + 1, gapT: 0, rev: null, ttsStop: null, pendingUser: null, hand: false, err: null, held: null,
      since: 0, clockT: 0, extracting: false, exFail: false, atlas: null, view: ['table', 'focus', 'transcript', 'atlas', 'listen'].indexOf(P.view) >= 0 ? P.view : 'table', fresh: false, ack: null, skipGap: false, archiving: false, ri: 0, rpPaused: false, usedTTS: false };
  }
  resetE();

  // ---------- 立體會議室（延遲載入；失敗就維持 2D） ----------
  var D3 = { ctl: null, host: null, on: false, wait: false, seq: 0, mid: null, mod: null, loading: null, failed: false, map: null, oy: 0 };
  function d3Enabled() { return P.d3 !== false && !D3.failed && typeof window.WebGL2RenderingContext !== 'undefined'; }
  function d3Load() {
    if (D3.mod) return Promise.resolve(D3.mod);
    if (!D3.loading) {
      // 用 new Function 包起來：不支援動態 import 的舊瀏覽器只會在這裡丟例外，不會讓整個檔案語法錯誤
      try { D3.loading = (new Function('u', 'return import(u)'))('./roundtable-3d.js').then(function (m) { D3.mod = (m && m.default) || window.RT3D; return D3.mod; }); }
      catch (e) { D3.loading = Promise.reject(e); }
      D3.loading.catch(function () { D3.loading = null; });
    }
    return D3.loading;
  }
  function d3Seats() {
    var out = RT.seatOrder(M).map(function (id) { var x = mem(id), c = RT.charOf(id); return { id: id, name: x.name, avatar: (c && c.avatar) || x.avatar || '', host: id === M.hostId }; });
    out.push({ id: 'user', name: '你', you: true });
    return out;
  }
  function d3Stop() {
    D3.seq++;
    if (D3.ctl) { try { D3.ctl.dispose(); } catch (e) { /* 略過 */ } D3.ctl = null; }
    if (D3.host && D3.host.parentNode) D3.host.parentNode.removeChild(D3.host);
    D3.host = null; D3.on = false; D3.wait = false; D3.mid = null; D3.map = null;
    var r = $('#rtroom'); if (r) { r.classList.remove('d3'); r.classList.remove('d3-wait'); }
    var cb = document.getElementById('rtcam'); if (cb && cb.parentNode) cb.parentNode.removeChild(cb);
  }
  // 鏡頭切換（只有立體會議室的圓桌視圖才有；樣式在 roundtable-3d.js）：預設 → 發言者 → 入座 → 觀察者
  var CAM_NAMES = { wide: '預設視角', speaker: '發言者鏡頭', seat: '入座視角', top: '觀察者・可以自由轉' };
  function d3CamBtn() {
    var root = $('#rtroom'), ctl = D3.ctl; if (!root || !ctl || !ctl.cam) return;
    var b = document.getElementById('rtcam');
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.id = 'rtcam'; b.className = 'rt-cam';
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 8.6h3.1l1.5-2.1h5.8l1.5 2.1h3.1v9.9h-15z"/><circle cx="12" cy="13.4" r="3.2"/></svg><span class="rt-cam-l" aria-hidden="true"></span>';
      b.addEventListener('click', function (e) {
        e.stopPropagation(); var c = D3.ctl; if (!c || !c.cam) return;
        var list = c.cams || ['wide'], next = list[(list.indexOf(c.cam()) + 1) % list.length];
        c.cam(next); camLabel(b, next, true);
      });
    }
    b.style.top = ((D3.oy || 0) + 8) + 'px';
    if (b.parentNode !== root) root.appendChild(b);
    camLabel(b, ctl.cam(), false);
  }
  function camLabel(b, m, show) {
    var l = b.querySelector('.rt-cam-l'); if (l) l.textContent = CAM_NAMES[m] || '';
    b.setAttribute('aria-label', '切換鏡頭，現在是' + (CAM_NAMES[m] || '預設視角'));
    if (!show) return;
    b.classList.add('show'); clearTimeout(b._t); b._t = setTimeout(function () { b.classList.remove('show'); }, 1700);
  }
  /** 掛上立體會議室。回傳 Promise<bool>：true＝3D 已經接手畫面（入座動畫交給它）；false＝先用 2D（3D 之後載好會自己接手） */
  function d3Start() {
    var root = $('#rtroom');
    if (!root || !M || !d3Enabled()) { d3Stop(); return Promise.resolve(false); }
    // 同一場會議重畫頁面：把原本的畫布接回新的頁面，不重建
    if (D3.ctl && D3.on && D3.mid === M.id && D3.host) {
      root.insertBefore(D3.host, root.children[1] || null); root.classList.add('d3'); D3.map = null;
      D3.oy = $('#rtstage').offsetTop; D3.ctl.view(E.view); d3Push(); D3.ctl.relayout(); d3CamBtn();
      return Promise.resolve(true);
    }
    d3Stop();
    if (!document.getElementById('rt3d-wait')) { var st = document.createElement('style'); st.id = 'rt3d-wait'; st.textContent = '.rt-room.d3-wait .rt-stage{opacity:0}.rt-room.d3-wait .rt-room-bg{opacity:.4}' +
      '.rt-3dwait{position:absolute;left:0;right:0;top:262px;z-index:2;text-align:center;font:400 11px/1.6 var(--rt-sans);letter-spacing:.34em;padding-left:.34em;color:var(--rt-text-muted);pointer-events:none;opacity:0;transition:opacity .5s var(--rt-ease) .35s}' +
      '.rt-room.d3-wait .rt-3dwait{opacity:1;animation:rt3dWait 2.4s ease-in-out infinite}.rt-room:not(.d3-wait) .rt-3dwait{transition-delay:0s}@keyframes rt3dWait{50%{opacity:.45}}'; document.head.appendChild(st); }
    var seq = D3.seq, host = document.createElement('div');
    host.className = 'rt-3d'; host.id = 'rt3d'; host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:absolute;left:0;right:0;top:0;height:470px;opacity:0';
    root.insertBefore(host, root.children[1] || null);
    D3.host = host; D3.mid = M.id; D3.wait = true;
    var hint = document.createElement('div'); hint.className = 'rt-3dwait'; hint.setAttribute('aria-hidden', 'true'); hint.textContent = '正在佈置會議室'; root.appendChild(hint);
    void hint.offsetWidth; root.classList.add('d3-wait');
    return new Promise(function (resolve) {
      var settled = false, late = false;
      var settle = function (v) { if (!settled) { settled = true; resolve(v); } };
      var giveUp = function () { clearTimeout(timer); if (seq === D3.seq) d3Stop(); settle(false); };
      // 等太久（慢網路、第一次編譯）：先讓 2D 上場，3D 好了再接手
      var timer = setTimeout(function () { late = true; D3.wait = false; var r = $('#rtroom'); if (r) r.classList.remove('d3-wait'); settle(false); }, 5000);
      d3Load().then(function (R3) {
        if (seq !== D3.seq || !mounted || !M) return giveUp();
        if (!R3 || !R3.supported) { D3.failed = true; return giveUp(); }
        var ctl = R3.mount(host, { scene: M.scene, light: RT.lightOf(M), weather: M.weather, calm: RT.calm(), seats: d3Seats(), onLayout: d3Layout, onSlow: d3Slow });
        D3.ctl = ctl;
        return ctl.ready.then(function () {
          clearTimeout(timer);
          var r = $('#rtroom');
          if (seq !== D3.seq || !mounted || !r) { if (seq === D3.seq) d3Stop(); return settle(false); }
          host.style.opacity = '';
          D3.on = true; D3.wait = false; D3.map = null; D3.oy = $('#rtstage').offsetTop;
          r.classList.remove('d3-wait'); r.classList.add('d3');
          ctl.view(E.view); d3Push(); d3CamBtn();
          if (late) ctl.enter(false);
          settle(true);
        });
      }).catch(function (e) {
        try { console.warn('[圓桌會議] 立體會議室沒有啟動，改用平面畫面：' + ((e && e.message) || e)); } catch (x) { /* 略過 */ }
        if (e && e.code === 'W3D_NO_WEBGL') D3.failed = true;
        giveUp(); if (mounted && $('#rtseats')) { restage(); }
      });
    });
  }
  /** 把目前的座位狀態交給 3D（發言、思考、下一位、指定、舉手） */
  function d3Push() {
    if (!D3.on || !D3.ctl || !M) return;
    var cur = current(), ps = pendingStep();
    D3.ctl.state({ speaking: cur && E.phase === 'speaking' ? cur.id : null, thinking: ps ? ps.id : null, next: E.phase === 'seating' ? null : upcoming(), pinned: M.nextId || null,
      raised: E.hand || !!E.pendingUser, paused: E.mode === 'replay' ? E.rpPaused : M.status === 'paused', seating: E.phase === 'seating' });
  }
  /** 座位按鈕與名牌跟著 3D 裡的位置（3D 每次鏡頭或人物移動時回報） */
  function d3Layout(list) {
    if (!D3.on) return;
    var box = $('#rtseats'); if (!box) return;
    if (!D3.map) {
      D3.map = {};
      $$('.rt-seat', box).forEach(function (el) { var id = el.getAttribute('data-id'); (D3.map[id] = D3.map[id] || {}).seat = el; });
      $$('.rt-sname', box).forEach(function (el) { var id = el.getAttribute('data-id'); (D3.map[id] = D3.map[id] || {}).name = el; });
    }
    var many = RT.seatOrder(M).length > 8 ? 23 / 19 : 1;
    for (var i = 0; i < list.length; i++) {
      var s = list[i], m = D3.map[s.id]; if (!m) continue;
      var x = s.x.toFixed(1), y = (s.y - D3.oy).toFixed(1), sc = (s.s * (s.you ? 1 : many)).toFixed(3);
      if (m.seat) { m.seat.style.setProperty('--x', x); m.seat.style.setProperty('--y', y); m.seat.style.setProperty('--s', sc); m.seat.style.zIndex = Math.round(s.y) + 1; m.seat.setAttribute('data-x', x); m.seat.classList.toggle('off', !s.visible); }
      if (m.name) { m.name.style.setProperty('--x', x); m.name.style.setProperty('--y', y); m.name.style.setProperty('--s', sc); m.name.classList.toggle('off', !s.visible); m.name.classList.toggle('front', !!s.front); }
    }
  }
  function d3Slow() {
    if (!D3.on) return;
    D3.failed = true; d3Stop(); restage();
    RT.toast('這台裝置跑立體會議室比較吃力，已換回平面畫面');
  }
  /** 從 3D 退回 2D 時，把座位重新排回 2D 的位置 */
  function restage() {
    var box = $('#rtseats'); if (!box || !M) return;
    var sh = seatsHtml(), gl = box.querySelector('.rt-glintwrap');
    box.innerHTML = (gl ? gl.outerHTML : '') + sh.seats + '<div class="rt-snames" aria-hidden="true">' + sh.names + '</div>';
    D3.map = null; paintSeats();
  }
  function set3d(on) {
    P.d3 = !!on; try { localStorage.setItem('warmth.roundtable.prefs', JSON.stringify(P)); } catch (e) { /* 略過 */ }
    if (!mounted || !M) return;
    if (on) { D3.failed = false; d3Start().then(function (ok) { if (ok && D3.ctl) D3.ctl.enter(false); }); }
    else { d3Stop(); restage(); }
  }

  // ---------- 小工具 ----------
  function mem(id) { return RT.memOf(M, id) || { id: id, name: '來賓' }; }
  function nm(id) { return mem(id).name; }
  function talkEntries() { return M.transcript.filter(function (e) { return e.kind === 'talk' || e.kind === 'user'; }); }
  function elapsedNow() { return (M ? M.elapsed : 0) + (E.since ? Date.now() - E.since : 0); }
  function seeded(seed) { var h = 2166136261; for (var i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); } return function () { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }
  /** 發言名單：主持人以外的每一位（只有一位來賓時就是一對一的訪談，主持人不點名自己） */
  function speakers() { var ids = RT.seatOrder(M).slice(1); return ids.length ? ids : RT.seatOrder(M); }
  function solo() { return RT.seatOrder(M).length <= 2; }
  function orderFor(r) {
    var ids = speakers().slice();
    if (M.rules.order === 'random') { var rn = seeded(M.id + ':' + r); for (var i = ids.length - 1; i > 0; i--) { var j = Math.floor(rn() * (i + 1)), t = ids[i]; ids[i] = ids[j]; ids[j] = t; } return ids; }
    var k = (r - 1) % ids.length; return ids.slice(k).concat(ids.slice(0, k));
  }
  function splitSentences(t) {
    var out = [], cur = '', s = Array.from ? Array.from(String(t || '')) : String(t || '').split(''), END = '。！？!?…', CLOSE = '」』）)"”’。！？!?…';
    for (var i = 0; i < s.length; i++) {
      cur += s[i];
      if (END.indexOf(s[i]) >= 0 && (i + 1 >= s.length || CLOSE.indexOf(s[i + 1]) < 0)) { out.push(cur); cur = ''; }
    }
    if (cur.trim()) out.push(cur);
    // 太短的句子併到前一句（避免一個字一個字跳）
    var merged = [];
    out.forEach(function (x) { if (merged.length && x.replace(/\s/g, '').length < 5) merged[merged.length - 1] += x; else merged.push(x); });
    return merged.length ? merged : [String(t || '')];
  }
  function fill(t, map) { return String(t).replace(/\{(\w+)\}/g, function (_, k) { return map[k] != null ? map[k] : ''; }); }
  function withTimeout(p, ms) { return new Promise(function (res, rej) { var t = setTimeout(function () { rej(new Error('等太久了，沒有回應')); }, ms); p.then(function (v) { clearTimeout(t); res(v); }, function (e) { clearTimeout(t); rej(e); }); }); }

  // ---------- 發言計畫（純函式：看下一步是誰，不改資料） ----------
  function planNext() {
    var Pl = M.plan;
    if (E.ack) return { id: M.hostId, kind: 'ack', round: Math.max(1, Pl.round), user: E.ack };
    if (M.ending) {
      if (Pl.stage === 'done') return null;
      if (!talkEntries().length) return null;
      return { id: M.hostId, kind: 'close', round: Math.max(1, Pl.round), early: Pl.stage !== 'talk' || Pl.round < M.rules.rounds || Pl.idx < Pl.order.length };
    }
    if (Pl.stage === 'seating' || Pl.stage === 'open') { var o1 = Pl.order.length ? Pl.order : orderFor(1); return { id: M.hostId, kind: 'open', round: 1, first: o1[0] }; }
    if (Pl.stage === 'talk') {
      var nid = M.nextId;
      if (nid && RT.memOf(M, nid)) {
        var j = Pl.order.indexOf(nid, Pl.idx);
        return { id: nid, kind: 'talk', round: Pl.round, designated: true, j: j, extra: j < 0 };
      }
      if (Pl.idx < Pl.order.length) return { id: Pl.order[Pl.idx], kind: 'talk', round: Pl.round };
      if (Pl.round < M.rules.rounds) return { id: M.hostId, kind: 'guide', round: Pl.round + 1, first: orderFor(Pl.round + 1)[0] };
      return { id: M.hostId, kind: 'close', round: Pl.round };
    }
    return null;
  }
  function commitPlan(step) {
    var Pl = M.plan;
    if (step.kind === 'open') { Pl.stage = 'talk'; Pl.round = 1; Pl.order = Pl.order.length ? Pl.order : orderFor(1); Pl.idx = 0; }
    else if (step.kind === 'guide') { Pl.round = step.round; Pl.order = orderFor(step.round); Pl.idx = 0; }
    else if (step.kind === 'talk') {
      if (step.designated && M.nextId === step.id) M.nextId = null;
      if (!step.extra) { if (step.j != null && step.j > Pl.idx) { Pl.order.splice(step.j, 1); Pl.order.splice(Pl.idx, 0, step.id); } Pl.idx++; }
    } else if (step.kind === 'close') { Pl.stage = 'done'; if (step.early) M.earlyEnd = true; }
    else if (step.kind === 'ack') E.ack = null;
  }
  /** 正在準備（或已備好）的這一步之後，輪到誰：先假裝這一步說完了，看完再還原 */
  function planAfter(step) {
    var keep = { plan: JSON.stringify(M.plan), nextId: M.nextId, early: M.earlyEnd, ack: E.ack };
    commitPlan(step);
    var n = planNext();
    M.plan = JSON.parse(keep.plan); M.nextId = keep.nextId; M.earlyEnd = keep.early; E.ack = keep.ack;
    return n;
  }
  /** 正在準備或已備好、還沒開口的那一步 */
  function pendingStep() { return E.held ? E.held.step : E.phase === 'thinking' && E.step ? E.step : null; }

  // ---------- 示範腳本 ----------
  function voiceIdx(id) { var others = RT.seatOrder(M).slice(1), i = others.indexOf(id); return (i >= 0 ? i : others.length) % DM.voices.length; }
  /** 依「示範聲線」反查是誰：聲線 v 屬於座位上的第 v 位來賓 */
  function voiceOwner(v) { var others = RT.seatOrder(M).slice(1); return others[v] || null; }
  /** 台詞裡的 {prev}：優先找「這句話回應的那個觀點」是誰說的，找不到才用最近一位發言的來賓 */
  function prevFor(line, self) {
    M.demoKeys = M.demoKeys || {};
    var rk = line && line.p && line.p[2] !== 'root' ? M.demoKeys[line.p[2]] : null, pt = rk ? M.points.filter(function (q) { return q.id === rk; })[0] : null;
    if (pt && pt.by && pt.by !== self && pt.by !== 'user' && pt.by !== M.hostId) return nm(pt.by);
    for (var i = M.transcript.length - 1; i >= 0; i--) { var e = M.transcript[i]; if (e.sp !== self && e.sp !== 'user' && e.sp !== M.hostId) return nm(e.sp); }
    return nm(M.hostId);
  }
  function userName() { return RT.nick() === '你' ? '你' : RT.nick(); }
  function demoLine(step) {
    var H = DM.host, first = step.first ? nm(step.first) : '', one = solo();
    if (step.kind === 'open') return { text: fill(H.open, { first: first }) };
    if (step.kind === 'guide') { var G2 = one ? H.guideSolo : H.guide; return { text: fill(G2[Math.min(step.round, 3) - 1] || G2[2], { first: first }) }; }
    if (step.kind === 'close') {
      var a = voiceOwner(0) || speakers()[0], b = voiceOwner(1);
      var tpl = step.early ? (one || !b ? H.closeEarlySolo : H.closeEarly) : (one || !b ? H.closeSolo : H.close);
      return { text: fill(tpl, { a: nm(a), b: b ? nm(b) : '' }) };
    }
    if (step.kind === 'ack') { var nx = planAfterAck(), q = clip(step.user.text, 18); return { text: fill(H.ack[M.transcript.length % H.ack.length], { user: step.user.sp === 'user' ? userName() : '', q: q, next: nx ? nm(nx) : '大家' }) }; }
    var v = voiceIdx(step.id), line;
    if (step.extra) line = DM.extra[M.transcript.filter(function (e) { return e.extra; }).length % DM.extra.length];
    else line = DM.voices[v][Math.min(step.round, 3) - 1];
    var text = fill(line.x, { prev: prevFor(line, step.id) });
    // 使用者剛舉手說過話、主持人也接住了：這一位先回應使用者，再接回自己的話
    var L = M.transcript, last = L[L.length - 1], before = L[L.length - 2], said = last && last.sp === 'user' ? last : last && last.kind === 'ack' && before && before.sp === 'user' ? before : null;
    if (said && step.id !== M.hostId) {
      var cut = text.indexOf('。'), lead = cut > 0 && cut <= 8;   // 「我先說直覺吧。」這類開場白，接在回應後面會很突兀，先拿掉
      text = fill(DM.reply[L.filter(function (e) { return e.sp === 'user'; }).length % DM.reply.length], { user: userName(), q: clip(said.text, 16) }) + (lead ? text.slice(cut + 1) : text);
    }
    var key = v + '-' + (Math.min(step.round, 3) - 1), p = line.p;
    M.demoKeys = M.demoKeys || {};
    var relId = p[2] === 'root' ? null : M.demoKeys[p[2]] || null;
    return { text: text, point: { text: p[0], type: p[1], rel: relId ? [relId] : [], key: step.extra ? null : key } };
  }
  function planAfterAck() { var keep = E.ack; E.ack = null; var n = planNext(); E.ack = keep; return n ? n.id : null; }

  // ---------- AI ----------
  var LEN_RULE = { short: '說 2–3 句，全部不超過 80 個字', medium: '說 2–4 句，全部不超過 140 個字', long: '說 3–5 句，全部不超過 220 個字' };
  var LEN_CAP = { short: 110, medium: 190, long: 290 };
  var LEN_TOK = { short: 420, medium: 650, long: 950 };
  function personaBlock(x) {
    var L = [];
    if (x.occ || x.age || x.gender) L.push('身分：' + [x.occ, x.age ? x.age + ' 歲' : '', x.gender].filter(Boolean).join('，'));
    if (x.persona) L.push('個性：' + x.persona);
    if (x.bg) L.push('背景：' + x.bg);
    var sp = [x.notes, x.catch && x.catch.length ? '常說：' + x.catch.map(function (c) { return '「' + c + '」'; }).join('') : '', x.length === 'short' ? '平常話不多' : x.length === 'long' ? '平常話比較多' : ''].filter(Boolean).join('；');
    if (sp) L.push('說話方式：' + sp);
    if (x.likes && x.likes.length) L.push('喜歡：' + x.likes.join('、'));
    if (!L.length) L.push('（沒有詳細人設，請用自然、真誠的語氣）');
    return L.join('\n');
  }
  function systemFor(step) {
    var x = mem(step.id), f = RT.fmtOf(M.format), isHost = step.id === M.hostId, others = M.members.filter(function (o) { return o.id !== x.id; });
    var s = '你是「' + x.name + '」，正坐在一張圓桌旁參加會議。你只代表「' + x.name + '」說話。\n\n【' + x.name + ' 的人設】\n' + personaBlock(x) +
      '\n\n【這場會議】\n主題：' + M.topic + '\n形式：' + f.zh + '——' + f.guide + '\n主持人：' + nm(M.hostId) + (isHost ? '（就是你）' : '') +
      '\n其他與會者：' + others.map(function (o) { return o.name + (o.occ ? '（' + clip(o.occ, 14) + '）' : ''); }).join('、') + (talkEntries().some(function (e) { return e.sp === 'user'; }) ? '、使用者（旁聽並舉手發言的人）' : '') +
      '\n目前是第 ' + Math.max(1, step.round) + ' 輪，共 ' + M.rules.rounds + ' 輪。';
    if (isHost && step.kind !== 'talk') s += '\n\n【你的主持任務】\n' + hostTask(step);
    s += '\n\n【發言規則】\n1. 用「' + x.name + '」自己的語氣與用詞說話，' + (step.kind === 'close' ? '說 3–5 句，全部不超過 240 個字' : LEN_RULE[M.rules.length] || LEN_RULE.medium) + '。\n' +
      (isHost && step.kind !== 'talk' ? '2. 主持人要簡潔、溫和，負責串起大家的話，不要長篇發表自己的立場。\n' : '2. 先具體回應前面某位發言者說過的話（可以點名），再說出你自己的看法；可以同意、補充、追問或反駁。\n') +
      '3. 不要重複別人已經說過的觀點，也不要重複你自己先前說過的話。\n' +
      '4. 只說你自己的台詞：不要替其他人發言，不要寫旁白或動作描寫，開頭不要加上自己的名字，不要用引號包住整段話。\n' +
      '5. 使用繁體中文；不要條列、不要標題、不要 Markdown。\n' +
      '6. 這是一場真誠的思想討論，不需要討好任何人，也不要提到自己是 AI 或語言模型。';
    return s.slice(0, 7900);
  }
  function hostTask(step) {
    if (step.kind === 'open') return '現在請你開場：用 2–4 句介紹今天的主題與形式，點出這個問題為什麼值得討論，最後點名「' + nm(step.first) + '」第一個發言。';
    if (step.kind === 'guide') return '第 ' + (step.round - 1) + ' 輪剛結束。請用 2–3 句簡短整理上一輪的重點（點出一個分歧或還沒回答的問題），提出這一輪要深入的方向，最後點名「' + nm(step.first) + '」先發言。';
    if (step.kind === 'close') return (step.early ? '會議要提早結束了。' : '所有輪次都結束了。') + '請用 3–5 句總結大家的主要觀點與分歧（點名一兩位的說法），給一個溫和、開放的收尾，並謝謝大家。';
    return '';
  }
  function transcriptForPrompt(limit) {
    var lines = [], total = 0;
    for (var i = M.transcript.length - 1; i >= 0 && lines.length < 16; i--) {
      var e = M.transcript[i], who = e.sp === 'user' ? '使用者（' + RT.nick() + '）' : nm(e.sp) + (e.sp === M.hostId ? '（主持人）' : '');
      var l = who + '：' + clip(e.text, 240);
      if (total + l.length > limit) break;
      lines.unshift(l); total += l.length + 1;
    }
    return lines;
  }
  function promptFor(step) {
    var x = mem(step.id), lines = transcriptForPrompt(3000), last = M.transcript[M.transcript.length - 1];
    var p = '【到目前為止的逐字稿（較早的已省略）】\n' + (lines.length ? lines.join('\n') : '（會議剛開始，還沒有人發言）') + '\n\n【現在輪到你】\n';
    if (step.kind === 'talk') {
      if (last && last.sp === 'user') p += '使用者剛剛舉手插話（上一則）。請先回應使用者的話，再接回主題。\n';
      else if (step.designated) p += '你被點名發言。\n';
      if (M.transcript.some(function (e) { return e.sp === x.id; })) p += '提醒：別重複你前面說過的內容，往前推進一步。\n';
    } else p += hostTask(step) + '\n';
    p += '請直接說出「' + x.name + '」的發言：';
    return p.slice(0, 3990);
  }
  function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function clean(t, x) {
    t = String(t || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/<\/?think>/gi, '').replace(/```[\s\S]*?```/g, '');
    t = t.replace(/^\s*(?:#{1,6}|>|[-*•]|\d+[.、])\s*/gm, '').replace(/\*\*|__|\*/g, '').trim();
    var self = new RegExp('^(?:' + escRe(x.name) + ')\\s*(?:（[^）]{0,12}）|\\([^)]{0,12}\\))?\\s*[：:]\\s*');
    t = t.replace(self, '');
    var names = M.members.map(function (o) { return o.name; }).concat(['主持人', '使用者']);
    names.forEach(function (n) { if (!n) return; var re = new RegExp('(?:^|\\n)\\s*' + escRe(n) + '\\s*(?:（[^）]{0,12}）|\\([^)]{0,12}\\))?\\s*[：:]'), k = t.search(re); if (k > 0) t = t.slice(0, k); });
    // 模型替「不在場的人」接話（換行後「某某：」）也一併切掉
    var other = t.search(/\n\s*[^\s：:，。！？「」]{1,8}\s*(?:（[^）]{0,12}）|\([^)]{0,12}\))?\s*[：:]/);
    if (other > 0) t = t.slice(0, other);
    t = t.trim().replace(/^[「『"“]([\s\S]*)[」』"”]$/, '$1').replace(/\s*\n+\s*/g, ' ').replace(/[ \t]{2,}/g, ' ').trim();
    var cap = (LEN_CAP[M.rules.length] || 190) * 1.35;
    if (t.length > cap) { var cut = t.slice(0, cap), k2 = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('！'), cut.lastIndexOf('？')); t = k2 > cap * 0.5 ? cut.slice(0, k2 + 1) : cut + '…'; }
    return t;
  }
  function aiLine(step) {
    if (!W || !W.api) return Promise.reject(new Error('沒有連上 WARMTH'));
    var maxT = (LEN_TOK[M.rules.length] || 650) + (step.kind === 'close' ? 300 : 0);
    var x = mem(step.id);
    // timeoutMs：90 秒到了後端會取消對供應商的請求並回一句原因（顯示在「這次發言沒有成功：…」）；前端多等 6 秒只是保險
    return withTimeout(W.api('/api/ai/design', { body: { system: systemFor(step), prompt: promptFor(step), maxTokens: Math.min(2000, maxT), timeoutMs: 90000 } }), 96000).then(function (r) {
      var t = clean(r && r.text, x);
      if (!t) throw new Error('沒有得到發言內容');
      return { text: t };
    });
  }
  function produce(step) { return M.demo ? Promise.resolve(demoLine(step)) : aiLine(step); }

  // ---------- 觀點 ----------
  function addPoint(pt, entry, m) {
    m = m || M;
    var p = { id: RT.uid('p'), text: clip(pt.text, 40), by: pt.by || entry.sp, type: /^(support|extend|open)$/.test(pt.type) ? pt.type : 'extend', rel: (pt.rel || []).filter(function (r) { return m.points.some(function (q) { return q.id === r; }); }).slice(0, 2),
      quote: clip(pt.quote || '', 80), from: entry ? entry.id : pt.from || null, round: entry ? entry.round : pt.round || 1, at: Date.now() };
    m.points.push(p);
    if (pt.key) { m.demoKeys = m.demoKeys || {}; m.demoKeys[pt.key] = p.id; }
    return p;
  }
  var TYPE_MAP = { support: 'support', extend: 'extend', open: 'open', '支持': 'support', '延伸': 'extend', '待討論': 'open', '質疑': 'open', '反駁': 'open' };
  function parseJSON(t, kind) {
    t = String(t || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/```(?:json)?/gi, '');
    var a = t.indexOf(kind === 'arr' ? '[' : '{'), b = t.lastIndexOf(kind === 'arr' ? ']' : '}');
    if (a < 0 || b <= a) return null;
    try { return JSON.parse(t.slice(a, b + 1)); } catch (e) {
      if (kind === 'arr') { var objs = t.slice(a, b + 1).match(/\{[^{}]*\}/g) || [], out = []; objs.forEach(function (o) { try { out.push(JSON.parse(o)); } catch (er) { /* 略過 */ } }); return out.length ? out : null; }
      return null;
    }
  }
  function byName(m, n) {
    n = String(n || '').trim(); if (!n) return null;
    if (/使用者|旁聽|^你$/.test(n) || n === RT.nick()) return 'user';
    var hit = m.members.filter(function (x) { return x.name === n; })[0] || m.members.filter(function (x) { return n.indexOf(x.name) >= 0 || x.name.indexOf(n) >= 0; })[0];
    return hit ? hit.id : null;
  }
  function extract(force) {
    var m = M; if (!m || m.demo || E.extracting) return Promise.resolve();
    var from = m.ex || 0, pend = m.transcript.slice(from).filter(function (e) { return e.kind === 'talk' || e.kind === 'user' || e.kind === 'guide'; });
    if (!pend.length) { m.ex = m.transcript.length; return Promise.resolve(); }
    if (!force && pend.length < 2) return Promise.resolve();
    var upto = m.transcript.length;
    E.extracting = true; E.exFail = false; paintAtlasState();
    var known = m.points.slice(-24).map(function (p) { return p.id + '：' + p.text; }).join('\n') || '（還沒有）';
    var lines = pend.slice(-10).map(function (e) { return e.id + '：' + (e.sp === 'user' ? '使用者' : nm(e.sp)) + (e.sp === m.hostId ? '（主持人）' : '') + '：' + clip(e.text, 260); }).join('\n');
    var sys = '你是一場圓桌會議的思想記錄員，負責把發言整理成「觀點地圖」的節點。只輸出 JSON 陣列，不要任何說明文字。';
    var pr = ('會議主題：' + m.topic + '\n\n已有的觀點（id：內容）：\n' + known + '\n\n新的發言（編號：發言者：內容）：\n' + lines +
      '\n\n請從「新的發言」中抽出核心觀點：每則發言最多 1 個；主持人的引導通常不算觀點，除非提出了新的問題。\n輸出 JSON 陣列，每個元素：{"text":"觀點，12–28 字","by":"提出者名字","from":"發言編號","quote":"原話中最關鍵的一句","type":"support 或 extend 或 open","rel":["相關的既有觀點 id，最多 2 個"]}\n' +
      'type：support＝支持或強化相關觀點；extend＝延伸出新角度；open＝提出疑問、反駁或尚待討論。').slice(0, 3990);
    // 整理觀點是機械性的摘要：請模型少想一點（fast）；60 秒到了後端就取消對供應商的請求
    return withTimeout(W.api('/api/ai/design', { body: { system: sys, prompt: pr, maxTokens: 900, fast: true, timeoutMs: 60000 } }), 66000).then(function (r) {
      var arr = parseJSON(r && r.text, 'arr');
      if (!Array.isArray(arr)) throw new Error('bad json');
      arr.slice(0, 8).forEach(function (o) {
        if (!o || !o.text) return;
        var ent = m.transcript.filter(function (e) { return e.id === o.from; })[0] || (o.quote ? m.transcript.filter(function (e) { return e.text.indexOf(String(o.quote).slice(0, 10)) >= 0; })[0] : null) || pend[pend.length - 1];
        addPoint({ text: o.text, type: TYPE_MAP[String(o.type || '').trim()] || 'extend', rel: Array.isArray(o.rel) ? o.rel : [], quote: o.quote, by: byName(m, o.by) || ent.sp }, ent, m);
      });
      m.ex = upto; RT.saveSoon(m);
    }).catch(function () { if (m === M) E.exFail = true; }).then(function () {
      // 發言照常進行（E.tok 每一輪都會變），只要還是同一場會議就收尾
      if (m !== M) return;
      E.extracting = false; paintAtlas(); paintAtlasState();
      var more = m.transcript.slice(m.ex || 0).filter(function (e) { return e.kind === 'talk' || e.kind === 'user'; }).length;
      if (!E.exFail && more >= 2 && !E.archiving) extract(false);
    });
  }

  // ---------- 朗讀（雲端聲音 → 瀏覽器朗讀），朗讀時壓低環境音與 App 配樂 ----------
  var audioEl = null;
  function duck(on) {
    try { if (SND) SND.duck(on); } catch (e) { /* 略過 */ }
    try { var O = window.top.WarmthOST; if (O && O.duck) { if (on && P.duckOst) O.duck('roundtable', true, 0.18); else O.duck('roundtable', false); } } catch (e) { /* 略過 */ }
  }
  function stopVoice() { if (E.ttsStop) { var f = E.ttsStop; E.ttsStop = null; f(); } }
  function voiceRun(entry) {
    if (!M || !M.rules.speak || entry.sp === 'user' || !mounted) return Promise.resolve(false);
    var x = mem(entry.sp), c = RT.charOf(entry.sp), vc = (c && c.data && c.data.voice) || {}, text = entry.text.slice(0, 600);
    return new Promise(function (resolve) {
      var done = false, safety = 0;
      var fin = function () { if (done) return; done = true; clearTimeout(safety); E.ttsStop = null; duck(false); resolve(true); };
      E.ttsStop = function () { try { if (audioEl) { audioEl.pause(); audioEl = null; } } catch (e) { /* 略過 */ } try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { /* 略過 */ } fin(); };
      duck(true); E.usedTTS = true;
      var browser = function () {
        if (done) return;
        if (!('speechSynthesis' in window)) { fin(); return; }
        try {
          var u = new SpeechSynthesisUtterance(text);
          u.lang = vc.language || 'zh-TW'; u.rate = vc.rate || 1; u.pitch = vc.pitch || 1; u.volume = P.voiceVol;
          var vs = speechSynthesis.getVoices() || [], pick = vs.filter(function (v) { return vc.browserVoice && v.name === vc.browserVoice; })[0] || vs.filter(function (v) { return /zh[-_](TW|Hant)/i.test(v.lang); })[0] || vs.filter(function (v) { return /^zh/i.test(v.lang); })[0];
          if (pick) u.voice = pick;
          var started = false;
          u.onstart = function () { started = true; };
          u.onend = fin; u.onerror = fin;
          speechSynthesis.speak(u);
          // 瀏覽器不讓朗讀（例如 iPhone 沒有先點過）時不會報錯也不會開始：等一下沒開始就當作沒有朗讀
          safety = setTimeout(function () { if (!started && !speechSynthesis.speaking) fin(); else safety = setTimeout(fin, text.length * 380 + 6000); }, 3500);
        } catch (e) { fin(); }
      };
      if (W && W.host && W.host.fetch && !x.guest) {
        W.host.fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text, characterId: entry.sp }) }).then(function (res) {
          if (done) return;
          if (res.status !== 200) { browser(); return; }
          return res.blob().then(function (b) {
            if (done) return;
            var url = URL.createObjectURL(b), a = new Audio(url); audioEl = a; a.volume = P.voiceVol;
            a.onended = function () { URL.revokeObjectURL(url); audioEl = null; fin(); };
            a.onerror = function () { audioEl = null; browser(); };
            safety = setTimeout(fin, 120000);
            var pl = a.play(); if (pl && pl.catch) pl.catch(function () { audioEl = null; browser(); });
          });
        }).catch(browser);
      } else browser();
    });
  }

  // ---------- 一則發言的呈現：逐句浮現（不是打字機），同時朗讀 ----------
  function revDelay(sent) { return Math.max(650, Math.min(3000, sent.replace(/\s/g, '').length * 70)); }
  function present(entry) {
    E.phase = 'speaking'; E.entry = entry; E.usedTTS = false;
    var parts = splitSentences(entry.text);
    E.rev = { id: entry.id, parts: parts, n: 1, t: 0, fin: false, done: null };
    paintAll();
    if (!mounted) { E.rev.n = parts.length; E.rev.fin = true; return Promise.resolve(); }
    var rv = new Promise(function (res) {
      var R = E.rev; R.done = res;
      if (RT.calm() || parts.length <= 1) { R.t = setTimeout(function () { finishRev(); }, RT.calm() ? 50 : revDelay(parts[0])); return; }
      var next = function () { if (E.rev !== R || R.fin) return; R.n++; paintSay(); if (R.n >= R.parts.length) { R.t = setTimeout(finishRev, revDelay(R.parts[R.n - 1]) * 0.6); return; } R.t = setTimeout(next, revDelay(R.parts[R.n - 1])); };
      R.t = setTimeout(next, revDelay(parts[0]));
    });
    return Promise.all([rv, voiceRun(entry)]);
  }
  function finishRev() { var R = E.rev; if (!R || R.fin) return; clearTimeout(R.t); R.n = R.parts.length; R.fin = true; paintSay(); if (R.done) R.done(); }

  // ---------- 引擎 ----------
  function runStep(step) {
    E.busy = true; E.step = step; E.phase = 'thinking'; E.err = null; E.entry = null; E.held = null;
    var tok = ++E.tok, t0 = Date.now(), m = M;
    paintAll();
    produce(step).then(function (res) {
      if (tok !== E.tok || m !== M) return;
      var hold = M.demo ? Math.max(0, (RT.calm() ? 400 : 1100 + Math.random() * 900) - (Date.now() - t0)) : 0;
      setTimeout(function () {
        if (tok !== E.tok || m !== M) return;
        // 準備的時候被按了暫停：這一則先收著，畫面停在「已準備好」，按繼續才開口
        if (E.mode === 'live' && M.status !== 'live') { E.held = { step: step, res: res }; E.busy = false; E.phase = 'held'; paintAll(); return; }
        deliver(step, res);
      }, hold);
    }, function (err) {
      if (tok !== E.tok || m !== M) return;
      E.busy = false; E.phase = 'error'; E.err = { step: step, msg: (err && err.message) || '連線失敗' };
      paintAll();
    });
  }
  /** 把準備好的一則發言放上桌：寫進逐字稿、推進議程、逐句浮現 */
  function deliver(step, res) {
    var tok = E.tok, m = M;
    E.held = null; E.busy = true; E.step = step;
    var entry = { id: RT.uid('t'), sp: step.id, kind: step.kind, round: step.round, text: res.text, at: elapsedNow() };
    if (step.extra) entry.extra = true;
    M.transcript.push(entry); commitPlan(step);
    if (res.point) { var np = addPoint(res.point, entry); np.by = step.id; }
    RT.saveSoon(M);
    if (!M.demo && (step.kind === 'talk' || step.kind === 'guide')) extract(false);
    paintAtlas();
    present(entry).then(function () { if (tok === E.tok && m === M) afterTurn(); });
  }
  function releaseHeld() { if (!E.held) return false; var h = E.held; clearTimeout(E.gapT); deliver(h.step, h.res); return true; }
  function afterTurn() {
    E.busy = false; E.rev && (E.rev.fin = true);
    if (!M) return;
    if (E.mode === 'replay') { E.phase = 'idle'; paintAll(); if (!E.rpPaused) E.gapT = setTimeout(tick, E.skipGap ? 60 : 1400); E.skipGap = false; return; }
    if (E.pendingUser && M.status !== 'archived') { insertUser(); return; }
    if (M.plan.stage === 'done') { discussionDone(); return; }
    E.phase = 'idle'; paintAll();
    if (M.status !== 'live') return;
    var last = M.transcript[M.transcript.length - 1];
    if (M.ending || E.skipGap || E.ack || (last && last.sp === 'user')) { E.skipGap = false; E.gapT = setTimeout(tick, 380); return; }
    if (M.rules.pace === 'manual') { E.phase = 'wait'; paintAll(); return; }
    var gap = E.usedTTS ? 900 : 1600 + Math.min(3600, (last ? last.text.length : 40) * 18);
    E.gapT = setTimeout(tick, RT.calm() ? Math.min(gap, 1800) : gap);
  }
  function tick() {
    clearTimeout(E.gapT);
    if (!M || E.busy || E.archiving) return;
    if (E.mode === 'replay') {
      if (E.ri >= M.transcript.length) { E.phase = 'replay-end'; paintAll(); return; }
      var en = M.transcript[E.ri++]; E.busy = true; paintAtlas();
      present(en).then(function () { if (E.mode === 'replay') afterTurn(); });
      return;
    }
    if (M.status !== 'live') return;
    if (releaseHeld()) return;
    if (E.pendingUser) { insertUser(); return; }
    var step = planNext();
    if (!step) { if (M.ending) archive(); else discussionDone(); return; }
    runStep(step);
  }
  function insertUser() {
    var text = E.pendingUser; E.pendingUser = null; E.hand = false;
    if (!text) return;
    clearTimeout(E.queueT); RT.toastHide();
    var r = Math.max(1, M.plan.round || 1), entry = { id: RT.uid('t'), sp: 'user', kind: 'user', round: r, text: text, at: elapsedNow() };
    M.transcript.push(entry);
    if (M.demo) { addPoint({ text: clip(text, 26), type: 'open', rel: [], by: 'user' }, entry); if (M.plan.stage === 'talk' && !M.ending) E.ack = entry; }
    RT.saveSoon(M); paintAtlas();
    E.busy = true; E.skipGap = true;
    present(entry).then(function () { afterTurn(); });
  }
  function discussionDone() {
    E.phase = 'done'; stopClock();
    if (M.ending) { archive(); return; }
    if (M.status !== 'done') { M.status = 'done'; RT.saveNow(M); }
    if (!M.demo) extract(true);
    paintAll();
  }

  // ---------- 時鐘 ----------
  function startClock() { if (E.since) return; E.since = Date.now(); clearInterval(E.clockT); E.clockT = setInterval(paintClock, 1000); }
  function stopClock() { if (!E.since) return; M.elapsed = elapsedNow(); E.since = 0; clearInterval(E.clockT); paintClock(); RT.saveSoon(M); }

  // ---------- 暫停／繼續／結束 ----------
  function pauseMeeting(silent) {
    if (!M || E.mode !== 'live' || M.status !== 'live') return;
    M.status = 'paused'; stopClock(); clearTimeout(E.gapT); stopVoice(); finishRev();
    RT.saveNow(M); paintAll();
    if (!silent) RT.toast('已暫停，按「繼續」接著討論');
  }
  function resumeMeeting() {
    if (!M || E.mode !== 'live') return;
    if (M.status === 'done') return;
    M.status = 'live'; startClock(); RT.saveSoon(M); paintAll(); ambient();
    if (!E.busy && E.phase !== 'error') E.gapT = setTimeout(tick, E.held ? 240 : 500);
  }
  function endFlow() {
    if (E.mode === 'replay') { leaveRoom(); return; }
    if (M.plan.stage === 'done' || M.status === 'done') { archive(); return; }
    if (!talkEntries().length) {
      var opened = M.transcript.length > 0;
      RT.openSheet(RT.sheetHead(opened ? '只有主持人開了場' : '還沒有人發言', 'END SESSION') + '<div class="rt-sh-b"><p class="rt-sh-p">' +
        (opened ? '除了' + esc(nm(M.hostId)) + '的開場，還沒有其他人發言，沒有足夠的內容可以封存。要直接結束、捨棄這場會議嗎？' : '這場會議還沒有任何發言，沒有東西可以封存。要直接捨棄嗎？') +
        '</p><div class="rt-sh-row"><button type="button" class="rt-btn" data-a="sheet-close">繼續開會</button><button type="button" class="rt-btn bad" data-a="r-discard">捨棄這場會議</button></div></div>');
      return;
    }
    RT.openSheet(RT.sheetHead('結束這場會議？', 'END SESSION') + '<div class="rt-sh-b"><p class="rt-sh-p">' + esc(nm(M.hostId)) + '會做最後的總結，然後整場會議會封存成一份 WARMTH ARCHIVE：結論、完整紀錄與觀點地圖。</p><div class="rt-sh-row"><button type="button" class="rt-btn" data-a="sheet-close">繼續討論</button><button type="button" class="rt-btn p" data-a="r-end-yes">結束並封存</button></div></div>');
  }
  function endYes() {
    RT.closeSheet();
    M.ending = true; E.hand = false; E.pendingUser = null;
    if (M.status !== 'live') { M.status = 'live'; startClock(); }
    RT.saveSoon(M); paintAll();
    if (E.phase === 'speaking') { E.skipGap = true; return; }
    if (!E.busy) tick();
  }

  // ---------- 封存：1000ms 收場動畫＋AI 整理結論 ----------
  function summarize(m) {
    if (m.demo && !m.earlyEnd) return Promise.resolve(JSON.parse(JSON.stringify(DM.summary)));
    if (m.demo) {   // 示範會議提早結束：只整理真的有說到的部分，不假裝走完三輪
      var said = m.points.filter(function (p) { return p.by !== 'user'; }).slice(0, 3);
      return Promise.resolve({ titleZh: DM.summary.titleZh, titleEn: DM.summary.titleEn,
        conclusion: '這場圓桌在第 ' + Math.max(1, m.plan.round || 1) + ' 輪提早收尾，只走到問題的入口。' + (said.length ? '桌上留下的是：' + said.map(function (p) { return '「' + p.text + '」'; }).join('、') + '。' : '') + '被收藏的記憶還屬於自己嗎？遺忘是損失，還是一種整理？這些問題留給下一次。',
        consensus: said.filter(function (p) { return p.type === 'support'; }).map(function (p) { return p.text; }),
        open: ['被收藏的記憶，還屬於自己嗎？', '遺忘是損失，還是一種整理？'], todos: [] });
    }
    var lines = [], total = 0, tx = m.transcript;
    var pick = tx.length <= 26 ? tx : tx.slice(0, 2).concat(tx.slice(-22));
    pick.forEach(function (e) { var l = (e.sp === 'user' ? '使用者' : nm(e.sp)) + (e.sp === m.hostId ? '（主持人）' : '') + '：' + clip(e.text, 150); if (total + l.length < 3000) { lines.push(l); total += l.length; } });
    var sys = '你是一位安靜、精準的會議記錄員，替一場圓桌會議整理成果。只輸出一個 JSON 物件，不要任何其他文字。';
    var pr = ('會議主題：' + m.topic + '\n形式：' + RT.fmtOf(m.format).zh + '\n與會者：' + m.members.map(function (x) { return x.name; }).join('、') + '\n觀點：' + m.points.slice(0, 12).map(function (p) { return p.text; }).join('；') + '\n\n逐字稿：\n' + lines.join('\n') +
      '\n\n請輸出：{"titleZh":"4–8 字的中文短標題","titleEn":"2–4 個英文單字的標題，例如 Memory & Identity","conclusion":"核心結論，80–160 字，繁體中文，寫出大家走到哪裡、還有什麼分歧","consensus":["共識，最多 3 條"],"open":["仍待討論的問題，最多 3 條"],"todos":["若是專案或可執行的討論就列出下一步，否則空陣列"]}').slice(0, 3990);
    return withTimeout(W.api('/api/ai/design', { body: { system: sys, prompt: pr, maxTokens: 900, timeoutMs: 90000 } }), 96000).then(function (r) {
      var o = parseJSON(r && r.text, 'obj');
      if (!o || !o.conclusion) throw new Error('bad summary');
      var arr = function (a) { return Array.isArray(a) ? a.map(function (x) { return clip(x, 80); }).filter(Boolean).slice(0, 4) : []; };
      return { titleZh: clip(o.titleZh || m.short, 14), titleEn: clip(String(o.titleEn || m.en || 'Round Table').replace(/[^\x20-\x7E&]/g, '').trim() || 'Round Table', 40), conclusion: clip(o.conclusion, 320), consensus: arr(o.consensus), open: arr(o.open), todos: arr(o.todos) };
    });
  }
  function archive() {
    if (E.archiving || !M) return;
    E.archiving = true; clearTimeout(E.gapT); stopVoice(); stopClock();
    var m = M, t0 = Date.now();
    var root = $('#rtroom');
    if (root) {
      root.classList.add('closing');
      var ov = document.createElement('div'); ov.className = 'rt-closing'; ov.id = 'rtclosing';
      ov.innerHTML = '<div class="in"><small>WARMTH ARCHIVE</small><b>NO.' + pad(m.no, 3) + '</b><p class="msg">正在整理會議成果…</p><span class="line"></span><em>SESSION ARCHIVED</em></div>';
      root.appendChild(ov);
      requestAnimationFrame(function () { requestAnimationFrame(function () { ov.classList.add('on'); }); });
    }
    var pre = m.demo ? Promise.resolve() : withTimeout(extract(true), 30000).catch(function () {});
    pre.then(function () { return summarize(m); }).then(function (s) { m.summary = s; m.summaryFailed = false; }, function () { m.summary = RT.fallbackSummary(m); m.summaryFailed = true; }).then(function () {
      m.status = 'archived'; m.endedAt = Date.now(); m.ending = false;
      if (!m.en && m.summary) m.en = m.summary.titleEn;
      RT.saveNow(m);
      var wait = Math.max(0, (RT.calm() ? 300 : 1700) - (Date.now() - t0));
      setTimeout(function () {
        var ov2 = $('#rtclosing'); if (ov2) ov2.classList.add('done');
        setTimeout(function () {
          E.archiving = false;
          M = null; resetE();
          S.archiveId = m.id; S.archiveTab = 'conclusion';
          RT.go('archive');
        }, RT.calm() ? 200 : 900);
      }, wait);
    });
  }
  function resummarize(m) {
    RT.toast('正在重新整理結論…');
    summarize(m).then(function (s) { m.summary = s; m.summaryFailed = false; RT.saveNow(m); RT.render(true); RT.toast('結論已更新'); }, function (e) { var why = e && e.data && e.data.why ? clip(e.message, 40) : ''; RT.toast(why ? '還是沒有成功：' + why : '還是沒有成功，稍後再試'); });
  }

  // ---------- 畫面 ----------
  function roomCls() {
    var w = M.scene === 'rain' || (M.scene === 'ocean' && M.weather === 'rain');
    return 'rt-room rt-sc scene-' + M.scene + ' light-' + RT.lightOf(M) + (w ? ' weather-rain' : '') + ' v-' + E.view + (E.mode === 'replay' ? ' replay' : '') + (RT.seatOrder(M).length > 8 ? ' many' : '') +
      ((E.mode === 'replay' ? E.rpPaused : M.status === 'paused') ? ' is-paused' : '') + (D3.on ? ' d3' : D3.wait ? ' d3-wait' : '');
  }
  function roomHtml() {
    var vi = Math.max(0, VIEWS.map(function (v) { return v[0]; }).indexOf(E.view));
    var h = '<div class="' + roomCls() + '" id="rtroom">';
    h += '<div class="rt-room-bg">' + RT.sceneArt(M.scene) + '</div>';
    h += '<header class="rt-rhead"><button type="button" class="rt-back" data-a="r-leave" aria-label="' + (E.mode === 'replay' ? '返回檔案' : '返回大廳') + '">' + ic('back') + '</button>' +
      '<div class="rt-rtitle"><small>ROUND TABLE' + (E.mode === 'replay' ? ' · REPLAY' : '') + '</small><b>ROOM ' + pad(M.no, 3) + ' · ' + esc(M.short) + '</b></div>' +
      '<button type="button" class="rt-ic" data-a="sound" aria-label="聲音與動態">' + ic(P.amb ? 'sound' : 'mute') + '</button></header>';
    h += '<div class="rt-rstat" id="rtstat"></div>';
    h += '<nav class="rt-vtabs" role="tablist" aria-label="視圖" style="--vi:' + vi + '">' + VIEWS.map(function (v) { return '<button type="button" role="tab" data-a="r-view" data-v="' + v[0] + '" aria-selected="' + (E.view === v[0]) + '" aria-label="' + v[1] + ' ' + v[2] + '"><b>' + v[1] + '</b></button>'; }).join('') + '</nav>';
    G = RT.seatOrder(M).length > 8 ? GM : G0;
    var tb = { w: 390, h: STAGE_H, cx: TBL.cx, cy: TBL.cy, rx: TBL.rx, ry: TBL.ry, id: 'room' };
    var sh = seatsHtml();
    h += '<div class="rt-stage" id="rtstage">' + RT.tableSVG(Object.assign({ layer: 'floor' }, tb)) + RT.tableSVG(Object.assign({ layer: 'table', z: TBL.cy - 4 }, tb)) +
      '<div class="rt-seats" id="rtseats"><div class="rt-glintwrap" aria-hidden="true" style="z-index:' + (TBL.cy - 3) + ';clip-path:ellipse(' + TBL.rx + 'px ' + TBL.ry + 'px at ' + TBL.cx + 'px ' + TBL.cy + 'px)"><i class="rt-glint" id="rtglint"></i></div>' +
      sh.seats + '<div class="rt-snames" aria-hidden="true">' + sh.names + '</div></div></div>';
    h += '<div class="rt-pane" id="rtpane"></div>';
    h += '<div class="rt-dock" id="rtdock"></div>';
    return h + '</div>';
  }
  /** 座位沿著和桌面同扁度的橢圓排：主持人在後方正中、你在最前面；其他人依「視覺上的間距」平均分在兩側（前排頭像比較大，間距也跟著拉開） */
  function ringAngles(n, g) {
    if (n <= 1) return [-90];
    if (n === 2) return [-140, -40];   // 一對一：主持人和來賓在後方左右，和你排成三角形
    var rest = n - 1, right = Math.ceil(rest / 2), left = rest - right, N = 180, th = [], cum = [0], i;
    for (i = 0; i <= N; i++) th.push(-90 + 180 * i / N);
    for (i = 1; i <= N; i++) { var a = RT.seatXY(th[i - 1], g), b = RT.seatXY(th[i], g); cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y) / ((a.s + b.s) / 2)); }
    var U = cum[N];
    function at(u) { for (var j = 1; j <= N; j++) if (cum[j] >= u) { var t = (u - cum[j - 1]) / ((cum[j] - cum[j - 1]) || 1); return th[j - 1] + (th[j] - th[j - 1]) * t; } return 90; }
    var out = [-90];
    for (i = 1; i <= right; i++) out.push(at(U * i / (right + 1)));
    for (i = left; i >= 1; i--) out.push(180 - at(U * i / (left + 1)));
    return out;
  }
  function seatsHtml() {
    var ids = RT.seatOrder(M), ang = ringAngles(ids.length, G), seats = '', names = '';
    ids.forEach(function (id, i) { var s = seatHtml(mem(id), RT.seatXY(ang[i], G), id === M.hostId, false, i); seats += s[0]; names += s[1]; });
    var u = seatHtml({ id: 'user', name: '你' }, RT.seatXY(90, G), false, true, ids.length); seats += u[0]; names += u[1];
    return { seats: seats, names: names };
  }
  /** 一個座位＝按鈕（頭像、椅子、光圈）＋名牌；名牌放在桌子上面的另一層，坐在桌子後面的人名字也不會被桌面蓋住 */
  function seatHtml(x, p, host, you, i) {
    var front = Math.sin(p.deg * Math.PI / 180) > 0.42;   // 人多時只有前排固定顯示名字
    var cls = (host ? ' host' : '') + (you ? ' you' : '') + (front ? ' front' : ''), pos = '--x:' + p.x.toFixed(1) + ';--y:' + p.y.toFixed(1) + ';--s:' + p.s.toFixed(3) + ';';
    return ['<button type="button" class="rt-seat' + cls + '" data-a="r-seat" data-id="' + esc(x.id) + '" data-deg="' + p.deg.toFixed(1) + '" data-x="' + p.x.toFixed(1) + '" ' +
      'style="' + pos + '--bd:' + (-((i * 1.37) % 5)).toFixed(2) + 's;--kd:' + (-((i * 2.9) % 11) - 2).toFixed(2) + 's;z-index:' + (Math.round(p.y) + 1) + '" aria-label="' + esc(x.name) + (host ? '，主持人' : '') + (you ? '（你的座位，點一下舉手）' : '，點一下指定為下一位') + '">' +
      '<span class="rt-seat-in"><span class="chair" aria-hidden="true"></span><span class="floor" aria-hidden="true"></span><span class="halo"></span><span class="ring"></span>' +
      (you ? '<span class="rt-av seat youav"><i>' + esc(Array.from ? Array.from(x.name)[0] : x.name.charAt(0)) + '</i></span><span class="hand">' + ic('hand') + '</span>' : av(x, 'seat')) + '</span>' +
      '<span class="pin" aria-hidden="true">NEXT</span></button>',
      '<span class="rt-sname' + cls + '" data-id="' + esc(x.id) + '" style="' + pos + '"><span class="nm"><span class="t">' + esc(x.name) + '</span>' + (host ? '<em>主持</em>' : '') + '</span></span>'];
  }
  function arcFrames(fromDeg, toDeg, n) {
    var d = toDeg - fromDeg; while (d > 180) d -= 360; while (d < -180) d += 360;
    var fr = [];
    for (var i = 0; i <= n; i++) { var t = i / n, p = RT.seatXY(fromDeg + d * t, { cx: G.cx, cy: G.cy, rx: G.rx * (1.12 - 0.12 * t), ry: G.ry * (1.12 - 0.12 * t), smin: G.smin }); fr.push({ transform: 'translate3d(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px,0)', opacity: t < 0.35 ? t / 0.35 : 1 }); }
    return fr;
  }
  function seatIn(fresh) {
    if (D3.on && D3.ctl) return D3.ctl.enter(fresh);
    var seats = $$('.rt-seat', $('#rtseats')), names = $$('.rt-sname', $('#rtseats')), n = seats.length;
    if (RT.calm()) return Promise.resolve();
    if (!fresh) { seats.concat(names).forEach(function (el, i) { if (el.animate) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, delay: (i % n) * 35, easing: 'ease-out', fill: 'backwards' }); }); return Promise.resolve(); }
    seats.forEach(function (el, i) {
      var to = +el.getAttribute('data-deg'), fr = arcFrames(90, to, 10), o = { duration: 450, delay: 260 + i * 170, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' };
      if (el.animate) { el.animate(fr, o); if (names[i]) names[i].animate(fr, o); }
    });
    return new Promise(function (res) { setTimeout(res, 260 + n * 170 + 520); });
  }
  function current() {
    if ((E.phase === 'thinking' || E.phase === 'held') && pendingStep()) { var ps = pendingStep(); return { id: ps.id, kind: ps.kind, thinking: true }; }
    if (E.entry) return { id: E.entry.sp, kind: E.entry.kind, entry: E.entry };
    if (E.mode === 'replay') return null;   // 回放還沒開始：不要先露出最後一則（總結）
    var last = M.transcript[M.transcript.length - 1];
    return last ? { id: last.sp, kind: last.kind, entry: last } : null;
  }
  function upcoming() {
    if (E.mode === 'replay') { var e = M.transcript[E.ri]; return e ? e.sp : null; }
    if (E.pendingUser) return 'user';
    if (M.plan.stage === 'done' || E.archiving) return null;
    var ps = pendingStep(), s = ps ? planAfter(ps) : planNext(); return s ? s.id : null;
  }
  function paintSeats() {
    var box = $('#rtseats'); if (!box) return;
    var cur = current(), speaking = cur && (E.phase === 'speaking') ? cur.id : null, ps = pendingStep(), thinking = ps ? ps.id : null, nx = upcoming();
    var focusId = speaking || thinking, fx = null;
    $$('.rt-seat', box).forEach(function (el) { if (el.getAttribute('data-id') === focusId) fx = +el.getAttribute('data-x'); });
    $$('.rt-seat', box).forEach(function (el) {
      var id = el.getAttribute('data-id'), x = +el.getAttribute('data-x');
      el.classList.toggle('speaking', id === speaking);
      el.classList.toggle('thinking', id === thinking);
      el.classList.toggle('next', !!nx && id === nx && id !== focusId && E.phase !== 'seating');
      el.classList.toggle('pinned', M.nextId === id && id !== focusId);
      el.classList.toggle('listen', !!focusId && id !== focusId);
      el.classList.toggle('raised', id === 'user' && (E.hand || !!E.pendingUser));
      el.style.setProperty('--look', fx == null || id === focusId ? 0 : RT.clamp((fx - x) / 140, -1, 1).toFixed(2));
    });
    $$('.rt-sname', box).forEach(function (el) {
      var id = el.getAttribute('data-id');
      el.classList.toggle('speaking', id === speaking);
      el.classList.toggle('thinking', id === thinking);
      el.classList.toggle('pinned', M.nextId === id && id !== focusId);
    });
    var st = $('#rtstage'); if (st) st.classList.toggle('lit', !!speaking);
    // 說話的人在桌面上投下一小塊反光（往桌心收一點，只畫在桌面範圍內）
    var gl = $('#rtglint'), se = speaking ? $('.rt-seat[data-id="' + String(speaking).replace(/"/g, '') + '"]', box) : null;
    if (gl) {
      if (se) { var sx = parseFloat(se.style.getPropertyValue('--x')), sy = parseFloat(se.style.getPropertyValue('--y')); gl.style.transform = 'translate3d(' + (TBL.cx + (sx - TBL.cx) * 0.6).toFixed(1) + 'px,' + (TBL.cy + (sy - TBL.cy) * 0.55).toFixed(1) + 'px,0)'; }
      gl.classList.toggle('on', !!se);
    }
    d3Push();
  }
  function statusInfo() {
    if (E.mode === 'replay') return ['replay', E.rpPaused ? '回放暫停' : '回放中'];
    if (E.archiving) return ['ending', '封存中'];
    if (M.ending) return ['ending', '收尾中'];
    if (M.plan.stage === 'seating') return ['seating', '入座中'];
    if (M.plan.stage === 'done' && E.phase === 'speaking' && E.entry && E.entry.kind === 'close') return [M.status === 'paused' ? 'paused' : 'live', '總結中'];
    if (M.status === 'done' || M.plan.stage === 'done') return ['done', '討論完成'];
    if (M.status === 'paused') return ['paused', '暫停中'];
    return ['live', '討論中'];
  }
  function replayAt() { return E.ri ? M.transcript[E.ri - 1] || null : null; }
  function roundLabel() {
    if (E.mode === 'replay') { var e = replayAt(); return '第 ' + ((e && e.round) || 1) + ' / ' + (M.plan.round || M.rules.rounds) + ' 輪'; }
    var Pl = M.plan;
    if (Pl.stage === 'seating' || Pl.stage === 'open') return '開場';
    if (Pl.stage === 'done') return '總結';
    return '第 ' + Pl.round + ' / ' + M.rules.rounds + ' 輪';
  }
  function paintStatus() {
    var el = $('#rtstat'); if (!el) return;
    var si = statusInfo();
    el.innerHTML = '<span class="rt-live st-' + si[0] + '"><i></i><b>' + si[1] + '</b></span><span class="sep"></span><span>' + roundLabel() + '</span><span class="sep"></span><time id="rtclock">' + mmss(E.mode === 'replay' ? ((replayAt() || {}).at || 0) : elapsedNow()) + '</time>' +
      (M.demo ? '<button type="button" class="rt-demo-chip" data-a="r-demo" aria-label="示範模式說明"><span>示範模式</span></button>' : '');
  }
  function paintClock() { var c = $('#rtclock'); if (c && E.mode !== 'replay') c.textContent = mmss(elapsedNow()); }
  function kindLabel(k, id) { if (id === 'user') return '舉手發言'; if (id === M.hostId) return { open: '主持人 · 開場', guide: '主持人 · 引導', close: '主持人 · 總結', ack: '主持人' }[k] || '主持人'; return '與會者'; }
  function thinkText(step) { return { open: '正在準備開場', guide: '正在整理這一輪', close: '正在做最後的總結', ack: '正在回應你' }[step.kind] || '正在整理思緒'; }
  /** 準備中／已備好的狀態：暫停時改成靜止的說明，點點不再跳 */
  function waitState() {
    var s = pendingStep(); if (!s) return null;
    var paused = E.mode === 'live' && M.status !== 'live', held = !!E.held;
    if (held) return { st: '已準備好', text: '暫停中。' + nm(s.id) + '已經準備好了，按「繼續」就會開口。', still: true };
    if (paused) return { st: '暫停中', text: nm(s.id) + '還在準備；按「繼續」之後，準備好就會開口。', still: true };
    return { st: '準備中', text: thinkText(s), still: false };
  }
  function thinkHtml(cls) { var w = waitState(); return '<p class="rt-think' + (cls ? ' ' + cls : '') + (w.still ? ' still' : '') + '"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>' + esc(w.text) + '</p>'; }
  function sayHtml(entry) {
    var R = E.rev && E.rev.id === entry.id ? E.rev : null, parts = R ? R.parts : splitSentences(entry.text), n = R ? R.n : parts.length;
    return '<p class="rt-say" data-eid="' + esc(entry.id) + '">' + parts.map(function (s, i) { return '<span class="' + (i < n ? 'on' : '') + '">' + esc(s) + '</span>'; }).join('') + '</p>';
  }
  function speechCard() {
    if (E.phase === 'seating' || M.plan.stage === 'seating') {
      return '<div class="rt-speech seat-card"><small class="k">ENTERING THE ROOM</small><p class="rt-quiet">' + M.members.length + ' 位正沿著桌緣入座。<br>由<b>' + esc(nm(M.hostId)) + '</b>主持。</p></div>';
    }
    if (E.phase === 'replay-end') return '<div class="rt-speech done"><small class="k">END OF REPLAY</small><p class="rt-quiet">回放結束了。</p><div class="rt-sh-row"><button type="button" class="rt-btn" data-a="r-replay-again">從頭再放</button><button type="button" class="rt-btn p" data-a="r-leave">回到檔案</button></div></div>';
    if (E.phase === 'done' || (M.plan.stage === 'done' && !E.busy && E.mode === 'live')) {
      return '<div class="rt-speech done"><small class="k">DISCUSSION COMPLETE</small><p class="rt-quiet">' + (M.plan.round || M.rules.rounds) + ' 輪討論結束了，' + esc(nm(M.hostId)) + '也做了總結。<br>把這場會議封存成一份檔案吧。</p><button type="button" class="rt-cta sm" data-a="r-archive"><span>封存會議成果</span>' + ic('arrow') + '</button></div>';
    }
    if (E.phase === 'error' && E.err) {
      var es = E.err.step;
      return '<div class="rt-speech err"><div class="rt-sp-h">' + av(mem(es.id), 'sm') + '<b>' + esc(nm(es.id)) + '</b><span class="st">沒有說出口</span></div><p class="rt-quiet">這次發言沒有成功：' + esc(clip(E.err.msg, 96)) + '</p><div class="rt-sh-row"><button type="button" class="rt-btn" data-a="r-skip">跳過這位</button><button type="button" class="rt-btn p" data-a="r-retry">重試</button></div></div>';
    }
    if ((E.phase === 'thinking' || E.phase === 'held') && pendingStep()) {
      var s = pendingStep(), w = waitState();
      return '<div class="rt-speech think' + (w.still ? ' still' : '') + '"><div class="rt-sp-h">' + av(mem(s.id), 'sm') + '<b>' + esc(nm(s.id)) + '</b><em>' + kindLabel(s.kind, s.id) + '</em><span class="st">' + w.st + '</span></div>' + thinkHtml() + '</div>';
    }
    var cur = current();
    if (!cur || !cur.entry) {
      var nx = upcoming();
      if (E.mode === 'replay') return '<div class="rt-speech idle"><small class="k">REPLAY</small><p class="rt-quiet">回放即將開始。' + esc(nm(nx || M.hostId)) + '會先開場。</p></div>';
      return '<div class="rt-speech idle"><small class="k">THE ROOM IS QUIET</small><p class="rt-quiet">' + (M.status === 'paused' ? '會議暫停中。按「繼續」，' + esc(nm(nx || M.hostId)) + '就會開場。' : '桌邊很安靜。' + esc(nm(nx || M.hostId)) + '準備開場。') + '</p></div>';
    }
    var e = cur.entry, sp = E.phase === 'speaking', who = e.sp === 'user' ? '你' : nm(e.sp);
    return '<div class="rt-speech say' + (sp ? ' live' : '') + (e.sp === 'user' ? ' me' : '') + '"><div class="rt-sp-h">' + (e.sp === 'user' ? '<span class="rt-av sm youav"><i>你</i></span>' : av(mem(e.sp), 'sm')) + '<b title="' + esc(who) + '">' + esc(who) + '</b><em>' + kindLabel(e.kind, e.sp) + '</em><span class="st">' + (sp ? '<i class="eq" aria-hidden="true"><i></i><i></i><i></i></i>發言中' : M.status === 'paused' ? '已暫停' : E.phase === 'wait' ? '等你按下一位' : '剛說完') + '</span></div>' +
      sayHtml(e) + '<div class="rt-sp-f"><span>ROUND ' + pad(e.round) + '</span><time>' + mmss(e.at) + '</time></div></div>';
  }
  function nextRow() {
    if (E.mode === 'replay' || M.plan.stage === 'done' || E.archiving) return '';
    var nx = upcoming(), ids = RT.seatOrder(M), ps = pendingStep(), pin = M.nextId && (!ps || ps.id !== M.nextId) ? M.nextId : null;
    var who = function (id) { return id === 'user' ? '你' : nm(id); }, info;
    if (ps) info = (E.held ? '已備好：' : '準備中：') + esc(who(ps.id)) + (nx ? ' · 之後：' + esc(who(nx)) : '');
    else if (pin) info = '已指定：' + esc(who(pin));
    else info = nx ? '下一位：' + esc(who(nx)) : '';
    return '<div class="rt-upnext"><div class="rt-next-h"><span>指定下一位發言者</span><small>' + info + '</small></div><div class="rt-next-row">' + ids.map(function (id) {
      return '<button type="button" class="rt-nchip' + (id === nx ? ' up' : '') + (ps && id === ps.id ? ' now' : '') + '" data-a="r-designate" data-id="' + esc(id) + '" aria-pressed="' + (pin === id) + '">' + av(mem(id), 'xs') + '<span>' + esc(nm(id)) + '</span></button>';
    }).join('') + '</div></div>';
  }
  function earlierList() {
    var cur = E.phase === 'done' ? null : current(), list = M.transcript.filter(function (e) { return !cur || !cur.entry || e.id !== cur.entry.id; });
    if (E.mode === 'replay') list = M.transcript.slice(0, Math.max(0, E.ri - 1));
    list = list.slice(-8).reverse();
    if (!list.length) return '';
    return '<div class="rt-earlier"><div class="rt-sec-k"><span>稍早</span><small>EARLIER</small><button type="button" class="rt-link" data-a="r-view" data-v="transcript">全部逐字稿</button></div><ol>' + list.map(function (e) {
      return '<li><b>' + esc(e.sp === 'user' ? '你' : nm(e.sp)) + '</b><p>' + esc(e.text) + '</p></li>';
    }).join('') + '</ol></div>';
  }
  function focusHtml() {
    var cur = current(), id = cur ? cur.id : (upcoming() || M.hostId), x = id === 'user' ? { id: 'user', name: '你' } : mem(id), ids = RT.seatOrder(M), w = waitState();
    var body = '';
    if (w) body = thinkHtml();
    else if (cur && cur.entry) body = sayHtml(cur.entry);
    else body = '<p class="rt-quiet">' + (E.mode === 'replay' ? '回放即將開始。' : '還沒有人發言。') + '</p>';
    return '<div class="rt-focus' + (E.phase === 'speaking' ? ' live' : '') + (w && !w.still ? ' thinking' : '') + '"><div class="rt-focus-av">' + (id === 'user' ? '<span class="rt-av xl youav"><i>你</i></span>' : av(x, 'xl')) + '<span class="halo"></span></div>' +
      '<div class="rt-focus-nm"><b>' + esc(x.name) + '</b><small>' + (cur ? kindLabel(cur.kind, id) : id === M.hostId ? '主持人' : '與會者') + ' · ' + (E.phase === 'speaking' ? '發言中' : w ? w.st : M.status === 'paused' && E.mode === 'live' ? '暫停中' : '安靜') + '</small></div>' +
      '<div class="rt-focus-tx">' + body + '</div>' +
      '<div class="rt-focus-row">' + ids.map(function (i) { return '<span class="' + (i === id ? 'on' : '') + '">' + av(mem(i), 'xs') + '</span>'; }).join('') + '</div>' +
      (E.phase === 'error' || E.phase === 'done' || E.phase === 'replay-end' ? speechCard() : '') + '</div>';
  }
  function listenHtml() {
    var cur = current(), line = '', who = '', w = waitState();
    if (w) { who = nm(pendingStep().id); line = w.still ? w.text : thinkText(pendingStep()) + '…'; }
    else if (cur && cur.entry) {
      who = cur.id === 'user' ? '你' : nm(cur.id);
      var R = E.rev && E.rev.id === cur.entry.id ? E.rev : null, parts = R ? R.parts : splitSentences(cur.entry.text);
      line = parts[(R ? R.n : parts.length) - 1] || '';
    } else line = E.mode === 'replay' ? '回放即將開始。' : '安靜地聽。';
    var rounds = M.rules.rounds, r = M.plan.round || 0;
    if (E.mode === 'replay') { var ra = replayAt(); r = ra ? ra.round : 0; rounds = M.plan.round || rounds; }
    return '<div class="rt-listen' + (E.phase === 'speaking' ? ' live' : '') + (w && w.still ? ' still' : '') + '"><div class="rt-breath" aria-hidden="true"><i></i><i></i><i></i></div>' +
      '<small class="who">' + esc(who || ' ') + '</small><p class="line" id="rtline">' + esc(line) + '</p>' +
      '<div class="rt-rounds" aria-label="輪次">' + Array.apply(null, Array(rounds)).map(function (_, i) { return '<i class="' + (i + 1 < r ? 'done' : i + 1 === r ? 'on' : '') + '"></i>'; }).join('') + '</div>' +
      (E.phase === 'error' || E.phase === 'done' || E.phase === 'replay-end' ? speechCard() : '') + '</div>';
  }
  function paintPane(force) {
    var pane = $('#rtpane'); if (!pane) return;
    var v = E.view;
    if (v === 'atlas') {
      if (!E.atlas || force || !pane.querySelector('.rt-atlas')) {
        if (E.atlas) { E.atlas.destroy(); E.atlas = null; }
        pane.innerHTML = '<div class="rt-atlas-bar"><span><b>THOUGHT ATLAS</b> · <span id="rtacount"></span></span><span id="rtastate"></span></div><div class="rt-atlas-host" id="rtatlas"></div>';
        E.atlas = window.RTAtlas.create($('#rtatlas'), { topic: M.short || M.topic, calm: RT.calm(), onSelect: function (p) { if (p) RT.pointSheet(M, p, E.mode === 'replay'); }, onMove: function () { RT.saveSoon(M); } });
      }
      paintAtlas(); paintAtlasState();
      return;
    }
    if (E.atlas) { E.atlas.destroy(); E.atlas = null; }
    var sc = pane.querySelector('.rt-pscroll'), y = sc ? sc.scrollTop : 0, near = sc ? sc.scrollHeight - sc.scrollTop - sc.clientHeight < 80 : true;
    var h = '';
    if (v === 'table') h = '<div class="rt-pscroll">' + speechCard() + nextRow() + earlierList() + '</div>';
    else if (v === 'focus') h = '<div class="rt-pscroll">' + focusHtml() + '</div>';
    else if (v === 'listen') h = listenHtml();
    else {
      var list = E.mode === 'replay' ? M.transcript.slice(0, E.ri) : M.transcript, ws = waitState();
      h = '<div class="rt-pscroll tx">' + (list.length ? RT.transcriptHtml(M, list, false) : ws ? '' : RT.emptyTranscript(E.mode === 'replay' ? '回放開始後，發言會一則一則記在這裡。' : '')) +
        (ws ? '<p class="rt-think tx' + (ws.still ? ' still' : '') + '"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>' + esc(ws.still ? ws.text : nm(pendingStep().id) + thinkText(pendingStep())) + '</p>' : '') + '</div>';
    }
    pane.innerHTML = h;
    var s2 = pane.querySelector('.rt-pscroll');
    if (s2) { if (v === 'transcript' && near) s2.scrollTop = s2.scrollHeight; else if (v !== 'transcript') s2.scrollTop = v === 'table' && E.phase === 'thinking' ? 0 : y; }
    if (v === 'transcript' && E.entry) { var li = pane.querySelector('[data-eid="' + E.entry.id + '"]'); if (li) li.classList.add('now'); }
  }
  function paintSay() {
    if (!mounted || !E.rev) return;
    var R = E.rev;
    $$('.rt-say[data-eid="' + R.id + '"]').forEach(function (p) { var sp = p.children; for (var i = 0; i < sp.length; i++) sp[i].classList.toggle('on', i < R.n); });
    var ln = $('#rtline'); if (ln) { var t = R.parts[R.n - 1] || ''; if (ln.textContent !== t) { ln.classList.remove('in'); void ln.offsetWidth; ln.textContent = t; ln.classList.add('in'); } }
  }
  function paintDock() {
    var d = $('#rtdock'); if (!d) return;
    var rp = E.mode === 'replay', done = M.plan.stage === 'done' && E.mode === 'live', paused = rp ? E.rpPaused : M.status !== 'live';
    var dis = E.archiving || M.ending;
    var main = done ? '<button type="button" class="rt-dk main" data-a="r-archive"' + (E.archiving ? ' disabled' : '') + '><span class="c">' + ic('check') + '</span><span>封存</span></button>'
      : '<button type="button" class="rt-dk main' + (paused ? ' paused' : '') + '" data-a="r-pause"' + (dis || E.phase === 'replay-end' ? ' disabled' : '') + ' aria-label="' + (paused ? '繼續' : '暫停') + '"><span class="c">' + ic(paused ? 'play' : 'pause', paused ? 'fill' : '') + '</span><span>' + (paused ? '繼續' : '暫停') + '</span></button>';
    d.innerHTML =
      '<button type="button" class="rt-dk' + (E.hand || E.pendingUser ? ' on' : '') + '" data-a="r-hand"' + (rp || done || dis ? ' disabled' : '') + ' aria-pressed="' + !!(E.hand || E.pendingUser) + '">' + ic('hand') + '<span>舉手</span></button>' +
      '<button type="button" class="rt-dk" data-a="r-notes">' + ic('note') + '<span>筆記</span>' + (M.notes.length ? '<i class="badge">' + M.notes.length + '</i>' : '') + '</button>' +
      main +
      '<button type="button" class="rt-dk" data-a="r-next"' + (done || dis || E.phase === 'thinking' || E.phase === 'replay-end' ? ' disabled' : '') + '>' + ic('next') + '<span>' + (rp ? '下一則' : '下一位') + '</span></button>' +
      '<button type="button" class="rt-dk" data-a="r-end"' + (E.archiving ? ' disabled' : '') + '>' + ic(rp ? 'back' : 'end') + '<span>' + (rp ? '離開' : '結束') + '</span></button>';
  }
  function visiblePoints() {
    if (E.mode !== 'replay') return M.points;
    var seen = {}; M.transcript.slice(0, E.ri).forEach(function (e) { seen[e.id] = 1; });
    return M.points.filter(function (p) { return !p.from || seen[p.from]; });
  }
  function paintAtlas() {
    if (!mounted || !E.atlas) return;
    if (E.atlas.set(visiblePoints()) && E.mode !== 'replay') RT.saveSoon(M);
    var c = $('#rtacount'); if (c) c.textContent = visiblePoints().length + ' 個觀點';
  }
  function paintAtlasState() {
    var el = $('#rtastate'); if (!el || !M) return;
    el.innerHTML = M.demo ? '<i class="ok"></i>示範觀點' : E.extracting ? '<i class="busy"></i>整理觀點中' : E.exFail ? '<button type="button" class="rt-link" data-a="r-extract">整理失敗 · 重試</button>' : (M.ex || 0) < M.transcript.length && talkEntries().length ? '<button type="button" class="rt-link" data-a="r-extract">整理新的發言</button>' : '<i class="ok"></i>已是最新';
  }
  function paintAll() {
    if (!mounted || !M) return;
    var root = $('#rtroom'); if (root) root.className = roomCls() + (root.classList.contains('closing') ? ' closing' : '');
    paintStatus(); paintSeats(); paintPane(); paintDock();
  }

  // ---------- 抽屜：舉手、筆記、示範說明 ----------
  function handSheet() {
    E.hand = true; paintSeats(); paintDock();
    var cur = E.busy || E.held ? current() : null;
    RT.openSheet(RT.sheetHead('舉手發言', 'RAISE YOUR HAND') + '<div class="rt-sh-b"><p class="rt-sh-p sm">你的話會成為桌上的一則發言' + (M.demo ? '，主持人會接住它' : '，下一位會先回應你') + '。' + (cur && cur.id && cur.id !== 'user' ? '等' + esc(nm(cur.id)) + '說完，就輪到你。' : '') + '</p>' +
      '<textarea id="rt-say" class="rt-ta" rows="4" maxlength="300" placeholder="想說什麼？可以同意、反駁，或丟一個新的問題。">' + esc(E.draft || '') + '</textarea>' +
      '<div class="rt-sh-row"><button type="button" class="rt-btn" data-a="r-hand-down">放下手</button><button type="button" class="rt-btn p" data-a="r-say">' + ic('hand') + '發言</button></div></div>', 'compose', function () { var ta = $('#rt-say'); if (ta) E.draft = ta.value; if (!E.pendingUser) { E.hand = false; paintSeats(); paintDock(); } });
    setTimeout(function () { var ta = $('#rt-say'); if (ta) try { ta.focus(); } catch (e) { /* 略過 */ } }, 320);
  }
  function sendSay() {
    var ta = $('#rt-say'), t = ta ? ta.value.replace(/\s+/g, ' ').trim() : '';
    if (!t) { RT.toast('先寫下想說的話'); return; }
    E.draft = ''; E.pendingUser = t.slice(0, 300); E.hand = true;
    RT.closeSheet();
    if (!E.busy && E.phase !== 'thinking' && !E.held) { clearTimeout(E.gapT); if (E.phase === 'error') E.phase = 'idle'; insertUser(); return; }
    paintSeats(); paintDock(); if (E.view === 'table') paintPane();
    // 只有真的還要等一陣子才提示（這一段快說完時，你的話馬上就會上桌，不必再跳一句「等一下」）
    clearTimeout(E.queueT);
    E.queueT = setTimeout(function () {
      if (!E.pendingUser || !M) return;
      var c = current(), paused = M.status !== 'live';
      if (E.phase === 'speaking' && E.rev && E.rev.fin && !paused) return;
      RT.toast(paused ? '已排進發言，按「繼續」就會輪到你' : '已排進發言，等' + (c && c.id !== 'user' ? nm(c.id) : '這一位') + '說完就輪到你');
    }, 450);
  }
  function notesHtml() {
    return RT.sheetHead('筆記', 'NOTES · ' + M.notes.length) + '<div class="rt-sh-b"><textarea id="rt-note" class="rt-ta" rows="3" maxlength="500" placeholder="記下此刻的想法…">' + esc(E.noteDraft || '') + '</textarea>' +
      '<div class="rt-sh-row"><span class="rt-sh-hint">第 ' + Math.max(1, M.plan.round || 1) + ' 輪 · ' + mmss(elapsedNow()) + '</span><button type="button" class="rt-btn p" data-a="r-note-save">存下筆記</button></div>' +
      (M.notes.length ? '<ul class="rt-notelist">' + M.notes.slice().reverse().map(function (n) { return '<li><small>第 ' + n.round + ' 輪 · ' + mmss(n.at) + '</small><p>' + esc(n.text) + '</p><button type="button" class="rt-x" data-a="r-note-del" data-id="' + esc(n.id) + '" aria-label="刪除這則筆記">' + ic('x') + '</button></li>'; }).join('') + '</ul>' : '<p class="rt-soft sm">筆記只會存在這場會議裡，封存後也看得到。</p>') + '</div>';
  }
  function openNotes() { RT.openSheet(notesHtml(), 'notes glass', function () { var ta = $('#rt-note'); if (ta) E.noteDraft = ta.value; }); }
  function addNote(text) {
    if (!M || !text) return;
    M.notes.push({ id: RT.uid('n'), text: String(text).slice(0, 500), round: Math.max(1, M.plan.round || 1), at: E.mode === 'replay' ? ((M.transcript[Math.max(0, E.ri - 1)] || {}).at || 0) : elapsedNow() });
    RT.saveSoon(M); paintDock();
  }

  // ---------- 進出會議室 ----------
  function ambient() {
    if (!SND) return;
    if (mounted && P.amb && M) { if (SND.start(M.scene, M.weather)) SND.volume(P.ambVol); }
    else SND.stop();
  }
  function mount(v) {
    if (!M) { RT.go('roomEmpty'); return; }
    mounted = true;
    v.innerHTML = roomHtml();
    var root = $('#rtroom');
    if (!RT.calm()) { root.classList.add('entering'); setTimeout(function () { root.classList.remove('entering'); }, 820); }
    paintAll();
    var fresh = E.fresh; E.fresh = false;
    var d3p = d3Start(), mid = M.id;                      // 立體會議室：載好才入座（等太久就先用 2D）
    if (E.mode === 'replay') { d3p.then(function () { if (mounted && M && M.id === mid) seatIn(false); }); E.gapT = setTimeout(tick, 900); }
    else if (fresh) {
      E.phase = 'seating'; paintAll();
      startClock();
      d3p.then(function () { return mounted && M && M.id === mid ? seatIn(true) : null; }).then(function () {
        if (!M || !mounted) return;
        if (M.plan.stage === 'seating') { M.plan.stage = 'open'; M.plan.order = orderFor(1); RT.saveSoon(M); }
        // 入座完直接交給主持人準備開場，不閃過「桌邊很安靜」的中間畫面
        if (M.status === 'live' && E.phase === 'seating') { E.phase = 'idle'; tick(); }
        else { if (E.phase === 'seating') E.phase = 'idle'; paintAll(); }
      });
    } else {
      d3p.then(function () { if (mounted && M && M.id === mid) seatIn(false); });
      if (M.plan.stage === 'seating') { M.plan.stage = 'open'; M.plan.order = orderFor(1); }
      if (M.status === 'live') { startClock(); if (!E.busy && E.phase !== 'error') E.gapT = setTimeout(tick, 900); }
      if (M.status === 'done') E.phase = 'done';
      paintAll();
    }
    ambient();
  }
  function unmount() {
    if (!mounted) { d3Stop(); return; }
    mounted = false;
    d3Stop();
    clearTimeout(E.gapT); stopVoice();
    if (E.rev && !E.rev.fin) finishRev();
    if (E.atlas) { E.atlas.destroy(); E.atlas = null; }
    if (E.mode === 'live' && M && M.status === 'live') { M.status = 'paused'; stopClock(); RT.saveNow(M); RT.toast('會議已暫停，隨時可以回來繼續'); }
    else if (M && E.mode === 'live') { stopClock(); RT.saveNow(M); }
    if (E.mode === 'replay') { E.mode = 'live'; E.rpPaused = false; M = null; resetE(); }
    if (SND) SND.stop();
  }
  function open(m, o) {
    if (!M || M.id !== m.id || E.mode === 'replay') {
      if (M && E.mode === 'live' && M.status === 'live') { M.status = 'paused'; stopClock(); RT.saveNow(M); }
      M = m; resetE();
      if (!(o && o.fresh) && m.status === 'live') m.status = 'paused';   // 重新整理過的頁面：不自己接著講，等使用者按繼續
    }
    if (m.status === 'done') { E.phase = 'done'; }
    E.fresh = !!(o && o.fresh);
    if (E.fresh) M.status = 'live';
    S.view = 'room';
    RT.render();
  }
  function replay(m) {
    if (M && E.mode === 'live' && M.status === 'live') { M.status = 'paused'; stopClock(); RT.saveNow(M); }
    M = m; resetE(); E.mode = 'replay'; E.ri = 0; E.view = 'table';
    S.view = 'room'; RT.render();
  }
  function leaveRoom() {
    if (E.mode === 'replay') { var id = M.id; S.archiveId = id; RT.go('archive'); return; }
    RT.go('lobby');
  }

  // ---------- 點擊 ----------
  function click(a, b) {
    if (a.indexOf('r-') !== 0 && a !== 'tx-note') return false;
    if (!M && a !== 'r-leave') return true;
    var id = b.getAttribute('data-id');
    switch (a) {
      case 'r-leave': leaveRoom(); break;
      case 'r-view':
        E.view = b.getAttribute('data-v'); P.view = E.view; try { localStorage.setItem('warmth.roundtable.prefs', JSON.stringify(P)); } catch (e) { /* 略過 */ }
        var root = $('#rtroom'); if (root) { root.className = roomCls(); }
        $$('.rt-vtabs [role="tab"]').forEach(function (t, k) { var on = t.getAttribute('data-v') === E.view; t.setAttribute('aria-selected', String(on)); if (on) t.parentNode.style.setProperty('--vi', k); });
        var pane = $('#rtpane'); if (pane && !RT.calm()) { pane.classList.remove('swap'); void pane.offsetWidth; pane.classList.add('swap'); }
        if (D3.on && D3.ctl) D3.ctl.view(E.view);
        paintPane(true); break;
      case 'r-seat': case 'r-designate':
        if (E.mode === 'replay') break;
        if (id === 'user') { handSheet(); break; }
        if (M.plan.stage === 'done') break;
        var ps0 = pendingStep();
        if (ps0 && ps0.id === id && M.nextId !== id) { RT.toast(nm(id) + (E.held ? '已經準備好了，按「繼續」就會開口' : '正在準備，馬上就會開口')); break; }
        M.nextId = M.nextId === id ? null : id; RT.saveSoon(M);
        RT.toast(M.nextId ? '下一位：' + nm(id) : '取消指定，照順序發言');
        paintSeats(); if (E.view === 'table') paintPane(); break;
      case 'r-pause':
        if (E.mode === 'replay') { E.rpPaused = !E.rpPaused; if (E.rpPaused) { clearTimeout(E.gapT); stopVoice(); } else if (!E.busy) tick(); paintAll(); break; }
        if (M.status === 'live') pauseMeeting(); else { RT.unlockAudio(); resumeMeeting(); }
        break;
      case 'r-next':
        if (E.phase === 'thinking') { if (M.status !== 'live' && E.mode === 'live') resumeMeeting(); else RT.toast(nm(E.step.id) + '正在整理思緒'); break; }
        if (E.mode === 'replay') { E.rpPaused = false; if (E.phase === 'speaking') { E.skipGap = true; stopVoice(); finishRev(); } else { clearTimeout(E.gapT); if (!E.busy) tick(); } break; }
        if (E.phase === 'speaking') { E.skipGap = true; stopVoice(); finishRev(); if (M.status !== 'live') resumeMeeting(); break; }
        if (E.phase === 'error') { var st = E.err && E.err.step; E.phase = 'idle'; E.err = null; if (st) { if (M.status !== 'live') { M.status = 'live'; startClock(); } runStep(st); } break; }
        if (M.status !== 'live') { M.status = 'live'; startClock(); RT.saveSoon(M); }
        clearTimeout(E.gapT); if (!E.busy) tick(); break;
      case 'r-end': endFlow(); break;
      case 'r-end-yes': endYes(); break;
      case 'r-discard': var did = M.id; RT.closeSheet(); M.status = 'paused'; var mm = M; M = null; resetE(); mounted = false; d3Stop(); if (SND) SND.stop(); RT.store.del(did); void mm; RT.toast('已捨棄這場會議'); RT.go('lobby'); break;
      case 'r-archive': archive(); break;
      case 'r-hand': if (E.pendingUser) { E.pendingUser = null; E.hand = false; RT.toast('已放下手'); paintAll(); } else handSheet(); break;
      case 'r-hand-down': E.hand = false; E.pendingUser = null; E.draft = ''; RT.closeSheet(); paintAll(); break;
      case 'r-say': sendSay(); break;
      case 'r-notes': openNotes(); break;
      case 'r-note-save': var ta = $('#rt-note'), t = ta ? ta.value.trim() : ''; if (!t) { RT.toast('先寫下一點什麼'); break; } addNote(t); E.noteDraft = ''; RT.openSheet(notesHtml(), 'notes glass', function () { var t2 = $('#rt-note'); if (t2) E.noteDraft = t2.value; }); RT.toast('已存下筆記'); break;
      case 'r-note-del': M.notes = M.notes.filter(function (n) { return n.id !== id; }); RT.saveSoon(M); paintDock(); RT.openSheet(notesHtml(), 'notes glass'); break;
      case 'tx-note': var e = M.transcript.filter(function (x) { return x.id === b.getAttribute('data-eid'); })[0]; if (e) { addNote('「' + clip(e.text, 200) + '」— ' + (e.sp === 'user' ? '你' : nm(e.sp))); RT.toast('已摘入筆記'); } break;
      case 'r-retry': var rs = E.err && E.err.step; if (rs) { if (M.status !== 'live') { M.status = 'live'; startClock(); } runStep(rs); } break;
      case 'r-skip': var sk = E.err && E.err.step; E.err = null; E.phase = 'idle'; if (sk) { commitPlan(sk); RT.saveSoon(M); } paintAll(); if (M.status === 'live') E.gapT = setTimeout(tick, 400); break;
      case 'r-extract': extract(true); break;
      case 'r-replay-again': E.ri = 0; E.rpPaused = false; E.entry = null; E.phase = 'idle'; paintAll(); E.gapT = setTimeout(tick, 400); break;
      case 'r-demo': RT.demoSheet(); break;
      default: return false;
    }
    return true;
  }

  RT.Room = {
    mount: mount, unmount: unmount, open: open, replay: replay, click: click, archive: archive, resummarize: resummarize,
    meeting: function () { return E.mode === 'live' ? M : null; },
    pause: function (silent) { pauseMeeting(silent); },
    discard: function () { if (M) { M = null; resetE(); } },
    addNote: addNote,
    ambient: ambient, stopVoice: stopVoice,
    voiceVolume: function (v) { try { if (audioEl) audioEl.volume = v; } catch (e) { /* 略過 */ } },
    restyle: function () { var r = $('#rtroom'); if (r) r.className = roomCls(); if (D3.on && D3.ctl && M) D3.ctl.look({ light: RT.lightOf(M), weather: M.weather }); },
    set3d: set3d, is3d: function () { return !!D3.on; },
    calm: function () { if (D3.ctl) D3.ctl.calm(RT.calm()); },
    preload3d: function (scene) { if (d3Enabled()) d3Load().then(function (R3) { if (R3 && R3.supported && R3.preload) R3.preload(scene); }).catch(function () { /* 進會議室時再試 */ }); },
    atlasSelect: function (id) { if (E.atlas) E.atlas.select(id); },
    hidden: function () { if (mounted && M && E.mode === 'live' && M.status === 'live') pauseMeeting(true); stopVoice(); if (SND) SND.stop(); if (E.mode === 'replay') { E.rpPaused = true; clearTimeout(E.gapT); paintAll(); } },
    shown: function () { if (mounted) ambient(); },
    _debug: function () { return { M: M, E: E }; }
  };
})();
