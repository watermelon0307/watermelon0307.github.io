/* ANGEL.NET 2 · 我的空間（an-space.js）：你自己的個人頁，和編輯它的抽屜。
 * 入口：頂部頭像、「帳號」第一列、你貼文旁的頭像、Angel.html?u=me（an-people.js 的 AN.openProfile('me') 轉到 AN.openSpace）。
 * 資料：GET /api/an/space（yw-angel.js 的 spaceView：我的空間設定 an:space、你的帳號、配色、舊版可以帶入的資料），
 *       POST /api/an/space（帶 rev：別處改過回 409，不蓋掉）、POST /api/an/space/import（從舊版 ANGEL.NET 帶入，只有按了才寫）。
 * 可以改：簡介（80 字）、帳號名稱、興趣（6 個）、封面（預設／四種純色／相簿的照片）、主題色。名字和頭像跟餘溫的個人資料同一份（去「我的」改）。
 * 簡介只顯示在這裡：角色寫貼文、和你聊天時都拿不到。編輯中的內容存成草稿（W.draftStore('angel-space', 1024)，跟發文草稿同一套，每個身分各一份）。
 * 置頂與區塊（N5）：你的貼文「⋯」→「置頂到我的空間」（POST /api/an/space/pin，最多 3 則，滿了照實說、不擠掉舊的；an-feed.js 的選單用 AN.pinRow／AN.pinPost）。
 *   置頂的貼文刪掉了：不顯示，並說有幾則、可以「從置頂拿掉」。下面的區塊（我的收藏、我加入的社群、我的活動、最近互動）可以排序、開關（「調整區塊」，存在 an:space.blocks，帶 rev）。
 *   最近互動只列 AI 角色帳號真的按的讚和留言（an_reacts／an_comments），每列標「AI 生成」；沒有紀錄就照實說為什麼，不補假的。
 * 訪客預覽（N6）：「以訪客身分查看」→ 唯讀的預覽（GET /api/an/space/preview?as=public｜friends｜帳號 id）。誰看得到哪一則，用的是後端
 *   yw-angel.js 的 allows()：和角色按讚、留言、聊天時帶的近況、TA 的手機同一套，所以預覽看到的就是角色實際看得到的。
 *   作品集（an-works.js）：從相簿、畫室、筆記、我的 App 自己挑最多 12 件，an:space.works 只記代號、順序和誰看得到（預設只有自己），預覽照同一套規則。
 *   指定角色時另外列出「和 TA 聊天時會帶上的」（ctxLines，依資料整理）。預覽裡每則你的貼文有「誰看得到」，改的是你自己的貼文（an-feed.js 的 AN.openVis）。 */
