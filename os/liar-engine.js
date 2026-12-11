/* 餘溫桌遊俱樂部 · 謊言公館 LIAR'S MANOR —— 規則引擎（os/liar-engine.js）
 *
 * 純規則，不碰畫面：瀏覽器是 window.LMEngine，node 用 require（tools/liar-test/run.js）。餘溫原創規則。
 *
 * M01 經典謊言
 *   牌組：☀ 太陽、☾ 月亮、✦ 星辰各 6 張＋◉ 幻象 2 張＝20 張（2～4 人）；5 人 8／8／8＋3＝27 張、6 人 9／9／9＋3＝30 張。
 *         卡面只有天體符號，沒有數字與花色；卡背全部一樣。
 *   每一輪：重新洗牌，每位還在場的人拿 5 張；公館隨機指定一種天體（太陽／月亮／星辰）當本輪目標。
 *   輪到你：桌上有上一手還沒被揭穿的牌時，可以「揭穿」它；不揭穿就打出 1～3 張牌，背面朝上，一律宣稱是目標天體（可以說謊）。
 *          幻象可以代替任何目標。手上沒有牌的人這一輪安全，直接跳過。
 *   揭穿：翻開上一手。裡面有任何一張不是目標也不是幻象＝說謊 → 出牌的人失去一枚信譽；全部屬實 → 揭穿的人失去一枚信譽。這一輪結束。
 *   沒人能接：輪了一圈只剩最後出牌的人還有牌（或大家都出完了），公館親自開牌：說謊就扣出牌的人，屬實就這一輪平安結束。
 *   信譽歸零就退場觀戰，最後留在桌上的人獲勝。下一輪由剛剛失去信譽的人先出（他退場了就由下一位）。
 *
 * API
 *   SYMS ['sun','moon','star']、ILL 'ill'、deckFor(n) → { sun, moon, star, ill, total }
 *   setup({ players:[{name}], rules:{ badges, hand }, seed, first }) → 狀態（可以 JSON 存檔）
 *   legal(s, p) → { play: bool, challenge: bool }
 *   play(s, p, ids) / challenge(s, p) → { ok, ev:[…], err }      ev 是給畫面播放的事件
 *   nextRound(s) → { ok, ev }                                    揭曉之後由畫面呼叫，開下一輪
 *   view(s, p) → 公開資訊＋自己的手牌（AI 與畫面都只用這個，看不到別人的牌）
 *   isTrue(card, target)、lieIn(cards, target)
 */
