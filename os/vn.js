/* 餘溫 · 視覺小說模式（window.WarmthVN）
   聊天室換一種呈現：全螢幕場景＋角色肖像／立繪＋底部對話框。對話框同時是輸入框——輪到你時，同一個框換成你的名牌，直接在裡面打字。
   原則（同 neon-galgame.js）：舞台只是呈現層。訊息、送出、打字中、記憶、AI、存檔都還是原本那一套：
     ・一對一：讀 Main 的 inst.state.threads／typing，送出呼叫 inst.send(文字)；長按選單、紅包、通話等照樣在一般聊天裡
     ・群聊：讀 group.js 的 GR.S.msgs／typing，送出呼叫 GR.send(文字)
     ・回檔＝聊天原本的「回溯」（POST /api/messages/:id/rollback），一定先確認；存檔＝這段對話裡的書籤（存在對話設定 vnSaves）
     ・角色語音照原本的「自動播放語音」開關（對話設定 autoVoice）；有雲端聲音的角色用 window.top.YWVoiceOut.speak
     ・戀愛／親密內容的門檻由後端照舊把關，這裡不經手任何判定
   敘事語法：TA 訊息開頭或結尾的（動作）拆成旁白頁（不掛名牌），其餘是台詞頁（掛名牌）；設置裡可以關掉。
   每個聊天室各自記住開或關，也可以設成預設（localStorage warmth.vn.v1）。平板上可以把舞台撐滿整個畫面（只加一個 class 在外殼的視窗上）。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || window.WarmthVN) return;
  var IS_GROUP = /\/Group\.html(?:$|[?#])/.test(location.pathname + location.search) || !!window.GR;
  var REDUCE = (function () { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
  var FINE = (function () { try { return matchMedia('(hover: hover) and (pointer: fine)').matches; } catch (e) { return false; } })();

  // ---------- 小工具 ----------
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function hm(ts) { var d = new Date(ts || Date.now()); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function md(ts) { var d = new Date(ts || Date.now()); return (d.getMonth() + 1) + '月' + d.getDate() + '日'; }
  function dayNo(ts) { var d = new Date(ts || 0); return d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate(); }
  function period(ts) { var h = new Date(ts).getHours(); return h >= 5 && h < 8 ? '清晨' : h < 12 && h >= 8 ? '上午' : h >= 12 && h < 16 ? '午後' : h >= 16 && h < 19 ? '黃昏' : '夜'; }
  function topWin() { try { return window.top; } catch (e) { return null; } }
  function hostFetch(path, init) { var h = W.host; return h && h.fetch ? h.fetch(path, init) : fetch(path, init); }
  function icon(d, cls) { return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' + d + '"/></svg>'; }
  var IC = {
    back: 'M14.5 5.5 8 12l6.5 6.5', eye: 'M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z',
    eyeOff: 'M3 3l18 18M10.6 5.7A9.8 9.8 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.8M6.4 7.4C3.9 9.2 2.5 12 2.5 12s3.5 6.5 9.5 6.5c1.6 0 3-.4 4.2-1',
    send: 'M5 12h13M13 6.5 18.5 12 13 17.5', mic: 'M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3zM6 11.5a6 6 0 0 0 12 0M12 17.5V21',
    close: 'M6 6l12 12M18 6 6 18', play: 'M8 5.5v13l10-6.5z', dots: 'M5 12h.01M12 12h.01M19 12h.01', plus: 'M12 5v14M5 12h14',
    story: 'M3.5 9.5h17v9.5h-17zM5.5 9.5V6.8h6.2v2.7M7 13.5h10M7 16.3h6',
    chat: 'M4 12a8 7 0 1 1 3.5 5.8L4 19l1-3.6A6.8 6.8 0 0 1 4 12z', rewind: 'M3.5 12a8.5 8.5 0 1 0 2.5-6M3.5 4.5V9H8', image: 'M4.5 5.5h15v13h-15zM8.5 10a1.5 1.5 0 1 0 0-.01M19.5 15l-4.5-4.5-7.5 8',
    choice: 'M5 7h14M5 12h14M5 17h9', person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6',
    spk: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11', spkOff: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5',
    camera: 'M4 8.5h3l1.6-2.5h6.8L17 8.5h3v10H4zM12 16.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z'
  };
  var DOTS = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>';
  var CHEV = '<svg viewBox="0 0 8 12" aria-hidden="true"><path d="M1.5 1.5 6 6l-4.5 4.5"/></svg>';

  // ---------- 偏好（這台裝置） ----------
  var KEY = 'warmth.vn.v1';
  function prefs() {
    var o = null; try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { o = null; }
    o = o && typeof o === 'object' ? o : {};
    var obj = function (x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; };
    return {
      def: o.def === true, on: obj(o.on), seen: obj(o.seen), tip: obj(o.tip),
      speed: ['slow', 'mid', 'fast', 'now'].indexOf(o.speed) >= 0 ? o.speed : 'mid',
      dwell: ['short', 'mid', 'long'].indexOf(o.dwell) >= 0 ? o.dwell : 'mid',
      box: ['light', 'mid', 'dense'].indexOf(o.box) >= 0 ? o.box : 'mid',
      scene: ['auto', 'night', 'dusk', 'day', 'dawn'].indexOf(o.scene) >= 0 ? o.scene : 'auto',
      amb: ['off', 'low', 'mid'].indexOf(o.amb) >= 0 ? o.amb : 'off',
      voice: o.voice !== false, lips: o.lips !== false, l2d: o.l2d !== false, wide: o.wide !== false, hint: o.hint === true, split: o.split !== false, raw: o.raw === true,
      // 介面與背景包（vn-skin.js，只存在這台裝置）：skin＝用哪一包；bg[聊天室]＝這段聊天固定用哪張背景（沒有＝依時段）
      // skin：''＝還沒選過（用內建的空盒子）、'none'＝餘溫原本的樣子、'b:…' 內建、'u:…' 這台裝置匯入的
      skin: typeof o.skin === 'string' && /^(u:\w+|b:[\w-]+|none)$/.test(o.skin) ? o.skin : '', bg: obj(o.bg)
    };
  }
  function setPrefs(fn) { var p = prefs(); fn(p); try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* 空間不夠就算了 */ } return p; }
  function isOn(convId) { var p = prefs(); return convId && Object.prototype.hasOwnProperty.call(p.on, convId) ? !!p.on[convId] : p.def; }
  var SPEED = { slow: 62, mid: 36, fast: 18, now: 0 }, DWELL = { short: 0.7, mid: 1, long: 1.5 }, BOXA = { light: 0.76, mid: 0.9, dense: 0.96 }, AMB = { off: 0, low: 0.22, mid: 0.45 };
  var MINE_MS = 1600;
  var REPLY_WAIT_MS = 30000;   // 妳說完之後等 TA 回的時間：真的 AI 要先「已讀」一下才開始打字，這段時間不要把框換回輸入   // 自己說的話至少停留這麼久（或等你點一下）

  // ---------- 載入：樣式一開始就要（群聊標題列的切換鈕、一對一的快捷鈕），美術等第一次進舞台再載 ----------
  function loadCss(href, id) {
    if (document.getElementById(id)) return;
    var l = document.createElement('link'); l.id = id; l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l);
  }
  loadCss('vn.css', 'vn-css');
  var artP = null;
  function loadArt() {
    if (window.VNArt) return Promise.resolve(true);
    if (artP) return artP;
    artP = new Promise(function (res) {
      var s = document.createElement('script'); s.src = 'vn-art.js';
      s.onload = function () { res(!!window.VNArt); }; s.onerror = function () { artP = null; res(false); };
      document.head.appendChild(s);
    });
    // 字：對白用宋體／明體（Noto Serif TC 400、500），裝飾字用書寫體；讀不到就用系統的宋體
    loadCss('https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@400;500&family=Pinyon+Script&display=swap', 'vn-fonts');
    return artP;
  }

  // ---------- Live2D：角色有 data.stage（type:'live2d'）而且「會動的形象」開著，一對一舞台上就用會動的她（引擎 os/l2d.js，第一次用到才載） ----------
  var STAGE = {}, l2dP = null;
  var MIDORI = { type: 'live2d', model: 'assets/live2d/saitamidori/saitamidori.model3.json', profile: 'assets/live2d/saitamidori/profile.json', poster: 'assets/live2d/saitamidori/poster.webp' };
  var OFFICIAL_L2D = { official_songzhiyuan: { type: 'live2d', model: 'assets/live2d/songzhiyuan/songzhiyuan.model3.json', profile: 'assets/live2d/songzhiyuan/profile.json', poster: 'assets/live2d/songzhiyuan/poster.webp' } };
  function l2dStageOf(ch) {
    var st = ch && ch.data && ch.data.stage;
    if (!st && ch && STAGE[ch.id]) st = STAGE[ch.id];
    // 舊存檔裡的齋田綠還指著沒打包的 assets/live2d/midori/：換成打包好的那一份（走 l2d.js）
    if (st && !st.engine && /assets\/live2d\/midori\//.test(String(st.model || ''))) st = MIDORI;
    // 改過設定（所以沒被自動換成新版）的宋知遠也有形象可以用
    if (!st && ch && OFFICIAL_L2D[ch.id]) st = OFFICIAL_L2D[ch.id];
    return st && typeof st === 'object' && st.type === 'live2d' && st.model ? st : null;
  }
  // 聊天頁手上的角色資料可能是舊的（還沒有 stage）：跟後端拿一次
  function loadStages(cs) {
    return Promise.all(cs.map(function (ch) {
      if (!ch || !ch.id || STAGE[ch.id] !== undefined || l2dStageOf(ch)) return null;
      return W.api('/api/characters/' + encodeURIComponent(ch.id)).then(function (d) { var st = d && d.data && d.data.stage; STAGE[ch.id] = st && st.type === 'live2d' ? st : null; }, function () { STAGE[ch.id] = null; });
    }));
  }
  function loadL2D() {
    if (window.YWLive2D) return Promise.resolve(true);
    if (l2dP) return l2dP;
    loadCss('l2d.css', 'l2d-css');
    l2dP = new Promise(function (res) {
      var s = document.createElement('script'); s.src = 'l2d.js';
      s.onload = function () { res(!!window.YWLive2D); }; s.onerror = function () { l2dP = null; res(false); };
      document.head.appendChild(s);
    });
    return l2dP;
  }
  function l2dOK() { var L = window.YWLive2D; try { return !!(L && L.supported()); } catch (e) { return false; } }

  // ---------- 圖片：/uploads/ 的檔案在外殼裡，iframe 要先拿回來變成 blob 網址 ----------
  var media = {};
  function mediaURL(src, cb) {
    src = String(src || '').trim();
    if (!src) return '';
    if (!/^\/uploads\//.test(src)) return src;
    var e = media[src];
    if (e) { if (!e.url && cb) e.cbs.push(cb); return e.url; }
    e = media[src] = { url: '', cbs: cb ? [cb] : [] };
    hostFetch(src).then(function (r) { if (!r || !r.ok) throw new Error('HTTP'); return r.blob(); })
      .then(function (b) { e.url = URL.createObjectURL(b); e.cbs.splice(0).forEach(function (f) { try { f(e.url); } catch (er) { /* 略過 */ } }); })
      .catch(function () { e.err = true; });
    return '';
  }
  function absURL(u) { try { return new URL(u, (topWin() || window).location.href).href; } catch (e) { return u; } }

  // ---------- 立繪存在哪裡：每位角色自己那段一對一聊天的設定（vnArt），一對一和群聊共用；沒有一對一聊天的角色存在這台裝置 ----------
  var ART = {}, ART_CONV = {}, ART_LS = 'warmth.vn.art';
  var EMO_ZH = [['normal', '平常'], ['happy', '開心'], ['shy', '害羞'], ['sad', '難過'], ['angry', '生氣'], ['surprised', '驚訝']];
  function artLocal() { try { var o = JSON.parse(localStorage.getItem(ART_LS) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function loadArtMap() {
    var loc = artLocal();
    Object.keys(loc).forEach(function (k) { if (!ART[k]) ART[k] = loc[k]; });
    return W.api('/api/conversations').then(function (list) {
      (Array.isArray(list) ? list : []).forEach(function (c) {
        if (c && c.type === 'direct' && c.members && c.members.length === 1 && !(c.settings && c.settings.branchOf)) { var id = c.members[0]; ART_CONV[id] = c.id; if (c.settings && c.settings.vnArt) ART[id] = c.settings.vnArt; }
      });
    }).catch(function () {});
  }
  function artOf(id) { var a = ART[id]; return a && typeof a === 'object' ? a : {}; }
  function hasArt(id) { var a = artOf(id); return !!packOf(id) || EMO_ZH.some(function (e) { return !!a[e[0]]; }); }

  // ---------- 劇情立繪包（os/vn-pack.js）：綁在 vnArt.pack；每一句依情緒換表情，有語音時嘴跟著聲音開合 ----------
  var PK = {}, pkP = null, PK_LOCAL = [];
  function loadPackJs() {
    if (window.YWVNPack) return Promise.resolve(window.YWVNPack);
    if (pkP) return pkP;
    pkP = new Promise(function (res) {
      var sc = document.createElement('script'); sc.src = 'vn-pack.js';
      sc.onload = function () { res(window.YWVNPack || null); }; sc.onerror = function () { pkP = null; res(null); };
      document.head.appendChild(sc);
    });
    return pkP;
  }
  function packOf(id) { var p = artOf(id).pack; return p && PK[p] ? PK[p] : null; }

  // ---------- 介面與背景包（例如空盒子）：對話框、選單字樣、背景圖都換成包裡的 ----------
  var SK = null, skP = null, SK_LIST = [];
  function loadSkinJs() {
    if (window.YWVNSkin) return Promise.resolve(window.YWVNSkin);
    if (skP) return skP;
    skP = new Promise(function (res) {
      var sc = document.createElement('script'); sc.src = 'vn-skin.js';
      sc.onload = function () { res(window.YWVNSkin || null); }; sc.onerror = function () { skP = null; res(null); };
      document.head.appendChild(sc);
    });
    return skP;
  }
  var SKIN_DEF = 'b:emptybox';
  function skinId() { var s = prefs().skin; return s === 'none' ? '' : (s || SKIN_DEF); }
  function skinPrep() {
    var id = skinId();
    return loadSkinJs().then(function (S) {
      if (!S) return null;
      return S.list().then(function (l) { SK_LIST = l || []; return id ? S.load(id) : null; });
    }).then(function (k) { SK = k || null; return SK; }).catch(function () { SK = null; return null; });
  }
  function ebox() { return !!(SK && SK.style === 'ebox'); }
  // 名牌顏色：空盒子裡每個人的名字顏色都不一樣（林創藍、左見紅、Load 紫）。
  // 介面包 manifest 的 names 優先；再來是空盒子這三位；其他角色照編號固定分一個顏色
  var NAME_C = [[/林[創创]/, '#3F64A6'], [/左[見见]/, '#E2342D'], [/(^|[^a-z])load([^a-z]|$)/i, '#7B4FE0']];
  var NAME_PAL = ['#7B4FE0', '#3F64A6', '#E2342D', '#2F9673', '#D27A22', '#C23F86', '#2F86A8', '#8C6B2C'];
  function nameColor(id, name) {
    name = String(name || '');
    var own = SK && SK.names, hit = '';
    if (own) Object.keys(own).some(function (k) { if (name === k || name.toLowerCase().indexOf(k.toLowerCase()) >= 0) { hit = own[k]; return true; } return false; });
    if (hit) return hit;
    for (var i = 0; i < NAME_C.length; i++) if (NAME_C[i][0].test(name)) return NAME_C[i][1];
    var key = String(id || name), h = 0;
    for (var j = 0; j < key.length; j++) h = (h * 31 + key.charCodeAt(j)) >>> 0;
    return NAME_PAL[h % NAME_PAL.length];
  }
  // 把名牌（或 <b> 名字）塗成這個人的顏色；自己說話、沒有人時清掉
  function paintName(el, id) {
    if (!el) return el;
    if (id == null || !V) { el.style.removeProperty('--vn-nc'); return el; }
    el.style.setProperty('--vn-nc', nameColor(id, V.src.nameOf(id)));
    return el;
  }
  function ncStyle(id) { return V ? ' style="--vn-nc:' + nameColor(id, V.src.nameOf(id)) + '"' : ''; }
  function skinScene(v) {
    if (!SK || !SK.scenes.length || !window.YWVNSkin) return null;
    var fixed = prefs().bg[v.conv], hit = fixed && SK.scenes.filter(function (x) { return x.id === fixed; })[0];
    return hit || window.YWVNSkin.sceneAt(SK, v.pick ? v.pick.kind : 'day', v.conv);
  }
  // 故事選單：介面包有手寫字樣就用圖（History／Save／Load／Skip／Auto／Preferences），沒有就是原本的中文字
  var MENU_ZH = { log: '回想', auto: '自動', skip: '快進', save: '存檔', load: '讀檔', set: '設置' };
  function menuHtml() {
    var m = SK && SK.menu, order = [['log', 'history'], ['save', 'save'], ['load', 'load'], ['skip', 'skip'], ['auto', 'auto'], ['set', 'preferences']];
    if (m && order.every(function (o) { return m[o[1]]; })) {
      return order.map(function (o) {
        var e = m[o[1]], pr = o[0] === 'auto' || o[0] === 'skip' ? ' aria-pressed="false"' : '';
        return '<button type="button" class="sk" data-a="' + o[0] + '"' + pr + ' aria-label="' + MENU_ZH[o[0]] + '" style="--ar:' + e.ar + '"><img class="i" alt="" src="' + esc(e.idle) + '"><img class="h" alt="" src="' + esc(e.hover) + '"></button>';
      }).join('');
    }
    return '<button type="button" data-a="log">回想</button><i></i><button type="button" data-a="auto" aria-pressed="false">自動</button><i></i><button type="button" data-a="skip" aria-pressed="false">快進</button><i></i>' +
      '<button type="button" data-a="save">存檔</button><i></i><button type="button" data-a="load">讀檔</button><i></i><button type="button" data-a="set">設置</button>';
  }
  // 把目前的介面包套到舞台上（開舞台時、在設置裡換包時）
  function applySkin(v) {
    var el = v.el, u = (SK && SK.ui) || {};
    if (SK) el.setAttribute('data-skin', SK.style || 'img'); else el.removeAttribute('data-skin');
    [['--sk-textbox', 'textbox'], ['--sk-panel', 'panel'], ['--sk-choice', 'choice'], ['--sk-choice-h', 'choice_hover'], ['--sk-slot', 'slot'], ['--sk-notify', 'notify']].forEach(function (x) {
      if (u[x[1]]) el.style.setProperty(x[0], 'url("' + u[x[1]] + '")'); else el.style.removeProperty(x[0]);
    });
    var nav = v.q('.vn-menu'); nav.innerHTML = menuHtml(); nav.classList.toggle('sk', !!nav.querySelector('.sk'));
    var who = v.src.group ? '大家' : v.src.title();
    v.q('.vn-in').setAttribute('data-hint', '對' + who + '說' + (FINE ? '　Enter 送出' : ''));
    if (v.ta) v.ta.rows = ebox() ? 1 : 2;
    if (v.ta) v.ta.placeholder = ebox() ? '' : (v.src.group ? '想對大家說的話……' : '想對' + v.src.title() + '說的話……');
  }
  function packLoad(pid) {
    return loadPackJs().then(function (P) { return P && pid ? P.load(pid) : null; }).then(function (pk) { if (pk) PK[pid] = pk; return pk; });
  }
  // 打開劇情模式前：還沒設定過劇情立繪、名字或人設對得上內建包的角色（例如 Load・學生會長）自動套用；再把要用的包讀好
  function packPrep(cs) {
    // 先讀這台裝置匯入過的包（它們的 manifest 可能寫了「名字是左見的角色用這包」）
    return loadPackJs().then(function (P) { return P ? P.listLocal().then(function (l) { PK_LOCAL = l || []; return P; }, function () { return P; }) : null; }).then(function (P) {
      if (!P) return null;
      return Promise.all(cs.map(function (ch) {
        if (!ch || !ch.id) return null;
        var art = artOf(ch.id);
        if (!('pack' in art)) {
          var sug = P.suggest(ch);
          if (sug) { ART[ch.id] = Object.assign({}, art, { pack: sug, packAuto: 1 }); saveArt(ch, function (a) { a.pack = sug; a.packAuto = 1; }, null, true); }
        } else if (art.packAuto && P.byName) {
          // 之前自動套上的包跟名字對不上（例如左見被套成 Load）：名字有自己的包就換過去；自己手動選的不動
          var own = P.byName(ch);
          if (own && own !== art.pack) { var fresh = Object.assign({}, art, { pack: own, packAuto: 1 }); ['fix', 'costume', 'pose', 'front', 'outfit'].forEach(function (k) { delete fresh[k]; }); ART[ch.id] = fresh; saveArt(ch, function (a) { a.pack = own; a.packAuto = 1; delete a.fix; delete a.costume; delete a.pose; delete a.front; delete a.outfit; }, null, true); }
        }
        var pid = artOf(ch.id).pack;
        // 綁的是別台裝置匯入的包（這台沒有）：這台先用對得上的內建包，不改存檔
        if (/^u:/.test(pid || '') && !PK_LOCAL.some(function (x) { return x.id === pid; })) {
          var alt = P.suggest(ch);
          if (/^b:/.test(alt || '')) { ART[ch.id] = Object.assign({}, artOf(ch.id), { pack: alt }); pid = alt; }
        }
        return pid ? packLoad(pid) : null;
      }));
    }).catch(function () { return null; });
  }
  /* 每位角色的鏡頭（存在 vnArt.pos，一對一和群聊共用）：
     y 高低（正數往下，舊資料沿用）、s 大小、z 遠近（負數＝站遠一點：變小、退到地平線、淡一點）、
     v 鏡頭（full 全身／half 半身／head 特寫，空字串＝這種呈現的預設）、m 呈現方式（auto／l2d／art／bust／win）、
     g 眼鏡（auto 跟著情境／on 一直戴著／off 不戴；只有模型有眼鏡的角色用得到）、l 傾身（0＝關；沒存＝開） */
  var VIEW_OK = { full: 1, half: 1, head: 1 }, MODE_OK = { auto: 1, l2d: 1, art: 1, bust: 1, win: 1 }, PROP_OK = { auto: 1, on: 1, off: 1 };
  function artPos(id) {
    var p = artOf(id).pos || {};
    return { y: clamp(+p.y || 0, -30, 30), s: clamp(+p.s || 1, 0.6, 1.6), z: clamp(+p.z || 0, -50, 50), v: VIEW_OK[p.v] ? p.v : '', m: MODE_OK[p.m] ? p.m : 'auto', g: PROP_OK[p.g] ? p.g : 'auto', l: p.l !== 0 };
  }

  // ---------- Live2D 形象：兩套引擎 ----------
  // 大肥魚這種打包過的模型（profile.json 有 schema）走 os/l2d.js（YWLive2D，上面那段）；
  // 齋田綠走 os/live2d.js（WL2D）。兩套用的 PixiJS 版本不同、都會佔 window.PIXI，所以 WL2D 每次都關在自己的 iframe 裡跑，互不干擾。
  function isWL(st) { return !!st && st.engine === 'wl2d'; }
  function wlStage(ch) { var st = ch && ch.data && ch.data.stage; return st && st.type === 'live2d' && st.model && isWL(st) ? st : null; }
  function ywStage(ch) { var st = l2dStageOf(ch); return st && !isWL(st) ? st : null; }
  var wlProfs = {};
  function wlBase() { return new URL('../', new URL('live2d.js', location.href)).href; }
  function wlProf(st) {
    if (!st.profile) return Promise.resolve({});
    var u = wlBase() + st.profile;
    if (!wlProfs[u]) wlProfs[u] = fetch(u).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; });
    return wlProfs[u];
  }
  // 開一個透明的 iframe，裡面只載 live2d.js 和它的三個 vendor 檔；同源，外面可以直接拿 iframe 裡的 WL2D 來用
  function wlFrame(host) {
    return new Promise(function (res, rej) {
      var f = document.createElement('iframe');
      f.className = 'l2f'; f.setAttribute('aria-hidden', 'true'); f.setAttribute('tabindex', '-1'); f.setAttribute('title', 'Live2D');
      var src = new URL('live2d.js', location.href).href;
      f.srcdoc = '<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;background:transparent;overflow:hidden}#b{position:absolute;inset:0}#b canvas{pointer-events:none}</style></head>' +
        '<body><div id="b"></div><script src="' + src.replace(/"/g, '&quot;') + '"><\/script></body></html>';
      f.onload = function () {
        var w = f.contentWindow;
        if (!w || !w.WL2D) { rej(new Error('live2d.js')); return; }
        w.WL2D.ready().then(function () { res({ win: w, box: w.document.getElementById('b'), frame: f }); }, rej);
      };
      host.appendChild(f);
    });
  }
  // 情緒 → 模型的表情；profile.json 的 vn 可以自己指定，沒有就用這組常見的名字（模型沒有的表情會被略過）
  var WL_EMO = { normal: '', happy: 'smile', shy: 'blush', sad: 'teary', angry: 'angry', surprised: 'surprised' };

  // ---------- 文字 ----------
  // 夾在句子裡的動作（括號、星號）淡一點；朗讀時拿掉
  var ACT_RE = /（[^（）\n]{1,90}）|\([^()\n]{1,90}\)|\*[^*\n]{1,90}\*|【[^【】\n]{1,40}】/g;
  var ACT1 = '（[^（）\\n]{1,160}）|\\([^()\\n]{1,160}\\)|\\*[^*\\n]{1,160}\\*|【[^【】\\n]{1,80}】';
  var LEAD_RE = new RegExp('^\\s*(' + ACT1 + ')[\\s。．]*'), TAIL_RE = new RegExp('\\s*(' + ACT1 + ')[\\s。．.]*$'), ONLY_RE = new RegExp('^\\s*(?:' + ACT1 + ')\\s*$');
  var EMOJI_RE = null; try { EMOJI_RE = new RegExp('(?:\\p{Extended_Pictographic}|\\p{Regional_Indicator})(?:\\uFE0F|\\u200D\\p{Extended_Pictographic}|[\\u{1F3FB}-\\u{1F3FF}])*\\uFE0F?', 'gu'); } catch (e) { EMOJI_RE = null; }
  var SEG = null; try { SEG = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('zh', { granularity: 'grapheme' }) : null; } catch (e) { SEG = null; }
  function chars(s) { if (SEG) { var a = []; var it = SEG.segment(s); for (var x of it) a.push(x.segment); return a; } return Array.from(s); }
  function segs(text) {
    var out = [], last = 0, m; text = String(text || '');
    ACT_RE.lastIndex = 0;
    while ((m = ACT_RE.exec(text))) {
      if (m.index > last) out.push({ a: false, s: text.slice(last, m.index) });
      out.push({ a: true, s: /^\*/.test(m[0]) ? '（' + m[0].replace(/^\*|\*$/g, '') + '）' : m[0] });
      last = m.index + m[0].length;
    }
    if (last < text.length) out.push({ a: false, s: text.slice(last) });
    return out;
  }
  function fmt(text, spans) {   // spans：每個字一個 <span class="c">（打字機用）
    return segs(text).map(function (g) {
      var body = spans ? chars(g.s).map(function (c) { return c === '\n' ? '<br>' : '<span class="c">' + esc(c) + '</span>'; }).join('') : esc(g.s).replace(/\n/g, '<br>');
      return g.a ? '<span class="act">' + body + '</span>' : body;
    }).join('');
  }
  function plain(text) { return String(text || '').replace(ACT_RE, ' ').replace(/\s+/g, ' ').trim(); }
  function noEmoji(t) { if (!EMOJI_RE) return t; var s = String(t || '').replace(EMOJI_RE, '').replace(/[ \t]{2,}/g, ' ').trim(); return s || t; }
  function voiceText(t) {
    var T = topWin(), raw = String(t || '');
    try { if (T && T.YWVoiceOut && T.YWVoiceOut.clean) return T.YWVoiceOut.clean(raw); } catch (e) { /* 略過 */ }
    return plain(raw);
  }
  // 動作拆成旁白：開頭或結尾的（動作）、*動作*、【內心】；太短的（例如（笑））或夾在句子中間的留在台詞裡
  function actInner(a) { return a.replace(/^[（(*【]\s*|\s*[）)*】]$/g, '').trim(); }
  function unwrapAct(a) { var s = actInner(a); if (s && !/[。！？!?…～~」』）)—]$/.test(s)) s += '。'; return s; }
  function splitActs(text) {
    var out = [];
    String(text || '').split(/\n+/).forEach(function (ln) {
      ln = ln.trim(); if (!ln) return;
      if (ONLY_RE.test(ln)) { out.push({ a: true, s: unwrapAct(ln.trim()) }); return; }
      var head = [], tail = [], m, n = 0;
      while (n++ < 12 && (m = LEAD_RE.exec(ln))) { if (chars(actInner(m[1])).length < 4) break; head.push(unwrapAct(m[1])); ln = ln.slice(m[0].length); }
      while (n++ < 24 && ln && (m = TAIL_RE.exec(ln))) { if (chars(actInner(m[1])).length < 4 || !ln.slice(0, m.index).trim()) break; tail.unshift(unwrapAct(m[1])); ln = ln.slice(0, m.index); }
      if (head.length) out.push({ a: true, s: head.join('') });
      if (ln.trim()) out.push({ a: false, s: ln.trim() });
      if (tail.length) out.push({ a: true, s: tail.join('') });
    });
    return out.reduce(function (acc, p) { var l = acc[acc.length - 1]; if (l && l.a && p.a) l.s += p.s; else acc.push(p); return acc; }, []);
  }

  // ---------- 情緒：動作標記（加倍）、表情符號、關鍵字；都沒有就看情緒引擎的底色 ----------
  var EMO = {
    happy: /笑|哈哈|嘿嘿|呵呵|嘻|開心|高興|太好了|好耶|喜歡|期待|好玩|😊|😄|😆|😁|🥰|☺|😂|🤭|😉|～$|~$/g,
    shy: /臉紅|害羞|耳根|耳朵紅|不好意思|別看|小聲|咳|撇過頭|別過臉|低頭|垂下眼|🥺|😳/g,
    sad: /嘆氣|嘆了|難過|傷心|哭|眼眶|落寞|失落|對不起|抱歉|寂寞|好累|委屈|😢|😭|😞|😔|💧/g,
    angry: /生氣|哼|皺眉|煩|別鬧|不准|你敢|氣死|討厭|吃醋|瞪|😠|😤|💢|😡/g,
    surprised: /欸[？?！!]|咦|什麼[？?！!]|真的假的|嚇|愣|怔|驚|居然|竟然|😮|😲|😯|‼|！？|\?!|!\?/g
  };
  function emoOf(text, base) {
    var best = 'normal', score = 0, t = String(text || ''), acts = (t.match(ACT_RE) || []).join(' ');
    Object.keys(EMO).forEach(function (k) {
      var n = (t.match(EMO[k]) || []).length + (acts.match(EMO[k]) || []).length * 2;
      if (n > score) { score = n; best = k; }
    });
    return score ? best : (base || 'normal');
  }

  // ---------- 後端訊息 → 舞台的格式（群聊、回想載入更早的對話用） ----------
  var PIC_RE = /^(\/uploads\/[\w.-]+|https?:\/\/\S+|data:image\/[\w.+-]+;base64,\S+)$/i;
  var PHONE_MARK = /\[\[\s*(?:手機\s+|記帳\s+|付款\s+|音樂\s+|音乐\s+|查崗|代購|美團|美团|工作區|工作区)[^\]]*\]\]/g;   // 手機動作、記帳（舊訊息）、查崗（os/snoop.js）、代購（os/shop-agent.js）標記不顯示
  PHONE_MARK = new RegExp(PHONE_MARK.source + '|\\[\\[\\s*工具\\s[\\s\\S]*?\\]\\]', 'g');   // 萬物互聯的工具標記（os/mcp-agent.js，參數是 JSON，可能有 ]）也不顯示
  function fromRaw(m) {
    if (!m || m.kind === 'tool' || m.kind === 'thinking') return null;
    var meta = m.meta || {}, text = String(m.content || '').replace(PHONE_MARK, '').trim(), act = meta.action || {};
    var from = m.sender === 'user' ? 'me' : (m.sender === 'system' || m.kind === 'system' || m.kind === 'call') ? 'sys' : 'npc';
    var o = { key: 's:' + m.id, sid: m.id, id: m.id, from: from, speaker: from === 'npc' ? m.sender : null, ts: Number.isFinite(m.createdAt) ? m.createdAt : Number(m.createdAt) || Date.now(), text: text };
    if (meta.recalled) { o.from = 'sys'; o.text = (from === 'me' ? '你' : '對方') + '撤回了一則訊息'; return o; }
    if (m.kind === 'voice') { o.voice = { tx: String(meta.transcript || text), dur: Math.max(1, Math.round(+meta.durationSec || 0) || 1), audio: m.sender === 'user' && meta.audio && /^\/uploads\/va_[\w.]+$/.test(String(meta.audio.url || '')) ? meta.audio.url : '' }; o.text = o.voice.tx; }
    else if (m.kind === 'image') { o.pic = PIC_RE.test(text) ? text : String(meta.url || meta.image || ''); o.text = String(meta.caption || ''); o.vid = meta.video || null; }
    else if (m.kind === 'sticker') { var st = meta.sticker || {}; o.stk = { url: String(st.url || ''), name: String(st.name || meta.name || text).replace(/（[^）]*）$/, '') }; o.text = ''; }
    else if (m.kind === 'action') {
      if (act.type === 'photo') { o.pic = String(act.url || act.image || ''); o.picCap = String(act.caption || ''); o.picGrad = Array.isArray(act.gradient) ? act.gradient.slice(0, 3) : null; o.vid = meta.video || null; o.text = ''; }
      else if (act.type === 'redpacket' || act.type === 'transfer') o.money = { type: act.type === 'redpacket' ? 'rp' : 'tf', amt: +act.amount || 0, note: String(act.note || ''), st: String(act.status || '') };
      else if (act.type === 'music' || act.type === 'location' || act.type === 'order' || act.type === 'remind' || act.type === 'mtplan' || act.type === 'dyfeed' || act.type === 'docfile') o.card = Object.assign({}, act, { kind: act.type, content: text, song: meta.song || null });
      else o.from = 'sys';
    }
    if (m.kind === 'text' && Array.isArray(meta.files) && meta.files.length) { o.files = meta.files; o.text = String(meta.caption || ''); }
    if (!String(o.text || '').trim() && !o.files && !o.pic && !o.picGrad && !o.picCap && !o.voice && !o.stk && !o.money && !o.card) return null;
    return o;
  }

  // ---------- 訊息 → 一頁一頁的台詞 ----------
  function cardText(c) {
    if (!c) return '';
    if (c.kind === 'music') return '分享了一首歌〈' + (c.title || (c.song && c.song.name) || c.content || '') + '〉' + (c.artist ? '　' + c.artist : '');
    if (c.kind === 'location') return '傳來一個位置：' + (c.place || c.name || c.content || '');
    if (c.kind === 'order') return '幫你點了外賣：' + ((c.items || []).join('、') || c.content || '');
    if (c.kind === 'remind') return '提醒：' + (c.note || c.content || '');
    if (c.kind === 'mtplan') return '幫你配了一份美團外賣清單：' + ((c.items || []).map(function (x) { return x && x.name ? x.name + (x.qty > 1 ? '×' + x.qty : '') : ''; }).filter(Boolean).join('、') || c.keyword || '') + (+c.budget ? '（' + (+c.budget) + ' 元內）' : '');
    if (c.kind === 'docfile') return (c.act === 'edit' ? '改好了檔案' : '傳來一份檔案') + '《' + (c.name || '') + '》（回一般聊天畫面點卡片可以打開）';
    if (c.kind === 'dyfeed') return '傳來 ' + ((c.items || []).length || '幾') + ' 支抖音影片' + ((c.items || [])[0] && c.items[0].d ? '：《' + String(c.items[0].d).slice(0, 24) + '》…' : '') + '（回一般聊天畫面點卡片可以一起看）';
    return String(c.content || '');
  }
  // kind：say 台詞（掛名牌）｜act 動作旁白（不掛名牌，靠左）｜narr 系統旁白（置中）｜pic、stk、money 事件旁白（置中）｜voice 語音（掛名牌）
  function linesOf(m, nameOf, base, split) {
    var who = m.from === 'me' ? '你' : nameOf(m.speaker);
    var mk = function (kind, text, k) { return { key: m.key + '#' + k, sid: m.sid || null, id: m.id, from: m.from, speaker: m.speaker || null, ts: m.ts, m: m, kind: kind, text: text, emo: 'normal', part: k }; };
    var out;
    if (m.from === 'sys') out = [mk('narr', String(m.text || ''), 0)];
    else if (m.pic || m.picGrad || m.picCap) out = [mk('pic', m.from === 'me' ? m.vid ? '你傳了一段影片' : '你傳了一張照片' : who + '傳來一張照片', 0)];
    else if (m.stk) out = [mk('stk', (m.from === 'me' ? '你傳了貼圖' : who + '傳來貼圖') + (m.stk.name ? '「' + m.stk.name + '」' : ''), 0)];
    else if (m.voice) {
      // 語音訊息的逐字稿裡也可能帶著（動作）：一樣拆成旁白頁，說出口的部分才掛名牌、配播放鈕
      var vps = split && m.from === 'npc' ? splitActs(m.voice.tx || '') : [];
      out = vps.some(function (p) { return !p.a; }) ? vps.map(function (p, k) { return mk(p.a ? 'act' : 'voice', p.a ? p.s : noEmoji(p.s), k); }) : [mk('voice', noEmoji(m.voice.tx || '') || '（語音）', 0)];
    }
    else if (m.money) out = [mk('money', m.from === 'me' ? '你傳了一個' + (m.money.type === 'rp' ? '紅包' : '轉帳') + (m.money.note ? '「' + m.money.note + '」' : '') : (m.money.type === 'rp' ? who + '傳來一個紅包' : who + '轉帳 ' + m.money.amt + ' 給你') + (m.money.note ? '「' + m.money.note + '」' : ''), 0)];
    else if (m.card) out = [mk('narr', who + ' ' + cardText(m.card), 0)];
    else if (m.files) out = [mk('narr', who + '傳了' + (m.files.length > 1 ? ' ' + m.files.length + ' 個檔案：' : '檔案：') + m.files.map(function (f) { return '《' + f.name + '》'; }).join('') + (m.text ? '　' + m.text : ''), 0)];
    else {
      var text = String(m.text || '');
      var parts = split ? splitActs(text) : [{ a: false, s: text }];
      if (!parts.length) parts = [{ a: false, s: text }];
      out = parts.map(function (p, k) { return mk(p.a ? 'act' : 'say', p.a ? p.s : noEmoji(p.s), k); });
    }
    var emo = m.from === 'npc' ? emoOf(m.text || (m.voice && m.voice.tx) || '', base) : 'normal';
    out.forEach(function (L, k) { L.emo = emo; L.last = k === out.length - 1; if (m.failed) L.failed = true; });
    return out;
  }

  // ============================================================
  // 來源：一對一（Main）
  // ============================================================
  function MainSource(inst) {
    var me = { name: '' }, memo = typeof WeakMap === 'function' ? new WeakMap() : null;
    try { var se = JSON.parse(localStorage.getItem('yowen_session') || 'null'); if (se && se.nick) me.name = se.nick; } catch (e) { /* 略過 */ }
    W.api('/api/home/summary?view=names').then(function (d) { var u = d && d.user; if (u && (u.nickname || u.name)) me.name = u.nickname || u.name; }).catch(function () {});
    function L() { return inst.__live || { convOf: {}, charOf: {} }; }
    function sigOf(m) { return [m.text, m.sid, m.pic, m.picSrv, m.picCap, m.type, m.failed ? 1 : 0, m.voice ? m.voice.tx : '', m.st, m.img ? 1 : 0, m.card ? 1 : 0, m.stkUrl, m.inv ? 1 : 0].join('\u0001'); }
    function mapOne(m, ch, who) {
      var o = { key: m.sid ? 's:' + m.sid : 'l:' + m.id, sid: m.sid || null, id: m.id, from: m.from === 'me' ? 'me' : m.from === 'sys' ? 'sys' : 'npc', speaker: ch ? ch.id : who, ts: m.ts, text: String(m.text || ''), failed: !!m.failed };
      if (m.voice) o.voice = { tx: String(m.voice.tx || ''), dur: m.voice.dur || 1, audio: m.voice.audio || '' };
      if (m.pic || m.picGrad || m.picCap) { o.pic = /^blob:/.test(m.pic || '') ? m.pic : (m.picSrv || m.pic || ''); o.picCap = m.picCap || ''; o.picGrad = m.picGrad || null; o.vid = m.vid || null; }
      if (m.type === 'stk') { var st = null; try { st = inst.stkGet ? inst.stkGet(m.stkId || m.sid) : null; } catch (e) { st = null; } o.stk = { url: m.stkUrl || (st && st.u) || '', name: m.stkName || (st && st.n) || '' }; o.text = ''; }
      if (m.type === 'rp' || m.type === 'tf') o.money = { type: m.type, amt: m.amt, note: m.note || '', st: m.st || '', mid: m.id };
      if (m.card) o.card = m.card;
      if (m.files) o.files = m.files;
      if (m.img && !o.pic) { o.picGrad = ['#7B86B8', '#3B4470']; o.picCap = ''; }
      if (m.type === 'inv' || m.inv) { o.from = m.from === 'me' ? 'me' : 'npc'; o.text = o.text || '（一起聽的邀請）'; }
      return o;
    }
    var src = {
      kind: 'main', group: false,
      who: function () { return inst.state.who; },
      conv: function () { return L().convOf[inst.state.who] || null; },
      convId: function () { var c = src.conv(); return c ? c.id : ''; },
      active: function () { return inst.state.view === 'chat' && !!src.conv(); },
      title: function () { var c = src.char(); return (c && c.name) || 'TA'; },
      char: function (id) { var c = L().charOf[inst.state.who]; return !id || (c && c.id === id) ? c : null; },
      chars: function () { var c = L().charOf[inst.state.who]; return c ? [c] : []; },
      nameOf: function (id) { var c = src.char(id) || src.char(); return (c && c.name) || 'TA'; },
      meName: function () { return me.name || '我'; },
      // 每則訊息只在內容變了才重新換算（長對話、串流時不會每次整段重算）
      messages: function () {
        var who = inst.state.who, ch = L().charOf[who], list = (inst.state.threads && inst.state.threads[who]) || [];
        // TA 用工具的操作卡片（os/chat-live.js）不當成旁白，跟群聊一樣
        return list.filter(function (m) { return !(m.xk === 'op' && m.op && m.op.tool); }).map(function (m) {
          if (!memo) return mapOne(m, ch, who);
          var sig = sigOf(m), c = memo.get(m);
          if (c && c.sig === sig && c.ch === ch) return c.o;
          var o = mapOne(m, ch, who); memo.set(m, { sig: sig, ch: ch, o: o }); return o;
        });
      },
      typing: function () { var c = src.char(); return inst.state.typing && inst.state.typing === inst.state.who ? [c ? c.id : inst.state.who] : []; },
      send: function (text) { return inst.send(text); },
      getDraft: function () { return String(inst.state.draft || ''); },
      refreshDraft: function () { inst.__refreshComposer?.(); },
      setDraft: function (text) {
        // The regular adapter already handles per-tab and local conflicts.
        // Update just the hidden composer, not the entire message list.
        if (!inst.__editDraft?.(text)) inst.setState({draft:text});
        return inst.state.draft === text;
      },
      settings: function () { var c = src.conv(); return (c && c.settings) || {}; },
      saveSettings: function (patch, expected) {
        var c = src.conv(); if (!c) return Promise.reject(new Error('這段聊天還沒有接上'));
        return W.api('/api/conversations/' + encodeURIComponent(c.id), { method: 'PUT', body: { settings: patch, ifVnSaves: expected } }).then(function (r) {
          if (expected && (!r?.settings || r.id !== c.id)) throw new Error('書籤更新尚未確認');
          c.settings = (r && r.settings) || Object.assign({}, c.settings, patch); return c.settings;
        });
      },
      reload: function () { return inst.__loadThread ? inst.__loadThread(inst.state.who) : Promise.resolve(); },
      // 一般聊天的捲動區：微信風外觀用 .wx-scroll，原型用 #msglist；兩個都捲到底
      toBottom: function () { try { var r = W.root() || document; Array.prototype.forEach.call(r.querySelectorAll('#msglist, .wx-scroll'), function (el) { el.scrollTop = el.scrollHeight; }); if (inst.toBottom) inst.toBottom(); } catch (e) { /* 略過 */ } },
      under: function () {
        var s = inst.state || {};
        if (s.call || s.prof || s.side || s.lkOn || s.stkMgr || s.stkDet || s.rpv || s.tfv || s.pay || s.sheet || s.ctPv) return true;
        var r = W.root();
        return !!(r && r.querySelector('.xp-ov, .xm-sheet'));
      },
      // 主題換了（聊天背景、配色、深淺）：拿這幾個參照比對，不必每次算樣式
      lookRefs: function () { var s = inst.state || {}; return [s.look, s.theme, document.documentElement.classList.contains('wos-skin')]; },
      openMoney: function (m) { if (typeof inst.openMoney === 'function' && m && m.money) { inst.openMoney(inst.state.who, m.money.mid); return true; } return false; },
      openTools: function () { inst.setState({ sheet: 'more' }); },
      prepare: function () { try { if (inst.state.replyTo) inst.setState({ replyTo: null }); } catch (e) { /* 略過 */ } },
      look: function () {
        var r = W.root(), ml = document.getElementById('msglist'), view = ml && ml.parentElement, dark = true, accent = null, img = '', font = '';
        try { var col = getComputedStyle(view || r).color; dark = !window.VNArt || window.VNArt.color.lum(col) > 0.4; } catch (e) { dark = true; }
        var lk = (inst.state && inst.state.look) || {}, X = window.WXT;
        var tid = /^wxt_/.test(lk.pk || '') ? lk.pk.slice(4) : '';
        if (tid && X && X.get(tid)) { var T = X.get(tid); accent = T.p.ac; dark = !!T.dark; if (/hand|round|pixel|mono/.test(T.font)) font = X.font(tid); }
        else if (document.documentElement.classList.contains('wos-skin')) { try { accent = getComputedStyle(document.documentElement).getPropertyValue('--sk-ac').trim() || null; } catch (e) { accent = null; } }
        // 聊天背景是照片（自己的、圖庫、Liquid 夜色）就當場景；只是花紋或漸層就用畫好的場景
        try {
          var wall = view && view.children[1], bg = wall ? getComputedStyle(wall).backgroundImage : '';
          var mm = /url\("?((?:blob:|https?:|data:image\/(?:png|jpe?g|webp))[^")]+)"?\)/i.exec(bg || '');
          if (mm && !/data:image\/svg/.test(mm[1])) img = mm[1];
        } catch (e) { img = ''; }
        return { dark: dark, accent: accent, img: img, font: font };
      }
    };
    return src;
  }

  // ============================================================
  // 來源：群聊（Group.html，group.js 的 window.GR）
  // ============================================================
  function GroupSource(GR) {
    var S = GR.S, sess = '', memo = typeof WeakMap === 'function' ? new WeakMap() : null;
    try { var se = JSON.parse(localStorage.getItem('yowen_session') || 'null'); if (se && se.nick) sess = se.nick; } catch (e) { /* 略過 */ }
    var src = {
      kind: 'group', group: true,
      conv: function () { return S.conv; },
      convId: function () { return S.conv ? S.conv.id : ''; },
      active: function () { return S.view === 'room' && !!S.conv; },
      title: function () { return (S.conv && S.conv.title) || '群組'; },
      char: function (id) { return id ? S.byId[id] || null : null; },
      chars: function () { return ((S.conv && S.conv.members) || []).map(function (id) { return S.byId[id]; }).filter(Boolean); },
      nameOf: function (id) { try { return GR.nameOf(id); } catch (e) { var c = S.byId[id]; return (c && c.name) || '角色'; } },
      meName: function () { var s = (S.conv && S.conv.settings) || {}; return s.myNick || sess || '我'; },
      messages: function () {
        return (S.msgs || []).map(function (m) {
          var sig = m && (String(m.content) + '|' + m.kind + '|' + (m.local ? 1 : 0) + '|' + JSON.stringify(m.meta || {}).length);
          var c = memo && m && memo.get(m);
          if (c && c.sig === sig) return c.o;
          var o = fromRaw(m); if (o && m.local) { o.key = 'l:' + m.id; o.sid = null; }
          if (memo && m) memo.set(m, { sig: sig, o: o });
          return o;
        }).filter(Boolean);
      },
      typing: function () { return Object.keys(S.typing || {}).filter(function (k) { return S.typing[k]; }); },
      send: function (text) { return GR.send(text); },
      getDraft: function () { var d = document.getElementById('gdraft'); return d ? d.value : String(S.draft || ''); },
      setDraft: function (text) { return GR.editDraft(text); },
      refreshDraft: function () { GR.refreshDraft(); },
      settings: function () { return (S.conv && S.conv.settings) || {}; },
      saveSettings: function (patch, expected) {
        const id = src.convId();
        return GR.saveSettings(patch, {ifVnSaves:expected}).then(function (c) {
          if (expected && (!c?.settings || c.id !== id)) throw new Error('書籤更新尚未確認');
          return c?.settings || src.settings();
        });
      },
      reload: function () { return GR.loadMsgs().then(function () { GR.repaintMsgs(); }); },
      toBottom: function () { var b = document.getElementById('gmsgs'); if (b) b.scrollTop = b.scrollHeight; },
      under: function () { var sh = document.getElementById('gsheet'); return !!(sh && !sh.hidden); },
      lookRefs: function () { var t = null; try { t = GR.theme(S.conv); } catch (e) { t = null; } return [t && t.id]; },
      openMoney: function () { return false; },
      openTools: null,
      look: function () {
        var t = null; try { t = GR.theme(S.conv); } catch (e) { t = null; }
        return { dark: !t || t.id === 'night', accent: t ? t.b : null, img: '', font: '' };
      }
    };
    return src;
  }

  // ============================================================
  // 舞台
  // ============================================================
  var V = null;   // 目前開著的舞台
  // App 配樂：舞台開著時換成「視覺小說模式」那一首（我的 › 通知與聲音 › App 配樂可以指定，也可以用自己匯入的歌）
  function ostSub(on) { try { var O = window.top.WarmthOST; if (O && O.sub && O.app && O.app('VN')) O.sub(on ? 'VN' : null); } catch (e) { /* 略過 */ } }

  function open(src, opts) {
    opts = opts || {};
    if (V) { if (V.src === src && V.conv === src.convId()) return; close({ quick: true }); }
    var conv = src.convId(), owner = W.draftOwner();
    if (!conv || !W.isCurrentProfile()) return;
    // 頭像徽章先讀好（肖像窗要用它的顏色、字、圖案；插畫頭像要換成照片肖像），最多等 1.5 秒
    var badges = new Promise(function (res) { var cs = src.chars(), n = cs.length; if (!n) { res(); return; } cs.forEach(function (ch) { badgeInfo(ch, function () { if (--n <= 0) res(); }); }); setTimeout(res, 1500); });
    var stages = src.group ? Promise.resolve() : Promise.race([loadStages(src.chars()).then(function () {
      if (prefs().l2d && src.chars().some(l2dStageOf)) return loadL2D();
    }), new Promise(function (res) { setTimeout(res, 2500); })]);
    var packs = loadArtMap().then(function () { return Promise.race([packPrep(src.chars()), new Promise(function (res) { setTimeout(res, 2500); })]); });
    var skins = Promise.race([skinPrep(), new Promise(function (res) { setTimeout(res, 2500); })]);
    Promise.all([loadArt(), packs, badges, stages, skins]).then(function (r) { var ok = r[0];
      if (!ok) { W.toast('視覺小說模式載入失敗，先用一般聊天'); return; }
      if (!W.isCurrentProfile() || W.draftOwner() !== owner || !src.active() || src.convId() !== conv || V) return;
      build(src, opts);
    });
  }

  function build(src, opts) {
    var A = window.VNArt, conv = src.convId(), p = prefs();
    var el = document.createElement('div');
    el.className = 'vn';
    el.setAttribute('role', 'region');
    el.setAttribute('aria-label', '視覺小說模式：' + src.title());
    el.setAttribute('data-mode', 'play');
    el.innerHTML =
      '<div class="vn-scene"><div class="vn-bg"></div><div class="vn-photo" hidden></div><div class="vn-tint" hidden></div><div class="vn-shade"></div><div class="vn-grain"></div><div class="vn-fx"></div></div>' +
      '<div class="vn-deco" aria-hidden="true"><div class="vn-word"></div><div class="vn-tag"></div></div>' +
      '<div class="vn-cast" aria-hidden="true"></div>' +
      '<div class="vn-floor" aria-hidden="true"></div>' +
      '<div class="vn-cg"><figure></figure></div>' +
      '<div class="vn-chap" aria-hidden="true"><span></span></div>' +
      '<div class="vn-top"><button type="button" class="vn-back" data-a="exit" aria-label="回到一般聊天">' + icon(IC.back) + '<span>聊天</span></button><span class="sp"></span>' +
        '<button type="button" class="vn-chip" data-a="mock" hidden><span>示範回覆</span></button>' +
        '<button type="button" class="vn-ib vn-vt" data-a="vtoggle" aria-pressed="true" aria-label="角色語音">' + icon(IC.spk) + '</button>' +
        '<button type="button" class="vn-ib" data-a="bare" aria-label="隱藏介面，只看場景">' + icon(IC.eyeOff) + '</button></div>' +
      '<button type="button" class="vn-tip" data-a="tipcast" hidden></button>' +
      '<button type="button" class="vn-tip vn-l2dask" data-a="l2dask" hidden></button>' +
      '<div class="vn-review" hidden><span data-r="t">回顧中</span><button type="button" data-a="now"><span>回到現在</span></button></div>' +
      '<div class="vn-choices" hidden role="group" aria-label="回覆選項"></div>' +
      '<section class="vn-box" aria-label="對話框">' +
        '<div class="vn-name"><span class="np" aria-hidden="true"><span class="br">【</span><span class="nm"></span><span class="br">】</span></span><i class="ln" aria-hidden="true"></i><span class="vn-nmx"></span><button type="button" class="vn-rc" data-a="recap" hidden></button></div>' +
        '<button type="button" class="vn-more" data-a="more" aria-label="更多：隱藏介面、選項、回檔、立繪、回到一般聊天" aria-haspopup="menu">' + DOTS + '</button>' +
        '<div class="vn-main">' +
          '<div class="vn-say" aria-hidden="true"></div><div class="vn-say vn-meas" aria-hidden="true"></div>' +
          '<div class="vn-in"><div class="vn-ctx" aria-live="off"></div><label class="sr" for="vn-ta-' + esc(conv) + '">想說的話</label><textarea id="vn-ta-' + esc(conv) + '" rows="2" maxlength="4000" enterkeyhint="send" autocomplete="off"></textarea>' +
            '<div class="vn-inbar"><button type="button" class="vn-tbtn" data-a="opts">給我選項</button><span class="grow"></span>' +
            '<button type="button" class="vn-ib vn-mic" data-a="mic" aria-label="用說的輸入" aria-pressed="false" hidden>' + icon(IC.mic) + '</button>' +
            '<button type="button" class="vn-send" data-a="send" aria-label="送出" disabled><span>' + icon(IC.send) + '</span></button></div></div>' +
          '<div class="vn-cue" aria-hidden="true"></div>' +
        '</div>' +
        '<nav class="vn-menu" aria-label="故事選單"></nav>' +
      '</section>' +
      '<div class="vn-live sr" aria-live="polite"></div>' +
      '<div class="vn-toast" role="status" aria-live="polite"></div>' +
      '<div class="vn-barehint" aria-hidden="true">點一下畫面回來</div>' +
      '<div class="vn-veil"></div>';
    var q = function (s) { return el.querySelector(s); };
    var v = V = {
      src: src, conv: conv, owner: W.draftOwner(), el: el, q: q, A: A,
      sayEl: q('.vn-say:not(.vn-meas)'), measEl: q('.vn-meas'), nameEl: q('.vn-name'), ta: q('textarea'), cue: q('.vn-cue'), cast: q('.vn-cast'),
      lines: [], idx: -1, page: 0, pages: [], cur: null, mode: 'play',
      tw: { t: 0, i: 0, cs: null, done: true }, timers: [], auto: false, skip: false, bare: false, review: false,
      sprites: {}, slots: [], spoke: {}, front: null, base: 'normal', pal: null, voice: null, offs: [], typingAt: 0, waitT: 0, panel: null, pop: null,
      lineMemo: typeof WeakMap === 'function' ? new WeakMap() : null, sceneTs: 0, amb: A.ambient ? A.ambient() : null, split: p.split
    };
    // 草稿：一般聊天裡打到一半的字接著用
    v.ta.value = v.saved = src.getDraft();
    v.ta.placeholder = src.group ? '想對大家說的話……' : '想對' + src.title() + '說的話……';
    el.style.setProperty('--vn-arch', A.archMask());
    applySkin(v);
    document.body.appendChild(el);
    v.lookRefs = src.lookRefs ? src.lookRefs() : null;
    layout(); look(); updateSend();
    v.lines = buildAll();
    bind();
    if (src.prepare) src.prepare();
    if (src.group) hookBanner(true);
    checkMock();
    loadBase();
    // 進場：平板撐滿畫面時先用一層幕遮住，換好尺寸再拉開；手機直接淡入
    var wide = canWide();
    el.style.opacity = '0';
    var reveal = function () {
      if (V !== v || !sameRoom(v)) return;
      el.classList.add('enter');
      requestAnimationFrame(function () { el.style.opacity = ''; });
      later(1800, function () { el.classList.remove('enter'); });
      document.documentElement.classList.add('vn-on');
      ostSub(true);
      if (!p.hint) { setPrefs(function (x) { x.hint = true; }); later(2400, function () { toast('點一下看下一句，輪到你時直接在框裡打字'); }); }
      later(3400, tipCast);
    };
    if (wide) {
      el.style.opacity = '1'; el.querySelector('.vn-veil').classList.add('on');
      setWide(true, function () { if (V !== v) return; layout(); look(); entryPoint(); el.querySelector('.vn-veil').classList.remove('on'); reveal(); });
    } else { entryPoint(); requestAnimationFrame(function () { reveal(); }); }
    syncToggle();
  }

  function later(ms, fn) { if (!V) return 0; var t = setTimeout(fn, ms); V.timers.push(t); if (V.timers.length > 80) V.timers = V.timers.slice(-40); return t; }
  function toast(t) {
    if (!V) return;
    var el = V.q('.vn-toast'); el.textContent = t; el.classList.toggle('low', !!V.panel); el.classList.add('on');
    clearTimeout(V.toastT); V.toastT = setTimeout(function () { el.classList.remove('on'); }, 2600);
  }

  function close(opts) {
    opts = opts || {};
    var v = V; if (!v) return;
    V = null;
    cancelLogRead(v);
    clearTimeout(v.tw.t); clearTimeout(v.waitT); clearTimeout(v.autoT); clearTimeout(v.toastT); clearTimeout(v.idleT); clearTimeout(v.holdT); clearTimeout(v.chapT);
    v.timers.forEach(clearTimeout);
    v.offs.forEach(function (f) { try { f(); } catch (e) { /* 略過 */ } });
    stopVoice(v); stopMic(v);
    Object.keys(v.sprites).forEach(function (id) { l2dDrop(v.sprites[id]); });
    if (v.amb) v.amb.stop();
    if (v.src.group) hookBanner(false);
    // The normal editor owns the latest draft. Never copy text during
    // teardown: its room may have changed underneath this view.
    if (sameRoom(v)) v.src.refreshDraft?.();
    document.documentElement.classList.remove('vn-on');
    ostSub(false);
    var done = function () {
      Object.keys(v.sprites).forEach(function (id) { wlDrop(v.sprites[id]); });
      if (v.el.parentNode) v.el.parentNode.removeChild(v.el);
      syncToggle();
      // 回到一般聊天時停在最新的訊息（舞台開著時一般聊天沒有在捲動）
      requestAnimationFrame(function () { try { if (!V && sameRoom(v) && v.src.toBottom) v.src.toBottom(); } catch (e) { /* 略過 */ } });
    };
    if (opts.quick) { if (isWide()) setWide(false, null, true); done(); return; }
    if (isWide()) {
      // 平板：幕很快蓋上（約 0.2 秒），外框立刻開始縮回手機大小；縮到大半時舞台就開始淡出，不留全黑的停頓
      var veil = v.el.querySelector('.vn-veil'); veil.classList.add('quick', 'on');
      setTimeout(function () {
        setWide(false, null, false, 420);
        setTimeout(function () { v.el.classList.add('leave', 'quick'); setTimeout(done, 300); }, 220);
      }, 170);
      return;
    }
    v.el.classList.add('leave');
    setTimeout(done, REDUCE ? 160 : 420);
  }

  // 群聊時外殼的訊息橫幅：同一段聊天就不跳（下一句不會先被橫幅講出來）
  var prevViewing = null;
  function hookBanner(on) {
    if (on) {
      if (window.__vnViewing) return;
      prevViewing = typeof window.__wosViewingConv === 'function' ? window.__wosViewingConv : null;
      window.__vnViewing = true;
      window.__wosViewingConv = function () { if (V && V.src.group) return V.conv; return prevViewing ? prevViewing() : null; };
    } else if (window.__vnViewing) {
      window.__vnViewing = false;
      if (prevViewing) window.__wosViewingConv = prevViewing; else { try { delete window.__wosViewingConv; } catch (e) { window.__wosViewingConv = undefined; } }
      prevViewing = null;
    }
  }

  // ---------- 版面 ----------
  function layout() {
    var v = V; if (!v) return;
    var w = window.innerWidth || 390, h = window.innerHeight || 844;
    var land = w > h * 1.05, tab = Math.min(w, h) >= 600;
    v.el.setAttribute('data-orient', land ? 'land' : 'port');
    v.el.setAttribute('data-size', tab ? 'tab' : 'phone');
    v.w = w; v.h = h; v.land = land; v.tab = tab;
    var box = v.q('.vn-box'), r = box.getBoundingClientRect();
    v.boxTop = r.top > 0 && r.top < h ? Math.round(r.top) : Math.round(h * 0.76);
    v.el.style.setProperty('--vn-boxh', Math.round(h - v.boxTop) + 'px');
    v.el.style.setProperty('--vn-cgb', Math.round(h - v.boxTop + 40) + 'px');
    fitChoices();
  }
  // 人物站的位置（給場景決定道具放哪一側）：一對一靠右三分之一；群聊大家分散
  function figX() { var v = V; if (ebox() && !v.src.group) return 0.5; return v.src.group ? 0.62 : v.land ? 0.7 : 0.64; }
  function look() {
    var v = V; if (!v) return;
    var A = v.A, L = v.src.look(), C = A.color, el = v.el;
    // 空盒子：不跟聊天主題走，固定是灰紫的夜色（對話框、選單字都是白字）
    var pal = v.pal = ebox() ? A.palette({ dark: true, accent: '#8E86C8' }) : A.palette({ dark: L.dark, accent: L.accent });
    var p = prefs(), a = BOXA[p.box];
    el.setAttribute('data-tone', pal.tone);
    var set = function (k, val) { el.style.setProperty(k, val); };
    set('--vn-deep', pal.deep); set('--vn-mid', pal.mid); set('--vn-light', pal.light); set('--vn-glow', pal.glow);
    set('--vn-ink', pal.ink); set('--vn-grain', A.grain());
    set('--vn-warn', pal.dark ? '#F2B8C0' : '#9C3044');
    if (pal.dark) {
      set('--vn-sub', C.rgba(pal.sub, 0.86)); set('--vn-line', C.rgba(pal.glow, 0.6)); set('--vn-line2', C.rgba(pal.glow, 0.17));
      set('--vn-boxbg', 'linear-gradient(180deg, ' + C.rgba(C.mix(pal.deep, pal.mid, 0.12), a) + ', ' + C.rgba(C.mix(pal.deep, pal.mid, 0.5), a - 0.04) + ')');
      set('--vn-floorc', C.rgba(pal.deep, 0.62));
      set('--vn-scrim', C.mix(pal.deep, '#000000', 0.18)); set('--vn-ac', C.mix(pal.glow, pal.light, 0.3)); set('--vn-chbg', 'linear-gradient(180deg, ' + C.rgba(pal.deep, 0.92) + ', ' + C.rgba(C.mix(pal.deep, pal.mid, 0.6), 0.9) + ')');
    } else {
      set('--vn-sub', C.rgba(pal.ink, 0.64)); set('--vn-line', 'rgba(255,255,255,.96)'); set('--vn-line2', C.rgba(pal.ink, 0.16));
      set('--vn-boxbg', 'linear-gradient(180deg, ' + C.rgba('#FFFFFF', Math.min(0.97, a + 0.02)) + ', ' + C.rgba(C.mix(pal.light, '#FFFFFF', 0.35), a - 0.03) + ')');
      set('--vn-floorc', C.rgba(C.mix(pal.light, '#FFFFFF', 0.3), 0.58));
      set('--vn-scrim', C.mix(pal.light, '#FFFFFF', 0.62)); set('--vn-ac', C.mix(pal.deep, pal.ink, 0.25)); set('--vn-chbg', 'linear-gradient(180deg, rgba(255,255,255,.95), ' + C.rgba(C.mix(pal.light, '#FFFFFF', 0.4), 0.92) + ')');
    }
    if (L.font && !ebox()) set('--vn-font', L.font); else el.style.removeProperty('--vn-font');
    v.photo = SK && SK.scenes.length ? '' : (L.img || '');
    paintScene(false);
  }
  // 場景：依這一句說出的時間（或現在）畫；換時段時交叉淡化
  function paintScene(fade) {
    var v = V; if (!v) return;
    var A = v.A, pal = v.pal, p = prefs(), el = v.el;
    var pick = v.pick = A.pick(v.sceneTs || Date.now(), p.scene === 'auto' ? '' : p.scene);
    var bg = v.q('.vn-bg'), ph = v.q('.vn-photo'), tint = v.q('.vn-tint'), sk = skinScene(v);
    if (sk) {
      // 介面包的背景圖：鋪滿，換圖時交叉淡化
      ph.hidden = true; tint.hidden = true;
      var cur = bg.lastElementChild;
      if (!cur || cur.getAttribute('data-sk') !== sk.id) {
        var im = document.createElement('div'); im.className = 'vn-bgl vn-bgi'; im.setAttribute('data-sk', sk.id);
        im.style.backgroundImage = 'url("' + sk.url + '")';
        var olds0 = Array.prototype.slice.call(bg.children);
        if (fade && !REDUCE && olds0.length) {
          im.style.opacity = '0'; bg.appendChild(im);
          requestAnimationFrame(function () { requestAnimationFrame(function () { im.style.opacity = '1'; }); });
          setTimeout(function () { olds0.forEach(function (o) { if (o.parentNode && o !== im) o.parentNode.removeChild(o); }); }, 900);
        } else { bg.innerHTML = ''; bg.appendChild(im); }
      }
      v.skScene = sk.id;
    } else if (v.photo) {
      bg.innerHTML = ''; ph.hidden = false; tint.hidden = false;
      ph.style.backgroundImage = 'url("' + v.photo.replace(/"/g, '%22') + '")';
      el.style.setProperty('--vn-pb', pal.dark ? '.74' : '1.05');
    } else {
      ph.hidden = true; tint.hidden = true;
      var lay = document.createElement('div'); lay.className = 'vn-bgl';
      lay.innerHTML = A.scene(pick.kind, v.w, v.h, pal, v.conv, { g: groundAt(), f: figX() });
      var olds = Array.prototype.slice.call(bg.children);
      if (fade && !REDUCE && olds.length) {
        lay.style.opacity = '0'; bg.appendChild(lay);
        requestAnimationFrame(function () { requestAnimationFrame(function () { lay.style.opacity = '1'; }); });
        setTimeout(function () { olds.forEach(function (o) { if (o.parentNode) o.parentNode.removeChild(o); }); }, 900);
      } else { bg.innerHTML = ''; bg.appendChild(lay); }
    }
    v.sceneKind = pick.kind;
    var fx = v.q('.vn-fx');
    if (sk) { fx.innerHTML = ''; fx.removeAttribute('data-k'); }
    else if (!REDUCE) { if (fx.getAttribute('data-k') !== pick.fx || !fx.firstChild) { fx.setAttribute('data-k', pick.fx); fx.innerHTML = A.fx(pick.fx, v.tab ? 46 : 30, v.conv); } } else fx.innerHTML = '';
    v.q('.vn-word').textContent = pick.word;
    var right = figX() > 0.5;
    el.style.setProperty('--wx', right ? (v.land ? '7%' : '5%') : 'auto'); el.style.setProperty('--wxr', right ? 'auto' : '5%');
    el.style.setProperty('--wy', v.land ? '19%' : '20%');
    if (v.amb) v.amb.set(pick.sound, AMB[p.amb]);
  }
  // 地面線：名牌上方留一段空（名牌、對話框那一帶不放直立的道具）
  function groundAt() { var v = V, plate = v.boxTop - 50; return clamp((plate - (v.land ? 70 : 64)) / v.h, 0.5, 0.8); }
  function sceneFor(ts) {
    var v = V; if (!v || v.photo || (SK && SK.scenes.length ? !!prefs().bg[v.conv] : prefs().scene !== 'auto')) return;
    var k = v.A.pick(ts || Date.now()).kind;
    v.sceneTs = ts || 0;
    if (k !== v.sceneKind) paintScene(true);
  }
  var rsT = 0;
  function onResize() {
    clearTimeout(rsT);
    rsT = setTimeout(function () { if (!V) return; var ow = V.w, oh = V.h; layout(); if (Math.abs(ow - V.w) > 40 || Math.abs(oh - V.h) > 80) { look(); rebuildCast(); } else place(); showCurrent(true); }, 160);
  }

  // ---------- 平板：把聊天的視窗撐滿整個畫面 ----------
  function winEl() { try { var fe = window.frameElement; return fe && fe.closest ? fe.closest('.wos-win') : null; } catch (e) { return null; } }
  function canWide() {
    if (!prefs().wide) return false;
    var w = winEl(); if (!w) return false;
    var lay = w.parentElement;
    return !!(lay && lay.classList && lay.classList.contains('wos-tab'));
  }
  function isWide() { var w = winEl(); return !!(w && w.classList.contains('vn-wide')); }
  function setWide(on, cb, instant, dur) {
    var w = winEl(), T = topWin();
    if (!w || !T) { if (cb) cb(); return; }
    var doc = w.ownerDocument;
    if (!doc.getElementById('vn-wide-css')) {
      var st = doc.createElement('style'); st.id = 'vn-wide-css';
      st.textContent = '#wos-layer .wos-win.vn-wide{left:0!important;top:0!important;width:100%!important;height:100%!important;border-radius:0!important;box-shadow:none!important}';
      doc.head.appendChild(st);
    }
    if (on === w.classList.contains('vn-wide')) { if (cb) cb(); return; }
    var r0 = w.getBoundingClientRect();
    w.classList.toggle('vn-wide', on);
    var r1 = w.getBoundingClientRect();
    if (instant || REDUCE || !r1.width || !r1.height) { if (cb) setTimeout(cb, 60); return; }
    // 只動 transform：先擺回原本的大小，再放開讓它長到新的大小（裡面是一層幕，拉伸看不出來）
    var ms = dur || 500;
    w.style.transition = 'none';
    w.style.transformOrigin = '0 0';
    w.style.transform = 'translate(' + (r0.left - r1.left) + 'px,' + (r0.top - r1.top) + 'px) scale(' + (r0.width / r1.width) + ',' + (r0.height / r1.height) + ')';
    void w.offsetWidth;
    w.style.transition = 'transform ' + ms + 'ms cubic-bezier(.22,1,.36,1)';
    w.style.transform = 'none';
    var fin = function () { w.style.transition = ''; w.style.transform = ''; w.style.transformOrigin = ''; if (cb) cb(); cb = null; };
    setTimeout(fin, ms + 40);
  }

  // ---------- 台詞 ----------
  // 每則訊息算一次（訊息物件沒變就直接用上次的結果），再補上跨訊息的資訊：日期轉場、照片要不要提早亮出來
  function buildAll() {
    var v = V, src = v.src, split = v.split, base = v.base, memo = v.lineMemo, out = [], prev = null, prevDay = 0;
    var msgs = src.messages();
    for (var i = 0; i < msgs.length; i++) {
      var m = msgs[i], c = memo && memo.get(m), ls;
      if (!c || c.split !== split || c.base !== base) { c = { split: split, base: base, ls: linesOf(m, src.nameOf, base, split), day: dayNo(m.ts) }; if (memo) memo.set(m, c); }
      ls = c.ls;
      // 隔了一天、或隔了三個小時以上：這則訊息的第一頁帶一個日期轉場
      ls[0].tc = prev && (prevDay !== c.day || m.ts - prev.ts >= 3 * 3600e3) ? md(m.ts) + '・' + period(m.ts) : '';
      for (var k = 0; k < ls.length; k++) { ls[k].cgm = null; out.push(ls[k]); }
      prev = m; prevDay = c.day;
    }
    // 照片：同一個人前一句說「給你看」之類的，說那句時就把照片一起亮出來；照片之後緊接的那一句也留著照片
    for (var j = 0; j < out.length; j++) {
      var L = out[j]; if (L.kind !== 'pic' || L.from !== 'npc') continue;
      var pv = out[j - 1], nx = out[j + 1];
      if (pv && pv.speaker === L.speaker && pv.from === 'npc' && (pv.kind === 'say' || pv.kind === 'act') && L.ts - pv.ts < 60e3 && /給你看|你看|看看|拍了|拍的|照片|這張/.test(pv.text)) pv.cgm = L.m;
      if (nx && nx.speaker === L.speaker && nx.from === 'npc' && (nx.kind === 'say' || nx.kind === 'act') && nx.ts - L.ts < 60e3) nx.cgm = L.m;
    }
    return out;
  }
  function findIdx(cur) {
    if (!cur || !V) return -1;
    var ls = V.lines, i;
    for (i = ls.length - 1; i >= 0; i--) if (ls[i].key === cur.key) return i;
    for (i = ls.length - 1; i >= 0; i--) {
      if (cur.sid && ls[i].sid === cur.sid && ls[i].part === cur.part) return i;
      if (ls[i].id === cur.id && ls[i].part === cur.part && (!cur.sid || !ls[i].sid)) return i;
    }
    for (i = ls.length - 1; i >= 0; i--) if ((cur.sid && ls[i].sid === cur.sid) || ls[i].id === cur.id) return i;
    return -1;
  }
  // 進來時從哪一句開始：上次看到哪裡（這台裝置記得）之後的；都看過了就停在最後一句，等你開口
  function castInit() {
    var v = V, ids = [], max = slotMax();
    for (var i = v.lines.length - 1; i >= 0 && ids.length < max; i--) { var sp = v.lines[i].from === 'npc' && v.lines[i].speaker; if (sp && ids.indexOf(sp) < 0 && v.src.char(sp)) ids.push(sp); }
    v.src.chars().forEach(function (c) { if (ids.length < max && ids.indexOf(c.id) < 0) ids.push(c.id); });
    ids.forEach(function (id, k) { v.spoke[id] = -k; if (ensureSlot(id, true) >= 0 && !v.sprites[id]) makeSprite(id); });
    v.front = ids[0] || null;
    place();
  }
  function entryPoint() {
    var v = V, ls = v.lines, seen = prefs().seen[v.conv], at = -1;
    castInit();
    if (seen) for (var i = ls.length - 1; i >= 0; i--) if (ls[i].sid === seen) { at = i; break; }
    if (!ls.length) { setMode(v.src.typing().length ? 'wait' : 'input'); return; }
    if (at >= 0 && at < ls.length - 1) { show(at + 1); return; }
    if (at < 0) {
      // 第一次用：從最後一段 TA 說的話開始播
      var j = ls.length - 1;
      while (j > 0 && ls[j - 1].from !== 'me' && ls.length - j < 10) j--;
      show(j);
      return;
    }
    show(ls.length - 1, { instant: true, voice: false });
    if (ls[ls.length - 1].from !== 'npc' || v.src.typing().length) later(500, function () { if (V === v && v.tw.done && v.idx === v.lines.length - 1) caughtUp(); });
  }
  function markSeen(line) {
    if (!line || !line.sid || !line.last || !V || V.review) return;
    var c = V.conv;
    setPrefs(function (p) { p.seen[c] = line.sid; var ks = Object.keys(p.seen); if (ks.length > 300) delete p.seen[ks[0]]; });
  }

  // 一句太長：切成幾頁，一頁剛好放進框裡。先找句號類的斷點，沒有就找逗號類的，最後才逐字切；用二分法量，不逐字改版面
  var STRONG = /[。！？!?…～~\n」』]/, WEAK = /[，、；：,;:—）)]/;
  function paginate(text, rows, cls) {
    var v = V, me = v.measEl;
    if (!text) return [''];
    me.className = 'vn-say vn-meas' + (cls ? ' ' + cls : '');
    me.style.setProperty('--vn-rows', rows);
    var fits = function (t) { me.innerHTML = wrapNarr(fmt(t, false) + '<span class="vn-caret"></span>', cls); return me.scrollHeight <= me.clientHeight + 2; };
    if (fits(text)) return [text];
    var cs = chars(text), pages = [], at = 0, guard = 0;
    while (at < cs.length && guard++ < 200) {
      var rest = cs.slice(at);
      if (fits(rest.join(''))) { pages.push(rest.join('')); break; }
      var lo = 1, hi = rest.length - 1;
      while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (fits(rest.slice(0, mid).join(''))) lo = mid; else hi = mid - 1; }
      var n = lo, cut = -1, k;
      for (k = n; k > n * 0.45; k--) if (STRONG.test(rest[k - 1]) && !STRONG.test(rest[k] || '')) { cut = k; break; }
      if (cut < 0) for (k = n; k > n * 0.5; k--) if (WEAK.test(rest[k - 1])) { cut = k; break; }
      if (cut < 0) cut = n;
      // 下一頁開頭不要是標點
      while (cut < rest.length && /[，。、！？!?,.；;：:」』）)…～]/.test(rest[cut]) && cut < n) cut++;
      pages.push(rest.slice(0, cut).join('').replace(/\n+$/, ''));
      at += cut;
      while (at < cs.length && cs[at] === '\n') at++;
    }
    return pages.length ? pages : [text];
  }
  // 置中的旁白：字包在一個行內區塊裡，兩側的細線貼著字
  function wrapNarr(html, cls) { return cls === 'narr' ? '<span class="nw">' + html + '</span>' : html; }
  function sayClass(line) { return line.kind === 'act' ? 'act' : (line.kind === 'narr' || line.kind === 'pic' || line.kind === 'stk' || line.kind === 'money') ? 'narr' : ''; }

  function setMode(m) {
    var v = V; if (!v) return;
    v.mode = m;
    v.el.setAttribute('data-mode', m === 'input' ? 'input' : m);
    clearTimeout(v.waitT);
    if (m === 'input' || m === 'wait') sceneFor(0);
    if (m === 'input') renderInput();
    else if (m === 'wait') renderWait();
    paintCue();
    paintMenu();
  }

  function show(i, o) {
    if (V) pkHush(V);   // 下一則開始：上一則的嘴型先收掉
    var v = V; if (!v) return;
    o = o || {};
    var line = v.lines[i]; if (!line) return;
    hideChoices(); hideNewer();
    v.idx = i; v.cur = { key: line.key, sid: line.sid, id: line.id, part: line.part }; v.page = 0;
    v.mode = 'play'; v.el.setAttribute('data-mode', 'play');
    v.rows = 3;
    v.pages = paginate(line.text, v.rows, sayClass(line));
    v.shownSig = line.kind + '|' + line.text + '|' + (line.m.pic || '');
    if (line.tc && line.part === 0 && !v.skip) chapter(line.tc);
    sceneFor(line.ts);
    stage(line);
    typePage(o.instant || (line.from === 'me' && !v.review) ? 'fast' : '', o.voice !== false);
    var live = v.q('.vn-live'), who = line.kind === 'say' || line.kind === 'voice' ? (line.from === 'me' ? v.src.meName() : v.src.nameOf(line.speaker)) + '：' : '';
    live.textContent = who + plain(line.text);
    paintMenu();
  }
  function showCurrent(keepPage) {
    var v = V; if (!v) return;
    if (v.mode === 'input') { renderInput(); return; }
    if (v.mode === 'wait') { renderWait(); return; }
    var line = v.lines[v.idx]; if (!line) return;
    var pg = v.page;
    v.pages = paginate(line.text, v.rows || 3, sayClass(line));
    v.page = keepPage ? Math.min(pg, v.pages.length - 1) : 0;
    stage(line, true);
    typePage('now', false);
  }
  // 日期轉場：畫面上方淡淡出現一行，幾秒後淡出
  function chapter(t) {
    var v = V; if (!v) return;
    var c = v.q('.vn-chap'); c.querySelector('span').textContent = t;
    c.classList.remove('on'); void c.offsetWidth; c.classList.add('on');
    clearTimeout(v.chapT); v.chapT = setTimeout(function () { c.classList.remove('on'); }, 2800);
  }

  // 名牌、立繪、CG、貼圖
  function stage(line, quiet) {
    var v = V, src = v.src;
    var nm = v.nameEl, me = line.from === 'me', plate = line.kind === 'say' || line.kind === 'voice';
    nm.classList.toggle('off', !plate);
    nm.classList.toggle('me', me);
    nm.querySelector('.nm').textContent = plate ? (me ? src.meName() : src.nameOf(line.speaker)) : '';
    paintName(nm, plate && !me ? line.speaker : null);
    v.q('.vn-rc').hidden = true;
    v.sayEl.className = 'vn-say' + (sayClass(line) ? ' ' + sayClass(line) : '') + (me && plate ? ' me' : '');
    // 立繪：說話的人亮起來，其他人暗一點；自己說話時 TA 安靜地聽
    if (line.from === 'npc' && line.speaker) focusSprite(line.speaker, line.emo, quiet);
    else Object.keys(v.sprites).forEach(function (k) { v.sprites[k].el.classList.remove('talk'); });
    l2dLine(line, quiet);
    // 照片＝CG（說「給你看」的那句就先亮出來）
    var cg = v.q('.vn-cg'), fig = cg.querySelector('figure'), cm = line.kind === 'pic' ? line.m : line.cgm;
    if (cm) {
      if (v.cgFor !== cm || !quiet) {
        v.cgFor = cm;
        var cap = String(cm.picCap || cm.text || '').trim();
        var url = cm.pic ? mediaURL(cm.pic, function () { if (V === v && (v.lines[v.idx] || {}).m === line.m) { v.cgFor = null; stage(line, true); } }) : '';
        if (url) fig.innerHTML = '<img alt="' + esc(cap || '照片') + '" src="' + esc(url) + '"><button type="button" class="vn-zoombtn" data-a="zoom" aria-label="放大看這張照片">' + icon('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5') + '</button>' + (cap ? '<figcaption>' + esc(cap) + '</figcaption>' : '');
        else {
          // 沒有圖（沒有生圖服務、或還在生）：一張用場景色調沖洗中的相紙，說明只寫在相紙上
          var grad = cm.picGrad && cm.picGrad.length ? 'linear-gradient(160deg,' + cm.picGrad.map(esc).join(',') + ')' : 'linear-gradient(160deg,var(--vn-light),var(--vn-mid) 55%,var(--vn-deep))';
          fig.innerHTML = '<div class="vn-print"><div class="img" style="background:' + grad + '"><i class="ht"></i>' + icon(IC.camera, 'cam') + '</div><p>' + esc(cap || (cm.pic ? '照片載入中' : '沒有附上畫面的照片')) + '</p></div>';
        }
      }
      cg.classList.add('on');
    } else { cg.classList.remove('on'); v.cgFor = null; }
    // 貼圖：一張小小的拍立得，貼在框的右上
    var old = v.el.querySelector('.vn-stk'); if (old) old.remove();
    if (line.kind === 'stk' && line.m.stk && line.m.stk.url) {
      var su = mediaURL(line.m.stk.url, function () { if (V === v && v.lines[v.idx] === line) stage(line, true); });
      if (su) { var sw = document.createElement('div'); sw.className = 'vn-stk'; sw.innerHTML = '<img alt="" src="' + esc(su) + '">'; v.el.appendChild(sw); }
    }
    // 語音、紅包：名牌旁邊多一顆小按鈕
    var slot = v.q('.vn-nmx'); slot.innerHTML = '';
    var m = line.m;
    if (line.kind === 'say' && line.from === 'npc' && voiceOn()) {
      var rb = document.createElement('button'); rb.type = 'button'; rb.className = 'vn-media vn-replay'; rb.setAttribute('data-a', 'voice');
      rb.setAttribute('aria-pressed', v.voice && v.voice.line === line ? 'true' : 'false'); rb.setAttribute('aria-label', '再聽一次');
      rb.innerHTML = '<span class="pill">' + icon(IC.spk) + '</span>'; slot.appendChild(rb);
    }
    if (line.kind === 'voice' || (line.kind === 'money' && line.from === 'npc' && src.openMoney)) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'vn-media';
      if (line.kind === 'voice') { b.setAttribute('data-a', 'voice'); b.setAttribute('aria-pressed', v.voice && v.voice.line === line ? 'true' : 'false'); b.setAttribute('aria-label', '播放語音 ' + (m.voice.dur || 1) + ' 秒'); b.innerHTML = '<span class="pill"><span class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>語音 ' + (m.voice.dur || 1) + '″</span>'; }
      else { b.setAttribute('data-a', 'money'); b.innerHTML = '<span class="pill">' + (m.money.type === 'rp' ? '打開紅包' : '查看轉帳') + '</span>'; }
      slot.appendChild(b);
    }
  }

  // 打字機：一個字一個字出來，標點停一下；點一下就整句出現
  function typePage(how, voice) {
    var v = V, tw = v.tw, line = v.lines[v.idx]; if (!line) return;
    clearTimeout(tw.t); clearTimeout(v.autoT);
    var text = v.pages[v.page] || '';
    v.sayEl.style.setProperty('--vn-rows', v.rows || 3);
    v.sayEl.innerHTML = wrapNarr(fmt(text, true), sayClass(line));
    tw.cs = v.sayEl.querySelectorAll('.c'); tw.i = 0; tw.done = false;
    paintCue();
    // 每一頁念自己那一頁（自動播放時聲音和畫面對得上）；動作旁白、照片說明不念
    if (voice && line.from === 'npc' && (line.kind === 'say' || line.kind === 'voice') && !v.skip && !v.review && voiceOn()) speak(line, text);
    else if (line.from === 'npc' && line.kind === 'say' && !v.skip && SPEED[prefs().speed] && how !== 'now') l2dMouth(line.speaker, { text: text });
    var ms = SPEED[prefs().speed];
    if (how === 'fast') ms = Math.min(ms || 12, 12);
    if (how === 'now' || !ms || v.skip) { finishType(); return; }
    var sp = v.sprites[line.speaker]; if (sp && line.from === 'npc' && line.kind === 'say') sp.el.classList.add('talk');
    var step = function () {
      if (V !== v) return;
      if (tw.i >= tw.cs.length) { finishType(); return; }
      var c = tw.cs[tw.i++]; c.classList.add('on');
      var t = c.textContent, d = ms;
      if (/[，、,;；：:]/.test(t)) d += ms * 3; else if (/[。！？!?…～]/.test(t)) d += ms * 6;
      tw.t = setTimeout(step, d);
    };
    step();
  }
  function finishType() {
    var v = V; if (!v) return;
    var tw = v.tw;
    clearTimeout(tw.t);
    if (tw.cs) for (; tw.i < tw.cs.length; tw.i++) tw.cs[tw.i].classList.add('on');
    tw.done = true;
    Object.keys(v.sprites).forEach(function (k) { v.sprites[k].el.classList.remove('talk'); });
    pkHush(v, true);
    var line = v.lines[v.idx];
    var lastPage = v.page >= v.pages.length - 1;
    var oc = v.sayEl.querySelector('.vn-caret'); if (oc) oc.remove();
    if (lastPage) (v.sayEl.querySelector('.nw') || v.sayEl).insertAdjacentHTML('beforeend', '<span class="vn-caret" aria-hidden="true"></span>');
    if (lastPage) markSeen(line);
    paintCue();
    if (v.skip) { v.autoT = setTimeout(advance, 110); return; }
    if (v.auto) scheduleAuto();
    // 自己說的話：至少停 1.6 秒（或等你點一下），再接 TA 的下一句或「……」
    if (line && line.from === 'me' && lastPage) { v.meAt = Date.now(); later(line.kind === 'say' ? MINE_MS : 1100, function () { afterMine(v); }); }
  }
  // 最後一句是妳剛說的、TA 還沒回：算「在等 TA」，不是「輪到妳」
  function awaitingReply(v) {
    v = v || V; if (!v || !v.lines.length) return false;
    var l = v.lines[v.lines.length - 1]; if (l.from !== 'me') return false;
    var at = Math.max(+l.ts || 0, v.meAt || 0);
    return Date.now() - at < REPLY_WAIT_MS;
  }
  function afterMine(v) {
    if (V !== v || !v.tw.done || v.mode !== 'play' || v.review) return;
    var line = v.lines[v.idx]; if (!line || line.from !== 'me' || v.page < v.pages.length - 1) return;
    if (Date.now() - (v.meAt || 0) < (line.kind === 'say' ? MINE_MS : 1100) - 30) return;
    var nx = v.lines[v.idx + 1];
    if (nx) show(v.idx + 1, nx.from === 'me' ? { instant: true } : {});
    else if (v.src.typing().length || awaitingReply(v)) setMode('wait');
  }
  function scheduleAuto() {
    var v = V; if (!v || !v.auto || !v.tw.done) return;
    clearTimeout(v.autoT);
    if (v.mode !== 'play') return;
    var n = chars(plain(v.pages[v.page] || '')).length;
    var ms = clamp((1500 + n * 90) * DWELL[prefs().dwell], 1600, 12000);
    var go = function () { if (V !== v || !v.auto) return; if (v.voice && v.voice.playing) { v.autoT = setTimeout(go, 400); return; } advance(); };
    v.autoT = setTimeout(go, ms);
  }

  function advance() {
    var v = V; if (!v) return;
    if (v.mode === 'input') return;
    if (v.mode === 'wait') return;
    if (!v.tw.done) { finishType(); return; }
    if (v.page < v.pages.length - 1) { v.page++; typePage(v.skip ? 'now' : '', true); return; }
    if (v.idx < v.lines.length - 1) { show(v.idx + 1); return; }
    caughtUp();
  }
  function caughtUp() {
    var v = V; if (!v) return;
    if (v.review) endReview(true);
    if (v.skip) { v.skip = false; }
    setMode(v.src.typing().length || awaitingReply(v) ? 'wait' : 'input');
  }

  // 等 TA：框裡是「……」；超過 8 秒換成一句話＋停止鈕，不讓點點點一直轉
  function renderWait() {
    var v = V, ids = v.src.typing(), id = ids[0], nm = v.nameEl;
    v.waitId = id || '';
    nm.classList.remove('off', 'me');
    nm.querySelector('.nm').textContent = id ? v.src.nameOf(id) : v.src.title();
    paintName(nm, id || (v.src.group ? null : ''));
    v.q('.vn-rc').hidden = true;
    v.sayEl.className = 'vn-say';
    v.sayEl.style.setProperty('--vn-rows', 3);
    v.sayEl.innerHTML = '<span class="vn-wait" role="img" aria-label="' + esc((id ? v.src.nameOf(id) : 'TA') + ' 正在輸入') + '"><i></i><i></i><i></i><i></i><i></i><i></i></span>';
    v.q('.vn-nmx').innerHTML = '';
    v.q('.vn-cg').classList.remove('on'); v.cgFor = null;
    var st = v.el.querySelector('.vn-stk'); if (st) st.remove();
    if (id) focusSprite(id, v.base, true);
    v.typingAt = v.typingAt || Date.now();
    clearTimeout(v.waitT);
    clearTimeout(v.waitT2);
    if (!id) {
      v.waitT2 = setTimeout(function () {
        if (V !== v || v.mode !== 'wait' || v.src.typing().length || v.sayEl.querySelector('.vn-wait-t')) return;
        v.sayEl.insertAdjacentHTML('beforeend', '<span class="vn-wait-t"><button type="button" class="vn-stop" data-a="saymore"><span>我還想說</span></button></span>');
      }, 3500);
      var left = REPLY_WAIT_MS - (Date.now() - Math.max(+((v.lines[v.lines.length - 1] || {}).ts) || 0, v.meAt || 0));
      v.waitT = setTimeout(function () {
        if (V === v && v.mode === 'wait' && !v.src.typing().length && v.idx >= v.lines.length - 1) setMode('input');
        else if (V === v && v.mode === 'wait') renderWait();
      }, Math.max(1000, left + 200));
      return;
    }
    v.waitT = setTimeout(function () {
      if (V !== v || v.mode !== 'wait') return;
      var w = v.sayEl.querySelector('.vn-wait'); if (w) w.classList.add('slow');
      var old = v.sayEl.querySelector('.vn-wait-t'); if (old) old.remove();
      v.sayEl.insertAdjacentHTML('beforeend', '<span class="vn-wait-t">' + esc((id ? v.src.nameOf(id) : 'TA') + ' 還在想怎麼說') + '<button type="button" class="vn-stop" data-a="stop"><span>停止回覆</span></button></span>');
    }, 8000);
  }
  // 輪到你：名牌換成你，名牌右邊淡淡一行 TA 剛說的最後一句（點一下看整句）
  function lastNpc() { var v = V; for (var i = v.lines.length - 1; i >= 0; i--) { var l = v.lines[i]; if (l.from === 'npc' && l.kind !== 'pic') return l; if (l.from === 'me' && l.kind === 'say') return null; } return null; }
  function renderInput() {
    var v = V, nm = v.nameEl;
    nm.classList.remove('off'); nm.classList.add('me');
    nm.querySelector('.nm').textContent = v.src.meName();
    paintName(nm, null);
    v.q('.vn-nmx').innerHTML = '';
    v.q('.vn-cg').classList.remove('on'); v.cgFor = null;
    var st = v.el.querySelector('.vn-stk'); if (st) st.remove();
    Object.keys(v.sprites).forEach(function (k) { var s = v.sprites[k]; s.el.classList.remove('talk'); var em = s.el.querySelector('.vn-emote'); if (em) em.classList.remove('on'); });
    var l = lastNpc(), rc = v.q('.vn-rc');
    if (l) { rc.hidden = false; rc.innerHTML = (l.kind === 'act' ? '' : '<b' + ncStyle(l.speaker) + '>' + esc(v.src.nameOf(l.speaker)) + '</b>') + '<span>' + esc(plain(l.text)) + '</span>'; rc.setAttribute('aria-label', '剛剛' + v.src.nameOf(l.speaker) + '說：' + plain(l.text) + '（點一下看整句）'); }
    else rc.hidden = true;
    v.typingAt = 0;
    autosize(); updateSend();
    v.q('.vn-mic').hidden = !micOK();
    if (FINE && !v.panel) try { v.ta.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }
  function showRecap() {
    var v = V, l = lastNpc(); if (!v || !l) return;
    var ctx = v.q('.vn-ctx');
    ctx.innerHTML = (l.kind === 'act' ? '' : '<b' + ncStyle(l.speaker) + '>' + esc(v.src.nameOf(l.speaker)) + '</b>') + '<p class="' + (l.kind === 'act' ? 'act' : '') + '">' + esc(plain(l.text)) + '</p>';
    v.el.classList.toggle('recap', !v.el.classList.contains('recap'));
  }

  // 右下角的小提示：還有下一句（〉〉〉）、TA 正在輸入（沈硯 輸入中 〉〉〉）
  function paintCue() {
    var v = V; if (!v) return;
    var c = v.cue, more = v.mode === 'play' && v.tw.done && (v.page < v.pages.length - 1 || v.idx < v.lines.length - 1);
    var ids = v.src.typing(), typing = v.mode === 'play' && v.tw.done && !more && ids.length;
    var html = more ? CHEV + CHEV + CHEV : typing ? '<em>' + esc(v.src.nameOf(ids[0])) + ' 輸入中</em>' + CHEV + CHEV + CHEV : '';
    if (c.__h !== html) { c.innerHTML = html; c.__h = html; }
    c.classList.toggle('on', !!(more || typing));
  }
  function paintMenu() {
    var v = V; if (!v) return;
    v.q('[data-a="auto"]').setAttribute('aria-pressed', v.auto ? 'true' : 'false');
    v.q('[data-a="skip"]').setAttribute('aria-pressed', v.skip ? 'true' : 'false');
    paintVoiceBtn(v);
  }

  // ---------- 角色：肖像窗（沒有立繪）、照片肖像窗（插畫頭像）、立繪（使用者上傳） ----------
  var badgeCache = {};
  function avatarKind(ch) {
    var a = String((ch && ch.avatar) || '').trim();
    if (!a) return { k: 'none' };
    if (/^data:image\/svg/i.test(a)) return { k: 'svg', url: a };
    if (/^data:image\//i.test(a) || /^\/uploads\//.test(a) || /^blob:/.test(a)) return { k: 'img', url: a };
    if (/\.svg(\?|$)/i.test(a)) return { k: 'svg', url: a };
    if (/^(https?:|\.?\/)/i.test(a)) return { k: 'img', url: a };
    return { k: 'none' };
  }
  // 頭像徽章（SVG）：讀出漸層色、那一個字、小圖案（只留下幾何圖形，換成自己的顏色）；裡面包著插畫的（例如顧聞舟）當照片肖像
  var SHAPES = { path: ['d'], circle: ['cx', 'cy', 'r'], ellipse: ['cx', 'cy', 'rx', 'ry'], line: ['x1', 'y1', 'x2', 'y2'], polyline: ['points'], polygon: ['points'], g: [] };
  var COMMON = ['transform', 'opacity', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'fill-opacity', 'stroke-opacity'];
  function motifOf(root) {
    var out = '';
    var walk = function (el, depth) {
      Array.prototype.forEach.call(el.children, function (c) {
        var tag = String(c.tagName || '').toLowerCase().replace(/^.*:/, '');
        if (!SHAPES[tag] || depth > 4) return;
        var at = SHAPES[tag].concat(COMMON).map(function (k) { var x = c.getAttribute(k); return x != null && /^[\w\s.,#%()\-+]*$/.test(x) ? ' ' + k + '="' + x + '"' : ''; }).join('');
        var fill = c.getAttribute('fill'), stroke = c.getAttribute('stroke');
        at += fill === 'none' ? ' fill="none"' : fill ? ' fill="currentColor"' : '';
        at += stroke && stroke !== 'none' ? ' stroke="currentColor"' : '';
        if (tag === 'g') { var inner = ''; var keep = out; out = ''; walk(c, depth + 1); inner = out; out = keep + '<g' + at + '>' + inner + '</g>'; }
        else out += '<' + tag + at + '/>';
      });
    };
    walk(root, 0);
    return out.length > 12000 ? '' : out;
  }
  // 小圖案的範圍（拿來把它縮成肖像窗拱頂下的一枚徽記）
  function bboxOf(markup) {
    try {
      var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      s.setAttribute('width', '240'); s.setAttribute('height', '240'); s.setAttribute('viewBox', '0 0 240 240');
      s.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;pointer-events:none';
      s.innerHTML = '<g>' + markup + '</g>'; document.body.appendChild(s);
      var b = s.firstChild.getBBox(); s.parentNode.removeChild(s);
      return b && b.width > 0 && b.height > 0 ? { x: b.x, y: b.y, w: b.width, h: b.height } : null;
    } catch (e) { return null; }
  }
  function badgeInfo(ch, cb) {
    var ak = avatarKind(ch), url = ak.url;
    if (ak.k !== 'svg' || !url) { cb(null); return; }
    if (badgeCache[url] !== undefined) { cb(badgeCache[url]); return; }
    var got = function (txt) {
      var t = String(txt || ''), info = { colors: [], glyph: '', motif: '', pic: /<image[\s>]/i.test(t) };
      try {
        var doc = new DOMParser().parseFromString(t, 'image/svg+xml'), svg = doc.documentElement;
        if (svg && !doc.querySelector('parsererror')) {
          var lg0 = svg.querySelector('linearGradient');
          if (lg0) info.colors = Array.prototype.map.call(lg0.querySelectorAll('stop'), function (s) { return s.getAttribute('stop-color'); }).filter(function (c) { return /^#[0-9a-f]{3,6}$/i.test(c || ''); });
          var tx = svg.querySelector('text'); info.glyph = tx ? String(tx.textContent || '').trim().slice(0, 2) : '';
          var holder = svg.cloneNode(true);
          Array.prototype.slice.call(holder.querySelectorAll('defs, text, rect, image, style, script, foreignObject')).forEach(function (x) { x.parentNode.removeChild(x); });
          info.motif = motifOf(holder);
          info.mbox = info.motif ? bboxOf(info.motif) : null;
        }
      } catch (e) { /* 讀不懂就用名字 */ }
      badgeCache[url] = info; cb(info);
    };
    if (/^data:/i.test(url)) { try { var body = url.split(',')[1] || ''; got(/;base64,/i.test(url) ? atob(body) : decodeURIComponent(body)); } catch (e) { got(''); } return; }
    fetch(absURL(url)).then(function (r) { return r.ok ? r.text() : ''; }).then(got, function () { got(''); });
  }
  // 呈現方式：自己選過就照選的（選的那種用不了才往下找）；沒選過：上傳的立繪 → Live2D → 官方角色的真頭像做成半身像 → 肖像窗
  function kindOf(ch) {
    var m = artPos(ch.id).m, ak = avatarKind(ch), bi = badgeCache[ak.url];
    var win = ak.k === 'img' || (ak.k === 'svg' && bi && bi.pic) ? 'arch' : 'card';
    // 會動的形象：大肥魚（os/l2d.js，一對一、設定裡「會動的形象」開著）或齋田綠（os/live2d.js）
    var live = V && !V.src.group && prefs().l2d && ywStage(ch) && l2dOK() ? 'l2d' : wlStage(ch) ? 'wl2d' : '';
    if (m === 'l2d' && live) return live;
    if (m === 'art' && hasArt(ch.id)) return 'art';
    if (m === 'bust' && ak.k === 'img') return 'bust';
    if (m === 'win') return win;
    if (live) return live;
    if (hasArt(ch.id)) return 'art';
    if (ak.k === 'img' && /^official_/.test(String(ch.id))) return 'bust';
    return win;
  }
  function modesOf(ch) {
    var out = [];
    if (wlStage(ch) || (V && !V.src.group && ywStage(ch) && l2dOK())) out.push(['l2d', 'Live2D']);
    if (hasArt(ch.id)) out.push(['art', '立繪']);
    if (avatarKind(ch).k === 'img') out.push(['bust', '頭像半身']);
    out.push(['win', '肖像窗']);
    return out;
  }
  function modeKey(k) { return k === 'arch' || k === 'card' ? 'win' : k === 'wl2d' ? 'l2d' : k; }
  function viewOf(id, k) {
    var ps = artPos(id), s = V && V.sprites[id], pv = s && s.prof && s.prof.view;
    if (k === 'bust') return ps.v === 'head' ? 'head' : 'half';
    if (k === 'l2d' || k === 'wl2d') return ps.v || (VIEW_OK[pv] ? pv : 'half');
    return ps.v || (ebox() && k === 'art' ? 'half' : 'full');
  }
  function wlDrop(s) {
    if (!s) return;
    s.l2dTok = (s.l2dTok || 0) + 1;
    if (s.l2dv) { try { s.l2dv.destroy(); } catch (e) { /* 已經收掉了 */ } }
    if (s.wlf && s.wlf.parentNode) s.wlf.parentNode.removeChild(s.wlf);
    s.l2dv = null; s.prof = null; s.wlf = null;
  }
  // 對話框蓋住的那一截：全身要整個站在框上面，特寫把臉往上推，半身就讓腰以下藏在框後面
  function wlSafe(s) {
    var v = V, h = parseFloat(s.el.style.height) || v.h, box = clamp((v.h - v.boxTop) / Math.max(1, h), 0, 0.6), view = viewOf(s.id, 'wl2d');
    return { t: v.land ? 0.05 : 0.08, b: view === 'full' ? box + 0.01 : view === 'head' ? box * 0.85 : 0 };
  }
  function wlMount(s, ch) {
    var v = V, st = wlStage(ch), tok = s.l2dTok = (s.l2dTok || 0) + 1;
    var box = s.el.querySelector('.l2'), pimg = s.el.querySelector('.l2p');
    var alive = function () { return V === v && v.sprites[s.id] === s && s.l2dTok === tok && s.kind === 'wl2d'; };
    // 沒有 WebGL、載入失敗：改放定裝照
    var poster = function () {
      if (!alive() || !st.poster || !pimg) return;
      pimg.onload = function () { pimg.classList.add('on'); s.el.classList.add('still'); };
      pimg.src = wlBase() + st.poster;
    };
    var prof0;
    wlProf(st).then(function (prof) {
      if (!alive()) return null;
      prof0 = prof || {};
      return wlFrame(box);
    }).then(function (fr) {
      if (!fr) return;
      if (!alive()) { if (fr.frame.parentNode) fr.frame.parentNode.removeChild(fr.frame); return; }
      s.prof = prof0; s.wlf = fr.frame;
      var WL = fr.win.WL2D;
      if (!WL.supported()) { poster(); return; }
      var api = WL.mount(fr.box, {
        model: wlBase() + st.model, view: viewOf(s.id, 'wl2d'), frame: s.prof.frame || null, safe: wlSafe(s), maxDpr: 2,
        idleMotion: s.prof.idle || 'Idle',
        onReady: function (a) {
          if (!alive()) return;
          // 平常藏起來的東西（彩蛋）在舞台上也藏著
          (s.prof.hidden || []).forEach(function (hd) { if (hd && hd.k && Array.isArray(hd.hide)) a.overlay('hide:' + hd.k, hd.hide); });
          s.el.classList.add('live'); setEmo(s, s.emo, true);
        },
        onError: function () { if (alive()) { wlDrop(s); s.l2dTok = tok; poster(); } }
      });
      if (!api) { poster(); return; }
      s.l2dv = api;
    }).catch(function () { poster(); });
  }
  function makeSprite(id) {
    var v = V, ch = v.src.char(id); if (!ch) return null;
    var s = v.sprites[id];
    if (!s) {
      var el = document.createElement('div'); el.className = 'vn-sp gone'; el.setAttribute('data-id', id);
      v.cast.appendChild(el);
      s = v.sprites[id] = { id: id, el: el, kind: '', emo: 'normal', imgs: {}, ar: 0.62 };
    }
    var k = kindOf(ch), pal = v.pal, A = v.A;
    s.el.setAttribute('data-v', viewOf(id, k));
    // 齋田綠已經站好了：換色調、重排都不必重新載模型
    if (k === 'wl2d' && s.kind === 'wl2d' && s.l2dTok) { setEmo(s, s.emo, true); return s; }
    if (s.kind === 'wl2d') { wlDrop(s); s.el.classList.remove('live', 'still'); }
    if (k !== 'l2d' && s.l2d) l2dDrop(s);
    s.kind = k; s.imgs = {}; s.ready = false; s.pkPick = null; s.pkKey = '';
    s.el.setAttribute('data-k', k);
    var ak = avatarKind(ch), bi = badgeCache[ak.url];
    if (k === 'l2d') {
      s.el.innerHTML = '';
      if (!s.l2dHost) { s.l2dHost = document.createElement('div'); s.l2dHost.className = 'vn-l2d'; }
      s.el.appendChild(s.l2dHost);
      if (!s.l2d) l2dMount(s, ch);
      s.ready = true;
      return s;
    } else if (k === 'card') {
      var name = ch.name || '', glyph = (bi && bi.glyph) || Array.from(name).slice(-1)[0] || '？';
      s.el.innerHTML = '<div class="win">' + A.card({ pal: pal, colors: bi ? bi.colors : [], motif: bi ? bi.motif : '', mbox: bi ? bi.mbox : null, glyph: glyph, name: name, seed: id }) +
        '<div class="mv"><span class="cgl">' + esc(glyph) + '</span></div><i class="tint"></i><i class="dim"></i>' + A.frame(pal) + '</div><div class="vn-emote" aria-hidden="true"></div>';
      s.ready = true;
      if (ak.k === 'svg' && bi === undefined) badgeInfo(ch, function () { if (V === v && v.sprites[id] === s) { makeSprite(id); place(); setEmo(s, s.emo, true); } });
    } else if (k === 'arch') {
      s.el.innerHTML = '<div class="win"><div class="mv"><div class="br"><img class="por" alt="" draggable="false"></div></div><i class="tint"></i><i class="dim"></i>' + A.frame(pal) + '</div><div class="vn-emote" aria-hidden="true"></div>';
      var im = s.el.querySelector('.por');
      var put = function (u) {
        A.bake(u, pal, { tone: pal.dark ? 0.56 : 0.44, rim: pal.dark ? 0.3 : 0.4, shade: pal.dark ? 0.42 : 0.2, side: 'l', max: 900 }).then(function (b) { if (V !== v || v.sprites[id] !== s) return; im.onload = function () { im.classList.add('on'); }; im.src = b; });
      };
      var x2 = ak.k === 'svg' ? absURL(ak.url) : mediaURL(ak.url, put); if (x2) put(x2);
      s.ready = true;
    } else if (k === 'wl2d') {
      s.el.innerHTML = '<div class="mv"><div class="br"><div class="l2"></div><img class="l2p" alt="" draggable="false"></div></div><div class="vn-emote" aria-hidden="true"></div>';
      s.ready = true;
      wlMount(s, ch);
    } else if (k === 'bust') {
      // 只有一張方形頭像（例如大肥魚）：裁成半身像，四邊淡出，站在對話框後面
      s.el.innerHTML = '<div class="mv"><div class="br"><div class="bu"><img class="por" alt="" draggable="false"><i class="tint"></i><i class="dim"></i></div></div></div><div class="vn-emote" aria-hidden="true"></div>';
      var bim = s.el.querySelector('.por');
      var putB = function (u) {
        var pb = prefs().raw ? Promise.resolve(u) : A.bake(u, pal, { tone: pal.dark ? 0.3 : 0.22, rim: pal.dark ? 0.2 : 0.28, shade: pal.dark ? 0.28 : 0.1, side: 'l', max: 1000 });
        pb.then(function (b) { if (V !== v || v.sprites[id] !== s) return; bim.onload = function () { bim.classList.add('on'); }; bim.src = b; });
      };
      var x3 = mediaURL(ak.url, putB); if (x3) putB(x3);
      s.ready = true;
    } else {
      s.el.innerHTML = '<div class="mv"><div class="br"><div class="tk"><i class="dim"></i></div></div></div><div class="vn-emote" aria-hidden="true"></div>';
    }
    setEmo(s, s.emo, true);
    return s;
  }
  function rebuildCast() {
    var v = V; if (!v) return;
    Object.keys(v.sprites).forEach(function (id) { makeSprite(id); });
    place();
  }
  // 立繪：這個表情的圖（沒有就用平常那張）先壓進色調，好了才換上
  function artImg(s, emo, direct) {
    var v = V, art = artOf(s.id), url = direct || art[emo] || art.normal || EMO_ZH.map(function (e) { return art[e[0]]; }).filter(Boolean)[0];
    if (!url) return null;
    if (s.imgs[url]) return s.imgs[url];
    var tk = s.el.querySelector('.tk'); if (!tk) return null;
    var im = document.createElement('img'); im.className = 'vn-art'; im.alt = ''; im.draggable = false;
    tk.insertBefore(im, tk.querySelector('.dim'));
    s.imgs[url] = im;
    var raw = prefs().raw || !!direct, pal = v.pal;
    var set = function (u) {
      var p = raw ? Promise.resolve(u) : v.A.bake(u, pal, { tone: pal.dark ? 0.32 : 0.24, rim: pal.dark ? 0.22 : 0.3, shade: pal.dark ? 0.3 : 0.12, side: 'l', alpha: true });
      p.then(function (b) {
        if (V !== v) return;
        // 先解碼完才算好：避免換上去那一刻還是空白（閃一下）
        im.onload = function () {
          var ok = function () { if (V !== v) return; im.dataset.ready = '1'; ready(); };
          if (im.decode) im.decode().then(ok, ok); else ok();
        };
        var ready = function () {
          var ar = im.naturalWidth / Math.max(1, im.naturalHeight);
          if (ar && Math.abs(ar - s.ar) > 0.01 && (url === art.normal || !s.arSet)) { s.ar = clamp(ar, 0.3, 1.4); s.arSet = true; place(); }
          if (s.want === im) showArt(s, im);
        };
        im.src = b;
      });
    };
    var x = mediaURL(url, set); if (x) set(x);
    return im;
  }
  // 兩層交叉淡化：舊圖（prev）保持不透明墊在下面，新圖在上面淡入，淡完才收舊圖；snap（嘴型、小動作）直接瞬間換
  function showArt(s, im) {
    var snap = s.el.classList.contains('snap'), old = null;
    Array.prototype.forEach.call(s.el.querySelectorAll('.vn-art'), function (x) {
      if (x === im) return;
      if (x.classList.contains('on') && !snap) old = x;
      x.classList.remove('on', 'prev');
    });
    if (old && !im.classList.contains('on')) old.classList.add('prev');
    im.classList.remove('prev'); im.classList.add('on');
    clearTimeout(s.prevT);
    if (old) s.prevT = setTimeout(function () { if (!old.classList.contains('on')) old.classList.remove('prev'); }, 520);
    if (im.src) s.el.style.setProperty('--art', 'url("' + im.src + '")');
    s.ready = true;
    if (s.el.classList.contains('wait')) { s.el.classList.remove('wait'); }
  }
  function focusSprite(id, emo, quiet) {
    var v = V; if (!v) return;
    if (!v.sprites[id]) makeSprite(id);
    var s = v.sprites[id]; if (!s) return;
    v.spoke[id] = Date.now();
    ensureSlot(id);
    v.front = id;
    place();
    setEmo(s, emo || v.base, quiet);
  }
  // 站位：群聊每個人有固定的位置（第一次出場時分配），只用亮暗表示誰在說話；手機最多兩位、橫向三位，第四位上場才換掉最久沒說話的那位
  function slotMax() { var v = V; return v.src.group ? (v.land ? 3 : 2) : 1; }
  // 每位成員有自己的「家」：成員順序決定站哪一格（人比格子多時，同一格的人輪流上場），所以同一個人永遠站在同一邊
  function homeOf(id) { var v = V, ids = v.src.chars().map(function (c) { return c.id; }), i = ids.indexOf(id); return (i < 0 ? 0 : i) % slotMax(); }
  function ensureSlot(id, soft) {
    var v = V, max = slotMax(), i = v.slots.indexOf(id);
    if (i >= 0 && i < max) return i;
    var k = v.src.group ? homeOf(id) : 0;
    if (soft && v.slots[k] && v.sprites[v.slots[k]]) return -1;
    v.slots[k] = id;
    return k;
  }
  function slotX(k, n) {
    var v = V;
    if (n <= 1) return figX();
    if (v.land) return [0.78, 0.34, 0.56][k] || 0.56;   // 橫向：三扇窗往右靠，左邊留給路燈、窗、夕陽
    return [0.7, 0.3][k] || 0.5;
  }
  function place() {
    var v = V; if (!v) return;
    var max = slotMax(), shown = v.slots.slice(0, max).filter(function (id) { return id && v.sprites[id]; }), n = v.src.group ? Math.max(2, shown.length) : 1;
    var W0 = v.w, H0 = v.h, top0 = 64, tagDone = false;
    Object.keys(v.sprites).forEach(function (id) {
      var s = v.sprites[id], k = v.slots.indexOf(id);
      if (k < 0 || k >= max) { s.el.classList.add('gone'); s.el.classList.remove('back'); return; }
      var front = !v.src.group || id === v.front || shown.length === 1;
      var x = slotX(k, n) * W0, w, h, bottom, sc = front ? 1 : 0.93, dy = front ? 0 : 8, ps = artPos(id), framed = false;
      if (s.kind === 'l2d') {
        // 大肥魚：畫布鋪滿舞台，取景（全身／半身／特寫、遠近、高低、大小）交給引擎算
        s.el.style.width = W0 + 'px'; s.el.style.height = H0 + 'px'; s.el.style.bottom = '0px';
        s.el.style.transform = 'none'; s.el.style.zIndex = '10';
        s.el.classList.remove('gone', 'back');
        s.el.setAttribute('data-v', viewOf(id, 'l2d'));
        l2dFrame(s);
        if (!tagDone) { tagDone = true; placeTag(s, 0, 0, H0); }
        return;
      }
      if (s.kind === 'art' && ebox()) {
        // 空盒子的鏡頭：人站在正中間，頭頂貼近畫面上緣，下半身沉到對話框後面（全身／半身／特寫＝露出的比例）
        var vis = { full: 0.98, half: v.land ? 0.5 : 0.8, head: v.land ? 0.3 : 0.46 }[viewOf(id, 'art')] || 0.5, topm = (v.land ? 0.012 : 0.085) + ps.y / 100;
        h = H0 * (1 - topm) / vis * ps.s * (n > 1 ? 0.9 : 1); w = h * s.ar;
        bottom = H0 * (1 - topm) - h;
        framed = true;
      } else if (s.kind === 'art') {
        h = H0 * (v.land ? 0.94 : v.tab ? 0.86 : 0.84) * (n > 1 ? 0.92 : 1) * ps.s;
        // 鏡頭：半身、特寫就是把立繪放大、頭頂留在原來的高度，下面那截藏到畫面外
        var cut = { full: 1, half: 0.62, head: 0.34 }[viewOf(id, 'art')] || 1;
        bottom = -H0 * 0.03 - ps.y / 100 * H0 - h * (1 / cut - 1);
        h = h / cut; w = h * s.ar;
        framed = true;
      } else if (s.kind === 'wl2d') {
        // 畫布鋪大一點（模型自己算鏡頭），大小、遠近用縮放，不必每次重畫畫布
        h = H0 * (v.land ? 0.98 : 0.95);
        w = n > 1 ? W0 * (v.land ? 0.42 : 0.62) : Math.min(W0, v.land ? H0 * 1.05 : W0);
        // 一對一：畫布和畫面一樣寬，只往右偏一點點（左邊留給直排的名字），特寫時臉才不會被右邊切掉
        if (n <= 1 && !v.land) x = W0 * 0.54;
        bottom = -ps.y / 100 * H0;
        sc *= ps.s;
        framed = true;
      } else if (s.kind === 'bust') {
        h = H0 * (v.land ? 0.8 : v.tab ? 0.62 : 0.6) * (n > 1 ? 0.86 : 1); w = h * 0.92;
        var wMax = W0 * (n > 1 ? (v.land ? 0.4 : 0.66) : (v.land ? 0.6 : 1.04));
        if (w > wMax) { w = wMax; h = w / 0.92; }
        bottom = H0 - v.boxTop - h * 0.2 - ps.y / 100 * H0;
        if (n <= 1 && !v.land) x = W0 * 0.54;
        sc *= ps.s;
        framed = true;
      } else {
        h = v.land ? H0 * (n > 1 ? 0.54 : 0.68) : v.tab ? H0 * (n > 1 ? 0.42 : 0.5) : H0 * (n > 1 ? 0.4 : 0.47);
        w = h * 0.66;
        var maxW = W0 * (n > 1 ? (v.land ? 0.27 : 0.47) : (v.land ? 0.34 : 0.62));
        if (w > maxW) { w = maxW; h = w / 0.66; }
        // 群聊的窗比較小：整個往上提一點，窗底的名字才不會被名牌壓住
        var sink = n > 1 ? 6 : 30, room = v.boxTop + sink - top0;
        if (h > room) { h = room; w = h * 0.66; }
        bottom = H0 - (v.boxTop + sink);
        x = clamp(x, w / 2 + 10, W0 - w / 2 - 10);
      }
      // 遠近：站遠一點＝變小、腳往地平線退、顏色淡一點、有一點點景深；站近＝變大、往鏡頭這邊下沉
      var flt = '';
      if (framed && ps.z) {
        var zz = ps.z / 100;
        sc *= 1 + zz * 0.8;
        bottom += zz < 0 ? -zz * 0.16 * H0 : -zz * 0.1 * H0;
        if (zz < -0.1) flt = 'blur(' + ((-zz - 0.1) * 2.4).toFixed(2) + 'px) brightness(' + (1 + zz * 0.3).toFixed(3) + ') saturate(' + (1 + zz * 0.5).toFixed(3) + ')';
      }
      s.el.style.filter = flt;
      if (framed) s.el.setAttribute('data-v', viewOf(id, s.kind));
      var hadH = s.el.style.height;
      s.el.style.width = Math.round(w) + 'px'; s.el.style.height = Math.round(h) + 'px'; s.el.style.bottom = Math.round(bottom) + 'px';
      s.el.style.setProperty('--cw', Math.round(w) + 'px');
      s.el.style.transform = 'translate3d(' + Math.round(x - w / 2) + 'px,' + dy + 'px,0) scale(' + sc.toFixed(4) + ')';
      if (s.kind === 'wl2d' && s.l2dv && hadH !== s.el.style.height) s.l2dv.safe(wlSafe(s), true);
      s.el.style.zIndex = String(front ? 10 : 6 - k);
      s.el.classList.remove('gone');
      s.el.classList.toggle('back', !front);
      // 直排的角色簽名：一對一時貼在肖像窗的左邊，只排一欄，放不下就截短
      if (!v.src.group && !tagDone) { tagDone = true; placeTag(s, x - w / 2, H0 - bottom - h, h); }
    });
    if (v.src.group || !shown.length) placeTag(null);
    fitChoices();
  }
  function placeTag(s, left, top, h) {
    var v = V, tag = v.q('.vn-tag'), ch = v.src.chars()[0], d = (ch && ch.data) || {};
    var name = v.src.group ? '群聊' : ch ? ch.name : '', tg = v.src.group ? v.src.title() : String(d.tagline || d.occupation || '');
    var fs = v.land || v.tab ? 12 : 10.5, adv = fs * 1.46, gap = fs * 1.2;
    var x, y, maxH;
    if (s && (s.kind === 'l2d' || s.kind === 'wl2d')) { x = v.land ? 40 : 30; y = v.h * 0.15; maxH = v.h * 0.4; }
    else if (s && s.kind !== 'art' && left > 40) { x = left - (v.land ? 34 : 26); y = top + h * 0.1; maxH = h * 0.62; }
    else { x = v.w - (v.land ? 32 : 22); y = v.h * 0.15; maxH = v.h * 0.4; }
    var room = Math.floor((maxH - chars(name).length * adv - gap) / adv);
    var t = (/^[^。！？!?]*[。！？!?]?/.exec(String(tg)) || [''])[0] || String(tg);
    if (chars(t).length > room) t = room > 3 ? chars(t).slice(0, room - 1).join('').replace(/[，、,]$/, '') + '…' : '';
    tag.innerHTML = name || t ? '<b>' + esc(name) + '</b>' + esc(t) : '';
    tag.style.left = Math.round(x - fs) + 'px'; tag.style.top = Math.round(y) + 'px'; tag.style.right = 'auto'; tag.style.fontSize = fs + 'px';
  }
  // 立繪包：這句話要哪套服裝、哪一組表情；把這組的幾張（待機＋張嘴）先載好，其他的用到才載
  var SIDE_RE = /想|思考|托腮|轉頭|轉過|別過|撇過|側過|看向|望向|若有所思|嗯[…．.]/;
  function packEmo(s, emo) {
    var v = V, pk = packOf(s.id), P = window.YWVNPack, art = artOf(s.id); if (!pk || !P) return;
    var line = v.lines[v.idx], mine = !!(line && line.speaker === s.id), text = mine ? String(line.text || '') : '';
    // 表情一則訊息只決定一次：同一則（重繪、翻頁、打字中）沿用；不是 TA 的訊息（輪到你、等回覆）就維持上一則的樣子
    var lk = mine ? String(line.sid || line.id || line.key || line.ts || v.idx) + '|' + emo : '';
    if (s.pk && s.pkPick && (lk ? s.pkLine === lk : true)) { if (!s.pkKey) pkShow(s, s.pk.idle[0], false); return; }
    var fine = P.detect(text, emo), pick;
    if (art.fix && pk.urls[art.fix]) pick = { idle: [art.fix], say: [] };
    else {
      var cos = art.costume || 'uniform', outfit;
      var ofs = pk.outfits.filter(function (o) { return !o.special && (o.costume || 'uniform') === cos; });
      var fronts = ofs.filter(function (o) { return o.pose !== 'side'; }), side = ofs.filter(function (o) { return o.pose === 'side'; })[0];
      // 正面有兩套時：自動＝換段落（換一則訊息）時偶爾換一套
      var sid = line ? (line.sid || line.id || line.key) : '';
      if (art.front && fronts.some(function (o) { return o.id === art.front; })) outfit = art.front;
      else {
        // 換套只在換段落時、且距離上次換至少 4 則訊息
        if (sid && s.pkSid !== sid) s.pkN = (s.pkN || 0) + 1;
        if (!s.pkFront || (sid && s.pkSid !== sid && s.pkN >= 4 && Math.random() < 0.3)) { s.pkFront = fronts.length ? fronts[Math.floor(Math.random() * fronts.length)].id : pk.outfits[0].id; s.pkN = 0; }
        outfit = s.pkFront;
      }
      s.pkSid = sid;
      var pose = art.pose || 'auto';
      if (side && (pose === 'side' || (pose === 'auto' && P.has(pk, side.id, fine) && (/^(worry|shy|okfine)$/.test(fine) || SIDE_RE.test(text))))) outfit = side.id;
      if (!fronts.length && !side) outfit = (ofs[0] || pk.outfits[0]).id;
      pick = P.pick(pk, outfit, fine);
    }
    // 嘴型只配主圖那一張：主圖 xxx 配 xxx_say；沒有對應的才用第一張張嘴版（不在幾張不同臉之間輪替）
    var main = pick.idle[0] || '', nm0 = main.split('/').pop(), pair = pick.say.filter(function (k) { return k.split('/').pop().replace(/_say_*$/, '') === nm0; });
    pick = { idle: pick.idle, say: pair.length ? pair.slice(0, 1) : pick.say.slice(0, 1) };
    s.pkLine = lk; s.pkPick = pick;
    lipOff(s);   // 換臉：上一張臉的嘴先收掉（新的一句有語音時再照新的臉張嘴）
    s.pk = { idle: pick.idle, say: pick.say, fine: fine, t0: Date.now() };
    // 只先載這一句用得到的兩張（主圖＋張嘴版）；同一組的變體不再拿來當待機小動作
    var urls = pick.idle.slice(0, 1).concat(pick.say.slice(0, 1)).map(function (k) { return pk.urls[k]; }).filter(Boolean);
    urls.forEach(function (u) { artImg(s, null, u); });
    pkShow(s, pick.idle[0], false);
    fitChoices();   // 換了服裝（側身的臉比較低）：選項跟著下巴重排
  }
  function pkShow(s, key, snap) {
    var pk = packOf(s.id), u = pk && pk.urls[key]; if (!u) return;
    var im = artImg(s, null, u); if (!im) return;
    s.want = im; s.pkKey = key;
    s.el.classList.toggle('snap', !!snap);
    if (im.dataset.ready) showArt(s, im);
  }
  // ---------- 嘴型：照乙女遊戲的做法 ----------
  // 沒有語音＝嘴不動，只照每一句的表情換圖；不會打一個字就換一次嘴型。
  // 有語音（角色自己的雲端聲音或系統朗讀）＝張嘴版那張疊在主圖上，透明度跟著聲音大小：快開慢合，
  // 一句話中間在微張和全開之間起伏，停頓超過 0.14 秒才閉上，換的時候是淡入淡出，不是一格一格切。
  // 只疊嘴那一小塊（邊緣淡出）：整張疊上去的話，頭髮、輪廓這些半透明的邊會疊成兩層變深，臉上看起來像有一塊方框在閃。
  function lipFor(id) { var v = V, s = v && v.sprites[id]; return !!(s && s.kind === 'art' && s.pk && s.pk.say.length && !REDUCE && prefs().lips && lipGeo(s) !== null); }
  function lipImg(s) { var pk = packOf(s.id), k = s.pk, u = pk && k && k.say.length ? pk.urls[k.say[0]] : ''; return u ? artImg(s, null, u) : null; }
  // 嘴在哪：先看 manifest 的 outfits[].mouth，沒寫就比對主圖和張嘴版自己找。嘴附近一圈兩張要一模一樣才動嘴
  // （借別套衣服、別的表情的張嘴版時，臉對不上就不動）。結果記在 LIPG：一個位置、null＝這一對不動嘴
  var LIPG = {}, lipCv = null, LIP_D = 28;
  function lipBoxOk(b) { return Array.isArray(b) && b.length === 4 && b.every(function (x) { return x >= 0 && x <= 1; }) && b[2] > b[0] && b[3] > b[1] && b[2] - b[0] <= 0.4 && b[3] - b[1] <= 0.2; }
  function lipOutfit(pk, key) { var id = String(key || '').split('/')[0]; return pk.outfits.filter(function (o) { return o.id === id; })[0] || null; }
  // 原尺寸的一小塊像素（RGBA）
  function lipPx(im, x, y, w, h) {
    var c = lipCv || (lipCv = document.createElement('canvas'));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    var g = c.getContext('2d', { willReadFrequently: true });
    g.clearRect(0, 0, w, h); g.drawImage(im, x, y, w, h, 0, 0, w, h);
    return g.getImageData(0, 0, w, h).data;
  }
  function lipDiff(A, B, p) { return Math.max(Math.abs(A[p] - B[p]), Math.abs(A[p + 1] - B[p + 1]), Math.abs(A[p + 2] - B[p + 2]), Math.abs(A[p + 3] - B[p + 3])); }
  // 嘴框 → 遮罩橢圓（0～1）：框的四個角落在不透明的內圈（60%）裡，外圈慢慢淡掉
  function lipShape(b) { return { cx: (b[0] + b[2]) / 2, cy: (b[1] + b[3]) / 2, ax: (b[2] - b[0]) * 1.1786 + 0.01, by: (b[3] - b[1]) * 1.1786 + 0.006, box: b }; }
  // 沒寫嘴框：在下巴上面那一段比對兩張，不一樣的最大一塊就是嘴（上下唇分開時，旁邊 20px 內的小塊併進來）
  function lipFind(a, b, W, H, chin) {
    var y0 = Math.max(0, Math.round((chin - 0.095) * H)), y1 = Math.min(H, Math.round((chin - 0.01) * H)), h = y1 - y0, N = W * h;
    if (h < 4) return null;
    var A = lipPx(a, 0, y0, W, h), B = lipPx(b, 0, y0, W, h), mk = new Uint8Array(N), lab = new Int32Array(N), cs = [], q = [], i;
    for (i = 0; i < N; i++) if (A[i * 4 + 3] > 200 && B[i * 4 + 3] > 200 && lipDiff(A, B, i * 4) > LIP_D) mk[i] = 1;
    for (i = 0; i < N; i++) {
      if (!mk[i] || lab[i]) continue;
      var c = { n: 0, x0: W, y0: h, x1: 0, y1: 0 }; lab[i] = cs.length + 1; q.length = 0; q.push(i);
      while (q.length) {
        var cur = q.pop(), cx = cur % W, cy = (cur - cx) / W; c.n++;
        c.x0 = Math.min(c.x0, cx); c.x1 = Math.max(c.x1, cx + 1); c.y0 = Math.min(c.y0, cy); c.y1 = Math.max(c.y1, cy + 1);
        for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
          var nx = cx + dx, ny = cy + dy, ni = ny * W + nx;
          if (nx >= 0 && ny >= 0 && nx < W && ny < h && mk[ni] && !lab[ni]) { lab[ni] = lab[i]; q.push(ni); }
        }
      }
      cs.push(c);
    }
    cs.sort(function (p1, p2) { return p2.n - p1.n; });
    var m = cs[0]; if (!m || m.n < 6) return null;
    var x0 = m.x0, x1 = m.x1, t = m.y0, bt = m.y1;
    cs.slice(1).forEach(function (c2) { if (c2.n >= 6 && c2.x0 < x1 + 20 && c2.x1 > x0 - 20 && c2.y0 < bt + 20 && c2.y1 > t - 20) { x0 = Math.min(x0, c2.x0); x1 = Math.max(x1, c2.x1); t = Math.min(t, c2.y0); bt = Math.max(bt, c2.y1); } });
    var box = [x0 / W, (t + y0) / H, x1 / W, (bt + y0) / H];
    return box[2] - box[0] <= 0.2 && box[3] - box[1] <= 0.05 ? box : null;
  }
  // 遮罩範圍裡、嘴框外面那一圈：兩張要幾乎一樣（容許 1% 的雜點），嘴框裡面要真的有不一樣（張了嘴）
  function lipRing(a, b, W, H, g) {
    var X0 = Math.max(0, Math.floor((g.cx - g.ax) * W)), X1 = Math.min(W, Math.ceil((g.cx + g.ax) * W)), Y0 = Math.max(0, Math.floor((g.cy - g.by) * H)), Y1 = Math.min(H, Math.ceil((g.cy + g.by) * H));
    var w = X1 - X0, h = Y1 - Y0; if (w < 2 || h < 2) return false;
    var A = lipPx(a, X0, Y0, w, h), B = lipPx(b, X0, Y0, w, h), bx = g.box, pad = 0.006, ring = 0, bad = 0, inside = 0;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var fx = (x + X0 + 0.5) / W, fy = (y + Y0 + 0.5) / H, ex = (fx - g.cx) / g.ax, ey = (fy - g.cy) / g.by;
      if (ex * ex + ey * ey > 1) continue;
      var p = (y * w + x) * 4, d = lipDiff(A, B, p);
      if (fx >= bx[0] - pad && fx <= bx[2] + pad && fy >= bx[1] - pad && fy <= bx[3] + pad) { if (d > LIP_D) inside++; continue; }
      ring++; if (d > LIP_D && A[p + 3] > 128) bad++;
    }
    return inside > 0 && bad <= Math.max(6, ring * 0.01);
  }
  // 這一句的主圖＋張嘴版能不能動嘴、嘴在哪；undefined＝圖還沒載好（等一下再看）
  function lipGeo(s) {
    var pk = packOf(s.id), k = s.pk; if (!pk || !k || !k.say.length || !k.idle.length) return null;
    var iu = pk.urls[k.idle[0]], su = pk.urls[k.say[0]]; if (!iu || !su) return null;
    var key = iu + '|' + su; if (key in LIPG) return LIPG[key];
    var a = artImg(s, null, iu), b = artImg(s, null, su);
    if (!a || !b || !a.dataset.ready || !b.dataset.ready) return undefined;
    var g = null;
    try {
      var W = a.naturalWidth, H = a.naturalHeight, oi = lipOutfit(pk, k.idle[0]), os = lipOutfit(pk, k.say[0]);
      var box = oi && lipBoxOk(oi.mouth) ? oi.mouth : null, bs = os && lipBoxOk(os.mouth) ? os.mouth : null;
      // 同一張畫布大小（側身配正面就不行）；跨服裝借張嘴版時，兩套的嘴要在同一個位置
      var same = oi === os || (box && bs && box.every(function (x, i) { return Math.abs(x - bs[i]) < 0.004; }));
      if (W && H && b.naturalWidth === W && b.naturalHeight === H && same) {
        if (!box) box = lipFind(a, b, W, H, (oi && +oi.chin) || 0.25);
        if (box) { g = lipShape(box); if (!lipRing(a, b, W, H, g)) g = null; }
      }
    } catch (e) { g = null; }   // 讀不到像素（例如別的網站的圖）：不動嘴
    return (LIPG[key] = g);
  }
  // 嘴那一小塊：一個小元素放在嘴上，背景是張嘴版、對齊整張圖（object-fit: contain、置中靠下），邊緣用橢圓淡出。
  // 不用整張圖加遮罩：大圖會被瀏覽器切成一格一格畫，某幾格沒套到遮罩時臉上就會冒出一塊方框
  function lipDiv(s) {
    var d = s.lipDiv; if (d && d.isConnected) return d;
    var tk = s.el.querySelector('.tk'); if (!tk) return null;
    d = document.createElement('i'); d.className = 'vn-lip';
    tk.insertBefore(d, tk.querySelector('.dim'));
    return (s.lipDiv = d);
  }
  function lipPlace(d, im, g, url) {
    var ew = im.clientWidth, eh = im.clientHeight, nw = im.naturalWidth, nh = im.naturalHeight; if (!ew || !eh || !nw || !nh) return false;
    var mk = ew + 'x' + eh + '|' + url + '|' + g.cx + ',' + g.cy; if (d.__mk === mk) return true;
    var z = Math.min(ew / nw, eh / nh), cw = nw * z, ch = nh * z, ox = (ew - cw) / 2, oy = eh - ch;
    var w = 2 * g.ax * cw, h = 2 * g.by * ch, x = ox + g.cx * cw - w / 2, y = oy + g.cy * ch - h / 2, st = d.style, px = function (n) { return n.toFixed(2) + 'px'; };
    st.left = px(x); st.top = px(y); st.width = px(w); st.height = px(h);
    st.backgroundImage = 'url("' + String(url).replace(/["\\\n]/g, encodeURIComponent) + '")';
    st.backgroundSize = px(cw) + ' ' + px(ch); st.backgroundPosition = px(ox - x) + ' ' + px(oy - y);
    d.__mk = mk; return true;
  }
  function lipClear(d) { d.classList.remove('on'); d.style.transition = ''; d.style.opacity = ''; }
  function lipSet(s, x) {
    var g = lipGeo(s); if (!g) return;
    var im = lipImg(s); if (!im || !im.dataset.ready) return;
    var d = lipDiv(s); if (!d || !lipPlace(d, im, g, im.src)) return;
    s.lipEl = d; d.classList.add('on'); d.style.transition = 'none'; d.style.opacity = x.toFixed(3);
  }
  function lipOff(s) {
    var d = s && s.lipEl; if (!d) return;
    s.lipEl = null;
    d.style.transition = 'opacity .14s ease'; d.style.opacity = '0';
    setTimeout(function () { if (s.lipEl !== d) lipClear(d); }, 180);
  }
  // 雲端聲音：把音檔解碼成每 0.04 秒一格的音量（第 95 百分位當 0.9，小聲的角色嘴也張得開）
  function lipDecode(blob) {
    var AC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!AC || !blob || !blob.arrayBuffer) return Promise.reject(new Error('no decoder'));
    return blob.arrayBuffer().then(function (buf) {
      var ctx = new AC(1, 2, 22050);
      return new Promise(function (res, rej) { var p = ctx.decodeAudioData(buf, res, rej); if (p && p.then) p.then(res, rej); });
    }).then(function (au) {
      var ch = au.getChannelData(0), F = 0.04, hop = Math.max(1, Math.round(au.sampleRate * F)), n = Math.ceil(ch.length / hop), env = new Float32Array(n), srt = [];
      for (var i = 0; i < n; i++) {
        var sq = 0, a = i * hop, b = Math.min(ch.length, a + hop);
        for (var j = a; j < b; j++) sq += ch[j] * ch[j];
        env[i] = Math.sqrt(sq / Math.max(1, b - a)); srt.push(env[i]);
      }
      srt.sort(function (x, y) { return x - y; });
      var ref = srt[Math.floor(srt.length * 0.95)] || 0, g = ref > 1e-4 ? 0.9 / ref : 0;
      for (var k = 0; k < n; k++) env[k] = Math.min(1, env[k] * g);
      return { env: env, frameSec: F };
    });
  }
  // 系統朗讀拿不到聲音：照標點切成一段一段（每秒約 4.2 個字），段落裡慢慢起伏（不是一個字一下），標點的停頓才閉上
  function lipPhrases(text, rate) {
    var F = 0.04, env = [], cps = 4.2 * (rate || 1), PUN = /^[，、；：,;:。！？!?…～\n]+$/;
    String(text || '').split(/([，、；：,;:。！？!?…～\n]+)/).forEach(function (seg, si) {
      if (!seg) return;
      if (PUN.test(seg)) { var ps = /[。！？!?…\n]/.test(seg) ? 0.45 : 0.25; for (var i = 0; i < ps / F; i++) env.push(0); return; }
      var n = chars(seg.replace(/\s+/g, '')).length; if (!n) return;
      var fr = Math.max(4, Math.round(n / cps / F));
      for (var j = 0; j < fr; j++) env.push(0.55 + 0.35 * Math.abs(Math.sin(j * F * Math.PI * 1.6 + si)));
    });
    return { env: env, frameSec: F };
  }
  // 現在的音量：雲端聲音照 <audio> 的播放位置（currentTime 一格一格跳時用時鐘補）；系統朗讀照開始念的時間
  function lipLevel(h, now) {
    var e = h.lipEnv, t; if (!e) return 0;
    if (h.lipAu) {
      var a = h.lipAu, ct = a.currentTime || 0;
      if (a.paused && !ct) return 0;   // 還沒開始播
      if (ct !== h.lipCT) { h.lipCT = ct; h.lipAt = now; t = ct; }
      else t = a.paused || a.ended ? ct : ct + Math.min(0.25, (now - h.lipAt) / 1000) * (a.playbackRate || 1);
    } else if (h.lipT0 && now >= h.lipT0) t = (now - h.lipT0) / 1000;
    else return 0;
    var f = t / e.frameSec, i = Math.floor(f), env = e.env;
    if (i < 0 || i >= env.length) return 0;
    return i + 1 < env.length ? env[i] + (env[i + 1] - env[i]) * (f - i) : env[i];
  }
  function lipRun(v, h) {
    var s = v.sprites[h.line.speaker]; if (!s || h.lipR) return;
    var o = 0, gate = false, quiet = 0, last = 0;
    var step = function (now) {
      if (V !== v || v.voice !== h || !h.playing || !s.pk) { h.lipR = 0; lipOff(s); return; }
      var lv = lipLevel(h, now), dt = last ? Math.min(100, now - last) : 16; last = now;
      if (lv >= 0.12) { gate = true; quiet = 0; } else if (lv < 0.06 && gate) { quiet += dt; if (quiet > 140) gate = false; }
      // 張開快（0.05 秒）；字和字之間慢慢合一點（0.1 秒）；真的停下來（安靜 0.14 秒）就收起來（0.06 秒）
      var want = gate ? 0.3 + 0.7 * clamp((lv - 0.06) / 0.7, 0, 1) : 0;
      o += (want - o) * (1 - Math.exp(-dt / (want > o ? 50 : gate ? 100 : 60)));
      if (!gate && o < 0.02) o = 0;
      lipSet(s, o);
      h.lipR = requestAnimationFrame(step);
    };
    h.lipR = requestAnimationFrame(step);
  }
  // 說完了（語音結束／被打斷、換下一則、退出）：嘴收起來，回到這一句的主圖
  function pkHush(v, keepVoice) {
    v = v || V; if (!v || v !== V) return;   // 已退出劇情模式：不再動畫面
    Object.keys(v.sprites).forEach(function (id) {
      var s = v.sprites[id], k = s.pk; if (!k || s.kind !== 'art') return;
      if (keepVoice && v.voice && v.voice.playing && v.voice.line && v.voice.line.speaker === id) return;
      lipOff(s);
      if (k.idle[0] && s.pkKey !== k.idle[0]) pkShow(s, k.idle[0], false);
    });
  }
  function setEmo(s, emo, quiet) {
    var v = V; if (!v || !s) return;
    emo = emo || 'normal';
    if (s.kind === 'l2d') { s.emo = emo; return; }
    var changed = s.emo !== emo;
    s.emo = emo;
    var hasVariant = false;
    if (s.kind === 'wl2d' && s.l2dv) {
      var em2 = Object.assign({}, WL_EMO, (s.prof && s.prof.vn) || {}), want = em2[emo] || '';
      hasVariant = !!want && s.l2dv.expression(want) !== false;
      if (!hasVariant) s.l2dv.expression('');
    } else if (s.kind === 'wl2d') hasVariant = true;   // 模型還在載：表情等它好了再換，不先冒符號
    if (s.kind === 'art' && packOf(s.id)) { hasVariant = true; packEmo(s, emo); }
    else if (s.kind === 'art') {
      var art = artOf(s.id);
      hasVariant = !!art[emo];
      var im = artImg(s, emo); s.want = im;
      if (im && im.dataset.ready) showArt(s, im);
    }
    // 動作：重新觸發一次（同一種情緒連著出現也會動）
    s.el.removeAttribute('data-emo');
    if (emo !== 'normal') { void s.el.offsetWidth; s.el.setAttribute('data-emo', emo); }
    var em = s.el.querySelector('.vn-emote');
    if (em) {
      clearTimeout(s.emT);
      if (emo !== 'normal' && !hasVariant && (changed || !quiet)) {
        em.innerHTML = v.A.emote(emo); em.classList.add('on');
        s.emT = setTimeout(function () { em.classList.remove('on'); }, 2600);
      } else if (emo === 'normal') em.classList.remove('on');
    }
  }
  // ---------- Live2D 的她 ----------
  // 舞台的六種情緒 → 模型的表情（模型自己讀台詞找得到更細的就用它的：思考過載、得意、吃白飯…）
  var L2D_EMO = { normal: 'neutral', happy: 'happy', shy: 'shy', sad: 'sad', angry: 'angry', surprised: 'surprised' };
  function l2dOf(host) { var v = V; if (!v) return null; for (var id in v.sprites) if (v.sprites[id].l2dHost === host) return v.sprites[id]; return null; }
  function l2dEach(fn) { var v = V; if (!v) return; Object.keys(v.sprites).forEach(function (id) { var h = v.sprites[id].l2d; if (h) { try { fn(h, v.sprites[id]); } catch (e) { /* 略過 */ } } }); }
  function l2dReady(id) { var v = V, s = v && v.sprites[id]; return !!(s && s.l2d && s.l2d.state === 'ready'); }
  function l2dMount(s, ch) {
    var v = V, L = window.YWLive2D; if (!L) return;
    var st = l2dStageOf(ch);
    s.l2dName = ch.name || 'TA';
    s.l2d = L.mount(s.l2dHost, {
      characterId: ch.id, stage: st, name: s.l2dName, ui: false, interactive: true, bubbles: true, quality: 'auto',
      framing: 'full', inset: { top: 0.08, bottom: 0.3 },
      props: { glasses: artPos(ch.id).g }, lean: artPos(ch.id).l,
      onState: function (d) { if (V !== v) return; l2dChip(s, d); if (d.state === 'ready') { l2dLook(s, true); s.l2d.setBaseEmotion(L2D_EMO[v.base] || 'neutral'); var cur = v.lines[v.idx]; if (cur) l2dLine(cur, true); } },
      onProgress: function (p) { if (V !== v) return; l2dChip(s, { state: 'loading', progress: p }); }
    });
    l2dFrame(s);
  }
  function l2dDrop(s) {
    if (!s || !s.l2d) return;
    try { s.l2d.destroy(); } catch (e) { /* 略過 */ }
    s.l2d = null; s.l2dHost = null;
    var v = V; if (v) l2dChip(null, { state: 'destroyed' });
  }
  // 眼鏡、傾身：照「角色形象」裡存的（存在聊天資料，一對一和群聊共用）；模型沒有眼鏡就略過。第一次載好時角色形象面板開著的話，補上眼鏡那一列
  function l2dLook(s, fresh) {
    var v = V, h = s && s.l2d; if (!v || !h || !h.profile) return;
    var ps = artPos(s.id);
    try { if (h.profile.props && h.profile.props.glasses) h.setProp('glasses', ps.g, { save: false }); h.setLean(ps.l, { save: false }); } catch (e) { /* 略過 */ }
    if (fresh && h.profile.props && v.panel && v.panel.getAttribute('aria-label') === '角色形象') openCast();
  }
  // 取景：她站在對話框後面，頭頂留一點空，腰以下沉到框裡（框是半透明的）；一對一時跟立繪一樣靠右三分之一
  function l2dFrame(s) {
    var v = V; if (!v || !s.l2d) return;
    var h = s.l2d, top = (v.land ? 0.05 : 0.09), boxH = (v.h - v.boxTop) / Math.max(1, v.h);
    // 取景框：頭頂到大腿（畫布像素）；可見的高度＝頭頂到對話框上緣再往下一點
    var ps = artPos(s.id), view = viewOf(s.id, 'l2d'), fr = (h.profile && h.profile.framing) || {};
    // 半身：她站在對話框後面，腰以下沉到框裡；全身：整個人站在框上面；特寫：臉往上推
    var bot = view === 'full' ? boxH + 0.01 : view === 'head' ? boxH * 0.85 : Math.max(0.08, boxH - (v.land ? 0.1 : 0.06));
    h.opts.inset = { top: top, bottom: Math.min(0.7, bot), left: 0, right: 0 };
    var x = v.land ? 0.18 : v.tab ? 0.1 : 0.06;
    var rect = view === 'full' ? (fr.full || null) : view === 'head' ? (fr.face || null) : (fr.half || null);
    // 遠近：遠＝變小、往地平線退、淡一點；近＝變大、往下沉。高低、大小照角色設定
    var zz = ps.z / 100, zoom = clamp(ps.s * (1 + zz * 0.8), 0.5, 3), y = ps.y / 100 + (zz < 0 ? zz * 0.16 : zz * 0.1);
    h.setFraming(rect || [420, 470, 3330, 5050], { x: x, y: clamp(y, -1, 1), zoom: zoom });
    s.el.style.filter = zz < -0.1 ? 'blur(' + ((-zz - 0.1) * 2.4).toFixed(2) + 'px) brightness(' + (1 + zz * 0.3).toFixed(3) + ') saturate(' + (1 + zz * 0.5).toFixed(3) + ')' : '';
  }
  // 這一句的表情：模型自己讀台詞（認得的情緒比較多）；讀不出來就用舞台算的情緒，再沒有就回底色。說完、換到你的話都維持到下一句
  function l2dLine(line, quiet) {
    var v = V; if (!v) return;
    if (!(line.from === 'npc' && line.speaker)) return;
    var s = v.sprites[line.speaker]; if (!s || !s.l2d || s.l2d.state !== 'ready') return;
    var h = s.l2d;
    if (quiet && s.l2dLineKey === line.key) return;   // 同一句重畫（照片生好了、轉向）：嘴和表情都不動
    if (s.mouth) { try { s.mouth.stop(); } catch (e) { /* 略過 */ } s.mouth = null; }
    s.l2dLineKey = line.key;
    var r = line.kind === 'say' || line.kind === 'act' || line.kind === 'voice' ? h.react(line.text, { hold: 0 }) : null;
    if (!r) { var e = line.emo && line.emo !== 'normal' ? L2D_EMO[line.emo] : null; h.setEmotion(e || L2D_EMO[v.base] || 'neutral', { hold: 0 }); }
  }
  // 嘴：有聲音照聲音（el＋env），沒有聲音照字數假的節奏；回傳可以 stop() 的東西
  function l2dMouth(id, o) {
    var v = V, s = v && v.sprites[id]; if (!s || !s.l2d || s.l2d.state !== 'ready') return null;
    if (s.mouth) { try { s.mouth.stop(); } catch (e) { /* 略過 */ } }
    var m = null; try { m = s.l2d.speak(o); } catch (e) { m = null; }
    s.mouth = m;
    return m;
  }
  // 小膠囊：還沒同意＝「讓她動起來」，下載中＝進度，其他時候收起來（失敗就留靜態的她，說一次原因）
  function l2dChip(s, d) {
    var v = V; if (!v) return;
    var b = v.q('.vn-l2dask'); if (!b) return;
    var show = function (t, btn) { b.textContent = t; b.disabled = !btn; b.hidden = false; requestAnimationFrame(function () { b.classList.add('on'); }); };
    var hide = function () { b.classList.remove('on'); setTimeout(function () { if (!b.classList.contains('on')) b.hidden = true; }, 450); };
    if (!s) { hide(); return; }
    v.l2dSp = s;
    var name = s.l2dName || 'TA';
    if (d.state === 'consent') { if (v.l2dWant) { v.l2dWant = false; l2dAsk(); } else show('讓' + name + '動起來', true); }
    else if (d.state === 'loading') {
      var p = d.progress;
      if (p && p.total && p.net > 0 && p.loaded < p.total) show('正在把' + name + '接過來　' + Math.round(p.loaded / p.total * 100) + '%', false);
      else if (b.disabled || b.hidden) show('正在叫醒' + name + '…', false);
    }
    else if (d.state === 'error' || d.state === 'lost') {
      if (d.reason === 'declined') { show('讓' + name + '動起來', true); return; }
      hide();
      if (d.reason !== 'released' && !v.l2dSaid) { v.l2dSaid = true; toast(d.reason === 'unsupported' ? '這台裝置畫不出會動的' + name + '，先用靜態的樣子' : d.reason === 'core' ? '連不上 Live2D 官方，' + name + '先用靜態的樣子' : name + '還沒載好，先用靜態的樣子'); }
    }
    else hide();
  }
  // 同意載入 Live2D 核心：跟形象頁同一張說明（條款連結、從官方載入），鋪在舞台上
  function l2dAsk() {
    var v = V, s = v && v.l2dSp, L = window.YWLive2D; if (!s || !s.l2d || !L) return;
    if (s.l2d.state !== 'consent') { v.l2dWant = true; s.l2d.retry(); return; }
    if (v.q('.vn-l2dc')) return;
    var ov = document.createElement('div'); ov.className = 'vn-l2dc l2d-host';
    v.el.appendChild(ov);
    var b = v.q('.vn-l2dask'); b.classList.remove('on');
    L.consent.ask(ov, { name: s.l2dName }).then(function (ok) {
      setTimeout(function () { ov.remove(); }, 300);
      if (V !== v || !s.l2d) return;
      v.eatClick = true; setTimeout(function () { v.eatClick = false; }, 400);
      s.l2d.answerConsent(ok);
      if (!ok) l2dChip(s, { state: 'error', reason: 'declined' });
    });
  }

  // 情緒引擎的底色：沒有線索的台詞用這個表情
  function loadBase() {
    var v = V; if (!v || v.src.group) return;
    var ch = v.src.char(); if (!ch) return;
    W.api('/api/characters/' + encodeURIComponent(ch.id) + '/state').then(function (st) {
      if (V !== v || !st || st.enabled === false) return;
      var lv = {}; (st.petals || []).forEach(function (p) { lv[p.key] = +p.level || 0; });
      var b = (lv.anger || 0) > 0.55 || (lv.jealousy || 0) > 0.6 ? 'angry' : (lv.hurt || 0) > 0.55 ? 'sad' : /開心|愉快|雀躍|興奮/.test(st.label || '') ? 'happy' : 'normal';
      v.base = b;
      Object.keys(v.sprites).forEach(function (id) { var sp = v.sprites[id]; if (sp.l2d && sp.l2d.state === 'ready') sp.l2d.setBaseEmotion(L2D_EMO[b] || 'neutral'); });
    }).catch(function () {});
  }
  // 第一次看到某位角色用肖像窗出場：給一次很淡的提示，可以替 TA 換上立繪
  function tipCast() {
    var v = V; if (!v || v.panel) return;
    var ids = Object.keys(v.sprites).filter(function (id) { var kk = v.sprites[id].kind; return kk !== 'art' && kk !== 'l2d' && kk !== 'wl2d' && kk !== 'bust' && !prefs().tip[id]; });
    if (!ids.length) return;
    var id = ids[0], b = v.q('.vn-tip');
    b.textContent = '可以為 ' + v.src.nameOf(id) + ' 換上立繪'; b.setAttribute('data-id', id); b.hidden = false;
    requestAnimationFrame(function () { b.classList.add('on'); });
    setPrefs(function (x) { x.tip[id] = 1; });
    later(6500, function () { b.classList.remove('on'); later(500, function () { b.hidden = true; }); });
  }

  // ---------- 和資料同步：新訊息、打字中、離開聊天室 ----------
  function sameRefs(a, b) { if (!a || !b || a.length !== b.length) return false; for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; }
  function sync() {
    var v = V; if (!v) return;
    var src = v.src;
    if (!sameRoom(v)) { close({ quick: src.active() }); return; }
    readDraft(v);
    var under = !!src.under();
    if (under !== !!v.under) {
      v.under = under; v.el.classList.toggle('under', under);
      document.documentElement.classList.toggle('vn-on', !under);
      if (under) {
        stopVoice(v); v.auto = false; v.skip = false; paintMenu(); if (v.amb) v.amb.duck(true);
        l2dEach(function (h) { h.pause(); });
        // 平板撐滿時叫出一般聊天的面板：先收回手機外框，面板才不會浮在一整片黑底上
        if (isWide()) { v.wideUnder = true; setWide(false, null, true); }
      } else {
        if (v.amb) v.amb.duck(false);
        l2dEach(function (h) { h.resume(); });
        var back = function () { if (V !== v) return; layout(); v.lookRefs = src.lookRefs ? src.lookRefs() : null; look(); rebuildCast(); showCurrent(true); };
        if (v.wideUnder && canWide()) { v.wideUnder = false; var veil = v.el.querySelector('.vn-veil'); veil.classList.add('on'); setWide(true, function () { back(); veil.classList.remove('on'); }); }
        else { v.wideUnder = false; back(); }
      }
    }
    // 主題、聊天背景換了：舞台跟著換
    if (!under && src.lookRefs) { var refs = src.lookRefs(); if (!sameRefs(refs, v.lookRefs)) { v.lookRefs = refs; look(); rebuildCast(); showCurrent(true); } }
    var prevLast = v.lines.length ? v.lines[v.lines.length - 1].key : '', prevLen = v.lines.length;
    v.lines = buildAll();
    var i = findIdx(v.cur);
    if (i < 0 && v.cur) i = Math.min(v.idx, v.lines.length - 1);
    if (i !== v.idx && i >= 0) v.idx = i;
    if (v.idx >= 0 && v.lines[v.idx] && v.mode === 'play' && v.tw.done) {
      // 同一句換了樣子（照片生好了、文字變成語音）：安靜地換成新的樣子
      var ln = v.lines[v.idx], sig = ln.kind + '|' + ln.text + '|' + (ln.m.pic || '');
      if (v.shownSig && sig !== v.shownSig) { v.shownSig = sig; showCurrent(true); }
    }
    var lastKey = v.lines.length ? v.lines[v.lines.length - 1].key : '';
    var grew = v.lines.length > prevLen || (lastKey !== prevLast && v.lines.length >= prevLen);
    var hasNext = v.idx < v.lines.length - 1;
    var typing = src.typing().length > 0;
    if (v.review) { paintCue(); paintReview(); return; }
    if (hasNext && grew) {
      var nx = v.lines[v.idx + 1];
      if (v.mode === 'wait') show(v.idx + 1);
      else if (v.mode === 'input') {
        if (nx.from === 'me') show(v.idx + 1, { instant: true });
        else if (!draft()) { try { v.ta.blur(); } catch (e) { /* 略過 */ } show(v.idx + 1); }
        else showNewer(v.lines.length - 1 - v.idx);
      } else if (v.mode === 'play' && v.tw.done && v.idx === prevLen - 1 && v.page >= v.pages.length - 1) {
        // 停在最後一句：自己說的話一送出就換上；自己的話至少停一下；TA 的下一句等你點（自動播放開著就自己往下）
        var cur = v.lines[v.idx];
        if (nx.from === 'me' && cur.from !== 'me') show(v.idx + 1, { instant: true });
        else if (cur.from === 'me') later(Math.max(0, (cur.kind === 'say' ? MINE_MS : 1100) - (Date.now() - (v.meAt || 0))), function () { afterMine(v); });
        else if (v.auto || v.skip) scheduleAuto();
      }
    }
    if (v.idx < 0 && v.lines.length && v.mode !== 'input') show(0);
    // 打字中的變化：自己的話停留期間不切走（afterMine 會接手）
    if (typing) {
      if (v.mode === 'input' && !draft() && document.activeElement !== v.ta && !v.q('.vn-choices:not([hidden])')) setMode('wait');
      else if (v.mode === 'wait' && !v.waitId) renderWait();   // 等著等著 TA 開始打字了：換上 TA 的名牌與「停止回覆」的計時
    } else if (v.mode === 'wait' && !hasNext) {
      // 打字中斷掉、又沒有新訊息（停止回覆、出錯）：稍等一下再換回輸入
      clearTimeout(v.idleT);
      v.idleT = setTimeout(function () { if (V === v && v.mode === 'wait' && !v.src.typing().length && !awaitingReply(v) && v.idx >= v.lines.length - 1) setMode('input'); }, 2200);
    }
    paintCue();
  }
  // Both editors represent one draft. Capture the original room and owner
  // before loading artwork. A notification may switch the underlying
  // conversation without ever returning to its regular editor.
  function sameRoom(v) {
    return W.isCurrentProfile() && W.draftOwner() === v.owner &&
      v.src.active() && v.src.convId() === v.conv;
  }
  function writeDraft(v) {
    if (v !== V || !sameRoom(v)) return false;
    var text = v.ta.value;
    if (text.length > 4000) {
      toast('一則最多 4,000 字，請分段傳送');
      return false;
    }
    if (text === v.saved) return v.src.getDraft() === text;
    if (!v.src.setDraft(text)) return false;
    v.saved = text;
    return true;
  }
  function readDraft(v) {
    if (v !== V || !sameRoom(v) || v.ta.value !== v.saved) return;
    var text = v.src.getDraft();
    if (text === v.saved) return;
    v.ta.value = v.saved = text;
    autosize(); updateSend();
  }
  function draft() { return V ? String(V.ta.value || '').trim() : ''; }
  function showNewer(n) {
    var v = V, b = v.q('.vn-newer');
    if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'vn-newer'; b.setAttribute('data-a', 'newer'); v.q('.vn-box').appendChild(b); }
    b.textContent = (v.src.group ? '大家' : v.src.title()) + '又說了 ' + n + ' 句，點這裡看';
  }
  function hideNewer() { var b = V && V.q('.vn-newer'); if (b) b.remove(); }

  // ---------- 送出 ----------
  function autosize() { var t = V && V.ta; if (!t) return; t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 200) + 'px'; }
  function updateSend() { var v = V; if (!v) return; v.q('.vn-send').disabled = !draft(); }
  function send(text) {
    var v = V;
    if (!v || !sameRoom(v)) return;
    var typed = text == null;
    var t = String(typed ? v.ta.value : text).trim();
    if (!t || t.length > 4000) return;
    // Use the normal send path for typing. Only that path knows whether
    // recovery was written, a command stayed local or sending was denied.
    if (typed && !writeDraft(v)) { readDraft(v); return; }
    unlockAudio();
    stopMic(v);
    var result = v.src.send(typed ? undefined : t);
    readDraft(v);
    if (typed && v.ta.value) return;
    hideChoices(); hideNewer();
    v.el.classList.remove('recap');
    v.typingAt = 0;
    // A failed group send may restore the draft after the local echo.
    // Keep input typed while the delivery was pending.
    if (result?.then) result.then(function () { readDraft(v); }, function () { readDraft(v); });
    setTimeout(function () { if (V === v) sync(); }, 30);
  }

  // ---------- 語音 ----------
  // 視覺小說模式有自己的語音開關（預設開）：跟一般聊天的「自動播放語音」分開
  function voiceOn() { return prefs().voice; }
  function paintVoiceBtn(v) {
    v = v || V; if (!v) return; var b = v.q('.vn-vt'); if (!b) return; var on = voiceOn();
    b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? '角色語音：開（點一下關掉）' : '角色語音：關（點一下打開）');
    b.innerHTML = icon(on ? IC.spk : IC.spkOff);
  }
  function setVoice(on) {
    var v = V; setPrefs(function (x) { x.voice = on; }); paintVoiceBtn(v);
    if (on) { unlockAudio(); var l = v && v.lines[v.idx]; if (l && l.from === 'npc' && (l.kind === 'say' || l.kind === 'voice') && v.mode === 'play') speak(l, v.pages[v.page]); }
    else stopVoice(v);
    toast(on ? '角色語音開了' : '角色語音關了');
  }
  function unlockAudio() {
    var T = topWin();
    try { if (T && T.YWAudioUnlock) T.YWAudioUnlock(); } catch (e) { /* 略過 */ }
    try { if (T && T.YWVoiceOut && T.YWVoiceOut.unlock) T.YWVoiceOut.unlock(); } catch (e) { /* 略過 */ }
    try { if (V && V.amb) V.amb.unlock(); } catch (e) { /* 略過 */ }
  }
  function stopVoice(v) {
    v = v || V; if (!v || !v.voice) return;
    var h = v.voice; v.voice = null; h.playing = false;
    if (h.lipR) { cancelAnimationFrame(h.lipR); h.lipR = 0; }
    pkHush(v);
    try { if (h.h && h.h.stop) h.h.stop(); } catch (e) { /* 略過 */ }
    if (h.mouth) { try { h.mouth.stop(); } catch (e) { /* 略過 */ } }
    try { if (h.sys && window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* 略過 */ }
    var b = v.q('.vn-media[data-a="voice"]'); if (b) b.setAttribute('aria-pressed', 'false');
    if (v.amb) v.amb.duck(false);
  }
  // 角色現在的聲音：每次念之前跟後端拿最新的（聊天頁載入後她才在「聲音」改過，畫面裡那份就是舊的）；30 秒內共用
  var voiceCache = {};
  function freshVoice(ch) {
    var id = ch && ch.id; if (!id) return Promise.resolve((ch && ch.data && ch.data.voice) || {});
    var c = voiceCache[id];
    if (c && Date.now() - c.at < 30000) return c.p;
    var p = W.api('/api/characters/' + encodeURIComponent(id)).then(function (d) {
      var vo = d && d.data && d.data.voice; return vo && typeof vo === 'object' ? vo : ((ch.data && ch.data.voice) || {});
    }, function () { return (ch.data && ch.data.voice) || {}; });
    voiceCache[id] = { at: Date.now(), p: p };
    return p;
  }
  // 自己錄的原聲：播錄音，不用 TA 的聲音念
  function speakOwn(v, line) {
    var u = String(line.m.voice.audio), x = (/\.(\w+)$/.exec(u) || [])[1], a = new Audio(), url = '';
    var h = v.voice = { line: line, playing: true, h: { stop: function () { a.pause(); if (url) URL.revokeObjectURL(url); } }, sys: false };
    var b = v.q('.vn-media[data-a="voice"]'); if (b) b.setAttribute('aria-pressed', 'true');
    if (v.amb) v.amb.duck(true);
    var end = function () { if (V === v && v.voice === h) stopVoice(v); };
    Promise.resolve(/^blob:/.test(u) || !W.host ? fetch(u) : W.host.fetch(u)).then(function (r) { if (!r || !r.ok) throw new Error('lost'); return r.arrayBuffer(); }).then(function (d) {
      if (V !== v || v.voice !== h) return;
      url = URL.createObjectURL(new Blob([d], { type: x === 'm4a' ? 'audio/mp4' : 'audio/' + (x && x.length < 5 ? x : 'webm') }));
      a.onended = end; a.src = url; return a.play();
    }).catch(function () { if (V === v && v.voice === h) { end(); toast('這段錄音播不出來'); } });
  }
  function speak(line, pageText) {
    var v = V; if (!v) return;
    stopVoice(v);
    if (line.from === 'me' && line.m && line.m.voice && line.m.voice.audio) { speakOwn(v, line); return; }
    var ch = v.src.char(line.speaker) || v.src.char(), text = voiceText(pageText != null ? pageText : line.kind === 'voice' && line.m.voice ? line.m.voice.tx : line.text);
    if (!ch || !text) return;
    var h = v.voice = { line: line, playing: true, h: null, sys: false };
    var b = v.q('.vn-media[data-a="voice"]'); if (b) b.setAttribute('aria-pressed', 'true');
    if (v.amb) v.amb.duck(true);
    var end = function () { if (V !== v || v.voice !== h) return; h.playing = false; v.voice = null; if (h.lipR) { cancelAnimationFrame(h.lipR); h.lipR = 0; } pkHush(v); var bb = v.q('.vn-media[data-a="voice"]'); if (bb) bb.setAttribute('aria-pressed', 'false'); if (v.amb) v.amb.duck(false); };
    var T = topWin();
    var browser = function (vo) {
      var S = window.speechSynthesis;
      if (!S || !window.SpeechSynthesisUtterance) { end(); return; }
      var u = new SpeechSynthesisUtterance(text);
      u.lang = vo.language || 'zh-TW'; u.rate = clamp(+vo.rate || 1, 0.5, 2); u.pitch = clamp(+vo.pitch || 1, 0, 2);
      var vs = []; try { vs = S.getVoices() || []; } catch (e) { vs = []; }
      var pick = vs.filter(function (x) { return vo.browserVoice && x.name === vo.browserVoice; })[0], N = null;
      try { N = T && T.YWSay ? T.YWSay : null; } catch (e) { N = null; }
      if (pick) u.voice = pick;
      // 沒選裝置聲音：挑最自然、同一種中文、同性別的聲音（外殼的 YWSay）；拿不到就照舊
      if (N && N.fit) N.fit(u, { who: ch, voices: vs }); else if (!pick) { pick = vs.filter(function (x) { return x.lang === u.lang; })[0] || vs.filter(function (x) { return /^zh/i.test(x.lang); })[0]; if (pick) u.voice = pick; }
      u.onend = u.onerror = function () { if (h.mouth) { try { h.mouth.stop(); } catch (e) { /* 略過 */ } } end(); };
      h.sys = true;
      h.mouth = l2dMouth(line.speaker, { text: text });
      if (lipFor(line.speaker)) { h.lipEnv = lipPhrases(text, u.rate); h.lipT0 = performance.now() + 300; u.onstart = function () { h.lipT0 = performance.now(); }; lipRun(v, h); }
      try { S.cancel(); S.speak(u); } catch (e) { end(); }
    };
    // 跟一般聊天的朗讀同一套規則：只有明確設成「瀏覽器聲音」才用系統朗讀，其他都先用 TA 的雲端聲音（後端照角色現在的設定念）
    freshVoice(ch).then(function (vo) {
      if (V !== v || v.voice !== h) return;
      vo = vo || {};
      if (vo.provider !== 'browser' && T && T.YWVoiceOut && T.YWVoiceOut.speak) {
        h.h = T.YWVoiceOut.speak({ text: text, characterId: ch.id, owner: window, onaudio: function (blob, a) {
          if (V !== v || v.voice !== h) return;
          var L = window.YWLive2D;
          if (L && l2dReady(line.speaker)) { L.decodeEnvelope(blob).then(function (env) { if (V === v && v.voice === h) h.mouth = l2dMouth(line.speaker, { text: text, el: a, env: env }); }, function () { if (V === v && v.voice === h) h.mouth = l2dMouth(line.speaker, { text: text }); }); return; }
          if (!lipFor(line.speaker)) return;
          h.lipAu = a;
          lipDecode(blob).then(function (env) { if (V === v && v.voice === h) { h.lipEnv = env; lipRun(v, h); } }, function () { if (V === v && v.voice === h) { h.lipEnv = lipPhrases(text, 1); lipRun(v, h); } });
        } });
        h.h.done.then(function (r) { if (V !== v || v.voice !== h) return; if (r === 'none') browser(vo); else end(); });
      } else browser(vo);
    });
  }

  // ---------- 用說的輸入（外殼的 YWSTT：雲端或瀏覽器辨識，自動挑） ----------
  function stt() { var T = topWin(); try { return T && T.YWSTT ? T.YWSTT : null; } catch (e) { return null; } }
  function micOK() { var Y = stt(); return !!(Y && Y.canListen); }
  function stopMic(v) {
    v = v || V;
    if (!v) return;
    var stop = v.mic;
    v.micTicket = v.mic = null;
    if (!stop) return;
    try { stop(); } catch (e) { /* Stale recognizer */ }
    var b = v.q('.vn-mic'); if (b) b.setAttribute('aria-pressed', 'false');
  }
  function toggleMic() {
    var v = V, Y = stt(); if (!v || !Y || !sameRoom(v)) return;
    if (v.mic) { stopMic(v); return; }
    unlockAudio();
    var base = v.ta.value ? v.ta.value.replace(/\s+$/, '') + (/[，。！？,.!?]$/.test(v.ta.value.trim()) ? '' : '，') : '';
    var b = v.q('.vn-mic'); b.setAttribute('aria-pressed', 'true');
    var token = v.micTicket = {};
    function current() { return V === v && v.micTicket === token && sameRoom(v); }
    var cancel = Y.auto(function (fin) {
      if (!current()) return;
      var t = Y.cleanFinal ? Y.cleanFinal(fin) : fin;
      v.ta.value = (base + t).replace(/^，/, '');
      stopMic(v);
      writeDraft(v); autosize(); updateSend();
    }, function (mid) {
      if (!current()) return;
      v.ta.value = (base + mid).replace(/^，/, ''); autosize();
    }, false, {
      onError: function (code) {
        if (!current()) return;
        stopMic(v); var Yh = stt(); toast(Yh && Yh.hint ? Yh.hint(code) : '語音辨識沒有成功');
      }
    });
    if (current()) v.mic = cancel;
    else try { cancel?.(); } catch (e) { /* Already finished */ }
  }

  // ---------- 選項的位置：像乙女遊戲那樣排在臉下面、對話框上面，不擋臉 ----------
  // 下巴在立繪的哪個高度：立繪包每套服裝量好的（manifest 的 outfits[].chin）；沒寫的包當 0.25，一般上傳的立繪當 0.3
  function chinOf(s) {
    var pk = packOf(s.id);
    if (!pk) return 0.3;
    var oid = String(s.pkKey || '').split('/')[0], o = pk.outfits.filter(function (x) { return x.id === oid; })[0];
    return (o && +o.chin) || 0.25;
  }
  // 舞台上看得到的臉（相對舞台的座標）：t 額頭、b 下巴、l／r 左右；Live2D 自己取景，不算
  function faceBox(vr) {
    var v = V, out = null;
    Object.keys(v.sprites).forEach(function (id) {
      var s = v.sprites[id]; if (!s || s.el.classList.contains('gone')) return;
      var r = s.el.getBoundingClientRect(); if (!r.height) return;
      var y = function (k) { return r.top - vr.top + r.height * k; }, x = function (k) { return r.left - vr.left + r.width * k; }, f = null;
      if (s.kind === 'art') { var c = chinOf(s); f = { t: y(Math.max(0, c - 0.2)), b: y(c), l: x(0.24), r: x(0.72) }; }
      else if (s.kind === 'bust') f = { t: y(0.1), b: y(0.72), l: x(0.18), r: x(0.82) };
      else if (s.kind === 'arch' || s.kind === 'card') f = { t: y(0.08), b: y(0.62), l: x(0.1), r: x(0.9) };
      if (!f) return;
      out = out ? { t: Math.min(out.t, f.t), b: Math.max(out.b, f.b), l: Math.min(out.l, f.l), r: Math.max(out.r, f.r) } : f;
    });
    return out;
  }
  // 依序試：臉下面（原本大小）→ 縮小一點 →（橫向）「我自己說」收回同一欄 → 臉上面（肖像窗在中間時）→ 橫向移到人物旁邊 → 實在不行才維持在對話框上面
  function fitChoices() {
    var v = V, c = v && v.q('.vn-choices'); if (!c || c.hidden || !c.firstChild) return;
    var vr = v.el.getBoundingClientRect(), H = vr.height, W0 = vr.width; if (!H || !W0) return;
    var bx = v.q('.vn-box').getBoundingClientRect(), tp = v.q('.vn-top').getBoundingClientRect(), nm = v.nameEl.getBoundingClientRect();
    // 對話框的上緣：名牌掛在框外面（餘溫原本的樣子）時從名牌算
    var bt = Math.min(bx.top, nm.height && nm.top < bx.top ? nm.top : bx.top) - vr.top, floor = (bt > 0 && bt < H ? bt : H * 0.76) - (v.land ? 16 : 14), top0 = Math.max(0, tp.bottom - vr.top) + 10;
    var f = faceBox(vr), ceil = f ? Math.max(top0, f.b + 12) : top0, g = c.querySelector('.ghost');
    var at = function (cls, bottom, side) {
      c.className = 'vn-choices' + cls;
      c.style.left = side ? side.left : ''; c.style.right = side ? side.right : ''; c.style.width = side ? side.width : '';
      c.style.bottom = Math.round(H - bottom) + 'px';
      var r = c.getBoundingClientRect(), gr = g ? g.getBoundingClientRect() : r;
      return { top: Math.min(r.top, gr.top) - vr.top, fit: Math.max(r.right, gr.right) - vr.left <= W0 - 6 && Math.min(r.left, gr.left) - vr.left >= 6 };
    };
    var tries = v.land ? ['', ' tight', ' gin', ' tight gin'] : ['', ' tight'], i, m;
    for (i = 0; i < tries.length; i++) { m = at(tries[i], floor); if (m.fit && m.top >= ceil) return; }
    if (f && f.t - 12 - top0 > 80) for (i = 0; i < 2; i++) { m = at(i ? ' tight' : '', f.t - 12); if (m.fit && m.top >= top0) return; }
    if (v.land && f) {
      var pad = Math.max(16, W0 * 0.03), rw = W0 - pad - (f.r + 16), lw = f.l - 16 - pad, room = Math.max(rw, lw);
      if (room >= 240) {
        var side = { width: Math.round(Math.min(room, 460)) + 'px', left: rw >= lw ? 'auto' : Math.round(pad) + 'px', right: rw >= lw ? Math.round(pad) + 'px' : 'auto' };
        // 旁邊這欄不會碰到臉：可以貼近對話框和上方的按鈕列一點
        var sf = (bt > 0 && bt < H ? bt : H * 0.76) - 8, st = Math.max(0, tp.bottom - vr.top) + 4;
        for (i = 0; i < 2; i++) { m = at(i ? ' side tight' : ' side', sf, side); if (m.top >= st) return; }
      }
    }
    m = at(' tight', floor); if (!m.fit) at(' tight gin', floor);
  }

  // ---------- 選項（按下才請 AI 想；示範模式會說明）。選項出現時，框裡改回 TA 剛說的那一句 ----------
  function hideChoices() {
    var v = V, c = v && v.q('.vn-choices'); if (c) { c.hidden = true; c.innerHTML = ''; }
    if (v && v.el.classList.contains('choosing')) { v.el.classList.remove('choosing'); if (v.mode === 'input') renderInput(); }
  }
  function genChoices() {
    var v = V; if (!v) return;
    var box = v.q('.vn-choices'), seq = v.optSeq = (v.optSeq || 0) + 1;
    box.hidden = false;
    var l = lastNpc(), ctx = v.q('.vn-ctx');
    // 選項出現時，框裡改回 TA 剛說的那一句（名牌也換回 TA）
    if (l) {
      ctx.innerHTML = '<p class="' + (l.kind === 'act' ? 'act' : '') + '">' + esc(plain(l.text)) + '</p>'; v.el.classList.add('choosing'); v.el.classList.remove('recap');
      var nm = v.nameEl; nm.classList.remove('me'); nm.classList.toggle('off', l.kind === 'act'); nm.querySelector('.nm').textContent = v.src.nameOf(l.speaker); paintName(nm, l.kind === 'act' ? null : l.speaker); v.q('.vn-rc').hidden = true;
    }
    box.innerHTML = '<button type="button" class="vn-ch wait" aria-busy="true" disabled>想幾個說法……</button><button type="button" class="vn-ch ghost" data-a="optx">不用了，我自己說</button>';
    fitChoices();
    W.api('/api/providers').then(function (r) {
      if (r && r.active && r.active.provider === 'mock') throw new Error('mock');
      var recent = v.lines.slice(-18).filter(function (x) { return x.kind !== 'narr'; }).map(function (x) { return (x.from === 'me' ? '我' : v.src.nameOf(x.speaker)) + '：' + plain(x.text); }).join('\n');
      var who = v.src.group ? '群組裡的大家' : '「' + v.src.title() + '」';
      return W.api('/api/ai/design', { body: {
        system: '你在幫使用者想聊天時的回覆。根據對話，寫 3 句使用者接下來可能想對' + who + '說的話，方向要不同（例如：溫柔接話、俏皮一點、追問細節）。每句 6 到 30 個字，第一人稱、口語、自然，用台灣繁體中文，不要加引號或編號。保持和原本對話相同的分寸，不要寫露骨或性暗示的內容。只輸出 JSON 陣列，例如 ["……","……","……"]。',
        prompt: recent.slice(-3500) || '（剛開始聊天）', maxTokens: 400, fast: true
      } });
    }).then(function (r) {
      if (V !== v || v.optSeq !== seq) return;
      var t = String((r && r.text) || ''), arr = null;
      try { var m = /\[[\s\S]*\]/.exec(t); arr = m ? JSON.parse(m[0]) : null; } catch (e) { arr = null; }
      if (!Array.isArray(arr)) arr = t.split(/\n+/).map(function (x) { return x.replace(/^[\s\d.、\-*「『"]+|[」』"]+$/g, '').trim(); }).filter(function (x) { return x && x.length <= 60; });
      arr = arr.map(function (x) { return String(x || '').trim(); }).filter(Boolean).slice(0, 3);
      if (!arr.length) { box.innerHTML = '<button type="button" class="vn-ch wait" disabled>這次沒有想出來，再按一次試試</button><button type="button" class="vn-ch ghost" data-a="optx">我自己說</button>'; fitChoices(); return; }
      box.innerHTML = arr.map(function (x, i) { return '<button type="button" class="vn-ch" data-a="pick" data-i="' + i + '">' + esc(x) + '</button>'; }).join('') + '<button type="button" class="vn-ch ghost" data-a="optx">我自己說</button>';
      box.__opts = arr;
      fitChoices();
      var f = box.querySelector('.vn-ch'); if (f && FINE) try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
    }).catch(function (e) {
      if (V !== v || v.optSeq !== seq) return;
      box.innerHTML = '<button type="button" class="vn-ch wait" disabled>' + (e && e.message === 'mock' ? '給選項要用 AI。現在是示範回覆，到「我的 → 連線與服務 → AI 設定」設好就能用' : '沒有想出選項：' + esc((e && e.message) || '連線失敗')) + '</button><button type="button" class="vn-ch ghost" data-a="optx">知道了</button>';
      fitChoices();
    });
  }

  // ---------- 示範模式的小提示 ----------
  function checkMock() {
    var v = V;
    W.api('/api/providers').then(function (r) { if (V !== v) return; v.q('[data-a="mock"]').hidden = !(r && r.active && r.active.provider === 'mock'); }).catch(function () {});
  }

  // ---------- 回顧（讀檔、回想裡的「從這裡重看」） ----------
  function startReview(i) {
    var v = V; if (!v || !v.lines[i]) return;
    stopVoice(v); v.skip = false;
    v.review = true; v.reviewFrom = i;
    show(i, { voice: false });
    paintReview();
  }
  function paintReview() {
    var v = V; if (!v) return;
    var b = v.q('.vn-review');
    b.hidden = !v.review;
    if (v.review) b.querySelector('[data-r="t"]').textContent = '回顧中　第 ' + (v.idx + 1) + ' 句／共 ' + v.lines.length + ' 句';
  }
  function endReview(atEnd) {
    var v = V; if (!v) return;
    v.review = false; paintReview();
    if (!atEnd) { show(v.lines.length - 1, { instant: true, voice: false }); later(300, function () { if (V === v) caughtUp(); }); }
  }

  // ---------- 存檔（書籤）、回檔（回溯） ----------
  function saves() { var s = V ? V.src.settings().vnSaves : null; return Array.isArray(s) ? s.slice() : []; }
  // A bookmark is a pointer into this conversation. A retry only changes
  // settings. Never call send(), rollbackTo(), or any scene generation here.
  const bookmarkDraft = W.draftStore('vn-bookmark', 16384);
  const bookmarkOps = { save:'儲存', copy:'複製', rename:'命名', del:'刪除' };
  function bookmarkScope(v) { return JSON.stringify([v.src.kind, v.conv]); }
  function bookmarkHash(value) {
    const str = JSON.stringify(value);
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
    return h >>> 0;
  }
  function readBookmarkDraft(v) {
    const key = bookmarkScope(v), raw = bookmarkDraft.get(key);
    if (!raw) return null;
    try {
      const {job, hash} = JSON.parse(raw);
      if (job.v === 1 && job.key === key && Object.hasOwn(bookmarkOps,job.op) &&
          typeof job.id === 'string' && job.id && hash === bookmarkHash(job) &&
          (job.op === 'del' ? job.row === null : job.row.id === job.id && job.row.sid && typeof job.row.text === 'string')) {
        return {raw, job};
      }
    } catch (_) {}
    return {raw, job:null};
  }
  function stageBookmark(v, op, row, before) {
    const key = bookmarkScope(v);
    const job = {v:1, key, op, id:(row || before).id, row, base:before ? bookmarkHash(before) : null};
    const raw = JSON.stringify({job, hash:bookmarkHash(job)});
    if (raw.length > 16384) throw new Error('書籤資料太長，請縮短名稱再試');
    bookmarkDraft.set(key, raw);
    bookmarkDraft.flush();
    return {raw, job};
  }
  function clearBookmarkDraft(v, draft) {
    const key = bookmarkScope(v);
    if (bookmarkDraft.get(key) !== draft.raw) return false;
    bookmarkDraft.set(key, '');
    return true;
  }
  function planBookmark(job, list) {
    const index = list.findIndex(x => x.id === job.id);
    const current = list[index] || null;
    const next = list.slice();
    if (JSON.stringify(current) === JSON.stringify(job.row)) return {next, done:true};
    if ((current ? bookmarkHash(current) : null) !== job.base) return {conflict:true};
    if ((job.op === 'del' || job.op === 'rename') && index < 0) return {conflict:true};
    if (job.op === 'del') next.splice(index,1);
    else if (job.op === 'rename') next[index] = job.row;
    else {
      if (index >= 0) next.splice(index,1);
      if (next.length >= 40) return {full:true};
      next.unshift(job.row);
    }
    return {next};
  }
  function bookmarkNotice(v, pending, list) {
    if (v.savingBookmark) return '<p role="status" class="vn-recover">正在儲存劇情書籤…</p>';
    if (!pending) return '';
    const job = pending.job;
    const plan = job && planBookmark(job,list);
    const name = job?.row?.title || job?.row?.text || list.find(x=>x.id === job?.id)?.title || '劇情書籤';
    const note = !job ? '未完成的書籤紀錄已損壞，無法套用。' :
      plan.conflict ? (job.row && list.length < 40 ? '這份書籤已有其他變更。可保留現有版本，或將待存內容另存成副本。' : '這份書籤已有其他變更，請先保留現況，再重新確認。') :
      plan.done ? '目前書籤已符合待存內容，可確認並清除紀錄。' :
      plan.full ? '已達 40 筆上限。請先放棄待存紀錄，再整理書籤。' :
      '上次的書籤操作尚未確認。重試只會更新書籤。';
    const action = !job || plan.full ? '' : plan.conflict ?
      (job.row && list.length < 40 ? '<button type="button" class="vn-btn" data-p="fork">另存副本</button>' : '') :
      '<button type="button" class="vn-btn p" data-p="retry">' + (plan.done ? '確認存檔' : '重試' + bookmarkOps[job.op]) + '</button>';
    return '<section class="vn-recover" role="status"><b>' + (job ? '待' + bookmarkOps[job.op] + ' · ' + esc(name) : '書籤校驗失敗') +
      '</b><p>' + note + '</p>' + action + '<button type="button" class="vn-btn q" data-p="discard">保留現況</button></section>';
  }
  async function writeBookmark(v, op, row, before, pending) {
    if (V !== v || v.savingBookmark || v.src.convId() !== v.conv) return;
    const previous = readBookmarkDraft(v);
    if (pending ? previous?.raw !== pending.raw : previous) {
      toast('有未完成的書籤操作，請先到讀檔確認');
      openSaves();
      return;
    }
    let draft;
    try {
      draft = op === 'retry' ? pending : stageBookmark(v, op, row, before);
    } catch (err) { toast(err.message); return; }
    const list = saves(), plan = planBookmark(draft.job,list);
    if (!plan.next) { openSaves(); return; }
    v.savingBookmark = true;
    const active = () => V === v && v.src.convId() === v.conv;
    const inPanel = () => active() && v.panel?.getAttribute('aria-label') === '讀檔';
    if (inPanel()) openSaves(true);
    else toast('正在儲存劇情書籤…');
    try {
      // A lost reply can leave an already applied edit in the journal. Verify
      // the current list without adding another copy or reordering anything.
      const result = await v.src.saveSettings({vnSaves:plan.next}, list);
      if (JSON.stringify(result?.vnSaves) !== JSON.stringify(plan.next)) throw new Error('unconfirmed');
      clearBookmarkDraft(v,draft);
      if (active()) toast(draft.job.op === 'del' ? '已刪除劇情書籤' : '劇情書籤已儲存');
    } catch (err) {
      if (!active()) return;
      if (err?.status === 409 && Array.isArray(err.data?.vnSaves)) {
        v.src.conv().settings = {...v.src.settings(), vnSaves:err.data.vnSaves};
        toast('書籤已有更新，請在讀檔確認');
      } else toast('儲存未確認，請保留此分頁並到讀檔重試');
    } finally {
      v.savingBookmark = false;
      if (inPanel()) openSaves(true);
    }
  }
  function quickSave() {
    var v = V; if (!v) return;
    var line = v.mode === 'play' ? v.lines[v.idx] : v.lines[v.lines.length - 1];
    if (!line || !line.sid) { toast('這一句還在送出，等一下再存'); return; }
    var list = saves(), prev = list.find(x => !x.copy && x.sid === line.sid && (x.part || 0) === (line.part || 0));
    if (prev) list.splice(list.indexOf(prev), 1);
    if (list.length >= 40) return toast('書籤已滿，請先刪除不需要的書籤');
    const row = { id: prev ? prev.id : 'v' + Date.now().toString(36), title: prev?.title || '', sid: line.sid, part: line.part || 0, at: Date.now(), ts: line.ts, who: line.kind === 'say' || line.kind === 'voice' ? (line.from === 'me' ? v.src.meName() : v.src.nameOf(line.speaker)) : '', sp: line.speaker || '', text: plain(line.text).slice(0, 80), scene: v.sceneKind || (v.pick ? v.pick.kind : ''), emo: line.emo || '' };
    writeBookmark(v,'save',row,prev);
  }
  function rollbackTo(line) {
    var v = V; if (!v || !line) return;
    if (!line.sid) { toast('這一句還在送出，等一下再回檔'); return; }
    // 以訊息為單位：這則訊息（含它拆出來的旁白）之後的訊息都會刪掉
    var i = -1; v.lines.forEach(function (l, j) { if (l.sid === line.sid) i = j; });
    var after = {}; v.lines.slice(i + 1).forEach(function (l) { after[l.id] = 1; });
    var n = Object.keys(after).length;
    if (i < 0 || n <= 0) { toast('這已經是最後一句，沒有可以回檔的'); return; }
    confirmDlg('回檔到這一句？', '這句之後的 ' + n + ' 則訊息會刪掉，' + (v.src.group ? '大家' : 'TA') + ' 也會忘記之後聊過、記下的事。這句和之前的都會留著。', '回檔', function () {
      W.api('/api/messages/' + encodeURIComponent(line.sid) + '/rollback', { body: {} }).then(function (r) {
        return v.src.reload().then(function () {
          if (V !== v) return;
          closePanel();
          v.review = false; paintReview();
          v.lines = buildAll();
          var j = findIdx({ key: line.key, sid: line.sid, id: line.id, part: line.part });
          show(j >= 0 ? j : v.lines.length - 1, { instant: true, voice: false });
          later(350, function () { if (V === v) caughtUp(); });
          var cnt = r && r.removed != null ? (Array.isArray(r.removed) ? r.removed.length : +r.removed || 0) : 0;
          toast('已回檔' + (cnt ? '，移除了 ' + cnt + ' 則' : ''));
        });
      }).catch(function (e) { toast('沒有回檔成功：' + ((e && e.message) || '')); });
    });
  }

  // ---------- 對話框與面板 ----------
  function confirmDlg(title, body, okText, ok) {
    var v = V; if (!v) return;
    var dim = document.createElement('div'); dim.className = 'vn-dim';
    var d = document.createElement('div'); d.className = 'vn-dlg'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', title);
    d.innerHTML = '<h3>' + esc(title) + '</h3><p>' + esc(body) + '</p><div class="row"><button type="button" class="vn-btn q" data-d="no">取消</button><button type="button" class="vn-btn warn" data-d="ok">' + esc(okText) + '</button></div>';
    var shut = function () { dim.remove(); d.remove(); v.dlg = null; };
    v.dlg = shut;
    dim.addEventListener('click', function (e) { e.stopPropagation(); shut(); });
    d.addEventListener('click', function (e) { e.stopPropagation(); var b = e.target.closest('[data-d]'); if (!b) return; shut(); if (b.getAttribute('data-d') === 'ok') ok(); });
    v.el.appendChild(dim); v.el.appendChild(d);
    setTimeout(function () { var b = d.querySelector('[data-d="no"]'); if (b) b.focus(); }, 40);
  }
  function openPanel(title, en, body, onClick, keepScroll) {
    var v = V; if (!v) return null;
    var oldTop = keepScroll && v.panel ? v.panel.querySelector('.vn-pb').scrollTop : 0;
    closePanel(true); closePop();
    stopAutoSkip();
    var el = document.createElement('div'); el.className = 'vn-panel'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', title);
    if (keepScroll) el.style.animation = 'none';
    el.innerHTML = '<div class="vn-ph"><h2>' + esc(title) + (en ? '<small>' + esc(en) + '</small>' : '') + '</h2><button type="button" class="vn-ib" data-p="close" aria-label="關閉' + esc(title) + '">' + icon(IC.close) + '</button></div><div class="vn-pb"><div class="vn-wrap">' + body + '</div></div>';
    el.addEventListener('click', function (e) {
      e.stopPropagation();
      var b = e.target.closest('[data-p]'); if (!b) return;
      if (b.getAttribute('data-p') === 'close') { closePanel(); return; }
      onClick(b.getAttribute('data-p'), b, e);
    });
    v.el.appendChild(el); v.panel = el; v.el.classList.add('paneled');
    if (oldTop) el.querySelector('.vn-pb').scrollTop = oldTop;
    setTimeout(function () { var c = el.querySelector('[data-p="close"]'); if (c && FINE && V === v && v.panel === el && !el.contains(document.activeElement) && !document.querySelector(".warmth-context[open]")) c.focus(); }, 40);
    return el;
  }
  function closePanel(instant) {
    var v = V; if (!v || !v.panel) return;
    var el = v.panel; v.panel = null;
    cancelLogRead(v);
    v.el.classList.remove('paneled');
    if (instant || REDUCE) { el.remove(); return; }
    el.classList.add('out'); setTimeout(function () { el.remove(); }, 220);
  }
  function stopAutoSkip() { var v = V; if (!v) return; v.auto = false; v.skip = false; clearTimeout(v.autoT); paintMenu(); }

  // 回想
  function lineLi(l, i, cur) {
    var v = V, me = l.from === 'me', plate = l.kind === 'say' || l.kind === 'voice', sys = !plate && l.from !== 'npc' && l.from !== 'me';
    var who = plate ? (me ? v.src.meName() : v.src.nameOf(l.speaker)) : '';
    var cls = sys || l.kind === 'narr' || l.kind === 'pic' || l.kind === 'stk' || l.kind === 'money' ? 'sys' : l.kind === 'act' ? 'act' : me ? 'me' : 'npc';
    return (l.tc ? '<li class="tc"><span>' + esc(l.tc) + '</span></li>' : '') + '<li class="' + cls + (cur ? ' cur' : '') + '" data-i="' + i + '">' +
      (who ? '<span class="who"' + (me ? '' : ncStyle(l.speaker)) + '>' + esc(who) + '<time>' + hm(l.ts) + '</time></span>' : '') +
      '<p>' + fmt(l.text, false) + '</p>' +
      (i >= 0 && cls !== 'sys' ? '<span class="acts"><button type="button" class="vn-ib" data-p="li" data-i="' + i + '" aria-label="這一句的動作：重看、朗讀、回檔">' + icon(IC.dots) + '</button></span>' : '') + '</li>';
  }
  function openLog() {
    var v = V; if (!v) return;
    var older = v.older || [];
    var html = '<button type="button" class="vn-older" data-p="older">載入更早的對話</button><ul class="vn-log">' +
      older.map(function (l) { return lineLi(l, -1, false); }).join('') +
      v.lines.map(function (l, i) { return lineLi(l, i, i === v.idx && v.mode === 'play'); }).join('') + '</ul>' +
      (v.lines.length || older.length ? '' : '<p class="vn-empty">還沒有對話。回到故事裡，在對話框打下第一句吧。</p>');
    var el = openPanel('回想', 'Backlog', html, function (k, b) {
      if (k === 'older') loadOlder(b);
      else if (k === 'li') lineActs(+b.getAttribute('data-i'));
    });
    var pb = el.querySelector('.vn-pb'); pb.scrollTop = pb.scrollHeight;
  }
  // Only the panel that started a read may change the backlog. The API can
  // already be resolving locally when the user closes or replaces it.
  function cancelLogRead(v) {
    var request = v.logRequest; v.logRequest = null;
    if (request) request.abort();
  }
  async function loadOlder(btn) {
    var v = V, panel = v && v.panel;
    if (!panel || !panel.contains(btn) || btn.disabled || v.logRequest || !v.conv || v.src.convId() !== v.conv) return;
    var request = v.logRequest = new AbortController();
    var current = function () { return V === v && v.panel === panel && v.logRequest === request && v.src.convId() === v.conv; };
    btn.textContent = '載入中…'; btn.disabled = true;
    try {
      var saved = function (l) { return !!l.sid; };
      var first = (v.older || []).find(saved) || v.lines.find(saved);
      var base = '/api/conversations/' + encodeURIComponent(v.conv) + '/messages?limit=50&view=story';
      var split = prefs().split, got = [], seen = new Set(), visited = new Set();
      for (var l of v.older || []) if (l.sid) seen.add(l.sid);
      for (var l of v.lines) if (l.sid) seen.add(l.sid);
      // Split dialogue can contain several distinct lines with the same
      // server ID. Deduplicate raw messages, never the lines of a message.
      do {
        if (first && visited.has(first.sid)) throw new Error('回想讀取位置未前進');
        if (first) visited.add(first.sid);
        var url = base + (first ? '&before=' + encodeURIComponent(first.ts) + '&beforeId=' + encodeURIComponent(first.sid) : '');
        var rows = await W.api(url, { signal: request.signal });
        if (!current()) return;
        if (!Array.isArray(rows)) throw new Error('回想資料格式錯誤');
        for (var row of rows) {
          if (!row || !row.id || seen.has(row.id) || (first && row.createdAt > first.ts)) continue;
          var m = fromRaw(row);
          if (!m) continue;
          seen.add(row.id);
          for (var line of linesOf(m, v.src.nameOf, 'normal', split)) got.push(line);
        }
        if (got.length || rows.length < 50) break;
        if (!rows[0]?.id || !Number.isFinite(rows[0].createdAt)) throw new Error('回想缺少讀取位置');
        first = { ts: rows[0].createdAt, sid: rows[0].id };
        if (visited.size % 4 === 3) await new Promise(function (done) { setTimeout(done, 0); });
      } while (current());
      if (!current()) return;
      if (got.length) {
        var ul = panel.querySelector('.vn-log'), pb = panel.querySelector('.vn-pb'), at = pb.scrollTop;
        // A different amount of text can reflow elsewhere in the log. Measure
        // the existing line in scroll coordinates, independent of page zoom.
        var anchor = ul.firstElementChild, top = anchor?.offsetTop;
        ul.insertAdjacentHTML('afterbegin', got.map(function (l) { return lineLi(l, -1, false); }).join(''));
        v.older = got.concat(v.older || []);
        panel.querySelector('.vn-empty')?.remove();
        if (anchor) pb.scrollTop = at + anchor.offsetTop - top;
      }
      btn.disabled = rows.length < 50 || !got.length;
      btn.textContent = btn.disabled ? '沒有更早的對話了' : '載入更早的對話';
    } catch (err) {
      if (current()) { btn.disabled = false; btn.textContent = '沒有載入成功，再試一次'; }
    } finally {
      if (v.logRequest === request) v.logRequest = null;
    }
  }
  function lineActs(i) {
    var v = V, l = v.lines[i]; if (!l) return;
    var acts = [['again', '從這一句開始重看']];
    if (l.from === 'npc' && (l.kind === 'say' || l.kind === 'voice')) acts.push(['read', '朗讀這一句']);
    var lastI = -1; v.lines.forEach(function (x, j) { if (x.sid && x.sid === l.sid) lastI = j; });
    if (l.sid && lastI < v.lines.length - 1) acts.push(['back', '回檔到這一句']);
    popMenu(acts, function (k) {
      if (k === 'again') { closePanel(); startReview(i); }
      else if (k === 'read') { unlockAudio(); speak(l); }
      else if (k === 'back') rollbackTo(l);
    }, true);
  }

  // 讀檔：存檔格（場景縮圖＋肖像字＋日期＋那一句）
  function saveIdx(s) { var v = V, i = -1, any = -1; v.lines.forEach(function (l, j) { if (l.sid === s.sid) { if (any < 0) any = j; if ((l.part || 0) === (s.part || 0)) i = j; } }); return i >= 0 ? i : any; }
  import('./context-menu.js').then(({registerMenu}) => {
    registerMenu('.vn-save[data-bookmark]', node => {
      const v = V, panel = v?.panel;
      if (!panel?.contains(node)) return [];
      const list = saves(), s = list.find(x => x.id === node.dataset.bookmark);
      if (!s) return [];
      const valid = () => V === v && v.panel === panel && node.isConnected && !v.savingBookmark;
      return [
        {label:'讀取',icon:'▷',disabled:saveIdx(s)<0 ? '請先在回想載入這段對話' : '',run:()=>{
          if (valid()) node.querySelector('[data-p="go"]').click();
        }},
        ...(window.WarmthFavorites && s.sid ? [window.WarmthFavorites.archiveAction({
          kind:'scene',resourceId:s.id,conversationId:v.src.convId(),messageId:s.sid,part:s.part,
          charName:s.title || '視覺小說',text:s.text || '劇情書籤',at:s.ts || s.at
        },msg=>toast(msg),valid)] : []),
        {label:'複製',icon:'⧉',disabled:list.length>=40 ? '書籤已滿' : '',run:()=>{
          const title = (s.title || '書籤') + '（副本）';
          if (valid()) return writeBookmark(v,'copy',{...s,id:'v'+crypto.randomUUID(),copy:true,title,at:Date.now()});
        }},
        {label:'命名',icon:'✎',run:()=>{
          if (!valid()) return;
          const name = window.prompt('書籤名稱（最多 40 字）',s.title || '');
          if (name === null) return;
          const title = name.trim();
          if (!title || Array.from(title).length>40) return toast('請輸入 1 至 40 字');
          return writeBookmark(v,'rename',{...s,title},s);
        }},
        {label:'匯出書籤',icon:'↓',run:()=>{
          if (!valid()) return;
          const bookmark = {};
          for (const k of ['id','title','sid','part','at','ts','who','sp','text','scene','emo']) bookmark[k]=s[k];
          const data = {format:'warmth-vn-bookmark-1',conversationId:v.src.convId(),bookmark};
          const a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
          a.download = 'warmth-bookmark-'+s.at+'.json';
          a.click();
          setTimeout(()=>URL.revokeObjectURL(a.href),30000);
        }}
      ];
    });
  });
  function openSaves(keep) {
    var v = V; if (!v) return;
    var list = saves(), pal = v.pal, A = v.A;
    const pending = readBookmarkDraft(v);
    var html = bookmarkNotice(v,pending,list) +
      '<button type="button" class="vn-btn p wide" data-p="savenow"' + (v.savingBookmark || pending ? ' disabled' : '') + '>存下目前這一句</button>' +
      (list.length ? list.map(function (s) {
        var ch = s.sp ? v.src.char(s.sp) : v.src.chars()[0], g = ch ? ((badgeCache[avatarKind(ch).url] || {}).glyph || Array.from(ch.name || '').slice(-1)[0] || '') : '';
        var th = A.thumb(s.scene && A.kinds.indexOf(s.scene) >= 0 ? s.scene : 'night', pal);
        return '<div class="vn-save" tabindex="0" data-bookmark="' + esc(s.id) + '"><span class="th" aria-hidden="true" style="background-image:' + esc(th) + '"><b>' + esc(g) + '</b></span><div class="sv"><span class="when"><b>' + esc(s.title || s.who || '旁白') + '</b>' + md(s.ts || s.at) + '　' + hm(s.ts || s.at) + '</span><p>' + esc(s.text || '') + '</p>' +
          '<div class="row"><button type="button" class="vn-btn" data-p="go" data-id="' + esc(s.id) + '">從這裡重看</button><button type="button" class="vn-btn warn" data-p="rb" data-id="' + esc(s.id) + '">回檔到這裡</button><button type="button" class="vn-btn q" data-p="del" data-id="' + esc(s.id) + '">刪除書籤</button></div></div></div>';
      }).join('') : '<p class="vn-empty">還沒有存檔。看到想留下的一句，按框裡的「存檔」，之後就能從這裡回來重看。</p>');
    openPanel('讀檔', 'Bookmarks', html, function (k, b) {
      var id = b.getAttribute('data-id'), s = saves().filter(function (x) { return x.id === id; })[0];
      if (k === 'savenow') { quickSave(); return; }
      if (pending && !v.savingBookmark) {
        if (k === 'discard') {
          if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '再按一次放棄待存紀錄'; return; }
          clearBookmarkDraft(v,pending);
          openSaves(true);
          return;
        }
        if (k === 'retry' && pending.job) return writeBookmark(v,'retry',null,null,pending);
        if (k === 'fork' && pending.job?.row && list.length < 40) {
          const row = {...pending.job.row, id:'v'+crypto.randomUUID(), copy:true, at:Date.now()};
          return writeBookmark(v,'copy',row,null,pending);
        }
      }
      if (!s) return;
      var i = saveIdx(s);
      if (k === 'go') { if (i < 0) { toast('這段比較早，到「回想」往上載入就能看到'); return; } closePanel(); startReview(i); }
      else if (k === 'rb') { if (i < 0) { toast('這段比較早，回想裡找得到的那幾句才能回檔'); return; } rollbackTo(v.lines[i]); }
      else if (k === 'del') {
        if (b.getAttribute('data-sure') !== '1') { b.setAttribute('data-sure', '1'); b.textContent = '再按一次刪除'; return; }
        writeBookmark(v,'del',null,s);
      }
    }, keep);
  }

  // 設置
  function seg(name, items, cur) { return '<div class="vn-seg" role="group">' + items.map(function (x) { return '<button type="button" data-p="seg" data-k="' + name + '" data-v="' + x[0] + '" aria-pressed="' + (x[0] === cur) + '">' + esc(x[1]) + '</button>'; }).join('') + '</div>'; }
  function sw(key, title, sub, on) { return '<div class="vn-row" data-p="sw" data-k="' + key + '" role="switch" aria-checked="' + on + '" tabindex="0"><span class="t">' + esc(title) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span><span class="vn-sw" aria-checked="' + on + '"></span></div>'; }
  function openSettings() {
    var v = V; if (!v) return;
    var p = prefs(), wideOK = !!winEl() && !!(winEl().parentElement && winEl().parentElement.classList.contains('wos-tab'));
    var skCur = skinId() || 'none', skOpts = [['none', '餘溫']].concat(SK_LIST.map(function (k) { return [k.id, k.name]; }));
    if (skCur !== 'none' && !skOpts.some(function (o) { return o[0] === skCur; })) skOpts.push([skCur, '這台裝置沒有的介面包']);
    var curBg = SK && SK.scenes.length ? (skinScene(v) || {}) : null;
    var html = '<div class="vn-sec">介面風格<em>空盒子是內建的；自己匯入的介面包只存在這台裝置，不會上傳</em></div>' + seg('skin', skOpts, skCur) +
      '<div class="vn-pk-act"><button type="button" class="vn-btn q" data-p="skimp">匯入介面／背景包（zip）</button>' + (SK && /^u:/.test(SK.id) ? '<button type="button" class="vn-btn q" data-p="skdel">刪除這個介面包</button>' : '') + '</div>' +
      (curBg ? '<div class="vn-sec">背景<em>' + (p.bg[v.conv] ? '這段聊天固定用這張' : '依每一句說出的時段換') + '</em></div><button type="button" class="vn-btn wide vn-bgnow" data-p="bgpick"><span class="th" style="background-image:url(&quot;' + esc(curBg.url || '') + '&quot;)"></span><span>' + esc(curBg.name || '') + '・換背景</span></button>' : '') +
      '<div class="vn-sec">文字速度</div>' + seg('speed', [['slow', '慢'], ['mid', '適中'], ['fast', '快'], ['now', '立即']], p.speed) +
      '<div class="vn-sec">自動播放時停留<em>依每句的字數停留，這是整體的快慢</em></div>' + seg('dwell', [['short', '短'], ['mid', '適中'], ['long', '長']], p.dwell) +
      '<div class="vn-sec">對話框濃淡</div>' + seg('box', [['light', '淡'], ['mid', '適中'], ['dense', '濃']], p.box) +
      (curBg ? '' : '<div class="vn-sec">場景<em>聊天背景是照片時用那張照片；不是的話用這裡的場景。「依時段」會照每一句說出的時間換</em></div>' + seg('scene', [['auto', '依時段'], ['night', '夜'], ['dusk', '黃昏'], ['day', '窗邊'], ['dawn', '清晨']], p.scene)) +
      '<div class="vn-sec">環境音<em>風雪、雨、海浪、室內的聲音，跟著場景換；角色說話時會自動放低</em></div>' + seg('amb', [['off', '關'], ['low', '小聲'], ['mid', '適中']], p.amb) +
      '<div class="vn-sec">敘事</div>' +
      sw('split', '動作顯示為旁白', 'TA 訊息開頭或結尾的（動作）另外成一頁，不掛名牌', p.split) +
      sw('raw', '保留立繪原色', '關掉時，上傳的立繪會壓進場景的色調，和背景融在一起', p.raw) +
      (!v.src.group && v.src.chars().some(l2dStageOf) ? sw('l2d', '會動的形象', '有 Live2D 模型的角色會呼吸、說話時嘴巴跟著動、表情跟著台詞換；點她、摸她的頭有反應', p.l2d) : '') +
      '<div class="vn-sec">聲音與模式</div>' +
      sw('voice', '角色語音', 'TA 的台詞用 TA 自己的聲音念出來。右上角的喇叭也能開關', voiceOn()) +
      (v.src.chars().some(function (c) { return !!packOf(c.id); }) ? sw('lips', '立繪跟著語音動嘴', '只在念出聲音時，嘴巴照聲音大小開合；沒有聲音時立繪只換表情，嘴不動', p.lips) : '') +
      sw('here', '這段聊天用視覺小說模式', '關掉就回到一般聊天，下次打開也是一般聊天', true) +
      sw('def', '其他聊天也預設用視覺小說模式', '沒有自己設定過的聊天室，打開就是這個模式', p.def) +
      (wideOK ? sw('wide', '平板上用滿整個畫面', '舞台超出手機外框，場景和人物鋪滿整個平板', p.wide) : '') +
      '<div class="vn-sec">角色形象</div><button type="button" class="vn-btn wide" data-p="cast">形象、鏡頭與立繪</button>' +
      '<button type="button" class="vn-btn q wide" data-p="exit">回到一般聊天</button>';
    openPanel('設置', 'Settings', html, function (k, b) {
      if (k === 'seg' && b.getAttribute('data-k') === 'skin') { useSkin(b.getAttribute('data-v')); return; }
      if (k === 'skimp') { skinImport(); return; }
      if (k === 'skdel') { skinDelete(); return; }
      if (k === 'bgpick') { openBgs(); return; }
      if (k === 'seg') {
        var key = b.getAttribute('data-k'), val = b.getAttribute('data-v');
        setPrefs(function (x) { x[key] = val; });
        Array.prototype.forEach.call(b.parentNode.children, function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        if (key === 'box' || key === 'scene') { v.sceneTs = 0; look(); }
        if (key === 'amb') { if (val !== 'off') { if (v.amb) { v.amb.set(v.pick.sound, AMB[val]); v.amb.unlock(); } } else if (v.amb) v.amb.set(v.pick.sound, 0); }
      } else if (k === 'sw') {
        var on = b.getAttribute('aria-checked') !== 'true', key2 = b.getAttribute('data-k');
        var paint = function (x) { b.setAttribute('aria-checked', String(x)); b.querySelector('.vn-sw').setAttribute('aria-checked', String(x)); };
        paint(on);
        if (key2 === 'voice') setVoice(on);
        else if (key2 === 'here') { if (!on) { setPrefs(function (x) { x.on[v.conv] = false; }); closePanel(true); close(); } }
        else if (key2 === 'def') setPrefs(function (x) { x.def = on; });
        else if (key2 === 'split') { setPrefs(function (x) { x.split = on; }); v.split = on; relines(); }
        else if (key2 === 'raw') { setPrefs(function (x) { x.raw = on; }); rebuildCast(); }
        else if (key2 === 'lips') { setPrefs(function (x) { x.lips = on; }); if (!on) pkHush(v); }
        else if (key2 === 'l2d') { setPrefs(function (x) { x.l2d = on; }); (on ? loadL2D() : Promise.resolve()).then(function () { if (V === v) { rebuildCast(); showCurrent(true); } }); }
        else if (key2 === 'wide') { setPrefs(function (x) { x.wide = on; }); var veil = v.el.querySelector('.vn-veil'); veil.classList.add('on'); setTimeout(function () { setWide(on && canWide(), function () { layout(); look(); rebuildCast(); showCurrent(true); veil.classList.remove('on'); }); }, 300); }
      } else if (k === 'cast') openCast();
      else if (k === 'exit') { closePanel(true); exitMode(); }
    });
  }
  // ---------- 介面包：切換、匯入、刪除、選背景 ----------
  function useSkin(id, then) {
    var v = V; if (!v) return;
    setPrefs(function (x) { x.skin = id || ''; });
    var veil = v.el.querySelector('.vn-veil'); veil.classList.add('on');
    skinPrep().then(function () {
      setTimeout(function () {
        if (V !== v) return;
        applySkin(v); layout(); look(); rebuildCast(); showCurrent(true); paintMenu();
        veil.classList.remove('on');
        if (then) then(); else openSettings();
      }, 260);
    });
  }
  function skinImport() {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.zip,application/zip'; inp.style.display = 'none';
    document.body.appendChild(inp);
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0]; inp.remove(); if (!f) return;
      toast('匯入中……圖比較多，要等一下');
      loadSkinJs().then(function (S) { if (!S) throw new Error('載不到介面包工具'); return S.importZip(f); })
        .then(function (sid) { useSkin(sid, function () { toast('匯入好了，只存在這台裝置'); openSettings(); }); })
        .catch(function (er) { toast('沒有匯入成功：' + ((er && er.message) || '')); });
    });
    inp.click();
  }
  function skinDelete() {
    var v = V, id = prefs().skin; if (!v || !/^u:/.test(id || '')) return;
    confirmDlg('刪除「' + (SK ? SK.name : '這個介面包') + '」？', '只刪這台裝置裡的。刪了要重新匯入 zip 才會回來。', '刪除', function () {
      loadSkinJs().then(function (S) { return S && S.remove(id); }).then(function () { useSkin('', function () { toast('刪掉了'); openSettings(); }); });
    });
  }
  function openBgs() {
    var v = V; if (!v || !SK) return;
    var fixed = prefs().bg[v.conv] || '', groups = (SK.groups || []).concat([{ id: '', name: '其他' }]);
    var cell = function (x) { return '<button type="button" class="vn-bg-cell" data-p="bg" data-v="' + esc(x.id) + '" aria-pressed="' + (x.id === fixed) + '"><img alt="" loading="lazy" decoding="async" src="' + esc(x.url) + '"><span>' + esc(x.name) + '</span></button>'; };
    var html = '<button type="button" class="vn-btn ' + (fixed ? 'q ' : '') + 'wide" data-p="bg" data-v="">依時段自動換' + (fixed ? '' : '（目前）') + '</button>' + groups.map(function (g) {
      var xs = SK.scenes.filter(function (x) { return (x.group || '') === g.id; }); if (!xs.length) return '';
      return '<h3 class="vn-pk-h">' + esc(g.name) + '</h3><div class="vn-bg-grid">' + xs.map(cell).join('') + '</div>';
    }).join('');
    openPanel('背景', SK.name, html, function (k, b) {
      if (k !== 'bg') return;
      var val = b.getAttribute('data-v');
      setPrefs(function (x) { if (val) x.bg[v.conv] = val; else delete x.bg[v.conv]; });
      v.sceneTs = 0; paintScene(true);
      closePanel();
      toast(val ? '這段聊天就用這張背景' : '改回依時段換');
    });
  }
  // 台詞的切法換了：重新換算，停在同一則訊息
  function relines() {
    var v = V; if (!v) return;
    var cur = v.lines[v.idx];
    v.lineMemo = typeof WeakMap === 'function' ? new WeakMap() : null;
    v.lines = buildAll();
    if (v.mode === 'play' && cur) { var j = findIdx({ key: cur.key, sid: cur.sid, id: cur.id, part: 0 }); if (j >= 0) show(j, { instant: true, voice: false }); }
  }

  // 立繪管理：每位角色六種表情，各一張；沒有的表情用「平常」那張。可以一次選好幾張（依檔名對應），可以調位置與大小
  var FILE_EMO = [['normal', /normal|default|neutral|平常|預設|一般|普通/i], ['happy', /happy|smile|joy|開心|笑|高興/i], ['shy', /shy|blush|害羞|臉紅/i], ['sad', /sad|cry|tear|難過|哭|傷心/i], ['angry', /angry|mad|生氣|怒/i], ['surprised', /surpris|shock|驚訝|吃驚|驚/i]];
  function castHtml(ch) {
    var v = V, art = artOf(ch.id), has = hasArt(ch.id), ps = artPos(ch.id), th = v.A.thumb(v.sceneKind || 'night', v.pal);
    var pv = art.normal || EMO_ZH.map(function (e) { return art[e[0]]; }).filter(Boolean)[0];
    var k = kindOf(ch), st = k === 'wl2d' ? wlStage(ch) : k === 'l2d' ? ywStage(ch) : null;
    if (st && st.poster) pv = /^(https?:|data:|\/)/.test(st.poster) ? absURL(st.poster) : wlBase() + st.poster;
    else if (k === 'bust') pv = avatarKind(ch).url;
    var pkb = packHtml(ch), pko = packOf(ch.id);
    if (pko) { var fk = pko.sets && artOf(ch.id).fix && pko.urls[artOf(ch.id).fix] ? artOf(ch.id).fix : (pko.sets[(pko.outfits[0] || {}).id] && pko.sets[pko.outfits[0].id].normal ? pko.sets[pko.outfits[0].id].normal.idle[0] : Object.keys(pko.urls)[0]); pv = pko.urls[fk]; }
    if (pko) return '<div class="vn-cast-who">' + esc(ch.name) + '</div>' + frameHtml(ch, k) + pkb +
      '<div class="vn-cast-row"><div class="vn-pv" style="background-image:' + esc(th) + '" aria-hidden="true"><img alt="" src="' + esc(pv || '') + '" style="height:' + Math.round(ps.s * 92) + '%;bottom:' + (-ps.y - 2) + '%"></div>' +
      '<p class="vn-note vn-pk-note">立繪包會依台詞的情緒自動換表情，說話時換成張嘴的版本。想用自己上傳的單張立繪，把上面改成「不用」。</p></div>';
    return '<div class="vn-cast-who">' + esc(ch.name) + '</div>' + frameHtml(ch, k) + pkb +
      '<div class="vn-cast-row"><div class="vn-pv" style="background-image:' + esc(th) + '" aria-hidden="true">' + (pv ? '<img alt="" data-u="' + esc(pv) + '" style="height:' + Math.round(ps.s * 92) + '%;bottom:' + (-ps.y - 2) + '%">' : '<span class="g">' + esc(((badgeCache[avatarKind(ch).url] || {}).glyph) || Array.from(ch.name || '').slice(-1)[0] || '') + '</span>') + '</div>' +
      '<div class="vn-tiles">' + EMO_ZH.map(function (e) {
        var u = art[e[0]];
        return '<button type="button" class="vn-tile' + (u ? ' has' : '') + '" data-p="tile" data-c="' + esc(ch.id) + '" data-e="' + e[0] + '" aria-label="' + esc(ch.name + ' ' + e[1] + '的立繪' + (u ? '，點一下更換或移除' : '，點一下上傳')) + '">' +
          (u ? '<img alt="" data-u="' + esc(u) + '">' : icon(IC.plus, 'plus')) + '<span>' + e[1] + '</span></button>';
      }).join('') + '</div></div>' +
      '<button type="button" class="vn-btn q wide" data-p="multi" data-c="' + esc(ch.id) + '">一次選好幾張（依檔名對應表情）</button>' +
      '';
  }
  // 劇情立繪包：不用／內建／本機匯入（＋匯入 zip、刪除）；綁了包再選服裝、姿勢、正面哪一套、特殊
  function packHtml(ch) {
    var P = window.YWVNPack; if (!P) return '';
    var art = artOf(ch.id), cur = art.pack || '', pk = packOf(ch.id), id = esc(ch.id), nm = esc(ch.name);
    var seg = function (f, items, val, label) {
      return '<div class="vn-frm-l">' + label + '</div><div class="vn-seg vn-pk-seg" role="group" aria-label="' + nm + ' ' + label + '">' + items.map(function (x) {
        return '<button type="button" data-p="pkseg" data-f="' + f + '" data-c="' + id + '" data-v="' + esc(x[0]) + '" aria-pressed="' + (x[0] === val) + '">' + esc(x[1]) + '</button>';
      }).join('') + '</div>';
    };
    var opts = [['', '不用']].concat(P.builtins().map(function (b) { return [b.id, b.name]; })).concat(PK_LOCAL.map(function (b) { return [b.id, b.name + '（本機）']; }));
    if (cur && !opts.some(function (o) { return o[0] === cur; })) opts.push([cur, /^u:/.test(cur) ? '這台裝置沒有的匯入包' : cur]);
    var h = '<div class="vn-frm vn-pk">' + seg('pack', opts, cur, '劇情立繪');
    if (art.packAuto && cur) h += '<p class="vn-note">已依角色名字／人設自動套用「' + esc(pk ? pk.name : cur) + '」，不想用可以改成「不用」。</p>';
    h += '<div class="vn-pk-act"><button type="button" class="vn-btn q" data-p="pkimp" data-c="' + id + '">匯入我的立繪包（zip）</button>' +
      (/^u:/.test(cur) ? '<button type="button" class="vn-btn q" data-p="pkdel" data-c="' + id + '" data-v="' + esc(cur) + '">刪除這個匯入包</button>' : '') + '</div>';
    if (pk) {
      var cos = (pk.costumes || []).filter(function (c) { return pk.outfits.some(function (o) { return !o.special && (o.costume || 'uniform') === c.id; }); });
      if (cos.length > 1) h += seg('costume', cos.map(function (c) { return [c.id, c.name]; }), art.costume || 'uniform', '服裝');
      var ccos = art.costume || 'uniform', fr = pk.outfits.filter(function (o) { return !o.special && (o.costume || 'uniform') === ccos && o.pose !== 'side'; });
      if (pk.outfits.some(function (o) { return o.pose === 'side' && (o.costume || 'uniform') === ccos; })) h += seg('pose', [['auto', '自動'], ['front', '正面'], ['side', '側身']], art.pose || 'auto', '姿勢');
      if (fr.length > 1) h += seg('front', [['', '輪流']].concat(fr.map(function (o, i) { return [o.id, '正面 ' + (i + 1)]; })), art.front || '', '正面');
      var sp = P.specials(pk);
      if (sp.length) h += '<div class="vn-frm-l">特殊</div><select class="vn-pk-sel" data-pkfix="' + id + '" aria-label="' + nm + ' 特殊立繪（固定不換）"><option value="">不用（跟著情緒換）</option>' +
        sp.map(function (x) { return '<option value="' + esc(x.id) + '"' + (art.fix === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select>';
      h += '<button type="button" class="vn-btn q wide" data-p="pkall" data-c="' + id + '">預覽全部表情（' + pk.files.length + ' 張）</button>';
    }
    return h + '</div>';
  }
  // 全部表情：依服裝、分類排好，中文名稱；點一張就固定成那張（再點「跟著情緒」取消）
  function packAll(ch) {
    var pk = packOf(ch.id); if (!pk) return;
    var cats = pk.cats || [], art = artOf(ch.id);
    var html = '<button type="button" class="vn-btn q wide" data-p="pkpin" data-c="' + esc(ch.id) + '" data-v="">跟著情緒自動換' + (art.fix ? '' : '（目前）') + '</button>' + pk.outfits.map(function (o) {
      var fs = pk.files.filter(function (f) { return f.outfit === o.id; }); if (!fs.length) return '';
      return '<h3 class="vn-pk-h">' + esc(o.name) + '</h3>' + cats.map(function (c) {
        var xs = fs.filter(function (f) { return f.category === c[0]; }); if (!xs.length) return '';
        return '<div class="vn-frm-l">' + esc(c[1]) + '</div><div class="vn-pk-grid">' + xs.map(function (f) {
          var key = o.id + '/' + f.key;
          return '<button type="button" class="vn-pk-cell" data-p="pkpin" data-c="' + esc(ch.id) + '" data-v="' + esc(key) + '" aria-pressed="' + (art.fix === key) + '"><img alt="" loading="lazy" src="' + esc(pk.urls[key]) + '"><span>' + esc(f.name) + '</span></button>';
        }).join('') + '</div>';
      }).join('');
    }).join('');
    openPanel('全部表情', pk.name, html, function (k, b) {
      if (k !== 'pkpin') return;
      var val = b.getAttribute('data-v');
      saveArt(ch, function (a) { if (val) a.fix = val; else delete a.fix; }, null, true).then(function () { if (V && V.sprites[ch.id]) { V.sprites[ch.id].pkPick = null; setEmo(V.sprites[ch.id], V.sprites[ch.id].emo, true); } toast(val ? '固定成這張了' : '改回跟著情緒換'); openCast(); });
    });
  }
  function packImport(ch) {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.zip,application/zip'; inp.style.display = 'none';
    document.body.appendChild(inp);
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0]; inp.remove(); if (!f) return;
      toast('匯入中……');
      loadPackJs().then(function (P) { if (!P) throw new Error('載不到立繪包工具'); return P.importZip(f); }).then(function (pid) {
        return packLoad(pid).then(function () { return refreshLocal(); }).then(function () { return saveArt(ch, function (a) { a.pack = pid; delete a.packAuto; delete a.fix; }, null, true); });
      }).then(function () { toast('匯入好了，只存在這台裝置'); afterPack(ch); }).catch(function (er) { toast('沒有匯入成功：' + ((er && er.message) || '')); });
    });
    inp.click();
  }
  function refreshLocal() { return loadPackJs().then(function (P) { return P ? P.listLocal() : []; }).then(function (l) { PK_LOCAL = l || []; }); }
  function afterPack(ch) { if (!V) return; if (V.sprites[ch.id]) { makeSprite(ch.id); place(); } else rebuildCast(); openCast(); }
  // 呈現方式、鏡頭（全身／半身／特寫）、遠近、高低、大小；改了舞台上馬上看得到
  function frameHtml(ch, k) {
    var ps = artPos(ch.id), id = esc(ch.id), nm = esc(ch.name), ms = modesOf(ch), h = '<div class="vn-frm">';
    var fseg = function (f, items, cur, label) {
      return '<div class="vn-frm-l">' + label + '</div><div class="vn-seg" role="group" aria-label="' + nm + ' ' + label + '">' + items.map(function (x) {
        return '<button type="button" data-p="fseg" data-f="' + f + '" data-c="' + id + '" data-v="' + x[0] + '" aria-pressed="' + (x[0] === cur) + '">' + esc(x[1]) + '</button>';
      }).join('') + '</div>';
    };
    if (ms.length > 1) h += fseg('m', ms, modeKey(k), '呈現');
    var vs = k === 'l2d' || k === 'wl2d' || k === 'art' ? [['full', '全身'], ['half', '半身'], ['head', '特寫']] : k === 'bust' ? [['half', '半身'], ['head', '特寫']] : null;
    if (vs) h += fseg('v', vs, viewOf(ch.id, k), '鏡頭');
    if (k === 'l2d') {
      var sp = V && V.sprites[ch.id], pf = sp && sp.l2d && sp.l2d.profile;
      if (pf && pf.props && pf.props.glasses) h += fseg('g', [['auto', '自動'], ['on', '戴著'], ['off', '不戴']], ps.g, esc(pf.props.glasses.label || '眼鏡'));
      if (!pf || pf.lean) h += fseg('l', [['on', '開'], ['off', '關']], ps.l ? 'on' : 'off', '傾身');
    }
    if (vs) {
      var rg = function (key, label, min, max, val, aria) { return '<label><span>' + label + '</span><input type="range" min="' + min + '" max="' + max + '" step="1" value="' + val + '" data-pos="' + key + '" data-c="' + id + '" aria-label="' + nm + ' ' + aria + '"></label>'; };
      h += '<div class="vn-sliders">' + rg('z', '遠近', -50, 50, ps.z, '站的遠近，往右走近') + rg('y', '高低', -30, 30, -ps.y, '站的高低，往右升高') + rg('s', '大小', 60, 160, Math.round(ps.s * 100), '大小') + '</div>' +
        '<button type="button" class="vn-btn q wide" data-p="frst" data-c="' + id + '">鏡頭還原</button>';
    }
    return h + '</div>';
  }
  // 改鏡頭：先在這台裝置生效，停手 0.7 秒後存進聊天資料
  var frmT = {};
  function setFrame(ch, patch) {
    var art = Object.assign({}, artOf(ch.id)), ps = Object.assign({}, art.pos || {}, patch);
    Object.keys(ps).forEach(function (key) { if (ps[key] === null) delete ps[key]; });
    art.pos = ps; ART[ch.id] = art;
    clearTimeout(frmT[ch.id]); frmT[ch.id] = setTimeout(function () { saveArt(ch, function (a) { a.pos = ps; }, null, true); }, 700);
    return ps;
  }
  function openCast() {
    var v = V; if (!v) return;
    var cs = v.src.chars();
    var html = cs.map(castHtml).join('') + '<p class="vn-note">建議用去背的直式 PNG，人物站在圖片下緣。檔名有「happy、開心、shy、害羞……」的話，一次選好幾張會自動放進對的表情。立繪存在這位角色的聊天資料裡，一對一和群聊都會用到。沒有上傳的表情會用「平常」那張；一張都沒有的話：有 Live2D 形象的角色直接站上舞台、會動會換表情；只有頭像照片的官方角色裁成半身像；其他是依頭像畫的肖像窗。每位角色的呈現方式、鏡頭（全身／半身／特寫）、遠近、高低、大小都能在上面調。</p>';
    var keep = v.panel && v.panel.getAttribute('aria-label') === '角色形象';
    var el = openPanel('角色形象', 'Cast', html, function (k, b) {
      var cid = b.getAttribute('data-c'), ch = v.src.char(cid) || cs.filter(function (c) { return c.id === cid; })[0];
      if (!ch) return;
      if (k === 'pkseg') {
        var pf = b.getAttribute('data-f'), pv2 = b.getAttribute('data-v');
        if (pf === 'pack') {
          (pv2 ? packLoad(pv2) : Promise.resolve(null)).then(function () {
            return saveArt(ch, function (a) { a.pack = pv2; delete a.packAuto; delete a.fix; delete a.costume; delete a.pose; delete a.front; }, null, true);
          }).then(function () { afterPack(ch); });
          return;
        }
        saveArt(ch, function (a) { if (pv2 && pv2 !== 'auto') a[pf] = pv2; else delete a[pf]; if (pf === 'costume') delete a.front; }, null, true).then(function () { var sp = V && V.sprites[ch.id]; if (sp) { sp.pkFront = ''; sp.pkPick = null; setEmo(sp, sp.emo, true); } openCast(); });
        return;
      }
      if (k === 'pkimp') { packImport(ch); return; }
      if (k === 'pkdel') {
        var del = b.getAttribute('data-v');
        popMenu([['rm', '刪除這個匯入包（只刪這台裝置的）'], ['no', '先不要']], function (a) {
          if (a !== 'rm') return;
          window.YWVNPack.remove(del).then(function () { delete PK[del]; return refreshLocal(); }).then(function () {
            return saveArt(ch, function (x) { x.pack = ''; delete x.fix; }, null, true);
          }).then(function () { toast('刪掉了'); afterPack(ch); });
        }, true);
        return;
      }
      if (k === 'pkall') { packAll(ch); return; }
      if (k === 'fseg') {
        var f = b.getAttribute('data-f'), val = b.getAttribute('data-v');
        if (f === 'm') { setFrame(ch, { m: val, v: null }); if (v.sprites[ch.id]) { makeSprite(ch.id); place(); } openCast(); return; }
        if (f === 'g' || f === 'l') {
          // 眼鏡：自動＝跟著表情與台詞（累了、認真起來會摘下）；傾身：表情、被碰到、特寫時往前靠
          setFrame(ch, f === 'g' ? { g: val === 'auto' ? null : val } : { l: val === 'on' ? null : 0 });
          try { if (window.YWLive2D && YWLive2D.look) YWLive2D.look(ch.id, f === 'g' ? { props: { glasses: val } } : { lean: val === 'on' }); } catch (e) { /* 略過 */ }   // 通話畫面也照這個
          Array.prototype.forEach.call(b.parentNode.children, function (x) { x.setAttribute('aria-pressed', String(x === b)); });
          var sl = v.sprites[ch.id];
          if (sl && sl.l2d) { l2dLook(sl); if (f === 'l' && val === 'on') sl.l2d.lean(0.8, 1400); }
          return;
        }
        setFrame(ch, { v: val });
        peek(1600);
        Array.prototype.forEach.call(b.parentNode.children, function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        var sp = v.sprites[ch.id];
        if (sp) { place(); if (sp.l2dv) { sp.l2dv.view(val); sp.l2dv.safe(wlSafe(sp)); } }
        return;
      }
      if (k === 'frst') {
        setFrame(ch, { y: null, s: null, z: null, v: null });
        if (v.sprites[ch.id]) { place(); var sp2 = v.sprites[ch.id]; if (sp2.l2dv) { sp2.l2dv.view(viewOf(ch.id, 'wl2d')); sp2.l2dv.safe(wlSafe(sp2)); } }
        openCast(); return;
      }
      if (k === 'multi') { pickArt(ch, null, b, true); return; }
      if (k !== 'tile') return;
      var e = b.getAttribute('data-e'), has = artOf(ch.id)[e];
      if (has) popMenu([['re', '換一張'], ['rm', '移除這張']], function (a) { if (a === 're') pickArt(ch, e, b); else saveArt(ch, function (art) { delete art[e]; }, b); }, true);
      else pickArt(ch, e, b, true);
    }, keep);
    Array.prototype.forEach.call(el.querySelectorAll('img[data-u]'), function (im) { var x = mediaURL(im.getAttribute('data-u'), function (u) { im.src = u; }); if (x) im.src = x; });
    el.addEventListener('change', function (e) {
      var t = e.target; if (!t || !t.getAttribute || !t.getAttribute('data-pkfix')) return;
      var ch = v.src.char(t.getAttribute('data-pkfix')) || cs.filter(function (c) { return c.id === t.getAttribute('data-pkfix'); })[0]; if (!ch) return;
      var val = t.value;
      saveArt(ch, function (a) { if (val) a.fix = val; else delete a.fix; }, null, true).then(function () { var sp = V && V.sprites[ch.id]; if (sp) { sp.pkPick = null; setEmo(sp, sp.emo, true); } });
    });
    if (!el.dataset.pkl) { el.dataset.pkl = '1'; var n0 = PK_LOCAL.length; refreshLocal().then(function () { if (V === v && v.panel === el && PK_LOCAL.length !== n0) openCast(); }); }
    // 調鏡頭時面板變透明，只留控制項，舞台上的角色看得到；放開手一下子就回來
    var peekT = 0;
    function peek(ms) { clearTimeout(peekT); el.classList.add('peek'); if (ms) peekT = setTimeout(function () { el.classList.remove('peek'); }, ms); }
    el.addEventListener('pointerdown', function (e) { if (e.target.closest && e.target.closest('input[data-pos]')) peek(0); });
    ['pointerup', 'pointercancel', 'change'].forEach(function (t) { el.addEventListener(t, function () { if (el.classList.contains('peek')) peek(900); }); });
    el.addEventListener('input', function (e) {
      var r = e.target; if (!r || !r.getAttribute || !r.getAttribute('data-pos')) return;
      var ch = v.src.char(r.getAttribute('data-c')) || cs.filter(function (c) { return c.id === r.getAttribute('data-c'); })[0]; if (!ch) return;
      if (!el.classList.contains('peek')) peek(1400);
      var key = r.getAttribute('data-pos'), patch = {};
      if (key === 'y') patch.y = -r.value; else if (key === 'z') patch.z = +r.value; else patch.s = +r.value / 100;
      var ps = Object.assign({ y: 0, s: 1 }, setFrame(ch, patch));
      var pv = kindOf(ch) === 'art' && r.closest('.vn-wrap') && r.closest('.vn-wrap').querySelector('.vn-pv img'); if (pv) { pv.style.height = Math.round(ps.s * 92) + '%'; pv.style.bottom = (-ps.y - 2) + '%'; }
      place();
    });
  }
  function pickArt(ch, e, tile, multi) {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.style.display = 'none';
    if (multi) inp.multiple = true;
    document.body.appendChild(inp);
    inp.addEventListener('change', function () {
      var fs = Array.prototype.slice.call(inp.files || []); inp.remove();
      if (!fs.length) return;
      if (fs.some(function (f) { return f.size > 20 * 1024 * 1024; })) { toast('有一張太大了，請選 20MB 以內的圖'); return; }
      // 對應：一張就放在點的那一格；好幾張就看檔名，對不上的依序放進還空著的格子
      var art = artOf(ch.id), plan = {}, empty = EMO_ZH.map(function (x) { return x[0]; }).filter(function (k) { return !art[k]; });
      if (fs.length === 1 && e) plan[e] = fs[0];
      else {
        var rest = [];
        fs.forEach(function (f) { var hit = FILE_EMO.filter(function (x) { return x[1].test(f.name) && !plan[x[0]]; })[0]; if (hit) plan[hit[0]] = f; else rest.push(f); });
        var order = (e ? [e] : []).concat(empty).concat(EMO_ZH.map(function (x) { return x[0]; }));
        rest.forEach(function (f) { var k = order.filter(function (x) { return !plan[x]; })[0]; if (k) plan[k] = f; });
      }
      if (tile) tile.setAttribute('aria-busy', 'true');
      toast('上傳中……');
      var keys = Object.keys(plan);
      Promise.all(keys.map(function (k) { return shrink(plan[k]).then(upload); })).then(function (urls) {
        return saveArt(ch, function (a) { keys.forEach(function (k, i) { a[k] = urls[i]; }); }, tile);
      }).catch(function (er) { if (tile) tile.removeAttribute('aria-busy'); toast('沒有上傳成功：' + ((er && er.message) || '')); });
    });
    inp.click();
  }
  function shrink(file) {
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var k = Math.min(1, 1600 / im.naturalHeight, 1200 / im.naturalWidth), w = Math.round(im.naturalWidth * k), h = Math.round(im.naturalHeight * k);
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(im, 0, 0, w, h); URL.revokeObjectURL(u);
        c.toBlob(function (b) { if (b && b.size < 4.8 * 1024 * 1024) res(b); else c.toBlob(function (b2) { if (b2) res(b2); else rej(new Error('圖片轉不過來')); }, 'image/webp', 0.82); }, 'image/png');
      };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('讀不到這張圖')); };
      im.src = u;
    });
  }
  function upload(blob) {
    var FD = FormData; try { if (topWin() && topWin().FormData) FD = topWin().FormData; } catch (e) { FD = FormData; }
    var fd = new FD(); fd.append('file', blob, blob.type === 'image/webp' ? 'portrait.webp' : 'portrait.png');
    return hostFetch('/api/upload', { method: 'POST', body: fd }).then(function (r) {
      return r.text().then(function (t) { var d = null; try { d = JSON.parse(t); } catch (e) { d = null; } if (!r.ok || !d || !d.url) throw new Error((d && d.error) || '上傳沒有成功'); return d.url; });
    });
  }
  function saveArt(ch, edit, tile, silent) {
    var art = Object.assign({}, artOf(ch.id));
    edit(art);
    var cid = ART_CONV[ch.id];
    var save = cid ? W.api('/api/conversations/' + encodeURIComponent(cid), { method: 'PUT', body: { settings: { vnArt: art } } }).then(function (r) {
      // 一對一聊天室的對話物件也跟著更新（之後存別的設定才不會蓋掉）
      try { if (V && V.src.kind === 'main' && V.src.convId() === cid && V.src.conv()) V.src.conv().settings = (r && r.settings) || Object.assign({}, V.src.conv().settings, { vnArt: art }); } catch (er) { /* 略過 */ }
    }) : new Promise(function (res) { var loc = artLocal(); loc[ch.id] = art; try { localStorage.setItem(ART_LS, JSON.stringify(loc)); } catch (er) { /* 略過 */ } res(); });
    return save.then(function () {
      ART[ch.id] = art;
      if (!V || silent) return;
      toast('立繪已更新');
      if (V.sprites[ch.id]) { makeSprite(ch.id); place(); }
      if (V.panel) openCast();
    }, function (er) { if (tile) tile.removeAttribute('aria-busy'); toast('沒有存成功：' + ((er && er.message) || '')); });
  }

  // ⋯ 選單（也給回想、立繪的小動作用）
  function closePop() { var v = V; if (v && v.pop) { v.pop.remove(); if (v.popDim) v.popDim.remove(); v.pop = v.popDim = null; } }
  function popMenu(items, cb, center) {
    var v = V; if (!v) return;
    closePop();
    var dim = document.createElement('div'); dim.className = 'vn-dim'; dim.style.background = 'transparent';
    var el = document.createElement('div'); el.className = 'vn-pop'; el.setAttribute('role', 'menu');
    el.innerHTML = items.map(function (x) { return x === '-' ? '<hr>' : '<button type="button" role="menuitem" data-m="' + x[0] + '">' + (x[2] ? icon(x[2]) : '') + '<span>' + esc(x[1]) + '</span></button>'; }).join('');
    dim.addEventListener('click', function (e) { e.stopPropagation(); closePop(); });
    el.addEventListener('click', function (e) { e.stopPropagation(); var b = e.target.closest('[data-m]'); if (!b) return; closePop(); cb(b.getAttribute('data-m')); });
    (v.panel || v.el).appendChild(dim); (v.panel || v.el).appendChild(el);
    v.pop = el; v.popDim = dim;
    if (center) { el.style.left = '50%'; el.style.right = 'auto'; el.style.top = '50%'; el.style.transform = 'translate(-50%,-50%)'; el.style.animation = 'vn-fade .2s ease both'; }
    else { var box = v.q('.vn-box').getBoundingClientRect(); el.style.bottom = Math.round(window.innerHeight - box.top + 10) + 'px'; el.style.right = Math.max(12, Math.round(window.innerWidth - box.right + 6)) + 'px'; }
    setTimeout(function () { var f = el.querySelector('button'); if (f && FINE) f.focus(); }, 30);
  }
  function openMore() {
    var v = V; if (!v) return;
    var line = v.mode === 'play' ? v.lines[v.idx] : v.lines[v.lines.length - 1];
    var items = [['bare', '隱藏介面，只看場景', IC.eyeOff], ['opts', '給我幾個選項', IC.choice]];
    var lastI = -1; if (line) v.lines.forEach(function (x, j) { if (x.sid && x.sid === line.sid) lastI = j; });
    if (line && line.sid && lastI < v.lines.length - 1) items.push(['back', '回檔到這一句', IC.rewind]);
    items.push(['cast', '角色形象與鏡頭', IC.person]);
    if (v.src.openTools) items.push(['tools', '照片・紅包・通話', IC.image]);
    items.push('-', ['exit', '回到一般聊天', IC.chat]);
    popMenu(items, function (k) {
      if (k === 'bare') setBare(true);
      else if (k === 'opts') { if (v.mode !== 'input') { caughtUpToInput(); } genChoices(); }
      else if (k === 'back') rollbackTo(line);
      else if (k === 'cast') openCast();
      else if (k === 'tools') v.src.openTools();
      else if (k === 'exit') exitMode();
    });
  }
  function caughtUpToInput() { var v = V; if (!v) return; finishType(); v.review = false; paintReview(); v.idx = v.lines.length - 1; setMode('input'); }
  function setBare(on) { var v = V; if (!v) return; v.bare = on; v.el.classList.toggle('bare', on); if (on) stopAutoSkip(); }
  function exitMode() { var v = V; if (!v) return; setPrefs(function (x) { x.on[v.conv] = false; }); close(); }

  // ---------- 事件 ----------
  function act(a, b, e) {
    var v = V; if (!v) return;
    switch (a) {
      case 'exit': exitMode(); break;
      case 'bare': setBare(!v.bare); break;
      case 'mock': confirmDlg('現在是示範回覆', '還沒有設定 AI，TA 的回覆是固定的。到「我的 → 連線與服務 → AI 設定」接上模型，故事就會真的接下去。', '去設定', function () { try { W.go('AI.html'); } catch (er) { /* 略過 */ } }); break;
      case 'now': endReview(false); break;
      case 'more': openMore(); break;
      case 'log': openLog(); break;
      case 'auto': v.auto = !v.auto; v.skip = false; paintMenu(); if (v.auto) { unlockAudio(); if (v.tw.done && v.mode === 'play') scheduleAuto(); } else clearTimeout(v.autoT); break;
      case 'skip':
        v.skip = !v.skip; v.auto = false; paintMenu();
        if (v.skip) { stopVoice(v); if (v.mode === 'play') advance(); else { v.skip = false; paintMenu(); toast('已經是最新的一句了'); } }
        break;
      case 'save': quickSave(); break;
      case 'load': openSaves(); break;
      case 'set': openSettings(); break;
      case 'send': send(); break;
      case 'mic': toggleMic(); break;
      case 'opts': genChoices(); break;
      case 'optx': hideChoices(); break;
      case 'recap': showRecap(); break;
      case 'tipcast': { b.classList.remove('on'); b.hidden = true; openCast(); break; }
      case 'pick': { var c = v.q('.vn-choices'), t = c.__opts && c.__opts[+b.getAttribute('data-i')]; if (t) send(t); break; }
      case 'newer': hideNewer(); show(v.idx + 1); break;
      case 'l2dask': l2dAsk(); break;
      case 'saymore': setMode('input'); setTimeout(function () { try { v.ta.focus(); } catch (e) { /* 略過 */ } }, 60); break;
      case 'stop': W.api('/api/generation/stop', { body: { conversationId: v.conv } }).then(function (r) { toast(r && r.stopped ? '已停止，這次回覆到這裡' : '已經回完了'); }).catch(function () { toast('停不下來，請再試一次'); }); break;
      case 'vtoggle': setVoice(!voiceOn()); break;
      case 'voice': { var l = v.lines[v.idx]; unlockAudio(); if (v.voice && v.voice.line === l) stopVoice(v); else if (l) speak(l, l.kind === 'say' ? v.pages[v.page] : null); break; }
      case 'money': { var lm = v.lines[v.idx]; if (lm && !v.src.openMoney(lm.m)) toast('到一般聊天裡就能打開'); break; }
      case 'zoom': { var img = v.q('.vn-cg img'); if (!img) break; var z = document.createElement('div'); z.className = 'vn-zoom'; z.setAttribute('role', 'dialog'); z.setAttribute('aria-label', '照片，點一下關閉'); z.innerHTML = '<img alt="" src="' + esc(img.src) + '">'; z.addEventListener('click', function (ev) { ev.stopPropagation(); z.remove(); }); v.el.appendChild(z); break; }
    }
  }
  function bind() {
    var v = V, el = v.el, box = v.q('.vn-box');
    el.addEventListener('pointerdown', function (e) {
      unlockAudio();
      // 點在她身上（或按住摸她）：交給 Live2D，這一下不翻頁
      v.l2dTouch = 0;
      var hs = e.target && e.target.closest ? e.target.closest('.vn-l2d') : null, sp = hs && l2dOf(hs);
      if (sp && sp.l2d && sp.l2d.state === 'ready' && !v.bare) { var reg = null; try { reg = sp.l2d.hitTest(e.clientX, e.clientY); } catch (er) { reg = null; } if (reg) v.l2dTouch = Date.now(); }
    }, true);
    el.addEventListener('click', function (e) {
      if (V !== v) return;
      if (v.eatClick) { v.eatClick = false; e.preventDefault(); return; }
      if (v.l2dTouch && Date.now() - v.l2dTouch < 2500 && e.target.closest('.vn-l2d')) { v.l2dTouch = 0; return; }
      var b = e.target.closest('[data-a]');
      if (b && el.contains(b)) { e.preventDefault(); act(b.getAttribute('data-a'), b, e); return; }
      if (v.bare) { setBare(false); return; }
      if (e.target.closest('textarea, .vn-panel, .vn-pop, .vn-dlg, .vn-choices, button, a, input, .vn-zoom, .vn-l2dc')) return;
      if (v.el.classList.contains('recap')) { v.el.classList.remove('recap'); return; }
      if (v.mode === 'input') { if (e.target.closest('.vn-box')) try { v.ta.focus(); } catch (er) { /* 略過 */ } return; }
      if (v.mode === 'wait') return;
      if (v.skip) { v.skip = false; paintMenu(); }
      advance();
    });
    // 手勢（只在對話框上）：按住暫時快進、放開就停；往下滑打開回想
    var g = null;
    box.addEventListener('pointerdown', function (e) {
      if (v.mode !== 'play' || v.panel || e.button > 0 || e.target.closest('button, textarea, input, a')) return;
      g = { x: e.clientX, y: e.clientY, id: e.pointerId, hold: false };
      clearTimeout(v.holdT);
      v.holdT = setTimeout(function () { if (!g || V !== v) return; g.hold = true; v.skip = true; v.auto = false; stopVoice(v); paintMenu(); v.el.classList.add('holding'); advance(); }, 420);
    });
    box.addEventListener('pointermove', function (e) {
      if (!g || e.pointerId !== g.id) return;
      var dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.hold && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) clearTimeout(v.holdT);
      if (!g.hold && dy > 40 && Math.abs(dy) > Math.abs(dx) * 1.4) { g = null; v.eatClick = true; setTimeout(function () { v.eatClick = false; }, 400); openLog(); }
    });
    var up = function () {
      clearTimeout(v.holdT);
      if (g && g.hold) { v.skip = false; paintMenu(); v.el.classList.remove('holding'); v.eatClick = true; setTimeout(function () { v.eatClick = false; }, 400); }
      g = null;
    };
    box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up); box.addEventListener('pointerleave', up);
    v.ta.addEventListener('input', function () {
      if (V !== v || !sameRoom(v)) return;
      stopMic(v);
      writeDraft(v);
      autosize(); updateSend();
    });
    v.ta.addEventListener('paste', function (e) {
      var text = e.clipboardData?.getData('text/plain');
      if (text && v.ta.value.length + text.replace(/\r\n?/g,'\n').length - (v.ta.selectionEnd - v.ta.selectionStart) > 4000) {
        e.preventDefault();
        toast('一次最多貼上 4,000 字，請分段貼上');
      }
    });
    v.ta.addEventListener('keydown', function (e) {
      if (V === v && e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); if (!e.repeat) send(); }
    });
    var onKey = function (e) {
      if (V !== v || e.target.closest?.('.warmth-context')) return;
      if (e.key === 'Escape') {
        if (v.dlg) { v.dlg(); return; }
        if (v.pop) { closePop(); return; }
        if (v.panel) { closePanel(); return; }
        if (v.bare) { setBare(false); return; }
        if (v.el.classList.contains('recap')) { v.el.classList.remove('recap'); return; }
        return;
      }
      if (document.activeElement === v.ta || v.panel || v.pop || v.dlg) return;
      if ((e.key === 'Enter' || e.key === ' ') && !(e.target && e.target.closest && e.target.closest('button'))) { e.preventDefault(); if (v.bare) setBare(false); else advance(); }
    };
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    // 手機鍵盤彈出來：框往上移，不被鍵盤蓋住（看最上層的可視區域）
    var VV = null; try { VV = (topWin() || window).visualViewport; } catch (e) { VV = null; }
    if (VV) {
      var kb = function () { if (V !== v) return; var T = topWin() || window, k = Math.max(0, Math.round(T.innerHeight - VV.height - VV.offsetTop)); el.style.setProperty('--vn-kb', (k > 80 ? k : 0) + 'px'); };
      VV.addEventListener('resize', kb); VV.addEventListener('scroll', kb);
      v.offs.push(function () { VV.removeEventListener('resize', kb); VV.removeEventListener('scroll', kb); });
    }
    var park = function () { if (V !== v) return; stopVoice(v); stopMic(v); stopAutoSkip(); if (v.amb) v.amb.stop(); if (isWide()) setWide(false, null, true); v.parked = true; };
    var unpark = function () { if (V !== v || !v.parked) return; v.parked = false; if (v.amb) v.amb.set(v.pick.sound, AMB[prefs().amb]); if (canWide()) { var veil = el.querySelector('.vn-veil'); veil.classList.add('on'); setWide(true, function () { layout(); look(); rebuildCast(); showCurrent(true); veil.classList.remove('on'); }); } };
    var vis = function () { if (document.hidden) { stopVoice(v); if (v.amb) v.amb.stop(); } else if (v.amb && v.pick) v.amb.set(v.pick.sound, AMB[prefs().amb]); };
    window.addEventListener('wos:park', park); window.addEventListener('wos:unpark', unpark); window.addEventListener('pagehide', park);
    document.addEventListener('visibilitychange', vis);
    v.offs.push(function () {
      document.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize);
      window.removeEventListener('wos:park', park); window.removeEventListener('wos:unpark', unpark); window.removeEventListener('pagehide', park);
      document.removeEventListener('visibilitychange', vis);
    });
    // 後端事件來得比畫面更新早：稍等一下再對一次（打字中、新訊息）
    var off = W.on(function () { setTimeout(function () { if (V === v) sync(); }, 40); });
    if (typeof off === 'function') v.offs.push(off);
    // 群聊：訊息區重畫時（本機送出、出錯的提示）也對一次；不輪詢
    if (v.src.group && window.MutationObserver) {
      var gv = document.getElementById('gview'), raf = 0;
      if (gv) {
        var mo = new MutationObserver(function () { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; if (V === v) sync(); }); });
        mo.observe(gv, { childList: true, subtree: true });
        v.offs.push(function () { mo.disconnect(); if (raf) cancelAnimationFrame(raf); });
      }
    }
  }

  // ============================================================
  // 接上聊天室
  // ============================================================
  // 群聊：標題列上一顆切換鈕（群聊的標題列有空間）；一對一：輸入框上面那排快捷鈕的第一個、「更多」裡也有
  var TOGGLE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' + IC.story + '"/></svg>';
  var toggleBtn = null, curSrc = null;
  function syncToggle() {
    if (!toggleBtn || !curSrc) return;
    var on = !!V && V.src === curSrc;
    toggleBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    toggleBtn.setAttribute('aria-label', on ? '回到一般聊天' : '切換成視覺小說模式');
    toggleBtn.title = on ? '回到一般聊天' : '視覺小說模式';
  }
  function toggleFor(src) {
    var id = src.convId(); if (!id) return;
    if (V && V.src === src) { exitMode(); return; }
    setPrefs(function (x) { x.on[id] = true; });
    unlockAudio();
    open(src);
  }
  function makeToggle(src, cls) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = cls; b.innerHTML = TOGGLE_ICON;
    b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); toggleFor(src); });
    toggleBtn = b; curSrc = src; syncToggle();
    return b;
  }

  var CHIP_NAME = '視覺小說模式';
  function mainHook(inst) {
    if (!W.live || !inst || inst.__vn) return;
    inst.__vn = true;
    var src = MainSource(inst), root = null, mo = null;
    curSrc = src;
    // 聊天頁的根節點可能比這個掛點晚出現：用到時才拿；一般聊天疊出來的東西（紅包、照片檢視、長按選單）出現時舞台先讓開
    function rootEl() {
      var r = W.root();
      if (r && r !== root) { root = r; if (mo) mo.disconnect(); if (window.MutationObserver) { mo = new MutationObserver(function () { if (V && V.src === src) sync(); }); mo.observe(root, { childList: true }); } }
      return root;
    }
    // 切換放在輸入框上面那排快捷鈕的第一個（聊天室標題列已經很滿，再塞一顆會把名字擠成「沈…」）
    var autoFor = null, lastCid = '';   // 這次進聊天室已經自動打開過（換了聊天室就重新算）
    function tick() {
      var s = inst.state || {}, cid = s.view === 'chat' ? src.convId() : '';
      if (V && V.src === src) sync();
      if (cid !== lastCid) { lastCid = cid; autoFor = null; }
      if (cid && !V && cid !== autoFor && isOn(cid) && !src.under()) { autoFor = cid; open(src); }
      markChip();
    }
    // 快捷鈕：換成細線圖示（和舞台同一套線條），點擊範圍撐到 44px（外觀不變）
    var chipEl = null, rows = null;
    function markChip() {
      if (chipEl && chipEl.isConnected && chipEl.classList.contains('vn-chipbtn') && chipEl.textContent === CHIP_NAME) return;
      var r = rootEl(); if (!r) return;
      rows = rows || r.getElementsByClassName('ns');   // 即時集合，不必每次掃整棵樹
      for (var i = 0; i < rows.length; i++) {
        var b = rows[i].firstElementChild;
        if (rows[i].id !== 'msglist' && b && b.tagName === 'BUTTON' && b.textContent.trim() === CHIP_NAME) { chipEl = b; b.classList.add('vn-chipbtn'); b.setAttribute('aria-label', '切換成視覺小說模式'); return; }
      }
    }
    var oCdu = inst.componentDidUpdate;
    inst.componentDidUpdate = function () { if (oCdu) oCdu.apply(this, arguments); try { tick(); } catch (e) { console.warn('[vn]', e); } };
    // 「更多」裡也放一個入口
    var oVals = inst.renderVals;
    inst.renderVals = function () {
      var v = oVals.apply(this, arguments);
      try {
        if (W.live && src.conv() && v && Array.isArray(v.chips) && v.chips.length && !v.chips.some(function (c) { return c && c.__vn; })) {
          var hl = v.chips[0];
          v.chips = [{ __vn: true, name: CHIP_NAME, ic: 'M3.5 5.5h6a2.5 2.5 0 0 1 2.5 2.5v11a2 2 0 0 0-2-2H3.5zM20.5 5.5h-6A2.5 2.5 0 0 0 12 8v11a2 2 0 0 1 2-2h6.5z', icD: 'block', icC: '#8A6BD1', run: function () { toggleFor(src); }, bg: hl.bg, ring: hl.ring, ink: hl.ink }].concat(v.chips);
        }
        if (v && Array.isArray(v.tools) && !v.tools.some(function (t) { return t && t.__vn; })) v.tools = v.tools.concat([{ __vn: true, n: '視覺小說', icon: IC.story, bg: 'linear-gradient(135deg, rgba(178,190,255,.3), rgba(120,132,200,.22))', ic: '#DCE2FF', btn: true, link: false, href: '', run: function () { inst.setState({ sheet: '' }); setTimeout(function () { toggleFor(src); }, 260); } }]);
      } catch (e) { /* 略過 */ }
      return v;
    };
    tick();
  }

  function groupHook() {
    var GR = window.GR;
    if (!GR || !GR.S || GR.__vn) return false;
    GR.__vn = true;
    var src = GroupSource(GR), view = document.getElementById('gview');
    function placeToggle() {
      if (toggleBtn && toggleBtn.isConnected) return;
      var bar = view && view.querySelector('.g-roombar'); if (!bar) return;
      if (bar.classList.contains('cr-top')) {   // 跟著聊天主題的群：頂欄跟私聊一樣三顆鈕，入口放在「更多」裡
        var tray = view.querySelector('#gtools'); if (!tray || tray.querySelector('.vn-gtool')) return;
        var tile = document.createElement('button'); tile.type = 'button'; tile.className = 'cr-tool vn-gtool';
        tile.innerHTML = '<span class="cr-tool-ic" style="flex:none"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + IC.story + '"/></svg></span>視覺小說';
        tile.addEventListener('click', function () { var plus = view.querySelector('[data-g="tools"]'); if (plus) plus.click(); toggleFor(src); });
        tray.insertBefore(tile, tray.querySelector('input')); curSrc = src; return;
      }
      var anchor = bar.querySelector('[data-g="search"]'); if (!anchor) return;
      var b = toggleBtn && curSrc === src ? toggleBtn : makeToggle(src, 'g-ic vn-gtoggle');
      bar.insertBefore(b, anchor);
      syncToggle();
    }
    var autoFor = null, lastCid = '';
    function tick() {
      placeToggle();
      var S = GR.S, cid = S.view === 'room' && S.conv ? S.conv.id : '';
      if (V && V.src === src) sync();
      if (cid !== lastCid) { lastCid = cid; autoFor = null; }
      if (cid && !V && cid !== autoFor && isOn(cid) && !src.under()) { autoFor = cid; open(src); }
    }
    // 群組頁換畫面時整個 #gview 重畫：看它的子節點就知道（不輪詢）
    if (view && window.MutationObserver) new MutationObserver(tick).observe(view, { childList: true });
    var sh = document.getElementById('gsheet');
    if (sh && window.MutationObserver) new MutationObserver(function () { if (V && V.src === src) sync(); }).observe(sh, { attributes: true, attributeFilter: ['hidden'] });
    tick();
    return true;
  }

  if (IS_GROUP) { if (!groupHook()) { var tries = 0, gt = setInterval(function () { if (groupHook() || ++tries > 40) clearInterval(gt); }, 250); } }
  else W.adapt('Main', mainHook);

  window.WarmthVN = {
    open: function () { if (curSrc) { setPrefs(function (x) { x.on[curSrc.convId()] = true; }); open(curSrc); } },
    close: function () { exitMode(); },
    get active() { return !!V; },
    get state() { return V ? { mode: V.mode, idx: V.idx, lines: V.lines.length, auto: V.auto, skip: V.skip, review: V.review, wide: isWide(), page: V.page, pages: V.pages.length, typed: V.tw.done, kind: (V.lines[V.idx] || {}).kind, scene: V.sceneKind, amb: !!(V.amb && V.amb.running) } : null; },
    advance: function () { advance(); },
    prefs: prefs
  };
})();
