/* 餘溫桌遊俱樂部 · 謊言公館 LIAR'S MANOR —— AI 對手（os/liar-ai.js）
 *
 * 公平：AI 只拿 LMEngine.view(s, 自己) —— 自己的手牌、公開的牌數、這一輪大家宣稱了幾張、以前揭曉過的結果、牌組組成。
 *       不看別人的牌，也不看還沒翻開的牌；角色的人設只影響「策略傾向」與表演，不提供任何情報。
 *   decide(view, prof, rnd) → { act:'play', ids, lie } | { act:'challenge' }，另附 think（毫秒）、mood（表情）、tell（只有犬系型會有）
 *   pLie(view, level) → 上一手說謊的估計機率（0..1）；certain＝算得出來一定有人說謊
 *   line(persona, kind, rnd, vars) → 台詞（不會透露自己手上的真假）
 *   guess(text, id) → 從角色描述猜人格
 * 人格（表演）→ 策略（企劃表的初始權重；實際還會看手牌、信譽、局勢與難度）：
 *   犬系型＝誠實派 10%／30%、腹黑型＝詐欺派 70%／45%、理性型＝計算派 35%／55%、傲嬌型＝激進派 60%／80%、
 *   溫柔型＝保守派 20%／15%、戲精型＝戲劇派 50%／50%、電波型＝混沌派（每輪浮動）、三無型＝觀察派 30%／65%
 * 難度：新手（少算牌、雜訊大）、普通、困難（會算牌與機率）、大師（算牌＋記住每個人以前說謊的比例、雜訊小）。
 */
