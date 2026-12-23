// 挑一張背景：圖庫、顏色、自己的照片。裝扮間（所有聊天室）與聊天室自己的背景共用。
//   bgPicker({ stage, value, none, put(bg), slide(bg, 放手), redraw, alive, st })     st＝{ g:'wall', photos:[] }，由呼叫的人留著
import { h, chips, css, icon, range, section } from '../social/kit.mjs';
import { pickPhotos, putMedia } from '../social/media.mjs';
import { BACKS, COLORS, backdrop, backKey, photoTone } from './backdrops.mjs';
await css(import.meta.url, './outfit.css');

export function bgPicker({ stage, value: b, none, put, slide, redraw, alive, st, first }) {
  const tile = (key, bg, label, inner) => h('button.of-c', { key, class: backKey(bg) === backKey(b) && 'on', 'aria-pressed': backKey(bg) === backKey(b), 'aria-label': label || '背景', onclick: () => put(bg) }, h('span.of-w', inner || (bg ? backdrop(bg) : h('div.bd.no'))), label && h('span.t', label));
  const add = async () => { const [p] = await pickPhotos({ multi: false, side: 1600, bytes: 900000 }); if (!p) return; const tone = await photoTone(p.data), id = await putMedia(p.data, { w: p.w, h: p.h, name: '聊天背景' }), bg = { k: 'img', id, dim: 20, tone }; st.photos.unshift(bg); if (alive()) put(bg); };
  const mine = [...new Map([...(b?.k === 'img' ? [b] : []), ...st.photos].map((p) => [p.id, p])).values()];
  return [chips([['wall', '圖庫'], ['color', '顏色'], ['img', '照片']], st.g, (k) => { st.g = k; redraw(); }, { line: true, label: '背景' }),
    st.g === 'wall' ? h('div.of-g.c3', { key: 'gw' }, tile('none', null, none, first), Object.entries(BACKS).map(([k, B]) => tile(k, { k: 'wall', id: k }, B.n)))
      : st.g === 'color' ? h('div.of-g', { key: 'gc' }, COLORS.map((c) => tile(c[0], { k: 'color', c }, '')))
        : h('div.of-g.c3', { key: 'gp' }, h('button.of-c', { key: 'add', onclick: stage.run(add) }, h('span.of-w.add', icon('image-plus', 24)), h('span.t', '選照片')), mine.map((p) => tile(p.id, p.id === b?.id ? b : p, ''))),
    st.g === 'img' && b?.k === 'img' && section('壓暗', { key: 'dim' }, range(b.dim ?? 20, (n, end) => slide({ ...b, dim: n }, end), { max: 70, step: 5, label: '壓暗' }))];
}
