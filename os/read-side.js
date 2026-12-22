/* 一起看書的兩個補充（os/read-side.js；os/Read.html 載入，window.WarmthReadSide）
   1. 自己寫的也能當書：從日誌（/api/life/journal）、備忘錄（warmth.notes，含生活日記）、手帳（warmth.diary）挑一篇。
      只列沒上鎖、沒刪掉的；密碼日記本與上鎖的手帳連名字都不列，只說有幾份沒列出來。
      書架只記「哪一篇」（warmth.read.self.v1），不複製內容：原本那篇後來鎖上或刪掉，這裡就跟著看不到。
      挑了只是在這裡讀；要按「聊這段」，那一段才會進聊天給 TA。
   2. 聊天就在書頁旁：手機在下半部、寬螢幕在右邊；同一個聊天室、同一份訊息，不跳走。 */
(function () {
  'use strict';
  if (window.WarmthReadSide) return;
  var W = window.WOS || null, KEY = 'warmth.read.self.v1', MAX = 20, DAY = {}, I = window.WarmthI18n;
  function T(k, zh, o) { var s = I && I.t ? I.t(k, zh) : zh; for (var n in o || {}) s = s.split('{' + n + '}').join(o[n]); return s; }
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return undefined; } }
  function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function md(t) { var d = new Date(+t || 0); return +t ? (d.getMonth() + 1) + '/' + d.getDate() : ''; }
  function one(t, n) { return Array.from(String(t || '').replace(/\s+/g, ' ').trim()).slice(0, n).join(''); }

  // ---------- 三個來源 ----------
  function noteText(n) {
    return (Array.isArray(n.blocks) ? n.blocks : []).map(function (b) {
      if (!b || typeof b !== 'object') return ''; if (b.t === 'table' && Array.isArray(b.rows)) return b.rows.map(function (r) { return Array.isArray(r) ? r.filter(Boolean).join('　') : ''; }).filter(Boolean).join('\n');
      if (b.t === 'img' || b.t === 'link' || b.t === 'mus' || b.t === 'div' || b.t === 'file' || b.t === 'voice' || b.t === 'video') return ''; return [b.v, b.t === 'toggle' ? b.body : ''].filter(function (x) { return typeof x === 'string' && x.trim(); }).join('\n');
    }).filter(Boolean).join('\n');
  }
  function shutNote(n) { return !!(n.lock || n.private || n.hidden); }
  function notes() {
    var d = get('warmth.notes'); if (d == null) return { list: [], shut: 0, err: d === undefined }; if (d.v !== 2 || !Array.isArray(d.notes)) return { list: [], shut: 0, err: true };
    var a = d.notes.filter(function (n) { return n && n.id && !n.del; });
    return { shut: a.filter(shutNote).length, list: a.filter(function (n) { return !shutNote(n); }).map(function (n) { var t = noteText(n); return { ref: 'note:' + n.id, title: one(n.title, 40) || one(t, 18), text: t, at: +n.at || +n.made || 0, src: n.smart === 'diary' ? T('read.me.dy', '生活日記') : T('read.me.note', '備忘錄'), sample: typeof n.sample === 'string' }; }).filter(function (x) { return x.text.trim(); }).sort(function (x, y) { return y.at - x.at; }) };
  }
  function shutBook(b) { return !!(b.vault || b.priv || b.pin || b.pinh); }
  function diary() {
    var d = get('warmth.diary'); if (d == null) return { list: [], shut: 0, err: d === undefined }; if (d.v !== 1 || !Array.isArray(d.books)) return { list: [], shut: 0, err: true };
    var a = d.books.filter(function (b) { return b && b.id; }), o = [];
    a.forEach(function (b) { if (shutBook(b)) return; (Array.isArray(b.pages) ? b.pages : []).forEach(function (p, i) {
      if (!p || !p.id) return; var t = (Array.isArray(p.items) ? p.items : []).filter(function (x) { return x && x.k === 'text' && !x.hide && typeof x.t === 'string' && x.t.trim(); }).sort(function (x, y) { return (x.y - y.y) || (x.x - y.x); }).map(function (x) { return x.t.trim(); }).join('\n');
      if (t) o.push({ ref: 'diary:' + b.id + ':' + p.id, title: one(b.title, 24) + ' · ' + T('read.me.page', '第 {n} 頁', { n: i + 1 }), text: t, at: +b.opened || +b.created || 0, ord: i, src: T('read.me.diary', '手帳'), sample: typeof b.sample === 'string' });
    }); });
    return { list: o.sort(function (x, y) { return (y.at - x.at) || (x.ord - y.ord); }), shut: a.filter(shutBook).length };
  }
  function ym(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); }
  function month(m) {
    return W.api('/api/life/journal?month=' + m).then(function (r) { return ((r && r.days) || []).filter(function (d) { return d && typeof d.note === 'string' && d.note.trim(); }).map(function (d) { return DAY[d.date] = { ref: 'day:' + d.date, title: d.date.slice(5).replace('-', '/').replace(/^0/, '') + ' ' + T('read.me.day', '日誌'), text: d.note, at: new Date(d.date + 'T12:00').getTime(), src: T('read.me.day', '日誌') }; }).reverse(); });
  }

  // ---------- 書架上的自己寫的（只記是哪一篇） ----------
  function refs() { var a = get(KEY); return (Array.isArray(a) ? a : []).filter(function (x) { return typeof x === 'string'; }); }
  function book(x) { return { id: 'me:' + x.ref, self: true, ref: x.ref, title: x.title, by: T('read.me.by', '你自己寫的 · {s}', { s: x.src + (x.at ? ' · ' + md(x.at) : '') }), text: x.text }; }
  function books() {
    var r = refs(); if (!r.length) return []; var N = null, D = null;
    return r.map(function (id) { var k = id.split(':')[0], x = null; if (k === 'day') x = DAY[id.slice(4)]; else x = (k === 'note' ? (N = N || notes()) : (D = D || diary())).list.filter(function (y) { return y.ref === id; })[0]; return x ? book(x) : null; }).filter(Boolean);
  }
  /** 日誌要問後端：把書架上記著的那幾天讀回來 */
  function warm() { var ms = {}; refs().forEach(function (r) { if (r.indexOf('day:') === 0) ms[r.slice(4, 11)] = 1; }); ms = Object.keys(ms); if (!ms.length || !(W && W.live)) return Promise.resolve(false); Object.keys(DAY).forEach(function (k) { delete DAY[k]; }); return Promise.all(ms.map(function (m) { return month(m).catch(function () {}); })).then(function () { return true; }); }
  function add(ref) { return put(KEY, [ref].concat(refs().filter(function (x) { return x !== ref; })).slice(0, MAX)); }
  function drop(ref) { return put(KEY, refs().filter(function (x) { return x !== ref; })); }

  // ---------- 挑一篇 ----------
  var P = { tab: 'day', m: new Date(), st: '', list: [], q: '', no: 0 };
  function pick() { P.q = ''; P.m = new Date(); P.host.sheet('<div class="rs-pick"></div>'); tab(W && W.live ? P.tab : 'note'); }
  function tab(k) {
    P.tab = k; var no = ++P.no; if (k !== 'day') { var r = k === 'note' ? notes() : diary(); P.list = r.list; P.shut = r.shut; P.st = r.err ? 'err' : 'ok'; return draw(); }
    P.shut = 0; P.list = []; if (!(W && W.live)) { P.st = 'off'; return draw(); } P.st = 'load'; draw();
    month(ym(P.m)).then(function (l) { if (no !== P.no) return; P.list = l; P.st = 'ok'; draw(); }, function () { if (no !== P.no) return; P.st = 'err'; draw(); });
  }
  function draw() {
    var el = document.querySelector('.rs-pick'); if (!el) return; var q = P.q.trim().toLowerCase(), L = P.list.filter(function (x) { return !q || (x.title + x.text).toLowerCase().indexOf(q) >= 0; }), h = '';
    var foc = document.activeElement && document.activeElement.id === 'rs-q';
    h += '<h4>' + esc(T('read.me.title', '挑一篇自己寫的')) + '</h4><p class="rd-sub">' + esc(T('read.me.sub', '只拿你點的這一篇來讀。按「聊這段」之前，TA 看不到。')) + '</p>';
    h += '<div class="rs-tabs" role="tablist">' + [['day', T('read.me.day', '日誌')], ['note', T('read.me.notes', '備忘錄與日記')], ['diary', T('read.me.diary', '手帳')]].map(function (x) { return '<button type="button" role="tab" data-rs="tab" data-k="' + x[0] + '" aria-selected="' + (P.tab === x[0]) + '">' + esc(x[1]) + '</button>'; }).join('') + '</div>';
    if (P.tab === 'day') { var last = ym(P.m) >= ym(new Date()); h += '<div class="rs-m"><button type="button" class="rd-nb" data-rs="mon" data-k="-1" aria-label="' + esc(T('read.me.prevm', '上個月')) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><b>' + ym(P.m).replace('-', ' / ') + '</b><button type="button" class="rd-nb" data-rs="mon" data-k="1"' + (last ? ' disabled' : '') + ' aria-label="' + esc(T('read.me.nextm', '下個月')) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></div>'; }
    else if (P.list.length > 6) h += '<div class="row"><input id="rs-q" type="search" placeholder="' + esc(T('read.me.find', '找標題或內文')) + '" aria-label="' + esc(T('read.me.find', '找標題或內文')) + '" value="' + esc(P.q) + '"></div>';
    var none = P.st === 'load' ? T('read.me.load', '讀取中…') : P.st === 'off' ? T('read.me.off', '要從餘溫主畫面打開，才讀得到日誌') : P.st === 'err' ? T('read.me.err', '讀不到這裡的資料，先到原本的 App 打開看看') : q ? T('read.me.nohit', '沒有找到') : P.tab === 'day' ? T('read.me.noday', '這個月沒有寫日誌') : T('read.me.none', '這裡還沒有寫了字的');
    h += '<div class="rs-list">' + (P.st === 'ok' && L.length ? L.slice(0, 80).map(function (x) { return '<button type="button" class="rs-it" data-rs="open" data-k="' + esc(x.ref) + '"><b>' + esc(x.title) + (x.sample ? '<i>' + esc(T('read.me.sample', '範例')) + '</i>' : '') + '</b><small>' + esc(one(x.text, 44)) + '</small></button>'; }).join('') : '<p class="rs-none">' + esc(none) + '</p>') + '</div>';
    if (P.shut) h += '<p class="rs-shut"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></svg>' + esc(P.tab === 'note' ? T('read.me.shutn', '上鎖或私密的 {n} 則沒有列出來，也不能選', { n: P.shut }) : T('read.me.shutd', '上鎖的 {n} 本（包含密碼日記本）沒有列出來，也不能選', { n: P.shut })) + '</p>';
    var sc = el.querySelector('.rs-list'), top = sc ? sc.scrollTop : 0; el.innerHTML = h; if (foc) { var i = el.querySelector('#rs-q'); if (i) { i.focus(); i.setSelectionRange(P.q.length, P.q.length); } } else if (top) el.querySelector('.rs-list').scrollTop = top;
  }
  document.addEventListener('input', function (e) { if (e.target && e.target.id === 'rs-q') { P.q = e.target.value; if (!e.isComposing) draw(); } });
  document.addEventListener('compositionend', function (e) { if (e.target && e.target.id === 'rs-q') { P.q = e.target.value; draw(); } });

  // ---------- 書頁旁的聊天 ----------
  var K = { on: false, conv: null, ch: null, list: [], st: '', typing: false, no: 0, busy: false };
  function show(t) { return String(t || '').replace(/\[\[[^\]]*\]\]/g, '').replace(/\[[A-Za-z][A-Za-z ,'-]{1,28}\]/g, '').replace(/<#[\d.]+#>/g, '').replace(/(\*\*|__|~~|`)/g, '').replace(/\*([^*\n]+)\*/g, '$1').replace(/[〔](?:唱|\/唱|[^〕]{1,6})[〕]/g, '').trim(); }
  function row(m) {
    var mine = m.sender === 'user', t = show(m.content), meta = m.meta || {}; if (meta.recalled) return '';
    if (m.kind === 'action') { var q = /這一段的內文：「([\s\S]*)」）$/.exec(m.content || ''); if (!meta.readSeg || !q) return t ? '<p class="rs-act">' + esc(one(t, 60)) + '</p>' : ''; var a = meta.action || {}; return '<div class="rs-seg"><small>' + esc(T('read.side.seg', '你帶來的 · 《{t}》', { t: a.title || '' }) + (a.at ? ' ' + a.at + '／' + a.of : '')) + '</small><p>' + esc(one(q[1], 90)) + (Array.from(q[1]).length > 90 ? '…' : '') + '</p></div>'; }
    var lab = ''; if (m.kind === 'voice') lab = T('read.side.voice', '語音'); else if (m.kind && m.kind !== 'text') t = T('read.side.other', '（到聊天室看）'); if (!t) return '';
    return '<div class="rs-b' + (mine ? ' me' : '') + '" data-id="' + esc(m.id) + '">' + (lab ? '<small>' + esc(lab) + '</small>' : '') + esc(t) + '</div>';
  }
  function feed() {
    var f = document.querySelector('.rs-feed'); if (!f) return; var near = f.scrollHeight - f.scrollTop - f.clientHeight < 90;
    f.innerHTML = (K.st === 'load' ? '<p class="rs-act">' + esc(T('read.me.load', '讀取中…')) + '</p>' : K.st === 'err' ? '<p class="rs-act">' + esc(T('read.side.err', '讀不到聊天')) + ' <button type="button" data-rs="again">' + esc(T('read.retry', '重試')) + '</button></p>' : K.list.length ? K.list.map(row).join('') : '<p class="rs-act">' + esc(T('read.side.none', '還沒聊過這本。按「聊這段」帶一段給 TA，或直接說話。')) + '</p>') + (K.typing ? '<div class="rs-b rs-dots" role="status" aria-label="' + esc(T('read.side.typing', 'TA 正在輸入')) + '"><i></i><i></i><i></i></div>' : '');
    if (near || K.jump) { f.scrollTop = f.scrollHeight; K.jump = false; }
  }
  function load() {
    var no = ++K.no; if (!K.list.length) { K.st = 'load'; feed(); }
    return W.api('/api/conversations/' + encodeURIComponent(K.conv.id) + '/messages?limit=24').then(function (r) { if (no !== K.no) return; K.list = (Array.isArray(r) ? r : (r && r.messages) || []).filter(function (m) { return m && m.id; }); K.st = 'ok'; K.jump = true; feed(); }, function () { if (no !== K.no) return; if (!K.list.length) K.st = 'err'; feed(); });
  }
  function open(c, conv, avatar, mock) {
    var same = K.on && K.conv && K.conv.id === conv.id; K.on = true; K.conv = conv; K.ch = c; K.mock = mock; if (!same) { K.list = []; K.typing = false; }
    var el = document.querySelector('.rs-side'); if (!el) { el = document.createElement('section'); el.className = 'rs-side'; document.getElementById('rd').appendChild(el); }
    if (!same || !el.firstChild) { el.setAttribute('aria-label', T('read.side.label', '和 {n} 的聊天', { n: c.name })); el.innerHTML = '<header><span class="rd-av">' + avatar + '</span><b>' + esc(c.name) + '</b><button type="button" class="rs-t" data-rs="seg">' + esc(T('read.ask', '聊這段')) + '</button><button type="button" class="rs-t" data-rs="full">' + esc(T('read.side.full', '聊天室')) + '</button><button type="button" class="rd-nb" data-rs="shut" aria-label="' + esc(T('read.side.shut', '收起聊天')) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button></header><div class="rs-feed" aria-live="polite"></div>' + (mock ? '<p class="rs-mock">' + esc(T('read.side.mock', '還沒設定 AI，TA 現在不會回。')) + '</p>' : '') + '<form><textarea rows="1" maxlength="1000" enterkeyhint="send" placeholder="' + esc(T('read.side.say', '說點什麼')) + '" aria-label="' + esc(T('read.side.say', '說點什麼')) + '"></textarea><button type="submit" aria-label="' + esc(T('read.side.send', '送出')) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5.5M6 11.5 12 5.5l6 6"/></svg></button></form>'; }
    document.getElementById('rd').classList.add('talk'); if (K.host && K.host.resized) K.host.resized(); return load();
  }
  function close() { K.on = false; K.no++; document.getElementById('rd').classList.remove('talk'); if (K.host && K.host.resized) K.host.resized(); }
  function say(ta) {
    var t = ta.value.trim(); if (!t || K.busy) return; K.busy = true; ta.disabled = true; var key = K.conv.id + '|' + t;
    if (K.key !== key) { K.key = key; K.cid = 'rs' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }   // 沒收到回應再按一次：同一個編號，不會多一則
    W.api('/api/conversations/' + encodeURIComponent(K.conv.id) + '/messages', { body: { text: t, cid: K.cid } }).then(function () { K.key = ''; ta.value = ''; grow(ta); return load(); }, function (e) { if (W.toast) W.toast(T('read.err.send', '沒有送出去') + '：' + String((e && e.message) || '').slice(0, 80)); }).then(function () { K.busy = false; ta.disabled = false; ta.focus({ preventScroll: true }); });
  }
  function grow(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(104, Math.max(42, ta.scrollHeight)) + 'px'; }
  if (W && W.on) W.on(function (ev) {
    if (!K.on || !ev || !K.conv) return; var m = ev.message;
    if ((ev.type === 'message' || ev.type === 'message_update') && m && m.conversationId === K.conv.id) { var i = -1; K.list.forEach(function (x, k) { if (x.id === m.id) i = k; }); if (i >= 0) K.list[i] = m; else K.list = K.list.concat([m]).slice(-40); if (m.sender !== 'user') K.typing = false; if (K.st === 'load' || K.st === 'err') K.st = 'ok'; feed(); }
    if (ev.type === 'messages_removed' && ev.conversationId === K.conv.id) { K.list = K.list.filter(function (x) { return (ev.ids || []).indexOf(x.id) < 0; }); feed(); }
    if (ev.type === 'typing' && ev.conversationId === K.conv.id) { K.typing = !!ev.on; feed(); }
  });

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-rs]'); if (!b) return; var a = b.getAttribute('data-rs'), k = b.getAttribute('data-k');
    if (a === 'tab') { P.q = ''; tab(k); } else if (a === 'mon') { P.m = new Date(P.m.getFullYear(), P.m.getMonth() + (+k), 1); tab('day'); }
    else if (a === 'open') { if (!add(k)) { if (W && W.toast) W.toast(T('read.full', '這台裝置的空間不夠，這本書沒有存起來')); return; } P.host.open('me:' + k); }
    else if (a === 'drop') { drop(k); P.host.dropped('me:' + k); }
    else if (a === 'shut') close(); else if (a === 'again') load(); else if (a === 'seg') K.host.ask(); else if (a === 'full') { var id = K.conv.id; close(); if (W.conversationIntent) W.conversationIntent.send(id); W.go('Main.dc.html'); }
  });
  document.addEventListener('submit', function (e) { if (e.target.closest('.rs-side')) { e.preventDefault(); say(e.target.querySelector('textarea')); } });
  document.addEventListener('input', function (e) { if (e.target.closest && e.target.closest('.rs-side')) grow(e.target); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229 && e.target.closest && e.target.closest('.rs-side textarea')) { e.preventDefault(); say(e.target); } });
  window.__wosViewingConv = function () { return K.on && K.conv ? K.conv.id : null; };   // 外殼（os/island.js）問：正看著哪段聊天，就不再跳橫幅
  window.WarmthReadSide = { books: books, warm: warm, pick: pick, refs: refs, notes: notes, diary: diary, talk: { open: open, close: close, get on() { return K.on; }, host: function (h) { K.host = h; }, reload: function () { if (K.on) load(); } }, host: function (h) { P.host = h; } };
})();
