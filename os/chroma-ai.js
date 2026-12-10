/* 餘溫卡牌俱樂部 · 虹色失序 —— AI 對手（os/chroma-ai.js）
 * window.ChromaAI；Node 可以 require。只吃 ChromaEngine.view(state, seat)：自己的手牌＋公開資訊（別人只有張數、上一次抽牌時的顏色），
 * 任何難度都看不到別人的手牌。出牌決策是純規則，不叫大型語言模型（聊天台詞另外處理），所以每一步都是即時的。
 *
 *   decide(view, { persona, diff, rng }) → action（直接丟給 ChromaEngine.apply）
 *   pickPass(view, opts) → { t:'pick', id }        虹色共鳴時要傳哪一張
 *   callPlan(opts) → { will, delay }                剩一張時會不會宣言、多久按（毫秒）
 *   catchPlan(opts) → { will, delay }               看到有人沒宣言，會不會指出、多久
 *   think(opts) → 毫秒                              出牌前「想一下」的時間（畫面用，不影響結果）
 *   PERSONAS、DIFFS、guess(persona 文字) → persona id（從角色人設猜個性）
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ChromaAI = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var COLORS = ['crimson', 'azure', 'verdant', 'amber'];
  var WILD = { rift: 1, echo: 1 };

  // aggr：拿功能牌打人的意願；hold：留功能牌等時機；combo：愛連擊與共鳴；chaos：愛交換、亂局；
  // calc：算機率（記誰缺什麼色）；lead：盯著快贏的人；soft：對你手下留情；slip：偶爾失誤；noise：本身的隨機
  var PERSONAS = {
    tsundere: { zh: '傲嬌', strat: '喜歡反擊，落後時更加積極', aggr: 1.1, hold: 0.2, combo: 0.5, chaos: 0.4, calc: 0.4, lead: 0.6, soft: 0, slip: 0, noise: 0.15, behind: 1.6 },
    schemer: { zh: '腹黑', strat: '保留功能牌，等待關鍵時機', aggr: 1.2, hold: 1.2, combo: 0.4, chaos: 0.5, calc: 0.7, lead: 0.8, soft: 0, slip: 0, noise: 0.1 },
    kuudere: { zh: '三無', strat: '冷靜計算，減少無效出牌', aggr: 0.7, hold: 0.4, combo: 0.3, chaos: 0.1, calc: 1.0, lead: 0.6, soft: 0, slip: 0, noise: 0.05 },
    genki: { zh: '元氣', strat: '喜歡連擊與觸發共鳴', aggr: 0.8, hold: 0, combo: 1.4, chaos: 0.5, calc: 0.2, lead: 0.4, soft: 0.2, slip: 0.02, noise: 0.2 },
    gentle: { zh: '溫柔', strat: '偏好穩定出牌，適度讓步', aggr: 0.45, hold: 0.3, combo: 0.4, chaos: 0.1, calc: 0.4, lead: 0.4, soft: 0.8, slip: 0, noise: 0.15 },
    dreamy: { zh: '電波', strat: '採取難以預測的策略', aggr: 0.8, hold: 0.3, combo: 0.8, chaos: 1.0, calc: 0.1, lead: 0.3, soft: 0.2, slip: 0.04, noise: 0.9 },
    rational: { zh: '理性', strat: '計算剩餘牌數及顏色機率', aggr: 0.9, hold: 0.6, combo: 0.4, chaos: 0.2, calc: 1.4, lead: 0.9, soft: 0, slip: 0, noise: 0.02 },
    imp: { zh: '小惡魔', strat: '喜歡交換牌與打亂局勢', aggr: 1.0, hold: 0.3, combo: 0.6, chaos: 1.5, calc: 0.4, lead: 0.6, soft: 0, slip: 0, noise: 0.25 },
    comp: { zh: '競技', strat: '優先阻止即將獲勝的玩家', aggr: 1.2, hold: 0.5, combo: 0.5, chaos: 0.4, calc: 1.0, lead: 1.6, soft: 0, slip: 0, noise: 0.03 },
    airhead: { zh: '天然呆', strat: '偶爾錯失最佳出牌機會', aggr: 0.6, hold: 0, combo: 0.6, chaos: 0.3, calc: 0, lead: 0.2, soft: 0.4, slip: 0.18, noise: 0.5 },
    ice: { zh: '冰山', strat: '話少、出牌精準', aggr: 0.9, hold: 0.5, combo: 0.3, chaos: 0.1, calc: 1.1, lead: 0.9, soft: 0, slip: 0, noise: 0.04 },
    sharp: { zh: '毒舌', strat: '專挑手牌少的人下手', aggr: 1.4, hold: 0.3, combo: 0.5, chaos: 0.6, calc: 0.7, lead: 1.2, soft: 0, slip: 0, noise: 0.1 }
  };
  var ORDER = ['tsundere', 'kuudere', 'schemer', 'imp', 'genki', 'dreamy', 'gentle', 'ice', 'sharp', 'rational', 'comp', 'airhead'];
  // 新手、普通、進階、專家、大師
  var DIFFS = [
    { zh: '新手', noise: 0.9, forget: 0.22, catchP: 0.3, catchMs: [2600, 4200], think: [900, 1600], smart: 0 },
    { zh: '普通', noise: 0.45, forget: 0.1, catchP: 0.55, catchMs: [1700, 3000], think: [700, 1300], smart: 0.4 },
    { zh: '進階', noise: 0.22, forget: 0.05, catchP: 0.75, catchMs: [1100, 2200], think: [600, 1100], smart: 0.7 },
    { zh: '專家', noise: 0.1, forget: 0.015, catchP: 0.9, catchMs: [700, 1500], think: [500, 950], smart: 0.9 },
    { zh: '大師', noise: 0.03, forget: 0, catchP: 0.97, catchMs: [450, 1000], think: [450, 850], smart: 1 }
  ];

  function P(o) { return PERSONAS[o && o.persona] || PERSONAS.kuudere; }
  function D(o) { var d = o && o.diff; return DIFFS[d == null ? 1 : Math.max(0, Math.min(4, d | 0))]; }
  function R(o) { return (o && o.rng) || Math.random; }
  function between(r, a) { return Math.round(a[0] + r() * (a[1] - a[0])); }

  function next(v, from, k) { var n = v.players.length; return (((from + v.dir * (k || 1)) % n) + n) % n; }
  function mate(v, a, b) { return v.teams && a % 2 === b % 2; }
  function counts(hand, skipId) {
    var c = { crimson: 0, azure: 0, verdant: 0, amber: 0 };
    hand.forEach(function (x) { if (x.id !== skipId && x.c) c[x.c]++; });
    return c;
  }
  function bestColor(v, hand, skipId, o) {
    var c = counts(hand, skipId), p = P(o), d = D(o), nx = next(v, v.me), best = COLORS[0], bs = -1e9, r = R(o);
    COLORS.forEach(function (col) {
      var s = c[col] * 3;
      // 下一位上次就是缺這個色才抽牌的 → 讓 TA 再抽
      if (v.lacks && v.lacks[nx] && v.lacks[nx][col] && !mate(v, v.me, nx)) s += 2.2 * p.calc * d.smart;
      s += r() * 0.6;
      if (s > bs) { bs = s; best = col; }
    });
    return best;
  }
  // 誰最快贏（不算自己、不算隊友）
  function leader(v) {
    var b = -1;
    v.players.forEach(function (pl, k) { if (k === v.me || mate(v, v.me, k)) return; if (b < 0 || pl.n < v.players[b].n) b = k; });
    return b;
  }
  function danger(v, k) { if (k < 0 || k === v.me || mate(v, v.me, k)) return 0; var n = v.players[k].n; return n <= 1 ? 9 : n === 2 ? 6 : n === 3 ? 3 : n <= 5 ? 1 : 0; }

  function swapTarget(v, o) {
    var p = P(o), r = R(o), best = -1, bs = -1e9;
    v.players.forEach(function (pl, k) {
      if (k === v.me) return;
      var s = 10 - pl.n;
      if (mate(v, v.me, k)) s -= 30;
      if (p.soft && k === 0 && pl.n > 2) s -= 4 * p.soft;      // 座位 0 是真人玩家
      s += r() * (p.chaos * 3 + 0.5);
      if (s > bs) { bs = s; best = k; }
    });
    return best;
  }

  function scorePlay(v, card, o) {
    var p = P(o), d = D(o), r = R(o), hand = v.hand;
    var after = hand.length - 1;
    var eff = card.k === 'mirror' ? (v.lastFn || '') : card.k;
    var avg = 0; v.players.forEach(function (pl) { avg += pl.n; }); avg /= v.players.length;
    var behind = hand.length > avg + 1 ? (p.behind || 1) : 1;
    var nx = next(v, v.me), s = 10;
    if (after === 0) return 1000;
    var cnt = counts(hand, card.id);
    var col = WILD[card.k] ? bestColor(v, hand, card.id, o) : card.c;
    // 打完之後自己還接得上嗎（新顏色手上有幾張）
    s += Math.min(4, cnt[col]) * 1.2 * (0.5 + d.smart);
    if (card.k === 'num') s += card.n * 0.08;
    // 萬象牌留到後面
    if (WILD[card.k]) s -= after > 2 ? 6 : 1;
    // 腹黑：沒人快贏就先藏著功能牌
    var threat = Math.max(danger(v, nx), danger(v, leader(v)));
    if (card.k !== 'num' && !WILD[card.k] && threat < 3 && after > 3) s -= 4 * p.hold;
    var aggr = p.aggr * behind;
    if (eff === 'seal') s += danger(v, nx) * 1.4 * aggr * (0.4 + d.smart) - (mate(v, v.me, nx) ? 8 : 0) - (p.soft && nx === 0 ? 2.5 * p.soft : 0);
    if (eff === 'rev') {
      var prev = next(v, v.me, -1);
      s += (danger(v, nx) - danger(v, prev)) * 1.1 * aggr * (0.4 + d.smart);
      if (v.players.length === 2) s += 3 * aggr;
    }
    if (eff === 'swap') {
      var t = swapTarget(v, o), tn = t >= 0 ? v.players[t].n : 9;
      s += (tn <= 1 ? 12 : tn === 2 ? 6 : 1) * (0.5 + d.smart * p.lead) + p.chaos * 3;
    }
    if (eff === 'double') {
      var follow = hand.filter(function (x) { return x.id !== card.id && (x.c === card.c || x.k === 'double') && !WILD[x.k]; }).length;
      s += (follow ? 4 : -1) * (0.6 + p.combo);
    }
    if (card.k === 'echo') s += p.chaos * 2.5 - 1;
    if (card.k === 'mirror' && !eff) s -= 1;
    // 共鳴：這張會讓下一位拿到共鳴權嗎
    if (v.res && v.res.on && !WILD[card.k] && v.res.color === col && v.res.n + 1 >= v.res.need) {
      s += mate(v, v.me, nx) ? 4 : (p.combo * 2.2 - 3 * d.smart * p.calc);
    }
    // 讓下一位抽：TA 剛缺過的顏色
    if (v.lacks && v.lacks[nx] && v.lacks[nx][col] && !mate(v, v.me, nx)) s += 1.5 * p.calc * d.smart;
    s += (r() - 0.5) * 12 * Math.max(d.noise, p.noise * 0.6);
    return s;
  }

  function choose(v, o, ids) {
    var r = R(o), p = P(o), d = D(o), best = null, bs = -1e9;
    ids.forEach(function (id) {
      var card = v.hand.filter(function (x) { return x.id === id; })[0]; if (!card) return;
      var s = scorePlay(v, card, o);
      if (s > bs) { bs = s; best = card; }
    });
    // 天然呆／新手：偶爾出了不是最好的那張
    if (best && ids.length > 1 && r() < p.slip + (d.noise > 0.5 ? 0.08 : 0)) best = v.hand.filter(function (x) { return x.id === ids[Math.floor(r() * ids.length)]; })[0] || best;
    return best ? { card: best, score: bs } : null;
  }

  function act(v, card, o) {
    var a = { t: 'play', id: card.id };
    if (WILD[card.k]) a.color = bestColor(v, v.hand, card.id, o);
    var eff = card.k === 'mirror' ? v.lastFn : card.k;
    if (eff === 'swap') a.target = swapTarget(v, o);
    return a;
  }

  function playableIds(v, legal) { return legal.filter(function (a) { return a.t === 'play'; }).map(function (a) { return a.id; }); }

  /** legal：ChromaEngine.legal(state, seat)（只用來知道哪些牌能出，不含任何別人的資訊） */
  function decide(v, o, legal) {
    var r = R(o), p = P(o), d = D(o);
    if (v.phase === 'pass') return v.pass && v.pass.need && !v.pass.done ? pickPass(v, o) : null;
    if (v.turn !== v.me) return null;
    var ids = playableIds(v, legal);
    if (v.phase === 'drawn') {
      var dc = v.hand.filter(function (x) { return x.id === v.drawn; })[0];
      if (dc && ids.indexOf(dc.id) >= 0 && (scorePlay(v, dc, o) > 2 || v.hand.length <= 3)) return act(v, dc, o);
      return { t: 'pass' };
    }
    if (v.phase === 'extra') {
      if (!ids.length) return { t: 'end' };
      var ex = choose(v, o, ids);
      return ex && ex.score > -3 ? act(v, ex.card, o) : { t: 'end' };
    }
    // 共鳴權
    if (v.resRight === v.me && !v.comboArm && r() > d.forget * 2 + p.slip) {
      var cnt = counts(v.hand), mx = COLORS.reduce(function (a, b) { return cnt[a] >= cnt[b] ? a : b; });
      if (!ids.length || (cnt[mx] >= 3 && mx !== v.color && ids.length < 3)) return { t: 'tint', color: mx };
      if (ids.length >= 2 || p.combo > 1) return { t: 'combo' };
    }
    if (!ids.length) return { t: 'draw' };
    var pick = choose(v, o, ids);
    // 腹黑／理性：手上只剩功能牌能出、又沒人快贏，偶爾寧可抽一張
    if (pick && pick.score < -1 && r() < p.hold * 0.4 && v.hand.length < 12) return { t: 'draw' };
    return act(v, pick.card, o);
  }

  function pickPass(v, o) {
    var to = v.pass ? v.pass.to : next(v, v.me), friend = mate(v, v.me, to), cnt = counts(v.hand), best = null, bs = -1e9, r = R(o);
    v.hand.forEach(function (c) {
      var s;
      if (friend) s = (WILD[c.k] ? 10 : c.k !== 'num' ? 6 : 0) + cnt[c.c || 'amber'] * 0.2;
      else s = (WILD[c.k] ? -20 : c.k !== 'num' ? -4 : c.n * 0.4) - (c.c ? cnt[c.c] : 0) * 1.5;
      s += r() * 0.5;
      if (s > bs) { bs = s; best = c; }
    });
    return { t: 'pick', id: best.id };
  }

  function callPlan(o) { var d = D(o), p = P(o), r = R(o); return { will: r() >= d.forget + p.slip * 0.5, delay: Math.round(350 + r() * (900 + d.noise * 1400)) }; }
  function catchPlan(o) { var d = D(o), p = P(o), r = R(o); return { will: r() < d.catchP * (p.soft ? 1 - p.soft * 0.35 : 1), delay: between(r, d.catchMs) }; }
  function think(o) { var d = D(o), r = R(o); return between(r, d.think); }

  // 從人設文字猜個性（角色入座時的預設，玩家可以改）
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

  return { PERSONAS: PERSONAS, ORDER: ORDER, DIFFS: DIFFS, decide: decide, pickPass: pickPass, callPlan: callPlan, catchPlan: catchPlan, think: think, guess: guess, scorePlay: scorePlay };
});
