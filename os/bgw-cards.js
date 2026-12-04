/* 餘溫・桌遊工坊 — 卡牌分頁（os/bgw-cards.js）
 * 上面一排是這副牌真的卡面（BGCards.render），點一張就在下面編。
 * 編輯器：即時預覽（BGCards.mount，可以拖曳看反光）、尺寸預設、三種材質（全息雷射、浮雕燙金、透明琉璃；其餘 14 種「研究中」）、
 * 14 個資料欄位分四組（身分／代價與數值／效果／牌組），技能綁一條規則或建立新規則（跳到規則分頁），BGCards.validate 的錯誤就地顯示。
 */
(function (root) {
  'use strict';
  var W = root.BGWorkshop, U = root.BGUI, N = root.BGNodes, C = function () { return root.BGCards || null; };
  var esc = U.esc, icon = U.icon;
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }

  var K = W.tabs.cards = { keepScroll: true };
  var app, el, sel = null, group = 'who', ctl = null, thumbs = {};
  var GROUPS = [['who', '身分'], ['cost', '代價與數值'], ['effect', '效果'], ['deck', '牌組與外觀']];

  K.mount = function (m, a) {
    app = a; el = m;
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
    app.on('open', function () { sel = null; thumbs = {}; dispose(); });
  };
  K.show = function () { render(); };
  K.hide = function () { if (ctl) ctl.park(); };
  K.park = K.hide;
  K.unpark = function () { if (ctl && app.tab === 'cards') ctl.unpark(); };
  K.reset = function () { sel = null; thumbs = {}; dispose(); };
  K.update = function (reason) {
    if (!el || !app.project()) return;
    if (reason === 'validate') { paintShelf(); return; }
    if (sel && !W.model.card(app.project(), sel)) sel = null;
    paintShelf(); paintEditor(true);
  };
  K.focus = function (at) { if (at && at.cardId) { sel = at.cardId; render(); var e2 = el.querySelector('#bgw-ced'); if (e2) e2.scrollIntoView({ block: 'start' }); } };
  function dispose() { if (ctl) { try { ctl.dispose(); } catch (e) { /* 略過 */ } ctl = null; } }

  function render() {
    var p = app.project();
    if (!p) { el.innerHTML = U.state({ kind: 'empty', title: '先打開一份企劃', text: '卡牌屬於一份企劃。回到「企劃」從模板複製一份。', action: '去企劃', actionId: 'go-project' }); return; }
    if (!C()) { el.innerHTML = U.state({ kind: 'error', title: '卡牌模組沒有載入', text: '重新整理一次看看。' }); return; }
    if (!sel || !W.model.card(p, sel)) sel = ((p.cards || [])[0] || {}).id || null;
    dispose();
    el.innerHTML = '<div class="bgw-cards"><div class="bgw-shelf-h"><h1 class="bgw-rtitle">卡牌</h1><span class="bg-small" id="bgw-cn"></span></div>' +
      '<div class="bgw-shelf" id="bgw-shelf" role="listbox" aria-label="這副牌"></div><div id="bgw-ced"></div></div>';
    paintShelf(); paintEditor(false);
  }
  function cname(c) { return W.model.nameOf(c.name) || c.id; }
  function paintShelf() {
    var box = el.querySelector('#bgw-shelf'); if (!box) return;
    var p = app.project(), cards = p.cards || [], total = 0;
    cards.forEach(function (c) { total += c.count === undefined ? 1 : c.count | 0; });
    var n = el.querySelector('#bgw-cn'); if (n) n.textContent = cards.length + ' 種・這副牌共 ' + total + ' 張';
    var keep = {};
    var html = cards.map(function (c) {
      var mk = app.marks.cards[c.id] || [], ne = mk.filter(function (x) { return x.kind === 'error'; }).length;
      return '<button type="button" class="bgw-cthumb' + (c.id === sel ? ' is-sel' : '') + '" role="option" aria-selected="' + (c.id === sel) + '" data-card="' + esc(c.id) + '" aria-label="' + esc(cname(c)) + '・' + (c.count === undefined ? 1 : c.count) + ' 張' + (ne ? '・' + ne + ' 個錯誤' : '') + '">' +
        '<span class="bgw-cthumb-img" data-img="' + esc(c.id) + '"></span><b>' + esc(cname(c)) + '</b><small>×' + (c.count === undefined ? 1 : c.count) + '</small>' + (ne ? '<i class="bgw-dot" aria-hidden="true"></i>' : '') + '</button>';
    }).join('') + '<button type="button" class="bgw-cthumb is-new" data-a="card-add"><span class="bgw-cthumb-img">' + icon('plus') + '</span><b>新增卡牌</b><small>空白一張</small></button>';
    box.innerHTML = html;
    cards.forEach(function (c) {
      var sp = box.querySelector('[data-img="' + c.id + '"]'); if (!sp) return;
      var key = JSON.stringify(c);
      if (!thumbs[c.id] || thumbs[c.id].key !== key) { try { var cv = C().render(c, { project: p, px: 168 }); thumbs[c.id] = { key: key, cv: cv }; } catch (e) { thumbs[c.id] = { key: key, cv: null }; } }
      keep[c.id] = 1;
      if (thumbs[c.id].cv) sp.appendChild(thumbs[c.id].cv);
    });
    Object.keys(thumbs).forEach(function (k) { if (!keep[k]) delete thumbs[k]; });
  }

  // ───────── 編輯器 ─────────
  function paintEditor(soft) {
    var box = el.querySelector('#bgw-ced'); if (!box) return;
    var p = app.project(), c = W.model.card(p, sel);
    if (!c) { dispose(); box.innerHTML = U.state({ kind: 'empty', title: '這副牌還是空的', text: '新增一張卡牌：選類型、寫效果、綁一條規則，它就會在棋盤上真的發生。', action: '新增卡牌', actionId: 'card-add' }); return; }
    var v = C().validate(c, p), mk = (app.marks.cards[c.id] || []);
    var errs = v.errors.concat(mk.filter(function (x) { return x.kind === 'error'; }).map(function (x) { return { msg: x.msg, path: '$.' + (x.at.field || '') }; }));
    var warns = v.warnings.concat(mk.filter(function (x) { return x.kind === 'warn'; }).map(function (x) { return { msg: x.msg, path: '$.' + (x.at.field || '') }; }));
    function errFor(f) { var e = errs.filter(function (x) { return String(x.path || '').replace(/^\$\.?/, '').split(/[.[]/)[0] === f; })[0]; return e ? e.msg : ''; }
    var stage = box.querySelector('#bgw-cstage');
    var keepStage = soft && stage && ctl && box.getAttribute('data-card') === c.id;
    var head = '<div class="bgw-ced-top"><div class="bgw-cstage" id="bgw-cstage" aria-label="卡牌預覽：用手指或滑鼠在卡面上拖曳，看反光怎麼變"></div>' +
      '<div class="bgw-cside"><p class="bgw-cside-name">' + esc(cname(c)) + '</p><p class="bg-small">' + esc((C().TYPES[c.type] || {}).zh || c.type) + '・' + esc(c.id) + '</p>' +
      '<p class="bgw-hint">在卡面上拖曳，看反光</p><div class="bgw-cside-a">' +
      '<button type="button" class="bg-ic" data-a="card-dup" aria-label="複製這張卡">' + icon('cards') + '</button>' +
      '<button type="button" class="bg-ic" data-a="card-left" aria-label="往前移">' + icon('back') + '</button>' +
      '<button type="button" class="bg-ic" data-a="card-right" aria-label="往後移">' + icon('chevron') + '</button>' +
      '<button type="button" class="bg-ic bgw-ic-danger" data-a="card-del" aria-label="刪除這張卡">' + icon('trash') + '</button></div></div></div>';
    var looks = C().LOOKS, sizes = C().SIZES;
    var lookRow = '<div class="bg-field bgw-field"><span>材質<small>反光會跟著指標</small></span>' + W.ui.chips('look', looks.filter(function (l) { return l.status === 'ok'; }).map(function (l) { return { id: l.id, zh: l.zh }; }), c.look || 'emboss-gold', { label: '材質' }) +
      '<div class="bgw-planned" role="group" aria-label="研究中的材質">' + U.tag('research') + looks.filter(function (l) { return l.status !== 'ok'; }).map(function (l) { return '<span class="bgw-chip is-planned is-static">' + esc(l.zh) + '</span>'; }).join('') + '</div></div>';
    var sizeRow = '<div class="bg-field bgw-field"><span>尺寸</span>' + W.ui.chips('size', sizes.filter(function (s) { return s.status === 'ok'; }).map(function (s) { return { id: s.id, zh: s.zh + (s.w ? ' ' + s.w + '×' + s.h : '') }; }), c.size || 'standard', { label: '尺寸' }) +
      (c.size === 'digital' ? '<div class="bgw-2col" style="margin-top:8px">' + W.ui.field('寬（像素）', '<input class="bg-input" type="number" min="64" max="4096" data-cf="px.w" data-t="int" value="' + esc((c.px || {}).w || 600) + '">') + W.ui.field('高（像素）', '<input class="bg-input" type="number" min="64" max="4096" data-cf="px.h" data-t="int" value="' + esc((c.px || {}).h || 840) + '">') + '</div>' : '') +
      '<div class="bgw-planned" role="group" aria-label="研究中的尺寸">' + U.tag('research') + sizes.filter(function (s) { return s.status !== 'ok'; }).map(function (s) { return '<span class="bgw-chip is-planned is-static">' + esc(s.zh) + '</span>'; }).join('') + '</div></div>';
    var sum = errs.length ? '<ul class="bgw-mk is-err">' + errs.slice(0, 4).map(function (x) { return '<li><span class="bgw-mk-row">' + icon('warn') + '<span>' + esc(x.msg) + '</span></span></li>'; }).join('') + '</ul>' : warns.length ? '<ul class="bgw-mk">' + warns.slice(0, 2).map(function (x) { return '<li><span class="bgw-mk-row">' + icon('info') + '<span>' + esc(x.msg) + '</span></span></li>'; }).join('') + '</ul>' : '';
    var seg = '<div class="bg-seg bgw-cseg wk-cap-soft" data-wk-capsule="bgw-cseg" role="tablist" aria-label="卡牌資料分組">' + GROUPS.map(function (g) { return '<button type="button" class="bg-seg-tab" role="tab" data-a="grp" data-g="' + g[0] + '" aria-selected="' + (g[0] === group) + '">' + g[1] + '</button>'; }).join('') + '</div>';
    var form = '<div class="bgw-form bgw-cform" role="tabpanel">' + groupForm(p, c, errFor) + '</div>';
    if (keepStage) {
      box.querySelector('#bgw-cmid').innerHTML = sum + lookRow + sizeRow;
      box.querySelector('#bgw-cform-wrap').innerHTML = seg + form;
      var sn = box.querySelector('.bgw-cside-name'); if (sn) sn.textContent = cname(c);
      try { ctl.update(clone(c)); } catch (e) { /* 略過 */ }
      return;
    }
    dispose();
    box.setAttribute('data-card', c.id);
    box.innerHTML = head + '<div id="bgw-cmid">' + sum + lookRow + sizeRow + '</div><div id="bgw-cform-wrap">' + seg + form + '</div>';
    try { ctl = C().mount(box.querySelector('#bgw-cstage'), clone(c), { tilt: true, project: p }); } catch (e) { box.querySelector('#bgw-cstage').innerHTML = '<p class="bg-small">預覽畫不出來：' + esc(e.message) + '</p>'; }
  }
  function opts(list, cur0) { return list.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (x[0] === cur0 ? ' selected' : '') + (x[2] ? ' disabled' : '') + '>' + esc(x[1]) + '</option>'; }).join(''); }
  function inp(path, val, o) { o = o || {}; return '<input class="bg-input" ' + (o.int ? 'type="number" inputmode="numeric" step="1"' : 'type="text"') + ' data-cf="' + path + '" data-t="' + (o.int ? 'int' : o.tags ? 'tags' : o.ids ? 'ids' : 'text') + '" value="' + esc(val == null ? '' : val) + '"' + (o.max ? ' maxlength="' + o.max + '"' : '') + (o.min != null ? ' min="' + o.min + '"' : '') + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + ' autocomplete="off">'; }
  function groupForm(p, c, errFor) {
    var F = W.ui.field, TY = C().TYPES;
    if (group === 'who') {
      var types = Object.keys(TY).map(function (k) { var t = TY[k]; return [k, t.zh + (t.board ? (t.slice ? '・會改變棋盤' : '・棋盤效果研究中') : '')]; });
      var fac = c.faction || {};
      // 相剋用點選的（這副牌裡出現過的陣營），不叫人打 id
      var facs = []; (p.cards || []).forEach(function (x) { var f = x && x.faction && x.faction.id; if (f && facs.indexOf(f) < 0) facs.push(f); });
      (fac.beats || []).concat(fac.weakTo || []).forEach(function (f) { if (facs.indexOf(f) < 0) facs.push(f); });
      var others = facs.filter(function (f) { return f !== fac.id; });
      var facChips = function (key, list) {
        list = list || [];
        return others.length ? '<div class="bgw-chips">' + others.map(function (f) { var on = list.indexOf(f) >= 0; return '<button type="button" class="bgw-chip' + (on ? ' is-on' : '') + '" data-a="fac-toggle" data-k="' + key + '" data-f="' + esc(f) + '" aria-pressed="' + on + '">' + esc(f) + '</button>'; }).join('') + '</div>'
          : '<p class="bgw-hint">別張卡設了陣營之後，這裡就能點選。</p>';
      };
      return F('① 卡牌 ID', inp('id', c.id, { max: 48 }), { hint: '小寫英數字與底線', err: errFor('id') }) +
        '<div class="bgw-2col">' + F('② 卡名（中文）', inp('name.zh-Hant', isObj(c.name) ? c.name['zh-Hant'] : c.name, { max: 80 }), { err: errFor('name') }) + F('卡名（English）', inp('name.en', isObj(c.name) ? c.name.en : '', { max: 80, ph: '可以不填' })) + '</div>' +
        F('③ 類型', '<select class="bg-input bgw-select" data-cf="type" data-t="text">' + opts(types, c.type) + '</select>', { err: errFor('type'), hint: (TY[c.type] && TY[c.type].effect) || '' }) +
        '<div class="bgw-2col">' + F('④ 陣營', inp('faction.id', fac.id || '', { max: 48, ph: 'rose' }), { err: errFor('faction'), hint: '小寫英文，同陣營的卡寫一樣的' }) + F('⑤ 稀有度', '<select class="bg-input bgw-select" data-cf="rarity" data-t="text">' + opts([['', '（不設）']].concat((p.rarities || []).map(function (r) { return [r.id, r.name + (r.weight ? '・權重 ' + r.weight : '')]; })), c.rarity || '') + '</select>', { err: errFor('rarity') }) + '</div>' +
        F('剋制哪些陣營', facChips('beats', fac.beats)) + F('被哪些陣營剋', facChips('weakTo', fac.weakTo)) +
        '<p class="bgw-hint">稀有度只是這副牌裡的出現權重，不是付費抽獎。</p>';
    }
    if (group === 'cost') {
      var res = (p.resources || []).map(function (r) { return [r.id, r.name]; });
      return '<div class="bg-field bgw-field"><span>⑥ 費用<small>打出時要付的資源</small></span><ul class="bgw-kv">' + (c.cost || []).map(function (x, i) {
        return '<li><select class="bg-input bgw-select" data-cf="cost.' + i + '.res" data-t="text" aria-label="資源">' + opts(res, x.res) + '</select><input class="bg-input" type="number" min="0" inputmode="numeric" data-cf="cost.' + i + '.amount" data-t="int" value="' + esc(x.amount) + '" aria-label="數量"><button type="button" class="bgw-mini" data-a="cost-del" data-i="' + i + '" aria-label="拿掉這項費用">' + icon('close') + '</button></li>';
      }).join('') + '</ul><button type="button" class="bgw-mini is-add" data-a="cost-add">' + icon('plus') + '加一項費用</button>' + (errFor('cost') ? '<em class="bgw-err">' + esc(errFor('cost')) + '</em>' : '') + '</div>' +
        '<div class="bg-field bgw-field"><span>⑦ 數值<small>任意新增；規則用「這張牌的數值 名稱」讀</small></span><ul class="bgw-kv">' + Object.keys(c.stats || {}).map(function (k) {
          return '<li><input class="bg-input" type="text" data-cf="statkey" data-k="' + esc(k) + '" data-t="text" value="' + esc(k) + '" aria-label="數值名稱"><input class="bg-input" type="number" inputmode="numeric" data-cf="stats.' + esc(k) + '" data-t="int" value="' + esc(c.stats[k]) + '" aria-label="' + esc((C().STAT_ZH[k] || k)) + '"><button type="button" class="bgw-mini" data-a="stat-del" data-k="' + esc(k) + '" aria-label="拿掉 ' + esc(k) + '">' + icon('close') + '</button></li>';
        }).join('') + '</ul><button type="button" class="bgw-mini is-add" data-a="stat-add">' + icon('plus') + '加一個數值</button>' + (errFor('stats') ? '<em class="bgw-err">' + esc(errFor('stats')) + '</em>' : '') + '</div>';
    }
    if (group === 'effect') {
      var rules = (p.rules || []).filter(function (r) { var t = W.model.node(r, r.trigger); return t && t.type === 'on.cardPlayed'; });
      var other = (p.rules || []).filter(function (r) { return rules.indexOf(r) < 0; });
      var sk = c.skill || {}, dur = c.duration || { kind: 'instant' }, vis = c.visibility || { kind: 'owner' };
      var bound = sk.ruleRef && W.model.rule(p, sk.ruleRef);
      return '<div class="bg-field bgw-field"><span>⑧ 技能：綁定的規則<small>打出這張牌時跑哪一條</small></span>' +
        '<select class="bg-input bgw-select" data-cf="skill.ruleRef" data-t="text">' + '<option value="">（還沒綁）</option>' + (rules.length ? '<optgroup label="打出卡牌時的規則">' + opts(rules.map(function (r) { return [r.id, r.name]; }), sk.ruleRef) + '</optgroup>' : '') + (other.length ? '<optgroup label="其他規則">' + opts(other.map(function (r) { return [r.id, r.name]; }), sk.ruleRef) + '</optgroup>' : '') + '</select>' +
        '<div class="bgw-skill-a">' + (bound ? '<button type="button" class="bg-btn is-small" data-a="rule-open">' + icon('rules') + '打開「' + esc(bound.name.slice(0, 14)) + '」</button>' : '') + '<button type="button" class="bg-btn is-small is-ghost" data-a="rule-new">' + icon('plus') + '為這張牌建立新規則</button></div>' +
        (bound ? '<p class="bgw-hint bgw-skill-say">' + esc(skillSay(p, bound)) + '</p>' : '') + (errFor('skill') ? '<em class="bgw-err">' + esc(errFor('skill')) + '</em>' : '') + '</div>' +
        W.ui.field('技能說明（印在卡面上）', '<textarea class="bg-input bgw-ta" data-cf="skill.text" data-t="text" maxlength="200" rows="2">' + esc(sk.text || '') + '</textarea>') +
        '<div class="bg-field bgw-field"><span>⑨ 觸發時機</span>' + W.ui.chips('timing', Object.keys(C().TIMINGS).map(function (k) { return { id: k, zh: C().TIMINGS[k] }; }), c.timing || 'onPlay') + '</div>' +
        '<div class="bg-field bgw-field"><span>⑩ 使用目標</span>' + W.ui.chips('target', Object.keys(C().TARGETS).map(function (k) { return { id: k, zh: C().TARGETS[k] }; }), (c.target || {}).kind || 'none') + '</div>' +
        '<div class="bg-field bgw-field"><span>⑪ 持續時間</span>' + W.ui.chips('duration', [{ id: 'instant', zh: '即時' }, { id: 'turns', zh: '指定回合' }, { id: 'permanent', zh: '永久' }], dur.kind) +
        (dur.kind === 'turns' ? '<div style="margin-top:8px">' + W.ui.field('幾個回合', '<input class="bg-input" type="number" min="1" max="99" data-cf="duration.n" data-t="int" value="' + esc(dur.n || 1) + '">') + '</div>' : '') + '</div>' +
        '<p class="bgw-hint">時機、目標、持續時間是給玩家看的標示；真正發生什麼，由綁定的規則決定（「打開」它就能改）。</p>';
    }
    // deck
    var vis0 = c.visibility || { kind: 'owner' }, art = c.art || { kind: 'procedural', seed: 1 };
    var blds = root.BGBoard3D && root.BGBoard3D.ASSETS ? root.BGBoard3D.ASSETS.filter(function (a) { return a.kind === 'bld'; }) : null;
    return '<div class="bgw-2col">' + W.ui.field('⑫ 數量限制（每副牌最多）', '<input class="bg-input" type="number" min="0" max="64" data-cf="limit.perDeck" data-t="int" value="' + esc((c.limit || {}).perDeck == null ? '' : c.limit.perDeck) + '">', { err: errFor('limit') }) +
      W.ui.field('這副牌放幾張', '<input class="bg-input" type="number" min="0" max="64" data-cf="count" data-t="int" value="' + esc(c.count == null ? 1 : c.count) + '">', { err: errFor('count') }) + '</div>' +
      '<div class="bg-field bgw-field"><span>⑬ 可見性<small>拿在手上時誰看得到牌面</small></span>' + W.ui.chips('vis', [{ id: 'public', zh: '公開' }, { id: 'owner', zh: '私人' }, { id: 'seats', zh: '指定玩家' }], vis0.kind) +
      (vis0.kind === 'seats' ? '<div class="bgw-chips" style="margin-top:8px">' + (p.seats.list || []).map(function (s) { var on = (vis0.seats || []).indexOf(s.id) >= 0; return '<button type="button" class="bgw-chip' + (on ? ' is-on' : '') + '" data-a="vis-seat" data-s="' + esc(s.id) + '" aria-pressed="' + on + '">' + esc(s.name) + '</button>'; }).join('') + '</div>' : '') + '</div>' +
      W.ui.field('⑭ 特殊標籤（逗號分隔：元素、職業、系列、收藏套組）', inp('tags', (c.tags || []).join('、'), { tags: true, ph: '冬、燈、薔薇夜宴' })) +
      '<div class="bg-field bgw-field"><span>卡圖</span>' + W.ui.chips('artkind', [{ id: 'procedural', zh: '程序化插畫' }, { id: 'asset', zh: '建築模型' }], art.kind === 'asset' ? 'asset' : 'procedural') +
      (art.kind === 'asset' ? (blds ? '<select class="bg-input bgw-select" style="margin-top:8px" data-cf="art.assetRef" data-t="text">' + opts(blds.map(function (a) { return [a.key, a.name]; }), art.assetRef) + '</select>' : '<p class="bgw-hint">建築清單跟著 3D 模型載入（打開一次「棋盤」分頁就有）。</p>') :
        '<button type="button" class="bg-btn is-small is-ghost" style="margin-top:8px" data-a="reroll">' + icon('replay') + '換一張插畫（第 ' + (art.seed || 1) + ' 號）</button>') +
      '<small class="bgw-hint">上傳自己的圖：研究中</small></div>' +
      W.ui.field('小字（風味文字）', '<textarea class="bg-input bgw-ta" data-cf="flavor" data-t="text" maxlength="200" rows="2">' + esc(c.flavor || '') + '</textarea>');
  }
  function skillSay(p, r) {
    var b = W.text.blocks(r, p, app.names());
    return '當' + b.trigger.text + '：' + b.flow.slice(0, 4).map(function (s) { return s.text; }).join('，') + (b.flow.length > 4 ? '…' : '');
  }

  // ───────── 事件 ─────────
  function edit(label, fn) { var id = sel; return app.edit(label, function (q) { return fn(q, id); }); }
  function setF(path, val, label) { return edit(label || '改卡牌', function (q, id) { W.ops.cardSet(q, id, path, val); }); }
  function onClick(e) {
    var b = e.target.closest('button'); if (!b || !el.contains(b)) return;
    var a = b.getAttribute('data-a'), p = app.project(), c = W.model.card(p, sel);
    if (b.hasAttribute('data-card')) { sel = b.getAttribute('data-card'); paintShelf(); paintEditor(false); return; }
    if (a === 'go-project') { app.page.tab('project'); return; }
    if (a === 'card-add') { var nid = app.edit('新增卡牌', function (q) { return W.ops.cardAdd(q); }); if (nid) { sel = nid; group = 'who'; render(); app.toast('新增了一張卡：先取名字、選類型，再到「效果」綁規則。'); } return; }
    if (a === 'grp') { group = b.getAttribute('data-g'); paintEditor(true); return; }
    if (!c) return;
    var chip = b.getAttribute('data-chip');
    if (chip) {
      if (b.getAttribute('aria-disabled') === 'true') return;
      var v = b.getAttribute('data-v');
      if (chip === 'look') setF(['look'], v, '換材質');
      else if (chip === 'size') { setF(['size'], v, '換尺寸'); if (v === 'digital' && !c.px) setF(['px'], { w: 600, h: 840 }, '數位卡尺寸'); }
      else if (chip === 'timing') setF(['timing'], v, '改觸發時機');
      else if (chip === 'target') setF(['target'], Object.assign({}, c.target || {}, { kind: v }), '改使用目標');
      else if (chip === 'duration') setF(['duration'], v === 'turns' ? { kind: 'turns', n: (c.duration && c.duration.n) || 2 } : { kind: v }, '改持續時間');
      else if (chip === 'vis') setF(['visibility'], v === 'seats' ? { kind: 'seats', seats: (c.visibility && c.visibility.seats) || [] } : { kind: v }, '改可見性');
      else if (chip === 'artkind') setF(['art'], v === 'asset' ? { kind: 'asset', seed: (c.art || {}).seed || 1, assetRef: (c.art || {}).assetRef || 'bld:theatre' } : { kind: 'procedural', seed: (c.art || {}).seed || 1 }, '換卡圖');
      return;
    }
    if (a === 'card-dup') { var d2 = edit('複製卡牌', function (q, id) { return W.ops.cardDuplicate(q, id); }); if (d2) { sel = d2; render(); } }
    else if (a === 'card-left' || a === 'card-right') edit('移動卡牌', function (q, id) { W.ops.cardMove(q, id, a === 'card-left' ? -1 : 1); });
    else if (a === 'card-del') U.confirm(app.root, { title: '刪除「' + cname(c) + '」？', text: '這張牌會從這副牌拿掉。刪錯了可以按上面的「復原」。', ok: '刪除', danger: true }).then(function (y) { if (y && edit('刪除卡牌', function (q, id) { W.ops.cardRemove(q, id); })) { sel = null; render(); } });
    else if (a === 'cost-add') setF(['cost'], (c.cost || []).concat([{ res: ((p.resources || [])[0] || {}).id || 'coin', amount: 0 }]), '加費用');
    else if (a === 'cost-del') { var cs = clone(c.cost || []); cs.splice(+b.getAttribute('data-i'), 1); setF(['cost'], cs, '拿掉費用'); }
    else if (a === 'stat-add') { var st = clone(c.stats || {}), k = 'power', i = 2; while (st[k] !== undefined) k = 'stat' + (i++); st[k] = 1; setF(['stats'], st, '加數值'); }
    else if (a === 'stat-del') { var st2 = clone(c.stats || {}); delete st2[b.getAttribute('data-k')]; setF(['stats'], st2, '拿掉數值'); }
    else if (a === 'fac-toggle') { var fk = b.getAttribute('data-k'), ff = b.getAttribute('data-f'), fc = clone(c.faction || {}); fc[fk] = (fc[fk] || []).slice(); var fi = fc[fk].indexOf(ff); if (fi >= 0) fc[fk].splice(fi, 1); else fc[fk].push(ff); setF(['faction'], fc, fk === 'beats' ? '改剋制' : '改被剋'); }
    else if (a === 'vis-seat') { var vv = clone(c.visibility || { kind: 'seats', seats: [] }), s = b.getAttribute('data-s'), ix = (vv.seats || []).indexOf(s); vv.seats = vv.seats || []; if (ix >= 0) vv.seats.splice(ix, 1); else vv.seats.push(s); setF(['visibility'], vv, '改可見的玩家'); }
    else if (a === 'reroll') setF(['art', 'seed'], ((c.art && c.art.seed) || 1) % 999 + 1, '換插畫');
    else if (a === 'rule-open') { if (c.skill && c.skill.ruleRef) app.go('rules', { ruleId: c.skill.ruleRef }); }
    else if (a === 'rule-new') {
      var nm = cname(c), cid = c.id;
      var rid = app.edit('為「' + nm + '」建立規則', function (q) { var id = W.ops.ruleAdd(q, { name: nm + '：效果', trigger: 'on.cardPlayed' }); W.ops.cardSet(q, cid, ['skill', 'ruleRef'], id); return id; });
      if (rid) { app.toast('建立了規則「' + nm + '：效果」並綁在這張牌上。現在加上它要做的事。'); app.go('rules', { ruleId: rid }); }
    }
  }
  function onChange(e) {
    var t = e.target, f = t.getAttribute('data-cf'); if (!f) return;
    var c = W.model.card(app.project(), sel); if (!c) return;
    var ty = t.getAttribute('data-t'), raw = t.value, val;
    if (ty === 'int') { if (raw === '') val = undefined; else { val = Math.round(+raw); if (!Number.isFinite(val)) { app.toast('要是整數', 'error'); return; } } }
    else if (ty === 'tags') val = raw.split(/[,，、]/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 32);
    else if (ty === 'ids') val = raw.split(/[,，、\s]+/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 16);
    else val = raw;
    if (f === 'id') { var nid = raw.trim(); if (edit('改卡牌 ID', function (q, id) { W.ops.cardSet(q, id, ['id'], nid); })) { sel = nid; paintShelf(); paintEditor(false); } else paintEditor(true); return; }
    if (f === 'statkey') {
      var old = t.getAttribute('data-k'), nk = raw.trim().toLowerCase();
      if (!/^[a-z][a-z0-9_]{0,47}$/.test(nk)) { app.toast('數值名稱只能用小寫英數字與底線', 'error'); paintEditor(true); return; }
      var st = {}; Object.keys(c.stats || {}).forEach(function (k) { st[k === old ? nk : k] = c.stats[k]; });
      setF(['stats'], st, '改數值名稱'); return;
    }
    if (f === 'rarity' || f === 'skill.ruleRef') { if (val === '') val = undefined; }
    if (f === 'name.en' && val === '') val = undefined;
    var path = f.split('.').map(function (x) { return /^\d+$/.test(x) ? +x : x; });
    if (path[0] === 'cost') { var cs = clone(c.cost || []); cs[path[1]][path[2]] = path[2] === 'amount' ? Math.max(0, val | 0) : val; setF(['cost'], cs, '改費用'); return; }
    setF(path, val, { 'name.zh-Hant': '改卡名', 'name.en': '改英文卡名', type: '改類型', 'faction.id': '改陣營', 'faction.beats': '改剋制', 'faction.weakTo': '改被剋', rarity: '改稀有度', 'skill.ruleRef': '綁規則', 'skill.text': '改技能說明', 'duration.n': '改持續回合', 'limit.perDeck': '改數量限制', count: '改張數', tags: '改標籤', flavor: '改小字', 'art.assetRef': '換卡圖建築' }[f] || '改卡牌');
  }
})(window);
