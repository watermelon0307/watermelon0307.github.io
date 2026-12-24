// 共同 OC：牛皮紙夾裡的人事資料。空白的格子直接寫；寫過的要改，先用紅筆寫在旁邊，養他的人都蓋了章才換上去。
import { h, svg, icon, iconBtn, btn, row, list, avatar, empty, range, time } from '../../social/kit.mjs';
import { pid, uuid } from '../../social/net.mjs';
import { pickPhotos, putBlob, blobURL } from '../../social/media.mjs';
import { crop } from '../../social/crop.mjs';
import { marks, myMark, markCount } from '../store.mjs';
import { write } from './pen.mjs';
import { noteBox } from './margin.mjs';
import { seal } from './fork.mjs';
import { owners, asks, waits, lastSeen, saw } from './book.mjs';
import { paras, plain, head, BREAK } from './words.mjs';
import { setup } from './desk.mjs';
import { outBook } from './out.mjs';

const FACTS = ['年齡', '生日', '身高', '職業', '住在', '聲音'], TRAITS = [['安靜', '吵鬧'], ['膽小', '莽撞'], ['心軟', '心硬'], ['隨便', '講究'], ['黏人', '獨來獨往']];
const photo = (id, alt = '') => h('img', { alt, draggable: false, ref: (n) => queueMicrotask(() => { if (!n.isConnected || n.dataset.id === id) return; n.dataset.id = id; blobURL(id).then((u) => { n.src = u; }, () => {}); }) });
const noFace = () => svg('svg', { viewBox: '0 0 60 80', 'data-so': '', 'aria-hidden': 'true' }, svg('circle', { cx: 30, cy: 31, r: 13 }), svg('path', { d: 'M4 80c0-20 11-28 26-28s26 8 26 28z' }));
const val = (e, k) => (k === 'title' ? e.title : k === 'body' ? e.body : e.data[k]) ?? null, same = (a, b) => (a ?? '') === (b ?? '');
/** 欄位叫什麼 */
const label = (app, k) => ({ title: '名字', body: '背景', b: '照片', say: '一句話', like: '喜歡', hate: '討厭' }[k] || (k[0] === 'f' ? k.slice(2) : k[0] === 'x' ? TRAITS[+k.slice(2)]?.join('或') : k[0] === 'r' ? '和' + (app.store.get(k.slice(2))?.title || '那個人') + '的關係' : k));
const facts = (e) => [...new Set([...FACTS, ...Object.keys(e.data).filter((k) => k.startsWith('f:')).map((k) => k.slice(2))])];

// ---------- 提議、同意 ----------
const patchOf = (set) => { const { title, body, ...data } = set, p = { data }; if (title != null) p.title = title; if (body != null) p.body = body; return p; };
async function apply(app, eid, set) { await app.store.save(eid, patchOf(set), { force: true }); }
/** 同意到齊了就換上去：誰先看到誰換，換兩次也一樣 */
async function settle(app, w, a) { const own = owners(app, w); if (a.state || waits(a, own).length) return false; const e = app.store.get(a.parent); if (!e) return false; await apply(app, e.id, a.data.set); await app.store.save(a.id, { state: 'in', data: { done: Math.round(app.store.now()) } }, { force: true }); return true; }
/** 空白的格子（或只有我一個人養）直接寫上去；其他的先用紅筆寫著等蓋章。改回原本的樣子＝不改了 */
export async function propose(app, wid, eid, set) {
  const s = app.store, own = owners(app, s.get(wid)), e = s.get(eid), old = s.list('amend', { parent: eid }).find((a) => !a.state && a.author === pid()), now = {}, all = { ...(old?.data.set || {}) }; let red = false;
  for (const [k, x] of Object.entries(set)) { if (own.includes(pid()) && (own.length === 1 || (val(e, k) ?? '') === '')) { if (!same(val(e, k), x)) now[k] = x; if (k in all) { delete all[k]; red = true; } } else if (same(val(e, k), x)) { if (k in all) { delete all[k]; red = true; } } else if (!(k in all) || !same(all[k], x)) { all[k] = x; red = true; } }
  if (Object.keys(now).length) await apply(app, eid, now); if (!red) return; const keys = Object.keys(all);
  if (!keys.length) { await s.drop(old.id); app.toast('擦掉了，照原本的'); return; }
  const patch = { title: keys.map((k) => label(app, k)).join('、').slice(0, 100), data: { set: all, was: Object.fromEntries(keys.map((k) => [k, val(e, k)])) } }; if (old) await s.save(old.id, patch, { force: true }); else await s.add('amend', { parent: eid, ...patch });
  const left = own.filter((p) => p !== pid()).map((p) => app.room.nameOf(p)); app.toast('先用紅筆寫著，等' + left.slice(0, 2).join('、') + (left.length > 2 ? '他們' : '') + '蓋章');
}
/** 這一格現在有沒有人想改：[要改成什麼, 誰] */
const penned = (list_, k) => { const a = list_.find((x) => k in (x.data.set || {})); return a ? [a.data.set[k], a] : null; };

