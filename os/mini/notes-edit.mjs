// 共享筆記的編輯頁：點哪一段就改哪一段，其他段照平常的樣子排好。
//
// 內容切成一段一段（notes-model.mjs），畫面上同時只有一段是輸入框。停手不到一秒就存；
// 別人存了新的內容，就拿「上次同步的樣子」三方合併：改不同段直接合在一起，改到同一段才出現一張選擇卡（我的／對方的／都留）。
// 還沒送出去的內容放這台裝置（warmth-social 的 kv，鍵 note-draft:…），斷線、關掉再開都接得回來。
import { h, icon, btn, iconBtn, textBtn, avatars, empty, name } from '../social/kit.mjs';
import { uuid, uid as login } from '../social/net.mjs';
import { vault, blobURL } from '../social/media.mjs';
import { md, line, safeURL } from '../social/markdown.mjs';
import { here } from './here.mjs';
import * as M from './notes-model.mjs';
import { addPhotos, typeOf, who } from './notes-kit.mjs';

const WAIT = 900, LONG = 5000, KEEP = 60, MOST = 60000;
const TEXT = new Set(['p', 'h', 'li', 'quote', 'code', 'math', 'raw']);
const copyUnits = (us) => us.map((u) => ({ ...u, ...(u.rows ? { rows: u.rows.map((r) => [...r]), align: [...u.align] } : {}), ...(u.pics ? { pics: u.pics.map((x) => ({ ...x })) } : {}) }));
/** 一段的短編號：別人用它找到「他正在寫哪一段」 */
const print = (u) => { let n = 5381; for (const c of M.source(u)) n = ((n * 33) ^ c.codePointAt(0)) >>> 0; return u.t[0] + n.toString(36); };

