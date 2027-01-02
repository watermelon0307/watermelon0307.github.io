/* WARMTH 鍵盤 · 中文手寫辨識（離線，全部在這台裝置上算；筆跡不會送到任何地方）
   資料：data/hw.bin —— 每個字每一筆的中線（來源與授權見 docs/ime.md）。
   做法（兩段）
   1. 粗篩：把整個字的筆跡切成小段，依「位置（5×5 格）× 方向（8 向）」累計成 200 維的向量，和 9 千多個字的向量比餘弦相似度，
      留下最像的一百多個。這一段不看筆順、不看筆畫數，所以連筆、筆順不對也進得來。
   2. 點對點：把筆跡取成幾十個「位置＋走向」的點，和候選字的點互相找最近的（雙向），算平均距離。
      同樣不看筆順與筆畫數，但比粗篩細；連筆多出來的那一段只會被扣一點分。
   3. 逐筆對齊（動態規劃，只做前 40 名）：允許一筆連寫了範本的兩三筆（連筆）、一筆拆成兩筆、多一筆少一筆、筆的方向寫反；
      另外再做一次不管筆順的配對，兩者取好的那個。筆順亂到對不起來時這一項封頂，交給前兩項決定。
   最後的分數＝三項距離＋字頻（常用字稍微優先）＋繁／簡（輸出繁體時簡體專用字往後排）。
   用法：var rec = WarmthIMEHw.open(data); rec.recognize([[ [x,y], … ], …], { limit: 10, script: 'hant' }) → [{ c: '字', score }] */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WarmthIMEHw = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var G = 5, DIRS = 8, DIM = G * G * DIRS, N = 10;   // 格數、方向數、每筆重新取樣的點數
  var TOPK = 240, TOPDP = 40;                         // 進「點對點」比對的候選數；再進「逐筆對齊」的候選數
  var W_CH = 3.0, W_DP = 2.2, DP_CAP = 0.15, W_FREQ = 0.00028, W_SCRIPT = 0.1, PEN_MERGE = 0.012, PEN_SPLIT = 0.02, PEN_REV = 0.035, PEN_ORDER = 0.012;
  var CLOUD_STEP = 0.07, CLOUD_MAX = 96, CH_DIR = 0.02, CH_CAP = 0.3;

  /* ---------- 幾何 ---------- */
  function dist(x, y) { return Math.sqrt(x * x + y * y); }
  /* 把一個字的所有筆畫放進 0…1 的方框：一般的字拉成正方，很扁或很瘦的（一、丨）保留形狀 */
  function normalize(strokes) { return scaled(strokes); }
  function scaled(strokes, buffers) {
    /* 用「筆跡的重心與散佈程度」定位置和大小（不是用外框）：某一筆拖得特別長、或撇捺甩出去，整個字也不會跟著跑掉 */
    var W = 0, mx = 0, my = 0, xx = 0, yy = 0, i, j, s, cnt = 0, ax, ay, bx, by, L;
    for (i = 0; i < strokes.length; i++) for (s = strokes[i], j = 2; j < s.length; j += 2) {
      ax = s[j - 2]; ay = s[j - 1]; bx = s[j]; by = s[j + 1]; L = dist(bx - ax, by - ay); if (L <= 0) continue;
      W += L; mx += L * (ax + bx) / 2; my += L * (ay + by) / 2; xx += L * (ax * ax + ax * bx + bx * bx) / 3; yy += L * (ay * ay + ay * by + by * by) / 3;
    }
    if (W < 1e-9) { for (i = 0; i < strokes.length; i++) for (s = strokes[i], j = 0; j < s.length; j += 2) { mx += s[j]; my += s[j + 1]; cnt++; } mx /= cnt || 1; my /= cnt || 1; W = 0; }
    else { mx /= W; my /= W; }
    var sx = W ? Math.sqrt(Math.max(xx / W - mx * mx, 0)) : 0, sy = W ? Math.sqrt(Math.max(yy / W - my * my, 0)) : 0, big = Math.max(sx, sy, 1e-6), small = Math.min(sx, sy), r = small / big;
    /* 一般的字長寬各自拉到一樣大（每個人寫的寬窄差很多）；很扁或很瘦的（一、丨）保留形狀 */
    var u = r <= 0.15 ? 0 : r >= 0.5 ? 1 : (r - 0.15) / 0.35, t = r + (1 - r) * u * u * (3 - 2 * u);   // 目標長寬比：r≤0.15 照原樣，r≥0.5 拉成正方，中間平滑過渡
    var kBig = 1 / (4.4 * big), kSmall = small > 1e-9 ? t / (4.4 * small) : kBig;
    var kx = sx >= sy ? kBig : kSmall, ky = sx >= sy ? kSmall : kBig, out = [];
    for (i = 0; i < strokes.length; i++) {
      s = strokes[i];
      // 只重用內建字庫的座標，筆跡的陣列仍由這次輸入獨立持有。
      var row = buffers && (buffers[i] || (buffers[i] = []));
      var o = row && row[s.length];
      if (!o) { o = new Float32Array(s.length); if (row) row[s.length] = o; }
      for (j = 0; j < s.length; j += 2) { o[j] = 0.5 + (s[j] - mx) * kx; o[j + 1] = 0.5 + (s[j + 1] - my) * ky; }
      out.push(o);
    }
    return out;
  }
  function pathLen(s) { var L = 0; for (var j = 2; j < s.length; j += 2) L += dist(s[j] - s[j - 2], s[j + 1] - s[j - 1]); return L; }
  /* 沿著筆畫等距取 N 個點 */
  function resample(s, out, off) {
    var n = s.length >> 1, L = pathLen(s), i, k = 0;
    if (n < 2 || L < 1e-9) { for (i = 0; i < N; i++) { out[off + 2 * i] = s[0]; out[off + 2 * i + 1] = s[1]; } return 0; }
    var step = L / (N - 1), acc = 0, seg = 1, px = s[0], py = s[1];
    out[off] = px; out[off + 1] = py; k = 1;
    while (k < N - 1 && seg < n) {
      var qx = s[2 * seg], qy = s[2 * seg + 1], d = dist(qx - px, qy - py);
      if (acc + d >= step && d > 0) { var f = (step - acc) / d; px += (qx - px) * f; py += (qy - py) * f; out[off + 2 * k] = px; out[off + 2 * k + 1] = py; k++; acc = 0; }
      else { acc += d; px = qx; py = qy; seg++; }
    }
    for (; k < N; k++) { out[off + 2 * k] = s[2 * n - 2]; out[off + 2 * k + 1] = s[2 * n - 1]; }
    return L;
  }
  /* 粗篩用的向量 */
  function feature(strokes, out) {
    var f = new Float32Array(DIM), i, j, s;
    for (i = 0; i < strokes.length; i++) {
      s = strokes[i];
      if (s.length < 4) continue;
      for (j = 2; j < s.length; j += 2) {
        var ax = s[j - 2], ay = s[j - 1], dx = s[j] - ax, dy = s[j + 1] - ay, len = dist(dx, dy);
        if (len < 1e-5) continue;
        var a = Math.atan2(dy, dx) / (Math.PI * 2) * DIRS; if (a < 0) a += DIRS;
        var d0 = Math.floor(a) % DIRS, d1 = (d0 + 1) % DIRS, fd = a - Math.floor(a);
        var pieces = Math.max(1, Math.ceil(len / 0.05)), pl = len / pieces;
        for (var p = 0; p < pieces; p++) {
          var t = (p + 0.5) / pieces, gx = (ax + dx * t) * G - 0.5, gy = (ay + dy * t) * G - 0.5;
          var ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy;
          for (var c = 0; c < 4; c++) {
            var cx = ix + (c & 1), cy = iy + (c >> 1), wgt = ((c & 1) ? fx : 1 - fx) * ((c >> 1) ? fy : 1 - fy) * pl;
            if (cx < 0) cx = 0; else if (cx >= G) cx = G - 1;
            if (cy < 0) cy = 0; else if (cy >= G) cy = G - 1;
            var base = (cy * G + cx) * DIRS;
            f[base + d0] += wgt * (1 - fd); f[base + d1] += wgt * fd;
          }
        }
      }
    }
    var norm = 0;
    for (i = 0; i < DIM; i++) { f[i] = Math.sqrt(f[i]); norm += f[i] * f[i]; }
    norm = Math.sqrt(norm) || 1;
    for (i = 0; i < DIM; i++) out[i] = Math.min(255, Math.round(f[i] / norm * 255));
    return out;
  }
  /* 點對點比對用：沿著筆畫每隔一小段取一個點，記位置與走向 → [x, y, tx, ty, …] */
  function cloud(strokes, work) {
    var total = 0, i, j, s, at = 0;
    var lengths = work ? work.lengths : new Float64Array(strokes.length);
    for (i = 0; i < strokes.length; i++) {
      lengths[i] = pathLen(strokes[i]);
      total += lengths[i];
    }
    // 取樣間距限制總長度，每一筆再預留頭尾各一點和一格取整誤差。
    var step = Math.max(CLOUD_STEP, total / CLOUD_MAX);
    var out = work ? work.out : new Float32Array(4 * (CLOUD_MAX + strokes.length * 2 + 1));
    for (i = 0; i < strokes.length; i++) {
      s = strokes[i];
      if (s.length < 4 || lengths[i] < 1e-6) {
        out[at++] = s[0]; out[at++] = s[1]; out[at++] = 0; out[at++] = 0;
        continue;
      }
      var acc = step / 2;   // 第一個點放在離起點半步的地方
      for (j = 2; j < s.length; j += 2) {
        var ax = s[j - 2], ay = s[j - 1], dx = s[j] - ax, dy = s[j + 1] - ay, len = dist(dx, dy);
        if (len < 1e-6) continue;
        var ux = dx / len, uy = dy / len, pos = step - acc;
        while (pos <= len) {
          out[at++] = ax + ux * pos; out[at++] = ay + uy * pos;
          out[at++] = ux; out[at++] = uy; pos += step;
        }
        acc = len - (pos - step);
      }
      if (at === 0 || acc > step * 0.6) {
        out[at++] = s[s.length - 2]; out[at++] = s[s.length - 1];
        out[at++] = 0; out[at++] = 0;
      }
    }
    return work ? out.slice(0, at) : out.subarray(0, at);
  }
  /* 兩組點互相找最近的：平均距離（雙向） */
  function chamfer(a, b, minB) {
    var na = a.length >> 2, nb = b.length >> 2, i, j, sum = 0;
    minB.fill(1e9, 0, nb);
    // 一次用四個筆跡點共讀同一個範本點，把範本的最近距離更新一次。
    // 最後依原有順序累加，剩下的 0 至 3 個點逐一處理。
    for (i = 0; i + 3 < na; i += 4) {
      var x0 = a[i * 4 + 0], y0 = a[i * 4 + 1], u0 = a[i * 4 + 2], v0 = a[i * 4 + 3], best0 = 1e9;
      var x1 = a[i * 4 + 4], y1 = a[i * 4 + 5], u1 = a[i * 4 + 6], v1 = a[i * 4 + 7], best1 = 1e9;
      var x2 = a[i * 4 + 8], y2 = a[i * 4 + 9], u2 = a[i * 4 + 10], v2 = a[i * 4 + 11], best2 = 1e9;
      var x3 = a[i * 4 + 12], y3 = a[i * 4 + 13], u3 = a[i * 4 + 14], v3 = a[i * 4 + 15], best3 = 1e9;
      for (j = 0; j < nb; j++) {
        var o = 4 * j, x = b[o], y = b[o + 1], tx = b[o + 2], ty = b[o + 3], d = minB[j];
        var dx0 = x0 - x, dy0 = y0 - y, c0 = dx0 * dx0 + dy0 * dy0 + CH_DIR * (1 - u0 * tx - v0 * ty);
        best0 = Math.min(c0, best0);
        var dx1 = x1 - x, dy1 = y1 - y, c1 = dx1 * dx1 + dy1 * dy1 + CH_DIR * (1 - u1 * tx - v1 * ty);
        best1 = Math.min(c1, best1);
        var dx2 = x2 - x, dy2 = y2 - y, c2 = dx2 * dx2 + dy2 * dy2 + CH_DIR * (1 - u2 * tx - v2 * ty);
        best2 = Math.min(c2, best2);
        var dx3 = x3 - x, dy3 = y3 - y, c3 = dx3 * dx3 + dy3 * dy3 + CH_DIR * (1 - u3 * tx - v3 * ty);
        best3 = Math.min(c3, best3);
        minB[j] = Math.min(d, c0, c1, c2, c3);
      }
      best0 = Math.sqrt(best0); sum += best0 < CH_CAP ? best0 : CH_CAP;
      best1 = Math.sqrt(best1); sum += best1 < CH_CAP ? best1 : CH_CAP;
      best2 = Math.sqrt(best2); sum += best2 < CH_CAP ? best2 : CH_CAP;
      best3 = Math.sqrt(best3); sum += best3 < CH_CAP ? best3 : CH_CAP;
    }
    for (; i < na; i++) {
      var x = a[i * 4], y = a[i * 4 + 1], tx = a[i * 4 + 2], ty = a[i * 4 + 3], best = 1e9;
      for (j = 0; j < nb; j++) {
        var o = j * 4, ex = x - b[o], ey = y - b[o + 1], c = ex * ex + ey * ey + CH_DIR * (1 - tx * b[o + 2] - ty * b[o + 3]);
        if (c < best) best = c;
        if (c < minB[j]) minB[j] = c;
      }
      best = Math.sqrt(best); sum += best < CH_CAP ? best : CH_CAP;
    }
    var sumB = 0;
    for (j = 0; j < nb; j++) { var v = Math.sqrt(minB[j]); sumB += v < CH_CAP ? v : CH_CAP; }
    return (sum / na + sumB / nb) / 2;
  }
  // Optional offline SIMD, built from tools/ime/cloud-pairs.wat.
  // Run tools/ime/build-cloud.mjs to check or regenerate the bytes.
  // Keep this in hw.js so an offline worker needs no new request.
  var kernel;
  function pairKernel(a) {
    if (!a || !a.length || a.length > 4096 || kernel === null || (kernel && kernel.busy)) return null;
    if (!kernel) {
      try {
        var binary = atob('AGFzbQEAAAABFANgAnx8AXxgAX8Be2AEf398fAF8AwQDAAECBQQBAQEBBxUCBm1lbW9yeQIACGRpc3RhbmNlAAIKxQMDEwEBfCABnyECIAIgACACIABjGwsKACAAKgIAu/0UC6MDAwV/CXsDfCAAQQFrQf8HSyABQQFrQf8HS3IEQAALIABBBXQhBANAIAX9DAAAAABlzc1BAAAAAGXNzUH9CwSAgAMgBUEQaiEFIAVBAnQgBEkNAAsDQEGAgAIgBkEEdGohByAHEAEhCSAHQQRqEAEhCiAHQQhqEAEhCyAHQQxqEAEhDP0MAAAAAGXNzUEAAAAAZc3NQSERQQAhBQNAIAX9AAQAIAn98QEhDSAF/QAEECAK/fEBIQ79DAAAAAAAAPA/AAAAAAAA8D8gBf0ABCAgC/3yAf3xASAF/QAEMCAM/fIB/fEBIQ8gDSAN/fIBIA4gDv3yAf3wASAC/RQgD/3yAf3wASEQIBEgEP32ASERIAVBAnYhCCAIIAj9AASAgAMgEP32Af0LBICAAyAFQcAAaiEFIAUgBEkNAAsgEf0hACAR/SEBpCESIBQgAyAStrsQAKAhFCAGQQFqIQYgBiABSQ0AC0EAIQUDQCATIAMgBUEDdCsDgIADEACgIRMgBUEBaiEFIAUgAEkNAAtEAAAAAAAA4D8gEyAAuKMgFCABuKOgogs=');
        var bytes = Uint8Array.from(binary, function (s) { return s.charCodeAt(0); });
        var api = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
        kernel = {
          memory: new Uint8Array(api.memory.buffer),
          input: new Float64Array(api.memory.buffer, 0, 4096),
          template: new Float32Array(api.memory.buffer, 32768, 4096),
          distance: api.distance, busy: false
        };
      } catch (e) {
        // Older WebViews and restrictive CSPs use the same JS scorer.
        kernel = null;
        return null;
      }
    }
    // Only finite points have equivalent scalar and packed minima.
    for (var i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return null;
    // Pair adjacent input points once, outside the candidate loop.
    // Duplicate the odd last point for min only, never for averaging.
    var pairs = kernel.input;
    for (var j = 0; j < a.length; j += 8) {
      var next = j + 4 < a.length ? j + 4 : j;
      for (var k = 0; k < 4; k++) {
        pairs[j + 2*k] = a[j + k];
        pairs[j + 2*k + 1] = a[next + k];
      }
    }
    kernel.busy = true;
    return kernel;
  }
  /* 兩筆（各 N 點）的距離：位置＋走向＋長度 */
  function strokeDist(a, ao, la, b, bo, lb, rev) {
    var pos = 0, dot = 0, na = 0, nb = 0, i, pax = 0, pay = 0, pbx = 0, pby = 0;
    for (i = 0; i < N; i++) {
      var ia = ao + 2 * (rev ? N - 1 - i : i), ib = bo + 2 * i, x1 = a[ia], y1 = a[ia + 1], x2 = b[ib], y2 = b[ib + 1];
      pos += dist(x1 - x2, y1 - y2);
      if (i) { var ux = x1 - pax, uy = y1 - pay, vx = x2 - pbx, vy = y2 - pby; dot += ux * vx + uy * vy; na += ux * ux + uy * uy; nb += vx * vx + vy * vy; }
      pax = x1; pay = y1; pbx = x2; pby = y2;
    }
    var dir = la < 0.06 && lb < 0.12 ? 0 : (la < 0.04 || lb < 0.04) ? 0.3 : (1 - dot / (Math.sqrt(na * nb) + 1e-9)) / 2;
    return pos / N + 0.22 * dir + 0.25 * Math.abs(la - lb);
  }

  // 每個字庫直接在固定長度的記憶體建立特徵表，無需複製整份索引。
  // 只有編譯好的指令能共用。快取字庫中不保留手寫筆跡或比對分數。
  // tools/ime/coarse.wat → tools/ime/build-cloud.mjs --write
  var coarseModule;
  function coarseIndex(n) {
    if (!n || n > 65536 || coarseModule === null ||
        typeof WebAssembly !== 'object' || !WebAssembly || !WebAssembly.Memory) return null;
    var stride = (n + 7) & ~7, start = stride * 4;
    var pages = Math.ceil((start + n * DIM + 7) / 65536);
    try {
      if (!coarseModule) {
        var code = atob('AGFzbQEAAAABDQFgCX9/f39/f39/fwACEwEFaW5kZXgGbWVtb3J5AgEBgAIDAgEABwcBA2FkZAAACtEBAc4BAgJ/CHsgBf0QIQ8gBv0QIRAgB/0QIREgCP0QIRIDQCABIAlq/QIDACAP/ZUBIQsgAiAJav0CAwAgEP2VASEMIAMgCWr9AgMAIBH9lQEhDSAEIAlq/QIDACAS/ZUBIQ4gCUECdCEKIAogCv0ABAAgC/2pASAM/akB/a4BIA39qQEgDv2pAf2uAf2uAf2uAf0LBAAgCiAK/QAEECAL/aoBIAz9qgH9rgEgDf2qASAO/aoB/a4B/a4B/a4B/QsEECAJQQhqIQkgCSAASQ0ACws=');
        coarseModule = new WebAssembly.Module(Uint8Array.from(code, function (s) { return s.charCodeAt(0); }));
      }
      var memory = new WebAssembly.Memory({ initial: pages, maximum: pages });
      var api = new WebAssembly.Instance(coarseModule, { index: { memory: memory } }).exports;
      return {
        feat: new Uint8Array(memory.buffer, start, n * DIM),
        scores: new Uint32Array(memory.buffer, 0, stride),
        add: api.add
      };
    } catch (e) {
      if (!coarseModule) coarseModule = null;
      return null;
    }
  }

  function Recognizer(data) {
    var s = data.s, n = s.code.length, i, j;
    this.n = n; this.code = s.code; this.info = s.info; this.freq = s.freq; this.sc = s.sc; this.np = s.np; this.pts = s.pts;
    this.s0 = new Uint32Array(n + 1);                 // 每個字第一筆在 np 裡的位置
    for (i = 0; i < n; i++) this.s0[i + 1] = this.s0[i] + s.sc[i];
    this.p0 = new Uint32Array(s.np.length + 1);       // 每一筆第一個點在 pts 裡的位置（以點計）
    for (i = 0; i < s.np.length; i++) this.p0[i + 1] = this.p0[i] + s.np[i];
    var max = 0;
    for (i = 0; i < n; i++) max = Math.max(max, this.sc[i]);
    this.cloudWork = { lengths: new Float64Array(max), out: new Float32Array(4 * (CLOUD_MAX + max * 2 + 1)) };
    this.templateBuffers = [];
    this.joinBuffers = [];
    this.coarseIndex = coarseIndex(n);
    this.feat = this.coarseIndex ? this.coarseIndex.feat : new Uint8Array(n * DIM);
    // 按特徵排列。每個有效方向一次順讀全字庫，避免逐字跳過空格。
    var row = new Uint8Array(DIM);
    for (i = 0; i < n; i++) {
      feature(shape(this, i, this.templateBuffers), row);
      for (j = 0; j < DIM; j++) this.feat[j * n + i] = row[j];
    }
    this.cache = new Map();
    this.slots = new Uint32Array(3000);
    this.nextSlot = 0;
  }
  /* 第 i 個字正規化後的筆畫 */
  Recognizer.prototype.shape = function (i) { return shape(this, i); };
  function shape(rec, i, buffers) {
    var out = [], a = rec.s0[i], b = rec.s0[i + 1], k;
    // scaled 只讀原始座標，直接借用字庫中的這段資料。
    for (k = a; k < b; k++) out.push(rec.pts.subarray(rec.p0[k] * 2, rec.p0[k + 1] * 2));
    return scaled(out, buffers);
  }
  /* 點對點只需取樣。等進入逐筆對齊的前 40 名再建連筆範本。
     額滿時只換掉最早加入的一個字，不讓整批快取同時失效。 */
  Recognizer.prototype.sample = function (i) {
    var t = this.cache.get(i); if (t) return t;
    t = { cloud: cloud(shape(this, i, this.templateBuffers), this.cloudWork), m: this.sc[i], pts: null, len: null };
    if (this.cache.size === this.slots.length) this.cache.delete(this.slots[this.nextSlot]);
    this.slots[this.nextSlot] = i;
    this.nextSlot = (this.nextSlot + 1) % this.slots.length;
    this.cache.set(i, t);
    return t;
  };
  /* 細比用：每一筆、以及連續 2、3 筆接起來的樣子，各取 N 點 */
  Recognizer.prototype.tpl = function (i) {
    var t = this.sample(i); if (t.pts) return t;
    var sh = shape(this, i, this.templateBuffers), m = sh.length, pts = new Float32Array(m * 3 * N * 2), len = new Float32Array(m * 3), j, k;
    for (j = 0; j < m; j++) for (k = 1; k <= 3 && j + k <= m; k++) {
      var src = sh[j];
      if (k > 1) {
        // 合併後只在 resample() 內讀取，快取的是重取樣的結果。
        var total = 0, q, o = 0;
        for (q = j; q < j + k; q++) total += sh[q].length;
        src = this.joinBuffers[total] || (this.joinBuffers[total] = new Float32Array(total));
        for (q = j; q < j + k; q++) { src.set(sh[q], o); o += sh[q].length; }
      }
      len[j * 3 + k - 1] = resample(src, pts, (j * 3 + k - 1) * N * 2);
    }
    t.pts = pts; t.len = len;
    return t;
  };
  Recognizer.prototype.recognize = function (strokes, opt) {
    opt = opt || {};
    var limit = opt.limit || 10, i, j, k, self = this;
    /* 輸入：[[x,y],…] 或扁平陣列都收；去掉重複的點 */
    var raw = [];
    for (i = 0; i < strokes.length; i++) {
      var st = strokes[i], flat = [], px = NaN, py = NaN;
      if (!st || !st.length) continue;
      var packed = typeof st[0] === 'number';
      for (j = 0; j < st.length; j += packed ? 2 : 1) {
        var x = packed ? st[j] : st[j] && st[j][0];
        var y = packed ? st[j + 1] : st[j] && st[j][1];
        if (!Number.isFinite(x) || !Number.isFinite(y) || (x === px && y === py)) continue;
        flat.push(x, y); px = x; py = y;
      }
      if (flat.length >= 2) raw.push(flat);
    }
    if (!raw.length) return [];
    var inp = normalize(raw), n = inp.length;
    /* 1. 粗篩 */
    var f = feature(inp, new Uint8Array(DIM)), feat = this.feat, cnt = this.n;
    // 200 × 255² < 2²⁴，分段累加與逐字計算完全相同。
    var lane = this.coarseIndex, sims = lane ? lane.scores : new Uint32Array(cnt), nz = [];
    for (i = 0; i < DIM; i++) if (f[i]) nz.push(i);
    var K = Math.min(opt.topK || TOPK, cnt), idx = new Int32Array(K), val = new Float32Array(K), size = 0;
    try {
      j = 0;
      if (lane) {
        var base = feat.byteOffset;
        try {
          for (; j + 3 < nz.length; j += 4) {
            var r0 = nz[j], r1 = nz[j + 1], r2 = nz[j + 2], r3 = nz[j + 3];
            lane.add(cnt, base + r0 * cnt, base + r1 * cnt, base + r2 * cnt, base + r3 * cnt,
              f[r0], f[r1], f[r2], f[r3]);
          }
        } catch (e) {
          // 失敗的批次可能已部分寫入。清空後從第一列重新以 JS 計分。
          this.coarseIndex = null;
          sims.fill(0);
          j = 0;
        }
      }
      for (; j + 3 < nz.length; j += 4) {
        var x0 = nz[j], x1 = nz[j + 1], x2 = nz[j + 2], x3 = nz[j + 3];
        var w0 = f[x0], w1 = f[x1], w2 = f[x2], w3 = f[x3];
        var b0 = x0 * cnt, b1 = x1 * cnt, b2 = x2 * cnt, b3 = x3 * cnt;
        for (i = 0; i < cnt; i++) sims[i] += w0 * feat[b0 + i] + w1 * feat[b1 + i] +
          w2 * feat[b2 + i] + w3 * feat[b3 + i];
      }
      for (; j < nz.length; j++) {
        var scale = f[nz[j]], offset = nz[j] * cnt;
        for (i = 0; i < cnt; i++) sims[i] += scale * feat[offset + i];
      }
      for (i = 0; i < cnt; i++) {   // 留最大的 K 個（小根堆）
        var v = sims[i];
        if (size < K) { var c = size++; while (c > 0) { var p = (c - 1) >> 1; if (val[p] <= v) break; val[c] = val[p]; idx[c] = idx[p]; c = p; } val[c] = v; idx[c] = i; }
        else if (v > val[0]) { var c2 = 0; for (;;) { var l = c2 * 2 + 1, r = l + 1, mn = l; if (l >= K) break; if (r < K && val[r] < val[l]) mn = r; if (val[mn] >= v) break; val[c2] = val[mn]; idx[c2] = idx[mn]; c2 = mn; } val[c2] = v; idx[c2] = i; }
      }
    } finally {
      if (lane) sims.fill(0);
    }
    /* 2. 細比 */
    var out = [], script = opt.script === 'hans' ? 1 : opt.script === 'hant' ? 2 : 0, noFine = opt.coarse, ic = noFine ? null : cloud(inp);
    var minB, fast = pairKernel(ic);
    try {
      for (k = 0; k < size; k++) {
        var ci = idx[k], d1 = 1 - val[k] / 65025, ch = 0;
        if (!noFine) {
          var points = this.sample(ci).cloud;
          var fallback = !fast || !kernel || !points.length || points.length > fast.template.length;
          if (!fallback) {
            try {
              fast.template.set(points);
              ch = fast.distance(ic.length >> 2, points.length >> 2, CH_DIR, CH_CAP);
            } catch (e) {
              fallback = true;
              kernel = null;
            }
          }
          if (fallback) {
            if (!minB || points.length > minB.length * 4) minB = new Float32Array(Math.max(CLOUD_MAX, points.length >> 2));
            ch = chamfer(ic, points, minB);
          }
        }
        var m = this.sc[ci], cntPen = m > 2 * n + 1 ? 0.02 * (m - 2 * n - 1) : n > m + 2 ? 0.03 * (n - m - 2) : 0;   // 筆畫數差太多（連筆也解釋不了）
        out.push({ c: String.fromCharCode(this.code[ci]), i: ci, score: d1 + W_CH * ch + W_FREQ * this.freq[ci] + (script && this.info[ci] === script ? W_SCRIPT : 0) + cntPen, coarse: d1, cloud: ch, fine: DP_CAP });
      }
    } finally {
      // No user points or distances survive a result, including errors.
      if (fast) { fast.memory.fill(0); fast.busy = false; }
    }
    out.sort(function (a, b) { return a.score - b.score; });
    if (!noFine) {
      // 最多四十個候選共用這次比對的空間，用完即釋放，不留在字庫。
      var pre = this.prep(inp), ip = pre.ip, il = pre.il, work = {};
      for (k = 0; k < out.length; k++) {
        if (k < TOPDP) { out[k].fine = this.align(ip, il, n, this.tpl(out[k].i), work, DP_CAP); }
        out[k].score += W_DP * out[k].fine;
      }
      out.sort(function (a, b) { return a.score - b.score; });
    }
    void self;
    return out.slice(0, limit);
  };
  Recognizer.prototype.prep = function (inp) {
    var n = inp.length, ip = new Float32Array(n * 2 * N * 2), il = new Float32Array(n * 2), i;   // 每筆、以及和下一筆接起來
    for (i = 0; i < n; i++) {
      il[i * 2] = resample(inp[i], ip, i * 2 * N * 2);
      if (i + 1 < n) { var joined = new Float32Array(inp[i].length + inp[i + 1].length); joined.set(inp[i], 0); joined.set(inp[i + 1], inp[i].length); il[i * 2 + 1] = resample(joined, ip, (i * 2 + 1) * N * 2); }
    }
    return { ip: ip, il: il, n: n };
  };
  Recognizer.prototype.align2 = function (strokes, ci) {   // 除錯用：某個字的逐筆對齊距離（不封頂）
    var raw = strokes.map(function (st) { var f = []; st.forEach(function (p) { f.push(p[0], p[1]); }); return f; }), p = this.prep(normalize(raw));
    return this.align(p.ip, p.il, p.n, this.tpl(ci));
  };
  /* 單筆成本也要檢查反向的寫法。 */
  function pairCost(ip, il, i, tp, tl, j) {
    var S = N * 2;
    var a = strokeDist(ip, i * 2 * S, il[i * 2], tp, j * 3 * S, tl[j * 3], false);
    if (a > 0.12) { var b = strokeDist(ip, i * 2 * S, il[i * 2], tp, j * 3 * S, tl[j * 3], true) + PEN_REV; if (b < a) a = b; }
    return a;
  }
  /* 逐筆對齊：回傳每一筆平均的距離（越小越像） */
  Recognizer.prototype.align = function (ip, il, n, t, work, cap) {
    var m = t.m, tp = t.pts, tl = t.len, S = N * 2, i, j, k;
    if (n > m * 2 + 2 || m > n * 3 + 2) return cap == null ? 0.6 : Math.min(cap, 0.6);   // 筆畫數差太多
    var SKIP_IN = 0.3, SKIP_T = 0.3, INF = 1e9, w = m + 1, cells = (n + 1) * w;
    work = work || {};
    if (!work.f || work.f.length < cells) {
      work.f = new Float32Array(cells);
      work.cost = new Float32Array(cells);
    }
    var cost = work.cost, best = cap == null ? INF : cap;
    var unordered = n > 1 && m > 1 && Math.abs(n - m) <= 2;
    /* 不管筆順：每次把最像的一對配起來 */
    if (unordered) {
      for (i = 0; i < n; i++) for (j = 0; j < m; j++)
        cost[i * m + j] = pairCost(ip, il, i, tp, tl, j);
      if (!work.rows || work.rows.length < n) work.rows = new Uint8Array(n);
      if (!work.cols || work.cols.length < m) work.cols = new Uint8Array(m);
      var usedI = work.rows.fill(0), usedJ = work.cols.fill(0), sum = 0, left = Math.min(n, m);
      while (left-- > 0) {
        var bi = -1, bj = -1, bv = INF;
        for (i = 0; i < n; i++) if (!usedI[i]) for (j = 0; j < m; j++) if (!usedJ[j] && cost[i * m + j] < bv) { bv = cost[i * m + j]; bi = i; bj = j; }
        usedI[bi] = 1; usedJ[bj] = 1; sum += bv;
      }
      for (i = 0; i < n; i++) if (!usedI[i]) sum += SKIP_IN * (0.5 + il[i * 2]);
      for (j = 0; j < m; j++) if (!usedJ[j]) sum += SKIP_T * (0.5 + tl[j * 3]);
      var free = sum / m + PEN_ORDER;
      if (free < best) best = free;
    }
    // 每一步的距離與罰分都不為負。累計超過完整配對的分數或
    // 候選封頂值後，再接筆也不會更好。align2 仍能取到未封頂的距離。
    var upper = best * m;
    var f = work.f.fill(INF, 0, cells);
    f[0] = 0;
    for (i = 0; i <= n; i++) for (j = 0; j <= m; j++) {
      var cur = f[i * w + j]; if (cur > upper || cur >= INF) continue;
      if (i < n && j < m) {
        // 和完整配對一樣，先按 Float32 取捨，再加入累計值。
        if (!unordered) cost[i * m + j] = pairCost(ip, il, i, tp, tl, j);
        var c1 = cur + cost[i * m + j]; if (c1 < f[(i + 1) * w + j + 1]) f[(i + 1) * w + j + 1] = c1;
        for (k = 2; k <= 3 && j + k <= m; k++) {   // 連筆：輸入的一筆＝範本的 k 筆
          var c2 = cur + k * (strokeDist(ip, i * 2 * S, il[i * 2], tp, (j * 3 + k - 1) * S, tl[j * 3 + k - 1], false) + PEN_MERGE);
          if (c2 < f[(i + 1) * w + j + k]) f[(i + 1) * w + j + k] = c2;
        }
        if (i + 1 < n) {   // 拆筆：輸入的兩筆＝範本的一筆
          var c3 = cur + strokeDist(ip, (i * 2 + 1) * S, il[i * 2 + 1], tp, j * 3 * S, tl[j * 3], false) + PEN_SPLIT;
          if (c3 < f[(i + 2) * w + j + 1]) f[(i + 2) * w + j + 1] = c3;
        }
      }
      if (i < n) { var c4 = cur + SKIP_IN * (0.5 + il[i * 2]); if (c4 < f[(i + 1) * w + j]) f[(i + 1) * w + j] = c4; }
      if (j < m) { var c5 = cur + SKIP_T * (0.5 + tl[j * 3]); if (c5 < f[i * w + j + 1]) f[i * w + j + 1] = c5; }
    }
    return Math.min(best, f[n * w + m] / m);
  };
  /* 一頁共用一個 worker。只把目前這筆交給 worker，等待中的舊筆跡可以直接撤銷。
     原始字庫不轉移所有權，離線舊快取、CSP 限制或背景程式中斷都可退回本機計算。 */
  function background(data, url) {
    if (typeof Worker !== 'function' || !url) return new Recognizer(data);
    var local, worker, active, ready = false, disabled = false, closed = false;
    var queued = [], sequence = 0, watchdog, idle;
    var sync = function (strokes, options) {
      if (closed) return [];
      if (!local) local = new Recognizer(data);
      return local.recognize(strokes, options);
    };
    function stop() {
      clearTimeout(watchdog); clearTimeout(idle);
      if (worker) worker.terminate();
      worker = local = null;
      ready = false;
    }
    function pump() {
      if (closed || active) return;
      clearTimeout(idle);
      if (!queued.length) { idle = setTimeout(stop, 90000); return; }
      if (!disabled && !worker) { start(); return; }
      if (disabled) {
        while (queued.length) {
          var next = queued.shift();
          try { next.resolve(sync(next.strokes, next.options)); }
          catch (e) { next.resolve([]); }
        }
        idle = setTimeout(stop, 90000);
        return;
      }
      if (!ready) return;
      active = queued.shift();
      watchdog = setTimeout(fallback, 2500);
      try { worker.postMessage({type:'recognize', id:active.id, strokes:active.strokes, options:active.options}); }
      catch (e) { fallback(); }
    }
    function fallback() {
      if (closed || disabled) return;
      disabled = true;
      stop();
      if (active && !active.cancelled) queued.unshift(active);
      active = null;
      pump();
    }
    function start() {
      try {
        var current = worker = new Worker(url);
        current.onerror = function (e) {
          if (e.preventDefault) e.preventDefault();
          if (worker === current) fallback();
        };
        current.onmessageerror = function () { if (worker === current) fallback(); };
        current.onmessage = function (e) {
          if (worker !== current) return;
          var msg = e.data || {};
          if (msg.type === 'ready' && !ready) {
            ready = true;
          } else if (msg.type === 'result' && active && active.id === msg.id &&
                     Array.isArray(msg.choices) && msg.choices.every(function (item) { return typeof item?.c === 'string'; })) {
            if (!active.cancelled) active.resolve(msg.choices);
            active = null;
          } else { fallback(); return; }
          clearTimeout(watchdog);
          pump();
        };
        watchdog = setTimeout(fallback, 4000);
        current.postMessage({type:'open', data:data});
      } catch (e) { fallback(); }
    }
    function submit(strokes, options) {
      var task = {id:++sequence, strokes:strokes.slice(), options:options};
      task.result = new Promise(function (resolve) { task.resolve = resolve; });
      task.cancel = function () {
        task.cancelled = true;
        var i = queued.indexOf(task);
        if (i >= 0) queued.splice(i, 1);
        task.strokes = null;
        task.resolve(null);
      };
      if (closed) task.cancel();
      else { queued.push(task); pump(); }
      return task;
    }
    function dispose() {
      closed = true;
      stop();
      if (active) active.cancel();
      active = null;
      while (queued.length) queued.pop().cancel();
    }
    start();
    return {recognize:sync, submit:submit, dispose:dispose};
  }
  return { v: 1, open: function (data) { return new Recognizer(data); }, background: background, normalize: normalize, DIM: DIM };
});
