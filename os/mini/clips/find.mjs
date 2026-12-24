// 找東西：搜尋、標籤、一疊一疊，還有剪了兩次的。
import { h, svg, icon, btn, iconBtn, finder, empty } from '../../social/kit.mjs';
import { uuid } from '../../social/net.mjs';
import { mayEdit, frozen, shot } from '../album/shot.mjs';
import { setType } from '../wish/art.mjs';
import { KINDS, kindOf, tagsIn, neat, twins } from './read.mjs';
import { entry, nameOf, short, upright, who } from './cards.mjs';
import { tagsOf } from './add.mjs';
import { openClip } from './one.mjs';

const low = (t) => String(t || '').toLowerCase().replace(/臺/g, '台');
/** 每個詞都要出現過，在哪一欄都可以 */
export function hit(app, x, q) { const all = low([x.title, x.body, x.data.url, x.data.by, x.data.why, tagsIn(x).join(' '), KINDS[kindOf(x)][0], app.room.nameOf(x.author)].join('\n')); return low(q).split(/\s+/).filter(Boolean).every((w) => all.includes(w)); }

/** pick({ tag })：回到前一頁只看那些 */
export function openFind(app, pick) {
  const s = app.store; let q = '', cap = 60;
  return app.page((v) => {
    v.title('搜尋'); v.el.classList.add('clips-view', 'clips-find'); const back = (p) => { v.close(); pick(p); };
    v.body.addEventListener('scroll', () => { const e = v.body; if (v.more && e.scrollTop + e.clientHeight > e.scrollHeight - 800) { cap += 60; v.redraw(); } }, { passive: true });
    v.draw(() => {
      const tags = tagsOf(s), found = q.trim() ? s.list('clip', { where: (x) => hit(app, x, q), sort: (a, b) => b.made - a.made }) : []; v.more = found.length > cap;
      return [h('div.top', { key: 'top' }, finder({ value: q, placeholder: '標題、內容、標籤、誰剪的', oninput: (t) => { q = t; cap = 60; v.redraw(); } })),
        q.trim() ? h('div.clips-sheet', { key: 'got' }, h('div.clips-folio', h('span', { role: 'status' }, found.length ? '找到 ' + found.length + ' 則' : '沒有找到')), found.length ? h('div.all', found.slice(0, cap).map((x) => entry(app, x, () => openClip(app, x.id, { pick: back }), { why: true }))) : h('p.clips-none', '換一個短一點的詞試試看。'))
          : tags.length ? h('div.tagged', { key: 'tags' }, h('h2', '標籤'), h('div.cloud', tags.slice(0, 40).map((t) => h('button', { key: t, onclick: () => back({ tag: t }), 'data-no-hans': '' }, '＃' + t, h('i', String(s.list('clip', { where: (x) => tagsIn(x).includes(t) }).length)))))) : h('p.clips-none', { key: 'no' }, '剪下來的時候加上標籤，這裡就會列出來。')];
    });
    requestAnimationFrame(() => v.body.querySelector('input')?.focus({ preventScroll: true }));
  });
}

