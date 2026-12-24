/* 聊天室的專屬氣泡（window.YWChatLook）：每一位可以有自己的一套，不影響別人；沒設的跟大家一樣。
 *
 * 存在 localStorage['warmth.chat.look'].bub：
 *   bub[角色代號] ＝ { q: { shape, mine, theirs, pkM, pkT } }（快速美化點的形狀與顏色）或 { b, s, n }（氣泡實驗室、工作室做的；s 是 look-kit.js 算好的成品）
 *   bub.all       ＝ 氣泡實驗室套給「所有聊天」的那一套；off: true ＝ 先收著（選了角色固定主題時），改回來就恢復
 * 誰說了算（前面的優先）：
 *   這位自己的 bub → 介面工作室「專屬設定」（warmth.os.skin 的 who）→ 角色固定主題／大正通信帖 → bub.all → 介面工作室給大家的氣泡 → 快速美化給大家的
 * 造型（郵票、撕紙、雲朵……）：b.shape／成品的 shape，快速美化是 shape: 's_<代號>'；輪廓與裝飾在 os/bubble-shapes.css，有人用到才載。
 * 畫法：在 .cr-room 加 class，顏色放在一條 CSS 規則的變數裡（os/chat-look.css），二十四種排版與角色主題都蓋得過；不在每則訊息上加東西。
 */
