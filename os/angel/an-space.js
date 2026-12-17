/* ANGEL.NET 2 · 我的空間（an-space.js）：你自己的個人頁，和編輯它的抽屜。
 * 入口：頂部頭像、「帳號」第一列、你貼文旁的頭像、Angel.html?u=me（an-people.js 的 AN.openProfile('me') 轉到 AN.openSpace）。
 * 資料：GET /api/an/space（yw-angel.js 的 spaceView：我的空間設定 an:space、你的帳號、配色、舊版可以帶入的資料），
 *       POST /api/an/space（帶 rev：別處改過回 409，不蓋掉）、POST /api/an/space/import（從舊版 ANGEL.NET 帶入，只有按了才寫）。
 * 可以改：簡介（80 字）、帳號名稱、興趣（6 個）、封面（預設／四種純色／相簿的照片）、主題色。名字和頭像跟餘溫的個人資料同一份（去「我的」改）。
 * 簡介只顯示在這裡：角色寫貼文、和你聊天時都拿不到。編輯中的內容存成草稿（W.draftStore('angel-space', 1024)，跟發文草稿同一套，每個身分各一份）。 */
(function () {
  'use strict';
  var AN = window.AN, W = AN.W, esc = AN.esc, svg = AN.svg;
  var drafts = W.draftStore ? W.draftStore('angel-space', 1024) : { get: function () { return ''; }, set: function () {}, flush: function () {} };
  var DKEY = 'edit', DMAX = 1024;
  var UP = /^\/uploads\/(?!\.)[\w.-]{1,180}$/, HANDLE = /^[a-z0-9_.]{3,16}$/;
  var IMG = '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M4 17l5-4.5 3.5 3 3-2.5L20 17"/>';
  var EDIT = '<path d="M5 19h4L19 9l-4-4L5 15z"/><path d="M13.5 6.5l4 4"/>';
  var data = null, seq = 0;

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
      after: legacyCard(r.legacy),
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
    load(box);
  };
  function load(box) {
    var my = ++seq;
    return AN.api('/api/an/space').then(function (r) {
      if (!box.isConnected || my !== seq) return;
      data = r;
      AN.remember(r.account.feed);
      box.innerHTML = pageHTML(r);
      wire(box);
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
      });
    });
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
      try { if (W.go) { W.go('Me.dc.html'); return; } } catch (e) { /* 改用提示 */ }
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
