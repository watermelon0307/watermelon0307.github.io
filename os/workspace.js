/* 個人工作空間（os/Workspace.html 的邏輯，2026-12-17）
   每一塊各自讀、各自失敗：一塊讀不到只在那一塊說原因，其他照常。不放範例資料，空的寫真的原因和真的去處。
   讀的地方（都是既有的，不另存第二份）：
     今天            GET /api/life/today（喝水、運動、每日小事）；「喝一杯」＝POST /api/life/trackers {kind:'water'}（跟舊版生活頁同一支，喝滿 8 杯時主要陪伴的 TA 會說一句）
     待辦            os/todo-core.js（和設定 › 待辦與行事曆同一份：/api/todos 的讀、加、勾，TA 幫你加的寫法）；刪除與完整清單在設定那一頁
     接下來 7 天     GET /api/life/calendar（今天起 7 天；你的安排：todo,plan,reminder,date,birthday,anniversary,event）；每一筆標 API 給的 label；
                     另外疊上聊天室裡和朋友約好的（os/social/agenda.mjs，src＝room，只畫在這一頁）
     TA 的提醒       GET /api/life/plans（你請 TA 盯的監督計畫）＋行事曆的 reminder（TA 在聊天裡答應的提醒，還沒到的）
     日記            GET /api/life/journal?month=、PUT /api/life/journal/:date {note}（只改這一天的文字，貼紙不動）
     心情            os/mood-store.js（warmth.mood.v1；上鎖的那天不顯示那句話）
     釘選            備忘錄（warmth.notes；點了寫 sessionStorage warmth.notes.open 在備忘錄打開那一則；上鎖的不列）＋待辦（/api/todos 的 id）
     時光研究所      localStorage warmth.timelab.v1，唯讀（App 第一次打開時自己放的任務標「範例」：建立時間等於存檔建立時間）
     檔案            備忘錄、手帳（warmth.diary）、相簿（os/album-store.js 的 IndexedDB，只算張數，私密的不算）既有項目的索引，點了在原本的 App 打開
     布局            外殼的 WarmthOS.workspaces()／openWorkspace(name)（和 ◫ 布局對話框、手機多工切換器同一份工作區）
     TA 讀得到什麼   GET／PUT /api/life/share {todos, plans, journal, mood}（設定 › 待辦與行事曆的開關＝這裡的「待辦」）
   這一頁自己的資料：localStorage「warmth.workspace.v1」＝{ v:1, pins:[{type:'note'|'todo', ref, at}], scratch, layout:{ hidden:[區塊] }, updatedAt }。
     yw-idn.js 依身分分開（小號是 idn:<id>:warmth.workspace.v1），只有釘選跟著雲端存檔。隨手記、排版和故障備份只在這台裝置。釘選最多 24 項、隨手記最多 2000 字，滿了照實說。
     讀不懂的存檔先整份另存 warmth.workspace.v1.bak 再重來；不認得的欄位原樣留著。每次寫都先重讀一次再改（別的分頁改過的不會被蓋掉）。
     舊的 warmth.local.workspace.*（外殼的布局範本）完全不動。 */
