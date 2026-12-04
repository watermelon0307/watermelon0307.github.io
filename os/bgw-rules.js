/* 餘溫・桌遊工坊 — 規則分頁（os/bgw-rules.js）
 * 同一份規則 JSON 的兩種檢視：
 *   積木：「當……如果……就……」一句一句讀得懂的卡片（手機上好用）；每一句點開改參數，句子之間可以插入新的一步。
 *   節點圖：切割墊上釘著的紙標籤節點＋黃銅連線。拖節點、從輸出埠拉線到另一個節點、點連線刪掉、拖背景平移、雙指／滾輪縮放。
 *           手機上也可以「點輸出埠 → 點目標節點」接線（不用精準拖曳）。
 * 參數表單照 BGNodes 的 schema 產生；運算式是型別化的樹（{ lit }、{ ctx }、{ prop }…），編輯器只組資料，絕不執行任何字串。
 * 驗證錯誤與警告標在對應的節點上；點錯誤跳到那個節點。
 */
(function (root) {
  'use strict';
  var doc = root.document;
  var W = root.BGWorkshop, U = root.BGUI, N = root.BGNodes;
  var esc = U.esc, icon = U.icon, T = W.text;
  var own = Object.prototype.hasOwnProperty;
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }

  var FAM_COLOR = { trigger: '#C9AE7C', condition: '#8FA487', action: '#B98A6E', choice: '#9D93B8', random: '#6F9BA6', variable: '#A9A276', timer: '#B79B67', loop: '#7E9E8B', zone: '#8E82A3', resolve: '#A58584', visual: '#7F91AB', victory: '#E3CC9A' };
  var FAM_ZH = {}; N.FAMILIES.forEach(function (f) { FAM_ZH[f.id] = f.zh; });
  var KEY_ZH = { cond: '當', act: '就', choice: '讓玩家選', loop: '重複', end: '結束', ref: '接到', random: '隨機' };
  var VAL_ZH = {
    land: '停下', pass: '經過', any: '都算', walk: '走過去', teleport: '傳送', fail: '不付、走「失敗」', allIn: '付光、走「錢不夠」', set: '設成', add: '加減',
    global: '全場', tileType: '某類地塊', district: '分區', tile: '某一格', seat: '某位玩家', mul: '乘（千分比）', rounds: '幾輪', turns: '幾個回合', permanent: '永久',
    top: '最上面', bottom: '最下面', random: '隨機', first: '第一個', none: '不選', yes: '是', no: '否', public: '所有人', actor: '只有行動的人', god: '只有測試室',
    owner: '擁有者', level: '等級', built: '建築', revealed: '揭露', gain: '增加', loss: '減少', doubles: '相同點數', success: '成功', turn: '回合', round: '輪',
    endOfTurn: '這個回合結束', nextTurn: '下一個回合', endOfRound: '這一輪結束', fromActor: '從行動的人開始', glow: '發光', bounce: '彈跳', sparkle: '閃光', coins: '金幣', smoke: '煙', bloom: '開花',
    coin: '金幣聲', bell: '鈴聲', dice: '骰子聲', build: '施工聲', card: '翻牌聲', rain: '雨聲', magic: '魔法', after: '之後',
    ROLL_DICE: '擲骰', PLAY_CARD: '出牌', BUY: '購買', BUILD: '建造', UPGRADE: '升級', MOVE: '移動', TRADE: '交易', USE: '使用', END_TURN: '結束回合', PASS: '跳過', ACT: '其他',
    perTurn: '每個回合一次', perRound: '每輪一次', perGame: '整局一次'
  };
  var SOUND_ZH = { coin: '金幣聲', bell: '鈴聲', dice: '骰子聲', build: '施工聲', card: '翻牌聲', rain: '雨聲', magic: '魔法', fail: '失敗' };
  function vz(v, k) {
    if (k === 'stat') return ((N.STATS.filter(function (t) { return t.id === v; })[0] || {}).zh) || v;
    if (k === 'id' && SOUND_ZH[v]) return SOUND_ZH[v];
    return T.ENV_ZH[v] || T.CMP_ZH[v] || VAL_ZH[v] || ((N.TILE_TYPES.filter(function (t) { return t.id === v; })[0] || {}).zh) || ((N.CARD_TYPES.filter(function (t) { return t.id === v; })[0] || {}).zh) || ((N.STATS.filter(function (t) { return t.id === v; })[0] || {}).zh) || v; }

  var R = W.tabs.rules = { keepScroll: false };
  var app, el, cur = null, view = 'blocks', sel = null, selEdge = null, armed = null, cam = { x: 20, y: 20, k: 1 }, camFor = null;
  try { view = (root.BGStore && root.BGStore.prefs.get('workshop.ruleView', 'blocks')) || 'blocks'; } catch (e) { /* 略過 */ }

  R.mount = function (m, a) {
    app = a; el = m;
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
    app.on('open', function () { cur = null; sel = null; });
  };
  R.show = function () { render(); };
  R.hide = function () { closeInspector(); };
  R.reset = function () { cur = null; sel = null; selEdge = null; armed = null; };
  R.update = function (reason) {
    if (!el) return;
    if (cur && !W.model.rule(app.project(), cur)) cur = null;
    if (reason === 'validate') { paintMarks(); return; }
    render();
  };
  R.back = function () { if (cur) { cur = null; sel = null; render(); return true; } return false; };
  R.focus = function (at) {
    if (!at || !at.ruleId) { render(); return; }
    cur = at.ruleId; sel = at.nodeId || null; selEdge = null;
    render();
    if (sel) setTimeout(function () { flash(sel); }, 60);
  };
  R.open = function (ruleId) { R.focus({ ruleId: ruleId }); };

  // ═════════════════════════════ 畫面 ═════════════════════════════
  function render() {
    var p = app.project();
    if (!p) { el.innerHTML = U.state({ kind: 'empty', title: '先打開一份企劃', text: '規則屬於一份企劃。回到「企劃」從模板複製一份，或新增一份空白的。', action: '去企劃', actionId: 'go-project' }); return; }
    if (cur) renderRule(p); else renderList(p);
  }
  function groupOf(r) {
    var tn = W.model.node(r, r.trigger), t = tn ? tn.type : '';
    if (t === 'on.action') return 'action';
    if (t === 'on.pieceEnter' || t === 'on.tileChanged') return 'tile';
    if (t === 'on.cardPlayed' || t === 'on.cardDrawn') return 'card';
    if (/end\./.test(JSON.stringify((r.nodes || []).map(function (n) { return n.type; })))) return 'end';
    return 'flow';
  }
  var GROUPS = [['action', '玩家可以做的事', '每一條會變成牌桌上的一顆按鈕'], ['tile', '棋盤上的格子', '棋子停下或經過時'], ['card', '卡牌的效果', '卡牌的「技能」綁在這些規則上'], ['flow', '回合與環境', '開局、輪到誰、計時、天氣'], ['end', '勝負', '對局怎麼結束']];
  function renderList(p) {
    var marks = app.marks, nm = app.names(), rules = p.rules || [];
    var by = {}; rules.forEach(function (r) { (by[groupOf(r)] = by[groupOf(r)] || []).push(r); });
    var cardsBy = {}; (p.cards || []).forEach(function (c) { if (c.skill && c.skill.ruleRef) (cardsBy[c.skill.ruleRef] = cardsBy[c.skill.ruleRef] || []).push(W.model.nameOf(c.name)); });
    var nErr = (app.validation && app.validation.errors.length) || 0;
    el.innerHTML = '<div class="bgw-rules">' +
      '<header class="bgw-rhead bg-enter"><div><h1 class="bgw-rtitle">規則</h1><p class="bg-small">' + rules.length + ' 條規則・用節點把卡牌、棋盤和玩家接起來。不寫程式，也不會執行任何程式。</p></div>' +
      '<button type="button" class="bg-btn is-primary is-small" data-a="rule-add">' + icon('plus') + '新規則</button></header>' +
      (nErr ? '<button type="button" class="bgw-rerr" data-a="checks">' + icon('warn') + '<span>有 ' + nErr + ' 個錯誤：試玩前要先修好</span>' + icon('chevron') + '</button>' : '') +
      GROUPS.map(function (g) {
        var list = by[g[0]] || []; if (!list.length) return '';
        return '<section class="bgw-rgroup"><div class="bg-sect"><h2 class="bg-h2">' + g[1] + '</h2><span class="bg-small">' + g[2] + '</span></div><ul class="bgw-rlist">' + list.map(function (r) {
          var mk = marks.rules[r.id] || [], ne = mk.filter(function (x) { return x.kind === 'error'; }).length, nw = mk.length - ne;
          var tn = W.model.node(r, r.trigger), trig = tn ? T.node(tn, p, nm) : '（沒有觸發）', fam = 'trigger';
          return '<li class="bgw-rrow' + (r.enabled === false ? ' is-off' : '') + '"><button type="button" class="bgw-rrow-main" data-a="rule-open" data-id="' + esc(r.id) + '">' +
            '<span class="bgw-rrow-when" style="--c:' + FAM_COLOR[fam] + '">當</span><span class="bg-row-main"><b>' + esc(r.name) + '</b><span>' + esc(trig) + (cardsBy[r.id] ? '・綁在「' + esc(cardsBy[r.id].slice(0, 2).join('」「')) + '」' + (cardsBy[r.id].length > 2 ? '等 ' + cardsBy[r.id].length + ' 張' : '') : '') + '</span></span>' +
            (ne ? '<span class="bgw-badge is-err" aria-label="' + ne + ' 個錯誤">' + ne + '</span>' : nw ? '<span class="bgw-badge is-warn" aria-label="' + nw + ' 個提醒">' + nw + '</span>' : '') + '</button>' +
            '<button type="button" class="bg-switch" role="switch" aria-checked="' + (r.enabled !== false) + '" data-a="rule-toggle" data-id="' + esc(r.id) + '" aria-label="「' + esc(r.name) + '」' + (r.enabled !== false ? '啟用中' : '停用中') + '"></button></li>';
        }).join('') + '</ul></section>';
      }).join('') + '</div>';
  }

  function renderRule(p) {
    var r = W.model.rule(p, cur); if (!r) { cur = null; renderList(p); return; }
    var mk = app.marks.rules[r.id] || [];
    var ne = mk.filter(function (x) { return x.kind === 'error'; }).length;
    var cards = (p.cards || []).filter(function (c) { return c.skill && c.skill.ruleRef === r.id; });
    el.innerHTML = '<div class="bgw-rule">' +
      '<nav class="bgw-crumb"><button type="button" class="bg-link" data-a="rule-back">' + icon('back') + '所有規則</button></nav>' +
      '<header class="bgw-rule-head"><div class="bgw-rule-name"><h1>' + esc(r.name) + '</h1>' +
        '<p>' + (r.enabled === false ? '<span class="bgw-off">停用中</span>・' : '') + '優先權 ' + (r.priority | 0) + '・' + (r.once && r.once !== 'none' ? vz(r.once) : '每次都觸發') + (cards.length ? '・綁在 ' + cards.length + ' 張卡上' : '') + '</p></div>' +
        '<button type="button" class="bg-ic" data-a="rule-menu" aria-label="這條規則的設定">' + icon('more') + '</button></header>' +
      '<div class="bg-seg bgw-viewseg wk-cap-soft" data-wk-capsule="bgw-viewseg" role="tablist" aria-label="檢視方式"><button type="button" class="bg-seg-tab" role="tab" data-a="view" data-v="blocks" aria-selected="' + (view === 'blocks') + '">積木</button><button type="button" class="bg-seg-tab" role="tab" data-a="view" data-v="graph" aria-selected="' + (view === 'graph') + '">節點圖</button>' +
        '<span class="bgw-viewnote">' + (r.nodes || []).length + ' 個節點</span></div>' +
      '<div id="bgw-rmarks">' + marksBar(r, mk) + '</div>' +
      '<div id="bgw-rbody"></div></div>';
    if (view === 'graph') renderGraph(p, r); else renderBlocks(p, r);
  }
  function marksBar(r, mk) {
    if (!mk.length) return '';
    var ne = mk.filter(function (x) { return x.kind === 'error'; });
    var list = (ne.length ? ne : mk).slice(0, 3);
    return '<ul class="bgw-mk' + (ne.length ? ' is-err' : '') + '">' + list.map(function (x) {
      return '<li><button type="button" data-a="mark" data-node="' + esc(x.at.nodeId || '') + '">' + icon(x.kind === 'error' ? 'warn' : 'info') + '<span>' + esc(x.msg) + (x.at.nodeId ? '<small>節點 ' + esc(x.at.nodeId) + '</small>' : '') + '</span></button></li>';
    }).join('') + (mk.length > list.length ? '<li class="bgw-mk-more">還有 ' + (mk.length - list.length) + ' 個' + (ne.length ? '（' + (mk.length - ne.length) + ' 個提醒）' : '') + '</li>' : '') + '</ul>';
  }
  function paintMarks() {
    if (!cur || !el) { if (el && !cur && app.tab === 'rules') render(); return; }
    var r = W.model.rule(app.project(), cur); if (!r) return;
    var box = el.querySelector('#bgw-rmarks'); if (box) box.innerHTML = marksBar(r, app.marks.rules[r.id] || []);
    Array.prototype.forEach.call(el.querySelectorAll('[data-node-id]'), function (n) {
      var k = app.marks.nodes[cur + '/' + n.getAttribute('data-node-id')] || [];
      n.classList.toggle('has-err', k.some(function (x) { return x.kind === 'error'; }));
      n.classList.toggle('has-warn', !k.some(function (x) { return x.kind === 'error'; }) && k.length > 0);
      var b = n.querySelector('.bgw-nbadge'); if (b) b.textContent = k.length ? String(k.length) : '';
    });
  }
  function nodeMark(id) { var k = app.marks.nodes[cur + '/' + id] || []; return k.some(function (x) { return x.kind === 'error'; }) ? ' has-err' : k.length ? ' has-warn' : ''; }

  // ───────── 積木檢視 ─────────
  function renderBlocks(p, r) {
    var b = T.blocks(r, p, app.names()), body = el.querySelector('#bgw-rbody');
    var lastOf = function (steps, fallback) { var s = steps[steps.length - 1]; return s && s.kind !== 'ref' && s.kind !== 'end' && !(s.branches || []).length ? { node: s.id, port: N.ports(W.model.node(r, s.id))[0] } : fallback; };
    function stepHtml(s, i, list, ctxFrom) {
      if (s.kind === 'ref') return '<li class="bgw-blk is-ref"><span class="bgw-kw">接到</span><p>' + esc(s.text.replace(/^接到/, '')) + '</p></li>';
      var n = W.model.node(r, s.id), fam = s.family, d = N.get(n.type);
      var kw = s.kind === 'cond' ? (s.negate ? '如果不是' : '如果') : s.kind === 'loop' ? '重複' : s.kind === 'choice' ? '讓玩家選' : s.kind === 'end' ? '結束' : fam === 'random' ? '隨機' : fam === 'visual' ? '演出' : i === 0 || (list[i - 1] && list[i - 1].kind === 'cond') ? '就' : '然後';
      var ports = N.ports(n), mainPort = ports[0];
      var h = '<li class="bgw-blk' + nodeMark(s.id) + (sel === s.id ? ' is-sel' : '') + '" data-node-id="' + esc(s.id) + '" style="--c:' + FAM_COLOR[fam] + '">' +
        '<button type="button" class="bgw-blk-main" data-a="node-edit" data-node="' + esc(s.id) + '"><span class="bgw-kw">' + kw + '</span><p>' + esc(s.text) + '</p><small>' + esc(FAM_ZH[fam] || '') + '・' + esc(d ? d.zh : n.type) + '</small><i class="bgw-nbadge" aria-hidden="true"></i></button>';
      if (s.branches.length) {
        h += '<div class="bgw-branches">' + s.branches.map(function (br) {
          return '<div class="bgw-branch"><span class="bgw-branch-label">' + esc(br.label) + '</span><ol class="bgw-blist">' + br.steps.map(function (x, j) { return stepHtml(x, j, br.steps); }).join('') +
            addBtn(lastOf(br.steps, { node: s.id, port: br.port }), br.steps.length ? '加在這條分支的最後' : '在「' + br.label + '」加一步') + '</ol></div>';
        }).join('') + unusedPorts(n, s) + '</div>';
      }
      h += '</li>';
      if (!(s.branches || []).length && s.kind !== 'end' && mainPort && list[i + 1] && list[i + 1].kind !== 'ref') h += addBtn({ node: s.id, port: mainPort, insert: true }, '在這裡插入一步', true);
      return h;
    }
    function unusedPorts(n, s) {
      var used = s.branches.map(function (b) { return b.port; }), free = N.ports(n).filter(function (pt) { return used.indexOf(pt) < 0 && !(s.after && pt === 'done'); });
      if (!free.length || s.kind === 'end') return '';
      return '<div class="bgw-branch is-free">' + free.map(function (pt) { return addBtn({ node: n.id, port: pt }, '「' + T.port(n, pt) + '」的時候…'); }).join('') + '</div>';
    }
    function addBtn(from, label, slim) {
      if (!from) return '';
      return '<li class="bgw-add' + (slim ? ' is-slim' : '') + '"><button type="button" data-a="node-add" data-from="' + esc(from.node) + '" data-port="' + esc(from.port) + '" aria-label="' + esc(label) + '">' + icon('plus') + (slim ? '' : '<span>' + esc(label) + '</span>') + '</button></li>';
    }
    var trig = W.model.node(r, r.trigger);
    var html = '<ol class="bgw-blist is-root">' +
      '<li class="bgw-blk is-when' + nodeMark(r.trigger) + (sel === r.trigger ? ' is-sel' : '') + '" data-node-id="' + esc(r.trigger) + '" style="--c:' + FAM_COLOR.trigger + '"><button type="button" class="bgw-blk-main" data-a="node-edit" data-node="' + esc(r.trigger) + '"><span class="bgw-kw">當</span><p>' + esc(b.trigger ? b.trigger.text : '（沒有觸發）') + '</p><small>觸發・' + esc(trig ? (N.get(trig.type) || {}).zh || trig.type : '') + '</small><i class="bgw-nbadge" aria-hidden="true"></i></button></li>' +
      (b.flow.length ? addBtn({ node: r.trigger, port: 'then', insert: true }, '在最前面插入一步', true) : '') +
      b.flow.map(function (s, i) { return stepHtml(s, i, b.flow); }).join('') +
      addBtn(lastOf(b.flow, b.flow.length ? null : { node: r.trigger, port: N.ports(trig || {})[0] || 'then' }), b.flow.length ? '加下一步' : '加第一步：條件或行動') + '</ol>';
    if (b.loose.length) html += '<div class="bgw-loose"><h3 class="bgw-h3">沒有接上的節點（' + b.loose.length + '）</h3><p class="bg-small">它們永遠不會執行。到「節點圖」把線接上，或刪掉。</p><ul>' +
      b.loose.map(function (s) { return '<li class="bgw-blk' + nodeMark(s.id) + '" data-node-id="' + esc(s.id) + '" style="--c:' + FAM_COLOR[s.family] + '"><button type="button" class="bgw-blk-main" data-a="node-edit" data-node="' + esc(s.id) + '"><span class="bgw-kw">未接</span><p>' + esc(s.text) + '</p><i class="bgw-nbadge" aria-hidden="true"></i></button></li>'; }).join('') + '</ul></div>';
    body.innerHTML = '<div class="bgw-blocks">' + html + '</div>';
    paintMarks();
  }

  // ───────── 節點圖檢視 ─────────
  var NW = 184, LAYER = 168, GAP = 26;
  function pristine(r) { return (r.nodes || []).every(function (n) { return !n.y; }) && (r.nodes || []).length > 1; }
  function heights() { var o = {}; if (G) Array.prototype.forEach.call(G.sheet.querySelectorAll('.bgw-node'), function (n) { o[n.getAttribute('data-node-id')] = n.offsetHeight; }); return o; }
  function autoLayout(r, H) {
    var adj = {}, indeg = {}, depth = {}, pos = {};
    (r.nodes || []).forEach(function (n) { adj[n.id] = []; indeg[n.id] = 0; });
    (r.edges || []).forEach(function (e) { if (adj[e.from] && indeg[e.to] !== undefined) { adj[e.from].push({ to: e.to, port: e.port }); indeg[e.to]++; } });
    // 最長路徑分層（無環；有環的話照節點順序）
    var order = [], q = (r.nodes || []).filter(function (n) { return !indeg[n.id]; }).map(function (n) { return n.id; }), ind = clone(indeg);
    if (q.indexOf(r.trigger) > 0) { q.splice(q.indexOf(r.trigger), 1); q.unshift(r.trigger); }
    while (q.length) { var id = q.shift(); order.push(id); adj[id].forEach(function (x) { if (--ind[x.to] === 0) q.push(x.to); }); }
    (r.nodes || []).forEach(function (n) { if (order.indexOf(n.id) < 0) order.push(n.id); });
    order.forEach(function (id) { depth[id] = depth[id] || 0; adj[id].forEach(function (x) { depth[x.to] = Math.max(depth[x.to] || 0, depth[id] + 1); }); });
    var layers = []; order.forEach(function (id) { (layers[depth[id]] = layers[depth[id]] || []).push(id); });
    var xOf = {}, ys = [0];
    layers.forEach(function (L, li) { var mh = 0; (L || []).forEach(function (id) { mh = Math.max(mh, (H && H[id]) || 118); }); ys[li + 1] = ys[li] + mh + 58; });
    layers.forEach(function (L, li) {
      if (li > 0) {
        var parent = {}; (r.edges || []).forEach(function (e, ei) { if (L.indexOf(e.to) >= 0 && xOf[e.from] !== undefined) { var pi = N.ports(W.model.node(r, e.from) || {}).indexOf(e.port); parent[e.to] = parent[e.to] === undefined ? xOf[e.from] + pi * 0.01 : Math.min(parent[e.to], xOf[e.from] + pi * 0.01); } });
        L.sort(function (a, b) { return (parent[a] === undefined ? 1e9 : parent[a]) - (parent[b] === undefined ? 1e9 : parent[b]); });
      }
      var w = L.length * NW + (L.length - 1) * GAP;
      L.forEach(function (id, i) { xOf[id] = i - (L.length - 1) / 2; pos[id] = [Math.round(-w / 2 + i * (NW + GAP)), ys[li]]; });
    });
    return pos;
  }
  function positions(r) {
    if (pristine(r)) return autoLayout(r);
    var o = {}; (r.nodes || []).forEach(function (n) { o[n.id] = [n.x | 0, n.y | 0]; }); return o;
  }
  var G = null;   // 目前的圖：{ box, sheet, svg, pos, r }
  function renderGraph(p, r) {
    var body = el.querySelector('#bgw-rbody'), nm = app.names(), pos = positions(r);
    body.innerHTML = '<div class="bgw-graphwrap"><div class="bgw-graph" id="bgw-graph" role="application" aria-label="節點圖：拖曳節點移動、從節點下方的輸出埠拉線到另一個節點、拖背景平移、雙指縮放。也可以點輸出埠再點目標節點來接線。" tabindex="0">' +
      '<div class="bgw-sheet" id="bgw-sheet"><svg class="bgw-wires" id="bgw-wires" aria-hidden="true"></svg>' +
      (r.nodes || []).map(function (n) { return nodeHtml(p, r, n, pos[n.id] || [0, 0], nm); }).join('') + '</div>' +
      '<div class="bgw-gtools"><button type="button" class="bg-ic" data-a="g-add" aria-label="加節點">' + icon('plus') + '</button><button type="button" class="bg-ic" data-a="g-fit" aria-label="整條規則放進畫面">' + fitIcon() + '</button>' +
      '<button type="button" class="bg-ic" data-a="g-zin" aria-label="放大">' + zoomIcon(1) + '</button><button type="button" class="bg-ic" data-a="g-zout" aria-label="縮小">' + zoomIcon(0) + '</button><button type="button" class="bg-ic" data-a="g-tidy" aria-label="自動排列（由上往下）">' + tidyIcon() + '</button>' +
      '<button type="button" class="bg-ic bgw-ghelp" data-a="g-help" aria-label="節點圖怎麼用">?</button></div>' +
      '<div class="bgw-ghint" id="bgw-ghint" aria-live="polite"></div>' +
      // 選取後的操作列：浮在圖的底部（不放在圖下面，矮螢幕才不會被分頁列蓋住）
      '<div class="bgw-ginsp" id="bgw-ginsp"></div></div></div>';
    G = { box: body.querySelector('#bgw-graph'), sheet: body.querySelector('#bgw-sheet'), svg: body.querySelector('#bgw-wires'), pos: pos, r: r, far: null };
    sizeGraph();
    if (pristine(r)) { G.pos = pos = autoLayout(r, heights()); Object.keys(pos).forEach(function (id) { var ne = nodeEl(id); if (ne) ne.style.transform = 'translate(' + pos[id][0] + 'px,' + pos[id][1] + 'px)'; }); }
    if (camFor !== r.id) { camFor = r.id; fit(false, true); } else applyCam();
    drawWires(); bindGraph(); inspector(); paintMarks();
  }
  /** 圖區撐滿：從圖的頂端到分頁列上緣（頁面捲到最上面時），最少 300px */
  function sizeGraph() {
    if (!G) return;
    var sc = G.box.closest('.bg-scroll'), tb = app.root.querySelector('.bg-tabbar'), s = scaleOf();
    if (!sc) return;
    var scR = sc.getBoundingClientRect(), bxR = G.box.getBoundingClientRect();
    var topIn = (bxR.top - scR.top) / s + sc.scrollTop, bottom = tb ? (tb.getBoundingClientRect().top - scR.top) / s : sc.clientHeight;
    var h = Math.max(300, Math.round(bottom - topIn - 10));
    if (Math.abs(h - G.box.offsetHeight) > 2) G.box.style.height = h + 'px';
  }
  var FAR = 0.8;   // 縮到比這個小：節點只留標題（放大字），內文與小字收起來，免得變成讀不到的 5px 字
  function fitIcon() { return '<svg class="bg-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15"/></svg>'; }
  function zoomIcon(inn) { return '<svg class="bg-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 4.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 15l4.5 4.5M7.8 10.5h5.4' + (inn ? 'M10.5 7.8v5.4' : '') + '"/></svg>'; }
  function tidyIcon() { return '<svg class="bg-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 3.5h5v4h-5zM4 16.5h5v4H4zM15 16.5h5v4h-5zM12 7.5v4.5M6.5 16.5V12h11v4.5"/></svg>'; }
  function nodeHtml(p, r, n, xy, nm) {
    var d = N.get(n.type) || { family: 'action', zh: n.type }, ports = N.ports(n), isT = n.id === r.trigger;
    return '<div class="bgw-node' + (isT ? ' is-trigger' : '') + nodeMark(n.id) + (sel === n.id ? ' is-sel' : '') + '" data-node-id="' + esc(n.id) + '" style="--c:' + FAM_COLOR[d.family] + ';transform:translate(' + xy[0] + 'px,' + xy[1] + 'px)">' +
      (isT ? '' : '<span class="bgw-pin" data-in="' + esc(n.id) + '" aria-hidden="true"></span>') +
      '<button type="button" class="bgw-node-head" data-drag="' + esc(n.id) + '" aria-label="' + esc((FAM_ZH[d.family] || '') + '節點：' + d.zh + '。' + T.node(n, p, nm)) + '"><small>' + esc(FAM_ZH[d.family] || '') + '<em>' + esc(n.id) + '</em></small><b>' + esc(d.zh) + '</b><i class="bgw-nbadge" aria-hidden="true"></i></button>' +
      '<p class="bgw-node-txt">' + esc(T.node(n, p, nm)) + '</p>' +
      (ports.length ? '<div class="bgw-ports">' + ports.map(function (pt) {
        var used = (r.edges || []).some(function (e) { return e.from === n.id && e.port === pt; });
        var short = n.type === 'rand.branch' ? pt : n.type === 'choice.options' ? ((n.params.options || []).filter(function (o) { return o.id === pt; })[0] || {}).label || pt : T.port(n, pt);
        return '<button type="button" class="bgw-port' + (used ? ' is-used' : '') + (armed && armed.node === n.id && armed.port === pt ? ' is-armed' : '') + '" data-port="' + esc(pt) + '" data-from="' + esc(n.id) + '" aria-label="從「' + esc(d.zh) + '」的「' + esc(T.port(n, pt)) + '」接線">' + esc(short) + '</button>';
      }).join('') + '</div>' : '<div class="bgw-ports is-end"><span>' + (d.family === 'victory' ? '對局結束' : d.isBreak ? '跳出迴圈' : '到這裡為止') + '</span></div>') + '</div>';
  }
  function nodeEl(id) { return G && G.sheet.querySelector('.bgw-node[data-node-id="' + (root.CSS && CSS.escape ? CSS.escape(id) : id) + '"]'); }
  function portXY(id, port) {
    var ne = nodeEl(id); if (!ne) return null;
    var xy = G.pos[id] || [0, 0], pe = ne.querySelector('.bgw-port[data-port="' + (root.CSS && CSS.escape ? CSS.escape(port) : port) + '"]');
    if (!pe) return [xy[0] + NW / 2, xy[1] + ne.offsetHeight];
    return [xy[0] + pe.offsetLeft + pe.offsetWidth / 2, xy[1] + pe.offsetTop + pe.offsetHeight];
  }
  function inXY(id) { var xy = G.pos[id] || [0, 0]; return [xy[0] + NW / 2, xy[1]]; }
  function wirePath(a, b) {
    var dy = Math.max(40, Math.abs(b[1] - a[1]) * 0.5);
    if (b[1] < a[1] + 10) dy = 90;
    return 'M' + a[0] + ' ' + a[1] + 'C' + a[0] + ' ' + (a[1] + dy) + ' ' + b[0] + ' ' + (b[1] - dy) + ' ' + b[0] + ' ' + b[1];
  }
  function drawWires() {
    if (!G) return;
    var r = G.r, out = '';
    (r.edges || []).forEach(function (e) {
      var a = portXY(e.from, e.port), b = inXY(e.to); if (!a || !G.pos[e.to]) return;
      var on = selEdge && selEdge.from === e.from && selEdge.port === e.port, d = wirePath(a, b);
      out += '<g class="bgw-wire' + (on ? ' is-sel' : '') + '"><path class="bgw-wire-hit" d="' + d + '" data-edge-from="' + esc(e.from) + '" data-edge-port="' + esc(e.port) + '"/><path class="bgw-wire-line" d="' + d + '"/><circle cx="' + b[0] + '" cy="' + b[1] + '" r="3.2"/></g>';
    });
    out += '<path class="bgw-wire-temp" id="bgw-wtemp" d=""/>';
    G.svg.innerHTML = out;
  }
  function applyCam() {
    if (!G) return;
    var far = cam.k < FAR;
    G.box.style.setProperty('--k', cam.k.toFixed(3));
    if (far !== G.far) { G.far = far; G.box.classList.toggle('is-far', far); drawWires(); }
    G.sheet.style.transform = 'translate(' + cam.x + 'px,' + cam.y + 'px) scale(' + cam.k + ')'; G.box.style.backgroundPosition = cam.x + 'px ' + cam.y + 'px'; G.box.style.backgroundSize = (24 * cam.k) + 'px ' + (24 * cam.k) + 'px, ' + (24 * cam.k) + 'px ' + (24 * cam.k) + 'px, ' + (120 * cam.k) + 'px ' + (120 * cam.k) + 'px, ' + (120 * cam.k) + 'px ' + (120 * cam.k) + 'px, auto'; }
  function bounds() {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    Object.keys(G.pos).forEach(function (id) { var p = G.pos[id], ne = nodeEl(id), h = ne ? ne.offsetHeight : 120; x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0] + NW); y1 = Math.max(y1, p[1] + h); });
    return x0 > x1 ? { x0: 0, y0: 0, x1: NW, y1: 120 } : { x0: x0, y0: y0, x1: x1, y1: y1 };
  }
  /** readable＝第一次打開：寬度放得下就用接近原尺寸（字看得清楚），從觸發節點開始往下看；否則整條規則塞進畫面 */
  function fit(anim, readable) {
    if (!G) return;
    var b = bounds(), W0 = G.box.clientWidth || 350, H0 = G.box.clientHeight || 440, pad = 28;
    var kw = (W0 - pad * 2 - 44) / (b.x1 - b.x0), kh = (H0 - pad * 2) / (b.y1 - b.y0);
    // 放進畫面也有最小縮放（0.5：遠看模式的標題還有 13px 以上）；放不下就從觸發節點開始，往下拖著看
    var k = readable ? Math.max(FAR, Math.min(1, kw)) : Math.min(1.1, Math.max(0.5, Math.min(kw, kh)));
    cam.k = k; cam.x = (W0 - 44 - (b.x1 - b.x0) * k) / 2 - b.x0 * k; cam.y = pad - b.y0 * k;
    if ((b.x1 - b.x0) * k > W0 - 44 && G.pos[G.r.trigger]) cam.x = (W0 - 44) / 2 - (G.pos[G.r.trigger][0] + NW / 2) * k;
    if (anim && !U.reduced()) { G.sheet.style.transition = 'transform 360ms var(--bg-ease)'; setTimeout(function () { if (G) G.sheet.style.transition = ''; }, 380); }
    applyCam();
  }
  function zoom(f, cx, cy) {
    var W0 = G.box.clientWidth, H0 = G.box.clientHeight; cx = cx == null ? W0 / 2 : cx; cy = cy == null ? H0 / 2 : cy;
    var k2 = Math.max(0.3, Math.min(1.8, cam.k * f)); f = k2 / cam.k;
    cam.x = cx - (cx - cam.x) * f; cam.y = cy - (cy - cam.y) * f; cam.k = k2; applyCam();
  }
  function scaleOf() { var R0 = app.root; return (R0.getBoundingClientRect().width / R0.offsetWidth) || 1; }
  function local(e) { var rc = G.box.getBoundingClientRect(), s = scaleOf(); return [(e.clientX - rc.left) / s, (e.clientY - rc.top) / s]; }
  function toSheet(pt) { return [(pt[0] - cam.x) / cam.k, (pt[1] - cam.y) / cam.k]; }
  function hint(t) { var h = el.querySelector('#bgw-ghint'); if (h) { h.textContent = t || ''; h.classList.toggle('is-on', !!t); } }

  function bindGraph() {
    var box = G.box, ptrs = {}, mode = null, start = null, moved = false, dragId = null, dragFrom = null, pinch0 = null, downWire = null;
    box.addEventListener('pointerdown', function (e) {
      if (e.target.closest('.bgw-gtools, .bgw-ginsp')) return;   // 工具列與浮動操作列是一般按鈕，不是拖曳圖面
      try { box.setPointerCapture(e.pointerId); } catch (x) { /* 略過 */ }
      ptrs[e.pointerId] = local(e);
      var ids = Object.keys(ptrs);
      if (ids.length === 2) { mode = 'pinch'; var a = ptrs[ids[0]], b = ptrs[ids[1]]; pinch0 = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), k: cam.k, cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2, x: cam.x, y: cam.y }; return; }
      start = local(e); moved = false;
      var port = e.target.closest('.bgw-port'), head = e.target.closest('[data-drag]'), node = e.target.closest('.bgw-node');
      if (port) { mode = 'wire'; dragFrom = { node: port.getAttribute('data-from'), port: port.getAttribute('data-port') }; }
      else if (head || node) { mode = 'node'; dragId = (head || node).getAttribute('data-drag') || node.getAttribute('data-node-id'); dragFrom = { x: G.pos[dragId][0], y: G.pos[dragId][1] }; }
      else mode = 'pan', dragFrom = { x: cam.x, y: cam.y };
      // 按下時就記住點到哪一條線：setPointerCapture 之後 pointerup 的 target 會變成圖框本身
      var wg = mode === 'pan' && e.target.closest && e.target.closest('.bgw-wire'), wh = wg && wg.querySelector('.bgw-wire-hit');
      downWire = wh ? { from: wh.getAttribute('data-edge-from'), port: wh.getAttribute('data-edge-port') } : null;
    });
    box.addEventListener('pointermove', function (e) {
      if (!ptrs[e.pointerId]) return;
      ptrs[e.pointerId] = local(e);
      if (mode === 'pinch') {
        var ids = Object.keys(ptrs); if (ids.length < 2) return;
        var a = ptrs[ids[0]], b = ptrs[ids[1]], d = Math.hypot(a[0] - b[0], a[1] - b[1]), k2 = Math.max(0.3, Math.min(1.8, pinch0.k * d / (pinch0.d || 1)));
        var cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, f = k2 / pinch0.k;
        cam.k = k2; cam.x = cx - (pinch0.cx - pinch0.x) * f; cam.y = cy - (pinch0.cy - pinch0.y) * f; applyCam(); return;
      }
      var pt = local(e), dx = pt[0] - start[0], dy = pt[1] - start[1];
      if (!moved && Math.hypot(dx, dy) < 5) return;
      moved = true;
      if (mode === 'pan') { cam.x = dragFrom.x + dx; cam.y = dragFrom.y + dy; applyCam(); }
      else if (mode === 'node') {
        G.pos[dragId] = [Math.round(dragFrom.x + dx / cam.k), Math.round(dragFrom.y + dy / cam.k)];
        var ne = nodeEl(dragId); if (ne) { ne.style.transform = 'translate(' + G.pos[dragId][0] + 'px,' + G.pos[dragId][1] + 'px)'; ne.classList.add('is-drag'); }
        drawWires();
      } else if (mode === 'wire') {
        var a0 = portXY(dragFrom.node, dragFrom.port), b0 = toSheet(pt), tmp = G.svg.querySelector('#bgw-wtemp');
        if (tmp && a0) tmp.setAttribute('d', wirePath(a0, b0));
        var over = doc.elementFromPoint(e.clientX, e.clientY), tn = over && over.closest('.bgw-node');
        Array.prototype.forEach.call(G.sheet.querySelectorAll('.bgw-node.is-target'), function (x) { x.classList.remove('is-target'); });
        if (tn && tn.getAttribute('data-node-id') !== dragFrom.node && !tn.classList.contains('is-trigger')) tn.classList.add('is-target');
      }
    });
    function up(e) {
      if (!ptrs[e.pointerId]) return;
      delete ptrs[e.pointerId];
      if (mode === 'pinch') { if (!Object.keys(ptrs).length) mode = null; return; }
      if (mode === 'node') {
        var ne = nodeEl(dragId); if (ne) ne.classList.remove('is-drag');
        if (moved) { var pos = {}; Object.keys(G.pos).forEach(function (id) { pos[id] = G.pos[id]; }); var rid = cur; app.edit('移動節點', function (q) { W.ops.layout(q, rid, pos); }, { quiet: true }); }
        else tapNode(dragId);
      } else if (mode === 'wire') {
        var tmp = G.svg.querySelector('#bgw-wtemp'); if (tmp) tmp.setAttribute('d', '');
        Array.prototype.forEach.call(G.sheet.querySelectorAll('.bgw-node.is-target'), function (x) { x.classList.remove('is-target'); });
        if (moved) { var over = doc.elementFromPoint(e.clientX, e.clientY), tn = over && over.closest('.bgw-node'); if (tn) connect(dragFrom, tn.getAttribute('data-node-id')); else hint('線放在空白處：沒有接上。'); }
        else arm(dragFrom);
      } else if (mode === 'pan' && !moved) {
        if (downWire) { selEdge = downWire; sel = null; armed = null; drawWires(); markSel(); inspector(); }
        else { if (armed) { armed = null; hint(''); markPorts(); } sel = null; selEdge = null; drawWires(); markSel(); inspector(); }
      }
      mode = null; downWire = null;
    }
    box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
    box.addEventListener('wheel', function (e) { e.preventDefault(); var pt = local(e); zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, pt[0], pt[1]); }, { passive: false });
    box.addEventListener('keydown', function (e) {
      if (e.target !== box) return;
      var step = 40, k = e.key;
      if (k === 'ArrowLeft') cam.x += step; else if (k === 'ArrowRight') cam.x -= step; else if (k === 'ArrowUp') cam.y += step; else if (k === 'ArrowDown') cam.y -= step;
      else if (k === '+' || k === '=') zoom(1.15); else if (k === '-') zoom(1 / 1.15); else if ((k === 'Delete' || k === 'Backspace') && (sel || selEdge)) { e.preventDefault(); delSel(); return; } else return;
      e.preventDefault(); applyCam();
    });
    // 節點／連線的實際點選（鍵盤也能用：節點標頭是按鈕）
    box.addEventListener('click', function (e) {
      if (e.detail !== 0) return;   // 只處理鍵盤觸發的 click（指標由 pointerup 處理）
      var head = e.target.closest('[data-drag]'), port = e.target.closest('.bgw-port');
      if (port) arm({ node: port.getAttribute('data-from'), port: port.getAttribute('data-port') });
      else if (head) tapNode(head.getAttribute('data-drag'));
    });
  }
  function tapNode(id) {
    if (armed) { var a = armed; armed = null; markPorts(); connect(a, id); return; }
    if (sel === id) { editNode(id); return; }
    sel = id; selEdge = null; markSel(); drawWires(); inspector(); keepAboveBar(id);
  }
  /** 選到的節點如果被底部的操作列蓋住，把圖面往上挪到看得見（第二下點得到它） */
  function keepAboveBar(id) {
    var ne = nodeEl(id), bar = el.querySelector('#bgw-ginsp'); if (!ne || !bar || !G.pos[id]) return;
    var bottom = G.pos[id][1] * cam.k + cam.y + ne.offsetHeight * cam.k, limit = G.box.clientHeight - 12 - bar.offsetHeight - 10;
    var top = G.pos[id][1] * cam.k + cam.y;
    if (bottom > limit) { cam.y -= Math.min(bottom - limit, Math.max(0, top - 16)); applyCam(); }
  }
  function arm(from) {
    if (armed && armed.node === from.node && armed.port === from.port) { armed = null; hint(''); markPorts(); return; }
    armed = from; sel = null; selEdge = null; markSel(); markPorts(); inspector();
    var n = W.model.node(G.r, from.node);
    hint('接線：點要接到的節點（從「' + T.port(n, from.port) + '」出發）。點空白處取消。');
  }
  function markPorts() { if (!G) return; Array.prototype.forEach.call(G.sheet.querySelectorAll('.bgw-port'), function (b) { b.classList.toggle('is-armed', !!armed && b.getAttribute('data-from') === armed.node && b.getAttribute('data-port') === armed.port); }); G.box.classList.toggle('is-arming', !!armed); }
  function markSel() { if (!G) return; Array.prototype.forEach.call(G.sheet.querySelectorAll('.bgw-node'), function (n) { n.classList.toggle('is-sel', n.getAttribute('data-node-id') === sel); }); }
  function connect(from, to) {
    hint('');
    if (!to || to === from.node) return;
    var rid = cur, ok = app.edit('接線', function (q) { W.ops.edgeAdd(q, rid, from.node, from.port, to); });
    if (ok) app.toast('接好了：' + T.port(W.model.node(W.model.rule(app.project(), rid), from.node), from.port) + ' → ' + to);
  }
  var inspAt = 0;
  function now() { return root.performance && root.performance.now ? root.performance.now() : Date.now(); }
  function inspector() {
    var box = el && el.querySelector('#bgw-ginsp'); if (!box) return;
    inspAt = now();   // 剛換內容的操作列：同一下觸控補發的 click 不能點到它（onClick 擋掉 350ms 內的）
    var r = W.model.rule(app.project(), cur); if (!r) { box.innerHTML = ''; return; }
    if (sel && W.model.node(r, sel)) {
      var n = W.model.node(r, sel), d = N.get(n.type) || {}, ports = N.ports(n), free = ports.filter(function (pt) { return !(r.edges || []).some(function (e) { return e.from === n.id && e.port === pt; }); });
      box.innerHTML = '<div class="bgw-ginsp-in" style="--c:' + FAM_COLOR[d.family] + '"><div class="bgw-ginsp-t"><small>' + esc(FAM_ZH[d.family] || '') + '・' + esc(n.id) + '</small><b>' + esc(T.node(n, app.project(), app.names())) + '</b></div>' +
        '<div class="bgw-ginsp-a"><button type="button" class="bg-btn is-small" data-a="node-edit" data-node="' + esc(n.id) + '">' + icon('settings') + '參數</button>' +
        (free.length ? '<button type="button" class="bg-btn is-small is-ghost" data-a="node-add" data-from="' + esc(n.id) + '" data-port="' + esc(free[0]) + '" aria-label="從這裡接一個新節點">' + icon('plus') + '接新節點</button>' : '') +
        (n.id !== r.trigger ? '<button type="button" class="bg-btn is-small is-danger" data-a="node-del" data-node="' + esc(n.id) + '">' + icon('trash') + '刪除</button>' : '') + '</div></div>';
    } else if (selEdge) {
      var fn = W.model.node(r, selEdge.from);
      box.innerHTML = '<div class="bgw-ginsp-in" style="--c:var(--bg-brass)"><div class="bgw-ginsp-t"><small>連線</small><b>' + esc((N.get(fn.type) || {}).zh) + ' 的「' + esc(T.port(fn, selEdge.port)) + '」 → ' + esc((r.edges.filter(function (e) { return e.from === selEdge.from && e.port === selEdge.port; })[0] || {}).to || '') + '</b></div>' +
        '<div class="bgw-ginsp-a"><button type="button" class="bg-btn is-small is-danger" data-a="edge-del">' + icon('trash') + '刪除這條連線</button></div></div>';
    } else box.innerHTML = tipSeen() ? '' : '<div class="bgw-ginsp-in is-tip"><p class="bgw-ginsp-tip">' + TIP + '</p><div class="bgw-ginsp-a"><button type="button" class="bg-btn is-small is-ghost" data-a="g-tipok">知道了</button></div></div>';
  }
  var TIP = '點節點選取，再點一次改參數。從節點下方的輸出埠拉線（或點一下埠，再點目標節點）來接線；點一條線可以刪掉它。';
  function tipSeen() { try { return !!root.BGStore.prefs.get('workshop.graphTip', false); } catch (e) { return false; } }
  function delSel() {
    var rid = cur;
    if (sel) { var id = sel; if (app.edit('刪除節點', function (q) { W.ops.nodeRemove(q, rid, id, false); })) { sel = null; app.toast('刪掉了節點 ' + id); } }
    else if (selEdge) { var s = selEdge; if (app.edit('刪除連線', function (q) { W.ops.edgeRemove(q, rid, s.from, s.port); })) { selEdge = null; app.toast('刪掉了一條連線'); } }
  }
  function flash(id) {
    var n = el.querySelector('[data-node-id="' + (root.CSS && CSS.escape ? CSS.escape(id) : id) + '"]'); if (!n) return;
    if (view === 'graph' && G && G.pos[id]) { var W0 = G.box.clientWidth, H0 = G.box.clientHeight; cam.x = W0 / 2 - (G.pos[id][0] + NW / 2) * cam.k; cam.y = H0 / 3 - G.pos[id][1] * cam.k; applyCam(); }
    else { try { n.scrollIntoView({ block: 'center', behavior: U.reduced() ? 'auto' : 'smooth' }); } catch (e) { n.scrollIntoView(); } }
    n.classList.remove('is-flash'); void n.offsetWidth; n.classList.add('is-flash');
  }

  // ═════════════════════════════ 點擊與改動 ═════════════════════════════
  function onClick(e) {
    var b = e.target.closest('[data-a]'); if (!b || !el.contains(b)) return;
    if (b.closest('.bgw-ginsp') && now() - inspAt < 350) return;
    var a = b.getAttribute('data-a'), p = app.project();
    if (a === 'go-project') app.page.tab('project');
    else if (a === 'rule-open') { cur = b.getAttribute('data-id'); sel = null; selEdge = null; armed = null; render(); el.closest('.bg-scroll').scrollTop = 0; }
    else if (a === 'rule-back') R.back();
    else if (a === 'rule-toggle') { var id = b.getAttribute('data-id'), r0 = W.model.rule(p, id); app.edit((r0.enabled === false ? '啟用' : '停用') + '規則', function (q) { W.ops.ruleSet(q, id, { enabled: W.model.rule(q, id).enabled === false }); }); }
    else if (a === 'rule-add') addRule();
    else if (a === 'rule-menu') ruleMenu();
    else if (a === 'checks') { var ck = app.root.querySelector('[data-a="checks"]'); app.page.tab('project'); setTimeout(function () { var c = app.root.querySelector('#bgw-check'); if (c) c.click(); }, 60); }
    else if (a === 'view') { view = b.getAttribute('data-v'); try { root.BGStore.prefs.set('workshop.ruleView', view); } catch (x) { /* 略過 */ } armed = null; render(); }
    else if (a === 'mark') { var nid = b.getAttribute('data-node'); if (nid) { sel = nid; if (view === 'graph') { markSel(); inspector(); } flash(nid); editNode(nid); } }
    else if (a === 'node-edit') { var n0 = b.getAttribute('data-node'); if (view === 'graph' && !b.closest('.bgw-ginsp')) return; editNode(n0); }
    else if (a === 'node-add') palette({ node: b.getAttribute('data-from'), port: b.getAttribute('data-port') });
    else if (a === 'node-del') { sel = b.getAttribute('data-node'); delSel(); }
    else if (a === 'edge-del') delSel();
    else if (a === 'g-add') palette(sel ? (function () { var r = W.model.rule(p, cur), n = W.model.node(r, sel), free = N.ports(n).filter(function (pt) { return !(r.edges || []).some(function (x) { return x.from === n.id && x.port === pt; }); }); return free.length ? { node: n.id, port: free[0] } : null; })() : null);
    else if (a === 'g-fit') fit(true);
    else if (a === 'g-help') hint(TIP);
    else if (a === 'g-tipok') { try { root.BGStore.prefs.set('workshop.graphTip', true); } catch (x) { /* 略過 */ } inspector(); }
    else if (a === 'g-zin') zoom(1.2);
    else if (a === 'g-zout') zoom(1 / 1.2);
    else if (a === 'g-tidy') { var rr = W.model.rule(p, cur), pos = autoLayout(rr, heights()), rid = cur; app.edit('自動排列', function (q) { W.ops.layout(q, rid, pos); }); camFor = null; render(); }
  }
  function onChange() { /* 參數表單在抽屜裡自己處理 */ }

  function addRule() {
    var trig = N.list({ family: 'trigger', slice: 1 });
    var d = U.drawer(app.root, { title: '新規則從什麼時候開始？', body: '<p class="bg-body">每一條規則都從一個「觸發」開始：什麼事情發生時，接下來要做什麼。</p><div class="bgw-pal-list">' + trig.map(function (t) {
      return '<button type="button" class="bgw-pal-item" data-t="' + esc(t.type) + '" style="--c:' + FAM_COLOR.trigger + '"><b>' + esc(t.zh) + '</b><span>' + esc(t.help || '') + '</span></button>';
    }).join('') + '</div>' });
    d.body.addEventListener('click', function (e) {
      var b = e.target.closest('[data-t]'); if (!b) return;
      var t = b.getAttribute('data-t'), def = N.get(t);
      var id = app.edit('新增規則', function (q) { return W.ops.ruleAdd(q, { name: '新的規則：' + def.zh, trigger: t }); });
      d.close(); if (id) { cur = id; sel = null; render(); app.toast('新增了規則；點「當」改觸發的細節，點「＋」加下一步。'); }
    });
  }
  function ruleMenu() {
    var p = app.project(), r = W.model.rule(p, cur); if (!r) return;
    var body = '<label class="bg-field"><span>規則的名字</span><input class="bg-input" id="bgw-rname" maxlength="80" value="' + esc(r.name) + '"></label>' +
      '<div class="bgw-rset"><div class="bg-field"><span>優先權（同時觸發時，大的先跑）</span><div class="bgw-stepper"><button type="button" class="bg-ic" data-pr="-1" aria-label="優先權減一">−</button><output id="bgw-prio">' + (r.priority | 0) + '</output><button type="button" class="bg-ic" data-pr="1" aria-label="優先權加一">＋</button></div></div>' +
      '<div class="bg-field"><span>觸發次數</span>' + W.ui.chips('once', [{ id: 'none', zh: '每次' }, { id: 'perTurn', zh: '每回合一次' }, { id: 'perRound', zh: '每輪一次' }, { id: 'perGame', zh: '整局一次' }], r.once || 'none') + '</div>' +
      '<label class="bgw-switchrow"><span>啟用這條規則</span><button type="button" class="bg-switch" role="switch" id="bgw-ren" aria-checked="' + (r.enabled !== false) + '" aria-label="啟用這條規則"></button></label></div>' +
      '<div class="bgw-menu" style="margin-top:12px"><button type="button" class="bgw-menu-row" data-m="dup">' + icon('cards') + '<span><b>複製這條規則</b><small>行動 id 會換成新的</small></span></button>' +
      '<button type="button" class="bgw-menu-row" data-m="up">' + icon('chevron') + '<span><b>往前移</b><small>同優先權時，前面的先觸發</small></span></button>' +
      '<button type="button" class="bgw-menu-row is-danger" data-m="del">' + icon('trash') + '<span><b>刪除這條規則</b><small>綁著它的卡牌會解除綁定（可以復原）</small></span></button></div>';
    var d = U.drawer(app.root, { title: '規則設定', body: body, foot: '<button type="button" class="bg-btn is-primary is-wide" data-close>好了</button>', onClose: function () { var v = (d.body.querySelector('#bgw-rname') || {}).value; if (v && v !== (W.model.rule(app.project(), r.id) || {}).name) app.edit('改規則名字', function (q) { W.ops.ruleSet(q, r.id, { name: v }); }); } });
    d.body.addEventListener('click', function (e) {
      var pr = e.target.closest('[data-pr]'), ch = e.target.closest('[data-chip="once"]'), sw = e.target.closest('#bgw-ren'), m = e.target.closest('[data-m]'), rid = r.id;
      if (pr) { var v = Math.max(-99, Math.min(99, ((W.model.rule(app.project(), rid) || {}).priority | 0) + (+pr.getAttribute('data-pr')))); if (app.edit('改優先權', function (q) { W.ops.ruleSet(q, rid, { priority: v }); })) d.body.querySelector('#bgw-prio').textContent = v; }
      else if (ch) { var o = ch.getAttribute('data-v'); if (app.edit('改觸發次數', function (q) { W.ops.ruleSet(q, rid, { once: o }); })) Array.prototype.forEach.call(d.body.querySelectorAll('[data-chip="once"]'), function (x) { var on = x === ch; x.classList.toggle('is-on', on); x.setAttribute('aria-checked', on); }); }
      else if (sw) { var en = sw.getAttribute('aria-checked') !== 'true'; if (app.edit(en ? '啟用規則' : '停用規則', function (q) { W.ops.ruleSet(q, rid, { enabled: en }); })) sw.setAttribute('aria-checked', en); }
      else if (m) {
        m = m.getAttribute('data-m');
        if (m === 'dup') { var nid = app.edit('複製規則', function (q) { return W.ops.ruleDuplicate(q, rid); }); d.close(); if (nid) { cur = nid; render(); } }
        else if (m === 'up') { app.edit('移動規則', function (q) { W.ops.ruleMove(q, rid, -1); }); }
        else if (m === 'del') { d.close(); setTimeout(function () { U.confirm(app.root, { title: '刪除「' + r.name + '」？', text: '這條規則的節點會一起刪掉；綁著它的卡牌會解除綁定。刪錯了可以按上面的「復原」。', ok: '刪除', danger: true }).then(function (y) { if (y && app.edit('刪除規則', function (q) { W.ops.ruleRemove(q, rid); })) { cur = null; render(); } }); }, 340); }
      }
    });
  }

  // ───────── 新增節點：照十二個家族挑 ─────────
  function palette(from) {
    var rid = cur, r = W.model.rule(app.project(), rid); if (!r) return;
    var fams = N.FAMILIES.filter(function (f) { return f.id !== 'trigger'; });
    var start = 'action';
    var d = U.drawer(app.root, { title: from ? '接在後面的是…' : '加一個節點', cls: 'bgw-pal', body:
      '<div class="bg-seg bgw-famseg wk-cap-soft" data-wk-capsule="bgw-famseg" role="tablist" aria-label="節點家族">' + fams.map(function (f) { return '<button type="button" class="bg-seg-tab" role="tab" data-fam="' + f.id + '" aria-selected="' + (f.id === start) + '" style="--c:' + FAM_COLOR[f.id] + '"><i aria-hidden="true"></i>' + esc(f.zh) + '</button>'; }).join('') + '</div>' +
      '<p class="bg-small bgw-famnote" id="bgw-famnote"></p><div class="bgw-pal-list" id="bgw-pal-list"></div>' });
    function show(fid) {
      var f = N.FAMILIES.filter(function (x) { return x.id === fid; })[0];
      d.body.querySelector('#bgw-famnote').textContent = f.zh + ' ' + f.en + '：' + f.note;
      d.body.querySelector('#bgw-pal-list').innerHTML = N.list({ family: fid }).map(function (t) {
        var off = !t.slice;
        return '<button type="button" class="bgw-pal-item' + (off ? ' is-off' : '') + '" data-t="' + esc(t.type) + '" style="--c:' + FAM_COLOR[fid] + '"' + (off ? ' aria-disabled="true"' : '') + '><b>' + esc(t.zh) + (off ? U.tag('research') : '') + '</b><span>' + esc(t.help || '') + '</span></button>';
      }).join('');
      Array.prototype.forEach.call(d.body.querySelectorAll('[data-fam]'), function (x) { x.setAttribute('aria-selected', x.getAttribute('data-fam') === fid); });
    }
    show(start);
    d.body.addEventListener('click', function (e) {
      var fb = e.target.closest('[data-fam]'); if (fb) { show(fb.getAttribute('data-fam')); return; }
      var b = e.target.closest('[data-t]'); if (!b) return;
      if (b.getAttribute('aria-disabled') === 'true') { app.toast('這個節點研究中，還不能用。'); return; }
      var t = b.getAttribute('data-t'), xy = null;
      if (view === 'graph' && G) {
        var base = from && G.pos[from.node] ? G.pos[from.node] : toSheet([G.box.clientWidth / 2 - NW / 2 * cam.k, G.box.clientHeight / 2]);
        xy = from ? [base[0], base[1] + LAYER] : base;
      }
      var r1 = W.model.rule(app.project(), rid);
      var keep = pristine(r1) && view === 'graph' && G ? G.pos : null;
      var nid = app.edit('加節點「' + N.get(t).zh + '」', function (q) {
        if (keep) W.ops.layout(q, rid, keep);
        return W.ops.nodeAdd(q, rid, t, { from: from || undefined, x: xy ? xy[0] : 0, y: xy ? xy[1] : 0 });
      });
      d.close();
      if (nid) { sel = nid; render(); setTimeout(function () { flash(nid); editNode(nid); }, 340); }
    });
  }

  // ═════════════════════════════ 參數表單 ═════════════════════════════
  var openDrawer = null;
  function closeInspector() { if (openDrawer) { openDrawer.close(); openDrawer = null; } }
  function editNode(nodeId) {
    var rid = cur, p = app.project(), r = W.model.rule(p, rid), n = W.model.node(r, nodeId); if (!n) return;
    var d0 = N.get(n.type);
    if (!d0) { app.toast('不認得的節點種類', 'error'); return; }
    var dr = U.drawer(app.root, { title: d0.zh, cls: 'bgw-pdrawer', body: '<div id="bgw-pform"></div>', foot: '<button type="button" class="bg-btn is-primary is-wide" data-close>好了</button>', onClose: function () { openDrawer = null; } });
    openDrawer = dr;
    var form = dr.body.querySelector('#bgw-pform');
    function paint() {
      var p1 = app.project(), r1 = W.model.rule(p1, rid), n1 = W.model.node(r1, nodeId); if (!n1) { dr.close(); return; }
      var d = N.get(n1.type), sc = W.model.scope(r1)[nodeId] || {}, mk = app.marks.nodes[rid + '/' + nodeId] || [];
      var same = N.list({ family: d.family, slice: 1 });
      form.innerHTML = '<div class="bgw-pf-head" style="--c:' + FAM_COLOR[d.family] + '"><small>' + esc(FAM_ZH[d.family]) + '・節點 ' + esc(nodeId) + '</small><p class="bgw-pf-say">' + esc(T.node(n1, p1, app.names())) + '</p><p class="bg-small">' + esc(d.help || '') + '</p></div>' +
        (mk.length ? '<ul class="bgw-mk' + (mk.some(function (x) { return x.kind === 'error'; }) ? ' is-err' : '') + '">' + mk.map(function (x) { return '<li><span class="bgw-mk-row">' + icon(x.kind === 'error' ? 'warn' : 'info') + '<span>' + esc(x.msg) + (x.at.field ? '<small>' + esc(x.at.field) + '</small>' : '') + '</span></span></li>'; }).join('') + '</ul>' : '') +
        (same.length > 1 ? W.ui.field(d.family === 'trigger' ? '觸發的種類' : '節點的種類', W.ui.select('__type', same.map(function (t) { return { id: t.type, zh: t.zh }; }), n1.type)) : '') +
        Object.keys(d.params).map(function (k) { return paramRow(p1, r1, n1, k, d.params[k], sc, mk); }).join('') +
        (Object.keys(d.params).length ? '' : '<p class="bg-small" style="margin-top:12px">這個節點不需要設定。</p>') +
        '<p class="bgw-ctxnote">這裡可以用的情境：' + (Object.keys(sc).length ? Object.keys(sc).map(function (k) { return '<b>' + esc(T.CTX_ZH[k] || k) + '</b>'; }).join('、') : '（沒有）') + '</p>' +
        (nodeId !== r1.trigger ? '<button type="button" class="bg-btn is-danger is-small bgw-pf-del" data-pf="del">' + icon('trash') + '刪除這個節點</button>' : '');
    }
    function setParam(k, v, label) {
      var ok = app.edit('改「' + d0.zh + '」的' + (label || k), function (q) { W.ops.param(q, rid, nodeId, k, v); });
      if (ok) { app.revalidate(true); paint(); }
    }
    form.addEventListener('change', function (e) {
      var t = e.target, f = t.getAttribute('data-f'); if (!f) return;
      if (f === '__type') { var ty = t.value; if (app.edit('換節點種類', function (q) { W.ops.nodeType(q, rid, nodeId, ty); })) { app.revalidate(true); paint(); } return; }
      var spec = JSON.parse(t.getAttribute('data-spec') || '{}');
      var n1 = W.model.node(W.model.rule(app.project(), rid), nodeId), d = N.get(n1.type), sch = d.params[spec.k] || {};
      var val = clone(n1.params && n1.params[spec.k]);
      var x = t.type === 'number' ? (t.value === '' ? null : Math.round(+t.value)) : t.value;
      if (spec.path) {       // 運算式樹裡的某個位置
        val = exprSet(val === undefined ? clone(sch.def) : val, spec.path, spec.role, x, spec.want);
        setParam(spec.k, val, sch.zh);
      } else if (spec.role === 'enum' || spec.role === 'ref' || spec.role === 'text') setParam(spec.k, x === '' && !sch.req ? undefined : x, sch.zh);
      else if (spec.role === 'num') setParam(spec.k, x == null ? undefined : Math.max(sch.min == null ? -1e9 : sch.min, Math.min(sch.max == null ? 1e9 : sch.max, x)), sch.zh);
      else if (spec.role === 'envval') setParam('value', x, '值');
      else if (spec.role === 'listf') { var arr = clone(val) || []; arr[spec.i] = Object.assign({}, arr[spec.i]); arr[spec.i][spec.f] = spec.f === 'weight' || spec.f === 'amount' && false ? Math.max(0, Math.round(+x || 0)) : x; if (spec.f === 'id') arr[spec.i].id = String(x).toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^[^a-z]+/, 'o').slice(0, 24) || 'o'; setParam(spec.k, arr, sch.zh); }
    });
    form.addEventListener('click', function (e) {
      var b = e.target.closest('[data-pf]'); if (!b) return;
      var a = b.getAttribute('data-pf'), spec = JSON.parse(b.getAttribute('data-spec') || '{}');
      var n1 = W.model.node(W.model.rule(app.project(), rid), nodeId), d = N.get(n1.type), sch = d.params[spec.k] || {}, val = clone(n1.params && n1.params[spec.k]);
      if (a === 'del') { dr.close(); var id0 = nodeId; if (app.edit('刪除節點', function (q) { W.ops.nodeRemove(q, rid, id0); })) { sel = null; app.toast('刪掉了「' + d.zh + '」；前後已經接起來'); } return; }
      if (a === 'chip') { var v = b.getAttribute('data-v'); setParam(spec.k, v === '' ? undefined : v, sch.zh); return; }
      if (a === 'ids') { var arr = Array.isArray(val) ? val.slice() : [], v2 = b.getAttribute('data-v'), i = arr.indexOf(v2); if (i >= 0) arr.splice(i, 1); else arr.push(v2); setParam(spec.k, arr, sch.zh); return; }
      if (a === 'clear') { setParam(spec.k, undefined, sch.zh); return; }
      if (a === 'target') {
        var kd = b.getAttribute('data-v'), hz = (app.project().zones || []).filter(function (z) { return z.kind === 'hand'; })[0];
        setParam(spec.k, kd === 'none' ? { kind: 'none' } : kd === 'card' ? { kind: 'card', from: { zone: [hz ? hz.id : 'hand', { ctx: 'actor' }] } } : kd === 'tile' ? { kind: 'tile', from: { tiles: { owner: 'self' } } } : { kind: 'seat', from: { seats: { alive: true, notActor: true } } }, sch.zh);
        return;
      }
      if (a === 'list-add') { var L = clone(val) || []; var nid = 'o' + (L.length + 1); while (L.some(function (x) { return x.id === nid; })) nid += 'x'; L.push(spec.kind === 'branches' ? { id: nid, weight: 1 } : spec.kind === 'options' ? { id: nid, label: '選項' + (L.length + 1) } : spec.kind === 'cost' ? { res: ((app.project().resources || [])[0] || {}).id, amount: { lit: 0 } } : { label: '分數', expr: { lit: 0 } }); setParam(spec.k, L, sch.zh); return; }
      if (a === 'list-del') { var L2 = clone(val) || []; L2.splice(spec.i, 1); setParam(spec.k, L2, sch.zh); return; }
      if (a === 'bool-add') { setParam(spec.k, exprSet(val, spec.path, 'bool-add', null), sch.zh); return; }
      if (a === 'bool-del') { setParam(spec.k, exprSet(val, spec.path, 'bool-del', spec.i), sch.zh); return; }
    });
    paint();
  }
  function specAttr(o) { return ' data-spec="' + esc(JSON.stringify(o)) + '"'; }
  function paramRow(p, r, n, k, s, sc, mk) {
    var v = n.params ? n.params[k] : undefined, label = s.zh + (s.req ? '' : '');
    var err = mk.filter(function (x) { return x.at.field && (x.at.field === 'params.' + k || x.at.field.indexOf('params.' + k + '.') === 0 || x.at.field.indexOf('params.' + k + '[') === 0); })[0];
    var inner = '';
    if (n.type === 'env.set' && k === 'value') {
      var opts = (p.env && p.env.options && p.env.options[n.params.key || 'time']) || [];
      inner = '<select class="bg-input bgw-select" data-f="p"' + specAttr({ k: k, role: 'envval' }) + '>' + opts.map(function (o) { return '<option value="' + esc(o) + '"' + (o === v ? ' selected' : '') + '>' + esc(vz(o)) + '</option>'; }).join('') + (opts.indexOf(v) < 0 ? '<option value="' + esc(v || '') + '" selected>' + esc(v || '（未選）') + '</option>' : '') + '</select>';
    } else if (s.k === 'enum') {
      var vals = s.values.map(function (x) { var tt = N.TILE_TYPES.filter(function (t) { return t.id === x; })[0]; return { id: x, zh: vz(x, k), off: tt && !tt.slice }; });
      if (!s.req && s.def === undefined) vals.unshift({ id: '', zh: '不限' });
      var cv = v === undefined ? (s.def === undefined ? '' : s.def) : v;
      inner = vals.length <= 5 ? '<div class="bgw-chips">' + vals.map(function (x) { return '<button type="button" class="bgw-chip' + (x.id === cv ? ' is-on' : '') + '" data-pf="chip" data-v="' + esc(x.id) + '"' + specAttr({ k: k }) + ' aria-pressed="' + (x.id === cv) + '"' + (x.off ? ' disabled' : '') + '>' + esc(x.zh) + '</button>'; }).join('') + '</div>'
        : '<select class="bg-input bgw-select" data-f="p"' + specAttr({ k: k, role: 'enum' }) + '>' + vals.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === cv ? ' selected' : '') + (x.off ? ' disabled' : '') + '>' + esc(x.zh) + (x.off ? '（尚未接入）' : '') + '</option>'; }).join('') + '</select>';
    } else if (s.k === 'ref') {
      var list = refList(p, s.ref);
      inner = '<select class="bg-input bgw-select" data-f="p"' + specAttr({ k: k, role: 'ref' }) + '>' + (s.req ? '' : '<option value="">（不選）</option>') + list.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === v ? ' selected' : '') + '>' + esc(x.zh) + '</option>'; }).join('') + (v && !list.some(function (x) { return x.id === v; }) ? '<option value="' + esc(v) + '" selected>（不存在：' + esc(v) + '）</option>' : '') + '</select>';
    } else if (s.k === 'num') {
      inner = '<input class="bg-input" type="number" inputmode="numeric" data-f="p"' + specAttr({ k: k, role: 'num' }) + ' value="' + esc(v == null ? (s.def == null ? '' : s.def) : v) + '"' + (s.min != null ? ' min="' + s.min + '"' : '') + (s.max != null ? ' max="' + s.max + '"' : '') + '>';
    } else if (s.k === 'text') {
      inner = '<input class="bg-input" type="text" data-f="p"' + specAttr({ k: k, role: 'text' }) + ' value="' + esc(v == null ? (typeof s.def === 'string' ? s.def : '') : v) + '" maxlength="200" autocomplete="off">';
    } else if (s.k === 'ids') {
      var phs = refList(p, s.ref), arr = Array.isArray(v) ? v : [];
      inner = '<div class="bgw-chips">' + phs.map(function (x) { var on = arr.indexOf(x.id) >= 0; return '<button type="button" class="bgw-chip' + (on ? ' is-on' : '') + '" data-pf="ids" data-v="' + esc(x.id) + '"' + specAttr({ k: k }) + ' aria-pressed="' + on + '">' + esc(x.zh) + '</button>'; }).join('') + '</div><small class="bgw-hint">都不選＝任何階段</small>';
    } else if (s.k === 'raw') inner = rawEditor(p, n, k, v, sc);
    else if (s.k === 'set') inner = setEditor(p, k, v === undefined ? s.def : v, [], sc, 0);
    else inner = exprEditor(p, k, v === undefined ? s.def : v, [], wantOf(s.k), sc, 0);
    var clr = !s.req && v !== undefined && s.k !== 'enum' && s.k !== 'ref' ? '<button type="button" class="bgw-clear" data-pf="clear"' + specAttr({ k: k }) + '>清除（用預設）</button>' : '';
    return '<div class="bgw-prow2' + (err ? ' has-err' : '') + '"><div class="bgw-prow2-h"><span>' + esc(label) + (s.req ? '' : '<i>可不填</i>') + '</span>' + clr + '</div>' + (s.help ? '<small class="bgw-hint">' + esc(s.help) + '</small>' : '') + inner + (err ? '<em class="bgw-err" role="alert">' + esc(err.msg) + '</em>' : '') + '</div>';
  }
  function refList(p, ref) {
    var b = W.model.board(p) || {};
    if (ref === 'tiles') return (b.tiles || []).map(function (t) { return { id: t.tileId, zh: t.name + '（' + t.tileId + '）' }; });
    if (ref === 'districts') return (b.districts || []).map(function (d) { return { id: d.id, zh: d.name }; });
    return (p[ref] || []).map(function (x) { return { id: x.id, zh: W.model.nameOf(x.name) || x.id }; });
  }
  function wantOf(k) { return { int: 'int', bool: 'bool', seat: 'seat', tile: 'tile', card: 'card', piece: 'piece', id: 'any', val: 'any' }[k] || 'any'; }

  // ───────── 運算式編輯器（遞迴；只組資料） ─────────
  var MODES = {
    int: [['lit', '數字'], ['ctx', '情境'], ['res', '玩家的資源'], ['prop', '屬性'], ['var', '變數'], ['op', '計算'], ['sys', '內建'], ['eval', '總資產等'], ['count', '數量']],
    bool: [['lit', '是／否'], ['cmp', '比較'], ['and', '全部成立'], ['or', '任一成立'], ['not', '不是'], ['has', '持有'], ['ctx', '情境'], ['prop', '屬性']],
    seat: [['ctx', '情境'], ['prop', '屬性'], ['lit', '固定的席位']],
    tile: [['ctx', '情境'], ['lit', '固定的地塊'], ['eval', '前方最近的'], ['prop', '屬性']],
    card: [['ctx', '情境']], piece: [['ctx', '情境'], ['prop', '屬性']],
    any: [['lit', '固定值'], ['ctx', '情境'], ['res', '玩家的資源'], ['prop', '屬性'], ['var', '變數'], ['op', '計算'], ['sys', '內建'], ['env', '環境'], ['eval', '總資產等']]
  };
  function modeOf(v) {
    if (!isObj(v)) return 'lit';
    var k = Object.keys(v)[0];
    if (k === 'bool') return v.bool[0] === 'not' ? 'not' : v.bool[0];
    return k;
  }
  function defFor(mode, want) {
    switch (mode) {
      case 'lit': return { lit: want === 'bool' ? true : want === 'int' ? 0 : want === 'seat' ? 's1' : want === 'tile' ? null : 0 };
      case 'ctx': return { ctx: want === 'tile' ? 'tile' : want === 'card' ? 'card' : want === 'piece' ? 'piece' : want === 'int' ? 'sum' : 'actor' };
      case 'res': return { res: [{ ctx: 'actor' }, 'coin'] };
      case 'prop': return { prop: want === 'seat' ? ['ctx:tile', 'owner'] : want === 'piece' ? [{ ctx: 'actor' }, 'piece'] : ['ctx:tile', want === 'bool' ? 'built' : 'rent'] };
      case 'var': return { var: ['game', null, ''] };
      case 'op': return { op: ['add', { lit: 0 }, { lit: 0 }] };
      case 'cmp': return { cmp: ['ge', { res: [{ ctx: 'actor' }, 'coin'] }, { lit: 100 }] };
      case 'and': return { bool: ['and', { lit: true }, { lit: true }] };
      case 'or': return { bool: ['or', { lit: true }, { lit: false }] };
      case 'not': return { bool: ['not', { lit: false }] };
      case 'has': return { has: [{ ctx: 'actor' }, 'coin', { lit: 1 }] };
      case 'sys': return { sys: 'round' };
      case 'env': return { env: 'weather' };
      case 'eval': return want === 'tile' ? { eval: ['nextOfType', { ctx: 'tile' }, { lit: 'STATION' }] } : { eval: ['netWorth', { ctx: 'actor' }] };
      case 'count': return { count: { tiles: { owner: 'self' } } };
    }
    return { lit: 0 };
  }
  function getAt(v, path) { var o = v; for (var i = 0; i < path.length; i++) { if (o == null) return undefined; o = o[path[i]]; } return o; }
  function putAt(v, path, x) { if (!path.length) return x; var o = v; for (var i = 0; i < path.length - 1; i++) o = o[path[i]]; o[path[path.length - 1]] = x; return v; }
  /** 在運算式樹的 path 位置改值。role：mode（換種類）、lit-int、lit-text、ctx、res、prop-name、var-scope、var-name、op、cmp、sys、env、eval、filter-*… */
  function exprSet(root0, path, role, x, want) {
    var v = clone(root0);
    if (role === 'mode') return putAt(v, path, defFor(x, want));
    var node = getAt(v, path);
    switch (role) {
      case 'lit-int': return putAt(v, path, { lit: x == null ? 0 : x });
      case 'lit-bool': return putAt(v, path, { lit: x === 'true' });
      case 'lit-id': return putAt(v, path, { lit: x === '' ? null : x });
      case 'ctx': return putAt(v, path, { ctx: x });
      case 'res-name': node.res[1] = x; return v;
      case 'prop-name': node.prop[1] = x; return v;
      case 'prop-of': node.prop[0] = x === 'actor' ? { ctx: 'actor' } : x === 'it' ? { ctx: 'it' } : x === 'picked' ? { ctx: 'picked' } : x === 'target' ? { ctx: 'target' } : x; return v;
      case 'var-scope': node.var[0] = x; node.var[1] = x === 'game' ? null : x === 'seat' ? { ctx: 'actor' } : { ctx: 'tile' }; return v;
      case 'var-name': node.var[2] = x; return v;
      case 'op': node.op[0] = x; if ((x === 'neg' || x === 'abs') && node.op.length > 2) node.op.length = 2; else if (node.op.length < 3) node.op.push({ lit: 0 }); if (x === 'clamp' && node.op.length < 4) node.op.push({ lit: 100 }); if (x !== 'clamp' && node.op.length > 3) node.op.length = 3; return v;
      case 'cmp': node.cmp[0] = x; return v;
      case 'sys': node.sys = x; return v;
      case 'env': node.env = x; return v;
      case 'eval': node.eval = x === 'nextOfType' ? ['nextOfType', { ctx: 'tile' }, { lit: 'STATION' }] : x === 'distance' ? ['distance', { ctx: 'tile' }, { ctx: 'tile' }] : [x, { ctx: 'actor' }]; return v;
      case 'eval-type': node.eval[2] = { lit: x }; return v;
      case 'has-res': node.has[1] = x; return v;
      case 'bool-add': node.bool.push({ lit: true }); return v;
      case 'bool-del': if (node.bool.length > 2) node.bool.splice(x + 1, 1); return v;
      case 'set-mode': return putAt(v, path, x === 'tiles' ? { tiles: { owner: 'any' } } : x === 'seats' ? { seats: { alive: true } } : x === 'zone' ? { zone: [((W.app.project().zones || [])[0] || {}).id || 'deck', null] } : { list: [{ ctx: 'actor' }] });
      case 'filter': { var f = node.tiles; var key = want; if (x === '' || x == null) delete f[key]; else if (key === 'built') f.built = x === 'true'; else if (key === 'levelMin' || key === 'levelMax') f[key] = { lit: Math.max(0, Math.min(10, +x | 0)) }; else f[key] = x; return v; }
      case 'seats-f': { var sf = node.seats; if (x === 'on') sf[want] = true; else delete sf[want]; return v; }
      case 'zone-id': node.zone[0] = x; return v;
      case 'zone-seat': node.zone[1] = x === '' ? null : { ctx: x }; return v;
    }
    return v;
  }
  function ctxOptions(sc, want) {
    var keys = Object.keys(sc).filter(function (k) { var t = sc[k]; return want === 'any' || t === want || (want === 'int' && t === 'int') || (want === 'tile' && (t === 'tile' || t === 'id')) || (want === 'seat' && (t === 'seat' || t === 'id')) || (want === 'card' && (t === 'card' || t === 'id')) || (want === 'bool' && t === 'bool'); });
    return keys;
  }
  function sel2(role, opts, cur0, spec, aria) {
    return '<select class="bg-input bgw-select bgw-ex-sel" data-f="p"' + specAttr(Object.assign({ role: role }, spec)) + (aria ? ' aria-label="' + esc(aria) + '"' : '') + '>' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === cur0 ? ' selected' : '') + (o[2] ? ' disabled' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + (cur0 != null && !opts.some(function (o) { return o[0] === cur0; }) ? '<option value="' + esc(cur0) + '" selected>' + esc(String(cur0)) + '</option>' : '') + '</select>';
  }
  function exprEditor(p, k, v, path, want, sc, depth) {
    var mode = modeOf(v), modes = MODES[want] || MODES.any, sp = { k: k, path: path, want: want }, nm = W.app.names();
    if (depth > 4) return '<p class="bgw-ex-deep">' + esc(T.expr(v, nm)) + '</p>';
    var h = '<div class="bgw-ex" data-depth="' + depth + '"><div class="bgw-ex-row">' + sel2('mode', modes.map(function (m) { return [m[0], m[1]]; }), modes.some(function (m) { return m[0] === mode; }) ? mode : mode, sp, '種類');
    var body = '';
    switch (mode) {
      case 'lit': {
        var lv = isObj(v) ? v.lit : v;
        if (want === 'bool') body = sel2('lit-bool', [['true', '是'], ['false', '否']], String(!!lv), sp, '是或否');
        else if (want === 'tile') body = sel2('lit-id', [['', '（選一格）']].concat(refList(p, 'tiles').map(function (t) { return [t.id, t.zh]; })), lv == null ? '' : lv, sp, '地塊');
        else if (want === 'seat') body = sel2('lit-id', (p.seats.list || []).map(function (s, i) { return [s.id, '第 ' + (i + 1) + ' 位（' + s.name + '）']; }), lv, sp, '席位');
        else if (typeof lv === 'number' || want === 'int') body = '<input class="bg-input bgw-ex-num" type="number" inputmode="numeric" data-f="p"' + specAttr(Object.assign({ role: 'lit-int' }, sp)) + ' value="' + esc(typeof lv === 'number' ? lv : 0) + '" aria-label="數字">';
        else body = '<input class="bg-input" type="text" data-f="p"' + specAttr(Object.assign({ role: 'lit-id' }, sp)) + ' value="' + esc(lv == null ? '' : lv) + '" aria-label="值">';
        break;
      }
      case 'ctx': { var opts = ctxOptions(sc, want); if (opts.indexOf(v.ctx) < 0) opts.unshift(v.ctx); body = sel2('ctx', opts.map(function (c) { return [c, (T.CTX_ZH[c] || c) + (sc[c] ? '' : '（這裡沒有值）')]; }), v.ctx, sp, '情境'); break; }
      case 'res': body = '<span class="bgw-ex-lbl">誰</span>' + exprEditor(p, k, v.res[0], path.concat(['res', 0]), 'seat', sc, depth + 1) + sel2('res-name', (p.resources || []).map(function (r) { return [r.id, r.name]; }), v.res[1], sp, '資源'); break;
      case 'prop': {
        var of = v.prop[0], ofK = of === 'ctx:tile' ? 'ctx:tile' : of === 'ctx:card' ? 'ctx:card' : isObj(of) && of.ctx ? of.ctx : 'ctx:tile';
        var kind = ofK === 'ctx:card' || ofK === 'card' ? 'card' : ofK === 'ctx:tile' || ofK === 'tile' || ofK === 'picked' || ofK === 'to' ? 'tile' : 'seat';
        var props = Object.keys(N.PROPS[kind] || {}).filter(function (x) { return x.slice(-1) !== ':'; }).map(function (x) { return [x, T.PROP_ZH[x] || x]; });
        if (kind === 'tile') props = props.concat([['prop:salary', '薪水（數值 salary）'], ['prop:rest', '休息回饋（數值 rest）']]);
        if (kind === 'card') props = props.concat([['cost:coin', '費用（金幣）'], ['stat:level', '數值 level'], ['stat:levels', '數值 levels']]);
        body = sel2('prop-of', [['ctx:tile', '這一格'], ['ctx:card', '這張牌'], ['actor', '行動的人'], ['it', '這一位／這一項'], ['picked', '選中的'], ['target', '選的目標']], ofK, sp, '誰的') + sel2('prop-name', props, v.prop[1], sp, '哪個屬性');
        break;
      }
      case 'var': body = sel2('var-scope', [['game', '全場'], ['seat', '玩家的'], ['tile', '地塊的']], v.var[0], sp, '範圍') + sel2('var-name', [['', '（選變數）']].concat((p.variables || []).filter(function (x) { return (x.scope || 'game') === v.var[0]; }).map(function (x) { return [x.id, x.name]; })), v.var[2], sp, '變數'); break;
      case 'op': body = sel2('op', N.OPS.map(function (o) { return [o, { add: '加', sub: '減', mul: '乘', div: '除', mod: '餘數', min: '取小', max: '取大', neg: '負號', abs: '絕對值', clamp: '夾住', permille: '千分比' }[o]]; }), v.op[0], sp, '計算') + '<div class="bgw-ex-kids">' + v.op.slice(1).map(function (x, i) { return exprEditor(p, k, x, path.concat(['op', i + 1]), 'int', sc, depth + 1); }).join('') + '</div>'; break;
      case 'cmp': body = '<div class="bgw-ex-kids">' + exprEditor(p, k, v.cmp[1], path.concat(['cmp', 1]), 'any', sc, depth + 1) + sel2('cmp', N.CMPS.map(function (c) { return [c, T.CMP_ZH[c]]; }), v.cmp[0], sp, '比較') + exprEditor(p, k, v.cmp[2], path.concat(['cmp', 2]), 'any', sc, depth + 1) + '</div>'; break;
      case 'and': case 'or': body = '<div class="bgw-ex-kids">' + v.bool.slice(1).map(function (x, i) { return '<div class="bgw-ex-item">' + exprEditor(p, k, x, path.concat(['bool', i + 1]), 'bool', sc, depth + 1) + (v.bool.length > 3 ? '<button type="button" class="bgw-mini" data-pf="bool-del"' + specAttr({ k: k, path: path, i: i }) + ' aria-label="拿掉這個條件">' + icon('close') + '</button>' : '') + '</div>'; }).join('') + '<button type="button" class="bgw-mini is-add" data-pf="bool-add"' + specAttr({ k: k, path: path }) + '>' + icon('plus') + '再加一個條件</button></div>'; break;
      case 'not': body = '<div class="bgw-ex-kids">' + exprEditor(p, k, v.bool[1], path.concat(['bool', 1]), 'bool', sc, depth + 1) + '</div>'; break;
      case 'has': body = '<div class="bgw-ex-kids">' + exprEditor(p, k, v.has[0], path.concat(['has', 0]), 'seat', sc, depth + 1) + sel2('has-res', (p.resources || []).map(function (r) { return [r.id, r.name]; }), v.has[1], sp, '資源') + exprEditor(p, k, v.has[2], path.concat(['has', 2]), 'int', sc, depth + 1) + '</div>'; break;
      case 'sys': body = sel2('sys', Object.keys(T.SYS_ZH).map(function (s) { return [s, T.SYS_ZH[s]]; }), v.sys, sp, '內建值'); break;
      case 'env': body = sel2('env', N.ENV_KEYS.map(function (s) { return [s, T.ENV_ZH[s]]; }), v.env, sp, '環境'); break;
      case 'eval': {
        var evs = want === 'tile' ? [['nextOfType', '前方最近的某類地塊']] : Object.keys(N.EVALS).filter(function (x) { return N.EVALS[x].out === 'int'; }).map(function (x) { return [x, N.EVALS[x].zh]; });
        body = sel2('eval', evs, v.eval[0], sp, '計算') + '<div class="bgw-ex-kids">' + (v.eval[0] === 'nextOfType' ? exprEditor(p, k, v.eval[1], path.concat(['eval', 1]), 'tile', sc, depth + 1) + sel2('eval-type', N.TILE_TYPES.filter(function (t) { return t.slice; }).map(function (t) { return [t.id, t.zh]; }), isObj(v.eval[2]) ? v.eval[2].lit : 'STATION', sp, '地塊類型') :
          v.eval.slice(1).map(function (x, i) { return exprEditor(p, k, x, path.concat(['eval', i + 1]), (N.EVALS[v.eval[0]] || { args: [] }).args[i] || 'any', sc, depth + 1); }).join('')) + '</div>';
        break;
      }
      case 'count': body = '<div class="bgw-ex-kids">' + setEditor(p, k, v.count, path.concat(['count']), sc, depth + 1) + '</div>'; break;
      default: body = '<p class="bgw-ex-deep">' + esc(T.expr(v, nm)) + '</p>';
    }
    return h + (/^(op|cmp|and|or|not|has|count|eval)$/.test(mode) ? '</div>' + body : body + '</div>') + '</div>';
  }
  function setEditor(p, k, v, path, sc, depth, lock) {
    var mode = isObj(v) ? Object.keys(v)[0] : 'tiles', sp = { k: k, path: path };
    var h = '<div class="bgw-ex is-set" data-depth="' + depth + '">' + (lock ? '' : '<div class="bgw-ex-row">' + sel2('set-mode', [['tiles', '一些地塊'], ['seats', '一些玩家'], ['zone', '某個區域的牌'], ['list', '列出來']], mode, sp, '集合的種類') + '</div>');
    if (mode === 'tiles') {
      var f = v.tiles || {}, b = W.model.board(p) || {};
      var fs = function (key, opts, cv, aria) { return sel2('filter', opts, cv, { k: k, path: path, want: key }, aria); };
      h += '<div class="bgw-filter">' +
        fs('type', [['', '任何類型']].concat(N.TILE_TYPES.filter(function (t) { return t.slice; }).map(function (t) { return [t.id, t.zh]; })), f.type || '', '類型') +
        fs('owner', [['', '誰擁有都可以'], ['self', '自己的'], ['other', '別人的'], ['none', '沒人擁有'], ['any', '有人擁有']], typeof f.owner === 'string' ? f.owner : '', '擁有者') +
        fs('built', [['', '蓋了沒都可以'], ['true', '有建築'], ['false', '還沒蓋']], f.built === undefined ? '' : String(f.built), '建築') +
        fs('district', [['', '任何分區']].concat((b.districts || []).map(function (d) { return [d.id, d.name]; })), f.district || '', '分區') +
        fs('levelMax', [['', '任何等級']].concat([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return [String(n), '不超過 ' + n + ' 級']; })), f.levelMax && isObj(f.levelMax) ? String(f.levelMax.lit) : '', '最高等級') + '</div>';
    } else if (mode === 'seats') {
      var sf = v.seats || {};
      h += '<div class="bgw-filter">' + sel2('seats-f', [['on', '只算還在場的'], ['', '包含出局的']], sf.alive ? 'on' : '', { k: k, path: path, want: 'alive' }, '出局的') + sel2('seats-f', [['', '包含行動的人'], ['on', '不含行動的人']], sf.notActor ? 'on' : '', { k: k, path: path, want: 'notActor' }, '行動的人') + '</div>';
    } else if (mode === 'zone') {
      h += '<div class="bgw-filter">' + sel2('zone-id', refList(p, 'zones').map(function (z) { return [z.id, z.zh]; }), v.zone[0], sp, '區域') + sel2('zone-seat', [['', '共用的'], ['actor', '行動的人的'], ['it', '這一位的']], isObj(v.zone[1]) ? v.zone[1].ctx : '', sp, '誰的') + '</div>';
    } else if (mode === 'list') {
      h += '<div class="bgw-ex-kids">' + (v.list || []).map(function (x, i) { return exprEditor(p, k, x, path.concat(['list', i]), 'any', sc, depth + 1); }).join('') + '</div>';
    }
    return h + '</div>';
  }
  function rawEditor(p, n, k, v, sc) {
    if (k === 'cond' || k === 'enabledIf' || k === 'targetIf') return (v === undefined && k !== 'cond' ? '<small class="bgw-hint">現在沒有條件（永遠可以）。改下面就會加上條件。</small>' : '') + exprEditor(p, k, v === undefined ? { lit: true } : v, [], 'bool', Object.assign({ target: 'id' }, sc), 0);
    if (k === 'by') return exprEditor(p, k, v, [], 'int', Object.assign({ it: 'seat' }, sc), 0);
    if (k === 'filter') return setEditor(p, k, { tiles: v || {} }, [], sc, 0, true);
    if (k === 'target') {
      var tv = v || { kind: 'none' };
      return '<div class="bgw-chips">' + [['none', '不需要目標'], ['card', '手上的一張牌'], ['tile', '一格地塊'], ['seat', '一位玩家']].map(function (o) { return '<button type="button" class="bgw-chip' + (o[0] === tv.kind ? ' is-on' : '') + '" data-pf="target" data-v="' + o[0] + '"' + specAttr({ k: k }) + ' aria-pressed="' + (o[0] === tv.kind) + '">' + esc(o[1]) + '</button>'; }).join('') + '</div>' +
        (tv.kind !== 'none' && tv.from ? '<small class="bgw-hint">從哪些裡面選：' + esc(T.set(tv.from, W.app.names())) + '（每一個都是一顆按鈕）</small>' + setEditor(p, k, tv.from, ['from'], sc, 1) : '');
    }
    if (k === 'options' || k === 'branches' || k === 'cost' || k === 'rows') {
      var L = Array.isArray(v) ? v : [];
      return '<ul class="bgw-plist2">' + L.map(function (x, i) {
        var cells = k === 'options' ? '<input class="bg-input" data-f="p"' + specAttr({ k: k, role: 'listf', i: i, f: 'label' }) + ' value="' + esc(x.label || '') + '" aria-label="選項文字" maxlength="40">' :
          k === 'branches' ? '<span class="bgw-ex-lbl">' + esc(x.id) + '</span><input class="bg-input bgw-ex-num" type="number" min="0" data-f="p"' + specAttr({ k: k, role: 'listf', i: i, f: 'weight' }) + ' value="' + esc(x.weight | 0) + '" aria-label="權重">' :
          k === 'cost' ? sel2('listf', (p.resources || []).map(function (r) { return [r.id, r.name]; }), x.res, { k: k, i: i, f: 'res' }, '資源') + exprEditor(p, k, x.amount, [i, 'amount'], 'int', Object.assign({ target: 'id' }, sc), 1) :
          '<input class="bg-input" data-f="p"' + specAttr({ k: k, role: 'listf', i: i, f: 'label' }) + ' value="' + esc(x.label || '') + '" aria-label="計分列的名字">' + exprEditor(p, k, x.expr, [i, 'expr'], 'int', Object.assign({ it: 'seat' }, sc), 1);
        return '<li>' + cells + '<button type="button" class="bgw-mini" data-pf="list-del"' + specAttr({ k: k, i: i }) + ' aria-label="拿掉第 ' + (i + 1) + ' 項">' + icon('close') + '</button></li>';
      }).join('') + '</ul><button type="button" class="bgw-mini is-add" data-pf="list-add"' + specAttr({ k: k, kind: k }) + '>' + icon('plus') + { options: '加一個選項', branches: '加一條分支', cost: '加一項費用', rows: '加一列計分' }[k] + '</button>';
    }
    return '<p class="bgw-ex-deep">' + esc(JSON.stringify(v)).slice(0, 200) + '</p>';
  }
  // 地塊篩選（tile.is 的 filter）：表單用 { tiles: … } 包起來編，寫回時拆開
  var _exprSet = exprSet;
  exprSet = function (root0, path, role, x, want) {
    if (role === 'filter' && root0 && !root0.tiles && !path.length) { var out = _exprSet({ tiles: clone(root0 || {}) }, [], role, x, want); return out.tiles; }
    return _exprSet(root0, path, role, x, want);
  };
})(window);
