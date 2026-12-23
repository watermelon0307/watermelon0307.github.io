// 展覽海報：八種版面，不是換顏色，圖、字、展品的位置都不一樣。存圖 2100 × 2970。
//   d＝{ f 版面, t 標題, s 副標, d 開始, d2 結束, p 地點, w 介紹, i 主圖, l 展品 [{ i, t }], c 顏色, k 'ink'｜'paper' 深底淺底 }
import { h, iconBtn, waiting, empty, time } from '../social/kit.mjs';
import { den, pieces, piece, photo, mix, nothing, ghost, ship, shoot, seed } from './made.mjs';
import { maker, fit, dots } from './vault-maker.mjs';
export const FORMS = [['quiet', '留白'], ['full', '滿版'], ['split', '對切'], ['wall', '展牆'], ['disc', '圓窗'], ['slice', '切片'], ['type', '大字'], ['note', '圖錄']];
const T = (x, sel = 'span', o) => (x ? h(sel, { 'data-no-hans': '', ...o }, x) : null), when = (d) => [dots(d.d), d.d2 && dots(d.d2).slice(String(d.d2).slice(0, 4) === String(d.d).slice(0, 4) ? 5 : 0)].filter(Boolean).join(' – ');
const pic = (i, cls) => h('span.im', { class: cls }, i ? photo(i) : h('i')), main = (d) => d.i || d.l?.[0]?.i, items = (d, n) => (d.l || []).slice(0, n), info = (d) => h('div.info', T(when(d), 'b'), T(d.p)), big = (d) => h('h1', { 'data-no-hans': '', class: [...(d.t || '展覽名稱')].length > 8 ? 'long' : [...(d.t || '展覽名稱')].length > 4 ? 'mid' : '' }, d.t || '展覽名稱');
const list = (d, n = 6) => (d.l?.some((x) => x.t) ? h('ol.lst', items(d, n).filter((x) => x.t).map((x) => T(x.t, 'li'))) : null);
const FACE = {
  quiet: (d) => [pic(main(d)), big(d), T(d.s, 'p.sub'), info(d), list(d)], full: (d) => [pic(main(d)), h('i.sh'), big(d), h('div.ft', T(d.s, 'p.sub'), info(d))],
  split: (d) => [h('div.up', big(d), T(d.s, 'p.sub')), pic(main(d)), h('div.dn', info(d), list(d, 4))], wall: (d) => [h('div.hd', big(d), info(d)), h('div.hang', (d.l?.length ? items(d, 6) : [{ i: d.i }]).map((x, i) => h('figure', { class: 'n' + i }, pic(x.i), T(x.t, 'figcaption')))), T(d.w || d.s, 'p.tx')],
  disc: (d) => [h('i.ring'), pic(main(d)), h('div.mid', big(d), T(d.s, 'p.sub')), info(d)], slice: (d) => [h('div.cut', [0, 1, 2, 3].map((i) => h('span', { class: 's' + i }, main(d) ? photo(main(d)) : h('i')))), big(d), h('div.ft', T(d.s, 'p.sub'), info(d))],
  type: (d) => [h('div.num', h('b', (d.d || '').slice(5, 7) || '—'), h('b', (d.d || '').slice(8, 10) || '—')), pic(main(d)), h('div.bt', big(d), T(d.s, 'p.sub'), T(d.p)), T(when(d), 'p.wh')], note: (d) => [h('div.lf', pic(main(d)), items(d, 3).map((x) => h('figure', pic(x.i), T(x.t, 'figcaption')))), h('div.rt', big(d), T(d.s, 'p.sub'), T(d.w, 'p.tx'), list(d), info(d))]
};
export function face(d, w) { const f = FACE[d.f] ? d.f : 'quiet', c = d.c || '#33557F'; return fit(h('div.po', { class: [f, d.k === 'ink' ? 'ink' : 'paper'], style: { '--c': c, '--dk': mix(c, '#0F1624', .62), '--lt': mix(c, '#FFFFFF', .82) } }, FACE[f](d)), 300, 424, w); }
export const look = (p, w = 280) => face(p.d, w); export const mini = (w) => face({ f: 'disc', c: '#8E8CC4', t: '小展覽', d: '2027-04-01', p: '' }, w);
export const edit = (stage, { id, d } = {}) => maker(stage, { id, t: 'poster', name: '海報', d: { f: 'quiet', c: '#33557F', k: 'paper', d: time.dayKey(), l: [], ...d }, forms: FORMS, look: face, wide: () => 250, thumb: () => 62, title: (x) => x.t, shoot: (x) => face(x, 300), scale: 7, fields: (x) => [{ k: 't', label: '標題', max: 20, ph: '展覽名稱' }, { k: 's', label: '副標', max: 40 }, { k: 'd', label: '開始', kind: 'date', half: 1 }, { k: 'd2', label: '結束', kind: 'date', half: 1 }, { k: 'p', label: '地點', max: 30 }, { k: 'i', label: '主圖', kind: 'pic' }, { k: 'l', label: '展品', kind: 'items', max: 6 }, ['wall', 'note'].includes(x.f) && { k: 'w', label: '介紹', kind: 'area', max: 120 }, { k: 'k', label: '底色', kind: 'pick', options: [['paper', '淺底'], ['ink', '深底']] }, { k: 'c', label: '顏色', kind: 'color' }] });
export function openPosters(stage) {
  return stage.push((v) => {
    let ok = false; v.title('展覽海報').right(iconBtn('plus', '新海報', () => edit(stage))); den.ready().then(() => { ok = true; v.redraw(); });
    v.draw(() => { if (!ok) return waiting(); const l = pieces('poster'), W = Math.min(620, (v.body.clientWidth || innerWidth) - 40); if (!l.length) return nothing({ art: ghost(['M34 16h52v74H34z', 'M42 24h36v36H42zM42 68h24M42 75h16', 'M52 16l8-8 8 8']), title: '還沒有海報', action: { label: '辦一場展', onclick: () => edit(stage) } });
      return h('div.po-wall', l.map((p, i) => { const w = i % 5 === 0 ? W * .56 : W * .4; return h('button', { key: p.id, class: 'a' + (i % 5), onclick: () => see(stage, p.id), 'aria-label': p.title }, face(p.d, w)); })); });
    v.on(den.on(() => v.redraw()));
  });
}
export const see = (stage, id) => stage.push((v) => { v.title('').right(iconBtn('pencil', '編輯', () => edit(stage, { id })), iconBtn('share', '分享', () => { const p = piece(id); ship(stage, { id, name: p.title, make: () => shoot(face(p.d, 300), { scale: 7 }) }); })); v.draw(() => { const p = piece(id); return p ? h('div.tk-see', h('div.big', face(p.d, Math.min(420, (v.body.clientWidth || innerWidth) - 40, ((v.body.clientHeight || innerHeight - 140) - 60) * .7)))) : empty({ title: '這張海報已經刪掉了' }); }); v.on(den.on(() => v.redraw())); });
export { seed };
