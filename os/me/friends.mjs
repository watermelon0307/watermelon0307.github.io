/* 我的 → 好友與關係：好友（權限在點開的小面板裡）、分組、黑名單
   名單是 App 裡真的角色；分組和聊天列表共用一份（yw-quick-core.js），主動找你的權限和「主動訊息」那一頁共用一份（/api/proactive）。 */
const PLUS = 'M12 5v14M5 12h14', BIN = 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5';
const LOOK = 'M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l4 4', PEOPLE = 'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.8 19.5a6.2 6.2 0 0 1 12.4 0M15.8 4.9a3.5 3.5 0 0 1 0 6.3M18 13.9a6.2 6.2 0 0 1 3.2 5.6';
const QUICK = [
  ['msg', 'M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 3.5V17A2.5 2.5 0 0 1 4 14.5z'],
  ['life', 'M6 3.5h8l4 4v13H6zM14 3.5v4h4M9 12h6M9 15.5h6'],
  ['set', 'M5 8h8M17 8h2M5 16h2M11 16h8M15 8a2 2 0 1 0 0-.01M9 16a2 2 0 1 0 0-.01']
];
const COLORS = ['#A9B8F0', '#E7A8B8', '#8FCFC4', '#E3C68C', '#B9A7E0', '#9CC7E8', '#E9B08F', '#A8CF9A'], MOST = 12, LONG = 8;

