/* 餘溫 WARMTH OS · 角色搜尋 · 其他畫面
 *   角色頁（基本資料／人格／背景／關係／互動／故事、試聊、相似角色）、比較（最多四位）、收藏（資料夾、狀態、備註、私人標籤、匯出）、
 *   AI 找角色（多輪）、人格雷達、角色盲盒、關係圖譜、角色組合、熱搜榜、分類探索、創作者頁、創作者中心、個人中心、通知。
 * 骨架與共用的東西在 hub-ui.js（window.YWHub）。
 */
(function () {
  'use strict';
  var H = window.YWHub; if (!H) return;
  var S = H.S, D = H.D, E = H.E, W = H.W, esc = H.esc, ic = H.ic, ls = H.ls, lsSet = H.lsSet, K = H.K, clip = H.clip, toast = H.toast, img = H.img, prefs = H.prefs;
  var V = H.views = {};
  function CL() { return window.WarmthCharLib || null; }

  // ---------- 雷達圖 ----------
  var COLORS = ['#A9D8F5', '#F2B8C6', '#B8E6C9', '#F4D58D'];
  function radar(series, size) {
    size = size || 260;
    var cx = size / 2, cy = size / 2 + 6, R = size / 2 - 36, n = D.DIMS.length;
    var pt = function (i, v) { var a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(a) * R * v / 100, cy + Math.sin(a) * R * v / 100]; };
    var g = '';
    [25, 50, 75, 100].forEach(function (lv) { g += '<polygon class="grid" points="' + D.DIMS.map(function (d, i) { return pt(i, lv).join(','); }).join(' ') + '"/>'; });
    D.DIMS.forEach(function (d, i) { var p = pt(i, 100), l = pt(i, 122); g += '<line class="ax" x1="' + cx + '" y1="' + cy + '" x2="' + p[0] + '" y2="' + p[1] + '"/><text class="lb" x="' + l[0] + '" y="' + (l[1] + 4) + '">' + esc(d.zh) + '</text>'; });
    series.forEach(function (s, k) {
      if (!s.dims) return;
      var col = s.color || COLORS[k % COLORS.length];
      g += '<polygon class="shape" fill="' + col + '" stroke="' + col + '" points="' + D.DIMS.map(function (d, i) { return pt(i, s.dims[d.k] == null ? 0 : s.dims[d.k]).join(','); }).join(' ') + '"><title>' + esc(s.name || '') + '</title></polygon>';
      D.DIMS.forEach(function (d, i) { var p = pt(i, s.dims[d.k] == null ? 0 : s.dims[d.k]); g += '<circle class="pt" cx="' + p[0] + '" cy="' + p[1] + '" r="3" fill="' + col + '"/>'; });
    });
    return '<svg class="hb-radar" viewBox="0 0 ' + size + ' ' + (size + 12) + '" role="img" aria-label="人格雷達：' + esc(series.map(function (s) { return (s.name || '') + ' ' + D.DIMS.map(function (d) { return d.zh + (s.dims && s.dims[d.k] != null ? s.dims[d.k] : '—'); }).join('、'); }).join('；')) + '">' + g + '</svg>';
  }
  H.radar = radar;
  var RNOTE = '<p class="hb-rnote">這是角色設定的數值，不是心理測驗，也不是對任何人的診斷。</p>';

  // ---------- 角色頁 ----------
  var PG = null;   // { id, tab, spoil, trial }
  var TABS = [['basic', '基本資料'], ['persona', '人格'], ['story', '背景'], ['rel', '關係'], ['talk', '互動'], ['plot', '故事']];
  H.pageOpen = function () { return !!PG; };
  var STACK = [];
  H.pageClose = function (force) {
    if (!PG) return false;
    if (!force && PG.studio && H.CM() && H.CM().sub() && H.CM().back()) { H.studioRender(); return true; }
    // 從相似角色、身邊的人點進來的：返回上一位
    if (!force && STACK.length) { var pv = STACK.pop(); PG = pv; if (S.byId[pv.id]) { paintPage(); return true; } }
    STACK = [];
    var el = H.pageEl.firstChild; PG = null; H.LBS.cat = '';
    if (el) { el.classList.add('out'); setTimeout(function () { if (!PG) H.pageEl.innerHTML = ''; }, H.REDUCE ? 10 : 240); }
    return true;
  };
  function provOf(c, t) { return (c.authorTags || []).indexOf(t) >= 0 ? (c.src === 'official' ? 'official' : c.src === 'fan' ? 'fan' : 'author') : 'ai'; }
  var PLAB = { official: '官方', author: '作者', fan: '', ai: '推測' };
  function ptags(c) {
    return c.allTags.map(function (t) { var p = provOf(c, t); return '<span class="hb-ptag" data-p="' + p + '" title="' + (p === 'ai' ? '系統從設定推測' + (c.tagWhy && c.tagWhy[t] ? '：' + esc(c.tagWhy[t]) : '') : p === 'official' ? '官方認證的設定' : p === 'fan' ? '角色資料裡的設定' : '作者自己標的') + '">' + (PLAB[p] ? '<i>' + PLAB[p] + '</i>' : '') + esc(t) + '</span>'; }).join('');
  }
  // One request per live summary. A refresh may replace a card with a
  // newer one under the same ID while the old detail is still in flight.
  var details = new WeakMap();
  function currentCard(c) {
    return !!c && H.currentShelf?.() !== false && S.byId[c.id] === c &&
      !!S.raw[c.id] && !!S._cm?.includes(c);
  }
  function full(c) {
    if (c.src !== 'community') return Promise.resolve(c);
    if (!currentCard(c)) return Promise.resolve(null);
    if (S.raw[c.id].card || !CL()) return Promise.resolve(c);
    if (details.has(c)) return details.get(c);
    var request = CL().get(c.rid).then(function (row) {
      if (!currentCard(c)) return null;
      if (!row || String(row.id) !== String(c.rid)) return c;
      var raw = Object.assign({}, S.raw[c.id], row);
      var next = D.fromCommunity(raw);
      next.rawAvatar = raw.avatar || ''; next.added = c.added;
      S.raw[c.id] = raw;
      S._cm = S._cm.map(function (x) { return x === c ? next : x; });
      H.rebuild();
      return next;
    }).catch(function () { return currentCard(c) ? c : null; })
      .finally(function () { details.delete(c); });
    details.set(c, request);
    return request;
  }
  H.openDetail = function (id, tab) {
    var c = S.byId[id]; if (!c) return;
    H.hideSug(); H.viewed(id);
    if (PG && !PG.studio && PG.id !== id) STACK.push(PG); else if (PG && PG.studio) STACK = [];
    PG = { id: id, tab: tab || 'basic', spoil: !!prefs.spoil, trial: null, loading: c.src === 'community' && !(S.raw[id] && S.raw[id].card) };
    paintPage(true);
    if (PG.loading) {
      var opened = PG;
      full(c).then(function () {
        if (PG !== opened || H.currentShelf?.() === false) return;
        PG.loading = false;
        paintPage();
      });
    }
  };
  function bdText(b) { var m = /^(\d{2})-(\d{2})$/.exec(b || ''); return m ? (+m[1]) + ' 月 ' + (+m[2]) + ' 日' : ''; }
  function pageHead(title, right) {
    return '<header class="hb-phead" id="hbphead"><button class="hb-rb" data-a="page-x" aria-label="返回">' + ic('back') + '</button><span class="t">' + esc(title) + '</span>' + (right || '') + '</header>';
  }
  function detailHtml(c) {
    var raw = S.raw[c.id] || {}, fv = H.isFav(c.id), SC = raw.showcase || {};
    var h = pageHead(c.name, '<button class="hb-rb" data-a="fav-pg" aria-pressed="' + fv + '" aria-label="' + (fv ? '取消收藏' : '收藏') + '">' + ic('star') + '</button><button class="hb-rb" data-a="share" data-id="' + esc(c.id) + '" aria-label="分享">' + ic('share') + '</button><button class="hb-rb" data-a="pg-menu" aria-label="更多">' + ic('more') + '</button>');
    h += '<div class="hb-pscroll" id="hbpscroll">';
    var s = H.srcOf(c);
    h += '<div class="hb-dcov">' + (s.u ? '<img class="bg" src="' + esc(s.u) + '" alt=""><img class="fg" src="' + esc(s.u) + '" alt="' + esc(c.name) + ' 的頭像">' : s.lazy ? '<img class="fg" data-up="' + esc(s.lazy) + '" alt="" hidden><span class="mono">' + H.mono(c.name) + '</span>' : '<span class="mono">' + H.mono(c.name) + '</span>') + '</div>';
    h += '<div class="hb-dname"><div>' + H.badges(c).replace('hb-badges', 'hb-badges" style="position:static;margin-bottom:8px') + '</div><h1>' + esc(c.name) + '</h1>' + (c.aliases && c.aliases.length ? '<div class="al">也叫 ' + esc(c.aliases.join('、')) + '</div>' : '') + (c.tagline ? '<q>' + esc(c.tagline) + '</q>' : '') + '<div class="hb-tags">' + (c.mbti ? '<span class="hb-ptag" data-p="' + (c.mbtiOwn ? (c.src === 'official' || c.src === 'fan' ? 'official' : 'author') : 'ai') + '"><i>' + (c.mbtiOwn ? 'MBTI' : '推測') + '</i>' + esc(c.mbti) + '</span>' : '') + ptags(c) + '</div></div>';
    var st = [];
    if (c.src === 'community') { st.push([H.fmtN(c.adds || 0), '人認識']); st.push([H.fmtN(c.likes || 0), '喜歡']); }
    else st.push([c.added ? '已認識' : '還沒', '你們']);
    st.push([c.complete + '%', '人設完整度']); st.push([(H.VIEWS.n[c.id] || 0) + ' 次', '你看過']);
    if (st.length < 4) st.push([c.worlds.length ? (D.WORLD_BY[c.worlds[0]] || {}).zh || '—' : '—', '世界觀']);
    h += '<div class="hb-stats">' + st.slice(0, 4).map(function (x) { return '<div><b>' + esc(x[0]) + '</b><small>' + esc(x[1]) + '</small></div>'; }).join('') + '</div>';
    var cr = c.creator || {};
    h += '<button class="hb-creator" data-a="creator" data-id="' + esc(c.id) + '"><span class="av">' + (cr.kind === 'official' ? ic('verified') : H.mono(cr.name)) + '</span><span><b>' + esc(cr.name) + (cr.verified ? ic('verified', 'vf') : '') + '</b><small>' + (cr.kind === 'official' ? '官方認證的角色' : cr.kind === 'fan' ? '二創' : cr.kind === 'me' ? '你自己做的角色・只在你這台' : '社群作者・經過營運審核') + (c.workName && cr.kind !== 'fan' ? '・《' + esc(c.workName) + '》' : '') + '</small></span>' + ic('right', 'go') + '</button>';
    // 生命檔案（os/LifeFile.html）：只給已經認識的角色（自己的角色、加過的內建角色），和頁尾「角色設定」用同一個角色 id
    var lifeId = c.src === 'mine' ? c.rid : c.added && c.src !== 'community' ? (c.chId || c.rid) : '';
    if (lifeId) h += '<button class="hb-creator hb-lifef" data-a="life" data-id="' + esc(lifeId) + '"><span class="av">' + ic('book') + '</span><span><b>生命檔案</b><small>TA 的人生故事、成長、經歷、興趣和夢</small></span>' + ic('right', 'go') + '</button>';
    if (PG.loading) h += H.loader('讀取完整檔案…');
    h += '<nav class="hb-dtabs" role="tablist">' + TABS.map(function (t) { return '<button role="tab" aria-selected="' + (PG.tab === t[0]) + '" class="' + (PG.tab === t[0] ? 'on' : '') + '" data-a="dtab" data-v="' + t[0] + '">' + (c.src === 'fan' && t[0] === 'plot' ? '世界觀' : t[1]) + '</button>'; }).join('') + '</nav>';
    h += '<div class="hb-dpane" role="tabpanel">' + pane(c, raw, SC) + '</div>';
    var sim = E.similar(S.list, c, 8);
    if (sim.length) h += '<div class="hb-dpane"><section class="hb-sec"><div class="hb-sech"><h2>相似角色</h2><small>性格、人格數值、世界觀相近</small></div><div class="hb-row">' + sim.map(function (r) { return H.mini(r.c, Math.round(r.s * 100) + '% 相似'); }).join('') + '</div></section></div>';
    h += '</div>';
    h += '<div class="hb-dfoot">' + footBtns(c) + '</div>';
    return h;
  }
  function footBtns(c) {
    var cm = c.src === 'community', CMs = H.CM() && H.CM().state, liked = cm && CMs && CMs.liked[c.rid];
    var b = '<button class="hb-btn" data-a="cmp" data-id="' + esc(c.id) + '" aria-pressed="' + (S.cmp.indexOf(c.id) >= 0) + '">' + ic('cmp') + (S.cmp.indexOf(c.id) >= 0 ? '比較中' : '比較') + '</button>';
    if (cm) b += '<button class="hb-btn" data-a="cm-like" data-id="' + esc(c.id) + '" aria-pressed="' + !!liked + '" aria-label="喜歡">' + ic('heart') + '<span>' + (c.likes || 0) + '</span></button>';
    if (c.src === 'mine') b += '<button class="hb-btn" data-a="cset" data-id="' + esc(c.rid) + '">角色設定</button>';
    else if (c.added && c.src !== 'community') b += '<button class="hb-btn" data-a="cset" data-id="' + esc(c.chId || c.rid) + '">角色設定</button>';   // 糖糖／超天醬兩張卡是同一位角色（chId＝official_ame）
    b += '<button class="hb-btn pri" data-a="enter" data-id="' + esc(c.id) + '">' + ic('chat') + (c.added ? '去聊天' : '認識 ' + esc(c.name)) + '</button>';
    return b;
  }
  function kv(rows) { return '<dl class="hb-kv">' + rows.filter(function (r) { return r[1]; }).map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + r[1] + '</dd>'; }).join('') + '</dl>'; }
  function blk(t, body) { return body ? '<section class="hb-blk"><h3>' + esc(t) + '</h3>' + body + '</section>' : ''; }
  function p(t) { return t ? '<p>' + esc(t) + '</p>' : ''; }
  function pills(a, no) { return a && a.length ? '<div class="hb-pills' + (no ? ' no' : '') + '">' + a.map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</div>' : ''; }
  function spoil(key, inner) {
    if (!inner) return '';
    var on = PG.spoil && !(PG.open && PG.open[key]);
    // 長篇背景裡有連結。揭示前不放進頁面，以免鍵盤或輔助工具跳過防劇透。
    if (typeof inner === 'function') inner = on ? '<div class="hb-story-locked"></div>' : inner();
    return '<div class="hb-spoil' + (on ? ' on' : '') + '"><button data-a="spoil" data-v="' + key + '">' + ic('eye') + '可能有劇透，點一下打開<small>防劇透可以在個人中心關掉</small></button><div' + (on ? ' aria-hidden="true"' : '') + '>' + inner + '</div></div>';
  }
  function lab(L, k) { var x = L.filter(function (y) { return y.k === k; })[0]; return x ? x.zh : k; }
  function traitRows(c) { return D.TRAITS.map(function (t) { var v = c.traits[t.k]; var x = t.v.filter(function (y) { return y[0] === v; })[0]; return [t.zh, x ? esc(x[1]) + ' <small>推測</small>' : '']; }); }
  // 不將同名二創角色連到另一部作品。
  function linkedTo(c, x) {
    return x.id !== c.id && (c.src !== 'fan' || (x.src === 'fan' && x.workName === c.workName));
  }
  function publishedStory(c, game, showTime) {
    var prefix = /^official_([a-z0-9-]+)_/.exec(c.rid);
    var book = game ? prefix && prefix[1] : c.animeBook;
    var link = book ? '<a class="hb-story-read" href="../roles/?work=' + encodeURIComponent(book) +
      (game ? '&amp;type=game&amp;edition=' + encodeURIComponent(c.edition) : c.workType === 'virtual' ? '&amp;type=virtual' : '&amp;type=anime') +
      '&amp;read=story#' + encodeURIComponent(c.rid) + '" target="_blank" rel="noopener">在公開圖鑑只看故事背景 ↗</a>' : '';
    return (showTime && c.district ? '<p class="hb-story-time">' + esc(c.district) + '</p>' : '') + p(c.background) + link;
  }
  function pane(c, raw, SC) {
    var t = PG.tab, h = '';
    var game = c.src === 'fan' && c.workType === 'game' && c.edition;
    var anime = c.src === 'fan' && c.animeBook;
    // build.mjs 產生的 official_<作品>_<角色> 以 district 保存劇情時點，舊卡沿用原地名。
    var showTime = game || (anime && c.rid.indexOf('official_' + anime + '_') === 0);
    if (t === 'basic') {
      var age = c.age ? esc(c.age) + (/[歲岁]/.test(c.age) ? '' : ' 歲') : '';
      if (c.src === 'fan') age = esc(D.fanAge(c.rid, c.age, c.ageNote) || '本篇歲數待核對');
      h += blk('基本資料', kv([['年齡', age + (c.ageBand ? ' <small>' + esc((D.AGES.filter(function (a) { return a[0] === c.ageBand; })[0] || [0, ''])[1]) + '</small>' : '')], ['性別', esc(c.gender)], ['生日', esc(bdText(c.birthday))], ['星座', c.zodiac ? esc(c.zodiac) + '座' : ''], ['職業', esc(c.occupation)], ['身分', c.jobs.length ? esc(c.jobs.map(function (k) { return lab(D.JOBS, k); }).join('、')) : ''], ['種族', esc(c.species.map(function (k) { return lab(D.SPECIES, k); }).join('、'))], ['國籍・地區', esc([c.nation, showTime ? '' : c.district].filter(Boolean).join('・'))], ['遊戲版本', game ? esc([c.editionTitle, c.edition].filter(Boolean).join(' · ')) : ''], ['MBTI', c.mbti ? esc(c.mbti) + (c.mbtiOwn ? '' : ' <small>系統推測</small>') : ''], ['世界觀', esc(c.worlds.map(function (k) { return (D.WORLD_BY[k] || {}).zh || k; }).join('、'))]]));
      if (c.src === 'fan' && Array.isArray(SC.profile) && SC.profile.length) {
        h += blk(c.workType === 'game' ? '遊戲人物資料' : c.workType === 'virtual' ? '歌手資料' : '動畫人物資料', kv(SC.profile.map(function (pair) { return [pair[0], esc(pair[1])]; })));
        if (SC.stillRef && /^https:\/\/www\.madoka-magica\.com\/tv\/story\/SYS\/CONTENTS\/story_\d+_photo_\d+$/.test(SC.stillRef.url)) {
          h += '<a class="hb-story-read" href="' + esc(SC.stillRef.url) + '" target="_blank" rel="noopener noreferrer">官網劇照 · 第 ' + esc(String(SC.stillRef.episode)) + ' 集 ↗</a>';
        }
      }
      h += blk('外貌', p(c.appearance));
      h += blk('喜歡', pills(c.preferences)); h += blk('不喜歡', pills(c.dislikes, true));
      h += blk('人設完整度', '<div class="hb-meter" aria-label="' + c.complete + '%"><i style="width:' + c.complete + '%"></i></div><p class="hb-note">' + c.complete + '%</p>');
      if (c.src === 'fan') h += blk('出處', '<p>二創角色・《' + esc(c.workName || '未註明出處') + '》</p>' + (c.fanNote ? '<p class="hb-note">' + esc(c.fanNote) + '</p>' : '') + '<p class="hb-note">二創角色是根據既有作品或形象做的同人角色，不是原作官方內容。</p>');
    } else if (t === 'persona') {
      h += blk('個性', p(c.persona));
      if (c.src === 'fan' && SC.portrayal) {
        var guide = SC.portrayal;
        h += blk('角色演繹（二創）', spoil('portrayal', kv([
          ['人物依據', esc(guide.basis)], ['情境反應', esc(guide.reaction)], ['防 OOC', esc(guide.guard)]
        ])));
      }
      if (c.dims) h += blk('人格雷達', radar([{ dims: c.dims, name: c.name }]) + RNOTE);
      if (Array.isArray(SC.traits) && SC.traits.length) h += blk('TA 自己的性格數值', '<div class="hb-bars">' + SC.traits.slice(0, 12).map(function (r) { var v = Math.max(0, Math.min(100, +r[1] || 0)); return '<span>' + esc(r[0]) + '</span><i style="--v:' + v + '%"></i><output>' + v + '</output>'; }).join('') + '</div>');
      else if (c.dims) h += blk('數值', '<div class="hb-bars">' + D.DIMS.map(function (d) { var v = c.dims[d.k] == null ? 0 : c.dims[d.k]; return '<span>' + esc(d.zh) + '</span><i style="--v:' + v + '%"></i><output>' + v + '</output>'; }).join('') + '</div>');
      h += blk('性格標籤', '<div class="hb-tags">' + ptags(c) + '</div><p class="hb-note">' + (c.src === 'fan' ? '' : '<b style="color:var(--ok)">官方</b>＝官方認證　<b style="color:var(--ice)">作者</b>＝作者自訂　') + '<b>推測</b>＝系統從設定文字推測，可能不準</p>');
      if (SC.boundary) h += blk('角色演繹提醒', spoil('boundary', p(SC.boundary)));
      if (c.contrast) h += blk('反差', p(c.contrast));
    } else if (t === 'story') {
      if ((game || anime) && c.background) {
        h += blk(game ? '遊戲背景 · ' + c.edition : '故事背景', spoil('bg', function () { return publishedStory(c, game, showTime); }));
      }
      else h += blk('背景', spoil('bg', p(c.background)) || '<p class="hb-note">作者沒有寫背景故事。</p>');
      if (c.secrets && c.secrets.length) h += blk('秘密（只有你看得到）', spoil('sec', pills(c.secrets)));
      if (c.family) h += blk('親情線', '<p>TA 永遠是家人，不會發展成戀愛關係，這一點沒辦法更改。</p>');
    } else if (t === 'rel') {
      h += blk('你們的關係', p(c.relationText) + (c.rels.length ? '<div class="hb-tags" style="margin-top:8px">' + c.rels.map(function (k) { return '<span class="hb-ptag" data-p="ai"><i>推測</i>' + esc((D.REL_BY[k] || {}).zh || k) + '</span>'; }).join('') + '</div>' : ''));
      var circle = (raw.circle || c.circle || []).map(function (pp) { return { name: pp.name, role: pp.role || '', line: pp.line || '', c: S.list.filter(function (x) { return x.name === pp.name && linkedTo(c, x); })[0] || null }; });
      var back = S.list.filter(function (x) { return linkedTo(c, x) && (x.circle || []).some(function (pp) { return pp.name === c.name; }) && !circle.some(function (q) { return q.c && q.c.id === x.id; }); }).map(function (x) { var pp = x.circle.filter(function (q) { return q.name === c.name; })[0]; return { name: x.name, role: '把 TA 當作：' + (pp.role || '認識的人'), c: x }; });
      var all = circle.concat(back);
      if (all.length) h += blk('身邊的人', '<div class="hb-people">' + all.map(function (q) { return '<button class="hb-person"' + (q.c ? ' data-a="open" data-id="' + esc(q.c.id) + '"' : ' disabled') + '><span class="av">' + (q.c ? img(q.c) : H.mono(q.name)) + '</span><span><b>' + esc(q.name) + '</b><small>' + esc(q.role) + (q.line ? '・' + esc(q.line) : '') + (q.c ? '' : '・不在角色搜尋裡') + '</small></span></button>'; }).join('') + '</div><div style="margin-top:10px"><button class="hb-btn" data-a="graph-of" data-id="' + esc(c.id) + '">' + ic('graph') + '看關係圖譜</button></div>');
      else h += '<p class="hb-note" style="margin-top:14px">還沒有寫 TA 身邊的人。</p>';
    } else if (t === 'talk') {
      h += blk('試聊', trialHtml(c));
      if (SC.selfIntro) h += blk(c.src === 'fan' ? '自我介紹（二創）' : '自我介紹', p(SC.selfIntro));
      if (SC.speaking) h += blk('語言習慣', p(SC.speaking));
      if (c.opening) h += blk('TA 會先傳來', '<div class="hb-bub">' + esc(c.opening) + '</div>');
      if (c.catchphrases && c.catchphrases.length) h += blk('口頭禪', pills(c.catchphrases.map(function (x) { return '「' + x + '」'; })));
      if (Array.isArray(SC.lexicon) && SC.lexicon.length) h += blk('TA 的說法', '<dl class="hb-kv">' + SC.lexicon.slice(0, 16).map(function (x) { return '<dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd>'; }).join('') + '</dl>');
      if (Array.isArray(SC.dialogue)) {
        h += blk(c.src === 'fan' ? '對話示例（二創）' : '對話示例', SC.dialogue.map(function (pair) {
          return '<div class="hb-dialogue"><p><b>你</b>　' + esc(pair[0]) + '</p><p><b>' + esc(c.name) + '</b>　' + esc(pair[1]) + '</p></div>';
        }).join(''));
      }
      h += blk('聊天風格', c.styles.length ? '<div class="hb-tags">' + c.styles.map(function (k) { return '<span class="hb-ptag" data-p="ai"><i>推測</i>' + esc(lab(D.STYLES, k)) + '</span>'; }).join('') + '</div>' : '');
      h += blk('互動行為', kv(traitRows(c)) + '<p class="hb-note">從人格數值與設定推測，實際聊起來會隨你們的關係變化。</p>');
    } else if (t === 'plot') {
      h += blk('適合的故事', c.stories.length ? '<div class="hb-tags">' + c.stories.map(function (k) { return '<button class="hb-tag" data-a="qcond" data-f="stories" data-v="' + k + '">' + esc(lab(D.STORIES, k)) + '</button>'; }).join('') + '</div>' : '');
      h += blk('世界觀', '<div class="hb-tags">' + c.worlds.map(function (k) { return '<button class="hb-tag" data-a="qcond" data-f="worlds" data-v="' + k + '">' + esc((D.WORLD_BY[k] || {}).zh || k) + '</button>'; }).join('') + '</div>');
      if (game) {
        var series = S.list.filter(function (x) { return linkedTo(c, x) && x.workType === 'game' && x.edition; });
        var peers = series.filter(function (x) { return x.edition === c.edition; });
        var others = series.filter(function (x) { return x.edition !== c.edition; });
        h += blk(c.edition + ' 同版角色', peers.length ? '<div class="hb-row">' +
          peers.map(function (x) { return H.mini(x); }).join('') + '</div>' : '<p class="hb-note">這個版本目前只收錄了這位角色。</p>');
        if (others.length) h += blk('系列其他版本', '<div class="hb-row">' +
          others.map(function (x) { return H.mini(x, x.edition); }).join('') + '</div>');
      } else {
        var same = S.list.filter(function (x) { return x.id !== c.id && (c.src === 'fan' && c.workName ? x.src === 'fan' && x.workName === c.workName : x.worlds[0] === c.worlds[0]); }).slice(0, 8);
        if (same.length) h += blk('同一個世界的人', '<div class="hb-row">' + same.map(function (x) { return H.mini(x); }).join('') + '</div>');
      }
      if (c.stage && c.stage.name) h += blk('故事舞台', p(c.stage.name + (c.stage.desc ? '：' + c.stage.desc : '')));
    }
    return h;
  }
  function paintPage(first) {
    var c = S.byId[PG.id]; if (!c) { H.pageClose(); return; }
    var sc = document.getElementById('hbpscroll'), top = sc && !first ? sc.scrollTop : 0;
    H.pageEl.innerHTML = '<div class="hb-page" role="dialog" aria-modal="true" aria-label="' + esc(c.name) + ' 的資料">' + detailHtml(c) + '</div>';
    var ns = document.getElementById('hbpscroll');
    if (ns) { ns.scrollTop = top; ns.addEventListener('scroll', headSolid, { passive: true }); headSolid(); }
    H.paintUp();
    var tl = document.querySelector('.hb-trial .msgs'); if (tl) tl.scrollTop = tl.scrollHeight;
    if (first) { var bk = H.pageEl.querySelector('[data-a="page-x"]'); if (bk) try { bk.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }
  }
  function headSolid() { var sc = document.getElementById('hbpscroll'), hd = document.getElementById('hbphead'); if (sc && hd) hd.classList.toggle('solid', sc.scrollTop > 220); }
  H.paintPage = function () { if (PG && !PG.studio) paintPage(); };

  // ---------- 試聊：免費 3–5 句；不進正式聊天、不留記憶 ----------
  var TRIAL_MAX = 5;
  function trialLeft(id) { var t = ls(K.trial, {}); if (t.day !== E.dayKey()) return TRIAL_MAX; return Math.max(0, TRIAL_MAX - ((t.n || {})[id] || 0)); }
  function trialUse(id) { var t = ls(K.trial, {}); if (t.day !== E.dayKey()) t = { day: E.dayKey(), n: {} }; t.n[id] = (t.n[id] || 0) + 1; lsSet(K.trial, t); }
  function trialHtml(c) {
    var T = PG.trial;
    if (!T) {
      return '<div class="hb-trial"><p class="hb-note" style="margin:0 0 10px">先跟 ' + esc(c.name) + ' 說幾句，感受一下 TA 的語氣。每位角色每天 ' + TRIAL_MAX + ' 句，免費。試聊不會進到正式的聊天，也不會被 TA 記住。</p>' +
        (S.live ? '<button class="hb-btn pri" data-a="trial-start">' + ic('chat') + '開始試聊（今天還有 ' + trialLeft(c.id) + ' 句）</button>' : '<p class="hb-note">要在 WARMTH OS 裡打開才能試聊。</p>') + '</div>';
    }
    var left = trialLeft(c.id);
    return '<div class="hb-trial"><div class="msgs" aria-live="polite">' + T.msgs.map(function (m) { return '<div class="m ' + m.r + '">' + esc(m.t) + '</div>'; }).join('') + (T.busy ? '<div class="m npc"><span class="hb-typing" aria-label="對方正在輸入"><i></i><i></i><i></i></span></div>' : '') + '</div>' +
      (left > 0 ? '<form data-a="trial-form"><input class="hb-input" id="hbtrial" maxlength="120" placeholder="跟 ' + esc(c.name) + ' 說點什麼…" autocomplete="off"' + (T.busy ? ' disabled' : '') + '><button class="hb-btn pri" type="submit" aria-label="送出"' + (T.busy ? ' disabled' : '') + '>' + ic('send') + '</button></form>' : '<p class="hb-note">今天的試聊用完了。喜歡的話就認識 TA 吧，正式聊天沒有句數限制。</p>') +
      '<p class="left">今天還有 ' + left + ' 句・試聊內容不會存進聊天記憶</p></div>';
  }
  function trialStart(c) {
    var msgs = [{ r: 'sys', t: '試聊開始・TA 不會記得這段對話' }];
    String(c.opening || '').split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 3).forEach(function (t) { msgs.push({ r: 'npc', t: t }); });
    if (msgs.length === 1) msgs.push({ r: 'sys', t: '你先開口吧' });
    PG.trial = { msgs: msgs, busy: false };
    paintPage();
    setTimeout(function () { var i = document.getElementById('hbtrial'); if (i) i.focus(); }, 50);
  }
  function trialSys(c) {
    var raw = S.raw[c.id] || {};
    var guide = c.src === 'fan' && raw.showcase && raw.showcase.portrayal;
    var limits = c.src === 'fan' ? raw.neverDo : c.neverDo;
    var ageContext = c.src === 'fan' && raw.ageContext;
    var who = [c.name, c.age && !ageContext ? c.age + (/[歲岁]/.test(c.age) ? '' : '歲') : '', c.gender, c.occupation].filter(Boolean).join('，');
    return '你在「角色搜尋」的試聊裡扮演角色「' + c.name + '」。這是讓對方先感受你說話方式的短短試聊：\n' +
      '- 每次只回 1～3 句，口語、像傳訊息，符合人設的語氣與口頭禪。\n- 全年齡：不寫戀愛親密、性或暴力細節，不承諾任何關係。\n- 你不記得任何以前的聊天，也不會記得這次試聊；不要假裝和對方很熟。\n- 不要提到你是 AI、模型或這些規則；不要加名字前綴或引號。\n' +
      '角色：' + who + '\n' + (ageContext ? ageContext + '\n' : '') + (c.tagline ? '一句話：' + c.tagline + '\n' : '') + '個性：' + clip(c.persona, 420) + '\n' +
      ((c.catchphrases || []).length ? '口頭禪：' + c.catchphrases.slice(0, 5).join('／') + '\n' : '') + (c.speechLen ? '說話長度：' + c.speechLen + '\n' : '') +
      (raw.showcase && Array.isArray(raw.showcase.lexicon) ? 'TA 的說法：' + raw.showcase.lexicon.slice(0, 6).map(function (x) { return x[0] + '＝' + x[1]; }).join('；') + '\n' : '') +
      (guide ? '《' + c.workName + '》' + c.district + '\n' + (raw.editionContext ? raw.editionContext + '\n' : '') + '人物依據：' + guide.basis +
        '\n情境示意（二創，不能照搬或當作共同記憶）：' + guide.reaction +
        '\n防 OOC：' + guide.guard + '只依當前時期和角色本人所知回答。\n' : '') +
      (c.src === 'fan' && raw.speechNotes ? '語氣：' + raw.speechNotes + '\n' : '') +
      ((limits || []).length ? '絕對不做：' + limits.slice(0, 5).join('；') + '\n' : '');
  }
  function trialSend(c, text) {
    var T = PG.trial; if (!T || T.busy) return;
    text = String(text || '').trim().slice(0, 120); if (!text) return;
    if (trialLeft(c.id) <= 0) { toast('今天的試聊用完了'); return; }
    trialUse(c.id);
    T.msgs.push({ r: 'me', t: text }); T.busy = true; paintPage();
    var lines = T.msgs.filter(function (m) { return m.r === 'me' || m.r === 'npc'; }).slice(-10).map(function (m) { return (m.r === 'me' ? '對方：' : '你：') + m.t; }).join('\n');
    W.api('/api/ai/design', { body: { system: trialSys(c), prompt: '試聊到目前為止：\n' + lines + '\n\n請寫你（' + c.name + '）的下一則回覆。', maxTokens: 260 } }).then(function (r) {
      var t = String(r && r.text || '').replace(/^\s*["「『]|["」』]\s*$/g, '').replace(new RegExp('^\\s*' + c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[:：]\\s*'), '').replace(/^\s*你\s*[:：]\s*/, '').trim();
      if (!PG || !PG.trial || PG.trial !== T) return;
      T.busy = false;
      if (!t) T.msgs.push({ r: 'err', t: '對方沒有回覆，再說一次試試' });
      else t.split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 3).forEach(function (x) { T.msgs.push({ r: 'npc', t: clip(x, 200) }); });
      paintPage(); var i = document.getElementById('hbtrial'); if (i) i.focus();
    }, function (e) {
      if (!PG || PG.trial !== T) return;
      T.busy = false;
      var msg = e && e.message || '';
      T.msgs.push({ r: 'err', t: /模型|設定|API|key|金鑰/i.test(msg) ? '試聊要先在「AI 設定」接好模型：' + clip(msg, 60) : '沒有回應（' + clip(msg || '連線失敗', 40) + '）' });
      // 沒成功的那句不算
      var tt = ls(K.trial, {}); if (tt.n && tt.n[c.id]) { tt.n[c.id]--; lsSet(K.trial, tt); }
      paintPage();
    });
  }

  // ---------- 社群角色：認識、喜歡、檢舉（交給 library-community.js） ----------
  var cmStarted = false;
  function cmStart() {
    var CMx = H.CM(); if (!CMx || cmStarted) return CMx;
    cmStarted = true;
    try { CMx.enter(true); } catch (e) { /* 略過 */ }
    // 已經認識的社群角色（存在這台）：讀好之後標「已認識」
    var tries = 0, iv = setInterval(function () {
      var st = CMx.state; tries++;
      if (st && st.metLoaded) { clearInterval(iv); markMet(); }
      else if (tries > 40) clearInterval(iv);
    }, 400);
    return CMx;
  }
  function markMet() {
    var st = H.CM() && H.CM().state; if (!st) return;
    var ch = false;
    (S._cm || []).forEach(function (c) { var m = !!st.met[c.rid]; if (c.added !== m) { c.added = m; ch = true; } });
    if (ch) { H.rebuild(); if (!PG) H.render(); else H.paintPage(); }
  }
  H.cmStart = cmStart;
  function cmRow(c) { var st = H.CM().state, r = S.raw[c.id]; if (st.items.indexOf(r) < 0 && !st.items.some(function (x) { return x.id === r.id; })) st.items.push(r); return st.items.filter(function (x) { return x.id === r.id; })[0]; }
  H.cmEnter = function (c, btn) {
    var CMx = cmStart(); if (!CMx) { toast('社群角色沒有載入，重新打開角色搜尋再試'); return; }
    full(c).then(function (nc) {
      if (!currentCard(nc)) return;
      var row = cmRow(nc), st = CMx.state;
      st.cur = row;
      var fake = btn || { disabled: false, lastChild: { textContent: '' }, getAttribute: function () { return null; } };
      if (st.met[row.id]) CMx.click('lc-chat', fake); else CMx.click('lc-add', fake);
    });
  };
  H.report = function (id) {
    var c = S.byId[id]; if (!c || c.src !== 'community') return;
    var CMx = cmStart(); if (!CMx) return;
    full(c).then(function (nc) {
      if (!currentCard(nc)) return;
      CMx.state.cur = cmRow(nc);
      CMx.click('lc-report', { getAttribute: function () { return null; } });
    });
  };
  function cmLike(c, btn) {
    var CMx = cmStart(), lib = CL(); if (!CMx || !lib) return;
    var st = CMx.state;
    if (st.signed === false) { toast('登入餘溫帳號才能按喜歡（我的 → 帳號與安全）'); return; }
    var on = !st.liked[c.rid]; btn.disabled = true;
    lib.like(c.rid, on).then(function (x) {
      st.liked[c.rid] = !!(x && x.liked);
      if (x && typeof x.likes === 'number') { c.likes = x.likes; if (S.raw[c.id]) S.raw[c.id].likes = x.likes; }
      toast(st.liked[c.rid] ? '喜歡了 ' + c.name : '取消喜歡');
      H.paintPage();
    }, function (e) { btn.disabled = false; if (e.code === 'login') st.signed = false; toast(e.code === 'login' ? '登入餘溫帳號才能按喜歡（我的 → 帳號與安全）' : e.message); });
  }

  // ---------- 比較 ----------
  V.compare = function () {
    var cs = S.cmp.map(function (id) { return S.byId[id]; }).filter(Boolean);
    var h = '<section class="hb-hero"><div class="kick">COMPARE</div><h1>角色比較</h1><p>最多四位並排看：個性、數值、世界觀、和你的關係。</p></section>';
    if (!cs.length) return h + H.empty('還沒有選角色', '在角色卡的「⋯」或角色頁按「比較」，最多選四位。', '<button class="hb-btn pri" data-a="tab" data-v="search">去找角色</button>');
    h += '<div class="hb-panel" style="margin-bottom:14px">' + radar(cs.map(function (c, i) { return { dims: c.dims, name: c.name, color: COLORS[i] }; }), 280) + '<div class="hb-legend" style="justify-content:center">' + cs.map(function (c, i) { return '<span><i style="background:' + COLORS[i] + '"></i>' + esc(c.name) + (c.dims ? '' : '（沒有數值）') + '</span>'; }).join('') + '</div>' + RNOTE + '</div>';
    var common = cs.length > 1 ? cs[0].allTags.filter(function (t) { return cs.every(function (c) { return c.allTags.indexOf(t) >= 0; }); }) : [];
    var row = function (name, f) { return '<tr><td>' + esc(name) + '</td>' + cs.map(function (c) { return '<td>' + f(c) + '</td>'; }).join('') + '</tr>'; };
    h += '<div class="hb-cmp"><table><thead><tr><td></td>' + cs.map(function (c) { return '<td><div class="who"><button class="av" data-a="open" data-id="' + esc(c.id) + '">' + img(c) + '</button><b>' + esc(c.name) + '</b><button class="hb-clear" data-a="cmp" data-id="' + esc(c.id) + '">拿掉</button></div></td>'; }).join('') + '</tr></thead><tbody>' +
      row('來源', function (c) { return esc({ official: '官方', fan: '二創', community: '社群', mine: '我的角色' }[c.src]) + '・' + esc(c.creator.name); }) +
      row('年齡・性別', function (c) { return esc([c.age, c.gender].filter(Boolean).join('・') || '—'); }) +
      row('職業', function (c) { return esc(c.occupation || '—'); }) +
      row('MBTI', function (c) { return c.mbti ? esc(c.mbti) + (c.mbtiOwn ? '' : ' <small style="color:var(--dim)">推測</small>') : '—'; }) +
      row('性格', function (c) { return c.allTags.map(function (t) { return '<span class="' + (common.indexOf(t) >= 0 ? 'same' : '') + '">' + esc(t) + '</span>'; }).join('、') || '—'; }) +
      row('世界觀', function (c) { return esc(c.worlds.map(function (k) { return (D.WORLD_BY[k] || {}).zh; }).join('、') || '—'); }) +
      row('關係', function (c) { return esc(c.rels.map(function (k) { return (D.REL_BY[k] || {}).zh; }).join('、') || '—'); }) +
      row('主動程度', function (c) { return esc(H.E.traitLabel('active', c.traits.active)); }) +
      row('愛意表達', function (c) { return esc(H.E.traitLabel('love', c.traits.love)); }) +
      row('關心方式', function (c) { return esc(H.E.traitLabel('care', c.traits.care)); }) +
      row('聊天風格', function (c) { return esc(c.styles.map(function (k) { return lab(D.STYLES, k); }).join('、') || '—'); }) +
      row('人設完整度', function (c) { return c.complete + '%'; }) +
      row('熱度', function (c) { return c.src === 'community' ? H.fmtN(c.adds) + ' 人認識・' + (c.likes || 0) + ' 喜歡' : c.added ? '你已認識' : '—'; }) +
      row('', function (c) { return '<button class="hb-btn pri" data-a="enter" data-id="' + esc(c.id) + '">' + (c.added ? '去聊天' : '認識 TA') + '</button>'; }) +
      '</tbody></table></div>' + (common.length ? '<p class="hb-note">綠色是大家都有的標籤：' + esc(common.join('、')) + '</p>' : '');
    return h;
  };

  // ---------- 收藏 ----------
  var STAT = ['想認識', '正在聊', '聊過', '長期陪伴', '先暫停'];
  function favItems(folder) {
    if (folder === 'recent') {
      var met = S.list.filter(function (c) { return c.added; });
      var ord = H.VIEWS.r;
      return met.sort(function (a, b) { var x = ord.indexOf(a.id), y = ord.indexOf(b.id); return (x < 0 ? 999 : x) - (y < 0 ? 999 : y); }).map(function (c) { return { c: c, it: H.FAV.items[c.id] || { f: [], st: '', note: '', pt: [], at: 0 } }; });
    }
    return Object.keys(H.FAV.items).filter(function (id) { var it = H.FAV.items[id]; return it.f && it.f.indexOf(folder) >= 0; }).map(function (id) { return { c: S.byId[id], it: H.FAV.items[id], id: id }; });
  }
  V.fav = function () {
    var fs = H.folders(), cur = S.favFolder;
    if (!fs.some(function (f) { return f.k === cur; })) cur = S.favFolder = 'fav';
    var h = '<section class="hb-hero"><div class="kick">COLLECTION</div><h1>收藏</h1><p>分資料夾、寫備註、加只有你看得到的標籤。只存在這台裝置。</p></section>';
    h += '<div class="hb-folders" role="tablist">' + fs.map(function (f) { var n = favItems(f.k).length; return '<button role="tab" aria-selected="' + (cur === f.k) + '" class="hb-folder' + (cur === f.k ? ' on' : '') + '" data-a="folder" data-v="' + f.k + '"><b>' + esc(f.zh) + '</b><small>' + n + ' 位' + (f.k === 'recent' ? '・自動' : '') + '</small></button>'; }).join('') + '<button class="hb-folder add" data-a="folder-new" aria-label="新增資料夾">' + ic('plus') + '</button></div>';
    var items = favItems(cur);
    var SO = [['at', '加入時間'], ['name', '名字'], ['st', '狀態'], ['complete', '完整度']];
    h += '<div class="hb-bar"><span class="n"><b>' + items.length + '</b> 位</span><span class="sp"></span><label class="hb-sel"><select data-a="fav-sort" aria-label="排序">' + SO.map(function (s) { return '<option value="' + s[0] + '"' + (S.favSort === s[0] ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('') + '</select>' + ic('down') + '</label>' +
      '<button class="hb-fbtn" data-a="fav-export">' + ic('dl') + '匯出</button></div>';
    var curF = fs.filter(function (f) { return f.k === cur; })[0];
    if (curF && !curF.sys) h += '<div style="display:flex;gap:8px;margin:-4px 0 10px"><button class="hb-clear" data-a="folder-ren" data-v="' + cur + '">' + ic('edit') + ' 改名</button><button class="hb-clear" data-a="folder-del" data-v="' + cur + '" style="color:var(--err)">' + ic('trash') + ' 刪除資料夾</button></div>';
    if (H.loading()) return h + H.loader('讀取中…');
    if (!items.length) return h + H.empty(cur === 'recent' ? '還沒有認識任何角色' : '這個資料夾是空的', cur === 'recent' ? '認識的角色會自動出現在這裡。' : '在角色卡按 ☆ 收藏，或在「⋯」選「收藏到…」放進這個資料夾。', '<button class="hb-btn pri" data-a="tab" data-v="search">去找角色</button>');
    var key = { at: function (x) { return -(x.it.at || 0); }, name: function (x) { return x.c ? x.c.name : '~'; }, st: function (x) { var i = STAT.indexOf(x.it.st); return i < 0 ? 99 : i; }, complete: function (x) { return x.c ? -x.c.complete : 0; } }[S.favSort] || function () { return 0; };
    items.sort(function (a, b) { var x = key(a), y = key(b); return x < y ? -1 : x > y ? 1 : 0; });
    h += items.map(function (x, i) {
      var c = x.c, it = x.it;
      if (!c) return '<div class="hb-fitem" style="--n:' + i + '"><span class="av"></span><div class="tx"><b>已經不在了</b><p class="nt">這位角色已經被刪除或下架。</p></div><div class="acts"><button class="hb-btn" data-a="fav-rm" data-id="' + esc(x.id) + '">移除</button></div></div>';
      return '<div class="hb-fitem"><button class="av" data-a="open" data-id="' + esc(c.id) + '">' + img(c) + '</button><div class="tx"><b>' + esc(c.name) + '</b>' + (it.st ? '<span class="st">' + esc(it.st) + '</span>' : '') + '<p class="nt">' + esc(it.note || c.tagline || '') + '</p>' + ((it.pt || []).length ? '<div class="pt">' + it.pt.map(function (t) { return '<span>#' + esc(t) + '</span>'; }).join('') + '</div>' : '') + '</div>' +
        '<div class="acts"><button class="hb-btn pri" data-a="enter" data-id="' + esc(c.id) + '">' + (c.added ? '聊天' : '認識') + '</button><button class="hb-btn" data-a="fav-edit" data-id="' + esc(c.id) + '">編輯</button></div></div>';
    }).join('');
    return h;
  };
  H.favEdit = function (id) {
    var c = S.byId[id]; if (!c) return;
    var it = H.FAV.items[id] || { f: [], st: '', note: '', pt: [] };
    var fs = H.folders().filter(function (f) { return f.k !== 'recent'; });
    H.modal('收藏 ' + c.name,
      '<div class="hb-fsub">放進哪些資料夾</div><div class="hb-tags" id="hbff">' + fs.map(function (f) { var on = it.f.indexOf(f.k) >= 0; return '<button class="hb-tag' + (on ? ' on' : '') + '" data-a="ff-toggle" data-v="' + f.k + '" aria-pressed="' + on + '">' + esc(f.zh) + '</button>'; }).join('') + '</div>' +
      '<div class="hb-fsub">狀態</div><div class="hb-tags" id="hbfst">' + [''].concat(STAT).map(function (s) { return '<button class="hb-tag' + (it.st === s ? ' on' : '') + '" data-a="fst" data-v="' + esc(s) + '">' + (s || '不設') + '</button>'; }).join('') + '</div>' +
      '<label class="hb-field"><span>備註（只有你看得到）</span><textarea class="hb-input" id="hbfnote" maxlength="200" placeholder="例如：適合下雨天聊、想看 TA 的古風線">' + esc(it.note || '') + '</textarea></label>' +
      '<label class="hb-field"><span>私人標籤（用空白分開）</span><input class="hb-input" id="hbfpt" maxlength="60" value="' + esc((it.pt || []).join(' ')) + '" placeholder="例如：睡前 治癒 研究"></label>',
      '<button class="hb-btn" data-a="layer-x">取消</button><button class="hb-btn pri" data-a="fav-save" data-id="' + esc(id) + '">儲存</button>');
  };
  function favExport() {
    var data = { app: '餘溫・角色搜尋', at: new Date().toISOString(), folders: H.folders().filter(function (f) { return f.k !== 'recent'; }).map(function (f) { return { key: f.k, name: f.zh }; }), items: Object.keys(H.FAV.items).map(function (id) { var it = H.FAV.items[id], c = S.byId[id]; return { id: id, name: c ? c.name : '', folders: it.f, status: it.st, note: it.note, tags: it.pt, addedAt: it.at ? new Date(it.at).toISOString() : '' }; }) };
    var txt = JSON.stringify(data, null, 2);
    try {
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = 'warmth-favorites.json'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      toast('匯出了 ' + data.items.length + ' 筆收藏');
    } catch (e) { H.modal('匯出收藏', '<p>複製下面這段存起來：</p><textarea class="hb-input" readonly style="min-height:200px">' + esc(txt) + '</textarea>', '<button class="hb-btn pri" data-a="layer-x">好</button>'); }
  }

  // ---------- AI 找角色（多輪） ----------
  var AI = { rounds: [], cond: null, busy: false };
  var EXAMPLES = ['想找一個溫柔、成熟、有點毒舌的男生，最好是醫生', '古風世界觀，冷淡但其實很在乎人的角色', '會主動找我聊天、分享日常的開朗角色', '理性、話少、適合一起推理的搭檔', '不要太黏人，獨立一點的姊姊', '奇幻世界的非人類角色'];
  function compact(c) { var o = {}; ['must', 'should', 'not'].forEach(function (b) { var x = {}; E.FIELDS.forEach(function (f) { if (c[b][f].length) x[f] = c[b][f]; }); if (Object.keys(x).length) o[b] = x; }); if (Object.keys(c.traits).length) o.traits = c.traits; if (Object.keys(c.dims).length) o.dims = c.dims; if (c.age) o.age = c.age; if (c.terms.length) o.keywords = c.terms; return o; }
  function jsonOf(t) { t = String(t || ''); var a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0 || b <= a) return null; try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { return null; } }
  function describeText(c) { var d = E.describe(c); if (!d.length) return '沒有抓到明確的條件，改用關鍵字找。'; var B = { must: '一定要', should: '最好', not: '不要', range: '', kw: '關鍵字' }; return d.map(function (x) { return (B[x.b] ? B[x.b] + '' : '') + x.t; }).join('、'); }
  function aiParse(text, prev) {
    var local = function (why) { var c = E.parse(text, { adult: S.adult }); var m = prev ? E.merge(prev, c) : c; return { cond: m, exp: describeText(prev ? c : m), src: 'local', why: why || '' }; };
    if (!S.live) return Promise.resolve(local());
    var pr = E.aiPrompt(text, prev ? compact(prev) : null);
    return W.api('/api/ai/design', { body: { system: pr.system, prompt: pr.prompt, maxTokens: 700, timeoutMs: 45000 } }).then(function (r) {
      var j = jsonOf(r && r.text);
      if (!j) return local('模型沒有回傳條件');
      var c = E.fromAI(j, { adult: S.adult });
      if (E.empty(c) && !c.blocked.length) return local('模型沒有抓到條件');
      var m = prev ? E.merge(prev, c) : c;
      return { cond: m, exp: clip(String(j.explain || '') || describeText(prev ? c : m), 120), src: 'ai' };
    }, function (e) { return local(e && e.message); });
  }
  H.aiAsk = function (text, toResults) {
    text = String(text || '').trim(); if (!text) return;
    if (toResults) {
      H.toast('AI 正在理解…');
      aiParse(text, null).then(function (r) { H.search(text, { cond: r.cond, ai: { exp: r.exp, src: r.src } }); AI.rounds = [{ u: text, r: r }]; AI.cond = r.cond; });
      return;
    }
    if (AI.busy) return;
    AI.busy = true; AI.rounds.push({ u: text, r: null }); H.openView('ai');
    var prev = AI.rounds.length > 1 ? AI.cond : null;
    aiParse(text, prev).then(function (r) {
      AI.busy = false; AI.cond = r.cond; AI.rounds[AI.rounds.length - 1].r = r;
      H.logSearch(r.cond, text, E.search(S.list, r.cond).length);
      if (S.view === 'ai') { H.render(); var m = H.mainEl; m.scrollTop = m.scrollHeight; }
    });
  };
  V.ai = function () {
    var h = '<section class="hb-hero"><div class="kick">AI // NATURAL LANGUAGE</div><h1>AI 找角色</h1><p>用一句話說你想找什麼樣的人。我會把它拆成「一定要／最好／不要」，再告訴你每位為什麼被推薦。接著可以繼續說，例如「這些都太冷淡了」。</p></section>';
    if (!AI.rounds.length) h += '<div class="hb-ai-ex">' + EXAMPLES.map(function (t) { return '<button data-a="ai-ex" data-v="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div>';
    h += '<div class="hb-aichat" style="margin-top:14px">';
    AI.rounds.forEach(function (rd, i) {
      h += '<div class="hb-ai-u">' + esc(rd.u) + '</div>';
      if (!rd.r) { h += '<div class="hb-ai-a">' + H.loader('正在理解你想找的人…') + '</div>'; return; }
      var res = E.search(S.list, rd.r.cond), last = i === AI.rounds.length - 1;
      h += '<div class="hb-ai-a"><b>' + (i ? '好，調整成：' : '我理解成：') + '</b>' + esc(rd.r.exp) + '<div class="hb-conds">' + H.condChips(rd.r.cond) + '</div>' +
        (rd.r.cond.blocked && rd.r.cond.blocked.length ? '<p class="hb-warn">「' + esc(rd.r.cond.blocked.join('、')) + '」是戀愛向的，要成年才能搜尋。</p>' : '') +
        '<small style="display:block;color:var(--dim);font-size:11.5px">' + (rd.r.src === 'ai' ? '由你設定的 AI 模型解析' : '本機解析' + (rd.r.why ? '（' + esc(clip(rd.r.why, 40)) + '）' : '')) + '</small>' +
        (res.length ? '<div class="hb-row">' + res.slice(0, 8).map(function (x) { return '<div>' + H.mini(x.c, '') + '<span class="why">' + esc(x.why.slice(0, 3).join('、') || '整體接近') + '</span></div>'; }).join('') + '</div>' + (last ? '<button class="hb-btn" style="margin-top:10px" data-a="ai-all">看全部 ' + res.length + ' 位 ›</button>' : '') : '<p class="hb-note">沒有完全符合的角色。可以說「放寬一點」或拿掉某個條件。</p>') + '</div>';
    });
    h += '</div>';
    h += '<form class="hb-aiform" data-a="ai-form"><textarea id="hbaiq" rows="1" maxlength="300" placeholder="' + (AI.rounds.length ? '繼續調整，例如：想要更主動一點的' : '例如：溫柔但不要太黏人的男生') + '" aria-label="描述你想找的角色"' + (AI.busy ? ' disabled' : '') + '></textarea><button class="hb-btn pri" type="submit" aria-label="送出"' + (AI.busy ? ' disabled' : '') + '>' + ic('send') + '</button></form>';
    if (AI.rounds.length) h += '<div style="text-align:center"><button class="hb-clear" data-a="ai-reset">重新開始</button></div>';
    return h;
  };

  // ---------- 人格雷達 ----------
  var RD = { v: { rational: 50, humor: 50, empathy: 50, clingy: 50, candor: 50 } };
  V.radar = function () {
    var h = '<section class="hb-hero"><div class="kick">PERSONALITY RADAR</div><h1>人格雷達</h1><p>拉出你想要的樣子，找最接近的角色。</p></section>';
    var pool = S.list.filter(function (c) { return c.dims; });
    var me = { dims: RD.v };
    var res = pool.map(function (c) { return { c: c, d: E.dimDist(me, c) }; }).sort(function (a, b) { return a.d - b.d; }).slice(0, 12);
    var top = res[0];
    h += '<div class="hb-panel">' + radar([{ dims: RD.v, name: '你想要的', color: '#A9D8F5' }].concat(top ? [{ dims: top.c.dims, name: top.c.name, color: '#F2B8C6' }] : []), 260) +
      (top ? '<div class="hb-legend" style="justify-content:center"><span><i style="background:#A9D8F5"></i>你想要的</span><span><i style="background:#F2B8C6"></i>最接近：' + esc(top.c.name) + '</span></div>' : '') + RNOTE +
      D.DIMS.map(function (d) { return '<div class="hb-range"><span>' + esc(d.zh) + '</span><input class="hb-slider" type="range" min="0" max="100" step="5" value="' + RD.v[d.k] + '" data-a="rd" data-k="' + d.k + '" aria-label="' + esc(d.zh) + '"><output>' + RD.v[d.k] + '</output></div><p class="hb-note" style="margin:-4px 0 6px 64px">' + esc(d.lo || '') + ' ← → ' + esc(d.zh) + '・' + esc(d.d || '') + '</p>'; }).join('') + '</div>';
    if (!pool.length) return h + H.empty('沒有角色有人格數值', '官方角色都有；自己做的角色可以在角色設定裡調整。');
    h += '<section class="hb-sec"><div class="hb-sech"><h2>最接近的角色</h2><small>平均差距越小越像</small><button class="more" data-a="rd-search">用這個範圍搜尋 ›</button></div><div class="hb-grid" id="hbrdg">' + res.map(function (r, i) { return H.card({ c: r.c, why: ['平均差距 ' + Math.round(r.d)] }, i); }).join('') + '</div></section>';
    return h;
  };

  // ---------- 盲盒（免費，每天一批） ----------
  var BOX = [['mystery', '神秘角色', '完全隨機的一位'], ['persona', '今日人格', '今天的性格關鍵字'], ['world', '世界觀盲盒', '帶你去一個世界'], ['newbie', '新人作品', '社群新作者的角色'], ['hidden', '隱藏角色', '要找到線索才打得開']];
  V.blind = function () {
    var b = E.blind(S.list, Date.now()), st = ls(K.blind, {}), day = E.dayKey();
    if (st.day !== day) { st = { day: day, open: {} }; lsSet(K.blind, st); }
    var h = '<section class="hb-hero"><div class="kick">BLIND BOX</div><h1>角色盲盒</h1><p>每天一批，全部免費，沒有抽卡、沒有付費次數。打開後隨時可以再看。</p></section>';
    if (H.loading()) return h + H.loader('準備盲盒…');
    h += '<div class="hb-boxes">' + BOX.map(function (bx) {
      var k = bx[0], it = b[k], c = it && (it.c || it), open = !!st.open[k];
      var lock = k === 'hidden' && !st.unlock;
      if (!c) return '<div class="hb-box"><div class="in"><div class="fr lock"><span class="q">—</span><b>' + bx[1] + '</b><small>' + (k === 'newbie' ? '社群還沒有新作品' : '今天沒有') + '</small></div></div></div>';
      var hint = k === 'persona' ? '今天的關鍵字：' + esc(c.allTags[0] || '神秘') : k === 'world' ? '目的地：' + esc((D.WORLD_BY[c.worlds[0]] || {}).zh || '未知') : k === 'hidden' ? (lock ? '線索：同時搜尋「' + esc(it.key.join('」和「')) + '」' : '已解鎖') : esc(bx[2]);
      return '<div class="hb-box' + (open ? ' open' : '') + '"><div class="in"><button class="fr' + (lock ? ' lock' : '') + '" data-a="box" data-v="' + k + '"' + (lock ? ' aria-disabled="true"' : '') + ' aria-label="打開' + bx[1] + '"><span class="q">' + (lock ? ic('lock') : '?') + '</span><b>' + bx[1] + '</b><small>' + hint + '</small></button><div class="bk"><span class="k hb-badge ice">' + bx[1] + '</span>' + (open ? H.mini(c) : '') + '</div></div></div>';
    }).join('') + '</div><p class="hb-note">明天會換一批。隱藏角色的線索是兩個性格標籤：在搜尋欄或篩選裡同時選它們就會解鎖。</p>';
    return h;
  };

  // ---------- 關係圖譜 ----------
  function portraitAlign(url) {
    if (url.endsWith('/avatars/aot-reiner.jpg')) return 'xMinYMid';
    var match = /\/avatars\/[^/]+-(left|right)\.(webp|jpg|png)$/.exec(url);
    if (!match) return 'xMidYMid';
    return match[1] === 'left' ? 'xMinYMid' : 'xMaxYMid';
  }
  function relGraph(center) {
    var nodes = [{ c: center, name: center.name, role: '', main: true }], seen = {}; seen[center.name] = 1;
    var raw = S.raw[center.id] || {};
    (raw.circle || center.circle || []).forEach(function (pp) { if (seen[pp.name]) return; seen[pp.name] = 1; nodes.push({ c: S.list.filter(function (x) { return x.name === pp.name && linkedTo(center, x); })[0] || null, name: pp.name, role: pp.role || '' }); });
    S.list.forEach(function (x) { if (seen[x.name] || !linkedTo(center, x)) return; var pp = (x.circle || []).filter(function (q) { return q.name === center.name; })[0]; if (pp) { seen[x.name] = 1; nodes.push({ c: x, name: x.name, role: '→ ' + (pp.role || '認識') }); } });
    var n = nodes.length - 1, W0 = 360, H0 = n > 8 ? 400 : 340, cx = W0 / 2, cy = H0 / 2, R = Math.min(140, 70 + n * 9);
    var g = '';
    nodes.forEach(function (nd, i) { if (!i) return; var a = -Math.PI / 2 + (i - 1) * 2 * Math.PI / n; nd.x = cx + Math.cos(a) * R; nd.y = cy + Math.sin(a) * R * (H0 / W0 * 0.95); g += '<line class="ed' + (nd.c ? ' hl' : '') + '" x1="' + cx + '" y1="' + cy + '" x2="' + nd.x + '" y2="' + nd.y + '"/>'; var mx = (cx + nd.x) / 2, my = (cy + nd.y) / 2; if (nd.role) g += '<text class="el" x="' + mx + '" y="' + (my - 3) + '">' + esc(clip(nd.role, 8)) + '</text>'; });
    nodes[0].x = cx; nodes[0].y = cy;
    nodes.forEach(function (nd, i) {
      var r = nd.main ? 30 : 22, s = nd.c ? H.srcOf(nd.c) : {};
      g += '<g class="nd' + (nd.main ? ' c' : '') + (nd.c ? '' : ' out') + '"' + (nd.c ? ' data-a="gnode" data-id="' + esc(nd.c.id) + '" role="button" tabindex="0" aria-label="' + esc(nd.name) + '"' : '') + '><clipPath id="gcp' + i + '"><circle cx="' + nd.x + '" cy="' + nd.y + '" r="' + r + '"/></clipPath><circle class="r" cx="' + nd.x + '" cy="' + nd.y + '" r="' + r + '"/>' +
        (s.u ? '<image href="' + esc(s.u) + '" x="' + (nd.x - r) + '" y="' + (nd.y - r) + '" width="' + (2 * r) + '" height="' + (2 * r) + '" clip-path="url(#gcp' + i + ')" preserveAspectRatio="' + portraitAlign(s.u) + ' slice"/>' : '<text x="' + nd.x + '" y="' + (nd.y + 5) + '" style="font-size:16px">' + H.mono(nd.name) + '</text>') +
        '<text x="' + nd.x + '" y="' + (nd.y + r + 15) + '">' + esc(clip(nd.name, 6)) + '</text></g>';
    });
    return { svg: '<svg viewBox="0 0 ' + W0 + ' ' + (H0 + 10) + '" role="img" aria-label="' + esc(center.name) + ' 的關係圖">' + g + '</svg>', n: n, nodes: nodes };
  }
  V.graph = function () {
    var opt = S.viewOpt || {}, withC = S.list.filter(function (c) { return (c.circle || []).length || S.list.some(function (x) { return linkedTo(c,x) && (x.circle || []).some(function (q) { return q.name === c.name; }); }); });
    var center = S.byId[opt.id] || withC[0];
    var h = '<section class="hb-hero"><div class="kick">RELATION MAP</div><h1>關係圖譜</h1><p>角色身邊的人：實線是也在角色搜尋裡的人，虛線是只出現在設定裡的人。點頭像換中心。</p></section>';
    if (H.loading()) return h + H.loader('畫圖譜…');
    if (!center) return h + H.empty('還沒有角色寫了身邊的人', '官方角色的檔案裡有「身邊的人」，讀進來之後就能畫。');
    var gr = relGraph(center);
    h += '<div class="hb-graph">' + gr.svg + '</div>';
    h += '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="hb-btn pri" data-a="open" data-id="' + esc(center.id) + '">看 ' + esc(center.name) + ' 的資料</button></div>';
    if (!gr.n) h += '<p class="hb-note">' + esc(center.name) + ' 還沒有寫身邊的人。</p>';
    h += '<section class="hb-sec"><div class="hb-sech"><h2>換一個中心</h2><small>' + withC.length + ' 位有關係資料</small></div><div class="hb-row">' + withC.map(function (c) { return '<button class="hb-mini" data-a="gnode" data-id="' + esc(c.id) + '"><span class="hb-cover">' + img(c) + '</span><span class="t"><b>' + esc(c.name) + '</b><small>' + ((c.circle || []).length) + ' 位身邊的人</small></span></button>'; }).join('') + '</div></section>';
    return h;
  };

  // ---------- 角色組合 ----------
  var CB = [['world', '同世界觀'], ['contrast', '對立性格'], ['series', '同作品'], ['creator', '同作者'], ['party', 'TRPG 小隊'], ['group', '群聊組合']];
  V.combo = function () {
    var k = (S.viewOpt && S.viewOpt.k) || S.comboK || 'world'; S.comboK = k;
    var h = '<section class="hb-hero"><div class="kick">COMBINATIONS</div><h1>角色組合</h1><p>一次找一組：同一個世界的人、個性剛好相反的兩位、一支冒險小隊。</p></section>';
    h += '<div class="hb-rtabs">' + CB.map(function (x) { return '<button class="hb-tag' + (k === x[0] ? ' on' : '') + '" data-a="combo-k" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
    if (H.loading()) return h + H.loader('配對中…');
    var L = E.combos(S.list, k, { now: Date.now() });
    if (!L.length) return h + H.empty('這一類還沒有組合', k === 'group' ? '認識兩位以上同一個世界的角色，就會出現在這裡。' : '角色多一點之後就會有。');
    h += '<div style="margin-top:8px">' + L.slice(0, 12).map(function (cb) {
      return '<div class="hb-combo"><div class="avs">' + cb.cs.slice(0, 8).map(function (c) { return '<button data-a="open" data-id="' + esc(c.id) + '"><span class="ph">' + img(c) + '</span>' + esc(clip(c.name, 5)) + '</button>'; }).join('') + '</div><p>' + esc(cb.note) + (cb.cs.length > 8 ? '・還有 ' + (cb.cs.length - 8) + ' 位' : '') + '</p>' +
        '<div style="display:flex;gap:8px;margin-top:8px"><button class="hb-btn" data-a="combo-cmp" data-v="' + esc(cb.cs.slice(0, 4).map(function (c) { return c.id; }).join('|')) + '">' + ic('cmp') + '比較這組</button>' + (k === 'party' ? '<button class="hb-btn" data-a="combo-k" data-v="party">' + ic('refresh') + '明天換一隊</button>' : '') + '</div></div>';
    }).join('') + '</div>' + (k === 'party' ? '<p class="hb-note">小隊依每位角色最突出的人格數值分工（軍師、氣氛擔當、治療與照顧、羈絆擔當、前鋒），每天換一組。</p>' : '');
    return h;
  };

  // ---------- 熱搜榜 ----------
  var RK = [['today', '今日熱搜'], ['week', '本週熱搜'], ['tags', '人格熱搜'], ['rels', '關係熱搜'], ['worlds', '世界觀熱搜'], ['fresh', '新角色'], ['rising', '上升趨勢']];
  V.rank = function () {
    var k = S.rankTab, B = E.boards(ls(K.log, []), S.list, Date.now()), L = B[k] || [];
    var h = '<section class="hb-hero"><div class="kick">TRENDING</div><h1>熱搜榜</h1><p>' + (k === 'fresh' ? '社群新上架的角色，依真實的認識人數排。' : '依這台裝置的搜尋紀錄排（餘溫不收集大家的搜尋內容）。') + '</p></section>';
    h += '<div class="hb-rtabs">' + RK.map(function (x) { return '<button class="hb-tag' + (k === x[0] ? ' on' : '') + '" data-a="rank-k" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
    if (!L.length) return h + H.empty(k === 'fresh' ? '社群還沒有新角色' : '還沒有搜尋紀錄', k === 'fresh' ? (S.st.cm === 'not_ready' ? '社群角色庫還沒開通。' : '有新的角色上架就會出現在這裡。') : '搜幾次之後，這裡會排出最常找的' + (k === 'tags' ? '性格' : k === 'rels' ? '關係' : k === 'worlds' ? '世界觀' : '關鍵字') + '。', '<button class="hb-btn pri" data-a="tab" data-v="search">去搜尋</button>');
    h += '<div class="hb-panel"><ol class="hb-rank">' + L.map(function (x) { return '<li><button data-a="' + (k === 'fresh' ? 'open' : 'rank-go') + '" data-v="' + esc(x[0]) + '"' + (k === 'fresh' ? ' data-id="' + esc(x[2]) + '"' : '') + '>' + esc(x[0]) + '<small>' + (k === 'fresh' ? x[1] + ' 人認識' : k === 'rising' ? '↑ ' + x[1] : x[1] + ' 次') + '</small></button></li>'; }).join('') + '</ol></div>';
    return h;
  };

  // ---------- 分類探索 ----------
  V.tax = function () {
    var grp = function (t, f, L, lock) { return '<details open><summary>' + esc(t) + '<small>' + L.length + '</small>' + ic('down') + '</summary><div class="hb-tags">' + L.map(function (x) { var k = x.k || x[0], z = x.zh || x[1]; var lk = lock && lock(x); return '<button class="hb-tag" data-a="qcond" data-f="' + f + '" data-v="' + esc(k) + '"' + (lk ? ' disabled' : '') + '>' + (lk ? ic('lock', 'lk') : '') + esc(z) + '</button>'; }).join('') + '</div></details>'; };
    return '<section class="hb-hero"><div class="kick">TAXONOMY</div><h1>分類探索</h1><p>十二大類性格，加上世界觀、關係、故事與聊天風格。點一個就開始搜。</p></section>' +
      '<section class="hb-sec"><div class="hb-sech"><h2>性格</h2></div>' + H.taxHtml(false) + '</section>' +
      '<section class="hb-sec"><div class="hb-tax">' + grp('世界觀', 'worlds', D.WORLDS) + grp('與你的關係', 'rels', D.RELS, function (r) { return r.romance && !S.adult; }) + grp('故事類型', 'stories', D.STORIES, function (s) { return s.k === 'romance' && !S.adult; }) + grp('聊天風格', 'styles', D.STYLES) + grp('種族', 'species', D.SPECIES) + grp('職業與身分', 'jobs', D.JOBS) + '</div></section>';
  };

  // ---------- 創作者頁 ----------
  V.creator = function () {
    var id = (S.viewOpt || {}).id, cs = S.list.filter(function (c) { return c.creator && c.creator.id === id; });
    var cr = cs[0] ? cs[0].creator : { name: '創作者', kind: '' };
    var adds = cs.reduce(function (s, c) { return s + (c.adds || 0); }, 0), likes = cs.reduce(function (s, c) { return s + (c.likes || 0); }, 0);
    var h = '<section class="hb-hero"><div class="kick">CREATOR</div><h1>' + esc(cr.name) + (cr.verified ? ' ' + ic('verified', 'vf') : '') + '</h1><p>' + (cr.kind === 'official' ? '餘溫官方製作、認證的角色。' : cr.kind === 'fan' ? '二創：根據既有作品做的同人角色，不是原作官方內容。' : cr.kind === 'me' ? '你自己做的角色，只存在你這台裝置。' : '社群作者。上傳的角色都經過營運審核。') + '</p></section>';
    h += '<div class="hb-stats" style="margin:0 0 14px"><div><b>' + cs.length + '</b><small>位角色</small></div>' + (cr.kind === 'community' ? '<div><b>' + H.fmtN(adds) + '</b><small>人認識</small></div><div><b>' + H.fmtN(likes) + '</b><small>喜歡</small></div>' : '') + '<div><b>' + (cs.length ? Math.round(cs.reduce(function (s, c) { return s + c.complete; }, 0) / cs.length) : 0) + '%</b><small>平均完整度</small></div></div>';
    if (cr.kind === 'me') h += '<button class="hb-btn pri" data-a="view" data-v="studio" style="margin-bottom:12px">' + ic('up') + '到創作者中心</button>';
    if (!cs.length) return h + H.empty('沒有角色', '這位創作者目前沒有公開的角色。');
    cs.sort(function (a, b) { return (b.adds || 0) - (a.adds || 0) || b.complete - a.complete; });
    return h + '<div class="hb-grid">' + cs.map(function (c, i) { return H.card(c, i); }).join('') + '</div>';
  };

  // ---------- 創作者中心（自己的角色、品質檢查、上傳到社群、我的上傳） ----------
  H.openStudio = function (want) {
    var CMx = cmStart();
    STACK = []; PG = { studio: true };
    H.LBS.cat = 'community';
    if (CMx && want) { try { CMx.enter(false, want); } catch (e) { /* 略過 */ } }
    H.pageEl.innerHTML = '<div class="hb-page" role="dialog" aria-modal="true" aria-label="創作者中心">' + pageHead('創作者中心') + '<div class="hb-pscroll lb-view" id="lbview" style="position:relative;inset:auto;padding-top:64px"></div></div>';
    var hd = document.getElementById('hbphead'); if (hd) hd.classList.add('solid');
    H.studioRender();
  };
  H.studioRender = function () {
    var v = document.getElementById('lbview'); if (!v || !PG || !PG.studio) return;
    var CMx = H.CM(), hd = document.querySelector('#hbphead .t');
    if (CMx && CMx.sub()) { if (hd) hd.textContent = CMx.title(); v.innerHTML = '<div class="hb-studio-cm">' + CMx.html() + '</div>'; H.paintUp(); return; }
    if (hd) hd.textContent = '創作者中心';
    var mine = S.list.filter(function (c) { return c.src === 'mine'; });
    var st = CMx && CMx.state, ups = st && st.mine;
    var h = '<div class="hb-dpane"><section class="hb-hero"><div class="kick">CREATOR STUDIO</div><h1>創作者中心</h1><p>把你做的角色分享到社群：送出前先看品質檢查，送出後由營運審核，通過才會出現在大家的搜尋裡。審核中與私人的角色，不會出現在公開搜尋。</p></section>' +
      '<div class="hb-tiles">' + '<button class="hb-tile" data-a="lc-up"><span class="ic">' + ic('up') + '</span><span><b>上傳我的角色</b><small>選角色 → 看公開內容 → 送審</small></span></button>' +
      '<button class="hb-tile" data-a="lc-mine"><span class="ic m">' + ic('list') + '</span><span><b>我的上傳</b><small>' + (ups ? ups.length + ' 筆・審核中 ' + ups.filter(function (r) { return r.status === 'pending'; }).length : '審核中、已上架、未通過') + '</small></span></button>' +
      '<button class="hb-tile" data-a="create"><span class="ic m">' + ic('plus') + '</span><span><b>做一位新角色</b><small>快速建立或詳細設定</small></span></button></div>';
    h += '<section class="hb-sec"><div class="hb-sech"><h2>我的角色</h2><small>' + mine.length + ' 位・品質檢查</small></div>';
    if (S.st.mine === 'loading') h += H.loader('讀取你的角色…');
    else if (!mine.length) h += H.empty('你還沒有自己做的角色', '做一位之後，這裡會幫你檢查人設寫得夠不夠完整。', '<button class="hb-btn pri" data-a="create">' + ic('plus') + '做一位</button>');
    else h += mine.map(function (c) {
      var q = D.quality(c);
      return '<div class="hb-fitem" style="flex-wrap:wrap"><button class="av" data-a="open" data-id="' + esc(c.id) + '">' + img(c) + '</button><div class="tx"><b>' + esc(c.name) + '</b><div class="hb-meter"><i style="width:' + c.complete + '%"></i></div><small style="color:var(--dim);font-size:11.5px">人設完整度 ' + c.complete + '%</small>' +
        (q.length ? '<ul class="hb-qual">' + q.slice(0, 5).map(function (x) { return '<li class="' + x[0] + '">' + esc(x[1]) + '</li>'; }).join('') + '</ul>' : '<p class="hb-note" style="color:var(--ok)">' + ic('check') + '檢查都過了</p>') + '</div>' +
        '<div class="acts"><button class="hb-btn" data-a="cset" data-id="' + esc(c.rid) + '">角色設定</button><button class="hb-btn" data-a="enter" data-id="' + esc(c.id) + '">聊天</button></div></div>';
    }).join('');
    h += '<p class="hb-note">' + ic('shield') + '公開角色庫是全年齡的：未滿 18 歲的角色不能設定戀愛關係，也不能有性暗示的內容；上傳時會再檢查一次。</p></section></div>';
    v.innerHTML = h; H.paintUp();
  };

  // ---------- 通知 ----------
  H.notices = function () {
    var seen = ls(K.seen, { at: 0, v: {} }), out = [];
    var fresh = (S._cm || []).filter(function (c) { return Date.parse(c.updated) > (seen.at || 0); });
    if (fresh.length && seen.at) out.push({ t: '社群上架了 ' + fresh.length + ' 位新角色', s: fresh.slice(0, 3).map(function (c) { return c.name; }).join('、'), fresh: true, a: 'notice-new' });
    Object.keys(H.FAV.items).forEach(function (id) { var c = S.byId[id], it = H.FAV.items[id]; if (c && c.src === 'community' && it.v && c.version > it.v) out.push({ t: '你收藏的 ' + c.name + ' 更新了設定', s: '第 ' + c.version + ' 版', fresh: true, id: id }); });
    ls(K.saved, []).forEach(function (sv) { var n = E.search(S.list, sv.cond).length; if (sv.n && n > sv.n) out.push({ t: '「' + sv.name + '」多了 ' + (n - sv.n) + ' 位符合的角色', s: '我的理想角色', fresh: true, a: 'saved-run', v: sv.id }); });
    var CMx = H.CM(), ups = CMx && CMx.state && CMx.state.mine;
    if (ups && ups.length) { var bad = ups.filter(function (r) { return r.status === 'rejected'; }).length, pend = ups.filter(function (r) { return r.status === 'pending'; }).length; if (bad || pend) out.push({ t: '我的上傳：' + [pend ? pend + ' 筆審核中' : '', bad ? bad + ' 筆未通過' : ''].filter(Boolean).join('、'), s: '到創作者中心看看', fresh: !!bad, a: 'view', v: 'studio' }); }
    return out;
  };
  V.notice = function () {
    var L = H.notices();
    var h = '<section class="hb-hero"><div class="kick">NOTIFICATIONS</div><h1>通知</h1><p>新角色、你收藏的角色更新、理想角色有新的符合、上傳的審核結果。</p></section>';
    // 看過就算讀了
    var seen = ls(K.seen, { at: 0, v: {} }); setTimeout(function () { seen.at = Date.now(); lsSet(K.seen, seen); var sv = ls(K.saved, []); sv.forEach(function (x) { x.n = E.search(S.list, x.cond).length; }); lsSet(K.saved, sv); Object.keys(H.FAV.items).forEach(function (id) { var c = S.byId[id]; if (c && c.src === 'community') H.FAV.items[id].v = c.version; }); H.saveFavFolders(); }, 800);
    if (!L.length) return h + H.empty('沒有新通知', '有新角色上架、收藏的角色更新，或理想角色有新的符合時，會在這裡告訴你。');
    return h + '<div class="hb-list">' + L.map(function (n) { return '<button class="hb-li" data-a="' + (n.a || (n.id ? 'open' : 'noop')) + '" data-v="' + esc(n.v || '') + '" data-id="' + esc(n.id || '') + '">' + ic('bell') + '<span class="tx">' + esc(n.t) + '<small>' + esc(n.s || '') + '</small></span>' + ic('right', 'go') + '</button>'; }).join('') + '</div>';
  };

  // ---------- 個人中心 ----------
  V.me = function () {
    var log = ls(K.log, []), saved = ls(K.saved, []), hist = ls(K.hist, []);
    var top = function (f) { var m = {}; log.forEach(function (e) { (e[f] || []).forEach(function (k) { m[k] = (m[k] || 0) + 1; }); }); return Object.keys(m).map(function (k) { return [k, m[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 6); };
    var h = '<section class="hb-hero"><div class="kick">ME</div><h1>個人中心</h1><p>你的理想角色、搜尋紀錄與設定。都只存在這台裝置。</p></section>';
    h += '<div class="hb-tiles"><button class="hb-tile" data-a="tab" data-v="fav"><span class="ic m">' + ic('folder') + '</span><span><b>收藏</b><small>' + H.favCount() + ' 位</small></span></button><button class="hb-tile" data-a="view" data-v="studio"><span class="ic m">' + ic('up') + '</span><span><b>創作者中心</b><small>我的角色、上傳</small></span></button><button class="hb-tile" data-a="view" data-v="notice"><span class="ic m">' + ic('bell') + '</span><span><b>通知</b><small>新角色、更新</small></span></button><button class="hb-tile" data-a="cat" data-v="mine"><span class="ic m">' + ic('user') + '</span><span><b>我的角色</b><small>' + S.list.filter(function (c) { return c.src === 'mine'; }).length + ' 位</small></span></button></div>';
    h += '<section class="hb-sec"><div class="hb-sech"><h2>我的理想角色</h2><small>存下來的搜尋條件</small></div>';
    h += saved.length ? '<div class="hb-list">' + saved.map(function (sv) { var n = E.search(S.list, sv.cond).length; return '<div class="hb-li"><button class="tx" style="text-align:left" data-a="saved-run" data-v="' + esc(sv.id) + '">' + esc(sv.name) + '<small>' + esc(E.describe(sv.cond).map(function (d) { return d.t; }).join('・')) + '・現在 ' + n + ' 位</small></button><button class="x" data-a="saved-del" data-v="' + esc(sv.id) + '" aria-label="刪除 ' + esc(sv.name) + '">' + ic('trash') + '</button></div>'; }).join('') + '</div>' : '<p class="hb-note">在搜尋結果按「存成我的理想角色」，之後一鍵重搜。</p>';
    h += '</section><section class="hb-sec"><div class="hb-sech"><h2>搜尋紀錄</h2>' + (hist.length ? '<button class="more" data-a="hist-clear2">全部清除</button>' : '') + '</div>';
    h += hist.length ? '<div class="hb-tags">' + hist.map(function (q) { return '<button class="hb-tag" data-a="sug" data-v="' + esc(q) + '">' + esc(q) + '</button>'; }).join('') + '</div>' : '<p class="hb-note">還沒有搜尋紀錄。</p>';
    h += '</section>';
    var tt = top('tags'), tw = top('worlds'), tr = top('rels');
    h += '<section class="hb-sec"><div class="hb-sech"><h2>我的搜尋分析</h2><small>' + log.length + ' 次搜尋・只在這台</small>' + (log.length ? '<button class="more" data-a="log-clear">清除</button>' : '') + '</div>';
    h += log.length ? '<div class="hb-panel">' + [['最常找的性格', tt, function (k) { return k; }], ['最常去的世界', tw, function (k) { return (D.WORLD_BY[k] || {}).zh || k; }], ['最常找的關係', tr, function (k) { return (D.REL_BY[k] || {}).zh || k; }]].map(function (g) { return g[1].length ? '<div class="hb-fsub">' + g[0] + '</div><div class="hb-bars">' + g[1].map(function (x) { var mx = g[1][0][1]; return '<span>' + esc(g[2](x[0])) + '</span><i style="--v:' + Math.round(100 * x[1] / mx) + '%"></i><output>' + x[1] + '</output>'; }).join('') + '</div>' : ''; }).join('') + '</div>' : '<p class="hb-note">搜尋幾次之後，這裡會整理出你最常找的性格、世界與關係。</p>';
    h += '</section><section class="hb-sec"><div class="hb-sech"><h2>設定</h2></div><div class="hb-list">' +
      sw('personal', '個人化推薦', '依你的收藏、看過的角色與搜尋推薦。關掉後首頁只放一般推薦。') +
      sw('spoil', '防劇透', '角色的背景、秘密先模糊，點一下才打開。') +
      '<div class="hb-li"><span class="tx">年齡分級<small>' + (S.gateOk ? (S.adult ? '成年・可以搜尋戀愛向的關係' : '未滿 18 歲或還沒設定年齡・戀愛向的關係不會出現在搜尋裡') : '讀取中…') + '</small></span></div>' +
      '</div></section>';
    return h;
  };
  function sw(k, t, s) { return '<div class="hb-li"><span class="tx">' + esc(t) + '<small>' + esc(s) + '</small></span><button class="hb-sw" role="switch" aria-checked="' + !!prefs[k] + '" data-a="pref" data-v="' + k + '" aria-label="' + esc(t) + '"></button></div>'; }

  // ---------- 點擊、輸入（hub-ui.js 轉過來的） ----------
  H.click = function (a, b, e) {
    var v = b.getAttribute('data-v'), id = b.getAttribute('data-id');
    switch (a) {
      case 'page-x': H.pageClose(); break;
      case 'graph-of': H.layerClose(); H.pageClose(true); H.openView('graph', { id: id }); break;
      case 'dtab': {
        PG.tab = v;
        paintPage();
        var sc = document.getElementById('hbpscroll');
        if (!sc) break;
        var tb = sc.querySelector('.hb-dtabs');
        var panel = sc.querySelector('[role="tabpanel"]');
        // 固定分頁列會跟著捲動，依正文起點和兩層頁首高度定位。
        sc.scrollTop += panel.getBoundingClientRect().top - document.getElementById('hbphead').getBoundingClientRect().bottom - tb.offsetHeight;
        var selected = tb.querySelector('[aria-selected="true"]');
        if (selected) {
          selected.focus({ preventScroll: true });
          if (selected.offsetLeft < tb.scrollLeft || selected.offsetLeft + selected.offsetWidth > tb.scrollLeft + tb.clientWidth) tb.scrollLeft = selected.offsetLeft;
        }
        break;
      }
      case 'fav-pg': { var on = H.favToggle(PG.id); toast(on ? '收藏了' : '取消收藏', on ? { n: '放到資料夾', go: function () { H.favEdit(PG.id); } } : null); paintPage(); break; }
      case 'pg-menu': { var c = S.byId[PG.id]; var it = [{ a: 'fav-to', id: c.id, ic: 'folder', t: '收藏到…' }, { a: 'cmp', id: c.id, ic: 'cmp', t: S.cmp.indexOf(c.id) >= 0 ? '從比較拿掉' : '加入比較' }, { a: 'creator', id: c.id, ic: 'user', t: '查看創作者' }, { a: 'graph-of', id: c.id, ic: 'graph', t: '關係圖譜' }]; if (c.src === 'community') it.push({ a: 'report', id: c.id, ic: 'flag', t: '舉報', danger: true }); H.menu(b, it); break; }
      case 'spoil': PG.open = PG.open || {}; PG.open[v] = 1; paintPage(); break;
      case 'trial-start': trialStart(S.byId[PG.id]); break;
      case 'cset': H.openCharSet(id); break;
      case 'life': try { sessionStorage.setItem('warmth.life.char', id); } catch (e) { /* 略過 */ } if (W && W.go) W.go('LifeFile.html'); break;
      case 'cm-like': cmLike(S.byId[id], b); break;
      case 'qcond': { var f = b.getAttribute('data-f'); var cc = E.blank(); cc.should[f] = [v]; H.pageClose(); H.search('', { cond: cc, noHist: true }); break; }
      case 'folder': S.favFolder = v; H.render(); break;
      case 'folder-new': H.modal('新增資料夾', '<label class="hb-field"><span>名字</span><input class="hb-input" id="hbfn" maxlength="12" placeholder="例如：雨天適合聊的" autofocus></label>', '<button class="hb-btn" data-a="layer-x">取消</button><button class="hb-btn pri" data-a="folder-new-go">新增</button>'); break;
      case 'folder-new-go': { var nm = (document.getElementById('hbfn') || {}).value; nm = String(nm || '').trim(); if (!nm) { toast('取個名字'); break; } var k = 'u_' + H.uid(); H.FAV.folders = (H.FAV.folders || []).concat([{ k: k, zh: clip(nm, 12) }]); H.saveFavFolders(); S.favFolder = k; H.layerClose(); H.render(); break; }
      case 'folder-ren': H.modal('改資料夾名字', '<label class="hb-field"><span>名字</span><input class="hb-input" id="hbfn" maxlength="12" value="' + esc((H.FAV.folders.filter(function (f) { return f.k === v; })[0] || {}).zh || '') + '" autofocus></label>', '<button class="hb-btn" data-a="layer-x">取消</button><button class="hb-btn pri" data-a="folder-ren-go" data-v="' + esc(v) + '">儲存</button>'); break;
      case 'folder-ren-go': { var n2 = String((document.getElementById('hbfn') || {}).value || '').trim(); if (n2) H.FAV.folders.forEach(function (f) { if (f.k === v) f.zh = clip(n2, 12); }); H.saveFavFolders(); H.layerClose(); H.render(); break; }
      case 'folder-del': H.modal('刪除資料夾？', '<p>裡面的角色不會被取消收藏，只是不在這個資料夾了。</p>', '<button class="hb-btn" data-a="layer-x">先不要</button><button class="hb-btn danger" data-a="folder-del-go" data-v="' + esc(v) + '">刪除</button>'); break;
      case 'folder-del-go': H.FAV.folders = H.FAV.folders.filter(function (f) { return f.k !== v; }); Object.keys(H.FAV.items).forEach(function (i) { var x = H.FAV.items[i]; x.f = x.f.filter(function (k) { return k !== v; }); }); H.saveFavFolders(); S.favFolder = 'fav'; H.layerClose(); H.render(); break;
      case 'fav-edit': H.favEdit(id); break;
      case 'fav-rm': H.favSet(id, { f: [], note: '', pt: [], st: '' }); H.render(); break;
      case 'ff-toggle': { var on2 = !b.classList.contains('on'); b.classList.toggle('on', on2); b.setAttribute('aria-pressed', String(on2)); break; }
      case 'fst': Array.prototype.forEach.call(document.querySelectorAll('#hbfst .hb-tag'), function (x) { x.classList.toggle('on', x === b); }); break;
      case 'fav-save': {
        var fs = Array.prototype.map.call(document.querySelectorAll('#hbff .hb-tag.on'), function (x) { return x.getAttribute('data-v'); });
        var stv = (document.querySelector('#hbfst .hb-tag.on') || { getAttribute: function () { return ''; } }).getAttribute('data-v') || '';
        var cc2 = S.byId[id];
        H.favSet(id, { f: fs, st: stv, note: String((document.getElementById('hbfnote') || {}).value || '').trim().slice(0, 200), pt: D.uniq(String((document.getElementById('hbfpt') || {}).value || '').split(/[\s,，、#]+/)).slice(0, 8), at: (H.FAV.items[id] && H.FAV.items[id].at) || Date.now(), v: cc2 && cc2.version || 1 });
        H.layerClose(); toast('存好了'); if (PG && !PG.studio) paintPage(); else H.render(); break;
      }
      case 'fav-export': favExport(); break;
      case 'ai-ex': H.aiAsk(v); break;
      case 'ai-all': { var last = AI.rounds[AI.rounds.length - 1]; if (last && last.r) H.search(last.u, { cond: last.r.cond, ai: { exp: last.r.exp, src: last.r.src }, noHist: true, noLog: true }); break; }
      case 'ai-reset': AI.rounds = []; AI.cond = null; H.render(); break;
      case 'rd-search': { var c3 = E.blank(); D.DIMS.forEach(function (d) { c3.dims[d.k] = [Math.max(0, RD.v[d.k] - 15), Math.min(100, RD.v[d.k] + 15)]; }); H.search('', { cond: c3, noHist: true }); break; }
      case 'box': { if (b.getAttribute('aria-disabled') === 'true') { toast('先找到線索：同時搜尋提示裡的兩個性格'); break; } var st = ls(K.blind, {}); st.open = st.open || {}; st.open[v] = 1; lsSet(K.blind, st); H.render(); break; }
      case 'gnode': S.viewOpt = { id: id }; if (S.view !== 'graph') H.openView('graph', { id: id }); else H.render(); break;
      case 'combo-k': S.viewOpt = { k: v }; H.render(); break;
      case 'combo-cmp': S.cmp = v.split('|').slice(0, 4); lsSet(K.cmp, S.cmp); H.openView('compare'); break;
      case 'rank-k': S.rankTab = v; H.render(); break;
      case 'rank-go': { var k2 = S.rankTab; if (k2 === 'rels') { var r = D.RELS.filter(function (x) { return x.zh === v; })[0]; if (r) { var c4 = E.blank(); c4.should.rels = [r.k]; H.search('', { cond: c4 }); break; } } if (k2 === 'worlds') { var w = D.WORLDS.filter(function (x) { return x.zh === v; })[0]; if (w) { var c5 = E.blank(); c5.should.worlds = [w.k]; H.search('', { cond: c5 }); break; } } H.search(v); break; }
      case 'saved-run': { var sv = ls(K.saved, []).filter(function (x) { return x.id === v; })[0]; if (sv) H.search('', { cond: E.clone(sv.cond), noHist: true }); break; }
      case 'saved-del': lsSet(K.saved, ls(K.saved, []).filter(function (x) { return x.id !== v; })); H.render(); break;
      case 'hist-clear2': lsSet(K.hist, []); H.render(); break;
      case 'log-clear': lsSet(K.log, []); H.render(); break;
      case 'pref': prefs[v] = !prefs[v]; H.savePrefs(); H.render(); break;
      case 'notice-new': { var c6 = E.blank(); c6.must.src = ['community']; S.sort = 'new'; H.search('', { cond: c6, noHist: true, noLog: true }); break; }
      case 'noop': break;
    }
  };
  H.change = function (t) {
    var a = t.getAttribute('data-a');
    if (a === 'fav-sort') { S.favSort = t.value; H.render(); }
  };
  var rdT = 0;
  H.input = function (t) {
    var a = t.getAttribute('data-a');
    if (a === 'rd') { RD.v[t.getAttribute('data-k')] = +t.value; var o = t.parentElement.querySelector('output'); if (o) o.textContent = t.value; clearTimeout(rdT); rdT = setTimeout(function () { var m = H.mainEl, st = m.scrollTop, ae = document.activeElement && document.activeElement.getAttribute('data-k'); H.render(); m.scrollTop = st; if (ae) { var x = m.querySelector('[data-a="rd"][data-k="' + ae + '"]'); if (x) x.focus(); } }, 160); }
  };
  H.keydown = function (e) {
    var t = e.target;
    if ((e.key === 'Enter' || e.key === ' ') && t.getAttribute && t.getAttribute('data-a') === 'gnode' && t.tagName !== 'BUTTON') { e.preventDefault(); t.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
    if (t.id === 'hbaiq' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); var v = t.value.trim(); if (v) { t.value = ''; H.aiAsk(v); } }
  };
  document.getElementById('lbroot').addEventListener('submit', function (e) {
    var f = e.target, a = f.getAttribute('data-a'); e.preventDefault();
    if (a === 'trial-form') { var i = document.getElementById('hbtrial'); if (i && i.value.trim() && PG) { var v = i.value; i.value = ''; trialSend(S.byId[PG.id], v); } }
    if (a === 'ai-form') { var q = document.getElementById('hbaiq'); if (q && q.value.trim()) { var x = q.value; q.value = ''; H.aiAsk(x); } }
  });
  H.afterRender = function () {
    if (S.view === 'ai') { var q = document.getElementById('hbaiq'); if (q && !AI.busy && AI.rounds.length) setTimeout(function () { try { q.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 30); }
  };
  H.onLoaded = function () { if (S.st.cm === 'ready' || CL()) cmStart(); };
  if (S.list.length && CL()) cmStart();
})();
