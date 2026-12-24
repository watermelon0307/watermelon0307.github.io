// 改一格：每種欄位用最順手的控制項。文字和數字直接在格子裡打，其他的開一小張面板。
import { h, icon, btn, iconBtn, input, field, chips, time } from '../../social/kit.mjs';
import { pickPhotos, putBlob, blobURL } from '../../social/media.mjs';
import { pickPeople } from '../parts.mjs';
import { toText } from './formula.mjs';
import { toLink } from './csv.mjs';
import { mark, thumb, openLink } from './face.mjs';
import { number } from './model.mjs';
import { entered } from './typing.mjs';

export const typed = (c) => c.t === 'title' || c.t === 'text' || c.t === 'num';
/** 圖片：挑、縮小、放進這個聊天室，再接到那一格後面 */
export async function addPics(ctx, row, col) {
  const list = await pickPhotos({ multi: true, max: 6 }); if (!list.length) return;
  const got = []; for (const p of list) got.push({ b: await putBlob(ctx.app.room.id, p.data, p.name), w: p.w, h: p.h });
  await ctx.sh.mix(row, col, (now) => [...now, ...got].slice(0, 9));
}
export const seePics = (ctx, row, col, i = 0) => { const list = ctx.sh.raw(row, col) || []; ctx.app.stage.viewer(list.map((b) => ({ src: () => blobURL(b.b), b })), i, { actions: [{ icon: 'trash', label: '拿掉這張', run: async (m, n, l) => { l.close(); try { await ctx.sh.mix(row, col, (now) => now.filter((x) => x.b !== m.b.b)); ctx.app.toast('拿掉了', { action: { label: '復原', run: () => ctx.sh.mix(row, col, (now) => [...now, m.b]).catch((e) => ctx.app.stage.fail(e)) } }); } catch (e) { ctx.app.stage.fail(e); } } }] }); };
/** 大顆的星星：再點一次同一顆就是清掉 */
export const starPick = (n, onpick) => h('div.tbl-stars', { role: 'radiogroup', 'aria-label': '評分' }, [1, 2, 3, 4, 5].map((i) => h('button', { role: 'radio', 'aria-checked': i === n, 'aria-label': i + ' 顆星', onclick: () => onpick(i === n ? null : i) }, icon('star', { style: { '--i': '28px' }, class: i <= (n || 0) && 'fill' }))));
/** 選項清單：勾一個或好幾個；沒有的直接在下面加 */
export function optionList(ctx, col, on, onpick, redraw, box) {
  const { sh } = ctx, c = sh.col(col.id) || col, q = (box.q || '').trim(), list = c.opts.filter((o) => !q || o.n.toLowerCase().includes(q.toLowerCase()));
  const add = async () => { if (!q) return; const p = sh.newOpts(c, [q]); box.q = ''; redraw(); try { await sh.put(p); onpick(Object.keys(p)[0].split(':')[2], true); } catch (e) { ctx.app.stage.fail(e); } };
  return [h('div.tbl-pick', { key: 'pick' }, list.map((o) => h('button', { key: o.id, role: c.t === 'many' ? 'checkbox' : 'radio', 'aria-checked': on.includes(o.id), onclick: () => onpick(o.id) }, mark(o), on.includes(o.id) && icon('check', { style: { '--i': '18px' } })))),
    h('div.tbl-newopt', { key: 'new' }, h('input', { placeholder: c.opts.length ? '找一個，或打新的' : '打一個選項', value: box.q || '', maxlength: 30, 'aria-label': '新的選項', enterkeyhint: 'done', oninput: (e) => { box.q = e.currentTarget.value; redraw(); }, onkeydown: (e) => { if (entered(e)) { e.preventDefault(); const hit = c.opts.find((o) => o.n === q); if (hit) { box.q = ''; onpick(hit.id, true); } else add(); } } }), q && !c.opts.some((o) => o.n === q) ? btn('加「' + q + '」', ctx.app.run(add), { kind: 'soft', small: true }) : null)];
}
const quickDays = () => { const d = new Date(), day = (n) => { const x = new Date(d); x.setDate(d.getDate() + n); return time.dayKey(x); }; return [[day(0), '今天'], [day(1), '明天'], [day(-1), '昨天'], [day(((8 - d.getDay()) % 7) || 7), '下個星期一']]; };
export const dateField = (c, v, onset) => { const kind = c.tm ? 'datetime-local' : 'date'; return input({ type: kind, value: v ? (c.tm ? (v.length > 10 ? v : v + 'T12:00') : v.slice(0, 10)) : '', label: c.n, onchange: (t) => onset(t || null) }); };

