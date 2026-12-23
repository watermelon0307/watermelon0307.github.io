// 名片的版本紀錄：左右滑看不同時期的自己，替一段時期取名字，還原成新的一版。
//   openPast(stage, { id })
import { h, btn, iconBtn, empty, waiting, broken, time, css } from '../social/kit.mjs';
import { rpc, me } from '../social/net.mjs';
import { purposeName } from './fields.mjs';
import { renderCard, hold } from './render.mjs';
import { thumbs } from './swap.mjs';
await css(import.meta.url, './cards.css');

export function openPast(stage, { id }) {
  let r = null, own = null, l = [], at = 0, error = null, busy = false, strip = null; const th = thumbs(252), W = 252 + 18;
  return stage.push((v) => {
    v.title('版本紀錄');
    const load = async (more) => { if (busy) return; busy = true; try { const [x, c] = await Promise.all([rpc('card_versions', { p_id: id, p_before: more ? l.at(-1)?.n : null }), own || rpc('card', { p_id: id }).catch(() => null)]); if (!v.alive) return; r = x; own = c; l = more ? [...l, ...x.versions] : x.versions; error = null; } catch (e) { if (!r) error = e; else stage.fail(e); } finally { busy = false; } v.redraw(); };
    const show = async (i, smooth = true) => { while (i >= l.length && l.length < r.total && !error) { const n = l.length; await load(true); if (l.length === n) break; } strip?.scrollTo({ left: i * W, behavior: smooth ? 'smooth' : 'instant' }); };
    const onscroll = () => { const i = Math.max(0, Math.min(l.length - 1, Math.round(strip.scrollLeft / W))); if (i !== at) { at = i; v.redraw(); if (i > l.length - 4 && l.length < r.total) load(true); } };
    const reset = async () => { at = 0; await load(); if (!v.alive) return; v.redraw.now(); strip?.scrollTo({ left: 0, behavior: 'instant' }); };
    const act = async (n, a, label) => { await rpc('card_version', { p_id: id, p_n: n, p_act: a, p_label: label || '' }); };
    const label = stage.run(async () => { const x = l[at], t = await stage.ask({ title: '替這個時期取名', value: x.label, max: 20, placeholder: '例：剛入坑的時候' }); if (t == null) return; await act(x.n, 'label', t); x.label = t; const d = r.dates.find((y) => y.n === x.n); if (d) d.label = t; v.redraw(); });
    const restore = stage.run(async () => { const x = l[at]; if (!(await stage.confirm({ title: '還原這個版本', text: '會存成新的一版，現在的內容仍留在紀錄裡。', ok: '還原' }))) return; await act(x.n, 'restore'); stage.toast('已還原'); await reset(); });
    const drop = stage.run(async () => { const x = l[at]; if (!(await stage.confirm({ title: '刪除這個版本', text: '刪除後無法復原。', ok: '刪除', danger: true }))) return; await act(x.n, 'drop'); at = 0; await reset(); });
    const open = (x) => { const el = renderCard(x, { size: 'full' }); stage.push((w) => { w.title(time.fullDate(x.at)); w.el.classList.add('cv-page'); w.draw(() => hold(el, 'div.cv-full', { key: 'c' })); }); };
    v.draw(() => {
      if (error) return broken(error, load); if (!r) return waiting(); if (!l.length) return empty({ icon: 'history', title: '還沒有版本' });
      const x = l[at], now = x.n === r.last;
      v.right(iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [{ icon: 'pencil', label: '為時期取名', run: label }, !now && { icon: 'trash', label: '刪除這個版本', bad: true, run: drop }]))); v.foot(btn(now ? '目前的版本' : '還原這個版本', restore, { kind: now ? '' : 'main', disabled: now, block: true }));
      const face = (y) => ({ ...y, id, alias: own?.alias, owner: { ...me(), ...own?.owner } });   // 版本只存內容：帳號的頭像與證號從現在這張補，才跟平常看到的一樣
      return [h('div.pv-strip', { key: 'st', onscroll, ref: (el) => { strip = el; }, 'aria-label': '不同時期的名片' }, l.map((y) => h('button', { key: y.n, 'aria-label': '看 ' + time.fullDate(y.at) + ' 的名片', onclick: () => open(face(y)) }, th(face(y), 'span.cv-th', 'v' + y.n)))),
        h('div.pv-when', { key: 'w', 'aria-live': 'polite' }, h('h2', x.label || (now ? '現在' : time.fullDate(x.at))), h('p', [x.label || now ? time.fullDate(x.at) : '', x.title || purposeName(x)].filter(Boolean).join('・'))),
        r.total > 1 && h('div.pv-line', { key: 'ln', ref: (el) => { const b = el.children[at]; if (b && el.__at !== at) { el.__at = at; el.scrollTo({ left: at * 48, behavior: 'smooth' }); } } }, r.dates.map((y, i) => h('button', { key: y.n, class: [i === at && 'on', y.label && 'tag'], 'aria-label': y.label || time.fullDate(y.at), onclick: () => show(i) }, h('i'))))];
    });
    load();
  });
}
