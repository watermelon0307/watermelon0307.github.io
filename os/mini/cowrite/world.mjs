// 設定集：一本小辭典。頁眉是這一頁的頭尾兩條，側邊切了分類索引；詞條裡的 [[名字]] 會連到另一條，還沒寫的先空著。
import { h, icon, iconBtn, btn, chips, input, avatar, time } from '../../social/kit.mjs';
import { pid, uuid } from '../../social/net.mjs';
import { pickPhotos, putBlob, blobURL } from '../../social/media.mjs';
import { myMark, markCount } from '../store.mjs';
import { write } from './pen.mjs';
import { past, noteBox } from './margin.mjs';
import { lastSeen, saw, pens } from './book.mjs';
import { paras, bits, linksIn, plain, han, BREAK } from './words.mjs';
import { setup, coverPage } from './desk.mjs';
import { outBook } from './out.mjs';

const OTHER = { id: '', n: '其他' }, zh = (a, b) => a.title.localeCompare(b.title, 'zh-Hant'), photo = (id) => h('img', { alt: '', draggable: false, ref: (n) => queueMicrotask(() => { if (!n.isConnected || n.dataset.id === id) return; n.dataset.id = id; blobURL(id).then((u) => { n.src = u; }, () => {}); }) });
const catsOf = (w) => [...(w.data.cats || []), OTHER], catOf = (w, e) => catsOf(w).find((c) => c.id === (e.data.cat || '')) || OTHER;
/** 名字 → 詞條；別名（data.aka）也算 */
function names(app, id) { const m = new Map(); for (const e of app.store.list('entry', { parent: id })) { m.set(e.title, e); for (const a of (e.data.aka || '').split('、')) if (a) m.set(a, e); } return m; }
/** 有人提到、可是還沒寫的：[[名字, 被提到幾次]] */
function missing(app, id, m) { const n = new Map(); for (const e of app.store.list('entry', { parent: id })) for (const x of linksIn(e.body)) if (!m.has(x)) n.set(x, (n.get(x) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1]); }
const said = (t, link) => bits(t).map((x) => (typeof x === 'string' ? x : x.em ? h('em', x.em) : link(x.to, x.text)));

