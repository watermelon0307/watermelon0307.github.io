/* 餘溫桌遊俱樂部 · 西洋棋 —— AI 對手（os/chess-ai.js）
 *
 * 自己寫的搜尋引擎，跟規則引擎共用 CCEngine.core（node：require('./chess-engine.js')；瀏覽器／Worker：先載 chess-engine.js）。
 * 沒有抄任何引擎或表格：棋子位置分數（PST）全部用公式現算，權重、開局庫都是自己挑的。
 *
 * 搜尋：迭代加深 negamax α-β（PVS）＋置換表（固定大小 typed array）＋靜態搜尋（MVV-LVA、SEE 剪掉虧本吃子、delta 剪枝）
 *       ＋殺手著／歷史分數排序、被將軍延伸、空著剪枝（被將軍或只剩兵時不用）、後期著法減深（LMR）、淺層 futility／著法數剪枝、
 *       殺棋分數含距離、每 1024 個節點看一次時間與節點上限；搜尋中把「跟對局歷史或搜尋路徑重複一次」與五十步都當和棋。
 * 評估：中局／殘局兩套分數按子力漸變（tapered）：子力＋PST、機動力、王的安全（攻擊王周圍的單位數＋兵盾）、
 *       兵形（疊兵、孤兵、通路兵＋王的距離）、雙象、車在開放線、中心控制；殘局子力不夠就打折，單王時把它趕到邊角。
 * 等級（LEVELS[1..10]）：低等級＝淺層＋靜態搜尋受限＋簡化評估＋在「差不多好」的著法裡加雜訊挑＋偶爾失誤（從一層搜尋還能接受的著法裡亂挑）。
 *       Lv5 以上看到殺棋一定下；Lv8 以上是完整搜尋、沒有雜訊。cfg 是內部旋鈕。
 * 人格（PERSONAS）只改風格不改棋力：評估項目的倍率只套在 AI 自己那一方（例如傲嬌型更看重攻王與機動力），
 *       電波型偏好冷門開局、開局前 8 回合加一點雜訊；慵懶型領先時喜歡兌子；腹黑型喜歡保留子力與兵的緊張關係。
 * 開局庫：約 60 條自己挑的主線（UCI），Lv3 以上使用；標 * 的是冷門線，電波型特別愛。
 *
 * API
 *   think(fen, { level, persona, timeMs?, seed?, history?:[uci], startFen?, depth?, nodes? })
 *     → { uci, san, score, mate, depth, nodes, pv:[uci], book, ms }   score＝走棋方觀點的 centipawn
 *   analyse(fen, { timeMs=1000, depth, history, startFen }) → { best, bestSan, score, mate, pv, depth, nodes }（全力、無人格、無雜訊）
 *   hint(fen, opts) ＝ analyse（預設 800 毫秒）
 *   review(startFen, uciMoves, { timeMs=250, onProgress(done, total) }) → { moves:[…], accuracy:{w,b}, counts:{w,b} }
 *   殺棋：mate＝±N 步（正＝走棋方將殺對方），score＝±(10000−N)；已經被將死時 mate＝0、score＝−10000。
 *   同一個 seed、而且搜尋是被深度／節點數（不是時間）停下來時，結果完全一樣。
 */
