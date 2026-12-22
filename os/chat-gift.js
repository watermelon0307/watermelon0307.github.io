/* 聊天室：送禮物（WARMTH OS · 私聊）
   - 「＋ → 送禮物」：五檔心意禮物的抽屜（yw-gifts-live.js，點了才載；通話裡送的是同一套），裡面可以再去完整的禮物商城。
   - 聊天裡的禮物訊息（後端 kind:'action'、meta.action.type:'gift'，你送的和 TA 送的都是）以前只是一行灰字，現在畫成卡片。
     心意禮物點一下重看動畫；其他的打開商城的「我的物品」。
   - 送出走 POST /api/life/gift-live，帶操作編號，連按不會送兩份；TA 的回應由後端照平常的回覆流程產生。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || !W.adapt) return;
  var BOX = 'M4.5 11h15v9h-15zM3.5 7.5h17V11h-17zM12 7.5V20M12 7.5C9.6 7.5 7.4 6.6 7.4 4.9 7.4 3.7 8.3 3 9.300 3 11 3 12 5.2 12 7.5zM12 7.5c2.4 0 4.6-.9 4.6-2.6 0-1.2-.9-1.900-1.900-1.900C13 3 12 5.2 12 7.5z';
  var LIVE = { lamp: 1, stars: 1, umbrella: 1, letter: 1, lanterns: 1 }, art = null, soon = null, thumbs = {};
  function load() {
    if (window.YWGifts) return Promise.resolve(window.YWGifts);
    if (!art) art = new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = '../yw-gifts-live.js'; s.onload = function () { window.YWGifts ? ok(window.YWGifts) : no(new Error('load')); };
      s.onerror = function () { art = null; s.remove(); no(new Error('load')); }; document.head.appendChild(s);
    });
    return art;
  }

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__gf) return;
    var root = W.root();
    if (!root || !W.live) return;
    inst.__gf = true;
    function chOf(who) { var L = inst.__live; return L && L.charOf ? L.charOf[who] || null : null; }
    function thread(who) { return (inst.state.threads && inst.state.threads[who]) || []; }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }
    function dark() { return document.documentElement.classList.contains('wk-night'); }

    // 卡片左邊的小圖：第一次看到心意禮物才載畫圖的檔案，載好再重畫一次
    function thumb(id) {
      if (thumbs[id]) return thumbs[id];
      if (window.YWGifts) return (thumbs[id] = 'url(' + window.YWGifts.still(id, 132, 156) + ') center/cover');
      if (!soon) soon = load().then(function () { try { inst.setState({}); } catch (e) { /* 略過 */ } }, function () { soon = null; });
      return '';
    }
    // 卡片長什麼樣：chat-plus.js 畫卡片時來問
    inst.__giftVM = function (c, m, who) {
      var live = LIVE[c.live] ? c.live : '', ch = chOf(who), nm = (ch && ch.name) || 'TA', mine = m.from === 'me';
      return { xCardCls: 'xp-gift' + (live ? ' xp-glive' : ''), xCardIc: live ? 'M8 5.5v13l10.5-6.5z' : BOX, xCardArt: live ? thumb(live) : '', xCardT: c.item || '一份禮物', xCardS: c.note || c.desc || '', xCardF: live ? '看動畫' : '禮物',
        xCardAria: (mine ? '你送給 ' + nm : nm + ' 送你') + '的禮物：' + (c.item || '') + (c.note ? '，附言：' + c.note : '') + (live ? '。點一下看動畫' : '。點一下看我的物品') };
    };
    var prev = inst.renderVals;
    inst.renderVals = function () {
      var v = prev.apply(this, arguments);
      try {
        var who = inst.state.who, ch = chOf(who);
        if (v && Array.isArray(v.tools) && ch && !v.tools.some(function (o) { return o && o.__gf; })) {
          v.tools = v.tools.concat([{ __gf: true, n: '送禮物', icon: BOX, bg: 'rgba(236,160,150,.18)', ic: '#D9857A', run: function () { try { inst.setState({ sheet: '' }); } catch (e) { /* 略過 */ } give(who); }, btn: true, link: false, href: '' }]);
        }
      } catch (e) { console.warn('[chat-gift]', e); }
      return v;
    };

    function give(who) {
      var ch = chOf(who); if (!ch) { flash('這個聊天室不能送禮物'); return; }
      load().then(function (G) {
        G.sheet({ name: ch.name, characterId: ch.id, dark: dark(), api: function (p, body) { return W.api(p, body ? { body: body } : undefined); }, onMore: function () { W.go('Gifts.html?to=' + encodeURIComponent(ch.id)); } });
      }, function () { flash('禮物載不下來，等一下再試'); });
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.xp-card.xp-gift'); if (!b || !root.contains(b)) return;
      var who = inst.state.who, id = b.getAttribute('data-xmid'), m = thread(who).find(function (x) { return String(x.id) === id; }), c = m && m.card; if (!c || c.kind !== 'gift') return;
      var nm = (chOf(who) || {}).name || 'TA';
      if (!LIVE[c.live]) { W.go('Gifts.html#bag'); return; }
      load().then(function (G) { G.play(c.live, { kicker: m.from === 'me' ? '送給 ' + nm : nm + ' 送你的', title: c.item, note: c.note }); }, function () { flash('動畫載不下來，等一下再試'); });
    });
    inst.__giveGift = give;
  });
})();
