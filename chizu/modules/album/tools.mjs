// 芝芝用的工具：放照片、找照片
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { atISO, fmtDate, isDate } from '../../core/time.mjs';
import { loadAbout, loadTexts } from '../files/about.mjs';
import { addTags, addWho, albums, change, clockOf, dayOf, newAlbum, photos, putIn, setSpot } from './data.mjs';
import { search } from './find.mjs';
import { spotFrom } from './places.mjs';

const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
export function whoFrom(name) { const p = store.all('person').find((x) => same(titleOf(x), name) || same(x.nick, name)); return p ? { id: p.id, name: titleOf(p) } : { name: String(name).trim() }; }

export async function addPhotos({ ids = [], album, people = [], place, tags = [], note, date }) {
  if (!ids.length) return { message: '挑照片的畫面打開了，選好就會放進來。', open: '#/album?add=1' + (album ? '&to=' + encodeURIComponent(album) : '') };
  if (date && !isDate(date)) throw new Error('日期要像 2026-12-20 這樣');
  const all = store.all('media'), got = ids.map((id) => store.peek(id) || all.find((o) => o.blobId === id)).filter((o) => o?.mediaType === 'image' && !o.deletedAt), list = got.map((o) => o.id); if (!list.length) throw new Error('這些不是圖片，或是已經刪掉了');
  const spot = place ? await spotFrom(place) : null; let a = album && albums().find((x) => same(x.title, album));
  store.tx(`放 ${list.length} 張照片進相冊`, () => {
    change(list, (o) => ({ offWall: false, ...(note && { note }), ...(date && { takenAt: atISO(date, clockOf(o) || '12:00') }) }), '放進相冊');
    if (spot) setSpot(list, spot); if (tags.length) addTags(list, tags); for (const n of people) addWho(list, whoFrom(n)); if (album) { if (a) putIn(a.id, list); else a = newAlbum(album, list); }
  });
  return { message: `放好 ${list.length} 張${a ? `，在「${a.title}」相簿` : ''}`, ids: a ? [a.id, ...list] : list, open: a ? '#/album/a/' + a.id : '#/album' };
}

export async function findPhotos({ text = '', from, to, person, place, fav }) {
  await loadAbout(); await loadTexts(); let list = search(text);
  if (from) list = list.filter((o) => dayOf(o) >= from); if (to) list = list.filter((o) => dayOf(o) <= to); if (fav) list = list.filter((o) => o.pinned);
  if (person) list = search(person, list); if (place) list = search(place, list);
  const q = [text, person, place, fav && '最愛的', from && from === to && from].filter(Boolean).join(' '), days = [...new Set(list.map(dayOf))];
  if (!list.length) return { message: photos().length ? `找不到${q ? `「${q}」` : '這樣'}的照片。可以在照片上標人物、地點或寫一句說明，下次就找得到。` : '相冊裡還沒有照片。', data: [], open: '#/album' };
  const row = (o) => ({ id: o.id, date: dayOf(o), note: o.note || '', place: o.spot?.name || '', people: (o.people || []).map((p) => p.name) });
  return { message: `找到 ${list.length} 張${days.length > 1 ? `，從 ${fmtDate(days.at(-1), { week: false })} 到 ${fmtDate(days[0], { week: false })}` : days[0] ? `，都在 ${fmtDate(days[0], { week: false })}` : ''}。`, data: list.slice(0, 30).map(row), ids: list.slice(0, 12).map((o) => o.id), open: q ? '#/album?q=' + encodeURIComponent(q) : '#/album' };
}
