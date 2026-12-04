/* 餘溫 · 自己上傳的背景圖（主畫面桌布、聊天背景的「我的」分類）
   - 圖存在這台裝置的 IndexedDB（warmth-walls / img），每一張：{ id, scope: 'home'|'chat', at, url: data:image/jpeg }
   - 每個 scope 最多 MAX 張，超過就丟最舊的
   - 「正在用的那一張」仍然照原本的方式存（主畫面：localStorage warmth.wallpaper；聊天：warmth.chat.wallimg.<範圍>），
     所以舊的設定不會變、雲端存檔的行為也跟原本的「上傳桌布」一樣；這裡只是讓之前上傳過的圖可以再選一次
   - 縮圖：長邊 1600px 的 JPEG（WarmthWallLib.fit）
   window.WarmthWallLib：list(scope) → Promise<[item]>、add(scope, url) → Promise<item>、del(id) → Promise、fit(file) → Promise<dataURL> */
(function () {
  'use strict';
  if (window.WarmthWallLib) return;
  var MAX = 12, dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      try {
        var r = indexedDB.open('warmth-walls', 1);
        r.onupgradeneeded = function () { var d = r.result; if (!d.objectStoreNames.contains('img')) d.createObjectStore('img', { keyPath: 'id' }); };
        r.onsuccess = function () { res(r.result); };
        r.onerror = function () { rej(r.error); };
      } catch (e) { rej(e); }
    });
    dbp.catch(function () { dbp = null; });
    return dbp;
  }
  function all() {
    return db().then(function (d) {
      return new Promise(function (res) {
        var out = [], t = d.transaction('img', 'readonly'), q = t.objectStore('img').openCursor();
        q.onsuccess = function () { var c = q.result; if (c) { out.push(c.value); c.continue(); } };
        t.oncomplete = function () { res(out); };
        t.onerror = function () { res([]); };
      });
    }).catch(function () { return []; });
  }
  function list(scope) { return all().then(function (L) { return L.filter(function (x) { return x && x.scope === scope && typeof x.url === 'string'; }).sort(function (a, b) { return b.at - a.at; }); }); }
  function put(fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) { var t = d.transaction('img', 'readwrite'); fn(t.objectStore('img')); t.oncomplete = function () { res(); }; t.onerror = function () { rej(t.error); }; t.onabort = function () { rej(t.error); }; });
    });
  }
  function add(scope, url) {
    return list(scope).then(function (L) {
      var same = L.filter(function (x) { return x.url === url; })[0];
      if (same) return same;
      var item = { id: scope + ':' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), scope: scope, at: Date.now(), url: url };
      var drop = L.slice(MAX - 1);
      return put(function (st) { drop.forEach(function (x) { st.delete(x.id); }); st.put(item); }).then(function () { return item; });
    });
  }
  function del(id) { return put(function (st) { st.delete(id); }); }
  // 讀圖片檔、縮到長邊 1600px 的 JPEG
  function fit(file, max) {
    max = max || 1600;
    return new Promise(function (res, rej) {
      if (!file || !/^image\//.test(file.type || 'image/')) { rej(new Error('請選一張圖片')); return; }
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        try {
          var k = Math.min(1, max / Math.max(im.width, im.height)), cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(im.width * k)); cv.height = Math.max(1, Math.round(im.height * k));
          var g = cv.getContext('2d'); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height);
          res(cv.toDataURL('image/jpeg', 0.82));
        } catch (e) { rej(new Error('這張圖片讀不出來')); }
        try { URL.revokeObjectURL(u); } catch (e) { /* 略過 */ }
      };
      im.onerror = function () { rej(new Error('這張圖片讀不出來')); };
      im.src = u;
    });
  }
  window.WarmthWallLib = { MAX: MAX, list: list, add: add, del: del, fit: fit };
})();
