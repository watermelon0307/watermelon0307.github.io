// 展覽的資料：從收藏、相冊、手帳拿作品，變成牆上看得到的一件。
import { store } from '../../core/store.mjs';
import { shortId } from '../../core/id.mjs';
import { routeOf, titleOf } from '../../core/registry.mjs';
import { fmtDate, today } from '../../core/time.mjs';
import { dayOf, inAlbum, albums, photos, photoOf, ratioOf } from '../album/data.mjs';
import { itemOf, itemsOf, shelfOf, shelves } from '../collection/data.mjs';
import { momentOf, travels, written } from '../memories/gather.mjs';
import { hallOf, lookOf, themeOf } from './halls.mjs';
import { MUSEUMS, bigDays, castSources, ownSource } from './own.mjs';
import { foreword, pick, plan, sizes } from './plan.mjs';
import { lookOf as looksLike, pieceOf } from './works.mjs';

const NONE = [], cut = (s, n) => { const c = [...String(s || '').trim()]; return c.length > n ? c.slice(0, n - 1).join('') + '…' : c.join(''); };
export const shows = () => store.all('exhibition', { archived: false }).slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
/** 牆上的一件；原本的東西刪掉了就回 null，那一格不會留空 */
export function workOf(it) {
  const base = { id: it.id, ref: it.ref, size: it.size || 'm', it }, say = (title, meta, text) => ({ title: it.title ?? title, meta, text: it.text ?? text }); if (!it.ref) return it.quote ? { ...base, kind: 'words', quote: it.quote, ratio: 1.3, ...say('', '', '') } : null;
  const o = store.get(it.ref); if (!o || o.deletedAt) return null; const href = routeOf(o);
  if (o.kind === 'media') { if (!photoOf(o.id)) return null; const [head, ...rest] = String(o.note || '').split('\n'), short = head.length <= 22; return { ...base, kind: 'photo', o, href, ratio: Math.min(2.2, Math.max(0.56, ratioOf(o))), ...say(short ? head || o.spot?.name || '' : o.spot?.name || '', [o.spot?.name && (head && short) && o.spot.name, fmtDate(dayOf(o), { week: false })].filter(Boolean).join('・'), short ? rest.join('\n') : o.note), date: dayOf(o), place: o.spot?.name || '', own: short ? head : '' }; }
  const x = o.kind === 'record' && itemOf(o.id); if (x) { const s = shelfOf(x.part); return { ...base, kind: 'cover', x, shelf: s, href, ratio: s.ratio, ...say(x.title, [x.creator, x.year].filter(Boolean).join('・'), cut(x.review || x.notes?.find((n) => n.own === 'quote')?.text, 120)), review: x.review || '' }; }
  if (o.kind === 'memory' && photoOf(o.photos?.[0])) { const p = photoOf(o.photos[0]); return { ...base, kind: 'photo', o: p, href, ratio: Math.min(2.2, Math.max(0.56, ratioOf(p))), ...say(o.title, [o.date && fmtDate(o.date, { week: false }), o.place?.name].filter(Boolean).join('・'), cut(o.note, 160)), date: o.date || '', place: o.place?.name || '', own: o.title }; }
  const p = pieceOf(o); if (!p) return null; const rest = { href, ratio: p.ratio, date: p.date || '', place: p.place || '', byline: p.byline || '' }, text = o.kind === 'journal' ? written().find((x) => x.id === o.id)?.text : p.text;
  if (p.line) return { ...base, kind: 'words', ...rest, quote: cut(p.line.replace(/\n{2,}/g, '\n'), 120), ...say(p.title, p.meta, '') };
  return { ...base, kind: 'photo', ...(p.pic ? { o: { id: o.id, kind: o.kind, mediaType: 'image', blobId: p.pic } } : { art: p.art }), ...rest, ...say(p.title, p.meta, cut(text, 160)), own: p.title };
}
export function showOf(ex) { let n = 0; const sections = (ex.sections || NONE).map((s) => ({ ...s, works: s.items.map(workOf).filter(Boolean).map((w) => ({ ...w, n: ++n, sec: s.id })) })); return { ex, title: titleOf(ex), sub: ex.sub, intro: ex.intro, sections: sections.filter((s) => s.works.length || s.title), works: sections.flatMap((s) => s.works), ...lookOf(ex) }; }
// 打字會連著存很多次，算同一步；其他每按一下都是一步，復原才不會把別的一起退掉
export const change = (id, patch, label = '布展', typing = '') => store.update(id, patch, { label, ...(typing && { merge: `gy-${typing}-${id}` }) });

