/* 餘溫桌遊俱樂部 · 西洋棋 —— 規則引擎（os/chess-engine.js）
 *
 * 純規則，不碰畫面：瀏覽器／Worker 是 self.CCEngine，node 用 require（tools/chess-test/run.js）。全部自己寫，沒有抄任何引擎。
 *
 * 核心（CCEngine.core，AI 也用同一個，規則只寫一次）
 *   0x88 棋盤：Int8Array(128)，格子＝橫列×16＋直行（a1＝0、h8＝119），(sq & 0x88) ≠ 0 就是出界。
 *   棋子碼＝種類（1 兵 2 馬 3 象 4 車 5 后 6 王）＋顏色×8（白 0、黑 8）；顏色 = 碼 >> 3。
 *   著法是整數：from | to<<7 | 升變種類<<14 | 被吃棋子碼<<17 | 旗標<<21（1 吃過路兵、2 易位、4 兵走兩步）。
 *   make/unmake 用堆疊還原；Zobrist 雜湊是兩個 32 位元整數（lo 當索引、hi 當驗證），鍵由自己的 xorshift 種子產生。
 *   吃過路兵格：只有對方真的有兵在旁邊時才記（FEN 輸出、雜湊、重複局面都用這個）；讀 FEN 時也照這個規則整理。
 *
 * 物件 API
 *   START、game(fen?) → g（FEN 不合法會丟出中文錯誤）
 *   g.fen() turn() get(sq) pieces() moves({square}) move(san｜uci｜{from,to,promotion}) undo() history() startFen()
 *   g.inCheck() kingSquare(c) attacked(sq, c) status() repetitions() pgn(headers) clone() material()
 *   額外：g.ply()、g.halfmove()、g.moveNumber()、g.lastMove()、g.legal(uci)（只檢查不走）
 *   Move = { from, to, color, piece, captured?, promotion?, flags, san, uci, check, mate, rookFrom?, rookTo?, epCapture? }
 *     flags 跟 chess.js 同一套字母：c 吃子、e 吃過路兵（只有 e，不另加 c；captured 一定有）、k／q 王翼／后翼易位、p 升變、b 兵走兩步。
 *   和棋自動判定：三次重複（同局面、同一方走、同易位權、同可吃過路兵格）、五十步（半步鐘 ≥ 100）、子力不足。
 *   和棋之後 move() 仍然接受合法著法（畫面看 status().over 決定要不要停）。
 *   perft(fen, depth)、validate(fen) → { ok, error }
 */
