/* 聊天室：封一章（WARMTH OS · 一對一聊天，2026-12-23）
   把前面聊過的收成一章、寫一段提要。原文收起來（TA 不再重讀，省用量），提要每一輪都帶著，所以 TA 還記得前面發生過什麼。
   - 進來的地方：長按一則 →「封檔到這裡」、點那條線、＋ 面板的「封一章」、聊天設定的「章節」。
   - 提要可以請 AI 先寫草稿，也可以自己寫。沒有按「封成這一章」之前，什麼都不會存、線也不會動。
   - 每一章可以改、可以不帶給 TA、可以解開（原文又讀得到；寫過的提要會留一份，同一個位置再封拿得回來）。
   後端：yw-chapters.js（/api/conversations/:id/chapters…）。第一次用到才載入，由 chat-tidy.js 呼叫 WarmthChapters.mount。
   玩家的文字一律用 textContent／value／esc 放進畫面。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || window.WarmthChapters) return;
  var AUTO = 3;          // 一次整理要呼叫 AI 幾次以內，打開就直接寫；更多次先問

  function mount(inst, T) {
    var esc = T.esc, flash = T.flash;
    // Drafts belong to this chat instance, scoped to a conversation and chapter.
    var stash = Object.create(null), writes = new Map(), reading = null;
    function X() { return T.X(); }
    function base(conv) { return '/api/conversations/' + encodeURIComponent(conv.id) + '/chapters'; }
    function day(t, year) { var d = new Date(t); return (year ? d.getFullYear() + '/' : '') + (d.getMonth() + 1) + '/' + d.getDate(); }
    function span(a, b) {
      if (!a) return '';
      var now = new Date().getFullYear(), y = new Date(a).getFullYear() !== now || new Date(b || a).getFullYear() !== now, s = day(a, y), e = day(b || a, y && new Date(b || a).getFullYear() !== new Date(a).getFullYear());
      return day(a, true) === day(b || a, true) ? s : s + '–' + e;
    }
    function facts(c) { return [c.n ? c.n + ' 則' : '', span(c.first, c.last)].filter(Boolean).join(' · '); }
    function title(c) { return '第 ' + c.no + ' 章' + (c.title ? ' · ' + c.title : ''); }
    function p(text, cls) { return '<p class="xzc-p' + (cls ? ' ' + cls : '') + '">' + esc(text) + '</p>'; }
    function btn(k, label, cls, more) { return '<button type="button" class="xm-btn' + (cls ? ' ' + cls : '') + '" data-xm="' + k + '"' + (more || '') + '>' + esc(label) + '</button>'; }
    function row() { return '<div class="xm-row">' + [].slice.call(arguments).filter(Boolean).join('') + '</div>'; }
    function tg(k, label, sub, on) { return '<button type="button" class="xm-tg" role="switch" aria-checked="' + !!on + '" data-xm="' + k + '"><span><b>' + esc(label) + '</b><small>' + esc(sub) + '</small></span><i aria-hidden="true"></i></button>'; }
    function memSub(nm, on) { return on ? nm + ' 還想得起來' : '先收著，' + nm + ' 想不起來。解開封檔就回來'; }
    function memTg(nm, on) { return tg('mem', '那段聊天記下的長期記憶', memSub(nm, on), on); }
    function setTg(b, on, sub) { b.setAttribute('aria-checked', String(!!on)); if (sub) b.querySelector('small').textContent = sub; }
    function took(conv, r) { if (r && r.settings) conv.settings = r.settings; T.refresh(); }
    // 開一張抽屜；換人、關掉之後才回來的結果不再畫
    function here(el) {
      var x = X(), conv = T.convOf(el.__who);
      return !!x && x.sheet() === el && inst.state.who === el.__who && conv && conv.id === el.__chapter;
    }
    function open(who, html, label, onClick) {
      var el = X().openSheet('<div class="xzc">' + html + '</div>', label, function (action, button) {
        if (!here(el)) return;
        var saving = writes.get(el.__chapter);
        if (saving) {
          // Only defer navigation. Never replay a switch or a destructive
          // action. The latest destination wins, and dismissal cancels it.
          if (/^(edit|all|new|fill|open|go)$/.test(action)) {
            saving.next = function () { if (here(el)) onClick(action, button); };
          }
          return;
        }
        onClick(action, button);
      });
      el.__who = who;
      el.__chapter = T.convOf(who)?.id;
      return el;
    }
    function commit(conv, button, save) {
      if (writes.has(conv.id)) return;
      var pending = { next: null };
      writes.set(conv.id, pending);
      if (button) {
        button.setAttribute('aria-busy', 'true');
        button.disabled = true;
      }
      pending.done = Promise.resolve().then(save).finally(function () {
        writes.delete(conv.id);
        if (button) {
          button.removeAttribute('aria-busy');
          button.disabled = false;
        }
        if (pending.next) pending.next();
      });
    }
    // 資料寫入後，抽屜可能還在等回覆。這段時間不要讓後續操作被靜默略過。
    function saveSwitch(b, conv, path, field, describe, saved) {
      var el = X().sheet();
      if (writes.has(conv.id) || !el || !here(el) || !el.contains(b)) return;
      var panel = b.closest('.xzc'), hadFocus = document.activeElement === b;
      var actions = panel.querySelectorAll('button[data-xm]:enabled:not([data-xm="close"])');
      var on = b.getAttribute('aria-checked') !== 'true', body = {};
      body[field] = on;
      panel.setAttribute('aria-busy', 'true');
      actions.forEach(function (a) { a.disabled = true; });
      setTg(b, on, '正在儲存…');
      function finish(value) {
        if (!here(el)) return false;
        setTg(b, value, describe(value));
        actions.forEach(function (a) { a.disabled = false; });
        panel.removeAttribute('aria-busy');
        if (hadFocus && document.activeElement === document.body) b.focus({ preventScroll: true });
        return true;
      }
      commit(conv, b, async function () {
        var r;
        try {
          r = await W.api(base(conv) + path, { method: 'PUT', body: body });
        } catch (er) {
          if (finish(!on)) flash('沒有改成：' + er.message);
          return;
        }
        finish(on);
        took(conv, r);
        if (saved && here(el)) saved(r);
      });
    }
    async function load(who, path, then) {
      var conv = T.convOf(who), x = X();
      if (!x || !conv) { flash('這段聊天還沒有接上'); return; }
      var from = x.sheet(), id = conv.id, roomTurn = x.roomTurn?.();
      if (reading) {
        if (!reading.controller.signal.aborted && path && reading.turn === roomTurn && reading.from === from && reading.path === path && reading.id === id) return;
        reading.controller.abort();
      }
      var controller = new AbortController(), room = x.roomSignal?.();
      function cancel() { controller.abort(); }
      room?.addEventListener('abort', cancel, { once: true });
      var token = reading = { turn: roomTurn, id: id, path: path, from: from, controller: controller };
      function current() {
        return reading === token && !controller.signal.aborted && inst.state.who === who &&
          X() === x && x.roomTurn?.() === roomTurn && x.sheet() === from && T.convOf(who)?.id === id;
      }
      if (from) {
        from.chapterRequest = controller;
        from.setAttribute('aria-busy', 'true');
      }
      try {
        var pending = writes.get(id);
        if (pending) await pending.done;
        if (!current()) return;
        var data = await W.api(base(conv) + path, { signal: controller.signal });
        if (current()) then(data, conv);
      } catch (er) {
        if (current()) flash('沒有打開：' + er.message);
      } finally {
        room?.removeEventListener('abort', cancel);
        if (reading === token) reading = null;
        if (from && from.chapterRequest === controller) {
          delete from.chapterRequest;
          from.removeAttribute('aria-busy');
        }
      }
    }
    function warn(list) {
      if (!list || !list.length) return '';
      return '會先解開' + list.map(function (c) { return title(c); }).join('、') + '。寫過的提要會留一份，在同一個位置再封就拿得回來。';
    }

    // ---------- 長按一則 →「封檔到這裡」：封成一章，還是只封檔 ----------
    function choose(who, sid) {
      load(who, '/plan?to=' + encodeURIComponent(sid), function (r, conv) {
        if (r.same) { card(who, r.same, sid); return; }
        var nm = T.nameOf(who), how = 'chap', mem = r.mem;
        var el = open(who, '<div class="xm-peek"><b>封到這裡</b>' +
          p((r.no > 1 ? '第 ' + (r.no - 1) + ' 章之後到這一則' : '這一則和它以上') + (r.n ? '，一共 ' + r.n + ' 則' : '') + '，' + nm + ' 之後不會再讀到原文，比較省用量。聊天畫面照樣看得到、搜得到，隨時可以解開。') + '</div>' +
          '<div class="xzc-opts" role="radiogroup" aria-label="怎麼封">' +
            '<button type="button" class="xzc-opt" role="radio" aria-checked="true" data-xm="how" data-v="chap" data-first><b>封成一章</b><span>留一段提要，' + esc(nm) + ' 每一輪都帶著，記得前面發生過什麼。' + (r.ai ? 'AI 先寫草稿，你看過再封' : '還沒接上 AI 模型，提要要自己寫') + '</span></button>' +
            '<button type="button" class="xzc-opt" role="radio" aria-checked="false" data-xm="how" data-v="seal"><b>只封檔</b><span>不留提要，適合換個話題重新開始</span></button></div>' +
          memTg(nm, mem) + (r.undo.length ? p(warn(r.undo), 'xzc-note') : '') +
          row(btn('close', '取消'), btn('ok', '下一步', 'p')), '封到這裡', function (k, b) {
            if (k === 'how') { how = b.getAttribute('data-v'); el.querySelectorAll('.xzc-opt').forEach(function (o) { o.setAttribute('aria-checked', String(o === b)); }); el.querySelector('[data-xm="ok"]').textContent = how === 'chap' ? '下一步' : '封檔'; return; }
            if (k === 'mem') { mem = !mem; setTg(b, mem, memSub(nm, mem)); return; }
            if (k !== 'ok') return;
            if (how === 'chap') { write(who, conv, r, { mem: mem }); return; }
            commit(conv, b, function () {
              return W.api('/api/messages/' + encodeURIComponent(sid) + '/seal', { body: { mem: mem } }).then(function (s) {
                took(conv, s);
                if (!here(el)) return;
                X().closeSheet();
                flash('已封檔' + (s && s.count ? '：以上 ' + s.count + ' 則' : '') + '，' + nm + ' 不再讀取');
                if (s && s.message && s.message.id) T.jump(who, s.message.id, true);
              }, function (er) { if (here(el)) flash('沒有封成功：' + er.message); });
            });
          });
      });
    }

    // ---------- 寫提要：新的一章（plan）或改舊的一章（o.chapter） ----------
    function write(who, conv, plan, o) {
      var nm = T.nameOf(who), c = o.chapter || null, key = JSON.stringify([conv.id, who, c ? 'edit' : 'seal', c ? c.id : plan.to]), MAX = plan.max || { title: 24, summary: 600 }, no = c ? c.no : plan.no;
      var kept = stash[key], d = kept || { title: c ? c.title : '', summary: c ? c.summary : '', ai: c ? c.ai : 0, said: c && c.ai === 1 ? c.summary : null };
      var can = plan.ai && plan.use > 0 && !(c && c.carried), run = null, old = null, next = null, saving = false;
      var lost = [plan.held ? plan.held + ' 則標了「不要記」或看起來有密碼，不會交給 AI' : '', plan.over ? '太長了，最早的 ' + plan.over + ' 則不會整理到' : ''].filter(Boolean).join('；');
      var el = open(who, '<div class="xm-peek"><b>' + esc(c ? '改第 ' + no + ' 章' : '第 ' + no + ' 章') + '</b>' + p(facts(c || plan)) + '</div>' +
        '<label class="xm-fld"><span>章名</span><input data-in="t" maxlength="' + MAX.title + '" placeholder="可以不填" autocomplete="off"></label>' +
        '<div class="xzc-lb"><label for="xzc-s">提要</label><em class="xzc-ai" hidden>AI 整理</em><small class="xzc-n"></small></div>' +
        '<textarea id="xzc-s" class="xm-ta xzc-ta" data-in="s" rows="7" maxlength="' + MAX.summary + '"></textarea>' +
        '<div class="xzc-run" role="status" hidden><span></span><button type="button" data-xm="stop">停下來自己寫</button></div>' +
        '<p class="xzc-p xzc-bad" role="alert" hidden></p><p class="xzc-p xzc-note xzc-say" hidden></p>' +
        (lost ? p(lost + '。', 'xzc-note') : '') + (!c && plan.undo.length ? p(warn(plan.undo), 'xzc-note') : '') +
        (can || !c && plan.prev ? '<div class="xzc-more">' + (can ? '<button type="button" data-xm="ai"></button>' : '') + '<button type="button" data-xm="swap" hidden></button></div>' : '') +
        row(btn('close', '取消'), btn('ok', c ? '存起來' : '封成這一章', 'p')), c ? '改章節' : '封一章', act);
      var q = function (s) { return el.querySelector(s); }, t = q('[data-in="t"]'), s = q('[data-in="s"]'), bad = q('.xzc-bad'), say = q('.xzc-say');
      s.placeholder = '這段時間發生了什麼、說好了什麼、現在是什麼狀況。' + nm + ' 每一輪都會看到這一段。';
      t.value = d.title; s.value = d.summary;
      if (!c && plan.prev && !kept) old = { title: plan.prev.title, summary: plan.prev.summary, ai: plan.prev.ai, said: plan.prev.ai === 1 ? plan.prev.summary : null, name: '用上次寫過的提要' };
      function now() { return { title: t.value, summary: s.value, ai: d.ai, said: d.said }; }
      function paint() {
        var n = Array.from(s.value).length, by = !!d.ai && !!s.value.trim();
        q('.xzc-n').textContent = n + '／' + MAX.summary;
        q('.xzc-ai').hidden = !by; q('.xzc-ai').textContent = d.said !== null && s.value !== d.said || d.ai === 2 ? 'AI 整理，你改過' : 'AI 整理';
        t.readOnly = s.readOnly = !!run || saving; el.classList.toggle('xzc-busy', !!run);
        q('.xzc-run').hidden = !run;
        if (run) q('.xzc-run span').textContent = run.parts > 1 ? '正在整理，第 ' + (run.part + 1) + '／' + run.parts + ' 段' : '正在整理這 ' + plan.use + ' 則';
        var a = q('[data-xm="ai"]'), w = q('[data-xm="swap"]');
        if (a) { a.disabled = saving; a.hidden = !!run; a.textContent = next ? '從第 ' + (next.part + 1) + ' 段接著整理' : (s.value.trim() ? '請 AI 重新整理' : '請 AI 整理') + (plan.parts > 1 ? '（要問 ' + plan.parts + ' 次）' : ''); }
        if (w) { w.disabled = saving; w.hidden = !!run || !old; if (old) w.textContent = old.name; }
        q('[data-xm="ok"]').disabled = !!run || saving;
      }
      function keep() { if (s.value.trim() || t.value.trim()) stash[key] = now(); else delete stash[key]; }
      function err(text) { bad.textContent = text || ''; bad.hidden = !text; if (text && bad.scrollIntoView) bad.scrollIntoView({ block: 'nearest' }); }
      function tell(text) { say.textContent = text || ''; say.hidden = !text; }
      s.addEventListener('input', function () { err(''); next = null; keep(); paint(); });
      t.addEventListener('input', keep);
      // 一段一段整理；停下來、斷線都留著已經寫好的部分，可以從那一段接著來
      function ask() {
        var from = next, ab = new AbortController(), mine = run = { part: from ? from.part : 0, parts: plan.parts, ab: ab };
        if (!from && s.value.trim()) old = Object.assign(now(), { name: '換回剛剛的' });
        el.searchRequest = ab; err(''); tell(''); paint();
        function step(part, carry, stamp) {
          if (run !== mine) return;
          mine.part = part; paint();
          W.api(base(conv) + '/draft', { body: { to: c ? c.end : plan.to, part: part, carry: carry, stamp: stamp }, signal: ab.signal }).then(function (r) {
            if (run !== mine || !here(el)) return;
            mine.parts = r.parts; d.ai = 1; d.said = r.summary; t.value = r.title || t.value; s.value = r.summary; keep();
            if (r.part + 1 < r.parts) { next = { part: r.part + 1, carry: { title: r.title, summary: r.summary }, stamp: r.stamp }; step(next.part, next.carry, next.stamp); return; }
            run = null; next = null; if (r.touchy) tell('裡面提到健康、住址這類比較私人的事，看一下要不要留。'); paint();
          }, function (er) {
            if (run !== mine) return; run = null;
            if (!here(el)) return;
            var code = er && er.data && er.data.code; if (code === 'CHAPTER_STALE') next = null;
            err(er && er.name === 'AbortError' ? '' : (next ? '第 ' + (next.part + 1) + ' 段沒有整理成功：' : '沒有整理成功：') + er.message); paint();
          });
        }
        if (from) step(from.part, from.carry, from.stamp); else step(0);
      }
      function act(k) {
        if (k === 'ai') { ask(); return; }
        if (k === 'stop') { if (run) { var r = run; run = null; r.ab.abort(); if (next) tell('只整理到第 ' + next.part + ' 段，後面的可以自己補，或接著整理。'); paint(); s.focus(); } return; }
        if (k === 'swap' && old) { var b = now(); d.ai = old.ai; d.said = old.said; t.value = old.title; s.value = old.summary; old = b.summary.trim() ? Object.assign(b, { name: '換回剛剛的' }) : null; next = null; err(''); tell(''); keep(); paint(); return; }
        if (k !== 'ok' || run || saving) return;
        if (!s.value.trim()) { err('提要還是空的。' + (can ? '自己寫，或請 AI 整理。' : '寫一兩句就好。')); s.focus(); return; }
        saving = true; err(''); paint();
        var ai = !d.ai ? 0 : d.ai === 2 || d.said !== null && s.value !== d.said ? 2 : 1, body = { title: t.value, summary: s.value, ai: ai };
        if (c) body.rev = c.rev; else { body.to = plan.to; body.mem = o.mem; }
        commit(conv, q('[data-xm="ok"]'), function () {
          return W.api(base(conv) + (c ? '/' + encodeURIComponent(c.id) : ''), { method: c ? 'PUT' : 'POST', body: body }).then(function (r) {
            delete stash[key]; took(conv, r);
            if (!here(el)) return;
            var m = (r.chapters || []).filter(function (x) { return x.id === r.id; })[0];
            if (c) { flash('改好了'); card(who, r.id, '', r); return; }
            X().closeSheet(); flash('封好第 ' + (m ? m.no : no) + ' 章' + (m && m.n ? '：' + m.n + ' 則' : '') + '，' + nm + ' 會帶著提要');
            T.jump(who, m ? m.line : r.message && r.message.id, true);
          }, function (er) { saving = false; if (here(el)) { err('沒有存成功：' + er.message); paint(); } });
        });
      }
      if (kept) tell('接著上次寫到一半的。');
      paint();
      if (!s.value.trim() && can && !old && plan.parts <= AUTO) ask();
      else if (!s.value.trim() && !plan.ai) tell('還沒接上 AI 模型，先自己寫一段。寫一兩句也可以。');
      else if (!s.value.trim() && !plan.use) tell('這一段沒有可以交給 AI 整理的文字，自己寫一兩句就好。');
      return el;
    }

    // ---------- 一章的內容 ----------
    function why(c, nm) {
      if (c.hold === 'forgot') return '你要 ' + nm + ' 忘記的事可能寫在這裡，所以先收著、沒有帶。看過、改好再打開。';
      if (c.hold === 'wiped') return '清空記憶的時候一起收著了，現在沒有帶。要用的話看過再打開。';
      if (!c.give) return '';
      if (c.how === 'brief') return '章節多了，這一章每一輪只帶開頭一小段。';
      if (c.how === 'none') return '章節太多，這一章目前帶不下。可以把前面幾章的提要改短一點。';
      return '';
    }
    function card(who, id, sid, have) {
      function show(r, conv) {
        var c = r.chapters.filter(function (x) { return x.id === id; })[0], nm = T.nameOf(who);
        if (!c) { list(who, r); return; }
        var sub = function (on) { return on ? '每一輪都看得到' : nm + ' 不知道這一章發生過什麼'; }, tip = function () { var t = why(c, nm), e = el.querySelector('.xzc-tip'); e.textContent = t; e.hidden = !t; };
        var el = open(who, '<div class="xm-peek"><b class="xzc-t">' + esc(title(c)) + '</b><p class="xzc-p">' + esc(facts(c)) + (c.carried ? '<br>從原本那條對話帶過來的，原文在那邊' : '') + '</p></div>' +
          '<div class="xzc-tx">' + (c.ai ? '<em class="xzc-ai">' + (c.ai === 2 ? 'AI 整理，你改過' : 'AI 整理') + '</em>' : '') + '<div></div></div>' +
          (c.changed ? p('這段聊天後來有改過或刪過，看一下提要還對不對。', 'xzc-note') : '') + '<p class="xzc-p xzc-note xzc-tip" hidden></p>' +
          tg('give', nm + ' 帶著這份提要', sub(c.give), c.give) +
          row(btn('edit', '改提要', '', ' data-first'), c.go ? btn('go', '看原文') : '') +
          row(btn('all', '所有章節'), c.last_one ? btn('un', '解開這一章') : sid ? btn('to', '線退回這裡') : c.carried || c.no ? btn('del', '刪掉這一章', 'bad') : ''), '章節', function (k, b) {
            if (k === 'all') { list(who); return; }
            if (k === 'go') { X().closeSheet(); T.jump(who, c.go); return; }
            if (k === 'edit') {
              if (c.carried || !c.end) { write(who, conv, { ai: false, use: 0, held: 0, over: 0, parts: 0, undo: [], max: r.max }, { chapter: c }); return; }
              load(who, '/plan?to=' + encodeURIComponent(c.end), function (pl) { write(who, conv, pl.same === c.id ? pl : Object.assign(pl, { ai: false }), { chapter: c }); });
              return;
            }
            if (k === 'give') {
              saveSwitch(b, conv, '/' + encodeURIComponent(c.id), 'give', sub, function (n) {
                Object.assign(c, n.chapters.find(function (x) { return x.id === c.id; }));
                r = n; tip();
              });
              return;
            }
            if (k === 'un') { undo(who, conv, c, nm); return; }
            if (k === 'to') {
              X().confirmSheet('線退回第 ' + c.no + ' 章？', '後面的章節會解開，' + nm + ' 又讀得到這一章之後的對話。寫過的提要會留一份，同一個位置再封就拿得回來。', '退回這裡', false, function () {
                W.api('/api/messages/' + encodeURIComponent(sid) + '/seal', { body: {} }).then(function (s) { took(conv, s); flash('線退回第 ' + c.no + ' 章了'); if (s && s.message && s.message.id) T.jump(who, s.message.id, true); }, function (er) { flash('沒有成功：' + er.message); });
              });
              return;
            }
            if (k === 'del') X().confirmSheet('刪掉第 ' + c.no + ' 章？', '提要會刪掉，不能復原。' + (c.carried ? '原本那條對話裡的不受影響。' : '那段對話還是收著，' + nm + ' 讀不到原文，也不知道那段發生過什麼。只是不想帶的話，關掉上面的開關就好。'), '刪掉', true, function () {
              W.api(base(conv) + '/' + encodeURIComponent(c.id), { method: 'DELETE' }).then(function (n) { took(conv, n); flash('刪掉了'); list(who, n); }, function (er) { flash('沒有刪成：' + er.message); });
            });
          });
        el.querySelector('.xzc-tx div').textContent = c.summary; tip();
      }
      var cv = T.convOf(who);
      if (have && cv) show(have, cv); else load(who, '', show);
    }
    function undo(who, conv, c, nm) {
      X().confirmSheet(c ? '解開第 ' + c.no + ' 章？' : '解除封檔？', c ? nm + ' 又讀得到這一章的原文，提要就不再帶了。寫過的提要會留一份，在同一個位置再封就拿得回來。' : nm + ' 又讀得到這條線以上的對話。', c ? '解開' : '解除', false, function () { T.unseal(who); });
    }

    // ---------- 所有章節 ----------
    function list(who, have) {
      function show(r, conv) {
        var nm = T.nameOf(who), all = r.chapters, end = all.length ? all[all.length - 1].no : 0;
        var state = function (c) { return c.how === 'full' ? '帶著' : c.how === 'brief' ? '只帶開頭' : c.how === 'none' ? '帶不下' : c.hold ? '先收著' : '沒帶'; };
        var el = open(who, '<div class="xm-peek"><b>章節</b>' + p(all.length ? nm + ' 不再重讀這些對話的原文，但每一輪都帶著提要。' : r.sealed ? '現在只有封檔，沒有提要：線以上的對話，' + nm + ' 讀不到也不知道發生過什麼。' : '聊得很長的時候，把前面收成一章：' + nm + ' 不再重讀原文，改成每一輪帶著一段提要，比較省用量，也不會忘了前面發生過什麼。') + '</div>' +
          (all.length ? '<div class="xzc-list">' + all.map(function (c) {
            return '<button type="button" class="xzc-ch' + (c.how === 'off' || c.how === 'none' ? ' xzc-off' : '') + '" data-xm="open" data-id="' + esc(c.id) + '"><span class="xzc-hd"><b>' + esc(title(c)) + '</b><i>' + state(c) + '</i></span><span class="xzc-s">' + esc(c.summary) + '</span><small>' + esc([facts(c), c.ai ? 'AI 整理' : '', c.changed ? '聊天後來改過' : ''].filter(Boolean).join(' · ')) + '</small></button>';
          }).join('') + '</div>' : '') +
          (r.loose ? '<div class="xzc-loose">' + p((end ? '第 ' + end + ' 章之後' : '線以上') + '還有 ' + r.loose + ' 則只封了檔，沒有提要。') + btn('fill', '補一份提要') + '</div>' : '') +
          (r.sealed ? memTg(nm, r.mem) : '') +
          row(btn('close', '關閉', '', ' data-first'), btn('new', all.length || r.sealed ? '收成新的一章' : '收成第一章', 'p')), '章節', function (k, b) {
            if (k === 'open') { card(who, b.getAttribute('data-id'), '', r); return; }
            if (k === 'mem') { mem(b, conv, nm); return; }
            if (k === 'new' || k === 'fill') load(who, '/plan?to=' + (k === 'fill' ? 'seal' : 'last'), function (pl) {
              if (pl.same || !pl.n) { flash(k === 'fill' ? '這條線已經有提要了' : '線以下還沒有新的對話，再聊一會兒再收'); return; }
              write(who, conv, pl, { mem: pl.mem });
            });
          });
        return el;
      }
      var cv = T.convOf(who);
      if (have && cv) show(have, cv); else load(who, '', show);
    }
    function mem(b, conv, nm) {
      saveSwitch(b, conv, '/memory', 'on', function (on) { return memSub(nm, on); });
    }

    // ---------- 只封檔的那條線 ----------
    function plain(who, m) {
      load(who, '', function (r, conv) {
        if (!r.sealed) { flash('這條線已經解除了'); if (inst.__loadThread) inst.__loadThread(who); return; }
        var nm = T.nameOf(who), n = (m && m.seal && m.seal.n) || r.loose, by = m && m.seal && m.seal.by ? new Date(m.seal.by) : null, end = r.chapters.length;
        open(who, '<div class="xm-peek"><b>封檔線</b>' + p((end ? '第 ' + end + ' 章之後到這條線' : '這條線以上') + (n ? '的 ' + n + ' 則' : '的') + '對話，' + nm + ' 不再讀取。你照樣看得到、搜得到。') +
          (by ? '<p class="xzc-p xzc-dim">' + esc(by.getFullYear() + '/' + (by.getMonth() + 1) + '/' + by.getDate()) + ' 封的。想把線移到別的地方，長按那一則。</p>' : '') + '</div>' +
          memTg(nm, r.mem) +
          (r.loose ? '<div class="xzc-loose">' + p('沒有提要，' + nm + ' 不知道這一段發生過什麼。') + btn('fill', '補一份提要') + '</div>' : '') +
          row(btn('close', '留著', '', ' data-first'), btn('un', '解除封檔', 'p')), '封檔線', function (k, b) {
            if (k === 'mem') { mem(b, conv, nm); return; }
            if (k === 'fill') { load(who, '/plan?to=seal', function (pl) { write(who, conv, pl, { mem: pl.mem }); }); return; }
            if (k === 'un') { X().closeSheet(); T.unseal(who); }
          });
      });
    }

    return { choose: choose, list: function (who) { list(who); }, card: function (who, id) { card(who, id); }, plain: plain };
  }
  window.WarmthChapters = { v: 1, mount: mount };
})();
