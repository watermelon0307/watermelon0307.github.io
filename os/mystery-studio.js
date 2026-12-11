/* 迷霧劇場 —— 創作者工作室（os/mystery-studio.js）
 *
 * 導入 PDF／TXT／DOCX／Markdown／JSON（用 os/doc-read.js 的 YWDocRead，在這台裝置讀，不上傳）→
 *   JSON：直接當成劇本格式；其他文字：請 AI 整理成劇本格式（一次呼叫，用你自己的 AI）；沒有 AI 就從空白開始手動填（原文放在旁邊參考）。
 * → 可編輯的確認畫面：基本資料、背景與規則、角色、區域與線索、結局與投票、真相與時間線、主持詞；每一區都要手動勾「已確認」，改過就要重新確認。
 * → 防劇透檢查（每個角色本有沒有出現別人的秘密或真相；可以再請 AI 檢查一次）→ 存在這台裝置（warmth.mystery.mine）。
 * 全部確認過、沒有錯誤、而且勾了「只供自己遊玩」才可以開房間。第一版不提供上架，什麼都不會公開。
 * 格式和內建劇本共用（mystery-engine.js 的 norm）。 */
(function () {
  'use strict';
  var M = window.MYS; if (!M) return;
  var E = M.E, AI = M.AI, esc = M.esc, ic = M.ic, $ = M.$;
  var SECS = [['basic', '基本資料'], ['world', '背景與規則'], ['roles', '角色'], ['clues', '區域與線索'], ['endings', '結局與投票'], ['truth', '真相與時間線'], ['flow', '主持詞']];
  var ST = { step: 'home', d: null, id: '', conf: {}, src: '', busy: '', ack: false, issues: null, aiCheck: '' };

  function blank() {
    return {
      title: '', en: '', room: '', theme: 'manor', tagline: '', intro: '', cats: ['mystery'], players: { min: 4, max: 4 }, minutes: '60', rating: '全年齡', warnings: [],
      bg: [''], rules: ['每個人都有一本只有自己能看的角色本。', '搜證、討論，最後投票指認兇手。'],
      roles: [1, 2, 3, 4].map(function (i) { return { id: 'r' + i, name: '角色' + i, title: '', age: '', persona: E.PERSONAS[(i - 1) % 6], culprit: i === 1, core: true, public: '', claims: '', secret: '', memory1: '', memory2: '', lines: { intro: '', d1: [], d2: [], final: [] }, missions: [], whisper: [], epilogue: { done: '', fail: '' } }; }),
      areas: [{ id: 'main', name: '主包廂', act: 1 }, { id: 'a2', name: '第二幕的新區域', act: 2 }],
      props: [], clues: [], endings: [
        { id: 'right', name: '真相大白', kind: 'good', when: { vote: 'culprit' }, lines: ['你們指認了真兇。'], quote: '', after: '' },
        { id: 'wrong', name: '錯誤的指認', kind: 'bad', when: { vote: 'wrong' }, lines: ['你們指向了錯誤的人。'], quote: '', after: '' },
        { id: 'tie', name: '沒有答案', kind: 'draw', when: { vote: 'tie' }, lines: ['票數打平。'], quote: '', after: '' }
      ],
      vote: { ask: '誰是兇手？', keys: [], need: 1 }, truth: { culprit: 'r1', summary: '', why: '', irony: '' }, timeline: [], flow: {}, horror: [], dmFaq: [], combos: [], questions: [], topics: []
    };
  }
  // 讀進來的格式 → 編輯用的完整格式（norm 補齊欄位；保留 roles 的 lines 等）
  function editable(s) { var n = E.norm(Object.assign({}, s)); n.id = s.id || n.id; return JSON.parse(JSON.stringify(n)); }

  function open(id) {
    ST = { step: 'home', d: null, id: '', conf: {}, src: '', busy: '', ack: false, issues: null, aiCheck: '' };
    if (id) { var m = M.mine().filter(function (x) { return x.id === id; })[0]; if (m) { ST.d = editable(Object.assign({}, m.script, { id: m.id })); ST.id = m.id; ST.conf = m.conf || {}; ST.ack = !!m.confirmed; ST.step = 'edit'; } }
    M.S.screen = 'studio'; M.render(); AI.check().then(function () { if (M.S.screen === 'studio' && ST.step === 'home') M.render(); });
  }
  function render(view) {
    view.innerHTML = M.topBar('創作者工作室', 'CREATOR STUDIO') + '<div class="my-scroll studio" id="sdscroll">' + (ST.step === 'edit' ? editHtml() : ST.step === 'check' ? checkHtml() : homeHtml()) + '</div>' + (ST.step !== 'home' ? footHtml() : '');
  }
  function rerender() { var sc = $('#sdscroll'), top = sc ? sc.scrollTop : 0; M.render(); var sc2 = $('#sdscroll'); if (sc2) sc2.scrollTop = top; }
  var NOTICE = '<div class="my-warn studio-note"><b>' + ic('info') + '使用前請注意</b><ul><li>導入別人寫的劇本，只能自己玩。要公開或上架，需要取得原作者的授權。</li><li>第一版不提供上架：你的劇本只存在這台裝置，不會公開、不會上傳。</li><li>導入的檔案在這台裝置讀取；只有你按「請 AI 整理」時，文字才會送到你自己設定的 AI。</li></ul></div>';
  function homeHtml() {
    var L = M.mine();
    return NOTICE + '<section class="my-sec"><h2 class="my-h"><span>開始</span><small>START</small></h2><div class="sd-start">' +
      '<button class="my-cta" data-a="sd-file">' + ic('up') + '<span><b>導入檔案</b><small>PDF、TXT、DOCX、Markdown、JSON</small></span>' + ic('chev') + '</button>' +
      '<button class="my-cta" data-a="sd-paste">' + ic('note') + '<span><b>貼上文字</b><small>把劇本文字貼進來</small></span>' + ic('chev') + '</button>' +
      '<button class="my-cta" data-a="sd-blank">' + ic('pen') + '<span><b>從空白開始</b><small>四個角色、兩幕的空白範本</small></span>' + ic('chev') + '</button></div>' +
      (ST.busy ? '<p class="my-aist"><i></i><span>' + esc(ST.busy) + '</span></p>' : '') + (ST.msg ? '<div class="my-warn"><p>' + esc(ST.msg) + '</p></div>' : '') +
      (ST.paste ? '<div class="sd-paste"><textarea id="sdpaste" class="my-ta" rows="8" placeholder="貼上劇本文字（或 JSON）">' + esc(ST.pasteText || '') + '</textarea><button class="my-btn pri wide" data-a="sd-paste-go">' + ic('sparkle') + '整理這段文字</button></div>' : '') +
      '<p class="my-note">AI 整理：' + (AI.state.s === 'ai' ? '已連上 AI，整理一次大約呼叫 1 次。' : '沒有連上 AI 時，文字檔沒辦法自動整理；可以導入 JSON，或從空白開始手動填。') + '</p></section>' +
      '<section class="my-sec"><h2 class="my-h"><span>我的劇本</span><small>只在這台裝置</small></h2>' + (L.length ? '<div class="my-rows">' + L.map(function (m) {
        return '<div class="my-row"><span class="rw-ic">' + ic('script') + '</span><span class="rw-tx"><b>' + esc(m.script.title || '未命名的劇本') + '</b><small>' + (m.confirmed ? '已確認，可以遊玩' : '還沒確認') + ' · ' + M.fmt(m.updated) + '</small></span><span class="rw-act"><button class="my-btn sm" data-a="sd-edit" data-s="' + esc(m.id) + '">編輯</button><button class="my-ib sm" data-a="sd-export" data-s="' + esc(m.id) + '" aria-label="匯出 JSON">' + ic('dl') + '</button><button class="my-ib sm" data-a="sd-del" data-s="' + esc(m.id) + '" aria-label="刪除">' + ic('trash') + '</button></span></div>';
      }).join('') + '</div>' : '<p class="my-note">還沒有自己的劇本。</p>') + '</section>';
  }

  // ═════════════════════ 導入 ═════════════════════
  M.on('click', 'sd-file', function () {
    var D = window.YWDocRead;
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = D ? D.accept + ',.md,text/markdown' : '.txt,.md,.json'; inp.style.cssText = 'position:fixed;left:-9999px';
    document.body.appendChild(inp);
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; inp.remove(); if (!f) return;
      ST.busy = '讀取「' + f.name + '」…'; ST.msg = ''; rerender();
      var p = D ? D.text(f) : f.text().then(function (t) { return { text: t, kind: /\.json$/i.test(f.name) ? 'json' : 'txt' }; });
      p.then(function (r) { ST.busy = ''; ingest(r.text, f.name); }, function (e) { ST.busy = ''; ST.msg = (e && e.message) || '讀不了這個檔案'; rerender(); });
    };
    inp.click();
  });
  M.on('click', 'sd-paste', function () { ST.paste = !ST.paste; rerender(); });
  M.on('click', 'sd-paste-go', function () { var t = (($('#sdpaste') || {}).value || '').trim(); if (!t) return M.toast('先貼上文字'); ST.pasteText = t; ingest(t, '貼上的文字'); });
  M.on('click', 'sd-blank', function () { start(blank(), ''); });
  M.on('click', 'sd-edit', function (b) { open(b.getAttribute('data-s')); });
  M.on('click', 'sd-del', function (b) {
    if (b.getAttribute('data-ok') !== '1') { b.setAttribute('data-ok', '1'); b.classList.add('warn'); M.toast('再按一次刪除這本劇本'); return; }
    var id = b.getAttribute('data-s'); M.saveMine(M.mine().filter(function (x) { return x.id !== id; })); M.dropNorm(id); rerender();
  });
  M.on('click', 'sd-export', function (b) {
    var m = M.mine().filter(function (x) { return x.id === b.getAttribute('data-s'); })[0]; if (!m) return;
    var u = URL.createObjectURL(new Blob([JSON.stringify(m.script, null, 2)], { type: 'application/json' })), a = document.createElement('a');
    a.href = u; a.download = (m.script.title || 'mystery') + '.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 2000);
  });
  function start(d, src) { ST.d = editable(d); ST.id = ''; ST.conf = {}; ST.src = src || ''; ST.ack = false; ST.issues = null; ST.step = 'edit'; ST.paste = false; ST.pasteText = ''; rerender(); var sc = $('#sdscroll'); if (sc) sc.scrollTop = 0; }
  function ingest(text, name) {
    text = String(text || '').trim();
    if (/^\{/.test(text)) {
      try { var j = JSON.parse(text); if (j && Array.isArray(j.roles)) { j.source = name; return start(j, ''); } } catch (e) { /* 不是劇本 JSON */ }
    }
    if (text.length < 200) { ST.msg = '文字太短，看起來不是完整的劇本。'; return rerender(); }
    if (AI.state.s !== 'ai') {
      ST.msg = '要把一般文字整理成劇本格式需要 AI。現在沒有連上 AI，所以先用空白範本開始：原文放在編輯畫面最上面，可以對照著填。';
      var b = blank(); b.source = name; return start(b, text);
    }
    ST.busy = '請 AI 整理劇本（大約需要一分鐘）…'; ST.msg = ''; rerender();
    AI.request(sysPrompt(), '以下是劇本原文（' + name + '）：\n\n' + text.slice(0, 18000), { maxTokens: 6000, timeoutMs: 150000 }).then(function (t) {
      ST.busy = '';
      var s = String(t || ''), a = s.indexOf('{'), z = s.lastIndexOf('}'), o = null;
      try { o = JSON.parse(s.slice(a, z + 1)); } catch (e) { o = null; }
      if (!o || !Array.isArray(o.roles)) { ST.msg = 'AI 整理的結果讀不懂。先用空白範本開始，原文放在旁邊參考。'; var b2 = blank(); b2.source = name; return start(b2, text); }
      o.source = name; start(o, text); M.toast('整理好了。請逐區檢查、修改，再勾「已確認」。', 3600);
    }, function (e) { ST.busy = ''; ST.msg = AI.errMsg(e).msg.replace(/這次改用預寫台詞。?|，?這一局先改用劇本預寫的台詞繼續。?/g, '') + ' 可以從空白開始手動填。'; rerender(); });
  }
  function sysPrompt() {
    return '你是劇本殺劇本的整理助手。把使用者提供的劇本整理成下面的 JSON 格式，只輸出 JSON，不要其他文字。用繁體中文。不要自己編故事；原文沒有的欄位留空字串或空陣列。\n' +
      '{"title":"","tagline":"一句話介紹","intro":"簡介（不劇透）","theme":"manor|hospital|rabbit|train|neon|school|snow 擇一","cats":["mystery|horror|fun|emotion"],"players":{"min":4,"max":4},"minutes":"",' +
      '"warnings":["內容提醒"],"bg":["所有人都知道的背景，一段一項"],"rules":[""],' +
      '"roles":[{"id":"英文小寫","name":"","title":"身分","age":"","culprit":false,"public":"公開身分","claims":"對外說法","secret":"秘密（只有這個角色知道）","memory1":"第一幕記憶","memory2":"第二幕記憶","lines":{"intro":"自我介紹一句","d1":["第一幕討論台詞"],"d2":[""],"final":["最後陳述"]},"missions":[{"text":"個人任務"}]}],' +
      '"areas":[{"id":"英文","name":"","act":1}],"clues":[{"id":"C01","title":"","area":"區域id","act":1,"vis":"private|public","kind":"doc|item|photo|audio","text":"線索內容","time":"若有時間","key":false,"points":{"角色id":正數表示對他不利}}],' +
      '"endings":[{"id":"","name":"","kind":"true|good|gray|bad|draw","when":{"vote":"culprit|wrong|tie"},"lines":["結局旁白"],"quote":""}],' +
      '"vote":{"ask":"誰是兇手？","need":2},"truth":{"summary":"真相","why":"動機","irony":""},"timeline":[{"t":"時間","e":"事件"}]}\n只能有一位 culprit:true。';
  }

  // ═════════════════════ 確認畫面（可編輯） ═════════════════════
  function f(path, label, o) {
    o = o || {}; var v = get(path), t = o.t || 'text';
    var val = t === 'lines' ? (Array.isArray(v) ? v.join('\n') : '') : v == null ? '' : String(v);
    var attr = ' data-a="sd-f" data-p="' + esc(path) + '" data-t="' + t + '"' + (o.max ? ' maxlength="' + o.max + '"' : '');
    var inp = o.rows || t === 'lines' ? '<textarea class="my-ta" rows="' + (o.rows || 3) + '"' + attr + ' placeholder="' + esc(o.ph || (t === 'lines' ? '一行一項' : '')) + '">' + esc(val) + '</textarea>' :
      o.opts ? '<select class="my-in"' + attr + '>' + o.opts.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (String(v) === String(x[0]) ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select>' :
        '<input class="my-in" ' + (t === 'num' ? 'type="number" inputmode="numeric"' : 'type="text"') + attr + ' value="' + esc(val) + '" placeholder="' + esc(o.ph || '') + '">';
    return '<label class="sd-f' + (o.half ? ' half' : '') + '"><span>' + esc(label) + '</span>' + inp + '</label>';
  }
  function get(path) { return path.split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, ST.d); }
  function set(path, v) { var ks = path.split('.'), o = ST.d; for (var i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {}; o = o[ks[i]]; } o[ks[ks.length - 1]] = v; }
  function secHead(k, label, n) { return '<header class="sd-sh"><b>' + esc(label) + (n != null ? '<small>' + n + '</small>' : '') + '</b><label class="my-chk' + (ST.conf[k] ? ' on' : '') + '"><input type="checkbox" data-a="sd-conf" data-k="' + k + '"' + (ST.conf[k] ? ' checked' : '') + '>已確認</label></header>'; }
  function editHtml() {
    var d = ST.d, roles = d.roles, areas = d.areas, P = E.PERSONAS.map(function (p) { return [p, AI.PERSONAS[p].zh]; });
    var aOpts = areas.map(function (a) { return [a.id, a.name]; }), rOpts = roles.map(function (r) { return [r.id, r.name]; });
    var h = NOTICE.replace('使用前請注意', '提醒') + (ST.src ? '<details class="sd-src"><summary>' + ic('book') + '原文（對照用，不會存下來）</summary><pre>' + esc(ST.src.slice(0, 30000)) + '</pre></details>' : '') +
      '<p class="my-note">AI 整理或範本只是起點。請逐區檢查、修改，確認無誤後勾「已確認」；改過的區要重新確認。</p>';
    h += '<section class="sd-sec" data-sec="basic">' + secHead('basic', '基本資料') + f('title', '劇本名稱', { max: 40 }) + f('en', '英文名稱（可空白）', { max: 60 }) + f('room', '主題包廂名稱', { max: 20, half: true }) +
      f('theme', '場景風格', { half: true, opts: [['manor', '公館'], ['hospital', '病院'], ['rabbit', '遊樂園'], ['train', '列車'], ['neon', '城市'], ['school', '校園'], ['snow', '雪地山莊']] }) +
      f('tagline', '一句話介紹', { max: 80 }) + f('intro', '簡介（不要劇透）', { rows: 3, max: 600 }) +
      f('players.min', '最少人數', { t: 'num', half: true }) + f('players.max', '最多人數', { t: 'num', half: true }) + f('minutes', '時長（分鐘）', { half: true, max: 12 }) + f('rating', '分級', { half: true, max: 30 }) +
      '<div class="sd-f"><span>分類</span><div class="my-chips">' + M.LIB.CATS.slice(1).map(function (c) { return '<button data-a="sd-cat" data-v="' + c[0] + '" aria-pressed="' + ((d.cats || []).indexOf(c[0]) >= 0) + '">' + c[1] + '</button>'; }).join('') + '</div></div>' +
      f('warnings', '內容提醒（一行一項）', { t: 'lines', rows: 2 }) + '</section>';
    h += '<section class="sd-sec" data-sec="world">' + secHead('world', '背景與規則') + f('bg', '所有人都知道的背景（一段一行）', { t: 'lines', rows: 5 }) + f('rules', '規則（一行一條）', { t: 'lines', rows: 3 }) + f('topics', '私聊時的話題建議（一行一個）', { t: 'lines', rows: 2 }) + '</section>';
    h += '<section class="sd-sec" data-sec="roles">' + secHead('roles', '角色', roles.length) + roles.map(function (r, i) {
      var p = 'roles.' + i + '.';
      return '<details class="sd-item"' + (i === 0 ? ' open' : '') + '><summary><b>' + esc(r.name || '角色') + '</b>' + (r.culprit ? '<em class="my-badge red">真兇</em>' : '') + '<small>' + esc(r.title || '') + '</small></summary>' +
        f(p + 'name', '名字', { max: 16, half: true }) + f(p + 'title', '身分', { max: 20, half: true }) + f(p + 'age', '年齡', { max: 8, half: true }) + f(p + 'persona', 'AI 扮演時的個性', { half: true, opts: P }) +
        '<div class="sd-row"><label class="my-chk"><input type="radio" name="sdcul" data-a="sd-cul" data-i="' + i + '"' + (r.culprit ? ' checked' : '') + '>這位是真兇</label><label class="my-chk"><input type="checkbox" data-a="sd-f" data-p="' + p + 'core" data-t="bool"' + (r.core ? ' checked' : '') + '>一定上場</label></div>' +
        f(p + 'public', '公開身分（大家都知道）', { rows: 2, max: 400 }) + f(p + 'claims', '對外的說法', { rows: 2, max: 300 }) + f(p + 'secret', '秘密（只有這個角色知道）', { rows: 4, max: 2400 }) +
        f(p + 'memory1', '第一幕記憶', { rows: 2, max: 800 }) + f(p + 'memory2', '第二幕記憶', { rows: 2, max: 800 }) +
        f(p + 'lines.intro', '示範台詞：自我介紹', { max: 200 }) + f(p + 'lines.d1', '示範台詞：第一幕討論（一行一句）', { t: 'lines', rows: 2 }) + f(p + 'lines.d2', '示範台詞：第二幕討論', { t: 'lines', rows: 2 }) + f(p + 'lines.final', '示範台詞：最後陳述', { t: 'lines', rows: 2 }) +
        f(p + 'missionText', '個人任務（一行一項）', { t: 'lines', rows: 2 }) + f(p + 'epilogue.done', '後日談（第一個任務完成）', { rows: 2, max: 300 }) + f(p + 'epilogue.fail', '後日談（沒有完成）', { rows: 2, max: 300 }) +
        (roles.length > 2 ? '<button class="my-btn sm warn" data-a="sd-rm" data-k="roles" data-i="' + i + '">' + ic('trash') + '刪除這個角色</button>' : '') + '</details>';
    }).join('') + (roles.length < 8 ? '<button class="my-btn wide" data-a="sd-add" data-k="roles">' + ic('plus') + '新增角色</button>' : '') + '</section>';
    h += '<section class="sd-sec" data-sec="clues">' + secHead('clues', '區域與線索', d.clues.length + ' 張') + '<h4 class="sd-h4">區域<small>第一個是主包廂；第二幕的區域到第二幕才打開</small></h4>' + areas.map(function (a, i) {
      return '<div class="sd-inline">' + f('areas.' + i + '.name', '區域 ' + (i + 1), { max: 24 }) + (i ? f('areas.' + i + '.act', '幕', { opts: [[1, '第一幕'], [2, '第二幕']] }) : '') + (i ? '<button class="my-ib sm" data-a="sd-rm" data-k="areas" data-i="' + i + '" aria-label="刪除">' + ic('trash') + '</button>' : '') + '</div>';
    }).join('') + (areas.length < 10 ? '<button class="my-btn sm" data-a="sd-add" data-k="areas">' + ic('plus') + '新增區域</button>' : '') +
      '<h4 class="sd-h4">線索<small>勾「關鍵證據」的線索會出現在投票的證據清單</small></h4>' + d.clues.map(function (c, i) {
        var p = 'clues.' + i + '.', against = Object.keys(c.points || {}).filter(function (k) { return c.points[k] > 0; })[0] || '';
        return '<details class="sd-item"><summary><b>' + esc((c.id || '') + ' ' + (c.title || '線索')) + '</b>' + (c.key ? '<em class="my-badge">關鍵</em>' : '') + '<small>' + esc((areas.filter(function (a) { return a.id === c.area; })[0] || {}).name || '') + '</small></summary>' +
          f(p + 'title', '標題', { max: 30, half: true }) + f(p + 'area', '在哪裡找到', { half: true, opts: aOpts }) + f(p + 'act', '第幾幕', { half: true, opts: [[1, '第一幕'], [2, '第二幕']] }) + f(p + 'vis', '找到時', { half: true, opts: [['private', '只有找到的人知道'], ['public', '直接公開']] }) +
          f(p + 'kind', '種類', { half: true, opts: [['doc', '文件'], ['item', '物品'], ['photo', '照片']] }) + f(p + 'time', '時間（可空白）', { half: true, max: 20 }) + f(p + 'text', '內容', { rows: 3, max: 800 }) +
          '<label class="sd-f half"><span>對誰不利（AI 推理用）</span><select class="my-in" data-a="sd-against" data-i="' + i + '"><option value="">沒有</option>' + rOpts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === against ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>' +
          '<div class="sd-row"><label class="my-chk"><input type="checkbox" data-a="sd-f" data-p="' + p + 'key" data-t="bool"' + (c.key ? ' checked' : '') + '>關鍵證據</label><label class="my-chk"><input type="checkbox" data-a="sd-f" data-p="' + p + 'start" data-t="bool"' + (c.start ? ' checked' : '') + '>開場就公開</label></div>' +
          '<button class="my-btn sm warn" data-a="sd-rm" data-k="clues" data-i="' + i + '">' + ic('trash') + '刪除這張線索</button></details>';
      }).join('') + (d.clues.length < 60 ? '<button class="my-btn wide" data-a="sd-add" data-k="clues">' + ic('plus') + '新增線索</button>' : '') + '</section>';
    h += '<section class="sd-sec" data-sec="endings">' + secHead('endings', '結局與投票', d.endings.length + ' 種') + f('vote.ask', '投票問題', { max: 60 }) + f('vote.need', '至少要提出幾項關鍵證據', { t: 'num', half: true }) +
      d.endings.map(function (e, i) {
        var p = 'endings.' + i + '.';
        return '<details class="sd-item"><summary><b>' + esc(e.name || '結局') + '</b><small>' + esc({ culprit: '指認真兇', wrong: '指認錯誤', tie: '平票', any: '任何情況' }[(e.when || {}).vote] || '') + '</small></summary>' +
          f(p + 'name', '結局名稱', { max: 20, half: true }) + f(p + 'kind', '種類', { half: true, opts: [['true', '真結局'], ['good', '好結局'], ['gray', '灰色結局'], ['bad', '壞結局'], ['draw', '未解']] }) +
          f(p + 'when.vote', '什麼時候', { half: true, opts: [['culprit', '指認了真兇'], ['wrong', '指認錯誤'], ['tie', '平票'], ['any', '任何情況']] }) + f(p + 'when.evidence', '關鍵證據', { half: true, opts: [['', '不限'], ['true', '要成立'], ['false', '不成立']] }) +
          f(p + 'lines', '結局旁白（一行一句）', { t: 'lines', rows: 4 }) + f(p + 'quote', '收藏卡上的一句話', { max: 40 }) + f(p + 'after', '之後', { rows: 2, max: 300 }) +
          (d.endings.length > 1 ? '<button class="my-btn sm warn" data-a="sd-rm" data-k="endings" data-i="' + i + '">' + ic('trash') + '刪除這個結局</button>' : '') + '</details>';
      }).join('') + (d.endings.length < 8 ? '<button class="my-btn wide" data-a="sd-add" data-k="endings">' + ic('plus') + '新增結局</button>' : '') + '</section>';
    h += '<section class="sd-sec" data-sec="truth">' + secHead('truth', '真相與時間線') + f('truth.summary', '真相（復盤時公開）', { rows: 4, max: 800 }) + f('truth.why', '動機與前因', { rows: 3, max: 800 }) + f('truth.irony', '還有一件事（可空白）', { rows: 2, max: 600 }) +
      f('timelineText', '完整時間線（一行一件，格式：時間｜事件）', { t: 'lines', rows: 6 }) + '</section>';
    h += '<section class="sd-sec" data-sec="flow">' + secHead('flow', '主持詞（可空白，會用預設的）') + ['intro', 'search1', 'discuss1', 'act2', 'search2', 'vote'].map(function (k) { return f('flow.' + k + '.say', E.PH[k].zh, { t: 'lines', rows: 2 }); }).join('') + '</section>';
    return h;
  }
  function footHtml() {
    if (ST.step === 'check') return '<footer class="my-foot"><button class="my-btn" data-a="sd-back-edit">' + ic('back') + '回去修改</button><button class="my-btn pri" data-a="sd-save">' + ic('dl') + '儲存</button></footer>';
    return '<footer class="my-foot"><button class="my-btn" data-a="sd-home">' + ic('close') + '取消</button><button class="my-btn pri" data-a="sd-check">' + ic('search') + '檢查與防劇透</button></footer>';
  }
  // 讀進來時把任務、時間線轉成好編輯的文字
  function prep() {
    var d = ST.d;
    d.roles.forEach(function (r) { if (r.missionText == null) r.missionText = (r.missions || []).map(function (m) { return m.text; }); });
    if (d.timelineText == null) d.timelineText = (d.timeline || []).map(function (x) { return x.t + '｜' + x.e; });
    d.endings.forEach(function (e) { e.when = e.when || { vote: 'any' }; if (typeof e.when.evidence === 'boolean') e.when.evidence = String(e.when.evidence); });
  }
  // 編輯用 → 劇本格式
  function pack() {
    var d = JSON.parse(JSON.stringify(ST.d));
    d.roles.forEach(function (r, i) {
      var old = r.missions || [];
      r.missions = (r.missionText || []).filter(Boolean).map(function (t, j) { var o = old.filter(function (m) { return m.text === t; })[0]; return o || { id: 'm' + (j + 1), text: t, check: { type: 'none' } }; });
      delete r.missionText;
    });
    d.timeline = (d.timelineText || []).filter(Boolean).map(function (l) { var p = l.split(/[｜|]/); return p.length > 1 ? { t: p[0].trim(), e: p.slice(1).join('｜').trim() } : { t: '', e: l.trim() }; });
    delete d.timelineText;
    d.endings.forEach(function (e) { if (e.when.evidence === 'true') e.when.evidence = true; else if (e.when.evidence === 'false') e.when.evidence = false; else delete e.when.evidence; });
    d.players.min = +d.players.min || 2; d.players.max = +d.players.max || d.roles.length;
    d.vote.need = +d.vote.need || 1;
    d.truth.culprit = (d.roles.filter(function (r) { return r.culprit; })[0] || {}).id || '';
    d.areas.forEach(function (a) { a.act = +a.act || 1; }); d.clues.forEach(function (c) { c.act = +c.act || 1; });
    // 自動產生的「仔細調查」道具交給 norm 重新放；改了區域的線索從舊道具拿掉
    d.props = (d.props || []).filter(function (p) { return !/^auto_/.test(p.id); });
    d.props.forEach(function (p) { p.clues = (p.clues || []).filter(function (k) { var c = d.clues.filter(function (x) { return x.id === k; })[0]; return c && c.area === p.area; }); });
    d.mine = true;
    return d;
  }
  function touch(el) { var s = el.closest('.sd-sec'); if (!s) return; var k = s.getAttribute('data-sec'); if (ST.conf[k]) { ST.conf[k] = false; var c = s.querySelector('[data-a="sd-conf"]'); if (c) { c.checked = false; c.parentNode.classList.remove('on'); } } }
  function setField(t) {
    var p = t.getAttribute('data-p'), ty = t.getAttribute('data-t'), v = t.type === 'checkbox' ? t.checked : t.value;
    if (ty === 'lines') v = String(v).split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
    else if (ty === 'num') v = +v || 0;
    else if (/\.act$/.test(p)) v = +v || 1;
    set(p, v); touch(t);
  }
  M.on('input', 'sd-f', function (t) {
    if (t.type === 'checkbox' || t.tagName === 'SELECT') return;
    setField(t);
    var p = t.getAttribute('data-p'), m = /^(roles|clues|endings)\.(\d+)\.(name|title)$/.exec(p), dt = t.closest('details');
    if (m && dt && ((m[1] === 'clues') === (m[3] === 'title'))) { var b = dt.querySelector('summary b'); if (b) b.textContent = (m[1] === 'clues' ? ST.d.clues[+m[2]].id + ' ' : '') + t.value; }
  });
  M.on('change', 'sd-f', function (t) { setField(t); if (t.type === 'checkbox' && /\.key$/.test(t.getAttribute('data-p'))) rerender(); });
  M.on('change', 'sd-conf', function (t) { ST.conf[t.getAttribute('data-k')] = t.checked; t.parentNode.classList.toggle('on', t.checked); });
  M.on('change', 'sd-cul', function (t) { var i = +t.getAttribute('data-i'); ST.d.roles.forEach(function (r, j) { r.culprit = j === i; }); ST.conf.roles = false; rerender(); });
  M.on('change', 'sd-against', function (t) {
    var c = ST.d.clues[+t.getAttribute('data-i')], v = t.value; c.points = {};
    if (v) c.points[v] = 8; touch(t);
  });
  M.on('click', 'sd-cat', function (b) { var v = b.getAttribute('data-v'), a = ST.d.cats || (ST.d.cats = []), i = a.indexOf(v); if (i >= 0) a.splice(i, 1); else a.push(v); ST.conf.basic = false; rerender(); });
  M.on('click', 'sd-add', function (b) {
    var k = b.getAttribute('data-k'), d = ST.d, n;
    if (k === 'roles') { n = d.roles.length + 1; var id = 'r' + n; while (d.roles.some(function (r) { return r.id === id; })) id += 'x'; d.roles.push({ id: id, name: '角色' + n, title: '', age: '', persona: E.PERSONAS[n % 6], culprit: false, core: true, public: '', claims: '', secret: '', memory1: '', memory2: '', lines: { intro: '', d1: [], d2: [], final: [] }, missions: [], missionText: [], whisper: [], epilogue: { done: '', fail: '' } }); }
    if (k === 'areas') { var aid = 'a' + (d.areas.length + 1); while (d.areas.some(function (a) { return a.id === aid; })) aid += 'x'; d.areas.push({ id: aid, name: '新區域', act: 1 }); }
    if (k === 'clues') { var cn = d.clues.length + 1, cid = 'C' + (cn < 10 ? '0' : '') + cn; while (d.clues.some(function (c) { return c.id === cid; })) cid += 'x'; d.clues.push({ id: cid, title: '新線索', area: d.areas[0].id, act: 1, vis: 'private', kind: 'doc', text: '', time: '', key: false, start: false, points: {} }); }
    if (k === 'endings') d.endings.push({ id: 'e' + (d.endings.length + 1) + Date.now().toString(36).slice(-3), name: '新結局', kind: 'gray', when: { vote: 'culprit' }, lines: [], quote: '', after: '' });
    ST.conf[k === 'areas' ? 'clues' : k] = false; rerender();
  });
  M.on('click', 'sd-rm', function (b) {
    var k = b.getAttribute('data-k'), i = +b.getAttribute('data-i'), d = ST.d;
    if (b.getAttribute('data-ok') !== '1') { b.setAttribute('data-ok', '1'); M.toast('再按一次刪除'); return; }
    var gone = d[k].splice(i, 1)[0];
    if (k === 'roles' && gone && gone.culprit && d.roles[0]) d.roles[0].culprit = true;
    if (k === 'areas' && gone) d.clues.forEach(function (c) { if (c.area === gone.id) c.area = d.areas[0].id; });
    ST.conf[k === 'areas' ? 'clues' : k] = false; rerender();
  });
  M.on('click', 'sd-home', function () { ST.step = 'home'; ST.d = null; rerender(); });

  // ═════════════════════ 檢查與防劇透 ═════════════════════
  M.on('click', 'sd-check', function () {
    var s = E.norm(pack());
    ST.issues = { v: E.validate(s), sp: E.spoilers(s) }; ST.aiCheck = ''; ST.step = 'check'; rerender(); var sc = $('#sdscroll'); if (sc) sc.scrollTop = 0;
  });
  M.on('click', 'sd-back-edit', function () { ST.step = 'edit'; rerender(); });
  function allConf() { return SECS.every(function (x) { return ST.conf[x[0]]; }); }
  function checkHtml() {
    var I = ST.issues || { v: [], sp: [] }, err = I.v.filter(function (x) { return x.lv === 'err'; }), warn = I.v.filter(function (x) { return x.lv === 'warn'; });
    var conf = SECS.filter(function (x) { return !ST.conf[x[0]]; });
    return '<section class="my-sec"><h2 class="my-h"><span>格式檢查</span><small>CHECK</small></h2>' +
      (err.length ? '<ul class="sd-iss err">' + err.map(function (x) { return '<li>' + ic('close') + esc(x.m) + '</li>'; }).join('') + '</ul>' : '<p class="sd-ok">' + ic('check') + '沒有會讓劇本不能玩的錯誤。</p>') +
      (warn.length ? '<ul class="sd-iss">' + warn.map(function (x) { return '<li>' + ic('info') + esc(x.m) + '</li>'; }).join('') + '</ul>' : '') + '</section>' +
      '<section class="my-sec"><h2 class="my-h"><span>防劇透檢查</span><small>SPOILERS</small></h2><p class="my-note">檢查每個角色本裡，有沒有出現別人的秘密、真相的句子，或真兇自己承認犯案的台詞。AI 玩家只讀得到自己的角色本，所以角色本裡不能藏別人的答案。</p>' +
      (I.sp.length ? '<ul class="sd-iss err">' + I.sp.map(function (x) { return '<li>' + ic('eye') + esc(x.m) + '</li>'; }).join('') + '</ul>' : '<p class="sd-ok">' + ic('check') + '沒有發現劇透。</p>') +
      (AI.state.s === 'ai' ? '<button class="my-btn" data-a="sd-aicheck"' + (ST.busy ? ' disabled' : '') + '>' + ic('sparkle') + (ST.busy ? '檢查中…' : '再請 AI 檢查一次（1 次呼叫）') + '</button>' : '') + (ST.aiCheck ? '<div class="my-warn"><p>' + esc(ST.aiCheck) + '</p></div>' : '') + '</section>' +
      '<section class="my-sec"><h2 class="my-h"><span>確認</span><small>CONFIRM</small></h2>' + (conf.length ? '<p class="my-note">還沒確認：' + conf.map(function (x) { return x[1]; }).join('、') + '。回到編輯畫面，每一區檢查完勾「已確認」。</p>' : '<p class="sd-ok">' + ic('check') + '七個區都確認過了。</p>') +
      '<label class="my-chk block' + (ST.ack ? ' on' : '') + '"><input type="checkbox" data-a="sd-ack"' + (ST.ack ? ' checked' : '') + '>我確認這是我自己寫的劇本、或我有權使用的劇本；只供自己在這台裝置遊玩，不會公開。</label>' +
      '<p class="my-note">' + (allConf() && !err.length && ST.ack ? '儲存之後就可以在劇本陳列室的「我的劇本」開房間。' : '可以先存成草稿；全部確認、沒有錯誤、勾了上面這一項，才可以開房間遊玩。') + '</p></section>';
  }
  M.on('change', 'sd-ack', function (t) { ST.ack = t.checked; t.parentNode.classList.toggle('on', t.checked); });
  M.on('click', 'sd-aicheck', function () {
    var s = E.norm(pack()); ST.busy = 'ai'; rerender();
    var sys = '你是劇本殺的編輯。檢查每個角色本是否洩漏了其他角色的秘密或真相（例如非兇手的角色本直接寫出兇手是誰）。用繁體中文，條列最多 5 點；沒有問題就只回「沒有發現劇透」。不要改寫劇本。';
    var pr = '真兇：' + (E.roleOf(s, s.truth.culprit) || {}).name + '\n真相：' + s.truth.summary + '\n\n' + s.roles.map(function (r) { return '【' + r.name + '的角色本】\n公開：' + r.public + '\n秘密：' + r.secret + '\n記憶：' + r.memory1 + ' ' + r.memory2 + '\n台詞：' + [r.lines.intro].concat(r.lines.d1, r.lines.d2, r.lines.final).join(' / '); }).join('\n\n').slice(0, 14000);
    AI.request(sys, pr, { maxTokens: 600, timeoutMs: 60000 }).then(function (t) { ST.busy = ''; ST.aiCheck = String(t || '').trim().slice(0, 800) || '沒有回覆'; rerender(); }, function (e) { ST.busy = ''; ST.aiCheck = AI.errMsg(e).msg.replace(/這次改用預寫台詞。?/g, ''); rerender(); });
  });
  M.on('click', 'sd-save', function () {
    var d = pack(), s = E.norm(d), err = E.validate(s).filter(function (x) { return x.lv === 'err'; });
    var id = ST.id || ('my' + Date.now().toString(36)); d.id = id;
    var ok = allConf() && !err.length && ST.ack;
    var L = M.mine().filter(function (x) { return x.id !== id; });
    L.unshift({ id: id, script: d, confirmed: ok, conf: ST.conf, updated: Date.now() });
    if (!M.saveMine(L)) return;
    ST.id = id; M.dropNorm(id); M.award('creator');
    M.toast(ok ? '存好了，可以開房間遊玩' : '存成草稿了（還沒確認）', 3000);
    ST.step = 'home'; ST.d = null; rerender();
    if (ok) setTimeout(function () { M.openScript(id); }, 300);
  });

  M.studio = { open: open, render: function (v) { if (ST.d) prep(); render(v); } };
})();
