// 「表情包」分頁：一包是一張貼紙單。點一張，上面的對話就換成那一張，底下改名字、換位置。
import { h, svg, btn, icon, input, broken, explain, waiting } from '../../social/kit.mjs';
import { mediaURL, pick } from '../../social/media.mjs';
import { uuid } from '../../social/net.mjs';
import * as my from './packs.mjs';
import { cutout } from './cutout.mjs';

/** 還沒有的時候：左邊一張照片，右邊是剪下來的那一塊 */
const CUP = 'M0 0H36V25a11 11 0 0 1-11 11H11A11 11 0 0 1 0 25zM36 6h4a9 9 0 0 1 0 18h-4', path = (d, c) => svg('path', { d, class: c });
const snip = () => svg('svg', { class: 'lo-snip', viewBox: '0 0 232 112', 'aria-hidden': 'true', 'data-so': '' },
  svg('g', { transform: 'rotate(-5 64 56)' }, svg('rect', { x: 14, y: 12, width: 104, height: 88, rx: 13, class: 'p' }), path('M14 70H118V87a13 13 0 0 1-13 13H27a13 13 0 0 1-13-13z', 't'), svg('g', { transform: 'translate(43 39)' }, path(CUP, 'c'), path('M-7-7H43V-1h3a16 16 0 0 1 0 32h-5A18 18 0 0 1 25 43H11A18 18 0 0 1-7 25z', 'o'))),
  svg('g', { transform: 'translate(158 34) rotate(9 20 18) scale(1.16)' }, path(CUP, 'w'), path(CUP, 'c')));
