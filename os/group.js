/* WARMTH OS · 群聊
   多位角色一起聊天。後端的群組對話（type: group）本來就有：每位角色各自決定要不要開口、回什麼。
   這一頁補上 WARMTH OS 的介面：群組列表、建立群組（名稱、成員、圖示、公告）、聊天室（成員名牌與顏色、
   誰正在輸入、@ 提到某人、停止回覆）、群組資訊（改名、公告、圖示、成員、回覆風格、記得多少對話、刪除）。
   公告與圖示存在對話的 settings（announcement、avatar）。 */
(function () {
  'use strict';
  var W = window.WOS;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var REDUCE = (function () { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
  var EMO = ['🌙', '✨', '🎧', '📚', '☕', '🎲', '🌧️', '🌸', '🎮', '🍰', '🌊', '🕯️'];
  var HUES = [[222, '#8FB8FF', '#4B5FC8'], [262, '#C7B2FF', '#6A4FD0'], [330, '#FFB3D1', '#C24B86'], [190, '#9FE3F0', '#2C8CA8'], [150, '#A8E6C4', '#2E8E64'], [36, '#FFD9A0', '#C9822F']];
  var NAMEC = ['#9FC6FF', '#FFB3D1', '#B8E3B5', '#FFD9A0', '#C9B6FF', '#8FE0E8', '#FFC1A8', '#D7E39A'];
  var MODES = [['chat', '閒聊'], ['face', '面對面'], ['novel', '小說'], ['long', '長篇']];
  var CTX = [20, 40, 60, 80];

  var S = { view: 'list', chars: [], byId: {}, groups: [], conv: null, msgs: [], typing: {}, draft: '', loading: true, mock: false };
  var toastT = 0;
  function toast(t) { var el = $('#gtoast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('on'); }, 2600); }
  function api(p, o) { return W.api(p, o); }

  // ---------- 資料 ----------
  function loadAll() {
    return Promise.all([api('/api/characters'), api('/api/conversations'), api('/api/providers').catch(function () { return null; })]).then(function (r) {
      S.chars = (Array.isArray(r[0]) ? r[0] : []).filter(function (c) { return c && c.id; });
      S.byId = {}; S.chars.forEach(function (c) { S.byId[c.id] = c; });
      S.groups = (Array.isArray(r[1]) ? r[1] : []).filter(function (c) { return c.type === 'group'; });
      S.mock = !!(r[2] && r[2].active && r[2].active.provider === 'mock');
      S.loading = false;
    });
  }
  function loadMsgs() {
    if (!S.conv) return Promise.resolve();
    var id = S.conv.id;
    return api('/api/conversations/' + encodeURIComponent(id) + '/messages?limit=80').then(function (rows) {
      if (!S.conv || S.conv.id !== id) return;
      S.msgs = (Array.isArray(rows) ? rows : []).filter(function (m) { return m.kind !== 'tool' && m.kind !== 'thinking'; });
      api('/api/conversations/' + encodeURIComponent(id) + '/read', { body: {} }).catch(function () {});
    });
  }
  function memberIndex(id) { return S.conv ? Math.max(0, S.conv.members.indexOf(id)) : 0; }
  function nameOf(id) { if (id === 'user') return '你'; var c = S.byId[id]; return c ? c.name : '角色'; }
  function av(c, size) {
    var n = String(c && c.name || '?').slice(0, 1);
    return '<span class="g-av" style="width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.42) + 'px">' + (c && c.avatar ? '<img src="' + esc(c.avatar) + '" alt="">' : esc(n)) + '</span>';
  }
  function gIcon(g, size) {
    var a = (g.settings && g.settings.avatar) || null;
    if (a && a.emoji) { var h = HUES[a.hue % HUES.length] || HUES[0]; return '<span class="g-gico" style="width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.46) + 'px;background:radial-gradient(120% 90% at 28% 12%,rgba(255,255,255,.45),rgba(255,255,255,0) 55%),linear-gradient(150deg,' + h[1] + ',' + h[2] + ')">' + esc(a.emoji) + '</span>'; }
    var ms = (g.members || []).slice(0, 4).map(function (id) { return S.byId[id]; }).filter(Boolean);
    return '<span class="g-mosaic n' + ms.length + '" style="width:' + size + 'px;height:' + size + 'px">' + ms.map(function (c) { return c.avatar ? '<img src="' + esc(c.avatar) + '" alt="">' : '<i>' + esc(String(c.name).slice(0, 1)) + '</i>'; }).join('') + '</span>';
  }
  function preview(g) {
    if (g.preview) return g.preview;   // 後端已經整理好的最後一則（含撤回、語音、表情）
    var m = g.lastMessage || g.last || null;
    if (!m) return '還沒有訊息';
    var who = m.sender === 'user' ? '你' : m.sender === 'system' ? '' : nameOf(m.sender);
    var t = m.kind === 'image' ? '［圖片］' : m.kind === 'sticker' ? '［表情］' : String(m.content || '').replace(/\s+/g, ' ');
    return (who ? who + '：' : '') + t;
  }
  function hm(ts) { var d = new Date(ts); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); }

  // ---------- 畫面 ----------
  function render() {
    var v = $('#gview');
    if (S.view === 'list') v.innerHTML = listHtml();
    else if (S.view === 'create') v.innerHTML = createHtml();
    else if (S.view === 'room') { v.innerHTML = roomHtml(); scrollEnd(true); }
    v.setAttribute('data-view', S.view);
  }
  function bar(title, left, right) {
    return '<header class="g-bar">' + left + '<h1>' + title + '</h1>' + (right || '<span class="g-gap"></span>') + '</header>';
  }
  function backBtn(label, act) { return '<button type="button" class="g-pill" data-g="' + act + '" aria-label="返回' + esc(label) + '"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' + esc(label) + '</button>'; }
  function listHtml() {
    var h = bar('群聊', backBtn('聊天', 'exit'), '<button type="button" class="g-pill g-new" data-g="new" aria-label="建立群組"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>建立</button>');
    h += '<main class="g-scroll">';
    if (S.loading) return h + '<p class="g-empty">讀取中…</p></main>';
    h += '<section class="g-hero"><small>GROUP CHAT</small><h2>讓 TA 們聚在一起</h2><p>拉幾位角色進同一個群，每個人會用自己的個性說話、彼此接話。想點名某人，就 @ TA。</p></section>';
    if (!S.groups.length) h += '<div class="g-card g-empty"><p>還沒有群組</p><button type="button" class="g-btn p" data-g="new">建立第一個群組</button></div>';
    else h += '<div class="g-card g-list">' + S.groups.map(function (g) {
      return '<button type="button" class="g-row" data-g="open" data-id="' + esc(g.id) + '">' + gIcon(g, 50) + '<span class="t"><b>' + esc(g.title || '群組') + '<em>' + (g.members || []).length + '</em></b><span>' + esc(preview(g)) + '</span></span>' + (g.unread ? '<i class="g-badge">' + g.unread + '</i>' : '') + '</button>';
    }).join('') + '</div>';
    return h + '</main>';
  }
  var cdraft = null;
  function createHtml() {
    var d = cdraft;
    var h = bar('建立群組', backBtn('取消', 'cancel-new'));
    h += '<main class="g-scroll"><div class="g-card g-form">';
    h += '<div class="g-iconpick">' + gIcon({ settings: { avatar: { emoji: d.emoji, hue: d.hue } } }, 64) + '<div><div class="g-emos" role="group" aria-label="群組圖示">' + EMO.map(function (e) { return '<button type="button" data-g="emo" data-v="' + e + '" aria-pressed="' + (d.emoji === e) + '">' + e + '</button>'; }).join('') + '</div>' +
      '<div class="g-hues" role="group" aria-label="顏色">' + HUES.map(function (x, i) { return '<button type="button" data-g="hue" data-v="' + i + '" aria-pressed="' + (d.hue === i) + '" aria-label="顏色 ' + (i + 1) + '" style="background:linear-gradient(150deg,' + x[1] + ',' + x[2] + ')"></button>'; }).join('') + '</div></div></div>';
    h += '<label class="g-fld"><span>群組名稱</span><input type="text" maxlength="24" data-in="title" value="' + esc(d.title) + '" placeholder="例如：深夜讀書會"></label>';
    h += '<label class="g-fld"><span>群公告<em>選填，所有人都看得到</em></span><textarea rows="2" maxlength="200" data-in="ann" placeholder="例如：每週五晚上一起聊這週讀的書">' + esc(d.ann) + '</textarea></label>';
    h += '<div class="g-sec">邀請成員<em>至少 2 位 · 已選 ' + d.members.length + '</em></div><div class="g-pick">' + S.chars.map(function (c) {
      var on = d.members.indexOf(c.id) >= 0;
      return '<button type="button" class="g-who" data-g="pick" data-id="' + esc(c.id) + '" aria-pressed="' + on + '">' + av(c, 48) + '<b>' + esc(c.name) + '</b><i aria-hidden="true">✓</i></button>';
    }).join('') + '</div>';
    h += '<button type="button" class="g-btn p g-wide" data-g="create"' + (d.members.length < 2 ? ' disabled' : '') + '>建立群組</button></div></main>';
    return h;
  }
  function msgHtml(m, prev) {
    if (m.kind === 'system' || m.sender === 'system') return '<div class="g-sys">' + esc(m.content) + '</div>';
    var mine = m.sender === 'user', meta = m.meta || {};
    if (meta.recalled) return '<div class="g-sys">' + esc(mine ? '你' : nameOf(m.sender)) + '撤回了一則訊息</div>';
    var c = S.byId[m.sender], same = prev && prev.sender === m.sender && prev.kind !== 'system' && m.createdAt - prev.createdAt < 300000;
    var body;
    if (m.kind === 'image') { var u = /^\/uploads\//.test(String(m.content).trim()) ? String(m.content).trim() : (meta.url || ''); body = u ? '<img class="g-img" src="' + esc(u) + '" alt="圖片">' : '［圖片］'; }
    else if (m.kind === 'sticker' && meta.sticker && meta.sticker.url) body = '<img class="g-stk" src="' + esc(meta.sticker.url) + '" alt="' + esc(meta.sticker.name || '表情') + '">';
    else body = esc(m.content).replace(/@([^\s@，。！？,.!?]{1,12})/g, '<span class="g-at">@$1</span>');
    var q = meta.quote && meta.quote.text ? '<span class="g-q">' + esc(meta.quote.text) + '</span>' : '';
    if (mine) return '<div class="g-msg me' + (same ? ' cont' : '') + '"><div class="g-bub">' + q + body + '</div></div>';
    var col = NAMEC[memberIndex(m.sender) % NAMEC.length];
    return '<div class="g-msg' + (same ? ' cont' : '') + '" style="--nc:' + col + '">' + (same ? '<span class="g-avsp"></span>' : av(c, 34)) + '<div class="g-col">' + (same ? '' : '<b class="g-name">' + esc(nameOf(m.sender)) + '</b>') + '<div class="g-bub">' + q + body + '</div></div></div>';
  }
  function typingLine() {
    var ids = Object.keys(S.typing).filter(function (k) { return S.typing[k]; });
    if (!ids.length) return '';
    return '<div class="g-typing"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>' + esc(ids.map(nameOf).join('、')) + ' 正在輸入…</div>';
  }
  function roomHtml() {
    var g = S.conv, st = g.settings || {};
    var h = '<header class="g-bar g-roombar">' + backBtn('群聊', 'list') + '<button type="button" class="g-title" data-g="info" aria-label="群組資訊">' + gIcon(g, 34) + '<span><b>' + esc(g.title || '群組') + '</b><small>' + g.members.length + ' 位成員 · ' + esc(g.members.map(nameOf).join('、')).slice(0, 40) + '</small></span></button>' +
      '<button type="button" class="g-ic" data-g="info" aria-label="群組設定"><svg viewBox="0 0 24 24"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg></button></header>';
    if (S.mock) h += '<div class="g-warn"><span>目前是<b>示範回覆</b>：還沒設定 AI，群裡的回覆是固定的。</span><button type="button" data-g="ai">去設定</button></div>';
    if (st.announcement) h += '<button type="button" class="g-ann" data-g="info"><i aria-hidden="true">📌</i><span><b>群公告</b>' + esc(st.announcement) + '</span></button>';
    h += '<main class="g-msgs" id="gmsgs" aria-live="polite">';
    if (!S.msgs.length) h += '<p class="g-empty">說點什麼，讓 TA 們開始聊吧</p>';
    for (var i = 0; i < S.msgs.length; i++) h += msgHtml(S.msgs[i], S.msgs[i - 1]);
    h += '<div id="gtyping">' + typingLine() + '</div></main>';
    h += '<button type="button" class="g-stop" data-g="stop" hidden><i aria-hidden="true"></i>停止回覆</button>';
    h += '<div class="g-mention" id="gment" hidden>' + g.members.map(function (id) { return '<button type="button" data-g="at" data-id="' + esc(id) + '">' + av(S.byId[id], 26) + esc(nameOf(id)) + '</button>'; }).join('') + '<button type="button" data-g="at" data-id="*">所有人</button></div>';
    h += '<footer class="g-composer"><button type="button" class="g-atbtn" data-g="atmenu" aria-label="提到某人">@</button><textarea id="gdraft" rows="1" maxlength="2000" placeholder="傳訊息到 ' + esc(g.title || '群組') + '…">' + esc(S.draft) + '</textarea><button type="button" class="g-send" data-g="send" aria-label="送出"><svg viewBox="0 0 24 24"><path d="M4 12 20 4l-6 16-3-7z"/></svg></button></footer>';
    return h;
  }
  function scrollEnd(instant) { var box = $('#gmsgs'); if (!box) return; if (instant || REDUCE) box.scrollTop = box.scrollHeight; else box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' }); }
  function repaintMsgs() {
    var box = $('#gmsgs'); if (!box) return;
    var near = box.scrollHeight - box.scrollTop - box.clientHeight < 140;
    var h = S.msgs.length ? '' : '<p class="g-empty">說點什麼，讓 TA 們開始聊吧</p>';
    for (var i = 0; i < S.msgs.length; i++) h += msgHtml(S.msgs[i], S.msgs[i - 1]);
    box.innerHTML = h + '<div id="gtyping">' + typingLine() + '</div>';
    if (near) scrollEnd(false);
    var stop = $('.g-stop'); if (stop) stop.hidden = !Object.keys(S.typing).some(function (k) { return S.typing[k]; });
  }

  // ---------- 動作 ----------
  function openGroup(id) {
    var g = S.groups.filter(function (x) { return x.id === id; })[0];
    if (!g) return;
    S.conv = g; S.msgs = []; S.typing = {}; S.draft = ''; S.view = 'room'; render();
    loadMsgs().then(repaintMsgs);
  }
  function send() {
    var ta = $('#gdraft'); if (!ta || !S.conv) return;
    var t = ta.value.trim(); if (!t) return;
    ta.value = ''; S.draft = ''; autosize(ta);
    var local = { id: 'local_' + Date.now(), sender: 'user', kind: 'text', content: t, meta: {}, createdAt: Date.now(), local: true };
    S.msgs.push(local); repaintMsgs(); scrollEnd(false);
    try { var T = window.top; if (T && T.YWAudioUnlock) T.YWAudioUnlock(); } catch (e) { /* 略過 */ }
    api('/api/conversations/' + encodeURIComponent(S.conv.id) + '/messages', { body: { text: t } }).then(function (msg) {
      // 即時事件可能比回應先到，已經把本機那則換成正式訊息了：這時 indexOf 是 -1，不能 splice（會刪到最後一則）
      var i = S.msgs.indexOf(local);
      if (i >= 0 && msg && msg.id) { if (S.msgs.some(function (x) { return x.id === msg.id; })) S.msgs.splice(i, 1); else S.msgs[i] = msg; }
      repaintMsgs();
    }, function (e) { local.content = t; local.meta = { failed: true }; S.msgs.push({ id: 'err' + Date.now(), sender: 'system', kind: 'system', content: '沒有送出：' + (e && e.message || '連線失敗'), meta: {}, createdAt: Date.now() }); repaintMsgs(); });
  }
  function autosize(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; }
  function create() {
    var d = cdraft;
    if (d.members.length < 2) { toast('至少要選 2 位角色'); return; }
    var btn = $('[data-g="create"]'); if (btn) btn.disabled = true;
    api('/api/conversations', { body: { title: d.title.trim() || '新群組', members: d.members } }).then(function (conv) {
      return api('/api/conversations/' + encodeURIComponent(conv.id), { method: 'PUT', body: { settings: { announcement: d.ann.trim(), avatar: { emoji: d.emoji, hue: d.hue } } } }).catch(function () { return conv; });
    }).then(function (conv) {
      cdraft = null;
      return loadAll().then(function () { openGroup(conv.id); });
    }).catch(function (e) { if (btn) btn.disabled = false; toast('建立失敗：' + (e && e.message || '')); });
  }

  // ---------- 群組資訊（抽屜） ----------
  var info = null;
  function closeSheet() { var sh = $('#gsheet'); sh.classList.remove('in'); setTimeout(function () { sh.hidden = true; sh.innerHTML = ''; info = null; }, REDUCE ? 10 : 260); }
  function openInfo() {
    var g = S.conv, st = g.settings || {};
    info = { title: g.title || '', ann: st.announcement || '', emoji: (st.avatar && st.avatar.emoji) || '🌙', hue: (st.avatar && st.avatar.hue) || 0, members: g.members.slice(), mode: st.mode || 'chat', ctx: Number(st.contextSize) || 40 };
    paintInfo();
    var sh = $('#gsheet'); sh.hidden = false;
    requestAnimationFrame(function () { requestAnimationFrame(function () { sh.classList.add('in'); }); });
  }
  function paintInfo() {
    var d = info;
    var h = '<div class="g-dim" data-g="close"></div><div class="g-scard" role="dialog" aria-modal="true" aria-label="群組資訊"><div class="g-shead"><b>群組資訊</b><button type="button" class="g-x" data-g="close" aria-label="關閉"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div><div class="g-sbody">';
    h += '<div class="g-iconpick">' + gIcon({ settings: { avatar: { emoji: d.emoji, hue: d.hue } } }, 56) + '<div><div class="g-emos">' + EMO.map(function (e) { return '<button type="button" data-g="iemo" data-v="' + e + '" aria-pressed="' + (d.emoji === e) + '">' + e + '</button>'; }).join('') + '</div>' +
      '<div class="g-hues">' + HUES.map(function (x, i) { return '<button type="button" data-g="ihue" data-v="' + i + '" aria-pressed="' + (d.hue === i) + '" aria-label="顏色 ' + (i + 1) + '" style="background:linear-gradient(150deg,' + x[1] + ',' + x[2] + ')"></button>'; }).join('') + '</div></div></div>';
    h += '<label class="g-fld"><span>名稱</span><input type="text" maxlength="24" data-in="ititle" value="' + esc(d.title) + '"></label>';
    h += '<label class="g-fld"><span>群公告</span><textarea rows="2" maxlength="200" data-in="iann">' + esc(d.ann) + '</textarea></label>';
    h += '<div class="g-sec">成員<em>' + d.members.length + ' 位 · 至少 2 位</em></div><div class="g-pick sm">' + S.chars.map(function (c) { var on = d.members.indexOf(c.id) >= 0; return '<button type="button" class="g-who" data-g="ipick" data-id="' + esc(c.id) + '" aria-pressed="' + on + '">' + av(c, 40) + '<b>' + esc(c.name) + '</b><i aria-hidden="true">✓</i></button>'; }).join('') + '</div>';
    h += '<div class="g-sec">回覆風格</div><div class="g-chips">' + MODES.map(function (m) { return '<button type="button" class="g-chip" data-g="imode" data-v="' + m[0] + '" aria-pressed="' + (d.mode === m[0]) + '">' + m[1] + '</button>'; }).join('') + '</div>';
    h += '<div class="g-sec">記得多少對話</div><div class="g-chips">' + CTX.map(function (n) { return '<button type="button" class="g-chip" data-g="ictx" data-v="' + n + '" aria-pressed="' + (d.ctx === n) + '">' + n + ' 則</button>'; }).join('') + '</div>';
    h += '<div class="g-row2"><button type="button" class="g-btn bad" data-g="idel">刪除群組</button><button type="button" class="g-btn p" data-g="isave">儲存</button></div></div></div>';
    $('#gsheet').innerHTML = h;
  }
  function readInfo() { if (!info) return; var t = $('[data-in="ititle"]'), a = $('[data-in="iann"]'); if (t) info.title = t.value; if (a) info.ann = a.value; }
  function saveInfo() {
    readInfo();
    if (info.members.length < 2) { toast('群組至少要 2 位角色'); return; }
    var g = S.conv;
    api('/api/conversations/' + encodeURIComponent(g.id), { method: 'PUT', body: { title: info.title.trim() || '群組', members: info.members, settings: { announcement: info.ann.trim(), avatar: { emoji: info.emoji, hue: info.hue }, mode: info.mode, contextSize: info.ctx } } }).then(function (c) {
      if (c && c.id) { S.conv = c; S.groups = S.groups.map(function (x) { return x.id === c.id ? c : x; }); }
      closeSheet(); render(); loadMsgs().then(repaintMsgs); toast('已儲存');
    }, function (e) { toast('沒有存成功：' + (e && e.message || '')); });
  }
  function delGroup() {
    if (!window.confirm('刪除「' + (S.conv.title || '群組') + '」？聊天紀錄會一起刪掉，不能復原。')) return;
    api('/api/conversations/' + encodeURIComponent(S.conv.id), { method: 'DELETE' }).then(function () {
      closeSheet(); S.conv = null; S.view = 'list'; return loadAll().then(render);
    }, function (e) { toast('刪不掉：' + (e && e.message || '')); });
  }

  // ---------- 事件 ----------
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-g]'); if (!b) return;
    var a = b.getAttribute('data-g');
    if (a === 'exit') { W.back(); return; }
    if (a === 'new') { cdraft = { title: '', ann: '', emoji: '🌙', hue: 0, members: [] }; S.view = 'create'; render(); return; }
    if (a === 'cancel-new') { S.view = 'list'; render(); return; }
    if (a === 'emo' || a === 'hue' || a === 'pick') {
      var t = $('[data-in="title"]'), an = $('[data-in="ann"]'); if (t) cdraft.title = t.value; if (an) cdraft.ann = an.value;
      if (a === 'emo') cdraft.emoji = b.getAttribute('data-v');
      else if (a === 'hue') cdraft.hue = +b.getAttribute('data-v');
      else { var id = b.getAttribute('data-id'), k = cdraft.members.indexOf(id); if (k >= 0) cdraft.members.splice(k, 1); else cdraft.members.push(id); }
      var sc = $('.g-scroll'), y = sc ? sc.scrollTop : 0; render(); var sc2 = $('.g-scroll'); if (sc2) sc2.scrollTop = y; return;
    }
    if (a === 'create') { create(); return; }
    if (a === 'open') { openGroup(b.getAttribute('data-id')); return; }
    if (a === 'list') { S.view = 'list'; S.conv = null; loadAll().then(render); render(); return; }
    if (a === 'send') { send(); return; }
    if (a === 'ai') { W.go('AI.html', b); return; }
    if (a === 'stop') { api('/api/generation/stop', { body: {} }).then(function (r) { toast(r && r.stopped ? '已停止這次回覆' : 'TA 們已經說完了'); }); return; }
    if (a === 'atmenu') { var m = $('#gment'); if (m) m.hidden = !m.hidden; return; }
    if (a === 'at') {
      var ta = $('#gdraft'), nm = b.getAttribute('data-id') === '*' ? '所有人' : nameOf(b.getAttribute('data-id'));
      if (ta) { var pos = ta.selectionStart || ta.value.length; ta.value = ta.value.slice(0, pos) + '@' + nm + ' ' + ta.value.slice(pos); ta.focus(); var np = pos + nm.length + 2; ta.setSelectionRange(np, np); autosize(ta); }
      $('#gment').hidden = true; return;
    }
    if (a === 'info') { openInfo(); return; }
    if (a === 'close') { closeSheet(); return; }
    if (info) {
      if (a === 'iemo' || a === 'ihue' || a === 'ipick' || a === 'imode' || a === 'ictx') {
        readInfo();
        if (a === 'iemo') info.emoji = b.getAttribute('data-v');
        else if (a === 'ihue') info.hue = +b.getAttribute('data-v');
        else if (a === 'imode') info.mode = b.getAttribute('data-v');
        else if (a === 'ictx') info.ctx = +b.getAttribute('data-v');
        else { var iid = b.getAttribute('data-id'), ik = info.members.indexOf(iid); if (ik >= 0) info.members.splice(ik, 1); else info.members.push(iid); }
        var sb = $('.g-sbody'), sy = sb ? sb.scrollTop : 0; paintInfo(); var sb2 = $('.g-sbody'); if (sb2) sb2.scrollTop = sy; return;
      }
      if (a === 'isave') { saveInfo(); return; }
      if (a === 'idel') { delGroup(); return; }
    }
  });
  document.addEventListener('input', function (e) { if (e.target.id === 'gdraft') { S.draft = e.target.value; autosize(e.target); } });
  document.addEventListener('keydown', function (e) {
    if (e.target.id === 'gdraft' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
    if (e.key === 'Escape' && info) closeSheet();
  });

  if (!W || !W.api) { $('#gview').innerHTML = '<p class="g-empty" style="margin-top:120px">請從 WARMTH OS 打開群聊</p>'; return; }
  W.on(function (ev) {
    if (!ev) return;
    var cid = ev.conversationId || (ev.message && ev.message.conversationId);
    if (S.view === 'list' && (ev.type === 'message' || ev.type === 'refresh')) { loadAll().then(function () { if (S.view === 'list') render(); }); return; }
    if (!S.conv || cid !== S.conv.id) return;
    if (ev.type === 'message' && ev.message) {
      var m = ev.message; if (m.kind === 'tool' || m.kind === 'thinking') return;
      if (S.msgs.some(function (x) { return x.id === m.id; })) return;
      if (m.sender === 'user') { var li = -1; S.msgs.forEach(function (x, i) { if (x.local && x.content === m.content) li = i; }); if (li >= 0) { S.msgs[li] = m; repaintMsgs(); return; } }
      if (m.sender !== 'user') S.typing[m.sender] = false;
      S.msgs.push(m); repaintMsgs();
    } else if (ev.type === 'message_update' && ev.message) {
      S.msgs = S.msgs.map(function (x) { return x.id === ev.message.id ? ev.message : x; }); repaintMsgs();
    } else if (ev.type === 'typing') {
      S.typing[ev.sender] = !!ev.on; repaintMsgs();
    } else if (ev.type === 'messages_removed') loadMsgs().then(repaintMsgs);
  });
  loadAll().then(render, function () { $('#gview').innerHTML = '<p class="g-empty" style="margin-top:120px">讀不到群組資料</p>'; });
})();