/** o：{ id 要改的頁 ｜ 新的一頁 title parent body data, at:第幾行開始, onnew(id) } */
export function openEditor(app, book, o = {}) {
  const s = app.store, id = o.id || uuid(), key = 'note-draft:' + login() + ':' + id;
  const raw = () => s.items.get(id);   // 伺服器的樣子，不含自己還在路上的修改
  let born = !!raw(), srv = raw()?.body || '', title = raw()?.title ?? o.title ?? '', srvTitle = raw()?.title || '';
  let base = M.split(srv), units = born ? M.split(srv) : M.split(o.body || ''), on = null, cell = null, sent = null, saving = null, timer = 0, first = 0, state = '', dead = false, live = null;
  const back = [], ahead = []; let lastSnap = 0;
  if (!units.length) units.push(M.fresh('p', { gap: 0 }));

  return app.push((v) => {
    const shelf = () => s.get(raw()?.parent || o.parent);
    const box = h('div.nt-edit'), nodes = new Map();   // 段的編號 → { sig, el }
    const head = h('textarea.nt-title', { rows: 1, value: title, placeholder: typeOf(shelf()).title, maxlength: 80, 'aria-label': '標題', enterkeyhint: 'next',
      oninput: (e) => { title = e.currentTarget.value.replace(/\n/g, ''); if (title !== e.currentTarget.value) e.currentTarget.value = title; fit(e.currentTarget); changed(); },
      onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); activate(0, 0); } }, onfocus: () => { on = null; sync(); } });
    const bar = h('div.nt-bar', { role: 'toolbar', 'aria-label': '排版' });

    // ---------- 頂列 ----------
    const top = () => {
      const p = live?.people() || [];
      v.title(state || (born ? '已儲存' : '新的一頁'), { sub: p.length ? (p.length === 1 ? who(app, p[0].id) + '也在這一頁' : p.length + ' 個人也在這一頁') : '' });
      v.right(p.length ? avatars(p.map((x) => app.room.person(x.id)), 26) : null, textBtn('完成', () => v.stage.back()));
    };
    const say = (t) => { if (state !== t) { state = t; if (!dead) top(); } };

    // ---------- 畫 ----------
    const fit = (el) => { el.style.height = '0'; el.style.height = el.scrollHeight + 'px'; };
    const peers = () => { const m = new Map(); for (const p of live?.people() || []) if (p.v?.b) m.set(p.v.b, [...(m.get(p.v.b) || []), p.id]); return m; };
    /** 只換有變的段，其他節點留在原地：輸入框不會失焦、表格不會跳回最左邊 */
    function sync() {
      const lv = M.levels(units), num = M.numbers(units), held = peers(), prints = held.size ? new Map(base.map((u) => [print(u), M.source(u)])) : null;
      const byText = held.size ? new Map([...held].map(([p, ids]) => [prints.get(p), ids])) : null, used = new Set(units.map((u) => u.id));
      for (const [k, n] of nodes) if (!used.has(k)) { n.el.remove(); nodes.delete(k); }   // 先拿掉不要的：後面的節點就不用搬，正在打字的輸入框不會掉焦點
      let at = null;
      units.forEach((u, i) => {
        const act = on === u.id, src = u.t === 'clash' ? 'clash' : M.source(u), mates = (!act && byText?.get(src)) || null; if (mates) byText.delete(src);
        const sig = [act ? '*' + u.t + (u.rows ? u.rows.length + 'x' + u.rows[0].length : '') + (u.pics?.length || '') + (u.task ?? '') + (u.src || '') : src, num[i], u.t === 'li' ? u.mark : '', units.length === 1].join('\u0001');
        let n = nodes.get(u.id);
        if (!n || n.sig !== sig) { const el = act ? editing(u) : showing(u, num[i]); n?.el.replaceWith(el); n = { sig, el }; nodes.set(u.id, n); }
        const label = mates ? mates.map((x) => who(app, x)).join('、') : ''; if (label !== (n.mate || '')) { n.mate = label; n.el.querySelector(':scope > .nt-peer')?.remove(); if (label) n.el.append(h('span.nt-peer', name(label))); }
        n.el.className = 'nt-u is-' + u.t + (u.t === 'h' ? ' l' + u.level : '') + (act ? ' on' : '') + (u.gap || !i ? '' : ' near') + (mates ? ' held' : ''); n.el.style.setProperty('--lv', lv[i]);
        const next = at ? at.nextSibling : box.firstChild; if (next !== n.el) box.insertBefore(n.el, next); at = n.el;
      });
      tools();
    }
    const marker = (u, num) => (u.task != null ? h('button.nt-box', { role: 'checkbox', 'aria-checked': u.task, 'aria-label': '勾選', onpointerdown: hold, onclick: (e) => { e.stopPropagation(); snap(); M.touch(u, { task: !u.task }); changed(); sync(); } }, h('span', icon('check')))
      : h('span.nt-dot', { 'aria-hidden': 'true' }, num ? num + '.' : h('i')));
    function showing(u, num) {
      const i = () => units.indexOf(u);
      if (u.t === 'clash') return h('div.nt-u', clash(u));
      const opts = { img: (x) => book.img(x), page: (n) => ({ missing: !book.find(n, shelf()?.id), run() {} }), breaks: true };
      const body = u.t === 'li' ? h('div.nt-li', marker(u, num), h('div.md', u.text.includes('\n') ? md(u.text, opts) : u.text ? line(u.text, opts) : h('span.nt-ph', '空的項目')))
        : u.t === 'p' && !u.text.trim() ? h('div.md', h('p.nt-ph', units.length === 1 ? '開始寫' : '\u200b')) : h('div.md', md(M.source(u), opts));
      return h('div.nt-u', { onclick: (e) => { e.preventDefault(); e.stopPropagation(); activate(i(), tapped(u, e)); } }, body);
    }
    function editing(u) {
      const wrap = (...kids) => h('div.nt-u', { onclick: (e) => e.stopPropagation() }, kids);
      if (u.t === 'table') return wrap(tableEditor(u));
      if (u.t === 'fig' || u.t === 'figs') return wrap(picEditor(u));
      if (u.t === 'hr') return wrap(h('hr.nt-hr'), h('div.nt-acts', btn('拿掉分隔線', () => cut(u), { small: true, icon: 'trash' })));
      const ta = h('textarea.nt-in', { rows: 1, value: u.text, spellcheck: 'false', 'aria-label': '這一段', autocapitalize: 'off', oninput: typed, onkeydown: keyed, onbeforeinput: breaking, onpaste: pasted, onblur: left, ref: (el) => requestAnimationFrame(() => fit(el)) });
      if (u.t === 'li') return wrap(h('div.nt-li', marker(u, M.numbers(units)[units.indexOf(u)]), ta));
      if (u.t === 'math') { const show = h('div.md.nt-show', md(M.source(u))); ta.addEventListener('input', () => show.replaceChildren(...md('$$\n' + ta.value + '\n$$'))); return wrap(ta, show); }
      return wrap(ta);
    }
    /** 兩個人改到同一段 */
    function clash(u) {
      const side = (us, label, id) => h('div.nt-side', h('small', id ? name(label) : label), h('div.md', us.length ? md(us.map(M.source).join('\n\n'), { img: (x) => book.img(x) }) : h('p.nt-ph', '（刪掉了）')));
      const pick = (keep) => (e) => { e.stopPropagation(); snap(); const i = units.indexOf(u); if (i < 0) return; if (keep[0]) keep[0].gap = u.gap; if (keep[1] && keep[1].gap === 0 && keep[1].t !== 'li') keep[1].gap = 1; units.splice(i, 1, ...keep); if (!units.length) units.push(M.fresh('p', { gap: 0 })); changed(); sync(); };
      const other = who(app, raw()?.editor);
      return h('div.nt-clash', { role: 'group', 'aria-label': '同一段有兩個版本' }, h('b', '這一段兩個人都改了'), side(u.mine, '我的'), side(u.theirs, other === '我' ? '另一台裝置的' : other + '的', true),
        h('div.nt-acts', btn('留我的', pick(u.mine), { small: true }), btn('留對方的', pick(u.theirs), { small: true }), btn('都留', pick([...u.theirs, ...u.mine]), { small: true })));
    }

    // ---------- 表格、圖片 ----------
    function tableEditor(u) {
      const grid = h('div.nt-grid', { style: { '--n': u.rows[0].length } }, u.rows.map((r, y) => r.map((t, x) => h('textarea', { rows: 1, class: !y && 'th', value: t.replace(/<br>/g, '\n'), 'aria-label': (y ? '第 ' + y + ' 列' : '標題列') + '第 ' + (x + 1) + ' 欄', placeholder: y ? '' : '欄名', data: { y, x }, onfocus: () => { cell = { y, x }; }, onblur: left,
        oninput: (e) => { snap(true); u.rows[y][x] = e.currentTarget.value.replace(/\n/g, '<br>'); M.touch(u, {}); grow(e.currentTarget.parentNode); changed(); },
        onkeydown: (e) => { if (e.key === 'Tab') { e.preventDefault(); const all = [...grid.children], n = all[all.indexOf(e.currentTarget) + (e.shiftKey ? -1 : 1)]; if (n) n.focus(); else if (!e.shiftKey) act('row+'); } }, ref: (el) => requestAnimationFrame(() => el.parentNode && grow(el.parentNode)) }))));
      const grow = (g) => { const w = u.rows[0].length, k = [...g.children]; for (let y = 0; y < k.length; y += w) { const r = k.slice(y, y + w); r.forEach((c) => { c.style.height = '0'; }); const hh = Math.max(44, ...r.map((c) => c.scrollHeight)); r.forEach((c) => { c.style.height = hh + 'px'; }); } };
      const act = (what) => { snap(); const c = cell || { y: u.rows.length - 1, x: u.rows[0].length - 1 }, w = u.rows[0].length; let y = c.y, x = c.x;
        if (what === 'row+') { y = Math.max(1, c.y + 1); x = 0; u.rows.splice(y, 0, Array(w).fill('')); } else if (what === 'col+') { x = c.x + 1; u.rows.forEach((r) => r.splice(x, 0, '')); u.align.splice(x, 0, ''); y = 0; }
        else if (what === 'row-') { if (u.rows.length <= 2 || !c.y) return; u.rows.splice(c.y, 1); y = Math.min(c.y, u.rows.length - 1); } else { if (w <= 1) return; u.rows.forEach((r) => r.splice(c.x, 1)); u.align.splice(c.x, 1); x = Math.max(0, c.x - 1); }
        M.touch(u, {}); changed(); sync(); nodes.get(u.id)?.el.querySelector(`[data-y="${y}"][data-x="${x}"]`)?.focus(); };
      const b = (label, what) => h('button.so-btn.sm', { onpointerdown: hold, onclick: () => act(what) }, label);
      return [h('div.nt-tblx', grid), h('div.nt-acts', b('加列', 'row+'), b('加欄', 'col+'), b('刪列', 'row-'), b('刪欄', 'col-'))];
    }
    function picEditor(u) {
      const one = u.t === 'fig', set = one ? [{ src: u.src, alt: u.text }] : u.pics;
      const put = (list) => { snap(); const i = units.indexOf(u); if (!list.length) return cut(u); units.splice(i, 1, list.length === 1 ? M.fresh('fig', { id: u.id, gap: u.gap, src: list[0].src, text: list[0].alt }) : M.fresh('figs', { id: u.id, gap: u.gap, pics: list })); changed(); sync(); };
      return [h('div.nt-pics', { class: one && 'one' }, set.map((x, k) => h('figure', { key: x.src + k }, h('img', { alt: x.alt, ref: (el) => { if (x.src.startsWith('pic:')) blobURL(x.src.slice(4)).then((w) => { el.src = w; }, () => {}); } }), iconBtn('x', '拿掉這張', () => put(set.filter((_, j) => j !== k)))))),
        one && h('input.nt-pcap', { value: u.text, placeholder: '加說明', maxlength: 120, 'aria-label': '圖片說明', onblur: left, oninput: (e) => { snap(true); M.touch(u, { text: e.currentTarget.value }); changed(); } }),
        h('div.nt-acts', btn('加照片', app.run(async () => { const add = await addPhotos(app, null, 9 - set.length); if (add.length) put([...set, ...add]); }), { small: true, icon: 'image-plus', disabled: set.length >= 9 }))];
    }

    // ---------- 游標 ----------
    const field = () => { const n = on && nodes.get(on); return n ? n.el.querySelector('.nt-in') : null; };
    const spot = () => { const el = field(); return el ? [el.selectionStart, el.selectionEnd] : [0, 0]; };
    const where = () => units.findIndex((u) => u.id === on);
    function activate(i, a = null, b = a) {
      const u = units[i]; if (!u || u.t === 'clash') return; on = u.id; cell = null; sync();
      const el = nodes.get(u.id).el, ta = el.querySelector('.nt-in') || el.querySelector('textarea, input'); if (!ta) { live?.say({ b: print(u) }); return; }
      if (ta.classList.contains('nt-in') && ta.value !== u.text) { ta.value = u.text; fit(ta); }
      ta.focus({ preventScroll: true }); const n = a == null ? ta.value.length : a; if (ta.classList.contains('nt-in')) ta.setSelectionRange(n, b == null ? n : b);
      reveal(ta); live?.say({ b: print(u) });
    }
    const reveal = (ta) => requestAnimationFrame(() => { if (!ta.isConnected) return; const r = ta.getBoundingClientRect(), w = v.body.getBoundingClientRect(); if (r.bottom > w.bottom - 24) v.body.scrollTop += r.bottom - w.bottom + 48; else if (r.top < w.top + 8) v.body.scrollTop -= w.top - r.top + 24; });
    /** 點在畫面上的哪個字，輸入框的游標就放在哪個字 */
    function tapped(u, e) {
      if (!TEXT.has(u.t)) return null; const el = nodes.get(u.id)?.el.querySelector('.md'); if (!el) return null;
      const c = document.caretPositionFromPoint?.(e.clientX, e.clientY), r = c ? { n: c.offsetNode, o: c.offset } : (() => { const x = document.caretRangeFromPoint?.(e.clientX, e.clientY); return x && { n: x.startContainer, o: x.startOffset }; })();
      if (!r || !el.contains(r.n)) return null; const g = document.createRange(); g.selectNodeContents(el); try { g.setEnd(r.n, r.o); } catch { return null; }
      return M.caret(u.text, el.textContent, g.toString().length);
    }
    /** 焦點真的離開（鍵盤收起來）才把這一段排回去；按工具列、換到隔壁格子不算 */
    function left() { setTimeout(() => { if (dead || v.stage.layers.length) return; const a = document.activeElement; if (on && !nodes.get(on)?.el.contains(a) && a !== head) { on = null; live?.say(null); sync(); } }, 160); }
    const hold = (e) => { if (e.pointerType !== 'touch' || document.activeElement?.matches('textarea, input')) e.preventDefault(); };

    // ---------- 復原 ----------
    function snap(soft = false) { const now = Date.now(); if (soft && now - lastSnap < 1200) { lastSnap = now; return; } lastSnap = now; back.push({ us: copyUnits(units), on, at: spot()[0] }); if (back.length > KEEP) back.shift(); ahead.length = 0; }
    function travel(from, to) { const x = from.pop(); if (!x) return; to.push({ us: copyUnits(units), on, at: spot()[0] }); units = x.us; on = null; lastSnap = 0; nodes.forEach((n) => { n.sig = ''; }); sync(); changed(); const i = units.findIndex((u) => u.id === x.on); if (i >= 0) activate(i, x.at); }
    /** 做一個編輯動作：fn 改 units，回傳游標要去哪裡 */
    function act(fn) { const i = where(); if (i < 0) return; snap(); const u = units[i], el = field(); if (el && el.value !== u.text) M.touch(u, { text: el.value }); const [a, b] = spot(), r = fn(i, a, b); changed(); if (r) activate(r.i, r.at === null ? (units[r.i]?.id === u.id ? Math.min(a, units[r.i].text?.length ?? 0) : null) : r.at, r.to); else sync(); }

    // ---------- 打字 ----------
    function typed(e) {
      const i = where(), u = units[i], el = e.currentTarget; if (!u) return; snap(true); M.touch(u, { text: el.value }); fit(el);
      if (!e.isComposing) {
        const at = el.selectionStart; if (el.value.slice(at - 2, at) === '[[') { link(true); return changed(); }
        const r = M.magic(units, i); if (r) { changed(); activate(r.i, r.at); return; }
      }
      changed(); if (u.t !== 'p' || el.value.length < 2) tools();
    }
    const plainEnter = (u) => u.t === 'code' || u.t === 'math' || u.t === 'raw';
    // 手機鍵盤的換行、刪除不一定有 keydown，所以兩種都接；handled 避免同一下做兩次
    function breaking(e) {
      const u = units[where()]; if (!u) return;
      if ((e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') && !plainEnter(u)) { e.preventDefault(); act((i, a, b) => M.enter(units, i, a, b)); }
      else if (e.inputType === 'deleteContentBackward' && !spot()[0] && !spot()[1]) { e.preventDefault(); wipe(); }
    }
    const wipe = () => act((i) => M.back(units, i) || { i, at: 0 });
    function keyed(e) {
      if (e.isComposing) return; const mod = e.ctrlKey || e.metaKey, i = where(), u = units[i], [a, b] = spot(), el = e.currentTarget;
      if (e.key === 'Backspace' && !a && !b) { e.preventDefault(); wipe(); }
      else if (e.key === 'Tab') { e.preventDefault(); if (u.t === 'li') act((k) => M.shift(units, k, e.shiftKey ? -1 : 1)); }
      else if (e.key === 'ArrowUp' && !a && i > 0 && units[i - 1].t !== 'clash') { e.preventDefault(); activate(i - 1); }
      else if (e.key === 'ArrowDown' && b === el.value.length && units[i + 1] && units[i + 1].t !== 'clash') { e.preventDefault(); activate(i + 1, 0); }
      else if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? travel(ahead, back) : travel(back, ahead); }
      else if (mod && 'biek'.includes(e.key.toLowerCase())) { e.preventDefault(); if (e.key === 'k') link(); else mark({ b: '**', i: '*', e: '`' }[e.key.toLowerCase()]); }
      else if (e.key === 'Escape') { e.stopPropagation(); el.blur(); }
    }
    function pasted(e) {
      const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/')); if (files.length) { e.preventDefault(); photos(files); return; }
      const t = e.clipboardData?.getData('text/plain') || '', u = units[where()], el = e.currentTarget, sel = el.value.slice(el.selectionStart, el.selectionEnd);
      if (sel && !/\s/.test(t.trim()) && safeURL(t.trim())) { e.preventDefault(); act((i, a, b) => { const x = '[' + sel + '](' + t.trim() + ')'; M.touch(u, { text: u.text.slice(0, a) + x + u.text.slice(b) }); return { i, at: a + x.length }; }); return; }
      if (plainEnter(u) || M.split(t).length < 2) return; e.preventDefault();
      act((i, a, b) => { const rest = u.text.slice(b); if (a || rest) { M.touch(u, { text: u.text.slice(0, a) }); if (rest) units.splice(i + 1, 0, M.fresh('p', { text: rest.replace(/^\n+/, '') })); } return M.insert(units, i, t); });
    }

    // ---------- 工具列 ----------
    const mark = (m) => act((i, a, b) => { const u = units[i]; if (!TEXT.has(u.t) || plainEnter(u)) return { i, at: a, to: b }; const r = M.wrap(u.text, a, b, m); M.touch(u, { text: r.text }); return { i, at: r.a, to: r.b }; });
    const turn = (t, x) => act((i) => (TEXT.has(units[i].t) ? M.turn(units, i, t, x) : null));
    const head3 = () => act((i) => { const u = units[i]; if (!TEXT.has(u.t)) return null; return u.t === 'h' && u.level < 3 ? (M.touch(u, { level: u.level + 1 }), { i, at: null }) : u.t === 'h' ? M.turn(units, i, 'p') : M.turn(units, i, 'h', { level: 2 }); });
    const cut = (u) => { snap(); const i = units.indexOf(u); units.splice(i, 1); if (!units.length) units.push(M.fresh('p', { gap: 0 })); on = null; changed(); sync(); activate(Math.min(i, units.length - 1)); };
    /** 在現在這一段後面放一段新的；現在是空的就取代它 */
    const place = (u) => { snap(); let i = where(); if (i < 0) i = units.length - 1; const r = M.insert(units, i, [u]); if (!units[r.i + 1]) units.push(M.fresh('p')); changed(); activate(units.indexOf(u) >= 0 ? units.indexOf(u) : r.i, u.t === 'table' ? null : 0); };
    const photos = async (files) => { try { app.toast('正在放照片…', { ms: 20000 }); const got = await addPhotos(app, files); app.stage.toastEl.classList.remove('on'); if (got.length && !dead) place(got.length === 1 ? M.fresh('fig', { src: got[0].src, text: '' }) : M.fresh('figs', { pics: got })); } catch (e) { app.stage.fail(e); } };
    const move = (d) => act((i) => { const k = i + d; if (k < 0 || k >= units.length) return { i, at: null }; const [u] = units.splice(i, 1); units.splice(k, 0, u); units.forEach((x, n) => { if (!n) x.gap = 0; else if (!x.gap && !(x.t === 'li' && units[n - 1].t === 'li')) x.gap = 1; }); return { i: k, at: null }; });
    async function link(typedIt = false) {
      const [a, b] = spot(), u = units[where()]; if (!u || plainEnter(u) || !('text' in u) || !TEXT.has(u.t)) return; const sel = u.text.slice(a, b), pages = book.pages.filter((p) => p.id !== id && p.title); let q = typedIt ? '' : sel;
      const l = app.stage.sheet({ title: '連到', focus: true, body: () => { const k = M.fold(q), url = safeURL(q.trim()), hit = pages.filter((p) => !k || M.fold(p.title).includes(k)).slice(0, 30), exact = pages.some((p) => M.fold(p.title) === k);
        return [h('div.so-find', { key: 'q' }, icon('search'), h('input', { value: q, placeholder: '頁名或網址', 'aria-label': '頁名或網址', autocomplete: 'off', enterkeyhint: 'done', onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); l.el.querySelector('.so-list button')?.click(); } },
          oninput: (e) => { q = e.currentTarget.value; const end = typedIt ? q.indexOf(']]') : -1, page = q.slice(0, end).replace(/[[\]|#\n]/g, '').trim(); if (end >= 0) l.close(page ? { page } : null); else l.redraw(); } })),   // 習慣自己打完 [[頁名]] 的人：打到 ]] 就接上
          h('div.so-list.flat', { key: 'r' }, url && h('button.so-row', { key: 'url', onclick: () => l.close({ url }) }, h('span.so-tile', icon('external-link')), h('span.so-row-x', h('b', h('span.so-clip', url)))),
            hit.map((p) => h('button.so-row', { key: p.id, onclick: () => l.close({ page: p.title }) }, h('span.so-tile.t1', icon('file-text')), h('span.so-row-x', h('b', name(p.title, { class: 'so-clip' }))))),
            !url && k && !exact && h('button.so-row', { key: 'new', onclick: () => l.close({ page: q.replace(/[[\]|#\n]/g, '').trim() }) }, h('span.so-tile', icon('plus')), h('span.so-row-x', h('b', h('span.so-clip', '新的一頁：', name(q))))))]; } });
      const r = await l.done; if (dead) return; const i = units.indexOf(u); if (i < 0) return; if (!r) { activate(i, a, b); return; }
      snap(); const from = typedIt ? a - 2 : a, x = r.url ? '[' + (sel || new URL(r.url).hostname.replace(/^www\./, '')) + '](' + r.url + ')' : sel && !typedIt && M.fold(sel) !== M.fold(r.page) ? '[[' + r.page + '|' + sel.replace(/[|\]\n]/g, '') + ']]' : '[[' + r.page + ']]';
      M.touch(u, { text: u.text.slice(0, from) + x + u.text.slice(b) }); changed(); nodes.get(u.id).sig = ''; activate(i, from + x.length);
    }
    const more = (e) => { const at = where(), u = units[at]; app.stage.menu(e.currentTarget, [
      { icon: 'table', label: '表格', run: () => place(M.fresh('table', { rows: [['', ''], ['', ''], ['', '']] })) }, { icon: 'list-ordered', label: '編號', run: () => turn('li', { mark: '1.' }) }, { icon: 'code', label: '程式碼', run: () => place(M.fresh('code')) }, { icon: 'sigma', label: '公式', run: () => place(M.fresh('math')) }, { icon: 'minus', label: '分隔線', run: () => place(M.fresh('hr')) },
      '-', { icon: 'arrow-up', label: '往上移', disabled: at < 1, run: () => move(-1) }, { icon: 'arrow-down', label: '往下移', disabled: at < 0 || at >= units.length - 1, run: () => move(1) }, { icon: 'trash', label: '刪除這段', bad: true, disabled: !u, run: () => cut(u) }]); };
    const tool = (glyph, label, run, o = {}) => h('button', { 'aria-label': label, 'aria-pressed': o.on ? true : undefined, disabled: !!o.off, onpointerdown: hold, onclick: run }, icon(glyph));
    function tools() {
      const u = units[where()], li = u?.t === 'li', none = !u || !TEXT.has(u.t);
      const row = [tool('undo', '復原', () => travel(back, ahead), { off: !back.length }), tool('heading', '標題', head3, { on: u?.t === 'h', off: none }), tool('list', '清單', () => turn('li', { mark: '-' }), { on: li && u.task == null && !/\d/.test(u.mark), off: none }), tool('list-checks', '待辦', () => turn('li', { task: false }), { on: li && u.task != null, off: none }),
        li && tool('indent', '往內一層', () => act((i) => M.shift(units, i, 1))), li && u.ind > 0 && tool('outdent', '往外一層', () => act((i) => M.shift(units, i, -1))),
        tool('bold', '粗體', () => mark('**'), { off: none }), tool('highlighter', '螢光', () => mark('=='), { off: none }), tool('link', '連結', () => link(), { off: none }), tool('image', '照片', () => photos()), tool('quote', '引用', () => turn('quote'), { on: u?.t === 'quote', off: none }), tool('italic', '斜體', () => mark('*'), { off: none }), tool('strikethrough', '刪除線', () => mark('~~'), { off: none })];
      const strip = bar.firstChild, x = strip?.scrollLeft || 0; bar.replaceChildren(h('div.nt-bar-s', row.filter(Boolean)), h('div.nt-bar-e', tool('plus', '插入與更多', more))); bar.firstChild.scrollLeft = x;
    }

    // ---------- 存 ----------
    const clean = () => title.replace(/\s+/g, ' ').trim(), clashes = () => units.some((u) => u.t === 'clash');
    const dirty = () => M.join(units) !== srv || clean() !== srvTitle || clashes();
    const draft = () => vault.set('kv', key, { at: Date.now(), srv, srvTitle, title, units, parent: raw()?.parent ?? o.parent ?? null });
    function changed() { if (dead) return; if (!first) first = Date.now(); clearTimeout(timer); timer = setTimeout(save, Math.min(WAIT, Math.max(60, first + LONG - Date.now()))); say('正在寫'); }
    async function save() {
      clearTimeout(timer); if (saving) { await saving; if (!dirty()) return; }
      const run = (async () => {
        first = 0; const body = M.join(units), t = clean(); if (!dirty()) { say(''); return; } if (!born && !body.trim() && !t) { say(''); return; }
        if (body.length > MOST) { say('太長了，沒有存'); app.toast('一頁最多 6 萬字，拆成兩頁再存。'); draft(); return; }
        await draft(); say('儲存中'); sent = { body, title: t };
        try {
          if (!born) { const shelfId = o.parent || null; await s.add('page', { title: t, body, parent: shelfId, pos: s.after(book.in(shelfId)), data: o.data || {} }, id); born = true; o.onnew?.(id); join(); }
          else { const patch = {}; if (body !== srv) patch.body = body; if (t !== srvTitle) patch.title = t; if (Object.keys(patch).length) await s.save(id, patch); }
          own(); sent = null; if (!dirty()) vault.del('kv', key); say(clashes() ? '有一段要選' : dirty() ? '正在寫' : '');
        } catch (e) {
          sent = null; if (e.code === 'CONFLICT') { srvTitle = raw()?.title || ''; take(); changed(); return; }
          if (e.code === 'NET') { say('還沒連上，先留在這台'); timer = setTimeout(save, 8000); } else { say('沒有存進去'); app.stage.fail(e); }
        }
      })();
      saving = run; try { await run; } finally { if (saving === run) saving = null; } take();
    }
    /** 剛存進去的就是新的底 */
    function own() { srv = sent.body; srvTitle = sent.title; base = M.split(srv); }
    /** 伺服器有新的內容：合進來 */
    function take() {
      const it = raw(); if (dead || !it || saving) return; if (sent && it.body === sent.body) return;
      if (it.title !== srvTitle) { const mine = clean() !== srvTitle; srvTitle = it.title; if (!mine) { title = it.title; if (head.value !== title) { head.value = title; fit(head); } } }
      if (it.body === srv) return;
      const next = M.split(it.body), el = field(), at = spot(); if (el) { const u = units[where()]; if (u && u.text !== el.value) M.touch(u, { text: el.value }); }
      const r = M.merge(base, units, next), old = base; base = next; srv = it.body;
      for (const list of [back, ahead]) for (const x of list) x.us = M.merge(old, x.us, next).units;
      units = r.units.length ? r.units : [M.fresh('p', { gap: 0 })]; const i = where(); if (i < 0) on = null; else if (el && el.value !== units[i].text) { nodes.get(on).sig = ''; }
      sync(); if (i >= 0 && field() && (field() !== el || document.activeElement !== el) && el) { const f = field(); f.focus({ preventScroll: true }); f.setSelectionRange(Math.min(at[0], f.value.length), Math.min(at[1], f.value.length)); }
      if (r.clash) { say('有一段要選'); app.toast('同一段兩個人都改了，選一個留下來。'); } else if (dirty()) changed(); else say('');
    }
    const join = () => { if (!live) { live = here(app, id); } };

    // ---------- 開頁 ----------
    v.draw(() => [head, box, h('button.nt-rest', { key: 'rest', 'aria-label': '接著寫', onclick: () => { const z = units.at(-1); if (z.t === 'p' || z.t === 'li') activate(units.length - 1); else { snap(); units.push(M.fresh('p')); activate(units.length - 1, 0); } } })]);
    v.foot(bar); v.f.classList.add('nt-tail'); v.el.classList.add('nt-view');
    v.on(s.on(() => { if (born && !s.items.has(id)) { if (!dead) { dead = true; gone(); } return; } take(); top(); if (live?.people().length || box.querySelector('.held')) sync(); }));
    v.on(() => { dead = true; clearTimeout(timer); live?.stop(); });
    v.guard(async () => { document.activeElement?.blur?.(); if (dirty() && !(!born && !title.trim() && !M.join(units).trim())) { clearTimeout(timer); await Promise.race([save(), new Promise((r) => setTimeout(r, 2500))]); if (dirty()) { draft(); app.toast(clashes() ? '還有一段沒選，下次打開再選。' : '還沒送出去，先留在這台裝置。'); } } return true; });
    const gone = () => { const text = M.join(units); v.foot(); v.title('這一頁'); v.right(null); v.ask = null; v.draw(() => empty({ icon: 'trash', title: '這一頁被刪掉了', action: { label: '另存一頁', onclick: app.run(async () => { await s.add('page', { title: title.trim(), body: text, parent: null }); vault.del('kv', key); app.toast('另外存了一頁'); v.close(); }) } })); };
    top(); if (born) join();
    queueMicrotask(async () => {
      const d = await vault.get('kv', key); if (dead) return;
      if (d && Array.isArray(d.units) && d.units.length) {   // 上次沒送出去的：接回來，再跟現在的內容合
        base = M.split(d.srv); units = d.units.map((u) => ({ ...u, id: M.uid() })); const now = raw(); srv = d.srv; srvTitle = d.srvTitle; title = d.title; head.value = title; sync(); take(); if (now && dirty()) { app.toast('接回上次還沒送出的內容'); changed(); }
      }
      requestAnimationFrame(() => fit(head));
      if (!born && !title) head.focus(); else if (o.at != null) { let n = 0, k = 0; for (; k < units.length - 1; k++) { n += (k ? units[k].gap : 0) + M.source(units[k]).split('\n').length; if (o.at < n) break; } activate(k); } else if (!born || o.focus) activate(units.length - 1);
    });
    sync();
  });
}