(function () {
  'use strict';
  const W = window.WOS || null;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = (m) => { try { if (W && W.toast) W.toast(m); } catch (e) { /* 略過 */ } };
  const live = () => !!(W && W.live);
  const api = (p, o) => (live() ? W.api(p, o) : Promise.reject(new Error('要從餘溫主畫面打開才讀得到')));
  const msg = (e, f) => String((e && e.message) || f || '讀不到').slice(0, 120);
  const enc = encodeURIComponent;
  const TC = window.YWTodoCore, MS = window.YWMoodStore;
  const KEY = 'warmth.workspace.v1', PIN_MAX = 24, SCRATCH_MAX = 2000, WEEK_SRC = 'todo,plan,reminder,date,birthday,anniversary,event';
  const initialOwner = W?.draftOwner?.();
  const valid = () => !retired && W?.isCurrentProfile?.() !== false && W?.draftOwner?.() === initialOwner;
  let retired = false;

  /* ───────── 圖示（1.6 細線） ───────── */
  const P = {
    check: 'M5.5 12.5l4 4 9-9', pin: 'M9 4.5h6l-1 5 3 3H7l3-3zM12 12.5v7', list: 'M9 7h10M9 12h10M9 17h10M5 7h.01M5 12h.01M5 17h.01',
    cal: 'M5 6.5h14a1.5 1.5 0 0 1 1.5 1.5v10.5A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5V8A1.5 1.5 0 0 1 5 6.5zM3.5 11h17M8.5 4v4.5M15.5 4v4.5',
    bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4', book: 'M5 5.5A2 2 0 0 1 7 4h12v14H7a2 2 0 0 0-2 2zM5 20V5.5M9 8h6',
    heart: 'M12 19.5s-7-4.4-7-9.6A3.9 3.9 0 0 1 12 7.6a3.9 3.9 0 0 1 7 2.3c0 5.2-7 9.6-7 9.6z', pen: 'M4 20l4-1 10.5-10.5a2.1 2.1 0 0 0-3-3L5 16l-1 4zM13.5 6.5l3 3',
    flask: 'M9.5 3.5h5M10.5 3.5v5.2L5.6 17a2.4 2.4 0 0 0 2.1 3.5h8.6a2.4 2.4 0 0 0 2.1-3.5l-4.9-8.3V3.5M7.7 13.5h8.6',
    folder: 'M3.5 7a1.5 1.5 0 0 1 1.5-1.5h4.5l2 2H19a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 19.5H5A1.5 1.5 0 0 1 3.5 18z',
    grid: 'M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z', eye: 'M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12zM12 14.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6z',
    right: 'M9.5 6l6 6-6 6', plus: 'M12 5v14M5 12h14', drop: 'M12 3.5c3.5 4.4 6 7.7 6 10.6a6 6 0 0 1-12 0c0-2.9 2.5-6.2 6-10.6z',
    run: 'M13.5 5.5a1.6 1.6 0 1 0 0-.01M9 20l2.5-5 2.5 2V21M7 12l3-3.5 3.5 1 2 3 3 .5', spark: 'M12 4.5l1.6 4.4 4.4 1.6-4.4 1.6L12 16.5l-1.6-4.4-4.4-1.6 4.4-1.6z',
    note: 'M6 3.5h12v17H6zM9 8h6M9 12h6M9 16h3.5', photo: 'M4 6.5h16v11H4zM4 15l4.5-4.5 4 4 2.5-2.5L20 17M15.5 9.5h.01', lock: 'M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9h-13z',
    x: 'M7 7l10 10M17 7L7 17'
  };
  const svg = (k) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + (P[k] || P.list) + '"/></svg>';
  const tag = (t, kind) => '<span class="ws-tag"' + (kind ? ' data-k="' + kind + '"' : '') + '>' + esc(t) + '</span>';

  /* ───────── 日期 ───────── */
  const p2 = (n) => (n < 10 ? '0' : '') + n;
  const ymdOf = (d) => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const WD = '日一二三四五六';
  const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
  const addDays = (d, k) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + k);
  const hm = (t) => { const d = new Date(t); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
  const mdOf = (s) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? (+m[2]) + '/' + (+m[3]) : s; };

  /* ───────── 這一頁自己的存檔 ───────── */
  const blank = () => ({ v: 1, pins: [], scratch: '', layout: { hidden: [] }, updatedAt: 0 });
  let docIssue = '';
  const messages = {
    read: '這台裝置的儲存讀不到，釘選與隨手記這次存不起來。',
    format: '工作空間的存檔讀不懂，已另存一份（warmth.workspace.v1.bak），這裡從空的開始。',
    protected: '無法保留完整備份，原存檔保持不動。本次變更沒有存起來。',
    version: '工作空間的存檔格式不相容，已保留原檔。本次變更沒有存起來。',
    changed: '工作空間剛在別處更新，本次變更沒有存起來。'
  };
  function compatible(d) {
    if (d?.v !== 1 || (d.scratch !== undefined && typeof d.scratch !== 'string')) return false;
    if (d.pins !== undefined) {
      const pin = p => ['note','todo'].includes(p?.type) && typeof p.ref === 'string' && p.ref;
      if (!Array.isArray(d.pins) || !d.pins.every(pin)) return false;
    }
    if (d.layout === undefined) return true;
    if (!d.layout || typeof d.layout !== 'object' || Array.isArray(d.layout)) return false;
    const {hidden} = d.layout;
    return hidden === undefined || (Array.isArray(hidden) && hidden.every(x => typeof x === 'string'));
  }
  function readDoc() {
    let raw;
    docIssue = '';
    try { raw = localStorage.getItem(KEY); }
    catch (_) { docIssue = 'read'; return {doc:blank()}; }
    if (raw == null) return {doc:blank(),raw};
    let d;
    try { d = JSON.parse(raw); }
    catch (_) {
      // 已有別份備份，或寫入後無法逐字讀回時，不可把原檔當成空白。
      docIssue = 'protected';
      try {
        const bak = KEY + '.bak';
        if (valid() && localStorage.getItem(bak) == null) localStorage.setItem(bak,raw);
        if (localStorage.getItem(bak) === raw) docIssue = 'format';
      } catch (_) {}
      return {doc:blank(),raw};
    }
    // 舊版不理解的欄位原樣保留。不支援的版本或資料型別不可降級寫回。
    if (!compatible(d)) {
      docIssue = 'version';
      return {doc:blank(),raw};
    }
    d.pins ??= [];
    d.scratch ??= '';
    d.layout ??= {};
    d.layout.hidden ??= [];
    return {doc:d,raw};
  }
  const blocked = () => !!docIssue && docIssue !== 'format';
  function mutate(fn) {
    if (!valid()) return {ok:false,text:'帳號已切換'};
    const {doc:d,raw} = readDoc();
    if (blocked()) return {ok:false,text:messages[docIssue]};
    const r = fn(d);
    if (r?.ok === false) { S.doc = d; return r; }
    if (!r?.unchanged) {
      d.updatedAt = Date.now();
      try {
        if (!valid()) return {ok:false,text:'帳號已切換'};
        if (localStorage.getItem(KEY) !== raw) return {ok:false,text:messages.changed};
        const next = JSON.stringify(d);
        localStorage.setItem(KEY,next);
        if (localStorage.getItem(KEY) !== next) return {ok:false,text:messages.changed};
      } catch (_) { return {ok:false,text:'這台裝置無法寫入或核對存檔，請檢查儲存空間。'}; }
    }
    S.doc = d;
    docIssue = '';
    updateNotice();
    return {ok:true};
  }

  /* ───────── 狀態 ───────── */
  const S = {
    doc: readDoc().doc, today: null, todos: null, names: {}, week: null, weekDay: 0, remind: null, journal: null, share: null, layouts: null,
    files: null, album: null, todoBusy: Object.create(null), todoInput: '', addOpen: false, jText: null, jSaved: 0, jBusy: false, shareBusy: '', chars: null
  };
  const BLOCKS = [
    ['todos', '待辦', 'check'], ['pins', '釘選', 'pin'], ['week', '接下來 7 天', 'cal'], ['remind', 'TA 的提醒', 'bell'],
    ['journal', '今天的日記', 'book'], ['mood', '心情', 'heart'], ['scratch', '隨手記', 'pen'], ['timelab', '時光研究所', 'flask'],
    ['files', '檔案', 'folder'], ['layouts', '布局', 'grid'], ['share', 'TA 讀得到什麼', 'eye']
  ];
  const shown = (k) => S.doc.layout.hidden.indexOf(k) < 0;
  const jobs = {};
  function guard(k) { const n = (jobs[k] || 0) + 1; jobs[k] = n; return () => jobs[k] === n && valid(); }

  /* ───────── 外框 ───────── */
  function frame() {
    const g = $('ws-grid');
    g.innerHTML = BLOCKS.filter((b) => shown(b[0])).map((b) => '<section class="ws-card" data-block="' + b[0] + '" aria-labelledby="ws-h-' + b[0] + '"><header class="ws-ch"><span class="ws-ic">' + svg(b[2]) + '</span><h2 id="ws-h-' + b[0] + '">' + esc(b[1]) + '</h2><span class="ws-ch-r" data-r="' + b[0] + '"></span></header><div class="ws-cb" data-b="' + b[0] + '"></div></section>').join('') +
      (S.doc.layout.hidden.length ? '<p class="ws-foot">收起了 ' + S.doc.layout.hidden.length + ' 塊。<button type="button" class="ws-link" data-a="arrange">編排區塊</button></p>' : '');
  }
  const body = (k) => document.querySelector('[data-b="' + k + '"]');
  const right = (k, html) => { const el = document.querySelector('[data-r="' + k + '"]'); if (el) el.innerHTML = html || ''; };
  const set = (k, html) => { const el = body(k); if (el) el.innerHTML = html; };
  const wait = (t) => '<p class="ws-wait"><i aria-hidden="true"></i>' + esc(t || '讀取中…') + '</p>';
  const empty = (b, p, acts) => '<div class="ws-empty"><b>' + esc(b) + '</b>' + (p ? '<p>' + esc(p) + '</p>' : '') + (acts ? '<div class="ws-acts">' + acts + '</div>' : '') + '</div>';
  const go = (href, label, cls) => '<button type="button" class="' + (cls || 'ws-link') + '" data-go="' + esc(href) + '">' + esc(label) + '</button>';
  const notLive = (what) => empty('要從餘溫主畫面打開', '單獨打開這一頁時讀不到' + what + '。回到主畫面，從 App 資料庫的「生活」打開工作空間。');
  const errBox = (what, e, a) => empty('讀不到' + what, msg(e), '<button type="button" class="ws-link" data-a="' + a + '">重新讀取</button>');

  /* ───────── 今天（最上面） ───────── */
  function hero() {
    const d = new Date(), t = S.today;
    let stats = '';
    if (!live()) stats = '<p class="ws-hero-s">單獨打開時只看得到這台裝置上的釘選、心情、隨手記與檔案。</p>';
    else if (!t) stats = wait('讀取今天…');
    else if (t.err) stats = '<p class="ws-hero-s">讀不到今天的紀錄：' + esc(t.err) + ' <button type="button" class="ws-link" data-a="today">重新讀取</button></p>';
    else {
      const w = Math.max(0, +t.d.trackers.water || 0), wm = Math.max(0, +t.d.trackers.workoutMin || 0), task = t.d.task || {};
      const tk = task.task ? '<b>' + esc(task.task.title) + '</b>' + (task.done ? '<span>完成了</span>' : '<button type="button" class="ws-cup" data-a="daily-done"' + (S.dailyBusy ? ' disabled' : '') + '>' + svg('check') + '我完成了</button>')
        : '<b>今天還沒抽</b><button type="button" class="ws-cup" data-a="daily-draw"' + (S.dailyBusy ? ' disabled' : '') + '>' + svg('spark') + '抽一件</button>';
      stats = '<div class="ws-stats">' +
        '<div class="ws-stat"><span class="ws-stat-k">' + svg('drop') + '喝水</span><b class="wk-num">' + w + '<small> / 8 杯</small></b><button type="button" class="ws-cup" data-a="water"' + (S.waterBusy ? ' disabled' : '') + ' aria-label="喝了一杯水，記下來">' + svg('plus') + '一杯</button></div>' +
        '<div class="ws-stat"><span class="ws-stat-k">' + svg('run') + '運動</span><b class="wk-num">' + wm + '<small> 分鐘</small></b><span class="ws-stat-n">' + (wm ? '今天記了' : '今天還沒記') + '</span></div>' +
        '<div class="ws-stat ws-stat-t"><span class="ws-stat-k">' + svg('spark') + '每日小事</span>' + tk + '</div>' +
        '</div>';
    }
    const sum = [];
    if (S.week && S.week.d) { const n = dayCount(S.week.d,ymdOf(today())); sum.push(n ? '今天 ' + n + ' 個安排' : '今天沒有排定的安排'); }
    if (S.todos && S.todos.list) { const n = S.todos.open; sum.push(n ? n + ' 件待辦還沒做' : S.todos.done ? '待辦都做完了' : '還沒有待辦'); }
    $('ws-hero').innerHTML = '<p class="wk-kicker">' + ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][d.getDay()] + ' · ' + p2(d.getMonth() + 1) + '.' + p2(d.getDate()) + '</p>' +
      '<h2 class="ws-date">' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日<span>週' + WD[d.getDay()] + '</span></h2>' +
      (sum.length ? '<p class="ws-sum">' + esc(sum.join(' · ')) + '</p>' : '') + stats;
  }
  async function loadToday() {
    if (!live()) { hero(); return; }
    const ok = guard('today');
    try { const d = await api('/api/life/today'); if (!ok()) return; S.today = { d }; }
    catch (e) { if (!ok()) return; S.today = { err: msg(e) }; }
    hero();
  }
  async function water() {
    if (S.waterBusy || !live()) return;
    S.waterBusy = true; hero();
    try { const tr = await api('/api/life/trackers', { method: 'POST', body: { kind: 'water', value: 1 } }); if (S.today && S.today.d && tr) S.today.d.trackers = tr; toast('記下一杯水'); }
    catch (e) { toast('沒有記到：' + msg(e)); }
    S.waterBusy = false; hero();
  }

  // 每日小事：跟舊版生活頁同一支（POST /api/life/daily/draw、/complete）；完成時貼紙貼進今天的日記，抽到時記下的那位 TA 會回一句（後端本來的行為）
  async function daily(kind) {
    if (S.dailyBusy || !live() || !S.today || !S.today.d) return;
    S.dailyBusy = true; hero();
    try {
      if (kind === 'draw') await api('/api/life/daily/draw', { method: 'POST', body: { characterId: S.today.d.careTarget || undefined } });
      else { await api('/api/life/daily/complete', { method: 'POST', body: {} }); toast('完成了，貼紙貼進今天的日記'); }
    } catch (e) { toast('沒有成功：' + msg(e)); }
    S.dailyBusy = false;
    await loadToday();
    if (kind !== 'draw') loadJournal();
  }

  /* ───────── 待辦（os/todo-core.js，和設定 › 待辦與行事曆同一份） ───────── */
  const isPinned = (type, ref) => S.doc.pins.some((p) => p.type === type && p.ref === ref);
  const TODO_SHOW = 8;
  function todoRow(t, pinBtn) {
    const done = t.doneAt != null, by = TC.byText(t, S.names), late = TC.late(t), due = t.dueAt ? TC.whenText(t.dueAt) : '', busy = !!S.todoBusy[t.id];
    const meta = [busy ? '<span role="status">儲存中…</span>' : '', due ? '<span' + (late ? ' class="late"' : '') + '>' + esc(due + (late ? ' · 過期了' : '')) + '</span>' : '', by ? '<span class="by">' + esc(by) + '</span>' : ''].filter(Boolean).join('');
    return '<li class="ws-td' + (done ? ' done' : '') + '" data-id="' + esc(t.id) + '">' +
      '<button type="button" class="ws-ck" role="checkbox" aria-checked="' + done + '" data-a="todo-tog" data-id="' + esc(t.id) + '"' + (busy ? ' disabled aria-busy="true"' : '') + ' aria-label="' + esc((done ? '改回還沒做：' : '做完了：') + t.title) + '"><i>' + svg('check') + '</i></button>' +
      '<button type="button" class="ws-td-m" data-a="todo-edit" aria-label="' + esc('編輯 ' + t.title) + '" data-id="' + esc(t.id) + '"' + (busy ? ' disabled' : '') + '><span class="ws-td-t">' + esc(t.title) + '</span>' + (meta ? '<span class="ws-td-s">' + meta + '</span>' : '') + '</button>' +
      (pinBtn ? '<button type="button" class="ws-pinb" data-a="pin-todo" data-id="' + esc(t.id) + '" aria-pressed="' + isPinned('todo', t.id) + '" aria-label="' + esc((isPinned('todo', t.id) ? '取消釘選：' : '釘選：') + t.title) + '">' + svg('pin') + '</button>' : '') + '</li>';
  }
  function renderTodos() {
    if (!body('todos')) return;
    right('todos', go('Settings.dc.html#todo', '全部待辦'));
    if (!live()) { set('todos', notLive('你的待辦')); return; }
    const t = S.todos;
    if (!t) { set('todos', wait()); return; }
    if (t.err) { set('todos', errBox('待辦', { message: t.err }, 'todos')); return; }
    const open = t.list.slice(0,Math.min(TODO_SHOW,t.open)).filter(x=>x.doneAt==null), doneN=t.done;
    const add = '<form class="ws-add" data-f="todo"><label class="ws-vh" for="ws-td-in">新增一件待辦</label><input id="ws-td-in" class="wk-input" maxlength="120" placeholder="新增一件待辦" autocomplete="off" enterkeyhint="done"' + (S.addBusy ? ' disabled' : '') + '><button type="submit" class="ws-add-b" aria-label="加進待辦"' + (S.addBusy ? ' disabled' : '') + '>' + svg('plus') + '</button></form>';
    let html = add;
    if (!open.length) html += empty(doneN ? '待辦都做完了' : '還沒有待辦', doneN ? '做完的 ' + doneN + ' 件在「全部待辦」裡。' : '在上面寫一件，或在聊天裡請 TA 幫你記；TA 記的會寫「TA（名字）幫你加的」。');
    else {
      html += '<ul class="ws-tds">' + open.slice(0, TODO_SHOW).map((x) => todoRow(x, true)).join('') + '</ul>';
      if (t.open > TODO_SHOW) html += '<p class="ws-more">還有 ' + (t.open - TODO_SHOW) + ' 件，' + go('Settings.dc.html#todo', '到全部待辦看') + '</p>';
    }
    set('todos', html);
    const input = $('ws-td-in');
    if (input && !S.addBusy) input.value = S.todoInput;
  }
  async function loadTodos() {
    if (!live()) { renderTodos(); renderPins(); return; }
    // Multiple views (including a pin) can refer to the same row. Do
    // not expose a SQLite change before its device save has settled.
    if (Object.values(S.todoBusy).includes('saving')) return;
    const ok = guard('todos');
    try {
      const pins=S.doc.pins.filter(p=>p.type==='todo' && typeof p.ref==='string' && p.ref && p.ref.length<=160).slice(0,PIN_MAX).map(p=>p.ref);
      const result=await TC.query(W,{view:'workspace',pins}); if(!ok())return;
      const list=result.todos;
      S.names = await TC.names(W, list, S.names); if (!ok()) return;
      S.todos = { list,open:result.open,done:result.done };
    } catch (e) { if (!ok()) return; S.todos = { err: msg(e) }; }
    S.todoBusy = Object.create(null);
    renderTodos(); renderPins(); hero();
  }
  async function todoTog(id) {
    if(!valid())return;
    const t = S.todos && S.todos.list && S.todos.list.find((x) => x.id === id);
    if (!t || S.todoBusy[id]) return;
    const done = t.doneAt == null;
    guard('todos'); // Invalidate reads started before this change.
    S.todoBusy[id] = 'saving';
    renderTodos(); renderPins();
    try {
      const saved = await TC.setDone(W, id, done, t.revision);
      if (saved?.id !== id || !saved.revision || (saved.doneAt != null) !== done) throw Error('待辦狀態未確認。');
    } catch (e) {
      if (valid()) toast(e.status === 507 ? msg(e) : '沒有改成功，請核對清單。' + msg(e));
    }
    if (!valid()) return;
    // Keep both controls disabled through the authoritative reread, even
    // if a second edit or a delayed refresh arrives in the meantime.
    S.todoBusy[id] = 'reading';
    loadTodos(); loadWeek();
  }
  async function todoAdd(input) {
    const title = String(input.value || '').trim();
    if (!title || S.addBusy || !valid()) return;
    S.addBusy = true; renderTodos();
    try { await TC.add(W, { title }); if (!valid()) return; S.addBusy = false; S.todoInput = ''; toast('加進待辦了'); await loadTodos(); loadWeek(); const el = $('ws-td-in'); if (el) el.focus({ preventScroll: true }); }
    catch (e) { if(!valid())return; S.addBusy = false; S.todoInput = title; renderTodos(); toast('尚未確認，請核對清單或重試。' + msg(e)); }
  }

  /* ───────── 釘選 ───────── */
  // 備忘錄的資料（warmth.notes，v2）：只讀。上鎖的、刪掉的不給內容
  function notesDb() {
    let raw = null;
    try { raw = localStorage.getItem('warmth.notes'); } catch (e) { return { err: '讀不到備忘錄' }; }
    if (raw == null) return { notes: [] };
    try {
      const db = JSON.parse(raw);
      if (!db || db.v !== 2 || !Array.isArray(db.notes)) return { err: '備忘錄的資料要先在備忘錄打開一次' };
      return { notes: db.notes.filter((n) => n && n.id && !n.del) };
    } catch (e) { return { err: '讀不懂備忘錄的資料' }; }
  }
  const noteText = (n) => (Array.isArray(n.blocks) ? n.blocks : []).map((b) => (b && typeof b.v === 'string' && b.t !== 'img' ? b.v : '')).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  const noteTitle = (n) => String(n.title || '').trim() || noteText(n).slice(0, 24) || '（沒有標題）';
  function renderPins() {
    if (!body('pins')) return;
    const pins = S.doc.pins;
    right('pins', pins.length ? '<span class="ws-count wk-num">' + pins.length + ' / ' + PIN_MAX + '</span>' : '');
    const nd = notesDb(), notes = nd.notes || [];
    let html = '';
    if (!pins.length) html = empty('還沒有釘選', '把常看的備忘錄、要盯著的待辦釘在這裡。待辦右邊的圖釘也可以釘。');
    else {
      html = '<ul class="ws-pins">' + pins.map((p) => {
        if (p.type === 'note') {
          const n = notes.find((x) => x.id === p.ref);
          if (nd.err) return pinMissing(p, '備忘錄', nd.err);
          if (!n) return pinMissing(p, '備忘錄', '這則備忘錄已經不在了（可能刪掉了）');
          if (n.lock) return '<li class="ws-pin"><button type="button" class="ws-pin-m" data-a="note-open" data-id="' + esc(n.id) + '"><span class="ws-pin-k">' + svg('lock') + '備忘錄</span><b>上鎖的備忘錄</b><span>內容不在這裡顯示，打開後在備忘錄解鎖</span></button>' + unpin(p, '上鎖的備忘錄') + '</li>';
          const tx = noteText(n);
          return '<li class="ws-pin"><button type="button" class="ws-pin-m" data-a="note-open" data-id="' + esc(n.id) + '"><span class="ws-pin-k">' + svg('note') + '備忘錄' + (n.at ? ' · ' + esc(TC.whenText(n.at)) : '') + '</span><b>' + esc(noteTitle(n)) + '</b>' + (tx && n.title ? '<span>' + esc(tx.slice(0, 70)) + '</span>' : '') + '</button>' + unpin(p, noteTitle(n)) + '</li>';
        }
        if (!live()) return pinMissing(p, '待辦', '要從餘溫主畫面打開才讀得到這件待辦', true);
        if (!S.todos) return '<li class="ws-pin">' + wait() + '</li>';
        if (S.todos.err) return pinMissing(p, '待辦', '讀不到待辦：' + S.todos.err, true);
        const t = S.todos.list.find((x) => x.id === p.ref);
        if (!t) return pinMissing(p, '待辦', '這件待辦已經不在了（可能刪掉了）');
        return '<li class="ws-pin ws-pin-td"><ul class="ws-tds">' + todoRow(t, false) + '</ul>' + unpin(p, t.title) + '</li>';
      }).join('') + '</ul>';
    }
    html += '<div class="ws-acts"><button type="button" class="wk-btn-ghost ws-act" data-a="pick-note">' + svg('pin') + '釘選備忘錄</button></div>';
    set('pins', html);
  }
  const unpin = (p, name) => '<button type="button" class="ws-x" data-a="unpin" data-type="' + p.type + '" data-id="' + esc(p.ref) + '" aria-label="' + esc('取消釘選：' + name) + '">' + svg('x') + '</button>';
  const pinMissing = (p, kind, why, keep) => '<li class="ws-pin ws-pin-gone"><div class="ws-pin-m"><span class="ws-pin-k">' + esc(kind) + '</span><span>' + esc(why) + '</span></div>' + unpin(p, kind) + '</li>';
  function togglePin(type, ref) {
    const r = mutate((d) => {
      const i = d.pins.findIndex((p) => p.type === type && p.ref === ref);
      if (i >= 0) {
        d.pins.splice(i,1);
        if (!d.pins.length) d.pinsCleared = true;
        return {ok:true};
      }
      if (d.pins.length >= PIN_MAX) return { ok: false, text: '最多釘選 ' + PIN_MAX + ' 項，先取消一項再釘' };
      delete d.pinsCleared;
      d.pins.push({ type, ref, at: Date.now() });
      return { ok: true };
    });
    if (!r.ok) { toast(r.text); renderPins(); renderTodos(); if (sheetMode === 'notes') sheetNotes(); return false; }
    renderPins(); renderTodos();
    if (sheetMode === 'notes') sheetNotes();
    return true;
  }
  function openNote(id) {
    try { sessionStorage.setItem('warmth.notes.open', JSON.stringify({ id, at: Date.now() })); } catch (e) { /* 仍可從清單開啟 */ }
    goTo('Notes.dc.html');
  }

  /* ───────── 接下來 7 天（GET /api/life/calendar） ───────── */
  function evSub(it) {
    if (it.src === 'todo') return it.ref && it.ref.by && it.ref.by !== 'user' ? 'TA（' + (it.charName || 'TA') + '）幫你加的待辦' : '你的待辦';
    if (it.src === 'room') return '和' + it.whoName + '的聊天室' + (it.late ? '，過期了' : '');
    if (it.src === 'event') return TC.eventText(it);
    if (it.src === 'plan') return '監督計畫' + (it.charName ? ' · ' + it.charName : '');
    return it.whoName || it.charName || '';
  }
  const agenda = TC.agenda(W, loadWeek, () => {
    guard('week'); S.week = null;
    renderWeek(); hero();
  });
  function dayCount(week,key) {
    const n=week.dayCounts?.[key];
    return Number.isSafeInteger(n)?n:week.items.filter(it=>it.date===key).length;
  }
  function renderWeek() {
    if (!body('week')) return;
    right('week', go('Settings.dc.html#todo', '完整的一週'));
    if (!live()) { set('week', notLive('你的行事曆')); return; }
    const w = S.week;
    if (!w) { set('week', wait()); return; }
    if (w.err) { set('week', errBox('接下來 7 天', { message: w.err }, 'week')); return; }
    const t0 = today(), days = [];
    for (let i = 0; i < 7; i++) { const d = addDays(t0, i), k = ymdOf(d); days.push({ d, k, n: dayCount(w.d,k) }); }
    const sel = days[Math.min(6, Math.max(0, S.weekDay))];
    const strip = '<div class="ws-days" role="group" aria-label="選一天">' + days.map((x, i) => '<button type="button" class="ws-day" data-a="day" data-i="' + i + '" aria-pressed="' + (x === sel) + '" aria-label="' + esc((x.d.getMonth() + 1) + ' 月 ' + x.d.getDate() + ' 日 週' + WD[x.d.getDay()] + '，' + (x.n ? x.n + ' 個安排' : '沒有安排')) + '"><span>' + (i === 0 ? '今' : WD[x.d.getDay()]) + '</span><b class="wk-num">' + x.d.getDate() + '</b><i' + (x.n ? '' : ' class="none"') + '></i></button>').join('') + '</div>';
    const items = w.d.items.filter((x) => x.date === sel.k);
    let list;
    if (!items.length) list = '<p class="ws-muted ws-pad">' + (S.weekDay === 0 ? '今天' : (sel.d.getMonth() + 1) + '/' + sel.d.getDate()) + '沒有排定的安排。</p>';
    else list = '<ul class="ws-evs">' + items.slice(0, 12).map((it) => '<li class="ws-ev" data-src="' + esc(it.src) + '"><span class="ws-ev-t wk-num">' + esc(it.allDay ? '整天' : it.time || '') + '</span><div class="ws-ev-m"><span' + (it.done ? ' class="done"' : '') + '>' + esc(it.title) + '</span>' + (evSub(it) ? '<small>' + esc(evSub(it)) + '</small>' : '') + '</div>' + (it.src === 'room' ? go(it.go, '查看', 'wk-btn-ghost ws-act') : tag(it.label || '依資料整理', it.gen)) + (TC.canEditEvent(it) ? '<button type="button" class="wk-btn-ghost ws-act" data-a="agenda-edit" data-id="' + esc(it.id) + '" aria-label="編輯' + esc(it.title) + '">編輯</button>' : TC.eventLink(it) ? '<button type="button" class="wk-btn-ghost ws-act" data-a="event" data-id="' + esc(it.id) + '" aria-label="開啟' + esc(it.title) + '">查看</button>' : '') + '</li>').join('') + '</ul>';
    const link=(key,day,label)=>'<button type="button" class="ws-link ws-calendar-link" data-a="'+key+'" data-day="'+day+'">'+esc(label)+'</button>';
    if(sel.n>12)list+='<p class="ws-more">'+link('calendar-search',sel.k,window.WarmthI18n.t('agenda.showDay').replace('{n}',sel.n))+'</p>';
    const more = !w.d.dayCounts && w.d.total > w.d.items.length ? '<p class="ws-more">這 7 天一共 ' + w.d.total + ' 筆，只載入了前 ' + w.d.items.length + ' 筆。</p>' : '';
    const exportWeek=w.d.items.length?'<button type="button" class="ws-link ws-calendar-file" data-a="calendar-file">匯出這 7 天的行程</button>':'';
    const browse=link('calendar-search','',window.WarmthI18n.t('agenda.title'));
    set('week', strip + list + more + '<div class="ws-calendar-actions">'+browse+exportWeek+'</div>');
  }
  async function loadWeek() {
    if (!live()) { renderWeek(); return; }
    agenda.begin();
    const ok = guard('week'), t0 = today();
    try {
      const d = await api('/api/life/calendar?from=' + ymdOf(t0) + '&to=' + ymdOf(addDays(t0, 6)) + '&src=' + WEEK_SRC + '&limit=300&carry=1&summary=week');
      if (!ok()) return;
      S.week = { d: { items: Array.isArray(d && d.items) ? d.items : [], total: Number(d && d.total) || 0, dayCounts:d?.dayCounts } };
      agenda.update(S.week.d.items, d?.now);
    } catch (e) { if (!ok()) return; S.week = { err: msg(e) }; }
    renderWeek(); hero();
    if (S.week.d) pals(S.week, t0, ok);
  }
  /* 聊天室裡和朋友約好的、交給我的待辦：另外讀，讀不到就當沒有 */
  async function pals(week, t0, ok) {
    let list; try { list = await (await import('./social/agenda.mjs')).mine(ymdOf(t0), ymdOf(addDays(t0, 6)), { carry: true }); } catch (e) { return; }
    if (!list.length || !ok() || S.week !== week) return;
    const now = ymdOf(t0), n = week.d.dayCounts ? Object.assign({}, week.d.dayCounts) : null;
    const rows = list.map((x) => ({ id: 'room:' + x.id, src: 'room', date: x.late ? now : x.date, time: x.late ? '' : x.time, allDay: x.late || !x.time, late: x.late, title: x.title, whoName: x.room, go: x.go }));
    if (n) rows.forEach((x) => { n[x.date] = (n[x.date] || 0) + 1; });
    week.d.dayCounts = n || undefined; week.d.total += rows.length;
    week.d.items = week.d.items.concat(rows).sort((p, q) => p.date.localeCompare(q.date) || (p.allDay ? '' : p.time || '').localeCompare(q.allDay ? '' : q.time || ''));
    renderWeek(); hero();
  }

  /* ───────── TA 的提醒（監督計畫＋TA 答應的提醒） ───────── */
  const REP = { once: '一次', daily: '每天', weekdays: '平日', weekly: '每週' };
  function renderRemind() {
    if (!body('remind')) return;
    if (!live()) { set('remind', notLive('TA 的提醒')); return; }
    const r = S.remind;
    if (!r) { set('remind', wait()); return; }
    if (r.err) { set('remind', errBox('TA 的提醒', { message: r.err }, 'remind')); return; }
    const k = ymdOf(today()), nm = (id) => (S.chars && S.chars[id]) || 'TA';
    const plans = r.plans.filter((p) => p.active !== false);
    if (!plans.length && !r.rem.length) {
      set('remind', empty('還沒有請 TA 提醒你的事', '在聊天裡跟 TA 說「明天早上八點叫我起床」這類的話，TA 答應了就會列在這裡。', go('Main.dc.html', '去聊天', 'wk-btn-ghost ws-act')));
      return;
    }
    let html = '';
    if (r.rem.length) html += '<p class="ws-sub">TA 答應的提醒</p><ul class="ws-evs">' + r.rem.slice(0, 6).map((it) => '<li class="ws-ev"><span class="ws-ev-t wk-num">' + esc(it.date === k ? (it.time || '整天') : mdOf(it.date)) + '</span><div class="ws-ev-m"><span>' + esc(it.title) + '</span>' + (it.date !== k && it.time ? '<small>' + esc(it.time) + '</small>' : '') + '</div>' + tag(it.label || '依資料整理', it.gen) + '</li>').join('') + '</ul>' + (r.rem.length > 6 ? '<p class="ws-more">接下來 7 天還有 ' + (r.rem.length - 6) + ' 則。</p>' : '');
    if (plans.length) html += '<p class="ws-sub">你請 TA 盯的計畫</p><ul class="ws-evs">' + plans.slice(0, 8).map((p) => {
      const doneT = Array.isArray(p.doneDates) && p.doneDates.indexOf(k) >= 0;
      const rep = p.repeat === 'weekly' ? '每週' + WD[+p.weekday || 0] : p.repeat === 'once' ? (p.date ? mdOf(p.date) : '一次') : REP[p.repeat] || '';
      const timed = /^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(String(p.time || '').trim());
      return '<li class="ws-ev"><span class="ws-ev-t wk-num">' + (timed ? esc(p.time) : '全天') + '</span><div class="ws-ev-m"><span>' + esc(p.title) + '</span><small>' + esc([rep, nm(p.characterId) + (!timed ? '・不提醒' : p.kind === 'call' ? '會打電話' : '會傳訊息'), p.streak > 0 ? '連續 ' + p.streak + ' 次' : ''].filter(Boolean).join(' · ')) + '</small></div>' + (doneT ? tag('今天完成', 'done') : tag('依資料整理', 'data')) + '</li>';
    }).join('') + '</ul>';
    set('remind', html);
  }
  async function charNames() {
    if (S.chars) return S.chars;
    try { const cs = await api('/api/characters'); const m = {}; (Array.isArray(cs) ? cs : []).forEach((c) => { if (c && c.id) m[c.id] = String(c.name || ''); }); S.chars = m; }
    catch (e) { S.chars = {}; }
    return S.chars;
  }
  async function loadRemind() {
    if (!live()) { renderRemind(); return; }
    const ok = guard('remind'), t0 = today();
    try {
      const [plans, cal] = await Promise.all([api('/api/life/plans'), api('/api/life/calendar?from=' + ymdOf(t0) + '&to=' + ymdOf(addDays(t0, 6)) + '&src=reminder&open=1&limit=50'), charNames()]);
      if (!ok()) return;
      S.remind = { plans: Array.isArray(plans) ? plans : [], rem: Array.isArray(cal && cal.items) ? cal.items : [] };
    } catch (e) { if (!ok()) return; S.remind = { err: msg(e) }; }
    renderRemind();
  }

  /* ───────── 今天的日記（/api/life/journal） ───────── */
  function renderJournal() {
    if (!body('journal')) return;
    if (!live()) { set('journal', notLive('你的日記')); return; }
    const j = S.journal;
    if (!j) { set('journal', wait()); return; }
    if (j.err) { set('journal', errBox('日記', { message: j.err }, 'journal')); return; }
    const k = ymdOf(today()), mine = j.days.find((x) => x.date === k), stk = mine && Array.isArray(mine.stickers) ? mine.stickers.length : 0;
    const text = S.jText != null ? S.jText : (mine && mine.note) || '';
    const past = j.days.filter((x) => x.date < k && String(x.note || '').trim()).slice(-3).reverse();
    let html = '<label class="ws-vh" for="ws-j">今天的日記</label><textarea id="ws-j" class="ws-ta" maxlength="2000" rows="4" placeholder="今天想記下什麼？只有你看得到；要不要讓 TA 讀，在下面「TA 讀得到什麼」決定。">' + esc(text) + '</textarea>' +
      '<div class="ws-row"><span class="ws-muted" id="ws-j-st">' + esc(S.jBusy ? '存檔中…' : S.jSaved ? '已存 · ' + hm(S.jSaved) : stk ? '今天有 ' + stk + ' 張貼紙' : (mine ? '' : '今天還沒寫')) + '</span><button type="button" class="wk-btn ws-save" data-a="j-save"' + (S.jBusy ? ' disabled' : '') + '>存起來</button></div>';
    if (past.length) html += '<p class="ws-sub">這個月寫過的</p><ul class="ws-jl">' + past.map((x) => '<li><time>' + esc(mdOf(x.date)) + '</time><span>' + esc(String(x.note).replace(/\s+/g, ' ').slice(0, 80)) + '</span></li>').join('') + '</ul>';
    set('journal', html);
  }
  async function loadJournal() {
    if (!live()) { renderJournal(); return; }
    const ok = guard('journal'), m = ymdOf(today()).slice(0, 7);
    try { const d = await api('/api/life/journal?month=' + m); if (!ok()) return; S.journal = { days: Array.isArray(d && d.days) ? d.days : [] }; }
    catch (e) { if (!ok()) return; S.journal = { err: msg(e) }; }
    if (document.activeElement && document.activeElement.id === 'ws-j') return;   // 正在寫：不重畫
    renderJournal();
  }
  async function journalSave() {
    const el = $('ws-j');
    if (!el || S.jBusy || !live()) return;
    const note = el.value.slice(0, 2000), k = ymdOf(today());
    S.jBusy = true; S.jText = note; renderJournal();
    try {
      await api('/api/life/journal/' + enc(k), { method: 'PUT', body: { note } });
      if (!valid()) return;
      S.jSaved = Date.now(); S.jText = null;
      if (S.journal && S.journal.days) { const d = S.journal.days.find((x) => x.date === k); if (d) d.note = note; else S.journal.days.push({ date: k, note, stickers: [] }); }
      toast('日記存起來了');
    } catch (e) { toast('沒有存成功：' + msg(e)); }
    S.jBusy = false; renderJournal();
  }

  /* ───────── 心情（os/mood-store.js） ───────── */
  function renderMood() {
    if (!body('mood')) return;
    right('mood', go('Mood.dc.html', '心情日曆'));
    if (!MS) { set('mood', empty('心情日曆沒有載入', '重新整理後再試一次。')); return; }
    const t0 = today(), rec = (d) => { try { return MS.get(d.getFullYear(), d.getMonth(), d.getDate()); } catch (e) { return null; } };
    const r = rec(t0), M = MS.MOODS;
    let html;
    if (r && M[r.mood]) html = '<div class="ws-mood"><i style="--c:' + esc(M[r.mood].c) + '"></i><div><b>今天：' + esc(M[r.mood].name) + '</b><span>' + esc(r.lock ? '這天的日記上鎖了，這裡不顯示' : (r.note || '沒有寫一句話')) + '</span></div></div>';
    else html = empty('今天還沒記心情', '心情只存在這台裝置；要不要讓 TA 知道，在「TA 讀得到什麼」決定。', go('Mood.dc.html', '記今天的心情', 'wk-btn-ghost ws-act'));
    const days = [];
    for (let i = 6; i >= 0; i--) { const d = addDays(t0, -i), x = rec(d); days.push('<li title="' + esc((d.getMonth() + 1) + '/' + d.getDate() + (x && M[x.mood] ? ' ' + M[x.mood].name : ' 沒有紀錄')) + '"><i' + (x && M[x.mood] ? ' style="--c:' + esc(M[x.mood].c) + '"' : ' class="none"') + '></i><span>' + (i === 0 ? '今' : WD[d.getDay()]) + '</span><em class="ws-vh">' + esc(x && M[x.mood] ? M[x.mood].name : '沒有紀錄') + '</em></li>'); }
    html += '<p class="ws-sub">這 7 天</p><ul class="ws-week">' + days.join('') + '</ul>';
    set('mood', html);
  }

  /* ───────── 隨手記 ───────── */
  let scratchT = 0, scratchBase = '', draft = null;
  // 只有未能寫入的文字才在本分頁暫存。分身前綴由 yw-idn 管理。
  // 不備份已存原文，不讓另一個視窗的草稿被本頁刪除或改寫。
  const heldKey = KEY + '.draft';
  let heldRaw = null;
  function discardHeld() {
    if (!heldRaw) return;
    try {
      if (sessionStorage.getItem(heldKey) === heldRaw) sessionStorage.removeItem(heldKey);
    } catch (_) {}
    heldRaw = null;
  }
  function holdDraft(value) {
    try {
      if (!valid() || !W?.draftChecksum || sessionStorage.getItem(heldKey) !== heldRaw) return false;
      const time = Date.now(), owner = initialOwner;
      const check = W.draftChecksum(heldKey,time,[owner,value]);
      const next = JSON.stringify({v:1,time,owner,value,check});
      sessionStorage.setItem(heldKey,next);
      if (sessionStorage.getItem(heldKey) !== next) return false;
      heldRaw = next;
      return true;
    } catch (_) { return false; }
  }
  function recoverDraft() {
    if (!valid() || !W?.draftChecksum) return;
    try {
      const raw = sessionStorage.getItem(heldKey);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (d?.v !== 1 || d.owner !== initialOwner || typeof d.value !== 'string' ||
          d.value.length > SCRATCH_MAX || !Number.isSafeInteger(d.time) ||
          W.draftChecksum(heldKey,d.time,[d.owner,d.value]) !== d.check) return;
      heldRaw = raw;
      if (!docIssue && d.value === S.doc.scratch) { discardHeld(); return; }
      // 不知道重開期間是否改過原文。讓使用者取回文字，禁止背景回放。
      draft = {value:d.value,base:null,error:'本分頁有未存草稿，請先複製。清空輸入框可讀取目前存檔。'};
    } catch (_) {}
  }
  function renderScratch() {
    if (!body('scratch')) return;
    const v = draft ? draft.value : S.doc.scratch;
    if (!draft) scratchBase = v;
    set('scratch', '<label class="ws-vh" for="ws-s">隨手記</label><textarea id="ws-s" class="ws-ta" maxlength="' + SCRATCH_MAX + '" rows="4" placeholder="電話號碼、一句靈感、等一下要買的東西……只存在這台裝置。"></textarea><p class="ws-muted ws-right" id="ws-s-n"><span class="wk-num">' + Array.from(v).length + '</span> / ' + SCRATCH_MAX + '</p>');
    $('ws-s').value = v;
    if (draft?.error) $('ws-s-n').textContent = draft.error;
  }
  // 記住開始編輯時的原文。沒有輸入就不寫；失焦和切換頁面只會補存未完成的修改。
  function scratchSave(now) {
    clearTimeout(scratchT);
    if (!valid()) return;
    if (!now) {
      const el = $('ws-s');
      if (!el) return;
      const value = el.value.slice(0,SCRATCH_MAX);
      if (draft?.base === null && value === '') {
        const {doc} = readDoc();
        if (!docIssue) {
          discardHeld();
          draft = null;
          S.doc = doc;
          renderScratch();
          updateNotice();
          return;
        }
      }
      draft = {value,base:draft ? draft.base : scratchBase,conflict:!!draft?.conflict};
      scratchT = setTimeout(() => scratchSave(true),600);
      return;
    }
    if (!draft) return;
    const {value:v,base} = draft;
    const r = mutate(d => {
      if (d.scratch === v || v === base) return {unchanged:true};
      // Keep the reason in this editor through blur, pagehide and another
      // autosave. A recovered tab-only draft has no verified base.
      if (base === null && !draft.conflict) return {ok:false,text:'請先複製草稿，清空輸入框可讀取目前存檔。'};
      if (d.scratch !== base) return {ok:false,conflict:true,text:'另一個視窗已更新隨手記。請先複製草稿，再清空欄位讀取存檔。'};
      d.scratch = v;
    });
    const n = $('ws-s-n');
    if (!r.ok) {
      if (valid()) {
        if (r.conflict) { draft.base = null; draft.conflict = true; }
        draft.error = r.text + (holdDraft(v) ? ' · 草稿只留在本分頁' : ' · 未能暫存，請勿關閉');
        if (n) n.textContent = draft.error;
        updateNotice();
      }
      return;
    }
    discardHeld();
    draft = null;
    scratchBase = S.doc.scratch;
    if (scratchBase !== v) { renderScratch(); return; }
    if (n) n.innerHTML = '<span class="wk-num">' + Array.from(v).length + '</span> / ' + SCRATCH_MAX + (Array.from(v).length >= SCRATCH_MAX ? ' · 寫滿了，多的字存不進去' : ' · 已存');
  }
  // 別的分頁只改了釘選時，保留目前輸入框、游標與輸入法的組字。
  function syncDoc() {
    const {doc} = readDoc();
    updateNotice();
    if (blocked()) return;
    const layout = JSON.stringify(S.doc.layout.hidden) !== JSON.stringify(doc.layout.hidden);
    const pins = JSON.stringify(S.doc.pins) !== JSON.stringify(doc.pins);
    S.doc = doc;
    if (layout) { renderAll(); loadAll(); return; }
    renderPins();
    if (pins) { renderTodos(); if(live())loadTodos(); }
    if (!draft && scratchBase !== doc.scratch) renderScratch();
    if (sheetMode === 'notes') sheetNotes();
  }

  /* ───────── 時光研究所（唯讀） ───────── */
  function marketGot(id) { try { const a = JSON.parse(localStorage.getItem('warmth.market.builtin') || '[]'); return Array.isArray(a) && a.indexOf(id) >= 0; } catch (e) { return false; } }
  function renderTimelab() {
    if (!body('timelab')) return;
    let s = null, bad = false;
    try { s = JSON.parse(localStorage.getItem('warmth.timelab.v1') || 'null'); } catch (e) { bad = true; }
    const got = marketGot('timelab');
    right('timelab', s && got ? go('TimeLab.html', '打開') : '');
    if (bad) { set('timelab', empty('讀不懂時光研究所的資料', '打開時光研究所一次，讓它自己整理。', go('TimeLab.html', '打開時光研究所', 'wk-btn-ghost ws-act'))); return; }
    if (!s || !Array.isArray(s.tasks)) {
      set('timelab', empty('還沒用過時光研究所', got ? '專注計時、任務、習慣打卡都在時光研究所；這裡只讀今天的任務。' : '時光研究所要先在應用市場取得；取得後這裡會列出今天的任務。', got ? go('TimeLab.html', '打開時光研究所', 'wk-btn-ghost ws-act') : go('Market.html', '到應用市場', 'wk-btn-ghost ws-act')));
      return;
    }
    const k = ymdOf(new Date()), wk = ymdOf(addDays(today(), -((new Date().getDay() + 6) % 7)));
    const doneOf = (x) => (x.rep === 'once' ? !!x.doneAt : !!(x.done && x.done[x.rep === 'weekly' ? wk : k]));
    const list = s.tasks.filter((x) => x && !x.arch && (x.rep !== 'once' || !x.doneAt || ymdOf(new Date(x.doneAt)) === k));
    if (!list.length) { set('timelab', empty('今天沒有時光研究所的任務', '在時光研究所的「任務」新增。', got ? go('TimeLab.html', '打開時光研究所', 'wk-btn-ghost ws-act') : '')); return; }
    const sample = list.filter((x) => s.born && x.at === s.born).length;
    set('timelab', '<ul class="ws-tl">' + list.slice(0, 7).map((x) => '<li' + (doneOf(x) ? ' class="done"' : '') + '><i aria-hidden="true">' + (doneOf(x) ? svg('check') : '') + '</i><span>' + esc(x.t) + '</span>' + (x.min ? '<small class="wk-num">' + (+x.min) + ' 分</small>' : '') + (s.born && x.at === s.born ? tag('範例', 'sample') : '') + '<em class="ws-vh">' + (doneOf(x) ? '完成了' : '還沒完成') + '</em></li>').join('') + '</ul>' +
      (list.length > 7 ? '<p class="ws-more">還有 ' + (list.length - 7) + ' 件。</p>' : '') +
      '<p class="ws-muted ws-pad">唯讀：要勾選、計時請到時光研究所。' + (sample ? '標「範例」的是 App 第一次打開時自己放的。' : '') + '</p>');
  }

  /* ───────── 檔案（保留備忘錄、手帳與相簿的原有權限。獨立文件由 Files 管理。） ───────── */
  function diaryBooks() {
    try {
      const d = JSON.parse(localStorage.getItem('warmth.diary') || 'null');
      return d && d.v === 1 && Array.isArray(d.books) ? { books: d.books.filter((b) => b && b.id) } : { books: null };
    } catch (e) { return { err: '讀不懂手帳的資料' }; }
  }
  function loadAlbum() {
    if (S.album) return;
    S.album = { st: 'load' };
    const done = () => {
      const A = window.WarmthAlbum;
      if (!A) { S.album = { st: 'err' }; renderFiles(); return; }
      Promise.all([A.all(), A.albums()]).then((r) => {
        if (!valid()) return;
        const photos = (Array.isArray(r[0]) ? r[0] : []).filter((p) => p && !p.del && !p.priv);
        S.album = { st: 'ok', n: photos.length, albums: (Array.isArray(r[1]) ? r[1] : []).length };
        renderFiles();
      }, () => { S.album = { st: 'err' }; renderFiles(); });
    };
    if (window.WarmthAlbum) { done(); return; }
    const sc = document.createElement('script');
    sc.src = 'album-store.js'; sc.async = true;
    sc.onload = done; sc.onerror = () => { S.album = { st: 'err' }; renderFiles(); };
    document.head.appendChild(sc);
  }
  function renderFiles() {
    if (!body('files')) return;
    const nd = notesDb(), notes = (nd.notes || []).filter((n) => !n.arch), locked = notes.filter((n) => n.lock).length;
    const openN = notes.filter((n) => !n.lock).sort((a, b) => (+b.at || 0) - (+a.at || 0));
    const dy = diaryBooks();
    let html = '<div class="ws-files">';
    if (live()) html += '<div class="ws-file"><button type="button" class="ws-file-h" data-go="Files.html"><span class="ws-file-i">' + svg('folder') + '</span><span><b>' + esc(window.WarmthI18n?.t('files.title') || '虛擬檔案') + '</b><small>' + esc(window.WarmthI18n?.t('files.sub') || '資料夾、文件、戰役紀錄與回收站') + '</small></span></button></div>';
    if (live()) html += '<div class="ws-file"><button type="button" class="ws-file-h" data-go="GitHub.html"><span class="ws-file-i">' + svg('folder') + '</span><span><b>' + esc(window.WarmthI18n?.t('github.title') || 'GitHub 倉庫') + '</b><small>' + esc(window.WarmthI18n?.t('github.sub') || '把檔案帶進來改，確認後再推回去') + '</small></span></button></div>';
    if (live()) html += '<div class="ws-file"><button type="button" class="ws-file-h" data-go="Knowledge.html"><span class="ws-file-i">' + svg('note') + '</span><span><b>' + esc(window.WarmthI18n?.t('files.knowledge') || '知識庫') + '</b><small>' + esc(window.WarmthI18n?.t('files.knowledgeHint') || '專案、心智圖與摘錄搜尋') + '</small></span></button></div>';
    if (live()) html += '<div class="ws-file"><button type="button" class="ws-file-h" data-go="Stage.html"><span class="ws-file-i">' + svg('folder') + '</span><span><b>' + esc(window.WarmthI18n?.t('files.newStage') || '分鏡劇場') + '</b><small>' + esc(window.WarmthI18n?.t('files.stageNote') || '選角、劇本與多結局演出') + '</small></span></button></div>';
    // 備忘錄
    html += '<div class="ws-file"><button type="button" class="ws-file-h" data-go="Notes.dc.html"><span class="ws-file-i">' + svg('note') + '</span><span><b>備忘錄</b><small>' + esc(nd.err ? nd.err : notes.length ? notes.length + ' 則' + (locked ? '，上鎖的 ' + locked + ' 則不列出' : '') : '還沒有備忘錄') + '</small></span>' + svg('right') + '</button>';
    if (openN.length) html += '<ul class="ws-file-l">' + openN.slice(0, 3).map((n) => '<li><button type="button" data-a="note-open" data-id="' + esc(n.id) + '"><span>' + esc(noteTitle(n)) + '</span><time>' + esc(n.at ? TC.whenText(n.at) : '') + '</time></button></li>').join('') + '</ul>';
    html += '</div>';
    // 手帳
    const books = dy.books || [];
    const isSample = (b) => typeof b.sample === 'string';
    html += '<div class="ws-file"><button type="button" class="ws-file-h" data-go="Diary.dc.html"><span class="ws-file-i">' + svg('book') + '</span><span><b>手帳</b><small>' + esc(dy.err ? dy.err : dy.books == null ? '還沒打開過手帳' : books.length ? books.length + ' 本' : '還沒有手帳') + '</small></span>' + svg('right') + '</button>';
    if (books.length) html += '<ul class="ws-file-l">' + books.slice(0, 3).map((b) => '<li><button type="button" data-go="Diary.dc.html"><span>' + esc(b.vault ? '密碼日記本' : b.priv ? '上鎖的手帳' : String(b.title || '沒有名字的手帳')) + '</span>' + (isSample(b) ? tag('範例', 'sample') : '<time>' + esc(b.vault ? '已加密' : (Array.isArray(b.pages) ? b.pages.length : 0) + ' 頁') + '</time>') + '</button></li>').join('') + '</ul>';
    html += '</div>';
    // 相簿
    const al = S.album;
    const asub = !al || al.st === 'load' ? '讀取中…' : al.st === 'err' ? '讀不到這台裝置的相簿' : al.n ? al.n + ' 張照片' + (al.albums ? '、' + al.albums + ' 本相冊' : '') + '（私密的不算）' : '還沒有照片';
    html += '<div class="ws-file"><button type="button" class="ws-file-h" data-go="Album.html"><span class="ws-file-i">' + svg('photo') + '</span><span><b>相簿</b><small>' + esc(asub) + '</small></span>' + svg('right') + '</button></div>';
    html += '</div><p class="ws-muted ws-pad">只列出名字和數量，內容都還在原本的 App 裡；上鎖的不列。</p>';
    set('files', html);
    loadAlbum();
  }

  /* ───────── 布局（外殼的工作區） ───────── */
  function shell() { try { return W && W.host && typeof W.host.workspaces === 'function' ? W.host : null; } catch (e) { return null; } }
  function renderLayouts() {
    if (!body('layouts')) return;
    const H = shell();
    if (!live() || !H) { set('layouts', notLive('工作區')); return; }
    let list = [];
    try { list = H.workspaces() || []; } catch (e) { list = []; }
    const wide = innerWidth >= 640 || (list[0] && list[0].wide);
    if (!list.length) {
      set('layouts', empty('還沒有存過工作區', wide ? '把幾個 App 排好之後，按視窗右下的 ◫ → 工作區 → 儲存目前布局，勾「在此瀏覽器保留」下次也在。' : '工作區要在平板或電腦上排好、存起來（◫ → 工作區）；存好之後手機上也能從這裡或多工切換器打開。'));
      return;
    }
    set('layouts', '<ul class="ws-lays">' + list.map((x) => '<li><button type="button" class="ws-lay" data-a="layout" data-name="' + esc(x.name) + '"' + (x.ready ? '' : ' aria-disabled="true"') + '><span class="ws-lay-m"><b>' + esc(x.name) + '</b><small>' + esc((x.apps || []).join('、')) + '</small>' +
      (!x.ready && x.missing && x.missing.length ? '<small class="warn">要先打開 ' + esc(x.missing.join('、')) + '</small>' : '') + '</span><span class="ws-lay-k">' + (x.saved ? '已保存' : '這次開機') + '</span>' + svg('right') + '</button></li>').join('') + '</ul>' +
      '<p class="ws-muted ws-pad">' + (wide ? '打開會照存的排法把這些 App 排好；不會改動範本。' : '手機上只打開主要那個 App，其他的放在多工切換器裡（長按 Home 條）。') + '</p>');
  }
  async function openLayout(name) {
    const H = shell();
    if (!H) return;
    const it = (H.workspaces() || []).find((x) => x.name === name);
    if (it && !it.ready) { toast(it.missing && it.missing.length ? '請先打開 ' + it.missing.join('、') + '，再套用這個工作區' : '這個工作區現在打不開'); return; }
    const r = await H.openWorkspace(name);
    if (r && r.text) setTimeout(() => toast(r.text), 80);
  }

  /* ───────── TA 讀得到什麼（/api/life/share） ───────── */
  const SHARE = [
    ['todos', '待辦', 'TA 聊天時翻得到你的待辦：你自己記的和這位 TA 幫你記的（別的 TA 記的不給）。設定 › 待辦與行事曆的開關就是這一個。'],
    ['plans', '計畫', '你跟別的 TA 約好、今天要做的監督計畫。這位 TA 自己盯的計畫本來就知道，不受這個開關影響。'],
    ['journal', '日記', '你今天在上面「今天的日記」寫的那段，最多 200 字。'],
    ['mood', '心情', '你今天在心情日曆記的心情；那天上鎖時只給心情，不給那句話。']
  ];
  function renderShare() {
    if (!body('share')) return;
    if (!live()) { set('share', notLive('這些設定')); return; }
    const sh = S.share;
    if (!sh) { set('share', wait()); return; }
    if (sh.err) { set('share', errBox('這些設定', { message: sh.err }, 'share')); return; }
    set('share', '<ul class="ws-sw">' + SHARE.map((x) => '<li><div><b id="ws-sh-' + x[0] + '">' + esc(x[1]) + '</b><p id="ws-shd-' + x[0] + '">' + esc(x[2]) + '</p></div><button type="button" class="wk-switch" role="switch" data-a="share" data-k="' + x[0] + '" aria-checked="' + !!sh.d[x[0]] + '" aria-labelledby="ws-sh-' + x[0] + '" aria-describedby="ws-shd-' + x[0] + '"' + (S.shareBusy ? ' disabled' : '') + '></button></li>').join('') + '</ul>' +
      '<p class="ws-muted ws-pad">只管 TA 回覆你時看得到什麼，不會讓 TA 自己找你。預設只開「待辦」，跟以前一樣。</p>');
  }
  async function loadShare() {
    if (!live()) { renderShare(); return; }
    if (S.shareBusy) return;
    const ok = guard('share');
    try { const d = await api('/api/life/share'); if (!ok()) return; S.share = { d: d || {} }; }
    catch (e) { if (!ok()) return; S.share = { err: msg(e) }; }
    renderShare();
  }
  async function shareTog(k) {
    if (!S.share || !S.share.d || S.shareBusy) return;
    const want = !S.share.d[k], name = (SHARE.find((x) => x[0] === k) || [])[1] || k;
    S.shareBusy = k; renderShare();
    try {
      const r = await api('/api/life/share', { method: 'PUT', body: { [k]: want } });
      if (!valid()) return;
      if (!r || r[k] !== want) throw new Error('後端沒有確認');
      S.share = { d: r };
      toast(want ? '已開啟：TA 回覆時讀得到你的' + name : '已關閉：TA 讀不到你的' + name);
    } catch (e) { toast('沒有存成功：' + msg(e)); }
    S.shareBusy = ''; renderShare();
    const sw = document.querySelector('[data-a="share"][data-k="' + k + '"]'); if (sw) sw.focus({ preventScroll: true });
  }

  /* ───────── 抽屜（釘選備忘錄、編排區塊） ───────── */
  let sheetMode = '', sheetFocus = null, sheetTimer = 0;
  function sheetShow(mode, title) {
    sheetMode = mode; $('ws-sheet-t').textContent = title; $('ws-sheet-b').scrollTop = 0;
    if (!$('ws-sheet').hidden && $('ws-sheet').classList.contains('on')) return;
    sheetFocus = document.activeElement; clearTimeout(sheetTimer);
    $('ws-sheet').hidden = $('ws-scrim').hidden = false;
    $('ws-scroll').inert = true; document.querySelector('.ws-top').inert = true;
    requestAnimationFrame(() => { $('ws-sheet').classList.add('on'); $('ws-scrim').classList.add('on'); $('ws-sheet-x').focus({ preventScroll: true }); });
  }
  function closeSheet() {
    if (!sheetMode) return false;
    sheetMode = '';
    $('ws-sheet').classList.remove('on'); $('ws-scrim').classList.remove('on');
    $('ws-scroll').inert = false; document.querySelector('.ws-top').inert = false;
    if (sheetFocus && sheetFocus.isConnected) sheetFocus.focus({ preventScroll: true });
    sheetTimer = setTimeout(() => { $('ws-sheet').hidden = $('ws-scrim').hidden = true; }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 380);
    return true;
  }
  function sheetNotes() {
    const nd = notesDb();
    let html;
    if (nd.err) html = empty('讀不到備忘錄', nd.err, go('Notes.dc.html', '打開備忘錄', 'wk-btn-ghost ws-act'));
    else {
      const list = nd.notes.filter((n) => !n.lock && !n.arch).sort((a, b) => (+b.at || 0) - (+a.at || 0)), locked = nd.notes.filter((n) => n.lock).length;
      if (!list.length) html = empty(locked ? '只有上鎖的備忘錄' : '還沒有備忘錄', locked ? '上鎖的備忘錄不列在這裡。' : '先在備忘錄寫一則，再回來釘。', go('Notes.dc.html', '打開備忘錄', 'wk-btn-ghost ws-act'));
      else html = '<p class="ws-muted">' + S.doc.pins.length + ' / ' + PIN_MAX + ' 項' + (locked ? '；上鎖的 ' + locked + ' 則不列在這裡' : '') + '</p><ul class="ws-pick">' + list.slice(0, 80).map((n) => { const on = isPinned('note', n.id); return '<li><button type="button" data-a="pin-note" data-id="' + esc(n.id) + '" aria-pressed="' + on + '"><span><b>' + esc(noteTitle(n)) + '</b><small>' + esc(noteText(n).slice(0, 50) || (n.at ? TC.whenText(n.at) : '')) + '</small></span><i>' + svg(on ? 'check' : 'pin') + '</i><em class="ws-vh">' + (on ? '已釘選' : '釘選') + '</em></button></li>'; }).join('') + '</ul>' + (list.length > 80 ? '<p class="ws-muted">只列最近 80 則。</p>' : '');
    }
    $('ws-sheet-b').innerHTML = html;
  }
  function sheetArrange() {
    $('ws-sheet-b').innerHTML = '<p class="ws-muted">收起來的區塊不會讀資料。這個排法只存在這台裝置。</p><ul class="ws-sw">' + BLOCKS.map((b) => '<li><div><b id="ws-ar-' + b[0] + '">' + esc(b[1]) + '</b></div><button type="button" class="wk-switch" role="switch" data-a="arr" data-k="' + b[0] + '" aria-checked="' + shown(b[0]) + '" aria-labelledby="ws-ar-' + b[0] + '"></button></li>').join('') + '</ul>';
  }
  function arrange(k) {
    const r = mutate((d) => { const i = d.layout.hidden.indexOf(k); if (i >= 0) d.layout.hidden.splice(i, 1); else d.layout.hidden.push(k); });
    if (!r.ok) { toast(r.text); return; }
    sheetArrange();
    const f = document.querySelector('[data-a="arr"][data-k="' + k + '"]'); if (f) f.focus({ preventScroll: true });
    renderAll(); loadAll();
  }

  /* ───────── 畫全部、讀全部 ───────── */
  function renderAll() {
    frame(); hero();
    renderTodos(); renderPins(); renderWeek(); renderRemind(); renderJournal(); renderMood(); renderScratch(); renderTimelab(); renderFiles(); renderLayouts(); renderShare();
    updateNotice();
  }
  function updateNotice() {
    const note = docIssue ? messages[docIssue] :
      signedOut() ? '還沒登入：釘選、隨手記先存在這台裝置；登入後換成你帳號自己的那一份（雲端同步也是登入後才有）。' : '';
    $('ws-note').textContent = note; $('ws-note').hidden = !note;
  }
  let lastLoad = 0;
  function loadAll() {
    lastLoad = Date.now();
    loadToday();
    if (shown('todos') || shown('pins')) loadTodos();
    loadWeek();   // 收起來也要讀：最上面的「今天 N 個安排」用這一份
    if (shown('remind')) loadRemind();
    if (shown('journal')) loadJournal();
    if (shown('share')) loadShare();
  }
  function signedOut() { try { return !!(W && W.draftOwner && W.isCurrentProfile && W.isCurrentProfile() && !W.draftOwner()); } catch (e) { return false; } }
  function goTo(href) { if (W && W.go) W.go(href); else location.href = href; }

  /* ───────── 事件 ───────── */
  const root = $('ws');
  // WebKit can move this two-column scroller by the height of the header
  // while focusing a fully visible button. Keep it still between pointer
  // down and the browser's focus event. Never suppress keyboard scrolling.
  root.addEventListener('mousedown', e => {
    const target = e.target.closest('.ws-grid button:enabled');
    if (!target || e.button !== 0 || !matchMedia('(min-width: 640px)').matches) return;
    const scroller = $('ws-scroll'), y = scroller.scrollTop;
    const rect = target.getBoundingClientRect(), view = scroller.getBoundingClientRect();
    if (rect.top < view.top || rect.bottom > view.bottom) return;
    const restore = () => { if (scroller.scrollTop !== y) scroller.scrollTop = y; };
    target.addEventListener('focus', restore, { once: true });
    requestAnimationFrame(() => target.removeEventListener('focus', restore));
  });
  root.addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]');
    if (g) { e.preventDefault(); closeSheet(); goTo(g.dataset.go); return; }
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true' && b.dataset.a !== 'layout') return;
    const a = b.dataset.a, id = b.dataset.id || '';
    if (a === 'water') water();
    else if (a === 'daily-draw') daily('draw');
    else if (a === 'daily-done') daily('done');
    else if (a === 'today') { S.today = null; hero(); loadToday(); }
    else if (a === 'todos') { S.todos = null; renderTodos(); loadTodos(); }
    else if (a === 'week') { S.week = null; renderWeek(); loadWeek(); }
    else if(a==='calendar-search' && valid()){
      const start=today(),day=b.dataset.day;
      TC.browseCalendar(W,{from:day||ymdOf(start),to:day||ymdOf(addDays(start,6))},b,
        ()=>{if(valid()){loadTodos();loadWeek();}});
    }
    else if(a==='calendar-file' && valid()){
      const start=today();
      TC.exportCalendar(W,{from:ymdOf(start),to:ymdOf(addDays(start,6))},b);
    }
    else if (a === 'agenda-edit' && valid())
      TC.editEvent(W,S.week?.d?.items.find(it=>it.id===id),()=>{ if(valid()){loadTodos();loadWeek();} },b);
    else if (a === 'event' && valid()) TC.openEvent(W, S.week?.d?.items.find(it => it.id === id));
    else if (a === 'remind') { S.remind = null; renderRemind(); loadRemind(); }
    else if (a === 'journal') { S.journal = null; renderJournal(); loadJournal(); }
    else if (a === 'share' && b.dataset.k) shareTog(b.dataset.k);
    else if (a === 'share') { S.share = null; renderShare(); loadShare(); }
    else if (a === 'todo-edit' && valid() && !S.todoBusy[id])
      TC.edit(W,S.todos?.list?.find(t=>t.id===id),()=>{ if(valid()){loadTodos();loadWeek();} });
    else if (a === 'todo-tog') todoTog(id);
    else if (a === 'pin-todo') { togglePin('todo', id); const f = document.querySelector('[data-a="pin-todo"][data-id="' + CSS.escape(id) + '"]'); if (f) f.focus({ preventScroll: true }); }
    else if (a === 'pin-note') { togglePin('note', id); const f = document.querySelector('[data-a="pin-note"][data-id="' + CSS.escape(id) + '"]'); if (f) f.focus({ preventScroll: true }); }
    else if (a === 'unpin') togglePin(b.dataset.type, id);
    else if (a === 'note-open') { closeSheet(); openNote(id); }
    else if (a === 'pick-note') { sheetNotes(); sheetShow('notes', '釘選備忘錄'); }
    else if (a === 'arrange') { sheetArrange(); sheetShow('arrange', '編排區塊'); }
    else if (a === 'arr') arrange(b.dataset.k);
    else if (a === 'day') { S.weekDay = +b.dataset.i || 0; renderWeek(); const f = document.querySelector('[data-a="day"][data-i="' + S.weekDay + '"]'); if (f) f.focus({ preventScroll: true }); }
    else if (a === 'layout') openLayout(b.dataset.name || '');
    else if (a === 'j-save') journalSave();
  });
  root.addEventListener('submit', (e) => {
    const f = e.target.closest('[data-f="todo"]');
    if (!f) return;
    e.preventDefault();
    const inp = f.querySelector('input');
    if (inp && !e.isComposing) todoAdd(inp);
  });
  root.addEventListener('input', (e) => {
    if (e.target.id === 'ws-s' && e.target === $('ws-s')) scratchSave(false);
    else if (e.target.id === 'ws-td-in') S.todoInput = e.target.value;
    else if (e.target.id === 'ws-j') { S.jText = e.target.value; S.jSaved = 0; const st = $('ws-j-st'); if (st) st.textContent = '還沒存'; }
  });
  root.addEventListener('focusout', (e) => { if (e.target.id === 'ws-s' && e.target === $('ws-s')) scratchSave(true); });
  $('ws-back').addEventListener('click', () => { if (closeSheet()) return; if (W && W.back) W.back(); else history.back(); });
  $('ws-widgets').setAttribute('aria-label',window.WarmthI18n?.t('widget.open')||'小組件');
  $('ws-widgets').addEventListener('click', () => {if(W?.live)W.go('Widgets.html',$('ws-widgets'));else toast('請從餘溫主畫面開啟');});
  $('ws-arrange').addEventListener('click', () => { sheetArrange(); sheetShow('arrange', '編排區塊'); });
  $('ws-scrim').addEventListener('click', closeSheet);
  $('ws-sheet-x').addEventListener('click', closeSheet);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.isComposing && closeSheet()) e.preventDefault(); });
  if (W) { const prev = W.handleBack; W.handleBack = () => closeSheet() || (prev ? prev.call(W) : false); }

  // 別的 App（或別的分頁）改了這些資料：重畫本機那幾塊
  window.addEventListener('storage', (e) => {
    if (!valid()) return;
    const k = e.key == null ? '' : e.key.replace(/^idn:[^:]+:/, '');
    if (!e.key || k === KEY) { syncDoc(); return; }
    if (k === 'warmth.notes') { renderPins(); renderFiles(); if (sheetMode === 'notes') sheetNotes(); }
    else if (k === 'warmth.timelab.v1') renderTimelab();
    else if (k === 'warmth.diary') renderFiles();
  });
  if (MS && MS.on) MS.on(() => { if (valid()) renderMood(); });
  // 回到這一頁：本機的幾塊直接重畫；後端的超過 30 秒才重讀
  function resume() {
    if (!valid()) { retirePage(); return; }
    if (document.hidden) return;
    syncDoc();
    renderMood(); renderTimelab(); renderFiles(); renderLayouts(); hero();
    if (Date.now() - lastLoad > 30000) loadAll();
  }
  document.addEventListener('wos:shown', resume);
  document.addEventListener('wos:uncovered', resume);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) resume(); else scratchSave(true); });
  window.addEventListener('pagehide', () => { if (valid()) scratchSave(true); else retirePage(); });
  if (W && W.on) W.on((ev) => {
    if (!ev || ev.type !== 'refresh' || !valid()) return;
    if (ev.scope === 'todos') { if(taskVisit)taskVisit.changed=true; loadTodos(); loadWeek(); }
    else if (ev.scope === 'life:share') loadShare();
    else if (ev.scope === 'all' || ev.scope === 'characters') { S.chars = null; loadAll(); }
  });
  // Read the latest eligible receipt, leaving the workspace unchanged when
  // logging is off or the host is an older build. Never persist this preview.
  const receipt=$('ws-receipt');
  let receiptSeq=0, onScreen=false, queuedReceipt=false, receiptToken=null;
  function clearReceipt(){
    ++receiptSeq;
    receiptToken=null;
    receipt.hidden=true;
    receipt.children[1].textContent='';
  }
  function loadReceipt(){
    if(!valid() || !live() || !onScreen || queuedReceipt)return;
    queuedReceipt=true;
    queueMicrotask(async()=>{
      queuedReceipt=false;
      if(!valid() || !onScreen)return;
      const seq=++receiptSeq;
      try{
        const {recent,token}=await api('/api/core/activity?link=1');
        if(seq!==receiptSeq || !valid() || !onScreen)return;
        if(!recent){clearReceipt();return;}
        const l=window.WarmthI18n;
        const at=new Intl.DateTimeFormat(l.lang(),{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(recent.at);
        receipt.children[0].textContent=l.t('core.title');
        receipt.children[1].textContent=at+' · '+l.t('core.'+recent.topic);
        receiptToken=token;
        receipt.hidden=false;
      } catch { if(seq===receiptSeq)clearReceipt(); }
    });
  }
  receipt.onclick=()=>{
    if(!valid() || !onScreen || receipt.hidden)return;
    W.receiptIntent?.send(receiptToken);
    W.go('Universe.html',receipt);
  };
  // A Home result never takes over an editor or a sheet. Only the visible
  // Workspace may redeem it, and only for the active profile and saved row.
  let taskVisit=null;
  async function openFoundTask(){
    if(!valid()||!live()||!onScreen)return;
    const token=W.findIntent?.take();
    if(!token)return;
    taskVisit?.stop();
    const controller=new AbortController(),{signal}=controller;
    let banner;
    const visit=taskVisit={changed:false,stop(){
      if(taskVisit!==visit)return;
      taskVisit=null;
      clearTimeout(delay);
      clearTimeout(timeout);
      controller.abort();
      banner?.remove();
    }};
    const delay=setTimeout(()=>{
      if(!current()||occupied())return;
      banner=document.createElement('div');
      banner.className='ws-task-opening';
      const label=document.createElement('span'),cancel=document.createElement('button');
      label.setAttribute('role','status');
      label.textContent=window.WarmthI18n.t('find.opening');
      cancel.textContent=window.WarmthI18n.t('common.cancel');
      cancel.type='button';
      cancel.onclick=visit.stop;
      banner.append(label,cancel);
      $('ws').append(banner);
    },220);
    const timeout=setTimeout(()=>{if(current())warn('failed');visit.stop();},15000);
    const current=()=>taskVisit===visit&&valid()&&onScreen&&!document.hidden;
    const occupied=()=>sheetMode||document.querySelector('dialog[open],.yw-td-editor');
    const warn=key=>toast(window.WarmthI18n.t('find.'+key));
    const check=()=>{
      if(!current())return false;
      if(occupied()){warn('taskDraft');return false;}
      if(visit.changed)throw Error('find_changed');
      return true;
    };
    try{
      if(!check())return;
      const hit=await W.findIntent.resolve(token,signal);
      if(!check())return;
      if(!hit.ready)throw Error('find_changed');
      const {todos}=await TC.query(W,{view:'record',id:hit.id},signal);
      if(!check())return;
      const task=todos[0];
      if(!task?.revision||task.id!==hit.id||task.createdBy!=='user')throw Error('find_changed');
      const proof=await api('/api/core/find',{body:{op:'check',tokens:[hit.ready]},signal});
      if(!check())return;
      if(!proof?.current)throw Error('find_changed');
      TC.edit(W,task,()=>{if(valid()){loadTodos();loadWeek();}});
    }catch(error){
      if(current())warn(error?.status===409||error?.message==='find_changed'?'expired':'failed');
    }finally{visit.stop();}
  }
  W?.onVisibility?.(v=>{
    onScreen=v;
    if(v){loadReceipt();openFoundTask();}
    else{taskVisit?.stop();clearReceipt();}
  });
  W?.on?.(ev=>{
    if(!ev || !valid())return;
    if(ev.type==='memory_change' || ev.type==='refresh' && /^(?:core:privacy|an:|character|proactive|relationship|life:outings|privacy|pause|all$)/.test(ev.scope||'')){
      clearReceipt();loadReceipt();
    } else if(ev.type==='refresh' && ev.scope==='core:changes')loadReceipt();
  });
  window.addEventListener('storage',ev=>{
    if(!ev.key || ev.key.includes('warmth.mem.meta.')){clearReceipt();loadReceipt();}
  });
  document.addEventListener('warmth:lang',()=>{loadReceipt();if(valid())renderWeek();});
  function retirePage() {
    if (retired) return;
    retired = true;
    taskVisit?.stop();
    clearReceipt();
    agenda.stop();
    clearTimeout(scratchT);
    discardHeld();
    draft = null; scratchBase = ''; S.todoInput = ''; S.doc = blank(); S.jText = null;
    closeSheet();
    $('ws-grid').replaceChildren(); $('ws-hero').replaceChildren(); $('ws-sheet-b').replaceChildren();
    $('ws-note').textContent = '帳號已切換，請重新開啟工作空間。'; $('ws-note').hidden = false;
  }
  if (W && W.onOwnerChange) W.onOwnerChange(retirePage);
  // 父頁監聽會在 pagehide 解除。返回時先核對原帳號，不能重播舊分頁的存檔。
  window.addEventListener('pageshow',e => {
    if (!valid()) retirePage();
    else if (e.persisted) resume();
  });
  addEventListener('resize', () => { if (valid()) renderLayouts(); });

  if (valid()) { recoverDraft(); renderAll(); loadAll(); } else retirePage();
})();
