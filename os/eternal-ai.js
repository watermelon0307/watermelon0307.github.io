/* 永夜圓桌 ETERNAL NIGHT —— AI 玩家（os/eternal-ai.js）
 * 一般 <script>：window.ENAI；Node 可以 require。
 *
 * 資訊隔離：每個函式只吃 ENEngine.view(state, seat) 給「這一位」的局面——自己的身份、自己的秘密情報、
 * 公開發言、公開投票、公開任務結果、自己的筆記。拿不到別人的身份、別人的私人推理、未公開的任務牌。
 *
 * 推理方式：把「誰是永夜」的所有可能組合列出來（10 人 4 永夜也只有 210 種），
 *   先用自己的情報刪掉不可能的組合（任務失敗張數不可能多於隊上的永夜人數），
 *   再用任務結果、投票、提案、點名與發言當證據替每個組合加權，最後得到每個人是永夜的機率。
 *   難度：Lv1 新手只看結果與當下發言、容易誤判｜Lv2 會記投票｜Lv3 會看提案與人際關聯｜Lv4 多輪推理、辨識矛盾｜Lv5 綜合機率與陣營策略
 *
 * API（v＝view，prof＝profile(...)，rnd＝回傳 [0,1) 的函式）
 *   PERSONAS / LEVELS / profile(persona, lv, seed)
 *   think(v, prof) → { p:[每人是永夜的機率], clean(team) }        pub(v) → 只用公開資訊的機率（桌上大家大概怎麼看每個人）
 *   act(v, prof, rnd) → 這一刻要做的動作（選人／投票／任務／點名／筆記／查驗／裁決／建議），沒事做回傳 null
 *   pick / vote / quest / mark / check / guess / hint / yieldCrown / note
 *   speech(v, prof, rnd, ctx?) → 要說的話的意圖 { keys:[…], vars, target, stance }；line(intent, prof, rnd, names) → 台詞（用 ENLines）
 *   wantsTalk(v, prof, rnd) → 補充發言意圖或 null
 *   react(v, prof, kind, rnd) → 事件後的反應意圖（afterOk／afterFail／eventReact／judgeThink／勝負）
 *   prompt(v, prof, intent, names) → { system, prompt }（給語言模型，只含這一位看得到的東西）；parse(text, v) → 可用的一句話或 ''
 *   summary(v, prof, names) → 賽後復盤用的推理摘要；prophetScore(v, prof) → 永夜方估計每個人像預言者的程度
 *   mentions(text, names, n) → 發言裡提到誰、是懷疑還是信任
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ENAI = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PERSONAS = [
    { id: 'analyst', zh: '理性分析型', play: '統計投票紀錄與任務結果' },
    { id: 'schemer', zh: '腹黑型', play: '虛構立場、設置推理陷阱' },
    { id: 'tsundere', zh: '傲嬌型', play: '喜歡反駁其他玩家的推論' },
    { id: 'stoic', zh: '三無型', play: '發言簡短，依靠證據判斷' },
    { id: 'natural', zh: '天然型', play: '容易誤判，偶爾意外發現線索' },
    { id: 'leader', zh: '領導型', play: '主動整理資訊、主持討論' },
    { id: 'dreamy', zh: '電波型', play: '提出意想不到的推理角度' },
    { id: 'steady', zh: '沉穩型', play: '保留判斷，觀察多輪再發言' }
  ];
  var PBY = {}; PERSONAS.forEach(function (p) { PBY[p.id] = p; });
  // talk：每次輪到時開口的機率｜why：當隊長時說明理由｜contra：反駁傾向｜wild：亂槍打鳥｜noise：額外誤判｜late：前期少下結論｜voteUp：評論別人的票
  var PSTYLE = {
    analyst: { talk: .92, why: .85, contra: .05, wild: 0, noise: 0, late: 0, voteUp: .35, frame: .5 },
    schemer: { talk: .82, why: .6, contra: .15, wild: 0, noise: 0, late: 0, voteUp: .2, frame: .85 },
    tsundere: { talk: .86, why: .5, contra: .35, wild: 0, noise: .02, late: 0, voteUp: .25, frame: .6 },
    stoic: { talk: .5, why: .3, contra: 0, wild: 0, noise: -.02, late: 0, voteUp: .1, frame: .4 },
    natural: { talk: .8, why: .4, contra: .05, wild: .1, noise: .08, late: 0, voteUp: .3, frame: .3 },
    leader: { talk: 1, why: 1, contra: .1, wild: 0, noise: 0, late: 0, voteUp: .3, frame: .6 },
    dreamy: { talk: .72, why: .45, contra: .1, wild: .25, noise: .05, late: 0, voteUp: .15, frame: .5 },
    steady: { talk: .62, why: .7, contra: 0, wild: 0, noise: -.01, late: .5, voteUp: .2, frame: .45 }
  };
  // noise：機率誤差｜wv：投票證據權重｜wp：提案證據｜wm：點名與發言證據｜flip：投票失手｜temp：裁決隨機程度｜coord：永夜協調失敗牌｜hide：預言者藏身
  var LV = {
    1: { zh: '新手', note: '主要根據當前發言判斷，容易誤判', noise: .24, wv: 0, wp: 0, wm: 1.4, flip: .2, temp: 2.5, coord: .5, hide: 0, now: .25 },
    2: { zh: '普通', note: '記住組隊與投票紀錄', noise: .12, wv: .5, wp: 0, wm: .8, flip: .09, temp: 1.3, coord: .75, hide: 0, now: .08 },
    3: { zh: '進階', note: '分析玩家之間的行為關聯', noise: .06, wv: 1, wp: .6, wm: .7, flip: .05, temp: .8, coord: .9, hide: .25, now: 0 },
    4: { zh: '專家', note: '多輪推理、辨識矛盾與虛假身份', noise: .03, wv: 1, wp: 1, wm: .6, flip: .03, temp: .5, coord: 1, hide: .45, now: 0 },
    5: { zh: '大師', note: '綜合機率、歷史行為及陣營策略', noise: 0, wv: 1, wp: 1, wm: .5, flip: .01, temp: .35, coord: 1, hide: .6, now: 0 }
  };
  var LEVELS = [1, 2, 3, 4, 5].map(function (k) { return { lv: k, zh: LV[k].zh, note: LV[k].note }; });
  var ROLE_WORDS = ['星之預言者', '預言者', '守燈人', '白銀騎士', '黎明信使', '終幕裁決者', '裁決者', '偽星魔女', '魔女', '無影君主', '君主', '失序幽靈', '幽靈', '黑月使徒', '使徒', '身份牌', '身分牌'];

  function hash(s) { s = String(s); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function jit(prof, key, i) { return (hash(prof.seed + '|' + key + '|' + i) / 4294967296) * 2 - 1; }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function sameSet(a, b) { if (a.length !== b.length) return false; for (var i = 0; i < a.length; i++) if (b.indexOf(a[i]) < 0) return false; return true; }
  function bits(a) { var m = 0; for (var i = 0; i < a.length; i++) m |= 1 << a[i]; return m; }
  function pop(m) { var c = 0; while (m) { m &= m - 1; c++; } return c; }
  function seatsIn(m, n) { var o = []; for (var i = 0; i < n; i++) if ((m >> i) & 1) o.push(i); return o; }
  function R(rnd) { return typeof rnd === 'function' ? rnd : Math.random; }

  function profile(persona, lv, seed) {
    var id = PSTYLE[persona] ? persona : 'steady';
    var k = clamp(lv | 0 || 3, 1, 5);
    return { persona: id, lv: k, seed: (seed >>> 0) || hash(id + k), S: PSTYLE[id], L: LV[k] };
  }

  // ───────── 發言裡提到誰：「4號」或名字；同一句裡有懷疑字眼＝懷疑，有信任字眼＝信任 ─────────
  var NEG = /懷疑|可疑|不信|反對|有問題|說謊|謊|奇怪|怪怪|不對勁|矛盾|嫌疑|不放心|問題|換掉|拿掉|踢掉|永夜|壞人|黑/;
  var POS = /信任|相信|可靠|乾淨|好人|放心|支持|沒問題|站在|保他|保證|清白/;
  function mentions(text, names, n) {
    var out = [], t = String(text || '');
    if (!t) return out;
    var parts = t.split(/[。！？!?；;\n]|，(?=[^，]*[懷信相支反])/);
    parts.forEach(function (part) {
      var who = [];
      var re = /(\d{1,2})\s*號/g, m;
      while ((m = re.exec(part))) { var k = (m[1] | 0) - 1; if (k >= 0 && k < n && who.indexOf(k) < 0) who.push(k); }
      if (names) for (var i = 0; i < n; i++) { var nm = names[i]; if (nm && nm.length >= 2 && part.indexOf(nm) >= 0 && who.indexOf(i) < 0) who.push(i); }
      if (!who.length) return;
      var neg = NEG.test(part), pos = POS.test(part);
      var pol = neg && !pos ? -1 : pos && !neg ? 1 : neg && pos ? (part.search(NEG) < part.search(POS) ? -1 : 1) : 0;
      if (pol) who.forEach(function (k) { out.push({ seat: k, pol: pol }); });
    });
    return out;
  }

  function tagsOf(s, names, n) { return Array.isArray(s.tags) ? s.tags : mentions(s.text, names, n); }
  // 意圖 → 公開的點名標記
  function tags(it) {
    if (!it || it.vars.who == null) return [];
    var neg = ['accuse', 'oppose', 'judgePick'], pos = ['trust'];
    for (var i = 0; i < it.keys.length; i++) { if (neg.indexOf(it.keys[i]) >= 0) return [{ seat: it.vars.who, pol: -1 }]; if (pos.indexOf(it.keys[i]) >= 0) return [{ seat: it.vars.who, pol: 1 }]; }
    return [];
  }

  // ───────── 證據的可能性模型 ─────────
  function questLik(f, k, need, q, size) {
    if (f > k) return 0;
    if (k === 0) return 1;
    var p0 = need >= 2 && k === 1 ? .55 : q === 0 ? (size <= 2 ? .3 : .2) : .1;
    if (f === 0) return p0;
    var tot = 0, w = 0;
    for (var j = 1; j <= k; j++) { var x = need >= 2 ? (j === 2 ? .75 : j === 1 ? .15 : .1) : (j === 1 ? .8 : j === 2 ? .15 : .05); tot += x; if (j === f) w = x; }
    return (1 - p0) * w / tot;
  }
  function voteLik(approve, vn, tn, inside, a) {
    var pa = vn ? (tn >= 1 ? .85 : a >= 5 ? .5 : .35) : (inside ? .88 : a >= 5 ? .95 : .6);
    return approve ? pa : 1 - pa;
  }

  function evidence(v, prof, names) {
    var ev = { res: [], props: [], marks: [], talk: [] };
    v.results.forEach(function (r) { ev.res.push({ m: bits(r.team), f: r.fails, need: r.need, q: r.q, size: r.team.length }); });
    v.history.forEach(function (h) { ev.props.push({ m: bits(h.team), leader: h.leader, co: h.co, votes: h.votes, a: h.a, q: h.q }); });
    v.marks.forEach(function (m) { ev.marks.push({ seat: m.seat, target: m.target, pol: m.kind === 'trust' ? 1 : -1, w: 1 }); });
    var nm = names || null;
    v.speeches.forEach(function (s) {
      var now = s.q === v.q && s.a === v.attempt;
      tagsOf(s, nm, v.n).forEach(function (x) { if (x.seat !== s.seat) ev.talk.push({ seat: s.seat, target: x.seat, pol: x.pol, now: now }); });
    });
    return ev;
  }

  // 列出所有可能的永夜組合並加權（對數空間，避免連乘下溢）
  function worldsOf(v, prof, opt) {
    opt = opt || {};
    var n = v.n, K = v.split[1], me = v.me && !opt.pub ? v.me.seat : -1;
    var L = prof ? prof.L : LV[3];
    var mustN = 0, mustD = 0, xor = [];
    if (me >= 0) {
      if (v.me.side === 'night') mustN |= 1 << me; else mustD |= 1 << me;
      v.me.intel.forEach(function (x) { if (x.as === 'night') mustN |= 1 << x.seat; else if (x.as === 'dawn') mustD |= 1 << x.seat; });
      var stars = v.me.intel.filter(function (x) { return x.as === 'star'; }).map(function (x) { return x.seat; });
      if (stars.length === 2) xor.push(bits(stars));
      else if (stars.length === 1) mustD |= 1 << stars[0];
    }
    var ev = opt.ev || evidence(v, prof, opt.names);
    var wv = opt.hard ? 0 : L.wv, wp = opt.hard ? 0 : L.wp, wm = opt.hard ? 0 : L.wm;
    var list = [], idx = [], i;
    for (i = 0; i < K; i++) idx.push(i);
    while (true) {
      var m = 0; for (i = 0; i < K; i++) m |= 1 << idx[i];
      var okW = (m & mustN) === mustN && (m & mustD) === 0;
      for (var x = 0; okW && x < xor.length; x++) if (pop(m & xor[x]) !== 1) okW = false;
      if (okW) {
        var lw = 0, j, h;
        for (j = 0; j < ev.res.length && lw > -Infinity; j++) { var r = ev.res[j], ql = questLik(r.f, pop(m & r.m), r.need, r.q, r.size); lw = ql > 0 ? lw + Math.log(ql) : -Infinity; }
        if (lw > -Infinity) {
          if (wv > 0) for (j = 0; j < ev.props.length; j++) {
            h = ev.props[j]; if (!h.votes) continue;
            var tn = pop(m & h.m);
            for (var s = 0; s < n; s++) { if (s === me || h.votes[s] == null) continue; lw += wv * Math.log(voteLik(h.votes[s], (m >> s) & 1, tn, ((h.m >> s) & 1) || s === h.leader, h.a)); }
          }
          if (wp > 0) for (j = 0; j < ev.props.length; j++) { h = ev.props[j]; if ((m >> h.leader) & 1 && h.co < 0) lw += wp * Math.log(pop(m & h.m) >= 1 ? 1 : .35); }
          if (wm > 0) {
            ev.marks.forEach(function (k) { var a = (m >> k.seat) & 1, b = (m >> k.target) & 1; if (a && b) lw += wm * Math.log(k.pol < 0 ? .35 : 1.6); else if (!a && b) lw += wm * Math.log(k.pol < 0 ? 1.15 : .85); });
            ev.talk.forEach(function (k) { var a = (m >> k.seat) & 1, b = (m >> k.target) & 1, wt = wm * (k.now ? 1 + L.now * 4 : .5); if (a && b) lw += wt * Math.log(k.pol < 0 ? .6 : 1.3); else if (!a && b) lw += wt * Math.log(k.pol < 0 ? 1.12 : .9); });
          }
          list.push([m, lw]);
        }
      }
      var t = K - 1; while (t >= 0 && idx[t] === n - K + t) t--;
      if (t < 0) break;
      idx[t]++; for (var u = t + 1; u < K; u++) idx[u] = idx[u - 1] + 1;
    }
    if (!list.length && !opt.hard) return worldsOf(v, prof, { pub: opt.pub, hard: true, names: opt.names });
    var mx = -Infinity; list.forEach(function (w) { if (w[1] > mx) mx = w[1]; });
    var tot = 0; list.forEach(function (w) { w[1] = Math.exp(w[1] - mx); tot += w[1]; });
    return { list: list, tot: tot || 1 };
  }

  function think(v, prof, names) {
    prof = prof || profile('steady', 3, 1);
    var W = worldsOf(v, prof, { names: names }), n = v.n, me = v.me ? v.me.seat : -1;
    var p = []; for (var i = 0; i < n; i++) p.push(0);
    W.list.forEach(function (w) { for (var i = 0; i < n; i++) if ((w[0] >> i) & 1) p[i] += w[1] / W.tot; });
    var raw = p.slice(), L = prof.L, noise = Math.max(0, L.noise + prof.S.noise);
    var key = 'p' + v.q + '.' + v.attempt;
    for (i = 0; i < n; i++) {
      if (i === me || raw[i] < .001 || raw[i] > .999) continue;
      p[i] = clamp(raw[i] + noise * jit(prof, key, i), .01, .99);
    }
    // 新手被當下的發言牽著走
    if (L.now > 0) v.speeches.forEach(function (s) {
      if (s.q !== v.q || s.a !== v.attempt || s.seat === me) return;
      tagsOf(s, names, n).forEach(function (x) { if (x.seat !== me && raw[x.seat] > .001 && raw[x.seat] < .999) p[x.seat] = clamp(p[x.seat] - x.pol * L.now, .01, .99); });
    });
    return {
      p: p, raw: raw, me: me, worlds: W.list.length,
      clean: function (team) { var m = bits(team), c = 0; W.list.forEach(function (w) { if (!(w[0] & m)) c += w[1]; }); return c / W.tot; },
      nightOn: function (team) { var m = bits(team), c = 0; W.list.forEach(function (w) { c += pop(w[0] & m) * w[1]; }); return c / W.tot; }
    };
  }
  // 只用公開資訊：桌上一般人大概怎麼看每個人
  function pub(v, prof, names) {
    var W = worldsOf(v, prof || profile('analyst', 4, 1), { pub: true, names: names }), p = [];
    for (var i = 0; i < v.n; i++) p.push(0);
    W.list.forEach(function (w) { for (var i = 0; i < v.n; i++) if ((w[0] >> i) & 1) p[i] += w[1] / W.tot; });
    return p;
  }

  // ───────── 陣營工具 ─────────
  function isNight(v) { return v.me && v.me.side === 'night'; }
  function mates(v) { return v.me.intel.filter(function (x) { return x.as === 'night'; }).map(function (x) { return x.seat; }); }
  function knownNight(v) { return isNight(v) ? [v.me.seat].concat(v.me.role === 'ghost' ? [] : mates(v)) : []; }
  function needFails(v) { return v.q === v.twoFail ? 2 : 1; }
  function combos(pool, k, cb) {
    var n = pool.length; if (k > n) return; if (k === 0) { cb([]); return; }
    var idx = []; for (var i = 0; i < k; i++) idx.push(i);
    while (true) {
      cb(idx.map(function (j) { return pool[j]; }));
      var t = k - 1; while (t >= 0 && idx[t] === n - k + t) t--;
      if (t < 0) break; idx[t]++; for (var u = t + 1; u < k; u++) idx[u] = idx[u - 1] + 1;
    }
  }

  // ───────── 選人 ─────────
  function pick(v, prof, rnd, names) {
    rnd = R(rnd);
    var P = v.pick; if (!P) return [];
    var me = v.me.seat, n = v.n, k = P.count, fixed = P.fixed || [], pool = [], torn = v.tornActive ? v.torn : null;
    for (var i = 0; i < n; i++) if (fixed.indexOf(i) < 0) pool.push(i);
    var B = think(v, prof, names);
    if (!isNight(v)) {
      var best = null, bs = -1, tag = 'pk' + v.q + '.' + v.attempt;
      combos(pool, k, function (c) {
        var team = fixed.concat(c);
        if (torn && sameSet(torn, team)) return;
        var sc = prof.lv >= 3 ? B.clean(team) : team.reduce(function (a, j) { return a * (j === me ? 1 : 1 - B.p[j]); }, 1);
        if (team.indexOf(me) >= 0) sc *= 1.05;
        sc *= 1 + .04 * jit(prof, tag, bits(c));
        if (sc > bs) { bs = sc; best = c; }
      });
      if (prof.S.wild && rnd() < prof.S.wild * .5 && best && best.length > 1) {
        var out = pool.filter(function (j) { return best.indexOf(j) < 0; });
        if (out.length) best[best.length - 1] = out[Math.floor(rnd() * out.length)];
      }
      return best || pool.slice(0, k);
    }
    // 永夜：隊上放剛好夠讓任務失敗的同伴，其他位置給桌上最被信任的人
    var KN = knownNight(v), want = needFails(v), have = fixed.filter(function (j) { return KN.indexOf(j) >= 0; }).length;
    var PP = pub(v, prof, names), team = [];
    var nightPool = KN.filter(function (j) { return pool.indexOf(j) >= 0; }).sort(function (a, b) { return (a === me ? -1 : 0) - (b === me ? -1 : 0) || PP[a] - PP[b]; });
    if (v.me.role === 'ghost') nightPool = pool.indexOf(me) >= 0 ? [me] : [];
    var addN = Math.max(0, Math.min(want - have, k));
    if (k >= 2 && want === 1 && have === 0 && rnd() < .12 && prof.lv >= 3) addN = 1;
    for (i = 0; i < nightPool.length && team.length < addN; i++) team.push(nightPool[i]);
    var rest = pool.filter(function (j) { return team.indexOf(j) < 0 && KN.indexOf(j) < 0; }).sort(function (a, b) { return PP[a] - PP[b] + .05 * (jit(prof, 'np' + v.q + v.attempt, a) - jit(prof, 'np' + v.q + v.attempt, b)); });
    while (team.length < k && rest.length) team.push(rest.shift());
    var extra = pool.filter(function (j) { return team.indexOf(j) < 0; });
    while (team.length < k && extra.length) team.push(extra.shift());
    if (torn && sameSet(torn, fixed.concat(team))) {
      // 和被撕毀的名單一樣：把最後一位非同伴換成下一個人
      var swap = pool.filter(function (j) { return team.indexOf(j) < 0; });
      for (var z = team.length - 1; z >= 0 && swap.length; z--) if (KN.indexOf(team[z]) < 0 || z === 0) { team[z] = swap[0]; break; }
    }
    return team;
  }
  function yieldCrown(v, prof, rnd) {
    rnd = R(rnd);
    if (!v.pick || !v.pick.canYield) return false;
    var nx = (v.leader + 1) % v.n;
    if (isNight(v)) return mates(v).indexOf(nx) >= 0 && rnd() < .7;
    var B = think(v, prof);
    return B.p[nx] < .2 && rnd() < .15;
  }

  // ───────── 投票 ─────────
  function bestClean(v, B, need) {
    var me = v.me.seat, pool = [], best = 0;
    for (var i = 0; i < v.n; i++) if (i !== me) pool.push(i);
    combos(pool, Math.max(0, need - 1), function (c) { var x = B.clean(c.concat([me])); if (x > best) best = x; });
    return best;
  }
  function stance(v, prof, names) {
    var team = v.vote ? v.vote.team : v.team, me = v.me.seat, a = v.attempt;
    if (!team || !team.length) return { approve: true, why: 'none' };
    if (isNight(v)) {
      var KN = knownNight(v), nn = team.filter(function (j) { return KN.indexOf(j) >= 0; }).length, need = needFails(v);
      var lit = v.lit;
      if (nn >= need) return { approve: true, why: 'dirty' };
      if (nn >= 1) return { approve: jit(prof, 'nv' + v.q + a, 0) > -.2, why: 'partial' };
      if (a >= 5) return { approve: prof.lv >= 3 && lit < 2, why: 'hammer' };
      // 乾淨的隊伍：新手永夜多半反對（容易露餡），高手會照晨曦的樣子投
      var th = prof.lv >= 4 ? (v.q === 0 ? -.25 : 0) : prof.lv >= 3 ? (v.q === 0 ? -.2 : .2) : (v.q === 0 ? .1 : .4);
      return { approve: jit(prof, 'nv' + v.q + a, 1) > th, why: 'clean' };
    }
    var B = think(v, prof, names), pc = B.clean(team);
    if (a >= 5) return { approve: true, why: 'hammer', pc: pc };
    var best = bestClean(v, B, team.length), r = [0, .8, .76, .66, .5][a] || .5;
    var appr = pc >= .7 || pc >= Math.max(.22, best * r);
    // 預言者藏身：看得出有問題，但不關鍵的時候不一定每次都擋（只有一個永夜、永夜還沒拿到兩盞、也不是最後一次提案）
    if (!appr && v.me.role === 'prophet' && prof.L.hide > 0 && v.broken < 2 && v.lit < 2 && B.nightOn(team) < 1.2) {
      var hp = (v.q === 0 ? .5 : .3) * prof.L.hide * (v.n <= 6 ? 1.2 : 1);
      if ((jit(prof, 'hide' + v.q + a, 0) + 1) / 2 < hp) appr = true;
    }
    return { approve: appr, why: appr ? 'ok' : 'risky', pc: pc, best: best };
  }
  function vote(v, prof, rnd, names) {
    rnd = R(rnd);
    var st = stance(v, prof, names), ap = st.approve;
    if (rnd() < prof.L.flip) ap = !ap;
    if (v.attempt >= 5 && !isNight(v)) ap = true;
    return ap;
  }

  // ───────── 任務牌 ─────────
  function quest(v, prof, rnd) {
    rnd = R(rnd);
    if (!isNight(v)) return true;
    var me = v.me.seat, team = v.play ? v.play.team : v.team, need = needFails(v);
    if (v.broken >= 2 || v.lit >= 2) return false;
    if (v.me.role === 'ghost') return rnd() < (need >= 2 ? .6 : .85) ? false : true;
    var KN = knownNight(v).filter(function (j) { return team.indexOf(j) >= 0; }).sort(function (a, b) { return a - b; });
    if (rnd() > prof.L.coord) return rnd() < .7 ? false : true;
    if (need >= 2) { if (KN.length < 2) return prof.lv >= 3 ? true : rnd() < .5; return KN.indexOf(me) >= 2; }
    if (KN.indexOf(me) > 0) return true;
    if (v.q === 0 && prof.lv >= 4 && team.length <= 2 && rnd() < .25) return true;
    return false;
  }

  // ───────── 點名、查驗、筆記 ─────────
  function argmax(a, skip) { var b = -1, bv = -Infinity; for (var i = 0; i < a.length; i++) if (!skip || !skip(i)) { if (a[i] > bv) { bv = a[i]; b = i; } } return b; }
  function argmin(a, skip) { return argmax(a.map(function (x) { return -x; }), skip); }
  function mark(v, prof, rnd, names) {
    rnd = R(rnd);
    var me = v.me.seat, kind = v.mark ? v.mark.kind : 'accuse';
    if (isNight(v)) {
      var KN = knownNight(v), PP = pub(v, prof, names);
      if (kind === 'trust') {
        var m = mates(v).filter(function (j) { return PP[j] < .45; });
        if (v.me.role !== 'ghost' && m.length && rnd() < .35) return m[0];
        return argmin(PP, function (i) { return i === me || KN.indexOf(i) >= 0; });
      }
      if (prof.lv >= 3) { var ps = prophetScore(v, prof, names); return argmax(ps.map(function (x, i) { return x + PP[i]; }), function (i) { return i === me || KN.indexOf(i) >= 0; }); }
      return argmax(PP.map(function (x, i) { return x + .3 * jit(prof, 'mk' + v.q, i); }), function (i) { return i === me || KN.indexOf(i) >= 0; });
    }
    var B = think(v, prof, names);
    return kind === 'trust' ? argmin(B.p, function (i) { return i === me; }) : argmax(B.p, function (i) { return i === me; });
  }
  function check(v, prof, rnd, names) {
    rnd = R(rnd);
    if (!v.me || !v.me.herald || !v.me.herald.can) return -1;
    if (prof.lv <= 1 && rnd() < .5) return -1;
    var B = think(v, prof, names), me = v.me.seat, best = -1, bs = -1;
    for (var i = 0; i < v.n; i++) {
      if (i === me || B.raw[i] < .001 || B.raw[i] > .999) continue;
      var nx1 = (v.leader + 1) % v.n, nx2 = (v.leader + 2) % v.n;
      var sc = B.raw[i] * (1 - B.raw[i]) + (i === nx1 || i === nx2 ? .05 : 0) + .02 * jit(prof, 'ck', i);
      if (prof.lv <= 1) sc = rnd();
      if (sc > bs) { bs = sc; best = i; }
    }
    return best;
  }
  function note(v, prof, rnd, names) {
    var B = think(v, prof, names), me = v.me.seat, nm = nameFn(names);
    var hi = argmax(B.p, function (i) { return i === me; }), lo = argmin(B.p, function (i) { return i === me; });
    if (isNight(v)) {
      var PP = pub(v, prof, names), KN = knownNight(v);
      var tg = argmax(PP, function (i) { return KN.indexOf(i) >= 0; });
      return tg >= 0 ? '桌上最被懷疑的是' + nm(tg) + '，我要讓大家繼續這樣想。' : '保持低調。';
    }
    return '最懷疑' + nm(hi) + '（' + Math.round(B.p[hi] * 100) + '%），最信任' + nm(lo) + '。';
  }

  // ───────── 終幕：誰最像預言者（永夜方用自己知道的同伴來評分） ─────────
  // 某次提案當下（只用那時的公開資訊）桌上怎麼看：用來判斷誰的判斷「準得不自然」
  function cut(v, q, a) {
    var o = {}, k; for (k in v) o[k] = v[k];
    o.results = v.results.filter(function (r) { return r.q < q; });
    o.history = v.history.filter(function (h) { return h.q < q || (h.q === q && h.a < a); });
    o.speeches = v.speeches.filter(function (s) { return s.q < q || (s.q === q && s.a <= a); });
    o.marks = v.marks.filter(function (m) { return m.q <= q; });
    o.q = q; o.attempt = a;
    return o;
  }
  function prophetScore(v, prof, names) {
    var n = v.n, KN = knownNight(v), sc = [], i, NM = bits(KN), memo = {};
    for (i = 0; i < n; i++) sc.push(0);
    function at(q, a) {
      var key = q + '.' + a; if (memo[key]) return memo[key];
      var W = worldsOf(cut(v, q, a), prof, { pub: true, names: names }), p = [];
      for (var k = 0; k < n; k++) p.push(0);
      W.list.forEach(function (w) { for (var k = 0; k < n; k++) if ((w[0] >> k) & 1) p[k] += w[1] / W.tot; });
      return (memo[key] = { p: p, clean: function (team) { var m = bits(team), c = 0; W.list.forEach(function (w) { if (!(w[0] & m)) c += w[1]; }); return c / W.tot; } });
    }
    function early(q) { return q === 0 ? 1.4 : q === 1 ? 1.15 : .85; }
    function surprise(p) { return Math.max(0, 1 - p * 1.6); }
    v.history.forEach(function (h) {
      var dirty = (bits(h.team) & NM) !== 0, w = (h.a >= 5 ? .35 : 1) * early(h.q), P = at(h.q, h.a), pc = P.clean(h.team);
      if (h.votes) for (i = 0; i < n; i++) {
        if (h.votes[i] == null) continue;
        sc[i] += w * (dirty ? (h.votes[i] ? -.6 : .5 + pc) : (h.votes[i] ? .12 : -.3 * pc));
      }
      if (h.co < 0) sc[h.leader] += early(h.q) * (dirty ? -.8 : .3 + .8 * (1 - pc));
    });
    v.marks.forEach(function (m) {
      var tn = KN.indexOf(m.target) >= 0, P = at(m.q, 1);
      if (m.kind === 'accuse') sc[m.seat] += 1.2 * (tn ? .4 + .9 * surprise(P.p[m.target]) : -.25);
      else sc[m.seat] += 1.2 * (tn ? -.7 : .1);
    });
    v.speeches.forEach(function (s) {
      var c = 0, P = null;
      tagsOf(s, names, n).forEach(function (x) {
        if (c >= 2) return; c++;
        var tn = KN.indexOf(x.seat) >= 0;
        if (tn && x.pol < 0) { P = P || at(s.q, s.a); sc[s.seat] += early(s.q) * (.3 + .8 * surprise(P.p[x.seat])); }
        else if (tn && x.pol > 0) sc[s.seat] -= .5;
        else if (!tn && x.pol < 0) sc[s.seat] -= .15;
      });
    });
    for (i = 0; i < n; i++) if (KN.indexOf(i) >= 0) sc[i] = -99;
    return sc;
  }
  function guess(v, prof, rnd, names) {
    rnd = R(rnd);
    var sc = prophetScore(v, prof, names), me = v.me.seat;
    (v.me.hints || []).forEach(function (h) { if (h.target >= 0 && h.target < v.n) sc[h.target] += .5; });
    var T = prof.L.temp, mx = -Infinity, i;
    for (i = 0; i < v.n; i++) if (i !== me && sc[i] > mx) mx = sc[i];
    var w = [], tot = 0;
    for (i = 0; i < v.n; i++) { var x = i === me || sc[i] < -50 ? 0 : Math.exp((sc[i] - mx) / T); w.push(x); tot += x; }
    var r = rnd() * tot;
    for (i = 0; i < v.n; i++) { r -= w[i]; if (r <= 0 && w[i] > 0) return i; }
    return argmax(sc, function (k) { return k === me; });
  }
  function hint(v, prof, rnd, names) {
    var sc = prophetScore(v, prof, names);
    return argmax(sc.map(function (x, i) { return x + .2 * jit(prof, 'hint', i); }), function (i) { return i === v.me.seat || i === v.judge; });
  }

  // ───────── 這一刻要做什麼 ─────────
  function act(v, prof, rnd, names) {
    rnd = R(rnd);
    var L = v.me ? v.me.legal : [];
    if (!L || !L.length) return null;
    if (L.indexOf('check') >= 0) { var c = check(v, prof, rnd, names); if (c >= 0) return { t: 'check', target: c }; }
    if (L.indexOf('yield') >= 0 && yieldCrown(v, prof, rnd)) return { t: 'yield' };
    if (L.indexOf('pick') >= 0) return { t: 'pick', team: pick(v, prof, rnd, names) };
    if (L.indexOf('vote') >= 0) return { t: 'vote', approve: vote(v, prof, rnd, names) };
    if (L.indexOf('quest') >= 0) return { t: 'quest', success: quest(v, prof, rnd) };
    if (L.indexOf('mark') >= 0) return { t: 'mark', target: mark(v, prof, rnd, names) };
    if (L.indexOf('note') >= 0) return { t: 'note', text: note(v, prof, rnd, names) };
    if (L.indexOf('guess') >= 0) return { t: 'guess', target: guess(v, prof, rnd, names) };
    if (L.indexOf('hint') >= 0) { var already = (v.me.hints || []).some(function (h) { return h.seat === v.me.seat; }); if (!already) return { t: 'hint', target: hint(v, prof, rnd, names) }; }
    return null;
  }

  // ───────── 發言意圖 ─────────
  function nameFn(names) { return function (i) { return names && names[i] ? names[i] : (i + 1) + '號'; }; }
  function accusedNow(v, me, names) {
    var hit = 0;
    v.speeches.forEach(function (s) { if (s.q === v.q && s.a === v.attempt && s.seat !== me) tagsOf(s, names, v.n).forEach(function (x) { if (x.seat === me && x.pol < 0) hit++; }); });
    v.marks.forEach(function (m) { if (m.q === v.q && m.target === me && m.kind === 'accuse') hit++; });
    return hit;
  }
  function said(v, me, ctx) { return v.speeches.filter(function (s) { return s.seat === me && s.q === v.q && s.a === v.attempt && (!ctx || s.ctx === ctx); }); }
  function speech(v, prof, rnd, ctx, names) {
    rnd = R(rnd);
    ctx = ctx || (v.pass ? v.pass.ctx : v.free ? 'free' : 'speak');
    var me = v.me.seat, S = prof.S, team = v.team || [], night = isNight(v);
    var B = think(v, prof, names), PP = night ? pub(v, prof, names) : null;
    var view = night ? PP : B.p;  // 永夜在檯面上假裝只用公開資訊推理
    var KN = knownNight(v);
    var oath = v.pass && v.pass.oath === me;
    var it = { keys: [], vars: {}, target: -1, stance: 'neutral', ctx: ctx };
    function others(fn) { var o = []; for (var i = 0; i < v.n; i++) if (i !== me && fn(i)) o.push(i); return o; }
    function worst(list) { var b = -1, bv = -1; list.forEach(function (i) { if (night && KN.indexOf(i) >= 0) return; if (view[i] > bv) { bv = view[i]; b = i; } }); return b; }
    function best(list) { var b = -1, bv = 2; list.forEach(function (i) { if (view[i] < bv) { bv = view[i]; b = i; } }); return b; }
    var quietP = 1 - S.talk;
    if (ctx === 'echo') {
      var tg = rnd() < .5 ? worst(others(function () { return true; })) : best(others(function (i) { return !night || KN.indexOf(i) < 0 || rnd() < .3; }));
      if (tg < 0 || rnd() < quietP * .6) { it.keys = ['quiet']; return it; }
      it.target = tg; it.vars.who = tg; it.keys = [view[tg] > .5 ? 'accuse' : 'trust']; it.short = true; return it;
    }
    if (ctx === 'duel') {
      var d = v.event && v.event.duel ? v.event.duel : [], opp = d[0] === me ? d[1] : d[0];
      var accusedMe = accusedNow(v, me, names) > 0;
      if (opp == null || opp < 0) { it.keys = ['unsure']; return it; }
      it.target = opp; it.vars.who = opp;
      if (accusedMe && rnd() < .5) { it.keys = ['defend']; return it; }
      var hostile = night ? KN.indexOf(opp) < 0 : B.p[opp] > .4;
      it.keys = [hostile ? 'accuse' : 'trust']; it.stance = hostile ? 'oppose' : 'support'; return it;
    }
    if (ctx === 'final') { it.keys = [rnd() < .5 ? 'picked' : 'support']; it.stance = 'support'; return it; }
    if (ctx === 'reason') {
      var mine = v.me.votes && v.me.votes.length ? v.me.votes[v.me.votes.length - 1] : true;
      if (mine) { it.keys = ['support']; it.stance = 'support'; return it; }
      var w = worst(team.filter(function (i) { return i !== me; }));
      if (w >= 0 && view[w] > .35) { it.keys = ['oppose']; it.vars.who = w; it.target = w; } else it.keys = ['opposeSoft'];
      it.stance = 'oppose'; return it;
    }
    // 一般發言（speak）與補充發言（free）
    var isLeader = v.leader === me || v.co === me;
    if (ctx === 'speak' && isLeader && v.pass && v.pass.order[0] === me || oath && isLeader) {
      it.keys = ['propose']; it.vars.team = team.slice(); it.stance = 'support';
      if (oath || rnd() < S.why) it.keys.push('proposeWhy');
      if (v.attempt >= 4 && rnd() < .6) { it.keys.push('hammer'); it.vars.n = v.attempt; }
      return it;
    }
    if (accusedNow(v, me, names) > 0 && rnd() < .7) { it.keys = ['defend']; it.stance = 'defend'; return it; }
    if (ctx === 'speak' && rnd() < quietP && !oath && !(S.late && v.q < 2 && rnd() < S.late)) { it.keys = ['quiet']; return it; }
    if (S.late && v.q < 2 && rnd() < S.late) { it.keys = ['unsure']; return it; }
    var st = stance(v, prof, names);
    if (team.length) {
      var onTeam = team.indexOf(me) >= 0;
      var w2 = worst(team.filter(function (i) { return i !== me; }));
      if (!st.approve) {
        var hide = v.me.role === 'prophet' && rnd() < prof.L.hide;
        if (w2 >= 0 && view[w2] > .3 && !hide) { it.keys = ['oppose']; it.vars.who = w2; it.target = w2; }
        else it.keys = ['opposeSoft'];
        it.stance = 'oppose';
      } else {
        it.stance = 'support';
        if (onTeam && rnd() < .5) it.keys = ['picked'];
        else if (rnd() < .3) { var b2 = best(team.filter(function (i) { return i !== me && (!night || KN.indexOf(i) < 0 || rnd() < .4); })); if (b2 >= 0) { it.keys = ['trust']; it.vars.who = b2; it.target = b2; } else it.keys = ['support']; }
        else it.keys = [onTeam ? 'picked' : 'support'];
        if (!onTeam && ctx === 'speak' && rnd() < .15) it.keys = ['notPicked'];
      }
      // 第二句：點名最可疑的隊外人、評論別人的票、提醒否決次數
      if (rnd() < .45 + (prof.lv >= 3 ? .15 : 0)) {
        var cand = others(function (i) { return team.indexOf(i) < 0 && (!night || KN.indexOf(i) < 0); });
        var w3 = worst(cand);
        if (S.wild && rnd() < S.wild) { var all = others(function (i) { return !night || KN.indexOf(i) < 0; }); w3 = all[Math.floor(rnd() * all.length)]; }
        var hide2 = v.me.role === 'prophet' && rnd() < prof.L.hide;
        if (w3 >= 0 && view[w3] > .55 && it.keys.indexOf('oppose') < 0 && !hide2) { it.keys.push('accuse'); it.vars.who = w3; if (it.target < 0) it.target = w3; }
        else if (v.history.length && rnd() < S.voteUp) { var vu = oddVoter(v, me, view, night ? KN : []); if (vu >= 0) { it.keys.push('voteUp'); it.vars.who = vu; } }
      }
      if (v.attempt >= 4 && (prof.persona === 'leader' || prof.persona === 'analyst') && it.keys.indexOf('hammer') < 0 && rnd() < .5) { it.keys.push('hammer'); it.vars.n = v.attempt; }
      if (S.contra && rnd() < S.contra && it.keys[0] === 'support') { var lastSp = v.speeches.length ? v.speeches[v.speeches.length - 1] : null; if (lastSp && lastSp.seat !== me) it.keys.unshift('unsure'); }
    } else it.keys = ['unsure'];
    return it;
  }
  // 誰的票最值得拿出來講：跟自己的看法最不一致的一票
  function oddVoter(v, me, view, skip) {
    var h = null; for (var k = v.history.length - 1; k >= 0; k--) if (v.history[k].votes) { h = v.history[k]; break; }
    if (!h) return -1;
    var best = -1, bv = 0;
    for (var i = 0; i < v.n; i++) {
      if (i === me || skip.indexOf(i) >= 0 || h.votes[i] == null) continue;
      var risky = h.team.reduce(function (a, j) { return a + view[j]; }, 0) / h.team.length;
      var odd = h.votes[i] ? risky : 1 - risky;
      if (odd > bv) { bv = odd; best = i; }
    }
    return bv > .45 ? best : -1;
  }
  function wantsTalk(v, prof, rnd, names) {
    rnd = R(rnd);
    if (!v.free || !(v.free.left[v.me.seat] > 0)) return null;
    var me = v.me.seat, used = said(v, me, 'free').length;
    if (used >= 1 && !v.free.debate) return null;
    if (accusedNow(v, me, names) > 0 && !said(v, me).some(function (s) { return /辯|理由|紀錄|證明|不是|沒有/.test(s.text); }) && rnd() < .65) return { keys: ['defend'], vars: {}, target: -1, stance: 'defend', ctx: 'free' };
    var night = isNight(v), view = night ? pub(v, prof, names) : think(v, prof, names).p, KN = knownNight(v);
    var team = v.team || [];
    var w = -1, wv = .62;
    team.forEach(function (i) { if (i !== me && (!night || KN.indexOf(i) < 0) && view[i] > wv) { wv = view[i]; w = i; } });
    if (w >= 0 && !said(v, me).some(function (s) { return s.text.indexOf((w + 1) + '號') >= 0 || (names && names[w] && s.text.indexOf(names[w]) >= 0); }) && rnd() < prof.S.talk * .7) return { keys: ['oppose'], vars: { who: w }, target: w, stance: 'oppose', ctx: 'free' };
    if (v.free.debate && rnd() < prof.S.talk * .35) { var it = speech(v, prof, rnd, 'free', names); return it.keys[0] === 'quiet' ? null : it; }
    return null;
  }
  function react(v, prof, kind, rnd) {
    rnd = R(rnd);
    var it = { keys: [kind], vars: {}, target: -1, ctx: 'react' };
    if (kind === 'afterFail') { var r = v.results[v.results.length - 1]; if (r) it.vars.team = r.team.slice(); }
    return it;
  }

  // ───────── 台詞：ENLines 填空 ─────────
  function Lines() { if (typeof window !== 'undefined' && window.ENLines) return window.ENLines; try { return require('./eternal-lines.js'); } catch (e) { return null; } }
  function line(it, prof, rnd, names) {
    var LN = Lines(); if (!LN || !it) return '';
    var nm = nameFn(names), vars = {};
    if (it.vars.who != null) vars.who = nm(it.vars.who);
    if (it.vars.team) vars.team = it.vars.team.map(nm);
    if (it.vars.n != null) vars.n = String(it.vars.n);
    var out = [];
    var saidTeam = false;
    it.keys.forEach(function (k) {
      var vv = vars;
      if (saidTeam && vars.team) { vv = {}; for (var q in vars) vv[q] = vars[q]; vv.team = '這幾位'; }
      var s = LN.line(prof.persona, k, vv, rnd);
      if (s && out.indexOf(s) < 0) { out.push(s); if (vars.team && s.indexOf(vars.team[0]) >= 0) saidTeam = true; }
    });
    // 同一段話裡不要重複同樣的開頭語助詞
    if (out.length > 1) { var lead = /^(嗯……|欸，|哼，|呵，|呼……)/; var m0 = out[0].match(lead); if (m0) for (var z = 1; z < out.length; z++) if (out[z].indexOf(m0[1]) === 0) out[z] = out[z].slice(m0[1].length); }
    var text = out.join('');
    return text;
  }

  // ───────── 語言模型：只放這一位看得到的東西 ─────────
  var INTENT_ZH = {
    propose: '宣布你選的隊伍', proposeWhy: '說明為什麼選這些人', support: '支持這個隊伍', oppose: '反對這個隊伍，點名{who}讓你不放心', opposeSoft: '反對這個隊伍，但不點名',
    hammer: '提醒大家這是第{n}次提案，否決滿五次永夜就贏了', picked: '被選上了，表態會好好完成任務', notPicked: '沒被選上，表示會在場外觀察', accuse: '說出你懷疑{who}', defend: '有人懷疑你，替自己辯解',
    trust: '表示你信任{who}', unsure: '說你還拿不定主意', quiet: '簡短帶過', voteUp: '評論{who}上一次的投票', afterOk: '對星燈點亮做出反應', afterFail: '對星燈熄滅做出反應，問題在{team}之中',
    eventReact: '對剛抽到的事件卡做出反應', judgeThink: '和永夜同伴討論誰是預言者', judgePick: '宣布你指認{who}', winDawn: '晨曦獲勝的感言', winNight: '永夜獲勝的感言', lose: '輸了的感言'
  };
  function sideLine(v, nm) {
    var me = v.me, o = [];
    var R2 = { prophet: '你是晨曦陣營的星之預言者：你知道一部分永夜成員，但不能讓人看出你知道內情，否則終局會被指認。', keeper: '你是晨曦陣營的守燈人：你看到兩位可能的預言者，其中一位其實是偽星魔女。', knight: '你是晨曦陣營的白銀騎士：沒有額外情報。', herald: '你是晨曦陣營的黎明信使：一局可以查驗一次陣營。', judge: '你是永夜陣營的終幕裁決者：晨曦點亮三盞星燈後，你要猜出誰是預言者。', witch: '你是永夜陣營的偽星魔女：守燈人會把你當成可能的預言者。', sovereign: '你是永夜陣營的無影君主：預言者看不見你。', ghost: '你是永夜陣營的失序幽靈：你不認識其他永夜成員，他們也不認識你。', apostle: '你是永夜陣營的黑月使徒。' };
    o.push(R2[me.role] || '');
    me.intel.forEach(function (x) {
      if (x.as === 'night' && x.via !== 'herald') o.push(nm(x.seat) + (me.side === 'night' ? '是你的永夜同伴。' : '是永夜成員。'));
      else if (x.as === 'star') o.push(nm(x.seat) + '是可能的預言者之一。');
      else if (x.via === 'herald') o.push('你查驗過：' + nm(x.seat) + '屬於' + (x.as === 'night' ? '永夜' : '晨曦') + '。');
    });
    return o.join('');
  }
  function prompt(v, prof, it, names) {
    var nm = nameFn(names), P = PBY[prof.persona] || PBY.steady;
    var LNs = Lines(), note = '';
    if (LNs && LNs.PERSONAS) LNs.PERSONAS.forEach(function (p) { if (p.id === prof.persona) note = p.note; });
    var me = v.me.seat, max = v.pass ? v.pass.maxLen : v.rules.maxLen;
    var system = '你正在玩原創陣營推理桌遊《永夜圓桌》，你是座位' + nm(me) + '。個性：' + P.zh + '（' + (note || P.play) + '）。' +
      '只輸出你在圓桌上說的一句話，繁體中文，' + Math.min(max, 40) + '字以內；不要引號、旁白、表情符號。' +
      '不要說出任何身份牌的名稱，不要把猜測說成事實，不要提到你看不到的資訊。' +
      (v.me.side === 'night' ? '你屬於永夜，必須隱藏：可以說謊、帶風向，但不要承認自己是永夜。' : '你屬於晨曦，想找出永夜。');
    var lines = [sideLine(v, nm)];
    lines.push('現在是第' + (v.q + 1) + '座星燈「' + (v.questName || '') + '」，第' + v.attempt + '次提案，隊長' + nm(v.leader) + (v.team && v.team.length ? '，隊伍：' + v.team.map(nm).join('、') : '') + '。已點亮' + v.lit + '盞、熄滅' + v.broken + '盞。');
    v.results.forEach(function (r) { lines.push('第' + (r.q + 1) + '座：' + r.team.map(nm).join('、') + '出發，' + (r.fails ? r.fails + '張失敗，熄滅' : '全部成功，點亮') + '。'); });
    var hv = v.history.filter(function (h) { return h.votes; }).slice(-3);
    hv.forEach(function (h) { var yes = [], no = []; for (var i = 0; i < v.n; i++) (h.votes[i] ? yes : no).push(nm(i)); lines.push('投票（第' + (h.q + 1) + '座第' + h.a + '次，隊伍' + h.team.map(nm).join('、') + '）：贊成 ' + (yes.join('、') || '無') + '；反對 ' + (no.join('、') || '無') + '。'); });
    v.speeches.slice(-8).forEach(function (s) { lines.push(nm(s.seat) + '說：「' + s.text + '」'); });
    var B = think(v, prof, names), order = [];
    for (var i = 0; i < v.n; i++) if (i !== me) order.push(i);
    var view = v.me.side === 'night' ? pub(v, prof, names) : B.p;
    order.sort(function (a, b) { return view[b] - view[a]; });
    lines.push((v.me.side === 'night' ? '桌上看起來最可疑的：' : '你目前最懷疑：') + order.slice(0, 2).map(function (k) { return nm(k) + '（' + Math.round(view[k] * 100) + '%）'; }).join('、') + '；最可信：' + nm(order[order.length - 1]) + '。');
    var want = it.keys.map(function (k) { var s = INTENT_ZH[k] || ''; return s.replace('{who}', it.vars.who != null ? nm(it.vars.who) : '某人').replace('{team}', it.vars.team ? it.vars.team.map(nm).join('、') : '這隊').replace('{n}', String(it.vars.n || v.attempt)); }).filter(Boolean).join('，再');
    lines.push('你這次想表達：' + want + '。');
    return { system: system, prompt: lines.join('\n') };
  }
  function parse(text, v) {
    var t = String(text || '').split(/\n/)[0].replace(/^[\s「『"“'（(]+|[\s」』"”'）)]+$/g, '').replace(/^[^：:]{1,8}[：:]/, '').trim();
    if (!t) return '';
    for (var i = 0; i < ROLE_WORDS.length; i++) if (t.indexOf(ROLE_WORDS[i]) >= 0) return '';
    if (/我是(晨曦|永夜)|身份|身分|AI|語言模型|作為一個/.test(t)) return '';
    var max = v && v.pass ? v.pass.maxLen : v && v.rules ? v.rules.maxLen : 80;
    if (t.length > max) t = t.slice(0, max);
    return t;
  }

  function summary(v, prof, names) {
    var nm = nameFn(names), B = think(v, prof, names), me = v.me.seat, o = [];
    for (var i = 0; i < v.n; i++) if (i !== me) o.push(i);
    if (isNight(v)) {
      var ps = prophetScore(v, prof, names), KN = knownNight(v);
      var cand = o.filter(function (i) { return KN.indexOf(i) < 0; }).sort(function (a, b) { return ps[b] - ps[a]; });
      return '永夜方：最像預言者的是' + (cand[0] != null ? nm(cand[0]) : '—') + (cand[1] != null ? '，其次' + nm(cand[1]) : '') + '。';
    }
    o.sort(function (a, b) { return B.p[b] - B.p[a]; });
    var sure = o.filter(function (i) { return B.raw[i] > .999; });
    var head = sure.length ? '確定永夜：' + sure.map(nm).join('、') + '；' : '';
    var rest = o.filter(function (i) { return sure.indexOf(i) < 0; });
    return head + '最懷疑' + rest.slice(0, 2).map(function (k) { return nm(k) + '（' + Math.round(B.p[k] * 100) + '%）'; }).join('、') + '；最信任' + nm(rest[rest.length - 1]) + '。';
  }

  return {
    PERSONAS: PERSONAS, LEVELS: LEVELS, STYLE: PSTYLE, LV: LV,
    profile: profile, think: think, pub: pub, mentions: mentions,
    act: act, pick: pick, vote: vote, quest: quest, mark: mark, check: check, guess: guess, hint: hint, yieldCrown: yieldCrown, note: note,
    stance: stance, speech: speech, tags: tags, wantsTalk: wantsTalk, react: react, line: line, prompt: prompt, parse: parse, summary: summary, prophetScore: prophetScore,
    _questLik: questLik, _voteLik: voteLik
  };
});
