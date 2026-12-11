/* 餘溫跑團大廳 WARMTH TRPG CLUB —— 骰子與規則（os/trpg-rules.js）
 *
 * 純計算、沒有畫面：同一份程式可以拿去測試、或放到伺服器上當公正的骰子。
 *   roll('2d6+1')            通用骰子公式：NdM、kh／kl（保留最高／最低幾顆）、d%、dF（命運骰）、加減常數，可以串好幾項
 *   check({ attr, mod, adv }) 餘溫規則的檢定：2d6＋屬性，10 以上如願、7～9 有代價、6 以下波折
 *   SYSTEMS                  規則系統清單：哪些可以玩、哪些只提供通用骰（第三方規則要先確認授權，這裡不收錄規則內容）
 *
 * 餘溫規則（原創）
 *   四個屬性：體魄（body）、靈巧（grace）、洞察（wit）、共感（heart），數值 −1～+3。
 *   建立角色：四項從 0 開始，共 3 點可以加；單項建立時最多 +2；可以把一項降到 −1 換 1 點。
 *   檢定：2d6＋屬性＋情境調整（有利 +1／不利 −1）。優勢擲 3 顆留最高 2 顆，劣勢留最低 2 顆。
 *     10 以上：如願；7～9：成功但有代價；6 以下：波折（故事往壞的方向推進，但不會卡關）。
 *     兩顆都是 6：奇蹟（如願＋額外的好處）；兩顆都是 1：險境（波折＋更糟的處境）。
 *   餘溫點：每人 3 點。擲完以後花 1 點把結果 +2（每次檢定最多一次），或幫隊友 +1。
 *   體力＝6＋體魄×2，心神＝6＋共感×2；歸零時倒下／失控（由主持人描述後果，不會直接死亡，除非玩家同意）。
 *   特長：每人兩個自由描述的特長，派得上用場時 +1。
 */