(function (G) {
  'use strict';
  var SYMS = ['sun', 'moon', 'star'], ILL = 'ill';
  var ZH = { sun: '太陽', moon: '月亮', star: '星辰', ill: '幻象' };
  var MIN_P = 2, MAX_P = 6;

  function deckFor(n) {
    n = Math.max(MIN_P, Math.min(MAX_P, n | 0));
    var base = n <= 4 ? 6 : n === 5 ? 8 : 9, ill = n <= 4 ? 2 : 3;
    return { sun: base, moon: base, star: base, ill: ill, total: base * 3 + ill };
  }
  // 可重現的亂數（mulberry32）；狀態裡只存一個整數，存檔後接著玩也一樣
  function rnd(s) {
    var t = (s.seed = (s.seed + 0x6D2B79F5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(s, a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd(s) * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  function isTrue(c, target) { return !!c && (c.k === target || c.k === ILL); }
  function lieIn(cards, target) { return (cards || []).some(function (c) { return !isTrue(c, target); }); }

  function setup(o) {
    o = o || {};
    var ps = Array.isArray(o.players) ? o.players : [];
    if (ps.length < MIN_P || ps.length > MAX_P) throw new Error('謊言公館要 ' + MIN_P + '～' + MAX_P + ' 人');
    var r = o.rules || {};
    var rules = { mode: 'classic', badges: Math.max(1, Math.min(5, Math.round(+r.badges) || 3)), hand: 5 };
    var s = {
      v: 1, mode: 'classic', n: ps.length, rules: rules, seed: (o.seed == null ? Math.floor(Math.random() * 2147483647) : +o.seed) | 0,
      deck: deckFor(ps.length), cid: 0,
      players: ps.map(function (p, i) { return { i: i, name: String(p.name || ('P' + (i + 1))).slice(0, 16), badges: rules.badges, out: false, outRound: 0, hand: [], stats: { plays: 0, lies: 0, caught: 0, hidden: 0, ch: 0, chOk: 0, lost: 0 } }; }),
      round: null, roundNo: 0, phase: 'play', winner: -1, hist: [], last: null
    };
    newRound(s, Math.max(0, Math.min(ps.length - 1, (o.first | 0))));
    return s;
  }
  function alive(s) { return s.players.filter(function (p) { return !p.out; }); }
  function newRound(s, starter) {
    s.roundNo++;
    var d = s.deck, cards = [];
    ['sun', 'moon', 'star', 'ill'].forEach(function (k) { for (var i = 0; i < d[k]; i++) cards.push({ id: 'c' + (++s.cid), k: k }); });
    shuffle(s, cards);
    s.players.forEach(function (p) { p.hand = p.out ? [] : cards.splice(0, s.rules.hand); });
    var target = SYMS[Math.floor(rnd(s) * 3)];
    if (s.players[starter] && s.players[starter].out) starter = nextFrom(s, starter, false);
    s.round = { no: s.roundNo, target: target, starter: starter, turn: starter, plays: [] };
    s.phase = 'play'; s.last = null;
    return s.round;
  }
  // 下一位還在場的人；withCards＝只算手上還有牌的
  function nextFrom(s, i, withCards) {
    for (var k = 1; k <= s.n; k++) { var j = (i + k) % s.n, p = s.players[j]; if (!p.out && (!withCards || p.hand.length)) return j; }
    return -1;
  }
  function top(s) { var pl = s.round && s.round.plays; return pl && pl.length ? pl[pl.length - 1] : null; }
  function legal(s, p) {
    var out = { play: false, challenge: false };
    if (s.phase !== 'play' || !s.round || s.round.turn !== p) return out;
    var me = s.players[p], t = top(s);
    out.play = me.hand.length > 0;
    out.challenge = !!t && !t.open && t.p !== p;
    return out;
  }

  function play(s, p, ids) {
    var L = legal(s, p); if (!L.play) return { ok: false, err: '現在不能出牌' };
    ids = Array.isArray(ids) ? ids : [];
    if (ids.length < 1 || ids.length > 3) return { ok: false, err: '一次打出 1～3 張' };
    var me = s.players[p], cards = [];
    for (var i = 0; i < ids.length; i++) {
      var idx = -1; for (var j = 0; j < me.hand.length; j++) if (me.hand[j].id === ids[i]) idx = j;
      if (idx < 0 || cards.some(function (c) { return c.id === ids[i]; })) return { ok: false, err: '這張牌不在手上' };
      cards.push(me.hand[idx]);
    }
    me.hand = me.hand.filter(function (c) { return ids.indexOf(c.id) < 0; });
    var lie = lieIn(cards, s.round.target);
    s.round.plays.push({ p: p, cards: cards, n: cards.length, lie: lie, open: false });
    me.stats.plays++; if (lie) me.stats.lies++;
    var ev = [{ t: 'play', p: p, n: cards.length, ids: ids.slice(), target: s.round.target, left: me.hand.length }];
    // 下一位：還在場而且手上有牌的人
    var nx = nextFrom(s, p, true);
    if (nx < 0 || nx === p) return finishRound(s, -1, ev, 'house');   // 沒有人能接了：公館開牌
    s.round.turn = nx;
    ev.push({ t: 'turn', p: nx });
    return { ok: true, ev: ev };
  }
  function challenge(s, p) {
    var L = legal(s, p); if (!L.challenge) return { ok: false, err: '現在不能揭穿' };
    s.players[p].stats.ch++;
    return finishRound(s, p, [], 'player');
  }
  // 揭曉上一手並結算這一輪；by＝揭穿的人（公館開牌時是 -1）
  function finishRound(s, by, ev, kind) {
    var t = top(s), target = s.round.target;
    t.open = true;
    var lie = t.lie, loser = -1;
    if (lie) loser = t.p; else if (by >= 0) loser = by;
    if (by >= 0 && lie) s.players[by].stats.chOk++;
    if (lie) s.players[t.p].stats.caught++;
    // 這一輪其他沒被翻開的謊言＝成功騙過
    s.round.plays.forEach(function (x) { if (x !== t && x.lie) s.players[x.p].stats.hidden++; });
    var out = false;
    if (loser >= 0) {
      var L = s.players[loser]; L.badges = Math.max(0, L.badges - 1); L.stats.lost++;
      if (!L.badges) { L.out = true; L.outRound = s.roundNo; out = true; }
    }
    var left = alive(s);
    var res = { t: 'reveal', kind: kind, by: by, p: t.p, cards: t.cards.map(function (c) { return { id: c.id, k: c.k }; }), target: target, lie: lie, loser: loser, out: out, badges: loser >= 0 ? s.players[loser].badges : -1 };
    s.hist.push({ round: s.roundNo, target: target, p: t.p, n: t.n, lie: lie, by: by, loser: loser });
    if (s.hist.length > 60) s.hist = s.hist.slice(-60);
    s.last = res;
    ev.push(res);
    if (left.length <= 1) { s.phase = 'over'; s.winner = left.length ? left[0].i : -1; ev.push({ t: 'over', winner: s.winner }); }
    else s.phase = 'reveal';
    return { ok: true, ev: ev };
  }
  function nextRound(s) {
    if (s.phase !== 'reveal') return { ok: false, err: '還沒到下一輪' };
    var lr = s.last || {}, st;
    if (lr.loser >= 0 && !s.players[lr.loser].out) st = lr.loser;
    else if (lr.loser >= 0) st = nextFrom(s, lr.loser, false);
    else st = nextFrom(s, s.round.starter, false);   // 公館開牌而且屬實：換下一位先出
    var r = newRound(s, st);
    return { ok: true, ev: [{ t: 'round', no: r.no, target: r.target, starter: r.turn }] };
  }

  /** 公開資訊＋自己的手牌。AI 與畫面都只用這個。 */
  function view(s, p) {
    var r = s.round || { plays: [] }, t = top(s);
    var claimed = 0; r.plays.forEach(function (x) { claimed += x.n; });
    return {
      mode: s.mode, n: s.n, me: p, phase: s.phase, round: s.roundNo, target: r.target, turn: r.turn, starter: r.starter,
      deck: Object.assign({}, s.deck), hand: p >= 0 && s.players[p] ? s.players[p].hand.map(function (c) { return { id: c.id, k: c.k }; }) : [],
      players: s.players.map(function (x) { return { i: x.i, name: x.name, badges: x.badges, out: x.out, cards: x.hand.length }; }),
      plays: r.plays.map(function (x) { return { p: x.p, n: x.n, open: x.open }; }),
      top: t ? { p: t.p, n: t.n, open: t.open, emptied: !s.players[t.p].hand.length } : null,
      claimed: claimed,
      // 自己這一輪打出去的牌（自己本來就知道）：算牌用
      myPlayed: (function () { var n = 0, good = 0; r.plays.forEach(function (x) { if (x.p === p) { n += x.n; x.cards.forEach(function (c) { if (isTrue(c, r.target)) good++; }); } }); return { n: n, good: good }; })(),
      // 以前揭曉過的結果（大家都看過）：觀察派用來推每個人說謊的機率
      hist: s.hist.map(function (h) { return { p: h.p, n: h.n, lie: h.lie, target: h.target, by: h.by }; }),
      legal: legal(s, p), winner: s.winner
    };
  }

  var API = { SYMS: SYMS, ILL: ILL, ZH: ZH, MIN_P: MIN_P, MAX_P: MAX_P, deckFor: deckFor, setup: setup, legal: legal, play: play, challenge: challenge, nextRound: nextRound, view: view, isTrue: isTrue, lieIn: lieIn, nextFrom: nextFrom };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else G.LMEngine = API;
})(typeof window !== 'undefined' ? window : this);
