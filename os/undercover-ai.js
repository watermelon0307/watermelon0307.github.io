/* 餘溫桌遊俱樂部 · 誰是臥底 UNDERCOVER —— AI 玩家（os/undercover-ai.js）
 * 一般 <script>：window.UCAI；Node 可以 require（會順便 require 規則、詞庫與台詞）。
 *
 * 每位 AI 只拿到 UCEngine.view(自己)：自己的詞（白板沒有）、公開的描述與發言、公開的票型、出局者公開的身份、自己的筆記（prof.memo）。
 * 另外只用「公開的常識」：詞庫（每個詞常被怎麼描述）。從不讀別人的詞、身份或整桌局面；最高難度也一樣。
 *
 * 推理：把別人的每句描述拿去比對「自己的詞」與「相近詞」的常見描述（字詞重疊，忽略「的、了、很」這類虛字），
 *   得到「這個人跟我同一個詞」的機率；再用公開的人數配比估計「我自己是不是少數派（臥底）」。
 *   對得上任何一邊的描述才算證據；對不上的（自由發揮的人類或模型描述）不算扣分，免得人類玩家被冤枉。
 * 描述：第一輪偏籠統（兩個詞都適用的特徵），之後漸漸具體；覺得自己是少數派時改說籠統的、往多數人的方向靠（高難度會直接借用多數人那個詞的特徵）。
 *   白板：從大家的描述反推最可能的詞，再用那個詞的籠統特徵混進去；還沒人說話時用很模糊的句子。
 * 投票：懷疑「跟我不同詞」的人（我是臥底時則是去投平民，並跟著大家的懷疑走，比較不會被注意）；空白、太籠統、跟風的描述會加一點分；
 *   難度只改變誤差與能用的推理（相近詞的知識、借詞偽裝），不改變能拿到的資訊。
 * 有語言模型時（畫面決定）：描述交給模型寫，模型同時回報它懷疑誰、覺得自己是不是少數派（寫進這位 AI 自己的筆記，投票時參考）；
 *   輸出一律經過驗證（不能說出自己的詞或詞裡連續兩個字、不能太長、不能照抄別人），不合格就改用詞庫提示。
 *
 * API
 *   PERSONAS、DIFF、guess(人設文字, id) → 人格 id、profile(persona, lv, seed)
 *   analyze(view, prof) → { odd（自己是少數派的機率）, same:{ seat: 跟我同詞的機率 }, info:{ seat: { ev, vague, pass, n } }, civGuess }
 *   describe(view, prof, rnd) → { text, clue }（離線描述，已經過規則檢查；真的說不出來回傳 text ''）
 *   remark(view, prof, rnd) → { text, to } 或 null（自由討論）
 *   vote(view, prof, rnd) → 目標席位（−1 棄票）
 *   guessWord(view, prof) → 白板猜詞
 *   llm(view, prof, kind, names) → { system, prompt, maxTokens }；parse(kind, text, view, prof) → { text, odd:[seats], me } 或 null
 */