(function (G) {
  'use strict';

  var ATTRS = [
    { id: 'body', zh: '體魄', note: '力氣、耐力、硬撐' },
    { id: 'grace', zh: '靈巧', note: '手腳、潛行、反應' },
    { id: 'wit', zh: '洞察', note: '觀察、推理、知識' },
    { id: 'heart', zh: '共感', note: '說服、安撫、直覺' }
  ];
  var ATTR_ZH = {}; ATTRS.forEach(function (a) { ATTR_ZH[a.id] = a.zh; });
  var BANDS = {
    full: { zh: '如願', note: '事情照你想的發展' },
    cost: { zh: '代價', note: '成功了，但要付出一點代價或做個取捨' },
    miss: { zh: '波折', note: '事情往壞的方向推進，但故事會繼續' }
  };

  // 規則系統：status＝play（可以完整遊玩）｜dice（只提供通用骰子工具，不收錄規則內容）
  var SYSTEMS = [
    { id: 'warmth', zh: '餘溫規則', en: 'WARMTH Rules', status: 'play', dice: '2d6', note: '原創輕規則：2d6＋屬性，三段結果，餘溫點互助。適合第一次跑團。' },
    { id: 'generic', zh: '通用骰', en: 'Freeform', status: 'play', dice: '自由', note: '不用任何規則，主持人自己判斷，需要時擲任何骰子。' },
    { id: 'd20', zh: 'D20 類', en: 'D20 family', status: 'dice', dice: 'd20', note: 'd20＋調整值、優勢／劣勢的擲骰工具。D&D 等規則書的內容沒有收錄；SRD 5.1（CC-BY-4.0）之後可以評估整合。' },
    { id: 'd100', zh: 'D100 類', en: 'Percentile', status: 'dice', dice: 'd100', note: '百分骰擲骰工具（擲出 ≤ 目標值算成功）。克蘇魯的呼喚等規則書內容沒有收錄，需要授權才能整合。' },
    { id: '2d6', zh: '2D6 類', en: '2D6 family', status: 'dice', dice: '2d6', note: '2d6 擲骰工具（例如忍神等系統）。規則內容沒有收錄，需要授權才能整合。' },
    { id: 'narrative', zh: '敘事類', en: 'Narrative', status: 'dice', dice: '自訂', note: '神椿市建設中。NARRATIVE 等敘事系統：判定請照你手上的規則書，這裡只提供通用骰子。' },
    { id: 'custom', zh: '自訂系統', en: 'Custom', status: 'dice', dice: '自訂', note: 'FATE、PbtA 或自己的規則：自己設定骰子公式與成功門檻。' }
  ];

  // ───────── 亂數：預設用 Math.random；測試時可以傳入固定的 ─────────
  function mulberry(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function die(m, rnd) { return 1 + Math.floor((rnd || Math.random)() * m); }

  // ───────── 骰子公式 ─────────
  var TERM = /([+-])?\s*(?:(\d*)d(\d+|%|F)(?:(kh|kl)(\d+))?|(\d+))/gi;
  /** 解析公式；不合法回傳 null。限制：最多 10 項、每項最多 100 顆、面數最多 1000 */
  function parse(expr) {
    var s = String(expr == null ? '' : expr).replace(/\s+/g, '').replace(/[ｄＤ]/g, 'd').replace(/＋/g, '+').replace(/[－−]/g, '-');
    if (!s || s.length > 60) return null;
    if (!/^[+-]?(\d*d(\d+|%|F)((kh|kl)\d+)?|\d+)([+-](\d*d(\d+|%|F)((kh|kl)\d+)?|\d+))*$/i.test(s)) return null;
    var terms = [], m; TERM.lastIndex = 0;
    while ((m = TERM.exec(s))) {
      if (!m[0]) { TERM.lastIndex++; continue; }
      var sign = m[1] === '-' ? -1 : 1;
      if (m[6] != null) { terms.push({ k: 'n', v: +m[6], sign: sign }); continue; }
      var n = m[2] === '' ? 1 : +m[2], face = m[3] === '%' ? 100 : /f/i.test(m[3]) ? 'F' : +m[3];
      if (n < 1 || n > 100 || (face !== 'F' && (face < 2 || face > 1000))) return null;
      var keep = m[4] ? { how: m[4].toLowerCase(), n: +m[5] } : null;
      if (keep && (keep.n < 1 || keep.n > n)) return null;
      terms.push({ k: 'd', n: n, face: face, keep: keep, sign: sign });
      if (terms.length > 10) return null;
    }
    return terms.length ? terms : null;
  }
  /** 擲骰：回傳 { ok, expr, total, parts:[{ n, face, rolls, kept, sum, sign }], text } */
  function roll(expr, rnd) {
    var terms = parse(expr); if (!terms) return { ok: false, expr: String(expr || ''), total: 0, parts: [], text: '看不懂這個骰子公式' };
    var total = 0, parts = [];
    terms.forEach(function (t) {
      if (t.k === 'n') { total += t.sign * t.v; parts.push({ k: 'n', v: t.v, sign: t.sign }); return; }
      var rolls = [], i;
      for (i = 0; i < t.n; i++) rolls.push(t.face === 'F' ? die(3, rnd) - 2 : die(t.face, rnd));
      var kept = rolls.map(function (_, j) { return j; });
      if (t.keep) {
        var idx = kept.slice().sort(function (a, b) { return t.keep.how === 'kh' ? rolls[b] - rolls[a] || a - b : rolls[a] - rolls[b] || a - b; });
        kept = idx.slice(0, t.keep.n).sort(function (a, b) { return a - b; });
      }
      var sum = 0; kept.forEach(function (j) { sum += rolls[j]; });
      total += t.sign * sum;
      parts.push({ k: 'd', n: t.n, face: t.face, rolls: rolls, kept: kept, sum: sum, sign: t.sign });
    });
    return { ok: true, expr: norm(terms), total: total, parts: parts, text: describe(parts, total) };
  }
  function norm(terms) {
    return terms.map(function (t, i) {
      var s = t.sign < 0 ? '-' : (i ? '+' : '');
      return s + (t.k === 'n' ? t.v : t.n + 'd' + (t.face === 100 ? '%' : t.face) + (t.keep ? t.keep.how + t.keep.n : ''));
    }).join('');
  }
  function describe(parts, total) {
    return parts.map(function (p, i) {
      var s = p.sign < 0 ? ' − ' : (i ? ' ＋ ' : '');
      if (p.k === 'n') return s + p.v;
      var r = p.rolls.map(function (v, j) { var f = p.face === 'F' ? (v > 0 ? '+' : v < 0 ? '−' : '0') : v; return p.kept.indexOf(j) >= 0 ? String(f) : '(' + f + ')'; });
      return s + '[' + r.join(', ') + ']';
    }).join('') + ' ＝ ' + total;
  }

  // ───────── 餘溫規則 ─────────
  function clampAttr(v) { v = Math.round(+v || 0); return Math.max(-1, Math.min(3, v)); }
  function bandOf(total) { return total >= 10 ? 'full' : total >= 7 ? 'cost' : 'miss'; }
  /** 檢定：o = { attr:數值, mod:情境調整, adv:1 優勢｜-1 劣勢｜0, tag:特長派得上用場 } */
  function check(o, rnd) {
    o = o || {};
    var a = clampAttr(o.attr), mod = Math.max(-3, Math.min(3, Math.round(+o.mod || 0))) + (o.tag ? 1 : 0), adv = +o.adv || 0;
    var dice = [die(6, rnd), die(6, rnd)], kept = [0, 1];
    if (adv) {
      dice.push(die(6, rnd));
      var idx = [0, 1, 2].sort(function (x, y) { return adv > 0 ? dice[y] - dice[x] || x - y : dice[x] - dice[y] || x - y; });
      kept = idx.slice(0, 2).sort(function (x, y) { return x - y; });
    }
    var k1 = dice[kept[0]], k2 = dice[kept[1]], total = k1 + k2 + a + mod;
    var crit = k1 === 6 && k2 === 6, fumble = k1 === 1 && k2 === 1;
    var band = crit ? 'full' : fumble ? 'miss' : bandOf(total);
    return { dice: dice, kept: kept, attr: a, mod: mod, adv: adv, total: total, band: band, crit: crit, fumble: fumble, boosted: false };
  }
  /** 花 1 點餘溫：結果 +2（每次檢定最多一次；奇蹟／險境不變） */
  function boost(r) {
    if (!r || r.boosted) return r;
    var o = {}; for (var k in r) o[k] = r[k];
    o.total = r.total + 2; o.boosted = true;
    if (!r.crit && !r.fumble) o.band = bandOf(o.total);
    return o;
  }
  function resultText(r, attrId) {
    var b = BANDS[r.band].zh + (r.crit ? '・奇蹟' : r.fumble ? '・險境' : '');
    var kept = r.kept.map(function (j) { return r.dice[j]; });
    return (ATTR_ZH[attrId] || '') + '檢定 ' + kept.join('+') + (r.attr ? (r.attr > 0 ? '+' : '') + r.attr : '') + (r.mod ? (r.mod > 0 ? '+' : '') + r.mod : '') + (r.boosted ? '+2（餘溫）' : '') + ' ＝ ' + r.total + '：' + b;
  }

  // ───────── 角色卡 ─────────
  var LIM = { name: 24, title: 24, text: 400, tag: 16, item: 24 };
  function str(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, n); }
  function derived(c) { var a = c.attrs || {}; return { hp: 6 + clampAttr(a.body) * 2, mind: 6 + clampAttr(a.heart) * 2 }; }
  /** 建立時的點數規則檢查：回傳 '' 或原因 */
  function creationIssue(attrs) {
    var sum = 0, neg = 0, over = false;
    ATTRS.forEach(function (a) { var v = clampAttr(attrs && attrs[a.id]); sum += v; if (v < 0) neg++; if (v > 2) over = true; });
    if (over) return '建立角色時單項最多 +2';
    if (neg > 1) return '只能把一項降到 −1';
    if (sum > 3) return '加起來最多 3 點（降一項到 −1 可以多 1 點，但總和仍是 3）';
    return '';
  }
  /** 整理角色卡（匯入、儲存前都要過一次）：只留認得的欄位、限制長度與數值 */
  function cleanCard(o, now) {
    o = o && typeof o === 'object' ? o : {};
    var attrs = {}; ATTRS.forEach(function (a) { attrs[a.id] = clampAttr(o.attrs && o.attrs[a.id]); });
    var c = {
      v: 1, id: str(o.id, 40) || ('c' + (now || 0).toString(36) + Math.floor(Math.random() * 1e6).toString(36)),
      kind: o.kind === 'ai' ? 'ai' : 'pc',
      name: str(o.name, LIM.name) || '無名的冒險者', title: str(o.title, LIM.title), look: str(o.look, LIM.text), persona: str(o.persona, LIM.text),
      background: str(o.background, LIM.text), goal: str(o.goal, LIM.text), secret: str(o.secret, LIM.text),
      attrs: attrs,
      tags: (Array.isArray(o.tags) ? o.tags : []).map(function (t) { return str(t, LIM.tag); }).filter(Boolean).slice(0, 3),
      items: (Array.isArray(o.items) ? o.items : []).map(function (t) { return str(t, LIM.item); }).filter(Boolean).slice(0, 8),
      hue: Math.abs(Math.round(+o.hue || 0)) % 360,
      avatar: /^(https:\/\/|\/(?!\/)|\.\.?\/|data:image\/(png|jpe?g|webp|gif);base64,)/.test(String(o.avatar || '')) && String(o.avatar).length < 400000 ? String(o.avatar) : '',
      charId: str(o.charId, 80)
    };
    var d = derived(c); c.hp = d.hp; c.mind = d.mind;
    return c;
  }

  var API = {
    ATTRS: ATTRS, ATTR_ZH: ATTR_ZH, BANDS: BANDS, SYSTEMS: SYSTEMS,
    mulberry: mulberry, parse: parse, roll: roll, check: check, boost: boost, bandOf: bandOf, resultText: resultText,
    derived: derived, creationIssue: creationIssue, cleanCard: cleanCard, clampAttr: clampAttr
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else G.TRPGRules = API;
})(typeof window !== 'undefined' ? window : this);