export function stickerTab({ v, stage, sc, redraw }) {
  let list = my.packs(), error = null, at = '', going = null; v.on(my.on((next) => { list = next; redraw(); }));
  const find = (id) => { for (const p of list || []) { const s = p.items.find((x) => x.id === id); if (s) return { p, s, i: p.items.indexOf(s) }; } return null; }, run = (fn) => (e) => stage().run(fn)(e);
  const load = () => (going ||= my.load().then(() => { error = null; }, (e) => { error = e; redraw(); }).finally(() => { going = null; }));
  const show = async () => { const x = find(at); sc.stick(x ? await mediaURL(x.s.m).catch(() => '') : ''); };
  const choose = (id) => { at = at === id ? '' : id; show(); redraw(); };
  const first = () => { if (!find(at)) at = list?.find((p) => p.items.length)?.items[0].id || ''; show(); };

  /** 加表情：一次可以挑好幾張，一張一張做 */
  async function add(pack) {
    const files = await pick({ accept: 'image/*', multi: true }); if (!files.length) return; let to = pack; if (!to) { const id = uuid(); to = (await my.savePack(id, '我的表情')).find((p) => p.id === id); }
    const room = my.EACH - to.items.length; if (room < files.length) stage().toast('這一包還能放 ' + room + ' 張'); let last = '';
    for (const f of files.slice(0, room)) { const made = await cutout(stage(), f, { to: to.name }); if (!made) break; last = (await my.add(to.id, made.blob, made)).id; if (!v.alive) return; }
    if (last) { at = last; show(); redraw(); }
  }
  const rename = async (p) => { const t = await stage().ask({ title: p ? '改名字' : '新的一包', value: p?.name || '', max: 16, placeholder: '例如 貓', ok: p ? '改好了' : '做好了' }); if (t?.trim()) await my.savePack(p?.id || uuid(), t.trim()); };
  const shift = (p, step) => { const ids = list.map((x) => x.id), i = ids.indexOf(p.id); ids.splice(i, 1); ids.splice(i + step, 0, p.id); return my.order(ids); };
  const more = (p, el) => { const i = list.indexOf(p); stage().menu(el, [{ icon: 'edit', label: '改名字', run: run(() => rename(p)) }, i > 0 && { icon: 'arrow-up', label: '往上移', run: run(() => shift(p, -1)) }, i < list.length - 1 && { icon: 'arrow-down', label: '往下移', run: run(() => shift(p, 1)) },
    { icon: 'trash', label: '刪掉這一包', bad: true, run: run(async () => { await my.dropPack(p.id); stage().toast('刪掉「' + p.name + '」了', { action: { label: '復原', run: run(() => my.dropPack(p.id, true)) } }); }) }].filter(Boolean)); };
  const move = (x, step) => { const ids = x.p.items.map((s) => s.id); ids.splice(x.i, 1); ids.splice(x.i + step, 0, x.s.id); return my.order(ids, x.p.id); };
  const drop = async (x) => { const next = x.p.items[x.i + 1] || x.p.items[x.i - 1]; at = next?.id || ''; await my.dropStickers([x.s.id]); show(); stage().toast('刪掉了', { action: { label: '復原', run: run(async () => { await my.dropStickers([x.s.id], true); at = x.s.id; show(); redraw(); }) } }); };
  const send = async (x) => { const to = await stage().choose({ title: '放到哪一包', value: x.p.id, items: list.map((p) => ({ id: p.id, title: p.name, sub: p.items.length + ' 張' })) }); if (to && to !== x.p.id) await my.setSticker(x.s.id, x.s.name, to); };

  const sheet = (p) => h('section.lo-pack', { key: p.id, 'aria-label': p.name }, h('header', h('h3', p.name), h('small', p.items.length + ' / ' + my.EACH), h('button.so-ib', { 'aria-label': p.name + '，更多', onclick: (e) => more(p, e.currentTarget) }, icon('more'))),
    h('div.g', p.items.map((s, i) => h('button', { key: s.id, 'aria-pressed': s.id === at, 'aria-label': s.name || '第 ' + (i + 1) + ' 張', onclick: () => choose(s.id) }, h('img', { alt: '', loading: 'lazy', ref: (el) => { if (el.dataset.m === s.m) return; el.dataset.m = s.m; mediaURL(s.m).then((u) => { el.src = u; }, () => {}); } }))),
      p.items.length < my.EACH && h('button.add', { key: 'add', 'aria-label': '加到「' + p.name + '」', onclick: run(() => add(p)) }, icon('plus', 22))));
  return {
    body() {
      if (!list) return error ? broken(error, () => { error = null; redraw(); load(); }) : waiting('正在打開表情包…');
      if (!list.length) return h('div.so-empty', { key: 'empty' }, snip(), h('h2', '把照片剪成表情'), h('p', '背景會自動去掉，再加一圈白邊。'), btn('挑照片', run(() => add(null)), { kind: 'main' }));
      return [list.map(sheet), list.length < my.PACKS && h('button.lo-off', { key: 'new', onclick: run(() => rename(null)) }, '新的一包'), error && h('p.so-note', { key: 'e' }, explain(error))];
    },
    dial() {
      const x = find(at); if (!x) return null; const small = (glyph, label, fn, disabled) => h('button.so-ib', { key: glyph, 'aria-label': label, title: label, disabled: !!disabled, onclick: run(fn) }, icon(glyph));
      return h('div.lo-stk-t', { key: at }, input({ key: 'n' + at, value: x.s.name, max: 20, placeholder: '取個名字', label: '這張表情的名字', onenter: (t, e) => e.currentTarget.blur(), onchange: (t) => { if (t.trim() !== x.s.name) run(() => my.setSticker(x.s.id, t.trim()))(); } }),
        small('chevron-left', '往前一格', () => move(x, -1), !x.i), small('chevron-right', '往後一格', () => move(x, 1), x.i >= x.p.items.length - 1), list.length > 1 && small('folder', '放到別包', () => send(x)), small('trash', '刪掉這一張', () => drop(x)));
    },
    mini() { const s = list?.find((p) => p.items.length)?.items[0]; return s ? h('img.stk', { key: s.m, alt: '', ref: (el) => { if (el.dataset.m) return; el.dataset.m = s.m; mediaURL(s.m).then((u) => { el.src = u; }, () => {}); } }) : icon('sticker', 28); },
    shown(on) { if (on) { if (list) first(); load().then(() => { if (v.alive) { first(); redraw(); } }); } else if (!list) load(); }
  };
}
