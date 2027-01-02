/* WARMTH OS · 群聊（核心：列表、建立、聊天室、長按選單）
   群組資訊頁與各子頁在 group-info.js（共用 window.GR）。
   資料都存在後端的群組對話（type: group）裡：settings 的 type、intro、tags、theme、cover、avatar、privacy、number、
   speakMode（natural／mention／turns／story）、sharedMemory、groupMemory、announcements、rules、world、nicknames、titles、
   roles、muted、quietMembers（被 @ 才說）、myNick、perms、album、pins、chains、activities、activity（定時活動）、dnd、tone。
   後端會把群資訊、群規、公告、群暱稱、頭銜、群組記憶寫進 AI 看到的設定，依發言模式決定誰開口（index.html 的 ywGI／ywPick），
   群活動、接龍、公告確認用 POST /api/conversations/:id/event 觸發。 */
(function () {
  'use strict';
  var W = window.WOS;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var REDUCE = (function () { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();

  // ---------- 常數 ----------
  var TYPES = [
    { id: 'private', zh: '普通群聊', en: 'PRIVATE GROUP', d: '好友日常交流、分享生活。', ic: 'M8.5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19c.6-3 2.6-4.6 5-4.6s4.4 1.6 5 4.6M16 11.2a2.6 2.6 0 1 0-.9-5M17 14.6c2 .3 3.3 1.8 3.7 4.4', tags: ['日常', '閒聊', '分享'] },
    { id: 'community', zh: '興趣交流群', en: 'COMMUNITY', d: '動漫、音樂、遊戲與共同興趣。', ic: 'M12 3.5l2.4 5 5.4.6-4 3.7 1.1 5.3L12 15.4l-4.9 2.7 1.1-5.3-4-3.7 5.4-.6z', tags: ['動漫', '音樂', '遊戲', '閱讀'] },
    { id: 'classroom', zh: '班級群聊', en: 'CLASSROOM', d: '班級成員、課程、作業與通知。', ic: 'M3 9l9-4.5L21 9l-9 4.5zM7 11v4.5c1.5 1.6 3.2 2.4 5 2.4s3.5-.8 5-2.4V11', tags: ['課程', '作業', '考試'] },
    { id: 'family', zh: '家庭群聊', en: 'FAMILY', d: '家庭日常、相冊與共享日程。', ic: 'M4 11 12 4l8 7M6 9.5V20h12V9.5M10 20v-5h4v5', tags: ['家人', '相冊', '日程'] },
    { id: 'game', zh: '遊戲群聊', en: 'GAME ROOM', d: '組隊、桌遊、遊戲邀請與戰績。', ic: 'M7 9h10a4 4 0 0 1 4 4.5l-.6 3a2.4 2.4 0 0 1-4.2 1L15 16H9l-1.2 1.5a2.4 2.4 0 0 1-4.2-1l-.6-3A4 4 0 0 1 7 9zM8 12v2.4M6.8 13.2h2.4M15.5 12.6h.01M17.2 14h.01', tags: ['組隊', '桌遊', '狼人殺'] },
    { id: 'story', zh: '劇情群聊', en: 'STORY ROOM', d: '自訂世界觀、場景與群像故事。', ic: 'M5 4.5h10a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h10M9 8h5', tags: ['世界觀', '群像', '冒險'] },
    { id: 'work', zh: '工作群聊', en: 'WORKSPACE', d: '文件、任務、會議與協作。', ic: 'M4 8h16v11H4zM9 8V5.5h6V8M4 13h16', tags: ['任務', '會議', '專案'] },
    { id: 'secret', zh: '秘密小屋', en: 'SECRET ROOM', d: '私人邀請制的小型交流空間。', ic: 'M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9h-13zM12 14.5v2.5', tags: ['私密', '小圈子', '深夜'] }
  ];
  var THEMES = [
    { id: 'sage', n: '鼠尾草', a: '#AFC8B4', b: '#5E8A6E', ink: '#0E1A13' },
    { id: 'rose', n: '乾燥玫瑰', a: '#E6BACB', b: '#A8607E', ink: '#22101A' },
    { id: 'mist', n: '霧藍', a: '#B6C8EA', b: '#5A72B0', ink: '#0D1630' },
    { id: 'night', n: '夜幕', a: '#7C88B0', b: '#2C3352', ink: '#F1F3FA' },
    { id: 'sand', n: '奶茶', a: '#EAD8B8', b: '#A8875A', ink: '#21170B' }
  ];
  var MODES = [
    { id: 'mention', zh: '點名回覆', d: '只有被 @ 或叫到名字的人回答，最安靜' },
    { id: 'natural', zh: '自然多人交流', d: '大家各自接話、吐槽、起鬨，像真的群組' },
    { id: 'turns', zh: '依序輪流發言', d: '每次只有一位成員回應，按順序輪流' },
    { id: 'story', zh: '劇情事件模式', d: '以群像劇情推進，寫出場景、動作與小事件' }
  ];
  var PRIVACY = [['private', '私人群組', '僅受邀成員'], ['apply', '申請制', '管理員審核'], ['public', '公開社群', '可被搜尋']];
  var EMO = ['🌙', '✨', '🎧', '📚', '☕', '🎲', '🌧️', '🌸', '🎮', '🍰', '🌊', '🕯️', '🎬', '🏠', '🎓', '💼'];
  var NAMEC = ['#9FC6FF', '#FFB3D1', '#B8E3B5', '#FFD9A0', '#C9B6FF', '#8FE0E8', '#FFC1A8', '#D7E39A', '#F0B8FF', '#A9E8D0', '#FFCFA0', '#B9C7FF'];
  var REACTS = ['❤️', '😆', '👍', '😮', '🥺', '‼️'];

  // ---------- 狀態 ----------
  var S = { view: 'list', chars: [], byId: {}, groups: [], conv: null, msgs: [], typing: {}, mock: false, loading: true, q: '' };
  var toastT = 0;
  function toast(t) { var el = $('#gtoast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('on'); }, 2600); }
  function api(p, o) { return W.api(p, o); }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function groupNo(g) { return (g.settings && g.settings.number) || String(10000000 + hash(g.id) % 89999999); }
  function theme(g) {   // 跟著聊天主題的群：用主題的重點色
    if (window.YWRoomLook && YWRoomLook.follow(st(g))) return { id: 'mist', n: YWRoomLook.styleName(), a: 'color-mix(in srgb,var(--c-acc) 34%,var(--c-solid))', b: 'var(--c-acc)', ink: 'var(--c-on-acc)' };
    return ownTheme(g);
  }
  function ownTheme(g) { var t = g && g.settings && g.settings.theme; return THEMES.filter(function (x) { return x.id === t; })[0] || THEMES[2]; }
  function typeOf(g) { var t = g && g.settings && g.settings.type; return TYPES.filter(function (x) { return x.id === t; })[0] || TYPES[0]; }
  function st(g) { return (g && g.settings) || {}; }

  // 聊天主題（group-look.js）：這個群跟著使用者的聊天主題，還是用自己選的顏色
  var LK = window.YWRoomLook || null;
  function follows(g) { return !!LK && LK.follow(st(g)); }
  function themed() { return !!LK && (S.view === 'list' || (S.view === 'create' ? !cd || cd.themeOwn !== true : follows(S.conv))); }

  // ---------- 資料 ----------
  // Keep the heavy roster and provider lookup out of the message path.
  // A parked list retains just one invalidation. It is refreshed when
  // foregrounded. The last committed list stays visible through a failure.
  const indexPath='/api/conversations?view=groups';
  let listTimer, listRead, changes=0, indexVersion=0, openingIndex=false;
  function stopList() {
    cancelAnimationFrame(filterFrame);
    filterFrame=0;
    clearTimeout(listTimer);
    listTimer=null;
    if (listRead) {
      changes=Math.max(changes,listRead.level);
      listRead.request.abort();
      listRead=null;
    }
  }
  function restoreList() {
    const input=$('[data-in="lq"]');
    if (!input || input!==document.activeElement) { rerenderKeep(); return; }
    if (composingList) return;
    // Keep the actual search field attached, including its keyboard,
    // native undo stack and any in-progress IME selection.
    const scroll=$('.g-scroll'), top=scroll.scrollTop;
    const template=document.createElement('template');
    template.innerHTML=listHtml();
    const next=template.content.querySelector('.g-scroll');
    const currentBox=scroll.querySelector('.wx-sbox, .g-search');
    const nextBox=next?.querySelector('.wx-sbox, .g-search');
    if (!currentBox || !nextBox) { rerenderKeep(); return; }
    while (currentBox.nextSibling) currentBox.nextSibling.remove();
    while (nextBox.nextSibling) scroll.append(nextBox.nextSibling);
    const title=next.querySelector('.cs-title'), old=scroll.querySelector('.cs-title');
    if (title && old) old.replaceWith(title);
    const intro=next.querySelector('.g-hero'), prior=scroll.querySelector('.g-hero');
    if (intro && !prior) currentBox.before(intro);
    else if (!intro && prior) prior.remove();
    scroll.scrollTop=top;
  }
  let filterFrame=0;
  function filterGroups() {
    if (filterFrame) return;
    filterFrame=requestAnimationFrame(()=>{
      filterFrame=0;
      if (visible && S.view==='list' && W.isCurrentProfile()) restoreList();
    });
  }
  function updateGroups(level=0) {
    changes=Math.max(changes,level);
    if (!changes || !visible || S.view!=='list' || openingIndex || listTimer || listRead) return;
    listTimer=setTimeout(async()=>{
      listTimer=null;
      if (!visible || S.view!=='list' || !W.isCurrentProfile()) return;
      const task=listRead={level:retryIndex?2:changes,request:new AbortController()};
      changes=0;
      try {
        const data=await fetchIndex(task.level===2,task.request.signal);
        if (task!==listRead || !visible || S.view!=='list' || !W.isCurrentProfile()) return;
        // Render this read before draining newer events. A fast room
        // should not starve the list while another read is in progress.
        installIndex(data);
        restoreList();
      } catch {
        if (task===listRead && visible && S.view==='list' && W.isCurrentProfile()) {
          toast('群組清單更新失敗，已保留上一次的內容');
          retryIndex=true;
        }
      } finally {
        if (task===listRead) {
          listRead=null;
          updateGroups();
        }
      }
    },180);
  }
  let retryIndex=false, composingList=false;
  document.addEventListener('compositionstart',e=>{
    if(e.target.matches?.('[data-in="lq"]'))composingList=true;
  });
  document.addEventListener('compositionend',e=>{
    if(!e.target.matches?.('[data-in="lq"]'))return;
    composingList=false;
    S.q=e.target.value.trim();
    if(S.view==='list')filterGroups();
  });
  async function fetchIndex(full,signal) {
    const opts={signal};
    const [groups,profiles,provider]=await Promise.all([
      api(indexPath,opts),
      full && api('/api/characters?view=group',opts),
      full && api('/api/providers',opts).catch(()=>null),
      readTurns(signal)
    ]);
    if (!Array.isArray(groups) || full && !Array.isArray(profiles)) throw Error('群組資料不完整');
    return {groups,profiles,provider};
  }
  function installIndex({groups,profiles,provider}) {
    S.groups=groups.filter(c=>c.type==='group');
    if (profiles) {
      S.byId=Object.fromEntries(profiles.filter(c=>c?.id).map(c=>[c.id,c]));
      S.chars=profiles.filter(c=>c?.id && c.available);
      S.ownModel=provider?.groupIndependent===true;
      S.mock=!provider?.active?.provider || ['mock','sandbox'].includes(provider.active.provider);
    }
    if (S.conv) S.conv=S.groups.find(g=>g.id===S.conv.id)||S.conv;
    S.loading=false;
    if (profiles) retryIndex=!provider;
  }
  async function loadAll() {
    stopList();
    const revision=++indexVersion;
    changes=0;
    openingIndex=true;
    try {
      const data=await fetchIndex(true);
      if (revision===indexVersion && S.view!=='retired' && W.isCurrentProfile()) installIndex(data);
    } finally {
      if (revision===indexVersion) {
        openingIndex=false;
        updateGroups();
      }
    }
  }
  var drafts = W.draftStore('group', 4000);
  var loadSeq = 0, olderCursor = null, fetchingOlder = false;
  let reading = false, reconciling = false, revisit = false;
  function active(id) { return S.conv && S.conv.id === id; }
  let historyRead, refreshTimer, paintFrame, dirtyRoom = false, pendingCount = 0;
  function showingRoom() {
    return visible && !document.hidden && S.view === 'room' && S.conv && W.isCurrentProfile();
  }
  // Events can arrive in a burst, or after the page has been parked. Apply
  // removals immediately, then read the loaded range just once after the burst.
  function reconcileRoom() {
    if (!S.conv || !W.isCurrentProfile()) return;
    revisit = true;
    if (reading || refreshTimer || !showingRoom()) return;
    refreshTimer = setTimeout(() => {
      refreshTimer = null;
      if (!revisit || reading || !showingRoom()) return;
      revisit = false;
      loadMsgs('reconcile');
    }, 40);
  }
  function stopHistory(keep) {
    clearTimeout(refreshTimer);
    refreshTimer = null;
    revisit = keep && (revisit || reading);
    ++loadSeq;
    historyRead?.controller.abort();
    historyRead = null;
    fetchingOlder = reading = reconciling = false;
    cancelAnimationFrame(paintFrame);
    paintFrame = null;
    if (!keep) { dirtyRoom = false; pendingCount = 0; }
    stopGenerationRead(keep);
  }
  function flushRoom() {
    paintFrame = null;
    if (!dirtyRoom || !showingRoom()) return;
    const box = $('#gmsgs');
    if (!box) return;
    const anchor = STK && !STK.atLatest() && captureRow(box, new Set(S.msgs.map(m => m.id)));
    if (pendingCount) STK?.added(pendingCount);
    pendingCount = 0;
    dirtyRoom = false;
    repaintMsgs();
    restoreRow(box, anchor);
  }
  function queueRoom() {
    dirtyRoom = true;
    if (!paintFrame && showingRoom()) paintFrame = requestAnimationFrame(flushRoom);
  }
  function resumeRoom() {
    if (!showingRoom()) return;
    if (dirtyRoom) queueRoom();
    if (revisit) reconcileRoom();
    if (generationDue) readGeneration(S.conv.id);
  }
  function clearReply() {
    S.reply = null;
    const reply = $('#greply');
    if (reply) { reply.hidden = true; reply.textContent = ''; }
  }
  function renderReply() {
    const reply = $('#greply');
    if (!reply || !S.reply) return;
    reply.hidden = false;
    reply.innerHTML = '<span>回覆 <b>' + esc(S.reply.who) + '</b>：' + esc(S.reply.text) +
      '</span><button type="button" data-g="unreply" aria-label="取消回覆">' + ico(I.x) + '</button>';
  }
  function syncReply(m) {
    if (!S.reply) return;
    if (!m || m.meta?.recalled || m.deletedAt) return clearReply();
    S.reply.text = textOf(m).slice(0, 60);
    renderReply();
  }
  function removeMessages(ids) {
    if (Array.isArray(ids) && ids.length) {
      const removed = new Set(ids);
      for (const id of removed) historyRead?.removed.add(id);
      if (S.reply && removed.has(S.reply.id)) clearReply();
      const keep = S.msgs.filter(m => localRow(m) || !removed.has(m.id));
      if (S.msgs.length !== keep.length) {
        S.msgs = keep;
        queueRoom();
      }
    }
    reconcileRoom();
  }
  function captureRow(box, keep) {
    if (!box?.clientHeight) return;
    const {top,bottom} = box.getBoundingClientRect();
    const focused=document.activeElement?.closest('.g-msg[data-mid]');
    if (focused && box.contains(focused) && keep.has(focused.dataset.mid)) {
      const rect=focused.getBoundingClientRect();
      if (rect.bottom>top && rect.top<bottom) return {id:focused.dataset.mid,offset:rect.top-top};
    }
    for (const el of box.querySelectorAll('.g-msg[data-mid]')) {
      if (!keep.has(el.dataset.mid)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.bottom > top) return {id:el.dataset.mid, offset:rect.top-top};
    }
  }
  function restoreRow(box, anchor) {
    const el = anchor && findRow(anchor.id);
    if (el) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - anchor.offset;
  }
  function localRow(m) { return m.local || m.localNotice; }
  function acknowledged(id, operationId) {
    return active(id) && S.msgs.some(m =>
      !localRow(m) && m.sender==='user' && m.meta?.operationId===operationId);
  }
  // Imported or reconnected messages can have an older timestamp than the
  // first visible row. Keep the contiguous range through a pending receipt.
  function reconnectStart(rows,cut,id,owner) {
    if (receipts.size) for (let i=0; i<cut; i++) {
      const m=rows[i];
      const ticket=m.sender==='user' && receipts.get(m.meta?.operationId);
      if (ticket && ticket.id===id && ticket.owner===owner) return i;
    }
    return cut;
  }
  function confirmRows(id,rows) {
    const sent = new Set();
    for (const m of rows) if (m.sender === 'user' && m.meta?.operationId) {
      sent.add(m.meta.operationId);
      if (receipts.size) received(id,m.meta.operationId);
    }
    return sent;
  }
  async function loadMsgs(older) {
    if (!S.conv) return;
    const before = older === true && olderCursor;
    if (older === true && (!before || fetchingOlder)) return;
    const sync = older === 'reconcile';
    const id = S.conv.id, seq = ++loadSeq, owner = W.draftOwner();
    historyRead?.controller.abort();
    const request = historyRead = {controller:new AbortController(), removed:new Set(), edits:new Map()};
    const signal = request.controller.signal;
    const valid = () => !signal.aborted && active(id) && seq === loadSeq && owner === W.draftOwner() && W.isCurrentProfile();
    const path = '/api/conversations/' + encodeURIComponent(id);
    const prior = before ? null : new Set(S.msgs);
    const first = sync && S.msgs.find(m => !localRow(m));
    let tail;
    if (sync) for (let i=S.msgs.length-1; i>=0; i--) if (!localRow(S.msgs[i])) { tail=S.msgs[i]; break; }
    const pages = [], seen = new Set();
    let cursor = before;
    if (reconciling && before) revisit = true;
    reading = true;
    reconciling = sync;
    fetchingOlder = !!before;
    try {
      // Recover the part the reader actually had open. Seek by (time, id)
      // because imports can contain a whole page with one timestamp.
      do {
        const query = cursor ? '&before=' + encodeURIComponent(cursor.createdAt) + '&beforeId=' + encodeURIComponent(cursor.id) : '';
        const page = await api(path + '/messages?limit=100&view=story' + query, {signal});
        if (!valid()) return;
        if (!Array.isArray(page)) throw Error('訊息資料格式錯誤');
        const more = page.length === 100 && page[0].id !== cursor?.id;
        let rows = page.filter(m => m.kind !== 'tool' && m.kind !== 'thinking');
        const at = first ? rows.findIndex(m => m.id === first.id) : -1;
        if (first && page.length) {
          let cut = at;
          if (cut < 0 && page[0].createdAt < first.createdAt && (pages.length || page.at(-1).createdAt >= first.createdAt)) {
            cut = rows.findIndex(m => m.createdAt >= first.createdAt);
            if (cut < 0) cut = rows.length;
          }
          if (cut > 0) rows = rows.slice(reconnectStart(rows,cut,id,owner));
        }
        const trimmed = rows.length < page.length;
        cursor = (more || trimmed) && rows.length ? rows[0] : null;
        // A deleted first item may have left no row from this page.
        if (trimmed && !rows.length && more) cursor = pages.at(-1)?.[0] || null;
        pages.push(rows);
        if (!cursor || !first || !more || page[0].createdAt < first.createdAt || at >= 0) break;
        if (seen.has(cursor.id)) throw Error('重複的訊息頁');
        seen.add(cursor.id);
        if (pages.length % 4 === 0) await new Promise(resolve => setTimeout(resolve, 0));
        if (!valid()) return;
      } while (cursor);
      const rows = pages.reverse().flat().filter(m => !request.removed.has(m.id))
        .map(m => request.edits.get(m.id) || m);
      const box = $('#gmsgs');
      olderCursor = cursor;
      if (before) {
        const sent = confirmRows(id,rows);
        // A receipt outside the reconnect window may only become visible
        // on an earlier page. Match it without fetching any extra pages.
        const known = new Set();
        let changed = false;
        for (const m of S.msgs) {
          if (localRow(m) && sent.has(m.operationId)) changed = true;
          else known.add(m.id);
        }
        const anchor = captureRow(box, known);
        const added = rows.filter(m => !known.has(m.id));
        S.msgs = added.concat(changed ? S.msgs.filter(m => known.has(m.id)) : S.msgs);
        if (!box) return;
        STK?.release();
        if (changed || !prependPage(box,added.length)) repaintMsgs();
        restoreRow(box, anchor);
        if (batches) parkDistant(box,box.querySelectorAll('.g-batch:not([data-empty])'));
        return true;
      }
      // SSE events or a POST receipt can overtake this read. Local sends
      // are acknowledged by operation id, never by the words someone typed.
      const fresh = S.msgs.filter(m => !localRow(m) && !prior.has(m));
      const next = new Map(rows.map(m => [m.id, m]));
      for (const m of fresh) next.set(m.id,m);
      const sent = confirmRows(id,next.values());
      for (const m of S.msgs) if (localRow(m) && !sent.has(m.operationId)) next.set(m.id, m);
      const following = STK ? STK.atLatest() : box && box.scrollHeight-box.scrollTop-box.clientHeight < 160;
      const anchor = sync && !following && captureRow(box, next);
      if (S.reply && S.msgs.some(m => m.id === S.reply.id && !localRow(m))) syncReply(next.get(S.reply.id));
      S.msgs = Array.from(next.values());
      if (sync && box && S.view === 'room') {
        if (!following) {
          const cut = tail && rows.findIndex(m => m.id===tail.id);
          const arriving = new Set(fresh.map(m => m.id));
          const unseen = rows.filter((m,i) => !arriving.has(m.id) && m.sender!=='user' &&
            (!tail || (cut>=0 ? i>cut : m.createdAt>tail.createdAt)));
          STK?.added(unseen.length);
        }
        repaintMsgs();
        restoreRow(box, anchor);
      }
      if (showingRoom() && (!sync || following))
        api(path + '/read', {body:{}}).catch(() => {});
      return true;
    } catch {
      if (valid()) toast('讀取群聊紀錄失敗，請重試');
    } finally {
      if (seq === loadSeq) {
        historyRead = null;
        fetchingOlder = reading = reconciling = false;
        if (revisit && valid()) reconcileRoom();
      }
    }
  }
  function saveSettings(patch, extra, target) {
    var g = target || S.conv; if (!g) return Promise.reject(new Error('沒有群組'));
    var body = Object.assign({ settings: patch }, extra || {});
    if(body.members||patch.groupMemory||patch.roomTies){
      body.owner=W.draftOwner();
      body.ifMembers=g.members;
      body.ifJoinedAt=st(g).joinedAt||{};
      if(body.members)body.expected=body.members.map(id=>{
        const c=S.byId[id];
        return c?[c.name,c.createdAt]:null;
      });
    }
    return api('/api/conversations/' + encodeURIComponent(g.id), { method: 'PUT', body: body }).then(function (c) {
      if (c && c.id === g.id) {
        if (active(c.id)) {
          S.conv = c;
          if (st(c).dnd || !toneEnabled(st(c).tone)) releaseTone();
        }
        S.groups = S.groups.map(x=>x.id===c.id ? c : x);
      }
      return c;
    });
  }
  function addHistory(text) {
    var g = S.conv; if (!g||st(g).sharedMemory===false) return Promise.resolve();
    var gm = (st(g).groupMemory || []).slice();
    if (gm.length >= 200) return Promise.resolve();
    gm.push({ id: 'gm' + Date.now().toString(36), kind: 'history', text: text, at: Date.now(), src: 'system' });
    return saveSettings({ groupMemory: gm }).catch(function () {});
  }
  function groupEvent(note, system, target, operationId, scheduledAt) {
    var g = target || S.conv; if (!g) return Promise.reject(new Error('沒有群組'));
    return api('/api/conversations/' + encodeURIComponent(g.id) + '/event', { body: { note: note, system: system || '', operationId, scheduledAt } });
  }

  // ---------- 小元件 ----------
  function nameOf(id, g) { g = g || S.conv; if (id === 'user') return (st(g).myNick) || '你'; var c = S.byId[id]; var nk = st(g).nicknames || {}; return nk[id] || (c ? c.name : '角色'); }
  let mentionRoster;
  // Start in parallel with the room data. Do not paint a cold thread with
  // two identical names while WebKit is still importing the label logic.
  let turnsAttempt=0,localTurns;
  // A previous desktop may still host this window during a PWA update.
  function legacyTurns() {
    return localTurns ||= import('./group-turns.mjs'+(turnsAttempt++?'#retry-'+turnsAttempt:''))
      .then(tools=>{
        if(['roster','sharedHistory'].some(key=>typeof tools?.[key]!=='function'))throw Error('群組元件未載入');
        return tools;
      }).catch(error=>{localTurns=null;throw error;});
  }
  async function readTurns(signal) {
    let shared;
    try { shared=window.top.WarmthGroupCode; } catch {}
    const tools=shared?.turns ? await shared.turns(signal) :
      await legacyTurns();
    if(signal?.aborted||typeof tools?.roster!=='function')throw Error('群組成員稱呼未載入');
    mentionRoster=tools.roster;
    return tools;
  }
  const labelCache=new WeakMap();
  function memberLabels(g){
    if(!mentionRoster||!g)return;
    const cached=labelCache.get(g);
    if(cached?.source===S.byId && cached.settings===st(g) && cached.ids===g.members)return cached.labels;
    const members=g.members.map(id=>S.byId[id]).filter(Boolean);
    const labels=mentionRoster(members,st(g).nicknames,st(g).myNick||'你');
    labelCache.set(g,{source:S.byId,settings:st(g),ids:g.members,labels});
    return labels;
  }
  function senderLabel(id){
    return S.conv?.members.includes(id) && S.byId[id] ? memberLabels(S.conv)?.mentionLabel(id)||nameOf(id) : nameOf(id);
  }
  function realName(id) { var c = S.byId[id]; return c ? c.name : id === 'user' ? '你' : '角色'; }
  function av(c, size, cls) {
    var n = String(c && c.name || '?').slice(0, 1);
    return '<span class="g-av ' + (cls || '') + '" style="width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.42) + 'px">' + (c && c.avatar ? '<img src="' + esc(c.avatar) + '" alt="">' : esc(n)) + '</span>';
  }
  function gIcon(g, size) {
    var s = st(g), a = s.avatar || null, t = theme(g);
    if (a && a.image) return '<span class="g-gico img" style="width:' + size + 'px;height:' + size + 'px"><img src="' + esc(a.image) + '" alt=""></span>';
    if (a && a.emoji) return '<span class="g-gico" style="width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.46) + 'px;background:radial-gradient(120% 90% at 28% 12%,rgba(255,255,255,.5),rgba(255,255,255,0) 55%),linear-gradient(150deg,' + t.a + ',' + t.b + ')">' + esc(a.emoji) + '</span>';
    var ms = (g.members || []).slice(0, 4).map(function (id) { return S.byId[id]; }).filter(Boolean);
    return '<span class="g-mosaic n' + ms.length + '" style="width:' + size + 'px;height:' + size + 'px;--ga:' + t.a + ';--gb:' + t.b + '">' + ms.map(function (c) { return c.avatar ? '<img src="' + esc(c.avatar) + '" alt="">' : '<i>' + esc(String(c.name).slice(0, 1)) + '</i>'; }).join('') + '</span>';
  }
  function ico(d, cls) { return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  var I = {
    back: 'M15 6l-6 6 6 6', plus: 'M12 5v14M5 12h14', more: 'M5 12h.01M12 12h.01M19 12h.01', search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM20 20l-4.6-4.6',
    send: 'M4 12 20 4l-6 16-3-7z', at: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM16 12v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.6 7.2', chev: 'M9 6l6 6-6 6', x: 'M6 6l12 12M18 6 6 18',
    pin: 'M9 4h6l-1 5 3 3H7l3-3zM12 12v8', bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0', mute: 'M6 16V11a6 6 0 0 1 9.4-4.9M18 11v5l1.5 2H8M10 20a2 2 0 0 0 4 0M4 4l16 16',
    photo: 'M4 6h16v13H4zM8.5 11a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2zM20 16l-5-5-8 8', chain: 'M10 14a4 4 0 0 1 0-5.6l2.3-2.3a4 4 0 0 1 5.6 5.6L16.5 13M14 10a4 4 0 0 1 0 5.6l-2.3 2.3a4 4 0 0 1-5.6-5.6L7.5 11',
    act: 'M4 9h16v11H4zM8 4v4M16 4v4M4 13h16', ann: 'M4 10v4h3l7 4V6l-7 4zM18 9a3.5 3.5 0 0 1 0 6', story: 'M5 4.5h10a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h10', mem: 'M12 3l2.2 4.6 5 .7-3.6 3.5.9 5L12 14.4 7.5 16.8l.9-5L4.8 8.3l5-.7z'
  };

  // ---------- 畫面路由 ----------
  function render() {
    var v = $('#gview'), gk = themed(), r = $('#groot');
    disconnectBatches();
    r.classList.toggle('gk', gk);
    v.className = 'g-view' + (gk ? S.view === 'room' ? ' gkr cr-room' : ' gk-page' : '');
    if (S.view!=='list') { stopList(); composingList=false; }
    if (S.view === 'list') v.innerHTML = listHtml();
    else if (S.view === 'create') v.innerHTML = createHtml();
    else if (S.view === 'room') { var again = v.getAttribute('data-view') === 'room'; var top = $('#gmsgs')?.scrollTop; v.innerHTML = roomHtml();
      // HTML drops an initial line feed after <textarea>. Set the value
      // as text so reopening, changing the theme and editing agree.
      var field = $('#gdraft');
      if (field) field.value = S.draft || '';
      renderReply();
      bindBatches($('#gmsgs')); if (again && top != null) $('#gmsgs').scrollTop = top; if (again && STK) STK.follow(); else scrollEnd(); }   // 聊天室裡重畫（公告列變了）：正在看舊訊息就不拉走
    else if (S.view === 'info' && window.GR && GR.infoHtml) { v.innerHTML = GR.infoHtml(); }
    v.setAttribute('data-view', S.view);
    applyTheme();
    if (S.view === 'room') resumeRoom();
    else stopHistory(!!S.conv);
  }
  function applyTheme() {
    var r = $('#groot');
    if (themed()) { ['--ga', '--gb', '--gink'].forEach(function (k) { r.style.removeProperty(k); }); return; }   // 重點色由 group-look.css 對到聊天主題
    var t = S.conv && (S.view === 'room' || S.view === 'info') ? theme(S.conv) : S.view === 'create' && cd ? THEMES.filter(function (x) { return x.id === cd.theme; })[0] || THEMES[2] : THEMES[2];
    r.style.setProperty('--ga', t.a); r.style.setProperty('--gb', t.b); r.style.setProperty('--gink', t.ink);
  }
  function bar(title, left, right, cls) { return '<header class="g-bar ' + (cls || '') + '">' + left + '<h1>' + title + '</h1>' + (right || '<span class="g-gap"></span>') + '</header>'; }
  function backBtn(label, act) { return '<button type="button" class="g-pill" data-g="' + act + '" aria-label="返回' + esc(label) + '">' + ico(I.back) + esc(label) + '</button>'; }

  // 群聊外觀：跟著聊天主題，或這個群自己的顏色（兩邊都是照真的變數畫的小樣）
  function lookPick(own, id, act) {
    if (!LK) return '<div class="g-themes">' + swatches(id, act) + '</div>';
    var t = THEMES.filter(function (x) { return x.id === id; })[0] || THEMES[2];
    function card(on, v, cls, style, title, sub) {
      return '<button type="button" class="gk-opt" data-g="' + act + '-own" data-v="' + v + '" role="radio" aria-checked="' + on + '"><span class="gk-pv ' + cls + '"' + (style ? ' style="' + style + '"' : '') + ' aria-hidden="true"><i class="b"></i><i class="t"></i><i class="t s"></i><i class="m"></i><i class="f"></i></span><span class="gk-ot"><b>' + esc(title) + '</b><small>' + esc(sub) + '</small></span></button>';
    }
    return '<div class="gk-opts" role="radiogroup" aria-label="' + esc(LK.t('look')) + '">' + card(!own, '0', 'fl', '', LK.t('follow'), LK.t('now', LK.styleName())) + card(own, '1', 'ow', '--pa:' + t.a + ';--pb:' + t.b, LK.t('own'), LK.t('keep')) + '</div>' +
      (own ? '<div class="g-themes gk-sw">' + swatches(id, act) + '</div>' : '');
  }
  function swatches(id, act) { return THEMES.map(function (x) { return '<button type="button" data-g="' + act + '" data-v="' + x.id + '" aria-pressed="' + (id === x.id) + '" aria-label="' + x.n + '" style="background:linear-gradient(150deg,' + x.a + ',' + x.b + ')">' + ico('M5 12.5l4.5 4.5L19 7.5') + '</button>'; }).join(''); }

  // ---------- 列表 ----------
  function preview(g) { return g.preview || '還沒有訊息'; }
  function when(ts) {
    if (!ts) return '';
    return WarmthI18n.chatDate(ts, 'list');
  }
  // 跟著聊天主題的列表：節點用消息分頁那一套（.cs-*）
  function showListFilter() {
    return S.groups.length>3 || S.q || document.activeElement?.matches?.('[data-in="lq"]');
  }
  function lookList() {
    var n = S.groups.reduce(function (a, g) { return a + (st(g).dnd ? 0 : +g.unread || 0); }, 0), W3 = window.WCS;
    var h = '<div class="cs-on gk-list"><div class="wos-pane wx-pane" data-pane="wx-inbox"><main class="wx-scroll g-scroll">' +
      '<div class="cs-top" data-k="inbox"><button type="button" class="cs-ib cs-home" data-g="exit" aria-label="返回聊天">' + ico(I.back) + '</button>' +
      '<h1 class="cs-title"><span>' + esc(W3.t('groups')) + '</span>' + (n ? '<small>' + esc(W3.t('nUnread', n)) + '</small>' : '') + '</h1><span class="cs-acts"><button type="button" class="cs-ib cs-add g-new" data-g="new" aria-label="發起群聊">' + ico(I.plus) + '</button></span></div>';
    if (S.loading) return h + W.ui.loading('讀取中…', 'cs-empty') + '</main></div></div>';
    if (S.groups.length < 4) h += '<section class="g-hero gk-hero"><p>拉幾位角色進同一個群，每個人用自己的個性說話、彼此接話。</p></section>';
    if (showListFilter()) h += '<div class="wx-sbox"><label class="wx-search">' + ico(I.search) + '<input type="search" data-in="lq" placeholder="搜尋群組" value="' + esc(S.q) + '"></label></div>' +
      '<div class="wf-tabs ns" role="group" aria-label="' + esc(W3.t('groups')) + '">' + ['all', 'unread', 'pinned'].map(function (k) { return '<button type="button" data-g="l-filter" data-v="' + k + '" aria-pressed="' + (k === (S.lf || 'all')) + '">' + esc(LK.t('f_' + k)) + '</button>'; }).join('') + '</div>';
    var lf = showListFilter() ? S.lf : '';
    if (!S.groups.length) return h + '<div class="cs-empty"><b>還沒有群組</b><p>先挑兩位以上的角色，名字之後再取也可以。</p><button type="button" class="cs-empty-go" data-g="new">發起第一個群聊</button></div></main></div></div>';
    var list = S.groups.filter(function (g) { return (!S.q || String(g.title).indexOf(S.q) >= 0) && (lf === 'unread' ? +g.unread > 0 : lf === 'pinned' ? g.pinned : true); });
    h += '<div class="cs-list">' + (list.length ? list.map(function (g) {
      var s = st(g), tm = when(g.lastMessageAt);
      return '<button type="button" class="cs-row' + (g.unread && !s.dnd ? ' un' : '') + '" data-g="open" data-id="' + esc(g.id) + '"><span class="av cs-av gk-gav">' + gIcon(g, 48) + '</span>' +
        '<span class="cs-tx"><span class="cs-l1"><b class="cs-name">' + esc(g.title || '群組') + '</b>' + (g.pinned ? '<i class="gk-mk" role="img" aria-label="置頂">' + ico(I.pin) + '</i>' : '') + (s.dnd ? '<i class="gk-mk" role="img" aria-label="免打擾">' + ico(I.mute) + '</i>' : '') + '<time class="cs-time">' + esc(tm) + '</time></span>' +
        '<span class="cs-l2"><span class="cs-prev">' + (s.type && s.type !== 'private' ? '<i class="wf-type">' + esc(typeOf(g).zh) + '</i>' : '') + esc(preview(g)) + '</span><time class="cs-time2">' + esc(tm) + '</time>' + (g.unread && !s.dnd ? '<i class="cs-badge">' + (g.unread > 99 ? '99+' : g.unread) + '</i>' : '') + '</span></span><span class="sr">' + (g.members || []).length + ' 位 AI 成員</span></button>';
    }).join('') : '<div class="cs-empty"><p>' + (S.q ? '找不到「' + esc(S.q) + '」' : esc(LK.t('f_none'))) + '</p></div>') + '</div>';
    return h + '</main></div></div>';
  }
  function listHtml() {
    if (LK) return lookList();
    var h = bar('群聊', backBtn('聊天', 'exit'), '<button type="button" class="g-pill g-new" data-g="new" aria-label="發起群聊">' + ico(I.plus) + '發起</button>');
    h += '<main class="g-scroll">';
    if (S.loading) return h + W.ui.loading('讀取中…','g-empty') + '</main>';
    h += '<section class="g-hero"><h2>讓 TA 們聚在一起</h2><p>拉幾位角色進同一個群，每個人用自己的個性說話、彼此接話。群組有自己的公告、群規和共同記憶。</p></section>';
    if (showListFilter()) h += '<label class="g-search">' + ico(I.search) + '<input type="search" data-in="lq" placeholder="搜尋群組" value="' + esc(S.q) + '"></label>';
    var list = S.groups.filter(function (g) { return !S.q || String(g.title).indexOf(S.q) >= 0; });
    if (!S.groups.length) h += '<div class="g-card g-empty"><p>還沒有群組</p><button type="button" class="g-btn p" data-g="new">發起第一個群聊</button></div>';
    else h += '<div class="g-list">' + list.map(function (g) {
      var s = st(g), ty = typeOf(g), ai = (g.members || []).length;
      return '<button type="button" class="g-row" data-g="open" data-id="' + esc(g.id) + '">' + gIcon(g, 52) +
        '<span class="t"><span class="l1"><b>' + esc(g.title || '群組') + '</b>' + (g.pinned ? '<i class="g-pinmk" aria-label="置頂">' + ico(I.pin) + '</i>' : '') + '<em>' + esc(when(g.lastMessageAt)) + '</em></span>' +
        '<span class="l2"><span class="ty">' + esc(ty.zh) + '</span>' + esc(preview(g)) + '</span></span>' +
        (s.dnd ? '<i class="g-dndmk" aria-label="免打擾">' + ico(I.mute) + '</i>' : g.unread ? '<i class="g-badge">' + g.unread + '</i>' : '') + '<span class="sr">' + ai + ' 位 AI 成員</span></button>';
    }).join('') + '</div>';
    return h + '</main>';
  }

  // ---------- 建立（四步） ----------
  var cd = null;
  const startLabel=key=>WarmthI18n.t('group.new.'+key);
  const firstSpeaker=d=>d.mode==='turns'||!d.members.includes(d.first)?d.members[0]:d.first;
  function startChoice(d){
    if(d.mode==='mention'||S.mock)return '<p class="g-note">'+esc(startLabel(d.mode==='mention'?'mention':'demo'))+'</p>';
    let content=sw('c-greet',startLabel('title'),startLabel('cost'),d.greet);
    if(d.greet){
      const who=firstSpeaker(d);
      content+='<label class="g-fld g-first"><span>'+esc(startLabel('first'))+'</span>'+
        '<select data-in="c-first"'+(d.mode==='turns'?' disabled':'')+'>'+
        d.members.map((id,i)=>'<option value="'+esc(id)+'"'+(id===who?' selected':'')+'>'+
          (i+1)+' · '+esc(realName(id))+'</option>').join('')+'</select></label>';
    }
    return content;
  }
  function editTies(draft){
    const c=draft?cd:S.conv;
    if(!c)return;
    const active=()=>draft?cd===c&&S.view==='create':S.view==='info'&&S.conv?.id===c.id&&W.isCurrentProfile();
    const label=startLabel;
    const rows=(draft?c.roomTies:st(c).roomTies)||[];
    const people=c.members;
    const name=id=>id==='user'?label('ownerName'):(people.indexOf(id)+1)+' · '+realName(id);
    const options=(list,value)=>list.map(id=>'<option value="'+esc(id)+'"'+(id===value?' selected':'')+'>'+esc(name(id))+'</option>').join('');
    const head=sheetHead(label('ties'))+'<div class="g-sbody"><p class="g-note">'+esc(label('local'))+'</p>';
    const buttons=rows.map((v,i)=>'<button type="button" class="g-irow" data-sx="tie" data-index="'+i+'">'+
      '<span class="t"><b>'+esc(name(v.from))+' → '+esc(name(v.to))+'</b><small>'+esc([v.relation,v.address].filter(Boolean).join(' · '))+
      '</small></span>'+ico(I.chev)+'</button>').join('');
    const fresh=people.filter(id=>S.byId[id]?.available);
    const pair=fresh.flatMap(from=>['user',...fresh].filter(to=>to!==from).map(to=>({from,to})))
      .find(p=>!rows.some(v=>v.from===p.from&&v.to===p.to));
    const add=pair?'<button type="button" class="g-btn p g-wide" data-sx="tie-new">'+esc(label('add'))+'</button>':'';
    sheet(head+buttons+add+(!pair&&!buttons?esc(label('empty')):'')+'</div>',label('ties'),(key,button)=>{
      if(!active())return;
      if(key==='tie-new')edit(-1);
      if(key==='tie')edit(Number(button.dataset.index));
    },'g-ties');
    function edit(index){
      const old=rows[index],selected=old||pair;
      const field=(key,inner)=>'<label class="g-fld g-first"><span>'+esc(label(key))+'</span>'+inner+'</label>';
      const who=(key,values,id)=>field(key,'<select data-in="tie-'+key+'"'+(old?' disabled':'')+'>'+options(values,id)+'</select>');
      const form=head+
        who('person',old?[old.from]:fresh,selected.from)+who('who',old?[old.to]:['user',...fresh],selected.to)+
        field('about','<input data-in="tie-about" maxlength="160" placeholder="'+esc(label('example'))+'" value="'+esc(old?.relation)+'">')+
        field('nickname','<input data-in="tie-nickname" maxlength="24" value="'+esc(old?.address)+'">')+
        '<p class="g-note" role="status"></p>'+
        '<button type="button" class="g-btn p g-wide" data-sx="tie-save">'+esc(label(draft?'apply':'save'))+'</button>'+
        (old?'<button type="button" class="g-btn bad g-wide" data-sx="tie-remove">'+esc(label('remove'))+'</button>':'')+'</div>';
      let busy=false;
      const box=sheet(form,label('ties'),async key=>{
        if(busy||!active()||!['tie-save','tie-remove'].includes(key))return;
        const value=k=>$('[data-in="tie-'+k+'"]',box).value.trim();
        const node=$('.g-scard',box),report=text=>{$('[role="status"]',node).textContent=text;};
        const updated=rows.slice();
        if(key==='tie-remove'&&old)updated.splice(index,1);
        else{
          const from=value('person'),to=value('who'),relation=value('about'),address=value('nickname');
          if(from===to||rows.some((r,i)=>i!==index&&r.from===from&&r.to===to))return report(label('conflict'));
          if(!relation&&!address)return report(label('missing'));
          updated[old?index:updated.length]={from,to,relation,address};
        }
        if(draft){c.roomTies=updated;closeSheet();rerenderKeep();return;}
        busy=true;
        node.inert=true;node.setAttribute('aria-busy','true');report(label('saving'));
        try{
          await saveSettings({roomTies:updated},{ifTies:rows},c);
          if(!active())return;
          if(node.isConnected)closeSheet();
          rerenderKeep();toast(label('saved'));
        }catch(error){
          if(active()&&node.isConnected){
            report(error.status>=400&&error.status<500&&error.data?.error?error.message:label('keep'));
            if(error.status===409)loadAll().catch(()=>{});
          }
        }finally{
          busy=false;node.inert=false;node.removeAttribute('aria-busy');
        }
      },'g-ties');
    }
  }
  function newDraft() { return { owner:W.draftOwner(),roomTies:[],greet:false,first:null,step: 1, q: '', members: [], type: 'private', title: '', intro: '', theme: 'mist', tags: [], privacy: 'private', avatar: 'mosaic', emoji: '🌙', image: '', mode: 'natural', shared: true, act: false, actTime: '20:30', rules: '', world: '' }; }
  function stepper(n) { return '<div class="g-steps" aria-label="第 ' + n + ' 步，共 4 步">' + [1, 2, 3, 4].map(function (i) { return '<i class="' + (i < n ? 'done' : i === n ? 'on' : '') + '"></i>'; }).join('') + '<span>0' + n + ' / 04</span></div>'; }
  function draftGroup() { return { id: 'draft', members: cd.members, settings: { theme: cd.theme, themeOwn: cd.themeOwn, avatar: cd.avatar === 'emoji' ? { emoji: cd.emoji } : cd.avatar === 'image' && cd.image ? { image: cd.image } : null } }; }
  function createHtml() {
    var d = cd, h = '';
    if (d.step === 1) {
      h += bar('發起群聊', backBtn('取消', 'cancel-new'), '<button type="button" class="g-pill g-next" data-g="c-next"' + (d.members.length < 2 ? ' disabled' : '') + '>下一步（' + d.members.length + '）</button>');
      h += '<main class="g-scroll">' + stepper(1);
      h += '<label class="g-search">' + ico(I.search) + '<input type="search" data-in="cq" placeholder="搜尋角色名字" value="' + esc(d.q) + '"></label>';
      h += '<div class="g-chosen" aria-label="已選成員">' + (d.members.length ? d.members.map(function (id) { var c = S.byId[id]; return '<button type="button" class="g-chosen-i" data-g="c-pick" data-id="' + esc(id) + '" aria-label="移除 ' + esc(c ? c.name : '') + '">' + av(c, 52) + '<b>' + esc(c ? c.name : '') + '</b><i>' + ico(I.x) + '</i></button>'; }).join('') : '<p class="g-hint">至少選 2 位角色，最多 12 位</p>') + '</div>';
      var list = S.chars.filter(function (c) { return !d.q || c.name.indexOf(d.q) >= 0; });
      h += '<div class="g-secrow"><b>角色</b><button type="button" data-g="c-all">' + (d.members.length === Math.min(12, S.chars.length) && S.chars.length ? '取消全選' : '全選') + '</button></div>';
      h += '<div class="g-card g-plist">' + (list.length ? list.map(function (c) {
        var on = d.members.indexOf(c.id) >= 0, sub = (c.data && (c.data.occupation || c.data.relation)) || '';
        return '<button type="button" class="g-prow" data-g="c-pick" data-id="' + esc(c.id) + '" aria-pressed="' + on + '"><i class="ck" aria-hidden="true">' + ico('M5 12.5l4.5 4.5L19 7.5') + '</i>' + av(c, 44) + '<span><b>' + esc(c.name) + '</b><small>' + esc(String(sub).slice(0, 24) || 'AI 角色') + '</small></span></button>';
      }).join('') : '<p class="g-empty">' + (d.q?'找不到「' + esc(d.q) + '」':esc(startLabel('empty'))) + '</p>') + '</div>';
      h += '<p class="g-note">'+esc(startLabel('blocked'))+' '+esc(startLabel('quiet'))+'</p>';
      h += '</main><footer class="g-cfoot"><button type="button" class="g-btn" data-g="c-quick"' + (d.members.length < 2 ? ' disabled' : '') + '>直接開始聊天</button><button type="button" class="g-btn p" data-g="c-next"' + (d.members.length < 2 ? ' disabled' : '') + '>設定群組</button></footer>';
    } else if (d.step === 2) {
      h += bar('群聊類型', backBtn('上一步', 'c-prev'), '<button type="button" class="g-pill g-next" data-g="c-next">下一步</button>');
      h += '<main class="g-scroll">' + stepper(2) + '<div class="g-types">' + TYPES.map(function (t) {
        return '<button type="button" class="g-type" data-g="c-type" data-v="' + t.id + '" aria-pressed="' + (d.type === t.id) + '"><span class="tic">' + ico(t.ic) + '</span><b>' + esc(t.zh) + '</b><em>' + esc(t.en) + '</em><small>' + esc(t.d) + '</small></button>';
      }).join('') + '</div></main>';
    } else if (d.step === 3) {
      h += bar('群組資料', backBtn('上一步', 'c-prev'), '<button type="button" class="g-pill g-next" data-g="c-next">下一步</button>');
      var t = theme(draftGroup());
      h += '<main class="g-scroll">' + stepper(3);
      h += '<div class="g-cover" style="--ga:' + t.a + ';--gb:' + t.b + '"><div class="g-cover-in">' + gIcon(draftGroup(), 76) + '<span>' + esc(d.title || '群組封面') + '</span></div></div>';
      h += '<div class="g-card g-form">';
      h += '<div class="g-sec">群頭像</div><div class="g-seg3" data-wk-capsule="g-av">' + [['mosaic', '成員拼圖'], ['emoji', '圖示'], ['image', '上傳圖片']].map(function (x) { return '<button type="button" data-g="c-av" data-v="' + x[0] + '" aria-pressed="' + (d.avatar === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>';
      if (d.avatar === 'emoji') h += '<div class="g-emos">' + EMO.map(function (e) { return '<button type="button" data-g="c-emo" data-v="' + e + '" aria-pressed="' + (d.emoji === e) + '">' + e + '</button>'; }).join('') + '</div>';
      if (d.avatar === 'image') h += '<label class="g-upl"><input type="file" accept="image/*" data-in="c-file" hidden><span>' + (d.image ? '換一張圖片' : '選擇圖片（5MB 以內）') + '</span></label>';
      h += '<label class="g-fld"><span>群聊名稱</span><input type="text" maxlength="24" data-in="c-title" value="' + esc(d.title) + '" placeholder="例如：放學後的秘密基地"></label>';
      h += '<label class="g-fld"><span>群組簡介</span><textarea rows="2" maxlength="160" data-in="c-intro" placeholder="例如：分享日常、音樂和一些有趣的事情。">' + esc(d.intro) + '</textarea></label>';
      h += '<button type="button" class="g-irow" data-g="c-ties"><span class="t"><b>'+esc(startLabel('ties'))+' · '+d.roomTies.length+'</b></span>'+ico(I.chev)+'</button>';
      h += '<div class="g-sec">' + (LK ? esc(LK.t('look')) : '群聊主題色') + '</div>' + lookPick(d.themeOwn === true, d.theme, 'c-theme');
      var ty = TYPES.filter(function (x) { return x.id === d.type; })[0] || TYPES[0];
      h += '<div class="g-sec">群標籤</div><div class="g-chips">' + ty.tags.concat(d.tags.filter(function (x) { return ty.tags.indexOf(x) < 0; })).map(function (x) { return '<button type="button" class="g-chip" data-g="c-tag" data-v="' + esc(x) + '" aria-pressed="' + (d.tags.indexOf(x) >= 0) + '">#' + esc(x) + '</button>'; }).join('') + '<input class="g-taginp" data-in="c-tagnew" maxlength="8" placeholder="＋自訂（Enter）"></div>';
      h += '<div class="g-sec">群組隱私</div><div class="g-radios">' + PRIVACY.map(function (x) { return '<button type="button" class="g-radio" data-g="c-priv" data-v="' + x[0] + '" aria-pressed="' + (d.privacy === x[0]) + '"><i></i><b>' + x[1] + '</b><small>' + x[2] + '</small></button>'; }).join('') + '</div>';
      h += '<p class="g-note">'+esc(startLabel('setting'))+'</p></div></main>';
    } else {
      h += bar('AI 互動規則', backBtn('上一步', 'c-prev'));
      h += '<main class="g-scroll">' + stepper(4) + '<div class="g-card g-form">';
      h += '<div class="g-sec">AI 成員發言模式</div><div class="g-radios">' + MODES.map(function (x) { return '<button type="button" class="g-radio" data-g="c-mode" data-v="' + x.id + '" aria-pressed="' + (d.mode === x.id) + '"><i></i><b>' + x.zh + '</b><small>' + x.d + '</small></button>'; }).join('') + '</div>';
      if (d.type === 'story' || d.mode === 'story') h += '<label class="g-fld"><span>世界觀與場景<em>劇情群聊用，AI 會照這個設定演出</em></span><textarea rows="3" maxlength="600" data-in="c-world" placeholder="例如：海底城市的燈塔學院，夜裡會有奇怪的潮聲…">' + esc(d.world) + '</textarea></label>';
      h += '<label class="g-fld"><span>群規<em>選填，所有成員都會遵守</em></span><textarea rows="2" maxlength="300" data-in="c-rules" placeholder="例如：不要劇透、深夜小聲一點">' + esc(d.rules) + '</textarea></label>';
      h += '<div class="g-sws">' + startChoice(d) + sw('c-shared', '啟用群組共享記憶', '群組有自己的共同歷史、群內用語與共識，和角色的個人記憶分開', d.shared) +
        sw('c-act', '啟用定時群組活動', '每天到了設定時間，打開群聊時大家會一起開啟一個話題', d.act) + '</div>';
      if (d.act) h += '<label class="g-fld"><span>活動時間</span><input type="time" data-in="c-acttime" value="' + esc(d.actTime) + '"></label>';
      if(d.act)h += '<p class="g-note">'+esc(startLabel('next'))+'</p>';
      h += '<button type="button" class="g-btn p g-wide" data-g="c-create">建立群聊（' + (d.members.length + 1) + ' 人）</button></div></main>';
    }
    return h;
  }
  function sw(act, title, sub, on) { return '<button type="button" class="g-sw" data-g="' + act + '" role="switch" aria-checked="' + !!on + '"><span><b>' + esc(title) + '</b><small>' + esc(sub) + '</small></span><i aria-hidden="true"></i></button>'; }
  function readDraft() {
    if (!cd) return;
    var m = { 'c-title': 'title', 'c-intro': 'intro', 'c-world': 'world', 'c-rules': 'rules', 'c-acttime': 'actTime', 'c-first': 'first', cq: 'q' };
    Object.keys(m).forEach(function (k) { var el = $('[data-in="' + k + '"]'); if (el) cd[m[k]] = el.value; });
  }
  function rerenderKeep() { var sc = $('.g-scroll'), y = sc ? sc.scrollTop : 0; render(); var sc2 = $('.g-scroll'); if (sc2) sc2.scrollTop = y; }
  function create(quick) {
    var d = cd;
    if (!d || d.busy) return;
    if (d.members.length < 2) { toast('至少要選 2 位角色'); return; }
    const current=()=>cd===d&&S.view==='create'&&W.isCurrentProfile()&&W.draftOwner()===d.owner;
    if(!current()){toast(startLabel('owner'));return;}
    const title=d.title.trim()||(quick?d.members.slice(0,3).map(realName).join('、').slice(0,254)+(d.members.length>3?'…':''):'新群組');
    const setup=quick?{theme:d.theme,...(d.themeOwn?{themeOwn:true}:{})}:{
      type:d.type,intro:d.intro.trim(),tags:d.tags.slice(0,8),theme:d.theme,...(d.themeOwn?{themeOwn:true}:{}),privacy:d.privacy,roomTies:d.roomTies,
      speakMode:d.mode,sharedMemory:d.shared,rules:d.rules.trim(),
      avatar:d.avatar==='emoji'?{emoji:d.emoji}:d.avatar==='image'&&d.image?{image:d.image}:null,
      world:d.type==='story'||d.mode==='story'?d.world.trim():'',
      activity:d.act?{enabled:true,time:d.actTime||'20:30'}:{enabled:false}
    };
    const opening=quick||!d.greet||S.mock||d.mode==='mention'?'':firstSpeaker(d);
    const expected=d.members.map(id=>[S.byId[id].name,S.byId[id].createdAt]);
    const body={title,members:d.members.slice(),expected,owner:d.owner,setup,opening};
    const signature=JSON.stringify(body);
    if(d.last?.signature!==signature){
      const bytes=crypto.getRandomValues(new Uint8Array(16));
      d.last={signature,id:'group_'+Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('')};
    }
    body.operationId=d.last.id;
    d.busy=true;
    const screen=$('#gview'),button=$(quick?'[data-g="c-quick"]':'[data-g="c-create"]');
    const before=button?.textContent;
    screen.setAttribute('aria-busy','true');
    screen.inert=true;
    if(button){button.disabled=true;button.textContent=startLabel('busy');}
    api('/api/core/groups/create',{body}).then(function(conv){
      if(!current())return;
      if(!conv?.id||conv.type!=='group'||!Array.isArray(conv.members))throw Error('missing receipt');
      // Opening the committed room cannot depend on a second settings
      // write or reloading every character, provider and conversation.
      S.groups=[conv,...S.groups.filter(row=>row.id!==conv.id)];
      cd=null;
      openGroup(conv.id);
      if(conv.duplicate)toast(startLabel('existing'));
    }).catch(function(e){
      if(!current())return;
      toast(e.status>=400&&e.status<500&&e.data?.error?e.message:startLabel('fail'));
    }).finally(function(){
      d.busy=false;
      screen.inert=false;
      screen.removeAttribute('aria-busy');
      if(button?.isConnected){button.disabled=false;button.textContent=before;}
    });
  }
  function uploadImage(file) {
    if (!file) return Promise.reject(new Error('沒有選檔案'));
    if (file.size > 5 * 1024 * 1024) return Promise.reject(new Error('請選 5MB 以內的圖片'));
    var fd = new FormData(); fd.append('file', file);
    var host = W.host, f = host && host.fetch ? host.fetch.bind(host) : window.fetch.bind(window);
    return f('/api/upload', { method: 'POST', body: fd }).then(function (r) { return r.json().then(function (j) { if (!r.ok || !j.url) throw new Error(j.error || '上傳沒有成功'); return j.url; }); });
  }

  // ---------- 聊天室 ----------
  function dayLabel(ts) { return WarmthI18n.chatDate(ts, 'day'); }
  function hm(ts) { return WarmthI18n.chatDate(ts, 'time'); }
  var NLTAG = { ko: 'ko', ja: 'ja', en: 'en', yue: 'yue', fr: 'fr', es: 'es' };
  function nlTag(c) { var v = c && c.data && c.data.nativeLang, k = v && (typeof v === 'string' ? v : v.code); return NLTAG[k] || ''; }
  function subsHidden(id) { try { var o = JSON.parse(localStorage.getItem('warmth.subs.hide') || '{}'); return !!(o && o[id]); } catch (e) { return false; } }
  // 兩則是不是同一個人接著說的（同一天、五分鐘內、中間沒有系統訊息）
  function joined(a, b) {
    var plain = function (x) { return x && x.kind !== 'system' && x.sender !== 'system' && !(x.meta && x.meta.recalled); };
    return plain(a) && plain(b) && a.sender === b.sender && b.createdAt - a.createdAt < 300000 && new Date(a.createdAt).toDateString() === new Date(b.createdAt).toDateString() && (b.meta && b.meta.gcall || '') === (a.meta && a.meta.gcall || '');
  }
  function msgHtml(m, prev, next) {
    var g = S.conv, s = st(g), meta = m.meta || {}, gk = follows(g), sys = gk ? 'g-sys cr-sys' : 'g-sys';
    var head = '';
    if (!prev || new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString()) head = '<div class="' + (gk ? 'cr-div' : 'g-day') + '"><span>' + esc(dayLabel(m.createdAt)) + ' ' + hm(m.createdAt) + '</span></div>';
    if (m.kind === 'system' || m.sender === 'system') {
      // AI 回覆沒送出：錯誤卡（chat-err.js）—— 原因、怎麼辦、詳細、重試／去設定
      var xe = window.YWChatErr ? YWChatErr.of(m) : null;
      if (xe) return head + '<div class="g-errw">' + YWChatErr.html(xe, { id: m.id, replyPending: m.meta?.groupRetry?.needsCode, retry: errCanRetry(m), busy: !!ERR.busy[m.id], open: !!ERR.open[m.id] }) + '</div>';
      if (meta.groupCall && window.YWGroupCall) return head + YWGroupCall.card(m, g.id);   // 群通話結束的卡（group-call-card.js）
      return head + '<div class="' + sys + '"><span>' + esc(m.content) + '</span></div>';
    }
    if (meta.gcall && (!prev || !prev.meta || prev.meta.gcall !== meta.gcall)) head += '<div class="' + sys + '"><span>群通話中</span></div>';
    var mine = m.sender === 'user';
    if (meta.recalled) return head + '<div class="' + sys + '"><span>' + esc(mine ? '你' : nameOf(m.sender)) + '撤回了一則訊息</span></div>';
    var c = S.byId[m.sender], same = !head && prev && prev.sender === m.sender && prev.kind !== 'system' && !(prev.meta && prev.meta.recalled) && m.createdAt - prev.createdAt < 300000;
    var body, gpa = m.kind === 'action' && meta.action && meta.action.type === 'gpacket' ? meta.action : null;
    if (gpa) body = gpHtml(gpa);
    else if (fwdOf(m)) body = fwdHtml(m);
    else if (m.kind === 'image') { var u = /^\/uploads\//.test(String(m.content).trim()) ? String(m.content).trim() : (meta.url || meta.image || ''); body = u ? '<img class="g-img" src="' + esc(u) + '" alt="圖片" loading="lazy">' + (meta.caption ? '<span class="g-cap">' + esc(meta.caption) + '</span>' : '') : '［圖片］'; }
    else if (m.kind === 'sticker' && meta.sticker && meta.sticker.url) body = '<img class="g-stk" src="' + esc(meta.sticker.url) + '" alt="' + esc(meta.sticker.name || '表情') + '">';
    else if (m.kind === 'voice') body = '<span class="g-voice">' + ico('M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2') + esc(meta.transcript || m.content) + '</span>';
    else if (Array.isArray(meta.files) && meta.files.length && window.YWDocSend) body = filesHtml(m, meta);
    else body = esc(m.content).replace(/@([^\s@，。！？,.!?]{1,12})/g, '<span class="g-at">@$1</span>').replace(/^［轉發自「([^」]+)」］/, '<span class="g-fw">轉發自「$1」</span>');
    // 只說原文的成員：原文標上語言（字形、斷行），泡泡裡第二行是中文字幕（跟私聊一樣；私聊長按「只看原文」的開關這裡也照用）
    var nlc = !mine && (m.kind === 'text' || m.kind === 'voice') ? nlTag(c) : '';
    if (nlc) body = '<span class="xs-orig" lang="' + nlc + '">' + body + '</span>';
    if (nlc && typeof meta.sub === 'string' && meta.sub && !subsHidden(m.sender)) body += '<span class="xs-sub g-sub" lang="zh-Hant-TW">' + esc(meta.sub) + '</span>';
    if (meta.partial) body += '<span class="g-sub">回覆未完成</span>';
    var q = meta.quote && meta.quote.text ? '<span class="g-q">' + esc(meta.quote.text) + '</span>' : '';
    var reacts = meta.reactions ? Object.keys(meta.reactions).map(function (k) { return meta.reactions[k]; }).filter(Boolean) : [];
    var foot = (reacts.length || meta.edited) ? '<span class="g-mfoot">' + esc(reacts.join(' ')) + (meta.edited ? (reacts.length ? ' · ' : '') + '已編輯' : '') + '</span>' : '';
    var title = (s.titles || {})[m.sender], role = (s.roles || {})[m.sender] === 'admin';
    if (gk) {
      var mid = 'data-mid="' + esc(m.id) + '"', media = !!gpa || (m.kind === 'image' && /^<img/.test(body)) || /^<img class="g-stk/.test(body), last = !joined(m, next);
      return head + LK.row({ mine: mine, who: m.sender, first: !joined(prev, m), last: last, media: media, time: hm(m.createdAt), edited: !!meta.edited, body: body, cls: 'g-msg' + (mine ? ' me' : ''), attr: mid,
        bubCls: 'g-bub', bubAttr: 'tabindex="0" aria-haspopup="menu" ' + mid, name: mine ? '' : senderLabel(m.sender), nameCls: 'g-name', tags: (role ? '<i class="g-role">管理員</i>' : '') + (title ? '<i class="g-title-b">' + esc(title) + '</i>' : ''),
        quote: meta.quote && meta.quote.text ? { who: quoteWho(meta.quote), text: meta.quote.text } : null, foot: reacts.length ? '<span class="gk-react">' + esc(reacts.join(' ')) + '</span>' : '',
        av: mine ? '' : LK.avatar({ tag: 'button', img: c && c.avatar, name: c && c.name, cls: 'g-avbtn', attr: ' type="button" data-g="who" data-id="' + esc(m.sender) + '" aria-label="' + esc(senderLabel(m.sender)) + ' 的資料"' + (last || !joined(prev, m) ? '' : ' tabindex="-1"') }) });
    }
    if (mine) return head + '<div class="g-msg me' + (same ? ' cont' : '') + '" data-mid="' + esc(m.id) + '"><div class="g-col"><div class="g-bub" tabindex="0" aria-haspopup="menu" data-mid="' + esc(m.id) + '">' + q + body + '</div>' + foot + '</div></div>';
    var col = NAMEC[Math.max(0, g.members.indexOf(m.sender)) % NAMEC.length];
    return head + '<div class="g-msg' + (same ? ' cont' : '') + '" style="--nc:' + col + '" data-mid="' + esc(m.id) + '">' + (same ? '<span class="g-avsp"></span>' : '<button type="button" class="g-avbtn" data-g="who" data-id="' + esc(m.sender) + '" aria-label="' + esc(senderLabel(m.sender)) + ' 的資料">' + av(c, 36) + '</button>') +
      '<div class="g-col">' + (same ? '' : '<span class="g-nameline"><b class="g-name">' + esc(senderLabel(m.sender)) + '</b>' + (role ? '<i class="g-role">管理員</i>' : '') + (title ? '<i class="g-title-b">' + esc(title) + '</i>' : '') + '</span>') + '<div class="g-bub" tabindex="0" aria-haspopup="menu" data-mid="' + esc(m.id) + '">' + q + body + '</div>' + foot + '</div></div>';
  }
  function quoteWho(q) {   // 引用的是誰說的：新訊息有 id，舊的只有文字
    var o = q.id && msgById(q.id), s = o ? o.sender : q.sender;
    return s === 'user' ? nameOf('user') : s && S.byId[s] ? nameOf(s) : '';
  }
  // ---------- 檔案（chat-files.js）：泡泡裡的檔案卡、送出、點開 ----------
  function filesHtml(m, meta) {
    var D = window.YWDocSend, L = meta.files;
    return L.map(function (f, i) { return '<button type="button" class="xf-gcard" data-g="gfile" data-id="' + esc(m.id) + '" data-i="' + i + '" aria-label="' + esc('打開文件 ' + f.name) + '"><span class="xf-b xf-t-' + D.tone(f) + '" aria-hidden="true">' + esc(D.badge(f)) + '</span><span class="xf-tx"><b>' + esc(f.name) + '</b><small>' + esc(meta.fdHead ? '只帶開頭' : D.meta(f)) + '</small></span></button>'; }).join('') +
      (meta.caption ? '<span class="xf-gcap">' + esc(meta.caption) + '</span>' : '');
  }
  function docHost() { return { attr: 'data-sx', row: 'g-row2', btn: 'g-btn', go: 'g-btn p', ta: 'g-ta', wrap: 'g-sbody', who: '大家', toast: toast, open: function (html, name, on) { $('#gtoast').classList.remove('on'); return sheet(html, name, on); }, close: closeSheet, head: sheetHead }; }
  function openFiles(m) {
    if (!m || !window.YWDocSend) return;
    var url = '/api/messages/' + encodeURIComponent(m.id) + '/files', own = m.packed;
    window.YWDocSend.view(docHost(), { copy: copy, load: function () { return own ? Promise.resolve({ head: false, files: own }) : api(url); }, setHead: own ? null : function (on) { return api(url, { method: 'PUT', body: { head: on } }); } });
  }
  // 貼上的文字超過一則 4,000 字：改用文件傳，不默默截掉後面（私聊的做法在 chat-files.js）
  document.addEventListener('paste', function (e) {
    var ta = e.target, D = window.YWDocSend; if (!ta || ta.id !== 'gdraft' || !D || !S.conv || !e.clipboardData || e.defaultPrevented || (e.clipboardData.files || []).length) return;
    var t = (e.clipboardData.getData('text/plain') || '').replace(/\r\n?/g, '\n'), keep = ta.value.length - Math.abs((ta.selectionEnd || 0) - (ta.selectionStart || 0));
    if (keep + t.length <= 4000) return;
    e.preventDefault();
    var gid = S.conv.id, h = docHost();
    D.compose(h, { to: S.conv.title || '群組', ready: [{ name: '貼上的文字.txt', kind: 'txt', size: new Blob([t]).size, total: t.length, text: t }], send: function (packed, cap) {
      if (!S.conv || S.conv.id !== gid) { closeSheet(); toast('群組已切換，文件沒有送出'); return; }
      return sendFiles(packed, cap);
    } });
    toast('這段有 ' + t.length.toLocaleString('en-US') + ' 字，一則最多 4,000 字，改用文件傳');
  });
  function sendFiles(packed, cap) {
    var id = S.conv && S.conv.id, owner = W.draftOwner();
    if (!id) return Promise.reject(new Error('群組已經關閉'));
    var op = window.crypto && crypto.randomUUID ? crypto.randomUUID() : 'gf' + Date.now().toString(36) + Math.random().toString(36).slice(2, 14);
    var local = { id: 'local_' + op, sender: 'user', kind: 'text', content: '［文件］' + packed.map(function (f) { return '《' + f.name + '》'; }).join('') + (cap ? '\n' + cap : ''), createdAt: Date.now(), local: true, operationId: op, packed: packed,
      meta: { caption: cap, files: packed.map(function (f) { return { name: f.name, kind: f.kind, size: f.size, chars: f.text.length, total: f.total }; }) } };
    S.msgs.push(local); appendLine(local); scrollEnd();
    return api('/api/conversations/' + encodeURIComponent(id) + '/messages', { body: { text: cap, files: packed, operationId: op } }).then(function (msg) {
      if (!active(id) || owner !== W.draftOwner()) return;
      acknowledge(local,msg);
    }, function (e) {
      var i = S.msgs.indexOf(local); if (i >= 0) { S.msgs.splice(i, 1); if (active(id)) repaintMsgs(); }
      if (owner === W.draftOwner() && acknowledged(id,op)) return;
      throw e;
    });
  }
  // ---------- 轉發來的聊天記錄：一張卡，點開看全部（私聊那邊是 chat-more.js） ----------
  function fwdOf(m) { var f = m && m.meta && !m.meta.edited && m.meta.fwd; return f && Array.isArray(f.items) && f.items.length ? f : null; }
  function fwdPart(f) { return Array.isArray(f.part) && f.part[1] > 1 ? '第 ' + (+f.part[0]) + '／' + (+f.part[1]) + ' 張 · ' : ''; }
  function fwdWho(f, x) { return String(x.n || (x.s === 'me' ? f.a : f.b) || ''); }
  function fwdHtml(m) {
    var f = fwdOf(m), t = f.a + ' 與 ' + f.b + ' 的聊天記錄', n = f.items.length;
    return '<button type="button" class="g-fwc" data-g="fwd-open" data-id="' + esc(m.id) + '" aria-label="' + esc(t) + '，' + esc(fwdPart(f)) + '共 ' + n + ' 則，點一下看全部"><b>' + esc(t) + '</b>' +
      f.items.slice(0, 2).map(function (x) { return '<span>' + esc(fwdWho(f, x) + '：' + String(x.t || '').slice(0, 40)) + '</span>'; }).join('') + '<small>' + esc(fwdPart(f)) + '共 ' + n + ' 則 · 點開看全部</small></button>';
  }
  function openFwd(m) {
    var f = fwdOf(m), last = ''; if (!f) return;
    sheet(sheetHead('聊天記錄', f.a + ' 與 ' + f.b + ' · ' + fwdPart(f) + '共 ' + f.items.length + ' 則') + '<div class="g-sbody"><ol class="g-fwl">' + f.items.map(function (x) {
      var d = x.at ? new Date(+x.at) : null, day = d ? d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate() : '', head = day && day !== last ? '<li class="d"><span>' + day + '</span></li>' : '';
      if (day) last = day;
      return head + '<li class="' + (x.s === 'me' ? 'me' : '') + '"><b>' + esc(fwdWho(f, x)) + (d ? '<time>' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + '</time>' : '') + '</b><p>' + esc(x.t) + '</p></li>';
    }).join('') + '</ol></div>', '聊天記錄', function () {});
  }
  // ---------- 群紅包（WARMTH PAY）：從你的錢包發，群裡的角色陸續領；沒人領的 24 小時後退回 ----------
  var GPMODE = { random: '拼手氣', equal: '平均', target: '指定成員' };
  var GPCOV = [['red', '經典紅'], ['koi', '錦鯉・動態'], ['lantern', '燈籠・動態'], ['star', '流星・動態'], ['sakura', '櫻吹雪・動態'], ['gold', '鎏金'], ['night', '月夜']];
  var GP = { mode: 'random', total: '', count: '', note: '', cover: 'red', targets: [], bal: null };
  var RPI = 'M5 4h14v16H5zM5 9.5c4 2.6 10 2.6 14 0M12 12.5a1.8 1.8 0 1 0 0 .01';
  function gpHtml(a) {
    var st = a.status === 'done' ? '已領完' : a.status === 'expired' ? '已過期' + (a.left ? '，退回 ' + a.left + ' 元' : '') : (a.claimed || 0) + '／' + a.count + ' 已領取';
    return '<button type="button" class="g-gp cv-' + esc(/^[a-z0-9_]{1,16}$/.test(a.cover || '') ? a.cover : 'red') + (a.status === 'open' ? '' : ' done') + '" data-g="gp" data-id="' + esc(a.packetId) + '" aria-label="群紅包，' + esc(GPMODE[a.mode] || '') + '，' + esc(st) + '"><span class="g-gp-top"><span class="g-gp-ic">' + ico(RPI) + '</span><span class="g-gp-tx"><b>' + esc(a.note || '恭喜發財，大吉大利') + '</b><small>' + esc(GPMODE[a.mode] || '') + (a.mode === 'target' && a.targets && a.targets.length ? '・' + esc(a.targets.join('、')) : '') + '</small></span></span><span class="g-gp-foot"><span>' + esc(st) + '</span><span>群紅包・' + esc(a.total) + ' 元</span></span></button>';
  }
  function gpRead() {
    var root = $('#gsheet'); if (!root) return;
    var t = root.querySelector('[data-in="gp-total"]'), c = root.querySelector('[data-in="gp-count"]'), n = root.querySelector('[data-in="gp-note"]');
    if (t) GP.total = t.value; if (c) GP.count = c.value; if (n) GP.note = n.value;
  }
  function gpSheet() {
    var g = S.conv; if (!g) return;
    var elig = g.members.filter(function (id) { return !!S.byId[id]; });
    function draw() {
      var tg = GP.mode === 'target';
      var html = sheetHead('群紅包', '從你的餘溫錢包扣' + (GP.bal != null ? '・餘額 ¥' + GP.bal : '') + '，24 小時沒人領的會退回') + '<div class="g-sbody">' +
        '<div class="g-seg3" role="group" aria-label="紅包方式">' + Object.keys(GPMODE).map(function (k) { return '<button type="button" data-sx="mode" data-v="' + k + '" aria-pressed="' + (GP.mode === k) + '">' + GPMODE[k] + '</button>'; }).join('') + '</div>' +
        '<p class="g-hint">' + (GP.mode === 'random' ? '總金額隨機分給大家，有人手氣最佳。' : GP.mode === 'equal' ? '每個人領到差不多的金額。' : '只有你選的成員領得到，平分總金額。') + '</p>' +
        (tg ? '<div class="g-fld"><span>給誰</span><div class="g-chips">' + elig.map(function (id) { return '<button type="button" class="g-chip" data-sx="who" data-v="' + esc(id) + '" aria-pressed="' + (GP.targets.indexOf(id) >= 0) + '">' + esc(nameOf(id)) + '</button>'; }).join('') + '</div></div>' : '') +
        '<label class="g-fld"><span>總金額（元）</span><input type="number" inputmode="decimal" min="0.01" step="0.01" data-in="gp-total" value="' + esc(GP.total) + '" placeholder="例如 66.66"></label>' +
        (tg ? '' : '<label class="g-fld"><span>份數<em>最多 20 份，沒人領的份數會退回</em></span><input type="number" inputmode="numeric" min="1" max="20" data-in="gp-count" value="' + esc(GP.count) + '" placeholder="' + elig.length + '"></label>') +
        '<label class="g-fld"><span>祝福語</span><input type="text" maxlength="40" data-in="gp-note" value="' + esc(GP.note) + '" placeholder="恭喜發財，大吉大利"></label>' +
        '<div class="g-fld"><span>封面</span><div class="g-gpcov">' + GPCOV.map(function (c) { return '<button type="button" class="cv-' + c[0] + '" data-sx="cover" data-v="' + c[0] + '" aria-pressed="' + (GP.cover === c[0]) + '" aria-label="' + esc(c[1]) + '"><i></i><b>' + esc(c[1]) + '</b></button>'; }).join('') + '</div></div>' +
        '<div class="g-row2"><button type="button" class="g-btn" data-sx="close">取消</button><button type="button" class="g-btn p" data-sx="send">塞進紅包</button></div></div>';
      sheet(html, '群紅包', function (k, b) {
        gpRead();
        if (k === 'mode') { GP.mode = b.getAttribute('data-v'); draw(); }
        else if (k === 'who') { var id = b.getAttribute('data-v'), i = GP.targets.indexOf(id); if (i >= 0) GP.targets.splice(i, 1); else GP.targets.push(id); draw(); }
        else if (k === 'cover') { GP.cover = b.getAttribute('data-v'); draw(); }
        else if (k === 'send') {
          var total = +GP.total; if (!(total > 0)) { toast('先填總金額'); return; }
          if (tg && !GP.targets.length) { toast('先選一位要領紅包的成員'); return; }
          b.disabled = true;
          api('/api/pay/group-packet', { body: { convId: g.id, mode: GP.mode, total: total, count: +GP.count || undefined, targets: GP.targets, note: GP.note, cover: GP.cover } }).then(function () { closeSheet(); GP.total = ''; GP.note = ''; toast('紅包發出去了'); }).catch(function (e) { b.disabled = false; toast(e && e.message ? e.message : '沒有送出'); });
        }
      }, 'g-gpsheet');
    }
    GP.targets = GP.targets.filter(function (id) { return elig.indexOf(id) >= 0; });
    draw();
    api('/api/pay').then(function (v) { GP.bal = v && v.balance != null ? Math.round(v.balance * 100) / 100 : null; if ($('#gsheet') && !$('#gsheet').hidden && $('#gsheet .g-gpsheet')) { gpRead(); draw(); } }).catch(function () {});
  }
  function gpDetail(id) {
    api('/api/pay/group-packet/' + encodeURIComponent(id)).then(function (r) {
      var left = r.expiresAt - Date.now(), lt = left > 0 && r.status === 'open' ? '還剩 ' + (left > 36e5 ? Math.round(left / 36e5) + ' 小時' : Math.max(1, Math.round(left / 6e4)) + ' 分鐘') + '，沒人領的會退回' : '';
      sheet(sheetHead('群紅包', (GPMODE[r.mode] || '') + '・' + r.total + ' 元・' + r.count + ' 份') + '<div class="g-sbody"><ul class="g-gplist">' + r.shares.map(function (x) { return '<li class="' + (x.done ? 'on' : '') + '"><b>' + esc(x.name) + '</b><span>' + (x.done ? x.amount + ' 元' : '等著領') + '</span></li>'; }).join('') + '</ul>' + (lt ? '<p class="g-hint">' + esc(lt) + '</p>' : r.status === 'expired' ? '<p class="g-hint">已過期，沒人領的部分退回錢包了。</p>' : '') + '</div>', '群紅包明細', function () {});
    }).catch(function (e) { toast(e && e.message ? e.message : '讀不到明細'); });
  }
  function typingLine() {
    var ids = Object.keys(S.typing).filter(function (k) { return S.typing[k]; });
    if (!ids.length) return '';
    if (follows(S.conv)) { var c = S.byId[ids[0]]; return LK.typing(LK.avatar({ img: c && c.avatar, name: c && c.name }), ids.map(function (i) { return nameOf(i); }).join('、'), 'g-typing-row'); }
    return '<div class="g-typing"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>' + esc(ids.map(function (i) { return nameOf(i); }).join('、')) + ' 正在輸入…</div>';
  }
  function annTop(g) {
    var s = st(g), list = Array.isArray(s.announcements) ? s.announcements.slice() : [];
    if (!list.length && s.announcement) list = [{ id: 'legacy', text: s.announcement, pinned: true, at: 0 }];
    list.sort(function (a, b) { return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.at || 0) - (a.at || 0); });
    return list[0] || null;
  }
  var TOOLS = [['t-photo', '照片', I.photo], ['t-rp', '群紅包', 'M5 4h14v16H5zM5 9.5c4 2.6 10 2.6 14 0M12 12.5a1.8 1.8 0 1 0 0 .01'], ['t-chain', '接龍', I.chain], ['t-act', '群活動', I.act], ['ann', '公告', I.ann], ['t-story', '推進劇情', I.story], ['mem', '群組記憶', I.mem], ['search', '搜尋', I.search], ['t-sing', '一起唱歌', 'M9 18V6l10-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM19 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z']];
  // ---------- 跟著聊天主題的聊天室外框：頂欄、輸入列、更多面板（節點與私聊相同，樣式直接吃聊天主題） ----------
  function roomTop(g) {
    var n = g.members.length;
    return '<header class="g-bar g-roombar cr-top"><button type="button" class="g-ic cr-back" data-g="list" aria-label="返回群聊列表">' + ico(I.back) + '</button>' +
      '<button type="button" class="g-title cr-who" data-g="info" aria-label="群組資訊"><span class="cr-who-av gk-gav"><span aria-hidden="true"></span><span class="sf">' + gIcon(g, 38) + '</span></span>' +
      '<span class="gk-who"><b class="cr-who-n">' + esc(g.title || '群組') + (st(g).dnd ? ico(I.mute, 'g-dndi') : '') + '</b><small class="cr-who-s">' + (n + 1) + ' 位成員</small></span></button>' +
      '<button type="button" class="g-ic cr-look gk-find" data-g="search" aria-label="搜尋聊天紀錄">' + ico(I.search) + '</button>' + (window.YWGroupCall ? YWGroupCall.button().replace('"g-ic"', '"g-ic cr-call"') : '') +
      '<button type="button" class="g-ic cr-video" data-g="info" aria-label="群組設定">' + ico(I.more) + '</button></header>';
  }
  function roomFoot(g, labels) {
    return '<footer class="cr-foot"><div class="gk-pop gk-at" id="gment" hidden>' + g.members.map(function (id) { return '<button type="button" class="cr-chip" data-g="at" data-id="' + esc(id) + '">' + av(S.byId[id], 26) + esc(labels?.mentionLabel(id) || nameOf(id)) + '</button>'; }).join('') + '<button type="button" class="cr-chip" data-g="at" data-id="*">所有人</button></div>' +
      '<div class="gls cr-sheet gk-pop gk-tools" id="gtools" hidden>' + TOOLS.map(function (x) { return '<button type="button" class="cr-tool" data-g="' + x[0] + '"><span class="cr-tool-ic" style="flex:none">' + ico(x[2]) + '</span>' + x[1] + '</button>'; }).join('') + '<input type="file" accept="image/*" data-in="t-file" hidden></div>' +
      '<div class="g-replying cr-reply" id="greply" hidden></div>' +
      '<div class="cr-inbar"><button type="button" class="cr-plus" data-g="tools" aria-label="更多功能">' + ico(I.plus) + '</button><textarea id="gdraft" class="cr-input" aria-label="群聊訊息" rows="1" maxlength="4000" placeholder="傳訊息到 ' + esc(g.title || '群組') + '…"></textarea>' +
      '<button type="button" class="stkbtn" data-g="atmenu" aria-label="提到某人">' + ico(I.at) + '</button>' + TOOLS.slice(0, 2).map(function (x) { return '<button type="button" class="stkbtn gk-qt" data-g="' + x[0] + '" aria-label="' + x[1] + '">' + ico(x[2]) + '</button>'; }).join('') + '<button type="button" class="cr-send" data-g="send" aria-label="送出">' + ico('M12 19V5M6 11l6-6 6 6') + '</button></div></footer>';
  }
  function roomHtml() {
    var g = S.conv, s = st(g), aiN = g.members.length, gk = follows(g);
    var h = gk ? roomTop(g) : '<header class="g-bar g-roombar">' + '<button type="button" class="g-ic" data-g="list" aria-label="返回群聊列表">' + ico(I.back) + '</button>' +
      '<button type="button" class="g-title" data-g="info" aria-label="群組資訊">' + gIcon(g, 38) + '<span><b>' + esc(g.title || '群組') + (s.dnd ? ico(I.mute, 'g-dndi') : '') + '</b><small>' + (aiN + 1) + ' 位成員 · ' + aiN + ' 位 AI 角色</small></span></button>' +
      '<button type="button" class="g-ic" data-g="search" aria-label="搜尋聊天紀錄">' + ico(I.search) + '</button>' + (window.YWGroupCall ? YWGroupCall.button() : '') + '<button type="button" class="g-ic" data-g="info" aria-label="群組設定">' + ico(I.more) + '</button></header>';
    var a = annTop(g), chainOpen = (s.chains || []).filter(function (c) { return !c.closed; })[0], pin = (s.pins || [])[0];
    var strip = '';
    if (S.mock) strip += '<div class="g-warn"><span>目前是<b>示範回覆</b>：還沒設定 AI，群裡的回覆是固定的。</span><button type="button" data-g="ai">去設定</button></div>';
    if (window.YWGroupCall) strip += YWGroupCall.strip(g.id);
    if (a) strip += '<button type="button" class="g-ann" data-g="ann">' + ico(I.ann) + '<span><b>群公告</b>' + esc(a.text) + '</span>' + ico(I.chev, 'ch') + '</button>';
    if (pin) strip += '<button type="button" class="g-pinbar" data-g="pins">' + ico(I.pin) + '<span><b>' + esc(pin.sender === 'user' ? '你' : nameOf(pin.sender)) + '</b>' + esc(pin.text) + '</span>' + ((s.pins || []).length > 1 ? '<em>' + s.pins.length + '</em>' : '') + '</button>';
    if (chainOpen) strip += '<button type="button" class="g-chainbar" data-g="chain" data-id="' + esc(chainOpen.id) + '">' + ico(I.chain) + '<span><b>接龍</b>' + esc(chainOpen.title) + ' · ' + chainOpen.items.length + ' 人</span>' + ico(I.chev, 'ch') + '</button>';
    if (strip) h += '<div class="g-strip' + (gk ? ' xch-bar gk-strip' : '') + '">' + strip + '</div>';
    h += '<main class="g-msgs' + (gk ? ' cr-list ns" data-shape="' + LK.shape() : '') + '" id="gmsgs" tabindex="0" aria-label="群聊訊息" aria-live="polite">' + msgsInner() + '</main>';
    h += '<button type="button" class="g-stop" data-g="stop" hidden><i aria-hidden="true"></i>停止回覆</button>';
    const labels=memberLabels(g);
    if (gk) return h + roomFoot(g, labels);
    h += '<div class="g-mention" id="gment" hidden>' + g.members.map(function (id) { return '<button type="button" data-g="at" data-id="' + esc(id) + '">' + av(S.byId[id], 26) + esc(labels?.mentionLabel(id)||nameOf(id)) + '</button>'; }).join('') + '<button type="button" data-g="at" data-id="*">所有人</button></div>';
    h += '<div class="g-tools" id="gtools" hidden>' + TOOLS.map(function (x) { return '<button type="button" data-g="' + x[0] + '"><span>' + ico(x[2]) + '</span>' + x[1] + '</button>'; }).join('') + '<input type="file" accept="image/*" data-in="t-file" hidden></div>';
    h += '<div class="g-replying" id="greply" hidden></div>';
    h += '<footer class="g-composer"><button type="button" class="g-cbtn" data-g="tools" aria-label="更多功能">' + ico(I.plus) + '</button><textarea id="gdraft" aria-label="群聊訊息" rows="1" maxlength="4000" placeholder="傳訊息到 ' + esc(g.title || '群組') + '…"></textarea><button type="button" class="g-cbtn" data-g="atmenu" aria-label="提到某人">' + ico(I.at) + '</button><button type="button" class="g-send" data-g="send" aria-label="送出">' + ico(I.send) + '</button></footer>';
    return h;
  }
  // ---------- AI 回覆沒送出的錯誤卡 ----------
  var ERR = { busy: {}, open: {} };
  // 只有最後一段（之後你沒有再說話）的錯誤卡放「重試」：重新生成的回覆會排在最後面
  function errCanRetry(m) {
    var x = window.YWChatErr && YWChatErr.of(m);
    if (!x || x.acts.indexOf('retry') < 0 || !m.turnId || !/^m_/.test(String(m.id))) return false;
    var at = S.msgs.indexOf(m);
    for (var i = at + 1; at >= 0 && i < S.msgs.length; i++) if (S.msgs[i].sender === 'user') return false;
    return at >= 0;
  }
  function errRetry(m) {
    if (!m || ERR.busy[m.id] || !m.turnId) return;
    var id = m.id; ERR.busy[id] = Date.now(); repaintMsgs();
    const retry=m.meta?.groupRetry;
    api('/api/turns/' + encodeURIComponent(m.turnId) + (retry?'/retry-group':'/regenerate'), { body: retry?{messageId:m.id}:{} }).then(function () {
      // 後端換成新的一版：舊的卡跟著那一版一起拿掉（messages_removed → 重新載入）。萬一一直沒動靜，二十秒後按鈕回來
      setTimeout(function () { if (ERR.busy[id]) { delete ERR.busy[id]; if (S.view === 'room') repaintMsgs(); } }, 20000);
    }, function (e) { delete ERR.busy[id]; repaintMsgs(); toast('沒辦法重試：' + (e && e.message || '連線失敗')); });
  }
  function errAct(k, m) {
    if (!m) return;
    if (k === 'more') { ERR.open[m.id] = !ERR.open[m.id]; repaintMsgs(); return; }
    if (k === 'retry') { errRetry(m); return; }
    // 聊天太長：群組的「AI 成員設定」裡有「記得多少對話」
    YWChatErr.go(k, { flash: toast, chatSettings: window.GR && GR.onClick ? function () { GR.onClick('i-ai'); } : null });
  }
  function errMenu(m) {
    var x = window.YWChatErr && YWChatErr.of(m); if (!x) return;
    var acts = [], real = /^m_/.test(String(m.id));
    function a(k, l, icon, c) { acts.push('<button type="button" class="g-act ' + (c || '') + '" data-sx="' + k + '">' + ico(icon) + '<span>' + l + '</span></button>'); }
    a('copy', '複製', 'M8 8h11v12H8zM5 16V4h11');
    if (errCanRetry(m)) a('retry', '重試', 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7');
    if (x.acts.indexOf('settings') >= 0 || x.acts.indexOf('chat') >= 0) a('settings', '去 AI 設定', 'M4 6.5h9M17 6.5h3M4 12h3M11 12h9M4 17.5h11M19 17.5h1M15 4.5v4M9 10v4M17 15.5v4');
    if (real) a('del', '刪除', 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13', 'bad');
    var html = '<div class="g-peek"><b>' + (m.meta?.groupRetry?.needsCode ? '角色未回覆' : '沒送出') + '</b><p>' + esc(x.title) + (x.hint ? '<br><small>' + esc(x.hint) + '</small>' : '') + '</p></div><div class="g-acts">' + acts.join('') + '</div>';
    sheet(html, '錯誤訊息選單', function (k) {
      if (k === 'copy') { closeSheet(); copy(YWChatErr.plain(x)); return; }
      if (k === 'retry' || k === 'settings') { closeSheet(); errAct(k, m); return; }
      if (k === 'del') {
        sheet(sheetHead('刪除這則提示？', '只會刪掉這一則提示，保留原本的訊息') + '<div class="g-sbody"><div class="g-row2"><button type="button" class="g-btn" data-sx="close" data-first>取消</button><button type="button" class="g-btn bad" data-sx="ok">刪除</button></div></div>', '刪除', function (kk) {
          if (kk !== 'ok') return; closeSheet();
          api('/api/messages/' + encodeURIComponent(m.id), { method: 'DELETE' }).then(function () { S.msgs = S.msgs.filter(function (y) { return y.id !== m.id; }); repaintMsgs(); toast('已刪除'); }, function (e) { toast(e.message); });
        });
      }
    }, 'g-menu');
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.xe-card [data-xe]'); if (!b || b.disabled || S.view !== 'room') return;
    e.preventDefault(); e.stopPropagation();
    errAct(b.getAttribute('data-xe'), msgById(b.getAttribute('data-xid')));
  }, true);

  // 批次以真實高度佔位。保留焦點及播放中的媒體，搜尋、釘選與鍵盤移動可以立即掛回。
  let batches = null;
  const batchFlow = () => follows(S.conv) ? 'flex;flex-direction:column' : 'flow-root';   // 聊天主題的一則靠 align-self 靠右
  function disconnectBatches() { batches?.disconnect(); batches = null; }
  function showBatch(el) {
    if (!el?.dataset.empty) return;
    el.innerHTML = batchHtml(el._start,el._end);
    el.style.height = '';
    el.removeAttribute('tabindex');
    delete el.dataset.empty;
  }
  const overscan=700;
  function parkDistant(box,blocks) {
    if (!box.clientHeight) return;
    const {top,bottom}=box.getBoundingClientRect(), parked=[];
    // Measure before making writes. IO can report an old position when
    // keyboard navigation or another page beats its next delivery.
    for (const el of blocks) {
      if (!el.isConnected || el.dataset.empty || el.matches(':focus-within')) continue;
      const r=el.getBoundingClientRect();
      if (!r.height || (r.bottom>=top-overscan && r.top<=bottom+overscan)) continue;
      if (Array.from(el.querySelectorAll('audio,video')).some(media=>!media.paused)) continue;
      parked.push([el,r.height]);
    }
    for (const [el,height] of parked) {
      el.style.height=height+'px';
      el.tabIndex=0;
      el.dataset.empty='1';
      el.replaceChildren();
    }
  }
  // A fast jump can reach a different page between an intersection
  // sample and delivery. Reconcile once on settle, including when the
  // observer missed an edge. Use actual block offsets; prepended pages
  // need not be a multiple of the block size.
  function settleBatches(box) {
    if (!box.isConnected || !visible || document.hidden || !box.clientHeight) return;
    const blocks=box.getElementsByClassName('g-batch'), needed=[];
    const {top,bottom}=box.getBoundingClientRect();
    let left=0,right=blocks.length;
    while(left<right) {
      const mid=(left+right)>>>1;
      if(blocks[mid].getBoundingClientRect().bottom<top-overscan) left=mid+1;
      else right=mid;
    }
    for(let i=left;i<blocks.length;i++) {
      const block=blocks[i];
      if(block.getBoundingClientRect().top>bottom+overscan) break;
      if(block.dataset.empty)needed.push(block);
    }
    parkDistant(box,box.querySelectorAll('.g-batch:not([data-empty])'));
    for(const block of needed)showBatch(block);
  }
  function recheck(el) {
    if (el?.isConnected && !el.dataset.empty) batches?.queue();
  }
  function recheckHeld(e) {
    const el=e.target.closest?.('.g-batch');
    if (el && !el.contains(e.relatedTarget || null)) recheck(el);
  }
  function bindBatches(box) {
    disconnectBatches();
    if(box){box.__count=S.msgs.length;updateStop();}
    if (!box?.querySelector('.g-batch')) return;
    box.addEventListener('focusout',recheckHeld);
    box.addEventListener('pause',recheckHeld,true);
    let timer,frame,stopped=false;
    function queue() {
      if (stopped || frame || !visible || document.hidden) return;
      frame=requestAnimationFrame(()=>{
        frame=0;
        if (!stopped) settleBatches(box);
      });
    }
    function onScroll() {
      if (!observer) { queue(); return; }
      clearTimeout(timer);
      timer=setTimeout(queue,110);
    }
    const observer=typeof IntersectionObserver!=='function'?null:new IntersectionObserver(entries=>{
      if (stopped || !visible || document.hidden) return;
      const outside=[];
      for (const {target:el,isIntersecting} of entries) {
        if (!el.isConnected) continue;
        if (isIntersecting) showBatch(el);
        else outside.push(el);
      }
      if (outside.length) parkDistant(box,outside);
    }, {root:box,rootMargin:overscan+'px 0px'});
    batches={
      queue,
      observe(el) { if (observer) observer.observe(el); else queue(); },
      disconnect() {
        stopped=true;
        observer?.disconnect();
        clearTimeout(timer);
        cancelAnimationFrame(frame);
        box.removeEventListener('focusout',recheckHeld);
        box.removeEventListener('pause',recheckHeld,true);
        box.removeEventListener('scroll',onScroll);
        window.removeEventListener('resize',onScroll);
      }
    };
    box.addEventListener('scroll',onScroll,{passive:true});
    window.addEventListener('resize',onScroll);
    box.querySelectorAll('.g-batch').forEach((el,index)=>watchBatch(el,index*25));
    queue();
  }
  function spanBatch(el,start,end) {
      el._start=start;
      el._end=end;
      el.setAttribute('aria-label','訊息 '+(start+1)+(start+1===end?'':' 至 '+end));
  }
  function watchBatch(el,start,end=Math.min(start+25,S.msgs.length)) {
      // Keep only offsets, never a copy of messages edited out of view.
      spanBatch(el,start,end);
      el.onfocus = () => { showBatch(el); el.querySelector('button,[tabindex="0"]')?.focus(); };
      batches.observe(el);
  }
  // A page may have fewer than 100 messages (including the final page,
  // filtered tools or overlapping receipts). Never assume index / 25.
  function batchAt(box,index) {
    if (!batches || !box) return;
    const blocks=box.getElementsByClassName('g-batch');
    let lo=0,hi=blocks.length;
    while (lo<hi) {
      const mid=(lo+hi)>>>1, el=blocks[mid];
      if (index<el._start) hi=mid;
      else if (index>=el._end) lo=mid+1;
      else return el;
    }
  }
  function findRow(id) {
    const idx = S.msgs.findIndex(m => m.id === id);
    if (idx < 0) return null;
    const box=$('#gmsgs'), block=batchAt(box,idx);
    if (block?.dataset.empty) { showBatch(block); recheck(block); }
    return (block||box)?.querySelector('.g-msg[data-mid="' + CSS.escape(id) + '"]') || null;
  }
  function batchHtml(start,end) {
    let h='';
    for (let i=start; i<end; i++) h+=msgHtml(S.msgs[i],S.msgs[i-1],S.msgs[i+1]);
    return h;
  }
  function blocksHtml(count) {
    let h='';
    for (let i=0;i<count;i+=25)
      h+='<div class="g-batch" style="display:'+batchFlow()+'" role="group">'+batchHtml(i,Math.min(i+25,count))+'</div>';
    return h;
  }
  function msgsInner() {
    let h = olderCursor ? '<button type="button" class="g-btn g-wide" data-g="earlier">載入較早的訊息</button>' : '';
    if (!S.msgs.length && !olderCursor) h += '<p class="g-empty">說點什麼，讓 TA 們開始聊吧</p>';
    const virtual = olderCursor || S.msgs.length>=120;
    h += virtual ? blocksHtml(S.msgs.length) : batchHtml(0,S.msgs.length);
    return h + '<div id="gtyping">' + typingLine() + '</div>';
  }
  // Only the former first row can acquire a new date, call header or
  // sender group. Keep its neighbours, their focus and playing media.
  function joinPage(first,i) {
    if (first.dataset.empty) return;
    const m=S.msgs[i], next=S.msgs[i+1];
    const before=msgHtml(m,null,next), after=msgHtml(m,S.msgs[i-1],next);
    if (before===after) return;
    const tpl=document.createElement('template');
    tpl.innerHTML=before;
    const old=Array.from(first.children).slice(0,tpl.content.childElementCount);
    tpl.innerHTML=after;
    // If just the day divider changed, leave the actual bubble intact.
    if (old.at(-1)?.isEqualNode(tpl.content.lastElementChild)) {
      old.pop();
      tpl.content.lastElementChild.remove();
    }
    const focus=old.some(el=>el.contains(document.activeElement));
    old.forEach(el=>el.remove());
    first.prepend(tpl.content);
    if (focus) (first.querySelector('.g-bub') || first.querySelector('button'))?.focus({preventScroll:true});
  }
  function prependPage(box,count) {
    if (!batches || box.__count!==S.msgs.length-count) return false;
    const prior=box.querySelectorAll('.g-batch'), first=prior[0];
    if (!first || first._start!==0 || prior[prior.length-1]._end!==box.__count) return false;
    if (!olderCursor) box.querySelector('[data-g="earlier"]')?.remove();
    if (!count) return true;
    const prefix=document.createElement('template');
    prefix.innerHTML=blocksHtml(count);
    const fresh=Array.from(prefix.content.children);
    joinPage(first,count);
    for (const block of prior) spanBatch(block,block._start+count,block._end+count);
    first.before(prefix.content);
    fresh.forEach((el,i)=>watchBatch(el,i*25,Math.min(i*25+25,count)));
    box.__count=S.msgs.length;
    box.__messages=null;
    // A quote's source may just have arrived. Only mounted names need
    // updating, parked batches resolve them on demand.
    const names=box.querySelectorAll('.g-msg .xq-who');
    if (names.length) {
      const sources=new Set(S.msgs.slice(0,count).map(m=>m.id));
      for (const name of names) {
        const q=msgById(name.closest('.g-msg').dataset.mid)?.meta?.quote;
        if (q && sources.has(q.id)) name.textContent=quoteWho(q);
      }
    }
    return true;
  }
  // 自動捲動交給 chat-scroll.js（送出跳到最新、停在最新就跟著、看舊訊息時「↓ N 則新訊息」、鍵盤與圖片載入後重新對齊）。
  // 以前用平滑捲動：串流時每來一則就重畫，還沒捲完就被當成「沒在底部」，之後都不跟了（12/8 內測）
  var STK = window.YWChatStick ? window.YWChatStick({ name: '群聊捲動', find: function () { return $('#gmsgs'); }, host: function () { return $('#gview'); }, active: function () { return S.view === 'room'; } }) : null;
  document.addEventListener('keydown',e=>{
    if (e.target.id !== 'gmsgs' || e.isComposing || e.defaultPrevented) return;
    if (['Home','PageUp','ArrowUp'].includes(e.key)) STK?.release();
    if (e.key === 'Home') { e.preventDefault(); e.target.scrollTop = 0; batches?.queue(); }
    if (e.key === 'End') { e.preventDefault(); scrollEnd(); }
  });
  function scrollEnd() { if (STK) { STK.force(); return; } var box = $('#gmsgs'); if (box) box.scrollTop = box.scrollHeight; }
  let generationSeq=0, generationRead, generationDue=false;
  function stopGenerationRead(keep) {
    generationDue = keep && (generationDue || !!generationRead);
    ++generationSeq;
    generationRead?.abort();
    generationRead = null;
  }
  function readGeneration(id) {
    stopGenerationRead(false);
    if (!showingRoom()) { generationDue = true; return; }
    const seq=generationSeq;
    generationRead = new AbortController();
    api('/api/generation?conversationId='+encodeURIComponent(id), {signal:generationRead.signal}).then(r=>{
      if(seq!==generationSeq||!active(id)||!showingRoom())return;
      S.generating=!!r?.active;
      if(!S.generating)S.typing={};
      repaintMsgs(true);
    }).catch(()=>{}).finally(()=>{ if (seq===generationSeq) generationRead=null; });
  }
  function updateStop() {
    const stop=$('.g-stop');
    if(stop)stop.hidden=!S.generating&&!Object.values(S.typing).some(Boolean);
  }
  // 同一個人接著說：上一則不再是那一組的最後一則（頭像、時間、尖角跟著換）
  function unlastRow(i) {
    const el=document.querySelector('#gmsgs .g-msg[data-mid="'+CSS.escape(S.msgs[i].id)+'"]');
    LK.unlast(el);
  }
  // New lines do not replace the transcript or disturb an older batch.
  function appendLine(m) {
    finishReveal();   // 下一則到了：上一則立刻補齊
    const box=$('#gmsgs'), end=box?.querySelector('#gtyping'), n=S.msgs.length;
    if(!end||box.__count!==n-1||(n===120&&!batches)||m.sender==='user'&&box.querySelector('.g-errw'))return repaintMsgs();
    const near=box.scrollHeight-box.scrollTop-box.clientHeight<160;
    const html=msgHtml(m,S.msgs[n-2]);
    if(follows(S.conv)&&joined(S.msgs[n-2],m))unlastRow(n-2);
    if(batches) {
      const last=end.previousElementSibling;
      if(!last?.classList.contains('g-batch') || last._end!==n-1)return repaintMsgs();
      if(last._end-last._start>=25) {
        end.insertAdjacentHTML('beforebegin','<div class="g-batch" style="display:'+batchFlow()+'" role="group">'+html+'</div>');
        watchBatch(end.previousElementSibling,n-1);
      } else {
        spanBatch(last,last._start,n);
        if(last.dataset.empty) {
          showBatch(last);
          recheck(last);
        } else last.insertAdjacentHTML('beforeend',html);
      }
    } else {
      box.querySelector('.g-empty')?.remove();
      end.insertAdjacentHTML('beforebegin',html);
    }
    box.__count=n;box.__messages=null;
    end.innerHTML=typingLine();updateStop();
    if(STK)STK.follow();else if(near)scrollEnd();
    revealLine(m,near);
  }
  // 逐字出現（chat-reveal.js）：整句已經排好，只換最新那一顆泡泡裡的文字節點，不重畫訊息區。
  // 有 @、轉發、中文對照的（不只一段純文字）照樣整句；往上翻舊訊息時也不跑，省得底下一直在動。
  let revealEnd=null;
  function finishReveal(){if(revealEnd){const f=revealEnd;revealEnd=null;f();}}
  function revealLine(m,near) {
    const R=window.YWReveal;
    if(!R||!near||m.kind!=='text'||m.sender==='user'||m.sender==='system'||m.meta?.partial||m.meta?.sub||S.conv?.settings?.typing==='whole'||!R.ok(m.content))return;
    const bub=document.querySelector('#gmsgs .g-bub[data-mid="'+CSS.escape(m.id)+'"]'),node=bub?.querySelector(':scope > .cr-im')?.previousSibling||bub?.lastChild;
    if(node?.nodeType!==3||node.data!==m.content)return;
    let done=false;
    const end=R.run(m.content,text=>{node.data=text;},()=>{done=true;node.data=m.content;});
    if(!done)revealEnd=end;
  }
  function acknowledge(local, delivered) {
    // A live event can confirm the same optimistic row before the POST.
    const i=S.msgs.indexOf(local);
    if (i<0 || !delivered?.id) return;
    if (S.msgs.some(x=>x.id===delivered.id)) {
      S.msgs.splice(i,1);
      if (S.view==='room') repaintMsgs();
    } else replaceLine(i,delivered);
  }
  function compatibleRow(prior,m,prev,next) {
    if (prior.sender!==m.sender || m.sender==='system' || prior.kind==='system' ||
        m.kind==='system' || prior.meta?.recalled || m.meta?.recalled ||
        (prior.meta?.gcall||'')!==(m.meta?.gcall||'')) return false;
    if (prior.createdAt===m.createdAt) return true;
    const day=t=>new Date(t).toDateString();
    if (day(prior.createdAt)!==day(m.createdAt)) return false;
    const header=!prev || day(prev.createdAt)!==day(m.createdAt);
    if (header && hm(prior.createdAt)!==hm(m.createdAt)) return false;
    const close=(a,b)=>b.createdAt-a.createdAt<300000;
    if (prev && prev.sender===m.sender && close(prev,prior)!==close(prev,m)) return false;
    if (next && next.sender===m.sender && close(prior,next)!==close(m,next)) return false;
    return true;
  }
  function replaceLine(i,m) {
    const prior=S.msgs[i], prev=S.msgs[i-1], next=S.msgs[i+1];
    S.msgs[i]=m;
    if (S.reply?.id === m.id) syncReply(m);
    if (!showingRoom() || dirtyRoom) { queueRoom(); return; }
    const box=$('#gmsgs');
    if (!box) return;
    // System notices, recalls, date headers and grouping changes can
    // alter adjacent bubbles. Only patch a stable, single-row layout.
    if (box.__count!==S.msgs.length || !compatibleRow(prior,m,prev,next)) {
      const keep=STK && !STK.atLatest() && captureRow(box,{has:id=>id!==prior.id});
      repaintMsgs();
      if (keep) restoreRow(box,keep);
      return;
    }
    box.__messages=null;
    const block=batchAt(box,i);
    // A parked batch will read the current rows when it returns.
    if (block?.dataset.empty) return;
    const old=(block||box).querySelector('.g-msg[data-mid="'+CSS.escape(prior.id)+'"]');
    if (!old) return repaintMsgs();
    const html=msgHtml(m,prev,next);
    if (prior.id===m.id && html===msgHtml(prior,prev,next)) return;
    if (!next) finishReveal();
    const tpl=document.createElement('template');
    tpl.innerHTML=html;
    const row=tpl.content.lastElementChild;
    if (!row?.classList.contains('g-msg') || row.dataset.mid!==m.id) return repaintMsgs();
    const focused=old.contains(document.activeElement);
    const follow=STK ? STK.atLatest() : box.scrollHeight-box.scrollTop-box.clientHeight<160;
    const above=!follow && old.getBoundingClientRect().bottom<=box.getBoundingClientRect().top;
    const before=above && {height:box.scrollHeight,top:box.scrollTop};
    old.replaceWith(row);
    if (focused) row.querySelector('.g-bub')?.focus({preventScroll:true});
    if (above) box.scrollTop=before.top+(box.scrollHeight-before.height);
    if (STK) STK.follow(); else if (follow) scrollEnd();
  }
  function repaintMsgs(typingOnly) {
    var box = $('#gmsgs'); if (!box) return;
    var near = box.scrollHeight - box.scrollTop - box.clientHeight < 160;
    var typing = typingOnly === true && box.querySelector('#gtyping');
    if (typing) typing.innerHTML = typingLine();
    else {
      var html = msgsInner();
      if (box.__messages !== html) {
        box.innerHTML = html; bindBatches(box);
        box.__messages = batches ? null : html;
      }
    }
    if (typing) box.__messages = null;
    if (STK) STK.follow(); else if (near) scrollEnd();
    updateStop();
  }
  function refreshStrip() { if (S.view !== 'room') return; var d = $('#gdraft'); S.draft = d ? d.value : S.draft; render(); }
  function editDraft(text) {
    if (S.view !== 'room' || !S.conv || !W.isCurrentProfile() || typeof text !== 'string' || text.length > 4000) return false;
    var box = $('#gdraft');
    if (!box) return false;
    if (box.value !== text) box.value = text;
    if (S.draft !== text) {
      retries.delete(S.conv.id);
      S.draft = text;
      drafts.set(S.conv.id, text);
    }
    return true;
  }
  function openGroup(id, source) {
    var g = S.groups.filter(function (x) { return x.id === id; })[0];
    if (!g) return;
    stopHistory(false);
    olderCursor = null;
    S.generating=false;
    generationDue=true;
    S.conv = g; S.msgs = []; S.typing = {}; S.draft = drafts.get(id); S.reply = null; S.view = 'room'; render();
    if (S.draft) autosize($('#gdraft'));
    return loadMsgs().then(function (ok) {
      if (!ok || !active(id) || S.view!=='room') return false;
      recoverQuote(id);
      repaintMsgs();
      // Looking up a message must not launch an activity or generate a reply.
      if (source!=='find') { scrollEnd(); scheduledActivity(); }
      else STK?.release();
      return true;
    });
  }
  // No polling or extra history reads. Track IDs until the POST, a live
  // message or a reconnect page confirms the matching group operation.
  const receipts = new Map(), retries = new Map();
  function received(id,op) {
    const ticket=receipts.get(op);
    if (!ticket || ticket.id!==id || ticket.owner!==W.draftOwner() || !W.isCurrentProfile()) return false;
    receipts.delete(op);
    ticket.sent=true;
    W.confirmMessage(op,ticket.owner);
    const retry=retries.get(id);
    if (retry?.operationId!==op) return true;
    retries.delete(id);
    // Only a draft restored by this operation belongs to the late receipt.
    // A deliberate edit (even back to the same text) has a different owner.
    const here=active(id), input=here && $('#gdraft');
    if (here && (S.draft!==retry.text || input && input.value!==retry.text)) return true;
    if (drafts.get(id)!==retry.text) return true;
    drafts.set(id,'');
    if (here) {
      S.draft='';
      if (input) { input.value=''; autosize(input); }
      if (retry.quote && S.reply?.id===retry.quote) clearReply();
    }
    return true;
  }
  function rememberSend(id,op,owner) {
    const ticket={id,owner,sent:false};
    receipts.set(op,ticket);
    // A tab may stay open for days without connectivity. This index is
    // disposable. Evicting an ID never deletes the underlying recovery copy.
    if (receipts.size>128) {
      const first=receipts.keys().next().value, prior=receipts.get(first);
      if (retries.get(prior.id)?.operationId===first) retries.delete(prior.id);
      receipts.delete(first);
    }
    return ticket;
  }
  function recoverQuote(id) {
    const retry=retries.get(id);
    if (!retry?.quote || S.reply || retry.owner!==W.draftOwner() || retry.text!==S.draft) return;
    const source=S.msgs.find(m=>m.id===retry.quote);
    if (source && !source.meta?.recalled && !source.deletedAt) {
      S.reply={id:source.id,who:source.sender==='user'?'你':nameOf(source.sender)};
      syncReply(source);
    }
  }
  function send(textOverride) {
    var ta = $('#gdraft'); if (!S.conv) return;
    var id = S.conv.id, typed = typeof textOverride !== 'string';
    var t = typeof textOverride === 'string' ? textOverride : (ta ? ta.value.trim() : '');
    if (!t) return;
    const command = typed && window.ywChatCommand?.(t, {
      search: q => openSearch(q),
      scene: text => window.ywSceneEditor(id, text, () => active(id), value => {
        const box = $('#gdraft');
        if (box && box.value.trim() === t) { box.value=''; S.draft=''; drafts.set(id, ''); autosize(box); }
        S.conv.settings = Object.assign({}, S.conv.settings, {fictionScene:value});
        toast(value ? '已套用虛構場景' : '已清除虛構場景');
      }),
      memory: () => !!window.GR?.onClick?.('mem'),
      worldbook: () => window.ywWorldBooks(S.conv.members || [], () => active(id)),
      model: () => W.go('AI.html')
    }, toast);
    if (command === 'keep') return;
    var owner = W.draftOwner();
    var retry=typed && retries.get(id);
    var operationId = command ? null : retry && retry.owner === owner && retry.text === t && retry.quote === S.reply?.id
      ? retry.operationId : W.beginMessage(t);
    if (!command && !operationId) return;
    if (ta && typed) { ta.value = ''; S.draft = ''; drafts.set(id, ''); autosize(ta); }
    if (command) return;
    if (typed) retries.delete(id);
    const ticket=rememberSend(id,operationId,owner);
    var body = { text: t, operationId: operationId };
    if (S.reply && S.reply.id && /^m_/.test(S.reply.id)) body.quoteId = S.reply.id;
    var local = { id: 'local_' + operationId, operationId, sender: 'user', kind: 'text', content: t, meta: S.reply ? { quote: { text: S.reply.text } } : {}, createdAt: Date.now(), local: true };
    clearReply();
    const notice=retry && retry.operationId===operationId ? S.msgs.findIndex(m=>m.localNotice && m.operationId===operationId) : -1;
    if (notice>=0) replaceLine(notice,local);
    else { S.msgs.push(local); appendLine(local); }
    scrollEnd();
    // 會主動說話的一位都沒有，也沒有 @ 人：說一聲，不然會以為壞掉了
    var gs = S.conv.settings || {}, listed = function (k, m) { return (gs[k] || []).indexOf(m) >= 0; };
    var able = (S.conv.members || []).filter(function (m) { return !listed('muted', m); });
    if (gs.speakMode !== 'mention' && able.length && able.every(function (m) { return listed('quietMembers', m); }) && !/[@＠]/.test(t)) toast('大家都在安靜，@ 一位試試');
    // Plain text needs neither the player graph nor speech synthesis.
    // Only prime this room's own chime during the trusted send gesture.
    if (!gs.dnd && toneEnabled(gs.tone)) toneContext();
    return api('/api/conversations/' + encodeURIComponent(id) + '/messages', { body: body }).then(function (msg) {
      if (!msg?.id) throw Error('沒有收到訊息編號');
      if (!ticket.sent && !received(id,operationId)) W.confirmMessage(operationId,owner);
      if (!active(id) || owner !== W.draftOwner()) return;
      acknowledge(local,msg);
    }).catch(function (e) {
      if (ticket.sent || owner!==W.draftOwner() || !W.isCurrentProfile()) return;
      if (acknowledged(id,operationId)) {
        if (!received(id,operationId)) W.confirmMessage(operationId,owner);
        return;
      }
      if (typed && !drafts.get(id) && !(active(id) && (S.draft || $('#gdraft')?.value))) {
        retries.set(id,{operationId,text:t,owner,quote:body.quoteId});
        drafts.set(id, t);
        if (active(id)) {
          S.draft = t;
          recoverQuote(id);
          var input = $('#gdraft');
          if (input) { input.value = t; autosize(input); }
        }
      }
      if (!active(id)) return;
      var idx = S.msgs.indexOf(local);
      if (idx >= 0) S.msgs.splice(idx, 1);
      S.msgs.push({ id: 'err' + operationId, operationId, localNotice:true, sender: 'system', kind: 'system', content: '未確認送達，請先核對對話：' + (e && e.message || '連線失敗') + ' · ' + t, meta: {}, createdAt: Date.now() });
      repaintMsgs();
    });
  }
  window.ywDraftImage?.('gdraft', function (file) {
    if (file.size > 5 * 1024 * 1024) return toast('請選 5MB 以內的圖片');
    if (!S.conv) return;
    const id = S.conv.id;
    const panel = sheet(sheetHead('傳照片給 ' + S.conv.title, '送出後也會加入群組相簿') +
      '<div class="g-sbody"><img alt="照片預覽" style="display:block;width:100%;height:35vh;object-fit:contain;margin-bottom:16px">' +
      '<button type="button" class="g-btn p g-wide" data-sx="confirm-photo" disabled>傳送照片</button></div>',
      '預覽群組照片', function (action) {
        if (action !== 'confirm-photo') return;
        closeSheet();
        if (!active(id)) return toast('群組已切換，照片未送出');
        sendImage(file);
      });
    const img = panel.querySelector('img');
    const sendButton = panel.querySelector('[data-sx="confirm-photo"]');
    const url = URL.createObjectURL(file);
    img.onload = () => { URL.revokeObjectURL(url); sendButton.disabled = false; };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      if (img.isConnected) img.replaceWith('這張照片無法預覽，請換一張');
    };
    img.src = url;
  }, toast);
  function sendImage(file) {
    // 固定按送出時的群組。上傳、訊息和相簿寫入都可能在切換群組之後才完成。
    var target = S.conv;
    if (!target) return;
    return uploadImage(file).then(function (url) {
      return api('/api/conversations/' + encodeURIComponent(target.id) + '/messages', { body: { text: '', image: url } }).then(function () {
        var group = S.groups.find(function (g) { return g.id === target.id; }) || target;
        var album = (st(group).album || []).concat({ url: url, at: Date.now(), by: 'user' });
        saveSettings({ album: album.slice(-300) }, null, group).catch(function () { toast('圖片已送出，但沒有加到群組相簿'); });
        if (active(target.id)) return loadMsgs().then(function () { if (active(target.id)) repaintMsgs(); });
      });
    }).catch(function (e) { toast(e.message); });
  }
  function autosize(ta) { if (!ta) return; ta.style.setProperty('height', 'auto', 'important'); ta.style.setProperty('height', Math.min(120, Math.max(40, ta.scrollHeight)) + 'px', 'important'); }
  // 定時群組活動：打開群聊時，如果今天已經過了設定時間、今天還沒辦過，就開始
  function scheduledActivity() {
    var g = S.conv, a = st(g).activity;
    if (!a || !a.enabled || !a.time) return;
    var now = new Date(), parts = String(a.time).split(':'), at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), +parts[0] || 0, +parts[1] || 0);
    var day = now.toDateString();
    if (now < at || a.lastDay === day) return;
    const owner=W.draftOwner();
    var ty = typeOf(g), topic = { classroom: '今天的課和作業', family: '今天大家過得怎麼樣', game: '今晚要不要一起玩一局', story: '故事今晚的新發展', work: '今天的進度回報', community: '最近在追的作品' }[ty.id] || '今天發生的小事';
    groupEvent('現在是群組的固定活動時間（' + a.time + '）。由一位成員自然地開個頭，邀大家聊「' + topic + '」，其他人接話。', '定時群組活動開始了 · ' + a.time, g, 'scheduled_' + at.getTime(), at.getTime())
      .then(result=>{
        if (result?.ok && W.draftOwner()===owner && st(g).activity===a) a.lastDay=day;
      }).catch(()=>{
        if (active(g.id) && W.draftOwner()===owner) toast('定時活動未確認，下次開啟會重新核對');
      });
  }

  // ---------- 長按選單（群聊） ----------
  (window.WOS?.contextMenus?.() || import('./context-menu.js')).then(({registerMenu})=>{
    registerMenu('.g-bub[data-mid], .xe-card[data-mid]', node=>messageActions(node.dataset.mid));
  }).catch(()=>toast('訊息選單載入失敗，請重新整理'));

  var sheetOn = null, dismissLookup = null;
  function sheet(html, label, onAct, cls) {
    closeSheet(true);
    var sh = $('#gsheet');
    sh.innerHTML = '<div class="g-dim" data-sx="close"></div><div class="g-scard ' + (cls || '') + '" role="dialog" aria-modal="true" aria-label="' + esc(label) + '">' + html + '</div>';
    sh.hidden = false; sheetOn = onAct;
    requestAnimationFrame(function () { requestAnimationFrame(function () { sh.classList.add('in'); }); });
    setTimeout(function () { var f = sh.querySelector('[data-first]'); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 90);
    return sh;
  }
  function closeSheet(now) {
    if (dismissLookup) {
      const clear=dismissLookup;
      dismissLookup=null;
      clear();
      now=true;
    }
    var sh = $('#gsheet'); if (sh.hidden) return;
    sheetOn = null; sh.classList.remove('in');
    if (now) { sh.hidden = true; sh.innerHTML = ''; return; }
    setTimeout(function () { if (!sheetOn) { sh.hidden = true; sh.innerHTML = ''; } }, REDUCE ? 10 : 260);
  }
  function sheetHead(title, sub) { return '<div class="g-shead"><span><b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span><button type="button" class="g-x" data-sx="close" aria-label="關閉">' + ico(I.x) + '</button></div>'; }
  function msgById(id) { for (var i = 0; i < S.msgs.length; i++) if (S.msgs[i].id === id) return S.msgs[i]; return null; }
  function textOf(m) { return m ? String(m.kind === 'voice' ? (m.meta && m.meta.transcript) || m.content : m.content || '') : ''; }
  function messageActions(id) {
    const m = msgById(id), conv = S.conv;
    if (!m || !conv || S.view !== 'room') return [];
    if (m.kind === 'system' || m.sender === 'system') return {present:()=>errMenu(m)};
    const real = /^m_/.test(id), mine = m.sender === 'user', txt = textOf(m);
    const valid = () => active(conv.id) && msgById(id) === m;
    const action = (key,label,icon,extra) => ({label,icon,valid,run:()=>msgAction(key,null,m,txt),...extra});
    const items = [];
    if (real) {
      if (!m.meta?.recalled) items.push(action('reply','回覆','↩'));
      items.push({label:'表情回應',icon:'☺',children:REACTS.map(r=>({
        label:r+(m.meta?.reactions?.user===r?' 取消回應':''),valid,run:()=>msgAction('react',r,m,txt)
      }))});
    }
    if (txt) {
      items.push(action('copy','複製','▣'),action('fwd','轉發','↗'),action('fav','收藏','♡'),action('tr','翻譯','文'));
      if (real) items.push(action('pin',isPinned(id)?'取消置頂':'置頂','↑'));
      items.push(action('mem','記進群記憶','◇'),action('rel','搜尋相關','⌕'));
    }
    if (real && mine && !m.meta?.recalled) {
      if (m.kind==='text' && !fwdOf(m)) items.push(action('edit',m.meta?.files?'編輯說明':'編輯','✎'));
      const fresh = () => Date.now() - m.createdAt < 120000;
      items.push(action('recall','撤回','↶',{disabled:fresh()?'':'已超過兩分鐘',valid:()=>valid()&&fresh(),confirm:'撤回這則群組訊息？'}));
    }
    if (real) items.push(action('del','刪除','×',{danger:true}));
    return items;
  }
  function isPinned(id) { return (st(S.conv).pins || []).some(function (p) { return p.id === id; }); }
  function msgAction(k, b, m, txt) {
    var mid = encodeURIComponent(m.id);
    const owner = W.draftOwner(), valid = () => W.draftOwner()===owner && msgById(m.id)===m;
    if (k === 'react') { var r = b, cur = m.meta && m.meta.reactions && m.meta.reactions.user; closeSheet(); api('/api/messages/' + mid + '/react', { body: { emoji: cur === r ? null : r } }).catch(function (e) { toast(e.message); }); return; }
    if (k === 'reply') { closeSheet(); S.reply = { id: m.id, text: txt.slice(0, 60), who: m.sender === 'user' ? '你' : nameOf(m.sender) }; renderReply(); var d = $('#gdraft'); if (d) d.focus(); return; }
    if (k === 'copy') { closeSheet(); copy(txt); return; }
    if (k === 'fav') {
      closeSheet();
      loadFav().then(function (F) { var ok = F && F.add({ messageId:m.id, text: txt, from: m.sender === 'user' ? 'me' : 'char', charId: m.sender === 'user' ? '' : m.sender, charName: m.sender === 'user' ? '' : realName(m.sender) + '（' + (S.conv.title || '群組') + '）', at: m.createdAt }); toast(ok ? '已收藏，在「收藏夾」可以看到' : F ? F.lastError || '這則已經收藏過了' : '收藏夾還沒載入'); });
      return;
    }
    if (k === 'pin') {
      var pins = (st(S.conv).pins || []).slice(), on = pins.some(function (p) { return p.id === m.id; });
      pins = on ? pins.filter(function (p) { return p.id !== m.id; }) : [{ id: m.id, text: txt.slice(0, 120), sender: m.sender, at: m.createdAt }].concat(pins).slice(0, 10);
      closeSheet(); saveSettings({ pins: pins }).then(function () { toast(on ? '已取消置頂' : '已置頂到群組上方'); refreshStrip(); }, function (e) { toast(e.message); });
      return;
    }
    if (k === 'mem') {
      var gm = (st(S.conv).groupMemory || []).slice();
      if (gm.length >= 200) { toast('群組記憶已滿，請先整理記憶'); return; }
      if (m.meta?.noMem || m.meta?.visit || m.meta?.recalled || m.deletedAt) { toast('這則訊息不納入記憶'); return; }
      if (gm.some(x=>x.mid===m.id)) { toast('這則訊息已記進群組記憶'); return; }
      gm.push({ id: 'gm' + Date.now().toString(36), kind: 'shared', text: (m.sender === 'user' ? '群主' : realName(m.sender)) + '：' + txt.slice(0, 140), at: Date.now(), src: 'message', mid: m.id });
      closeSheet(); saveSettings({ groupMemory: gm }).then(function () { toast('記進群組記憶了，群裡每個人之後都會記得'); }, function (e) { toast(e.message); });
      return;
    }
    if (k === 'rel') { closeSheet(true); openSearch(keyPhrase(txt)); return; }
    if (k === 'fwd') { forward(txt, m); return; }
    if (k === 'tr') { translate(txt); return; }
    if (k === 'edit') {
      const docs = Array.isArray(m.meta?.files), was = docs ? String(m.meta.caption || '') : m.content;   // 文件訊息只改說明，檔案不動
      sheet(sheetHead(docs ? '編輯說明' : '編輯訊息', '改完 TA 們會看到新的內容') + '<div class="g-sbody"><textarea class="g-ta" data-in="edit" rows="4" maxlength="4000" data-first>' + esc(was) + '</textarea><div class="g-row2"><button type="button" class="g-btn" data-sx="close">取消</button><button type="button" class="g-btn p" data-sx="save">儲存</button></div></div>', '編輯訊息', function (kk) {
        if (kk !== 'save') return; var t = ($('[data-in="edit"]') || {}).value || ''; if (!t.trim() && !docs) { toast('內容不能是空的'); return; }
        if (!valid()) return toast('訊息已有變動，請先核對');
        if (t.trim()===was) return closeSheet();
        if (!confirm('用編輯後的內容覆蓋這則群組訊息？') || !valid()) return;
        const submit=$('[data-sx="save"]'), field=$('[data-in="edit"]');
        submit.disabled=true; field.readOnly=true;
        api('/api/messages/'+mid,{method:'PUT',body:{text:t.trim()}}).then(()=>{
          if (field.isConnected) closeSheet();
          toast('已編輯');
        },e=>{submit.disabled=false; field.readOnly=false; toast(e.message);});
      });
      return;
    }
    if (k === 'recall') { closeSheet(); api('/api/messages/' + mid + '/recall', { body: {} }).then(function () { toast('已撤回'); }, function (e) { toast(e.message); }); return; }
    if (k === 'del') {
      sheet(sheetHead('刪除這則訊息？', '刪了就找不回來') + '<div class="g-sbody"><div class="g-row2"><button type="button" class="g-btn" data-sx="close" data-first>取消</button><button type="button" class="g-btn bad" data-sx="ok">刪除</button></div></div>', '刪除', function (kk) {
        if (kk !== 'ok') return; if (!valid()) return toast('訊息已有變動，請先核對'); closeSheet(); api('/api/messages/' + mid, { method: 'DELETE' }).then(function () { toast('已刪除'); }, function (e) { toast(e.message); });
      });
    }
  }
  function keyPhrase(t) { var runs = String(t).match(/[一-鿿A-Za-z0-9]{2,}/g) || []; runs.sort(function (a, b) { return b.length - a.length; }); var k = runs[0] || String(t).slice(0, 6); return k.slice(0, 8); }
  function copy(t) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t).then(function () { toast('已複製'); }, fb); return; } } catch (e) { /* 略過 */ }
    fb();
    function fb() { var ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast('已複製'); } catch (e) { toast('沒辦法複製'); } ta.remove(); }
  }
  var favP = null;
  function loadFav() {
    if (window.WarmthFavorites) return Promise.resolve(window.WarmthFavorites);
    if (!favP) favP = new Promise(function (res) { var sc = document.createElement('script'); sc.src = 'favorites.js'; sc.onload = function () { res(window.WarmthFavorites || null); }; sc.onerror = function () { res(null); }; document.head.appendChild(sc); });
    return favP;
  }
  // Do not fetch private destinations just to draw the group list.
  async function forward(txt, m) {
    const source=S.conv?.id,owner=W.draftOwner(),request=new AbortController();
    if (!source || !W.isCurrentProfile() || !visible) return;
    const current=()=>visible && S.view==='room' && active(source) && W.isCurrentProfile() &&
      W.draftOwner()===owner && msgById(m.id)===m && !m.meta?.recalled;
    const validate=()=>{
      if (current()) return true;
      closeSheet(true);
      if (W.isCurrentProfile() && W.draftOwner()===owner) toast('訊息或群組已更新，請重新選擇要轉發的內容');
      return false;
    };
    if (!validate()) return;
    const sh=sheet(sheetHead('轉發給…','')+'<div class="g-sbody"><p class="g-empty" role="status">正在取得可轉發的對話…</p></div>','轉發',()=>{});
    const status=$('[role="status"]',sh);
    dismissLookup=()=>request.abort();
    let rooms;
    try {
      const data=await api('/api/core/direct-rooms?view=forward',{signal:request.signal});
      if (!Array.isArray(data?.rooms)) throw Error('missing recipients');
      rooms=data.rooms;
    } catch {
      if (!request.signal.aborted && status.isConnected && validate())
        status.textContent='暫時無法讀取對話，請關閉後重新轉發。';
      return;
    }
    if (request.signal.aborted || !status.isConnected || !validate()) return;
    var targets = rooms.map(function (c) { var ch = S.byId[c.actor]; return { id: c.id, name: c.title, ic: av(ch, 36) }; }).concat(S.groups.filter(function (g) { return !S.conv || g.id !== S.conv.id; }).map(function (g) { return { id: g.id, name: g.title, ic: gIcon(g, 36), grp: true }; }));
    var from = S.conv ? S.conv.title || '群組' : '聊天';
    sheet(sheetHead('轉發給…', '「' + txt.slice(0, 24) + (txt.length > 24 ? '…' : '') + '」') + '<div class="g-sbody"><div class="g-fwlist">' + (targets.length ? targets.map(function (t) { return '<button type="button" class="g-fwi" data-sx="to" data-id="' + esc(t.id) + '">' + t.ic + '<b>' + esc(t.name) + '</b>' + (t.grp ? '<em>群組</em>' : '') + '</button>'; }).join('') : '<p class="g-empty">沒有其他聊天可以轉發</p>') + '</div></div>', '轉發', function (k, b) {
      if (k !== 'to' || !validate()) return;
      var id = b.getAttribute('data-id'), who = m.sender === 'user' ? '我' : realName(m.sender);
      if (!targets.some(t=>t.id===id)) return;
      closeSheet();
      var note = '［轉發自「' + from + '」］' + who + '：';
      (Array.isArray(m.meta && m.meta.files) && !m.local
        ? api('/api/messages/' + encodeURIComponent(m.id) + '/files').then(function (r) { return { text: note + (m.meta.caption || '傳了文件'), files: r.files.map(function (f) { return { name: f.name, kind: f.kind, size: f.size, total: f.total, text: f.text }; }) }; })
        : Promise.resolve({ text: note + txt })).then(function (body) { if (!current()) throw Error('訊息、群組或身分已變更'); return api('/api/conversations/' + encodeURIComponent(id) + '/messages', { body: body }); }).then(function () { toast('已轉發'); }, function (e) { toast('轉發失敗：' + e.message); });
    });
    dismissLookup=()=>request.abort();
  }
  var TL = [['zh-Hant', '繁體中文'], ['en', 'English'], ['ja', '日本語'], ['ko', '한국어'], ['zh-Hans', '简体中文']];
  function translate(txt) {
    var src = /[぀-ヿ]/.test(txt) ? 'ja' : /[가-힯]/.test(txt) ? 'ko' : /[一-鿿]/.test(txt) ? 'zh' : 'en', def = src === 'zh' ? 'en' : 'zh-Hant', result = '';
    var sequence = 0, targetReading;
    def = window.WarmthLanguages?.get('target') || def;
    var go = function (to) {
      var box = $('.g-trres'); if (!box) return;
      $$('[data-sx="to"]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === to)); });
      targetReading?.remove();
      var request = ++sequence;
      result = '';
      var name = (TL.find(function (l) { return l[0] === to; }) || TL[0])[1];
      box.lang = to;
      box.previousElementSibling.textContent = '譯文 · ' + name;
      if (S.mock) { box.innerHTML = '<span class="g-hint">翻譯要用 AI。到「我的 → 連線與服務 → AI 設定」設好就能翻譯。</span>'; return; }
      box.innerHTML = '<span class="g-hint">翻譯中…</span>';
      api('/api/ai/design', { body: { system: '你是專業翻譯。把使用者給的聊天訊息翻譯成' + name + '，保留語氣與表情符號。只輸出譯文。', prompt: Array.from(txt).slice(0, 2000).join(''), maxTokens: 900 } }).then(function (r) {
        if (request !== sequence || box !== $('.g-trres')) return;
        result = String(r && r.text || '').trim();
        box.textContent = result || '（沒有翻出來）';
        if (to === 'ja' && result) targetReading = window.WarmthReading?.(box,result);
      }, function (e) {
        if (request === sequence && box === $('.g-trres')) box.textContent = '翻譯失敗：' + e.message;
      });
    };
    sheet(sheetHead('翻譯') + '<div class="g-sbody"><b>原文</b>' + (Array.from(txt).length > 2000 ? '（AI 僅翻譯前 2000 字）' : '') + '<p class="g-src" style="max-height:22vh;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere" tabindex="0" dir="auto">' + esc(txt) + '</p><div class="g-chips">' + TL.map(function (l) { return '<button type="button" class="g-chip" data-sx="to" data-v="' + l[0] + '">' + l[1] + '</button>'; }).join('') + '</div><b data-tr-label>譯文</b><div class="g-trres" aria-live="polite" dir="auto"></div><div class="g-row2"><button type="button" class="g-btn" data-sx="close">關閉</button><button type="button" class="g-btn p" data-sx="cp">複製譯文</button></div></div>', '翻譯', function (k, b) {
      if (k === 'to') go(b.getAttribute('data-v')); else if (k === 'cp') { if (result) copy(result); else toast('還沒有譯文'); }
    });
    window.WarmthReading?.($('.g-src'),txt);
    go(def);
  }
  // 搜尋（這個群）
  const findText=k=>WarmthI18n.t('find.'+k);
  let visible=false, findSeq=0, pending=null;
  function openSearch(q0) {
    if (!S.conv || !['room','info'].includes(S.view)) return;
    const room=S.conv.id, owner=W.draftOwner(), title=findText('history');
    const sh=sheet(sheetHead(title,S.conv.title||'')+
      '<div class="g-sbody g-history">'+
      '<label class="g-search in">'+ico(I.search)+'<input type="search" maxlength="96" data-in="sq" placeholder="'+esc(findText('search'))+'" aria-label="'+esc(title)+'" enterkeyhint="search" autocomplete="off" data-first></label>'+
      '<label class="g-fld"><span>'+esc(findText('day'))+'</span><input type="date" min="1970-01-01" max="9999-12-31" data-in="sd"></label>'+
      '<button type="button" class="g-btn p g-wide" data-sx="go" disabled>'+esc(findText('search'))+'</button>'+
      '<div class="g-results" aria-live="polite"><p class="g-hint">'+esc(findText('loading'))+'</p></div></div>',title,()=>{});
    const host=$('.g-history',sh);
    let stop;
    const current=()=>host.isConnected && active(room) && visible && W.draftOwner()===owner && W.isCurrentProfile();
    dismissLookup=()=>{stop?.();};
    $('.g-history [data-in=sq]',sh).value=String(q0||'').slice(0,96);
    import('./finder/group.mjs').then(({mountHistory})=>{
      if(!current())return;
      stop=mountHistory({host,room,request:api,active:current,select:found=>{
        if(!current())return;
        closeSheet(true);
        if (S.view==='info'){S.view='room';render();}
        locate(found,++findSeq);
      }});
    }).catch(()=>{
      if(!current())return;
      $('.g-results',host).textContent=findText('failed');
      const button=$('[data-sx=go]',host);
      button.disabled=false;
      button.textContent=findText('retry');
      button.onclick=()=>openSearch($('[data-in=sq]',host).value);
    });
  }
  function showOriginal(record,here){
    const title=findText('older');
    const by=record.sender==='user'?findText('you'):senderLabel(record.sender);
    const sh=sheet(sheetHead(title,by+' · '+WarmthI18n.chatDate(record.createdAt,'detail'))+
      '<div class="g-sbody g-original"><p></p></div>',title,()=>{});
    const node=$('.g-original p',sh);
    node.textContent=record.text;
    let timer;
    const check=async()=>{
      if(!node.isConnected)return;
      try {
        const r=here()&&await api('/api/core/find',{body:{op:'check',tokens:[record.review]}});
        if(!node.isConnected)return;
        if(here()&&r?.current){timer=setTimeout(check,1500);return;}
      }catch{/* Hide the original whenever a fresh permission check fails. */}
      if(node.isConnected){closeSheet(true);toast(findText('expired'));}
    };
    timer=setTimeout(check,1500);
    dismissLookup=()=>{clearTimeout(timer);node.textContent='';};
  }
  async function verifyLookup(token){
    if(!(await api('/api/core/find',{body:{op:'check',tokens:[token]}}))?.current)throw Error('find_changed');
  }
  async function locate({id,mid,review,ready},seq){
    const owner=W.draftOwner();
    const here=()=>visible && seq===findSeq && active(id) && S.view==='room' &&
      owner===W.draftOwner() && W.isCurrentProfile();
    const idle=()=>here() && $('#gsheet').hidden;
    const source=full=>api('/api/core/find',{body:{op:'source',token:review,full}});
    try{
      if(!idle())return;
      if(ready)await verifyLookup(ready);
      if(!idle())return;
      let row=findRow(mid);
      for(let page=0;!row && olderCursor && page<2;page++){
        if(!await loadMsgs(true))break;
        if(!idle())return;
        row=findRow(mid);
      }
      if(!idle())return;
      if(row){
        const verified=await source(false);
        if(!idle())return;
        if(verified.mid!==mid||verified.id!==id)throw Error('find_changed');
        row=findRow(mid);
        if(row && !msgById(mid)?.meta?.recalled){
          STK?.release();
          row.scrollIntoView({block:'center',behavior:'instant'});
          row.classList.add('flash');
          setTimeout(()=>row.classList.remove('flash'),2000);
          return;
        }
      }
      const record=await source(true);
      if(!idle())return;
      if(record.conversationId!==id||record.id!==mid)throw Error('find_changed');
      await verifyLookup(record.review);
      if(idle())showOriginal(record,here);
    }catch{if(idle())toast(findText('expired'));}
  }
  // Inbox navigation uses the normal scheduled-activity path. A search
  // receipt opens a read-only visit and never starts a role's activity.
  async function visitResult(token,initial=false){
    const owner=W.draftOwner(),seq=++findSeq,from=S.view,prior=S.conv?.id;
    const current=()=>visible && seq===findSeq && W.isCurrentProfile() && W.draftOwner()===owner;
    function available(){
      if(!current() || S.view!==from || S.conv?.id!==prior)return false;
      if(!['room','list'].includes(from)||S.reply||!$('#gsheet').hidden){
        toast(findText('editing'));
        return false;
      }
      return true;
    }
    if(!available())return;
    try{
      if(!initial)await loadAll();
      if(!available())return;
      const found=await W.findIntent.resolve(token);
      if(!available())return;
      if(!S.groups.some(room=>room.id===found.id))throw Error('find_changed');
      // A late visit must not navigate to a now hidden room, including a
      // room-title hit (which has no message to revalidate afterwards).
      await verifyLookup(found.ready);
      if(!available())return;
      if(!await openGroup(found.id,'find')||!current()||!active(found.id))return;
      if(found.mid)await locate({id:found.id,mid:found.mid,review:found.review},seq);
      else scrollEnd();
    }catch{if(current())toast(findText('expired'));}
  }

  // ---------- 工具列：接龍、群活動、劇情 ----------
  function startChain() {
    sheet(sheetHead('發起接龍', '大家一人一行接下去') + '<div class="g-sbody"><label class="g-fld"><span>接龍主題</span><input type="text" data-in="ch-t" maxlength="40" placeholder="例如：週五電影鑑賞會想看什麼" data-first></label><label class="g-fld"><span>你的第一筆</span><input type="text" data-in="ch-1" maxlength="60" placeholder="例如：《神隱少女》"></label><button type="button" class="g-btn p g-wide" data-sx="go">發起接龍</button></div>', '接龍', function (k) {
      if (k !== 'go') return;
      var t = (($('[data-in="ch-t"]') || {}).value || '').trim(), first = (($('[data-in="ch-1"]') || {}).value || '').trim();
      if (!t) { toast('寫一下接龍主題'); return; }
      var chains = (st(S.conv).chains || []).map(function (c) { return Object.assign({}, c, { closed: true }); });
      var ch = { id: 'ch' + Date.now().toString(36), title: t, at: Date.now(), items: first ? [{ who: 'user', text: first }] : [], closed: false };
      chains.unshift(ch);
      closeSheet();
      saveSettings({ chains: chains.slice(0, 20) }).then(function () {
        refreshStrip();
        return groupEvent('群主發起了接龍「' + t + '」' + (first ? '，自己先寫了「' + first + '」' : '') + '。想參加的成員各自回覆一行，格式「接龍：你的內容」，內容要符合自己的個性。', '你發起了接龍「' + t + '」');
      }).catch(function (e) { toast(e.message); });
    });
  }
  function chainSheet(id) {
    var ch = (st(S.conv).chains || []).filter(function (c) { return c.id === id; })[0]; if (!ch) return;
    sheet(sheetHead('接龍', ch.title) + '<div class="g-sbody"><ol class="g-chain">' + (ch.items.length ? ch.items.map(function (it, i) { return '<li><i>' + (i + 1) + '</i><b>' + esc(it.who === 'user' ? '你' : nameOf(it.who)) + '</b><span>' + esc(it.text) + '</span></li>'; }).join('') : '<li class="g-hint">還沒有人接</li>') + '</ol>' +
      (ch.closed ? '<p class="g-hint">這個接龍已經結束</p>' : '<label class="g-fld"><span>加一筆</span><input type="text" data-in="ch-add" maxlength="60"></label><div class="g-row2"><button type="button" class="g-btn" data-sx="end">結束接龍</button><button type="button" class="g-btn p" data-sx="add">接上</button></div>') + '</div>', '接龍', function (k) {
      var chains = (st(S.conv).chains || []).slice(), i = chains.findIndex(function (c) { return c.id === id; }); if (i < 0) return;
      if (k === 'add') { var t = (($('[data-in="ch-add"]') || {}).value || '').trim(); if (!t) return; chains[i] = Object.assign({}, chains[i], { items: chains[i].items.concat([{ who: 'user', text: t }]) }); closeSheet(); saveSettings({ chains: chains }).then(function () { refreshStrip(); send('接龍：' + t); }); }
      if (k === 'end') { chains[i] = Object.assign({}, chains[i], { closed: true }); closeSheet(); saveSettings({ chains: chains }).then(function () { refreshStrip(); toast('接龍結束了'); }); }
    });
  }
  // AI 回的「接龍：…」自動接到進行中的接龍
  function captureChain(m) {
    if (!S.conv || m.sender === 'user' || m.sender === 'system') return;
    var mm = String(m.content || '').match(/^接龍[:：]\s*(.{1,60})/); if (!mm) return;
    var chains = (st(S.conv).chains || []).slice(), i = chains.findIndex(function (c) { return !c.closed; }); if (i < 0) return;
    if (chains[i].items.some(function (x) { return x.who === m.sender; })) return;
    chains[i] = Object.assign({}, chains[i], { items: chains[i].items.concat([{ who: m.sender, text: mm[1].trim() }]) });
    saveSettings({ chains: chains }).then(refreshStrip).catch(function () {});
  }
  function startActivity() {
    var kinds = ['一起看電影', '讀書會', '深夜聊天', '桌遊之夜', '散步拍照', '自訂'];
    sheet(sheetHead('發起群活動', '大家會一起討論怎麼安排') + '<div class="g-sbody"><div class="g-chips">' + kinds.map(function (k, i) { return '<button type="button" class="g-chip" data-sx="kind" data-v="' + k + '" aria-pressed="' + (i === 0) + '">' + k + '</button>'; }).join('') + '</div><label class="g-fld"><span>活動名稱</span><input type="text" data-in="ac-t" maxlength="30" value="一起看電影"></label><label class="g-fld"><span>時間與說明（選填）</span><input type="text" data-in="ac-d" maxlength="80" placeholder="例如：星期五晚上八點，片單大家投票"></label><button type="button" class="g-btn p g-wide" data-sx="go">發起</button></div>', '群活動', function (k, b) {
      if (k === 'kind') { $$('[data-sx="kind"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); var v = b.getAttribute('data-v'); $('[data-in="ac-t"]').value = v === '自訂' ? '' : v; return; }
      if (k !== 'go') return;
      var t = (($('[data-in="ac-t"]') || {}).value || '').trim(), dsc = (($('[data-in="ac-d"]') || {}).value || '').trim(); if (!t) { toast('寫一下活動名稱'); return; }
      var acts = (st(S.conv).activities || []).slice(); acts.unshift({ id: 'ac' + Date.now().toString(36), title: t, desc: dsc, at: Date.now() });
      closeSheet();
      saveSettings({ activities: acts.slice(0, 50) }).then(function () {
        return groupEvent('群主發起了群活動「' + t + '」' + (dsc ? '：' + dsc : '') + '。成員們各自表態要不要參加、提出想法，像真的在約一樣。', '你發起了群活動「' + t + '」');
      }).then(function () { toast('活動已發起'); }, function (e) { toast(e.message); });
    });
  }
  function storyBeat() {
    sheet(sheetHead('推進劇情', '寫一句接下來發生的事，TA 們會照自己的個性反應') + '<div class="g-sbody"><textarea class="g-ta" data-in="sb" rows="3" maxlength="300" placeholder="例如：燈塔的燈忽然熄了，遠處傳來潮聲" data-first></textarea><div class="g-chips">' + ['忽然停電了', '有人敲門', '下起大雨', '收到一封匿名信', '找到一張舊地圖'].map(function (x) { return '<button type="button" class="g-chip" data-sx="pick" data-v="' + x + '">' + x + '</button>'; }).join('') + '</div><button type="button" class="g-btn p g-wide" data-sx="go">讓事情發生</button></div>', '推進劇情', function (k, b) {
      if (k === 'pick') { $('[data-in="sb"]').value = b.getAttribute('data-v'); return; }
      if (k !== 'go') return;
      var t = (($('[data-in="sb"]') || {}).value || '').trim(); if (!t) { toast('寫一句會發生的事'); return; }
      closeSheet();
      groupEvent('劇情事件：' + t + '。用群像劇情的方式演出：場景與動作寫在（括號）裡，每個人照自己的個性反應，不要替使用者決定行動。', '✦ ' + t).catch(function (e) { toast(e.message); });
    });
  }

  // ---------- 事件 ----------
  document.addEventListener('click', function (e) {
    var sx = e.target.closest && e.target.closest('[data-sx]');
    if (sx && $('#gsheet').contains(sx)) { var k = sx.getAttribute('data-sx'); if (k === 'close') { closeSheet(); return; } if (sheetOn) sheetOn(k, sx, e); return; }
    var b = e.target.closest && e.target.closest('[data-g]'); if (!b) return;
    var a = b.getAttribute('data-g');
    if (window.GR && GR.onClick && GR.onClick(a, b, e)) return;
    if (a === 'earlier') {
      b.disabled = true; b.textContent = '讀取中…';
      loadMsgs(true).finally(() => { b.disabled = false; b.textContent = '載入較早的訊息'; });
      return;
    }
    if (a === 'exit') { W.back(); return; }
    if (a === 'fwd-open') { openFwd(msgById(b.getAttribute('data-id'))); return; }
    if (a === 'new') { cd = newDraft(); S.view = 'create'; render(); return; }
    if (cd?.busy && S.view==='create')return;
    if (a === 'cancel-new') { cd = null; S.view = 'list'; render(); updateGroups(2); return; }
    if (cd && /^c-/.test(a)) {
      readDraft();
      if(a==='c-pick'||a==='c-all'){cd.greet=false;cd.first=null;}
      if (a === 'c-pick') { var id = b.getAttribute('data-id'), ix = cd.members.indexOf(id); if (ix >= 0) cd.members.splice(ix, 1); else if (!S.byId[id]?.available)toast(startLabel('blocked')); else if (cd.members.length < 12) cd.members.push(id); else toast('最多 12 位'); }
      else if (a === 'c-all') { var all = S.chars.slice(0, 12).map(function (c) { return c.id; }); cd.members = cd.members.length === all.length ? [] : all; }
      else if (a === 'c-next') { if (cd.step === 1 && cd.members.length < 2) { toast('至少選 2 位角色'); return; } cd.step = Math.min(4, cd.step + 1); if (cd.step === 3 && !cd.tags.length) cd.tags = (TYPES.filter(function (x) { return x.id === cd.type; })[0] || TYPES[0]).tags.slice(0, 2); render(); $('.g-scroll') && ($('.g-scroll').scrollTop = 0); return; }
      else if (a === 'c-prev') { cd.step = Math.max(1, cd.step - 1); render(); return; }
      else if (a === 'c-ties'){editTies(true);return;}
      else if (a === 'c-quick') { create(true); return; }
      else if (a === 'c-create') { create(false); return; }
      else if (a === 'c-type') { cd.type = b.getAttribute('data-v'); cd.tags = []; if (cd.type === 'story') cd.mode = 'story'; }
      else if (a === 'c-av') cd.avatar = b.getAttribute('data-v');
      else if (a === 'c-emo') cd.emoji = b.getAttribute('data-v');
      else if (a === 'c-theme') cd.theme = b.getAttribute('data-v');
      else if (a === 'c-theme-own') cd.themeOwn = b.getAttribute('data-v') === '1';
      else if (a === 'c-tag') { var tg = b.getAttribute('data-v'), ti = cd.tags.indexOf(tg); if (ti >= 0) cd.tags.splice(ti, 1); else cd.tags.push(tg); }
      else if (a === 'c-priv') cd.privacy = b.getAttribute('data-v');
      else if (a === 'c-mode') {cd.mode=b.getAttribute('data-v');if(cd.mode==='mention')cd.greet=false;}
      else if (a === 'c-greet')cd.greet=!cd.greet;
      else if (a === 'c-shared') cd.shared = !cd.shared;
      else if (a === 'c-act') cd.act = !cd.act;
      if(a==='c-pick'||a==='c-all')cd.roomTies=cd.roomTies.filter(t=>cd.members.includes(t.from)&&(t.to==='user'||cd.members.includes(t.to)));
      rerenderKeep(); return;
    }
    if (a === 'open') { openGroup(b.getAttribute('data-id')); return; }
    if (a === 'list') { S.view = 'list'; S.conv = null; render(); updateGroups(2); return; }
    if (a === 'send') { send(); return; }
    if (a === 'unreply') { retries.delete(S.conv?.id); clearReply(); return; }
    if (a === 'ai') { W.go('AI.html', b); return; }
    if (a === 'stop') { finishReveal(); api('/api/generation/stop', { body: { conversationId: S.conv?.id } }).then(function (r) { toast(r && r.stopped ? '已停止這次回覆' : 'TA 們已經說完了'); }); return; }
    if (a === 'l-filter') { S.lf = b.getAttribute('data-v'); render(); var on = $('[data-g="l-filter"][aria-pressed="true"]'); if (on) on.focus({ preventScroll: true }); return; }
    if (a === 'atmenu') { var m = $('#gment'); $('#gtools').hidden = true; if (m) m.hidden = !m.hidden; return; }
    if (a === 'tools') { var tl = $('#gtools'); $('#gment').hidden = true; if (tl) tl.hidden = !tl.hidden; b.classList.toggle('on', !tl.hidden); return; }
    if (a === 'at') {
      var ta = $('#gdraft'), nm = b.getAttribute('data-id') === '*' ? '所有人' : (memberLabels(S.conv)?.mentionLabel(b.dataset.id)||nameOf(b.dataset.id));
      if (ta) {
        var start = ta.selectionStart ?? ta.value.length, end = ta.selectionEnd ?? start;
        var mention = '@' + nm + ' ';
        if (ta.value.length - (end - start) + mention.length > ta.maxLength) {
          toast('已達訊息長度上限，請先分段');
          return;
        }
        ta.setRangeText(mention, start, end, 'end');
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        ta.focus();
      }
      $('#gment').hidden = true; return;
    }
    if (a === 'search') { if ($('#gtools')) $('#gtools').hidden = true; openSearch(''); return; }
    if (a === 't-photo') { var fi = $('[data-in="t-file"]'); if (fi) fi.click(); return; }
    if (a === 't-rp') { $('#gtools').hidden = true; gpSheet(); return; }
    if (a === 'gfile') { openFiles(msgById(b.getAttribute('data-id'))); return; }
    if (a === 'gp') { gpDetail(b.getAttribute('data-id')); return; }
    if (a === 't-chain') { $('#gtools').hidden = true; startChain(); return; }
    if (a === 'chain') { chainSheet(b.getAttribute('data-id')); return; }
    if (a === 't-act') { $('#gtools').hidden = true; (window.GR.newActivity || startActivity)(); return; }   // K2：group-info.js 的版本多了開始時間
    if (a === 't-story') { $('#gtools').hidden = true; storyBeat(); return; }
    if (a === 't-sing') { $('#gtools').hidden = true; try { var Y = window.top.YWSing; if (Y) Y.open({ characterId: S.conv.members[0] }); else toast('唱歌功能還沒載入'); } catch (er) { toast('唱歌功能還沒載入'); } return; }
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.matches('[data-in="c-file"]') && t.files && t.files[0]) { readDraft(); toast('上傳中…'); uploadImage(t.files[0]).then(function (u) { cd.image = u; cd.avatar = 'image'; rerenderKeep(); toast('圖片已上傳'); }, function (er) { toast(er.message); }); return; }
    if (t.matches('[data-in="t-file"]') && t.files && t.files[0]) { $('#gtools').hidden = true; toast('傳送照片中…'); sendImage(t.files[0]); t.value = ''; return; }
  });
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'gdraft') {
      if (t===document.getElementById('gdraft') && S.conv && S.view==='room') {
        retries.delete(S.conv.id);
        if (editDraft(t.value)) autosize(t);
      }
      return;
    }
    if (t.matches('[data-in="lq"]')) {
      S.q=t.value.trim();
      if (!composingList && !e.isComposing) filterGroups();
      return;
    }
    if (t.matches('[data-in="cq"]') && cd) { cd.q = t.value.trim(); var pos2 = t.selectionStart; rerenderKeep(); var ni2 = $('[data-in="cq"]'); if (ni2) { ni2.focus(); try { ni2.setSelectionRange(pos2, pos2); } catch (er) { /* 略過 */ } } }
  });
  document.addEventListener('keydown', function (e) {
    var t = e.target;
    if (t.id === 'gdraft' && e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); send(); return; }
    if (t.matches && t.matches('[data-in="c-tagnew"]') && e.key === 'Enter' && cd) { e.preventDefault(); var v = t.value.trim().replace(/^#/, ''); if (v && cd.tags.indexOf(v) < 0 && cd.tags.length < 8) { readDraft(); cd.tags.push(v); rerenderKeep(); } return; }
    if (e.key === 'Escape' && !$('#gsheet').hidden) closeSheet();
  });

  // ---------- 提示音 ----------
  function toneEnabled(kind) { return !!kind && kind!=='none'; }
  function toneContext() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC || S.view==='retired') return;
      if (!tone.c || tone.c.state==='closed') tone.c=new AC();
      if (tone.c.state!=='running') tone.c.resume().catch(()=>{});
      return tone.c;
    } catch { /* Audio unavailable: keep the text path usable. */ }
  }
  function releaseTone() {
    const c=tone.c;
    if (!c) return;
    tone.c=null;
    try { if (c.state!=='closed') c.close().catch(()=>{}); } catch {}
  }
  window.addEventListener('pagehide',releaseTone);
  window.addEventListener('wos:park',releaseTone);
  function tone(kind) {
    if (!toneEnabled(kind)) return;
    try {
      const c=toneContext(); if (!c) return;
      var notes = { crystal: [1568, 2093], bell: [880, 1320], soft: [660, 990], wood: [523, 784] }[kind] || [880, 1320];
      notes.forEach(function (f, i) { var o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + i * 0.09; o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.12, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.5); o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0 + 0.55); });
    } catch (e) { /* 略過 */ }
  }

  // ---------- 共用給 group-info.js ----------
  window.GR = window.GR || {};
  Object.assign(window.GR, {
    S: S, TYPES: TYPES, THEMES: THEMES, MODES: MODES, PRIVACY: PRIVACY, EMO: EMO, I: I,
    $: $, $$: $$, esc: esc, api: api, toast: toast, ico: ico, av: av, gIcon: gIcon, st: st, theme: ownTheme, tint: theme, lookPick: lookPick, owns: g => !follows(g), typeOf: typeOf, groupNo: groupNo,
    nameOf: nameOf, realName: realName, render: render, bar: bar, backBtn: backBtn, sw: sw, sheet: sheet, closeSheet: closeSheet, sheetHead: sheetHead,
    onSheetDismiss:cleanup=>{ dismissLookup=cleanup; },
    groupTurns:()=>readTurns(), editTies:()=>editTies(false), saveSettings: saveSettings, addHistory: addHistory, groupEvent: groupEvent, loadAll: loadAll, loadMsgs: loadMsgs, findRow: findRow, repaintMsgs: repaintMsgs,
    docHost: docHost, sendFiles: sendFiles, uploadImage: uploadImage, openSearch: openSearch, openGroup: openGroup, editDraft: editDraft, refreshDraft: function () { autosize($('#gdraft')); }, send: send, tone: tone, annTop: annTop, dayLabel: dayLabel, hm: hm, copy: copy
  });

  // 換了聊天主題、氣泡、日夜：正在看的那一頁就地換（固定用自己顏色的群不動）
  if (LK) LK.on(function () {
    if (S.view === 'info' || S.view === 'create') { if (cd && S.view === 'create') readDraft(); rerenderKeep(); return; }
    if (S.view !== 'room' || !follows(S.conv)) return;
    var box = $('#gmsgs'); if (!box) return;
    box.setAttribute('data-shape', LK.shape()); box.__messages = null; repaintMsgs();
  });

  if (!W || !W.api) { $('#gview').innerHTML = '<p class="g-empty" style="margin-top:120px">請從 WARMTH OS 打開群聊</p>'; return; }
  W.on(function (ev) {
    if (!ev) return;
    var cid = ev.conversationId || (ev.message && ev.message.conversationId);
    if (receipts.size && ev.type==='message' && ev.message?.sender==='user' &&
        ev.message.id && cid===ev.message.conversationId && ev.message.meta?.operationId)
      received(cid,ev.message.meta.operationId);
    if (S.view==='list') {
      if (ev.type==='refresh') {
        if (!ev.scope || ['all','characters','conversations','providers','group_members','core'].includes(ev.scope)) updateGroups(2);
      } else if (ev.type==='group_index') {
        updateGroups(1);
      } else if (['message','message_update','messages_removed','inbox_read'].includes(ev.type)) {
        const checkpoint=ev.type==='message_update' && ev.generation && !ev.message?.meta?.edited && !ev.message?.meta?.recalled;
        if (!checkpoint && (ev.roomType==='group' || S.groups.some(g=>g.id===cid))) updateGroups(1);
      }
      return;
    }
    if (ev.type === 'refresh' && ev.reconnected && ev.scope === 'conversations' && S.conv) {
      if (ev.session) {
        stopGenerationRead(false);
        S.generating=ev.session.groups.includes(S.conv.id);
        S.typing=Object.create(null);
        for (const turn of ev.session.typing)
          if (turn.conversationId===S.conv.id && turn.waiting) S.typing[turn.sender]=true;
        if (showingRoom()) repaintMsgs(true); else dirtyRoom = true;
      } else readGeneration(S.conv.id);
      reconcileRoom();
      return;
    }
    if (!S.conv || cid !== S.conv.id) return;
    if (ev.type === 'group_generation') {
      stopGenerationRead(false);
      S.generating=!!ev.on;
      if(!S.generating)S.typing={};
      if(showingRoom())repaintMsgs(true); else dirtyRoom = true;
      return;
    }
    if (ev.type === 'message' && ev.message) {
      var m = ev.message; if (m.kind === 'tool' || m.kind === 'thinking') return;
      if (S.msgs.some(function (x) { return x.id === m.id; })) return;
      if (m.sender === 'user') {
        const op=m.meta?.operationId;
        const li=S.msgs.findIndex(x=>op ? (x.local || x.localNotice) && x.operationId===op : x.local && !x.operationId && x.content===m.content);
        if (li>=0) { replaceLine(li,m); return; }
      }
      if (m.sender !== 'user') { S.typing[m.sender] = false; if (showingRoom() && m.sender !== 'system' && !(m.meta && m.meta.gcall) && !st(S.conv).dnd) tone(st(S.conv).tone || ''); captureChain(m); }
      S.msgs.push(m);
      if (showingRoom() && !dirtyRoom) { if (STK && m.sender !== 'user') STK.added(1); appendLine(m); }
      else { if (m.sender !== 'user') pendingCount++; queueRoom(); }
    } else if (ev.type === 'message_update' && ev.message) {
      historyRead?.edits.set(ev.message.id,ev.message);
      const index=S.msgs.findIndex(x=>x.id===ev.message.id);
      if(index>=0) replaceLine(index,ev.message);
    } else if (ev.type === 'typing') {
      stopGenerationRead(false);
      if (!!S.typing[ev.sender] === !!ev.on) return;
      S.typing[ev.sender] = !!ev.on;
      if (showingRoom()) repaintMsgs(true); else dirtyRoom = true;
    } else if (ev.type === 'messages_removed') removeMessages(ev.ids);
  });
  // 從群通話回來：「還沒掛斷」的提示跟著換
  function refreshCall() {
    const html=YWGroupCall.strip(S.conv.id),old=$('.g-callbar'),room=$('.g-roombar');
    if(old)old.outerHTML=html;
    else if(html&&room){
      const box=$('.g-strip');
      if(box)box.insertAdjacentHTML('afterbegin',html);
      else room.insertAdjacentHTML('afterend','<div class="g-strip">'+html+'</div>');
    }
    const box=$('.g-strip');if(box&&!box.children.length)box.remove();
  }
  W.onVisibility(show=>{
    visible=show;
    if(!show){
      stopHistory(true);
      stopList();
      ++findSeq;
      pending=null;
      if(dismissLookup)closeSheet(true);
      return;
    }
    if(S.loading||S.view==='retired')return;
    if(S.view==='list')updateGroups(retryIndex?2:0);
    if(S.view==='room'){resumeRoom();batches?.queue();}
    if(S.view==='room'&&S.conv&&window.YWGroupCall)refreshCall();
    const token=pending||W.findIntent?.take();
    pending=null;
    if(token)visitResult(token);
  });
  W.onOwnerChange(()=>{
    ++indexVersion;
    stopHistory(false);
    stopList();
    changes=0;
    releaseTone();
    ++findSeq;
    pending=null;
    cd=null;
    retries.clear(); receipts.clear();
    S.conv=null;S.chars=[];S.groups=[];S.byId={};S.msgs=[];S.reply=null;S.draft='';
    S.view='retired';
    disconnectBatches();
    closeSheet();
    $('#gview').textContent=startLabel('owner');
  });
  function enterGroups() {
    if(S.view==='retired'||!W.isCurrentProfile())return;
    var want = null; try { want = sessionStorage.getItem('warmth.group.open'); sessionStorage.removeItem('warmth.group.open'); } catch (e) { want = null; }
    var pre = null; try { pre = sessionStorage.getItem('warmth.group.new'); sessionStorage.removeItem('warmth.group.new'); } catch (e) { pre = null; }
    const token=W.findIntent?.take();
    if(token){
      render();
      if(visible)visitResult(token,true);
      else pending=token;
    }
    else if(new URLSearchParams(location.search).get('new')==='1'){cd=newDraft();S.view='create';render();}
    else if (want && S.groups.some(function (g) { return g.id === want; })) openGroup(want);
    else if (pre && S.byId[pre]?.available) { cd = newDraft(); cd.members = [pre]; S.view = 'create'; render(); }
    else render();
  }
  function groupLoadFailed() {
    if (S.view==='retired'||!W.isCurrentProfile()) return;
    const host=$('#gview');
    host.innerHTML='<div class="g-card g-empty" role="alert"><p>讀不到群組資料，請確認連線後再試。</p><button type="button" class="g-btn p" data-room-reload>重新載入</button></div>';
    const retry=host.querySelector('[data-room-reload]');
    retry.onclick=function () {
      if(retry.disabled||S.view==='retired'||!W.isCurrentProfile())return;
      retry.disabled=true;
      retry.textContent='載入中…';
      loadAll().then(enterGroups,groupLoadFailed);
    };
  }
  loadAll().then(enterGroups,groupLoadFailed);
})();
