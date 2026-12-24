// 參考板：一面真的牆。照片用圖釘和紙膠帶貼上去，便利貼、索引卡、色票、牆上的字、把兩張連起來的線。
//   board 一面牆（data.wall 牆面、state 'lock' 整面鎖住、data 'live:<人>' 他正在拖的東西）　pin 一張（見 board/pins.mjs）
import { h, icon, btn, iconBtn, empty, css, field, input, area, finder, chips, row, list, time, name as who } from '../social/kit.mjs';
import { save } from '../social/media.mjs';
import { myMark } from './store.mjs';
import { wall } from './board/wall.mjs';
import { acts } from './board/acts.mjs';
import { tray } from './board/tray.mjs';
import { mini, picture } from './board/print.mjs';
import { KINDS, PAPERS, THREADS, say, host } from './board/pins.mjs';
import { reading } from './board/tidy.mjs';
import { shot } from './board/shots.mjs';

/** 「藍瀨剛剛」「藍瀨 3 分鐘前」：數字前面才空一格 */
const by = (who, ago) => who + (/^\d/.test(ago) || /[\w]$/.test(who) ? ' ' : '') + ago;
const WALLS = [['linen', '麻布'], ['plaster', '白牆'], ['cork', '軟木'], ['felt', '深絨']], wide = () => document.documentElement.classList.contains('wos-wide');

/** 名稱和牆面；沒有 b 就是新的 */
function about(app, b, done) {
  const f = { title: b?.title || '', body: b?.body || '', wall: b?.data.wall || 'linen' }; let bad = '';
  const l = app.stage.sheet({ title: b ? '名稱和牆面' : '新的參考板', focus: !b, body: () => [field('名稱', input({ value: f.title, max: 40, raw: true, placeholder: '客廳要長怎樣、秋天的配色', label: '名稱', oninput: (t) => { f.title = t; } }), { error: bad }), field('說明', area({ value: f.body, rows: 2, max: 300, label: '說明', placeholder: '選填', oninput: (t) => { f.body = t; } })), h('div.so-fld', { key: 'wall' }, h('div.lb', '牆面'), h('div.brd-walls', { role: 'radiogroup', 'aria-label': '牆面' }, WALLS.map(([k, n]) => h('button', { key: k, role: 'radio', 'aria-checked': f.wall === k, onclick: () => { f.wall = k; l.redraw(); } }, h('span', { 'data-wall': k }, h('i.brd-tex'), h('i.bit'), h('i.brd-nail')), n))))],
    foot: btn(b ? '儲存' : '開始貼', app.run(async () => { const t = f.title.trim(); if (!t) { bad = '寫一下這面牆要放什麼。'; l.redraw.now(); return; } const x = { title: t, body: f.body.trim(), data: { wall: f.wall } }; if (b) await app.store.save(b.id, x); else { const op = app.store.add('board', { ...x, pos: app.store.after(app.store.list('board')) }); await op; done(op.id); } l.close(); }), { kind: 'main', block: true }) });
}

