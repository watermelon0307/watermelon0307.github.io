/* 餘溫音樂 · Spotify Connect 遙控器。OAuth 和播放都留在 Spotify 端。
   varunneal/spotify-mcp 回傳的是文字，含 JSON 字串與未標 isError 的錯誤訊息。 */
(function () {
  'use strict';
  var SEARCH = 'SpotifySearch', PLAY = 'SpotifyPlayback', QUEUE = 'SpotifyQueue';
  var controls = {
    get: ['目前曲目', '查詢目前曲目'], start: ['繼續', '繼續播放'],
    pause: ['暫停', '暫停播放'], skip: ['下一首', '切換到下一首']
  };

  function tool(s, name) {
    return s && Array.isArray(s.tools) && s.tools.find(function (t) { return t && t.name === name; });
  }
  function source(M) {
    var list = M.servers().filter(function (s) {
      return s && s.id && s.on && !s.err && s.transport !== 'stdio' && s.transport !== 'sse' && (tool(s, SEARCH) || tool(s, PLAY));
    });
    return list.find(function (s) { return tool(s, SEARCH) && tool(s, PLAY); }) || list[0];
  }
  function track(t) {
    if (!t || typeof t.name !== 'string' || !t.name || typeof t.id !== 'string' || !/^[A-Za-z0-9]{1,64}$/.test(t.id)) return null;
    var artists = Array.isArray(t.artists) ? t.artists : [t.artist];
    var artist = artists.map(function (a) { return typeof a === 'string' ? a : a && a.name; }).filter(Boolean).join(' / ');
    return { id: t.id, name: t.name, artist: artist, playable: t.is_playable !== false, playing: t.is_playing };
  }
  function interpret(r, name, action) {
    var text = String(r && r.text || '').trim();
    if (!r || !r.ok) throw new Error(text);
    if (name === SEARCH || action === 'get') {
      if (action === 'get' && text === 'No track playing.') return { msg: 'Spotify 目前沒有播放歌曲。' };
      var data = r.structured;
      if (!data) { try { data = JSON.parse(text); } catch (e) { throw new Error(text); } }
      if (name === SEARCH && data && typeof data === 'object' && !Array.isArray(data)) {
        // 上游沒有搜尋結果時會回傳 {}。
        var raw = Object.keys(data).length ? data.tracks : [];
        if (Array.isArray(raw)) {
          var rows = raw.slice(0, 10).map(track).filter(Boolean);
          if (rows.length || !raw.length) return { rows: rows, msg: rows.length ? '' : '找不到歌曲，試試其他關鍵字。' };
        }
      }
      if (action === 'get') {
        var t = track(data);
        if (t) return { msg: (t.playing === false ? '已暫停' : '目前曲目') + ' · ' + t.name + (t.artist ? ' — ' + t.artist : '') };
      }
    }
    var replies = {
      start: ['Playback starting.', '已送出播放指令'],
      pause: ['Playback paused.', '已送出暫停指令'],
      skip: ['Skipped to next track.', '已送出下一首指令'],
      add: ['Track added to queue.', '已加入 Spotify 佇列']
    };
    var reply = replies[action];
    if (reply && text === reply[0]) return { msg: reply[1] };
    throw new Error(text);
  }
  // 不把伺服器的原始回應、網址或授權資訊帶到畫面與操作紀錄。
  function reason(err) {
    var m = String(err && err.message || '');
    if (/no active device|no current playback|device not found/i.test(m)) return '請先在手機或電腦開啟 Spotify，播放一首歌後再試。';
    if (/401|oauth|invalid.grant|token/i.test(m)) return '請在執行橋接器的電腦重新授權 Spotify。';
    if (/403|premium/i.test(m)) return '請確認 Spotify Premium 資格與應用程式授權。';
    if (/429|rate limit/i.test(m)) return 'Spotify 請求過於頻繁，請稍後再試。';
    return '未收到 Spotify 的成功回覆。請到萬物互聯測試連線，並確認已完成授權。';
  }

  window.WarmthSpotify = function (box, M, W, esc) {
    var sid = '', rows = [], query = '', msg = '', busy = false, pending = null;
    function draw() {
      var s = source(M);
      if (sid !== (s && s.id)) { sid = s && s.id; rows = []; pending = null; msg = ''; }
      var canPlay = tool(s, PLAY), canAdd = tool(s, QUEUE);
      var disabled = busy ? ' disabled' : '';
      var h = '<div class="h"><span class="lg lgq" aria-hidden="true">♫</span><div class="t"><b>Spotify</b><small>' +
        (s ? '已啟用 · ' + esc(s.name || 'Spotify MCP') : '尚未連接 Spotify MCP') + '</small></div>' +
        (s ? '<button type="button" data-sp="perms">工具權限</button>' : '<button type="button" data-sp="market" class="p">前往市集</button>') + '</div>';
      if (!s) {
        box.innerHTML = h + '<p class="nwhy">到萬物互聯新增 Spotify，測試連線並啟用。首次使用時，請在執行橋接器的電腦完成 Spotify 授權。</p>';
        return;
      }
      if (pending) {
        box.innerHTML = h + '<p class="qst" role="status">要在 Spotify ' + esc(pending.label) + '嗎？</p>' +
          '<div class="sp-actions"><button type="button" data-sp="cancel">取消</button><button type="button" class="p" data-sp="yes">確認執行</button></div>';
        box.querySelector('[data-sp="cancel"]').focus();
        return;
      }
      h += '<p class="nwhy">請先開啟 Spotify。音樂會在你的 Spotify 裝置播放，播放控制需要 Premium。</p>';
      if (tool(s, SEARCH)) h += '<form class="ns2" role="search"><input type="search" enterkeyhint="search" required maxlength="160" placeholder="搜尋 Spotify 歌曲或歌手" aria-label="搜尋 Spotify 歌曲或歌手" value="' +
        esc(query) + '"' + disabled + '><button type="submit" class="p"' + disabled + '>搜尋</button></form>';
      if (canPlay) h += '<div class="sp-actions">' + Object.keys(controls).map(function (a) {
        return '<button type="button" data-sp="' + a + '"' + disabled + '>' + controls[a][0] + '</button>';
      }).join('') + '</div>';
      if (msg) h += '<p class="qst" role="status">' + esc(msg) + '</p>';
      if (rows.length) h += '<div class="nl">' + rows.map(function (t, i) {
        var play = canPlay && t.playable;
        return '<div class="sp-row"><button type="button" class="ni" data-sp="play" data-idx="' + i + '" aria-label="' +
          (play ? '播放 ' : '') + esc(t.name + ' ' + t.artist) + '"' + (play ? disabled : ' disabled') + '><b>' +
          (play ? '<span aria-hidden="true">▶ </span>' : '') + esc(t.name) + '</b><small>' +
          esc(t.artist) + (t.playable ? '' : ' · 暫時無法播放') + '</small></button>' +
          (canAdd && t.playable ? '<button type="button" data-sp="add" aria-label="加入佇列 ' + esc(t.name) + '" data-idx="' + i + '"' + disabled + '>＋ 佇列</button>' : '') + '</div>';
      }).join('') + '</div>';
      box.innerHTML = h;
    }

    async function run(op, confirmed) {
      if (busy || !op) return;
      pending = null;
      // 每次按下確認時重查伺服器、工具與權限，避免在換帳號或停用後送出。
      var s = source(M), t = tool(s, op.name);
      if (!t || s.id !== sid) { draw(); return; }
      function log(kind, ok, note) {
        M.log({ sid: s.id, tool: t.name, need: t.need, kind: kind, ok: ok, note: note });
      }
      var g = M.gate(t.need);
      if (t.name !== SEARCH && t.need !== 'music') {
        msg = 'Spotify 工具權限已更新，請到萬物互聯重新測試連線。';
        log('blocked', false, msg); draw(); return;
      }
      if (!g.ok) {
        msg = g.why + '，請到「工具權限」開啟。';
        log('blocked', false, g.why); draw(); return;
      }
      if (!confirmed && (g.confirm || t.name !== SEARCH || (t.ann && t.ann.destructiveHint))) {
        op.need = t.need; pending = op; draw(); return;
      }
      busy = true;
      msg = '等待 Spotify 回覆…';
      if (op.name === SEARCH) rows = [];
      draw();
      try {
        var result = interpret(await M.callVia(s, op.name, op.args, {confirmed:!!confirmed}), op.name, op.args.action);
        log('call', true, 'Spotify · ' + (op.args.action || 'search'));
        if (sid === s.id) {
          if (result.rows) rows = result.rows;
          msg = result.msg + (op.title ? ' · ' + op.title : '');
        }
      } catch (e) {
        log('call', false, reason(e));
        if (sid === s.id) msg = reason(e);
      } finally { busy = false; draw(); }
    }

    box.addEventListener('submit', function (e) {
      e.preventDefault(); e.stopPropagation(); // 不觸發網易雲的搜尋
      query = e.target.querySelector('input').value.trim();
      if (query) run({ name: SEARCH, args: { query: query, qtype: 'track', limit: 10 }, label: '搜尋「' + query + '」' });
    });
    box.addEventListener('input', function (e) { query = e.target.value; });
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-sp]');
      if (!b || b.disabled) return;
      var a = b.dataset.sp;
      if (a === 'market' || a === 'perms') {
        W.go(a === 'market' ? 'Connect.html#market/spotify' : 'Connect.html#perm', b);
      } else if (a === 'cancel') {
        M.log({ kind: 'cancel', sid: sid, tool: pending.name, need: pending.need, ok: false, note: '已取消 Spotify 操作' });
        pending = null; msg = '已取消'; draw();
      } else if (a === 'yes') run(pending, true);
      else if (controls[a]) run({ name: PLAY, args: { action: a }, label: controls[a][1] });
      else {
        var t = rows[+b.dataset.idx];
        if (!t || !t.playable) return;
        var title = '《' + t.name + '》' + t.artist;
        if (a === 'play') run({ name: PLAY, args: { action: 'start', spotify_uri: 'spotify:track:' + t.id }, label: '播放' + title, title: title });
        if (a === 'add') run({ name: QUEUE, args: { action: 'add', track_id: t.id }, label: '將' + title + '加入佇列', title: title });
      }
    });
    draw();
    return function (permissionsChanged) {
      // 權限在每次執行時重查。更新權限只需關掉待確認的操作，保留搜尋框的焦點和輸入法狀態。
      if (permissionsChanged && !pending) return;
      pending = null; draw();
    };
  };
})();
