// 一件東西裡找得到的字，和字在哪裡：筆記的哪一段、影片的第幾秒、圖片裡的字、附件裡的字。
import { kindInfo, routeOf } from '../registry.mjs';
import { blobIdsIn } from '../blobs.mjs';
import { fmtClock } from '../time.mjs';
import { fold } from '../../text/hans.mjs';
import { words } from '../../text/seg.mjs';
import { eachBlock, wordsIn, plain } from '../../modules/notes/data.mjs';
import { aboutOf, loadAbout, loadTexts, sceneText, textOf } from '../../modules/files/about.mjs';

const MOST_INSIDE = 20000;                                                     // 一份附件最多收多少字進索引，太長的書不要拖慢全部
// 檔案的代號不能跟著內文存進索引：清理檔案時會以為還有人在用
const tidy = (s) => String(s || '').replace(/blob_[0-9A-Z]{26}/g, ' ');
export const openInside = () => Promise.all([loadAbout(), loadTexts()]).catch(() => {});

/** 這件東西用到的檔案（自己的、貼在內文裡的） */
export const filesOf = (o) => (o.blobId ? [o.blobId] : o.kind === 'record' ? [...blobIdsIn(boxed(o))] : o.files?.length || o.blocks?.length || o.attachments?.length || o.elements?.length ? [...blobIdsIn([o.files, o.blocks, o.attachments, o.elements])] : []);
// 資料庫的一筆（素材、收據、食譜…）把檔案放在欄位裡：[{ blobId, name, mime }]
const boxed = (o) => [...Object.values(o.props || {}), ...Object.values(o.more || {})].filter((v) => Array.isArray(v) ? v[0]?.blobId : v?.blobId).flat();
/** 這件東西附的檔案叫什麼，用副檔名就知道是不是 3D 模型、PDF… */
export const fileNamesOf = (o) => (o.kind === 'record' ? boxed(o) : [...(Array.isArray(o.files) ? o.files : []), ...(Array.isArray(o.attachments) ? o.attachments : [])]).map((f) => f?.name).filter((n) => typeof n === 'string' && n);
export const insideOf = (o) => filesOf(o).map((id) => ({ id, text: textOf(id) })).filter((x) => x.text);

const kindText = (o) => { try { return kindInfo(o.kind).text?.(o) || ''; } catch { return ''; } };   // 壞掉的物件不影響其他
const saidOf = (o) => (o.kind === 'note' && Array.isArray(o.comments) ? o.comments.filter((c) => typeof c?.text === 'string') : []);      // 寫在段落旁邊的批註
function bodyOf(o) {
  if (o.kind !== 'note') return kindText(o);
  const out = []; eachBlock(o.blocks || [], (b) => out.push(...wordsIn(b).map(plain))); if (!out.length && o.markdown) out.push(plain(o.markdown)); for (const c of saidOf(o)) out.push(c.text);
  return out.join('\n');
}
/** 放進索引的樣子 */
export function docOf(o) {
  const hidden = kindInfo(o.kind).private, inside = hidden ? '' : insideOf(o).map((x) => x.text.slice(0, MOST_INSIDE)).join('\n');
  return { title: tidy(o.title), text: tidy([bodyOf(o), o.ocr, sceneText(o), o.fileUse, o.fileState, o.mediaType && o.fileName !== o.title ? o.fileName : '', inside].filter(Boolean).join('\n')), tags: o.tags || [], kind: o.kind, time: o.updatedAt };
}
/** 和上次放進索引時一不一樣（貼在內文裡的附件讀完時會另外通知，這裡不用整份翻） */
export const markOf = (o) => `${o.updatedAt || ''}.${o.rev || o.version || 0}.${o.blobId && aboutOf(o.blobId).read ? 1 : 0}`;

/** 一段一段的內容：[{ text, block?, t?, end?, is?, blob? }] */
export function piecesOf(o) {
  if (!o || o.secret || kindInfo(o.kind).private) return [];
  const out = [], put = (text, more) => { const t = tidy(text).trim(); if (t) out.push({ text: t, ...more }); };
  if (o.blocks?.length) eachBlock(o.blocks, (b) => put(wordsIn(b).map(plain).filter(Boolean).join(' '), { block: b.id, type: b.type })); for (const c of saidOf(o)) put(c.text, { block: c.b, is: 'said' });
  for (const l of o.transcript || []) put(l?.text, { t: l.t, end: l.end, who: l.who });
  for (const is of ['chapters', 'marks', 'screen']) for (const x of o[is] || []) if (x && x.t !== undefined) put(x.title || x.text, { t: x.t, is });
  if (o.scene) put([o.scene.text, (o.scene.words || []).join('、')].filter(Boolean).join('\n'), { is: 'scene' });
  if (o.ocr) put(o.ocr, { is: 'ocr' });
  if (!out.some((p) => p.block)) put(kindText(o).split('\n').filter((l) => l.trim() !== String(o.title || '').trim()).slice(0, o.transcript?.length ? 2 : 400).join('\n'), { is: 'body' });
  for (const x of insideOf(o)) put(x.text, { is: 'file', blob: x.id });
  return out;
}
const picture = (o) => o.mediaType === 'image' || o.icon === 'image';
export const hashOf = (o, p) => { const r = routeOf(o); if (!r || !p) return r; const add = (k, v) => r + (r.includes('?') ? '&' : '?') + k + '=' + v; return p.block && o.kind === 'note' ? add('b', p.block) : p.t !== undefined ? add('t', Math.max(0, Math.floor(p.t))) : r; };
export const placeOf = (o, p) => (p.t !== undefined ? fmtClock(p.t) : p.is === 'scene' ? '圖片描述' : p.is === 'ocr' || (p.is === 'file' && picture(o)) ? '圖片裡的字' : p.is === 'file' ? '附件裡' : p.is === 'said' ? '批註' : '');

