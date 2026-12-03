/* 餘溫・世界大富翁 — AI 玩家（os/tycoon-ai.js）
 *
 * AI 只從引擎給的合法選項裡挑（TycoonEngine.legal），挑法依「個性」：
 *   角色的個性來自 TabletopAI.profile（同一位角色在狼人殺、大富翁是同一套個性），再疊上大富翁的十種玩家原型。
 *   TabletopAI.choose 負責「看走眼」：能力與難度越高，越常選到分數最高的那個。
 * 瀏覽器是 window.TycoonAI（要先載入 tycoon-engine.js，有 tabletop-ai.js 會用上）；Node 可以 require。
 *
 *   TycoonAI.ARCH                         十種原型：戰略家 冒險家 收藏家 建築師 推理者 創意家 合作者 競技者 初學者 休閒玩家
 *   TycoonAI.seat(character|guest, { arch, diff, salt })  → 放進 create({ players }) 的 ai 欄位（純資料，可存檔）
 *   TycoonAI.guessArch(profile)           從角色個性猜最像的原型（大廳預設值）
 *   TycoonAI.decide(S) → { id, arg?, offer? }      目前 actor 的決定（一定是合法選項）
 *   TycoonAI.line(S, pid, kind, ctx)      一句內建台詞（離線、或 AI 服務沒回應時用）；語氣只跟著人設走，永遠不曖昧
 *   TycoonAI.thinkMs(S, pid, weight)      這位玩家想一下要多久
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    let TA = null; try { TA = require('./tabletop-ai.js'); } catch (e) { TA = null; }
    module.exports = factory(require('./tycoon-engine.js'), TA);
  } else root.TycoonAI = factory(root.TycoonEngine, root.TabletopAI || null);
})(typeof self !== 'undefined' ? self : this, function (E, TA) {
  'use strict';
  const D = E.D;

  /* 十種原型：styles 是疊進 TabletopAI 個性的風格、temper 往哪個方向推、ty 是大富翁的判斷參數
     reserve 想留的現金、bias 多敢買（-0.2…0.4）、upMax 一次升幾級、build 加蓋意願、trade 交易意願、collect 收藏意願、
     ride 搭車／傳送的興致、eco 公益出資意願、puzzle 解謎答對率、err 失誤 */
  const ARCH = {
    strategist: { zh: '戰略家', note: '算好每一步：集中買同一區、留足現金應付過路費', styles: ['logic', 'leader'], temper: { focus: 0.25, patience: 0.2, risk: -0.05 }, ty: { reserve: 9000, bias: 0.05, upMax: 2, build: 0.7, trade: 0.7, collect: 0.4, ride: 0.4, eco: 0.4, puzzle: 0.86 } },
    adventurer: { zh: '冒險家', note: '看到機會就衝，愛搭車、愛探索、敢把錢花光', styles: ['risky', 'intuition'], temper: { risk: 0.3, patience: -0.2 }, ty: { reserve: 2500, bias: 0.35, upMax: 3, build: 0.6, trade: 0.4, collect: 0.5, ride: 0.9, eco: 0.3, puzzle: 0.62 } },
    collector: { zh: '收藏家', note: '古董、圖鑑、水晶一個都不想漏', styles: ['observer', 'cautious'], temper: { patience: 0.2, focus: 0.15 }, ty: { reserve: 7000, bias: 0, upMax: 1, build: 0.35, trade: 0.5, collect: 1, ride: 0.6, eco: 0.6, puzzle: 0.75 } },
    architect: { zh: '建築師', note: '地不一定最多，但每塊都要蓋到最高', styles: ['expert', 'logic'], temper: { patience: 0.15, focus: 0.2 }, ty: { reserve: 5000, bias: 0.1, upMax: 3, build: 1, trade: 0.5, collect: 0.3, ride: 0.3, eco: 0.4, puzzle: 0.78 } },
    detective: { zh: '推理者', note: '解謎、找線索、記住每個人手上有什麼', styles: ['observer', 'logic'], temper: { focus: 0.3, talk: -0.1 }, ty: { reserve: 7000, bias: 0, upMax: 2, build: 0.5, trade: 0.5, collect: 0.7, ride: 0.5, eco: 0.4, puzzle: 0.93 } },
    creative: { zh: '創意家', note: '玩法跳躍，常常做出別人想不到的選擇', styles: ['intuition', 'humor'], temper: { risk: 0.15, talk: 0.2 }, ty: { reserve: 5000, bias: 0.15, upMax: 2, build: 0.6, trade: 0.6, collect: 0.6, ride: 0.8, eco: 0.5, puzzle: 0.7, err: 0.06 } },
    cooperator: { zh: '合作者', note: '樂於交易、愛出資公共建設，大家好才是真的好', styles: ['follower', 'cautious'], temper: { generous: 0.3, compete: -0.2 }, ty: { reserve: 6000, bias: 0.05, upMax: 2, build: 0.5, trade: 0.95, collect: 0.4, ride: 0.4, eco: 1, puzzle: 0.72 } },
    competitor: { zh: '競技者', note: '盯著領先的人打，過路費能收多高就收多高', styles: ['contrarian', 'leader', 'risky'], temper: { compete: 0.3, risk: 0.15 }, ty: { reserve: 4000, bias: 0.25, upMax: 3, build: 0.85, trade: 0.35, collect: 0.3, ride: 0.5, eco: 0.2, puzzle: 0.76 } },
    beginner: { zh: '初學者', note: '還在學，有時候會看漏', styles: ['novice'], temper: { focus: -0.2 }, ty: { reserve: 5000, bias: 0.1, upMax: 1, build: 0.4, trade: 0.3, collect: 0.4, ride: 0.5, eco: 0.5, puzzle: 0.5, err: 0.18 } },
    casual: { zh: '休閒玩家', note: '輕鬆玩，邊玩邊聊天，不太計較', styles: ['humor', 'quiet'], temper: { talk: 0.2, compete: -0.25 }, ty: { reserve: 6000, bias: 0.05, upMax: 1, build: 0.45, trade: 0.6, collect: 0.5, ride: 0.6, eco: 0.6, puzzle: 0.64, err: 0.08 } },
  };
  const ARCH_KEYS = Object.keys(ARCH);
  const DEFAULT = { reserve: 6000, bias: 0.05, upMax: 2, build: 0.6, trade: 0.5, collect: 0.5, ride: 0.5, eco: 0.5, puzzle: 0.72, err: 0.04, risk: 0.5, generous: 0.5, compete: 0.5, talk: 0.5 };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function guessArch(prof) {
    if (!prof || !prof.top) return 'casual';
    const t = prof.temper || {}, top = prof.top;
    if (prof.diff === 'easy' || top[0] === 'novice') return 'beginner';
    const score = {};
    ARCH_KEYS.forEach((k) => { const a = ARCH[k]; score[k] = a.styles.reduce((s, st, i) => s + (top.indexOf(st) >= 0 ? (i === 0 ? 1 : 0.6) * (top.indexOf(st) === 0 ? 1.4 : 1) : 0), 0); });
    score.adventurer += ((t.risk || 0.5) - 0.5) * 2; score.cooperator += ((t.generous || 0.5) - 0.5) * 2; score.competitor += ((t.compete || 0.5) - 0.5) * 2;
    score.architect += ((t.patience || 0.5) - 0.5); score.collector += ((t.focus || 0.5) - 0.5);
    return ARCH_KEYS.sort((a, b) => score[b] - score[a])[0];
  }
  /** 坐上桌的 AI：角色（或來賓）＋原型＋難度 → 純資料（存進局裡，換頁、讀檔都還在） */
  function seat(ch, o) {
    o = o || {};
    const diff = o.diff || 'normal';
    let prof = null;
    if (TA && ch) { try { prof = TA.profile(ch, diff, o.salt || ''); } catch (e) { prof = null; } }
    const arch = ARCH[o.arch] ? o.arch : guessArch(prof);
    const out = { arch, diff, family: !!(ch && ch.data && ch.data.familyLock) };
    if (prof) out.prof = { id: prof.id, name: prof.name, guest: prof.guest, persona: prof.persona, notes: prof.notes, occupation: prof.occupation, catch: prof.catch, styles: prof.styles, top: prof.top, ab: prof.ab, temper: prof.temper, diff: prof.diff, seed: prof.seed };
    return out;
  }
  /** 這位 AI 的判斷參數（依原型、個性、難度） */
  function brain(p) {
    const ai = p.ai || {}, A = ARCH[ai.arch] || ARCH.casual, b = Object.assign({}, DEFAULT, A.ty);
    let prof = ai.prof || null;
    if (prof && TA) {
      prof = Object.assign({}, prof, { top: Array.from(new Set(A.styles.concat(prof.top || []))).slice(0, 3), temper: Object.assign({}, prof.temper) });
      Object.keys(A.temper || {}).forEach((k) => { prof.temper[k] = clamp((prof.temper[k] == null ? 0.5 : prof.temper[k]) + A.temper[k], 0.02, 0.98); });
      const ty = TA.forTycoon(prof);
      b.reserve = Math.round((b.reserve + ty.reserve) / 2 / 100) * 100; b.bias = clamp((b.bias + ty.bias) / 2 + 0.02, -0.2, 0.4);
      b.upMax = Math.max(1, Math.round((b.upMax + ty.upMax) / 2)); b.puzzle = clamp((b.puzzle + ty.puzzle) / 2, 0.4, 0.95);
      b.risk = prof.temper.risk; b.generous = prof.temper.generous; b.compete = prof.temper.compete; b.talk = prof.temper.talk;
    } else if (ai.persona) {                                                   // 舊存檔的四種內建個性
      const P = { bold: { reserve: 2500, bias: 0.3, upMax: 3 }, thrifty: { reserve: 12000, bias: -0.1, upMax: 1 }, smart: { reserve: 7000, bias: 0, upMax: 2 }, chill: { reserve: 5000, bias: 0.12, upMax: 2 } }[ai.persona];
      if (P) Object.assign(b, P);
    }
    const diff = ai.diff || (prof && prof.diff) || 'normal';
    b.err = (b.err || 0.04) + ({ easy: 0.12, normal: 0.04, hard: 0.015, expert: 0.005 }[diff] || 0.04);
    b.sharp = { easy: 0.6, normal: 1, hard: 1.8, expert: 3 }[diff] || 1;
    b.prof = prof || { diff, ab: { judge: { easy: 46, normal: 63, hard: 77, expert: 88 }[diff] || 63 }, top: A.styles, temper: { risk: b.risk, patience: 0.5, talk: b.talk, generous: b.generous } };
    return b;
  }

  // ── 小工具 ───────────────────────────────────────────────────────
  function rngFor(S, pid, salt) {                                            // AI 自己的亂數（不動引擎的種子，同一局可重現）
    let h = 2166136261 >>> 0; const s = S.seed + '|' + S.round + '|' + S.turn + '|' + pid + '|' + (S.log.length) + '|' + (salt || '');
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    let a = h;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function choose(b, opts, score, r, ability) {
    if (TA) return TA.choose(b.prof, opts, score, { r, sharp: b.sharp, ability: ability || 'judge' });
    let best = opts[0], bv = -Infinity; opts.forEach((o) => { const v = score(o) + (r() - 0.5) * 0.2 / b.sharp; if (v > bv) { bv = v; best = o; } }); return best;
  }
  const act = (o, extra) => Object.assign({ id: o.id }, extra || {});
  /** 最危險的一筆過路費（決定要留多少現金） */
  function danger(S, p) {
    let d = 0; const B = S.B[p.w];
    B.own.forEach((o, i) => { if (o >= 0 && o !== p.id) d = Math.max(d, E.rentOf(S, p.w, i)); });
    return d;
  }
  const reserveOf = (S, p, b) => Math.max(b.reserve, Math.min(30000, danger(S, p) * 0.6));
  /** 這塊地對 p 值多少（買進、交易時用）：基本價值＋同區加成＋目標加成 */
  function landWorth(S, p, w, i) {
    const t = E.tile(w, i), B = S.B[w], size = E.districtSize(w, t.d);
    const mine = E.owned(S, p.id, w).filter((x) => E.tile(w, x.i).d === t.d && x.i !== i).length;
    let v = t.price * (1 + 0.5 * B.lv[i]) * (B.mort[i] ? 0.55 : 1);
    v *= 1 + 0.18 * mine + (mine + 1 >= size ? 0.4 : 0);
    if (S.goal === 'empire' && w === 'neon') v *= 1.25;
    if (S.goal === 'landmark' || S.goal === 'tri') v *= 1.1;
    return v;
  }
  /** 停在某格的好壞（給控制步數的道具、選目的地用），以金額估 */
  function tileValue(S, p, w, i, b) {
    const t = E.tile(w, i), B = S.B[w];
    if (t.t === 'land') {
      const o = B.own[i];
      if (o < 0) return p.cash - t.price >= reserveOf(S, p, b) * (1 - b.bias) ? t.price * 0.45 + landWorth(S, p, w, i) * 0.1 : 0;
      if (o === p.id) return B.lv[i] < 5 && !B.mort[i] ? 900 + b.build * 900 : 100;
      return -E.rentOf(S, w, i);
    }
    return { go: 1500, explore: 1300 + b.collect * 800, antique: 1200 + b.collect * 1000, puzzle: 1500 * b.puzzle, mystery: 900, shop: 300, fate: 400, func: 400, job: 1800, biz: 500, xplore: 2000, tide: 400, eco: 200, public: 300, auction: 400, trans: 300, gate: 200, rest: 0 }[t.t] || 0;
  }

  // ── 決定 ─────────────────────────────────────────────────────────
  function decide(S) {
    const pid = E.actor(S); if (pid < 0) return null;
    const p = S.players[pid], opts = E.legal(S); if (!opts.length) return null;
    const b = brain(p), r = rngFor(S, pid, opts.length), P = S.pending;
    const by = (id) => opts.find((o) => o.id === id), of = (type) => opts.filter((o) => o.type === type);
    const res = reserveOf(S, p, b);
    if (P) {
      switch (P.k) {
        case 'buy': {
          const buy = by('buy'); if (!buy) return act(by('pass'));
          const t = E.tile(P.w, P.i), left = p.cash - P.price, syn = E.sameDistrict(S, P.w, P.i, p.id) > 0;
          const want = left - res * (1 - b.bias) * (syn ? 0.72 : 1) + (landWorth(S, p, P.w, P.i) - t.price) * 0.8;
          return act(choose(b, [buy, by('pass')], (o) => (o.type === 'buy' ? want : 0), r));
        }
        case 'up': {
          let n = 0; while (n < P.max && n < b.upMax && p.cash - P.cost * (n + 1) >= res * (1.08 - b.bias - b.build * 0.25)) n++;
          if (r() < b.err) n = Math.max(0, n - 1);
          return act(by(n > 0 ? 'up:' + n : 'pass') || by('pass'));
        }
        case 'ride': {
          const rides = of('ride'); if (!rides.length) return act(by('pass'));
          const w = E.W(p.w);
          const sc = (o) => { if (o.type === 'pass') return 0; const d = P.dests[o.k]; return tileValue(S, p, p.w, d.to, b) - d.fee + (b.ride - 0.5) * 1200 + (P.via === 'secret' ? 600 : 0) - (w.board[d.to].t === 'land' && S.B[p.w].own[d.to] >= 0 && S.B[p.w].own[d.to] !== p.id ? 800 : 0); };
          return act(choose(b, rides.concat([by('pass')]), sc, r));
        }
        case 'travel': {
          const go = of('travel'); if (!go.length) return act(by('pass'));
          const here = E.owned(S, p.id, p.w).length, foreign = p.goods.filter((g) => g.w === p.w).length;
          const sc = (o) => { if (o.type === 'pass') return 600 + here * 120; const there = E.owned(S, p.id, o.w).length; return foreign * 900 + (b.ride * 1400) + (there < here ? 500 : -there * 80) - 1500 + r() * 400; };
          return act(choose(b, go.concat([by('pass')]), sc, r));
        }
        case 'shop': {
          const sell = of('gsell'); if (sell.length) return act(sell[0]);
          const gb = of('gbuy').filter((o) => p.cash - D.GOODS.find((g) => g.id === o.g).price >= res);
          if (gb.length && p.goods.length < 2 && r() < 0.6 + b.trade * 0.3) return act(gb[Math.floor(r() * gb.length)]);
          const items = of('shop').filter((o) => p.cash - D.ITEMS[o.item].price >= res * 0.9);
          if (items.length && r() < 0.55 + b.collect * 0.2) { const pref = items.find((o) => ['free', 'ctrl', 'upgrade'].indexOf(D.ITEMS[o.item].kind) >= 0); return act(pref || items[0]); }
          return act(by('pass'));
        }
        case 'antique': {
          const a = p.antiques[P.idx];
          if (a && a.known && !a.real && by('sellAnt')) return act(by('sellAnt'));
          if (by('appraise') && p.cash - P.fee > res * 0.5 && r() < 0.45 + b.collect * 0.5) return act(by('appraise'));
          if (by('restore') && a && a.cond <= 2 && p.cash - P.fix > res && r() < b.collect) return act(by('restore'));
          if (p.cash < res * 0.5 && by('sellAnt') && b.collect < 0.6) return act(by('sellAnt'));
          return act(by('keep'));
        }
        case 'auction': {
          const bad = p.antiques.findIndex((a) => (a.known && !a.real) || a.cond <= 1);
          if (bad >= 0 && by('asell:' + bad)) return act(by('asell:' + bad));
          if (by('abuy') && p.cash - P.price > res * 1.5 && r() < 0.25 + b.collect * 0.5) return act(by('abuy'));
          return act(by('pass'));
        }
        case 'puzzle': {
          const right = by('ans:' + P.pz.a), ok = r() < b.puzzle;
          if (ok || opts.length < 2) return act(right);
          const wrong = opts.filter((o) => o !== right); return act(wrong[Math.floor(r() * wrong.length)]);
        }
        case 'eco': {
          if (!by('fund')) return act(by('pass'));
          const keen = S.goal === 'eco' ? 1.2 : b.eco;
          return act(p.cash - P.cost > res * (S.goal === 'eco' ? 0.4 : 1) && r() < 0.25 + keen * 0.6 ? by('fund') : by('pass'));
        }
        case 'public': {
          const f = of('pub'); if (!f.length) return act(by('pass'));
          const keen = S.goal === 'builder' ? 1.2 : b.eco * 0.8, mine = E.owned(S, p.id, 'neon').length;
          if (!(p.cash - P.cost > res * (S.goal === 'builder' ? 0.5 : 1.2) && (mine >= 3 || S.goal === 'builder') && r() < 0.3 + keen * 0.5)) return act(by('pass'));
          const city = S.ws.neon.city, lowest = f.slice().sort((x, y) => city[x.c] - city[y.c]);
          return act(r() < 0.6 ? lowest[0] : f[Math.floor(r() * f.length)]);
        }
        case 'job': {
          const cnt = {}; E.owned(S, p.id, 'neon').forEach((x) => { const ind = E.tile('neon', x.i).ind; cnt[ind] = (cnt[ind] || 0) + 1; });
          return act(choose(b, opts, (o) => (cnt[D.JOBS[P.opts[o.k]].ind] || 0) + r() * 0.5, r));
        }
        case 'raise': {
          const dump = of('dump'); if (dump.length) return act(dump[0]);
          const ants = of('sellAntK').sort((x, y) => E.antValue(p.antiques[x.k]) - E.antValue(p.antiques[y.k])); if (ants.length && b.collect < 0.8) return act(ants[0]);
          const lv = of('sellLv').sort((x, y) => E.rentOf(S, x.w, x.i) - E.rentOf(S, y.w, y.i)); if (lv.length) return act(lv[0]);
          const mort = of('mort').sort((x, y) => landWorth(S, p, x.w, x.i) - landWorth(S, p, y.w, y.i)); if (mort.length) return act(mort[0]);
          if (ants.length) return act(ants[0]);
          return act(by('bankrupt'));
        }
        case 'trade': {
          const o = P.offer, me = p, from = S.players[P.from];
          const val = (side, owner) => side.cash + side.lands.reduce((s, l) => s + landWorth(S, owner, l.w, l.i), 0) + side.antiques.reduce((s, k) => s + E.antValue((owner === me ? me : from).antiques[k] || { id: 0, cond: 1 }), 0);
          const gain = val(o.give, me), lose = val(o.get, me);
          const need = lose * (1.18 - b.generous * 0.22 - b.trade * 0.08) + (o.get.cash > me.cash - res * 0.5 ? 2000 : 0);
          return act(choose(b, [by('accept'), by('reject')], (x) => (x.type === 'accept' ? gain - need : 0), r));
        }
      }
      return act(opts[opts.length - 1]);
    }
    // 自己的回合：先管理資產，再擲骰／結束
    const redeem = of('redeem').filter((o) => p.cash - E.redeemCost(o.w, o.i) > res * 1.6);
    if (redeem.length) return act(redeem[0]);
    if (S.phase === 'roll') {
      const items = of('item');
      for (const o of items) {
        const it = D.ITEMS[o.item];
        if (it.kind === 'ctrl') continue;
        if (it.kind === 'appraise') return act(o, { arg: o.args[0] });
        if (it.kind === 'upgrade') { const best = o.args.map((s) => s.split(':')).sort((x, y) => E.tile(y[0], +y[1]).price - E.tile(x[0], +x[1]).price)[0]; return act(o, { arg: best.join(':') }); }
        if (it.kind === 'tide') return act(o, { arg: E.owned(S, p.id, 'ocean').length >= 3 ? 1 : 3 });
        if (r() < 0.7) return act(o);
      }
      const ctrl = items.find((o) => D.ITEMS[o.item].kind === 'ctrl');
      if (ctrl) {
        const w = E.W(p.w), P2 = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1];
        let exp = 0; for (let s = 2; s <= 12; s++) exp += P2[s] / 36 * tileValue(S, p, p.w, (p.pos + s) % w.n, b);
        let best = 2, bv = -Infinity; for (let s = 2; s <= 12; s++) { const v = tileValue(S, p, p.w, (p.pos + s) % w.n, b); if (v > bv) { bv = v; best = s; } }
        if (bv - exp > 1600 + (1 - b.risk) * 800) return act(ctrl, { arg: best });
      }
    }
    const builds = of('build').filter((o) => p.cash - E.upCost(S, o.w, o.i) >= res * (1.15 - b.bias - b.build * 0.35));
    if (builds.length && r() < 0.35 + b.build * 0.6) {
      const best = builds.sort((x, y) => (E.tile(y.w, y.i).base * (S.B[y.w].lv[y.i] + 1)) - (E.tile(x.w, x.i).base * (S.B[x.w].lv[x.i] + 1)))[0];
      return act(best);
    }
    const trade = proposeTrade(S, p, b, r, of('trade'), res);
    if (trade) return trade;
    return act(by(S.phase === 'roll' ? 'roll' : 'end') || opts[0]);
  }
  /** 想湊齊同一區：跟擁有那塊地的人買（現金報價，依個性加價） */
  function proposeTrade(S, p, b, r, trades, res) {
    if (!trades.length || r() > 0.12 + b.trade * 0.18) return null;
    let best = null;
    E.owned(S, p.id, p.w).forEach((x) => {
      const t = E.tile(p.w, x.i), size = E.districtSize(p.w, t.d), mine = E.owned(S, p.id, p.w).filter((y) => E.tile(p.w, y.i).d === t.d).length;
      if (mine < Math.ceil(size / 2)) return;
      E.W(p.w).board.forEach((u) => {
        if (u.t !== 'land' || u.d !== t.d) return;
        const o = S.B[p.w].own[u.i]; if (o < 0 || o === p.id || S.players[o].out) return;
        const price = Math.round(E.landValue(S, p.w, u.i) * (1.3 + b.risk * 0.4) / 100) * 100;
        if (p.cash - price < res) return;
        const gain = landWorth(S, p, p.w, u.i) - price;
        if (!best || gain > best.gain) best = { to: o, w: p.w, i: u.i, price, gain };
      });
    });
    if (!best) return null;
    const opt = trades.find((o) => o.to === best.to); if (!opt) return null;
    return { id: opt.id, offer: { give: { cash: best.price }, get: { lands: [{ w: best.w, i: best.i }] } } };
  }

  // ── 台詞（內建，不靠語言模型；離線也能玩） ─────────────────────────
  const LINES = {
    buy: { strategist: ['這塊在計畫裡。', '先卡位。'], adventurer: ['買！先買再說！', '這塊我要了～'], collector: ['好地段，收下。', '這塊很有味道。'], architect: ['地基先打好。', '這裡適合蓋點什麼。'], detective: ['這塊的位置很關鍵。', '我注意它很久了。'], creative: ['這塊的形狀我喜歡。', '突然很想擁有它。'], cooperator: ['大家一起把城市蓋起來吧。', '先買下來好好經營。'], competitor: ['搶到了。', '這塊不讓你們。'], beginner: ['這樣買對嗎？買了！', '好像不錯耶。'], casual: ['就它了～', '買來玩玩。'] },
    build: { strategist: ['照進度加蓋。', '收益再往上一階。'], adventurer: ['蓋！蓋到最高！', '一口氣升上去！'], collector: ['好好打理它。', '越來越漂亮了。'], architect: ['這一層的比例剛好。', '再高一點會更好看。'], detective: ['升級，時機剛好。', '這一步算過了。'], creative: ['加一點不一樣的設計。', '我想看它長大。'], cooperator: ['城市又熱鬧一點了。', '一起變好看吧。'], competitor: ['等你們來付過路費。', '再升一級。'], beginner: ['原來可以這樣蓋！', '升級成功了嗎？'], casual: ['住得舒服一點～', '蓋一下好了。'] },
    payRent: { strategist: ['在預算內。', '記下了。'], adventurer: ['小錢啦，下次賺回來！', '沒事沒事！'], collector: ['唉，荷包痛。', '先付吧。'], architect: ['你的樓蓋得不錯。', '付了。'], detective: ['我早料到會停在這。', '嗯，付。'], creative: ['就當參觀費吧。', '這裡的景色值這個價。'], cooperator: ['應該的～', '幫你的店加油。'], competitor: ['下一圈換你付。', '記住了。'], beginner: ['要付這麼多嗎……', '好吧，付給你。'], casual: ['就當請客啦～', '錢財身外之物～'] },
    getRent: { strategist: ['收益入帳。', '如預期。'], adventurer: ['謝謝光臨！', '收到收到！'], collector: ['謝謝惠顧。', '這筆可以買新收藏了。'], architect: ['蓋樓果然值得。', '謝謝支持。'], detective: ['你會停在這，我猜到了。', '收下了。'], creative: ['歡迎再來玩～', '這是藝術的門票。'], cooperator: ['謝謝你～', '下次換我去你那裡。'], competitor: ['付錢付錢。', '這只是開始。'], beginner: ['哇，有錢進來了！', '這就是收租嗎？'], casual: ['謝謝宵夜錢～', '收到啦～'] },
    find: { strategist: ['有用的東西。', '收進來。'], adventurer: ['挖到寶了！', '看吧，冒險有回報！'], collector: ['終於遇到你了。', '收藏 +1！'], architect: ['可以放在展示廳。', '不錯的發現。'], detective: ['線索指向這裡。', '果然在這裡。'], creative: ['好有靈感的東西。', '它在跟我說話。'], cooperator: ['好東西，大家來看。', '運氣真好。'], competitor: ['又多一樣。', '收集進度領先。'], beginner: ['這是什麼？好漂亮！', '我撿到東西了！'], casual: ['好可愛～', '拍下來拍下來！'] },
    dbl: { strategist: ['雙數，再走一次。', '額外回合。'], adventurer: ['雙數！再來！', '手氣正旺！'], collector: ['再擲一次。', '今天運氣不錯。'], architect: ['再一次。', '好。'], detective: ['六分之一的機率。', '再擲。'], creative: ['骰子在跳舞！', '再來一次～'], cooperator: ['哇，雙數耶。', '再一次～'], competitor: ['氣勢在我這。', '繼續。'], beginner: ['一樣的數字！', '還可以再擲？'], casual: ['雙數～', '再擲再擲～'] },
    broke: { strategist: ['這局我算錯了。', '先退場觀戰。'], adventurer: ['我還會回來的！', '衝過頭了哈哈。'], collector: ['收藏只好先放手了。', '下次會更小心。'], architect: ['地基沒打穩。', '下一局重來。'], detective: ['我漏掉了一個變數。', '輸得心服口服。'], creative: ['這也是一種結局。', '好吧，換個玩法。'], cooperator: ['大家加油喔！', '我在旁邊幫你們看。'], competitor: ['下一局見真章。', '不服，再來。'], beginner: ['原來會破產……', '我學到了！'], casual: ['輸了也開心～', '我去倒杯茶。'] },
    win: { strategist: ['照計畫完成。', '謝謝各位。'], adventurer: ['贏啦！今晚我請客！', '冒險成功！'], collector: ['最好的收藏是這場勝利。', '承讓了。'], architect: ['城市完成了。', '這座城很漂亮吧。'], detective: ['真相大白。', '推理結束。'], creative: ['好特別的一局。', '這結局我喜歡。'], cooperator: ['是大家一起玩得好。', '謝謝陪我玩～'], competitor: ['冠軍是我。', '下一局也一樣。'], beginner: ['我、我贏了？', '謝謝大家教我！'], casual: ['咦，我贏了？', '一起去吃宵夜吧～'] },
    trade: { strategist: ['這筆交易對雙方都好。', '考慮一下我的報價。'], adventurer: ['來交易吧！', '這價錢很誠意喔！'], collector: ['能讓給我嗎？', '我很想要那塊。'], architect: ['那塊地剛好接在我的街區。', '讓我把那一區蓋完整。'], detective: ['我知道你不太需要它。', '這個報價很合理。'], creative: ['來點有趣的交換？', '換一下嘛～'], cooperator: ['我們互相幫忙吧。', '這樣大家都好。'], competitor: ['開個價。', '賣給我。'], beginner: ['可以跟你換嗎？', '這樣換可以嗎？'], casual: ['換不換都好～', '要不要交易看看～'] },
  };
  const TA_EVENT = { buy: 'risk', build: 'good', payRent: 'loss', getRent: 'gain', find: 'good', dbl: 'good', broke: 'lose', win: 'win', pass: 'pass', turn: 'turn', join: 'join', bad: 'bad', tease: 'tease', praise: 'praise', trade: 'think' };
  function line(S, pid, kind, ctx) {
    const p = S.players[pid]; if (!p) return '';
    const ai = p.ai || {}, arch = ARCH[ai.arch] ? ai.arch : 'casual', r = rngFor(S, pid, 'line:' + kind);
    const own = LINES[kind] && LINES[kind][arch];
    const prof = ai.prof;
    if (own && (!prof || !TA || r() < 0.55)) return own[Math.floor(r() * own.length)];
    if (prof && TA && TA_EVENT[kind]) { const s = TA.say(prof, TA_EVENT[kind], ctx || {}, r); if (s) return s; }
    return own ? own[0] : '';
  }
  function thinkMs(S, pid, w) {
    const p = S.players[pid], b = brain(p);
    if (TA && b.prof && b.prof.temper) return TA.thinkTime(b.prof, w, rngFor(S, pid, 'think'));
    return 600 + Math.round((w == null ? 0.5 : w) * 900);
  }

  return { ARCH, ARCH_KEYS, guessArch, seat, brain, decide, line, thinkMs, landWorth, tileValue };
});
