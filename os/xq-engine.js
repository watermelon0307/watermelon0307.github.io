/* 餘溫桌遊俱樂部 · 象棋 —— 規則引擎（os/xq-engine.js）
 *
 * 純規則，不碰畫面：瀏覽器／Worker 是 self.XQEngine，node 用 require（tools/xq-test/run.js）。全部自己寫，沒有抄任何引擎。
 *
 * 座標（ICCS）：直線 a～i 從紅方左手邊數起，橫線 0～9，0＝紅方底線。著法代號（uci）＝出發格＋到達格，例如 h2e2。
 * FEN：第一列是橫線 9（黑方底線）；大寫＝紅、小寫＝黑；輪到誰 w＝紅、b＝黑；第 5 欄＝距離上次吃子的半步數、第 6 欄＝回合數。
 *   棋子字母 k 帥將、a 仕士、b 相象、n 馬、r 車、c 炮砲、p 兵卒；讀取時也接受 e（象）與 h（馬）。
 *
 * 核心（XQEngine.core，AI 也用同一個，規則只寫一次）
 *   16×16 棋盤：Int8Array(256)，格子＝(橫線＋3)×16＋(直線＋3)；棋盤外的格子填 OFF（32），滑動時碰到就停，不用另外判斷出界。
 *   棋子碼＝種類（1 帥 2 仕 3 相 4 馬 5 車 6 炮 7 兵）＋顏色×8（紅 0、黑 8）；顏色 = 碼 >> 3（OFF >> 3 = 4，不會跟兩方混淆）。
 *   著法是整數：from | to<<8 | 被吃棋子碼<<16。make/unmake 用堆疊還原；Zobrist 雜湊是兩個 32 位元整數（lo 索引、hi 驗證）。
 *   「將軍」包含兩王照面（飛將）：走完之後自己的帥／將被攻擊、或兩王在同一直線中間沒有棋子，這步就不合法。
 *
 * 物件 API
 *   START、game(fen?) → g（FEN 不合法會丟出中文錯誤）
 *   g.fen() turn() startFen() get(sq) pieces() moves({square}) legal(uci) move(uci｜{from,to}｜中文記譜) undo() history()
 *   g.lastMove() ply() halfmove()（距離上次吃子的半步數） moveNumber() inCheck() kingSquare(c) attacked(sq, byColor)
 *   g.status() repetitions() material() clone() pgn(headers)
 *   Move = { from, to, color, piece, captured?（只有吃子才有）, uci, zh, check, mate }
 *   status() → { over, result:'1-0'|'0-1'|'1/2-1/2'|null, winner:'w'|'b'|null, reason, check }
 *     reason：checkmate 將死、stalemate 困斃（沒有合法著法的一方輸）、perpetual-check 長將判負、perpetual-chase 長捉判負、
 *             repetition 循環判和、move-limit 自然限著（120 個半步沒有吃子）、insufficient 雙方都沒有車馬炮兵。
 *   結束之後 move() 仍然接受合法著法（畫面看 status().over 決定要不要停）。
 *   NAMES、RULES、perft(fen, depth)、validate(fen) → { ok, error }
 *
 * 重複局面（簡化版亞洲規則）：同一局面（同棋子位置、同一方走）第三次出現時，看「第一次出現到現在」這一段的著法：
 *   1. 一方每一步都將軍、另一方不是 → 將軍的一方判負；雙方都每步將軍 → 和。
 *   2. 否則看「捉」：走完之後，走棋方「新」攻擊到對方一個棋子（不是帥將、不是沒過河的兵卒），而且那個棋子沒有保護、
 *      或價值比攻擊它的棋子高（例如馬捉車）。某一方每一步都是捉、另一方不是 → 捉的一方判負。
 *      跟亞洲規則一樣，帥將和兵卒去捉子不算捉（簡化之外唯一多做的一點）；攻擊只算合法的吃子（被牽制的子不算）。
 *      「有保護」＝吃掉之後對方可以合法吃回；價值：車 9、馬 4、炮 4、仕 2、相 2、過河兵 2。
 *   3. 其餘都是和棋。沒有處理「一將一捉」、「閒著」、多子輪流捉等細則。
 *
 * 中文記譜（zh）
 *   紅方直線用一～九（從紅方右手邊數：i＝一、a＝九），黑方用全形１～９（從黑方右手邊數：a＝１、i＝９）。方向：進、退、平。
 *   車、炮、兵、帥將：進／退寫走幾格，平寫到達的直線；馬、相、仕：一律寫到達的直線。
 *   同一直線上有兩個同種棋子：用「前／後」取代直線號碼（前車進一）。
 *   兵卒：同一直線三個用「前／中／後」；四～五個用序數 一二三四五（黑方１２３４５，從前面數）放在兵字前面（二兵平四）；
 *         有兩條以上直線各有兩個以上的兵卒時，省略「兵」字，改寫「位置＋直線號碼」（前七進一、中３平４）。
 *   解析時兩種數字都接受，也接受半形數字、俥傌砲炮包帥將仕士相象兵卒、簡體（车马进后帅将）與 WXF 風格（C2.5、H8+7）；
 *   寫成「車二進一」但其實要用前／後時，只要符合條件的著法唯一也接受。
 */