function home(app) {
  const s = app.store, minis = new Map();   // 小牆只有內容真的變了才重做
  const wallOf = (b) => { const pins = s.list('pin', { parent: b.id }), sig = b.data.wall + pins.map((p) => p.id + p.ver).join(), old = minis.get(b.id); if (old?.sig === sig) return old.el; const el = mini(b, pins); minis.set(b.id, { sig, el }); return el; };
  return app.page((v) => {
    v.title('參考板', { sub: app.room.title }); v.right(app.more([])); v.el.classList.add('brd-home');
    v.draw(() => {
      const fresh = new Map(s.list('board').map((b) => [b.id, s.list('pin', { parent: b.id }).reduce((t, p) => Math.max(t, p.changed), b.changed)])), all = s.list('board').sort((a, b) => !!myMark(b, 'star') - !!myMark(a, 'star') || fresh.get(b.id) - fresh.get(a.id)); v.foot(all.length ? btn('新的參考板', () => about(app, null, (id) => page(app, id)), { kind: 'main', icon: 'plus', block: true }) : null);
      if (!all.length) return h('div.brd-none', { key: 'none' }, h('div.brd-mini', { 'data-wall': 'linen', 'aria-hidden': 'true' }, h('i.brd-tex'), h('i.f a'), h('i.f b'), h('i.f c')), empty({ title: '牆還是空的', text: '照片、連結、便利貼、顏色都貼在同一面牆上，兩個人可以一起搬來搬去。', action: { label: '開一面參考板', icon: 'plus', onclick: () => about(app, null, (id) => page(app, id)) } }));
      return h('div.brd-index', all.map((b) => { const n = s.list('pin', { parent: b.id, where: (p) => p.data.t !== 'line' }).length; return h('button.brd-entry', { key: b.id, 'aria-label': b.title + '，' + n + ' 張', onclick: () => page(app, b.id) }, wallOf(b), h('span.pl', h('b', { 'data-no-hans': '' }, b.title, myMark(b, 'star') && icon('star', { class: 'fill', style: { '--i': '13px' } }), b.state === 'lock' && icon('lock', { style: { '--i': '13px' } })), h('small', n ? n + ' 張，' + time.ago(fresh.get(b.id)) + '更新' : '還是空的'), b.body && h('span.so-clip2', { 'data-no-hans': '' }, b.body))); }));
    });
  });
}

