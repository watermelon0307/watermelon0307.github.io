/* 其他聊天室跟著聊天主題（window.YWRoomLook）：群聊（Group.html）與好友聊天（Link.html）共用。
 *
 * 做法：這些聊天室的節點也帶私聊（Main.dc.html）那一套 class 與變數——.cr-room、.cr-top、.cr-list、.cr-row、.xp-bub、g-first／g-last、
 *   data-shape、行內的 --cr-their／--cr-mine——直接吃 os/chat-styles*.css 與 os/chat-styles/ 的樣式，不另外抄一份。
 *   這裡只負責：這個群要不要跟（follow）、一則訊息的節點、使用者自己的氣泡（顏色、造型、每位角色專屬）、換主題時通知重畫。
 *   群聊特有的樣子（名字、身分、公告、投票……）在 os/group-look.css。
 * 誰說了算：這個群自己選過顏色（settings.themeOwn，或以前選過霧藍以外的 theme）→ 這個群自己的顏色；其他一律跟著聊天主題。
 * 氣泡：跟私聊同一套優先順序（os/chat-look.js 的 resolve）：這位自己的 → 工作室專屬 → 給所有聊天的 → 快速美化。
 *   有自己氣泡的那幾則外面多包一層 .cr-room.ob-…（display: contents，不佔位置），樣式檔不用改就能一則一套。
 */
