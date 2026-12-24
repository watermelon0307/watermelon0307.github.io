// 版次：這一頁以前長什麼樣子。伺服器替每一頁留最近二十次的內容；兩個人輪流打字很快就會用完，
// 所以隔一陣子再動筆的時候，把「動筆前的樣子」另外存一份（edition）；重要的一版也可以自己取名字定下來。
import { h, icon, iconBtn, btn, avatar, segmented, empty, waiting, broken, time, copy } from '../../social/kit.mjs';
import { pid } from '../../social/net.mjs';
import { blobURL, putBlob, readData } from '../../social/media.mjs';
import { read, one, plain, words, count, fair, pics } from './md.mjs';
import { diff, apart, alike } from './merge.mjs';
import { block, draw } from './look.mjs';
import { Session } from './session.mjs';
import { type } from './page.mjs';
import { titleOf, tint } from './index.mjs';
import { book } from './tree.mjs';

const QUIET = 10 * 6e4, AUTO = 12;   // 安靜多久才算「又開始寫」；每頁最多自動留幾版
const stampless = (t) => t.replace(/^(\s*[-*+] \[)[xX]\]/gm, '$1 ]');   // 只是打勾不用留一版
const data = (text) => readData(new Blob([text || '\n'], { type: 'text/markdown' }));
async function store_(app, page, o) { const b = await putBlob(app.room.id, await data(o.text), '版次.md'); return app.store.add('edition', { title: o.name || '', parent: page, pos: o.ver, data: { b, v: o.ver, t: (o.title || '').slice(0, 120), at: o.at, by: o.by, n: count(o.text), ...(pics(o.text).length ? { pics: pics(o.text).slice(0, 120) } : {}), ...(o.name ? {} : { auto: true }) } }); }   // pics：圖片只有舊的版次還用得到的時候，也不會被當成沒人要的清掉
/** 隔了一陣子又有人開始改：把改之前的樣子留下來。was＝改之前的內容，x＝那時候伺服器上的樣子 */
export async function keep(app, { was, x, text }) {
  const s = app.store; if (!x || !was.text.trim() || s.now() - x.changed < QUIET || stampless(was.text) === stampless(text)) return;
  const all = s.list('edition', { parent: x.id }), autos = all.filter((e) => e.data.auto); if (all.some((e) => e.pos === was.ver)) return;
  await store_(app, x.id, { text: was.text, title: was.title, ver: was.ver, at: x.changed, by: x.editor });
  for (const e of autos.slice(0, Math.max(0, autos.length + 1 - AUTO))) if (e.author === pid() || app.lead) await s.drop(e.id).catch(() => {});
}
const shade = (app, id) => { const r = book(app.store).at(id); return r ? tint(r.root.x, r.root.i) : 't0'; };
const textOf = async (v) => { if (v.body != null) return v.body; const r = await fetch(await blobURL(v.b)); return (v.body = (await r.text()).replace(/^\n$/, '')); };

