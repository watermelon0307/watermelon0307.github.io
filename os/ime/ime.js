/* WARMTH 鍵盤 · 內建輸入法（核心）
   鍵盤的程式在四頁各有一份（Keyboard／Messages／Moments／Diary .dc.html）；輸入法只有這一份，四頁各用一行接上：
       KB_IME = window.WarmthIME ? window.WarmthIME.attach(this) : null;
   attach() 把那一頁鍵盤的幾個方法包一層（kbLayout／kbDown／kbUp／kbIns／kbBack／kbReturn／kbNative／kbVals／kbCands／kbLoad），
   原本的英文鍵盤、皮膚、音效、震動、寵物都不動；沒載到這個檔案時鍵盤照舊是純英文。
   這個檔案做的事
   ・輸入法清單、設定（存在 warmth.kb 的 ime 欄位；v 仍是 1，舊版頁面讀到也不會把設定丟掉）、依語言的預設
   ・第一次切到某個輸入法時才載入它的引擎（zh.js／ja.js／ko.js／hw.js）與資料（data/*.bin，自己壓縮過；
     存進 Cache Storage 的 yw-ime-data，之後離線也能用；只向本站要檔案，沒有任何其他連線）
   ・各輸入法的鍵位（拼音、注音大千式、日文羅馬字、韓文두벌식、手寫板）
   ・候選列／展開的候選面板／語言選單／手寫板：自己畫在鍵盤（#kbroot）裡，顏色跟著鍵盤皮膚
   ・學過的詞存在 localStorage 的 warmth.ime.learn（只在這台裝置） */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WarmthIME = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  var doc = root && root.document, IME = { v: 1 };

  /* ================= 輸入法清單與設定 ================= */
  IME.METHODS = {
    zhuyin: { id: 'zhuyin', name: '注音', space: '注音', key: '注', mod: 'Zh', file: 'zh', data: ['zh'], about: '大千式鍵位，可打聲調' },
    pinyin: { id: 'pinyin', name: '拼音', space: '拼音', key: '拼', mod: 'Zh', file: 'zh', data: ['zh'], about: '整句輸入、簡拼' },
    hand: { id: 'hand', name: '中文手寫', space: '手寫', key: '寫', mod: 'Hw', file: 'hw', data: ['hw'], extra: ['zh'], about: '在鍵盤上直接寫字' },
    ja: { id: 'ja', name: '日本語', space: '日本語', key: 'あ', mod: 'Ja', file: 'ja', data: ['ja'], about: 'ローマ字入力・かな漢字変換' },
    ko: { id: 'ko', name: '한국어', space: '한국어', key: '한', mod: 'Ko', file: 'ko', data: [], about: '두벌식' },
    en: { id: 'en', name: 'English', space: 'English', key: 'EN', about: '英文、數字、符號' }
  };
  IME.ORDER = ['zhuyin', 'pinyin', 'hand', 'ja', 'ko', 'en'];
  IME.DATA_VER = { zh: '1', 'zh-bi': '1', ja: '1', hw: '1' };   // 資料檔改了就加一（網址帶 ?v=，快取保留上一版）
  /* App 的語言：存過的 → 瀏覽器的語言 → 繁體中文（和 os/i18n.js 同一套判斷）。
     只有一點不同：沒存過語言、瀏覽器又是英文時當成繁體中文——這個 App 的畫面本來就以繁體中文為主，
     手機設成英文的中文使用者很多；真的選了 English 介面（存過 en）才只給 English。 */
  var normLang = function (c) { c = String(c || '').trim(); if (/^(zh-Hant|zh-Hans|ja|ko|en)$/.test(c)) return c; var l = c.toLowerCase(); return /^zh[-_]?(hans|cn|sg)/.test(l) || l === 'zh' ? 'zh-Hans' : /^zh[-_]?(hant|tw|hk|mo)/.test(l) ? 'zh-Hant' : /^ja/.test(l) ? 'ja' : /^ko/.test(l) ? 'ko' : /^en/.test(l) ? 'en' : ''; };
  IME.lang = function () {
    var l = ''; try { l = normLang(root.localStorage.getItem('warmth.lang')); } catch (e) { l = ''; }
    if (!l) { try { var list = root.navigator.languages || [root.navigator.language || '']; for (var i = 0; i < list.length && !l; i++) { l = normLang(list[i]); if (l === 'en') l = ''; } } catch (e2) { l = ''; } }
    return l || 'zh-Hant';
  };
  IME.defaults = function (lang) {
    lang = lang || IME.lang();
    var on = lang === 'zh-Hans' ? ['pinyin', 'hand', 'en'] : lang === 'ja' ? ['ja', 'en'] : lang === 'ko' ? ['ko', 'en'] : lang === 'en' ? ['en'] : ['zhuyin', 'pinyin', 'hand', 'en'];
    return { v: 1, on: on, cur: on[0], script: lang === 'zh-Hans' ? 'hans' : 'hant', pause: 800 };
  };
  IME.normalize = function (ime, lang) {
    var d = IME.defaults(lang), o = ime && typeof ime === 'object' ? ime : d, on = [], i;
    var src = Array.isArray(o.on) ? o.on : d.on;
    for (i = 0; i < src.length; i++) if (IME.METHODS[src[i]] && on.indexOf(src[i]) < 0) on.push(src[i]);
    if (on.indexOf('en') < 0) on.push('en');   // English 一定在
    return { v: 1, on: on, cur: on.indexOf(o.cur) >= 0 ? o.cur : on[0], script: o.script === 'hans' || o.script === 'hant' ? o.script : d.script,
      pause: Math.max(300, Math.min(2000, +o.pause || d.pause)) };
  };
  /* warmth.kb（v1）→ 加上 ime 欄位；其他欄位原封不動 */
  IME.migrate = function (cfg, lang) { var c = Object.assign({}, cfg || {}); c.ime = IME.normalize(c.ime, lang); return c; };

  /* ================= 資料檔：解壓縮、解析 ================= */
  /* 自己的 inflate（gzip）：只在瀏覽器沒有 DecompressionStream 時用（iOS 16.3 以前） */
  IME.inflate = function (src) {
    var p = 10, flg = src[3];
    if (src[0] !== 0x1f || src[1] !== 0x8b) throw new Error('不是 gzip');
    if (flg & 4) p += 2 + (src[p] | (src[p + 1] << 8));
    if (flg & 8) { while (src[p++]) { /* 檔名 */ } }
    if (flg & 16) { while (src[p++]) { /* 註解 */ } }
    if (flg & 2) p += 2;
    var n = src.length, size = (src[n - 4] | (src[n - 3] << 8) | (src[n - 2] << 16) | (src[n - 1] << 24)) >>> 0;
    var out = new Uint8Array(size), op = 0, bit = 0, buf = 0;
    var bits = function (k) { while (bit < k) { buf |= src[p++] << bit; bit += 8; } var v = buf & ((1 << k) - 1); buf >>>= k; bit -= k; return v; };
    var build = function (lens, off, cnt) {
      var count = new Uint16Array(16), sym = new Uint16Array(cnt), offs = new Uint16Array(16), i;
      for (i = 0; i < cnt; i++) count[lens[off + i]]++;
      count[0] = 0;
      for (i = 1; i < 16; i++) offs[i] = offs[i - 1] + count[i - 1];
      for (i = 0; i < cnt; i++) if (lens[off + i]) sym[offs[lens[off + i]]++] = i;
      return { count: count, sym: sym };
    };
    var decode = function (h) {
      var code = 0, first = 0, index = 0;
      for (var len = 1; len < 16; len++) {
        if (!bit) { buf = src[p++]; bit = 8; }
        code |= buf & 1; buf >>>= 1; bit--;
        var c = h.count[len];
        if (code - c < first) return h.sym[index + (code - first)];
        index += c; first += c; first <<= 1; code <<= 1;
      }
      throw new Error('壓縮資料壞了');
    };
    var LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
    var DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
    var ORD = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15], fixL = null, fixD = null, last, type, i;
    do {
      last = bits(1); type = bits(2);
      if (type === 0) { bit = 0; buf = 0; var len = src[p] | (src[p + 1] << 8); p += 4; out.set(src.subarray(p, p + len), op); op += len; p += len; continue; }
      var hl, hd;
      if (type === 1) {
        if (!fixL) { var fl = new Uint8Array(320); for (i = 0; i < 144; i++) fl[i] = 8; for (; i < 256; i++) fl[i] = 9; for (; i < 280; i++) fl[i] = 7; for (; i < 288; i++) fl[i] = 8; for (i = 288; i < 318; i++) fl[i] = 5; fixL = build(fl, 0, 288); fixD = build(fl, 288, 30); }
        hl = fixL; hd = fixD;
      } else if (type === 2) {
        var nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, cl = new Uint8Array(19), ls = new Uint8Array(nl + nd);
        for (i = 0; i < nc; i++) cl[ORD[i]] = bits(3);
        var hc = build(cl, 0, 19);
        for (i = 0; i < nl + nd;) {
          var s = decode(hc);
          if (s < 16) ls[i++] = s;
          else { var prev = 0, rep; if (s === 16) { prev = ls[i - 1]; rep = 3 + bits(2); } else if (s === 17) rep = 3 + bits(3); else rep = 11 + bits(7); while (rep--) ls[i++] = prev; }
        }
        hl = build(ls, 0, nl); hd = build(ls, nl, nd);
      } else throw new Error('壓縮資料壞了');
      for (;;) {
        var sym = decode(hl);
        if (sym < 256) out[op++] = sym;
        else if (sym === 256) break;
        else { sym -= 257; var l = LB[sym] + bits(LE[sym]), ds = decode(hd), dist = DB[ds] + bits(DE[ds]), from = op - dist; while (l--) out[op++] = out[from++]; }
      }
    } while (!last);
    return out;
  };
  IME.MAGIC = 'YWIME\u0001\n\u0000';
  /* 檔案（含 8 位元組標記）→ 解壓後的 ArrayBuffer */
  IME.gunzip = function (u8) {
    for (var i = 0; i < 8; i++) if (u8[i] !== IME.MAGIC.charCodeAt(i)) return Promise.reject(new Error('輸入法資料檔格式不對'));
    var body = u8.subarray(8);
    if (typeof root.DecompressionStream === 'function' && typeof root.Response === 'function' && typeof root.Blob === 'function') {
      try { return new root.Response(new root.Blob([body]).stream().pipeThrough(new root.DecompressionStream('gzip'))).arrayBuffer().catch(function () { return IME.inflate(body).buffer; }); } catch (e) { /* 用自己的 */ }
    }
    return new Promise(function (ok) { ok(IME.inflate(body).buffer); });
  };
  /* 解壓後的內容 → { meta, s: { 區段名: 字串或 TypedArray } } */
  IME.unpack = function (ab) {
    var dv = new DataView(ab), hl = dv.getUint32(0, true), u8 = new Uint8Array(ab), base = 4 + hl, s = {}, k;
    var utf8 = function (a) { if (typeof TextDecoder === 'function') return new TextDecoder('utf-8').decode(a); var str = '', i; for (i = 0; i < a.length; i++) str += '%' + (a[i] < 16 ? '0' : '') + a[i].toString(16); return decodeURIComponent(str); };
    var meta = JSON.parse(utf8(u8.subarray(4, 4 + hl)));
    for (k in meta.sections) {
      var t = meta.sections[k][0], off = base + meta.sections[k][1], n = meta.sections[k][2];
      s[k] = t === 'str' ? utf8(u8.subarray(off, off + n)) : t === 'u8' ? new Uint8Array(ab, off, n) : t === 'u16' ? new Uint16Array(ab, off, n) : new Uint32Array(ab, off, n);
    }
    return { meta: meta, s: s };
  };

  /* ================= 載入（引擎＋資料） ================= */
  IME.base = (function () { try { var s = doc && doc.currentScript && doc.currentScript.src; return s ? s.slice(0, s.lastIndexOf('/') + 1) : ''; } catch (e) { return ''; } })();
  IME.CACHE = 'yw-ime-data';
  var scripts = {}, datas = {}, parsed = {};
  IME.loadScript = function (mod, file) {
    if (root['WarmthIME' + mod]) return Promise.resolve(root['WarmthIME' + mod]);
    if (scripts[file]) return scripts[file];
    return (scripts[file] = new Promise(function (ok, bad) {
      var el = doc.createElement('script'); el.src = IME.base + file + '.js'; el.async = true;
      el.onload = function () { if (root['WarmthIME' + mod]) ok(root['WarmthIME' + mod]); else { delete scripts[file]; bad(new Error('輸入法程式載入失敗')); } };
      el.onerror = function () { delete scripts[file]; try { el.remove(); } catch (e) { /* 略過 */ } bad(new Error('輸入法程式載入失敗')); };
      doc.head.appendChild(el);
    }));
  };
  // 驗過整份內容再替換快取。連線錯誤、下載中斷或錯送其他字庫，
  // 都不能讓舊視窗失去離線用的資料。v 是檔案格式，與網址的詞庫修訂號分開。
  function readDictionary(name, response) {
    if (response.status !== 200) throw new Error('HTTP ' + response.status);
    return response.arrayBuffer().then(function (ab) {
      return IME.gunzip(new Uint8Array(ab));
    }).then(function (raw) {
      var data = IME.unpack(raw);
      if (data.meta.kind !== name || data.meta.v !== 1) throw new Error('輸入法資料檔不符');
      return data;
    });
  }
  function saveDictionary(cache, url, copy, version) {
    return cache.put(url, copy).then(function () { return cache.keys(); }).then(function (keys) {
      // 保留上一版供回退。舊分頁晚完成下載時，不得清掉新版。
      var base = url.split('?')[0] + '?v=';
      var older = keys.filter(function (k) {
        var v = k.url.slice(base.length);
        return k.url.indexOf(base) === 0 && /^\d+$/.test(v) && Number(v) < Number(version);
      }).sort(function (a, b) {
        return Number(b.url.slice(base.length)) - Number(a.url.slice(base.length));
      });
      return Promise.all(older.slice(1).map(function (k) { return cache.delete(k); }));
    });
  }
  IME.fetchData = function (name) {
    if (datas[name]) return datas[name];
    var version = IME.DATA_VER[name] || '1', url = IME.base + 'data/' + name + '.bin?v=' + version;
    var open = function () { try { return root.caches && root.caches.open ? root.caches.open(IME.CACHE).catch(function () { return null; }) : Promise.resolve(null); } catch (e) { return Promise.resolve(null); } };
    var job = open().then(function (cache) {
      function download(repair) {
        var options = {credentials:'same-origin'};
        if (repair) options.cache = 'reload';
        return root.fetch(url, options).then(function (res) {
          var copy = cache && res.status === 200 ? res.clone() : null;
          return readDictionary(name, res).then(function (data) {
            if (copy) saveDictionary(cache, url, copy, version).catch(function () { /* 空間不夠仍可輸入 */ });
            return data;
          });
        });
      }
      if (!cache) return download(false);
      return cache.match(url).catch(function () { return null; }).then(function (hit) {
        if (!hit) return download(false);
        // 同一個進行中的請求只修復一次，失敗交給原本的重試按鈕。
        return Promise.resolve().then(function () { return readDictionary(name, hit); })
          .catch(function () { return download(true); });
      });
    });
    datas[name] = job;
    job.catch(function () { delete datas[name]; });
    return job;
  };
  /* 某個輸入法要的東西都準備好 → resolve(引擎模組) */
  IME.load = function (id) {
    var m = IME.METHODS[id];
    if (!m || !m.mod) return Promise.resolve(null);
    return Promise.all([IME.loadScript(m.mod, m.file)].concat(m.data.map(IME.fetchData))).then(function (r) {
      for (var i = 0; i < m.data.length; i++) parsed[m.data[i]] = r[i + 1];
      return r[0];
    });
  };

  /* ================= 學過的詞（localStorage） ================= */
  var LEARN_KEY = 'warmth.ime.learn', LEARN_MAX = 800, learnDb = null;
  var learnLoad = function () {
    if (learnDb) return learnDb;
    var d = null; try { d = JSON.parse(root.localStorage.getItem(LEARN_KEY) || 'null'); } catch (e) { d = null; }
    learnDb = d && d.v === 1 ? d : { v: 1 };
    return learnDb;
  };
  var learnSave = function () { try { root.localStorage.setItem(LEARN_KEY, JSON.stringify(learnDb)); } catch (e) { /* 存不了就只留在這次 */ } };
  function Store(lang) { this.lang = lang; this.pre = null; }
  Store.prototype.map = function () { var d = learnLoad(); return d[this.lang] || (d[this.lang] = {}); };
  Store.prototype.get = function (k) { var m = this.map(); return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; };
  Store.prototype.add = function (k, w) {
    var m = this.map(), a = Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null, i, hit = false;
    if (a) { delete m[k]; for (i = 0; i < a.length; i++) if (a[i][0] === w) { a[i][1]++; hit = true; } }
    else a = [];
    if (!hit) a.push([w, 1]);
    if (a.length > 6) a = a.slice(-6);
    m[k] = a;   // 重新放進去＝排到最後面（最近用過）
    var keys = Object.keys(m); for (i = 0; i < keys.length - LEARN_MAX; i++) delete m[keys[i]];
    this.pre = null; learnSave();
  };
  Store.prototype.hasPrefix = function (k) {
    if (!this.pre) { var s = new Set(), m = this.map(), key; for (key in m) { var p = key.split("'"), acc = ''; for (var i = 0; i < p.length - 1; i++) { acc += (i ? "'" : '') + p[i]; s.add(acc); } } this.pre = s; }
    return this.pre.has(k);
  };
  var stores = {};
  IME.store = function (lang) { return stores[lang] || (stores[lang] = new Store(lang)); };
  IME.learnCount = function () { var d = learnLoad(), n = 0, l, k; for (l in d) if (l !== 'v') for (k in d[l]) n += d[l][k].length; return n; };
  IME.learnClear = function () { learnDb = { v: 1 }; for (var l in stores) stores[l].pre = null; try { root.localStorage.removeItem(LEARN_KEY); } catch (e) { /* 略過 */ } };

  /* ================= 鍵位 ================= */
  var isZh = function (m) { return m === 'zhuyin' || m === 'pinyin' || m === 'hand'; };
  IME.layout = function (m, kb, st) {
    var up = kb.shift > 0, lay = kb.lay;
    var C = function (t, v, f) { return { k: 'ch', t: t, v: v === undefined ? t : v, f: f || 1 }; };
    var ch = function (s, map) { return s.split('').map(function (c) { var t = map && map[c] ? map[c] : c; return C(t); }); };
    var F = function (kind, t, f) { return { k: kind, t: t, v: '', f: f }; };
    var M = IME.METHODS[m], zh = isZh(m), ja = m === 'ja';
    var c1 = zh ? '，' : ja ? '、' : ',', c2 = zh || ja ? '。' : '.';
    var bottom = function (withKao) { return [F('n123', '123', 1.3), F('globe', '', 1.1), withKao ? F('kao', '', 1.1) : C(c1), F('space', '', 3.4), C(c2), F('ret', '', 2.1)]; };
    if (lay === '123' || lay === 'sym') {
      var r1, r2, r3 = zh ? '。，、？！' : ja ? '。、・？！' : ".,?!'";
      if (lay === '123') { r1 = '1234567890'; r2 = zh ? '-/：；（）$@「」' : ja ? '-/：；（）¥@「」' : '-/:;()$&@"'; }
      else { r1 = zh || ja ? '【】｛｝#%^*+=' : '[]{}#%^*+='; r2 = zh ? '_—＼｜～《》『』…' : ja ? '_ー＼｜〜＜＞『』…' : '_\\|~<>€£¥•'; }
      var row2 = r2.split('').map(function (c) { return zh && c === '…' ? C('…', '……') : zh && c === '—' ? C('—', '——') : C(c); });
      return [ch(r1), row2, [F(lay === '123' ? 'sym' : 'n123', lay === '123' ? '#+=' : '123', 1.5)].concat(ch(r3)).concat([F('del', '', 1.5)]), [F('abc', M.key === 'EN' ? 'ABC' : M.space, 1.6), F('kao', '', 1.2), F('space', '', 4.6), F('ret', '', 2.2)]];
    }
    if (m === 'pinyin') {
      var cs = function (s) { return s.split('').map(function (c) { return up ? C(c.toUpperCase()) : C(c); }); };
      return [cs('qwertyuiop'), cs('asdfghjkl').concat([C("'")]), [F('shift', '', 1.5)].concat(cs('zxcvbnm')).concat([F('del', '', 1.5)]), bottom(false)];
    }
    if (m === 'zhuyin') {
      var R = ['ㄅㄉˇˋㄓˊ˙ㄚㄞㄢㄦ', 'ㄆㄊㄍㄐㄔㄗㄧㄛㄟㄣ', 'ㄇㄋㄎㄑㄕㄘㄨㄜㄠㄤ', 'ㄈㄌㄏㄒㄖㄙㄩㄝㄡㄥ'];
      return [ch(R[0]), ch(R[1]), ch(R[2]), ch(R[3]).concat([F('del', '', 1.5)]), bottom(false)];
    }
    if (m === 'ja') {
      var mode = (st && st.jaMode) || 'hira', lat = mode === 'latin';
      var js = function (s) { return s.split('').map(function (c) { return lat && up ? C(c.toUpperCase()) : C(c); }); };
      return [js('qwertyuiop'), js('asdfghjkl').concat([lat ? C('-') : C('ー', '-')]), [F('jmode', mode === 'kata' ? 'ア' : lat ? 'Ａ' : 'あ', 1.5)].concat(js('zxcvbnm')).concat([F('del', '', 1.5)]), bottom(false)];
    }
    if (m === 'ko') {
      var SH = { 'ㅂ': 'ㅃ', 'ㅈ': 'ㅉ', 'ㄷ': 'ㄸ', 'ㄱ': 'ㄲ', 'ㅅ': 'ㅆ', 'ㅐ': 'ㅒ', 'ㅔ': 'ㅖ' };
      return [ch('ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔ', up ? SH : null), [{ k: 'pad', f: 0.5 }].concat(ch('ㅁㄴㅇㄹㅎㅗㅓㅏㅣ')).concat([{ k: 'pad', f: 0.5 }]), [F('shift', '', 1.5)].concat(ch('ㅋㅌㅊㅍㅠㅜㅡ')).concat([F('del', '', 1.5)]), bottom(true)];
    }
    if (m === 'hand') {
      return [[{ k: 'pad', f: 8.4 }, F('hwundo', '復原', 1.6)], [{ k: 'pad', f: 8.4 }, F('hwclr', '清除', 1.6)], [{ k: 'pad', f: 8.4 }, F('del', '', 1.6)], bottom(false)];
    }
    return null;
  };

  /* ================= 接到某一頁的鍵盤上 ================= */
  var cfgOf = function (comp) { var c = comp.state && comp.state.kbc; return IME.normalize(c && c.ime); };
  var setIme = function (comp, patch) { var next = IME.normalize(Object.assign({}, cfgOf(comp), patch)); if (comp.kbCfg && comp.state && comp.state.kbc) comp.kbCfg({ ime: next }); return next; };
  var bump = function (comp) { try { comp.setState(function (s) { return { kb: Object.assign({}, s.kb, { imeT: ((s.kb && s.kb.imeT) || 0) + 1 }) }; }); } catch (e) { /* 頁面已經關了 */ } };
  var eff = function (comp) { var st = comp.__ime, want = cfgOf(comp).cur; return want !== 'en' && st.ready[want] ? want : 'en'; };
  IME.current = function (comp) { return comp && comp.__ime ? eff(comp) : 'en'; };

  IME.attach = function (comp) {
    if (!comp || !doc) return null;
    if (comp.__ime) return comp.__ime;
    var st = comp.__ime = { comp: comp, ready: {}, load: {}, err: {}, engines: {}, res: null, inline: '', route: '', view: null, sig: {}, hw: { strokes: [], cands: [], last: null, pred: [] }, jaMode: 'hira', menu: false, more: false };
    var o = {};
    ['kbLoad', 'kbLayout', 'kbDown', 'kbUp', 'kbIns', 'kbBack', 'kbReturn', 'kbNative', 'kbVals', 'kbCands'].forEach(function (n) { o[n] = comp[n]; });
    st.o = o;
    comp.kbLoad = function () { return IME.migrate(o.kbLoad.call(comp)); };
    comp.kbCands = function () { return eff(comp) === 'en' && o.kbCands ? o.kbCands.call(comp) : []; };
    comp.kbLayout = function () {
      var m = eff(comp), rows = m === 'en' ? null : IME.layout(m, comp.state.kb, st);
      return rows || o.kbLayout.call(comp);
    };
    comp.kbDown = function (key, gx, gy, sk, e) {
      st.sk = sk;
      if (st.menu) { st.menu = false; paint(comp); }
      if (key.k === 'globe') {
        if (st.globe || (e && (e.isPrimary === false || e.button > 0))) return;
        var g = st.globe = { long: false, id: e && e.pointerId };
        var done = function (event) {
          if (event && event.pointerId != null && g.id != null && event.pointerId !== g.id) return;
          root.removeEventListener('pointerup', done, true);
          root.removeEventListener('pointercancel', done, true);
          root.removeEventListener('blur', done);
          root.removeEventListener('pagehide', done);
          root.removeEventListener('wos:cover', done);
          doc.removeEventListener('yw:owner-leaving', done);
          clearTimeout(g.t);
          if (st.globe !== g) return;
          if (event && event.type === 'pointerup') return globeUp(comp);
          // Losing the gesture is not a tap or a language change.
          comp._kbDn = st.globe = null;
          if (st.menu) { st.menu = false; paint(comp); }
        };
        g.cancel = done;
        g.t = setTimeout(function () { g.long = true; st.menu = true; st.more = false; tick(comp, 'fn'); paint(comp); }, 420);
        root.addEventListener('pointerup', done, true);
        root.addEventListener('pointercancel', done, true);
        root.addEventListener('blur', done);
        root.addEventListener('pagehide', done);
        root.addEventListener('wos:cover', done);
        doc.addEventListener('yw:owner-leaving', done);
        st.swallow = true; try { o.kbDown.call(comp, key, gx, gy, sk, e); } finally { st.swallow = false; }
        return;
      }
      var m = eff(comp);
      if (key.k === 'jmode') { var eng = st.engines.ja, nm = st.jaMode === 'hira' ? 'kata' : st.jaMode === 'kata' ? 'latin' : 'hira'; st.jaMode = nm; if (eng) apply(comp, eng, eng.setMode(nm), ''); bump(comp); o.kbDown.call(comp, key, gx, gy, sk, e); return; }
      if (key.k === 'hwundo') { hwUndo(comp); o.kbDown.call(comp, key, gx, gy, sk, e); return; }
      if (key.k === 'hwclr') { hwClear(comp, true); o.kbDown.call(comp, key, gx, gy, sk, e); return; }
      if (m === 'en') return o.kbDown.call(comp, key, gx, gy, sk, e);
      if (st.more && key.k !== 'ch') { st.more = false; }
      st.route = m; try { return o.kbDown.call(comp, key, gx, gy, sk, e); } finally { st.route = ''; }
    };
    comp.kbUp = function () {
      if (st.globe) return;   // 地球鍵放開：由上面掛的 pointerup 處理
      var m = eff(comp);
      if (m === 'en') return o.kbUp.call(comp);
      st.route = m; try { return o.kbUp.call(comp); } finally { st.route = ''; }
    };
    comp.kbIns = function (str) { if (!st.route) return o.kbIns.call(comp, str); feed(comp, str === ' ' ? 'SPACE' : str); };
    comp.kbBack = function () { if (!st.route) return o.kbBack.call(comp); feed(comp, 'BS'); };
    comp.kbReturn = function () { if (!st.route) return o.kbReturn ? o.kbReturn.call(comp) : undefined; feed(comp, 'ENTER'); };
    comp.kbNative = function (on) { if (st.swallow) return; if (on) resetAll(comp); return o.kbNative.call(comp, on); };
    IME._comp = comp;   // 最近接上的那一頁（測試與除錯用）
    comp.kbVals = function (app, W, opts) {
      var v = o.kbVals.call(comp, app, W, opts);
      try { post(comp, v, app, opts); } catch (e) { if (root.console) root.console.error('[ime]', e); }
      return v;
    };
    return st;
  };

  /* 預設動作（引擎沒接手時） */
  var fallback = function (comp, key) {
    var o = comp.__ime.o;
    if (key === 'BS') o.kbBack.call(comp);
    else if (key === 'ENTER') { if (o.kbReturn) o.kbReturn.call(comp); }
    else o.kbIns.call(comp, key === 'SPACE' ? (eff(comp) === 'ja' && comp.__ime.jaMode !== 'latin' ? '　' : ' ') : key);
  };
  var caretOf = function (g) { var t = g.t || ''; return Math.max(0, Math.min(t.length, g.c == null ? t.length : g.c)); };
  /* 韓文：組到一半的字直接顯示在輸入框裡；游標被移走（或文字被別的東西改了）就當作已經定下來 */
  var syncInline = function (comp, eng) {
    var st = comp.__ime; if (!st.inline) return;
    var g = comp.kbGet(), c = caretOf(g);
    if ((g.t || '').slice(c - st.inline.length, c) !== st.inline) { eng.reset(); st.inline = ''; }
  };
  var apply = function (comp, eng, r, key) {
    var st = comp.__ime, o = st.o;
    st.res = r;
    if (eng.inline) {
      var g = comp.kbGet(), t = g.t || '', c = caretOf(g), prev = st.inline || '', ins = (r.commit || '') + (r.preedit || '');
      if (prev || ins) comp.kbPut(t.slice(0, c - prev.length) + ins + t.slice(c), c - prev.length + ins.length);
      st.inline = r.preedit || '';
    } else if (r.commit) o.kbIns.call(comp, r.commit);
    if (!r.handled && key) fallback(comp, key);
    if (!r.composing && !(r.candidates && r.candidates.length)) st.more = false;
    paint(comp);
  };
  var feed = function (comp, key) {
    var st = comp.__ime, m = st.route || eff(comp), eng = st.engines[m];
    if (m === 'hand') return hwKey(comp, key);
    if (!eng) return fallback(comp, key);
    if (eng.inline) syncInline(comp, eng);
    /* 注音／拼音：開始打新的一段之前，告訴引擎游標前面是什麼字（上下文詞組用它決定第一個詞；空的＝句首） */
    if (eng.setContext && !eng.composing()) { try { var g = comp.kbGet(); eng.setContext((g.t || '').slice(0, caretOf(g))); } catch (e) { /* 拿不到就當作不知道 */ } }
    apply(comp, eng, eng.feed(key), key);
  };
  IME.pick = function (comp, i) {
    var st = comp.__ime, m = eff(comp), eng = st.engines[m];
    if (m === 'hand') { hwPick(comp, i); tick(comp, 'ch'); return; }
    if (!eng || !eng.pick) return;
    apply(comp, eng, eng.pick(i), '');
    tick(comp, 'ch'); bump(comp);
  };
  var resetAll = function (comp) {
    var st = comp.__ime, k;
    if (st.globe) st.globe.cancel();
    for (k in st.engines) { try { if (st.engines[k].reset) st.engines[k].reset(); } catch (e) { /* 略過 */ } }
    st.res = null; st.inline = ''; st.more = false; st.menu = false; hwClear(comp, false); st.hw.last = null; st.hw.pred = [];
  };
  /* 按鍵的聲音／震動／寵物：跟一般的鍵一樣 */
  var tick = function (comp, kind) {
    var st = comp.__ime, sk = st.sk;
    try { if (sk && comp.kbSound) comp.kbSound(kind === 'ch' || !sk.sndFn ? sk.snd : sk.sndFn, kind === 'ch' ? 'ch' : 'fn'); } catch (e) { /* 略過 */ }
    try { if (comp.state.kbc && comp.state.kbc.vib && root.navigator.vibrate) root.navigator.vibrate(kind === 'ch' ? 6 : 12); } catch (e) { /* 略過 */ }
    try { if (comp.kbPetSet) comp.kbPetSet('type', 500); } catch (e) { /* 略過 */ }
  };
  var globeUp = function (comp) {
    var st = comp.__ime, g = st.globe; if (!g) return;
    clearTimeout(g.t); st.globe = null; comp._kbDn = null;
    if (g.long) return;   // 長按：選單已經開了
    var ime = cfgOf(comp);
    if (ime.on.length < 2) { st.o.kbNative.call(comp, true); return; }   // 只開了 English：跟以前一樣切到系統輸入法
    IME.select(comp, ime.on[(ime.on.indexOf(ime.cur) + 1) % ime.on.length]);
  };
  /* 切換輸入法 */
  IME.select = function (comp, id) {
    var st = comp.__ime; if (!st) return;
    if (id === 'native') { st.menu = false; resetAll(comp); st.o.kbNative.call(comp, true); return; }
    if (!IME.METHODS[id]) return;
    resetAll(comp);
    var ime = cfgOf(comp); if (ime.on.indexOf(id) < 0) return;
    try { comp.setState(function (s) { return { kb: Object.assign({}, s.kb, { lay: 'abc', shift: 0, panel: '' }) }; }); } catch (e) { /* 略過 */ }
    setIme(comp, { cur: id });
    ensure(comp, id);
    bump(comp); paint(comp);
  };
  /* 上下文詞組（data/zh-bi.bin，約 0.9 MB）：中文詞庫好了之後才在背景下載、掛到詞庫上（注音、拼音、手寫的聯想詞共用）。
     下載不到、檔案壞了、跟詞庫對不上 → 什麼都不做，照舊只看詞頻；打字從頭到尾不等它。
     下載失敗（例如剛好離線）之後，下次鍵盤重畫時再試，隔 20 秒以上、最多 3 次；檔案本身不能用就不再試。 */
  IME.BI_RETRY_MS = 20000;
  var bi = { job: null, fails: 0, next: 0, off: false, wakeAfter: 0 };
  // Reopening after a real reconnection should not require reloading
  // the whole app. A network event only arms the next Chinese keyboard
  // draw. It cannot fetch anything in a hidden window or bypass backoff
  // repeatedly on flapping Wi-Fi.
  function armBigram() {
    if (!bi.fails || bi.job || !bi.next) return;
    var now = Date.now();
    bi.fails = Math.min(bi.fails, 2);
    bi.off = false;
    if (now >= bi.wakeAfter) {
      bi.next = 0;
      bi.wakeAfter = now + Math.max(20000, IME.BI_RETRY_MS);
    } else bi.next = Math.max(bi.next, bi.wakeAfter);
  }
  var whenIdle = function (fn) { try { if (root.requestIdleCallback) root.requestIdleCallback(fn, { timeout: 1500 }); else root.setTimeout(fn, 60); } catch (e) { /* 略過 */ } };
  var loadBigram = function (lex) {
    if (!lex || lex.bi || bi.job || bi.off || !lex.setBigram || Date.now() < bi.next) return;
    bi.job = IME.fetchData('zh-bi').then(function (d) {
      bi.job = null;
      bi.fails = 0;
      if (root.removeEventListener) root.removeEventListener('online', armBigram);
      if (!lex.setBigram(d)) { bi.off = true; return; }
      /* 「游標前是哪個詞」要用的索引在背景建：一次只做幾毫秒就讓出去，免得卡在使用者的按鍵上（建好之前先當作不知道前面是什麼） */
      var warm = function () { try { if (!lex.biWarm(8)) whenIdle(warm); } catch (e) { /* 建不起來：就一直當作不知道 */ } };
      warm();
    }).catch(function () {
      bi.job = null;
      bi.fails++;
      bi.next = Date.now() + IME.BI_RETRY_MS;
      if (bi.fails >= 3) bi.off = true;
      if (root.addEventListener) root.addEventListener('online', armBigram);
    });
  };
  IME.bigramState = function () { var b = IME._lex && IME._lex.bi; return b ? (b.txt ? 'on' : 'warming') : bi.job ? 'loading' : bi.off ? 'off' : bi.fails ? 'retry' : 'none'; };   // 測試與除錯用
  /* 準備某個輸入法（第一次用到才下載） */
  var ensure = function (comp, id) {
    var st = comp.__ime, M = IME.METHODS[id];
    if (!M || !M.mod || st.ready[id] || st.load[id]) return;
    st.load[id] = true; st.err[id] = '';
    paint(comp);
    IME.load(id).then(function (mod) {
      var ime = cfgOf(comp), kbc = comp.state.kbc || {}, learn = kbc.learn !== false;
      if (id === 'zhuyin' || id === 'pinyin') {
        var lex = IME._lex || (IME._lex = mod.open(parsed.zh));
        /* 詞庫的索引是第一次查的時候才建（幾十毫秒）：趁還在顯示「下載中」先用一個丟掉的引擎查一次，免得卡在使用者的第一個按鍵上 */
        if (!IME._warm) { IME._warm = true; try { mod.pinyin(lex, { script: ime.script, learn: false }).feed('n'); } catch (e) { /* 只是暖身 */ } }
        st.engines[id] = id === 'pinyin' ? mod.pinyin(lex, { script: ime.script, user: IME.store('zh'), learn: learn }) : mod.zhuyin(lex, { script: ime.script, user: IME.store('zh'), learn: learn });
        loadBigram(lex);
      } else if (id === 'ja') {
        var dict = IME._jaDict || (IME._jaDict = mod.open(parsed.ja));
        st.engines.ja = mod.create(dict, { user: IME.store('ja'), learn: learn, mode: st.jaMode });
      } else if (id === 'ko') st.engines.ko = mod.create();
      else if (id === 'hand') {
        if (!IME._hw) {
          IME._hw = mod.background ? mod.background(parsed.hw, IME.base + 'hw-worker.js') : mod.open(parsed.hw);
          if (IME._hw.dispose) doc.addEventListener('yw:owner-leaving', IME._hw.dispose, {once:true});
        }
        st.engines.hand = IME._hw;
        /* 聯想詞要中文詞庫：另外載，載不到也不影響手寫 */
        IME.loadScript('Zh', 'zh').then(function (Z) { return IME.fetchData('zh').then(function (d) { var lex2 = IME._lex || (IME._lex = Z.open(d)); st.hwConv = new Z.Conv(lex2, { script: cfgOf(comp).script }); loadBigram(lex2); }); }).catch(function () { /* 沒有聯想詞而已 */ });
      }
      st.load[id] = false; st.ready[id] = true;
      bump(comp); paint(comp);
    }).catch(function (e) {
      st.load[id] = false; st.err[id] = String((e && e.message) || e || '失敗');
      bump(comp); paint(comp);
    });
  };
  IME.retry = function (comp) { var st = comp.__ime, id = cfgOf(comp).cur; st.err[id] = ''; ensure(comp, id); bump(comp); };
  /* 設定改了（繁／簡、要不要學）：套到已經建好的引擎 */
  var syncOpts = function (comp) {
    var st = comp.__ime, ime = cfgOf(comp), learn = !comp.state.kbc || comp.state.kbc.learn !== false, sig = ime.script + '|' + learn;
    if (st.optSig === sig) return; st.optSig = sig;
    ['zhuyin', 'pinyin'].forEach(function (id) { var e = st.engines[id]; if (e) { e.conv.setScript(ime.script); e.conv.opt.learn = learn; } });
    if (st.engines.ja) st.engines.ja.opt.learn = learn;
    if (st.hwConv) st.hwConv.setScript(ime.script);
  };

  /* kbVals 的結果補上輸入法的東西，並記下畫候選列要用的資訊 */
  var post = function (comp, v, app, opts) {
    var st = comp.__ime, ime = cfgOf(comp), want = ime.cur, m = eff(comp), M = IME.METHODS[m], multi = ime.on.length > 1, i;
    if (v.on && want !== 'en' && !st.err[want]) ensure(comp, want);   // 失敗過就不自己一直重試：等使用者按「重試」或重新選這個輸入法
    if (v.on && bi.fails && !bi.off && !bi.job && !doc.hidden &&
        (want === 'zhuyin' || want === 'pinyin' || want === 'hand')) loadBigram(IME._lex);
    syncOpts(comp);
    var eng = st.engines[m], res = st.res, hint = m === 'zhuyin' && eng && eng.spaceHint ? eng.spaceHint() : '';
    var padKeys = [], globe = null;
    for (i = 0; i < v.keys.length; i++) {
      var k = v.keys[i];
      if (k.pad) { padKeys.push(k); continue; }
      if (/ k-space/.test(' ' + k.cls) && (multi || m !== 'en')) { k.t = hint === 'tone1' ? '一聲' : hint === 'pick' ? '選字' : M.space; k.lbl = '空白鍵（' + M.name + '）'; }
      else if (/ k-globe/.test(' ' + k.cls)) { globe = k; k.lbl = multi ? '切換輸入法（目前 ' + M.name + '，長按選擇）' : k.lbl; }
      else if (/ k-jmode/.test(' ' + k.cls)) k.lbl = '切換 ひらがな／カタカナ／英数';
      else if (/ k-hwundo/.test(' ' + k.cls)) k.lbl = '復原一筆';
      else if (/ k-hwclr/.test(' ' + k.cls)) k.lbl = '清除手寫';
    }
    var busy = barBusy(comp);
    if (busy) { v.cands = []; v.hasCands = true; v.noCands = false; }   // 工具列讓位給候選列（留一個空的撐開，「收起鍵盤」仍在最右邊）
    var pad = null;
    if (m === 'hand' && padKeys.length && comp.state.kb.lay === 'abc') {
      var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      padKeys.forEach(function (p) { x0 = Math.min(x0, +p.x); x1 = Math.max(x1, +p.x + +p.w); y0 = Math.min(y0, +p.y); y1 = Math.max(y1, +p.y + v.kh); });
      pad = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }
    st.view = { on: !!v.on, h: v.h, base: v.base, ink: v.ink, accent: v.accent, cand: v.candBg, pet: !!(v.pet && v.pet.on), rad: v.rad, pad: pad, globe: globe ? { x: +globe.x, y: +globe.y, w: +globe.w } : null, panel: !!v.anyPanel };
    if (!st.sk) { try { st.sk = comp.kbSkin((opts && opts.id) || comp.kbSkinId(app)); } catch (e) { /* 略過 */ } }
    void res;
    later(comp);
  };
  var barBusy = function (comp) {
    var st = comp.__ime, ime = cfgOf(comp), want = ime.cur, m = eff(comp), r = st.res;
    if (want !== 'en' && (st.load[want] || st.err[want])) return true;
    if (m === 'hand') return st.hw.strokes.length > 0 || st.hw.cands.length > 0 || !!(st.hw.last && (st.hw.last.alts.length || st.hw.pred.length));
    if (m === 'en' || m === 'ko') return false;
    return !!(r && (r.composing || (r.candidates && r.candidates.length)));
  };
  var later = function (comp) {
    var st = comp.__ime; if (st.pending) return; st.pending = true;
    var run = function () { st.pending = false; paint(comp); };
    Promise.resolve().then(run);
    if (root.requestAnimationFrame) root.requestAnimationFrame(function () { paint(comp); });
  };

  /* ================= 畫面：候選列、展開面板、語言選單、手寫板 ================= */
  var CSS = '.kime{position:absolute;inset:0;pointer-events:none;z-index:8;color:inherit;font-family:inherit}' +
    '.kime>*{pointer-events:auto}' +
    '.kime [hidden]{display:none!important}' +
    '.kime button{font:inherit;color:inherit;border:0;background:none;padding:0;margin:0;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '.kime-bar{position:absolute;left:8px;top:1px;height:44px;display:flex;flex-direction:column;justify-content:center;min-width:0}' +
    '.kime-pre{height:15px;line-height:15px;font-size:12.5px;font-weight:700;letter-spacing:.02em;opacity:.78;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 4px;direction:rtl;text-align:left}' +
    '.kime-pre span{direction:ltr;unicode-bidi:embed}' +
    '.kime-row{display:flex;align-items:center;gap:4px;height:29px;min-width:0}' +
    '.kime-cands{flex:1;min-width:0;display:flex;gap:4px;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;touch-action:pan-x;-webkit-overflow-scrolling:touch}' +
    '.kime-cands::-webkit-scrollbar{display:none}' +
    '.kime-c{flex:none;height:28px;min-width:30px;padding:0 9px!important;border-radius:9px;font-size:15.5px;font-weight:600;white-space:nowrap;background:var(--kime-cand)!important}' +
    '.kime-c.first{font-weight:800}' +
    '.kime-c.sel{box-shadow:inset 0 0 0 1.5px var(--kime-acc)}' +
    '.kime-c.alt{opacity:.72}' +
    '.kime-c.pred{background:none!important;box-shadow:inset 0 0 0 1px var(--kime-cand)}' +
    '.kime-c:active{filter:brightness(1.25)}' +
    '.kime-sep{flex:none;width:1px;height:16px;align-self:center;background:currentColor;opacity:.25}' +
    '.kime-more{flex:none;width:30px;height:28px;border-radius:9px;display:flex!important;align-items:center;justify-content:center;opacity:.8}' +
    '.kime-more svg{width:16px;height:16px}' +
    '.kime-msg{display:flex;align-items:center;gap:8px;height:30px;font-size:12.5px;font-weight:700;padding:0 4px;white-space:nowrap}' +
    '.kime-msg button{height:26px;padding:0 10px!important;border-radius:13px;background:var(--kime-cand)!important;font-size:12px;font-weight:800}' +
    '.kime-spin{width:13px;height:13px;border-radius:50%;border:2px solid currentColor;border-right-color:transparent;animation:kimeSpin .8s linear infinite;flex:none;opacity:.8}' +
    '@keyframes kimeSpin{to{transform:rotate(360deg)}}' +
    '.kime-panel{position:absolute;left:0;right:0;top:46px;bottom:0;display:flex;flex-direction:column;border-radius:0 0 0 0;overflow:hidden}' +
    '.kime-panel::before,.kime-menu::before{content:"";position:absolute;inset:0;background:var(--kime-base);z-index:-1;opacity:.6}' +
    '.kime-panel,.kime-menu{background:var(--kime-under);isolation:isolate}' +
    '.kime-grid{flex:1;overflow-y:auto;display:flex;flex-wrap:wrap;align-content:flex-start;gap:6px;padding:6px 8px;touch-action:pan-y;scrollbar-width:none}' +
    '.kime-grid::-webkit-scrollbar{display:none}' +
    '.kime-grid .kime-c{height:36px;min-width:40px;font-size:17px;flex:1 0 auto;max-width:100%}' +
    '.kime-foot{flex:none;display:flex;gap:6px;padding:4px 8px 12px}' +
    '.kime-foot button{flex:1;height:34px;border-radius:10px;background:var(--kime-cand)!important;font-size:12.5px;font-weight:800}' +
    '.kime-menu{position:absolute;min-width:150px;border-radius:14px;padding:6px;box-shadow:0 10px 30px -8px rgba(0,0,0,.55),inset 0 0 0 1px rgba(127,127,127,.28);overflow:hidden;z-index:3}' +
    '.kime-menu button{display:flex!important;align-items:center;gap:8px;width:100%;height:38px;padding:0 10px!important;border-radius:9px;font-size:14px;font-weight:700;text-align:left;white-space:nowrap}' +
    '.kime-menu button[aria-checked="true"]{background:var(--kime-cand)!important}' +
    '.kime-menu button i{width:16px;font-style:normal;color:var(--kime-acc);flex:none}' +
    '.kime-add{display:flex;flex-wrap:wrap;gap:4px;padding:2px 4px;max-width:200px}.kime-menu .kime-add button{width:auto;height:30px;padding:0 9px!important;font-size:12.5px;border-radius:15px;box-shadow:inset 0 0 0 1px rgba(127,127,127,.3)}' +
    '.kime-menu hr{border:0;height:1px;background:currentColor;opacity:.16;margin:4px 6px}' +
    '.kime-pad{position:absolute;border-radius:14px;background:var(--kime-cand);box-shadow:inset 0 0 0 1px rgba(127,127,127,.25);overflow:hidden;touch-action:none}' +
    '.kime-pad canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}' +
    '.kime-pad .kime-guide{position:absolute;inset:0;pointer-events:none;opacity:.14;background:linear-gradient(currentColor,currentColor) 50% 0/1px 100% no-repeat,linear-gradient(currentColor,currentColor) 0 50%/100% 1px no-repeat}' +
    '.kime-pad .kime-hint{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);text-align:center;font-size:13px;font-weight:700;opacity:.4;pointer-events:none}' +
    '.kb.rm .kime-spin{animation:none}';
  /* 字是淺色的（＝深色鍵盤）嗎：選單與展開面板的底色跟著它 */
  var lightInk = function (c) {
    var m = /^#([0-9a-f]{3,8})$/i.exec(String(c || '').trim()), r, g, b;
    if (m) { var h = m[1]; if (h.length < 6) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16); }
    else { m = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(String(c || '')); if (!m) return true; r = +m[1]; g = +m[2]; b = +m[3]; }
    return (r * 299 + g * 587 + b * 114) / 1000 > 140;
  };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var hostOf = function (comp) {
    var st = comp.__ime, kb = doc.getElementById('kbroot'); if (!kb) return null;
    var h = kb.querySelector(':scope > .kime');
    if (!h) {
      if (!doc.getElementById('kime-css')) { var s = doc.createElement('style'); s.id = 'kime-css'; s.textContent = CSS; doc.head.appendChild(s); }
      h = doc.createElement('div'); h.className = 'kime'; h.setAttribute('data-no-hans', ''); h.setAttribute('data-ime', '');
      h.innerHTML = '<div class="kime-bar" hidden></div><div class="kime-pad" hidden><i class="kime-guide"></i><canvas></canvas><div class="kime-hint">在這裡寫字</div></div><div class="kime-panel" hidden></div><div class="kime-menu" role="menu" aria-label="輸入法" hidden></div>';
      kb.appendChild(h);
      h.addEventListener('click', function (e) { onClick(comp, e); });
      h.addEventListener('pointerdown', function (e) { if (e.target.closest && e.target.closest('button')) e.preventDefault(); });
      hwBind(comp, h.querySelector('.kime-pad'));
      st.sig = {};
    }
    return h;
  };
  var onClick = function (comp, e) {
    var b = e.target.closest ? e.target.closest('button') : null, st = comp.__ime; if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var act = b.getAttribute('data-act'), i = b.getAttribute('data-i');
    if (i !== null && i !== undefined) { IME.pick(comp, +i); return; }
    if (act === 'more') { st.more = !st.more; tick(comp, 'fn'); paint(comp); }
    else if (act === 'retry') IME.retry(comp);
    else if (act === 'useen') IME.select(comp, 'en');
    else if (act === 'pgup' || act === 'pgdn') { var g = b.parentNode.parentNode.querySelector('.kime-grid'); if (g) g.scrollTop += (act === 'pgup' ? -1 : 1) * Math.max(60, g.clientHeight - 40); }
    else if (act === 'method') { st.menu = false; tick(comp, 'fn'); IME.select(comp, b.getAttribute('data-id')); }
    else if (act === 'add') { var nid = b.getAttribute('data-id'), on = cfgOf(comp).on.slice(); st.menu = false; tick(comp, 'fn'); if (IME.METHODS[nid] && on.indexOf(nid) < 0) { on.splice(Math.max(0, on.indexOf('en')), 0, nid); setIme(comp, { on: on }); } IME.select(comp, nid); }
  };
  /* 「展開更多候選」用九宮格的點（旁邊就是「收起鍵盤」的向下箭頭，長得一樣會按錯） */
  var CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 6h.01M12 6h.01M18.5 6h.01M5.5 12h.01M12 12h.01M18.5 12h.01M5.5 18h.01M12 18h.01M18.5 18h.01"/></svg>';
  var CHEV_UP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>';
  /* 目前要顯示的候選：[{ t, cls }] */
  var candList = function (comp) {
    var st = comp.__ime, m = eff(comp), r = st.res, out = [], i;
    if (m === 'hand') {
      var hw = st.hw;
      if (hw.cands.length) for (i = 0; i < hw.cands.length; i++) out.push({ t: hw.cands[i], cls: i ? '' : 'first' });
      else if (hw.last) { for (i = 0; i < hw.last.alts.length; i++) out.push({ t: hw.last.alts[i], cls: 'alt' }); if (hw.last.alts.length && hw.pred.length) out.push({ sep: true }); for (i = 0; i < hw.pred.length; i++) out.push({ t: hw.pred[i], cls: 'pred' }); }
      return out;
    }
    if (!r || !r.candidates) return out;
    for (i = 0; i < r.candidates.length; i++) out.push({ t: r.candidates[i].t, cls: (r.predicting ? 'pred' : i === 0 && r.sel < 0 ? 'first' : '') + (r.sel === i ? ' sel' : '') });
    return out;
  };
  var paint = function (comp) {
    var st = comp.__ime; if (!st || !doc) return;
    var h = hostOf(comp), v = st.view; if (!h || !v) return;
    var ime = cfgOf(comp), want = ime.cur, m = eff(comp), r = st.res;
    h.style.setProperty('--kime-cand', v.cand || 'rgba(127,127,127,.18)'); h.style.setProperty('--kime-acc', v.accent || 'currentColor'); h.style.setProperty('--kime-base', v.base || '#222'); h.style.setProperty('--kime-under', lightInk(v.ink) ? 'rgba(24,26,40,.95)' : 'rgba(250,250,252,.95)');
    var bar = h.children[0], pad = h.children[1], panel = h.children[2], menu = h.children[3], html = '', i;
    /* --- 候選列 --- */
    var list = candList(comp), busy = barBusy(comp) && !v.panel;
    if (busy) {
      if (want !== 'en' && st.load[want]) html = '<div class="kime-msg" role="status"><i class="kime-spin"></i>下載輸入法資料…（' + esc(IME.METHODS[want].name) + '）</div>';
      else if (want !== 'en' && st.err[want]) html = '<div class="kime-msg" role="alert">' + esc(IME.METHODS[want].name) + '的資料下載失敗<button data-act="retry">重試</button><button data-act="useen">先用 English</button></div>';
      else {
        var pre = m === 'hand' ? '' : (r && r.preedit) || '';
        if (pre) html += '<div class="kime-pre"><span>' + esc(pre) + '</span></div>';
        html += '<div class="kime-row"><div class="kime-cands" role="listbox" aria-label="候選字">';
        for (i = 0; i < list.length && i < 40; i++) html += list[i].sep ? '<i class="kime-sep"></i>' : '<button class="kime-c ' + list[i].cls + '" role="option" data-i="' + i + '">' + esc(list[i].t) + '</button>';
        html += '</div>' + (list.length > 5 ? '<button class="kime-more" data-act="more" aria-label="' + (st.more ? '收起候選' : '展開更多候選') + '" aria-expanded="' + !!st.more + '">' + (st.more ? CHEV_UP : CHEV) + '</button>' : '') + '</div>';
      }
    }
    var right = v.pet ? 100 : 48;
    if (st.sig.bar !== html + right) {
      st.sig.bar = html + right; bar.hidden = !html; bar.style.right = right + 'px';
      var keep = bar.querySelector('.kime-cands'), sc = keep && st.sig.barKey === (r && r.preedit) ? keep.scrollLeft : 0;
      bar.innerHTML = html; st.sig.barKey = r && r.preedit;
      if (sc) { var nc = bar.querySelector('.kime-cands'); if (nc) nc.scrollLeft = sc; }
      if (r && r.sel > 0) { var se = bar.querySelector('.kime-c.sel'); if (se && se.scrollIntoView) { try { se.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* 略過 */ } } }
    }
    /* --- 展開的候選面板 --- */
    var ph = '';
    if (st.more && busy && list.length) {
      ph = '<div class="kime-grid" role="listbox" aria-label="全部候選">';
      for (i = 0; i < list.length; i++) if (!list[i].sep) ph += '<button class="kime-c ' + list[i].cls + '" role="option" data-i="' + i + '">' + esc(list[i].t) + '</button>';
      ph += '</div><div class="kime-foot"><button data-act="pgup" aria-label="上一頁">上一頁</button><button data-act="pgdn" aria-label="下一頁">下一頁</button><button data-act="more">收起</button></div>';
    }
    if (st.sig.panel !== ph) { st.sig.panel = ph; panel.hidden = !ph; panel.innerHTML = ph; }
    /* --- 語言選單 --- */
    var mh = '';
    if (st.menu && v.globe) {
      for (i = 0; i < ime.on.length; i++) { var M = IME.METHODS[ime.on[i]]; mh += '<button role="menuitemradio" aria-checked="' + (ime.on[i] === want) + '" data-act="method" data-id="' + M.id + '"><i>' + (ime.on[i] === want ? '✓' : '') + '</i>' + esc(M.name) + '</button>'; }
      var rest = IME.ORDER.filter(function (id) { return ime.on.indexOf(id) < 0; });   // 還沒開的：點一下就開啟並切過去（完整的開關與排序在鍵盤工作室）
      if (rest.length) { mh += '<hr><div class="kime-add">'; for (i = 0; i < rest.length; i++) mh += '<button role="menuitem" data-act="add" data-id="' + rest[i] + '" aria-label="加入' + esc(IME.METHODS[rest[i]].name) + '">＋ ' + esc(IME.METHODS[rest[i]].name) + '</button>'; mh += '</div>'; }
      mh += '<hr><button role="menuitem" data-act="method" data-id="native"><i></i>系統輸入法</button>';
    }
    if (st.sig.menu !== mh) { st.sig.menu = mh; menu.hidden = !mh; menu.innerHTML = mh; if (mh) { menu.style.left = Math.max(6, v.globe.x - 6) + 'px'; menu.style.bottom = (v.h - v.globe.y + 8) + 'px'; } }
    /* --- 手寫板 --- */
    var showPad = m === 'hand' && !!v.pad && !st.more && !v.panel;
    var ps = showPad ? [v.pad.x, v.pad.y, v.pad.w, v.pad.h].join(',') : '';
    if (st.sig.pad !== ps) {
      st.sig.pad = ps; pad.hidden = !showPad;
      if (showPad) { pad.style.left = v.pad.x + 'px'; pad.style.top = v.pad.y + 'px'; pad.style.width = v.pad.w + 'px'; pad.style.height = v.pad.h + 'px'; hwRedraw(comp); }
    }
    if (showPad) { var hint = pad.querySelector('.kime-hint'); if (hint) hint.hidden = st.hw.strokes.length > 0 || !!st.hw.cur; }
  };
  IME.paint = paint;

  /* ================= 手寫 ================= */
  var hwCtx = function (comp) {
    var h = hostOf(comp); if (!h) return null;
    var pad = h.children[1], cv = pad.querySelector('canvas'), w = pad.clientWidth, hh = pad.clientHeight, dpr = Math.min(3, root.devicePixelRatio || 1);
    if (!w || !hh) return null;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(hh * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr); }
    var ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 4.2; ctx.strokeStyle = root.getComputedStyle(pad).color || '#fff';
    return { ctx: ctx, w: w, h: hh, pad: pad, cv: cv };
  };
  var hwRedraw = function (comp) {
    var st = comp.__ime, c = hwCtx(comp); if (!c) return;
    c.ctx.clearRect(0, 0, c.w, c.h);
    st.hw.strokes.concat(st.hw.cur ? [st.hw.cur] : []).forEach(function (s) {
      c.ctx.beginPath();
      if (s.length === 1) { c.ctx.arc(s[0][0], s[0][1], 1.2, 0, 6.3); c.ctx.stroke(); return; }
      c.ctx.moveTo(s[0][0], s[0][1]); for (var i = 1; i < s.length; i++) c.ctx.lineTo(s[i][0], s[i][1]); c.ctx.stroke();
    });
  };
  var hwBind = function (comp, pad) {
    var st = comp.__ime, hw = st.hw, scale = function () { var r = pad.getBoundingClientRect(); return { r: r, k: r.width ? pad.clientWidth / r.width : 1 }; };
    var pt = function (e) { var s = scale(); return [(e.clientX - s.r.left) * s.k, (e.clientY - s.r.top) * s.k]; };
    pad.addEventListener('pointerdown', function (e) {
      if (eff(comp) !== 'hand' || hw.cur || e.button > 0) return;
      e.preventDefault(); e.stopPropagation();
      if (hw.pending) hw.pending.commit = false;
      try { pad.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
      clearTimeout(hw.timer);
      if (hw.last) { hw.last = null; hw.pred = []; }   // 開始寫下一個字：上一個字定下來
      hw.cur = [pt(e)]; hw.pid = e.pointerId; hwRedraw(comp); paint(comp);
    });
    pad.addEventListener('pointermove', function (e) {
      if (!hw.cur || e.pointerId !== hw.pid) return;
      var p = pt(e), q = hw.cur[hw.cur.length - 1];
      if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) < 1.5) return;
      hw.cur.push(p);
      var c = hwCtx(comp); if (c) { c.ctx.beginPath(); c.ctx.moveTo(q[0], q[1]); c.ctx.lineTo(p[0], p[1]); c.ctx.stroke(); }
    });
    var end = function (e) {
      if (!hw.cur || (e && e.pointerId !== hw.pid)) return;
      hw.strokes.push(hw.cur); hw.cur = null;
      hwRecognize(comp);
      clearTimeout(hw.timer); hw.timer = setTimeout(function () { hwAuto(comp); }, cfgOf(comp).pause);
    };
    // A system gesture or a second finger must never commit half a
    // stroke. Keep the completed strokes ready for a deliberate choice.
    function interrupt(e) {
      if (!hw.cur || e.pointerId !== hw.pid) return;
      clearTimeout(hw.timer);
      hw.cur = hw.pid = null;
      hwRedraw(comp);
    }
    pad.addEventListener('pointerup', end);
    pad.addEventListener('pointercancel', interrupt);
    pad.addEventListener('lostpointercapture', interrupt);
  };
  var hwCancel = function (hw) {
    hw.stamp = (hw.stamp || 0) + 1;
    if (hw.pending) { hw.pending.cancel(); hw.pending = null; }
  };
  var hwRecognize = function (comp, immediate) {
    var st = comp.__ime, hw = st.hw, rec = st.engines.hand;
    hwCancel(hw);
    if (!rec || !hw.strokes.length) { hw.cands = []; later(comp); bump(comp); return; }
    var c = hwCtx(comp), t0 = root.performance ? root.performance.now() : 0;
    var options = { limit: 12, script: cfgOf(comp).script, size: c ? Math.max(c.w, c.h) : 200 };
    function apply(res) {
      hw.ms = root.performance ? root.performance.now() - t0 : 0;
      hw.cands = res.map(function (x) { return x.c; });
      hwSystem(comp);
      bump(comp); paint(comp);
    }
    if (immediate || !rec.submit) { apply(rec.recognize(hw.strokes, options)); return; }
    hw.cands = [];
    var task = hw.pending = rec.submit(hw.strokes, options);
    task.result.then(function (res) {
      if (hw.pending !== task || comp.__ime !== st) return;
      hw.pending = null;
      if (!res || !hw.strokes.length || root.YWIdn?.isCurrent?.() === false) return;
      apply(res);
      if (task.commit && !hw.cur) hwAuto(comp);
    });
  };
  /* 瀏覽器有 Handwriting Recognition API 時（目前主要是 ChromeOS）：把它的結果排到前面；沒有就只用離線比對。筆跡不會離開這台裝置。 */
  var hwSystem = function (comp) {
    var st = comp.__ime, hw = st.hw, nav = root.navigator;
    if (!nav || typeof nav.createHandwritingRecognizer !== 'function' || hw.sysOff) return;
    var strokes = hw.strokes.slice(), stamp = (hw.stamp = (hw.stamp || 0) + 1);
    var get = hw.sys || (hw.sys = nav.createHandwritingRecognizer({ languages: [cfgOf(comp).script === 'hans' ? 'zh-Hans' : 'zh-Hant'] }).catch(function () { hw.sysOff = true; return null; }));
    get.then(function (recog) {
      if (!recog || hw.stamp !== stamp) return null;
      var d = recog.startDrawing({ recognitionType: 'text', alternatives: 5 });
      strokes.forEach(function (s) { var hs = new root.HandwritingStroke(); s.forEach(function (p, i) { hs.addPoint({ x: p[0], y: p[1], t: i * 12 }); }); d.addStroke(hs); });
      return d.getPrediction().then(function (ps) {
        if (hw.stamp !== stamp || !hw.strokes.length || !ps || !ps.length) return;
        var top = ps.map(function (x) { return x.text; }).filter(function (x) { return x && Array.from(x).length === 1; });
        if (!top.length) return;
        hw.cands = top.concat(hw.cands.filter(function (x) { return top.indexOf(x) < 0; })).slice(0, 12);
        paint(comp);
      });
    }).catch(function () { hw.sysOff = true; });
  };
  var hwPredict = function (comp, ch) { var st = comp.__ime; try { return st.hwConv ? st.hwConv.predict(ch, 10).map(function (x) { return x.t; }) : []; } catch (e) { return []; } };
  var hwCommit = function (comp, i) {   // 把第 i 個候選送出，其餘留著當「改成這個字」
    var st = comp.__ime, hw = st.hw, t = hw.cands[i]; if (!t) return;
    clearTimeout(hw.timer);
    st.o.kbIns.call(comp, t);
    hw.ctx = ((hw.ctx || '') + t).slice(-4);
    hw.last = { t: t, alts: hw.cands.filter(function (x, j) { return j !== i; }).slice(0, 8) }; hw.pred = hwPredict(comp, hw.ctx);
    hwCancel(hw); hw.strokes = []; hw.cur = null; hw.cands = [];
    hwRedraw(comp); bump(comp); paint(comp);
  };
  var hwAuto = function (comp) {
    var hw = comp.__ime.hw;
    if (hw.cur || !hw.strokes.length) return;
    // 第一次啟動或較慢的裝置可能還在辨識。等這一版筆跡完成，不能直接清掉。
    if (hw.pending) { hw.pending.commit = true; return; }
    if (hw.cands.length) hwCommit(comp, 0); else hwClear(comp, true);
  };
  var hwPick = function (comp, i) {
    var st = comp.__ime, hw = st.hw;
    if (hw.pending) hwRecognize(comp, true);
    if (hw.cands.length) { hwCommit(comp, i); return; }
    if (!hw.last) return;
    var list = candList(comp), it = list[i]; if (!it || it.sep) return;
    if (it.cls === 'alt') {   // 改成另一個字：把剛送出的那個字換掉
      var g = comp.kbGet(), t = g.t || '', c = caretOf(g), old = hw.last.t;
      if (t.slice(c - old.length, c) === old) comp.kbPut(t.slice(0, c - old.length) + it.t + t.slice(c), c - old.length + it.t.length); else st.o.kbIns.call(comp, it.t);
      hw.ctx = ((hw.ctx || '').slice(0, -old.length) + it.t).slice(-4);
      hw.last = { t: it.t, alts: [] }; hw.pred = hwPredict(comp, hw.ctx);
    } else {   // 聯想詞
      st.o.kbIns.call(comp, it.t);
      hw.ctx = ((hw.ctx || '') + it.t).slice(-4);
      hw.last = { t: it.t, alts: [] }; hw.pred = hwPredict(comp, hw.ctx);
    }
    bump(comp); paint(comp);
  };
  var hwUndo = function (comp) { var hw = comp.__ime.hw; clearTimeout(hw.timer); if (!hw.strokes.length) return; hw.strokes.pop(); hwRedraw(comp); hwRecognize(comp); if (hw.strokes.length) hw.timer = setTimeout(function () { hwAuto(comp); }, cfgOf(comp).pause); };
  var hwClear = function (comp, repaint) { var hw = comp.__ime.hw; clearTimeout(hw.timer); hwCancel(hw); hw.strokes = []; hw.cur = null; hw.cands = []; if (repaint) { hwRedraw(comp); bump(comp); paint(comp); } };
  var hwKey = function (comp, key) {
    var st = comp.__ime, hw = st.hw;
    if (hw.strokes.length) {
      if (key === 'BS') { hwClear(comp, true); return; }
      // 使用者已明確選字或按下空白、換行時，必須先按最新筆跡定字，以免後面的字先送出。
      if (hw.pending) hwRecognize(comp, true);
      if (hw.cands.length) hwCommit(comp, 0); else hwClear(comp, true);
      if (key === 'SPACE' || key === 'ENTER') return;   // 有筆跡時：空白／換行＝選第一個候選
    }
    hw.last = null; hw.pred = []; if (key === 'BS' || key === 'SPACE' || key === 'ENTER') hw.ctx = '';
    fallback(comp, key); paint(comp);
  };

  /* ================= 給鍵盤工作室的「輸入法」設定 ================= */
  IME.settings = function (comp) {
    var ime = cfgOf(comp), set = function (p) { setIme(comp, p); resetAll(comp); bump(comp); };
    var rows = ime.on.concat(IME.ORDER.filter(function (id) { return ime.on.indexOf(id) < 0; })).map(function (id) {
      var M = IME.METHODS[id], on = ime.on.indexOf(id) >= 0, idx = ime.on.indexOf(id);
      return { id: id, name: M.name, about: M.about, on: on, onS: String(on), lock: id === 'en', canUp: on && idx > 0, canDown: on && idx < ime.on.length - 1, noUp: !(on && idx > 0), noDown: !(on && idx < ime.on.length - 1),
        toggle: function () { if (id === 'en') return; var list = ime.on.slice(); if (on) list.splice(idx, 1); else list.splice(Math.max(0, list.indexOf('en')), 0, id); set({ on: list, cur: list.indexOf(ime.cur) >= 0 ? ime.cur : list[0] }); },
        up: function () { if (idx <= 0) return; var l = ime.on.slice(); l.splice(idx - 1, 0, l.splice(idx, 1)[0]); set({ on: l }); },
        down: function () { if (idx < 0 || idx >= ime.on.length - 1) return; var l = ime.on.slice(); l.splice(idx + 1, 0, l.splice(idx, 1)[0]); set({ on: l }); } };
    });
    return { rows: rows, script: ime.script, hant: String(ime.script === 'hant'), hans: String(ime.script === 'hans'), setHant: function () { set({ script: 'hant' }); }, setHans: function () { set({ script: 'hans' }); },
      pause: ime.pause, pauseT: (ime.pause / 1000).toFixed(1) + ' 秒', setPause: function (e) { setIme(comp, { pause: +((e && e.target && e.target.value) || e || 800) }); },
      learned: IME.learnCount(), clear: function () { IME.learnClear(); if (comp.kbCfg) comp.kbCfg({ hist: [] }); bump(comp); }, cur: ime.cur, curName: IME.METHODS[ime.cur].name };
  };
  return IME;
});
