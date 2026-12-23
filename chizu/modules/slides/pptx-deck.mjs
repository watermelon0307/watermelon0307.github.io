// 讀進來的 .pptx → 簡報。兩種放法：照原本的位置（每樣東西都能搬），或只拿內容、用我們的版型重排。
import { newSlide, item, elId, slim, layoutOf } from './model.mjs';
import { pickLayout } from './outline.mjs';
import { plain } from './measure.mjs';

// 中文折行接回去時不用補空白
const clean = (t) => t.replace(/(\S)?\s*\n+\s*(\S)?/g, (_, a = '', b = '') => a + (a && b && !/[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFF60\u3000-\u303F]/.test(a + b) ? ' ' : '') + b).trim(), words = (s) => s.paras.map((p) => p.t).filter((t) => t.trim()).join('\n'), wordy = (s) => s.k === 'text' && words(s);
/** pics：檔案路徑 → { src, ar } */
export function toSlides(read, how, pics) { return read.slides.map((s) => { const out = how === 'keep' ? keep(s, pics, read) : arrange(s, pics, read); if (s.notes) out.notes = s.notes; if (s.skip) out.skip = true; if (s.sec) out.sec = s.sec; if (s.trans && s.trans !== read.trans) out.trans = s.trans; if (s.build && how !== 'keep') out.build = 'each'; return slim(out); }); }

function keep(s, pics, read) {
  const els = s.shapes.map((e) => {
    const id = elId(), at = { x: e.x, y: e.y, w: e.w, h: e.h, ...(e.rot ? { rot: e.rot } : {}), ...(e.back ? { lock: true } : {}) };
    if (e.k === 'img') { const p = pics.get(e.path); return p && { id, k: 'img', ...at, src: p.src, alt: e.alt, ...(e.fx !== undefined ? { fx: e.fx, fy: e.fy } : {}), ...(e.r ? { r: Math.min(e.r, e.w / 2, e.h / 2) } : {}) }; }
    if (e.k === 'line') { const { back, ...l } = e; return { id, ...l, ...(back ? { lock: true } : {}) }; } if (e.k === 'shape') { const { back, ...l } = e; return { id, ...l, ...(back ? { lock: true } : {}) }; }
    if (e.k === 'table') return { id, k: 'table', ...at, table: { rows: e.rows, head: e.head }, size: e.size }; if (e.k === 'chart') return { id, k: 'chart', ...at, chart: { type: e.type }, table: { rows: e.rows, head: true } }; if (!wordy(e)) return e.fill ? { id, k: 'shape', s: e.r ? 'round' : 'rect', ...at, fill: e.fill, ...(e.op < 1 ? { op: e.op } : {}) } : null;
    const bullets = e.paras.some((p) => p.mark === 'dot' || p.mark === 'num' || (p.mark === '' && e.ph === 'body')), in1 = e.fill ? 0 : e.inset || 0, box = { ...at, x: e.x + in1, y: e.y + in1 / 2, w: Math.max(20, e.w - in1 * 2), h: Math.max(10, e.h - in1) }, live = e.paras.filter((p) => p.t.trim());
    return { id, k: 'text', ...box, size: e.size, color: e.color, ...(e.align !== 'left' ? { align: e.align } : {}), ...(e.valign !== 'top' ? { valign: e.valign } : {}), ...(e.bold ? { weight: 700 } : {}), ...(e.fill ? { fill: e.fill, pad: e.pad, ...(e.r ? { r: e.r } : {}) } : {}), ...(/title/i.test(e.ph) ? { font: 'title' } : {}), lh: 1.3, ...(bullets ? { items: live.map((p) => item(clean(p.t), { ...(p.lv ? { lv: Math.min(2, p.lv) } : {}), ...(p.mark === 'num' ? { n: 1 } : {}) })) } : { t: live.map((p) => p.t).join('\n') }) };
  }).filter(Boolean);
  return newSlide('free', { els, ...(s.bg !== read.bg ? { bg: s.bg } : {}) });
}
function arrange(s, pics, read) {
  const live = s.shapes.filter((e) => !e.back), texts = live.filter(wordy), byRow = [...texts].sort((a, b) => a.y - b.y || a.x - b.x), head = texts.find((e) => /^(title|ctrTitle)$/.test(e.ph)) || byRow.filter((e) => !e.ph && e.paras.length < 3 && e.size >= Math.max(...texts.map((t) => t.size)) && plain(words(e)).length < 40)[0], sub = texts.find((e) => e.ph === 'subTitle'), title = head ? clean(words(head)) : '';
  const rest = byRow.filter((e) => e !== head && e !== sub), imgs = live.filter((e) => e.k === 'img' && pics.get(e.path)).map((e) => { const p = pics.get(e.path); return { src: p.src, ar: p.ar, ...(e.alt && e.alt.length < 60 && !/\.(png|jpe?g)$/i.test(e.alt) ? { cap: e.alt } : {}) }; }), tbl = live.find((e) => e.k === 'table'), cht = live.find((e) => e.k === 'chart'), shapes = live.filter((e) => e.k === 'shape' && e.t), listOf = (es, more = {}) => es.flatMap((e) => (e.k === 'shape' ? [item(clean(e.t), more)] : e.paras.filter((p) => p.t.trim()).map((p) => item(clean(p.t), { ...(p.lv ? { lv: Math.min(2, p.lv) } : {}), ...(p.mark === 'num' ? { n: 1 } : {}), ...more }))));
  const all = [...rest, ...shapes].sort((a, b) => a.y - b.y || a.x - b.x), base = { title, ...(imgs.length ? { pics: imgs } : {}) };
  if (/^(title|ctrTitle)$/.test(s.kind) || (s === read.slides[0] && all.length < 3 && !tbl && !cht)) return newSlide('cover', { ...base, sub: sub ? words(sub) : all[0] ? words2(all[0]) : '', by: all.slice(sub ? 0 : 1).map(words2).join('\n') });
  if (s.kind === 'secHead') return newSlide('section', { title, sub: all.map(words2).join('\n') }); if (tbl) return withMore(newSlide('table', { ...base, table: { rows: tbl.rows, head: tbl.head } }), all); if (cht) return withMore(newSlide('chart', { ...base, table: { rows: cht.rows, head: true }, chart: { type: cht.type } }), all);
  const cols = rest.filter((e) => e.ph && e.ph !== 'subTitle'), two = cols.length === 2 && Math.abs(cols[0].x - cols[1].x) > cols[0].w * 0.5; if (two && !imgs.length) { const [l, r] = [...cols].sort((a, b) => a.x - b.x), heads = all.filter((e) => !cols.includes(e)).slice(0, 2); return newSlide('two', { ...base, heads: heads.length === 2 ? heads.map((h) => clean(words2(h))) : undefined, items: [...listOf([l], { c: 0 }), ...listOf([r], { c: 1 })] }); }
  const items = listOf(sub ? [sub, ...all] : all); if (!items.length && imgs.length) return newSlide(imgs.length > 1 ? 'gallery' : 'photo', base); if (!items.length) return newSlide(title ? 'section' : 'bullets', base); const lay = imgs.length ? 'image' : pickLayout({ title, items }) || 'bullets'; return newSlide(layoutOf(lay).rich ? 'bullets' : lay, { ...base, items });
}
const words2 = (e) => (e.k === 'shape' ? e.t : words(e));
/** 版型放不下的字收進備註，不要默默不見 */
const withMore = (s, all) => { const t = all.map(words2).filter(Boolean).join('\n'); return t ? (s.lay === 'chart' ? { ...s, sub: t } : { ...s, notes: t }) : s; };