export function history(app, id) {
  const s = app.store; let rows = null, error = null;
  app.page((v) => {
    v.title('版次', { sub: titleOf(s.get(id)) });
    const load = async () => { try { rows = await s.past(id); error = null; } catch (e) { error = e; } if (v.alive) v.redraw(); }; load();
    const all = () => {   // 新的在上面：現在 → 定下來的、自動留的 → 伺服器留的。十分鐘內連續存的收成一列
      const x = s.get(id), eds = s.list('edition', { parent: id }).map((e) => ({ id: e.id, e, ver: e.data.v, at: e.data.at, by: e.data.by, title: e.data.t || '', b: e.data.b, name: e.title, n: e.data.n })), have = new Set(eds.map((e) => e.ver)), old = [];
      for (const p of (rows || []).filter((p) => !have.has(p.ver))) { const g = old.at(-1); if (g && g.at - p.at < QUIET && !eds.some((e) => e.ver > p.ver && e.ver < g.ver)) { g.more++; continue; } old.push({ id: 'v' + p.ver, ver: p.ver, at: p.at, by: p.editor, title: p.title, body: p.body, more: 0 }); }
      return { now: { id: 'now', ver: x.ver, at: x.changed, by: x.editor, title: x.title, body: x.body, now: true }, list: [...eds, ...old].sort((a, b) => b.ver - a.ver) };
    };
    const line = (k, i, list) => { const next = list[i + 1], d = k.body != null && next?.body != null ? tally(next.body, k.body) : null, who = k.by === pid() ? '我' : app.room.nameOf(k.by);
      return h('li', { key: k.id, class: [k.name && 'named', k.now && 'now'] }, h('button', { onclick: () => (k.now ? v.close() : version(app, id, k, next, list)) }, h('i.dot'), k.name ? h('i.seal', { 'aria-hidden': 'true' }, '定') : null, h('span.t', h('b.so-clip', k.name || (k.now ? '現在' : time.at(k.at))), h('small', who + (k.now || k.name ? '，' + time.at(k.at) : '') + (k.more ? '，存了 ' + (k.more + 1) + ' 次' : ''))),
        d ? h('span.d', { 'aria-label': '多了 ' + d[0] + ' 字，少了 ' + d[1] + ' 字' }, d[0] ? h('ins', '+' + d[0]) : null, d[1] ? h('del', '−' + d[1]) : null) : k.n != null ? h('span.d', k.n.toLocaleString() + ' 字') : null, avatar(app.room.person(k.by), 28))); };
    v.draw(() => { const x = s.get(id); if (!x) return empty({ title: '這一頁已經不在了' }); if (!rows) return error ? broken(error, load) : waiting(); const { now, list } = all();
      return h('article.notes-leaf.write.notes-past', { class: shade(app, id) }, h('i.notes-ear', { 'aria-hidden': 'true' }), h('header.notes-top', h('h1', titleOf(x)), h('p.by', (x.author === pid() ? '我' : app.room.nameOf(x.author)) + '在 ' + time.fullDate(x.made) + '開始寫，改過 ' + (x.ver - 1) + ' 次。')), h('ol', [now, ...list].map(line)), list.length ? null : h('p.notes-void', '還沒有以前的樣子。改過之後，這裡會留下改之前的內容。')); });
    v.foot(btn('把現在這一版定下來', app.run(() => fix(app, id)), { icon: 'stamp', kind: 'main' }));
  });
}
/** 取個名字定下來：不會被後來的修改擠掉 */
async function fix(app, id, k) {
  const s = app.store, x = s.get(id), was = k || { ver: x.ver, at: x.changed, by: x.editor, title: x.title, body: x.body }, name = await app.stage.ask({ title: '這一版叫什麼', placeholder: '例如：交出去的那一版', max: 30, ok: '定下來', allowEmpty: false }); if (!name?.trim()) return;
  const had = k?.e || s.list('edition', { parent: id }).find((e) => e.pos === was.ver && (e.author === pid() || app.lead));   // 剛好自動留過同一版：直接替它取名字
  if (had) await s.save(had.id, { title: name.trim(), data: { auto: null } }, { force: true }); else await store_(app, id, { text: await textOf(was), title: was.title, ver: was.ver, at: was.at, by: was.by, name: name.trim() }); app.toast('定下來了');
}
/** 多了幾個字、少了幾個字 */
function tally(a, b) { let more = 0, less = 0; const n = (t) => count(t), A = read(a).map(one), B = read(b).map(one); for (const [a0, a1, b0, b1] of diff(A, B)) for (const [k, t] of apart(A.slice(a0, a1).join('\n'), B.slice(b0, b1).join('\n'))) if (k > 0) more += n(t); else if (k < 0) less += n(t); return more || less ? [more, less] : null; }

