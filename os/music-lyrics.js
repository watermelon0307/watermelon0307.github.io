/* 餘溫 WARMTH OS · 音樂 · 歌詞
 *
 * 這個檔有三樣東西：
 *   1. 歌詞模型  YWLyrics.build(so)   把後端給的 lrc／yrc（逐字）／tlyric（翻譯）／romalrc（羅馬拼音）整理成一行一行
 *   2. 歌詞畫面  YWLyrics.view(host)  會跟著唱的歌詞清單。播放器裡的歌詞面板（music-3d.js）和沉浸歌詞共用這一份
 *   3. 沉浸歌詞  inst.openImmersive() 全螢幕的歌詞畫面（封面取色的背景、逐字填色、間奏三顆點、點一句跳過去）
 *
 * 效能（規格見 os/skin/DESIGN.md「效能」）：
 *   · 歌詞清單是原生捲動（overflow-y:auto），手指一拖就是瀏覽，停幾秒自己回到正在唱的那一句
 *   · 換行時只改 transform／opacity：先把 scrollTop 直接跳到新位置，再讓每一行從原本的位置「滑」回來（FLIP）
 *   · 歌詞行不用 filter、不用 backdrop-filter；背景是一張很小的 canvas 放大，只有一個很慢的 transform 動畫
 *   · 每一格畫面只會動「正在唱的那個字」的漸層位置與進度條；暫停、看不見的時候完全不跑
 */
