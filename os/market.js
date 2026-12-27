/* 應用中心（os/Market.html）的畫面：探索（官方精選＋玩家分享）、已安裝、我的上傳，以及詳情、上傳、檢舉、狀態欄編輯的底部面板。
 * 資料：官方精選 window.YWMarketPicks（離線）、玩家分享 window.WarmthMarket（連網）；安裝與套用 window.YWMarket（os/market-kit.js）。
 * 從別的畫面帶東西來上傳：Market.html#upload=app:<App id>、#upload（讀 YWMarket.takeHandoff()）、#sb（打開狀態欄編輯）。 */
(function () {
  'use strict';
  var W = window.WOS || {}, K = window.YWMarket, P = window.YWMarketPicks, API = window.WarmthMarket, APPS = window.YWApps, SBR = window.YWStatusBar;
  var $ = function (id) { return document.getElementById(id); };
  function editionTitle() {
    var lang;
    try { lang=window.top.WarmthI18n?.lang?.() || localStorage.getItem('warmth.lang'); } catch (_) {}
    var label=document.querySelector('[data-m="sdk"] b');
    if(label)label.textContent=({'zh-Hans':'已审核应用',ja:'審査済みアプリ',ko:'승인된 앱',en:'Reviewed apps'})[lang] || '已審核應用';
  }
  editionTitle();
  document.addEventListener('warmth:lang',editionTitle);
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function hex(c, d) { return /^#[0-9a-f]{6}$/i.test(String(c || '')) ? String(c) : d; }
  function okImg(u) { return typeof u === 'string' && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(u) ? u : ''; }
  function nf(n) { n = +n || 0; return n >= 10000 ? (n / 10000).toFixed(1) + '萬' : String(n); }
  function kb(n) { n = +n || 0; return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; }
  var tT = 0;
  function toast(m) { var t = $('mk-toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { t.classList.remove('on'); }, 2600); }
  function go(page) { try { if (W.go) W.go(page); else location.href = page; } catch (e) { location.href = page; } }

  // 介面工作室的 16 套主題的基本色（預覽用；跟 os/Studio.dc.html 的 TPL 一樣）
  var TPLC = {
    'star-glass': ['#0B1026', '#18204A', '#6FB4FF', '#EAF1FF'], 'warmth-original': ['#F4F0EA', '#FFFCF8', '#AE8275', '#453C39'], 'mint-diary': ['#E4F0E8', '#FAFFFC', '#609C86', '#304D42'],
    'strawberry-letter': ['#F9E6EF', '#FFF9FC', '#C97F9F', '#674254'], 'midnight-dream': ['#1D2030', '#2C3144', '#9C90DA', '#EFECFA'], 'black-ribbon': ['#231F29', '#37303C', '#D58DAF', '#F4E7F0'],
    'liquid-aurora': ['#DCE3F4', '#F1EDF8', '#938CCA', '#42425F'], 'neon-system': ['#111525', '#212B40', '#8178F5', '#EBEFFF'], 'aether-grimoire': ['#E8DFC9', '#FCF5E4', '#A1834C', '#58462D'],
    'clear-sky': ['#EAF2FD', '#FFFFFF', '#4D8EF0', '#22324D'], 'pink-fog': ['#FBEFF5', '#FFFFFF', '#D86FA5', '#5A3550'], celadon: ['#E3F1EC', '#F7FCFA', '#3F9A84', '#22463D'],
    wisteria: ['#F1ECFB', '#FDFBFF', '#8A6FD8', '#3D3360'], apricot: ['#FFF3EA', '#FFFDFB', '#E07D5A', '#5A3A2C'], ember: ['#1A1210', '#2A1E1A', '#F08A4B', '#F6E6DC'], moonlight: ['#1E2330', '#2B3244', '#C9D3FF', '#EEF1FA']
  };
  var KN = K.KIND_N, KINDS = [['', '全部']].concat(K.KINDS.map(function (k) { return [k, KN[k]]; }));
  var REPORTS = [['malware', '偷資料、惡意程式'], ['sexual', '色情或露骨'], ['minor', '涉及未成年'], ['hate', '仇恨或歧視'], ['harass', '騷擾、霸凌'], ['spam', '廣告、洗版'], ['privacy', '洩露個人資料'], ['copyright', '抄襲、侵權'], ['other', '其他']];
  var ST = { pending: ['審核中', 'wait'], approved: ['已上架', 'ok'], rejected: ['被退回', 'bad'], hidden: ['已下架', 'bad'] };
  var S = { tab: 'explore', kind: '', sort: 'hot', q: '', cloud: null, cloudErr: null, busy: false, more: false, mine: null, mineErr: null, signed: false, sheet: null, run: null, cache: {} };

  var activeOwner = API.owner(), reads = Object.create(null), focusTimer;
  function cancelRead(key) {
    if (reads[key]) reads[key].abort();
    delete reads[key];
  }
  function beginRead(key) {
    cancelRead(key);
    var c = reads[key] = new AbortController();
    return c.signal;
  }
  function cancelAllReads() { clearTimeout(qT); Object.keys(reads).forEach(cancelRead); }
  function changeOwner() {
    if (activeOwner === API.owner()) return;
    activeOwner = API.owner();
    cancelAllReads(); ++seq;
    if (S.sheet) close();
    cur = null; S.cache = {}; S.mine = S.cloud = S.cloudErr = S.mineErr = null;
    S.busy = S.more = S.signed = false;
    S.q = $('mk-q').value = ''; $('mk-mine').textContent = ''; $('mk-installed').textContent = '';
    $('mk-cloud').textContent = '';
    tab('explore'); loadCloud(false);
  }
  // ---------- 預覽圖 ----------
  function themeCols(c) {
    var t = (c && c.tokens) || {}, b = TPLC[t.tpl] || TPLC[c && c.base] || TPLC['star-glass'];
    return { bg: hex(t.bg, b[0]), sf: hex(t.surface, b[1]), ac: hex(t.accent, b[2]), tx: hex(t.text, b[3]) };
  }
  function lumi(h) { h = String(h || '#000000').slice(1); return (parseInt(h.slice(0, 2), 16) * 0.299 + parseInt(h.slice(2, 4), 16) * 0.587 + parseInt(h.slice(4, 6), 16) * 0.114) / 255; }
  function sbBack(style) { var c = hex(style && style.color, '#FFFFFF'); return lumi(c) > 0.6 ? 'linear-gradient(160deg,#2A3350,#5B6B9A)' : 'linear-gradient(160deg,#F4F7FB,#D9E2F0)'; }
  function iconImgs(cfg, n) {
    var I = window.WarmthIcons;
    if (!I) return '';
    var c; try { c = I.clean(cfg); } catch (e) { return ''; }
    return ['chat', 'music', 'photos', 'settings'].slice(0, n || 4).map(function (a) { var u = ''; try { u = I.url(a, c); } catch (e) { u = ''; } return u ? '<img src="' + esc(u) + '" alt="">' : '<i></i>'; }).join('');
  }
  function bubbleCols(b) {
    var X = window.WXT, t = X && b && b.theme ? X.get(b.theme) : null;
    if (t) {
      var bg = t.dark ? 'linear-gradient(160deg,' + t.p.bg0 + ',' + t.p.bg1 + ')' : 'linear-gradient(160deg,' + t.p.bg0 + ',' + t.p.bg1 + ')';
      return { bg: bg, me: t.chat.mine[0], meInk: t.chat.mine[1], th: t.chat.theirs[0], thInk: t.chat.theirs[1] };
    }
    var st = (b && b.style) || 'warmth', M = { green: ['#95EC69', '#111111', '#EDEDED'], sky: ['#3E8EF7', '#FFFFFF', '#EEF3FA'], ink: ['#222222', '#FFFFFF', '#F4F4F4'], butter: ['#FFE45C', '#3A3000', '#FFF9E0'], plane: ['#EFFDDE', '#1B2A12', '#DCEBF7'], lime: ['#06C755', '#FFFFFF', '#E9EEF2'], dusk: ['#8A5CF5', '#FFFFFF', '#F2EEF8'], night: ['#3C4A6B', '#FFFFFF', '#1A2133'], mint: ['#D9FDD3', '#13261A', '#EFEAE2'] }[st] || ['#6F8FD8', '#FFFFFF', '#EEF2F8'];
    return { bg: M[2], me: M[0], meInk: M[1], th: '#FFFFFF', thInk: '#27313D' };
  }
  function safeBg(v) { return /^(#[0-9a-f]{6}|rgba?\([\d.,\s%]+\)|linear-gradient\([#\w\d.,\s%()-]+\))$/i.test(String(v || '')) ? String(v) : '#EEF2F8'; }
  // it：{ kind, content?（完整）, peek?（雲端清單的小看板）, preview? }
  function art(it, cls) {
    var c = it.content || null, pk = it.peek || {}, k = it.kind, pv = okImg(it.preview), h = '', bg = '';
    if (k === 'app') {
      var ic = (c && c.icon) || pk || {}, col = hex(ic.color, '#8FB8FF'), png = c && c.icon && /^data:image\/png;base64,/.test(c.icon.png || '') ? c.icon.png : '';
      bg = 'linear-gradient(160deg,' + col + '33,' + col + '66)';
      h = '<span class="mk-emoji" style="background:linear-gradient(150deg,' + col + ',' + col + 'CC)">' + (png ? '<img src="' + esc(png) + '" alt="">' : esc(Array.from(String(ic.emoji || '✨')).slice(0, 2).join(''))) + '</span>';
      if (pv && cls === 'big') { bg = 'url("' + pv + '") center / cover no-repeat'; h = ''; }
    } else if (k === 'theme') {
      var tc = c ? themeCols(c) : { bg: hex(pk.bg, '#0B1026'), sf: hex(pk.surface, '#18204A'), ac: hex(pk.accent, '#6FB4FF'), tx: hex(pk.text, '#EAF1FF') };
      var wall = c && c.wallpaper ? K.wallCss(c.wallpaper) : pk.wall ? K.wallCss({ type: 'gradient', colors: pk.wall.colors, angle: pk.wall.angle }) : '';
      var tone = (c && c.tone) || pk.tone;
      bg = 'linear-gradient(160deg,' + tc.sf + ',' + tc.bg + ')';
      h = '<div class="mk-phone" style="background:' + (wall || tc.bg) + '">' + (c && c.statusbar && SBR ? '<div class="mk-psb">' + SBR.html(c.statusbar) + '</div>' : '<div style="height:12px"></div>') +
        '<div class="mk-pc" style="background:' + tc.sf + '"><i style="width:60%;background:' + tc.tx + '"></i><i style="width:36%;background:' + tc.ac + '"></i></div>' +
        '<div class="mk-pi">' + (c && c.icons && cls === 'big' ? iconImgs(c.icons, 4) : '<i style="background:' + tc.ac + '"></i><i style="background:' + tc.sf + '"></i><i style="background:' + tc.ac + '99"></i><i style="background:' + tc.sf + '"></i>') + '</div></div>' +
        (tone ? '<span class="mk-tone">系統配色・' + esc(K.TONE_N[tone] || tone) + '</span>' : '');
      if (pv && cls === 'big') { bg = 'url("' + pv + '") center / cover no-repeat'; h = ''; }
    } else if (k === 'statusbar') {
      var style = (c && c.style) || pk.style || {};
      bg = sbBack(style);
      h = '<div class="mk-sbart">' + (SBR ? SBR.html(style) : '') + '</div>';
    } else if (k === 'wallpaper') {
      var w = c ? c : { type: pk.type, colors: pk.colors, angle: pk.angle };
      bg = K.wallCss(w) || (pv ? 'url("' + pv + '") center / cover no-repeat' : 'linear-gradient(160deg,#C9D3E6,#8FA0C2)');
      var lt = w.type === 'gradient' && w.colors ? lumi(w.colors[0]) > 0.6 : false;
      h = '<span class="mk-wallclock" style="color:' + (lt ? '#2A3350' : '#FFFFFF') + '">09:41</span>' + (w.type === 'image' && !c && !pv ? '<span class="mk-tone">圖片桌布</span>' : '');
    } else if (k === 'icons') {
      var cfg = c || pk;
      bg = 'linear-gradient(160deg,#EEF2F8,#D6DEEC)';
      h = '<div class="mk-icons">' + (iconImgs(cfg, cls === 'row' ? 4 : 4) || '<i></i><i></i><i></i><i></i>') + '</div>';
    } else if (k === 'bubble') {
      var bc = bubbleCols(c || pk);
      bg = safeBg(bc.bg);
      h = '<div class="mk-bub"><span class="th" style="background:' + safeBg(bc.th) + ';color:' + safeBg(bc.thInk) + '">今天過得好嗎？</span><span class="me" style="background:' + safeBg(bc.me) + ';color:' + safeBg(bc.meInk) + '">還不錯，想你了</span></div>';
    }
    return '<div class="mk-art' + (cls ? ' ' + cls : '') + '" style="background:' + bg.replace(/"/g, '&quot;') + '" aria-hidden="true">' + h + '</div>';
  }

  // ---------- 卡片 ----------
  function pickItem(p) { return { src: 'pick', id: p.id, kind: p.kind, title: p.title, desc: p.desc, tags: p.tags || [], version: p.version, author: p.author, content: p.content }; }
  function cloudItem(x) { return { src: 'cloud', id: x.id, kind: x.kind, title: x.title, desc: x.descr || '', tags: x.tags || [], version: x.version, author: x.author_name || '玩家', author_tag: x.author_tag, peek: x.peek, preview: x.preview, size: x.size, downloads: x.downloads, likes: x.likes, liked: x.liked, mine: x.mine, status: x.status, note: x.review_note, rights:x.rights, previousId:x.previous_id, at: x.created_at }; }
  function keyOf(it) { return it.src + ':' + it.id; }
  function card(it) {
    var inst = K.findInst(keyOf(it)), st = it.src === 'cloud' && it.status && it.status !== 'approved' ? ST[it.status] : null;
    var badge = st ? '<span class="mk-badge ' + st[1] + '">' + st[0] + '</span>' : inst ? '<span class="mk-badge ok">已安裝</span>' : '';
    S.cache[keyOf(it)] = it;
    return '<button type="button" class="mk-card" data-open="' + esc(keyOf(it)) + '" aria-label="' + esc(KN[it.kind] + '：' + it.title) + '">' + art(it) + badge +
      '<div class="mk-cb"><b>' + esc(it.title) + '</b><div class="mk-meta"><span class="mk-k">' + esc(KN[it.kind]) + '</span><span>' + esc(it.author || '') + '</span>' +
      (it.src === 'cloud' ? '<span>↓' + nf(it.downloads) + '</span><span>♥' + nf(it.likes) + '</span>' : '') + '</div></div></button>';
  }
  function match(it) {
    if (S.kind && it.kind !== S.kind) return false;
    var q = S.q.trim().toLowerCase(); if (!q) return true;
    return [it.title, it.desc, it.author, (it.tags || []).join(' '), KN[it.kind]].join(' ').toLowerCase().indexOf(q) >= 0;
  }

  // ---------- 內建 App（以前在主畫面上的；取得後才放回主畫面，見 os/market-builtin.js） ----------
  var BI = window.YWBuiltin;
  function biIcon(x) {
    var I = window.WarmthIcons, u = '';
    try { u = I ? I.url(x.id) : ''; } catch (e) { u = ''; }
    var a = I && I.APPS && I.APPS[x.id], c = (a && a.c) || ['#DDE8FF', '#8F7BFF'];
    if (!u && x.img) u = x.img;   // 預設（設計款）圖示沒有圖檔：有自己圖示的用自己的，其他畫線條圖示
    return '<span class="mk-biic" style="background:linear-gradient(150deg,' + c[0] + ',' + c[1] + ')">' + (u ? '<img src="' + esc(u) + '" alt="">'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + esc((a && a.d) || '') + '"/></svg>') + '</span>';
  }
  function biRow(x, full) {
    var on = BI.has(x.id);
    if (x.pack) return packRow(x, on);
    return '<div class="mk-bir">' + biIcon(x) + '<div class="mk-rb"><b>' + esc(x.n) + '</b><span class="mk-note">' + esc(x.s) + '</span>' +
      (full ? '<span class="mk-note">' + x.tags.map(function (t) { return '#' + esc(t); }).join(' ') + '</span>' : '') + '</div>' +
      '<div class="mk-bia">' + (on ? '<button type="button" class="mk-mini p" data-bi="open" data-id="' + x.id + '">打開</button><button type="button" class="mk-mini bad" data-bi="del" data-id="' + x.id + '" aria-label="從主畫面移除' + esc(x.n) + '">移除</button>'
        : '<button type="button" class="mk-mini p" data-bi="get" data-id="' + x.id + '" aria-label="取得' + esc(x.n) + '">取得</button>') + '</div></div>';
  }
  // 組合包：一次取得好幾個 App。取得後點圖示直接打開
  function packRow(x, on) {
    return '<div class="mk-pack" id="mk-' + x.id + '"><div class="mk-pack-h"><div class="mk-rb"><small class="mk-feat-en" data-no-hans>' + esc(x.en) + '</small><b>' + esc(x.n) + '</b><span class="mk-note">' + esc(on ? '已解鎖，點圖示就能打開。移除組合包仍會保留資料。' : x.s) + '</span></div>' +
      (on ? '<button type="button" class="mk-mini bad" data-bi="del" data-id="' + x.id + '" aria-label="從主畫面移除' + esc(x.n) + '">移除</button>' : '<button type="button" class="mk-mini p" data-bi="get" data-id="' + x.id + '" aria-label="解鎖' + esc(x.n) + '">解鎖</button>') + '</div>' +
      '<div class="mk-pack-a">' + x.pack.map(function (p) { return '<button type="button" data-bi="open" data-id="' + x.id + '" data-href="' + esc(p[2]) + '"' + (on ? '' : ' disabled') + '>' + biIcon({ id: p[0] }) + '<span>' + esc(p[1]) + '</span></button>'; }).join('') + '</div></div>';
  }
  function drawBuiltin() {
    var el = $('mk-bi'); if (!el || !BI) return;
    var q = S.q.trim().toLowerCase(), a = BI.LIST.filter(function (x) { return !x.feat && (!S.kind || S.kind === 'app') && (!q || [x.n, x.s, x.tags.join(' ')].join(' ').toLowerCase().indexOf(q) >= 0); });
    el.innerHTML = a.length ? '<h2 class="mk-h2"><span>WARMTH 內建 App</span><small>免費・取得後放到主畫面</small></h2><div class="mk-list mk-bil">' + a.map(function (x) { return biRow(x, false); }).join('') + '</div>' : '';
  }
  // 官方推薦：「官方精選」最上面那張大卡。2026-12 起是內建的時光研究所（market-builtin.js 標 feat 的那一個），取代原本的單檔番茄鐘
  function drawFeat() {
    var el = $('mk-feat'); if (!el) return;
    var x = BI && BI.LIST.filter(function (y) { return y.feat; })[0], q = S.q.trim().toLowerCase();
    if (!x || (S.kind && S.kind !== 'app') || (q && [x.n, x.en || '', x.s, x.tags.join(' ')].join(' ').toLowerCase().indexOf(q) < 0)) { el.innerHTML = ''; return; }
    var on = BI.has(x.id);
    el.innerHTML = '<div class="mk-feat"><span class="mk-feat-k">官方推薦</span>' +
      '<div class="mk-feat-h">' + biIcon(x) + '<div class="mk-rb">' + (x.en ? '<small class="mk-feat-en" data-no-hans>' + esc(x.en) + '</small>' : '') + '<b>' + esc(x.n) + '</b><span class="mk-note">' + x.tags.map(function (t) { return '#' + esc(t); }).join(' ') + '</span></div></div>' +
      '<p class="mk-feat-s">' + esc(x.s) + '</p>' +
      '<div class="mk-feat-a">' + (on ? '<button type="button" class="mk-mini p" data-bi="open" data-id="' + x.id + '">打開</button><button type="button" class="mk-mini bad" data-bi="del" data-id="' + x.id + '" aria-label="從主畫面移除' + esc(x.n) + '">移除</button><span class="mk-note">已經放在主畫面上</span>'
        : '<button type="button" class="mk-mini p" data-bi="get" data-id="' + x.id + '" aria-label="取得' + esc(x.n) + '">免費取得</button><span class="mk-note">取得後放到主畫面，還能加小組件</span>') + '</div></div>';
  }
  function biAct(act, id, href) {
    var x = BI && BI.get(id); if (!x) return;
    if (act === 'open') { if (!BI.has(id) || (x.pack && !x.pack.some(function (p) { return p[2] === href; }))) return; go(x.href || href); return; }
    if (act === 'get') { if (BI.add(id)) toast(x.pack ? '已解鎖「' + x.n + '」，在主畫面最後一頁的資料夾裡' : '已取得「' + x.n + '」，放在主畫面最後一頁；可以拖到別的 App 上合成資料夾'); else toast('存不下來，可能是空間滿了'); }
    if (act === 'del') { if (!BI.remove(id)) { toast('無法儲存變更，請稍後再試'); return; } toast('已從主畫面移除「' + x.n + '」，資料仍會保留'); }
    drawBuiltin(); drawFeat(); if (S.tab === 'installed') drawInstalled();
  }

  // ---------- 探索 ----------
  function drawKinds() { $('mk-kinds').innerHTML = KINDS.map(function (k) { return '<button type="button" data-kind="' + k[0] + '" aria-pressed="' + (S.kind === k[0]) + '">' + k[1] + '</button>'; }).join(''); }
  function drawSort() { Array.prototype.forEach.call($('mk-sort').children, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-s') === S.sort)); }); }
  function drawPicks() {
    drawBuiltin(); drawFeat();
    var a = P.list.map(pickItem).filter(match);
    $('mk-picks').innerHTML = a.length ? a.map(card).join('') : '<p class="mk-state mk-empty">官方精選裡沒有符合的作品，換個關鍵字試試。</p>';
  }
  function cloudState(e) {
    var c = e && e.code, t = c === 'nocloud' ? ['這個版本沒有連上餘溫雲端', '官方精選還是可以直接安裝。'] : c === 'offline' ? ['現在連不上應用中心', '檢查網路後再試一次；官方精選不用網路也能裝。'] :
      c === 'not_ready' ? ['玩家分享還沒開通', '伺服器還沒有應用中心的功能（營運要先更新後端）。官方精選可以先用。'] : ['讀不到玩家分享', (e && e.message) || ''];
    return '<div class="mk-state"><b>' + esc(t[0]) + '</b>' + esc(t[1]) + (c === 'nocloud' || c === 'not_ready' ? '' : '<br><button type="button" class="wk-btn-ghost" data-m="retry">再試一次</button>') + '</div>';
  }
  function drawCloud() {
    var el = $('mk-cloud');
    if (S.cloudErr) { el.innerHTML = cloudState(S.cloudErr); return; }
    if (!S.cloud) { el.innerHTML = '<div class="mk-state">讀取中…</div>'; return; }
    el.innerHTML = S.cloud.length ? '<div class="mk-grid">' + S.cloud.map(card).join('') + '</div>' + (S.more ? '<button type="button" class="wk-btn-ghost mk-more" data-m="more"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? '讀取中…' : '再多看一些') + '</button>' : '')
      : '<div class="mk-state"><b>' + (S.q || S.kind ? '沒有符合的作品' : '還沒有人分享') + '</b>做好的 App、主題、狀態欄，可以按右上角的上傳分享給大家。</div>';
  }
  var qT = 0, seq = 0;
  function loadCloud(more) {
    clearTimeout(qT);
    if (more && (S.busy || !S.more)) return;
    var my = ++seq, signal = beginRead('cloud'), el = $('mk-cloud');
    var next = el.querySelector('[data-m="more"]');
    if (!more) {
      for (var old of S.cloud || []) if (S.cache[keyOf(old)] === old) delete S.cache[keyOf(old)];
      S.offset = 0; S.cloud = null; S.cloudErr = null; drawCloud();
    } else if (next) { next.disabled = true; next.textContent = '讀取中…'; }
    S.busy = true;
    API.list({ kind:S.kind, sort:S.sort, q:S.q.trim(), offset:S.offset, limit:20, signal:signal }).then(function (r) {
      if (signal.aborted || my !== seq) return;
      var seen = new Set((S.cloud || []).map(keyOf));
      var a = r.list.map(cloudItem).filter(function (it) { var k = keyOf(it); if (seen.has(k)) return false; seen.add(k); return true; });
      S.signed = !!r.signedIn; S.cloud = (S.cloud || []).concat(a);
      S.offset += r.list.length;
      S.more = r.list.length >= 20 && S.offset <= 2000; S.busy = false;
      var grid = el.querySelector('.mk-grid');
      if (more && grid && next) {
        grid.insertAdjacentHTML('beforeend',a.map(card).join(''));
        if (S.more) { next.disabled=false; next.textContent='再多看一些'; } else next.remove();
      } else drawCloud();
    }, function (e) {
      if (signal.aborted || my !== seq) return;
      S.busy = false;
      if (e.code === 'account') return changeOwner();
      if (more && next) { next.disabled = false; next.textContent = '再試一次'; toast(e.message); return; }
      S.cloudErr = e; drawCloud();
    });
  }

  // ---------- 已安裝 ----------
  function drawInstalled() {
    var el = $('mk-installed'), L = K.installed(), un = K.canUndo(), sbc = K.sbCurrent(), sbs = K.sbList(), h = '';
    if (un) h += '<div class="mk-bar"><div><b>復原上一次套用</b><small>「' + esc(un.label) + '」之前的樣子</small></div><button type="button" class="mk-mini" data-m="undo">復原</button></div>';
    // 狀態欄：目前的、開關、我的狀態欄
    h += '<h3 class="mk-sec">主畫面狀態欄</h3><div class="mk-bar" style="display:block"><div class="mk-row2" style="align-items:center"><div><b>' + (sbc && sbc.on ? '使用中：' + esc(sbc.name || '我的狀態欄') : '沒有使用狀態欄') + '</b><small>在主畫面最上面顯示時間、電量和一句話</small></div>' +
      '<button type="button" class="wk-switch" role="switch" aria-checked="' + !!(sbc && sbc.on) + '" aria-label="主畫面狀態欄" data-m="sbtoggle" style="flex:none"></button></div>' +
      (sbc && sbc.on && SBR ? '<div class="mk-sbnow" style="background:' + sbBack(sbc.style) + '">' + SBR.html(sbc.style) + '</div>' : '') +
      '<div class="mk-acts"><button type="button" class="p" data-m="sbnew">自己做一個</button>' + (sbc && sbc.on ? '<button type="button" data-m="sbeditcur">修改目前的</button>' : '') + '</div></div>';
    if (sbs.length) h += '<div class="mk-list">' + sbs.map(function (s) {
      var on = sbc && sbc.on && sbc.id === s.id;
      return '<div class="mk-row">' + art({ kind: 'statusbar', content: { style: s.style } }, 'row') + '<div class="mk-rb"><b>' + esc(s.name) + '</b><span class="mk-note">' + (s.src ? '從市場安裝' : '自己做的') + (on ? '・使用中' : '') + '</span>' +
        '<div class="mk-acts"><button type="button" class="' + (on ? 'on' : 'p') + '" data-sb="use" data-id="' + esc(s.id) + '">' + (on ? '使用中' : '套用') + '</button><button type="button" data-sb="edit" data-id="' + esc(s.id) + '">修改</button>' +
        (s.src ? '' : '<button type="button" data-sb="up" data-id="' + esc(s.id) + '">上傳到市場</button><button type="button" class="bad" data-sb="del" data-id="' + esc(s.id) + '">刪除</button>') + '</div></div></div>';
    }).join('') + '</div>';
    var bis = BI ? BI.got() : [];
    if (bis.length) h += '<h3 class="mk-sec">內建 App（' + bis.length + '）</h3><div class="mk-list mk-bil">' + bis.map(function (x) { return biRow(x, false); }).join('') + '</div>';
    var rest = L.filter(function (x) { return x.kind !== 'statusbar'; });
    h += '<h3 class="mk-sec">從市場安裝的（' + rest.length + '）</h3>';
    if (!rest.length) h += '<div class="mk-state">還沒有安裝任何東西。到「探索」挑一個喜歡的吧。</div>';
    else h += '<div class="mk-list">' + rest.map(function (x) {
      var c = K.contentOf(x.key), gone = x.kind === 'app' && !(APPS && APPS.meta(x.ref)), on = K.appliedKey(x.kind) === x.key;
      var acts = x.kind === 'app' ? (gone ? '' : '<button type="button" class="p" data-in="open" data-k="' + esc(x.key) + '">打開</button><button type="button" data-in="home" data-k="' + esc(x.key) + '">' + (APPS.meta(x.ref).home ? '在主畫面' : '放到主畫面') + '</button>')
        : '<button type="button" class="' + (on ? 'on' : 'p') + '" data-in="apply" data-k="' + esc(x.key) + '">' + (on ? '再套用一次' : '套用') + '</button>';
      return '<div class="mk-row">' + (c ? art({ kind: x.kind, content: c }, 'row') : '<div class="mk-art"></div>') + '<div class="mk-rb"><b>' + esc(x.title) + '</b><span class="mk-note">' + esc(KN[x.kind]) + '・' + (x.src === 'pick' ? '官方精選' : esc(x.author || '玩家')) + '・版本 ' + esc(x.ver) + (gone ? '・已從我的 App 刪除' : '') + (on ? '・使用中' : '') + '</span>' +
        '<div class="mk-acts">' + acts + '<button type="button" class="bad" data-in="del" data-k="' + esc(x.key) + '">移除</button></div></div></div>';
    }).join('') + '</div>';
    h += '<p class="mk-fine">「移除」只會拿掉市場存的那一份；已經套用的外觀會留著，想換回來可以按「復原上一次套用」或到介面工作室調整。App 一律在沙盒裡跑：不能連網、不能讀別的 App 和你的聊天資料。</p>';
    el.innerHTML = h;
  }

  // ---------- 我的上傳 ----------
  function drawMine() {
    var el = $('mk-mine');
    if (S.mineErr) { el.innerHTML = S.mineErr.code === 'login' ? '<div class="mk-state"><b>要登入才看得到</b>登入餘溫帳號（我的 → 帳號與安全）之後，就能上傳作品、看審核進度。</div>' : cloudState(S.mineErr); return; }
    if (!S.mine) { el.innerHTML = '<div class="mk-state">讀取中…</div>'; return; }
    var h = '<div class="mk-bar"><div><b>分享你的作品</b><small>每件都要營運看過才會上架；一天最多 5 件。</small></div><button type="button" class="mk-mini p" data-m="upload">上傳</button></div>';
    h += S.mine.length ? '<div class="mk-list">' + S.mine.map(function (it) {
      var st = ST[it.status] || ['', ''];
      S.cache[keyOf(it)] = it;
      return '<div class="mk-row">' + art(it, 'row') + '<div class="mk-rb"><b>' + esc(it.title) + '</b><span class="mk-note">' + esc(KN[it.kind]) + '・' + st[0] + '・↓' + nf(it.downloads) + ' ♥' + nf(it.likes) + '</span>' +
        (it.note ? '<span class="mk-note bad">' + esc(it.note) + '</span>' : '') +
        '<div class="mk-acts"><button type="button" data-open="' + esc(keyOf(it)) + '">看看</button><button type="button" class="bad" data-m="del" data-id="' + esc(it.id) + '">刪除</button></div></div></div>';
    }).join('') + '</div>' : '<div class="mk-state">還沒有上傳過作品。</div>';
    el.innerHTML = h;
  }
  function loadMine() {
    var signal=beginRead('mine');
    for (var old of S.mine || []) if (S.cache[keyOf(old)] === old) delete S.cache[keyOf(old)];
    S.mine = null; S.mineErr = null; drawMine();
    API.list({ mine:true, limit:50, signal:signal }).then(function (r) {
      if (signal.aborted) return;
      S.mine = r.list.map(cloudItem); drawMine();
    }, function (e) {
      if (signal.aborted) return;
      if (e.code === 'account') return changeOwner();
      S.mineErr = e; drawMine();
    });
  }

  function tab(v) {
    if (v !== 'mine') cancelRead('mine');
    var lab = v === 'make' || v === 'apps';   // 建立、我的：os/applab.js
    S.tab = v;
    Array.prototype.forEach.call($('mk-tab').children, function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-v') === v)); });
    $('mk-explore').hidden = v !== 'explore'; $('mk-installed').hidden = v !== 'installed'; $('mk-mine').hidden = v !== 'mine';
    $('mk-scroll').hidden = lab; $('al').hidden = !lab; $('al-make').hidden = v !== 'make'; $('al-mine').hidden = v !== 'apps';
    $('mk-up').hidden = lab; $('al-imp').hidden = !lab;
    if (v === 'installed') drawInstalled();
    if (v === 'mine') loadMine();
    if (v === 'explore') { drawPicks(); drawCloud(); }
    $('mk-scroll').scrollTop = 0; $('al-scroll').scrollTop = 0;
    if (lab) window.dispatchEvent(new CustomEvent('yw-center', { detail: { tab: v } }));
  }

  // ---------- 底部面板 ----------
  var lastFocus = null;
  function sheet(title, html, kind) {
    if (S.sheet === 'upload' && kind !== 'upload') endUpload();
    if (kind !== 'item') cancelRead('detail');
    stopRun();
    if (!S.sheet) lastFocus = document.activeElement;
    S.sheet = kind || 'x';
    $('mk-sht').textContent = title; $('mk-shb').innerHTML = html; $('mk-shb').scrollTop = 0;
    $('mk-sheet').hidden = false; $('mk-scrim').hidden = false;
    clearTimeout(focusTimer);
    focusTimer = setTimeout(function () { var x = $('mk-sheet').querySelector('.mk-x'); if (x && S.sheet && !$('mk-shb').contains(document.activeElement)) x.focus({preventScroll:true}); }, 0);
  }
  function close() {
    if (UP) endUpload();
    clearTimeout(focusTimer); cancelRead('detail'); cancelRead('draft'); draftChoice = null; cur = null;
    stopRun(); S.sheet = null; $('mk-sheet').hidden = true; $('mk-scrim').hidden = true; $('mk-shb').innerHTML = '';
    if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus();
    if (S.tab === 'installed') drawInstalled(); else if (S.tab === 'explore') drawPicks();
  }
  function stopRun() { if (S.run) { S.run.stop(); S.run = null; } }

  // 詳情
  var cur = null;
  function has(c) {
    var a = [];
    if (c.tokens) a.push('介面配色');
    if (c.tone) a.push('系統配色「' + (K.TONE_N[c.tone] || c.tone) + '」');
    if (c.wallpaper) a.push(c.wallpaper.type === 'image' ? '圖片桌布' : '漸層桌布');
    if (c.icons) a.push('圖示');
    if (c.bubble) a.push('聊天氣泡');
    if (c.statusbar) a.push('狀態欄');
    return a;
  }
  function openItem(key) {
    var it = S.cache[key]; if (!it) return;
    cancelRead('detail'); cur = it;
    if (it.src === 'cloud' && !it.content) {
      sheet(it.title, '<div class="mk-state">讀取中…</div>', 'item');
      var signal = beginRead('detail');
      API.get(it.id, { signal:signal }).then(function (r) {
        if (signal.aborted || cur !== it || S.sheet !== 'item') return;
        if (String(r.id) !== String(it.id) || !r.content || r.kind !== it.kind) { $('mk-shb').textContent = '作品資料不完整，請稍後重試'; return; }
        Object.assign(it, cloudItem(r), { content: r.content });
        S.cache[key] = it; drawItem(it);
      }, function (e) { if (e.code==='account') return changeOwner(); if (!signal.aborted && cur === it && S.sheet === 'item') $('mk-shb').innerHTML = '<div class="mk-state"><b>打不開這件作品</b>' + esc(e.message) + '</div>'; });
      return;
    }
    drawItem(it);
  }
  function drawItem(it) {
    var c = it.content, inst = K.findInst(keyOf(it)), app = it.kind === 'app', st = it.status && it.status !== 'approved' ? ST[it.status] : null;
    var sizeN = it.size || (c ? JSON.stringify(c).length : 0);
    var h = (app ? '<div class="mk-stage" id="mk-stage"></div>' : art(it, 'big'));
    if (st) h += '<p class="mk-check ' + (it.status === 'pending' ? '' : 'bad') + '">' + st[0] + (it.note ? '：' + esc(it.note) : it.status === 'pending' ? '：營運看過就會上架，只有你看得到' : '') + '</p>';
    h += '<p class="mk-desc">' + esc(it.desc || '（作者沒有寫說明）') + '</p>';
    if (it.tags && it.tags.length) h += '<div class="mk-tags">' + it.tags.map(function (t) { return '<span>#' + esc(t) + '</span>'; }).join('') + '</div>';
    h += '<div class="mk-facts"><div><b>' + esc(KN[it.kind]) + '</b><small>種類</small></div><div><b>' + esc(it.version || '1') + '</b><small>版本</small></div><div><b>' + kb(sizeN) + '</b><small>大小</small></div>' +
      (it.src === 'cloud' ? '<div><b>' + nf(it.downloads) + '</b><small>下載</small></div><div><b>' + nf(it.likes) + '</b><small>按讚</small></div><div><b>' + esc(it.author || '玩家') + '</b><small>作者</small></div>' : '<div style="grid-column:span 3"><b>' + esc(it.author) + '</b><small>離線也能裝</small></div>') + '</div>';
    if (it.kind === 'theme' && c) h += '<p class="mk-has">包含：' + esc(has(c).join('・')) + '</p>';
    if (app) h += '<p class="mk-has">上面是試玩（在沙盒裡跑，不能連網；試玩存的資料只是暫時的）。安裝之後會放進「我的 App」。</p>';
    if (it.rights === 'original' || it.rights === 'licensed') h += '<p class="mk-has">' +
      (it.rights === 'original' ? '作者聲明為原創作品' : '作者聲明已取得分享授權') +
      (it.previousId ? ' · 前一版 #' + esc(it.previousId) : '') + '</p>';
    var acts = '';
    if (it.src === 'cloud' && it.status && it.status !== 'approved') acts = '';
    else if (app) acts = inst && APPS.meta(inst.ref) ? '<div class="mk-row2"><button type="button" class="wk-btn" data-d="open">打開</button><button type="button" class="wk-btn-ghost" data-d="install">' + (inst.ver !== String(it.version || '1') ? '更新到新版' : '重新安裝') + '</button></div>' : '<button type="button" class="wk-btn" data-d="install">安裝到我的 App</button>';
    else acts = '<button type="button" class="wk-btn" data-d="apply">' + (inst ? '套用' : '安裝並套用') + '</button>' + (inst ? '' : '<button type="button" class="wk-btn-ghost" data-d="install">只安裝，先不套用</button>');
    if (it.src === 'cloud') acts += '<div class="mk-row2">' + (it.status === 'approved' ? '<button type="button" class="wk-btn-ghost" data-d="like" aria-pressed="' + !!it.liked + '">' + (it.liked ? '♥ 已按讚' : '♡ 按讚') + '</button>' : '') +
      (it.mine ? '<button type="button" class="wk-btn-ghost" data-d="del">刪除我的作品</button>' : '<button type="button" class="wk-btn-ghost" data-d="report">檢舉</button>') + '</div>';
    if (it.src === 'cloud' && it.mine) acts += '<button type="button" class="wk-btn-ghost" data-d="version">建立新版本</button>';
    h += '<div class="mk-btns">' + acts + '</div>';
    sheet(it.title, h, 'item');
    if (app && c && APPS) {
      var box = $('mk-stage');
      S.run = APPS.run(box, c.html, { title: it.title, onError: function () { /* 試玩的錯誤不打擾 */ } });
    }
  }
  function doInstall(it, andApply) {
    var r = K.install({ src: it.src, id: it.id, kind: it.kind, title: it.title, version: it.version, author: it.author, desc: it.desc, content: it.content });
    if (!r.ok) { toast(r.msg); return false; }
    if (it.src === 'cloud' && !r.updated) API.download(it.id).then(function (d) { if (d && typeof d.downloads === 'number') it.downloads = d.downloads; }, function () { /* 算不到下載數沒關係 */ });
    if (andApply && it.kind !== 'app') {
      var inst = K.findInst(r.key), a = K.apply(it.kind, it.content, { key: r.key, ref: inst && inst.ref, title: it.title });
      toast(a.ok ? '套用了「' + it.title + '」：' + a.done.join('、') + '都換好了' : a.msg);
    } else toast(it.kind === 'app' ? '裝好了，在「我的 App」' + (r.updated ? '（已更新）' : '') : '裝好了，到「已安裝」就能套用');
    return true;
  }

  // 上傳
  // A single recoverable upload per account and identity. Only whitelist-cleaned
  // content goes into the draft store. Never retain the bearer token or File.
  var UP = null, draftTimer, draftChoice, uploadRequest, imageRequest;
  var drafts = W.draftStore && W.draftStore('market',820000);
  function rightsOf(x) { return x === 'original' || x === 'licensed' ? x : ''; }
  function uploadStatus(msg) {
    var el = $('mk-draft-state');
    if (el) el.textContent = msg;
  }
  function savedMessage() {
    if (UP && UP.operationId) return '尚未確認送審結果。請到「我的上傳」核對，或用同一編號重試。';
    try { if (W.localDrafts && W.localDrafts()) return '草稿已儲存在本機'; } catch (_) {}
    return '草稿已儲存在這個分頁';
  }
  function saveUpload() {
    clearTimeout(draftTimer);
    if (!UP || !drafts || UP.owner !== API.owner()) return false;
    var ok = false;
    try {
      var clean = UP.content ? K.clean(UP.kind,UP.content) : null;
      if (clean && !clean.ok) { uploadStatus('來源檢查失敗，保留先前的草稿'); return false; }
      var data = { v:1, kind:UP.kind, content:clean && clean.content, preview:okImg(UP.preview),
        title:UP.title, desc:UP.desc, tags:UP.tags, version:UP.version, rights:UP.rights,
        previousId:UP.previousId, previousVersion:UP.previousVersion, author:UP.author,
        operationId:UP.operationId, at:Date.now() };
      ok = drafts.saveNow(UP.owner,JSON.stringify(data));
    } catch (_) {}
    if (ok) UP.dirty=false;
    uploadStatus(ok ? savedMessage() : '無法儲存草稿，請保留此分頁並檢查儲存空間或其他分頁的版本');
    return ok;
  }
  function dirtyUpload() {
    if (!UP || UP.operationId || uploadRequest) return;
    UP.dirty = true;
    clearTimeout(draftTimer);
    draftTimer = setTimeout(saveUpload,200);
    uploadStatus('正在儲存草稿…');
  }
  function flushUpload() { if (UP && UP.dirty) saveUpload(); }
  function stopImage() {
    if (imageRequest) imageRequest.abort();
    imageRequest=null;
  }
  function endUpload() {
    flushUpload(); clearTimeout(draftTimer); stopImage();
    if (uploadRequest) {
      uploadRequest.abort(); uploadRequest = null;
      if (UP && UP.owner === API.owner()) toast('已停止等候，送審可能已完成。請至「我的上傳」核對');
    }
    UP = null;
  }
  function fillUpload(pre,restored) {
    if (UP) endUpload();
    draftChoice = null;
    var previousId = Number.isSafeInteger(pre.previousId) && pre.previousId>0 ? pre.previousId : null;
    UP = { owner:API.owner(), kind:K.KINDS.includes(pre.kind) ? pre.kind : 'theme', src:pre.content ? 'hand' : '',
      content:pre.content || null, title:String(pre.title || '').slice(0,30), desc:String(pre.desc || '').slice(0,300),
      tags:String(pre.tags || '').slice(0,70), version:String(pre.version || (previousId ? '' : '1')).slice(0,16),
      rights:rightsOf(pre.rights), previousId:previousId, previousVersion:String(pre.previousVersion || ''),
      preview:okImg(pre.preview), author:String(pre.author || ''), restored:!!restored,
      operationId:restored && /^[a-f0-9]{32}$/.test(pre.operationId) ? pre.operationId : '' };
    drawUpload();
    if (restored) uploadStatus(savedMessage());
    else if (pre.content) dirtyUpload();
    var form = UP;
    API.signedIn().then(function (ok) { var n = $('mk-uplogin'); if (n && form === UP) n.hidden = ok; });
  }
  function readUpload(id) {
    var raw = drafts && drafts.get(id);
    if (!raw) return null;
    var d = JSON.parse(raw);
    if (!d || d.v !== 1 || K.KINDS.indexOf(d.kind) < 0) throw new Error('草稿格式不相容');
    return d;
  }
  function lockUpload(lock) {
    Array.prototype.forEach.call($('mk-shb').querySelectorAll('button,input,textarea,select'),function (el) {
      if (el.matches('[data-m="revise"],[data-m="discard"],[data-m="send"]')) return;
      if (lock && !el.disabled) { el.dataset.locked = '1'; el.disabled = true; }
      else if (!lock && el.dataset.locked) { el.disabled = false; delete el.dataset.locked; }
    });
  }
  function srcOpts(kind) {
    var a = [];
    if (kind === 'app') (APPS ? APPS.list() : []).forEach(function (m) { if(m.sdk)return; a.push({ id: 'app:' + m.id, n: m.name, s: '我的 App・版本 ' + (m.ver || 1), get: function () { return APPS.exportObj(m.id); }, title: m.name, ver: String(m.ver || 1), desc: m.desc || '' }); });
    if (kind === 'theme') {
      a.push({ id: 'cur', n: '現在的外觀', s: '介面配色、系統配色、漸層桌布、圖示、聊天氣泡、狀態欄', get: K.currentTheme, title: '我的主題' });
      var sc = []; try { sc = JSON.parse(localStorage.getItem('warmth.schemes') || '[]'); } catch (e) { sc = []; }
      (Array.isArray(sc) ? sc : []).filter(function (x) { return x && x.tok && x.n; }).forEach(function (x) { a.push({ id: 'sc:' + x.id, n: x.n, s: '介面工作室的方案・' + (x.at || ''), get: function () { return { schema: 'warmth.theme', schemaVersion: 1, name: String(x.n).slice(0, 20), base: x.tok.tpl, tokens: x.tok }; }, title: String(x.n).slice(0, 30) }); });
    }
    if (kind === 'statusbar') {
      var c = K.sbCurrent(); if (c && c.on && c.style) a.push({ id: 'cur', n: '現在用的狀態欄', s: c.name || '', get: function () { return { schema: 'warmth.statusbar', schemaVersion: 1, name: String(c.name || '我的狀態欄').slice(0, 20), style: c.style }; }, title: c.name || '我的狀態欄' });
      K.sbList().filter(function (s) { return !s.src; }).forEach(function (s) { a.push({ id: 'sb:' + s.id, n: s.name, s: '我的狀態欄', get: function () { return { schema: 'warmth.statusbar', schemaVersion: 1, name: String(s.name).slice(0, 20), style: s.style }; }, title: s.name }); });
    }
    if (kind === 'wallpaper') {
      var w = K.currentWallpaper(); if (w) a.push({ id: 'cur', n: '現在的主畫面桌布', s: w.type === 'image' ? '照片' : '漸層', get: function () { return Object.assign({ schema: 'warmth.wallpaper', schemaVersion: 1, name: '我的桌布' }, w); }, title: '我的桌布' });
      a.push({ id: 'file', n: '選一張圖片', s: '會壓縮到 450KB 以內（webp）', file: true, title: '我的桌布' });
    }
    if (kind === 'icons') { var ic = K.currentIcons(); if (ic) a.push({ id: 'cur', n: '現在的圖示風格', s: ic.style, get: function () { return Object.assign({ schema: 'warmth.icons', schemaVersion: 1, name: '我的圖示' }, ic); }, title: '我的圖示' }); }
    if (kind === 'bubble') { var b = K.currentBubble(); a.push({ id: 'cur', n: '現在的聊天外觀', s: (b.theme ? '主題 ' + b.theme : '單色') + '・排版 ' + b.style, get: function () { return Object.assign({ schema: 'warmth.bubble', schemaVersion: 1, name: '我的聊天氣泡' }, b); }, title: '我的聊天氣泡' }); }
    return a;
  }
  async function openUpload(pre) {
    pre = pre || {};
    if (UP) endUpload();
    var who = API.owner(), signal = beginRead('draft');
    sheet('上傳到市場','<p class="mk-fine">讀取草稿中…</p>','draft');
    try {
      if (drafts) await drafts.ready;
      if (signal.aborted || who !== API.owner() || S.sheet !== 'draft') return;
      var prior = readUpload(who);
      if (prior && pre.content) {
        draftChoice = { old:prior, next:pre, owner:who };
        sheet('已有草稿','<p class="mk-desc">「' + esc(prior.title || KN[prior.kind]) + '」尚未完成。' +
          (prior.operationId ? '請先到「我的上傳」核對送審結果。' : '') +
          '</p><div class="mk-btns"><button class="wk-btn" data-m="resume">繼續原稿</button>' +
          '<button class="wk-btn-ghost" data-m="replace">以新內容取代草稿</button></div>','draft');
        return;
      }
      fillUpload(prior || pre,!!prior);
    } catch (_) {
      if (!signal.aborted) $('mk-shb').textContent = '無法讀取草稿，已保留原資料。請確認儲存空間後再試。';
    }
  }
  function pickSrc(id) {
    var o = srcOpts(UP.kind).filter(function (x) { return x.id === id; })[0];
    if (o && o.file) { var f = $('mk-upfile'); if (f) f.click(); return; }
    stopImage();
    UP.src = id;
    UP.content = o && o.get ? o.get() : null;
    if (o) { if (!UP.title || UP.autoTitle) { UP.title = String(o.title || '').slice(0, 30); UP.autoTitle = true; } if (o.ver && !UP.previousId) UP.version = o.ver; if (o.desc && !UP.desc) UP.desc = o.desc; }
    drawUpload();
  }
  function drawUpload() {
    var opts = srcOpts(UP.kind);
    if (UP.src === 'hand') opts.unshift({ id:'hand', n:UP.restored ? '草稿中保存的內容' : UP.previousId ? '前一版的內容' : '從編輯畫面帶過來的', s:UP.title || '' });
    if (!UP.src && opts.length && !opts[0].file) { pickSrc(opts[0].id); return; }
    var c = UP.content ? K.clean(UP.kind, UP.content) : null;
    var h = '<label class="mk-lbl">種類</label><div class="mk-seg2" role="group" aria-label="種類">' + K.KINDS.map(function (k) { return '<button type="button" data-uk="' + k + '" aria-pressed="' + (UP.kind === k) + '"' + (UP.previousId && UP.kind !== k ? ' disabled' : '') + '>' + KN[k] + '</button>'; }).join('') + '</div>';
    if (UP.previousId) h += '<p class="mk-check">這會建立新作品，原版本 v' + esc(UP.previousVersion) + ' 和審核紀錄將保留。請選擇更新後的內容並填寫新版本號。</p>';
    h += '<label class="mk-lbl">要分享哪一個</label>';
    h += opts.length ? '<div class="mk-opts" role="radiogroup" aria-label="來源">' + opts.map(function (o) { return '<button type="button" class="mk-opt" role="radio" data-us="' + esc(o.id) + '" aria-checked="' + (UP.src === o.id) + '"><span>' + esc(o.n) + '<small>' + esc(o.s || '') + '</small></span></button>'; }).join('') + '</div>'
      : '<div class="mk-state">' + (UP.kind === 'app' ? '還沒有做好的 App。先到「建立」做一個，存好再回來。' : UP.kind === 'statusbar' ? '還沒有自己的狀態欄。' : '現在沒有可以分享的設定。') + '</div>';
    if (UP.kind === 'app') h += '<div class="mk-acts" style="margin-top:8px"><button type="button" data-m="toapplab">去建立</button></div>';
    if (UP.kind === 'statusbar') h += '<div class="mk-acts" style="margin-top:8px"><button type="button" data-m="sbnew">自己做一個狀態欄</button></div>';
    if (UP.kind === 'wallpaper') h += '<input type="file" id="mk-upfile" accept="image/*" hidden>';
    if (c && c.content) h += '<label class="mk-lbl">預覽</label>' + art({ kind: UP.kind, content: c.content, preview: UP.preview }, 'big');
    if (c) {
      if (c.errors.length) h += '<div class="mk-check bad" role="alert"><b>不能上傳：</b><ul>' + c.errors.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
      else h += '<div class="mk-check ok"><b>檢查通過</b>：大小 ' + kb(c.size) + (UP.kind === 'app' ? '・沒有外部網址、不會連網，裝的人會在沙盒裡跑' : '・只帶認得的設定') + (c.notes.length ? '<ul>' + c.notes.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
    }
    h += '<label class="mk-lbl" for="mk-ut">名字</label><input class="mk-in" id="mk-ut" maxlength="30" value="' + esc(UP.title) + '" placeholder="例如：夜藍玻璃">';
    h += '<label class="mk-lbl" for="mk-ud">說明</label><textarea class="mk-ta" id="mk-ud" rows="3" maxlength="300" placeholder="這件作品是什麼、適合什麼樣的人">' + esc(UP.desc) + '</textarea>';
    h += '<div class="mk-row2"><div><label class="mk-lbl" for="mk-ug">標籤（用空白分開，最多 5 個）</label><input class="mk-in" id="mk-ug" maxlength="70" value="' + esc(UP.tags) + '" placeholder="可愛 粉色"></div>' +
      '<div style="flex:0 0 96px"><label class="mk-lbl" for="mk-uv">版本</label><input class="mk-in" id="mk-uv" maxlength="16" value="' + esc(UP.version) + '"></div></div>';
    h += '<label class="mk-lbl">預覽圖（選填，例如套用後的截圖）</label><div class="mk-pvimg">' + (UP.preview ? '<img src="' + esc(UP.preview) + '" alt="預覽圖">' : '') +
      '<button type="button" class="mk-mini" data-m="pvpick">' + (UP.preview ? '換一張' : '選一張圖片') + '</button>' + (UP.preview ? '<button type="button" class="mk-mini" data-m="pvdel">拿掉</button>' : '') + '<input type="file" id="mk-pvfile" accept="image/*" hidden></div>';
    h += '<label class="mk-lbl" for="mk-rights">授權聲明</label><select required class="mk-in" id="mk-rights">' +
      '<option value="">請選擇作品的分享權利</option>' +
      '<option value="original"' + (UP.rights === 'original' ? ' selected' : '') + '>我創作了這件作品，並同意在市場分享</option>' +
      '<option value="licensed"' + (UP.rights === 'licensed' ? ' selected' : '') + '>我已取得在市場分享這件作品的授權</option></select>';
    h += '<p class="mk-check" id="mk-uplogin" hidden>要先登入餘溫帳號（我的 → 帳號與安全）才能上傳。</p>';
    h += '<p class="mk-fine" role="status" id="mk-draft-state"></p><div class="mk-btns">' +
      '<button type="button" class="wk-btn" data-m="send"' + (!c || !c.ok ? ' disabled' : '') + '>' + (UP.operationId ? '用同一編號重試' : '送出審核') + '</button>' +
      (UP.operationId ? '<button type="button" class="wk-btn-ghost" data-m="revise">另編新稿</button>' : '') +
      '<button type="button" class="wk-btn-ghost" data-m="discard">捨棄草稿</button></div>';
    h += '<p class="mk-fine">送出後先「審核中」，營運看過才會上架，只有你看得到審核進度。內容只會帶上面列出的設定；App 不能從外部網址載入東西、不能連網。標題、說明要符合全年齡的守則。</p>';
    var priorScroll = S.sheet === 'upload' ? $('mk-shb').scrollTop : 0;
    sheet(UP.previousId ? '建立新版本' : '上傳到市場', h, 'upload');
    if (priorScroll) $('mk-shb').scrollTop = priorScroll;
    if (UP.operationId) lockUpload(true);
    if (UP.restored || UP.operationId) uploadStatus(savedMessage());
  }
  function readUpFields() { var t = $('mk-ut'), d = $('mk-ud'), g = $('mk-ug'), v = $('mk-uv'); if (t) { if (t.value !== UP.title) UP.autoTitle = false; UP.title = t.value; } if (d) UP.desc = d.value; if (g) UP.tags = g.value; if (v) UP.version = v.value; if ($('mk-rights')) UP.rights = rightsOf($('mk-rights').value); }
  function sendUpload(btn) {
    if (!UP || uploadRequest) return;
    if (UP.owner !== API.owner()) { changeOwner(); return; }
    if (imageRequest) { toast('請等圖片壓縮完成'); return; }
    readUpFields();
    var c = K.clean(UP.kind, UP.content);
    if (!c.ok) { toast(c.errors[0] || '內容不能上傳'); return; }
    if (!UP.title.trim()) { toast('幫作品取個名字'); var t = $('mk-ut'); if (t) t.focus(); return; }
    if (!/^[\w.\- ]{1,16}$/.test(UP.version.trim() || '1')) { toast('版本只能用英文字母、數字、點和減號'); return; }
    if (UP.previousId && (!UP.version.trim() || UP.version.trim() === UP.previousVersion)) { toast('請填寫新的版本號'); $('mk-uv').focus(); return; }
    if (!UP.rights) { toast('請確認分享權利'); $('mk-rights').focus(); return; }
    if (!API.account()) { $('mk-uplogin').hidden=false; toast('請先登入餘溫帳號'); return; }
    if (!UP.operationId) {
      if (!window.crypto || !crypto.getRandomValues) { toast('無法建立送審編號，請更新瀏覽器'); return; }
      UP.author = API.nick();
      UP.operationId = Array.from(crypto.getRandomValues(new Uint8Array(16)),function(n) { return n.toString(16).padStart(2,'0'); }).join('');
    }
    var wasLocked = !!$('mk-shb').querySelector('[data-m="revise"]');
    if (!saveUpload()) {
      if (!wasLocked) UP.operationId='';
      UP.dirty=true; toast('尚未送出。請先解決草稿儲存問題'); return;
    }
    var form=UP, controller = uploadRequest = new AbortController();
    btn.disabled=true; btn.textContent='送出中…'; lockUpload(true);
    var revise=$('mk-shb').querySelector('[data-m="revise"]');
    if (revise) revise.disabled=true;
    $('mk-shb').querySelector('[data-m="discard"]').disabled=true;
    uploadStatus('正在送審。關閉面板會停止等候，已送出的申請仍可能完成。');
    API.upload({kind:form.kind, title:form.title.trim(), desc:form.desc.trim(), author_name:form.author,
      tags:form.tags.split(/[\s,，、#]+/).filter(Boolean).slice(0,5), version:form.version.trim() || '1',
      content:c.content, preview:form.preview || null, rights:form.rights, previousId:form.previousId,
      operationId:form.operationId}, {signal:controller.signal}).then(function (r) {
      if (UP !== form || controller.signal.aborted || form.owner !== API.owner()) return;
      uploadRequest=null;
      var cleared=false;
      try { cleared=drafts.saveNow(form.owner,''); } catch (_) {}
      toast((r.duplicate ? '已確認先前的申請' : '送審成功') + ' · ' + ST[r.status][0] + (cleared ? '' : '，請核對本機草稿'));
      UP = null; close(); tab('mine');
    }, function (e) {
      if (UP !== form || controller.signal.aborted) return;
      uploadRequest=null;
      if (form.owner !== API.owner()) return changeOwner();
      // Only clear an operation ID when the server definitively rejected the request.
      if (!wasLocked && ['field','rate','text','bad','unsafe','login','forbidden','not_ready'].includes(e.code)) {
        form.operationId=''; form.dirty=true; saveUpload();
      }
      drawUpload(); toast(e.message);
      uploadStatus(e.message + (form.operationId ? '。' + savedMessage() : ''));
      if (e.code === 'login') $('mk-uplogin').hidden=false;
    });
  }

  // 檢舉
  function openReport(it) {
    var h = '<p class="mk-desc">為什麼要檢舉「' + esc(it.title) + '」？營運會看過再決定；3 位玩家檢舉會先暫時下架。</p><div class="mk-opts" role="radiogroup" aria-label="原因" style="margin-top:10px">' +
      REPORTS.map(function (r, i) { return '<button type="button" class="mk-opt" role="radio" data-rk="' + r[0] + '" aria-checked="' + (i === 0) + '"><span>' + r[1] + '</span></button>'; }).join('') + '</div>' +
      '<label class="mk-lbl" for="mk-rr">補充（選填）</label><textarea class="mk-ta" id="mk-rr" rows="2" maxlength="300"></textarea><div class="mk-btns"><button type="button" class="wk-btn" data-m="sendrep">送出檢舉</button></div>';
    sheet('檢舉', h, 'report');
  }

  // 狀態欄編輯
  var SE = null;   // { id, name, style }
  var SB_FIELDS = [
    ['layout', '排版', [['split', '時間在左'], ['center', '時間置中'], ['left', '全部靠左']]],
    ['bg', '底色', [['none', '透明'], ['glass', '玻璃'], ['solid', '純色'], ['gradient', '漸層']]],
    ['font', '字體', [['sans', '黑體'], ['serif', '明體'], ['round', '圓體'], ['mono', '等寬'], ['pixel', '像素']]],
    ['weight', '粗細', [['400', '細'], ['600', '中'], ['800', '粗']]],
    ['time', '時間', [['24', '24 小時'], ['12', '上午／下午'], ['off', '不顯示']]],
    ['date', '日期', [['off', '不顯示'], ['md', '12/7'], ['week', '週一'], ['full', '12月7日 週一']]],
    ['battery', '電量', [['bar', '電池'], ['num', '數字'], ['heart', '愛心'], ['pill', '膠囊'], ['off', '不顯示']]],
    ['signal', '訊號', [['bars', '直條'], ['dots', '圓點'], ['off', '不顯示']]]
  ];
  function openSb(o) {
    o = o || {};
    SE = { id: o.id || '', name: o.name || '我的狀態欄', style: SBR.norm(o.style || SBR.DEF) };
    drawSb();
  }
  function drawSb() {
    var s = SE.style, h = '<div class="mk-art big" style="background:' + sbBack(s) + '" id="mk-sbpv"><div class="mk-sbart">' + SBR.html(s) + '</div></div>';
    h += '<label class="mk-lbl" for="mk-sbn">名字</label><input class="mk-in" id="mk-sbn" maxlength="20" value="' + esc(SE.name) + '">';
    SB_FIELDS.forEach(function (f) { h += '<label class="mk-lbl">' + f[1] + '</label><div class="mk-seg2" role="group" aria-label="' + f[1] + '">' + f[2].map(function (o) { return '<button type="button" data-sf="' + f[0] + '" data-v="' + o[0] + '" aria-pressed="' + (String(s[f[0]]) === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>'; });
    h += '<div class="mk-row2"><div><label class="mk-lbl" for="mk-sbc">字的顏色</label><div class="mk-color"><input type="color" id="mk-sbc" value="' + s.color + '" data-sc="color"></div></div>' +
      '<div><label class="mk-lbl" for="mk-sbb">底色 1</label><div class="mk-color"><input type="color" id="mk-sbb" value="' + s.bgColor + '" data-sc="bgColor"></div></div>' +
      '<div><label class="mk-lbl" for="mk-sbb2">底色 2</label><div class="mk-color"><input type="color" id="mk-sbb2" value="' + s.bgColor2 + '" data-sc="bgColor2"></div></div></div>';
    h += '<div class="mk-row2"><div><label class="mk-lbl" for="mk-sbt">一句話（16 字）</label><input class="mk-in" id="mk-sbt" maxlength="16" value="' + esc(s.text) + '" data-st="text"></div><div style="flex:0 0 90px"><label class="mk-lbl" for="mk-sbe">表情</label><input class="mk-in" id="mk-sbe" maxlength="8" value="' + esc(s.emoji) + '" data-st="emoji"></div></div>';
    h += '<label class="mk-lbl" for="mk-sbs">大小</label><input type="range" class="mk-range" id="mk-sbs" min="0.85" max="1.25" step="0.05" value="' + s.size + '" data-sr="size">';
    h += '<label class="mk-lbl" for="mk-sbr">圓角（有底色時變成浮起來的膠囊）</label><input type="range" class="mk-range" id="mk-sbr" min="0" max="20" step="1" value="' + s.radius + '" data-sr="radius">';
    h += '<div class="mk-row2" style="margin-top:12px;align-items:center"><span>顯示秒數</span><button type="button" class="wk-switch" role="switch" aria-checked="' + s.seconds + '" data-sw="seconds" aria-label="顯示秒數" style="flex:none"></button><span>Wi-Fi</span><button type="button" class="wk-switch" role="switch" aria-checked="' + s.wifi + '" data-sw="wifi" aria-label="Wi-Fi 圖示" style="flex:none"></button></div>';
    h += '<div class="mk-btns"><button type="button" class="wk-btn" data-m="sbapply">存好並套用到主畫面</button><div class="mk-row2"><button type="button" class="wk-btn-ghost" data-m="sbsave">只存起來</button><button type="button" class="wk-btn-ghost" data-m="sbup">上傳到市場</button></div></div>';
    sheet(SE.id ? '修改狀態欄' : '自己做一個狀態欄', h, 'sb');
  }
  function sbPreview() { var p = $('mk-sbpv'); if (p) { p.style.background = sbBack(SE.style); p.innerHTML = '<div class="mk-sbart">' + SBR.html(SE.style) + '</div>'; } }
  function sbStore() {
    var n = $('mk-sbn'); SE.name = (n ? n.value : SE.name).replace(/[<>]/g, '').trim().slice(0, 20) || '我的狀態欄';
    var L = K.sbList(), id = SE.id && L.some(function (x) { return x.id === SE.id && !x.src; }) ? SE.id : K.uid('s');
    L = [{ id: id, name: SE.name, style: SBR.norm(SE.style) }].concat(L.filter(function (x) { return x.id !== id; }));
    if (!K.sbSave(L)) { toast('裝置空間不夠，存不下'); return ''; }
    SE.id = id; return id;
  }

  // ---------- 事件 ----------
  document.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || b.disabled) return;
    var m = b.getAttribute('data-m');
    var bia = b.getAttribute('data-bi'); if (bia) { biAct(bia, b.getAttribute('data-id'), b.getAttribute('data-href')); return; }
    if (m === 'back') { if (S.sheet) close(); else { try { W.back(); } catch (x) { history.back(); } } return; }
    if (m === 'close') { close(); return; }
    if (m === 'sdk') { go('Developer.html#shelf'); return; }
    if (m === 'modules') { go('Modules.html'); return; }
    if (m === 'upload') { openUpload({ kind: S.kind || 'theme' }); return; }
    if (m === 'retry') { loadCloud(false); return; }
    if (m === 'more') { loadCloud(true); return; }
    if (m === 'undo') { if (K.undo()) toast('換回上一次套用之前的樣子了'); drawInstalled(); return; }
    if (m === 'sbtoggle') { var c0 = K.sbCurrent(); if (c0 && c0.on) { K.statusbarOff(); toast('主畫面不顯示狀態欄了'); } else { var L0 = K.sbList(); if (L0.length) { K.apply('statusbar', { schema: 'warmth.statusbar', style: L0[0].style }, { ref: L0[0].id, title: L0[0].name, key: L0[0].src || '' }); toast('用「' + L0[0].name + '」'); } else { openSb(); return; } } drawInstalled(); return; }
    if (m === 'sbnew') { openSb(); return; }
    if (m === 'sbeditcur') { var c1 = K.sbCurrent(); openSb(c1 ? { id: c1.id, name: c1.name, style: c1.style } : null); return; }
    if (m === 'sbsave') { if (sbStore()) { toast('存好了，在「已安裝」的狀態欄'); close(); } return; }
    if (m === 'sbapply') { var id = sbStore(); if (id) { K.apply('statusbar', { schema: 'warmth.statusbar', style: SE.style }, { ref: id, title: SE.name }); toast('套用了，回主畫面看看'); close(); } return; }
    if (m === 'sbup') { sbStore(); openUpload({ kind: 'statusbar', content: { schema: 'warmth.statusbar', schemaVersion: 1, name: SE.name, style: SE.style }, title: SE.name }); return; }
    if (m === 'toapplab') { close(); tab('make'); return; }
    if (m === 'resume' || m === 'replace') {
      if (!draftChoice || draftChoice.owner !== API.owner()) { changeOwner(); return; }
      if (m === 'replace' && !b.dataset.sure) { b.dataset.sure='1'; b.textContent='確定取代舊草稿？'; return; }
      fillUpload(m === 'resume' ? draftChoice.old : draftChoice.next,m === 'resume'); return;
    }
    if (m === 'discard' || m === 'revise') {
      if (!UP || UP.owner !== API.owner() || uploadRequest) return;
      if (!b.dataset.sure) { b.dataset.sure='1'; b.textContent=m === 'discard' ? '確定捨棄？已送出的申請不會撤回' : '已核對上傳紀錄，確定另建新稿？'; return; }
      if (m === 'discard') {
        try { if (!drafts || !drafts.saveNow(UP.owner,'')) throw Error(); }
        catch (_) { toast('草稿刪除失敗，請核對本機其他版本'); return; }
        UP.dirty=false; close(); toast('已捨棄草稿'); return;
      }
      UP.operationId=''; UP.rights=''; UP.author=''; drawUpload(); dirtyUpload(); return;
    }
    if (m === 'send') { sendUpload(b); return; }
    if (m === 'pvpick') { readUpFields(); var f = $('mk-pvfile'); if (f) f.click(); return; }
    if (m === 'pvdel') { stopImage(); readUpFields(); UP.preview = ''; drawUpload(); dirtyUpload(); return; }
    if (m === 'del') { var did = b.getAttribute('data-id'); if (b.getAttribute('data-sure') !== '1') { b.setAttribute('data-sure', '1'); b.textContent = '確定刪除？'; return; } b.disabled = true; API.del(did).then(function () { toast('刪掉了'); loadMine(); }, function (x) { b.disabled = false; toast(x.message); }); return; }
    if (m === 'sendrep') {
      var rk = ($('mk-shb').querySelector('[data-rk][aria-checked="true"]') || {}).getAttribute ? $('mk-shb').querySelector('[data-rk][aria-checked="true"]').getAttribute('data-rk') : 'other';
      b.disabled = true;
      API.report({ id: cur.id, kind: rk, reason: ($('mk-rr') || {}).value || '' }).then(function () { toast('收到了，營運會盡快處理'); if (b.isConnected) close(); }, function (x) { b.disabled = false; toast(x.message); });
      return;
    }
    var open = b.getAttribute('data-open'); if (open) { openItem(open); return; }
    var kd = b.getAttribute('data-kind'); if (kd != null) { S.kind = kd; drawKinds(); drawPicks(); loadCloud(false); return; }
    var so = b.getAttribute('data-s'); if (so) { S.sort = so; drawSort(); loadCloud(false); return; }
    var tv = b.getAttribute('data-v'); if (tv && b.parentNode && b.parentNode.id === 'mk-tab') { tab(tv); return; }
    // 詳情的按鈕
    var d = b.getAttribute('data-d');
    if (d && cur) {
      if (d === 'install') { if (doInstall(cur, false)) drawItem(cur); return; }
      if (d === 'apply') { if (!K.findInst(keyOf(cur))) { if (doInstall(cur, true)) drawItem(cur); return; } var ins = K.findInst(keyOf(cur)), a = K.apply(cur.kind, cur.content, { key: ins.key, ref: ins.ref, title: cur.title }); toast(a.ok ? '套用了：' + a.done.join('、') : a.msg); return; }
      if (d === 'open') { var i2 = K.findInst(keyOf(cur)); if (i2) { close(); go('MyApp.html#' + i2.ref); } return; }
      if (d === 'like') { var item = cur, on = !item.liked; b.disabled = true; API.like(item.id, on).then(function (r) { item.liked = !!r.liked; item.likes = r.likes; if (cur === item && b.isConnected) drawItem(item); }, function (x) { b.disabled = false; toast(x.message); }); return; }
      if (d === 'version' && cur.mine) {
        openUpload({kind:cur.kind, title:cur.title, desc:cur.desc, tags:cur.tags.join(' '), content:cur.content,
          preview:cur.preview, previousId:cur.id, previousVersion:cur.version, version:''}); return;
      }
      if (d === 'report') { openReport(cur); return; }
      if (d === 'del') { if (b.getAttribute('data-sure') !== '1') { b.setAttribute('data-sure', '1'); b.textContent = '確定刪除？（找不回來）'; return; } b.disabled = true; API.del(cur.id).then(function () { toast('刪掉了'); if (b.isConnected) close(); if (S.tab === 'mine') loadMine(); else loadCloud(false); }, function (x) { b.disabled = false; toast(x.message); }); return; }
    }
    // 已安裝的按鈕
    var din = b.getAttribute('data-in'), k2 = b.getAttribute('data-k');
    if (din && k2) {
      var x2 = K.findInst(k2); if (!x2) return;
      if (din === 'open') { go('MyApp.html#' + x2.ref); return; }
      if (din === 'home') { var mm = APPS.meta(x2.ref); APPS.patch(x2.ref, { home: !(mm && mm.home) }); toast(mm && mm.home ? '從主畫面拿掉了' : '放到主畫面了'); drawInstalled(); return; }
      if (din === 'apply') { var r3 = K.apply(x2.kind, K.contentOf(k2), { key: k2, ref: x2.ref, title: x2.title }); toast(r3.ok ? '套用了「' + x2.title + '」：' + r3.done.join('、') : r3.msg); drawInstalled(); return; }
      if (din === 'del') { if (b.getAttribute('data-sure') !== '1') { b.setAttribute('data-sure', '1'); b.textContent = x2.kind === 'app' ? '連同 App 一起刪？' : '確定移除？'; return; } K.uninstall(k2); toast('移除了'); drawInstalled(); return; }
    }
    var sbA = b.getAttribute('data-sb'), sbId = b.getAttribute('data-id');
    if (sbA && sbId) {
      var s = K.sbList().filter(function (y) { return y.id === sbId; })[0]; if (!s) return;
      if (sbA === 'use') { K.apply('statusbar', { schema: 'warmth.statusbar', style: s.style }, { ref: s.id, title: s.name, key: s.src || '' }); toast('套用了「' + s.name + '」，回主畫面看看'); drawInstalled(); return; }
      if (sbA === 'edit') { openSb(s.src ? { name: s.name + '（改）', style: s.style } : s); return; }
      if (sbA === 'up') { openUpload({ kind: 'statusbar', content: { schema: 'warmth.statusbar', schemaVersion: 1, name: s.name, style: s.style }, title: s.name }); return; }
      if (sbA === 'del') { if (b.getAttribute('data-sure') !== '1') { b.setAttribute('data-sure', '1'); b.textContent = '確定刪除？'; return; } K.sbSave(K.sbList().filter(function (y) { return y.id !== sbId; })); var cc = K.sbCurrent(); if (cc && cc.id === sbId) K.statusbarOff(); drawInstalled(); return; }
    }
    // 上傳面板
    var uk = b.getAttribute('data-uk'); if (uk && UP && uk !== UP.kind && !UP.previousId) {
      readUpFields(); stopImage();
      UP.kind=uk; UP.src=''; UP.content=null; UP.autoTitle=true; UP.title=''; UP.rights=''; UP.preview='';
      drawUpload(); dirtyUpload(); return;
    }
    var us = b.getAttribute('data-us'); if (us && UP) {
      readUpFields();
      if (us !== 'hand') { pickSrc(us); if (us !== 'file') dirtyUpload(); }
      return;
    }
    var rkb = b.getAttribute('data-rk'); if (rkb) { Array.prototype.forEach.call(b.parentNode.children, function (x) { x.setAttribute('aria-checked', String(x === b)); }); return; }
    // 狀態欄編輯
    var sf = b.getAttribute('data-sf'); if (sf && SE) { SE.style[sf] = b.getAttribute('data-v'); Array.prototype.forEach.call(b.parentNode.children, function (x) { x.setAttribute('aria-pressed', String(x === b)); }); sbPreview(); return; }
    var sw = b.getAttribute('data-sw'); if (sw && SE) { SE.style[sw] = !SE.style[sw]; b.setAttribute('aria-checked', String(SE.style[sw])); sbPreview(); return; }
  });
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'mk-q') { S.q = t.value; cancelRead('cloud'); ++seq; S.busy = true; drawPicks(); clearTimeout(qT); qT = setTimeout(function () { loadCloud(false); }, 400); return; }
    if (UP && !UP.operationId && /^(mk-u[tdgv]|mk-rights)$/.test(t.id)) { readUpFields(); dirtyUpload(); return; }
    if (!SE) return;
    var k = t.getAttribute('data-sc'); if (k) { SE.style[k] = t.value.toUpperCase(); sbPreview(); return; }
    k = t.getAttribute('data-st'); if (k) { SE.style[k] = k === 'emoji' ? Array.from(t.value.replace(/[<>]/g, '')).slice(0, 4).join('') : t.value.replace(/[<>]/g, '').slice(0, 16); sbPreview(); return; }
    k = t.getAttribute('data-sr'); if (k) { SE.style[k] = +t.value; sbPreview(); }
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!UP || UP.operationId) return;
    if (t.id === 'mk-rights') { readUpFields(); dirtyUpload(); return; }
    if ((t.id === 'mk-upfile' || t.id === 'mk-pvfile') && t.files && t.files[0]) {
      readUpFields(); stopImage();
      var image=imageRequest=new AbortController(), form=UP, wall=t.id==='mk-upfile';
      uploadStatus('壓縮圖片中…');
      API.shrink(t.files[0],wall ? 1440 : 720,wall ? 440000 : 118000,image.signal).then(function (u) {
        if (image.signal.aborted || UP !== form || form.owner !== API.owner()) return;
        imageRequest=null;
        readUpFields();
        if (wall) {
          UP.content={schema:'warmth.wallpaper',schemaVersion:1,name:'我的桌布',type:'image',image:u,dim:0,blur:0};
          UP.src='file'; if (!UP.title) UP.title='我的桌布';
        } else UP.preview=u;
        drawUpload(); dirtyUpload();
      }, function (x) {
        if (image.signal.aborted || UP !== form) return;
        imageRequest=null; uploadStatus(x.message); toast(x.message);
      });
      t.value='';
    }
  });
  $('mk-scrim').addEventListener('click', close);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && S.sheet) { e.preventDefault(); close(); }
    if (e.key === 'Tab' && S.sheet) {   // 面板開著時，Tab 只在面板裡轉
      var f = Array.prototype.filter.call($('mk-sheet').querySelectorAll('button, input, textarea, select'), function (x) { return !x.disabled && !x.hidden && x.offsetParent !== null; });
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });

  // ---------- 開始 ----------
  function fromHash() {
    var h; try { h = decodeURIComponent(String(location.hash || '').slice(1)); } catch (_) { toast('無法辨識市場連結'); return; }
    if (!h) return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* 略過 */ }
    var m = /^upload=app:([a-z0-9]{4,24})$/i.exec(h);
    if (m && APPS) { var ex = APPS.exportObj(m[1]), mt = APPS.meta(m[1]); if (ex && !mt?.sdk) { openUpload({ kind: 'app', content: ex, title: mt.name, version: String(mt.ver || 1), desc: mt.desc || '' }); return; } }
    if (/^upload/.test(h)) { var o = K.takeHandoff(); if (o && o.kind && K.KINDS.indexOf(o.kind) >= 0) openUpload({ kind: o.kind, content: o.content, title: o.title || '' }); else openUpload({}); return; }
    if (h === 'sb') { tab('installed'); openSb(K.sbCurrent() && K.sbCurrent().on ? K.sbCurrent() : null); return; }
    if (BI && BI.get(h)) {   // #talkpack：從主畫面過來取得某一個內建 App
      if (S.sheet) close(); S.q = ''; S.kind = ''; $('mk-q').value = ''; drawKinds(); tab('explore'); drawPicks();
      var row = document.getElementById('mk-' + h) || $('mk-bi'); requestAnimationFrame(function () { row.scrollIntoView({ block: 'center' }); });
      return;
    }
    if (/^(explore|installed|make|apps|mine)$/.test(h)) { if (S.sheet) close(); tab(h); return; }
    // 修改一個已存的 App（os/myapp.js、舊的 AppLab.html#edit=）：applab.js 還沒載入時先留著，它開始時自己拿
    if (/^edit=[a-z0-9]{4,24}$/i.test(h)) { window.YWCenter.edit = h.slice(5); if (S.sheet) close(); tab('make'); }
  }
  window.YWCenter = { tab: tab, edit: '' };
  if (SBR) SBR.css(document);   // 狀態欄預覽要用的樣式
  drawKinds(); drawSort(); tab('explore'); loadCloud(false); fromHash();
  function dispose() {
    cancelAllReads(); clearTimeout(focusTimer); clearTimeout(tT); stopRun();
    if (UP) endUpload();
  }
  function resumePage(e) {
    changeOwner();
    if (e.persisted) { if (S.sheet) close(); loadCloud(false); if (S.tab==='mine') loadMine(); }
  }
  if (W.bindHost) W.bindHost(function () {
    var parentDoc = window.top.document;
    parentDoc.addEventListener('yowen:logout',changeOwner);
    parentDoc.addEventListener('yowen:authenticated',changeOwner);
    return function () {
      parentDoc.removeEventListener('yowen:logout',changeOwner);
      parentDoc.removeEventListener('yowen:authenticated',changeOwner);
    };
  });
  document.addEventListener('wos:hidden',flushUpload);
  document.addEventListener('wos:shown',changeOwner);
  document.addEventListener('visibilitychange',function () { if (document.hidden) flushUpload(); else changeOwner(); });
  window.addEventListener('storage',function (e) {
    if (!e.key || e.key==='yowen_session') changeOwner();
    if (!e.key || /(^|:)warmth\.market\.builtin$/.test(e.key)) {
      drawBuiltin(); drawFeat(); if (S.tab === 'installed') drawInstalled();
    }
  });
  window.addEventListener('pagehide',dispose);
  window.addEventListener('wos:discard',dispose);
  window.addEventListener('pageshow',resumePage);
  window.addEventListener('hashchange', fromHash);
  window.addEventListener('yw-myapps', function () { if (S.tab === 'installed') drawInstalled(); });
})();
