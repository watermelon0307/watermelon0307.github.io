/* 時光研究所的陪讀角色與監督員
 * 陪讀：官方角色（黑貓、白兔，有整套動作圖）、你自己的角色（用頭像）、或上傳 PNG（可以放五種表情）。
 *   動作由這台裝置上的狀態機決定（等待開始、專注初期、專注中、隨機待機、暫停、休息、專注完成、夜間），完全不用 AI、不花錢；
 *   只有你在面板裡按「聊兩句／問問題／整理筆記」時，才會用你目前的 AI（POST /api/ai/design）。
 * 監督員：離開這一頁再回來時跳出來（輕度以上的專注限制）；在 WARMTH OS 的其他 App 攔截是 os/timelab-guard.js。
 *   三個按鈕：返回專注、暫時解鎖（5 分鐘內不提醒、不攔）、結束專注。緊急聯絡（短信、語音）永遠不擋。 */
(function () {
  'use strict';
  var App = window.TLApp; if (!App) return;
  var TL = App.TL, A = App.A, W = App.W, esc = App.esc, svg = App.svg;
  var C = { chars: null, ai: null, st: '', act: 'blink', since: 0, next: 0, bub: '', bubT: 0, n: 0, busy: '', out: '', outK: '', input: '', lastTouch: Date.now() };
  var CSTATE = { wait: '等你開始', early: '準備中', focus: '專注中', idle: '小休息', pause: '暫停中', rest: '休息中', done: '完成了', night: '夜深了', sleep: '睡著了' };
  var ACTN = { read: '讀書', flip: '翻頁', write: '寫筆記', type: '打字', think: '思考', blink: '發呆', drink: '喝水', hair: '理毛', putdown: '放下書', wait: '等你', tea: '喝茶', stretch: '伸懶腰', chat: '想跟你說話',
    close: '闔上書', cheer: '歡呼', lamp: '開燈', night: '夜讀', sleep: '睡著了', tidy: '整理桌面', prep: '準備文具' };
  var ACTIC = { read: 'read', flip: 'read', write: 'write', type: 'pc', think: 'sparkle', blink: 'eye', drink: 'tea', hair: 'sparkle', putdown: 'book', wait: 'wait', tea: 'tea', stretch: 'sparkle', chat: 'chat', close: 'book', cheer: 'heart', lamp: 'lamp', night: 'moon', sleep: 'doze', tidy: 'tidy', prep: 'tidy' };
  var ACTS = { wait: ['blink', 'wait', 'hair', 'think'], early: ['tidy', 'prep'], idle: ['blink', 'drink', 'hair', 'stretch'], pause: ['putdown', 'wait'], rest: ['tea', 'stretch', 'chat'], done: ['close', 'cheer'], night: ['lamp', 'night'], sleep: ['sleep'] };
  var BYCAT = { study: ['read', 'flip', 'write', 'think'], read: ['read', 'flip', 'think'], lang: ['read', 'write', 'flip'], dev: ['type', 'think', 'type'], art: ['write', 'think'], write: ['write', 'think', 'flip'] };
  var LINES = {
    wait: ['準備好了就開始吧。', '今天想做什麼呢？', '我在這裡陪你。', '先從五分鐘開始也可以喔。'],
    early: ['先把桌面整理一下。', '慢慢進入狀態就好。', '水杯放在手邊了嗎？'],
    focus: ['我也在努力喔。', '專心的樣子很好看。', '一頁一頁慢慢來。'],
    idle: ['（伸了個懶腰）', '（喝了一口水）'],
    pause: ['休息一下也沒關係。', '我等你回來。', '想好了再繼續。'],
    rest: ['喝口水、伸個懶腰吧。', '眼睛看看遠方。', '剛剛很棒喔。', '站起來走一走。'],
    done: ['完成了！辛苦了。', '又長大了一點點。', '這一段好認真。', '花園的花也跟著長大了。'],
    night: ['夜深了，別太晚睡。', '把燈調暗一點吧。', '今天也辛苦了。'],
    sleep: ['（呼……）']
  };
  var FREQ = { low: 90000, mid: 45000, high: 20000 };
  var SLOTS = [['base', '平常'], ['focus', '專注'], ['rest', '休息'], ['done', '開心'], ['sleep', '睡覺']];
  function st() { return App.st; }
  function cfg() { return st().cfg; }

  // ---------- 角色來源 ----------
  function kind() { var c = cfg().comp || ''; return c === 'cat' || c === 'rabbit' ? 'buddy' : c.indexOf('ch:') === 0 ? 'char' : c === 'png' ? 'png' : ''; }
  function charOf(id) { return (C.chars || []).filter(function (x) { return String(x.id) === String(id); })[0] || null; }
  function pic(c) { var a = c && typeof c.avatar === 'string' ? c.avatar.trim() : ''; return /^(https?:|data:image\/|blob:)/.test(a) ? a : ''; }
  function loadChars() {
    if (C.chars || C.loading || !W || !W.api) return Promise.resolve();
    C.loading = true;
    return W.api('/api/characters').then(function (r) {
      var list = (r && (r.characters || r)) || [];
      C.chars = (Array.isArray(list) ? list : []).filter(function (c) { return c && c.id && c.kind !== 'npc'; });
    }, function () { C.chars = []; }).then(function () { C.loading = false; if (App.sheetOpen()) App.paintSheet(); if (kind() === 'char') App.render(); });
  }
  function compName() {
    var c = cfg().comp || '';
    if (c === 'cat') return '黑貓'; if (c === 'rabbit') return '白兔'; if (c === 'png') return '我的陪讀';
    var ch = charOf(c.slice(3)); return ch ? ch.name : '陪讀角色';
  }
  function slotImg(slot) { return App.ls(App.imgKey('comp-' + slot), ''); }
  function pngFor(state) {
    var m = { focus: 'focus', early: 'focus', rest: 'rest', pause: 'rest', idle: 'rest', done: 'done', sleep: 'sleep', night: 'sleep' }[state];
    return (m && slotImg(m)) || slotImg('base');
  }

  // ---------- 狀態機 ----------
  function late() { var h = new Date().getHours(); return h >= 23 || h < 5; }
  function stateNow(now) {
    var s = st(), t = s.t;
    if (now - App.S.doneAt < 6000) return 'done';
    if (!cfg().csync) return late() ? 'night' : App.night() && !t ? 'night' : ['wait', 'idle', 'focus'][Math.floor(now / 120000) % 3];
    if (t && t.ph !== 'focus') return 'rest';
    if (t && TL.running(t)) return TL.elapsed(t) < 180000 ? 'early' : 'focus';
    if (t && t.acc > 0) return 'pause';
    if (late() && now - C.lastTouch > 120000) return 'sleep';
    return App.night() ? 'night' : 'wait';
  }
  function actsFor(state) {
    if (state !== 'focus') return ACTS[state] || ACTS.wait;
    var t = st().t, task = App.taskOf(t && t.task), cat = task ? task.cat : t ? t.cat : cfg().cat;
    return BYCAT[cat] || ['read', 'write', 'type', 'think'];
  }
  function pickAct(state, prev) {
    var L = actsFor(state);
    if (state === 'done') return C.n++ ? 'cheer' : 'close';
    if (state === 'focus' && cfg().cfreq !== 'low' && Math.random() < 0.18) return ACTS.idle[Math.floor(Math.random() * ACTS.idle.length)];   // 隨機待機
    var cand = L.filter(function (a) { return a !== prev; }); if (!cand.length) cand = L;
    return cand[Math.floor(Math.random() * cand.length)];
  }
  function speakChance(state, change) {
    var v = cfg().cvoice || 'low';
    if (v === 'off') return false;
    if (v === 'low') return change && (state === 'done' || state === 'rest');
    if (v === 'mid') return change ? state !== 'focus' && state !== 'early' : false;
    return change || Math.random() < 0.3;
  }
  function say(line, ms) {
    if (!line) return; C.bub = line; C.bubT = Date.now() + (ms || 7000); paintComp();
    if (cfg().cspeak && window.speechSynthesis && !/^（/.test(line)) { try { var u = new SpeechSynthesisUtterance(line); u.lang = 'zh-TW'; u.rate = 1; u.volume = 0.8; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { /* 這台裝置不能唸 */ } }
  }
  function actSound(a) {
    if (!cfg().csnd || !App.SND) return;
    var c = { flip: 'page', close: 'page', cheer: 'bloom', tea: 'love', drink: 'love', tidy: 'page', lamp: 'tap' }[a];
    if (c) App.SND.cue(c, cfg().theme);
  }
  function step(now) {
    if (!kind()) return;
    var s = stateNow(now), change = s !== C.st, iv = FREQ[cfg().cfreq] || FREQ.mid;
    if (change) { C.n = 0; C.st = s; C.since = now; }
    if (!change && now < C.next) { if (C.bub && now > C.bubT) { C.bub = ''; paintComp(); } return; }
    var a = s === 'done' && !change ? 'cheer' : pickAct(s, C.act);
    var moved = a !== C.act; C.act = a; C.next = now + (s === 'done' ? 1600 : s === 'early' ? Math.min(iv, 30000) : iv) * (0.75 + Math.random() * 0.5);
    if (speakChance(s, change)) { var L = LINES[s] || []; if (L.length) say(L[Math.floor(Math.random() * L.length)]); }
    if (moved) actSound(a);
    paintComp();
  }

  // ---------- 畫在場景裡 ----------
  function compHtml(big) {
    var k = kind(); if (!k) return '';
    var s = C.st || stateNow(Date.now()), a = C.act, c = cfg().comp, body;
    if (k === 'buddy') body = A.buddy(c, a, 'tl-cbody');
    else if (k === 'png') { var u = pngFor(s); body = u ? '<img class="tl-cbody tl-cpng" src="' + esc(u) + '" alt="">' : '<span class="tl-av">' + svg('img') + '</span>'; }
    else { var ch = charOf(c.slice(3)), p = pic(ch); body = '<span class="tl-av tl-cbody">' + (p ? '<img src="' + esc(p) + '" alt="">' : esc(Array.from(String(ch ? ch.name : '?'))[0] || '?')) + '</span>'; }
    var chip = k === 'buddy' ? '' : '<span class="tl-cstate">' + svg(ACTIC[a] || 'dot') + esc(ACTN[a] || CSTATE[s]) + '</span>';
    var bub = C.bub && Date.now() < C.bubT ? '<span class="tl-cbub">' + esc(C.bub) + '</span>' : '';
    return '<button type="button" class="tl-comp k-' + k + ' cs-' + s + ' ca-' + a + (big ? ' big' : '') + '" data-live="comp" data-a="compTap" aria-label="' + esc(compName()) + '：' + esc(CSTATE[s]) + '">' + body + chip + bub + '</button>';
  }
  function paintComp() {
    document.querySelectorAll('#tlroot [data-live="comp"]').forEach(function (el) {
      var big = el.classList.contains('big'), tmp = document.createElement('div'); tmp.innerHTML = compHtml(big);
      if (tmp.firstChild) el.replaceWith(tmp.firstChild); else el.remove();
    });
  }
  App.hook('compHtml', function (big) { return compHtml(big); });
  App.tick(function (now) { if (!C.lt || now - C.lt >= 1000) { C.lt = now; step(now); } });
  App.hook('start', function () { C.lastTouch = Date.now(); C.next = 0; });
  App.hook('pause', function () { C.next = 0; });
  App.hook('events', function (ev, info) { if (info && (info.doneF || info.doneB)) { C.next = 0; C.lastTouch = Date.now(); } });
  ['pointerdown', 'keydown'].forEach(function (n) { document.addEventListener(n, function () { C.lastTouch = Date.now(); if (C.st === 'sleep') C.next = 0; }, { passive: true }); });

  // ---------- AI：聊兩句、問問題、整理筆記（只有按了才會用） ----------
  function aiReady() {
    if (C.ai !== null) return Promise.resolve(C.ai);
    if (!W || !W.api) { C.ai = false; return Promise.resolve(false); }
    return W.api('/api/providers').then(function (p) { C.ai = !!(p && p.active && p.active.provider && p.active.provider !== 'mock'); }, function () { C.ai = false; }).then(function () { return C.ai; });
  }
  function persona() {
    var c = cfg().comp || '', base;
    if (c === 'cat' || !kind()) base = '你是「黑貓」，一隻安靜、可靠、有點傲嬌但很溫柔的黑貓，在時光研究所陪使用者讀書。說話簡短，偶爾用「喵」結尾。';
    else if (c === 'rabbit') base = '你是「白兔」，時光研究所裡溫柔有禮、喜歡喝茶的白兔時間管理員，說話輕聲細語。';
    else if (c === 'png') base = '你是使用者親手畫的陪讀夥伴，個性溫暖、說話自然。';
    else { var ch = charOf(c.slice(3)), d = (ch && ch.data) || {}; base = '你是「' + (ch ? ch.name : '陪讀角色') + '」。' + (d.personaLine || '') + '\n人設：' + String(d.persona || '').slice(0, 600); }
    return base + '\n只用繁體中文回答。';
  }
  function today() { var s = st(), d = s.days[TL.dayKey()] || { m: 0, n: 0 }, last = s.log[s.log.length - 1]; return '使用者今天專注了 ' + Math.round(d.m) + ' 分鐘、' + d.n + ' 顆番茄' + (last ? '，最近一段做的是「' + (last.task || App.cat(last.cat)[1]) + '」' + Math.round(last.m) + ' 分鐘' : '') + '。'; }
  function runAI(kindK, text) {
    if (C.busy) return;
    var t = st().t;
    if (kindK === 'chat' && t && TL.running(t) && t.ph === 'focus') { App.toast('專注中先不聊天，休息的時候再說'); return; }
    if ((kindK === 'ask' || kindK === 'note') && !String(text || '').trim()) { App.toast(kindK === 'ask' ? '先把問題貼上來' : '先把筆記貼上來'); return; }
    aiReady().then(function (ok) {
      if (!ok) { C.out = '這個功能要用 AI。你現在沒有接上 AI（示範模式），到「我的 › 連線與服務 › AI 設定」選餘溫官方或填自己的模型之後就能用；陪讀的動作和台詞不受影響。'; C.outK = 'err'; App.paintSheet(); return; }
      var sys, prompt, max;
      if (kindK === 'chat') { sys = persona() + '\n你正在陪使用者自習，現在是休息時間。像傳訊息一樣說一到三句，關心或鼓勵對方；不要說教，不要連續問問題。'; prompt = today() + (text ? '\n使用者對你說：' + String(text).slice(0, 300) : '\n主動跟對方說句話。'); max = 200; }
      else if (kindK === 'ask') { sys = persona() + '\n現在你是耐心的家教。先用一句話說重點，再分步驟講解；有公式或文法就舉一個例子；最後給一題類似的小練習（附答案）。不要編造不確定的事實，不確定就直說。全部控制在 350 字以內。'; prompt = '使用者的問題：\n' + String(text).slice(0, 2000); max = 900; }
      else { sys = persona() + '\n幫使用者整理學習筆記：用條列整理重點、把相關的放在一起，標出容易混淆的地方，最後列三個複習問題。不要加入原文沒有的內容。用純文字條列（用「・」開頭），不要用 Markdown 標題。'; prompt = '原始筆記：\n' + String(text).slice(0, 4000); max = 1200; }
      C.busy = kindK; C.out = ''; App.paintSheet();
      return W.api('/api/ai/design', { body: { system: sys, prompt: prompt, maxTokens: max } }).then(function (r) {
        var o = String((r && r.text) || '').trim(); if (!o) throw new Error('沒有回覆，等一下再試');
        C.out = o.slice(0, 4000); C.outK = kindK;
        if (kindK === 'chat') say(o.slice(0, 80) + (o.length > 80 ? '…' : ''), 15000);
      }, function (e) { C.out = (e && e.message) || '連不上，等一下再試'; C.outK = 'err'; }).then(function () { C.busy = ''; App.paintSheet(); });
    });
  }

  // ---------- 面板 ----------
  function compSheet() {
    var c = cfg(), k = kind(), list = C.chars;
    if (list === null) loadChars();
    var opts = '<div class="tl-chars"><button type="button" class="tl-cho" data-a="setComp" data-k=""' + App.chk(!c.comp) + '><span class="tl-av none">' + svg('x') + '</span><span>不要陪讀</span></button>' +
      '<button type="button" class="tl-cho" data-a="setComp" data-k="cat"' + App.chk(c.comp === 'cat') + '><span class="tl-av buddy">' + A.buddy('cat', 'read') + '</span><span>黑貓</span></button>' +
      '<button type="button" class="tl-cho" data-a="setComp" data-k="rabbit"' + App.chk(c.comp === 'rabbit') + '><span class="tl-av buddy">' + A.buddy('rabbit', 'tea') + '</span><span>白兔</span></button>' +
      '<button type="button" class="tl-cho" data-a="setComp" data-k="png"' + App.chk(c.comp === 'png') + '><span class="tl-av">' + (slotImg('base') ? '<img src="' + esc(slotImg('base')) + '" alt="">' : svg('img')) + '</span><span>自己的圖片</span></button>' +
      (list || []).map(function (x) { var p = pic(x); return '<button type="button" class="tl-cho" data-a="setComp" data-k="ch:' + esc(x.id) + '"' + App.chk(c.comp === 'ch:' + x.id) + '><span class="tl-av">' + (p ? '<img src="' + esc(p) + '" alt="" loading="lazy">' : esc(Array.from(String(x.name || '?'))[0])) + '</span><span>' + esc(x.name || '角色') + '</span></button>'; }).join('') + '</div>' +
      (list === null ? '<p class="tl-note">正在讀你的角色…</p>' : !list.length && W && W.api ? '<p class="tl-note">還沒有自己的角色，或沒有連上伺服器。到聊天新增角色之後，就能請 TA 來陪讀。</p>' : !W || !W.api ? '<p class="tl-note">從餘溫主畫面打開，才讀得到你的角色。</p>' : '');
    var png = k === 'png' ? '<h4 class="tl-sh">表情</h4><p class="tl-sub">上傳透明背景的 PNG 效果最好。只放一張「平常」也可以，其他狀態會用它。</p><div class="tl-slots">' + SLOTS.map(function (x) {
      var u = slotImg(x[0]);
      return '<div class="tl-slot"><button type="button" class="tl-slotpv" data-a="compImg" data-k="' + x[0] + '" aria-label="上傳「' + x[1] + '」表情">' + (u ? '<img src="' + esc(u) + '" alt="">' : svg('plus')) + '</button><small>' + x[1] + '</small>' + (u ? '<button type="button" class="tl-mini" data-a="compImgDel" data-k="' + x[0] + '">拿掉</button>' : '') + '</div>';
    }).join('') + '</div>' : '';
    var set = k ? '<h4 class="tl-sh">陪伴方式</h4>' +
      '<div class="tl-set col"><span><b>動作頻率</b><small>多久換一個動作</small></span>' + App.seg('compCfg', 'cfreq', [['low', '悠閒'], ['mid', '普通'], ['high', '活潑']], c.cfreq || 'mid') + '</div>' +
      '<div class="tl-set col"><span><b>說話頻率</b><small>對話泡泡的台詞是寫好的，不會用 AI</small></span>' + App.seg('compCfg', 'cvoice', [['off', '安靜'], ['low', '很少'], ['mid', '偶爾'], ['high', '常常']], c.cvoice || 'low') + '</div>' +
      '<div class="tl-set"><span><b>把台詞唸出來</b><small>這台裝置的語音</small></span>' + App.tog('compTog', 'cspeak', !!c.cspeak, '把台詞唸出來') + '</div>' +
      '<div class="tl-set"><span><b>動作音效</b><small>翻書、喝茶、歡呼的小聲音</small></span>' + App.tog('compTog', 'csnd', c.csnd !== false, '動作音效') + '</div>' +
      '<div class="tl-set"><span><b>跟著專注狀態</b><small>關掉的話，TA 只是在旁邊做自己的事</small></span>' + App.tog('compTog', 'csync', c.csync !== false, '跟著專注狀態') + '</div>' : '';
    var t = st().t, focusing = t && TL.running(t) && t.ph === 'focus';
    var ai = '<h4 class="tl-sh">跟「' + esc(k ? compName() : '黑貓') + '」說話</h4><p class="tl-sub">這三個功能會用你目前的 AI（官方模型照聊天計費）。</p>' +
      '<div class="tl-gsub c3">' + [['chat', '聊兩句', 'chat'], ['ask', '問問題', 'scholar'], ['note', '整理筆記', 'write']].map(function (x) { return '<button type="button" data-a="compAiTab" data-k="' + x[0] + '" aria-selected="' + ((C.aiTab || 'chat') === x[0]) + '">' + svg(x[2]) + x[1] + '</button>'; }).join('') + '</div>' +
      aiBody(focusing);
    return '<b class="tl-st2">陪讀角色</b><p class="tl-sub">陪讀的動作是這台裝置上的動畫，照你的專注狀態自己切換，不會用到 AI。</p>' + opts + png + set + ai;
  }
  function aiBody(focusing) {
    var tab = C.aiTab || 'chat', busy = C.busy === tab, ph = { chat: '想說什麼都可以（也可以空著，讓 TA 先開口）', ask: '把題目、看不懂的句子或文法貼上來', note: '把上課或讀書的筆記貼上來，TA 幫你整理成重點和複習問題' }[tab];
    var out = C.out && (C.outK === tab || C.outK === 'err') ? '<div class="tl-aiout' + (C.outK === 'err' ? ' err' : '') + '">' + esc(C.out).replace(/\n/g, '<br>') + '</div>' +
      (C.outK === 'note' || C.outK === 'ask' ? '<div class="tl-row wrap"><button type="button" class="tl-mini" data-a="compSaveNote">' + svg('book') + '存進手帳</button><button type="button" class="tl-mini" data-a="compCopy">' + svg('copy') + '複製</button></div>' : '') : '';
    return '<textarea class="tl-in ta" data-i="compIn" rows="' + (tab === 'chat' ? 2 : 5) + '" maxlength="' + (tab === 'note' ? 4000 : 2000) + '" placeholder="' + esc(ph) + '">' + esc(C.input) + '</textarea>' +
      '<button type="button" class="tl-btn wide" data-a="compAi"' + (busy || (tab === 'chat' && focusing) ? ' disabled' : '') + ' style="margin-top:8px">' + (busy ? '想一下…' : tab === 'chat' ? (focusing ? '專注中先不聊天' : svg('chat') + '送出') : tab === 'ask' ? svg('scholar') + '請 TA 講解' : svg('write') + '幫我整理') + '</button>' + out;
  }
  function readIn() { var el = document.querySelector('#tlsheet [data-i="compIn"]'); if (el) C.input = el.value; return C.input; }

  // ---------- 監督員 ----------
  var supEl = null;
  function supShow(o) {
    o = o || {};
    var c = cfg(), D = App.supDefault(), l1 = c.supLines[0] || D[0], l2 = c.supLines[1] || D[1], name = c.sup === 'rabbit' ? '白兔時間管理員' : '黑貓監督員';
    supHide();
    supEl = document.createElement('div');
    supEl.className = 'tl-supov an-' + (c.supAnim || 'pop');
    supEl.setAttribute('role', 'alertdialog'); supEl.setAttribute('aria-modal', 'true'); supEl.setAttribute('aria-labelledby', 'tlsupl1');
    supEl.innerHTML = '<div class="tl-supbox"><div class="tl-supart">' + A.sup(c.sup) + '</div><small class="tl-supname">' + name + '</small><b id="tlsupl1">' + esc(l1) + '</b><p>' + esc(l2) + '</p>' +
      (o.away ? '<small class="tl-supaway">剛剛離開了 ' + fmtAway(o.away) + '，計時一直都有在跑。</small>' : o.preview ? '<small class="tl-supaway">這是預覽</small>' : '') +
      '<div class="tl-supbtns"><button type="button" class="tl-btn" data-a="supBack">' + svg('focus') + '返回專注</button><button type="button" class="tl-btn ghost" data-a="supGrace">' + svg('lock') + '暫時解鎖 5 分鐘</button>' +
      '<button type="button" class="tl-btn ghost" data-a="supEnd">' + svg('stop') + '結束專注</button></div><small class="tl-supsos">短信、語音這些聯絡方式永遠不會被擋。</small></div>';
    if (o.preview) supEl.setAttribute('data-preview', '1');
    document.getElementById('tlroot').appendChild(supEl);
    requestAnimationFrame(function () { if (supEl) supEl.classList.add('on'); var b = supEl && supEl.querySelector('[data-a="supBack"]'); if (b) b.focus(); });
    App.sfx('sup'); App.buzz([30, 50, 30]);
    if (c.supVoice && window.speechSynthesis) { try { var u = new SpeechSynthesisUtterance(l1 + '　' + l2); u.lang = 'zh-TW'; u.rate = 0.95; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { /* 這台裝置不能唸 */ } }
    return true;
  }
  function fmtAway(ms) { var s = Math.round(ms / 1000); return s < 60 ? s + ' 秒' : Math.floor(s / 60) + ' 分 ' + (s % 60) + ' 秒'; }
  function supHide() { if (!supEl) return false; var el = supEl; supEl = null; el.classList.remove('on'); setTimeout(function () { el.remove(); }, 260); return true; }
  App.hook('supShow', supShow);
  App.hook('escape', function () { if (supEl) { supHide(); return true; } });

  App.on({
    compSheet: function () { App.openSheet(compSheet); },
    compTap: function () {
      if (!kind()) { App.openSheet(compSheet); return; }
      C.lastTouch = Date.now();
      var s = C.st || 'wait', L = LINES[s] || LINES.wait;
      say(L[Math.floor(Math.random() * L.length)], 5000); App.sfx('love');
    },
    setComp: function (el, k) { TL.update(function (s) { s.cfg.comp = k || ''; }); C.st = ''; C.next = 0; C.bub = ''; if (k === 'png' && !slotImg('base')) App.act('compImg', { getAttribute: function (n) { return n === 'data-k' ? 'base' : null; } }); },
    compImg: function (el, k) {
      App.pickImage(360, function (u) {
        if (!App.lsSet(App.imgKey('comp-' + k), u)) { App.toast('這張圖太大了，換小一點的'); return; }
        TL.update(function (s) { s.cfg.comp = 'png'; s.cfg.compImg = Date.now(); }); App.toast('表情換好了');
      }, true);
    },
    compImgDel: function (el, k) { App.lsSet(App.imgKey('comp-' + k), null); TL.update(function (s) { s.cfg.compImg = Date.now(); }); },
    compCfg: function (el, k, v) { TL.update(function (s) { s.cfg[k] = v; }); C.next = 0; },
    compTog: function (el, k) { TL.update(function (s) { s.cfg[k] = s.cfg[k] === false ? true : !s.cfg[k]; }); C.next = 0; },
    compAiTab: function (el, k) { readIn(); C.aiTab = k; C.out = C.outK === k ? C.out : ''; App.paintSheet(); },
    compAi: function () { runAI(C.aiTab || 'chat', readIn()); },
    compCopy: function () { if (navigator.clipboard && C.out) navigator.clipboard.writeText(C.out).then(function () { App.toast('複製好了'); }, function () { App.toast('這個瀏覽器不讓複製'); }); },
    compSaveNote: function () {
      if (!C.out) return;
      var title = (C.outK === 'ask' ? '問答：' : '筆記：') + String(C.input || '').replace(/\s+/g, ' ').trim().slice(0, 16);
      TL.update(function (s) { s.pages.unshift({ id: TL.uid(), k: TL.dayKey(), t: title || '學習筆記', body: C.out, src: C.outK, at: Date.now() }); s.pages = s.pages.slice(0, 200); });
      App.toast('存進手帳的「學習筆記」了');
    },
    supBack: function () { supHide(); },
    supGrace: function (el) { var pv = supEl && supEl.getAttribute('data-preview'); supHide(); if (pv) return; TL.act('grace', 5); App.toast('暫時解鎖 5 分鐘：這段時間離開不會提醒，也不會攔 App'); },
    supEnd: function () {
      var pv = supEl && supEl.getAttribute('data-preview'); supHide(); if (pv) return;
      var t = st().t; if (t && t.ph === 'focus') { TL.act('stop'); App.S.immOn = false; App.toast('結束了，跑過的時間有記下來'); }
    }
  });
  App.acts.compTap.quiet = true;
  App.enter({ compIn: function () { /* 多行輸入：Enter 換行 */ } });
  App.hook('boot', function () { if (kind() === 'char') loadChars(); });
})();
