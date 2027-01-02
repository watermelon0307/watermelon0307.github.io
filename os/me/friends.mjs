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

// One read-only directory for the visitors pane and the friends pane. Never
// store pictures, role biographies or cross-account revision tokens on disk.
let directory;
export function contacts(ctx) {
  if (!directory) directory = createDirectory(ctx);
  return directory;
}

function createDirectory(ctx) {
  const { W } = ctx;
  let visible = !W.onVisibility, closed = false, rows = null, revision = '';
  let request, images, frame = 0;
  const pending = new Map(), cards = new WeakMap();
  const observer = window.IntersectionObserver && new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!target.isConnected) { forget(target); continue; }
      if (!isIntersecting) { pending.delete(target); continue; }
      queue(target);
    }
  }, { rootMargin: '140px' });

  function forget(el) {
    observer?.unobserve(el);
    pending.delete(el);
    cards.delete(el);
    el.removeAttribute('data-contact-picture');
  }
  function release(host) {
    for (const el of host.querySelectorAll('[data-contact-picture]')) forget(el);
  }
  function queue(el) {
    const row = cards.get(el);
    if (!row || closed || !visible) return;
    pending.set(el, row);
    if (!frame && !images) frame = requestAnimationFrame(flush);
  }
  function face(el, c, shown) {
    if (closed) return;
    ctx.face(el, c, shown);
    if (!c.deferred) return;
    cards.set(el, c);
    el.setAttribute('data-contact-picture', '');
    if (observer) { if (visible) observer.observe(el); }
    else queue(el);
  }
  async function flush() {
    frame = 0;
    if (closed || !visible || !pending.size || images) return;
    const batch = [], ids = new Set();
    for (const [el, row] of pending) {
      pending.delete(el);
      if (!el.isConnected || cards.get(el) !== row) continue;
      batch.push([el, row]);
      ids.add(row.id);
      if (ids.size >= 24) break;
    }
    if (!ids.size) return;
    const ctrl = images = new AbortController();
    const query = new URLSearchParams({ view: 'friend-cards', since: revision });
    for (const id of ids) query.append('avatar', id);
    try {
      const result = await W.api('/api/characters?' + query, { signal: ctrl.signal });
      if (images !== ctrl || !Array.isArray(result)) return;
      const byId = new Map(result.map(c => [c.id, c.avatar]));
      for (const [el, row] of batch) {
        if (cards.get(el) !== row || !el.isConnected) continue;
        forget(el);
        const avatar = byId.get(row.id);
        if (avatar) ctx.face(el, { ...row, avatar });
      }
    } catch { /* Retain initials, never replace the whole list on an image error. */ }
    finally {
      if (images === ctrl) {
        images = null;
        if (visible && pending.size && !frame) frame = requestAnimationFrame(flush);
      }
    }
  }
  function cancelPictures() {
    cancelAnimationFrame(frame);
    frame = 0;
    pending.clear();
    images?.abort();
    images = null;
  }
  function cancel() {
    request?.ctrl.abort();
    request = null;
    cancelPictures();
  }
  W.onVisibility?.(on => {
    visible = on;
    if (!on) { cancel(); observer?.disconnect(); return; }
    for (const el of document.querySelectorAll('[data-contact-picture]')) {
      if (observer) observer.observe(el);
      else queue(el);
    }
  });
  W.onOwnerChange?.(() => {
    closed = true;
    cancel();
    observer?.disconnect();
    rows = null;
    revision = '';
  });

  async function list() {
    if (!visible || closed || !W.live) return null;
    if (request) return request.promise;
    const ctrl = new AbortController();
    const url = '/api/characters?view=friend-cards' + (revision ? '&since=' + encodeURIComponent(revision) : '');
    const promise = W.api(url, { signal: ctrl.signal }).then(result => {
      if (ctrl.signal.aborted || closed || !result) return null;
      if (result.unchanged && result.revision === revision) return rows;
      if (Array.isArray(result)) {
        // A previous engine may ignore view=. Immediately discard unused data.
        const seen = new Set(), next = [];
        for (const c of result) {
          if (!c?.id || !c.name || c.kind === 'npc') continue;
          const key = window.WarmthChars.key(c);
          if (seen.has(key)) continue;
          seen.add(key);
          next.push({ id: c.id, name: c.name, avatar: c.avatar,
            data: { blocked: !!c.data?.blocked, relation: c.data?.relation } });
        }
        rows = next;
        revision = '';
      } else {
        if (!Array.isArray(result.rows) || !result.revision) return null;
        rows = result.rows;
        revision = result.revision;
      }
      cancelPictures();
      return rows;
    }).catch(() => null).finally(() => { if (request?.ctrl === ctrl) request = null; });
    request = { ctrl, promise };
    return promise;
  }
  W.on?.(ev => {
    if (ev?.type === 'refresh' && (!ev.scope || /^(all$|characters?($|:))/.test(ev.scope))) {
      request?.ctrl.abort();
      request = null;
    }
  });
  return { list, face, release };
}
// #stmain owns the native scroll. Keep the focused button until focus moves,
// and keep its DOM position relative to neighboring rows (including on Tab).
export function showRows(ctx, host, items, makeRow) {
  const people = contacts(ctx);
  if (items.length <= 42) {
    host.replaceChildren(...items.map(makeRow));
    return () => people.release(host);
  }
  const sc = ctx.W.root().querySelector('#stmain'), slots = new Map();
  let active = !ctx.W.onVisibility, stopped = false, frame = 0, step = 60;
  host.replaceChildren();
  host.classList.add('me-window');
  host.setAttribute('role', 'list');
  host.style.height = (items.length * step) + 'px';
  const limit = n => Math.max(0, Math.min(items.length - 1, n));
  const selected = el => el?.closest?.('.me-slot');
  const sync = () => {
    if (stopped || !active || frame) return;
    frame = requestAnimationFrame(paint);
  };
  const size = window.ResizeObserver && new ResizeObserver(changes => {
    if (!active || stopped) return;
    let next = step;
    for (const entry of changes) {
      if (entry.target !== host && entry.target !== sc)
        next = Math.max(next, Math.ceil(entry.contentRect.height));
    }
    if (next !== step) {
      step = next;
      host.style.height = (items.length * step) + 'px';
      for (const [i, slot] of slots) slot.style.top = (i * step) + 'px';
    }
    sync();
  });
  function add(i) {
    if (slots.has(i)) return slots.get(i);
    const slot = document.createElement('div');
    slot.className = 'me-slot';
    slot.dataset.index = i;
    slot.style.top = (i * step) + 'px';
    slot.setAttribute('role', 'listitem');
    slot.setAttribute('aria-posinset', i + 1);
    slot.setAttribute('aria-setsize', items.length);
    slot.append(makeRow(items[i]));
    let next = null;
    for (let el = host.lastElementChild; el && Number(el.dataset.index) > i; el = el.previousElementSibling) next = el;
    host.insertBefore(slot, next);
    slots.set(i, slot);
    size?.observe(slot);
    return slot;
  }
  function paint() {
    frame = 0;
    if (stopped || !active || !host.isConnected || !host.clientWidth) return;
    const y = sc.getBoundingClientRect().top - host.getBoundingClientRect().top;
    const start = limit(Math.floor(y / step) - 6), end = limit(Math.ceil((y + sc.clientHeight) / step) + 6);
    const focused = selected(document.activeElement);
    for (const [i, slot] of slots) {
      if ((i >= start && i <= end) || slot === focused) continue;
      size?.unobserve(slot);
      people.release(slot);
      slot.remove();
      slots.delete(i);
    }
    for (let i = start; i <= end; i++) add(i);
  }
  function navigate(event) {
    if (event.metaKey || event.altKey || event.ctrlKey || event.isComposing) return;
    const focus = selected(event.target);
    if (!focus || !host.contains(focus)) return;
    const i = Number(focus.dataset.index);
    let next;
    switch (event.key) {
      case 'Home': next = 0; break;
      case 'End': next = items.length - 1; break;
      case 'ArrowUp': next = i - 1; break;
      case 'ArrowDown': next = i + 1; break;
      case 'Tab':
        next = i + (event.shiftKey ? -1 : 1);
        if (next !== limit(next) || slots.has(next)) return;
        break;
      default: return;
    }
    const b = add(limit(next)).querySelector('button');
    if (!b) return;
    event.preventDefault();
    b.focus({ preventScroll: true });
    b.scrollIntoView({ block: 'nearest' });
    sync();
  }
  const off = ctx.W.onVisibility?.(on => { active = on; if (on) sync(); });
  sc.addEventListener('scroll', sync, { passive: true });
  host.addEventListener('keydown', navigate);
  host.addEventListener('focusout', sync);
  size?.observe(sc);
  size?.observe(host);
  sync();
  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
    off?.();
    sc.removeEventListener('scroll', sync);
    host.removeEventListener('keydown', navigate);
    host.removeEventListener('focusout', sync);
    size?.disconnect();
    people.release(host);
    host.classList.remove('me-window');
    host.removeAttribute('role');
    host.style.removeProperty('height');
    host.replaceChildren();
    slots.clear();
  };
}

