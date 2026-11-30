/* 餘溫・狼人殺 — AI 玩家（企劃第五章）
 *
 *  - 每位 AI 只拿到引擎給的 view（自己的身份、自己的私密資訊、狼隊友與狼人頻道〔只有狼人〕、公開事件），從不讀整桌身份表。
 *  - Persona Core：角色人格、說話方式、口頭禪（來自角色庫）。風格（12 種，企劃 5.2）與 8 項能力值（企劃 5.3）由人格文字決定＋一點隨機，再依難度縮放。
 *    難度只改變能力值與失誤率，不改變能取得的資訊。
 *  - Reasoning：主觀懷疑表（每位玩家的狼人機率＋簡短理由）。證據：身份聲稱、查驗（自己的或別人聲稱的）、矛盾、票型、站邊。
 *    語氣與沉默只給很低的權重。
 *  - Strategy：夜間目標、上警、退水、投票、用藥、開槍、警徽、悍跳／對跳（困難以上的狼人）都是規則＋權重，不呼叫語言模型。
 *  - Voice：只有「發言」才會呼叫語言模型（/api/ai/design，一段發言一次），輸出經過驗證（不得把猜測說成事實、不得多報身份、
 *    狼人不得自曝隊友、座號必須存在、長度上限）；失敗、逾時（8 秒）或沒有可用模型時改用模板發言。
 *  - 決策摘要（結構化，不是模型的內部思考）交給引擎記在上帝可見的 ai_note 事件裡，供復盤使用。
 *  - 不會寫入任何角色的長期記憶（本模組完全不呼叫記憶 API）。
 */
