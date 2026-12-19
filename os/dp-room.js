/* 傳話遊戲・開房間（os/dp-room.js）
 * 在這台裝置上和 AI 角色一起玩的房間：選玩法、排座位（你＋角色）、調時間與題庫、房主限制畫具、複製／貼上房間配置。
 * 聯機房間（dp-online.js）共用這裡的設定面板：DP.room.cfgHTML／bindCfg／seatsFor。
 * localStorage：warmth.drawparty.room.chain／room.guess（上次的設定與座位）
 */
(function () {
  'use strict';
  var DP = window.DP; if (!DP) return;
  var E = DP.E, C = DP.C, AI = DP.AI, esc = DP.esc, $ = DP.$, $$ = DP.$$, ic = DP.ic;
  var LV = [['mix', '混合'], [1, '簡單'], [2, '普通'], [3, '困難']];

  function roomKey(fam) { return 'warmth.drawparty.room.' + fam; }
  function loadRoom(modeId) {
    var m = E.mode(modeId) || E.MODES.classic, saved = DP.ls(roomKey(m.fam)) || {};
    var cfg = E.cleanCfg(Object.assign({}, saved.cfg && saved.cfg.mode === m.id ? saved.cfg : {}, { mode: m.id }));
    if (!(saved.cfg && saved.cfg.mode === m.id) && saved.cfg) {
      // 換了玩法：沿用房主限制、題庫設定，時間用新玩法的預設
      cfg.cats = saved.cfg.cats || []; cfg.lv = saved.cfg.lv || 'mix'; cfg.custom = saved.cfg.custom !== false; cfg.ai = saved.cfg.ai !== false;
      if (saved.cfg.limit) cfg.limit = saved.cfg.limit;
      cfg = E.cleanCfg(cfg);
    }
    var seats = Array.isArray(saved.seats) ? saved.seats.filter(function (s) { return s && s.pid; }) : null;
    return { mode: m.id, cfg: cfg, seats: seats, want: saved.want || Math.max(m.min, Math.min(m.max, m.fam === 'guess' ? 4 : 6)) };
  }
  function saveRoom(r) { var m = E.mode(r.mode); DP.ls(roomKey(m.fam), { cfg: r.cfg, seats: r.seats, want: r.want }); }

  // ───────── 設定面板（本機和聯機共用） ─────────
  function stepper(key, label, val, min, max, step, unit, note) {
    return '<div class="dp-field"><span>' + esc(label) + (note ? '<small>' + esc(note) + '</small>' : '') + '</span><div class="dp-step" data-k="' + key + '" data-min="' + min + '" data-max="' + max + '" data-step="' + (step || 1) + '">' +
      '<button type="button" data-d="-1" aria-label="減少">' + ic('minus') + '</button><b>' + esc(val) + (unit ? '<small>' + unit + '</small>' : '') + '</b><button type="button" data-d="1" aria-label="增加">' + ic('plus') + '</button></div></div>';
  }
  function toggle(key, label, note, on) { return '<label class="dp-toggle"><span><b>' + esc(label) + '</b><small>' + esc(note) + '</small></span><input type="checkbox" data-k="' + key + '"' + (on ? ' checked' : '') + '><i></i></label>'; }
  // 進階設定（題目、畫具限制）預設收起來；打開過就記住（這次開著 App 的期間），重畫設定面板時不會又收回去
  var ADV = { open: false };
  function advSummary(cfg, m) {
    var a = [];
    a.push(cfg.cats && cfg.cats.length ? (cfg.cats.length > 2 ? cfg.cats.length + ' 個分類' : cfg.cats.map(DP.catZh).join('、')) : '全部題庫');
    a.push(({ mix: '混合難度', 1: '簡單', 2: '普通', 3: '困難' })[cfg.lv] || '混合難度');
    if (cfg.custom) a.push(m.fam === 'guess' ? '加入我的清單' : '自訂題目');
    var L = cfg.limit || {};
    a.push(L.brushes ? '限定 ' + L.brushes.length + ' 種筆刷' : '筆刷不限');
    if (L.colors) a.push(L.colors + ' 色');
    if (L.layers === false) a.push('不開圖層');
    return a.join(' ・ ');
  }
  function cfgHTML(cfg, o) {
    o = o || {};
    var m = E.mode(cfg.mode), s = cfg.secs, h = '';
    h += '<section class="dp-card"><div class="dp-card-h"><b>時間</b><small>秒數到了會自動交出草稿</small></div>';
    if (m.fam === 'guess') {
      h += stepper('secs.choose', '選題時間', s.choose, 5, 20, 1, '秒') + stepper('secs.draw', '畫畫時間', s.draw, 10, 240, 5, '秒') + stepper('secs.reveal', '公布答案', s.reveal, 3, 10, 1, '秒') +
        (m.rule && m.rule.solo ? stepper('rounds', '你要畫幾張', cfg.rounds, 1, 10, 1, '張') : stepper('rounds', '每人當畫家', cfg.rounds, 1, 10, 1, '次'));
    } else {
      if (m.flow === 'alt' || m.flow === 'story') h += stepper('secs.text', m.flow === 'story' ? '寫故事時間' : '文字時間', s.text, 10, 240, 5, '秒') + stepper('secs.draw', '畫畫時間', s.draw, 10, 240, 5, '秒');
      if (m.flow === 'copy') h += stepper('secs.draw', '畫畫時間', s.draw, 10, 240, 5, '秒') + stepper('peek', '偷看上一張', cfg.peek, 3, 20, 1, '秒');
      if (m.flow === 'frames') h += stepper('secs.frame', '每一幀', s.frame, 10, 240, 5, '秒') + stepper('steps', '動畫幀數', cfg.steps || 0, 0, 24, 1, cfg.steps ? '幀' : '', '0＝每人一幀') + stepper('fps', '播放速度', cfg.fps, 2, 24, 1, 'FPS');
      if (m.flow === 'panels') h += stepper('secs.panel', '每一格', s.panel, 10, 240, 5, '秒');
      if (m.endless) h += '<p class="dp-note">無限接龍沒有回合上限（最多 ' + E.LIMITS.steps + ' 頁），房主隨時可以按「收尾」一起看畫冊。</p>';
    }
    h += '</section>';
    // 角色補位常常要改，放在外面不收進「進階設定」
    if (!o.online) h += '<section class="dp-card dp-fillcard">' + toggle('ai', '人數不夠時找角色補位', '按「開始」時自動請角色坐滿最少人數', cfg.ai) + '</section>';
    var Wd = DP.words();
    h += '<details class="dp-adv" data-k="adv"' + (ADV.open ? ' open' : '') + '><summary><span><b>進階設定</b><small>' + esc(advSummary(cfg, m)) + '</small></span>' + ic('next', 'dp-i dp-advi') + '</summary>';
    h += '<section class="dp-card"><div class="dp-card-h"><b>題目</b></div>';
    if (Wd && Wd.CATS) h += '<div class="dp-sub">分類<small>沒選就是全部</small></div><div class="dp-chips" data-k="cats">' + Wd.CATS.map(function (c) { return '<button type="button" class="dp-chip' + (cfg.cats.indexOf(c.id) >= 0 ? ' on' : '') + '" data-v="' + c.id + '">' + esc(c.zh) + '</button>'; }).join('') + '</div>';
    h += '<div class="dp-field"><span>難度</span><div class="dp-seg" data-k="lv">' + LV.map(function (x) { return '<button type="button" data-v="' + x[0] + '"' + (String(cfg.lv) === String(x[0]) ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div></div>';
    h += toggle('custom', m.fam === 'guess' ? '加入我的題目清單' : '自訂題目', m.fam === 'guess' ? '題庫工坊裡打開的清單會出現在選項裡（目前 ' + DP.customWords().length + ' 個）' : '第一頁自己寫題目；關掉的話由題庫出題', cfg.custom);
    h += '</section>';
    h += '<section class="dp-card"><div class="dp-card-h"><b>畫具限制</b><small>房主決定大家能用什麼</small></div>' +
      '<div class="dp-sub">可用的筆刷<small>沒選就是全部；商城筆刷還是要買或試用</small></div><div class="dp-chips" data-k="brushes">' + C.BRUSHES.map(function (b) { var on = cfg.limit.brushes && cfg.limit.brushes.indexOf(b.id) >= 0; return '<button type="button" class="dp-chip' + (on ? ' on' : '') + '" data-v="' + b.id + '">' + esc(b.zh) + '</button>'; }).join('') + '</div>' +
      stepper('limit.colors', '色盤顏色數', cfg.limit.colors || '不限', 0, 12, 1, cfg.limit.colors ? '色' : '', '0＝不限；缺色挑戰另外指定三色') +
      toggle('limit.layers', '可以開圖層', '最多 ' + C.MAX_LAYERS + ' 層', cfg.limit.layers) + '</section></details>';
    return h;
  }
  /** 綁定設定面板：改了就呼叫 onChange(newCfg) */
  function bindCfg(box, getCfg, onChange) {
    // <details> 的 toggle 不會冒泡，用捕捉階段聽
    box.addEventListener('toggle', function (e) { if (e.target && e.target.classList && e.target.classList.contains('dp-adv')) ADV.open = e.target.open; }, true);
    box.addEventListener('click', function (e) {
      var st = e.target.closest('.dp-step [data-d]');
      if (st) {
        var wrap = st.closest('.dp-step'), k = wrap.dataset.k, cfg = JSON.parse(JSON.stringify(getCfg())), d = Number(st.dataset.d) * Number(wrap.dataset.step);
        var path = k.split('.'), obj = cfg; for (var i = 0; i < path.length - 1; i++) obj = obj[path[i]];
        var v = Number(obj[path[path.length - 1]]) || 0; v = DP.clamp(v + d, Number(wrap.dataset.min), Number(wrap.dataset.max));
        obj[path[path.length - 1]] = v; DP.sfx('tap'); onChange(E.cleanCfg(cfg)); return;
      }
      var chip = e.target.closest('.dp-chips[data-k] [data-v]');
      if (chip) {
        var group = chip.parentNode.dataset.k, cfg2 = JSON.parse(JSON.stringify(getCfg())), v2 = chip.dataset.v;
        if (group === 'cats') { var a = cfg2.cats, i2 = a.indexOf(v2); if (i2 >= 0) a.splice(i2, 1); else a.push(v2); }
        if (group === 'brushes') { var b = cfg2.limit.brushes || [], i3 = b.indexOf(v2); if (i3 >= 0) b.splice(i3, 1); else b.push(v2); cfg2.limit.brushes = b.length ? b : null; }
        DP.sfx('tap'); onChange(E.cleanCfg(cfg2)); return;
      }
      var seg = e.target.closest('.dp-seg[data-k] [data-v]');
      if (seg && seg.parentNode.dataset.k === 'lv') { var cfg3 = JSON.parse(JSON.stringify(getCfg())), lv = seg.dataset.v; cfg3.lv = lv === 'mix' ? 'mix' : Number(lv); DP.sfx('tap'); onChange(E.cleanCfg(cfg3)); }
    });
    box.addEventListener('change', function (e) {
      var k = e.target.dataset.k; if (!k || e.target.type !== 'checkbox') return;
      var cfg = JSON.parse(JSON.stringify(getCfg()));
      if (k === 'limit.layers') cfg.limit.layers = e.target.checked; else cfg[k] = e.target.checked;
      onChange(E.cleanCfg(cfg));
    });
  }
  /** 房間配置碼：可以貼給朋友，或在下一次開房時貼回來 */
  function cfgCode(cfg, seats) {
    var o = { v: 1, cfg: { mode: cfg.mode, secs: cfg.secs, rounds: cfg.rounds, steps: cfg.steps, cats: cfg.cats, lv: cfg.lv, custom: cfg.custom, ai: cfg.ai, fps: cfg.fps, peek: cfg.peek, limit: cfg.limit } };
    if (seats) o.seats = seats.map(function (s) { return { pid: s.pid, persona: s.persona || '' }; });
    var s = JSON.stringify(o);
    return 'DP1.' + btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function parseCode(code) {
    var m = /DP1\.([A-Za-z0-9_-]+)/.exec(String(code || '')); if (!m) return null;
    try {
      var b = m[1].replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '=';
      var o = JSON.parse(decodeURIComponent(escape(atob(b))));
      if (!o || !o.cfg || !E.mode(o.cfg.mode)) return null;
      return { cfg: E.cleanCfg(o.cfg), seats: Array.isArray(o.seats) ? o.seats.filter(function (s) { return s && typeof s.pid === 'string'; }).slice(0, 15) : null };
    } catch (e) { return null; }
  }
  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(function () { return true; }, function () { return false; });
    return Promise.resolve(false);
  }

  // ───────── 本機房間 ─────────
  DP.SCREENS.room = function (p) {
    var R = loadRoom(p.mode || 'classic'), people = [], byId = {}, loading = true;
    function mode() { return E.mode(R.mode); }
    function seatPeople() { return (R.seats || []).map(function (s) { return { s: s, person: byId[s.pid] }; }).filter(function (x) { return x.person; }); }
    function paint() {
      var m = mode(), list = seatPeople(), n = 1 + list.length, need = Math.max(0, m.min - n);
      view().innerHTML = DP.head('開房間', { kicker: m.fam === 'guess' ? '你畫我猜' : '畫畫傳話', right: '<div class="dp-hbtns"><button type="button" class="dp-ib" data-a="code" aria-label="複製或貼上房間配置">' + ic('copy') + '</button></div>' }) +
        '<div class="dp-room dp-lroom"><div class="dp-rmain">' +
        '<div class="dp-pickrow"><button type="button" class="dp-modepick t-' + ((DP.ART && DP.ART.TINT[m.id]) || 'pink') + '" data-a="mode">' + DP.art(m.id, 'md') + '<span><small>玩法 ・ 點一下換</small><b>' + esc(m.zh) + '</b><em>' + esc(m.desc) + '</em></span>' + ic('next') + '</button>' +
          '<button type="button" class="dp-ib dp-howbtn" data-a="howto" aria-label="怎麼玩：' + esc(m.zh) + '">' + ic('info') + '</button></div>' +
        (DP.tips().howto ? '' : '<div class="dp-tip">' + DP.art('bulb', 'sm') + '<p>第一次玩？先花半分鐘看看<span class="dp-nw">「' + esc(m.zh) + '」</span>怎麼玩。</p><button type="button" class="dp-btn sm" data-a="howto">看怎麼玩</button><button type="button" class="dp-ib sm" data-a="tipx" aria-label="不用了，收起提示">' + ic('close') + '</button></div>') +
        '<section class="dp-card"><div class="dp-card-h"><b>玩家</b><small>' + n + ' / ' + m.max + ' 人 ・ 最少 ' + m.min + ' 人</small></div>' +
          '<div class="dp-seats">' +
            '<div class="dp-seat me" style="' + DP.pcs(0) + '">' + DP.face(DP.ME, 52) + '<b>' + esc(DP.ME.name) + '</b><small>你 ・ 房主</small></div>' +
            list.map(function (x, i) { var pe = AI.PERSONA[x.s.persona] || AI.PERSONA[AI.personaFor(x.person)]; return '<button type="button" class="dp-seat" data-a="seat" data-i="' + i + '" style="' + DP.pcs(i + 1) + '">' + DP.face({ ai: true, person: x.person, name: x.person.name }, 52) + '<b>' + esc(x.person.name) + '</b><small>' + esc(pe ? pe.zh : '') + (x.s.persona ? '' : ' ・ 依個性') + (DP.SET.mute[x.s.pid] ? ' ・ 靜音' : '') + '</small><em class="dp-tag">AI</em></button>'; }).join('') +
            (n < m.max ? '<button type="button" class="dp-seat add" data-a="add">' + ic('plus') + '<b>加角色</b><small>' + (loading ? '讀取角色中…' : people.length + ' 位可以邀請') + '</small></button>' : '') +
          '</div>' +
          (need ? '<p class="dp-warn">' + (R.cfg.ai ? '還差 ' + need + ' 人，開始時會請角色補位。' : '還差 ' + need + ' 人才能開始。') + '</p>' : '') +
          (m.needAI ? '<p class="dp-note">AI 異想世界會把真人和角色交錯排，一頁人、一頁 AI。</p>' : '') +
          (DP.BG && DP.BG.castInfo && DP.BG.castInfo.fallback && !loading ? '<p class="dp-note">讀不到你的角色庫，先用六位內建角色。</p>' : '') +
        '</section>' +
        '<div class="dp-aiwrap">' + DP.aiChip() + '</div></div>' +
        '<div class="dp-cfg">' + cfgHTML(R.cfg) + '</div>' +
        '<div class="dp-startbar"><button type="button" class="dp-btn pri big" data-a="start">' + ic('play') + '開始</button>' +
          (need ? '<p class="dp-startwhy">' + (R.cfg.ai ? '人數不夠：開始時會請 ' + need + ' 位角色補位' : '還差 ' + need + ' 人') + '</p>' : '') + '</div>' +
        '</div>';
      DP.hydrate(view());
    }
    // 這個畫面自己的容器：設定面板的事件掛在這裡，離開畫面就跟著消失
    var scr = document.createElement('div'); scr.className = 'dp-scr'; DP.view().appendChild(scr);
    function view() { return scr; }
    DP.cast().then(function (a) {
      loading = false; people = a; byId = {}; a.forEach(function (x) { byId[x.id] = x; });
      if (!R.seats) {
        // 第一次：先請幾位角色入座（看玩法的最少人數，最多 5 位）
        var m = mode(), k = Math.min(people.length, Math.max(m.min - 1, m.fam === 'guess' ? 3 : 5));
        R.seats = people.slice(0, k).map(function (x) { return { pid: x.id, persona: '' }; });
      }
      R.seats = R.seats.filter(function (s) { return byId[s.pid]; });
      paint();
    });
    paint();
    bindCfg(view(), function () { return R.cfg; }, function (cfg) { R.cfg = cfg; saveRoom(R); var y = DP.view().scrollTop; paint(); DP.view().scrollTop = y; });

    function pickMode() {
      function block(title, arr) { return '<div class="dp-sub">' + title + '</div><div class="dp-modegrid">' + arr.map(function (m) { return '<button type="button" class="dp-mode t-' + ((DP.ART && DP.ART.TINT[m.id]) || 'pink') + (m.id === R.mode ? ' on' : '') + '" data-m="' + m.id + '">' + DP.art(m.id, 'sm') + '<span class="dp-mode-t"><b>' + esc(m.zh) + '</b><small>' + esc(m.desc) + '</small><em>' + m.min + '–' + m.max + ' 人</em></span></button>'; }).join('') + '</div>'; }
      var s = DP.sheet(block('畫畫傳話', E.CHAIN) + block('你畫我猜', E.GUESS), { title: '換玩法', wide: true });
      s.el.onclick = function (e) {
        var b = e.target.closest('[data-m]'); if (!b) return;
        var keep = R.seats, want = R.want; R = loadRoom(b.dataset.m); R.seats = keep; R.want = want;
        var m = mode(); if (R.seats.length > m.max - 1) R.seats = R.seats.slice(0, m.max - 1);
        saveRoom(R); s.close(); DP.sfx('page'); paint();
      };
    }
    function addPeople() {
      var m = mode(), used = {}; (R.seats || []).forEach(function (s) { used[s.pid] = 1; });
      var room = m.max - 1 - R.seats.length;
      if (!people.length) { DP.toast(loading ? '角色還在讀取' : '沒有可以邀請的角色'); return; }
      var s = DP.sheet('<p class="dp-note">還可以再請 ' + room + ' 位。點一下加入或請離。</p><div class="dp-people">' + people.map(function (x) {
        return '<button type="button" class="dp-person' + (used[x.id] ? ' on' : '') + '" data-id="' + esc(x.id) + '">' + DP.face({ ai: true, person: x, name: x.name }, 44) + '<span><b>' + esc(x.name) + '</b><small>' + esc(x.occupation || x.tagline || (x.persona || '').slice(0, 24)) + '</small></span>' + ic('check', 'dp-i ck') + '</button>';
      }).join('') + '</div>', { title: '邀請角色', wide: true, onClose: paint });
      s.el.onclick = function (e) {
        var b = e.target.closest('[data-id]'); if (!b) return;
        var id = b.dataset.id, i = R.seats.findIndex(function (x) { return x.pid === id; });
        if (i >= 0) { R.seats.splice(i, 1); b.classList.remove('on'); }
        else { if (R.seats.length >= m.max - 1) { DP.toast('這個玩法最多 ' + m.max + ' 人'); return; } R.seats.push({ pid: id, persona: '' }); b.classList.add('on'); DP.sfx('join'); }
        saveRoom(R);
        var note = $('.dp-note', s.el); if (note) note.textContent = '還可以再請 ' + (m.max - 1 - R.seats.length) + ' 位。點一下加入或請離。';
      };
    }
    function editSeat(i) {
      var x = seatPeople()[i]; if (!x) return;
      var auto = AI.personaFor(x.person), cur = x.s.persona || '';
      var s = DP.sheet('<div class="dp-seathead">' + DP.face({ ai: true, person: x.person, name: x.person.name }, 56) + '<div><b>' + esc(x.person.name) + '</b><small>' + esc((x.person.persona || x.person.tagline || '').slice(0, 60)) + '</small></div></div>' +
        '<div class="dp-sub">遊戲個性<small>決定畫風、猜得多快、多敢猜</small></div><div class="dp-personas">' +
        '<button type="button" class="dp-pers' + (cur ? '' : ' on') + '" data-p="">依角色個性<small>' + esc(AI.PERSONA[auto].zh) + '</small></button>' +
        AI.PERSONAS.map(function (pe) { return '<button type="button" class="dp-pers' + (cur === pe.id ? ' on' : '') + '" data-p="' + pe.id + '">' + esc(pe.zh) + '<small>' + esc(pe.tag) + '</small></button>'; }).join('') + '</div>' +
        '<label class="dp-toggle"><span><b>靜音這位角色</b><small>不顯示它在遊戲裡說的話</small></span><input type="checkbox" data-k="mute"' + (DP.SET.mute[x.s.pid] ? ' checked' : '') + '><i></i></label>' +
        '<div class="dp-row end"><button type="button" class="dp-btn bad ghost" data-k="kick">請離座位</button></div>', { title: '座位設定', onClose: paint });
      s.el.onclick = function (e) {
        var b = e.target.closest('[data-p],[data-k]'); if (!b) return;
        if (b.dataset.p != null) { x.s.persona = b.dataset.p; saveRoom(R); $$('.dp-pers', s.el).forEach(function (n) { n.classList.toggle('on', n === b); }); DP.sfx('tap'); }
        else if (b.dataset.k === 'kick') { R.seats.splice(R.seats.indexOf(x.s), 1); saveRoom(R); s.close(); }
      };
      s.el.onchange = function (e) { if (e.target.dataset.k === 'mute') { if (e.target.checked) DP.SET.mute[x.s.pid] = 1; else delete DP.SET.mute[x.s.pid]; DP.saveSet(); } };
    }
    function codeSheet() {
      var code = cfgCode(R.cfg, R.seats);
      var s = DP.sheet('<p class="dp-note">房間配置碼記著玩法、時間、題庫和畫具限制（還有座位上的角色）。貼給朋友，或下次開房時貼回來。</p><textarea class="dp-in code" rows="3" readonly>' + esc(code) + '</textarea>' +
        '<div class="dp-row"><button type="button" class="dp-btn" data-k="copy">' + ic('copy') + '複製配置</button><button type="button" class="dp-btn" data-k="paste">' + ic('paste') + '貼上配置</button></div>', { title: '房間配置' });
      s.el.onclick = function (e) {
        var b = e.target.closest('[data-k]'); if (!b) return;
        if (b.dataset.k === 'copy') copyText(code).then(function (ok) { if (ok) DP.toast('複製好了'); else { var t = $('textarea', s.el); t.focus(); t.select(); DP.toast('已經選好了，用系統的複製'); } });
        if (b.dataset.k === 'paste') {
          DP.prompt('貼上配置', { area: true, ph: 'DP1.…', ok: '套用', max: 4000 }).then(function (v) {
            if (v == null) return;
            var o = parseCode(v); if (!o) { DP.toast('看不懂這個配置碼'); return; }
            R.mode = o.cfg.mode; R.cfg = o.cfg;
            if (o.seats) { var m = mode(); R.seats = o.seats.filter(function (x) { return byId[x.pid]; }).slice(0, m.max - 1); }
            saveRoom(R); paint(); DP.toast('套用好了' + (o.seats && o.seats.some(function (x) { return !byId[x.pid]; }) ? '（有些角色這裡沒有）' : ''));
          });
        }
      };
    }
    function start() {
      var m = mode(), list = seatPeople().slice(0, m.max - 1), n = 1 + list.length;
      if (n < m.min) {
        if (!R.cfg.ai) { DP.toast('還差 ' + (m.min - n) + ' 人，或打開「找角色補位」'); return; }
        var used = {}; list.forEach(function (x) { used[x.person.id] = 1; });
        var pool = people.filter(function (x) { return !used[x.id]; });
        while (n < m.min && pool.length) { var pk = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]; list.push({ s: { pid: pk.id, persona: '' }, person: pk, filler: true }); n++; }
        if (n < m.min) { DP.toast('角色不夠，還差 ' + (m.min - n) + ' 人'); return; }
      }
      if (m.needAI && !list.length) { DP.toast('AI 異想世界要有角色一起玩'); return; }
      var seats = [{ id: 'me', name: DP.ME.name, avatar: DP.ME.avatar, ai: false, me: true }].concat(list.map(function (x) {
        var st = DP.aiSeat(x.person, x.s.persona || ''); st.mute = !!DP.SET.mute[x.person.id]; st.filler = !!x.filler; return st;
      }));
      var cfg = JSON.parse(JSON.stringify(R.cfg)); cfg.seats = seats.length;
      if (m.fam === 'guess' && cfg.custom) cfg.words = DP.customWords();
      saveRoom(R);
      DP.sfx('start'); DP.buzz(12);
      DP.show(m.fam === 'guess' ? 'guess' : 'chain', { cfg: cfg, seats: seats }, { replace: false });
    }
    view().onclick = function (e) {
      var b = e.target.closest('[data-a]'); if (!b) return;
      var a = b.dataset.a;
      if (a === 'back') { DP.back(); return; }
      DP.sfx('tap');
      if (a === 'mode') pickMode();
      else if (a === 'add') addPeople();
      else if (a === 'seat') editSeat(Number(b.dataset.i));
      else if (a === 'code') codeSheet();
      else if (a === 'howto') { DP.howto(R.mode); var tp = $('.dp-tip', view()); if (tp) tp.remove(); }
      else if (a === 'tipx') { DP.tipDone('howto'); var tp2 = $('.dp-tip', view()); if (tp2) tp2.remove(); }
      else if (a === 'aisetup') DP.BG.setup();
      else if (a === 'start') start();
    };
  };

  DP.room = { cfgHTML: cfgHTML, bindCfg: bindCfg, cfgCode: cfgCode, parseCode: parseCode, copyText: copyText, loadRoom: loadRoom, saveRoom: saveRoom };
})();
