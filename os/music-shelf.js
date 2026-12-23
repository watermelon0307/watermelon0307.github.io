/* 餘溫 WARMTH · 音樂收藏（os/music-shelf.js；window.WarmthShelf，音樂頁與外殼共用）
   紅心與歌單都是餘溫自己的，存在 localStorage「warmth.music.shelf.v1」（yw-idn 依身分分開；跟著雲端存檔與備份走），
   不會寫回網易雲或任何音樂平台。TA 幫你加的（os/music-ta.js，要你先打開開關）會記下是誰加的。
   形狀：{ v:1, liked:[歌], lists:[{ id, name, by, at, songs:[歌] }] }
   歌：{ id, t 歌名, a 歌手, al 專輯, pic 封面, d 秒數, at 加入時間, by:'me'|角色 id, local?:本機歌的 track id }
     id 是網易雲的歌曲編號；本機的歌用 os/music-local.js 的編號（音檔只在加進來的那台裝置，換裝置會照實說找不到）。 */
(function () {
  'use strict';
  if (window.WarmthShelf) return;
  var KEY = 'warmth.music.shelf.v1', MAX_LIKED = 500, MAX_LISTS = 50, MAX_SONGS = 200;
  var subs = [];
  function clip(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n); }
  function song(s, by) {
    var id = Math.abs(Number(s && s.id));
    if (!(id > 0) || !clip(s.t, 80)) return null;
    var o = { id: id, t: clip(s.t, 80), a: clip(Array.isArray(s.a) ? s.a.join(' / ') : s.a, 80), al: clip(s.al, 80), pic: /^https?:\/\//.test(s.pic || '') ? String(s.pic).slice(0, 300) : '', d: Math.max(0, Math.round(Number(s.d) || 0)), at: Number(s.at) || Date.now(), by: clip(by || s.by || 'me', 80) };
    if (s.local) o.local = clip(s.local, 80);
    return o;
  }
  /** 讀不懂的內容：回 { broken:true }，之後的寫入一律拒絕，不拿空白蓋掉使用者的收藏 */
  function read() {
    var raw = null, o = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { return { v: 1, liked: [], lists: [], broken: true }; }
    if (raw == null) return { v: 1, liked: [], lists: [] };
    try { o = JSON.parse(raw); } catch (e) { o = null; }
    if (!o || o.v !== 1 || !Array.isArray(o.liked) || !Array.isArray(o.lists)) return { v: 1, liked: [], lists: [], broken: true };
    return o;
  }
  function write(o) {
    if (o.broken) return { ok: false, why: '收藏的資料讀不懂，為了不蓋掉它，這次沒有存' };
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { return { ok: false, why: '這台裝置的空間不夠，沒有存起來' }; }
    fire(); return { ok: true };
  }
  function fire() { subs.slice().forEach(function (f) { try { f(); } catch (e) { /* 略過 */ } }); }
  function has(arr, id) { id = Math.abs(Number(id)); for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return i; return -1; }
  function list(o, id) { for (var i = 0; i < o.lists.length; i++) if (o.lists[i].id === id) return o.lists[i]; return null; }

  window.WarmthShelf = {
    read: read,
    isLiked: function (id) { return has(read().liked, id) >= 0; },
    /** 紅心開／關 → { ok, on, why } */
    like: function (s, on, by) {
      var o = read(), i = has(o.liked, s && s.id), r;
      if (on === i >= 0) return { ok: true, on: on, same: true };
      if (on) {
        var x = song(s, by); if (!x) return { ok: false, why: '這首歌的資料不完整' };
        if (o.liked.length >= MAX_LIKED) return { ok: false, why: '收藏最多 ' + MAX_LIKED + ' 首，先移掉幾首' };
        o.liked.unshift(x);
      } else o.liked.splice(i, 1);
      r = write(o); r.on = on; return r;
    },
    addList: function (name, by) {
      var o = read(); name = clip(name, 30);
      if (!name) return { ok: false, why: '歌單要有名字' };
      for (var i = 0; i < o.lists.length; i++) if (o.lists[i].name === name) return { ok: true, id: o.lists[i].id, same: true };
      if (o.lists.length >= MAX_LISTS) return { ok: false, why: '歌單最多 ' + MAX_LISTS + ' 個' };
      var L = { id: 'ml' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: name, by: clip(by || 'me', 80), at: Date.now(), songs: [] };
      o.lists.unshift(L); var r = write(o); r.id = L.id; return r;
    },
    renameList: function (id, name) { var o = read(), L = list(o, id); name = clip(name, 30); if (!L || !name) return { ok: false, why: '找不到這個歌單' }; L.name = name; return write(o); },
    removeList: function (id) { var o = read(), n = o.lists.length; o.lists = o.lists.filter(function (x) { return x.id !== id; }); return o.lists.length === n ? { ok: false, why: '找不到這個歌單' } : write(o); },
    addTo: function (id, s, by) {
      var o = read(), L = list(o, id), x = song(s, by);
      if (!L) return { ok: false, why: '找不到這個歌單' };
      if (!x) return { ok: false, why: '這首歌的資料不完整' };
      if (has(L.songs, x.id) >= 0) return { ok: true, same: true, name: L.name };
      if (L.songs.length >= MAX_SONGS) return { ok: false, why: '一個歌單最多 ' + MAX_SONGS + ' 首' };
      L.songs.push(x); var r = write(o); r.name = L.name; return r;
    },
    removeFrom: function (id, songId) { var o = read(), L = list(o, id), i = L ? has(L.songs, songId) : -1; if (i < 0) return { ok: false, why: '歌單裡沒有這首' }; L.songs.splice(i, 1); var r = write(o); r.name = L.name; return r; },
    onChange: function (f) { subs.push(f); return function () { subs = subs.filter(function (x) { return x !== f; }); }; }
  };
  window.addEventListener('storage', function (e) { if (e.key === null || String(e.key || '').slice(-KEY.length) === KEY) fire(); });
})();