export function mount(el, ctx) {
  const { W, H, T } = ctx, { esc, icon, line } = H, C = window.WarmthChars;
  const Q = () => { try { return H.host().YWQuick || null; } catch (e) { return null; } };
  let tab = 'all', q = '', list = null, turn = 0, pro = null, at = null, wrap = null, sheet = null, edit = '';

  el.innerHTML = '<div class="wk-seg me-seg" role="tablist" data-wk-capsule="me-f">' + ['all', 'group', 'black'].map((k) => '<button type="button" role="tab" data-t="' + k + '">' + esc(T('me.f.' + k)) + '</button>').join('') + '</div>' +
    '<label class="sh-search">' + icon(LOOK, 17, 2) + '<input type="search" autocomplete="off" enterkeyhint="search" placeholder="' + esc(T('me.f.find')) + '" aria-label="' + esc(T('me.f.find')) + '"></label><div class="me-fbox"></div>';
  const $ = (s) => el.querySelector(s), box = $('.me-fbox'), input = $('.sh-search input');
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b && b.dataset.t !== tab) { tab = b.dataset.t; edit = ''; draw(); } });
  input.addEventListener('input', () => { q = input.value.trim(); draw(); });

  const blocked = (c) => !!(c.data && c.data.blocked), friends = () => (list || []).filter((c) => !blocked(c));
  const grp = (c) => { const K = Q(); return K ? K.char(c.id).grp || '' : ''; };
  const groups = () => { const K = Q(); return K ? K.groups().map((g) => g.slice()) : []; };
  const btn = (cls, text, run) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text; if (run) b.addEventListener('click', () => run(b)); return b; };
  const card = (...kids) => { const n = document.createElement('div'); n.className = 'gc'; n.append(...kids); return n; };
  const empty = (d, text, more) => { const n = document.createElement('div'); n.className = 'me-empty'; n.innerHTML = icon(d, 30, 1.4) + '<p>' + esc(text) + '</p>'; if (more) n.append(more); return card(n); };

  function person(c, sub, end) {
    const b = document.createElement(end ? 'div' : 'button');
    if (!end) b.type = 'button';
    b.className = 'me-frow'; b.dataset.id = c.id;
    b.innerHTML = '<span class="me-face"></span><span><b></b><small></small></span>' + (end ? '' : H.CHEV);
    ctx.face(b.querySelector('.me-face'), c);
    b.querySelector('b').textContent = ctx.nameOf(c);
    const s = b.querySelector('small');
    if (sub) s.textContent = sub; else s.remove();
    if (end) b.append(end); else b.addEventListener('click', () => detail(c));
    return b;
  }

  function draw() {
    W.root().querySelector('#stmain').dataset.fr = tab;   // 下面「封鎖紀錄」那一列只在黑名單出現
    for (const b of el.querySelectorAll('[data-t]')) b.setAttribute('aria-selected', String(b.dataset.t === tab));
    $('.sh-search').hidden = tab !== 'all' || friends().length < 7;
    if (!list) { box.replaceChildren(turn < 0 ? empty(PEOPLE, T('me.f.fail'), btn('me-btn', T('me.retry'), () => load())) : empty(PEOPLE, T('me.load'))); return; }
    box.replaceChildren(...(tab === 'group' ? drawGroups() : tab === 'black' ? drawBlack() : drawAll()));
  }
  function drawAll() {
    const all = friends(), K = Q(), hit = all.filter((c) => !q || (K ? K.match(c.id, c.name, q) : c.name.includes(q)));
    if (!all.length) return [empty(PEOPLE, T('me.f.none'), btn('me-btn p', T('me.f.new'), (b) => W.go('Create.html', b)))];
    const out = [hit.length ? card(...hit.map((c) => person(c, [String((c.data && c.data.relation) || '').slice(0, 16), grp(c)].filter(Boolean).join(' · ')))) : empty(PEOPLE, T('me.f.nofind'))];
    out.push(card(
      line('f-perm', 'M12 3l7 3v5.5c0 4.5-3 7.8-7 9.5-4-1.7-7-5-7-9.5V6zM9.5 12l2 2 3.5-3.8', T('me.f.perm'), T('me.r.init.s'), (b) => W.go('Proactive.html', b)),
      line('f-new', 'M10 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3.5 19.5a6.5 6.5 0 0 1 13 0M19 8v6M16 11h6', T('me.f.new'), '', (b) => W.go('Create.html', b))
    ));
    return out;
  }
  function drawBlack() {
    const l = (list || []).filter(blocked);
    if (!l.length) return [empty('M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM6 6l12 12', T('me.f.noblack'))];
    return [card(...l.map((c) => person(c, '', btn('me-btn', T('me.f.unblock'), () => block(c, false)))))];
  }

  // ---------- 分組：點名稱改名與換色，點成員開小面板 ----------
  function drawGroups() {
    const g = groups(), all = friends(), out = [];
    const chips = (l) => { const n = document.createElement('div'); n.className = 'me-gm'; n.append(...l.map((c) => { const b = btn('', '', () => detail(c)); b.innerHTML = '<span class="me-face"></span><span></span>'; ctx.face(b.firstChild, c); b.lastChild.textContent = ctx.nameOf(c); return b; })); return n; };
    for (const [name, color] of g) {
      const l = all.filter((c) => grp(c) === name), head = document.createElement('button');
      head.type = 'button'; head.className = 'me-gh'; head.setAttribute('aria-expanded', String(edit === name));
      head.innerHTML = '<i></i><b></b><small></small>' + icon('M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5zM13.5 7l3 3', 16);
      head.firstChild.style.background = Q().hex(color) || COLORS[0];
      head.children[1].textContent = name; head.children[2].textContent = l.length ? T('me.g.n', { n: l.length }) : T('me.g.none');
      head.addEventListener('click', () => { edit = edit === name ? '' : name; draw(); });
      const n = card(head);
      if (edit === name) n.append(groupForm(g, name, color, l));
      if (l.length) n.append(chips(l));
      out.push(n);
    }
    const rest = all.filter((c) => !g.some((x) => x[0] === grp(c)));
    if (rest.length) { const h = document.createElement('div'); h.className = 'me-gh'; h.innerHTML = '<i></i><b></b><small></small>'; h.children[1].textContent = T('me.g.no'); h.children[2].textContent = T('me.g.n', { n: rest.length }); out.push(card(h, chips(rest))); }
    if (g.length < MOST) {
      if (edit === '+') out.push(card(groupForm(g, '', COLORS[g.length % COLORS.length], [])));
      else { const b = line('g-new', PLUS, T('me.g.new'), '', () => { edit = '+'; draw(); const i = box.querySelector('.me-form input'); if (i) i.focus(); }, { end: '' }); out.push(card(b)); }
    }
    return out;
  }
  function groupForm(g, name, color, members) {
    const f = document.createElement('form');
    f.className = 'me-form me-gf';
    f.innerHTML = '<input class="wk-input" type="text" maxlength="' + LONG + '" autocomplete="off" enterkeyhint="done"><div class="me-dots" role="group"></div><p role="alert"></p><div class="me-act"><button type="submit" class="me-btn p">' + esc(T('me.p.save')) + '</button></div>';
    const i = f.querySelector('input'), dots = f.querySelector('.me-dots'), err = f.querySelector('p'), act = f.querySelector('.me-act');
    let pick = (Q().hex(color) || COLORS[0]).toUpperCase();
    i.value = name; i.setAttribute('aria-label', T('me.g.name')); i.placeholder = T('me.g.name');
    for (const c of COLORS.includes(pick) ? COLORS : [pick, ...COLORS]) {
      const b = btn('', '', () => { pick = c; for (const x of dots.children) x.setAttribute('aria-pressed', String(x === b)); });
      b.style.setProperty('--c', c); b.setAttribute('aria-label', c); b.setAttribute('aria-pressed', String(c === pick)); dots.append(b);
    }
    act.prepend(btn('me-btn', T('me.p.cancel'), () => { edit = ''; draw(); }));
    if (name && g.length > 1) act.prepend(btn('me-btn bad', T('me.g.del'), () => {
      const K = Q(), was = members.map((c) => c.id);
      K.setCfg({ groups: g.filter((x) => x[0] !== name) }, T('me.g.gone', { n: name }));
      for (const id of was) K.setChar(id, { grp: '' });
      edit = ''; draw();
      ctx.snack(T('me.g.gone', { n: name }), T('me.f.undo'), () => { K.setCfg({ groups: g }); for (const id of was) K.setChar(id, { grp: name }); draw(); });
    }));
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = Q().cut(i.value.trim(), LONG), K = Q();
      if (!v) { i.focus(); return; }
      if (g.some((x) => x[0] === v && x[0] !== name)) { err.textContent = T('me.g.dup'); return; }
      const next = name ? g.map((x) => (x[0] === name ? [v, pick] : x)) : g.concat([[v, pick]]);
      if (!K.setCfg({ groups: next }, T('me.f.group'))) { err.textContent = T('me.r.nosave'); return; }
      if (name && v !== name) for (const c of list || []) if (grp(c) === name) K.setChar(c.id, { grp: v });
      edit = ''; draw();
    });
    return f;
  }

  // ---------- 點一位好友：傳訊息、檔案、設定、權限、分組、黑名單 ----------
  function detail(c) {
    if (!wrap) {
      wrap = document.createElement('div'); wrap.className = 'ms'; wrap.hidden = true;
      document.body.append(wrap);
      sheet = W.ui.sheet(wrap, { prefix: 'ms', exitMs: 220 });
      wrap.addEventListener('click', (e) => { if (e.target.dataset && e.target.dataset.a === 'close') shut(); });
      wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); shut(); } });
    }
    at = c;
    const name = ctx.nameOf(c);
    sheet.open('<div class="ms-h"><span class="me-face"></span><h3>' + esc(name) + '</h3></div><div class="ms-quick">' + QUICK.map(([k, d]) => '<button type="button" data-q="' + k + '">' + icon(d, 21) + '<span>' + esc(T('me.f.' + k)) + '</span></button>').join('') + '</div><div class="gc ms-perm"></div><p class="ms-note"></p><div class="ms-g"></div><div class="ms-b"></div>', '', name);
    ctx.face(wrap.querySelector('.ms-h .me-face'), c);
    wrap.querySelector('.ms-quick').addEventListener('click', (e) => { const b = e.target.closest('[data-q]'); if (b) quick(b.dataset.q, c, b); });
    perms(c); chips(c); foot(c, false);
    proactive().then(() => { if (at === c) perms(c); });
  }
  function shut() { if (!at) return false; at = null; sheet.close(); return true; }
  async function quick(k, c, b) {
    if (k === 'msg') {
      let id = '';
      try { const l = await W.api('/api/conversations'); id = ((Array.isArray(l) ? l : []).find((x) => x && x.type === 'direct' && (x.members || [])[0] === c.id) || {}).id || ''; } catch (e) { id = ''; }
      shut();
      const I = H.host().WarmthIsland;
      if (id && I && I.openConv) { I.openConv(id); return; }
      try { if (id) sessionStorage.setItem('wos.openConv', id); } catch (e) { /* 會停在聊天列表 */ }
      W.go('Main.dc.html');
      return;
    }
    try {
      if (k === 'life') sessionStorage.setItem('warmth.life.char', c.id);
      else sessionStorage.setItem('warmth.charset.open', JSON.stringify({ id: c.id, t: Date.now(), owner: W.draftOwner() }));
    } catch (e) { /* 會停在清單，再點一次就到 */ }
    shut();
    W.go(k === 'life' ? 'LifeFile.html' : 'Create.html');
  }
  const proactive = async () => { try { pro = await W.api('/api/proactive'); } catch (e) { pro = null; } };
  /** 開關寫回「主動訊息」那一份；「顯示 TA 的動態」和朋友圈的「不看 TA」同一個 */
  function perms(c) {
    const p = pro && (pro.chars || []).find((x) => x.id === c.id), key = C.key(c), host = wrap.querySelector('.ms-perm'), note = wrap.querySelector('.ms-note');
    const put = async (patch) => { try { await W.api('/api/proactive', { method: 'PUT', body: { chars: [Object.assign({ id: c.id }, patch)] } }); } catch (e) { W.toast(T('me.p.bad', { e: e.message })); return false; } await proactive(); if (at === c) perms(c); ctx.row('initpolicy').load(); };
    const rows = p ? [['msg', p.allow, (on) => put({ allow: on })]].concat(p.allow ? [['call', !p.callOff, (on) => put({ callOff: !on })], ['video', !p.videoOff && !p.callOff, (on) => put(on ? { videoOff: false, callOff: false } : { videoOff: true })]] : []) : [];
    rows.push(['feed', !((H.json('warmth.moments') || {}).muted || {})[key], (on) => mute(key, !on)]);
    host.replaceChildren(...rows.map(([k, on, run]) => {
      const n = document.createElement('div'), s = document.createElement('span');
      n.className = 'ms-sw'; n.dataset.p = k; s.textContent = T('me.f.p.' + k); n.append(s, H.knob(s.textContent, on, run));
      return n;
    }));
    note.textContent = pro && pro.mode === 'none' ? T('me.f.hid') : '';
  }
  /** 朋友圈開著（或收在背景）時由它自己改，免得它之後用舊的整份蓋回來 */
  function mute(key, on) {
    try {
      for (const f of H.host().document.querySelectorAll('iframe')) if (/\/Moments\.dc\.html/.test(f.src)) {
        const w = f.contentWindow, I = w && w.WOS && w.WOS.instance && w.WOS.instance();
        if (I && I.setData) { I.setData((d) => Object.assign({}, d, { muted: Object.assign({}, d.muted, { [key]: on }) })); return true; }
      }
    } catch (e) { /* 直接寫 */ }
    const m = H.json('warmth.moments');
    if (!m) return false;
    try { localStorage.setItem('warmth.moments', JSON.stringify(Object.assign(m, { muted: Object.assign({}, m.muted, { [key]: on }) }))); return true; } catch (e) { W.toast(T('me.r.nosave')); return false; }
  }
  function chips(c) {
    const host = wrap.querySelector('.ms-g'), g = groups(), now = grp(c);
    if (!g.length) return;
    host.innerHTML = '<p class="ms-k">' + esc(T('me.f.group')) + '</p><div class="ms-chips" role="group"></div>';
    host.lastChild.append(...g.map(([n]) => { const b = btn('', n, () => { Q().setChar(c.id, { grp: grp(c) === n ? '' : n }, n); chips(c); draw(); }); b.setAttribute('aria-pressed', String(n === now)); return b; }));
  }
  function foot(c, ask) {
    const host = wrap.querySelector('.ms-b');
    if (!ask) { host.replaceChildren(btn('me-btn ' + (blocked(c) ? '' : 'bad'), T(blocked(c) ? 'me.f.unblock' : 'me.f.block'), () => (blocked(c) ? (shut(), block(c, false)) : foot(c, true)))); return; }
    const p = document.createElement('p'), act = document.createElement('div');
    p.textContent = T('me.f.ask', { n: ctx.nameOf(c) }); act.className = 'ms-two';
    act.append(btn('me-btn', T('me.p.cancel'), () => foot(c, false)), btn('me-btn bad', T('me.f.block'), () => { shut(); block(c, true); }));
    host.replaceChildren(p, act);
    act.lastChild.focus();
    host.scrollIntoView({ block: 'nearest' });
  }
  async function block(c, on, quiet) {
    try { await C.block(c, on); } catch (e) { W.toast(T('me.p.bad', { e: e.message })); return; }
    await load();
    ctx.hub().load();
    if (!quiet) ctx.snack(T(on ? 'me.f.in' : 'me.f.out', { n: ctx.nameOf(c) }), T('me.f.undo'), () => block(c, !on, true));
  }

  async function load() {
    const t = turn = Math.max(0, turn) + 1, l = await C.list();
    if (t !== turn) return;
    if (l) list = l; else if (!list) turn = -1;
    draw();
  }
  C.on(load);
  const K0 = Q();
  if (K0 && K0.on) W.bindHost(() => K0.on(() => { if (!edit) draw(); }));
  if (W.onOwnerChange) W.onOwnerChange(() => { list = pro = null; edit = ''; shut(); load(); });
  draw();

  return {
    async show(part) {
      if (part && part.startsWith('id:')) tab = 'all'; else if (part !== null) tab = /^(group|black)$/.test(part) ? part : 'all';
      if (part !== null) { edit = ''; q = input.value = ''; }
      await load();
      if (part && part.startsWith('id:')) { const c = (list || []).find((x) => x.id === part.slice(3)); if (c) detail(c); }
    },
    back() { if (shut()) return true; if (edit) { edit = ''; draw(); return true; } return false; }
  };
}
