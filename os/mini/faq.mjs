// 問答區：給群組用的，要快找得到、一眼知道解決了沒。
// ask 問題（title、body、data：tags、ok 採用的回答、pin 置頂；標記 up＝我也想知道、star＝關注；採用後伺服器把 state 改成 done）
// reply 回答（parent＝問題；標記 up＝有用，不能標自己的）
import { h, svg, css, icon, btn, empty, area, field, input, finder, chips, time } from '../social/kit.mjs';
import { cache } from '../social/net.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { marks, myMark } from './store.mjs';
import { actor, namer, who } from './club-kit.mjs';
await css(import.meta.url, './faq.css');

const flat = (t) => String(t || '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, ''), ups = (x) => marks(x, 'up').length, tagsOf = (x) => (Array.isArray(x.data.tags) ? x.data.tags.filter((t) => typeof t === 'string') : []);
const pairs = (t) => { const s = flat(t).replace(/請問|怎麼|怎樣|如何|什麼|有沒有|可以|哪裡|嗎|呢|的|了/g, ''), out = new Set(); for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2)); return out; };
/** 跟這句話像的問題：共用的兩字組夠多才算 */
export const alike = (text, list, n = 3) => { const a = pairs(text); if (a.size < 2) return []; return list.map((x) => { const b = pairs(x.title); let k = 0; for (const p of a) if (b.has(p)) k++; return [x, k / Math.min(a.size, b.size || 1)]; }).filter(([, v]) => v >= .4).sort((x, y) => y[1] - x[1]).slice(0, n).map(([x]) => x); };

export default {
  async open(app, item) { home(app); const s = app.store, x = item && s.get(item?.id || item), q = x?.kind === 'ask' ? x : x && s.get(x.parent); if (q) openAsk(app, q.id, x.kind === 'reply' ? x.id : null); else if (item) app.toast('這個問題已經不在了'); },
  brief(app) { const n = app.store.list('ask', { where: (x) => x.state !== 'done' }).length; return n ? n + ' 題待解決' : ''; }
};

const line = (app, x, name, open) => { const n = app.store.list('reply', { parent: x.id }).length, ok = x.state === 'done'; return h('button.fq-row', { key: x.id, onclick: () => open(x) }, h('span.n', { class: ok && 'ok', 'aria-label': ok ? '已解決，' + n + ' 個回答' : n + ' 個回答' }, ok ? icon('check', 18) : h('b', String(n)), h('small', ok ? '解決' : '回答')),
  h('span.x', h('b.so-clip2', { 'data-no-hans': '' }, x.data.pin && icon('pin', 14), x.title), h('small', h('span.so-clip', { 'data-no-hans': '' }, name(x.author)), h('time', time.ago(x.made)), tagsOf(x).slice(0, 2).map((t) => h('i', { key: t, 'data-no-hans': '' }, t))))); };

