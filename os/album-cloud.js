/* 相簿 · 雲端相簿（window.WarmthAlbumCloud）
 *
 * 照片和相冊備份到 Supabase Storage 的私人 bucket「warmth-saves」（和雲端存檔同一個，見 yw-cloud-save.js）：
 *   <帳號 id>/<身分範圍>/album/o/<sha256>   原圖（內容定址，同一張只傳一次）
 *   <帳號 id>/<身分範圍>/album/e/<sha256>   編輯後的版本
 *   <帳號 id>/<身分範圍>/album/manifest.json  照片資料、相冊、刪除紀錄
 * Storage 的 policy 只讓本人讀寫自己的資料夾，也會檢查帳號的總容量（warmth_save__room；相簿加購空間見
 * supabase/migrations/20270103_warmth_album_space.sql）。沒有端對端加密。
 *
 * 合併規則：照片以 id 對齊，mt（修改時間）新的那份贏；一邊永久刪除（gone 紀錄）而另一邊在那之後沒改過，就兩邊都刪。
 * 相冊：比較新的那份清單為主，另一份才有的相冊（沒被刪掉的）補進去。
 * 私密照片預設不上傳（prefs.cloudPriv 才傳）。超過 100 MB 的檔案不傳（bucket 的單檔上限）。
 * 要登入 WARMTH 帳號；在主畫面（外殼）裡打開相簿才拿得到登入狀態。
 */
