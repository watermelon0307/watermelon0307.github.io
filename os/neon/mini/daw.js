// 新霓市・音樂製作（NeonMini.daw）：song 作曲編曲、mix 混音、cover 專輯封面
// 用法：NeonMini.daw.open({ H, mode: 'song', arg: { level, work: 'song.3' }, order: { want, spec }, reward: function (score) { return fx; }, onDone: function (res) {} })
//   song  ：真的步進編曲器——16 格 × 鼓、貝斯、和弦、主旋律四軌，選曲風、調式、主音、速度，WebAudio 合成即時播放。
//           評分看結構完整與和聲規則（R.check），存成作品 NeonLib.works（kind 'song'，data＝70 個字元的音符格字串）。
//   mix   ：混音台——調四軌的音量、聲像、等化，讓頻譜曲線疊到目標曲線上（限時，三種難度）。
//   cover ：專輯封面——底色、幾何圖層、標題字，存成作品（kind 'design'，data.t＝'cover'）。
// 給其他模組用的：NeonMini.daw.play(作品 id 或 data 字串) → { stop() }（重播）、NeonMini.daw.coverSVG(data, 邊長) → SVG 字串、NeonMini.daw.mixOf(歌的作品 id)。
// 外殼（說明卡、暫停、離開、結算）由 mini/kit.js 處理；這個檔只有規則（R，純函式）、聲音引擎和三個模式的玩法。
(function () {
  'use strict';
  var W = typeof window !== 'undefined' ? window : this;
  var NM = W.NeonMini = W.NeonMini || {}, K = NM.kit;
  if (!K) { if (W.console) console.warn('[新霓市小遊戲] mini/daw.js 需要先載入 mini/kit.js'); return; }
  var KR = K.R, clamp = K.clamp;
  function el(t, a, k) { return K.el(t, a, k); }
  function cp(v) { return JSON.parse(JSON.stringify(v)); }
  function int(v, a, b) { v = Math.round(Number(v)); if (!isFinite(v)) v = a; return v < a ? a : v > b ? b : v; }
  function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function mmss(ms) { var s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }

  // ===================== 規則（純函式；Node 測試也能跑） =====================
  var R = {};
  var NS = 16, LEAD_N = 10, BASS_N = 8, HOLD_M = 11, HOLD_B = 9, STOP_C = 8;
  var TRACKS = ['d', 'b', 'c', 'm'];
  var TNAME = { d: '鼓', b: '貝斯', c: '和弦', m: '主旋律' };
  var TICON = { d: '🥁', b: '🎸', c: '🎹', m: '🎤' };
  var TCOL = { d: '#FF6FAE', b: '#FFB347', c: '#A99BFF', m: '#41E8FF' };
  var TMAX = { d: 7, b: HOLD_B, c: STOP_C, m: HOLD_M };
  var PIECES = [['大鼓', '●'], ['小鼓', '◆'], ['腳踏鈸', '✕']];
  // 調式：iv＝七個音離主音幾個半音；md＝主旋律用得到的音級（五聲只用 1 2 3 5 6）
  var SCALES = [
    { k: 'major', n: '大調', sub: '明亮', iv: [0, 2, 4, 5, 7, 9, 11], md: [0, 1, 2, 3, 4, 5, 6] },
    { k: 'minor', n: '小調', sub: '抒情', iv: [0, 2, 3, 5, 7, 8, 10], md: [0, 1, 2, 3, 4, 5, 6] },
    { k: 'dorian', n: '多利安', sub: '都會', iv: [0, 2, 3, 5, 7, 9, 10], md: [0, 1, 2, 3, 4, 5, 6] },
    { k: 'penta', n: '五聲', sub: '清新', iv: [0, 2, 4, 5, 7, 9, 11], md: [0, 1, 2, 4, 5] }
  ];
  var ROOTS = [['C', 0, 0], ['D', 2, 1], ['E', 4, 2], ['F', 5, 3], ['G', 7, 4], ['A', 9, 5], ['B♭', 10, 6]];   // [名稱, 音高, 第幾個字母]
  var LET = ['C', 'D', 'E', 'F', 'G', 'A', 'B'], NAT = [0, 2, 4, 5, 7, 9, 11];
  var STYLES = [{ k: 'pop', n: '城市流行', bpm: 100 }, { k: 'edm', n: '電子舞曲', bpm: 120 }, { k: 'ballad', n: '抒情慢歌', bpm: 80 }, { k: 'rock', n: '輕搖滾', bpm: 110 }, { k: 'chip', n: '復古晶片', bpm: 130 }];
  var BPMS = [70, 80, 90, 100, 110, 120, 130, 140, 150];
  var ROMAN = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ'];
  var TEMPO = { slow: '慢板', mid: '中板', fast: '快板' };
  R.NS = NS; R.TRACKS = TRACKS; R.TNAME = TNAME; R.SCALES = SCALES; R.ROOTS = ROOTS; R.STYLES = STYLES; R.BPMS = BPMS; R.TMAX = TMAX; R.PIECES = PIECES;
  R.LEAD_N = LEAD_N; R.BASS_N = BASS_N; R.HOLD_M = HOLD_M; R.HOLD_B = HOLD_B; R.STOP_C = STOP_C;
  R.MODES = ['song', 'mix', 'cover'];

  function zeros(n) { var a = []; while (a.length < n) a.push(0); return a; }
  // 一首歌：{ st 曲風, sc 調式, rt 主音, bpm, d 鼓（每格 3 個位元：大鼓 1、小鼓 2、鈸 4）, b 貝斯（0 休止、1–8 音、9 延長）,
  //           c 和弦（0 沒有（前一個和弦繼續響）、1–7 級數、8 停）, m 主旋律（0 休止、1–10 音、11 延長） }，四軌各 16 格（兩小節的八分音符）
  R.blank = function () { return { st: 0, sc: 0, rt: 0, bpm: 100, d: zeros(NS), b: zeros(NS), c: zeros(NS), m: zeros(NS) }; };
  R.clean = function (x) {
    var s = R.blank(); if (!isObj(x)) return s;
    s.st = int(x.st, 0, STYLES.length - 1); s.sc = int(x.sc, 0, SCALES.length - 1); s.rt = int(x.rt, 0, ROOTS.length - 1);
    var bi = BPMS.indexOf(Number(x.bpm)); s.bpm = bi >= 0 ? BPMS[bi] : 100;
    TRACKS.forEach(function (t) { var a = Array.isArray(x[t]) ? x[t] : []; for (var i = 0; i < NS; i++) { var v = Math.round(Number(a[i]) || 0); s[t][i] = v >= 0 && v <= TMAX[t] ? v : 0; } });
    return s;
  };
  // 存檔用的字串（70 個字元）：'1' ＋ 曲風 ＋ 調式 ＋ 主音 ＋ 速度（第幾個）＋ '.' ＋ 四軌各 16 個 36 進位字元（鼓、貝斯、和弦、主旋律）
  R.encode = function (x) {
    var s = R.clean(x), b36 = function (a) { return a.map(function (v) { return v.toString(36); }).join(''); };
    return '1' + s.st + s.sc + s.rt + BPMS.indexOf(s.bpm) + '.' + b36(s.d) + b36(s.b) + b36(s.c) + b36(s.m);
  };
  R.decode = function (str) {
    var m = /^1([0-4])([0-3])([0-6])([0-8])\.([0-9a-z]{64})$/.exec(String(str == null ? '' : str)); if (!m) return null;
    var s = { st: +m[1], sc: +m[2], rt: +m[3], bpm: BPMS[+m[4]] }, bad = false;
    TRACKS.forEach(function (t, k) { s[t] = m[5].slice(k * NS, k * NS + NS).split('').map(function (ch) { var v = parseInt(ch, 36); if (v > TMAX[t]) bad = true; return v; }); });
    return bad ? null : R.clean(s);
  };
  // 作品 id（'song.3'）、data 字串、或歌的物件 → 歌；認不得回傳 null
  R.resolve = function (src) {
    if (isObj(src)) return isObj(src.data) || typeof src.data === 'string' ? R.resolve(src.data) : (Array.isArray(src.m) ? R.clean(src) : null);
    if (typeof src !== 'string') return null;
    if (/^song\.\d+$/.test(src)) { var L = W.NeonLib, w = null; try { w = L && L.works && L.works.get ? L.works.get(src) : null; } catch (e) { w = null; } return w ? R.decode(w.data) : null; }
    return R.decode(src);
  };
  // —— 音高 ——
  R.spell = function (s) {   // 這個調七個音的名字（每個字母各用一次，升降記號照調）
    var sc = SCALES[s.sc], rt = ROOTS[s.rt], out = [];
    for (var d = 0; d < 7; d++) { var L = (rt[2] + d) % 7, pc = (rt[1] + sc.iv[d]) % 12, df = ((pc - NAT[L] + 18) % 12) - 6; out.push(LET[L] + (df === -1 ? '♭' : df === 1 ? '♯' : df === -2 ? '♭♭' : df === 2 ? '×' : '')); }
    return out;
  };
  // 這一軌第 v 個音：{ deg 音級 0–6, oct 高幾個八度, off 離主音幾個半音 }
  R.tone = function (s, t, v) { var sc = SCALES[s.sc], md = t === 'm' ? sc.md : [0, 1, 2, 3, 4, 5, 6], i = v - 1, deg = md[i % md.length], oct = Math.floor(i / md.length); return { deg: deg, oct: oct, off: sc.iv[deg] + 12 * oct }; };
  R.pc = function (s, t, v) { return (ROOTS[s.rt][1] + R.tone(s, t, v).off) % 12; };
  R.base = function (s, t) { var pc = ROOTS[s.rt][1], low = pc > 5 ? pc - 12 : pc; return (t === 'b' ? 36 : 60) + low; };
  R.midi = function (s, t, v) { return R.base(s, t) + R.tone(s, t, v).off; };
  R.noteName = function (s, t, v) { var o = R.tone(s, t, v); return R.spell(s)[o.deg] + (o.oct ? '′' : ''); };
  R.noteNum = function (s, t, v) { var o = R.tone(s, t, v); return (o.deg + 1) + (o.oct ? '˙' : ''); };
  // 和弦（1–7 級的三和弦）：三個音的音高類別 [根音, 三音, 五音]、名稱、實際彈的音（排在中音域）
  R.chordPcs = function (s, d) { var sc = SCALES[s.sc], rt = ROOTS[s.rt][1], i = d - 1; return [(rt + sc.iv[i % 7]) % 12, (rt + sc.iv[(i + 2) % 7]) % 12, (rt + sc.iv[(i + 4) % 7]) % 12]; };
  R.chordName = function (s, d) { var p = R.chordPcs(s, d), th = (p[1] - p[0] + 12) % 12, fi = (p[2] - p[0] + 12) % 12; return R.spell(s)[d - 1] + (th === 3 ? (fi === 6 ? '°' : 'm') : (fi === 8 ? '+' : '')); };
  R.chordMidi = function (s, d) { return R.chordPcs(s, d).map(function (pc) { var m = 48 + pc; return m < 53 ? m + 12 : m; }).sort(function (a, b) { return a - b; }); };
  R.chordAt = function (s, step) { for (var i = step; i >= 0; i--) { var v = s.c[i]; if (v === STOP_C) return 0; if (v >= 1 && v <= 7) return v; } return 0; };
  // 這一格開始的聲音有幾格長（貝斯、主旋律：後面接幾個「延長」；和弦：到下一個和弦或「停」為止）
  R.len = function (s, t, step) {
    var n = 1, i;
    if (t === 'c') { for (i = step + 1; i < NS && s.c[i] === 0; i++) n++; return n; }
    var hold = t === 'b' ? HOLD_B : HOLD_M; for (i = step + 1; i < NS && s[t][i] === hold; i++) n++; return n;
  };
  R.notes = function (s, t) { var out = [], mx = t === 'b' ? BASS_N : t === 'c' ? 7 : LEAD_N; for (var i = 0; i < NS; i++) { var v = s[t][i]; if (v >= 1 && v <= mx) out.push({ s: i, v: v, len: R.len(s, t, i) }); } return out; };
  // 這一格是不是「延長中」（前面真的有音可以延長）
  R.held = function (s, t, step) { var hold = t === 'b' ? HOLD_B : HOLD_M; if (s[t][step] !== hold) return false; for (var i = step - 1; i >= 0; i--) { if (s[t][i] === hold) continue; return s[t][i] >= 1; } return false; };
  R.tempoOf = function (bpm) { return bpm < 90 ? 'slow' : bpm > 120 ? 'fast' : 'mid'; };
  R.count = function (s) { var n = 0, i; for (i = 0; i < NS; i++) { if (s.d[i]) n++; } return n + R.notes(s, 'b').length + R.notes(s, 'c').length + R.notes(s, 'm').length; };
  R.describe = function (s) { s = R.clean(s); return { style: STYLES[s.st].k, styleName: STYLES[s.st].n, scale: SCALES[s.sc].k, scaleName: SCALES[s.sc].n, root: ROOTS[s.rt][0], bpm: s.bpm, tempo: R.tempoOf(s.bpm), key: ROOTS[s.rt][0] + ' ' + SCALES[s.sc].n }; };

  // —— 評分：結構完整 50 分 ＋ 和聲規則 50 分 ——
  var TIPS = {
    drum: '放大鼓和小鼓，第 1 格放大鼓，節奏就站得穩。', bass: '貝斯至少放 4 個音，低音才撐得起來。', chord: '至少放兩個和弦，而且第 1 格就要有和弦。',
    lead: '主旋律至少 6 個音、用到 3 種音高，兩個小節都要有。', full: '四軌都有聲音，編曲才完整。',
    open: '第一個和弦用主和弦（Ⅰ），聽起來像「從家裡出發」。', close: '最後一個和弦用屬和弦（Ⅴ），會很想接回開頭。', vary: '用到三種以上的和弦，色彩比較豐富。',
    root: '放和弦的那一格，貝斯踩同一個和弦的根音。', tone: '落在拍點（單數格）的旋律音，用當下和弦裡的音。', line: '旋律多走相鄰的音、少一點大跳，比較好唱。'
  };
  R.TIPS = TIPS;
  R.check = function (song) {
    var s = R.clean(song), rows = [], i, dh = [0, 0, 0];
    for (i = 0; i < NS; i++) { if (s.d[i] & 1) dh[0]++; if (s.d[i] & 2) dh[1]++; if (s.d[i] & 4) dh[2]++; }
    var dn = dh[0] + dh[1] + dh[2], bn = R.notes(s, 'b'), mn = R.notes(s, 'm'), cn = R.notes(s, 'c');
    function row(k, g, n, got, max) { got = Math.max(0, Math.min(max, got)); rows.push({ k: k, g: g, n: n, got: Math.round(got * 10) / 10, max: max, ok: got >= max - 0.05, tip: TIPS[k] }); }
    var pieces = (dh[0] ? 1 : 0) + (dh[1] ? 1 : 0) + (dh[2] ? 1 : 0);
    row('drum', 's', '鼓組', (pieces >= 2 ? 6 : pieces * 2) + ((s.d[0] & 1) ? 3 : 0) + Math.min(3, dn / 2), 12);
    row('bass', 's', '貝斯', bn.length * 2.5, 10);
    row('chord', 's', '和弦', (cn.length >= 2 ? 6 : cn.length * 3) + (s.c[0] >= 1 && s.c[0] <= 7 ? 4 : 0), 10);
    var seen = {}, kinds = 0; mn.forEach(function (n) { if (!seen[n.v]) { seen[n.v] = 1; kinds++; } });
    var bars = (mn.some(function (n) { return n.s < 8; }) ? 1 : 0) + (mn.some(function (n) { return n.s >= 8; }) ? 1 : 0);
    row('lead', 's', '主旋律', Math.min(6, mn.length) + Math.min(3, kinds) + (bars === 2 ? 3 : 0), 12);
    row('full', 's', '四軌齊全', ((dn ? 1 : 0) + (bn.length ? 1 : 0) + (cn.length ? 1 : 0) + (mn.length ? 1 : 0)) * 1.5, 6);
    var first = cn.length ? cn[0].v : 0, last = cn.length ? cn[cn.length - 1].v : 0, cs = {}, ck = 0;
    cn.forEach(function (c) { if (!cs[c.v]) { cs[c.v] = 1; ck++; } });
    row('open', 'h', '開頭的和弦', !cn.length ? 0 : first === 1 ? 8 : (first === 6 || first === 3) ? 4 : 1, 8);
    row('close', 'h', '收尾的和弦', cn.length < 2 ? 0 : (last === 5 || last === 7) ? 8 : (last === 4 || last === 2 || last === 1) ? 6 : 2, 8);
    row('vary', 'h', '和弦的變化', ck >= 3 ? 6 : ck === 2 ? 3 : 0, 6);
    var rootHit = 0, toneHit = 0, toneAll = 0;
    cn.forEach(function (c) { var v = s.b[c.s]; if (v >= 1 && v <= BASS_N && R.pc(s, 'b', v) === R.chordPcs(s, c.v)[0]) rootHit++; });
    bn.forEach(function (n) { var d = R.chordAt(s, n.s); if (!d) return; toneAll++; if (R.chordPcs(s, d).indexOf(R.pc(s, 'b', n.v)) >= 0) toneHit++; });
    row('root', 'h', '貝斯踩根音', 10 * (0.6 * (cn.length ? rootHit / cn.length : 0) + 0.4 * (toneAll ? toneHit / toneAll : 0)), 10);
    var onAll = 0, onHit = 0;
    mn.forEach(function (n) { if (n.s % 2) return; var d = R.chordAt(s, n.s); if (!d) return; onAll++; if (R.chordPcs(s, d).indexOf(R.pc(s, 'm', n.v)) >= 0) onHit++; });
    row('tone', 'h', '旋律踩和弦音', onAll ? 12 * (onHit / onAll) * Math.min(1, onAll / 3) : 0, 12);
    var smooth = 0; for (i = 1; i < mn.length; i++) if (Math.abs(mn[i].v - mn[i - 1].v) <= 2) smooth++;
    row('line', 'h', '旋律的線條', mn.length >= 2 ? 6 * Math.min(1, (smooth / (mn.length - 1)) / 0.6) * Math.min(1, mn.length / 4) * Math.min(1, kinds / 3) : 0, 6);
    var st = 0, hm = 0; rows.forEach(function (r) { if (r.g === 's') st += r.got; else hm += r.got; });
    return { score: Math.round(st + hm), struct: Math.round(st), harm: Math.round(hm), rows: rows, notes: dn + bn.length + cn.length + mn.length };
  };
  // 客人的單（order.spec）：{ style: 'pop', scale: 'minor', tempo: 'slow'|'mid'|'fast', root: 'C' }，有寫的才比
  R.made = function (s) { var d = R.describe(s); return { style: d.style, scale: d.scale, tempo: d.tempo, root: d.root }; };
  function findK(list, k) { for (var i = 0; i < list.length; i++) if (list[i].k === k) return list[i]; return null; }
  R.songMatch = function (s, order) {
    return KR.orderMatch(order, R.made(s), { labels: { style: '曲風', scale: '調式', tempo: '速度', root: '主音' }, text: function (k, v) { var f = k === 'style' ? findK(STYLES, v) : k === 'scale' ? findK(SCALES, v) : null; return f ? f.n : k === 'tempo' ? (TEMPO[v] || '') : ''; } });
  };
  // 總分：沒有單＝評分表的分數；有單＝評分表 70% ＋ 符合客人要求 30%
  R.judge = function (song, order) {
    var c = R.check(song), m = order ? R.songMatch(R.clean(song), order) : null, parts = [['結構完整', c.struct, 50], ['和聲規則', c.harm, 50]];
    if (m) parts.push(['符合客人的要求', m.rows.filter(function (r) { return r[3]; }).length, m.rows.length]);
    return { score: KR.orderScore(c.score, m, 0.3), craft: c.score, check: c, match: m, parts: parts };
  };
  // —— 自動寫一首（測試的 auto、快速完成、混音的示範曲都用這個）——
  var PROGS = { major: [[1, 6, 4, 5], [1, 4, 6, 5], [1, 3, 4, 5], [1, 4, 2, 5], [1, 6, 2, 5]], minor: [[1, 6, 3, 7], [1, 4, 6, 5], [1, 6, 4, 7], [1, 3, 6, 7]], dorian: [[1, 4, 1, 7], [1, 2, 4, 5], [1, 3, 4, 7]], penta: [[1, 6, 4, 5], [1, 4, 6, 5], [1, 6, 2, 5]] };
  // fix＝{ st, sc, rt, bpm }：指定曲風、調式、主音、速度（沒寫的照亂數）
  R.ideal = function (rnd, fix) {
    var s = R.blank(), blk, st, i; s.st = rnd.int(0, STYLES.length - 1); s.sc = rnd.int(0, SCALES.length - 1); s.rt = rnd.int(0, ROOTS.length - 1); s.bpm = STYLES[s.st].bpm;
    if (isObj(fix)) { if (fix.st != null) { s.st = int(fix.st, 0, STYLES.length - 1); s.bpm = STYLES[s.st].bpm; } if (fix.sc != null) s.sc = int(fix.sc, 0, SCALES.length - 1); if (fix.rt != null) s.rt = int(fix.rt, 0, ROOTS.length - 1); if (BPMS.indexOf(fix.bpm) >= 0) s.bpm = fix.bpm; }
    var prog = rnd.pick(PROGS[SCALES[s.sc].k]), prev = rnd.int(3, 6);
    for (blk = 0; blk < 4; blk++) {
      var deg = prog[blk], b0 = blk * 4, pcs = R.chordPcs(s, deg), fifth = ((deg - 1 + 4) % 7) + 1, pat = rnd.int(0, 2);
      s.c[b0] = deg;
      s.d[b0] = 5; s.d[b0 + 1] = 4; s.d[b0 + 2] = 6; s.d[b0 + 3] = blk === 3 ? 5 : 4;                       // 大鼓在第 1、3 拍，小鼓在第 2、4 拍，鈸每格都有
      s.b[b0] = deg; s.b[b0 + 1] = pat === 0 ? HOLD_B : pat === 1 ? 0 : deg; s.b[b0 + 2] = pat === 2 ? fifth : deg; s.b[b0 + 3] = pat === 1 ? deg : 0;
      for (st = 0; st < 4; st += 2) {                                                                      // 拍點用和弦音（挑離上一個音近的），拍點之間用延長、休止或隔壁的音
        var best = 0, bd = 99;
        for (i = 1; i <= LEAD_N; i++) { if (pcs.indexOf(R.pc(s, 'm', i)) < 0) continue; var dd = Math.abs(i - prev) + (i === prev ? 1.5 : 0) + rnd() * 0.8; if (dd < bd) { bd = dd; best = i; } }
        s.m[b0 + st] = best; prev = best;
        var r = rnd(), nx = r < 0.4 ? HOLD_M : r < 0.6 ? 0 : clamp(prev + (rnd.chance(0.5) ? 1 : -1), 1, LEAD_N);
        s.m[b0 + st + 1] = nx; if (nx >= 1 && nx <= LEAD_N) prev = nx;
      }
    }
    return s;
  };
  // 品質 q（0–1）的一首歌：先寫一首照規則來的，再照品質拿掉、改壞一部分（q 越低，扣得越多）
  R.auto = function (rnd, q, fix) {
    q = clamp(q, 0, 1); var s = null, bs = -1, n, i, c;
    for (n = 0; n < 6; n++) { c = R.ideal(rnd, fix); var sc = R.check(c).score; if (sc > bs) { bs = sc; s = c; } }
    if (q >= 0.999) return s;
    var kc = q >= 0.8 ? 4 : q >= 0.6 ? 3 : q >= 0.4 ? 2 : q >= 0.15 ? 1 : 0;
    for (i = kc; i < 4; i++) s.c[i * 4] = 0; if (kc >= 2 && kc < 4) s.c[(kc - 1) * 4] = 3;
    if (q < 0.7) for (i = 0; i < NS; i++) s.d[i] &= 3; if (q < 0.45) for (i = 0; i < NS; i++) s.d[i] &= 1; if (q < 0.2) for (i = 1; i < NS; i++) s.d[i] = 0; if (q < 0.05) s.d[0] = 0;
    var bn = R.notes(s, 'b'), kb = q >= 0.4 ? Math.round(q * bn.length) : 0; bn.forEach(function (x, j) { if (j < kb) return; for (var e = 0; e < x.len; e++) s.b[x.s + e] = 0; });
    var mn = R.notes(s, 'm'), on = mn.filter(function (x) { return x.s % 2 === 0; }), off = mn.filter(function (x) { return x.s % 2 === 1; }), ko = Math.round(q * on.length), kf = Math.round(q * off.length);
    off.forEach(function (x, j) { if (j >= kf) s.m[x.s] = 0; });
    on.forEach(function (x, j) {
      if (j < ko) return; if (q < 0.5) { s.m[x.s] = 0; return; }
      var d = R.chordAt(s, x.s), pcs = d ? R.chordPcs(s, d) : [], k, v;
      for (k = 1; k <= LEAD_N; k++) { v = x.v + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 3; if (v >= 1 && v <= LEAD_N && pcs.indexOf(R.pc(s, 'm', v)) < 0) { s.m[x.s] = v; return; } }
      s.m[x.s] = x.v >= LEAD_N ? 1 : LEAD_N;
    });
    for (i = 0; i < NS; i++) { if (s.m[i] === HOLD_M && !R.held(s, 'm', i)) s.m[i] = 0; if (s.b[i] === HOLD_B && !R.held(s, 'b', i)) s.b[i] = 0; }
    return s;
  };
  // 客人的單 → 自動寫歌時要照的設定
  R.fixOf = function (order) {
    var sp = order && order.spec, f = {}; if (!isObj(sp)) return null;
    STYLES.forEach(function (x, i) { if (x.k === sp.style) f.st = i; }); SCALES.forEach(function (x, i) { if (x.k === sp.scale) f.sc = i; }); ROOTS.forEach(function (x, i) { if (x[0] === sp.root) f.rt = i; });
    if (sp.tempo === 'slow') f.bpm = 80; else if (sp.tempo === 'mid') f.bpm = 100; else if (sp.tempo === 'fast') f.bpm = 130;
    return f;
  };
  var NA = ['霓虹', '雨後', '海堤', '星港', '舊巷', '深夜', '清晨', '月台', '屋頂', '夏末', '微風', '巷口', '天橋', '末班車'], NB = ['散步', '節拍', '小夜曲', '進行曲', '搖籃曲', '練習曲', '之歌', '日記', '便條', '回聲', '慢跑', '漫遊'];
  R.title = function (rnd) { return rnd.pick(NA) + rnd.pick(NB); };

  // —— 混音 ——
  // 八個頻段（60 Hz … 8 kHz）；每一軌在各頻段本來有多少能量；等化的低／中／高各自影響哪幾段
  var BANDS = ['60', '120', '250', '500', '1k', '2k', '4k', '8k'];
  var PROF = { d: [0.70, 0.45, 0.20, 0.15, 0.20, 0.35, 0.55, 0.60], b: [0.85, 0.90, 0.55, 0.20, 0.08, 0.03, 0, 0], c: [0, 0.10, 0.50, 0.80, 0.70, 0.40, 0.20, 0.08], m: [0, 0, 0.10, 0.35, 0.75, 0.90, 0.60, 0.30] };
  var EQW = [[1, 1, 0.6, 0.2, 0, 0, 0, 0], [0, 0.2, 0.6, 1, 1, 0.6, 0.2, 0], [0, 0, 0, 0, 0.2, 0.6, 1, 1]];
  var EQN = ['低', '中', '高'], MIXC = ['vol', 'pan', 'lo', 'mid', 'hi'], MIXCN = { vol: '音量', pan: '聲像', lo: '等化・低', mid: '等化・中', hi: '等化・高' };
  var MX = R.mix = {
    BANDS: BANDS, PROF: PROF, EQW: EQW, LIMIT: [100, 120, 150], PAR: [40, 55, 75], CTRL: MIXC,
    init: function () { return { vol: [5, 5, 5, 5], pan: [0, 0, 0, 0], eq: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]] }; },
    clean: function (x) { var s = MX.init(); if (!isObj(x)) return s; for (var t = 0; t < 4; t++) { s.vol[t] = int((x.vol || [])[t], 0, 10); s.pan[t] = int((x.pan || [])[t], -5, 5); for (var e = 0; e < 3; e++) s.eq[t][e] = int(((x.eq || [])[t] || [])[e], -3, 3); } return s; },
    // 這一級能動的控制：第 1 級只有音量和聲像；第 2 級多等化的低、高；第 3 級全部
    ctrls: function (lv) { return lv <= 1 ? ['vol', 'pan'] : lv === 2 ? ['vol', 'pan', 'lo', 'hi'] : ['vol', 'pan', 'lo', 'mid', 'hi']; },
    range: function (c) { return c === 'vol' ? [0, 10] : c === 'pan' ? [-5, 5] : [-3, 3]; },
    get: function (st, t, c) { return c === 'vol' ? st.vol[t] : c === 'pan' ? st.pan[t] : st.eq[t][c === 'lo' ? 0 : c === 'mid' ? 1 : 2]; },
    set: function (st, t, c, v) { var r = MX.range(c); v = int(v, r[0], r[1]); if (c === 'vol') st.vol[t] = v; else if (c === 'pan') st.pan[t] = v; else st.eq[t][c === 'lo' ? 0 : c === 'mid' ? 1 : 2] = v; return v; },
    track: function (st, t) { var p = PROF[TRACKS[t]], out = []; for (var b = 0; b < 8; b++) out.push(st.vol[t] / 10 * p[b] * Math.pow(1.3, st.eq[t][0] * EQW[0][b] + st.eq[t][1] * EQW[1][b] + st.eq[t][2] * EQW[2][b])); return out; },
    curve: function (st) { var out = zeros(8); for (var t = 0; t < 4; t++) { var c = MX.track(st, t); for (var b = 0; b < 8; b++) out[b] += c[b]; } return out; },
    band: function (cur, tg) { return clamp(1 - (Math.abs(cur - tg) / Math.max(tg, 0.2) - 0.05) / 0.45, 0, 1); },
    panOne: function (a, b) { var d = Math.abs(a - b); return d === 0 ? 1 : d === 1 ? 0.6 : d === 2 ? 0.25 : 0; },
    raw: function (tg, st) {
      var cur = MX.curve(st), want = MX.curve(tg), cs = 0, ps = 0, b, t;
      for (b = 0; b < 8; b++) cs += MX.band(cur[b], want[b]); for (t = 0; t < 4; t++) ps += MX.panOne(st.pan[t], tg.pan[t]);
      return { curve: cs / 8, pan: ps / 4, raw: 0.7 * cs / 8 + 0.3 * ps / 4 };
    },
    // 出題：目標是一組藏起來的設定（一定調得出來）；order.spec.focus＝'d'|'b'|'c'|'m'（客人要哪一軌最突出）
    gen: function (rnd, lv, order) {
      lv = int(lv, 1, 3); var use = MX.ctrls(lv), focus = order && order.spec && TRACKS.indexOf(String(order.spec.focus)) >= 0 ? TRACKS.indexOf(String(order.spec.focus)) : -1, tg, r0, n = 0, t;
      do {
        tg = MX.init(); n++;
        for (t = 0; t < 4; t++) {
          tg.vol[t] = focus < 0 ? rnd.pick([2, 3, 4, 6, 7, 8, 9]) : t === focus ? rnd.int(9, 10) : rnd.pick([2, 3, 4, 6, 7]);
          tg.pan[t] = t === 1 ? 0 : t === 0 ? rnd.int(-1, 1) : rnd.pick([-4, -3, -2, 2, 3, 4]);      // 貝斯放中間、鼓靠中間，和弦與主旋律往兩邊站
          if (use.indexOf('lo') >= 0) tg.eq[t][0] = rnd.int(lv === 2 ? -2 : -3, lv === 2 ? 2 : 3);
          if (use.indexOf('mid') >= 0) tg.eq[t][1] = rnd.int(-2, 2);
          if (use.indexOf('hi') >= 0) tg.eq[t][2] = rnd.int(lv === 2 ? -2 : -3, lv === 2 ? 2 : 3);
        }
        if (tg.pan[2] * tg.pan[3] > 0) tg.pan[3] = -tg.pan[3];                                       // 和弦和主旋律分站左右
        r0 = MX.raw(tg, MX.init()).raw;
      } while (r0 > 0.5 && n < 40);
      return { lv: lv, use: use, tg: tg, raw0: Math.min(r0, 0.9), focus: focus, limit: MX.LIMIT[lv - 1], par: MX.PAR[lv - 1] };
    },
    // 吻合度 0–1：從「什麼都沒調」算起，調到目標是 1（越調越糟也是 0）
    acc: function (D, st) { var r = MX.raw(D.tg, st); r.acc = clamp((r.raw - D.raw0) / (1 - D.raw0), 0, 1); return r; },
    score: function (D, st, usedMs) { return KR.blend(MX.acc(D, st).acc, KR.speed(usedMs, D.par * 1000, D.limit * 1000), 0.85); },
    loudest: function (st) { var b = 0; for (var t = 1; t < 4; t++) if (st.vol[t] > st.vol[b]) b = t; for (t = 0; t < 4; t++) if (t !== b && st.vol[t] === st.vol[b]) return ''; return TRACKS[b]; },
    // 20 個 36 進位字元：音量 ×4、聲像 ×4（＋5）、等化 ×12（＋3）
    enc: function (x) { var s = MX.clean(x), o = '', t, e; for (t = 0; t < 4; t++) o += s.vol[t].toString(36); for (t = 0; t < 4; t++) o += (s.pan[t] + 5).toString(36); for (t = 0; t < 4; t++) for (e = 0; e < 3; e++) o += (s.eq[t][e] + 3).toString(36); return o; },
    dec: function (str) { if (!/^[0-9a]{8}[0-6]{12}$/.test(String(str))) return null; var s = MX.init(), a = String(str).split('').map(function (c) { return parseInt(c, 36); }), t, e; for (t = 0; t < 4; t++) { s.vol[t] = a[t]; s.pan[t] = a[4 + t] - 5; for (e = 0; e < 3; e++) s.eq[t][e] = a[8 + t * 3 + e] - 3; } return s; },
    // 測試的 auto：能動的控制裡，照品質把前幾個調到目標，其餘不動
    autoState: function (D, rnd, q) { var st = MX.init(), list = [], t; for (t = 0; t < 4; t++) D.use.forEach(function (c) { list.push([t, c]); }); list = rnd.shuffle(list); var n = KR.nGood(q, list.length); list.slice(0, n).forEach(function (p) { MX.set(st, p[0], p[1], MX.get(D.tg, p[0], p[1])); }); return st; },
    panText: function (v) { return v === 0 ? '中' : v < 0 ? '左' + (-v) : '右' + v; }
  };

  // —— 專輯封面 ——
  // 一張封面：{ th 配色, bg: [底色樣式 0–3, 主色, 副色], L: [[圖形, x, y, 大小, 旋轉（×15°）, 顏色], …]（最多 10 個）,
  //             tx: [標題, 字體, 大小, 上中下, 左中右, 顏色], by: 署名, for: 這張封面是給哪一首歌（作品 id） }；座標是 300×300 的畫布，顏色是配色裡的第幾色
  var THEMES = [
    { k: 'neon', n: '霓虹夜', c: ['#120E2C', '#FF4FD8', '#41E8FF', '#9B6BFF', '#FFE66D', '#F2F4FF'] },
    { k: 'sea', n: '海堤晨', c: ['#0E3A5C', '#2EC4B6', '#CBF3F0', '#FFBF69', '#FF9F1C', '#FFFFFF'] },
    { k: 'alley', n: '舊巷暖', c: ['#3B2A20', '#C8553D', '#F28F3B', '#FFD5C2', '#588B8B', '#FFF8F0'] },
    { k: 'forest', n: '森林綠', c: ['#1B3022', '#3F7D4E', '#A7C957', '#F2E8CF', '#BC4749', '#FFFFFF'] },
    { k: 'candy', n: '糖果', c: ['#5E548E', '#FF8FAB', '#FFC2D1', '#BDE0FE', '#FFF3B0', '#FFFFFF'] },
    { k: 'mono', n: '黑白', c: ['#111111', '#444444', '#888888', '#CCCCCC', '#F5F5F5', '#E63946'] }
  ];
  var SHAPES = [{ k: 'circle', n: '圓' }, { k: 'ring', n: '圓環' }, { k: 'square', n: '方塊' }, { k: 'tri', n: '三角' }, { k: 'diamond', n: '菱形' }, { k: 'bar', n: '長條' }, { k: 'star', n: '星星' }, { k: 'moon', n: '月牙' }, { k: 'wave', n: '波浪' }, { k: 'dots', n: '點陣' }, { k: 'rays', n: '放射' }, { k: 'bolt', n: '閃電' }];
  var SOLID = { circle: 1, square: 1, tri: 1, diamond: 1, star: 1 };
  var BGS = [{ k: 'solid', n: '純色' }, { k: 'vertical', n: '直向' }, { k: 'diagonal', n: '斜向' }, { k: 'radial', n: '放射' }];
  var FONTS = [{ k: 'bold', n: '粗黑', css: '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif', w: 900, ls: 0 }, { k: 'serif', n: '明體', css: '"Noto Serif TC","PMingLiU","Songti TC",serif', w: 700, ls: 0 }, { k: 'mono', n: '等寬', css: '"Courier New",Menlo,monospace', w: 700, ls: 3 }];
  var TSIZE = [22, 30, 40], TSIZEN = ['小', '中', '大'], VPOS = ['上', '中', '下'], HPOS = ['左', '中', '右'], LMAX = 10, TLEN = 14;
  function f1(v) { return Math.round(v * 10) / 10; }
  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function rgb(hex) { var n = parseInt(String(hex).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function lum(c) { var f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function mixc(a, b, t) { t = clamp(t, 0, 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function shapeSvg(k, s, col) {
    var a = ' fill="' + col + '"', st = ' fill="none" stroke="' + col + '" stroke-linecap="round" stroke-linejoin="round"', i, p = [];
    if (k === 'circle') return '<circle r="' + s + '"' + a + '/>';
    if (k === 'ring') return '<circle r="' + f1(s * 0.84) + '"' + st + ' stroke-width="' + f1(s * 0.3) + '"/>';
    if (k === 'square') return '<rect x="' + (-s) + '" y="' + (-s) + '" width="' + s * 2 + '" height="' + s * 2 + '" rx="' + f1(s * 0.14) + '"' + a + '/>';
    if (k === 'tri') return '<polygon points="0,' + (-s) + ' ' + f1(s * 0.95) + ',' + f1(s * 0.75) + ' ' + f1(-s * 0.95) + ',' + f1(s * 0.75) + '"' + a + '/>';
    if (k === 'diamond') return '<polygon points="0,' + (-s) + ' ' + f1(s * 0.68) + ',0 0,' + s + ' ' + f1(-s * 0.68) + ',0"' + a + '/>';
    if (k === 'bar') return '<rect x="' + f1(-s * 1.5) + '" y="' + f1(-s * 0.2) + '" width="' + s * 3 + '" height="' + f1(s * 0.4) + '" rx="' + f1(s * 0.2) + '"' + a + '/>';
    if (k === 'star') { for (i = 0; i < 10; i++) { var rr = i % 2 ? s * 0.45 : s, an = -Math.PI / 2 + i * Math.PI / 5; p.push(f1(Math.cos(an) * rr) + ',' + f1(Math.sin(an) * rr)); } return '<polygon points="' + p.join(' ') + '"' + a + '/>'; }
    if (k === 'moon') return '<path d="M' + f1(s * 0.35) + ',' + (-s) + 'A' + s + ',' + s + ' 0 1,0 ' + f1(s * 0.35) + ',' + s + 'A' + f1(s * 1.25) + ',' + f1(s * 1.25) + ' 0 0,1 ' + f1(s * 0.35) + ',' + (-s) + 'Z"' + a + '/>';
    if (k === 'wave') return '<path d="M' + f1(-s * 1.5) + ',0q' + f1(s * 0.375) + ',' + f1(-s * 0.9) + ' ' + f1(s * 0.75) + ',0t' + f1(s * 0.75) + ',0t' + f1(s * 0.75) + ',0t' + f1(s * 0.75) + ',0"' + st + ' stroke-width="' + f1(s * 0.22) + '"/>';
    if (k === 'dots') { for (i = 0; i < 9; i++) p.push('<circle cx="' + f1((i % 3 - 1) * s * 0.7) + '" cy="' + f1((Math.floor(i / 3) - 1) * s * 0.7) + '" r="' + f1(s * 0.17) + '"' + a + '/>'); return p.join(''); }
    if (k === 'rays') { for (i = 0; i < 8; i++) { var q = i * Math.PI / 4; p.push('M' + f1(Math.cos(q) * s * 0.4) + ',' + f1(Math.sin(q) * s * 0.4) + 'L' + f1(Math.cos(q) * s) + ',' + f1(Math.sin(q) * s)); } return '<path d="' + p.join('') + '"' + st + ' stroke-width="' + f1(s * 0.16) + '"/><circle r="' + f1(s * 0.2) + '"' + a + '/>'; }
    return '<polygon points="' + [[0.15, -1], [-0.55, 0.12], [-0.05, 0.12], [-0.2, 1], [0.55, -0.2], [0.05, -0.2]].map(function (q2) { return f1(q2[0] * s) + ',' + f1(q2[1] * s); }).join(' ') + '"' + a + '/>';
  }
  var CV = R.cover = {
    THEMES: THEMES, SHAPES: SHAPES, BGS: BGS, FONTS: FONTS, LMAX: LMAX, TLEN: TLEN,
    blank: function () { return { th: 0, bg: [0, 0, 3], L: [], tx: ['', 0, 1, 2, 1, 5], by: '', 'for': '' }; },
    clean: function (x) {
      var d = CV.blank(); if (!isObj(x)) return d;
      d.th = int(x.th, 0, THEMES.length - 1);
      if (Array.isArray(x.bg)) d.bg = [int(x.bg[0], 0, 3), int(x.bg[1], 0, 5), int(x.bg[2], 0, 5)];
      if (Array.isArray(x.L)) x.L.slice(0, LMAX).forEach(function (l) { if (Array.isArray(l)) d.L.push([int(l[0], 0, SHAPES.length - 1), int(l[1], 0, 300), int(l[2], 0, 300), int(l[3], 8, 150), ((int(l[4], -240, 240) % 24) + 24) % 24, int(l[5], 0, 5)]); });
      if (Array.isArray(x.tx)) d.tx = [String(x.tx[0] == null ? '' : x.tx[0]).replace(/\s+/g, ' ').slice(0, TLEN), int(x.tx[1], 0, 2), int(x.tx[2], 0, 2), int(x.tx[3], 0, 2), int(x.tx[4], 0, 2), int(x.tx[5], 0, 5)];
      d.by = String(x.by == null ? '' : x.by).replace(/\s+/g, ' ').slice(0, 12); d['for'] = /^song\.\d+$/.test(String(x['for'])) ? String(x['for']) : '';
      return d;
    },
    textW: function (text, size, ls) { var w = 0; for (var i = 0; i < text.length; i++) w += (text.charCodeAt(i) > 255 ? 1 : 0.58) * size + ls; return w; },
    fit: function (text, size, ls) { var w = CV.textW(text, size, ls); return w > 262 ? Math.max(10, size * 262 / w) : size; },
    // 標題的位置：{ x 對齊點, y 基線, size, anchor, cx, cy（字的中心，算對比用） }
    textAt: function (d) { var tx = d.tx, f = FONTS[tx[1]], size = CV.fit(tx[0], TSIZE[tx[2]], f.ls), w = CV.textW(tx[0], size, f.ls), x = [22, 150, 278][tx[4]], y = [24 + size, 150 + size * 0.36, d.by ? 256 : 274][tx[3]]; return { x: x, y: f1(y), size: f1(size), anchor: ['start', 'middle', 'end'][tx[4]], cx: tx[4] === 0 ? x + w / 2 : tx[4] === 2 ? x - w / 2 : x, cy: y - size * 0.35 }; },
    bgAt: function (d, x, y) { var th = THEMES[d.th].c, a = rgb(th[d.bg[1]]), b = rgb(th[d.bg[2]]), t = d.bg[0]; if (!t) return a; return mixc(a, b, t === 1 ? y / 300 : t === 2 ? (x + y) / 600 : Math.sqrt((x - 150) * (x - 150) + (y - 126) * (y - 126)) / 225); },
    // 這一點看到的顏色：最上面那個蓋住它的實心圖形，沒有就是底色
    under: function (d, x, y) { for (var i = d.L.length - 1; i >= 0; i--) { var l = d.L[i]; if (SOLID[SHAPES[l[0]].k] && (x - l[1]) * (x - l[1]) + (y - l[2]) * (y - l[2]) <= l[3] * l[3] * 0.72) return rgb(THEMES[d.th].c[l[5]]); } return CV.bgAt(d, x, y); },
    bestText: function (d) { var t = CV.textAt(d), u = CV.under(d, t.cx, t.cy), best = 0, bc = 0; for (var i = 0; i < 6; i++) { var c = contrast(rgb(THEMES[d.th].c[i]), u); if (c > bc) { bc = c; best = i; } } return best; },
    hit: function (d, x, y) { for (var i = d.L.length - 1; i >= 0; i--) { var l = d.L[i], r = Math.max(l[3], 24); if ((x - l[1]) * (x - l[1]) + (y - l[2]) * (y - l[2]) <= r * r) return i; } return -1; },
    // 畫成 SVG 字串（遊戲裡的預覽、作品集、發行頁都用同一個）；o.sel＝要框起來的圖層
    svg: function (x, px, o) {
      var d = CV.clean(x), th = THEMES[d.th].c, bg = d.bg, id = 'nkdaG' + K.hash(d.th + '.' + bg.join('.')), out = [], stops = '<stop offset="0" stop-color="' + th[bg[1]] + '"/><stop offset="1" stop-color="' + th[bg[2]] + '"/>';
      o = o || {}; px = Math.round(Number(px) || 300);
      out.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300" width="' + px + '" height="' + px + '" role="img" aria-label="專輯封面' + (d.tx[0] ? '：' + esc(d.tx[0]) : '') + '">');
      if (bg[0] === 1 || bg[0] === 2) out.push('<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="' + (bg[0] === 2 ? 1 : 0) + '" y2="1">' + stops + '</linearGradient></defs>');
      else if (bg[0] === 3) out.push('<defs><radialGradient id="' + id + '" cx="0.5" cy="0.42" r="0.75">' + stops + '</radialGradient></defs>');
      out.push('<rect width="300" height="300" fill="' + (bg[0] ? 'url(#' + id + ')' : th[bg[1]]) + '"/>');
      d.L.forEach(function (l) { out.push('<g transform="translate(' + l[1] + ' ' + l[2] + ') rotate(' + l[4] * 15 + ')">' + shapeSvg(SHAPES[l[0]].k, l[3], th[l[5]]) + '</g>'); });
      if (d.tx[0]) {
        var t = CV.textAt(d), f = FONTS[d.tx[1]], at = ' text-anchor="' + t.anchor + '" fill="' + th[d.tx[5]] + '" font-family=\'' + f.css + '\'';
        out.push('<text x="' + t.x + '" y="' + t.y + '" font-size="' + t.size + '" font-weight="' + f.w + '" letter-spacing="' + f.ls + '"' + at + '>' + esc(d.tx[0]) + '</text>');
        if (d.by) out.push('<text x="' + t.x + '" y="' + f1(t.y + 18) + '" font-size="12" font-weight="600" letter-spacing="1" opacity=".86"' + at + '>' + esc(d.by) + '</text>');
      }
      if (o.sel != null && d.L[o.sel]) { var s = d.L[o.sel]; out.push('<circle cx="' + s[1] + '" cy="' + s[2] + '" r="' + (Math.max(s[3], 16) + 7) + '" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-dasharray="6 5"/><circle cx="' + s[1] + '" cy="' + s[2] + '" r="' + (Math.max(s[3], 16) + 7) + '" fill="none" stroke="#120E2C" stroke-width="2" stroke-dasharray="6 5" stroke-dashoffset="5.5" opacity=".7"/>'); }
      out.push('</svg>');
      return out.join('');
    },
    icon: function (k, px, col) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -20 40 40" width="' + px + '" height="' + px + '" aria-hidden="true">' + shapeSvg(k, k === 'bar' || k === 'wave' ? 11 : 15, col || '#E6E9FF') + '</svg>'; },
    made: function (d) { var seen = {}, sh = []; d.L.forEach(function (l) { var k = SHAPES[l[0]].k; if (!seen[k]) { seen[k] = 1; sh.push(k); } }); return { theme: THEMES[d.th].k, bg: BGS[d.bg[0]].k, shapes: sh, title: !!d.tx[0].trim() }; },
    TIPS: { shape: '放三個以上的圖形，疊出層次。', title: '打上標題，字的顏色要跟底下分得開才看得清楚。', color: '整張用二到四種顏色最耐看。', comp: '圖形散開一點、有大有小，都留在畫面裡。', pop: '圖形的顏色要跟它底下的底色不一樣，才跳得出來。' },
    // 評分（100）：圖形 30、標題 20、配色 15、構圖 25、看得清楚 10
    check: function (x) {
      var d = CV.clean(x), n = d.L.length, th = THEMES[d.th].c, rows = [], i, j;
      function row(k, name, got, max) { got = Math.max(0, Math.min(max, got)); rows.push({ k: k, n: name, got: Math.round(got * 10) / 10, max: max, ok: got >= max - 0.05, tip: CV.TIPS[k] }); }
      row('shape', '圖形與層次', n === 0 ? 0 : n === 1 ? 10 : n === 2 ? 20 : n <= 9 ? 30 : 24, 30);
      var title = d.tx[0].trim(), cr = 0; if (title) { var t = CV.textAt(d); cr = contrast(rgb(th[d.tx[5]]), CV.under(d, t.cx, t.cy)); }
      row('title', '標題', title ? 12 + (cr >= 2.2 ? 8 : cr >= 1.5 ? 4 : 0) : 0, 20);
      var cols = {}, k = 0; cols[d.bg[1]] = 1; if (d.bg[0]) cols[d.bg[2]] = 1; d.L.forEach(function (l) { cols[l[5]] = 1; }); if (title) cols[d.tx[5]] = 1; k = Object.keys(cols).length;
      row('color', '配色', n === 0 ? 0 : k <= 1 ? 5 : k <= 4 ? 15 : k === 5 ? 12 : 9, 15);
      var far = 0, mn = 999, mx = 0, inside = n > 0;
      for (i = 0; i < n; i++) { mn = Math.min(mn, d.L[i][3]); mx = Math.max(mx, d.L[i][3]); if (d.L[i][1] < 8 || d.L[i][1] > 292 || d.L[i][2] < 8 || d.L[i][2] > 292) inside = false; for (j = i + 1; j < n; j++) far = Math.max(far, Math.sqrt(Math.pow(d.L[i][1] - d.L[j][1], 2) + Math.pow(d.L[i][2] - d.L[j][2], 2))); }
      row('comp', '構圖', (far >= 70 ? 9 : 0) + (n >= 2 && mx / mn >= 1.4 ? 8 : 0) + (inside ? 8 : 0), 25);
      var vis = 0; d.L.forEach(function (l, li) { var base = CV.bgAt(d, l[1], l[2]); if (contrast(rgb(th[l[5]]), base) >= 1.3) vis++; });
      row('pop', '看得清楚', n ? 10 * Math.min(1, vis / Math.ceil(n / 2)) : 0, 10);
      var sum = 0; rows.forEach(function (r) { sum += r.got; });
      return { score: Math.round(sum), rows: rows, layers: n, title: !!title };
    },
    // 客人的單（order.spec）：{ theme: 'neon', shapes: ['moon']（要用到的圖形）, title: true, bg: 'radial' }
    match: function (d, order) {
      return KR.orderMatch(order, CV.made(CV.clean(d)), { labels: { theme: '配色', shapes: '圖形', title: '標題', bg: '底色' }, loose: ['shapes'], text: function (k, v) {
        if (k === 'theme') { var f = findK(THEMES, v); return f ? f.n : ''; } if (k === 'bg') { var g = findK(BGS, v); return g ? g.n : ''; }
        if (k === 'title') return v ? '要有' : '不用'; if (k === 'shapes') return (Array.isArray(v) ? v : []).map(function (s) { var h = findK(SHAPES, s); return h ? h.n : s; }).join('、') || '沒有';
        return '';
      } });
    },
    judge: function (x, order) {
      var c = CV.check(x), m = order ? CV.match(x, order) : null, parts = c.rows.map(function (r) { return [r.n, Math.round(r.got), r.max]; });
      if (m) parts.push(['符合客人的要求', m.rows.filter(function (r) { return r[3]; }).length, m.rows.length]);
      return { score: KR.orderScore(c.score, m, 0.4), craft: c.score, check: c, match: m, parts: parts };
    },
    // 測試的 auto、快速完成：品質 q 的一張封面
    auto: function (rnd, q, title) {
      q = clamp(q, 0, 1); var d = CV.blank(), nL = q >= 0.75 ? 4 : q >= 0.5 ? 3 : q >= 0.22 ? 1 : 0, pos = [[92, 104, 66], [212, 88, 38], [104, 212, 30], [214, 204, 50]], cols = [1, 2, 2, 1], i;
      d.th = rnd.int(0, THEMES.length - 1); d.bg = q >= 0.5 ? [rnd.int(1, 3), 0, 1] : [0, 0, 0];
      for (i = 0; i < nL; i++) d.L.push(q >= 0.75 ? [rnd.int(0, SHAPES.length - 1), pos[i][0] + rnd.int(-8, 8), pos[i][1] + rnd.int(-8, 8), pos[i][2], rnd.int(0, 5), cols[i]] : [rnd.int(0, 4), 150, 150, 50, 0, q >= 0.4 ? 2 : 0]);
      if (q >= 0.5) { d.tx = [String(title || R.title(rnd)).slice(0, TLEN), rnd.int(0, 2), 1, 2, 1, 5]; d.tx[5] = q >= 0.75 ? CV.bestText(d) : d.bg[1]; }
      return d;
    }
  };

  // ===================== 聲音引擎（WebAudio 合成；照 kit.sound() 的開關；第一次操作後才建立） =====================
  // 四軌各有一條通道：音量 → 等化（低、中、高）→ 聲像 → 總輸出（壓縮器）。混音模式調的就是這幾個節點。
  var AU = { ac: null, out: null, bus: null, noise: null, live: [], n: 0, err: 0 };   // n＝排過幾個聲音、err＝排聲音時出過幾次錯（給測試和除錯看）
  var BUSVOL = { d: 0.9, b: 0.75, c: 0.42, m: 0.6 };
  function tnow() { return (W.performance && performance.now ? performance.now() : Date.now()) / 1000; }
  function audio() {
    if (typeof document === 'undefined' || !K.sound()) return null;
    if (AU.ac) { if (AU.ac.state === 'suspended' && AU.ac.resume) { try { AU.ac.resume(); } catch (e) {} } return AU.ac; }
    var Ctx = W.AudioContext || W.webkitAudioContext; if (!Ctx) return null;
    try {
      var ac = new Ctx(), out = ac.createGain(), comp = ac.createDynamicsCompressor(), bus = {};
      out.gain.value = 0.5; out.connect(comp); comp.connect(ac.destination);
      TRACKS.forEach(function (t) {
        var b = { inp: ac.createGain(), lo: ac.createBiquadFilter(), mid: ac.createBiquadFilter(), hi: ac.createBiquadFilter(), pan: ac.createStereoPanner ? ac.createStereoPanner() : null };
        b.lo.type = 'lowshelf'; b.lo.frequency.value = 180; b.mid.type = 'peaking'; b.mid.frequency.value = 1200; b.mid.Q.value = 0.8; b.hi.type = 'highshelf'; b.hi.frequency.value = 4500;
        b.inp.gain.value = BUSVOL[t]; b.inp.connect(b.lo); b.lo.connect(b.mid); b.mid.connect(b.hi);
        if (b.pan) { b.hi.connect(b.pan); b.pan.connect(out); } else b.hi.connect(out);
        bus[t] = b;
      });
      var len = Math.floor(ac.sampleRate * 0.5), buf = ac.createBuffer(1, len, ac.sampleRate), ch = buf.getChannelData(0), r = K.seq('daw-noise');
      for (var i = 0; i < len; i++) ch[i] = r() * 2 - 1;
      AU.noise = buf; AU.bus = bus; AU.out = out; AU.ac = ac;
    } catch (e) { AU.ac = null; return null; }
    return AU.ac;
  }
  // 把混音設定（R.mix 的狀態；null＝預設）套到四條通道上
  function setMix(st) {
    if (!AU.ac) return; var t0 = AU.ac.currentTime; st = st || MX.init();
    TRACKS.forEach(function (t, i) {
      var b = AU.bus[t];
      try {
        b.inp.gain.setTargetAtTime(BUSVOL[t] * Math.pow(st.vol[i] / 5, 1.5), t0, 0.03);
        b.lo.gain.setTargetAtTime(st.eq[i][0] * 4, t0, 0.03); b.mid.gain.setTargetAtTime(st.eq[i][1] * 4, t0, 0.03); b.hi.gain.setTargetAtTime(st.eq[i][2] * 4, t0, 0.03);
        if (b.pan) b.pan.pan.setTargetAtTime(st.pan[i] / 5, t0, 0.03);
      } catch (e) {}
    });
  }
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function keep(g, end) { AU.live.push({ g: g, end: end }); if (AU.live.length > 90) { var n = AU.ac.currentTime; AU.live = AU.live.filter(function (v) { return v.end > n; }); } }
  // 停止播放時把還在響的長音收掉
  function hush() { if (!AU.ac) return; var n = AU.ac.currentTime; AU.live.forEach(function (v) { if (v.end > n) { try { v.g.gain.cancelScheduledValues(n); v.g.gain.setTargetAtTime(0.0001, n, 0.02); } catch (e) {} } }); AU.live = []; }
  function vKick(t, p) {
    var ac = AU.ac, o = ac.createOscillator(), g = ac.createGain(); AU.n++;
    o.type = 'sine'; o.frequency.setValueAtTime(p[0], t); o.frequency.exponentialRampToValueAtTime(p[1], t + 0.1);
    g.gain.setValueAtTime(p[3], t); g.gain.exponentialRampToValueAtTime(0.0001, t + p[2]);
    o.connect(g); g.connect(AU.bus.d.inp); o.start(t); o.stop(t + p[2] + 0.02);
  }
  function vNoise(t, freq, dur, vol) {
    var ac = AU.ac, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); AU.n++;
    s.buffer = AU.noise; f.type = 'highpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(AU.bus.d.inp); s.start(t); s.stop(t + dur + 0.02);
  }
  function vSnare(t, p) {
    vNoise(t, p[0], p[1], p[2]);
    var ac = AU.ac, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(130, t + 0.07);
    g.gain.setValueAtTime(p[2] * 0.7, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g); g.connect(AU.bus.d.inp); o.start(t); o.stop(t + 0.11);
  }
  // 有音高的聲音：p＝{ w 波形, a 起音, d 衰減, s 持續（0–1）, r 收尾, v 音量, cut 低通, fe 濾波包絡倍數, det 第二個振盪器偏幾音分, vib 抖音, bell 鐘聲泛音 }
  function vTone(bus, t, midi, dur, p) {
    var ac = AU.ac, f0 = hz(midi), o = ac.createOscillator(), g = ac.createGain(), f = null, pk = p.v, a = p.a || 0.005, d = p.d || 0.1, su = Math.max(0.0001, pk * (p.s == null ? 0.7 : p.s)), r = p.r || 0.08, hold = Math.max(t + a + d, t + dur), end = hold + r;
    o.type = p.w; o.frequency.setValueAtTime(f0, t); AU.n++;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(pk, t + a); g.gain.exponentialRampToValueAtTime(su, t + a + d); g.gain.setValueAtTime(su, hold); g.gain.exponentialRampToValueAtTime(0.0001, end);
    if (p.cut) {
      f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = p.q || 0.7;
      if (p.fe) { f.frequency.setValueAtTime(Math.min(16000, p.cut * p.fe), t); f.frequency.exponentialRampToValueAtTime(p.cut, t + (p.fd || 0.15)); } else f.frequency.value = p.cut;
      o.connect(f); f.connect(g);
    } else o.connect(g);
    if (p.det) { var o2 = ac.createOscillator(); o2.type = p.w; o2.frequency.setValueAtTime(f0, t); o2.detune.value = p.det; o2.connect(f || g); o2.start(t); o2.stop(end + 0.03); }
    if (p.bell) { var o3 = ac.createOscillator(), g3 = ac.createGain(); o3.type = 'sine'; o3.frequency.setValueAtTime(f0 * 3, t); g3.gain.setValueAtTime(pk * p.bell, t); g3.gain.exponentialRampToValueAtTime(0.0001, t + 0.22); o3.connect(g3); g3.connect(AU.bus[bus].inp); o3.start(t); o3.stop(t + 0.25); }
    if (p.vib && dur > 0.28) { var l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 5.5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(p.vib, t + 0.25); l.connect(lg); lg.connect(o.detune); l.start(t); l.stop(end + 0.03); }
    g.connect(AU.bus[bus].inp); o.start(t); o.stop(end + 0.03); keep(g, end);
  }
  // 五種曲風＝五組音色：鼓組 [大鼓 起始頻率, 結束頻率, 長度, 音量]、[小鼓 濾波, 長度, 音量]、[鈸 濾波, 長度, 音量]，加上貝斯、和弦、主旋律的音色
  var KITS = [
    { kick: [150, 48, 0.26, 0.9], snare: [1600, 0.15, 0.5], hat: [7500, 0.045, 0.22],
      b: { w: 'triangle', a: 0.006, d: 0.12, s: 0.75, r: 0.06, v: 0.8, cut: 900 }, c: { w: 'triangle', a: 0.008, d: 0.5, s: 0.35, r: 0.18, v: 0.3, cut: 2600 }, m: { w: 'square', a: 0.008, d: 0.1, s: 0.65, r: 0.08, v: 0.26, cut: 2400, vib: 9 } },
    { kick: [170, 42, 0.3, 1], snare: [2200, 0.13, 0.55], hat: [9000, 0.035, 0.2],
      b: { w: 'sawtooth', a: 0.004, d: 0.14, s: 0.5, r: 0.05, v: 0.5, cut: 500, fe: 5, fd: 0.12, q: 4 }, c: { w: 'sawtooth', a: 0.03, d: 0.2, s: 0.8, r: 0.2, v: 0.16, cut: 2200, det: 12 }, m: { w: 'sawtooth', a: 0.006, d: 0.1, s: 0.7, r: 0.1, v: 0.22, cut: 3200, det: 9, vib: 6 } },
    { kick: [120, 50, 0.22, 0.6], snare: [1200, 0.12, 0.28], hat: [6500, 0.04, 0.12],
      b: { w: 'sine', a: 0.01, d: 0.15, s: 0.8, r: 0.1, v: 0.9 }, c: { w: 'sine', a: 0.12, d: 0.3, s: 0.85, r: 0.35, v: 0.26, det: 6 }, m: { w: 'sine', a: 0.004, d: 0.5, s: 0.15, r: 0.25, v: 0.42, bell: 0.3 } },
    { kick: [140, 52, 0.24, 0.95], snare: [1400, 0.2, 0.65], hat: [7000, 0.06, 0.24],
      b: { w: 'square', a: 0.005, d: 0.12, s: 0.7, r: 0.05, v: 0.42, cut: 700 }, c: { w: 'square', a: 0.006, d: 0.25, s: 0.6, r: 0.12, v: 0.14, cut: 1800, det: 7 }, m: { w: 'sawtooth', a: 0.01, d: 0.12, s: 0.75, r: 0.1, v: 0.2, cut: 2800, vib: 14 } },
    { kick: [220, 60, 0.12, 0.8], snare: [3000, 0.08, 0.4], hat: [10000, 0.025, 0.18],
      b: { w: 'triangle', a: 0.003, d: 0.05, s: 0.9, r: 0.03, v: 0.85 }, c: { w: 'square', a: 0.003, d: 0.05, s: 0.8, r: 0.03, v: 0.12, arp: 1 }, m: { w: 'square', a: 0.003, d: 0.06, s: 0.8, r: 0.04, v: 0.2 } }
  ];
  function playDrum(song, bits, t) { var kit = KITS[song.st]; if (bits & 1) vKick(t, kit.kick); if (bits & 2) vSnare(t, kit.snare); if (bits & 4) vNoise(t, kit.hat[0], kit.hat[1], kit.hat[2]); }
  function playChord(song, deg, t, dur, sd) {
    var kit = KITS[song.st], ms = R.chordMidi(song, deg), i;
    if (kit.c.arp) { var n = Math.max(1, Math.round(dur / (sd / 2))); for (i = 0; i < n; i++) vTone('c', t + i * sd / 2, ms[i % 3] + (i % 6 >= 3 ? 12 : 0), sd / 2 * 0.9, kit.c); }
    else for (i = 0; i < ms.length; i++) vTone('c', t, ms[i], dur * 0.96, kit.c);
  }
  // 把第 st 格排進時間 t（sd＝一格幾秒；solo＝只放這一軌）
  function playStep(song, st, t, sd, solo) {
    var kit = KITS[song.st], v;
    if (!solo || solo === 'd') playDrum(song, song.d[st], t);
    if (!solo || solo === 'b') { v = song.b[st]; if (v >= 1 && v <= BASS_N) vTone('b', t, R.midi(song, 'b', v), R.len(song, 'b', st) * sd * 0.92, kit.b); }
    if (!solo || solo === 'c') { v = song.c[st]; if (v >= 1 && v <= 7) playChord(song, v, t, R.len(song, 'c', st) * sd, sd); }
    if (!solo || solo === 'm') { v = song.m[st]; if (v >= 1 && v <= LEAD_N) vTone('m', t, R.midi(song, 'm', v), R.len(song, 'm', st) * sd * 0.94, kit.m); }
  }
  // 點一下就聽到一個音（放音符、選鼓件的時候）；沒發出聲音回傳 false
  function ping(song, tr, v) {
    var ac = audio(); if (!ac) return false; var t = ac.currentTime + 0.01, kit = KITS[song.st];
    try {
      if (tr === 'd') playDrum(song, v, t); else if (tr === 'c') playChord(song, v, t, 0.5, 0.25); else vTone(tr, t, R.midi(song, tr, v), 0.24, kit[tr]);
    } catch (e) { AU.err++; return false; }
    return true;
  }
  // 播放器：o＝{ song() → 現在的歌（邊播邊改也聽得到）, onStep(第幾格), loops 播幾輪（0＝一直播）, onEnd(), mix() → 混音設定 }
  // 自己不計時：外面每一格畫面（或每 30 毫秒）呼叫一次 pump()。沒有聲音（靜音、沒有 WebAudio、瀏覽器還不讓出聲）時照樣走格子，只是不出聲。
  function Player(o) {
    var P = { on: false, step: 0, next: 0, q: [], ac: null, live: false, loops: 0, solo: null, last: false, endAt: 0 };
    function running() { return !!(P.ac && P.ac.state === 'running'); }
    function clock() { return P.live ? P.ac.currentTime : tnow(); }
    P.start = function () { P.ac = audio(); P.live = running(); if (P.ac) setMix(o.mix ? o.mix() : null); P.on = true; P.step = 0; P.loops = 0; P.q = []; P.last = false; P.next = clock() + 0.08; };
    P.stop = function () { if (!P.on) return; P.on = false; P.q = []; hush(); };
    P.resync = function () { if (P.on) { P.q = []; P.next = clock() + 0.08; if (P.last) P.endAt = P.next; } };
    P.pump = function () {
      if (!P.on) return;
      var want = K.sound(); if (!want && P.ac) { hush(); P.ac = null; } else if (want && !P.ac) { P.ac = audio(); if (P.ac) setMix(o.mix ? o.mix() : null); }
      if (running() !== P.live) { P.live = !P.live; P.resync(); }                       // 聲音開或關、瀏覽器放行或暫停：換一個時鐘，從現在接下去
      var t = clock(), s = o.song(), sd = 30 / s.bpm, e;
      if (P.next < t - 0.25 && !P.last) P.next = t + 0.05;
      while (P.q.length && P.q[0].t <= t) { e = P.q.shift(); if (o.onStep) o.onStep(e.s); }
      while (!P.last && P.next < t + 0.16) {
        if (P.live) { try { playStep(s, P.step, P.next, sd, P.solo); } catch (x) { AU.err++; } }
        P.q.push({ s: P.step, t: P.next }); P.next += sd; P.step++;
        if (P.step >= NS) { P.step = 0; P.loops++; if (o.loops && P.loops >= o.loops) { P.last = true; P.endAt = P.next; } }
      }
      if (P.last && t >= P.endAt) { P.on = false; P.q = []; if (o.onEnd) o.onEnd(); }
    };
    return P;
  }

  // ===================== 畫面共用 =====================
  var CSS = [
    '.nkda{--cd:#FF6FAE;--cb:#FFB347;--cc:#A99BFF;--cm:#41E8FF}',
    '.nkda-tabs{display:grid;gap:4px;margin:0 0 6px}',
    '.nkda-tab{min-height:44px;min-width:0;padding:0 2px;border:0;border-radius:13px;font:inherit;font-size:12px;font-weight:700;line-height:15px;color:#B7BEDA;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(200,210,255,.14);cursor:pointer}',
    '.nkda-tab i{display:block;font-style:normal;font-size:15px;line-height:19px}',
    '.nkda-tab[aria-pressed="true"]{color:#fff;background:linear-gradient(110deg,rgba(255,79,216,.45),rgba(65,232,255,.32));box-shadow:inset 0 0 0 1px rgba(255,255,255,.42)}',
    '.nkda-ed{min-height:246px}',
    '.nkda-pads{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:2px 0;margin:0 0 6px}',
    '.nkda-pad{position:relative;min-height:48px;min-width:0;padding:6px 0 0;border:1px solid transparent;border-radius:11px;background-clip:padding-box;font:inherit;font-size:13.5px;font-weight:800;line-height:18px;color:#F2F4FF;background-color:rgba(255,255,255,.045);cursor:pointer;overflow:hidden;-webkit-tap-highlight-color:transparent}',
    '.nkda-pad.beat{background-color:rgba(255,255,255,.095)}',
    '.nkda-pad .no{position:absolute;left:4px;top:1px;font-size:9px;line-height:12px;font-weight:600;color:#7F88AE}',
    '.nkda-pad.has[data-t="d"]{background-color:rgba(255,111,174,.2)}.nkda-pad.has[data-t="b"]{background-color:rgba(255,179,71,.3)}.nkda-pad.has[data-t="c"]{background-color:rgba(169,155,255,.34)}.nkda-pad.has[data-t="m"]{background-color:rgba(65,232,255,.28)}',
    '.nkda-pad.tie[data-t="b"]{background-color:rgba(255,179,71,.14)}.nkda-pad.tie[data-t="c"]{background-color:rgba(169,155,255,.16)}.nkda-pad.tie[data-t="m"]{background-color:rgba(65,232,255,.13)}.nkda-pad.tie{color:#AAB3D8}',
    '.nkda-pad.cur{box-shadow:inset 0 0 0 2px #FFE66D}',
    '.nkda-pad.ph{box-shadow:inset 0 0 0 2px #fff,0 0 12px rgba(255,255,255,.5)}.nkda-pad.ph.cur{box-shadow:inset 0 0 0 2px #fff,inset 0 0 0 4px #FFE66D}',
    '.nkda-pad .dm{display:flex;justify-content:center;gap:1px;font-size:11px;line-height:14px;margin-top:2px}.nkda-pad .dm i{font-style:normal;opacity:.16;width:13px}.nkda-pad .dm i.on{opacity:1}',
    '.nkda-pad .dm .k0{color:var(--cd)}.nkda-pad .dm .k1{color:#FFE66D}.nkda-pad .dm .k2{color:var(--cm)}',
    '.nkda-keys{display:grid;gap:4px;margin:0 0 6px}',
    '.nkda-key{min-height:46px;min-width:0;padding:0 2px;border:0;border-radius:12px;font:inherit;font-size:15px;font-weight:800;line-height:18px;color:#F2F4FF;background:rgba(255,255,255,.09);box-shadow:inset 0 0 0 1px rgba(190,200,255,.2);cursor:pointer;-webkit-tap-highlight-color:transparent}',
    '.nkda-key small{display:block;font-size:10px;line-height:12px;font-weight:600;color:#9AA3C6}',
    '.nkda-key.fn{font-size:12.5px;font-weight:700;color:#C9CFEE;background:rgba(255,255,255,.04)}',
    '.nkda-key[aria-pressed="true"]{color:#fff;background:linear-gradient(120deg,rgba(255,79,216,.4),rgba(65,232,255,.26));box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.6)}',
    '.nkda-key:active,.nkda-pad:active{transform:scale(.95)}',
    '.nkda-row{display:flex;gap:6px;margin:0 0 6px}.nkda-row>*{flex:1 1 0;min-width:0}',
    '.nkda-b{min-height:46px;min-width:44px;padding:0 8px;border:0;border-radius:14px;font:inherit;font-size:14px;font-weight:700;color:#F2F4FF;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1px rgba(190,200,255,.2);cursor:pointer;-webkit-tap-highlight-color:transparent}',
    '.nkda-b.pri{background:linear-gradient(110deg,#FF4FD8,#9B6BFF 52%,#41E8FF);box-shadow:inset 0 0 0 1px rgba(255,255,255,.28)}',
    '.nkda-b.sm{font-size:12.5px;color:#C9CFEE}',
    '.nkda-b[disabled]{opacity:.4;cursor:default}.nkda-b[aria-pressed="true"]{color:#fff;box-shadow:inset 0 0 0 2px #8FF6FF;background:rgba(65,232,255,.16)}',
    '.nkda-b:active{transform:scale(.97)}',
    '.nkda-sel{display:flex;align-items:center;gap:6px;margin:0 0 4px}.nkda-sel .lb{flex:none;width:38px;font-size:12.5px;line-height:16px;color:#A9B3D8}',
    '.nkda-sel .val{flex:1;min-width:0;text-align:center;font-size:15px;font-weight:800;line-height:19px;color:#F2F4FF}.nkda-sel .val small{display:block;font-size:11px;font-weight:500;line-height:14px;color:#9AA3C6}',
    '.nkda-sel .nkda-b{flex:none;width:48px;padding:0;font-size:18px}',
    '.nkda-note{margin:2px 2px 6px;font-size:12.5px;line-height:18px;color:#A9B3D8}',
    '.nkda-chk{margin:0 0 6px;padding:6px 10px;border-radius:14px;background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(190,200,255,.12)}',
    '.nkda-chk .hd{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin:2px 0 4px;font-size:13px;color:#A9B3D8}.nkda-chk .hd b{font-size:20px;color:#8FF6FF}',
    '.nkda-chk .r{display:grid;grid-template-columns:18px 1fr auto;gap:2px 6px;align-items:baseline;padding:3px 0;font-size:13px;line-height:18px;border-top:1px solid rgba(190,200,255,.08)}',
    '.nkda-chk .r .ic{color:#9BE38B;font-weight:900}.nkda-chk .r.no .ic{color:#FFB0A0}.nkda-chk .r.mid .ic{color:#FFD86B}.nkda-chk .r b{font-weight:800;color:#F2F4FF}.nkda-chk .r .tip{grid-column:2 / 4;font-size:12px;line-height:17px;color:#9AA3C6}',
    '.nkda-chk .g{margin:6px 0 2px;font-size:11.5px;letter-spacing:.06em;color:#8F98BE;font-weight:700}',
    '.nkda-list{display:flex;flex-direction:column;gap:4px;margin:0 0 6px}',
    '.nkda-item{display:flex;align-items:center;gap:8px;min-height:48px;padding:4px 12px;border:0;border-radius:14px;font:inherit;text-align:left;color:#F2F4FF;background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px rgba(190,200,255,.14);cursor:pointer}',
    '.nkda-item b{flex:1;min-width:0;font-size:14px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.nkda-item span{flex:none;font-size:12px;color:#9AA3C6}',
    '.nkda-sws{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;margin:0 0 6px;align-items:center}.nkda-sws .lb{font-size:12px;line-height:15px;color:#A9B3D8}',
    '.nkda-sw{height:44px;min-width:0;border-radius:14px;border:0;padding:0;cursor:pointer;box-shadow:inset 0 0 0 2px rgba(255,255,255,.25)}.nkda-sw[aria-pressed="true"]{box-shadow:inset 0 0 0 3px #fff,0 0 0 2px #8FF6FF}',
    '.nkda-shapes{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px;margin:0 0 6px}',
    '.nkda-shape{min-height:46px;min-width:0;padding:2px 0 0;border:0;border-radius:12px;font:inherit;font-size:10.5px;line-height:13px;color:#B7BEDA;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(200,210,255,.14);cursor:pointer}.nkda-shape svg{display:block;margin:0 auto}.nkda-shape[disabled]{opacity:.4}',
    '.nkda-inp{display:block;width:100%;box-sizing:border-box;min-height:46px;margin:0 0 6px;padding:0 12px;border-radius:14px;border:0;font:inherit;font-size:16px;color:#F2F4FF;background:rgba(0,0,0,.3);box-shadow:inset 0 0 0 1px rgba(190,200,255,.24)}',
    '.nkda-cv{position:absolute;left:0;top:0;width:300px;height:300px;border-radius:10px;overflow:hidden}.nkda-cv svg{display:block}',
    '.nkda-cv::after{content:"";position:absolute;left:0;top:0;right:0;bottom:0;border-radius:10px;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.3);pointer-events:none}',
    '.nkda-cvh{position:absolute;left:30px;right:30px;top:118px;padding:12px 10px;border-radius:14px;border:1.5px dashed rgba(255,255,255,.38);text-align:center;font-size:14px;line-height:20px;color:rgba(242,244,255,.82);pointer-events:none}',
    '.nkda-order{margin:0 0 6px;padding:8px 12px;border-radius:14px;font-size:13px;line-height:19px;color:#DDE2FF;background:linear-gradient(110deg,rgba(65,232,255,.10),rgba(155,107,255,.08));box-shadow:inset 0 0 0 1px rgba(65,232,255,.28)}.nkda-order b{color:#8FF6FF}',
    '@media (prefers-reduced-motion:reduce){.nkda-key:active,.nkda-pad:active,.nkda-b:active{transform:none}}'
  ].join('\n');
  function css() { K.style('nk-daw', CSS); }
  // 一般按鈕（可以一直按）：o＝{ k, pri, sm, dis, label, pressed }
  function btn(text, run, o) {
    o = o || {}; var b = el('button', { type: 'button', class: 'nkda-b' + (o.pri ? ' pri' : '') + (o.sm ? ' sm' : ''), 'data-k': o.k, 'aria-label': o.label || null, 'aria-pressed': o.pressed == null ? null : String(!!o.pressed), text: text });
    if (o.dis) b.disabled = true;
    b.addEventListener('click', function () { if (!b.disabled) run(b); });
    return b;
  }
  // 一排分頁：list＝[[鍵, 圖示, 文字], …]；回傳的元素有 .set(鍵)
  function tabs(list, cur, pick, pre) {
    var w = el('div', { class: 'nkda-tabs', role: 'tablist', style: { gridTemplateColumns: 'repeat(' + list.length + ',minmax(0,1fr))' } }), bs = {};
    w.set = function (key) { Object.keys(bs).forEach(function (k) { bs[k].setAttribute('aria-pressed', String(k === key)); }); };
    list.forEach(function (it) {
      var b = el('button', { type: 'button', class: 'nkda-tab', 'data-k': pre + '.' + it[0], 'aria-pressed': String(it[0] === cur), 'aria-label': it[2] }, [el('i', { text: it[1], 'aria-hidden': 'true' }), it[2]]);
      b.addEventListener('click', function () { pick(it[0]); }); bs[it[0]] = b; w.appendChild(b);
    });
    return w;
  }
  // 左右切換的選項列：「曲風 ‹ 城市流行 ›」；text() → [大字, 小字]；step(±1)；回傳的元素有 .upd()
  function selRow(label, k, text, step) {
    var val = el('div', { class: 'val', 'data-k': k, role: 'status' });
    var row = el('div', { class: 'nkda-sel' }, [el('span', { class: 'lb', text: label }), btn('‹', function () { step(-1); row.upd(); }, { k: k + '.prev', label: label + '：上一個' }), val, btn('›', function () { step(1); row.upd(); }, { k: k + '.next', label: label + '：下一個' })]);
    row.upd = function () { var t = text(); val.textContent = ''; val.appendChild(document.createTextNode(t[0])); if (t[1]) val.appendChild(el('small', { text: t[1] })); val.setAttribute('data-v', String(t[2] == null ? t[0] : t[2])); };
    row.upd(); return row;
  }
  // 評分表（作曲和封面共用）：rows＝[{ n, got, max, ok, tip, g }]
  function checkList(score, rows, groups, match) {
    var box = el('div', { class: 'nkda-chk', 'data-k': 'checks', 'data-score': String(score) }, [el('div', { class: 'hd' }, [el('span', { text: '現在交出去大約' }), el('span', {}, [el('b', { text: String(score) }), ' 分'])])]), lastG = null;
    rows.forEach(function (r) {
      if (groups && r.g !== lastG) { lastG = r.g; box.appendChild(el('div', { class: 'g', text: groups[r.g] })); }
      var cls = r.ok ? '' : r.got <= r.max * 0.34 ? ' no' : ' mid';
      box.appendChild(el('div', { class: 'r' + cls, 'data-k': 'chk.' + r.k, 'data-ok': String(!!r.ok) }, [el('span', { class: 'ic', text: r.ok ? '✔' : r.got <= r.max * 0.34 ? '✗' : '△', 'aria-hidden': 'true' }), el('span', { text: r.n }), el('b', { text: Math.round(r.got) + '／' + r.max }), r.ok ? null : el('span', { class: 'tip', text: r.tip })]));
    });
    if (match) { box.appendChild(el('div', { class: 'g', text: '客人的要求' })); match.rows.forEach(function (m, i) { box.appendChild(el('div', { class: 'r' + (m[3] ? '' : ' no'), 'data-k': 'ord.' + i, 'data-ok': String(!!m[3]) }, [el('span', { class: 'ic', text: m[3] ? '✔' : '✗', 'aria-hidden': 'true' }), el('span', { text: m[0] + '：要「' + m[1] + '」' }), el('b', { text: m[2] })])); }); }
    return box;
  }
  function orderNote(order) { return order && order.want ? el('div', { class: 'nkda-order', 'data-k': 'want' }, [el('b', { text: '客人的單　' }), String(order.want).slice(0, 60)]) : null; }
  function mySongs() { var L = W.NeonLib, out = []; try { if (L && L.works && typeof L.works.list === 'function') out = (L.works.list('song') || []).filter(function (w) { return !!R.decode(w.data); }); } catch (e) { out = []; } return out; }
  function playerName(ctx) { var me = ctx.snap && ctx.snap.me; return me && me.name ? String(me.name).slice(0, 12) : ''; }

  // ===================== 作曲編曲 =====================
  var SONG_TABS = [['plan', '⚙', '企劃'], ['d', '🥁', '鼓'], ['b', '🎸', '貝斯'], ['c', '🎹', '和弦'], ['m', '🎤', '旋律'], ['lib', '📂', '作品']];
  var SAY = {
    plan: '先定曲風、調式、主音和速度，再一軌一軌寫。', d: '選一種鼓，再點格子放上去；再點一次拿掉。', b: '點格子選位置，再點下面的音；會自動跳到下一格。',
    c: '點格子選位置，再點和弦；它會一直響到下一個和弦。', m: '點格子選位置，再點下面的音；「延長」把前一個音拉長。', lib: '點一首存過的歌：載進來重播，也可以改一改存成新的。'
  };
  var LANES = [['m', 16, 48, LEAD_N, '旋律'], ['c', 66, 20, 0, '和弦'], ['b', 88, 28, BASS_N, '貝斯'], ['d', 118, 28, 3, '鼓']], RW0 = 358, RH = 150, RX = 40;
  function songText(score) { return score >= 90 ? '結構完整、和聲也順，這首可以直接拿去發行了。' : score >= 75 ? '很完整的一段，再修一兩個地方會更好。' : score >= 55 ? '有模有樣了，照評分表再補幾項。' : '先讓四軌都有聲音，歌就會立起來。'; }
  function songColl(s, craft) { var sc = SCALES[s.sc]; return craft >= 90 ? { id: 'daw.rec.' + sc.k, n: sc.n + '母帶唱片', cat: '唱片', rare: '稀有', story: '用' + sc.n + '寫出 90 分以上的歌，錄音室送的紀念母帶。' } : null; }
  // 畫四軌總覽（上到下：旋律、和弦、貝斯、鼓；橫的是 16 格）
  function drawRoll(g, s, o) {
    var cw = (RW0 - RX - 2) / NS, i;
    g.fillStyle = '#131129'; g.fillRect(0, 0, RW0, RH);
    for (i = 0; i < NS; i++) if (Math.floor(i / 4) % 2 === 0) { g.fillStyle = 'rgba(255,255,255,.035)'; g.fillRect(RX + i * cw, 14, cw, RH - 16); }
    g.font = '600 9px "Noto Sans TC",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#7F88AE';
    for (i = 0; i < NS; i += 2) g.fillText(String((i / 2) % 4 + 1), RX + i * cw + cw / 2, 8);
    g.fillStyle = 'rgba(143,246,255,.35)'; g.fillRect(RX + 8 * cw - 0.5, 2, 1, RH - 4);
    LANES.forEach(function (L) {
      var t = L[0], y = L[1], h = L[2], rows = L[3], on = o.sel === t, rh;
      g.fillStyle = on ? 'rgba(255,255,255,.085)' : 'rgba(255,255,255,.025)'; g.fillRect(RX, y, RW0 - RX - 2, h);
      if (on) { g.fillStyle = TCOL[t]; g.fillRect(0, y, 3, h); }
      g.font = (on ? '800 ' : '600 ') + '11px "Noto Sans TC",sans-serif'; g.textAlign = 'left'; g.fillStyle = on ? TCOL[t] : '#A9B3D8'; g.fillText(L[4], 8, y + h / 2 + 0.5);
      g.fillStyle = TCOL[t];
      if (t === 'd') { rh = h / 3; for (i = 0; i < NS; i++) for (var p = 0; p < 3; p++) if ((s.d[i] >> p) & 1) { g.globalAlpha = p === 2 ? 0.7 : 1; g.fillStyle = p === 0 ? TCOL.d : p === 1 ? '#FFE66D' : TCOL.m; g.beginPath(); g.arc(RX + i * cw + cw / 2, y + h - rh * p - rh / 2, p === 2 ? 2.4 : 3.4, 0, 6.2832); g.fill(); } g.globalAlpha = 1; }
      else if (t === 'c') { R.notes(s, 'c').forEach(function (n) { var w = n.len * cw - 2; g.globalAlpha = 0.85; g.fillStyle = TCOL.c; g.fillRect(RX + n.s * cw + 1, y + 2, w, h - 4); g.globalAlpha = 1; if (w > 22) { g.fillStyle = '#17132E'; g.font = '800 11px "Noto Sans TC",sans-serif'; g.textAlign = 'left'; g.fillText(R.chordName(s, n.v), RX + n.s * cw + 5, y + h / 2 + 0.5); } }); }
      else { rh = h / rows; R.notes(s, t).forEach(function (n) { g.fillRect(RX + n.s * cw + 1, y + h - n.v * rh, n.len * cw - 2, Math.max(3, rh - 0.5)); }); }
      if (on && o.cur >= 0 && t !== 'd') { g.strokeStyle = '#FFE66D'; g.lineWidth = 1.5; g.strokeRect(RX + o.cur * cw + 0.75, y + 0.75, cw - 1.5, h - 1.5); }
    });
    if (o.ph >= 0) { g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(RX + o.ph * cw, 14, cw, RH - 16); g.fillStyle = '#fff'; g.fillRect(RX + o.ph * cw, 14, 1.5, RH - 16); }
    var lg = g.createLinearGradient(0, 0, RW0, 0); lg.addColorStop(0, 'rgba(255,79,216,.75)'); lg.addColorStop(0.5, 'rgba(155,107,255,.75)'); lg.addColorStop(1, 'rgba(65,232,255,.75)'); g.fillStyle = lg; g.fillRect(0, 0, RW0, 2);
  }
  function gSong(ctx) {
    var S = { song: R.blank(), tab: 'plan', piece: 0, cur: 0, hist: [], playing: false, ph: -1, review: false, over: false, solo: false, bpmSet: false, loaded: '', name: R.title(K.seq(ctx.seed + '.name')) };
    var api, root, stage, cv, dragH, P, tabsEl, edEl, padEls = [], playBtn, undoBtn;
    var from = ctx.arg && ctx.arg.work ? R.resolve(String(ctx.arg.work)) : null;
    if (from) { S.song = from; S.loaded = String(ctx.arg.work); S.bpmSet = true; }
    function judge() { return R.judge(S.song, ctx.order); }
    function hud() { var d = R.describe(S.song); api.setHud('完成度 ' + judge().score + ' 分 · ' + d.key + ' · ♩' + d.bpm); }
    function draw() { if (cv) drawRoll(cv.begin(), S.song, { sel: TRACKS.indexOf(S.tab) >= 0 ? S.tab : '', cur: S.review ? -1 : S.cur, ph: S.ph }); }
    function push() { S.hist.push(R.encode(S.song)); if (S.hist.length > 40) S.hist.shift(); if (undoBtn) undoBtn.disabled = false; }
    function soloOf() { return S.solo && TRACKS.indexOf(S.tab) >= 0 ? S.tab : null; }
    function after() { updPads(); draw(); hud(); }
    function undo() {
      if (S.over || !S.hist.length) return;
      S.song = R.decode(S.hist.pop()) || R.blank(); undoBtn.disabled = !S.hist.length; api.beep('tap'); api.say('復原了上一步。'); render(); draw(); hud();
    }
    function padView(i) {
      var t = S.tab, s = S.song, v = s[t][i];
      if (t === 'd') return { has: !!v, text: v ? PIECES.filter(function (p, k) { return (v >> k) & 1; }).map(function (p) { return p[0]; }).join('、') : '' };
      if (t === 'c') { if (v >= 1 && v <= 7) return { has: true, text: R.chordName(s, v) }; if (v === STOP_C) return { text: '✕' }; return R.chordAt(s, i) ? { tie: true, text: '━' } : { text: '' }; }
      if (v >= 1 && v < TMAX[t]) return { has: true, text: R.noteName(s, t, v) };
      if (v === TMAX[t]) return R.held(s, t, i) ? { tie: true, text: '━' } : { text: '·' };
      return { text: '' };
    }
    function updPads() {
      var t = S.tab; if (!padEls.length) return;
      for (var i = 0; i < NS; i++) {
        var b = padEls[i], pv = padView(i), v = b.lastChild;
        b.className = 'nkda-pad' + (i % 2 === 0 ? ' beat' : '') + (pv.has ? ' has' : '') + (pv.tie ? ' tie' : '') + (t !== 'd' && i === S.cur ? ' cur' : '') + (i === S.ph ? ' ph' : '');
        if (t === 'd') { for (var p = 0; p < 3; p++) v.childNodes[p].className = 'k' + p + ((S.song.d[i] >> p) & 1 ? ' on' : ''); } else v.textContent = pv.text;
        b.setAttribute('data-v', String(S.song[t][i])); b.setAttribute('aria-label', '第 ' + (i + 1) + ' 格：' + (pv.text === '━' ? '延續' : pv.text === '✕' ? '停' : pv.text || '空的'));
      }
    }
    function tapPad(i) {
      if (S.over || TRACKS.indexOf(S.tab) < 0) return; var t = S.tab, s = S.song, v;
      if (t === 'd') { push(); s.d[i] ^= (1 << S.piece); if (!(((s.d[i] >> S.piece) & 1) && ping(s, 'd', 1 << S.piece))) api.beep('tick'); after(); return; }
      S.cur = i; v = s[t][i]; if (!(v >= 1 && v < TMAX[t] && ping(s, t, v))) api.beep('tick'); updPads(); draw();
    }
    // 貝斯、和弦、旋律：把 v 寫進游標那一格，再往後跳（和弦跳到下一個兩拍）；'back'＝退一格並清掉
    function tapKey(v) {
      if (S.over || TRACKS.indexOf(S.tab) < 1) return; var t = S.tab, s = S.song, note;
      push();
      if (v === 'back') { S.cur = (S.cur + NS - 1) % NS; s[t][S.cur] = 0; api.beep('tick'); }
      else { v = int(v, 0, TMAX[t]); s[t][S.cur] = v; note = v >= 1 && v < TMAX[t]; if (!(note && ping(s, t, v))) api.beep(v ? 'tap' : 'tick'); S.cur = t === 'c' && note ? (Math.floor(S.cur / 4) * 4 + 4) % NS : (S.cur + 1) % NS; }
      after();
    }
    function pickPiece(p) { if (S.over) return; S.piece = p; if (!ping(S.song, 'd', 1 << p)) api.beep('tap'); render(); }
    function clearTrack() { var t = S.tab; if (S.over || TRACKS.indexOf(t) < 0) return; push(); S.song[t] = zeros(NS); S.cur = 0; api.beep('tick'); api.say(TNAME[t] + '清空了；按「復原」可以拿回來。'); after(); }
    function toggleSolo(b) { S.solo = !S.solo; b.setAttribute('aria-pressed', String(S.solo)); P.solo = soloOf(); api.beep('tap'); api.say(S.solo ? '現在只聽' + TNAME[S.tab] + '這一軌。' : '四軌一起聽。'); }
    function togglePlay() {
      if (S.over) return;
      if (S.playing) { P.stop(); S.playing = false; S.ph = -1; } else { P.solo = soloOf(); P.start(); S.playing = true; }
      playBtn.textContent = S.playing ? '■ 停止' : '▶ 播放'; playBtn.setAttribute('aria-pressed', String(S.playing)); updPads(); draw();
    }
    function setTab(t) { if (S.over) return; S.tab = t; S.review = false; tabsEl.set(t); if (P) P.solo = soloOf(); api.say(SAY[t]); render(); draw(); }
    function keyBtn(k, big, small, run, o) {
      o = o || {}; var b = el('button', { type: 'button', class: 'nkda-key' + (o.fn ? ' fn' : ''), 'data-k': k, 'aria-label': o.label || null, 'aria-pressed': o.pressed == null ? null : String(!!o.pressed), style: o.span ? { gridColumn: 'span ' + o.span } : null }, [big, small ? el('small', { text: small }) : null]);
      b.addEventListener('click', run); return b;
    }
    function noteKey(t, v) { var s = S.song; return t === 'c' ? keyBtn('k.' + v, R.chordName(s, v), ROMAN[v - 1], function () { tapKey(v); }, { label: R.chordName(s, v) + ' 和弦' }) : keyBtn('k.' + v, R.noteName(s, t, v), R.noteNum(s, t, v), function () { tapKey(v); }); }
    function fnKey(k, text, v, span, label) { return keyBtn('k.' + k, text, '', function () { tapKey(v); }, { fn: true, span: span, label: label }); }
    function renderTrack() {
      var t = S.tab, i, pads = el('div', { class: 'nkda-pads', role: 'group', 'aria-label': TNAME[t] + '的 16 格', 'data-k': 'pads', 'data-t': t }), keys, ks = [];
      for (i = 0; i < NS; i++) (function (i) {
        var b = el('button', { type: 'button', class: 'nkda-pad', 'data-k': 's.' + i, 'data-t': t }, [el('span', { class: 'no', text: String(i + 1), 'aria-hidden': 'true' }), t === 'd' ? el('div', { class: 'dm', 'aria-hidden': 'true' }, [el('i', { text: '●' }), el('i', { text: '◆' }), el('i', { text: '✕' })]) : el('span', { class: 'v' })]);
        b.addEventListener('click', function () { tapPad(i); }); padEls.push(b); pads.appendChild(b);
      })(i);
      edEl.appendChild(pads);
      if (t === 'd') { PIECES.forEach(function (p, k) { ks.push(keyBtn('p.' + k, p[1] + ' ' + p[0], '', function () { pickPiece(k); }, { pressed: S.piece === k })); }); keys = el('div', { class: 'nkda-keys', style: { gridTemplateColumns: 'repeat(3,minmax(0,1fr))' } }, ks); }
      else if (t === 'b') { [5, 6, 7, 8].forEach(function (v) { ks.push(noteKey(t, v)); }); ks.push(fnKey('hold', '━ 延長', HOLD_B, 0, '延長前一個音'), fnKey('back', '⌫', 'back', 0, '退一格並清掉')); [1, 2, 3, 4].forEach(function (v) { ks.push(noteKey(t, v)); }); ks.push(fnKey('rest', '休止 →', 0, 2, '這一格休止')); keys = el('div', { class: 'nkda-keys', style: { gridTemplateColumns: 'repeat(6,minmax(0,1fr))' } }, ks); }
      else if (t === 'm') { [6, 7, 8, 9, 10].forEach(function (v) { ks.push(noteKey(t, v)); }); ks.push(fnKey('hold', '━', HOLD_M, 0, '延長前一個音'), fnKey('back', '⌫', 'back', 0, '退一格並清掉')); [1, 2, 3, 4, 5].forEach(function (v) { ks.push(noteKey(t, v)); }); ks.push(fnKey('rest', '休止 →', 0, 2, '這一格休止')); keys = el('div', { class: 'nkda-keys', style: { gridTemplateColumns: 'repeat(7,minmax(0,1fr))' } }, ks); }
      else { [4, 5, 6, 7].forEach(function (v) { ks.push(noteKey(t, v)); }); ks.push(fnKey('back', '⌫', 'back', 0, '退一格並清掉')); [1, 2, 3].forEach(function (v) { ks.push(noteKey(t, v)); }); ks.push(fnKey('stop', '✕ 停', STOP_C, 0, '和弦在這一格停下來'), fnKey('rest', '清掉 →', 0, 0, '清掉這一格')); keys = el('div', { class: 'nkda-keys', style: { gridTemplateColumns: 'repeat(5,minmax(0,1fr))' } }, ks); }
      keys.setAttribute('data-k', 'keys'); edEl.appendChild(keys);
      edEl.appendChild(el('div', { class: 'nkda-row' }, [btn('🧹 清空這一軌', clearTrack, { k: 'clear', sm: true }), btn('🎧 只聽這一軌', toggleSolo, { k: 'solo', sm: true, pressed: S.solo })]));
      updPads();
    }
    function planChanged(chord) { if (!(chord && !S.playing && ping(S.song, 'c', 1))) api.beep('tap'); render(); draw(); hud(); }
    function renderPlan() {
      var on = orderNote(ctx.order); if (on) edEl.appendChild(on);
      edEl.appendChild(selRow('曲風', 'style', function () { var x = STYLES[S.song.st]; return [x.n, '鼓組和樂器的音色', x.k]; }, function (d) { push(); var s = S.song; s.st = (s.st + d + STYLES.length) % STYLES.length; if (!S.bpmSet) s.bpm = STYLES[s.st].bpm; planChanged(true); }));
      edEl.appendChild(selRow('調式', 'scale', function () { var x = SCALES[S.song.sc]; return [x.n + '（' + x.sub + '）', '', x.k]; }, function (d) { push(); S.song.sc = (S.song.sc + d + SCALES.length) % SCALES.length; planChanged(true); }));
      edEl.appendChild(selRow('主音', 'root', function () { var s = S.song, sp = R.spell(s); return [ROOTS[s.rt][0], '這個調的音：' + SCALES[s.sc].md.map(function (g) { return sp[g]; }).join(' '), ROOTS[s.rt][0]]; }, function (d) { push(); S.song.rt = (S.song.rt + d + ROOTS.length) % ROOTS.length; planChanged(true); }));
      edEl.appendChild(selRow('速度', 'bpm', function () { var b = S.song.bpm; return ['♩ ' + b, TEMPO[R.tempoOf(b)], b]; }, function (d) { var i = BPMS.indexOf(S.song.bpm) + d; if (i < 0 || i >= BPMS.length) { api.beep('tick'); return; } push(); S.song.bpm = BPMS[i]; S.bpmSet = true; planChanged(false); }));
      edEl.appendChild(el('p', { class: 'nkda-note', text: '一共 16 格＝兩個小節（每格半拍）。四軌：鼓、貝斯、和弦、主旋律，點上面的分頁一軌一軌寫，隨時可以按「播放」邊聽邊改。' }));
    }
    function loadWork(w) {
      var s = R.decode(w.data); if (S.over || !s) return;
      push(); S.song = s; S.loaded = w.id; S.bpmSet = true; S.cur = 0; api.say('載入「' + w.n + '」，正在重播。', 'ok');
      if (!S.playing) togglePlay(); else P.resync();
      draw(); hud();
    }
    function renderLib() {
      var L = W.NeonLib, list = mySongs();
      if (!L || !L.works) { edEl.appendChild(el('p', { class: 'nkda-note', 'data-k': 'lib.none', text: '作品集還在開發中，存過的歌暫時叫不出來。' })); return; }
      if (!list.length) { edEl.appendChild(el('p', { class: 'nkda-note', 'data-k': 'lib.none', text: '還沒有存過歌。寫好之後按「檢查・完成」存成作品，之後就能回來這裡重播。' })); return; }
      var box = el('div', { class: 'nkda-list', 'data-k': 'lib' });
      list.forEach(function (w, i) {
        var b = el('button', { type: 'button', class: 'nkda-item', 'data-k': 'lib.' + i, 'data-id': w.id }, [el('span', { text: '🎵', 'aria-hidden': 'true' }), el('b', { text: w.n }), el('span', { text: (w.score == null ? '' : w.score + ' 分 · ') + '第 ' + w.day + ' 天' })]);
        b.addEventListener('click', function () { loadWork(w); }); box.appendChild(b);
      });
      edEl.appendChild(box);
    }
    function renderReview() {
      var j = judge(), n = R.count(S.song);
      edEl.appendChild(checkList(j.score, j.check.rows, { s: '結構完整（50）', h: '和聲規則（50）' }, j.match));
      if (n < 4) edEl.appendChild(el('p', { class: 'nkda-note', 'data-k': 'few', text: '至少放 4 個音或鼓點，才能存成作品。' }));
      edEl.appendChild(el('div', { class: 'nkda-row' }, [btn('‹ 再改一下', function () { setTab(S.tab); }, { k: 'edit' }), btn('存成作品 ✓', save, { k: 'save', pri: true, dis: n < 4 })]));
    }
    function render() { edEl.textContent = ''; padEls = []; if (S.review) renderReview(); else if (S.tab === 'plan') renderPlan(); else if (S.tab === 'lib') renderLib(); else renderTrack(); }
    function review() { if (S.over) return; S.review = true; api.beep('tap'); api.say('打勾的是做到的；其餘照提示改，或直接存。'); render(); draw(); try { edEl.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
    function result(song, q) {
      var j = R.judge(song, ctx.order), data = R.encode(song);
      return { score: j.score, parts: j.parts, text: songText(j.score), work: { kind: 'song', n: S.name, data: data }, coll: q ? null : songColl(R.clean(song), j.craft), out: { data: data, craft: j.craft, match: j.match ? j.match.ratio : null } };
    }
    function save() { if (S.over || R.count(S.song) < 4) return; S.over = true; if (P) P.stop(); S.playing = false; api.done(result(S.song, false)); }
    function tapRoll(x, y) {
      if (S.over || x < RX) return; var st = int(Math.floor((x - RX) / ((RW0 - RX - 2) / NS)), 0, NS - 1), lane = null;
      LANES.forEach(function (L) { if (y >= L[1] - 1 && y < L[1] + L[2] + 1) lane = L[0]; });
      if (!lane) return; S.cur = st; if (S.tab !== lane || S.review) setTab(lane); else { api.beep('tick'); updPads(); draw(); }
    }
    return {
      S: S, R: R,
      mount: function (r, a) {
        root = r; api = a; css(); root.classList.add('nkda');
        stage = K.stage(root, RW0, RH, { k: 'roll', maxH: Math.max(110, api.h - 372) }); stage.onfit = function () { draw(); };
        cv = K.canvas(stage, { label: '四軌總覽：旋律、和弦、貝斯、鼓', k: 'rollcv' });
        dragH = K.drag(stage.box, { end: function (p) { if (p.tap) tapRoll(p.x, p.y); } }, { stage: stage });
        tabsEl = tabs(SONG_TABS, S.tab, setTab, 'tab'); root.appendChild(tabsEl);
        edEl = el('div', { class: 'nkda-ed', 'data-k': 'ed' }); root.appendChild(edEl);
        playBtn = btn('▶ 播放', togglePlay, { k: 'play', pressed: false }); undoBtn = btn('↶ 復原', undo, { k: 'undo', dis: true });
        root.appendChild(el('div', { class: 'nkda-row' }, [playBtn, undoBtn, btn('檢查・完成', review, { k: 'check', pri: true })]));
        P = Player({ song: function () { return S.song; }, onStep: function (st) { S.ph = st; updPads(); draw(); } });
        api.loop(function () { P.pump(); });
        api.say(from ? '載入了存過的歌，可以直接播放，或改一改存成新的。' : SAY.plan); render(); draw(); hud();
      },
      // 鍵盤：空白鍵或 P＝播放／停止；在貝斯、和弦、旋律：←→ 移游標、數字鍵放音（0＝第 10 個音）、−＝延長、Backspace＝退一格
      keys: function (k) {
        var t = S.tab, n;
        if (k === ' ' || k === 'p') { togglePlay(); return; }
        if (S.over || S.review || TRACKS.indexOf(t) < 1) return false;
        if (k === 'ArrowLeft' || k === 'ArrowRight') { S.cur = (S.cur + (k === 'ArrowLeft' ? NS - 1 : 1)) % NS; api.beep('tick'); updPads(); draw(); return; }
        if (k === 'Backspace') { tapKey('back'); return; }
        if (k === '-' && t !== 'c') { tapKey(TMAX[t]); return; }
        if (/^[0-9]$/.test(k)) { n = k === '0' ? 10 : Number(k); if (n > (t === 'b' ? BASS_N : t === 'c' ? 7 : LEAD_N)) return false; tapKey(n); return; }
        return false;
      },
      pause: function (on) { if (!P) return; if (on) hush(); else P.resync(); },
      quick: function (c, base) { var r = result(R.auto(K.seq(c.seed + '.quick'), clamp(0.05 + base / 170, 0, 1), R.fixOf(ctx.order)), true); r.score = base; r.parts = null; r.text = '照熟悉的套路很快寫完一段，收進作品集了。'; return r; },
      auto: function (q) {
        if (S.over) return; var s = R.auto(K.seq(ctx.seed + '.auto'), q, q >= 0.5 ? R.fixOf(ctx.order) : null);
        S.song = s; S.over = true; if (P) P.stop(); api.done(result(s, false));
      },
      destroy: function () { S.over = true; if (P) P.stop(); if (dragH) dragH.off(); if (stage) stage.off(); }
    };
  }

  // ===================== 混音 =====================
  // 混音台的版面（邏輯座標，寬 358）：總頻譜 → 聲像 → 四條通道（各自的小頻譜、等化旋鈕、聲像旋鈕、音量推桿）
  function mixGeo(lv) {
    var rows = lv <= 1 ? [] : lv === 2 ? ['hi', 'lo'] : ['hi', 'mid', 'lo'], G = { w: 358, cw: 358 / 4, an: [0, 74], st: [78, 30], mini: [112, 36], ky: 152, kh: 44, rows: rows };
    G.pan = G.ky + rows.length * G.kh; G.fad = [G.pan + G.kh + 2, lv <= 1 ? 150 : lv === 2 ? 118 : 100]; G.h = G.fad[0] + G.fad[1] + 22;
    return G;
  }
  function mixRowY(G, c) { var i = G.rows.indexOf(c); return c === 'pan' ? G.pan : i >= 0 ? G.ky + i * G.kh : -1; }
  // 這個控制在畫面上的中心點（推桿＝目前數值的位置）
  function mixPos(G, t, c, v) { var x = t * G.cw + G.cw / 2; if (c === 'vol') return { x: x, y: G.fad[0] + 10 + (1 - v / 10) * (G.fad[1] - 20) }; var y = mixRowY(G, c); return y < 0 ? null : { x: x, y: y + G.kh / 2 }; }
  function mixAt(G, x, y) {
    var t = int(Math.floor(x / G.cw), 0, 3), i;
    if (y >= G.fad[0] && y <= G.fad[0] + G.fad[1] + 20) return { t: t, c: 'vol' };
    if (y >= G.pan && y < G.pan + G.kh) return { t: t, c: 'pan' };
    for (i = 0; i < G.rows.length; i++) if (y >= G.ky + i * G.kh && y < G.ky + (i + 1) * G.kh) return { t: t, c: G.rows[i] };
    return null;
  }
  function mixVolAt(G, y) { return int(Math.round((1 - (y - G.fad[0] - 10) / (G.fad[1] - 20)) * 10), 0, 10); }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function drawKnob(g, cx, cy, v, mn, mx, col, bipolar) {
    var a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, a = a0 + (v - mn) / (mx - mn) * (a1 - a0), mid = Math.PI * 1.5, r = 13;
    g.lineWidth = 3; g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.arc(cx, cy, r, a0, a1); g.stroke();
    g.strokeStyle = col; g.beginPath(); if (bipolar) { if (a >= mid) g.arc(cx, cy, r, mid, a); else g.arc(cx, cy, r, a, mid); } else g.arc(cx, cy, r, a0, Math.max(a, a0 + 0.01)); g.stroke();
    g.fillStyle = '#2A2550'; g.beginPath(); g.arc(cx, cy, r - 4, 0, 6.2832); g.fill();
    g.strokeStyle = '#F2F4FF'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * 3, cy + Math.sin(a) * 3); g.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4)); g.stroke(); g.lineCap = 'butt';
  }
  function drawMix(g, G, D, st, sel) {
    var w = G.w, cw = G.cw, t, b, cur = [], tgt = [], total = MX.curve(st), want = MX.curve(D.tg), VM = 2.7, F = '"Noto Sans TC",sans-serif';
    for (t = 0; t < 4; t++) { cur.push(MX.track(st, t)); tgt.push(MX.track(D.tg, t)); }
    g.fillStyle = '#131129'; g.fillRect(0, 0, w, G.h);
    // 總頻譜：每一段疊四軌的顏色；白色虛線＝目標（到位會變成綠色實線）
    var ay = G.an[0], ah = G.an[1], bw = w / 8, base = ay + ah - 13, H = ah - 20;
    g.fillStyle = 'rgba(255,255,255,.035)'; rr(g, 0, ay, w, ah, 10); g.fill();
    g.save(); rr(g, 0, ay, w, ah, 10); g.clip();
    for (b = 0; b < 8; b++) {
      var x = b * bw + 8, y = base, okb = MX.band(total[b], want[b]) >= 0.999;
      for (t = 0; t < 4; t++) { var hh = cur[t][b] / VM * H; g.fillStyle = TCOL[TRACKS[t]]; g.globalAlpha = 0.88; g.fillRect(x, y - hh, bw - 16, hh); y -= hh; }
      g.globalAlpha = 1;
      var ty = Math.max(ay + 3, base - want[b] / VM * H);
      g.strokeStyle = okb ? '#9BE38B' : '#FFFFFF'; g.lineWidth = okb ? 3 : 2; g.setLineDash(okb ? [] : [4, 3]); g.beginPath(); g.moveTo(x - 6, ty); g.lineTo(x + bw - 10, ty); g.stroke(); g.setLineDash([]);
      g.fillStyle = okb ? '#9BE38B' : '#7F88AE'; g.font = '600 9px ' + F; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(BANDS[b], b * bw + bw / 2, ay + ah - 6);
    }
    g.restore();
    // 聲像：圓圈＝目標位置，實心圓＝現在的位置
    var sy = G.st[0], sh = G.st[1], cx = w / 2, px = (w - 64) / 10;
    g.fillStyle = 'rgba(255,255,255,.035)'; rr(g, 0, sy, w, sh, 10); g.fill();
    g.fillStyle = '#7F88AE'; g.font = '700 11px ' + F; g.textAlign = 'center'; g.fillText('左', 13, sy + sh / 2 + 0.5); g.fillText('右', w - 13, sy + sh / 2 + 0.5);
    g.strokeStyle = 'rgba(190,200,255,.2)'; g.lineWidth = 1; g.beginPath(); g.moveTo(cx + 0.5, sy + 3); g.lineTo(cx + 0.5, sy + sh - 3); g.stroke();
    for (t = 0; t < 4; t++) {
      var yy = sy + 6 + t * 6, col = TCOL[TRACKS[t]], gx = cx + D.tg.pan[t] * px, dx = cx + st.pan[t] * px, hit = st.pan[t] === D.tg.pan[t];
      g.strokeStyle = 'rgba(190,200,255,.1)'; g.beginPath(); g.moveTo(28, yy + 0.5); g.lineTo(w - 28, yy + 0.5); g.stroke();
      g.strokeStyle = col; g.lineWidth = 1.6; g.setLineDash(hit ? [] : [2.5, 2]); g.beginPath(); g.arc(gx, yy, 5.5, 0, 6.2832); g.stroke(); g.setLineDash([]);
      g.fillStyle = col; g.beginPath(); g.arc(dx, yy, hit ? 3.4 : 3.8, 0, 6.2832); g.fill();
    }
    // 四條通道
    for (t = 0; t < 4; t++) {
      var k = TRACKS[t], x0 = t * cw, c = TCOL[k], my = G.mini[0], mh = G.mini[1], mw = cw - 14, sbw = mw / 8, on;
      g.fillStyle = t % 2 ? 'rgba(255,255,255,.02)' : 'rgba(255,255,255,.045)'; rr(g, x0 + 2, my - 2, cw - 4, G.h - my, 10); g.fill();
      for (b = 0; b < 8; b++) { var h2 = Math.min(1, cur[t][b] / 1.5) * (mh - 4); g.fillStyle = c; g.globalAlpha = 0.85; g.fillRect(x0 + 7 + b * sbw + 1, my + mh - 2 - h2, sbw - 2, h2); }
      g.globalAlpha = 1;
      if (D.lv <= 2) { g.strokeStyle = '#FFFFFF'; g.lineWidth = 1.5; g.setLineDash([3, 2]); g.beginPath(); for (b = 0; b < 8; b++) { var gy = my + mh - 2 - Math.min(1, tgt[t][b] / 1.5) * (mh - 4), gx2 = x0 + 7 + b * sbw; if (b === 0) g.moveTo(gx2, gy); else g.lineTo(gx2, gy); g.lineTo(gx2 + sbw, gy); } g.stroke(); g.setLineDash([]); }
      G.rows.concat(['pan']).forEach(function (cn) {
        var y0 = mixRowY(G, cn), v = MX.get(st, t, cn), rg = MX.range(cn); on = sel && sel.t === t && sel.c === cn;
        if (on) { g.fillStyle = 'rgba(255,230,109,.14)'; rr(g, x0 + 4, y0 + 2, cw - 8, G.kh - 4, 9); g.fill(); g.strokeStyle = '#FFE66D'; g.lineWidth = 1.5; g.stroke(); }
        g.fillStyle = '#A9B3D8'; g.font = '600 10px ' + F; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(cn === 'pan' ? '聲像' : EQN[cn === 'lo' ? 0 : cn === 'mid' ? 1 : 2], x0 + 8, y0 + G.kh / 2 + 0.5);
        drawKnob(g, x0 + cw / 2 + 2, y0 + G.kh / 2, v, rg[0], rg[1], c, true);
        g.fillStyle = '#F2F4FF'; g.font = '800 11px ' + F; g.textAlign = 'right'; g.fillText(cn === 'pan' ? MX.panText(v) : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v), x0 + cw - 8, y0 + G.kh / 2 + 0.5);
      });
      var fy = G.fad[0], fh = G.fad[1], fx = x0 + cw / 2, vy = mixPos(G, t, 'vol', st.vol[t]).y; on = sel && sel.t === t && sel.c === 'vol';
      if (on) { g.fillStyle = 'rgba(255,230,109,.1)'; rr(g, x0 + 4, fy, cw - 8, fh + 20, 9); g.fill(); g.strokeStyle = '#FFE66D'; g.lineWidth = 1.5; g.stroke(); }
      g.fillStyle = 'rgba(0,0,0,.45)'; rr(g, fx - 3, fy + 8, 6, fh - 16, 3); g.fill();
      g.fillStyle = c; g.globalAlpha = 0.55; rr(g, fx - 3, vy, 6, Math.max(0.1, fy + fh - 8 - vy), 3); g.fill(); g.globalAlpha = 1;
      g.fillStyle = 'rgba(190,200,255,.3)'; for (b = 0; b <= 10; b += 5) g.fillRect(fx - 16, fy + 10 + (1 - b / 10) * (fh - 20), 6, 1);
      g.fillStyle = '#E9ECFF'; rr(g, fx - 15, vy - 7, 30, 14, 4); g.fill(); g.fillStyle = c; g.fillRect(fx - 10, vy - 1, 20, 2);
      g.fillStyle = '#F2F4FF'; g.font = '800 11px ' + F; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(String(st.vol[t]), x0 + cw - 8, vy + 0.5);
      g.fillStyle = c; g.font = '800 11.5px ' + F; g.textAlign = 'center'; g.fillText(TNAME[k], fx, fy + fh + 10);
    }
  }
  function gMix(ctx) {
    var D = MX.gen(ctx.rnd, ctx.level || 1, ctx.order), G = mixGeo(D.lv), S = { m: MX.init(), sel: { t: 0, c: 'vol' }, over: false, left: D.limit * 1000, sim: null, playing: false, src: '', srcName: '示範曲', moves: 0 };
    var api, root, stage, cv, dragH, P = null, song = null, selEl, listenBtn, grab = null;
    function pct() { return Math.round(MX.acc(D, S.m).acc * 100); }
    function hud() { api.setHud('吻合 ' + pct() + '% · ⏱ ' + mmss(S.left)); }
    function draw() { if (cv) drawMix(cv.begin(), G, D, S.m, S.over ? null : S.sel); }
    function selText() { var v = MX.get(S.m, S.sel.t, S.sel.c); return TNAME[TRACKS[S.sel.t]] + '・' + MIXCN[S.sel.c] + ' ' + (S.sel.c === 'pan' ? MX.panText(v) : S.sel.c === 'vol' ? v : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v)); }
    function label() { if (!selEl) return; selEl.textContent = selText(); selEl.setAttribute('data-v', String(MX.get(S.m, S.sel.t, S.sel.c))); selEl.setAttribute('data-sel', S.sel.t + '.' + S.sel.c); }
    function setVal(t, c, v) {
      if (S.over || D.use.indexOf(c) < 0) return false; var old = MX.get(S.m, t, c), nv = MX.set(S.m, t, c, v);
      if (nv === old) return false;
      S.moves++; api.beep('tick'); if (AU.ac && S.playing) setMix(S.m);
      var a = MX.acc(D, S.m); if (a.acc >= 0.999) api.say('全部到位了，可以交件！', 'ok'); else api.say(c === 'pan' ? '聲像：把實心圓推進同色的圓圈裡。' : '看最上面：讓彩色的柱子頂到白色虛線。');
      draw(); label(); hud(); return true;
    }
    function select(t, c) { if (S.over || D.use.indexOf(c) < 0) return false; S.sel = { t: t, c: c }; draw(); label(); return true; }
    function nudge(d) { if (S.over) return; if (!setVal(S.sel.t, S.sel.c, MX.get(S.m, S.sel.t, S.sel.c) + d)) api.beep('tap'); }
    function toggleListen() {
      if (S.over) return;
      if (S.playing) { P.stop(); S.playing = false; } else { P.start(); S.playing = true; if (!K.sound()) api.say('聲音關著：按右上角的喇叭打開，就能邊聽邊調。'); }
      listenBtn.textContent = S.playing ? '■' : '▶'; listenBtn.setAttribute('aria-pressed', String(S.playing)); listenBtn.setAttribute('aria-label', S.playing ? '停止試聽' : '試聽「' + S.srcName + '」');
    }
    function submit() {
      if (S.over) return; S.over = true; if (P) P.stop(); S.playing = false;
      var used = S.sim != null ? S.sim : api.clock(), a = MX.acc(D, S.m), base = MX.score(D, S.m, used), m = null, fx = null, text, pans = 0, t;
      for (t = 0; t < 4; t++) if (S.m.pan[t] === D.tg.pan[t]) pans++;
      if (D.focus >= 0) m = KR.orderMatch(ctx.order, { focus: MX.loudest(S.m) }, { labels: { focus: '最突出的一軌' }, text: function (k, v) { return TNAME[v] || '沒有特別突出的'; } });
      var score = KR.orderScore(base, m, 0.3), parts = [['頻譜吻合', Math.round(a.curve * 100) + '%'], ['聲像到位', pans, 4], ['用時', Math.round(used / 1000) + ' 秒']];
      if (m) parts.push(['客人要的那一軌最突出', m.match ? '有' : '沒有']);
      text = a.acc >= 0.95 ? '每一軌都站在該站的位置，聽起來乾淨又有層次。' : a.acc >= 0.7 ? '大致到位了，還有一兩段頻率可以再修。' : a.acc >= 0.4 ? '方向對了，再多看幾眼頻譜和聲像。' : '這次離目標還有一段距離，下次慢慢調。';
      // 混的是自己存過的歌：把這次的設定記在旗標 daw.mx.<作品流水號>＝'分數:20 個字元'（跟結算同一筆；只留最好的一次），重播時會套用
      var fl = mixFlags(ctx.snap, S.src, score, MX.enc(S.m));
      if (fl) { fx = { flags: fl.flags }; text += fl.kept ? '「' + S.srcName + '」的混音記下來了，之後重播會照這個版本。' : '「' + S.srcName + '」之前有更好的混音（' + fl.old + ' 分），保留原本的。'; if (!Object.keys(fl.flags).length) fx = null; }
      api.done({ score: score, parts: parts, text: text, fx: fx, coll: D.lv === 3 && score >= 90 ? { id: 'daw.mix.ear', n: '金耳朵徽章', cat: '唱片', rare: '稀有', story: '在最難的混音台拿到 90 分以上，錄音師送的小徽章。' } : null, out: { acc: Math.round(a.acc * 1000) / 1000, level: D.lv, mix: MX.enc(S.m), song: S.src } });
    }
    return {
      S: S, D: D, G: G, R: R,
      pos: function (t, c) { return mixPos(G, t, c, MX.get(S.m, t, c)); },
      mount: function (r, a) {
        root = r; api = a; css(); root.classList.add('nkda');
        var own = ctx.arg && ctx.arg.work ? String(ctx.arg.work) : '', list = mySongs(), i;
        if (own) song = R.resolve(own);
        if (song) { S.src = own; for (i = 0; i < list.length; i++) if (list[i].id === own) S.srcName = list[i].n; }
        else if (list.length && !ctx.order) { song = R.decode(list[0].data); S.src = list[0].id; S.srcName = list[0].n; }
        if (!song) { song = R.auto(K.seq(ctx.seed + '.demo'), 1); S.src = ''; S.srcName = '示範曲'; }
        var on = orderNote(ctx.order); if (on) root.appendChild(on);
        stage = K.stage(root, G.w, G.h, { k: 'desk', maxH: Math.max(260, api.h - 62 - (on ? 46 : 0)) }); stage.onfit = function () { draw(); };
        cv = K.canvas(stage, { label: '混音台：總頻譜、聲像、四條通道的旋鈕與推桿', k: 'deskcv' });
        dragH = K.drag(stage.box, {
          start: function (p) {
            var h = mixAt(G, p.x, p.y); if (S.over || !h) return false;
            if (!select(h.t, h.c)) return false;
            grab = { v0: MX.get(S.m, h.t, h.c) }; if (h.c === 'vol') setVal(h.t, 'vol', mixVolAt(G, p.y));
          },
          move: function (p) { if (!grab) return; var h = S.sel; if (h.c === 'vol') setVal(h.t, 'vol', mixVolAt(G, p.y)); else setVal(h.t, h.c, grab.v0 + Math.round((p.dx - p.dy) / 14)); },
          end: function () { grab = null; }
        }, { stage: stage });
        selEl = el('div', { class: 'nkda-sel-v', 'data-k': 'sel', role: 'status', style: { flex: '1.6 1 0', minWidth: '0', textAlign: 'center', fontSize: '13px', fontWeight: '800', lineHeight: '17px', alignSelf: 'center' } });
        listenBtn = btn('▶', toggleListen, { k: 'listen', pressed: false, label: '試聽' });
        root.appendChild(el('div', { class: 'nkda-row' }, [btn('－', function () { nudge(-1); }, { k: 'dec', label: '調小一格' }), selEl, btn('＋', function () { nudge(1); }, { k: 'inc', label: '調大一格' }), listenBtn, btn('交件 ✓', submit, { k: 'submit', pri: true })]));
        P = Player({ song: function () { return song; }, mix: function () { return S.m; } });
        api.loop(function () { P.pump(); });
        api.timer(D.limit * 1000, function (left) { S.left = left; api.progress(left / (D.limit * 1000), left < 15000); hud(); }, function () { if (S.over) return; api.say('時間到，照現在的設定交件。', 'bad'); submit(); });
        api.progress(1); api.say(D.lv <= 2 ? '拖旋鈕和推桿：讓每一軌的柱子貼到白色虛線。' : '拖旋鈕和推桿：讓最上面的總頻譜頂到白色虛線。');
        if (K.sound()) toggleListen();
        draw(); label(); hud();
      },
      keys: function (k) { if (k === 'ArrowUp' || k === 'ArrowRight') nudge(1); else if (k === 'ArrowDown' || k === 'ArrowLeft') nudge(-1); else return false; },
      pause: function (on) { if (!P) return; if (on) hush(); else P.resync(); },
      select: select, set: setVal,
      auto: function (q) { if (S.over) return; S.m = MX.autoState(D, K.seq(ctx.seed + '.auto'), q); q = clamp(q, 0, 1); S.sim = Math.round((D.par + (1 - q) * (D.limit - D.par)) * 1000); submit(); },
      destroy: function () { S.over = true; if (P) P.stop(); if (dragH) dragH.off(); if (stage) stage.off(); }
    };
  }
  // 混音旗標：回傳 { flags: 要寫的旗標（含清掉已經刪除的歌的舊紀錄）, kept: 這次有沒有記下來, old: 原本的分數 }；不是自己的歌回傳 null
  function mixFlags(snap, src, score, enc) {
    var m = /^song\.(\d+)$/.exec(String(src || '')); if (!m) return null;
    var fl = (snap && snap.flags) || {}, key = 'daw.mx.' + m[1], old = fl[key] ? parseInt(String(fl[key]), 10) : -1, out = {}, L = W.NeonLib, n = 0;
    if (!(old >= 0) || score >= old) out[key] = score + ':' + enc;
    Object.keys(fl).forEach(function (k) { var x = /^daw\.mx\.(\d+)$/.exec(k); if (!x || k === key || n >= 6) return; var w = null; try { w = L && L.works ? L.works.get('song.' + x[1]) : true; } catch (e) { w = true; } if (!w) { out[k] = null; n++; } });
    return { flags: out, kept: !(old >= 0) || score >= old, old: old };
  }
  // 這首歌記下來的混音：{ score, mix（R.mix 的狀態） }；沒有回傳 null
  function mixOf(id, snap) {
    var m = /^song\.(\d+)$/.exec(String(id || '')); if (!m) return null;
    if (!snap) { try { var H = K.H || (W.NeonWorld && W.NeonWorld.H) || W.NeonHost; snap = H ? H.snap() : null; } catch (e) { snap = null; } }
    var v = snap && snap.flags ? snap.flags['daw.mx.' + m[1]] : null, x = /^(\d+):([0-9a-z]{20})$/.exec(String(v || '')); if (!x) return null;
    var st = MX.dec(x[2]); return st ? { score: +x[1], mix: st } : null;
  }

  // ===================== 專輯封面 =====================
  var COVER_TABS = [['bg', '🎨', '底色'], ['shape', '🔷', '圖形'], ['text', '🔤', '標題']];
  var CSAY = { bg: '選一組配色，再決定底色要純色還是漸層。', shape: '點圖形加進畫面；拖著移動，或先選它、再點空白處。', text: '打上標題，選字體、大小、位置和顏色。' };
  var SLOTS = [[150, 150], [96, 104], [208, 100], [102, 208], [210, 204], [150, 78], [150, 228], [68, 152], [234, 152], [150, 150]];
  function coverText(score) { return score >= 90 ? '層次、配色和標題都到位，這張封面擺在唱片行會很顯眼。' : score >= 75 ? '很有樣子了，再調一兩個地方會更好。' : score >= 55 ? '有個雛形了，照評分表再補幾項。' : '先放幾個圖形、打上標題，封面就會有重心。'; }
  function gCover(ctx) {
    var S = { d: CV.blank(), tab: 'shape', sel: -1, hist: [], over: false, review: false, typed: false };
    var api, root, stage, holder, dragH, tabsEl, edEl, undoBtn, grab = null, me = playerName(ctx);
    var forSong = ctx.arg && /^song\.\d+$/.test(String(ctx.arg.work || '')) ? String(ctx.arg.work) : '';
    S.d.by = me;
    if (forSong) { S.d['for'] = forSong; try { var w0 = W.NeonLib && W.NeonLib.works ? W.NeonLib.works.get(forSong) : null; if (w0 && w0.n) S.d.tx[0] = String(w0.n).slice(0, TLEN); } catch (e) {} }
    function judge() { return CV.judge(S.d, ctx.order); }
    function hud() { api.setHud('完成度 ' + judge().score + ' 分 · ' + THEMES[S.d.th].n + ' · 圖形 ' + S.d.L.length + '／' + LMAX); }
    function paint() {
      if (!holder) return; holder.innerHTML = CV.svg(S.d, 300, { sel: S.tab === 'shape' && !S.review && !S.over ? S.sel : null });
      if (!S.d.L.length && !S.d.tx[0] && !S.over) holder.appendChild(el('div', { class: 'nkda-cvh', 'data-k': 'empty', text: '空白的封面：從下面挑一個圖形放上來' }));
    }
    function push() { S.hist.push(JSON.stringify([S.d, S.sel])); if (S.hist.length > 40) S.hist.shift(); if (undoBtn) undoBtn.disabled = false; }
    function undo() { if (S.over || !S.hist.length) return; var x = JSON.parse(S.hist.pop()); S.d = CV.clean(x[0]); S.sel = x[1] < S.d.L.length ? x[1] : -1; undoBtn.disabled = !S.hist.length; api.beep('tap'); api.say('復原了上一步。'); render(); paint(); hud(); }
    function after(redo) { if (redo) render(); paint(); hud(); }
    function layerName(i) { return SHAPES[S.d.L[i][0]].n + '（第 ' + (i + 1) + ' 層，共 ' + S.d.L.length + ' 層）'; }
    function pickLayer(i, quiet) { S.sel = i; if (!quiet && i >= 0) api.say('選了' + layerName(i) + '。'); }
    function visibleCol(x, y, n) { var th = THEMES[S.d.th].c, base = CV.bgAt(S.d, x, y), order = n % 2 ? [2, 1, 4, 3, 5, 0] : [1, 2, 4, 3, 5, 0], k; for (k = 0; k < 6; k++) { if (contrast(rgb(th[order[k]]), base) >= 1.6) return order[k]; } return order[0]; }
    function addShape(i) {
      if (S.over) return; var n = S.d.L.length;
      if (n >= LMAX) { api.beep('bad'); api.say('最多放 ' + LMAX + ' 個圖形；先刪掉一個再加。', 'bad'); return; }
      push(); var p = SLOTS[n % SLOTS.length]; S.d.L.push([i, p[0], p[1], n === 0 ? 62 : 40, 0, visibleCol(p[0], p[1], n)]); pickLayer(n, true);
      api.beep('ok'); api.say('加了一個' + SHAPES[i].n + '：拖著移動，或用下面的按鈕調整。', 'ok'); after(true);
    }
    function tool(k) {
      if (S.over || S.sel < 0 || !S.d.L[S.sel]) return; var L = S.d.L, l = L[S.sel], n = L.length;
      if (k === 'next') { pickLayer((S.sel + 1) % n); api.beep('tap'); paint(); return; }
      push();
      if (k === 'small') l[3] = int(l[3] - 8, 12, 150); else if (k === 'big') l[3] = int(l[3] + 8, 12, 150); else if (k === 'turn') l[4] = (l[4] + 1) % 24;
      else if (k === 'up') { var j = (S.sel + 1) % n; L.splice(S.sel, 1); L.splice(j, 0, l); S.sel = j; api.say(j === 0 ? '移到最底下了。' : '往上疊了一層。'); }
      else if (k === 'del') { L.splice(S.sel, 1); S.sel = L.length ? Math.min(S.sel, L.length - 1) : -1; api.say('刪掉了；按「復原」可以拿回來。'); }
      api.beep('tick'); after(k === 'del');
    }
    function setCol(what, c) {
      if (S.over) return; push();
      if (what === 'c' && S.d.L[S.sel]) S.d.L[S.sel][5] = c; else if (what === 'c1') S.d.bg[1] = c; else if (what === 'c2') { S.d.bg[2] = c; if (!S.d.bg[0]) api.say('副色要選「直向、斜向、放射」才看得到。'); } else if (what === 'tc') S.d.tx[5] = c;
      api.beep('tap'); after(true);
    }
    function swatches(label, pre, cur, what) {
      var th = THEMES[S.d.th].c, kids = [el('span', { class: 'lb', text: label })];
      th.forEach(function (hex, i) { var b = el('button', { type: 'button', class: 'nkda-sw', 'data-k': pre + '.' + i, 'aria-label': label + '第 ' + (i + 1) + ' 色', 'aria-pressed': String(cur === i), style: { background: hex } }); b.addEventListener('click', function () { setCol(what, i); }); kids.push(b); });
      return el('div', { class: 'nkda-sws', role: 'group', 'aria-label': label }, kids);
    }
    function optRow(list, cur, pre, pick) { return list.map(function (n, i) { return btn(n, function () { pick(i); }, { k: pre + '.' + i, sm: true, pressed: cur === i }); }); }
    function renderBg() {
      edEl.appendChild(selRow('配色', 'theme', function () { var x = THEMES[S.d.th]; return [x.n, '圖形和字都會跟著換色', x.k]; }, function (d) { push(); S.d.th = (S.d.th + d + THEMES.length) % THEMES.length; api.beep('tap'); after(true); }));
      edEl.appendChild(el('div', { class: 'nkda-row', role: 'group', 'aria-label': '底色樣式' }, BGS.map(function (b, i) { return btn(b.n, function () { push(); S.d.bg[0] = i; api.beep('tap'); after(true); }, { k: 'bg.' + b.k, sm: true, pressed: S.d.bg[0] === i }); })));
      edEl.appendChild(swatches('主色', 'c1', S.d.bg[1], 'c1')); edEl.appendChild(swatches('副色', 'c2', S.d.bg[2], 'c2'));
    }
    function renderShape() {
      var full = S.d.L.length >= LMAX, grid = el('div', { class: 'nkda-shapes', role: 'group', 'aria-label': '加一個圖形' });
      SHAPES.forEach(function (sh, i) { var b = el('button', { type: 'button', class: 'nkda-shape', 'data-k': 'add.' + sh.k, 'aria-label': '加一個' + sh.n, html: CV.icon(sh.k, 24) }); b.appendChild(document.createTextNode(sh.n)); if (full) b.disabled = true; b.addEventListener('click', function () { if (!b.disabled) addShape(i); }); grid.appendChild(b); });
      edEl.appendChild(grid);
      if (S.sel >= 0 && S.d.L[S.sel]) {
        edEl.appendChild(el('div', { class: 'nkda-row', role: 'group', 'aria-label': '調整選中的圖形' }, [['small', '－小'], ['big', '＋大'], ['turn', '⟳ 轉'], ['up', '⬆ 上層'], ['next', '換選'], ['del', '🗑']].map(function (x) { return btn(x[1], function () { tool(x[0]); }, { k: 'tool.' + x[0], sm: true, label: { small: '縮小', big: '放大', turn: '轉 15 度', up: '往上疊一層', next: '改選下一個圖形', del: '刪掉這個圖形' }[x[0]] }); })));
        edEl.appendChild(swatches('顏色', 'c', S.d.L[S.sel][5], 'c'));
      } else edEl.appendChild(el('p', { class: 'nkda-note', 'data-k': 'hint', text: '還沒選圖形。點上面任何一個加進畫面，最多 ' + LMAX + ' 個；加了之後點它就能調大小、旋轉和顏色。' }));
    }
    function renderText() {
      var tx = S.d.tx, inp = el('input', { type: 'text', class: 'nkda-inp', 'data-k': 'title', maxlength: String(TLEN), placeholder: '專輯或歌曲的名字（最多 ' + TLEN + ' 個字）', 'aria-label': '標題', value: tx[0], style: { margin: '0' } });
      inp.addEventListener('focus', function () { S.typed = false; });
      inp.addEventListener('input', function () { if (S.over) return; if (!S.typed) { push(); S.typed = true; } S.d.tx[0] = String(inp.value).replace(/\s+/g, ' ').slice(0, TLEN); paint(); hud(); });
      var by = btn(S.d.by ? '署名 ✓' : '署名', function () { if (S.over || !me) return; push(); S.d.by = S.d.by ? '' : me; api.beep('tap'); after(true); }, { k: 'by', sm: true, pressed: !!S.d.by, dis: !me, label: '在標題下面放上你的名字' });
      by.style.flex = '0 0 76px';
      edEl.appendChild(el('div', { class: 'nkda-row' }, [inp, by]));
      edEl.appendChild(el('div', { class: 'nkda-row', role: 'group', 'aria-label': '字體和大小' }, optRow(FONTS.map(function (f) { return f.n; }), tx[1], 'font', function (i) { push(); S.d.tx[1] = i; api.beep('tap'); after(true); }).concat(optRow(TSIZEN, tx[2], 'size', function (i) { push(); S.d.tx[2] = i; api.beep('tap'); after(true); }))));
      edEl.appendChild(el('div', { class: 'nkda-row', role: 'group', 'aria-label': '位置' }, optRow(VPOS, tx[3], 'v', function (i) { push(); S.d.tx[3] = i; api.beep('tap'); after(true); }).concat(optRow(HPOS.map(function (n) { return '靠' + n; }), tx[4], 'h', function (i) { push(); S.d.tx[4] = i; api.beep('tap'); after(true); }))));
      edEl.appendChild(swatches('字色', 'tc', tx[5], 'tc'));
    }
    function renderReview() {
      var j = judge(), empty = !S.d.L.length && !S.d.tx[0].trim();
      edEl.appendChild(checkList(j.score, j.check.rows, null, j.match));
      if (empty) edEl.appendChild(el('p', { class: 'nkda-note', 'data-k': 'few', text: '畫面還是空的：至少放一個圖形或打上標題，才能存成作品。' }));
      edEl.appendChild(el('div', { class: 'nkda-row' }, [btn('‹ 再改一下', function () { setTab(S.tab); }, { k: 'edit' }), btn('存成作品 ✓', save, { k: 'save', pri: true, dis: empty })]));
    }
    function render() { edEl.textContent = ''; if (S.review) renderReview(); else if (S.tab === 'bg') renderBg(); else if (S.tab === 'text') renderText(); else renderShape(); }
    function setTab(t) { if (S.over) return; S.tab = t; S.review = false; tabsEl.set(t); api.say(CSAY[t]); render(); paint(); }
    function review() { if (S.over) return; S.review = true; api.beep('tap'); api.say('打勾的是做到的；其餘照提示改，或直接存。'); render(); paint(); try { edEl.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
    function result(d, q) {
      var j = CV.judge(d, ctx.order), c = CV.clean(d), title = c.tx[0].trim(), data = { t: 'cover', th: c.th, bg: c.bg, L: c.L, tx: c.tx, by: c.by, 'for': c['for'] }, th = THEMES[c.th];
      return { score: j.score, parts: j.parts, text: coverText(j.score), work: { kind: 'design', n: (title ? title + '・封面' : '專輯封面').slice(0, 24), data: data },
        coll: !q && j.craft >= 90 ? { id: 'daw.cover.' + th.k, n: th.n + '封面樣張', cat: '唱片', rare: '精緻', story: '用「' + th.n + '」配色做出 90 分以上的封面，印刷行多印的一張樣張。' } : null, out: { data: data, craft: j.craft, match: j.match ? j.match.ratio : null } };
    }
    function save() { if (S.over || (!S.d.L.length && !S.d.tx[0].trim())) return; S.over = true; paint(); api.done(result(S.d, false)); }
    return {
      S: S, R: R,
      mount: function (r, a) {
        root = r; api = a; css(); root.classList.add('nkda');
        var on = orderNote(ctx.order), sz = int(api.h - 322 - (on ? 46 : 0), 190, 300); if (on) root.appendChild(on);
        stage = K.stage(root, 300, 300, { k: 'cover', maxW: sz, maxH: sz }); stage.box.setAttribute('role', 'img'); stage.box.setAttribute('aria-label', '封面預覽');
        holder = el('div', { class: 'nkda-cv', 'data-k': 'art' }); stage.el.appendChild(holder);
        dragH = K.drag(stage.box, {
          start: function (p) { if (S.over) return false; var h = CV.hit(S.d, p.x, p.y); grab = { i: h, ox: 0, oy: 0, pushed: false }; if (h >= 0) { grab.ox = p.x - S.d.L[h][1]; grab.oy = p.y - S.d.L[h][2]; if (S.sel !== h || S.tab !== 'shape' || S.review) { pickLayer(h); if (S.tab !== 'shape' || S.review) { S.tab = 'shape'; S.review = false; tabsEl.set('shape'); } render(); } paint(); } },
          move: function (p) { if (!grab || grab.i < 0 || p.tap) return; var l = S.d.L[grab.i]; if (!l) return; if (!grab.pushed) { push(); grab.pushed = true; } l[1] = int(p.x - grab.ox, 0, 300); l[2] = int(p.y - grab.oy, 0, 300); paint(); },
          end: function (p) {
            var g0 = grab; grab = null; if (!g0 || S.over) return;
            if (g0.i < 0 && p.tap && S.tab === 'shape' && !S.review && S.d.L[S.sel]) { push(); S.d.L[S.sel][1] = int(p.x, 0, 300); S.d.L[S.sel][2] = int(p.y, 0, 300); api.beep('tick'); paint(); hud(); }
            else if (g0.pushed) { api.beep('tick'); hud(); }
          }
        }, { stage: stage });
        tabsEl = tabs(COVER_TABS, S.tab, setTab, 'tab'); root.appendChild(tabsEl);
        edEl = el('div', { class: 'nkda-ed', 'data-k': 'ed', style: { minHeight: '206px' } }); root.appendChild(edEl);
        undoBtn = btn('↶ 復原', undo, { k: 'undo', dis: true });
        root.appendChild(el('div', { class: 'nkda-row' }, [undoBtn, btn('檢查・完成', review, { k: 'check', pri: true })]));
        api.say(CSAY.shape); render(); paint(); hud();
      },
      keys: function (k) {
        var l = S.d.L[S.sel], dx = k === 'ArrowLeft' ? -6 : k === 'ArrowRight' ? 6 : 0, dy = k === 'ArrowUp' ? -6 : k === 'ArrowDown' ? 6 : 0;
        if (S.over || !l || S.tab !== 'shape' || (!dx && !dy)) return false; push(); l[1] = int(l[1] + dx, 0, 300); l[2] = int(l[2] + dy, 0, 300); paint(); hud();
      },
      quick: function (c, base) { var r = result(CV.auto(K.seq(c.seed + '.quick'), clamp(base / 100 + 0.1, 0, 1)), true); r.score = base; r.parts = null; r.text = '照習慣的版型很快排好一張，收進作品集了。'; return r; },
      auto: function (q) {
        if (S.over) return; var d = CV.auto(K.seq(ctx.seed + '.auto'), q, S.d.tx[0]), sp = ctx.order && ctx.order.spec;
        if (isObj(sp) && q >= 0.5) { THEMES.forEach(function (x, i) { if (x.k === sp.theme) d.th = i; }); BGS.forEach(function (x, i) { if (x.k === sp.bg) d.bg[0] = i; }); (Array.isArray(sp.shapes) ? sp.shapes : []).forEach(function (k, n) { SHAPES.forEach(function (x, i) { if (x.k === k && d.L[n]) d.L[n][0] = i; }); }); if (sp.title === false) d.tx[0] = ''; d.tx[5] = CV.bestText(d); }
        d.by = S.d.by; d['for'] = S.d['for']; S.d = d; S.over = true; paint();
        if (!d.L.length && !d.tx[0].trim()) api.done({ score: 0, text: '畫面還是空的，這次沒有留下作品。' }); else api.done(result(d, false));
      },
      destroy: function () { S.over = true; if (dragH) dragH.off(); if (stage) stage.off(); }
    };
  }

  // ===================== 登記 =====================
  function mixLv(ctx) { var s = Number(ctx && ctx.skill) || 1; return s >= 9 ? 3 : s >= 4 ? 2 : 1; }
  K.define('daw', {
    title: '音樂製作', kick: 'NEON STUDIO · 音樂製作', sub: '寫歌、混音、做封面', icon: '🎛️',
    modes: {
      song: { n: '作曲編曲', sub: '16 格 × 四軌的編曲器', icon: '🎹', min: 60, skill: 'music', work: 'song', gain: ['一首收進作品集的歌', '分數高心情也好'], tiers: [[80, { mood: 6 }], [50, { mood: 3 }]],
        how: ['先在「企劃」選曲風、調式、主音和速度。', '鼓、貝斯、和弦、主旋律各 16 格：點格子和下面的音把它填起來，按「播放」邊聽邊改。', '按「檢查・完成」看評分表（結構完整＋和聲規則），滿意就存成作品，之後可以重播。'], make: gSong },
      mix: { n: '混音', sub: '音量、聲像、等化調到目標', icon: '🎚️', min: 30, skill: 'music', levels: 3, levelNames: ['音量和聲像', '加高低等化', '全套等化'], lv: mixLv, gain: '混音成果（酬勞由委託的地方照分數發）',
        how: ['混音台上有四條通道：鼓、貝斯、和弦、主旋律。拖推桿調音量、拖旋鈕調聲像和等化（也可以點一下再按 －／＋）。', '目標：彩色的頻譜柱頂到白色虛線；聲像的實心圓推進同色的圓圈。', '調好按「交件」。越接近目標、越快完成，分數越高。'], make: gMix },
      cover: { n: '專輯封面', sub: '幾何圖層加標題字', icon: '💿', min: 30, skill: { music: 0.5, design: 0.5 }, work: 'design', gain: ['一張收進作品集的封面', '分數高心情也好'], tiers: [[80, { mood: 4 }], [50, { mood: 2 }]],
        how: ['「底色」選配色和漸層；「圖形」加圓、星星、月牙這些幾何圖層，拖著擺位置。', '「標題」打上專輯的名字，選字體、大小、位置和顏色。', '按「檢查・完成」看評分表（層次、標題、配色、構圖），滿意就存成作品。'], make: gCover }
    },
    R: R
  });

  // ===================== 給其他模組用的 =====================
  var SOLO = null;
  function stopPlay() { if (SOLO) SOLO.stop(); }
  // 重播一首歌：src＝作品 id（'song.3'）、data 字串或歌的物件；o＝{ loops 播幾輪（預設 2；0＝一直播到 stop）, onStep(格), onEnd(), mix（R.mix 的狀態；沒給就用這首歌記下來的混音） }
  // 回傳 { stop(), on() → 還在播嗎, song, info }；認不得這首歌回傳 null。一次只播一首（再叫一次會先停掉前一首）。
  function playAny(src, o) {
    var song = R.resolve(src); if (!song || typeof W.setInterval !== 'function') return null;
    o = o || {}; stopPlay();
    var rec = typeof src === 'string' ? mixOf(src) : null, mx = o.mix ? MX.clean(o.mix) : rec ? rec.mix : null, iv = null, h;
    var P = Player({ song: function () { return song; }, onStep: o.onStep, loops: o.loops == null ? 2 : Math.max(0, Math.round(o.loops)), mix: function () { return mx; }, onEnd: function () { h.stop(); if (typeof o.onEnd === 'function') { try { o.onEnd(); } catch (e) {} } } });
    h = { song: song, info: R.describe(song), on: function () { return P.on; }, stop: function () { if (iv != null) { W.clearInterval(iv); iv = null; } P.stop(); P.on = false; if (SOLO === h) SOLO = null; } };
    P.start(); iv = W.setInterval(function () { P.pump(); }, 30); SOLO = h;
    return h;
  }
  var G = NM.daw;
  if (G) {
    G.play = playAny; G.stop = stopPlay; G.mixOf = mixOf;
    G.audioState = function () { return { state: AU.ac ? String(AU.ac.state) : 'off', voices: AU.n, errors: AU.err }; };
    G.describe = function (src) { var s = R.resolve(src); return s ? R.describe(s) : null; };
    G.coverSVG = function (data, px) { return CV.svg(isObj(data) && isObj(data.data) ? data.data : data, px); };
    G.isCover = function (work) { return !!(work && work.kind === 'design' && isObj(work.data) && work.data.t === 'cover'); };
  }
})();