(function () {
  'use strict';

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function mk(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 略過 */ } }
  function smooth(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // =====================================================================
  // 1. 歌詞模型
  // =====================================================================
  var TIME = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
  var CJK = /[\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]/;
  // 製作名單：「作詞 : 某某」「Lyrics by …」這種，不算歌詞
  var CRED_KEY = /^\s*(作[词詞曲]|[编編]曲|填[词詞]|[词詞曲]|[制製]作人?|[监監][制製]|混音|母[带帶]|[录錄]音|和[声聲]|合[声聲]|吉他|[贝貝]斯|鼓手?|[键鍵][盘盤]|弦[乐樂]|[钢鋼]琴|演唱|原唱|翻唱|歌手|出品|[发發]行|企[划劃]|[统統][筹籌]|[后後]期|[调調]校|封面|[设設][计計]|[乐樂][队隊]|配[乐樂]|[总總][监監]|OP|SP|ISRC|Lyrics?|Lyricist|Compos(er|ed)|Written|Arrang(er|ed|ement)|Produc(er|ed)|Mix(ed|ing)?|Master(ed|ing)?|Vocals?|Guitars?|Bass|Drums?|Piano|Keyboards?|Strings|Record(ed|ing)|Publish(er|ed)|Label|Music)[^:：]{0,26}[:：]/i;
  var CRED_BY = /^\s*(lyrics|music|words|composed|written|arranged|produced|mixed|mastered)\s+by\b/i;
  var CRED_NCM = /^\s*\S[^:：]{0,22}\s[:：]\s*\S/;      // 網易雲的寫法：冒號前面有空白
  function isCredit(text, head) {
    if (!text || text.length > 64) return false;
    return CRED_KEY.test(text) || CRED_BY.test(text) || (head && CRED_NCM.test(text));
  }
  function jsonCredit(ln) { try { var o = JSON.parse(ln); return (o.c || []).map(function (x) { return x.tx || ''; }).join('').trim(); } catch (e) { return ''; } }

  /** LRC → [{t, text}]（照時間排好）；沒有時間標記的行放在 .plain */
  function parseLrc(txt, creds) {
    var out = [], plain = [];
    String(txt || '').replace(/\r/g, '').split('\n').forEach(function (ln) {
      ln = ln.trim();
      if (!ln) return;
      if (ln.charAt(0) === '{') { var c = jsonCredit(ln); if (c && creds) creds.push(c); return; }
      var m, times = [];
      TIME.lastIndex = 0;
      while ((m = TIME.exec(ln))) times.push(+m[1] * 60 + +m[2] + (m[3] ? +('0.' + m[3]) : 0));
      var text = ln.replace(TIME, '').trim();
      if (!times.length) {
        if (/^\[[a-zA-Z#]+\s*:.*\]$/.test(ln)) return;     // [ti:…][ar:…][by:…][offset:…]
        plain.push(ln);
        return;
      }
      times.forEach(function (t) { out.push({ t: t, text: text }); });
    });
    out.sort(function (a, b) { return a.t - b.t; });
    out.plain = plain;
    return out;
  }
  // 拆成一格一格：中日韓一個字一格、英文一個字（word）一格，標點黏在前一格，空白另外放
  function splitUnits(text) {
    var out = [], re = /(\s+)|([A-Za-z0-9\u00C0-\u024F\u0400-\u04FF'’-]+[^\sA-Za-z0-9\u00C0-\u024F\u0400-\u04FF\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF]*)|([\s\S])/g, m;
    while ((m = re.exec(text))) {
      if (m[1]) out.push({ text: m[1], sp: true });
      else if (m[2]) out.push({ text: m[2], w: 0.5 + m[2].length * 0.12 });
      else if (/[，。、！？：；,.!?;:…」』）)\]】〉》”’~～·ー]/.test(m[3]) && out.length && !out[out.length - 1].sp) out[out.length - 1].text += m[3];
      else out.push({ text: m[3], w: 1 });
    }
    return out;
  }
  function timeUnits(units, t0, t1) {
    var tot = 0, acc = 0, span = Math.max(0.2, t1 - t0);
    units.forEach(function (u) { if (!u.sp) tot += u.w; });
    units.forEach(function (u) {
      if (u.sp) { u.s = u.e = t0 + span * (acc / (tot || 1)); return; }
      u.s = t0 + span * (acc / tot); acc += u.w; u.e = t0 + span * (acc / tot);
    });
  }
  function weight(units) { var n = 0; units.forEach(function (u) { if (!u.sp) n += u.w || 1; }); return n; }
  // 把另一份時間軸（翻譯、羅馬拼音）對到最接近的那一行
  function attach(lines, extra, field) {
    var any = false, j = 0;
    if (!extra.length) return false;
    lines.forEach(function (L) {
      while (j + 1 < extra.length && Math.abs(extra[j + 1].t - L.t) <= Math.abs(extra[j].t - L.t)) j++;
      var x = extra[j];
      if (x && !x.used && Math.abs(x.t - L.t) < 0.8 && x.text !== L.text) { L[field] = x.text; x.used = true; any = true; }
    });
    return any;
  }
  function keyOf(so) {
    if (!so) return 'none';
    var r = so.lrRaw, n = function (v) { return String(v || '').length; };
    return so.id + '|' + (r ? 'r' + n(r.yrc) + ',' + n(r.lrc) + ',' + n(r.tlyric) + ',' + n(r.ytlrc) + ',' + n(r.romalrc) + (r.pure ? 'p' : '') : 'n' + (so.lrLoaded === false ? 'x' : so.lrLoaded ? 1 : 0)) +
      '|' + (so.lr ? so.lr.length + ':' + String((so.lr[so.lr.length - 1] || [])[1] || '').slice(0, 6) : '0');
  }
  var MSG = { idle: '還沒有播放任何歌', loading: '歌詞載入中⋯', error: '暫時拿不到這首的歌詞', none: '這首歌沒有提供歌詞', pure: '純音樂，請靜靜欣賞', plain: '這份歌詞沒有時間軸' };

  /**
   * 整理一首歌的歌詞。
   * 回傳 { kind, lines, creds, plain, hasTr, hasRoma, msg }
   *   kind：word（逐字）｜line（逐行）｜plain（沒有時間軸）｜none｜pure（純音樂）｜loading｜error｜idle
   *   lines[i]：{ t, e, text, units:[{text, sp, s, e}], tr, roma } 或間奏 { t, e, dots:true } 或片尾名單 { t, e, cred:true, text }
   */
  function build(so, o) {
    o = o || {};
    var GAP = o.gap || 7, INTRO = o.intro || 5;
    var M = { kind: 'idle', lines: [], creds: [], plain: [], hasTr: false, hasRoma: false, msg: MSG.idle };
    function done(kind) { M.kind = kind; M.msg = MSG[kind] || ''; return M; }
    if (!so) return M;
    var r = so.lrRaw, lines = [], creds = M.creds, plain = [];
    if (so.ncm && !r) return done(so.lrLoaded === false ? 'error' : 'loading');
    var kind = 'line';
    if (r && r.yrc) {
      String(r.yrc).replace(/\r/g, '').split('\n').forEach(function (ln) {
        ln = ln.trim();
        if (!ln) return;
        if (ln.charAt(0) === '{') { var c = jsonCredit(ln); if (c) creds.push(c); return; }
        var m = /^\[(\d+),(\d+)\](.*)$/.exec(ln);
        if (!m) return;
        var body = m[3], re = /\((\d+),(\d+),-?\d+\)/g, mm, us = [], prev = null, idx = 0, units = [];
        while ((mm = re.exec(body))) { if (prev) prev.text = body.slice(idx, mm.index); prev = { s: +mm[1] / 1000, e: (+mm[1] + +mm[2]) / 1000, text: '' }; us.push(prev); idx = re.lastIndex; }
        if (prev) prev.text = body.slice(idx);
        us.forEach(function (u) {
          var p = /^(\s*)([\s\S]*?)(\s*)$/.exec(u.text);
          if (p[1]) units.push({ text: ' ', sp: true, s: u.s, e: u.s });
          if (p[2]) units.push({ text: p[2], s: u.s, e: Math.max(u.e, u.s + 0.05) });
          if (p[3]) units.push({ text: ' ', sp: true, s: u.e, e: u.e });
        });
        while (units.length && units[0].sp) units.shift();
        while (units.length && units[units.length - 1].sp) units.pop();
        var text = units.map(function (u) { return u.text; }).join('').trim();
        if (text) lines.push({ t: +m[1] / 1000, e: (+m[1] + +m[2]) / 1000, text: text, units: units });
      });
      if (lines.length) kind = 'word';
    }
    if (!lines.length) {
      var raw;
      if (r) { raw = parseLrc(r.lrc, creds); plain = raw.plain; }
      else raw = (so.lr || []).map(function (x) { return { t: +x[0] || 0, text: String(x[1] == null ? '' : x[1]).trim() }; });
      // 全部都標同一個時間（多半是 00:00）：其實是沒有時間軸的歌詞
      var texts = raw.filter(function (x) { return x.text; });
      if (texts.length > 3 && texts[texts.length - 1].t - texts[0].t < 1) { plain = texts.map(function (x) { return x.text; }); raw = []; }
      for (var i = 0; i < raw.length; i++) {
        var L = raw[i];
        if (!L.text) continue;
        var nt = i + 1 < raw.length ? raw[i + 1].t : Math.max(L.t + 4, so.d || 0);
        var units = splitUnits(L.text), est = Math.max(1.6, weight(units) * 0.42 + 0.6), dur = Math.max(0.3, nt - L.t);
        var end = L.t + (dur <= est * 1.7 + 1 ? dur : est);
        timeUnits(units, L.t, Math.max(L.t + 0.3, end - Math.min(0.35, (end - L.t) * 0.12)));
        lines.push({ t: L.t, e: end, text: L.text, units: units });
      }
    }
    lines.sort(function (a, b) { return a.t - b.t; });
    // 「純音樂，請欣賞」這種只有一句的
    if (lines.length <= 2 && lines.every(function (L) { return /[纯純]音[乐樂]|请欣赏|請欣賞|instrumental/i.test(L.text); }) && lines.length) lines = [];
    // 頭尾的製作名單拿掉，另外放
    while (lines.length > 1 && isCredit(lines[0].text, true)) creds.push(lines.shift().text);
    var tail = [];
    while (lines.length > 1 && isCredit(lines[lines.length - 1].text, false)) tail.unshift(lines.pop().text);
    tail.forEach(function (x) { creds.push(x); });
    if (r) {
      var trSrc = kind === 'word' ? (r.ytlrc || r.tlyric) : (r.tlyric || r.ytlrc);
      if (trSrc) M.hasTr = attach(lines, parseLrc(trSrc, null).filter(function (x) { return x.text; }), 'tr');
      if (r.romalrc) M.hasRoma = attach(lines, parseLrc(r.romalrc, null).filter(function (x) { return x.text; }), 'roma');
    }
    var out = [], prevEnd = 0;
    lines.forEach(function (L, k) {
      if (/^[♪♫♬\s·.…]+$/.test(L.text)) {      // 歌詞本身就寫「♪」：整段當間奏
        var nt2 = k + 1 < lines.length ? lines[k + 1].t : Math.max(L.e, so.d || 0);
        if (nt2 - L.t >= 2.5 && k + 1 < lines.length) out.push({ t: L.t, e: nt2, dots: true });
        prevEnd = nt2;
        return;
      }
      var gap0 = out.length ? Math.max(prevEnd, out[out.length - 1].e) : 0;
      if (L.t - gap0 >= (out.length ? GAP : INTRO)) out.push({ t: gap0 + (out.length ? 0.5 : 0), e: L.t, dots: true });
      out.push(L);
      prevEnd = L.e;
    });
    if (!out.some(function (L) { return !L.dots; })) {
      if (plain.length >= 2 && !(r && r.pure)) { M.plain = plain; return done('plain'); }
      return done(r && r.pure ? 'pure' : 'none');
    }
    if (creds.length) {
      var last = out[out.length - 1];
      out.push({ t: last.e + 2.5, e: Math.max(last.e + 3, so.d || 0), cred: true, text: creds.slice(0, 14).join('\n') });
    }
    M.lines = out;
    return done(kind);
  }

  // =====================================================================
  // 2. 歌詞畫面（原生捲動 + FLIP）
  // =====================================================================
  var DUR = 860, STAG = 38;
  // 彈簧曲線（阻尼 0.76，過頭約 2.5%）：取樣成表，CSS 的 linear() 與這裡算「還剩多少位移」用同一份
  var SPR = (function () {
    var N = 40, z = 0.76, w = 11, wd = w * Math.sqrt(1 - z * z), T = DUR / 1000, a = [];
    for (var i = 0; i <= N; i++) { var t = T * i / N; a.push(1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + (z * w / wd) * Math.sin(wd * t))); }
    var end = a[N];
    return a.map(function (v, i) { return i === N ? 1 : v / end; });
  })();
  function springAt(p) { if (p <= 0) return 0; if (p >= 1) return 1; var x = p * (SPR.length - 1), i = Math.floor(x); return SPR[i] + (SPR[i + 1] - SPR[i]) * (x - i); }
  var EASE = 'cubic-bezier(.2,.9,.25,1)';
  try { if (window.CSS && CSS.supports && CSS.supports('animation-timing-function', 'linear(0, 1)')) EASE = 'linear(' + SPR.map(function (v) { return +v.toFixed(4); }).join(',') + ')'; } catch (e) { /* 略過 */ }
  var DIM_A = [0.72, 0.62, 0.54, 0.48, 0.44], DIM_B = [0.4, 0.24, 0.15, 0.1, 0.07];

  var cssDone = false;
  function viewCss() {
    if (cssDone) return;
    cssDone = true;
    var INK = 'var(--ywl-ink,255,255,255)';
    var s = mk('style');
    s.textContent = [
      '.ywl{position:absolute;inset:0;overflow-x:hidden;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;scrollbar-width:none;-ms-overflow-style:none;outline:none;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}',
      '.ywl::-webkit-scrollbar{display:none}',
      '.ywl-trk{position:relative;margin:0 var(--ywl-pr,26px) 0 var(--ywl-pl,26px)}',
      '.ywl-ln{position:absolute;left:0;right:0;top:0;box-sizing:border-box;padding:.3em 0;font-size:var(--ywl-fs,28px);line-height:1.34;font-weight:var(--ywl-fw,700);letter-spacing:.01em;color:rgb(' + INK + ');transform-origin:0 50%;opacity:.3;visibility:hidden;contain:layout style}',
      '.ywl-ln.lv{visibility:visible;transition:opacity .45s ease var(--dl,0ms)}',   // 不加 will-change：每一行本來就是 translate3d＋Web Animations，動的時候自己會升圖層
      '.ywl.brw .ywl-ln.lv,.ywl.nt .ywl-ln.lv{transition:none}',
      '.ywl-ln:focus-visible{outline:2px solid rgba(' + INK + ',.7);outline-offset:4px;border-radius:8px}',
      '.ywl-hit{display:inline-block;max-width:100%;vertical-align:top;cursor:pointer}',
      '.ywl-m,.ywl-t,.ywl-r{margin:0;overflow-wrap:anywhere;word-break:normal;line-break:strict;text-wrap:balance}',
      '.ywl-r{margin-top:.14em;font-size:max(11px,.46em);line-height:1.42;font-weight:500;letter-spacing:.02em;opacity:.58}',
      '.ywl-t{margin-top:.28em;font-size:.56em;line-height:1.44;font-weight:500;letter-spacing:.01em;opacity:.7}',
      '.ywl.notr .ywl-t,.ywl.noroma .ywl-r{display:none}',
      // 正在唱的那一行：每一格自己一條漸層，填色只改 background-position
      '.ywl-ln.on .ywl-u{color:transparent;-webkit-text-fill-color:transparent;background-image:linear-gradient(90deg,rgb(' + INK + ') 0,rgb(' + INK + ') 41.6%,rgba(' + INK + ',var(--ywl-lo,.38)) 58.4%,rgba(' + INK + ',var(--ywl-lo,.38)) 100%);background-size:240% 100%;background-repeat:no-repeat;background-position:100% 0;-webkit-background-clip:text;background-clip:text}',
      '.ywl.nofill .ywl-ln.on .ywl-u{color:inherit;-webkit-text-fill-color:currentColor;background:none}',
      '.ywl-ln.dots{padding:.42em 0 .5em}',
      '.ywl-ln.dots .ywl-hit{cursor:default;transform-origin:0 50%;transition:transform .5s cubic-bezier(.3,.7,.3,1),opacity .45s ease}',
      '.ywl-ln.dots.out .ywl-hit{transform:scale(.55);opacity:0}',
      '.ywl-dots{display:inline-flex;align-items:center;gap:.3em;height:.8em;transform-origin:0 50%}',
      '.ywl-ln.on .ywl-dots{animation:ywlBr 2.6s ease-in-out infinite}',
      '.ywl-dots i{display:block;width:.34em;height:.34em;border-radius:50%;background:rgb(' + INK + ');opacity:.22}',
      '@keyframes ywlBr{0%,100%{transform:scale(1)}50%{transform:scale(1.15)}}',
      '.ywl.calm .ywl-dots{animation:none!important}',
      '.ywl-ln.cred{padding-top:1.4em;font-size:max(11px,calc(var(--ywl-fs,28px)*.46));line-height:1.75;font-weight:500;letter-spacing:.02em;white-space:pre-line}',
      '.ywl-ln.cred .ywl-hit{cursor:default}',
      '@media (prefers-reduced-motion:reduce){.ywl-dots{animation:none!important}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  /**
   * 在 host 裡放一個會跟著唱的歌詞清單。
   * o：{ cls, anchor（目前這句放在高度的幾成）, onSeek(t, line), onTap(e), onBrowse(on), seekLabel }
   * 回傳的物件：setModel(model)、update(t, playing)、measure()、set({tr, roma, calm, fill, soft, scale, anchor})、
   *            setFade(t0, t1, b1, b0)、resume()、browsing()、dir()、destroy()
   */
  function createView(host, o) {
    o = o || {};
    viewCss();
    var sc = mk('div', 'ywl' + (o.cls ? ' ' + o.cls : '')), trk = mk('div', 'ywl-trk');
    sc.setAttribute('data-no-hans', '');
    sc.appendChild(trk);
    host.appendChild(sc);
    var rows = [], cur = -2, S = 0, H = 0, trackH = 0, brw = false, touching = false, pending = false, playing = false;
    var resumeAt = 0, resumeT = 0, winRaf = 0, gen = 0, retT = 0, quiet = 0, hold = null, dead = false;
    var opt = { tr: true, roma: false, calm: false, fill: true, soft: 0.75, scale: 0.94, anchor: o.anchor || 0.4, lead: 0.16, resume: 3500 };
    var fade = null;      // 上下淡出的範圍（畫面座標）；沒設就用高度的比例

    function anchorPx() { return typeof opt.anchor === 'function' ? opt.anchor(H) : H * opt.anchor; }
    // 邊緣淡出：看這一行自己的上緣、下緣（很高的行會先淡掉，不會壓到控制列）
    function edge(top, bottom) {
      var f = fade || { t0: 0, t1: H * 0.12, b1: H * 0.86, b0: H };
      return smooth((top - f.t0) / Math.max(1, f.t1 - f.t0)) * smooth((f.b0 - bottom) / Math.max(1, f.b0 - f.b1));
    }
    function dim(ad) { var i = Math.min(ad, 5) - 1; return DIM_A[i] + (DIM_B[i] - DIM_A[i]) * opt.soft; }
    function setBase(R) { R.el.style.transform = 'translate3d(0,' + R.Y + 'px,0) scale(' + R.sc + ')'; }
    function setOp(R, v) { v = Math.round(v * 100) / 100; if (R.op !== v) { R.op = v; R.el.style.opacity = String(v); } }
    function setDelay(R, ms) { if (R.dl !== ms) { R.dl = ms; R.el.style.setProperty('--dl', ms + 'ms'); } }
    function cancelGlide(R) { if (R.an) { try { R.an.cancel(); } catch (e) { /* 略過 */ } R.an = null; } }
    // 這一行還沒滑完的位移（自己算，不去讀樣式）
    function residual(R, now) {
      if (!R.an) return null;
      var p = (now - R.anT - R.anDl) / DUR;
      if (p >= 1) return null;
      var k = 1 - springAt(p);
      return { off: R.anOff * k, sc: R.anSc1 + (R.anSc0 - R.anSc1) * k };
    }
    function glide(R, off, sc0, sc1, delay, now) {
      cancelGlide(R);
      if ((Math.abs(off) < 0.5 && sc0 === sc1) || !R.el.animate) return;
      var kf = [{ transform: 'translate3d(0,' + (R.Y + off).toFixed(1) + 'px,0) scale(' + (+sc0.toFixed(4)) + ')' }, { transform: 'translate3d(0,' + R.Y + 'px,0) scale(' + sc1 + ')' }];
      var a;
      try { a = R.el.animate(kf, { duration: DUR, delay: delay, easing: EASE, fill: 'backwards' }); }
      catch (e) { try { a = R.el.animate(kf, { duration: DUR, delay: delay, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'backwards' }); } catch (e2) { return; } }
      R.an = a; R.anT = now; R.anDl = delay; R.anOff = off; R.anSc0 = sc0; R.anSc1 = sc1;
      a.onfinish = a.oncancel = function () { if (R.an === a) R.an = null; };
    }
    function targetS(k) {
      var R = rows[k < 0 ? 0 : k];
      if (!R) return 0;
      var s = R.Y + R.h / 2 - anchorPx();
      if (R.h > H * 0.5) s = R.Y - H * 0.16;
      return clamp(Math.round(s), 0, Math.max(0, trackH - H));
    }
    function opFollow(R, d) {
      if (R.L.dots) return d === 0 ? 1 : 0;
      if (d === 0) return R.L.cred ? 0.62 : 1;
      var base = dim(Math.abs(d));
      if (R.L.cred) base = Math.min(base, 0.4);
      return base * edge(R.Y - S, R.Y + R.h - S);
    }

    // ---------- 建立每一行 ----------
    function lineOn(R) {
      R.el.classList.add('on');
      for (var i = 0; i < R.us.length; i++) R.us[i].v = -1;
      if (R.dots) { R.el.classList.remove('out'); R.out = false; for (var j = 0; j < 3; j++) R.dv[j] = -1; }
    }
    function lineOff(R) {
      R.el.classList.remove('on');
      if (R.dots) { R.el.classList.remove('out'); R.out = false; for (var j = 0; j < 3; j++) { R.dots[j].style.opacity = ''; R.dv[j] = -1; } }
    }
    function setModel(model) {
      rows.forEach(cancelGlide);
      rows = []; cur = -2; hold = null;
      trk.textContent = '';
      if (brw) { brw = false; sc.classList.remove('brw'); if (o.onBrowse) o.onBrowse(false); }
      var frag = document.createDocumentFragment();
      ((model && model.lines) || []).forEach(function (L, k) {
        var R = { L: L, k: k, us: [], h: 0, Y: 0, sc: opt.scale, op: -1, dl: -1, live: false, want: false, an: null, dots: null, dv: [-1, -1, -1], out: false };
        var e = mk('div', 'ywl-ln' + (L.dots ? ' dots' : L.cred ? ' cred' : '')), hit = mk('div', 'ywl-hit');
        e.setAttribute('data-k', String(k));
        if (L.dots) {
          hit.innerHTML = '<span class="ywl-dots" aria-hidden="true"><i></i><i></i><i></i></span>';
          R.dots = hit.querySelectorAll('i');
        } else if (L.cred) {
          hit.textContent = L.text;
        } else {
          var p = mk('p', 'ywl-m');
          L.units.forEach(function (u) {
            if (u.sp) { p.appendChild(document.createTextNode(' ')); return; }
            var sp = mk('span', 'ywl-u');
            sp.textContent = u.text;
            p.appendChild(sp);
            R.us.push({ el: sp, s: u.s, e: u.e, v: -1 });
          });
          hit.appendChild(p);
          if (L.roma) { var q = mk('p', 'ywl-r'); q.textContent = L.roma; hit.appendChild(q); }
          if (L.tr) { var t = mk('p', 'ywl-t'); t.textContent = L.tr; hit.appendChild(t); }
          e.setAttribute('role', 'button');
          e.setAttribute('tabindex', '0');
          e.setAttribute('aria-label', L.text + (L.tr ? '（' + L.tr + '）' : '') + '，' + (o.seekLabel || '跳到這一句'));
        }
        e.appendChild(hit);
        frag.appendChild(e);
        R.el = e;
        rows.push(R);
      });
      trk.appendChild(frag);
      measure();
    }

    // ---------- 量高度、排位置（只在歌詞、字級、視窗大小變的時候做） ----------
    function measure() {
      H = sc.clientHeight;
      var n = rows.length, i;
      if (!n || !H) { trk.style.height = '0px'; trackH = 0; return false; }
      for (i = 0; i < n; i++) rows[i].h = rows[i].el.offsetHeight;          // 一次讀完
      var a = anchorPx(), y = Math.max(0, Math.round(a - rows[0].h / 2));
      for (i = 0; i < n; i++) { rows[i].Y = y; y += rows[i].h; }
      trackH = y + Math.max(0, Math.round(H - a - rows[n - 1].h / 2));
      trk.style.height = trackH + 'px';
      for (i = 0; i < n; i++) { cancelGlide(rows[i]); setBase(rows[i]); }       // 再一次寫完
      if (brw) { brw = false; sc.classList.remove('brw'); if (o.onBrowse) o.onBrowse(false); }
      place(true);
      return true;
    }

    // ---------- 跟著唱：scrollTop 直接到位，每一行從原本的位置滑過來 ----------
    function place(instant, fromTop) {
      var n = rows.length;
      if (!n || !H) return;
      var now = performance.now(), S0 = fromTop != null ? fromTop : S, S1 = targetS(cur);
      quiet = now + 160;
      if (Math.abs(sc.scrollTop - S1) > 0.5) sc.scrollTop = S1;
      S = sc.scrollTop;
      var delta = S - S0, big = Math.abs(delta) > H * 0.9, M = H * 0.5, g = ++gen, k = cur, still = instant || opt.calm;
      for (var i = 0; i < n; i++) {
        var R = rows[i], want = R.Y + R.h > S - M && R.Y < S + H + M, d = k < 0 ? i + 1 : i - k;
        var sc1 = d === 0 ? 1 : opt.scale;
        R.want = want;
        if (!want && !R.live) { if (R.sc !== sc1) { R.sc = sc1; setBase(R); } continue; }
        var res = still ? null : residual(R, now), sc0 = res ? res.sc : R.sc;
        var off = still ? 0 : big ? clamp(delta, -56, 56) : delta + (res ? res.off : 0);
        if (R.sc !== sc1) { R.sc = sc1; setBase(R); }
        if (!R.live) { R.live = true; R.el.classList.add('lv'); }
        var dl = still || d <= 0 ? 0 : Math.min(d, 6) * STAG;
        setDelay(R, dl);
        setOp(R, opFollow(R, d));
        if (still) cancelGlide(R); else glide(R, off, sc0, sc1, dl, now);
      }
      if (instant) { sc.classList.add('nt'); requestAnimationFrame(function () { requestAnimationFrame(function () { sc.classList.remove('nt'); }); }); }
      else if ((big || opt.calm) && trk.animate) { try { trk.animate([{ opacity: opt.calm ? 0.4 : 0 }, { opacity: 1 }], { duration: opt.calm ? 200 : 340, easing: 'ease-out' }); } catch (e) { /* 略過 */ } }
      clearTimeout(retT);
      retT = setTimeout(function () {
        if (g !== gen || dead) return;
        rows.forEach(function (R) { if (R.live && !R.want) { R.live = false; R.el.classList.remove('lv'); } });
      }, instant ? 60 : DUR + 6 * STAG + 120);
    }
    // 只重算透明度（控制列出現／收起時淡出的範圍會變）
    function repaint() {
      if (!rows.length || !H) return;
      if (brw) { paintBrowse(); return; }
      for (var i = 0; i < rows.length; i++) { var R = rows[i]; if (R.live) setOp(R, opFollow(R, cur < 0 ? i + 1 : i - cur)); }
    }

    // ---------- 自己捲：原生捲動，這裡只管哪幾行要畫、邊緣淡出 ----------
    function paintBrowse() {
      var top = sc.scrollTop, M = H * 0.5, now = performance.now();
      for (var i = 0; i < rows.length; i++) {
        var R = rows[i], want = R.Y + R.h > top - M && R.Y < top + H + M;
        if (want !== R.live) { R.live = want; R.el.classList.toggle('lv', want); }
        R.want = want;
        if (!want) continue;
        var isCur = i === cur, sc1 = isCur ? 1 : opt.scale;
        if (R.sc !== sc1) { var sc0 = R.sc; R.sc = sc1; setBase(R); if (!opt.calm) glide(R, 0, sc0, sc1, 0, now); }
        setDelay(R, 0);
        var base = R.L.dots ? (isCur ? 1 : 0) : R.L.cred ? 0.5 : isCur ? 1 : 0.2 + 0.46 * (1 - opt.soft * 0.4);
        setOp(R, base * edge(R.Y - top, R.Y + R.h - top));
      }
    }
    function enterBrowse() {
      if (brw) return;
      brw = true; pending = false;
      sc.classList.add('brw');
      paintBrowse();
      clearInterval(resumeT);
      resumeT = setInterval(function () { if (brw && !touching && playing && performance.now() >= resumeAt) exitBrowse(); }, 400);
      if (o.onBrowse) o.onBrowse(true);
    }
    function exitBrowse() {
      if (!brw) return;
      brw = false;
      clearInterval(resumeT); resumeT = 0;
      sc.classList.remove('brw');
      place(false, sc.scrollTop);
      if (o.onBrowse) o.onBrowse(false);
    }
    function onScroll() {
      if (dead) return;
      if (!brw) {
        if (Math.abs(sc.scrollTop - S) < 2 || (!touching && performance.now() < quiet)) return;      // 是我們自己設的
        enterBrowse();
      }
      resumeAt = performance.now() + opt.resume;
      if (!winRaf) winRaf = requestAnimationFrame(function () { winRaf = 0; if (brw && !dead) { paintBrowse(); if (o.onBrowse) o.onBrowse(true); } });
    }
    function touchOn() { touching = true; }
    function touchOff() {
      touching = false;
      resumeAt = performance.now() + opt.resume;
      if (!brw && pending) { pending = false; place(false); }
    }
    function onClick(e) {
      var hit = e.target && e.target.closest ? e.target.closest('.ywl-hit') : null, R = hit ? rows[+hit.parentNode.getAttribute('data-k')] : null;
      if (R && !R.L.dots && !R.L.cred && R.op >= 0.1) { seek(R); return; }
      if (o.onTap) o.onTap(e);
    }
    function onKey(e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var ln = e.target && e.target.closest ? e.target.closest('.ywl-ln') : null, R = ln ? rows[+ln.getAttribute('data-k')] : null;
      if (R && !R.L.dots && !R.L.cred) { e.preventDefault(); seek(R); }
    }
    function seek(R) {
      hold = { k: R.k, t0: R.L.t, at: performance.now() };
      if (o.onSeek) o.onSeek(Math.max(0, R.L.t), R.L);
      setCur(R.k, true);
      if (brw) exitBrowse();
    }
    sc.addEventListener('scroll', onScroll, { passive: true });
    sc.addEventListener('touchstart', touchOn, { passive: true });
    sc.addEventListener('touchend', touchOff, { passive: true });
    sc.addEventListener('touchcancel', touchOff, { passive: true });
    sc.addEventListener('click', onClick);
    sc.addEventListener('keydown', onKey);

    // ---------- 每一格 ----------
    function lineAt(t) {
      var lo = 0, hi = rows.length - 1, r = -1;
      while (lo <= hi) { var mid = (lo + hi) >> 1; if (rows[mid].L.t <= t) { r = mid; lo = mid + 1; } else hi = mid - 1; }
      return r;
    }
    function setCur(k, force) {
      if (k === cur && !force) return;
      var p = cur;
      cur = k;
      if (p !== k) { if (rows[p]) lineOff(rows[p]); if (rows[k]) lineOn(rows[k]); }
      if (brw) { paintBrowse(); return; }
      if (touching) { pending = true; repaint(); return; }      // 手指還按著：先不動，放開再跟
      if (p !== k || force) place(false);
    }
    function update(t, isPlaying) {
      playing = !!isPlaying;
      if (!rows.length || !H || dead) return;
      if (hold) {
        var now = performance.now(), el = (now - hold.at) / 1000, exp = hold.t0 + (playing ? el : 0);
        if (el > 1.2 || Math.abs(t - exp) < 0.5) hold = null; else t = exp;      // 聲音還沒跳過去之前，先照點的那一句走
      }
      var k = lineAt(t + opt.lead);
      if (k !== cur) setCur(k);
      var R = rows[cur];
      if (!R) return;
      if (R.dots) {
        var L = R.L, pr = clamp((t - L.t) / Math.max(0.5, L.e - L.t), 0, 1);
        for (var j = 0; j < 3; j++) { var v = Math.round((0.22 + 0.78 * clamp(pr * 3.15 - j, 0, 1)) * 50) / 50; if (v !== R.dv[j]) { R.dv[j] = v; R.dots[j].style.opacity = String(v); } }
        var out = L.e - t < 0.55;
        if (out !== R.out) { R.out = out; R.el.classList.toggle('out', out); }
        return;
      }
      if (!opt.fill) return;
      for (var i = 0; i < R.us.length; i++) {
        var u = R.us[i], q = t <= u.s ? 0 : t >= u.e ? 100 : Math.round((t - u.s) / (u.e - u.s) * 100);
        if (q !== u.v) { u.v = q; u.el.style.backgroundPosition = (100 - q) + '% 0'; }
      }
    }
    function set(p) {
      var re = false;
      if (!p) return;
      if (p.tr != null && !!p.tr !== opt.tr) { opt.tr = !!p.tr; re = true; }
      if (p.roma != null && !!p.roma !== opt.roma) { opt.roma = !!p.roma; re = true; }
      if (p.calm != null) opt.calm = !!p.calm;
      if (p.fill != null) opt.fill = !!p.fill;
      if (p.soft != null) opt.soft = clamp(+p.soft || 0, 0, 1);
      if (p.scale != null && p.scale !== opt.scale) { opt.scale = p.scale; rows.forEach(function (R, i) { R.sc = i === cur ? 1 : opt.scale; }); re = true; }
      if (p.anchor != null) { opt.anchor = p.anchor; re = true; }
      sc.classList.toggle('notr', !opt.tr);
      sc.classList.toggle('noroma', !opt.roma);
      sc.classList.toggle('nofill', !opt.fill);
      sc.classList.toggle('calm', opt.calm);
      if (re || p.remeasure) measure(); else repaint();
    }
    set({});
    return {
      el: sc,
      setModel: setModel,
      update: update,
      measure: measure,
      set: set,
      setFade: function (t0, t1, b1, b0) { fade = t0 == null ? null : { t0: t0, t1: t1, b1: b1, b0: b0 }; repaint(); },
      resume: exitBrowse,
      browsing: function () { return brw; },
      /** 正在唱的那一句在畫面的上面（-1）、裡面（0）、下面（1） */
      dir: function () { var R = rows[cur < 0 ? 0 : cur]; if (!R || !H) return 0; var y = R.Y + R.h / 2 - sc.scrollTop; return y < H * 0.08 ? -1 : y > H * 0.92 ? 1 : 0; },
      count: function () { return rows.length; },
      destroy: function () { dead = true; clearInterval(resumeT); clearTimeout(retT); rows.forEach(cancelGlide); if (sc.parentNode) sc.parentNode.removeChild(sc); }
    };
  }

  window.YWLyrics = { key: keyOf, build: build, parseLrc: parseLrc, isCredit: isCredit, view: createView, MSG: MSG };

  // =====================================================================
  // 3. 沉浸歌詞
  // =====================================================================
  var W = window.WOS;
  if (!W || typeof W.adapt !== 'function') return;
  W.adapt('Music', function (inst) {
    if (!inst || typeof inst.song !== 'function' || inst.__ywim) return;
    inst.__ywim = 1;
    try { immersive(inst); } catch (e) { console.warn('[music-lyrics]', e); }
  });

  // ---------- 文字（五種語言；跟著 os/i18n.js 的語言設定） ----------
  var STR = {
    title:   ['沉浸歌詞', '沉浸歌词', '没入歌詞', '몰입 가사', 'Immersive lyrics'],
    close:   ['收起沉浸歌詞', '收起沉浸歌词', '歌詞を閉じる', '가사 닫기', 'Close lyrics'],
    menu:    ['歌詞顯示設定', '歌词显示设置', '歌詞の表示設定', '가사 표시 설정', 'Lyrics display options'],
    size:    ['字級', '字号', '文字サイズ', '글자 크기', 'Text size'],
    s0:      ['小', '小', '小', '작게', 'S'],
    s1:      ['中', '中', '中', '보통', 'M'],
    s2:      ['大', '大', '大', '크게', 'L'],
    s3:      ['特大', '特大', '特大', '아주 크게', 'XL'],
    font:    ['字體', '字体', '書体', '글꼴', 'Typeface'],
    sans:    ['黑體', '黑体', 'ゴシック', '고딕', 'Sans'],
    serif:   ['宋體', '宋体', '明朝', '명조', 'Serif'],
    tr:      ['翻譯', '翻译', '翻訳', '번역', 'Translation'],
    trNone:  ['這首歌沒有翻譯', '这首歌没有翻译', 'この曲には翻訳がありません', '이 곡은 번역이 없어요', 'No translation for this song'],
    roma:    ['羅馬拼音', '罗马拼音', 'ローマ字', '로마자 표기', 'Romanization'],
    bg:      ['背景', '背景', '背景', '배경', 'Background'],
    flow:    ['封面流光', '封面流光', 'ジャケットの光', '커버의 빛', 'Cover glow'],
    tone:    ['專輯色調', '专辑色调', 'アルバムの色', '앨범 색조', 'Album tones'],
    ink:     ['夜墨', '夜墨', '墨の夜', '먹빛 밤', 'Ink night'],
    paper:   ['紙白', '纸白', '紙の白', '종이 빛', 'Paper'],
    auto:    ['放歌時自動進入沉浸歌詞', '放歌时自动进入沉浸歌词', '再生したら自動で没入歌詞へ', '재생하면 몰입 가사로 열기', 'Open immersive lyrics when a song starts'],
    back:    ['回到目前', '回到当前', '現在の行へ', '현재 가사로', 'Back to current'],
    none:    ['這首歌沒有提供歌詞', '这首歌没有提供歌词', 'この曲には歌詞がありません', '이 곡은 가사가 제공되지 않아요', 'No lyrics available for this song'],
    pure:    ['純音樂，請靜靜欣賞', '纯音乐，请静静欣赏', 'インストゥルメンタルです。静かにお楽しみください', '연주곡이에요. 조용히 감상해 보세요', 'Instrumental — just listen'],
    loading: ['歌詞載入中⋯', '歌词加载中⋯', '歌詞を読み込み中…', '가사를 불러오는 중…', 'Loading lyrics…'],
    error:   ['暫時拿不到這首歌的歌詞', '暂时拿不到这首歌的歌词', '歌詞を取得できませんでした', '가사를 가져오지 못했어요', 'Couldn’t load the lyrics'],
    retry:   ['再試一次', '再试一次', 'もう一度試す', '다시 시도', 'Try again'],
    plain:   ['這份歌詞沒有時間軸，可以自己捲動', '这份歌词没有时间轴，可以自己滚动', 'この歌詞には時間情報がありません。自由にスクロールできます', '시간 정보가 없는 가사예요. 직접 스크롤해 보세요', 'These lyrics aren’t timed — scroll freely'],
    idle:    ['還沒有播放任何歌', '还没有播放任何歌', 'まだ何も再生していません', '아직 재생 중인 곡이 없어요', 'Nothing is playing yet'],
    withWho: ['和{n}一起聽', '和{n}一起听', '{n}と一緒に聴いています', '{n} 님과 함께 듣는 중', 'Listening with {n}'],
    room:    ['打開一起聽的房間', '打开一起听的房间', '一緒に聴く部屋を開く', '함께 듣기 방 열기', 'Open the listening room'],
    play:    ['播放', '播放', '再生', '재생', 'Play'],
    pause:   ['暫停', '暂停', '一時停止', '일시정지', 'Pause'],
    prev:    ['上一首', '上一首', '前の曲', '이전 곡', 'Previous'],
    next:    ['下一首', '下一首', '次の曲', '다음 곡', 'Next'],
    pos:     ['播放進度', '播放进度', '再生位置', '재생 위치', 'Playback position'],
    seek:    ['跳到這一句', '跳到这一句', 'この行へ移動', '이 줄로 이동', 'jump to this line']
  };
  var LANGS = ['zh-Hant', 'zh-Hans', 'ja', 'ko', 'en'];
  (function () {
    var I = window.WarmthI18n;
    if (!I || !I.extend) return;
    var more = {};
    Object.keys(STR).forEach(function (k) { var row = {}; LANGS.forEach(function (l, i) { row[l] = STR[k][i]; }); more['music.im.' + k] = row; });
    I.extend(more);
  })();
  function T(k) {
    var I = window.WarmthI18n;
    if (I && I.t) return I.t('music.im.' + k, STR[k] ? STR[k][0] : k);
    return STR[k] ? STR[k][lsGet('warmth.lang') === 'zh-Hans' ? 1 : 0] : k;
  }

  var SERIF = '"Noto Serif TC","Songti TC","Songti SC","Hiragino Mincho ProN","Yu Mincho","Source Han Serif TC",serif';
  var SANS = '-apple-system,BlinkMacSystemFont,"PingFang TC","PingFang SC","Hiragino Sans","Noto Sans TC","Apple SD Gothic Neo","Segoe UI",sans-serif';
  var IC = {
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg>',
    aa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.2 18L7.6 6.5h1.2L13.2 18M4.9 14h6.6M20.4 18v-4.6c0-1.5-1-2.4-2.5-2.4-1.1 0-2 .5-2.5 1.4M20.4 14.5c-2.7 0-4.7.4-4.7 2 0 1 .8 1.7 2 1.7 1.4 0 2.7-1 2.7-2.5"/></svg>',
    prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h2v12H5zM19 6.6v10.8c0 .8-.9 1.3-1.6.9l-8.2-5.4c-.6-.4-.6-1.4 0-1.8l8.2-5.4c.7-.4 1.6.1 1.6.9z"/></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 6h2v12h-2zM5 6.6v10.8c0 .8.9 1.3 1.6.9l8.2-5.4c.6-.4.6-1.4 0-1.8L6.6 5.7C5.9 5.3 5 5.8 5 6.6z"/></svg>',
    pp: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="pl" d="M8 5.2v13.6c0 .8.9 1.3 1.6.9l10.9-6.8c.6-.4.6-1.4 0-1.8L9.6 4.3C8.9 3.9 8 4.4 8 5.2z"/><path class="pa" d="M7.2 4.8h2.6c.6 0 1 .4 1 1v12.4c0 .6-.4 1-1 1H7.2c-.6 0-1-.4-1-1V5.8c0-.6.4-1 1-1zm7 0h2.6c.6 0 1 .4 1 1v12.4c0 .6-.4 1-1 1h-2.6c-.6 0-1-.4-1-1V5.8c0-.6.4-1 1-1z"/></svg>',
    up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 18.5V6M6.5 11.2L12 5.7l5.5 5.5"/></svg>'
  };

  var imCssDone = false;
  function imCss() {
    if (imCssDone) return;
    imCssDone = true;
    var s = mk('style');
    s.textContent = [
      '.ywim{position:fixed;inset:0;z-index:900;overflow:hidden;display:none;contain:layout style;--st:env(safe-area-inset-top,0px);--sb:env(safe-area-inset-bottom,0px);--sl:env(safe-area-inset-left,0px);--sr:env(safe-area-inset-right,0px);--ink:255,255,255;--base:#14161B;--panel:rgba(26,28,34,.94);--col:0px;--cov:240px;--bb:max(var(--sb),20px);' +
        'color:rgb(var(--ink));background:var(--base);font-family:' + SANS + ';-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;touch-action:manipulation;opacity:0;transform:translate3d(0,26px,0);transition:opacity .3s ease,transform .42s cubic-bezier(.2,.9,.25,1),background-color 1.2s ease}',
      '.ywim.im-mnt{display:block}.ywim.im-in{opacity:1;transform:none}.ywim:focus{outline:none}',
      '.ywim.im-paper{--ink:28,34,44;--panel:rgba(252,250,246,.97)}',
      '.ywim button{font:inherit;color:inherit;border:0;background:none;padding:0;margin:0;cursor:pointer;-webkit-tap-highlight-color:transparent}',
      '.ywim button>*{pointer-events:none}',   // 按到圖示也算按到按鈕本身：系統的按壓彈縮（bridge.js）才會縮整顆按鈕，而不是只縮裡面的圖
      '.ywim-probe{position:absolute;visibility:hidden;pointer-events:none;padding:var(--st) var(--sr) var(--sb) var(--sl)}',
      // 背景：一張小 canvas 放大，只有一個很慢的 transform
      '.ywim-bg{position:absolute;inset:0;overflow:hidden;pointer-events:none}',
      '.ywim-bg canvas{position:absolute;left:50%;top:50%;width:172vmax;height:172vmax;margin:-86vmax 0 0 -86vmax;opacity:0;transition:opacity 1.3s ease}',
      '.ywim-bg canvas.on{opacity:var(--bgo,1)}',
      '.ywim-bg canvas.mv{animation:ywimDrift 150s linear infinite}',
      '@keyframes ywimDrift{0%{transform:rotate(0deg) scale(1)}50%{transform:rotate(180deg) scale(1.14)}100%{transform:rotate(360deg) scale(1)}}',
      '.ywim.im-paused .ywim-bg canvas,.ywim-bg canvas.old{animation-play-state:paused}',
      '.ywim.im-calm .ywim-bg canvas{animation:none}',
      // 歌詞
      '.ywim-ly{position:absolute;left:0;right:0;top:0;bottom:0}',
      '.ywim.im-wide .ywim-ly,.ywim.im-wide .ywim-plain{left:calc(var(--col) + var(--sl))}',
      '.ywim .ywl{--ywl-ink:var(--ink);--ywl-fs:var(--fs,28px);--ywl-pl:calc(var(--pl,26px) + var(--sl));--ywl-pr:calc(var(--pr,26px) + var(--sr))}',
      '.ywim.im-wide .ywl{--ywl-pl:var(--pl,12px)}',
      '.ywim.im-serif .ywl,.ywim.im-serif .ywim-plain{font-family:' + SERIF + '}',
      '.ywim.im-kline .ywl{--ywl-lo:.52}',
      '.ywim.im-empty .ywim-ly,.ywim.im-isplain .ywim-ly{display:none}',
      // 沒有時間軸的歌詞：一般的捲動文字
      '.ywim-plain{position:absolute;left:0;right:0;top:0;bottom:0;display:none;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;scrollbar-width:none;box-sizing:border-box;padding:calc(var(--st) + 84px) calc(var(--pr,26px) + var(--sr)) calc(var(--bb) + 190px) calc(var(--pl,26px) + var(--sl));font-size:calc(var(--fs,28px)*.78);line-height:1.6;font-weight:600;letter-spacing:.01em;-webkit-user-select:text;user-select:text}',
      '.ywim-plain::-webkit-scrollbar{display:none}',
      '.ywim.im-isplain .ywim-plain{display:block}',
      '.ywim.im-tg:not(.im-wide) .ywim-plain{padding-top:calc(var(--st) + 118px)}',
      '.ywim.im-wide .ywim-plain{padding-left:var(--pl,12px);padding-bottom:calc(var(--bb) + 60px)}',
      '.ywim-plain p{margin:0 0 .5em;color:rgba(var(--ink),.9)}',
      '.ywim-plain p.ywim-pc{margin:2.2em 0 0;white-space:pre-line;line-height:1.75}',
      '.ywim-plain p.ywim-pn{margin:0 0 1.6em;font-size:13px;line-height:1.5;font-weight:500;letter-spacing:.02em;color:rgba(var(--ink),.58)}',
      // 左欄（橫向、平板）：封面＋歌名＋控制
      '.ywim-side{display:contents}',
      '.ywim.im-wide .ywim-side{position:absolute;left:var(--sl);top:var(--st);bottom:var(--sb);width:var(--col);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:var(--sg,22px);box-sizing:border-box;padding:48px 0 20px;z-index:4;pointer-events:none}',
      '.ywim-hero{display:none;flex-direction:column;align-items:center;text-align:center;pointer-events:none;max-width:100%}',
      '.ywim.im-wide .ywim-hero{display:flex}',
      '.ywim.im-empty:not(.im-wide) .ywim-hero{display:flex;position:absolute;left:0;right:0;top:45%;transform:translateY(-50%);z-index:2;padding:0 30px}',
      '.ywim-cov{width:var(--cov);height:var(--cov);flex:none;border-radius:calc(var(--cov)*.055);background-color:rgba(var(--ink),.1);background-position:center;background-size:cover;box-shadow:0 26px 60px -22px rgba(0,0,0,.6),0 3px 10px rgba(0,0,0,.18);transition:transform .7s cubic-bezier(.2,.9,.25,1)}',
      '.ywim.im-paused .ywim-cov{transform:scale(.94)}',
      '.ywim-ht{display:block;max-width:calc(var(--cov) + 40px);margin-top:calc(var(--cov)*.085 + 6px);font-family:' + SERIF + ';font-size:var(--hts,22px);line-height:1.3;font-weight:700;letter-spacing:.02em;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',
      '.ywim-ha{display:block;max-width:calc(var(--cov) + 40px);margin-top:5px;font-size:var(--has,14px);line-height:1.4;color:rgba(var(--ink),.66);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.ywim-msg{display:none;margin-top:22px;font-size:15px;line-height:1.6;letter-spacing:.04em;color:rgba(var(--ink),.72)}',
      '.ywim.im-empty .ywim-msg{display:block}.ywim.im-wide .ywim-hero .ywim-msg{display:none}',
      '.ywim-msg2{position:absolute;left:calc(var(--col) + var(--sl));right:var(--sr);top:50%;transform:translateY(-50%);display:none;text-align:center;padding:0 30px;font-size:17px;line-height:1.7;letter-spacing:.05em;color:rgba(var(--ink),.72)}',
      '.ywim.im-wide.im-empty .ywim-msg2{display:block}',
      '.ywim-retry{display:none;margin:14px auto 0!important;height:38px;padding:0 20px!important;border-radius:19px;font-size:14px;font-weight:600;letter-spacing:.04em;color:rgb(var(--ink))!important;box-shadow:inset 0 0 0 1px rgba(var(--ink),.3);pointer-events:auto}',
      '.ywim.im-err .ywim-retry{display:block}',
      // 上面一列
      '.ywim-top{position:absolute;left:0;right:0;top:0;z-index:6;display:flex;align-items:center;gap:4px;height:52px;padding:calc(var(--st) + 6px) calc(8px + var(--sr)) 0 calc(8px + var(--sl));touch-action:pan-x;transition:opacity .35s ease,transform .35s ease}',
      '.ywim-btn{width:44px;height:44px;flex:none;border-radius:22px;display:flex;align-items:center;justify-content:center;color:rgba(var(--ink),.92)!important}',
      '.ywim-btn svg{width:25px;height:25px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}',
      '.ywim-tt{flex:1;min-width:0;display:flex;align-items:center;gap:11px;padding:0 4px}',
      '.ywim-th{width:38px;height:38px;flex:none;border-radius:8px;background-color:rgba(var(--ink),.1);background-position:center;background-size:cover;box-shadow:0 4px 12px -6px rgba(0,0,0,.5)}',
      '.ywim-tx{flex:1;min-width:0}',
      '.ywim-tx b{display:block;font-family:' + SERIF + ';font-size:16px;line-height:1.3;font-weight:700;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.ywim-tx span{display:block;margin-top:1px;font-size:12.5px;line-height:1.35;color:rgba(var(--ink),.64);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.ywim.im-wide .ywim-tt,.ywim.im-empty .ywim-tt{visibility:hidden}',
      '.ywim.im-hid .ywim-top{opacity:0;transform:translate3d(0,-10px,0);pointer-events:none}',
      // 下面的控制
      '.ywim-bot{position:absolute;left:0;right:0;bottom:0;z-index:5;padding:0 calc(26px + var(--sr)) calc(var(--bb) + 8px) calc(26px + var(--sl));transition:opacity .35s ease,transform .35s ease}',
      '.ywim.im-wide .ywim-bot{position:static;width:min(calc(100% - 64px),360px);padding:0;pointer-events:auto}',
      '.ywim.im-hid .ywim-bot{opacity:0;transform:translate3d(0,10px,0);pointer-events:none!important}',
      '.ywim-pr{position:relative;height:28px;cursor:pointer;touch-action:pan-y;outline:none}',
      '.ywim-pb{position:absolute;left:0;right:0;top:12px;height:4px;border-radius:2px;background:rgba(var(--ink),.2);overflow:hidden;transition:transform .2s ease;transform-origin:50% 50%}',
      '.ywim-pr.drag .ywim-pb,.ywim-pr:focus-visible .ywim-pb{transform:scaleY(1.8)}',
      '.ywim-pf,.ywim-hl i{position:absolute;left:0;top:0;width:100%;height:100%;border-radius:2px;background:rgba(var(--ink),.92);transform:translate3d(-100%,0,0)}',
      '.ywim-tm{display:flex;justify-content:space-between;margin-top:-1px;font-size:11.5px;line-height:16px;font-variant-numeric:tabular-nums;letter-spacing:.02em;color:rgba(var(--ink),.58)}',
      '.ywim-tr{display:flex;align-items:center;justify-content:center;gap:var(--tg,36px);margin-top:4px}',
      '.ywim-tr button{width:52px;height:52px;border-radius:26px;display:flex;align-items:center;justify-content:center;color:rgb(var(--ink))!important}',
      '.ywim-tr svg{width:30px;height:30px;fill:currentColor}',
      '.ywim-tr .pp{width:64px;height:64px;border-radius:32px}.ywim-tr .pp svg{width:42px;height:42px}',
      '.ywim-tr .pa{display:none}.ywim.im-playing .ywim-tr .pa{display:block}.ywim.im-playing .ywim-tr .pl{display:none}',
      '.ywim.im-short .ywim-tr button{width:44px;height:44px}.ywim.im-short .ywim-tr .pp{width:50px;height:50px}.ywim.im-short .ywim-tr svg{width:25px;height:25px}.ywim.im-short .ywim-tr .pp svg{width:34px;height:34px}',
      // 控制收起來之後留一條細線
      '.ywim-hl{position:absolute;left:calc(26px + var(--sl));right:calc(26px + var(--sr));bottom:calc(var(--bb) + 14px);height:2px;border-radius:1px;background:rgba(var(--ink),.13);overflow:hidden;opacity:0;transition:opacity .4s ease;z-index:4;pointer-events:none}',
      '.ywim.im-hid .ywim-hl{opacity:1}',
      '.ywim.im-wide .ywim-hl{right:auto;left:calc(var(--sl) + (var(--col) - min(var(--col) - 64px,360px))/2);width:min(calc(var(--col) - 64px),360px)}',
      // 一起聽：一顆小小的標記
      '.ywim-who{position:absolute;left:calc(var(--pl,26px) + var(--sl) - 4px);top:calc(var(--st) + 62px);z-index:5;display:none;align-items:center;gap:8px;max-width:calc(100% - 52px);height:30px;padding:0 12px 0 4px!important;border-radius:15px;font-size:12.5px;letter-spacing:.03em;color:rgba(var(--ink),.82)!important;background:rgba(var(--ink),.1)!important;transition:transform .4s cubic-bezier(.2,.9,.25,1),opacity .4s ease}',
      '.ywim.im-tg .ywim-who{display:flex}',
      '.ywim.im-wide .ywim-who{left:calc(var(--col) + var(--sl) + var(--pl,12px) - 4px);top:calc(var(--st) + 13px);max-width:calc(100% - var(--col) - 110px)}',
      '.ywim.im-hid:not(.im-wide) .ywim-who{transform:translate3d(0,-48px,0);opacity:.78}',
      '.ywim-who i{width:22px;height:22px;flex:none;border-radius:11px;display:flex;align-items:center;justify-content:center;font-style:normal;font-family:' + SERIF + ';font-size:11.5px;font-weight:700}',
      '.ywim-who span{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      // 回到目前
      '.ywim-back{position:absolute;left:50%;bottom:calc(var(--bb) + 156px);z-index:5;display:flex;align-items:center;gap:6px;height:36px;padding:0 16px 0 12px!important;border-radius:18px;font-size:13px;font-weight:600;letter-spacing:.05em;color:rgb(var(--ink))!important;background:var(--panel)!important;box-shadow:0 10px 26px -12px rgba(0,0,0,.5),inset 0 0 0 1px rgba(var(--ink),.12);opacity:0;pointer-events:none;transform:translate3d(-50%,10px,0);transition:opacity .28s ease,transform .32s cubic-bezier(.2,.9,.25,1),bottom .3s ease}',
      '.ywim.im-wide .ywim-back{left:calc(var(--sl) + var(--col) + (100% - var(--col) - var(--sl) - var(--sr))/2);bottom:calc(var(--bb) + 22px)}',
      '.ywim.im-hid .ywim-back{bottom:calc(var(--bb) + 34px)}',
      '.ywim.im-brw .ywim-back{opacity:1;pointer-events:auto;transform:translate3d(-50%,0,0)}',
      '.ywim-back svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;transition:transform .3s ease}',
      '.ywim-back.dn svg{transform:rotate(180deg)}.ywim-back.here svg{display:none}.ywim-back.here{padding-left:16px!important}',
      // 提示
      '.ywim-toast{position:absolute;left:50%;bottom:calc(var(--bb) + 204px);z-index:8;max-width:calc(100% - 60px);padding:9px 16px;border-radius:16px;font-size:13px;line-height:1.45;text-align:center;color:rgb(var(--ink));background:var(--panel);box-shadow:0 10px 26px -12px rgba(0,0,0,.5),inset 0 0 0 1px rgba(var(--ink),.1);opacity:0;pointer-events:none;transform:translate3d(-50%,8px,0);transition:opacity .3s ease,transform .3s ease}',
      '.ywim-toast.on{opacity:1;transform:translate3d(-50%,0,0)}',
      // 選單
      '.ywim-menu{position:absolute;right:calc(10px + var(--sr));top:calc(var(--st) + 58px);z-index:9;width:min(304px,calc(100% - 20px - var(--sl) - var(--sr)));max-height:calc(100% - var(--st) - 70px - var(--sb));overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;scrollbar-width:none;box-sizing:border-box;padding:6px 16px 8px;border-radius:22px;color:rgb(var(--ink));background:var(--panel);box-shadow:0 24px 60px -20px rgba(0,0,0,.6),inset 0 0 0 1px rgba(var(--ink),.1);opacity:0;visibility:hidden;transform:translate3d(0,-8px,0) scale(.97);transform-origin:100% 0;transition:opacity .2s ease,transform .26s cubic-bezier(.2,.9,.25,1),visibility .26s}',
      '.ywim-menu::-webkit-scrollbar{display:none}',
      '.ywim-menu.on{opacity:1;visibility:visible;transform:none}',
      '.ywim-mr{display:flex;align-items:center;gap:12px;min-height:54px;padding:8px 0;box-sizing:border-box}',
      '.ywim-mr+.ywim-mr{box-shadow:inset 0 1px 0 rgba(var(--ink),.09)}',
      '.ywim-mr.col{flex-direction:column;align-items:stretch;gap:9px;padding:12px 0 14px}',
      '.ywim-ml{flex:1;min-width:0;font-size:14.5px;line-height:1.4;letter-spacing:.02em}',
      '.ywim-ml small{display:none;margin-top:1px;font-size:11.5px;color:rgba(var(--ink),.5)}',
      '.ywim-mr.off .ywim-ml small{display:block}.ywim-mr.off .ywim-sw{opacity:.35;pointer-events:none}',
      '.ywim-seg{display:flex;flex:none;padding:3px;border-radius:13px;background:rgba(var(--ink),.09);box-shadow:inset 0 1.5px 3px rgba(0,0,0,.22)}',
      '.ywim-seg button{min-width:38px;height:30px;padding:0 9px!important;border-radius:10px;font-size:13px;color:rgba(var(--ink),.72)!important}',
      '.ywim-seg button[aria-pressed="true"]{color:var(--base)!important;background:rgba(var(--ink),.94)!important;font-weight:600}',
      '.ywim-seg>.wk-cap{border-radius:10px!important;background:rgba(var(--ink),.94)!important;box-shadow:none!important}',
      '.ywim-seg.sz button:nth-child(1){font-size:11.5px}.ywim-seg.sz button:nth-child(3){font-size:15px}.ywim-seg.sz button:nth-child(4){font-size:16.5px}',
      '.ywim-sw{position:relative;width:46px;height:28px;flex:none;border-radius:14px;background:rgba(var(--ink),.18)!important;box-shadow:inset 0 2px 4px rgba(0,0,0,.26);transition:background .25s ease}',
      '.ywim-sw::after{content:"";position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:11px;background:rgba(var(--ink),.95);box-shadow:0 2px 5px -2px rgba(0,0,0,.55);transition:transform .42s var(--wk-spring,cubic-bezier(.2,.9,.25,1)),background .25s}',
      '.ywim-sw[aria-checked="true"]{background:rgba(var(--ink),.92)!important}.ywim-sw[aria-checked="true"]::after{transform:translate3d(18px,0,0);background:var(--base)}',
      '.ywim-chips{display:grid;grid-template-columns:1fr 1fr;gap:8px}',
      '.ywim-chips button{display:flex;align-items:center;gap:9px;height:40px;padding:0 10px!important;border-radius:13px;font-size:13.5px;letter-spacing:.02em;color:rgba(var(--ink),.8)!important;box-shadow:inset 0 0 0 1px rgba(var(--ink),.13)}',
      '.ywim-chips button[aria-pressed="true"]{color:rgb(var(--ink))!important;box-shadow:inset 0 0 0 1.5px rgba(var(--ink),.86);font-weight:600}',
      '.ywim-chips i{width:20px;height:20px;flex:none;border-radius:10px;box-shadow:inset 0 0 0 1px rgba(var(--ink),.22)}',
      '.ywim button:focus-visible,.ywim-pr:focus-visible{outline:2px solid rgba(var(--ink),.75);outline-offset:2px}',
      // 開著的時候底下的播放器不畫、不動
      'html.yw-im-on #mroot{visibility:hidden!important}html.yw-im-on #mroot *{animation-play-state:paused!important}',
      '@media (prefers-reduced-motion:reduce){.ywim{transition:opacity .2s ease;transform:none}.ywim-bg canvas{animation:none!important}.ywim-cov{transition:none}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function hx(h) { h = String(h || '').replace('#', ''); if (h.length === 3) h = h.replace(/(.)/g, '$1$1'); var n = parseInt(h, 16); return isNaN(n) ? [58, 68, 96] : [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgbHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, h = 0, s = 0;
    if (d) { s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; }
    return [h, s, l];
  }
  function hslRgb(h, s, l) {
    function f(p, q, t) { if (t < 0) t += 1; if (t > 1) t -= 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }
    if (!s) { var v = Math.round(l * 255); return [v, v, v]; }
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    return [Math.round(f(p, q, h + 1 / 3) * 255), Math.round(f(p, q, h) * 255), Math.round(f(p, q, h - 1 / 3) * 255)];
  }
  function css3(c) { return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; }
  function picUrl(u, n) { return String(u || '').replace(/^http:\/\//, 'https://').split('?')[0].replace(/["\\()\s]/g, '') + '?param=' + n + 'y' + n; }
  function fmt(sec) { sec = Math.max(0, Math.floor(sec || 0)); var m = Math.floor(sec / 60), r = sec % 60; return m + ':' + (r < 10 ? '0' : '') + r; }

  function immersive(inst) {
    var LS = 'warmth.music.immersive';
    var cfg = { fs: 1, font: 'sans', tr: true, roma: false, bg: 'flow', auto: false };
    try { var sv = JSON.parse(lsGet(LS) || 'null'); if (sv && typeof sv === 'object') Object.keys(cfg).forEach(function (k) { if (typeof sv[k] === typeof cfg[k]) cfg[k] = sv[k]; }); } catch (e) { /* 略過 */ }
    cfg.fs = clamp(Math.round(cfg.fs), 0, 3);
    if (['flow', 'tone', 'ink', 'paper'].indexOf(cfg.bg) < 0) cfg.bg = 'flow';
    function save() { lsSet(LS, JSON.stringify(cfg)); }

    var im = { open: false, so: null, key: '', model: null, kind: 'idle', playing: null, ctl: true, menu: false, tg: null, say: null, toast: '', wide: false, geo: null };
    var root = null, E = {}, view = null, raf = 0, hideT = 0, pollT = 0, closeT = 0, mq = null;
    var clk = { t: null, last: 0, pos: -1, cur: null, at: 0 }, seekHold = null, scrub = { on: false, t: 0, rect: null };
    var wl = null, wlBusy = false, last = { sec: -1, px: -9, dur: -1 };
    try { mq = window.matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) { mq = null; }

    function calm() { var s = inst.state; return !!(s.fx && s.fx.reduce) || !!(mq && mq.matches) || lsGet('warmth.lowpower') === '1'; }
    function lite() { return document.documentElement.classList.contains('wk-lite') || lsGet('yw_fx') === 'lite'; }

    // ---------- 畫面 ----------
    function mount() {
      if (root) return;
      imCss();
      root = mk('div', 'ywim');
      root.setAttribute('role', 'dialog');
      root.setAttribute('aria-modal', 'true');
      root.setAttribute('tabindex', '-1');
      root.setAttribute('aria-label', T('title'));
      root.setAttribute('data-no-hans', '');
      root.innerHTML =
        '<i class="ywim-probe" aria-hidden="true"></i>' +
        '<div class="ywim-bg" aria-hidden="true"></div>' +
        '<div class="ywim-ly"></div>' +
        '<div class="ywim-plain" tabindex="0"></div>' +
        '<div class="ywim-msg2"></div>' +
        '<div class="ywim-side">' +
          '<div class="ywim-hero"><div class="ywim-cov"></div><b class="ywim-ht"></b><span class="ywim-ha"></span><span class="ywim-msg"></span><button type="button" class="ywim-retry">' + esc(T('retry')) + '</button></div>' +
          '<div class="ywim-bot">' +
            '<div class="ywim-pr" role="slider" tabindex="0" aria-label="' + esc(T('pos')) + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="ywim-pb"><div class="ywim-pf"></div></div></div>' +
            '<div class="ywim-tm"><span class="c">0:00</span><span class="d">0:00</span></div>' +
            '<div class="ywim-tr"><button type="button" class="pv" aria-label="' + esc(T('prev')) + '">' + IC.prev + '</button><button type="button" class="pp" aria-label="' + esc(T('play')) + '">' + IC.pp + '</button><button type="button" class="nx" aria-label="' + esc(T('next')) + '">' + IC.next + '</button></div>' +
          '</div>' +
        '</div>' +
        '<div class="ywim-top"><button type="button" class="ywim-btn cl" aria-label="' + esc(T('close')) + '">' + IC.down + '</button><div class="ywim-tt"><div class="ywim-th"></div><div class="ywim-tx"><b></b><span></span></div></div><button type="button" class="ywim-btn mn" aria-label="' + esc(T('menu')) + '" aria-haspopup="true" aria-expanded="false">' + IC.aa + '</button></div>' +
        '<button type="button" class="ywim-who" aria-label="' + esc(T('room')) + '"><i></i><span></span></button>' +
        '<button type="button" class="ywim-back">' + IC.up + '<span>' + esc(T('back')) + '</span></button>' +
        '<div class="ywim-hl" aria-hidden="true"><i></i></div>' +
        '<div class="ywim-toast" role="status"></div>' +
        '<div class="ywim-menu" role="group" aria-label="' + esc(T('menu')) + '"></div>';
      document.body.appendChild(root);
      function q(s) { return root.querySelector(s); }
      E = { probe: q('.ywim-probe'), bg: q('.ywim-bg'), ly: q('.ywim-ly'), plain: q('.ywim-plain'), msg: q('.ywim-msg'), msg2: q('.ywim-msg2'), cov: q('.ywim-cov'), ht: q('.ywim-ht'), ha: q('.ywim-ha'),
        retry: q('.ywim-retry'), bot: q('.ywim-bot'), pr: q('.ywim-pr'), pf: q('.ywim-pf'), tc: q('.ywim-tm .c'), td: q('.ywim-tm .d'), pp: q('.ywim-tr .pp'), top: q('.ywim-top'), th: q('.ywim-th'),
        tb: q('.ywim-tx b'), ta: q('.ywim-tx span'), mn: q('.ywim-btn.mn'), who: q('.ywim-who'), whoI: q('.ywim-who i'), whoT: q('.ywim-who span'), back: q('.ywim-back'), hl: q('.ywim-hl i'), toast: q('.ywim-toast'), menu: q('.ywim-menu') };

      view = createView(E.ly, {
        anchor: function (h) { return h * (im.wide ? (h < 500 ? 0.45 : 0.42) : 0.4); },
        seekLabel: T('seek'),
        onSeek: function (t) { seekTo(t); poke(); },
        onTap: function () { if (im.menu) { setMenu(false); return; } setCtl(!im.ctl); },
        onBrowse: function (on) {
          root.classList.toggle('im-brw', on);
          if (on) { var d = view.dir(); E.back.classList.toggle('dn', d > 0); E.back.classList.toggle('here', d === 0); }
        }
      });

      q('.ywim-btn.cl').addEventListener('click', function () { close(); });
      E.mn.addEventListener('click', function (e) { e.stopPropagation(); setMenu(!im.menu); });
      q('.ywim-tr .pv').addEventListener('click', function () { inst.prev(); poke(); });
      q('.ywim-tr .nx').addEventListener('click', function () { inst.next(false); poke(); });
      E.pp.addEventListener('click', function () {
        var so = inst.song(inst.state.cur);
        if (!so) { inst.play(inst.state.queue[0] || 1, inst.state.queue); return; }
        inst.setState({ playing: !inst.state.playing });
        poke();
      });
      E.back.addEventListener('click', function () { view.resume(); poke(); });
      E.who.addEventListener('click', function () {
        if (!inst.state.together) return;
        close();
        try { inst.setRoom({ open: true, min: false, tab: inst.state.room.tab }); } catch (e) { /* 略過 */ }
      });
      E.retry.addEventListener('click', retry);
      E.plain.addEventListener('click', function () { if (im.menu) { setMenu(false); return; } setCtl(!im.ctl); });
      root.addEventListener('click', function (e) {
        if (im.menu && !E.menu.contains(e.target) && !E.mn.contains(e.target)) { setMenu(false); return; }
        if (e.target === root || e.target === E.msg2 || (e.target.closest && e.target.closest('.ywim-bg'))) setCtl(!im.ctl);
      });
      E.menu.addEventListener('click', onMenu);
      scrubInit();
      swipeInit();
    }

    // ---------- 版面：直向手機／橫向與平板 ----------
    function layout() {
      if (!root) return;
      var w = window.innerWidth, h = window.innerHeight, cs = getComputedStyle(E.probe);
      var st = parseFloat(cs.paddingTop) || 0, sb = parseFloat(cs.paddingBottom) || 0, sl = parseFloat(cs.paddingLeft) || 0, sr = parseFloat(cs.paddingRight) || 0;
      var wide = w >= 700 || (w > h && w >= 560), tablet = wide && h >= 600, short = h < 500;
      var fs = [24, 28, 32, 36][cfg.fs] * (tablet ? 1.3 : wide ? 0.86 : w < 360 ? 0.92 : 1);
      var col = wide ? Math.round(clamp((w - sl - sr) * (tablet && h > w ? 0.45 : 0.42), 250, 520)) : 0;
      var cov = wide ? Math.round(Math.min(col - (tablet ? 84 : 76), (h - st - sb) * (tablet ? 0.42 : 0.4))) : Math.round(Math.min(w * 0.62, h * 0.34, 300));
      im.wide = wide;
      im.geo = { w: w, h: h, st: st, sb: sb, bb: Math.max(sb, 20) };
      root.classList.toggle('im-wide', wide);
      root.classList.toggle('im-short', short);
      var S = root.style;
      S.setProperty('--fs', fs.toFixed(1) + 'px');
      S.setProperty('--col', col + 'px');
      S.setProperty('--cov', cov + 'px');
      S.setProperty('--pl', (wide ? (tablet ? 20 : 10) : 26) + 'px');
      S.setProperty('--pr', (wide ? (tablet ? 48 : 30) : 26) + 'px');
      S.setProperty('--hts', (tablet ? 26 : short ? 17 : 22) + 'px');
      S.setProperty('--has', (tablet ? 15 : short ? 13 : 14) + 'px');
      S.setProperty('--sg', (short ? 10 : 26) + 'px');
      S.setProperty('--tg', (short ? 22 : 36) + 'px');
      fades();
    }
    // 歌詞上下淡出的範圍：有控制列的時候讓開
    function fades() {
      if (!view || !im.geo) return;
      var g = im.geo, H = g.h, tgOn = !!im.tg;
      if (im.wide) { view.setFade(g.st + (tgOn ? 38 : 0), g.st + (tgOn ? 96 : 64), H - g.sb - 70, H - g.sb); return; }
      if (im.ctl) view.setFade(g.st + (tgOn ? 84 : 46), g.st + (tgOn ? 138 : 104), H - g.bb - 196, H - g.bb - 130);
      else view.setFade(g.st + (tgOn ? 34 : 0), g.st + (tgOn ? 92 : 64), H - g.bb - 96, H - g.bb - 22);
    }

    // ---------- 時間 ----------
    function rawTime(now) {
      var s = inst.state, so = im.so;
      if (!so) return 0;
      if (scrub.on) return scrub.t;
      var n = inst._ncm, au = n && n.au;
      if (so.ncm && au && n.src && n.src() === so.ncm && au.readyState >= 2 && !au.paused && !au.seeking && isFinite(au.currentTime)) return au.currentTime;
      if (s.pos !== clk.pos || s.cur !== clk.cur) { clk.pos = s.pos; clk.cur = s.cur; clk.at = now; }
      if (!s.playing || s.seeking) return s.pos;
      return s.pos + Math.min(0.3, (now - clk.at) / 1000);
    }
    // 平順的時鐘：聲音的 currentTime 一跳一跳的也不會抖，差太多（拖進度、換歌）就直接對齊
    function clock(now) {
      var s = inst.state, raw = rawTime(now), run = s.playing && !s.seeking && !scrub.on;
      if (seekHold) {
        var el = (now - seekHold.at) / 1000, exp = seekHold.t + (run ? el : 0);
        if (el > 1.2 || Math.abs(raw - exp) < 0.45) seekHold = null; else raw = exp;
      }
      if (!run || clk.t == null) { clk.t = raw; clk.last = now; return raw; }
      var dt = Math.min(0.1, (now - clk.last) / 1000), pred = clk.t + dt, err = raw - pred;
      clk.last = now;
      clk.t = Math.abs(err) > 0.35 ? raw : pred + err * Math.min(1, dt * 5);
      return clk.t;
    }
    // 跳到某一秒（播放器的歌詞格也用這個：inst.seekExact）
    function seekSong(so, t, keep) {
      if (!so) return -1;
      t = clamp(t, 0, Math.max(0, (so.d || 0) - 0.5));
      var n = inst._ncm, au = n && n.au, mine = so.ncm && au && n.src && n.src() === so.ncm;
      inst.setState({ pos: t, playing: keep ? !!inst.state.playing : true, seeking: false });
      // 聲音自己先跳過去（暫停中、或差不到 1.2 秒的小跳，播放器本身不會動聲音）
      if (mine && au.readyState >= 1) { try { au.currentTime = t; } catch (e) { /* 略過 */ } }
      if (so.ncm) { try { inst.step(); } catch (e) { /* 略過 */ } }
      return t;
    }
    inst.seekExact = function (t, keep) { return seekSong(inst.song(inst.state.cur) || null, t, keep); };
    function seekTo(t, keep) {
      t = seekSong(im.so, t, keep);
      if (t < 0) return;
      seekHold = { t: t, at: performance.now() };
      clk.t = t; clk.last = performance.now();
      kick();
    }

    // ---------- 每一格：只動正在唱的字和進度條 ----------
    function kick() { if (!raf && im.open && !document.hidden) raf = requestAnimationFrame(frame); }
    function frame() {
      raf = 0;
      if (!im.open || document.hidden) return;
      var now = performance.now(), s = inst.state, t = clock(now), so = im.so, run = !!(so && s.playing && !s.seeking);
      try {
        if (im.kind === 'word' || im.kind === 'line') view.update(t, run);
        progress(t, so ? so.d || 0 : 0);
      } catch (e) { console.warn('[music-lyrics]', e); }
      if (run || scrub.on || seekHold) raf = requestAnimationFrame(frame);
    }
    function progress(t, dur) {
      var p = dur > 0 ? clamp(t / dur, 0, 1) : 0, w = im.geo ? im.geo.w : 390, px = Math.round(p * w * 2);
      if (px !== last.px) {
        last.px = px;
        var tf = 'translate3d(' + ((p - 1) * 100).toFixed(2) + '%,0,0)';
        E.pf.style.transform = tf;
        E.hl.style.transform = tf;
      }
      var sec = Math.floor(t);
      if (sec !== last.sec || dur !== last.dur) {
        last.sec = sec; last.dur = dur;
        E.tc.textContent = fmt(t);
        E.td.textContent = '-' + fmt(Math.max(0, dur - t));
        E.pr.setAttribute('aria-valuenow', String(Math.round(p * 100)));
        E.pr.setAttribute('aria-valuetext', fmt(t) + ' / ' + fmt(dur));
      }
    }

    // ---------- 進度條：拖著找位置 ----------
    function scrubInit() {
      var pr = E.pr, pid = null;
      function at(e) { var r = scrub.rect; return clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1) * ((im.so && im.so.d) || 0); }
      pr.addEventListener('pointerdown', function (e) {
        if (e.button > 0 || !im.so) return;
        pid = e.pointerId;
        try { pr.setPointerCapture(pid); } catch (x) { /* 略過 */ }
        scrub.rect = pr.getBoundingClientRect();
        scrub.on = true; scrub.t = at(e);
        pr.classList.add('drag');
        inst.setState({ seeking: true });
        poke(); kick();
      });
      pr.addEventListener('pointermove', function (e) { if (scrub.on && e.pointerId === pid) { scrub.t = at(e); kick(); } });
      function up(e) {
        if (!scrub.on || e.pointerId !== pid) return;
        var t = e.type === 'pointerup' ? at(e) : scrub.t;
        scrub.on = false; pid = null;
        pr.classList.remove('drag');
        if (e.type === 'pointerup') seekTo(t, true); else inst.setState({ seeking: false });
        poke();
      }
      pr.addEventListener('pointerup', up);
      pr.addEventListener('pointercancel', up);
      pr.addEventListener('keydown', function (e) {
        if (!im.so) return;
        var d = e.key === 'ArrowRight' ? 5 : e.key === 'ArrowLeft' ? -5 : 0;
        if (!d) return;
        e.preventDefault();
        seekTo(clock(performance.now()) + d, true);
        poke();
      });
    }
    // 上面那一列往下拉：收起來
    function swipeInit() {
      var d = null;
      E.top.addEventListener('pointerdown', function (e) { if (e.button > 0) return; d = { id: e.pointerId, y: e.clientY, t: performance.now() }; });
      E.top.addEventListener('pointermove', function (e) { if (d && e.pointerId === d.id && e.clientY - d.y > 64) { d = null; close(); } });
      E.top.addEventListener('pointerup', function () { d = null; });
      E.top.addEventListener('pointercancel', function () { d = null; });
    }

    // ---------- 控制列：播放時 4 秒後自己收起來 ----------
    function setCtl(on) {
      on = !!on;
      if (im.ctl !== on) { im.ctl = on; root.classList.toggle('im-hid', !on); if (!on) setMenu(false); fades(); }
      arm();
    }
    function arm() {
      clearTimeout(hideT);
      if (!im.open || !im.ctl) return;
      var timed = im.kind === 'word' || im.kind === 'line' || im.kind === 'plain';
      if (!inst.state.playing || im.menu || scrub.on || !timed) return;
      hideT = setTimeout(function () {
        if (!im.open || !im.ctl) return;
        var a = document.activeElement, kb = false;
        try { kb = !!(a && a !== root && root.contains(a) && a.matches(':focus-visible')); } catch (e) { kb = false; }
        if (inst.state.playing && !im.menu && !scrub.on && !kb) setCtl(false); else arm();
      }, 4000);
    }
    function poke() { if (!im.ctl) setCtl(true); else arm(); }

    // ---------- 選單 ----------
    function buildMenu() {
      function seg(k, cls, items) { return '<div class="ywim-seg ' + cls + '" data-k="' + k + '" data-wk-capsule="ywim-' + k + '">' + items.map(function (x) { return '<button type="button" data-v="' + x[0] + '" aria-pressed="false">' + esc(x[1]) + '</button>'; }).join('') + '</div>'; }
      function sw(k, label, hint) { return '<div class="ywim-mr" data-row="' + k + '"><span class="ywim-ml">' + esc(label) + (hint ? '<small>' + esc(hint) + '</small>' : '') + '</span><button type="button" class="ywim-sw" role="switch" data-sw="' + k + '" aria-checked="false" aria-label="' + esc(label) + '"></button></div>'; }
      var sw4 = { flow: 'linear-gradient(135deg,#7a5ea8,#2f6f8f 55%,#c9785a)', tone: 'linear-gradient(160deg,#3d5a80,#293241)', ink: '#0d0e11', paper: '#f2efe8' };
      E.menu.innerHTML =
        '<div class="ywim-mr"><span class="ywim-ml">' + esc(T('size')) + '</span>' + seg('fs', 'sz', [[0, T('s0')], [1, T('s1')], [2, T('s2')], [3, T('s3')]]) + '</div>' +
        '<div class="ywim-mr"><span class="ywim-ml">' + esc(T('font')) + '</span>' + seg('font', '', [['sans', T('sans')], ['serif', T('serif')]]) + '</div>' +
        sw('tr', T('tr'), T('trNone')) + sw('roma', T('roma')) +
        '<div class="ywim-mr col"><span class="ywim-ml">' + esc(T('bg')) + '</span><div class="ywim-chips" data-k="bg">' + ['flow', 'tone', 'ink', 'paper'].map(function (k) { return '<button type="button" data-v="' + k + '" aria-pressed="false"><i style="background:' + sw4[k] + '"></i>' + esc(T(k)) + '</button>'; }).join('') + '</div></div>' +
        sw('auto', T('auto'));
    }
    function paintMenu() {
      if (!E.menu.firstChild) { buildMenu(); try { if (window.WKMotion && WKMotion.scan) setTimeout(WKMotion.scan, 0); } catch (e) {} }
      Array.prototype.forEach.call(E.menu.querySelectorAll('[data-k]'), function (g) {
        var k = g.getAttribute('data-k');
        Array.prototype.forEach.call(g.querySelectorAll('button[data-v]'), function (b) { b.setAttribute('aria-pressed', String(String(cfg[k]) === b.getAttribute('data-v'))); });
      });
      var M = im.model || {};
      Array.prototype.forEach.call(E.menu.querySelectorAll('[data-sw]'), function (b) {
        var k = b.getAttribute('data-sw'), row = b.parentNode, has = k === 'tr' ? !!M.hasTr : k === 'roma' ? !!M.hasRoma : true;
        b.setAttribute('aria-checked', String(!!cfg[k] && has));
        row.classList.toggle('off', !has);
        if (k === 'roma') row.style.display = has ? '' : 'none';
      });
    }
    function setMenu(on) {
      on = !!on;
      if (im.menu === on) return;
      im.menu = on;
      if (on) paintMenu();
      E.menu.classList.toggle('on', on);
      E.mn.setAttribute('aria-expanded', String(on));
      arm();
    }
    function onMenu(e) {
      var b = e.target.closest ? e.target.closest('button') : null;
      if (!b) return;
      var sk = b.getAttribute('data-sw'), g = b.parentNode, k = g.getAttribute('data-k');
      if (sk) cfg[sk] = !cfg[sk];
      else if (k === 'fs') cfg.fs = +b.getAttribute('data-v');
      else if (k) cfg[k] = b.getAttribute('data-v');
      else return;
      save();
      paintMenu();
      apply(sk || k);
    }
    function apply(what) {
      root.classList.toggle('im-serif', cfg.font === 'serif');
      var c = calm(), lt = lite();
      root.classList.toggle('im-calm', c || lt);
      if (what === 'bg') scene(true);
      if (what === 'fs' || what === 'font') layout();
      view.set({ tr: cfg.tr, roma: cfg.roma, calm: c, fill: !lt, soft: 0.75, remeasure: what === 'fs' || what === 'font' });
    }

    // ---------- 背景：封面縮到很小再放大（等於模糊過），顏色壓暗到白字看得清楚 ----------
    var bg = { key: '', cv: null, corsBad: false };
    function soften(cv, g, r) {
      var tmp = mk('canvas'); tmp.width = cv.width; tmp.height = cv.height;
      tmp.getContext('2d').drawImage(cv, 0, 0);
      var o = [[-r, 0], [r, 0], [0, -r], [0, r], [-r * 0.7, -r * 0.7], [r * 0.7, -r * 0.7], [-r * 0.7, r * 0.7], [r * 0.7, r * 0.7]];
      for (var i = 0; i < o.length; i++) { g.globalAlpha = 1 / (i + 2); g.drawImage(tmp, o[i][0], o[i][1]); }
      g.globalAlpha = 1;
    }
    /** 回傳 { cv, avg }：img＝封面（可以是 null），pal＝[c0,c1,c2]，light＝紙白 */
    function texture(img, pal, light) {
      var N = 128, T0 = 12, cv = mk('canvas'), t = mk('canvas'), m = mk('canvas'), avg = null, readable = false;
      cv.width = cv.height = N; t.width = t.height = T0; m.width = m.height = 48;
      var g = cv.getContext('2d'), tg = t.getContext('2d'), mg = m.getContext('2d');
      if (img) { try { tg.drawImage(img, 0, 0, T0, T0); } catch (e) { img = null; } }
      if (!img) {
        var a = pal[0], b = pal[1], c = pal[2] || pal[1];
        tg.fillStyle = a; tg.fillRect(0, 0, T0, T0);
        var g1 = tg.createRadialGradient(T0 * 0.78, T0 * 0.2, 0, T0 * 0.78, T0 * 0.2, T0 * 0.8); g1.addColorStop(0, b); g1.addColorStop(1, 'rgba(0,0,0,0)');
        tg.fillStyle = g1; tg.fillRect(0, 0, T0, T0);
        var g2 = tg.createRadialGradient(T0 * 0.15, T0 * 0.9, 0, T0 * 0.15, T0 * 0.9, T0 * 0.7); g2.addColorStop(0, c); g2.addColorStop(1, 'rgba(0,0,0,0)');
        tg.globalAlpha = 0.8; tg.fillStyle = g2; tg.fillRect(0, 0, T0, T0); tg.globalAlpha = 1;
      }
      // 讀得到像素（封面有開放跨網域，或是自己畫的）：一格一格把亮度、彩度調到剛好
      // 亮度用真正的相對亮度算（黃色、青色看起來比數字亮很多），深色背景上限 0.16，白字對比 4.5 以上
      try {
        var id = tg.getImageData(0, 0, T0, T0), px = id.data, i, mn = 1, mx = 0, sr = 0, sg = 0, sb = 0, hs, ys = [];
        var lin = function (v) { return Math.pow(v / 255, 2.2); }, lum = function (r, g2, b2) { return 0.2126 * lin(r) + 0.7152 * lin(g2) + 0.0722 * lin(b2); };
        for (i = 0; i < px.length; i += 4) { var y0 = Math.pow(lum(px[i], px[i + 1], px[i + 2]), 1 / 2.2); ys.push(y0); if (y0 < mn) mn = y0; if (y0 > mx) mx = y0; }
        var span = Math.max(0.16, mx - mn);
        for (i = 0; i < px.length; i += 4) {
          hs = rgbHsl(px[i], px[i + 1], px[i + 2]);
          var nl = clamp((ys[i / 4] - mn) / span, 0, 1), Sx = light ? Math.min(0.26, hs[1] * 0.6) : Math.min(0.62, hs[1] < 0.07 ? hs[1] : hs[1] * 1.08 + 0.03);
          var Yt = light ? 0.76 + 0.13 * nl : 0.022 + 0.138 * Math.pow(nl, 1.15);
          var c0 = hslRgb(hs[0], Sx, light ? 0.86 : 0.5), k = Yt / Math.max(0.004, lum(c0[0], c0[1], c0[2]));
          var o = [0, 1, 2].map(function (j) { return Math.round(255 * Math.pow(clamp(lin(c0[j]) * k, 0, 1), 1 / 2.2)); });
          px[i] = o[0]; px[i + 1] = o[1]; px[i + 2] = o[2]; px[i + 3] = 255;
          sr += o[0]; sg += o[1]; sb += o[2];
        }
        tg.putImageData(id, 0, 0);
        var cnt = px.length / 4;
        avg = [Math.round(sr / cnt), Math.round(sg / cnt), Math.round(sb / cnt)];
        readable = true;
      } catch (e) { readable = false; }
      mg.imageSmoothingEnabled = true; try { mg.imageSmoothingQuality = 'high'; } catch (e) { /* 略過 */ }
      mg.drawImage(t, 0, 0, 48, 48);
      g.imageSmoothingEnabled = true; try { g.imageSmoothingQuality = 'high'; } catch (e) { /* 略過 */ }
      g.drawImage(m, 0, 0, N, N);
      g.save(); g.globalAlpha = 0.5; g.translate(N / 2, N / 2); g.rotate(2.6); g.scale(1.55, 1.55); g.drawImage(m, -N / 2, -N / 2, N, N); g.restore();
      soften(cv, g, 6);
      if (!readable) {      // 讀不到像素：用混色把整張壓到同樣的亮度範圍
        if (light) { g.fillStyle = 'rgba(244,241,234,.76)'; g.fillRect(0, 0, N, N); }
        else { g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(112,112,118)'; g.fillRect(0, 0, N, N); g.globalCompositeOperation = 'screen'; g.fillStyle = 'rgb(22,23,29)'; g.fillRect(0, 0, N, N); g.globalCompositeOperation = 'source-over'; }
      }
      return { cv: cv, avg: avg };
    }
    function baseOf(so, light, avg) {
      if (cfg.bg === 'ink') return [13, 14, 17];
      if (light) return [242, 239, 232];
      if (avg) { var h = rgbHsl(avg[0], avg[1], avg[2]); return hslRgb(h[0], Math.min(0.5, h[1]), Math.min(0.14, h[2] * 0.8)); }
      var c = hx(so && so.c ? so.c[0] : '#3A4460'), k = rgbHsl(c[0], c[1], c[2]);
      return hslRgb(k[0], Math.min(0.45, k[1]), 0.12);
    }
    function scene(force) {
      if (!root) return;
      var so = im.so, st = cfg.bg, light = st === 'paper';
      var pal = so && so.c ? [so.c[0], so.c[1], so.c2 || so.c[1]] : ['#3A4460', '#5A4A6E', '#2F5D73'];
      var key = (so ? so.id : 0) + '|' + st + '|' + (st === 'tone' || !(so && so.pic) ? pal.join(',') : so.pic);
      if (key === bg.key && !force) return;
      if (key === bg.key && force && bg.cv) { motion(); return; }
      bg.key = key;
      root.classList.toggle('im-paper', light);
      function show(img) {
        if (bg.key !== key) return;
        var tx = texture(st === 'tone' ? null : img, pal, light), cv = tx.cv, old = bg.cv;
        root.style.setProperty('--base', css3(baseOf(so, light, tx.avg)));
        root.style.setProperty('--bgo', st === 'ink' ? '.34' : light ? '.9' : '1');
        cv.style.transform = 'rotate(' + ((so ? Math.abs(so.id) : 0) * 47 % 360) + 'deg)';
        E.bg.appendChild(cv);
        bg.cv = cv;
        motion();
        requestAnimationFrame(function () { requestAnimationFrame(function () { cv.classList.add('on'); }); });
        if (old) { old.classList.add('old'); old.classList.remove('on'); setTimeout(function () { if (old.parentNode) old.parentNode.removeChild(old); }, 1500); }
      }
      if (st !== 'tone' && so && so.pic) {
        var load = function () {
          var x = new Image(), cors = !bg.corsBad;
          if (cors) x.crossOrigin = 'anonymous';
          x.onload = function () { show(x); };
          x.onerror = function () { if (cors) { bg.corsBad = true; load(); } else show(null); };
          x.src = picUrl(so.pic, 200);
        };
        load();
      } else show(null);
    }
    function motion() { if (bg.cv) bg.cv.classList.toggle('mv', cfg.bg === 'flow' && !calm() && !lite()); }

    // ---------- 歌、歌詞、一起聽、提示 ----------
    function coverCss(so, n) {
      var base = '';
      try { base = inst.cover(so); } catch (e) { base = ''; }
      return so && so.pic && n ? 'center / cover no-repeat url("' + picUrl(so.pic, n) + '"), ' + base : base;
    }
    function setSong(so) {
      im.so = so;
      clk.t = null; seekHold = null; last.sec = -1; last.px = -9;
      var t = so ? so.t : T('idle'), a = so ? (so.a || []).join(' / ') : '';
      E.tb.textContent = t; E.ta.textContent = a;
      E.ht.textContent = t; E.ha.textContent = so ? a + (so.al ? ' — ' + so.al : '') : '';
      E.cov.style.background = so ? coverCss(so, im.wide && window.innerHeight >= 600 ? 600 : 0) : '';
      E.th.style.background = so ? coverCss(so, 0) : '';
      scene();
    }
    function setModel() {
      var so = im.so, M = build(so, { gap: 7, intro: 5 });
      im.model = M; im.kind = M.kind;
      var timed = M.kind === 'word' || M.kind === 'line', empty = !timed && M.kind !== 'plain';
      root.classList.toggle('im-empty', empty);
      root.classList.toggle('im-isplain', M.kind === 'plain');
      root.classList.toggle('im-err', M.kind === 'error');
      root.classList.toggle('im-kline', M.kind === 'line');
      var msg = empty ? T(M.kind) : '';
      E.msg.textContent = msg; E.msg2.textContent = msg;
      if (M.kind === 'plain') {
        E.plain.textContent = '';
        var nt = mk('p', 'ywim-pn'); nt.textContent = T('plain'); E.plain.appendChild(nt);
        var cr = [];
        M.plain.forEach(function (x) { if (isCredit(x, true)) { cr.push(x); return; } var p = mk('p'); p.textContent = x; E.plain.appendChild(p); });
        if (cr.length) { var cp = mk('p', 'ywim-pn ywim-pc'); cp.textContent = cr.join('\n'); E.plain.appendChild(cp); }
        E.plain.scrollTop = 0;
      }
      view.setModel(timed ? M : null);
      if (im.menu) paintMenu();
      if (empty && !im.ctl) setCtl(true);
      arm();
    }
    function retry() {
      var so = im.so, n = inst._ncm;
      if (!so || !so.ncm || !n || typeof n.call !== 'function' || so.lrLoaded === true) return;
      so.lrLoaded = true;
      sync();
      n.call('/api/lyric', { id: so.ncm }).then(function (d) {
        var rows = parseLrc(d && d.lrc, null).filter(function (x) { return x.text; }).map(function (x) { return [Math.round(x.t * 100) / 100, x.text]; });
        so.lr = rows.length ? rows : [[0, '♪']];
        so.lrRaw = d || null;
        inst.setState({});
      }).catch(function () { so.lrLoaded = false; sync(); });
    }
    function presence() {
      var s = inst.state, k = s.together || null, who = k && inst.WHO ? inst.WHO[k] : null, say = who && s.say ? String(s.say) : '';
      var sig = who ? k + '|' + say : '';
      if (sig === im.tg) return;
      var had = !!im.tg;
      im.tg = sig;
      root.classList.toggle('im-tg', !!who);
      if (who) {
        E.whoI.textContent = who.mark || '';
        E.whoI.style.background = who.color || 'rgba(255,255,255,.3)';
        E.whoI.style.color = who.ink || '#16121C';
        E.whoT.textContent = say ? '「' + say + '」' : T('withWho').replace('{n}', who.name || '');
      }
      if (had !== !!who) fades();
    }
    function toastSync() {
      var t = inst.state.toast, txt = t && t.on ? String(t.text || '') : '';
      if (txt === im.toast) return;
      im.toast = txt;
      if (txt) E.toast.textContent = txt;
      E.toast.classList.toggle('on', !!txt);
    }
    function sync() {
      if (!im.open || !root) return;
      var s = inst.state, so = inst.song(s.cur) || null;
      if (so !== im.so) { setSong(so); im.key = ''; }
      var key = keyOf(so);
      if (key !== im.key) { im.key = key; setModel(); }
      else if (so && so.c && bg.key && cfg.bg !== 'flow' && bg.key.indexOf(so.c.join(',')) < 0 && (cfg.bg === 'tone' || !so.pic)) scene();
      var pl = !!(so && s.playing);
      if (pl !== im.playing) {
        im.playing = pl;
        root.classList.toggle('im-playing', pl);
        root.classList.toggle('im-paused', !pl);
        E.pp.setAttribute('aria-label', T(pl ? 'pause' : 'play'));
        if (pl) arm(); else { clearTimeout(hideT); if (!im.ctl) setCtl(true); }
        wake();
      }
      presence();
      toastSync();
      kick();
    }

    // ---------- 螢幕不要暗掉 ----------
    function wake() {
      var want = im.open && !!inst.state.playing && !document.hidden;
      if (want && !wl && !wlBusy && navigator.wakeLock && navigator.wakeLock.request) {
        wlBusy = true;
        navigator.wakeLock.request('screen').then(function (lock) {
          wlBusy = false; wl = lock;
          try { lock.addEventListener('release', function () { if (wl === lock) wl = null; }); } catch (e) { /* 略過 */ }
          if (!(im.open && inst.state.playing && !document.hidden)) wake();
        }).catch(function () { wlBusy = false; });
      } else if (!want && wl) { var l = wl; wl = null; try { l.release().catch(function () {}); } catch (e) { /* 略過 */ } }
    }

    // ---------- 開、關 ----------
    function open() {
      if (im.open) return;
      mount();
      clearTimeout(closeT);
      im.open = true; inst.__imOpen = true;
      im.so = undefined; im.key = ''; im.playing = null; im.tg = null; im.toast = '';
      root.classList.add('im-mnt');
      im.ctl = true; root.classList.remove('im-hid');
      layout();
      apply('open');
      sync();
      view.measure();
      void root.offsetWidth;
      root.classList.add('im-in');
      closeT = setTimeout(function () { if (im.open) document.documentElement.classList.add('yw-im-on'); }, 460);
      clearInterval(pollT);
      pollT = setInterval(sync, 500);
      arm(); wake(); kick();
      try { root.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
    }
    function q1(s) { return root.querySelector(s); }
    function close() {
      if (!im.open) return;
      im.open = false; inst.__imOpen = false;
      clearInterval(pollT); clearTimeout(hideT); clearTimeout(closeT);
      if (scrub.on) { scrub.on = false; inst.setState({ seeking: false }); }
      setMenu(false);
      document.documentElement.classList.remove('yw-im-on');
      root.classList.remove('im-in');
      closeT = setTimeout(function () { if (!im.open) { root.classList.remove('im-mnt'); if (bg.cv) bg.cv.classList.remove('mv'); } }, 440);
      wake();
      try { rawSet.call(inst, {}); } catch (e) { /* 略過 */ }      // 底下的播放器補畫一次（開著的時候進度沒有重畫）
    }

    // 開著的時候，播放器每 250ms 的進度更新不用重畫整個模板（看不見），只記下數字
    var rawSet = inst.setState;
    // 播放中每 250ms 會有一次只改 pos／now 的 setState，原本每次都把整個畫面重畫一遍：
    //   沉浸歌詞開著 → 完全不重畫（這裡自己畫進度和歌詞）；
    //   首頁、全螢幕播放器、下方面板 → 一秒重畫一次就夠（迷你播放列的進度用 1 秒的 transition 接起來；播放器的時間本來就一秒跳一次，
    //     歌詞由 music-3d.js／這裡自己照時間畫，不靠重畫）。原本一秒四次整頁重畫，在手機上每次都會卡掉幾格，滑歌詞、滑清單時特別明顯；
    //   一起聽房間開著 → 照舊（房間裡的歌詞、計時靠它）；正在拖進度條 → 照舊。
    //   手指正在滑（首頁、清單、面板、歌詞格的原生捲動，含放手後的慣性）→ 先不重畫，停下來再補；最久拖 5 秒。
    var lastFull = 0, lastScr = 0;
    try { document.addEventListener('scroll', function () { lastScr = Date.now(); }, { passive: true, capture: true }); } catch (e) { /* 略過 */ }
    inst.setState = function (patch, cb) {
      if (patch && typeof patch === 'object') {
        var ks = Object.keys(patch), light = ks.length > 0;
        for (var i = 0; i < ks.length; i++) if (ks[i] !== 'pos' && ks[i] !== 'now') { light = false; break; }
        if (light) {
          var s0 = inst.state, nowMs = Date.now();
          if (im.open || (!(s0.room && s0.room.open) && !s0.seeking && (nowMs - lastFull < 950 || (nowMs - lastScr < 220 && nowMs - lastFull < 5000)))) {
            inst.state = Object.assign({}, s0, patch);
            if (typeof cb === 'function') cb();
            if (im.open) kick();
            return;
          }
          lastFull = nowMs;
        }
      }
      var r = rawSet.apply(this, arguments);
      if (im.open) { try { sync(); } catch (e) { console.warn('[music-lyrics]', e); } }
      return r;
    };
    // 放歌時自動進入（只有使用者自己點歌的時候；一起聽在選歌、邀請中不打擾）
    var rawPlay = inst.play;
    inst.play = function (id) {
      var r = rawPlay.apply(this, arguments);
      try {
        var s = inst.state;
        if (cfg.auto && !im.open && s.cur === id && s.playing && !s.inviting && s.sheet !== 'pick' && !(s.room && s.room.open)) setTimeout(function () { if (inst.state.cur === id) open(); }, 80);
      } catch (e) { /* 略過 */ }
      return r;
    };
    inst.openImmersive = open;
    inst.closeImmersive = close;

    // 外殼的返回手勢：先收沉浸歌詞
    var rawBack = W.handleBack;
    W.handleBack = function () { if (im.open) { close(); return true; } return typeof rawBack === 'function' ? rawBack.apply(this, arguments) : false; };
    document.addEventListener('keydown', function (e) {
      if (!im.open) return;
      if (e.key === 'Escape') { e.preventDefault(); if (im.menu) setMenu(false); else close(); }
    });
    document.addEventListener('visibilitychange', function () { if (!im.open) return; if (document.hidden) { wake(); } else { clk.t = null; wake(); sync(); kick(); } });
    var rsT = 0;
    window.addEventListener('resize', function () {
      if (!im.open) return;
      clearTimeout(rsT);
      rsT = setTimeout(function () { if (!im.open) return; layout(); view.measure(); last.px = -9; if (im.so) E.cov.style.background = coverCss(im.so, im.wide && window.innerHeight >= 600 ? 600 : 0); kick(); }, 60);
    });
    try { if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function () { if (im.open && view) view.measure(); }); } catch (e) { /* 略過 */ }
    document.addEventListener('warmth:lang', function () { if (im.open) close(); if (root && root.parentNode) root.parentNode.removeChild(root); root = null; view = null; bg.cv = null; bg.key = ''; });
  }
})();
