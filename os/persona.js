/* PERSONA STUDIO 人格調配工作室（os/Persona.html）
 * 不用重新創角色：在保留外貌、身世、記憶、身份與說話習慣的前提下，把性格包混成一份「人格配方」，存成這位角色的人格存檔，一鍵切換。
 * - 資料與演算：../yw-persona.js（window.YWPersona）；配方存在 localStorage「warmth.persona.v1」
 * - 套用中的配方由外殼的聊天提示詞讀（index.app.js 的 ywPersonaP／ywPersonaG），下一則回覆就生效
 * - 從聊天資料卡進來：sessionStorage「warmth.persona.char」＝角色 id（os/char-plus.js 寫）
 * - 對話預覽：POST /api/ai/design（用你目前的 AI 設定；官方模型照聊天計費），同一句話比較原本的 TA 和套用配方後的 TA
 * - 商店：內測期間全部開放、不扣虹幣，價格只是標示
 * - 香水：每個性格包是一種香材，分前調／中調／基調（YWPersona.notes）；調配台上是 3D 香水瓶（persona-3d.js，開不了 WebGL 就用 2D 的 persona-bottles.js），
 *   調好按「去裝瓶」進裝瓶台挑瓶型和金飾、封瓶存檔 */
(function () {
  'use strict';
  var W = window.WOS, P = window.YWPersona, B = window.PSBottles;
  var root = document.getElementById('psroot'), view = document.getElementById('psview'), tabsEl = document.getElementById('pstabs');
  var sheetWrap = document.getElementById('pssheet'), toastEl = document.getElementById('pstoast'), whoEl = document.getElementById('pswho');
  if (!root || !W || !P || !B) return;

  var TABS = [['mix', '調配'], ['dex', '圖鑑'], ['recipes', '配方'], ['saves', '存檔'], ['shop', '商店']];
  var ROLES = ['主人格', '副人格', '輔助人格', '附加人格', '微量人格'];
  var MODES = [['simple', '簡易', 3], ['adv', '進階', 5], ['expert', '專家', 5]];
  var LAYERS = [['mask', '表人格 MASK', '公開場合、社群、初次見面時的樣子'], ['core', '內在人格 CORE', '私下的思考、興趣、日記風格'], ['shadow', '隱藏劇情人格 SHADOW', '只在病嬌模式等指定劇情裡出現']];
  var S = { chars: [], cid: '', tab: 'mix', rc: P.blank(), slotId: '', slotName: '', dirty: false, dex: 'A', q: '', open: {}, pv: null, pvBusy: false, pvLine: '今天下雨了，你在做什麼？' };

  // ---------- 小工具 ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  var tT = 0;
  function toast(m, ms) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2400); }
  function charOf(id) { for (var i = 0; i < S.chars.length; i++) if (S.chars[i].id === id) return S.chars[i]; return null; }
  function cur() { return charOf(S.cid); }
  function avatarHtml(c, cls) { var src = c && (c.avatar || (c.data && c.data.avatar)); return '<span class="' + (cls || 'ps-av') + '">' + (src ? '<img src="' + esc(src) + '" alt="">' : esc((c && c.name || '？').slice(0, 1))) + '</span>'; }
  function limit() { for (var i = 0; i < MODES.length; i++) if (MODES[i][0] === S.rc.mode) return MODES[i][2]; return 3; }
  function packChip(id, extra) { var p = P.PACK[id]; return '<i class="ps-dot" style="background:' + P.packColor(id) + '"></i>' + esc(p ? p.n : id) + (extra || ''); }
  function fmt(t) { var d = new Date(t), z = function (n) { return (n < 10 ? '0' : '') + n; }; return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + z(d.getHours()) + ':' + z(d.getMinutes()); }
  function touch() { S.dirty = true; S.pv = null; }
  function copy(text, ok) {
    var done = function () { toast(ok || '已複製'); };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(done, fallback); return; } } catch (e) { /* 往下 */ }
    fallback();
    function fallback() { var t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('複製不了，請長按選取'); } t.remove(); }
  }

  // ---------- 角色 ----------
  function loadChars() {
    return W.api('/api/characters').then(function (r) {
      var list = (r && (r.characters || r)) || [];
      S.chars = (Array.isArray(list) ? list : []).filter(function (c) { return c && c.id && c.kind !== 'npc'; });
    }, function () { S.chars = []; });
  }
  function pickChar(id) {
    S.cid = id; try { sessionStorage.setItem('warmth.persona.char', id); } catch (e) { /* 略過 */ }
    var a = P.store.active(id);
    if (a) { S.rc = P.norm(a.recipe); S.slotId = a.id; S.slotName = a.name; } else { var m = S.rc.mode; S.rc = P.blank(); S.rc.mode = m; S.slotId = ''; S.slotName = ''; }
    S.dirty = false; S.pv = null; paintWho();
  }
  function paintWho() { var c = cur(); whoEl.innerHTML = c ? avatarHtml(c, 'ps-av sm') + '<span>' + esc(c.name) + '</span>' : '<span>選角色</span>'; }

  // ---------- 外框 ----------
  function paintTabs() { tabsEl.innerHTML = TABS.map(function (t) { return '<button type="button" role="tab" data-a="tab" data-k="' + t[0] + '" aria-selected="' + (S.tab === t[0]) + '">' + t[1] + '</button>'; }).join(''); }
  function render(keep) {
    var y = view.scrollTop; paintTabs();
    var h = { mix: vMix, dex: vDex, recipes: vRecipes, saves: vSaves, shop: vShop }[S.tab]();
    view.innerHTML = '<div class="ps-in' + (keep ? ' still' : '') + '">' + h + '</div>';
    if (keep) view.scrollTop = y; else view.scrollTop = 0;
    if (stageEl.hidden) mount3d();
  }

  // ---------- 香水瓶（畫法在 persona-bottles.js） ----------
  function bottle(rc, size) { return B.svg(P, rc, size === true ? 'big' : size || 'mid'); }
  function flaconHtml() {
    var rc = S.rc, cb = B.find(B.LIST, rc.bottle), cf = B.find(B.FIN, rc.finish);
    return '<div class="ps-h"><b>挑一只香水瓶</b><span>' + esc(cb.n) + ' · ' + esc(cf.n) + '</span></div>' +
      '<div class="ps-bots" role="radiogroup" aria-label="瓶型">' + B.LIST.map(function (b) {
        return '<button type="button" class="ps-bot" role="radio" data-a="bottle" data-k="' + b.id + '" aria-checked="' + (rc.bottle === b.id) + '">' + B.svg(P, rc, 'sm', { bottle: b.id }) + '<b>' + esc(b.n) + '</b><small>' + esc(b.en) + '</small></button>';
      }).join('') + '</div>' +
      '<div class="ps-fins" role="radiogroup" aria-label="金飾"><span>金飾</span>' + B.FIN.map(function (f) {
        return '<button type="button" class="ps-fin" role="radio" data-a="finish" data-k="' + f.id + '" aria-checked="' + (rc.finish === f.id) + '"><i style="background:linear-gradient(135deg,' + f.c[0] + ',' + f.c[1] + ' 45%,' + f.c[2] + ' 70%,' + f.c[0] + ')"></i>' + esc(f.n) + '</button>';
      }).join('') + '</div>';
  }

  // ---------- 香調金字塔 ----------
  function notesHtml() {
    var nt = P.notes(S.rc);
    return '<div class="ps-pyr">' + P.NOTES.map(function (N, i) {
      var list = nt[N.id];
      return '<div class="ps-tier t' + i + '"><div class="ps-tl"><b>' + N.n + '</b><small>' + N.fr + '</small></div><div class="ps-tc">' +
        (list.length ? list.map(function (x) { return '<span class="ps-nc" style="--c:' + (x.id ? P.packColor(x.id) : B.BASE_TINT) + '"><i></i>' + esc(x.scent) + '<small>' + esc(x.n) + ' ' + (Math.round(x.pct * 10) / 10) + '%</small></span>'; }).join('') : '<span class="ps-te">還空著</span>') + '</div></div>';
    }).join('') + '</div>' +
      '<dl class="ps-nd">' + P.NOTES.map(function (N) { return '<dt>' + N.n + '</dt><dd>' + esc(N.d) + '</dd>'; }).join('') + '</dl>' +
      '<p class="ps-mini">每個性格包是一種香材，會先放在它天生的那一調；在上面的性格配方裡可以把它挪到別層。瓶子裡的液體也照這個分層：基調沉在最下面，前調浮在最上面。</p>';
  }

  // ---------- 3D 香水 ----------
  var V3D = 'persona-3d.js?v=20261209c';
  function has3d() { return !!(window.PS3D && window.PS3D.ok); }
  function mount3d() {
    if (!has3d()) return;
    var el = !stageEl.hidden ? stageEl.querySelector('[data-3d]') : view.querySelector('[data-3d]');
    if (!el) { window.PS3D.detach(); return; }
    window.PS3D.set(S.rc); window.PS3D.attach(el);
  }
  function load3d() {
    try {
      import('./' + V3D).then(function () { if (has3d()) mount3d(); }, function (e) { console.warn('[persona] 3D 香水載入失敗，用 2D', e); });
    } catch (e) { /* 不支援動態載入：留在 2D */ }
  }
  document.addEventListener('ps3d-lost', function () { render(true); if (!stageEl.hidden) paintStage(); });

  // ---------- 裝瓶台 ----------
  var stageEl = document.createElement('div');
  stageEl.className = 'ps-stage'; stageEl.hidden = true; stageEl.setAttribute('role', 'dialog'); stageEl.setAttribute('aria-modal', 'true'); stageEl.setAttribute('aria-label', '裝瓶台');
  root.appendChild(stageEl);
  function labelHtml() {
    var rc = S.rc, c = cur(), nt = P.notes(rc), line = function (k) { return nt[k].map(function (x) { return esc(x.scent); }).join('、') || '—'; };
    return '<small class="ps-lb-k">EAU DE PERSONA</small><b class="ps-lb-n">' + esc(rc.name || '未命名的香') + '</b><span class="ps-lb-for">pour ' + esc(c ? c.name : '') + '</span>' +
      '<dl class="ps-lb-dl"><dt>前調</dt><dd>' + line('t') + '</dd><dt>中調</dt><dd>' + line('h') + '</dd><dt>基調</dt><dd>' + line('b') + '</dd></dl>';
  }
  function paintStage() {
    var c = cur(); if (!c) return;
    stageEl.innerHTML = '<header class="ps-top"><button type="button" class="ps-ic" data-a="stageClose" aria-label="回調配台">' + svg('M15 5l-7 7 7 7') + '</button><div class="ps-tt"><b>FLACONNAGE</b><small>裝瓶台 · 挑一只喜歡的瓶子</small></div><i></i></header>' +
      '<div class="ps-stage-in"><div class="ps-vitrine"><div class="ps-v3d" data-3d="stage" data-live="sbottle">' + (has3d() ? '' : bottle(S.rc, 'big')) + '</div>' + (has3d() ? '<p class="ps-hint">左右拖動可以轉瓶子</p>' : '') + '</div>' +
      '<div class="ps-label" data-live="label">' + labelHtml() + '</div>' +
      '<section class="ps-sec ps-flacon" data-live="flacon">' + flaconHtml() + '</section>' +
      '<section class="ps-sec ps-acts"><button type="button" class="ps-btn" data-a="saveApply">封瓶，套用到 ' + esc(c.name) + '</button>' +
      '<div class="ps-btns"><button type="button" class="ps-btn2" data-a="saveOnly">' + (S.slotId ? '封瓶存回「' + esc(S.slotName) + '」' : '只封瓶不套用') + '</button>' + (S.slotId ? '<button type="button" class="ps-btn2" data-a="saveAs">另存一瓶</button>' : '') + '</div>' +
      '<p class="ps-mini">封瓶＝存成 ' + esc(c.name) + ' 的人格存檔。瓶子只是外觀，跟著配方一起存、一起分享，不會改變 TA 的性格。</p></section></div>';
    mount3d();
  }
  function openStage() {
    if (!cur()) { whoSheet(); return; }
    stageEl.hidden = false; paintStage(); stageEl.scrollTop = 0;
    requestAnimationFrame(function () { stageEl.classList.add('on'); });
    if (has3d()) window.PS3D.spin(5);
  }
  function closeStage(rerender) {
    stageEl.classList.remove('on');
    setTimeout(function () { if (!stageEl.classList.contains('on')) { stageEl.hidden = true; stageEl.innerHTML = ''; if (rerender !== false) render(true); } }, 280);
  }

  // ---------- 調配 ----------
  function vMix() {
    var c = cur(), rc = S.rc, L = limit();
    if (!c) return empty();
    var h = '';
    h += '<section class="ps-hero"><div class="ps-bwrap" data-live="bottle" data-3d="hero">' + bottle(rc, true) + '</div><div class="ps-hero-r">' +
      '<label class="ps-lab">人格配方名稱<input class="ps-in1" data-i="name" maxlength="24" placeholder="例如：冰鎮薄荷" value="' + esc(rc.name) + '"></label>' +
      '<div class="ps-seg" role="group" aria-label="調配模式">' + MODES.map(function (m) { return '<button type="button" data-a="mode" data-k="' + m[0] + '" aria-pressed="' + (rc.mode === m[0]) + '">' + m[1] + '</button>'; }).join('') + '</div>' +
      '<p class="ps-mini">' + (rc.mode === 'simple' ? '最多三種性格包，自動混合' : rc.mode === 'adv' ? '最多五種，手動調比例、濃度和細部參數' : '分開設定表人格、內在人格、情境人格、口癖和情緒') + '</p>' +
      '<p class="ps-mini">' + (S.slotId ? '正在編輯存檔「' + esc(S.slotName) + '」' + (S.dirty ? '（有改動未儲存）' : '') : '新的配方（還沒存）') + '</p></div></section>';
    // 性格包
    h += '<section class="ps-sec"><div class="ps-h"><b>性格配方</b><span>' + rc.traits.length + ' / ' + L + '</span></div><div class="ps-traits" data-live="traits">' + traitRows() + '</div>';
    if (rc.traits.length < L) h += '<button type="button" class="ps-add" data-a="pick" data-k="traits">' + svg('M12 5v14M5 12h14') + '加入性格包</button>';
    h += '<div class="ps-row ps-ret"><span>原始人格保留度</span><input type="range" min="0" max="100" step="5" data-r="retain" value="' + rc.retain + '" aria-label="原始人格保留度"><output data-live="retain">' + rc.retain + '%</output></div>';
    h += '<p class="ps-mini">灰色是角色原本的人格，彩色是新加的性格包實際權重。調其中一項比例，其他會自動重新分配，加起來永遠是 100%。</p></section>';
    h += '<section class="ps-sec"><div class="ps-h"><b>香調金字塔</b><span>NOTES</span></div><div data-live="notes">' + notesHtml() + '</div></section>';
    h += '<section class="ps-sec"><div class="ps-h"><b>最終人格構成</b></div><div data-live="comp">' + compHtml() + '</div><div data-live="compat">' + compatHtml() + '</div></section>';
    if (rc.mode !== 'simple') h += secParams() + secSpeech() + secEmo();
    if (rc.mode === 'expert') h += secLayers() + secCtx();
    h += secPreview();
    h += '<section class="ps-sec ps-acts">' +
      '<button type="button" class="ps-btn ps-go" data-a="stage">調配完成 · 去裝瓶<small>挑瓶型和金飾，封瓶後套用到 ' + esc(c.name) + '</small></button>' +
      '<div class="ps-btns"><button type="button" class="ps-btn2" data-a="saveOnly">先存起來</button><button type="button" class="ps-btn2" data-a="fav">收藏配方</button><button type="button" class="ps-btn2" data-a="share">分享碼</button></div>' +
      '<div class="ps-btns"><button type="button" class="ps-btn2" data-a="json">匯出 JSON</button><button type="button" class="ps-btn2" data-a="reset">重置</button></div>' +
      '<p class="ps-mini">性格包只改說話和表現方式；身份、身世、外貌、記憶、核心價值觀和權限都不會變。套用後下一則回覆就生效，隨時可以在「存檔」切回原始人格。</p></section>';
    return h;
  }
  function empty() {
    return '<section class="ps-empty">' + bottle(P.blank(), true) + '<b>先選一位角色</b><p>人格配方是存在角色身上的：同一位 TA 可以存好幾個版本，一鍵切換。</p><button type="button" class="ps-btn" data-a="who">選角色</button></section>';
  }
  function traitRows() {
    var rc = S.rc; if (!rc.traits.length) return '<p class="ps-mini ps-pad">還沒加性格包。可以從下面加入，或到「配方」挑一款官方配方。</p>';
    return rc.traits.map(function (t, i) {
      var p = P.PACK[t.id];
      return '<div class="ps-trait" style="--c:' + P.packColor(t.id) + '"><div class="ps-trow"><span class="ps-role">' + ROLES[i] + '</span><button type="button" class="ps-tn" data-a="info" data-k="' + t.id + '">' + esc(p.n) + '<small>' + p.id + '</small></button><output data-live="w' + i + '">' + t.w + '%</output><button type="button" class="ps-x" data-a="rm" data-i="' + i + '" aria-label="移除' + esc(p.n) + '">' + svg('M6 6l12 12M18 6L6 18') + '</button></div>' +
        '<div class="ps-nrow"><span class="ps-sc">香材 <b>' + esc(P.scentOf(t.id)) + '</b></span><div class="ps-nseg" role="group" aria-label="' + esc(p.n) + '放在哪一調">' + P.NOTES.map(function (N) { return '<button type="button" data-a="note" data-i="' + i + '" data-k="' + N.id + '" aria-pressed="' + (P.noteOf(t) === N.id) + '">' + N.n + '</button>'; }).join('') + '</div></div>' +
        '<input type="range" min="0" max="100" data-r="w" data-i="' + i + '" value="' + t.w + '" aria-label="' + esc(p.n) + '比例">' +
        (rc.mode !== 'simple' ? '<div class="ps-row ps-k"><span>表現濃度</span><input type="range" min="0" max="100" step="5" data-r="k" data-i="' + i + '" value="' + t.k + '" aria-label="' + esc(p.n) + '表現濃度"><output data-live="k' + i + '">' + t.k + '%</output></div><p class="ps-mini" data-live="kl' + i + '">' + P.level(t.k) + '</p>' : '') + '</div>';
    }).join('');
  }
  function compHtml() {
    var comp = P.composition(S.rc);
    return '<div class="ps-bar">' + comp.map(function (c) { return c.pct > 0 ? '<i style="flex:' + c.pct + ';background:' + (c.id ? P.packColor(c.id) : 'rgba(210,205,225,.35)') + '" title="' + esc(c.n) + '"></i>' : ''; }).join('') + '</div>' +
      '<ul class="ps-comp">' + comp.map(function (c) { return '<li><i class="ps-dot" style="background:' + (c.id ? P.packColor(c.id) : 'rgba(210,205,225,.5)') + '"></i><span>' + esc(c.n) + '</span><b>' + (Math.round(c.pct * 10) / 10) + '%</b></li>'; }).join('') + '</ul>';
  }
  function compatHtml() {
    var t = S.rc.traits; if (t.length < 2) return '';
    var worst = null;
    for (var i = 0; i < t.length; i++) for (var j = i + 1; j < t.length; j++) { var c = P.compat(t[i].id, t[j].id); c.a = t[i].id; c.b = t[j].id; if (!worst || c.score < worst.score) worst = c; }
    var cls = worst.score >= 85 ? 'good' : worst.score >= 70 ? 'ok' : 'warn';
    return '<div class="ps-compat ' + cls + '"><div class="ps-cs"><b>' + worst.score + '</b><small>/ 100</small></div><div><b>' + esc(P.PACK[worst.a].n) + ' × ' + esc(P.PACK[worst.b].n) + '</b><p>' + esc(worst.label) + (worst.score < 85 && worst.keyName ? '｜主要衝突：' + esc(worst.keyName) : '') + '</p>' + (worst.tip ? '<p>' + esc(worst.tip) + '</p>' : '') + '<p class="ps-mini">兼容度是遊戲設計參數，不是心理測驗結果。</p></div></div>';
  }
  function fold(id, title, sub, body) {
    var on = !!S.open[id];
    return '<section class="ps-sec ps-fold' + (on ? ' on' : '') + '"><button type="button" class="ps-fh" data-a="fold" data-k="' + id + '" aria-expanded="' + on + '"><b>' + title + '</b><span>' + sub + '</span>' + svg('M6 9l6 6 6-6') + '</button>' + (on ? '<div class="ps-fb">' + body() + '</div>' : '') + '</section>';
  }
  function secParams() {
    return fold('params', '深度人格參數', '40 項 · 0～100', function () {
      var V = P.compute(S.rc), h = '<p class="ps-mini">滑桿顯示混合後的值；拖過的會固定（有 ●），按 ↺ 交回配方計算。</p>';
      P.PARAM_GROUPS.forEach(function (g) {
        h += '<h4 class="ps-gh">' + g[0] + '</h4>';
        g[1].forEach(function (p) {
          var man = S.rc.params[p[0]] != null;
          h += '<div class="ps-row ps-prm"><span>' + (man ? '● ' : '') + esc(p[1]) + '</span><input type="range" min="0" max="100" data-r="prm" data-k="' + p[0] + '" value="' + V[p[0]] + '" aria-label="' + esc(p[1]) + '"><output data-live="p_' + p[0] + '">' + V[p[0]] + '</output>' + (man ? '<button type="button" class="ps-x" data-a="pfree" data-k="' + p[0] + '" aria-label="交回配方">↺</button>' : '<i class="ps-x0"></i>') + '</div>';
        });
      });
      return h + '<button type="button" class="ps-btn2 wide" data-a="pfreeAll">全部交回配方計算</button>';
    });
  }
  function sel(k, list, v, label) { return '<label class="ps-sl"><span>' + label + '</span><select data-s="' + k + '">' + list.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(v || '') === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>'; }
  function secSpeech() {
    return fold('speech', '口癖與語言工作室', '自稱、語氣、口癖…', function () {
      var sp = S.rc.speech, selfs = P.SPEECH.self.map(function (x) { return [x, x || '照原本']; }).concat([['custom', '自訂']]);
      return '<div class="ps-grid2">' + sel('self', selfs, sp.self, '自稱') + (sp.self === 'custom' ? '<label class="ps-sl"><span>自訂自稱</span><input data-i="selfCustom" maxlength="8" value="' + esc(sp.selfCustom || '') + '"></label>' : '') +
        '<label class="ps-sl"><span>稱呼你</span><input data-i="call" maxlength="12" placeholder="照原本" value="' + esc(sp.call || '') + '"></label>' +
        sel('len', P.SPEECH.len, sp.len, '語句長度') + sel('tone', P.SPEECH.tone, sp.tone, '語氣') + sel('cpf', P.SPEECH.cpf, sp.cpf, '口癖頻率') + sel('humor', P.SPEECH.humor, sp.humor, '幽默方式') +
        sel('honor', P.SPEECH.honor, sp.honor, '敬語程度') + sel('emoji', P.SPEECH.emoji, sp.emoji, '表情符號') + sel('act', P.SPEECH.act, sp.act, '動作描寫') + sel('mono', P.SPEECH.mono, sp.mono, '內心獨白') + sel('dialect', P.SPEECH.dialect, sp.dialect, '用語') + '</div>' +
        '<label class="ps-sl wide"><span>口癖（逗號分開）</span><input data-i="cp" maxlength="80" placeholder="嘛、哼、真是的" value="' + esc((sp.cp || []).join('、')) + '"></label>' +
        '<label class="ps-sl wide"><span>常用詞庫</span><input data-i="words" maxlength="120" placeholder="例如：笨蛋、才不是" value="' + esc((sp.words || []).join('、')) + '"></label>' +
        '<label class="ps-sl wide"><span>禁用詞庫（TA 絕對不說）</span><input data-i="ban" maxlength="120" placeholder="例如：寶貝、親愛的" value="' + esc((sp.ban || []).join('、')) + '"></label>' +
        '<label class="ps-sl wide"><span>專屬語氣範例</span><input data-i="sample" maxlength="120" placeholder="寫一句 TA 會說的話" value="' + esc(sp.sample || '') + '"></label>' +
        '<p class="ps-mini">兩個同樣是傲嬌的角色，一個冷淡簡短、一個活潑誇張，比例一樣，說出來就不一樣。</p>';
    });
  }
  function secEmo() {
    return fold('emo', '情緒反應研究室', 'EMOTION LAB', function () {
      var e = S.rc.emo, h = '<div class="ps-row"><span>情緒外露程度</span><input type="range" min="0" max="100" step="5" data-r="show" value="' + e.show + '"><output data-live="show">' + e.show + '%</output></div>' +
        '<div class="ps-row"><span>情緒波動程度</span><input type="range" min="0" max="100" step="5" data-r="swing" value="' + e.swing + '"><output data-live="swing">' + e.swing + '%</output></div><div class="ps-grid2">';
      P.EMOS.forEach(function (m) { h += '<label class="ps-sl"><span>' + m.n + '</span><select data-s="emo" data-k="' + m.id + '"><option value="">照原本</option>' + P.REACTS.map(function (r) { return '<option value="' + r.id + '"' + (e.r[m.id] === r.id ? ' selected' : '') + '>' + r.n + '</option>'; }).join('') + '</select></label>'; });
      return h + '</div><p class="ps-mini">情緒都是短暫的狀態，不會因為你沒上線或沒回覆而一直變糟。形象頁設定的 Live2D 表情對應也會跟著情緒走。</p>';
    });
  }
  function secLayers() {
    return fold('layers', '五層人格', 'BASE · MASK · CORE · STATE · SHADOW', function () {
      var c = cur(), d = (c && c.data) || {};
      var h = '<div class="ps-layer base"><b>01 原始人格 BASE</b><p>永久保留：身份、背景、核心價值觀、重要記憶。</p><p class="ps-quote">' + esc(String(d.persona || d.personaLine || '（這位角色沒有寫人設）').slice(0, 140)) + '</p></div>';
      LAYERS.forEach(function (L, n) {
        var list = S.rc.layers[L[0]];
        h += '<div class="ps-layer"><b>0' + (n === 2 ? 5 : n + 2) + ' ' + L[1] + '</b><p>' + L[2] + '</p><div class="ps-chips">' + list.map(function (t, i) { return '<span class="ps-chip">' + packChip(t.id) + '<button type="button" data-a="lrm" data-k="' + L[0] + '" data-i="' + i + '" aria-label="移除">×</button></span>'; }).join('') +
          (list.length < 3 ? '<button type="button" class="ps-chip add" data-a="pick" data-k="' + L[0] + '">＋ 性格包</button>' : '') + '</div></div>';
        if (n === 1) h += '<div class="ps-layer"><b>04 情境人格 STATE</b><p>在下面「情境人格」設定：疲倦、玩遊戲、被稱讚時的短暫變化。</p></div>';
      });
      return h + '<p class="ps-mini">SHADOW 只在你自己進入病嬌劇情時才會用到，平常聊天不會出現。</p>';
    });
  }
  function secCtx() {
    return fold('ctx', '情境人格與動態切換', '12 種情境', function () {
      var h = '<p class="ps-mini">例如：白天是冷淡理工系、玩遊戲時變毒舌、休息時變慵懶貓系。情境結束就自然回到基礎人格。</p>';
      P.CONTEXTS.forEach(function (c) {
        if (c.id === 'story') return;
        var x = S.rc.ctx[c.id] || { on: false, pack: '', note: '' };
        h += '<div class="ps-ctx' + (x.on ? ' on' : '') + '"><div class="ps-trow"><b>' + c.n + '</b><button type="button" class="ps-tog" data-a="ctx" data-k="' + c.id + '" role="switch" aria-checked="' + !!x.on + '" aria-label="' + c.n + '"><i></i></button></div>' +
          (x.on ? '<p class="ps-mini">' + esc(c.d) + '</p><div class="ps-grid2"><label class="ps-sl"><span>偏向</span><select data-s="ctxp" data-k="' + c.id + '"><option value="">不指定</option>' + P.PACKS.map(function (p) { return '<option value="' + p.id + '"' + (x.pack === p.id ? ' selected' : '') + '>' + esc(p.n) + '</option>'; }).join('') + '</select></label>' +
            '<label class="ps-sl"><span>怎麼變（可不填）</span><input data-i="ctxn" data-k="' + c.id + '" maxlength="60" value="' + esc(x.note || '') + '" placeholder="' + esc(c.d) + '"></label></div>' : '') + '</div>';
      });
      return h;
    });
  }
  function secPreview() {
    return fold('pv', '對話預覽與提示詞', '同一句話，比較前後', function () {
      var h = '<label class="ps-sl wide"><span>情境（你對 TA 說的話）</span><input data-i="pvLine" maxlength="80" value="' + esc(S.pvLine) + '"></label>' +
        '<button type="button" class="ps-btn2 wide" data-a="preview"' + (S.pvBusy ? ' disabled' : '') + '>' + (S.pvBusy ? '正在想…' : '試聊一句（用你目前的 AI 設定）') + '</button>';
      if (S.pv) h += '<div class="ps-pv"><div><small>原本的 TA</small><p>' + esc(S.pv.a) + '</p></div><div class="on"><small>套用配方後</small><p>' + esc(S.pv.b) + '</p></div></div>';
      var txt = P.promptOf(S.rc, { name: S.rc.name || '自訂人格' });
      return h + '<details class="ps-prompt"><summary>這份配方實際交給 AI 的說明</summary><pre>' + esc(txt || '（目前沒有任何調整）') + '</pre></details><p class="ps-mini">官方模型照聊天計費；還沒接 AI 的示範模式會回示範文字。</p>';
    });
  }

  // ---------- 圖鑑 ----------
  function vDex() {
    var used = P.store.used(), q = S.q.trim(), n = P.PACKS.filter(function (p) { return used[p.id]; }).length;
    var h = '<section class="ps-sec"><div class="ps-h"><b>性格包圖鑑</b><span>已調配過 ' + n + ' / ' + P.PACKS.length + '</span></div>' +
      '<input class="ps-search" data-i="q" placeholder="搜尋：傲嬌、貓、神秘…" value="' + esc(S.q) + '">' +
      '<div class="ps-seg wrap">' + Object.keys(P.SERIES).map(function (k) { return '<button type="button" data-a="series" data-k="' + k + '" aria-pressed="' + (S.dex === k && !q) + '">' + k + ' ' + P.SERIES[k].n + '</button>'; }).join('') + '</div>';
    var se = P.SERIES[S.dex]; if (!q && se.note) h += '<p class="ps-mini">' + esc(se.note) + '</p>';
    var list = P.PACKS.filter(function (p) { return q ? (p.n + p.en + p.d + p.id).toLowerCase().indexOf(q.toLowerCase()) >= 0 : p.s === S.dex; });
    h += '<div class="ps-dex">' + list.map(function (p) {
      return '<button type="button" class="ps-card" data-a="info" data-k="' + p.id + '" style="--c:' + P.packColor(p.id) + '"><span class="ps-cid">' + p.id + (used[p.id] ? ' ✓' : '') + '</span><b>' + esc(p.n) + '</b><small>' + esc(p.en) + '</small><p>' + esc(p.d) + '</p>' + (p.core ? '<em>完整檔案</em>' : '') + '</button>';
    }).join('') + (list.length ? '' : '<p class="ps-mini">找不到。</p>') + '</div></section>';
    return h;
  }
  function infoSheet(id) {
    var p = P.PACK[id]; if (!p) return;
    var dev = P.PARAMS.filter(function (x) { return p.v[x.k] != null; }).sort(function (a, b) { return Math.abs(p.v[b.k] - 50) - Math.abs(p.v[a.k] - 50); }).slice(0, 8);
    var h = '<div class="ps-ih" style="--c:' + P.packColor(id) + '"><span>' + p.id + ' · ' + esc(p.series) + '</span><b>' + esc(p.n) + '</b><small>' + esc(p.en) + '</small></div><p>' + esc(p.d) + '</p>';
    if (p.core) h += '<dl class="ps-dl"><dt>思考模式</dt><dd>' + esc(p.think) + '</dd><dt>語言風格</dt><dd>' + esc(p.speech) + '</dd><dt>開心時</dt><dd>' + esc(p.happy) + '</dd><dt>生氣時</dt><dd>' + esc(p.angry) + '</dd><dt>日常習慣</dt><dd>' + esc(p.habit) + '</dd><dt>專屬事件</dt><dd>' + esc(p.event) + '</dd></dl>';
    h += '<p class="ps-quote">「' + esc(p.say) + '」</p><h4 class="ps-gh">參數特徵</h4>' + dev.map(function (x) { return '<div class="ps-pbar"><span>' + esc(x.n) + '</span><i><b style="width:' + p.v[x.k] + '%;background:' + P.packColor(id) + '"></b></i><em>' + p.v[x.k] + '</em></div>'; }).join('');
    var others = S.rc.traits.filter(function (t) { return t.id !== id; });
    if (others.length) h += '<h4 class="ps-gh">和目前配方的兼容</h4>' + others.map(function (t) { var c = P.compat(id, t.id); return '<p class="ps-mini">× ' + esc(P.PACK[t.id].n) + '：<b>' + c.score + '</b>　' + esc(c.label) + '</p>'; }).join('');
    var inRc = S.rc.traits.some(function (t) { return t.id === id; });
    h += '<div class="ps-btns">' + (cur() && !inRc && S.rc.traits.length < limit() ? '<button type="button" class="ps-btn" data-a="addPack" data-k="' + id + '">加入配方</button>' : '') + '<button type="button" class="ps-btn2" data-a="close">關閉</button></div>';
    openSheet(h);
  }

  // ---------- 配方 ----------
  function offBottle(n) { return P.BOTTLES[n % P.BOTTLES.length]; }
  function offFinish(n) { return P.FINISHES[Math.floor(n / P.BOTTLES.length) % P.FINISHES.length]; }
  function vRecipes() {
    var h = '<section class="ps-sec"><div class="ps-h"><b>官方調配配方</b><span>20 款</span></div><div class="ps-recs">';
    P.OFFICIAL.forEach(function (o, n) {
      var rc = P.norm({ name: o.n, traits: o.traits, color: o.c, retain: 60, bottle: offBottle(n), finish: offFinish(n) });
      h += '<div class="ps-rec" style="--c:' + o.c + '">' + bottle(rc) + '<div><b>' + esc(o.n) + '</b><small>' + esc(o.en) + '</small><p>' + o.traits.map(function (t) { return esc(P.PACK[t.id].n) + ' ' + t.w + '%'; }).join(' · ') + '</p><p class="ps-mini">' + esc(o.d) + '</p><button type="button" class="ps-btn2" data-a="useOff" data-k="' + o.id + '">複製配方</button></div></div>';
    });
    h += '</div></section>';
    var favs = P.store.favs();
    h += '<section class="ps-sec"><div class="ps-h"><b>我收藏的配方</b><span>' + favs.length + '</span></div>' + (favs.length ? '<div class="ps-list">' + favs.map(function (f) {
      return '<div class="ps-item"><i class="ps-sw">' + bottle(f.recipe, 'xs') + '</i><div><b>' + esc(f.recipe.name || '未命名') + '</b><small>' + f.recipe.traits.map(function (t) { return P.PACK[t.id].n; }).join('、') + '</small></div><button type="button" class="ps-btn2" data-a="useFav" data-k="' + f.id + '">使用</button><button type="button" class="ps-x" data-a="unfav" data-k="' + f.id + '" aria-label="刪除">' + svg('M6 6l12 12M18 6L6 18') + '</button></div>';
    }).join('') + '</div>' : '<p class="ps-mini">在調配頁按「收藏配方」就會出現在這裡，可以套到不同角色。</p>') + '</section>';
    h += '<section class="ps-sec"><div class="ps-h"><b>匯入配方</b></div><textarea class="ps-ta" data-i="imp" rows="3" placeholder="貼上分享碼（WP1:…）或配方 JSON"></textarea><button type="button" class="ps-btn2 wide" data-a="import">匯入到調配台</button><p class="ps-mini">分享的配方只有性格設定，不包含任何聊天或記憶。</p></section>';
    return h;
  }

  // ---------- 存檔 ----------
  function vSaves() {
    var c = cur(); if (!c) return empty();
    var st = P.store.of(c.id), h = '<section class="ps-sec"><div class="ps-h"><b>' + esc(c.name) + ' 的人格存檔</b><span>' + st.slots.length + ' / 30</span></div><div class="ps-list">';
    h += '<div class="ps-item' + (!st.active ? ' on' : '') + '"><i class="ps-sw">' + bottle(P.blank(), 'xs') + '</i><div><b>原始人格</b><small>角色原本的樣子（官方或你寫的人設）</small></div>' + (!st.active ? '<em class="ps-on">使用中</em>' : '<button type="button" class="ps-btn2" data-a="useSlot" data-k="">切回</button>') + '</div>';
    st.slots.slice().sort(function (a, b) { return b.at - a.at; }).forEach(function (s) {
      var on = st.active === s.id;
      h += '<div class="ps-item' + (on ? ' on' : '') + '"><i class="ps-sw">' + bottle(s.recipe, 'xs') + '</i><div><b>' + esc(s.name) + '</b><small>' + (s.recipe.traits.map(function (t) { return P.PACK[t.id].n; }).join('、') || '只調了說話方式') + ' · ' + fmt(s.at) + '</small></div>' +
        (on ? '<em class="ps-on">使用中</em>' : '<button type="button" class="ps-btn2" data-a="useSlot" data-k="' + s.id + '">套用</button>') + '<button type="button" class="ps-x" data-a="slotMenu" data-k="' + s.id + '" aria-label="更多">⋯</button></div>';
    });
    h += '</div><p class="ps-mini">不用重新創角色：外貌、身世、記憶、身份都保留，只換人格。每次修改都會留版本歷史，可以恢復。</p></section>';
    return h;
  }
  function slotMenu(id) {
    var st = P.store.of(S.cid), s = st.slots.filter(function (x) { return x.id === id; })[0]; if (!s) return;
    var h = '<div class="ps-ih" style="--c:' + P.colorOf(s.recipe) + '"><span>人格存檔</span><b>' + esc(s.name) + '</b></div><div class="ps-menu">' +
      '<button type="button" data-a="editSlot" data-k="' + id + '">在調配台編輯</button><button type="button" data-a="branch" data-k="' + id + '">複製成新分支</button><button type="button" data-a="rename" data-k="' + id + '">改名</button>' +
      '<button type="button" data-a="slotShare" data-k="' + id + '">分享碼</button><button type="button" class="bad" data-a="slotDel" data-k="' + id + '">刪除</button></div>';
    if (s.hist && s.hist.length) h += '<h4 class="ps-gh">版本歷史</h4><div class="ps-list">' + s.hist.map(function (v, i) { return '<div class="ps-item"><div><b>' + fmt(v.at) + '</b><small>' + v.recipe.traits.map(function (t) { return P.PACK[t.id].n + ' ' + t.w + '%'; }).join('、') + '</small></div><button type="button" class="ps-btn2" data-a="restore" data-k="' + id + '" data-i="' + i + '">恢復</button></div>'; }).join('') + '</div>';
    openSheet(h + '<button type="button" class="ps-btn2 wide" data-a="close">關閉</button>');
  }

  // ---------- 商店 ----------
  var SHOP = [['基礎人格調配', 0], ['普通性格包', 3000], ['動物系性格包', 4000], ['稀有人格包', 6000], ['暗黑人格劇情包', 9000], ['特殊機制人格包', 14000], ['官方預設人格配方', 3000], ['進階人格工作室', 14000], ['專家人格工作室', 24000], ['額外十個配方存檔', 3000], ['經典二次元合集', 24000], ['動物人格合集', 29000], ['暗黑人格合集', 44000], ['高級機制合集', 64000]];
  function vShop() {
    var used = P.store.used(), n = P.PACKS.filter(function (p) { return used[p.id]; }).length;
    var h = '<section class="ps-pass"><small>WARMTH PERSONA · PREMIUM COLLECTION</small><b>人格研究所永久通行證</b><span>PERSONA ALL ACCESS</span>' +
      '<div class="ps-tiers"><div class="on"><em>內測限定</em><b>¥98</b><small>49,000 虹幣</small></div><div><em>上架首發</em><b>¥128</b><small>64,000 虹幣</small></div><div><em>正式原價</em><b>¥198</b><small>99,000 虹幣</small></div></div>' +
      '<ul><li>72 種首期性格包</li><li>20 款官方調配配方</li><li>40 項深度人格參數</li><li>五層人格獨立設定</li><li>進階及專家調配模式</li><li>口癖與語言工作室</li><li>情緒反應研究室</li><li>人格兼容檢測</li><li>無限自訂配方存檔</li><li>人格匯出與分享</li></ul>' +
      '<p class="ps-beta">內測期間全部開放，不扣虹幣。上面的價格只是之後的標示。</p></section>';
    h += '<section class="ps-sec"><div class="ps-h"><b>單項價格</b><span>¥1 = 500 虹幣</span></div><div class="ps-price">' + SHOP.map(function (s) { return '<div><span>' + s[0] + '</span><b>' + (s[1] ? s[1].toLocaleString('en-US') + ' 虹幣' : '免費') + '</b></div>'; }).join('') + '</div><p class="ps-mini">買斷的是人格功能與素材；AI 對話、即時語音和額外生成仍照原本計費。</p></section>';
    h += '<section class="ps-sec"><div class="ps-h"><b>人格成就圖鑑</b><span>' + n + ' / ' + P.PACKS.length + '</span></div><div class="ps-ach">' + Object.keys(P.SERIES).map(function (k) {
      var all = P.PACKS.filter(function (p) { return p.s === k; }), got = all.filter(function (p) { return used[p.id]; }).length;
      return '<div style="--c:' + P.SERIES[k].c + '"><b>' + P.SERIES[k].n + '</b><i><b style="width:' + Math.round(got / all.length * 100) + '%"></b></i><small>' + got + ' / ' + all.length + (got === all.length ? ' · 全收集' : '') + '</small></div>';
    }).join('') + '</div></section>';
    return h;
  }

  // ---------- 底板 ----------
  function openSheet(html) {
    sheetWrap.innerHTML = '<div class="ps-scrim" data-a="close"></div><div class="ps-sheet" role="dialog" aria-modal="true"><i class="ps-grab"></i>' + html + '</div>';
    sheetWrap.hidden = false; requestAnimationFrame(function () { sheetWrap.classList.add('on'); });
  }
  function closeSheet() { sheetWrap.classList.remove('on'); setTimeout(function () { if (!sheetWrap.classList.contains('on')) { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; } }, 260); }
  function whoSheet() {
    if (!S.chars.length) { openSheet('<b class="ps-st">還沒有角色</b><p class="ps-mini">先到聊天加一位角色。</p><button type="button" class="ps-btn2 wide" data-a="close">好</button>'); return; }
    openSheet('<b class="ps-st">要調配誰的人格？</b><div class="ps-whos">' + S.chars.map(function (c) { var a = P.store.active(c.id); return '<button type="button" class="ps-whob" data-a="setWho" data-k="' + esc(c.id) + '" aria-pressed="' + (c.id === S.cid) + '">' + avatarHtml(c) + '<span>' + esc(c.name) + '</span><small>' + (a ? esc(a.name) : '原始人格') + '</small></button>'; }).join('') + '</div>');
  }
  function pickSheet(target) {
    S.pickFor = target; S.pq = '';
    openSheet('<b class="ps-st">' + (target === 'traits' ? '加入性格包' : '加到' + LAYERS.filter(function (l) { return l[0] === target; })[0][1]) + '</b><input class="ps-search" data-i="pq" placeholder="搜尋"><div class="ps-plist" id="psplist">' + pickList('') + '</div>');
  }
  function pickList(q) {
    var have = (S.pickFor === 'traits' ? S.rc.traits : S.rc.layers[S.pickFor] || []).map(function (t) { return t.id; });
    var h = ''; Object.keys(P.SERIES).forEach(function (k) {
      var list = P.PACKS.filter(function (p) { return p.s === k && (!q || (p.n + p.en + p.d).toLowerCase().indexOf(q.toLowerCase()) >= 0); }); if (!list.length) return;
      h += '<h4 class="ps-gh">' + k + ' ' + P.SERIES[k].n + '</h4>' + list.map(function (p) { var on = have.indexOf(p.id) >= 0; return '<button type="button" class="ps-pick" data-a="pickOne" data-k="' + p.id + '"' + (on ? ' disabled' : '') + '>' + packChip(p.id, '<small>' + esc(p.d) + '</small>') + '</button>'; }).join('');
    });
    return h || '<p class="ps-mini">找不到。</p>';
  }

  // ---------- 即時更新（拖滑桿時不整頁重畫） ----------
  function live() {
    var rc = S.rc;
    rc.traits.forEach(function (t, i) {
      var o = view.querySelector('[data-live="w' + i + '"]'); if (o) o.textContent = t.w + '%';
      var r = view.querySelector('input[data-r="w"][data-i="' + i + '"]'); if (r && document.activeElement !== r) r.value = t.w;
      var k = view.querySelector('[data-live="k' + i + '"]'); if (k) k.textContent = t.k + '%';
      var kl = view.querySelector('[data-live="kl' + i + '"]'); if (kl) kl.textContent = P.level(t.k);
    });
    var set = function (sel, html) { var e = view.querySelector('[data-live="' + sel + '"]'); if (e) e.innerHTML = html; };
    set('retain', rc.retain + '%'); set('comp', compHtml()); set('compat', compatHtml()); if (!has3d()) set('bottle', bottle(rc, true)); else window.PS3D.set(rc); set('notes', notesHtml()); set('show', rc.emo.show + '%'); set('swing', rc.emo.swing + '%');
    if (S.open.params) { var V = P.compute(rc); P.PARAMS.forEach(function (p) { set('p_' + p.k, String(V[p.k])); var r = view.querySelector('input[data-r="prm"][data-k="' + p.k + '"]'); if (r && document.activeElement !== r) r.value = V[p.k]; }); }
  }

  // ---------- 動作 ----------
  function saveSlot(apply, asNew) {
    var c = cur(); if (!c) return;
    var name = S.rc.name || (asNew || !S.slotId ? '' : S.slotName) || ('人格 ' + (P.store.of(c.id).slots.length + 1));
    var s = P.store.put(c.id, { id: asNew ? '' : S.slotId, name: name, recipe: S.rc });
    if (!s) { toast('存檔滿了（最多 30 個），先刪掉幾個'); return; }
    S.slotId = s.id; S.slotName = s.name; S.dirty = false;
    var sealed = !stageEl.hidden;
    if (apply) { P.store.setActive(c.id, s.id); toast((sealed ? '封瓶好了，' : '') + '已套用「' + s.name + '」，下一則回覆就生效'); } else toast((sealed ? '封瓶好了：' : '已儲存') + '「' + s.name + '」');
    if (sealed) closeStage(); else render(true);
  }
  function loadRecipe(rc, name) { var m = S.rc.mode; S.rc = P.norm(rc); if (!rc.mode) S.rc.mode = S.rc.traits.length > 3 ? 'adv' : m; if (name) S.rc.name = name; S.slotId = ''; S.slotName = ''; touch(); S.tab = 'mix'; render(); }
  function preview() {
    var c = cur(); if (!c || S.pvBusy) return;
    var d = c.data || {}, base = '你是「' + c.name + '」。' + (d.personaLine || '') + '\n人設：' + String(d.persona || '').slice(0, 600) + (d.speech && d.speech.catchphrases && d.speech.catchphrases.length ? '\n口頭禪：' + d.speech.catchphrases.join('、') : '');
    var tail = '\n只用繁體中文，像傳聊天訊息一樣回一到兩句，不要加引號、不要解釋。', line = S.pvLine || '今天下雨了，你在做什麼？';
    var ask = function (sys) { return W.api('/api/ai/design', { body: { system: sys + tail, prompt: '對方傳來：' + line, maxTokens: 220 } }).then(function (r) { return String((r && r.text) || '').trim() || '（沒有回覆）'; }); };
    S.pvBusy = true; render(true);
    Promise.all([ask(base), ask(base + '\n\n' + P.promptOf(S.rc, { name: S.rc.name || '自訂人格' }))]).then(function (x) { S.pv = { a: x[0], b: x[1] }; }, function (e) { toast((e && e.message) || '預覽失敗，等一下再試'); }).then(function () { S.pvBusy = false; render(true); });
  }
  function act(a, el) {
    var k = el.getAttribute('data-k'), i = +el.getAttribute('data-i'), rc = S.rc;
    if (a === 'back') { if (!sheetWrap.hidden) closeSheet(); else if (!stageEl.hidden) closeStage(); else W.back(); return; }
    if (a === 'close') { closeSheet(); return; }
    if (a === 'tab') { S.tab = k; render(); return; }
    if (a === 'who') { whoSheet(); return; }
    if (a === 'setWho') { closeSheet(); if (S.dirty && !confirm('目前的配方還沒存，換角色會清掉，確定嗎？')) return; pickChar(k); render(); return; }
    if (a === 'mode') { rc.mode = k; if (k === 'simple' && rc.traits.length > 3) { rc.traits = rc.traits.slice(0, 3); rc.traits = P.rebalance(rc.traits, 0, rc.traits[0].w); toast('簡易模式最多三種，多的先拿掉了'); } touch(); render(true); return; }
    if (a === 'pick') { pickSheet(k); return; }
    if (a === 'bottle' || a === 'finish') {
      if (rc[a] === k) return; rc[a] = k; touch();
      var sf = stageEl.querySelector('[data-live="flacon"]'); if (sf) sf.innerHTML = flaconHtml();
      if (has3d()) { window.PS3D.set(rc); if (a === 'bottle') window.PS3D.spin(4); }
      else { var sb = stageEl.querySelector('[data-live="sbottle"]'); if (sb) { sb.innerHTML = bottle(rc, 'big'); sb.classList.remove('pop'); void sb.offsetWidth; sb.classList.add('pop'); } }
      var fb = stageEl.querySelector('[data-a="' + a + '"][data-k="' + k + '"]'); if (fb) fb.focus();
      return;
    }
    if (a === 'note') { var tn = rc.traits[i]; if (!tn) return; if (P.SCENT[tn.id] && P.SCENT[tn.id][1] === k) delete tn.n; else tn.n = k; touch(); render(true); return; }
    if (a === 'stage') { if (!rc.traits.length && !confirm('還沒加任何性格包，瓶子裡只會有角色原本的香。要直接去裝瓶嗎？')) return; openStage(); return; }
    if (a === 'stageClose') { closeStage(); return; }
    if (a === 'pickOne' || a === 'addPack') {
      var tgt = a === 'addPack' ? 'traits' : S.pickFor;
      if (tgt === 'traits') { if (rc.traits.length >= limit()) { toast('這個模式最多 ' + limit() + ' 種'); return; } rc.traits.push({ id: k, w: 0, k: 70 }); rc.traits = P.rebalance(rc.traits, rc.traits.length - 1, rc.traits.length === 1 ? 100 : Math.round(100 / rc.traits.length)); }
      else rc.layers[tgt].push({ id: k, w: 50, k: 70 });
      touch(); closeSheet(); if (a === 'addPack') S.tab = 'mix'; render(a !== 'addPack'); return;
    }
    if (a === 'rm') { rc.traits.splice(i, 1); if (rc.traits.length) rc.traits = P.rebalance(rc.traits, 0, rc.traits[0].w + 0); var tot = rc.traits.reduce(function (s, t) { return s + t.w; }, 0); if (rc.traits.length && tot !== 100) rc.traits = P.rebalance(rc.traits, 0, Math.round(rc.traits[0].w * 100 / (tot || 1))); touch(); render(true); return; }
    if (a === 'lrm') { rc.layers[k].splice(i, 1); touch(); render(true); return; }
    if (a === 'info') { infoSheet(k); return; }
    if (a === 'fold') { S.open[k] = !S.open[k]; render(true); return; }
    if (a === 'pfree') { delete rc.params[k]; touch(); render(true); return; }
    if (a === 'pfreeAll') { rc.params = {}; touch(); render(true); return; }
    if (a === 'ctx') { var x = rc.ctx[k] || (rc.ctx[k] = { on: false, pack: '', note: '' }); x.on = !x.on; if (x.on && !x.pack) { var c0 = P.CONTEXTS.filter(function (c) { return c.id === k; })[0]; x.pack = c0 && c0.def || ''; } touch(); render(true); return; }
    if (a === 'preview') { preview(); return; }
    if (a === 'saveApply') { saveSlot(true); return; }
    if (a === 'saveOnly') { saveSlot(false); return; }
    if (a === 'saveAs') { saveSlot(false, true); return; }
    if (a === 'fav') { if (!rc.traits.length) { toast('先加一種性格包'); return; } P.store.fav(rc); toast('收藏好了，在「配方」裡'); return; }
    if (a === 'share') { copy(P.shareCode(rc), '分享碼已複製（不含任何聊天和記憶）'); return; }
    if (a === 'json') { copy(JSON.stringify(P.exportJSON(rc), null, 2), '配方 JSON 已複製'); return; }
    if (a === 'reset') { if (!confirm('把調配台清空？（已存的存檔不受影響）')) return; var m = rc.mode; S.rc = P.blank(); S.rc.mode = m; S.slotId = ''; S.slotName = ''; touch(); render(true); return; }
    if (a === 'series') { S.dex = k; S.q = ''; render(); return; }
    if (a === 'useOff') { var o = P.OFFICIAL.filter(function (x) { return x.id === k; })[0]; if (!o) return; if (!cur()) { toast('先選一位角色'); whoSheet(); return; } var on = P.OFFICIAL.indexOf(o); loadRecipe({ name: o.n, traits: o.traits, retain: 60, color: o.c, from: o.id, bottle: offBottle(on), finish: offFinish(on) }); toast('已放到調配台：「' + o.n + '」'); return; }
    if (a === 'useFav') { var f = P.store.favs().filter(function (x) { return x.id === k; })[0]; if (f) { if (!cur()) { whoSheet(); return; } loadRecipe(f.recipe); } return; }
    if (a === 'unfav') { P.store.unfav(k); render(true); return; }
    if (a === 'import') { var ta = view.querySelector('[data-i="imp"]'), r = P.parse(ta && ta.value); if (!r) { toast('看不懂這段，確認是分享碼或配方 JSON'); return; } if (!cur()) { whoSheet(); return; } loadRecipe(r); toast('匯入好了'); return; }
    if (a === 'useSlot') { P.store.setActive(S.cid, k); if (k) pickChar(S.cid); else { S.slotId = ''; } toast(k ? '已切換，下一則回覆就生效' : '已切回原始人格'); render(true); return; }
    if (a === 'slotMenu') { slotMenu(k); return; }
    var slot = P.store.of(S.cid).slots.filter(function (s) { return s.id === k; })[0];
    if (a === 'editSlot' && slot) { closeSheet(); S.rc = P.norm(slot.recipe); S.slotId = slot.id; S.slotName = slot.name; S.dirty = false; S.tab = 'mix'; render(); return; }
    if (a === 'branch' && slot) { closeSheet(); var b = P.store.put(S.cid, { name: slot.name + ' 分支', recipe: slot.recipe }); if (b) toast('複製好了：「' + b.name + '」'); render(true); return; }
    if (a === 'rename' && slot) { var nn = prompt('新名字', slot.name); if (nn && nn.trim()) { P.store.put(S.cid, { id: slot.id, name: nn.trim(), recipe: slot.recipe }); if (S.slotId === slot.id) S.slotName = nn.trim(); } closeSheet(); render(true); return; }
    if (a === 'slotShare' && slot) { copy(P.shareCode(slot.recipe), '分享碼已複製'); return; }
    if (a === 'slotDel' && slot) { if (!confirm('刪掉「' + slot.name + '」？版本歷史也會一起刪')) return; P.store.remove(S.cid, slot.id); if (S.slotId === slot.id) { S.slotId = ''; S.slotName = ''; } closeSheet(); render(true); return; }
    if (a === 'restore' && slot) { var v = slot.hist[i]; if (!v) return; P.store.put(S.cid, { id: slot.id, name: slot.name, recipe: v.recipe }); if (S.slotId === slot.id) { S.rc = P.norm(v.recipe); S.dirty = false; } closeSheet(); toast('恢復到 ' + fmt(v.at) + ' 的版本'); render(true); return; }
  }
  root.addEventListener('click', function (e) { var el = e.target.closest('[data-a]'); if (!el || el.disabled) return; act(el.getAttribute('data-a'), el); });
  root.addEventListener('input', function (e) {
    var t = e.target, r = t.getAttribute('data-r'), inp = t.getAttribute('data-i'), rc = S.rc, i = +t.getAttribute('data-i');
    if (r === 'w') { rc.traits = P.rebalance(rc.traits, i, +t.value); touch(); live(); return; }
    if (r === 'k') { rc.traits[i].k = +t.value; touch(); live(); return; }
    if (r === 'retain') { rc.retain = +t.value; touch(); live(); return; }
    if (r === 'show' || r === 'swing') { rc.emo[r] = +t.value; touch(); live(); return; }
    if (r === 'prm') { rc.params[t.getAttribute('data-k')] = +t.value; touch(); live(); return; }
    if (inp === 'name') { rc.name = t.value.slice(0, 24); touch(); return; }
    if (inp === 'q') { S.q = t.value; var y = t.selectionStart; render(true); var n = view.querySelector('[data-i="q"]'); if (n) { n.focus(); try { n.setSelectionRange(y, y); } catch (er) { /* 略過 */ } } return; }
    if (inp === 'pq') { var pl = document.getElementById('psplist'); if (pl) pl.innerHTML = pickList(t.value.trim()); return; }
    if (inp === 'pvLine') { S.pvLine = t.value; return; }
    if (inp === 'ctxn') { var cx = rc.ctx[t.getAttribute('data-k')]; if (cx) cx.note = t.value.slice(0, 60); touch(); return; }
    if (inp === 'cp' || inp === 'words' || inp === 'ban') { rc.speech[inp] = t.value.split(/[,，、\s]+/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 12); touch(); return; }
    if (inp === 'call' || inp === 'selfCustom' || inp === 'sample') { rc.speech[inp] = t.value; touch(); return; }
  });
  root.addEventListener('change', function (e) {
    var t = e.target, s = t.getAttribute('data-s'), rc = S.rc;
    if (t.getAttribute('data-r') === 'prm') { render(true); return; }
    if (!s) return;
    if (s === 'emo') { if (t.value) rc.emo.r[t.getAttribute('data-k')] = t.value; else delete rc.emo.r[t.getAttribute('data-k')]; }
    else if (s === 'ctxp') { var cx = rc.ctx[t.getAttribute('data-k')]; if (cx) cx.pack = t.value; }
    else { rc.speech[s] = t.value; if (s === 'self') { render(true); } }
    touch();
  });
  addEventListener('keydown', function (e) { if (e.key !== 'Escape') return; if (!sheetWrap.hidden) closeSheet(); else if (!stageEl.hidden) closeStage(); });

  // ---------- 開始 ----------
  paintTabs(); view.innerHTML = '<p class="ps-mini ps-pad">讀取角色中…</p>';
  loadChars().then(function () {
    var want = ''; try { want = sessionStorage.getItem('warmth.persona.char') || ''; } catch (e) { /* 略過 */ }
    if (want && charOf(want)) pickChar(want); else if (S.chars.length === 1) pickChar(S.chars[0].id); else paintWho();
    render(); load3d();
  });
})();
