/* 聊天室：語音條樣式（WARMTH OS · 聊天，os/voice-skin.js；在 chat-plus.js、chat-menu.js、chat-tidy.js 之後載入）
   語音訊息那一條可以換樣子：
   - 六款皮膚：薄霧玻璃、千禧銀、心動頻率、深夜電台、手帳錄音、純白聲息
   - 八種角色色系：溫柔、傲嬌、病嬌、三無、犬系、腹黑、電波、成熟（一個主色＋一種聲波＋一種跳動方式）
   - 自己調：主色、聲波樣式（圓柱／方柱／粒子／細線）、圓角、聲波高度、底色濃度；設定可以複製、貼上
   - 預設是「跟著聊天」＝照目前聊天排版的泡泡，不套皮膚
   存在哪：所有聊天＝這台裝置的 localStorage「warmth.voice.skin.v1」；只有這位＝這段對話的 settings.voiceSkin（null＝跟著所有聊天）。
   聲波：還沒播過的語音照字句畫（標點＝停頓）；雲端聲音播過一次後，照真的音檔音量重畫（存在 warmth.voice.peaks.v1，最多 80 則）。
         瀏覽器朗讀拿不到音檔，一直是照字句畫的。播放時已經播過的部分染上主色。
   入口：長按語音訊息 →「語音條樣式」；聊天設定 →「語音條」；快速美化（聊天室右上角魔杖）→ 氣泡 →「語音條」。對外：inst.__voiceSkin(who)、inst.__voiceSkinName(who)。
   需要 chat-plus.js 的 inst.__xpVoice（播放狀態與播放器）；沒有的話只是不會染進度。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || typeof W.adapt !== 'function' || window.__vkVoice) return;
  window.__vkVoice = true;

  var KEY = 'warmth.voice.skin.v1', PKEY = 'warmth.voice.peaks.v1', NP = 48;
  var LS = null;
  try { LS = window.localStorage; } catch (e) { LS = null; }
  function lsGet(k, d) { try { var v = JSON.parse(LS.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { LS.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }

  // ---------- 皮膚資料 ----------
  // n＝名字、l＝白天、dk＝夜色（沒寫 dk 就兩邊一樣）。bg 底、ink 字、pl 已播放的聲波、un 還沒播的、btn 播放鍵底、bi 播放鍵圖示、bd 邊、sh 影子
  var SKINS = [
    { id: 'default', n: '跟著聊天', s: '照目前排版的泡泡' },
    { id: 'mist', n: '薄霧玻璃', s: '磨砂、冰藍聲波', wave: 'round', r: 22, blur: 1,
      l: { bg: 'linear-gradient(135deg, rgba(236,244,254,.82), rgba(214,228,248,.66))', ink: '#3A5682', pl: '#4F7FC4', un: 'rgba(79,127,196,.34)', btn: 'rgba(79,127,196,.16)', bi: '#3C68A8', bd: '1px solid rgba(255,255,255,.75)', sh: '0 8px 22px -14px rgba(60,104,168,.55), inset 0 1px 0 rgba(255,255,255,.85)' },
      dk: { bg: 'linear-gradient(135deg, rgba(174,200,245,.17), rgba(140,170,225,.09))', ink: '#DCE8FB', pl: '#AEC8F5', un: 'rgba(174,200,245,.3)', btn: 'rgba(174,200,245,.16)', bi: '#CFE0FA', bd: '1px solid rgba(190,215,255,.22)', sh: '0 10px 26px -16px rgba(0,0,0,.7), inset 0 1px 0 rgba(255,255,255,.1)' } },
    { id: 'silver', n: '千禧銀', s: '金屬銀、方柱頻譜', wave: 'square', r: 12,
      l: { bg: 'linear-gradient(180deg, #ECEFF4 0%, #CFD4DE 48%, #DBDFE7 52%, #C4CAD5 100%)', ink: '#3A4252', pl: '#2F3746', un: 'rgba(58,66,82,.32)', btn: 'linear-gradient(180deg, #F8F9FB, #BAC1CD)', bi: '#2F3746', bd: '1px solid rgba(255,255,255,.8)', sh: '0 6px 16px -10px rgba(30,40,60,.6), inset 0 -1px 0 rgba(90,100,120,.35)' },
      dk: { bg: 'linear-gradient(180deg, #5C6373 0%, #3C4250 48%, #484E5C 52%, #30353F 100%)', ink: '#E6EAF2', pl: '#F4F6FA', un: 'rgba(230,234,242,.3)', btn: 'linear-gradient(180deg, #8C94A5, #4B5261)', bi: '#FFFFFF', bd: '1px solid rgba(255,255,255,.18)', sh: '0 8px 20px -12px rgba(0,0,0,.8), inset 0 -1px 0 rgba(0,0,0,.4)' } },
    { id: 'heart', n: '心動頻率', s: '淡粉、柔和聲波', wave: 'round', r: 24, anim: 'pulse',
      l: { bg: 'linear-gradient(135deg, #FDE9F0, #F8D5E1)', ink: '#9A4667', pl: '#D4567F', un: 'rgba(212,86,127,.3)', btn: 'rgba(212,86,127,.15)', bi: '#C2456F', bd: '1px solid rgba(255,255,255,.7)', sh: '0 8px 20px -14px rgba(212,86,127,.6)' },
      dk: { bg: 'linear-gradient(135deg, rgba(240,150,185,.24), rgba(210,110,150,.14))', ink: '#FAD3E1', pl: '#F48FB1', un: 'rgba(244,143,177,.32)', btn: 'rgba(244,143,177,.18)', bi: '#FFC2D6', bd: '1px solid rgba(244,143,177,.26)', sh: '0 10px 24px -16px rgba(0,0,0,.7)' } },
    { id: 'fm', n: '深夜電台', s: '深色底、紫色螢光', wave: 'round', r: 20, glow: 1,
      l: { bg: 'linear-gradient(135deg, #24203F, #171530)', ink: '#D9D2FF', pl: '#A58BFF', un: 'rgba(165,139,255,.3)', btn: 'rgba(165,139,255,.2)', bi: '#CFC2FF', bd: '1px solid rgba(165,139,255,.24)', sh: '0 10px 26px -14px rgba(120,90,255,.8)' } },
    { id: 'diary', n: '手帳錄音', s: '奶油紙、手繪線條', wave: 'round', r: 14, hand: 1,
      l: { bg: 'repeating-linear-gradient(0deg, transparent 0 11px, rgba(150,110,70,.09) 11px 12px), #F4EADB', ink: '#7A5A3C', pl: '#9B6B3F', un: 'rgba(155,107,63,.34)', btn: 'rgba(155,107,63,.14)', bi: '#8A5E36', bd: '1px dashed rgba(155,107,63,.45)', sh: '0 6px 14px -10px rgba(110,80,50,.5)' },
      dk: { bg: 'repeating-linear-gradient(0deg, transparent 0 11px, rgba(235,215,185,.07) 11px 12px), #3A3027', ink: '#EBD9C0', pl: '#D9B48A', un: 'rgba(217,180,138,.32)', btn: 'rgba(217,180,138,.16)', bi: '#EBD0AA', bd: '1px dashed rgba(217,180,138,.4)', sh: '0 8px 18px -12px rgba(0,0,0,.7)' } },
    { id: 'pure', n: '純白聲息', s: '留白、細線聲波', wave: 'line', r: 24,
      l: { bg: '#FFFFFF', ink: '#2A2D34', pl: '#2A2D34', un: 'rgba(42,45,52,.24)', btn: 'rgba(42,45,52,.07)', bi: '#2A2D34', bd: '1px solid rgba(0,0,0,.06)', sh: '0 6px 18px -12px rgba(0,0,0,.35)' },
      dk: { bg: '#ECEEF2', ink: '#2A2D34', pl: '#2A2D34', un: 'rgba(42,45,52,.26)', btn: 'rgba(42,45,52,.08)', bi: '#2A2D34', bd: '1px solid rgba(255,255,255,.5)', sh: '0 8px 20px -12px rgba(0,0,0,.7)' } }
  ];
  // 角色色系：一個主色、一種聲波、一種跳動方式（dark＝白天也用深色底）
  var TONES = [
    { id: 't-soft', n: '溫柔', c: '#5FB592', wave: 'round', anim: 'calm', alpha: 16 },
    { id: 't-tsun', n: '傲嬌', c: '#EE8E66', wave: 'round', anim: 'bounce', alpha: 18 },
    { id: 't-yan', n: '病嬌', c: '#C04573', wave: 'line', anim: 'pulse', alpha: 26, dark: 1 },
    { id: 't-kuu', n: '三無', c: '#8198B6', wave: 'line', anim: 'flat', alpha: 10 },
    { id: 't-dog', n: '犬系', c: '#DDA02C', wave: 'round', anim: 'bounce', alpha: 20 },
    { id: 't-dark', n: '腹黑', c: '#8E74D6', wave: 'round', anim: 'calm', alpha: 24, dark: 1 },
    { id: 't-wave', n: '電波', c: '#35C6CF', c2: '#9A7BFF', wave: 'square', anim: 'bounce', alpha: 16, dark: 1 },
    { id: 't-mature', n: '成熟', c: '#9C8470', wave: 'round', anim: 'calm', alpha: 16 }
  ];
  var COLORS = ['#7FA6E8', '#E08FB3', '#9B8AD9', '#7DB9A0', '#DDB16E', '#8E97A8', '#B4476E'];
  var WAVES = [['round', '圓柱'], ['square', '方柱'], ['dot', '粒子'], ['line', '細線']];
  var STEP = { round: 4, square: 4, dot: 5, line: 3.5 };
  var CUSTOM0 = { c: COLORS[0], wave: 'round', r: 20, amp: 24, alpha: 18 };
  function byId(id) { for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return SKINS[i]; for (var j = 0; j < TONES.length; j++) if (TONES[j].id === id) return TONES[j]; return null; }

  // ---------- 顏色 ----------
  function rgb(hex) { var h = String(hex || '').replace('#', ''); if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; var n = parseInt(h, 16); return isNaN(n) || h.length !== 6 ? [127, 166, 232] : [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mix(a, b, t) { return [0, 1, 2].map(function (i) { return Math.round(a[i] + (b[i] - a[i]) * t); }); }
  function css(c, a) { return a == null ? 'rgb(' + c.join(',') + ')' : 'rgba(' + c.join(',') + ',' + a + ')'; }
  function lum(c) { var f = c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  // 一個主色算出整條的配色：底＝主色照濃度疊在白（或深色）上；字與聲波挑看得清楚的
  function gen(o, night) {
    var c = rgb(o.c), dark = !!(o.dark || night), base = dark ? [24, 27, 42] : [255, 255, 255], a = Math.max(0, Math.min(100, +o.alpha || 0)) / 100;
    var eff = mix(base, c, a), light = lum(eff) > 0.42;
    var ink = light ? mix(c, [22, 26, 40], 0.72) : mix(c, [255, 255, 255], 0.86);
    var pl = contrast(c, eff) >= 2.1 ? c : ink;
    if (o.c2 && contrast(rgb(o.c2), eff) >= 2.1) pl = rgb(o.c2);
    return { bg: css(eff, 0.94), ink: css(ink), pl: css(pl), un: css(contrast(c, eff) >= 1.5 ? c : ink, 0.36), btn: css(pl, 0.18), bi: css(pl),
      bd: '1px solid ' + css(light ? [255, 255, 255] : c, light ? 0.7 : 0.22), sh: '0 8px 20px -14px ' + css(mix(c, [0, 0, 0], dark ? 0.6 : 0.25), dark ? 0.9 : 0.6) };
  }
  // 設定 → 可以直接畫的樣式（on＝有沒有套皮膚）
  function resolve(cfg, night) {
    var id = cfg && cfg.id || 'default';
    if (id === 'default') return { on: false, id: id };
    if (id === 'custom') {
      var u = Object.assign({}, CUSTOM0, cfg.custom || {});
      return Object.assign({ on: true, id: id, wave: STEP[u.wave] ? u.wave : 'round', r: Math.max(0, Math.min(28, +u.r || 0)), amp: Math.max(12, Math.min(30, +u.amp || 24)), anim: '', blur: 1 }, gen(u, night));
    }
    var s = byId(id);
    if (!s) return { on: false, id: 'default' };
    if (s.c) return Object.assign({ on: true, id: id, wave: s.wave, r: 20, amp: 24, anim: s.anim || '', blur: 1 }, gen(s, night));
    return Object.assign({ on: true, id: id, wave: s.wave, r: s.r, amp: 24, anim: s.anim || '', blur: !!s.blur, glow: !!s.glow, hand: !!s.hand }, night && s.dk ? s.dk : s.l);
  }
  function varsOf(R) {
    return '--vk-bg:' + R.bg + ';--vk-ink:' + R.ink + ';--vk-pl:' + R.pl + ';--vk-un:' + R.un + ';--vk-btn:' + R.btn + ';--vk-bi:' + R.bi + ';--vk-bd:' + R.bd + ';--vk-sh:' + R.sh + ';--vk-r:' + R.r + 'px';
  }
  function clsOf(R) { return 'vk-on vk-w-' + R.wave + (R.anim ? ' vk-a-' + R.anim : '') + (R.blur ? ' vk-blur' : '') + (R.glow ? ' vk-glow' : '') + (R.hand ? ' vk-hand' : '') + ' vk-s-' + R.id; }
  function isNight() { return document.documentElement.classList.contains('wk-night'); }

  // ---------- 聲波 ----------
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var a = seed >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // 照字句畫：一個字一拍，標點是停頓，句子開頭大聲一點、句尾收小
  function textPeaks(text, seed) {
    var cs = Array.from(String(text || '').replace(/\s+/g, '')), r = rng(seed), env = [];
    if (!cs.length) cs = Array.from('……………………');
    var pos = 0, ph = r() * 6.28, fq = 0.55 + r() * 0.5, breath = 4 + Math.floor(r() * 4);
    cs.forEach(function (ch, i) {
      if (/[，。！？、；：,.!?;:…—~～\-]/.test(ch)) { env.push(0.04 + r() * 0.06); pos = 0; breath = 4 + Math.floor(r() * 4); return; }
      var tone = 0.62 + 0.38 * Math.sin(ph + i * fq);                       // 語調的起伏
      var v = (0.3 + r() * 0.7) * tone + (pos === 0 ? 0.16 : 0) - Math.min(0.18, pos * 0.02);
      if (pos && pos % breath === 0) v *= 0.4;                              // 沒有標點也會換氣
      env.push(Math.max(0.1, Math.min(1, v))); pos++;
    });
    var e = env.length; if (e > 3) { env[e - 1] *= 0.6; env[e - 2] *= 0.8; }   // 句尾收小
    return resample(env, NP);
  }
  function resample(src, n) {
    var out = [], L = src.length;
    for (var i = 0; i < n; i++) {
      var a = i * L / n, b = Math.max(a + 1, (i + 1) * L / n), mx = 0, sum = 0, k = 0;
      for (var j = Math.floor(a); j < Math.min(L, Math.ceil(b)); j++) { mx = Math.max(mx, src[j]); sum += src[j]; k++; }
      out.push(k ? (k > 1 ? mx * 0.5 + (sum / k) * 0.5 : mx) : src[Math.min(L - 1, Math.floor(a))]);
    }
    return out;
  }
  var peaks = lsGet(PKEY, {}), peakOrder = Object.keys(peaks);
  function keyOf(m) { return String((m && (m.sid || m.id)) || ''); }
  function peaksOf(m) {
    var k = keyOf(m), hex = peaks[k];
    if (hex && hex.length === NP) return { real: true, v: hex.split('').map(function (c) { return parseInt(c, 16) / 15; }) };
    var t = m.voice && (m.voice.tx || m.voice.raw) || m.text || '';
    return { real: false, v: textPeaks(t, hash(k + '|' + t)) };
  }
  // 真的音檔 → 48 格音量（每格取 RMS，除以最大值）
  function fromSamples(ch, n) {
    var out = [], step = Math.max(1, Math.floor(ch.length / n)), mx = 0;
    for (var i = 0; i < n; i++) {
      var s = 0, a = i * step, b = Math.min(ch.length, a + step), hop = Math.max(1, Math.floor((b - a) / 400)), k = 0;
      for (var j = a; j < b; j += hop) { s += ch[j] * ch[j]; k++; }
      var v = k ? Math.sqrt(s / k) : 0; out.push(v); if (v > mx) mx = v;
    }
    return mx > 0.0005 ? out.map(function (v) { return Math.pow(v / mx, 0.8); }) : null;
  }
  function decode(blob) {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || !blob || !blob.arrayBuffer) return Promise.resolve(null);
    return blob.arrayBuffer().then(function (buf) {
      var ac = new AC();
      return new Promise(function (ok) {
        var done = function (v) { try { ac.close(); } catch (e) { /* 略過 */ } ok(v); };
        try {
          var p = ac.decodeAudioData(buf, function (ab) { done(fromSamples(ab.getChannelData(0), NP)); }, function () { done(null); });
          if (p && p.catch) p.catch(function () { done(null); });
        } catch (e) { done(null); }
      });
    }).catch(function () { return null; });
  }
  function savePeaks(m, v) {
    var k = keyOf(m);
    if (!k || !v) return false;
    if (!peaks[k]) peakOrder.push(k);
    peaks[k] = v.map(function (x) { return Math.max(1, Math.min(15, Math.round(x * 15))).toString(16); }).join('');
    while (peakOrder.length > 80) delete peaks[peakOrder.shift()];
    lsSet(PKEY, peaks);
    return true;
  }
  // 一條語音要畫幾根、每根多高（w＝語音條寬度）
  function widthFor(dur) { return Math.round(Math.min(252, 168 + dur * 4)); }
  function barsFor(m, R, w) {
    var step = STEP[R.wave] || 5, room = Math.max(40, w - 100), n = Math.max(12, Math.min(64, Math.floor(room / step)));
    var P = peaksOf(m), v = resample(P.v, n), amp = R.amp || 24, min = R.wave === 'dot' ? 5 : 4;
    return v.map(function (p, i) {
      var h = Math.max(min, Math.round(min + p * (amp - min)));
      if (R.wave === 'dot') h = Math.max(5, Math.round(h / 5) * 5);
      return { h: h, x: Math.round(i * step * 10) / 10 };
    });
  }

  // ---------- 存取 ----------
  function globalCfg() { var g = lsGet(KEY, null); return g && typeof g === 'object' && g.id ? g : { id: 'default' }; }
  function clean(cfg) {
    if (!cfg || !cfg.id || (cfg.id !== 'custom' && !byId(cfg.id))) return { id: 'default' };
    if (cfg.id !== 'custom') return { id: cfg.id };
    var u = Object.assign({}, CUSTOM0, cfg.custom || {});
    return { id: 'custom', custom: { c: /^#[0-9a-f]{6}$/i.test(u.c) ? u.c : CUSTOM0.c, wave: STEP[u.wave] ? u.wave : 'round', r: Math.max(0, Math.min(28, Math.round(+u.r || 0))), amp: Math.max(12, Math.min(30, Math.round(+u.amp || 24))), alpha: Math.max(0, Math.min(100, Math.round(+u.alpha || 0))) } };
  }
  function nameOfCfg(cfg) { if (!cfg || cfg.id === 'custom') return cfg ? '自己調的' : '跟著聊天'; var s = byId(cfg.id); return s ? s.n + (s.c ? '系' : '') : '跟著聊天'; }
  window.WarmthVoiceSkin = { skins: SKINS, tones: TONES, resolve: resolve, textPeaks: textPeaks, fromSamples: fromSamples, global: globalCfg };

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__vk) return;
    var root = W.root();
    if (!root) return;
    inst.__vk = true;

    function X() { return inst.__xmApi || null; }
    function live() { return inst.__live || null; }
    function chOf(who) { var L = live(); return L && L.charOf ? L.charOf[who] || null : null; }
    function convOf(who) { var L = live(); return L && L.convOf ? L.convOf[who] || null : null; }
    function nameOf(who) { var c = chOf(who); return (c && c.name) || 'TA'; }
    function thread(who) { return (inst.state.threads && inst.state.threads[who]) || []; }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }
    function refresh() { try { inst.setState({}); } catch (e) { /* 略過 */ } }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

    function convCfg(who) { var c = convOf(who), v = c && c.settings && c.settings.voiceSkin; return v && typeof v === 'object' && v.id ? v : null; }
    function cfgFor(who) { return clean(convCfg(who) || globalCfg()); }
    inst.__voiceSkinName = function (who) { var own = convCfg(who); return nameOfCfg(clean(own || globalCfg())) + (own ? '（只有這位）' : ''); };

    // 目前這段聊天用的樣式寫成一條規則（顏色都是變數；規則本身在 voice-skin.css）
    var liveCss = document.createElement('style'), liveKey = '';
    liveCss.id = 'vk-live'; document.head.appendChild(liveCss);
    function sync(R) {
      var k = R.on ? varsOf(R) : '';
      if (k === liveKey) return;
      liveKey = k;
      liveCss.textContent = k ? '.xp-voice.vk-on, .xp-voice.vk-on ~ .xp-vdot { ' + k + ' }' : '';
    }

    // ---------- 畫面欄位 ----------
    var orig = inst.renderVals;
    inst.renderVals = function () {
      var v = orig.apply(this, arguments);
      try {
        var who = inst.state && inst.state.who, list = thread(who), R = resolve(cfgFor(who), isNight());
        sync(R);
        if (v && Array.isArray(v.msgs)) v.msgs.forEach(function (vm, i) {
          var m = list[i];
          if (!vm || !vm.xVoice) return;
          vm.vkOn = false;
          if (!R.on || !m || !m.voice) return;
          var w = widthFor(+vm.xVoiceDur || 1);
          vm.vkOn = true; vm.xVoiceW = w; vm.vkBars = barsFor(m, R, w);
          vm.xVoiceCls = (vm.xVoiceCls || '') + ' ' + clsOf(R);
        });
      } catch (e) { console.warn('[voice-skin]', e); }
      return v;
    };

    // ---------- 播放進度：已經播過的部分染色（直接寫在那一條上，不重畫整頁） ----------
    var raf = 0, t0 = 0, lastId = null;
    function writeProgress(bar, px) {
      var value = Math.round(px * 10) / 10 + 'px';
      if (bar.style.getPropertyValue('--vk-px') !== value) bar.style.setProperty('--vk-px', value);
    }
    // Share this single playback clock with the compact default voice button.
    // Sample the stored RMS envelope at the playhead. Do not reroute audio,
    // request the microphone, or decode again on a frame.
    var lastFrame = 0, compact = null, sampleKey = '', lastPeak = '';
    function detachMeter(){
      if (!compact) return;
      compact.classList.remove('wm-meter');
      for (const name of ['played','left','mid','right']) compact.style.removeProperty('--wm-'+name);
      compact=null;
      lastPeak='';
    }
    function paintMeter(button,f,audio) {
      if (button!==compact) { detachMeter(); compact=button; }
      f=Math.max(0,Math.min(1,f));
      const pct=f.toFixed(4);
      if (button.style.getPropertyValue('--wm-played')!==pct) button.style.setProperty('--wm-played',pct);
      const hex=audio && peaks[sampleKey];
      if (!hex || hex.length!==NP || window.WarmthMotion?.still() || window.WarmthFluid?.policy.light) {
        button.classList.remove('wm-meter');
        lastPeak='';
        return;
      }
      const i=Math.min(NP-1,Math.floor(f*NP));
      const slice=(hex[i-1]||hex[i])+hex[i]+(hex[i+1]||hex[i]);
      if (slice===lastPeak && button.classList.contains('wm-meter') && button.style.getPropertyValue('--wm-mid')) return;
      lastPeak=slice;
      button.classList.add('wm-meter');
      ['left','mid','right'].forEach((name,j)=>{
        const height=.16+.84*parseInt(slice[j],16)/15;
        button.style.setProperty('--wm-'+name,height.toFixed(3));
      });
    }
    function tick(now) {
      if (now - lastFrame < 40) { raf = requestAnimationFrame(tick); return; }
      lastFrame = now;
      raf = 0;
      var P = inst.__xpVoice, st = P && P.state ? P.state() : null;
      if (!st || !st.id || (st.st !== 'play' && st.st !== 'pause')) { clearProg(); lastId = null; return; }
      if (st.id !== lastId) {
        lastId = st.id; t0 = Date.now();
        sampleKey=keyOf(thread(inst.state.who).find(m=>m.id===st.id));
      }
      const b=root.querySelector('.xp-voice[data-xmid]:is(.xp-play,.xp-pause)');
      if (compact && (b!==compact || b.classList.contains('vk-on'))) detachMeter();
      if (b && !(drag && drag.on)) {
        var a = P.audio ? P.audio() : null, f = 0, wv = b.querySelector('.vk-wave');
        if (a && st.mode === 'audio' && isFinite(a.duration) && a.duration > 0.2) {
          f = a.currentTime / a.duration;
        } else {
          // 串流的總長尚未確定，用已播放時間估算；只有裝置朗讀需要用時鐘。
          var d = parseFloat((b.querySelector('.xp-vd') || {}).textContent) || 3;
          var elapsed = a && st.mode === 'audio' ? a.currentTime : (Date.now() - t0) / 1000 * (P.rate ? P.rate() : 1);
          f = Math.min(0.98, elapsed / d);
        }
        if (wv) writeProgress(b, f * wv.offsetWidth);
        else if (b.dataset.xmid===String(st.id)) paintMeter(b,f,st.mode==='audio');
      }
      if (st.st === 'play') raf = requestAnimationFrame(tick);
    }
    function clearProg() { detachMeter(); Array.prototype.forEach.call(root.querySelectorAll('.xp-voice'), function (el) { if (el.style.getPropertyValue('--vk-px')) el.style.removeProperty('--vk-px'); }); }
    function kick() { if (!raf) raf = requestAnimationFrame(tick); }
    // 拖聲波：跳到那個位置（只有雲端聲音有音檔可以跳）。橫向拖超過 8px 才算，不會跟點一下、長按打架
    var drag = null;
    function seekTo(e) {
      var r = drag.box, f = Math.max(0, Math.min(0.995, (e.clientX - r.left) / Math.max(1, r.width)));
      writeProgress(drag.bar, f * drag.width); drag.f = f;
    }
    root.addEventListener('pointerdown', function (e) {
      var wv = e.target.closest && e.target.closest('.xp-voice.vk-on .vk-wave'), P = inst.__xpVoice, st = P && P.state ? P.state() : null, a = P && P.audio ? P.audio() : null;
      if (!wv || !st || !st.id || st.mode !== 'audio' || !a || !isFinite(a.duration) || !(a.duration > 0.2)) return;
      var bar = wv.closest('.xp-voice');
      if (String(bar.getAttribute('data-xmid')) !== String(st.id)) return;
      if ((drag && drag.id!==e.pointerId) || (e.pointerType && !e.isPrimary) || e.button>0 ||
          window.WarmthMotion?.config.gestures===false) return;
      drag = { wv: wv, bar: bar, x: e.clientX, y:e.clientY, on: false, a: a, f: 0, id:e.pointerId,
        state:st,box:wv.getBoundingClientRect(),width:wv.offsetWidth };
    });
    root.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId!==drag.id) return;
      if (!drag.on && Math.abs(e.clientY-drag.y)>Math.max(8,Math.abs(e.clientX-drag.x))) { drag=null; return; }
      if (!drag.on && Math.abs(e.clientX - drag.x) > 8) {
        drag.on = true;
        drag.bar.classList.add('vk-seek');
        try { drag.wv.setPointerCapture(e.pointerId); } catch {}
      }
      if (drag.on) seekTo(e);
    });
    function dragEnd(e) {
      if (!drag || e.pointerId!==drag.id || (e.type==='lostpointercapture' && e.target!==drag.wv)) return;
      var d = drag; drag = null;
      if (!d.on) return;
      d.bar.classList.remove('vk-seek');
      if (e.type!=='pointerup' || d.state!==inst.__xpVoice.state() || !d.bar.isConnected) { kick();return; }
      try { d.a.currentTime = d.f * d.a.duration; } catch (er) { /* 略過 */ }
      // 放開會多一次 click（暫停／播放）：吞掉這一次
      var eat = function (ev) { ev.stopPropagation(); ev.preventDefault(); root.removeEventListener('click', eat, true); };
      root.addEventListener('click', eat, true); setTimeout(function () { root.removeEventListener('click', eat, true); }, 400);
      kick();
    }
    for (const name of ['pointerup','pointercancel','lostpointercapture']) document.addEventListener(name,dragEnd,true);
    document.addEventListener('wos:hidden',()=>{
      drag?.bar.classList.remove('vk-seek');
      drag=null;
      if (raf) cancelAnimationFrame(raf);
      raf=0;lastId=null;clearProg();
    });
    var rv2 = inst.renderVals;
    inst.renderVals = function () { var v = rv2.apply(this, arguments); var P = inst.__xpVoice, st = P && P.state ? P.state() : null; if (st && st.id || lastId!=null) kick(); return v; };

    // 雲端聲音的音檔拿到了：照真的音量重畫這一則的聲波
    inst.__vkBlob = function (m, blob) {
      if (!m || peaks[keyOf(m)]) return Promise.resolve(false);
      return decode(blob).then(function (v) { if (!v || !savePeaks(m, v)) return false; refresh(); return true; });
    };

    // ---------- 選樣式 ----------
    function demoBar(R, cls, peaksV, w) {
      if (!R.on) return '<span class="vk-demo vk-demo-def ' + (cls || '') + '"><i class="vk-defic" aria-hidden="true"><b></b><b></b><b></b></i><span class="xp-vd">8″</span></span>';
      var bars = barsFor({ id: 'demo', voice: { tx: peaksV } }, R, w);
      return '<span class="xp-voice vk-demo ' + clsOf(R) + ' ' + (cls || '') + '" style="' + varsOf(R) + ';width:' + w + 'px">' +
        W.ui.voiceBar(bars) +
        '<i class="vk-deco" aria-hidden="true"></i><span class="xp-vd">' + (cls === 'vk-big' ? '0:08' : '8″') + '</span></span>';
    }
    var DEMO_TX = '今天有點想你，晚點打給你好不好？先去吃飯。';
    function openPicker(who) {
      var x = X();
      if (!x) return;
      var conv = convOf(who), nm = nameOf(who), own = convCfg(who);
      var scope = own ? 'conv' : 'all', draft = clean(own || globalCfg()), night = isNight(), demoT = 0, busy = false;
      if (!conv) scope = 'all';
      function custom() { if (draft.id !== 'custom') { var R = resolve(draft, night), s = byId(draft.id) || {}; draft = { id: 'custom', custom: { c: s.c || (R.on ? CUSTOM0.c : CUSTOM0.c), wave: R.wave || 'round', r: R.on ? R.r : 20, amp: R.amp || 24, alpha: s.alpha != null ? s.alpha : 18 } }; } return draft.custom; }
      function paint() {
        var R = resolve(draft, night), u = Object.assign({}, CUSTOM0, draft.custom || {}), isC = draft.id === 'custom';
        return '<div class="xm-peek"><b>語音條樣式</b></div>' +
          '<div class="vk-stage' + (night ? ' vk-night' : '') + '"><button type="button" class="vk-try" data-xm="try" aria-label="預覽：' + esc(nameOfCfg(draft)) + '，點一下看播放的樣子">' + demoBar(R, 'vk-big', DEMO_TX, 236) + '</button><small>' + esc(nameOfCfg(draft)) + (R.on ? ' · 點一下看播放的樣子' : ' · 不套樣式') + '</small></div>' +
          (conv ? '<div class="vk-seg" role="group" aria-label="套用到哪裡"><button type="button" data-xm="scope" data-v="all" aria-pressed="' + (scope === 'all') + '">所有聊天</button><button type="button" data-xm="scope" data-v="conv" aria-pressed="' + (scope === 'conv') + '">只有 ' + esc(nm) + '</button></div>' : '') +
          '<div class="xm-sec">皮膚</div>' +
          '<button type="button" class="vk-card vk-def" data-xm="skin" data-v="default" aria-pressed="' + (draft.id === 'default') + '"><i class="vk-defic" aria-hidden="true"><b></b><b></b><b></b></i><b>' + SKINS[0].n + '</b><small>' + SKINS[0].s + '，不另外套樣式</small></button>' +
          '<div class="vk-grid">' + SKINS.slice(1).map(function (s) {
            return '<button type="button" class="vk-card" data-xm="skin" data-v="' + s.id + '" aria-pressed="' + (draft.id === s.id) + '">' + demoBar(resolve({ id: s.id }, night), 'vk-mini', DEMO_TX, 128) + '<b>' + s.n + '</b><small>' + s.s + '</small></button>';
          }).join('') + '</div>' +
          '<div class="xm-sec">角色色系<em>照 TA 的個性挑一個</em></div><div class="vk-tones">' + TONES.map(function (t) {
            return '<button type="button" class="vk-tone" data-xm="skin" data-v="' + t.id + '" aria-pressed="' + (draft.id === t.id) + '"><i style="background:' + t.c + '"></i>' + t.n + '</button>';
          }).join('') + '</div>' +
          '<div class="xm-sec">自己調<em>' + (isC ? '正在用自己調的' : '動任何一項就換成自己調的') + '</em></div>' +
          '<div class="vk-dots" role="group" aria-label="主色">' + COLORS.map(function (c) { return '<button type="button" class="vk-dot" data-xm="color" data-v="' + c + '" aria-pressed="' + (isC && u.c.toLowerCase() === c.toLowerCase()) + '" aria-label="主色 ' + c + '" style="background:' + c + '"></button>'; }).join('') +
            '<label class="vk-dot vk-pick" aria-label="自己選一個顏色"><input type="color" data-in="color" value="' + esc(u.c) + '"></label></div>' +
          '<div class="xm-chips vk-waves" role="group" aria-label="聲波樣式">' + WAVES.map(function (wv) { return '<button type="button" class="xm-chip" data-xm="wave" data-v="' + wv[0] + '" aria-pressed="' + (isC && u.wave === wv[0]) + '">' + wv[1] + '</button>'; }).join('') + '</div>' +
          slider('r', '圓角', u.r, 0, 28, 'px') + slider('amp', '聲波高度', u.amp, 12, 30, 'px') + slider('alpha', '底色濃度', u.alpha, 0, 100, '%') +
          '<div class="xm-row vk-io"><button type="button" class="xm-btn" data-xm="copy">複製設定</button><button type="button" class="xm-btn" data-xm="paste">貼上設定</button></div>' +
          '<div class="vk-paste" hidden><textarea class="xm-ta" rows="3" data-in="json" aria-label="把別人給你的語音條設定貼在這裡" placeholder="把設定貼在這裡"></textarea><div class="xm-row"><button type="button" class="xm-btn" data-xm="paste-ok">用這個設定</button></div></div>' +
          '<p class="xm-note">還沒播過的語音照字句畫聲波；雲端聲音播過一次後，會換成真的音量起伏。</p>' +
          '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close">取消</button><button type="button" class="xm-btn p" data-xm="ok">套用</button></div>';
      }
      function slider(k, label, val, min, max, unit) {
        return '<label class="vk-sl"><span>' + label + '<em data-out="' + k + '">' + val + unit + '</em></span><input type="range" data-in="' + k + '" min="' + min + '" max="' + max + '" step="1" value="' + val + '" aria-label="' + label + '"></label>';
      }
      var el = x.openSheet(paint(), '語音條樣式', function (k, b) {
        var v = b.getAttribute('data-v');
        if (k === 'skin') { draft = { id: v }; redraw(); }
        else if (k === 'scope') { scope = v; if (v === 'conv' && !own) { /* 沿用目前看到的 */ } redraw(); }
        else if (k === 'color') { custom().c = v; redraw(); }
        else if (k === 'wave') { custom().wave = v; redraw(); }
        else if (k === 'try') play();
        else if (k === 'copy') { x.copyText(JSON.stringify({ warmthVoiceSkin: 1, skin: clean(draft) })); flash('設定複製好了，可以貼給別人'); }
        else if (k === 'paste') { var box = el.querySelector('.vk-paste'); box.hidden = !box.hidden; if (!box.hidden) { var ta = box.querySelector('textarea'); ta.focus(); try { if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(function (t) { if (t && /warmthVoiceSkin/.test(t) && !ta.value) ta.value = t; }, function () { /* 不給讀就自己貼 */ }); } catch (e) { /* 略過 */ } } }
        else if (k === 'paste-ok') {
          var raw = el.querySelector('[data-in="json"]').value.trim(), got = null;
          try { var j = JSON.parse(raw); got = j && j.warmthVoiceSkin && j.skin ? clean(j.skin) : null; } catch (e) { got = null; }
          if (!got || (got.id === 'default' && !/"default"/.test(raw))) { flash('這不是語音條設定，貼上「複製設定」拿到的那一段'); return; }
          draft = got; redraw(); flash('換成貼上的設定了，按「套用」才會存');
        }
        else if (k === 'ok' && !busy) save();
      });
      function redraw() { var card = el.querySelector('.xm-card'), top = card.scrollTop; card.innerHTML = paint(); card.scrollTop = top; }
      function play() {
        var bar = el.querySelector('.vk-big'), wv = bar && bar.querySelector('.vk-wave');
        if (!wv) return;
        cancelAnimationFrame(demoT); bar.classList.add('xp-play');
        var s = Date.now(), W0 = wv.offsetWidth, step = function () {
          if (!bar.isConnected) return;
          var f = (Date.now() - s) / 2600;
          if (f >= 1) { bar.classList.remove('xp-play'); bar.style.removeProperty('--vk-px'); return; }
          bar.style.setProperty('--vk-px', Math.round(f * W0) + 'px'); demoT = requestAnimationFrame(step);
        };
        step();
      }
      // 拉桿、選色：邊拉邊看（只重畫預覽那一條，拉桿才不會跳掉）
      el.addEventListener('input', function (e) {
        var t = e.target, k = t && t.getAttribute && t.getAttribute('data-in');
        if (!k || k === 'json') return;
        var u = custom();
        if (k === 'color') u.c = t.value; else u[k] = +t.value;
        var out = el.querySelector('[data-out="' + k + '"]'); if (out) out.textContent = t.value + (k === 'alpha' ? '%' : 'px');
        var R = resolve(draft, night), st = el.querySelector('.vk-stage');
        if (st) { st.querySelector('.vk-try').innerHTML = demoBar(R, 'vk-big', DEMO_TX, 236); st.querySelector('small').textContent = '自己調的 · 點一下看播放的樣子'; }
      });
      el.addEventListener('change', function (e) { var k = e.target && e.target.getAttribute && e.target.getAttribute('data-in'); if (k && k !== 'json') redraw(); });
      function save() {
        var cfg = clean(draft), done = function () { x.closeSheet(); refresh(); flash(cfg.id === 'default' ? '語音條改回跟著聊天排版' : '語音條換成「' + nameOfCfg(cfg) + '」' + (scope === 'conv' ? '（只有 ' + nm + '）' : '')); };
        busy = true;
        var put = function (val) { return W.api('/api/conversations/' + encodeURIComponent(conv.id), { method: 'PUT', body: { settings: { voiceSkin: val } } }).then(function (r) { if (r && r.settings) conv.settings = r.settings; else (conv.settings = conv.settings || {}).voiceSkin = val; }); };
        if (scope === 'conv' && conv) put(cfg).then(done, function (er) { busy = false; flash('沒有存成功：' + er.message); });
        else { lsSet(KEY, cfg); if (conv && convCfg(who)) put(null).then(done, done); else done(); }   // 套到所有聊天：這位原本自己的設定也拿掉，不然看不到變化
      }
    }
    inst.__voiceSkin = openPicker;

    // ---------- 語音資訊：誰說的、時間、長度、聲音來源、倍速 ----------
    var RATES = [0.75, 1, 1.25, 1.5, 2];
    function srcOf(who) { var ch = chOf(who), vo = (ch && ch.data && ch.data.voice) || {}; return !vo.provider || vo.provider === 'browser' ? '這台裝置的朗讀' : '雲端聲音' + (vo.voiceName || vo.voiceId ? '（' + String(vo.voiceName || vo.voiceId).slice(0, 18) + '）' : ''); }
    function fmtAt(ts) { if (!ts) return '—'; var d = new Date(ts), p = function (n) { return (n < 10 ? '0' : '') + n; }; return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
    function openInfo(who, m) {
      var x = X(), P = inst.__xpVoice;
      if (!x || !m || !m.voice) return;
      var mine = m.from === 'me', own = mine && !!m.voice.audio, tx = String(m.voice.tx || m.voice.raw || ''), dur = Math.max(1, Math.round(+m.voice.dur || 1));
      function paint() {
        var rt = P && P.rate ? P.rate() : 1, row = function (k, v) { return '<div class="vk-irow"><span>' + k + '</span><b>' + v + '</b></div>'; };
        return '<div class="xm-peek"><b>語音資訊</b><p>' + esc(tx).slice(0, 120) + '</p></div><div class="vk-info">' +
          row('誰說的', esc(mine ? '你' : nameOf(who))) + row('時間', fmtAt(m.ts)) + row('長度', dur + ' 秒' + (tx ? ' · ' + Array.from(tx.replace(/\s+/g, '')).length + ' 個字' : ' · 沒有轉成文字')) +
          row('聲音', mine ? (own ? '你錄的原聲，只存在這台裝置' : '你傳的語音，只留了文字') : esc(srcOf(who))) + '</div>' +
          (mine && !own ? '' : '<div class="xm-sec">播放速度<em>所有語音都用這個速度</em></div><div class="xm-chips vk-rates" role="group" aria-label="播放速度">' + RATES.map(function (r) { return '<button type="button" class="xm-chip" data-xm="rate" data-v="' + r + '" aria-pressed="' + (Math.abs(rt - r) < 0.01) + '">' + r + '×</button>'; }).join('') + '</div>') +
          '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close" data-first>關閉</button>' + (mine && !own ? '' : '<button type="button" class="xm-btn p" data-xm="replay">從頭播放</button>') + '</div>';
      }
      var el = x.openSheet(paint(), '語音資訊', function (k, b) {
        if (k === 'rate' && P && P.rate) { P.rate(+b.getAttribute('data-v')); el.querySelector('.xm-card').innerHTML = paint(); flash('播放速度 ' + P.rate() + '×'); }
        else if (k === 'replay') { x.closeSheet(); if (P && P.restart) P.restart(m, who); }
      });
    }
    // ---------- 儲存音訊：雲端聲音才有音檔 ----------
    var saving = false;
    function saveAudio(who, m) {
      var P = inst.__xpVoice;
      if (!P || !P.blob || saving) return;
      saving = true; flash('準備音檔中…');
      P.blob(m, who).then(function (blob) {
        saving = false;
        if (!blob) { if (m.from === 'me') { flash('這則只有文字，沒有錄音可以存'); return; } flash(nameOf(who) + ' 現在用的是裝置朗讀，沒有音檔可以存；到聲音設定換成雲端聲音就能存'); return; }
        try { if (inst.__vkBlob) inst.__vkBlob(m, blob); } catch (e) { /* 略過 */ }
        var ext = /wav/.test(blob.type) ? 'wav' : /ogg|opus/.test(blob.type) ? 'ogg' : /webm/.test(blob.type) ? 'webm' : /mp4|m4a/.test(blob.type) ? 'm4a' : 'mp3', d = new Date(m.ts || Date.now());
        var name = ((m.from === 'me' ? '我' : nameOf(who)) + '-語音-' + (d.getMonth() + 1) + '-' + d.getDate() + '-' + d.getHours() + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes()).replace(/[\\/:*?"<>|\s]+/g, '') + '.' + ext;
        var ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), file = null;
        try { file = new File([blob], name, { type: blob.type || 'audio/mpeg' }); } catch (e) { file = null; }
        if (ios && file && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).catch(function () { /* 使用者關掉分享 */ }); return; }
        var u = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = u; a.download = name; a.style.display = 'none'; document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 4000);
        flash('音檔存好了：' + name);
      }, function () { saving = false; flash('音檔沒有拿到，等一下再試'); });
    }
    // ---------- 聲音收藏：收藏起來的語音（存在收藏夾，這裡只列這一位的語音） ----------
    function favRec(who, m) { var ch = chOf(who), tx = String(m.voice.tx || m.voice.raw || '') || (m.voice.audio ? '（沒有轉成文字的錄音）' : ''); return { text: tx, audio: m.voice.audio, from: m.from === 'me' ? 'me' : 'char', charId: ch && ch.id, charName: ch && ch.name, at: m.ts, kind: 'voice', dur: m.voice.dur, raw: m.voice.raw || m.voice.tx }; }
    function openAlbum(who, m) {
      var x = X(), F = window.WarmthFavorites, P = inst.__xpVoice, ch = chOf(who), timer = 0;
      if (!x) return;
      if (!F) { flash('收藏夾還沒載入，再試一次'); return; }
      var R0 = resolve(cfgFor(who), isNight()), R = R0.on ? R0 : resolve({ id: 'mist' }, isNight());
      function items() { return F.list(ch ? { charId: ch.id } : {}).filter(function (it) { return it.kind === 'voice'; }); }
      function has() { if (!m || !m.voice) return true; var r = favRec(who, m); return items().some(function (it) { return it.text === r.text && it.at === +r.at; }); }
      function paint() {
        var L = items();
        return '<div class="xm-peek"><b>聲音收藏</b><p>' + esc(nameOf(who)) + ' · ' + (L.length ? L.length + ' 則收藏的語音' : '還沒有收藏的語音') + '</p></div>' +
          (has() ? '' : '<button type="button" class="xm-btn p vk-keep" data-xm="keep">把這一則收進來</button>') +
          (L.length ? '<div class="vk-album">' + L.map(function (it) {
            var w = widthFor(it.dur || 1), pm = { id: 'fav-' + it.id, voice: { tx: it.raw || it.text } };
            return '<div class="vk-arow" data-fid="' + esc(it.id) + '"><button type="button" class="xp-voice vk-demo vk-alb ' + clsOf(R) + (it.from === 'me' ? ' xp-me' : ' xp-npc') + '" data-xm="aplay" data-v="' + esc(it.id) + '" style="' + varsOf(R) + ';width:' + w + 'px" aria-label="' + (it.from === 'me' ? '你的語音' : '播放這則語音') + '，' + it.dur + ' 秒">' +
              W.ui.voiceBar(barsFor(pm, R, w)) + '<span class="xp-vd">' + it.dur + '″</span></button>' +
              '<button type="button" class="vk-adel" data-xm="adel" data-v="' + esc(it.id) + '" aria-label="從收藏拿掉">' + x.ico('M6 6l12 12M18 6L6 18') + '</button>' +
              '<p>' + esc(it.text).slice(0, 80) + '</p><small>' + (it.from === 'me' ? '你 · ' : '') + fmtAt(it.at) + '</small></div>';
          }).join('') + '</div>' : '<p class="xm-note">長按一則語音 →「聲音收藏」→ 把這一則收進來，喜歡的聲音就留在這裡，隨時可以再聽。</p>') +
          '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close" data-first>關閉</button></div>';
      }
      function redraw() { var c = el.querySelector('.xm-card'), t = c.scrollTop; c.innerHTML = paint(); c.scrollTop = t; }
      var el = x.openSheet(paint(), '聲音收藏', function (k, b) {
        var id = b.getAttribute('data-v');
        if (k === 'keep') { var ok = F.add(favRec(who, m)); flash(ok ? '收進聲音收藏了' : '這則已經收藏過了'); redraw(); }
        else if (k === 'adel') { F.remove(id); redraw(); flash('從收藏拿掉了'); }
        else if (k === 'aplay') {
          var it = items().filter(function (z) { return z.id === id; })[0];
          if (!it || !P || !P.restart) return;
          if (it.from === 'me' && !it.audio) { flash('這是你傳的語音，只留了文字，在下面'); return; }
          var st = P.state();
          if (st && st.id === 'fav-' + id) P.stop(); else P.restart({ id: 'fav-' + id, sid: '', voice: { raw: it.raw || it.text, tx: it.text, dur: it.dur, audio: it.audio }, from: it.from === 'me' ? 'me' : 'npc' }, who);
          mark();
        }
      });
      // 哪一則正在播：抽屜開著的時候每 0.25 秒對一次（抽屜關了就停）
      function mark() {
        var st = P && P.state ? P.state() : null, a = P && P.audio ? P.audio() : null;
        Array.prototype.forEach.call(el.querySelectorAll('.vk-alb'), function (bar) {
          var on = !!(st && st.id === 'fav-' + bar.getAttribute('data-v'));
          bar.classList.toggle('xp-play', on && st.st === 'play'); bar.classList.toggle('xp-load', on && st.st === 'load');
          if (on && st.st === 'play' && a && st.mode === 'audio' && isFinite(a.duration) && a.duration > 0.2) {
            writeProgress(bar, a.currentTime / a.duration * bar.querySelector('.vk-wave').offsetWidth);
          } else if (bar.style.getPropertyValue('--vk-px')) bar.style.removeProperty('--vk-px');
        });
      }
      timer = setInterval(function () { if (!el.isConnected || !el.classList.contains('in')) { clearInterval(timer); var st = P && P.state ? P.state() : null; if (st && /^fav-/.test(String(st.id))) P.stop(); return; } mark(); }, 250);
    }
    inst.__voiceInfo = openInfo; inst.__voiceAlbum = openAlbum;

    // 長按語音訊息的選單多幾格，排在最前面（chat-menu.js 的 inst.__xmExt；top＝放前面）
    function isV(c) { return !!(c.m && c.m.voice && inst.__xpVoice?.playable?.(c.m)!==false); }
    function shut() { var x = X(); if (x) x.closeSheet(); }
    inst.__xmExt = (inst.__xmExt || []).concat([
      { key: 'vplay', top: 1, icon: 'M8.5 5.6v12.8a.8.8 0 0 0 1.2.7l10.4-6.4a.8.8 0 0 0 0-1.4L9.7 4.9a.8.8 0 0 0-1.2.7z', label: function (c) { return isV(c) && (!c.mine || c.m.voice.audio) ? '從頭播放' : ''; }, run: function (c) { shut(); var P = inst.__xpVoice; if (P && P.restart) P.restart(c.m, c.who); } },
      { key: 'vtx', top: 1, icon: 'M4 6h16M4 12h10M4 18h13', label: function (c) { return isV(c) ? '轉成文字' : ''; }, run: function (c) { shut(); var P = inst.__xpVoice; if (P && P.tx) P.tx(c.m, true); } },
      { key: 'valbum', top: 1, icon: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.600-7 10-7 10z', label: function (c) { return isV(c) ? '聲音收藏' : ''; }, run: function (c) { shut(); setTimeout(function () { openAlbum(c.who, c.m); }, 60); } },
      { key: 'vsave', top: 1, icon: 'M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 19.500h14', label: function (c) { return isV(c) && (!c.mine || c.m.voice.audio) ? '儲存音訊' : ''; }, run: function (c) { shut(); saveAudio(c.who, c.m); } },
      { key: 'vskin', top: 1, icon: 'M4 12v0M8 8v8M12 4.5v15M16 8v8M20 11v2', label: function (c) { return isV(c) ? '語音條樣式' : ''; }, run: function (c) { shut(); setTimeout(function () { openPicker(c.who); }, 60); } },
      { key: 'vinfo', top: 1, icon: 'M12 11v6M12 7.500v.1M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', label: function (c) { return isV(c) ? '語音資訊' : ''; }, run: function (c) { shut(); setTimeout(function () { openInfo(c.who, c.m); }, 60); } }
    ]);
  });
})();
