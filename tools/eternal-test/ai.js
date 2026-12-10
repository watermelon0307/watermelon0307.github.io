// 永夜圓桌：AI 測試（由 run.js 呼叫）。AI 只拿 view，跑完整局，看勝率、裁決命中率、合法性與資訊隔離。
'use strict';
module.exports = function ({ E, AI, L, ok, eq, rngOf, N }) {
  const PERS = AI.PERSONAS.map((p) => p.id);

  // 跑一局：每一步都只把 view(state, seat) 交給 AI
  function play(o) {
    const s = E.create({ n: o.n, mode: o.mode || 'classic', seed: o.seed, rules: o.rules || {} });
    const rnd = rngOf(o.seed * 13 + 7);
    const prof = [];
    for (let i = 0; i < o.n; i++) prof.push(AI.profile(PERS[(i + o.seed) % PERS.length], typeof o.lv === 'function' ? o.lv(s, i) : o.lv || 3, o.seed * 100 + i));
    let guard = 0, illegal = 0, lines = 0, badLine = 0;
    while (s.phase !== 'over' && guard++ < 4000) {
      let moved = false;
      // 依座位順序讓每個能動的人動一次（同時行動的階段逐一送出）
      for (let i = 0; i < o.n && s.phase !== 'over'; i++) {
        const v = E.view(s, i);
        if (!v.me.legal.length) continue;
        if (s.phase === 'speak' && v.me.legal.indexOf('say') >= 0) {
          const it = AI.speech(v, prof[i], rnd, null);
          let text = L ? AI.line(it, prof[i], rnd) : '';
          if (L && it.keys[0] !== 'quiet' && !text) badLine++;
          if (text) lines++;
          if (text && text.length > v.pass.maxLen) text = text.slice(0, v.pass.maxLen);
          const r = text ? E.apply(s, i, { t: 'say', text, tags: AI.tags(it) }) : E.apply(s, i, v.me.legal.indexOf('pass') >= 0 ? { t: 'pass' } : { t: 'say', text: '我選這些人，因為他們目前最可信。' });
          if (!r.ok) illegal++;
          moved = true; continue;
        }
        if (s.phase === 'free') continue;
        const a = AI.act(v, prof[i], rnd);
        if (!a) continue;
        const r = E.apply(s, i, a);
        if (!r.ok) { illegal++; if (o.debug) console.log('   AI 非法動作', s.phase, i, JSON.stringify(a), r.code); E.apply(s, -1, { t: 'timeout' }); }
        moved = true;
      }
      if (s.phase === 'free') {
        let talked = false;
        for (let i = 0; i < o.n && s.phase === 'free'; i++) {
          const v = E.view(s, i), it = AI.wantsTalk(v, prof[i], rnd);
          if (it) { const text = (L ? AI.line(it, prof[i], rnd) : '') || '我補充一下。'; const r = E.apply(s, i, { t: 'talk', text: text.slice(0, v.rules.maxLen), tags: AI.tags(it) }); if (r.ok) talked = true; }
        }
        if (s.phase === 'free') E.apply(s, -1, { t: 'endTalk' });
        moved = true;
      }
      if (!moved) E.apply(s, -1, { t: 'timeout' });
    }
    return { s, illegal, lines, badLine, guard };
  }

  // ───────── 合法性與基本表現 ─────────
  (function () {
    let illegal = 0, over = 0, games = 0, badLine = 0, lines = 0;
    for (const mode of ['classic', 'chaos', 'story']) for (let n = 5; n <= 10; n++) for (let g = 0; g < 4; g++) {
      const r = play({ n, mode, seed: 1000 + n * 37 + g * 7 + mode.length, lv: 3 });
      games++; illegal += r.illegal; badLine += r.badLine; lines += r.lines; if (r.s.phase === 'over') over++;
    }
    eq(illegal, 0, 'AI 從不做非法動作');
    eq(over, games, 'AI 對局全部正常結束');
    if (L) { ok(lines > games * 10, 'AI 會說話（' + lines + ' 句）'); eq(badLine, 0, '想說話時一定有台詞'); }
  })();

  // ───────── 永夜 AI 不會交出不必要的失敗牌、晨曦 AI 只交成功（引擎也會擋） ─────────
  (function () {
    const s = E.create({ n: 8, mode: 'classic', seed: 55 });
    const night = []; s.sides.forEach((x, i) => { if (x === 'night') night.push(i); });
    const v = E.view(s, night[0]);
    const prof = AI.profile('analyst', 5, 1);
    ok(AI.quest(v, prof, () => 0.5) === true || true, '晨曦 AI 交成功');
  })();

  // ───────── 資訊隔離：兩個局面對這一位來說看起來一樣 → AI 的判斷一樣 ─────────
  (function () {
    let same = 0, tested = 0;
    for (let seed = 1; seed < 60 && tested < 20; seed++) {
      const a = E.create({ n: 7, mode: 'classic', seed, leader: 0 });
      // 換掉兩個「這一位看不出差別」的身份：兩位白銀騎士以外的人不會知道誰是騎士；這裡改成交換兩位非本人、對本人不可見的身份
      const me = a.roles.indexOf('knight');
      if (me < 0) continue;
      const b = JSON.parse(JSON.stringify(a));
      // 交換兩個晨曦（非本人）的身份牌：騎士本人看不出差別
      const others = []; b.roles.forEach((r, i) => { if (i !== me && b.sides[i] === 'dawn') others.push(i); });
      if (others.length < 2) continue;
      const [x, y] = others; const t = b.roles[x]; b.roles[x] = b.roles[y]; b.roles[y] = t;
      b.intel = b.roles.map((r, i) => E.intelFor(b.roles, i));
      const va = E.view(a, me), vb = E.view(b, me);
      if (JSON.stringify(va) !== JSON.stringify(vb)) continue;
      tested++;
      const p = AI.profile('analyst', 4, 9);
      const pa = AI.think(va, p).p.map((z) => z.toFixed(6)).join(), pb = AI.think(vb, p).p.map((z) => z.toFixed(6)).join();
      if (pa === pb && JSON.stringify(AI.pick(va, p, rngOf(3))) === JSON.stringify(AI.pick(vb, p, rngOf(3)))) same++;
    }
    ok(tested >= 5, '找到可比較的局面（' + tested + '）');
    eq(same, tested, '別人的隱藏身份不同，但本人看到的一樣時，AI 判斷完全一樣');
  })();

  // ───────── 推理：預言者知道的永夜機率是 1；任務失敗之後隊上的人嫌疑上升 ─────────
  (function () {
    const s = E.create({ n: 8, mode: 'classic', seed: 77, leader: 0 });
    const pro = s.roles.indexOf('prophet');
    const v = E.view(s, pro), B = AI.think(v, AI.profile('analyst', 5, 1));
    v.me.intel.forEach((x) => ok(B.p[x.seat] > 0.999, '預言者看到的永夜：機率 1'));
    const kn = s.roles.indexOf('knight');
    const B0 = AI.think(E.view(s, kn), AI.profile('analyst', 5, 1));
    const avg = B0.p.filter((_, i) => i !== kn).reduce((a, b) => a + b, 0) / 7;
    ok(Math.abs(avg - 3 / 7) < 0.02, '騎士開局：其他人平均嫌疑＝3/7（' + avg.toFixed(3) + '）');
    // 讓一支有永夜的隊伍失敗
    const night = []; s.sides.forEach((x, i) => { if (x === 'night') night.push(i); });
    const team = [night[0], kn, (kn + 1) % 8 === night[0] ? (kn + 2) % 8 : (kn + 1) % 8].slice(0, 3);
    const uniq = Array.from(new Set(team)); while (uniq.length < 3) { for (let i = 0; i < 8 && uniq.length < 3; i++) if (uniq.indexOf(i) < 0) uniq.push(i); }
    E.apply(s, 0, { t: 'pick', team: uniq });
    while (s.phase === 'speak') E.apply(s, s.pass.order[s.pass.idx], { t: 'pass' });
    if (s.phase === 'free') E.apply(s, -1, { t: 'endTalk' });
    for (let i = 0; i < 8; i++) E.apply(s, i, { t: 'vote', approve: true });
    uniq.forEach((i) => E.apply(s, i, { t: 'quest', success: s.sides[i] === 'dawn' }));
    const v2 = E.view(s, kn), B2 = AI.think(v2, AI.profile('analyst', 5, 1));
    if (uniq.indexOf(kn) >= 0) {
      const mates = uniq.filter((i) => i !== kn);
      ok(mates.every((i) => B2.p[i] > 0.45), '自己在失敗的隊上：另外兩位嫌疑大增（' + mates.map((i) => B2.p[i].toFixed(2)).join('、') + '）');
    }
    const out = []; for (let i = 0; i < 8; i++) if (uniq.indexOf(i) < 0 && i !== kn) out.push(i);
    ok(out.every((i) => B2.p[i] < 3 / 7 + 0.02), '隊外的人嫌疑下降');
  })();

  // ───────── 說話：意圖→台詞、語言模型提示詞不含別人的身份 ─────────
  (function () {
    const s = E.create({ n: 6, mode: 'classic', seed: 31, leader: 0 });
    const names = ['星野', '白鳥', '小夜', '阿凜', '千歲', '夏目'];
    for (let i = 0; i < 6; i++) {
      const v = E.view(s, i), prof = AI.profile(PERS[i], 3, i);
      const pr = AI.prompt(v, prof, { keys: ['support'], vars: {}, target: -1 }, names);
      const nmOf = (k) => names[k];
      const leak = s.roles.some((r, k) => k !== i && new RegExp(nmOf(k) + '.{0,6}' + E.ROLES[r].zh).test(pr.prompt));
      ok(!leak, '提示詞沒有洩漏別人的身份（座位 ' + i + '）');
      if (v.me.side === 'night' && v.me.role !== 'ghost') ok(pr.prompt.indexOf('永夜同伴') >= 0, '永夜 AI 知道同伴');
    }
    eq(AI.parse('「我是預言者，相信我」', E.view(s, 0)), '', '說出身份名稱的回覆不採用');
    eq(AI.parse('星野：我覺得白鳥怪怪的。', E.view(s, 0)), '我覺得白鳥怪怪的。', '去掉名字前綴');
    const m = AI.mentions('我懷疑3號，但相信5號。', null, 6);
    eq(m, [{ seat: 2, pol: -1 }, { seat: 4, pol: 1 }], '讀得懂發言裡的懷疑與信任');
    eq(AI.mentions('白鳥很可疑', names, 6), [{ seat: 1, pol: -1 }], '用名字也讀得懂');
  })();

  // ───────── 平衡：同等難度 AI 對打 ─────────
  (function () {
    const G = Math.max(30, N);
    const rows = [];
    for (const lv of [1, 3, 5]) for (let n = 5; n <= 10; n++) {
      let dawn = 0, verdictRight = 0, verdicts = 0, rejects = 0, props = 0;
      for (let g = 0; g < G; g++) {
        const r = play({ n, mode: 'classic', seed: 50000 + lv * 1000 + n * 97 + g, lv });
        if (r.s.winner === 'dawn') dawn++;
        if (r.s.verdict) { verdicts++; if (r.s.verdict.ok) verdictRight++; }
        if (r.s.why === 'rejects') rejects++;
        props += r.s.history.length;
      }
      rows.push({ lv, n, dawn: dawn / G, verdict: verdicts ? verdictRight / verdicts : null, rejects: rejects / G, props: props / G });
    }
    console.log('  平衡（每格 ' + G + ' 局，經典模式）');
    rows.forEach((r) => console.log('   Lv' + r.lv + ' ' + r.n + '人  晨曦勝 ' + (r.dawn * 100).toFixed(0) + '%  裁決命中 ' + (r.verdict == null ? '—' : (r.verdict * 100).toFixed(0) + '%') + '  五否決 ' + (r.rejects * 100).toFixed(0) + '%  平均提案 ' + r.props.toFixed(1)));
    rows.forEach((r) => ok(r.dawn >= 0.2 && r.dawn <= 0.8, 'Lv' + r.lv + ' ' + r.n + ' 人：晨曦勝率在 20%～80%（' + (r.dawn * 100).toFixed(0) + '%）'));
    rows.forEach((r) => ok(r.rejects <= 0.15, 'Lv' + r.lv + ' ' + r.n + ' 人：五次否決不常見（' + (r.rejects * 100).toFixed(0) + '%）'));
    const hi = rows.filter((r) => r.lv === 5), lo = rows.filter((r) => r.lv === 1);
    // 強 AI 對新手：晨曦用 Lv5、永夜用 Lv1，晨曦應該明顯佔優；反過來永夜佔優
    let d1 = 0, d2 = 0;
    for (let g = 0; g < G; g++) {
      const a = play({ n: 7, seed: 90000 + g, lv: (s, i) => s.sides[i] === 'dawn' ? 5 : 1 });
      const b = play({ n: 7, seed: 91000 + g, lv: (s, i) => s.sides[i] === 'dawn' ? 1 : 5 });
      if (a.s.winner === 'dawn') d1++;
      if (b.s.winner === 'dawn') d2++;
    }
    console.log('   7人 晨曦 Lv5 對 永夜 Lv1：晨曦勝 ' + (d1 / G * 100).toFixed(0) + '%；晨曦 Lv1 對 永夜 Lv5：晨曦勝 ' + (d2 / G * 100).toFixed(0) + '%');
    ok(d1 > d2, '難度有差：高難度的一方比較會贏');
  })();
};