/** 開這一格的面板。關掉就存好了 */
export async function editCell(ctx, row, c) {
  const { app, sh } = ctx, stage = app.stage, now = () => sh.raw(sh.row(row.id) || row, c), put = (v) => ctx.put(row, c, v, true), title = c.n;
  if (c.t === 'check') return ctx.put(sh.row(row.id) || row, c, !now(), true);
  if (c.t === 'calc') { app.toast(c.run.error ? '公式有問題：' + c.run.error : '算出來的：' + toText(c.f, sh.cols), { action: { label: '改公式', run: () => ctx.column(c) } }); return; }
  if (c.t === 'pic') { const v = now(); if (!v?.length) { try { await addPics(ctx, row, c); } catch (e) { stage.fail(e); } return; }
    const l = stage.sheet({ title, body: () => h('div.tbl-pics', (now() || []).map((b, i) => h('button', { key: b.b, 'aria-label': '看第 ' + (i + 1) + ' 張', onclick: () => { l.close(); seePics(ctx, row, c, i); } }, thumb(b))), (now() || []).length < 9 && h('button.add', { key: 'add', 'aria-label': '加圖片', onclick: app.run(async () => { await addPics(ctx, row, c); l.redraw(); }) }, icon('plus'))) }); await l.done; return; }
  if (c.t === 'star') { const l = stage.sheet({ title, body: () => starPick(now(), (n) => { put(n); l.close(); }) }); await l.done; return; }
  if (c.t === 'one') { const box = {}, l = stage.sheet({ title, body: () => optionList(ctx, c, [now()].filter(Boolean), (id, keep) => { put(!keep && id === now() ? null : id); l.close(); }, () => l.redraw(), box) }); await l.done; return; }
  if (c.t === 'many' || c.t === 'who') {
    const old = now() || [], box = {}; let v = [...old];
    const l = stage.sheet({ title, body: () => (c.t === 'who' ? pickPeople(app.room, v, (ids) => { v = ids; l.redraw(); }) : optionList(ctx, c, v, (id, keep) => { v = v.includes(id) ? (keep ? v : v.filter((x) => x !== id)) : [...v, id]; l.redraw(); }, () => l.redraw(), box)), foot: btn('好了', () => l.close(), { kind: 'main', block: true }) }); await l.done;
    const add = v.filter((x) => !old.includes(x)), del = old.filter((x) => !v.includes(x)); if (add.length || del.length) { ctx.keep(row, c, old); try { await sh.mix(row, c, (cur) => [...cur.filter((x) => !del.includes(x)), ...add.filter((x) => !cur.includes(x))]); } catch (e) { stage.fail(e); } } return;
  }
  if (c.t === 'date') { const l = stage.sheet({ title, body: () => [dateField(c, now(), (t) => { put(t); if (!c.tm) l.close(); }), h('div', { style: { marginTop: '14px' } }, chips([...quickDays(), ...(now() ? [['', '清掉']] : [])], c.tm ? null : now(), (d) => { put(d ? d + (c.tm ? 'T12:00' : '') : null); l.close(); }, { label: '快選' }))] }); await l.done; return; }
  if (c.t === 'tally') {
    const l = stage.sheet({ title: (row.title ? row.title + '　' : '') + title, body: () => tally(ctx, row, c, () => l.redraw(), true) }); const off = app.store.on(() => l.redraw()); await l.done; off(); return;
  }
  if (c.t === 'link') return editLink(ctx, row, c);
}
/** 計數：大數字和加減；長按不會連加，免得手滑 */
export function tally(ctx, row, c, redraw, big) {
  const n = ctx.sh.raw(ctx.sh.row(row.id) || row, c) || 0, by = (d) => { ctx.sh.bump(row, c, d).catch((e) => { ctx.app.stage.fail(e); redraw(); }); redraw(); };
  return h('div.tbl-tally', { class: big && 'big' }, iconBtn('minus', c.n + '減一', () => by(-1), { disabled: n <= 0 }), h('output', { 'aria-live': 'polite' }, number(n, c)), iconBtn('plus', c.n + '加一', () => by(1)));
}
export async function editLink(ctx, row, c) {
  const v = ctx.sh.raw(ctx.sh.row(row.id) || row, c), f = { u: v?.u || '', n: v?.n || '' }; let bad = '';
  const l = ctx.app.stage.sheet({ title: c.n, focus: !v, body: () => [field('網址', input({ type: 'url', mode: 'url', raw: true, value: f.u, placeholder: 'https://', max: 1000, label: '網址', oninput: (t) => { f.u = t; } }), { error: bad }), field('顯示的字', input({ raw: true, value: f.n, max: 80, placeholder: '不寫就顯示網站名稱', label: '顯示的字', oninput: (t) => { f.n = t; } }))],
    foot: () => [v && btn('打開', () => { l.close(); openLink(v.u); }, { icon: 'external-link', class: 'fit' }), btn('儲存', () => { const u = f.u.trim() ? toLink(f.u) : null; if (f.u.trim() && !u) { bad = '網址要像 https://example.com 這樣。'; l.redraw.now(); return; } l.close(); ctx.put(row, c, u ? { u, ...(f.n.trim() && { n: f.n.trim() }) } : null, true); }, { kind: 'main' })] }); await l.done;
}
