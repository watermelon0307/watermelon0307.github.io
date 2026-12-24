// 研究室的資料。題目（research）記著問題、主張、日誌和比較表；來源（source）可以同時屬於好幾個題目；
// 摘錄（evidence）是一句原文，掛到主張上就成了證據。做了什麼會自動記進日誌，和那一步放在同一次復原裡。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { canShareWithAI, kindInfo, routeOf } from '../../core/registry.mjs';
import { nowISO, today, dateOf } from '../../core/time.mjs';
import { shortId } from '../../core/id.mjs';
import { blocksToText } from '../../fmt/blocks.mjs';
import { urlKey, plainUrl, cleanUrl, hostOf, textLink } from '../clipper/url.mjs';
import { parseNames, familyOf } from './cite/names.mjs';
import { yearOf, isZh, TYPES } from './cite/cite.mjs';
import { cleanDoi } from './cite/bib.mjs';
import { clashesOf } from './clash.mjs';
import { datedIn, isPoint, sortEvents, whenText } from './events.mjs';

export const STANCE = { for: { name: '支持', icon: 'check', tone: 'ok' }, against: { name: '反對', icon: 'x', tone: 'bad' }, part: { name: '部分', icon: 'contrast', tone: 'warn' } };
export const TRUST = [['who', '看得出是誰寫的，而且懂這一行嗎？'], ['proof', '有交代資料從哪裡來嗎？'], ['check', '有人審過或編輯過嗎？'], ['fresh', '對這個題目來說夠新嗎？'], ['aim', '是在說明事情，不是賣東西或說服人嗎？'], ['others', '別的來源也這樣說嗎？']];
const str = (v, n = 400) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n), names = (v) => (typeof v === 'string' ? parseNames(v) : Array.isArray(v) ? v.map((a) => (typeof a === 'string' ? parseNames(a)[0] : a)) : []).filter((a) => a && (a.literal || a.family));
// 壞掉的資料（同步到一半、舊格式）先補成能用的樣子，整頁才不會打不開。同一筆只補一次
const mended = new WeakMap(), text = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v)), list = (v, ok) => (Array.isArray(v) ? (v.every(ok) ? v : v.filter(ok)) : []), thing = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null), word = (x) => typeof x === 'string', WORDS = ['date', 'container', 'publisher', 'place', 'volume', 'issue', 'pages', 'edition', 'number', 'isbn', 'arxiv', 'accessed', 'lang', 'key', 'doi', 'url', 'abstract', 'note', 'degree'];
const MEND = {
  source(o) { const who = (v) => list(v, (a) => a && (word(a.literal) || word(a.family))), out = { ...o, type: TYPES[o.type] ? o.type : 'web', title: text(o.title), authors: who(o.authors), editors: who(o.editors), refs: list(o.refs, word), cites: list(o.cites, word), rooms: list(o.rooms, word), tags: list(o.tags, word), trust: thing(o.trust) || {} }; for (const k of WORDS) out[k] = text(o[k]); return out; },
  research(o) { const t = thing(o.table), cell = (x) => x && word(x.id) && word(x.name); return { ...o, title: text(o.title), why: text(o.why), conclusion: text(o.conclusion), claims: list(o.claims, (c) => c && word(c.id) && word(c.text)), log: list(o.log, (x) => x && word(x.id) && word(x.at) && word(x.text)), feeds: list(o.feeds, (f) => f && word(f.id) && word(f.url)), events: list(o.events, (e) => e && word(e.id) && word(e.text) && isPoint(e.from)), tags: list(o.tags, word), table: t && { items: list(t.items, cell), fields: list(t.fields, cell), cells: thing(t.cells) || {} } }; },
  evidence: (o) => ({ ...o, title: text(o.title), quote: text(o.quote), note: text(o.note), at: text(o.at), stance: STANCE[o.stance] ? o.stance : 'for' })
};
export function mend(o) { if (!o || !MEND[o.kind]) return o; if (!mended.has(o)) mended.set(o, MEND[o.kind](o)); return mended.get(o); }
/** 畫面讀一筆題目、來源、摘錄都走這裡；look 會跟著變，peek 不會 */
export const look = (id) => mend(store.get(id)), peek = (id) => mend(store.peek(id));
export const style = () => settings.get('research.style', 'apa'), zhEmph = () => settings.get('research.zhEmph', 'bold');