function page(app, id, o = {}) {
  const s = app.store, stage = app.stage, board = () => s.get(id);
  return app.page((v) => {
    v.el.classList.add('brd-page'); let sending = 0, last = '';
    const c = { app, id, back: [], locked: () => board()?.state === 'lock', drew: (n) => { if (typeof n === 'number') sending = n; tools(); } };
    const w = (c.wall = wall({ app, id, locked: c.locked, picked: () => tools(), tapped: (p) => act.open(p), aimed: (from, p) => act.aimed(from, p), moved: (l, n, up) => act.moved(l, n, up), dropped: (x, at) => act.dropped(x, at), menu: (p, e) => stage.menu({ getBoundingClientRect: () => ({ left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY }) }, more(act.chosen())), key, insets: () => ({ t: v.head.offsetHeight, b: (v.f?.offsetHeight || 96) + 4 }) })), act = acts(c);
    v.on(() => w.stop());
    function key(e) { const cmd = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(); if (cmd && k === 'z') act.undo(); else if (c.locked() || !w.sel.size) return false; else if (e.key === 'Delete' || e.key === 'Backspace') act.drop(); else if (cmd && k === 'd') act.copy(); else if (e.key === ']') act.layer(1); else if (e.key === '[') act.layer(-1); else return false; return true; }
    /** 選到的東西能做什麼 */
    function more(ps) {
      const one = ps.length === 1 ? ps[0] : null, t = one?.data.t, shut = c.locked(), kept = ps.every((p) => p.data.k); if (!ps.length) return [];
      return [one && t === 'photo' && { icon: 'type', label: '寫圖說', run: () => act.caption(one) }, one && t === 'photo' && { icon: 'swatch', label: '挑顏色出來', run: () => act.pickColors(one) }, one && t === 'photo' && !shut && { icon: 'pin', label: '換一種貼法', run: () => act.edit(one, { data: { p: { nail: 'tape', tape: 'none', none: 'nail' }[one.data.p] || 'tape' } }) }, one && t === 'link' && { icon: 'external-link', label: '打開連結', run: () => go(one) },
        !shut && t !== 'line' && { icon: 'copy', label: '再貼一張', run: () => act.copy(ps) }, !shut && t !== 'line' && { icon: 'arrow-up', label: '放到最上面', run: () => act.layer(1, ps) }, !shut && t !== 'line' && { icon: 'arrow-down', label: '放到最下面', run: () => act.layer(-1, ps) }, !shut && one && t !== 'line' && one.data.r ? { icon: 'rotate', label: '擺正', run: () => act.edit(one, { data: { r: 0 } }) } : null,
        !shut && t !== 'line' && { icon: kept ? 'lock-open' : 'lock', label: kept ? '解鎖' : '鎖在牆上', sub: kept ? null : '不會不小心拖走', run: () => act.lock(!kept, ps) }, one && t !== 'line' && { icon: 'reply', label: '發這張到聊天', run: () => app.share(one, one.title || KINDS[t][0] + '，在「' + board().title + '」').catch((e) => stage.fail(e)) }, one && { icon: 'user', label: who(app.room.nameOf(one.author)), sub: time.ago(one.made) + '貼的', disabled: true, run() {} }, !shut && '-', !shut && { icon: 'trash', label: t === 'line' ? '拿掉這條線' : '拿下來', bad: true, run: () => act.drop(ps) }].filter(Boolean);
    }
    const go = (p) => { const a = h('a', { href: p.data.u, target: '_blank', rel: 'noopener noreferrer' }); if (/^https?:\/\//i.test(p.data.u)) { document.body.append(a); a.click(); a.remove(); } };
    const tool = (glyph, label, run, x = {}) => h('button.brd-tool', { key: label, disabled: !!x.off, 'aria-pressed': x.on, onclick: run }, icon(glyph, { class: x.fill && 'fill' }), h('span', label));
    /** 底下那一條：平常是工具盤；選到東西就換成能對它做的事 */
    function tools() {
      if (!v.alive) return; const b = board(); if (!b) { v.foot(); return; } const ps = act.chosen(), n = ps.length, one = n === 1 ? ps[0] : null, t = one?.data.t, shut = c.locked(); let body;
      if (c.aiming) body = h('div.brd-say', { key: 'aim' }, h('span', '點另一張，把線接過去'), btn('不連了', () => { w.aim(null); c.aiming = null; tools(); }, { small: true }));
      else if (sending) body = h('div.brd-say', { key: 'send', role: 'status' }, h('span', '還有 ' + sending + ' 張照片在傳'));
      else if (one && t === 'line') body = h('div.brd-tools', { key: 'line' }, !shut && tool(one.data.s === 'arrow' ? 'route' : 'arrow-up-right', one.data.s === 'arrow' ? '改成線' : '改成箭頭', () => act.restyle(one, { s: one.data.s === 'arrow' ? 'thread' : 'arrow' })), !shut && h('div.brd-inks', { key: 'ink', role: 'radiogroup', 'aria-label': '線的顏色' }, THREADS.map(([m, col], i) => h('button', { key: i, role: 'radio', 'aria-checked': (one.data.c || 0) === i, 'aria-label': m, onclick: () => act.restyle(one, { c: i }) }, h('i', { style: { background: col || 'var(--ink)' } })))), !shut && tool('type', '寫字', async () => { const x = await stage.ask({ title: '線上的字', value: one.title, max: 24, raw: true, placeholder: '為什麼連在一起' }); if (x != null) act.edit(one, { title: x }); }), !shut && tool('trash', '拿掉', () => act.drop()));
      else if (n) body = h('div.brd-tools', { key: 'pick' }, n > 1 && !shut && tool('layers', '排整齊', (e) => tidyMenu(e.currentTarget)), one && t === 'photo' && tool('eye', '看大圖', () => act.look(one)), one && t === 'link' && tool('external-link', '打開', () => go(one)), one && t !== 'photo' && !shut && tool('pencil', '改', () => act.open(one)), tool('circle-dot', '貼圓點', () => act.like(ps), { on: ps.every(act.mine) }), one && !shut && tool('route', '拉線', () => act.connect(one)), n > 1 && !shut && tool('copy', '再貼一份', () => act.copy()), !shut && tool('trash', '拿下來', () => act.drop()), tool('more', '更多', (e) => stage.menu(e.currentTarget, more(ps))));
      else if (shut) body = h('div.brd-say', { key: 'shut' }, icon('lock', 17), h('span', '這面牆鎖住了，只能看'), btn('解鎖', app.run(() => s.save(id, { state: '' })), { small: true }));
      else body = tray((k, e) => { const at = e ? w.inside(w.at(e)) : null; if (k === 'photo') act.photos(null, at).catch((x) => stage.fail(x)); else act[k](null, at); });
      v.foot(h('div.brd-dock', { key: 'dock' }, body)); v.right(c.back.length && !shut ? iconBtn('undo', '復原' + (c.back.at(-1)?.text || ''), () => act.undo(), { key: 'undo' }) : null, iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, menu()), { key: 'more' }));
    }
    const tidyMenu = (el) => stage.menu(el, [{ icon: 'grid', label: '格狀', sub: '每格一樣大', run: () => act.arrange('grid') }, { icon: 'menu', label: '一排一排', sub: '每排一樣高', run: () => act.arrange('rows') }, { icon: 'dashboard', label: '錯落', sub: '每欄一樣寬', run: () => act.arrange('masonry') }]);
    function menu() {
      const b = board(), shut = c.locked(), n = w.items.length; if (!b) return []; return [{ icon: 'maximize', label: '看整面牆', run: () => w.fit() }, { icon: 'list', label: '清單', sub: '找東西、不用拖拉', run: () => index(app, id, w, act, more) }, n > 1 && !shut && { icon: 'square-check', label: w.box ? '不用框選了' : '選好幾張', on: w.box, run: () => { w.box = !w.box; if (!w.box) w.pick([]); app.toast(w.box ? '在牆上拖一個框，或一張一張點' : '回到平常的樣子'); } }, n > 1 && !shut && { icon: 'layers', label: '排整齊', run: () => tidyMenu(v.r.lastChild) }, '-',
        { icon: 'pencil', label: '名稱和牆面', run: () => about(app, b) }, { icon: 'star', label: myMark(b, 'star') ? '不用放最前面' : '放最前面', run: () => s.mark(id, 'star', myMark(b, 'star') ? null : true).catch((e) => stage.fail(e)) }, { icon: shut ? 'lock-open' : 'lock', label: shut ? '解鎖這面牆' : '鎖住這面牆', run: () => s.save(id, { state: shut ? '' : 'lock' }).catch((e) => stage.fail(e)) },
        n ? { icon: 'download', label: w.sel.size > 1 ? '把選到的存成圖片' : '存成圖片', run: () => out() } : null, { icon: 'reply', label: '發這面牆到聊天', run: () => app.share(b).catch((e) => stage.fail(e)) }, (app.lead || b.author === app.me) && '-', (app.lead || b.author === app.me) && { icon: 'trash', label: '刪掉這面牆', bad: true, run: async () => { if (!await stage.confirm({ title: '刪掉「' + b.title + '」？', text: '牆上 ' + n + ' 張會一起不見，30 天內可以復原。', ok: '刪掉', danger: true })) return; try { await s.drop(id); v.close(); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch((e) => stage.fail(e)) } }); } catch (e) { stage.fail(e); } } }].filter(Boolean);
    }
    async function out() { const some = w.sel.size > 1 ? w.items.filter((p) => w.sel.has(p.id) || p.data.t === 'line') : w.items; app.toast('正在做圖…', { ms: 20000 }); try { const blob = await picture(v.el, board(), some.filter((p) => !p.ghost)); if (!v.alive) return; await save(blob, board().title + '.jpg', 'image/jpeg'); app.toast('做好了'); } catch (e) { stage.fail(e); } }
    v.draw(() => {
      const b = board(); if (!b) { v.foot(); v.right(); return empty({ icon: 'sticky-note', title: '這面牆已經不在了', text: '可能剛剛被刪掉。', action: { label: '回到目錄', kind: 'ghost', onclick: () => v.close() } }); }
      v.el.dataset.wall = b.data.wall || 'linen'; w.draw(); const n = w.items.filter((p) => p.data.t !== 'line').length; v.title(b.title, { sub: n ? n + ' 張' : null }); const sig = [b.ver, n, c.back.length, [...w.sel].map((k) => s.get(k)?.ver).join()].join('|'); if (sig !== last || !v.f) { last = sig; tools(); }
      return [w.el, !n && h('div.brd-first', { key: 'first' }, h('button', { onclick: () => act.photos(null).catch((e) => stage.fail(e)), disabled: c.locked() }, h('span', icon('image-plus', 26)), h('b', '貼第一張照片')), h('p', '也可以從下面拿便利貼、連結和色票，', h('br'), '往上拖到牆上。'))];
    });
    tools(); if (o.pin) setTimeout(() => { if (!v.alive) return; const p = s.get(o.pin); if (!p) { app.toast('這一張已經被拿掉了。'); return; } const ids = p.data.t === 'line' ? [p.data.a, p.data.b] : [p.id]; w.fit(ids, { most: 1 }); w.pick([p.id]); }, 380);
  });
}

