/* 餘溫 WARMTH OS · 關係事件引擎
 *
 * 告白／約會（選地點）／出遊／紀念日／送禮的統一引擎：好感度推進、事件觸發、冷卻。
 * 每個事件標 mode：
 *   bond    羈絆向（送禮、出遊、紀念日）——所有年齡都有，寫得多深都行。
 *   romance 戀愛向（約會、告白）——角色要年滿 18，走 rating.js 的單一閘門。
 *
 * 這一層只做機制與狀態（好感度、冷卻、階段、可不可以觸發），不產生任何戀愛內容。
 * 17 歲一樣有全部 bond 事件；romance 事件在未成年角色身上不會出現。
 */
(function (root) {
  'use strict';
  var RT = root.WarmthRating || null;
  var DAY = 86400000;

  function ageNum(a) { var m = String(a == null ? '' : a).match(/\d{1,3}/); return m ? Number(m[0]) : null; }
  function adult(a) { return ageNum(a) !== null && ageNum(a) >= 18; }

  // 關係階段：依好感度與 track（bond／romance）給一個稱呼
  var STAGES = {
    bond: [[0, '剛認識'], [20, '聊得來'], [45, '熟了'], [70, '親近'], [90, '無話不談']],
    romance: [[0, '有點在意'], [25, '曖昧'], [50, '心動'], [75, '戀人'], [92, '深愛']]
  };
  function stageOf(affinity, track) {
    var list = STAGES[track === 'romance' ? 'romance' : 'bond'], a = Math.max(0, Math.min(100, +affinity || 0)), name = list[0][1];
    for (var i = 0; i < list.length; i++) if (a >= list[i][0]) name = list[i][1];
    return name;
  }

  // 約會／出遊可選的地點（中性，所有年齡共用）
  var LOCATIONS = [
    { k: 'cafe', n: '咖啡廳', s: '安靜、好說話' },
    { k: 'sea', n: '海邊', s: '吹風、看浪' },
    { k: 'book', n: '書店', s: '各看各的，偶爾分享一句' },
    { k: 'park', n: '公園', s: '散步、曬太陽' },
    { k: 'night', n: '夜市', s: '吃東西、人很多' },
    { k: 'film', n: '電影院', s: '一起看一場' },
    { k: 'home', n: '在家', s: '哪都不去，待著就好' }
  ];

  // 事件定義：k 代號、n 名稱、mode、cd 冷卻天數、min 需要的好感度、aff 完成後加的好感度、
  //           loc 要不要選地點、once 一輩子只一次
  var EVENTS = [
    { k: 'gift', n: '送禮', mode: 'bond', cd: 1, min: 0, aff: 4 },
    { k: 'outing', n: '出遊', mode: 'bond', cd: 3, min: 15, aff: 8, loc: true },
    { k: 'anniversary', n: '紀念日', mode: 'bond', cd: 30, min: 30, aff: 6 },
    { k: 'date', n: '約會', mode: 'romance', cd: 3, min: 40, aff: 10, loc: true },
    { k: 'confession', n: '告白', mode: 'romance', cd: 0, min: 60, aff: 15, once: true }
  ];
  var BY = {}; EVENTS.forEach(function (e) { BY[e.k] = e; });

  // 這段關係現在有沒有在戀愛向上（track 是 romance，且角色年滿 18，雙重確認）
  function romanceOn(o) {
    o = o || {};
    var trackOK = o.track === 'romance';
    var ageOK = RT && RT.modes ? !!RT.modes(o).romance : adult(o.age);
    return trackOK && ageOK;
  }
  // 這個事件現在可不可以出現：romance 事件要戀愛向成立；bond 事件一律可以
  function allowed(ev, o) {
    return (ev && ev.mode) === 'romance' ? romanceOn(o) : true;
  }

  function init() { return { affinity: 0, lastAt: {}, done: {} }; }
  function norm(s) {
    s = s && typeof s === 'object' ? s : {};
    return { affinity: Math.max(0, Math.min(100, +s.affinity || 0)), lastAt: s.lastAt || {}, done: s.done || {} };
  }

  // 現在哪些事件可以觸發：過了閘門、好感度夠、冷卻結束、不是用過的一次性事件
  function available(state, charOpts, now) {
    var s = norm(state); now = now || Date.now();
    return EVENTS.filter(function (e) {
      if (!allowed(e, charOpts)) return false;
      if (s.affinity < e.min) return false;
      if (e.once && s.done[e.k]) return false;
      if (e.once) return true;                 // 一次性事件只看做過沒有，不看冷卻
      var last = s.lastAt[e.k] || 0;
      return now - last >= e.cd * DAY;
    }).map(function (e) {
      return { k: e.k, n: e.n, mode: e.mode, needsLocation: !!e.loc, locations: e.loc ? LOCATIONS : null };
    });
  }

  // 完成一個事件：推好感度、記時間、記一次性；回傳新狀態與結果
  function apply(state, k, charOpts, choice, now) {
    var s = norm(state), e = BY[k]; now = now || Date.now();
    if (!e) return { state: s, ok: false, reason: 'unknown' };
    if (!allowed(e, charOpts)) return { state: s, ok: false, reason: 'blocked' };
    if (s.affinity < e.min) return { state: s, ok: false, reason: 'need_affinity' };
    if (e.once && s.done[e.k]) return { state: s, ok: false, reason: 'done' };
    if (!e.once && now - (s.lastAt[e.k] || 0) < e.cd * DAY) return { state: s, ok: false, reason: 'cooldown' };
    if (e.loc && choice && LOCATIONS.every(function (l) { return l.k !== choice; })) return { state: s, ok: false, reason: 'bad_location' };

    var track = charOpts && charOpts.track === 'romance' ? 'romance' : 'bond';
    var ns = { affinity: Math.max(0, Math.min(100, s.affinity + e.aff)), lastAt: Object.assign({}, s.lastAt), done: Object.assign({}, s.done) };
    ns.lastAt[e.k] = now;
    if (e.once) ns.done[e.k] = now;
    return {
      state: ns, ok: true, event: e.k,
      affinity: ns.affinity, delta: ns.affinity - s.affinity,
      stage: stageOf(ns.affinity, track), location: e.loc ? (choice || null) : null
    };
  }

  var API = {
    EVENTS: EVENTS, LOCATIONS: LOCATIONS, STAGES: STAGES,
    init: init, stageOf: stageOf, romanceOn: romanceOn, allowed: allowed,
    available: available, apply: apply
  };
  root.WarmthRelationEvents = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