function version(app, id, k, before, list) {
  const s = app.store; let mode = 'now', text = null, old = null, error = null, open = new Set();
  app.page((v) => {
    const ready = async () => { try { text = await textOf(k); old = before ? await textOf(before) : null; error = null; } catch (e) { error = e; } if (v.alive) v.redraw(); }; ready();
    const mine = () => k.e && (k.e.author === pid() || app.lead);
    v.title(k.name || time.at(k.at), { sub: (k.by === pid() ? '我' : app.room.nameOf(k.by)) + '寫的' + (k.name ? '，' + time.at(k.at) : '') });
    v.right(iconBtn('more', '更多', (e) => app.stage.menu(e.currentTarget, [{ icon: 'stamp', label: k.name ? '換個名字' : '把這一版定下來', disabled: !!k.e && !mine(), run: () => fix(app, id, k).catch((x) => app.stage.fail(x)) }, { icon: 'copy', label: '複製全文', run: async () => { if (await copy(fair(read(text || '')))) app.toast('複製了'); } }, mine() && { icon: 'trash', label: '不留這一版了', bad: true, run: async () => { v.close(); try { await s.drop(k.e.id); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(k.e.id).catch((x) => app.stage.fail(x)) } }); } catch (x) { app.stage.fail(x); } } }])));
    v.foot(btn('換回這一版', app.run(async () => { const was = await back(app, id, k, text); v.close(); app.toast('換回來了', { action: { label: '復原', run: () => was().catch((x) => app.stage.fail(x)) } }); }), { kind: 'main', icon: 'rotate' }));
    v.draw(() => {
      const x = s.get(id); if (!x) return empty({ title: '這一頁已經不在了' }); if (text == null) return error ? broken(error, ready) : waiting(); const a = mode === 'now' ? text : old, b = mode === 'now' ? x.body : text;
      return [h('div.notes-seg', { key: 'seg' }, segmented([['now', '跟現在比'], ...(old != null ? [['prev', '跟前一版比']] : []), ['page', '整頁']], mode, (m) => { mode = m; open.clear(); v.redraw(); }, { name: 'notes-cmp', label: '怎麼看' })),
        h('article.notes-leaf.old', { key: 'leaf', class: [type().face, shade(app, id)], style: { '--fs': type().size + 'px' } }, h('i.notes-ear', { 'aria-hidden': 'true' }), mode === 'page' ? [h('header.notes-top', h('h1', k.title || '沒有標題的一頁')), h('div.notes-text', draw(read(text), { still: true }))] : [mode === 'now' && k.title !== x.title ? h('header.notes-top', h('h1.small', marks(apart(k.title || '（沒有標題）', x.title || '（沒有標題）')))) : null, h('p.notes-key', h('ins', mode === 'now' ? '後來加上的' : '這一版加上的'), h('del', mode === 'now' ? '後來拿掉的' : '這一版拿掉的')), h('div.notes-text.proof', proof(a, b, open, () => v.redraw()))])];
    });
  });
}
/** 換回去：先把現在的樣子留一份，再用一般的存檔流程寫回去，別人同時改的也會合進來。回傳「再換回來」 */
async function back(app, id, k, text) {
  const s = app.store, x = s.get(id); if (!s.list('edition', { parent: id }).some((e) => e.pos === x.ver)) await store_(app, id, { text: x.body, title: x.title, ver: x.ver, at: x.changed, by: x.editor }).catch(() => {});
  const put = async (body, title) => { const ses = await Session.of(app, id); try { ses.change(body, title); await ses.send(); if (ses.dirty && ses.state === 'stop') throw new Error(ses.why); } finally { ses.close(); } }; const was = [x.body, x.title]; await put(text, k.title); return () => put(...was);
}