(function () {
  'use strict';
  if (window.WarmthAlbumCloud) return;
  var DB = window.WarmthAlbum;
  var BUCKET = 'warmth-saves', MAX_FILE = 100 * 1048576;
  var TOP = (function () { try { return window.top; } catch (e) { return window; } })();

  function cfg() { var c = (TOP && TOP.YOWEN_AUTH_CONFIG) || window.YOWEN_AUTH_CONFIG || {}; return { url: String(c.supabaseUrl || '').replace(/\/+$/, ''), key: String(c.supabasePublishableKey || c.supabaseAnonKey || '') }; }
  function token() { var Y = TOP && TOP.YowenID; if (!Y || typeof Y.accessToken !== 'function') return Promise.resolve(''); return Promise.resolve().then(function () { return Y.accessToken(); }).then(function (x) { return x || ''; }, function () { return ''; }); }
  function uidOf(tok) { try { var p = String(tok).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); while (p.length % 4) p += '='; return String(JSON.parse(atob(p)).sub || ''); } catch (e) { return ''; } }
  function scope() { var I = TOP && TOP.YWIdn; return (I && I.scope) || 'origin'; }
  function err(code, msg) { var e = new Error(msg); e.code = code; return e; }

  var ST = { state: 'off', msg: '', at: 0, p: 0, used: 0, max: 0 }, subs = [];
  function set(o) { Object.assign(ST, o); subs.slice().forEach(function (f) { try { f(ST); } catch (e) { /* 略過 */ } }); }
  function onChange(f) { subs.push(f); return function () { var i = subs.indexOf(f); if (i >= 0) subs.splice(i, 1); }; }

  function http(method, path, body, headers) {
    var c = cfg();
    if (!c.url) return Promise.reject(err('NA', '雲端相簿還沒開通（這個版本沒有設定後端）'));
    return token().then(function (tok) {
      if (!tok) throw err('AUTH', '要先登入 WARMTH 帳號');
      var h = Object.assign({ authorization: 'Bearer ' + tok }, headers || {}); if (c.key) h.apikey = c.key;
      return fetch(c.url + path, { method: method, headers: h, body: body });
    }).then(function (r) {
      if (r.ok) return r;
      return r.json().catch(function () { return {}; }).then(function (j) {
        var m = String((j && (j.message || j.error)) || r.statusText || '');
        if (/row-level security|violates/i.test(m)) throw err('FULL', '雲端空間滿了');
        if (r.status === 404 || /not.?found/i.test(m)) throw err('MISSING', m);
        if (r.status === 401 || r.status === 403) throw err('AUTH', '登入過期了，請重新登入');
        throw err('HTTP', m || ('HTTP ' + r.status));
      });
    }, function (e) { if (e && e.code) throw e; throw err('NET', '連不上雲端'); });
  }
  function base() { return token().then(function (tok) { var u = uidOf(tok); if (!u) throw err('AUTH', '要先登入 WARMTH 帳號'); return u + '/' + scope() + '/album/'; }); }
  var enc = function (p) { return p.split('/').map(encodeURIComponent).join('/'); };
  function stPut(path, blob, type) { return http('POST', '/storage/v1/object/' + BUCKET + '/' + enc(path), blob, { 'content-type': type || 'application/octet-stream', 'x-upsert': 'true' }); }
  function stGet(path) { return http('GET', '/storage/v1/object/authenticated/' + BUCKET + '/' + enc(path)).then(function (r) { return r.blob(); }); }
  function stList(prefix) {
    var out = {};
    function page(off) {
      return http('POST', '/storage/v1/object/list/' + BUCKET, JSON.stringify({ prefix: prefix, limit: 1000, offset: off }), { 'content-type': 'application/json' }).then(function (r) { return r.json(); }).then(function (L) {
        (Array.isArray(L) ? L : []).forEach(function (o) { if (o && o.name && o.id !== null) out[o.name] = (o.metadata && o.metadata.size) || 0; });
        return Array.isArray(L) && L.length >= 1000 ? page(off + 1000) : out;
      });
    }
    return page(0);
  }
  function stDel(paths) { return paths.length ? http('DELETE', '/storage/v1/object/' + BUCKET, JSON.stringify({ prefixes: paths }), { 'content-type': 'application/json' }) : Promise.resolve(); }
  function rpc(name, args) { return http('POST', '/rest/v1/rpc/' + name, JSON.stringify(args || {}), { 'content-type': 'application/json' }).then(function (r) { return r.json(); }); }

  function sha(blob) {
    return blob.arrayBuffer().then(function (b) { return crypto.subtle.digest('SHA-256', b); }).then(function (h) { return Array.from(new Uint8Array(h)).map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); });
  }

  /** 容量：{ used, max, extra }（max＝帳號總上限，含加購的相簿空間；used＝整個帳號在雲端用掉的，含聊天存檔） */
  function quota() {
    return rpc('warmth_save_usage', {}).then(function (u) {
      var q = { used: +(u && u.bytes) || 0, max: +(u && u.max_bytes) || 0, extra: +(u && u.extra_bytes) || 0, until: (u && u.extra_until) || null };
      set({ used: q.used, max: q.max });
      return q;
    });
  }

  var running = null, again = false;
  function sync(opt) {
    opt = opt || {};
    if (running) { again = true; return running; }
    running = run(opt).then(function (r) { running = null; if (again) { again = false; setTimeout(function () { sync(); }, 1500); } return r; }, function (e) {
      running = null; again = false;
      set({ state: 'err', msg: e && e.message ? e.message : '同步失敗', code: e && e.code });
      throw e;
    });
    return running;
  }
  function run() {
    var B, prefs, remote, have, up = 0, down = 0, del = 0;
    set({ state: 'sync', msg: '比對中…', p: 0 });
    return Promise.all([base(), DB.prefs(), DB.all(), DB.albums(), DB.kv('gone'), DB.kv('goneA'), DB.kv('albumsAt')]).then(function (rs) {
      B = rs[0]; prefs = rs[1];
      var local = { photos: rs[2], albums: rs[3], gone: rs[4] || {}, goneA: rs[5] || {}, albumsAt: rs[6] || 0 };
      return Promise.all([
        stGet(B + 'manifest.json').then(function (b) { return b.text(); }).then(function (t) { return JSON.parse(t); }).catch(function (e) { if (e && e.code === 'MISSING') return null; if (e instanceof SyntaxError) return null; throw e; }),
        stList(B + 'o/'), stList(B + 'e/')
      ]).then(function (r2) {
        remote = r2[0] || { v: 1, photos: [], albums: [], gone: {}, goneA: {}, albumsAt: 0 };
        have = { o: r2[1], e: r2[2] };
        return merge(local, remote);
      });
    }).then(function (plan) {
      var total = plan.down.length + plan.up.length || 1, done = 0;
      function tick(label) { done++; set({ state: 'sync', msg: label + ' ' + done + '/' + total, p: Math.round(done / total * 100) }); }
      // 1. 拿回別台的（新的照片、或雲端比較新的版本）
      return plan.down.reduce(function (pr, r) {
        return pr.then(function () {
          var lp = DB.byId(r.id);
          var needO = !lp || lp.osha !== r.osha, needE = r.esha && (!lp || lp.esha !== r.esha);
          return Promise.all([needO && r.osha ? stGet(B + 'o/' + r.osha) : DB.blob('o:' + r.id), needE ? stGet(B + 'e/' + r.esha) : (r.esha ? DB.blob('e:' + r.id) : null)]).then(function (bs) {
            if (!bs[0]) return;
            if (!lp || needO || needE || (!r.esha && lp.esha)) return DB.addRemote(r, bs[0], bs[1]).then(function () { down++; });
            return DB.put(Object.assign(lp, r), true).then(function () { down++; });
          }).catch(function () { /* 這張先跳過，下次再試 */ }).then(function () { tick('下載'); });
        });
      }, Promise.resolve()).then(function () {
        // 2. 刪掉別台已經永久刪除的
        return plan.kill.length ? DB.destroy(plan.kill, true).then(function () { del = plan.kill.length; }) : null;
      }).then(function () {
        // 3. 上傳這台新的、或比較新的
        return plan.up.reduce(function (pr, p) {
          return pr.then(function () {
            if (p.priv && !prefs.cloudPriv) { tick('上傳'); return; }
            return Promise.all([DB.blob('o:' + p.id), DB.blob('e:' + p.id)]).then(function (bs) {
              var o = bs[0], e = bs[1];
              if (!o || o.size > MAX_FILE || (e && e.size > MAX_FILE)) return;
              return Promise.all([p.osha ? p.osha : sha(o), e ? sha(e) : null]).then(function (h) {
                var ch = p.osha !== h[0] || (p.esha || null) !== (h[1] || null);
                p.osha = h[0]; if (h[1]) p.esha = h[1]; else delete p.esha;
                return (have.o[h[0]] ? Promise.resolve() : stPut(B + 'o/' + h[0], o, o.type)).then(function () {
                  return e && !have.e[h[1]] ? stPut(B + 'e/' + h[1], e, e.type) : null;
                }).then(function () { up++; if (ch) return DB.put(p, true); });
              });
            }).then(function () { tick('上傳'); });
          });
        }, Promise.resolve());
      }).then(function () { return Promise.all([DB.all(), DB.albums(), DB.kv('gone'), DB.kv('goneA')]); }).then(function (rs) {
        // 4. 相冊
        var albums = plan.albums || rs[1];
        var save = plan.albums ? DB.saveAlbums(plan.albums, true).then(function () { return DB.kv('albumsAt', plan.albumsAt); }) : Promise.resolve();
        return save.then(function () {
          var gone = Object.assign({}, remote.gone || {}, rs[2] || {}), goneA = Object.assign({}, remote.goneA || {}, rs[3] || {});
          var cut = Date.now() - 400 * DB.DAY;                                  // 刪除紀錄留一年多就夠了
          Object.keys(gone).forEach(function (k) { if (gone[k] < cut) delete gone[k]; });
          var list = rs[0].filter(function (p) { return p.osha && (!p.priv || prefs.cloudPriv); }).map(function (p) { var m = JSON.parse(JSON.stringify(p)); return m; });
          var man = { v: 1, at: Date.now(), photos: list, albums: albums, albumsAt: plan.albumsAt, gone: gone, goneA: goneA };
          return stPut(B + 'manifest.json', new Blob([JSON.stringify(man)], { type: 'application/json' }), 'application/json').then(function () {
            // 雲端沒有任何一張照片用到的檔案：刪掉（兩邊都已經是最新的清單）
            var useO = {}, useE = {};
            list.forEach(function (p) { useO[p.osha] = 1; if (p.esha) useE[p.esha] = 1; });
            var junk = Object.keys(have.o).filter(function (h) { return !useO[h]; }).map(function (h) { return B + 'o/' + h; })
              .concat(Object.keys(have.e).filter(function (h) { return !useE[h]; }).map(function (h) { return B + 'e/' + h; }));
            return stDel(junk.slice(0, 500)).catch(function () { /* 下次再清 */ });
          });
        });
      }).then(function () { return DB.setPrefs({ cloudAt: Date.now() }); }).then(function () {
        set({ state: 'idle', msg: '', at: Date.now(), p: 100 });
        quota().catch(function () { /* 略過 */ });
        return { up: up, down: down, del: del };
      });
    });
  }

  function merge(local, remote) {
    var L = {}, R = {}, down = [], up = [], kill = [];
    local.photos.forEach(function (p) { L[p.id] = p; });
    (remote.photos || []).forEach(function (p) { if (p && p.id) R[p.id] = p; });
    var rg = remote.gone || {}, lg = local.gone || {};
    Object.keys(R).forEach(function (id) {
      var r = R[id], l = L[id];
      if (!l) { if (!lg[id]) down.push(r); return; }
      if ((+r.mt || 0) > (+l.mt || 0)) down.push(r);
    });
    local.photos.forEach(function (l) {
      if (rg[l.id] && (+l.mt || 0) <= rg[l.id]) { kill.push(l.id); return; }
      var r = R[l.id];
      if (!r || (+l.mt || 0) > (+r.mt || 0) || !l.osha) up.push(l);
    });
    // 相冊：比較新的清單為主
    var la = local.albums || [], ra = remote.albums || [], newer, older, at;
    if ((+remote.albumsAt || 0) > (+local.albumsAt || 0)) { newer = ra; older = la; at = +remote.albumsAt; } else { newer = la; older = ra; at = +local.albumsAt || Date.now(); }
    var gA = Object.assign({}, remote.goneA || {}, local.goneA || {}), ids = {};
    var out = newer.filter(function (a) { return !gA[a.id]; });
    out.forEach(function (a) { ids[a.id] = 1; });
    older.forEach(function (a) { if (!ids[a.id] && !gA[a.id]) out.push(a); });
    var changed = JSON.stringify(out) !== JSON.stringify(la);
    return { down: down, up: up, kill: kill, albums: changed ? out : null, albumsAt: at };
  }

  // 自動同步：開了雲端相簿，打開相簿時同步一次；之後有改動，停 20 秒再同步
  var tm = 0;
  function auto() {
    DB.prefs().then(function (p) {
      if (!p.cloud) { set({ state: 'off' }); return; }
      set({ state: 'idle', at: p.cloudAt || 0 });
      sync().catch(function () { /* 狀態裡看得到 */ });
      DB.on(function (what) {
        if (what !== 'photos' && what !== 'albums') return;
        DB.prefs().then(function (q) { if (!q.cloud) return; clearTimeout(tm); tm = setTimeout(function () { sync().catch(function () { /* 略過 */ }); }, 20000); });
      });
    });
  }
  function enable() {
    return token().then(function (t) { if (!t) throw err('AUTH', '要先登入 WARMTH 帳號'); if (!cfg().url) throw err('NA', '雲端相簿還沒開通'); })
      .then(function () { return DB.setPrefs({ cloud: true }); }).then(function () { return sync(); });
  }
  function disable() { return DB.setPrefs({ cloud: false }).then(function () { set({ state: 'off', msg: '' }); }); }
  function signedIn() { return token().then(function (t) { return !!t; }); }

  window.WarmthAlbumCloud = { status: function () { return ST; }, onChange: onChange, sync: sync, enable: enable, disable: disable, quota: quota, signedIn: signedIn, auto: auto };
})();