// ---------- 題目 ----------
export const rooms = () => store.all('research').map(mend).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
const line = (o, what, text, ref) => ({ log: [...(o.log || []), { id: shortId(6), at: nowISO(), what, text: str(text), ...(ref ? { ref } : null) }].slice(-600) });
export const jot = (roomId, what, text, ref) => (store.peek(roomId)?.kind === 'research' ? store.update(roomId, (o) => line(o, what, text, ref)) : null);
export const FIELDS = ['功能', '價格', '定位', '適合誰', '優點', '缺點'];
export function addRoom({ title, why = '', compare = false, claims = [], sample }) { const o = { title: str(title, 300) || '還沒想好的題目', why: String(why).trim().slice(0, 4000), claims: claims.map((t) => ({ id: shortId(6), text: str(t) })), table: compare ? { items: [], fields: FIELDS.map((name) => ({ id: shortId(6), name })), cells: {} } : null, ...(sample ? { sample } : null) }; return store.create('research', { ...o, ...line({}, 'room', '開了這個題目') }, { label: '開研究題目' }); }
/** 題目連同掛在它底下的摘錄一起刪；來源留在文獻庫裡 */
export function dropRoom(id) { const ev = evidenceOf(id).map((e) => e.id); store.tx('刪除研究題目', () => { for (const s of sourcesOf(id)) store.update(s.id, (o) => ({ rooms: o.rooms.filter((r) => r !== id) })); store.remove([id, ...ev]); }); }

export function addClaim(roomId, text) { const id = shortId(6), t = str(text); if (!t) return null; store.update(roomId, (o) => ({ claims: [...(o.claims || []), { id, text: t }], ...line(o, 'claim', t, id) }), { label: '新增主張' }); return id; }
export const setClaim = (roomId, id, text) => store.update(roomId, (o) => ({ claims: o.claims.map((c) => (c.id === id ? { ...c, text: str(text) } : c)) }), { label: '改主張' });
export function moveClaim(roomId, id, by) { store.update(roomId, (o) => { const l = o.claims.slice(), i = l.findIndex((c) => c.id === id), j = i + by; if (i < 0 || j < 0 || j >= l.length) return {}; [l[i], l[j]] = [l[j], l[i]]; return { claims: l }; }, { label: '移動主張' }); }
/** 拿掉主張，底下的摘錄還在，只是不再掛著 */
export function dropClaim(roomId, id) { store.tx('刪除主張', () => { store.update(roomId, (o) => ({ claims: o.claims.filter((c) => c.id !== id) })); for (const e of evidenceOf(roomId)) if (e.claimId === id) store.update(e.id, { claimId: '' }); }); }

