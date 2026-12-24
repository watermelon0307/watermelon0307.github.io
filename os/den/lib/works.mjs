// 坑單給別的地方用的那一面（聊天室的共同坑單、同好匹配…）：分類和狀態的字、封面、進度的念法、挑作品、把一段字讀成作品。
import { h, btn, icon, finder, empty, waiting, broken, css } from '../../social/kit.mjs';
import { boot, all, on, state } from './store.mjs';
import { match, kindCounts } from './query.mjs';
import { windowed } from './win.mjs';
import { cover } from './cover.mjs';
import { statusText } from './base.mjs';

export { KINDS, STATES, UNITS, kindName, stateName, unitName, progressText, statusText, countable, share, stars } from './base.mjs';
export { cover } from './cover.mjs';
export { keysOf, keyOf } from './key.mjs';
export { parse, settle } from './parse.mjs';
/** 坑單的樣式：別的頁面用 cover() 之前要先等它 */
export const looks = () => css(import.meta.url, '../library.css');

/** 從我的坑單挑作品 → [作品]，取消是 null。o：{ max, one, title, ok, value:[id], only:(w)=>bool } */
export async function pickWorks(stage, o = {}) {
  await looks(); let q = '', kind = '', error = null, win = null; const max = o.one ? 1 : o.max || 30, sel = new Set(o.value || []);
  const load = () => { error = null; boot().catch((e) => { error = e; s.redraw(); }); }, usable = () => all().filter((w) => !o.only || o.only(w));
  const done = () => { const pool = new Map(all().map((w) => [w.id, w])); s.close([...sel].map((id) => pool.get(id)).filter(Boolean)); };
  const tap = (w) => { if (o.one) { sel.clear(); sel.add(w.id); done(); return; } if (sel.has(w.id)) sel.delete(w.id); else if (sel.size >= max) { stage.toast('最多選 ' + max + ' 部'); return; } else sel.add(w.id); s.redraw(); foot(); };
  const line = (w) => h('button.dl-pickrow', { key: w.id, role: 'checkbox', 'aria-checked': sel.has(w.id), onclick: () => tap(w) }, cover(w, { size: 40 }), h('span', h('b.so-clip', w.title), h('small.so-clip', statusText(w))), h('i.so-check', { class: sel.has(w.id) && 'on' }, icon('check')));
  const s = stage.sheet({ title: o.title || '從坑單挑', full: true, body: () => {
    if (!state().ready) return error ? broken(error, load) : waiting(); const pool = usable(); if (!pool.length) return empty({ icon: 'library', title: '坑單還是空的', text: '先記下幾部，再回來挑。' });
    const kinds = kindCounts(pool), hits = match(pool, { q, kinds: kind ? [kind] : [] });
    return [finder({ value: q, placeholder: '找作品', oninput: (t) => { q = t; s.redraw(); } }), kinds.length > 1 && h('div.dl-words', { role: 'radiogroup', 'aria-label': '分類' }, [['', '全部', pool.length], ...kinds].map(([k, name, n]) => h('button', { key: k, role: 'radio', 'aria-checked': kind === k, onclick: () => { kind = k; s.redraw(); } }, name, h('sup', n)))),
      hits.length ? win?.set(hits.map((w) => ({ key: w.id, type: 'row', draw: () => line(w) }))) : h('p.so-note', '沒有符合的作品')];
  }, onClose: () => { off(); win.stop(); } });
  win = windowed(s.body, { height: { row: 72 } }); const off = on(() => s.redraw()), foot = () => { if (!o.one) s.foot(btn((o.ok || '選好了') + (sel.size ? '（' + sel.size + '）' : ''), done, { kind: 'main', disabled: !sel.size })); };
  foot(); load(); s.redraw(); const r = await s.done; return Array.isArray(r) ? r : null;
}
