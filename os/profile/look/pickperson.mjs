// 「像素形象」分頁：一個部位一個部位換，縮圖就是穿在我的小人身上的樣子。
import { h, icon } from '../../social/kit.mjs';
import { save } from '../../social/media.mjs';
import { PARTS, crop, pack, pixelFile, read, someone, swatch, cell as frameOf } from './pixel.mjs';
import { cell, grid } from './bits.mjs';

const SKIN = { ink: 'skin', table: 'skin' }, NAMES = { skin: '膚色', hair: '髮色', dye: '顏色' };
export function personTab({ v, st, me, set, stage, sc }) {
  const guess = pack(someone(me.id || me.nickname || '')); let part = 'hair';
  const code = () => st.look.pixel || guess, put = (patch) => set('pixel', pack({ ...read(code()), ...patch }));
  /** 還沒做過的人先看到算出來的一個，按「就用這個」才算數 */
  const show = () => { if (!st.look.pixel) sc.wear({ ...st.look, pixel: guess }, { quiet: true }); };
  const of = () => PARTS.find((p) => p.key === part);
  function body() {
    const look = read(code()), p = of(); return [
      h('div.lo-parts', { role: 'tablist', 'aria-label': '部位', key: 'parts' }, PARTS.map((x) => h('button', { key: x.key, role: 'tab', 'aria-selected': x.key === part, onclick: () => { part = x.key; v.redraw(); st.redial(); } }, x.name))),
      grid(p.name, 'px-' + part, p.list.map((text, i) => { const c = pack({ ...look, [part]: i }); return cell({ key: part + i, name: text, on: look[part] === i, onclick: () => put({ [part]: i }) }, h('canvas', { key: c + part, ref: (el) => { if (el.__done === c + part) return; el.__done = c + part; const src = crop(c, part); el.width = src.width; el.height = src.height; el.style.cssText = src.style.cssText; el.getContext('2d').drawImage(src, 0, 0); } })); })),
      st.look.pixel && h('button.lo-off', { key: 'off', onclick: () => { set('pixel', null); show(); } }, '不放小人')
    ];
  }
  function dial() {
    const p = of(), at = part === 'face' ? SKIN : p, look = read(code()), key = at.ink; if (!key || (part === 'hat' && !look.hat) || (part === 'prop' && !look.prop)) return null; const list = swatch[at.table];
    return h('div.lo-pal', { key: 'pal' + at.table + key, role: 'radiogroup', 'aria-label': NAMES[at.table] }, list.map((c, i) => h('button', { key: i, role: 'radio', 'aria-checked': look[key] === i, 'aria-label': NAMES[at.table] + ' ' + (i + 1), onclick: () => put({ [key]: i }) }, h('i', { style: { background: c } }))));
  }
  const tools = () => [h('button', { key: 'dice', 'aria-label': '隨機一個', title: '隨機一個', onclick: () => set('pixel', pack({ ...someone(Math.random()), body: read(code()).body, skin: read(code()).skin })) }, icon('shuffle')), h('button', { key: 'walk', 'aria-label': '走兩步', title: '走兩步', onclick: () => sc.walker?.walk(2600) }, icon('footprints')), h('button', { key: 'png', 'aria-label': '存成圖片', title: '存成圖片', onclick: () => stage().run(async () => { await save(await pixelFile(code()), '像素小人.png', 'image/png'); })() }, icon('download'))];
  const mini = () => { const c = code(); return h('canvas.lo-px', { key: c, ref: (el) => { if (el.__done === c) return; el.__done = c; el.width = 20; el.height = 22; Object.assign(el.style, { width: '40px', height: '44px', imageRendering: 'pixelated' }); const y = 58 - [22, 25, 23, 21, 19][read(c).body] - 13 - 12 - 7; el.getContext('2d').drawImage(frameOf(c), -8, -y); } }); };
  return { body, dial, tools, mini, guess, shown(on) { if (on) show(); } };
}
