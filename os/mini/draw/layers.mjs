// 圖層面板：最多四層，加上一張參考圖。眼睛只管我自己看不看得到；濃度、順序、名字是大家一起的。
import { h, btn, iconBtn, range, row, list } from '../../social/kit.mjs';
import { pickPhotos, putBlob } from '../../social/media.mjs';
import { layersOf } from './table.mjs';

export const MOST = 4;
const newId = () => 'abcdefghjkmnpqrstuvwxyz'[Math.floor(Math.random() * 23)] + Math.floor(Math.random() * 36).toString(36);
/** 一塊小圖：這一層現在的樣子 */
function mini(table, id) { const { w, h: hh } = table.win, k = 52 / Math.max(w, hh), c = h('canvas', { key: 'c' + id, 'aria-hidden': 'true' }); c.width = Math.round(w * k * 2); c.height = Math.round(hh * k * 2); const g = c.getContext('2d'), l = table.board.layers.get(id); table.under(g, c.width, c.height, k * 2, false); if (l) { g.imageSmoothingQuality = 'high'; g.drawImage(l.view.canvas, 0, 0, c.width, c.height); } c.style.width = w * k + 'px'; c.style.height = hh * k + 'px'; return c; }

/** state＝{ on 我現在畫在哪一層 }；changed() 換層之後叫 */
export function layersSheet(app, table, state, changed) {
  const { stage, store: s } = app, id = table.id, put = (data) => s.save(id, { data }).catch((e) => stage.fail(e)), all = () => layersOf(table.item).reverse(); const pics = new Map(); const pic = (l) => { if (!pics.has(l)) pics.set(l, mini(table, l)); return pics.get(l); };
  const add = async () => { const ls = all(), k = newId(), n = ['圖層一', '圖層二', '圖層三', '圖層四'].find((x) => !ls.some((l) => l.name === x)) || '新的圖層'; state.on = k; await s.save(id, { data: { ['L' + k]: { n, o: 100, z: (ls[0]?.z || 0) + 1 } } }); changed(); };
  const drop = async (l) => { const old = table.item.data['L' + l.id]; if (state.on === l.id) state.on = null; await s.save(id, { data: { ['L' + l.id]: null } }); changed(); app.toast('刪掉「' + l.name + '」了', { action: { label: '復原', run: () => put({ ['L' + l.id]: old }) } }); };
  const wipe = (l) => { table.ink.op({ t: 'wipe', l: l.id, c: '#000000' }); pics.delete(l.id); sheet.redraw(); app.toast('「' + l.name + '」清空了', { action: { label: '復原', run: () => { table.ink.undo(); } } }); };
  const move = (l, to) => { const ls = all(), i = ls.findIndex((x) => x.id === l.id), o = ls[i + to]; if (o) put({ ['L' + l.id]: { n: l.name, o: l.o, z: o.z }, ['L' + o.id]: { n: o.name, o: o.o, z: l.z === o.z ? l.z + to * -1 : l.z } }); };
  const rename = async (l) => { const n = await stage.ask({ title: '圖層的名字', value: l.name, max: 12, allowEmpty: false }); if (n) put({ ['L' + l.id]: { n, o: l.o, z: l.z } }); };
  const eye = (k, name) => iconBtn(table.off[k] ? 'eye-off' : 'eye', (table.off[k] ? '顯示' : '先不看') + name, () => { table.off[k] = !table.off[k]; table.look(); sheet.redraw(); }, { key: 'eye' + k, class: table.off[k] && 'dim' });
  const refIt = async () => { const [p] = await pickPhotos({ multi: false, side: 1280, bytes: 520000 }); if (!p) return; const b = await putBlob(app.room.id, p.data, '參考圖'), { w, h: hh } = table.full, k = Math.min(w / p.w, hh / p.h), W = Math.round(p.w * k), H = Math.round(p.h * k); table.off.ref = false; await s.save(id, { data: { ref: { b, x: Math.round((w - W) / 2), y: Math.round((hh - H) / 2), w: W, h: H, o: 45 } } }); };
  const sheet = stage.sheet({ title: '圖層', body: () => { const ls = all(), ref = table.item.data.ref; return [
    h('div.draw-stack', ls.map((l, i) => { const on = l.id === state.on; return h('div.draw-lay', { key: l.id, class: [on && 'on', table.off[l.id] && 'dim'] },
      h('button.pick', { onclick: () => { state.on = l.id; changed(); sheet.redraw(); }, 'aria-pressed': on, 'aria-label': '畫在' + l.name }, h('span.pv', pic(l.id)), h('span.x', h('b', l.name), h('small', on ? '現在畫在這一層' : l.o < 100 ? '濃度 ' + l.o + '%' : ' '))), eye(l.id, l.name),
      on && h('div.more', h('label.draw-slide.o', h('i'), range(l.o, (v, end) => { table.board.look(l.id, { o: v, off: !!table.off[l.id] }); if (end) put({ ['L' + l.id]: { n: l.name, o: v, z: l.z } }); }, { min: 5, label: '這一層的濃度', key: 'o' + l.id }), h('i')), h('div.acts', iconBtn('pencil', '改名字', () => rename(l)), iconBtn('arrow-up', '往上移', () => move(l, -1), { disabled: !i }), iconBtn('arrow-down', '往下移', () => move(l, 1), { disabled: i === ls.length - 1 }), h('span.gap'), btn('清空', () => wipe(l), { small: true, kind: 'text' }), ls.length > 1 ? iconBtn('trash', '刪除這一層', app.run(() => drop(l))) : null))); })),
    ls.length < MOST ? btn('加一層', app.run(add), { icon: 'plus', block: true, key: 'add' }) : h('p.so-note', { key: 'full' }, '最多四層。'),
    h('div.draw-refrow', { key: 'ref' }, ref ? [h('div.hd', h('b', '參考圖'), h('small', '匯出的時候不會印出來'), eye('ref', '參考圖')), h('label.draw-slide.o', h('i'), range(ref.o ?? 45, (v, end) => { table.refEl.style.opacity = String(v / 100); if (end) put({ ref: { ...table.item.data.ref, o: v } }); }, { min: 5, label: '參考圖的濃度', key: 'ro' }), h('i')), h('div.so-btns', btn('調整位置', () => { sheet.close(); state.place?.(); }, { small: true }), btn('換一張', app.run(refIt), { small: true }), btn('拿掉', () => { const old = table.item.data.ref; put({ ref: null }); app.toast('拿掉參考圖了', { action: { label: '復原', run: () => put({ ref: old }) } }); }, { small: true, kind: 'text' }))] : list(row({ icon: 'image-plus', title: '墊一張參考圖', sub: '透在畫的底下，照著描', onclick: app.run(refIt), chevron: false })))
  ]; } });
  let t = 0; const off = s.on(() => { sheet.redraw(); t ||= setTimeout(() => { t = 0; pics.clear(); sheet.redraw(); }, 1200); }); sheet.done.then(() => { off(); clearTimeout(t); }); return sheet;   // 對方正在畫的時候，小圖隔一下才重做
}
