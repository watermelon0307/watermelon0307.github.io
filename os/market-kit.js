/* 應用中心的工具箱（不連網）：白名單整理、App 安全檢查、安裝、套用、已安裝清單。window.YWMarket
 *
 * 種類：app（我的 App）、theme（主題）、statusbar（狀態欄）、wallpaper（桌布）、icons（圖示包）、bubble（聊天氣泡）。
 * 白名單 SPEC 跟 supabase/functions/llm/index.ts 的 MARKET_SPEC、20261230_warmth_market.sql 的 warmth_market__shape 同一份：改一邊要改另外兩邊。
 *   上傳前：clean() 把不認得的欄位拿掉、型別不對的改掉（列在 notes 給使用者看）；後端再用同一份規則嚴格檢查一次。
 * App：一律放進 os/myapps.js 的沙盒跑（不能連網、沒有同源權限）；scanApp() 擋掉從外部網址載入東西與連網的寫法。
 *
 * 裝到哪裡（就是原本存這些東西的地方）：
 *   app        → 我的 App（warmth.myapps，os/myapps.js）
 *   theme      → 介面工作室的「我的方案」（warmth.schemes，最多 12 個），整包（含配色、桌布、圖示、氣泡、狀態欄）另存在 warmth.market.lib
 *   statusbar  → 我的狀態欄（warmth.home.statusbars，最多 20 個；os/statusbar.js）
 *   wallpaper  → 圖片桌布也放進主畫面桌布的「我的」（os/wall-lib.js）；漸層桌布存在 warmth.market.lib
 *   icons／bubble → warmth.market.lib
 * 套用（寫進各功能本來就在讀的設定，其他畫面會自己跟著換）：
 *   主題 tokens → warmth.theme＋warmth.tokens（介面工作室）；tone → warmth.ui.tone（系統配色，整支手機）；
 *   桌布 → warmth.wallpaper（主畫面）；圖示 → warmth.icons（os/icons.js）；氣泡 → warmth.wxtheme＋warmth.chat.look.style（聊天）；
 *   狀態欄 → warmth.home.statusbar（主畫面最上面那一條，os/statusbar.js）。套用前會先記一份，可以「復原上一次套用」。
 * 已安裝：warmth.market.installed { v:1, list:[{ key, src: cloud|pick, id, kind, title, ver, author, at, ref }] }
 */
