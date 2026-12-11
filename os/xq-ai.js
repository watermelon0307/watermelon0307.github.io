/* 餘溫桌遊俱樂部 · 象棋 —— AI 對手（os/xq-ai.js）
 *
 * 自己寫的搜尋引擎，跟規則引擎共用 XQEngine.core（node：require('./xq-engine.js')；瀏覽器／Worker：先載 xq-engine.js）。
 * 沒有抄任何引擎或表格：子力與位置分數（PST）全部用公式現算，權重、開局庫都是自己挑的。
 *
 * 搜尋：迭代加深 negamax α-β（PVS）＋置換表（固定大小 typed array）＋靜態搜尋（MVV-LVA、SEE 剪掉虧本吃子、delta 剪枝）
 *       ＋殺手著／歷史分數排序、被將軍延伸（有上限，避免連將爆炸）、空著剪枝（被將軍、或走棋方沒有車又不到兩個馬炮時不用）、
 *       後期著法減深（LMR）、淺層 futility／著法數剪枝、殺棋分數含距離、每 1024 個節點看一次時間與節點上限。
 *       搜尋中：跟對局歷史或搜尋路徑重複一次就判定 —— 一方整段每步都將軍（長將）→ 將軍的一方輸（±6000，不當成殺棋），其他當和棋；
 *       120 個半步沒有吃子、雙方都沒有車馬炮兵也是和棋；沒有合法著法（將死或困斃）＝輸。
 *       根節點：會讓規則引擎判「長將／長捉負」的著法直接剔除（除非只剩這種著法）。
 * 評估：中局／殘局兩套分數按子力漸變：子力＋PST、車馬炮的機動力（馬腳被塞住會扣分）、攻王單位（車馬炮兵靠近對方九宮）
 *       配合對方士象數量算王的危險、空頭炮、炮鎮中路、缺士怕車馬、缺象怕炮、相連的過河兵、中央控制；
 *       一方沒有車馬炮兵就贏不了 → 分數大打折；只剩少數兵對士象 → 打折。
 * 等級（LEVELS[1..10]）：低等級＝淺層＋靜態搜尋受限＋簡化評估＋在「差不多好」的著法裡加雜訊挑＋偶爾失誤。
 *       Lv5 以上看到殺棋一定下；Lv8 以上是完整搜尋、沒有雜訊。cfg 是內部旋鈕。
 * 人格（PERSONAS）只改風格不改棋力：評估項目的倍率只套在 AI 自己那一方，加上對和棋的態度（contempt）；
 *       電波型偏好冷門開局、開局前 8 回合加一點雜訊；犬系平手也想兌子；慵懶型領先時兌子；腹黑型喜歡留子、領先時誘導交換。
 * 開局庫：34 條自己挑的開局（當頭炮、屏風馬、反宮馬、順手炮、列手炮、飛相局、仙人指路、過宮炮、起馬局、士角炮……），
 *       Lv3 以上使用；標 * 的是冷門線，電波型特別愛。
 *
 * API（跟 CCAI 同一個形狀）
 *   think(fen, { level, persona, timeMs?, seed?, history?:[uci], startFen?, depth?, nodes? })
 *     → { uci, zh, score, mate, depth, nodes, pv:[uci], book, ms }   score＝走棋方觀點的 centipawn（過河兵約 100、車約 900）
 *   analyse(fen, { timeMs=1000, depth, history, startFen }) → { best, bestZh, score, mate, pv, depth, nodes }（全力、無人格、無雜訊）
 *   hint(fen, opts) ＝ analyse（預設 800 毫秒）
 *   review(startFen, uciMoves, { timeMs=250, onProgress(done, total) }) → { moves:[…], accuracy:{w,b}, counts:{w,b} }
 *   殺棋：mate＝±N 步（正＝走棋方將死或困斃對方），score＝±(10000−N)；已經沒有合法著法時 mate＝0、score＝−10000（象棋裡困斃也算輸）。
 *   同一個 seed、而且搜尋是被深度／節點數（不是時間）停下來時，結果完全一樣。
 */
