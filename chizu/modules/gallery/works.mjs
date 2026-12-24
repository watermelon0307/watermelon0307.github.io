// 照片和收藏以外的東西掛上牆長什麼樣：角色看立繪，畫布、手寫、手帳看縮圖，筆記看封面。
// 真的沒有圖才用字，而且只挑一句：把每個欄位串起來，會變成一大段看不懂的資料。
import { store } from '../../core/store.mjs';
import { kindInfo, titleOf } from '../../core/registry.mjs';
import { fmtDate } from '../../core/time.mjs';
import { assets, extOf, fileOf, kindOf } from '../assets/data.mjs';
import { lore, loreType, people, roleName, typeOf, workOf } from '../creator/data.mjs';
import { artOf } from '../creator/portrait.mjs';
import { photoOf } from '../home/life/photo.mjs';
import { PAGE_H } from '../ink/engine/paper.mjs';
import { isShut } from '../journal/shut.mjs';
import { typeOf as dayType } from '../keepsake/data.mjs';
import { thumbOf } from '../notes/data.mjs';
import { shapeOf } from './shape.mjs';

const NONE = [], clamp = (v, a, b) => Math.min(b, Math.max(a, v)), SEEN = /^(png|jpe?g|webp|gif|avif|svg|bmp)$/, day = (d) => (d ? fmtDate(d, { week: false, year: true }) : ''), join = (...l) => l.filter(Boolean).join('・');
const isPic = (v) => typeof v === 'string' && /^(blob_|https?:|data:image)/.test(v);
// 三種樣子：有圖檔、現場畫、一句話
const pic = (id, guess, say) => ({ pic: id, guess, ...say }), draw = (type, art, ratio, say) => ({ art: { type, ...art }, ratio, ...say }), words = (line, say) => { const s = String(line || '').trim(); return s ? { line: s, ...say, text: '' } : say.title ? { line: say.title, ...say, title: '', text: '' } : null; };

function boxOf(nodes) { const x0 = Math.min(...nodes.map((n) => n.x)), y0 = Math.min(...nodes.map((n) => n.y)); return { w: Math.max(...nodes.map((n) => n.x + (n.w || 0))) - x0, h: Math.max(...nodes.map((n) => n.y + (n.h || 0))) - y0 }; }
const hand = (n) => { const list = (n.blocks || NONE).filter((b) => b?.type === 'ink'); return list.find((b) => b.strokes?.length || b.bg) || null; };