// ---------- 時間軸上的事件 ----------
const shapeEvent = (d) => ({ from: d.from, to: isPoint(d.to) ? d.to : '', about: !!d.about, say: str(d.say, 40), text: str(d.text, 300), sourceId: d.sourceId || '', quote: String(d.quote || '').trim().slice(0, 1200), at: str(d.at, 60) }), sameEvent = (e) => [e.from, e.to || '', e.text, e.sourceId || ''].join('|');
export const eventsOf = (room) => sortEvents(room.events || []);
/** 加幾件事 → 新加的那幾件。時間、內容、出處都一樣的不會多一件 */
export function addEvents(roomId, items) {
  const have = new Set((peek(roomId).events || []).map(sameEvent)), fresh = items.map(shapeEvent).filter((e) => e.text && isPoint(e.from) && !have.has(sameEvent(e)) && have.add(sameEvent(e))).map((e) => ({ id: shortId(6), ...e }));
  if (fresh.length) store.update(roomId, (o) => ({ events: [...(o.events || []), ...fresh], ...line(o, 'event', fresh.length > 1 ? `時間軸加了 ${fresh.length} 件事` : `${whenText(fresh[0])}：${fresh[0].text}`) }), { label: '加進時間軸' }); return fresh;
}
export const setEvent = (roomId, id, d) => store.update(roomId, (o) => ({ events: o.events.map((e) => (e.id === id ? { id, ...shapeEvent({ ...e, ...d }) } : e)) }), { label: '改時間軸' });
export const dropEvent = (roomId, id) => store.update(roomId, (o) => ({ events: o.events.filter((e) => e.id !== id) }), { label: '從時間軸拿掉' });
/** 從存下來的原文裡找帶年代的句子，加過的不再列 → [{ s, from, to, about, say, text, quote }] */
export function datedOf(room) { const had = new Set((room.events || []).map((e) => `${e.sourceId}|${e.from}|${e.quote}`)); return sourcesOf(room.id).flatMap((s) => { const t = textOfSource(s); return t ? datedIn(t.text).filter((x) => !had.has(`${s.id}|${x.from}|${x.quote}`)).map((x) => ({ ...x, s, part: t.part })) : []; }); }