export function oc(app, id, { part } = {}) {
  const { store: s, stage } = app;
  return app.push((v) => {
    const w0 = s.get(id), get = () => s.get(id) || w0, seen = lastSeen(id); let cur = part && s.get(part)?.kind === 'entry' ? part : null, box = null, boxOf = null, busy = false; v.el.classList.add('cowrite-oc');
    const add = async () => { const t = await stage.ask({ title: '新的角色', placeholder: '他叫什麼名字', max: 24, ok: '開一份檔案' }); if (!t) return; const nid = uuid(); cur = nid; await s.add('entry', { parent: id, title: t, pos: s.after(s.list('entry', { parent: id })) }, nid).catch((e) => stage.fail(e)); v.redraw(); };
    const ask = async (k, o) => { const e = s.get(cur), p = penned(open(), k), x = await stage.ask({ title: label(app, k), value: p && p[1].author === pid() ? p[0] || '' : val(e, k) || '', max: 60, allowEmpty: true, ...o }); if (x == null) return; await propose(app, id, cur, { [k]: x.trim() || null }).catch((y) => stage.fail(y)); };
    const open = () => asks(app, get()).filter((a) => a.parent === cur);
    const face = app.run(async () => { const [f] = await pickPhotos({ multi: false, side: 1400 }); if (!f) return; const cut = await crop(stage, f.data, { title: '裁成大頭照', ratio: 3 / 4, side: 900 }); if (!cut) return; await propose(app, id, cur, { b: await putBlob(app.room.id, cut.data || cut, '角色') }); });
    const traits = () => { const e = s.get(cur), x = TRAITS.map((_, i) => val(e, 'x:' + i) ?? 0); let hit = false; const l = stage.sheet({ title: '性格', body: () => h('div.cowrite-traits', TRAITS.map(([a, b], i) => h('div', { key: a }, h('span', a), range(x[i], (n) => { x[i] = Math.round(n); hit = true; }, { min: -3, max: 3, step: 1, label: a + '到' + b, key: 'r' + i }), h('span', b)))), foot: () => btn('就這樣', app.run(async () => { l.close(); if (hit) await propose(app, id, cur, Object.fromEntries(x.map((n, i) => ['x:' + i, n]))); }), { kind: 'main', block: true }) }); };
    const story = () => { const e = s.get(cur), p = penned(open(), 'body'); write(app, { key: 'b.' + cur.slice(0, 12), w: get(), title: e.title + '的背景', value: (p && p[1].author === pid() ? p[0] : e.body) || '', hint: '他從哪裡來，怕什麼，為什麼留下來', most: 7000, ok: '寫上去', bare: true, save: (body) => propose(app, id, e.id, { body }) }); };
    const tie = async (to) => { const l = s.list('entry', { parent: id }).filter((x) => x.id !== cur); let k = to; if (!k) { if (!l.length) { app.toast('先開另一個角色的檔案'); return; } k = await stage.choose({ title: '和誰', items: l.map((x) => ({ id: x.id, title: x.title })) }); if (!k) return; } await ask('r:' + k, { title: s.get(cur).title + '和' + s.get(k).title, placeholder: '例如：同班，欠他一把傘', max: 40 }); };

    // ---------- 一格 ----------
    /** 印好的字、紅筆改過的字。old 劃掉，新的寫旁邊，後面簽名 */
    const ink = (e, k, o = {}) => { const x = val(e, k), p = penned(o.pens, k), show = o.show || ((y) => y); if (!p) return x == null || x === '' ? h('span.nil', o.nil || '') : h('span', { 'data-no-hans': '' }, show(x)); return [x == null || x === '' ? null : h('del', { 'data-no-hans': '' }, show(x)), h('ins', { 'data-no-hans': '' }, p[0] == null ? '（擦掉）' : show(p[0]), h('small', '　' + app.room.nameOf(p[1].author)))]; };
    const cell = (e, k, pens, fn, o) => h('button.cell', { key: k, onclick: fn }, h('i', { 'data-no-hans': '' }, o?.name || label(app, k)), h('b', ink(e, k, { pens, ...o })));
    v.draw(() => {
      const w = get(), l = s.list('entry', { parent: id }), own = owners(app, w), me = own.includes(pid()); if (!l.some((x) => x.id === cur)) cur = l[0]?.id || null; v.title(w.title || '共同 OC', { sub: own.length > 1 ? own.map((p) => (p === pid() ? '我' : app.room.nameOf(p))).slice(0, 4).join('、') + '一起養' : null });
      if (!l.length) { v.foot(btn('開第一份檔案', add, { kind: 'main', block: true })); return h('div.none', { key: 'none' }, h('div.folder', { 'aria-hidden': 'true' }, h('i'), h('span', noFace())), h('h2', '還沒有人住進來'), h('p', '先取名字，其他的慢慢想。')); }
      const e = s.get(cur), pens = open(), need = pens.filter((a) => me && !myMark(a, 'agree')), log = s.list('amend', { parent: cur }).filter((a) => a.state).sort((a, b) => b.changed - a.changed), back = l.filter((x) => x.id !== cur && x.data['r:' + cur]), ties = l.filter((x) => x.id !== cur && (val(e, 'r:' + x.id) || penned(pens, 'r:' + x.id))), like = !!myMark(e, 'like'); if (boxOf !== cur) { boxOf = cur; box = noteBox(app, cur); }
      v.foot(need.length ? btn('有 ' + need.reduce((n, a) => n + Object.keys(a.data.set).length, 0) + ' 處修改等你蓋章', () => review(app, id, cur), { kind: 'main', block: true }) : pens.length ? btn('紅筆改的 ' + pens.reduce((n, a) => n + Object.keys(a.data.set).length, 0) + ' 處', () => review(app, id, cur), { kind: 'ghost', block: true }) : null);
      const p = penned(pens, 'b'), has = facts(e), side = (k) => paras((val(e, k) || '').replace(/[、,，]/g, '\n')).filter((x) => x !== BREAK);
      return [h('nav.tabs', { key: 'tabs', role: 'tablist' }, l.map((x) => h('button', { key: x.id, role: 'tab', 'aria-selected': x.id === cur, onclick: () => { cur = x.id; v.body.scrollTop = 0; v.redraw(); } }, h('span', { 'data-no-hans': '' }, x.title), asks(app, w).some((a) => a.parent === x.id && me && !myMark(a, 'agree')) ? h('u', { 'aria-label': '有修改' }) : null)), h('button.add', { key: 'add', onclick: add, 'aria-label': '新的角色' }, icon('plus'))),
        h('article.sheet', { key: cur }, h('div.id', { key: 'id' }, h('button.pic', { onclick: face, 'aria-label': e.data.b ? '換照片' : '貼照片' }, (p ? p[0] : e.data.b) ? photo(p ? p[0] : e.data.b, e.title) : h('span.no', noFace(), h('small', '貼照片')), p ? h('small.new', '想換成這張') : null, svg('svg', { viewBox: '0 0 20 50', class: 'clip', 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: 'M6 14v26a4.6 4.6 0 0 0 9 0V9a6 6 0 0 0-12 0v29' }))), h('div.nm', h('button.name', { onclick: () => ask('title', { max: 24, allowEmpty: false }) }, ink(e, 'title', { pens })), h('button.say', { onclick: () => ask('say', { placeholder: '他常說的一句話', max: 60 }) }, ink(e, 'say', { pens, nil: '他常說的一句話', show: (x) => '「' + x + '」' })))),
          h('div.facts', { key: 'f' }, has.map((k) => cell(e, 'f:' + k, pens, () => ask('f:' + k, { max: 40 }))), h('button.cell.more', { onclick: async () => { const k = await stage.ask({ title: '加一格', placeholder: '例如：綽號、怕的東西', max: 8 }); if (k) ask('f:' + k.replace(/[:\s]/g, ''), { max: 40 }); } }, icon('plus'), '加一格')),
          h('button.traits', { key: 'x', onclick: traits, 'aria-label': '性格' }, TRAITS.map(([a, b], i) => { const x = val(e, 'x:' + i), q = penned(pens, 'x:' + i); return h('span', { key: a }, h('i', a), h('u', x != null ? h('b', { class: q && 'old', style: { left: ((x + 3) / 6) * 100 + '%' } }) : null, q ? h('b.new', { style: { left: (((q[0] ?? 0) + 3) / 6) * 100 + '%' } }) : null), h('i', b)); })),
          h('div.two', { key: 'l' }, ['like', 'hate'].map((k) => h('button', { key: k, onclick: () => ask(k, { placeholder: '用頓號隔開', max: 120, multi: true }) }, h('i', label(app, k)), penned(pens, k) ? h('b', ink(e, k, { pens })) : side(k).length ? side(k).map((x, i) => h('b', { key: i, 'data-no-hans': '' }, x)) : h('b.nil', '還沒想到')))),
          h('button.body', { key: 'b', onclick: story }, h('i', '背景'), penned(pens, 'body') ? h('p', ink(e, 'body', { pens, show: (x) => head(x, 90) })) : e.body ? paras(e.body).map((x, i) => h('p', { key: i, 'data-no-hans': '' }, x === BREAK ? '＊' : plain(x))) : h('p.nil', '還沒寫')),
          h('div.ties', { key: 'r' }, h('i', '關係'), ties.map((x) => h('button', { key: x.id, onclick: () => tie(x.id) }, h('span.mini', x.data.b ? photo(x.data.b) : noFace()), h('b', { 'data-no-hans': '' }, x.title), h('span', ink(e, 'r:' + x.id, { pens })))), back.map((x) => h('button.back', { key: 'k' + x.id, onclick: () => { cur = x.id; v.body.scrollTop = 0; v.redraw(); } }, h('span.mini', x.data.b ? photo(x.data.b) : noFace()), h('b', { 'data-no-hans': '' }, x.title + '說'), h('span', { 'data-no-hans': '' }, x.data['r:' + cur]))), h('button.cell.more', { onclick: () => tie() }, icon('plus'), '加一個關係'))),
        h('div.cowrite-log', { key: 'log' }, h('div.cowrite-by', h('small', '建檔 ' + time.fullDate(e.made)), iconBtn('heart', '喜歡', () => s.mark(cur, 'like', like ? null : true).catch((x) => stage.fail(x)), { on: like, fill: like, badge: markCount(e, 'like') || null })), log.slice(0, 6).map((a) => h('div', { key: a.id, class: a.state === 'no' && 'no' }, h('span', { 'data-no-hans': '' }, a.title), h('small', { 'data-no-hans': '' }, app.room.nameOf(a.author) + '，' + time.date(a.changed)), a.state === 'in' ? h('span.sl', marks(a, 'agree').map((m) => seal(app, m.p))) : h('small', '沒有改')))),
        h('div.cowrite-notes', { key: 'n' }, box.list()), box.field];
    });
    v.right(iconBtn('more', '更多', (ev) => { const w = get(), e = s.get(cur), own = w.author === pid() || app.lead, l = s.list('entry', { parent: id }); stage.menu(ev.currentTarget, [l.length > 1 && { icon: 'workflow', label: '關係圖', run: () => chart(app, id) }, e && { icon: 'send', label: '把' + e.title + '發到聊天', run: () => app.share(e, e.title).catch((x) => stage.fail(x)) }, { icon: 'share', label: '匯出和發表', run: () => outBook(app, id) }, { icon: 'settings', label: '設定', run: () => setup(app, id, { gone: () => { v.gone = true; v.close(); } }) }, e && (e.author === pid() || own) && { icon: 'trash', label: '刪掉' + e.title, bad: true, run: () => s.drop(e.id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(e.id).catch((x) => stage.fail(x)) } }), (x) => stage.fail(x)) }].filter(Boolean)); }));
    /** 章都蓋齊了、可是還沒換上去的（蓋完剛好斷線）：看到的人順手換 */
    const tidy = async () => { if (busy || !owners(app, get()).includes(pid())) return; busy = true; try { for (const a of asks(app, get())) if (!waits(a, owners(app, get())).length) await settle(app, get(), a); } catch { /* 對方那邊也會換 */ } busy = false; };
    v.on(s.on(() => { if (v.gone) return; if (!s.get(id)) { if (s.loaded === true) { app.toast('這份檔案已經被刪掉了'); v.close(); } return; } v.redraw(); tidy(); })); v.on(() => saw(id, s.now())); if (seen === 0) saw(id, s.now()); tidy();
  });
}