// 一長串中文照詞切開；切不出兩個字以上的詞，才兩個字兩個字看
const parts = (h) => { const l = words(h).filter((x) => x.length > 1); return l.length ? l : Array.from({ length: h.length - 1 }, (_, i) => h.slice(i, i + 2)); };
/** 查詢拆成一個個拿來比對、標亮的詞 */
export function termsOf(text) {
  const f = fold(text).replace(/["“”「」]/g, ' ').replace(/(^|\s)(?:-\S+|(?:tag|kind|type|before|after):\S+|#)/g, ' ').trim(), out = new Map(); if (!f) return [];
  for (const w of f.split(/[\s，。、,.!?！？;；:：()（）]+/).filter(Boolean)) {
    out.set(w, Math.max(out.get(w) || 0, 1 + w.length * 1.6));
    for (const h of w.match(/[\u3400-\u9fff]{3,}/g) || []) for (const p of parts(h)) if (!out.has(p)) out.set(p, p.length > 1 ? 1 + p.length * 0.4 : 0.2);
  }
  return [...out].sort((a, b) => b[1] - a[1]);
}
/** 截一小段，標出命中的字 → { snippet, marks:[[起, 迄]] } */
export function clip(text, terms, max = 96) {
  const t = String(text).replace(/\s+/g, ' '), f = fold(t); let at = -1; for (const [w] of terms) { at = f.indexOf(w); if (at >= 0) break; }
  const from = at > max * 0.35 ? Math.max(0, at - Math.round(max * 0.25)) : 0, cut = t.slice(from, from + max), head = from ? '…' : '', fc = f.slice(from, from + max), marks = [];
  for (const [w] of terms) { if (w.length < 2 && terms.length > 1) continue; for (let i = fc.indexOf(w); i >= 0; i = fc.indexOf(w, i + w.length)) if (!marks.some(([a, b]) => i < b && i + w.length > a)) marks.push([i, i + w.length]); }
  return { snippet: head + cut + (from + max < t.length ? '…' : ''), marks: marks.map(([a, b]) => [a + head.length, b + head.length]).sort((a, b) => a[0] - b[0]) };
}
const scored = (o, terms) => piecesOf(o).map((p, i) => { const f = fold(p.text); let s = 0; for (const [w, k] of terms) if (f.includes(w)) s += k; return { p, i, s }; }).filter((x) => x.s > 0);
const spot = (o, p, terms, max) => ({ ...p, ...clip(p.text, terms, max), hash: hashOf(o, p), place: placeOf(o, p) });
/** 這幾個字在這件東西的哪裡 → { text, snippet, marks, hash, place, … } 或 null */
export function locate(o, words, max) { const terms = termsOf(words); if (!terms.length) return null; let best = null; for (const x of scored(o, terms)) if (!best || x.s > best.s) best = x; return best && spot(o, best.p, terms, max); }
/** 同上，列出最像的幾個地方，照原本的先後排 */
export function places(o, words, n = 4, max = 140) { const terms = termsOf(words); if (!terms.length) return []; const all = scored(o, terms).sort((a, b) => b.s - a.s), top = all[0]?.s || 0; return all.filter((x) => x.s >= top * 0.45).slice(0, n).sort((a, b) => a.i - b.i).map((x) => spot(o, x.p, terms, max)); }
/** 沒有要找的字時，看開頭幾段 */
export const opening = (o, n = 6) => piecesOf(o).slice(0, n).map((p) => ({ ...p, snippet: p.text.length > 160 ? p.text.slice(0, 160) + '…' : p.text, marks: [], hash: hashOf(o, p), place: placeOf(o, p) }));
/** 一行字裡命中的地方，切成 [{ t, on }] 給畫面標亮 */
export function lit(text, terms) { const { marks } = clip(text, terms, 1e6), t = String(text).replace(/\s+/g, ' '); return slices(t, marks); }
export function slices(t, marks = []) { const out = []; let at = 0; for (const [a, b] of marks) { if (a > at) out.push({ t: t.slice(at, a) }); out.push({ t: t.slice(a, b), on: true }); at = b; } if (at < t.length) out.push({ t: t.slice(at) }); return out; }