/** 清單：同樣的內容，用一般的列來看。讀屏、鍵盤、找東西都走這裡 */
function index(app, id, w, act, more) {
  const s = app.store; let q = '', kind = null;
  app.page((v) => {
    v.title('清單', { sub: s.get(id)?.title }); v.el.classList.add('brd-list'); const lead = (p) => { const t = p.data.t; if (t === 'photo') { const m = h('img', { alt: '' }); shot(p.data.b, 0).then((u) => { m.src = u; }, () => {}); return h('span.brd-lead', { key: p.id + p.data.b, keep: true }, m); } return h('span.brd-lead', { style: t === 'color' ? { background: p.data.c } : t === 'note' ? { background: PAPERS[p.data.c]?.[1] } : null }, t === 'color' || t === 'note' ? null : icon(KINDS[t][1], 18)); };
    v.draw(() => {
      const all = s.list('pin', { parent: id }), flat = reading(all.filter((p) => p.data.t !== 'line').map(w.geo)).map((g) => g.p), lines = all.filter((p) => p.data.t === 'line'), has = Object.keys(KINDS).filter((k) => all.some((p) => p.data.t === k)), t = q.trim().toLowerCase(), hit = [...flat, ...lines].filter((p) => (!kind || p.data.t === kind) && (!t || (p.title + ' ' + p.body + ' ' + (p.data.u || '') + ' ' + (p.data.c || '')).toLowerCase().includes(t)));
      const label = (p) => (p.data.t === 'line' ? ends(p) : p.data.t === 'photo' ? p.title || '照片' : p.data.t === 'color' ? p.title || p.data.c : p.data.t === 'link' ? p.title || host(p.data.u) : p.body.split('\n')[0]), ends = (p) => { const f = (k) => { const x = s.get(k); return x ? label(x).slice(0, 12) : '不在了'; }; return f(p.data.a) + (p.data.s === 'arrow' ? ' → ' : ' — ') + f(p.data.b); };
      return [finder({ value: q, placeholder: '找這面牆上的東西', oninput: (x) => { q = x; v.redraw(); } }), has.length > 1 && chips([[null, '全部'], ...has.map((k) => [k, KINDS[k][0]])], kind, (k) => { kind = k; v.redraw(); }, { line: true, label: '種類', key: 'kind' }),
        hit.length ? list(hit.slice(0, 400).map((p) => row({ key: p.id, lead: lead(p), title: h('span', { 'data-no-hans': '' }, label(p)), sub: KINDS[p.data.t][0] + '，' + by(p.author === app.me ? '我' : app.room.nameOf(p.author), time.ago(p.made)) + '貼的', chevron: false, onclick: (e) => app.stage.menu(e.currentTarget, [p.data.t !== 'line' && { icon: 'map-pin', label: '在牆上看', run: () => { v.close(); w.fit([p.id], { most: 1 }); w.pick([p.id]); } }, p.data.t !== 'line' && s.get(id)?.state !== 'lock' && { icon: 'pencil', label: p.data.t === 'photo' ? '看大圖' : '改內容', run: () => act.open(p) }, ...more([p])]) }))) : empty({ key: 'no', small: true, title: all.length ? '沒有找到' : '牆上還沒有東西' })];
    });
  });
}

export default {
  async open(app, item) {
    await css(import.meta.url, './board.css'); const s = app.store, x = item && s.get(item); home(app);
    if (x?.kind === 'board') page(app, x.id); else if (x?.kind === 'pin' && s.get(x.parent)) page(app, x.parent, { pin: x.id }); else if (item) app.toast('這個已經被刪掉了。');
  },
  brief(app) { const l = app.store.list('board').sort((a, b) => b.changed - a.changed); return l.length ? l[0].title + '，' + app.store.list('pin', { parent: l[0].id, where: (p) => p.data.t !== 'line' }).length + ' 張' : ''; }
};