(function () {
  'use strict';
  if (window.YWMarket) return;

  var KINDS = ['app', 'theme', 'statusbar', 'wallpaper', 'icons', 'bubble'];
  var KIND_N = { app: 'App', theme: '主題', statusbar: '狀態欄', wallpaper: '桌布', icons: '圖示包', bubble: '聊天氣泡' };
  var TPL = ['star-glass', 'warmth-original', 'mint-diary', 'strawberry-letter', 'midnight-dream', 'black-ribbon', 'liquid-aurora', 'neon-system', 'aether-grimoire', 'clear-sky', 'pink-fog', 'celadon', 'wisteria', 'apricot', 'ember', 'moonlight'];
  var TONES = ['mist', 'night', 'deep', 'graphite', 'auto', 'sakura', 'mint', 'violet', 'amber', 'ocean', 'aero', 'lagoon'];
  var TONE_N = { mist: '霧', night: '夜', deep: '深夜', graphite: '灰', auto: '跟隨系統', sakura: '粉', mint: '薄荷', violet: '紫藤', amber: '琥珀', ocean: '海藍', aero: '晴空水境', lagoon: '暮光潟湖' };
  var WX = ['', 'dune', 'moonlake', 'neonrain', 'sakura', 'seoul', 'y2k', 'strawberry', 'midnight', 'angel', 'velvet', 'archive', 'pixel', 'ocean', 'vapor', 'winter', 'choco', 'forest', 'aurora', 'ink', 'harbor', 'candy', 'crystal', 'backstage', 'cherry', 'aquafin', 'citrus', 'bamboo', 'orbital', 'mixtape', 'origami', 'morpho', 'catnap', 'breeze', 'nautical'];
  var CHAT = ['warmth', 'glass', 'letter', 'lace', 'pixel', 'rain', 'mono', 'green', 'sky', 'ink', 'butter', 'plane', 'lime', 'dusk', 'night', 'mint'];
  var ICON_STYLES = ['design', 'clay', 'jelly', 'pearl', 'plush', 'chrome', 'holo', 'glass', 'line', 'neon', 'duo', 'mono', 'sticker', 'paper', 'stitch', 'crayon', 'jirai', 'pixel', 'handdrawn', 'handdrawn2', 'dandadan', 'dandadan2', 'dream'];
  var SB = {
    layout: { e: ['split', 'center', 'left'] }, bg: { e: ['none', 'glass', 'solid', 'gradient'] }, bgColor: 'color', bgColor2: 'color', color: 'color',
    font: { e: ['sans', 'serif', 'mono', 'round', 'pixel'] }, size: { r: [0.85, 1.25] }, weight: { e: ['400', '600', '800'] }, radius: { r: [0, 20] },
    time: { e: ['24', '12', 'off'] }, seconds: 'bool', date: { e: ['off', 'md', 'week', 'full'] }, battery: { e: ['bar', 'num', 'heart', 'pill', 'off'] },
    signal: { e: ['bars', 'dots', 'off'] }, wifi: 'bool', text: { t: 16 }, emoji: { t: 4 }
  };
  var WALL = { type: { e: ['gradient', 'image'] }, colors: { a: 'color', min: 2, max: 4 }, angle: { r: [0, 360] }, image: { img: 450000 }, dim: { r: [0, 60] }, blur: { r: [0, 20] }, light: 'bool' };
  var ICONS = { style: { e: ICON_STYLES }, shape: { e: ['squircle', 'circle', 'square', 'drop', 'heart', 'star', 'cloud', 'blob', 'none'] }, deco: { e: ['none', 'bow', 'pearl', 'star', 'heart', 'crown', 'cross'] }, color: 'color?', scale: { r: [0.6, 1.35] }, gloss: { r: [0, 1] }, depth: { r: [0, 1] }, shadow: { r: [0, 1] }, label: 'bool' };
  var BUBBLE = { theme: { e: WX }, style: { e: CHAT }, mono: 'bool' };
  var TOKENS = {
    tpl: { e: TPL }, bg: 'color', surface: 'color', accent: 'color', accent2: 'color?', text: 'color',
    mat: { e: ['paper', 'glass', 'liquid', 'satin', 'tech', 'parchment'] }, mode: { e: ['auto', 'dark', 'light'] }, btn: { e: ['pill', 'round', 'square'] },
    font: 'id', fscale: { r: [0.9, 1.25] }, radius: { r: [0.5, 1.5] }, wBlur: { r: [0, 20] }, wDim: { r: [0, 60] }, wp: 'id',
    icon: { o: { style: { e: ['tint', 'glass', 'mono', 'line'] }, shape: { e: ['squircle', 'circle', 'square', 'drop'] }, size: { r: [0.8, 1.2] } } },
    desk: { o: { cols: { e: [4, 5] }, labels: 'bool', clock: { e: ['big', 'center', 'mini', 'card'] }, dock: { e: ['glass', 'solid', 'float', 'clear'] } } }
  };
  function top(schema, more, req) { var o = { schema: { fixed: schema }, schemaVersion: { fixed: 1 }, name: { t: 20 } }; Object.keys(more).forEach(function (k) { o[k] = more[k]; }); return { o: o, req: ['schema'].concat(req) }; }
  var SPEC = {
    app: { o: { schema: { fixed: 'warmth.app' }, schemaVersion: { fixed: 1 }, name: { t: 16 }, icon: { o: { emoji: { t: 8 }, color: 'color', png: { img: 60000, png: true } } }, version: { t: 16 }, html: { t: 150000 }, author: { t: 24 }, description: { t: 80 }, createdAt: { t: 40 }, updatedAt: { t: 40 } }, req: ['schema', 'html'] },
    theme: top('warmth.theme', { base: { e: TPL }, tokens: { o: TOKENS }, tone: { e: TONES }, wallpaper: { o: WALL, req: ['type'] }, icons: { o: ICONS }, bubble: { o: BUBBLE }, statusbar: { o: SB } }, ['tokens']),
    statusbar: top('warmth.statusbar', { style: { o: SB } }, ['style']),
    wallpaper: top('warmth.wallpaper', WALL, ['type']),
    icons: top('warmth.icons', ICONS, ['style']),
    bubble: top('warmth.bubble', BUBBLE, ['style'])
  };
  var FIELD_N = { tokens: '介面配色', tone: '系統配色', wallpaper: '桌布', icons: '圖示', bubble: '聊天氣泡', statusbar: '狀態欄', chat: '聊天室設定', player: '播放器', binds: '角色專屬設定', lens: '液態玻璃', saved: '自訂氣泡', chatFont: '聊天字體', w: '小組件開關' };

  // ---------- 白名單整理（寬鬆版：拿掉不認得的、改掉不對的，告訴使用者）----------
  function clean(kind, raw) {
    var spec = SPEC[kind], notes = [], errors = [];
    if (!spec) return { ok: false, content: null, notes: notes, errors: ['沒有這個種類'] };
    function nm(p) { var k = p.split('.').pop().replace(/\[\d+\]$/, ''); return FIELD_N[k] ? FIELD_N[k] + '（' + p + '）' : p; }
    function walk(v, s, path, req) {
      if (s === 'color' || s === 'color?') { if (s === 'color?' && v === '') return ''; if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) return v.toUpperCase(); notes.push(nm(path) + ' 不是色碼，拿掉了'); return undefined; }
      if (s === 'bool') { if (typeof v === 'boolean') return v; notes.push(nm(path) + ' 應該是開或關，拿掉了'); return undefined; }
      if (s === 'id') { if (typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,31}$/.test(v)) return v; notes.push(nm(path) + ' 的代號不認得，拿掉了'); return undefined; }
      if (s.fixed !== undefined) return s.fixed;
      if (s.e) { if (s.e.indexOf(v) >= 0) return v; notes.push(nm(path) + ' 的值不認得，拿掉了'); return undefined; }
      if (s.r) { var n = Number(v); if (typeof v !== 'number' || !isFinite(n)) { notes.push(nm(path) + ' 不是數字，拿掉了'); return undefined; } return Math.min(s.r[1], Math.max(s.r[0], n)); }
      if (s.t) {
        if (typeof v !== 'string') { if (typeof v === 'number') v = String(v); else { notes.push(nm(path) + ' 不是文字，拿掉了'); return undefined; } }
        var t = v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
        if (s.t <= 400) t = t.replace(/[<>]/g, '');
        if (t.length > s.t) { if (s.t >= 1000) { errors.push(nm(path) + ' 太大了（最多 ' + Math.round(s.t / 1000) + 'KB）'); return undefined; } t = Array.from(t).slice(0, s.t).join('').slice(0, s.t); }
        return t;
      }
      if (s.img) { if (v === '') return ''; var re = s.png ? /^data:image\/png;base64,[A-Za-z0-9+/=]+$/ : /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/; if (typeof v === 'string' && re.test(v) && v.length <= s.img) return v; notes.push(nm(path) + ' 不是可以用的圖（或太大），拿掉了'); return undefined; }
      if (s.a) { if (!Array.isArray(v)) { notes.push(nm(path) + ' 格式不對，拿掉了'); return undefined; } var arr = v.map(function (x, i) { return walk(x, s.a, path + '[' + i + ']'); }).filter(function (x) { return x !== undefined; }).slice(0, s.max); if (arr.length < s.min) { notes.push(nm(path) + ' 不夠 ' + s.min + ' 個，拿掉了'); return undefined; } return arr; }
      if (!v || typeof v !== 'object' || Array.isArray(v)) { notes.push(nm(path || '內容') + ' 格式不對，拿掉了'); return undefined; }
      var out = {}, skip = [];
      Object.keys(v).forEach(function (k) {
        if (!Object.prototype.hasOwnProperty.call(s.o, k) || k === '__proto__' || k === 'constructor' || k === 'prototype') { skip.push(k); return; }
        var x = walk(v[k], s.o[k], (path ? path + '.' : '') + k);
        if (x !== undefined) out[k] = x;
      });
      if (skip.length) notes.push((path ? nm(path) + ' 裡' : '') + '這些部分不會上傳：' + skip.slice(0, 6).map(function (k) { return FIELD_N[k] || k; }).join('、') + (skip.length > 6 ? '…' : ''));
      (s.req || []).forEach(function (k) { if (out[k] === undefined && s.o[k] && s.o[k].fixed !== undefined) out[k] = s.o[k].fixed; else if (out[k] === undefined) errors.push('少了 ' + nm((path ? path + '.' : '') + k)); });
      return out;
    }
    var content = walk(raw, spec, '');
    if (content && kind === 'app') { var sc = scanApp(content.html); errors = errors.concat(sc.errors); notes = notes.concat(sc.warns); }
    var w = content && (kind === 'wallpaper' ? content : kind === 'theme' ? content.wallpaper : null);
    if (w && w.type === 'image' && !w.image) { if (kind === 'wallpaper') errors.push('圖片桌布少了圖'); else { delete content.wallpaper; notes.push('桌布的圖不能用，主題不帶桌布'); } }
    if (w && w.type === 'gradient' && !w.colors) { if (kind === 'wallpaper') errors.push('漸層桌布少了顏色'); else { delete content.wallpaper; notes.push('桌布的顏色不對，主題不帶桌布'); } }
    var size = 0; try { size = new Blob([JSON.stringify(content)]).size; } catch (e) { size = JSON.stringify(content || {}).length; }
    if (size > 600000) errors.push('內容太大了（整份最多 600KB，現在約 ' + Math.round(size / 1024) + 'KB）');
    return { ok: !errors.length && !!content, content: content || null, notes: notes, errors: errors, size: size };
  }

  // ---------- App 安全檢查（跟後端 marketScanApp 同一份）----------
  function scanApp(html) {
    var h = String(html || ''), errors = [], warns = [];
    if (!h.trim()) errors.push('App 的程式是空的');
    if (h.length > 150000) errors.push('App 的程式超過 150KB');
    if (/<script\b[^>]*\ssrc\s*=/i.test(h)) errors.push('不能從外部載入腳本（<script src>）');
    if (/<(iframe|frame|object|embed|applet|base|portal)\b/i.test(h)) errors.push('不能放 iframe、object、embed、base');
    if (/<meta\b[^>]*http-equiv/i.test(h)) errors.push('不能用 meta http-equiv（重新導向、改安全規則）');
    if (/(src|href|action|formaction|poster|data|srcset|background)\s*=\s*["']?\s*(https?:)?\/\//i.test(h) || /url\(\s*["']?\s*(https?:)?\/\//i.test(h) || /@import/i.test(h)) errors.push('不能載入外部網址（圖片、樣式、字型、連結都要放在檔案裡）');
    if (/\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|RTCPeerConnection|importScripts|SharedWorker|serviceWorker)\b/i.test(h) || /\bimport\s*\(/i.test(h) || /new\s+Worker\b/i.test(h)) errors.push('不能連網或開背景程式（fetch、XMLHttpRequest、WebSocket、Worker…）');
    if (/\beval\s*\(|new\s+Function\b/.test(h)) warns.push('用了 eval／new Function：沙盒裡不能用，那段程式不會動');
    return { errors: errors, warns: warns };
  }

  // ---------- 本機存放 ----------
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* 略過 */ } }
  function parse(t, d) { try { var v = JSON.parse(t); return v == null ? d : v; } catch (e) { return d; } }
  function poke(k) { try { window.dispatchEvent(new StorageEvent('storage', { key: k })); } catch (e) { /* 舊瀏覽器 */ } }
  function uid(p) { return (p || 'm') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  var INST = 'warmth.market.installed', LIB = 'warmth.market.lib', UNDO = 'warmth.market.undo', SBLIST = 'warmth.home.statusbars', SBCUR = 'warmth.home.statusbar', HAND = 'warmth.market.handoff';

  function installed() { var o = parse(lsGet(INST), null); return o && Array.isArray(o.list) ? o.list.filter(function (x) { return x && x.key && KINDS.indexOf(x.kind) >= 0; }) : []; }
  function saveInstalled(a) { return lsSet(INST, JSON.stringify({ v: 1, list: a.slice(0, 200) })); }
  function findInst(key) { var a = installed(); for (var i = 0; i < a.length; i++) if (a[i].key === key) return a[i]; return null; }
  function lib() { var o = parse(lsGet(LIB), null); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; }
  function libSet(key, content) { var o = lib(); if (content == null) delete o[key]; else o[key] = content; if (lsSet(LIB, JSON.stringify(o))) return true; return false; }
  function sbList() { var a = parse(lsGet(SBLIST), []); return Array.isArray(a) ? a.filter(function (x) { return x && x.id && x.style; }) : []; }
  function sbSave(a) { return lsSet(SBLIST, JSON.stringify(a.slice(0, 20))); }
  function sbCurrent() { var o = parse(lsGet(SBCUR), null); return o && typeof o === 'object' ? o : null; }

  // ---------- 安裝 ----------
  // item：{ src: 'cloud'|'pick', id, kind, title, version, author, content }（content 已經是整理過的）
  function install(item) {
    var c = clean(item.kind, item.content);
    if (!c.ok) return { ok: false, msg: '這件作品不能安裝：' + c.errors.join('；') };
    var content = c.content, key = item.src + ':' + item.id, old = findInst(key), ref = old ? old.ref : '', r;
    if (item.kind === 'app') {
      var A = window.YWApps; if (!A) return { ok: false, msg: '我的 App 的程式沒有載入' };
      var ic = content.icon || {};
      r = A.save({ id: old && A.meta(old.ref) ? old.ref : null, name: content.name || item.title, emoji: ic.emoji, color: ic.color, icon: ic.png, html: content.html, author: content.author || item.author || '', desc: content.description || item.desc || '', home: false });
      if (!r.ok) return { ok: false, msg: r.msg };
      ref = r.id;
    } else if (item.kind === 'theme') {
      var sc = parse(lsGet('warmth.schemes'), []); if (!Array.isArray(sc)) sc = [];
      var tok = Object.assign({}, content.tokens); if (!tok.tpl) tok.tpl = content.base || 'star-glass';
      var d = new Date(), p2 = function (n) { return (n < 10 ? '0' : '') + n; };
      var entry = { id: old && sc.some(function (x) { return x && x.id === old.ref; }) ? old.ref : Date.now(), n: String(item.title || content.name || '主題').slice(0, 20), at: (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()), tok: tok, market: key };
      sc = [entry].concat(sc.filter(function (x) { return x && x.id !== entry.id; })).slice(0, 12);
      if (!lsSet('warmth.schemes', JSON.stringify(sc))) return { ok: false, msg: '裝置空間不夠，存不下這個主題' };
      ref = entry.id;
      if (!libSet(key, content)) return { ok: false, msg: '裝置空間不夠，存不下這個主題的桌布和其他設定' };
    } else if (item.kind === 'statusbar') {
      var L = sbList(), sid = old && L.some(function (x) { return x.id === old.ref; }) ? old.ref : uid('s');
      L = [{ id: sid, name: String(item.title || content.name || '狀態欄').slice(0, 20), style: content.style, src: key }].concat(L.filter(function (x) { return x.id !== sid; }));
      if (!sbSave(L)) return { ok: false, msg: '裝置空間不夠，存不下這個狀態欄' };
      ref = sid;
    } else {
      if (!libSet(key, content)) return { ok: false, msg: '裝置空間不夠，存不下這件作品' };
      ref = key;
      if (item.kind === 'wallpaper' && content.type === 'image' && window.WarmthWallLib && !old) { try { window.WarmthWallLib.add('home', content.image).catch(function () { /* 略過 */ }); } catch (e) { /* 略過 */ } }
    }
    var a = installed().filter(function (x) { return x.key !== key; });
    a.unshift({ key: key, src: item.src, id: item.id, kind: item.kind, title: String(item.title || '').slice(0, 30), ver: String(item.version || '1').slice(0, 16), author: String(item.author || '').slice(0, 24), at: Date.now(), ref: ref });
    saveInstalled(a);
    return { ok: true, key: key, ref: ref, updated: !!old, notes: c.notes };
  }
  // 拿掉（只拿掉市場的這份紀錄與它存的設定；正在套用的外觀不會被改回來）
  function uninstall(key) {
    var x = findInst(key); if (!x) return false;
    if (x.kind === 'app' && window.YWApps && x.ref) window.YWApps.remove(x.ref);
    if (x.kind === 'theme') { var sc = parse(lsGet('warmth.schemes'), []); if (Array.isArray(sc)) lsSet('warmth.schemes', JSON.stringify(sc.filter(function (s) { return !s || s.id !== x.ref; }))); }
    if (x.kind === 'statusbar') { sbSave(sbList().filter(function (s) { return s.id !== x.ref; })); var cur = sbCurrent(); if (cur && cur.id === x.ref) { lsSet(SBCUR, JSON.stringify({ v: 1, on: false })); poke(SBCUR); } }
    libSet(key, null);
    saveInstalled(installed().filter(function (y) { return y.key !== key; }));
    return true;
  }
  function contentOf(key) {
    var x = findInst(key); if (!x) return null;
    if (x.kind === 'statusbar') { var s = sbList().filter(function (y) { return y.id === x.ref; })[0]; return s ? { schema: 'warmth.statusbar', schemaVersion: 1, name: s.name, style: s.style } : null; }
    if (x.kind === 'app') { return window.YWApps ? window.YWApps.exportObj(x.ref) : null; }
    return lib()[key] || null;
  }

  // ---------- 套用 ----------
  const chatPrefs = window.YWPreferences.chat;
  var SNAP_KEYS = ['warmth.theme', 'warmth.tokens', 'warmth.ui.tone', 'warmth.wallpaper', 'warmth.icons', 'warmth.wxtheme', chatPrefs.keys.layout, SBCUR,
    'warmth.os.skin', 'warmth.chat.look', 'warmth.player', 'warmth.bubbles', 'warmth.ui.surface', 'warmth.ui.parts'];   // 後六個：算好的成品、聊天室自己的外觀、播放器、氣泡原稿（os/look-kit.js 套用時會一起換）、面板透明度與強調色（os/surface.js）
  function snapshot(label) {
    var o = { at: Date.now(), label: label, keys: {} }, n = 0;
    SNAP_KEYS.forEach(function (k) { var v = lsGet(k); o.keys[k] = v; n += v ? v.length : 0; });
    if (n > 1500000) { lsDel(UNDO); return false; }                       // 桌布照片太大：這次不記，免得把空間塞滿；更早的那一份也不能留，不然「復原」會回到別的樣子
    return lsSet(UNDO, JSON.stringify(o));
  }
  function canUndo() { var o = parse(lsGet(UNDO), null); return o && o.keys ? { at: o.at, label: o.label || '' } : null; }
  function undo() {
    var o = parse(lsGet(UNDO), null); if (!o || !o.keys) return false;
    Object.keys(o.keys).forEach(function (k) { if (SNAP_KEYS.indexOf(k) < 0) return; var v = window.YWLook.keepOwn(k, o.keys[k], lsGet(k)); if (v == null) lsDel(k); else lsSet(k, v); poke(k); });   // 各位 TA 的專屬設定照現在的留著
    iconsChanged();
    lsDel(UNDO);
    return true;
  }
  function iconsChanged() { try { var bc = new BroadcastChannel('warmth-icons'); bc.postMessage({ t: 'cfg' }); bc.close(); } catch (e) { /* 略過 */ } }
  function wallCss(w) {
    if (!w) return '';
    if (w.type === 'image' && w.image) return 'url("' + w.image + '") center / cover no-repeat';
    var c = (w.colors || []).filter(function (x) { return /^#[0-9a-f]{6}$/i.test(x); });
    if (c.length < 2) return '';
    return 'linear-gradient(' + Math.round(+w.angle || 160) + 'deg, ' + c.join(', ') + ')';
  }
  function lightOf(hex) { var h = String(hex || '').replace('#', ''); if (h.length !== 6) return false; var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16); return (r * 0.299 + g * 0.587 + b * 0.114) > 160; }
  var put = {
    // 跟介面工作室按「套用」是同一條路（字體、聊天室、播放器都會換）；主畫面桌布只在作品真的帶桌布時才換，由 put.wallpaper 處理
    tokens: function (tok, base) { var t = Object.assign({}, tok); if (!t.tpl) t.tpl = base || 'star-glass'; return window.YWLook.apply(t, { wallpaper: false }); },
    tone: function (k) { if (TONES.indexOf(k) < 0) return; if (k === 'mist') lsDel('warmth.ui.tone'); else lsSet('warmth.ui.tone', k); poke('warmth.ui.tone'); },
    wallpaper: function (w) {
      var bg = wallCss(w); if (!bg) return false;
      var light = typeof w.light === 'boolean' ? w.light : w.type === 'gradient' ? lightOf(w.colors[0]) && lightOf(w.colors[w.colors.length - 1]) : false;
      var ok = lsSet('warmth.wallpaper', JSON.stringify({ v: 2, id: w.type === 'image' ? 'upload' : 'market', bg: bg, blur: Math.round(+w.blur || 0), dim: Math.round(+w.dim || 0), orb: false, light: light }));
      poke('warmth.wallpaper'); return ok;
    },
    icons: function (ic) {
      var I = window.WarmthIcons, cur = I ? I.load() : parse(lsGet('warmth.icons'), {}) || {};
      var n = Object.assign({}, cur, { style: ic.style, shape: ic.shape || cur.shape, deco: ic.deco || 'none', color: ic.color || '', label: ic.label !== false });
      ['scale', 'gloss', 'depth', 'shadow'].forEach(function (k) { if (typeof ic[k] === 'number') n[k] = ic[k]; });
      if (I) I.save(n); else { lsSet('warmth.icons', JSON.stringify(n)); iconsChanged(); }
      poke('warmth.icons');
    },
    bubble: function (b) {
      var cur = parse(lsGet('warmth.wxtheme'), {}) || {};
      const previous = chatPrefs.layout();
      if (!chatPrefs.setLayout(b.style || 'warmth')) return false;
      if (!lsSet('warmth.wxtheme', JSON.stringify(Object.assign({ v: 1, chat: true, moments: true }, cur, { id: b.theme || '', mono: b.mono === true || !b.theme, follow: false })))) {
        chatPrefs.setLayout(previous);
        return false;
      }
      poke('warmth.wxtheme'); poke(chatPrefs.keys.layout);
      try { window.dispatchEvent(new CustomEvent('wxt:change')); } catch (e) { /* 略過 */ }
    },
    statusbar: function (style, id, name) { var ok = lsSet(SBCUR, JSON.stringify({ v: 1, on: true, id: id || '', name: name || '', style: style })); poke(SBCUR); return ok; }
  };
  // 套用一件作品（kind＋content）；parts：主題要套哪幾部分（沒給就全部）
  function apply(kind, content, opt) {
    opt = opt || {};
    var c = clean(kind, content); if (!c.ok) return { ok: false, msg: c.errors.join('；') };
    var x = c.content, done = [];
    if (kind === 'app') return { ok: false, msg: 'App 要用「打開」' };
    if (!opt.noUndo) snapshot(opt.title || KIND_N[kind]);   // 美化碼有自己的「剛才的樣子」（look-slots.js）
    if (kind === 'theme') {
      var P = opt.parts || {}, on = function (k) { return P[k] !== false; };
      if (on('tokens')) { var tk = put.tokens(x.tokens, x.base); if (!tk.ok) return { ok: false, msg: tk.msg }; done.push('介面配色'); }
      if (x.tone && on('tone')) { put.tone(x.tone); done.push('系統配色'); }
      if (x.wallpaper && on('wallpaper') && put.wallpaper(x.wallpaper) !== false) done.push('桌布');
      if (x.icons && on('icons')) { put.icons(x.icons); done.push('圖示'); }
      if (x.bubble && on('bubble')) { if (put.bubble(x.bubble)===false) return {ok:false,msg:'聊天氣泡儲存失敗，請核對已套用項目'}; done.push('聊天氣泡'); }
      if (x.statusbar && on('statusbar')) { put.statusbar(x.statusbar, opt.ref || '', opt.title || x.name); done.push('狀態欄'); }
    } else if (kind === 'statusbar') { if (!put.statusbar(x.style, opt.ref || '', opt.title || x.name)) return { ok: false, msg: '裝置空間不夠' }; done.push('狀態欄'); }
    else if (kind === 'wallpaper') { if (!put.wallpaper(x)) return { ok: false, msg: '這張桌布太大，存不下' }; done.push('桌布'); }
    else if (kind === 'icons') { put.icons(x); done.push('圖示'); }
    else if (kind === 'bubble') { if (put.bubble(x)===false) return {ok:false,msg:'聊天氣泡儲存失敗'}; done.push('聊天氣泡'); }
    lsSet('warmth.market.applied.' + kind, JSON.stringify({ key: opt.key || '', at: Date.now() }));
    return { ok: true, done: done };
  }
  function appliedKey(kind) { var o = parse(lsGet('warmth.market.applied.' + kind), null); return o && o.key ? o.key : ''; }
  function statusbarOff() { lsSet(SBCUR, JSON.stringify({ v: 1, on: false })); poke(SBCUR); }

  // ---------- 把「現在的樣子」做成可以上傳的內容 ----------
  function currentTheme() {
    var tok = parse(lsGet('warmth.tokens'), null), th = lsGet('warmth.theme') || '';
    if (tok && typeof tok === 'object') tok = window.YWLook.shareTok(tok);
    if (!tok || typeof tok !== 'object') tok = TPL.indexOf(th) >= 0 ? { tpl: th } : window.YWLook.shareTok(window.YWLook.fromTpl('warmth'));   // 沒套過主題：分享的就是原本的霧白，不是星夜玻璃
    var o = { schema: 'warmth.theme', schemaVersion: 1, name: '我的主題', base: TPL.indexOf(tok.tpl) >= 0 ? tok.tpl : 'star-glass', tokens: tok };
    var tone = lsGet('warmth.ui.tone') || 'mist'; if (TONES.indexOf(tone) >= 0) o.tone = tone;
    var w = currentWallpaper(); if (w && w.type === 'gradient') o.wallpaper = { type: 'gradient', colors: w.colors, angle: w.angle };
    var ic = currentIcons(); if (ic) o.icons = ic;
    var b = currentBubble(); if (b) o.bubble = b;
    var sb = sbCurrent(); if (sb && sb.on && sb.style) o.statusbar = sb.style;
    return o;
  }
  function currentWallpaper() {
    var o = parse(lsGet('warmth.wallpaper'), null); if (!o || typeof o.bg !== 'string') return null;
    var m = /^url\("(data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/=]+)"\)/.exec(o.bg);
    if (m) return { type: 'image', image: m[1], dim: Math.min(60, +o.dim || 0), blur: Math.min(20, +o.blur || 0), light: o.light === true };
    var g = /^linear-gradient\(\s*(\d+)deg\s*,\s*(#[0-9a-f]{6}(?:\s*,\s*#[0-9a-f]{6}){1,3})\s*\)$/i.exec(o.bg.trim());
    if (g) return { type: 'gradient', angle: Math.min(360, +g[1]), colors: g[2].split(/\s*,\s*/).map(function (x) { return x.toUpperCase(); }) };
    return null;
  }
  function currentIcons() { var o = window.WarmthIcons ? window.WarmthIcons.load() : parse(lsGet('warmth.icons'), null); if (!o || !o.style) return null; var r = { style: o.style, shape: o.shape, deco: o.deco || 'none', color: o.color || '', label: o.label !== false }; ['scale', 'gloss', 'depth', 'shadow'].forEach(function (k) { if (typeof o[k] === 'number') r[k] = o[k]; }); return r; }
  function currentBubble() { var w = parse(lsGet('warmth.wxtheme'), null) || {}, st = chatPrefs.layout(); return { theme: WX.indexOf(w.id || '') >= 0 ? (w.id || '') : '', style: CHAT.indexOf(st) >= 0 ? st : 'warmth', mono: w.mono === true }; }

  // ---------- 別的畫面要上傳東西過來：先放一份，再打開 Market.html#upload ----------
  function handoff(o) { return lsSet(HAND, JSON.stringify(Object.assign({ at: Date.now() }, o))); }
  function takeHandoff() { var o = parse(lsGet(HAND), null); lsDel(HAND); return o && Date.now() - (o.at || 0) < 10 * 60000 ? o : null; }
  function device() { var d = lsGet('warmth.market.dev'); if (!/^[a-z0-9]{16,40}$/.test(d || '')) { d = (Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2) + Date.now().toString(36)).slice(0, 24); lsSet('warmth.market.dev', d); } return d; }

  window.YWMarket = {
    KINDS: KINDS, KIND_N: KIND_N, TONE_N: TONE_N, SPEC: SPEC, WX: WX, CHAT: CHAT,
    SNAP_KEYS: SNAP_KEYS, iconsChanged: iconsChanged, clean: clean, scanApp: scanApp, install: install, uninstall: uninstall, installed: installed, findInst: findInst, contentOf: contentOf,
    apply: apply, appliedKey: appliedKey, canUndo: canUndo, undo: undo, wallCss: wallCss,
    sbList: sbList, sbCurrent: sbCurrent, sbSave: sbSave, statusbarOff: statusbarOff,
    currentTheme: currentTheme, currentWallpaper: currentWallpaper, currentIcons: currentIcons, currentBubble: currentBubble,
    handoff: handoff, takeHandoff: takeHandoff, device: device, uid: uid
  };
})();