// ---------- 可以拿來展的東西 ----------
const ownFact = (o) => { const l = looksLike(o); return { ref: o.id, title: l?.title || titleOf(o), ratio: 1.3, words: !!l?.text, tags: o.tags, by: l?.by || '', date: l?.date || o.date || '', place: l?.place || '', fav: !!o.pinned, score: null }; };
const factOf = (v) => (v.kind === 'media' ? { ref: v.id, title: v.note || '', ratio: ratioOf(v), fav: !!v.pinned, words: !!v.note, tags: v.tags, place: v.spot?.name || '', date: dayOf(v), photo: true, score: null } : v.part ? { ref: v.id, title: v.title, ratio: shelfOf(v.part).ratio, fav: false, score: v.score ?? null, words: !!v.review, tags: v.tags, by: v.creator || '', year: v.year, date: v.doneAt || v.startedAt || '' } : v.kind ? ownFact(v) : { ref: v.id, title: v.title || '', ratio: 1.3, words: true, tags: v.tags, date: v.date || '', score: null }), byDate = (l) => [...l].sort((a, b) => ((a.kind === 'media' ? dayOf(a) : a.doneAt || a.startedAt || a.date || '9') < (b.kind === 'media' ? dayOf(b) : b.doneAt || b.startedAt || b.date || '9') ? -1 : 1));
const SHELF = { movie: ['電影院', 'movie', '部'], anime: ['追過的番', 'movie', '部'], comic: ['漫畫牆', 'book', '套'], book: ['私人圖書館', 'book', '本'], music: ['這陣子聽的', 'music', '張'], game: ['玩過的遊戲', 'game', '款'], trpg: ['跑過的團', 'game', '個'], web: ['收起來的網頁', 'custom', '個'] };
function yearSource(y) {
  const inY = (d) => (d || '').startsWith(String(y)), sections = [], put = (title, l) => l.length && sections.push({ title, list: l }); for (const s of shelves()) if (!s.home) put({ movie: '看完的電影', anime: '看完的動畫', book: '讀完的書', music: '收進來的唱片', game: '玩完的遊戲', comic: '看完的漫畫', trpg: '跑完的團' }[s.id] || s.name, itemsOf(s.id).filter((x) => inY(x.doneAt) || (s.id === 'music' && x.state === 'done' && inY(x.raw?.createdAt))));
  const pics = photos().filter((o) => inY(dayOf(o))); put('這一年拍的', byDate(pics)); put('重要的日子', bigDays(String(y))); put('寫下來的', written().filter((p) => inY(p.date) && p.text.length > 14).slice(0, 6)); return { id: 'year:' + y, title: `${y} 年度展`, sub: '這一年留下來的東西', theme: 'year', unit: '件', year: +y, sections };
}
/** 來源的名字變成材料；找不到回 null */
export function sourceOf(id) {
  const [k, ...r] = String(id || '').split(':'), v = r.join(':'); if (k === 'year') return yearSource(v); if (k === 'fav') return { id, title: '最愛的照片', theme: 'art', unit: '張照片', list: byDate(photos().filter((o) => o.pinned)) }; if (k === 'photos') { const l = photos().filter((o) => !v || [o.spot?.name, o.note, ...(o.tags || NONE)].join(' ').includes(v)); return { id, title: v ? `在${v}` : '照片展', theme: 'life', unit: '張照片', list: byDate(l) }; }
  if (k === 'shelf') { const s = shelfOf(v), [title, theme, unit] = SHELF[v] || [`我的${s?.name}`, 'custom', '件']; return s && { id, title, theme, unit, list: byDate(itemsOf(v).filter((x) => x.state !== 'want' && x.state !== 'drop')) }; } if (k === 'album') { const a = store.get(v); return a && { id, title: a.title, theme: 'life', unit: '張照片', list: inAlbum(a).filter((o) => o.kind === 'media') }; }
  if (k === 'trip') return sourceOf('from:trip/' + v); if (k === 'from') { const [type, ...key] = v.split('/'), m = momentOf(type, key.join('/')); return m && { id, title: m.title, sub: m.sub, theme: 'life', unit: '張照片', list: m.photos.map((p) => p.o), extra: m.pages.filter((p) => p.id && p.text) }; } return ownSource(id);
}
export const countOf = (s) => (s.sections ? s.sections.reduce((n, x) => n + x.list.length, 0) : s.list.length + (s.extra?.length || 0));
/** 三座館：沒有東西的也列出來，會說先去哪裡放 */
export const museums = () => MUSEUMS.map((m) => { const src = ownSource(m.id); return { ...m, src, n: countOf(src) }; });
export function sources() { const y = +today().slice(0, 4), ids = [...MUSEUMS.map((m) => m.id), ...castSources(), 'made', 'days', ...shelves().filter((s) => !s.home).map((s) => 'shelf:' + s.id), 'fav', `year:${y}`, `year:${y - 1}`, ...albums().map((a) => 'album:' + a.id), ...travels().slice(0, 8).map((t) => 'trip:' + t.id)]; return ids.map(sourceOf).filter((s) => s && countOf(s) >= (s.own ? 1 : 3)); }
/** 掛起來：分區、大小、前言一次排好。first = 一定要擺最大的那一件 */
export function hang(src, { venue, title, first } = {}, opts) {
  const facts = (l) => l.map(factOf), group = src.sections ? src.sections.map((s) => { const l = pick(facts(s.list), 14), z = sizes(l); return { title: s.title, text: '', items: l.map((w, i) => ({ ref: w.ref, size: z[i] })) }; }) : plan(facts([...src.list, ...(src.extra || NONE)])), all = src.sections ? src.sections.flatMap((s) => facts(s.list)) : facts(src.list); if (!all.length) throw new Error('這裡還沒有東西可以掛');
  const sections = group.map((s) => ({ ...s, id: shortId(6), items: s.items.map((i) => ({ ...i, id: shortId(8), size: i.ref === first ? 'xl' : i.size })) })), theme = src.theme || 'custom'; return (opts?.create || ((k, d) => store.create(k, d, { label: `掛好「${d.title}」` })))('exhibition', { title: title?.trim() || src.title, sub: src.sub || '', intro: src.year ? '' : foreword(all, src.unit), theme, venue: venue || themeOf({ theme }).hall, sections, year: src.year || null, source: src.id, visibility: 'private', ...opts?.data });
}
export const addTo = (ex, refs, sec) => { const s = ex.sections.length ? ex.sections : [{ id: shortId(6), title: '', text: '', items: [] }], at = sec || s.at(-1).id; return change(ex.id, { sections: s.map((x) => (x.id === at ? { ...x, items: [...x.items, ...refs.map((r) => (typeof r === 'string' ? { id: shortId(8), ref: r, size: 'm' } : { id: shortId(8), size: 'm', ...r }))] } : x)) }, '加作品'); };
export function regroup(ex, way) { const known = new Map(ex.sections.flatMap((s) => s.items).map((i) => [i.ref || i.id, i])), facts = [...known.values()].filter((i) => i.ref).map((i) => { const o = store.peek(i.ref), x = (o?.kind === 'record' && itemOf(o.id)) || o; return x && !o.deletedAt && factOf(x); }).filter(Boolean), quotes = [...known.values()].filter((i) => !i.ref), g = plan(facts, { way, max: 400 }).map((s) => ({ ...s, id: shortId(6), items: s.items.map((i) => ({ ...known.get(i.ref), size: i.size })) })); if (quotes.length && g.length) g.at(-1).items.push(...quotes); return change(ex.id, { sections: g }, '重新分區'); }
export { cut, hallOf };