(function (root, factory) {
  var req = typeof require === 'function' ? require : null;
  var api = factory(
    (root && root.UCEngine) || (req ? req('./undercover-engine.js') : null),
    (root && root.UCWords) || (req ? req('./undercover-words.js') : null),
    function () { try { return (root && root.UCLines) || (req ? req('./undercover-lines.js') : null); } catch (e) { return null; } }
  );
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.UCAI = api;
})(typeof self !== 'undefined' ? self : this, function (E, W, getLines) {
  'use strict';

  // talk：自由討論愛不愛說話｜follow：跟風｜vague：描述偏籠統｜bold：敢不敢點名
  var PERSONAS = [
    { id: 'tsundere', zh: '傲嬌', talk: 0.55, follow: 0.35, vague: 0.45, bold: 0.6, kw: /(傲嬌|嘴硬|口是心非|彆扭|不坦率)/ },
    { id: 'stoic', zh: '三無', talk: 0.18, follow: 0.5, vague: 0.6, bold: 0.3, kw: /(三無|面無表情|無口|寡言|話少|沉默|淡漠|沒有表情)/ },
    { id: 'schemer', zh: '腹黑', talk: 0.5, follow: 0.3, vague: 0.55, bold: 0.55, kw: /(腹黑|心機|笑裡藏刀|算計|狡猾|城府)/ },
    { id: 'genki', zh: '元氣', talk: 0.8, follow: 0.45, vague: 0.3, bold: 0.6, kw: /(元氣|活潑|開朗|陽光|熱情|有活力|愛笑|樂觀)/ },
    { id: 'airhead', zh: '天然呆', talk: 0.5, follow: 0.6, vague: 0.4, bold: 0.3, kw: /(天然|呆|迷糊|單純|懵|遲鈍|笨拙)/ },
    { id: 'ice', zh: '冰山', talk: 0.25, follow: 0.2, vague: 0.5, bold: 0.5, kw: /(冰山|高冷|冷淡|冷漠|清冷|孤傲|疏離)/ },
    { id: 'dreamy', zh: '電波', talk: 0.55, follow: 0.3, vague: 0.5, bold: 0.4, kw: /(電波|神秘|奇怪|宇宙|外星|夢幻|不可思議|中二)/ },
    { id: 'sharp', zh: '毒舌', talk: 0.7, follow: 0.2, vague: 0.35, bold: 0.8, kw: /(毒舌|刻薄|犀利|嘴賤|吐槽|直言)/ },
    { id: 'gentle', zh: '溫柔', talk: 0.4, follow: 0.55, vague: 0.45, bold: 0.25, kw: /(溫柔|體貼|善良|溫和|治癒|包容|照顧|暖)/ },
    { id: 'imp', zh: '小惡魔', talk: 0.65, follow: 0.3, vague: 0.45, bold: 0.65, kw: /(小惡魔|調皮|捉弄|惡作劇|狡黠|愛逗人)/ },
    { id: 'detective', zh: '偵探系', talk: 0.7, follow: 0.15, vague: 0.35, bold: 0.7, kw: /(偵探|推理|觀察|邏輯|理性|分析|冷靜|精明)/ },
    { id: 'shy', zh: '害羞系', talk: 0.2, follow: 0.7, vague: 0.5, bold: 0.15, kw: /(害羞|內向|膽小|怕生|臉紅|靦腆|社恐)/ }
  ];
  var P = {}; PERSONAS.forEach(function (p) { P[p.id] = p; });
  // noise：判斷誤差｜misread：看錯一句｜other：懂相近詞的常見描述｜bluff：臥底時借用多數人的詞
  var DIFF = [null,
    { lv: 1, zh: 'LV1 新手', noise: 0.9, misread: 0.3, other: 0, bluff: 0, aware: 0.35 },
    { lv: 2, zh: 'LV2 入門', noise: 0.65, misread: 0.18, other: 0.3, bluff: 0.15, aware: 0.55 },
    { lv: 3, zh: 'LV3 普通', noise: 0.45, misread: 0.1, other: 0.6, bluff: 0.35, aware: 0.75 },
    { lv: 4, zh: 'LV4 進階', noise: 0.3, misread: 0.05, other: 0.85, bluff: 0.55, aware: 0.9 },
    { lv: 5, zh: 'LV5 高手', noise: 0.2, misread: 0.02, other: 1, bluff: 0.75, aware: 1 },
    { lv: 6, zh: 'LV6 人格原生', noise: 0.26, misread: 0.03, other: 1, bluff: 0.7, aware: 1, persona: true }
  ];

  function hash(s) { s = String(s || ''); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function guess(text, id) {
    var t = String(text || ''), hit = PERSONAS.filter(function (p) { return p.kw.test(t); });
    if (hit.length) return hit[hash(id) % hit.length].id;
    return PERSONAS[hash(id || t) % PERSONAS.length].id;
  }
  function profile(persona, lv, seed) { return { persona: P[persona] ? persona : 'gentle', lv: Math.max(1, Math.min(6, +lv || 3)), seed: seed >>> 0 || 1, memo: {} }; }
  function per(prof) { return P[prof.persona] || P.gentle; }
  function dif(prof) { return DIFF[prof.lv] || DIFF[3]; }
  function lines() { var L = getLines(); return L && L.line ? L : null; }
  function line(prof, key, vars, rnd) { var L = lines(); var s = L ? L.line(prof.persona, key, vars || {}, rnd) : ''; return s || ''; }
  function gauss(r) { var u = 1 - r(), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function sig(x) { return 1 / (1 + Math.exp(-x)); }
  function seatName(i) { return (i + 1) + '號'; }

  // ───────── 字詞比對（忽略虛字） ─────────
  var STOP = '的了是很有在我你他她它會就也都吧啊呢嗎個這那和與跟說要不沒常太更還又再把被讓給對著過們之其所而一些點樣種得地喔哦呀啦嘛欸耶哈嗯';
  var STOPSET = {}; for (var si = 0; si < STOP.length; si++) STOPSET[STOP.charAt(si)] = 1;
  var NORM = /[\s，。！？、,.!?~～…「」『』"'：:；;（）()\-—*#]/g;
  var GC = {}, GN = 0;
  function grams(t) {
    var k = String(t || ''); if (GC[k]) return GC[k];
    var n = k.replace(NORM, '').toLowerCase(), g = {}, c = 0;
    for (var i = 0; i + 2 <= n.length; i++) { var a = n.charAt(i), b = n.charAt(i + 1); if (STOPSET[a] || STOPSET[b]) continue; var x = a + b; if (!g[x]) { g[x] = 1; c++; } }
    var o = { g: g, c: c, s: n };
    if (++GN > 6000) { GC = {}; GN = 1; }   // 用計數，不要每次 Object.keys（詞庫大了會變成平方時間）
    GC[k] = o; return o;
  }
  /** 描述 d 對上提示 c 的程度 0..1 */
  function match(d, c) {
    var D = grams(d), C = grams(c);
    if (!D.s || !C.s) return 0;
    if (C.s.length >= 2 && D.s.indexOf(C.s) >= 0) return 1;
    if (!C.c || !D.c) return 0;
    var hit = 0, k; for (k in C.g) if (D.g[k]) hit++;
    if (!hit) return 0;
    return Math.max(hit / C.c, 0.7 * hit / D.c);
  }
  function best(d, list) { var m = 0; for (var i = 0; i < list.length; i++) { var v = match(d, list[i]); if (v > m) { m = v; if (m >= 1) break; } } return m; }

  // ───────── 推理 ─────────
  function lastShuffle(view) { return view.shuffles && view.shuffles.length ? view.shuffles[view.shuffles.length - 1] : 0; }
  function descs(view) {
    var from = lastShuffle(view);
    return view.speeches.filter(function (x) { return (x.kind === 'desc' || x.kind === 'pk') && x.round >= from; });
  }
  /** 白板（或想偽裝的臥底）：從大家的描述反推最可能的詞 */
  /* 反查索引：兩字詞片 → 哪些詞的哪條提示有它。詞庫有上千個詞，逐一比對一次要好幾秒（iPad 會卡住），
     用索引只看真的有共同詞片的提示，分數和逐一 match() 完全一樣（clue 是 desc 的子字串時詞片必然全中 → 1）。 */
  var IXS = [];
  function invIndex(cand) {
    for (var q = 0; q < IXS.length; q++) if (IXS[q].cand === cand) return IXS[q];
    var ix = {}, cc = {}, zero = [];
    for (var wi = 0; wi < cand.length; wi++) {
      var cl = cand[wi].clues || [];
      for (var ci = 0; ci < cl.length && ci < 1000; ci++) {
        var C = grams(cl[ci]), key = wi * 1000 + ci;
        if (!C.c) { if (C.s.length >= 2) zero.push([wi, C.s]); continue; }
        cc[key] = C.c;
        for (var g in C.g) (ix[g] || (ix[g] = [])).push(key);
      }
    }
    var o = { cand: cand, ix: ix, cc: cc, zero: zero };
    IXS.push(o); if (IXS.length > 4) IXS.shift();
    return o;
  }
  var LASTSC = { k: '', tot: null };
  function scoreWords(cand, ds) {
    var sig = cand.length + '|' + ds.map(function (x) { return x.text; }).join('\u0001');
    if (LASTSC.cand === cand && LASTSC.k === sig) return LASTSC.tot;
    var I = invIndex(cand), tot = {};
    for (var j = 0; j < ds.length; j++) {
      var D = grams(ds[j].text); if (!D.s) continue;
      var hits = {}, bestBy = {}, k, key;
      if (D.c) for (k in D.g) { var P = I.ix[k]; if (!P) continue; for (var p = 0; p < P.length; p++) { key = P[p]; hits[key] = (hits[key] || 0) + 1; } }
      for (key in hits) {
        var h = hits[key], m = Math.max(h / I.cc[key], 0.7 * h / D.c), wi = Math.floor(key / 1000);
        if (m > 1) m = 1;
        if (!(bestBy[wi] >= m)) bestBy[wi] = m;
      }
      for (var z = 0; z < I.zero.length; z++) if (D.s.indexOf(I.zero[z][1]) >= 0) bestBy[I.zero[z][0]] = 1;
      for (k in bestBy) tot[k] = (tot[k] || 0) + bestBy[k];
    }
    LASTSC = { cand: cand, k: sig, tot: tot };
    return tot;
  }
  function inferWord(view, exclude) {
    var ds = descs(view).filter(function (x) { return x.text && (!view.me || x.seat !== view.me.seat); });
    if (!ds.length || !W) return null;
    var cand = W.words(view.cat || '') || [], bestW = null, bestS = 0, second = 0;
    if (!cand.length) cand = W.words('');
    var tot = scoreWords(cand, ds), idx = Object.keys(tot).map(Number).sort(function (x, y) { return x - y; });
    for (var i = 0; i < idx.length; i++) {
      var w = cand[idx[i]]; if (!w || (exclude && exclude[w.word])) continue;
      var sc = tot[idx[i]];
      if (sc > bestS) { second = bestS; bestS = sc; bestW = w.word; } else if (sc > second) second = sc;
    }
    if (!bestW || bestS < 0.6) return null;
    return { word: bestW, score: bestS, margin: bestS - second };
  }
  function analyze(view, prof) {
    var me = view.me ? view.me.seat : -1, D = dif(prof), r = rng(prof, 'an|' + view.round + '|' + view.phase);
    var word = view.me && view.me.word, blank = !!(view.me && view.me.blank);
    var K = word && W ? W.clueSet(word) : { s: [], own: [], other: [], partners: [] };
    var info = {}, same = {};
    var ds = descs(view);
    var civGuess = null;
    if (blank) civGuess = inferWord(view, null);
    var refOwn = K.own, refS = K.s, refOther = K.other;
    if (blank && civGuess && W) { var C2 = W.clueSet(civGuess.word); refOwn = C2.own; refS = C2.s; refOther = C2.other; }
    ds.forEach(function (x) {
      if (x.seat === me) return;
      var I = info[x.seat] || (info[x.seat] = { ev: 0, vague: 0, pass: 0, n: 0, spec: 0, echo: 0 });
      I.n++;
      if (!x.text) { I.pass++; I.ev -= 0.22; return; }
      var own = best(x.text, refOwn), sh = best(x.text, refS), ot = best(x.text, refOther) * D.other * (0.6 + 0.4 * r());
      if (r() < D.misread) { var tmp = own; own = ot; ot = tmp; }
      I.ev += own - ot;
      if (sh >= 0.5 && own < 0.34 && ot < 0.34) I.vague++;
      if (own >= 0.67) I.spec++;
      // 跟前面某個人說得幾乎一樣：跟風
      ds.forEach(function (y) { if (y !== x && y.seat !== x.seat && y.round === x.round && y.text && E && E.same(y.text, x.text) && view.speeches.indexOf(y) < view.speeches.indexOf(x)) I.echo++; });
    });
    Object.keys(info).forEach(function (k) { var I = info[k]; same[k] = sig(2.6 * I.ev + gauss(r) * D.noise * 0.6); });
    // 自己是不是少數派：用公開的人數配比當先驗
    var c = view.counts || { civ: 1, spy: 0, blank: 0 }, n = Math.max(2, view.n), odd = 0;
    if (!blank && view.mode !== 'sync' && view.mode !== 'allspy' && c.spy > 0) {
      var qC = (c.civ - 1) / (n - 1), qS = (c.spy - 1) / (n - 1), lc = Math.log(c.civ / (c.civ + c.spy)), ls = Math.log(c.spy / (c.civ + c.spy));
      Object.keys(info).forEach(function (k) {
        var I = info[k]; if (Math.abs(I.ev) < 0.15) return;
        var p = same[k];
        lc += Math.log(p * qC + (1 - p) * (1 - qC) + 1e-6);
        ls += Math.log(p * qS + (1 - p) * (1 - qS) + 1e-6);
      });
      odd = 1 / (1 + Math.exp(lc - ls));
      odd = odd * D.aware + (c.spy / (c.civ + c.spy)) * (1 - D.aware);
      var memo = prof.memo[view.round] || prof.memo[view.round - 1];
      if (memo && memo.me != null) odd = 0.65 * odd + 0.35 * (memo.me / 100);
    }
    return { odd: odd, same: same, info: info, civGuess: civGuess, K: K };
  }

  function rng(prof, tag) {
    var t = hash(prof.seed + '|' + tag) || 1;
    return function () { t = (t + 0x6D2B79F5) >>> 0; var x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  }
  function said(view) { var o = {}; view.speeches.forEach(function (x) { if (x.text) o[E ? E.norm(x.text) : x.text] = 1; }); return o; }
  function okText(view, text) {
    if (!text) return false;
    if (!view.me || !view.me.word) return true;
    var w = view.me.word.toLowerCase(), t = String(text).toLowerCase();
    if (t.indexOf(w) >= 0) return false;
    if (w.length >= 3) for (var i = 0; i + 2 <= w.length; i++) { var g = w.substr(i, 2); if (/^[a-z0-9]{2}$/.test(g)) continue; if (t.indexOf(g) >= 0) return false; }
    return true;
  }
  function choose(rnd, arr, used) {
    var fresh = arr.filter(function (c) { return !used[E ? E.norm(c) : c]; });
    var pool = fresh.length ? fresh : arr;
    return pool.length ? pool[Math.floor(rnd() * pool.length)] : '';
  }
  function wrapUp(view, prof, clue, key, rnd, who) {
    if (!clue) return '';
    for (var k = 0; k < 4; k++) {
      var t = line(prof, key, { clue: clue, who: who }, rnd);
      if (t && t.indexOf(clue) >= 0 && okText(view, t) && t.length <= 40) return t;
    }
    return okText(view, clue) ? clue : '';
  }

  /** 離線描述 */
  function describe(view, prof, rnd) {
    rnd = rnd || rng(prof, 'say|' + view.round + '|' + (view.pk ? 'pk' : 'd'));
    var A = analyze(view, prof), D = dif(prof), pp = per(prof), used = said(view);
    var word = view.me && view.me.word, round = view.round, K = A.K, pool, mode = 'wrap', clue = '';
    var cat = view.cat || '';
    if (view.mode === 'sync') {
      // 默契挑戰：越「大眾」的描述越容易撞在一起 → 偏好清單前面的提示
      var all = K.s.concat(K.own), top = all.slice(0, Math.max(2, Math.ceil(all.length * 0.5)));
      clue = top.length ? top[Math.floor(rnd() * top.length)] : choose(rnd, W ? W.vague(cat) : [], {});
      return finalize(view, prof, clue, 'wrap', rnd, '');
    }
    if (!word) {
      // 白板：推得出大家的詞就用它的籠統特徵；推不出來就說很模糊的話或跟著別人說
      var g = A.civGuess;
      if (g && W) { var C = W.clueSet(g.word); pool = C.s.concat(g.margin > 1 ? C.own.slice(0, 1) : []); clue = choose(rnd, pool, used); mode = 'vague'; }
      if (!clue) {
        var ds = descs(view).filter(function (x) { return x.text && x.seat !== view.me.seat; });
        if (ds.length && rnd() < 0.45) { var d = ds[Math.floor(rnd() * ds.length)]; var v1 = choose(rnd, W ? W.vague(cat) : ['很常見'], used); var t1 = wrapUp(view, prof, v1, 'echo', rnd, seatName(d.seat)); if (t1) return { text: t1, clue: v1 }; }
        clue = choose(rnd, W ? W.vague(cat) : ['很常見'], used); mode = 'vague';
      }
      return finalize(view, prof, clue, mode, rnd, '');
    }
    var odd = A.odd, specific = round <= 1 ? 0.12 : round === 2 ? 0.38 : 0.6;
    specific *= (1 - (pp.vague - 0.45)) * (1 - odd) * (1 - odd);   // 越懷疑自己是少數派，越不敢說具體
    if (view.pk) specific = Math.min(0.9, specific + 0.25);   // PK：要說服大家，說具體一點
    if (odd > 0.45 && view.mode !== 'allspy') {
      // 覺得自己是少數派：說籠統的；高難度借用多數人那個詞的特徵
      var partner = null, bestP = -1;
      K.partners.forEach(function (w) { var sc = 0; descs(view).forEach(function (x) { if (x.text && x.seat !== view.me.seat && W) sc += best(x.text, W.clueSet(w).own); }); if (sc > bestP) { bestP = sc; partner = w; } });
      if (partner && bestP > 0.5 && rnd() < D.bluff && W) { var PC = W.clueSet(partner); clue = choose(rnd, PC.own.filter(function (c) { return K.s.indexOf(c) < 0; }), used); mode = 'wrap'; }
      if (!clue) { clue = choose(rnd, K.s, used); mode = rnd() < 0.5 ? 'vague' : 'wrap'; }
    } else {
      pool = rnd() < specific ? K.own : K.s;
      clue = choose(rnd, pool, used) || choose(rnd, K.s.concat(K.own), used);
    }
    if (!clue) clue = choose(rnd, W ? W.vague(cat) : ['很常見'], used);
    return finalize(view, prof, clue, view.pk ? 'pk' : mode, rnd, '');
  }
  function finalize(view, prof, clue, key, rnd, who) {
    var t = wrapUp(view, prof, clue, key, rnd, who);
    if (!t) {
      var alt = W ? W.vague(view.cat || '').filter(function (c) { return okText(view, c); }) : [];
      clue = alt.length ? alt[Math.floor(rnd() * alt.length)] : '';
      t = clue;
    }
    return { text: t, clue: clue };
  }

  /** 自由討論：有把握才點名；被點名就辯解；沒想法可能只說一句或不說 */
  var WHY = { vague: '說得太模糊', odd: '方向跟大家不一樣', echo: '一直在跟別人的話', spec: '說得太具體', pass: '一直不太說話' };
  function mentions(view, round) {
    var m = {};
    view.speeches.forEach(function (x) {
      if (x.kind !== 'talk' || x.round !== round) return;
      if (x.to != null) { m[x.to] = (m[x.to] || 0) + 1; return; }
      var re = /(\d{1,2})\s*號/g, k; while ((k = re.exec(x.text))) { var s = +k[1] - 1; if (s >= 0 && s < view.n) m[s] = (m[s] || 0) + 1; }
    });
    return m;
  }
  function suspicion(view, prof, A, rnd, cands) {
    var me = view.me ? view.me.seat : -1, D = dif(prof), pp = per(prof), M = mentions(view, view.round), score = {};
    var memo = prof.memo[view.round] || {};
    cands.forEach(function (j) {
      if (j === me) return;
      var I = A.info[j] || { ev: 0, vague: 0, pass: 0, n: 0, spec: 0, echo: 0 }, p = A.same[j] == null ? 0.5 : A.same[j], s;
      if (view.mode === 'allspy') s = 0.5 - Math.min(0.4, 0.1 * I.vague) + 0.15 * I.pass;
      else s = 1 - p;
      if (A.odd > 0.6 && view.mode !== 'allspy' && view.me && !view.me.blank) s = 1 - p + 0.25 * (I.spec || 0);   // 我是臥底：投平民，特別是說得很具體的人
      s += 0.12 * Math.min(2, I.vague) + 0.18 * Math.min(2, I.pass) + 0.08 * Math.min(2, I.echo);
      s += pp.follow * 0.22 * Math.min(3, M[j] || 0);
      if (memo.odd && memo.odd.indexOf(j) >= 0) s += 0.3;
      s += gauss(rnd) * (0.12 + D.noise * 0.35);
      score[j] = s;
    });
    return score;
  }
  function remark(view, prof, rnd) {
    rnd = rnd || rng(prof, 'talk|' + view.round + '|' + (view.talkN && view.me ? view.talkN[view.me.seat] || 0 : 0));
    if (!view.me || !view.me.alive) return null;
    var pp = per(prof), A = analyze(view, prof), me = view.me.seat;
    var al = []; view.seats.forEach(function (s, i) { if (s.alive && i !== me) al.push(i); });
    var M = mentions(view, view.round);
    if ((M[me] || 0) >= 1 && rnd() < 0.75) { var d = line(prof, 'defend', {}, rnd); if (d) return { text: d, to: null, kind: 'defend' }; }
    if (rnd() > pp.talk + 0.15) return null;
    var sc = suspicion(view, prof, A, rnd, al), top = -1, tv = -9, sum = 0, n = 0;
    Object.keys(sc).forEach(function (k) { sum += sc[k]; n++; if (sc[k] > tv) { tv = sc[k]; top = +k; } });
    var avg = n ? sum / n : 0;
    if (top >= 0 && tv - avg > 0.18 + (1 - pp.bold) * 0.25) {
      var I = A.info[top] || {}, why = I.pass ? WHY.pass : I.echo ? WHY.echo : I.vague ? WHY.vague : (A.odd > 0.6 && I.spec) ? WHY.spec : WHY.odd;
      if ((M[top] || 0) >= 1 && rnd() < 0.5) { var ag = line(prof, 'agree', { who: seatName(top) }, rnd); if (ag) return { text: ag, to: top, kind: 'agree' }; }
      var t = line(prof, 'suspect', { who: seatName(top), why: why }, rnd);
      if (t) return { text: t, to: top, kind: 'suspect' };
    }
    if (rnd() < 0.5) { var c = line(prof, 'calm', {}, rnd); if (c) return { text: c, to: null, kind: 'calm' }; }
    return null;
  }
  function vote(view, prof, rnd) {
    rnd = rnd || rng(prof, 'vote|' + view.round + '|' + (view.vote ? view.vote.stage : ''));
    var me = view.me ? view.me.seat : -1, cs = (view.vote ? view.vote.cands : []).filter(function (j) { return j !== me; });
    if (!cs.length) return -1;
    var D = dif(prof), A = analyze(view, prof), sc = suspicion(view, prof, A, rnd, cs), top = cs[0], tv = -99;
    cs.forEach(function (j) { if (sc[j] > tv) { tv = sc[j]; top = j; } });
    if (rnd() < D.misread * 0.6) top = cs[Math.floor(rnd() * cs.length)];
    return top;
  }
  /** 白板猜詞：排出最像的幾個詞；難度越高、證據越明顯，越常猜第一名（不保證猜中） */
  function guessWord(view, prof) {
    var r = rng(prof, 'guess|' + view.round), D = dif(prof), tried = {}, top = [];
    for (var k = 0; k < 3; k++) { var g = inferWord(view, tried); if (!g) break; top.push(g); tried[g.word] = 1; }
    if (top.length) {
      var conf = Math.min(1, top[0].margin / 2.5), pTop = 0.1 + 0.4 * conf * (0.4 + D.lv / 10);
      if (r() < pTop || top.length === 1) return top[0].word;
      return top[1 + Math.floor(r() * (top.length - 1))].word;
    }
    var w = W ? W.words(view.cat || '') : [];
    return w.length ? w[hash(prof.seed + '|' + view.round) % w.length].word : '';
  }

  // ───────── 語言模型（畫面負責呼叫，這裡只組提示與驗證） ─────────
  var STYLE = {
    tsundere: '傲嬌：嘴硬、常用「哼」「才不是」，其實很在意', stoic: '三無：極短、平淡、幾乎沒有語氣詞', schemer: '腹黑：笑笑的、話裡有話',
    genki: '元氣：活潑、驚嘆號多', airhead: '天然呆：慢半拍、有點離題但很可愛', ice: '冰山：冷淡、簡潔', dreamy: '電波：奇妙的比喻、宇宙感',
    sharp: '毒舌：直接、愛吐槽但不惡毒', gentle: '溫柔：柔和、體貼', imp: '小惡魔：調皮、愛逗人', detective: '偵探系：講線索與推理', shy: '害羞系：吞吞吐吐、常用「那個……」'
  };
  function llm(view, prof, kind, names) {
    names = names || [];
    var me = view.me ? view.me.seat : -1, nm = function (i) { return (i + 1) + '號' + (names[i] ? '（' + names[i] + '）' : ''); };
    var ds = descs(view), lines2 = [];
    ds.forEach(function (x) { lines2.push('第' + x.round + '輪 ' + nm(x.seat) + (x.kind === 'pk' ? '〔平票加賽〕' : '') + '：' + (x.text || '（沉默）')); });
    view.speeches.filter(function (x) { return x.kind === 'talk' && x.round === view.round; }).forEach(function (x) { lines2.push('〔討論〕' + nm(x.seat) + '：' + x.text); });
    var rules = '你在玩派對遊戲「誰是臥底」。每人拿到一個詞：多數人（平民）的詞相同，少數人（臥底）拿到相近但不同的詞' + (view.counts && view.counts.blank ? '，還有人沒有詞（白板）' : '') + '。' +
      '大家輪流用一句話描述自己的詞，不能說出詞本身、詞裡任何連續兩個字、諧音、拼音或外語翻譯。' + (view.mode === 'classic' || view.mode === 'chaos' || view.mode === 'flash' || view.mode === 'blank' ? '你不知道自己是平民還是臥底，只能從別人的描述推測。' : '') +
      '本局 ' + view.n + ' 人：' + (view.counts ? '平民 ' + view.counts.civ + '、臥底 ' + view.counts.spy + (view.counts.blank ? '、白板 ' + view.counts.blank : '') : '') + '。';
    var who = '你是 ' + nm(me) + '，個性：' + (STYLE[prof.persona] || STYLE.gentle) + '。說話像真人玩家，口語、自然，不要解釋規則，不要提到自己是 AI。';
    var A = analyze(view, prof);
    if (kind === 'guess') {
      return { system: rules + '你是被淘汰的白板，有一次機會猜平民的詞，猜中就翻盤。只輸出你猜的詞（2～6 個字），不要任何其他文字。',
        prompt: '大家的描述：\n' + (lines2.join('\n') || '（沒有）') + '\n\n平民的詞最可能是什麼？只輸出詞語。', maxTokens: 20 };
    }
    var word = view.me && view.me.word;
    var hint;
    if (view.mode === 'sync') { rules = '你在玩合作遊戲「默契挑戰」：大家拿到同一個詞，輪流用很短的詞描述它，描述跟別人一樣就得分。不能說出詞本身或詞裡任何連續兩個字。'; hint = '用 2～6 個字說出大家最可能想到的特徵，越大眾越好。'; }
    else if (!word) hint = '你是白板，沒有詞。從別人的描述推測大家的詞，說一句籠統、不會出錯的描述混進去' + (ds.length ? '' : '（你是第一個說的，說得非常模糊）') + '。';
    else if (view.round <= 1) hint = '第一輪：說兩個相近詞都可能有的特徵，不要太具體。';
    else hint = A.odd > 0.6 ? '你的詞好像跟多數人不一樣：說得籠統一點，往大家描述的方向靠，別露餡。' : '可以稍微具體一點，讓同伴認出你，但別讓臥底猜到你的詞。';
    if (view.pk) hint = '你在平票加賽：再說一句描述，說服大家你跟多數人是同一邊。';
    var fmt = '只輸出 JSON：{"say":"你的描述（4～18 個字）","odd":[你最懷疑拿到不同詞的座號數字，最多兩個],"me":你覺得自己是少數派的機率 0～100}';
    return {
      system: rules + who + fmt,
      prompt: (word ? '你的詞：「' + word + '」' : '你是白板，沒有詞。') + (view.cat && W && W.CAT && W.CAT[view.cat] ? '\n本局主題：' + W.CAT[view.cat].zh : '') +
        '\n第 ' + view.round + ' 輪。\n目前的發言：\n' + (lines2.join('\n') || '（你是第一個）') + '\n\n' + hint + '\n不要重複別人說過的描述。' + fmt,
      maxTokens: 120
    };
  }
  function parse(kind, text, view, prof) {
    text = String(text || '').trim();
    if (!text) return null;
    if (kind === 'guess') {
      var g = text.replace(/[「」『』"'`。．.！!？?\s]/g, '').replace(/^(我猜|答案是|應該是|是)/, '').slice(0, 8);
      return g ? { text: g } : null;
    }
    var obj = null, m = text.match(/\{[\s\S]*\}/);
    if (m) { try { obj = JSON.parse(m[0]); } catch (e) { obj = null; } }
    var say = obj && typeof obj.say === 'string' ? obj.say : (obj ? '' : text.split('\n')[0]);
    say = String(say || '').replace(/^["「『\s]+|["」』\s]+$/g, '').replace(/^(我的描述|描述)[:：]/, '').trim();
    if (!say || say.length > 28 || say.length < 2) return null;
    if (!okText(view, say)) return null;
    var used = said(view); if (used[E ? E.norm(say) : say]) return null;
    if (/(作為|身為).{0,4}(AI|人工智慧|模型)/i.test(say)) return null;
    var odd = obj && Array.isArray(obj.odd) ? obj.odd.map(function (x) { return (+x) - 1; }).filter(function (x) { return x >= 0 && x < view.n && (!view.me || x !== view.me.seat); }).slice(0, 2) : [];
    var me = obj && obj.me != null && isFinite(+obj.me) ? Math.max(0, Math.min(100, +obj.me)) : null;
    if (prof) { var mm = prof.memo[view.round] || (prof.memo[view.round] = {}); if (odd.length) mm.odd = odd; if (me != null) mm.me = me; }
    return { text: say, odd: odd, me: me };
  }

  return { PERSONAS: PERSONAS, DIFF: DIFF, STYLE: STYLE, guess: guess, profile: profile, analyze: analyze, describe: describe, remark: remark, vote: vote, guessWord: guessWord, llm: llm, parse: parse, match: match, inferWord: inferWord };
});