/* global self, require */
(function (G) {
  'use strict';
  var E = (typeof module !== 'undefined' && module.exports) ? require('./xq-engine.js') : G.XQEngine;
  var C = E.core, Pos = C.Pos;
  var K = 1, A = 2, B = 3, N = 4, R = 5, CN = 6, P = 7, OFF = 32;
  var FILE = C.FILE, RANK = C.RANK, SQS = C.SQS, ORTH = C.ORTH, DIAG = C.DIAG, NTO = C.NTO, NLEG = C.NLEG, HX1 = C.HX1, HX2 = C.HX2;
  var PAL = C.PAL, HOME = C.HOME, LIMIT = C.LIMIT;
  var MAXPLY = 96, MPP = 192, INF = 30000, MATE = 29000, MB = MATE - 256, REPWIN = 6000, NOREP = -99999;
  var EXACT = 1, LOWER = 2, UPPER = 3, TEMPO = 10, PHMAX = 16;

  // ── 評估表（全部用公式算，不是抄來的表） ──
  //            帥  仕   相   馬   車   炮   兵（沒過河；過河的加成寫在 PST 裡）
  var MAT_MG = [0, 0, 190, 190, 400, 900, 440, 40], MAT_EG = [0, 0, 200, 190, 440, 960, 400, 50];
  var PHV = [0, 0, 0, 0, 1, 2, 1, 0];
  var SEE_V = [0, 6000, 200, 200, 420, 900, 450, 100];
  function pst(t, f, rr, eg) { // t 種類、f 直線（左右對稱）、rr 以自己為準的橫線（0＝自己底線）
    var cf = 4 - Math.abs(f - 4), edge = f === 0 || f === 8, v;
    switch (t) {
      case K: return eg ? -6 * rr : (rr === 0 ? 0 : rr === 1 ? -14 : -34) + (f === 4 ? 6 : -4);
      case A: return f === 4 ? 10 : rr === 0 ? 2 : -4;
      case B: return f === 4 ? 10 : rr === 0 ? 3 : edge ? -8 : 0;
      case N:
        v = [-14, -4, 4, 6, 10, 14, 20, 22, 12, -6][rr];
        if (eg) return (v >> 1) + cf * 5 - (edge ? 10 : 0);
        v += cf * 6 - (edge ? 14 : 0);
        if (rr === 7 && (f === 2 || f === 6)) v += 10; // 臥槽附近
        if (rr === 8 && (f === 3 || f === 5)) v += 6;  // 掛角附近
        return v;
      case R:
        if (eg) return cf * 2 + (rr >= 5 ? 6 : 0);
        return (rr === 0 ? -4 : 0) + (rr >= 3 && rr <= 6 ? 6 : 0) + (rr === 7 || rr === 8 ? 10 : 0) + (f === 3 || f === 5 ? 6 : 0) - (edge ? 6 : 0);
      case CN:
        if (eg) return cf * 2 - (rr >= 7 ? 4 : 0);
        return (f === 4 ? 14 : f === 3 || f === 5 ? 4 : 0) + (rr === 9 ? 8 : 0) - (rr >= 5 && rr <= 7 ? 4 : 0);
      default:
        if (rr <= 4) return rr === 4 ? (eg ? 6 : f === 4 ? 10 : (f === 2 || f === 6) ? 6 : 2) : 0;
        v = eg ? [80, 100, 120, 110, 30][rr - 5] : [60, 76, 92, 86, 20][rr - 5]; // 過河；底兵（老兵）沒什麼用
        if (rr >= 6 && rr <= 8 && f >= 3 && f <= 5) v += f === 4 ? 30 : 22;
        if (edge) v -= 12;
        return v;
    }
  }
  var PM = new Int16Array(16 * 256), PE = new Int16Array(16 * 256);
  for (var t0 = 1; t0 <= 7; t0++) {
    for (var q0 = 0; q0 < 90; q0++) {
      var s0 = SQS[q0], f0 = FILE[s0], r0 = RANK[s0];
      PM[t0 * 256 + s0] = MAT_MG[t0] + pst(t0, f0, r0, 0); PE[t0 * 256 + s0] = MAT_EG[t0] + pst(t0, f0, r0, 1);
      PM[(t0 + 8) * 256 + s0] = MAT_MG[t0] + pst(t0, f0, 9 - r0, 0); PE[(t0 + 8) * 256 + s0] = MAT_EG[t0] + pst(t0, f0, 9 - r0, 1);
    }
  }
  var PL = new Int32Array(40);
  var BASEW = { mob: 1, kAtk: 1, kSafe: 1, center: 1, guard: 1, aggr: 0, trade: 0, tradeAny: 0, complex: 0 };
  function danger(u, def) { // 攻王單位 u、守方士象數 def → 扣分
    if (u < 2) return 0;
    var v = (u * u * (6 + 2 * (4 - def))) >> 1;
    return v > 400 ? 400 : v;
  }

  // 靜態評估：回傳走棋方觀點
  function evaluate(S) {
    var pos = S.pos, b = pos.b, mg = 0, eg = 0, ph = 0, q, sq, pc, t, c, k, np = 0, cn = pos.cnt;
    for (q = 0; q < 90; q++) {
      sq = SQS[q]; pc = b[sq];
      if (!pc) continue;
      k = pc * 256 + sq;
      if (pc & 8) { mg -= PM[k]; eg -= PE[k]; } else { mg += PM[k]; eg += PE[k]; }
      t = pc & 7; ph += PHV[t];
      if (t >= N) PL[np++] = sq;
    }
    if (ph > PHMAX) ph = PHMAX;
    if (!S.lite) {
      var W0 = S.w[0], W1 = S.w[1], u0 = 0, u1 = 0, ks = pos.k, x, s, d, z;
      for (q = 0; q < np; q++) {
        sq = PL[q]; pc = b[sq]; t = pc & 7; c = pc >> 3;
        var W = c ? W1 : W0, ek = ks[c ^ 1], rr = c ? 9 - RANK[sq] : RANK[sq], u = 0, cnt = 0, mm = 0, me = 0, xm = 0, xe = 0;
        var df = FILE[sq] - FILE[ek], dr = RANK[sq] - RANK[ek];
        if (df < 0) df = -df;
        if (dr < 0) dr = -dr;
        if (t === R) {
          for (z = 0; z < 4; z++) { d = ORTH[z]; s = sq + d; while ((x = b[s]) === 0) { cnt++; s += d; } if (x !== OFF && (x >> 3) !== c) cnt++; }
          mm = (cnt - 8) * 3; me = mm;
          u = (df === 0 || rr >= 7) ? 2 : (rr >= 5 || (df <= 1 && rr >= 3)) ? 1 : 0;
        } else if (t === N) {
          for (z = 0; z < 8; z++) { if (b[sq + NLEG[z]]) continue; x = b[sq + NTO[z]]; if (!x || (x !== OFF && (x >> 3) !== c)) cnt++; }
          mm = (cnt - 4) * 6; me = (cnt - 4) * 7;
          if (cnt <= 1) { xm -= 16; xe -= 16; }
          u = (df <= 2 && dr <= 3) ? 2 : rr >= 5 ? 1 : 0;
        } else if (t === CN) {
          for (z = 0; z < 4; z++) { d = ORTH[z]; s = sq + d; while (b[s] === 0) { cnt++; s += d; } }
          mm = (cnt - 6) * 2; me = cnt - 6;
          if (df === 0) {
            var bt = 0, dd = ek > sq ? 16 : -16;
            for (s = sq + dd; s !== ek; s += dd) if (b[s]) bt++;
            if (bt === 0) { xm += 70; u = 3; }        // 空頭炮
            else if (bt === 2) { xm += 14; u = 2; }   // 炮鎮中路（隔兩個子，隨時能架起來）
            else u = 1;
          } else if (dr === 0 || rr >= 5) u = 1;
        } else if (rr >= 5) { // 過河兵
          if (df <= 2 && rr >= 6 && rr <= 8) u = 1;
          if (b[sq + 1] === pc) { xm += 12; xe += 16; } // 並排的過河兵
        }
        var sm = mm * W.mob + xm, se = me * W.mob + xe;
        if (t !== P) {
          if (FILE[sq] >= 2 && FILE[sq] <= 6 && RANK[sq] >= 3 && RANK[sq] <= 6) sm += 4 * W.center;
          if (rr >= 5) sm += 6 * W.aggr;
        }
        if (c) { mg -= sm; eg -= se; u1 += u; } else { mg += sm; eg += se; u0 += u; }
      }
      var def0 = cn[A] + cn[B], def1 = cn[A | 8] + cn[B | 8];
      mg -= danger(u1, def0) * W0.kSafe * W1.kAtk;
      mg += danger(u0, def1) * W1.kSafe * W0.kAtk;
      var hole0 = (2 - cn[A]) * (cn[R | 8] * 14 + cn[N | 8] * 10) + (2 - cn[B]) * cn[CN | 8] * 12; // 缺士怕車馬、缺象怕炮
      var hole1 = (2 - cn[A | 8]) * (cn[R] * 14 + cn[N] * 10) + (2 - cn[B | 8]) * cn[CN] * 12;
      mg += hole1 - hole0; eg += hole1 - hole0;
      mg += (def0 * (W0.guard - 1) - def1 * (W1.guard - 1)) * 12;
    }
    // 人格：只對 AI 那一方（S.ai）加分
    if (S.ai >= 0 && !S.lite) {
      var Wa = S.w[S.ai], sgn = S.ai ? -1 : 1;
      if (Wa.trade || Wa.complex) {
        var m0 = cn[R] * 9 + (cn[N] + cn[CN]) * 4 + cn[P], m1 = cn[R | 8] * 9 + (cn[N | 8] + cn[CN | 8]) * 4 + cn[P | 8];
        var diff = S.ai ? m1 - m0 : m0 - m1, pieces = cn[R] + cn[N] + cn[CN] + cn[R | 8] + cn[N | 8] + cn[CN | 8];
        // 漸變的係數，避免分數在某個子力差突然跳一大段
        var fT = Wa.tradeAny ? (diff >= -1 ? 1 : 0) : diff <= 1 ? 0 : diff >= 3 ? 1 : (diff - 1) / 2;
        if (Wa.trade && fT) { var tb = (12 - pieces) * 6 * Wa.trade * fT; mg += sgn * tb; eg += sgn * tb; }
        if (Wa.complex && diff >= -1) mg += sgn * pieces * 3 * Wa.complex;
      }
    }
    var sc = (mg * ph + eg * (PHMAX - ph)) / PHMAX;
    var at0 = cn[R] + cn[N] + cn[CN] + cn[P], at1 = cn[R | 8] + cn[N | 8] + cn[CN | 8] + cn[P | 8];
    if (sc > 0 && !at0) sc /= 8;
    else if (sc < 0 && !at1) sc /= 8;
    else if (sc > 0 && at0 === cn[P] && cn[P] <= 2 && cn[A | 8] + cn[B | 8] >= 2) sc /= 3; // 只剩一兩個兵對士象：很難贏
    else if (sc < 0 && at1 === cn[P | 8] && cn[P | 8] <= 2 && cn[A] + cn[B] >= 2) sc /= 3;
    sc = sc | 0;
    return (pos.side ? -sc : sc) + TEMPO;
  }

  // ── SEE：在 to 格一連串互吃的結果（自己寫的 swap 演算法；吃過的子暫時拿掉，炮架、馬腳、X 光自然跟著變） ──
  var SG = new Int32Array(40), SR = new Int32Array(40), SRP = new Int8Array(40);
  function lva(b, to, side) { // side 方攻擊 to 的最便宜棋子，沒有回 -1
    var o = side << 3, s, x, d, q, ep = P | o, rk = -1, cn = -1, kg = -1;
    s = to - (side ? -16 : 16); if (b[s] === ep) return s;
    if (!HOME[side][to]) { if (b[to - 1] === ep) return to - 1; if (b[to + 1] === ep) return to + 1; }
    if (PAL[side][to]) for (q = 0; q < 4; q++) if (b[to + DIAG[q]] === (A | o)) return to + DIAG[q];
    if (HOME[side][to]) for (q = 0; q < 4; q++) if (!b[to + DIAG[q]] && b[to + 2 * DIAG[q]] === (B | o)) return to + 2 * DIAG[q];
    for (q = 0; q < 4; q++) {
      if (b[to + DIAG[q]]) continue;
      if (b[to + HX1[q]] === (N | o)) return to + HX1[q];
      if (b[to + HX2[q]] === (N | o)) return to + HX2[q];
    }
    for (q = 0; q < 4; q++) {
      d = ORTH[q]; s = to + d;
      while ((x = b[s]) === 0) s += d;
      if (x === (R | o)) { if (rk < 0) rk = s; } else if (x === (K | o) && s === to + d && PAL[side][to]) kg = s;
      if (x === OFF) continue;
      s += d;
      while ((x = b[s]) === 0) s += d;
      if (x === (CN | o) && cn < 0) cn = s;
    }
    return cn >= 0 ? cn : rk >= 0 ? rk : kg;
  }
  function see(pos, m) {
    var b = pos.b, from = m & 255, to = (m >> 8) & 255, cap = (m >> 16) & 15, nr = 0, d = 0;
    var pc = b[from], cur = SEE_V[pc & 7], side = (pc >> 3) ^ 1, a;
    SG[0] = cap ? SEE_V[cap & 7] : 0;
    SR[nr] = from; SRP[nr++] = pc; b[from] = 0;
    while (d < 38) {
      a = lva(b, to, side);
      if (a < 0) break;
      d++; SG[d] = cur - SG[d - 1];
      if (Math.max(-SG[d - 1], SG[d]) < 0) break;
      cur = SEE_V[b[a] & 7]; SR[nr] = a; SRP[nr++] = b[a]; b[a] = 0; side ^= 1;
    }
    while (nr--) b[SR[nr]] = SRP[nr];
    while (d > 0) { SG[d - 1] = -Math.max(-SG[d - 1], SG[d]); d--; }
    return SG[0];
  }

  // ── 置換表 ──
  var TTN = 1 << 20, TTM = TTN - 1, ttK = null, ttM, ttS, ttD, ttF;
  function ttInit() { if (!ttK) { ttK = new Int32Array(TTN); ttM = new Int32Array(TTN); ttS = new Int16Array(TTN); ttD = new Int8Array(TTN); ttF = new Uint8Array(TTN); } }
  function ttStore(pos, depth, flag, v, m, ply) {
    var x = pos.lo & TTM;
    if (ttF[x] && ttK[x] === pos.hi && ttD[x] > depth && flag !== EXACT) return;
    if (v > MB) v += ply; else if (v < -MB) v -= ply;
    ttK[x] = pos.hi; ttM[x] = m; ttS[x] = v; ttD[x] = depth > 127 ? 127 : depth; ttF[x] = flag;
  }

  // ── 搜尋狀態（同一時間只會有一個搜尋，共用一份緩衝區） ──
  var ST = null;
  function state() {
    if (!ST) ST = { mb: new Int32Array(MAXPLY * MPP), ms: new Int32Array(MAXPLY * MPP), kill: new Int32Array(MAXPLY * 2), hist: new Int32Array(2 * 65536), pv: new Int32Array(MAXPLY * MAXPLY), pvLen: new Int32Array(MAXPLY) };
    return ST;
  }
  function tick(S) { if ((S.nodeLimit && S.nodes >= S.nodeLimit) || Date.now() >= S.deadline) S.stop = true; }
  function drawVal(S) { return S.pos.side === S.rootSide ? -S.contempt : S.contempt; }
  // 跟歷史／搜尋路徑重複一次：長將的一方輸，其他算和（長捉太貴，搜尋裡不判，交給根節點剔除）
  function repVal(S, pos, ply) {
    var lo = pos.lo, hi = pos.hi, stop = pos.ply - pos.half, k, j;
    if (stop < 0) stop = 0;
    for (k = pos.ply - 4; k >= stop; k -= 2) if (pos.hLo[k] === lo && pos.hHi[k] === hi) break;
    if (k < stop) return NOREP;
    var them = 1, us = 1; // them：剛走的一方整段每步都將軍；us：走棋方每步都將軍（chk[j]＝走到 j 的那一步有將軍）
    for (j = pos.ply; j > k; j--) if (!pos.chk[j]) { if ((pos.ply - j) & 1) us = 0; else them = 0; }
    if (them && !us) return REPWIN - ply;
    if (us && !them) return -REPWIN + ply;
    return drawVal(S);
  }
  function canNull(pos) { var o = pos.side << 3, c = pos.cnt; return c[R | o] > 0 || c[N | o] + c[CN | o] >= 2; }
  function updPv(S, ply, m) {
    var b0 = ply * MAXPLY, c0 = b0 + MAXPLY, e = S.pvLen[ply + 1], pv = S.pv;
    pv[b0 + ply] = m;
    for (var k = ply + 1; k < e; k++) pv[b0 + k] = pv[c0 + k];
    S.pvLen[ply] = e > ply + 1 ? e : ply + 1;
  }
  function pick(S, a, n) {
    var mb = S.mb, ms = S.ms, bi = a, bv = ms[a], k, tmp;
    for (k = a + 1; k < n; k++) if (ms[k] > bv) { bv = ms[k]; bi = k; }
    if (bi !== a) { tmp = mb[a]; mb[a] = mb[bi]; mb[bi] = tmp; tmp = ms[a]; ms[a] = ms[bi]; ms[bi] = tmp; }
    return mb[a];
  }
  function scoreMoves(S, base, n, ttm, ply) {
    var mb = S.mb, ms = S.ms, pos = S.pos, b = pos.b, k1 = S.kill[ply * 2], k2 = S.kill[ply * 2 + 1], h = S.hist, so = pos.side * 65536;
    for (var k = base; k < n; k++) {
      var m = mb[k], v, cap = (m >> 16) & 15;
      if (m === ttm) v = 3000000;
      else if (cap) {
        var att = b[m & 255] & 7, vv = SEE_V[cap & 7];
        v = 2000000 + vv * 8 - SEE_V[att] / 100;
        if (SEE_V[att] > vv && see(pos, m) < 0) v = -400000 + vv;
      } else if (m === k1) v = 1500000;
      else if (m === k2) v = 1400000;
      else v = h[so + (m & 0xFFFF)];
      ms[k] = v;
    }
  }

  function search(S, alpha, beta, depth, ply, nullOk) {
    var pos = S.pos;
    S.pvLen[ply] = ply;
    if (depth <= 0) return qsearch(S, alpha, beta, ply, 0);
    if ((++S.nodes & 1023) === 0) tick(S);
    if (S.stop) return 0;
    var inCheck = pos.inCheck();
    pos.chk[pos.ply] = inCheck ? 1 : 0;
    var rv = repVal(S, pos, ply);
    if (rv !== NOREP) return rv;
    if (pos.half >= LIMIT || pos.insufficient()) return drawVal(S);
    var lim = -MATE + ply;
    if (alpha < lim) { alpha = lim; if (beta <= lim) return lim; }
    lim = MATE - ply - 1;
    if (beta > lim) { beta = lim; if (alpha >= lim) return lim; }
    if (ply >= MAXPLY - 4) return evaluate(S);
    var pvNode = beta - alpha > 1, x = pos.lo & TTM, ttm = 0;
    if (ttF[x] && ttK[x] === pos.hi) {
      ttm = ttM[x];
      if (!pvNode && ttD[x] >= depth) {
        var tv = ttS[x], tf = ttF[x];
        if (tv > MB) tv -= ply; else if (tv < -MB) tv += ply;
        if (tf === EXACT || (tf === LOWER && tv >= beta) || (tf === UPPER && tv <= alpha)) return tv;
      }
    }
    if (inCheck && ply < S.rootDepth * 2 + 4) depth++;
    var se = inCheck ? -INF : evaluate(S);
    if (!pvNode && !inCheck && beta < MB && beta > -MB) {
      if (depth <= 3 && se - 110 * depth >= beta) return se;
      if (nullOk && depth >= 3 && se >= beta && canNull(pos)) {
        pos.makeNull();
        var nv = -search(S, -beta, -beta + 1, depth - (depth >= 7 ? 4 : 3), ply + 1, false);
        pos.unmakeNull();
        if (S.stop) return 0;
        if (nv >= beta) return nv >= MB ? beta : nv;
      }
    }
    var base = ply * MPP, n = pos.gen(S.mb, base, false);
    scoreMoves(S, base, n, ttm, ply);
    var best = -INF, bestM = 0, legal = 0, a0 = alpha, kk = ply * 2;
    for (var k = base; k < n; k++) {
      var m = pick(S, k, n);
      pos.make(m);
      if (pos.illegal()) { pos.unmake(); continue; }
      legal++;
      var gc = pos.inCheck(), quiet = !(m & 0xF0000), v;
      if (!pvNode && !inCheck && !gc && quiet && legal > 1 && best > -MB) {
        if (depth <= 2 && se + 130 * depth + 50 <= alpha) { pos.unmake(); continue; }
        if (depth <= 3 && legal > 6 + depth * depth * 4) { pos.unmake(); continue; }
      }
      if (legal === 1) v = -search(S, -beta, -alpha, depth - 1, ply + 1, true);
      else {
        var red = 0;
        if (depth >= 3 && quiet && !inCheck && !gc && legal > 3 && m !== S.kill[kk] && m !== S.kill[kk + 1]) {
          red = 1 + (legal > 10 ? 1 : 0) + (depth >= 8 ? 1 : 0) - (pvNode ? 1 : 0);
          if (red > depth - 2) red = depth - 2;
          if (red < 0) red = 0;
        }
        v = -search(S, -alpha - 1, -alpha, depth - 1 - red, ply + 1, true);
        if (v > alpha && red && !S.stop) v = -search(S, -alpha - 1, -alpha, depth - 1, ply + 1, true);
        if (v > alpha && v < beta && !S.stop) v = -search(S, -beta, -alpha, depth - 1, ply + 1, true);
      }
      pos.unmake();
      if (S.stop) return 0;
      if (v > best) {
        best = v; bestM = m;
        if (v > alpha) {
          alpha = v; updPv(S, ply, m);
          if (v >= beta) {
            if (quiet) {
              if (S.kill[kk] !== m) { S.kill[kk + 1] = S.kill[kk]; S.kill[kk] = m; }
              var hi = pos.side * 65536 + (m & 0xFFFF);
              S.hist[hi] += depth * depth;
              if (S.hist[hi] > 900000) for (var z = 0; z < S.hist.length; z++) S.hist[z] >>= 1;
            }
            break;
          }
        }
      }
    }
    if (!legal) return -MATE + ply; // 將死或困斃：都算輸
    ttStore(pos, depth, best >= beta ? LOWER : best > a0 ? EXACT : UPPER, best, bestM, ply);
    return best;
  }

  function qsearch(S, alpha, beta, ply, qd) {
    var pos = S.pos, b = pos.b;
    S.pvLen[ply] = ply;
    if ((++S.nodes & 1023) === 0) tick(S);
    if (S.stop) return 0;
    if (ply >= MAXPLY - 4) return evaluate(S);
    var inCheck = pos.inCheck(), best, se = 0;
    pos.chk[pos.ply] = inCheck ? 1 : 0;
    if (!inCheck) {
      se = evaluate(S);
      if (se >= beta || qd >= S.qsMax) return se;
      if (se > alpha) alpha = se;
      best = se;
    } else {
      if (qd >= S.qsMax + 4) return evaluate(S);
      best = -MATE + ply;
    }
    var base = ply * MPP, n = pos.gen(S.mb, base, !inCheck), mb = S.mb, ms = S.ms, k, legal = 0;
    for (k = base; k < n; k++) {
      var mm = mb[k], cp = (mm >> 16) & 15;
      ms[k] = cp ? SEE_V[cp & 7] * 8 - (SEE_V[b[mm & 255] & 7] >> 6) : 0;
    }
    for (k = base; k < n; k++) {
      var m = pick(S, k, n), cap = (m >> 16) & 15;
      if (!inCheck) {
        if (se + SEE_V[cap & 7] + 200 <= alpha) continue;
        if (SEE_V[b[m & 255] & 7] > SEE_V[cap & 7] && see(pos, m) < 0) continue;
      }
      pos.make(m);
      if (pos.illegal()) { pos.unmake(); continue; }
      legal++;
      var v = -qsearch(S, -beta, -alpha, ply + 1, qd + 1);
      pos.unmake();
      if (S.stop) return 0;
      if (v > best) { best = v; if (v > alpha) { alpha = v; updPv(S, ply, m); if (v >= beta) break; } }
    }
    if (inCheck && !legal) return -MATE + ply;
    return best;
  }

  // 根節點的一輪。multi＝每個著法都要拿到「在最佳分數 margin 內」的準確分數（低等級挑著用；第 1 層一律全窗口）
  function rootIter(S, R0, d, alpha, beta, multi, margin) {
    var pos = S.pos, n = R0.moves.length, best = -INF, bi = -1;
    for (var k = 0; k < n; k++) {
      var m = R0.moves[k], v;
      pos.make(m);
      if (multi) {
        var lb = (d === 1 || best === -INF) ? -INF : best - margin;
        v = -search(S, -INF, -lb, d - 1, 1, true);
        R0.exact[k] = v > lb ? 1 : 0;
      } else if (k === 0) v = -search(S, -beta, -alpha, d - 1, 1, true);
      else {
        v = -search(S, -alpha - 1, -alpha, d - 1, 1, true);
        if (v > alpha && v < beta && !S.stop) v = -search(S, -beta, -alpha, d - 1, 1, true);
        R0.exact[k] = 0;
      }
      pos.unmake();
      if (S.stop) break;
      R0.score[k] = v;
      if (v > best) {
        best = v; bi = k;
        R0.pv = [m];
        for (var z = 1; z < S.pvLen[1]; z++) R0.pv.push(S.pv[MAXPLY + z]);
        if (!multi && v > alpha) { alpha = v; if (k === 0) R0.exact[0] = 1; if (v >= beta) break; }
      }
    }
    return { best: best, bi: bi };
  }

  // 迭代加深。o：{ maxDepth, timeMs, nodes, qsMax, lite, w:[紅,黑], ai, contempt, multi, margin, keepTT, exclude:[著法] }
  function runSearch(pos, o) {
    ttInit();
    if (!o.keepTT) ttF.fill(0);
    var S = state();
    S.pos = pos; S.nodes = 0; S.stop = false; S.t0 = Date.now(); S.deadline = S.t0 + (o.timeMs || 1000); S.nodeLimit = o.nodes || 0;
    S.qsMax = o.qsMax == null ? 99 : o.qsMax; S.lite = !!o.lite; S.w = o.w || [BASEW, BASEW]; S.ai = o.ai == null ? -1 : o.ai;
    S.contempt = o.contempt | 0; S.rootSide = pos.side; S.rootDepth = 1;
    S.kill.fill(0); S.hist.fill(0);
    pos.chk[pos.ply] = pos.inCheck() ? 1 : 0;
    var moves = C.legalMoves(pos);
    if (o.exclude && o.exclude.length) { var keep = moves.filter(function (m) { return o.exclude.indexOf(m) < 0; }); if (keep.length) moves = keep; }
    var n = moves.length;
    var out = { move: 0, score: 0, depth: 0, nodes: 0, pv: [], moves: moves.slice(), score1: null, scores: null, exact: null };
    if (!n) { out.score = -MATE; return out; }
    var R0 = { moves: moves.slice(), score: new Int32Array(n), exact: new Uint8Array(n), pv: [] };
    var multi = !!o.multi, margin = o.margin || 0, bestS = -INF, maxD = Math.max(1, Math.min(o.maxDepth || 64, MAXPLY - 8));
    out.move = R0.moves[0];
    for (var d = 1; d <= maxD; d++) {
      var alpha = -INF, beta = INF, delta = 35, res = null, mu = multi || d === 1;
      S.rootDepth = d;
      if (!mu && d >= 5 && bestS > -MB && bestS < MB) { alpha = bestS - delta; beta = bestS + delta; }
      for (;;) {
        res = rootIter(S, R0, d, alpha, beta, mu, margin);
        if (S.stop) break;
        if (!mu && res.best <= alpha && alpha > -INF) { alpha = Math.max(-INF, alpha - delta * 4); delta *= 4; continue; }
        if (!mu && res.best >= beta && beta < INF) { beta = Math.min(INF, beta + delta * 4); delta *= 4; continue; }
        break;
      }
      if (S.stop) {
        // 這一輪沒跑完：PVS 模式下，已經完整算完而且比上一輪好的著法可以採用
        if (!mu && res && res.bi >= 0 && res.best > alpha && R0.moves[res.bi] !== out.move) {
          out.move = R0.moves[res.bi]; out.score = res.best; out.pv = R0.pv.slice();
        }
        break;
      }
      bestS = res.best;
      out.move = R0.moves[res.bi]; out.score = bestS; out.depth = d; out.pv = R0.pv.slice();
      out.moves = R0.moves.slice(); out.scores = Array.prototype.slice.call(R0.score); out.exact = Array.prototype.slice.call(R0.exact);
      if (d === 1) { out.score1 = {}; for (var a = 0; a < n; a++) out.score1[R0.moves[a]] = R0.score[a]; }
      var idx = [];
      for (var a2 = 0; a2 < n; a2++) idx.push(a2);
      if (mu) idx.sort(function (p, q) { return R0.score[q] - R0.score[p] || p - q; });
      else { idx.splice(res.bi, 1); idx.unshift(res.bi); }
      var nm = idx.map(function (p) { return R0.moves[p]; }), nsc = idx.map(function (p) { return R0.score[p]; }), nex = idx.map(function (p) { return R0.exact[p]; });
      for (var a3 = 0; a3 < n; a3++) { R0.moves[a3] = nm[a3]; R0.score[a3] = nsc[a3]; R0.exact[a3] = nex[a3]; }
      var el = Date.now() - S.t0;
      if (Math.abs(bestS) >= MB && d >= MATE - Math.abs(bestS) + 1) break;
      if (n === 1 && d >= 2) break;
      if (el > (o.timeMs || 1000) * 0.5) break;
      if (S.nodeLimit && S.nodes > S.nodeLimit * 0.5) break;
    }
    out.nodes = S.nodes; out.ms = Date.now() - S.t0;
    return out;
  }

  // ── 開局庫（自己挑的開局；* ＝冷門線） ──
  var BOOK_LINES = [
    'h2e2 h9g7 h0g2 i9h9 i0h0 b9c7 c3c4 g6g5 h0h6 h7i7 h6g6 i7i8', // 中炮過河車對屏風馬平炮兌車
    'h2e2 h9g7 h0g2 i9h9 i0h0 b9c7 b0c2 g6g5 c3c4 c9e7',           // 中炮對屏風馬（雙正馬）
    'h2e2 h9g7 h0g2 i9h9 i0h0 b9c7 c3c4 g6g5 b0c2 c9e7 b2b4',      // 中炮七路馬對屏風馬
    'h2e2 h9g7 h0g2 i9h9 i0h0 h7h3 b0c2 b9c7',                     // 中炮對屏風馬右炮封車
    'h2e2 h9g7 h0g2 b9c7 i0h0 a9b9 b0c2 i9h9',                     // 中炮對屏風馬（先上雙馬）
    'h2e2 b9c7 h0g2 h7f7 i0h0 h9g7 g3g4 i9h9 b0a2 c6c5',           // 中炮對反宮馬
    'h2e2 b9c7 h0g2 h7f7 i0h0 h9g7 b0c2 i9h9',                     // 中炮對反宮馬（雙正馬）
    'h2e2 h7e7 h0g2 h9g7 i0h0 i9i8 b0c2 i8d8',                     // 順炮直車對橫車
    'h2e2 h7e7 h0g2 h9g7 i0h0 i9h9 b0c2 b9c7',                     // 順炮直車對緩開車
    'h2e2 h7e7 h0g2 b9c7 i0i1 a9b9',                               // 順炮橫車
    'g0e2 g6g5 h0g2 h9g7 i0h0 i9h9 c3c4 b9c7',                     // 飛相局對進七卒
    'c0e2 h7d7 b0c2 h9g7 a0b0 i9h9',                               // 飛相局對過宮炮
    'g0e2 h7e7 h0g2 h9g7 i0h0 i9h9',                               // 飛相局對左中炮
    'c0e2 c6c5 b0c2 b9c7 a0b0 a9b9',                               // 飛相局對進三卒
    'c3c4 g6g5 b0c2 h9g7 h0g2 b9c7',                               // 仙人指路對兵局
    'c3c4 b7c7 h2e2 c9e7 h0g2 b9d8',                               // 仙人指路對卒底炮
    'c3c4 h7e7 h0g2 h9g7 i0h0 i9h9',                               // 仙人指路對中炮
    'g3g4 c6c5 h0g2 b9c7 b0c2 h9g7',                               // 仙人指路（兵三進一）
    'h0g2 g6g5 c3c4 h9g7 b0c2 b9c7',                               // 起馬局
    'b0c2 c6c5 g3g4 b9c7 h0g2 h9g7',                               // 起馬局（馬八進七）
    'h0g2 h7e7 i0h0 h9g7 c3c4',                                    // 起馬局對中炮
    '*h2d2 h9g7 h0g2 i9h9 i0h0 g6g5',                              // 過宮炮
    '*b2f2 b9c7 b0c2 a9b9 a0b0 c6c5',                              // 過宮炮（炮八平四）
    '*h2f2 h9g7 h0g2 i9h9 i0h0 b9c7',                              // 士角炮
    '*b2d2 b9c7 b0c2 a9b9 a0b0 h9g7',                              // 士角炮（炮八平六）
    '*h2e2 b7e7 h0g2 b9c7 i0h0 a9b9 b0c2',                         // 列手炮
    '*h2e2 c6c5 h0g2 b9c7 i0h0 h9g7',                              // 中炮對進三卒
    '*h2e2 g9e7 h0g2 h9g7',                                        // 中炮對飛象
    '*h2e2 h9i7 h0g2 i9h9',                                        // 中炮對邊馬
    '*a3a4 h9g7 b0a2 i9h9',                                        // 邊兵局
    '*f0e1 h7e7 h0g2 h9g7 i0h0 i9h9',                              // 仕角局
    '*e3e4 g6g5 h0g2 h9g7',                                        // 中兵局
    '*h2h4 h9g7 h0g2 i9h9',                                        // 巡河炮
    '*b2c2 h9g7 b0a2 i9h9'                                         // 金鉤炮
  ];
  var BOOK = null;
  function bookKey(p) { return p.fen().split(' ').slice(0, 2).join(' '); }
  function bookInit() {
    BOOK = {};
    var bad = [];
    BOOK_LINES.forEach(function (ln, li) {
      var off = ln.charAt(0) === '*', mv = (off ? ln.slice(1) : ln).trim().split(/\s+/), p = new Pos().load(C.START);
      for (var k = 0; k < mv.length; k++) {
        var m = C.findMove(p, mv[k]);
        if (!m) { bad.push(li + ':' + mv[k]); break; }
        var key = bookKey(p), e = BOOK[key] || (BOOK[key] = {}), x = e[mv[k]] || (e[mv[k]] = { n: 0, off: 0 });
        x.n++; if (off) x.off++;
        p.make(m);
      }
    });
    BOOK._bad = bad;
  }
  function bookMove(pos, offbeat, rnd) {
    if (!BOOK) bookInit();
    var e = BOOK[bookKey(pos)];
    if (!e) return null;
    var list = [], tot = 0, u;
    for (u in e) {
      var x = e[u], main = x.n - x.off, w = main > 0 ? (offbeat ? main * 0.5 : main) : (offbeat ? x.off * 4 : x.off * 0.25); // 只出現在冷門線的著法才算冷門
      if (w > 0) { list.push([u, w]); tot += w; }
    }
    if (!list.length) return null;
    var r = rnd() * tot;
    for (var k = 0; k < list.length; k++) { r -= list[k][1]; if (r <= 0) return list[k][0]; }
    return list[list.length - 1][0];
  }

  // ── 等級與人格 ──
  function L(lv, zh, elo, note, cfg) { return { lv: lv, zh: zh, elo: elo, note: note, cfg: cfg }; }
  // cfg：maxDepth 最大深度、timeMs 預設思考上限、nodes 節點上限（0＝不限）、qs 靜態搜尋最多幾層吃子、lite 簡化評估（只看子力＋位置）、
  //      noise 雜訊（cp，近似常態分布的標準差）、blunder 失誤機率、blunderCap 失誤時最多可以虧多少（一層搜尋的 cp）、book 用開局庫、mateSure 看到殺棋一定下
  var LEVELS = [null,
    L(1, '初學者', 400, '容易出現失誤', { maxDepth: 1, timeMs: 150, nodes: 4000, qs: 1, lite: true, noise: 90, blunder: 0.2, blunderCap: 900, book: false, mateSure: false }),
    L(2, '入門', 600, '理解基本規則', { maxDepth: 2, timeMs: 200, nodes: 12000, qs: 2, lite: true, noise: 60, blunder: 0.12, blunderCap: 600, book: false, mateSure: false }),
    L(3, '普通', 800, '基礎攻防', { maxDepth: 2, timeMs: 250, nodes: 30000, qs: 99, lite: true, noise: 45, blunder: 0.07, blunderCap: 400, book: true, mateSure: false }),
    L(4, '熟練', 1000, '懂得交換棋子', { maxDepth: 3, timeMs: 300, nodes: 80000, qs: 99, lite: false, noise: 30, blunder: 0.04, blunderCap: 300, book: true, mateSure: false }),
    L(5, '中階', 1200, '基礎戰術', { maxDepth: 4, timeMs: 400, nodes: 200000, qs: 99, lite: false, noise: 20, blunder: 0.02, blunderCap: 200, book: true, mateSure: true }),
    L(6, '進階', 1500, '多步預判', { maxDepth: 5, timeMs: 500, nodes: 500000, qs: 99, lite: false, noise: 12, blunder: 0.008, blunderCap: 140, book: true, mateSure: true }),
    L(7, '高手', 1800, '完整戰略', { maxDepth: 7, timeMs: 700, nodes: 0, qs: 99, lite: false, noise: 5, blunder: 0, blunderCap: 0, book: true, mateSure: true }),
    L(8, '專家', 2100, '精密計算', { maxDepth: 10, timeMs: 1000, nodes: 0, qs: 99, lite: false, noise: 0, blunder: 0, blunderCap: 0, book: true, mateSure: true }),
    L(9, '大師', 2400, '高階戰術', { maxDepth: 20, timeMs: 1600, nodes: 0, qs: 99, lite: false, noise: 0, blunder: 0, blunderCap: 0, book: true, mateSure: true }),
    L(10, '極限', 2800, '高強度引擎', { maxDepth: 64, timeMs: 2500, nodes: 0, qs: 99, lite: false, noise: 0, blunder: 0, blunderCap: 0, book: true, mateSure: true })
  ];
  var PERSONAS = [
    { id: 'tsundere', zh: '傲嬌型', style: '主動進攻、不輕易認輸', note: '嘴上說隨便下下，車馬炮卻一直往你的九宮壓過來' },
    { id: 'schemer', zh: '腹黑型', style: '誘導交換、設置戰術陷阱', note: '笑著邀你兌子，換完才發現自己少了一步' },
    { id: 'gentle', zh: '溫柔型', style: '穩健防守、適時教學', note: '士象顧好、穩穩地下，你走錯了會輕聲提醒' },
    { id: 'kuudere', zh: '三無型', style: '精密計算、極少發言', note: '不太說話，只下算出來的最佳著' },
    { id: 'puppy', zh: '犬系', style: '積極交換棋子、大膽進攻', note: '看到能換的子就想換，衝衝衝！也不喜歡和棋' },
    { id: 'wave', zh: '電波型', style: '冷門開局、出其不意', note: '開局常常不按牌理出牌' },
    { id: 'rational', zh: '理性型', style: '控制局勢、重視子力效率', note: '每個子都要站在最有用的位置，慢慢擠壓你' },
    { id: 'lazy', zh: '慵懶型', style: '簡化棋局、偏好殘局', note: '領先了就想兌子，早點進殘局比較輕鬆' }
  ];
  // 人格 → 評估倍率（只套在 AI 自己那一方）＋和棋的態度（contempt：正＝不想和）
  var PSTYLE = {
    tsundere: { w: { kAtk: 1.25, aggr: 0.6, mob: 1.05 }, contempt: 10 },
    schemer: { w: { complex: 0.6, trade: 0.5, mob: 1.05 }, contempt: 5 },
    gentle: { w: { kSafe: 1.3, guard: 1.6, kAtk: 0.9 }, contempt: 0 },
    kuudere: { w: {}, contempt: 0 },
    puppy: { w: { trade: 1, tradeAny: 1, aggr: 0.8, kSafe: 0.85 }, contempt: 12 },
    wave: { w: { mob: 1.05 }, contempt: 0, offbeat: true, openNoise: 12 },
    rational: { w: { mob: 1.2, center: 1.6 }, contempt: 0 },
    lazy: { w: { trade: 1, kAtk: 0.95 }, contempt: -5 }
  };
  function weights(id) {
    var w = {}, k, st = PSTYLE[id] || PSTYLE.kuudere;
    for (k in BASEW) w[k] = BASEW[k];
    for (k in st.w) w[k] = st.w[k];
    return w;
  }

  // 可重現的亂數（xorshift32）
  function rng(seed) {
    var s = ((seed | 0) ^ 0x2F6B1D35) | 0;
    if (!s) s = 1;
    var f = function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
    f(); f(); f();
    return f;
  }
  function gauss(r) { return (r() + r() + r() + r() - 2) * 1.732; }

  // fen ＋（可選）從 startFen 起的歷史 → 局面（有歷史才知道重複局面；每個局面的被將軍旗標也一起填好）
  function samePos(a, b) { return bookKey(a) === bookKey(b); }
  function setupPos(fen, hist, startFen) {
    var pos = fen ? new Pos().load(fen) : null;
    if (hist && hist.length) {
      try {
        var p2 = new Pos().load(startFen || C.START);
        p2.chk[0] = p2.inCheck() ? 1 : 0;
        for (var k = 0; k < hist.length; k++) {
          var m = C.findMove(p2, hist[k]);
          if (!m) throw new Error('bad');
          p2.make(m); p2.chk[p2.ply] = p2.inCheck() ? 1 : 0;
        }
        if (!pos || samePos(p2, pos)) return p2;
      } catch (e) { /* 歷史對不上就只用 fen */ }
    }
    return pos || new Pos().load(C.START);
  }
  // 走了之後會被規則判「長將／長捉負」的著法（全部都是的話就不剔除）
  function forbidden(pos, legal) {
    var out = [], me = pos.side;
    for (var k = 0; k < legal.length; k++) {
      pos.make(legal[k]);
      if (pos.reps() >= 3) { var j = pos.judge(); if (j && j.loser === me) out.push(legal[k]); }
      pos.unmake();
    }
    return out.length < legal.length ? out : [];
  }
  function mateOf(v) { return v >= MB ? Math.ceil((MATE - v) / 2) : v <= -MB ? -Math.ceil((MATE + v) / 2) : null; }
  function outScore(v) { var mt = mateOf(v); return mt == null ? v : mt > 0 ? 10000 - mt : -10000 - mt; }
  function pvUci(pos, pv) {
    var out = [], made = 0;
    for (var k = 0; k < pv.length; k++) {
      if (C.legalMoves(pos).indexOf(pv[k]) < 0) break;
      out.push(C.uciOf(pv[k])); pos.make(pv[k]); made++;
    }
    while (made--) pos.unmake();
    return out;
  }

  function think(fen, opts) {
    opts = opts || {};
    var t0 = Date.now(), lv = Math.max(1, Math.min(10, (opts.level | 0) || 5)), cfg = LEVELS[lv].cfg;
    var pid = PSTYLE[opts.persona] ? opts.persona : 'kuudere', st = PSTYLE[pid];
    var rnd = rng(opts.seed == null ? (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) : opts.seed);
    var pos = setupPos(fen, opts.history, opts.startFen), legal = C.legalMoves(pos);
    if (!legal.length) return { uci: null, zh: null, score: -10000, mate: 0, depth: 0, nodes: 0, pv: [], book: false, ms: 0 };
    var ex = forbidden(pos, legal);
    if (cfg.book && !opts.noBook) {
      var bu = bookMove(pos, !!st.offbeat, rnd), bm = bu ? C.findMove(pos, bu, legal) : 0;
      if (bm && ex.indexOf(bm) < 0) return { uci: bu, zh: C.zhOf(pos, bm), score: 0, mate: null, depth: 0, nodes: 0, pv: [bu], book: true, ms: Date.now() - t0 };
    }
    var noise = cfg.noise;
    if (st.openNoise && pos.full <= 8) noise = Math.max(noise, st.openNoise);
    var w = [BASEW, BASEW];
    w[pos.side] = weights(pid);
    var tm = opts.timeMs > 0 ? +opts.timeMs : cfg.timeMs, md = opts.depth > 0 ? opts.depth | 0 : cfg.maxDepth;
    if (legal.length - ex.length === 1) { tm = Math.min(tm, 100); md = Math.min(md, 4); }
    var margin = Math.max(10, noise * 3);
    var res = runSearch(pos, { maxDepth: md, timeMs: tm, nodes: opts.nodes > 0 ? opts.nodes : cfg.nodes, qsMax: cfg.qs, lite: cfg.lite, w: w, ai: pos.side, contempt: st.contempt, multi: noise > 0, margin: margin, exclude: ex });
    var pickM = res.move, pickS = res.score, mates = res.score >= MB && cfg.mateSure, k;
    if (!mates && noise > 0 && res.scores) {
      var top = -INF;
      for (k = 0; k < res.moves.length; k++) {
        if (!res.exact[k] || res.scores[k] < res.score - margin) continue;
        var nv = res.scores[k] + gauss(rnd) * noise;
        if (nv > top) { top = nv; pickM = res.moves[k]; pickS = res.scores[k]; }
      }
    }
    if (!mates && cfg.blunder > 0 && res.score1 && rnd() < cfg.blunder) {
      var s1 = res.score1, b1 = -INF, pool = [], u;
      for (u in s1) if (s1[u] > b1) b1 = s1[u];
      for (k = 0; k < res.moves.length; k++) { u = res.moves[k]; if (u !== pickM && s1[u] != null && s1[u] >= b1 - cfg.blunderCap) pool.push(u); }
      if (pool.length) { pickM = pool[Math.floor(rnd() * pool.length)]; pickS = s1[pickM]; }
    }
    var pv = pickM === res.move ? pvUci(pos, res.pv) : [C.uciOf(pickM)];
    if (!pv.length) pv = [C.uciOf(pickM)];
    return { uci: C.uciOf(pickM), zh: C.zhOf(pos, pickM), score: outScore(pickS), mate: mateOf(pickS), depth: res.depth, nodes: res.nodes, pv: pv, book: false, ms: Date.now() - t0 };
  }

  function analysePos(pos, o) {
    return runSearch(pos, { maxDepth: o.depth > 0 ? o.depth : 64, timeMs: o.timeMs > 0 ? o.timeMs : 1000, nodes: o.nodes > 0 ? o.nodes : 0, qsMax: 99, lite: false, w: [BASEW, BASEW], ai: -1, contempt: 0, multi: false, keepTT: !!o.keepTT, exclude: o.exclude });
  }
  function analyse(fen, o) {
    o = o || {};
    var pos = setupPos(fen, o.history, o.startFen), legal = C.legalMoves(pos);
    if (!legal.length) return { best: null, bestZh: null, score: -10000, mate: 0, pv: [], depth: 0, nodes: 0 };
    var x = {}, k;
    for (k in o) x[k] = o[k];
    x.exclude = forbidden(pos, legal);
    var res = analysePos(pos, x);
    return { best: C.uciOf(res.move), bestZh: C.zhOf(pos, res.move), score: outScore(res.score), mate: mateOf(res.score), pv: pvUci(pos, res.pv), depth: res.depth, nodes: res.nodes };
  }
  function hint(fen, o) {
    var x = {}, k;
    o = o || {};
    for (k in o) x[k] = o[k];
    if (!(x.timeMs > 0)) x.timeMs = 800;
    return analyse(fen, x);
  }

  /* 覆盤 review(startFen, uciMoves, { timeMs, onProgress })
   *   每個局面（含最後一個）都用全力搜尋 timeMs 毫秒；置換表沿用，前後局面的判斷比較一致。
   *   before／after：走這步之前／之後的評估，紅方觀點 cp，殺棋算 ±2000、其他也夾在 ±2000 內；最後一個局面如果已經依規則結束
   *     （長將／長捉負、循環、限著、子力不足）就照結果給 ±2000 或 0。
   *   loss（走棋方損失）：先把雙方觀點分數壓縮 c(x)＝1000·tanh(x/1000)（勝負已定時差幾百分不那麼要緊），
   *     loss＝max(0, c(走之前的最佳) − c(走之後))；跟引擎首選一樣就是 0。
   *   cls：loss ≤ 10 或就是首選 → best；≤ 50 good；≤ 100 inaccuracy；≤ 250 mistake；其餘 blunder。
   *   brilliant（很少見）：屬於 best，而且是棄子 —— 走完之後對方吃掉剛走的那隻子（SEE）比這步吃到的多 ≥ 200，
   *     評估卻沒掉（走之後 ≥ 走之前 − 30）、走之後不是劣勢（≥ −50）、走之前也還沒大優（< 500）。
   *   accuracy：該方平均 loss → 103.2·e^(−0.0043·平均) − 3，夾在 0～100，取一位小數；沒有走過棋就是 100。
   */
  function clampEval(v) { return v >= MB ? 2000 : v <= -MB ? -2000 : Math.max(-2000, Math.min(2000, v)); }
  function comp(x) { var e = Math.exp(2 * x / 1000); return 1000 * (e - 1) / (e + 1); }
  function sacrifice(pos, to, gained) { // 走完之後（輪到對方）：對方吃掉剛走的那隻子，最好能賺多少
    var list = C.legalMoves(pos), mx = 0;
    for (var k = 0; k < list.length; k++) if (((list[k] >> 8) & 255) === to && ((list[k] >> 16) & 15)) { var s = see(pos, list[k]); if (s > mx) mx = s; }
    return mx - gained >= 200;
  }
  function ruleEnd(pos) { // 依規則已經結束的局面（不含沒有合法著法）：走棋方觀點 ±2000／0；沒結束回 null
    if (pos.reps() >= 3) { var j = pos.judge(); if (j) return j.loser < 0 ? 0 : j.loser === pos.side ? -2000 : 2000; }
    if (pos.half >= LIMIT || pos.insufficient()) return 0;
    return null;
  }
  function review(startFen, uciMoves, o) {
    o = o || {};
    var tm = o.timeMs > 0 ? o.timeMs : 250, pos = new Pos().load(startFen || C.START), n = (uciMoves || []).length, k;
    var ms = [], objs = [];
    for (k = 0; k < n; k++) {
      var list = C.legalMoves(pos), m = C.findMove(pos, uciMoves[k], list);
      if (!m) { while (k--) pos.unmake(); throw new Error('第 ' + (ms.length + 1) + ' 步不合法：' + uciMoves[ms.length]); }
      ms.push(m); objs.push(C.moveObj(pos, m)); pos.make(m);
    }
    for (k = n - 1; k >= 0; k--) pos.unmake();
    var ev = [], best = [], side = [];
    ttInit(); ttF.fill(0);
    for (k = 0; k <= n; k++) {
      side.push(pos.side);
      pos.chk[pos.ply] = pos.inCheck() ? 1 : 0;
      var re = k === n ? ruleEnd(pos) : null;
      if (!C.hasLegal(pos)) { ev.push(-2000); best.push(0); }
      else if (re !== null) { ev.push(re); best.push(0); }
      else {
        var r = analysePos(pos, { timeMs: tm, keepTT: true, exclude: forbidden(pos, C.legalMoves(pos)) });
        ev.push(clampEval(r.score)); best.push(r.move);
      }
      if (o.onProgress) o.onProgress(k + 1, n + 1);
      if (k < n) pos.make(ms[k]);
    }
    for (k = n - 1; k >= 0; k--) pos.unmake();
    var out = [], sum = { w: 0, b: 0 }, num = { w: 0, b: 0 };
    var counts = { w: { brilliant: 0, best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 }, b: { brilliant: 0, best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 } };
    for (k = 0; k < n; k++) {
      var col = objs[k].color, sg = col === 'w' ? 1 : -1;
      var before = ev[k] * (side[k] ? -1 : 1), after = ev[k + 1] * (side[k + 1] ? -1 : 1);
      var bm = before * sg, am = after * sg, isBest = ms[k] === best[k];
      var loss = isBest ? 0 : Math.max(0, Math.round(comp(bm) - comp(am)));
      var cls = loss <= 10 || isBest ? 'best' : loss <= 50 ? 'good' : loss <= 100 ? 'inaccuracy' : loss <= 250 ? 'mistake' : 'blunder';
      var bz = best[k] ? C.zhOf(pos, best[k]) : null;
      if (cls === 'best' && am >= bm - 30 && am >= -50 && bm < 500) {
        pos.make(ms[k]);
        if (C.hasLegal(pos) && sacrifice(pos, (ms[k] >> 8) & 255, (ms[k] >> 16) & 15 ? SEE_V[(ms[k] >> 16) & 7] : 0)) cls = 'brilliant';
        pos.unmake();
      }
      pos.make(ms[k]);
      counts[col][cls]++; sum[col] += loss; num[col]++;
      out.push({ ply: k + 1, color: col, uci: objs[k].uci, zh: objs[k].zh, best: best[k] ? C.uciOf(best[k]) : null, bestZh: bz, before: before, after: after, loss: loss, cls: cls });
    }
    function acc(c) {
      if (!num[c]) return 100;
      var a = 103.2 * Math.exp(-0.0043 * sum[c] / num[c]) - 3;
      return Math.round(Math.max(0, Math.min(100, a)) * 10) / 10;
    }
    return { moves: out, accuracy: { w: acc('w'), b: acc('b') }, counts: counts };
  }

  var API = {
    LEVELS: LEVELS, PERSONAS: PERSONAS, think: think, analyse: analyse, hint: hint, review: review,
    // 測試／除錯用
    _internal: {
      evaluate: function (fen) { var S = state(); S.pos = new Pos().load(fen); S.w = [BASEW, BASEW]; S.ai = -1; S.lite = false; return evaluate(S); },
      see: function (fen, uci) { var p = new Pos().load(fen); return see(p, C.findMove(p, uci)); },
      book: function () { if (!BOOK) bookInit(); return { lines: BOOK_LINES.length, offbeat: BOOK_LINES.filter(function (l) { return l.charAt(0) === '*'; }).length, positions: Object.keys(BOOK).length - 1, bad: BOOK._bad }; },
      styles: PSTYLE
    }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else G.XQAI = API;
})(typeof self !== 'undefined' ? self : this);