function home(app) {
  const s = app.store, name = namer(app); let q = '', on = 'all', tag = '';
  app.page((v) => {
    v.title('問答區', { sub: app.room.title }); v.right(app.more()); const go = (x) => openAsk(app, x.id);
    v.draw(() => {
      const lock = locked(app), all = s.list('ask').sort((a, b) => !!b.data.pin - !!a.data.pin || b.made - a.made), k = flat(q);
      v.foot(lock || !all.length ? null : btn('提問', () => ask(app, null, q), { kind: 'main', block: true, icon: 'plus' }));
      if (!all.length) return [lockBar(app), h('div.fq-none', { key: 'none' }, svg('svg', { viewBox: '0 0 150 104', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg('path', { d: 'M12 10h84a8 8 0 0 1 8 8v36a8 8 0 0 1-8 8H34L20 74V62h-8a8 8 0 0 1-8-8V18a8 8 0 0 1 8-8z' }), svg('path', { d: 'M46 29c1-8 16-8 16 1 0 6-8 6-8 12M54 49v.6' }), svg('path', { d: 'M118 42h20a8 8 0 0 1 8 8v28a8 8 0 0 1-8 8h-6v11L120 86H72a8 8 0 0 1-8-8v-4' }), svg('path', { d: 'm98 72 6 6 12-13' })), h('h2', '有問題就問'), !lock && btn('提第一個問題', () => ask(app), { kind: 'main' }))];
      const tags = [...all.reduce((m, x) => { for (const t of tagsOf(x)) m.set(t, (m.get(t) || 0) + 1); return m; }, new Map())].sort((a, b) => b[1] - a[1]).map(([t]) => t).slice(0, 16); if (tag && !tags.includes(tag)) tag = '';
      const hit = (x) => !k || flat(x.title + tagsOf(x).join('')).includes(k) || flat(x.body).includes(k) || s.list('reply', { parent: x.id }).some((r) => flat(r.body).includes(k));
      const base = all.filter((x) => (!tag || tagsOf(x).includes(tag)) && hit(x)), open = base.filter((x) => x.state !== 'done'), rows = on === 'open' ? open : on === 'done' ? base.filter((x) => x.state === 'done') : on === 'mine' ? base.filter((x) => x.author === app.me || myMark(x, 'star')) : base;
      return [lockBar(app), h('div.fq-find', { key: 'find' }, finder({ value: q, placeholder: '搜尋問題與回答', oninput: (t) => { q = t; v.redraw(); } })),
        h('div.cb-line', { key: 'on' }, chips([['all', '全部'], ['open', '待解決' + (open.length ? ' ' + open.length : '')], ['done', '已解決'], ['mine', '我的']], on, (x) => { on = x; v.redraw(); }, { line: true, label: '篩選' })), tags.length > 0 && h('div.fq-tags', { key: 'tags', role: 'group', 'aria-label': '標籤' }, tags.map((t) => h('button', { key: t, 'aria-pressed': t === tag, 'data-no-hans': '', onclick: () => { tag = t === tag ? '' : t; v.redraw(); } }, '#' + t))),
        rows.length ? h('div.fq-list', { key: 'list' }, rows.slice(0, 300).map((x) => line(app, x, name, go))) : h('div.fq-zero', { key: 'zero' }, h('p', k ? '沒有找到「' + q.trim() + '」' : '這裡沒有問題'), k && !lock ? btn('問這個', () => ask(app, null, q.trim()), { small: true }) : btn('看全部', () => { on = 'all'; tag = ''; q = ''; v.redraw(); }, { small: true }))];
    });
  });
}

/** 提問或編輯。寫標題的時候列出很像的，可能已經有答案了 */
function ask(app, old, title = '') {
  const s = app.store, f = { title: old?.title || title || '', body: old?.body || '', tags: old ? [...tagsOf(old)] : [] }, all = s.list('ask'), pool = [...new Set([...f.tags, ...all.flatMap(tagsOf)])].slice(0, 14); let own = '';
  const add = () => { const t = own.replace(/^[#＃\s]+/, '').trim().slice(0, 12); if (!t) return; if (f.tags.length >= 5 && !f.tags.includes(t)) { app.toast('最多 5 個標籤'); return; } if (!f.tags.includes(t)) f.tags.push(t); if (!pool.includes(t)) pool.push(t); own = ''; l.redraw(); const el = document.getElementById('fq-g'); if (el) el.value = ''; };
  const l = app.stage.sheet({ title: old ? '編輯問題' : '提問', body: () => { const like = old ? [] : alike(f.title, all); return [field('問題', input({ id: 'fq-t', value: f.title, max: 120, placeholder: '新番要在哪裡看', oninput: (t) => { f.title = t; foot(); l.redraw(); } }), { key: 't' }),
    like.length > 0 && h('div.fq-like', { key: 'like' }, h('small', '有人問過'), like.map((x) => h('button', { key: x.id, onclick: () => { l.close(); openAsk(app, x.id); } }, h('span.so-clip', { 'data-no-hans': '' }, x.title), x.state === 'done' && h('i', '已解決'), icon('chevron-right', 15)))),
    field('補充', area({ id: 'fq-b', value: f.body, max: 4000, rows: 3, placeholder: '試過什麼、卡在哪裡', oninput: (t) => { f.body = t; } }), { key: 'b' }),
    h('div.so-fld.fq-tag', { key: 'g' }, h('div.lb', h('span', '標籤')), pool.length > 0 && chips(pool.map((t) => [t, t]), f.tags, (v) => { if (v.length > 5) { app.toast('最多 5 個標籤'); return; } f.tags = v; l.redraw(); }, { multi: true, label: '標籤' }), h('div.add', input({ id: 'fq-g', value: own, max: 13, placeholder: '新標籤', label: '新標籤', oninput: (t) => { own = t; }, onenter: add }), btn('加上', add, { class: 'fit' })))]; } });
  const foot = () => l.foot(btn(old ? '存好' : '送出', app.run(async () => { const p = { title: f.title.trim(), body: f.body.trim(), data: { tags: f.tags } }; if (old) { await s.save(old.id, p); l.close(); return; } const n = s.add('ask', p); await n; l.close(); openAsk(app, n.id); }), { kind: 'main', block: true, disabled: !f.title.trim() })); foot();
}

export function openAsk(app, id, focus) {
  const s = app.store, name = namer(app), mem = cache('faq.' + id); let text = mem.get() || '', box = null, edit = null;
  return app.page((v) => {
    const X = () => s.get(id), fail = oops(app, () => v.redraw()), act = actor(app, fail); v.title('問題');
    v.right(app.more(() => { const x = X(); if (!x || locked(app)) return []; const fav = myMark(x, 'star'); return [{ icon: 'star', label: fav ? '取消關注' : '關注', run: act(() => s.mark(id, 'star', fav ? null : true)) }, app.lead && { icon: 'pin', label: x.data.pin ? '取消置頂' : '置頂', run: act(() => s.save(id, { data: { pin: x.data.pin ? null : 1 } }, { force: true })) }, (x.author === app.me || app.lead) && { icon: 'pencil', label: '編輯問題', run: () => ask(app, x) }, (x.author === app.me || app.lead) && { icon: 'trash', label: '刪除問題', bad: true, run: remove }]; }, { share: X }));
    const remove = async () => { if (!await app.stage.confirm({ title: '刪除這個問題？', text: '底下的回答會一起刪除。', ok: '刪除', danger: true })) return; v.close(); s.drop(id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch(fail) } }), fail); };
    const send = act(async () => { const body = text.trim(); if (!body) return; if (edit) { await s.save(edit, { body }); edit = null; } else await s.add('reply', { parent: id, body }); text = ''; mem.set(null); box.value = ''; box.style.height = ''; bar(); });
    const bar = () => { const x = X(); v.foot(!x || locked(app) ? null : h('div.fq-foot', { key: 'foot' }, edit && h('div.ed', { key: 'ed' }, h('span', '編輯回答'), h('button.so-ib', { 'aria-label': '不改了', onclick: () => { edit = null; text = ''; box.value = ''; bar(); } }, icon('x', 17))), h('div.fq-bar', { key: 'bar' }, h('textarea', { key: 'in', rows: 1, maxlength: 8000, placeholder: '輸入回答', 'aria-label': '回答', value: text, ref: (el) => { box = el; }, oninput: (e) => { const el = e.currentTarget, had = !!text.trim(); text = el.value; if (!edit) mem.set(text); el.style.height = 'auto'; el.style.height = Math.min(160, el.scrollHeight) + 'px'; if (had !== !!text.trim()) bar(); } }), h('button.so-ib.go', { 'aria-label': '送出', disabled: !text.trim(), onclick: send }, icon('arrow-up', 21))))); };
    v.draw(() => {
      const x = X(); if (!x) { v.foot(null); return empty({ title: '這個問題不在了' }); } bar(); const lock = locked(app), ok = x.data.ok, can = !lock && (x.author === app.me || app.lead), list = s.list('reply', { parent: id }).sort((a, b) => (b.id === ok) - (a.id === ok) || ups(b) - ups(a) || a.made - b.made), mine = myMark(x, 'up') != null;
      const menu = (r) => (e) => app.stage.menu(e.currentTarget, [can && { icon: 'check', label: r.id === ok ? '取消採用' : '採用', run: act(() => s.save(id, { data: { ok: r.id === ok ? null : r.id } }, { force: true })) }, r.author === app.me && { icon: 'pencil', label: '編輯', run: () => { edit = r.id; text = r.body; bar(); box.value = text; box.focus(); box.style.height = Math.min(160, box.scrollHeight) + 'px'; } }, (r.author === app.me || app.lead) && { icon: 'trash', label: '刪除', bad: true, run: act(async () => { if (r.id === ok) await s.save(id, { data: { ok: null } }, { force: true }); await s.drop(r.id); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(r.id).catch(fail) } }); }) }]);
      return [lockBar(app), h('article.fq-ask', { key: 'ask' }, h('h2', { 'data-no-hans': '' }, x.title), h('p.by', who(app, x.author, 26), h('span', { 'data-no-hans': '' }, name(x.author)), h('time', time.ago(x.made))), x.body && h('p.bd', { 'data-no-hans': '' }, x.body), h('footer', tagsOf(x).map((t) => h('i', { key: t, 'data-no-hans': '' }, '#' + t)), x.author !== app.me && h('button', { 'aria-pressed': mine, disabled: lock, onclick: act(() => s.mark(id, 'up', mine ? null : true)) }, '我也想知道', ups(x) > 0 && h('b', String(ups(x)))), x.author === app.me && ups(x) > 0 && h('span', ups(x) + ' 人也想知道'))),
        list.length ? h('div.fq-ans', { key: 'ans' }, h('h3', list.length + ' 個回答'), list.map((r) => { const on = myMark(r, 'up') != null, n = ups(r), own = r.author === app.me; return h('article', { key: r.id, 'data-id': r.id, class: r.id === ok && 'ok' }, r.id === ok && h('span.st', icon('check', 15), '採用的回答'), h('header', who(app, r.author, 30), h('b.so-clip', { 'data-no-hans': '' }, name(r.author)), h('time', time.ago(r.made))), h('p', { 'data-no-hans': '' }, r.body),
          h('footer', own ? h('span', n ? n + ' 人覺得有用' : '') : h('button', { 'aria-pressed': on, disabled: lock, onclick: act(() => s.mark(r.id, 'up', on ? null : true)) }, icon('heart', { class: on && 'fill', style: { '--i': '16px' } }), '有用', n > 0 && h('b', String(n))), can && !ok && h('button.take', { onclick: act(() => s.save(id, { data: { ok: r.id } }, { force: true })) }, icon('check', 16), '採用'), !lock && (can || own) && h('button.m', { 'aria-label': '更多', onclick: menu(r) }, icon('more', 17)))); })) : h('p.fq-wait', { key: 'wait' }, '還沒有人回答')];
    });
    if (focus) setTimeout(() => v.body.querySelector('[data-id="' + focus + '"]')?.scrollIntoView({ block: 'center' }), 380);
  });
}
