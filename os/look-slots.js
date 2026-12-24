/* 整套方案與美化碼（window.YWLookSlots）：把整支手機現在的樣子存成一格，點一下就換過去；美化碼可以貼給別人。
 *
 * 存什麼：os/market-kit.js 的 SNAP_KEYS（主題、桌布、圖示、聊天排版與氣泡、播放器、狀態欄、面板透明度、元件樣式…）＋「所有聊天」的照片背景。
 *   各位 TA 的專屬設定（聊天的 bub／wall／deco、工作室的 binds、成品的 who）不放進方案，換方案時照現在的留著。
 * 存在哪裡：localStorage['warmth.look.slots'] ＝ { v: 1, list: [{ id, n, at, k: { 鍵: 值 }, pv }], prev, cur }，最多 12 格；
 *   照片（data:image…）抽出來放 IndexedDB（warmth-look-slots／img），格子裡只留「yw-img:編號」。照片只在這台裝置，換手機時會說明。
 * 換方案前一定先把現在的樣子存成 prev（「剛才的樣子」），一鍵換回去；空間不夠就整份退回，不會一半新一半舊。
 * 美化碼：WL1:<校驗 6 碼>:<base64url(JSON)>。內容 { v, t: YWMarket.currentTheme(), x: 聊天／播放器等工作室欄位, b: 給所有聊天的氣泡, l: 排版, o: 配色, s: 面板, p: 元件, w }。
 *   t 走市場的 clean() 白名單，x 走 look-kit 的 sanitize()，b 走 cleanBubble()；網址、CSS、照片都進不來。先預覽再套用。
 * 舊方案（warmth.schemes，只有介面主題）照舊由介面工作室讀寫，這裡不動。 */
