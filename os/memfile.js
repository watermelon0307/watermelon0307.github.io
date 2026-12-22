/* 記憶檔案（os/MemFile.html 的邏輯）
   一、檔案：關於你／最近掛心／以前的事，每條有級別（每次都帶／相關才帶／問到才帶）、其他叫法、哪些角色看得到、紀錄與復原。
       後端 /api/memfile（yw-memfile.js）。新的一條預設誰都看不到，除非你正在看某位角色的檔案（那就先勾好 TA，存之前看得到、改得掉）。
   二、整理過去的聊天：選角色、哪段聊天、哪段時間 → 先說幾則、會用幾次模型 → 一批一批整理（每批最多 60 則）→ 看過、改過、挑過才存。
       GET /api/conversations/:id/memo-range（只算數，不送內容）、POST …/memorize {ids,strict}（一批＝一次模型）、{resume}（草稿還在就不重花）、{save}。
       做到哪裡存在 /api/memfile/sum，關掉再打開可以接著做；存過的不會重複寫（記憶照草稿的領取券、檔案照固定編號）。
   使用者的文字一律 esc 之後才放進畫面。 */
(function () {
  'use strict';
  const W = window.WOS || null, F = window.YWMemFile || {};
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const enc = encodeURIComponent, len = (s) => Array.from(String(s || '')).length;
  const toast = (m) => { try { if (W && W.toast) W.toast(m); } catch (e) { /* 略過 */ } };
  const api = (p, o) => (W && W.live ? W.api(p, o) : Promise.reject(new Error('要從餘溫主畫面打開才看得到')));
  const why = (e) => String((e && e.message) || '連線失敗').slice(0, 180);
  const img = (u) => (typeof u === 'string' && /^(https?:|data:image\/|blob:|\/|\.\/)/i.test(u.trim()) ? u.trim() : '');
  const TAB = { you: '關於你', mind: '最近掛心', past: '以前的事' };
  const TAB_HINT = { you: '習慣、喜好、身邊的人，不太會變的事', mind: '這陣子在忙、在擔心、在等的事', past: '發生過、想讓 TA 知道的事' };
  const LEVEL = { always: '每次都帶', topic: '相關才帶', asked: '問到才帶' };
  const LEVEL_HINT = { always: '每次聊天都會放進去，佔字數最多', topic: '你提到這個主題或叫法時才放進去', asked: '你問 TA 記不記得時才放進去' };
  const ACT = { add: '你寫的', card: '你在聊天裡按了「記下來」', edit: '你改過', del: '你刪除了', back: '你復原了', undo: '你回到舊的寫法' };
  const DAY = 864e5, SIZE = 60;
  const P = {
    user: 'M12 12a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2zM5 19.5c.6-3.4 3.4-5.2 7-5.2s6.4 1.8 7 5.2', eye: 'M3 12s3.2-5.5 9-5.5S21 12 21 12s-3.2 5.5-9 5.5S3 12 3 12zM12 14.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6z',
    warn: 'M12 4.5 21 19H3zM12 10v4M12 16.6h.01', film: 'M4 6h16v12H4zM4 10h16M8 6v4M16 6v4', right: 'M9.5 6l6 6-6 6', clock: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5V12l3 2',
    del: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13', check: 'M5.5 12.5l4 4 9-9', chat: 'M5 6h14v10H10l-4 3.5V16H5z', spark: 'M12 4.5l1.6 4.4 4.4 1.6-4.4 1.6L12 16.5l-1.6-4.4-4.4-1.6 4.4-1.6z'
  };
  const svg = (k) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + P[k] + '"/></svg>';
  const p2 = (n) => String(n).padStart(2, '0');
  const ymd = (t) => { const d = new Date(t); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
  const when = (t) => { const d = new Date(t), y = d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + ' 年 '; return y + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); };
  const day = (t) => { const d = new Date(t); return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate(); };
  const rid = () => { const a = new Uint8Array(9); crypto.getRandomValues(a); return Array.from(a, (x) => x.toString(36).padStart(2, '0')).join('').slice(0, 14); };

  const S = { d: null, err: '', tab: 'you', who: '', view: 'file', sheet: '', form: null, dead: false, stale: false, sum: null };
  const chars = () => (S.d && S.d.chars) || [];
  const charOf = (id) => chars().find((c) => c.id === id) || null;
  const nameOf = (id) => (charOf(id) || {}).name || 'TA';
  const face = (c, cls) => '<span class="mf-av ' + (cls || '') + '" aria-hidden="true">' + (img(c.avatar) ? '<img src="' + esc(img(c.avatar)) + '" alt="" loading="lazy" decoding="async">' : esc(Array.from(c.name || 'T')[0])) + '</span>';

  /* ───────── 讀資料 ───────── */
  let turn = 0;
  async function load() {
    const my = ++turn;
    try {
      const d = await api('/api/memfile'), sig = JSON.stringify(d); if (my !== turn || S.dead) return;
      const same = S.sig === sig;
      S.d = d; S.err = ''; S.sig = sig; if (S.who && !charOf(S.who)) S.who = '';
      if (same) return;   // 內容沒變就不重畫：手指正按著的按鈕不會被換掉
    } catch (e) { if (my !== turn || S.dead) return; S.err = why(e); S.sig = ''; }
    paint();
  }
  /* ───────── 畫面：檔案 ───────── */
  const seen = () => S.d.entries.filter((it) => !S.who || it.scope.includes(S.who));
  function entry(it) {
    const who = it.scope.map(charOf).filter(Boolean), over = S.who && ((S.d.meters[S.who] || {}).over || []).includes(it.id);
    return '<li><button type="button" class="mf-it" data-m="open" data-id="' + esc(it.id) + '">' +
      (it.name ? '<b class="mf-n">' + esc(it.name) + '</b>' : '') + '<span class="mf-c">' + esc(it.content) + '</span>' +
      (it.aliases.length ? '<span class="mf-al">也叫 ' + esc(it.aliases.join('、')) + '</span>' : '') +
      '<span class="mf-ft">' + (who.length ? '<span class="mf-avs">' + who.slice(0, 4).map((c) => face(c, 's')).join('') + '</span><span>' + esc(who.length === 1 ? who[0].name + ' 看得到' : who.length <= 2 ? who.map((c) => c.name).join('、') + ' 看得到' : who.length + ' 位角色看得到') + '</span>'
        : '<span class="mf-warn">' + svg('eye') + '還沒選誰看得到</span>') +
      (over ? '<span class="mf-warn">' + svg('warn') + '放不下，提到時才會帶</span>' : '') + '</span></button></li>';
  }
  function meterCard() {
    if (!S.who) return '';
    const c = charOf(S.who), m = S.d.meters[S.who] || { used: 0, max: S.d.budget, over: [] }, cap = m.cap || Math.floor(m.max * .7), pct = Math.min(100, Math.round(m.used / cap * 100));   // 「每次都帶」最多用七成，剩下的留給聊到才帶的
    return '<section class="mf-meter wk-card"><div class="mf-mh"><b>每次聊天會放進去</b><span class="wk-num">' + m.used + '／' + cap + ' 字</span></div>' +
      '<span class="wk-progress" role="progressbar" aria-valuemin="0" aria-valuemax="' + cap + '" aria-valuenow="' + m.used + '" aria-label="每次聊天會放進去的字數"><i style="width:' + pct + '%"></i></span>' +
      '<p>' + (c && !c.longTerm ? esc(c.name) + ' 的長期記憶關著，這份檔案不會帶給 TA。到角色設定打開就會。'
        : m.over.length ? '有 ' + m.over.length + ' 條「每次都帶」放不下。把次要的改成「相關才帶」，或到右上角把字數調高。'
        : '另外留 ' + (m.max - cap) + ' 字給「相關才帶」和「問到才帶」，提到時才放進去。') + '</p></section>';
  }
  function paintFile() {
    const box = $('mf-file'), d = S.d;
    $('mf-bar').hidden = !d;
    if (!d) {
      box.innerHTML = S.err ? '<div class="mf-empty"><p>' + esc(S.err) + '</p><button type="button" class="wk-btn-ghost" data-m="retry">重新讀取</button></div>' : '<p class="mf-wait" role="status">讀取中…</p>';
      return;
    }
    const list = seen(), n = (t) => list.filter((it) => it.tab === t).length, rows = list.filter((it) => it.tab === S.tab);
    let h = '<p class="mf-lead">你讓 TA 們知道的事，一條一條由你決定。TA 想加的會先在聊天裡問你。只用在一對一的聊天和通話，群聊、小說模式、平行漫遊都不會用到。</p>';
    h += '<div class="mf-who" role="group" aria-label="看誰的檔案"><button type="button" data-m="who" data-id="" aria-pressed="' + !S.who + '"><span class="mf-av all" aria-hidden="true">' + svg('user') + '</span><span>全部</span></button>' +
      d.chars.slice().sort((a, b) => (d.meters[b.id] ? 1 : 0) - (d.meters[a.id] ? 1 : 0)).map((c) => '<button type="button" data-m="who" data-id="' + esc(c.id) + '" aria-pressed="' + (S.who === c.id) + '">' + face(c) + '<span>' + esc(c.name) + '</span></button>').join('') + '</div>';
    h += meterCard();
    h += '<div class="mf-tabs"><div class="wk-seg wk-cap-soft" role="tablist" data-no-press data-wk-capsule="mf-tab" aria-label="檔案的分頁">' + Object.keys(TAB).map((t) => '<button type="button" role="tab" id="mf-t-' + t + '" data-m="tab" data-t="' + t + '" aria-controls="mf-panel" aria-selected="' + (S.tab === t) + '"' + (S.tab === t ? '' : ' tabindex="-1"') + '>' + TAB[t] + '<small>' + (n(t) || '') + '</small></button>').join('') + '</div></div>';
    h += '<div id="mf-panel" role="tabpanel" aria-labelledby="mf-t-' + S.tab + '">';
    if (!rows.length) h += '<div class="mf-empty wk-card"><b>' + (S.who ? '還沒有讓 ' + esc(nameOf(S.who)) + ' 知道的事' : '這一頁還沒有東西') + '</b><p>' + TAB_HINT[S.tab] + '。</p></div>';
    else Object.keys(LEVEL).forEach((l) => {
      const r = rows.filter((it) => it.level === l);
      if (r.length) h += '<section class="mf-sec"><h2>' + LEVEL[l] + '<small>' + LEVEL_HINT[l] + '</small></h2><ul class="wk-card">' + r.map(entry).join('') + '</ul></section>';
    });
    h += '</div><div class="mf-more wk-card"><button type="button" data-m="sum">' + svg('film') + '<span><b>整理過去的聊天</b><small>選一段時間，整理成草稿，看過再存</small></span>' + svg('right') + '</button>' +
      (d.deleted.length ? '<button type="button" data-m="bin">' + svg('del') + '<span><b>刪掉的</b><small>' + d.deleted.length + ' 條，可以復原</small></span>' + svg('right') + '</button>' : '') + '</div>';
    const y = $('mf-scroll').scrollTop, x = (box.querySelector('.mf-who') || {}).scrollLeft || 0;
    box.innerHTML = h;
    box.querySelector('.mf-who').scrollLeft = x; $('mf-scroll').scrollTop = y;
  }
  function paint() {
    const sum = S.view === 'sum';
    $('mf-title').textContent = sum ? '整理過去的聊天' : '記憶檔案';
    $('mf-set').hidden = sum; $('mf-file').hidden = sum; $('mf-sum').hidden = !sum;
    if (sum) { $('mf-bar').hidden = true; paintSum(); } else paintFile();
  }

  /* ───────── 抽屜 ───────── */
  let sheetTimer = 0, sheetFrom = null;
  function sheet(mode, title, body, foot, focus) {
    S.sheet = mode;
    $('mf-sheet-t').textContent = title; $('mf-sheet-b').innerHTML = body; $('mf-sheet-f').innerHTML = foot || ''; $('mf-sheet-f').hidden = !foot; $('mf-sheet-b').scrollTop = 0;
    const el = $('mf-sheet'), dim = $('mf-scrim');
    if (!el.classList.contains('on')) {
      sheetFrom = document.activeElement; clearTimeout(sheetTimer); el.hidden = dim.hidden = false;
      $('mf-scroll').inert = $('mf-bar').inert = $('mf-set').inert = true;   // 返回鍵留著：按了先收抽屜，外殼也不會再疊一顆「主畫面」
      requestAnimationFrame(() => { el.classList.add('on'); dim.classList.add('on'); });
    }
    const f = (focus && $('mf-sheet-b').querySelector(focus)) || $('mf-sheet-x'); f.focus({ preventScroll: true });
  }
  function shut() {
    if (!S.sheet) return false;
    S.sheet = ''; S.form = null;
    const el = $('mf-sheet'), dim = $('mf-scrim'); el.classList.remove('on'); dim.classList.remove('on');
    $('mf-scroll').inert = $('mf-bar').inert = $('mf-set').inert = false;
    const id = sheetFrom && sheetFrom.dataset && sheetFrom.dataset.id, back = sheetFrom && sheetFrom.isConnected ? sheetFrom : id ? document.querySelector('.mf-it[data-id="' + CSS.escape(id) + '"]') : null;
    if (back) back.focus({ preventScroll: true });
    sheetTimer = setTimeout(() => { if (!S.sheet) { el.hidden = dim.hidden = true; $('mf-sheet-b').innerHTML = ''; } }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 380);
    if (S.stale) { S.stale = false; load(); }
    return true;
  }
  const sure = (title, text, yes, act, bad) => sheet('ask', title, '<p class="mf-p">' + esc(text) + '</p>', '<button type="button" class="wk-btn-ghost" data-m="ask-no">取消</button><button type="button" class="wk-btn' + (bad ? ' bad' : '') + '" data-m="ask-yes">' + esc(yes) + '</button>') || (S.ask = act);
  const fail = (t) => { const e = $('mf-er'); if (e) { e.textContent = t; e.hidden = !t; if (t) e.scrollIntoView({ block: 'nearest' }); } else if (t) toast(t); };

  /* ───────── 一條：新增、修改 ───────── */
  function form(it) {
    const f = S.form = it ? { id: it.id, rev: it.updatedAt, tab: it.tab, level: it.level, name: it.name, content: it.content, aliases: it.aliases.slice(), scope: it.scope.filter(charOf), it: it }
      : { opId: 'n_' + rid(), tab: S.tab, level: 'topic', name: '', content: '', aliases: [], scope: S.who ? [S.who] : [] };
    f.raw = JSON.stringify([f.tab, f.level, f.name, f.content, f.aliases, f.scope]);
    sheet('form', it ? '改這一條' : '加一條', '', '<button type="button" class="wk-btn" data-m="save">存起來</button>');
    paintForm(it ? '' : '#mf-content');
  }
  const seg = (k, map, cur) => '<div class="mf-chips" role="radiogroup" aria-label="' + (k === 'tab' ? '放在哪一頁' : '什麼時候帶給 TA') + '">' + Object.keys(map).map((v) => '<button type="button" role="radio" data-m="pick" data-k="' + k + '" data-v="' + v + '" aria-checked="' + (v === cur) + '">' + map[v] + '</button>').join('') + '</div>';
  function aliasHtml() {
    const f = S.form, issue = F.aliasIssue || (() => ''), bad = f.aliases.map((a) => [a, issue(a)]).filter((x) => x[1]), n = f.name && issue(f.name);
    return '<div class="mf-tags">' + f.aliases.map((a, i) => '<span' + (issue(a) ? ' class="bad"' : '') + '><u>' + esc(a) + '</u><button type="button" data-m="al-x" data-i="' + i + '" aria-label="拿掉「' + esc(a) + '」">×</button></span>').join('') + '</div>' +
      (n ? '<p class="mf-warn">「' + esc(f.name) + '」' + esc(n) + '，不會拿來比對。可以在這裡加別的叫法。</p>' : '') + bad.map((x) => '<p class="mf-warn">「' + esc(x[0]) + '」' + esc(x[1]) + '，不會拿來比對。</p>').join('');
  }
  const whoHtml = () => chars().map((c) => '<button type="button" role="checkbox" data-m="scope" data-id="' + esc(c.id) + '" aria-checked="' + S.form.scope.includes(c.id) + '">' + face(c, 's') + '<span>' + esc(c.name) + '</span><i>' + svg('check') + '</i></button>').join('');
  const whoNote = () => { const n = S.form.scope.length; return n ? '只有勾起來的 ' + n + ' 位看得到。' : '還沒選：存了之後誰都看不到，之後可以再選。'; };
  function paintForm(focus) {
    const f = S.form;
    $('mf-sheet-b').innerHTML =
      '<label class="mf-f"><span>要記的事<small id="mf-count" class="wk-num">' + len(f.content) + '／300</small></span><textarea class="wk-input" id="mf-content" rows="3" maxlength="300" placeholder="例如：對花生過敏">' + esc(f.content) + '</textarea></label>' +
      '<label class="mf-f"><span>主題<small>可以不填</small></span><input class="wk-input" id="mf-name" maxlength="24" placeholder="例如：小狗、面試" value="' + esc(f.name) + '"></label>' +
      '<div class="mf-f"><label for="mf-alias"><span>其他叫法<small>你說到哪一種，TA 都知道是同一件事</small></span></label><div class="mf-add"><input class="wk-input" id="mf-alias" maxlength="16" placeholder="例如：豆豆" enterkeyhint="done"' + (f.aliases.length >= 8 ? ' disabled' : '') + '><button type="button" class="wk-btn-ghost" data-m="al-add">加入</button></div><div id="mf-als">' + aliasHtml() + '</div></div>' +
      '<div class="mf-f"><span>放在哪一頁</span>' + seg('tab', TAB, f.tab) + '<p id="mf-tabh">' + TAB_HINT[f.tab] + '</p></div>' +
      '<div class="mf-f"><span>什麼時候帶給 TA</span>' + seg('level', LEVEL, f.level) + '<p id="mf-levelh">' + LEVEL_HINT[f.level] + '</p></div>' +
      '<div class="mf-f"><span>誰看得到' + (chars().length > 1 ? '<button type="button" class="mf-link" data-m="scope-all">' + (f.scope.length ? '全部取消' : '全部勾選') + '</button>' : '') + '</span><p id="mf-whoh">' + whoNote() + '</p>' +
      (chars().length ? '<div class="mf-roles" id="mf-roles">' + whoHtml() + '</div>' : '<p>還沒有角色。</p>') + '</div>' +
      '<p class="mf-er" id="mf-er" role="alert" hidden></p>' +
      (f.id ? '<div class="mf-tools"><button type="button" class="mf-link" data-m="log">' + svg('clock') + '看紀錄</button><button type="button" class="mf-link bad" data-m="del">' + svg('del') + '刪除</button></div><p class="mf-src">' + esc(srcOf(f.it)) + '</p>' : '');
    if (focus) { const e = $('mf-sheet-b').querySelector(focus); if (e) e.focus({ preventScroll: true }); }
  }
  const srcOf = (it) => ({ chat: (it.by && charOf(it.by) ? nameOf(it.by) + ' 在聊天裡提的，' : '從聊天裡來的，') + '你按了「記下來」', sum: '從整理過去的聊天來的，你看過才存' }[it.source] || '你自己寫的') + ' · ' + when(it.createdAt) + (it.updatedAt - it.createdAt > 1000 ? ' · 上次改 ' + when(it.updatedAt) : '');
  function read() {
    const f = S.form; if (!f || !$('mf-content')) return;
    f.content = $('mf-content').value; f.name = $('mf-name').value.trim();
  }
  function addAlias() {
    const f = S.form, el = $('mf-alias'); if (!f || !el) return;
    const v = (F.aliasList || ((x) => x))(f.aliases.concat(el.value.split(/[、,，|]/)));
    f.aliases = v; el.value = ''; el.disabled = v.length >= 8; $('mf-als').innerHTML = aliasHtml();
  }
  async function save(btn, force) {
    const f = S.form; if (!f || f.busy) return;
    read(); if ($('mf-alias') && $('mf-alias').value.trim()) addAlias();
    if (!f.content.trim()) { fail('寫一句要記的事'); $('mf-content').focus(); return; }
    f.busy = true; if (btn) { btn.disabled = true; btn.textContent = '正在存…'; } fail('');
    const body = { tab: f.tab, level: f.level, name: f.name, content: f.content, aliases: f.aliases, scope: f.scope };
    try {
      await api('/api/memfile' + (f.id ? '/' + enc(f.id) : ''), { method: f.id ? 'PUT' : 'POST', body: f.id ? Object.assign(body, force ? {} : { rev: f.rev }) : Object.assign(body, { opId: f.opId }) });
      if (S.form !== f) { load(); return; }
      S.tab = f.tab; if (S.who && !f.scope.includes(S.who)) S.who = '';
      S.stale = false; shut(); toast(f.scope.length ? '存好了' : '存好了，還沒有選誰看得到'); paint(); load();
    } catch (e) {
      f.busy = false; if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = '存起來'; }
      const d = (e && e.data) || {};
      if (d.code === 'MEMFILE_STALE' && d.entry) { clash(f, d.entry); return; }
      // 已經寫進去、只是還沒存妥：接下來就當成改這一條，不會多一條
      if (d.code === 'MEMFILE_SAVE' && d.entry) { f.id = d.entry.id; f.rev = d.entry.updatedAt; f.it = d.entry; }
      if (S.form === f) fail(why(e)); else toast(why(e));
    }
  }
  function clash(f, cur) {
    S.clash = { f: f, cur: cur };
    sheet('clash', '這一條在別的地方改過了', '<div class="mf-f"><span>現在的</span><p class="mf-q">' + esc(cur.content) + '</p></div><div class="mf-f"><span>你剛剛寫的</span><p class="mf-q">' + esc(f.content) + '</p></div><p class="mf-p">換掉之後，現在的寫法還在紀錄裡。</p>',
      '<button type="button" class="wk-btn-ghost" data-m="clash-cur">看現在的</button><button type="button" class="wk-btn" data-m="clash-mine">用我寫的</button>');
  }
  /* ───────── 紀錄、刪除、復原 ───────── */
  async function logs() {
    const f = S.form, id = f.id; read();
    if (dirty()) { fail('先把改到一半的存起來，或關掉再看紀錄'); return; }
    try {
      const r = await api('/api/memfile/' + enc(id) + '/log'); if (S.form !== f) return;
      S.log = id;
      sheet('log', '這一條的紀錄', '<ol class="mf-log">' + r.log.map((x, i) => {
        const w = x.was || {}, who = (w.scope || []).map(charOf).filter(Boolean).map((c) => c.name);
        return '<li><b>' + esc(ACT[x.act] || '改過') + '</b><time>' + when(x.at) + '</time><p class="mf-q">' + (w.name ? '<strong>' + esc(w.name) + '</strong>　' : '') + esc(w.content) + '</p><small>' + esc([TAB[w.tab], LEVEL[w.level], who.length ? who.join('、') + ' 看得到' : '沒有人看得到'].concat((w.aliases || []).length ? ['也叫 ' + w.aliases.join('、')] : []).filter(Boolean).join(' · ')) + '</small>' +
          (i ? '<button type="button" class="wk-btn-ghost" data-m="undo" data-id="' + esc(x.id) + '">回到這個寫法</button>' : '<em>現在的寫法</em>') + '</li>';
      }).join('') + '</ol><p class="mf-er" id="mf-er" role="alert" hidden></p><p class="mf-src">最多留最近 30 次。回到舊的寫法時，誰看得到維持現在的設定。</p>');
    } catch (e) { fail(why(e)); }
  }
  async function act(p, o, ok) {
    if (S.acting) return; S.acting = true;
    try { await api(p, o); S.stale = false; shut(); toast(ok); } catch (e) { if (e && e.data && e.data.code === 'MEMFILE_SAVE') S.stale = true; if (S.sheet) fail(why(e)); else toast(why(e)); } finally { S.acting = false; }
    load();
  }
  function bin() {
    sheet('bin', '刪掉的', S.d.deleted.length ? '<ul class="mf-log">' + S.d.deleted.map((it) => '<li><b>' + esc(it.name || TAB[it.tab]) + '</b><time>' + when(it.deletedAt) + ' 刪的</time><p class="mf-q">' + esc(it.content) + '</p><div class="mf-two"><button type="button" class="wk-btn-ghost" data-m="back1" data-id="' + esc(it.id) + '">復原</button><button type="button" class="mf-link bad" data-m="hard" data-id="' + esc(it.id) + '">徹底清掉</button></div></li>').join('') + '</ul><p class="mf-er" id="mf-er" role="alert" hidden></p>' : '<p class="mf-p">沒有刪掉的。</p>');
  }
  function settings() {
    const d = S.d; if (!d) return;
    sheet('set', '檔案設定', '<div class="mf-f"><span>每次聊天最多帶幾個字</span><div class="mf-chips" role="radiogroup" aria-label="每次聊天最多帶幾個字">' + d.budgets.map((n) => '<button type="button" role="radio" data-m="budget" data-v="' + n + '" aria-checked="' + (n === d.budget) + '">' + n + ' 字</button>').join('') + '</div><p>越多 TA 知道得越全，每一則回覆也會多用一點額度。三種級別加起來不會超過這個數字。</p></div>' +
      '<div class="mf-sw"><span id="mf-ask-l"><b>TA 可以提議要記的事</b><small>聊天裡會出現一張卡，你按「記下來」才寫。關掉之後，你說「記住這件事」還是會出現卡片。</small></span><button type="button" class="wk-switch" role="switch" data-m="ask" aria-labelledby="mf-ask-l" aria-checked="' + d.ask + '"></button></div>' +
      '<div class="mf-f mf-info"><span>這份檔案什麼時候不會用到</span><p>聊天設成「完全隔離」時不會帶。設成「只看不記」時照樣帶，但不會寫入。這兩種聊天裡，你說「記住這件事」會出現確認卡，按了只記那一件。群聊、小說模式和平行漫遊不讀也不寫。</p></div><p class="mf-er" id="mf-er" role="alert" hidden></p>');
  }
  async function setOne(body) {
    try { await api('/api/memfile/settings', { method: 'PUT', body: body }); Object.assign(S.d, body); const y = $('mf-sheet-b').scrollTop; settings(); $('mf-sheet-b').scrollTop = y; S.stale = true; } catch (e) { fail(why(e)); }
  }

  /* ═════════ 整理過去的聊天 ═════════ */
  const NEW = () => ({ cid: '', rooms: null, room: '', span: '30', from: ymd(Date.now() - 29 * DAY), to: ymd(Date.now()), skip: true, plan: null, planErr: '', job: null, run: null, ready: false, saving: false, note: '', drafts: {} });
  async function sumOpen(cid) {
    S.view = 'sum'; $('mf-scroll').scrollTop = 0;
    if (!S.sum) S.sum = NEW();
    const s = S.sum; paint();
    if (!s.ready) {
      try { const r = await api('/api/memfile/sum'); s.job = r.job; s.ready = true; if (s.job) { s.cid = s.job.cid; s.note = left(s.job).length ? '上次做到一半，可以接著做。' : ''; } } catch (e) { s.planErr = why(e); s.ready = true; }
    }
    if (!s.job) { const c = charOf(cid || S.who) || chars()[0]; if (c && (!s.cid || cid)) await pickRole(c.id); }
    if (S.view === 'sum') paint();
  }
  async function pickRole(id) {
    const s = S.sum; s.cid = id; s.rooms = null; s.room = ''; s.plan = null; s.planErr = ''; paint();
    try {
      const l = await api('/api/conversations'); if (s.cid !== id) return;
      s.rooms = (Array.isArray(l) ? l : []).filter((c) => c.type === 'direct' && (c.members || []).length === 1 && c.members[0] === id);
      s.room = (s.rooms.find((r) => r.id === s.keepRoom) || s.rooms[0] || {}).id || '';
      if (!s.room) s.planErr = '跟 ' + nameOf(id) + ' 還沒有聊過';
    } catch (e) { s.planErr = why(e); }
    await count();
  }
  function span(s) {
    if (s.span === 'next' && s.next) return s.next;
    if (s.span === 'all') return [0, Date.now()];
    if (s.span !== 'pick') { const d = new Date(); d.setHours(0, 0, 0, 0); return [d.getTime() - (+s.span - 1) * DAY, Date.now()]; }
    const a = new Date(s.from + 'T00:00:00').getTime(), b = new Date(s.to + 'T00:00:00'); b.setDate(b.getDate() + 1);
    return [a, b.getTime()];
  }
  let countTurn = 0;
  async function count() {
    const s = S.sum, my = ++countTurn; s.plan = null; if (!s.room) { paint(); return; }
    const [a, b] = span(s); s.planErr = '';
    if (!(a >= 0) || !(b > a)) { s.planErr = '結束的日期要在開始之後'; paint(); return; }
    s.counting = true; paint();
    try { const r = await api('/api/conversations/' + enc(s.room) + '/memo-range?from=' + a + '&to=' + b + '&skip=' + (s.skip ? 1 : 0)); if (my !== countTurn) return; s.plan = r; s.plan.from = a; s.plan.to = b; }
    catch (e) { if (my !== countTurn) return; s.planErr = why(e); }
    s.counting = false; paint();
  }
  const left = (j) => j.batches.filter((b) => b.st === 'wait' || b.st === 'fail');
  const open = (j) => j.batches.filter((b) => b.st === 'draft');
  const times = (n) => n + ' 次';
  async function keep() {   // 做到哪裡存進本機；存不進去照實說，不擋住你看草稿
    const s = S.sum; if (!s.job) return true;
    try { await api('/api/memfile/sum', { method: 'PUT', body: { job: s.job } }); return true; } catch (e) { s.note = '進度還沒存進這台裝置，先不要關掉這一頁（' + why(e) + '）'; return false; }
  }
  function start() {
    const s = S.sum, p = s.plan; if (!p || !p.items.length || !p.ai || s.run) return;
    const room = s.rooms.find((r) => r.id === s.room) || {}, batches = [];
    for (let i = 0; i < p.items.length; i += SIZE) { const g = p.items.slice(i, i + SIZE); batches.push({ ids: g.map((x) => x[0]), a: g[0][1], b: g[g.length - 1][1], st: 'wait', items: [] }); }
    s.job = { v: 1, id: rid(), room: s.room, cid: s.cid, title: room.title || '', from: p.from, to: p.to, at: Date.now(), batches: batches, more: p.count - p.items.length }; s.drafts = {}; s.note = '';
    go();
  }
  async function go() {
    const s = S.sum, j = s.job; if (!j || s.run) return;
    const list = left(j), run = s.run = { ctrl: new AbortController(), n: 0, all: list.length }; s.note = ''; paint(); $('mf-scroll').scrollTop = 0;
    await keep();
    let miss = 0;
    for (const b of list) {
      if (run.ctrl.signal.aborted) break;
      const i = j.batches.indexOf(b); run.i = i; paint();
      try {
        // 排好之後才刪掉、收回的訊息先拿掉，不然這一批怎麼重試都不會成功（只在本機算，不用模型）
        const now = await api('/api/conversations/' + enc(j.room) + '/memo-range?from=' + b.a + '&to=' + (b.b + 1) + '&skip=0'), ok = new Set(now.items.map((x) => x[0]));
        b.ids = b.ids.filter((x) => ok.has(x));
        if (!b.ids.length) { b.st = 'gone'; b.err = ''; run.n++; await keep(); paint(); continue; }
        const r = await api('/api/conversations/' + enc(j.room) + '/memorize', { body: { ids: b.ids, strict: true }, signal: run.ctrl.signal });
        if (run.ctrl.signal.aborted) break;   // 你按了停止：這一批的結果不收，之後再做
        b.stamp = r.stamp; b.at = Date.now(); b.err = ''; miss = 0;
        if (r.empty) b.st = 'empty';
        else { b.st = 'draft'; b.items = r.draft.map((x) => ({ content: x.content, kind: x.kind, importance: x.importance, on: true, to: 'mem', tab: (F.guessTab || (() => 'you'))(x.content) })); s.drafts[i] = r.draftId; }
      } catch (e) {
        if (run.ctrl.signal.aborted) break;
        b.st = 'fail'; b.err = why(e); miss++;
      }
      run.n++; await keep(); paint();
      if (S.dead) return;
      if (miss >= 2) break;   // 沒網路、額度用完時不要一批一批撞下去
    }
    const stop = run.ctrl.signal.aborted; s.run = null;
    if (!s.note) s.note = miss >= 2 ? '連續兩批沒有成功，先停下來。看一下網路或 AI 額度，再接著做。' : stop ? '停下來了。整理好的還在，其餘的可以之後接著做。' : '';
    paint();
  }
  // 草稿的領取券過期、或重開過：訊息都沒變就換一張新的，不再用模型
  async function claim(j, b, i) {
    const s = S.sum; if (s.drafts[i]) return s.drafts[i];
    const r = await api('/api/conversations/' + enc(j.room) + '/memorize', { body: { resume: true, ids: b.ids, stamp: b.stamp, since: b.at } });
    return r.already ? '' : (s.drafts[i] = r.draftId);
  }
  async function saveAll() {
    const s = S.sum, j = s.job; if (!j || s.saving || s.run) return;
    const work = open(j); s.saving = true; s.note = ''; paint();
    let bad = 0;
    for (const b of work) {
      const i = j.batches.indexOf(b), on = b.items.filter((x) => x.on && x.content.trim());
      try {
        const m = on.filter((x) => x.to === 'mem' && !x.ok), rest = on.filter((x) => x.to === 'file' && !x.ok);
        for (const x of rest) { await api('/api/memfile', { body: { from: 'sum', opId: 'sum_' + j.id + '_' + i + '_' + b.items.indexOf(x), tab: x.tab, level: 'topic', content: x.content.trim(), scope: [j.cid] } }); x.ok = true; }
        if (m.length) {
          const body = () => ({ save: true, ids: b.ids, draftId: s.drafts[i], items: m.map((x) => ({ content: x.content.trim(), kind: x.kind, importance: x.importance })) });
          let id = await claim(j, b, i);
          if (id) try { await api('/api/conversations/' + enc(j.room) + '/memorize', { body: body() }); }
          catch (e) { if (!e.data || e.data.code !== 'MEMORY_STALE') throw e; s.drafts[i] = ''; id = await claim(j, b, i); if (id) await api('/api/conversations/' + enc(j.room) + '/memorize', { body: body() }); }
          m.forEach((x) => { x.ok = true; });
        }
        b.st = 'saved'; b.err = '';
      } catch (e) {
        bad++; s.drafts[i] = '';
        if (e && e.data && e.data.code === 'MEMORY_STALE') { b.stale = true; b.err = '這一段的訊息或記憶設定在整理之後改過，沒有存。可以重新整理這一批（再用 1 次模型），或把要留的改放「記憶檔案」。'; } else b.err = '沒有存成：' + why(e);
      }
      await keep();
    }
    s.saving = false;
    if (bad) s.note = '有 ' + bad + ' 批沒有存成，原因寫在下面。';
    paint(); load();
  }
  async function finish(next) {
    const s = S.sum, j = s.job, last = j && j.batches[j.batches.length - 1];
    try { await api('/api/memfile/sum', { method: 'DELETE' }); } catch (e) { toast('沒有清掉：' + why(e)); return; }
    // 接著整理後面的：從上次最後一則之後開始，沒存的那些不會又從頭算一次
    const go = next === true && last ? { span: 'next', next: [last.b + 1, j.to], keepRoom: j.room } : {};
    S.sum = Object.assign(NEW(), { ready: true, cid: s.cid }, go); shut(); $('mf-scroll').scrollTop = 0; await pickRole(s.cid);
  }
  function setup() {
    const s = S.sum, c = charOf(s.cid), p = s.plan, n = p ? Math.ceil(p.items.length / SIZE) : 0;
    if (!chars().length) return '<div class="mf-empty wk-card"><b>還沒有角色</b><p>有聊過天才有東西可以整理。</p></div>';
    let h = '<p class="mf-lead">把以前聊過的一段時間整理成幾條記憶。整理完是草稿，你看過、改過、挑過才會存。</p><div class="wk-card mf-box">' +
      '<div class="mf-f"><span>跟誰聊的</span><button type="button" class="mf-role" data-m="roles">' + (c ? face(c, 's') + '<b>' + esc(c.name) + '</b>' : '<b>選一位角色</b>') + '<em>換一位</em></button></div>';
    if (s.rooms && s.rooms.length > 1) h += '<div class="mf-f"><span>哪段聊天</span><div class="mf-chips" role="radiogroup" aria-label="哪段聊天">' + s.rooms.map((r) => '<button type="button" role="radio" data-m="room" data-id="' + esc(r.id) + '" aria-checked="' + (r.id === s.room) + '">' + esc(r.title || '主要聊天') + '</button>').join('') + '</div></div>';
    h += '<div class="mf-f"><span>哪段時間</span><div class="mf-chips" role="radiogroup" aria-label="哪段時間">' + (s.next ? [['next', '接著上次的']] : []).concat([['7', '最近 7 天'], ['30', '最近 30 天'], ['all', '全部'], ['pick', '自己選']]).map((x) => '<button type="button" role="radio" data-m="span" data-v="' + x[0] + '" aria-checked="' + (s.span === x[0]) + '">' + x[1] + '</button>').join('') + '</div>' +
      (s.span === 'pick' ? '<div class="mf-dates"><label>從<input class="wk-input" type="date" id="mf-from" value="' + s.from + '" max="' + ymd(Date.now()) + '"></label><label>到<input class="wk-input" type="date" id="mf-to" value="' + s.to + '" max="' + ymd(Date.now()) + '"></label></div>' : '') + '</div>' +
      '<div class="mf-sw"><span id="mf-skip-l"><b>跳過整理過的</b><small>已經變成記憶的訊息不再整理一次</small></span><button type="button" class="wk-switch" role="switch" data-m="skip" aria-labelledby="mf-skip-l" aria-checked="' + s.skip + '"></button></div></div>';
    h += '<div class="wk-card mf-box mf-cost" role="status">';
    if (s.counting || (!p && !s.planErr)) h += '<p class="mf-p">' + (s.room || !s.rooms ? '正在算有幾則…' : '選好就會算有幾則') + '</p>';
    else if (s.planErr) h += '<p class="mf-p">' + esc(s.planErr) + '</p>';
    else {
      const more = p.count - p.items.length, extra = [p.done && '跳過整理過的 ' + p.done + ' 則', p.held && p.held + ' 則看起來有密碼或你沒同意記的敏感內容，不會送出去', p.sealed && '封檔線以上的不算', more > 0 && '一次最多 ' + p.max + ' 則，後面還有 ' + more + ' 則' + (p.over ? '以上' : '') + '，做完可以接著整理'].filter(Boolean);
      h += p.items.length ? '<p class="mf-big"><b class="wk-num">' + p.items.length + '</b> 則，分 <b class="wk-num">' + n + '</b> 批</p><p class="mf-p">會用 ' + times(n) + '模型，算進你的 AI 用量。</p>' : '<p class="mf-p">這段時間沒有可以整理的訊息。</p>';
      if (extra.length) h += '<ul class="mf-ex">' + extra.map((t) => '<li>' + esc(t) + '</li>').join('') + '</ul>';
      if (p.items.length) h += p.ai ? '<button type="button" class="wk-btn mf-wide" data-m="start">開始整理</button>' : '<p class="mf-warn">' + svg('warn') + '還沒有接上 AI 模型，沒辦法整理。</p><button type="button" class="wk-btn-ghost mf-wide" data-m="ai">去接 AI 模型</button>';
    }
    return h + '</div>';
  }
  function batchHtml(b, i, busy) {
    const j = S.sum.job, head = '<div class="mf-bh"><b>第 ' + (i + 1) + ' 批</b><span>' + (day(b.a) === day(b.b) ? day(b.a) : day(b.a) + ' – ' + day(b.b)) + ' · ' + b.ids.length + ' 則</span></div>';
    if (b.st === 'wait') return '<li class="wk-card mf-b">' + head + '<p class="mf-p">還沒整理</p></li>';
    if (b.st === 'gone') return '<li class="wk-card mf-b">' + head + '<p class="mf-p">這一批的訊息已經刪掉，或現在不能整理了。</p></li>';
    if (b.st === 'empty') return '<li class="wk-card mf-b">' + head + '<p class="mf-p">看過了，沒有值得記的事。</p></li>';
    if (b.st === 'fail') return '<li class="wk-card mf-b">' + head + '<p class="mf-warn">' + svg('warn') + esc(b.err || '沒有整理成功') + '</p></li>';
    const saved = b.st === 'saved', kept = b.items.filter((x) => x.ok);
    if (saved) return '<li class="wk-card mf-b">' + head + (kept.length ? '<ul class="mf-kept">' + kept.map((x) => '<li>' + svg('check') + '<span>' + esc(x.content) + '<small>' + (x.to === 'mem' ? '存進 ' + esc(nameOf(j.cid)) + ' 的記憶' : '存進記憶檔案') + '</small></span></li>').join('') + '</ul>' : '<p class="mf-p">這一批都沒有存。</p>') + '</li>';
    return '<li class="wk-card mf-b">' + head + (b.err ? '<p class="mf-warn">' + svg('warn') + esc(b.err) + '</p>' + (b.stale ? '<button type="button" class="wk-btn-ghost" data-m="redo" data-b="' + i + '">重新整理這一批</button>' : '') : '') +
      '<ul class="mf-drafts">' + b.items.map((x, k) => '<li class="' + (x.on ? '' : 'off') + '" data-b="' + i + '" data-k="' + k + '"><button type="button" class="mf-ck" role="checkbox" data-m="ck" aria-checked="' + x.on + '" aria-label="要存這一條"' + (busy || x.ok ? ' disabled' : '') + '>' + svg('check') + '</button><div><textarea class="wk-input" rows="2" maxlength="300" aria-label="草稿內容"' + (busy || !x.on || x.ok ? ' disabled' : '') + '>' + esc(x.content) + '</textarea>' +
        (x.on ? '<div class="mf-chips sm" role="radiogroup" aria-label="存到哪裡">' + [['mem', nameOf(j.cid) + ' 的記憶'], ['file', '記憶檔案']].map((t) => '<button type="button" role="radio" data-m="to" data-v="' + t[0] + '" aria-checked="' + (x.to === t[0]) + '"' + (busy || x.ok ? ' disabled' : '') + '>' + esc(t[1]) + '</button>').join('') + '</div>' : '') + '</div></li>').join('') + '</ul></li>';
  }
  function paintSum() {
    const s = S.sum, box = $('mf-sum');
    if (!s || !s.ready || !S.d) { box.innerHTML = S.err && !S.d ? '<div class="mf-empty"><p>' + esc(S.err) + '</p></div>' : '<p class="mf-wait" role="status">讀取中…</p>'; return; }
    if (!s.job) { box.innerHTML = setup(); return; }
    const j = s.job, r = s.run, wait = left(j), op = open(j), on = op.reduce((n, b) => n + b.items.filter((x) => x.on && !x.ok).length, 0), all = j.batches.length, fin = !wait.length && !op.length;
    // 整理中只換進度和清單：「停在這裡」那顆按鈕不能每批重畫一次，手指按到一半會按空
    const live = r && box.querySelector('.mf-run [data-m="stop"]');
    if (live) {
      box.querySelector('.mf-run [role="status"]').textContent = '正在整理第 ' + ((r.i || 0) + 1) + '／' + all + ' 批';
      const bar = box.querySelector('.mf-run [role="progressbar"]'); bar.setAttribute('aria-valuenow', r.n); bar.firstElementChild.style.width = Math.max(4, r.n / r.all * 100) + '%';
      box.querySelector('.mf-bs').innerHTML = j.batches.map((b, i) => batchHtml(b, i, true)).join(''); box.querySelectorAll('textarea').forEach(grow);
      return;
    }
    let h = '<section class="wk-card mf-box mf-run"><div class="mf-role as">' + (charOf(j.cid) ? face(charOf(j.cid), 's') : '') + '<b>' + esc(nameOf(j.cid)) + '</b><em>' + (j.from ? day(j.from) : '最早') + ' – ' + day(j.to - 1) + '</em></div>';
    if (r) h += '<div class="mf-mh"><b role="status">正在整理第 ' + ((r.i || 0) + 1) + '／' + all + ' 批</b></div><span class="wk-progress" role="progressbar" aria-valuemin="0" aria-valuemax="' + r.all + '" aria-valuenow="' + r.n + '" aria-label="整理進度"><i style="width:' + Math.max(4, r.n / r.all * 100) + '%"></i></span><p class="mf-p">可以隨時停。已經送出的那一批可能還是會算用量，整理好的會留著。</p><button type="button" class="wk-btn-ghost mf-wide" data-m="stop">停在這裡</button>';
    else if (fin) h += '<p class="mf-big">整理完了</p><p class="mf-p">' + (j.batches.some((b) => b.items.some((x) => x.ok)) ? '存了 ' + j.batches.reduce((n, b) => n + b.items.filter((x) => x.ok).length, 0) + ' 條。存進記憶的在記憶館看得到，存進檔案的在「記憶檔案」。' : '這次沒有存下任何一條。') + '</p>' + (j.more > 0 ? '<button type="button" class="wk-btn mf-wide" data-m="next">接著整理後面的</button>' : '') + '<button type="button" class="' + (j.more > 0 ? 'wk-btn-ghost' : 'wk-btn') + ' mf-wide" data-m="finish">再整理一段</button><button type="button" class="wk-btn-ghost mf-wide" data-m="tofile">看記憶檔案</button>';
    else {
      h += '<p class="mf-big">' + (op.length ? '<b class="wk-num">' + on + '</b> 條草稿等你看' : '還有 ' + wait.length + ' 批沒整理') + '</p>' + (op.length ? '<p class="mf-p">' + svg('spark') + 'AI 整理的，可能不完全對。改好、挑好再存，沒勾的不會存。</p>' : '');
      if (s.note) h += '<p class="mf-p mf-note" role="status">' + esc(s.note) + '</p>';
      if (op.length) h += '<button type="button" class="wk-btn mf-wide" data-m="saveall"' + (s.saving ? ' disabled' : '') + '>' + (s.saving ? '正在存…' : on ? '存起來（' + on + ' 條）' : '都不存') + '</button>';
      if (wait.length) h += '<button type="button" class="' + (op.length ? 'wk-btn-ghost' : 'wk-btn') + ' mf-wide" data-m="go"' + (s.saving ? ' disabled' : '') + '>接著整理剩下的 ' + wait.length + ' 批（會用 ' + times(wait.length) + '模型）</button>';
      h += '<button type="button" class="mf-link bad" data-m="drop"' + (s.saving ? ' disabled' : '') + '>不要這份草稿</button>';
    }
    h += '</section><ol class="mf-bs">' + j.batches.map((b, i) => batchHtml(b, i, !!r || s.saving)).join('') + '</ol>';
    const y = $('mf-scroll').scrollTop; box.innerHTML = h; $('mf-scroll').scrollTop = y;
    box.querySelectorAll('textarea').forEach(grow);
  }
  const grow = (t) => { t.style.height = 'auto'; t.style.height = Math.min(220, t.scrollHeight + 2) + 'px'; };
  const draftOf = (el) => { const li = el.closest('[data-k]'); return li && S.sum.job ? S.sum.job.batches[+li.dataset.b].items[+li.dataset.k] : null; };

  /* ───────── 事件 ───────── */
  // 寫到一半想關掉：先說一聲，再按一次才真的不要
  function holdForm() {
    const f = S.form; if (S.sheet !== 'form' || !f || f.busy || f.leave || !dirty()) return false;
    f.leave = true; $('mf-sheet-f').insertAdjacentHTML('afterbegin', '<p class="mf-er" id="mf-leave" role="alert">還沒存。再關一次就不要這次寫的</p>'); return true;
  }
  function back() {
    if (holdForm() || shut()) return true;
    if (S.view === 'sum' && !S.direct) { S.view = 'file'; paint(); $('mf-scroll').scrollTop = 0; return true; }
    return false;
  }
  $('mf-back').addEventListener('click', () => { if (back()) return; if (W && W.back) W.back(); else history.back(); });
  if (W && typeof W.handleBack === 'function') { const o = W.handleBack; W.handleBack = function () { return back() || o.apply(this, arguments); }; }
  $('mf-set').addEventListener('click', settings);
  $('mf-scrim').addEventListener('click', () => { if (!holdForm()) shut(); });
  $('mf').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-m]'); if (!b || b.disabled) return;
    const m = b.dataset.m, f = S.form, s = S.sum;
    if (m === 'x') { if (S.sheet === 'log' && S.log) { reopen(S.log); return; } if (!holdForm()) shut(); }
    else if (m === 'retry') load();
    else if (m === 'tab') { S.tab = b.dataset.t; paint(); $('mf-t-' + S.tab).focus({ preventScroll: true }); }
    else if (m === 'who') { S.who = b.dataset.id; paint(); }
    else if (m === 'new') form(null);
    else if (m === 'open') reopen(b.dataset.id);
    else if (m === 'pick' && f) { read(); f[b.dataset.k] = b.dataset.v; b.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b))); $(b.dataset.k === 'tab' ? 'mf-tabh' : 'mf-levelh').textContent = (b.dataset.k === 'tab' ? TAB_HINT : LEVEL_HINT)[b.dataset.v]; }
    else if (m === 'al-add') { read(); addAlias(); $('mf-alias').focus(); }
    else if (m === 'al-x' && f) { read(); f.aliases.splice(+b.dataset.i, 1); $('mf-als').innerHTML = aliasHtml(); $('mf-alias').disabled = false; $('mf-alias').focus(); }
    else if (m === 'scope' && f) { const id = b.dataset.id, i = f.scope.indexOf(id); if (i >= 0) f.scope.splice(i, 1); else f.scope.push(id); b.setAttribute('aria-checked', String(i < 0)); $('mf-whoh').textContent = whoNote(); const t = document.querySelector('[data-m="scope-all"]'); if (t) t.textContent = f.scope.length ? '全部取消' : '全部勾選'; }
    else if (m === 'scope-all' && f) { f.scope = f.scope.length ? [] : chars().map((c) => c.id); $('mf-roles').innerHTML = whoHtml(); $('mf-whoh').textContent = whoNote(); b.textContent = f.scope.length ? '全部取消' : '全部勾選'; }
    else if (m === 'save') save(b);
    else if (m === 'log') logs();
    else if (m === 'del' && f) act('/api/memfile/' + enc(f.id), { method: 'DELETE' }, '刪掉了，在最下面的「刪掉的」可以復原');
    else if (m === 'undo') act('/api/memfile/' + enc(S.log) + '/undo', { body: { logId: b.dataset.id } }, '回到那個寫法了');
    else if (m === 'clash-cur') { const c = S.clash; await load(); form(c.cur); }
    else if (m === 'clash-mine') { S.form = Object.assign({}, S.clash.f, { rev: S.clash.cur.updatedAt, busy: false }); sheet('form', '改這一條', '', '<button type="button" class="wk-btn" data-m="save">存起來</button>'); paintForm(); save($('mf-sheet-f').querySelector('button')); }
    else if (m === 'bin') bin();
    else if (m === 'back1') act('/api/memfile/' + enc(b.dataset.id) + '/restore', { body: {} }, '復原了');
    else if (m === 'hard') { const id = b.dataset.id; sure('徹底清掉這一條？', '內容、紀錄和聊天裡那張卡上的字都會清掉，沒辦法復原。聊天訊息本身不會動。', '徹底清掉', () => act('/api/memfile/' + enc(id) + '?hard=1', { method: 'DELETE' }, '清掉了'), true); }
    else if (m === 'ask-no') shut();
    else if (m === 'ask-yes') { const a = S.ask; S.ask = null; if (a) a(); }
    else if (m === 'budget') setOne({ budget: +b.dataset.v });
    else if (m === 'ask') setOne({ ask: b.getAttribute('aria-checked') !== 'true' });
    else if (m === 'sum') sumOpen('');
    else if (m === 'roles') sheet('roles', '跟誰聊的', '<div class="mf-roles one">' + chars().map((c) => '<button type="button" data-m="role" data-id="' + esc(c.id) + '" aria-pressed="' + (s.cid === c.id) + '">' + face(c, 's') + '<span>' + esc(c.name) + '</span><i>' + svg('check') + '</i></button>').join('') + '</div>');
    else if (m === 'role') { shut(); if (s.next) { s.next = null; s.keepRoom = ''; s.span = '30'; } pickRole(b.dataset.id); }
    else if (m === 'room') { s.room = b.dataset.id; count(); }
    else if (m === 'span') { s.span = b.dataset.v; count(); }
    else if (m === 'skip') { s.skip = !s.skip; count(); }
    else if (m === 'start') start();
    else if (m === 'ai') { if (W && W.go) W.go('AI.html'); }
    else if (m === 'stop' && s.run) { s.run.ctrl.abort(); b.disabled = true; b.textContent = '正在停…'; }
    else if (m === 'go') go();
    else if (m === 'saveall') saveAll();
    else if (m === 'redo') { const x = s.job.batches[+b.dataset.b]; Object.assign(x, { st: 'wait', items: [], err: '', stale: false }); go(); }
    else if (m === 'drop') sure('不要這份草稿？', '還沒存的草稿會清掉，已經存進去的不受影響。下次要再用模型整理。', '不要了', finish, true);
    else if (m === 'finish') finish();
    else if (m === 'next') finish(true);
    else if (m === 'tofile') { S.direct = false; S.view = 'file'; S.who = charOf(s.cid) ? s.cid : ''; $('mf-scroll').scrollTop = 0; paint(); }
    else if (m === 'ck') { const x = draftOf(b); x.on = !x.on; keep(); paint(); const n = document.querySelector('[data-b="' + b.closest('[data-k]').dataset.b + '"][data-k="' + b.closest('[data-k]').dataset.k + '"] .mf-ck'); if (n) n.focus({ preventScroll: true }); }
    else if (m === 'to') { const x = draftOf(b); x.to = b.dataset.v; keep(); b.parentNode.querySelectorAll('button').forEach((y) => y.setAttribute('aria-checked', String(y === b))); }
  });
  function reopen(id) { const it = S.d.entries.find((x) => x.id === id); if (it) form(it); else { shut(); toast('這一條已經刪掉了'); } }
  $('mf').addEventListener('input', (e) => {
    const t = e.target;
    if (S.form && S.form.leave) { S.form.leave = false; const n = $('mf-leave'); if (n) n.remove(); }
    if (t.id === 'mf-content') { $('mf-count').textContent = len(t.value) + '／300'; fail(''); }
    else if (t.closest('.mf-drafts')) { const x = draftOf(t); if (x) x.content = t.value; grow(t); }
  });
  $('mf').addEventListener('change', (e) => {
    const t = e.target, s = S.sum;
    if (t.id === 'mf-from' || t.id === 'mf-to') { s[t.id.slice(3)] = t.value; count(); }
    else if (t.id === 'mf-name') { read(); $('mf-als').innerHTML = aliasHtml(); }
    else if (t.closest('.mf-drafts')) keep();
  });
  $('mf').addEventListener('keydown', (e) => {
    if (e.target.id === 'mf-alias' && e.key === 'Enter' && !e.isComposing) { e.preventDefault(); read(); addAlias(); return; }
    if (e.key === 'Escape' && S.sheet) { e.stopPropagation(); if (!holdForm()) shut(); return; }
    const t = e.target.closest && e.target.closest('[role="tab"]');
    if (t && /^Arrow(Left|Right)$/.test(e.key)) { const k = Object.keys(TAB), i = (k.indexOf(S.tab) + (e.key === 'ArrowRight' ? 1 : 2)) % 3; S.tab = k[i]; paint(); $('mf-t-' + S.tab).focus({ preventScroll: true }); }
  });
  if (W && W.on) W.on((ev) => {
    if (S.dead || !ev || ev.type !== 'refresh' || !['memfile', 'characters', 'all'].includes(ev.scope)) return;
    if (S.sheet) S.stale = true; else if (!(S.sum && (S.sum.run || S.sum.saving))) load();
  });
  if (W && W.onOwnerChange) W.onOwnerChange(() => {
    S.dead = true; if (S.sum && S.sum.run) S.sum.run.ctrl.abort(); shut(); S.d = null; S.sum = null; S.view = 'file';
    $('mf-file').innerHTML = '<div class="mf-empty"><p>帳號已切換，請重新開啟。</p></div>'; $('mf-file').hidden = false; $('mf-sum').hidden = $('mf-bar').hidden = $('mf-set').hidden = true;
  });
  addEventListener('pagehide', () => { if (S.sum && S.sum.run) S.sum.run.ctrl.abort(); });

  /* 網址決定先看哪裡；頁面已經開著時（從聊天卡、記憶館再進來一次）外殼只換 # 後面的字 */
  const dirty = () => { const f = S.form; if (!f) return false; read(); return JSON.stringify([f.tab, f.level, f.name, f.content, f.aliases, f.scope]) !== f.raw; };
  function route() {
    if (!S.d || dirty()) return;   // 改到一半的不要蓋掉
    const q = new URLSearchParams(location.hash.slice(1)), cid = q.get('c') || '', id = q.get('e');
    shut();
    if (q.has('sum')) { S.direct = true; sumOpen(cid); return; }
    S.direct = false; S.view = 'file'; if (cid || !id) S.who = charOf(cid) ? cid : '';
    if (id) { const it = S.d.entries.find((x) => x.id === id); if (it) { S.who = ''; S.tab = it.tab; paint(); form(it); } else { paint(); toast('這一條已經刪掉了'); } } else paint();
  }
  addEventListener('hashchange', async () => { if (!S.dead && !dirty()) { await load(); route(); } });
  paint(); load().then(route);
})();
