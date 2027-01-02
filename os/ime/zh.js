/* WARMTH 鍵盤 · 中文輸入法引擎（拼音、注音共用同一份詞庫與同一個整句轉換）
   ・純狀態機：engine.feed(key) → { preedit, candidates, commit, handled }，不碰畫面，Node 裡可以直接測（tools/device-test/ime-zh.test.js）。
   ・詞庫 os/ime/data/zh.bin（tools/ime/build-zh.mjs 建的）：同音組依音節編號排序，查詞＝二分搜尋；
     裡面存繁體（台灣字形），簡體輸出＝逐字對照＋例外表（建置時就算好的詞級對照，不是執行時猜）。
   ・整句：把輸入切成「音節格」（拼音的切法可能不只一種：xian＝xian／xi'an），在格子上找所有對得上的詞，
     用詞頻做 Viterbi 取總代價最小的那條路。簡拼（nh→你好）、最後一個音節沒打完（nih→你好）也走同一套，只是加一點代價。
   ・學習：選過的詞記在 user（鍵＝無調拼音），下次排前面；資料只在這台裝置（由 ime.js 存 localStorage）。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WarmthIMEZh = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAXW = 8;            // 一個詞最多幾個音節
  var PEN_ABBR = 38;       // 簡拼（只打聲母）的一格：代價 +3.8
  var PEN_PART = 14;       // 最後一格沒打完
  var PEN_TONE = 25;       // 注音：多字詞裡一個聲調對不上
  var PEN_WORD = 6;        // 每多一個詞多一點代價（偏好長詞）
  var BI_BEAM = 60;        // 上下文詞組：每個位置只留「比最好的差不到這麼多」的幾種結尾（再差的，後面的詞怎麼加分也救不回來）
  var BI_KEEP = 16;        // …而且最多留幾種

  /* ================= 詞庫 ================= */
  function Lexicon(data) {
    var s = data.s, G = s.klen.length, i, g, n;
    this.meta = data.meta;
    this.syl = [''].concat(s.syl.split(' '));
    this.sid = new Map(); for (i = 1; i < this.syl.length; i++) this.sid.set(this.syl[i], i);
    this.klen = s.klen; this.gcnt = s.gcnt; this.surf = s.surf; this.tone = s.tone; this.cost = s.cost; this.flag = s.flag; this.simp = s.simp;
    this.keys = new Array(G); this.wstart = new Uint32Array(G + 1); this.cstart = new Uint32Array(G + 1);
    var k = 0, w = 0, c = 0;
    for (g = 0; g < G; g++) {
      n = s.klen[g];
      this.keys[g] = n === 1 ? String.fromCharCode(s.ksyl[k]) : String.fromCharCode.apply(null, s.ksyl.subarray(k, k + n));
      k += n; this.wstart[g] = w; this.cstart[g] = c; w += s.gcnt[g]; c += s.gcnt[g] * n;
    }
    this.wstart[G] = w; this.cstart[G] = c; this.G = G; this.W = w;
    this.t2s = new Uint16Array(0x10000);
    for (i = 0; i < s.t2sT.length; i++) this.t2s[s.t2sT[i]] = s.t2sS[i];
    this._ini = null; this._ov = null; this._first = null; this._pre = new Map();
  }
  Lexicon.prototype.find = function (key) {   // 完全相同的音節序列 → 組編號，沒有就 -1
    var lo = 0, hi = this.G - 1, keys = this.keys;
    while (lo <= hi) { var m = (lo + hi) >> 1, x = keys[m]; if (x === key) return m; if (x < key) lo = m + 1; else hi = m - 1; }
    return -1;
  };
  Lexicon.prototype.hasPrefix = function (key) {
    var lo = 0, hi = this.G, keys = this.keys;
    while (lo < hi) { var m = (lo + hi) >> 1; if (keys[m] < key) lo = m + 1; else hi = m; }
    return lo < this.G && keys[lo].length >= key.length && keys[lo].slice(0, key.length) === key;
  };
  Lexicon.prototype.text = function (g, j) { var n = this.klen[g], c = this.cstart[g] + j * n; return n === 1 ? String.fromCharCode(this.surf[c]) : String.fromCharCode.apply(null, this.surf.subarray(c, c + n)); };
  Lexicon.prototype.hans = function (g, j) {   // 這個詞的簡體寫法；台灣才有的詞回傳 ''
    var wi = this.wstart[g] + j, f = this.flag[wi], n = this.klen[g], c, i, out = '';
    if (f & 1) return '';
    if (f & 2) { if (!this._ov) this._buildOv(); c = this._ov.get(wi); return String.fromCharCode.apply(null, this.simp.subarray(c, c + n)); }
    c = this.cstart[g] + j * n;
    for (i = 0; i < n; i++) { var t = this.surf[c + i]; out += String.fromCharCode(this.t2s[t] || t); }
    return out;
  };
  Lexicon.prototype.toHans = function (str) { var out = '', i, t; for (i = 0; i < str.length; i++) { t = str.charCodeAt(i); out += String.fromCharCode(this.t2s[t] || t); } return out; };
  Lexicon.prototype._buildOv = function () {
    var m = new Map(), off = 0, g, j, wi = 0;
    for (g = 0; g < this.G; g++) { var n = this.klen[g], cnt = this.gcnt[g]; for (j = 0; j < cnt; j++, wi++) if (this.flag[wi] & 2) { m.set(wi, off); off += n; } }
    this._ov = m;
  };
  Lexicon.prototype.sig = function () {   // 這份詞庫的指紋：搭配資料（zh-bi.bin）要對得上同一份詞庫才能用
    var h = 0x811c9dc5, a = this.surf, i;
    for (i = 0; i < a.length; i++) h = Math.imul(h ^ a[i], 0x01000193);
    for (a = this.cost, i = 0; i < a.length; i++) h = Math.imul(h ^ a[i], 0x01000193);
    return h >>> 0;
  };
  /* 上下文詞組（os/ime/data/zh-bi.bin，tools/ime/build-zh-bi.mjs 建的）：前一個詞 → 後一個詞 → 加幾分。
     掛上去之後整句轉換會多看「前面是哪個詞」；沒掛、掛失敗（檔案壞了、跟詞庫對不上）就照舊只看詞頻。回傳有沒有掛成功。 */
  Lexicon.prototype.setBigram = function (data) {
    this.bi = null;
    try {
      var m = data && data.meta, s = data && data.s;
      if (!m || m.kind !== 'zh-bi' || m.v !== 1 || !s || !m.lex) return false;
      if (m.lex.words !== this.W || m.lex.groups !== this.G || m.lex.sig !== this.sig()) return false;
      var V = m.vocab, P = m.pairs, W = this.W, step = m.step || 1, r, i, k = 0, g, j, d, sh, x;
      if (!(V > 1) || s.rowN.length !== V || s.out.length !== V || s.w2lo.length !== P || s.w2hi.length !== P || s.bon.length !== P) return false;
      /* 詞庫的第幾筆 → 詞的編號（0＝沒有搭配資料）。檔案裡只存有編號的：位置差（可變長度）＋編號 */
      var vid = new Uint16Array(W), pos = 0;
      for (i = 0, k = 0; k < s.vids.length; k++) {
        d = 0; sh = 0;
        do { if (i >= s.vpos.length) return false; x = s.vpos[i++]; d |= (x & 127) << sh; sh += 7; } while (x & 128);
        pos += d; if (pos >= W || s.vids[k] >= V) return false;
        vid[pos] = s.vids[k];
      }
      /* 每一列存的是「跟前一個差多少」（低、高位元組分開）：還原成編號；加分還原成 0.1 nat */
      var start = new Uint32Array(V + 1), w2 = new Uint16Array(P), bon = new Uint8Array(P), maxIn = new Uint8Array(V);
      for (r = 0, k = 0; r < V; r++) {
        start[r] = k; var last = 0, n = s.rowN[r];
        if (k + n > P) return false;
        for (i = 0; i < n; i++, k++) { last += s.w2lo[k] | (s.w2hi[k] << 8); if (last >= V) return false; w2[k] = last; x = bon[k] = Math.min(255, s.bon[k] * step); if (x > maxIn[last]) maxIn[last] = x; }
      }
      if (k !== P) return false;
      start[V] = k;
      /* 每一組從第 j 個詞往後，「代價 − 最多能加的分」最小是多少：整句轉換用它提早停手 */
      var suf = new Int16Array(this.W);
      for (g = 0; g < this.G; g++) { var ws = this.wstart[g], min = 32767; for (j = this.gcnt[g] - 1; j >= 0; j--) { x = this.cost[ws + j] - maxIn[vid[ws + j]]; if (x < min) min = x; suf[ws + j] = min; } }
      this.bi = { V: V, bos: m.bos || 1, vid: vid, start: start, w2: w2, bon: bon, out: s.out, maxIn: maxIn, suf: suf, txt: null, rep: null };
      return true;
    } catch (e) { this.bi = null; return false; }
  };
  /* 一段文字的結尾是哪個詞（當下一個詞的上下文）：空的／標點結尾＝句首；找不到＝0（不加分） */
  var CTX_BREAK = /[\s，。、！？；：,.!?;:~～…「」『』（）()]/;
  Lexicon.prototype.ctxOf = function (text) { var r = this.ctxWord(text); return r ? r.v : 0; };
  Lexicon.prototype.ctxWord = function (text) {   // → { v: 編號, len: 這個詞幾個字（句首＝0） } 或 null
    var bi = this.bi; if (!bi) return null;
    text = String(text || ''); if (!text) return { v: bi.bos, len: 0 };
    var c = text.charCodeAt(text.length - 1), L, v;
    if (!((c >= 0x4e00 && c <= 0x9fff) || (c >= 0x3400 && c <= 0x4dbf))) return CTX_BREAK.test(text.charAt(text.length - 1)) ? { v: bi.bos, len: 0 } : null;
    if (!bi.txt) { if (bi.tb) return null; this.biWarm(0); }   // 索引正在背景分段建：先當作「不知道」（不加分），不要卡住按鍵；沒有人在建就當場建好
    for (L = Math.min(4, text.length); L >= 1; L--) { v = bi.txt.get(text.slice(-L)); if (v) return { v: v, len: L }; }
    return null;
  };
  /* 「寫法 → 編號」的索引（繁、簡都收；ctxWord 與聯想用）。一次建完要幾十毫秒，所以可以分段：
     biWarm(毫秒) 做一小段就回來，回傳 true＝全部好了；biWarm(0)＝一次做完。ime.js 在背景一小段一小段叫它，免得卡到按鍵；
     分段建到一半的那一下子，游標前的文字先當作「不知道」（整句裡詞與詞的搭配不受影響，那個不用這份索引）。 */
  Lexicon.prototype.biWarm = function (maxMs) {
    var bi = this.bi; if (!bi || bi.txt) return true;
    var st = bi.tb || (bi.tb = { m: new Map(), pass: 0, g: 0, wi: 0 }), m = st.m, t0 = maxMs ? Date.now() : 0, n = 0, v, t, j, cnt;
    for (; st.pass < 2; st.pass++, st.g = 0, st.wi = 0) {   // 第一遍：繁體（詞庫本來的寫法）；第二遍：簡體
      while (st.g < this.G) {
        cnt = this.gcnt[st.g];
        for (j = 0; j < cnt; j++) { v = bi.vid[st.wi + j]; if (!v) continue; t = st.pass ? this.hans(st.g, j) : this.text(st.g, j); if (t && !m.has(t)) m.set(t, v); n++; }
        st.wi += cnt; st.g++;
        if (maxMs && n >= 1000) { n = 0; if (Date.now() - t0 >= maxMs) return false; }
      }
    }
    bi.txt = m; bi.tb = null; this.biRep();
    return true;
  };
  /* 編號 → 代表它的那一筆（最便宜的讀音；他／她 這種共用編號的取詞頻高的） */
  Lexicon.prototype.biRep = function () {
    var bi = this.bi;
    if (!bi.rep) {
      var rep = new Int32Array(bi.V).fill(-1), wi, v;
      for (wi = 0; wi < this.W; wi++) { v = bi.vid[wi]; if (v && (rep[v] < 0 || this.cost[wi] < this.cost[rep[v]])) rep[v] = wi; }
      bi.rep = rep;
    }
    return bi.rep;
  };
  /* 聲母索引：每個音節取第一個字母串起來 → 組編號（簡拼與沒打完的音節用） */
  Lexicon.prototype.ini = function (letters) {
    if (!letters) return null;
    if (!this._ini) {
      this._ini = new Map();
      this._pairs = new Map();
    }
    var lead = letters[0], len = letters.length, syl = this.syl, i, g, key, group, hits;
    if (this._ini.has(letters)) return this._ini.get(letters);
    if (len === 1) {
      // A single key never needs a phrase index.
      hits = [];
      for (i = 1; i < syl.length; i++) if (syl[i][0] === lead) {
        g = this.find(String.fromCharCode(i));
        if (g >= 0) hits.push(g);
      }
    } else {
      var pairs = this._pairs.get(lead);
      if (!pairs) {
        // Keys are sorted by syllable ID. Only visit ranges that start
        // with this initial, including syllables used solely in phrases.
        pairs = [];
        for (i = 1; i < syl.length; i++) if (syl[i][0] === lead) {
          var lo = 0, hi = this.G;
          while (lo < hi) {
            var mid = (lo + hi) >> 1;
            if (this.keys[mid].charCodeAt(0) < i) lo = mid + 1;
            else hi = mid;
          }
          for (g = lo; g < this.G; g++) {
            key = this.keys[g];
            if (key.charCodeAt(0) !== i) break;
            if (key.length < 2) continue;
            var byLength = pairs[key.length] || (pairs[key.length] = new Map());
            var second = syl[key.charCodeAt(1)][0];
            group = byLength.get(second);
            if (!group) byLength.set(second, (group = []));
            group.push(g);
          }
        }
        if (pairs.length) this._pairs.set(lead, pairs);
      }
      // Group by length and second initial. Only materialize longer
      // matches on request, preserving the dictionary's tie order.
      group = pairs[len] && pairs[len].get(letters[1]);
      if (!group || len === 2) return group || null;
      // 長詞的第三、四個聲母先做位元篩選。只存詞庫有的組合，不記下打錯的字串。
      // 位元相同或聲母分別來自不同詞時，仍須經過下方逐字比對。
      if (group.third == null) {
        var third = 0, fourth = 0;
        for (i = 0; i < group.length; i++) {
          key = this.keys[group[i]];
          third |= 1 << syl[key.charCodeAt(2)].charCodeAt(0);
          if (len > 3) fourth |= 1 << syl[key.charCodeAt(3)].charCodeAt(0);
        }
        group.third = third;
        group.fourth = fourth;
      }
      if (!(group.third & (1 << letters.charCodeAt(2))) ||
          (len > 3 && !(group.fourth & (1 << letters.charCodeAt(3))))) return null;
      hits = [];
      next: for (i = 0; i < group.length; i++) {
        key = this.keys[group[i]];
        for (var j = 2; j < len; j++) if (syl[key.charCodeAt(j)][0] !== letters[j]) continue next;
        hits.push(group[i]);
      }
    }
    if (hits.length) this._ini.set(letters, hits);
    return hits.length ? hits : null;
  };
  /* 以某串拼音字母開頭的音節 → 旗標陣列 */
  Lexicon.prototype.preSet = function (pre) {
    // Index only dictionary prefixes. A long typing session must not
    // retain a separate array (or input fragment) for every miss.
    if (!this._noMatch) {
      this._noMatch = new Uint8Array(this.syl.length);
      for (var i = 1; i < this.syl.length; i++) {
        var word = this.syl[i];
        for (var n = 0; n <= word.length; n++) {
          var key = word.slice(0,n), set = this._pre.get(key);
          if (!set) this._pre.set(key, (set = new Uint8Array(this.syl.length)));
          set[i] = 1;
        }
      }
    }
    return this._pre.get(pre) || this._noMatch;
  };
  Lexicon.prototype.pyKey = function (key) { if (key.length === 1) return this.syl[key.charCodeAt(0)] || ''; var a = []; for (var i = 0; i < key.length; i++) a.push(this.syl[key.charCodeAt(i)]); return a.join("'"); };
  Lexicon.prototype.keyOf = function (py) { var a = py.split("'"), s = ''; for (var i = 0; i < a.length; i++) { var id = this.sid.get(a[i]); if (!id) return ''; s += String.fromCharCode(id); } return s; };
  /* 聯想：以某個字開頭的詞（第一次用到時才建索引） */
  Lexicon.prototype.startsWith = function (ch) {
    if (!this._first) {
      var m = new Map(), g, j;
      for (g = 0; g < this.G; g++) { var n = this.klen[g]; if (n < 2 || n > 5) continue; for (j = 0; j < this.gcnt[g]; j++) { if (this.flag[this.wstart[g] + j] & 4) continue; var c = this.surf[this.cstart[g] + j * n], a = m.get(c); if (!a) m.set(c, (a = [])); a.push(g, j); } }
      this._first = m;
    }
    return this._first.get(ch) || null;
  };

  /* ================= 使用者學過的詞（記憶體版；ime.js 會換成存 localStorage 的） ================= */
  function MemUser() { this.m = new Map(); }
  MemUser.prototype.get = function (py) { return this.m.get(py) || null; };
  MemUser.prototype.add = function (py, w) { var a = this.m.get(py); if (!a) this.m.set(py, (a = [])); for (var i = 0; i < a.length; i++) if (a[i][0] === w) { a[i][1]++; return; } a.push([w, 1]); };
  MemUser.prototype.hasPrefix = function (py) { var it = this.m.keys(), k; while (!(k = it.next()).done) if (k.value.length > py.length && k.value.slice(0, py.length + 1) === py + "'") return true; return false; };
  var userCost = function (n) { return Math.max(8, 40 - Math.min(n, 6) * 5); };
  /* 學過的「單字」放在整句裡時的代價：只比詞庫原本的便宜一點（挑一次 −5，最多 −20），不是直接變成最便宜。
     在／再、的／得、做／坐 這種同音字要看前後文；挑過幾次「再」就讓每一句的 zai 都變成「再」反而更常錯。
     （單獨打那個音時照舊：挑過的排第一；兩個字以上學過的詞也照舊優先。） */
  var userCostIn = function (n, lexCost) { return Math.max(userCost(n), lexCost - 5 * Math.min(n, 4)); };

  /* ================= 整句轉換 =================
     圖：nodes 0..n；edges[i] = [{ to, id（完整音節）或 0, set（旗標陣列，id=0 時用）, ch（聲母第一個字母）, tone（0＝沒指定）, pen }] */
  function Conv(lex, opt) {
    this.lex = lex; this.opt = opt || {};
    this.user = this.opt.user || new MemUser();
    this.hansOut = this.opt.script === 'hans';
  }
  Conv.prototype.setScript = function (s) { this.hansOut = s === 'hans'; };
  Conv.prototype.out = function (g, j) { return this.hansOut ? this.lex.hans(g, j) : this.lex.text(g, j); };

  /* 從 start 出發，列出所有對得上的（終點, 組）；cb(to, g, units, pen, keyStr 或 '') */
  Conv.prototype._walk = function (edges, start, cb) {
    var lex = this.lex, user = this.user, units = [];
    var rec = function (node, key, letters, exact, pen) {
      var es = edges[node]; if (!es) return;
      for (var x = 0; x < es.length; x++) {
        var e = es[x], ex = exact && e.id > 0, k2 = ex ? key + String.fromCharCode(e.id) : '', l2 = letters + e.ch, p2 = pen + e.pen;
        units.push(e);
        var go = units.length < MAXW;
        if (ex) {
          var g = lex.find(k2);
          cb(e.to, g, units, p2, k2);
          if (go && !lex.hasPrefix(k2) && !(user.hasPrefix && user.hasPrefix(lex.pyKey(k2)))) go = false;
        } else {
          var b = lex.ini(l2);
          if (b) {
            for (var y = 0; y < b.length; y++) {
              var gg = b[y], kk = lex.keys[gg], ok = true;
              for (var u = 0; u < units.length; u++) { var un = units[u], sid = kk.charCodeAt(u); if (un.id > 0 ? un.id !== sid && !(un.set && un.set[sid]) : !un.set[sid]) { ok = false; break; } }
              if (ok) cb(e.to, gg, units, p2, '');
            }
          }
          if (units.length >= 6) go = false;
        }
        if (go) rec(e.to, k2, l2, ex, p2);
        units.pop();
      }
    };
    rec(start, '', '', true, 0);
  };
  /* 聲調對不上的代價；-1＝排除（單字、指定了聲調卻不同） */
  Conv.prototype._tonePen = function (g, j, units, strict) {
    var lex = this.lex, n = lex.klen[g], c = lex.cstart[g] + j * n, bad = 0, any = false;
    for (var i = 0; i < n; i++) { var t = units[i].tone; if (t) { any = true; if (lex.tone[c + i] !== t) bad++; } }
    if (!any || !bad) return 0;
    if (n === 1 && strict) return -1;
    return bad * PEN_TONE;
  };
  var nodeOf = function (u) { return u.to; };
  Conv.prototype.search = function (G, left) {
    if (this.lex.bi && this.opt.bigram !== false) return this._searchBi(G, left || 0);
    var lex = this.lex, self = this, n = G.n, edges = G.edges, hasTone = !!G.tones;
    var best = new Float64Array(n + 1).fill(Infinity), back = new Array(n + 1).fill(null);
    best[0] = 0;
    var firsts = [];   // 從 0 出發的所有（詞）候選
    for (var i = 0; i < n; i++) {
      if (best[i] === Infinity) continue;
      var base = best[i], got = false;
      var visit = function (strict) {
        self._walk(edges, i, function (to, g, units, pen, key) {
          var py = key ? lex.pyKey(key) : '', ul = key ? self.user.get(py) : null, x, w, j, c, tp;
          if (ul) for (x = 0; x < ul.length; x++) {   // 學過的詞
            w = ul[x][0]; c = userCost(ul[x][1]) + pen;
            got = true;
            var cp = c;   // 走整句時的代價（單字另外算，見 userCostIn）
            if (!pen && w.length === 1 && g >= 0) for (j = 0; j < lex.gcnt[g]; j++) if (lex.text(g, j) === w) { cp = userCostIn(ul[x][1], lex.cost[lex.wstart[g] + j]); break; }
            if (base + cp + PEN_WORD < best[to]) { best[to] = base + cp + PEN_WORD; back[to] = { from: i, t: self.hansOut ? lex.toHans(w) : w, w: w, py: py, cost: c, nodes: units.map(nodeOf) }; }
            if (i === 0) firsts.push({ t: self.hansOut ? lex.toHans(w) : w, w: w, len: to, py: py, cost: c, rank: c - 12 * (w.length - 1), user: true });
          }
          if (g < 0) return;
          var cnt = lex.gcnt[g], ws = lex.wstart[g];
          for (j = 0; j < cnt; j++) {
            c = lex.cost[ws + j] + pen;
            if (i > 0 && base + c + PEN_WORD >= best[to]) break;   // 組內依代價排序：後面的只會更貴
            if (self.hansOut && (lex.flag[ws + j] & 1)) continue;
            tp = hasTone ? self._tonePen(g, j, units, strict) : 0;
            if (tp < 0) continue;
            c += tp; got = true;
            if (base + c + PEN_WORD < best[to]) { best[to] = base + c + PEN_WORD; back[to] = { from: i, g: g, j: j, cost: c, nodes: units.map(nodeOf) }; }
            if (i === 0) firsts.push({ g: g, j: j, len: to, cost: c, rank: c + (pen ? 30 : 0) - 12 * (lex.klen[g] - 1) });
          }
        });
      };
      visit(true);
      if (!got && hasTone) visit(false);   // 這個聲調沒有字：放寬（不要讓整串卡住）
    }
    /* 走得到的最遠處 */
    var end = n; while (end > 0 && best[end] === Infinity) end--;
    var bound = new Set(); var path = []; for (var p = end; p > 0;) { var b = back[p]; b.nodes.forEach(function (x) { bound.add(x); }); path.unshift({ from: b.from, to: p, t: b.t || self.out(b.g, b.j), w: b.w || lex.text(b.g, b.j), py: b.py || lex.pyKey(lex.keys[b.g]), g: b.g, j: b.j }); p = b.from; }
    return { end: end, path: path, firsts: firsts, cost: best[end], bound: bound };
  };
  /* 有上下文詞組（lex.bi）時的整句轉換：每個位置不只記「到這裡最便宜多少」，而是記「以哪個詞結尾、多少」的幾種可能；
     下一個詞的代價 = 詞庫的代價 ＋ 前一個詞的「離開」代價 − 兩個詞的搭配加分（沒有這一對就是 0）。
     「離開」代價（bi.out）：前一個詞後面常接的就是那幾個詞的話，接沒看過的詞要多付一點（算在狀態的 eff 裡）。
     left＝輸入最前面接的是什麼（句首、剛選好的詞、輸入框裡游標前的詞）；0＝不知道。 */
  var byEff = function (a, b) { return a.eff - b.eff; };
  Conv.prototype._searchBi = function (G, left) {
    var lex = this.lex, bi = lex.bi, self = this, n = G.n, edges = G.edges, hasTone = !!G.tones;
    var vid = bi.vid, start = bi.start, w2 = bi.w2, bon = bi.bon, out = bi.out, maxIn = bi.maxIn, suf = bi.suf, cost = lex.cost;
    var bonus = function (a, b) {   // 這一列（前詞 a）裡找後詞 b：二分搜尋
      var lo = start[a], hi = start[a + 1] - 1, m, x;
      while (lo <= hi) { m = (lo + hi) >> 1; x = w2[m]; if (x === b) return bon[m]; if (x < b) lo = m + 1; else hi = m - 1; }
      return 0;
    };
    var best = new Float64Array(n + 1).fill(Infinity), states = new Array(n + 1).fill(null);
    best[0] = 0; states[0] = [{ v: left, cost: 0, eff: 0, ps: null }];
    var firsts = [], i = 0, S = null, nS = 0, base = 0, pc = 0, ps = null;
    var put = function (to, st) {
      var T = states[to] || (states[to] = []);
      if (st.cost < best[to]) best[to] = st.cost;
      if (!st.v) {   // 沒有搭配資料的詞：對後面沒有影響，只留最便宜的一個
        if (T.z) { if (st.cost < T.z.cost) { T[T.zi] = st; T.z = st; } return; }
        T.z = st; T.zi = T.length;
      }
      T.push(st);
    };
    var pred = function (v) {   // 前面接哪一種結尾最划算 → pc（代價）、ps（那個狀態）
      pc = base; ps = S[0];
      if (!v) return;
      var mi = maxIn[v];
      for (var x = 0; x < nS; x++) { var q = S[x]; if (q.eff - mi >= pc) break; if (q.v) { var c = q.eff - bonus(q.v, v); if (c < pc) { pc = c; ps = q; } } }
    };
    for (i = 0; i < n; i++) {
      S = states[i]; if (!S) continue;
      for (var a = 0; a < S.length; a++) S[a].eff = S[a].cost + out[S[a].v];
      if (S.length > 1) {   // 依代價排好；差太多的、同一個詞重複的丟掉；最多留 BI_KEEP 種
        S.sort(byEff);
        var kept = [S[0]], lim = S[0].eff + BI_BEAM;
        for (a = 1; a < S.length && kept.length < BI_KEEP; a++) {
          var sa = S[a], dup = false; if (sa.eff >= lim) break;
          for (var b = 0; b < kept.length; b++) if (kept[b].v === sa.v) { dup = true; break; }
          if (!dup) kept.push(sa);
        }
        S = states[i] = kept;
      }
      nS = S.length; base = S[0].eff;
      var got = false;
      var visit = function (strict) {
        self._walk(edges, i, function (to, g, units, pen, key) {
          var py = key ? lex.pyKey(key) : '', ul = key ? self.user.get(py) : null, x, w, j, c, tp, v, wi, nd = null, total;
          var cnt = g < 0 ? 0 : lex.gcnt[g], ws = g < 0 ? 0 : lex.wstart[g];
          if (ul) for (x = 0; x < ul.length; x++) {   // 學過的詞（詞庫裡也有這個寫法的話，沿用它的搭配資料；單字的代價見 userCostIn）
            w = ul[x][0]; c = userCost(ul[x][1]) + pen; v = 0; var cp = c;
            if (!pen) for (j = 0; j < cnt; j++) if (lex.text(g, j) === w) { v = vid[ws + j]; if (w.length === 1) cp = userCostIn(ul[x][1], cost[ws + j]); break; }
            got = true; pred(v); total = pc + cp + PEN_WORD;
            if (total < best[to] + BI_BEAM) put(to, { v: v, cost: total, ps: ps, from: i, to: to, t: self.hansOut ? lex.toHans(w) : w, w: w, py: py, nd: nd || (nd = units.map(nodeOf)) });
            if (i === 0) firsts.push({ t: self.hansOut ? lex.toHans(w) : w, w: w, len: to, py: py, cost: c, rank: c + pc - 12 * (w.length - 1), user: true });
          }
          for (j = 0; j < cnt; j++) {
            wi = ws + j;
            /* 組內依代價排序。簡拼／沒打完的那格照舊（不比現在最好的便宜就停）；完整音節的要算上「最多能加的分」才停 */
            if (i > 0 && (pen ? cost[wi] + pen + base + PEN_WORD >= best[to] : suf[wi] + base + PEN_WORD >= best[to] + BI_BEAM)) break;
            v = pen ? 0 : vid[wi]; c = cost[wi] + pen;   // 簡拼／沒打完的詞是猜的：不拿上下文幫它加分，也不拿它當後面的上下文
            if (i > 0 && c - maxIn[v] + base + PEN_WORD >= best[to] + BI_BEAM) continue;
            if (self.hansOut && (lex.flag[wi] & 1)) continue;
            tp = hasTone ? self._tonePen(g, j, units, strict) : 0;
            if (tp < 0) continue;
            c += tp; got = true;
            pred(v); total = pc + c + PEN_WORD;
            if (total < best[to] + BI_BEAM) put(to, { v: v, cost: total, ps: ps, from: i, to: to, g: g, j: j, nd: nd || (nd = units.map(nodeOf)) });
            if (i === 0) firsts.push({ g: g, j: j, len: to, cost: c, rank: c + pc + (pen ? 30 : 0) - 12 * (lex.klen[g] - 1) });
          }
        });
      };
      visit(true);
      if (!got && hasTone) visit(false);
    }
    var end = n; while (end > 0 && !states[end]) end--;
    var bound = new Set(), path = [], st = null, addB = function (x) { bound.add(x); };
    if (end > 0) { S = states[end]; st = S[0]; for (i = 1; i < S.length; i++) if (S[i].cost < st.cost) st = S[i]; }
    for (; st && st.ps; st = st.ps) { st.nd.forEach(addB); path.unshift({ from: st.from, to: st.to, t: st.t || self.out(st.g, st.j), w: st.w || lex.text(st.g, st.j), py: st.py || lex.pyKey(lex.keys[st.g]), g: st.g, j: st.j }); }
    return { end: end, path: path, firsts: firsts, cost: best[end], bound: bound };
  };
  /* 簡拼的第一個聲母可能帶出數千個詞。代價是密集整數時，先按代價排序，
     再按切法、長度分組。兩次都倒著填，讓同分詞保留詞庫和使用者學習的順序。
     候選少、代價範圍太大或有小數時沿用下方的比較函式。 */
  function rankFirst(fs, preferred) {
    var n = fs.length, i, f, min = Infinity, max = -Infinity, last = 0;
    if (n < 192) return false;
    for (i = 0; i < n; i++) {
      f = fs[i];
      if (!Number.isSafeInteger(f.rank) || f.len < 0 || f.len > 128 || f.len >= preferred.length || f.len !== (f.len | 0)) return false;
      if (f.rank < min) min = f.rank;
      if (f.rank > max) max = f.rank;
      if (f.len > last) last = f.len;
    }
    var width = max - min + 1;
    if (width > 2048 || width > n * 3) return false;
    var ranks = new Uint32Array(width), groups = new Uint32Array(2 * (last + 1)), scratch = new Array(n);
    for (i = 0; i < n; i++) {
      f = fs[i];
      ranks[f.rank - min]++;
      groups[(preferred[f.len] ? 0 : last + 1) + last - f.len]++;
    }
    for (i = 1; i < width; i++) ranks[i] += ranks[i - 1];
    for (i = 1; i < groups.length; i++) groups[i] += groups[i - 1];
    for (i = n - 1; i >= 0; i--) {
      f = fs[i];
      scratch[--ranks[f.rank - min]] = f;
    }
    for (i = n - 1; i >= 0; i--) {
      f = scratch[i];
      fs[--groups[(preferred[f.len] ? 0 : last + 1) + last - f.len]] = f;
    }
    return true;
  }
  /* 候選清單：整句 → 從頭開始的詞（吃掉越多輸入的越前面，同樣長度依代價）→ 去掉重複 */
  Conv.prototype.candidates = function (G, limit, left) {
    var lex = this.lex, r = this.search(G, left), out = [], seen = new Set(), self = this, i;
    var push = function (c) { if (!c.t || seen.has(c.t)) return; seen.add(c.t); out.push(c); };   // 同一個詞只留吃掉最多輸入的那一個（清單已依長度排序）
    if (r.path.length > 1) push({ t: r.path.map(function (x) { return x.t; }).join(''), len: r.end, parts: r.path, sentence: true });
    /* 先排「切法和整句一樣」的詞（jin'tian 的 今天、今），再排別種切法的（jin'ti'an 的 浸提） */
    var fs = r.firsts, preferred = new Uint8Array(G.n + 1);
    r.bound.forEach(function (end) { preferred[end] = 1; });
    if (!rankFirst(fs, preferred)) fs.sort(function (a, b) { return preferred[b.len] - preferred[a.len] || b.len - a.len || a.rank - b.rank; });
    for (i = 0; i < fs.length && out.length < (limit || 240); i++) {
      var f = fs[i];
      if (f.user) push({ t: f.t, w: f.w, len: f.len, py: f.py, user: true });
      else {
        var text = self.out(f.g, f.j);
        if (!text || seen.has(text)) continue;
        seen.add(text);
        out.push({ t: text, w: self.hansOut ? lex.text(f.g, f.j) : text, len: f.len, py: lex.pyKey(lex.keys[f.g]), g: f.g, j: f.j });
      }
    }
    return { list: out, best: r };
  };
  /* 選了候選之後記起來 */
  Conv.prototype.learn = function (c) {
    if (!c || this.opt.learn === false) return;
    if (c.parts) {   // 整句候選：裡面兩個字以上的詞記起來；單字不記（那是照前後文挑的，不是使用者特地選的——記了會把別句帶歪）
      for (var i = 0; i < c.parts.length; i++) if (c.parts[i].w.length > 1) this.user.add(c.parts[i].py, c.parts[i].w);
      return;
    }
    if (c.py && c.w) this.user.add(c.py, c.w);
  };
  Conv.prototype.learnPhrase = function (picks) {   // 分好幾次選出來的一句：整句記成一個詞（最多 8 個字）
    if (this.opt.learn === false || picks.length < 2) return;
    var w = '', py = [], i, j;
    for (i = 0; i < picks.length; i++) { var c = picks[i]; if (c.parts) for (j = 0; j < c.parts.length; j++) { w += c.parts[j].w; py.push(c.parts[j].py); } else if (c.py && c.w) { w += c.w; py.push(c.py); } else return; }
    if (w.length >= 2 && w.length <= MAXW) this.user.add(py.join("'"), w);
  };
  /* 聯想：接在 text 後面最可能的字詞。
     補完：詞庫裡以 text 最後 1–3 個字開頭的詞，取後半（吃 → 吃飯 的「飯」）。
     有上下文詞組時再加「最後一個詞後面最常接的詞」（今天 → 是、早上、晚上）。兩種排在一起，比的是「連同前面那個詞一起」的代價：
       補完＝那個長詞本身的代價；接詞＝前詞的代價＋離開＋後詞的代價−加分＋PEN_WORD。 */
  Conv.prototype.predict = function (text, limit) {
    var lex = this.lex, out = [], seen = new Set(), hans = this.hansOut, self = this, k;
    text = String(text || ''); if (!text) return out;
    limit = limit || 12;
    var tail = text.slice(-3), found = [];
    for (var L = Math.min(3, tail.length); L >= 1; L--) {
      var ctx = tail.slice(-L), firstCode = ctx.charCodeAt(0), codes = [firstCode], i;
      if (hans) for (i = 0x3400; i < 0xA000; i++) if (lex.t2s[i] === firstCode) codes.push(i);   // 簡體的字可能對到好幾個繁體字
      for (var q = 0; q < codes.length; q++) {
        var a = lex.startsWith(codes[q]); if (!a) continue;
        for (i = 0; i < a.length; i += 2) {
          var g = a[i], j = a[i + 1], n = lex.klen[g]; if (n <= L) continue;
          var t = self.out(g, j); if (!t || t.slice(0, L) !== ctx) continue;
          found.push({ t: t.slice(L), cost: lex.cost[lex.wstart[g] + j] - L * 12, L: L });
        }
      }
    }
    var bi = lex.bi, last = bi && this.opt.bigram !== false ? lex.ctxWord(text) : null;
    if (last && last.v > 1) {
      var rep = lex.biRep(), lw = last.len, cw = lex.cost[rep[last.v]], base = cw + bi.out[last.v] + PEN_WORD, wi, c, f;
      var costOf = function (str) { var v = bi.txt.get(str); return v > 1 && rep[v] >= 0 ? lex.cost[rep[v]] : -1; };
      for (k = 0; k < found.length; k++) {
        f = found[k]; c = f.cost + f.L * 12;   // 那個長詞本身的代價
        if (f.L >= lw) f.cost = c - (f.L - lw) * 12;
        else { var pc = costOf(text.slice(-lw, -f.L)); f.cost = c + (pc < 0 ? 90 : pc) + PEN_WORD; }   // 會把剛打的詞拆開（今天＋氣＝今｜天氣）：連前半一起算，自然排到後面
      }
      /* 這個詞後面的每一對：只挑最好的 K 個出來（一列可能有幾千個，不整列排序） */
      var K = 3 * limit, topW = [], topC = [], m;
      for (k = bi.start[last.v]; k < bi.start[last.v + 1]; k++) {
        wi = rep[bi.w2[k]]; if (wi < 0 || (hans && (lex.flag[wi] & 1))) continue;
        c = lex.cost[wi] - bi.bon[k];
        if (topW.length === K && c >= topC[K - 1]) continue;
        for (m = Math.min(topW.length, K - 1); m > 0 && (topC[m - 1] > c || (topC[m - 1] === c && topW[m - 1] > wi)); m--) { topC[m] = topC[m - 1]; topW[m] = topW[m - 1]; }
        topC[m] = c; topW[m] = wi;
      }
      var head = lw > 1 ? costOf(text.slice(-lw, -1)) : -1, lastCh = text.charAt(text.length - 1);
      for (k = 0; k < topW.length; k++) {
        var lo = 0, hi = lex.G - 1, gg = 0;   // 第幾筆 → 第幾組
        wi = topW[k];
        while (lo <= hi) { var mid = (lo + hi) >> 1; if (lex.wstart[mid] <= wi) { gg = mid; lo = mid + 1; } else hi = mid - 1; }
        t = self.out(gg, wi - lex.wstart[gg]); if (!t) continue;
        /* 語料斷詞時切錯邊的（你好｜像 其實是 你｜好像）：另一種切法也說得通的就不拿來聯想 */
        if (head >= 0) { c = costOf(lastCh + t); if (c >= 0 && head + c <= cw + lex.cost[wi] + 25) continue; }
        found.push({ t: t, cost: base + topC[k] - (lw > 1 ? 12 : 0), L: 0 });   // 前詞是兩個字以上時多信一點語料（詞庫裡的長詞代價比較粗）
      }
    }
    found.sort(function (x, y) { return x.cost - y.cost; });
    for (k = 0; k < found.length && out.length < limit; k++) if (found[k].t && !seen.has(found[k].t)) { seen.add(found[k].t); out.push({ t: found[k].t, predict: true }); }
    return out;
  };

  /* ================= 拼音：字母 → 音節格 ================= */
  var ABBR = 'bpmfdtnlgkhjqxzcsryw';
  function pinyinGraph(lex, raw) {
    /* raw 只含 a–z 與 '；回傳 { n, edges, map }：節點＝去掉 ' 之後的字母位置；map[i]＝第 i 個節點在 raw 裡的位置 */
    var s = '', cut = new Set(), map = [], i, L;
    for (i = 0; i < raw.length; i++) { if (raw[i] === "'") cut.add(s.length); else { map.push(i); s += raw[i]; } }
    map.push(raw.length);
    var n = s.length, edges = new Array(n);
    var crosses = function (a, b) { var it = cut.values(), v; while (!(v = it.next()).done) if (v.value > a && v.value < b) return true; return false; };
    var nextCut = function (a) { var m = n, it = cut.values(), v; while (!(v = it.next()).done) if (v.value > a && v.value < m) m = v.value; return m; };
    for (i = 0; i < n; i++) {
      var es = [], lim = Math.min(6, nextCut(i) - i);
      for (L = lim; L >= 1; L--) {
        var part = s.substr(i, L), id = lex.sid.get(part === 'lue' ? 'lve' : part === 'nue' ? 'nve' : part);
        if (id) es.push({ to: i + L, id: id, set: null, ch: lex.syl[id][0], tone: 0, pen: 0 });
      }
      /* 最後一個音節沒打完（一路到結尾、中間沒有 '）*/
      if (!crosses(i, n) && n - i <= 5) {
        var tail = s.slice(i), f = lex.preSet(tail), any = false, exactId = lex.sid.get(tail) || 0;
        if (f !== lex._noMatch) for (var q = 1; q < f.length; q++) if (f[q] && q !== exactId) { any = true; break; }
        if (any) es.push({ to: n, id: 0, set: f, ch: tail[0], tone: 0, pen: tail.length === 1 || tail === 'zh' || tail === 'ch' || tail === 'sh' ? PEN_ABBR - 10 : exactId ? PEN_PART + 26 : PEN_PART });   // 已經是完整音節（re）時，往更長的音節（ren）猜要多扣
      }
      /* 簡拼：只打聲母（不是最後一格才需要；最後一格上面已經處理） */
      if (ABBR.indexOf(s[i]) >= 0) {
        var two = (s[i] === 'z' || s[i] === 'c' || s[i] === 's') && s[i + 1] === 'h' && !cut.has(i + 1);
        if (two && i + 2 < n) es.push({ to: i + 2, id: 0, set: lex.preSet(s.substr(i, 2)), ch: s[i], tone: 0, pen: PEN_ABBR });
        if (i + 1 < n) es.push({ to: i + 1, id: 0, set: lex.preSet(s[i]), ch: s[i], tone: 0, pen: PEN_ABBR + (two ? 6 : 0) });
      }
      edges[i] = es;
    }
    return { n: n, edges: edges, map: map, s: s };
  }

  /* 共用的組字狀態（拼音與注音都用）：已選好的片段 fixed、其餘交給 graph() 重新算 */
  function Composer(conv) { this.conv = conv; this.fixed = []; this.cands = []; this.best = null; this.pred = []; this.last = ''; }
  Composer.prototype.result = function (commit, handled, extra) {
    var o = { preedit: this.preedit(), candidates: this.composing() ? this.cands : this.pred, commit: commit || '', handled: handled !== false, composing: this.composing(), predicting: !this.composing() && this.pred.length > 0 };
    if (extra) for (var k in extra) o[k] = extra[k];
    return o;
  };
  Composer.prototype.refresh = function () {
    if (!this.pending()) { this.cands = []; this.best = null; return; }
    var G = this.graph(), r = this.conv.candidates(G, 240, this.left());
    this.G = G; this.cands = r.list; this.best = r.best;
  };
  /* 這次要轉換的輸入前面接的是什麼詞（給上下文詞組用）：剛選好的那一段的最後一個詞；沒有就看剛送出／游標前的文字 */
  Composer.prototype.left = function () {
    var lex = this.conv.lex, bi = lex.bi; if (!bi || this.conv.opt.bigram === false) return 0;
    var f = this.fixed.length ? this.fixed[this.fixed.length - 1] : null;
    if (!f) return lex.ctxOf(this.last);
    if (f.parts) f = f.parts[f.parts.length - 1];
    if (f.g >= 0 && f.j >= 0) return bi.vid[lex.wstart[f.g] + f.j];
    return lex.ctxOf(f.w || f.t);
  };
  Composer.prototype.finish = function () {   // 全部選完：送出
    var t = this.fixed.map(function (c) { return c.t; }).join('');
    this.conv.learnPhrase(this.fixed);
    this.clear(); this.last = t;
    this.pred = this.conv.opt.predict === false ? [] : this.conv.predict(t, 12);
    return t;
  };
  Composer.prototype.pick = function (i) {
    if (!this.composing()) {   // 聯想詞
      var p = this.pred[i]; if (!p) return this.result('', false);
      this.last = (this.last + p.t).slice(-6); this.pred = this.conv.predict(this.last, 12);
      return this.result(p.t, true);
    }
    var c = this.cands[i]; if (!c) return this.result('', true);
    this.conv.learn(c);
    this.fixed.push(c); this.consume(c.len);
    if (!this.pending()) return this.result(this.finish(), true);
    this.refresh();
    return this.result('', true);
  };
  Composer.prototype.reset = function () { this.clear(); this.pred = []; this.last = ''; return this.result('', true); };
  Composer.prototype.setContext = function (text) { this.last = String(text || '').slice(-6); };

  /* ================= 拼音引擎 ================= */
  function Pinyin(lex, opt) { this.conv = new Conv(lex, opt); Composer.call(this, this.conv); this.lex = lex; this.raw = ''; }
  Pinyin.prototype = Object.create(Composer.prototype);
  Pinyin.prototype.name = 'pinyin';
  Pinyin.prototype.clear = function () { this.raw = ''; this.fixed = []; this.cands = []; this.best = null; };
  Pinyin.prototype.pending = function () { return this.raw.length > 0; };
  Pinyin.prototype.composing = function () { return this.raw.length > 0 || this.fixed.length > 0; };
  Pinyin.prototype.graph = function () { return pinyinGraph(this.lex, this.raw); };
  Pinyin.prototype.consume = function (len) { this.fixed[this.fixed.length - 1].rawLen = this.G.map[len]; this.raw = this.raw.slice(this.G.map[len]).replace(/^'+/, ''); this.fixed[this.fixed.length - 1].rawStr = this._rawBefore; };
  Pinyin.prototype.preedit = function () {
    if (!this.composing()) return '';
    var t = this.fixed.map(function (c) { return c.t; }).join('');
    if (!this.raw) return t;
    /* 依最佳路徑把字母分段顯示（ni'hao） */
    var G = this.G, r = this.best, segs = [], pos = 0, i;
    if (G && r && r.path.length) {
      var cutAt = [], path = r.path;
      for (i = 0; i < path.length; i++) {
        var ids = path[i].py.split("'"), a = path[i].from, b = path[i].to, sub = G.s.slice(a, b), p = 0, k;
        /* 詞內的音節邊界：完整音節照長度切；簡拼／沒打完的那格照聲母切 */
        for (k = 0; k < ids.length - 1; k++) {
          var sy = ids[k], take = sub.substr(p, sy.length) === sy ? sy.length : (sy === 'lve' || sy === 'nve') && sub.substr(p, 3) === sy[0] + 'ue' ? 3 : (/^[zcs]h/.test(sub.substr(p)) && /^[zcs]h/.test(sy) ? 2 : 1);
          p += take; cutAt.push(a + p);
        }
        cutAt.push(b);
      }
      var s = G.s;
      for (i = 0; i < cutAt.length; i++) { segs.push(s.slice(pos, cutAt[i])); pos = cutAt[i]; }
      if (pos < s.length) segs.push(s.slice(pos));
      return t + segs.filter(Boolean).join("'");
    }
    return t + this.raw;
  };
  Pinyin.prototype.feed = function (key) {
    if (key === 'BS') {
      if (this.raw) { this.raw = this.raw.slice(0, -1); this.refresh(); if (!this.composing()) this.pred = []; return this.result('', true); }
      if (this.fixed.length) { var c = this.fixed.pop(); this.raw = (c.rawStr || '').slice(0, c.rawLen).replace(/'+$/, ''); this.refresh(); return this.result('', true); }   // 退回上一次選的那一段，變回拼音
      if (this.pred.length) { this.pred = []; this.last = ''; }
      return this.result('', false);
    }
    if (key === 'SPACE') { if (this.composing()) return this.cands.length ? this.pick(0) : this.result(this.flushRaw(), true); this.pred = []; return this.result('', false); }
    if (key === 'ENTER') { if (this.composing()) return this.result(this.flushRaw(), true); this.pred = []; return this.result('', false); }
    if (key === 'ESC') return this.reset();
    if (/^[a-z]$/.test(key) || (key === "'" && this.raw && this.raw.slice(-1) !== "'")) {
      if (this.raw.length >= 48) return this.result('', true);
      this.pred = []; this.raw += key; this.refresh(); return this.result('', true);
    }
    if (key === "'" && this.composing()) return this.result('', true);   // 組字中多按的分隔號：不理它
    /* 其他字（標點、數字、大寫）：先把第一個候選送出，再接這個字 */
    var out = '';
    if (this.composing()) out = this.cands.length ? this.commitFirst() : this.flushRaw();
    this.pred = []; this.last = '';
    return this.result(out + key, true);
  };
  Pinyin.prototype.flushRaw = function () { var t = this.fixed.map(function (c) { return c.t; }).join('') + this.raw.replace(/'/g, ''); this.clear(); this.pred = []; return t; };
  Pinyin.prototype.commitFirst = function () {   // 一路選第一個候選直到選完
    var guard = 0;
    while (this.pending() && this.cands.length && guard++ < 40) { var c = this.cands[0]; this.conv.learn(c); this._rawBefore = this.raw; this.fixed.push(c); this.consume(c.len); this.refresh(); }
    var t = this.fixed.map(function (x) { return x.t; }).join('') + this.raw; this.clear(); return t;
  };
  var pinyinPick = Composer.prototype.pick;
  Pinyin.prototype.pick = function (i) { this._rawBefore = this.raw; return pinyinPick.call(this, i); };

  /* ================= 注音 ================= */
  var ZY_INI = { b: 'ㄅ', p: 'ㄆ', m: 'ㄇ', f: 'ㄈ', d: 'ㄉ', t: 'ㄊ', n: 'ㄋ', l: 'ㄌ', g: 'ㄍ', k: 'ㄎ', h: 'ㄏ', j: 'ㄐ', q: 'ㄑ', x: 'ㄒ', zh: 'ㄓ', ch: 'ㄔ', sh: 'ㄕ', r: 'ㄖ', z: 'ㄗ', c: 'ㄘ', s: 'ㄙ' };
  var ZY_FIN = { a: 'ㄚ', o: 'ㄛ', e: 'ㄜ', ai: 'ㄞ', ei: 'ㄟ', ao: 'ㄠ', ou: 'ㄡ', an: 'ㄢ', en: 'ㄣ', ang: 'ㄤ', eng: 'ㄥ', er: 'ㄦ',
    i: 'ㄧ', ia: 'ㄧㄚ', io: 'ㄧㄛ', ie: 'ㄧㄝ', iao: 'ㄧㄠ', iu: 'ㄧㄡ', ian: 'ㄧㄢ', in: 'ㄧㄣ', iang: 'ㄧㄤ', ing: 'ㄧㄥ',
    u: 'ㄨ', ua: 'ㄨㄚ', uo: 'ㄨㄛ', uai: 'ㄨㄞ', ui: 'ㄨㄟ', uan: 'ㄨㄢ', un: 'ㄨㄣ', uang: 'ㄨㄤ', ong: 'ㄨㄥ',
    v: 'ㄩ', ve: 'ㄩㄝ', van: 'ㄩㄢ', vn: 'ㄩㄣ', iong: 'ㄩㄥ' };
  var ZY_YW = { yi: 'ㄧ', ya: 'ㄧㄚ', yo: 'ㄧㄛ', ye: 'ㄧㄝ', yao: 'ㄧㄠ', you: 'ㄧㄡ', yan: 'ㄧㄢ', yin: 'ㄧㄣ', yang: 'ㄧㄤ', ying: 'ㄧㄥ', yong: 'ㄩㄥ', yu: 'ㄩ', yue: 'ㄩㄝ', yuan: 'ㄩㄢ', yun: 'ㄩㄣ',
    wu: 'ㄨ', wa: 'ㄨㄚ', wo: 'ㄨㄛ', wai: 'ㄨㄞ', wei: 'ㄨㄟ', wan: 'ㄨㄢ', wen: 'ㄨㄣ', wang: 'ㄨㄤ', weng: 'ㄨㄥ' };
  function py2zy(s) {
    if (ZY_YW[s]) return ZY_YW[s];
    var m = /^(zh|ch|sh|[bpmfdtnlgkhjqxrzcs])?(.*)$/.exec(s), ini = m[1] || '', fin = m[2];
    if (!fin) return '';
    if (ini && fin === 'i' && /^(zh|ch|sh|r|z|c|s)$/.test(ini)) return ZY_INI[ini];
    if (/^[jqx]$/.test(ini) && fin[0] === 'u') fin = 'v' + fin.slice(1);
    if (fin === 'ue') fin = 've';
    var f = ZY_FIN[fin]; if (!f) return '';
    return (ini ? ZY_INI[ini] : '') + f;
  }
  var ZY_TONE = { 'ˉ': 1, 'ˊ': 2, 'ˇ': 3, 'ˋ': 4, '˙': 5 }, ZY_MARK = ['', '', 'ˊ', 'ˇ', 'ˋ', '˙'];
  var ZY_SLOT = {}; 'ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙ'.split('').forEach(function (c) { ZY_SLOT[c] = 0; }); 'ㄧㄨㄩ'.split('').forEach(function (c) { ZY_SLOT[c] = 1; }); 'ㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦ'.split('').forEach(function (c) { ZY_SLOT[c] = 2; });
  /* 大千式（標準）鍵位：實體鍵盤的鍵 → 注音符號（螢幕鍵盤直接送符號，這張表給實體鍵盤與測試用） */
  var DAQIAN = { '1': 'ㄅ', q: 'ㄆ', a: 'ㄇ', z: 'ㄈ', '2': 'ㄉ', w: 'ㄊ', s: 'ㄋ', x: 'ㄌ', e: 'ㄍ', d: 'ㄎ', c: 'ㄏ', r: 'ㄐ', f: 'ㄑ', v: 'ㄒ', '5': 'ㄓ', t: 'ㄔ', g: 'ㄕ', b: 'ㄖ', y: 'ㄗ', h: 'ㄘ', n: 'ㄙ',
    u: 'ㄧ', j: 'ㄨ', m: 'ㄩ', '8': 'ㄚ', i: 'ㄛ', k: 'ㄜ', ',': 'ㄝ', '9': 'ㄞ', o: 'ㄟ', l: 'ㄠ', '.': 'ㄡ', '0': 'ㄢ', p: 'ㄣ', ';': 'ㄤ', '/': 'ㄥ', '-': 'ㄦ', '3': 'ˇ', '4': 'ˋ', '6': 'ˊ', '7': '˙', ' ': 'ˉ' };
  var ZY_ROWS = ['ㄅㄉˇˋㄓˊ˙ㄚㄞㄢㄦ', 'ㄆㄊㄍㄐㄔㄗㄧㄛㄟㄣ', 'ㄇㄋㄎㄑㄕㄘㄨㄜㄠㄤ', 'ㄈㄌㄏㄒㄖㄙㄩㄝㄡㄥ'];

  function Zhuyin(lex, opt) {
    this.conv = new Conv(lex, opt); Composer.call(this, this.conv); this.lex = lex; this.units = [];
    if (!lex._zy) {   // 注音 → 音節編號；注音開頭 → 旗標
      lex._zy = new Map(); lex._zyOf = [''];
      for (var i = 1; i < lex.syl.length; i++) { var z = py2zy(lex.syl[i]); lex._zyOf[i] = z; if (z && !lex._zy.has(z)) lex._zy.set(z, i); }
      lex._zyPre = new Map();
    }
  }
  Zhuyin.prototype = Object.create(Composer.prototype);
  Zhuyin.prototype.name = 'zhuyin';
  Zhuyin.prototype.clear = function () { this.units = []; this.fixed = []; this.cands = []; this.best = null; };
  Zhuyin.prototype.pending = function () { return this.units.length > 0; };
  Zhuyin.prototype.composing = function () { return this.units.length > 0 || this.fixed.length > 0; };
  Zhuyin.prototype.consume = function (len) { this.fixed[this.fixed.length - 1].unitsTaken = this.units.slice(0, len); this.units = this.units.slice(len); };
  var unitStr = function (u) { return u.s + (u.tone > 1 ? ZY_MARK[u.tone] : ''); };
  Zhuyin.prototype.preedit = function () { return this.fixed.map(function (c) { return c.t; }).join('') + this.units.map(unitStr).join(''); };
  Zhuyin.prototype.zyPre = function (z) {
    var lex = this.lex, f = lex._zyPre.get(z);
    if (!f) { f = new Uint8Array(lex.syl.length); for (var i = 1; i < lex.syl.length; i++) { var x = lex._zyOf[i]; if (x && x.length >= z.length && x.slice(0, z.length) === z) f[i] = 1; } lex._zyPre.set(z, f); }
    return f;
  };
  Zhuyin.prototype.graph = function () {
    var lex = this.lex, n = this.units.length, edges = new Array(n), tones = false;
    for (var i = 0; i < n; i++) {
      var u = this.units[i], id = lex._zy.get(u.s) || 0, es = [], last = i === n - 1, f = this.zyPre(u.s), ch = '', any = false;
      for (var q = 1; q < f.length; q++) if (f[q]) { if (!ch) ch = lex.syl[q][0]; if (q !== id) any = true; }
      if (u.tone) tones = true;
      if (id) es.push({ to: i + 1, id: id, set: null, ch: lex.syl[id][0], tone: u.tone, pen: 0 });
      /* 只打了聲母（或聲母＋介音還不成音節）：當成「以它開頭的任何音節」。已經標了聲調的不算。 */
      if (any && !u.tone && (!id || u.s.length === 1) && ZY_SLOT[u.s[0]] === 0) es.push({ to: i + 1, id: 0, set: f, ch: ch, tone: 0, pen: id ? PEN_ABBR : (last ? PEN_ABBR - 10 : PEN_ABBR) });
      edges[i] = es;
    }
    return { n: n, edges: edges, tones: tones };
  };
  Zhuyin.prototype.spaceHint = function () { var u = this.units[this.units.length - 1]; return u && !u.tone ? 'tone1' : this.composing() ? 'pick' : ''; };
  Zhuyin.prototype.feed = function (key) {
    var u = this.units[this.units.length - 1], out;
    if (DAQIAN[key] && this.opt && this.opt.physical) key = DAQIAN[key];
    if (key === 'BS') {
      if (u) { if (u.tone) u.tone = 0; else { u.s = u.s.slice(0, -1); if (!u.s) this.units.pop(); } this.refresh(); return this.result('', true, { space: this.spaceHint() }); }
      if (this.fixed.length) { var c = this.fixed.pop(); this.units = c.unitsTaken || []; this.refresh(); return this.result('', true, { space: this.spaceHint() }); }
      if (this.pred.length) { this.pred = []; this.last = ''; }
      return this.result('', false);
    }
    if (key === 'SPACE' || key === 'ˉ') {
      if (u && !u.tone) { u.tone = 1; this.refresh(); return this.result('', true, { space: this.spaceHint() }); }
      if (this.composing()) { var r = this.cands.length ? this.pick(0) : this.result(this.flushRaw(), true); r.space = this.spaceHint(); return r; }
      this.pred = []; return this.result('', false);
    }
    if (key === 'ENTER') { if (this.composing()) return this.result(this.cands.length ? this.commitFirst() : this.flushRaw(), true); this.pred = []; return this.result('', false); }
    if (key === 'ESC') return this.reset();
    if (ZY_TONE[key]) {
      if (u && !u.tone) { u.tone = ZY_TONE[key]; this.refresh(); return this.result('', true, { space: this.spaceHint() }); }
      if (this.composing()) return this.result('', true, { space: this.spaceHint() });
      this.pred = []; return this.result(key, true);
    }
    var slot = ZY_SLOT[key];
    if (slot !== undefined) {
      this.pred = [];
      if (this.units.length >= 24 && (!u || u.tone)) return this.result('', true, { space: this.spaceHint() });
      if (!u || u.tone || slot <= u.slot) { u = { s: '', tone: 0, slot: -1 }; this.units.push(u); }   // 同一格或更前面的格已經有了：開新的音節
      u.s += key; u.slot = slot; this.refresh();
      return this.result('', true, { space: this.spaceHint() });
    }
    out = '';
    if (this.composing()) out = this.cands.length ? this.commitFirst() : this.flushRaw();
    this.pred = []; this.last = '';
    return this.result(out + key, true);
  };
  Zhuyin.prototype.flushRaw = function () { var t = this.preedit(); this.clear(); this.pred = []; return t; };
  Zhuyin.prototype.commitFirst = function () {
    var guard = 0;
    while (this.pending() && this.cands.length && guard++ < 40) { var c = this.cands[0]; this.conv.learn(c); this.fixed.push(c); this.consume(c.len); this.refresh(); }
    var t = this.preedit(); this.clear(); return t;
  };
  var zyPick = Composer.prototype.pick;
  Zhuyin.prototype.pick = function (i) { var r = zyPick.call(this, i); r.space = this.spaceHint(); return r; };

  return {
    Lexicon: Lexicon, Conv: Conv, MemUser: MemUser, Pinyin: Pinyin, Zhuyin: Zhuyin,
    pinyinGraph: pinyinGraph, py2zy: py2zy, DAQIAN: DAQIAN, ZY_ROWS: ZY_ROWS,
    open: function (data) { return new Lexicon(data); },
    pinyin: function (lex, opt) { var e = new Pinyin(lex, opt); e.opt = opt || {}; return e; },
    zhuyin: function (lex, opt) { var e = new Zhuyin(lex, opt); e.opt = opt || {}; return e; }
  };
});