/** 紅筆改了什麼：一條一條看，蓋章或先不要 */
export function review(app, id, eid) {
  const { store: s, stage } = app, show = (k, x) => (x == null || x === '' ? h('span.nil', '空白') : k === 'b' ? h('span.pv', photo(x)) : k[0] === 'x' ? h('span', x === 0 ? '中間' : TRAITS[+k.slice(2)][x < 0 ? 0 : 1] + ' ' + Math.abs(x)) : h('span', { 'data-no-hans': '' }, x));
  const l = stage.sheet({ title: '紅筆改的', full: true, onClose: () => off(), body: () => {
    const w = s.get(id), e = s.get(eid); if (!w || !e) return null; const own = owners(app, w), all = asks(app, w).filter((a) => a.parent === eid); if (!all.length) return empty({ icon: 'stamp', title: '都改好了', small: true });
    return all.map((a) => { const mine = a.author === pid(), left = waits(a, own), can = own.includes(pid()) && !myMark(a, 'agree'); return h('section.cowrite-amend', { key: a.id }, h('div.cowrite-by', avatar(app.room.person(a.author), 32), h('b', { 'data-no-hans': '' }, app.room.nameOf(a.author)), h('small', time.ago(a.changed))), Object.entries(a.data.set).map(([k, x]) => h('div.ch', { key: k }, h('i', { 'data-no-hans': '' }, label(app, k)), h('del', show(k, val(e, k))), h('ins', show(k, x)))),
      h('div.st', h('span.sl', marks(a, 'agree').map((m) => seal(app, m.p))), h('small', { 'data-no-hans': '' }, left.length ? '等' + left.map((p) => (p === pid() ? '你' : app.room.nameOf(p))).join('、') : '')),
      h('div.cowrite-foot2', can ? [btn('先不要', app.run(() => s.save(a.id, { state: 'no' }, { force: true })), { kind: 'ghost' }), btn('蓋章同意', app.run(async () => { await s.mark(a.id, 'agree', true); await settle(app, s.get(id), s.get(a.id)); }), { kind: 'main', icon: 'stamp' })] : mine ? btn('擦掉，不改了', app.run(() => s.drop(a.id)), { kind: 'ghost' }) : null)); });
  } }); const off = s.on(() => { if (!l.open) return; if (!s.get(eid) || !asks(app, s.get(id) || { id }).some((a) => a.parent === eid)) l.close(); else l.redraw(); }); return l;
}