(function () {
  'use strict';
  var AN = window.AN, W = AN.W, esc = AN.esc, svg = AN.svg;
  var drafts = W.draftStore ? W.draftStore('angel-space', 1024) : { get: function () { return ''; }, set: function () {}, flush: function () {} };
  var DKEY = 'edit', DMAX = 1024;
  var UP = /^\/uploads\/(?!\.)[\w.-]{1,180}$/, HANDLE = /^[a-z0-9_.]{3,16}$/;
  var IMG = '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M4 17l5-4.5 3.5 3 3-2.5L20 17"/>';
  var EDIT = '<path d="M5 19h4L19 9l-4-4L5 15z"/><path d="M13.5 6.5l4 4"/>';
  var PIN = '<path d="M9 4.5h6M10 4.5v5.2L7 13.5h10l-3-3.8V4.5M12 13.5V20"/>';
  var LAY = '<rect x="4" y="4.5" width="16" height="4.5" rx="1.5"/><rect x="4" y="11" width="16" height="4.5" rx="1.5"/><path d="M4 19.5h9"/>';
  var UPI = '<path d="M12 18.5v-13M6.5 11L12 5.5l5.5 5.5"/>', DOWNI = '<path d="M12 5.5v13M6.5 13l5.5 5.5 5.5-5.5"/>';
  var EYE = '<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>';
  // 區塊：名字、副標（區塊上方）、說明（調整區塊的抽屜）
  var BLK = {
    works: { t: '作品集', s: '', d: '你自己挑的照片、畫作、筆記和 App' },
    favs: { t: '我的收藏', s: '只有你看得到', d: '你收藏的貼文，只有你看得到' },
    comms: { t: '我加入的社群', s: '', d: '你加入的主題社群' },
    events: { t: '我的活動', s: '你發起和參加的', d: '你發起的活動、和有你一起的公共事件' },
    recent: { t: '最近互動', s: '依互動紀錄整理，不是瀏覽紀錄', d: 'AI 角色對你貼文真的按的讚和寫的留言' }
  };
  var data = null, seq = 0, cur = null, uid = 0;
  var pv = null;   // 訪客預覽：null＝你自己看到的；{ as: 'public'|'friends'|帳號 id, name }

  function chars(s) { return Array.from(String(s || '')).length; }
  function tags(v) { var out = []; String(v || '').split(/[,，、;；\s]+/).forEach(function (x) { x = x.trim(); if (x && out.indexOf(x) < 0) out.push(x); }); return out; }
  function coverSpec(c, pals) {
    c = c || {};
    if (c.kind === 'color' && pals[c.i]) return { kind: 'color', a: pals[c.i].colors[0], b: pals[c.i].colors[1] };
    if (c.kind === 'image' && UP.test(c.url || '')) return { kind: 'image', url: c.url };
    return { kind: 'auto' };
  }
  function accentOf(i, pals) { return i >= 0 && pals[i] ? pals[i].colors[0] : ''; }

  // ---------- 我的空間 ----------
  function legacyCard(l) {
    if (!l) return '';
    var what = [];
    if (l.handle) what.push('帳號名稱 @' + l.handle + (l.handleTaken ? '（已經有帳號在用，不會帶入）' : ''));
    if (l.bio) what.push('簡介「' + l.bio + '」');
    var can = !!(l.bio || (l.handle && !l.handleTaken));
    return '<div class="an-card an-sp-legacy" data-legacy><b>舊版 ANGEL.NET 有你寫過的資料</b>' +
      '<p>' + esc(what.join('、')) + '</p>' +
      '<p class="an-hint">要用在這裡嗎？按了才會帶入，帶入後一樣可以再改；舊版的資料不會動。</p>' +
      '<div class="an-btns">' + (can ? '<button type="button" class="an-btn sm" data-op="import">從舊版 ANGEL.NET 帶入</button>' : '') +
      '<button type="button" class="an-btn ghost sm" data-op="skip">不用了</button></div></div>';
  }
  // ---------- 置頂 ----------
  // 作品集的原件在別的 App 改過（回到這一頁時）：重讀那幾件
  document.addEventListener('wos:shown', function () { if (AN.works && data && !pv && cur && cur.isConnected) paintWorks(cur, data.space.works.items, false); });
  function pinsHTML(r) {
    var list = r.pinned || [], gone = r.pinsGone || 0, max = (r.limits && r.limits.pins) || 3;
    if (!list.length && !gone) return r.account.posts ? '<p class="an-hint an-sp-pinhint">' + svg(PIN) + '<span>在你的貼文按「⋯」，選「置頂到我的空間」，最多 ' + max + ' 則會固定在這裡。</span></p>' : '';
    var h = '<div class="an-sp-blk an-sp-pins" data-blk="pins"><div class="an-sec"><h2>' + svg(PIN) + '置頂</h2><small>' + list.length + ' / ' + max + '</small></div>';
    if (gone) h += '<div class="an-sp-note" data-pingone><span>你置頂的貼文裡有 ' + gone + ' 則已經刪除，所以不再顯示。</span><button type="button" class="an-link" data-op="pinclean">從置頂拿掉</button></div>';
    if (list.length) h += '<div class="an-card an-sp-pinlist"><div class="an-list">' + list.map(function (p) { return AN.postHTML(p); }).join('') + '</div></div>';
    return h + '</div>';
  }

  // ---------- 作品集（an-works.js：有作品或要挑的時候才載入） ----------
  var worksJs = null;
  function worksLib() {
    if (AN.works) return Promise.resolve(AN.works);
    if (!worksJs) worksJs = new Promise(function (res, rej) {
      var css = document.createElement('link'), js = document.createElement('script'), left = 2;
      var ok = function () { if (--left) return; if (AN.works) res(AN.works); else bad(); };
      var bad = function () { css.remove(); js.remove(); worksJs = null; rej(new Error('作品集沒有載入，連上網路再試一次')); };
      css.rel = 'stylesheet'; css.href = 'angel/an-works.css'; js.src = 'angel/an-works.js';
      css.onload = js.onload = ok; css.onerror = js.onerror = bad;
      document.head.appendChild(css); document.head.appendChild(js);
    });
    return worksJs;
  }
  function visTag(v) { return '<span class="an-wk-vis">' + (v === 'public' ? '' : svg(AN.IC.lock)) + esc(AN.VIS[v]) + '</span>'; }
  function worksBlock(r) {
    var w = r.space.works, n = ++uid;
    return '<section class="an-sp-blk" data-blk="works" aria-labelledby="an-sp-bh-' + n + '"><div class="an-sec"><h2 id="an-sp-bh-' + n + '">作品集</h2><small>' + (w.items.length ? visTag(w.vis) : '最多 ' + r.limits.works + ' 件') + '</small>' +
      (w.items.length && AN.LIVE ? '<button type="button" class="an-link" data-op="works">編輯</button>' : '') + '</div>' +
      (w.items.length ? '<div data-works="own" aria-busy="true">' + AN.skel(1) + '</div>'
        : blockEmpty('放幾件你喜歡的', '從相簿、畫室、筆記和你的 App 挑。預設只有你自己看得到。', AN.LIVE ? '<button type="button" class="an-btn ghost sm an-sp-b" data-op="works">挑作品</button>' : '')) + '</section>';
  }
  function paintWorks(box, items, preview) {
    var el = box.querySelector('[data-works]');
    if (!el) return;
    worksLib().then(function (L) { if (el.isConnected) return L.mount(el, items, { preview: preview }); }).catch(function (e) {
      if (!el.isConnected) return;
      el.innerHTML = '<div class="an-card an-sp-empty"><b>作品集沒有顯示出來</b><p>' + esc((e && e.message) || '等一下再試') + '</p><div class="an-btns"><button type="button" class="an-btn ghost sm an-sp-b" data-again>再試一次</button></div></div>';
      el.querySelector('[data-again]').addEventListener('click', function () { el.innerHTML = AN.skel(1); paintWorks(box, items, preview); });
    });
  }
  function editWorks(btn, again) {
    btn.disabled = true;
    worksLib().then(function (L) {
      btn.disabled = false;
      L.edit({ space: data.space, max: data.limits.works, done: again, save: function (works) {
        return AN.api('/api/an/space', { rev: data.space.rev, works: works }).catch(function (e) {
          if (!e || e.status !== 409) throw e;   // 別處改過：先拿最新的版本號，你看過說明再按一次才寫
          return AN.api('/api/an/space').then(function (fresh) { data = fresh; }, function () { /* 下次再讀 */ }).then(function () { throw e; });
        });
      } });
    }).catch(function (e) { btn.disabled = false; AN.toast((e && e.message) || '作品集沒有打開'); });
  }

  // ---------- 區塊：我的收藏、我加入的社群、我的活動、最近互動 ----------
  function tm(t) { return '<time class="an-sp-t" datetime="' + new Date(t).toISOString() + '">' + AN.when(t) + '</time>'; }
  function favRow(p) {
    var a = p.author || {};
    return '<button type="button" class="an-row an-sp-row" data-a="open" data-id="' + esc(p.id) + '">' + AN.av(a, 32) + '<span class="an-rm"><b>' + esc(a.id === 'me' ? '你' : a.name) + AN.badge(a) + '</b><small>' +
      (p.genLabel ? '<span class="an-gen">' + esc(p.genLabel) + '</span> · ' : '') + esc(p.text) + '</small></span>' + tm(p.at) + '</button>';
  }
  function commRow(c) {
    return '<button type="button" class="an-row an-sp-row" data-a="comm" data-id="' + esc(c.id) + '"><span class="an-rm"><b>' + esc(c.name) + '</b><small>' + c.members + ' 位成員 · ' + c.posts + ' 則貼文' + (c.last ? ' · ' + AN.when(c.last) : '') + '</small></span>' + svg(AN.IC.chev) + '</button>';
  }
  function eventRow(e) {
    var go = e.post || e.news, sub = esc(e.srcLabel) + (e.body ? ' · ' + esc(e.body) : '');
    var inner = '<span class="an-sp-ic" aria-hidden="true">' + svg(AN.IC.event) + '</span><span class="an-rm"><b>' + esc(e.title) + '</b><small>' + sub + '</small></span>' + tm(e.at);
    return go ? '<button type="button" class="an-row an-sp-row" data-a="open" data-id="' + esc(go) + '">' + inner + '</button>' : '<div class="an-row an-sp-row">' + inner + '</div>';
  }
  function recentRow(x) {
    var what = x.kind === 'like' ? '按讚了你的「' + x.post.text + '」' + (x.why ? ' · 理由：' + x.why : '') : '留言「' + x.text + '」 · 在你的「' + x.post.text + '」';
    return '<button type="button" class="an-row an-sp-row" data-a="open" data-id="' + esc(x.post.id) + '">' + AN.av(x.who, 32) + '<span class="an-rm"><b>' + esc(x.who.name) + AN.badge(x.who) + '</b><small><span class="an-gen">' + esc(x.genLabel || 'AI 生成') + '</span> · ' + esc(what) + '</small></span>' + tm(x.at) + '</button>';
  }
  function blockEmpty(title, desc, act) {
    return '<div class="an-card an-sp-empty"><b>' + esc(title) + '</b><p>' + esc(desc) + '</p>' + (act ? '<div class="an-btns">' + act + '</div>' : '') + '</div>';
  }
  function blockList(id, r) {   // 每個區塊的全部項目（區塊上顯示前 3 個，「看全部」顯示這些）
    if (id === 'favs') return r.favs.items;
    if (id === 'comms') return r.comms;
    if (id === 'events') return r.events;
    return r.recent.items;
  }
  var ROW = { favs: favRow, comms: commRow, events: eventRow, recent: recentRow };
  function blockHTML(id, r) {
    if (id === 'works') return worksBlock(r);
    var b = BLK[id], all = blockList(id, r), total = id === 'favs' ? r.favs.total : all.length, n = ++uid, body;
    if (all.length) body = '<div class="an-rows">' + all.slice(0, 3).map(ROW[id]).join('') + '</div>';
    else if (id === 'favs') body = blockEmpty('還沒有收藏', '在貼文按星號收藏，會出現在這裡；只有你看得到。');
    else if (id === 'comms') body = blockEmpty('還沒加入社群', '主題社群是大家依興趣自己成立的；加入後會出現在這裡。', '<button type="button" class="an-btn ghost sm an-sp-b" data-op="gotab" data-tab="comm">去「社群」看看</button>');
    else if (id === 'events') body = blockEmpty('還沒有活動', '你發起或參加的活動，會出現在這裡。', '<button type="button" class="an-btn ghost sm an-sp-b" data-op="newevent">發起活動</button>');
    else if (r.recent.paused) body = blockEmpty('生成暫停中', 'ANGEL.NET 的生成現在是「暫停」，角色不會來按讚或留言，所以這裡是空的。', '<button type="button" class="an-btn ghost sm an-sp-b" data-op="settings">打開設定</button>');
    else body = blockEmpty('還沒有角色來互動', '發一則公開或熟人可見的動態，和你熟的角色可能會來按讚' + (r.recent.ai ? '或留言' : '；關掉了 AI 寫內容，所以不會有留言') + '。');
    return '<section class="an-sp-blk" data-blk="' + id + '" aria-labelledby="an-sp-bh-' + n + '"><div class="an-sec"><h2 id="an-sp-bh-' + n + '">' + esc(b.t) + '</h2>' + (b.s ? '<small>' + esc(b.s) + '</small>' : '') +
      (total > 3 ? '<button type="button" class="an-link" data-op="all" data-blk="' + id + '">看全部（' + total + '）</button>' : '') + '</div>' + body + '</section>';
  }
  function blocksHTML(r) {
    var on = r.space.blocks.filter(function (b) { return b.on && BLK[b.id]; });
    return on.map(function (b) { return blockHTML(b.id, r); }).join('') +
      '<div class="an-sp-lay">' + (on.length ? '' : '<span class="an-hint">區塊都關掉了，這裡只留下面的貼文、關係和最近。</span>') +
      '<button type="button" class="an-btn ghost sm an-sp-b" data-op="layout">' + svg(LAY) + '調整區塊</button></div>';
  }
  function openAll(id) {
    var r = data, b = BLK[id];
    if (id === 'favs') {
      var box = AN.panel({ title: b.t, key: 'space-all-favs', body: AN.skel(2) });
      AN.api('/api/an/favs').then(function (res) {
        if (!box.isConnected) return;
        var list = res.posts || [];
        box.innerHTML = list.length ? '<p class="an-hint">只有你看得到。' + (list.length >= r.favs.cap ? '顯示最近收藏的 ' + r.favs.cap + ' 則。' : '') + '</p>' + AN.listHTML(list) : AN.empty('還沒有收藏', '在貼文按星號收藏，會出現在這裡。');
      }).catch(function (e) { if (box.isConnected) box.innerHTML = AN.fail(e); });
      return;
    }
    var list = blockList(id, r);
    var note = id === 'recent' ? '<p class="an-hint">AI 角色帳號對你最近的貼文真的按的讚和寫的留言，最多列最近 ' + r.recent.max + ' 筆；不是瀏覽紀錄。</p>' : id === 'events' ? '<p class="an-hint">最多列最近 30 個。</p>' : '';
    AN.panel({ title: b.t, key: 'space-all-' + id, body: note + '<div class="an-rows">' + list.map(ROW[id]).join('') + '</div>' });
  }

  function pageHTML(r) {
    var a = r.account, sp = r.space, pals = r.palettes || [];
    var posts = a.feed.length ? AN.listHTML(a.feed) + AN.pageBtn('author', a.id, a, '載入更早的貼文')
      : AN.empty('你還沒有發過動態', '發的動態會出現在這裡；設成「只有自己」或「熟人」的會標鎖頭。');
    var acts = AN.LIVE ? '<button type="button" class="an-btn ghost sm" data-op="edit">' + svg(EDIT) + '編輯</button>' +
      '<button type="button" class="an-btn sm" data-op="compose">' + svg('<path d="M12 5v14M5 12h14"/>') + '發一則動態</button>' : '';
    var empty = !sp.bio && !sp.interests.length;
    return AN.page({
      key: 'me', who: a, title: a.name || '你', sub: [a.handle, '你的個人頁'],
      cover: coverSpec(sp.cover, pals), accent: accentOf(sp.accent, pals),
      bio: sp.bio, chips: sp.interests,
      note: (empty ? '還沒寫簡介和興趣，按「編輯」就能加上。' : '') + '名字和頭像跟你在餘溫的個人資料同一份。',
      after: (AN.LIVE ? '<div class="an-sp-pvin"><button type="button" class="an-btn ghost sm an-sp-b" data-op="preview">' + svg(EYE) + '以訪客身分查看</button>' +
        '<span class="an-hint">看看沒有互相追蹤的帳號、熟人、某位角色各看得到哪幾則</span></div>' : '') +
        legacyCard(r.legacy) + pinsHTML(r) + blocksHTML(r),
      stats: [[a.posts, '貼文'], [a.followers, '追蹤者', 'data-followers'], [a.following, '追蹤中']],
      actions: acts,
      tabs: [
        { id: 'posts', label: '貼文', count: a.posts, html: posts },
        { id: 'ties', label: '關係', count: (a.ties || []).length, html: a.ties && a.ties.length ? '<p class="an-hint an-ptip">你和角色們之間：來自你們在餘溫的相處，和在這裡的互動。</p>' + AN.tiesHTML(a.ties) : AN.empty('還沒有關係紀錄', '在餘溫和角色聊天、在這裡互動之後，會在這裡看到你們有多熟。') },
        { id: 'log', label: '最近', html: a.log && a.log.length ? AN.logHTML(a.log) : AN.empty('還沒有動作紀錄', '你在這裡追蹤、加入社群、發文之後會記在這裡。') }
      ]
    });
  }

  AN.openSpace = function () {
    var box = AN.panel({ title: '我的空間', aside: true, key: 'acc:me', body: AN.skel(2) });
    cur = box; pv = null;
    load(box);
  };
  function load(box) {
    var my = ++seq;
    if (pv) return loadPreview(box, my);
    return AN.api('/api/an/space').then(function (r) {
      if (!box.isConnected || my !== seq) return;
      data = r;
      AN.remember(r.account.feed);
      AN.remember(r.pinned || []);
      box.innerHTML = pageHTML(r);
      wire(box);
      paintWorks(box, r.space.works.items, false);
    }).catch(function (e) {
      if (!box.isConnected || my !== seq) return;
      if (e && e.kind === 'missing') { box.innerHTML = AN.gone('account'); return; }
      box.innerHTML = AN.fail(e, 'retry-space');
      var b = box.querySelector('[data-a="retry-space"]');
      if (b) b.addEventListener('click', function (ev) { ev.stopPropagation(); box.innerHTML = AN.skel(2); load(box); });
    });
  }
  function wire(box) {
    var again = function () { if (box.isConnected) load(box); };
    box.querySelectorAll('[data-op]').forEach(function (b) {
      b.addEventListener('click', function () {
        var op = b.getAttribute('data-op');
        if (op === 'compose') AN.compose({ done: again });   // 發完回到這一頁時重讀，新貼文和數字馬上看得到
        else if (op === 'edit') openEditor(again);
        else if (op === 'import' || op === 'skip') legacy(b, op, again);
        else if (op === 'layout') openLayout(again);
        else if (op === 'works') editWorks(b, again);
        else if (op === 'all') openAll(b.getAttribute('data-blk'));
        else if (op === 'pinclean') cleanPins(b, again);
        else if (op === 'newevent') AN.compose({ event: true, done: again });
        else if (op === 'settings') AN.openSettings();
        else if (op === 'preview') setPreview(box, { as: 'public' });
        else if (op === 'endpv') setPreview(box, null);
        else if (op === 'pv') setPreview(box, { as: b.getAttribute('data-as') });
        else if (op === 'pick') pickAccount(box);
        else if (op === 'gotab') {
          AN.closeSheet(true, true); AN.closeAside();
          var t = AN.root.querySelector('#annav [data-tab="' + b.getAttribute('data-tab') + '"]');
          if (t) t.click();
        }
      });
    });
  }
  // 置頂裡已經刪除的：你按了才從清單拿掉（帶 rev；別處改過回 409，不蓋掉）
  function cleanPins(btn, again) {
    btn.disabled = true;
    AN.api('/api/an/space', { rev: data.space.rev, pins: (data.pinned || []).map(function (p) { return p.id; }) }).then(function () {
      AN.toast('已從置頂拿掉刪除的貼文');
      again();
    }).catch(function (e) { btn.disabled = false; AN.toast('沒有成功：' + AN.why(e)); if (e && e.status === 409) again(); });
  }

  // ---------- 貼文「⋯」：置頂到我的空間／取消置頂（an-feed.js 的選單呼叫） ----------
  AN.pinRow = function (p) {
    if (!p || !p.mine || (p.kind !== 'post' && p.kind !== 'quote')) return null;
    return ['pin', p.pinned ? '取消置頂' : '置頂到我的空間', PIN];
  };
  AN.pinPost = function (p) {
    var on = !p.pinned;
    return AN.api('/api/an/space/pin', { post: p.id, on: on }).then(function (r) {
      var row = AN.POSTS && AN.POSTS.get(p.id);
      if (row) row.pinned = !!r.pinned;
      p.pinned = !!r.pinned;
      AN.toast((r.pinned ? '已置頂到我的空間' : '已取消置頂') + (r.dropped ? '；另外拿掉了 ' + r.dropped + ' 則已經刪除的置頂' : ''));
      if (cur && cur.isConnected) load(cur);   // 我的空間開著：重畫，置頂馬上看得到
      return true;
    }).catch(function (e) {
      AN.toast((on ? '沒有置頂：' : '沒有取消置頂：') + AN.why(e));
      return false;
    });
  };

  AN.pinGone = function () { if (cur && cur.isConnected) load(cur); };
  AN.visChanged = function () { if (cur && cur.isConnected) load(cur); };   // 改了一則的可見範圍（an-feed.js 的 AN.openVis）：我的空間、預覽重讀

  // ---------- 訪客預覽（唯讀） ----------
  var PV_WHO = { public: '公開訪客', friends: '熟人' };
  var PV_RULE = {
    public: '沒有和你互相追蹤的帳號：只看得到「公開」的貼文。',
    friends: '和你互相追蹤的帳號：看得到「公開」和「熟人」的貼文。'
  };
  function setPreview(box, next) {
    pv = next;
    box.innerHTML = AN.skel(2);
    try { box.scrollTop = 0; } catch (e) { /* 略過 */ }
    load(box);
  }
  function loadPreview(box, my) {
    return AN.api('/api/an/space/preview?as=' + encodeURIComponent(pv.as)).then(function (r) {
      if (!box.isConnected || my !== seq) return;
      AN.remember(r.feed); AN.remember(r.pinned || []);
      box.innerHTML = previewHTML(r);
      wire(box);
      if (r.works) paintWorks(box, r.works.items, true);
    }).catch(function (e) {
      if (!box.isConnected || my !== seq) return;
      box.innerHTML = pvHead(null) + AN.fail(e, 'retry-space');
      wire(box);
      var b = box.querySelector('[data-a="retry-space"]');
      if (b) b.addEventListener('click', function (ev) { ev.stopPropagation(); box.innerHTML = AN.skel(2); load(box); });
    });
  }
  function relText(w) {
    if (w.block === 'block') return '你封鎖了 TA：TA 看不到你的任何貼文，也不會回應。';
    var how = w.mutual ? '你們互相追蹤：TA 看得到「公開」和「熟人」的貼文。'
      : (w.followed ? '你追蹤 TA，但 TA 沒有追蹤你' : w.followsMe ? 'TA 追蹤你，但你沒有追蹤 TA' : '你們沒有互相追蹤') + '：TA 只看得到「公開」的貼文。';
    return how + (w.block === 'mute' ? '你靜音了 TA：TA 的貼文不出現在你的動態，但 TA 照樣看得到你的貼文。' : '');
  }
  // 頂端：預覽中（看的是誰、規則）＋結束預覽；下面換角度
  function pvHead(r) {
    var w = r && r.who, name = w ? w.name : PV_WHO[pv.as] || (pv.name || '這位角色');
    var rule = w ? relText(w) : PV_RULE[pv.as] || '';
    return '<div class="an-pvtop"><div class="an-pvb" role="status"><span class="an-pvb-ic" aria-hidden="true">' + svg(EYE) + '</span>' +
      '<span class="an-pvb-t"><b>預覽：' + esc(name) + ' 看到的樣子</b><small>' + esc(rule) + '</small></span>' +
      '<button type="button" class="an-btn ghost sm an-sp-b" data-op="endpv">結束預覽</button></div>' +
      '<div class="an-seg an-pvseg" role="group" aria-label="用誰的角度看">' +
      '<button type="button" data-op="pv" data-as="public" aria-pressed="' + (pv.as === 'public') + '">公開訪客</button>' +
      '<button type="button" data-op="pv" data-as="friends" aria-pressed="' + (pv.as === 'friends') + '">熟人</button>' +
      '<button type="button" data-op="pick" aria-pressed="' + !PV_WHO[pv.as] + '"><span>' + esc(!PV_WHO[pv.as] && name ? name : '指定角色') + '</span>' + svg(AN.IC.chev) + '</button></div></div>';
  }
  var CHAT_TXT = { 'event-mine': '你發起的活動「{}」', 'event-in': 'TA 參加的：{}', 'event-friend': 'TA 熟人的消息：{}', 'my-post': '你的貼文「{}」', 'own-post': 'TA 自己發的「{}」', 'club': 'TA 最近參與的社群：在{}' };
  function chatHTML(r) {
    var c = r.chat;
    if (!c) return '';
    var body;
    if (c.off === 'ctx') body = '<p>你關掉了「讓角色在聊天時知道這裡的事」，和 TA 聊天時什麼都不帶。</p><div class="an-btns"><button type="button" class="an-btn ghost sm an-sp-b" data-op="settings">打開設定</button></div>';
    else if (c.off === 'paused') body = '<p>ANGEL.NET 的生成現在是「暫停」，和 TA 聊天時什麼都不帶。</p><div class="an-btns"><button type="button" class="an-btn ghost sm an-sp-b" data-op="settings">打開設定</button></div>';
    else if (c.off) body = '<p>TA 的帳號現在沒有在用，聊天時不會帶 ANGEL.NET 的事。</p>';
    else if (!c.items.length) body = '<p>最近兩天沒有 TA 看得到、可以帶進去的事，所以聊天時什麼都不帶。</p>';
    else body = '<ul class="an-pvchat">' + c.items.map(function (x) {
      return '<li' + (x.kind === 'my-post' ? ' class="mine"' : '') + '>' + esc((CHAT_TXT[x.kind] || '{}').replace('{}', x.text)) + (x.kind === 'my-post' && x.vis ? '<small>' + esc(AN.VIS[x.vis] || '') + '</small>' : '') + '</li>';
    }).join('') + '</ul>';
    return '<section class="an-sp-blk an-pvchat-b"><div class="an-sec"><h2>和 TA 聊天時會帶上的</h2><small>依資料整理 · TA 不一定會提</small></div><div class="an-card an-sp-empty">' + body +
      '<p class="an-hint">最多三行。你的貼文只帶 TA 看得到的最新一則；很難受的貼文不帶。</p></div></section>';
  }
  function countHTML(r) {
    var c = r.counts, can = r.vis || [];
    var row = function (k) {
      var ok = can.indexOf(k) >= 0;
      return '<li class="' + (ok ? 'ok' : 'no') + '"><span>' + esc(AN.VIS[k]) + '</span><b>' + c[k] + ' 則</b><em>' + (ok ? '看得到' : '看不到') + '</em></li>';
    };
    var total = c.public + c.friends + c.private;
    return '<div class="an-sp-blk"><div class="an-card an-pvcount"><p class="an-pvc-h">你的 ' + total + ' 則貼文裡，看得到 <b>' + r.shown + '</b> 則</p><ul>' + ['public', 'friends', 'private'].map(row).join('') + '</ul>' +
      '<p class="an-hint">「只有自己」的永遠只有你看得到。</p></div></div>';
  }
  function previewHTML(r) {
    var w = r.who, pals = r.palettes || [], sp = r.space, name = w ? w.name : PV_WHO[pv.as];
    if (w) pv.name = w.name;
    var list = r.feed || [], posts;
    if (list.length) posts = '<div class="an-list">' + list.map(function (p) { return AN.postHTML(p, { preview: true }); }).join('') + '</div>' + AN.pageBtn('author', 'me', r, '載入更早的貼文', pv.as);
    else if (w && w.block === 'block') posts = AN.empty('TA 一則都看不到', '你封鎖了 TA：TA 看不到你的任何貼文，也不會回應。要解除，到設定的封鎖名單。', '<button type="button" class="an-btn ghost sm an-sp-b" data-op="settings">打開設定</button>');
    else if (!r.counts.public && !r.counts.friends && !r.counts.private) posts = AN.empty('你還沒有發過動態', '發了之後，這裡會照可見範圍列出' + name + '看得到的那幾則。');
    else posts = AN.empty(name + ' 一則都看不到', '你的貼文都是「熟人」或「只有自己」' + (r.vis && r.vis.indexOf('friends') >= 0 ? '' : '，而' + name + '只看得到「公開」的') + '。要讓更多人看到，在自己的空間按貼文的「⋯」→「誰看得到」。');
    var pins = (r.pinned || []).length ? '<div class="an-sp-blk an-sp-pins"><div class="an-sec"><h2>' + svg(PIN) + '置頂</h2></div><div class="an-card an-sp-pinlist"><div class="an-list">' +
      r.pinned.map(function (p) { return AN.postHTML(p, { preview: true }); }).join('') + '</div></div></div>' : '';
    if (r.pinsHidden) pins += '<p class="an-hint">另外 ' + r.pinsHidden + ' 則置頂' + esc(name) + '看不到，所以不顯示。</p>';
    var w9 = r.works || { items: [], hidden: 0 }, works = '';
    if (w9.items.length) works = '<section class="an-sp-blk" data-blk="works"><div class="an-sec"><h2>作品集</h2><small>' + visTag(w9.vis) + '</small></div><div data-works="pv" aria-busy="true">' + AN.skel(1) + '</div></section>';
    else if (w9.hidden) works = '<p class="an-hint" data-wkhid>作品集的 ' + w9.hidden + ' 件' + (w9.on ? '是「' + esc(AN.VIS[w9.vis]) + '」，' + esc(name) + '看不到，' : '沒有顯示，因為你把這個區塊關掉了，') + '所以這裡不放。</p>';
    return pvHead(r) + AN.page({
      key: 'me-preview', who: r.me, title: r.me.name || '你', sub: [r.me.handle, '預覽'],
      cover: coverSpec(sp.cover, pals), accent: accentOf(sp.accent, pals), bio: sp.bio, chips: sp.interests,
      stats: [[r.shown, '貼文'], [r.followers, '追蹤者'], [r.following, '追蹤中']],
      note: '預覽是唯讀的。收藏、社群、活動、最近互動、關係和動作紀錄只在你自己的空間顯示，這裡不放。',
      after: countHTML(r) + chatHTML(r) + pins + works +
        '<section class="an-sp-blk an-pv-posts"><div class="an-sec"><h2>貼文</h2><small>' + esc(name) + ' 看得到的</small></div>' + posts + '</section>'
    });
  }
  // 指定角色：列出 ANGEL.NET 的角色帳號（城市新聞這種系統帳號不列），標出互相追蹤、封鎖、靜音
  function pickAccount(box) {
    var list = AN.panel({ title: '用哪位角色的角度看', key: 'space-pv-pick', body: AN.skel(2) });
    AN.api('/api/an/people').then(function (r) {
      if (!list.isConnected) return;
      var ppl = (r.people || []).filter(function (a) { return a && a.id && !a.sys; });
      if (!ppl.length) { list.innerHTML = AN.empty('還沒有角色帳號', '在餘溫建立或加入角色後，TA 們會出現在 ANGEL.NET。'); return; }
      list.innerHTML = '<p class="an-hint">預覽 TA 看得到你哪幾則貼文，和聊天時會帶上的事。</p><div class="an-rows">' + ppl.map(function (a) {
        var st = a.followed && a.followsMe ? '互相追蹤' : a.followed ? '你追蹤 TA' : a.followsMe ? 'TA 追蹤你' : '沒有互相追蹤';
        if (a.block === 'block') st += ' · 已封鎖'; else if (a.block === 'mute') st += ' · 已靜音';
        return '<button type="button" class="an-row an-sp-row" data-pick="' + esc(a.id) + '" data-name="' + esc(a.name) + '"' + (pv && pv.as === a.id ? ' aria-current="true"' : '') + '>' + AN.av(a, 32) +
          '<span class="an-rm"><b>' + esc(a.name) + AN.badge(a) + '</b><small>' + esc(st) + '</small></span>' + svg(AN.IC.chev) + '</button>';
      }).join('') + '</div>';
      list.addEventListener('click', function (e) {
        var b = e.target.closest('[data-pick]');
        if (!b) return;
        AN.closeSheet();
        if (box.isConnected) setPreview(box, { as: b.getAttribute('data-pick'), name: b.getAttribute('data-name') });
      });
    }).catch(function (e) { if (list.isConnected) list.innerHTML = AN.fail(e); });
  }

  // ---------- 調整區塊：上移／下移、開關（比拖曳在 iPad 上可靠，也有無障礙標籤） ----------
  function openLayout(again) {
    var list = data.space.blocks.filter(function (b) { return BLK[b.id]; }).map(function (b) { return { id: b.id, on: b.on }; }), sending = false;
    var body = AN.panel({ title: '調整區塊', key: 'space-layout', body:
      '<p class="an-hint">決定我的空間放哪些區塊、誰排前面。置頂永遠在最上面；貼文、關係、最近在區塊下面的分頁裡。</p>' +
      '<ol class="an-rows an-sp-lays" data-list></ol>' +
      '<p class="an-sp-err" data-err role="alert" hidden></p>' +
      '<div class="an-btns"><button type="button" class="an-btn wide an-sp-b" data-save>儲存</button></div>' });
    var ol = body.querySelector('[data-list]'), save = body.querySelector('[data-save]'), err = body.querySelector('[data-err]');
    function paint(focus) {
      ol.innerHTML = list.map(function (b, i) {
        var t = BLK[b.id].t;
        return '<li class="an-row an-sp-lrow"><span class="an-rm"><b>' + esc(t) + '</b><small>' + esc(BLK[b.id].d) + '</small></span>' +
          '<button type="button" class="an-ic" data-mv="-1" data-i="' + i + '" aria-label="把「' + esc(t) + '」往上移"' + (i ? '' : ' disabled') + '>' + svg(UPI) + '</button>' +
          '<button type="button" class="an-ic" data-mv="1" data-i="' + i + '" aria-label="把「' + esc(t) + '」往下移"' + (i < list.length - 1 ? '' : ' disabled') + '>' + svg(DOWNI) + '</button>' +
          '<button type="button" role="switch" class="an-sp-tg" data-tg="' + i + '" aria-checked="' + b.on + '" aria-label="顯示「' + esc(t) + '」"><i class="an-sw" aria-hidden="true"></i></button></li>';
      }).join('');
      save.disabled = sending; save.textContent = sending ? '儲存中…' : '儲存';
      if (focus) { var f = ol.querySelector(focus); if (f && f.disabled) f = ol.querySelector(focus.replace(/data-mv="-?1"/, 'data-mv="' + (focus.indexOf('"-1"') >= 0 ? '1' : '-1') + '"')); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }
    }
    ol.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || b.disabled || sending) return;
      err.hidden = true;
      if (b.hasAttribute('data-tg')) { var k = +b.getAttribute('data-tg'); list[k].on = !list[k].on; paint('[data-tg="' + k + '"]'); return; }
      var i = +b.getAttribute('data-i'), d = +b.getAttribute('data-mv'), j = i + d;
      if (j < 0 || j >= list.length) return;
      var x = list[i]; list[i] = list[j]; list[j] = x;
      paint('[data-mv="' + d + '"][data-i="' + j + '"]');   // 焦點跟著移動的那一個
    });
    save.addEventListener('click', function () {
      if (sending) return;
      sending = true; paint();
      AN.api('/api/an/space', { rev: data.space.rev, blocks: list }).then(function () {
        sending = false;
        if (body.isConnected) AN.closeSheet();
        AN.toast('區塊已更新');
        again();
      }).catch(function (e) {
        sending = false;
        if (!body.isConnected) { AN.toast('沒有儲存：' + AN.why(e)); return; }
        paint();
        err.textContent = '沒有儲存：' + AN.why(e); err.hidden = false;
        // 別處改過：換成最新的順序和開關再給你看，不拿這邊的舊畫面蓋過去
        if (e && e.status === 409) AN.api('/api/an/space').then(function (fresh) {
          data = fresh;
          if (!body.isConnected) return;
          list = fresh.space.blocks.filter(function (b) { return BLK[b.id]; }).map(function (b) { return { id: b.id, on: b.on }; });
          paint();
          err.textContent = '別的地方改過區塊了：上面已經換成最新的，看過再按「儲存」。'; err.hidden = false;
        }).catch(function () { /* 下次打開時再讀 */ });
      });
    });
    paint();
  }
  // 舊版 ANGEL.NET：帶入（只寫還空著的簡介和帳號名稱）或「不用了」（之後不再問）
  function legacy(btn, op, again) {
    var card = btn.closest('[data-legacy]');
    card.querySelectorAll('button').forEach(function (x) { x.disabled = true; });
    var rev = data.space.rev;
    var p = op === 'import' ? AN.api('/api/an/space/import', { rev: rev }) : AN.api('/api/an/space', { rev: rev, legacy: 'skip' });
    p.then(function (r) {
      if (op === 'skip') AN.toast('好，之後不再問');
      else AN.toast(r.skipped ? '已帶入簡介；' + r.skipped.why : '已從舊版 ANGEL.NET 帶入');
      if (AN.reload) AN.reload(true);
      again();
    }).catch(function (e) {
      card.querySelectorAll('button').forEach(function (x) { x.disabled = false; });
      AN.toast('沒有成功：' + AN.why(e));
      if (e && e.status === 409) again();
    });
  }

  // ---------- 編輯抽屜 ----------
  function swatch(group, val, on, label, inner, style) {
    return '<button type="button" role="radio" class="an-sw-o" data-g="' + group + '" data-v="' + esc(val) + '" aria-checked="' + on + '" tabindex="' + (on ? 0 : -1) + '" aria-label="' + esc(label) + '"' + (style ? ' style="' + style + '"' : '') + '>' + (inner || '') + '</button>';
  }
  function hostFetch(u, o) { try { if (W.host && W.host.fetch) return W.host.fetch(u, o); } catch (e) { /* 改用自己的 fetch */ } return fetch(u, o); }
  // 照片先縮到長邊 1600px（JPEG）：手機原圖常常超過上傳的 5MB 上限
  function shrink(file) {
    if (!file || !/^image\//.test(file.type || '')) return Promise.reject(new Error('請選一張圖片'));
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, 1600 / Math.max(w, h, 1));
        if (k === 1 && file.size <= 1.5e6 && /jpe?g|png|webp/.test(file.type)) { URL.revokeObjectURL(url); res(file); return; }
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { if (b) res(b); else rej(new Error('這張照片處理不了，換一張試試')); }, 'image/jpeg', 0.86);
      };
      img.onerror = function () { URL.revokeObjectURL(url); if (file.size <= 5e6) res(file); else rej(new Error('這張照片讀不出來，換一張試試')); };
      img.src = url;
    });
  }
  function upload(blob) {
    var FD = FormData;
    try { if (window.top && window.top.FormData) FD = window.top.FormData; } catch (e) { FD = FormData; }
    var fd = new FD(); fd.append('file', blob, 'angel-cover.jpg');
    return Promise.resolve(hostFetch('/api/upload', { method: 'POST', body: fd })).then(function (r) {
      return r.text().then(function (t) { var d = null; try { d = JSON.parse(t); } catch (e) { d = null; } if (!r.ok || !d || !UP.test(d.url || '')) throw new Error((d && d.error) || '上傳沒有成功'); return d.url; });
    });
  }

  function openEditor(again) {
    var r = data, sp = r.space, pals = r.palettes || [], lim = r.limits || { bio: 80, interests: 6, interest: 10 }, me = r.account;
    var st = { bio: sp.bio, handle: sp.handle, interests: sp.interests.join('、'), cover: sp.cover, accent: sp.accent };
    var saved = null, older = false;
    try { saved = JSON.parse(drafts.get(DKEY) || 'null'); } catch (e) { saved = null; }
    if (saved && typeof saved === 'object' && saved.v === 1) {
      ['bio', 'handle', 'interests'].forEach(function (k) { if (typeof saved[k] === 'string') st[k] = saved[k]; });
      if (saved.cover && typeof saved.cover === 'object') st.cover = saved.cover;
      if (typeof saved.accent === 'number') st.accent = saved.accent;
      older = saved.base !== sp.rev;
    } else saved = null;
    var sending = false, uploading = false, shownCover = '', shownImg = '';
    var lastImg = st.cover && st.cover.kind === 'image' && UP.test(st.cover.url || '') ? st.cover.url : sp.cover.kind === 'image' ? sp.cover.url : sp.photo || '';   // 換成純色後還能點回原本的照片
    var covers = [{ v: 'auto', label: '預設：用帳號的顏色', html: '<i class="an-cover" style="--h:' + AN.hue('me') + '"></i>' }]
      .concat(pals.map(function (p, i) { return { v: 'c' + i, label: '純色：' + p.name, style: '--cv-a:' + p.colors[0] + ';--cv-b:' + p.colors[1], html: '<i class="an-cover solid"></i>' }; }))
      .concat([{ v: 'img', label: '相簿的照片', html: svg(IMG) }]);
    var accents = [{ v: '-1', label: '跟著餘溫的主題', html: '<i class="an-sw-auto"></i>' }]
      .concat(pals.map(function (p, i) { return { v: String(i), label: p.name, style: '--pa:' + p.colors[0], html: '<i class="an-sw-dot"></i>' }; }));
    var body = AN.panel({ title: '編輯我的空間', key: 'space-edit', body:
      (saved ? '<div class="an-sp-note" data-dn><span>接著上次沒儲存的修改' + (older ? '（之後我的空間在別處改過，儲存前請核對）' : '') + '。</span><button type="button" class="an-link" data-discard>捨棄草稿</button></div>' : '') +
      '<div class="an-sp-prev" data-prev aria-hidden="true"></div>' +
      '<div class="an-field"><label for="an-sp-bio">簡介</label><textarea id="an-sp-bio" maxlength="' + lim.bio + '" rows="3" data-focus placeholder="用一兩句話介紹自己"></textarea>' +
      '<span class="an-count" data-bc aria-live="polite"></span><p class="an-hint">只顯示在你的 ANGEL.NET 個人頁。角色寫貼文、和你聊天時都拿不到這段文字。</p></div>' +
      '<div class="an-field"><label for="an-sp-h">帳號名稱</label><div class="an-sp-handle"><span aria-hidden="true">@</span><input id="an-sp-h" maxlength="17" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="' + esc(r.defaultHandle || '') + '" aria-describedby="an-sp-hh"></div>' +
      '<p class="an-hint" id="an-sp-hh" data-hh></p></div>' +
      '<div class="an-field"><label for="an-sp-i">興趣</label><input id="an-sp-i" maxlength="80" autocomplete="off" placeholder="例如：攝影、爵士樂、散步" aria-describedby="an-sp-ih">' +
      '<p class="an-hint" id="an-sp-ih" data-ih></p></div>' +
      '<div class="an-field"><span id="an-sp-cl">封面</span><div class="an-sp-sws" role="radiogroup" aria-labelledby="an-sp-cl">' +
      covers.map(function (c) { return swatch('cover', c.v, false, c.label, c.html, c.style); }).join('') + '</div>' +
      '<div class="an-btns"><button type="button" class="an-btn ghost sm an-sp-b" data-pick>' + svg(IMG) + '<span>從相簿選照片</span></button></div>' +
      '<input type="file" accept="image/*" hidden data-file><p class="an-hint" data-ch></p></div>' +
      '<div class="an-field"><span id="an-sp-al">主題色</span><div class="an-sp-sws" role="radiogroup" aria-labelledby="an-sp-al">' +
      accents.map(function (c) { return swatch('accent', c.v, false, c.label, c.html, c.style); }).join('') + '</div>' +
      '<p class="an-hint">用在封面下的興趣標籤、分頁底線和頭像外圈；文字還是照餘溫的主題，深色模式也看得清楚。</p></div>' +
      '<div class="an-sp-who"><span>名字和頭像跟你在餘溫的個人資料同一份。</span><button type="button" class="an-btn ghost sm an-sp-b" data-me>去「我的」改</button></div>' +
      '<p class="an-sp-err" data-err role="alert" hidden></p>' +
      '<div class="an-btns"><button type="button" class="an-btn wide an-sp-b" data-save>儲存</button></div>' });
    var ta = body.querySelector('#an-sp-bio'), hin = body.querySelector('#an-sp-h'), iin = body.querySelector('#an-sp-i');
    var bc = body.querySelector('[data-bc]'), hh = body.querySelector('[data-hh]'), ih = body.querySelector('[data-ih]'), ch = body.querySelector('[data-ch]');
    var prev = body.querySelector('[data-prev]'), err = body.querySelector('[data-err]'), save = body.querySelector('[data-save]');
    var pick = body.querySelector('[data-pick]'), file = body.querySelector('[data-file]');
    ta.value = st.bio; hin.value = st.handle; iin.value = st.interests;

    function coverKey(c) { return c && c.kind === 'color' ? 'c' + c.i : c && c.kind === 'image' ? 'img' : 'auto'; }
    function problems() {
      var out = {}, h = hin.value.trim().replace(/^@/, '').toLowerCase(), t = tags(iin.value);
      if (chars(ta.value.replace(/\s+/g, ' ').trim()) > lim.bio) out.bio = '簡介最多 ' + lim.bio + ' 個字';
      if (h && (!HANDLE.test(h) || !/[a-z0-9]/.test(h))) out.handle = '帳號名稱要 3～16 個字，只能用英文字母、數字、底線（_）和點（.）';
      var long = t.filter(function (x) { return chars(x) > lim.interest; });
      if (long.length) out.interests = '每個興趣最多 ' + lim.interest + ' 個字：「' + long[0] + '」太長了';
      else if (t.length > lim.interests) out.interests = '興趣最多 ' + lim.interests + ' 個（現在 ' + t.length + ' 個）';
      return out;
    }
    function paint() {
      var bad = problems(), t = tags(iin.value), h = hin.value.trim().replace(/^@/, '').toLowerCase();
      bc.textContent = chars(ta.value) + ' / ' + lim.bio;
      hh.textContent = bad.handle || (h ? '個人頁和你每則貼文會寫 @' + h + '。' : '留空就用系統給的 @' + (r.defaultHandle || '') + '。') + (bad.handle ? '' : '3～16 個字：英文字母、數字、底線（_）或點（.）。');
      hh.classList.toggle('bad', !!bad.handle); hin.setAttribute('aria-invalid', String(!!bad.handle));
      ih.textContent = bad.interests || '用逗號、頓號或空白分開，最多 ' + lim.interests + ' 個、每個 ' + lim.interest + ' 字以內（現在 ' + t.length + ' 個）。';
      ih.classList.toggle('bad', !!bad.interests); iin.setAttribute('aria-invalid', String(!!bad.interests));
      var ck = coverKey(st.cover), ak = String(st.accent);
      body.querySelectorAll('.an-sw-o').forEach(function (b) {
        var on = b.getAttribute('data-v') === (b.getAttribute('data-g') === 'cover' ? ck : ak);
        b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1;
      });
      // 照片只在換了的時候重畫（每打一個字都重建 <img> 會一直跟外殼要圖）
      if (lastImg !== shownImg) { shownImg = lastImg; body.querySelector('.an-sw-o[data-v="img"]').innerHTML = lastImg ? '<img alt="" src="' + esc(lastImg) + '">' : svg(IMG); }
      pick.querySelector('span').textContent = uploading ? '上傳中…' : lastImg ? '換一張照片' : '從相簿選照片';
      pick.disabled = uploading || sending;
      var acc = accentOf(st.accent, pals), cv = coverSpec(st.cover, pals), cvKey = JSON.stringify(cv);
      if (cvKey !== shownCover) {
        shownCover = cvKey;
        prev.innerHTML = AN.coverHTML(me, cv) + '<div class="an-sp-prow">' + AN.av(me, 52) + '<span class="an-chips" data-pc></span></div>';
      }
      prev.querySelector('[data-pc]').innerHTML = t.slice(0, 3).map(function (x) { return '<span class="an-chip">' + esc(x) + '</span>'; }).join('');
      prev.classList.toggle('has-acc', !!acc);
      if (acc) prev.style.setProperty('--pa', acc); else prev.style.removeProperty('--pa');
      save.disabled = sending || uploading || Object.keys(bad).length > 0;
      save.textContent = sending ? '儲存中…' : '儲存';
    }
    function keep() {   // 草稿：每次修改都存（每個身分各一份）；按儲存成功或「捨棄草稿」才清掉
      var v = JSON.stringify({ v: 1, base: sp.rev, bio: ta.value, handle: hin.value, interests: iin.value, cover: st.cover, accent: st.accent });
      if (v.length > DMAX) { AN.toast('內容太長，草稿沒有自動存：先按儲存'); return; }
      drafts.set(DKEY, v);
    }
    function showErr(m, field) {
      err.textContent = m; err.hidden = !m;
      var el = field === 'handle' ? hin : field === 'interests' ? iin : field === 'bio' ? ta : null;
      if (el) { el.setAttribute('aria-invalid', 'true'); try { el.focus({ preventScroll: false }); } catch (e) { /* 略過 */ } }
    }
    [ta, hin, iin].forEach(function (el) { el.addEventListener('input', function () { showErr(''); paint(); keep(); }); });
    var dn = body.querySelector('[data-discard]');
    if (dn) dn.addEventListener('click', function () {
      drafts.set(DKEY, '');
      st = { bio: sp.bio, handle: sp.handle, interests: sp.interests.join('、'), cover: sp.cover, accent: sp.accent };
      ta.value = st.bio; hin.value = st.handle; iin.value = st.interests;
      body.querySelector('[data-dn]').remove();
      paint(); AN.toast('已捨棄草稿');
    });
    body.querySelectorAll('.an-sw-o').forEach(function (b) {
      b.addEventListener('click', function () {
        var g = b.getAttribute('data-g'), v = b.getAttribute('data-v');
        if (g === 'accent') st.accent = Number(v);
        else if (v === 'auto') st.cover = { kind: 'auto' };
        else if (v === 'img') { if (!lastImg) { if (!uploading) file.click(); return; } st.cover = { kind: 'image', url: lastImg }; }
        else st.cover = { kind: 'color', i: Number(v.slice(1)) };
        ch.textContent = '';
        paint(); keep();
      });
    });
    // 單選群組：左右鍵在同一組裡換
    body.addEventListener('keydown', function (e) {
      var b = e.target.closest && e.target.closest('.an-sw-o');
      if (!b || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
      var all = Array.prototype.slice.call(b.parentNode.querySelectorAll('.an-sw-o')), i = all.indexOf(b), n = all.length;
      var j = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % n : (i + n - 1) % n;
      if (all[j].getAttribute('data-v') === 'img' && !lastImg) j = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (j + 1) % n : (j + n - 1) % n;
      e.preventDefault(); all[j].focus(); all[j].click();
    });
    pick.addEventListener('click', function () { if (!uploading) file.click(); });
    file.addEventListener('change', function () {
      var f = file.files && file.files[0];
      file.value = '';
      if (!f) return;
      uploading = true; ch.textContent = '照片上傳中…'; paint();
      shrink(f).then(upload).then(function (url) {
        st.cover = { kind: 'image', url: url }; lastImg = url;
        ch.textContent = '照片存在這台裝置的餘溫資料裡（跟著備份走，不會上傳到別的地方）。按「儲存」才會換上。';
        keep();
      }).catch(function (e) {
        ch.textContent = '照片沒有上傳成功：' + (e && e.message || '等一下再試') + '。封面維持原本的。';
      }).finally(function () { uploading = false; if (body.isConnected) paint(); });
    });
    body.querySelector('[data-me]').addEventListener('click', function () {
      try { if (W.go) { W.go('Settings.dc.html#profile'); return; } } catch (e) { /* 改用提示 */ }
      AN.toast('從餘溫主畫面打開「我的」就能改名字和頭像');
    });
    save.addEventListener('click', function () {
      if (save.disabled) return;
      var bad = problems(), k = Object.keys(bad)[0];
      if (k) { showErr(bad[k], k); return; }
      sending = true; showErr(''); paint();
      AN.api('/api/an/space', { rev: sp.rev, bio: ta.value, handle: hin.value, interests: tags(iin.value), cover: st.cover, accent: st.accent }).then(function (res) {
        sending = false;
        drafts.set(DKEY, ''); if (drafts.flush) drafts.flush();
        if (body.isConnected) AN.closeSheet();
        AN.toast('已儲存');
        if (AN.reload) AN.reload(true);
        again();
        if (res && res.help) setTimeout(function () { AN.help(res.help); }, 380);
      }).catch(function (e) {
        sending = false;
        if (!body.isConnected) { AN.toast('沒有儲存：' + AN.why(e) + '（草稿還在）'); return; }
        paint();
        var clash = e && e.status === 409 && !(e.data && e.data.field);
        showErr('沒有儲存：' + AN.why(e) + (clash ? '（你改的內容還在草稿裡，關掉這一頁再按「編輯」就能接著改）' : ''), e && e.data && e.data.field);
        // 別處改過：先拿最新的版本號（下面那一頁在手機上暫時拿下來了，等回去時再重畫），下次按「編輯」就從新的接著改
        if (clash) AN.api('/api/an/space').then(function (fresh) { data = fresh; again(); }).catch(function () { /* 下次打開時再讀 */ });
      });
    });
    paint();
  }
})();