// ---------- 來源 ----------
export const sources = () => store.all('source').map(mend).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
export const sourcesOf = (roomId) => store.all('source').map(mend).filter((s) => s.rooms?.includes(roomId)).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
export function shapeSource(d = {}) {
  const day = String(d.date || '').match(/^\d{1,4}(?:-\d{1,2}){0,2}/)?.[0] || '', url = d.url && cleanUrl(d.url) ? plainUrl(cleanUrl(d.url)) : ''; const o = { type: TYPES[d.type] ? d.type : 'web', title: str(d.title, 500) || (url && hostOf(url)) || '沒有題名的來源', authors: names(d.authors), editors: names(d.editors), date: day, url, doi: cleanDoi(d.doi), abstract: String(d.abstract || '').trim().slice(0, 6000), note: String(d.note || '').trim().slice(0, 6000), degree: d.degree === 'master' ? 'master' : d.type === 'thesis' ? 'phd' : '', refs: Array.isArray(d.refs) ? d.refs.map(String).slice(0, 500) : [], cites: d.cites || [], trust: d.trust || {}, from: d.from || null, rooms: d.rooms || [], tags: [...new Set((d.tags || []).map((t) => str(t, 60)).filter(Boolean))].slice(0, 20), ...(d.more ? { more: true } : null), ...(d.sample ? { sample: true } : null) };
  for (const k of ['container', 'publisher', 'place', 'volume', 'issue', 'pages', 'edition', 'number', 'isbn', 'arxiv', 'accessed', 'lang', 'key']) o[k] = str(d[k], 300); return o;
}
const flat = (t) => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
/** 文獻庫裡是不是已經有這一份：先比 DOI、arXiv、網址，再比題名和年份 */
export function findSource(d) { const doi = cleanDoi(d.doi).toLowerCase(), u = d.url && cleanUrl(d.url) ? urlKey(cleanUrl(d.url)) : '', t = flat(d.title); return store.all('source').find((s) => (doi && s.doi?.toLowerCase() === doi) || (d.arxiv && s.arxiv === d.arxiv) || (u && !doi && s.url && urlKey(s.url) === u) || (d.from && s.from === d.from) || (t.length > 5 && flat(s.title) === t && (!yearOf(s) || !yearOf(d) || yearOf(s) === yearOf(d)))) || null; }
/** 加一個來源 → { source, again }。已經有的不會多一份，只補上空的欄位 */
export function addSource(data, { roomId = null } = {}) {
  const n = shapeSource(data), old = findSource(n); let id = old?.id;
  store.tx('加來源', () => {
    if (old) { const fill = Object.fromEntries(Object.entries(n).filter(([k, v]) => v && v.length !== 0 && !['rooms', 'cites', 'trust', 'type', 'title', 'tags'].includes(k) && (!old[k] || old[k].length === 0))); store.update(old.id, { ...fill, ...(roomId && !old.rooms?.includes(roomId) ? { rooms: [...(old.rooms || []), roomId] } : null) }); } else id = store.create('source', { ...n, rooms: roomId ? [...new Set([...n.rooms, roomId])] : n.rooms }).id;
    weave(id); if (roomId && !(old?.rooms || []).includes(roomId)) jot(roomId, 'source', `加了《${n.title}》`, id);
  }); return { source: store.peek(id), again: !!old };
}
// 參考文獻的 DOI 對得上的，自動連成「引用了」
function weave(id) { const s = store.peek(id), doi = s.doi?.toLowerCase(), all = store.all('source').filter((o) => o.id !== id), to = all.filter((o) => o.doi && s.refs?.includes(o.doi.toLowerCase())).map((o) => o.id); if (to.some((x) => !s.cites?.includes(x))) store.update(id, { cites: [...new Set([...(s.cites || []), ...to])] }); if (doi) for (const o of all) if (o.refs?.includes(doi) && !o.cites?.includes(id)) store.update(o.id, { cites: [...(o.cites || []), id] }); }
export const outOfRoom = (id, roomId) => store.tx('移出題目', () => { store.update(id, (s) => ({ rooms: s.rooms.filter((r) => r !== roomId) })); jot(roomId, 'source', `拿掉《${store.peek(id).title}》`); });
/** 剪藏、書、筆記、書籤… → 來源的欄位 */
export function fromObject(o) {
  const base = { title: o.title, from: o.id, tags: o.tags }; if (o.kind === 'webclip') return { ...base, type: 'web', authors: o.byline, date: o.published, container: o.site, url: o.url, accessed: dateOf(o.gotAt || o.createdAt), lang: o.lang, abstract: o.excerpt }; if (o.kind === 'book') return { ...base, type: o.format === 'pdf' ? 'article' : 'book', authors: o.author, url: o.url, lang: o.lang }; if (o.kind === 'bookmark') return { ...base, type: 'web', url: o.url, container: hostOf(o.url), accessed: today(), note: o.desc };
  if (o.kind === 'media') return { ...base, type: /^audio/.test(o.mime || o.type || '') ? 'interview' : 'video', date: String(o.takenAt || o.createdAt || '').slice(0, 10), url: o.url }; if (['meeting', 'recording', 'note'].includes(o.kind)) return { ...base, type: o.kind === 'note' ? 'file' : 'interview', date: dateOf(o.startAt || o.createdAt) }; return { ...base, type: 'file', url: o.url };
}
export const CAN = ['webclip', 'book', 'note', 'bookmark', 'media', 'meeting', 'recording', 'transdoc'];
/** 來源的全文（有連到剪藏、筆記、書才有）→ { text, part } 或 null。part 說明只有一部分 */
/** 這份來源能不能給模型看：來源自己不給，或它的內文來自不給看的筆記、檔案，都不行 */
export const openToAI = (s) => { const o = s?.from && store.peek(s.from); return canShareWithAI(s) && (!o || !!o.deletedAt || canShareWithAI(o)); };
export function textOfSource(s) { const o = s?.from && store.peek(s.from); if (o && !o.deletedAt) { if (Array.isArray(o.blocks) && o.blocks.length) return { text: blocksToText(o.blocks.filter((b) => thing(b))) }; if (o.kind === 'book') { const m = store.all('mark').filter((x) => x.bookId === o.id && x.text).map((x) => x.text); if (m.length) return { text: m.join('\n'), part: '畫線的地方' }; } const t = kindInfo(o.kind)?.text?.(o); if (t && t.length > 80) return { text: t }; } return s?.abstract ? { text: s.abstract, part: '摘要' } : null; }
/** 去看原文的哪裡 → { href, out } 或 null */
export function placeOf(e, s) {
  const o = s?.from && store.peek(s.from); if (o && !o.deletedAt) { const q = encodeURIComponent((e?.quote || '').slice(0, 80)); if (o.kind === 'webclip') return { href: `#/clipper/${o.id}${e?.mark ? '?mark=' + e.mark : q ? '?q=' + q : ''}` }; if (o.kind === 'book') { const pg = String(e?.at || '').match(/\d+/)?.[0]; return { href: o.format === 'pdf' ? `#/pdf/${o.id}${pg ? '?page=' + pg : ''}` : `#/reader/${o.id}${e?.mark ? '?mark=' + e.mark : ''}` }; } return { href: routeOf(o) }; }
  const link = s?.url || (s?.doi ? 'https://doi.org/' + s.doi : '') || (s?.arxiv ? 'https://arxiv.org/abs/' + s.arxiv : ''); return link ? { href: e?.quote && s.url ? textLink(link, e.quote) : link, out: true } : null;
}
const clip = (s, n) => { const t = str(s); return t.length > n ? t.slice(0, n - 1).trim() + '…' : t; };
export const shortOf = (s) => { const a = s.authors?.length ? s.authors : s.editors || [], y = yearOf(s); if (!a.length) return [clip(s.title, 16), y].filter(Boolean).join(' '); const n = (x) => clip(familyOf(x), 24); return [a.length > 2 ? n(a[0]) + (isZh(s) ? '等' : ' et al.') : a.slice(0, 2).map(n).join(isZh(s) ? '、' : ' & '), y].filter(Boolean).join(' '); };
export const byline = (s) => [(s.authors || []).slice(0, 3).map((a) => a.literal || [a.given, a.family].filter(Boolean).join(' ')).join('、') + (s.authors?.length > 3 ? '等' : ''), yearOf(s), s.container || s.publisher].filter(Boolean).join('・');
/** 給人判斷用的事實，只說看得到的，不下結論 → [{ ok, text }] */
export function hintsOf(s) { const out = [], y = +yearOf(s), now = +today().slice(0, 4), add = (ok, text) => out.push({ ok, text }), h = hostOf(s.url) || ''; if (s.doi) add(true, '有 DOI，出處查得到'); if (!s.authors?.length) add(false, '沒有寫作者'); if (!y) add(false, '沒有日期'); else if (now - y >= 10) add(false, `${now - y} 年前發表的`); else if (now - y <= 2) add(true, '近兩年發表的'); if (s.type === 'preprint') add(false, '預印本，還沒有經過審查'); if (['article', 'conf'].includes(s.type) && s.container) add(true, `登在《${s.container}》，可以查查它怎麼審稿`); if (/\.gov(\.|$)|\.go\./.test(h)) add(true, '網址是政府機關的'); if (/\.edu(\.|$)|\.ac\./.test(h)) add(true, '網址是學校或研究機構的'); return out; }