const RECORD = {
  character(o) {
    const p = people.read(o), w = workOf(p.work?.[0]), art = artOf(p, { crop: 'full' }), say = { title: p.title, meta: join(w?.title, roleName(p.role) || p.job), byline: join(w?.title, roleName(p.role)), text: p.line || '', by: w?.title || '' };
    return art?.id ? pic(art.id, 0.7, say) : art?.svg ? draw('figure', { svg: art.svg }, 0.6, say) : words(p.line, say);
  },
  lore(o) { const l = lore.read(o), t = loreType(l.type), say = { title: l.title, meta: join(workOf(l.work?.[0])?.title, t.name), byline: t.name, text: l.brief || '', by: workOf(l.work?.[0])?.title || '' }; return photoOf(l) ? pic(photoOf(l), 1.4, say) : words(l.brief, say); },
  asset(o) {
    const a = assets.read(o), f = fileOf(a), id = photoOf(a) || (SEEN.test(extOf(a)) ? f?.blobId || f?.url : null), say = { title: a.title, meta: join(a.author, kindOf(a.kind).name), byline: a.author || '', text: a.note || '', by: a.author || '', date: a.bought || '' };
    return id ? pic(id, 1.2, say) : words(a.note, say);
  }
};
const LOOK = {
  record(o) { const c = store.peek(o.collectionId), own = (c?.system === 'creator' || c?.system === 'assets') && RECORD[c.part]; return own ? own(o) : null; },
  project(o) { if (!o.work) return null; const t = typeOf(o), say = { title: titleOf(o), meta: t.name, byline: t.name, text: o.desc || '' }; return isPic(o.cover) ? pic(o.cover, 0.72, say) : draw('cover', { work: o }, 0.72, say); },
  note(o) {
    const say = { title: titleOf(o), meta: kindInfo('note').name, text: '' }; if (o.sealed) return words('', say); const page = o.type === 'ink' && hand(o), im = thumbOf(o);
    return page ? draw('ink', { page }, 720 / Math.min(page.h || PAGE_H, PAGE_H), { ...say, meta: '手寫' }) : isPic(im) ? pic(im, 1.4, { ...say, text: o.excerpt || '' }) : words(o.excerpt, say);
  },
  canvas(o) { const nodes = (o.doc?.nodes || NONE).filter((n) => !n.hidden && n.type !== 'group'); if (!nodes.length) return null; const b = boxOf(nodes); return draw('canvas', { doc: o.doc, id: o.id }, clamp((b.w + 80) / (b.h + 80), 0.7, 1.9), { title: titleOf(o), meta: kindInfo('canvas').name, text: '' }); },
  journal(o) { if (isShut(store.peek(o.bookId)) || !o.elements?.length) return null; return draw('journal', { page: o }, 400 / 560, { title: o.title || '', meta: day(o.date), text: '', date: o.date || '' }); },
  story(o) { const n = (o.doc?.nodes || NONE).filter((x) => x.type !== 'note').length, w = workOf(o.workId); return n > 1 ? draw('story', { story: o }, 1.6, { title: titleOf(o), meta: join(w?.title, '劇情'), byline: '劇情', text: '', by: w?.title || '' }) : null; },
  shots(o) { const s = (o.shots || NONE).find((x) => x.pic?.blobId || x.pic?.url || x.thumb), id = s && (s.pic?.blobId || s.pic?.url || s.thumb), w = workOf(o.workId), say = { title: titleOf(o), meta: join(w?.title, '分鏡'), byline: '分鏡', text: '', by: w?.title || '' }; return id ? pic(id, 16 / 9, { ...say, text: s.act || '' }) : words(o.shots?.[0]?.act || o.shots?.[0]?.line, say); },
  motion(o) { const w = workOf(o.workId), say = { title: titleOf(o), meta: join(w?.title, '動畫'), byline: '動畫', text: '', by: w?.title || '' }, k = clamp((o.w || 16) / (o.h || 9), 0.5, 2.2); return o.thumb ? pic(o.thumb, k, say) : o.layers?.length ? draw('motion', { motion: o }, k, say) : null; },
  anniversary(o) { const say = { title: titleOf(o), meta: join(day(o.date), dayType(o).label), text: o.note || '', date: o.date || '' }; return photoOf(o) ? pic(photoOf(o), 1.3, say) : words(o.note || o.title, o.note ? say : { ...say, title: '' }); },
  memory(o) { return words(o.note, { title: titleOf(o), meta: join(day(o.date), o.place?.name), text: '', date: o.date || '', place: o.place?.name || '' }); }
};
// 沒有特別寫的種類：有圖用圖，沒有就挑一句——寫著「一句話」的欄位優先，再來是第一個長一點的文字欄位
const FIRST = ['line', 'brief', 'desc', 'summary', 'hook', 'note'];
function sentence(o) {
  if (o.kind === 'record') { const p = { ...o.more, ...o.props }, f = store.peek(o.collectionId)?.fields || NONE, of = (t) => f.filter((x) => x.type === t).map((x) => x.id); return [...FIRST, ...of('longtext'), ...of('text')].map((k) => p[k]).find((v) => typeof v === 'string' && v.trim()) || ''; }
  const own = FIRST.map((k) => o[k]).find((v) => typeof v === 'string' && v.trim()); if (own) return own; const t = titleOf(o); return String(kindInfo(o.kind).text?.(o) || '').split('\n').map((s) => s.trim()).find((s) => s && s !== t) || '';
}
function plain(o) { const id = photoOf(o) || photoOf(o.props) || [o.cover, o.thumb, o.avatar, o.image].find(isPic), say = { title: titleOf(o), meta: (o.kind === 'record' && store.peek(o.collectionId)?.title) || kindInfo(o.kind).name, text: '', date: o.date || '' }; return id ? pic(id, 1.3, say) : words(sentence(o), say); }
export const lookOf = (o) => (LOOK[o.kind]?.(o) ?? (['canvas', 'journal', 'motion'].includes(o.kind) ? null : plain(o)));
export const hasPicture = (o) => { const l = lookOf(o); return !!l && !!(l.pic || l.art); };
/** 牆上要用的樣子；沒有東西可以掛就回 null */
export function pieceOf(o) { const l = lookOf(o); return l && { ...l, ratio: l.pic ? clamp(shapeOf(l.pic, l.guess), 0.5, 2.2) : l.ratio || 1.3 }; }
