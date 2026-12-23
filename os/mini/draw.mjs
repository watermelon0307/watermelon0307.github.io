// 共同畫板：一面牆，掛著這個聊天室一起畫過的紙；打開哪一張，誰都能在同一張上面畫。
//   canvas 一張紙：title 名字；data { w, h, paper 紙色, frame 分格, ref 參考圖, pal 色票, thumb 縮圖, by 誰畫過, n 幾筆, work 屬於哪個漫畫, studio 屬於哪個創作室 }
//   筆畫不在這裡，在 warmth_draw_ink（見 draw-line.mjs）。
import { h, btn, avatars, name, field, input, chips, svg, time, css } from '../social/kit.mjs';
import { okImg } from '../social/kit.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { PAPERS, COLORS, COMIC, FRAMES } from './draw-model.mjs';
import { openDesk } from './draw-desk.mjs';

const wall = (app) => app.store.list('canvas', { where: (x) => x.data.w && !x.data.work && !x.data.studio, sort: (a, b) => b.changed - a.changed });
export default {
  async open(app, item) { await css(import.meta.url, './draw.css'); home(app); if (item && app.store.get(item)?.kind === 'canvas') openDesk(app, item); },
  brief(app) { const x = wall(app)[0]; return x ? (x.title || '一張畫') + '・' + time.ago(x.changed) : null; }
};

/** 掛在牆上的一張。別的小程式（漫畫、OC）也用這個樣子 */
export function paperView(x, o = {}) {
  const w = +x.data.w || 1, k = +x.data.h || 1;
  return h('span.dr-pic', { key: o.key, class: o.class, style: { aspectRatio: w + '/' + k, '--r': w / k, background: /^#[0-9a-f]{6}$/.test(x.data.paper) ? x.data.paper : '#fff' } }, okImg(x.data.thumb) ? h('img', { src: x.data.thumb, alt: x.title || '畫' }) : FRAMES[x.data.frame] ? frameArt(x.data.frame, w, k) : null);
}
export const frameArt = (id, w = 150, k = 213) => svg('svg.dr-frame', { viewBox: `0 0 ${w} ${k}`, 'aria-hidden': 'true', 'data-so': '' }, FRAMES[id].at.map(([x, y, a, b]) => svg('rect', { x: x * w, y: y * k, width: a * w, height: b * k, rx: 0, 'vector-effect': 'non-scaling-stroke' })));

function home(app) {
  let more = 24;
  app.page((v) => {
    v.title('共同畫板', { sub: app.room.title }); v.right(app.more());
    v.draw(() => {
      const all = wall(app), can = !locked(app); v.foot(all.length && can ? btn('拿一張紙', () => newPaper(app), { kind: 'main' }) : null);
      if (!all.length) return [lockBar(app), can ? h('div.dr-first', { key: 'first' }, h('h2', '拿一張紙，一起畫'), h('div.dr-shapes.big', PAPERS.map((p) => shape(p, () => start(app, { size: p }))))) : h('p.so-wait', '牆上還沒有畫')];
      // 兩欄：哪一欄矮就掛哪一欄，每張照自己的比例
      const cols = [[], []], tall = [0, 0]; for (const x of all.slice(0, more)) { const i = tall[0] <= tall[1] ? 0 : 1; cols[i].push(x); tall[i] += x.data.h / x.data.w + .3; }
      return [lockBar(app), h('div.dr-wall', { key: 'wall', class: all.length === 1 && 'one' }, cols.map((c, i) => h('div', { key: i }, c.map((x) => h('button.dr-hang', { key: x.id, onclick: () => openDesk(app, x.id), 'aria-label': x.title || '沒有名字的畫' }, paperView(x),
        h('span.cap', h('b.so-clip', name(x.title || '沒有名字')), h('small', time.ago(x.changed)), avatars((x.data.by?.length ? x.data.by : [x.author]).map((p) => app.room.person(p)), 20, 3))))))),
        all.length > more && btn('看更早的', () => { more += 24; v.redraw(); }, { kind: 'text', block: true, key: 'more' })];
    });
  });
}
const shape = ([id, label, w, k], onclick, on) => h('button', { key: id, onclick, 'aria-pressed': on, 'aria-label': label }, h('i', { style: { aspectRatio: w + '/' + k, [w >= k ? 'width' : 'height']: w === k ? '78%' : '100%' } }), h('span', label));

/** 開一張新的紙。o：{ size, frame, paper, title, work }；直接開桌面 */
export async function start(app, o) {
  if (locked(app)) { app.toast('你們現在不是好友，不能再畫新的'); return null; }
  const [, , w, k] = o.size || PAPERS[0], p = app.store.add('canvas', { title: o.title || '', data: { w, h: k, paper: o.paper || '#ffffff', ...(o.frame ? { frame: o.frame } : {}), ...(o.work ? { work: o.work } : {}) } });
  try { await p; } catch (e) { oops(app)(e); return null; } openDesk(app, p.id); return p.id;
}
function newPaper(app) {
  const f = { size: PAPERS[0], paper: '#ffffff', frame: '', title: '' };
  const l = app.stage.sheet({ title: '拿一張紙', body: () => [h('div.dr-shapes', { role: 'group', 'aria-label': '大小' }, PAPERS.map((p) => shape(p, () => { f.size = p; f.frame = ''; l.redraw(); }, !f.frame && f.size === p)), shape(['comic', '漫畫頁', ...COMIC], () => { f.size = ['comic', '漫畫頁', ...COMIC]; f.frame ||= 'big'; l.redraw(); }, !!f.frame)),
    f.frame && framePick(f.frame, (x) => { f.frame = x; l.redraw(); }),
    h('div.so-fld', { key: 'c' }, h('div.lb', h('span', '紙色')), h('div.dr-colors', { role: 'radiogroup', 'aria-label': '紙色' }, COLORS.map(([c, n]) => h('button', { key: c, role: 'radio', 'aria-checked': f.paper === c, 'aria-label': n, style: { '--c': c }, onclick: () => { f.paper = c; l.redraw(); } }, h('i'))))),
    field('名字', input({ value: f.title, max: 30, placeholder: '可以之後再取', oninput: (t) => { f.title = t; } }))],
  foot: () => btn('開始畫', app.run(async () => { l.close(); await start(app, { ...f, title: f.title.trim(), frame: f.frame || null }); }), { kind: 'main', block: true }) });
}
export const framePick = (value, onchange) => h('div.dr-frames', { key: 'fr', role: 'radiogroup', 'aria-label': '分格' }, Object.entries(FRAMES).map(([k, f]) => h('button', { key: k, role: 'radio', 'aria-checked': value === k, onclick: () => onchange(k) }, frameArt(k), h('span', f.name))));