export function mount(el, ctx) {
  const people = contacts(ctx);
  let dispose, retired = false;
  function rowsCard(rows, render) {
    const host = card();
    dispose = showRows(ctx, host, rows, render);
    return host;
  }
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

  // Read the same book once per render, including during live filtering.
  // Keep the snapshot local to the rows. Writes always re-read in Quick.
  function directoryView() {
    const api = Q(), book = api?.chars() || {};
    const entry = c => Object.hasOwn(book, c.id) ? api.obj(book[c.id]) : {};
    const name = c => api?.nameOf(c.id, c.name, entry(c)) || c.name;
    return { name, entry, api };
  }
  const starts = new Map();
  let queued = false, dirty = false, visible = !W.onVisibility;
  function person(c, sub, end, shown = ctx.nameOf(c)) {
    const b = document.createElement(end ? 'div' : 'button');
    if (!end) b.type = 'button';
    b.className = 'me-frow'; b.dataset.id = c.id;
    b.innerHTML = '<span class="me-face"></span><span><b></b><small></small></span>' + (end ? '' : H.CHEV);
    people.face(b.querySelector('.me-face'), c, shown);
    b.querySelector('b').textContent = shown;
    const s = b.querySelector('small');
    if (sub) s.textContent = sub; else s.remove();
    if (end) b.append(end); else b.addEventListener('click', () => detail(c));
    return b;
  }

  function draw() {
    if (retired) return;
    dirty = false;
    dispose?.();
    dispose = null;
    people.release(box);
    W.root().querySelector('#stmain').dataset.fr = tab;   // 下面「封鎖紀錄」那一列只在黑名單出現
    for (const b of el.querySelectorAll('[data-t]')) b.setAttribute('aria-selected', String(b.dataset.t === tab));
    $('.sh-search').hidden = tab !== 'all' || friends().length < 7;
    if (!list) { box.replaceChildren(turn < 0 ? empty(PEOPLE, T('me.f.fail'), btn('me-btn', T('me.retry'), () => load())) : empty(PEOPLE, T('me.load'))); return; }
    box.replaceChildren(...(tab === 'group' ? drawGroups() : tab === 'black' ? drawBlack() : drawAll()));
  }
  function drawAll() {
    const all = friends(), { api, entry, name } = directoryView();
    const hit = !q ? all : all.filter(c => api ? api.match(c.id, c.name, q, entry(c)) : c.name.includes(q));
    if (!all.length) return [empty(PEOPLE, T('me.f.none'), btn('me-btn p', T('me.f.new'), (b) => W.go('Create.html', b)))];
    const out = [hit.length ? rowsCard(hit, c => person(c, [String(c.data?.relation || '').slice(0, 16), entry(c).grp].filter(Boolean).join(' · '), null, name(c))) : empty(PEOPLE, T('me.f.nofind'))];
    out.push(card(
      line('f-perm', 'M12 3l7 3v5.5c0 4.5-3 7.8-7 9.5-4-1.7-7-5-7-9.5V6zM9.5 12l2 2 3.5-3.8', T('me.f.perm'), T('me.r.init.s'), (b) => W.go('Proactive.html', b)),
      line('f-new', 'M10 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3.5 19.5a6.5 6.5 0 0 1 13 0M19 8v6M16 11h6', T('me.f.new'), '', (b) => W.go('Create.html', b))
    ));
    return out;
  }
  function drawBlack() {
    const l = (list || []).filter(blocked);
    if (!l.length) return [empty('M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM6 6l12 12', T('me.f.noblack'))];
    return [rowsCard(l, (c) => person(c, '', btn('me-btn', T('me.f.unblock'), () => block(c, false))))];
  }

  // ---------- 分組：點名稱改名與換色，點成員開小面板 ----------
  function drawGroups() {
    const g = groups(), all = friends(), out = [];
    const view = directoryView();
    const members = new Map(g.map(([name]) => [name, []])), rest = [];
    for (const c of all) (members.get(view.entry(c).grp) || rest).push(c);
    // Names wrap to different widths. Bound each group without guessing
    // chip heights or changing the native scroll container.
    function chips(rows, key) {
      const limit = 24, root = document.createElement('div'), grid = document.createElement('div');
      grid.className = 'me-gm';
      let range, prev, next;
      let first = Math.min(starts.get(key) || 0, Math.floor((rows.length - 1) / limit) * limit);
      function render() {
        const end = Math.min(first + limit, rows.length);
        people.release(grid);
        grid.replaceChildren(...rows.slice(first, end).map(c => {
          const b = btn('', '', () => detail(c)), shown = view.name(c);
          b.innerHTML = '<span class="me-face"></span><span></span>';
          people.face(b.firstChild, c, shown);
          b.lastChild.textContent = shown;
          return b;
        }));
        starts.set(key, first);
        if (!range) return;
        range.textContent = T('me.g.range', { a: first + 1, b: end, n: rows.length });
        prev.disabled = first === 0;
        next.disabled = end === rows.length;
      }
      if (rows.length > limit) {
        const bar = document.createElement('div');
        bar.className = 'me-members';
        bar.setAttribute('role', 'group');
        bar.setAttribute('aria-label', key || T('me.g.no'));
        range = document.createElement('span');
        range.setAttribute('aria-live', 'polite');
        function direction(step, label) {
          const control = btn('', '', () => {
            if (retired || !control.isConnected || control.disabled) return;
            const focused = document.activeElement === control;
            first += step * limit;
            render();
            if (focused && control.disabled) (step < 0 ? next : prev).focus({ preventScroll: true });
          });
          control.innerHTML = icon(step < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7', 17, 2);
          control.setAttribute('aria-label', T(label));
          return control;
        }
        prev = direction(-1, 'me.g.previous');
        next = direction(1, 'me.g.next');
        bar.append(prev, range, next);
        root.append(bar);
      }
      root.append(grid);
      render();
      return root;
    }
    for (const key of starts.keys()) if (key && !members.has(key)) starts.delete(key);
    for (const [name, color] of g) {
      const l = members.get(name), head = document.createElement('button');
      head.type = 'button'; head.className = 'me-gh'; head.setAttribute('aria-expanded', String(edit === name));
      head.innerHTML = '<i></i><b></b><small></small>' + icon('M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5zM13.5 7l3 3', 16);
      head.firstChild.style.background = Q().hex(color) || COLORS[0];
      head.children[1].textContent = name; head.children[2].textContent = l.length ? T('me.g.n', { n: l.length }) : T('me.g.none');
      head.addEventListener('click', () => { edit = edit === name ? '' : name; draw(); });
      const n = card(head);
      if (edit === name) n.append(groupForm(g, name, color));
      if (l.length) n.append(chips(l, name));
      out.push(n);
    }
    if (rest.length) { const h = document.createElement('div'); h.className = 'me-gh'; h.innerHTML = '<i></i><b></b><small></small>'; h.children[1].textContent = T('me.g.no'); h.children[2].textContent = T('me.g.n', { n: rest.length }); out.push(card(h, chips(rest, ''))); }
    if (g.length < MOST) {
      if (edit === '+') out.push(card(groupForm(g, '', COLORS[g.length % COLORS.length])));
      else { const b = line('g-new', PLUS, T('me.g.new'), '', () => { edit = '+'; draw(); const i = box.querySelector('.me-form input'); if (i) i.focus(); }, { end: '' }); out.push(card(b)); }
    }
    return out;
  }
  function groupForm(g, name, color) {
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
      if (retired || !f.isConnected) return;
      let reverse;
      if (!commit(g.filter(x => x[0] !== name), fn => { reverse = fn; })) return;
      edit = ''; draw();
      ctx.snack(T('me.g.gone', { n: name }), reverse ? T('me.f.undo') : '', () => {
        if (retired) return;
        if (!reverse()) W.toast(T('me.g.conflict'));
        if (!edit) draw();
      });
    }));
    function commit(next, capture) {
      const api = Q();
      if (api?.editGroups(g, next, capture)) return true;
      const latest = api?.groups(true);
      err.textContent = T(latest && JSON.stringify(latest) !== JSON.stringify(g) ? 'me.g.conflict' : 'me.r.nosave');
      return false;
    }
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      if (retired || !f.isConnected) return;
      const v = Q().cut(i.value.trim(), LONG);
      if (!v) { i.focus(); return; }
      if (g.some((x) => x[0] === v && x[0] !== name)) { err.textContent = T('me.g.dup'); return; }
      const next = name ? g.map((x) => (x[0] === name ? [v, pick] : x)) : g.concat([[v, pick]]);
      if (!commit(next)) return;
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
    people.release(wrap);
    pro = null;
    at = c;
    const name = ctx.nameOf(c);
    sheet.open('<div class="ms-h"><span class="me-face"></span><h3>' + esc(name) + '</h3></div><div class="ms-quick">' + QUICK.map(([k, d]) => '<button type="button" data-q="' + k + '">' + icon(d, 21) + '<span>' + esc(T('me.f.' + k)) + '</span></button>').join('') + '</div><div class="gc ms-perm"></div><p class="ms-note"></p><div class="ms-g"></div><div class="ms-b"></div>', '', name);
    people.face(wrap.querySelector('.ms-h .me-face'), c);
    wrap.querySelector('.ms-quick').addEventListener('click', (e) => { const b = e.target.closest('[data-q]'); if (b) quick(b.dataset.q, c, b); });
    perms(c); chips(c); foot(c, false);
    proactive(c);
  }
  function shut() {
    if (!at) return false;
    policy?.abort();
    policy = at = pro = null;
    people.release(wrap);
    sheet.close();
    return true;
  }
  async function quick(k, c, b) {
    if (k === 'msg') {
      let id = '';
      try {
        const result = await W.api('/api/characters?view=agent&actor=' + encodeURIComponent(c.id));
        id = result?.conversationId || '';
      } catch { /* 先開聊天列表 */ }
      if (retired || at !== c) return;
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
  const policyURL = c => '/api/proactive?view=friend&actor=' + encodeURIComponent(c.id);
  let policy;
  const saving = new Set();
  async function proactive(c) {
    policy?.abort();
    const ctrl = policy = new AbortController();
    try {
      const prefs = await W.api(policyURL(c), { signal: ctrl.signal });
      if (retired || at !== c || policy !== ctrl || saving.has(c.id)) return;
      pro = prefs;
      perms(c);
    } catch { /* 保留可用的本機設定 */ }
    finally { if (policy === ctrl) policy = null; }
  }
  /** 開關寫回「主動訊息」那一份；「顯示 TA 的動態」和朋友圈的「不看 TA」同一個 */
  function perms(c) {
    const p = pro && (pro.chars || []).find((x) => x.id === c.id), key = C.key(c), host = wrap.querySelector('.ms-perm'), note = wrap.querySelector('.ms-note');
    const put = async (patch) => {
      if (retired || at !== c || saving.has(c.id)) return false;
      saving.add(c.id);
      for (const b of host.querySelectorAll('button')) b.disabled = true;
      try {
        const result = await W.api(policyURL(c), { method: 'PUT', body: { chars: [{ id: c.id, ...patch }] } });
        if (!retired && at?.id === c.id) {
          policy?.abort();
          policy = null;
          pro = result;
          perms(at);
        }
        if (!retired) ctx.row('initpolicy').load();
      } catch (e) {
        if (!retired) W.toast(T('me.p.bad', { e: e.message }));
        return false;
      } finally {
        saving.delete(c.id);
        if (at?.id === c.id) for (const b of host.querySelectorAll('button')) b.disabled = false;
      }
    };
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
    host.lastChild.append(...g.map(([n]) => {
      const b = btn('', n, () => {
        if (retired || at !== c) return;
        if (grp(c) !== now || !Q().moveGroup([c.id], now === n ? '' : n)) W.toast(T('me.g.conflict'));
        chips(c);
        if (!edit) draw();
      });
      b.setAttribute('aria-pressed', String(n === now));
      return b;
    }));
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

  async function load(refresh = false) {
    if (retired) return;
    const t = turn = Math.max(0, turn) + 1, l = await people.list();
    if (retired || t !== turn) return;
    if (refresh && list && (!l || l === list)) return;
    if (l) list = l; else if (!list) turn = -1;
    if (at && !list?.some(c => c.id === at.id && blocked(c) === blocked(at))) shut();
    if (!refresh || !edit) draw();
  }
  const K0 = Q();
  function schedule() {
    if (!dirty || queued || edit || retired || !visible) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      if (dirty && !edit && !retired && visible) draw();
    });
  }
  W.onVisibility?.(show => { visible = show; schedule(); });
  if (K0?.on) W.bindHost(() => K0.on(key => {
    if (key === K0.KEYS.local) return;
    dirty = true;
    schedule();
  }));
  W.onOwnerChange?.(() => {
    retired = true;
    ++turn;
    list = pro = null;
    starts.clear();
    q = edit = '';
    shut();
    if (wrap) { people.release(wrap); wrap.replaceChildren(); }
    dispose?.();
    people.release(el);
    el.replaceChildren();
  });
  draw();

  return {
    refreshContacts: () => load(true),
    async show(part) {
      if (part && part.startsWith('id:')) tab = 'all'; else if (part !== null) tab = /^(group|black)$/.test(part) ? part : 'all';
      if (part !== null) { edit = ''; q = input.value = ''; }
      await load(part === null);
      if (retired) return;
      if (part && part.startsWith('id:')) { const c = (list || []).find((x) => x.id === part.slice(3)); if (c) detail(c); }
    },
    back() { if (shut()) return true; if (edit) { edit = ''; draw(); return true; } return false; }
  };
}