export function world(app, id, { part } = {}) {
  const { store: s, stage } = app;
  return app.push((v) => {
    const w0 = s.get(id), get = () => s.get(id) || w0, seen = lastSeen(id); let cat = null, q = '', find = false, most = 80; v.el.classList.add('cowrite-world');
    const typed = input({ value: '', placeholder: '找一條', label: '找一條', type: 'search', oninput: (t) => { q = t.trim(); most = 80; v.redraw(); } }), go = (e) => entry(app, id, e.id);
    const page = (w, all) => { const c = catsOf(w), order = new Map(c.map((x, i) => [x.id, i])), k = (e) => order.get(e.data.cat || '') ?? c.length - 1; return all.filter((e) => (cat == null || catOf(w, e).id === cat) && (!q || (e.title + (e.data.aka || '') + (e.data.say || '') + e.body).includes(q))).sort((a, b) => k(a) - k(b) || zh(a, b)); };
    v.draw(() => {
      const w = get(), all = s.list('entry', { parent: id }), m = names(app, id), l = page(w, all), shown = l.slice(0, most), cs = catsOf(w).filter((c) => c.id || all.some((e) => !catOf(w, e).id)); let head = null;
      v.title(w.title || '設定集', { sub: pens(app, w)[0] ? app.room.nameOf(pens(app, w)[0]) + '正在寫' : null }); if (cat != null && !cs.some((c) => c.id === cat)) cat = null;
      const link = (to, text) => (m.has(to) ? h('a.ref', { role: 'link', tabindex: '-1' }, text) : h('span.ref.no', text)), gaps = cat == null && !q ? missing(app, id, m).slice(0, 20) : [];
      v.foot(find ? h('div.mi-quick', typed, iconBtn('x', '不找了', () => { find = false; q = ''; typed.value = ''; v.redraw(); })) : h('div.cowrite-foot', iconBtn('search', '找一條', () => { find = true; v.redraw(); requestAnimationFrame(() => typed.focus()); }), btn('寫一條', () => edit(app, id, null, { cat: cat || '' }), { kind: 'main', icon: 'plus' }), iconBtn('shuffle', '隨便翻一條', () => { if (l.length) go(l[Math.floor(Math.random() * l.length)]); }, { disabled: !l.length })));
      return [h('div.guide', { key: 'g', 'aria-hidden': 'true' }, h('b', { 'data-no-hans': '' }, shown[0]?.title || w.title || ''), h('i'), h('b', { 'data-no-hans': '' }, shown.length > 1 ? shown.at(-1).title : '')),
        h('nav.thumbs', { key: 't', 'aria-label': '分類' }, h('button', { key: 'all', 'aria-pressed': cat == null, onclick: () => { cat = null; most = 80; v.body.scrollTop = 0; v.redraw(); } }, '全部'), cs.map((c) => h('button', { key: c.id || 'x', 'aria-pressed': cat === c.id, onclick: () => { cat = c.id; most = 80; v.body.scrollTop = 0; v.redraw(); } }, h('span', { 'data-no-hans': '' }, c.n)))),
        all.length ? null : h('div.start', { key: 'e' }, h('b', '從第一條開始'), h('p', '一個人、一個地方，或這裡的一條規矩。')), all.length && !l.length ? h('p.cowrite-hint', { key: 'n' }, q ? '沒有找到「' + q + '」' : '這一類還沒有詞條') : null,
        h('div.cols', { key: 'l' }, shown.map((e) => { const c = catOf(w, e), top = c.id !== head; head = c.id; return [top && cat == null ? h('h2.cat', { key: 'c' + c.id }, c.n) : null, h('button.en', { key: e.id, onclick: () => go(e), 'aria-label': e.title }, e.data.b ? h('span.pic', photo(e.data.b)) : null, h('b', { 'data-no-hans': '' }, e.title), h('i', '［' + [...c.n][0] + '］'), e.author !== pid() && seen && e.changed > seen ? h('u', { 'aria-label': '有新的' }) : null, h('span', { 'data-no-hans': '' }, e.data.say ? e.data.say + '　' : null, said((paras(e.body).filter((x) => x !== BREAK)[0] || '').slice(0, 160), link)))]; }), gaps.length ? [h('h2.cat', { key: 'gap' }, '還沒寫的'), gaps.map(([t, n]) => h('button.gap', { key: 'g' + t, onclick: () => edit(app, id, null, { title: t }) }, h('b', { 'data-no-hans': '' }, t), h('small', n > 1 ? n + ' 條提到' : '有一條提到'), icon('plus')))] : null),
        l.length > most ? h('div.cowrite-more', { key: 'more' }, btn('再往後翻', () => { most += 80; v.redraw(); }, { kind: 'ghost' })) : null];
    });
    v.right(iconBtn('more', '更多', (e) => { const w = get(), own = w.author === pid() || app.lead; stage.menu(e.currentTarget, [{ icon: 'send', label: '發到聊天', run: () => app.share(w, w.title || '設定集').catch((x) => stage.fail(x)) }, { icon: 'share', label: '匯出和發表', run: () => outBook(app, id) }, own && { icon: 'image', label: '封面', run: () => coverPage(app, id) }, { icon: 'settings', label: '設定和分類', run: () => setup(app, id, { gone: () => { v.gone = true; v.close(); } }) }].filter(Boolean)); }));
    v.on(s.on(() => { if (v.gone) return; if (!s.get(id)) { if (s.loaded === true) { app.toast('這一本已經被刪掉了'); v.close(); } return; } v.redraw(); })); v.on(() => saw(id, s.now())); if (part && s.get(part)) queueMicrotask(() => entry(app, id, part));
  });
}

/** 寫或改一條 */
function edit(app, id, e, o = {}) {
  const s = app.store, w = s.get(id), d = e?.data || {}; let cat = d.cat ?? o.cat ?? '', shot = d.b || null, more = { say: d.say || '', aka: d.aka || '' };
  const say = input({ value: more.say, max: 60, placeholder: '一句話說它是什麼', label: '一句話說它是什麼', oninput: (t) => { more.say = t; } }), aka = input({ value: more.aka, max: 60, placeholder: '別的叫法，用頓號隔開', label: '別的叫法', oninput: (t) => { more.aka = t; } });
  const pick = app.run(async (v) => { const [f] = await pickPhotos({ multi: false, side: 1000 }); if (!f) return; shot = await putBlob(app.room.id, f.data, '設定'); v.redraw(); });
  write(app, { key: e ? 'e.' + e.id.slice(0, 12) : id.slice(0, 8) + '.w.' + (o.title || 'new').slice(0, 20), w, item: e?.id, title: e ? '改這一條' : '寫一條', value: e?.body || '', name: { value: e?.title || o.title || '', hint: '名字' }, hint: '寫它的事。用 [[名字]] 連到另一條', most: 8000, bare: true, ok: e ? '存起來' : '放進去', links: () => s.list('entry', { parent: id, where: (x) => x.id !== e?.id }).map((x) => x.title).sort((x, y) => x.localeCompare(y, 'zh-Hant')),
    check: (body, title) => (!title ? '先寫名字' : (() => { const x = names(app, id).get(title); return x && x.id !== e?.id ? '已經有「' + title + '」了' : null; })()),
    after: (v) => [h('div.cowrite-set', { style: { padding: 0 } }, chips([...(w.data.cats || []).map((c) => [c.id, c.n]), ['', '其他']], cat, (k) => { cat = k; v.redraw(); }, { label: '分類' })), h('div.cowrite-more2', say, aka, h('button.cowrite-drop.small', { onclick: () => pick(v), 'aria-label': shot ? '換一張圖' : '放一張圖' }, shot ? photo(shot) : [icon('image-plus'), h('span', '放一張圖')]))],
    save: async (body, title) => { const data = { cat, say: more.say.trim() || null, aka: more.aka.trim().replace(/[,，;；\/]/g, '、') || null, b: shot }; if (e) await s.save(e.id, { title, body, data }, { force: true }); else { const nid = uuid(); await s.add('entry', { parent: id, title, body, data }, nid); setTimeout(() => entry(app, id, nid), 60); } } });
}