/* global self */
(function (G) {
  'use strict';
  var START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  var P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
  var F_EP = 1, F_CASTLE = 2, F_DOUBLE = 4;
  var TY = ' pnbrqk', FILES = 'abcdefgh';
  var N_OFF = [33, 31, 18, 14, -33, -31, -18, -14], K_OFF = [1, -1, 16, -16, 15, 17, -15, -17];
  var B_OFF = [15, 17, -15, -17], R_OFF = [1, -1, 16, -16];
  var i;

  // 易位權位元：1 白王翼、2 白后翼、4 黑王翼、8 黑后翼；棋子離開／被吃在這些格子就失去對應的權利
  var CM = new Int8Array(128);
  for (i = 0; i < 128; i++) CM[i] = 15;
  CM[0] = 13; CM[7] = 14; CM[4] = 12; CM[112] = 7; CM[119] = 11; CM[116] = 3;

  // Zobrist 鍵：自己的 xorshift32，固定種子 → 每次載入都一樣
  var zs = 0x1F2E3D4C | 0;
  function zr() { zs ^= zs << 13; zs ^= zs >>> 17; zs ^= zs << 5; return zs | 0; }
  var ZL = new Int32Array(16 * 128), ZH = new Int32Array(16 * 128);
  for (i = 0; i < 16 * 128; i++) { ZL[i] = zr(); ZH[i] = zr(); }
  var ZSL = zr(), ZSH = zr();
  var ZCL = new Int32Array(16), ZCH = new Int32Array(16), cbL = [zr(), zr(), zr(), zr()], cbH = [zr(), zr(), zr(), zr()];
  for (i = 0; i < 16; i++) for (var j = 0; j < 4; j++) if (i & (1 << j)) { ZCL[i] ^= cbL[j]; ZCH[i] ^= cbH[j]; }
  var ZEL = new Int32Array(8), ZEH = new Int32Array(8);
  for (i = 0; i < 8; i++) { ZEL[i] = zr(); ZEH[i] = zr(); }

  function sqName(s) { return FILES.charAt(s & 7) + ((s >> 4) + 1); }
  function sqIndex(a) { return (typeof a === 'string' && /^[a-h][1-8]$/.test(a)) ? (a.charCodeAt(1) - 49) * 16 + (a.charCodeAt(0) - 97) : -1; }
  function uciOf(m) { var pr = (m >> 14) & 7; return sqName(m & 127) + sqName((m >> 7) & 127) + (pr ? TY.charAt(pr) : ''); }

  // ── 局面 ──
  function Pos() {
    this.b = new Int8Array(128);
    this.k = new Int32Array(2);
    this.cnt = new Int8Array(16);
    this.side = 0; this.castle = 0; this.ep = -1; this.half = 0; this.full = 1;
    this.lo = 0; this.hi = 0; this.ply = 0; this._sp = 0;
    this.alloc(512);
  }
  var PP = Pos.prototype;
  PP.alloc = function (n) {
    var o = this.uMove;
    var um = new Int32Array(n), uc = new Int8Array(n), ue = new Int16Array(n), uh = new Int32Array(n), hl = new Int32Array(n + 1), hh = new Int32Array(n + 1);
    if (o) { um.set(this.uMove); uc.set(this.uCas); ue.set(this.uEp); uh.set(this.uHalf); hl.set(this.hLo); hh.set(this.hHi); }
    this.uMove = um; this.uCas = uc; this.uEp = ue; this.uHalf = uh; this.hLo = hl; this.hHi = hh;
  };
  PP.epOk = function (ep, side) { // side＝輪到誰；旁邊有沒有它的兵可以吃過路兵
    var b = this.b, p = side ? 9 : 1, a = side ? ep + 15 : ep - 15, c = side ? ep + 17 : ep - 17;
    return (!(a & 0x88) && b[a] === p) || (!(c & 0x88) && b[c] === p);
  };
  PP.rehash = function () {
    var lo = 0, hi = 0, b = this.b;
    for (var s = 0; s < 128; s++) { if (s & 8) { s += 7; continue; } if (b[s]) { lo ^= ZL[b[s] * 128 + s]; hi ^= ZH[b[s] * 128 + s]; } }
    if (this.side) { lo ^= ZSL; hi ^= ZSH; }
    lo ^= ZCL[this.castle]; hi ^= ZCH[this.castle];
    if (this.ep >= 0) { lo ^= ZEL[this.ep & 7]; hi ^= ZEH[this.ep & 7]; }
    this.lo = lo; this.hi = hi;
  };
  PP.load = function (fen) {
    if (typeof fen !== 'string') throw new Error('FEN 必須是字串');
    var f = fen.trim().split(/\s+/);
    if (f.length < 4 || f.length > 6) throw new Error('FEN 欄位數不對（應為 4～6 欄）');
    var rows = f[0].split('/');
    if (rows.length !== 8) throw new Error('FEN 棋盤要有 8 橫列');
    var b = this.b, kings = [0, 0], cnt = this.cnt, r, x, ch;
    b.fill(0); cnt.fill(0);
    for (r = 0; r < 8; r++) {
      var row = rows[7 - r], file = 0;
      for (x = 0; x < row.length; x++) {
        ch = row.charAt(x);
        if (ch >= '1' && ch <= '8') { file += +ch; continue; }
        var t = 'pnbrqk'.indexOf(ch.toLowerCase());
        if (t < 0) throw new Error('FEN 有無法辨識的棋子：' + ch);
        if (file > 7) throw new Error('FEN 第 ' + (8 - r) + ' 橫列超過 8 格');
        t += 1;
        var c = ch === ch.toLowerCase() ? 1 : 0, pc = t | (c << 3);
        if (t === P && (r === 0 || r === 7)) throw new Error('兵不能在第 1 或第 8 橫列');
        b[r * 16 + file] = pc; cnt[pc]++;
        if (t === K) { kings[c]++; this.k[c] = r * 16 + file; }
        file++;
      }
      if (file !== 8) throw new Error('FEN 第 ' + (8 - r) + ' 橫列不是剛好 8 格');
    }
    if (kings[0] !== 1 || kings[1] !== 1) throw new Error('雙方都要剛好一個王');
    for (x = 0; x < 2; x++) {
      var tot = 0, o = x << 3;
      for (r = 1; r <= 6; r++) tot += cnt[r | o];
      if (tot > 16 || cnt[P | o] > 8) throw new Error((x ? '黑' : '白') + '方棋子太多');
    }
    if (f[1] !== 'w' && f[1] !== 'b') throw new Error('FEN 輪到誰只能是 w 或 b');
    this.side = f[1] === 'w' ? 0 : 1;
    if (!/^(-|K?Q?k?q?)$/.test(f[2]) || f[2] === '') throw new Error('FEN 易位權格式不對：' + f[2]);
    var cs = 0;
    if (f[2].indexOf('K') >= 0 && b[4] === 6 && b[7] === 4) cs |= 1;
    if (f[2].indexOf('Q') >= 0 && b[4] === 6 && b[0] === 4) cs |= 2;
    if (f[2].indexOf('k') >= 0 && b[116] === 14 && b[119] === 12) cs |= 4;
    if (f[2].indexOf('q') >= 0 && b[116] === 14 && b[112] === 12) cs |= 8;
    this.castle = cs;
    this.ep = -1;
    if (f[3] !== '-') {
      if (!/^[a-h][36]$/.test(f[3])) throw new Error('FEN 吃過路兵格格式不對：' + f[3]);
      var e = sqIndex(f[3]);
      if ((e >> 4) !== (this.side ? 2 : 5)) throw new Error('FEN 吃過路兵格跟輪到的一方對不上');
      var pawn = this.side ? e + 16 : e - 16;
      if (b[pawn] === (this.side ? 1 : 9) && !b[e] && this.epOk(e, this.side)) this.ep = e;
    }
    var h = f.length > 4 ? f[4] : '0', fm = f.length > 5 ? f[5] : '1';
    if (!/^\d+$/.test(h) || !/^\d+$/.test(fm)) throw new Error('FEN 步數必須是非負整數');
    this.half = Math.min(9999, +h); this.full = Math.max(1, Math.min(99999, +fm));
    if (this.attacked(this.k[this.side ^ 1], this.side)) throw new Error('不該走的一方正被將軍，局面不合法');
    this.ply = 0;
    this.rehash();
    this.hLo[0] = this.lo; this.hHi[0] = this.hi;
    return this;
  };
  PP.fen = function () {
    var b = this.b, s = '', r, f, e, pc;
    for (r = 7; r >= 0; r--) {
      e = 0;
      for (f = 0; f < 8; f++) {
        pc = b[r * 16 + f];
        if (!pc) { e++; continue; }
        if (e) { s += e; e = 0; }
        var ch = TY.charAt(pc & 7);
        s += pc & 8 ? ch : ch.toUpperCase();
      }
      if (e) s += e;
      if (r) s += '/';
    }
    var c = this.castle, cs = (c & 1 ? 'K' : '') + (c & 2 ? 'Q' : '') + (c & 4 ? 'k' : '') + (c & 8 ? 'q' : '');
    return s + ' ' + (this.side ? 'b' : 'w') + ' ' + (cs || '-') + ' ' + (this.ep >= 0 ? sqName(this.ep) : '-') + ' ' + this.half + ' ' + this.full;
  };
  // sq 有沒有被 by 方攻擊
  PP.attacked = function (sq, by) {
    var b = this.b, s, d, x, j;
    if (by === 0) {
      s = sq - 15; if (!(s & 0x88) && b[s] === 1) return true;
      s = sq - 17; if (!(s & 0x88) && b[s] === 1) return true;
    } else {
      s = sq + 15; if (!(s & 0x88) && b[s] === 9) return true;
      s = sq + 17; if (!(s & 0x88) && b[s] === 9) return true;
    }
    var o = by << 3, kn = N | o, kg = K | o, bi = B | o, ro = R | o, qu = Q | o;
    for (j = 0; j < 8; j++) { s = sq + N_OFF[j]; if (!(s & 0x88) && b[s] === kn) return true; }
    for (j = 0; j < 8; j++) { s = sq + K_OFF[j]; if (!(s & 0x88) && b[s] === kg) return true; }
    for (j = 0; j < 4; j++) {
      d = B_OFF[j]; s = sq + d;
      while (!(s & 0x88)) { x = b[s]; if (x) { if (x === bi || x === qu) return true; break; } s += d; }
    }
    for (j = 0; j < 4; j++) {
      d = R_OFF[j]; s = sq + d;
      while (!(s & 0x88)) { x = b[s]; if (x) { if (x === ro || x === qu) return true; break; } s += d; }
    }
    return false;
  };
  PP.inCheck = function () { return this.attacked(this.k[this.side], this.side ^ 1); };
  PP.illegal = function () { return this.attacked(this.k[this.side ^ 1], this.side); }; // 剛走完：自己的王是不是暴露了

  // 產生偽合法著法到 out[n..]，回傳新的 n。caps＝只要吃子與升后（靜態搜尋用）
  PP.gen = function (out, n, caps) {
    var b = this.b, us = this.side, them = us ^ 1, sq, pc, t, s, d, x, j, offs, slide;
    for (sq = 0; sq < 128; sq++) {
      if (sq & 8) { sq += 7; continue; }
      pc = b[sq];
      if (!pc || (pc >> 3) !== us) continue;
      t = pc & 7;
      if (t === P) {
        var fwd = us ? -16 : 16, r = sq >> 4, promo = r === (us ? 1 : 6);
        s = sq + fwd;
        if (!b[s]) {
          if (promo) {
            out[n++] = sq | (s << 7) | (Q << 14);
            if (!caps) { out[n++] = sq | (s << 7) | (R << 14); out[n++] = sq | (s << 7) | (B << 14); out[n++] = sq | (s << 7) | (N << 14); }
          } else if (!caps) {
            out[n++] = sq | (s << 7);
            if (r === (us ? 6 : 1) && !b[s + fwd]) out[n++] = sq | ((s + fwd) << 7) | (F_DOUBLE << 21);
          }
        }
        for (j = -1; j <= 1; j += 2) {
          s = sq + fwd + j;
          if (s & 0x88) continue;
          x = b[s];
          if (x && (x >> 3) === them) {
            if (promo) {
              out[n++] = sq | (s << 7) | (Q << 14) | (x << 17);
              if (!caps) { out[n++] = sq | (s << 7) | (R << 14) | (x << 17); out[n++] = sq | (s << 7) | (B << 14) | (x << 17); out[n++] = sq | (s << 7) | (N << 14) | (x << 17); }
            } else out[n++] = sq | (s << 7) | (x << 17);
          } else if (s === this.ep) out[n++] = sq | (s << 7) | ((P | (them << 3)) << 17) | (F_EP << 21);
        }
        continue;
      }
      if (t === N || t === K) { offs = t === N ? N_OFF : K_OFF; slide = false; }
      else { offs = t === B ? B_OFF : t === R ? R_OFF : K_OFF; slide = true; }
      for (j = 0; j < offs.length; j++) {
        d = offs[j]; s = sq + d;
        while (!(s & 0x88)) {
          x = b[s];
          if (x) { if ((x >> 3) === them) out[n++] = sq | (s << 7) | (x << 17); break; }
          if (!caps) out[n++] = sq | (s << 7);
          if (!slide) break;
          s += d;
        }
      }
      if (t === K && !caps && this.castle) {
        var cr = this.castle, base = us ? 112 : 0;
        if ((cr & (us ? 4 : 1)) && !b[base + 5] && !b[base + 6] && !this.attacked(base + 4, them) && !this.attacked(base + 5, them)) out[n++] = (base + 4) | ((base + 6) << 7) | (F_CASTLE << 21);
        if ((cr & (us ? 8 : 2)) && !b[base + 3] && !b[base + 2] && !b[base + 1] && !this.attacked(base + 4, them) && !this.attacked(base + 3, them)) out[n++] = (base + 4) | ((base + 2) << 7) | (F_CASTLE << 21);
      }
    }
    return n;
  };

  PP.make = function (m) {
    var b = this.b, from = m & 127, to = (m >> 7) & 127, pr = (m >> 14) & 7, cap = (m >> 17) & 15, fl = m >>> 21;
    var us = this.side, pc = b[from], p = this.ply, lo = this.lo, hi = this.hi, x;
    if (p + 2 >= this.uMove.length) this.alloc(this.uMove.length * 2);
    this.uMove[p] = m; this.uCas[p] = this.castle; this.uEp[p] = this.ep; this.uHalf[p] = this.half;
    lo ^= ZSL; hi ^= ZSH;
    if (this.ep >= 0) { x = this.ep & 7; lo ^= ZEL[x]; hi ^= ZEH[x]; this.ep = -1; }
    x = pc * 128 + from; lo ^= ZL[x]; hi ^= ZH[x];
    if (cap) {
      var cs = fl & F_EP ? (us ? to + 16 : to - 16) : to;
      x = cap * 128 + cs; lo ^= ZL[x]; hi ^= ZH[x];
      b[cs] = 0; this.cnt[cap]--;
    }
    var np = pc;
    if (pr) { np = pr | (us << 3); this.cnt[pc]--; this.cnt[np]++; }
    b[from] = 0; b[to] = np;
    x = np * 128 + to; lo ^= ZL[x]; hi ^= ZH[x];
    if ((pc & 7) === K) {
      this.k[us] = to;
      if (fl & F_CASTLE) {
        var rf = to > from ? to + 1 : to - 2, rt = to > from ? to - 1 : to + 1, rk = b[rf];
        b[rf] = 0; b[rt] = rk;
        x = rk * 128 + rf; lo ^= ZL[x]; hi ^= ZH[x];
        x = rk * 128 + rt; lo ^= ZL[x]; hi ^= ZH[x];
      }
    }
    var oc = this.castle, nc = oc & CM[from] & CM[to];
    if (nc !== oc) { lo ^= ZCL[oc] ^ ZCL[nc]; hi ^= ZCH[oc] ^ ZCH[nc]; this.castle = nc; }
    this.half = ((pc & 7) === P || cap) ? 0 : this.half + 1;
    if (fl & F_DOUBLE) {
      var e = (from + to) >> 1, ep = us ? 1 : 9;
      if ((!((to - 1) & 0x88) && b[to - 1] === ep) || (!((to + 1) & 0x88) && b[to + 1] === ep)) { this.ep = e; x = e & 7; lo ^= ZEL[x]; hi ^= ZEH[x]; }
    }
    if (us) this.full++;
    this.side = us ^ 1; this.lo = lo; this.hi = hi; this.ply = p + 1;
    this.hLo[p + 1] = lo; this.hHi[p + 1] = hi;
  };
  PP.unmake = function () {
    var p = --this.ply, m = this.uMove[p], b = this.b;
    var from = m & 127, to = (m >> 7) & 127, pr = (m >> 14) & 7, cap = (m >> 17) & 15, fl = m >>> 21;
    var us = this.side ^ 1, np = b[to], pc = pr ? (P | (us << 3)) : np;
    this.side = us;
    if (pr) { this.cnt[np]--; this.cnt[pc]++; }
    b[from] = pc; b[to] = 0;
    if (cap) { b[fl & F_EP ? (us ? to + 16 : to - 16) : to] = cap; this.cnt[cap]++; }
    if ((pc & 7) === K) {
      this.k[us] = from;
      if (fl & F_CASTLE) {
        var rf = to > from ? to + 1 : to - 2, rt = to > from ? to - 1 : to + 1;
        b[rf] = b[rt]; b[rt] = 0;
      }
    }
    this.castle = this.uCas[p]; this.ep = this.uEp[p]; this.half = this.uHalf[p];
    if (us) this.full--;
    this.lo = this.hLo[p]; this.hi = this.hHi[p];
  };
  // 空著（AI 的 null-move 剪枝用）：半步鐘歸零，重複局面就不會跨過它比對
  PP.makeNull = function () {
    var p = this.ply;
    if (p + 2 >= this.uMove.length) this.alloc(this.uMove.length * 2);
    this.uMove[p] = 0; this.uCas[p] = this.castle; this.uEp[p] = this.ep; this.uHalf[p] = this.half;
    var lo = this.lo ^ ZSL, hi = this.hi ^ ZSH;
    if (this.ep >= 0) { lo ^= ZEL[this.ep & 7]; hi ^= ZEH[this.ep & 7]; this.ep = -1; }
    this.half = 0; this.side ^= 1; this.lo = lo; this.hi = hi; this.ply = p + 1;
    this.hLo[p + 1] = lo; this.hHi[p + 1] = hi;
  };
  PP.unmakeNull = function () {
    var p = --this.ply;
    this.side ^= 1; this.ep = this.uEp[p]; this.half = this.uHalf[p];
    this.lo = this.hLo[p]; this.hi = this.hHi[p];
  };

  // 目前局面在可回溯範圍內出現過幾次（含現在）
  PP.reps = function () {
    var n = 1, lo = this.lo, hi = this.hi, stop = Math.max(0, this.ply - this.half);
    for (var k = this.ply - 2; k >= stop; k -= 2) if (this.hLo[k] === lo && this.hHi[k] === hi) n++;
    return n;
  };
  // 子力不足：沒有兵／車／后，且（只剩一個輕子以下，或全部輕子都是同色格的象）
  PP.insufficient = function () {
    var c = this.cnt;
    if (c[1] || c[9] || c[4] || c[12] || c[5] || c[13]) return false;
    var minors = c[2] + c[3] + c[10] + c[11];
    if (minors <= 1) return true;
    if (c[2] || c[10]) return false;
    var col = -1, b = this.b;
    for (var s = 0; s < 128; s++) {
      if (s & 8) { s += 7; continue; }
      if ((b[s] & 7) === B) { var sc = ((s >> 4) + s) & 1; if (col < 0) col = sc; else if (col !== sc) return false; }
    }
    return true;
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
  // SAN 主體（不含 +／#）；list＝同一局面的全部合法著法（判斷要不要寫出發直行／橫列）
  function sanBase(pos, m, list) {
    var from = m & 127, to = (m >> 7) & 127, pr = (m >> 14) & 7, cap = (m >> 17) & 15, fl = m >>> 21;
    var pc = pos.b[from], t = pc & 7;
    if (fl & F_CASTLE) return (to & 7) === 6 ? 'O-O' : 'O-O-O';
    if (t === P) return (cap ? FILES.charAt(from & 7) + 'x' : '') + sqName(to) + (pr ? '=' + TY.charAt(pr).toUpperCase() : '');
    var amb = false, sf = false, sr = false;
    for (var k = 0; k < list.length; k++) {
      var o = list[k], of = o & 127;
      if (of !== from && ((o >> 7) & 127) === to && pos.b[of] === pc) {
        amb = true;
        if ((of & 7) === (from & 7)) sf = true;
        if ((of >> 4) === (from >> 4)) sr = true;
      }
    }
    var dis = !amb ? '' : !sf ? FILES.charAt(from & 7) : !sr ? String((from >> 4) + 1) : sqName(from);
    return TY.charAt(t).toUpperCase() + dis + (cap ? 'x' : '') + sqName(to);
  }
  function moveObj(pos, m, list) {
    var from = m & 127, to = (m >> 7) & 127, pr = (m >> 14) & 7, cap = (m >> 17) & 15, fl = m >>> 21;
    var pc = pos.b[from], o = { from: sqName(from), to: sqName(to), color: pos.side ? 'b' : 'w', piece: TY.charAt(pc & 7), flags: '', san: '', uci: uciOf(m), check: false, mate: false };
    var flags = '';
    if (fl & F_EP) flags += 'e'; else if (cap) flags += 'c';
    if (pr) flags += 'p';
    if (fl & F_CASTLE) flags += (to & 7) === 6 ? 'k' : 'q';
    if (fl & F_DOUBLE) flags += 'b';
    o.flags = flags;
    if (cap) o.captured = TY.charAt(cap & 7);
    if (pr) o.promotion = TY.charAt(pr);
    if (fl & F_CASTLE) { var ks = to > from; o.rookFrom = sqName(ks ? to + 1 : to - 2); o.rookTo = sqName(ks ? to - 1 : to + 1); }
    if (fl & F_EP) o.epCapture = sqName(pos.side ? to + 16 : to - 16);
    var san = sanBase(pos, m, list || legalMoves(pos));
    pos.make(m);
    if (pos.inCheck()) { o.check = true; o.mate = !hasLegal(pos); }
    pos.unmake();
    o.san = san + (o.mate ? '#' : o.check ? '+' : '');
    return o;
  }
  // 解析 SAN／UCI／{from,to,promotion} → 合法的整數著法，找不到回 0
  function findMove(pos, m, list) {
    list = list || legalMoves(pos);
    var k, x, from, to, pr;
    if (m && typeof m === 'object') {
      from = sqIndex(m.from); to = sqIndex(m.to);
      if (from < 0 || to < 0) return 0;
      pr = m.promotion ? 'pnbrqk'.indexOf(String(m.promotion).toLowerCase()) + 1 : Q;
      var hit = 0;
      for (k = 0; k < list.length; k++) {
        x = list[k];
        if ((x & 127) !== from || ((x >> 7) & 127) !== to) continue;
        var xp = (x >> 14) & 7;
        if (!xp) return x;
        if (xp === pr) hit = x;
      }
      return hit;
    }
    if (typeof m !== 'string') return 0;
    var s = m.trim();
    if (/^[a-h][1-8][a-h][1-8][qrbnQRBN]?$/.test(s)) {
      from = sqIndex(s.slice(0, 2)); to = sqIndex(s.slice(2, 4)); pr = s.length > 4 ? 'pnbrqk'.indexOf(s.charAt(4).toLowerCase()) + 1 : 0;
      var qh = 0;
      for (k = 0; k < list.length; k++) {
        x = list[k];
        if ((x & 127) !== from || ((x >> 7) & 127) !== to) continue;
        if (((x >> 14) & 7) === pr) return x;
        if (!pr && ((x >> 14) & 7) === Q) qh = x; // 升變沒寫棋子 → 后
      }
      return qh;
    }
    s = s.replace(/[+#!?]+$/, '').replace(/0/g, 'O');
    if (s === 'O-O' || s === 'O-O-O') {
      var want = s === 'O-O' ? 6 : 2;
      for (k = 0; k < list.length; k++) { x = list[k]; if (((x >>> 21) & F_CASTLE) && (((x >> 7) & 127) & 7) === want) return x; }
      return 0;
    }
    var g = /^([NBRQK])?([a-h])?([1-8])?x?([a-h][1-8])(?:=?([NBRQnbrq]))?$/.exec(s);
    if (!g) return 0;
    var t = g[1] ? 'PNBRQK'.indexOf(g[1]) + 1 : P;
    to = sqIndex(g[4]); pr = g[5] ? 'pnbrqk'.indexOf(g[5].toLowerCase()) + 1 : 0;
    var found = 0, nf = 0;
    for (k = 0; k < list.length; k++) {
      x = list[k];
      var fr = x & 127, xpr = (x >> 14) & 7;
      if (((x >> 7) & 127) !== to || (pos.b[fr] & 7) !== t) continue;
      if (g[2] && (fr & 7) !== g[2].charCodeAt(0) - 97) continue;
      if (g[3] && (fr >> 4) !== g[3].charCodeAt(0) - 49) continue;
      if (xpr !== (xpr ? (pr || Q) : 0)) continue;
      if ((x >>> 21) & F_CASTLE) continue;
      found = x; nf++;
    }
    return nf === 1 ? found : 0;
  }

  // ── 物件 API ──
  function game(fen) {
    var pos = new Pos().load(fen == null ? START : fen);
    var start = pos.fen(), hist = [];
    function status() {
      var check = pos.inCheck();
      if (!hasLegal(pos)) return check ? { over: true, result: pos.side ? '1-0' : '0-1', reason: 'checkmate', check: true } : { over: true, result: '1/2-1/2', reason: 'stalemate', check: false };
      if (pos.insufficient()) return { over: true, result: '1/2-1/2', reason: 'insufficient', check: check };
      if (pos.half >= 100) return { over: true, result: '1/2-1/2', reason: 'fifty', check: check };
      if (pos.reps() >= 3) return { over: true, result: '1/2-1/2', reason: 'threefold', check: check };
      return { over: false, result: '*', reason: null, check: check };
    }
    var g = {
      core: pos,
      fen: function () { return pos.fen(); },
      turn: function () { return pos.side ? 'b' : 'w'; },
      startFen: function () { return start; },
      get: function (sq) { var s = sqIndex(sq), pc = s < 0 ? 0 : pos.b[s]; return pc ? { type: TY.charAt(pc & 7), color: pc & 8 ? 'b' : 'w' } : null; },
      pieces: function () {
        var out = [];
        for (var s = 0; s < 128; s++) { if (s & 8) { s += 7; continue; } var pc = pos.b[s]; if (pc) out.push({ sq: sqName(s), type: TY.charAt(pc & 7), color: pc & 8 ? 'b' : 'w' }); }
        return out;
      },
      moves: function (opts) {
        var list = legalMoves(pos), only = opts && opts.square ? sqIndex(opts.square) : -2, out = [];
        for (var k = 0; k < list.length; k++) if (only === -2 || (list[k] & 127) === only) out.push(moveObj(pos, list[k], list));
        return out;
      },
      legal: function (m) { return !!findMove(pos, m); },
      move: function (m) {
        var list = legalMoves(pos), x = findMove(pos, m, list);
        if (!x) return null;
        var o = moveObj(pos, x, list);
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
        return { w: { p: c[1], n: c[2], b: c[3], r: c[4], q: c[5] }, b: { p: c[9], n: c[10], b: c[11], r: c[12], q: c[13] } };
      },
      clone: function () {
        var h = game(start), cp = h.core;
        for (var k = 0; k < hist.length; k++) cp.make(findMove(cp, hist[k].uci));
        h._adopt(hist);
        return h;
      },
      _adopt: function (hs) { hist = hs.map(function (o) { var c = {}; for (var key in o) c[key] = o[key]; return c; }); },
      pgn: function (headers) {
        var st = status(), h = { Event: '?', Site: '?', Date: '????.??.??', Round: '?', White: '?', Black: '?', Result: st.result }, key, out = [];
        headers = headers || {};
        for (key in headers) if (Object.prototype.hasOwnProperty.call(headers, key) && headers[key] != null) h[key] = String(headers[key]);
        if (start !== START) { h.SetUp = '1'; h.FEN = start; }
        var order = ['Event', 'Site', 'Date', 'Round', 'White', 'Black', 'Result'];
        if (start !== START) order.push('SetUp', 'FEN');
        for (key in h) if (order.indexOf(key) < 0) order.push(key);
        order.forEach(function (k2) { out.push('[' + k2 + ' "' + String(h[k2]).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"]'); });
        var sp = start.split(' '), num = +sp[5] || 1, black = sp[1] === 'b', toks = [];
        hist.forEach(function (o, k) {
          if (!black) toks.push(num + '.');
          else if (k === 0) toks.push(num + '...');
          toks.push(o.san);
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
    Pos: Pos, START: START, P: P, N: N, B: B, R: R, Q: Q, K: K, F_EP: F_EP, F_CASTLE: F_CASTLE, F_DOUBLE: F_DOUBLE,
    N_OFF: N_OFF, K_OFF: K_OFF, B_OFF: B_OFF, R_OFF: R_OFF, TY: TY,
    sqName: sqName, sqIndex: sqIndex, uciOf: uciOf, legalMoves: legalMoves, hasLegal: hasLegal,
    sanBase: sanBase, moveObj: moveObj, findMove: findMove
  };
  var API = { START: START, game: game, perft: perft, validate: validate, core: core };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else G.CCEngine = API;
})(typeof self !== 'undefined' ? self : this);
