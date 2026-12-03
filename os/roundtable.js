/* WARMTH OS · ROUND TABLE 圓桌會議（核心）
   大廳、建立會議（四步）、紀錄、收藏、會議成果檔案、各種抽屜；會議室與發言引擎在 roundtable-room.js。
   資料：localStorage「warmth.roundtable.meetings」（所有會議）、「.seq」（編號）、「.prefs」（聲音與動態）、「.saved」（收藏的觀點）。
   AI：POST /api/ai/design（目前的預設模型）；沒有設定 AI（/api/providers 的 active.provider 是 mock）時改用示範腳本，畫面上會標示。 */
(function () {
  'use strict';
  var W = window.WOS || null, D = window.RT_DATA, SND = window.RTSound;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function pad(n, l) { n = String(n); while (n.length < (l || 2)) n = '0' + n; return n; }
  function uid(p) { return (p || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function clip(s, n) { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function mmss(ms) { var s = Math.max(0, Math.floor((ms || 0) / 1000)), h = Math.floor(s / 3600); return (h ? pad(h) + ':' : '') + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60); }
  function dstr(ts, full) { var d = new Date(ts || Date.now()); return (full ? d.getFullYear() + '.' : '') + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) + (full ? ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) : ''); }
  var MQ_REDUCE = (function () { try { return matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) { return { matches: false }; } })();

  // ---------- 圖示（細線） ----------
  var IC = {
    back: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
    sound: '<path d="M4.5 9.5h3.2L12 6v12l-4.3-3.5H4.5z"/><path d="M15.5 9.2a3.6 3.6 0 0 1 0 5.6M18 6.8a7 7 0 0 1 0 10.4"/>',
    mute: '<path d="M4.5 9.5h3.2L12 6v12l-4.3-3.5H4.5z"/><path d="m16 9.5 5 5m0-5-5 5"/>',
    hand: '<path d="M8.2 12.6V6.8a1.4 1.4 0 0 1 2.8 0v4.6M11 11V5.4a1.4 1.4 0 0 1 2.8 0V11M13.8 11V6.6a1.4 1.4 0 0 1 2.8 0v7.2a6 6 0 0 1-6 6h-.6a5.4 5.4 0 0 1-4.6-2.6L3.9 14a1.3 1.3 0 0 1 2.2-1.4l2.1 2.6"/>',
    note: '<path d="M6.5 3.5h8l3.5 3.5v13.5h-11.5z"/><path d="M14 3.5V7.5h4M9.5 12h6M9.5 15.5h4.5"/>',
    pause: '<path d="M9.5 6.5v11M14.5 6.5v11"/>',
    play: '<path d="M8.5 6.2v11.6L18 12z"/>',
    next: '<path d="M6.5 6.5 13 12l-6.5 5.5zM16.5 6.5v11"/>',
    end: '<circle cx="12" cy="12" r="7.5"/><path d="M10 10h4v4h-4z"/>',
    plus: '<path d="M12 5.5v13M5.5 12h13"/>',
    x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    more: '<circle cx="5.5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
    arrow: '<path d="M4.5 12h15M14 6.5l5.5 5.5-5.5 5.5"/>',
    check: '<path d="M5.5 12.5 10 17l8.5-9.5"/>',
    star: '<path d="m12 4 2.4 5 5.4.7-4 3.7 1 5.4L12 16.2l-4.8 2.6 1-5.4-4-3.7 5.4-.7z"/>',
    dl: '<path d="M12 4.5v10.5M7.5 10.5 12 15l4.5-4.5M5.5 19.5h13"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V5.5a1 1 0 0 0-1-1h-9a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h3"/>',
    trash: '<path d="M5 7h14M10 7V5h4v2M7 7l.9 12.5h8.2L17 7"/>',
    replay: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v3.7h3.7"/>',
    branch: '<path d="M7 4.5v15M7 13c0-4.5 3.5-6.5 10-6.5M14 3.5l3 3-3 3"/>',
    atlas: '<circle cx="12" cy="12" r="2.2"/><circle cx="5" cy="6" r="1.6"/><circle cx="19" cy="7" r="1.6"/><circle cx="17" cy="18.5" r="1.6"/><circle cx="6" cy="17.5" r="1.6"/><path d="m6.3 7 4 3.6M17.6 8l-3.8 2.8M15.9 17.3l-2.4-3.6M7.3 16.6l3-3"/>',
    sparkle: '<path d="M12 4.5c.6 3.8 2.7 5.9 6.5 6.5-3.8.6-5.9 2.7-6.5 6.5-.6-3.8-2.7-5.9-6.5-6.5 3.8-.6 5.9-2.7 6.5-6.5z"/>'
  };
  function ic(n, cls) { return '<svg class="rt-i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (IC[n] || '') + '</svg>'; }

  // ---------- 儲存 ----------
  var K = { M: 'warmth.roundtable.meetings', SEQ: 'warmth.roundtable.seq', P: 'warmth.roundtable.prefs', SAVED: 'warmth.roundtable.saved', DRAFT: 'warmth.roundtable.draft' };
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast('裝置空間不夠，這次沒有存下來'); return false; } }
  var PREF_DEF = { amb: true, ambVol: 0.45, voiceVol: 0.9, duckOst: true, calm: false, view: 'table', d3: true };
  var P = Object.assign({}, PREF_DEF, lsGet(K.P, {}));
  function savePrefs() { lsSet(K.P, P); }
  var store = {
    list: function () { var a = lsGet(K.M, []); return Array.isArray(a) ? a : []; },
    get: function (id) { return store.list().filter(function (m) { return m.id === id; })[0] || null; },
    put: function (m) {
      m.updatedAt = Date.now();
      var a = store.list(), i = -1;
      a.forEach(function (x, j) { if (x.id === m.id) i = j; });
      if (i >= 0) a[i] = m; else a.unshift(m);
      if (a.length > 80) a = a.slice(0, 80);
      return lsSet(K.M, a);
    },
    del: function (id) {
      if (pendingSave && pendingSave.id === id) { clearTimeout(saveT); pendingSave = null; }   // 還沒寫入的存檔不要把刪掉的會議又寫回來
      lsSet(K.M, store.list().filter(function (m) { return m.id !== id; })); lsSet(K.SAVED, store.saved().filter(function (s) { return s.mid !== id; })); },
    nextNo: function () { var n = (+lsGet(K.SEQ, 0) || 0) + 1; lsSet(K.SEQ, n); return n; },
    saved: function () { var a = lsGet(K.SAVED, []); return Array.isArray(a) ? a : []; },
    setSaved: function (a) { lsSet(K.SAVED, a); }
  };
  var saveT = 0, pendingSave = null;
  function saveSoon(m) { pendingSave = m; clearTimeout(saveT); saveT = setTimeout(function () { if (pendingSave) store.put(pendingSave); pendingSave = null; }, 250); }
  function saveNow(m) { clearTimeout(saveT); pendingSave = null; store.put(m); }

  // ---------- 狀態 ----------
  var S = { view: 'lobby', chars: [], byId: {}, mock: true, live: false, loading: true, draft: null, step: 1, archiveId: null, archiveTab: 'conclusion', recFilter: 'all', insp: [] };
  function nick() { try { var T = window.top, s = T.YowenID && T.YowenID.session && T.YowenID.session(); return (s && (s.nick || s.name)) || '你'; } catch (e) { return '你'; } }
  function calm() { return !!P.calm || MQ_REDUCE.matches; }
  function applyCalm() { var r = $('#rt'); if (r) r.classList.toggle('rt-calm', calm()); }

  // ---------- 小工具 ----------
  var toastT = 0;
  function toast(t) { var el = $('#rttoast'); if (!el) return; el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('on'); }, 2600); }
  function toastHide() { var el = $('#rttoast'); if (el) el.classList.remove('on'); clearTimeout(toastT); }
  function charOf(id) { return S.byId[id] || null; }
  function avatarSrc(mem) { var c = mem && charOf(mem.id); return (c && c.avatar) || (mem && mem.avatar) || ''; }
  function av(mem, cls) {
    var src = avatarSrc(mem), nm = String(mem && mem.name || '?');
    return '<span class="rt-av' + (cls ? ' ' + cls : '') + '">' + (src ? '<img src="' + esc(src) + '" alt="" loading="lazy" draggable="false">' : '<i>' + esc(Array.from ? Array.from(nm)[0] : nm.charAt(0)) + '</i>') + '</span>';
  }
  function userMem() { return { id: 'user', name: '你', avatar: '' }; }
  function fmtOf(id) { return D.FORMATS.filter(function (f) { return f.id === id; })[0] || D.FORMATS[0]; }
  function sceneOf(id) { return D.SCENES.filter(function (s) { return s.id === id; })[0] || D.SCENES[0]; }
  function memOf(m, id) { if (id === 'user') return userMem(); return (m.members || []).filter(function (x) { return x.id === id; })[0] || null; }
  function nameOf(m, id) { var x = memOf(m, id); return x ? x.name : '來賓'; }
  function lightNow() { var h = new Date().getHours(); return h >= 5 && h < 10 ? 'dawn' : h >= 10 && h < 16 ? 'day' : h >= 16 && h < 19 ? 'dusk' : 'night'; }
  function lightOf(m) { return !m || !m.light || m.light === 'auto' ? lightNow() : m.light; }
  function dayIndex() { var d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); }
  function daily() { var i = ((dayIndex() % D.TOPICS.length) + D.TOPICS.length) % D.TOPICS.length; return { i: i, t: D.TOPICS[i] }; }
  function activeMeeting() { return store.list().filter(function (m) { return m.status === 'live' || m.status === 'paused' || m.status === 'done'; })[0] || null; }
  function shortTitle(topic) {
    var hit = D.TOPICS.filter(function (t) { return t.q === topic; })[0];
    if (hit) return hit.t;
    var s = String(topic || '').replace(/[「」『』“”"？?！!。．.，,、：:；;\s]/g, '');
    return s.length > 13 ? s.slice(0, 12) + '…' : s || '未命名的會議';
  }

  // ---------- 座位：主持人在後方正中，你坐在最前面，其他人沿著桌緣分兩側 ----------
  function seatAngles(n, withUser) {
    var out = [-90], rest = n - 1;
    if (withUser) {
      var right = Math.ceil(rest / 2), left = rest - right, i;
      for (i = 0; i < right; i++) out.push(-90 + 180 * (i + 1) / (right + 1));
      for (i = 0; i < left; i++) out.push(90 + 180 * (i + 1) / (left + 1));
      out.push(90);
    } else {
      for (var j = 0; j < rest; j++) out.push(-90 + 360 * (j + 1) / n);
    }
    return out;
  }
  function seatXY(deg, g) {
    var a = deg * Math.PI / 180, sn = Math.sin(a);
    return { x: g.cx + g.rx * Math.cos(a), y: g.cy + g.ry * sn, s: g.smin + (1 - g.smin) * (sn + 1) / 2, deg: deg };
  }
  /** 座位依序：主持人、右側（順時針）、左側；回傳成員 id 陣列（不含使用者） */
  function seatOrder(m) { var h = m.hostId, rest = m.members.map(function (x) { return x.id; }).filter(function (id) { return id !== h; }); return [h].concat(rest); }
  /** 沿著桌緣走一段弧線（入座 450ms） */
  function arcFrames(fromDeg, toDeg, g, n) {
    var d = toDeg - fromDeg; while (d > 180) d -= 360; while (d < -180) d += 360;
    var fr = [];
    for (var i = 0; i <= n; i++) { var t = i / n, p = seatXY(fromDeg + d * t, { cx: g.cx, cy: g.cy, rx: g.rx * (1.12 - 0.12 * t), ry: g.ry * (1.12 - 0.12 * t), smin: g.smin }); fr.push({ transform: 'translate3d(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px,0) translate(-50%,-50%) scale(' + p.s.toFixed(3) + ')', opacity: t < 0.35 ? t / 0.35 : 1 }); }
    return fr;
  }

  // ---------- 桌子（SVG）：給大廳主視覺、會議室、建立流程的小圓桌共用 ----------
  /** o.layer：'floor'＝只畫地面的環與陰影、'table'＝只畫桌子本體（會議室把兩層分開，後排座位就能坐在桌子後面）；o.z＝這層的 z-index */
  function tableSVG(o) {
    o = o || {}; var w = o.w || 390, h = o.h || 280, cx = o.cx || w / 2, cy = o.cy || h / 2, rx = o.rx || 118, ry = o.ry || 42, id = o.id || 't', L = o.layer || 'all';
    var floor = L !== 'table', top = L !== 'floor';
    return '<svg class="rt-table-svg' + (L !== 'all' ? ' l-' + L : '') + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true"' + (o.z != null ? ' style="z-index:' + o.z + '"' : '') + '>' +
      '<defs>' +
        (top ? '<linearGradient id="' + id + 'Top" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2B3A51"/><stop offset=".55" stop-color="#1E2A3B"/><stop offset="1" stop-color="#151E2B"/></linearGradient>' +
        '<linearGradient id="' + id + 'Edge" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#121A26"/><stop offset="1" stop-color="#0B1018"/></linearGradient>' +
        '<radialGradient id="' + id + 'Pool" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="#CBD6E4" stop-opacity=".26"/><stop offset=".6" stop-color="#A9BDD8" stop-opacity=".06"/><stop offset="1" stop-color="#A9BDD8" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="' + id + 'Orb" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#F1F0ED" stop-opacity=".95"/><stop offset=".25" stop-color="#CBD6E4" stop-opacity=".45"/><stop offset="1" stop-color="#A9BDD8" stop-opacity="0"/></radialGradient>' : '') +
        (floor ? '<radialGradient id="' + id + 'Shadow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#03060B" stop-opacity=".85"/><stop offset="1" stop-color="#03060B" stop-opacity="0"/></radialGradient>' : '') +
      '</defs>' +
      (floor ? '<g class="rt-floor">' + [1.55, 1.3, 1.08].map(function (f, i) { return '<ellipse cx="' + cx + '" cy="' + (cy + ry * 0.35) + '" rx="' + (rx * f).toFixed(1) + '" ry="' + (ry * f * 1.05).toFixed(1) + '" class="rt-fring r' + i + '"/>'; }).join('') + '</g>' +
      '<ellipse cx="' + cx + '" cy="' + (cy + ry * 0.62) + '" rx="' + (rx * 1.05).toFixed(1) + '" ry="' + (ry * 0.72).toFixed(1) + '" fill="url(#' + id + 'Shadow)"/>' : '') +
      (!top ? '</svg>' : '') +
      (top ? '<ellipse cx="' + cx + '" cy="' + (cy + 7) + '" rx="' + rx + '" ry="' + ry + '" fill="url(#' + id + 'Edge)"/>' +
      '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="url(#' + id + 'Top)" class="rt-ttop"/>' +
      '<ellipse cx="' + cx + '" cy="' + (cy - 2) + '" rx="' + (rx * 0.8).toFixed(1) + '" ry="' + (ry * 0.62).toFixed(1) + '" fill="url(#' + id + 'Pool)" class="rt-tpool"/>' +
      '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + (rx * 0.66).toFixed(1) + '" ry="' + (ry * 0.66).toFixed(1) + '" class="rt-tinlay"/>' +
      '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + (rx * 0.3).toFixed(1) + '" ry="' + (ry * 0.3).toFixed(1) + '" class="rt-tinlay in"/>' +
      '<path d="M' + (cx - rx) + ' ' + cy + 'A' + rx + ' ' + ry + ' 0 0 0 ' + (cx + rx) + ' ' + cy + '" class="rt-trim"/>' +
      '<path d="M' + (cx - rx) + ' ' + cy + 'A' + rx + ' ' + ry + ' 0 0 1 ' + (cx + rx) + ' ' + cy + '" class="rt-trim back"/>' +
      '<g class="rt-orb"><circle cx="' + cx + '" cy="' + (cy - 3) + '" r="2.6" fill="#F1F0ED" class="rt-orb-core"/></g>' +
      '</svg>' + fxSVG('rt-table-svg', w, h, cx, cy - 3, '<circle cx="' + cx + '" cy="' + (cy - 3) + '" r="' + (ry * 0.62).toFixed(1) + '" fill="url(#' + id + 'Orb)"/>', 'rt-orbfx', o.z) : '');
  }
  // 會動的光暈另外疊一張同 viewBox、同大小的 SVG，動畫加在這張 <svg> 本身（transform-origin 換算成百分比）。
  // SVG 裡面的元素做 transform 動畫，Chromium 每一格都要重排版面；整張 <svg> 做 transform/opacity 交給合成器。
  function fxSVG(cls, w, h, ox, oy, inner, fx, z) {
    return '<svg class="' + cls + ' ' + fx + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true" style="transform-origin:' + (100 * ox / w).toFixed(3) + '% ' + (100 * oy / h).toFixed(3) + '%' + (z != null ? ';z-index:' + z : '') + '">' + inner + '</svg>';
  }

  // ---------- 大廳主視覺：有空間感的圓桌（光從上方落下、八張玻璃座椅） ----------
  function heroSVG() {
    var cx = 178, cy = 150, rx = 104, ry = 31, g = { cx: cx, cy: cy + 4, rx: 140, ry: 48, smin: 0.66 }, halo = '';
    var seats = [-90, -38, -142, 6, 174, 52, 128, 90].map(function (d, i) { var p = seatXY(d, g); p.i = i; return p; });
    function chair(p) {
      var s = p.s, wv = 15 * s, hv = 25 * s, x = p.x - wv / 2, y = p.y - hv - 2 * s, lit = p.i === 1, occ = p.i !== 4 && p.i !== 7;
      return '<g class="rt-hchair' + (lit ? ' lit' : '') + '" style="opacity:' + (0.55 + 0.45 * (s - 0.66) / 0.34).toFixed(2) + '">' +
        (lit ? (halo = fxSVG('rt-hero-svg', 340, 270, p.x, y - 8 * s, '<g style="opacity:' + (0.55 + 0.45 * (s - 0.66) / 0.34).toFixed(2) + '"><ellipse cx="' + p.x.toFixed(1) + '" cy="' + (y - 8 * s).toFixed(1) + '" rx="' + (17 * s).toFixed(1) + '" ry="' + (17 * s).toFixed(1) + '" class="rt-hhalo"/></g>', 'rt-hhalofx'), '') : '') +
        '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + wv.toFixed(1) + '" height="' + hv.toFixed(1) + '" rx="' + (6 * s).toFixed(1) + '" class="rt-hseat"/>' +
        (occ ? '<circle cx="' + p.x.toFixed(1) + '" cy="' + (y - 8 * s).toFixed(1) + '" r="' + (5.2 * s).toFixed(1) + '" class="rt-hhead"/>' : '') + '</g>';
    }
    var back = seats.filter(function (p) { return p.deg < 0 || p.deg > 180 || p.deg === 174 || p.deg === 6; }).sort(function (a, b) { return a.y - b.y; });
    var front = seats.filter(function (p) { return back.indexOf(p) < 0; }).sort(function (a, b) { return a.y - b.y; });
    var body = '<svg class="rt-hero-svg" viewBox="0 0 340 270" aria-hidden="true">' +
      '<defs>' +
        '<linearGradient id="hBeam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CBD6E4" stop-opacity=".2"/><stop offset="1" stop-color="#CBD6E4" stop-opacity="0"/></linearGradient>' +
        '<linearGradient id="hTop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#31425B"/><stop offset=".6" stop-color="#1F2B3D"/><stop offset="1" stop-color="#172130"/></linearGradient>' +
        '<linearGradient id="hEdge" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#141C29"/><stop offset="1" stop-color="#0A0F17"/></linearGradient>' +
        '<radialGradient id="hPool" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="#E6EAF0" stop-opacity=".34"/><stop offset=".55" stop-color="#A9BDD8" stop-opacity=".08"/><stop offset="1" stop-color="#A9BDD8" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="hShadow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#02040A" stop-opacity=".9"/><stop offset="1" stop-color="#02040A" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="hOrb" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#F1F0ED"/><stop offset=".3" stop-color="#CBD6E4" stop-opacity=".5"/><stop offset="1" stop-color="#A9BDD8" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="hSeat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CBD6E4" stop-opacity=".22"/><stop offset="1" stop-color="#8D9FB7" stop-opacity=".04"/></linearGradient>' +
      '</defs>' +
      '<g class="rt-hfloor">' + [1.62, 1.36, 1.12].map(function (f, i) { return '<ellipse cx="' + cx + '" cy="' + (cy + 14) + '" rx="' + (rx * f + 20).toFixed(1) + '" ry="' + (ry * f * 1.5 + 8).toFixed(1) + '" class="rt-fring r' + i + '"/>'; }).join('') + '</g>' +
      '<path d="M' + (cx - 26) + ' 22 L' + (cx + 26) + ' 22 L' + (cx + 96) + ' ' + (cy - 4) + ' L' + (cx - 96) + ' ' + (cy - 4) + 'Z" fill="url(#hBeam)" class="rt-hbeam"/>' +
      '<ellipse cx="' + cx + '" cy="22" rx="46" ry="6" class="rt-hring-glow"/><ellipse cx="' + cx + '" cy="22" rx="46" ry="6" class="rt-hring"/>' +
      back.map(chair).join('') +
      '<ellipse cx="' + cx + '" cy="' + (cy + 26) + '" rx="' + (rx * 1.1) + '" ry="' + (ry * 0.9) + '" fill="url(#hShadow)"/>' +
      '<ellipse cx="' + cx + '" cy="' + (cy + 7) + '" rx="' + rx + '" ry="' + ry + '" fill="url(#hEdge)"/>' +
      '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="url(#hTop)"/>' +
      '<ellipse cx="' + cx + '" cy="' + (cy - 2) + '" rx="' + (rx * 0.8) + '" ry="' + (ry * 0.66) + '" fill="url(#hPool)"/>' +
      '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + (rx * 0.64) + '" ry="' + (ry * 0.64) + '" class="rt-tinlay"/>' +
      '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + (rx * 0.28) + '" ry="' + (ry * 0.28) + '" class="rt-tinlay in"/>' +
      '<path d="M' + (cx - rx) + ' ' + cy + 'A' + rx + ' ' + ry + ' 0 0 0 ' + (cx + rx) + ' ' + cy + '" class="rt-trim"/>' +
      '<path d="M' + (cx - rx) + ' ' + cy + 'A' + rx + ' ' + ry + ' 0 0 1 ' + (cx + rx) + ' ' + cy + '" class="rt-trim back"/>' +
      '<g class="rt-orb"><circle cx="' + cx + '" cy="' + (cy - 4) + '" r="2.4" fill="#F1F0ED" class="rt-orb-core"/></g>' +
      front.map(chair).join('') +
      '</svg>';
    return halo + body + fxSVG('rt-hero-svg', 340, 270, cx, cy - 4, '<circle cx="' + cx + '" cy="' + (cy - 4) + '" r="22" fill="url(#hOrb)"/>', 'rt-orbfx');
  }

  // ---------- 場景插畫（會議室背景、場景卡共用；viewBox 390×420） ----------
  function rnd(seed) { var x = seed % 2147483647; if (x <= 0) x += 2147483646; return function () { x = x * 16807 % 2147483647; return (x - 1) / 2147483646; }; }
  var sceneCache = {};
  function sceneArt(id) {
    if (sceneCache[id]) return sceneCache[id];
    var r = rnd(id === 'ocean' ? 7 : id === 'rain' ? 31 : 97), h = '';
    var sky = '<defs><linearGradient id="sk_' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--sky-top)"/><stop offset=".72" style="stop-color:var(--sky-hor)"/><stop offset="1" style="stop-color:var(--sky-low)"/></linearGradient>' +
      '<radialGradient id="gl_' + id + '" cx=".5" cy=".5" r=".5"><stop offset="0" style="stop-color:var(--glow)" stop-opacity=".55"/><stop offset="1" style="stop-color:var(--glow)" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="fade_' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#10151F" stop-opacity="0"/><stop offset="1" stop-color="#10151F"/></linearGradient></defs>';
    if (id === 'ocean') {
      h += sky + '<rect width="390" height="300" fill="url(#sk_ocean)"/>';
      var stars = ''; for (var si = 0; si < 40; si++) stars += '<circle cx="' + (r() * 390).toFixed(1) + '" cy="' + (60 + r() * 150).toFixed(1) + '" r="' + (0.4 + r() * 0.8).toFixed(2) + '" style="opacity:' + (0.25 + r() * 0.6).toFixed(2) + '"/>';
      h += '<g class="sc-stars">' + stars + '</g>';
      h += '<g class="sc-moon"><circle cx="302" cy="150" r="34" fill="url(#gl_ocean)"/><circle cx="302" cy="150" r="7.5"/></g>';
      h += '<ellipse cx="195" cy="262" rx="320" ry="40" fill="url(#gl_ocean)"/>';
      // 遠方城市
      var x = -10, city = '', wins = '';
      while (x < 400) {
        var bw = 10 + r() * 22, bh = 10 + r() * (x > 120 && x < 270 ? 46 : 28);
        city += '<rect x="' + x.toFixed(1) + '" y="' + (262 - bh).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '"/>';
        for (var wy = 262 - bh + 3; wy < 259; wy += 4.4) for (var wx = x + 2; wx < x + bw - 2; wx += 3.8) if (r() < 0.2) wins += '<rect x="' + wx.toFixed(1) + '" y="' + wy.toFixed(1) + '" width="1.7" height="2" style="opacity:' + (0.4 + r() * 0.6).toFixed(2) + '"/>';
        x += bw + r() * 3;
      }
      h += '<g class="sc-city">' + city + '</g><g class="sc-win">' + wins + '</g>';
      h += '<rect y="262" width="390" height="40" class="sc-sea"/>';
      var refl = ''; for (var i = 0; i < 16; i++) refl += '<rect x="' + (40 + r() * 300).toFixed(1) + '" y="' + (266 + r() * 30).toFixed(1) + '" width="' + (6 + r() * 30).toFixed(1) + '" height=".8" style="animation-delay:-' + (r() * 9).toFixed(1) + 's"/>';
      for (var mi = 0; mi < 9; mi++) refl += '<rect class="mr" x="' + (302 - 3 - mi * 0.8 - r() * 6).toFixed(1) + '" y="' + (265 + mi * 3.6).toFixed(1) + '" width="' + (6 + mi * 1.6 + r() * 6).toFixed(1) + '" height="1" style="animation-delay:-' + (r() * 9).toFixed(1) + 's"/>';
      h += '<g class="sc-refl">' + refl + '</g>';
      // 環形落地窗的窗框
      var mull = ''; [0, 44, 92, 146, 206, 272].forEach(function (d, k) { [-1, 1].forEach(function (sg) { if (!d && sg > 0) return; var X = 195 + sg * d; mull += '<path d="M' + X + ' ' + (44 + k * k * 2.2) + 'L' + (195 + sg * d * 1.06).toFixed(1) + ' 304"/>'; }); });
      h += '<g class="sc-mull">' + mull + '<path d="M-20 214 Q195 196 410 214" class="tr"/></g>';
      h += '<path d="M-30 92 Q195 6 420 92 L420 -10 L-30 -10Z" class="sc-ceil"/>';
      h += '<ellipse cx="195" cy="58" rx="118" ry="9" class="sc-ring-glow"/><ellipse cx="195" cy="58" rx="118" ry="9" class="sc-ring"/>';
      h += '<rect y="290" width="390" height="130" fill="url(#fade_ocean)"/>';
    } else if (id === 'rain') {
      h += sky + '<rect width="390" height="320" fill="url(#sk_rain)"/>';
      h += '<ellipse cx="195" cy="250" rx="280" ry="70" fill="url(#gl_rain)"/>';
      // 溫室裡的一盞暖燈
      h += '<defs><radialGradient id="lamp_rain" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#F1DDBA" stop-opacity=".5"/><stop offset=".35" stop-color="#E9CFA4" stop-opacity=".14"/><stop offset="1" stop-color="#E9CFA4" stop-opacity="0"/></radialGradient></defs>';
      h += '<ellipse cx="195" cy="168" rx="170" ry="120" fill="url(#lamp_rain)" class="sc-lamp"/><path d="M195 0 V146" class="sc-cord"/><path d="M184 146 Q195 136 206 146 L203 152 L187 152Z" class="sc-shade"/><circle cx="195" cy="154" r="3.2" class="sc-bulb"/>';
      // 玻璃穹頂的骨架
      var ribs = ''; for (var q = -4; q <= 4; q++) ribs += '<path d="M195 -40 Q' + (195 + q * 34) + ' 90 ' + (195 + q * 62) + ' 320"/>';
      [70, 150, 235].forEach(function (yy) { ribs += '<path d="M-20 ' + (yy + 30) + ' Q195 ' + (yy - 40) + ' 410 ' + (yy + 30) + '"/>'; });
      h += '<g class="sc-ribs">' + ribs + '</g>';
      // 玻璃上的水珠
      var drops = ''; for (var j = 0; j < 46; j++) { var rr = 0.8 + r() * 2.2; drops += '<circle cx="' + (r() * 390).toFixed(1) + '" cy="' + (r() * 300).toFixed(1) + '" r="' + rr.toFixed(1) + '"/>'; }
      h += '<g class="sc-drops">' + drops + '</g>';
      // 植物剪影
      function leaf(x0, y0, s, rot, cls) { return '<path class="' + cls + '" transform="translate(' + x0 + ' ' + y0 + ') rotate(' + rot + ') scale(' + s + ')" d="M0 0 C18 -26 52 -34 78 -18 C62 -4 40 10 0 0Z M8 -2 C26 -12 46 -16 70 -17"/>'; }
      var pl = '';
      [[-6, 250, 1.5, -40, 'lf a'], [-10, 300, 1.8, -12, 'lf b'], [10, 214, 1.1, -62, 'lf a'], [20, 330, 1.4, -30, 'lf c'], [396, 240, 1.5, 220, 'lf a'], [400, 300, 1.9, 192, 'lf b'], [380, 206, 1.1, 242, 'lf c'], [372, 340, 1.3, 205, 'lf a'], [60, 330, 0.9, -70, 'lf c'], [330, 338, 1, 250, 'lf b']].forEach(function (L) { pl += leaf(L[0], L[1], L[2], L[3], L[4]); });
      var vine = ''; [70, 128, 268, 320].forEach(function (vx, k) { var len = 60 + r() * 70; vine += '<path d="M' + vx + ' 0 q' + (r() * 10 - 5).toFixed(1) + ' ' + (len / 2).toFixed(0) + ' ' + (r() * 8 - 4).toFixed(1) + ' ' + len.toFixed(0) + '"/>'; for (var t = 12; t < len; t += 14) vine += '<ellipse cx="' + (vx + (t % 28 ? 4 : -4)) + '" cy="' + t + '" rx="4.2" ry="2" transform="rotate(' + (t % 28 ? 30 : -30) + ' ' + (vx + (t % 28 ? 4 : -4)) + ' ' + t + ')"/>'; });
      h += '<g class="sc-vine">' + vine + '</g><g class="sc-plants">' + pl + '</g>';
      h += '<rect y="300" width="390" height="120" fill="url(#fade_rain)"/>';
    } else {
      h += sky + '<rect width="390" height="360" fill="url(#sk_abyss)"/>';
      var rays = ''; [[120, -6, 40], [180, 4, 26], [250, -3, 34], [300, 8, 22]].forEach(function (R, k) { rays += '<path class="ray r' + k + '" d="M' + (R[0] - R[2] / 2) + ' -10 L' + (R[0] + R[2] / 2) + ' -10 L' + (R[0] + R[1] * 8 + R[2] * 1.6) + ' 330 L' + (R[0] + R[1] * 8 - R[2] * 1.6) + ' 330Z"/>'; });
      h += '<g class="sc-rays">' + rays + '</g>';
      var cau = ''; for (var c = 0; c < 7; c++) cau += '<ellipse cx="' + (40 + r() * 310).toFixed(0) + '" cy="' + (40 + r() * 200).toFixed(0) + '" rx="' + (30 + r() * 40).toFixed(0) + '" ry="' + (8 + r() * 10).toFixed(0) + '" style="animation-delay:-' + (r() * 14).toFixed(1) + 's"/>';
      h += '<g class="sc-caustic">' + cau + '</g>';
      function school(n, sc, y0) { var f = ''; for (var k = 0; k < n; k++) { var fx = r() * 90, fy = y0 + r() * 34 - 17, s2 = sc * (0.7 + r() * 0.5); f += '<path transform="translate(' + fx.toFixed(1) + ' ' + fy.toFixed(1) + ') scale(' + s2.toFixed(2) + ')" d="M0 0 C4 -3 10 -3 13 0 C10 3 4 3 0 0Z M13 0 L18 -3 L17 0 L18 3Z"/>'; } return f; }
      h += '<g class="sc-fish a">' + school(15, 0.9, 130) + '</g><g class="sc-fish b">' + school(9, 0.55, 86) + '</g>';
      var snow = ''; for (var s = 0; s < 34; s++) snow += '<circle cx="' + (r() * 390).toFixed(1) + '" cy="' + (r() * 340).toFixed(1) + '" r="' + (0.5 + r() * 1.1).toFixed(1) + '"/>';
      h += '<g class="sc-snow">' + snow + '</g>';
      h += '<path class="sc-bed" d="M-10 340 C40 300 70 318 110 306 C150 296 170 326 210 316 C250 306 280 290 320 304 C350 314 370 300 400 308 L400 420 L-10 420Z"/>';
      var kelp = ''; [[30, 70], [58, 50], [342, 80], [366, 56]].forEach(function (K2) { kelp += '<path d="M' + K2[0] + ' 330 C' + (K2[0] - 10) + ' ' + (330 - K2[1] / 2) + ' ' + (K2[0] + 10) + ' ' + (330 - K2[1] * 0.7) + ' ' + K2[0] + ' ' + (330 - K2[1]) + '"/>'; });
      h += '<g class="sc-kelp">' + kelp + '</g>';
      // 觀測窗：一扇很大的圓窗（上緣的弧、兩側的框、鉚釘）
      h += '<path class="sc-wall" d="M-60 -20 L450 -20 L450 250 L405 250 A210 210 0 0 0 -15 250 L-60 250Z"/>';
      h += '<path class="sc-port" d="M-15 430 L-15 250 A210 210 0 0 1 405 250 L405 430"/><path class="sc-port-in" d="M0 430 L0 250 A195 195 0 0 1 390 250 L390 430"/><path class="sc-port-out" d="M-30 430 L-30 250 A225 225 0 0 1 420 250 L420 430"/>';
      var riv = ''; for (var ri = 0; ri <= 12; ri++) { var ra = Math.PI + ri * Math.PI / 12; riv += '<circle cx="' + (195 + 210 * Math.cos(ra)).toFixed(1) + '" cy="' + (250 + 210 * Math.sin(ra)).toFixed(1) + '" r="2"/>'; }
      h += '<g class="sc-rivet">' + riv + '</g>';
      h += '<rect y="330" width="390" height="90" fill="url(#fade_abyss)"/>';
    }
    sceneCache[id] = '<svg class="rt-scene-svg" viewBox="0 0 390 420" preserveAspectRatio="xMidYMin slice" aria-hidden="true">' + h + '</svg>' + '<div class="rt-rainfall" aria-hidden="true"></div>';
    return sceneCache[id];
  }

  // ---------- 底部分頁 ----------
  function tabbar(cur) {
    var act = activeMeeting();
    // 辯論社併進圓桌會議：第五個分頁，點了走進 Debate.html（返回鍵回到這裡）
    var T = [['lobby', '大廳', 'LOBBY'], ['room', '會議室', 'ROOM'], ['records', '紀錄', 'RECORDS'], ['saved', '收藏', 'SAVED'], ['debate', '辯論社', 'DEBATE']];
    return '<nav class="rt-tabs" aria-label="圓桌分頁">' + T.map(function (t) {
      return '<button type="button" data-a="tab" data-v="' + t[0] + '"' + (cur === t[0] ? ' aria-current="page"' : '') + '><b>' + t[1] + '</b><small>' + t[2] + '</small>' + (t[0] === 'room' && act ? '<i class="rt-tab-live" aria-label="有進行中的會議"></i>' : '') + '</button>';
    }).join('') + '</nav>';
  }
  function topbar(backLabel, backAct, mid, right) {
    return '<header class="rt-top"><button type="button" class="rt-back" data-a="' + backAct + '" aria-label="' + esc(backLabel) + '">' + ic('back') + '</button>' + (mid || '<span class="rt-top-sp"></span>') + (right || '<span class="rt-top-gap"></span>') + '</header>';
  }
  function demoNote(cls) {
    return '<div class="rt-demo ' + (cls || '') + '" role="note"><i aria-hidden="true"></i><span><b>示範模式：還沒設定 AI</b>會議會照一段原創示範腳本（哲學沙龍）進行，角色用你邀請的真名字入座。</span>' + (S.live ? '<button type="button" data-a="go-ai">去設定</button>' : '') + '</div>';
  }
  /** 大廳用的一行小膠囊：不搶主視覺，點了看說明 */
  function demoPill() { return '<button type="button" class="rt-demo-pill" data-a="demo-info"><i aria-hidden="true"></i>示範模式<span>' + (S.live ? '設定 AI' : '了解更多') + '</span>' + ic('arrow') + '</button>'; }
  function demoSheet() {
    openSheet(sheetHead('示範模式', 'DEMO MODE') + '<div class="rt-sh-b"><p class="rt-sh-p">還沒有設定 AI，所以會議照一段原創的示範腳本進行：主題固定為「' + esc(D.DEMO.topic) + '」，形式是哲學沙龍；發言者是你邀請的角色，觀點圖與會議成果也都會完整生成。</p><p class="rt-sh-p sm">到「設定 → AI 與語音」接上自己的模型之後，就能自由出題、選擇形式，每位角色也會用自己的人設即時發言。</p>' +
      '<div class="rt-sh-row"><button type="button" class="rt-btn" data-a="sheet-close">知道了</button>' + (S.live ? '<button type="button" class="rt-btn p" data-a="go-ai">去設定 AI</button>' : '') + '</div></div>');
  }
  function emptyTranscript(msg) { return '<div class="rt-txempty"><small>TRANSCRIPT</small><p>' + esc(msg || '發言會一則一則記在這裡。') + '</p><i aria-hidden="true"></i></div>'; }

  // ---------- 大廳 ----------
  function lobbyHtml() {
    var d = daily(), t = d.t, act = activeMeeting(), recent = store.list().filter(function (m) { return m.status === 'archived'; }).slice(0, 3);
    var h = '<div class="rt-page rt-lobby rt-enter">' + '<div class="rt-scroll" id="rtscroll">';
    h += topbar('返回主畫面', 'exit', '<span class="rt-top-sp"></span>', '<button type="button" class="rt-ic" data-a="sound" aria-label="聲音與動態">' + ic(P.amb ? 'sound' : 'mute') + '</button>');
    h += '<section class="rt-hero">' +
      '<div class="rt-mast"><span>THE COLLECTIVE</span><span>VOL. 01 — CONVERSATIONS</span></div>' +
      '<div class="rt-hero-art">' + heroSVG() + '</div>' +
      '<h1 class="rt-title"><span>Round</span><span>Table.</span></h1>' +
      '<p class="rt-tag">讓不同的思想，<br>在同一張桌上相遇。</p>';
    if (act) {
      // 有進行中的會議：「回到會議」就是這一頁最重要的事，取代主按鈕的位置
      var st = act.status === 'done' ? '待封存' : '暫停中';
      h += '<button type="button" class="rt-resume" data-a="resume" data-id="' + esc(act.id) + '"><small>CONTINUE · 回到會議</small><b>ROOM ' + pad(act.no, 3) + ' · ' + esc(act.short) + '</b><span><i class="st-' + act.status + '"></i>' + st + ' · ' + (act.status === 'done' ? '討論完成' : '第 ' + Math.max(1, act.plan.round || 1) + ' / ' + act.rules.rounds + ' 輪') + ' · ' + mmss(act.elapsed) + '</span>' + ic('arrow') + '</button>' +
        '<div class="rt-hero-sub"><button type="button" class="rt-newlink" data-a="new">開啟一場新的會議' + ic('arrow') + '</button>' + (S.mock ? demoPill() : '') + '</div>';
    } else {
      h += '<button type="button" class="rt-cta" data-a="new"><span>開啟一場新的會議</span>' + ic('arrow') + '</button>' + (S.mock ? '<div class="rt-hero-sub">' + demoPill() + '</div>' : '');
    }
    h += '</section>';
    h += '<section class="rt-daily">' +
      '<div class="rt-daily-k"><span class="zh">今日靈感</span><span class="en">DAILY TOPIC · ' + t.c + '</span><b>' + pad(d.i + 1, 3) + '</b></div>' +
      '<blockquote>「' + esc(t.q) + '」</blockquote>' +
      '<div class="rt-daily-m"><span>' + esc(fmtOf(t.f).zh) + ' · 建議 ' + t.n + ' 人</span>' +
        (S.mock && t.q !== D.DEMO.topic ? '<button type="button" data-a="new" aria-label="示範模式下先聽一場固定主題的示範會議">先聽一場示範' + ic('arrow') + '</button>' : '<button type="button" data-a="daily">以此開會' + ic('arrow') + '</button>') + '</div>' +
      (S.mock && t.q !== D.DEMO.topic ? '<p class="rt-daily-note">設定 AI 之後，就能用今天的題目開會。</p>' : '') +
      '</section>';
    if (recent.length) {
      h += '<section class="rt-recent"><div class="rt-sec-k"><span>近期檔案</span><small>RECENT ARCHIVES</small></div><ol>' + recent.map(function (m) {
        return '<li><button type="button" data-a="open" data-id="' + esc(m.id) + '"><span class="no">NO.' + pad(m.no, 3) + '</span><span class="tt">' + esc((m.summary && m.summary.titleZh) || m.short) + '</span><span class="dt">' + dstr(m.endedAt || m.updatedAt) + '</span></button></li>';
      }).join('') + '</ol></section>';
    }
    h += '<footer class="rt-colophon"><span>WARMTH · ROUND TABLE</span><span>a quiet room for many minds</span></footer>';
    h += '</div>' + tabbar('lobby') + '</div>';
    return h;
  }

  // ---------- 建立會議（四步） ----------
  function newDraft(prefill) {
    var d = { topic: '', short: '', en: '', format: 'salon', members: [], hostId: null, scene: 'ocean', light: 'auto', weather: 'clear', amb: P.amb !== false,
      rules: { rounds: 3, length: 'medium', order: 'seat', pace: 'auto', speak: false }, parent: null };
    if (prefill) Object.keys(prefill).forEach(function (k) { if (k === 'rules') Object.assign(d.rules, prefill.rules); else d[k] = prefill[k]; });
    // 示範模式：主題與形式都跟著示範腳本（哲學沙龍），檔案才不會標錯形式
    if (S.mock) { d.topic = D.DEMO.topic; d.short = D.DEMO.short; d.en = D.DEMO.en; d.format = D.DEMO.format; d.rules.rounds = Math.min(3, d.rules.rounds); }
    d.userWeather = d.scene === 'ocean' ? d.weather : null;
    return d;
  }
  function shuffleInsp() {
    var idx = D.TOPICS.map(function (_, i) { return i; }), out = [];
    while (out.length < 3 && idx.length) out.push(idx.splice(Math.floor(Math.random() * idx.length), 1)[0]);
    S.insp = out;
  }
  var STEP_META = [null, ['TOPIC & FORMAT', '今天想討論什麼？'], ['INVITE · 2–12', '邀請誰入座？'], ['SCENE', '在哪裡開會？'], ['RULES', '今天的規則']];
  function createHtml() {
    var d = S.draft, st = S.step;
    var h = '<div class="rt-page rt-create rt-enter" data-step="' + st + '">';
    h += topbar(st > 1 ? '返回上一步' : '返回大廳', 'c-back', '<div class="rt-steps"><small>NEW SESSION</small><b>' + pad(st) + '<i> / 04</i></b></div>', '<button type="button" class="rt-txt" data-a="c-cancel">取消</button>');
    h += '<div class="rt-progress" aria-hidden="true">' + [1, 2, 3, 4].map(function (i) { return '<i class="' + (i < st ? 'done' : i === st ? 'on' : '') + '"></i>'; }).join('') + '</div>';
    h += '<div class="rt-scroll rt-cscroll" id="rtscroll"><div class="rt-step-h"><small>' + STEP_META[st][0] + '</small><h2>' + STEP_META[st][1] + '</h2></div>';
    if (st === 1) h += step1(d); else if (st === 2) h += step2(d); else if (st === 3) h += step3(d); else h += step4(d);
    h += '</div>';
    var ok = stepOk(st), note = st === 2 ? '已邀請 ' + d.members.length + ' 位' + (d.members.length < 2 ? ' · 至少 2 位' : '') : st === 1 ? (d.topic ? clip(d.topic, 16) : '寫下主題，或選一則靈感') : st === 3 ? sceneOf(d.scene).zh : (S.mock ? '示範模式' : fmtOf(d.format).zh + ' · ' + d.rules.rounds + ' 輪');
    h += '<footer class="rt-cfoot"><span class="rt-cfoot-note">' + esc(note) + '</span><button type="button" class="rt-next" data-a="c-next"' + (ok ? '' : ' disabled') + '>' + (st < 4 ? '繼續' : (S.mock ? '以示範模式開始' : '開始會議')) + ic('arrow') + '</button></footer>';
    return h + '</div>';
  }
  function stepOk(st) { var d = S.draft; if (st === 1) return !!d.topic.trim() && !!d.format; if (st === 2) return d.members.length >= 2 && d.members.length <= 12 && !!d.hostId; return true; }
  function step1(d) {
    var h = '';
    if (S.mock) {
      h += demoNote('inline') + '<div class="rt-topic locked"><span class="lbl">主題 TOPIC</span><p>' + esc(d.topic) + '</p><small>示範模式下主題固定。設定 AI 之後，就能自由出題。</small></div>';
      if (d.parent) h += '<p class="rt-branch-note">' + ic('branch') + '分支自 NO.' + pad(d.parent.no, 3) + '「' + esc(clip(d.parent.point, 24)) + '」</p>';
    }
    else {
      h += '<label class="rt-topic"><span class="lbl">主題 TOPIC</span><textarea id="rt-topic" rows="2" maxlength="80" placeholder="寫下一個想一起想清楚的問題">' + esc(d.topic) + '</textarea><span class="cnt"><b id="rt-topic-n">' + d.topic.length + '</b> / 80</span></label>';
      if (d.parent) h += '<p class="rt-branch-note">' + ic('branch') + '分支自 NO.' + pad(d.parent.no, 3) + '「' + esc(clip(d.parent.point, 24)) + '」</p>';
      if (!S.insp.length) shuffleInsp();
      h += '<div class="rt-insp"><div class="rt-insp-h"><span>靈感</span><button type="button" data-a="c-shuffle">換一組</button></div>' + S.insp.map(function (i) { var t = D.TOPICS[i]; return '<button type="button" class="rt-insp-q" data-a="c-insp" data-i="' + i + '"><small>' + t.c + '</small>' + esc(t.q) + '</button>'; }).join('') + '</div>';
    }
    h += '<div class="rt-sec-k"><span>形式</span><small>FORMAT' + (S.mock ? ' · 示範腳本是哲學沙龍' : '') + '</small></div><ol class="rt-formats' + (S.mock ? ' locked' : '') + '">' + D.FORMATS.map(function (f) {
      var off = S.mock && f.id !== D.DEMO.format;
      return '<li><button type="button" data-a="c-format" data-v="' + f.id + '" aria-pressed="' + (d.format === f.id) + '"' + (off ? ' disabled aria-disabled="true"' : '') + '><span class="no">' + f.no + '</span><span class="nm"><b>' + f.zh + '</b><em>' + f.en + '</em></span><span class="ds">' + f.desc + '</span><span class="pp">' + f.people + ' 人</span></button></li>';
    }).join('') + '</ol>' + (S.mock ? '<p class="rt-soft sm rt-fmt-note">設定 AI 之後，其他七種形式都能選。</p>' : '');
    return h;
  }
  var MINI = { cx: 195, cy: 92, rx: 132, ry: 54, smin: 0.72 };
  function miniTable(d, animId) {
    var ids = d.hostId ? [d.hostId].concat(d.members.filter(function (x) { return x !== d.hostId; })) : d.members.slice();
    var ang = seatAngles(Math.max(ids.length, 1), true);
    var h = '<div class="rt-mini" aria-hidden="true">' + tableSVG({ w: 390, h: 190, cx: 195, cy: 92, rx: 96, ry: 30, id: 'mini' });
    h += ids.map(function (id, i) {
      var c = charOf(id) || { id: id, name: '?' }, p = seatXY(ang[i], MINI);
      return '<span class="rt-mseat' + (id === d.hostId ? ' host' : '') + '" data-id="' + esc(id) + '" data-deg="' + p.deg + '" style="transform:translate3d(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px,0) translate(-50%,-50%) scale(' + p.s.toFixed(3) + ');z-index:' + Math.round(p.y) + '">' + av(c) + (id === d.hostId ? '<em>HOST</em>' : '') + '</span>';
    }).join('');
    var pu = seatXY(90, MINI);
    h += '<span class="rt-mseat you" style="transform:translate3d(' + pu.x + 'px,' + pu.y + 'px,0) translate(-50%,-50%);z-index:300"><span class="rt-av"><i>你</i></span></span>';
    return h + '</div>';
  }
  function step2(d) {
    var h = miniTable(d);
    h += '<p class="rt-count"><b>' + d.members.length + '</b> / 12 位已入座<span>建議 ' + fmtOf(d.format).people + ' 人</span></p>';
    if (!S.chars.length) h += '<div class="rt-blank sm"><p>桌邊還沒有人可以邀請</p><small>先建立幾位角色，再回來開會。</small>' + (S.live ? '<button type="button" class="rt-cta sm" data-a="go-create"><span>去建立角色</span>' + ic('arrow') + '</button>' : '') + '</div>';
    h += '<div class="rt-guests">' + S.chars.map(function (c) {
      var i = d.members.indexOf(c.id), on = i >= 0, dd = c.data || {};
      return '<button type="button" class="rt-guest" data-a="c-pick" data-id="' + esc(c.id) + '" aria-pressed="' + on + '">' + av(c, 'lg') + '<b>' + esc(c.name) + '</b><span>' + esc(clip(dd.occupation || dd.tagline || dd.relation || '', 14)) + '</span>' + (on ? '<i class="seatno">' + pad(i + 1) + '</i>' : '') + (c.id === d.hostId ? '<em class="hosttag">主持</em>' : '') + '</button>';
    }).join('') + '</div>';
    if (d.members.length) {
      h += '<div class="rt-sec-k"><span>主持人</span><small>HOST · 開場、引導、總結</small></div><div class="rt-chips">' + d.members.map(function (id) { var c = charOf(id) || { name: '?' }; return '<button type="button" class="rt-chip av" data-a="c-host" data-id="' + esc(id) + '" aria-pressed="' + (d.hostId === id) + '">' + av(c, 'xs') + esc(c.name) + '</button>'; }).join('') + '</div>';
    }
    return h;
  }
  function seg(act, cur, opts, extra) { return '<div class="rt-seg" role="radiogroup">' + opts.map(function (o) { return '<button type="button" role="radio" data-a="' + act + '" data-v="' + o[0] + '" aria-checked="' + (String(cur) === String(o[0])) + '"' + (o[2] ? ' disabled' : '') + '>' + o[1] + '</button>'; }).join('') + '</div>' + (extra || ''); }
  function sw(act, on, label) { return '<button type="button" role="switch" class="rt-sw" data-a="' + act + '" aria-checked="' + !!on + '" aria-label="' + esc(label) + '"><i></i></button>'; }
  function step3(d) {
    var lt = d.light === 'auto' ? lightNow() : d.light;
    var h = '<div class="rt-scenes">' + D.SCENES.map(function (s) {
      return '<button type="button" class="rt-scard" data-a="c-scene" data-v="' + s.id + '" aria-pressed="' + (d.scene === s.id) + '"><span class="art rt-sc scene-' + s.id + ' light-' + lt + (d.weather === 'rain' || s.id === 'rain' ? ' weather-rain' : '') + '">' + sceneArt(s.id) + '</span>' +
        '<span class="meta"><small>SCENE ' + s.no + '</small><b>' + s.zh + '</b><em>' + s.en + '</em><span>' + s.desc + '</span><i>' + s.fit + '</i></span>' + (d.scene === s.id ? '<span class="ok">' + ic('check') + '</span>' : '') + '</button>';
    }).join('') + '</div>';
    h += '<div class="rt-field"><div class="rt-sec-k"><span>光線</span><small>LIGHT' + (d.light === 'auto' ? ' · 現在是' + { dawn: '清晨', day: '午後', dusk: '黃昏', night: '夜晚' }[lt] : '') + '</small></div>' + seg('c-light', d.light, D.LIGHTS) + '</div>';
    h += '<div class="rt-field"><div class="rt-sec-k"><span>天氣</span><small>WEATHER' + (d.scene === 'abyss' ? ' · 海底沒有天氣' : d.scene === 'rain' ? ' · 溫室裡一直在下雨' : '') + '</small></div>' + seg('c-weather', d.scene === 'rain' ? 'rain' : d.weather, [['clear', '晴', d.scene !== 'ocean'], ['rain', '雨', d.scene !== 'ocean']]) + '</div>';
    h += '<div class="rt-field row"><div class="rt-sec-k"><span>環境音</span><small>AMBIENCE · 發言時自動降低</small></div>' + sw('c-amb', d.amb, '環境音') + '</div>';
    return h;
  }
  var LEN = [['short', '精簡', '2–3 句'], ['medium', '適中', '2–4 句'], ['long', '充分', '3–5 句']];
  function step4(d) {
    var R = d.rules, f = fmtOf(d.format), host = charOf(d.hostId) || { name: '?' };
    var h = '<div class="rt-field"><div class="rt-sec-k"><span>討論輪數</span><small>ROUNDS' + (S.mock ? ' · 示範腳本最多 3 輪' : '') + '</small></div>' + seg('c-rounds', R.rounds, [[2, '2 輪'], [3, '3 輪'], [4, '4 輪', S.mock], [5, '5 輪', S.mock]]) + '</div>';
    h += '<div class="rt-field"><div class="rt-sec-k"><span>每人發言長度</span><small>LENGTH' + (S.mock ? ' · 示範腳本長度固定' : '') + '</small></div>' + seg('c-len', R.length, LEN.map(function (l) { return [l[0], l[1] + '<small>' + l[2] + '</small>', S.mock]; })) + '</div>';
    h += '<div class="rt-field"><div class="rt-sec-k"><span>發言順序</span><small>ORDER · 隨時都能指定下一位</small></div>' + seg('c-order', R.order, [['seat', '依座位'], ['random', '每輪隨機']]) + '</div>';
    h += '<div class="rt-field"><div class="rt-sec-k"><span>節奏</span><small>PACE</small></div>' + seg('c-pace', R.pace, [['auto', '自動進行'], ['manual', '每次手動']]) + '</div>';
    h += '<div class="rt-field row"><div class="rt-sec-k"><span>朗讀發言</span><small>READ ALOUD · 有雲端聲音用角色的聲音</small></div>' + sw('c-speak', R.speak, '朗讀發言') + '</div>';
    var ids = [d.hostId].concat(d.members.filter(function (x) { return x !== d.hostId; }));
    h += '<section class="rt-invite"><div class="rt-invite-k"><span>INVITATION</span><span>ROOM ' + pad((+lsGet(K.SEQ, 0) || 0) + 1, 3) + '</span></div>' +
      '<p class="q">「' + esc(d.topic) + '」</p>' +
      '<p class="m">' + esc(f.zh) + ' · ' + esc(sceneOf(d.scene).zh) + ' · ' + R.rounds + ' 輪</p>' +
      '<div class="rt-invite-av">' + ids.map(function (id) { var c = charOf(id) || { name: '?' }; return av(c, 'sm' + (id === d.hostId ? ' host' : '')); }).join('') + '</div>' +
      '<p class="h">由<b>' + esc(host.name) + '</b>主持 · ' + ids.length + ' 位入座</p></section>';
    return h;
  }

  // ---------- 紀錄 ----------
  function statusZh(m) { return { live: '討論中', paused: '暫停中', done: '待封存', archived: '已封存' }[m.status] || ''; }
  function recRow(m) {
    var ids = seatOrder(m).slice(0, 4);
    return '<li class="rt-rec"><button type="button" class="rt-rec-main" data-a="open" data-id="' + esc(m.id) + '">' +
      '<span class="no">' + pad(m.no, 3) + '</span>' +
      '<span class="bd"><b>' + esc((m.summary && m.summary.titleZh) || m.short) + (m.fav ? ' <i class="fav" aria-label="已收藏">' + ic('star') + '</i>' : '') + '</b><span class="q">' + esc(m.topic) + '</span>' +
      '<span class="mt">' + dstr(m.createdAt) + ' · ' + esc(fmtOf(m.format).zh) + ' · ' + m.members.length + ' 位 · ' + (m.status === 'archived' ? (m.plan.round || m.rules.rounds) : (m.plan.round || 1) + '/' + m.rules.rounds) + ' 輪</span></span>' +
      '<span class="side"><span class="stack">' + ids.map(function (id) { return av(memOf(m, id), 'xs'); }).join('') + '</span><span class="st st-' + m.status + '">' + statusZh(m) + '</span></span></button>' +
      '<button type="button" class="rt-rec-more" data-a="rec-menu" data-id="' + esc(m.id) + '" aria-label="更多：' + esc(m.short) + '">' + ic('more') + '</button></li>';
  }
  function recordsHtml() {
    var all = store.list(), f = S.recFilter;
    var list = all.filter(function (m) { return f === 'all' ? true : f === 'live' ? m.status !== 'archived' : m.status === 'archived'; });
    var h = '<div class="rt-page rt-records rt-enter"><div class="rt-scroll" id="rtscroll">';
    h += topbar('返回大廳', 'tab-lobby', '<div class="rt-ptitle"><small>RECORDS</small><b>會議紀錄</b></div>');
    h += '<div class="rt-lede"><span class="big">' + pad(all.length, 2) + '</span><span>場會議<br><small>存在這台裝置</small></span></div>';
    h += '<div class="rt-filter" role="tablist">' + [['all', '全部'], ['live', '進行中'], ['archived', '已封存']].map(function (x) { var n = all.filter(function (m) { return x[0] === 'all' ? true : x[0] === 'live' ? m.status !== 'archived' : m.status === 'archived'; }).length; return '<button type="button" role="tab" data-a="rec-filter" data-v="' + x[0] + '" aria-selected="' + (f === x[0]) + '">' + x[1] + '<small>' + n + '</small></button>'; }).join('') + '</div>';
    if (!list.length) {
      var bl = !all.length ? ['還沒有任何會議紀錄', '每一場圓桌結束後，都會封存成一份檔案。'] : f === 'live' ? ['目前沒有進行中的會議', '開一場新的，或從「已封存」回顧過去的討論。'] : ['還沒有封存的會議', '會議結束後按「封存」，就會出現在這裡。'];
      h += '<div class="rt-blank"><p>' + bl[0] + '</p><small>' + bl[1] + '</small><button type="button" class="rt-cta sm" data-a="new"><span>開啟一場新的會議</span>' + ic('arrow') + '</button></div>';
    }
    else h += '<ol class="rt-index">' + list.map(recRow).join('') + '</ol>';
    h += '</div>' + tabbar('records') + '</div>';
    return h;
  }

  // ---------- 收藏 ----------
  function savedHtml() {
    var ms = store.list().filter(function (m) { return m.fav; }), ps = store.saved();
    var h = '<div class="rt-page rt-saved rt-enter"><div class="rt-scroll" id="rtscroll">';
    h += topbar('返回大廳', 'tab-lobby', '<div class="rt-ptitle"><small>SAVED</small><b>收藏</b></div>');
    h += '<div class="rt-sec-k"><span>收藏的會議</span><small>SESSIONS · ' + ms.length + '</small></div>';
    h += ms.length ? '<ol class="rt-index">' + ms.map(recRow).join('') + '</ol>' : '<p class="rt-soft">在會議成果檔案按 ☆，就會出現在這裡。</p>';
    h += '<div class="rt-sec-k"><span>收藏的觀點</span><small>THOUGHTS · ' + ps.length + '</small></div>';
    h += ps.length ? '<ul class="rt-thoughts">' + ps.map(function (s) {
      return '<li><button type="button" data-a="open-point" data-mid="' + esc(s.mid) + '" data-pid="' + esc(s.pid) + '"><span class="tp t-' + esc(s.type) + '">' + (window.RTAtlas ? RTAtlas.TYPE_ZH[s.type] || '' : '') + '</span><q>' + esc(s.text) + '</q><span class="by">— ' + esc(s.by) + ' · NO.' + pad(s.no, 3) + ' ' + esc(clip(s.topic, 14)) + '</span></button><button type="button" class="rt-x" data-a="unsave-point" data-pid="' + esc(s.pid) + '" aria-label="取消收藏">' + ic('x') + '</button></li>';
    }).join('') + '</ul>' : '<p class="rt-soft">在思想關聯圖點開一個觀點，按「收藏觀點」。</p>';
    h += '</div>' + tabbar('saved') + '</div>';
    return h;
  }

  // ---------- 會議成果 WARMTH ARCHIVE ----------
  function archiveHtml() {
    var m = store.get(S.archiveId);
    if (!m) { S.view = 'records'; return recordsHtml(); }
    var sm = m.summary || fallbackSummary(m), tab = S.archiveTab, ids = seatOrder(m);
    var talks = m.transcript.filter(function (e) { return e.kind !== 'system'; });
    var h = '<div class="rt-page rt-archive rt-enter"><div class="rt-scroll" id="rtscroll">';
    h += topbar('返回紀錄', 'tab-records', '<div class="rt-ptitle"><small>THE ARCHIVE</small><b>會議成果</b></div>', '<button type="button" class="rt-ic' + (m.fav ? ' on' : '') + '" data-a="a-fav" aria-pressed="' + !!m.fav + '" aria-label="' + (m.fav ? '取消收藏' : '收藏') + '">' + ic('star') + '</button>');
    h += '<section class="rt-cover scene-' + m.scene + '">' +
      '<div class="rt-cover-k"><span>WARMTH ARCHIVE</span><span>NO.' + pad(m.no, 3) + '</span></div>' +
      '<h2 class="rt-cover-en">' + esc(sm.titleEn || m.en || 'Session') + '</h2>' +
      '<p class="rt-cover-zh">' + esc(sm.titleZh || m.short) + '</p>' +
      '<p class="rt-cover-q">「' + esc(m.topic) + '」</p>' +
      '<p class="rt-cover-m">' + dstr(m.endedAt || m.updatedAt, true) + ' · ' + esc(fmtOf(m.format).zh) + ' · ' + esc(sceneOf(m.scene).zh) + (m.demo ? ' · 示範' : '') + '</p>' +
      '<div class="rt-cover-ring">' + ids.map(function (id, i) { var a = -90 + 360 * i / ids.length, x = 50 + 41 * Math.cos(a * Math.PI / 180), y = 50 + 41 * Math.sin(a * Math.PI / 180); return '<span style="left:' + x.toFixed(1) + '%;top:' + y.toFixed(1) + '%">' + av(memOf(m, id), 'xs' + (id === m.hostId ? ' host' : '')) + '</span>'; }).join('') + '<i></i></div>' +
      '<dl class="rt-stats"><div><dt>參與角色</dt><dd>' + pad(m.members.length) + '</dd></div><div><dt>討論輪次</dt><dd>' + pad(m.plan.round || 1) + '</dd></div><div><dt>核心觀點</dt><dd>' + pad(m.points.length) + '</dd></div></dl>' +
      '<div class="rt-concl"><small>核心結論 · CONCLUSION</small><p>' + esc(sm.conclusion) + '</p>' + (m.summaryFailed ? '<button type="button" class="rt-link" data-a="a-resum">重新生成結論</button>' : '') + '</div>' +
      '<div class="rt-stamp"><i></i><span>SESSION ARCHIVED · ' + mmss(m.elapsed) + '</span><i></i></div>' +
      '</section>';
    h += '<div class="rt-atabs" role="tablist">' + [['conclusion', '結論'], ['transcript', '完整紀錄'], ['atlas', '觀點地圖'], ['notes', '筆記']].map(function (t) { return '<button type="button" role="tab" data-a="a-tab" data-v="' + t[0] + '" aria-selected="' + (tab === t[0]) + '">' + t[1] + (t[0] === 'notes' && m.notes.length ? '<small>' + m.notes.length + '</small>' : '') + '</button>'; }).join('') + '</div>';
    h += '<div class="rt-apane" id="rtapane">';
    if (tab === 'conclusion') {
      h += listBlock('共識', 'CONSENSUS', sm.consensus) + listBlock('仍待討論', 'OPEN QUESTIONS', sm.open) + listBlock('下一步', 'NEXT STEPS', sm.todos);
      if (!((sm.consensus || []).length || (sm.open || []).length || (sm.todos || []).length)) h += '<p class="rt-soft">這場會議沒有整理出條列重點。</p>';
    } else if (tab === 'transcript') h += transcriptHtml(m, talks, true);
    else if (tab === 'atlas') h += '<div class="rt-atlas-host arch" id="rtatlas"></div><div class="rt-atlas-foot"><div class="rt-atlas-legend" aria-hidden="true"><span><i class="lg-s"></i>支持</span><span><i class="lg-e"></i>延伸</span><span><i class="lg-o"></i>待討論</span></div><span>左右拖曳・點節點看原話</span></div>';
    else h += m.notes.length ? '<ul class="rt-notelist">' + m.notes.map(function (n) { return '<li><small>第 ' + n.round + ' 輪 · ' + mmss(n.at) + '</small><p>' + esc(n.text) + '</p></li>'; }).join('') + '</ul>' : '<p class="rt-soft">這場會議沒有留下筆記。</p>';
    h += '</div>';
    h += '<div class="rt-actions">' +
      '<button type="button" data-a="a-md">' + ic('dl') + '<span>匯出 .md</span></button>' +
      '<button type="button" data-a="a-copy">' + ic('copy') + '<span>複製全文</span></button>' +
      '<button type="button" data-a="a-replay">' + ic('replay') + '<span>回放</span></button>' +
      '<button type="button" data-a="a-again">' + ic('plus') + '<span>同陣容再開</span></button>' +
      '<button type="button" data-a="a-del" class="bad">' + ic('trash') + '<span>刪除</span></button>' +
      '</div>';
    h += '<footer class="rt-colophon"><span>WARMTH ARCHIVE</span><span>kept quietly on this device</span></footer>';
    h += '</div></div>';
    return h;
  }
  function listBlock(zh, en, arr) {
    if (!arr || !arr.length) return '';
    return '<section class="rt-lblock"><div class="rt-sec-k"><span>' + zh + '</span><small>' + en + '</small></div><ol>' + arr.map(function (x, i) { return '<li><span>' + pad(i + 1) + '</span><p>' + esc(x) + '</p></li>'; }).join('') + '</ol></section>';
  }
  function kindZh(e) { return { open: '開場', guide: '引導', close: '總結', ack: '回應', user: '舉手發言' }[e.kind] || ''; }
  function transcriptHtml(m, list, archived) {
    if (!list.length) return emptyTranscript();
    var h = '<ol class="rt-tx">', lastR = -1;
    list.forEach(function (e) {
      if (e.round !== lastR) { lastR = e.round; h += '<li class="rt-tx-r"><span>ROUND ' + pad(e.round) + '</span><i></i></li>'; }
      var mem = memOf(m, e.sp) || { name: '?' }, isHost = e.sp === m.hostId;
      h += '<li class="rt-tx-e' + (e.sp === 'user' ? ' me' : '') + (isHost ? ' host' : '') + '" data-eid="' + esc(e.id) + '">' + av(mem, 'sm') + '<div class="bd"><div class="hd"><b>' + esc(mem.name) + '</b>' + (isHost ? '<em>主持</em>' : '') + (kindZh(e) && e.sp !== 'user' ? '<em class="k">' + kindZh(e) + '</em>' : '') + '<time>' + mmss(e.at) + '</time>' +
        (archived ? '' : '<button type="button" class="rt-tx-note" data-a="tx-note" data-eid="' + esc(e.id) + '" aria-label="把這段摘入筆記" title="摘入筆記">' + ic('note') + '</button>') + '</div><p>' + esc(e.text) + '</p></div></li>';
    });
    return h + '</ol>';
  }
  function fallbackSummary(m) {
    var pts = m.points.slice(0, 6);
    return { titleZh: m.short, titleEn: m.en || 'Round Table Session',
      conclusion: pts.length ? '這場會議圍繞「' + m.topic + '」展開，提出了 ' + m.points.length + ' 個觀點。其中最受關注的是：' + pts.slice(0, 3).map(function (p) { return '「' + p.text + '」'; }).join('、') + '。' : '這場會議圍繞「' + m.topic + '」進行了 ' + (m.plan.round || 1) + ' 輪討論。',
      consensus: m.points.filter(function (p) { return p.type === 'support'; }).slice(0, 3).map(function (p) { return p.text; }),
      open: m.points.filter(function (p) { return p.type === 'open'; }).slice(0, 3).map(function (p) { return p.text; }), todos: [] };
  }
  function toMarkdown(m) {
    var sm = m.summary || fallbackSummary(m), TZ = window.RTAtlas ? RTAtlas.TYPE_ZH : {};
    var L = ['# WARMTH ARCHIVE NO.' + pad(m.no, 3) + ' · ' + (sm.titleEn || ''), '', '> ' + m.topic, '',
      '- 標題：' + (sm.titleZh || m.short), '- 日期：' + dstr(m.endedAt || m.updatedAt, true), '- 形式：' + fmtOf(m.format).zh + '｜場景：' + sceneOf(m.scene).zh + (m.demo ? '｜示範模式' : ''),
      '- 主持人：' + nameOf(m, m.hostId), '- 參與角色（' + m.members.length + '）：' + m.members.map(function (x) { return x.name; }).join('、'),
      '- 討論輪次：' + (m.plan.round || 1) + '｜核心觀點：' + m.points.length + '｜時長：' + mmss(m.elapsed), '', '## 核心結論', '', sm.conclusion, ''];
    [['共識', sm.consensus], ['仍待討論', sm.open], ['下一步', sm.todos]].forEach(function (b) { if (b[1] && b[1].length) { L.push('## ' + b[0], ''); b[1].forEach(function (x) { L.push('- ' + x); }); L.push(''); } });
    if (m.points.length) {
      L.push('## 觀點地圖', '');
      var byId = {}; m.points.forEach(function (p) { byId[p.id] = p; });
      m.points.forEach(function (p) { var rel = (p.rel || []).filter(function (r) { return byId[r]; }).map(function (r) { return byId[r].text; }); L.push('- [' + (TZ[p.type] || p.type) + '] ' + p.text + '（' + nameOf(m, p.by) + '）' + (rel.length ? ' ← 相關：' + rel.join('；') : '')); });
      L.push('');
    }
    L.push('## 完整紀錄', '');
    var lr = -1;
    m.transcript.forEach(function (e) { if (e.round !== lr) { lr = e.round; L.push('### 第 ' + e.round + ' 輪', ''); } L.push('**' + nameOf(m, e.sp) + (e.sp === m.hostId ? '（主持人）' : '') + '**　' + mmss(e.at), '', e.text, ''); });
    if (m.notes.length) { L.push('## 筆記', ''); m.notes.forEach(function (n) { L.push('- 第 ' + n.round + ' 輪 ' + mmss(n.at) + '：' + n.text); }); L.push(''); }
    L.push('---', '餘溫 WARMTH · ROUND TABLE');
    return L.join('\n');
  }
  function copyText(t) {
    var ok = function () { toast('已複製'); }, fb = function () {
      try { var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); ok(); } catch (e) { toast('這個瀏覽器不能複製'); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, fb); else fb();
  }
  function download(name, text) {
    try {
      var b = new Blob([text], { type: 'text/markdown;charset=utf-8' }), u = URL.createObjectURL(b), a = document.createElement('a');
      a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 4000); toast('已匯出 ' + name);
    } catch (e) { toast('匯出失敗'); }
  }

  // ---------- 抽屜 ----------
  var sheetOnClose = null;
  function openSheet(html, cls, onClose) {
    var sh = $('#rtsheet');
    sh.innerHTML = '<div class="rt-dim" data-a="sheet-close"></div><div class="rt-sheet-card ' + (cls || '') + '" role="dialog" aria-modal="true">' + html + '</div>';
    sh.hidden = false; sheetOnClose = onClose || null;
    requestAnimationFrame(function () { requestAnimationFrame(function () { sh.classList.add('in'); }); });
    return sh;
  }
  function closeSheet() {
    var sh = $('#rtsheet'); if (sh.hidden) return;
    sh.classList.remove('in');
    var fn = sheetOnClose; sheetOnClose = null;
    setTimeout(function () { if (!sh.classList.contains('in')) { sh.hidden = true; sh.innerHTML = ''; } }, calm() ? 20 : 300);
    if (fn) try { fn(); } catch (e) { /* 略過 */ }
  }
  function sheetHead(zh, en) { return '<div class="rt-sh-h"><div><small>' + en + '</small><b>' + zh + '</b></div><button type="button" class="rt-x" data-a="sheet-close" aria-label="關閉">' + ic('x') + '</button></div>'; }
  function soundSheet() {
    var m = RT.Room && RT.Room.meeting && RT.Room.meeting();
    var h = sheetHead('聲音與動態', 'SOUND & MOTION') + '<div class="rt-sh-b">';
    h += '<div class="rt-srow"><div><b>環境音</b><small>' + (m ? sceneOf(m.scene).zh + '的聲音' : '會議室的雨聲與低頻氛圍') + '</small></div>' + sw('p-amb', P.amb, '環境音') + '</div>';
    h += '<label class="rt-range"><span>環境音音量</span><input type="range" min="0" max="100" value="' + Math.round(P.ambVol * 100) + '" data-in="ambVol"' + (P.amb ? '' : ' disabled') + '></label>';
    h += '<div class="rt-srow"><div><b>朗讀發言</b><small>' + (m ? '這場會議' : '新會議的預設在「規則」設定') + '</small></div>' + sw('p-speak', m ? m.rules.speak : false, '朗讀發言') + '</div>';
    h += '<label class="rt-range"><span>朗讀音量</span><input type="range" min="0" max="100" value="' + Math.round(P.voiceVol * 100) + '" data-in="voiceVol"' + (m && m.rules.speak ? '' : ' disabled') + '></label>';
    h += '<div class="rt-srow"><div><b>發言時降低 App 配樂</b><small>角色說話時，配樂與環境音自動壓低</small></div>' + sw('p-duck', P.duckOst, '發言時降低配樂') + '</div>';
    h += '<div class="rt-srow"><div><b>減少動態</b><small>關掉背景動畫、呼吸與入座動畫' + (MQ_REDUCE.matches ? '（系統已開啟）' : '') + '</small></div>' + sw('p-calm', calm(), '減少動態') + '</div>';
    h += '<div class="rt-srow"><div><b>立體會議室</b><small>' + (typeof window.WebGL2RenderingContext === 'undefined' ? '這個裝置不支援，會用平面畫面' : '圓桌與場景用 3D 呈現，關掉比較省電') + '</small></div>' + sw('p-d3', P.d3 !== false, '立體會議室') + '</div>';
    if (m && m.status !== 'archived') {
      h += '<div class="rt-sec-k"><span>場景光線</span><small>LIGHT</small></div>' + seg('p-light', m.light || 'auto', D.LIGHTS);
      if (m.scene === 'ocean') h += '<div class="rt-sec-k"><span>天氣</span><small>WEATHER</small></div>' + seg('p-weather', m.weather || 'clear', [['clear', '晴'], ['rain', '雨']]);
    }
    return h + '</div>';
  }
  function recMenu(id) {
    var m = store.get(id); if (!m) return;
    openSheet(sheetHead('NO.' + pad(m.no, 3) + ' · ' + clip(m.short, 12), 'SESSION') + '<div class="rt-sh-b"><div class="rt-menu">' +
      '<button type="button" data-a="open" data-id="' + esc(id) + '">' + ic('arrow') + (m.status === 'archived' ? '打開檔案' : '回到會議室') + '</button>' +
      '<button type="button" data-a="rec-fav" data-id="' + esc(id) + '">' + ic('star') + (m.fav ? '取消收藏' : '收藏') + '</button>' +
      (m.status === 'archived' ? '<button type="button" data-a="rec-md" data-id="' + esc(id) + '">' + ic('dl') + '匯出 Markdown</button>' : '') +
      '<button type="button" class="bad" data-a="rec-del" data-id="' + esc(id) + '">' + ic('trash') + '刪除這場會議</button>' +
      '</div></div>', 'menu');
  }
  function confirmDel(id, after) {
    var m = store.get(id); if (!m) return;
    openSheet(sheetHead('刪除這場會議？', 'DELETE') + '<div class="rt-sh-b"><p class="rt-sh-p">NO.' + pad(m.no, 3) + '「' + esc(clip(m.topic, 30)) + '」的逐字稿、觀點與筆記都會一起刪掉，不能復原。</p><div class="rt-sh-row"><button type="button" class="rt-btn" data-a="sheet-close">保留</button><button type="button" class="rt-btn bad" data-a="rec-del-yes" data-id="' + esc(id) + '" data-after="' + (after || '') + '">刪除</button></div></div>');
  }

  // ---------- 畫面切換 ----------
  var atlasCtl = null;
  function render(keepScroll) {
    var v = $('#rtview'), sc = $('#rtscroll'), y = keepScroll && sc ? sc.scrollTop : 0;
    if (atlasCtl) { atlasCtl.destroy(); atlasCtl = null; }
    if (S.view !== 'room' && RT.Room && RT.Room.unmount) RT.Room.unmount();
    var html;
    if (S.loading) html = '<div class="rt-page rt-loading"><span>ROUND TABLE</span></div>';
    else if (S.view === 'create') html = createHtml();
    else if (S.view === 'records') html = recordsHtml();
    else if (S.view === 'saved') html = savedHtml();
    else if (S.view === 'archive') html = archiveHtml();
    else if (S.view === 'room') { RT.Room.mount(v); return; }
    else if (S.view === 'roomEmpty') html = roomEmptyHtml();
    else html = lobbyHtml();
    v.innerHTML = html;
    if (keepScroll) { var s2 = $('#rtscroll'); if (s2) s2.scrollTop = y; $$('.rt-enter', v).forEach(function (e) { e.classList.remove('rt-enter'); }); }
    if (S.view === 'archive' && S.archiveTab === 'atlas') mountArchiveAtlas();
    if (S.view === 'create' && S.step === 1) { var ta = $('#rt-topic'); if (ta) { autosize(ta); if (!keepScroll && !S.draft.topic) setTimeout(function () { try { ta.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 500); } }
  }
  /** 主題欄位跟著內容長高（長主題不會被捲出框外） */
  function autosize(ta) { ta.style.height = 'auto'; ta.style.height = Math.max(ta.scrollHeight, 40) + 'px'; }
  function go(view, opts) {
    S.view = view;
    render(opts && opts.keep);
  }
  function roomEmptyHtml() {
    var paused = store.list().filter(function (m) { return m.status !== 'archived'; });
    var h = '<div class="rt-page rt-roomempty rt-enter"><div class="rt-scroll" id="rtscroll">';
    h += topbar('返回大廳', 'tab-lobby', '<div class="rt-ptitle"><small>ROOM</small><b>會議室</b></div>');
    h += '<div class="rt-emptyroom"><div class="rt-sc scene-ocean light-' + lightNow() + '">' + sceneArt('ocean') + '</div><div class="rt-emptytable">' + tableSVG({ w: 390, h: 170, cx: 195, cy: 84, rx: 112, ry: 36, id: 'empty' }) + '</div></div>';
    h += '<div class="rt-blank"><p>此刻沒有進行中的會議</p><small>桌子空著，燈還亮著。</small><button type="button" class="rt-cta sm" data-a="new"><span>開啟一場新的會議</span>' + ic('arrow') + '</button></div>';
    if (paused.length) h += '<div class="rt-sec-k"><span>未完成的會議</span><small>UNFINISHED</small></div><ol class="rt-index">' + paused.map(recRow).join('') + '</ol>';
    h += '</div>' + tabbar('room') + '</div>';
    return h;
  }
  function mountArchiveAtlas() {
    var m = store.get(S.archiveId), host = $('#rtatlas');
    if (!m || !host || !window.RTAtlas) return;
    atlasCtl = RTAtlas.create(host, { topic: m.short || m.topic, calm: calm(), embedded: true, onSelect: function (p) { if (p) pointSheet(m, p, true); }, onMove: function () { saveNow(m); } });
    if (atlasCtl.set(m.points)) saveNow(m);
  }
  function openMeeting(id) {
    var m = store.get(id); if (!m) { toast('找不到這場會議'); return; }
    closeSheet();
    if (m.status === 'archived') { S.archiveId = id; S.archiveTab = 'conclusion'; go('archive'); }
    else { RT.Room.open(m); }
  }

  // ---------- 觀點抽屜（關聯圖點節點） ----------
  function pointSheet(m, p, archived) {
    var TZ = RTAtlas.TYPE_ZH, byId = {}; m.points.forEach(function (x) { byId[x.id] = x; });
    var e = m.transcript.filter(function (x) { return x.id === p.from; })[0];
    var rel = (p.rel || []).filter(function (r) { return byId[r]; }).map(function (r) { return byId[r]; });
    var back = m.points.filter(function (x) { return (x.rel || []).indexOf(p.id) >= 0; });
    var saved = store.saved().some(function (s) { return s.pid === p.id; });
    var mem = memOf(m, p.by) || { name: p.byName || '與會者' };
    var h = sheetHead('觀點', 'THOUGHT') + '<div class="rt-sh-b rt-pt">';
    h += '<span class="tp t-' + esc(p.type) + '">' + (TZ[p.type] || '') + '</span><p class="rt-pt-text">' + esc(p.text) + '</p>';
    h += '<div class="rt-pt-by">' + av(mem, 'sm') + '<span><b>' + esc(mem.name) + '</b><small>第 ' + (p.round || 1) + ' 輪提出' + (p.by === m.hostId ? ' · 主持人' : '') + '</small></span></div>';
    if (p.quote || e) h += '<div class="rt-sec-k"><span>原話</span><small>IN THEIR WORDS</small></div><blockquote class="rt-pt-q">' + (e ? markQuote(e.text, p.quote) : esc(p.quote)) + '</blockquote>';
    if (rel.length) h += '<div class="rt-sec-k"><span>回應的觀點</span><small>RESPONDS TO</small></div>' + relList(m, rel);
    if (back.length) h += '<div class="rt-sec-k"><span>他人的回應</span><small>RESPONSES · ' + back.length + '</small></div>' + relList(m, back);
    if (!rel.length && !back.length) h += '<p class="rt-soft sm">' + (p.type === 'open' ? '這個問題還沒有人接住，可以拿它開一場分支會議。' : '還沒有人直接回應這個觀點。') + '</p>';
    h += '<div class="rt-sh-row three"><button type="button" class="rt-btn" data-a="pt-save" data-pid="' + esc(p.id) + '" aria-pressed="' + saved + '">' + ic('star') + (saved ? '已收藏' : '收藏觀點') + '</button>' +
      (archived ? '' : '<button type="button" class="rt-btn" data-a="pt-note" data-pid="' + esc(p.id) + '">' + ic('note') + '加入筆記</button>') +
      '<button type="button" class="rt-btn p" data-a="pt-branch" data-pid="' + esc(p.id) + '">' + ic('branch') + '以此開分支</button></div>';
    S.ptCtx = { mid: m.id, live: !archived };
    openSheet(h + '</div>', 'tall');
  }
  function markQuote(text, q) {
    var t = esc(text); q = String(q || '').trim();
    if (q && q.length >= 4 && text.indexOf(q) >= 0) return t.replace(esc(q), '<mark>' + esc(q) + '</mark>');
    return t;
  }
  function relList(m, arr) { return '<ul class="rt-rel">' + arr.map(function (x) { return '<li><button type="button" data-a="pt-goto" data-pid="' + esc(x.id) + '"><i class="t-' + esc(x.type) + '"></i><span>' + esc(x.text) + '</span><small>' + esc(nameOf(m, x.by)) + '</small></button></li>'; }).join('') + '</ul>'; }
  function meetingForPoint() { var c = S.ptCtx; if (!c) return null; if (c.live && RT.Room.meeting()) return RT.Room.meeting(); return store.get(c.mid); }

  // ---------- 動作 ----------
  function startDraft(prefill) { S.draft = newDraft(prefill); S.step = 1; shuffleInsp(); go('create'); }
  function readTopic() { var ta = $('#rt-topic'); if (ta && S.draft) { S.draft.topic = ta.value.replace(/\s+/g, ' ').trimStart().slice(0, 80); } }
  function pickMember(id) {
    var d = S.draft, i = d.members.indexOf(id), added = false;
    if (i >= 0) { d.members.splice(i, 1); if (d.hostId === id) d.hostId = d.members[0] || null; }
    else { if (d.members.length >= 12) { toast('最多 12 位'); return; } d.members.push(id); added = true; if (!d.hostId) d.hostId = id; }
    go('create', { keep: true });
    if (added && !calm()) {
      var el = $('.rt-mseat[data-id="' + id.replace(/"/g, '') + '"]');
      if (el && el.animate) { var to = +el.getAttribute('data-deg'); el.animate(arcFrames(90, to, MINI, 8), { duration: 450, easing: 'cubic-bezier(.22,1,.36,1)' }); }
    }
  }
  function startMeeting() {
    var d = S.draft, members = [d.hostId].concat(d.members.filter(function (x) { return x !== d.hostId; })).map(function (id) { return RT.snap(charOf(id)); }).filter(Boolean);
    if (members.length < 2) { toast('至少要 2 位'); return; }
    var no = store.nextNo();
    var m = { id: uid('rt_'), no: no, v: 1, createdAt: Date.now(), updatedAt: Date.now(), topic: d.topic.trim(), short: d.short || shortTitle(d.topic), en: d.en || '', format: d.format,
      scene: d.scene, light: d.light, weather: d.scene === 'rain' ? 'rain' : d.weather, amb: d.amb, rules: Object.assign({}, d.rules), hostId: d.hostId, members: members,
      demo: !!S.mock, status: 'live', plan: { stage: 'seating', round: 0, idx: 0, order: [], nextOrder: [] }, nextId: null, elapsed: 0,
      transcript: [], points: [], notes: [], summary: null, fav: false, parent: d.parent || null, endedAt: null, ex: 0 };
    if (S.mock) { m.topic = D.DEMO.topic; m.short = D.DEMO.short; m.en = D.DEMO.en; m.rules.rounds = Math.min(3, m.rules.rounds); }
    if (!m.en) { var hit = D.TOPICS.filter(function (t) { return t.q === m.topic; })[0]; if (hit) m.en = hit.en; }
    // 其他還開著的會議先暫停
    store.list().forEach(function (x) { if (x.status === 'live') { x.status = 'paused'; store.put(x); } });
    saveNow(m);
    P.amb = !!d.amb; savePrefs();
    S.draft = null;
    unlockAudio();
    RT.Room.open(m, { fresh: true });
  }
  var speechUnlocked = false;
  function unlockAudio() {
    try { var T = window.top; if (T && T.YWAudioUnlock) T.YWAudioUnlock(); } catch (e) { /* 略過 */ }
    try { if (SND) SND.unlock(); } catch (e) { /* 略過 */ }
    // iPhone：朗讀要先在一次點擊裡「說過一次」，之後自動朗讀才會出聲
    if (!speechUnlocked && 'speechSynthesis' in window) { speechUnlocked = true; try { var u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) { /* 略過 */ } }
  }
  function delMeeting(id, after) {
    var cur = RT.Room.meeting && RT.Room.meeting();
    if (cur && cur.id === id) RT.Room.discard();
    store.del(id); closeSheet(); toast('已刪除');
    if (after === 'records' || S.view === 'archive') go('records'); else render(true);
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-a]'); if (!b || b.disabled) return;
    var a = b.getAttribute('data-a'), v = b.getAttribute('data-v'), id = b.getAttribute('data-id');
    if (RT.Room && RT.Room.click && RT.Room.click(a, b, e)) return;
    switch (a) {
      case 'exit': if (W) W.back(); return;
      case 'sound': openSheet(soundSheet(), 'sound'); return;
      case 'sheet-close': closeSheet(); return;
      case 'go-ai': case 'go-create':
        // 打開別的 App 時這一頁還留在堆疊裡：先把會議停下來、朗讀與環境音關掉，才不會在別的畫面繼續說話
        closeSheet(); if (RT.Room && RT.Room.hidden) RT.Room.hidden(true);
        if (W && W.go) W.go(a === 'go-ai' ? 'AI.html' : 'Create.html', b); return;
      case 'demo-info': demoSheet(); return;
      case 'tab': closeSheet(); if (v === 'debate') { if (W && W.go) W.go('Debate.html'); else location.href = 'Debate.html'; return; } if (v === 'room') { var act = activeMeeting(); if (act) { unlockAudio(); RT.Room.open(act); } else go('roomEmpty'); } else go(v); return;
      case 'tab-lobby': go('lobby'); return;
      case 'tab-records': go('records'); return;
      case 'new': closeSheet(); startDraft(); return;
      case 'daily': var dt = daily().t; startDraft({ topic: dt.q, short: dt.t, en: dt.en, format: dt.f }); return;
      case 'resume': case 'open': unlockAudio(); openMeeting(id); return;
      // 建立流程
      case 'c-back': readTopic(); if (S.step > 1) { S.step--; go('create'); } else { S.draft = null; go('lobby'); } return;
      case 'c-cancel': S.draft = null; go('lobby'); return;
      case 'c-next': readTopic(); if (!stepOk(S.step)) return; if (S.step < 4) { S.step++; go('create'); if (S.step >= 3 && RT.Room && RT.Room.preload3d) RT.Room.preload3d(S.draft.scene); } else startMeeting(); return;
      case 'c-shuffle': readTopic(); shuffleInsp(); go('create', { keep: true }); return;
      case 'c-insp': var t = D.TOPICS[+b.getAttribute('data-i')]; S.draft.topic = t.q; S.draft.short = t.t; S.draft.en = t.en; S.draft.format = t.f; go('create', { keep: true }); return;
      case 'c-format': readTopic(); S.draft.format = v; go('create', { keep: true }); return;
      case 'c-pick': pickMember(id); return;
      case 'c-host': S.draft.hostId = id; go('create', { keep: true }); return;
      // 雨日溫室一直在下雨、深海沒有天氣；切回靜海議事廳時還原使用者自己選的天氣（沒選過就是晴）
      case 'c-scene': S.draft.scene = v; S.draft.weather = v === 'rain' ? 'rain' : v === 'abyss' ? 'clear' : (S.draft.userWeather || 'clear'); go('create', { keep: true }); return;
      case 'c-light': S.draft.light = v; go('create', { keep: true }); return;
      case 'c-weather': S.draft.weather = v; S.draft.userWeather = v; go('create', { keep: true }); return;
      case 'c-amb': S.draft.amb = !S.draft.amb; go('create', { keep: true }); return;
      case 'c-rounds': S.draft.rules.rounds = +v; go('create', { keep: true }); return;
      case 'c-len': S.draft.rules.length = v; go('create', { keep: true }); return;
      case 'c-order': S.draft.rules.order = v; go('create', { keep: true }); return;
      case 'c-pace': S.draft.rules.pace = v; go('create', { keep: true }); return;
      case 'c-speak': S.draft.rules.speak = !S.draft.rules.speak; go('create', { keep: true }); return;
      // 紀錄
      case 'rec-filter': S.recFilter = v; go('records', { keep: true }); return;
      case 'rec-menu': recMenu(id); return;
      case 'rec-fav': var mf = store.get(id); if (mf) { mf.fav = !mf.fav; store.put(mf); toast(mf.fav ? '已收藏' : '已取消收藏'); } closeSheet(); render(true); return;
      case 'rec-md': var mm = store.get(id); if (mm) download('warmth-archive-' + pad(mm.no, 3) + '.md', toMarkdown(mm)); closeSheet(); return;
      case 'rec-del': confirmDel(id); return;
      case 'rec-del-yes': delMeeting(id, b.getAttribute('data-after')); return;
      case 'open-point': var mp = store.get(b.getAttribute('data-mid')); if (!mp) { toast('那場會議已經刪除了'); return; } var pp = mp.points.filter(function (x) { return x.id === b.getAttribute('data-pid'); })[0]; if (pp) pointSheet(mp, pp, mp.status === 'archived'); return;
      case 'unsave-point': store.setSaved(store.saved().filter(function (s) { return s.pid !== b.getAttribute('data-pid'); })); render(true); return;
      // 檔案
      case 'a-tab': S.archiveTab = v; go('archive', { keep: true }); var tb = $('.rt-atabs'), sc3 = $('#rtscroll'); if (tb && sc3 && sc3.scrollTop > tb.offsetTop) sc3.scrollTop = tb.offsetTop; return;
      case 'a-fav': var ma = store.get(S.archiveId); if (ma) { ma.fav = !ma.fav; store.put(ma); toast(ma.fav ? '已收藏這份檔案' : '已取消收藏'); render(true); } return;
      case 'a-md': var m1 = store.get(S.archiveId); if (m1) download('warmth-archive-' + pad(m1.no, 3) + '.md', toMarkdown(m1)); return;
      case 'a-copy': var m2 = store.get(S.archiveId); if (m2) copyText(toMarkdown(m2)); return;
      case 'a-replay': var m3 = store.get(S.archiveId); if (m3) { unlockAudio(); RT.Room.replay(m3); } return;
      case 'a-again': var m4 = store.get(S.archiveId); if (m4) { var ok = m4.members.map(function (x) { return x.id; }).filter(function (x) { return S.byId[x]; }); if (ok.length < 2) { toast('這些角色已經不在了'); return; } startDraft({ topic: S.mock ? '' : m4.topic, short: m4.short, en: m4.en, format: m4.format, members: ok, hostId: ok.indexOf(m4.hostId) >= 0 ? m4.hostId : ok[0], scene: m4.scene, light: m4.light, weather: m4.weather, rules: m4.rules }); } return;
      case 'a-del': confirmDel(S.archiveId, 'records'); return;
      case 'a-resum': var m5 = store.get(S.archiveId); if (m5) RT.Room.resummarize(m5); return;
      // 觀點
      case 'pt-goto': var mg = meetingForPoint(), pg = mg && mg.points.filter(function (x) { return x.id === b.getAttribute('data-pid'); })[0]; if (pg) { pointSheet(mg, pg, !S.ptCtx.live); if (atlasCtl) atlasCtl.select(pg.id); if (RT.Room.atlasSelect) RT.Room.atlasSelect(pg.id); } return;
      case 'pt-save': var ms = meetingForPoint(), ps = ms && ms.points.filter(function (x) { return x.id === b.getAttribute('data-pid'); })[0]; if (!ps) return;
        var sv = store.saved(), has = sv.some(function (s) { return s.pid === ps.id; });
        if (has) sv = sv.filter(function (s) { return s.pid !== ps.id; }); else sv.unshift({ pid: ps.id, mid: ms.id, no: ms.no, topic: ms.topic, text: ps.text, type: ps.type, by: nameOf(ms, ps.by), at: Date.now() });
        store.setSaved(sv); b.setAttribute('aria-pressed', String(!has)); b.innerHTML = ic('star') + (has ? '收藏觀點' : '已收藏'); toast(has ? '已取消收藏' : '已收藏到「收藏」'); return;
      case 'pt-note': var mn = meetingForPoint(), pn = mn && mn.points.filter(function (x) { return x.id === b.getAttribute('data-pid'); })[0]; if (pn && RT.Room.addNote) { RT.Room.addNote('「' + pn.text + '」— ' + nameOf(mn, pn.by)); toast('已加入筆記'); } return;
      case 'pt-branch': var mb = meetingForPoint(), pb = mb && mb.points.filter(function (x) { return x.id === b.getAttribute('data-pid'); })[0]; if (!pb) return;
        closeSheet();
        if (RT.Room.meeting() && RT.Room.meeting().status === 'live') RT.Room.pause(true);
        var okm = mb.members.map(function (x) { return x.id; }).filter(function (x) { return S.byId[x]; });
        startDraft({ topic: S.mock ? '' : pb.text, short: '', en: '', format: mb.format, members: okm, hostId: okm.indexOf(mb.hostId) >= 0 ? mb.hostId : (okm[0] || null), scene: mb.scene, light: mb.light, weather: mb.weather, rules: mb.rules, parent: { id: mb.id, no: mb.no, point: pb.text } });
        if (S.mock) toast('示範模式下分支會議也用示範主題');
        return;
      // 聲音
      case 'p-amb': P.amb = !P.amb; savePrefs(); if (RT.Room.ambient) RT.Room.ambient(); openSheet(soundSheet(), 'sound'); if (S.view === 'lobby') render(true); return;
      case 'p-speak': var mr = RT.Room.meeting(); if (mr) { mr.rules.speak = !mr.rules.speak; saveSoon(mr); if (!mr.rules.speak && RT.Room.stopVoice) RT.Room.stopVoice(); } else toast('朗讀在建立會議的「規則」設定'); openSheet(soundSheet(), 'sound'); return;
      case 'p-duck': P.duckOst = !P.duckOst; savePrefs(); openSheet(soundSheet(), 'sound'); return;
      case 'p-calm': P.calm = !calm(); if (MQ_REDUCE.matches && !P.calm) toast('系統的「減少動態」還開著'); savePrefs(); applyCalm(); if (RT.Room && RT.Room.calm) RT.Room.calm(); openSheet(soundSheet(), 'sound'); return;
      case 'p-d3': P.d3 = P.d3 === false; savePrefs(); if (RT.Room && RT.Room.set3d) RT.Room.set3d(P.d3); openSheet(soundSheet(), 'sound'); return;
      case 'p-light': var ml = RT.Room.meeting(); if (ml) { ml.light = v; saveSoon(ml); RT.Room.restyle(); } openSheet(soundSheet(), 'sound'); return;
      case 'p-weather': var mw = RT.Room.meeting(); if (mw) { mw.weather = v; saveSoon(mw); RT.Room.restyle(); RT.Room.ambient(); } openSheet(soundSheet(), 'sound'); return;
    }
  });
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'rt-topic') { readTopic(); autosize(t); var n = $('#rt-topic-n'); if (n) n.textContent = S.draft.topic.length; var nx = $('[data-a="c-next"]'); if (nx) nx.disabled = !stepOk(1); var nt = $('.rt-cfoot-note'); if (nt) nt.textContent = S.draft.topic ? clip(S.draft.topic, 16) : '寫下主題，或選一則靈感'; S.draft.short = ''; S.draft.en = ''; return; }
    var k = t.getAttribute && t.getAttribute('data-in');
    if (k === 'ambVol' || k === 'voiceVol') { P[k] = clamp(+t.value / 100, 0, 1); savePrefs(); if (k === 'ambVol' && SND) SND.volume(P.ambVol); if (k === 'voiceVol' && RT.Room.voiceVolume) RT.Room.voiceVolume(P.voiceVol); }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });
  document.addEventListener('wos:hidden', function () { if (RT.Room && RT.Room.hidden) RT.Room.hidden(); });
  document.addEventListener('wos:shown', function () { if (RT.Room && RT.Room.shown) RT.Room.shown(); });
  // 整個分頁被切到背景（換 App、鎖螢幕）也先暫停，回來時由使用者按「繼續」
  document.addEventListener('visibilitychange', function () { if (!RT.Room) return; if (document.hidden) { if (RT.Room.hidden) RT.Room.hidden(); } else if (RT.Room.shown) RT.Room.shown(); });
  try { MQ_REDUCE.addEventListener('change', function () { applyCalm(); if (RT.Room && RT.Room.calm) RT.Room.calm(); }); } catch (e) { /* 略過 */ }

  // ---------- 啟動 ----------
  function boot() {
    applyCalm();
    // 剛打開頁面時沒有任何會議在跑：存檔裡還寫著「討論中」的，改成暫停（大廳才不會顯示亮著的「討論中」）
    try { var ms = lsGet(K.M, []); if (Array.isArray(ms) && ms.some(function (m) { return m && m.status === 'live'; })) { ms.forEach(function (m) { if (m && m.status === 'live') m.status = 'paused'; }); lsSet(K.M, ms); } } catch (e) { /* 略過 */ }
    render();
    var api = function (p, o) { return W && W.api ? W.api(p, o) : Promise.reject(new Error('offline')); };
    Promise.all([api('/api/characters').catch(function () { return null; }), api('/api/providers').catch(function () { return null; })]).then(function (r) {
      S.live = !!(W && W.live && r[0]);
      var list = Array.isArray(r[0]) ? r[0] : null;
      S.chars = (list || D.GUESTS).filter(function (c) { return c && c.id && c.name; });
      S.byId = {}; S.chars.forEach(function (c) { S.byId[c.id] = c; });
      S.mock = !S.live || !r[1] || !r[1].active || r[1].active.provider === 'mock';
      S.loading = false;
      render();
    });
  }

  var RT = window.RT = {
    S: S, P: P, D: D, store: store, saveSoon: saveSoon, saveNow: saveNow, esc: esc, clip: clip, pad: pad, uid: uid, mmss: mmss, dstr: dstr, clamp: clamp,
    ic: ic, av: av, toast: toast, toastHide: toastHide, render: render, go: go, openSheet: openSheet, closeSheet: closeSheet, sheetHead: sheetHead, calm: calm, nick: nick, demoSheet: demoSheet, emptyTranscript: emptyTranscript,
    fmtOf: fmtOf, sceneOf: sceneOf, memOf: memOf, nameOf: nameOf, charOf: charOf, lightOf: lightOf, seatAngles: seatAngles, seatXY: seatXY, seatOrder: seatOrder, arcFrames: arcFrames,
    tableSVG: tableSVG, sceneArt: sceneArt, transcriptHtml: transcriptHtml, pointSheet: pointSheet, fallbackSummary: fallbackSummary, demoNote: demoNote, unlockAudio: unlockAudio,
    activeMeeting: activeMeeting, openMeeting: openMeeting, shortTitle: shortTitle, statusZh: statusZh, sw: sw, seg: seg,
    snap: function (c) {
      if (!c) return null;
      var d = c.data || {}, sp = d.speech || {}, a = c.avatar || '';
      return { id: c.id, name: c.name, avatar: /^data:/.test(a) && a.length > 24000 ? '' : a, occ: clip(d.occupation, 40), age: d.age || '', gender: d.gender || '',
        persona: clip(d.persona, 420), bg: clip(d.background, 260), notes: clip(sp.notes, 200), catch: (sp.catchphrases || []).slice(0, 4), length: sp.length || '',
        likes: (d.likes || []).slice(0, 5), tagline: clip(d.tagline, 40), guest: /^guest_/.test(c.id) };
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else setTimeout(boot, 0);
})();
