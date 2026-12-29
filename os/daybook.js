/* 日程總表＋相遇紀念卡（window.WarmthDaybook，我的 › 聊天與 AI › 待辦與行事曆，2026-12-22）
   五類放在一張表：紀念日、生日、計劃、備忘、生理期。
   - 紀念日、生日：GET /api/life/days（每一筆的「還有幾天」後端算好）；新增、修改、刪除也走它。
   - 計劃（待辦、計畫、約會、公共活動）、備忘（TA 答應的提醒）：GET /api/life/calendar，跟上面那張本週卡同一份。
   - 只在這台裝置的畫面上疊的兩種，預設關，你打開才讀：
       生理期＝月汐（warmth.cycle）的紀錄與估計；手帳／備忘錄提醒＝備忘錄（warmth.notes）裡設了提醒、沒上鎖的筆記。
     這兩種只在這個檔案裡讀 localStorage、直接畫出來：不呼叫任何 API、不進後端的行事曆、不進提示詞。
     開關存在 warmth.local.daybook（warmth.local.* 不跟雲端存檔走）。
   - 相遇紀念卡：跟主畫面「你和 TA」同一份資料（/api/home/pair、os/duo-cfg.js、os/together.js、os/me-avatar.js）。
   WarmthDaybook.mount({ meet, list, inst }) → { refresh(), stop() } */
