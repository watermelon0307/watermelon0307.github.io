/* 餘溫 WARMTH · 網易雲帳號名片、私人 FM、把評論轉發給 TA（os/music-net.js；window.WarmthMusicNet，音樂頁載入）
   名片：頭像、暱稱、會員、歌單數來自 /api/status 與 /api/playlists（本來就有）；等級、聽過幾首來自新的 /api/me。
   私人 FM：/api/fm 一次給幾首，快播完就再拿，接在播放佇列後面。只聽，不會替你按紅心或「不喜歡」。
   /api/me、/api/fm 要音樂伺服器（ncm_web）更新後才有：舊伺服器回 404，名片就少那一行，FM 說清楚要更新。
   轉發：選一位 TA，把評論傳進你們的一對一聊天；別人寫的字用固定的框包起來，標明是網友評論、不是你說的話。 */
(function () {
  'use strict';
  if (window.WarmthMusicNet) return;
  var OLD = '現在的音樂伺服器還沒有這個功能，要等它更新';
  function isOld(e) { return !!e && Number(e.status) === 404; }
  function clean(v, n) { return Array.from(String(v == null ? '' : v).replace(/[\u0000-\u0009\u000b-\u001f\u200b-\u200f\u202a-\u202e]+/g, ' ').replace(/\[\[|\]\]/g, '').replace(/〔|〕/g, '').replace(/\n{2,}/g, '\n').trim()).slice(0, n).join(''); }

  // ---------- 名片 ----------
  var detail = null, detailFor = '';
  function loadMe(c) {
    var u = c.me() && c.me().userId; if (!u || detailFor === String(u)) return;
    detailFor = String(u); detail = null;
    c.call('/api/me').then(function (d) { if (d && d.loggedIn && detailFor === String(u)) { detail = d; c.refresh(); } }).catch(function (e) { if (isOld(e)) detail = { old: true }; else setTimeout(function () { detailFor = ''; }, 60000); });
  }
  function cardHtml(c) {
    var me = c.me(); if (!me) return '';
    css(); loadMe(c);
    var esc = c.esc, ls = c.lists() || [], liked = ls.filter(function (l) { return l.liked; })[0], mine = ls.filter(function (l) { return l.mine && !l.liked; }).length, kept = ls.filter(function (l) { return !l.mine; }).length;
    var nums = [];
    if (liked) nums.push([c.big(liked.count || 0), '紅心']);
    if (ls.length) nums.push([mine, '自己的歌單'], [kept, '收藏的歌單']);
    if (detail && detail.listenSongs) nums.push([c.big(detail.listenSongs), '聽過的歌']);
    var tag = [me.vipType > 0 ? '會員' : '', detail && detail.level != null ? 'Lv.' + detail.level : ''].filter(Boolean);
    return '<section class="mnc" aria-label="網易雲帳號"><div class="mnh">' + (me.avatarUrl ? '<img alt="" referrerpolicy="no-referrer" src="' + esc(me.avatarUrl + '?param=120y120') + '">' : '<i>' + esc(Array.from(me.nickname || '你')[0]) + '</i>') +
      '<div><b>' + esc(me.nickname || '網易雲帳號') + '</b><p>' + (tag.length ? tag.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') : '一般帳號') + '</p></div></div>' +
      (nums.length ? '<dl>' + nums.map(function (n) { return '<div><dd>' + esc(n[0]) + '</dd><dt>' + n[1] + '</dt></div>'; }).join('') + '</dl>' : '') +
      '<div class="mnb"><button type="button" class="p" data-net="fm">' + (fm.on ? 'FM 播放中' : '私人 FM') + '</button><button type="button" data-v="daily">每日推薦</button><button type="button" data-v="lists">我的歌單</button></div>' +
      (fm.msg ? '<p class="qst" role="status">' + esc(fm.msg) + '</p>' : '') + '</section>';
  }

  // ---------- 私人 FM ----------
  var fm = { on: false, ids: [], busy: false, msg: '', t: 0, dry: 0 };
  function fetchFm(c) {
    return c.call('/api/fm').then(function (d) {
      if (d && (d.needLogin || d.loggedIn === false)) throw new Error('網易雲登入過期了，重新掃碼再聽');
      var ids = ((d && d.songs) || []).filter(function (s) { return s && s.id && !s.noCopyright; }).map(c.add).filter(function (id) { return fm.ids.indexOf(id) < 0; });
      fm.ids = fm.ids.concat(ids).slice(-200); return ids;
    });
  }
  function startFm(c) {
    if (fm.busy) return; c.unlock();
    fm.busy = true; fm.ids = []; fm.dry = 0; fm.msg = '找歌中…'; c.refresh();
    fetchFm(c).then(function (ids) {
      fm.busy = false;
      if (!ids.length) { fm.msg = '這次沒有拿到能播的歌，等一下再試'; c.refresh(); return; }
      fm.on = true; fm.msg = ''; c.play(ids[0], ids); clearInterval(fm.t); fm.t = setInterval(function () { tick(c); }, 5000); c.refresh();
    }).catch(function (e) { fm.busy = false; fm.on = false; fm.msg = isOld(e) ? '私人 FM：' + OLD : (e && e.message) || '沒有拿到歌'; c.refresh(); });
  }
  function tick(c) {
    var q = c.queue(), cur = c.now();
    if (!fm.on) return;
    if (fm.ids.indexOf(cur) < 0) { stopFm(c); return; }   // 你換去放別的了
    if (fm.busy || q.indexOf(cur) < q.length - 2 || fm.dry > 3) return;
    fm.busy = true;
    fetchFm(c).then(function (ids) { fm.busy = false; if (ids.length) { fm.dry = 0; c.append(ids); } else fm.dry++; }).catch(function (e) { fm.busy = false; fm.dry++; if (fm.dry > 3) { fm.msg = '後面的歌沒有拿到：' + ((e && e.message) || ''); c.refresh(); } });
  }
  function stopFm(c) { fm.on = false; clearInterval(fm.t); c.refresh(); }

  // ---------- 轉發評論 ----------
  var sheet = null, F = null;
  /** 傳進聊天的文字：別人的評論框起來，標明不是使用者說的 */
  function wrap(song, cm, say) {
    var who = clean(cm.nickname, 24).replace(/[「」]/g, '') || '網友';
    var body = clean(cm.content, 400).replace(/「/g, '『').replace(/」/g, '』');   // 外面那對「」就是邊界：裡面的換成『』，不會提早結束
    return '《' + clean(song.t, 60) + '》' + (song.a ? '（' + clean(song.a, 60) + '）' : '') + '的網友評論，轉給你看，不是我寫的：「' + body + '」——' + who + (cm.liked ? '，' + cm.liked + ' 個讚' : '') + (say ? '\n' + clean(say, 300) : '');
  }
  function openForward(c, song, cm) {
    css(); if (!song || !cm) return;
    F = { c: c, song: song, cm: cm, list: null, to: '', busy: false, done: '', err: '', back: document.activeElement, say: '' };
    if (!sheet) {
      sheet = document.createElement('div'); sheet.id = 'mnf';
      sheet.addEventListener('click', click);
      sheet.addEventListener('input', function (e) { if (F && e.target.tagName === 'TEXTAREA') F.say = e.target.value; });
      sheet.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
      document.body.appendChild(sheet);
    }
    sheet.hidden = false; draw();
    Promise.all([c.api('/api/characters'), c.api('/api/conversations')]).then(function (r) {
      if (!F) return; var conv = {}; (r[1] || []).forEach(function (x) { if (x.type === 'direct' && x.members && x.members[0]) conv[x.members[0]] = { id: x.id, at: x.lastAt || (x.last && x.last.createdAt) || 0 }; });
      F.list = (r[0] || []).filter(function (x) { return x && conv[x.id] && x.kind !== 'npc'; }).map(function (x) { return { id: x.id, name: x.name, av: x.avatar, conv: conv[x.id].id, at: conv[x.id].at }; }).sort(function (a, b) { return b.at - a.at; });
      if (F.list[0]) F.to = F.list[0].id; draw();
    }).catch(function () { if (F) { F.list = []; F.err = '讀不到角色，等一下再試'; draw(); } });
  }
  function close() { if (!F) return; var b = F.back; F = null; sheet.hidden = true; try { b && b.focus && b.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }
  function draw() {
    if (!F) return; var esc = F.c.esc, me = F, to = (F.list || []).filter(function (x) { return x.id === me.to; })[0], h;
    if (F.done) h = '<h3>傳給' + esc(F.done) + '了</h3><p>評論已經在你們的聊天裡。</p><div class="mfb"><button type="button" data-f="x">繼續聽歌</button><button type="button" class="p" data-f="go">去聊天</button></div>';
    else h = '<h3>把這則評論給誰看</h3><blockquote>' + esc(clean(F.cm.content, 160)) + '<small>' + esc((clean(F.cm.nickname, 24) || '網友') + ' · 《' + F.song.t + '》') + '</small></blockquote>' +
      (F.list === null ? '<p>讀取中…</p>' : !F.list.length ? '<p>' + esc(F.err || '還沒有可以傳的對象，先建立一位角色。') + '</p>' :
        '<div class="mfl" role="radiogroup" aria-label="傳給誰">' + F.list.map(function (x) { return '<button type="button" role="radio" data-to="' + esc(x.id) + '" aria-checked="' + (x.id === me.to) + '">' + (/^(https?:|data:image\/|blob:|\/|\.)/.test(x.av || '') ? '<img alt="" src="' + esc(x.av) + '">' : '<i>' + esc(Array.from(x.name || 'T')[0]) + '</i>') + '<span>' + esc(x.name) + '</span></button>'; }).join('') + '</div>' +
        '<textarea maxlength="300" rows="2" aria-label="想跟 TA 說什麼" placeholder="想說什麼？不寫也可以">' + esc(F.say) + '</textarea>') +
      (F.err && F.list && F.list.length ? '<p class="er" role="alert">' + esc(F.err) + '</p>' : '') +
      '<div class="mfb"><button type="button" data-f="x">取消</button>' + (to ? '<button type="button" class="p" data-f="send"' + (F.busy ? ' disabled' : '') + '>' + (F.busy ? '傳送中…' : '傳給' + esc(to.name)) + '</button>' : '') + '</div>';
    sheet.innerHTML = '<div class="c" role="dialog" aria-modal="true" aria-label="轉發評論">' + h + '</div>';
    var f = sheet.querySelector(F.done ? '.p' : '[aria-checked=true]') || sheet.querySelector('button'); if (f) f.focus({ preventScroll: true });
  }
  function click(e) {
    if (e.target === sheet) { close(); return; }
    var t = e.target.closest('[data-to]'), b = e.target.closest('[data-f]'); if (!F) return;
    if (t) { F.to = t.getAttribute('data-to'); draw(); return; }
    if (!b) return; var k = b.getAttribute('data-f');
    if (k === 'x') close();
    else if (k === 'go') { var c = F.c, id = F.conv; close(); c.chat(id); }
    else if (k === 'send' && !F.busy) {
      var me = F, to = F.list.filter(function (x) { return x.id === me.to; })[0]; if (!to) return;
      var text = wrap(F.song, F.cm, F.say), key = to.conv + '|' + text;
      if (me.key !== key) { me.key = key; me.cid = 'mf' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }   // 同一份內容重送用同一個編號：後端認得，不會多一則、也不會多花一次回覆
      F.busy = true; F.err = ''; draw();
      F.c.api('/api/conversations/' + encodeURIComponent(to.conv) + '/messages', { body: { text: text, cid: me.cid } }).then(function () { me.busy = false; me.done = to.name; me.conv = to.conv; if (F === me) draw(); else me.c.toast('傳給' + to.name + '了'); })
        .catch(function (er) { me.busy = false; me.err = '沒有傳出去：' + ((er && er.message) || '等一下再試'); if (F === me) draw(); else me.c.toast(me.err); });
    }
  }

  function css() {
    if (document.getElementById('mnet-css')) return;
    var st = document.createElement('style'); st.id = 'mnet-css';
    st.textContent = '.wos-ncm .mnc{display:flex;flex-direction:column;gap:12px;padding:14px;border-radius:18px;background:var(--wk-well,rgba(255,255,255,.06));box-shadow:var(--wk-inset,none)}' +
      '.wos-ncm .mnh{display:flex;align-items:center;gap:12px}.wos-ncm .mnh>img,.wos-ncm .mnh>i{width:52px;height:52px;flex:none;border-radius:50%;object-fit:cover;background:var(--wk-acc-soft,#5A6AA8);display:grid;place-items:center;font-style:normal;font-size:20px;color:var(--wk-ink,#fff)}.wos-ncm .mnh>div{min-width:0;flex:1}.wos-ncm .mnh b{display:block;font-size:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.wos-ncm .mnh p{margin:3px 0 0;display:flex;gap:6px;font-size:12.5px;color:var(--wk-ink-2,#C9D5F2)}.wos-ncm .mnh p span{padding:1px 8px;border-radius:9px;background:var(--wk-acc-soft,rgba(180,156,255,.2));color:var(--wk-sel-ink,inherit)}' +
      '.wos-ncm .mnc dl{margin:0;display:flex;gap:4px}.wos-ncm .mnc dl div{flex:1;min-width:0;display:flex;flex-direction:column-reverse;text-align:center}.wos-ncm .mnc dd{margin:0;font-size:17px;line-height:24px;white-space:nowrap;font-weight:600;font-variant-numeric:tabular-nums;color:var(--wk-ink,#fff)}.wos-ncm .mnc dt{font-size:11.5px;color:var(--wk-ink-2,#C9D5F2)}' +
      '.wos-ncm .mnb{display:flex;gap:8px}.wos-ncm .mnb button{flex:1;min-width:0;height:42px;padding:0 6px;border-radius:21px;white-space:nowrap}' +
      '.wos-ncm .mfw{height:40px;margin:2px 0 -6px -10px;padding:0 10px!important;border-radius:20px;background:none!important;box-shadow:none!important;font-size:12.5px;color:var(--wk-ink-2,#C9D5F2)}' +
      '#mnf{position:fixed;inset:0;z-index:400;display:flex;align-items:flex-end;justify-content:center;background:rgba(12,16,26,.46);font:500 15px/1.6 var(--wk-sans,system-ui)}#mnf[hidden]{display:none}#mnf .c{width:min(520px,100%);max-height:88dvh;overflow:auto;box-sizing:border-box;padding:20px 18px calc(18px + env(safe-area-inset-bottom,0px));border-radius:26px 26px 0 0;background:var(--wk-surface-solid,#fff);color:var(--wk-ink,#1d2430);box-shadow:var(--wk-float-shadow)}@media(min-width:620px){#mnf{align-items:center}#mnf .c{border-radius:26px}}' +
      '#mnf h3{margin:0 0 10px;font:700 19px/1.4 var(--wk-serif,serif)}#mnf p{margin:0 0 12px;color:var(--wk-ink-2)}#mnf p.er{color:var(--wk-bad,#B4384E)}#mnf blockquote{margin:0 0 14px;padding:12px 14px;border-radius:16px;background:var(--wk-well,var(--wk-surface-2));overflow-wrap:anywhere}#mnf blockquote small{display:block;margin-top:6px;font-size:12.5px;color:var(--wk-ink-2)}' +
      '#mnf button{font:inherit;border:0;cursor:pointer;color:inherit;-webkit-tap-highlight-color:transparent}#mnf .mfl{display:flex;gap:6px;overflow-x:auto;margin:0 -18px 12px;padding:4px 18px}#mnf .mfl button{flex:none;width:74px;padding:8px 4px;border-radius:16px;background:none;text-align:center}#mnf .mfl img,#mnf .mfl i{display:grid;place-items:center;width:48px;height:48px;margin:0 auto 4px;border-radius:50%;object-fit:cover;background:var(--wk-acc-soft);font-style:normal;font-size:18px}#mnf .mfl span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px}#mnf .mfl [aria-checked=true]{background:var(--wk-acc-soft)}#mnf .mfl [aria-checked=true] :is(img,i){box-shadow:0 0 0 2.5px var(--wk-acc)}' +
      '#mnf textarea{width:100%;box-sizing:border-box;padding:11px 14px;border:0;border-radius:16px;font:inherit;font-size:16px;color:inherit;background:var(--wk-well,var(--wk-surface-2));resize:vertical}#mnf .mfb{display:flex;gap:10px;margin-top:14px}#mnf .mfb button{flex:1;height:48px;border-radius:24px;background:var(--wk-surface-2);font-weight:600}#mnf .mfb .p{background:var(--wk-btn);color:var(--wk-btn-ink)}#mnf button:disabled{opacity:.55}#mnf :is(button,textarea):focus-visible{outline:2px solid var(--wk-acc);outline-offset:2px}';
    document.head.appendChild(st);
  }
  window.WarmthMusicNet = { OLD: OLD, cardHtml: cardHtml, startFm: startFm, stopFm: stopFm, fm: fm, openForward: openForward, wrap: wrap, css: css };
})();
