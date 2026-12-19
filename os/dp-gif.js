/* 傳話遊戲・GIF 匯出（os/dp-gif.js）
 * 一般 <script>：window.DPGif。不靠外部函式庫：自己做色盤（統計整份動畫最常用的 256 色）和 LZW 壓縮，寫成 GIF89a。
 *
 *   DPGif.encode(frames, { delay, delays, loop }) → Promise<Blob>（image/gif）
 *       frames：同樣大小的 <canvas> 陣列（或 { width, height, data } 的 ImageData）
 *       delay：每格毫秒（預設 125）；delays：每一格各自的毫秒；loop：0＝一直重播（預設），-1＝只播一次
 *       onProgress(0..1)：壓縮進度（每做完一格讓出一次畫面，不會卡住）
 *   DPGif.palette(frames) → 測試用：算出來的色盤
 */
(function (root) {
  'use strict';
  function dataOf(f) {
    if (f && f.data && f.width) return f;
    var c = f.getContext('2d'); return c.getImageData(0, 0, f.width, f.height);
  }
  // 色盤：5-bit RGB 分箱統計次數，取最多的 256 個箱子的平均色；其他顏色找最近的
  function palette(datas) {
    var cnt = new Uint32Array(32768), sr = new Float64Array(32768), sg = new Float64Array(32768), sb = new Float64Array(32768);
    datas.forEach(function (im) {
      var d = im.data, step = d.length > 4e6 ? 8 : 4;
      for (var i = 0; i < d.length; i += step) {
        var r = d[i], g = d[i + 1], b = d[i + 2], k = (r >> 3) << 10 | (g >> 3) << 5 | (b >> 3);
        cnt[k]++; sr[k] += r; sg[k] += g; sb[k] += b;
      }
    });
    var bins = [];
    for (var k = 0; k < 32768; k++) if (cnt[k]) bins.push(k);
    bins.sort(function (a, b) { return cnt[b] - cnt[a]; });
    // 太接近的箱子合併掉，把位置讓給少見但重要的顏色（例如一小筆紅色）
    var pal = [];
    for (var i = 0; i < bins.length && pal.length < 256; i++) {
      var b0 = bins[i], c = [Math.round(sr[b0] / cnt[b0]), Math.round(sg[b0] / cnt[b0]), Math.round(sb[b0] / cnt[b0])];
      var near = false;
      if (bins.length > 256) for (var j = 0; j < pal.length; j++) { var p = pal[j], dr = p[0] - c[0], dg = p[1] - c[1], db = p[2] - c[2]; if (dr * dr + dg * dg + db * db < 48) { near = true; break; } }
      if (!near) pal.push(c);
    }
    while (pal.length < 256) pal.push([0, 0, 0]);
    return pal;
  }
  function mapper(pal) {
    var lut = new Int16Array(32768).fill(-1);
    return function (r, g, b) {
      var k = (r >> 3) << 10 | (g >> 3) << 5 | (b >> 3), v = lut[k];
      if (v >= 0) return v;
      var best = 0, bd = 1e9;
      for (var i = 0; i < 256; i++) { var p = pal[i], dr = p[0] - r, dg = p[1] - g, db = p[2] - b, dd = dr * dr * 2 + dg * dg * 4 + db * db * 3; if (dd < bd) { bd = dd; best = i; } }
      lut[k] = best; return best;
    };
  }
  // 位元輸出（GIF 的 LZW 是低位元在前）
  function Bits() { this.buf = []; this.cur = 0; this.n = 0; }
  Bits.prototype.put = function (code, size) { this.cur |= code << this.n; this.n += size; while (this.n >= 8) { this.buf.push(this.cur & 255); this.cur >>= 8; this.n -= 8; } };
  Bits.prototype.end = function () { if (this.n > 0) this.buf.push(this.cur & 255); this.cur = 0; this.n = 0; return this.buf; };
  function lzw(idx) {
    var MIN = 8, CLEAR = 256, EOI = 257, out = new Bits(), dict = new Map(), next = 258, size = 9;
    out.put(CLEAR, size);
    var prefix = idx[0];
    for (var i = 1; i < idx.length; i++) {
      var k = idx[i], key = prefix * 256 + k, hit = dict.get(key);
      if (hit !== undefined) { prefix = hit; continue; }
      out.put(prefix, size);
      if (next < 4096) { dict.set(key, next++); if (next > (1 << size) && size < 12) size++; }
      else { out.put(CLEAR, size); dict.clear(); next = 258; size = 9; }
      prefix = k;
    }
    out.put(prefix, size); out.put(EOI, size);
    return { min: MIN, bytes: out.end() };
  }
  function encode(frames, o) {
    o = o || {};
    if (!frames || !frames.length) return Promise.reject(new Error('沒有畫面'));
    var datas = frames.map(dataOf), W = datas[0].width, H = datas[0].height;
    var pal = palette(datas), map = mapper(pal), parts = [];
    function u16(v) { return [v & 255, (v >> 8) & 255]; }
    var head = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61].concat(u16(W), u16(H), [0xF7, 0, 0]);
    pal.forEach(function (c) { head.push(c[0], c[1], c[2]); });
    if (o.loop !== -1) head = head.concat([0x21, 0xFF, 0x0B], Array.from('NETSCAPE2.0').map(function (c) { return c.charCodeAt(0); }), [3, 1], u16(o.loop || 0), [0]);
    parts.push(new Uint8Array(head));
    var i = 0;
    return new Promise(function (res, rej) {
      function one() {
        try {
          if (i >= datas.length) { parts.push(new Uint8Array([0x3B])); res(new Blob(parts, { type: 'image/gif' })); return; }
          var im = datas[i], d = im.data, n = W * H, idx = new Uint8Array(n);
          for (var p = 0, q = 0; p < n; p++, q += 4) idx[p] = map(d[q], d[q + 1], d[q + 2]);
          var delay = Math.round(((o.delays && o.delays[i]) || o.delay || 125) / 10);
          var z = lzw(idx), blk = [0x21, 0xF9, 4, 0x04].concat(u16(delay), [0, 0], [0x2C], u16(0), u16(0), u16(W), u16(H), [0, z.min]);
          var body = [];
          for (var s = 0; s < z.bytes.length; s += 255) { var chunk = z.bytes.slice(s, s + 255); body.push(chunk.length); for (var t = 0; t < chunk.length; t++) body.push(chunk[t]); }
          body.push(0);
          parts.push(new Uint8Array(blk)); parts.push(new Uint8Array(body));
          i++;
          if (o.onProgress) { try { o.onProgress(i / datas.length); } catch (e) { /* 略過 */ } }
          setTimeout(one, 0);
        } catch (e) { rej(e); }
      }
      one();
    });
  }
  root.DPGif = { encode: encode, palette: function (frames) { return palette(frames.map(dataOf)); }, _lzw: lzw };
})(window);