// ---------- 一疊一疊 ----------
const piles = (s) => s.list('box', { sort: (a, b) => a.title.localeCompare(b.title, 'zh-Hant-TW') });
async function rename(app, b) { const t = await app.stage.ask({ title: b ? '改名字' : '新的一疊', value: b?.title || '', placeholder: '例如：花蓮行程', max: 20, allowEmpty: false }); if (!t) return null; try { if (b) { await app.store.save(b.id, { title: t }); return b.id; } const id = uuid(); await app.store.add('box', { title: t }, id); return id; } catch (e) { app.stage.fail(e); return null; } }
/** 夾住一疊紙的長尾夾 */
const binder = () => svg('svg.bd', { viewBox: '0 0 44 32', 'aria-hidden': 'true' }, svg('path', { class: 'w', d: 'M15.5 17L12.6 5.6Q12 2 15.4 2L28.6 2Q32 2 31.4 5.6L28.5 17' }), svg('path', { class: 'b', d: 'M9 14.6H35L38.6 29.4Q38.8 30.6 37.6 30.6H6.4Q5.2 30.6 5.4 29.4Z' }));
/** 選一疊看；也在這裡改名、拿掉。拿掉一疊，裡面的剪報都還在 */
export function boxes(app, now, choose) {
  const s = app.store, all = () => s.list('clip', { sort: (a, b) => b.made - a.made });
  // 最上面那張：直的名字，旁邊露出最新剪的那一則
  const stack = (key, title, list, more) => { const top = neat(list.find((x) => x.data.blob) || list[0]), t = setType(title, [[23, 1, 5], [19, 2, 6], [15.5, 2, 10]]), on = (now || '') === key;
    return h('div.pile', { key: key || 'all' }, h('button', { class: !key && 'all', 'aria-pressed': on, 'aria-label': title + '，' + list.length + ' 則', onclick: () => { l.close(); choose(key); } }, list.length > 1 ? h('i.p3') : null, list.length ? h('i.p2') : null, h('span.p1', upright(t.lines, t.size, 'nm'), top ? (top.data.blob ? h('span.im', shot(top)) : h('span.new', { 'data-no-hans': '' }, nameOf(top))) : null), key ? binder() : null), h('div.cap', h('span', list.length ? list.length + ' 則' : '還空著'), on ? icon('check', 'mark') : null, more)); };
  const l = app.stage.sheet({ title: '一疊一疊', onClose: () => off(), body: () => { const list = all(), b = piles(s); return [h('div.clips-piles', { key: 'piles' }, stack('', '全部', list, null), b.map((b) => stack(b.id, b.title, list.filter((x) => x.data.box === b.id), frozen(app) ? null : iconBtn('more', b.title + '，更多', (e) => app.stage.menu(e.currentTarget, [{ icon: 'pencil', label: '改名字', run: () => rename(app, b).then(() => { if (l.open) l.redraw(); }) }, mayEdit(app, b) && { icon: 'trash', label: '這一疊拿掉', sub: '裡面的剪報都還在', bad: true, run: () => s.drop(b.id).then(() => { if (now === b.id) choose(''); app.toast('拿掉了', { action: { label: '復原', run: () => s.restore(b.id).catch((e) => app.stage.fail(e)) } }); }, (e) => app.stage.fail(e)) }]))))), b.length ? null : h('p.so-note', { key: 'no', style: { margin: '14px 4px 0' } }, '同一件事的剪報可以夾成一疊，例如「花蓮行程」「想買的」。')]; },
    foot: frozen(app) ? null : () => btn('新的一疊', async () => { const id = await rename(app); if (id && l.open) l.redraw(); }, { block: true, icon: 'plus' }) });
  const off = s.on(() => { if (l.open) l.redraw(); });
}
/** 剪下來或修改時，挑一疊放 */
export const boxMenu = (app, anchor, now, set) => app.stage.menu(anchor, [{ label: '不放', on: !now, run: () => set('') }, ...piles(app.store).slice(0, 12).map((b) => ({ label: b.title, on: b.id === now, run: () => set(b.id) })), '-', { icon: 'plus', label: '新的一疊', run: async () => { const id = await rename(app); if (id) set(id); } }]);

// ---------- 剪了兩次的 ----------
export function openTwins(app) {
  const s = app.store, pick = new Map();
  return app.page((v) => {
    v.title('重複的'); v.el.classList.add('clips-view', 'clips-twins');
    /** 留一則：標籤、星號以外的話都併過來，其他的收掉。別人剪的只有管理者能收 */
    const merge = (g, keep) => app.run(async () => {
      const x = s.get(keep), rest = g.filter((y) => y.id !== keep), may = rest.filter((y) => mayEdit(app, y)); if (!x || !may.length) return void app.toast('這些是別人剪的，請他自己收掉');
      if (mayEdit(app, x)) { const tags = [...new Set([x, ...may].flatMap(tagsIn))].slice(0, 8), why = x.data.why || may.find((y) => y.data.why)?.data.why || null, body = x.body || (kindOf(x) === 'photo' ? '' : may.find((y) => y.body)?.body || ''); await s.save(keep, { title: x.title || may.find((y) => y.title)?.title || '', body, data: { tags: tags.length ? tags : null, why, box: x.data.box || may.find((y) => y.data.box)?.data.box || null } }); }
      for (const y of may) await s.drop(y.id); app.toast('留下一則，收掉 ' + may.length + ' 則', { action: { label: '復原', run: app.run(async () => { for (const y of may) await s.restore(y.id); }) } });
    });
    v.draw(() => { const all = twins(s.list('clip')); if (!all.length) return empty({ icon: 'copy', title: '沒有重複的', text: '同一個連結、同一句話、同一張照片剪了兩次，會列在這裡。' });
      return h('div.sets', { key: 'sets' }, all.slice(0, 30).map((g) => { const now = g.some((x) => x.id === pick.get(g[0].id)) ? pick.get(g[0].id) : g[0].id; return h('section.clips-sheet', { key: g[0].id }, h('div.clips-folio', h('span', '一樣的有 ' + g.length + ' 則'), h('span', '留哪一則')), h('div', { role: 'radiogroup', 'aria-label': '留哪一則' }, g.map((x) => h('button.one', { key: x.id, role: 'radio', 'aria-checked': x.id === now, onclick: () => { pick.set(g[0].id, x.id); v.redraw(); } }, h('span.so-check', icon('check')), h('span.x', h('b.so-clip2', { 'data-no-hans': '' }, nameOf(x)), h('small', { 'data-no-hans': '' }, [who(app, x.author) + ' ' + short(x.made), tagsIn(x).map((t) => '＃' + t).join(' '), neat(x).data.why].filter(Boolean).map((t) => h('span', t))))))), frozen(app) ? null : btn('留這一則', merge(g, now), { block: true })); })); });
  });
}