/** 一條攤開來看 */
function entry(app, id, eid) {
  const { store: s, stage } = app;
  return app.page((v) => {
    const box = noteBox(app, eid); v.el.classList.add('cowrite-entry');
    v.draw(() => {
      const w = s.get(id), e = s.get(eid); if (!e || !w) { if (s.loaded === true) { app.toast('這一條被刪掉了'); v.close(); } return null; } const m = names(app, id), c = catOf(w, e), l = s.list('entry', { parent: id }).filter((x) => catOf(w, x).id === c.id).sort(zh), i = l.findIndex((x) => x.id === eid), back = s.list('entry', { parent: id, where: (x) => x.id !== eid && linksIn(x.body).some((t) => m.get(t)?.id === eid) }), like = !!myMark(e, 'like');
      const link = (to, text) => { const x = m.get(to); return x ? h('button.ref', { onclick: () => entry(app, id, x.id), 'data-no-hans': '' }, text) : h('button.ref.no', { onclick: () => edit(app, id, null, { title: to, cat: '' }), 'aria-label': text + '，還沒寫', 'data-no-hans': '' }, text); };
      v.title(c.n, { sub: '第' + han(i + 1) + '條' }); v.foot(h('div.cowrite-foot', iconBtn('chevron-left', '前一條', () => { v.close(); entry(app, id, l[i - 1].id); }, { disabled: i <= 0 }), btn('改這一條', () => edit(app, id, s.get(eid)), { kind: 'main', icon: 'pencil' }), iconBtn('chevron-right', '後一條', () => { v.close(); entry(app, id, l[i + 1].id); }, { disabled: i >= l.length - 1 })));
      return [h('div.top', { key: 't' }, e.data.b ? h('button.pic', { onclick: async () => stage.viewer([await blobURL(e.data.b)], 0), 'aria-label': '看大圖' }, photo(e.data.b)) : null, h('h1', { 'data-no-hans': '' }, e.title), e.data.aka ? h('p.aka', { 'data-no-hans': '' }, '又叫' + e.data.aka) : null, e.data.say ? h('p.say', { 'data-no-hans': '' }, e.data.say) : null),
        h('div.txt', { key: 'b', 'data-no-hans': '' }, paras(e.body).map((x, j) => (x === BREAK ? h('hr', { key: j }) : h('p', { key: j }, said(x, link)))), e.body ? null : h('button.gap', { onclick: () => edit(app, id, s.get(eid)) }, h('b', '還沒寫內容'), icon('pencil'))),
        back.length ? h('div.back', { key: 'k' }, h('h2', '提到這一條的'), back.map((x) => h('button', { key: x.id, onclick: () => entry(app, id, x.id) }, h('b', { 'data-no-hans': '' }, x.title), h('span', { 'data-no-hans': '' }, near(x.body, m, eid))))) : null,
        h('div.cowrite-by', { key: 'by' }, avatar(app.room.person(e.editor || e.author), 28), h('small', { 'data-no-hans': '' }, app.room.nameOf(e.editor || e.author) + '，' + time.ago(e.changed)), e.ver > 1 ? iconBtn('history', '以前的版本', () => past(app, eid, { can: true })) : null, iconBtn('heart', '喜歡', () => s.mark(eid, 'like', like ? null : true).catch((x) => stage.fail(x)), { on: like, fill: like, badge: markCount(e, 'like') || null })),
        h('div.cowrite-notes', { key: 'n' }, box.list()), box.field];
    });
    v.right(iconBtn('more', '更多', (ev) => { const e = s.get(eid); stage.menu(ev.currentTarget, [{ icon: 'send', label: '發到聊天', run: () => app.share(e, e.title).catch((x) => stage.fail(x)) }, (e.author === pid() || app.lead) && { icon: 'trash', label: '刪掉這一條', bad: true, run: () => { v.close(); s.drop(eid).then(() => app.toast('刪掉「' + e.title + '」了', { action: { label: '復原', run: () => s.restore(eid).catch((x) => stage.fail(x)) } }), (x) => stage.fail(x)); } }].filter(Boolean)); }));
  });
}
/** 提到它的那一句：前後各留一點 */
function near(t, m, eid) { for (const p of paras(t)) { if (p === BREAK) continue; const hit = bits(p).find((x) => x.to && m.get(x.to)?.id === eid); if (!hit) continue; const a = plain(p), i = Math.max(0, a.indexOf(hit.text) - 14); return (i ? '…' : '') + a.slice(i, i + 46) + (a.length > i + 46 ? '…' : ''); } return ''; }