// ---------- 摘錄、證據 ----------
export const evidenceOf = (roomId) => store.all('evidence').map(mend).filter((e) => e.roomId === roomId).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
export const quotesOf = (sourceId) => store.all('evidence').map(mend).filter((e) => e.sourceId === sourceId).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
const shapeE = (d) => ({ roomId: d.roomId || null, claimId: d.claimId || '', sourceId: d.sourceId || null, stance: STANCE[d.stance] ? d.stance : 'for', quote: String(d.quote || '').trim().slice(0, 4000), note: String(d.note || '').trim().slice(0, 4000), at: str(d.at, 60), mark: d.mark || null, title: str(d.quote || d.note, 60) || '摘錄', ...(d.sample ? { sample: true } : null) });
export function addEvidence(d, { label = '加證據' } = {}) { const n = shapeE(d); return store.tx(label, () => { const e = store.create('evidence', n), s = store.peek(n.sourceId); if (s && n.roomId && !s.rooms?.includes(n.roomId)) store.update(s.id, { rooms: [...(s.rooms || []), n.roomId] }); if (n.roomId) jot(n.roomId, 'evidence', `${n.claimId ? STANCE[n.stance].name : '摘錄'}：${n.quote || n.note}`, e.id); return e; }); }
export const setEvidence = (id, d) => store.update(id, (e) => shapeE({ ...e, ...d }), { label: '改證據' });
/** 剪藏、書裡畫的線 → 還沒掛到主張的摘錄，帶過的不會重複 → 帶了幾句 */
export function takeMarks(source, roomId) { const o = source.from && store.peek(source.from), list = !o ? [] : o.kind === 'webclip' ? o.marks || [] : o.kind === 'book' ? store.all('mark').filter((m) => m.bookId === o.id) : [], have = new Set(quotesOf(source.id).filter((e) => e.roomId === roomId).map((e) => e.mark)), fresh = list.filter((m) => m.text && !have.has(m.id)); for (const m of fresh) store.create('evidence', shapeE({ roomId, sourceId: source.id, quote: m.text, note: m.note, mark: m.id, at: m.page ? String(m.page) : '' })); return fresh.length; }
/** 加進題目：連畫線一起帶過去 */
export function takeObject(o, roomId) { return store.tx('加來源', () => { const { source, again } = addSource(fromObject(o), { roomId }); return { source, again, quotes: takeMarks(source, roomId) }; }); }

