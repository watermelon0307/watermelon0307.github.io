import { today } from '../../core/time.mjs';
import { albums } from '../album/data.mjs';
import { diaryReady } from '../memories/gather.mjs';
import { countOf, hang, sourceOf } from './data.mjs';
import { findCast, ownSource } from './own.mjs';

const OWN = { art: () => 'my:art', made: () => 'made', life: (y) => 'my:life' + (y ? '/' + y : ''), days: (y) => 'days:' + (y || ''), cast: () => 'cast:' };
const NONE = { cast: '還沒有自己的角色。先到創作工坊加一位，再回來辦展。', made: '創作工坊裡還沒有類型是「遊戲」的作品，先開一個再辦展。', art: '還沒有可以掛的作品。先放一張角色立繪，或在素材庫放自己畫的圖。', life: '還沒有可以掛的回憶。先放幾張照片、寫一篇手帳，或加一個紀念日。', days: '紀念冊和回憶館還是空的，先記一個重要的日子。' };
const has = (x, n) => [x.title, x.creator, x.note, ...(x.tags || [])].join(' ').includes(n);
/** 只留名字、標籤裡有這個字的；一件都沒有就照原本的，不要變成空的 */
function only(src, n) { if (src.sections) { const sections = src.sections.map((s) => ({ ...s, list: s.list.filter((x) => has(x, n)) })).filter((s) => s.list.length); return sections.length ? { ...src, title: n, sections } : null; } const list = src.list.filter((x) => has(x, n)); return list.length ? { ...src, title: n, list } : null; }
function pickSource(from, n, year) {
  if (from === 'cast') { const w = n && findCast(n), all = ownSource('cast:' + (w?.id || '')); return n && !w ? only(all, n) || (() => { throw new Error(`沒有找到「${n}」這個作品或角色`); })() : all; }
  if (OWN[from]) return ownSource(OWN[from](year)); if (from === 'year') return sourceOf('year:' + (year || today().slice(0, 4)));
  if (from === 'album') { const a = albums().find((x) => x.title === n) || albums().find((x) => n && x.title.includes(n)); return a && sourceOf('album:' + a.id); }
  if (from === 'photos') { const s = sourceOf('photos:' + n); return year ? { ...s, title: `${year} 年的照片`, list: s.list.filter((o) => (o.takenAt || o.createdAt || '').startsWith(String(year))) } : s; }
  // 自己做過遊戲的人，遊戲收藏館兩邊都放；沒做過的照舊只放玩過的
  if (from === 'game' && countOf(ownSource('made'))) return ownSource('my:game'); return sourceOf('shelf:' + from);
}
export async function create({ from, name = '', year, title, venue }) {
  await diaryReady; const n = name.trim(); let src = pickSource(from, n, year);
  if (src && n && !['photos', 'album', 'cast'].includes(from)) src = only(src, n) || src; if (!src) throw new Error(from === 'album' ? `沒有找到相簿「${n}」` : '沒有這種收藏'); if (!countOf(src)) throw new Error(NONE[from] || (n ? `沒有找到「${n}」的東西可以展` : '這裡還是空的，先放幾件東西進去再辦展'));
  const ex = hang(src, { venue, title }), k = ex.sections.reduce((m, s) => m + s.items.length, 0); return { message: `掛好了：「${ex.title}」，${k} 件${ex.sections.length > 1 ? `、${ex.sections.length} 區` : ''}。只有你看得到。`, ids: [ex.id], open: '#/gallery/' + ex.id };
}

