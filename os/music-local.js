/* 餘溫 WARMTH · 音樂的「本機」來源（os/music-local.js；window.WarmthLocalMusic，音樂頁載入）
   把這台裝置上真的有音檔的歌接進音樂 App：你匯入的音檔、TA 唱給你的歌、AI 作曲、TA 寫的琴曲。
   歌存在外殼播放器的私人歌單（yw-audio.js 的 __ywAudio.tracks，IndexedDB，按帳號隔離），這裡只讀，不另外存一份音檔。

   怎麼進播放器：音樂頁的播放流程認的是「網易雲編號」，本機的歌就用一段不會撞到的編號（BASE 以上，由 track id 算出來，固定不變）。
   os/adapters.js 的 call() 遇到這段編號時改由 answer() 在這台裝置上回答（播放位址＝音檔的 blob、歌詞＝存著的 LRC），
   所以佇列、歌詞、換歌、一起聽、離開頁面接著播都走原本那一套，也不會把本機的歌送去音樂伺服器。
   播放用的還是普通的 <audio>，不接 Web Audio。

   分頁：音檔｜收藏｜歌單。收藏與歌單是餘溫自己的（os/music-shelf.js），不會寫回網易雲。 */
(function () {
  'use strict';
  if (window.WarmthLocalMusic) return;
  var BASE = 4e15, SPAN = 2.8e14;
  var SRC_NAME = { local: '你匯入的', sing: 'TA 唱的', elevenmusic: 'AI 作曲', piano: 'TA 寫的琴曲' };
  function YA() { try { return window.top.__ywAudio || null; } catch (e) { return null; } }
  function SH() { return window.WarmthShelf || null; }
  function FL() { return window.WarmthFeel || null; }
  function isLocal(id) { id = Math.abs(Number(id)); return id >= BASE && id < BASE + SPAN * 2; }
  /** track id → 固定的編號（48 位元雜湊；同一首永遠同一個，重開也一樣） */
  function idOf(tid) {
    var a = 0x811c9dc5, b = 0x1b873593, s = String(tid);
    for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ (c + i), 0x85ebca6b) >>> 0; b = (b ^ (b >>> 13)) >>> 0; }
    return BASE + (a * 65536 + (b & 0xffff)) % SPAN;
  }
  function raw() { var Y = YA(), l = []; try { l = (Y && Y.tracks) || []; } catch (e) { l = []; } return l; }
  function playable() { return raw().filter(function (t) { return t && t.blob && t.blob.size > 0; }).sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); }); }
  function trackOf(id) { id = Math.abs(Number(id)); var l = playable(); for (var i = 0; i < l.length; i++) if (idOf(l[i].id) === id) return l[i]; return null; }
  function songOf(t) { return { id: idOf(t.id), name: t.name || '沒有歌名', artists: [t.artist && t.artist !== '未知歌手' ? t.artist : '本機音樂'], album: SRC_NAME[t.source] || '本機', duration: Math.round((Number(t.duration) || 0) * (t.duration > 3000 ? 1 : 1000)), cover: '', local: t.id }; }

  /** 播放位址在外殼那一層建立：離開音樂頁、頁面被收掉後，外殼還能接著播 */
  function urlOf(t) {
    var T = window.top, m = null;
    try { m = T.__ywLocalUrls = T.__ywLocalUrls || {}; if (!m[t.id]) m[t.id] = T.URL.createObjectURL(t.blob); return m[t.id]; } catch (e) { return URL.createObjectURL(t.blob); }
  }
  /** adapters.js 的 call()：編號是本機的歌就在這裡回答，不送出去 */
  function answer(path, q) {
    var t = trackOf(q && q.id);
    if (path === '/api/playurl') return Promise.resolve(t ? { url: urlOf(t), local: true } : { url: '', message: '找不到這首歌的音檔：可能刪掉了，或是存在另一台裝置' });
    if (path === '/api/lyric') return Promise.resolve({ lrc: t && /\[\d+:\d+/.test(t.lyricsText || '') ? t.lyricsText : '' });
    if (path === '/api/simi' || path === '/api/heart') return Promise.resolve({ songs: playable().filter(function (x) { return !t || x.id !== t.id; }).slice(0, 12).map(songOf) });
    if (path === '/api/comments') return Promise.resolve({ total: 0, more: false, comments: [], local: true });
    return Promise.resolve({});
  }

  // ---------- 卡片裡的畫面 ----------
  var view = 'files', listId = '', q = '', note = '', making = false, asked = '';
  function dur(ms) { var s = Math.round((ms || 0) / 1000); return s > 0 ? Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2) : ''; }
  var HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.2s-7.2-4.4-9-9C1.8 7.9 3.8 4.8 7.2 4.8c2 0 3.6 1.1 4.8 2.7 1.2-1.6 2.8-2.7 4.8-2.7 3.4 0 5.4 3.1 4.2 6.4-1.8 4.6-9 9-9 9z"/></svg>';
  var PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5.5v13M5.5 12h13"/></svg>', X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';
  var NOTE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18.5V6l10-2v12.5"/><circle cx="6.5" cy="18.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/></svg>';
  function css() {
    if (document.getElementById('wos-mlcss')) return;
    var st = document.createElement('style'); st.id = 'wos-mlcss';
    st.textContent = [
      '.wos-ncm .ml{display:flex;flex-direction:column;gap:10px}',
      '.wos-ncm .ml svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;display:block}',
      '.wos-ncm .mlh{display:flex;align-items:center;gap:10px}.wos-ncm .mlh>div{flex:1;min-width:0}.wos-ncm .mlh button{height:40px;flex:none;border-radius:20px}',
      '.wos-ncm .ml .ntab button{height:40px}',
      '.wos-ncm .mlr{display:flex;align-items:center;gap:2px;border-radius:14px}.wos-ncm .mlr.on{background:rgba(180,156,255,.16)}',
      '.wos-ncm .mlr>.pl{flex:1;min-width:0;height:auto;min-height:56px;display:flex;align-items:center;gap:12px;padding:6px 4px 6px 8px;border-radius:14px;text-align:left;background:none;box-shadow:none}',
      '.wos-ncm .mlr .ic{width:42px;height:42px;flex:none;border-radius:50%;display:grid;place-items:center;color:#F2DDE6;background:radial-gradient(circle,#E9C9D3 0 5px,#1F1D29 5.6px 8px,#2A2836 8.4px 12px,#1F1D29 12.6px 16px,#2A2836 16.4px)}',
      '.wos-ncm .mlr .ic.sq{border-radius:12px;background:linear-gradient(150deg,#4A5388,#8C6FA8)}.wos-ncm .mlr .ic img{width:42px;height:42px;border-radius:inherit;object-fit:cover;display:block}',
      '.wos-ncm .mlr .tx{min-width:0;flex:1}.wos-ncm .mlr .tx b,.wos-ncm .mlr .tx small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.wos-ncm .mlr .tx b{font-size:14.5px;font-weight:700}',
      '.wos-ncm .mlr .k{width:42px;height:44px;flex:none;padding:0;display:grid;place-items:center;border-radius:14px;background:none;box-shadow:none;color:#AEBCDC}.wos-ncm .mlr .k[aria-pressed=true]{color:#FF8DB4}.wos-ncm .mlr .k[aria-pressed=true] svg{fill:currentColor}',
      '.wos-ncm .mll{max-height:380px;overflow:auto;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:2px}.wos-ncm .mll>*{flex:none}',
      '.wos-ncm .mln{margin:0;font-size:12.5px;line-height:1.65;color:#C9D5F2}.wos-ncm .mle{padding:18px 10px;text-align:center}.wos-ncm .mle b{font-size:15px}.wos-ncm .mle p{margin:6px auto 12px;max-width:290px;font-size:13px;line-height:1.65;color:#C9D5F2}.wos-ncm .mle button{height:42px;border-radius:21px}',
      '.wos-ncm .mlf{padding:10px 12px;border-radius:16px;background:rgba(255,255,255,.05);display:flex;align-items:center;gap:12px}.wos-ncm .mlf>div{flex:1;min-width:0}.wos-ncm .mlf small{white-space:normal;line-height:1.6;font-size:12px}',
      '.wos-ncm .mlsw{position:relative;width:48px;height:40px;flex:none;padding:0;background:none;box-shadow:none}.wos-ncm .mlsw::before{content:"";position:absolute;left:1px;top:6px;width:46px;height:28px;border-radius:14px;background:rgba(255,255,255,.2);transition:background .2s}.wos-ncm .mlsw::after{content:"";position:absolute;left:4px;top:9px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 2px 5px rgba(0,0,0,.3);transition:transform .2s}',
      '.wos-ncm .mlsw[aria-checked=true]::before{background:#8E7BE0}.wos-ncm .mlsw[aria-checked=true]::after{transform:translateX(18px)}',
      '.wos-ncm .mlb{display:flex;flex-wrap:wrap;gap:8px}.wos-ncm .mlb button{height:40px;flex:1 1 auto;border-radius:20px}',
      '.wos-ncm .mlnew{display:flex;gap:8px}.wos-ncm .mlnew input,.wos-ncm .mlq{flex:1;min-width:0;height:42px;box-sizing:border-box;width:100%;padding:0 14px;border:0;border-radius:21px;font:inherit;font-size:16px;color:#EAF1FF;background:rgba(0,0,0,.28);box-shadow:inset 0 0 0 1px rgba(200,215,255,.16)}.wos-ncm .mlnew button{height:42px}',
      // 統一介面（os/skin/Music.css 把卡片裡的按鈕都畫成一塊一塊）：清單列、小圖示、開關要是平的
      'html.wk #mroot #mmain .wos-ncm .mlr{border-bottom:1px solid var(--wk-line);border-radius:0}html.wk #mroot #mmain .wos-ncm .mlr:last-child{border-bottom:0}html.wk #mroot #mmain .wos-ncm .mlr.on{background:var(--wk-acc-soft);border-radius:var(--wk-r-sm);border-bottom-color:transparent}',
      'html.wk #mroot #mmain .wos-ncm .mlr button,html.wk #mroot #mmain .wos-ncm .mlsw{background:none;box-shadow:none}html.wk #mroot #mmain .wos-ncm .mlr .tx b{color:var(--wk-ink);font-size:15px;font-weight:600}html.wk #mroot #mmain .wos-ncm .mlr .tx small{font-weight:400}html.wk #mroot #mmain .wos-ncm .mlr.on .tx b{color:var(--wk-sel-ink);font-weight:600}',
      'html.wk #mroot #mmain .wos-ncm .mlr .k[aria-pressed=true]{color:var(--wk-like,#E0567E)}',
      'html.wk #mroot #mmain .wos-ncm .mlf{background:var(--wk-well);box-shadow:var(--wk-inset)}html.wk #mroot #mmain .wos-ncm .mlsw::before{background:var(--wk-line-2)}html.wk #mroot #mmain .wos-ncm .mlsw[aria-checked=true]::before{background:var(--wk-acc-fill)}',
      'html.wk #mroot #mmain .wos-ncm .mln,html.wk #mroot #mmain .wos-ncm .mle p{color:var(--wk-ink-2)}html.wk #mroot #mmain .wos-ncm .mlnew input,html.wk #mroot #mmain .wos-ncm .mlq{background:var(--wk-well);box-shadow:var(--wk-inset);color:var(--wk-ink)}',
      '.wos-ncm button:focus-visible{outline:2px solid var(--wk-acc,#B49CFF);outline-offset:-2px}',
      '@media (prefers-reduced-motion:reduce){.wos-ncm .mlsw::before,.wos-ncm .mlsw::after{transition:none}}'
    ].join('');
    document.head.appendChild(st);
  }

  function rowHtml(c, s, i, tail) {
    var esc = c.esc, on = c.now() === -s.id, sq = !s.local;
    return '<div class="mlr' + (on ? ' on' : '') + '"><button type="button" class="pl" data-ml="play" data-i="' + i + '" aria-label="播放《' + esc(s.name) + '》"><span class="ic' + (sq ? ' sq' : '') + '" aria-hidden="true">' + (s.cover ? '<img alt="" loading="lazy" referrerpolicy="no-referrer" src="' + esc(String(s.cover).split('?')[0] + '?param=96y96') + '">' : sq ? NOTE : '') + '</span>' +
      '<span class="tx"><b>' + esc(s.name) + '</b><small>' + esc([(s.artists || []).join(' / '), s.missing ? '音檔不在這台裝置' : (s.local ? s.album : ''), dur(s.duration)].filter(Boolean).join(' · ')) + '</small></span></button>' + tail + '</div>';
  }
  function heartKey(s) { var on = SH() && SH().isLiked(s.id); return '<button type="button" class="k" data-ml="like" data-id="' + s.id + '" aria-pressed="' + !!on + '" aria-label="' + (on ? '取消紅心' : '加紅心') + '">' + HEART + '</button>'; }
  function addKey(s) { return '<button type="button" class="k" data-ml="add" data-id="' + s.id + '" aria-label="加進歌單">' + PLUS + '</button>'; }
  function fromShelf(x) { var t = x.local ? trackOf(x.id) : null; return t ? songOf(t) : { id: x.id, name: x.t, artists: x.a ? [x.a] : [], album: x.al || '', duration: (x.d || 0) * 1000, cover: x.pic || '', local: x.local || '', missing: !!x.local }; }
  function byWho(c, by) { return by && by !== 'me' ? (c.nameOf ? c.nameOf(by) : 'TA') + ' 加的' : ''; }

  var rows = [];   // 目前畫面上的歌（播放時整份當佇列）
  function filesHtml(c) {
    var all = playable(), other = raw().length - all.length;
    rows = all.map(songOf);
    if (q) { var k = q.toLowerCase(); rows = rows.filter(function (s) { return (s.name + ' ' + s.artists.join(' ')).toLowerCase().indexOf(k) >= 0; }); }
    if (!all.length) return '<div class="mle"><b>還沒有本機的歌</b><p>選音檔匯進來，就能在這裡播、看歌詞、跟 TA 一起聽。檔案只留在這台裝置，不會上傳。</p><button type="button" class="p" data-ml="pick">選音檔</button></div>' + (other ? '<p class="mln">另外有 ' + other + ' 首是分享來的歌名，沒有音檔，所以不能在這裡播。</p>' : '');
    var h = '<div class="mlh"><div><b>這台裝置的歌</b><small>' + all.length + ' 首 · 只留在這台裝置</small></div><button type="button" class="p" data-ml="pick">選音檔</button></div>';
    if (all.length > 8) h += '<input class="mlq" type="search" enterkeyhint="search" aria-label="找本機的歌" placeholder="找歌名、歌手" value="' + c.esc(q) + '">';
    h += rows.length ? '<div class="mll">' + rows.map(function (s, i) { return rowHtml(c, s, i, heartKey(s) + addKey(s)); }).join('') + '</div>' : '<p class="mln">沒有符合的歌</p>';
    if (other) h += '<p class="mln">另外 ' + other + ' 首是分享來的歌名，沒有音檔，不能在這裡播。</p>';
    return h + feelHtml(c);
  }
  /** 節奏、響度、明暗：只有讀得到音檔的歌量得出來（os/music-feel.js 離線解碼，不碰正在播的聲音） */
  function feelHtml(c) {
    var F = FL(); if (!F) return '';
    var on = F.on(), id = -(c.now() || 0), t = isLocal(id) ? trackOf(id) : null, r = t && on ? F.peek(t.id) : null, line;
    if (!on) line = '關著。打開後，播本機的歌時會在這台裝置上量出節奏、響度和明暗，寫成一句話給一起聽的 TA。';
    else if (!t) line = id > 0 ? '正在播的是串流的歌，讀不到音檔，量不出來；TA 只知道歌名和歌詞。' : '播一首本機的歌就會量。音檔不會送出去，只給 TA 一句文字。';
    else if (r && r.text) line = 'TA 會知道：' + r.text;
    else if (r && r.error) line = '這首量不出來：' + r.error;
    else { line = '正在量這首的節奏…'; if (asked !== t.id) { asked = t.id; F.measure(t).then(function () { c.refresh(); }); } }
    return '<div class="mlf"><div><b>讓 TA 聽得出節奏</b><small role="status">' + c.esc(line) + '</small></div><button type="button" class="mlsw" role="switch" aria-checked="' + on + '" aria-label="讓 TA 聽得出節奏" data-ml="feel"></button></div>';
  }
  function likedHtml(c) {
    var o = SH() ? SH().read() : { liked: [] };
    if (o.broken) return '<p class="mln">收藏的資料讀不懂，先不顯示，也不會去改它。</p>';
    rows = o.liked.map(fromShelf);
    if (!rows.length) return '<div class="mle"><b>還沒有收藏</b><p>播歌時按紅心，就會收在這裡。這是餘溫自己的收藏，不會動到你的網易雲。</p></div>';
    return '<div class="mlh"><div><b>紅心</b><small>' + rows.length + ' 首 · 只存在餘溫，不會寫回網易雲</small></div></div><div class="mll">' + rows.map(function (s, i) { var w = byWho(c, o.liked[i].by); if (w) s = Object.assign({}, s, { artists: s.artists.concat(w) }); return rowHtml(c, s, i, heartKey(s) + addKey(s)); }).join('') + '</div>';
  }
  function listsHtml(c) {
    var o = SH() ? SH().read() : { lists: [] }, L = null, esc = c.esc;
    if (o.broken) return '<p class="mln">歌單的資料讀不懂，先不顯示，也不會去改它。</p>';
    o.lists.forEach(function (x) { if (x.id === listId) L = x; });
    if (L) {
      rows = L.songs.map(fromShelf);
      return '<div class="nph"><button type="button" data-ml="back" style="height:40px">‹ 歌單</button><b>' + esc(L.name) + '</b><small>' + rows.length + ' 首</small></div>' +
        (rows.length ? '<div class="mll">' + rows.map(function (s, i) { var w = byWho(c, L.songs[i].by); if (w) s = Object.assign({}, s, { artists: s.artists.concat(w) }); return rowHtml(c, s, i, '<button type="button" class="k" data-ml="out" data-id="' + s.id + '" aria-label="從歌單移掉">' + X + '</button>'); }).join('') + '</div>' : '<p class="mln">這個歌單還是空的。到「音檔」或「紅心」按 ＋，或播歌時把它加進來。</p>') +
        '<div class="mlb"><button type="button" data-ml="cur">加入正在播的這首</button><button type="button" data-ml="del">刪除歌單</button></div>';
    }
    rows = [];
    return '<form class="mlnew" data-ml="new"><input maxlength="30" aria-label="新歌單的名字" placeholder="新歌單的名字"><button type="submit" class="p">建立</button></form>' +
      (o.lists.length ? '<div class="mll">' + o.lists.map(function (x) { return '<div class="mlr"><button type="button" class="pl" data-ml="open" data-id="' + esc(x.id) + '"><span class="ic sq" aria-hidden="true">' + NOTE + '</span><span class="tx"><b>' + esc(x.name) + '</b><small>' + esc([x.songs.length + ' 首', x.by && x.by !== 'me' ? (c.nameOf ? c.nameOf(x.by) : 'TA') + ' 建的' : ''].filter(Boolean).join(' · ')) + '</small></span></button></div>'; }).join('') + '</div>' : '<p class="mln">還沒有歌單。這裡的歌單只存在餘溫，不會寫回網易雲。</p>');
  }
  /** 選要加進哪個歌單 */
  var adding = null;
  function addHtml(c) {
    var o = SH().read(), esc = c.esc;
    return '<div class="nph"><button type="button" data-ml="noadd" style="height:40px">‹ 返回</button><b>把《' + esc(adding.name) + '》加進</b></div>' +
      (o.lists.length ? '<div class="mll">' + o.lists.map(function (x) { return '<div class="mlr"><button type="button" class="pl" data-ml="into" data-id="' + esc(x.id) + '"><span class="ic sq" aria-hidden="true">' + NOTE + '</span><span class="tx"><b>' + esc(x.name) + '</b><small>' + x.songs.length + ' 首</small></span></button></div>'; }).join('') + '</div>' : '') +
      '<form class="mlnew" data-ml="newin"><input maxlength="30" aria-label="新歌單的名字" placeholder="新歌單的名字"><button type="submit" class="p">建立並加入</button></form>';
  }
  function render(card, c, tabs) {
    css();
    var fa = document.activeElement, typing = fa && card.contains(fa) && fa.tagName === 'INPUT', sc = card.querySelector('.mll'), y = sc ? sc.scrollTop : 0, key = view + listId + !!adding;
    if (typing && card.getAttribute('data-plat') === 'local' && !render.force) return;   // 正在打字：播放器更新不重畫輸入框
    render.force = false;
    card.setAttribute('data-plat', 'local');
    if (!YA()) { card.innerHTML = tabs + '<p class="mln">要從餘溫主畫面打開「音樂」，才讀得到這台裝置的歌。</p>'; return; }
    var body = adding ? addHtml(c) : view === 'liked' ? likedHtml(c) : view === 'lists' ? listsHtml(c) : filesHtml(c);
    card.innerHTML = tabs + '<div class="ml"><div class="ntab" role="tablist">' + [['files', '音檔'], ['liked', '紅心'], ['lists', '歌單']].map(function (t) { return '<button type="button" role="tab" aria-selected="' + (view === t[0]) + '" class="' + (view === t[0] ? 'on' : '') + '" data-ml="v" data-id="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' + body +
      (note ? '<p class="qst" role="status">' + c.esc(note) + '</p>' : '') +
      (adding ? '' : '<div class="mlb"><button type="button" data-ml="noct">TA 的琴譜</button><button type="button" data-ml="ta">TA 可以點歌嗎</button><button type="button" data-ml="mini">離開後的顯示方式</button></div>') + '</div>';
    var s2 = card.querySelector('.mll'); if (s2 && render.key === key) s2.scrollTop = y;
    render.key = key;
  }
  function shelfSong(s) { return { id: s.id, t: s.name, a: (s.artists || []).join(' / '), al: s.album, pic: s.cover, d: Math.round((s.duration || 0) / 1000), local: s.local || '' }; }
  function find(id) { id = Number(id); for (var i = 0; i < rows.length; i++) if (rows[i].id === id) return rows[i]; return null; }
  function say(c, r, ok) { c.toast(r && r.ok ? ok : (r && r.why) || '沒有存起來'); }
  function again(c) { render.force = true; c.refresh(); }
  /** 卡片上的點擊；處理了就回 true */
  function click(e, c) {
    var b = e.target.closest('[data-ml]'); if (!b || b.tagName === 'FORM') return false;
    var n = b.getAttribute('data-ml'), id = b.getAttribute('data-id'), S = SH(), r, s;
    note = '';
    if (n === 'v') { view = id; listId = ''; adding = null; again(c); }
    else if (n === 'pick') pick(c);
    else if (n === 'play') { s = rows[+b.getAttribute('data-i')]; if (!s) return true; if (s.missing) { c.toast('《' + s.name + '》的音檔不在這台裝置，要在這裡再匯入一次'); return true; } c.play(rows.filter(function (x) { return !x.missing; }), s); }
    else if (n === 'like') { s = find(id); if (s) { var on = !S.isLiked(s.id); r = S.like(shelfSong(s), on, 'me'); say(c, r, on ? '收進紅心了' : '從紅心移掉了'); } }
    else if (n === 'add') { adding = find(id); again(c); }
    else if (n === 'noadd') { adding = null; again(c); }
    else if (n === 'into') { r = S.addTo(id, shelfSong(adding), 'me'); say(c, r, r.same ? '這首本來就在裡面' : '加進「' + r.name + '」了'); if (r.ok) adding = null; again(c); }
    else if (n === 'open') { listId = id; again(c); }
    else if (n === 'back') { listId = ''; again(c); }
    else if (n === 'out') { r = S.removeFrom(listId, id); say(c, r, '移掉了'); }
    else if (n === 'cur') { s = c.current(); if (!s) c.toast('現在沒有在播的歌'); else { r = S.addTo(listId, s, 'me'); say(c, r, r.same ? '這首本來就在裡面' : '加進來了'); } }
    else if (n === 'del') { if (b.getAttribute('data-sure')) { r = S.removeList(listId); say(c, r, '歌單刪掉了'); listId = ''; again(c); } else { b.setAttribute('data-sure', '1'); b.textContent = '再按一次就刪除'; } }
    else if (n === 'feel') { FL().set(!FL().on()); asked = ''; again(c); }
    else if (n === 'noct') c.go('Nocturne.html');
    else if (n === 'mini') { var M = null; try { M = window.top.WarmthMini; } catch (er) { M = null; } if (M) M.settings(); else c.toast('要從餘溫主畫面打開才能設定'); }
    else if (n === 'ta') { var A = null; try { A = window.top.WarmthTaMusic; } catch (er) { A = null; } if (A) A.settings(); else c.toast('要從餘溫主畫面打開才能設定'); }
    return true;
  }
  function submit(e, c) {
    var f = e.target.closest('form[data-ml]'); if (!f) return false;
    var name = (f.querySelector('input') || {}).value || '', S = SH(), r = S.addList(name, 'me');
    if (!r.ok) { c.toast(r.why); return true; }
    if (f.getAttribute('data-ml') === 'newin' && adding) { var r2 = S.addTo(r.id, shelfSong(adding), 'me'); say(c, r2, '加進「' + r2.name + '」了'); adding = null; }
    else { listId = r.id; }
    again(c); return true;
  }
  function input(e, c) { if (!e.target.classList.contains('mlq')) return false; q = e.target.value; var p = e.target.selectionStart; again(c); var el = c.card.querySelector('.mlq'); if (el) { el.focus(); try { el.setSelectionRange(p, p); } catch (er) { /* 略過 */ } } return true; }
  function pick(c) {
    var Y = YA(), inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'audio/*,.lrc'; inp.multiple = true;
    inp.onchange = function () {
      var fs = Array.prototype.slice.call(inp.files || []); if (!fs.length) return;
      if (!Y || !Y.importFiles) { c.toast('外殼還沒更新好，重新打開餘溫再匯入'); return; }
      note = '匯入中…'; again(c);
      Y.importFiles(fs).then(function (r) { note = r && r.message || ''; again(c); }, function (er) { note = '匯入失敗：' + (er && er.message || '不明原因'); again(c); });
    };
    inp.click();
  }

  window.WarmthLocalMusic = { BASE: BASE, isLocal: isLocal, idOf: idOf, list: function () { return playable().map(songOf); }, trackOf: trackOf, songOf: songOf, answer: answer, render: render, click: click, submit: submit, input: input };
})();