/** 關係圖：照片釘在板子上，線上寫著誰怎麼說誰 */
function chart(app, id) {
  const s = app.store;
  return app.page((v) => {
    v.title('關係圖'); v.el.classList.add('cowrite-ties');
    v.draw(() => {
      const l = s.list('entry', { parent: id }).slice(0, 14); if (!l.length) return null; const W = 360, H = l.length > 6 ? 520 : 430, at = l.map((_, i) => { const a = -Math.PI / 2 + (i / l.length) * Math.PI * 2; return l.length === 1 ? [W / 2, H / 2] : [W / 2 + Math.cos(a) * W * .35, H / 2 + Math.sin(a) * H * .36]; }), lines = [];
      l.forEach((a, i) => l.forEach((b, j) => { const t = a.data['r:' + b.id]; if (t) lines.push({ i, j, t, two: !!b.data['r:' + a.id] }); }));
      return [h('div.board', { key: 'b', style: { aspectRatio: W + ' / ' + H } }, svg('svg', { viewBox: `0 0 ${W} ${H}`, 'data-so': '', 'aria-hidden': 'true' }, lines.map((x) => { const [a, b] = [at[x.i], at[x.j]], dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1, k = x.two ? 16 : 5, m = [(a[0] + b[0]) / 2 - (dy / n) * k, (a[1] + b[1]) / 2 + (dx / n) * k]; x.m = m; return svg('path', { key: x.i + '-' + x.j, d: `M${a[0]} ${a[1]}Q${m[0] - (dy / n) * k} ${m[1] + (dx / n) * k} ${b[0]} ${b[1]}` }); })),
        lines.map((x) => h('span.t', { key: x.i + '-' + x.j, 'data-no-hans': '', style: { left: (x.m[0] / W) * 100 + '%', top: (x.m[1] / H) * 100 + '%' } }, x.t)), l.map((e, i) => h('span.who', { key: e.id, style: { left: (at[i][0] / W) * 100 + '%', top: (at[i][1] / H) * 100 + '%', '--r': ((i * 37) % 7) - 3 + 'deg' } }, h('span.pv', e.data.b ? photo(e.data.b) : noFace()), h('b', { 'data-no-hans': '' }, e.title)))),
        lines.length ? list(lines.map((x) => row({ key: x.i + '-' + x.j, title: l[x.i].title + '說' + l[x.j].title, sub: x.t, wrap: true }))) : h('p.cowrite-hint', { key: 'n' }, '在角色的檔案裡加關係，這裡就會連起來')];
    });
  });
}
