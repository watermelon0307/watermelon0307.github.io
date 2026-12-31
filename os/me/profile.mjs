/* 我的 → 個人主頁：名片預覽、頭像／暱稱／帳號名稱／簽名／背景、徽章、訪客紀錄
   名片和 ANGEL.NET「我的空間」是同一份（/api/an/space，帶 rev；別處改過會回 409），這裡不另外存。 */
const CROSS = 'M7 7l10 10M17 7L7 17', PLUS = 'M12 5v14M5 12h14';
const ROWS = [
  ['avatar', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0'],
  ['name', 'M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5zM13.5 7l3 3'],
  ['handle', 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM16 8v5.2a2.4 2.4 0 0 0 4.5 1A8.6 8.6 0 1 0 17 19'],
  ['bio', 'M5 6.5h14M5 12h14M5 17.5h8'],
  ['bg', 'M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 9h.01'],
  ['works', 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z']
];
const LONG = 1600;
const hue = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; };
const size = (s) => Array.from(s).length;

export function mount(el, ctx) {
  let people, showRows;
  const { W, H, T } = ctx, { esc, icon, line, face } = H, rows = {};
  let data = null, bad = false, photo = '', open = '', form = null, turn = 0, busy = false, retired = false;

  el.innerHTML = '<section class="gc"><div class="me-cover"></div><div class="me-pf"><span class="me-face"></span><button type="button" class="me-btn">' + esc(T('me.p.open')) + '</button>' +
    '<div class="me-name"><b></b><i></i></div><small class="at"></small><p></p><small class="st"></small></div></section><div class="gc" data-c="rows"></div>' +
    '<section class="gc" data-c="visits"><h2 class="me-gt">' + esc(T('me.v')) + '</h2><div></div></section>';
  const $ = (s) => el.querySelector(s), box = $('[data-c="rows"]');
  for (const [k, d] of ROWS) {
    rows[k] = line('p-' + k, d, T('me.p.' + k), k === 'works' ? T('me.p.works.s') : '', () => tap(k), { end: (k === 'works' ? '' : k === 'avatar' ? '<span class="me-face sm"></span>' : '<span class="me-val"></span>') + H.CHEV });
    if (!/avatar|works/.test(k)) rows[k].setAttribute('aria-expanded', 'false');
    box.append(rows[k]);
  }
  $('.me-pf > .me-btn').addEventListener('click', (e) => page(e.currentTarget));

  const value = (k, v) => { const n = rows[k].querySelector('.me-val'); if (n.textContent !== v) n.textContent = v; };
  const who = () => { const me = H.identity(), a = data && data.account; return Object.assign({}, me, { img: photo || me.img, name: a && a.name !== '我' ? a.name : me.name }); };

  function paint() {
    if (retired) return;
    const me = who(), a = data && data.account, sp = data && data.space, B = window.WarmthBadge, sku = B && B.shown();
    face($('.me-pf .me-face'), me); face(rows.avatar.querySelector('.me-face'), Object.assign({}, me));
    $('.me-name b').textContent = me.name;
    $('.me-name i').innerHTML = sku ? B.svg(sku, 22) : '';
    $('.at').textContent = a ? a.handle : me.handle ? '@' + me.handle : '';
    $('.me-pf p').textContent = sp ? sp.bio || '' : bad ? T('me.p.fail') : '';
    $('.st').textContent = a ? [T('me.p.stat', { a: a.posts || 0 }), T('me.p.stat2', { b: (sp.works && sp.works.items || []).length })].join(' · ') : '';
    cover($('.me-cover'), sp && sp.cover, sp);
    value('name', me.name); value('handle', a ? a.handle : ''); value('bio', sp ? sp.bio || T('me.p.none') : '');
    value('bg', sp ? T(sp.cover.kind === 'image' ? 'me.p.photo' : sp.cover.kind === 'color' ? 'me.p.solid' : 'me.p.auto') : '');
    const likes = sp && sp.interests || [];
    rows.works.querySelector('.rs').textContent = likes.length ? likes.slice(0, 4).join('、') : T('me.p.works.s');
    for (const k of ['handle', 'bio', 'bg']) rows[k].disabled = !sp;
    badge(B, sku); visits();
  }
  /** 封面：跟著主題（依帳號算出來的顏色）、四種純色、你的照片 */
  function cover(n, c, sp) {
    const kind = (c && c.kind) || 'auto', pal = kind === 'color' && (data.palettes || [])[c.i];
    n.classList.toggle('solid', !!pal);
    n.style.setProperty('--h', hue('me'));
    if (pal) { n.style.setProperty('--a', pal.colors[0]); n.style.setProperty('--b', pal.colors[1]); }
    if (kind !== 'image') { n.replaceChildren(); return; }
    const url = c.url;
    if (n.dataset.url === url && n.firstChild) return;
    window.WarmthAvatar.src(url).then((s) => {
      if (!s || (sp !== (data && data.space) && n.classList.contains('me-cover'))) return;
      const im = new Image(); im.alt = ''; im.src = s; n.dataset.url = url; n.replaceChildren(im);
    });
  }
  // 徽章：有拿到才出現這一列
  function badge(B, sku) {
    const have = B && Object.keys(B.list).find((k) => B.owned(k));
    if (!have) { if (rows.badge) { rows.badge.remove(); delete rows.badge; } return; }
    if (!rows.badge) {
      rows.badge = line('p-badge', 'M12 14.5a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM8.7 13.4L7.5 20l4.5-2.4 4.5 2.4-1.2-6.6', B.get(have).name, '', null, { box: 1, end: '' });
      rows.badge.append(H.knob(T('me.p.badge'), !!sku, (on) => { B.show(on ? have : null); paint(); }));
      box.append(rows.badge);
    }
    rows.badge.querySelector('.wk-switch').set(!!sku);
    H.say(rows.badge, T(sku ? 'me.p.badge.on' : 'me.p.badge.off'));
  }

  // ---------- 訪客：看過、按讚、留言過你動態的角色 ----------
  let cast = null, dispose, rosterTurn = 0;
  // A wide screen opens this pane automatically. Load the directory only
  // when there are real visits to show.
  async function directory() {
    if (!ctx.hub().activity()?.visits?.length) return [];
    if (!people) {
      try {
        const m = await import('./friends.mjs');
        if (retired) return null;
        people = m.contacts(ctx);
        showRows = m.showRows;
      } catch { return null; }
    }
    return people.list();
  }
  function visits() {
    dispose?.();
    dispose = null;
    const wrap = $('[data-c="visits"] > div'), f = ctx.hub().activity ? ctx.hub().activity() : H.feed(), by = new Map((cast || []).map((c) => [window.WarmthChars.key(c), c]));
    const list = f ? f.visits.filter((v) => by.has(v.key)) : [];
    if (!list.length) {
      wrap.innerHTML = '<div class="me-empty">' + icon('M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 30, 1.4) + '<p>' + esc(T(f && f.posts ? 'me.v.none' : 'me.v.tip')) + '</p><button type="button" class="me-btn">' + esc(T('me.v.post')) + '</button></div>';
      wrap.querySelector('button').addEventListener('click', (e) => W.go('Moments.dc.html', e.currentTarget));
      return;
    }
    dispose = showRows(ctx, wrap, list, (v) => {
      const c = by.get(v.key), b = document.createElement('button');
      b.type = 'button'; b.className = 'me-frow';
      b.innerHTML = '<span class="me-face"></span><span><b></b><small></small></span>' + H.CHEV;
      people.face(b.querySelector('.me-face'), c);
      b.querySelector('b').textContent = ctx.nameOf(c);
      b.querySelector('small').textContent = [v.see && T('me.v.see', { n: v.see }), v.like && T('me.v.like', { n: v.like }), v.cm && T('me.v.cm', { n: v.cm })].filter(Boolean).join(T('me.sep'));
      b.addEventListener('click', () => ctx.open('friends', 'id:' + c.id));
      return b;
    });
  }

  // ---------- 改資料：列的下面展開一格，存好就收起來 ----------
  function close() { if (form) form.remove(); if (open) rows[open].setAttribute('aria-expanded', 'false'); form = null; open = ''; }
  function tap(k) {
    if (k === 'avatar') { window.WarmthAvatar.sheet({ src: photo, done: (s) => { photo = s; paint(); ctx.hub().load(); } }); return; }
    if (k === 'works') { page(rows.works); return; }
    const was = open;
    close();
    if (was === k || busy) return;
    open = k;
    rows[k].setAttribute('aria-expanded', 'true');
    form = document.createElement(k === 'bg' ? 'div' : 'form');
    form.className = 'me-form';
    rows[k].after(form);
    if (k === 'bg') swatches(); else field(k);
  }
  function field(k) {
    const lim = (data && data.limits) || {}, max = k === 'name' ? 24 : k === 'handle' ? 16 : lim.bio || 80;
    const old = k === 'name' ? who().name : k === 'handle' ? data.account.handle.replace(/^@/, '') : data.space.bio || '';
    form.innerHTML = (k === 'bio' ? '<textarea class="wk-input" rows="3"></textarea>' : '<input class="wk-input" type="text"' + (k === 'handle' ? ' autocapitalize="none" spellcheck="false"' : '') + ' autocomplete="off" enterkeyhint="done">') +
      '<p class="n"></p><p role="alert"></p><div class="me-act"><button type="button" class="me-btn">' + esc(T('me.p.cancel')) + '</button><button type="submit" class="me-btn p">' + esc(T('me.p.save')) + '</button></div>';
    const f = form, input = f.querySelector('.wk-input'), [note, err] = f.querySelectorAll('p'), [no, ok] = f.querySelectorAll('button');
    input.setAttribute('aria-label', T('me.p.' + k));
    if (k === 'bio') input.placeholder = T('me.p.bio.ph');
    input.value = old;
    const check = () => {
      const v = input.value.trim(), n = size(v);
      note.textContent = k === 'handle' ? T('me.p.handle.s') : n + ' / ' + max;
      ok.disabled = busy || v === old || n > max || (k !== 'bio' && !n);
      note.classList.toggle('n', n <= max);
    };
    input.addEventListener('input', () => { err.textContent = ''; check(); });
    no.addEventListener('click', () => { close(); rows[k].focus({ preventScroll: true }); });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (ok.disabled) return;
      busy = true; check(); err.textContent = '';
      let res = null;
      try { res = await (k === 'name' ? rename : put)(k === 'name' ? input.value.trim() : { [k]: input.value.trim() }); } catch (x) { err.textContent = T('me.p.bad', { e: why(x) }); }
      busy = false;
      if (!res) { if (f === form) check(); return; }
      if (f === form) { close(); rows[k].focus({ preventScroll: true }); }
      W.toast(T('me.p.saved'));
    });
    check();
    input.focus({ preventScroll: true });
    f.scrollIntoView({ block: 'nearest' });
  }
  const why = (e) => (e && e.message) || T('me.p.fail');
  /** 存名片。別處先改過：抓最新的 rev，畫面換成新的，這次的字還留在格子裡，再按一次儲存 */
  async function put(patch) {
    try {
      const r = await W.api('/api/an/space', { body: Object.assign({ rev: data.space.rev }, patch) });
      if (r && r.help) help(r.help);
      await load();
      return true;
    } catch (e) {
      if (e && e.status === 409) await load();
      throw e;
    }
  }
  /** 名字跟著目前的身份；主身份同時是帳號的名字。角色叫你的名字原本跟暱稱一樣時一起改 */
  async function rename(v) {
    const me = H.identity(), top = H.host(), Y = top.YWIdn;
    if (me.id) await Y.rpc('update', { p_id: me.id, p_patch: { nickname: v } });
    if (!me.id || me.main) {
      const I = top.YowenID, P = I && I.provider ? await I.provider() : null;
      if (P && P.updateProfile && I.status().signedIn) await P.updateProfile({ nick: v });
      const p = H.json('warmth.profile') || {};
      try { localStorage.setItem('warmth.profile', JSON.stringify(Object.assign(p, { name: v }))); } catch (e) { /* 帳號那邊已經存好 */ }
    }
    const u = ((await W.api('/api/home/summary?view=identity')) || {}).user || {};
    await W.api('/api/user', { method: 'PUT', body: Object.assign({ name: v }, !u.nickname || u.nickname === u.name || u.nickname === me.name ? { nickname: v } : {}) });
    try { top.dispatchEvent(new top.Event('yw-user-changed')); } catch (e) { /* 單獨開這一頁 */ }
    await load();
    return true;
  }
  function swatches() {
    const sp = data.space, c = sp.cover, list = [['auto', T('me.p.auto')]].concat((data.palettes || []).map((p, i) => ['c' + i, p.name]), sp.photo ? [['photo', T('me.p.photo')]] : [], [['new', T('me.p.pick')]]);
    const now = c.kind === 'image' ? 'photo' : c.kind === 'color' ? 'c' + c.i : 'auto';
    const wrap = document.createElement('div'), err = document.createElement('p');
    wrap.className = 'me-sws'; err.setAttribute('role', 'alert');
    for (const [id, name] of list) {
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('aria-label', name); b.title = name;
      if (id === 'new') b.innerHTML = icon(PLUS, 20, 1.8);
      else {
        b.setAttribute('aria-pressed', String(id === now)); b.classList.add('me-cover');
        cover(b, id === 'auto' ? null : id === 'photo' ? { kind: 'image', url: sp.photo } : { kind: 'color', i: +id.slice(1) });
      }
      b.addEventListener('click', async () => {
        if (busy) return;
        busy = true; err.textContent = '';
        try {
          const url = id === 'new' ? await choose() : sp.photo;
          if (id !== 'new' || url) { await put({ cover: id === 'auto' ? { kind: 'auto' } : id[0] === 'c' ? { kind: 'color', i: +id.slice(1) } : { kind: 'image', url } }); W.toast(T('me.p.saved')); }
        } catch (e) { err.textContent = T('me.p.bad', { e: why(e) }); }
        busy = false;
        if (open === 'bg' && !err.textContent) { form.replaceChildren(); swatches(); }
      });
      wrap.append(b);
    }
    form.replaceChildren(wrap, err);
  }
  /** 選一張照片，縮到長邊 1600px 再上傳；取消回空字串 */
  async function choose() {
    const file = await new Promise((ok) => {
      const i = document.createElement('input');
      i.type = 'file'; i.accept = 'image/*'; i.hidden = true;
      const end = (f) => { i.remove(); ok(f); };
      i.addEventListener('change', () => end(i.files[0] || null)); i.addEventListener('cancel', () => end(null));
      document.body.append(i); i.click();
    });
    if (!file) return '';
    const src = URL.createObjectURL(file), im = new Image();
    try {
      im.src = src;
      try { await im.decode(); } catch (e) { throw new Error(T('me.p.badimg')); }
      const k = Math.min(1, LONG / Math.max(im.naturalWidth, im.naturalHeight, 1)), cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(im.naturalWidth * k)); cv.height = Math.max(1, Math.round(im.naturalHeight * k));
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
      const blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', .86));
      if (!blob) throw new Error(T('me.p.badimg'));
      const fd = new FormData();
      fd.append('file', new File([blob], 'cover.jpg', { type: 'image/jpeg' }));
      const r = await (W.host && W.host.fetch ? W.host.fetch('/api/upload', { method: 'POST', body: fd }) : fetch('/api/upload', { method: 'POST', body: fd })), j = await r.json().catch(() => null);
      if (!r.ok || !j || !j.url) throw new Error((j && j.error) || T('me.p.badimg'));
      return j.url;
    } finally { URL.revokeObjectURL(src); }
  }
  /** 簽名裡寫到很難熬的事：照樣存好，旁邊放真人的求助電話 */
  function help(list) {
    const old = $('.me-help'); if (old) old.remove();
    if (!Array.isArray(list) || !list.length) return;
    const s = document.createElement('section');
    s.className = 'gc me-help'; s.setAttribute('role', 'alert');
    s.innerHTML = '<div class="me-gt"><b>' + esc(T('me.help.t')) + '</b><button type="button" class="hit" aria-label="' + esc(T('me.p.cancel')) + '">' + icon(CROSS, 16, 2) + '</button></div><p>' + esc(T('me.help.s')) + '</p>' +
      list.map((r) => '<a class="me-frow" href="tel:' + esc(String(r.phone).split(/[／/]/)[0]) + '"><span><b>' + esc(r.name) + '</b><small>' + esc(r.note || '') + '</small></span><span class="me-val">' + esc(r.phone) + '</span></a>').join('');
    s.querySelector('button').addEventListener('click', () => s.remove());
    box.before(s);
  }

  /** ANGEL.NET 的完整主頁（興趣、置頂、作品集在那邊改） */
  function page(from) {
    try { sessionStorage.setItem('an:open', JSON.stringify({ account: 'me', t: Date.now(), owner: W.draftOwner() })); } catch (e) { /* 會停在動態，點自己的頭像一樣進得去 */ }
    W.go('Angel.html', from);
  }
  async function load() {
    if (retired) return;
    const t = ++turn;
    if (!W.live) { paint(); return; }
    const stamp = ++rosterTurn;
    const [sp, me, l] = await Promise.all([W.api('/api/an/space?view=card').catch(() => null), window.WarmthAvatar.profile(), directory()]);
    if (t !== turn) return;
    bad = !(sp && sp.account && sp.space);
    if (!bad) { data = sp; ctx.hub().space(sp); }
    if (me.src || !photo) photo = me.src || '';
    if (stamp === rosterTurn && l) cast = l;
    paint();
  }
  window.addEventListener('warmth-badge', paint);
  if (W.onOwnerChange) W.onOwnerChange(() => {
    retired = true;
    ++turn;
    dispose?.();
    data = cast = null;
    photo = '';
    close();
    window.removeEventListener('warmth-badge', paint);
    el.replaceChildren();
  });
  data = ctx.hub().space() || null;
  paint();

  return {
    async refreshContacts() {
      const stamp = ++rosterTurn, next = await directory();
      if (retired || stamp !== rosterTurn || !next) return;
      cast = next;
      visits();
    },
    async show(part) {
      await load();
      if (!retired && part === 'visits') $('[data-c="visits"]').scrollIntoView({ block: ctx.wide() ? 'start' : 'center' });
    },
    back() { if (!open) return false; close(); return true; }
  };
}
