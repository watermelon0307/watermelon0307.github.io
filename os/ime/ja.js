/* WARMTH 鍵盤 · 日文輸入法引擎
   1. 羅馬字 → 假名（邊打邊變）：っ（子音重複）、ん（nn／n'／n＋子音）、小假名（xa／la…、xtu／ltu）、長音（-→ー）
   2. 假名 → 漢字／片假名：詞典 os/ime/data/ja.bin（IPADIC：讀音 → 表記＋代價＋詞類），
      在假名串上找所有對得上的詞，用「詞的代價＋詞類之間的連接代價」做 Viterbi（簡單的文節切分）。
   純狀態機：feed(key) → { preedit, candidates, commit, handled, sel }，Node 裡可以直接測。
   按鍵：空白＝變換（再按＝下一個候選）、Enter＝確定（沒變換時送出假名）、倒退＝改假名。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WarmthIMEJa = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- 羅馬字表 ---------- */
  var T = {};
  var add = function (rows) { rows.split(' ').forEach(function (p) { var i = p.indexOf(':'); T[p.slice(0, i)] = p.slice(i + 1); }); };
  add('a:あ i:い u:う e:え o:お ka:か ki:き ku:く ke:け ko:こ ga:が gi:ぎ gu:ぐ ge:げ go:ご sa:さ si:し shi:し su:す se:せ so:そ za:ざ zi:じ ji:じ zu:ず ze:ぜ zo:ぞ');
  add('ta:た ti:ち chi:ち tu:つ tsu:つ te:て to:と da:だ di:ぢ du:づ de:で do:ど na:な ni:に nu:ぬ ne:ね no:の ha:は hi:ひ hu:ふ fu:ふ he:へ ho:ほ ba:ば bi:び bu:ぶ be:べ bo:ぼ pa:ぱ pi:ぴ pu:ぷ pe:ぺ po:ぽ');
  add('ma:ま mi:み mu:む me:め mo:も ya:や yu:ゆ yo:よ ra:ら ri:り ru:る re:れ ro:ろ wa:わ wo:を wi:うぃ we:うぇ nn:ん n\':ん xn:ん');
  add('kya:きゃ kyi:きぃ kyu:きゅ kye:きぇ kyo:きょ gya:ぎゃ gyi:ぎぃ gyu:ぎゅ gye:ぎぇ gyo:ぎょ sya:しゃ syi:しぃ syu:しゅ sye:しぇ syo:しょ sha:しゃ shu:しゅ she:しぇ sho:しょ');
  add('zya:じゃ zyi:じぃ zyu:じゅ zye:じぇ zyo:じょ ja:じゃ ju:じゅ je:じぇ jo:じょ jya:じゃ jyi:じぃ jyu:じゅ jye:じぇ jyo:じょ tya:ちゃ tyi:ちぃ tyu:ちゅ tye:ちぇ tyo:ちょ cha:ちゃ chu:ちゅ che:ちぇ cho:ちょ cya:ちゃ cyi:ちぃ cyu:ちゅ cye:ちぇ cyo:ちょ');
  add('dya:ぢゃ dyi:ぢぃ dyu:ぢゅ dye:ぢぇ dyo:ぢょ nya:にゃ nyi:にぃ nyu:にゅ nye:にぇ nyo:にょ hya:ひゃ hyi:ひぃ hyu:ひゅ hye:ひぇ hyo:ひょ bya:びゃ byi:びぃ byu:びゅ bye:びぇ byo:びょ pya:ぴゃ pyi:ぴぃ pyu:ぴゅ pye:ぴぇ pyo:ぴょ');
  add('mya:みゃ myi:みぃ myu:みゅ mye:みぇ myo:みょ rya:りゃ ryi:りぃ ryu:りゅ rye:りぇ ryo:りょ fa:ふぁ fi:ふぃ fe:ふぇ fo:ふぉ fya:ふゃ fyu:ふゅ fyo:ふょ va:ゔぁ vi:ゔぃ vu:ゔ ve:ゔぇ vo:ゔぉ vyu:ゔゅ');
  add('tsa:つぁ tsi:つぃ tse:つぇ tso:つぉ tha:てゃ thi:てぃ thu:てゅ the:てぇ tho:てょ dha:でゃ dhi:でぃ dhu:でゅ dhe:でぇ dho:でょ twu:とぅ dwu:どぅ wha:うぁ whi:うぃ whu:う whe:うぇ who:うぉ');
  add('kwa:くぁ kwi:くぃ kwe:くぇ kwo:くぉ gwa:ぐぁ qa:くぁ qi:くぃ qe:くぇ qo:くぉ ye:いぇ');
  add('xa:ぁ xi:ぃ xu:ぅ xe:ぇ xo:ぉ la:ぁ li:ぃ lu:ぅ le:ぇ lo:ぉ xya:ゃ xyu:ゅ xyo:ょ lya:ゃ lyu:ゅ lyo:ょ xtu:っ ltu:っ xtsu:っ ltsu:っ xwa:ゎ lwa:ゎ xka:ヵ lka:ヵ xke:ヶ lke:ヶ');
  add('-:ー ,:、 .:。 [:「 ]:」 /:・ ~:〜 ?:？ !:！');
  var PREFIX = new Set(); Object.keys(T).forEach(function (k) { for (var i = 1; i < k.length; i++) PREFIX.add(k.slice(0, i)); });
  var VOWEL = /[aiueo]/, CONS = /[bcdfghjklmpqrstvwxyz]/;

  /* 把一段羅馬字轉成假名；回傳 { kana, rest }（rest＝還沒湊成一個假名的字母） */
  function romaji(str, flush) {
    var kana = '', rom = '';
    for (var i = 0; i < str.length; i++) {
      rom += str[i];
      for (;;) {
        if (T[rom] && !(rom === 'n')) { kana += T[rom]; rom = ''; break; }
        if (PREFIX.has(rom)) break;
        if (!rom) break;
        if (rom.length >= 2 && rom[0] === 'n') { kana += 'ん'; rom = rom.slice(1); continue; }                       // n＋子音
        if (rom.length >= 2 && rom[0] === rom[1] && CONS.test(rom[0])) { kana += 'っ'; rom = rom.slice(1); continue; } // 子音重複
        if (rom.length >= 2 && rom[0] === 't' && rom[1] === 'c') { kana += 'っ'; rom = rom.slice(1); continue; }       // tch → っち
        kana += rom[0]; rom = rom.slice(1);
      }
    }
    if (flush && rom) { if (rom === 'n') { kana += 'ん'; rom = ''; } }
    return { kana: kana, rest: rom };
  }
  var toKata = function (s) { var o = ''; for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); o += c >= 0x3041 && c <= 0x3096 ? String.fromCharCode(c + 0x60) : s[i]; } return o; };
  var toHira = function (s) { var o = ''; for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); o += c >= 0x30A1 && c <= 0x30F6 ? String.fromCharCode(c - 0x60) : s[i]; } return o; };
  void VOWEL;

  /* ---------- 詞典 ---------- */
  function Dict(data) {
    var s = data.s;
    this.meta = data.meta;
    this.keys = s.keys.split('\n');            // 讀音（平假名），已排序
    this.kcnt = s.kcnt;                         // 每個讀音有幾個詞
    this.surf = s.surf.split('\n');             // 表記（空字串＝和讀音一樣）
    this.cost = new Int16Array(s.cost.buffer, s.cost.byteOffset, s.cost.length);   // 詞的代價（已除以 meta.scale）
    this.cls = s.cls;                           // 詞類（連接代價用）
    this.conn = new Int8Array(s.conn.buffer, s.conn.byteOffset, s.conn.length); this.nc = data.meta.classes;   // 連接代價：conn[前一個詞的類 × nc + 這個詞的類]
    this.kstart = new Uint32Array(this.keys.length + 1);
    for (var i = 0, w = 0; i < this.keys.length; i++) { this.kstart[i] = w; w += s.kcnt[i]; this.kstart[i + 1] = w; }
    this.maxLen = data.meta.maxLen || 12;
  }
  Dict.prototype.find = function (key) {
    var lo = 0, hi = this.keys.length - 1, keys = this.keys;
    while (lo <= hi) { var m = (lo + hi) >> 1, x = keys[m]; if (x === key) return m; if (x < key) lo = m + 1; else hi = m - 1; }
    return -1;
  };
  Dict.prototype.cc = function (r, l) { return this.conn[r * this.nc + l]; };

  function MemUser() { this.m = new Map(); }
  MemUser.prototype.get = function (k) { return this.m.get(k) || null; };
  MemUser.prototype.add = function (k, w) { var a = this.m.get(k); if (!a) this.m.set(k, (a = [])); for (var i = 0; i < a.length; i++) if (a[i][0] === w) { a[i][1]++; return; } a.push([w, 1]); };

  var UNK_COST = 230, USER_COST = 36;   // 單位和詞典一樣（IPADIC 的代價除以 scale）
  /* 整串假名 → { path: [{from,to,t,k}], firsts: [{t,len,cost}] } */
  function convert(dict, user, kana) {
    var n = kana.length, best = new Array(n + 1), i, L, j, unk = dict.meta.unk || 0;
    for (i = 0; i <= n; i++) best[i] = [];   // best[i]：到位置 i、以各種右詞類結尾的最佳狀態（每個位置最多留 6 個）
    best[0].push({ cost: 0, rid: 0, prev: null, from: 0, t: '', k: '' });
    var firsts = [];
    var relax = function (from, to, t, k, wcost, lid, rid) {
      var src = best[from], bestC = Infinity, bp = null;
      for (var x = 0; x < src.length; x++) { var c = src[x].cost + dict.cc(src[x].rid, lid) + wcost; if (c < bestC) { bestC = c; bp = src[x]; } }
      if (!bp) return;
      var dst = best[to];
      for (var y = 0; y < dst.length; y++) if (dst[y].rid === rid) { if (bestC < dst[y].cost) dst[y] = { cost: bestC, rid: rid, prev: bp, from: from, t: t, k: k }; return; }
      dst.push({ cost: bestC, rid: rid, prev: bp, from: from, t: t, k: k });
      if (dst.length > 8) { dst.sort(function (a, b) { return a.cost - b.cost; }); dst.length = 8; }
    };
    for (i = 0; i < n; i++) {
      if (!best[i].length) continue;
      var any = false;
      for (L = Math.min(dict.maxLen, n - i); L >= 1; L--) {
        var key = kana.substr(i, L), ul = user ? user.get(key) : null, g = dict.find(key);
        if (ul) for (j = 0; j < ul.length; j++) { relax(i, i + L, ul[j][0], key, Math.max(5, USER_COST - ul[j][1] * 5), unk, unk); if (i === 0) firsts.push({ t: ul[j][0], k: key, len: L, cost: -1000 + j, user: true }); any = true; }
        if (g < 0) continue;
        any = true;
        for (j = dict.kstart[g]; j < dict.kstart[g + 1]; j++) {
          var tx = dict.surf[j] || key;
          relax(i, i + L, tx, key, dict.cost[j], dict.cls[j], dict.cls[j]);
          if (i === 0) firsts.push({ t: tx, k: key, len: L, cost: dict.cost[j] });
        }
      }
      /* 詞典沒有的：一個假名照原樣（代價很高，只是讓路走得通） */
      relax(i, i + 1, kana[i], kana[i], any ? UNK_COST : UNK_COST / 2, unk, unk);
    }
    var end = null;
    for (j = 0; j < best[n].length; j++) { var c = best[n][j].cost + dict.cc(best[n][j].rid, 0); if (!end || c < end.c) end = { c: c, s: best[n][j] }; }
    var path = [];
    for (var s = end ? end.s : null, pos = n; s && s.prev; s = s.prev) { path.unshift({ from: s.from, to: pos, t: s.t, k: s.k }); pos = s.from; }
    return { path: path, firsts: firsts };
  }
  /* 候選：整句 → 從頭開始的詞（長的在前）→ 平假名、片假名 */
  function candidates(dict, user, kana, limit) {
    var r = convert(dict, user, kana), out = [], seen = new Set();
    var push = function (c) { var id = c.len + '|' + c.t; if (!c.t || seen.has(id)) return; seen.add(id); out.push(c); };
    /* 相鄰的片段合起來顯示成一句 */
    var whole = r.path.map(function (p) { return p.t; }).join('');
    if (whole) push({ t: whole, len: kana.length, parts: r.path });
    var fs = r.firsts.filter(function (f) { return f.len === kana.length; }).sort(function (a, b) { return a.cost - b.cost; });
    fs.forEach(function (f) { push({ t: f.t, len: f.len, k: f.k }); });
    push({ t: kana, len: kana.length, kana: true }); push({ t: toKata(kana), len: kana.length, kana: true });
    var rest = r.firsts.filter(function (f) { return f.len < kana.length; }).sort(function (a, b) { return b.len - a.len || a.cost - b.cost; });
    for (var i = 0; i < rest.length && out.length < (limit || 120); i++) push({ t: rest[i].t, len: rest[i].len, k: rest[i].k });
    return out;
  }

  /* ---------- 引擎 ---------- */
  function Engine(dict, opt) {
    this.dict = dict; this.opt = opt || {}; this.user = this.opt.user || new MemUser();
    this.mode = this.opt.mode || 'hira';   // hira｜kata｜latin
    this.raw = ''; this.kana = ''; this.rest = ''; this.cands = []; this.sel = -1; this.fixed = '';
  }
  Engine.prototype.name = 'ja';
  Engine.prototype.setMode = function (m) { var out = this.composing() ? this.flush() : ''; this.mode = m; return this.res(out, true); };
  Engine.prototype.composing = function () { return !!(this.kana || this.rest); };
  Engine.prototype.shown = function () { return this.mode === 'kata' ? toKata(this.kana) : this.kana; };
  Engine.prototype.preedit = function () { return this.sel >= 0 && this.cands[this.sel] ? this.cands[this.sel].t + this.kana.slice(this.cands[this.sel].len) : this.shown() + this.rest; };
  Engine.prototype.res = function (commit, handled) { return { preedit: this.preedit(), candidates: this.cands, commit: commit || '', handled: handled !== false, composing: this.composing(), sel: this.sel, mode: this.mode }; };
  Engine.prototype.refresh = function () {
    this.sel = -1;
    if (!this.kana || !this.dict) { this.cands = this.kana ? [{ t: this.kana, len: this.kana.length, kana: true }, { t: toKata(this.kana), len: this.kana.length, kana: true }] : []; return; }
    var k = this.kana + (this.rest === 'n' ? 'ん' : '');
    this.cands = candidates(this.dict, this.user, k, 120);
    if (this.mode === 'kata') { var kt = toKata(k), i = this.cands.findIndex(function (c) { return c.t === kt; }); if (i > 0) this.cands.unshift(this.cands.splice(i, 1)[0]); }
  };
  Engine.prototype.clear = function () { this.raw = ''; this.kana = ''; this.rest = ''; this.cands = []; this.sel = -1; };
  Engine.prototype.reset = function () { this.clear(); return this.res('', true); };
  Engine.prototype.flush = function () { var t = this.shown() + (this.rest === 'n' ? (this.mode === 'kata' ? 'ン' : 'ん') : this.rest); this.clear(); return t; };
  Engine.prototype.take = function (c) {   // 送出一個候選；沒吃完的假名留下來繼續
    if (this.rest === 'n') { this.kana += 'ん'; this.rest = ''; }
    if (this.opt.learn !== false && !c.kana) { if (c.parts) c.parts.forEach(function (p) { if (p.t !== p.k) this.user.add(p.k, p.t); }, this); else if (c.k && c.t !== c.k) this.user.add(c.k, c.t); }
    var t = c.t, left = this.kana.slice(c.len), rest = this.rest;
    this.clear(); this.kana = left; this.rest = rest;
    if (this.kana) this.refresh();
    return t;
  };
  Engine.prototype.pick = function (i) { var c = this.cands[i]; if (!c) return this.res('', true); return this.res(this.take(c), true); };
  Engine.prototype.feed = function (key) {
    var out = '';
    if (this.mode === 'latin') return key.length === 1 ? this.res(key, true) : this.res('', false);
    if (key === 'BS') {
      if (this.sel >= 0) { this.sel = -1; return this.res('', true); }             // 變換中：回到假名
      if (this.rest) { this.rest = this.rest.slice(0, -1); this.refresh(); return this.res('', true); }
      if (this.kana) { this.kana = this.kana.slice(0, -1); this.refresh(); return this.res('', true); }
      return this.res('', false);
    }
    if (key === 'SPACE') {
      if (!this.composing()) return this.res('', false);
      if (this.rest === 'n') { this.kana += 'ん'; this.rest = ''; this.refresh(); }
      if (!this.cands.length) return this.res(this.flush(), true);
      this.sel = (this.sel + 1) % this.cands.length;
      return this.res('', true);
    }
    if (key === 'ENTER') {
      if (!this.composing()) return this.res('', false);
      if (this.sel >= 0) return this.res(this.take(this.cands[this.sel]), true);
      return this.res(this.flush(), true);
    }
    if (key === 'ESC') return this.reset();
    if (this.sel >= 0) out = this.take(this.cands[this.sel]);   // 變換中又打字：先確定目前選的
    if (key.length === 1 && (/[a-z']/.test(key) || T[key])) {
      if (this.kana.length >= 40) return this.res(out, true);
      var r = romaji(this.rest + key, false);
      if (!this.composing() && T[key] && !/[a-z]/.test(key) && key !== '-') { return this.res(out + T[key], true); }   // 沒在組字時的標點：直接送全形
      this.kana += r.kana; this.rest = r.rest; this.refresh();
      return this.res(out, true);
    }
    if (this.composing()) out += this.flush();
    return this.res(out + key, true);
  };

  return { romaji: romaji, toKata: toKata, toHira: toHira, TABLE: T, Dict: Dict, convert: convert, candidates: candidates, MemUser: MemUser,
    open: function (data) { return new Dict(data); }, create: function (dict, opt) { return new Engine(dict, opt); } };
});
