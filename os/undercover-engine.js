/* 餘溫桌遊俱樂部 · 誰是臥底 UNDERCOVER —— 規則引擎（os/undercover-engine.js）
 * 一般 <script>：window.UCEngine；Node 可以 require。純資料、不碰 DOM、不碰 Math.random（自帶種子亂數，存在局面裡，可以存檔續玩）。
 *
 * 身份：平民 civ（同一個詞）｜臥底 spy（相近的另一個詞）｜白板 blank（沒有詞，獨立陣營，可關閉）
 *   人數配比（平民／臥底／白板）：3→2/1/0、4→3/1/0、5→4/1/0、6→4/1/1、7→5/1/1、8→5/2/1、9→6/2/1、10→7/2/1、
 *   11→8/2/1、12→8/3/1、13→9/3/1、14→10/3/1、15→11/3/1、16→11/4/1；關掉白板時由平民補上。
 * 流程：每一輪 描述（依座位順序，一人一句，不能說出自己的詞或詞裡任何連續兩個字）→ 自由討論 → 同時投票（投完才公開）
 *   → 最高票出局；平票：平票的人再各說一句（PK）後重投，平票的人不投；再平票＝本輪無人出局 → 檢查勝負 → 下一輪。
 * 勝負：臥底與白板全部出局＝平民勝；存活臥底 ≥ 其他存活者＝臥底勝；白板活到最後兩人（或出局時猜中平民的詞）＝白板勝。
 * 模式：classic 經典臥底｜blank 空白謊言（一定有白板、出局可猜詞）｜allspy 全員臥底（每人不同的相關詞、個人計分）
 *       flash 十秒謊言（每人 10 秒、沒有討論）｜chaos 身份失序（某些回合開始時詞與身份重新洗牌）｜sync 默契挑戰（同一個詞、描述撞在一起就得分）
 *
 * API
 *   counts(n, mode, rules) → { civ, spy, blank } 或 null（人數不合）
 *   create({ n, mode, rules?, seed?, pair:{ a, b, cat, lv, t }, words?:[…]（全員臥底：每人一個不同的詞）, pool?:[pair…]（身份失序備用詞） }) → state
 *   apply(state, seat, action) → { ok, code?, events:[…] }   會直接改 state；seat −1＝系統（計時器）
 *     描述期（輪到的人）：say { text }｜pass（沉默）
 *     討論期（任何活著的人）：talk { text }；系統或任何人：endTalk
 *     投票期（有投票權的人）：vote { target }（−1＝棄票）；系統：closeVote（逾時的人算棄票）
 *     PK 期（平票的人輪流）：say { text }｜pass
 *     猜詞期（出局的白板）：guess { word }｜pass
 *     系統（seat −1）：timeout（目前該動作的人逾時：描述算沉默、投票算棄票、猜詞算放棄）
 *   check(state, seat, text) → { ok, code }（描述有沒有說出自己的詞）
 *   actor(state) → 現在該說話的席位（描述期、PK 期、猜詞期），其他時候 −1
 *   voters(state) → 這次投票有投票權的席位；cands(state) → 可以被投的席位
 *   view(state, seat) → 這個席位看得到的局面（只有自己的詞；經典模式不告訴你是平民還是臥底；seat −1 是觀戰者）
 *   redact(event, seat) → 這個席位看得到的事件（發詞事件只給本人）
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.UCEngine = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ZH = { civ: '平民', spy: '臥底', blank: '白板' };
  var MODES = {
    classic: { id: 'classic', code: 'M01', zh: '經典臥底', en: 'CLASSIC', min: 3, max: 16, def: 7, note: '平民與臥底拿到相近的兩個詞，輪流描述，找出不一樣的人。' },
    blank: { id: 'blank', code: 'M02', zh: '空白謊言', en: 'BLANK LIE', min: 5, max: 16, def: 7, note: '一定有白板：沒有詞的人只能聽別人說話活下去，出局時還能猜詞翻盤。' },
    allspy: { id: 'allspy', code: 'M03', zh: '全員臥底', en: 'ALL UNDERCOVER', min: 4, max: 12, def: 6, note: '每個人的詞都不一樣但彼此相關；沒有陣營，存活與投中都能得分。' },
    flash: { id: 'flash', code: 'M04', zh: '十秒謊言', en: '10-SECOND LIE', min: 4, max: 10, def: 6, note: '每人只有 10 秒描述，沒有自由討論，說完直接投票。' },
    chaos: { id: 'chaos', code: 'M05', zh: '身份失序', en: 'IDENTITY CHAOS', min: 6, max: 16, def: 8, note: '某些回合開始時，所有存活者的詞與身份會重新洗牌。' },
    sync: { id: 'sync', code: 'M06', zh: '默契挑戰', en: 'IN SYNC', min: 2, max: 16, def: 6, note: '沒有臥底，大家拿同一個詞；描述和別人撞在一起就得分。' }
  };
  var ORDER = ['classic', 'blank', 'allspy', 'flash', 'chaos', 'sync'];
  var TABLE = { 3: [2, 1, 0], 4: [3, 1, 0], 5: [4, 1, 0], 6: [4, 1, 1], 7: [5, 1, 1], 8: [5, 2, 1], 9: [6, 2, 1], 10: [7, 2, 1], 11: [8, 2, 1], 12: [8, 3, 1], 13: [9, 3, 1], 14: [10, 3, 1], 15: [11, 3, 1], 16: [11, 4, 1] };
  // blank：白板開關｜blankGuess：白板出局可猜詞｜reveal：出局公開身份｜open：公開票型（誰投誰）｜talk：自由討論
  // rounds：全員臥底／默契挑戰的回合數｜chaos：身份失序每回合洗牌機率｜counts：自訂臥底／白板人數 { spy, blank }
  var RULES = { blank: true, blankGuess: false, reveal: true, open: true, talk: true, talkMax: 2, rounds: 3, chaos: 0.45, counts: null, maxLen: 40 };

  // ───────── 亂數：mulberry32，狀態存在局面裡 ─────────
  function rnd(s) {
    var t = (s.rng = (s.rng + 0x6D2B79F5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(s, a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd(s) * (i + 1)); var x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function mergeRules(mode, r) {
    var o = {}, k; for (k in RULES) o[k] = RULES[k];
    if (mode === 'flash') o.talk = false;
    if (mode === 'blank') { o.blank = true; o.blankGuess = true; }
    if (mode === 'allspy' || mode === 'sync') { o.blank = false; o.blankGuess = false; }
    if (r) for (k in RULES) if (Object.prototype.hasOwnProperty.call(r, k) && r[k] != null) o[k] = r[k];
    if (mode === 'flash') o.talk = false;
    if (mode === 'blank') o.blank = true;
    if (mode === 'allspy' || mode === 'sync') { o.blank = false; o.blankGuess = false; }
    o.rounds = Math.max(1, Math.min(8, +o.rounds || 3));
    o.chaos = Math.max(0, Math.min(1, +o.chaos || 0));
    return o;
  }

  /** 人數配比 */
  function counts(n, mode, rules) {
    mode = MODES[mode] ? mode : 'classic';
    var M = MODES[mode]; n = +n;
    if (!(n >= M.min && n <= M.max)) return null;
    var r = mergeRules(mode, rules);
    if (mode === 'sync') return { civ: n, spy: 0, blank: 0 };
    if (mode === 'allspy') return { civ: 0, spy: n, blank: 0 };
    var t = TABLE[n] || [n - 1, 1, 0], c = { civ: t[0], spy: t[1], blank: t[2] };
    if (mode === 'blank') { c.blank = n >= 10 ? 2 : 1; c.civ = n - c.spy - c.blank; }
    else if (!r.blank) { c.civ += c.blank; c.blank = 0; }
    if (r.counts && mode !== 'blank') {
      var sp = Math.floor(+r.counts.spy), bl = r.blank ? Math.floor(+r.counts.blank || 0) : 0;
      if (sp >= 1 && bl >= 0 && n - sp - bl > sp + bl) c = { civ: n - sp - bl, spy: sp, blank: bl };
    }
    return c;
  }
  /** 自訂人數的範圍（畫面用）：臥底 1..maxSpy，白板 0..maxBlank */
  function limits(n) { var half = Math.ceil(n / 2) - 1; return { maxSpy: Math.max(1, half), maxBlank: Math.max(0, Math.min(2, half - 1)) }; }

  function alive(s) { var o = []; s.seats.forEach(function (p, i) { if (p.alive) o.push(i); }); return o; }
  function nextAlive(s, i) { for (var k = 1; k <= s.n; k++) { var j = (i + k) % s.n; if (s.seats[j].alive) return j; } return -1; }
  function orderFrom(s, start) { var o = [], i = start; if (!s.seats[i].alive) i = nextAlive(s, i); if (i < 0) return o; var first = i; do { o.push(i); i = nextAlive(s, i); } while (i >= 0 && i !== first); return o; }

  function create(o) {
    o = o || {};
    var mode = MODES[o.mode] ? o.mode : 'classic', n = Math.floor(+o.n || MODES[mode].def), rules = mergeRules(mode, o.rules);
    var c = counts(n, mode, rules);
    if (!c) throw new Error('人數不合這個模式：' + n);
    var s = { v: 1, game: 'undercover', mode: mode, n: n, rules: rules, seed: (o.seed >>> 0) || 1, rng: (o.seed >>> 0) || 1,
      seats: [], pair: null, civWord: '', spyWord: '', pool: [], poolUsed: 0,
      round: 0, phase: 'speak', order: [], turn: 0, starter: 0, speeches: [], talkN: {},
      vote: null, pk: null, tie: 0, outs: [], guess: null, shuffles: [], team: 0, winner: null, why: '', log: [], step: 0, counts: c };
    var p = o.pair || { a: '牛奶', b: '豆漿', cat: 'food', lv: 1 };
    s.pair = { a: String(p.a), b: String(p.b), cat: p.cat || '', lv: p.lv || 0, t: p.t || '' };
    s.pool = (o.pool || []).filter(function (x) { return x && x.a && x.b; }).map(function (x) { return { a: String(x.a), b: String(x.b), cat: x.cat || '', lv: x.lv || 0, t: x.t || '' }; });
    var roles = [], k;
    for (k = 0; k < c.civ; k++) roles.push('civ');
    for (k = 0; k < c.spy; k++) roles.push('spy');
    for (k = 0; k < c.blank; k++) roles.push('blank');
    shuffle(s, roles);
    var ev = [];
    if (mode === 'allspy') {
      var ws = (o.words || []).map(String).filter(Boolean), uniq = [];
      ws.forEach(function (w) { if (uniq.indexOf(w) < 0) uniq.push(w); });
      if (uniq.length < n) { [s.pair.a, s.pair.b].forEach(function (w) { if (uniq.indexOf(w) < 0) uniq.push(w); }); }
      while (uniq.length < n) uniq.push(uniq[uniq.length % 2] + (uniq.length + 1));
      shuffle(s, uniq);
      s.words = uniq.slice(0, n);
      for (k = 0; k < n; k++) s.seats.push({ role: 'spy', word: s.words[k], alive: true, score: 0 });
      s.civWord = ''; s.spyWord = '';
    } else if (mode === 'sync') {
      s.civWord = rnd(s) < 0.5 ? s.pair.a : s.pair.b; s.spyWord = '';
      for (k = 0; k < n; k++) s.seats.push({ role: 'civ', word: s.civWord, alive: true, score: 0 });
    } else {
      var flip = rnd(s) < 0.5;
      s.civWord = flip ? s.pair.a : s.pair.b; s.spyWord = flip ? s.pair.b : s.pair.a;
      roles.forEach(function (r) { s.seats.push({ role: r, word: r === 'civ' ? s.civWord : r === 'spy' ? s.spyWord : '', alive: true, score: 0 }); });
    }
    ev.push({ t: 'start', mode: mode, n: n, counts: c });
    s.seats.forEach(function (p, i) { ev.push({ t: 'deal', seat: i, to: [i], secret: { word: p.word, blank: p.role === 'blank' } }); });
    s.starter = Math.floor(rnd(s) * n);
    newRound(s, ev, true);
    push(s, ev);
    return s;
  }
  function push(s, ev) { ev.forEach(function (e) { e.n = s.step++; s.log.push(e); }); if (s.log.length > 1200) s.log.splice(0, s.log.length - 1200); }

  function newRound(s, ev, first) {
    s.round++; s.tie = 0; s.pk = null; s.vote = null; s.talkN = {};
    if (!first) { s.starter = nextAlive(s, s.starter); if (s.starter < 0) s.starter = alive(s)[0] || 0; }
    ev.push({ t: 'round', round: s.round });
    if (s.mode === 'chaos' && !first && s.round >= 2) {
      var force = s.shuffles.length === 0 && s.round >= 3;
      if (force || rnd(s) < s.rules.chaos) reshuffle(s, ev);
    }
    s.order = orderFrom(s, s.starter); s.turn = 0; s.phase = 'speak';
    if (s.order.length) ev.push({ t: 'turn', seat: s.order[0], round: s.round, ctx: 'speak' });
  }
  /** 身份失序：存活者的身份重新分配（各陣營人數不變），換一組新詞 */
  function reshuffle(s, ev) {
    var al = alive(s), roles = al.map(function (i) { return s.seats[i].role; });
    shuffle(s, roles);
    var p = s.pool[s.poolUsed % Math.max(1, s.pool.length)] || null;
    if (p) s.poolUsed++;
    if (p) { var flip = rnd(s) < 0.5; s.civWord = flip ? p.a : p.b; s.spyWord = flip ? p.b : p.a; s.pair = { a: p.a, b: p.b, cat: p.cat, lv: p.lv, t: p.t }; }
    else { var tmp = s.civWord; s.civWord = s.spyWord; s.spyWord = tmp; }
    al.forEach(function (i, k) { var r = roles[k]; s.seats[i].role = r; s.seats[i].word = r === 'civ' ? s.civWord : r === 'spy' ? s.spyWord : ''; });
    s.shuffles.push(s.round);
    ev.push({ t: 'reshuffle', round: s.round });
    al.forEach(function (i) { ev.push({ t: 'deal', seat: i, re: true, to: [i], secret: { word: s.seats[i].word, blank: s.seats[i].role === 'blank' } }); });
  }

  /** 描述有沒有說出自己的詞（或詞裡任何連續兩個字） */
  function check(s, seat, text) {
    var t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    if (!t) return { ok: false, code: 'empty' };
    if (t.length > s.rules.maxLen) return { ok: false, code: 'long' };
    var p = s.seats[seat]; if (!p) return { ok: false, code: 'seat' };
    var w = p.word;
    if (w) {
      var low = t.toLowerCase(), wl = w.toLowerCase();
      if (low.indexOf(wl) >= 0) return { ok: false, code: 'word' };
      if (wl.length >= 3) for (var i = 0; i + 2 <= wl.length; i++) { var g = wl.substr(i, 2); if (/^[a-z0-9]{2}$/.test(g)) continue; if (low.indexOf(g) >= 0) return { ok: false, code: 'part' }; }
    }
    return { ok: true, text: t };
  }

  function actor(s) {
    if (s.phase === 'speak') return s.order[s.turn] == null ? -1 : s.order[s.turn];
    if (s.phase === 'pk') return s.pk && s.pk.seats[s.pk.turn] != null ? s.pk.seats[s.pk.turn] : -1;
    if (s.phase === 'guess') return s.guess ? s.guess.seat : -1;
    return -1;
  }
  function voters(s) { return s.vote ? s.vote.voters.slice() : []; }
  function cands(s) { return s.vote ? s.vote.cands.slice() : []; }

  function startTalkOrVote(s, ev) {
    if (s.mode === 'sync') return syncScore(s, ev);
    if (s.rules.talk) { s.phase = 'talk'; s.talkN = {}; ev.push({ t: 'phase', phase: 'talk', round: s.round }); }
    else startVote(s, ev, null);
  }
  function startVote(s, ev, pkSeats) {
    var al = alive(s), vs, cs;
    if (pkSeats) {
      cs = pkSeats.slice();
      vs = al.filter(function (i) { return cs.indexOf(i) < 0; });
      if (!vs.length) vs = al.slice();   // 全部人都平票：大家都投（不能投自己）
    } else { cs = al.slice(); vs = al.slice(); }
    s.vote = { stage: pkSeats ? 'revote' : 'vote', voters: vs, cands: cs, ballots: {} };
    s.phase = 'vote';
    ev.push({ t: 'phase', phase: 'vote', stage: s.vote.stage, voters: vs.slice(), cands: cs.slice(), round: s.round });
  }
  function closeVote(s, ev) {
    var V = s.vote, tally = {}, list = [];
    V.voters.forEach(function (i) { var tg = V.ballots[i]; if (tg == null) tg = -1; list.push({ from: i, to: tg }); if (tg >= 0) tally[tg] = (tally[tg] || 0) + 1; });
    var top = [], max = 0;
    Object.keys(tally).forEach(function (k) { var v = tally[k]; if (v > max) { max = v; top = [+k]; } else if (v === max) top.push(+k); });
    top.sort(function (a, b) { return a - b; });
    var e = { t: 'tally', stage: V.stage, round: s.round, counts: tally, top: top, max: max, abstain: list.filter(function (x) { return x.to < 0; }).length };
    if (s.rules.open) e.ballots = list;
    else e.anon = list.filter(function (x) { return x.to >= 0; }).map(function (x) { return x.to; });
    ev.push(e);
    s.vote = null;
    if (s.mode === 'allspy') list.forEach(function (x) { if (x.to >= 0 && top.length === 1 && x.to === top[0]) s.seats[x.from].score += 1; });
    if (top.length === 1) return eliminate(s, top[0], max, ev);
    if (top.length === 0 || V.stage === 'revote') {
      ev.push({ t: 'none', round: s.round, why: top.length === 0 ? 'abstain' : 'tie' });
      return afterOut(s, ev);
    }
    // 第一次平票：平票的人再說一句，然後重投
    s.tie++;
    ev.push({ t: 'tie', round: s.round, seats: top.slice() });
    s.pk = { seats: top.slice(), turn: 0 };
    s.phase = 'pk';
    ev.push({ t: 'turn', seat: top[0], round: s.round, ctx: 'pk' });
  }
  function eliminate(s, i, votes, ev) {
    var p = s.seats[i]; p.alive = false;
    var o = { seat: i, round: s.round, role: p.role, word: p.word, votes: votes };
    s.outs.push(o);
    var e = { t: 'out', seat: i, round: s.round, votes: votes };
    if (s.rules.reveal || s.mode === 'allspy') { e.role = p.role; }
    if (s.mode === 'allspy') e.word = p.word;
    ev.push(e);
    if (p.role === 'blank' && s.rules.blankGuess && s.civWord) {
      s.phase = 'guess'; s.guess = { seat: i };
      ev.push({ t: 'turn', seat: i, round: s.round, ctx: 'guess' });
      return;
    }
    afterOut(s, ev);
  }
  function afterOut(s, ev) {
    if (s.mode === 'allspy') {
      alive(s).forEach(function (i) { s.seats[i].score += 1; });
      var al = alive(s);
      if (al.length <= 2 || s.round >= s.rules.rounds) return finish(s, 'solo', al.length <= 2 ? 'final' : 'rounds', ev);
      return newRound(s, ev, false);
    }
    var w = winner(s);
    if (w) return finish(s, w.side, w.why, ev);
    if (s.round >= s.n + 3) return finish(s, countRoles(s).spy > 0 ? 'spy' : 'civ', 'long', ev);
    newRound(s, ev, false);
  }
  function countRoles(s) { var c = { civ: 0, spy: 0, blank: 0 }; s.seats.forEach(function (p) { if (p.alive) c[p.role]++; }); return c; }
  function winner(s) {
    var c = countRoles(s), total = c.civ + c.spy + c.blank;
    if (c.spy === 0 && c.blank === 0) return { side: 'civ', why: 'found' };
    if (c.blank > 0 && total <= 2) return { side: 'blank', why: 'final' };
    if (c.spy > 0 && c.spy >= c.civ + c.blank) return { side: 'spy', why: 'outnumber' };
    if (c.spy === 0 && c.civ === 0 && c.blank > 0) return { side: 'blank', why: 'final' };
    return null;
  }
  function finish(s, side, why, ev) {
    s.phase = 'over'; s.winner = side; s.why = why; s.vote = null; s.pk = null; s.guess = null;
    var e = { t: 'over', winner: side, why: why, round: s.round, civWord: s.civWord, spyWord: s.spyWord,
      roles: s.seats.map(function (p) { return { role: p.role, word: p.word, alive: p.alive, score: p.score }; }) };
    if (s.mode === 'sync') e.team = s.team;
    ev.push(e);
  }

  // ───────── 默契挑戰：描述撞在一起就得分 ─────────
  function norm(t) { return String(t || '').replace(/[\s，。！？、,.!?~～…「」『』"'：:；;（）()\-—]/g, '').toLowerCase(); }
  function grams(t) { var g = {}, n = norm(t); for (var i = 0; i + 2 <= n.length; i++) g[n.substr(i, 2)] = 1; return g; }
  function same(a, b) {
    var x = norm(a), y = norm(b); if (!x || !y) return false;
    if (x === y) return true;
    if (x.length >= 2 && y.indexOf(x) >= 0) return true;
    if (y.length >= 2 && x.indexOf(y) >= 0) return true;
    var ga = grams(a), gb = grams(b), k, hit = 0, na = 0;
    for (k in ga) { na++; if (gb[k]) hit++; }
    return hit >= 2 || (hit >= 1 && na <= 2);
  }
  function syncScore(s, ev) {
    var said = s.speeches.filter(function (x) { return x.round === s.round && x.kind === 'desc' && x.text; });
    var pairs = [], hit = {};
    for (var i = 0; i < said.length; i++) for (var j = i + 1; j < said.length; j++) {
      if (said[i].seat !== said[j].seat && same(said[i].text, said[j].text)) { pairs.push([said[i].seat, said[j].seat]); hit[said[i].seat] = 1; hit[said[j].seat] = 1; }
    }
    Object.keys(hit).forEach(function (k) { s.seats[+k].score += 1; });
    s.team += pairs.length;
    ev.push({ t: 'sync', round: s.round, pairs: pairs, gain: pairs.length, team: s.team });
    if (s.round >= s.rules.rounds) return finish(s, 'team', 'rounds', ev);
    newRound(s, ev, false);
  }
  /** 默契評級：S／A／B／C（每回合可能的最多撞詞對數＝人數−1 當作滿分基準） */
  function syncGrade(s) {
    var best = Math.max(1, (s.n - 1) * s.rules.rounds), r = s.team / best;
    return r >= 0.75 ? 'S' : r >= 0.45 ? 'A' : r >= 0.2 ? 'B' : 'C';
  }

  function advanceSpeak(s, ev) {
    s.turn++;
    if (s.turn < s.order.length) { ev.push({ t: 'turn', seat: s.order[s.turn], round: s.round, ctx: 'speak' }); return; }
    startTalkOrVote(s, ev);
  }
  function advancePk(s, ev) {
    s.pk.turn++;
    if (s.pk.turn < s.pk.seats.length) { ev.push({ t: 'turn', seat: s.pk.seats[s.pk.turn], round: s.round, ctx: 'pk' }); return; }
    var seats = s.pk.seats; s.pk = null;
    startVote(s, ev, seats);
  }

  function apply(s, seat, a) {
    var ev = [], err = null;
    if (!a || !a.t) return { ok: false, code: 'badAction', events: ev };
    if (s.phase === 'over') return { ok: false, code: 'over', events: ev };
    var sys = seat === -1;
    if (!sys && (seat < 0 || seat >= s.n || !s.seats[seat])) return { ok: false, code: 'seat', events: ev };
    var me = sys ? null : s.seats[seat];
    switch (a.t) {
      case 'say': case 'pass': {
        if (s.phase === 'guess' && a.t === 'pass') {
          if (sys || !s.guess || s.guess.seat !== seat) { err = 'notYou'; break; }
          ev.push({ t: 'guess', seat: seat, word: '', ok: false, round: s.round });
          s.guess = null; afterOut(s, ev);
          break;
        }
        if (s.phase !== 'speak' && s.phase !== 'pk') { err = 'phase'; break; }
        if (sys || actor(s) !== seat) { err = 'notYou'; break; }
        var text = '';
        if (a.t === 'say') { var c = check(s, seat, a.text); if (!c.ok) { err = c.code; break; } text = c.text; }
        var kind = s.phase === 'pk' ? 'pk' : 'desc';
        s.speeches.push({ round: s.round, seat: seat, text: text, kind: kind });
        ev.push({ t: 'say', seat: seat, text: text, kind: kind, round: s.round });
        if (s.phase === 'pk') advancePk(s, ev); else advanceSpeak(s, ev);
        break;
      }
      case 'talk': {
        if (s.phase !== 'talk') { err = 'phase'; break; }
        if (sys || !me.alive) { err = 'notAlive'; break; }
        if ((s.talkN[seat] || 0) >= s.rules.talkMax) { err = 'tooMany'; break; }
        var ct = check(s, seat, a.text); if (!ct.ok) { err = ct.code; break; }
        s.talkN[seat] = (s.talkN[seat] || 0) + 1;
        var sp = { round: s.round, seat: seat, text: ct.text, kind: 'talk' };
        if (a.to != null && a.to >= 0 && a.to < s.n) sp.to = a.to;
        s.speeches.push(sp);
        ev.push({ t: 'say', seat: seat, text: ct.text, kind: 'talk', round: s.round, to: sp.to });
        break;
      }
      case 'endTalk': {
        if (s.phase !== 'talk') { err = 'phase'; break; }
        if (!sys && !me.alive) { err = 'notAlive'; break; }
        startVote(s, ev, null);
        break;
      }
      case 'vote': {
        if (s.phase !== 'vote' || !s.vote) { err = 'phase'; break; }
        if (sys || s.vote.voters.indexOf(seat) < 0) { err = 'noVote'; break; }
        if (s.vote.ballots[seat] != null) { err = 'voted'; break; }
        var tg = a.target == null ? -1 : +a.target;
        if (tg !== -1 && (tg === seat || s.vote.cands.indexOf(tg) < 0)) { err = 'badTarget'; break; }
        s.vote.ballots[seat] = tg;
        ev.push({ t: 'voted', seat: seat, round: s.round, to: [seat], secret: { target: tg } });
        if (s.vote.voters.every(function (i) { return s.vote.ballots[i] != null; })) closeVote(s, ev);
        break;
      }
      case 'closeVote': {
        if (!sys) { err = 'sysOnly'; break; }
        if (s.phase !== 'vote' || !s.vote) { err = 'phase'; break; }
        s.vote.voters.forEach(function (i) { if (s.vote.ballots[i] == null) { s.vote.ballots[i] = -1; ev.push({ t: 'voted', seat: i, round: s.round, late: true }); } });
        closeVote(s, ev);
        break;
      }
      case 'guess': {
        if (s.phase !== 'guess' || !s.guess) { err = 'phase'; break; }
        if (sys || s.guess.seat !== seat) { err = 'notYou'; break; }
        var gw = String(a.word == null ? '' : a.word).replace(/\s+/g, '').slice(0, 12);
        var hit = !!gw && gw === s.civWord;
        ev.push({ t: 'guess', seat: seat, word: gw, ok: hit, round: s.round });
        s.guess = null;
        if (hit) { finish(s, 'blank', 'guess', ev); break; }
        afterOut(s, ev);
        break;
      }
      case 'timeout': {
        if (!sys) { err = 'sysOnly'; break; }
        var who = actor(s);
        if ((s.phase === 'speak' || s.phase === 'pk') && who >= 0) {
          var kd = s.phase === 'pk' ? 'pk' : 'desc';
          s.speeches.push({ round: s.round, seat: who, text: '', kind: kd });
          ev.push({ t: 'say', seat: who, text: '', kind: kd, round: s.round, late: true });
          if (s.phase === 'pk') advancePk(s, ev); else advanceSpeak(s, ev);
        } else if (s.phase === 'talk') startVote(s, ev, null);
        else if (s.phase === 'vote') { return apply(s, -1, { t: 'closeVote' }); }
        else if (s.phase === 'guess' && s.guess) {
          ev.push({ t: 'guess', seat: s.guess.seat, word: '', ok: false, round: s.round, late: true });
          s.guess = null; afterOut(s, ev);
        } else err = 'phase';
        break;
      }
      default: err = 'badAction';
    }
    if (err) return { ok: false, code: err, events: [] };
    push(s, ev);
    return { ok: true, events: ev };
  }

  function pub(e) { var o = {}, k; for (k in e) if (k !== 'secret' && k !== 'to') o[k] = e[k]; return o; }
  /** 事件裡的祕密只給該看的人 */
  function redact(e, seat) {
    if (!e.secret) return e;
    if (e.to && e.to.indexOf(seat) >= 0) { var o = pub(e), k; for (k in e.secret) o[k] = e.secret[k]; return o; }
    return pub(e);
  }

  /** 這個席位看得到的局面 */
  function view(s, i) {
    var over = s.phase === 'over';
    var v = {
      game: 'undercover', mode: s.mode, n: s.n, rules: clone(s.rules), counts: clone(s.counts), round: s.round, phase: s.phase,
      actor: actor(s), order: s.order.slice(), turn: s.turn, starter: s.starter,
      cat: s.pair.cat, lv: s.pair.lv,
      seats: s.seats.map(function (p, k) {
        var o = { alive: p.alive, score: p.score };
        var out = null; s.outs.forEach(function (x) { if (x.seat === k) out = x; });
        if (out) { o.outRound = out.round; if (s.rules.reveal || s.mode === 'allspy') o.role = out.role; if (s.mode === 'allspy') o.word = out.word; }
        if (over) { o.role = p.role; o.word = p.word; }
        return o;
      }),
      speeches: clone(s.speeches),
      vote: s.vote ? { stage: s.vote.stage, voters: s.vote.voters.slice(), cands: s.vote.cands.slice(), done: s.vote.voters.filter(function (k) { return s.vote.ballots[k] != null; }) } : null,
      pk: s.pk ? { seats: s.pk.seats.slice(), turn: s.pk.turn } : null,
      guess: s.guess ? { seat: s.guess.seat } : null,
      outs: s.outs.map(function (x) { var o = { seat: x.seat, round: x.round, votes: x.votes }; if (s.rules.reveal || s.mode === 'allspy' || over) o.role = x.role; if (s.mode === 'allspy' || over) o.word = x.word; return o; }),
      shuffles: s.shuffles.slice(), team: s.team, talkN: clone(s.talkN),
      winner: s.winner, why: s.why, me: null
    };
    if (s.mode === 'sync') v.word = s.civWord;   // 默契挑戰：大家同一個詞，不是祕密
    if (i >= 0 && s.seats[i]) {
      var p = s.seats[i];
      v.me = { seat: i, word: p.word, blank: p.role === 'blank', alive: p.alive, score: p.score };
      if (s.vote && s.vote.ballots[i] != null) v.me.ballot = s.vote.ballots[i];
      if (s.mode === 'allspy') v.me.role = 'spy';
      if (s.mode === 'sync') v.me.role = 'civ';
      if (p.role === 'blank') v.me.role = 'blank';
      if (over) v.me.role = p.role;
    }
    if (over) { v.civWord = s.civWord; v.spyWord = s.spyWord; if (s.mode === 'allspy') v.words = s.seats.map(function (p) { return p.word; }); }
    return v;
  }
  /** 現在能做什麼（畫面與測試用） */
  function legal(s, i) {
    var o = [];
    if (s.phase === 'over') return o;
    if ((s.phase === 'speak' || s.phase === 'pk') && actor(s) === i) o.push('say', 'pass');
    if (s.phase === 'talk' && s.seats[i] && s.seats[i].alive) { if ((s.talkN[i] || 0) < s.rules.talkMax) o.push('talk'); o.push('endTalk'); }
    if (s.phase === 'vote' && s.vote && s.vote.voters.indexOf(i) >= 0 && s.vote.ballots[i] == null) o.push('vote');
    if (s.phase === 'guess' && s.guess && s.guess.seat === i) o.push('guess', 'pass');
    return o;
  }

  return {
    ZH: ZH, MODES: MODES, ORDER: ORDER, TABLE: TABLE, RULES: RULES, mergeRules: mergeRules, counts: counts, limits: limits,
    create: create, apply: apply, check: check, actor: actor, voters: voters, cands: cands, view: view, redact: redact, legal: legal,
    same: same, norm: norm, syncGrade: syncGrade, alive: alive, nextAlive: nextAlive, clone: clone, winner: winner, countRoles: countRoles
  };
});