(function () {
  'use strict';
  if (window.WarmthDaybook) return;
  const LOCAL = 'warmth.local.daybook', DAY = 864e5;
  const KINDS = [['anniversary', '紀念日'], ['birthday', '生日'], ['plan', '計劃'], ['memo', '備忘'], ['cycle', '生理期']];
  const SRC = { todo: 'plan', plan: 'plan', date: 'plan', event: 'plan', reminder: 'memo', birthday: 'birthday', anniversary: 'anniversary' };
  const WD = ['日', '一', '二', '三', '四', '五', '六'];
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = (k, zh, v) => { let s = window.WarmthI18n && window.WarmthI18n.t ? window.WarmthI18n.t('days.' + k, zh) : zh; for (const x in v || {}) s = s.replace('{' + x + '}', v[x]); return s; };
  const p2 = (n) => String(n).padStart(2, '0');
  const ymd = (d) => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const dOf = (s) => { const a = String(s).split('-'); return new Date(+a[0], +a[1] - 1, +a[2]); };
  const add = (s, n) => { const d = dOf(s); d.setDate(d.getDate() + n); return ymd(d); };
  const diff = (a, b) => Math.round((Date.UTC(...ymdNum(b)) - Date.UTC(...ymdNum(a))) / DAY);
  function ymdNum(s) { const a = s.split('-'); return [+a[0], +a[1] - 1, +a[2]]; }
  const svg = (d, s) => '<svg aria-hidden="true" width="' + (s || 18) + '" height="' + (s || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';

  /* ───────── 只在這台裝置的畫面上疊的兩種 ───────── */
  function local() { try { const o = JSON.parse(localStorage.getItem(LOCAL) || '{}'); return { cycle: o.cycle === true, notes: o.notes === true }; } catch (e) { return { cycle: false, notes: false }; } }
  function setLocal(v) { try { localStorage.setItem(LOCAL, JSON.stringify(Object.assign(local(), v))); return true; } catch (e) { return false; } }
  function noteRows(from, to) {
    let db = null;
    try { db = JSON.parse(localStorage.getItem('warmth.notes') || 'null'); } catch (e) { db = null; }
    const out = [];
    for (const n of db && Array.isArray(db.notes) ? db.notes : []) {
      if (!n || !(n.remind > 0) || n.del || n.lock || n.private || n.hidden || typeof n.sample === 'string') continue;
      const d = new Date(n.remind), day = ymd(d);
      if (day < from || day > to) continue;
      out.push({ k: 'memo', id: 'note:' + n.id, date: day, time: p2(d.getHours()) + ':' + p2(d.getMinutes()), title: String(n.title || '').trim() || '未命名的筆記', sub: T('noteSub', '備忘錄的提醒・只在這台裝置'), go: 'Notes.dc.html' });
    }
    return out;
  }
  function cycleOf(from, to) {
    const C = window.MoonCore;
    if (!C) return null;
    let has = null;
    try { has = localStorage.getItem(C.KEY); } catch (e) { has = null; }
    if (!has) return { empty: true, marks: {}, rows: [] };
    const db = C.load(), st = C.stats(db, C.today()), marks = C.marks(db, st, from, to), rows = [];
    const sub = T('cycleSub', '月汐的紀錄・只在這台裝置');
    if (st.inPer) rows.push({ k: 'cycle', id: 'cycle:now', date: C.today(), title: '經期第 ' + (C.diff(st.inPer.s, st.T) + 1) + ' 天', sub, go: 'Cycle.dc.html' });
    if ((db.cfg || {}).predict !== false && st.last && st.conf !== 'none' && !st.inPer) {
      const at = st.next || (st.hi && st.hi >= st.T ? (st.lo > st.T ? st.lo : st.T) : '');   // 紀錄還不夠時月汐只給範圍，這裡也只寫範圍
      if (at && at >= st.T) rows.push({ k: 'cycle', id: 'cycle:next', date: at, title: st.next ? '預計經期開始' : '經期可能快開始', sub: (st.lo && st.hi ? '大約 ' + C.md(st.lo) + '～' + C.md(st.hi) + '，' : '') + '只是估計・只在這台裝置', go: 'Cycle.dc.html' });
    }
    return { empty: !st.last, marks, rows };
  }

  /* ───────── 資料 ───────── */
  function calRow(it, today) {
    const k = SRC[it.src];
    if (!k) return null;
    return { k, id: it.id, date: it.date, time: it.allDay ? '' : it.time, title: it.title, late: it.src === 'todo' && !it.done && it.date < today, done: it.done,
      sub: [it.src === 'todo' ? '待辦' : it.src === 'plan' ? '和' + (it.charName || 'TA') + '約好的計畫' : it.src === 'date' ? '約會' : it.src === 'event' ? 'ANGEL.NET 活動' : it.src === 'reminder' ? (it.charName || 'TA') + '會提醒你' : it.note || '', it.label === 'AI 生成' ? 'AI 生成' : ''].filter(Boolean).join('・'), it };
  }
  function daySub(x) {
    const a = [];
    if (x.from === 'couple' || x.from === 'start') a.push('和' + x.charName + '・情侶空間');
    else if (x.char && x.kind === 'anniversary') a.push('和' + x.charName);
    else if (x.from === 'own') a.push(x.tell ? T('told', '自己記的・TA 也知道') : T('mine', '自己記的・TA 不知道'));
    if (x.yearly) a.push(x.n > 0 && x.kind === 'anniversary' && x.from !== 'start' ? '滿 ' + x.n + ' 年' : T('yearly', '每年'));
    return a.join('・');
  }
  function when(n) { return n === 0 ? T('today', '今天') : n === 1 ? T('tomorrow', '明天') : n === 2 ? T('after', '後天') : n > 0 ? T('left', '還有 {n} 天', { n }) : T('ago', '{n} 天前', { n: -n }); }

  function mount(o) {
    const W = window.WOS, inst = o.inst, S = { sel: 'all', view: 'list', month: '', day: '', all: false, past: false, pastAt: 0, days: null, book: null, err: '', pair: null, ver: 0, dead: false };
    const live = () => !S.dead && W && W.live && W.isCurrentProfile?.() !== false;
    const today = () => (S.days && S.days.today) || ymd(new Date());

    let visible = true, pairTurn = 0;
    const readable = () => visible && live() && inst.state.page === 'todo';
    const size = 20;
    const shows = k => S.sel === 'all' || S.sel === k;
    const chronological = (a,b) => {
      const x = a.date + (a.time || ''), y = b.date + (b.time || '');
      return x < y ? -1 : x > y ? 1 : 0;
    };
    const label = (k, fallback) => window.WarmthI18n?.t?.(k, fallback) || fallback;
    const initial = () => ({ remote: 0, local: 0, prev: null });
    function query(t) {
      const month = S.view === 'month', d = month ? dOf(S.month + '-01') : null;
      const from = month ? S.month + '-01' : add(t, -30);
      const to = month ? ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0)) : add(t, 90);
      const types = month ? 'todo,plan,reminder,date,birthday,anniversary,event' : 'todo,plan,reminder,date,event';
      const src = types.split(',').filter(k => shows(SRC[k])).join(',');
      const key = [from, to, S.sel, S.day].join('|');
      const url = '/api/life/calendar?from=' + from + '&to=' + to + '&src=' + src + (month ? '' : '&open=1') +
        (S.day ? '&day=' + S.day : '') + '&limit=500&view=daybook';
      return { key, month, url: src ? url : '' };
    }
    // Older offline shells know the original 500-row calendar. Preserve its
    // controls and disclose incomplete results until the update is activated.
    function legacy(r, q, remote) {
      const days = {}, seen = new Set();
      const entries = r.items.filter(it => {
        if (q.month) {
          const slots = days[it.date] ||= {};
          slots[it.src] = (slots[it.src] || 0) + 1;
        }
        if (S.day) return it.date === S.day;
        const plan = it.ref?.plan;
        if (!plan) return true;
        if (q.month || seen.has(plan)) return false;
        seen.add(plan);
        return true;
      });
      return { total: entries.length, items: entries.slice(remote, remote + size),
        book: { offset: Math.min(remote, entries.length), size, days }, incomplete: !!r.next || r.total > r.items.length };
    }
    async function load(turn, focus = false) {
      if (!readable()) return;
      const v = ++S.ver, t = ymd(new Date()), q = query(t);
      if (S.book?.key !== q.key) S.book = null;
      const cursor = turn || S.book?.cursor || initial();
      const current = () => v === S.ver && readable();
      S.busy = true;
      S.err = ''; S.retry = null;
      if (!S.book || turn) drawList();
      try {
        if (shows('cycle') && local().cycle && !window.MoonCore) await script('cycle-core.js');
        if (!current()) return;
        const same = turn && S.book && S.book.cursor.remote === cursor.remote;
        const [days, raw] = await Promise.all([
          turn && S.days ? S.days : W.api('/api/life/days'),
          same ? S.book.raw : q.url ? W.api(q.url + '&offset=' + cursor.remote) :
            { items: [], total: 0, book: { offset: 0, size, days: {} } }
        ]);
        if (!current()) return;
        if (!Array.isArray(days?.items) || !Array.isArray(raw?.items)) throw Error('讀不到日程');
        const r = raw.book ? raw : legacy(raw, q, cursor.remote);
        const { offset, days: slots } = r.book;
        if (r.book.size !== size || !Number.isSafeInteger(r.total) || r.total < 0 ||
            offset !== Math.min(r.total, cursor.remote) || r.items.length !== Math.min(size, r.total - offset) ||
            (q.month && !slots)) throw Error('讀不到日程');
        S.days = days;
        // After deletion or an edit that moves the last page, restart
        // the merge. Never consume a cursor against a shorter prefix.
        if (cursor.prev && (offset !== cursor.remote || r.total !== S.book?.total)) {
          S.book = null;
          return load(initial(), focus);
        }
        S.book = { key: q.key, cursor, raw: r, rows: r.items.map(it => calRow(it, t)).filter(Boolean),
          slots, total: r.total, incomplete: r.incomplete };
      } catch (e) {
        if (!current()) return;
        if (e?.status >= 400 && e.status < 500) { S.book = null; S.days = null; }
        S.err = label('set.calendar.failed','讀不到這一頁，請重試。');
        S.retry = turn || null;
      }
      S.busy = false;
      drawList();
      if (!turn || !S.days) drawMeet();
      if (focus && current() && (document.activeElement === document.body || o.list.contains(document.activeElement))) {
        const target = o.list.querySelector(S.err ? '[data-a="retry"]' : '.db-row');
        if (target) {
          if (!target.matches('button')) target.tabIndex = -1;
          target.focus({ preventScroll: true });
          target.scrollIntoView({ block: 'nearest' });
        }
      }
    }
    // Keep one remote slice. The linked history stores only offsets into
    // the two ordered streams. Note titles, dates and cycle data stay here.
    const button = (action, name, off) => '<button type="button" class="db-btn" data-a="' + action + '" data-f="' +
        action + '" ' + (off || S.busy ? 'disabled' : '') + '>' + esc(name) + '</button>';
    function pageBar(start, count, length, past = false) {
      const msg = S.busy && !past ? label('agenda.loading', '讀取中…') : label('agenda.count','第 {i}–{j} 筆，共 {n} 筆')
        .replace('{i}', start + 1).replace('{j}', start + count).replace('{n}', length);
      return '<div class="db-pages">' +
        button(past ? 'past-prev' : 'back', label('agenda.prev','上一頁'), start === 0) +
        '<small role="status">' + esc(msg) + '</small>' +
        button(past ? 'past-next' : 'forward', label('agenda.next','下一頁'), start + count >= length) + '</div>';
    }
    function pageOf(personal, compact) {
      const { rows, total, cursor } = S.book;
      const start = cursor.remote + cursor.local;
      const length = total + personal.length, current = [];
      let i = 0, j = cursor.local;
      while (current.length < (compact ? 8 : size) && (rows[i] || personal[j])) {
        const a = personal[j], b = rows[i];
        current.push(!b || a && chronological(a,b) <= 0 ? personal[j++] : rows[i++]);
      }
      S.forward = start + current.length < length && !compact ?
        { local: j, remote: cursor.remote + i, prev: cursor } : null;
      let controls = '';
      if (S.err) controls += '<div class="db-msg" role="alert">' + esc(S.err) + ' ' +
        button('retry', label('days.retry','再試一次')) + '</div>';
      if (S.book.incomplete) controls += '<p class="db-msg">' + esc(T('limited', '舊版日程未完整載入，請在連線後更新餘溫。')) + '</p>';
      if (compact && length > 8) {
        controls += '<button type="button" class="db-more" data-a="all" data-f="all">' +
          esc(length > size ? T('browse', '分頁瀏覽 {n} 筆', { n:length }) : T('showAll', '顯示全部 {n} 筆', { n:length })) + '</button>';
      } else if (cursor.prev || S.forward) {
        controls += pageBar(start, current.length, length);
      }
      return { current, controls };
    }
    function restart() {
      S.all = false; S.past = false; S.pastAt = 0;
      load(initial());
    }

    /* 清單：接下來的（照日期），一次性又過了的收在最後 */
    function rows() {
      const t = today(), lv = local(), up = [], past = [];
      for (const x of (S.days && S.days.items) || []) (x.in < 0 ? past : up).push({ k: x.kind, id: x.key, date: x.next, title: x.show, sub: daySub(x), day: x });
      // 在一起的整百天：月曆那邊有，清單也要有
      for (const x of (S.days && S.days.items) || []) {
        if (x.from !== 'start' || x.date > t) continue;
        const n = Math.ceil((diff(x.date, t) + 1) / 100) * 100, at = add(x.date, n - 1);
        if (at <= add(t, 90)) up.push({ k: 'anniversary', id: x.key + ':day' + n, date: at, title: T('dayN', '在一起第 {n} 天', { n }), sub: '和' + x.charName + '・情侶空間', day: x });
      }
      // Server items merge with local rows only on the page being drawn.
      if (lv.notes && shows('memo')) up.push(...noteRows(t, add(t, 90)));
      const c = lv.cycle && shows('cycle') ? cycleOf(t, add(t, 90)) : null;
      if (c) up.push(...c.rows);
      up.sort(chronological);
      return { up, past, cycleEmpty: !!(c && c.empty) };
    }
    function rowHtml(r, i) {
      const d = dOf(r.date), n = diff(today(), r.date), tap = r.day ? r.day.edit || r.day.from === 'start' : r.go || (r.it && (window.YWTodoCore.canEditEvent(r.it) || window.YWTodoCore.eventLink(r.it)));
      const inner = '<span class="db-date"><b>' + d.getDate() + '</b><small>' + (d.getMonth() + 1) + ' 月</small></span><span class="db-tx"><b>' + esc(r.title) + '</b><small>' + esc([r.time, '週' + WD[d.getDay()], r.sub].filter(Boolean).join('・')) + '</small></span><span class="db-in' + (n >= 0 && n <= 3 || r.late ? ' hot' : '') + '">' + esc(r.late ? T('late', '過了 {n} 天', { n: -n }) : when(n)) + '</span>';
      return '<li>' + (tap ? '<button type="button" class="db-row" data-a="row" data-i="' + i + '" data-k="' + r.k + '">' + inner + '</button>' : '<div class="db-row" data-k="' + r.k + '">' + inner + '</div>') + '</li>';
    }
    function overlay(cycleEmpty) {
      const lv = local(), sel = S.sel, h = [];
      const one = (k, t, s) => '<label><span>' + t + '<small>' + s + '</small></span><input type="checkbox" role="switch" data-ov="' + k + '"' + (lv[k] ? ' checked' : '') + '></label>';
      if (sel === 'all' || sel === 'cycle') h.push(one('cycle', T('ovCycle', '疊上生理期'), lv.cycle && cycleEmpty ? T('ovCycleNone', '月汐裡還沒有紀錄') : T('ovLocal', '只畫在這台裝置的畫面上，不進行事曆，TA 也看不到')));
      if (sel === 'all' || sel === 'memo') h.push(one('notes', T('ovNotes', '疊上備忘錄的提醒'), T('ovNotesSub', '沒上鎖、設了提醒的筆記。同樣只畫在這台裝置')));
      return h.length ? '<div class="db-ov">' + h.join('') + '</div>' : '';
    }
    function drawList() {
      const el = o.list;
      if (S.dead || !el) return;
      const keep = document.activeElement && el.contains(document.activeElement) ? document.activeElement.getAttribute('data-f') : '';
      const left = el.querySelector('.db-chips') ? el.querySelector('.db-chips').scrollLeft : 0;
      let h = '<div class="db-head"><div><b>' + T('title', '日程總表') + '</b><small>' + T('sub', '接下來的日子都在這裡') + '</small></div>' +
        '<button type="button" class="db-btn" data-a="view" data-f="view">' + (S.view === 'month' ? T('list', '清單') : T('month', '月曆')) + '</button><button type="button" class="db-btn pri" data-a="add" data-f="add">' + T('add', '新增') + '</button></div>';
      if (!W || !W.live) { el.innerHTML = h + '<p class="db-msg">要從餘溫主畫面打開，才讀得到你的日程。</p>'; return; }
      h += '<div class="db-chips" role="group" aria-label="' + T('filter', '要看哪一類') + '">' + [['all', T('all', '全部')]].concat(KINDS.map((k) => [k[0], T(k[0], k[1])])).map((k) => '<button type="button" class="db-chip" data-a="kind" data-k="' + k[0] + '" data-f="k-' + k[0] + '" aria-pressed="' + (S.sel === k[0]) + '">' + (k[0] === 'all' ? '' : '<span class="db-dot"></span>') + k[1] + '</button>').join('') + '</div>';
      S.rows = [];
      if (S.err && !S.book) h += '<div class="db-msg">讀不到你的日程：' + esc(S.err) + '<br><button type="button" class="db-btn" data-a="retry">'+esc(T('retry','再讀一次'))+'</button></div>';
      else if (!S.days || (!S.book && S.view !== 'month')) h += '<p class="db-msg" role="status">正在讀你的日程…</p>';
      else if (S.view === 'month') h += monthHtml();
      else {
        const r = rows(), pick = l => l.filter(x => shows(x.k)), past = pick(r.past);
        const { current, controls } = pageOf(pick(r.up), !S.all);
        S.pastAt = Math.min(S.pastAt, Math.floor(Math.max(0, past.length - 1) / size) * size);
        const earlier = S.past ? past.slice(S.pastAt, S.pastAt + size) : [];
        S.rows = current.concat(earlier);
        if (current.length) h += '<ul class="db-rows">' + current.map(rowHtml).join('') + '</ul>';
        else h += '<p class="db-msg">' + ({ all: '還沒有日子。先記一個紀念日或生日吧。', anniversary: '還沒有紀念日。', birthday: '還沒有生日。先記下你自己的，TA 會記得。', plan: '接下來 90 天沒有計劃。', memo: '接下來 90 天沒有提醒。', cycle: local().cycle ? '目前沒有可以顯示的經期紀錄。' : '打開下面的開關，才會疊上月汐的紀錄。' })[S.sel] + '</p>';
        h += controls;
        if (past.length) h += '<button type="button" class="db-more" data-a="past" data-f="past" aria-expanded="' + S.past + '">' +
          esc(T('past','已經過了的 {n} 個日子', { n: past.length })) + '</button>';
        if (earlier.length) {
          h += '<ul class="db-rows db-earlier">' + earlier.map((x,i) => rowHtml(x, current.length + i)).join('') + '</ul>';
          if (past.length > size) h += pageBar(S.pastAt, earlier.length, past.length, true);
        }
        h += overlay(r.cycleEmpty);
      }
      el.innerHTML = h;
      const ch = el.querySelector('.db-chips'); if (ch) ch.scrollLeft = left;
      if (keep) { const f = el.querySelector('[data-f="' + keep + '"]'); if (f) f.focus({ preventScroll: true }); }
    }
    function monthHtml() {
      const m = S.month, first = dOf(m + '-01'), len = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), from = m + '-01', to = m + '-' + p2(len), lv = local(), ready = !!S.book;
      let list = [];
      const c = lv.cycle && shows('cycle') ? cycleOf(from, to) : null;
      if (lv.notes && shows('memo')) list = noteRows(from, to);
      const by = {}; list.forEach((x) => (by[x.date] = by[x.date] || []).push(x));
      const showC = c && (S.sel === 'all' || S.sel === 'cycle');
      const cm = (d) => { const q = showC && c.marks[d]; return q ? (q.per ? '經期' : q.pred || q.predPer ? '預計經期' : '') : ''; };
      let h = '<div class="db-seg"><button type="button" class="db-ib" data-a="prev" data-f="prev" aria-label="上個月">' + svg('M15 6l-6 6 6 6') + '</button><b aria-live="polite">' + first.getFullYear() + ' 年 ' + (first.getMonth() + 1) + ' 月</b><button type="button" class="db-ib" data-a="next" data-f="next" aria-label="下個月">' + svg('M9 6l6 6-6 6') + '</button></div><div class="db-grid">' + ['一', '二', '三', '四', '五', '六', '日'].map((x) => '<i aria-hidden="true">' + x + '</i>').join('') + '<i></i>'.repeat((first.getDay() + 6) % 7);
      for (let i = 1; i <= len; i++) {
        const d = m + '-' + p2(i), slots = S.book?.slots?.[d] || {}, cy = cm(d);
        const count = (by[d]?.length || 0) + Object.values(slots).reduce((n, x) => n + x, 0);
        const ks = [...new Set(Object.keys(slots).map(src => SRC[src]).concat((by[d] || []).map(x => x.k)))];
        h += '<button type="button" class="db-day' + (d === today() ? ' now' : '') + (cy ? ' wash' : '') + '" data-a="day" data-d="' + d + '" data-f="d' + i + '" aria-pressed="' + (S.day === d) + '" aria-label="' + (first.getMonth() + 1) + ' 月 ' + i + ' 日' + (ks.length ? '，' + count + ' 筆' : '') + (cy ? '，' + cy : '') + '">' + i + '<span>' + ks.slice(0, 4).concat(cy ? ['cycle'] : []).map((k) => '<em data-k="' + k + '"></em>').join('') + '</span></button>';
      }
      h += '</div>';
      if (!ready) return h + '<p class="db-msg" role="status">正在讀這個月…</p>';
      const on = S.day, shown = (on ? by[on] || [] : list).slice();
      if (on && cm(on)) shown.push({ k: 'cycle', id: 'cycle:' + on, date: on, title: cm(on), sub: T('cycleSub', '月汐的紀錄・只在這台裝置'), go: 'Cycle.dc.html' });
      shown.sort(chronological);
      const { current, controls } = pageOf(shown, false);
      S.rows = current;
      h += S.rows.length ? '<ul class="db-rows">' + S.rows.map(rowHtml).join('') + '</ul>' : '<p class="db-msg">' + (on ? '這天沒有安排。' : '這個月沒有安排。') + '</p>';
      h += controls;
      return h + overlay(!!(c && c.empty));
    }

    /* ───────── 相遇紀念卡 ───────── */
    async function loadPair() {
      if (!readable()) return;
      const turn = ++pairTurn;
      await Promise.all(['together.js', 'me-avatar.js', 'duo-cfg.js'].map(script));
      if (!readable() || turn !== pairTurn || !window.WarmthDuo) return;
      const DC = window.WarmthDuo.load();
      try {
        const r = await W.api('/api/home/pair?who=' + encodeURIComponent(DC.who));
        if (!readable() || turn !== pairTurn) return;
        const ch = r && r.character, u = (r && r.user) || {};
        if (!ch) { S.pair = { none: true }; drawMeet(); return; }
        const src = (a) => window.WarmthAvatar ? window.WarmthAvatar.src(a || '') : Promise.resolve('');
        const px = await Promise.all([src(DC.me || u.avatar), src(DC.ch[ch.id] || ch.avatar)]);
        if (!readable() || turn !== pairTurn) return;
        S.pair = { id: ch.id, name: String(ch.name || 'TA'), since: Number(ch.createdAt) || Date.now(), me: String(u.nickname || u.name || '你'), raw: typeof u.avatar === 'string' ? u.avatar : '', pics: px, recent: r.recent ? r.recent.id : '' };
      } catch (e) {
        if (!readable() || turn !== pairTurn) return;
        S.pair = { err: true };
      }
      drawMeet();
    }
    function drawMeet() {
      const el = o.meet, p = S.pair;
      if (S.dead || !el || !p) return;
      if (p.err) { el.innerHTML = '<section class="db-meet" aria-label="' + T('meet', '相遇紀念') + '"><div class="db-empty">' + T('meetErr', '讀不到你和 TA 的資料。') + '<br><button type="button" class="db-btn" data-a="pair">' + T('again', '再讀一次') + '</button></div></section>'; return; }
      if (p.none) { el.innerHTML = '<section class="db-meet" aria-label="' + T('meet', '相遇紀念') + '"><p class="db-empty">還沒有 TA。加了角色之後，這裡會從你們認識那天開始數。</p></section>'; return; }
      const list = ((S.days && S.days.items) || []).filter((x) => x.char === p.id), couple = list.find((x) => x.from === 'start');
      const own = window.WarmthTogether ? window.WarmthTogether.get(p.id) : '', start = own || (couple ? couple.date : ''), from = start || ymd(new Date(p.since)), n = diff(ymd(new Date()), from) * -1 + 1;
      const d = dOf(from), next = list.filter((x) => x.in >= 0 && x.from !== 'start').map((x) => ({ t: x.show, in: x.in }));
      // 下一個整百天、週年都從卡片上那個日子算
      const h = Math.floor(n / 100) * 100 + 100, t0 = ymd(new Date());
      next.push({ t: '第 ' + h + ' 天', in: h - n });
      let y = new Date().getFullYear() - d.getFullYear(), an = '';
      for (;; y++) { const q = new Date(d.getFullYear() + y, d.getMonth(), d.getDate()); if (q.getMonth() !== d.getMonth()) q.setDate(0); an = ymd(q); if (y > 0 && an >= t0) break; if (y > 300) break; }
      next.push({ t: (start ? '在一起 ' : '認識 ') + y + ' 週年', in: diff(t0, an) });
      next.sort((a, b) => a.in - b.in);
      const av = (u, name) => '<span class="db-av"' + (u ? ' style="background-image:url(&quot;' + esc(u) + '&quot;)"' : '') + '>' + (u ? '' : esc(Array.from(name).pop() || '')) + '</span>';
      el.innerHTML = '<section class="db-meet" aria-label="' + T('meet', '相遇紀念') + '"><div class="db-top"><button type="button" class="db-pair" data-a="duo" aria-label="' + T('meetWho', '換一位 TA 或換頭像') + '">' + av(p.pics[0], p.me) + av(p.pics[1], p.name) + '</button><div class="db-who"><b>' + esc(p.me) + ' 和 ' + esc(p.name) + '</b><button type="button" class="db-since" data-a="since">' + d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日' + (start ? '在一起' : '認識') + svg('M4 20l4-1 11-11-3-3L5 16z', 13) + '</button></div></div>' +
        '<div class="db-count"><span>' + (start ? '在一起第' : '認識第') + '</span><strong>' + n.toLocaleString('en-US') + '</strong><span>天</span></div><div class="db-next">' +
        next.slice(0, 2).map((x) => '<div><small>' + esc(x.t) + '</small><b>' + esc(when(x.in)) + '</b></div>').join('') + '</div></section>';
    }

    /* ───────── 新增／修改 ───────── */
    async function edit(x, back) {
      let chars = [];
      try { const r = await W.api('/api/characters?view=duo'); if (Array.isArray(r)) chars = r; } catch (e) { W.toast('角色讀不到，先只能記在自己這裡'); }
      if (!live()) return;
      const D = document.createElement('dialog'), all = (S.days && S.days.items) || [], first = x ? x.kind : S.sel === 'birthday' ? 'birthday' : 'anniversary';
      let kind = first, busy = false, ask = false;
      D.className = 'yw-td-editor yw-db'; D.setAttribute('aria-label', x ? '修改日子' : '新增日子');
      const known = (id) => all.find((i) => i.key === 'birthday:' + id);
      const opt = (v, t, s) => '<option value="' + esc(v) + '"' + (s ? ' selected' : '') + '>' + esc(t) + '</option>';
      const names = chars.map((c) => ({ id: String(c.id), name: String(c.name || 'TA') }));
      const form = () => {
        const b = kind === 'birthday', me = x && x.key === 'birthday:user', taB = x && !me && b && x.from === 'char', cpl = (id) => all.some((i) => i.from === 'start' && i.char === id);
        D.innerHTML = '<form method="dialog" novalidate><h2 tabindex="-1">' + (x ? '修改' + (b ? '生日' : '紀念日') : T('newDay', '新增日子')) + '</h2>' +
          (x ? '' : '<div class="db-seg2" role="group" aria-label="哪一種"><button type="button" data-kind="anniversary" aria-pressed="' + !b + '">' + T('anniversary', '紀念日') + '</button><button type="button" data-kind="birthday" aria-pressed="' + b + '">' + T('birthday', '生日') + '</button></div>') +
          (x ? '' : b ? '<label>誰的生日<select name="who">' + (known('user') ? '' : opt('user', '你自己')) + opt('other', '家人、朋友、其他人') + names.filter((c) => { const k = known(c.id); return !k; }).map((c) => opt('c:' + c.id, c.name)).join('') + '</select></label>'
            : '<label>和誰的日子<select name="who">' + opt('other', '自己記著') + names.map((c) => opt('c:' + c.id, '和' + c.name, S.pair && S.pair.id === c.id && cpl(c.id))).join('') + '</select></label>') +
          (me || taB ? '' : '<label data-r="title">' + (b ? '名字' : '這是什麼日子') + '<input name="title" maxlength="' + (x && x.from === 'couple' ? 20 : 30) + '" autocomplete="off" placeholder="' + (b ? '例如：媽媽' : '例如：第一次看海') + '" value="' + esc(x ? x.title : '') + '"></label>') +
          '<label>日期<input name="date" type="date" min="1900-01-01" max="2999-12-31" value="' + esc(x ? (x.date.length === 10 ? x.date : new Date().getFullYear() + '-' + x.date) : '') + '"></label>' +
          (b || (x && x.from === 'char') ? '' : '<label class="db-ck" data-r="yearly"><span>每年都有<small>關掉就只算這一天</small></span><input type="checkbox" role="switch" name="yearly"' + (!x || x.yearly ? ' checked' : '') + '></label>') +
          (me || taB || (x && x.char) ? '' : '<label class="db-ck" data-r="tell"><span>讓 TA 也知道<small>前幾天和當天，TA 們聊天時可能會提到。關著就只有你看得到</small></span><input type="checkbox" role="switch" name="tell"' + (x && x.tell ? ' checked' : '') + '></label>') +
          '<p data-r="hint"></p><p class="td-status" role="status" aria-live="polite"></p><div class="td-actions">' +
          (x && !me ? '<button type="button" class="db-del" data-a="del">刪除</button>' : '') + '<button type="button" data-a="x">取消</button><button type="submit" class="td-primary">' + (x ? '儲存' : '加進總表') + '</button></div></form>';
        sync();
      };
      const q = (n) => D.querySelector('[name="' + n + '"]');
      const sync = () => {
        const w = q('who') ? q('who').value : '', id = w.slice(0, 2) === 'c:' ? w.slice(2) : '', nm = (names.find((c) => c.id === id) || {}).name || (x && x.charName) || '', b = kind === 'birthday';
        const vis = (r, on) => { const e = D.querySelector('[data-r="' + r + '"]'); if (e) e.hidden = !on; };
        if (!x) { vis('title', !b || w === 'other'); vis('tell', !id && w !== 'user'); }
        const cp = all.some((i) => i.from === 'start' && i.char === (id || (x && x.from !== 'own' && x.char)));
        const hint = D.querySelector('[data-r="hint"]');
        hint.textContent = b && (w === 'user' || (x && x.key === 'birthday:user')) ? '會存進你的個人資料，TA 們前幾天和當天會記得。' : b && (id || (x && x.char)) ? '會存進' + nm + '的角色設定。' : !b && (id || (x && x.char)) ? (cp ? '會存進你和' + nm + '的情侶空間，' : '會存進' + nm + '的角色設定，') + 'TA 前幾天和當天會自己想起來。' : '';
        hint.hidden = !hint.textContent;
      };
      const say = (s) => { D.querySelector('.td-status').textContent = s; };
      const close = () => { D.close(); };
      form();
      D.addEventListener('close', () => { D.remove(); try { if (back && back.isConnected) back.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } });
      D.addEventListener('change', sync); D.addEventListener('input', () => { if (!busy && !ask) say(''); });
      D.addEventListener('cancel', (e) => { if (busy) e.preventDefault(); });
      const send = async (method, body) => {
        if (busy) return;
        busy = true; say('儲存中…'); D.querySelectorAll('button,input,select').forEach((e) => { e.disabled = true; });
        try {
          const r = await W.api('/api/life/days' + (x ? '/' + encodeURIComponent(x.key) : ''), { method, body: Object.assign(body, x ? { was: { title: x.title, date: x.date } } : {}) });
          if (!r || r.error || !r.ok) throw new Error((r && r.error) || '沒有存成功');
          busy = false;
          if (!live()) return;
          close(); W.toast(method === 'DELETE' ? '已刪除' : x ? '已儲存' : '已加進總表');
          S.sel === 'all' || S.sel === kind || (S.sel = 'all');
          load(); if (inst && inst.calLoad) inst.calLoad();
        } catch (e) {
          busy = false; D.querySelectorAll('button,input,select').forEach((el) => { el.disabled = false; });
          say(String((e && e.message) || '沒有存成功，再試一次').slice(0, 100));
        }
      };
      D.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b || busy) return;
        if (b.dataset.kind) { kind = b.dataset.kind; form(); D.querySelector('[data-kind="' + kind + '"]').focus(); }
        else if (b.dataset.a === 'x') close();
        else if (b.dataset.a === 'del') { if (!ask) { ask = true; b.textContent = '確定刪除'; say('刪掉就找不回來。'); } else send('DELETE', {}); }
      });
      D.addEventListener('submit', (e) => {
        e.preventDefault();
        const w = q('who') ? q('who').value : '', title = q('title') && !q('title').closest('label').hidden ? q('title').value.trim() : '', date = q('date').value;
        if (q('title') && !q('title').closest('label').hidden && !title) { say(kind === 'birthday' ? '寫一下是誰的生日。' : '幫這個日子取個名字。'); q('title').focus(); return; }
        if (!date) { say('選一個日期。'); q('date').focus(); return; }
        const body = { kind, date };
        if (title) body.title = title;
        if (q('yearly')) body.yearly = q('yearly').checked;
        if (q('tell') && !q('tell').closest('label').hidden) body.tell = q('tell').checked;
        if (!x) { if (w === 'user') body.who = 'user'; else if (w.slice(0, 2) === 'c:') body.char = w.slice(2); }
        send(x ? 'PUT' : 'POST', body);
      });
      document.body.appendChild(D); D.showModal(); D.querySelector('h2').focus({ preventScroll: true });
    }

    /* ───────── 事件 ───────── */
    function onClick(e) {
      const b = e.target.closest('[data-a]');
      if (!b || S.dead) return;
      const a = b.getAttribute('data-a');
      if (a === 'kind') { S.sel = b.getAttribute('data-k'); restart(); }
      else if (a === 'view') { S.view = S.view === 'month' ? 'list' : 'month'; S.day = ''; S.month = today().slice(0, 7); restart(); }
      else if (a === 'prev' || a === 'next') { const d = dOf(S.month + '-01'); d.setMonth(d.getMonth() + (a === 'next' ? 1 : -1)); S.month = ymd(d).slice(0, 7); S.day = ''; restart(); }
      else if (a === 'day') { const d = b.getAttribute('data-d'); S.day = S.day === d ? '' : d; restart(); }
      else if (a === 'all') { S.all = true; drawList(); }
      else if (a === 'forward' || a === 'back') {
        const target = a === 'forward' ? S.forward : S.book?.cursor.prev;
        if (target && !S.busy) load(target, true);
      }
      else if (a === 'past') { S.past = !S.past; drawList(); }
      else if (a === 'past-prev' || a === 'past-next') {
        S.pastAt = Math.max(0, S.pastAt + (a === 'past-prev' ? -size : size));
        drawList();
        o.list.querySelector('.db-earlier button')?.focus();
      }
      else if (a === 'pair') loadPair();
      else if (a === 'retry' && !S.busy) load(S.retry, true);
      else if (a === 'add') { if (live()) edit(null, b); else W && W.toast && W.toast('要從餘溫主畫面打開才能新增'); }
      else if (a === 'duo') openDuo();
      else if (a === 'since') openSince();
      else if (a === 'row') {
        const r = S.rows[+b.getAttribute('data-i')];
        if (!r) return;
        if (r.day) { if (r.day.from === 'start') couple(r.day.char); else edit(r.day, b); }
        else if (r.go) W.go(r.go);
        else if (r.it) {
          const it = r.it, ref = it.ref || {};
          // 月曆裡的紀念日、生日：找回總表那一筆來改
          if (ref.couple || ref.day || it.src === 'birthday' || it.src === 'anniversary') {
            const key = ref.day ? 'own:' + ref.day : ref.couple ? 'couple:' + ref.couple + ':' + (ref.start ? 'start' : ref.date) : it.id.replace(/:\d{4}-\d{2}-\d{2}$/, '').replace(/^anniversary:/, 'char:');
            const x = S.days.items.find((i) => i.key === key);
            if (x && x.from === 'start') couple(x.char); else if (x && x.edit) edit(x, b); else W.toast('這是角色設定的一部分，不能在這裡改');
          } else if (window.YWTodoCore.canEditEvent(it)) window.YWTodoCore.editEvent(W, it, () => { if (live()) { load(); if (inst) { inst.todosLoad(); inst.calLoad(); } } }, b);
          else window.YWTodoCore.openEvent(W, it);
        }
      }
    }
    function couple(id) { try { sessionStorage.setItem('cp.cur', id); } catch (e) { /* 略過：會打開上次那一位 */ } W.go('Couple.html'); }
    function onChange(e) {
      const k = e.target && e.target.getAttribute && e.target.getAttribute('data-ov');
      if (!k) return;
      if (!setLocal({ [k]: e.target.checked })) { W.toast('這台裝置存不了這個選擇'); drawList(); return; }
      if (k === 'cycle' && e.target.checked && !window.MoonCore) script('cycle-core.js').then(() => { if (!window.MoonCore) W.toast('月汐的資料讀不到，稍後再試'); if (readable()) restart(); }); else restart();
    }
    function openDuo() {
      const p = S.pair; if (!p || !live()) return;
      W.api('/api/characters?view=duo').then((chars) => { if (live()) window.WarmthDuo.open({ chars: chars.map((c) => ({ id: c.id, name: String(c.name || 'TA').slice(0, 10), avatar: c.avatar })), recentId: p.recent, me: { name: p.me, raw: p.raw }, changed: loadPair }); }).catch(() => W.toast('讀取角色失敗，請稍後重試'));
    }
    function openSince() { const p = S.pair; if (p && window.WarmthTogether) window.WarmthTogether.open({ id: p.id, name: p.name, done: drawMeet }); }
    const onStore = (e) => { if (!readable()) return; if (!e.key || /^warmth\.(notes|cycle|local\.daybook)$/.test(e.key)) restart(); if (!e.key || /^warmth\.(together\.|home\.duo)/.test(e.key)) loadPair(); };
    const els = [o.meet, o.list];
    els.forEach((el) => { el.addEventListener('click', onClick); el.addEventListener('change', onChange); });
    window.addEventListener('storage', onStore);
    let tm = 0;
    function cancelReads() {
      clearTimeout(tm);
      ++S.ver; ++pairTurn; S.busy = false;
    }
    function refresh(delay = 50) {
      clearTimeout(tm);
      if (!visible || S.dead) return;
      // 回到設定時可能正要關閉日程總表。等切頁完成再決定是否重讀。
      tm = setTimeout(() => { if (readable()) { load(); loadPair(); } }, delay);
    }
    const unsubscribe = W?.on?.((ev) => {
      if (ev?.type === 'refresh' && (!ev.scope || /^(all|todos|plans|life|characters?|profile|user|couple)/.test(ev.scope))) refresh(300);
    });
    const stopVisibility = W?.onVisibility?.((on) => {
      if (on === visible) return;
      visible = on;
      if (on) refresh();
      else cancelReads();
    });
    drawList(); load(); loadPair();
    return {
      refresh,
      stop() {
        if (S.dead) return;
        S.dead = true;
        cancelReads();
        unsubscribe?.();
        stopVisibility?.();
        window.removeEventListener('storage', onStore);
        els.forEach((el) => { el.removeEventListener('click', onClick); el.removeEventListener('change', onChange); });
      }
    };
  }
  const loading = {};
  function script(src) {
    return loading[src] || (loading[src] = new Promise((ok) => { if ({ 'together.js': 'WarmthTogether', 'me-avatar.js': 'WarmthAvatar', 'duo-cfg.js': 'WarmthDuo', 'cycle-core.js': 'MoonCore' }[src] in window) { ok(true); return; } const s = document.createElement('script'); s.src = src; s.onload = () => ok(true); s.onerror = () => { delete loading[src]; ok(false); }; document.head.appendChild(s); }));
  }
  window.WarmthDaybook = { mount, noteRows, cycleOf, local };
})();
