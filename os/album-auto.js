/* 相簿自動收（window.WarmthAlbumAuto；os/album.js 用，2026-12-22）
   把聊天裡的圖片、AI 畫的圖另存一份進相簿。預設關閉，打開前相簿會先講清楚。
   - 圖從本機後端 GET /api/album/pictures 來（只列圖片，不含貼圖、語音、頭像）；不連外。
   - 打開相簿時收「打開這個功能之後」的新圖；以前的用「補收」，不限最近 100 則。
   - 不重複：看來源網址。比對時連私密照片、最近刪除的都算，所以私密的不會又冒出一張公開的。
   - 收過的來源記在相簿自己的 kv（auto），所以你永久刪掉的不會再收回來；要收回來要自己按。
   - 等一下就會刪掉的螢幕畫面（給 TA 看畫面）不收。 */
(function () {
  'use strict';
  var DB = window.WarmthAlbum, W = window.WOS;
  if (!DB || window.WarmthAlbumAuto) return;
  var KEY = 'auto', DAY = 864e5, MAX_SEEN = 20000, busy = null;
  function fetchPic(u) { return W && W.host && W.host.fetch ? Promise.resolve(W.host.fetch(u)) : fetch(u); }
  function live() { return !!(W && W.live) && (!W.isCurrentProfile || W.isCurrentProfile()); }
  async function state() { var s = await DB.kv(KEY); return Object.assign({ v: 1, on: false, chat: true, drawn: true, since: 0, mark: 0, seen: [] }, s && s.v === 1 ? s : {}); }
  // 每次都重讀再合併：另一個視窗可能剛改過開關
  async function save(patch, add) {
    var s = await state(), seen = s.seen;
    if (add && add.length) { var h = new Set(seen); add.forEach(function (x) { h.add(x); }); seen = Array.from(h).slice(-MAX_SEEN); }
    s = Object.assign(s, patch, { seen: seen });
    await DB.kv(KEY, s); return s;
  }
  async function set(patch) {
    var was = await state();
    if (patch.on && !was.on) patch = Object.assign({ since: Date.now(), mark: Date.now() }, patch);
    return save(patch);
  }
  function screens() {
    try { return new Set((JSON.parse(localStorage.getItem('yw.screen.pending') || '[]') || []).map(function (x) { return x && x.id; })); } catch (e) { return new Set(); }
  }
  // 一則訊息裡的圖（貼圖、語音、頭像不算）
  function paths(m) {
    var out = [], RE = /^\/uploads\/[\w.-]+$/;
    function scan(v, d) {
      if (d > 3 || v == null) return;
      if (typeof v === 'string') { if (RE.test(v) && !/\.(mp3|m4a|wav|ogg|opus|aac|webm|mp4|mov|pdf|txt|json|zip)$/i.test(v)) out.push(v); return; }
      if (Array.isArray(v)) { v.forEach(function (x) { scan(x, d + 1); }); return; }
      if (typeof v === 'object') Object.keys(v).forEach(function (k) { if (!/avatar|sticker|voice|audio/i.test(k)) scan(v[k], d + 1); });
    }
    if (/sticker|voice|audio/.test(m.kind || '')) return out;
    if (m.kind === 'image' && m.meta && (m.meta.video || m.meta.album) || m.kind === 'action' && m.meta && m.meta.video) return out;   // 影片只有取給 TA 看的幾格畫面，不當照片收；本來就從相簿傳的不再收一次
    scan(m.meta, 0);
    if (/image|photo/.test(m.kind || '') && RE.test(m.content)) out.push(m.content);
    return out;
  }
  // 本機後端給的上傳檔沒有格式，看檔頭認；認不出來的不是圖片，不收
  function picture(buf) {
    var a = new Uint8Array(buf.slice(0, 16)), t = String.fromCharCode.apply(null, a), type =
      a[0] === 137 && t.slice(1, 4) === 'PNG' ? 'image/png' : a[0] === 255 && a[1] === 216 ? 'image/jpeg' : t.slice(0, 3) === 'GIF' ? 'image/gif' :
      t.slice(0, 4) === 'RIFF' && t.slice(8, 12) === 'WEBP' ? 'image/webp' : t.slice(4, 8) === 'ftyp' ? (/avi[fs]/.test(t.slice(8, 12)) ? 'image/avif' : /hei|hev|mif1/.test(t.slice(8, 12)) ? 'image/heic' : '') : '';
    return type ? new Blob([buf], { type: type }) : null;
  }
  function chatItem(m, conv, chs) {
    var mine = m.sender === 'user' || m.sender === 'me', one = conv.type === 'direct' && chs[conv.members && conv.members[0]];
    var ch = mine ? one : chs[m.sender] || one, title = conv.title || (ch && ch.name) || '聊天';
    return { at: m.createdAt, src: 'chat', kind: ['chat'], ai: !mine, chars: ch ? [{ id: String(ch.id), name: ch.name }] : [], name: (mine ? '我傳給 ' : '') + title, note: '' };
  }

  /* 收圖。o：{ all:補收以前的, back:連以前刪掉的也收, chat, drawn, progress(狀態), stopped() }
     回傳 { got, gone（以前刪掉、這次沒收）, lost（檔案已經不在）, bad（讀取失敗）, full, stopped } */
  async function run(o) {
    while (busy) await busy.catch(function () { /* 上一輪自己會說 */ });   // 排隊，不接別人那一輪的結果
    busy = (async function () {
      var r = { got: 0, looked: 0, gone: 0, lost: 0, bad: 0, full: false, stopped: false };
      if (!live()) throw new Error('從 WARMTH 主畫面打開相簿，才拿得到聊天圖片');
      var s = await state(), want = { chat: o.chat == null ? s.chat : o.chat, drawn: o.drawn == null ? s.drawn : o.drawn };
      var from = o.all ? 0 : Math.max(s.since, s.mark - DAY), started = 0, skip = screens(), seen = new Set(s.seen), fresh = [];
      var rows = await DB.all(), have = new Set(rows.map(function (p) { return p.origin; }).filter(Boolean));   // 含私密與最近刪除
      var bytes = new Set(rows.filter(function (p) { return !p.origin && !p.del; }).map(function (p) { return p.at + ':' + p.size; }));   // 從雲端下載回來的沒有來源，看時間與檔案大小
      rows.forEach(function (p) { if (p.origin && !seen.has(p.origin) && /^chat:/.test(p.origin)) fresh.push(p.origin); });   // 以前手動收的也記著
      var stop = function () { if (!live() || (o.stopped && o.stopped())) { r.stopped = true; return true; } return false; };
      var tell = function () { if (o.progress) o.progress(r); };
      async function one(u, meta) {
        var org = 'chat:' + u;
        if (have.has(org) || (!o.back && seen.has('same:' + org))) return;
        if (seen.has(org) && !o.back) { r.gone++; return; }
        try {
          var res = await fetchPic(u);
          if (res && res.status === 404) { r.lost++; return; }
          if (!res || !res.ok) throw new Error('x');
          var b = await picture(await res.arrayBuffer());
          if (!b) { have.add(org); return; }
          if (stop()) return;
          var same = bytes.has(meta.at + ':' + b.size);
          if (!same) { await DB.add(b, Object.assign({ origin: org }, meta), null, live); r.got++; }
          have.add(org); fresh.push((same ? 'same:' : '') + org);
        } catch (e) {
          if (e && (e.name === 'QuotaExceededError' || /空間/.test(e.message || ''))) r.full = true; else r.bad++;
        }
      }
      if (want.drawn && !stop()) {
        var d = await W.api('/api/album/pictures?what=drawn&since=' + from);
        started = started || d.now;
        for (const x of d.items) {
          if (stop() || r.full) break;
          await one(x.url, { at: x.createdAt, src: 'char', kind: ['daily'], ai: true, chars: [{ id: String(x.characterId), name: x.name }], name: x.name + ' 拍的照片', note: x.caption || '' });
          tell();
        }
      }
      if (want.chat && !r.full && !stop()) {
        var two = await Promise.all([W.api('/api/conversations'), W.api('/api/characters').catch(function () { return []; })]), convs = {}, chs = {};
        (two[0] || []).forEach(function (c) { if (c && c.id) convs[c.id] = c; });
        (two[1] || []).forEach(function (c) { if (c && c.id) chs[c.id] = c; });
        for (var at = 0; !r.full && !stop();) {
          var pg = await W.api('/api/album/pictures?since=' + from + (at ? '&before=' + at : ''));
          started = started || pg.now;
          for (const m of pg.items) {
            if (r.full || stop()) break;
            if (skip.has(m.id) || !convs[m.conversationId]) continue;
            r.looked++;
            for (const u of paths(m)) { if (r.full || stop()) break; await one(u, chatItem(m, convs[m.conversationId], chs)); }
            tell();
          }
          if (fresh.length > 60) { await save({}, fresh); fresh = []; }
          if (!pg.next) break;
          at = pg.next; tell();
        }
      }
      // 全部看完、而且沒有失敗，下次才從這裡往後看；不然下次重來（不會重複收）
      var done = !r.stopped && !r.full && !r.bad;
      if (window.WOS && live()) await save(done && !o.chat && !o.drawn ? { mark: started || Date.now() } : {}, fresh);
      return r;
    })().finally(function () { busy = null; });
    return busy;
  }
  window.WarmthAlbumAuto = { state: state, set: set, run: run, paths: paths, busy: function () { return !!busy; } };
})();