(function () {
  'use strict';
  var W = window.WOS, SKIN = 'warmth.os.skin';
  if (!W || !W.adapt || window.YWChatLook) return;
  var CT_DARK = /\bct-(velvet|trial|film|metro)\b/, CT_NIGHT = /\bct-(letter|campus|y2k)\b/, PHOTO = { curtain: 1, snow: 1, street: 1, grove: 1, chapel: 1, tide: 1 }, TAILS = { dot: 1, sharp: 1, corner: 1, beak: 1 };
  // 造型 → 種類：1＝有自己的輪廓（氣泡原本的底收起來）、0＝照氣泡原本的方框再加線條裝飾；後面是可以配的尾巴。跟 os/bubble-shapes.js 同一份（tools/look-test 會對）
  var SHAPE = { pill: '0 dot sharp', leaf: '0 dot sharp', pillow: '1 dot', bevel: '1 dot', frame: '0 dot', stamp: '1', torn: '1', sticky: '1', stitch: '0 dot sharp', coupon: '0', lace: '1', tag: '1', sketch: '0 dot', misprint: '1', double: '0 dot', comic: '1', pixel: '1', ticket: '1', film: '1', window: '0', cloud: '1', drop: '0', jelly: '0 dot sharp', ribbon: '0', star: '0', ears: '0' };

  function json(k) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } }
  var skinRaw = '', skinVal = null;
  function skin() {   // 每次畫面更新都會問，內容沒變就不重新解析
    var raw = ''; try { raw = localStorage.getItem(SKIN) || ''; } catch (e) { raw = ''; }
    if (raw !== skinRaw) { skinRaw = raw; try { skinVal = JSON.parse(raw || 'null'); } catch (e) { skinVal = null; } if (!skinVal || skinVal.v !== 1) skinVal = null; }
    return skinVal;
  }
  function whoSkin(who) { var k = skin(), w = k && k.who && Object.prototype.hasOwnProperty.call(k.who, who) ? k.who[who] : null; return w && typeof w === 'object' ? w : null; }
  function has(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
  function recOf(L, who) { var r = has(L && L.bub, who) ? L.bub[who] : null; return r && typeof r === 'object' && !r.off && (r.q || r.s) ? r : null; }

  function lite() {
    var H = document.documentElement;
    try { if (H.classList.contains('wk-lite') || localStorage.getItem('warmth.lowpower') === '1') return true; } catch (e) { /* 略過 */ }
    try { return !!(window.matchMedia && matchMedia('(prefers-reduced-transparency: reduce)').matches); } catch (e) { return false; }
  }
  function lumOf(c) { var m = /#([0-9a-f]{6})/i.exec(String(c || '')); if (!m) return -1; var n = parseInt(m[1], 16); return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; }

  // 現在這間聊天室的底是亮、暗還是照片
  function ground(v, form) {
    var H = document.documentElement, tone = v.wp && v.wp.on ? v.wp.tone : '';
    if (/\bct-active\b/.test(form) && !/\bct-wall\b/.test(form)) return CT_DARK.test(form) || (CT_NIGHT.test(form) && document.documentElement.classList.contains('wk-night')) ? 'd' : 'l';
    if (tone === 'img' || H.getAttribute('data-ts')) return 'p';
    if (tone) return tone === 'dark' ? 'd' : 'l';
    if (PHOTO[(window.WCS && window.WCS.get()) || '']) return 'p';
    var l = lumOf(v.t && v.t.text);
    return l >= 0 ? (l > 0.55 ? 'd' : 'l') : H.classList.contains('wk-night') ? 'd' : 'l';
  }

  // 介面工作室的主題氣泡日夜各一組（l、d）、沒有照片底那一組：聊天室的底是照片時，看現在是白天還是夜裡
  function photoTone(s) { return s.d && !s.p ? Object.assign({}, s, { p: document.documentElement.classList.contains('wk-night') ? s.d : s.l }) : s; }

  /** 這位現在用哪一套：{ kind: 'q'|'s', from: 'one'|'studio'|'all', … }；null＝照原本的 */
  function resolve(L, who, form) {
    var r = recOf(L, who), w = whoSkin(who), k = skin(), fixed = /\bct-active\b/.test(form || '');
    if (r) return r.q ? { kind: 'q', q: r.q, from: 'one' } : { kind: 's', s: r.s, from: 'one' };
    if (w && w.hasBub) return { kind: 's', s: { l: w }, from: 'studio' };
    if (fixed) return null;   // 角色固定主題有自己的氣泡，給大家的那一套讓給它
    r = recOf(L, 'all');
    if (r && r.s) return { kind: 's', s: photoTone(r.s), from: 'all' };
    if (k && k.chat && k.chat.active && k.chat.own) return { kind: 's', s: { l: k.chat }, from: 'all' };
    if (L && qShape(L.shape)) return { kind: 'q', q: { shape: L.shape, mine: L.mine, theirs: L.theirs, pkM: L.pkM, pkT: L.pkT }, from: 'all' };   // 快速美化給大家的造型
    return null;
  }

  function setVars(st, vars) { Object.keys(vars).forEach(function (k) { if (!/url\s*\(|image|src\s*\(|[<>\\"'@;{}]/i.test(String(vars[k]))) st.setProperty('--ob-' + k, String(vars[k])); }); }
  var el = null, last = '';
  function rule(vars) {   // 用 CSSOM 一個一個設，值不會變成別的規則
    var key = JSON.stringify(vars);
    if (key === last) return;
    if (!el || !el.isConnected) { el = document.createElement('style'); el.id = 'cl-own'; el.textContent = '.cr-room.ob-on{}'; document.head.appendChild(el); }
    var st = el.sheet && el.sheet.cssRules[0] && el.sheet.cssRules[0].style;
    if (!st) return;
    st.cssText = '';
    setVars(st, vars);
    last = key;
  }
  // 造型的樣式：第一次用到才載，載好再畫一次（那之前先是一般的圓角）
  var shapeCss = 0;
  function needShapes(inst) {
    var l = document.getElementById('bsh-css'); if (l && l.sheet) return true;
    if (!l) { l = document.createElement('link'); l.id = 'bsh-css'; l.rel = 'stylesheet'; l.href = 'bubble-shapes.css'; l.onerror = function () { l.remove(); shapeCss = 0; }; document.head.appendChild(l); shapeCss = 0; }
    if (inst && !shapeCss) { shapeCss = 1; l.addEventListener('load', function () { l.dataset.ok = '1'; try { inst.setState({}); } catch (e) { /* 還沒掛上 */ } }); }
    return false;
  }
  function shapeCls(id, tail, line, inst) {
    if (!has(SHAPE, id) || !needShapes(inst)) return '';
    var d = SHAPE[id].split(' ');
    return ' ob-s ob-s-' + id + (d[0] === '1' ? ' ob-sk' : '') + (line ? ' ob-sl' : '') + (d.indexOf(tail) > 0 ? ' ob-st-' + tail : '');
  }
  function qShape(v) { return /^s_/.test(v || '') && (has(SHAPE, v.slice(2)) || v === 's_round') ? v.slice(2) : ''; }
  function anyShape(L) {
    var k = skin(), used = function (s) { return !!s && has(SHAPE, s.shape); }, B = (L && L.bub) || {};
    return !!qShape(L && L.shape) || Object.keys(B).some(function (w) { var r = B[w] || {}; return (r.q && qShape(r.q.shape)) || (r.s && used(r.s.l)); }) || !!k && (used(k.chat) || Object.keys(k.who || {}).some(function (w) { return used(k.who[w]); }));
  }
  function sh(v) { return !v || v === 'none' ? '0 0 #0000' : v; }

  /** 成品（kind: 's'）→ 要加的 class 與變數；g＝底色（l／d／p）。群聊（os/group-look.js）也用這一份 */
  function ownBub(o, g, inst) {
    var s = o.s, c = (lite() && s.o) || s[g] || s.l;
    if (!c || !c.miBg) return null;
    var big = Math.max(2, Math.min(28, +c.r || 18)), sm = Math.max(2, Math.min(28, +c.cr || 6)), tail = TAILS[c.tail] ? c.tail : 'none', pad = Math.max(5, Math.min(18, +c.pad || 10));
    var sc = shapeCls(c.shape, tail, c.miBg === 'rgba(0,0,0,0)', inst);
    return { vars: { tb: c.thBg, ti: c.thInk, ts: sh(c.thSh), tl: c.thOl && c.thOl !== 'none' ? c.thOl : '0', tt: c.thTail || 'transparent', mb: c.miBg, mi: c.miInk, ms: sh(c.miSh), ml: c.miOl && c.miOl !== 'none' ? c.miOl : '0', mt: c.miTail || 'transparent',
      r: big + 'px', c: (tail === 'corner' || tail === 'sharp' ? Math.min(big, 8) : sm) + 'px', e: (tail === 'corner' ? 5 : tail === 'sharp' ? 3 : big) + 'px', pv: Math.round(pad * 0.9) + 'px', ph: Math.round(pad * 1.4) + 'px' },
      cls: ' ob-on ob-m ob-t ob-r ob-p' + (sc ? sc : tail === 'dot' || tail === 'sharp' ? ' ob-x-' + tail : '') + (o.from === 'all' ? ' ob-g' : '') };
  }

  function paint(inst, v, who) {
    var form = (v.cs && v.cs.form) || '', L = inst.state.look || {}, o = resolve(L, who, form), cls = '';
    if (!o) return null;
    if (o.kind === 's') {
      var own = ownBub(o, ground(v, form), inst);
      if (!own) return null;
      rule(own.vars); cls = own.cls;
    } else {
      var q = o.q, lib = qShape(q.shape), sp = lib ? ['soft', '', 18, 18, ''] : (inst.BSHAPE || []).filter(function (x) { return x[0] === q.shape; })[0] || inst.BSHAPE[0], shaped = !!lib || sp[0] !== 'soft';
      var csId = (window.WCS && window.WCS.get()) || 'warmth', th = csId !== 'warmth' || !inst.THEMES[inst.state.theme] ? 'mist' : inst.state.theme;
      var t = inst.lookTheme(inst.THEMES[th], who, sp[0], { look: Object.assign({}, L, q), theme: th });
      if (q.theirs === 'frost' && ground(v, form) !== 'd') t.theirsText = t.text;   // 霧白是透明的白底，淺色背景上白字看不到
      // 這位選「主題」、大家的卻換過顏色或形狀：這位要回到排版原本的樣子
      var k = skin(), wide = !!(k && k.chat && k.chat.active), gm = wide || (L.mine || 'theme') !== 'theme', gt = wide || (L.theirs || 'theme') !== 'theme', gs = wide || (L.shape || 'soft') !== 'soft';
      var m = shaped || gs || gm || (q.mine && q.mine !== 'theme'), r = shaped || gs || gt || (q.theirs && q.theirs !== 'theme'), form2 = shaped || (gs && csId === 'warmth');
      if (!shaped && csId !== 'warmth') { if ((q.mine || 'theme') === 'theme') m = false; if ((q.theirs || 'theme') === 'theme') r = false; }   // 排版自己的規則就會畫
      rule({ tb: t.theirs, ti: t.theirsText, ts: sh(t.theirsSh), tl: t.theirsBd, tt: t.theirsTail, mb: t.mine, mi: t.mineText, ms: sh(t.mineSh), ml: t.mineBd, mt: t.mineTail, r: sp[2] + 'px', c: sp[3] + 'px', e: sp[2] + 'px' });
      cls = ' ob-on' + (m ? ' ob-m' : '') + (r ? ' ob-t' : '') + (form2 ? ' ob-r' + (sp[4] === 'leaf' ? ' ob-leaf' : sp[4] === 'tail' ? ' ob-x-beak' : '') : '') + (shaped ? '' : ' ob-def') + (lib ? shapeCls(lib, '', false, inst) : '') + (o.from === 'all' ? ' ob-g' : '');
    }
    return cls;
  }

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function') return;
    var prev = inst.renderVals;
    try { if (anyShape(inst.state && inst.state.look)) needShapes(inst); } catch (e) { /* 略過 */ }
    inst.renderVals = function () {
      var v = prev.apply(this, arguments);
      try {
        var s = inst.state || {}, who = s.who, cs = v && v.cs;
        if (!cs) return v;
        // 自己替這位選的背景，和角色固定主題可以一起用（主題只留氣泡、邊框與字）
        var w = (s.look && s.look.wall || {})[who], ws = whoSkin(who);
        if (/\bct-active\b/.test(cs.form || '') && v.wp && v.wp.on && ((w && w.own) || (ws && ws.hasWall))) cs = v.cs = Object.assign({}, cs, { form: cs.form + ' ct-wall' + (v.wp.tone === 'dark' ? ' ct-wd' : '') });
        // 大正通信帖（後面才加上 ts-on）：替這位選了深色背景時，時間和日期改用淺字
        else if (v.wp && v.wp.on && v.wp.tone === 'dark' && w && w.own) cs = v.cs = Object.assign({}, cs, { form: (cs.form || '') + ' lk-wd' });
        var cls = paint(inst, v, who);
        if (cls) v.cs = Object.assign({}, cs, { form: (cs.form || '') + cls }, / ob-def/.test(cls) ? { shape: 'def' } : / ob-r/.test(cls) ? { shape: 'custom' } : {});
      } catch (e) { console.warn('[chat-look] 專屬氣泡', e); }
      return v;
    };
  });

  window.YWChatLook = {
    shapes: SHAPE, qShape: qShape, resolve: resolve, whoSkin: whoSkin, skin: skin, ownBub: ownBub, shapeCls: shapeCls, setVars: setVars, lite: lite,
    /** 這位有沒有自己的氣泡／背景（不含收起來的） */
    own: function (L, who) {
      var w = whoSkin(who), wl = (L && L.wall || {})[who];
      return { bub: !!recOf(L, who) || !!(w && w.hasBub), wall: !!wl || !!(w && w.hasWall), from: recOf(L, who) ? 'one' : w && w.hasBub ? 'studio' : '' };
    },
    /** 改回跟大家一樣：聊天室自己的那份由呼叫的人從 look 裡拿掉；這裡清介面工作室的「專屬設定」，不然下次套用又回來 */
    clearStudio: function (who, part) {   // part：'bubble'｜'chat'
      var flag = part === 'bubble' ? 'hasBub' : 'hasWall', k = json(SKIN), ch = false;
      if (k && k.who && k.who[who] && k.who[who][flag]) { k.who[who][flag] = false; if (!k.who[who].hasBub && !k.who[who].hasWall) delete k.who[who]; ch = put(SKIN, k); }
      ['warmth.tokens', 'warmth.bubbles'].forEach(function (key) {
        var t = json(key), b = t && t.binds && t.binds[who];
        if (b && b[part]) { delete b[part]; if (!b.chat && !b.bubble) delete t.binds[who]; put(key, t); }
      });
      return ch;
    },
    /** 角色固定主題選了／改回：這位自己的氣泡先收著或放回來（不刪） */
    park: function (inst, who, on) {
      var L = inst && inst.state && inst.state.look;
      if (!has(L && L.bub, who) || !!L.bub[who].off === !!on) return false;
      inst.lookSet(function (o) { if (on) o.bub[who].off = true; else delete o.bub[who].off; return o; }, { one: true });
      return true;
    }
  };
  function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
})();
