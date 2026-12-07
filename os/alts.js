/* TA 的小號（os/Alts.html）：角色的分身帳號。資料與 AI 在 os/char-alts.js（window.YWCharAlts）。
 * 進來的路：
 *   - 聊天室資料卡「TA 的小號」：sessionStorage「warmth.alts.char」＝角色 id（os/char-plus.js 寫）→ 這位角色的小號
 *   - 朋友圈點進小號的朋友圈「這是誰的小號？」：sessionStorage「warmth.alts.open」＝{ alt }（os/alts-moments.js 寫）→ 小號資料頁
 *   - 其他：總覽（還沒認出來的帳號、各角色）
 * 小號資料頁的「我知道是你」：知道主人的直接算抓包；TA 偷偷開的要你猜是誰，猜對才算。抓包之後下一次聊天 TA 會反應（char-alts.js 的 note）。 */
(function () {
  'use strict';
  var W = window.WOS, A = window.YWCharAlts;
  var root = document.getElementById('alroot');
  var view = document.getElementById('alview');
  var busyEl = document.getElementById('albusy');
  var sheetWrap = document.getElementById('alsheet');
  var toastEl = document.getElementById('altoast');
  if (!root || !W || !A) return;

  var HUES = [0, 30, 55, 140, 185, 215, 265, 315];
  var S = { chars: [], loaded: false, err: '', view: 'home', cid: '', aid: '', back: [], draft: null, gen: null, busy: false };

  // ---------- 小工具 ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function svg(d, cls) { return '<svg viewBox="0 0 24 24" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : '') + '><path d="' + d + '"/></svg>'; }
  var IC = {
    chev: 'M9 6l6 6-6 6', mask: 'M4 8.5c2.5-1.6 5.2-2 8-2s5.5.4 8 2c0 5-2.6 8.5-5.2 8.5-1.3 0-2-1.4-2.8-1.4s-1.5 1.4-2.8 1.4C6.6 17 4 13.5 4 8.5zM8 11h2.4M13.6 11H16',
    plus: 'M12 6v12M6 12h12', spark: 'M12 3.5l1.6 5.4 5.4 1.6-5.4 1.6L12 17.5l-1.6-5.4-5.4-1.6 5.4-1.6z', search: 'M10.5 4.5a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM20 20l-5-5',
    chat: 'M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6l-4 3.5v-3.5h-1a2 2 0 0 1-2-2z', pen: 'M5 19l1-4 9.5-9.5a2.1 2.1 0 0 1 3 3L9 18zM14 7l3 3'
  };
  var tT = 0;
  function toast(m, ms) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2800); }
  function busy(on, t, p) {
    S.busy = !!on; busyEl.hidden = !on;
    if (on) { document.getElementById('albusyt').textContent = t || '正在想…'; document.getElementById('albusyp').textContent = p || '用你在 AI 設定選的模型。'; }
  }
  function setHead(t, s) { document.getElementById('altitle').textContent = t; document.getElementById('alsub').textContent = s || ''; }
  function ago(t) {
    var m = Math.max(0, Math.round((Date.now() - t) / 60000));
    if (m < 1) return '剛剛'; if (m < 60) return m + ' 分鐘前'; if (m < 1440) return Math.floor(m / 60) + ' 小時前';
    var d = new Date(t); return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
  }
  function chOf(id) { return S.chars.filter(function (c) { return c.id === id; })[0] || null; }
  function nameOf(a) { var c = a && chOf(a.cid); return (c && c.name) || (a && a.cname) || 'TA'; }
  function charPic(c) {
    var a = c && typeof c.avatar === 'string' ? c.avatar.trim() : '';
    if (!/^(https?:|data:image\/|blob:|\.?\/(?!uploads\/))/.test(a)) return '';
    try { return new URL(a, window.top.location.href).href; } catch (e) { return ''; }
  }
  function avChar(c, cls) {
    var u = charPic(c);
    return '<span class="al-av' + (cls ? ' ' + cls : '') + '">' + (u ? '<img src="' + esc(u) + '" alt="" loading="lazy">' : esc(Array.from(String((c && c.name) || '?'))[0] || '?')) + '</span>';
  }
  function avAlt(a, cls) {
    var f = A.face(a);
    if (f.img) return '<span class="al-av' + (cls ? ' ' + cls : '') + '"><img src="' + esc(f.img) + '" alt=""></span>';
    return '<span class="al-av' + (cls ? ' ' + cls : '') + '" style="background:' + esc(f.bg) + ';color:' + esc(f.ink) + '">' + esc(f.mark) + '</span>';
  }
  function whereTxt(a) { var w = []; if (a.where.moments !== false) w.push('朋友圈'); if (a.where.forum !== false) w.push('論壇'); if (a.where.world !== false) w.push('世界頻道'); return w.length ? '出沒在' + w.join('、') : '目前沒有出沒'; }
  var LOGK = { moments: '朋友圈動態', forum: '論壇發文', cmt: '在你的朋友圈留言', fcmt: '論壇留言' };

  // ---------- 導覽 ----------
  function go(v, patch) {
    S.back.push({ view: S.view, cid: S.cid, aid: S.aid });
    S.view = v; Object.assign(S, patch || {});
    render(true); view.scrollTop = 0;
  }
  function back() {
    closeSheet();
    var p = S.back.pop();
    if (!p) { W.back(); return; }
    S.view = p.view; S.cid = p.cid; S.aid = p.aid; S.draft = null;
    render(true);
  }

  // ---------- 畫面 ----------
  function render(anim) {
    var h = S.view === 'char' ? vChar() : S.view === 'alt' ? vAlt() : S.view === 'edit' ? vEdit() : vHome();
    view.innerHTML = '<div class="' + (anim ? 'al-in' : '') + '">' + h + '</div>';
    var old = root.querySelector('.al-go'); if (old) old.remove();
    if (S.view === 'edit') root.insertAdjacentHTML('beforeend', '<div class="al-go"><button type="button" class="al-btn" data-t="save">' + (S.draft && S.draft.id ? '儲存' : '開好這個小號') + '</button></div>');
  }
  function vHome() {
    setHead('TA 的小號', '角色的分身帳號');
    if (!S.loaded) return '<div class="al-empty"><b>讀取中…</b></div>';
    if (!S.chars.length) return '<div class="al-empty">' + svg(IC.mask) + '<b>' + (S.err ? '讀不到角色' : '還沒有角色') + '</b><p>' + esc(S.err || '先到聊天建立或加入一位角色，再幫 TA 開小號。') + '</p></div>';
    var all = A.all(), mys = all.filter(function (a) { return !A.known(a); }), h = '';
    h += '<p class="al-note">角色可以在朋友圈、論壇用另一個名字說話：主號溫柔、小號毒舌，或是一個匿名樹洞。每位角色最多 3 個小號。<b>沒告訴你的那些，要你自己認出來。</b></p>';
    if (mys.length) {
      h += '<section class="al-sec"><div class="al-h"><b>還沒認出來的帳號</b><span>' + mys.length + ' 個</span></div><div class="al-list">' +
        mys.map(function (a) { return '<button type="button" class="al-card" data-t="alt" data-id="' + esc(a.id) + '">' + avAlt(a) + '<div><b>' + esc(a.nick) + '</b><p>' + esc(a.bio || '這個帳號沒有寫簡介') + '</p><div class="al-meta"><span class="al-tag">不知道是誰</span><span>' + esc(whereTxt(a)) + '</span></div></div>' + svg(IC.chev, 'al-chev') + '</button>'; }).join('') +
        '</div></section>';
    }
    h += '<section class="al-sec"><div class="al-h"><b>角色</b><span>點進去看 TA 的小號</span></div><div class="al-chars">' +
      S.chars.map(function (c) { var n = A.of(c.id).filter(A.known).length; return '<button type="button" class="al-who" data-t="char" data-id="' + esc(c.id) + '">' + avChar(c) + '<span>' + esc(c.name) + '</span>' + (n ? '<i>' + n + '</i>' : '') + '</button>'; }).join('') +
      '</div></section>';
    return h;
  }
  function vChar() {
    var c = chOf(S.cid);
    if (!c) { setHead('TA 的小號', ''); return '<div class="al-empty">' + svg(IC.mask) + '<b>' + (S.loaded ? '找不到這位角色' : '讀取中…') + '</b></div>'; }
    setHead(c.name + ' 的小號', '分身帳號');
    var list = A.of(c.id), known = list.filter(A.known), hid = list.length - known.length, full = list.length >= A.MAX, h = '';
    h += '<div class="al-prof">' + avChar(c, 'l') + '<h1>' + esc(c.name) + '</h1><p class="al-bio">' + list.length + ' / ' + A.MAX + ' 個小號</p></div>';
    h += '<section class="al-sec"><div class="al-list">';
    known.forEach(function (a) {
      h += '<button type="button" class="al-card" data-t="alt" data-id="' + esc(a.id) + '">' + avAlt(a) + '<div><b>' + esc(a.nick) + '</b><p>' + esc(a.bio || A.voiceOf(a)) + '</p><div class="al-meta"><span class="al-tag">' + esc(A.styleOf(a).n) + '</span>' +
        (a.caught ? '<span class="al-tag ok">已經被你認出</span>' : '<span>TA 以為你不知道</span>') + (a.made === 'ta' ? '<span>TA 自己開的</span>' : '') + '</div></div>' + svg(IC.chev, 'al-chev') + '</button>';
    });
    if (hid) h += '<div class="al-card mys">' + '<span class="al-av q">？</span><div><b>還有 ' + hid + ' 個 TA 沒告訴你的小號</b><p>TA 自己偷偷開的。在朋友圈認出來、按「我知道是你」，就會出現在這裡。</p></div></div>';
    if (!list.length) h += '<p class="al-note">TA 還沒有小號。可以幫 TA 開一個（你來寫設定），或讓 TA 照自己的個性開一個。</p>';
    h += '</div></section>';
    h += '<div class="al-row2"><button type="button" class="al-ghost" data-t="new"' + (full ? ' disabled' : '') + '>' + svg(IC.plus) + '幫 TA 開一個</button><button type="button" class="al-ghost" data-t="invent"' + (full ? ' disabled' : '') + '>' + svg(IC.spark) + '讓 TA 自己開</button></div>';
    if (full) h += '<p class="al-note">已經 3 個了。想換一個，先刪掉舊的。</p>';
    h += '<p class="al-note">小號會在朋友圈發動態、偶爾按讚或留言你的動態；論壇的「讓 TA 發一篇」也可以選小號。內容用你的 AI 照小號的設定寫，但 TA 記得那都是自己。聊天時 TA 知道自己有哪些小號，被你認出來會有反應。</p>';
    return h;
  }
  function vAlt() {
    var a = A.get(S.aid);
    if (!a) { setHead('小號', ''); return '<div class="al-empty">' + svg(IC.mask) + '<b>這個帳號不見了</b><p>可能已經被刪掉。</p></div>'; }
    var known = A.known(a), db = A.load(), wrong = (db.guess[a.id] || []).map(function (id) { var c = chOf(id); return c ? c.name : ''; }).filter(Boolean), h = '';
    setHead(a.nick, known ? nameOf(a) + ' 的小號' : '不知道是誰的帳號');
    h += '<div class="al-prof">' + avAlt(a, 'l') + '<h1>' + esc(a.nick) + '</h1>' + (a.bio ? '<p class="al-bio">' + esc(a.bio) + '</p>' : '') +
      '<div class="al-meta">' + (known ? '<span class="al-tag">「' + esc(nameOf(a)) + '」的小號</span><span class="al-tag">' + esc(A.styleOf(a).n) + '</span>' : '<span class="al-tag">不知道是誰</span>') + '<span>' + esc(whereTxt(a)) + '</span></div>';
    if (a.caught) {
      var p = db.pend[a.cid];
      h += '<div class="al-caught">你在 <b>' + esc(ago(a.caught)) + '</b> 認出了這個帳號。' + (p && p.id === a.id ? '下次聊天，' + esc(nameOf(a)) + ' 會對被你抓包有反應。' : '') + (a.why ? '<br>TA 開這個帳號的原因：' + esc(a.why) : '') + '</div>' +
        '<div class="al-stack"><button type="button" class="al-btn" data-t="chat">' + svg(IC.chat) + '去聊天室看 TA 怎麼說</button></div>';
    } else {
      h += '<div class="al-stack"><button type="button" class="al-btn" data-t="iknow">' + svg(IC.search) + '我知道是你</button></div>' +
        (known ? '<p class="al-note">按下去，' + esc(nameOf(a)) + ' 就知道你發現了。下次聊天 TA 會照自己的個性反應。</p>' : '<p class="al-note">猜猜這是誰的小號：看 TA 說話的樣子、在意的事。猜對了，TA 下次聊天就會知道被你抓包。' + (wrong.length ? '<br>猜錯過：' + esc(wrong.join('、')) : '') + '</p>');
    }
    h += '</div>';
    if (known) {
      h += '<div class="al-row2"><button type="button" class="al-ghost" data-t="post">' + svg(IC.spark) + '讓 TA 發一則</button><button type="button" class="al-ghost" data-t="edit">' + svg(IC.pen) + '編輯設定</button></div>';
      if (a.caught) h += '<div class="al-row2" style="grid-template-columns:1fr"><button type="button" class="al-ghost" data-t="uncatch">當作沒發現</button></div>';
    }
    var lg = a.log || [];
    h += '<section class="al-sec"><div class="al-h"><b>這個帳號說過的話</b><span>' + lg.length + ' 則</span></div>';
    h += lg.length ? '<div class="al-log">' + lg.map(function (l) { return '<div class="al-post"><p>' + esc(l.t) + '</p><small>' + esc(LOGK[l.k] || '') + ' · ' + esc(ago(l.at)) + '</small></div>'; }).join('') + '</div>'
      : '<p class="al-note">還沒說過話。' + (a.where.moments !== false ? '開著朋友圈，小號過一陣子就會發動態（不用開著朋友圈頁，下次打開就看得到）。' : '') + '</p>';
    h += '</section>';
    return h;
  }
  function vEdit() {
    var d = S.draft, c = chOf(d.cid), st = A.styleOf(d), h = '';
    setHead(d.id ? '編輯小號' : '幫 TA 開小號', c ? c.name : '');
    h += '<div class="al-field"><span class="al-lb">頭像</span><div class="al-avedit"><span id="alavp">' + avAlt(d, 'l') + '</span><div class="al-hues">' +
      HUES.map(function (x) { return '<button type="button" class="al-hue" data-t="hue" data-h="' + x + '" aria-label="顏色 ' + x + '" aria-pressed="' + (!d.av.img && Math.abs((d.av.hue || 0) - x) < 1) + '" style="background:linear-gradient(135deg,hsl(' + x + ',70%,78%),hsl(' + (x + 38) + ',58%,60%))"></button>'; }).join('') +
      '</div></div><div class="al-row2"><button type="button" class="al-ghost" data-t="tint">用 TA 的頭像變色</button><button type="button" class="al-ghost" data-t="upload">上傳圖片</button></div>' +
      (d.av.img ? '<div class="al-row2" style="grid-template-columns:1fr"><button type="button" class="al-ghost" data-t="noimg">不用圖片，改用顏色</button></div>' : '') +
      '<input type="file" id="alfile" accept="image/*" hidden></div>';
    h += '<div class="al-field"><label for="alnick">暱稱</label><input id="alnick" class="al-inp" maxlength="16" autocomplete="off" placeholder="例如：凌晨三點的貓" value="' + esc(d.nick) + '"></div>';
    h += '<div class="al-field"><label for="albio">簡介</label><input id="albio" class="al-inp" maxlength="60" autocomplete="off" placeholder="帳號的一句話簡介" value="' + esc(d.bio) + '"></div>';
    h += '<div class="al-field"><span class="al-lb">風格</span><div class="al-chips">' + A.STYLES.map(function (s) { return '<button type="button" class="al-chip" data-t="style" data-id="' + s.id + '" aria-pressed="' + (s.id === d.style) + '">' + esc(s.n) + '<small>' + esc(s.d) + '</small></button>'; }).join('') + '</div></div>';
    h += '<div class="al-field"><label for="alvoice">說話的樣子（跟主號的差別）</label><textarea id="alvoice" class="al-ta" maxlength="200" placeholder="' + esc(st.voice || '例如：主號很溫柔，這個帳號講話很衝、愛吐槽同事') + '">' + esc(d.voice) + '</textarea></div>';
    h += '<div class="al-field"><span class="al-lb">出沒的地方</span>' +
      '<button type="button" class="al-switch" role="switch" data-t="wm" aria-checked="' + (d.where.moments !== false) + '"><span><b>朋友圈</b><small>發動態、偶爾按讚或留言你的動態</small></span><span class="al-tg" aria-hidden="true"></span></button>' +
      '<button type="button" class="al-switch" role="switch" data-t="wf" aria-checked="' + (d.where.forum !== false) + '"><span><b>ANGEL TALK 論壇</b><small>「讓 TA 發一篇／留言」時可以選這個小號</small></span><span class="al-tg" aria-hidden="true"></span></button>' +
      '<button type="button" class="al-switch" role="switch" data-t="ww" aria-checked="' + (d.where.world !== false) + '"><span><b>世界頻道</b><small>偶爾用小號在頻道說一句（每天最多兩句，要有 AI）</small></span><span class="al-tg" aria-hidden="true"></span></button></div>';
    h += '<div class="al-field"><span class="al-lb">在朋友圈發動態的頻率</span><div class="al-chips">' + A.FREQ.map(function (n, i) { return '<button type="button" class="al-chip" data-t="freq" data-f="' + i + '" aria-pressed="' + (d.freq === i) + '">' + n + '</button>'; }).join('') + '</div>' +
      '<p class="al-note">用你的 AI 寫（打開朋友圈的時候才會發）：很少≈半天一則、普通≈幾小時一則、常常≈兩三小時一則。</p></div>';
    if (d.id) h += '<div class="al-field"><button type="button" class="al-ghost danger" data-t="del">刪掉這個小號</button><p class="al-note">刪掉之後，它在朋友圈的動態和留言也會一起不見。</p></div>';
    return h;
  }
  function syncInputs() {
    var d = S.draft; if (!d) return;
    var n = document.getElementById('alnick'), b = document.getElementById('albio'), v = document.getElementById('alvoice');
    if (n) d.nick = n.value; if (b) d.bio = b.value; if (v) d.voice = v.value;
  }
  function repaintAv() { var el = document.getElementById('alavp'); if (el) el.innerHTML = avAlt(S.draft, 'l'); }

  // ---------- 抽屜 ----------
  function sheet(h) { sheetWrap.innerHTML = '<div class="al-scrim" data-t="close"></div><div class="al-sheet" role="dialog" aria-modal="true"><div class="al-grab"></div>' + h + '</div>'; sheetWrap.hidden = false; }
  function closeSheet() { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; }

  // ---------- 動作 ----------
  function startNew() {
    var c = chOf(S.cid); if (!c) return;
    if (A.of(c.id).length >= A.MAX) { toast('每位角色最多 3 個小號'); return; }
    S.draft = { cid: c.id, cname: c.name, nick: '', bio: '', style: 'snark', voice: '', av: { hue: HUES[Math.floor(Math.random() * HUES.length)], img: '' }, where: { moments: true, forum: true }, freq: 1, made: 'user', secret: false };
    go('edit');
  }
  function startEdit() {
    var a = A.get(S.aid); if (!a) return;
    S.draft = JSON.parse(JSON.stringify(a)); delete S.draft.log;
    go('edit', { cid: a.cid });
  }
  function saveDraft() {
    syncInputs();
    var d = S.draft; if (!d) return;
    d.nick = String(d.nick || '').trim(); d.bio = String(d.bio || '').trim();
    if (!d.nick) { toast('幫這個小號取個暱稱'); var n = document.getElementById('alnick'); if (n) n.focus(); return; }
    var c = chOf(d.cid);
    if (c && d.nick.indexOf(c.name) >= 0) { toast('暱稱裡不要有 TA 的本名，不然一眼就被認出來了'); return; }
    var r = A.put(Object.assign({}, d, { cname: c ? c.name : d.cname }));
    if (!r) { toast(A.of(d.cid).length >= A.MAX ? '每位角色最多 3 個小號' : '存不進去：這台裝置的空間可能不夠'); return; }
    var isNew = !d.id;
    S.draft = null;
    if (!isNew) S.back.pop();   // 改完回到小號頁，不回編輯頁（新開的：上一頁仍是角色）
    if (isNew) { S.view = 'alt'; S.aid = r.id; render(true); toast('開好了：「' + r.nick + '」' + (r.where.moments !== false ? '，過一陣子會在朋友圈出現' : '')); }
    else { S.view = 'alt'; S.aid = r.id; render(true); toast('存好了'); }
  }
  function delAlt() {
    var d = S.draft; if (!d || !d.id) return;
    sheet('<h2>刪掉「' + esc(d.nick) + '」？</h2><p>它在朋友圈的動態和留言也會一起不見；論壇已經發出去的不會收回。</p><button type="button" class="al-btn" data-t="delok" style="background:var(--bad);color:#fff">刪掉</button><button type="button" class="al-ghost" data-t="close">先不要</button>');
  }
  function invent() {
    var c = chOf(S.cid); if (!c) return;
    if (A.of(c.id).length >= A.MAX) { toast('每位角色最多 3 個小號'); return; }
    sheet('<h2>讓 ' + esc(c.name) + ' 自己開一個</h2><p>TA 會照自己的個性和你們最近的事，想一個小號：叫什麼、什麼風格、為什麼開。用你在 AI 設定選的模型。</p>' +
      '<button type="button" class="al-btn" data-t="inv" data-s="0">開好告訴我是哪個</button>' +
      '<button type="button" class="al-ghost" data-t="inv" data-s="1">不要告訴我，我自己去朋友圈找</button>' +
      '<p class="al-note">選「不要告訴我」：小號照常在朋友圈出沒，你看不到它的名字；認出來就在它的朋友圈按「這是誰的小號？」→「我知道是你」。</p>');
  }
  function doInvent(secret) {
    var c = chOf(S.cid); if (!c || S.busy) return;
    closeSheet();
    busy(true, c.name + ' 正在想要開什麼帳號…', '用你在 AI 設定選的模型，大概要十幾秒。');
    A.invent(c.id).then(function (o) {
      busy(false);
      var r = A.put(Object.assign(o, { cid: c.id, cname: c.name, made: 'ta', secret: !!secret, av: { hue: HUES[Math.floor(Math.random() * HUES.length)] + Math.floor(Math.random() * 20), img: '' } }));
      if (!r) { toast('存不進去：每位角色最多 3 個小號'); return; }
      if (secret) {
        render();
        sheet('<div class="al-big">' + svg(IC.mask) + '</div><h2>' + esc(c.name) + ' 開好了，但不肯說是哪個</h2><p>這個小號會在朋友圈出沒，用跟平常不一樣的樣子說話。覺得哪個帳號怪怪的，就點進它的朋友圈，按「這是誰的小號？」。</p><button type="button" class="al-btn" data-t="close">好，我去找</button>');
      } else go('alt', { aid: r.id });
    }, function (e) { busy(false); toast((e && e.message) || 'AI 沒有回應，等一下再試', 4000); });
  }
  function iKnow() {
    var a = A.get(S.aid); if (!a) return;
    if (A.known(a)) { doGuess(a.cid); return; }
    var wrong = (A.load().guess[a.id] || []);
    sheet('<h2>「' + esc(a.nick) + '」是誰？</h2><p>選你覺得是這個小號主人的角色。</p><div class="al-list">' +
      S.chars.map(function (c) { var w = wrong.indexOf(c.id) >= 0; return '<button type="button" class="al-card" data-t="guess" data-id="' + esc(c.id) + '"' + (w ? ' disabled style="opacity:.5"' : '') + '>' + avChar(c, 's') + '<div><b>' + esc(c.name) + '</b>' + (w ? '<p>猜錯過</p>' : '') + '</div></button>'; }).join('') +
      '</div><button type="button" class="al-ghost" data-t="close">再看看</button>');
  }
  function doGuess(cid) {
    var a = A.get(S.aid); if (!a) return;
    var r = A.guess(a.id, cid), c = chOf(cid);
    if (!r) { toast('存不進去：這台裝置的空間可能不夠'); return; }
    if (r.ok) {
      render();
      sheet('<div class="al-big">' + svg(IC.search) + '</div><h2>被你抓到了！</h2><p>「' + esc(a.nick) + '」就是 <b>' + esc(nameOf(a)) + '</b>。TA 現在知道你發現了，下次聊天會照自己的個性反應——慌張、嘴硬，還是乾脆承認？</p>' +
        '<button type="button" class="al-btn" data-t="chat">去聊天室看 TA 怎麼說</button><button type="button" class="al-ghost" data-t="close">晚點再說</button>');
    } else if (r.gone) { closeSheet(); toast('這個帳號不見了'); }
    else {
      sheet('<div class="al-big">' + svg(IC.spark) + '</div><h2>好像不是 ' + esc((c && c.name) || 'TA') + '</h2><p>這個帳號說話的樣子跟 TA 對不起來。再多看幾則它的動態，留意它在意的事、提到的地方和小習慣。</p><button type="button" class="al-btn" data-t="close">再觀察看看</button>');
      render();
    }
  }
  function openChat() {
    var a = A.get(S.aid), cid = a ? a.cid : S.cid;
    closeSheet();
    if (!cid) return;
    W.api('/api/conversations').then(function (r) {
      var l = r && (r.conversations || r), cv = (Array.isArray(l) ? l : []).filter(function (x) { return x && x.type === 'direct' && ((x.members || []).indexOf(cid) >= 0 || x.characterId === cid); })[0];
      if (!cv) { toast('找不到和 TA 的聊天室'); return; }
      try { localStorage.setItem('warmth.openConv', JSON.stringify({ id: cv.id, t: Date.now() })); } catch (e) { /* 略過 */ }
      W.go('Main.dc.html');
    }, function () { toast('找不到和 TA 的聊天室'); });
  }
  function writePost(hint) {
    var a = A.get(S.aid); if (!a || S.busy) return;
    closeSheet();
    busy(true, '「' + a.nick + '」正在想要發什麼…', '用你的 AI，照小號的設定和 ' + nameOf(a) + ' 的記憶寫。');
    A.writePost(a, hint).then(function (t) {
      busy(false); S.gen = t;
      sheet('<h2>「' + esc(a.nick) + '」想發這則</h2><div class="al-quote">' + esc(t) + '</div>' +
        (a.where.moments === false ? '<p>這個小號設定成不在朋友圈出沒；發出去之前會幫你打開。</p>' : '') +
        '<button type="button" class="al-btn" data-t="psend">發到朋友圈</button><div class="al-row2"><button type="button" class="al-ghost" data-t="predo">重寫</button><button type="button" class="al-ghost" data-t="close">不要了</button></div>');
    }, function (e) { busy(false); toast((e && e.message) || 'AI 沒有回應，等一下再試', 4000); });
  }
  function sendPost() {
    var a = A.get(S.aid); if (!a || !S.gen) return;
    if (a.where.moments === false) A.put({ id: a.id, cid: a.cid, where: Object.assign({}, a.where, { moments: true }) });
    A.enqueue(a.id, S.gen); S.gen = null; closeSheet();
    toast('交給朋友圈了：打開朋友圈就會看到');
  }
  function tintAv() {
    var c = chOf(S.draft.cid), u = charPic(c);
    if (!u) { toast('這位角色沒有可以變色的頭像圖片，改用顏色或上傳'); return; }
    var h = ((S.draft.av.hue || 0) + 140) % 360;
    A.tint(u, h).then(function (img) { S.draft.av = { hue: h, img: img }; syncInputs(); render(); }, function (e) { toast((e && e.message) || '這張頭像不能變色，改用上傳或顏色', 3600); });
  }

  // ---------- 事件 ----------
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-t]'); if (!b || !root.contains(b) || b.disabled) return;
    var t = b.getAttribute('data-t'), id = b.getAttribute('data-id');
    if (S.busy && t !== 'back') return;
    if (S.view === 'edit' && t !== 'back') syncInputs();
    switch (t) {
      case 'back': if (S.busy) { toast('還在想，等一下'); return; } back(); break;
      case 'close': closeSheet(); break;
      case 'char': go('char', { cid: id }); break;
      case 'alt': go('alt', { aid: id }); break;
      case 'new': startNew(); break;
      case 'invent': invent(); break;
      case 'inv': doInvent(b.getAttribute('data-s') === '1'); break;
      case 'iknow': iKnow(); break;
      case 'guess': doGuess(id); break;
      case 'chat': openChat(); break;
      case 'uncatch': { var a0 = A.get(S.aid); if (a0) { A.uncatch(a0.id); render(); toast('好，當作沒發現：TA 會以為你還不知道'); } break; }
      case 'post': writePost(); break;
      case 'predo': writePost(); break;
      case 'psend': sendPost(); break;
      case 'edit': startEdit(); break;
      case 'hue': S.draft.av = { hue: Number(b.getAttribute('data-h')) || 0, img: '' }; render(); break;
      case 'tint': tintAv(); break;
      case 'upload': { var f = document.getElementById('alfile'); if (f) f.click(); break; }
      case 'noimg': S.draft.av = { hue: S.draft.av.hue || 0, img: '' }; render(); break;
      case 'style': S.draft.style = id; render(); break;
      case 'wm': S.draft.where = Object.assign({}, S.draft.where, { moments: S.draft.where.moments === false }); b.setAttribute('aria-checked', String(S.draft.where.moments !== false)); break;
      case 'ww': S.draft.where = Object.assign({}, S.draft.where, { world: S.draft.where.world === false }); b.setAttribute('aria-checked', String(S.draft.where.world !== false)); break;
      case 'wf': S.draft.where = Object.assign({}, S.draft.where, { forum: S.draft.where.forum === false }); b.setAttribute('aria-checked', String(S.draft.where.forum !== false)); break;
      case 'freq': S.draft.freq = Number(b.getAttribute('data-f')) || 0; render(); break;
      case 'save': saveDraft(); break;
      case 'del': delAlt(); break;
      case 'delok': { var d = S.draft; closeSheet(); if (d && d.id && A.del(d.id)) { S.draft = null; S.back = S.back.filter(function (x) { return x.aid !== d.id; }); S.view = 'char'; S.cid = d.cid; render(true); toast('刪掉了'); } break; }
    }
  });
  root.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'alfile') {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      A.fromFile(f).then(function (img) { syncInputs(); S.draft.av = { hue: S.draft.av.hue || 0, img: img }; render(); }, function (er) { toast((er && er.message) || '這張圖讀不出來'); });
    }
  });
  root.addEventListener('input', function (e) { if (e.target && e.target.id === 'alnick' && S.draft) { S.draft.nick = e.target.value; if (!S.draft.av.img) repaintAv(); } });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sheetWrap.hidden) closeSheet(); });

  // ---------- 進來 ----------
  function entry() {
    var o = null, cid = '';
    try { o = JSON.parse(sessionStorage.getItem('warmth.alts.open') || 'null'); sessionStorage.removeItem('warmth.alts.open'); } catch (e) { o = null; }
    try { cid = sessionStorage.getItem('warmth.alts.char') || ''; sessionStorage.removeItem('warmth.alts.char'); } catch (e) { cid = ''; }
    if (o && o.alt && A.get(o.alt) && Date.now() - (o.t || 0) < 600000) { closeSheet(); S.back = []; S.view = 'alt'; S.aid = o.alt; S.draft = null; render(true); return true; }
    if (cid) { closeSheet(); S.back = []; S.view = 'char'; S.cid = cid; S.draft = null; render(true); return true; }
    return false;
  }
  function loadChars() {
    if (!W.live) { S.loaded = true; S.err = '請從餘溫主畫面打開這一頁。'; render(); return; }
    A.loadChars(true).then(function (l) { S.chars = l; S.loaded = true; S.err = ''; render(); }, function (e) { S.loaded = true; S.err = (e && e.message) || '請稍後再試'; render(); });
  }
  entry() || render(true);
  loadChars();
  document.addEventListener('wos:shown', function () { if (!entry() && S.view !== 'edit') render(); loadChars(); });
  window.addEventListener('storage', function (e) { if (e.key && e.key.indexOf(A.KEY) >= 0 && S.view !== 'edit' && !S.busy) render(); });
})();
