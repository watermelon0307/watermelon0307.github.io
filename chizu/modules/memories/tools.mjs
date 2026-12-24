import { fmtDate, isDate, today } from '../../core/time.mjs';
import { store } from '../../core/store.mjs';
import { link } from '../../core/router.mjs';
import { search } from '../album/find.mjs';
import { photos } from '../album/data.mjs';
import { spotFrom } from '../album/places.mjs';
import { whoFrom } from '../album/tools.mjs';
import { agoText, byMonth, company, diaryReady, thisDay, travels } from './gather.mjs';
import { makeCapsule, saveMemory } from './data.mjs';

export async function addMemory({ title, date, note = '', place, people = [], life = false }) {
  if (date && !isDate(date)) throw new Error('日期要像 2024-10-03 這樣'); const spot = place ? await spotFrom(place) : null, m = saveMemory(null, { title, date: date || (life ? today() : null), note, place: spot ? { name: spot.name, lat: spot.lat, lng: spot.lng } : place ? { name: place } : null, people: people.map(whoFrom).filter(Boolean), life, category: 'star' }); return { message: `記下來了：「${m.title}」${m.date ? '，' + fmtDate(m.date) : ''}${life ? '，也放上人生地圖' : ''}。`, ids: [m.id], open: '#/memories/m/' + m.id };
}
export async function capsule({ title, text = '', note, open_date: date }) {
  let id = null; if (note) { const { whichNote } = await import('../notes/which.mjs'), o = store.peek(note); id = o?.kind === 'note' && !o.deletedAt ? o.id : (await whichNote(note)).id; if (!id) throw new Error(store.all('note').length ? `找不到「${note}」這則筆記。` : '還沒有筆記可以封。'); }
  const c = await makeCapsule({ title: title || (id && store.peek(id).title) || '', text, date, note: id }); return { message: `封好了，${fmtDate(date)} 才打得開。${id ? '原本那則還留在筆記裡，不想先看到的話可以封存起來。' : ''}`, ids: [c.id], open: '#/memories/capsule/' + c.id }; }
/** 和年度報告那一頁用同一份數字；沒有的就不寫，不補零 */
export async function yearly({ year } = {}) {
  await diaryReady; const [{ rawYear }, { yearReport }] = await Promise.all([import('./year-raw.mjs'), import('./year.mjs')]), now = +today().slice(0, 4), y = year ? Math.round(year) : now; if (y > now) throw new Error(`${y} 年還沒到。`);
  const r = yearReport(rawYear(), y), part = (name, l) => l.length && `${name}：${l.map((x) => `${x.n} ${x.unit}（${x.text}）`).join('、')}`, lines = [part('學習', r.study), part('創作', r.make), part('生活', r.life)].filter(Boolean), open = `#/memories/report/${y}`;
  return { message: r.empty ? `${y} 年還沒有東西可以算。寫筆記、放照片、看完一本書，都會算進來。` : `${y} 年\n${lines.join('\n')}\n有動靜的有 ${r.active} 天，${r.busiest.month} 月最熱鬧。`, data: { year: y, study: r.study, make: r.make, life: r.life, activeDays: r.active }, open };
}
export async function lookBack({ text = '' }) {
  await diaryReady; const t = text.trim(), T = today(); if (!t || /今天/.test(t)) { const l = thisDay(); if (!l.length) return { message: '往年的今天沒有照片，也沒有日記。', data: [], open: '#/memories' }; return { message: l.map((x) => `${agoText(x)}（${x.year}）：${[x.photos.length && `${x.photos.length} 張照片`, x.photos[0]?.place, x.pages[0]?.text?.slice(0, 40)].filter(Boolean).join('，')}`).join('\n'), data: l.map((x) => ({ date: x.date, photos: x.photos.length })), open: link('memories', ['day', l[0].date]) }; }
  const who = company().find((p) => t.includes(p.name)); if (who) return { message: `和${who.name}有 ${who.list.length} 張照片。`, open: link('memories', ['with', who.key]) }; const trip = travels().find((x) => x.title.includes(t) || x.places.some((p) => t.includes(p))); if (trip) return { message: `${trip.title}：${fmtDate(trip.start)}，${trip.list.length} 張照片。`, open: link('memories', ['trip', trip.id]) };
  const m = /(?:(\d{4})\s*年)?\s*(\d{1,2})\s*月/.exec(t), key = m && `${m[1] || T.slice(0, 4)}-${m[2].padStart(2, '0')}`; if (key && byMonth().some((x) => x.key === key)) return { message: `${key.slice(0, 4)} 年 ${+m[2]} 月。`, open: link('memories', ['month', key]) }; const hit = search(t, photos()); return { message: hit.length ? `找到 ${hit.length} 張照片。` : `沒有找到「${t}」的回憶。`, data: hit.slice(0, 20).map((o) => ({ id: o.id, title: o.note || o.title })), open: hit.length ? link('album', [], { q: t }) : '#/memories' };
}