(function (G) {
  'use strict';
  var PERSONAS = [
    { id: 'tsundere', zh: '傲嬌型', style: '激進派', lie: 0.6, doubt: 0.8, note: '喜歡質疑，輸了也嘴硬' },
    { id: 'schemer', zh: '腹黑型', style: '詐欺派', lie: 0.7, doubt: 0.45, note: '真話假話混著出' },
    { id: 'rational', zh: '理性型', style: '計算派', lie: 0.35, doubt: 0.55, note: '計算剩下的牌與機率' },
    { id: 'kuudere', zh: '三無型', style: '觀察派', lie: 0.3, doubt: 0.65, note: '表情平靜，記得每個人的習慣' },
    { id: 'puppy', zh: '犬系型', style: '誠實派', lie: 0.1, doubt: 0.3, note: '反應豐富，容易被看穿' },
    { id: 'wave', zh: '電波型', style: '混沌派', lie: 0.5, doubt: 0.5, note: '出牌方式難以預測' },
    { id: 'gentle', zh: '溫柔型', style: '保守派', lie: 0.2, doubt: 0.15, note: '穩健，盡量保住信譽' },
    { id: 'drama', zh: '戲精型', style: '戲劇派', lie: 0.5, doubt: 0.5, note: '誇張表演、虛張聲勢' }
  ];
  var BY = {}; PERSONAS.forEach(function (p) { BY[p.id] = p; });
  // 難度：w＝看機率的比重、noise＝判斷雜訊、count＝會不會算牌、memory＝記不記得大家說謊的比例
  var LEVELS = [null,
    { zh: '新手', w: 0.3, noise: 0.22, count: false, memory: false, think: [700, 1500] },
    { zh: '普通', w: 0.55, noise: 0.14, count: true, memory: false, think: [900, 2000] },
    { zh: '困難', w: 0.75, noise: 0.08, count: true, memory: true, think: [1000, 2300] },
    { zh: '大師', w: 0.88, noise: 0.04, count: true, memory: true, think: [1100, 2600] }
  ];
  function persona(id) { return BY[id] || BY.rational; }
  function level(lv) { return LEVELS[Math.max(1, Math.min(4, lv | 0))] || LEVELS[2]; }
  function R(rnd) { return typeof rnd === 'function' ? rnd : Math.random; }

  // ───────── 機率 ─────────
  function lnC(n, k) { if (k < 0 || k > n) return -Infinity; var r = 0; for (var i = 1; i <= k; i++) r += Math.log((n - k + i) / i); return r; }
  /** 超幾何：母體 N 張、其中好牌 K 張，抽 n 張，至少 m 張好牌的機率 */
  function atLeast(N, K, n, m) {
    if (m <= 0) return 1; if (m > n || m > K) return 0;
    var tot = lnC(N, n), p = 0;
    for (var x = m; x <= Math.min(n, K); x++) p += Math.exp(lnC(K, x) + lnC(N - K, n - x) - tot);
    return Math.max(0, Math.min(1, p));
  }
  function goodIn(hand, target) { return hand.filter(function (c) { return c.k === target || c.k === 'ill'; }).length; }
  /** 從大家看過的揭曉結果推每個人說謊的比例（沒有紀錄時回 null） */
  function lieRate(view, p) {
    var h = (view.hist || []).filter(function (x) { return x.p === p; });
    if (h.length < 2) return null;
    var l = h.filter(function (x) { return x.lie; }).length;
    return (l + 1) / (h.length + 2);
  }
  /** 上一手說謊的估計機率 */
  function pLie(view, lv) {
    var t = view.top; if (!t) return { p: 0, certain: false };
    var L = level(lv), d = view.deck, tgt = view.target;
    var K = d[tgt] + d.ill, mine = goodIn(view.hand, tgt) + playedGoodMine(view);
    // 這一輪其他人（不含我）宣稱打出的張數
    var claimedOthers = 0, byP = 0;
    view.plays.forEach(function (x) { if (x.p !== view.me) claimedOthers += x.n; if (x.p === t.p) byP += x.n; });
    var hand0 = 5;
    // 一定有人說謊：我手上的真牌＋大家宣稱的已經超過整副牌的真牌數
    if (L.count && mine + claimedOthers > K) {
      // 上一個人自己宣稱的就超過剩下的真牌 → 一定是他
      if (mine + byP > K) return { p: 1, certain: true };
    }
    var N = d.total - view.hand.length - countPlayedMine(view);
    var good = Math.max(0, K - mine);
    var p = 1 - atLeast(N, good, hand0, byP);
    if (!L.count) p = 0.25 + 0.15 * (t.n - 1);   // 新手只看張數：出越多越可疑
    if (L.count && mine + claimedOthers > K) p = Math.max(p, 0.55);   // 有人說謊，但不一定是他
    if (L.memory) { var rate = lieRate(view, t.p); if (rate != null) p = p * 0.65 + rate * 0.35; }
    return { p: Math.max(0, Math.min(1, p)), certain: false };
  }
  // 我這一輪自己打出去的牌（自己本來就知道真假）
  function countPlayedMine(view) { return view.myPlayed ? view.myPlayed.n : 0; }
  function playedGoodMine(view) { return view.myPlayed ? view.myPlayed.good : 0; }

  // ───────── 決定 ─────────
  function decide(view, prof, rnd) {
    rnd = R(rnd); prof = prof || {};
    var P = persona(prof.persona), L = level(prof.lv), tgt = view.target;
    var lieW = P.lie, doubtW = P.doubt;
    if (P.id === 'wave') { lieW = 0.15 + rnd() * 0.7; doubtW = 0.15 + rnd() * 0.7; }
    var me = view.players[view.me] || { badges: 3 };
    var hand = view.hand.slice(), good = hand.filter(function (c) { return c.k === tgt || c.k === 'ill'; }), bad = hand.filter(function (c) { return !(c.k === tgt || c.k === 'ill'); });
    var think = L.think[0] + rnd() * (L.think[1] - L.think[0]);
    if (P.id === 'puppy') think *= 0.75; else if (P.id === 'rational') think *= 1.15; else if (P.id === 'drama') think *= 0.7 + rnd() * 0.9;
    var out = { think: Math.round(think), mood: 'think', tell: false };

    // 1) 要不要揭穿
    if (view.legal && view.legal.challenge) {
      var est = pLie(view, prof.lv);
      var score = est.p * L.w + doubtW * (1 - L.w);
      if (!good.length) score += 0.12;                 // 手上沒有真牌，接下去只能說謊：不如現在揭穿
      if (!hand.length) score += 0.5;
      if (me.badges <= 1) score -= 0.08;               // 只剩一枚信譽：謹慎一點
      if (view.top && view.top.emptied && !hand.length) score += 0.3;
      score += (rnd() * 2 - 1) * L.noise;
      var go = est.certain ? (L.count ? true : rnd() < 0.7) : score > 0.56;
      if (go) { out.act = 'challenge'; out.mood = rnd() < 0.5 ? 'smirk' : 'point'; return out; }
    }
    // 2) 出牌
    var ids = [], lie = false;
    var maxN = Math.min(3, hand.length);
    if (!good.length) {
      // 只能說謊：多半只打一張，騙子多打一點
      var k = Math.min(maxN, 1 + (rnd() < lieW * 0.5 ? 1 : 0));
      ids = pickN(bad, k, rnd); lie = true;
    } else {
      // 先用真的目標牌，幻象留到後面（困難以上）
      var ordered = good.slice().sort(function (a, b) { return (a.k === 'ill') - (b.k === 'ill'); });
      if (L.count === false) ordered = shuffledCopy(good, rnd);
      var nTrue = 1;
      if (good.length >= 2 && rnd() < 0.5 + (P.id === 'tsundere' || P.id === 'drama' ? 0.2 : 0) - (P.id === 'gentle' ? 0.15 : 0)) nTrue = 2;
      if (good.length >= 3 && rnd() < 0.18) nTrue = 3;
      // 手上剩的牌全是真的而且不多：一次出完，這一輪就安全了（困難以上會這樣想）
      if (L.count && !bad.length && good.length <= 3) nTrue = good.length;
      nTrue = Math.min(nTrue, maxN);
      ids = ordered.slice(0, nTrue).map(function (c) { return c.id; });
      // 夾帶一張假的（腹黑、詐欺）：有壞牌、還有位置、照說謊傾向
      var mix = bad.length && ids.length < maxN && rnd() < lieW * 0.55;
      // 或是乾脆全用假的，把真牌留著（虛張聲勢）
      var pure = !mix && bad.length && rnd() < lieW * 0.25;
      if (pure) { ids = pickN(bad, Math.min(maxN, 1 + (rnd() < 0.35 ? 1 : 0)), rnd); lie = true; }
      else if (mix) { ids = ids.concat(pickN(bad, 1, rnd)); lie = true; }
    }
    if (!ids.length && hand.length) ids = [hand[0].id];
    out.act = 'play'; out.ids = ids; out.lie = lie;
    // 表情：不跟真假綁在一起（不然很快就被抓到規律）；只有犬系型說謊時比較容易露餡
    var moods = ['calm', 'think', 'smile', 'shrug', 'tap'];
    out.mood = moods[Math.floor(rnd() * moods.length)];
    if (P.id === 'puppy') { var tl = lie ? 0.55 : 0.12; if (rnd() < tl) { out.mood = 'nervous'; out.tell = true; } }
    if (P.id === 'kuudere') out.mood = 'calm';
    if (P.id === 'drama' && rnd() < 0.5) out.mood = rnd() < 0.5 ? 'nervous' : 'smirk';   // 戲精：假動作，真假都可能
    return out;
  }
  function pickN(list, n, rnd) { return shuffledCopy(list, rnd).slice(0, n).map(function (c) { return c.id; }); }
  function shuffledCopy(a, rnd) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }

  // ───────── 台詞 ─────────
  // {t}＝目標天體、{n}＝張數、{who}＝對象；台詞不透露自己手上的真假
  var LINES = {
    _: {
      play: ['{n} 張{t}。', '{n} 張{t}，請。', '這一手是 {n} 張{t}。'],
      challenge: ['騙子！翻開來看看。', '我不信。', '這一手有問題。'],
      caught: ['……被看穿了。', '嘖，運氣不好。'],
      cleared: ['全部都是真的喔。', '我說了是{t}吧。'],
      right: ['果然。', '我就知道。'],
      wrong: ['……居然是真的。', '失算了。'],
      out: ['我先離席了，接下來看你們的。', '燭火熄了啊……'],
      win: ['今晚的公館，是我的。', '承讓了。'],
      start: ['開始吧。', '面具戴好了嗎？'],
      house: ['沒人接得了這一手了。']
    },
    tsundere: {
      play: ['{n} 張{t}啦，看什麼看。', '哼，{n} 張{t}。不信你就說啊。'],
      challenge: ['騙子！別以為我看不出來！', '這種程度也想騙我？翻開！'],
      caught: ['才、才不是故意的！', '哼，這次讓你而已。'],
      cleared: ['看吧！我才不屑說謊。', '懷疑我？你會後悔的。'],
      right: ['哼，早就看穿了。', '就這樣也想騙人？'],
      wrong: ['……這次不算！', '我、我只是試試看而已。'],
      out: ['哼，我才不在乎呢……下一局一定贏你。', '不是我輸了，是牌不好！'],
      win: ['哼，理所當然。', '早就說了我會贏吧。'],
      start: ['先說好，我不會手下留情。']
    },
    schemer: {
      play: ['{n} 張{t}。……要相信我喔。', '呵，{n} 張{t}。'],
      challenge: ['這張笑臉底下，藏了什麼呢？翻開吧。', '你的手剛才抖了一下喔。'],
      caught: ['哎呀，被發現了。', '呵呵，這次算你厲害。'],
      cleared: ['懷疑別人是要付出代價的。', '可惜，是真的喔。'],
      right: ['我就喜歡看謊言被拆穿的瞬間。', '果然呢。'],
      wrong: ['……有趣，你比我想的更會藏。', '呵，下次就不會了。'],
      out: ['今晚就先玩到這裡吧。', '真遺憾，下次再陪你玩。'],
      win: ['所有人都相信了我想讓你們相信的。', '面具底下的是誰呢？'],
      start: ['今晚，誰會先露出破綻呢？']
    },
    rational: {
      play: ['{n} 張{t}。', '{n} 張{t}，數量合理。'],
      challenge: ['機率上，這一手不太可能是真的。', '剩下的{t}不夠你這樣出。翻開。'],
      caught: ['……計算失誤。', '這一步的風險我算錯了。'],
      cleared: ['數字不會說謊。', '我說過了，是{t}。'],
      right: ['符合預期。', '跟我算的一樣。'],
      wrong: ['小機率事件。', '……我需要重新校正。'],
      out: ['以這個局勢，這是合理的結果。', '先退場，我會記住這一局的資料。'],
      win: ['結論：我贏了。', '算到最後一步了。'],
      start: ['開始計算。']
    },
    kuudere: {
      play: ['{n} 張。', '……{t}，{n} 張。'],
      challenge: ['……騙子。', '翻開。'],
      caught: ['……嗯。', '是嗎。'],
      cleared: ['……是真的。', '嗯。'],
      right: ['……果然。', '嗯，看到了。'],
      wrong: ['……是嗎。', '……失誤。'],
      out: ['……我去旁邊看。', '……結束了。'],
      win: ['……贏了。', '嗯。'],
      start: ['……']
    },
    puppy: {
      play: ['{n} 張{t}！真的真的！', '嘿嘿，{n} 張{t}～'],
      challenge: ['騙子！我、我覺得是騙子！', '這個……我要揭穿！'],
      caught: ['嗚哇——被抓到了！', '咦咦，怎麼看出來的啦！'],
      cleared: ['我就說是真的嘛！', '嘿嘿，是真的喔！'],
      right: ['我猜對了！好耶！', '耶！抓到你了！'],
      wrong: ['嗚……對不起懷疑你了。', '欸？原來是真的……'],
      out: ['嗚嗚，我先去旁邊幫大家加油……', '下一局我一定會更厲害的！'],
      win: ['我贏了！真的嗎？好開心！', '耶——！'],
      start: ['好期待！大家加油！']
    },
    wave: {
      play: ['{n} 張{t}……星星說的。', '今天的{t}是 {n} 個。', '月亮叫我出這幾張。'],
      challenge: ['我聽到你的牌在說謊。', '騙子的味道。'],
      caught: ['啊，宇宙沒站在我這邊。', '嗯？我剛剛出了什麼？'],
      cleared: ['看吧，星星不會騙人。', '{t}在對你笑。'],
      right: ['靈感是對的。', '電波收到了。'],
      wrong: ['……訊號不好。', '哎呀，頻道轉錯了。'],
      out: ['我要回到星星那裡了。', '燭火變成星星了。'],
      win: ['命運的齒輪轉到我這裡了。', '果然今天是幸運日。'],
      start: ['今晚的月色……適合說謊。']
    },
    gentle: {
      play: ['{n} 張{t}，請慢慢判斷。', '{n} 張{t}。'],
      challenge: ['抱歉……我覺得這一手不太對。', '我想確認一下，可以嗎？'],
      caught: ['啊，被你發現了。', '對不起，我只是想試試看。'],
      cleared: ['是真的喔，別擔心。', '沒關係，懷疑也很正常。'],
      right: ['抱歉，我猜到了。', '果然呢……'],
      wrong: ['是我誤會你了，對不起。', '原來是真的，抱歉。'],
      out: ['我先在旁邊看大家，加油。', '玩得很開心，謝謝你們。'],
      win: ['謝謝大家陪我玩。', '……我贏了嗎？謝謝。'],
      start: ['大家慢慢來就好。']
    },
    drama: {
      play: ['女士們先生們——{n} 張{t}！', '這一手，是 {n} 張閃耀的{t}！', '唉……{n} 張{t}。請不要懷疑我。'],
      challenge: ['停！這場戲演不下去了——騙子！', '真相，就在這張牌底下！'],
      caught: ['啊——我的面具碎了！', '不！這不是我想要的結局！'],
      cleared: ['看見了嗎？這就是真相的光輝！', '你傷了一顆誠實的心！'],
      right: ['精彩！拆穿的那一刻太美了！', '這就是名偵探的直覺！'],
      wrong: ['什麼——竟然是真的？', '我被自己的演技騙了！'],
      out: ['謝幕了……請記住我的名字！', '燭火熄滅，好戲落幕。'],
      win: ['掌聲在哪裡？', '這是屬於我的最終幕！'],
      start: ['好戲開場！']
    }
  };
  var TZH = { sun: '太陽', moon: '月亮', star: '星辰' };
  function line(pid, kind, rnd, vars) {
    rnd = R(rnd); vars = vars || {};
    var own = (LINES[pid] && LINES[pid][kind]) || [], gen = LINES._[kind] || [];
    var pool = own.length && rnd() < 0.8 ? own : (gen.length ? gen : own);
    if (!pool.length) return '';
    var s = pool[Math.floor(rnd() * pool.length)];
    return s.replace(/\{t\}/g, TZH[vars.t] || '').replace(/\{n\}/g, vars.n == null ? '' : String(vars.n)).replace(/\{who\}/g, vars.who || '');
  }
  var GUESS = [
    ['tsundere', /傲嬌|嘴硬|彆扭|口是心非/], ['schemer', /腹黑|心機|狡猾|算計|狐狸/], ['rational', /理性|分析|精準|邏輯|醫師|建築|工程|計算/],
    ['kuudere', /三無|面無表情|淡然|清冷|話少|冷淡/], ['puppy', /犬系|大狗狗|元氣|直球|陽光|活潑|單純/], ['wave', /電波|天然|神秘|奇妙|不可思議/],
    ['gentle', /溫柔|溫和|穩重|體貼|治癒/], ['drama', /戲精|誇張|浮誇|表演|演員|毒舌|機智/]
  ];
  function guess(text, id) {
    text = String(text || '');
    for (var i = 0; i < GUESS.length; i++) if (GUESS[i][1].test(text)) return GUESS[i][0];
    var h = 0; id = String(id || text); for (var k = 0; k < id.length; k++) h = (h * 31 + id.charCodeAt(k)) >>> 0;
    return PERSONAS[h % PERSONAS.length].id;
  }

  var API = { PERSONAS: PERSONAS, LEVELS: LEVELS, persona: persona, level: level, decide: decide, pLie: pLie, atLeast: atLeast, line: line, guess: guess, LINES: LINES };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else G.LMAI = API;
})(typeof window !== 'undefined' ? window : this);
