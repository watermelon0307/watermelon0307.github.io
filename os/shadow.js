/* WARMTH SHADOW 病嬌模式 V2（os/Shadow.html）：可以自己選擇進入的 AI 心理驚悚視覺小說。
 * - 資料、數值、事件、結局、提示詞：../yw-shadow.js（window.YWShadow）；每位角色一份存檔 localStorage「warmth.shadow.v1」
 * - 兩種玩法：劇情（每一幕三個選項，也可以自己寫行動）、日常訊息（像平常傳訊息一樣聊；兩邊互相記得）
 * - 每一幕：POST /api/ai/design（你目前的 AI 設定；官方照聊天計費）寫場景、台詞、三個選項；沒接 AI 或寫壞了就用內建的示範劇情
 * - 分級：GET /api/theater/gate（未成年：黑暗程度最多 40、不寫戀愛；角色本來不能談戀愛也不寫戀愛）
 * - 退出劇情＝立刻停止所有特殊演出（包含聊天裡的伏筆）；清除劇情資料、關閉模式永遠免費
 * - 角色資料卡進來：sessionStorage「warmth.shadow.char」＝角色 id */
(function () {
  'use strict';
  var W = window.WOS, Y = window.YWShadow;
  var root = document.getElementById('shroot'), view = document.getElementById('shview'), sheetWrap = document.getElementById('shsheet');
  var toastEl = document.getElementById('shtoast'), whoEl = document.getElementById('shwho'), subEl = document.getElementById('shsub');
  if (!root || !W || !Y) return;

  var S = { chars: [], cid: '', sv: null, view: 'home', back: [], busy: false, gate: {}, mbusy: false, draft: '', own: '' };
  var VIEWS = { home: vHome, play: vPlay, msg: vMsg, diary: vDiary, file: vFile, events: vEvents, log: vLog, cg: vCG, endings: vEndings, angel: vAngel, settings: vSettings, shop: vShop };
  var TITLES = { home: '病嬌模式 · YANDERE SYSTEM', play: '劇情進行中', msg: '日常訊息', diary: 'PRIVATE DIARY · 秘密日記', file: '人格檔案', events: '異常紀錄', log: '劇情回溯', cg: 'CG 圖鑑', endings: '結局圖鑑', angel: 'ANGEL.NET · 劇情專區', settings: '病嬌模式設定中心', shop: '病嬌模式商店' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var tT = 0;
  function toast(m, ms) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2600); }
  function charOf(id) { for (var i = 0; i < S.chars.length; i++) if (S.chars[i].id === id) return S.chars[i]; return null; }
  function cur() { return charOf(S.cid); }
  function avatar(c, cls) { var src = c && (c.avatar || (c.data && c.data.avatar)); return '<span class="' + (cls || 'sh-av') + '">' + (src ? '<img src="' + esc(src) + '" alt="">' : esc((c && c.name || '？').slice(0, 1))) + '</span>'; }
  function save() { if (S.cid && S.sv) S.sv = Y.norm(Y.store.put(S.cid, S.sv)); }
  function blocked() { var c = cur(); return !!(c && c.data && c.data.blocked); }
  function fmt(t) { var d = new Date(t), z = function (n) { return (n < 10 ? '0' : '') + n; }; return z(d.getMonth() + 1) + '.' + z(d.getDate()); }
  function seen() { return Object.assign({}, S.sv.seenEvents || {}, S.sv.events); }

  // ---------- 角色 ----------
  function loadChars() {
    return W.api('/api/characters').then(function (r) { var l = (r && (r.characters || r)) || []; S.chars = (Array.isArray(l) ? l : []).filter(function (c) { return c && c.id && c.kind !== 'npc'; }); }, function () { S.chars = []; });
  }
  function pick(id) {
    S.cid = id; S.draft = ''; S.own = ''; S.mbusy = false; try { sessionStorage.setItem('warmth.shadow.char', id); } catch (e) { /* 略過 */ }
    var c = cur(), sv = Y.store.get(id);
    if (!sv) { var P = window.YWPersona, a = P && P.store.active(id); sv = Y.fresh(c, a && a.recipe); }
    S.sv = sv; theme(); paintWho();
    W.api('/api/theater/gate?ids=' + encodeURIComponent(id)).then(function (g) { var ch = ((g && g.chars) || [])[0] || {}; S.gate = { minor: !!(g && g.minor), romance: !!ch.romance }; if (S.gate.minor && S.sv.dark > 40) { S.sv.dark = 40; } }, function () { S.gate = {}; });
  }
  function paintWho() { var c = cur(); whoEl.innerHTML = c ? avatar(c, 'sh-av sm') + '<span>' + esc(c.name) + '</span>' : '<span>選角色</span>'; }
  function theme() { var t = S.sv ? S.sv.theme : 'rose'; root.className = 'th-' + t + (S.sv && S.sv.ext.glitch ? ' fx' : ''); root.style.setProperty('--fx', String((S.sv ? S.sv.fx : 70) / 100)); }

  // ---------- 外框 ----------
  function go(v) { S.back.push(S.view); S.view = v; render(); }
  function render(keep) {
    var y = view.scrollTop; subEl.textContent = TITLES[S.view] || '';
    view.innerHTML = '<div class="sh-in' + (keep ? ' still' : '') + '">' + (cur() || S.view === 'shop' ? VIEWS[S.view]() : empty()) + '</div>';
    view.classList.toggle('msgv', S.view === 'msg' && !!cur()); paintComposer();
    view.scrollTop = S.view === 'msg' ? view.scrollHeight : keep ? y : 0;
  }
  function empty() { return '<section class="sh-empty"><b>先選一位角色</b><p>病嬌模式是角色自己的人格擴充：不重新創角色，只建立一份獨立的劇情存檔。</p><button type="button" class="sh-btn" data-a="who">選角色</button></section>'; }
  function back() { if (!sheetWrap.hidden) { closeSheet(); return; } if (S.back.length) { S.view = S.back.pop(); render(); return; } W.back(); }

  // ---------- 主介面 ----------
  function gauge(n, v, cls) { return '<div class="sh-g ' + (cls || '') + '"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="27"/><circle class="v" cx="32" cy="32" r="27" stroke-dasharray="' + (v * 1.696).toFixed(1) + ' 170"/></svg><b>' + v + '%</b><small>' + n + '</small></div>'; }
  function vHome() {
    var c = cur(), sv = S.sv, st = Y.stageOf(sv.prog), g = Y.gauges(sv), b = Y.BR[sv.branch];
    var h = '<section class="sh-hero"><small>WARMTH / CLASSIFIED FILES</small><h1 data-text="YANDERE">YANDERE</h1><p>愛的異常觀測紀錄</p><em>愛情、執念與理智之間，究竟存在著怎樣的界線？</em></section>';
    if (blocked()) h += '<p class="sh-warn">你把 ' + esc(c.name) + ' 拉黑了：拉黑的優先權最高，劇情暫停，聊天裡也不會有任何伏筆。</p>';
    h += '<section class="sh-card sh-obs">' + avatar(c, 'sh-av lg') + '<div><small>當前人格</small><b>' + (sv.gen === 'hidden' && st.i < 4 ? '？？？（由劇情揭露）' : esc(b.n)) + '</b><small>劇情階段</small><b>' + st.roman + ' · ' + esc(st.n) + '</b>' + (sv.ng ? '<small>' + (sv.ng + 1) + ' 周目</small>' : '') + '</div></section>';
    h += '<section class="sh-gauges">' + gauge('執念指數', g.obsess, 'red') + gauge('人格穩定度', g.stable) + gauge('秘密揭露率', g.reveal, 'pale') + '</section>';
    h += '<div class="sh-prog"><i style="width:' + sv.prog + '%"></i>' + Y.STAGES.map(function (s) { return '<b style="left:' + s.at + '%"' + (sv.prog >= s.at ? ' class="on"' : '') + '></b>'; }).join('') + '</div><p class="sh-mini">' + esc(st.d) + '</p>';
    if (sv.ended) h += '<button type="button" class="sh-btn" data-a="nav" data-k="endings">已抵達結局：' + esc(Y.END[sv.ended].n) + '（看結局圖鑑、開二周目）</button>';
    else if (!sv.started) h += '<section class="sh-card sh-consent"><b>進入之前</b><p>這是一段<strong>可以自己選擇進入的虛構心理驚悚劇情</strong>。角色會保留原本的身份、背景和說話方式，只在劇情裡發展出隱藏人格。</p><ul><li>所有異常只發生在故事裡，不碰你的帳號、檔案、裝置、定位或好友。</li><li>數值只由你在劇情裡的選擇推動，不會因為你沒上線、沒回覆而變化。</li><li>角色不會情緒勒索、威脅或控制你；隨時可以退出，退出就立刻停止。</li></ul><div class="sh-btns"><button type="button" class="sh-btn" data-a="start">我了解，進入劇情</button><button type="button" class="sh-btn alt" data-a="startMsg">先傳訊息聊聊</button></div></section>';
    else h += modes(sv) + (sv.on ? '<button type="button" class="sh-btn2 wide" data-a="exit">退出劇情（停止所有特殊演出）</button>' : '');
    if (sv.ended) h += modes(sv, true);
    if (sv.started) h += '<section class="sh-card">' + tog('chat', sv.ext.chat, '聊天 App 也帶入病嬌人格') + '<p class="sh-mini">開了以後，在一般聊天裡 TA 也會照目前的劇情階段，偶爾透出隱藏人格、提起劇情裡的事；退出劇情或拉黑就馬上恢復正常。</p></section>';
    var tiles = [['diary', '秘密日記', sv.diary.length + ' / ' + Y.DIARY.length], ['file', '人格檔案', esc(b.n)], ['events', '異常紀錄', Object.keys(seen()).length + ' / 20'], ['log', '劇情回溯', sv.log.length + ' 幕'], ['endings', '結局圖鑑', Object.keys(sv.endings).length + ' / 10'], ['cg', 'CG 圖鑑', sv.cg.length + ' 張']];
    if (sv.ext.angel) tiles.push(['angel', 'ANGEL.NET', sv.angel.length + ' 則']);
    tiles.push(['settings', '設定中心', ''], ['shop', '商店', '']);
    h += '<section class="sh-tiles">' + tiles.map(function (t) { return '<button type="button" data-a="nav" data-k="' + t[0] + '"><b>' + t[1] + '</b><small>' + t[2] + '</small></button>'; }).join('') + '</section>';
    return h;
  }

  function modes(sv, msgOnly) {
    var off = blocked() ? ' disabled' : '', n = sv.msgs.length, last = sv.msgs[n - 1];
    var msgBtn = '<button type="button" class="sh-mode" data-a="msgs"' + off + '><b>日常訊息</b><small>' + (last ? esc((last.f === 'me' ? '你：' : '') + last.t).slice(0, 22) : '像平常一樣傳訊息') + '</small><em>' + (n ? n + ' 則' : 'CHAT') + '</em></button>';
    if (msgOnly) return '<div class="sh-modes one">' + msgBtn + '</div>';
    return '<div class="sh-modes"><button type="button" class="sh-mode main" data-a="play"' + off + '><b>' + (sv.on ? '繼續劇情' : '回到劇情') + '</b><small>第 ' + sv.chapter + ' 章 · 第 ' + (sv.turns + 1) + ' 幕</small><em>STORY</em></button>' + msgBtn + '</div>';
  }

  // ---------- 日常訊息 ----------
  function bubble(m) {
    var ex = m.expr && S.sv.ext.portrait ? Y.EXPR.filter(function (e) { return e.id === m.expr; })[0] : null;
    return '<div class="sh-msg ' + (m.f === 'me' ? 'me' : 'ta') + '"><p>' + esc(m.t) + '</p>' + (ex ? '<em>' + ex.id + ' ' + esc(ex.n) + '</em>' : '') + '</div>';
  }
  function threadHtml() {
    var c = cur(), sv = S.sv, h = '', day = '';
    if (!sv.msgs.length) h += '<p class="sh-mini sh-center">這裡是你們平時傳訊息的地方。TA 會記得劇情裡發生的事，劇情也會記得你們聊過什麼。</p>';
    sv.msgs.forEach(function (m) { var d = fmt(m.at); if (d !== day) { day = d; h += '<p class="sh-day">' + d + '</p>'; } h += bubble(m); });
    if (S.mbusy) h += '<div class="sh-msg ta typing"><p><i></i><i></i><i></i></p></div>';
    return h;
  }
  function vMsg() {
    var c = cur(), sv = S.sv, st = Y.stageOf(sv.prog);
    var h = '<div class="sh-playtop"><span>' + avatar(c, 'sh-av sm') + ' ' + esc(c.name) + '</span><span>' + st.roman + ' · ' + esc(st.n) + '</span><button type="button" data-a="play"' + (sv.ended || blocked() ? ' hidden' : '') + '>去劇情</button></div>';
    h += '<div class="sh-thread" id="shthread">' + threadHtml() + '</div>';
    if (blocked()) return h + '<p class="sh-warn">你把 ' + esc(c.name) + ' 拉黑了，訊息暫停。</p>';
    if (sv.msgs.length) h += '<button type="button" class="sh-link" data-a="clearMsgs">清空日常訊息</button>';
    return h;
  }
  function composer() { var c = cur(); return '<div class="sh-compose"><textarea id="shdraft" data-m="draft" rows="1" maxlength="400" placeholder="傳訊息給 ' + esc(c.name) + '" enterkeyhint="send">' + esc(S.draft) + '</textarea><button type="button" class="sh-send" data-a="send" aria-label="送出"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M12 5l7 7-7 7"/></svg></button></div>'; }
  // 輸入框放在捲動區外面（不跟著重畫，打字時鍵盤不會被收掉）
  function paintComposer() {
    var cp = document.getElementById('shcomp'); if (!cp) { cp = document.createElement('div'); cp.id = 'shcomp'; root.insertBefore(cp, sheetWrap); }
    var key = S.view === 'msg' && cur() && S.sv && !blocked() ? S.cid : '';
    if (cp.getAttribute('data-k') === key) return;
    cp.setAttribute('data-k', key); cp.innerHTML = key ? composer() : '';
  }
  function paintThread() { var el = document.getElementById('shthread'); if (!el || S.view !== 'msg') return; el.innerHTML = threadHtml(); view.scrollTop = view.scrollHeight; }
  function sendMsg() {
    var c = cur(), sv = S.sv, box = document.getElementById('shdraft'), t = String(box ? box.value : S.draft).trim();
    if (!c || !t || S.mbusy || blocked()) return;
    sv.on = true; if (!sv.started) sv.started = Date.now();
    sv.msgs.push({ f: 'me', t: t.slice(0, 400), at: Date.now() }); S.draft = ''; if (box) { box.value = ''; box.style.height = ''; }
    S.mbusy = true; save(); paintThread();
    var pr = Y.msgPrompt(c, sv, S.gate), cid = S.cid;
    W.api('/api/ai/design', { body: { system: pr.system, prompt: pr.prompt, maxTokens: 400 } }).then(function (r) { return Y.parseMsg(r && r.text); }, function () { return null; }).then(function (o) {
      if (S.cid !== cid) { S.mbusy = false; return; }
      o = o || Y.demoMsg(c, S.sv);
      var i = 0;
      (function next() {
        if (S.cid !== cid) { S.mbusy = false; return; }
        S.sv.msgs.push({ f: 'ta', t: o.msgs[i], at: Date.now(), expr: i === 0 ? o.expr : '' }); i++;
        if (i >= o.msgs.length) { S.mbusy = false; save(); paintThread(); if (o.demo) toast('（示範回覆：還沒接 AI，或這次 AI 沒回好）'); return; }
        save(); paintThread(); setTimeout(next, 700 + Math.min(1400, o.msgs[i].length * 40));
      })();
    });
  }

  // ---------- 劇情 ----------
  function vPlay() {
    var c = cur(), sv = S.sv, t = sv.pending, st = Y.stageOf(sv.prog);
    var h = '<div class="sh-playtop"><span>' + st.roman + ' · ' + esc(st.n) + '</span><span>第 ' + sv.chapter + ' 章 · 第 ' + (sv.turns + 1) + ' 幕</span><button type="button" data-a="exit">退出劇情</button></div>';
    if (S.busy || !t) return h + '<section class="sh-scene busy"><i class="sh-spin"></i><p>下一幕正在成形…</p></section>';
    var ex = Y.EXPR.filter(function (e) { return e.id === t.expr; })[0];
    h += '<section class="sh-scene"><p class="sh-narr">' + esc(t.scene) + '</p>' +
      '<div class="sh-speaker">' + avatar(c, 'sh-av sm' + (t.expr === 'EXP05' || t.expr === 'EXP07' || t.expr === 'EXP11' ? ' odd' : '')) + '<b>' + esc(c.name) + '</b>' + (sv.ext.portrait && ex ? '<em>' + ex.id + ' ' + esc(ex.n) + '</em>' : '') + (sv.ext.voice && t.voice ? '<em class="v">♪ ' + esc(t.voice) + '</em>' : '') + '</div>' +
      (t.line ? '<p class="sh-line">「' + esc(t.line) + '」</p>' : '') + (t.inner && sv.ext.dual ? '<p class="sh-inner" data-text="' + esc(t.inner) + '">' + esc(t.inner) + '</p>' : '') + '</section>';
    h += '<div class="sh-choices">' + t.choices.map(function (ch, i) { return '<button type="button" data-a="choose" data-i="' + i + '">' + esc(ch.t) + '</button>'; }).join('') + '</div>';
    h += '<div class="sh-own"><input id="shown" data-m="own" maxlength="80" placeholder="或自己寫：你要做什麼、說什麼" value="' + esc(S.own) + '" enterkeyhint="send"><button type="button" data-a="own">送出</button></div>';
    if (t.demo) h += '<p class="sh-mini">（示範劇情：還沒接 AI，或這一幕 AI 沒寫好。接上 AI 之後每一幕都是照角色現寫的。）</p>';
    return h;
  }
  function nextTurn(choiceText, custom) {
    var c = cur(), sv = S.sv; if (!c) return;
    S.busy = true; render(true);
    var pr = Y.turnPrompt(c, sv, choiceText, S.gate, custom);
    W.api('/api/ai/design', { body: { system: pr.system, prompt: pr.prompt, maxTokens: 900 } }).then(function (r) { return Y.parseTurn(r && r.text); }, function () { return null; }).then(function (t) {
      S.sv.pending = t || Y.demoTurn(c, S.sv); S.busy = false; save(); if (S.view === 'play') render(true);
    });
  }
  function choose(i, own) {
    var sv = S.sv, t = sv.pending; if (!t || S.busy) return;
    var ch = own ? { t: own.slice(0, 80), fx: {}, own: true } : t.choices[i]; if (!ch || !ch.t) return;
    if (own) { S.own = ''; }
    sv.log.push({ at: Date.now(), scene: t.scene, line: t.line, inner: t.inner, expr: t.expr, pick: ch.t });
    if (sv.log.length > 200) sv.log = sv.log.slice(-200);
    var out = Y.advance(sv, ch.fx); sv.pending = null; save();
    if (out.ending) { endingSheet(out.ending); render(); return; }
    var msgs = [];
    if (out.stageUp) msgs.push('劇情進入第 ' + out.stageUp.i + ' 階段「' + out.stageUp.n + '」');
    out.events.forEach(function (e) { msgs.push('異常事件 ' + e.id + '「' + e.n + '」'); });
    out.diary.forEach(function (d) { msgs.push('新的日記：「' + d.t + '」'); });
    if (msgs.length) { if (sv.ext.glitch) { root.classList.add('glitch'); setTimeout(function () { root.classList.remove('glitch'); }, 900); } toast(msgs.join('　·　'), 3600); }
    if (sv.turns % 12 === 0) sv.chapter++;
    nextTurn(ch.t, ch.own);
  }
  function endingSheet(id) {
    var e = Y.END[id];
    openSheet('<div class="sh-end"><small>ENDING · ' + e.id + '</small><b>' + esc(e.n) + '</b><span>' + esc(e.kind) + '</span><p>' + ({ HE: '故事在和解裡落幕。', NE: '故事停在這裡，留下幾個沒有答案的問題。', BE: '故事走進了它最暗的那一面——但只是故事。', TE: '你找到了另一種答案。', SE: '這是藏在世界背面的結局。' }[id.slice(0, 2)] || '') + '</p></div>' +
      '<button type="button" class="sh-btn" data-a="ng">開始二周目（保留 CG、日記、結局）</button><button type="button" class="sh-btn2 wide" data-a="close">先停在這裡</button>');
  }

  // ---------- 日記、檔案、紀錄 ----------
  function vDiary() {
    var sv = S.sv, h = '<section class="sh-diary">';
    Y.DIARY.forEach(function (d, i) {
      var got = sv.diary.filter(function (x) { return x.k === i; })[0];
      h += '<article class="sh-page' + (got ? '' : ' locked') + '"><small>' + (got ? fmt(got.at) : '??.??') + '</small><b>' + (got ? esc(d[0]) : '尚未解鎖') + '</b><p>' + (got ? esc(got.text) : '尚未達成劇情解鎖條件') + '</p></article>';
    });
    sv.diary.filter(function (x) { return x.k === 'ai'; }).forEach(function (x) { h += '<article class="sh-page"><small>' + fmt(x.at) + '</small><b>' + esc(x.t) + '</b><p>' + esc(x.text) + '</p></article>'; });
    var n = sv.diary.filter(function (x) { return x.k !== 'ai'; }).length;
    h += '</section><p class="sh-mini">已收集 ' + n + ' / ' + Y.DIARY.length + ' 篇。日記是獨立的虛構劇情資料庫，不是你們的聊天紀錄。</p>';
    if (sv.ext.diary && Y.stageOf(sv.prog).i >= 2 && !blocked()) h += '<button type="button" class="sh-btn2 wide" data-a="writeDiary"' + (S.busy ? ' disabled' : '') + '>請 TA 寫一篇新的秘密日記</button>';
    return h;
  }
  function vFile() {
    var sv = S.sv, st = Y.stageOf(sv.prog), b = Y.BR[sv.branch];
    var h = '<section class="sh-card"><small>隱藏人格觀測報告</small><b class="sh-big">' + esc(b.n) + '</b><p>' + esc(b.core) + '｜' + esc(b.plot) + '</p>' + (sv.sub.length ? '<p class="sh-mini">副人格特質：' + sv.sub.map(function (x) { return esc(Y.BR[x].n); }).join('、') + '</p>' : '') + (sv.plot ? '<p class="sh-mini">專屬劇情方向：' + esc(sv.plot) + '</p>' : '') + '</section>';
    h += '<section class="sh-card"><small>角色心理狀態模擬數據</small>' + Y.STATS.map(function (s) {
      var lock = Y.HIDDEN_STATS[s.k] && st.i < Y.HIDDEN_STATS[s.k];
      return '<div class="sh-stat' + (lock ? ' locked' : '') + '"><span>' + s.n + '</span><i><b style="width:' + (lock ? 0 : sv.stats[s.k]) + '%"></b></i><em>' + (lock ? '需解鎖' : sv.stats[s.k] + '/100') + '</em></div>';
    }).join('') + '<p class="sh-mini">數值不會全部一起漲：執念很高的角色，理智和偽裝也可以很高。隱藏數值要劇情到第三、四階段才看得到。</p></section>';
    h += '<section class="sh-card"><small>五個人格資料層</small>' + [['原始人格 BASE', '原有性格、身世、語氣、價值觀'], ['表人格 MASK', '對外呈現的日常人格'], ['裏人格 SHADOW', '隱藏情緒、執念與內心秘密'], ['潛意識 SUBCONSCIOUS', '夢境、恐懼、象徵性幻想'], ['自我意識 EGO', '對自身存在及虛擬世界的理解']].map(function (l, i) { var on = i < 2 || st.i >= [0, 0, 3, 5, 6][i]; return '<div class="sh-layer' + (on ? '' : ' locked') + '"><b>' + l[0] + '</b><span>' + (on ? l[1] : '第 ' + [0, 0, 3, 5, 6][i] + ' 階段解鎖') + '</span></div>'; }).join('') + '</section>';
    h += '<section class="sh-card"><small>表情差分</small><div class="sh-chips">' + Y.EXPR.map(function (e, i) { var on = i < 3 + st.i * 1.5; return '<span' + (on ? '' : ' class="locked"') + '>' + e.id + ' ' + (on ? esc(e.n) : '？？？') + '</span>'; }).join('') + '</div><small style="margin-top:10px;display:block">聲音情緒標籤（保留角色原本音色）</small><div class="sh-chips">' + Y.VOICE.map(function (v) { return '<span title="' + esc(v.d) + '">' + v.id + '</span>'; }).join('') + '</div></section>';
    return h;
  }
  function vEvents() {
    var s = seen(), h = '<section class="sh-list">' + Y.EVENTS.map(function (e) { var on = !!s[e.id]; return '<div class="sh-ev' + (on ? ' on' : '') + '"><small>' + e.id + '</small><b>' + (on ? esc(e.n) : '？？？？') + '</b><span>' + (on ? esc(e.d) : '尚未發生') + '</span></div>'; }).join('') + '</section>';
    return h + '<p class="sh-mini">事件只在你主動進入劇情、做出選擇後才判定。觸發率：普通情緒變化 40%、人格細節 20%、隱藏日記 15%、立繪事件 12%、世界異常 8%、稀有 CG 3%、Meta 覺醒 1%，各有冷卻回合。</p>';
  }
  function vLog() {
    var sv = S.sv; if (!sv.log.length) return '<p class="sh-mini sh-pad">還沒有任何一幕。</p>';
    return '<section class="sh-list">' + sv.log.slice().reverse().map(function (l, i) { return '<div class="sh-logi"><small>第 ' + (sv.log.length - i) + ' 幕 · ' + fmt(l.at) + '</small><p>' + esc(l.scene) + '</p>' + (l.line ? '<p class="sh-line sm">「' + esc(l.line) + '」</p>' : '') + '<em>→ ' + esc(l.pick) + '</em></div>'; }).join('') + '</section>';
  }
  function vCG() {
    var sv = S.sv, all = Y.EVENTS.filter(function (e) { return e.kind === 'cg' || e.id === 'E001' || e.id === 'E006'; });
    return '<section class="sh-cgs">' + all.map(function (e, i) { var on = sv.cg.indexOf(e.id) >= 0; return '<div class="sh-cg' + (on ? ' on c' + i : '') + '"><b>' + (on ? esc(e.n) : 'LOCKED') + '</b><small>' + e.id + '</small></div>'; }).join('') + '</section><p class="sh-mini">稀有事件會留下一張 CG。二周目會保留已解鎖的 CG。</p>';
  }
  function vEndings() {
    var sv = S.sv;
    return '<section class="sh-list">' + Y.ENDINGS.map(function (e) { var on = !!sv.endings[e.id]; return '<div class="sh-ev' + (on ? ' on' : '') + '"><small>' + e.id + '</small><b>' + (on ? esc(e.n) : '？？？？') + '</b><span>' + esc(e.kind) + (on ? ' · ' + fmt(sv.endings[e.id]) : '') + '</span></div>'; }).join('') + '</section>' +
      (sv.ended ? '<button type="button" class="sh-btn" data-a="ng">開始二周目（保留 CG、日記、結局）</button>' : '<p class="sh-mini">劇情進度到 100% 時，會依你一路的選擇和數值走向不同結局。不是每個角色都必須走到第七階段。</p>');
  }
  function vAngel() {
    var sv = S.sv;
    return '<section class="sh-card sh-angel"><small>ANGEL.NET · 劇情專區</small>' + (sv.angel.length ? sv.angel.slice().reverse().map(function (p) { return '<div class="sh-post"><b>' + esc(p.who) + '</b><small>隱藏劇情帳號 · 虛構 NPC · ' + fmt(p.at) + '</small><p>' + esc(p.text) + '</p></div>'; }).join('') : '<p class="sh-mini">還沒有任何劇情帳號出現。等異常事件 E015「不存在的帳號」發生之後，這裡會出現線索。</p>') + '</section><p class="sh-mini">劇情專區只有虛構人物和劇情資料，不讀取你的真實好友、私人帳號或通訊錄，也不會發到真的 ANGEL TALK。</p>';
  }

  // ---------- 設定中心 ----------
  function tog(id, on, label) { return '<div class="sh-tog-row"><span>' + label + '</span><button type="button" class="sh-tog" data-a="ext" data-k="' + id + '" role="switch" aria-checked="' + !!on + '" aria-label="' + label + '"><i></i></button></div>'; }
  function vSettings() {
    var sv = S.sv, maxDark = S.gate.minor ? 40 : 100;
    var h = '<section class="sh-card"><small>人格生成方式</small><div class="sh-seg">' + [['auto', '依照原始人設自動演化'], ['manual', '手動指定病嬌人格'], ['hidden', '隱藏人格，由劇情逐漸揭露']].map(function (g) { return '<button type="button" data-a="gen" data-k="' + g[0] + '" aria-pressed="' + (sv.gen === g[0]) + '">' + g[1] + '</button>'; }).join('') + '</div>';
    if (sv.gen === 'manual') h += '<label class="sh-sl"><span>主要人格</span><select data-s="branch">' + Y.BRANCHES.map(function (b) { return '<option value="' + b.id + '"' + (sv.branch === b.id ? ' selected' : '') + '>' + b.n + '｜' + b.core + '</option>'; }).join('') + '</select></label>' +
      [0, 1].map(function (i) { return '<label class="sh-sl"><span>副人格 ' + (i + 1) + '</span><select data-s="sub" data-i="' + i + '"><option value="">無</option>' + Y.BRANCHES.filter(function (b) { return b.id !== sv.branch; }).map(function (b) { return '<option value="' + b.id + '"' + (sv.sub[i] === b.id ? ' selected' : '') + '>' + b.n + '</option>'; }).join('') + '</select></label>'; }).join('');
    else if (sv.gen === 'auto') h += '<p class="sh-mini">照 TA 的人設（和人格調配工作室的配方）推出來：' + esc(Y.BR[sv.branch].n) + (sv.sub.length ? ' × ' + sv.sub.map(function (x) { return Y.BR[x].n; }).join(' × ') : '') + '</p><button type="button" class="sh-btn2" data-a="reguess">重新推算</button>';
    h += '</section><section class="sh-card"><small>黑暗劇情程度</small><div class="sh-range"><input type="range" min="0" max="' + maxDark + '" step="5" data-r="dark" value="' + sv.dark + '" aria-label="黑暗劇情程度"><output id="shdark">' + sv.dark + '%</output></div><p class="sh-mini">' + (S.gate.minor ? '未成年帳號最多 40%，而且不寫戀愛。' : '越高越接近深層心理驚悚與世界觀反轉；再高也不會有血腥、威脅或情緒勒索。') + '</p>' +
      '<small>劇情事件頻率</small><div class="sh-seg row">' + [['low', '低頻'], ['std', '標準'], ['high', '高頻'], ['manual', '僅手動觸發']].map(function (f) { return '<button type="button" data-a="freq" data-k="' + f[0] + '" aria-pressed="' + (sv.freq === f[0]) + '">' + f[1] + '</button>'; }).join('') + '</div></section>';
    h += '<section class="sh-card"><small>擴充功能</small>' + Y.EXT.map(function (x) { return tog(x.id, sv.ext[x.id], x.n); }).join('') + '<p class="sh-mini">「聊天 App 也帶入病嬌人格」預設關：開了以後，劇情進行中在一般聊天裡 TA 也會照階段透出隱藏人格；你說停、退出劇情或拉黑就馬上恢復正常。病嬌模式裡的「日常訊息」不受這個開關影響。</p></section>';
    h += '<section class="sh-card"><small>黑化主題</small><div class="sh-themes">' + Y.THEMES.map(function (t) { return '<button type="button" class="sh-th t-' + t.id + '" data-a="theme" data-k="' + t.id + '" aria-pressed="' + (sv.theme === t.id) + '"><b>' + t.n + '</b><small>' + t.d + '</small></button>'; }).join('') + '</div>' +
      '<small>特效強度（薔薇、故障）</small><div class="sh-range"><input type="range" min="0" max="100" step="10" data-r="fx" value="' + sv.fx + '" aria-label="特效強度"><output id="shfx">' + sv.fx + '%</output></div></section>';
    h += '<section class="sh-card"><small>核心規則（YANDERE PERSONA ENGINE）</small><ol class="sh-rules">' + Y.RULES.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ol></section>';
    h += '<div class="sh-btns"><button type="button" class="sh-btn2" data-a="copyJson">複製模式設定 JSON</button><button type="button" class="sh-btn2 bad" data-a="wipe">清除劇情資料</button></div><p class="sh-mini">關閉模式、退出、拉黑、清除劇情資料一律免費。</p>';
    return h;
  }
  var SHOP = [['基礎病嬌人格模式', 0], ['單角色病嬌劇情包', 6000], ['進階人格研究室', 9000], ['Meta 特殊劇情包', 14000], ['病嬌限定語音素材包', 6000], ['病嬌限定桌面主題', 3000], ['哥德式 CG 收藏包', 9000], ['完整病嬌劇情通行證', 34000], ['全功能永久解鎖', 49000]];
  function vShop() {
    return '<section class="sh-card"><small>病嬌模式商業化方案 · ¥1 = 500 虹幣</small>' + SHOP.map(function (s) { return '<div class="sh-price"><span>' + s[0] + '</span><b>' + (s[1] ? s[1].toLocaleString('en-US') + ' 虹幣' : '免費') + '</b></div>'; }).join('') +
      '<p class="sh-beta">內測期間全部開放，不扣虹幣。</p><p class="sh-mini">買斷涵蓋劇情、素材和功能解鎖；AI 生成和語音仍照原本計費。關閉模式、正常退出、拉黑、清除劇情資料一律免費。</p></section>';
  }

  // ---------- 底板 ----------
  function openSheet(html) { sheetWrap.innerHTML = '<div class="sh-scrim" data-a="close"></div><div class="sh-sheet" role="dialog" aria-modal="true"><i class="sh-grab"></i>' + html + '</div>'; sheetWrap.hidden = false; requestAnimationFrame(function () { sheetWrap.classList.add('on'); }); }
  function closeSheet() { sheetWrap.classList.remove('on'); setTimeout(function () { if (!sheetWrap.classList.contains('on')) { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; } }, 260); }
  function whoSheet() {
    if (!S.chars.length) { openSheet('<b class="sh-st">還沒有角色</b><button type="button" class="sh-btn2 wide" data-a="close">好</button>'); return; }
    openSheet('<b class="sh-st">選擇角色</b><div class="sh-whos">' + S.chars.map(function (c) { var sv = Y.store.get(c.id); return '<button type="button" data-a="setWho" data-k="' + esc(c.id) + '" aria-pressed="' + (c.id === S.cid) + '">' + avatar(c) + '<span>' + esc(c.name) + '</span><small>' + (sv && sv.started ? Y.stageOf(sv.prog).n : '未開始') + '</small></button>'; }).join('') + '</div>');
  }

  // ---------- 動作 ----------
  function act(a, el) {
    var k = el.getAttribute('data-k'), i = +el.getAttribute('data-i'), sv = S.sv;
    if (a === 'back') { back(); return; }
    if (a === 'close') { closeSheet(); return; }
    if (a === 'who') { whoSheet(); return; }
    if (a === 'setWho') { closeSheet(); pick(k); S.view = 'home'; S.back = []; render(); return; }
    if (a === 'nav') { go(k); return; }
    if (!sv) return;
    if (a === 'start') { sv.started = Date.now(); sv.on = true; save(); go('play'); nextTurn(''); return; }
    if (a === 'startMsg') { sv.started = Date.now(); sv.on = true; save(); go('msg'); return; }
    if (a === 'msgs') { if (blocked()) return; sv.on = true; save(); go('msg'); return; }
    if (a === 'send') { sendMsg(); return; }
    if (a === 'own') { var oi = document.getElementById('shown'), ov = String(oi ? oi.value : S.own).trim(); if (ov) choose(-1, ov); return; }
    if (a === 'clearMsgs') { if (!confirm('清空和 ' + cur().name + ' 的日常訊息？（劇情不受影響）')) return; sv.msgs = []; save(); render(); return; }
    if (a === 'play') { if (blocked() || sv.ended) return; sv.on = true; save(); if (S.view === 'msg') { S.view = 'play'; render(); } else go('play'); if (!sv.pending && !S.busy) nextTurn(''); return; }
    if (a === 'exit') { sv.on = false; save(); S.back = []; S.view = 'home'; toast('已退出劇情：特殊演出全部停止，聊天也恢復正常'); render(); return; }
    if (a === 'choose') { choose(i); return; }
    if (a === 'ng') { closeSheet(); S.sv = Y.newGamePlus(sv); S.sv.pending = null; save(); toast('二周目開始：已解鎖的 CG、日記、結局都保留'); S.view = 'home'; S.back = []; render(); return; }
    if (a === 'writeDiary') {
      var c = cur(), pr = Y.diaryPrompt(c, sv); S.busy = true; render(true);
      W.api('/api/ai/design', { body: { system: pr.system, prompt: pr.prompt, maxTokens: 500 } }).then(function (r) { var t = String((r && r.text) || ''), m = t.indexOf('{'), n = t.lastIndexOf('}'); return JSON.parse(t.slice(m, n + 1)); }).then(function (o) {
        if (!o || !o.text) throw new Error('x'); sv.diary.push({ k: 'ai', t: String(o.title || '無題').slice(0, 12), text: String(o.text).slice(0, 400), at: Date.now() }); save(); toast('TA 寫了一篇新的日記');
      }, function () { toast('這次沒寫出來（還沒接 AI 或模型忙），等一下再試'); }).then(function () { S.busy = false; render(true); });
      return;
    }
    if (a === 'gen') { sv.gen = k; save(); render(true); return; }
    if (a === 'reguess') { var P = window.YWPersona, ac = P && P.store.active(S.cid), g = Y.guessBranch(cur(), ac && ac.recipe); sv.branch = g.branch; sv.sub = g.sub; if (g.plot) sv.plot = g.plot; save(); render(true); return; }
    if (a === 'freq') { sv.freq = k; save(); render(true); return; }
    if (a === 'ext') { sv.ext[k] = !sv.ext[k]; save(); theme(); render(true); return; }
    if (a === 'theme') { sv.theme = k; save(); theme(); render(true); return; }
    if (a === 'copyJson') { var txt = JSON.stringify(Y.exportSettings(sv), null, 2); try { navigator.clipboard.writeText(txt).then(function () { toast('設定 JSON 已複製'); }, function () { toast('複製不了'); }); } catch (e) { toast('複製不了'); } return; }
    if (a === 'wipe') { if (!confirm('清除 ' + cur().name + ' 的病嬌劇情資料？日記、事件、結局都會刪掉（角色本身和聊天不受影響）')) return; Y.store.wipe(S.cid); pick(S.cid); S.view = 'home'; S.back = []; toast('劇情資料已清除'); render(); return; }
  }
  root.addEventListener('click', function (e) { var el = e.target.closest('[data-a]'); if (!el || el.disabled) return; act(el.getAttribute('data-a'), el); });
  root.addEventListener('input', function (e) {
    var t = e.target, m = t.getAttribute('data-m');
    if (m === 'draft') { S.draft = t.value; t.style.height = ''; t.style.height = Math.min(120, t.scrollHeight) + 'px'; return; }
    if (m === 'own') { S.own = t.value; return; }
    var r = t.getAttribute('data-r'); if (!r || !S.sv) return;
    S.sv[r] = +t.value; var o = document.getElementById(r === 'dark' ? 'shdark' : 'shfx'); if (o) o.textContent = t.value + '%'; if (r === 'fx') theme();
  });
  root.addEventListener('change', function (e) {
    var t = e.target, s = t.getAttribute('data-s'), sv = S.sv; if (!sv) return;
    if (t.getAttribute('data-r')) { save(); return; }
    if (s === 'branch') { sv.branch = t.value; sv.sub = sv.sub.filter(function (x) { return x !== t.value; }); }
    if (s === 'sub') { var i = +t.getAttribute('data-i'); var sub = sv.sub.slice(); sub[i] = t.value; sv.sub = sub.filter(Boolean); }
    save(); render(true);
  });
  addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !sheetWrap.hidden) closeSheet();
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229 && e.target && e.target.getAttribute) {
      var m = e.target.getAttribute('data-m');
      if (m === 'draft') { e.preventDefault(); sendMsg(); } else if (m === 'own') { e.preventDefault(); var el = e.target; el.blur(); setTimeout(function () { act('own', el); }, 0); }
    }
  });
  addEventListener('pagehide', function () { save(); });

  view.innerHTML = '<p class="sh-mini sh-pad">讀取檔案中…</p>';
  loadChars().then(function () {
    var want = ''; try { want = sessionStorage.getItem('warmth.shadow.char') || ''; } catch (e) { /* 略過 */ }
    if (want && charOf(want)) pick(want); else if (S.chars.length === 1) pick(S.chars[0].id); else paintWho();
    render();
  });
})();