// ---------- 對照 ----------
const marks = (list) => list.map(([k, t]) => (k ? h(k > 0 ? 'ins' : 'del', t) : t));
const family = (b) => (b.t === 'li' || b.t === 'ol' || b.t === 'todo' ? 'list' : b.t);
/** 像校對稿：拿掉的劃線、加上的畫底線，左邊一條修訂線；沒變的地方收起來 */
function proof(a, b, open, redraw) {
  const A = read(a), B = read(b), X = A.map(one), Y = B.map(one), out = []; let at = 0, n = 0; const still = { still: true };
  const same = (x0, x1) => { const len = x1 - x0; if (len <= 4 || open.has(x0)) { for (let i = x0; i < x1; i++) out.push(h('div.same', { key: 's' + i }, block(A[i], i, still))); return; } const edge = [x0 ? 1 : 0, x1 < A.length ? 1 : 0]; if (edge[0]) out.push(h('div.same', { key: 's' + x0 }, block(A[x0], x0, still))); out.push(h('button.fold', { key: 'f' + x0, onclick: () => { open.add(x0); redraw(); } }, icon('more', 16), h('span', len - edge[0] - edge[1] + ' 段沒有變'))); if (edge[1]) out.push(h('div.same', { key: 's' + (x1 - 1) }, block(A[x1 - 1], x1 - 1, still))); };
  const one_ = (kind, b2, c) => { n++; out.push(h('div.' + kind, { key: kind + n }, block(b2, n, { still: true, ...c }))); };
  const whole = (kind, b2) => one_(kind, b2, b2.t === 'img' ? {} : { ink: (s) => h(kind === 'add' ? 'ins' : 'del', plain(s)) });
  const mixed = (p, q) => {
    if (p.t === 'table' && q.t === 'table' && p.rows[0].length === q.rows[0].length) { const P = p.rows.map((r) => r.join('\u0001')), Q = q.rows.map((r) => r.join('\u0001')), rows = [], cells = []; let i = 0; const put = (x, y) => { rows.push(y || x); (y || x).forEach((_, k) => cells.push([x?.[k], y?.[k]])); }; for (const [p0, p1, q0, q1] of diff(P, Q)) { while (i < p0) { put(p.rows[i], p.rows[i]); i++; } const m = Math.min(p1 - p0, q1 - q0); for (let k = 0; k < m; k++) put(p.rows[p0 + k], q.rows[q0 + k]); for (let k = p0 + m; k < p1; k++) put(p.rows[k], null); for (let k = q0 + m; k < q1; k++) put(null, q.rows[k]); i = p1; } while (i < p.rows.length) { put(p.rows[i], p.rows[i]); i++; } let at_ = 0; one_('mix', { t: 'table', rows, al: q.al }, { ink: () => { const [x, y] = cells[at_++]; return x === y ? plain(x) : marks(apart(plain(x || ''), plain(y || ''))); } }); return; }
    if (p.t === 'img' && q.t === 'img' && p.id === q.id) { one_('mix', q, { ink: () => marks(apart(plain(p.s), plain(q.s))) }); return; } if (p.t === 'code' || p.t === 'table' || p.t === 'fork' || p.t === 'img') { whole('cut', p); whole('add', q); return; }
    const x = plain(p.s || ''), y = plain(q.s || ''); one_(x === y ? 'look' : 'mix', q, x === y ? {} : { ink: () => marks(apart(x, y)) }); };
  for (const [a0, a1, b0, b1] of diff(X, Y)) {
    same(at, a0); let i = a0; for (let j = b0; j < b1; j++) { let best = -1, top = .3; for (let k = i; k < a1; k++) { if (family(A[k]) !== family(B[j]) && !(A[k].t === 'p' || B[j].t === 'p')) continue; const w = alike(words(A[k]), words(B[j])); if (w > top) { top = w; best = k; } } if (best < 0) { whole('add', B[j]); continue; } while (i < best) whole('cut', A[i++]); mixed(A[best], B[j]); i = best + 1; } while (i < a1) whole('cut', A[i++]); at = a1;
  }
  same(at, A.length); return out.some((x) => !/(^|\s)(same|fold)(\s|$)/.test(x.className)) ? out : [h('p.notes-hint', { key: 'none' }, '兩版一模一樣。')];
}
