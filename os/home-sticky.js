/* WARMTH OS 主畫面：TA 留的便利貼（os/home-sticky.js，在 adapters.js 之後載入；主畫面與設定頁都會載）
   誰來寫：預設「跟著戀人」——情侶空間裡綁定的那一位（GET /api/couple 的第一位）；也可以自己指定任何一位角色，或關掉。
   寫什麼：每天一張。有設定 AI 就照 TA 的人設寫一兩行；沒有 AI／太久沒回就用不帶人設的通用句（照時段挑）。
   放哪裡：貼在主畫面上，可以拖到喜歡的位置；點一下打開——回 TA、再寫一張、換人寫、先收起來。
   收著的便利貼（12/13）：TA 寫過的每一張都留著（最多 240 張），打開便利貼 →「以前的便利貼」，照月份看。
   資料只存在這台裝置：localStorage「warmth.sticky.v1」= { who: 'auto'|角色 id|'off', note: { cid, name, text, day, n }, pos: { x, y }, hideDay, hist: [{ cid, name, text, day, at }] }
   對外：window.WarmthSticky.choose()（設定頁的「桌面便利貼」也用這個選人） */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || typeof W.adapt !== 'function') return;
  var KEY = 'warmth.sticky.v1', MAX_DAY = 4;   // 一天最多寫幾張（含自動那張）
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // One write commits the note and its history. Keep an unsaved copy in
  // this document only, until storage resumes or another writer takes over.
  var unsaved = null;
  function raw() {
    try { return localStorage.getItem(KEY); } catch (e) { return undefined; }
  }
  function read() {
    if (W.isCurrentProfile?.() === false) { unsaved = null; return {}; }
    var saved = raw();
    if (saved === undefined) return { who:'off' };
    if (unsaved && unsaved.before !== saved) unsaved = null;
    try {
      if (!unsaved && saved === null) return {};
      var value = JSON.parse(unsaved?.body || saved);
      return value && typeof value === 'object' && !Array.isArray(value) ? value : { who:'off' };
    } catch (e) { return { who:'off' }; }
  }
  function retrySave() {
    if (!unsaved || W.isCurrentProfile?.() === false) return;
    var saved = raw();
    if (saved === undefined) return;
    if (saved !== unsaved.before) { unsaved = null; return; }
    try {
      localStorage.setItem(KEY, unsaved.body);
      unsaved = null;
    } catch (e) { /* A later foreground visit can try again. */ }
  }
  function write(p) {
    if (W.isCurrentProfile?.() === false) return;
    var before = raw();
    if (before === undefined) return;
    var v = Object.assign(read(), p), body = JSON.stringify(v);
    try { localStorage.setItem(KEY, body); unsaved = null; }
    catch (e) {
      if (!unsaved && W.toast) {
        var msg = '便利貼暫時只保留在這個畫面，請檢查儲存空間';
        W.toast(W.instance?.()?.homeText?.(msg) || msg);
      }
      unsaved = { before: before, body: body };
    }
    return v;
  }
  var HMAX = 240;
  function keep(n) {
    var h = history();
    h.unshift({cid:n.cid, name:n.name, text:n.text, day:n.day, at:Date.now()});
    write({ note:n, hideDay:'', hist:h.slice(0,HMAX) });
  }
  function history() {
    var S = read(), h = (Array.isArray(S.hist) ? S.hist : []).filter(function (x) { return x && x.text; });
    if (!h.length && S.note && S.note.text) h = [{ cid: S.note.cid, name: S.note.name, text: S.note.text, day: S.note.day, at: Date.now() }];
    return h;
  }
  function monthOf(x) { var d = new Date(+x.at || Date.now()); return d.getFullYear() + '-' + (d.getMonth() < 9 ? '0' : '') + (d.getMonth() + 1); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function slot() { var h = new Date().getHours(); return h < 5 ? 'night' : h < 11 ? 'morning' : h < 14 ? 'noon' : h < 18 ? 'afternoon' : h < 23 ? 'evening' : 'night'; }
  var SLOT_ZH = { morning: '早上', noon: '中午', afternoon: '下午', evening: '晚上', night: '深夜' };
  var FALL = {
    morning: ['早安。\n記得吃早餐。', '今天也慢慢來，不用急。', '出門前看一下天氣。'],
    noon: ['午餐吃了嗎？\n不要又隨便吃。', '中午了，起來走一走。'],
    afternoon: ['喝口水，休息一下。', '下午也加油，我在。'],
    evening: ['今天辛苦了。\n晚點跟我說說。', '回到家記得跟我說一聲。'],
    night: ['很晚了，早點睡。', '睡不著的話，來找我。']
  };

  // ---------- 誰來寫 ----------
  function people() {
    return Promise.all([W.api('/api/characters?view=labels').catch(function () { return []; }), W.api('/api/couple').catch(function () { return []; })]).then(function (r) {
      var chars = (Array.isArray(r[0]) ? r[0] : []).filter(function (c) { return c && c.id && c.name; });
      var lover = null;
      (Array.isArray(r[1]) ? r[1] : []).some(function (s) { lover = chars.filter(function (c) { return c.id === s.characterId; })[0] || null; return !!lover; });
      return { chars: chars, lover: lover };
    });
  }
  async function label(id) {
    const rows = await W.api('/api/characters?view=labels&onlyId='+encodeURIComponent(id));
    return rows.find(c=>c.id===id && c.name);
  }
  // Automatic lookup should not open the entire contact picker. Only look
  // up an identity already returned by the current profile's space list.
  async function autoWriter(current) {
    const spaces = await W.api('/api/couple');
    if (!Array.isArray(spaces)) throw new Error('讀不到便利貼設定');
    for (const space of spaces) {
      if (!current()) return null;
      if (typeof space?.characterId !== 'string' || !space.characterId) continue;
      const person = await label(space.characterId);
      if (person) return person;
    }
    return null;
  }

  // ---------- 寫一張 ----------
  var aiOn = null;
  function hasAI() {
    if (!aiOn) aiOn = W.api('/api/providers').then(function (p) { return !!(p && p.active && p.active.provider && p.active.provider !== 'mock'); }, function () { return false; });
    return aiOn;
  }
  function persona(ch) {
    var d = (ch && ch.data) || {}, o = {};
    ['persona', 'relation', 'occupation', 'tagline'].forEach(function (f) { if (typeof d[f] === 'string' && d[f]) o[f] = d[f].slice(0, 300); });
    if (d.speech) o.speech = { catchphrases: (d.speech.catchphrases || []).slice(0, 4), notes: String(d.speech.notes || '').slice(0, 160), callUser: String(d.speech.callUser || '').slice(0, 20) };
    return JSON.stringify(o).slice(0, 1400);
  }
  function clean(t) {
    var lines = String(t || '').replace(/\r/g, '').split('\n').map(function (l) { return l.trim().replace(/^["「『“]+|["」』”]+$/g, '').trim(); }).filter(Boolean).slice(0, 3);
    var s = lines.join('\n');
    return s && Array.from(s).length <= 70 ? s : '';
  }
  function compose(ch, prev, force, current) {
    var pool = FALL[slot()], fall = pool[Math.floor(Math.random() * pool.length)];
    if (prev && pool.length > 1) { var alt = pool.filter(function (x) { return x !== prev; }); fall = alt[Math.floor(Math.random() * alt.length)]; }
    var timer, ctrl = new AbortController(), permitted = false;
    var late = new Promise(function (resolve) {
      timer = setTimeout(function () { ctrl.abort(); resolve(permitted ? fall : null); }, 12000);
    });
    var uri = '/api/characters/' + encodeURIComponent(ch.id) + '?view=home-note' + (force ? '&manual=1' : '');
    var job = W.api(uri, {signal:ctrl.signal}).then(async function (full) {
      // A cached older host may ignore the view. Do not send an unverified
      // role to a model, even if the response happens to contain its name.
      if (!full?.homeNote || full.homeNote.automatic !== !force || full.id !== ch.id ||
          full.name !== ch.name || !current() || ctrl.signal.aborted) return null;
      permitted = true;
      if (!await hasAI()) return fall;
      if (!current() || ctrl.signal.aborted) return null;
      try {
        var result = await W.api('/api/ai/design', {signal:ctrl.signal, body: {
          homeNote:full.homeNote, timeoutMs:12000,
          system: '你在扮演聊天 App 裡的角色「' + String(ch.name).slice(0, 40) + '」。照角色設定的性格與說話方式，用繁體中文寫一張貼在對方手機桌面上的便利貼：一到兩行、總共 40 字以內，像隨手寫下的叮嚀、想念或一件小事。只輸出便利貼上的字，不要引號、不要署名、不要旁白或動作描寫，不要寫親密或露骨的內容。',
          prompt: '角色設定：' + persona(full) + '\n現在是' + SLOT_ZH[slot()] + '。' + (prev ? '上一張寫的是「' + String(prev).replace(/\n/g, ' ').slice(0, 60) + '」，這張換一件事寫。' : '') + '寫今天的便利貼。',
          maxTokens: 200, fast: true } });
        return clean(result?.text) || fall;
      } catch (e) {
        if (e.status === 403 || e.status === 409 || e.data?.why === 'note_permission') return null;
        return fall;
      }
    });
    return Promise.race([job, late]).finally(function () { clearTimeout(timer); });
  }

  // ---------- 選人（主畫面、設定頁共用） ----------
  var CSS_ON = false;
  function css() {
    if (CSS_ON) return; CSS_ON = true;
    var s = document.createElement('style');
    s.textContent =
      '.hs-note{position:absolute;z-index:30;width:148px;min-height:128px;padding:26px 14px 12px;box-sizing:border-box;border:0;margin:0;text-align:left;cursor:grab;touch-action:none;-webkit-tap-highlight-color:transparent;' +
      'font:500 15px/1.6 "LXGW WenKai TC","Iansui","Noto Serif TC","Songti TC",serif;color:#4A3F2A;background:linear-gradient(172deg,#FFF6C9 0%,#FCEBA4 100%);border-radius:3px 3px 14px 3px;' +
      'box-shadow:0 14px 26px -14px rgba(60,48,20,.55),0 2px 4px rgba(60,48,20,.12);transform:rotate(-2.4deg);transition:transform .35s cubic-bezier(.22,1,.36,1),opacity .3s;animation:hsIn .6s cubic-bezier(.22,1,.36,1) both}' +
      '.hs-note[hidden]{display:none}.hs-note.drag{cursor:grabbing;transform:rotate(0deg) scale(1.04);transition:none}' +
      '.hs-note:focus-visible{outline:2px solid #6E8FD8;outline-offset:3px}' +
      '.hs-note::before{content:"";position:absolute;left:50%;top:-9px;width:58px;height:20px;margin-left:-29px;background:rgba(255,255,255,.55);box-shadow:0 1px 2px rgba(60,48,20,.14);transform:rotate(1.5deg)}' +
      '.hs-note::after{content:"";position:absolute;right:0;bottom:0;width:16px;height:16px;background:linear-gradient(135deg,rgba(210,180,90,.55) 50%,rgba(255,255,255,0) 50%);border-radius:0 0 14px 0}' +
      '.hs-t{display:block;white-space:pre-line;overflow-wrap:anywhere;text-wrap:pretty;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}' +
      '.hs-by{display:block;margin-top:8px;font-size:12px;text-align:right;color:#8A7648;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.hs-note.busy .hs-t{opacity:.45}' +
      '@keyframes hsIn{from{opacity:0;transform:rotate(-9deg) translateY(-14px)}to{opacity:1;transform:rotate(-2.4deg)}}' +
      '.hs-dim{position:absolute;inset:0;z-index:60;display:flex;align-items:flex-end;justify-content:center;background:rgba(8,12,26,.46);animation:hsFade .25s both}' +
      '.hs-dim.fix{position:fixed}' +
      '@keyframes hsFade{from{opacity:0}to{opacity:1}}@keyframes hsUp{from{transform:translateY(24px);opacity:0}to{transform:none;opacity:1}}' +
      '.hs-sheet{width:100%;max-width:420px;max-height:86%;overflow-y:auto;box-sizing:border-box;margin:0 10px 14px;padding:20px 18px 16px;border-radius:26px;background:#F7F8FB;color:#232B3D;font:400 14px/1.6 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC",sans-serif;box-shadow:0 24px 60px -24px rgba(0,0,0,.6);animation:hsUp .4s cubic-bezier(.22,1,.36,1) both;scrollbar-width:none}' +
      '.hs-sheet h3{margin:0;font:600 17px/1.4 "Noto Serif TC",serif;letter-spacing:.04em}.hs-sheet p{margin:6px 0 0;font-size:12.5px;line-height:1.7;color:#6B768C}' +
      '.hs-big{position:relative;margin:22px auto 6px;width:230px;padding:30px 20px 16px;box-sizing:border-box;font:500 18px/1.7 "LXGW WenKai TC","Iansui","Noto Serif TC",serif;color:#4A3F2A;background:linear-gradient(172deg,#FFF6C9,#FCEBA4);border-radius:3px 3px 18px 3px;box-shadow:0 16px 30px -18px rgba(60,48,20,.6);transform:rotate(-1.2deg);white-space:pre-line;overflow-wrap:anywhere}' +
      '.hs-big::before{content:"";position:absolute;left:50%;top:-10px;width:74px;height:22px;margin-left:-37px;background:rgba(255,255,255,.7);box-shadow:0 1px 2px rgba(60,48,20,.14)}' +
      '.hs-big small{display:block;margin-top:10px;font-size:13px;text-align:right;color:#8A7648}' +
      '.hs-row{display:flex;gap:8px;margin-top:14px}.hs-btn{flex:1;min-height:46px;padding:0 12px;border:0;border-radius:23px;font:inherit;font-size:14px;font-weight:600;color:#232B3D;background:#E6EAF2;cursor:pointer}' +
      '.hs-btn.pri{flex:1.4;color:#fff;background:linear-gradient(120deg,#6E8FD8,#9A86E0)}.hs-btn:disabled{opacity:.5}.hs-btn.txt{background:none;color:#5B6B8C;font-weight:500}' +
      '.hs-list{display:flex;flex-direction:column;gap:6px;margin-top:14px}' +
      '.hs-opt{display:flex;align-items:center;gap:12px;min-height:52px;padding:6px 14px;border:0;border-radius:16px;font:inherit;text-align:left;color:#232B3D;background:#fff;box-shadow:inset 0 0 0 1px rgba(40,60,90,.08);cursor:pointer}' +
      '.hs-opt[aria-checked="true"]{box-shadow:inset 0 0 0 1.5px #6E8FD8;background:#EEF3FF}' +
      '.hs-opt b{display:block;font-size:14.5px;font-weight:600}.hs-opt small{display:block;font-size:12px;color:#6B768C}.hs-opt span{flex:1;min-width:0}' +
      '.hs-opt i{flex:none;width:20px;height:20px;border-radius:10px;box-shadow:inset 0 0 0 1.5px #B8C2D6}.hs-opt[aria-checked="true"] i{background:#6E8FD8;box-shadow:inset 0 0 0 5px #EEF3FF,0 0 0 1.5px #6E8FD8}' +
      '.hs-mos{display:flex;gap:6px;margin:14px -4px 0;padding:0 4px;overflow-x:auto;scrollbar-width:none}.hs-mos::-webkit-scrollbar{display:none}' +
      '.hs-mo{flex:none;min-height:36px;padding:0 13px;border:0;border-radius:18px;font:inherit;font-size:13px;font-weight:600;color:#5B6B8C;background:#E6EAF2;cursor:pointer;position:relative}.hs-mo::after{content:"";position:absolute;inset:-4px 0}' +
      '.hs-mo[aria-selected="true"]{color:#fff;background:#6E8FD8}.hs-mo small{margin-left:5px;font-size:11px;font-weight:500;opacity:.78}' +
      '.hs-mh{margin:18px 2px 0;font:600 13px/1.4 "Noto Serif TC",serif;letter-spacing:.06em;color:#6B768C}.hs-mh small{margin-left:6px;font:400 11.5px/1 -apple-system,"PingFang TC",sans-serif;letter-spacing:0;color:#9AA5BA}' +
      '.hs-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px 12px;margin-top:12px;padding:2px 3px 4px}' +
      '.hs-slip{position:relative;min-height:92px;padding:16px 12px 10px;box-sizing:border-box;font:500 14px/1.6 "LXGW WenKai TC","Iansui","Noto Serif TC","Songti TC",serif;color:#4A3F2A;background:linear-gradient(172deg,#FFF6C9,#FCEBA4);border-radius:3px 3px 12px 3px;box-shadow:0 10px 18px -12px rgba(60,48,20,.5),0 1px 3px rgba(60,48,20,.1);white-space:pre-line;overflow-wrap:anywhere}' +
      '.hs-slip:nth-child(odd){transform:rotate(-1.1deg)}.hs-slip:nth-child(even){transform:rotate(.9deg)}.hs-slip:nth-child(3n){background:linear-gradient(172deg,#FFEFD2,#FBDDAE)}' +
      '.hs-slip small{display:block;margin-top:8px;font-size:11.5px;text-align:right;color:#8A7648;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '@media (prefers-reduced-motion:reduce){.hs-note,.hs-dim,.hs-sheet{animation:none;transition:none}}';
    document.head.appendChild(s);
  }
  function overlay(html, fixed) {
    css();
    var host = (!fixed && W.root && W.root()) || document.body, dim = document.createElement('div');
    dim.className = 'hs-dim' + (host === document.body ? ' fix' : '');
    dim.innerHTML = '<div class="hs-sheet" role="dialog" aria-modal="true">' + html + '</div>';
    dim.addEventListener('click', function (e) { if (e.target === dim) dim.remove(); });
    dim.addEventListener('keydown', function (e) { if (e.key === 'Escape') dim.remove(); });
    host.appendChild(dim);
    var f = dim.querySelector('button'); if (f) f.focus();
    return dim;
  }
  function choose(done) {
    if (!W.live) { if (W.toast) W.toast('要在 WARMTH OS 裡才能設定便利貼'); return; }
    people().then(function (P) {
      var cur = read().who || 'auto';
      if (cur !== 'auto' && cur !== 'off' && !P.chars.some(function (c) { return c.id === cur; })) cur = 'auto';
      function opt(v, name, sub) { return '<button type="button" class="hs-opt" role="radio" aria-checked="' + (cur === v) + '" data-v="' + esc(v) + '"><span><b>' + esc(name) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span><i aria-hidden="true"></i></button>'; }
      var h = '<h3>誰來留便利貼</h3><p>TA 每天會在你的桌面留一張便利貼。預設是你綁定的戀人；也可以指定任何一位，或關掉。</p><div class="hs-list" role="radiogroup" aria-label="誰來留便利貼">' +
        opt('auto', '跟著戀人', P.lover ? '現在是 ' + P.lover.name : '還沒有綁定戀人：先不會有便利貼') +
        P.chars.map(function (c) { return opt(c.id, c.name, P.lover && P.lover.id === c.id ? '你的戀人' : ''); }).join('') +
        opt('off', '不要便利貼', '') + '</div>' +
        (P.chars.length ? '' : '<p>還沒有角色。先到「角色搜尋」認識一位，或自己建立一位。</p>') +
        '<div class="hs-row"><button type="button" class="hs-btn" data-a="x">好了</button></div>';
      var dim = overlay(h, true);
      dim.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-v],[data-a]'); if (!b) return;
        if (b.getAttribute('data-a') === 'x') { dim.remove(); return; }
        cur = b.getAttribute('data-v');
        write({ who: cur, hideDay: '' });
        Array.prototype.forEach.call(dim.querySelectorAll('.hs-opt'), function (o) { o.setAttribute('aria-checked', String(o === b)); });
        if (typeof done === 'function') done(cur, P);
      });
    });
  }
  function whoLabel() {
    var who = read().who || 'auto';
    return who === 'off' ? '已關閉' : who === 'auto' ? '跟著戀人' : '指定的角色';
  }
  // ---------- 以前的便利貼：照月份看 ----------
  function openHistory() {
    var all = history(), month = '';
    var ms = [], cnt = {};
    all.forEach(function (x) { var k = monthOf(x); if (!cnt[k]) { cnt[k] = 0; ms.push(k); } cnt[k]++; });
    ms.sort().reverse();
    function label(k) { return k.slice(0, 4) + ' 年 ' + (+k.slice(5)) + ' 月'; }
    function slip(x) { var d = new Date(+x.at || Date.now()); return '<div class="hs-slip">' + esc(x.text) + '<small>— ' + esc(x.name || 'TA') + ' · ' + (d.getMonth() + 1) + '/' + d.getDate() + '</small></div>'; }
    function body() {
      var show = month ? [month] : ms;
      return '<h3>以前的便利貼</h3><p>TA 留過的每一張都收在這裡，一共 ' + all.length + ' 張。只存在這台裝置。</p>' +
        (ms.length > 1 ? '<div class="hs-mos" role="tablist" aria-label="按月份看"><button type="button" class="hs-mo" role="tab" data-mo="" aria-selected="' + (!month) + '">全部<small>' + all.length + '</small></button>' +
          ms.map(function (k) { return '<button type="button" class="hs-mo" role="tab" data-mo="' + k + '" aria-selected="' + (month === k) + '">' + (+k.slice(5)) + ' 月<small>' + cnt[k] + '</small></button>'; }).join('') + '</div>' : '') +
        (all.length ? show.map(function (k) { return '<div class="hs-mh">' + label(k) + '<small>' + cnt[k] + ' 張</small></div><div class="hs-grid">' + all.filter(function (x) { return monthOf(x) === k; }).map(slip).join('') + '</div>'; }).join('')
          : '<p>還沒有收到便利貼。</p>') +
        '<div class="hs-row"><button type="button" class="hs-btn" data-a="x">好了</button></div>';
    }
    var dim = overlay(body(), false), sheet = dim.querySelector('.hs-sheet');
    dim.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-mo],[data-a]'); if (!b) return;
      if (b.getAttribute('data-a') === 'x') { dim.remove(); return; }
      month = b.getAttribute('data-mo') || '';
      sheet.innerHTML = body(); sheet.scrollTop = 0;
    });
  }
  window.WarmthSticky = { choose: choose, read: read, label: whoLabel, history: history, openHistory: openHistory };

  // ---------- 主畫面 ----------
  W.adapt('Home', function (inst) {
    var root = W.root();
    if (!root || !inst || root.__hs || !W.live) return;
    root.__hs = true;
    css();
    var note = document.createElement('button');
    note.type = 'button'; note.className = 'hs-note'; note.hidden = true;
    root.appendChild(note);
    var writer = null, busy = false, moved = false;

    function place() {
      var p = read().pos, x = p && isFinite(p.x) ? p.x : 214, y = p && isFinite(p.y) ? p.y : 362;
      note.style.left = Math.max(4, Math.min(390 - 152, x)) + 'px'; note.style.top = Math.max(60, Math.min(844 - 250, y)) + 'px';
    }
    function draw() {
      var S = read(), n = S.note;
      var show = !!(writer && n && n.cid === writer.id && S.hideDay !== today());
      if (show) {
        note.innerHTML = '<span class="hs-t">' + esc(n.text) + '</span><span class="hs-by">— ' + esc(writer.name) + '</span>';
        note.setAttribute('aria-label', writer.name + ' 留的便利貼：' + String(n.text).replace(/\n/g, ' ') + '。點一下打開');
        place();
      }
      if (!show) {
        cancel();
        note.textContent = '';
        note.removeAttribute('aria-label');
      }
      note.__show = show; sync();
    }
    // 打開電話、App、資料夾或來電時不要浮在上面
    function sync() { var st = inst.state || {}, hide = !note.__show || !!(st.phone || st.fo != null || st.call); if (note.hidden !== hide) note.hidden = hide; }
    if (typeof inst.watchHomeOverlays === 'function') inst.watchHomeOverlays(sync);
    else setInterval(sync, 300); // An older cached Home can load a newer adapter.

    function fresh(force) {
      if (!writer || busy || !foreground()) return Promise.resolve();
      var S = read(), n = S.note, same = n && n.cid === writer.id && n.day === today();
      if (same && !force) { draw(); return Promise.resolve(); }
      if (force && same && (n.n || 1) >= MAX_DAY) { if (W.toast) W.toast(writer.name + ' 今天寫了好幾張了，明天再來看'); return Promise.resolve(); }
      busy = true; note.classList.add('busy');
      var w = writer, day = today(), previous = JSON.stringify(n);
      var sameChoice = () => {
        if (retired || writer !== w || W.isCurrentProfile?.() === false || day !== today()) return false;
        var now = read();
        return now.who === S.who && JSON.stringify(now.note) === previous;
      };
      return compose(w, same ? n.text : '', force, () => sameChoice() && foreground()).then(function (text) {
        busy = false; note.classList.remove('busy');
        if (!sameChoice() || !text) { draw(); return; }
        var nn = { cid: w.id, name: w.name, text: text, day: today(), n: same ? (n.n || 1) + 1 : 1 };
        keep(nn);
        draw();
      }, function () { busy = false; note.classList.remove('busy'); });
    }
    // Collapse a burst of foreground events. A changed selection always gets
    // a fresh lookup. A hidden desktop never starts a delayed model request.
    var loadSeq = 0, queued = false, retired = false;
    function foreground() {
      return !retired && !document.hidden && W.isCurrentProfile?.() !== false &&
        !document.documentElement.matches('.wos-parked,.wos-covered');
    }
    function load() {
      if (queued || !foreground()) return;
      queued = true;
      Promise.resolve().then(function () {
        queued = false;
        if (!foreground()) return;
        retrySave();
        var seq = ++loadSeq, choice = read().who;
        if (choice === 'off') { writer = null; draw(); return; }
        var named = typeof choice === 'string' && choice && choice !== 'auto';
        const current = () => seq === loadSeq && foreground() && read().who === choice;
        var source = named ? label(choice) : autoWriter(current);
        return source.then(function (next) {
          if (!current()) return;
          // Keep the identity of a writer whose request is already in flight.
          if (!writer || !next || writer.id !== next.id || writer.name !== next.name) {
            writer = next;
            draw();
          }
          if (!writer) { draw(); return; }
          return fresh(false);
        });
      }).catch(function () { /* Keep the previous note on transient read errors. */ });
    }

    // Measure once on pickup. Drag in the 390 × 844 canvas coordinates and
    // commit layout/storage only on release. Losing the gesture rolls back.
    var drag = null, frame = null;
    function track(e) {
      var x = (e.clientX - drag.x) / drag.sc, y = (e.clientY - drag.y) / drag.sc;
      if (!drag.on && Math.abs(x) + Math.abs(y) < 8) return false;
      drag.on = true;
      drag.left = Math.max(4, Math.min(238, drag.l + x));
      drag.top = Math.max(60, Math.min(594, drag.t + y));
      return true;
    }
    function paint() {
      frame = null;
      if (!drag?.on) return;
      note.classList.add('drag');
      note.style.animation = 'none';
      var x = drag.left - drag.l, y = drag.top - drag.t;
      if ('translate' in note.style) note.style.translate = x + 'px ' + y + 'px';
      else note.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) scale(1.04)';
    }
    function finish(commit) {
      if (!drag) return;
      var old = drag;
      drag = null;
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      try { if (note.hasPointerCapture(old.id)) note.releasePointerCapture(old.id); } catch {}
      if (!old.on) return;
      moved = true;
      note.style.removeProperty('translate');
      note.style.removeProperty('transform');
      note.classList.remove('drag');
      if (commit && foreground() && writer === old.writer && !note.hidden) {
        note.style.left = old.left + 'px';
        note.style.top = old.top + 'px';
        write({ pos: { x: old.left, y: old.top } });
      } else place();
    }
    function cancel() { finish(false); }
    note.addEventListener('pointerdown', function (e) {
      if (drag || e.button || e.isPrimary === false || !foreground()) return;
      moved = false;
      var sc = root.getBoundingClientRect().width / (root.offsetWidth || 390) || 1;
      drag = { id: e.pointerId, x:e.clientX, y:e.clientY, l:parseFloat(note.style.left),
        t:parseFloat(note.style.top), writer:writer, sc:sc, on:false };
      try { note.setPointerCapture(e.pointerId); } catch {}
    });
    note.addEventListener('pointermove', function (e) {
      if (drag && e.pointerId===drag.id && track(e) && frame === null)
        frame = requestAnimationFrame(paint);
    });
    note.addEventListener('pointerup', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (drag.on) track(e);
      finish(true);
    });
    ['pointercancel','lostpointercapture'].forEach(function (type) {
      note.addEventListener(type, function (e) { if (drag && drag.id===e.pointerId) cancel(); });
    });
    ['resize','blur','pagehide','wos:discard'].forEach(function (type) { window.addEventListener(type, cancel); });
    ['visibilitychange','wos:covered','wos:hidden'].forEach(function (type) { document.addEventListener(type, cancel); });
    note.addEventListener('keydown', function (e) { if (e.key==='Escape') cancel(); });
    note.addEventListener('click', function (e) { e.stopPropagation(); if (!moved || !e.detail) openNote(); });

    function openNote() {
      var n = read().note; if (!foreground() || !writer || !n || n.cid !== writer.id) return;
      var h = '<h3>' + esc(writer.name) + ' 留的便利貼</h3><div class="hs-big">' + esc(n.text) + '<small>— ' + esc(writer.name) + '</small></div>' +
        '<div class="hs-row"><button type="button" class="hs-btn" data-a="again">再寫一張</button><button type="button" class="hs-btn pri" data-a="chat">回 ' + esc(writer.name) + '</button></div>' +
        '<div class="hs-row"><button type="button" class="hs-btn txt" data-a="who">換人寫</button><button type="button" class="hs-btn txt" data-a="hist">以前的便利貼' + (history().length > 1 ? '（' + history().length + '）' : '') + '</button><button type="button" class="hs-btn txt" data-a="hide">今天先收</button></div>' +
        '<p>便利貼可以拖到喜歡的位置。每天一張，寫過的都會收著，只存在這台裝置。</p>';
      var dim = overlay(h, false);
      dim.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-a]'); if (!b) return;
        var a = b.getAttribute('data-a');
        if (a === 'chat') {
          b.disabled = true;
          W.api('/api/characters/' + encodeURIComponent(writer.id) + '/home?view=conversation').then(function (x) {
            if (x && x.conversationId) { window.WOS.conversationIntent.send(x.conversationId); }
            dim.remove(); W.go('Main.dc.html');
          }, function () { dim.remove(); W.go('Main.dc.html'); });
        } else if (a === 'again') { dim.remove(); fresh(true); }
        else if (a === 'hide') { write({ hideDay: today() }); dim.remove(); draw(); if (W.toast) W.toast('收起來了，明天會有新的一張'); }
        else if (a === 'who') { dim.remove(); choose(function () { load(); }); }
        else if (a === 'hist') { dim.remove(); openHistory(); }
      });
    }
    load();
    // 從別的畫面回來（可能剛綁定戀人、換了人、過了一天）：重看一次
    ['wos:shown', 'wos:uncovered', 'visibilitychange'].forEach(function (ev) { document.addEventListener(ev, load); });
    ['wos:covered', 'wos:hidden'].forEach(function (ev) {
      document.addEventListener(ev, function () { ++loadSeq; });
    });
    window.addEventListener('wos:discard', function () { retired = true; ++loadSeq; writer = null; });
    window.addEventListener('storage', function (e) { if (e.key === KEY) load(); });
  });
})();