(function (root) {
  'use strict';
  var E = (root && root.WWEngine) || (typeof require === 'function' ? require('./werewolf-engine.js') : null);
  var ROLES = E.ROLES;

  // ---------- 風格與能力 ----------
  var STYLES = [
    { id: 'logic', zh: '邏輯分析型', note: '仔細分析發言及投票矛盾', kw: /(理性|冷靜|精準|分析|邏輯|嚴謹|工程|建築|醫師|醫生|律師|研究|教授|數學|理科|科學|仿生|程式)/ },
    { id: 'intuition', zh: '直覺判斷型', note: '根據整體對局印象形成懷疑', kw: /(直覺|感性|藝術|浪漫|敏感|靈感|音樂|畫|詩|夢)/ },
    { id: 'leader', zh: '主導型', note: '積極組織討論與提出歸票', kw: /(領導|強勢|霸道|總裁|隊長|主唱|老闆|指揮|自信|威嚴|主導|總監|CEO|社長)/i },
    { id: 'quiet', zh: '寡言型', note: '發言簡短，重視關鍵資訊', kw: /(話少|寡言|沉默|冷淡|內向|安靜|簡短|句號|清冷|淡然|不多話)/ },
    { id: 'observer', zh: '觀察型', note: '通常先聆聽，再提出質疑', kw: /(觀察|細心|敏銳|記得|留意|心細|洞察|偵探)/ },
    { id: 'cautious', zh: '保守型', note: '證據不足時不急著下結論', kw: /(溫柔|穩重|謹慎|慢條斯理|保守|成熟|沉穩|耐心|守護)/ },
    { id: 'risky', zh: '冒險型', note: '願意嘗試高風險遊戲策略', kw: /(冒險|大膽|直球|衝動|熱血|叛逆|狂|野|賭|刺激)/ },
    { id: 'humor', zh: '幽默型', note: '用較輕鬆的方式參與討論', kw: /(幽默|搞笑|毒舌|調皮|冷幽默|機智|玩笑|逗|開朗|活潑)/ },
    { id: 'follower', zh: '跟隨型', note: '容易受到較有說服力的發言影響', kw: /(乖|聽話|依賴|小狗|跟班|黏人|單純|順從|好說話)/ },
    { id: 'contrarian', zh: '反骨型', note: '經常提出與多數玩家不同的意見', kw: /(反骨|叛逆|毒舌|唱反調|傲嬌|嘴硬|不服)/ },
    { id: 'novice', zh: '新手型', note: '可能誤解資訊或形成錯誤推論', kw: /(新手|天然|迷糊|笨拙|小白|懵|呆萌|天真)/ },
    { id: 'expert', zh: '專家型', note: '綜合多輪行動與不同身份假設', kw: /(專家|博學|資深|天才|神|守護神|大師|老練|經驗|策略)/ }
  ];
  var STYLE = {}; STYLES.forEach(function (s) { STYLE[s.id] = s; });
  var ABILITIES = [
    { id: 'logic', zh: '邏輯推理' }, { id: 'expression', zh: '語言表達' }, { id: 'observe', zh: '細節觀察' }, { id: 'memory', zh: '資訊記憶' },
    { id: 'team', zh: '團隊協作' }, { id: 'adapt', zh: '臨場應變' }, { id: 'risk', zh: '冒險傾向' }, { id: 'judge', zh: '綜合判斷' }
  ];
  var DIFFICULTY = {
    easy: { id: 'easy', zh: '入門', en: 'NOVICE', base: 46, err: 0.2, noise: 0.7, jump: 0.08, note: '常看漏資訊、容易跟風，偶爾投錯。' },
    normal: { id: 'normal', zh: '標準', en: 'STANDARD', base: 63, err: 0.12, noise: 0.6, jump: 0.35, note: '會用查驗與票型推理，偶有失誤。' },
    hard: { id: 'hard', zh: '困難', en: 'HARD', base: 77, err: 0.06, noise: 0.36, jump: 0.62, note: '狼人會悍跳預言家、帶節奏；好人會抓矛盾。' },
    expert: { id: 'expert', zh: '專家', en: 'EXPERT', base: 88, err: 0.025, noise: 0.2, jump: 0.75, note: '綜合多輪票型與身份假設，狼人會倒鉤。' }
  };
  var STYLE_AB = {
    logic: { logic: 12, judge: 6 }, intuition: { judge: 4, logic: -6, adapt: 4 }, leader: { expression: 12, risk: 6, team: 4 }, quiet: { expression: -10, observe: 8 },
    observer: { observe: 12, memory: 6 }, cautious: { risk: -14, judge: 4 }, risky: { risk: 16, adapt: 6 }, humor: { expression: 6, adapt: 6 },
    follower: { team: 10, logic: -6 }, contrarian: { team: -10, adapt: 4 }, novice: { logic: -14, judge: -12, memory: -8 }, expert: { logic: 10, memory: 10, judge: 10 }
  };
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function sig(x) { return 1 / (1 + Math.exp(-x)); }

  /** 角色 → AI 玩家設定（同一個角色＋同一個 salt 會得到相同結果） */
  function profile(ch, diffId, salt) {
    ch = ch || {};
    var d = ch.data || {}, sp = d.speech || {};
    var diff = DIFFICULTY[diffId] || DIFFICULTY.normal;
    var pers = typeof d.personality === 'string' ? d.personality : '';
    var persona = String(d.persona || pers || ch.persona || '').slice(0, 300);
    var notes = String(sp.notes || ch.notes || '').slice(0, 200);
    var text = [persona, pers, notes, String(d.tagline || ''), String(d.occupation || ''), String(ch.tagline || '')].join(' ');
    var seed = E.hash((ch.id || ch.name || 'guest') + '|' + (salt || ''));
    var r = E.rng(seed);
    var w = {};
    STYLES.forEach(function (s) { w[s.id] = 0.12 + r() * 0.35 + (s.kw.test(text) ? 0.9 : 0); });
    if (diff.id === 'easy') w.novice += 0.5;
    if (diff.id === 'expert') w.expert += 0.5;
    if (diff.id !== 'easy') w.novice *= 0.4;
    var top = STYLES.map(function (s) { return s.id; }).sort(function (a, b) { return w[b] - w[a]; }).slice(0, 3);
    if (w[top[2]] < 0.7) top = top.slice(0, 2);
    var tot = 0; Object.keys(w).forEach(function (k) { tot += w[k]; });
    Object.keys(w).forEach(function (k) { w[k] = Math.round(w[k] / tot * 1000) / 1000; });
    var ab = {};
    ABILITIES.forEach(function (a) {
      var v = diff.base + (r() - 0.5) * 16;
      top.forEach(function (s, i) { v += ((STYLE_AB[s] || {})[a.id] || 0) * (i === 0 ? 1 : 0.6); });
      ab[a.id] = Math.round(clamp(v, 15, 99));
    });
    var cp = Array.isArray(sp.catchphrases) ? sp.catchphrases : (Array.isArray(ch.catch) ? ch.catch : []);
    return {
      id: ch.id || null, name: String(ch.name || '玩家').slice(0, 16), guest: !!ch.guest, persona: persona, notes: notes,
      occupation: String(d.occupation || ch.occupation || '').slice(0, 60),
      catch: cp.filter(function (x) { return typeof x === 'string' && x.trim() && x.length <= 16; }).slice(0, 4),
      voice: d.voice || null, styles: w, top: top, ab: ab, diff: diff.id, seed: seed
    };
  }
  function has(prof, s) { return prof.top.indexOf(s) >= 0; }
  function sw(prof, s) { return has(prof, s) ? (prof.top[0] === s ? 1 : 0.6) : 0; }

  // ---------- 亂數 ----------
  function rngFor(prof, view, tag) { return E.rng(E.hash(prof.seed + '|' + view.gameId + '|' + view.day + '|' + view.phase + '|' + tag + '|' + view.events.length)); }
  function gauss(r) { var u = r() || 1e-9, v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function pickW(items, weights, r) {
    var t = 0; weights.forEach(function (w) { t += Math.max(0, w); });
    if (t <= 0) return items[Math.floor(r() * items.length)];
    var x = r() * t;
    for (var i = 0; i < items.length; i++) { x -= Math.max(0, weights[i]); if (x <= 0) return items[i]; }
    return items[items.length - 1];
  }
  function oneOf(arr, r) { return arr[Math.floor(r() * arr.length)]; }

  // ---------- 小工具 ----------
  function byIdOf(view) { var m = {}; view.players.forEach(function (p) { m[p.id] = p; }); return m; }
  function seatOf(view, id) { var p = byIdOf(view)[id]; return p ? p.seat : '?'; }
  function S(view, id) { return seatOf(view, id) + ' 號'; }
  function totalWolves(view) { return (view.roleCounts.wolf || 0) + (view.roleCounts.wolfking || 0); }
  function godsOnBoard(view) { var n = 0; ['seer', 'witch', 'hunter', 'guard', 'idiot'].forEach(function (r) { n += view.roleCounts[r] || 0; }); return n; }

  // ======================================================================
  //  推理：主觀懷疑表
  // ======================================================================
  /**
   * @param opt.publicOnly 只用公開資訊、把自己也當成未知（狼人用來揣摩好人眼中的局勢）
   */
  function assess(view, prof, opt) {
    opt = opt || {};
    var pub = !!opt.publicOnly;
    var me = view.me, ab = prof.ab, diff = DIFFICULTY[prof.diff] || DIFFICULTY.normal;
    var by = byIdOf(view);
    var evs = view.events.filter(function (e) { return !pub || e.vis === 'public'; });
    var fL = 0.4 + 0.6 * ab.logic / 100, fO = 0.3 + 0.7 * ab.observe / 100, mem = 0.55 + 0.45 * ab.memory / 100;
    function age(d) { return Math.pow(mem, Math.max(0, view.day - (d || view.day))); }

    var facts = {}, roleKnown = {};
    evs.forEach(function (e) {
      if (e.type === 'idiot_flip') roleKnown[e.actor] = 'idiot';
      if (e.type === 'shoot') roleKnown[e.actor] = e.role;
      if (e.type === 'reveal') roleKnown[e.actor] = e.role;
    });
    Object.keys(roleKnown).forEach(function (id) { facts[id] = ROLES[roleKnown[id]].faction; });
    var selfId = pub ? null : (me && me.id);
    if (!pub && me) {
      facts[me.id] = me.faction;
      if (me.faction === 'wolf') view.players.forEach(function (p) { facts[p.id] = (p.teammate || p.id === me.id) ? 'wolf' : 'good'; });
      (view.know.checks || []).forEach(function (c) { facts[c.target] = c.wolf ? 'wolf' : 'good'; });
    }
    var unknown = view.players.filter(function (p) { return !(p.id in facts); }).map(function (p) { return p.id; });
    var L = {}, R = {};
    unknown.forEach(function (id) { L[id] = 0; R[id] = []; });
    function add(id, w, code, x) { if (!(id in L) || !w) return; L[id] += w; R[id].push({ c: code, w: w, x: x || null }); }

    // 1. 夜間死亡：狼人幾乎不會刀自己人
    var nightDead = {};
    evs.forEach(function (e) {
      if (e.type !== 'dawn') return;
      var k = e.deaths.length;
      e.deaths.forEach(function (id) { nightDead[id] = { day: e.day, k: k }; add(id, k === 1 ? -3.2 : -1.3, 'night_dead'); });
    });
    if (!pub) (view.know.victims || []).forEach(function (v) { add(v.target, -3.5, 'wolf_target'); });

    // 2. 身份聲稱
    var claims = {};
    evs.forEach(function (e) {
      if (e.type !== 'speech' || !e.claim) return;
      var c = claims[e.actor];
      if (!c) c = claims[e.actor] = { role: e.claim.role, roles: [e.claim.role], seq: e.seq, day: e.day, ctx: e.ctx === 'sheriff_pk' ? 'sheriff' : e.ctx, checks: {}, order: [] };
      else if (c.roles.indexOf(e.claim.role) < 0) { c.roles.push(e.claim.role); c.flip = true; }
      (e.claim.checks || []).forEach(function (k) { if (!c.checks[k.target]) { c.checks[k.target] = { wolf: k.wolf, night: k.night }; c.order.push(k.target); } });
      if (e.claim.saved) c.saved = e.claim.saved;
      if (e.claim.poisoned) c.poisoned = e.claim.poisoned;
    });
    Object.keys(claims).forEach(function (id) { if (claims[id].flip) add(id, 1.6 * fL, 'role_flip'); });
    var seerC = Object.keys(claims).filter(function (id) { return claims[id].roles.indexOf('seer') >= 0; }).sort(function (a, b) { return claims[a].seq - claims[b].seq; });
    var cred = {};
    seerC.forEach(function (c, i) {
      var cl = claims[c], k = seerC.length;
      var cr = k === 1 ? 0.8 : 1 / k;
      if (i > 0 && (cl.day > claims[seerC[0]].day || cl.ctx !== claims[seerC[0]].ctx)) cr *= 0.85;   // 後跳（晚一個階段才跳）
      if (!pub && me && me.role === 'seer' && c !== me.id) cr = 0;
      if (nightDead[c]) cr += (1 - cr) * 0.55;
      Object.keys(cl.checks).forEach(function (t) {
        var ck = cl.checks[t];
        if (facts[t]) { if ((facts[t] === 'wolf') !== ck.wolf) cr *= 0.05; else cr = Math.min(1, cr * 1.15 + 0.04); }
        if (ck.wolf && nightDead[t] && nightDead[t].k === 1) cr *= 0.35;
        if (!pub && (view.know.victims || []).some(function (v) { return v.target === t; }) && ck.wolf) cr *= 0.15;
      });
      if (roleKnown[c] && roleKnown[c] !== 'seer') cr = 0;
      // 後跳又「剛好」在對方跳之前就查殺了對方：真預言家首夜隨機驗到對跳者的機率很低（常見的悍跳手法）
      if (seerC.length > 1) {
        seerC.forEach(function (o) {
          if (o === c || claims[o].seq > cl.seq) return;
          var ck = cl.checks[o];
          if (ck && ck.wolf && ck.night < claims[o].day + (claims[o].day === cl.day ? 1 : 0) && ck.night <= claims[o].day) cr *= 0.3;
        });
        var firstCk = cl.order[0] && cl.checks[cl.order[0]];
        if (firstCk) cr *= firstCk.wolf ? 0.8 : 1.1;   // 悍跳的狼比較常發查殺
      }
      cred[c] = clamp(cr, 0, 1);
    });
    if (seerC.length >= 2) {
      var tot = 0; seerC.forEach(function (c) { tot += cred[c]; });
      if (tot > 1) seerC.forEach(function (c) { cred[c] /= tot; });
    }
    var CW = {}, CWday = {};   // 被可信預言家查殺的人 → 可信度、公開的那一天
    seerC.forEach(function (c) {
      if (c === selfId) return;
      var cr = cred[c];
      add(c, (2.6 * (1 - cr) - 1.6 * cr) * fL, seerC.length > 1 ? 'counterclaim' : 'sole_seer');
      Object.keys(claims[c].checks).forEach(function (t) {
        var ck = claims[c].checks[t];
        add(t, cr * (ck.wolf ? 3.2 : -2.2) * fL * age(ck.night), ck.wolf ? 'checked_wolf' : 'gold', { by: c });
        if (ck.wolf && cr > 0.4) { CW[t] = Math.max(CW[t] || 0, cr); CWday[t] = Math.min(CWday[t] || 99, claims[c].day); }
      });
    });
    ['witch', 'hunter', 'guard', 'idiot'].forEach(function (role) {
      var cs = Object.keys(claims).filter(function (id) { return claims[id].roles.indexOf(role) >= 0 && id !== selfId; });
      cs.forEach(function (c) {
        var known = Object.keys(roleKnown).some(function (id) { return roleKnown[id] === role && id !== c; });
        if (known || (!pub && me && me.role === role && c !== me.id)) add(c, 4 * fL, 'fake_role', { role: role });
        else if (cs.length >= 2) add(c, 1.0 * fL, 'role_conflict', { role: role });
        else add(c, -1.0 * fL, 'god_claim', { role: role });
        if (role === 'witch') {
          if (claims[c].saved) add(claims[c].saved, -1.2 * fL, 'silver', { by: c });
          if (claims[c].poisoned) add(claims[c].poisoned, 1.3 * fL, 'poison_claim', { by: c });
        }
      });
    });

    // 3. 票型
    var knownWolves = Object.keys(facts).filter(function (id) { return facts[id] === 'wolf'; });
    evs.forEach(function (e) {
      if (e.type !== 'vote' && e.type !== 'sheriff_vote') return;
      var a = age(e.day);
      Object.keys(e.votes || {}).forEach(function (v) {
        var t = e.votes[v];
        if (!t || v === selfId) return;
        if (e.type === 'sheriff_vote') { if (cred[t] != null && cred[t] < 0.25 && seerC.length > 1) add(v, 0.45 * fO * a, 'backed_fake', { t: t }); return; }
        if (facts[t] === 'good') add(v, 0.55 * fO * a, 'voted_good', { t: t });
        else if (facts[t] === 'wolf') add(v, -0.45 * fO * a, 'voted_wolf', { t: t });
        else if (cred[t] > 0.5) add(v, 0.9 * cred[t] * fO * a, 'voted_seer', { t: t });
        if (CW[t]) add(v, -0.35 * fO * a, 'followed_check', { t: t });
        else {
          var cwOpt = e.pk ? null : Object.keys(CW).filter(function (x) { return x !== v && CWday[x] <= e.day && (Object.prototype.hasOwnProperty.call(e.counts || {}, x) || (by[x] && (by[x].alive || by[x].deathDay >= e.day))); })[0];
          if (cwOpt && cwOpt !== t) add(v, 0.35 * CW[cwOpt] * fO * a, 'ignored_check', { t: cwOpt });
        }
        knownWolves.forEach(function (w) { if (w !== v && e.votes[w] === t && facts[t] !== 'wolf') add(v, 0.3 * fO * a, 'voted_with_wolf', { t: w }); });
      });
    });

    // 4. 站邊與發言（沉默只給很低權重）
    evs.forEach(function (e) {
      if (e.type !== 'speech' || e.actor === selfId) return;
      var a = age(e.day);
      if (e.pass && e.ctx !== 'last') add(e.actor, 0.15, 'quiet');
      var st = e.stance; if (!st) return;
      (st.suspect || []).forEach(function (x) {
        if (cred[x] > 0.55 && x !== e.actor) add(e.actor, 0.8 * cred[x] * fO * a, 'attack_seer', { t: x });
        if (facts[x] === 'wolf') add(e.actor, -0.4 * fO * a, 'hunting_wolf', { t: x });
        else if (facts[x] === 'good' && x !== selfId) add(e.actor, 0.3 * fO * a, 'attack_good', { t: x });
        if (x === selfId && me && me.faction === 'good') add(e.actor, 0.35 * fO * a, 'attacked_me');
      });
      (st.trust || []).forEach(function (x) {
        if (CW[x] && x !== e.actor) add(e.actor, 0.6 * CW[x] * fO * a, 'defend_checked', { t: x });
        if (cred[x] != null && seerC.length > 1 && cred[x] < 0.35 && x !== e.actor) add(e.actor, 0.7 * (0.35 - cred[x]) / 0.35 * fO * a, 'backed_fake', { t: x });
        if (facts[x] === 'wolf') add(e.actor, 0.7 * fO * a, 'trusting_wolf', { t: x });
      });
    });

    // 5. 判斷誤差（難度與綜合判斷能力），新手型偶爾誤讀
    var sd = diff.noise * (1.25 - ab.judge / 100);
    var nr = E.rng(E.hash(prof.seed + '|noise|' + view.gameId + '|' + view.day + (pub ? '|pub' : '')));
    unknown.forEach(function (id) { L[id] += gauss(nr) * sd; });
    if (sw(prof, 'novice') && nr() < 0.35 && unknown.length) {
      var vid = unknown[Math.floor(nr() * unknown.length)];
      if (R[vid].length) { var big = R[vid].slice().sort(function (x, y) { return Math.abs(y.w) - Math.abs(x.w); })[0]; L[vid] -= 1.6 * big.w; R[vid].push({ c: 'misread', w: -1.6 * big.w }); }
    }

    // 6. 校正：未知玩家的狼人機率總和 ≈ 還沒找到的狼數
    var need = Math.max(0, totalWolves(view) - knownWolves.length);
    var off = 0;
    if (unknown.length) {
      var lo = -14, hi = 14;
      for (var it = 0; it < 40; it++) {
        var mid = (lo + hi) / 2, s = 0;
        unknown.forEach(function (id) { s += sig(L[id] + mid); });
        if (s > need) hi = mid; else lo = mid;
      }
      off = (lo + hi) / 2;
    }
    var p = {};
    view.players.forEach(function (pl) {
      if (pl.id in facts) p[pl.id] = facts[pl.id] === 'wolf' ? 1 : 0;
      else p[pl.id] = clamp(sig(L[pl.id] + off), 0.01, 0.99);
    });
    Object.keys(R).forEach(function (id) { R[id].sort(function (x, y) { return Math.abs(y.w) - Math.abs(x.w); }); });
    return { p: p, reasons: R, facts: facts, roleKnown: roleKnown, claims: claims, seerClaims: seerC, cred: cred, CW: CW, nightDead: nightDead, pub: pub };
  }

  /** 狼人眼中「誰像神職」（刀人、狼王開槍、引導放逐） */
  function threat(view, A) {
    var by = byIdOf(view), out = {};
    var goods = view.players.filter(function (p) { return p.alive && !p.teammate && p.id !== (view.me && view.me.id); });
    var base = godsOnBoard(view) / Math.max(1, view.players.length - totalWolves(view));
    var stanceHits = {};
    view.events.forEach(function (e) {
      if (e.type !== 'speech' || !e.stance) return;
      (e.stance.suspect || []).forEach(function (x) { if (by[x] && by[x].teammate) stanceHits[e.actor] = (stanceHits[e.actor] || 0) + 1; });
    });
    goods.forEach(function (p) {
      var t = base, c = A.claims[p.id];
      if (c) {
        if (c.roles.indexOf('seer') >= 0) t = 0.55 + 0.45 * (A.cred[p.id] != null ? A.cred[p.id] : 0.5);
        else if (c.role === 'witch') t = 0.75;
        else if (c.role === 'guard') t = 0.6;
        else if (c.role === 'hunter') t = 0.4;
        else if (c.role === 'idiot') t = 0.35;
      }
      if (A.roleKnown[p.id] === 'idiot') t = 0.25;
      if (A.roleKnown[p.id] === 'hunter') t = 0.1;
      t += Math.min(0.3, (stanceHits[p.id] || 0) * 0.1);
      if (p.sheriff) t += 0.12;
      out[p.id] = clamp(t, 0, 1);
    });
    return out;
  }

  function topList(view, A, n, filter) {
    return view.players.filter(function (p) { return p.alive && (!filter || filter(p)); })
      .map(function (p) { return { id: p.id, seat: p.seat, p: A.p[p.id], why: (A.reasons[p.id] && A.reasons[p.id][0]) ? A.reasons[p.id][0].c : null }; })
      .sort(function (a, b) { return b.p - a.p || a.seat - b.seat; }).slice(0, n || 3);
  }
  var PUBPROF = { ab: { logic: 75, observe: 75, memory: 75, judge: 100 }, diff: 'expert', seed: 0, top: [] };
  function noteOf(view, A, text, extra) {
    // 狼人知道所有人的陣營，懷疑表沒有意義；改記「好人眼中最可疑的人」（狼隊帶節奏的依據）
    var pub = !!(view.me && view.me.faction === 'wolf');
    var src = pub ? (A.pub ? A : assess(view, PUBPROF, { publicOnly: true })) : A;
    var top = topList(view, src, 3, function (p) { return p.id !== (view.me && view.me.id) && !p.teammate; });
    return Object.assign({ text: text, top: top.map(function (t) { return [t.seat, Math.round(t.p * 100), t.why]; }), pub: pub }, extra || {});
  }

  // ======================================================================
  //  狼隊計畫（透過狼人頻道協調，人類狼人說的話也會被讀懂）
  // ======================================================================
  var JUMP_RE = /我(?:來|會|要|去)?(?:悍)?跳(?:預言家)?|我當預言家|我(?:來)?(?:假)?裝預言家/;
  var NOJUMP_RE = /(不跳|先潛水|都潛水|不悍跳)/;
  var KILL_RE = /(?:刀|殺|咬|襲擊)\s*(\d{1,2})\s*號?/;
  function wolfPlan(view) {
    // kill：每晚第一個提議；said：今晚每位狼人「最後一次」說要刀的人（自己說過的話要算數）
    var plan = { jumper: null, kill: {}, said: {} };
    view.events.forEach(function (e) {
      if (e.type !== 'wolf_chat') return;
      if (e.day === 1 && !plan.jumper && JUMP_RE.test(e.text) && !NOJUMP_RE.test(e.text)) plan.jumper = e.actor;
      var m = e.text.match(KILL_RE);
      if (m) {
        var seat = +m[1], t = view.players.filter(function (p) { return p.seat === seat; })[0];
        if (t) {
          plan.kill[e.day] = plan.kill[e.day] || { by: e.actor, target: t.id };
          if (e.day === view.day && t.alive) plan.said[e.actor] = t.id;
        }
      }
    });
    // 也看公開紀錄：誰已經跳了預言家
    view.events.forEach(function (e) {
      if (e.type === 'speech' && e.claim && e.claim.role === 'seer') { var p = byIdOf(view)[e.actor]; if (p && p.teammate && !plan.jumper) plan.jumper = e.actor; }
    });
    return plan;
  }
  function myClaim(view) {
    var c = null;
    view.events.forEach(function (e) { if (e.type === 'speech' && e.actor === view.me.id && e.claim) c = c ? Object.assign({}, c, e.claim, { checks: mergeChecks(c.checks, e.claim.checks) }) : e.claim; });
    return c;
  }
  function mergeChecks(a, b) {
    var out = (a || []).slice();
    (b || []).forEach(function (k) { if (!out.some(function (x) { return x.target === k.target; })) out.push(k); });
    return out;
  }
  function counterSeers(view) {
    return view.events.filter(function (e) { return e.type === 'speech' && e.claim && e.claim.role === 'seer' && e.actor !== view.me.id; }).map(function (e) { return e.actor; })
      .filter(function (v, i, a) { return a.indexOf(v) === i; });
  }

  // ======================================================================
  //  決策（規則＋權重，不呼叫語言模型）
  // ======================================================================
  function decide(view, req, prof) {
    var me = view.me, diff = DIFFICULTY[prof.diff] || DIFFICULTY.normal, r = rngFor(prof, view, req.type + ':' + req.seq);
    var A = assess(view, prof);
    var opts = (req.options || []).slice();
    var by = byIdOf(view);
    var err = diff.err * (1.2 - prof.ab.judge / 120);
    function maybeErr(best, pool) { if (pool.length > 1 && r() < err) { var alt = pool[Math.floor(r() * Math.min(3, pool.length))]; return alt; } return best; }
    function rank(list, score) { return list.slice().sort(function (a, b) { return score(b) - score(a) || by[a].seat - by[b].seat; }); }

    switch (req.type) {
      case 'guard': {
        var credSeer = A.seerClaims.filter(function (c) { return by[c].alive && A.cred[c] > 0.5 && opts.indexOf(c) >= 0; }).sort(function (a, b) { return A.cred[b] - A.cred[a]; })[0];
        if (view.day === 1 && prof.diff !== 'easy' && r() < 0.6) return { action: null, note: noteOf(view, A, '首夜空守，避免和女巫的解藥撞在同一人') };
        if (credSeer && r() < 0.8) return { action: credSeer, note: noteOf(view, A, '守護可信的預言家 ' + S(view, credSeer)) };
        var trust = rank(opts.filter(function (id) { return id !== me.id; }), function (id) { return (1 - A.p[id]) + (A.claims[id] ? 0.3 : 0) + r() * 0.4; });
        var pickG = opts.indexOf(me.id) >= 0 && r() < 0.25 ? me.id : trust[0] || null;
        return { action: pickG, note: noteOf(view, A, pickG === me.id ? '自守' : '守護看起來像神職的 ' + S(view, pickG)) };
      }
      case 'wolf': {
        var plan = wolfPlan(view), Ap = assess(view, prof, { publicOnly: true }), T = threat(view, Ap);
        var cands = opts.filter(function (id) { return by[id] && !by[id].teammate && id !== me.id; });
        if (!cands.length) cands = opts;
        // 在狼人頻道說過要刀誰，就照說的投（改主意會先在頻道說「改刀」）
        var said0 = plan.said[me.id];
        if (said0 && cands.indexOf(said0) >= 0) return { action: said0, note: noteOf(view, A, '照頻道裡的提議，襲擊 ' + S(view, said0)) };
        var sugg = plan.kill[view.day];
        if (sugg && sugg.by !== me.id && cands.indexOf(sugg.target) >= 0 && r() < 0.45 + 0.55 * prof.ab.team / 100)
          return { action: sugg.target, note: noteOf(view, A, '跟隨隊友的提議，襲擊 ' + S(view, sugg.target)) };
        var kn = prof.diff === 'easy' ? 1.2 : prof.diff === 'normal' ? 0.55 : 0.35;
        var sc = function (id) { return (view.day === 1 ? 0.3 : 1) * T[id] - 0.6 * Ap.p[id] + r() * (view.day === 1 ? 0.9 : kn); };
        var order = rank(cands, sc);
        var tg = maybeErr(order[0], order);
        return { action: tg, note: noteOf(view, A, '襲擊 ' + S(view, tg) + (T[tg] > 0.5 ? '（像神職）' : view.day === 1 ? '（首夜資訊少，挑一位看起來有威脅的人）' : '（好人眼中不可疑，留著對狼人不利）')) };
      }
      case 'witch': {
        var res = { save: false, poison: null }, why = [];
        var v = req.victim;
        if (v && req.canSave) {
          var saveP;
          if (view.day === 1) saveP = 0.9 - 0.25 * sw(prof, 'risky');
          else {
            var cl = A.claims[v];
            saveP = (cl && (cl.role === 'seer' || cl.role === 'guard') ? 0.85 : 0.25) + (1 - A.p[v]) * 0.25;
          }
          if (r() < saveP) { res.save = true; why.push('用解藥救 ' + S(view, v)); }
          else why.push('保留解藥');
        }
        if (!res.save && req.canPoison && view.day > 1) {
          var cand = rank(opts, function (id) { return A.p[id]; })[0];
          var th = 0.8 - 0.12 * sw(prof, 'risky') + 0.08 * sw(prof, 'cautious') + (prof.diff === 'easy' ? 0.04 : 0);
          if (cand && A.p[cand] >= th) { res.poison = cand; why.push('毒 ' + S(view, cand) + '（狼人機率 ' + Math.round(A.p[cand] * 100) + '%）'); }
        }
        return { action: res, note: noteOf(view, A, why.join('；') || '今晚不用藥') };
      }
      case 'seer': {
        var mine = (view.know.checks || []).map(function (c) { return c.target; });
        var pool = opts.filter(function (id) { return mine.indexOf(id) < 0; });
        if (!pool.length) pool = opts;
        var talk = {};
        view.events.forEach(function (e) { if (e.type === 'speech' && e.day === view.day) talk[e.actor] = 1; if (e.type === 'sheriff_run') (e.ids || []).forEach(function (id) { talk[id] = (talk[id] || 0) + 1; }); });
        var ord = rank(pool, function (id) { var p = A.p[id]; return (view.day === 1 ? r() : 0.6 * p + 0.4 * (1 - Math.abs(p - 0.5) * 2) + 0.15 * (talk[id] || 0) + (A.claims[id] ? 0.25 : 0) + r() * 0.25); });
        var ck = maybeErr(ord[0], ord);
        return { action: ck, note: noteOf(view, A, '查驗 ' + S(view, ck)) };
      }
      case 'sheriff_run': {
        var run;
        if (me.role === 'seer') run = r() < (prof.diff === 'easy' ? 0.55 : 0.88);
        else if (me.faction === 'wolf') {
          var pl = wolfPlan(view);
          run = pl.jumper === me.id ? true : r() < 0.18 + 0.12 * sw(prof, 'risky');
        } else run = r() < 0.1 + 0.3 * sw(prof, 'leader') + 0.15 * sw(prof, 'risky') - 0.08 * sw(prof, 'quiet') + (view.n >= 12 ? 0.08 : 0);
        return { action: !!run, note: noteOf(view, A, run ? '上警' : '不上警') };
      }
      case 'sheriff_withdraw': {
        var mc = myClaim(view);
        if (mc && mc.role === 'seer') return { action: false, note: noteOf(view, A, '跳了預言家，不退水') };
        var seerUp = A.seerClaims.length > 0;
        var wd = seerUp ? r() < (me.faction === 'wolf' ? 0.6 : 0.8) : r() < 0.12;
        return { action: wd, note: noteOf(view, A, wd ? '退水，把警徽讓給更有資訊的人' : '留在警上') };
      }
      case 'sheriff_vote': {
        if (me.faction === 'wolf') {
          var tm = opts.filter(function (id) { return by[id].teammate; })[0];
          if (tm && r() < 0.8) return { action: tm, note: noteOf(view, A, '投給狼隊友 ' + S(view, tm)) };
        }
        var ordS = rank(opts, function (id) { return (1 - A.p[id]) + (A.cred[id] != null ? 0.35 + A.cred[id] * 1.2 : 0) + r() * 0.15; });
        var best = maybeErr(ordS[0], ordS);
        if (req.allowNone && A.p[best] > 0.6 && me.faction === 'good') return { action: null, note: noteOf(view, A, '候選人都不放心，棄票') };
        return { action: best, note: noteOf(view, A, '警徽投給 ' + S(view, best)) };
      }
      case 'direction':
        return { action: r() < 0.5 ? 'cw' : 'ccw', note: null };
      case 'badge': {
        if (me.faction === 'wolf') {
          var Ap2 = assess(view, prof, { publicOnly: true });
          var tm2 = opts.filter(function (id) { return by[id].teammate && Ap2.p[id] < 0.4; })[0];
          return { action: tm2 || null, note: noteOf(view, A, tm2 ? '警徽交給隊友 ' + S(view, tm2) : '撕掉警徽') };
        }
        var ordB = rank(opts, function (id) { return (1 - A.p[id]) + (A.cred[id] || 0) * 0.5; });
        var bb = ordB[0];
        if (!bb || 1 - A.p[bb] < 0.55) return { action: null, note: noteOf(view, A, '沒有可信的人，撕掉警徽') };
        return { action: bb, note: noteOf(view, A, '警徽移交給最可信的 ' + S(view, bb)) };
      }
      case 'shoot': {
        if (me.faction === 'wolf') {
          var Ap3 = assess(view, prof, { publicOnly: true }), T3 = threat(view, Ap3);
          var cand3 = rank(opts.filter(function (id) { return !by[id].teammate; }), function (id) { return T3[id] + r() * 0.2; });
          return { action: cand3[0] || null, note: noteOf(view, A, '狼王帶走最像神職的 ' + S(view, cand3[0])) };
        }
        var ordH = rank(opts, function (id) { return A.p[id]; });
        var th2 = 0.42 + 0.1 * sw(prof, 'cautious') - 0.08 * sw(prof, 'risky');
        var sh = ordH[0];
        if (!sh || A.p[sh] < th2) return { action: null, note: noteOf(view, A, '沒有把握，不開槍') };
        sh = maybeErr(sh, ordH);
        return { action: sh, note: noteOf(view, A, '開槍帶走 ' + S(view, sh) + '（狼人機率 ' + Math.round(A.p[sh] * 100) + '%）') };
      }
      case 'vote': return voteDecision(view, req, prof, A, r, err);
    }
    return { action: null, note: null };
  }

  function declaredVotes(view) {
    var out = {};
    view.events.forEach(function (e) { if (e.type === 'speech' && e.day === view.day && e.stance && e.stance.vote) out[e.actor] = e.stance.vote; });
    return out;
  }
  function voteDecision(view, req, prof, A, r, err) {
    var me = view.me, by = byIdOf(view);
    var opts = (req.options || []).filter(function (id) { return id !== me.id; });
    if (!opts.length) return { action: null, note: null };
    var dv = declaredVotes(view), band = {}, nDecl = 0;
    Object.keys(dv).forEach(function (k) { band[dv[k]] = (band[dv[k]] || 0) + (by[k] && by[k].sheriff ? 1.5 : 1); nDecl++; });
    var sheriffCall = null;
    view.players.forEach(function (p) { if (p.sheriff && dv[p.id]) sheriffCall = dv[p.id]; });
    if (me.faction === 'wolf') {
      var Ap = assess(view, prof, { publicOnly: true }), T = threat(view, Ap);
      var goods = opts.filter(function (id) { return !by[id].teammate; });
      // 倒鉤：隊友明顯保不住時，困難以上偶爾跟著投隊友換取信任
      var doomed = opts.filter(function (id) { return by[id].teammate && (band[id] || 0) >= Math.max(2, nDecl * 0.5); })[0];
      if (doomed && (prof.diff === 'hard' || prof.diff === 'expert') && r() < 0.35 + 0.2 * sw(prof, 'risky'))
        return { action: doomed, note: noteOf(view, A, '倒鉤：隊友 ' + S(view, doomed) + ' 保不住，跟票換取信任') };
      if (!goods.length) return { action: req.allowNone ? null : opts[0], note: null };
      // 全隊用同一套公開資訊（不含個人雜訊）選目標，票才會集中
      var team = goods.slice().sort(function (a, b) { return (Ap.p[b] + 0.35 * T[b] + 0.25 * (band[b] || 0) / Math.max(1, nDecl)) - (Ap.p[a] + 0.35 * T[a] + 0.25 * (band[a] || 0) / Math.max(1, nDecl)) || by[a].seat - by[b].seat; });
      var tg = team[0];
      var said = dv[me.id];
      if (said && goods.indexOf(said) >= 0 && said !== tg && r() < 0.6) tg = said;
      else if (r() > 0.5 + 0.5 * prof.ab.team / 100) tg = team[Math.min(team.length - 1, 1)];
      if (r() < err * 1.8) tg = goods[Math.floor(r() * goods.length)];   // 低難度的狼也會分票、投歪
      return { action: tg, note: noteOf(view, A, '把票帶到好人 ' + S(view, tg) + ' 身上') };
    }
    var follow = 0.15 + 0.35 * sw(prof, 'follower') - 0.2 * sw(prof, 'contrarian') - 0.1 * sw(prof, 'logic');
    var mine = dv[me.id];
    var score = function (id) {
      var s = A.p[id] + (id === mine ? 0.22 : 0);   // 跟自己白天說要投的人保持一致，除非有新資訊
      s += follow * ((band[id] || 0) / Math.max(1, nDecl));
      if (sheriffCall === id && by[sheriffCall]) s += 0.12 * (1 - A.p[view.players.filter(function (p) { return p.sheriff; })[0].id]);
      return s;
    };
    var ord = opts.slice().sort(function (a, b) { return score(b) - score(a) || by[a].seat - by[b].seat; });
    var best = ord[0];
    if (ord.length > 1 && r() < err && best !== mine) best = ord[1 + Math.floor(r() * Math.min(2, ord.length - 1))];
    if (req.allowNone && A.p[best] < 0.22 && sw(prof, 'cautious') && r() < 0.5) return { action: null, note: noteOf(view, A, '資訊不足，棄票') };
    return { action: best, note: noteOf(view, A, '放逐票投給 ' + S(view, best) + '（狼人機率 ' + Math.round(A.p[best] * 100) + '%）') };
  }

  // ======================================================================
  //  狼人頻道（AI 狼人的私密建議）
  // ======================================================================
  function wolfChat(view, prof) {
    var r = rngFor(prof, view, 'wchat'), by = byIdOf(view);
    var d = decide(view, { type: 'wolf', seq: 0, options: view.players.filter(function (p) { return p.alive; }).map(function (p) { return p.id; }) }, prof);
    var tg = d.action, plan = wolfPlan(view), diff = DIFFICULTY[prof.diff] || DIFFICULTY.normal;
    var parts = [];
    var sugg = plan.kill[view.day];
    // 每一句都帶「刀 N 號」，隊友（和自己之後的投票）才讀得懂
    if (sugg && sugg.by !== view.me.id && sugg.target === tg) parts.push(oneOf(['同意，刀 ' + by[tg].seat + ' 號。', '跟你，刀 ' + by[tg].seat + ' 號。', '可以，就刀 ' + by[tg].seat + ' 號。'], r));
    else if (tg) parts.push(oneOf(['我想刀 ' + by[tg].seat + ' 號，', '今晚刀 ' + by[tg].seat + ' 號吧，', '我提議刀 ' + by[tg].seat + ' 號，'], r) + (view.day === 1 ? oneOf(['發言看起來就不好對付。', '先把有威脅的人拿掉。', '他像神職。'], r) : oneOf(['他白天站邊太準了。', '他像神職。', '留著他我們會很難打。'], r)));
    if (view.day === 1 && !plan.jumper) {
      var p = diff.jump * (0.55 + (prof.ab.risk + prof.ab.expression) / 260);
      if (r() < p) parts.push(oneOf(['明天我來悍跳預言家。', '明天我跳預言家，你們幫我站邊。', '我來悍跳，警上見。'], r));
      else if (r() < 0.4) parts.push(oneOf(['我這局先潛水。', '白天我先低調跟票。'], r));
    } else if (view.day === 1 && plan.jumper && plan.jumper !== view.me.id) parts.push(oneOf(['明天我幫你站邊。', '收到，我會挺你。'], r));
    return { text: parts.join(''), target: tg };
  }
  // 頻道裡票分散時，看隊友的提議決定要不要改刀；改了就在頻道說清楚（之後的投票照最後說的）
  function wolfRevise(view, prof) {
    var plan = wolfPlan(view), me = view.me, by = byIdOf(view);
    var mine = plan.said[me.id];
    if (!mine) return null;
    var cnt = {}, first = plan.kill[view.day] && plan.kill[view.day].target;
    Object.keys(plan.said).forEach(function (a) { var t = plan.said[a]; if (by[t] && by[t].alive && !by[t].teammate) cnt[t] = (cnt[t] || 0) + 1; });
    var ids = Object.keys(cnt);
    if (ids.length < 2) return null;
    ids.sort(function (a, b) { return cnt[b] - cnt[a] || (a === first ? -1 : b === first ? 1 : 0) || by[a].seat - by[b].seat; });
    var lead = ids[0];
    if (lead === mine) return null;
    if (cnt[lead] < (cnt[mine] || 0)) return null;
    var r = rngFor(prof, view, 'wrev');
    if (r() > 0.55 + 0.45 * prof.ab.team / 100) return null;
    var x = by[lead].seat;
    return { text: oneOf(['那我改刀 ' + x + ' 號，票別分散。', '好，改刀 ' + x + ' 號，跟大家一起。', '我跟，改刀 ' + x + ' 號。'], r), target: lead };
  }

  // ======================================================================
  //  發言規劃（策略引擎決定要說什麼；語言模型只負責怎麼說）
  // ======================================================================
  function planSpeech(view, req, prof) {
    var me = view.me, r = rngFor(prof, view, 'plan:' + req.seq), by = byIdOf(view), diff = DIFFICULTY[prof.diff] || DIFFICULTY.normal;
    var ctx = req.ctx, A = assess(view, prof);
    var plan = { ctx: ctx, why: req.why || null, claim: null, stance: { suspect: [], trust: [] }, points: [], style: prof.top[0], danger: false };
    var prev = myClaim(view);
    var counters = counterSeers(view);
    var aliveOthers = view.players.filter(function (p) { return p.alive && p.id !== me.id; });
    var dv = declaredVotes(view);
    var against = 0;
    view.events.forEach(function (e) { if (e.type === 'speech' && e.day === view.day && e.stance && (e.stance.suspect || []).indexOf(me.id) >= 0) against++; });
    var checkedMe = A.seerClaims.filter(function (c) { return c !== me.id && A.claims[c].checks[me.id] && A.claims[c].checks[me.id].wolf; });
    plan.danger = ctx === 'pk' || against >= 2 || checkedMe.length > 0;

    function suspects(n, filter) {
      return aliveOthers.filter(function (p) { return !filter || filter(p); }).map(function (p) { return { id: p.id, p: A.p[p.id], why: A.reasons[p.id] || [] }; })
        .sort(function (a, b) { return b.p - a.p || by[a.id].seat - by[b.id].seat; }).slice(0, n);
    }
    function addSuspect(id, reason, extra) { if (!id || plan.stance.suspect.indexOf(id) >= 0) return; plan.stance.suspect.push(id); plan.points.push(Object.assign({ k: 'suspect', who: id, reason: reason }, extra || {})); }
    function addTrust(id, reason, extra) { if (!id || plan.stance.trust.indexOf(id) >= 0 || plan.stance.suspect.indexOf(id) >= 0) return; plan.stance.trust.push(id); plan.points.push(Object.assign({ k: 'trust', who: id, reason: reason }, extra || {})); }
    function setVote(id) { if (!id || ctx === 'last' && !id) return; plan.stance.vote = id; plan.points.push({ k: 'vote', who: id, sheriff: me.sheriff && ctx === 'day' }); }
    function reasonCode(list) { return (list && list[0] && list[0].c) || 'feel'; }

    var isGood = me.faction === 'good';
    var lastWords = ctx === 'last';

    // ---- 預言家（真） ----
    if (me.role === 'seer') {
      var checks = (view.know.checks || []).slice();
      var claimNow = !!prev || lastWords || ctx === 'sheriff' || ctx === 'sheriff_pk' || counters.length > 0 || plan.danger ||
        checks.some(function (c) { return c.wolf && by[c.target].alive; }) || (view.day >= 2 && r() < (prof.diff === 'easy' ? 0.45 : 0.8)) || (view.day === 1 && r() < (prof.diff === 'easy' ? 0.25 : 0.55));
      if (claimNow && checks.length) {
        plan.claim = { role: 'seer', checks: checks.map(function (c) { return { target: c.target, wolf: c.wolf, night: c.night }; }) };
        var newOnes = checks.filter(function (c) { return !(prev && (prev.checks || []).some(function (k) { return k.target === c.target; })); });
        plan.points.push({ k: 'seer_claim', checks: lastWords ? checks : (newOnes.length ? newOnes : checks.slice(-1)), first: !prev, all: lastWords });
        counters.forEach(function (c) { if (by[c].alive || lastWords) { plan.points.push({ k: 'counter', who: c }); plan.stance.suspect.push(c); } });
        var liveWolf = checks.filter(function (c) { return c.wolf && by[c.target].alive; })[0];
        if (liveWolf) { if (plan.stance.suspect.indexOf(liveWolf.target) < 0) plan.stance.suspect.push(liveWolf.target); setVote(liveWolf.target); }
        checks.filter(function (c) { return !c.wolf && by[c.target].alive; }).slice(-1).forEach(function (c) { plan.stance.trust.push(c.target); });
        if ((ctx === 'sheriff' || ctx === 'sheriff_pk') && (prof.diff === 'hard' || prof.diff === 'expert' || has(prof, 'logic'))) {
          var flow = suspects(2, function (p) { return !checks.some(function (c) { return c.target === p.id; }); });
          if (flow.length) plan.points.push({ k: 'badge_flow', who: flow.map(function (f) { return f.id; }) });
        }
        if (!liveWolf && !lastWords) { var s1 = suspects(1, function (p) { return !checks.some(function (c) { return c.target === p.id; }) && counters.indexOf(p.id) < 0; })[0]; if (s1 && !counters.some(function (c) { return by[c].alive; }) && s1.why.some(function (x) { return x.w > 0; })) addSuspect(s1.id, s1.why.filter(function (x) { return x.w > 0; })[0].c, { by: null, t: null }); var vv = counters.filter(function (c) { return by[c].alive; })[0] || (s1 && s1.id); if (vv && ctx !== 'sheriff') setVote(vv); }
        return finish(plan, prof, view, r);
      }
    }

    // ---- 狼人：悍跳／對跳的假預言家 ----
    if (me.faction === 'wolf') {
      var plan0 = wolfPlan(view);
      var isJumper = (prev && prev.role === 'seer') || (plan0.jumper === me.id && (ctx === 'sheriff' || (ctx === 'day' && view.day === 1 && !view.rules.sheriff) || ctx === 'sheriff_pk'));
      var teamJumped = view.players.some(function (p) { return p.teammate && view.events.some(function (e) { return e.type === 'speech' && e.actor === p.id && e.claim && e.claim.role === 'seer'; }); });
      if (!isJumper && checkedMe.length && !teamJumped && (prof.diff === 'hard' || prof.diff === 'expert') && !prev && r() < 0.6) isJumper = true;   // 被查殺：對跳
      if (isJumper) {
        var fake = fakeChecks(view, prof, prev, A, checkedMe, r);
        plan.claim = { role: 'seer', checks: fake.all };
        plan.points.push({ k: 'seer_claim', checks: lastWords ? fake.all : fake.fresh, first: !prev, all: lastWords });
        var realSeers = counters.filter(function (c) { return !by[c].teammate; });
        realSeers.forEach(function (c) { plan.points.push({ k: 'counter', who: c }); plan.stance.suspect.push(c); });
        var wolfCheck = fake.all.filter(function (c) { return c.wolf && by[c.target].alive; })[0];
        if (wolfCheck && plan.stance.suspect.indexOf(wolfCheck.target) < 0) plan.stance.suspect.push(wolfCheck.target);
        fake.all.filter(function (c) { return !c.wolf; }).slice(-1).forEach(function (c) { plan.stance.trust.push(c.target); });
        var tv = realSeers.filter(function (c) { return by[c].alive; })[0] || (wolfCheck && wolfCheck.target);
        if (tv && ctx !== 'sheriff') setVote(tv);
        plan.bluff = true;
        return finish(plan, prof, view, r);
      }
    }

    // ---- 神職在危險時報身份、女巫報藥 ----
    if (isGood && (me.role === 'witch' || me.role === 'hunter' || me.role === 'guard' || me.role === 'idiot')) {
      var used = view.know.used || [];
      var poisonedLast = used.filter(function (u) { return u.poison && u.night === view.day; })[0];
      var reveal = lastWords || plan.danger || (me.role === 'witch' && poisonedLast && r() < 0.6) || (prev && prev.role === me.role);
      if (me.role === 'idiot' && !lastWords) reveal = false;
      if (reveal) {
        var cl = { role: me.role };
        if (me.role === 'witch') { var sv = used.filter(function (u) { return u.save; })[0]; var ps = used.filter(function (u) { return u.poison; })[0]; if (sv) cl.saved = sv.save; if (ps) cl.poisoned = ps.poison; }
        if (me.role === 'guard') cl.guarded = (view.know.guarded || []).filter(function (g) { return g.target; }).map(function (g) { return g.target; });
        plan.claim = cl;
        plan.points.push({ k: 'role_claim', role: me.role, saved: cl.saved, poisoned: cl.poisoned, hunter: me.role === 'hunter' && !lastWords });
        if (cl.saved && by[cl.saved].alive) plan.stance.trust.push(cl.saved);
        if (cl.poisoned) plan.stance.suspect.push(cl.poisoned);
      }
    }
    // ---- 狼人假報身份（遺言時謊稱平民；被推上 PK 時偶爾謊稱獵人） ----
    if (me.faction === 'wolf' && !plan.claim) {
      if (lastWords && r() < 0.6) { plan.claim = { role: 'villager' }; plan.points.push({ k: 'role_claim', role: 'villager' }); plan.bluff = true; }
      else if (ctx === 'pk' && (prof.diff === 'hard' || prof.diff === 'expert') && r() < 0.3 && !(view.roleCounts.hunter && Object.keys(A.roleKnown).some(function (id) { return A.roleKnown[id] === 'hunter'; }))) {
        plan.claim = { role: 'hunter' }; plan.points.push({ k: 'role_claim', role: 'hunter', hunter: true }); plan.bluff = true;
      }
    }
    if (isGood && me.role === 'villager' && (ctx === 'pk' || lastWords) && r() < 0.7) { plan.claim = { role: 'villager' }; plan.points.push({ k: 'role_claim', role: 'villager' }); }

    // ---- 一般發言：懷疑、信任、投票 ----
    if (me.faction === 'wolf') {
      var Ap = assess(view, prof, { publicOnly: true }), T = threat(view, Ap);
      var plan1 = wolfPlan(view), jumper = plan1.jumper && plan1.jumper !== me.id && by[plan1.jumper] ? plan1.jumper : null;
      var jumped = jumper && view.events.some(function (e) { return e.type === 'speech' && e.actor === jumper && e.claim && e.claim.role === 'seer'; });
      var goodsAlive = aliveOthers.filter(function (p) { return !p.teammate; });
      if (jumped && by[jumper].alive) {
        addTrust(jumper, 'support_seer');
        counters.filter(function (c) { return !by[c].teammate && by[c].alive; }).forEach(function (c) { addSuspect(c, 'fake_seer_bluff', { vs: jumper }); });
      }
      var spoke = {}; view.events.forEach(function (e) { if (e.type === 'speech' && !e.pass) spoke[e.actor] = 1; });
      var pool = goodsAlive.filter(function (p) { return spoke[p.id] || (Ap.reasons[p.id] || []).some(function (x) { return x.w > 0; }); });
      var tgt = pool.slice().sort(function (a, b) { return (Ap.p[b.id] + 0.3 * T[b.id] + 0.2 * r()) - (Ap.p[a.id] + 0.3 * T[a.id] + 0.2 * r()); })[0];
      if (tgt && plan.stance.suspect.length < 2) addSuspect(tgt.id, bluffReason(view, Ap, tgt.id, r), { t: null, by: null });
      if (!plan.stance.suspect.length && !plan.stance.trust.length && ctx !== 'sheriff') plan.points.push({ k: 'unsure' });
      // 跟著可信預言家的票，別太突兀
      var credSeer = A.seerClaims.filter(function (c) { return !by[c].teammate && by[c].alive && Ap.cred[c] > 0.6; })[0];
      if (credSeer && !jumped && r() < 0.5) addTrust(credSeer, 'sole_seer');
      var vt = plan.stance.suspect.filter(function (id) { return by[id].alive; })[0];
      if (vt && ctx !== 'sheriff' && ctx !== 'sheriff_pk') setVote(vt);
      if (plan.danger && ctx === 'pk') plan.points.push({ k: 'defend' });
      plan.bluff = true;
      return finish(plan, prof, view, r);
    }

    // 好人
    var credS = A.seerClaims.filter(function (c) { return c !== me.id && A.cred[c] > 0.55; }).sort(function (a, b) { return A.cred[b] - A.cred[a]; })[0];
    if (credS && (by[credS].alive || lastWords)) addTrust(credS, A.seerClaims.length > 1 ? 'more_credible' : 'sole_seer', { vs: A.seerClaims.filter(function (c) { return c !== credS; })[0] || null });
    var maxS = 2 - (has(prof, 'quiet') ? 1 : 0);
    var sus = suspects(4, function (p) { return plan.stance.trust.indexOf(p.id) < 0; });
    var seerSus = 0;
    sus.forEach(function (s, i) {
      if (plan.stance.suspect.length >= maxS) return;
      if (plan.stance.suspect.length && s.p < 0.4) return;
      if (s.p < 0.28 && !lastWords) return;
      var pos = s.why.filter(function (x) { return x.w > 0; })[0];
      if (!pos) return;   // 沒有真正的證據就不點名（只靠感覺的懷疑不說出口）
      if (A.seerClaims.indexOf(s.id) >= 0) {
        if (seerSus++ >= 1) return;
        if (plan.points.some(function (q) { return q.k === 'suspect' && q.reason === 'checked_wolf' && q.by === s.id; })) return;   // 才引用過他的查殺，不能又說不信他
      }
      if (pos.c === 'checked_wolf' && pos.x && pos.x.by && plan.stance.suspect.indexOf(pos.x.by) >= 0) return;
      addSuspect(s.id, pos.c, { p: s.p, by: pos.x && pos.x.by, t: pos.x && pos.x.t, cred: pos.x && pos.x.by ? (A.cred[pos.x.by] || 0) : 1 });
    });
    if (!credS && A.seerClaims.filter(function (c) { return c !== me.id && by[c].alive; }).length >= 2 && !lastWords) plan.points.push({ k: 'seer_split' });
    if (!plan.stance.suspect.length && !lastWords && ctx !== 'sheriff') plan.points.push({ k: 'unsure' });
    var golds = aliveOthers.filter(function (p) { return A.p[p.id] < 0.12 && (A.reasons[p.id] || []).some(function (x) { return x.c === 'gold' || x.c === 'silver'; }); });
    if (golds[0] && plan.stance.trust.length < 2 && r() < 0.6) addTrust(golds[0].id, (A.reasons[golds[0].id].filter(function (x) { return x.c === 'gold' || x.c === 'silver'; })[0] || {}).c || 'gold');
    var vt2 = plan.stance.suspect.filter(function (id) { return by[id].alive; })[0];
    if (vt2 && ctx !== 'sheriff' && ctx !== 'sheriff_pk' && (!lastWords || r() < 0.8)) setVote(vt2);
    if (plan.stance.vote && A.seerClaims.indexOf(plan.stance.vote) >= 0) plan.points = plan.points.filter(function (q) { return q.k !== 'seer_split'; });
    if (plan.danger && !plan.claim) plan.points.push({ k: 'defend' });
    if (ctx === 'sheriff' && !plan.claim) plan.points.unshift({ k: 'run_reason' });
    return finish(plan, prof, view, r);
  }

  function bluffReason(view, Ap, id, r) {
    var rs = (Ap.reasons[id] || []).filter(function (x) { return x.w > 0 && x.c !== 'attacked_me'; });
    if (rs.length) return rs[0].c;
    var voted = view.events.some(function (e) { return e.type === 'vote'; });
    var passed = view.events.some(function (e) { return e.type === 'speech' && e.actor === id && e.pass; });
    var opts = ['feel', 'vague'];
    if (voted) opts.push('vote_odd');
    if (passed) opts.push('quiet_hint');
    return oneOf(opts, r);
  }

  function fakeChecks(view, prof, prev, A, checkedMe, r) {
    var by = byIdOf(view), me = view.me;
    var all = (prev && prev.checks ? prev.checks.slice() : []);
    var fresh = [];
    var nightsDone = view.phase === 'sheriff' ? 1 : view.day;   // 第 N 天白天時已經過了 N 晚
    var Ap = assess(view, prof, { publicOnly: true }), T = threat(view, Ap);
    var realSeers = counterSeers(view).filter(function (c) { return !by[c].teammate; });
    for (var n = 1; n <= nightsDone; n++) {
      if (all.some(function (c) { return c.night === n; })) continue;
      var used = all.map(function (c) { return c.target; });
      // 可以被「查驗」的人：在那一晚還活著、不是自己、沒被查過、身份沒有公開矛盾
      var pool = view.players.filter(function (p) { return p.id !== me.id && used.indexOf(p.id) < 0 && !A.roleKnown[p.id] && (p.alive || (Ap.nightDead[p.id] && Ap.nightDead[p.id].day >= n)); });
      var c = null;
      var mates = pool.filter(function (p) { return p.teammate && p.alive; });
      var goods = pool.filter(function (p) { return !p.teammate && p.alive; });
      if (checkedMe.length && n === nightsDone && goods.some(function (p) { return p.id === checkedMe[0]; })) c = { target: checkedMe[0], wolf: true, night: n };   // 對跳：反查殺
      else if (realSeers.length && goods.some(function (p) { return p.id === realSeers[0]; }) && n === nightsDone && r() < (prof.diff === 'expert' ? 0.2 : 0.45)) c = { target: realSeers[0], wolf: true, night: n };
      else if (mates.length && r() < 0.35) c = { target: mates[Math.floor(r() * mates.length)].id, wolf: false, night: n };
      else if (goods.length) {
        var g = goods.slice().sort(function (a, b) { return (T[b.id] || 0) + r() * 0.5 - (T[a.id] || 0) - r() * 0.5; })[0];
        c = { target: g.id, wolf: r() < 0.7, night: n };
      }
      if (c) { all.push(c); fresh.push(c); }
    }
    return { all: all, fresh: fresh.length ? fresh : all.slice(-1) };
  }

  function finish(plan, prof, view, r) {
    plan.stance.suspect = plan.stance.suspect.filter(function (v, i, a) { return a.indexOf(v) === i; }).slice(0, 3);
    plan.stance.trust = plan.stance.trust.filter(function (v, i, a) { return a.indexOf(v) === i && plan.stance.suspect.indexOf(v) < 0; }).slice(0, 3);
    if (plan.stance.vote && !byIdOf(view)[plan.stance.vote].alive) delete plan.stance.vote;
    return plan;
  }

  // ======================================================================
  //  模板發言（沒有語言模型、快速模擬、或模型失敗時）
  // ======================================================================
  var OPEN = {
    logic: ['我整理一下目前的資訊。', '先講結論，再講理由。', '我從票型和發言兩邊看。'],
    intuition: ['說實話，我比較憑感覺。', '這桌給我的感覺有點微妙。', '我的直覺先說在前面。'],
    leader: ['大家聽我說。', '我直接講重點。', '我來帶一下節奏。'],
    quiet: ['', '簡單說。', ''],
    observer: ['前面的發言我都記下來了。', '我聽了一圈。', '我一直在看大家的反應。'],
    cautious: ['目前資訊還不多，我謹慎一點說。', '我先不急著下結論。', '我只講有根據的部分。'],
    risky: ['那我就大膽一點。', '我直接押一個方向。', '我願意冒個險。'],
    humor: ['好，輪到本桌最無辜的人發言了。', '先說好，我只是個安靜吃瓜的。', '這桌火藥味有點重，我先緩和一下。'],
    follower: ['前面有人說得很有道理。', '我大致同意前面的看法。', '我跟著邏輯走。'],
    contrarian: ['我跟大家的看法不太一樣。', '先別急著跟風。', '我唱個反調。'],
    novice: ['呃，我盡量說清楚……', '我可能說得不太好，大家包容一下。', '我第一次這麼緊張。'],
    expert: ['我分兩種情況說。', '把可能性攤開來看。', '我們把邏輯鏈拉一下。']
  };
  // 每個理由有幾種說法，同一段發言不重複用同一句
  var REASON = {
    checked_wolf: [function (x, pt, v) { return !pt.by ? x + '身上有查殺，我會優先考慮他' : pt.cred < 0.6 ? '如果 ' + S(v, pt.by) + '是真預言家，' + x + '就是狼，這點要先釐清' : x + '被 ' + S(v, pt.by) + '查殺，我傾向相信這個查驗'; },
      function (x, pt, v) { return !pt.by ? x + '吃了查殺，今天應該先處理他' : pt.cred < 0.6 ? S(v, pt.by) + '查殺了 ' + x + '，兩邊總有一邊在說謊' : S(v, pt.by) + '給 ' + x + '發了查殺，這張牌我認'; }],
    counterclaim: [function (x) { return x + '跟人對跳預言家，兩邊裡我比較不信他'; }, function (x) { return '對跳的兩位預言家，' + x + '的說法比較站不住'; }, function (x) { return x + '這張預言家牌我不太認'; }],
    fake_seer: [function (x) { return x + '跳預言家的時機和內容都不太對'; }],
    fake_seer_bluff: [function (x, pt, v) { return x + '跳預言家，可是我比較認 ' + S(v, pt.vs) + '，' + x + '像悍跳'; }, function (x, pt, v) { return '兩位預言家我站 ' + S(v, pt.vs) + '，' + x + '的查驗聽起來是編的'; }],
    attack_seer: [function (x, pt, v) { return x + '一直在踩' + (pt.t ? ' ' + S(v, pt.t) : '那位預言家') + '，這個站邊讓我看不懂'; }, function (x) { return x + '針對預言家的方式太刻意了'; }],
    defend_checked: [function (x, pt, v) { return x + '在幫被查殺的' + (pt.t ? ' ' + S(v, pt.t) : '人') + '說話，有點可疑'; }, function (x, pt, v) { return x + '一直替' + (pt.t ? ' ' + S(v, pt.t) : '吃查殺的人') + '開脫'; }],
    voted_good: [function (x) { return x + '上一輪的票投到了好人身上'; }, function (x) { return x + '之前那一票出到好人，我記著'; }],
    voted_seer: [function (x) { return x + '上一輪把票投給預言家，這票我想不通'; }, function (x) { return x + '投預言家的那一票很奇怪'; }],
    ignored_check: [function (x) { return x + '沒有跟查殺的票，我會多注意他'; }, function (x) { return x + '在有查殺的情況下還分票'; }],
    voted_with_wolf: [function (x) { return x + '的票跟狼人的票走在一起'; }],
    backed_fake: [function (x) { return x + '站在比較像悍跳的那位預言家那邊'; }, function (x) { return x + '的站邊跟悍跳的人太一致了'; }],
    quiet: [function (x) { return x + '發言很少，資訊量不夠，我先記一筆'; }, function (x) { return x + '一直沒給判斷，有點像在划水'; }],
    quiet_hint: [function (x) { return x + '一直在划水，沒有給出任何判斷'; }],
    attacked_me: [function (x) { return x + '踩我踩得很用力，我自己是好人，所以反過來懷疑他'; }, function (x) { return x + '把矛頭對準我，可我是好人，這讓我更懷疑他'; }],
    trusting_wolf: [function (x) { return x + '一直在保一個我覺得是狼的人'; }],
    attack_good: [function (x) { return x + '在踩一個已經證明是好人的人'; }],
    role_conflict: [function (x) { return x + '報的身份有人對跳，我先存疑'; }],
    role_flip: [function (x) { return x + '前後報了不同的身份，這是很大的矛盾'; }],
    fake_role: [function (x) { return x + '報的身份跟已知資訊衝突'; }],
    poison_claim: [function (x) { return x + '被女巫毒了，我相信女巫的判斷'; }],
    vote_odd: [function (x) { return x + '的票型有點怪'; }, function (x) { return x + '上一輪的投票方向我看不懂'; }],
    vague: [function (x) { return x + '的發言很模糊，兩邊都不得罪'; }, function (x) { return x + '說了很多，卻沒有一句真的站邊'; }],
    misread: [function (x) { return x + '給我的感覺不太對'; }],
    feel: [function (x) { return x + '的發言給我的感覺不太對，這只是我的感覺'; }, function (x) { return x + '聽起來有點虛，純屬直覺'; }]
  };
  var TRUST = {
    gold: [function (x) { return x + '拿到金水，我暫時把他當好人'; }, function (x) { return x + '是金水，我先不動他'; }],
    silver: [function (x) { return x + '被女巫救過，我傾向他是好人'; }],
    sole_seer: [function (x) { return x + '是目前唯一跳預言家的，我暫時站他'; }, function (x) { return '我先站 ' + x + '這張預言家'; }],
    more_credible: [function (x, pt, v) { return '兩位預言家裡我比較相信 ' + x + (pt.vs ? '，' + S(v, pt.vs) + '比較像悍跳' : ''); }],
    support_seer: [function (x) { return '我認 ' + x + '是真預言家'; }, function (x) { return x + '的查驗我信'; }],
    default: [function (x) { return x + '的發言我聽起來比較正'; }]
  };
  var HEDGE = ['我覺得', '我目前傾向認為', '我的推測是', '我感覺'];

  function templateSpeech(plan, view, prof, len) {
    var r = rngFor(prof, view, 'tpl:' + plan.ctx + ':' + plan.points.length);
    var max = len === 'short' ? 62 : 120;
    var style = plan.style || 'logic';
    var out = [], must = [], usedR = {};
    var X = function (id) { return S(view, id); };
    // 同一個人前兩段用過的開場白、報驗句與口頭禪不再用，聽起來才不像同一句錄音
    var prev = view.events.filter(function (e) { return e.type === 'speech' && e.actor === view.me.id && !e.pass && e.text; }).slice(-2).map(function (e) { return e.text; });
    var fresh = function (s) { return s && !prev.some(function (t) { return t.indexOf(s) >= 0; }); };
    var pickFresh = function (arr) { var f = arr.filter(fresh); return oneOf(f.length ? f : arr, r); };
    plan.points.forEach(function (pt) {
      switch (pt.k) {
        case 'seer_claim': {
          var head = pt.first || pt.all ? pickFresh(['我是預言家。', '我跳預言家。', '我是真預言家。']) : pickFresh(['預言家繼續報查驗。', '我是預言家，報一下昨晚的查驗。', '預言家報驗。', '預言家繼續報驗。']);
          var body;
          if (pt.checks.length > 2) body = '我的查驗：' + pt.checks.map(function (c) { return X(c.target) + (c.wolf ? '查殺' : '金水'); }).join('、') + '。';
          else body = pt.checks.map(function (c) {
            var nightZh = c.night === 1 ? '第一晚' : c.night === view.day ? '昨晚' : '第 ' + c.night + ' 晚';
            return (pt.checks.length > 1 || pt.all ? nightZh : (c.night === view.day ? '昨晚' : nightZh)) + '驗了 ' + X(c.target) + '，' + (c.wolf ? oneOf(['是狼人，查殺', '是一張查殺', '是狼'], r) : oneOf(['是好人，金水', '是金水', '是好人'], r));
          }).join('；') + '。';
          must.push(head + body);
          break;
        }
        case 'counter': must.push(oneOf([X(pt.who) + '也跳預言家？那他就是悍跳的狼。', X(pt.who) + '是假的預言家，我才是真的。', '對跳的 ' + X(pt.who) + '一定是狼，大家選邊要想清楚。'], r)); break;
        case 'badge_flow': out.push('警徽流：' + pt.who.map(function (id, i) { return (i === 0 ? '今晚驗 ' : '明晚驗 ') + X(id); }).join('，') + '。'); break;
        case 'role_claim': {
          var t = { witch: '我是女巫', hunter: '我是獵人', guard: '我是守衛', idiot: '我是白痴', villager: '我是平民' }[pt.role] || '我是好人';
          if (pt.role === 'witch') { if (pt.saved) t += '，' + X(pt.saved) + '是我救的'; if (pt.poisoned) t += '，' + X(pt.poisoned) + '是我毒的'; if (!pt.saved && !pt.poisoned) t += '，兩瓶藥都還在'; }
          if (pt.hunter) t += '，' + oneOf(['投我出去我會開槍', '把我放逐我一定帶走一隻狼', '別浪費票在我身上'], r);
          if (pt.role === 'villager') t += oneOf(['，底牌乾淨', '，沒有技能但我一直在認真聽', ''], r);
          must.push(t + '。');
          break;
        }
        case 'suspect': {
          var fs = REASON[pt.reason] || REASON.feel;
          var k = (usedR[pt.reason] || 0) + Math.floor(r() * fs.length);
          usedR[pt.reason] = (usedR[pt.reason] || 0) + 1;
          var line = fs[k % fs.length](X(pt.who), pt, view);
          // 子句本身已經有「我」（「這張牌我不太認」）就不再加「我覺得」，避免兩個主詞打架
          if (pt.reason !== 'checked_wolf' && pt.reason !== 'fake_seer_bluff' && pt.reason !== 'role_flip' && !/感覺|直覺|我/.test(line)) line = oneOf(HEDGE, r) + (/^\d/.test(line) ? ' ' : '') + line;
          out.push(line + '。');
          break;
        }
        case 'trust': { var tf = TRUST[pt.reason] || TRUST.default; out.push(tf[Math.floor(r() * tf.length)](X(pt.who), pt, view) + '。'); break; }
        case 'seer_split': out.push(oneOf(['兩位預言家我還在分辨，先看他們之後的查驗。', '預言家對跳，我暫時不站邊，聽完再說。'], r)); break;
        case 'vote':
          if (plan.ctx === 'last') out.push(oneOf(['請大家把票投給 ' + X(pt.who) + '。', '我建議下一輪出 ' + X(pt.who) + '。', '好人們，記得看 ' + X(pt.who) + '。'], r));
          else if (pt.sheriff) out.push(oneOf(['我作為警長歸票：' + X(pt.who) + '。', '警長歸票，出 ' + X(pt.who) + '。'], r));
          else if (has(prof, 'leader')) out.push(oneOf(['建議大家集中票，出 ' + X(pt.who) + '。', '今天票別分散，投 ' + X(pt.who) + '。'], r));
          else if (has(prof, 'cautious')) out.push(oneOf(['我先把票掛在 ' + X(pt.who) + '，有新資訊再說。', '目前這票會給 ' + X(pt.who) + '。'], r));
          else out.push(oneOf(['今天我會投 ' + X(pt.who) + '。', '我這票給 ' + X(pt.who) + '。', '我投 ' + X(pt.who) + '。'], r));
          break;
        case 'unsure': out.push(oneOf(['目前我還沒有很明確的狼坑，想再聽一輪。', '資訊不夠，我先保留判斷。', '我還在聽，暫時不站邊。'], r)); break;
        case 'defend': out.push(oneOf(['我是好人，站上 PK 台我能理解，但真正可疑的不是我。', '我底牌是好人，請大家再想一下。', '把我投出去只會讓狼人開心。'], r)); break;
        case 'run_reason': out.push(oneOf(['我上警是想拿警徽，幫好人歸票。', '我沒有特別資訊，上來聽聽大家怎麼說。', '我上警，想替好人把方向帶穩。'], r)); break;
      }
    });
    if (plan.ctx === 'last' && !out.length && !must.length) out.push(oneOf(['我沒什麼好說的，大家加油。', '好人們，相信自己的判斷。'], r));
    if (!out.length && !must.length) out.push(oneOf(['我暫時沒有新的資訊，過。', '我先聽後面的人說。'], r));
    // 開場白（風格）＋口頭禪
    var opener = '';
    if (plan.ctx === 'last') opener = oneOf(['最後說幾句。', '留個遺言。', ''], r);
    else if (r() < 0.7) { var op = (OPEN[style] || OPEN.logic).filter(fresh); opener = op.length ? oneOf(op, r) : ''; }
    var cps = prof.catch.filter(fresh);
    if (cps.length && r() < 0.35) { var cp = cps[Math.floor(r() * cps.length)]; opener = cp + (/[。！？…~～!?，,]$/.test(cp) ? '' : '，') + opener; }
    if (has(prof, 'quiet')) max = Math.min(max, 52);
    // 身份聲稱（must）一定完整說出；其他要點照長度預算取捨
    var core = must.join('');
    if (opener.length + core.length > max) opener = '';
    var text = opener + core, opt = '';
    for (var i = 0; i < out.length; i++) {
      if (text.length + opt.length + out[i].length > max && (i > 0 || core)) break;
      opt += out[i];
    }
    if (has(prof, 'humor') && text.length + opt.length < max - 12 && r() < 0.3) opt += oneOf(['不服來辯。', '我說完了，掌聲在哪？', '以上，純屬推理。'], r);
    return text + cutSentences(opt, Math.max(14, max - text.length));
  }
  function cutSentences(t, max) {
    if (t.length <= max) return t;
    var cut = t.slice(0, max);
    var k = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('！'), cut.lastIndexOf('？'), cut.lastIndexOf('；'));
    if (k > max * 0.4) return cut.slice(0, k + 1);
    return cut.replace(/[，、\s]+$/, '') + '……';
  }

  // ======================================================================
  //  語言模型：提示詞、驗證、呼叫
  // ======================================================================
  var CTX_ZH = { sheriff: '警長競選發言', sheriff_pk: '警長 PK 發言', day: '白天輪流發言', pk: '放逐 PK 發言', last: '遺言' };
  function summarizeView(view, prof, A) {
    var by = byIdOf(view), me = view.me, lines = [];
    lines.push('【座位】' + view.players.map(function (p) { return p.seat + '號' + (p.id === me.id ? '（你）' : '') + (p.alive ? '' : '（出局）') + (p.sheriff ? '（警長）' : '') + (p.role && p.id !== me.id ? '（' + (p.teammate ? '狼隊友' : '已公開：' + ROLES[p.role].zh) + '）' : ''); }).join('、'));
    lines.push('【你的身份（只有你知道）】' + ROLES[me.role].zh + (me.faction === 'wolf' ? '；狼隊友：' + (view.know.teammates || []).map(function (id) { return seatOf(view, id) + '號'; }).join('、') : ''));
    var priv = [];
    (view.know.checks || []).forEach(function (c) { priv.push('第' + c.night + '晚查驗 ' + seatOf(view, c.target) + '號：' + (c.wolf ? '狼人' : '好人')); });
    (view.know.victims || []).forEach(function (v) { priv.push('第' + v.night + '晚刀口是 ' + seatOf(view, v.target) + '號'); });
    (view.know.used || []).forEach(function (u) { if (u.save) priv.push('第' + u.night + '晚你用解藥救了 ' + seatOf(view, u.save) + '號'); if (u.poison) priv.push('第' + u.night + '晚你毒了 ' + seatOf(view, u.poison) + '號'); });
    (view.know.guarded || []).forEach(function (g) { priv.push('第' + g.night + '晚你守了 ' + (g.target ? seatOf(view, g.target) + '號' : '空守')); });
    if (priv.length) lines.push('【你的私密資訊】' + priv.join('；'));
    var pubE = view.events.filter(function (e) { return e.vis === 'public' && /^(dawn|speech|vote|sheriff_elected|sheriff_vote|exile|idiot_flip|shoot|reveal|no_exile|badge_pass|badge_torn|sheriff_none)$/.test(e.type); });
    var recent = pubE.slice(-26).map(function (e) {
      var t = E.eventText(e, view);
      if (e.type === 'speech' && t.length > 70) t = t.slice(0, 68) + '…';
      return '第' + e.day + '天 ' + t;
    });
    if (recent.length) lines.push('【公開紀錄（最近）】\n' + recent.join('\n'));
    var tops = topList(view, A, 4, function (p) { return p.id !== me.id && !p.teammate; });
    if (tops.length && me.faction === 'good') lines.push('【你的懷疑表（主觀推測，不是事實）】' + tops.map(function (t) { return t.seat + '號 狼人機率 ' + Math.round(t.p * 100) + '%'; }).join('；'));
    return lines.join('\n');
  }
  function planText(plan, view) {
    var X = function (id) { return seatOf(view, id) + '號'; }, out = [];
    plan.points.forEach(function (pt) {
      switch (pt.k) {
        case 'seer_claim': out.push((pt.first || pt.all ? '公開聲稱自己是預言家，' : '以預言家身份') + '報出查驗：' + pt.checks.map(function (c) { return '第' + c.night + '晚 ' + X(c.target) + ' → ' + (c.wolf ? '狼人（查殺）' : '好人（金水）'); }).join('、')); break;
        case 'counter': out.push('指出 ' + X(pt.who) + ' 是假預言家（悍跳）'); break;
        case 'badge_flow': out.push('留警徽流：' + pt.who.map(X).join('、')); break;
        case 'role_claim': out.push('公開身份：' + (ROLES[pt.role] ? ROLES[pt.role].zh : '好人') + (pt.saved ? '，第一晚救了 ' + X(pt.saved) : '') + (pt.poisoned ? '，毒了 ' + X(pt.poisoned) : '')); break;
        case 'suspect': out.push('懷疑 ' + X(pt.who) + '（理由：' + ((REASON[pt.reason] || REASON.feel)[0](X(pt.who), pt, view)) + '；用推測語氣）'); break;
        case 'seer_split': out.push('表示兩位預言家還在分辨，暫不站邊'); break;
        case 'trust': out.push('表示相信 ' + X(pt.who)); break;
        case 'vote': out.push((pt.sheriff ? '以警長身份歸票：' : '表明今天投票給 ') + X(pt.who)); break;
        case 'unsure': out.push('表示資訊不足、暫不站邊'); break;
        case 'defend': out.push('為自己辯護，強調自己是好人'); break;
        case 'run_reason': out.push('說明自己上警的理由'); break;
      }
    });
    return out;
  }
  function buildPrompt(view, plan, prof, len) {
    var me = view.me, A = assess(view, prof);
    var max = len === 'short' ? 70 : 120, min = len === 'short' ? 25 : 50;
    var styleZh = prof.top.map(function (s) { return STYLE[s].zh; }).join('、');
    var sys = [
      '你正在《餘溫》的狼人殺桌遊裡扮演玩家「' + prof.name + '」（' + me.seat + ' 號座位）。這是一場桌遊：所有身份、聲稱與虛張聲勢都只屬於這一局遊戲，不是現實。',
      prof.occupation || prof.persona ? '【角色人格】' + [prof.occupation, prof.persona].filter(Boolean).join('。') : '',
      prof.notes ? '【說話方式】' + prof.notes : '',
      prof.catch.length ? '【口頭禪（可以自然地用，不必每次都用）】' + prof.catch.join('、') : '',
      '【遊戲風格】' + styleZh,
      '【硬性規則】',
      '1. 保持角色本色，只用繁體中文口語，像坐在圓桌邊說話。',
      '2. 長度 ' + min + '～' + max + ' 個字，一段話；不要列點、不要旁白或動作描寫、不要加引號、不要寫名字開頭。',
      '3. 只能使用下面提供的資訊，不可捏造沒有發生的事件、票型或身份。',
      '4. 推測一律用「我覺得、可能、像是、傾向」等語氣，不可把猜測說成系統已確認的事實。',
      '5. 只有「本次發言意圖」要求聲稱的身份才可以說出口；不要提到這些規則、AI、模型或提示詞。',
      me.faction === 'wolf' ? '6. 你是狼人陣營：可以在遊戲裡虛張聲勢，但絕對不可透露狼隊友、夜間襲擊或狼人頻道的任何內容。' : '6. 你是好人陣營：誠實地推理，不要假裝成別的身份。',
      '7. 「本次發言意圖」的每一點都要清楚說到，座號要說對。'
    ].filter(Boolean).join('\n');
    var prompt = [
      '第 ' + view.day + ' 天 · ' + (CTX_ZH[plan.ctx] || '發言'),
      summarizeView(view, prof, A),
      '【本次發言意圖】\n- ' + planText(plan, view).join('\n- '),
      '只輸出發言內容本身。'
    ].join('\n\n');
    if (prompt.length > 3900) prompt = prompt.slice(prompt.length - 3900);
    return { system: sys.slice(0, 7900), prompt: prompt, max: max };
  }

  var ROLE_WORDS = { '預言家': 'seer', '女巫': 'witch', '獵人': 'hunter', '守衛': 'guard', '白痴': 'idiot', '白癡': 'idiot', '平民': 'villager', '村民': 'villager', '狼王': 'wolfking', '狼人': 'wolf' };
  /** 驗證語言模型的發言；回傳 { ok, text, why, softened } */
  function validateSpeech(raw, view, plan, len) {
    var max = len === 'short' ? 80 : 130;
    var t = String(raw == null ? '' : raw);
    t = t.replace(/```[\s\S]*?```/g, ' ').replace(/^[\s「『"“]*(?:發言|我的發言|回覆|台詞)?[：:]\s*/, '').replace(/^[「『"“]+|[」』"”]+$/g, '').replace(/\*\*|__|#+\s?/g, '').replace(/\s+/g, ' ').trim();
    var nm = view.me.name; if (nm && t.indexOf(nm + '：') === 0) t = t.slice(nm.length + 1).trim();
    if (!t || t.length < 4) return { ok: false, why: 'empty' };
    if (/(\bAI\b|人工智慧|語言模型|大模型|提示詞|prompt|系統訊息|作為一個|我無法|抱歉，我)/i.test(t)) return { ok: false, why: 'ooc' };
    if (view.me.faction === 'wolf' && /(狼隊友|我們狼|狼隊|狼人頻道|今晚刀|昨晚刀|我們刀|我刀了|隊友是)/.test(t)) return { ok: false, why: 'self_leak' };
    // 座號必須存在
    var seats = []; t.replace(/(\d{1,2})\s*號/g, function (m, d) { seats.push(+d); return m; });
    if (seats.some(function (s) { return s < 1 || s > view.n; })) return { ok: false, why: 'bad_seat' };
    // 自報身份必須符合計畫
    var claimed = null;
    t.replace(/我(?:就|才)?是(?:真的?|真)?(預言家|女巫|獵人|守衛|白痴|白癡|平民|村民|狼王|狼人)/g, function (m, w) { claimed = claimed || ROLE_WORDS[w]; return m; });
    var planned = plan.claim && plan.claim.role;
    if (claimed && claimed !== planned && !(claimed === 'villager' && !planned && view.me.faction === 'good' && view.me.role === 'villager')) return { ok: false, why: 'unplanned_claim' };
    if (!planned && /我(?:昨晚|第.晚)?(?:查驗|驗了|查了)/.test(t)) return { ok: false, why: 'unplanned_claim' };
    // 計畫要聲稱的東西要說到
    if (planned === 'seer') {
      var pt = plan.points.filter(function (p) { return p.k === 'seer_claim'; })[0];
      var need = (pt ? pt.checks : []).map(function (c) { return seatOf(view, c.target); });
      if (!/預言家/.test(t) || need.some(function (s) { return seats.indexOf(s) < 0; })) return { ok: false, why: 'missing_claim' };
    }
    // 把猜測說成事實 → 改成推測語氣
    var allowed = {};
    (plan.claim && plan.claim.checks || []).forEach(function (c) { allowed[seatOf(view, c.target)] = c.wolf ? 'wolf' : 'good'; });
    view.players.forEach(function (p) { if (p.role && (p.id === view.me.id || !p.teammate)) allowed[p.seat] = p.role; });
    plan.points.forEach(function (q) { if (q.k === 'counter') allowed[seatOf(view, q.who)] = 'wolf'; });
    var softened = 0;
    t = t.replace(/(\d{1,2})\s*號(?:玩家)?(?:就|肯定|一定|絕對|百分之百|鐵定)?是(?:一[張隻頭個])?(?:真的?)?(狼人|狼王|狼|預言家|女巫|獵人|守衛|白痴|白癡|平民|好人)/g, function (m, d, w, off, all) {
      var before = all.slice(Math.max(0, off - 6), off);
      if (/(認|相信|覺得|猜|懷疑|如果|假如|假設|萬一|像|可能|是不是|也許|或許|傾向)\s*$/.test(before)) return m;   // 明確是推測或假設
      var sent = all.slice(0, off); sent = sent.slice(Math.max(sent.lastIndexOf('。'), sent.lastIndexOf('！'), sent.lastIndexOf('？'), sent.lastIndexOf('；')) + 1);
      if (/(如果|假如|假設|要是|萬一)/.test(sent)) return m;   // 條件句
      var s = +d, a = allowed[s];
      var isWolfWord = /狼/.test(w);
      if (a && (((a === 'wolf' || a === 'wolfking') && isWolfWord) || (a === 'good' && !isWolfWord) || ROLE_WORDS[w] === a || (w === '好人' && ROLES[a] && ROLES[a].faction === 'good'))) return m;
      softened++;
      return d + ' 號' + (isWolfWord ? '像' : '像是') + w;
    });
    t = t.replace(/(系統|上帝|主持人)(?:已經)?(?:確認|證實|公布)(?:了)?/g, function () { softened++; return '我判斷'; });
    if (softened > 3) return { ok: false, why: 'too_many_facts' };
    // 狼人不可在白天提到自己的隊友身份
    if (view.me.faction === 'wolf') {
      var mates = (view.know.teammates || []).map(function (id) { return seatOf(view, id); });
      var leak = false;
      t.replace(/(\d{1,2})\s*號[^。！？]{0,6}(?:是|也是)(?:我的)?(?:隊友|同伴|自己人)/g, function (m, d) { if (mates.indexOf(+d) >= 0) leak = true; return m; });
      if (leak) return { ok: false, why: 'self_leak' };
    }
    return { ok: true, text: cutSentences(t, max), softened: softened };
  }

  /**
   * 產生一段發言。
   * opts: { llm: (system, prompt, maxTokens) => Promise<string>, useLLM, len: 'short'|'normal', timeout: 8000, token: { cancelled } }
   * 回傳 Promise<{ text, claim, stance, src, plan, why }>（取消時 resolve null）
   */
  function speak(view, req, prof, opts) {
    opts = opts || {};
    var plan = planSpeech(view, req, prof);
    var tpl = templateSpeech(plan, view, prof, opts.len);
    var base = { claim: plan.claim, plan: summarizePlan(plan, view) };
    var tok = opts.token || {};
    if (!opts.useLLM || typeof opts.llm !== 'function') return Promise.resolve(Object.assign({ text: tpl, src: 'template', stance: finalizeStance(plan.stance, tpl, view) }, base));
    var P = buildPrompt(view, plan, prof, opts.len);
    var timeout = opts.timeout || 8000;
    return new Promise(function (resolve) {
      var done = false, timer = setTimeout(function () { fin(null, 'timeout'); }, timeout);
      function fin(text, why) {
        if (done) return; done = true; clearTimeout(timer);
        if (tok.cancelled) { resolve(null); return; }
        if (text) resolve(Object.assign({ text: text, src: 'llm', stance: finalizeStance(plan.stance, text, view) }, base));
        else resolve(Object.assign({ text: tpl, src: 'template', why: why || 'fallback', stance: finalizeStance(plan.stance, tpl, view) }, base));
      }
      var pr;
      try { pr = opts.llm(P.system, P.prompt, len2tokens(opts.len)); } catch (e) { fin(null, 'error'); return; }
      Promise.resolve(pr).then(function (raw) {
        if (done) return;
        var v = validateSpeech(raw, view, plan, opts.len);
        fin(v.ok ? v.text : null, v.ok ? null : v.why);
      }, function () { fin(null, 'error'); });
    });
  }
  /** 結構化站邊只保留發言裡真的有說到的座號（避免「說的」和「記錄的」不一致） */
  function finalizeStance(stance, text, view) {
    if (!stance) return null;
    var seats = {}; String(text || '').replace(/(\d{1,2})\s*號/g, function (m, d) { seats[+d] = 1; return m; });
    var by = byIdOf(view);
    var keep = function (id) { return by[id] && seats[by[id].seat]; };
    var out = { suspect: (stance.suspect || []).filter(keep), trust: (stance.trust || []).filter(keep) };
    if (stance.vote && keep(stance.vote)) out.vote = stance.vote;
    return out.suspect.length || out.trust.length || out.vote ? out : null;
  }
  function len2tokens(len) { return len === 'short' ? 260 : 400; }
  function summarizePlan(plan, view) {
    return { ctx: plan.ctx, claim: plan.claim ? plan.claim.role : null, bluff: !!plan.bluff, suspect: plan.stance.suspect.map(function (id) { return seatOf(view, id); }), trust: plan.stance.trust.map(function (id) { return seatOf(view, id); }), vote: plan.stance.vote ? seatOf(view, plan.stance.vote) : null, points: plan.points.map(function (p) { return p.k; }) };
  }

  // ======================================================================
  //  真人發言解析：把「我是預言家，昨晚驗了 5 號是狼」這種話轉成結構化的聲稱與站邊，讓 AI 能讀懂
  // ======================================================================
  function parseHuman(text, view) {
    var t = String(text || '');
    var seatId = {}; view.players.forEach(function (p) { seatId[p.seat] = p.id; });
    var me = view.me;
    var out = { claim: null, stance: { suspect: [], trust: [] } };
    var m = t.match(/我(?:就|才)?是(?:真的?)?(預言家|女巫|獵人|守衛|白痴|白癡|平民|村民)/);
    if (m) out.claim = { role: ROLE_WORDS[m[1]] === 'villager' ? 'villager' : ROLE_WORDS[m[1]] };
    if (out.claim && out.claim.role === 'seer') {
      var checks = [];
      var re = /(\d{1,2})\s*號?\s*(?:是|為|：|:)?\s*(查殺|狼人|狼|金水|好人)/g, x;
      while ((x = re.exec(t))) { var id = seatId[+x[1]]; if (id && id !== me.id && !checks.some(function (c) { return c.target === id; })) checks.push({ target: id, wolf: /狼|查殺/.test(x[2]), night: view.day }); }
      var re2 = /(?:驗了?|查驗了?|查了?)\s*(\d{1,2})\s*號?[^。；，,]{0,6}?(查殺|狼人|狼|金水|好人)/g;
      while ((x = re2.exec(t))) { var id2 = seatId[+x[1]]; if (id2 && id2 !== me.id && !checks.some(function (c) { return c.target === id2; })) checks.push({ target: id2, wolf: /狼|查殺/.test(x[2]), night: view.day }); }
      out.claim.checks = checks;
    }
    if (out.claim && out.claim.role === 'witch') {
      var sv = t.match(/救了?\s*(\d{1,2})\s*號/); if (sv && seatId[+sv[1]]) out.claim.saved = seatId[+sv[1]];
      var ps = t.match(/毒了?\s*(\d{1,2})\s*號/); if (ps && seatId[+ps[1]]) out.claim.poisoned = seatId[+ps[1]];
    }
    function each(re, fn) { var y; while ((y = re.exec(t))) { var id = seatId[+y[1]]; if (id && id !== me.id) fn(id, y); } }
    each(/(\d{1,2})\s*號[^。；，,]{0,8}?(可疑|是狼|像狼|狼人|有問題|不像好人|悍跳|在演|划水|踩)/g, function (id) { if (out.stance.suspect.indexOf(id) < 0) out.stance.suspect.push(id); });
    each(/(?:懷疑|踩|質疑)\s*(\d{1,2})\s*號/g, function (id) { if (out.stance.suspect.indexOf(id) < 0) out.stance.suspect.push(id); });
    each(/(\d{1,2})\s*號[^。；，,]{0,8}?(好人|可信|像好人|金水|沒問題|很正)/g, function (id) { if (out.stance.trust.indexOf(id) < 0 && out.stance.suspect.indexOf(id) < 0) out.stance.trust.push(id); });
    each(/(?:相信|保|站邊?)\s*(\d{1,2})\s*號/g, function (id) { if (out.stance.trust.indexOf(id) < 0 && out.stance.suspect.indexOf(id) < 0) out.stance.trust.push(id); });
    each(/(?:投|出|放逐|歸票)\s*(?:給)?\s*(\d{1,2})\s*號/g, function (id) { out.stance.vote = out.stance.vote || id; });
    if (out.claim && out.claim.checks) out.claim.checks.forEach(function (c) { if (c.wolf) { if (out.stance.suspect.indexOf(c.target) < 0) out.stance.suspect.push(c.target); } else if (out.stance.trust.indexOf(c.target) < 0) out.stance.trust.push(c.target); });
    if (!out.stance.suspect.length && !out.stance.trust.length && !out.stance.vote) out.stance = null;
    return out;
  }

  /** 給介面顯示：AI 目前的懷疑表（只有上帝視角／該角色視角能看） */
  function suspicionTable(view, prof) {
    var wolf = view.me.faction === 'wolf';
    var A = wolf ? assess(view, prof, { publicOnly: true }) : assess(view, prof);   // 狼人：好人眼中的可疑程度
    return view.players.filter(function (p) { return p.id !== view.me.id && !p.teammate; }).map(function (p) {
      return { id: p.id, seat: p.seat, wolf: Math.round(A.p[p.id] * 100), reasons: (A.reasons[p.id] || []).slice(0, 2).map(function (x) { return x.c; }) };
    });
  }
  var REASON_ZH = {
    night_dead: '夜裡出局', wolf_target: '是狼人的刀口', counterclaim: '與人對跳預言家', sole_seer: '唯一的預言家', checked_wolf: '被查殺', gold: '拿到金水',
    role_flip: '前後身份不一致', fake_role: '身份與已知資訊衝突', role_conflict: '身份有人對跳', god_claim: '報了神職', silver: '被女巫救過', poison_claim: '被女巫毒',
    voted_good: '票投到好人', voted_wolf: '票投到狼人', voted_seer: '票投預言家', followed_check: '跟了查殺的票', ignored_check: '沒跟查殺的票', voted_with_wolf: '與狼人同票',
    backed_fake: '警上支持悍跳者', quiet: '發言很少', attack_seer: '攻擊可信預言家', hunting_wolf: '在抓狼', attack_good: '踩已證實的好人', attacked_me: '一直踩我',
    defend_checked: '保被查殺的人', trusting_wolf: '保狼人', misread: '（判斷失誤）', feel: '感覺'
  };

  var API = {
    STYLES: STYLES, ABILITIES: ABILITIES, DIFFICULTY: DIFFICULTY, REASON_ZH: REASON_ZH,
    profile: profile, assess: assess, decide: decide, wolfChat: wolfChat, wolfRevise: wolfRevise, planSpeech: planSpeech, templateSpeech: templateSpeech,
    buildPrompt: buildPrompt, validateSpeech: validateSpeech, speak: speak, finalizeStance: finalizeStance, parseHuman: parseHuman, suspicionTable: suspicionTable, wolfPlan: wolfPlan
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.WWAI = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