(function () {
  'use strict';
  if (window.YWRoomLook) return;
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  // ---------- 字串（介面五種語言） ----------
  var D = {
    look: ['群聊外觀', '群聊外观', 'グループの見た目', '그룹 화면', 'Group appearance'],
    follow: ['跟著聊天主題', '跟随聊天主题', 'トークテーマに合わせる', '채팅 테마 따라가기', 'Follow chat theme'],
    own: ['這個群自己的顏色', '这个群自己的颜色', 'このグループだけの色', '이 그룹만의 색', 'This group’s own color'],
    now: ['現在是「{n}」，換主題時這個群會一起換', '现在是“{n}”，换主题时这个群会一起换', '今は「{n}」。テーマを変えるとこのグループも変わります', '지금은 “{n}”. 테마를 바꾸면 이 그룹도 함께 바뀌어요', 'Now “{n}”. It changes with your chat theme'],
    keep: ['固定用下面選的顏色，換聊天主題也不會變', '固定用下面选的颜色，换聊天主题也不会变', '下で選んだ色のまま。テーマを変えても変わりません', '아래에서 고른 색으로 고정돼요', 'Keeps the color you pick below'],
    typing: ['{n} 正在輸入', '{n} 正在输入', '{n} が入力中', '{n} 입력 중', '{n} typing'],
    f_all: ['全部', '全部', 'すべて', '전체', 'All'],
    f_unread: ['未讀', '未读', '未読', '안 읽음', 'Unread'],
    f_pinned: ['置頂', '置顶', 'ピン留め', '고정', 'Pinned'],
    f_none: ['這裡還沒有群組', '这里还没有群组', 'まだグループはありません', '아직 그룹이 없어요', 'No groups here yet'],
    edited: ['已編輯', '已编辑', '編集済み', '수정됨', 'Edited']
  };
  var CODES = ['zh-Hant', 'zh-Hans', 'ja', 'ko', 'en'];
  function t(k, n) { var i = CODES.indexOf(window.WCS ? window.WCS.lang() : 'zh-Hant'), r = D[k]; return r[i < 0 ? 0 : i].replace('{n}', n == null ? '' : n); }

  function styleId() { return window.WCS ? window.WCS.get() : 'warmth'; }
  function follow(settings) {
    var s = settings || {};
    if (!window.WCS || s.themeOwn === true) return false;
    return s.themeOwn === false || !s.theme || s.theme === 'mist';
  }

  // ---------- 使用者的氣泡：跟 Main.dc.html 的 lookTheme 同一份（底一律是「霧」，顏色走變數） ----------
  var SHAPE = { soft: [20, 7, ''], pill: [24, 24, ''], tail: [9, 9, 'tail'], cloud: [26, 16, ''], leaf: [20, 4, 'leaf'], outline: [18, 7, 'outline'], glass: [20, 7, 'glass'], candy: [22, 10, 'candy'], note: [6, 6, 'dash'], pixel: [2, 2, 'pixel'], comic: [16, 5, 'comic'] };
  var MINE = { grass: ['#95E06C', '#14240A'], peach: ['linear-gradient(135deg, #FFB7AA, #FF8FA3)', '#3A1218'], lavender: ['linear-gradient(135deg, #CDBFFF, #9D8CFF)', '#1B1240'], sea: ['linear-gradient(135deg, #9AD8FF, #5AA9FF)', '#06213D'], butter: ['#FFE7A3', '#3A2A08'], berry: ['linear-gradient(135deg, #FF7AA8, #C94BFF)', '#FFFFFF'], ink: ['linear-gradient(135deg, #3A4060, #20243A)', '#EAF1FF'], mint: ['linear-gradient(135deg, #A8F0D8, #6FD6B8)', '#06281F'], coral: ['#FF8A6B', '#FFFFFF'] };
  var THEIRS = { white: ['#FFFFFF', '#2A2A33'], frost: ['rgba(255,255,255,.2)', '#FFFFFF'], grey: ['#EDEFF5', '#2A2D38'], night: ['#2A2D3A', '#F2F3F7'], tea: ['#EBD9C6', '#3A2A1A'], lilac: ['#E6DFFF', '#2A2045'], pink: ['#FFE1EA', '#4A1F2C'], sky: ['#DDF0FF', '#0E2A44'], lemon: ['#FFF6C9', '#3A3208'] };
  var FS = { s: [14, 21], m: [15, 23], l: [17, 25] }, PHOTO = { curtain: 1, snow: 1, street: 1, grove: 1, chapel: 1, tide: 1 };
  var safe = function (v) { return typeof v === 'string' && v.length < 400 && !/url\s*\(|image-set|src\s*\(|[<>\\"';{}@]/i.test(v); };
  function mix(h, a) { if (/^var\(/.test(h)) return 'color-mix(in srgb, ' + h + ' ' + Math.round(a * 100) + '%, transparent)'; var n = parseInt(h.slice(1, 7), 16) || 0; return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }
  function light(h) { var n = parseInt(h.slice(1, 7), 16) || 0; return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.62; }
  function tok(v) { if (/^var\(--cr-(mine|their)\)$/.test(v || '')) return v.replace(')', '-c)'); var m = /#[0-9A-Fa-f]{6}|rgba?\([^)]*\)/.exec(v || ''); return m ? m[0] : 'transparent'; }
  function hex(v) { var m = /#[0-9A-Fa-f]{6}/.exec(v || ''); return m ? m[0] : ''; }
  function pick(list, k, pk) { return k === 'pk' && Array.isArray(pk) && safe(pk[0]) && safe(pk[1]) ? pk : has(list, k) ? list[k] : null; }
  function has(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
  function night() { return document.documentElement.classList.contains('wk-night'); }
  function ground() { return PHOTO[styleId()] ? 'p' : night() ? 'd' : 'l'; }
  function quick(L, shape) {
    var x = { m: 'var(--cr-mine)', mi: 'var(--cr-mine-ink)', ms: 'var(--cr-mine-sh)', mb: '0', t: 'var(--cr-their)', ti: 'var(--cr-their-ink)', ts: 'var(--cr-their-sh)', tb: '0' }, S = SHAPE[shape] || SHAPE.soft, ex = S[2];
    var bm = pick(MINE, L.mine, L.pkM), bt = pick(THEIRS, L.theirs, L.pkT), ink = 'var(--cr-ink)';
    if (bm) { x.m = bm[0]; x.mi = bm[1]; x.ms = '0 8px 18px -10px rgba(0,0,0,.45)'; }
    if (bt) { x.t = bt[0]; x.ti = bt[1]; x.ts = '0 6px 16px -10px rgba(0,0,0,.4)'; if (L.theirs === 'frost' && ground() !== 'd') x.ti = ink; }
    var vm = !bm, vt = !bt, hm = hex(x.m) || (vm ? 'var(--cr-mine-c)' : '#8EA2FF'), ht = hex(x.t) || (vt ? 'var(--cr-their-c)' : '');
    if (ex === 'outline') { x.mb = '1.6px solid ' + hm; x.m = 'transparent'; x.mi = ink; x.ms = 'none'; x.tb = '1.6px solid ' + (vt ? 'var(--cr-ink-3)' : ht || 'var(--cr-ink-3)'); x.t = 'transparent'; x.ti = ink; x.ts = 'none'; }
    else if (ex === 'glass') { x.m = 'linear-gradient(135deg, ' + mix(hm, 0.55) + ', ' + mix(hm, 0.25) + ')'; x.mi = ink; x.ms = 'inset 0 0 0 1px rgba(255,255,255,.3), inset 0 1px 0 rgba(255,255,255,.45), 0 10px 22px -14px rgba(0,0,0,.6)'; x.t = 'color-mix(in srgb, var(--cr-their-c) 62%, transparent)'; x.ti = ink; x.ts = 'inset 0 0 0 1px rgba(255,255,255,.28), inset 0 1px 0 rgba(255,255,255,.4)'; }
    else if (ex === 'candy') { x.m = 'linear-gradient(180deg, rgba(255,255,255,.5), rgba(255,255,255,0) 52%), ' + x.m; x.t = 'linear-gradient(180deg, rgba(255,255,255,.42), rgba(255,255,255,0) 52%), ' + x.t; x.ms = '0 10px 20px -10px ' + mix(hm, 0.8) + ', inset 0 -2px 0 rgba(0,0,0,.08)'; }
    else if (ex === 'dash') { x.mb = '1.5px dashed ' + (vm ? 'color-mix(in srgb, var(--cr-mine-ink) 45%, transparent)' : light(hm) ? 'rgba(0,0,0,.3)' : 'rgba(255,255,255,.6)'); x.tb = '1.5px dashed var(--cr-ink-3)'; }
    else if (ex === 'comic') { x.mb = x.tb = '2.5px solid #0B0B14'; x.ms = x.ts = '4px 5px 0 #0B0B14'; }
    else if (ex === 'pixel') { var px = function (c) { return '4px 0 0 -1px ' + c + ', -4px 0 0 -1px ' + c + ', 0 4px 0 -1px ' + c + ', 0 -4px 0 -1px ' + c; }; x.ms = px(hm); x.ts = px(ht || '#CFC8BE'); }
    return x;
  }
  function radius(S, mine, first, last) {
    var b = S[0] + 'px', c = S[1] + 'px';
    if (S[2] === 'leaf') return mine ? [b, c, b, b].join(' ') : [c, b, b, b].join(' ');
    return mine ? [b, first ? b : c, last ? b : c, b].join(' ') : [first ? b : c, b, b, last ? b : c].join(' ');
  }

  // 每次畫面更新都會問：原始字串沒變就用上一次算好的
  var memo = null, sheet = null;
  function raw(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function look() {
    var key = [raw('warmth.chat.look'), raw('warmth.os.skin'), raw('warmth.lowpower'), styleId(), night()].join('\n');
    if (memo && memo.key === key) return memo;
    var L = null; try { L = JSON.parse(raw('warmth.chat.look') || 'null'); } catch (e) { /* 格式不對就當沒有 */ }
    if (!L || typeof L !== 'object') L = {};
    var lib = /^s_/.test(L.shape || ''), sid = lib || !SHAPE[L.shape] ? 'soft' : L.shape;
    memo = { key: key, L: L, sid: sid, S: SHAPE[sid], q: quick(L, sid), fs: FS[L.fs] || FS.m, wrap: {}, n: 0 };
    if (sheet) sheet.textContent = '';
    return memo;
  }
  var redraw = function () {}, soon = 0;
  function changed() { clearTimeout(soon); soon = setTimeout(function () { memo = null; redraw(); }, 30); }

  /** 這一位（或 'all'）外面要包的那一層；沒有自己的氣泡就是 null */
  function wrapOf(who) {
    var M = look(), Y = window.YWChatLook;
    if (!Y) return null;
    if (has(M.wrap, who)) return M.wrap[who];
    var o = Y.resolve(M.L, who, ''), out = null;
    if (o && o.kind === 's') out = Y.ownBub(o, ground(), { setState: changed });
    else if (o) {
      var q = o.q, lib = Y.qShape(q.shape), sid = lib || !SHAPE[q.shape] ? 'soft' : q.shape, S = lib ? [18, 18, ''] : SHAPE[sid], shaped = !!lib || sid !== 'soft';
      var x = quick(Object.assign({}, M.L, q), sid), k = Y.skin(), wide = !!(k && k.chat && k.chat.active);
      var m = shaped || wide || !!pick(MINE, q.mine, q.pkM) || (styleId() === 'warmth' && (M.L.mine || 'theme') !== 'theme'), r = shaped || wide || !!pick(THEIRS, q.theirs, q.pkT) || (styleId() === 'warmth' && (M.L.theirs || 'theme') !== 'theme');
      out = { vars: { tb: x.t, ti: x.ti, ts: x.ts === 'none' ? '0 0 #0000' : x.ts, tl: x.tb, tt: tok(x.t), mb: x.m, mi: x.mi, ms: x.ms === 'none' ? '0 0 #0000' : x.ms, ml: x.mb, mt: tok(x.m), r: S[0] + 'px', c: S[1] + 'px', e: S[0] + 'px' },
        cls: ' ob-on' + (m ? ' ob-m' : '') + (r ? ' ob-t' : '') + (shaped ? ' ob-r' + (S[2] === 'leaf' ? ' ob-leaf' : S[2] === 'tail' ? ' ob-x-beak' : '') : ' ob-def') + (lib ? Y.shapeCls(lib, '', false, { setState: changed }) : '') };
    }
    if (out) {
      if (!sheet || !sheet.isConnected) { sheet = document.createElement('style'); sheet.id = 'gk-own'; document.head.appendChild(sheet); }
      var id = 'gk-b' + (M.n++), st = sheet.sheet;
      st.insertRule('.' + id + '{}', st.cssRules.length); Y.setVars(st.cssRules[st.cssRules.length - 1].style, out.vars);
      out = { cls: id + out.cls, shape: / ob-def/.test(out.cls) ? 'def' : 'custom' };
    }
    return M.wrap[who] = out;
  }

  // ---------- 一則訊息 ----------
  function bubStyle(mine, first, last) {
    var M = look(), q = M.q;
    return 'position:relative;text-align:left;padding:9px 14px;font-size:' + M.fs[0] + 'px;line-height:' + M.fs[1] + 'px;background:' + (mine ? q.m : q.t) + ';color:' + (mine ? q.mi : q.ti) + ';border-radius:' + radius(M.S, mine, first, last) + ';box-shadow:' + (mine ? q.ms : q.ts) + ';border:' + (mine ? q.mb : q.tb);
  }
  /** 自己建節點的聊天室（os/link.js）：把一則訊息套上同一套 class。n = 那一列，o: { mine, first, last } */
  function dress(n, o) {
    n.classList.add('cr-row', o.mine ? 'cr-mine' : 'cr-their');
    n.classList.toggle('g-first', !!o.first); n.classList.toggle('g-last', !!o.last);
    var b = n.querySelector('.xp-bub'); if (!b) return n;
    var w = b.style.getPropertyValue('--w'); b.setAttribute('style', bubStyle(o.mine, o.first, o.last) + (w ? ';--w:' + w : ''));
    return n;
  }
  /** 這一則要不要包自己的氣泡（給所有聊天設的）：包好的那一層，或原來的節點 */
  function wrap(n, who) {
    var w = wrapOf(who); if (!w) return n;
    var a = document.createElement('section'), b = document.createElement('section');
    a.className = 'cr-room gk-own ' + w.cls; b.className = 'cr-list'; b.setAttribute('data-shape', w.shape);
    b.appendChild(n); a.appendChild(b); return a;
  }
  // 自己的頭像：私聊「顯示我的頭像」開著（預設），或這種排版本來就兩邊都有頭像（夜談）才去拿；聊天室專用的優先，再來是個人頭像
  var me = { src: '', asked: false };
  function askMe(again) {
    if (me.asked && !again) return; me.asked = true;
    var go = function () { window.WarmthAvatar.profile().then(function (p) { if (p.src !== me.src) { me.src = p.src || ''; changed(); } }); };
    if (window.WarmthAvatar) return go();
    var x = document.createElement('script'); x.src = 'me-avatar.js'; x.onload = go; document.head.appendChild(x);
  }
  function myAvatar(last) {
    var on = meShown();   // 沒設過就是開著，跟私聊一樣
    if (!on && styleId() !== 'night') return '<span class="cr-av cr-meav" style="display: none"></span>';
    var img = raw('warmth.chat.meav'); if (!img) { askMe(); img = me.src; }
    return '<span class="cr-av cr-meav" aria-hidden="true" style="display:' + (on ? 'block' : 'none') + ';opacity:' + (last ? 1 : 0) + '"><span style="position:absolute;inset:0;border-radius:inherit;display:flex;align-items:center;justify-content:center;font-weight:800;color:#4A2A5A;background:' +
      (img ? 'url(&quot;' + esc(img.replace(/["\\\n]/g, '')) + '&quot;) center/cover' : 'linear-gradient(135deg, #FFD3DF, #C9BCFF)') + '">' + (img ? '' : esc(meName().slice(0, 1))) + '</span></span>';
  }
  function meShown() { return look().L.meShow !== false; }
  function meName() { return String(window.WCS && window.WCS.meName || '我'); }
  /** o: { id, mine, who, first, last, name, tags, av, act, body, quote:{who,text}, foot, time, media, extra } → HTML */
  function row(o) {
    var M = look(), q = M.q, side = o.mine ? 'mine' : 'their', w = wrapOf(o.mine ? 'all' : o.who), im = /^(plane|mint)$/.test(styleId());
    var bub = o.media ? '' : bubStyle(o.mine, o.first, o.last);
    var qt = o.quote && o.quote.text ? o.quote : null, who = qt ? '<b class="xq-who">' + esc(qt.who || '') + '</b><span class="xq-tx">' + esc(qt.text) + '</span>' : '';
    var tail = !o.media && M.S[2] === 'tail' && o.first ? '<span class="cr-tail gk-tail" aria-hidden="true" style="background:' + tok(o.mine ? q.m : q.t) + '"></span>' : '';
    var h = '<div class="' + (o.cls || '') + ' cr-row cr-' + side + (o.first ? ' g-first' : '') + (o.last ? ' g-last' : '') + '" ' + (o.attr || '') + '>' + (o.mine ? '' : o.av || '') +
      '<div class="cr-col">' + (o.first && o.mine ? '<span class="cr-hd"><b class="cr-name">' + esc(meName()) + '</b><span class="cr-ht">' + esc(o.time) + '</span></span>' : '') + (o.first && !o.mine ? '<span class="cr-hd"><b class="cr-name ' + (o.nameCls || '') + '">' + esc(o.name) + (o.tags || '') + '</b><span class="cr-ht">' + esc(o.time) + '</span></span>' : '') +
      '<div class="' + (o.bubCls || '') + (o.media ? ' gk-media' : ' xp-bub') + '" ' + (o.bubAttr || '') + ' style="' + esc(bub) + '">' + tail + (who && !o.media ? '<span class="xq xq-in"><span class="xq-cl">' + who + '</span></span>' : '') + o.body +
      (im && !o.media ? '<span class="cr-im" aria-hidden="true"><span class="cr-t">' + esc(o.time) + '</span></span>' : '') + '</div>' +
      (who ? '<div class="xq xq-out' + (o.media ? ' gk-qm' : '') + '"><span class="xq-cl">' + who + '</span></div>' : '') + (o.foot || '') +
      '<span class="cr-meta"><span class="cr-t">' + esc(o.time) + '</span>' + (o.edited ? '<span class="gk-ed">' + esc(t('edited')) + '</span>' : '') + '</span></div>' + (o.mine ? myAvatar(o.last) : '') + '</div>';
    return w ? '<section class="cr-room gk-own ' + w.cls + '"><section class="cr-list" data-shape="' + w.shape + '">' + h + '</section></section>' : h;
  }
  /** 上一則後面又接了同一個人的：它不再是這一組的最後一則 */
  function unlast(el) {
    if (!el || !el.classList.contains('g-last')) return;
    el.classList.remove('g-last');
    var b = el.querySelector('.xp-bub'); if (b) b.style.borderRadius = radius(look().S, el.classList.contains('cr-mine'), el.classList.contains('g-first'), false);
  }
  function avatar(o) {   // 名字第一個字或頭像圖；第一個 span 是樣式檔畫框用的
    var img = o.img ? 'background:url(&quot;' + esc(String(o.img).replace(/["\\\n]/g, '')) + '&quot;) center/cover' : '';
    return '<' + (o.tag || 'span') + ' class="sf cr-av ' + (o.cls || '') + '"' + (o.attr || '') + (img ? ' style="' + img + '"' : '') + '><span aria-hidden="true"></span>' + (o.img ? '' : esc(String(o.name || '?').slice(0, 1))) + '</' + (o.tag || 'span') + '>';
  }
  function typing(av, names, cls) {
    return '<div class="' + (cls || '') + ' cr-row cr-their cr-typing g-first g-last">' + av + '<div class="cr-col"><span class="cr-hd"><b class="cr-name">' + esc(t('typing', names)) + '</b></span><span class="cr-tybub" role="img" aria-label="' + esc(t('typing', names)) + '" style="' + esc('background:' + look().q.t + ';color:' + look().q.ti + ';box-shadow:' + look().q.ts) + '"><i class="d1"></i><i class="d2"></i><i class="d3"></i></span></div></div>';
  }
  function shape() { return look().sid === 'soft' ? 'def' : 'custom'; }

  window.addEventListener('storage', function (e) {
    if (e.key === 'warmth.local.meav.at' && me.asked) askMe(true);
    if (!e.key || e.key === 'warmth.chat.look' || e.key === 'warmth.os.skin' || e.key === 'warmth.lowpower' || e.key === 'warmth.chat.meav') changed();
  });
  var dark = night();   // 日夜換了：氣泡實驗室做的那幾套日夜各有一份
  try { new MutationObserver(function () { if (night() !== dark) { dark = night(); changed(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] }); } catch (e) { /* 略過 */ }

  window.YWRoomLook = {
    t: t, follow: follow, row: row, dress: dress, wrap: wrap, unlast: unlast, avatar: avatar, typing: typing, shape: shape, styleId: styleId, meName: meName, meShown: meShown,
    styleName: function () { var W = window.WCS, id = styleId(), x = W && W.list.filter(function (r) { return r.id === id; })[0]; return x ? W.nameOf(x) : ''; },
    /** 換聊天主題、換氣泡、換日夜時叫一次 */
    on: function (fn) { redraw = fn; if (window.WCS) window.WCS.on(function () { changed(); }); }
  };
})();