/* global self, require */
(function (G) {
  'use strict';
  var E = (typeof module !== 'undefined' && module.exports) ? require('./chess-engine.js') : G.CCEngine;
  var C = E.core, Pos = C.Pos;
  var MAXPLY = 96, MPP = 320, INF = 30000, MATE = 29000, MB = MATE - 256;
  var EXACT = 1, LOWER = 2, UPPER = 3, TEMPO = 10;
  var i, j;

  // ── 評估表（全部用公式算，不是抄來的表） ──
  var MAT_MG = [0, 85, 315, 330, 470, 950, 0], MAT_EG = [0, 105, 290, 305, 525, 940, 0];
  var PHV = [0, 0, 1, 1, 2, 4, 0];
  var SEE_V = [0, 100, 320, 330, 500, 950, 5000];
  var CEN = [0, 1, 2, 3, 3, 2, 1, 0];
  var AU = [0, 0, 2, 2, 3, 5, 0];                       // 攻擊王周圍一格的單位
  var MOB_B = [0, 0, 4, 6, 7, 13, 0], MOB_M = [0, 0, 4, 4, 2, 1, 0], MOB_E = [0, 0, 4, 4, 4, 2, 0];
  var PASS_MG = [0, 4, 8, 14, 25, 44, 72, 0], PASS_EG = [0, 10, 16, 28, 46, 76, 118, 0];
  var OFFS = [null, null, C.N_OFF, C.B_OFF, C.R_OFF, C.K_OFF, null];
  function pst(t, f, r, eg) { // t 種類、f 直行、r 以自己為準的橫列（0＝底線）
    var cf = CEN[f], cr = CEN[r], c = cf + cr, v;
    if (t === 1) {
      if (eg) return [0, 0, 2, 6, 12, 20, 32, 0][r];
      v = [0, 0, 1, 5, 11, 20, 36, 0][r];
      if (f === 3 || f === 4) v += r === 1 ? -6 : r === 2 ? 4 : r === 3 ? 14 : 6;
      else if (f === 2 || f === 5) v += r === 3 ? 4 : 0;
      else if (f >= 6 && r >= 3) v -= 5;
      return v;
    }
    if (t === 2) return eg ? 5 * c - 17 : 6 * c - 22 + (r >= 2 && r <= 4 ? 5 : 0) + (r === 0 ? -6 : 0);
    if (t === 3) return eg ? 3 * c - 9 : 3 * c - 6 + (r === 0 ? -8 : 0) + (f === r || f === 7 - r ? 5 : 0);
    if (t === 4) return eg ? (r === 6 ? 10 : 0) + cf : (r === 6 ? 16 : 0) + (r === 0 && f >= 2 && f <= 5 ? 4 : 0) - (f === 0 || f === 7 ? 3 : 0);
    if (t === 5) return eg ? 4 * c - 13 : 2 * c - 6;
    if (eg) return 7 * c - 24;
    if (r === 0) return [10, 18, 9, -9, -3, -9, 20, 12][f];
    if (r === 1) return [0, 1, -8, -18, -18, -12, 2, 0][f];
    return -30 - 12 * (r - 2);
  }
  var PM = new Int16Array(16 * 128), PE = new Int16Array(16 * 128);
  for (var t0 = 1; t0 <= 6; t0++) {
    for (var s0 = 0; s0 < 128; s0++) {
      if (s0 & 0x88) continue;
      var f0 = s0 & 7, r0 = s0 >> 4;
      PM[t0 * 128 + s0] = MAT_MG[t0] + pst(t0, f0, r0, 0); PE[t0 * 128 + s0] = MAT_EG[t0] + pst(t0, f0, r0, 1);
      PM[(t0 + 8) * 128 + s0] = MAT_MG[t0] + pst(t0, f0, 7 - r0, 0); PE[(t0 + 8) * 128 + s0] = MAT_EG[t0] + pst(t0, f0, 7 - r0, 1);
    }
  }
  var DIST = new Int8Array(240), CD = new Int8Array(128); // 0x88 差值 → 王步距離；離中心的距離
  for (i = 0; i < 128; i++) {
    if (i & 0x88) continue;
    CD[i] = (3 - CEN[i & 7]) + (3 - CEN[i >> 4]);
    for (j = 0; j < 128; j++) if (!(j & 0x88)) DIST[i - j + 119] = Math.max(Math.abs((i & 7) - (j & 7)), Math.abs((i >> 4) - (j >> 4)));
  }
  var PC = new Int8Array(20), PMN = new Int8Array(20), PMX = new Int8Array(20); // 每條直行的兵數、最低／最高橫列（顏色×10＋直行＋1）
  var PW = new Int32Array(32), PL = new Int32Array(32);

  var BASEW = { mob: 1, kAtk: 1, kSafe: 1, shield: 1, pawn: 1, passed: 1, center: 1, aggr: 0, trade: 0, complex: 0 };
  function kingDanger(u, n) { if (!n) return 0; var v = (u * u) >> 1; if (n < 2) v >>= 2; return v > 500 ? 500 : v; }
  function shield(b, ksq, c) {
    var kf = ksq & 7, kr = ksq >> 4, rel = c ? 7 - kr : kr, pen = 0;
    if (rel > 1) return -20;
    for (var f = kf > 0 ? kf - 1 : 0; f <= (kf < 7 ? kf + 1 : 7); f++) {
      var x = c * 10 + f + 1;
      if (!PC[x]) { pen -= 22; if (!PC[(c ^ 1) * 10 + f + 1]) pen -= 10; continue; }
      var dr = c ? kr - PMX[x] : PMN[x] - kr;
      if (dr <= 0) pen -= 22; else if (dr === 2) pen -= 7; else if (dr > 2) pen -= 15;
    }
    return pen;
  }

  // 靜態評估：回傳走棋方觀點
  function evaluate(S) {
    var pos = S.pos, b = pos.b, mg = 0, eg = 0, ph = 0, sq, pc, t, c, k, f, r, x, s, d, q;
    var np = 0, nn = 0, bp0 = 0, bp1 = 0, und0 = 0, und1 = 0;
    for (q = 0; q < 20; q++) { PC[q] = 0; PMN[q] = 8; PMX[q] = -1; }
    for (sq = 0; sq < 128; sq++) {
      if (sq & 8) { sq += 7; continue; }
      pc = b[sq];
      if (!pc) continue;
      k = pc * 128 + sq; t = pc & 7;
      if (pc & 8) { mg -= PM[k]; eg -= PE[k]; } else { mg += PM[k]; eg += PE[k]; }
      ph += PHV[t];
      if (t === 1) { x = (pc >> 3) * 10 + (sq & 7) + 1; r = sq >> 4; PC[x]++; if (r < PMN[x]) PMN[x] = r; if (r > PMX[x]) PMX[x] = r; PW[np++] = sq; }
      else if (t !== 6) {
        PL[nn++] = sq;
        if (t === 3) { if (pc & 8) bp1++; else bp0++; }
        if (t <= 3 && (sq >> 4) === (pc & 8 ? 7 : 0)) { if (pc & 8) und1++; else und0++; }
      }
    }
    if (ph > 24) ph = 24;
    var tension = 0;
    if (!S.lite) {
      var W0 = S.w[0], W1 = S.w[1], Wc;
      if (bp0 >= 2) { mg += 28; eg += 46; }
      if (bp1 >= 2) { mg -= 28; eg -= 46; }
      var cen0 = 0, cen1 = 0;
      // 兵形
      for (q = 0; q < np; q++) {
        sq = PW[q]; c = b[sq] >> 3; f = sq & 7; r = sq >> 4; Wc = c ? W1 : W0;
        var own = c * 10 + f + 1, opp = (c ^ 1) * 10 + f + 1, rr = c ? 7 - r : r, sm = 0, se = 0;
        if (!PC[own - 1] && !PC[own + 1]) { sm -= 11; se -= 15; }
        sm *= Wc.pawn; se *= Wc.pawn;
        if (c === 0 ? (PMX[opp - 1] <= r && PMX[opp] <= r && PMX[opp + 1] <= r) : (PMN[opp - 1] >= r && PMN[opp] >= r && PMN[opp + 1] >= r)) {
          var fr = c ? sq - 16 : sq + 16, be = PASS_EG[rr];
          if (b[fr]) be >>= 1;
          be += ((DIST[pos.k[c ^ 1] - fr + 119] * 5 - DIST[pos.k[c] - fr + 119] * 2) * rr) >> 1;
          sm += PASS_MG[rr] * Wc.passed; se += be * Wc.passed;
        }
        if (c === 0 && ((!((sq + 15) & 0x88) && b[sq + 15] === 9) || (!((sq + 17) & 0x88) && b[sq + 17] === 9))) tension++;
        if (sq === 51 || sq === 52 || sq === 67 || sq === 68) { if (c) cen1 += 2; else cen0 += 2; }
        if (c) { mg -= sm; eg -= se; } else { mg += sm; eg += se; }
      }
      for (f = 1; f <= 8; f++) {
        if (PC[f] > 1) { mg -= 10 * (PC[f] - 1) * W0.pawn; eg -= 18 * (PC[f] - 1) * W0.pawn; }
        if (PC[10 + f] > 1) { mg += 10 * (PC[10 + f] - 1) * W1.pawn; eg += 18 * (PC[10 + f] - 1) * W1.pawn; }
      }
      // 機動力、攻王、中心、車的直行
      var mob0 = 0, mob1 = 0, me0 = 0, me1 = 0, au0 = 0, au1 = 0, an0 = 0, an1 = 0, ag0 = 0, ag1 = 0;
      for (q = 0; q < nn; q++) {
        sq = PL[q]; pc = b[sq]; t = pc & 7; c = pc >> 3;
        var ek = pos.k[c ^ 1], cnt = 0, units = 0, cen = 0, ep = c ? 1 : 9, pa1 = c ? -15 : 15, pa2 = c ? -17 : 17, offs = OFFS[t], slide = t !== 2;
        for (var di = 0; di < offs.length; di++) {
          d = offs[di]; s = sq + d;
          while (!(s & 0x88)) {
            x = b[s];
            if (x && (x >> 3) === c) break;
            var q1 = s + pa1, q2 = s + pa2;
            if (!((!(q1 & 0x88) && b[q1] === ep) || (!(q2 & 0x88) && b[q2] === ep))) cnt++;
            if (DIST[s - ek + 119] <= 1) units += AU[t];
            if (s === 51 || s === 52 || s === 67 || s === 68) cen++;
            if (x || !slide) break;
            s += d;
          }
        }
        var mm = (cnt - MOB_B[t]) * MOB_M[t], mme = (cnt - MOB_B[t]) * MOB_E[t], rel = c ? 7 - (sq >> 4) : sq >> 4;
        if (c) { mob1 += mm; me1 += mme; if (units) { au1 += units; an1++; } cen1 += cen; if (rel >= 4) ag1++; }
        else { mob0 += mm; me0 += mme; if (units) { au0 += units; an0++; } cen0 += cen; if (rel >= 4) ag0++; }
        if (t === 4) {
          f = (sq & 7) + 1;
          if (!PC[c * 10 + f]) { var open = !PC[(c ^ 1) * 10 + f], sg = c ? -1 : 1; mg += sg * (open ? 20 : 9); eg += sg * (open ? 9 : 4); }
        } else if (t === 5 && rel >= 2) { var dv = (c ? und1 : und0) * 6; if (c) mg += dv; else mg -= dv; }
      }
      mg += mob0 * W0.mob - mob1 * W1.mob; eg += me0 * W0.mob - me1 * W1.mob;
      mg += (cen0 * W0.center - cen1 * W1.center) * 3;
      mg += (ag0 * W0.aggr - ag1 * W1.aggr) * 6;
      mg -= kingDanger(au1, an1) * W0.kSafe * W1.kAtk;
      mg += kingDanger(au0, an0) * W1.kSafe * W0.kAtk;
      mg += shield(b, pos.k[0], 0) * W0.shield - shield(b, pos.k[1], 1) * W1.shield;
    }
    var cn = pos.cnt, npm0 = (cn[2] + cn[3]) * 3 + cn[4] * 5 + cn[5] * 9, npm1 = (cn[10] + cn[11]) * 3 + cn[12] * 5 + cn[13] * 9;
    // 人格：只對 AI 那一方（S.ai）加分
    if (S.ai >= 0 && !S.lite) {
      var Wa = S.w[S.ai], sgn = S.ai ? -1 : 1;
      if (Wa.trade || Wa.complex) {
        var diff = (npm0 + cn[1]) - (npm1 + cn[9]), pieces = cn[2] + cn[3] + cn[4] + cn[5] + cn[10] + cn[11] + cn[12] + cn[13];
        if (S.ai) diff = -diff;
        // 用漸變的係數，避免分數在某個子力差突然跳一大段（搜尋會被騙去搶兵）
        var fT = diff <= 1 ? 0 : diff >= 3 ? 1 : (diff - 1) / 2, fC = diff >= 0 ? 1 : diff <= -2 ? 0 : (diff + 2) / 2;
        if (Wa.trade && fT) { var tb = (14 - pieces) * 6 * Wa.trade * fT; mg += sgn * tb; eg += sgn * tb; }
        if (Wa.complex && fC) mg += sgn * (pieces * 2 + tension * 4) * Wa.complex * fC;
      }
    }
    var sc = (mg * ph + eg * (24 - ph)) / 24;
    // 殘局：優勢方沒有兵又只多一點點子力 → 很難贏，打折
    if (sc > 0 && !cn[1] && (npm0 - npm1 <= 3 || (npm1 === 0 && npm0 === 6 && cn[2] === 2))) sc /= 4;
    else if (sc < 0 && !cn[9] && (npm1 - npm0 <= 3 || (npm0 === 0 && npm1 === 6 && cn[10] === 2))) sc /= 4;
    // 對方只剩一個王：把它趕到邊角、自己的王靠過去
    if (!npm1 && !cn[9] && (npm0 >= 5 || (cn[3] && (cn[2] || cn[3] >= 2)))) sc += 60 + CD[pos.k[1]] * 12 + (7 - DIST[pos.k[0] - pos.k[1] + 119]) * 6;
    else if (!npm0 && !cn[1] && (npm1 >= 5 || (cn[11] && (cn[10] || cn[11] >= 2)))) sc -= 60 + CD[pos.k[0]] * 12 + (7 - DIST[pos.k[0] - pos.k[1] + 119]) * 6;
    sc = sc | 0;
    return (pos.side ? -sc : sc) + TEMPO;
  }

  // ── SEE：在 to 格一連串互吃的結果（自己寫的 swap 演算法，暫時把吃過的子拿掉，X 光自然出現） ──
  var SG = new Int32Array(40), SR = new Int32Array(40), SRP = new Int8Array(40);
  function lva(b, to, side) {
    var o = side << 3, s, d, x, j2, qd = -1;
    if (side === 0) { s = to - 15; if (!(s & 0x88) && b[s] === 1) return s; s = to - 17; if (!(s & 0x88) && b[s] === 1) return s; }
    else { s = to + 15; if (!(s & 0x88) && b[s] === 9) return s; s = to + 17; if (!(s & 0x88) && b[s] === 9) return s; }
    for (j2 = 0; j2 < 8; j2++) { s = to + C.N_OFF[j2]; if (!(s & 0x88) && b[s] === (2 | o)) return s; }
    for (j2 = 0; j2 < 4; j2++) {
      d = C.B_OFF[j2]; s = to + d;
      while (!(s & 0x88)) { x = b[s]; if (x) { if (x === (3 | o)) return s; if (x === (5 | o)) qd = s; break; } s += d; }
    }
    for (j2 = 0; j2 < 4; j2++) {
      d = C.R_OFF[j2]; s = to + d;
      while (!(s & 0x88)) { x = b[s]; if (x) { if (x === (4 | o)) return s; if (x === (5 | o)) qd = s; break; } s += d; }
    }
    if (qd >= 0) return qd;
    for (j2 = 0; j2 < 8; j2++) { s = to + C.K_OFF[j2]; if (!(s & 0x88) && b[s] === (6 | o)) return s; }
    return -1;
  }
  function see(pos, m) {
    var b = pos.b, from = m & 127, to = (m >> 7) & 127, cap = (m >> 17) & 15, pr = (m >> 14) & 7, nr = 0, d = 0;
    var pc = b[from], cur = pr ? SEE_V[pr] : SEE_V[pc & 7], side = (pc >> 3) ^ 1, a;
    SG[0] = (cap ? SEE_V[cap & 7] : 0) + (pr ? SEE_V[pr] - 100 : 0);
    SR[nr] = from; SRP[nr++] = pc; b[from] = 0;
    if ((m >>> 21) & C.F_EP) { var es = side ? to - 16 : to + 16; SR[nr] = es; SRP[nr++] = b[es]; b[es] = 0; }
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
    if (!ST) ST = { mb: new Int32Array(MAXPLY * MPP), ms: new Int32Array(MAXPLY * MPP), kill: new Int32Array(MAXPLY * 2), hist: new Int32Array(2 * 128 * 128), pv: new Int32Array(MAXPLY * MAXPLY), pvLen: new Int32Array(MAXPLY) };
    return ST;
  }
  function tick(S) { if ((S.nodeLimit && S.nodes >= S.nodeLimit) || Date.now() >= S.deadline) S.stop = true; }
  function drawVal(S) { return S.pos.side === S.rootSide ? -S.contempt : S.contempt; }
  function isRep(pos) {
    var lo = pos.lo, hi = pos.hi, stop = pos.ply - pos.half;
    if (stop < 0) stop = 0;
    for (var k = pos.ply - 4; k >= stop; k -= 2) if (pos.hLo[k] === lo && pos.hHi[k] === hi) return true;
    return false;
  }
  function hasPieces(pos) { var o = pos.side << 3, c = pos.cnt; return c[2 | o] + c[3 | o] + c[4 | o] + c[5 | o] > 0; }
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
    var mb = S.mb, ms = S.ms, pos = S.pos, b = pos.b, k1 = S.kill[ply * 2], k2 = S.kill[ply * 2 + 1], h = S.hist, so = pos.side * 16384;
    for (var k = base; k < n; k++) {
      var m = mb[k], v, cap = (m >> 17) & 15, pr = (m >> 14) & 7;
      if (m === ttm) v = 3000000;
      else if (cap || pr) {
        if (pr && pr !== 5) v = -500000 + pr;
        else {
          var att = b[m & 127] & 7, vv = SEE_V[cap & 7] + (pr ? 850 : 0);
          v = 2000000 + vv * 8 - att;
          if (cap && SEE_V[att] > SEE_V[cap & 7] && see(pos, m) < 0) v = -400000 + vv;
        }
      } else if (m === k1) v = 1500000;
      else if (m === k2) v = 1400000;
      else v = h[so + (m & 127) * 128 + ((m >> 7) & 127)];
      ms[k] = v;
    }
  }

  function search(S, alpha, beta, depth, ply, nullOk) {
    var pos = S.pos;
    S.pvLen[ply] = ply;
    if (depth <= 0) return qsearch(S, alpha, beta, ply, 0);
    if ((++S.nodes & 1023) === 0) tick(S);
    if (S.stop) return 0;
    if (pos.half >= 100 || isRep(pos) || pos.insufficient()) return drawVal(S);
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
    var inCheck = pos.inCheck();
    if (inCheck) depth++;
    var se = inCheck ? -INF : evaluate(S);
    if (!pvNode && !inCheck && beta < MB && beta > -MB) {
      if (depth <= 3 && se - 90 * depth >= beta) return se;
      if (nullOk && depth >= 3 && se >= beta && hasPieces(pos)) {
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
      var gc = pos.inCheck(), quiet = !(m & 0x1FC000), v;
      if (!pvNode && !inCheck && !gc && quiet && legal > 1 && best > -MB) {
        if (depth <= 2 && se + 110 * depth + 40 <= alpha) { pos.unmake(); continue; }
        if (depth <= 3 && legal > 5 + depth * depth * 3) { pos.unmake(); continue; }
      }
      if (legal === 1) v = -search(S, -beta, -alpha, depth - 1, ply + 1, true);
      else {
        var red = 0;
        if (depth >= 3 && quiet && !inCheck && !gc && legal > 3 && m !== S.kill[kk] && m !== S.kill[kk + 1]) {
          red = 1 + (legal > 9 ? 1 : 0) + (depth >= 8 ? 1 : 0) - (pvNode ? 1 : 0);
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
              var hi = pos.side * 16384 + (m & 127) * 128 + ((m >> 7) & 127);
              S.hist[hi] += depth * depth;
              if (S.hist[hi] > 900000) for (var z = 0; z < S.hist.length; z++) S.hist[z] >>= 1;
            }
            break;
          }
        }
      }
    }
    if (!legal) return inCheck ? -MATE + ply : drawVal(S);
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
      var mm = mb[k], cp = (mm >> 17) & 15;
      ms[k] = (cp ? SEE_V[cp & 7] * 8 - (b[mm & 127] & 7) : 0) + (((mm >> 14) & 7) === 5 ? 7000 : 0);
    }
    for (k = base; k < n; k++) {
      var m = pick(S, k, n), cap = (m >> 17) & 15, pr = (m >> 14) & 7;
      if (!inCheck) {
        if (pr && pr !== 5) continue;
        if (se + SEE_V[cap & 7] + (pr ? 850 : 0) + 160 <= alpha) continue;
        if (cap && SEE_V[b[m & 127] & 7] > SEE_V[cap & 7] && see(pos, m) < 0) continue;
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
  function rootIter(S, R, d, alpha, beta, multi, margin) {
    var pos = S.pos, n = R.moves.length, best = -INF, bi = -1;
    for (var k = 0; k < n; k++) {
      var m = R.moves[k], v;
      pos.make(m);
      if (multi) {
        var lb = (d === 1 || best === -INF) ? -INF : best - margin;
        v = -search(S, -INF, -lb, d - 1, 1, true);
        R.exact[k] = v > lb ? 1 : 0;
      } else if (k === 0) v = -search(S, -beta, -alpha, d - 1, 1, true);
      else {
        v = -search(S, -alpha - 1, -alpha, d - 1, 1, true);
        if (v > alpha && v < beta && !S.stop) v = -search(S, -beta, -alpha, d - 1, 1, true);
        R.exact[k] = 0;
      }
      pos.unmake();
      if (S.stop) break;
      R.score[k] = v;
      if (v > best) {
        best = v; bi = k;
        R.pv = [m];
        for (var z = 1; z < S.pvLen[1]; z++) R.pv.push(S.pv[MAXPLY + z]);
        if (!multi && v > alpha) { alpha = v; if (k === 0) R.exact[0] = 1; if (v >= beta) break; }
      }
    }
    return { best: best, bi: bi };
  }

  // 迭代加深。o：{ maxDepth, timeMs, nodes, qsMax, lite, w:[白,黑], ai, contempt, multi, margin, keepTT }
  function runSearch(pos, o) {
    ttInit();
    if (!o.keepTT) ttF.fill(0);
    var S = state();
    S.pos = pos; S.nodes = 0; S.stop = false; S.t0 = Date.now(); S.deadline = S.t0 + (o.timeMs || 1000); S.nodeLimit = o.nodes || 0;
    S.qsMax = o.qsMax == null ? 99 : o.qsMax; S.lite = !!o.lite; S.w = o.w || [BASEW, BASEW]; S.ai = o.ai == null ? -1 : o.ai;
    S.contempt = o.contempt | 0; S.rootSide = pos.side;
    S.kill.fill(0); S.hist.fill(0);
    var moves = C.legalMoves(pos), n = moves.length;
    var out = { move: 0, score: 0, depth: 0, nodes: 0, pv: [], moves: moves.slice(), score1: null, scores: null, exact: null };
    if (!n) { out.score = pos.inCheck() ? -MATE : 0; return out; }
    // 先用 MVV-LVA 排一次（第一層會再排）
    var R = { moves: moves.slice(), score: new Int32Array(n), exact: new Uint8Array(n), pv: [] };
    var multi = !!o.multi, margin = o.margin || 0, bestS = -INF, maxD = Math.max(1, Math.min(o.maxDepth || 64, MAXPLY - 8));
    out.move = R.moves[0];
    for (var d = 1; d <= maxD; d++) {
      var alpha = -INF, beta = INF, delta = 30, res = null, mu = multi || d === 1;
      if (!mu && d >= 5 && bestS > -MB && bestS < MB) { alpha = bestS - delta; beta = bestS + delta; }
      for (;;) {
        res = rootIter(S, R, d, alpha, beta, mu, margin);
        if (S.stop) break;
        if (!mu && res.best <= alpha && alpha > -INF) { alpha = Math.max(-INF, alpha - delta * 4); delta *= 4; continue; }
        if (!mu && res.best >= beta && beta < INF) { beta = Math.min(INF, beta + delta * 4); delta *= 4; continue; }
        break;
      }
      if (S.stop) {
        // 這一輪沒跑完：PVS 模式下，已經完整算完而且比上一輪好的著法可以採用
        if (!mu && res && res.bi >= 0 && res.best > alpha && R.moves[res.bi] !== out.move) {
          out.move = R.moves[res.bi]; out.score = res.best; out.pv = R.pv.slice();
        }
        break;
      }
      // 這一輪完整：記下來、重新排序
      bestS = res.best;
      out.move = R.moves[res.bi]; out.score = bestS; out.depth = d; out.pv = R.pv.slice();
      out.moves = R.moves.slice(); out.scores = Array.prototype.slice.call(R.score); out.exact = Array.prototype.slice.call(R.exact);
      if (d === 1) { out.score1 = {}; for (var a = 0; a < n; a++) out.score1[R.moves[a]] = R.score[a]; }
      var idx = [];
      for (var a2 = 0; a2 < n; a2++) idx.push(a2);
      if (mu) idx.sort(function (p, q) { return R.score[q] - R.score[p] || p - q; });
      else { idx.splice(res.bi, 1); idx.unshift(res.bi); }
      var nm = idx.map(function (p) { return R.moves[p]; }), nsc = idx.map(function (p) { return R.score[p]; }), nex = idx.map(function (p) { return R.exact[p]; });
      for (var a3 = 0; a3 < n; a3++) { R.moves[a3] = nm[a3]; R.score[a3] = nsc[a3]; R.exact[a3] = nex[a3]; }
      var el = Date.now() - S.t0;
      if (Math.abs(bestS) >= MB && d >= MATE - Math.abs(bestS) + 1) break;
      if (n === 1 && d >= 2) break;
      if (el > (o.timeMs || 1000) * 0.5) break;
      if (S.nodeLimit && S.nodes > S.nodeLimit * 0.5) break;
    }
    out.nodes = S.nodes; out.ms = Date.now() - S.t0;
    return out;
  }

  // ── 開局庫（自己挑的主線；* ＝冷門線） ──
  var BOOK_LINES = [
    'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 d7d6',
    'e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 e1g1 f6e4 d2d4 e4d6 b5c6 d7c6',
    'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 e8g8',
    'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8e7 e1g1 e8g8',
    'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 g8f6 d4c6 b7c6 e4e5 d8e7',
    'e2e4 e7e5 g1f3 g8f6 f3e5 d7d6 e5f3 f6e4 d2d4 d6d5 f1d3',
    'e2e4 e7e5 g1f3 b8c6 b1c3 g8f6 f1b5 f8b4 e1g1 e8g8 d2d3 d7d6',
    'e2e4 e7e5 b1c3 g8f6 g1f3 b8c6 d2d4 e5d4 f3d4 f8b4',
    '*e2e4 e7e5 f2f4 e5f4 g1f3 g7g5 h2h4 g5g4',
    '*e2e4 e7e5 g1f3 d7d6 d2d4 g8f6 b1c3 b8d7 f1c4 f8e7',
    '*e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 b2b4 c5b4 c2c3 b4a5',
    '*e2e4 e7e5 d2d4 e5d4 c2c3 d4c3 f1c4 c3b2 c1b2',
    '*e2e4 e7e5 g1f3 b8c6 f1b5 f7f5 b1c3 f5e4 c3e4',
    'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 c1e3 e7e5 d4b3',
    'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g8f6 b1c3 e7e5 d4b5 d7d6',
    'e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4 a7a6 f1d3 g8f6 e1g1',
    'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6 c1e3 f8g7 f2f3',
    'e2e4 c7c5 c2c3 g8f6 e4e5 f6d5 d2d4 c5d4 g1f3 b8c6',
    'e2e4 c7c5 b1c3 b8c6 g2g3 g7g6 f1g2 f8g7 d2d3 d7d6',
    'e2e4 c7c5 g1f3 d7d6 f1b5 c8d7 b5d7 d8d7 e1g1 b8c6',
    'e2e4 c7c5 g1f3 b8c6 f1b5 g7g6 e1g1 f8g7 f1e1',
    '*e2e4 c7c5 b2b4 c5b4 a2a3 d7d5 e4d5 d8d5',
    '*e2e4 c7c5 f2f4 b8c6 g1f3 g7g6',
    'e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 c1g5 f8e7 e4e5 f6d7 g5e7 d8e7',
    'e2e4 e7e6 d2d4 d7d5 b1c3 f8b4 e4e5 c7c5 a2a3 b4c3 b2c3',
    'e2e4 e7e6 d2d4 d7d5 e4e5 c7c5 c2c3 b8c6 g1f3 d8b6',
    'e2e4 e7e6 d2d4 d7d5 b1d2 g8f6 e4e5 f6d7 f1d3 c7c5',
    'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5 e4g3 f5g6 h2h4 h7h6',
    'e2e4 c7c6 d2d4 d7d5 e4e5 c8f5 g1f3 e7e6 f1e2 c6c5',
    'e2e4 c7c6 d2d4 d7d5 e4d5 c6d5 c2c4 g8f6 b1c3 e7e6',
    '*e2e4 d7d5 e4d5 d8d5 b1c3 d5a5 d2d4 g8f6 g1f3 c8f5',
    '*e2e4 g8f6 e4e5 f6d5 d2d4 d7d6 g1f3 c8g4 f1e2 e7e6',
    '*e2e4 d7d6 d2d4 g8f6 b1c3 g7g6 f2f4 f8g7 g1f3 e8g8',
    '*e2e4 g7g6 d2d4 f8g7 b1c3 d7d6 c1e3 a7a6',
    '*e2e4 b8c6 d2d4 d7d5 b1c3 d5e4 d4d5 c6e5',
    '*e2e4 b7b6 d2d4 c8b7 f1d3 e7e6 g1f3 c7c5',
    'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8 g1f3 h7h6',
    'd2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4 a2a4 c8f5 e2e3 e7e6',
    'd2d4 d7d5 c2c4 d5c4 g1f3 g8f6 e2e3 e7e6 f1c4 c7c5 e1g1 a7a6',
    'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 e8g8 f1d3 d7d5 g1f3 c7c5',
    'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8 f1e2 e7e5',
    'd2d4 g8f6 c2c4 e7e6 g1f3 b7b6 g2g3 c8a6 b2b3 f8b4 c1d2 b4e7',
    'd2d4 g8f6 c2c4 g7g6 b1c3 d7d5 c4d5 f6d5 e2e4 d5c3 b2c3 f8g7',
    'd2d4 g8f6 c2c4 c7c5 d4d5 e7e6 b1c3 e6d5 c4d5 d7d6 e2e4 g7g6',
    'd2d4 d7d5 g1f3 g8f6 c1f4 e7e6 e2e3 c7c5 c2c3 b8c6',
    'd2d4 g8f6 g1f3 e7e6 c2c4 d7d5 b1c3 f8e7 c1f4 e8g8',
    'd2d4 d7d5 c2c4 e7e6 b1c3 c7c5 c4d5 e6d5 g1f3 b8c6 g2g3',
    '*d2d4 f7f5 g2g3 g8f6 f1g2 e7e6 g1f3 f8e7 e1g1 e8g8',
    '*d2d4 g8f6 c2c4 c7c5 d4d5 b7b5 c4b5 a7a6',
    '*d2d4 d7d5 c2c4 e7e5 d4e5 d5d4 g1f3 b8c6',
    '*d2d4 g8f6 c1g5 f6e4 g5f4 c7c5',
    '*d2d4 e7e5 d4e5 b8c6 g1f3 d8e7',
    'c2c4 e7e5 b1c3 g8f6 g1f3 b8c6 g2g3 d7d5 c4d5 f6d5',
    'c2c4 g8f6 b1c3 e7e6 e2e4 d7d5 e4e5 d5d4',
    'c2c4 c7c5 g1f3 b8c6 b1c3 g7g6 g2g3 f8g7 f1g2 g8f6',
    'g1f3 d7d5 g2g3 g8f6 f1g2 e7e6 e1g1 f8e7 d2d3 e8g8',
    'g1f3 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 d2d4 e8g8',
    '*b2b3 e7e5 c1b2 b8c6 e2e3 g8f6 f1b5 f8d6',
    '*f2f4 d7d5 g1f3 g8f6 e2e3 g7g6 f1e2 f8g7',
    '*b2b4 e7e5 c1b2 f8b4 b2e5 g8f6 c2c4',
    '*g2g3 d7d5 f1g2 e7e5 d2d3 g8f6 g1f3',
    '*b1c3 d7d5 e2e4 d5d4 c3e2 e7e5',
    '*g1f3 g8f6 b2b3 g7g6 c1b2 f8g7 g2g3'
  ];
  var BOOK = null;
  function bookKey(p) { return p.fen().split(' ').slice(0, 4).join(' '); }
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
  //      noise 雜訊（cp，常態分布標準差）、blunder 失誤機率、blunderCap 失誤時最多可以虧多少（一層搜尋的 cp）、book 用開局庫、mateSure 看到殺棋一定下
  var LEVELS = [null,
    L(1, '初學者', 400, '容易出現失誤', { maxDepth: 1, timeMs: 150, nodes: 4000, qs: 1, lite: true, noise: 90, blunder: 0.2, blunderCap: 900, book: false, mateSure: false }),
    L(2, '入門', 600, '理解基本規則', { maxDepth: 2, timeMs: 200, nodes: 12000, qs: 2, lite: true, noise: 60, blunder: 0.12, blunderCap: 500, book: false, mateSure: false }),
    L(3, '普通', 800, '基礎攻防', { maxDepth: 2, timeMs: 250, nodes: 30000, qs: 99, lite: true, noise: 40, blunder: 0.07, blunderCap: 340, book: true, mateSure: false }),
    L(4, '熟練', 1000, '懂得交換棋子', { maxDepth: 3, timeMs: 300, nodes: 80000, qs: 99, lite: false, noise: 28, blunder: 0.04, blunderCap: 260, book: true, mateSure: false }),
    L(5, '中階', 1200, '基礎戰術', { maxDepth: 4, timeMs: 400, nodes: 200000, qs: 99, lite: false, noise: 18, blunder: 0.02, blunderCap: 180, book: true, mateSure: true }),
    L(6, '進階', 1500, '多步預判', { maxDepth: 5, timeMs: 500, nodes: 500000, qs: 99, lite: false, noise: 10, blunder: 0.008, blunderCap: 120, book: true, mateSure: true }),
    L(7, '高手', 1800, '完整戰略', { maxDepth: 7, timeMs: 700, nodes: 0, qs: 99, lite: false, noise: 5, blunder: 0, blunderCap: 0, book: true, mateSure: true }),
    L(8, '專家', 2100, '精密計算', { maxDepth: 10, timeMs: 1000, nodes: 0, qs: 99, lite: false, noise: 0, blunder: 0, blunderCap: 0, book: true, mateSure: true }),
    L(9, '大師', 2400, '高階戰術', { maxDepth: 20, timeMs: 1600, nodes: 0, qs: 99, lite: false, noise: 0, blunder: 0, blunderCap: 0, book: true, mateSure: true }),
    L(10, '極限', 2800, '高強度引擎', { maxDepth: 64, timeMs: 2500, nodes: 0, qs: 99, lite: false, noise: 0, blunder: 0, blunderCap: 0, book: true, mateSure: true })
  ];
  var PERSONAS = [
    { id: 'tsundere', zh: '傲嬌型', style: '積極進攻', note: '嘴上說不在乎，棋子卻一直往你的王衝' },
    { id: 'schemer', zh: '腹黑型', style: '戰術佈局', note: '留著緊張關係不急著兌，局面越複雜越開心' },
    { id: 'gentle', zh: '溫柔型', style: '穩健防守', note: '先把王顧好，穩穩地守、慢慢地下' },
    { id: 'kuudere', zh: '三無型', style: '精密計算', note: '話不多，只下算出來的最佳著' },
    { id: 'puppy', zh: '犬系', style: '大膽冒險', note: '衝衝衝！不太怕冒險，也不喜歡和棋' },
    { id: 'wave', zh: '電波型', style: '非典型開局', note: '開局常常不按牌理出牌' },
    { id: 'rational', zh: '理性型', style: '位置控制', note: '重視中心與空間，一步一步擠壓你' },
    { id: 'lazy', zh: '慵懶型', style: '簡化局面', note: '領先了就想兌子，越簡單越好' }
  ];
  // 人格 → 評估倍率（只套在 AI 自己那一方）＋和棋的態度（contempt：正＝不想和）
  var PSTYLE = {
    tsundere: { w: { mob: 1.1, kAtk: 1.25, aggr: 0.5 }, contempt: 8 },
    schemer: { w: { complex: 1, mob: 1.05 }, contempt: 5 },
    gentle: { w: { kSafe: 1.25, shield: 1.3, kAtk: 0.9, pawn: 1.1 }, contempt: 0 },
    kuudere: { w: {}, contempt: 0 },
    puppy: { w: { kSafe: 0.85, shield: 0.9, kAtk: 1.1, aggr: 0.7, passed: 1.15 }, contempt: 12 },
    wave: { w: { mob: 1.05 }, contempt: 0, offbeat: true, openNoise: 10 },
    rational: { w: { center: 1.6, mob: 1.05, pawn: 1.05 }, contempt: 0 },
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
    var s = ((seed | 0) ^ 0x5BD1E995) | 0;
    if (!s) s = 1;
    var f = function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
    f(); f(); f();
    return f;
  }
  function gauss(r) { return (r() + r() + r() + r() - 2) * 1.732; }

  // fen ＋（可選）從 startFen 起的歷史 → 局面（有歷史才知道重複局面）
  function samePos(a, b) { return bookKey(a) === bookKey(b); }
  function setupPos(fen, hist, startFen) {
    var pos = fen ? new Pos().load(fen) : null;
    if (hist && hist.length) {
      try {
        var p2 = new Pos().load(startFen || C.START);
        for (var k = 0; k < hist.length; k++) { var m = C.findMove(p2, hist[k]); if (!m) throw new Error('bad'); p2.make(m); }
        if (!pos || samePos(p2, pos)) return p2;
      } catch (e) { /* 歷史對不上就只用 fen */ }
    }
    return pos || new Pos().load(C.START);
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
  function sanOf(pos, m) { return C.moveObj(pos, m).san; }

  function think(fen, opts) {
    opts = opts || {};
    var t0 = Date.now(), lv = Math.max(1, Math.min(10, (opts.level | 0) || 5)), cfg = LEVELS[lv].cfg;
    var pid = PSTYLE[opts.persona] ? opts.persona : 'kuudere', st = PSTYLE[pid];
    var rnd = rng(opts.seed == null ? (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) : opts.seed);
    var pos = setupPos(fen, opts.history, opts.startFen), legal = C.legalMoves(pos);
    if (!legal.length) { var mated = pos.inCheck(); return { uci: null, san: null, score: mated ? -10000 : 0, mate: mated ? 0 : null, depth: 0, nodes: 0, pv: [], book: false, ms: 0 }; }
    if (cfg.book && !opts.noBook) {
      var bu = bookMove(pos, !!st.offbeat, rnd), bm = bu ? C.findMove(pos, bu) : 0;
      if (bm) return { uci: bu, san: sanOf(pos, bm), score: 0, mate: null, depth: 0, nodes: 0, pv: [bu], book: true, ms: Date.now() - t0 };
    }
    var noise = cfg.noise;
    if (st.openNoise && pos.full <= 8) noise = Math.max(noise, st.openNoise);
    var w = [BASEW, BASEW];
    w[pos.side] = weights(pid);
    var tm = opts.timeMs > 0 ? +opts.timeMs : cfg.timeMs, md = opts.depth > 0 ? opts.depth | 0 : cfg.maxDepth;
    if (legal.length === 1) { tm = Math.min(tm, 100); md = Math.min(md, 4); }
    var margin = Math.max(10, noise * 3);
    var res = runSearch(pos, { maxDepth: md, timeMs: tm, nodes: opts.nodes > 0 ? opts.nodes : cfg.nodes, qsMax: cfg.qs, lite: cfg.lite, w: w, ai: pos.side, contempt: st.contempt, multi: noise > 0, margin: margin });
    var pickM = res.move, pickS = res.score, mates = res.score >= MB && cfg.mateSure;
    if (!mates && noise > 0 && res.scores) {
      var top = -INF;
      for (var k = 0; k < res.moves.length; k++) {
        if (!res.exact[k] || res.scores[k] < res.score - margin) continue;
        var nv = res.scores[k] + gauss(rnd) * noise;
        if (nv > top) { top = nv; pickM = res.moves[k]; pickS = res.scores[k]; }
      }
    }
    if (!mates && cfg.blunder > 0 && res.score1 && rnd() < cfg.blunder) {
      var s1 = res.score1, b1 = -INF, pool = [], u;
      for (u in s1) if (s1[u] > b1) b1 = s1[u];
      for (k = 0; k < legal.length; k++) { u = legal[k]; if (u !== pickM && s1[u] != null && s1[u] >= b1 - cfg.blunderCap) pool.push(u); }
      if (pool.length) { pickM = pool[Math.floor(rnd() * pool.length)]; pickS = s1[pickM]; }
    }
    var pv = pickM === res.move ? pvUci(pos, res.pv) : [C.uciOf(pickM)];
    if (!pv.length) pv = [C.uciOf(pickM)];
    return { uci: C.uciOf(pickM), san: sanOf(pos, pickM), score: outScore(pickS), mate: mateOf(pickS), depth: res.depth, nodes: res.nodes, pv: pv, book: false, ms: Date.now() - t0 };
  }

  function analysePos(pos, o) {
    var res = runSearch(pos, { maxDepth: o.depth > 0 ? o.depth : 64, timeMs: o.timeMs > 0 ? o.timeMs : 1000, qsMax: 99, lite: false, w: [BASEW, BASEW], ai: -1, contempt: 0, multi: false, keepTT: !!o.keepTT });
    return res;
  }
  function analyse(fen, o) {
    o = o || {};
    var pos = setupPos(fen, o.history, o.startFen);
    if (!C.hasLegal(pos)) { var mated = pos.inCheck(); return { best: null, bestSan: null, score: mated ? -10000 : 0, mate: mated ? 0 : null, pv: [], depth: 0, nodes: 0 }; }
    var res = analysePos(pos, o);
    return { best: C.uciOf(res.move), bestSan: sanOf(pos, res.move), score: outScore(res.score), mate: mateOf(res.score), pv: pvUci(pos, res.pv), depth: res.depth, nodes: res.nodes };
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
   *   before／after：走這步之前／之後的評估，白方觀點 cp，殺棋算 ±2000、其他也夾在 ±2000 內。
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
    for (var k = 0; k < list.length; k++) if (((list[k] >> 7) & 127) === to && ((list[k] >> 17) & 15)) { var s = see(pos, list[k]); if (s > mx) mx = s; }
    return mx - gained >= 200;
  }
  function review(startFen, uciMoves, o) {
    o = o || {};
    var tm = o.timeMs > 0 ? o.timeMs : 250, pos = new Pos().load(startFen || C.START), n = (uciMoves || []).length, k;
    var ms = [], objs = [];
    for (k = 0; k < n; k++) {
      var list = C.legalMoves(pos), m = C.findMove(pos, uciMoves[k], list);
      if (!m) { while (k--) pos.unmake(); throw new Error('第 ' + (ms.length + 1) + ' 步不合法：' + uciMoves[ms.length]); }
      ms.push(m); objs.push(C.moveObj(pos, m, list)); pos.make(m);
    }
    for (k = n - 1; k >= 0; k--) pos.unmake();
    var ev = [], best = [], side = [];
    ttInit(); ttF.fill(0);
    for (k = 0; k <= n; k++) {
      side.push(pos.side);
      if (!C.hasLegal(pos)) { ev.push(pos.inCheck() ? -2000 : 0); best.push(0); }
      else if (k === n && (pos.insufficient() || pos.half >= 100 || pos.reps() >= 3)) { ev.push(0); best.push(0); }
      else {
        var r = analysePos(pos, { timeMs: tm, keepTT: true });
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
      var bs = null;
      if (best[k]) bs = C.moveObj(pos, best[k]).san;
      if (cls === 'best' && am >= bm - 30 && am >= -50 && bm < 500) {
        pos.make(ms[k]);
        if (C.hasLegal(pos) && sacrifice(pos, (ms[k] >> 7) & 127, (ms[k] >> 17) & 15 ? SEE_V[(ms[k] >> 17) & 7] : 0)) cls = 'brilliant';
        pos.unmake();
      }
      pos.make(ms[k]);
      counts[col][cls]++; sum[col] += loss; num[col]++;
      out.push({ ply: k + 1, color: col, uci: objs[k].uci, san: objs[k].san, best: best[k] ? C.uciOf(best[k]) : null, bestSan: bs, before: before, after: after, loss: loss, cls: cls });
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
    _internal: { evaluate: function (fen) { var S = state(); S.pos = new Pos().load(fen); S.w = [BASEW, BASEW]; S.ai = -1; S.lite = false; return evaluate(S); }, see: function (fen, uci) { var p = new Pos().load(fen); return see(p, C.findMove(p, uci)); }, book: function () { if (!BOOK) bookInit(); return { lines: BOOK_LINES.length, positions: Object.keys(BOOK).length - 1, bad: BOOK._bad }; }, styles: PSTYLE }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else G.CCAI = API;
})(typeof self !== 'undefined' ? self : this);