/* global self */
(function (G) {
  'use strict';
  var START = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1';
  var K = 1, A = 2, B = 3, N = 4, R = 5, C = 6, P = 7, OFF = 32, LIMIT = 120;
  var TY = ' kabnrcp', FILES = 'abcdefghi';
  var NAMES = {
    w: { k: '帥', a: '仕', b: '相', n: '馬', r: '車', c: '炮', p: '兵' },
    b: { k: '將', a: '士', b: '象', n: '馬', r: '車', c: '砲', p: '卒' }
  };
  var RULES = '將死、困斃判負；同一局面第三次出現時，單方長將或單方長捉判負（帥將、兵卒捉子不算），其餘循環判和；連續 120 個半步沒有吃子、或雙方都沒有車馬炮兵也判和。';
  var NM = [[' ', '帥', '仕', '相', '馬', '車', '炮', '兵'], [' ', '將', '士', '象', '馬', '車', '砲', '卒']];
  var ORTH = [16, -16, 1, -1], DIAG = [17, 15, -15, -17];
  var NTO = [33, 31, -31, -33, 18, -14, 14, -18], NLEG = [16, 16, -16, -16, 1, 1, -1, -1]; // 馬：到達位移、馬腳位移
  var HX1 = [18, 14, -14, -18], HX2 = [33, 31, -31, -33];                                   // 反查：馬腳在 DIAG[j]，馬在這兩格
  var i;

  // ── 棋盤表格 ──
  function sqOf(f, r) { return (r + 3) * 16 + f + 3; }
  var FILE = new Int8Array(256), RANK = new Int8Array(256), INB = new Uint8Array(256), SQS = new Int32Array(90);
  var PAL = [new Uint8Array(256), new Uint8Array(256)], HOME = [new Uint8Array(256), new Uint8Array(256)];
  var ADV = [new Uint8Array(256), new Uint8Array(256)], ELE = [new Uint8Array(256), new Uint8Array(256)];
  FILE.fill(-1); RANK.fill(-1);
  for (var r0 = 0, q0 = 0; r0 < 10; r0++) {
    for (var f0 = 0; f0 < 9; f0++) {
      var s0 = sqOf(f0, r0);
      INB[s0] = 1; FILE[s0] = f0; RANK[s0] = r0; SQS[q0++] = s0;
      if (f0 >= 3 && f0 <= 5) { if (r0 <= 2) PAL[0][s0] = 1; if (r0 >= 7) PAL[1][s0] = 1; }
      HOME[r0 <= 4 ? 0 : 1][s0] = 1;
    }
  }
  [[3, 0], [5, 0], [4, 1], [3, 2], [5, 2]].forEach(function (p) { ADV[0][sqOf(p[0], p[1])] = 1; ADV[1][sqOf(p[0], 9 - p[1])] = 1; });
  [[2, 0], [6, 0], [0, 2], [4, 2], [8, 2], [2, 4], [6, 4]].forEach(function (p) { ELE[0][sqOf(p[0], p[1])] = 1; ELE[1][sqOf(p[0], 9 - p[1])] = 1; });

  // Zobrist 鍵：自己的 xorshift32，固定種子 → 每次載入都一樣
  var zs = 0x5A17C0DE | 0;
  function zr() { zs ^= zs << 13; zs ^= zs >>> 17; zs ^= zs << 5; return zs | 0; }
  var ZL = new Int32Array(16 * 256), ZH = new Int32Array(16 * 256);
  for (i = 0; i < 16 * 256; i++) { ZL[i] = zr(); ZH[i] = zr(); }
  var ZSL = zr(), ZSH = zr();

  function sqName(s) { return FILES.charAt(FILE[s]) + RANK[s]; }
  function sqIndex(a) { return (typeof a === 'string' && /^[a-i][0-9]$/.test(a)) ? sqOf(a.charCodeAt(0) - 97, a.charCodeAt(1) - 48) : -1; }
  function uciOf(m) { return sqName(m & 255) + sqName((m >> 8) & 255); }

  // ── 局面 ──
  function Pos() {
    this.b = new Int8Array(256);
    this.k = new Int32Array(2);
    this.cnt = new Int8Array(16);
    this.side = 0; this.half = 0; this.full = 1;
    this.lo = 0; this.hi = 0; this.ply = 0; this._sp = 0;
    this.alloc(512);
  }
  var PP = Pos.prototype;
  PP.alloc = function (n) {
    var um = new Int32Array(n), uh = new Int32Array(n), hl = new Int32Array(n + 1), hh = new Int32Array(n + 1), ck = new Uint8Array(n + 1);
    if (this.uMove) { um.set(this.uMove); uh.set(this.uHalf); hl.set(this.hLo); hh.set(this.hHi); ck.set(this.chk); }
    this.uMove = um; this.uHalf = uh; this.hLo = hl; this.hHi = hh; this.chk = ck; // chk[p]：第 p 個局面走棋方是否被將軍（AI 搜尋時填）
  };
  PP.rehash = function () {
    var lo = 0, hi = 0, b = this.b;
    for (var q = 0; q < 90; q++) { var s = SQS[q]; if (b[s]) { lo ^= ZL[b[s] * 256 + s]; hi ^= ZH[b[s] * 256 + s]; } }
    if (this.side) { lo ^= ZSL; hi ^= ZSH; }
    this.lo = lo; this.hi = hi;
  };
  var LIM = [0, 1, 2, 2, 2, 2, 2, 5], TNAME = ['', '帥將', '仕士', '相象', '馬', '車', '炮', '兵卒'];
  PP.load = function (fen) {
    if (typeof fen !== 'string') throw new Error('FEN 必須是字串');
    var f = fen.trim().split(/\s+/);
    if (f.length < 2 || f.length > 6) throw new Error('FEN 欄位數不對（應為 2～6 欄）');
    var rows = f[0].split('/');
    if (rows.length !== 10) throw new Error('FEN 棋盤要有 10 列（橫線 9 到 0）');
    var b = this.b, cnt = this.cnt, kings = [0, 0], q, x, ch, r;
    for (q = 0; q < 256; q++) b[q] = INB[q] ? 0 : OFF;
    cnt.fill(0);
    for (q = 0; q < 10; q++) {
      var row = rows[q], file = 0;
      r = 9 - q;
      for (x = 0; x < row.length; x++) {
        ch = row.charAt(x);
        if (ch >= '1' && ch <= '9') { file += +ch; continue; }
        var lc = ch.toLowerCase(), t = 'kabnrcp'.indexOf(lc === 'e' ? 'b' : lc === 'h' ? 'n' : lc) + 1;
        if (!t) throw new Error('FEN 有無法辨識的棋子：' + ch);
        if (file > 8) throw new Error('FEN 第 ' + (q + 1) + ' 列超過 9 格');
        var c = ch === lc ? 1 : 0, pc = t | (c << 3), s = sqOf(file, r), who = c ? '黑方' : '紅方';
        if (t === K) { if (!PAL[c][s]) throw new Error(who + '的' + NM[c][K] + '必須在九宮內（' + sqName(s) + '）'); kings[c]++; this.k[c] = s; }
        else if (t === A && !ADV[c][s]) throw new Error(who + '的' + NM[c][A] + '只能在九宮的斜線點上（' + sqName(s) + '）');
        else if (t === B && !ELE[c][s]) throw new Error(who + '的' + NM[c][B] + '不能在這個位置（' + sqName(s) + '）：只能在己方的七個象位，不能過河');
        else if (t === P) {
          var rr = c ? 9 - r : r;
          if (rr < 3) throw new Error(who + '的' + NM[c][P] + '不能在出發橫線之後（' + sqName(s) + '）');
          if (rr < 5 && (file & 1)) throw new Error(who + '的' + NM[c][P] + '還沒過河，只能在原本的直線上（' + sqName(s) + '）');
        }
        b[s] = pc; cnt[pc]++;
        file++;
      }
      if (file !== 9) throw new Error('FEN 第 ' + (q + 1) + ' 列不是剛好 9 格');
    }
    if (kings[0] !== 1 || kings[1] !== 1) throw new Error('雙方都要剛好一個帥／將');
    for (x = 0; x < 2; x++) for (q = 2; q <= 7; q++) if (cnt[q | (x << 3)] > LIM[q]) throw new Error((x ? '黑方' : '紅方') + '的' + TNAME[q] + '太多（最多 ' + LIM[q] + ' 個）');
    if (f[1] !== 'w' && f[1] !== 'b' && f[1] !== 'r') throw new Error('FEN 輪到誰只能是 w（紅）或 b（黑）');
    this.side = f[1] === 'b' ? 1 : 0;
    var h = f.length > 4 ? f[4] : '0', fm = f.length > 5 ? f[5] : '1';
    if (!/^\d+$/.test(h) || !/^\d+$/.test(fm)) throw new Error('FEN 步數必須是非負整數');
    this.half = Math.min(9999, +h); this.full = Math.max(1, Math.min(99999, +fm));
    if (this.kingAttacked(this.side ^ 1)) throw new Error('不該走的一方正被將軍（或兩王照面），局面不合法');
    this.ply = 0;
    this.rehash();
    this.hLo[0] = this.lo; this.hHi[0] = this.hi; this.chk[0] = 0;
    return this;
  };
  PP.fen = function () {
    var b = this.b, s = '', r, f, e, pc;
    for (r = 9; r >= 0; r--) {
      e = 0;
      for (f = 0; f < 9; f++) {
        pc = b[sqOf(f, r)];
        if (!pc) { e++; continue; }
        if (e) { s += e; e = 0; }
        var ch = TY.charAt(pc & 7);
        s += pc & 8 ? ch : ch.toUpperCase();
      }
      if (e) s += e;
      if (r) s += '/';
    }
    return s + ' ' + (this.side ? 'b' : 'w') + ' - - ' + this.half + ' ' + this.full;
  };
  // c 方的帥／將有沒有被攻擊（含兩王照面）。只需要車、炮、馬、兵與對面的將：仕相過不了河／出不了九宮
  PP.kingAttacked = function (c) {
    var b = this.b, ks = this.k[c], o = (c ^ 1) << 3, s, x, d, q;
    var eR = R | o, eC = C | o, eN = N | o, eP = P | o, eK = K | o;
    for (q = 0; q < 4; q++) {
      d = ORTH[q]; s = ks + d;
      while ((x = b[s]) === 0) s += d;
      if (x === eR || x === eK) return true;
      if (x === OFF) continue;
      s += d;
      while ((x = b[s]) === 0) s += d;
      if (x === eC) return true;
    }
    for (q = 0; q < 4; q++) if (!b[ks + DIAG[q]] && (b[ks + HX1[q]] === eN || b[ks + HX2[q]] === eN)) return true;
    return b[ks + (c ? -16 : 16)] === eP || b[ks - 1] === eP || b[ks + 1] === eP;
  };
  // sq 能不能被 by 方的棋子吃到（一般用途：含仕、相、九宮裡的帥將；照面只在 sq 上是對方的帥將時才算）
  PP.attacked = function (sq, by) {
    var b = this.b, o = by << 3, s, x, d, q, kg = K | o;
    for (q = 0; q < 4; q++) {
      d = ORTH[q]; s = sq + d;
      while ((x = b[s]) === 0) s += d;
      if (x === (R | o)) return true;
      if (x === kg && ((s === sq + d && PAL[by][sq]) || ((d === 16 || d === -16) && b[sq] === (K | (o ^ 8))))) return true;
      if (x === OFF) continue;
      s += d;
      while ((x = b[s]) === 0) s += d;
      if (x === (C | o)) return true;
    }
    for (q = 0; q < 4; q++) if (!b[sq + DIAG[q]] && (b[sq + HX1[q]] === (N | o) || b[sq + HX2[q]] === (N | o))) return true;
    var ep = P | o;
    if (b[sq - (by ? -16 : 16)] === ep) return true;
    if (!HOME[by][sq] && (b[sq - 1] === ep || b[sq + 1] === ep)) return true;
    if (PAL[by][sq]) for (q = 0; q < 4; q++) if (b[sq + DIAG[q]] === (A | o)) return true;
    if (HOME[by][sq]) for (q = 0; q < 4; q++) if (!b[sq + DIAG[q]] && b[sq + 2 * DIAG[q]] === (B | o)) return true;
    return false;
  };
  PP.inCheck = function () { return this.kingAttacked(this.side); };
  PP.illegal = function () { return this.kingAttacked(this.side ^ 1); }; // 剛走完：自己的帥／將是不是暴露了（含照面）

  // 產生偽合法著法到 out[n..]，回傳新的 n。caps＝只要吃子（靜態搜尋用）
  PP.gen = function (out, n, caps) {
    var b = this.b, us = this.side, them = us ^ 1, pal = PAL[us], home = HOME[us], sq, pc, s, x, d, q, z, e;
    for (q = 0; q < 90; q++) {
      sq = SQS[q]; pc = b[sq];
      if (!pc || (pc >> 3) !== us) continue;
      switch (pc & 7) {
        case K:
          for (z = 0; z < 4; z++) {
            s = sq + ORTH[z]; if (!pal[s]) continue; x = b[s];
            if (!x) { if (!caps) out[n++] = sq | (s << 8); } else if ((x >> 3) === them) out[n++] = sq | (s << 8) | (x << 16);
          }
          break;
        case A:
          for (z = 0; z < 4; z++) {
            s = sq + DIAG[z]; if (!pal[s]) continue; x = b[s];
            if (!x) { if (!caps) out[n++] = sq | (s << 8); } else if ((x >> 3) === them) out[n++] = sq | (s << 8) | (x << 16);
          }
          break;
        case B:
          for (z = 0; z < 4; z++) {
            e = DIAG[z]; s = sq + 2 * e; if (!home[s] || b[sq + e]) continue; x = b[s]; // 象眼
            if (!x) { if (!caps) out[n++] = sq | (s << 8); } else if ((x >> 3) === them) out[n++] = sq | (s << 8) | (x << 16);
          }
          break;
        case N:
          for (z = 0; z < 8; z++) {
            if (b[sq + NLEG[z]]) continue; // 馬腳
            s = sq + NTO[z]; x = b[s];
            if (!x) { if (!caps) out[n++] = sq | (s << 8); } else if ((x >> 3) === them) out[n++] = sq | (s << 8) | (x << 16);
          }
          break;
        case R:
          for (z = 0; z < 4; z++) {
            d = ORTH[z]; s = sq + d;
            while ((x = b[s]) === 0) { if (!caps) out[n++] = sq | (s << 8); s += d; }
            if ((x >> 3) === them) out[n++] = sq | (s << 8) | (x << 16);
          }
          break;
        case C:
          for (z = 0; z < 4; z++) {
            d = ORTH[z]; s = sq + d;
            while ((x = b[s]) === 0) { if (!caps) out[n++] = sq | (s << 8); s += d; }
            if (x === OFF) continue;
            s += d; // 跳過炮架
            while ((x = b[s]) === 0) s += d;
            if ((x >> 3) === them) out[n++] = sq | (s << 8) | (x << 16);
          }
          break;
        default: // 兵：往前；過了河才能左右；永遠不能後退
          s = sq + (us ? -16 : 16); x = b[s];
          if (!x) { if (!caps) out[n++] = sq | (s << 8); } else if ((x >> 3) === them) out[n++] = sq | (s << 8) | (x << 16);
          if (!home[sq]) {
            for (z = -1; z <= 1; z += 2) {
              s = sq + z; x = b[s];
              if (!x) { if (!caps) out[n++] = sq | (s << 8); } else if ((x >> 3) === them) out[n++] = sq | (s << 8) | (x << 16);
            }
          }
      }
    }
    return n;
  };

  PP.make = function (m) {
    var b = this.b, from = m & 255, to = (m >> 8) & 255, cap = (m >> 16) & 15, us = this.side, pc = b[from], p = this.ply, x;
    if (p + 2 >= this.uMove.length) this.alloc(this.uMove.length * 2);
    this.uMove[p] = m; this.uHalf[p] = this.half;
    var lo = this.lo ^ ZSL, hi = this.hi ^ ZSH;
    x = pc * 256 + from; lo ^= ZL[x]; hi ^= ZH[x];
    if (cap) { x = cap * 256 + to; lo ^= ZL[x]; hi ^= ZH[x]; this.cnt[cap]--; }
    b[from] = 0; b[to] = pc;
    x = pc * 256 + to; lo ^= ZL[x]; hi ^= ZH[x];
    if ((pc & 7) === K) this.k[us] = to;
    this.half = cap ? 0 : this.half + 1;
    if (us) this.full++;
    this.side = us ^ 1; this.lo = lo; this.hi = hi; this.ply = p + 1;
    this.hLo[p + 1] = lo; this.hHi[p + 1] = hi;
  };
  PP.unmake = function () {
    var p = --this.ply, m = this.uMove[p], b = this.b, from = m & 255, to = (m >> 8) & 255, cap = (m >> 16) & 15;
    var pc = b[to], us = this.side ^ 1;
    this.side = us;
    b[from] = pc; b[to] = cap;
    if (cap) this.cnt[cap]++;
    if ((pc & 7) === K) this.k[us] = from;
    this.half = this.uHalf[p];
    if (us) this.full--;
    this.lo = this.hLo[p]; this.hi = this.hHi[p];
  };
  // 空著（AI 的 null-move 剪枝用）：半步數歸零，重複局面就不會跨過它比對
  PP.makeNull = function () {
    var p = this.ply;
    if (p + 2 >= this.uMove.length) this.alloc(this.uMove.length * 2);
    this.uMove[p] = 0; this.uHalf[p] = this.half;
    this.half = 0; this.side ^= 1; this.lo ^= ZSL; this.hi ^= ZSH; this.ply = p + 1;
    this.hLo[p + 1] = this.lo; this.hHi[p + 1] = this.hi;
  };
  PP.unmakeNull = function () {
    var p = --this.ply;
    this.side ^= 1; this.half = this.uHalf[p];
    this.lo = this.hLo[p]; this.hi = this.hHi[p];
  };

  // 目前局面在可回溯範圍（上次吃子之後）內出現過幾次（含現在）
  PP.reps = function () {
    var n = 1, lo = this.lo, hi = this.hi, stop = Math.max(0, this.ply - this.half);
    for (var k = this.ply - 2; k >= stop; k -= 2) if (this.hLo[k] === lo && this.hHi[k] === hi) n++;
    return n;
  };
  // 雙方都沒有車、馬、炮、兵
  PP.insufficient = function () {
    var c = this.cnt;
    return !(c[N] + c[R] + c[C] + c[P] + c[N | 8] + c[R | 8] + c[C | 8] + c[P | 8]);
  };

  // ── 長將／長捉判定 ──
  var CV = [0, 0, 2, 2, 4, 9, 4, 2]; // 判斷「捉」用的價值
  function legalCaps(pos, s) { // s 方（不一定輪到它）所有合法吃子
    var save = pos.side, arr = new Int32Array(128), out = [], n;
    pos.side = s;
    n = pos.gen(arr, 0, true);
    for (var q = 0; q < n; q++) { pos.make(arr[q]); if (!pos.illegal()) out.push(arr[q]); pos.unmake(); }
    pos.side = save;
    return out;
  }
  function defended(pos, s, m) { // s 方走 m 吃掉之後，對方能不能合法吃回
    var save = pos.side, to = (m >> 8) & 255, arr = new Int32Array(128), ok = false, n;
    pos.side = s; pos.make(m);
    n = pos.gen(arr, 0, true);
    for (var q = 0; q < n && !ok; q++) if (((arr[q] >> 8) & 255) === to) { pos.make(arr[q]); ok = !pos.illegal(); pos.unmake(); }
    pos.unmake(); pos.side = save;
    return ok;
  }
  function isChase(pos, s, m, before) { // m 剛由 s 方走完
    var from = m & 255, to = (m >> 8) & 255, b = pos.b, old = {}, q, f, t;
    for (q = 0; q < before.length; q++) { f = before[q] & 255; t = (before[q] >> 8) & 255; old[(f === from ? to : f) * 256 + t] = 1; }
    var after = legalCaps(pos, s);
    for (q = 0; q < after.length; q++) {
      var c = after[q], vt = (c >> 16) & 7, at = b[c & 255] & 7;
      f = c & 255; t = (c >> 8) & 255;
      if (vt === K || at === K || at === P) continue;
      if (vt === P && HOME[s ^ 1][t]) continue;
      if (old[f * 256 + t]) continue;
      if (CV[vt] > CV[at] || !defended(pos, s, c)) return true;
    }
    return false;
  }
  // 現在是第三次（含以上）出現時，判定這個循環：null＝還不到三次；{ loser: 0 紅｜1 黑｜-1 和, reason }
  PP.judge = function () {
    var lo = this.lo, hi = this.hi, stop = Math.max(0, this.ply - this.half), occ = 0, k0 = -1, k;
    for (k = this.ply - 2; k >= stop; k -= 2) if (this.hLo[k] === lo && this.hHi[k] === hi && ++occ === 2) { k0 = k; break; }
    if (k0 < 0) return null;
    var n = this.ply - k0, ms = [], q;
    for (q = k0; q < this.ply; q++) ms.push(this.uMove[q]);
    for (q = 0; q < n; q++) this.unmake();
    var allChk = [1, 1], allChase = [1, 1], moved = [0, 0];
    for (q = 0; q < n; q++) {
      var s = this.side, m = ms[q], before = legalCaps(this, s);
      this.make(m);
      moved[s]++;
      if (!this.inCheck()) allChk[s] = 0;
      if (allChase[s] && !isChase(this, s, m, before)) allChase[s] = 0;
    }
    var p0 = allChk[0] && moved[0], p1 = allChk[1] && moved[1];
    if (p0 && !p1) return { loser: 0, reason: 'perpetual-check' };
    if (p1 && !p0) return { loser: 1, reason: 'perpetual-check' };
    if (p0 && p1) return { loser: -1, reason: 'repetition' };
    var c0 = allChase[0] && moved[0], c1 = allChase[1] && moved[1];
    if (c0 && !c1) return { loser: 0, reason: 'perpetual-chase' };
    if (c1 && !c0) return { loser: 1, reason: 'perpetual-chase' };
    return { loser: -1, reason: 'repetition' };
  };

  PP.perft = function (d) {
    var base = this._sp | 0, buf = PBUF, n = this.gen(buf, base, false), cnt = 0;
    this._sp = n;
    for (var k = base; k < n; k++) {
      this.make(buf[k]);
      if (!this.illegal()) cnt += d > 1 ? this.perft(d - 1) : 1;
      this.unmake();
    }
    this._sp = base;
    return cnt;
  };
  var PBUF = new Int32Array(64 * 256);

  // ── 給物件 API 用的工具 ──
  function legalMoves(pos) {
    var buf = new Int32Array(256), n = pos.gen(buf, 0, false), out = [];
    for (var k = 0; k < n; k++) { pos.make(buf[k]); if (!pos.illegal()) out.push(buf[k]); pos.unmake(); }
    return out;
  }
  function hasLegal(pos) {
    var buf = new Int32Array(256), n = pos.gen(buf, 0, false), ok = false;
    for (var k = 0; k < n && !ok; k++) { pos.make(buf[k]); ok = !pos.illegal(); pos.unmake(); }
    return ok;
  }

  // ── 中文記譜 ──
  var ZN = ['一二三四五六七八九', '１２３４５６７８９'];
  function numZh(c, n) { return ZN[c].charAt(n - 1); }
  function fileNo(c, f) { return c ? f + 1 : 9 - f; }
  function desig(pos, from) { // 棋子的稱呼：「車二」「前車」「中兵」「二兵」「前七」……
    var b = pos.b, pc = b[from], t = pc & 7, c = pc >> 3, f0 = FILE[from], same = [], r, f, s;
    for (r = 0; r < 10; r++) { s = sqOf(f0, r); if (b[s] === pc) same.push(s); }
    if (!c) same.reverse(); // 由前到後：紅方橫線大的在前、黑方橫線小的在前
    var k = same.length, idx = same.indexOf(from);
    if (k === 1) return NM[c][t] + numZh(c, fileNo(c, f0));
    if (t !== P) return (idx ? '後' : '前') + NM[c][t];
    var multi = 0;
    for (f = 0; f < 9; f++) {
      var cc = 0;
      for (r = 0; r < 10; r++) if (b[sqOf(f, r)] === pc) cc++;
      if (cc >= 2) multi++;
    }
    var word = k === 2 ? (idx ? '後' : '前') : k === 3 ? '前中後'.charAt(idx) : numZh(c, idx + 1);
    return word + (multi > 1 ? numZh(c, fileNo(c, f0)) : NM[c][t]);
  }
  function zhParts(pos, m) { // [方向字, 數字]
    var from = m & 255, to = (m >> 8) & 255, pc = pos.b[from], t = pc & 7, c = pc >> 3;
    var fd = c ? RANK[from] - RANK[to] : RANK[to] - RANK[from];
    var num = (t === N || t === B || t === A || fd === 0) ? fileNo(c, FILE[to]) : Math.abs(fd);
    return [fd > 0 ? '進' : fd < 0 ? '退' : '平', num];
  }
  function zhOf(pos, m) {
    var c = pos.b[m & 255] >> 3, z = zhParts(pos, m);
    return desig(pos, m & 255) + z[0] + numZh(c, z[1]);
  }
  // 正規化：棋子 → KABNRCP、方向 → + - =、前中後 → f m b、各種數字 → 1～9；有不認得的字就回 null
  var ZMAP = {}, LMAP = { K: 'K', A: 'A', B: 'B', E: 'B', N: 'N', H: 'N', R: 'R', C: 'C', P: 'P' };
  (function () {
    var groups = { K: '帥將帅将', A: '仕士', B: '相象', N: '馬傌马', R: '車俥车', C: '炮砲包', P: '兵卒', '+': '進进+＋', '-': '退-－', '=': '平=＝.．', f: '前', m: '中', b: '後后' };
    for (var g in groups) for (var q = 0; q < groups[g].length; q++) ZMAP[groups[g].charAt(q)] = g;
    for (q = 1; q <= 9; q++) { ZMAP[ZN[0].charAt(q - 1)] = String(q); ZMAP[ZN[1].charAt(q - 1)] = String(q); ZMAP[String(q)] = String(q); }
  })();
  function normZh(s) {
    var out = '';
    for (var q = 0; q < s.length; q++) {
      var ch = s.charAt(q);
      if (/\s/.test(ch)) continue;
      var v = ZMAP[ch];
      if (v == null) v = LMAP[ch.toUpperCase()];
      if (v == null) return null;
      out += v;
    }
    return out;
  }
  function plainKey(pos, m) { // 不管前後，一律「棋子＋出發直線」的寫法
    var from = m & 255, pc = pos.b[from], c = pc >> 3, z = zhParts(pos, m);
    return 'KABNRCP'.charAt((pc & 7) - 1) + fileNo(c, FILE[from]) + (z[0] === '進' ? '+' : z[0] === '退' ? '-' : '=') + z[1];
  }
  function findZh(pos, str, list) {
    var key = normZh(str);
    if (!key) return 0;
    var hit = 0, nh = 0, alt = 0, na = 0;
    for (var k = 0; k < list.length; k++) {
      var m = list[k];
      if (normZh(zhOf(pos, m)) === key) { hit = m; nh++; }
      if (plainKey(pos, m) === key) { alt = m; na++; }
    }
    return nh === 1 ? hit : (!nh && na === 1) ? alt : 0;
  }

  function moveObj(pos, m) {
    var from = m & 255, to = (m >> 8) & 255, cap = (m >> 16) & 15, pc = pos.b[from];
    var o = { from: sqName(from), to: sqName(to), color: pos.side ? 'b' : 'w', piece: TY.charAt(pc & 7) };
    if (cap) o.captured = TY.charAt(cap & 7);
    o.uci = uciOf(m); o.zh = zhOf(pos, m); o.check = false; o.mate = false;
    pos.make(m);
    if (pos.inCheck()) { o.check = true; o.mate = !hasLegal(pos); }
    pos.unmake();
    return o;
  }
  // 解析 uci／{from,to}／中文記譜 → 合法的整數著法，找不到回 0
  function findMove(pos, m, list) {
    list = list || legalMoves(pos);
    var k, from, to;
    if (m && typeof m === 'object') { from = sqIndex(m.from); to = sqIndex(m.to); }
    else if (typeof m === 'string') {
      var s = m.trim(), g = /^([a-i][0-9])-?([a-i][0-9])$/i.exec(s);
      if (!g) return findZh(pos, s, list);
      from = sqIndex(g[1].toLowerCase()); to = sqIndex(g[2].toLowerCase());
    } else return 0;
    if (from < 0 || to < 0) return 0;
    for (k = 0; k < list.length; k++) if ((list[k] & 255) === from && ((list[k] >> 8) & 255) === to) return list[k];
    return 0;
  }

  // ── 物件 API ──
  function game(fen) {
    var pos = new Pos().load(fen == null ? START : fen);
    var start = pos.fen(), hist = [];
    function status() {
      var check = pos.inCheck(), side = pos.side;
      function end(loser, reason) {
        var w = loser < 0 ? null : loser ? 'w' : 'b';
        return { over: true, result: w === 'w' ? '1-0' : w === 'b' ? '0-1' : '1/2-1/2', winner: w, reason: reason, check: check };
      }
      if (!hasLegal(pos)) return end(side, check ? 'checkmate' : 'stalemate');
      if (pos.reps() >= 3) { var jd = pos.judge(); if (jd) return end(jd.loser, jd.reason); }
      if (pos.half >= LIMIT) return end(-1, 'move-limit');
      if (pos.insufficient()) return end(-1, 'insufficient');
      return { over: false, result: null, winner: null, reason: null, check: check };
    }
    var g = {
      core: pos,
      fen: function () { return pos.fen(); },
      turn: function () { return pos.side ? 'b' : 'w'; },
      startFen: function () { return start; },
      get: function (sq) { var s = sqIndex(sq), pc = s < 0 ? 0 : pos.b[s]; return pc ? { type: TY.charAt(pc & 7), color: pc & 8 ? 'b' : 'w' } : null; },
      pieces: function () {
        var out = [];
        for (var q = 0; q < 90; q++) { var s = SQS[q], pc = pos.b[s]; if (pc) out.push({ sq: sqName(s), type: TY.charAt(pc & 7), color: pc & 8 ? 'b' : 'w' }); }
        return out;
      },
      moves: function (opts) {
        var list = legalMoves(pos), only = opts && opts.square ? sqIndex(opts.square) : -2, out = [];
        for (var k = 0; k < list.length; k++) if (only === -2 || (list[k] & 255) === only) out.push(moveObj(pos, list[k]));
        return out;
      },
      legal: function (m) { return !!findMove(pos, m); },
      move: function (m) {
        var x = findMove(pos, m);
        if (!x) return null;
        var o = moveObj(pos, x);
        pos.make(x); hist.push(o);
        return o;
      },
      undo: function () { if (!hist.length) return null; pos.unmake(); return hist.pop(); },
      history: function () { return hist.slice(); },
      lastMove: function () { return hist.length ? hist[hist.length - 1] : null; },
      ply: function () { return hist.length; },
      halfmove: function () { return pos.half; },
      moveNumber: function () { return pos.full; },
      inCheck: function () { return pos.inCheck(); },
      kingSquare: function (c) { return sqName(pos.k[c === 'b' ? 1 : 0]); },
      attacked: function (sq, by) { var s = sqIndex(sq); return s >= 0 && pos.attacked(s, by === 'b' ? 1 : 0); },
      status: status,
      repetitions: function () { return pos.reps(); },
      material: function () {
        var c = pos.cnt;
        return { w: { r: c[R], n: c[N], c: c[C], a: c[A], b: c[B], p: c[P] }, b: { r: c[R | 8], n: c[N | 8], c: c[C | 8], a: c[A | 8], b: c[B | 8], p: c[P | 8] } };
      },
      clone: function () {
        var h = game(start), cp = h.core;
        for (var k = 0; k < hist.length; k++) cp.make(findMove(cp, hist[k].uci));
        h._adopt(hist);
        return h;
      },
      _adopt: function (hs) { hist = hs.map(function (o) { var c = {}; for (var key in o) c[key] = o[key]; return c; }); },
      pgn: function (headers) {
        var st = status(), res = st.result || '*', h = { Game: 'Chinese Chess', Event: '?', Site: '?', Date: '????.??.??', Round: '?', Red: '?', Black: '?', Result: res }, key, out = [];
        headers = headers || {};
        for (key in headers) if (Object.prototype.hasOwnProperty.call(headers, key) && headers[key] != null) h[key] = String(headers[key]);
        if (start !== START) h.FEN = start;
        var order = ['Game', 'Event', 'Site', 'Date', 'Round', 'Red', 'Black', 'Result'];
        if (start !== START) order.push('FEN');
        for (key in h) if (order.indexOf(key) < 0) order.push(key);
        order.forEach(function (k2) { out.push('[' + k2 + ' "' + String(h[k2]).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"]'); });
        var sp = start.split(' '), num = +sp[5] || 1, black = sp[1] === 'b', toks = [];
        hist.forEach(function (o, k) {
          if (!black) toks.push(num + '.');
          else if (k === 0) toks.push(num + '...');
          toks.push(o.zh);
          if (black) num++;
          black = !black;
        });
        toks.push(h.Result);
        var lines = [], cur = '';
        toks.forEach(function (t) { if (!cur) cur = t; else if (cur.length + 1 + t.length > 80) { lines.push(cur); cur = t; } else cur += ' ' + t; });
        if (cur) lines.push(cur);
        return out.join('\n') + '\n\n' + lines.join('\n') + '\n';
      }
    };
    return g;
  }

  function perft(fen, depth) { var p = new Pos().load(fen == null ? START : fen); p._sp = 0; return depth <= 0 ? 1 : p.perft(depth); }
  function validate(fen) { try { new Pos().load(fen); return { ok: true, error: null }; } catch (e) { return { ok: false, error: e.message }; } }

  var core = {
    Pos: Pos, START: START, K: K, A: A, B: B, N: N, R: R, C: C, P: P, OFF: OFF, LIMIT: LIMIT, TY: TY, NM: NM,
    ORTH: ORTH, DIAG: DIAG, NTO: NTO, NLEG: NLEG, HX1: HX1, HX2: HX2,
    FILE: FILE, RANK: RANK, INB: INB, SQS: SQS, PAL: PAL, HOME: HOME, ADV: ADV, ELE: ELE,
    sqOf: sqOf, sqName: sqName, sqIndex: sqIndex, uciOf: uciOf, legalMoves: legalMoves, hasLegal: hasLegal,
    zhOf: zhOf, normZh: normZh, moveObj: moveObj, findMove: findMove
  };
  var API = { START: START, NAMES: NAMES, RULES: RULES, game: game, perft: perft, validate: validate, core: core };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else G.XQEngine = API;
})(typeof self !== 'undefined' ? self : this);