export function statOf(room, ev = evidenceOf(room.id)) { const on = ev.filter((e) => e.claimId), n = (s) => on.filter((e) => e.stance === s).length; return { sources: sourcesOf(room.id).length, claims: room.claims?.length || 0, quotes: ev.length, for: n('for'), part: n('part'), against: n('against'), total: on.length }; }
/** 每個主張：證據、有沒有正反都有、數字合不合 */
export function board(room, ev = evidenceOf(room.id)) { return (room.claims || []).map((c) => { const list = ev.filter((e) => e.claimId === c.id); return { ...c, list, clash: clashesOf(list) }; }); }
/** 接下來可以做的事，照著資料算，最多三件 */
export function nextOf(room) {
  const src = sourcesOf(room.id), ev = evidenceOf(room.id), b = board(room, ev), out = [], base = '#/research/' + room.id, add = (icon, text, to) => out.push({ icon, text, to }); if (!src.length) add('book-plus', '加第一個來源', base + '/sources?add=1'); const clash = b.find((c) => c.clash.length); if (clash) add('git-compare', `「${str(clash.text, 24)}」${clash.clash[0].type === 'sides' ? '正反都有，看一看' : '的數字對不起來'}`, base + '/evidence?view=sides'); if (src.length && !b.length) add('message-square-quote', '寫下第一個主張', base + '/evidence?add=1');
  const empty = b.find((c) => !c.list.length); if (empty && src.length) add('text-search', `「${str(empty.text, 24)}」還沒有證據`, `${base}/evidence?find=${empty.id}`); const loose = ev.filter((e) => !e.claimId).length; if (loose && b.length) add('quote', `${loose} 句摘錄還沒掛到主張`, base + '/notes?loose=1'); const doubt = src.filter((s) => !Object.keys(s.trust || {}).length); if (doubt.length && ev.length) add('scale', doubt.length > 1 ? `${doubt.length} 個來源還沒看過可不可信` : `《${str(doubt[0].title, 16)}》還沒看過可不可信`, `#/research/s/${doubt[0].id}?room=${room.id}`); if (b.length && b.every((c) => c.list.length) && !room.conclusion) add('pencil-line', '可以寫結論了', base + '/result'); return out.slice(0, 3);
}