(function () {
  'use strict';
  if (window.YWLookSlots) return;
  var KEY = 'warmth.look.slots', MAX = 12, W = window.WOS || {}, WALLIMG = 'warmth.chat.wallimg.all', CODE_MAX = 24000;
  var IMG = /data:image\/[a-z+.-]+;base64,[A-Za-z0-9+/=]{600,}/g, REF = /yw-img:([a-z0-9]{12,16})/g, BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  function M() { return window.YWMarket; }
  function K() { return window.YWLook; }
  function KEYS() { return M().SNAP_KEYS.concat([WALLIMG]); }
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function parse(t) { try { var v = JSON.parse(t); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } }
  function poke(k) { try { window.dispatchEvent(new StorageEvent('storage', { key: k, newValue: get(k), storageArea: localStorage })); } catch (e) { /* 舊瀏覽器 */ } }
  function hash(s, seed) { var a = 0x811c9dc5 ^ (seed || 0), b = 0x1b873593; for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5bd1e995) ^ (b >>> 13); } return (a >>> 0).toString(36).padStart(7, '0') + (b >>> 0).toString(36).padStart(7, '0'); }

  function load() {
    var o = parse(get(KEY)) || {}, ok = function (x) { return x && x.k && typeof x.k === 'object'; };
    return { v: 1, list: (Array.isArray(o.list) ? o.list : []).filter(ok).slice(0, MAX), prev: ok(o.prev) ? o.prev : null, cur: o.cur && typeof o.cur === 'object' ? o.cur : null };
  }
  function save(o) { return set(KEY, JSON.stringify(o)); }

  // ---------- 照片 ----------
  var dbp = null;
  function db() {
    if (!dbp) { dbp = new Promise(function (res, rej) { try { var r = indexedDB.open('warmth-look-slots', 1); r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains('img')) r.result.createObjectStore('img'); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; } catch (e) { rej(e); } }); dbp.catch(function () { dbp = null; }); }
    return dbp;
  }
  function tx(mode, fn) { return db().then(function (d) { return new Promise(function (res, rej) { var t = d.transaction('img', mode), out = fn(t.objectStore('img')); t.oncomplete = function () { res(out && out.result); }; t.onerror = t.onabort = function () { rej(t.error); }; }); }); }
  function refs(o) { var out = {}; Object.keys(o.k || {}).forEach(function (k) { String(o.k[k] || '').replace(REF, function (m, id) { out[id] = 1; }); }); return Object.keys(out); }
  function sweep() {   // 沒有任何一格用到的照片清掉
    var o = load(), keep = {}; o.list.concat(o.prev ? [o.prev] : []).forEach(function (x) { refs(x).forEach(function (id) { keep[id] = 1; }); });
    return tx('readwrite', function (st) { var q = st.openKeyCursor(); q.onsuccess = function () { var c = q.result; if (!c) return; if (!keep[c.key]) st.delete(c.key); c.continue(); }; }).catch(function () { /* 下次再清 */ });
  }

  // ---------- 各位 TA 的專屬設定：存的時候拿掉，換的時候留著現在的 ----------
  function strip(k, raw) {
    var o = parse(raw); if (!o) return raw;
    if (k === 'warmth.tokens' || k === 'warmth.bubbles') { if (o.binds) o.binds = {}; return JSON.stringify(o); }
    if (k === 'warmth.os.skin') { delete o.who; return JSON.stringify(o); }
    if (k === 'warmth.chat.look') {
      ['bub', 'wall'].forEach(function (p) { if (o[p] && typeof o[p] === 'object') o[p] = o[p].all ? { all: o[p].all } : {}; });
      if (o.bub && !o.bub.all) delete o.bub;
      if (o.deco && typeof o.deco === 'object') o.deco = o.deco.me ? { me: o.deco.me } : {};
      return JSON.stringify(o);
    }
    return raw;
  }
  function keepOwn(k, next, now) { return K().keepOwn(k, next, now); }   // 市場的「復原」也用同一份

  // ---------- 縮圖（一支小手機） ----------
  // 「快速美化」給大家的顏色（代號和 os/Main.dc.html 的 BMINE／BTHEIRS 一樣），只給縮圖用
  var QM = { grass: '#95E06C', peach: '#FF9DA6', lavender: '#B5A5FF', sea: '#7AC0FF', butter: '#FFE7A3', berry: '#E462D4', ink: '#2D3250', mint: '#8CE3CB', coral: '#FF8A6B' };
  var QT = { white: '#FFFFFF', frost: 'rgba(255,255,255,.4)', grey: '#EDEFF5', night: '#2A2D3A', tea: '#EBD9C6', lilac: '#E6DFFF', pink: '#FFE1EA', sky: '#DDF0FF', lemon: '#FFF6C9' };
  function quick(L) { var pk = function (p) { return Array.isArray(p) && PAINT.test(p[0]) ? p[0] : ''; }; return L ? { miBg: L.mine === 'pk' ? pk(L.pkM) : QM[L.mine] || '', thBg: L.theirs === 'pk' ? pk(L.pkT) : QT[L.theirs] || '' } : {}; }
  function firstColor(s) { var m = /#[0-9a-f]{6}\b/i.exec(String(s || '')); return m ? m[0] : ''; }
  function thumb(g) {
    var tok = parse(g('warmth.tokens')), sk = parse(g('warmth.os.skin')), wp = parse(g('warmth.wallpaper')), L = parse(g('warmth.chat.look')), sf = parse(g('warmth.ui.surface'));
    var c = (L && L.bub && L.bub.all && L.bub.all.s && L.bub.all.s.l) || (sk && sk.chat && sk.chat.active && sk.chat) || quick(L), wall = String((wp && wp.bg) || (sk && sk.chat && sk.chat.wall) || '');
    var tone = g('warmth.ui.tone') || 'mist', dark = /^(night|deep|graphite|darkroom)$/.test(tone);
    if (/^data:|^https?:/i.test(wall)) wall = '';
    return { w: wall.length > 1800 && !/^url\("?data:/.test(wall) ? firstColor(wall) : wall.slice(0, 1800), h: wp && wp.light ? '#27313D' : wall ? '#FFFFFF' : dark ? '#DDE3EB' : '#27313D', bg: dark ? '#252C38' : '#E6ECF3', tb: c.thBg || (dark ? '#3A4556' : '#FFFFFF'), mb: c.miBg || (dark ? '#5E7FA3' : '#AFC6DD'), s: dark ? 'rgba(20,26,36,.55)' : 'rgba(255,255,255,.6)', a: (sf && sf.acc) || (tok && firstColor(tok.accent)) || '#557DA6', a2: (tok && firstColor(tok.accent2)) || c.miBg && firstColor(c.miBg) || '#AFC6DD', k: (tok && firstColor(tok.text)) || (dark ? '#DDE3EB' : '#27313D') };
  }
  function phone(pv, wall) {
    var ph = document.createElement('span'); ph.className = 'ls-ph'; ph.setAttribute('aria-hidden', 'true');
    ph.innerHTML = '<b>9:41</b><i></i><i></i><i></i><i></i>';
    var p = pv || {}; [['--h', p.h], ['--tb', p.tb], ['--mb', p.mb], ['--s', p.s], ['--a', p.a], ['--a2', p.a2], ['--k', p.k]].forEach(function (x) { if (x[1] && !/url\(/i.test(x[1])) ph.style.setProperty(x[0], x[1]); });
    ph.style.backgroundColor = p.bg || '#E6ECF3';
    var bg = String(wall != null ? wall : p.w || ''); if (bg && !/yw-img:/.test(bg)) { ph.style.background = bg; if (/^url/.test(bg)) ph.style.backgroundSize = 'cover'; }
    return ph;
  }

  // ---------- 存、換 ----------
  function rawHash() { return hash(KEYS().map(function (k) { var v = get(k); return k + '=' + (v ? strip(k, v) : ''); }).join('\n')); }
  // keep：照片存不進 IndexedDB 時（無痕模式），原樣留在格子裡，不能因為換方案就把照片弄丟
  function capture(name, keep) {
    var out = { id: 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), n: String(name || '').trim().slice(0, 12) || '我的方案', at: Date.now(), k: {}, pv: thumb(get) }, imgs = {}, lost = false;
    KEYS().forEach(function (k) {
      var v = get(k); if (v == null) { out.k[k] = null; return; }
      out.k[k] = strip(k, v).replace(IMG, function (d) { var id = hash(d, 7).slice(0, 14); imgs[id] = d; return 'yw-img:' + id; });
    });
    if (/^url\("?data:/.test(out.pv.w)) { var m = /yw-img:[a-z0-9]+/.exec(out.k['warmth.wallpaper'] || ''); out.pv.w = m ? 'url("' + m[0] + '") center / cover no-repeat' : ''; }   // 縮圖的字串截斷過，直接用桌布的參照
    var ids = Object.keys(imgs);
    if (!ids.length) return Promise.resolve({ slot: out, lost: false });
    return tx('readwrite', function (st) { ids.forEach(function (id) { st.put(imgs[id], id); }); }).catch(function () { if (keep) KEYS().forEach(function (k) { if (out.k[k]) out.k[k] = out.k[k].replace(REF, function (m, id) { return imgs[id] || m; }); }); else lost = true; }).then(function () { return { slot: out, lost: lost }; });
  }
  function images(slot) {
    var ids = refs(slot), out = {};
    if (!ids.length) return Promise.resolve(out);
    return Promise.all(ids.map(function (id) { return tx('readonly', function (st) { return st.get(id); }).then(function (v) { if (typeof v === 'string') out[id] = v; }).catch(function () { /* 當作沒有 */ }); })).then(function () { return out; });
  }
  /** 換成這一格。先把現在的樣子存成 prev；回傳 { ok, msg, noPhoto } */
  function restore(slot) {
    return Promise.all([images(slot), capture('剛才的樣子', true)]).then(function (r) {
      var im = r[0], prev = r[1].slot, miss = false, st = load(), jobs = [], before = {};
      KEYS().forEach(function (k) {
        if (!Object.prototype.hasOwnProperty.call(slot.k, k)) return;   // 存的時候還沒有這個設定：不動
        var v = slot.k[k], gone = false;
        if (v != null) v = String(v).replace(REF, function (m, id) { if (im[id]) return im[id]; gone = true; return BLANK; });
        if (gone) {   // 照片不在這台：桌布維持現在的；聊天背景用那套主題的底色
          miss = true; if (k === 'warmth.wallpaper' || k === WALLIMG) return;
          var sk = k === 'warmth.os.skin' && parse(v), tk = parse(slot.k['warmth.tokens']);
          if (sk && sk.chat && String(sk.chat.wall).indexOf(BLANK) >= 0) { sk.chat.wall = tk && firstColor(tk.bg) || (sk.chat.dark ? '#141A2E' : '#F1F3F7'); v = JSON.stringify(sk); }
        }
        jobs.push([k, keepOwn(k, v, get(k))]);
      });
      jobs.forEach(function (j) { before[j[0]] = get(j[0]); });
      st.prev = prev;
      if (!save(st)) { st.prev = null; return { ok: false, msg: '裝置空間不夠，沒辦法先存下現在的樣子，所以沒有換' }; }
      if (!jobs.every(function (j) { return set(j[0], j[1]); })) { Object.keys(before).forEach(function (k) { set(k, before[k]); }); return { ok: false, msg: '裝置空間不夠，沒有換，還是原本的樣子' }; }
      jobs.forEach(function (j) { if (before[j[0]] !== get(j[0])) poke(j[0]); });
      try { window.dispatchEvent(new CustomEvent('wxt:change')); } catch (e) { /* 略過 */ }
      M().iconsChanged();
      st = load(); st.cur = { id: slot.id, h: rawHash() }; save(st); sweep();
      return { ok: true, noPhoto: miss };
    });
  }
  function add(name) {
    var o = load(); if (o.list.length >= MAX) return Promise.resolve({ ok: false, msg: MAX + ' 格都滿了，先刪掉一格或更新其中一格' });
    return capture(name).then(function (r) { var o = load(); o.list.unshift(r.slot); o.cur = { id: r.slot.id, h: rawHash() }; if (!save(o)) { sweep(); return { ok: false, msg: '裝置空間不夠，沒有存成' }; } return { ok: true, slot: r.slot, lost: r.lost }; });
  }
  function update(id) {
    return capture('').then(function (r) { var o = load(), i = o.list.findIndex(function (x) { return x.id === id; }); if (i < 0) return { ok: false, msg: '這一格已經不在了' }; r.slot.id = id; r.slot.n = o.list[i].n; o.list[i] = r.slot; o.cur = { id: id, h: rawHash() }; if (!save(o)) return { ok: false, msg: '裝置空間不夠，還是原本存的樣子' }; sweep(); return { ok: true, lost: r.lost }; });
  }
  function rename(id, n) { var o = load(), x = o.list.filter(function (y) { return y.id === id; })[0]; n = String(n || '').trim().slice(0, 12); if (!x || !n) return false; x.n = n; return save(o); }
  function remove(id) { var o = load(); o.list = o.list.filter(function (x) { return x.id !== id; }); if (o.cur && o.cur.id === id) o.cur = null; var ok = save(o); sweep(); return ok; }
  function back() { var o = load(); return o.prev ? restore(o.prev) : Promise.resolve({ ok: false, msg: '沒有可以換回去的樣子' }); }

  // ---------- 美化碼 ----------
  function b64(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64(s) { return decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))); }
  function sum(s) { return hash(s, 0x574c31).slice(0, 6); }
  var PAINT = /^(#[0-9a-f]{6}|rgba?\([\d., ]{5,30}\)|linear-gradient\(\d{1,3}deg(, ?#[0-9a-f]{6}){2,3}\))$/i, ID = /^[a-z0-9_]{1,24}$/;
  // 「快速美化」給大家的形狀、顏色、背景：只收代號與色碼。字級、頭像裝飾是自己的，不放
  function quickOut(L) {
    L = L || {}; var o = {}, w = (L.wall && L.wall.all) || {}, id = function (v) { return typeof v === 'string' && ID.test(v); }, pair = function (p) { return Array.isArray(p) && p.length === 2 && PAINT.test(p[0]) && PAINT.test(p[1]); };
    ['shape', 'mine', 'theirs', 'theme', 'pk', 'avs'].forEach(function (k) { if (id(L[k])) o[k] = L[k]; });
    if (/^s_/.test(o.shape || '') && K().SHAPES.indexOf(o.shape.slice(2)) < 0) delete o.shape;   // 造型庫的代號（s_＋名字）：不認得的當作沒設
    if (pair(L.pkM)) o.pkM = L.pkM.slice(); else if (o.mine === 'pk') delete o.mine;
    if (pair(L.pkT)) o.pkT = L.pkT.slice(); else if (o.theirs === 'pk') delete o.theirs;
    if (w.k !== 'custom') { var n = function (v, m) { v = Math.round(+v); return v > 0 ? Math.min(m, v) : 0; }; o.wall = { k: id(w.k) ? w.k : 'theme', blur: n(w.blur, 20), dim: n(w.dim, 80) }; if (o.wall.k === 'lib' && typeof w.id === 'string' && /^[\w-]{1,40}$/.test(w.id)) o.wall.id = w.id; }
    return o;
  }
  // 放進聊天室的外觀：給大家的整組換掉（沒帶背景＝對方用的是照片，維持自己的），各位 TA 的和字級、頭像裝飾不動
  function quickIn(L, q) {
    L = Object.assign({ fs: 'm', deco: { me: { d: 'none', f: 'none' } }, meShow: true }, L);
    ['shape', 'mine', 'theirs', 'theme', 'pk', 'avs', 'pkM', 'pkT'].forEach(function (k) { delete L[k]; });
    Object.assign(L, { shape: 'soft', mine: 'theme', theirs: 'theme', theme: 'mist' }, q); L.wall = Object.assign({}, (parse(get('warmth.chat.look')) || {}).wall); if (q.wall) L.wall.all = q.wall; L.tv = 2;
    return L;
  }
  function encode() {
    var cur = M().currentTheme(), c = M().clean('theme', cur), tok = parse(get('warmth.tokens')) || {}, L = parse(get('warmth.chat.look')) || {}, wp = parse(get('warmth.wallpaper')), sk = parse(get('warmth.os.skin')), notes = [];
    if (!c.ok) return { ok: false, msg: '現在的外觀有讀不懂的地方：' + c.errors.join('；') };
    var o = { v: 1, t: c.content, x: {} }; if (!get('warmth.theme') && (parse(get('warmth.tokens')) || { tpl: 'warmth' }).tpl === 'warmth') o.n = 1;   // 沒在工作室套過主題：對方也回到原本的介面
    ['chat', 'chatFont', 'bubble', 'player', 'wBlur'].forEach(function (k) { if (tok[k] !== undefined) o.x[k] = tok[k]; });
    if (L.bub && L.bub.all && L.bub.all.b && !L.bub.all.off) o.b = { b: L.bub.all.b, n: L.bub.all.n };
    if (!(sk && sk.chat && sk.chat.active)) o.q = quickOut(L);   // 聊天室用的是「快速美化」給大家的樣子
    var lay = window.YWPreferences && window.YWPreferences.chat.layout(); if (lay && lay !== 'warmth') o.l = lay;
    var tone = get('warmth.ui.tone'); if (tone && tone !== 'mist') o.o = tone;
    var sf = parse(get('warmth.ui.surface')); if (sf) o.s = sf;
    var pt = K().partsOf(parse(get('warmth.ui.parts'))); if (pt) o.p = pt;
    if (wp && /^studio:/.test(String(wp.id || ''))) { if (/url\(/i.test(String(wp.bg)) && !/^url\("art\/themes\//.test(String(wp.bg))) notes.push('photo'); else o.w = 1; } else if (wp && /url\(/i.test(String(wp.bg || '')) && !/^dream:/.test(String(wp.id || ''))) notes.push('photo');   // dream:＝系統預設的夜景，對方換成夜就會有
    if (L.wall && L.wall.all && L.wall.all.k === 'custom') notes.push('photo');
    var body = b64(JSON.stringify(o)), code = 'WL1:' + sum(body) + ':' + body;
    if (code.length > CODE_MAX) return { ok: false, msg: '內容太長了，做不成美化碼' };
    return { ok: true, code: code, photo: notes.indexOf('photo') >= 0 };
  }
  function decode(text) {
    var t = String(text || '').trim(), bad = function (m) { return { ok: false, msg: m }; };
    if (!t) return bad('先貼上美化碼');
    if (t.length > CODE_MAX * 2) return bad('這段太長了，不像是美化碼');
    var m = /WL(\d+):([a-z0-9]{6}):([A-Za-z0-9_\-\s]+)/.exec(t);
    if (!m) return bad(/^WP1:/.test(t) ? '這是人格配方的分享碼，請到角色的人格那裡貼' : '這不是美化碼（開頭應該是 WL1:）');
    if (+m[1] > 1) return bad('這個美化碼來自比較新的版本，先更新餘溫再試');
    var body = m[3].replace(/\s+/g, ''); if (body.length > CODE_MAX) return bad('這段太長了，不像是美化碼');
    if (sum(body) !== m[2]) return bad('美化碼不完整，可能少複製了幾個字，請對方再傳一次');
    var o = null; try { o = JSON.parse(unb64(body)); } catch (e) { o = null; }
    if (!o || typeof o !== 'object' || Array.isArray(o) || K().findBad(o, 0)) return bad('美化碼的內容讀不懂');
    var c = M().clean('theme', o.t); if (!c.ok) return bad('美化碼的內容不能用：' + c.errors.join('；'));
    if (c.content.wallpaper && c.content.wallpaper.type === 'image') delete c.content.wallpaper;
    var x = o.x && typeof o.x === 'object' && !Array.isArray(o.x) ? o.x : {}, tk = Object.assign({}, c.content.tokens);
    ['chat', 'chatFont', 'bubble', 'player', 'wBlur'].forEach(function (k) { if (x[k] !== undefined) tk[k] = x[k]; });
    if (!tk.tpl) tk.tpl = c.content.base || 'star-glass';
    if (tk.wp === 'photo' || tk.wp === 'upload') delete tk.wp;
    delete tk.binds; delete tk.saved;
    var ok = K().sanitize(tk).tok; delete ok.binds; delete ok.saved; if (!x.player) delete ok.player;   // 沒帶的沿用使用者原本的（look-kit 的 apply 會補）
    var r = { ok: true, theme: c.content, tok: ok, wall: o.w === 1, bub: null, layout: '', tone: '', surface: null };
    r.none = o.n === 1;
    if (o.q && typeof o.q === 'object' && !Array.isArray(o.q)) r.quick = quickOut(Object.assign({}, o.q, { wall: o.q.wall && typeof o.q.wall === 'object' ? { all: o.q.wall } : { all: { k: 'custom' } } }));
    if (o.b && o.b.b && typeof o.b.b === 'object') { var cb = K().chatBub(o.b.b); r.bub = { b: cb.b, s: cb.s, n: String(o.b.n || '').replace(/[<>]/g, '').slice(0, 14) }; }
    if (typeof o.l === 'string' && /^[a-z]{2,16}$/.test(o.l)) r.layout = o.l;
    r.tone = typeof o.o === 'string' && /^[a-z0-9]{2,12}$/.test(o.o) ? o.o : c.content.tone || 'mist';
    if (window.YWSurface && o.s) r.surface = window.YWSurface.clean(o.s);
    r.parts = K().partsOf(o.p);
    return r;
  }
  function describe(d) {
    var out = d.none ? ['介面回到系統配色原本的樣子'] : ['介面配色與字體'], t = d.theme; if (!d.none || d.quick || d.bub) out.push('聊天室與氣泡');
    if (d.wall || t.wallpaper) out.push('主畫面桌布'); if (t.icons) out.push('圖示'); if (t.statusbar) out.push('狀態欄'); if (d.tok.player && !d.none) out.push('播放器');
    if (d.surface && (d.surface.op != null || d.surface.blur != null || d.surface.acc)) out.push('面板與強調色');
    if (d.parts) out.push('按鈕、開關、卡片等元件');
    return out;
  }
  function preview(d) {
    var r = K().skinOf(d.tok, {}), wp = d.theme.wallpaper ? { bg: M().wallCss(d.theme.wallpaper), light: d.theme.wallpaper.light } : d.wall ? K().wallpaperOf(d.tok, r.T) : null;
    if (d.quick) r.skin.chat.active = false;
    var fake = { 'warmth.tokens': d.none ? null : JSON.stringify(d.tok), 'warmth.os.skin': d.none ? null : JSON.stringify(r.skin), 'warmth.wallpaper': wp ? JSON.stringify(wp) : get('warmth.wallpaper'), 'warmth.chat.look': d.bub || d.quick ? JSON.stringify(Object.assign({}, d.quick, d.bub ? { bub: { all: d.bub } } : {})) : null, 'warmth.ui.tone': d.tone, 'warmth.ui.surface': d.surface ? JSON.stringify(d.surface) : null };
    var pv = thumb(function (k) { return fake[k] || null; }), cw = parse(fake['warmth.wallpaper']); pv.w = String((cw && cw.bg) || ''); return pv;
  }
  /** 套用讀好的美化碼；先存「剛才的樣子」。中途有一項存不進去就整份退回 */
  function applyCode(d) {
    return capture('剛才的樣子', true).then(function (r) {
      var o = load(), ks = KEYS(), before = {}, full = '裝置空間不夠，沒有換，還是原本的樣子', own = 'warmth.chat.look';
      ks.forEach(function (k) { before[k] = get(k); });
      o.prev = r.slot; o.cur = null;
      if (!save(o)) return { ok: false, msg: '裝置空間不夠，沒辦法先存下現在的樣子，所以沒有換' };
      var fail = function (msg) { ks.forEach(function (k) { if (get(k) !== before[k]) { set(k, before[k]); poke(k); } }); M().iconsChanged(); return { ok: false, msg: msg || full }; };
      if (d.none) { if (!['warmth.theme', 'warmth.tokens', 'warmth.os.skin', 'warmth.player', 'warmth.bubbles'].every(function (k) { return set(k, keepOwn(k, null, get(k))); })) return fail(); }
      else { var a = K().apply(d.tok, { wallpaper: d.wall && !d.theme.wallpaper }); if (!a.ok) return fail(a.msg); }
      var b = M().apply('theme', d.theme, { title: '美化碼', parts: { tokens: false, tone: false }, noUndo: true }); if (!b.ok) return fail(b.msg);
      var L = parse(get(own)) || {}, sk = parse(get('warmth.os.skin')), ok = set('warmth.ui.tone', d.tone === 'mist' ? null : d.tone);
      if (d.quick) { L = quickIn(L, d.quick); if (sk && sk.chat && sk.chat.active) { sk.chat.active = false; ok = set('warmth.os.skin', JSON.stringify(sk)) && ok; } }
      if (d.bub) L.bub = Object.assign({}, L.bub, { all: d.bub }); else if (L.bub) { delete L.bub.all; if (!Object.keys(L.bub).length) delete L.bub; }
      if (d.quick || d.bub || get(own)) ok = set(own, JSON.stringify(L)) && ok;
      if (window.YWPreferences) ok = window.YWPreferences.chat.setLayout(d.layout || (d.theme.bubble && d.theme.bubble.style) || 'warmth') && ok;
      ok = set('warmth.ui.surface', d.surface ? JSON.stringify(d.surface) : null) && ok;
      ok = set('warmth.ui.parts', d.parts ? JSON.stringify(Object.assign({ v: 1 }, d.parts)) : null) && ok;
      if (!ok) return fail();
      ks.forEach(function (k) { if (get(k) !== before[k]) poke(k); });
      sweep();
      return { ok: true };
    });
  }

  // ---------- 畫面 ----------
  var host = null, opt = {}, wrap = null, sheet = null, busy = false;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; }
  function when(ms) { var d = new Date(ms), p = function (n) { return String(n).padStart(2, '0'); }; return d.getMonth() + 1 + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
  function toast(t) { if (opt.toast) opt.toast(t); else if (W.toast) W.toast(t); }
  function run(p, okMsg) {
    if (busy) return Promise.resolve(false); busy = true; if (host) host.setAttribute('aria-busy', 'true');
    return p.then(function (r) {
      busy = false; if (host) host.removeAttribute('aria-busy');
      if (!r.ok) { toast(r.msg || '沒有換成，再試一次'); draw(); return false; }
      if (opt.changed) opt.changed();
      toast(r.noPhoto ? '換好了；那張照片不在這台裝置，桌布維持現在的' : r.lost ? '存好了，但照片桌布存不進這台裝置，方案裡沒有那張照片' : okMsg); draw(); return true;
    }, function () { busy = false; if (host) host.removeAttribute('aria-busy'); toast('沒有成功，再試一次'); draw(); return false; });
  }
  function css() {
    if (document.getElementById('ls-css')) return Promise.resolve();
    return new Promise(function (res) { var l = document.createElement('link'), me = document.querySelector('script[src*="look-slots.js"]'); l.id = 'ls-css'; l.rel = 'stylesheet'; l.href = me ? me.src.replace('look-slots.js', 'look-slots.css') : 'look-slots.css'; l.onload = l.onerror = res; document.head.appendChild(l); });
  }
  function esc(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }
  function close() { if (sheet) sheet.close(); document.removeEventListener('keydown', esc, true); }
  function openSheet(html, label) {
    if (!wrap) { wrap = el('div', 'ls'); wrap.hidden = true; document.body.appendChild(wrap); sheet = W.ui.sheet(wrap, { prefix: 'ls', exitMs: 200 }); wrap.addEventListener('click', function (e) { if (e.target.dataset && e.target.dataset.a === 'close') close(); }); }
    sheet.open(html, '', label); document.addEventListener('keydown', esc, true);
    return function (s) { return wrap.querySelector(s); };
  }
  function nameSheet(title, note, val, ok, go) {
    var $ = openSheet('<h2></h2><p></p><input maxlength="12" autocomplete="off" aria-label="方案名稱" placeholder="取個名字"><div class="ls-act"><button type="button" class="n" data-a="close">取消</button><button type="button" class="p"></button></div>', title);
    $('h2').textContent = title; $('h2 + p').textContent = note; $('.p').textContent = ok; var i = $('input'); i.value = val; i.focus({ preventScroll: true }); i.select();
    var f = function () { var n = i.value.trim(); if (!n) { i.focus(); return; } close(); go(n); }; $('.p').onclick = f; i.onkeydown = function (e) { if (e.key === 'Enter' && !e.isComposing) f(); };
  }
  function menu(x) {
    var $ = openSheet('<h2></h2><p></p><div class="ls-list"><button type="button" class="a">換成這個樣子</button><button type="button" class="r">改名字</button><button type="button" class="u">用現在的樣子更新這一格</button><button type="button" class="d ls-bad">刪除</button></div>', x.n);
    $('h2').textContent = x.n; $('h2 + p').textContent = when(x.at) + ' 存的';
    $('.a').onclick = function () { close(); run(restore(x), '換上「' + x.n + '」'); };
    $('.r').onclick = function () { nameSheet('改名字', '最多 12 個字', x.n, '存好', function (n) { toast(rename(x.id, n) ? '改好了' : '沒存成功'); draw(); }); };
    $('.u').onclick = function () { close(); run(update(x.id), '「' + x.n + '」更新好了'); };
    $('.d').onclick = function (e) { var b = e.currentTarget; if (!b.dataset.y) { b.dataset.y = '1'; b.textContent = '確定刪除「' + x.n + '」'; return; } close(); toast(remove(x.id) ? '已刪除「' + x.n + '」' : '沒刪成功'); draw(); };
  }
  function shareSheet() {
    var r = encode(); if (!r.ok) { toast(r.msg); return; }
    var $ = openSheet('<h2>我的美化碼</h2><p>貼給朋友，對方就能換成一樣的配色、氣泡、圖示和字體。裡面沒有你的聊天、角色或帳號。</p><textarea readonly aria-label="美化碼"></textarea><p class="ls-msg"></p><div class="ls-act"><button type="button" data-a="close">關閉</button><button type="button" class="p">複製</button></div>', '我的美化碼'), ta = $('textarea');
    ta.value = r.code; if (r.photo) $('.ls-msg').textContent = '你的桌布或聊天背景是圖片，放不進美化碼，對方那邊會維持自己的。';
    $('.p').onclick = function (e) { var b = e.currentTarget, ok = function () { b.textContent = '已複製'; }, no = function () { ta.focus(); ta.select(); var y = false; try { y = document.execCommand('copy'); } catch (x) { y = false; } if (y) ok(); else $('.ls-msg').textContent = '這個瀏覽器不讓自動複製，請長按上面的文字複製。'; }; try { navigator.clipboard.writeText(r.code).then(ok, no); } catch (x) { no(); } };
  }
  function pasteSheet() {
    var d = null, $ = openSheet('<h2>貼上美化碼</h2><p>先看樣子，再決定要不要換。</p><textarea aria-label="美化碼" placeholder="WL1:…" maxlength="' + CODE_MAX * 2 + '"></textarea><p class="ls-msg" role="status"></p><div class="ls-pvw"></div><div class="ls-act"><button type="button" class="n" data-a="close">取消</button><button type="button" class="p" disabled>套用</button></div>', '貼上美化碼'), ta = $('textarea'), box = $('.ls-pvw');
    ta.focus({ preventScroll: true });
    ta.oninput = function () {
      box.replaceChildren(); d = ta.value.trim() ? decode(ta.value) : null; $('.p').disabled = !(d && d.ok);
      $('.ls-msg').textContent = d && !d.ok ? d.msg : ''; $('.ls-msg').classList.toggle('ls-bad', !!(d && !d.ok));
      if (!d || !d.ok) return;
      var v = el('div', 'ls-pv'), side = el('div'), ul = el('ul'); side.append(el('b', 't', '會換成這樣'), ul); describe(d).forEach(function (x) { ul.append(el('li', '', x)); });
      if (!d.wall && !d.theme.wallpaper) ul.append(el('li', '', '桌布維持你現在的'));
      ul.append(el('li', '', '各位 TA 的專屬設定不會動'));
      v.append(phone(preview(d)), side); box.append(v);
    };
    $('.p').onclick = function () { if (!d || !d.ok) return; close(); run(applyCode(d), '換好了；不喜歡可以按「換回去」'); };
  }
  function draw() {
    if (!host || !host.isConnected) return;
    var o = load(), h = o.cur ? rawHash() : '', box = document.createDocumentFragment();
    var t = el('div', 'ls-t', '整套方案'); t.append(el('span', '', o.list.length + '/' + MAX)); box.append(t, el('p', 'ls-d', '桌布、配色、字體、圖示和聊天氣泡一起存，點一下就換。各位 TA 的專屬設定不會動到。'));
    if (o.prev) { var p = el('div', 'ls-prev'), s = el('span', '', '剛才的樣子'), b = el('button', '', '換回去'); s.append(el('small', '', when(o.prev.at) + '')); b.onclick = function () { run(back(), '換回剛才的樣子了'); }; p.append(s, b); box.append(p); }
    var g = el('div', 'ls-grid');
    if (o.list.length < MAX) {
      var c0 = el('div', 'ls-c'), ad = el('button', 'ls-add'); ad.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>'; ad.append(el('span', '', '存下現在的樣子'));
      ad.onclick = function () { nameSheet('存下現在的樣子', opt.draft && opt.draft() ? '存的是已經套用到手機的樣子。你在工作室改的還沒按「套用」，不會算進去。' : '整支手機現在的樣子會存成一格。', '方案 ' + (load().list.length + 1), '存下來', function (n) { run(add(n), '已存成「' + n + '」'); }); };
      c0.append(ad); g.append(c0);
    }
    o.list.forEach(function (x) {
      var c = el('div', 'ls-c'), b = el('button', 'ls-pick'), m = el('button', 'ls-m'), on = !!o.cur && o.cur.id === x.id && o.cur.h === h, ph = phone(x.pv);
      b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', '換上「' + x.n + '」'); b.append(ph, el('span', 'ls-n', x.n), el('small', '', on ? '使用中' : when(x.at)));
      b.onclick = function () { if (on) { toast('現在就是「' + x.n + '」'); return; } run(restore(x), '換上「' + x.n + '」'); };
      m.setAttribute('aria-label', '「' + x.n + '」的更多選項'); m.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5.5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="18.5" cy="12" r="1.7"/></svg>'; m.onclick = function () { menu(x); };
      c.append(b, m); g.append(c);
      var ref = /yw-img:([a-z0-9]+)/.exec((x.pv && x.pv.w) || ''); if (ref) images({ k: { w: x.pv.w } }).then(function (im) { if (im[ref[1]]) { ph.style.background = 'url("' + im[ref[1]] + '") center / cover no-repeat'; } });
    });
    box.append(g, el('div', 'ls-t g', '美化碼'), el('p', 'ls-d', '一段文字，貼給朋友就能換成一樣的樣子。'));
    var cd = el('div', 'ls-code'), c1 = el('button', '', '做我的美化碼'), c2 = el('button', '', '貼上美化碼'); c1.onclick = shareSheet; c2.onclick = pasteSheet; cd.append(c1, c2); box.append(cd);
    host.replaceChildren(box);
  }
  /** 放進一個空的容器。o：{ toast(t), changed()＝外觀換了, draft()＝還有沒套用的修改 } */
  function mount(node, o) { if (!node || !M() || !K()) return false; opt = o || {}; if (host === node && node.childElementCount) { draw(); return true; } host = node; node.classList.add('ls-host'); css().then(draw); return true; }

  window.YWLookSlots = { MAX: MAX, mount: mount, load: load, add: add, update: update, rename: rename, remove: remove, restore: restore, back: back, capture: capture, encode: encode, decode: decode, applyCode: applyCode, strip: strip, keepOwn: keepOwn, close: close };
})();
