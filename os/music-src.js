/* 音樂平台清單（WARMTH OS · 音樂，os/music-src.js；window.WarmthMusicSrc，由 adapters.js 的網易雲卡片載入）
   音樂頁上方的平台切換照這份清單畫。每個平台寫清楚：
   - 本機（local）：這台裝置匯入的音檔、TA 唱的歌、TA 寫的琴曲，以及餘溫自己的紅心與歌單
   - ready：有沒有搜尋與播放介面；Spotify 另外在 music-spotify.js 檢查裝置端的 MCP 設定
   - why：不能的話，原因（照實寫，畫面上直接給玩家看）
   - parse(text)：把玩家貼上的分享文字讀成 [{ title, artist }]（找同一首歌用）
   QQ 音樂目前只能貼上分享，轉到網易雲找同一首。 */
(function () {
  'use strict';
  if (window.WarmthMusicSrc) return;
  var KEY = 'warmth.music.src';
  var list = [];

  /** 分享文字 → [{ title, artist }]：「分享XX的單曲《歌名》」、「《歌名》- 歌手」、「歌手 - 歌名」一行一首；網址那行略過 */
  function parseShare(text) {
    var out = [];
    String(text || '').split(/\r?\n/).forEach(function (line) {
      line = line.replace(/https?:\/\/\S+/g, ' ').replace(/[（(]\s*@?\s*(QQ\s*音[乐樂]|网易云音乐|網易雲音樂)\s*[)）]/gi, ' ').replace(/\s+/g, ' ').trim();
      if (!line) return;
      var title = '', artist = '', m;
      if ((m = line.match(/分享\s*(.+?)\s*的(?:单曲|單曲|歌曲)?\s*《([^》]+)》/))) { artist = m[1]; title = m[2]; }
      else if ((m = line.match(/《([^》]+)》\s*[-—–－:：]?\s*(.*)$/))) { title = m[1]; artist = m[2] || line.split('《')[0].replace(/^分享/, ''); }
      else if ((m = line.match(/^(.+?)\s+[-—–－]\s+(.+)$/)) || (m = line.match(/^(.+?)[-—–－](.+)$/))) { artist = m[1]; title = m[2]; }
      else title = line;
      title = title.replace(/^\s*(歌曲|单曲|單曲)\s*[:：]?/, '').trim().slice(0, 80);
      artist = artist.replace(/^\s*(歌手|演唱)\s*[:：]?/, '').replace(/[，,。].*$/, '').trim().slice(0, 60);
      if (title) out.push({ title: title, artist: artist });
    });
    return out.slice(0, 20);
  }

  function register(p) {
    if (!p || !p.id) return;
    list = list.filter(function (x) { return x.id !== p.id; });
    list.push(p);
    list.sort(function (a, b) { return (a.order || 9) - (b.order || 9); });
  }
  function get(id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function current() {
    var id = '';
    try { id = localStorage.getItem(KEY) || ''; } catch (e) { id = ''; }
    return get(id) ? id : 'netease';
  }
  function set(id) { if (!get(id)) return; try { localStorage.setItem(KEY, id); } catch (e) { /* 存不了就只在這次有效 */ } }

  register({ id: 'netease', order: 1, name: '網易雲音樂', short: '網易雲', ready: true, parse: parseShare });
  register({ id: 'local', order: 1.5, name: '本機', short: '本機', ready: true });   // 這台裝置的音檔與餘溫自己的收藏（os/music-local.js）
  register({ id: 'spotify', order: 2, name: 'Spotify', short: 'Spotify', ready: true });
  register({
    id: 'qq', order: 3, name: 'QQ 音樂', short: 'QQ 音樂', ready: false, parse: parseShare,
    why: 'QQ 音樂沒有開放給外部網站的搜尋與播放介面，所以這裡還不能直接登入、播 QQ 音樂的歌。' +
      '可以把 QQ 音樂分享的文字（或「歌手 - 歌名」）貼在下面，我們到網易雲找同一首來播；一起聽、換歌時 TA 也照樣知道。'
  });

  window.WarmthMusicSrc = { list: function () { return list.slice(); }, get: get, current: current, set: set, register: register, parse: parseShare };
})();
