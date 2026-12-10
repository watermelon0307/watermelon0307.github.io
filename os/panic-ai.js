/* 餘溫卡牌俱樂部 · C05 失控貓咪 —— AI 對手（os/panic-ai.js）
 * 一般 <script>：window.PanicAI；Node 可以 require。
 * 只看 PanicEngine.view() 給的局面（自己的手牌、公開資訊、自己私下看過的牌堆頂），不偷看別人的手牌和牌堆。
 * 個性決定偏好（反制、跳過、埋牌、攻擊、資訊），難度決定雜訊、記性與反制積極度；聊天另外由 panic-lines.js 負責。
 *
 *   decide(view, { persona, diff, rng }, legal) → 一個動作（出牌期／失控／埋牌／交出／命運肉球／五貓）
 *   nopePlan(view, { persona, diff, rng }) → { will, delay }   反應窗要不要出才不要喵
 *   think(o) → 毫秒；guess(人設文字, seed) → persona id
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PanicAI = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CATS = ['orange', 'black', 'snow', 'calico', 'gray'];
  // nope：反制積極度；skip：偏好跳過；aggr：偏好暴走攻擊；scheme：埋牌害人；info：偏好預言／命運；hold：囤牌；
  // soft：對真人玩家手下留情；chaos：亂出；slip：犯錯；speed：出手快
  var PERSONAS = {
    tsundere: { zh: '傲嬌', strat: '偏好反制與跳過牌', nope: 1.5, skip: 1.6, aggr: 0.9, scheme: 0.5, info: 0.6, hold: 0.4, soft: 0, chaos: 0.2, slip: 0, speed: 1 },
    schemer: { zh: '腹黑', strat: '善於秘密埋牌、指定攻擊', nope: 1.0, skip: 0.8, aggr: 1.4, scheme: 1.6, info: 1.0, hold: 0.8, soft: 0, chaos: 0.1, slip: 0, speed: 1 },
    kuudere: { zh: '三無', strat: '計算抽牌機率與剩餘資源', nope: 0.9, skip: 1.0, aggr: 0.9, scheme: 1.0, info: 1.3, hold: 0.6, soft: 0, chaos: 0, slip: 0, speed: 1.1 },
    gentle: { zh: '溫柔', strat: '優先保留救命罐罐', nope: 0.7, skip: 1.0, aggr: 0.5, scheme: 0.2, info: 0.8, hold: 1.6, soft: 0.8, chaos: 0.1, slip: 0, speed: 1 },
    genki: { zh: '元氣', strat: '積極出牌，偏好快速對局', nope: 1.0, skip: 0.8, aggr: 1.3, scheme: 0.6, info: 0.5, hold: 0, soft: 0.2, chaos: 0.4, slip: 0.02, speed: 0.6 },
    dreamy: { zh: '電波', strat: '採取難以預測的合法策略', nope: 1.0, skip: 1.0, aggr: 1.0, scheme: 0.7, info: 0.8, hold: 0.3, soft: 0.2, chaos: 1.6, slip: 0.04, speed: 1.1 },
    airhead: { zh: '天然呆', strat: '偶爾做出非最佳決策', nope: 0.6, skip: 0.9, aggr: 0.6, scheme: 0.2, info: 0.5, hold: 0.2, soft: 0.4, chaos: 0.6, slip: 0.2, speed: 1.2 },
    rational: { zh: '理性', strat: '根據已知牌堆資訊選擇行動', nope: 1.0, skip: 1.0, aggr: 1.0, scheme: 1.1, info: 1.6, hold: 0.7, soft: 0, chaos: 0, slip: 0, speed: 1 },
    imp: { zh: '小惡魔', strat: '愛洗牌、愛偷牌、愛惡作劇', nope: 1.1, skip: 0.8, aggr: 1.2, scheme: 1.2, info: 0.6, hold: 0.3, soft: 0, chaos: 1.0, slip: 0.02, speed: 0.9 },
    comp: { zh: '競技', strat: '專門針對手牌最多的人', nope: 1.2, skip: 1.0, aggr: 1.3, scheme: 1.2, info: 1.2, hold: 0.6, soft: 0, chaos: 0, slip: 0, speed: 0.9 },
    ice: { zh: '冰山', strat: '話少、計算精準', nope: 1.0, skip: 1.0, aggr: 1.0, scheme: 1.1, info: 1.3, hold: 0.7, soft: 0, chaos: 0, slip: 0, speed: 1.1 },
    sharp: { zh: '毒舌', strat: '專挑沒罐罐的人下手', nope: 1.2, skip: 0.8, aggr: 1.5, scheme: 1.3, info: 0.8, hold: 0.3, soft: 0, chaos: 0.2, slip: 0, speed: 0.9 }
  };
  var ORDER = ['tsundere', 'schemer', 'kuudere', 'gentle', 'genki', 'dreamy', 'airhead', 'rational', 'imp', 'comp', 'ice', 'sharp'];
  // 休閒、新手、普通、高手、喵皇
  var DIFFS = [
    { zh: '休閒', noise: 1.7, forget: 0.6, nope: 0.35, bury: 0, think: 1300, slip: 0.14 },
    { zh: '新手', noise: 1.1, forget: 0.35, nope: 0.55, bury: 0.3, think: 1150, slip: 0.07 },
    { zh: '普通', noise: 0.6, forget: 0.15, nope: 0.75, bury: 0.6, think: 1000, slip: 0.03 },
    { zh: '高手', noise: 0.28, forget: 0.04, nope: 0.9, bury: 0.85, think: 900, slip: 0.01 },
    { zh: '喵皇', noise: 0.1, forget: 0, nope: 1, bury: 1, think: 800, slip: 0 }
  ];
  var VAL = { calm: 9, nope: 5, zoom: 5, target: 5.2, dayoff: 4, reverse: 3.8, fate: 4.2, shuffle: 2.8, bottom: 3.2, vision: 3, favor: 3, clone: 3, xray: 1.8, panic: -10 };
  var ESCAPE = { zoom: 1, target: 1, dayoff: 1, reverse: 1 };

  function P(o) { return PERSONAS[o && o.persona] || PERSONAS.gentle; }
  function D(o) { var d = o && o.diff != null ? o.diff : 2; return DIFFS[Math.max(0, Math.min(4, d | 0))]; }
  function R(o) { return (o && o.rng) || Math.random; }
  function cnt(h, k) { var n = 0; h.forEach(function (c) { if (c.k === k) n++; }); return n; }
  function val(k, h) {
    if (CATS.indexOf(k) >= 0) return 1 + (h && cnt(h, k) >= 2 ? 0.8 : 0) + (h && distinctCats(h) >= 4 ? 0.6 : 0);
    return VAL[k] == null ? 1 : VAL[k];
  }
  function distinctCats(h) { var m = {}; h.forEach(function (c) { if (CATS.indexOf(c.k) >= 0) m[c.k] = 1; }); return Object.keys(m).length; }
  function nextAlive(v, i, dir) {
    var n = v.n, d = dir || v.dir;
    for (var k = 1; k <= n; k++) { var j = ((i + d * k) % n + n) % n; if (v.players[j].alive) return j; }
    return i;
  }
  /** 這個人大概還有沒有罐罐（只看公開資訊：開局發的罐罐用掉了沒） */
  function calmGuess(v, j) {
    var p = v.players[j];
    if (!p || !p.count) return 0;
    var start = v.rules.startCalm || 0;
    var g = Math.max(0, start - p.calmUsed) * 0.85 + Math.min(0.35, p.count * 0.03);
    return Math.min(1, g);
  }
  /** 牌堆頂是失控貓咪的機率（自己看過的優先；有人剛埋過牌就提高警覺） */
  function risk(v, o, at) {
    at = at || 0;
    var kn = v.know[at];
    if (kn && !(R(o)() < D(o).forget)) return kn.k === 'panic' ? 1 : 0;
    var base = v.drawCount ? v.panics / v.drawCount : 0;
    var unknown = 0, knownPanic = 0;
    v.know.forEach(function (x) { if (x) { if (x.k === 'panic') knownPanic++; } else unknown++; });
    if (v.know.length) {
      var restN = v.drawCount - v.know.filter(Boolean).length;
      if (restN > 0) base = Math.max(0, v.panics - knownPanic) / restN;
    }
    if (v.lastBury && v.lastBury.by !== v.me && v.turnNo - v.lastBury.turnNo <= 2 && D(o).forget < 0.5) base = Math.max(base, 0.28 + 0.25 * P(o).info / 1.6);
    return Math.min(1, base);
  }
  function others(v) { var o = []; v.players.forEach(function (p, j) { if (j !== v.me && p.alive) o.push(j); }); return o; }
  /** 挑對象：f(j) 分數最高的人；溫柔的對真人（0 號座）手下留情 */
  function pickTarget(v, o, f, cands) {
    var best = -1, bs = -1e9, rng = R(o), pp = P(o);
    (cands || others(v)).forEach(function (j) {
      var sc = f(j) + (rng() - 0.5) * D(o).noise * 2 - (j === 0 && v.me !== 0 ? pp.soft * 2 : 0);
      if (sc > bs) { bs = sc; best = j; }
    });
    return best;
  }

  function decide(v, o, legal) {
    if (!legal || !legal.length) return null;
    var rng = R(o), d = D(o), pp = P(o);
    var a0 = legal[0];
    switch (a0.t) {
      case 'calm': case 'accept': return a0;
      case 'bury': return { t: 'bury', pos: buryPos(v, o) };
      case 'give': return { t: 'give', id: giveCard(v, o) };
      case 'arrange': return { t: 'arrange', order: arrange(v, o) };
      case 'dig': return { t: 'dig', id: digCard(v, o, legal) };
      case 'nope': return a0;
    }
    if (v.phase !== 'play') return a0;
    // 失誤：隨便出一張合法的（不會亂到去抽明知道是失控貓咪的牌）
    if (rng() < d.slip + pp.slip) {
      var a = legal[Math.floor(rng() * legal.length)];
      return fill(v, o, a);
    }
    var best = null, bs = -1e9;
    legal.forEach(function (a) {
      var sc = score(v, o, a) + (rng() - 0.5) * (d.noise + pp.chaos * 0.8) * 3;
      if (sc > bs) { bs = sc; best = a; }
    });
    return fill(v, o, best);
  }
  /** 補上動作缺的參數（三張貓要喊牌名） */
  function fill(v, o, a) {
    if (a && a.t === 'combo' && a.needName) return { t: 'combo', ids: a.ids, target: a.target, name: nameFor(v, o, a.target) };
    return a;
  }
  function nameFor(v, o, t) {
    if (v.seen && v.seen.target === t && v.seen.k && v.seen.k !== 'panic' && v.turnNo - v.seen.at < 8) return v.seen.k;
    if (calmGuess(v, t) > 0.35) return 'calm';
    var opts = ['nope', 'zoom', 'dayoff', 'target'];
    return opts[Math.floor(R(o)() * opts.length)];
  }
  function score(v, o, a) {
    var pp = P(o), h = v.hand, hasCalm = cnt(h, 'calm') > 0, r = risk(v, o), d = D(o);
    var topSafe = v.know[0] && v.know[0].k !== 'panic' && !(R(o)() < d.forget);
    var danger = r * (hasCalm ? 0.35 : 1);
    var extraTurns = Math.max(0, v.turns - 1);
    if (a.t === 'draw') return topSafe ? 6 : 4 - danger * 13 + (pp.speed < 0.8 ? 0.5 : 0);
    var card = a.ids ? null : find(h, a.id), k = card ? card.k : null;
    if (k === 'clone') k = v.lastFn;
    if (a.t === 'combo') {
      var n = a.ids.length, lost = 0;
      a.ids.forEach(function (id) { lost += val(find(h, id).k, h) * 0.5; });
      if (n === 5) {
        var bestD = 0; v.discard.forEach(function (c) { if (c.k !== 'panic') bestD = Math.max(bestD, val(c.k)); });
        return bestD - lost - 1.5;
      }
      var tg = a.target, pc = v.players[tg].count;
      var gain = n === 2 ? 1.4 + calmGuess(v, tg) * 9 / Math.max(2, pc) + Math.min(1.5, pc * 0.15) : (calmGuess(v, tg) > 0.35 ? 0.75 * 9 : 2.2);
      return gain - lost + targetBias(v, o, tg) - (danger > 0.5 ? 0.5 : 0);
    }
    var cost = val(card.k, h) * (0.45 + pp.hold * 0.25);
    var esc = 0;
    if (ESCAPE[k]) {
      esc = (topSafe ? -3 : danger * 12) + extraTurns * (k === 'zoom' || k === 'target' ? 3.2 : 1.2);
      if (k === 'dayoff' || k === 'reverse') esc *= pp.skip;
      if (k === 'zoom' || k === 'target') esc += (pp.aggr - 1) * 2 + (danger > 0.3 ? 0.8 : 0);
      if (k === 'target' && a.target != null) esc += targetBias(v, o, a.target) + (1 - calmGuess(v, a.target)) * 1.5 * pp.aggr;
      if (k === 'zoom') { var nx = nextAlive(v, v.me); esc += (1 - calmGuess(v, nx)) * 0.8 - (nx === 0 && v.me !== 0 ? pp.soft * 2 : 0); }
      return esc - cost;
    }
    switch (k) {
      case 'bottom': {
        if (topSafe) return -4;
        var rb = v.drawCount > 1 ? Math.max(0, v.panics - (v.know[0] && v.know[0].k === 'panic' ? 1 : 0)) / Math.max(1, v.drawCount - (v.know[0] ? 1 : 0)) : r;
        return (r - rb) * 14 * (hasCalm ? 0.4 : 1) + (r > 0.9 ? 2 : 0) - cost;
      }
      case 'shuffle':
        if (v.know[0] && v.know[0].k === 'panic') return 5 + (hasCalm ? -1.5 : 1) - cost * 0.6 + pp.chaos;
        return -2 + pp.chaos * 1.5 - cost;
      case 'vision':
        if (v.know.length >= 3 && v.know[0] && v.know[1] && v.know[2]) return -6;
        return 1.5 + r * 10 * pp.info - cost * 0.8;
      case 'fate':
        if (v.know[0] && v.know[0].k === 'panic') return 6.5 - cost * 0.6;
        if (v.know.length >= 3 && v.know[0] && v.know[1] && v.know[2]) return -3;
        return 1 + r * 9 * pp.info - cost * 0.8;
      case 'favor': {
        var fav = 2.4 + Math.min(2, v.players[a.target].count * 0.2) + calmGuess(v, a.target) * 0.6;
        return fav + targetBias(v, o, a.target) - cost * 0.8;
      }
      case 'xray': return 0.4 + pp.info * 0.6 + (cnt(h, 'orange') >= 3 || cnt(h, 'black') >= 3 || cnt(h, 'snow') >= 3 || cnt(h, 'calico') >= 3 || cnt(h, 'gray') >= 3 ? 1.5 : 0) - cost;
    }
    return -5;
  }
  function targetBias(v, o, j) {
    var pp = P(o), p = v.players[j], most = 0;
    v.players.forEach(function (q, k) { if (q.alive && k !== v.me) most = Math.max(most, q.count); });
    var b = 0;
    if (p.count === most) b += 0.6 * (pp.aggr > 1.2 ? 1.5 : 1);
    if (j === 0 && v.me !== 0) b -= pp.soft * 1.5;
    return b;
  }
  function find(h, id) { for (var i = 0; i < h.length; i++) if (h[i].id === id) return h[i]; return null; }

  /** 埋牌位置：聰明的放在「下一個倒楣鬼」會抽到的地方；溫柔的放深一點 */
  function buryPos(v, o) {
    var rng = R(o), d = D(o), pp = P(o), max = v.bury ? v.bury.max : v.drawCount;
    var rem = Math.max(0, v.turns - 1);
    if (rng() < d.bury * Math.min(1, pp.scheme)) {
      // 依序看接下來的人：k 步之後的那位會抽第 rem + k − 1 張
      var best = rem, bs = -1e9, j = v.me;
      for (var k = 1; k <= Math.min(3, v.players.filter(function (p) { return p.alive; }).length - 1); k++) {
        j = nextAlive(v, j);
        var sc = (1 - calmGuess(v, j)) * 3 - k * 0.6 - (j === 0 && v.me !== 0 ? pp.soft * 3 : 0) + (rng() - 0.5) * 0.6;
        if (sc > bs) { bs = sc; best = rem + k - 1; }
      }
      return Math.min(max, best);
    }
    if (pp.soft > 0.5 && nextAlive(v, v.me) === 0) return Math.max(rem + 2, Math.floor(max * (0.5 + rng() * 0.5)));
    // 隨便放，但別放在自己接下來會抽到的地方
    var lo = Math.min(max, rem + (rng() < 0.5 ? 0 : 1));
    return Math.min(max, lo + Math.floor(rng() * (max - lo + 1)));
  }
  function giveCard(v, o) {
    var h = v.hand.slice(), rng = R(o);
    h.sort(function (a, b) { return val(a.k, v.hand) - val(b.k, v.hand) + (rng() - 0.5) * 0.3; });
    return h[0].id;
  }
  function arrange(v, o) {
    var cards = (v.fate && v.fate.cards) || [], h = v.hand;
    var willEscape = h.some(function (c) { return ESCAPE[c.k]; });
    var bad = cards.filter(function (c) { return c.k === 'panic'; }), good = cards.filter(function (c) { return c.k !== 'panic'; });
    var rem = Math.max(0, v.turns - 1);
    var ord;
    if (bad.length && willEscape && rem === 0) ord = bad.concat(good);   // 自己等一下跳過，讓下一位去抽
    else ord = good.concat(bad);
    return ord.map(function (c) { return c.id; });
  }
  function digCard(v, o, legal) {
    var best = legal[0].id, bs = -1e9, pool = (v.dig && v.dig.pool) || v.discard;
    legal.forEach(function (a) {
      var c = find(pool, a.id); if (!c) return;
      var sc = val(c.k, v.hand); if (sc > bs) { bs = sc; best = a.id; }
    });
    return best;
  }

  /** 反應窗：這張牌對我傷害多大 → 要不要出才不要喵 */
  function nopePlan(v, o) {
    var rng = R(o), d = D(o), pp = P(o), R0 = v.react;
    if (!R0 || cnt(v.hand, 'nope') < 1) return { will: false };
    var last = R0.chain.length ? R0.chain[R0.chain.length - 1] : R0.by;
    if (last === v.me) return { will: false };
    var effective = R0.chain.length % 2 === 0, k = R0.eff.copy || R0.eff.k, me = v.me, harm = 0;
    if (effective) {
      if (R0.by === me) return { will: false };
      switch (k) {
        case 'zoom': if (nextAlive(v, R0.by) === me) harm = 6 + risk(v, o) * 6; break;
        case 'target': if (R0.eff.target === me) harm = 7 + risk(v, o) * 5; break;
        case 'favor': if (R0.eff.target === me) harm = 2.5 + (cnt(v.hand, 'calm') ? 1.5 : 0); break;
        case 'pair': if (R0.eff.target === me) harm = 2 + cnt(v.hand, 'calm') * 9 / Math.max(2, v.hand.length); break;
        case 'triple': if (R0.eff.target === me) harm = cnt(v.hand, R0.eff.name) ? val(R0.eff.name) * 1.1 : 0; break;
        case 'xray': if (R0.eff.target === me) harm = 0.8; break;
        case 'shuffle': if (v.know[0] && v.know[0].k !== 'panic' && nextAlive(v, R0.by) === me) harm = 3; break;
        case 'fate': case 'vision': if (nextAlive(v, R0.by) === me) harm = 1.6; break;
        case 'dayoff': case 'reverse': if (nextAlive(v, R0.by, k === 'reverse' ? -v.dir : v.dir) === me && risk(v, o) > 0.4) harm = 2.5; break;
        case 'five': harm = 1.2; break;
      }
      if (pp.nope > 1.2) harm += 1.2 * rng();   // 傲嬌：看不順眼就反制
    } else {
      // 現在是被取消的狀態；原本出牌的是我就反制回去
      if (R0.by === me) harm = (k === 'zoom' || k === 'target' ? 6 + risk(v, o) * 5 : val(k) * 0.9);
    }
    var nn = cnt(v.hand, 'nope'), keep = 3.2 - (nn - 1) * 0.9 + pp.hold * 0.6;
    var will = harm * pp.nope * d.nope + (rng() - 0.5) * d.noise * 2 > keep;
    return { will: !!will, delay: Math.round((420 + rng() * 1000) * pp.speed) };
  }
  function think(o) { var rng = R(o); return Math.round(D(o).think * P(o).speed * (0.6 + rng() * 0.8)); }

  var CUES = [
    ['tsundere', /傲嬌|嘴硬|口是心非|彆扭|ツンデレ|tsundere/i], ['kuudere', /三無|面無表情|寡言|無口|淡漠|kuudere/i], ['schemer', /腹黑|心機|城府|笑裡藏刀|算計/],
    ['imp', /小惡魔|惡作劇|捉弄|調皮|狡黠/], ['genki', /元氣|活潑|開朗|陽光|熱血|話多/], ['dreamy', /電波|天馬行空|奇怪|古怪|神秘|中二/],
    ['gentle', /溫柔|體貼|治癒|溫和|細心|照顧/], ['ice', /冰山|高冷|冷淡|冷靜|疏離|禁慾/], ['sharp', /毒舌|刻薄|犀利|嘲諷|吐槽/],
    ['rational', /理性|邏輯|分析|學者|醫生|工程|精算|嚴謹/], ['comp', /競技|好勝|不服輸|冠軍|選手|勝負/], ['airhead', /天然呆|迷糊|呆萌|糊塗|健忘/]
  ];
  function guess(text, seed) {
    text = String(text || '');
    for (var i = 0; i < CUES.length; i++) if (CUES[i][1].test(text)) return CUES[i][0];
    var h = 0; String(seed || text).split('').forEach(function (ch) { h = (h * 31 + ch.charCodeAt(0)) >>> 0; });
    return ['gentle', 'genki', 'rational', 'tsundere', 'kuudere', 'imp'][h % 6];
  }

  return { PERSONAS: PERSONAS, ORDER: ORDER, DIFFS: DIFFS, VAL: VAL, decide: decide, nopePlan: nopePlan, think: think, guess: guess, risk: risk, score: score };
});
