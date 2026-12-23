import { today } from '../../core/time.mjs';
import { albums } from '../album/data.mjs';
import { diaryReady } from '../memories/gather.mjs';
import { countOf, hang, sourceOf } from './data.mjs';

export async function create({ from, name = '', year, title, venue }) {
  await diaryReady; const n = name.trim(), a = from === 'album' && albums().find((x) => x.title === n) || albums().find((x) => n && x.title.includes(n)); let src = from === 'year' ? sourceOf('year:' + (year || today().slice(0, 4))) : from === 'album' ? a && sourceOf('album:' + a.id) : from === 'photos' ? sourceOf('photos:' + n) : sourceOf('shelf:' + from);
  if (src?.list && n && from !== 'photos' && from !== 'album') { const hit = src.list.filter((x) => [x.title, x.creator, ...(x.tags || [])].join(' ').includes(n)); if (hit.length) src = { ...src, title: n, list: hit }; } if (!src) throw new Error(from === 'album' ? `沒有找到相簿「${n}」` : '沒有這種收藏'); if (!countOf(src)) throw new Error(n ? `沒有找到「${n}」的東西可以展` : '這裡還是空的，先放幾件東西進去再辦展');
  const ex = hang(src, { venue, title }), k = ex.sections.reduce((m, s) => m + s.items.length, 0); return { message: `掛好了：「${ex.title}」，${k} 件${ex.sections.length > 1 ? `、${ex.sections.length} 區` : ''}。只有你看得到。`, ids: [ex.id], open: '#/gallery/' + ex.id };
}
