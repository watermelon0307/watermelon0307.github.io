/* 時光研究所「音境」分頁（SOUND STUDIO）：混音台、每一軌的進階參數、殘響與響度、定時停止、3D 聲場、配方、音庫、匯入自己的音檔
 * 聲音都是 timelab-sound.js 即時合成的；這裡只管介面和存檔（st.mix）。
 * 拖滑桿時：input 只改正在播的聲音和數字，放開（change）才存檔，因為存檔會重畫整頁，拖到一半重畫會斷掉。
 * 自己匯入的音檔存在這台裝置的 IndexedDB（warmth-timelab / audio），雲端存檔不會帶走；分享配方時也不會一起送出。 */
(function () {
  'use strict';
  var App = window.TLApp; if (!App) return;
  var TL = App.TL, SND = App.SND, A = App.A, esc = App.esc, svg = App.svg;
  // 混音台預設的 18 軌（可以在音庫裡加減，最多 24 軌）
  var PINS = ['cat', 'rainglass', 'fire', 'page', 'thunder', 'birds', 'cafe', 'library', 'wavesoft', 'meadow', 'keys', 'crystal', 'clock', 'rain', 'stream', 'pencil', 'cicada', 'whitenoise'];
  var REV = [['room', '房間'], ['classroom', '教室'], ['hall', '大廳'], ['forest', '森林'], ['cave', '洞穴']];
  var STOPS = [['off', '不停止'], ['15', '15 分'], ['30', '30 分'], ['60', '60 分'], ['90', '90 分'], ['focus', '專注結束時']];
  var U = { cat: '', q: '', pro: '', share: '', icode: '', imp: null, prev: {}, lastDrag: 0, ren: '' };
  function st() { return App.st; }
  function ok() { return !!(SND && SND.ok()); }
  function known(id) { return id.indexOf('u:') === 0 ? mine().some(function (x) { return 'u:' + x.id === id; }) : !!(SND && SND.find(id)); }
  function mine() { return st().mix.mine || []; }
  function pins() { var p = st().mix.pins; return Array.isArray(p) && p.length ? p.filter(known) : PINS.slice(); }
  function catName(id) { var x = SND && SND.find(id); if (!x) return id.indexOf('u:') === 0 ? '我的音檔' : ''; var c = TL.find(SND.CATS, x[2]); return c ? c[1] : ''; }
  function icon(id) { var x = SND && SND.find(id); return A.trackIc(id, x ? x[2] : 'home'); }
  function saved() { var m = st().mix; return Object.keys(m.tr).filter(function (k) { return m.tr[k] > 0 && known(k); }); }
  function playing() { return SND ? SND.playing() : []; }
  function toast(m) { App.toast(m); }

  // 3D 聲場的預設位置：x 左右（-1～1）、y 前後（-1 是前面）。雨在窗戶那邊（前），壁爐在左邊，動物在右後方
  App.defPos = function (id) {
    var x = SND && SND.find(id), c = x ? x[2] : '';
    if (c === 'rain' || /rain|storm|thunder/.test(id)) return { x: 0, y: -0.72 };
    if (/^(fire|campfire|candle|dragonbreath)$/.test(id)) return { x: -0.74, y: 0.05 };
    if (c === 'animal') return { x: 0.56, y: 0.52 };
    var a = (TL.hash(id) % 360) * Math.PI / 180;
    return { x: Math.round(Math.sin(a) * 60) / 100, y: Math.round(-Math.cos(a) * 60) / 100 };
  };

  // ---------- 自己的音檔（IndexedDB） ----------
  var DB = null;
  function idb() {
    if (DB) return DB;
    DB = new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error('這個瀏覽器不能在裝置上存音檔')); return; }
      var r = indexedDB.open('warmth-timelab', 1);
      r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains('audio')) r.result.createObjectStore('audio'); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error || new Error('打不開裝置上的音檔資料庫')); };
    });
    DB.catch(function () { DB = null; });
    return DB;
  }
  function idbDo(mode, fn) {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction('audio', mode), req = fn(tx.objectStore('audio'));
        tx.oncomplete = function () { res(req && req.result); };
        tx.onerror = function () { rej(tx.error || new Error('音檔存取失敗')); };
        tx.onabort = function () { rej(tx.error || new Error('裝置空間不夠，存不下這個音檔')); };
      });
    });
  }
  var loading = {};
  function loadUser(tid) {
    if (SND.hasUser(tid)) return Promise.resolve();
    if (loading[tid]) return loading[tid];
    var id = tid.slice(2);
    loading[tid] = idbDo('readonly', function (s) { return s.get(id); }).then(function (rec) {
      if (!rec || !rec.buf) throw new Error('這台裝置上找不到這個音檔，可能是在別的裝置匯入的');
      return SND.addUser(tid, rec.n, rec.buf);
    }).then(function () { delete loading[tid]; }, function (e) { delete loading[tid]; throw e; });
    return loading[tid];
  }
  App.hook('needUser', function (tid) {
    loadUser(tid).then(function () { var v = st().mix.tr[tid] || 0; if (v) SND.set(tid, v, App.optFor(tid)); }, function (e) { toast(e.message); });
  });
  function importAudio() {
    if (!ok()) { toast('這個瀏覽器不能播放網頁音效'); return; }
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'audio/*,.mp3,.wav,.ogg,.m4a,.aac';
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      if (f.size > 30 * 1024 * 1024) { toast('檔案太大了，上限 30 MB'); return; }
      if (mine().length >= 20) { toast('最多放 20 個自己的音檔，先刪掉一些'); return; }
      toast('讀取中…');
      var id = TL.uid(), tid = 'u:' + id, name = f.name.replace(/\.[^.]+$/, '').slice(0, 24) || '我的音檔', buf;
      readBuf(f).then(function (b) { buf = b; return SND.addUser(tid, name, buf); }).then(function (dur) {
        return idbDo('readwrite', function (s) { return s.put({ n: name, buf: buf, type: f.type, at: Date.now() }, id); }).then(function () { return dur; });
      }).then(function (dur) {
        TL.update(function (s) { s.mix.mine.push({ id: id, n: name, dur: Math.round(dur || 0), size: f.size, at: Date.now() }); s.mix.tr[tid] = 50; var p = Array.isArray(s.mix.pins) && s.mix.pins.length ? s.mix.pins : PINS.slice(); if (p.length < 24 && p.indexOf(tid) < 0) p.push(tid); s.mix.pins = p; });
        U.cat = 'mine'; SND.ready(); App.syncMix(); toast('加入了「' + name + '」，正在循環播放');
      }).catch(function (e) { SND.dropUser(tid); toast(e && e.message || '匯入失敗'); });
    };
    inp.click();
  }
  function readBuf(f) {
    if (f.arrayBuffer) return f.arrayBuffer();
    return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(new Error('讀不了這個檔案')); }; r.readAsArrayBuffer(f); });
  }
  function dropMine(id) {
    var x = mine().filter(function (y) { return y.id === id; })[0]; if (!x) return;
    if (!confirm('刪掉「' + x.n + '」？用到它的配方會少這一軌。')) return;
    var tid = 'u:' + id; SND.dropUser(tid);
    TL.update(function (s) { s.mix.mine = s.mix.mine.filter(function (y) { return y.id !== id; }); delete s.mix.tr[tid]; delete s.mix.opt[tid]; if (Array.isArray(s.mix.pins)) s.mix.pins = s.mix.pins.filter(function (k) { return k !== tid; }); s.mix.fav = s.mix.fav.filter(function (k) { return k !== tid; }); });
    idbDo('readwrite', function (s) { return s.delete(id); }).catch(function () { /* 已經不在了 */ });
    App.closeSheet(); toast('刪掉了');
  }

  // ---------- 配方代碼（TL1:base64url） ----------
  var OPTK = ['d', 'sp', 'fq', 'fd', 'lp', 'pan', 'x', 'y'];
  function cleanOpt(o) {
    var r = {}; o = o && typeof o === 'object' ? o : {};
    if (/^[nmf]$/.test(o.d)) r.d = o.d; if (/^[cor]$/.test(o.fq)) r.fq = o.fq; if (/^[slr]$/.test(o.lp)) r.lp = o.lp;
    if (o.sp != null && isFinite(+o.sp)) r.sp = TL.clamp(+o.sp, 0.75, 1.25); if (o.fd != null && isFinite(+o.fd)) r.fd = TL.clamp(Math.round(+o.fd), 1, 60);
    ['pan', 'x', 'y'].forEach(function (k) { if (o[k] != null && isFinite(+o[k])) r[k] = Math.round(TL.clamp(+o[k], -1, 1) * 100) / 100; });
    return r;
  }
  function curMix() {
    var m = st().mix, t = {}, o = {};
    saved().forEach(function (k) { t[k] = m.tr[k]; var x = cleanOpt(m.opt[k]); if (Object.keys(x).length) o[k] = x; });
    return { n: m.cur || '我的配方', t: t, o: o, r: m.rev, w: m.wet };
  }
  function enc(r) {
    var t = {}, o = {};
    Object.keys(r.t).forEach(function (k) { if (k.indexOf('u:') === 0) return; t[k] = r.t[k]; if (r.o && r.o[k]) o[k] = r.o[k]; });
    var b = btoa(unescape(encodeURIComponent(JSON.stringify({ n: r.n, t: t, o: o, r: r.r, w: r.w }))));
    return 'TL1:' + b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function dec(code) {
    var mm = String(code || '').replace(/\s+/g, '').match(/TL1:([A-Za-z0-9_-]+)/); if (!mm) return null;
    var b = mm[1].replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '=';
    var j; try { j = JSON.parse(decodeURIComponent(escape(atob(b)))); } catch (e) { return null; }
    if (!j || typeof j.t !== 'object') return null;
    var t = {}, o = {}, skip = 0;
    Object.keys(j.t).slice(0, 40).forEach(function (k) { if (!SND || !SND.find(k)) { skip++; return; } var v = TL.clamp(Math.round(+j.t[k] || 0), 0, 100); if (v) { t[k] = v; var x = cleanOpt(j.o && j.o[k]); if (Object.keys(x).length) o[k] = x; } });
    if (!Object.keys(t).length) return null;
    return { n: String(j.n || '朋友的配方').slice(0, 20), t: t, o: o, r: TL.find(REV, j.r) ? j.r : '', w: j.w == null ? null : TL.clamp(+j.w || 0, 0, 100), skip: skip };
  }
  function copyText(txt, msg) {
    var fallback = function () { U.share = txt; App.openSheet(shareSheet); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { toast(msg); }, fallback); else fallback();
  }
  // 播一組配方（內建、我的、匯入的）：音量和每一軌的設定一起換；殘響有存才換
  function playRecipe(r) {
    if (!ok()) { toast('這個瀏覽器不能播放網頁音效'); return; }
    TL.update(function (s) {
      Object.keys(r.o || {}).forEach(function (k) { s.mix.opt[k] = Object.assign({}, r.o[k]); });
      if (r.r) s.mix.rev = r.r; if (r.w != null) s.mix.wet = r.w;
    });
    App.applyMix(r.t, r.n);
  }

  // ---------- 畫面 ----------
  function trackCell(id) {
    var m = st().mix, v = m.tr[id] || 0, on = v > 0, live = playing().indexOf(id) >= 0, n = App.trackName(id);
    return '<div class="tl-trk' + (on ? ' on' : '') + (on && !live ? ' idle' : '') + '"><div class="tl-trk-top">' +
      '<button type="button" class="tl-trk-ic" data-a="sndTog" data-k="' + esc(id) + '" aria-pressed="' + on + '" aria-label="' + esc(n) + (on ? '：關掉' : '：打開') + '">' + svg(icon(id)) + '</button>' +
      '<b>' + esc(n) + '</b><output data-o="v:' + esc(id) + '">' + v + '</output>' +
      '<button type="button" class="tl-trk-more" data-a="sndPro" data-k="' + esc(id) + '" aria-label="' + esc(n) + '的進階設定">' + svg('gear') + '</button></div>' +
      '<input type="range" min="0" max="100" step="1" value="' + v + '" data-r="sndVol" data-k="' + esc(id) + '" data-i="vol-' + esc(id) + '" aria-label="' + esc(n) + '的音量"></div>';
  }
  function mixerCard() {
    var m = st().mix, P = pins(), extra = saved().filter(function (k) { return P.indexOf(k) < 0; }), rows = P.concat(extra), nOn = rows.filter(function (k) { return (m.tr[k] || 0) > 0; }).length;
    var live = playing().length, sv = saved().length, stopTxt = stopInfo();
    var state = live ? '<span class="tl-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>播放中' + (m.cur ? '：「' + esc(m.cur) + '」' : '') : sv ? '上次的混音還在，按「繼續播放」' : '還沒播放，推一下滑桿就會開始';
    return '<section class="tl-card tl-mixer"><div class="tl-mxh"><div><b>音效混合 · ' + nOn + '/' + rows.length + '</b><small data-o="master">總音量 ' + m.master + '%</small></div>' +
      '<div class="tl-mxbtn">' + (sv && !live ? '<button type="button" class="tl-mini on" data-a="playMix">' + svg('play') + '繼續播放</button>' : '') +
      '<button type="button" class="tl-mini" data-a="sndAllOff"' + (sv || live ? '' : ' disabled') + '>全部關閉</button><button type="button" class="tl-mini" data-a="sndCopy"' + (sv ? '' : ' disabled') + '>' + svg('copy') + '複製配方</button></div></div>' +
      '<p class="tl-mxstate">' + state + (stopTxt ? ' · <span data-live="sstop">' + stopTxt + '</span>' : '') + '</p>' +
      '<div class="tl-master">' + svg('volume') + '<input type="range" min="0" max="100" step="1" value="' + m.master + '" data-r="sndMaster" data-i="master" aria-label="總音量"><output data-o="masterv">' + m.master + '%</output></div>' +
      '<div class="tl-trks">' + rows.map(trackCell).join('') + '</div>' +
      '<p class="tl-note">滑桿往右就開始播；齒輪可以調左右聲道、距離、速度、出現頻率、淡入淡出和循環方式。在音庫裡可以把別的聲音放上混音台。</p></section>';
  }
  function stopInfo() {
    var m = st().mix, s = m.stop || {};
    if (s.k === 'focus') return '專注結束時淡出';
    if (s.k === 'min') { if (!App.S.mixAt || !playing().length) return s.min + ' 分鐘後淡出'; var left = Math.max(0, Math.ceil(s.min - (Date.now() - App.S.mixAt) / 60000)); return '還有 ' + left + ' 分鐘淡出'; }
    return '';
  }
  function spaceCard() {
    var m = st().mix, sc = TL.find(TL.SCENES, st().me.scene) || TL.SCENES[0], list = saved();
    var curStop = m.stop.k === 'min' ? String(m.stop.min) : m.stop.k;
    var field = m.sp3d ? '<div class="tl-field" data-field="1" role="group" aria-label="3D 聲場：拖動聲音的位置，中間是你">' +
      '<span class="tl-fl t">窗戶 · 前</span><span class="tl-fl b">後</span><span class="tl-fl l">左</span><span class="tl-fl r">右</span><i class="tl-ring2"></i><i class="tl-ring3"></i>' +
      '<span class="tl-me" aria-hidden="true">' + svg('user') + '</span>' +
      list.map(function (id) {
        var o = App.optFor(id), live = playing().indexOf(id) >= 0;
        return '<button type="button" class="tl-src' + (live ? '' : ' idle') + '" data-src="' + esc(id) + '" data-a="sndPro" data-k="' + esc(id) + '" style="left:' + (50 + (o.x || 0) * 42).toFixed(1) + '%;top:' + (50 + (o.y || 0) * 42).toFixed(1) + '%" aria-label="' + esc(App.trackName(id)) + '：拖動改位置，方向鍵也可以">' + svg(icon(id)) + '<em>' + esc(App.trackName(id)) + '</em></button>';
      }).join('') + (list.length ? '' : '<span class="tl-fempty">打開幾個聲音，它們會出現在這裡</span>') + '</div>' +
      '<div class="tl-row"><small class="tl-sub" style="flex:1">戴耳機聽效果最好；雨在窗戶那邊，壁爐在左邊，貓咪在右後方。</small><button type="button" class="tl-mini" data-a="sp3dReset"' + (list.length ? '' : ' disabled') + '>' + svg('reset') + '重設位置</button></div>' : '';
    return '<section class="tl-card tl-space"><div class="tl-h"><b>聲音空間</b><small>' + esc(sc[1]) + '</small></div>' +
      '<div class="tl-set col"><span><b>殘響</b><small>整個房間的回音</small></span>' + App.seg('sndRev', 'rev', REV, m.rev) + '</div>' +
      '<div class="tl-set"><span><b data-o="wet">殘響量 ' + m.wet + '%</b></span><input type="range" class="tl-rng" min="0" max="100" step="5" value="' + m.wet + '" data-r="sndWet" data-i="wet" aria-label="殘響量"></div>' +
      '<div class="tl-set"><span><b>響度平衡</b><small>自動拉平每個聲音的音量，不會有一軌特別吵</small></span>' + App.tog('sndBal', 'bal', m.bal !== false, '響度平衡') + '</div>' +
      '<div class="tl-set col"><span><b>定時停止</b><small>時間到慢慢淡出</small></span>' + App.seg('sndStop', 'stop', STOPS, curStop) + '</div>' +
      '<div class="tl-set"><span><b>3D 空間聲場</b><small>把聲音放在房間的不同位置</small></span>' + App.tog('snd3d', 'sp3d', !!m.sp3d, '3D 空間聲場') + '</div>' + field + '</section>';
  }
  function recipeCard() {
    var m = st().mix, sc = TL.find(TL.SCENES, st().me.scene) || TL.SCENES[0], R = App.RECIPES;
    var built = [[sc[1], sc[4], '這個場景的聲音', -1]].concat(R.map(function (r, i) { return [r[0], r[1], r[2], i]; }).filter(function (r) { return r[0] !== sc[1]; }));
    return '<section class="tl-card tl-recipes"><div class="tl-h"><b>配方</b><small>一鍵換成整組聲音</small></div>' +
      '<div class="tl-rgrid">' + built.map(function (r, i) {
        var cur = m.cur === r[0] && playing().length;
        return '<button type="button" class="tl-rcp' + (cur ? ' on' : '') + '" data-a="sndRecipe" data-k="' + r[3] + '"><span class="tl-rcp-ic">' + Object.keys(r[1]).slice(0, 3).map(function (k) { return svg(icon(k)); }).join('') + '</span><b>' + esc(r[0]) + '</b><small>' + esc(r[2]) + '</small></button>';
      }).join('') + '</div>' +
      '<div class="tl-row wrap" style="margin-top:10px"><button type="button" class="tl-mini" data-a="sndShuffle">' + svg('shuffle') + '隨機搭配</button><button type="button" class="tl-mini" data-a="sndSaveSheet"' + (saved().length ? '' : ' disabled') + '>' + svg('plus') + '存成我的配方</button><button type="button" class="tl-mini" data-a="sndImport">' + svg('import') + '匯入配方代碼</button></div>' +
      (m.presets.length ? '<h4 class="tl-sh">我的配方</h4><div class="tl-plist">' + m.presets.map(function (p) {
        var names = Object.keys(p.tr).map(App.trackName);
        return '<div class="tl-prow"><button type="button" class="tl-prow-m" data-a="sndPreset" data-k="' + esc(p.id) + '"><b>' + esc(p.n) + '</b><small>' + esc(names.slice(0, 4).join('、')) + (names.length > 4 ? ' 等 ' + names.length + ' 軌' : '') + '</small></button>' +
          '<button type="button" class="tl-ic sm" data-a="sndPShare" data-k="' + esc(p.id) + '" aria-label="分享「' + esc(p.n) + '」">' + svg('share') + '</button><button type="button" class="tl-ic sm" data-a="sndPRen" data-k="' + esc(p.id) + '" aria-label="改名">' + svg('edit') + '</button>' +
          '<button type="button" class="tl-ic sm" data-a="sndPDel" data-k="' + esc(p.id) + '" aria-label="刪除「' + esc(p.n) + '」">' + svg('trash') + '</button></div>';
      }).join('') + '</div>' : '') + '</section>';
  }
  function libCard() {
    var m = st().mix, cats = [['fav', '收藏']].concat(SND.CATS).concat([['mine', '我的音檔']]), cur = U.cat || m.cat || 'fav', q = U.q.trim().toLowerCase(), P = pins();
    var list;
    if (q) list = SND.LIB.filter(function (x) { return x[1].toLowerCase().indexOf(q) >= 0 || x[0].indexOf(q) >= 0; }).map(function (x) { return x[0]; }).concat(mine().filter(function (x) { return x.n.toLowerCase().indexOf(q) >= 0; }).map(function (x) { return 'u:' + x.id; }));
    else if (cur === 'fav') list = m.fav.filter(known);
    else if (cur === 'mine') list = mine().map(function (x) { return 'u:' + x.id; });
    else list = SND.LIB.filter(function (x) { return x[2] === cur; }).map(function (x) { return x[0]; });
    var rows = list.map(function (id) {
      var v = m.tr[id] || 0, on = v > 0, fav = m.fav.indexOf(id) >= 0, pin = P.indexOf(id) >= 0, n = App.trackName(id), u = id.indexOf('u:') === 0, info = u ? mine().filter(function (x) { return 'u:' + x.id === id; })[0] : null;
      return '<div class="tl-lib' + (on ? ' on' : '') + '"><span class="tl-lib-ic">' + svg(icon(id)) + '</span><span class="tl-lib-n"><b>' + esc(n) + '</b><small>' + (u ? (info && info.dur ? Math.floor(info.dur / 60) + ':' + App.p2(info.dur % 60) + ' · ' : '') + '循環播放' : esc(catName(id))) + (on ? ' · ' + v : '') + '</small></span>' +
        (u ? '<button type="button" class="tl-ic sm" data-a="sndMineDel" data-k="' + esc(id.slice(2)) + '" aria-label="刪掉「' + esc(n) + '」">' + svg('trash') + '</button>' : '<button type="button" class="tl-ic sm' + (fav ? ' on' : '') + '" data-a="sndFav" data-k="' + esc(id) + '" aria-pressed="' + fav + '" aria-label="收藏「' + esc(n) + '」">' + svg('star') + '</button>') +
        '<button type="button" class="tl-ic sm' + (pin ? ' on' : '') + '" data-a="sndPin" data-k="' + esc(id) + '" aria-pressed="' + pin + '" aria-label="' + (pin ? '從混音台拿掉' : '放上混音台') + '「' + esc(n) + '」">' + svg(pin ? 'check' : 'plus') + '</button>' +
        '<button type="button" class="tl-ic sm play' + (on ? ' on' : '') + '" data-a="sndTog" data-k="' + esc(id) + '" aria-pressed="' + on + '" aria-label="' + (on ? '停止' : '播放') + '「' + esc(n) + '」">' + svg(on ? 'pause' : 'play') + '</button></div>';
    }).join('');
    var empty = cur === 'fav' && !q ? '還沒有收藏。按聲音旁邊的星星，把喜歡的收進來。' : cur === 'mine' && !q ? '還沒有匯入自己的音檔。' : '找不到這個聲音。';
    return '<section class="tl-card tl-library"><div class="tl-h"><b>音庫</b><small>' + SND.LIB.length + ' 種聲音' + (mine().length ? ' ＋ ' + mine().length + ' 個我的音檔' : '') + '</small></div>' +
      '<label class="tl-search">' + svg('ear') + '<input class="tl-in" type="search" data-i="sndq" data-r="sndQ" placeholder="找聲音：雨、貓、海浪…" value="' + esc(U.q) + '" aria-label="搜尋聲音"></label>' +
      (q ? '' : '<div class="tl-chips tl-libcats">' + cats.map(function (c) { return '<button type="button" class="tl-mini" data-a="sndCat" data-k="' + c[0] + '"' + App.sel(cur, c[0]) + '>' + (c[0] === 'fav' ? svg('star') : c[0] === 'mine' ? svg('mic') : svg('c_' + c[0])) + esc(c[1]) + '</button>'; }).join('') + '</div>') +
      '<div class="tl-libl">' + (rows || '<p class="tl-sub">' + empty + '</p>') + '</div>' +
      '<div class="tl-row wrap" style="margin-top:10px"><button type="button" class="tl-btn ghost" data-a="sndImportAudio">' + svg('import') + '匯入自己的音檔</button></div>' +
      '<p class="tl-note">支援 MP3、WAV、OGG、M4A（瀏覽器解得開的格式），會一直循環播放。音檔只存在這台裝置，雲端存檔和分享配方都不會帶走。</p></section>';
  }
  function vSound() {
    if (!ok()) return '<section class="tl-card"><b>音境工作室</b><p class="tl-sub">這個瀏覽器不支援網頁音訊（Web Audio），沒辦法播放環境音。換成新版的 Chrome、Safari、Edge 或 Firefox 試試。</p></section>';
    return '<div class="tl-sshead"><small>SOUND STUDIO</small><b>音境工作室</b><span>' + SND.LIB.length + ' 種即時合成的環境音，可以無限循環、不會重複。離開這一頁聲音就會停。</span></div>' +
      mixerCard() + spaceCard() + recipeCard() + libCard();
  }
  App.view('sound', vSound);

  // ---------- 面板：一軌的進階設定 ----------
  function proSheet() {
    var id = U.pro, m = st().mix, o = App.optFor(id), v = m.tr[id] || 0, n = App.trackName(id), u = id.indexOf('u:') === 0, pan = Math.round((o.pan || 0) * 100), fd = o.fd || 2;
    var row = function (label, k, opts, cur, sub) { return '<div class="tl-set col"><span><b>' + label + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span>' + App.seg('proOpt', k, opts, cur) + '</div>'; };
    return '<div class="tl-proh"><span class="tl-lib-ic">' + svg(icon(id)) + '</span><div><b class="tl-st2">' + esc(n) + '</b><p class="tl-sub">' + esc(catName(id)) + (playing().indexOf(id) >= 0 ? ' · 播放中' : v ? ' · 還沒播放' : ' · 關著') + '</p></div></div>' +
      '<div class="tl-f"><span data-o="pv">音量 ' + v + '</span><input type="range" min="0" max="100" step="1" value="' + v + '" data-r="proVol" aria-label="音量"></div>' +
      '<div class="tl-f"><span data-o="pp">左右聲道 ' + panTxt(pan) + '</span><input type="range" min="-100" max="100" step="5" value="' + pan + '" data-r="proPan" aria-label="左右聲道"' + (m.sp3d ? ' disabled' : '') + '>' + (m.sp3d ? '<small class="tl-sub">開著 3D 聲場時，位置在聲場圖上拖。</small>' : '') + '</div>' +
      row('距離', 'd', [['n', '近'], ['m', '中'], ['f', '遠']], o.d || 'n', '越遠越悶、回音越多') +
      row('速度', 'sp', [['0.75', '0.75×'], ['0.9', '0.9×'], ['1', '1×'], ['1.1', '1.1×'], ['1.25', '1.25×']], String(o.sp || 1)) +
      row('出現頻率', 'fq', [['c', '持續'], ['o', '偶爾'], ['r', '隨機']], o.fq || 'c', '鳥叫、雷聲、翻書這類一陣一陣的聲音才有差') +
      '<div class="tl-f"><span data-o="pf">淡入淡出 ' + fd + ' 秒</span><input type="range" min="1" max="60" step="1" value="' + fd + '" data-r="proFd" aria-label="淡入淡出秒數"></div>' +
      row('循環', 'lp', [['l', '無縫循環'], ['s', '播一次'], ['r', '隨機段落']], o.lp || 'l', '播一次：大約 45 秒後淡出；隨機段落：一下有一下沒有') +
      '<div class="tl-row" style="margin-top:14px">' + (u ? '<button type="button" class="tl-btn ghost" data-a="sndMineDel" data-k="' + esc(id.slice(2)) + '">' + svg('trash') + '刪掉音檔</button>' : '') +
      '<button type="button" class="tl-btn ghost" data-a="proReset">' + svg('reset') + '重設</button><button type="button" class="tl-btn" data-a="close" style="flex:1">好了</button></div>';
  }
  function panTxt(p) { return p === 0 ? '置中' : p < 0 ? '偏左 ' + (-p) : '偏右 ' + p; }
  function saveSheet() {
    var names = saved().map(App.trackName);
    return '<b class="tl-st2">存成我的配方</b><p class="tl-sub">' + esc(names.join('、')) + '</p><label class="tl-f"><span>配方名稱</span><input class="tl-in" data-i="pname" maxlength="20" value="' + esc(st().mix.cur || '') + '" placeholder="例如：週末的讀書角"></label>' +
      '<p class="tl-note">每一軌的音量、聲道、距離、速度這些設定，和現在的殘響都會一起存。</p><div class="tl-row" style="margin-top:12px"><button type="button" class="tl-btn ghost" data-a="close">取消</button><button type="button" class="tl-btn" data-a="sndSave" style="flex:1">' + svg('check') + '儲存</button></div>';
  }
  function renSheet() {
    var p = st().mix.presets.filter(function (x) { return x.id === U.ren; })[0]; if (!p) return '<p class="tl-sub">找不到這個配方。</p>';
    return '<b class="tl-st2">配方改名</b><label class="tl-f"><span>新名稱</span><input class="tl-in" data-i="prename" maxlength="20" value="' + esc(p.n) + '"></label><div class="tl-row" style="margin-top:12px"><button type="button" class="tl-btn ghost" data-a="close">取消</button><button type="button" class="tl-btn" data-a="sndRenSave" style="flex:1">' + svg('check') + '改好了</button></div>';
  }
  function shareSheet() {
    var code = U.share;
    return '<b class="tl-st2">分享配方</b><p class="tl-sub">把這串代碼傳給朋友，對方在「音境 → 匯入配方代碼」貼上，就能聽到一樣的組合。自己匯入的音檔不會一起分享。</p>' +
      '<textarea class="tl-in ta tl-code" readonly rows="4" data-i="scode" aria-label="配方代碼">' + esc(code) + '</textarea>' +
      '<div class="tl-row" style="margin-top:10px"><button type="button" class="tl-btn ghost" data-a="sndCopyCode">' + svg('copy') + '複製</button>' + (navigator.share ? '<button type="button" class="tl-btn" data-a="sndShareNative" style="flex:1">' + svg('share') + '傳給朋友</button>' : '') + '</div>';
  }
  function importSheet() {
    var p = U.imp;
    return '<b class="tl-st2">匯入配方代碼</b><p class="tl-sub">貼上朋友給你的代碼（TL1: 開頭的那一串）。</p><textarea class="tl-in ta tl-code" rows="4" data-i="icode" placeholder="TL1:…" aria-label="配方代碼">' + esc(U.icode) + '</textarea>' +
      '<button type="button" class="tl-btn ghost wide" data-a="sndDecode" style="margin-top:8px">' + svg('ear') + '讀取</button>' +
      (p ? '<div class="tl-impv"><b>' + esc(p.n) + '</b><small>' + Object.keys(p.t).map(function (k) { return esc(App.trackName(k)) + ' ' + p.t[k]; }).join('、') + (p.skip ? '（有 ' + p.skip + ' 個聲音這個版本沒有，略過了）' : '') + '</small>' +
        '<div class="tl-row" style="margin-top:10px"><button type="button" class="tl-btn ghost" data-a="sndImpPlay">' + svg('play') + '試聽</button><button type="button" class="tl-btn" data-a="sndImpSave" style="flex:1">' + svg('plus') + '存進我的配方</button></div></div>' : '');
  }

  // ---------- 按鈕 ----------
  function resumeIfIdle() { if (!playing().length && saved().length) { SND.ready(); App.S.mixAt = Date.now(); App.syncMix(); } }
  function markSnd() { var t = st().t; if (t && TL.running(t) && t.ph === 'focus' && !t.snd) TL.act('snd'); }
  function setLevel(id, v) {
    SND.ready(); if (v > 0) resumeIfIdle();
    if (v > 0 && !playing().length) App.S.mixAt = Date.now();
    if (id.indexOf('u:') === 0 && !SND.hasUser(id)) { loadUser(id).then(function () { SND.set(id, v, App.optFor(id)); }, function (e) { toast(e.message); }); }
    else SND.set(id, v, App.optFor(id));
  }
  App.on({
    sndTog: function (el, id) {
      if (!known(id)) return;
      var v = st().mix.tr[id] || 0, nv = v > 0 ? 0 : (U.prev[id] || 40);
      if (v > 0) U.prev[id] = v;
      setLevel(id, nv);
      TL.update(function (s) { s.mix.tr[id] = nv; if (!nv) delete s.mix.tr[id]; s.mix.cur = ''; });
      if (nv) markSnd();
    },
    sndPro: function (el, id) { if (Date.now() - U.lastDrag < 400) return; U.pro = id; App.openSheet(proSheet); },
    sndAllOff: function () { SND.stopAll(); TL.update(function (s) { s.mix.tr = {}; s.mix.cur = ''; }); App.S.mixAt = 0; },
    sndCopy: function () { if (!saved().length) return; var r = curMix(), only = Object.keys(r.t).every(function (k) { return k.indexOf('u:') === 0; }); if (only) { toast('自己匯入的音檔不能分享，先加一個音庫裡的聲音'); return; } copyText(enc(r), '配方代碼複製好了，貼給朋友就能聽到一樣的組合'); },
    sndRev: function (el, k, v) { TL.update(function (s) { s.mix.rev = v; }); SND.reverb(v, st().mix.wet); },
    sndBal: function () { TL.update(function (s) { s.mix.bal = s.mix.bal === false; }); SND.balance(st().mix.bal !== false); },
    snd3d: function () { TL.update(function (s) { s.mix.sp3d = !s.mix.sp3d; }); App.syncMix(); if (st().mix.sp3d) toast('3D 聲場打開了，戴上耳機聽聽看'); },
    sndStop: function (el, k, v) {
      TL.update(function (s) { s.mix.stop = v === 'off' || v === 'focus' ? { k: v, min: s.mix.stop.min || 30 } : { k: 'min', min: +v }; });
      if (v !== 'off' && v !== 'focus') { App.S.mixAt = playing().length ? Date.now() : 0; toast(v + ' 分鐘後慢慢淡出'); }
    },
    sp3dReset: function () { TL.update(function (s) { saved().forEach(function (k) { if (s.mix.opt[k]) { delete s.mix.opt[k].x; delete s.mix.opt[k].y; } }); }); App.syncMix(); },
    sndRecipe: function (el, k) {
      var i = +k, sc = TL.find(TL.SCENES, st().me.scene) || TL.SCENES[0];
      if (i < 0) { App.applyMix(sc[4], sc[1]); toast('播放「' + sc[1] + '」'); return; }
      var R = App.RECIPES[i]; if (R) { App.applyMix(R[1], R[0]); toast('播放「' + R[0] + '」'); }
    },
    sndShuffle: function () {
      var pick = function (cats) { var L = SND.LIB.filter(function (x) { return cats.indexOf(x[2]) >= 0; }); return L[Math.floor(Math.random() * L.length)][0]; };
      var t = {}; [['rain', 'water'], ['home', 'animal', 'forest'], ['study', 'asmr', 'fantasy']].forEach(function (c, i) { var id = pick(c); t[id] = [55, 35, 22][i] + Math.floor(Math.random() * 12); });
      App.applyMix(t, '隨機搭配'); toast('隨機搭配：' + Object.keys(t).map(App.trackName).join('、'));
    },
    sndSaveSheet: function () { if (!saved().length) return; App.openSheet(saveSheet); },
    sndSave: function () {
      var el = document.querySelector('#tlsheet [data-i="pname"]'), r = curMix(), opt = {};
      Object.keys(r.t).forEach(function (k) { if (r.o[k]) opt[k] = r.o[k]; });
      var res = TL.act('preset', { n: el ? el.value : '', tr: r.t, opt: opt, rev: r.r, wet: r.w });
      if (!res.ev.some(function (x) { return x.k === 'err'; })) { App.closeSheet(); toast('存好了'); }
    },
    sndPreset: function (el, id) { var p = st().mix.presets.filter(function (x) { return x.id === id; })[0]; if (p) { playRecipe({ n: p.n, t: p.tr, o: p.opt, r: p.rev, w: p.wet }); toast('播放「' + p.n + '」'); } },
    sndPShare: function (el, id) {
      var p = st().mix.presets.filter(function (x) { return x.id === id; })[0]; if (!p) return;
      if (Object.keys(p.tr).every(function (k) { return k.indexOf('u:') === 0; })) { toast('這個配方只有自己的音檔，不能分享'); return; }
      U.share = enc({ n: p.n, t: p.tr, o: p.opt || {}, r: p.rev, w: p.wet }); App.openSheet(shareSheet);
    },
    sndPRen: function (el, id) { U.ren = id; App.openSheet(renSheet); },
    sndRenSave: function () { var el = document.querySelector('#tlsheet [data-i="prename"]'), v = el ? el.value.trim().slice(0, 20) : ''; if (!v) return; TL.update(function (s) { s.mix.presets.forEach(function (p) { if (p.id === U.ren) p.n = v; }); }); App.closeSheet(); },
    sndPDel: function (el, id) { var p = st().mix.presets.filter(function (x) { return x.id === id; })[0]; if (!p || !confirm('刪掉配方「' + p.n + '」？')) return; TL.update(function (s) { s.mix.presets = s.mix.presets.filter(function (x) { return x.id !== id; }); }); },
    sndCopyCode: function () { copyText(U.share, '複製好了'); var ta = document.querySelector('#tlsheet [data-i="scode"]'); if (ta) { ta.focus(); ta.select(); } },
    sndShareNative: function () { if (navigator.share) navigator.share({ title: '時光研究所的音境配方', text: U.share }).catch(function () { /* 取消分享 */ }); },
    sndImport: function () { U.imp = null; U.icode = ''; App.openSheet(importSheet); },
    sndDecode: function () { var el = document.querySelector('#tlsheet [data-i="icode"]'); U.icode = el ? el.value : ''; U.imp = dec(U.icode); if (!U.imp) toast('讀不懂這串代碼，確認是 TL1: 開頭的完整代碼'); App.paintSheet(); },
    sndImpPlay: function () { if (U.imp) playRecipe(U.imp); },
    sndImpSave: function () { var p = U.imp; if (!p) return; var r = TL.act('preset', { n: p.n, tr: p.t, opt: p.o, rev: p.r, wet: p.w }); if (!r.ev.some(function (x) { return x.k === 'err'; })) { App.closeSheet(); toast('存進我的配方了'); } },
    sndCat: function (el, k) { U.cat = k; TL.update(function (s) { s.mix.cat = k; }); },
    sndFav: function (el, id) { TL.update(function (s) { var i = s.mix.fav.indexOf(id); if (i >= 0) s.mix.fav.splice(i, 1); else s.mix.fav.unshift(id); }); },
    sndPin: function (el, id) {
      var P = pins(), i = P.indexOf(id);
      if (i < 0 && P.length >= 24) { toast('混音台最多放 24 軌，先拿掉一個'); return; }
      if (i >= 0 && P.length <= 1) return;
      TL.update(function (s) { var L = Array.isArray(s.mix.pins) && s.mix.pins.length ? s.mix.pins.filter(known) : PINS.slice(), j = L.indexOf(id); if (j >= 0) L.splice(j, 1); else L.push(id); s.mix.pins = L; });
      toast(i >= 0 ? '從混音台拿掉了' : '放上混音台了');
    },
    sndImportAudio: importAudio,
    sndMineDel: function (el, id) { dropMine(id); },
    proOpt: function (el, k, v) {
      var id = U.pro, val = k === 'sp' ? +v : v;
      TL.update(function (s) { var o = Object.assign({}, s.mix.opt[id] || {}); o[k] = val; s.mix.opt[id] = o; });
      var p = {}; p[k] = val; SND.opt(id, p);
    },
    proReset: function () { var id = U.pro; TL.update(function (s) { delete s.mix.opt[id]; delete s.mix.pan[id]; }); if (playing().indexOf(id) >= 0) SND.set(id, st().mix.tr[id] || 0, App.optFor(id)); }
  });
  App.acts.sndTog.quiet = true; App.acts.sndPro.quiet = true;
  App.enter({ pname: function () { App.act('sndSave'); }, prename: function () { App.act('sndRenSave'); }, sndq: function (el) { el.blur(); } });

  // ---------- 滑桿：拖的時候只改聲音和數字，放開才存 ----------
  function out(sel, txt) { document.querySelectorAll('#tlroot [data-o="' + sel + '"]').forEach(function (e) { e.textContent = txt; }); }
  App.input({
    sndVol: function (el, v, id) {
      v = +v; setLevel(id, v); out('v:' + id, v);
      var cell = el.closest('.tl-trk'); if (cell) { cell.classList.toggle('on', v > 0); cell.classList.remove('idle'); }
    },
    sndMaster: function (el, v) { SND.master(+v); out('masterv', v + '%'); out('master', '總音量 ' + v + '%'); },
    sndWet: function (el, v) { SND.reverb(null, +v); out('wet', '殘響量 ' + v + '%'); },
    proVol: function (el, v) { setLevel(U.pro, +v); out('pv', '音量 ' + v); },
    proPan: function (el, v) { SND.opt(U.pro, { pan: +v / 100 }); out('pp', '左右聲道 ' + panTxt(+v)); },
    proFd: function (el, v) { SND.opt(U.pro, { fd: +v }); out('pf', '淡入淡出 ' + v + ' 秒'); },
    sndQ: function (el, v, k, e) { if (e && e.isComposing) return; U.q = v; clearTimeout(U.qT); U.qT = setTimeout(App.render, 160); }
  });
  App.change({
    sndVol: function (el, v, id) { v = +v; TL.update(function (s) { if (v > 0) s.mix.tr[id] = v; else delete s.mix.tr[id]; s.mix.cur = ''; }); if (v > 0) markSnd(); },
    sndMaster: function (el, v) { TL.update(function (s) { s.mix.master = +v; }); },
    sndWet: function (el, v) { TL.update(function (s) { s.mix.wet = +v; }); },
    proVol: function (el, v) { var id = U.pro; v = +v; TL.update(function (s) { if (v > 0) s.mix.tr[id] = v; else delete s.mix.tr[id]; s.mix.cur = ''; }); if (v > 0) markSnd(); },
    proPan: function (el, v) { var id = U.pro; TL.update(function (s) { s.mix.opt[id] = Object.assign({}, s.mix.opt[id] || {}, { pan: +v / 100 }); delete s.mix.pan[id]; }); },
    proFd: function (el, v) { var id = U.pro; TL.update(function (s) { s.mix.opt[id] = Object.assign({}, s.mix.opt[id] || {}, { fd: +v }); }); }
  });

  // ---------- 3D 聲場：拖動聲音的位置（拖的時候只改聲音，放開才存） ----------
  var drag = null;
  function placeEl(el, x, y) { el.style.left = (50 + x * 42).toFixed(1) + '%'; el.style.top = (50 + y * 42).toFixed(1) + '%'; }
  function commitPos(id, x, y) { TL.update(function (s) { s.mix.opt[id] = Object.assign({}, s.mix.opt[id] || {}, { x: x, y: y }); }); }
  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest('[data-src]'), f = b && b.closest('[data-field]'); if (!f) return;
    drag = { id: b.getAttribute('data-src'), el: b, r: f.getBoundingClientRect(), sx: e.clientX, sy: e.clientY, moved: false, x: 0, y: 0 };
    try { b.setPointerCapture(e.pointerId); } catch (x) { /* 略過 */ }
  });
  document.addEventListener('pointermove', function (e) {
    if (!drag) return;
    if (!drag.moved && Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) < 6) return;
    e.preventDefault();
    var r = drag.r, x = ((e.clientX - r.left) / r.width - 0.5) / 0.42, y = ((e.clientY - r.top) / r.height - 0.5) / 0.42, d = Math.sqrt(x * x + y * y);
    if (d > 1) { x /= d; y /= d; }
    drag.x = Math.round(x * 100) / 100; drag.y = Math.round(y * 100) / 100;
    if (!drag.moved) { drag.moved = true; drag.el.classList.add('drag'); }
    placeEl(drag.el, drag.x, drag.y); SND.opt(drag.id, { x: drag.x, y: drag.y });
  }, { passive: false });
  function endDrag() { if (!drag) return; var d = drag; drag = null; d.el.classList.remove('drag'); if (d.moved) { U.lastDrag = Date.now(); commitPos(d.id, d.x, d.y); } }
  document.addEventListener('pointerup', endDrag); document.addEventListener('pointercancel', endDrag);
  document.addEventListener('keydown', function (e) {
    var b = e.target.closest && e.target.closest('[data-src]'); if (!b) return;
    var dx = { ArrowLeft: -0.1, ArrowRight: 0.1 }[e.key] || 0, dy = { ArrowUp: -0.1, ArrowDown: 0.1 }[e.key] || 0; if (!dx && !dy) return;
    e.preventDefault();
    var id = b.getAttribute('data-src'), o = App.optFor(id), x = TL.clamp(Math.round(((o.x || 0) + dx) * 100) / 100, -1, 1), y = TL.clamp(Math.round(((o.y || 0) + dy) * 100) / 100, -1, 1);
    placeEl(b, x, y); SND.opt(id, { x: x, y: y }); commitPos(id, x, y);
    setTimeout(function () { var nb = document.querySelector('[data-src="' + id + '"]'); if (nb) nb.focus(); }, 40);
  });

  // 打中文時（選字中）不重畫，選好字才搜尋
  document.addEventListener('compositionend', function (e) { if (e.target.getAttribute && e.target.getAttribute('data-r') === 'sndQ') { U.q = e.target.value; clearTimeout(U.qT); U.qT = setTimeout(App.render, 60); } });

  // 定時停止的倒數（每秒更新那一行字就好）
  var lastS = 0;
  App.tick(function (now) { if (now - lastS < 1000) return; lastS = now; var e = document.querySelector('#tlroot [data-live="sstop"]'); if (e) { var t = stopInfo(); if (e.textContent !== t) e.textContent = t; } });
})();
