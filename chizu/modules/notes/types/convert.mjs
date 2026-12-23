// 換種類的規則。純函式：給一則筆記和要換成的種類，回傳新的欄位；原本的樣子收在 forms 裡，換回來就是原樣。
import { newBlock, blocksToText } from '../../../fmt/blocks.mjs';
import { blocksToMd, mdToBlocks } from '../../../fmt/md.mjs';
import { plain } from '../data.mjs';
import { flat, outlineOf, TEXTY } from '../ai/logic.mjs';

const OWN = ['markdown', 'canvas', 'canvasId', 'info'];                            // 各類型自己的欄位
const has = (v) => v !== undefined && v !== null;
export const sigOf = (blocks) => { let h = 5381; const s = JSON.stringify((blocks || []).map(({ id, ...b }) => b)); for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + s.length.toString(36); };
const said = (b) => plain(b.content || '').trim(), head = (content, level = 2) => newBlock('heading', { level, content }), para = (content = '') => newBlock('paragraph', { content });
const real = (blocks) => (blocks || []).filter((b) => !(b.type === 'paragraph' && !(b.content || '').trim()));

/** 先攤回一般的區塊：課堂的三格排成一直線、心智圖變成清單、畫布上的字變成段落 */
export function plainForm(note) {
  const blocks = note.blocks || [];
  if (note.type === 'lesson') { const of = (z) => blocks.filter((b) => (b.zone || null) === z).map(({ zone, ...b }) => b), cue = real(of('cue')), sum = real(of('sum')); return [...of(null), ...(cue.length ? [head('重點與提問'), ...cue] : []), ...(sum.length ? [head('總結'), ...sum] : [])]; }
  if (note.type === 'mindmap') return blocks.flatMap((b) => (b.type === 'mindmap' ? outlineBlocks(b.content || '') : [b]));
  if (note.type === 'canvas') return blocks.map(({ from, ...b }) => b);
  if (note.type === 'markdown' && note.markdown && !blocks.length) return mdToBlocks(note.markdown).blocks;
  return blocks;
}
/** 縮排大綱 → 標題與清單。第一行是中心，拿掉（標題已經有了） */
export function outlineBlocks(text) {
  const lines = String(text).split('\n').filter((l) => l.trim()).map((l) => ({ d: Math.floor(/^\s*/.exec(l.replace(/\t/g, '  '))[0].length / 2), s: l.trim().replace(/\s*\{[^}]*\}\s*$/, '') }));
  return lines.slice(1).map(({ d, s }, i, all) => (d <= 1 && all[i + 1]?.d > d ? head(s) : newBlock('bullet', { content: s, indent: Math.max(0, d - 2) })));
}
const lines = (blocks) => flat(blocks).filter((b) => TEXTY.has(b.type)).flatMap((b) => (b.type === 'heading' ? [{ head: true, text: said(b) }] : said(b).split('\n').map((text) => ({ text, b })))).filter((l) => l.text);
const TO = {
  list: (n, bs) => ({ blocks: bs.flatMap((b) => (['paragraph', 'bullet', 'numbered', 'toggle', 'quote'].includes(b.type) ? (b.content || '').split('\n').filter((s) => s.trim()).map((s, i) => ({ ...newBlock('checkbox', { content: s, indent: b.indent || 0 }), ...(i ? {} : { id: b.id }) })) : [b])) }),
  markdown: (n, bs) => ({ blocks: bs, markdown: blocksToMd({ title: '', blocks: bs }).trim() }),
  mindmap: (n, bs) => ({ blocks: [newBlock('mindmap', { content: outlineOf(plain(n.title) || '中心', bs) }), ...bs.filter((b) => !TEXTY.has(b.type) && b.type !== 'divider')] }),
  sheet: (n, bs) => { const t = bs.find((b) => b.type === 'table'); if (t) return { blocks: [t, ...real(bs.filter((b) => b !== t))] }; const rows = lines(bs).filter((l) => !l.head).map((l) => { const m = /^(.{1,24}?)\s*(?:：|:|\t| - )\s*(.*)$/.exec(l.text); return m ? [m[1], m[2]] : [l.text, '']; }); return { blocks: [newBlock('table', { rows: [['項目', '內容'], ...(rows.length ? rows : [['', ''], ['', '']])], header: true }), ...bs.filter((b) => !TEXTY.has(b.type) && b.type !== 'divider')] }; },
  code: (n, bs) => (bs.some((b) => b.type === 'code') ? { blocks: bs } : { blocks: [newBlock('code', { lang: '', content: blocksToText(bs).trim() })] }),
  lesson: (n, bs) => { const heads = bs.filter((b) => b.type === 'heading' && said(b)); return { blocks: [...bs, ...(heads.length ? heads.slice(0, 12).map((b) => newBlock('bullet', { content: `${said(b)}？`, zone: 'cue' })) : [para()].map((b) => ({ ...b, zone: 'cue' }))), { ...para(), zone: 'sum' }] }; },
  canvas: (n, bs) => ({ blocks: bs, canvas: boardFrom(bs, plain(n.title || '')) }),
  ink: (n, bs) => ({ blocks: bs.some((b) => b.type === 'ink') ? bs : [...real(bs), newBlock('ink', { strokes: [], h: 1018, paper: 'line' })] }),
  sticky: (n, bs) => ({ blocks: bs })
};
/** 文字 → 畫布上的便利貼，一段一張，排成幾欄 */
export function boardFrom(blocks, title) {
  const ls = lines(blocks), nodes = [];
  if (title) nodes.push({ id: 'n_title', type: 'text', x: 0, y: -90, w: 640, h: 50, data: { text: title }, style: { fontSize: 34, bold: true } });
  let col = 0, row = 0; for (const l of ls.slice(0, 200)) { if (l.head) { if (row || col) { col = 0; row++; } nodes.push({ id: 'n_h' + nodes.length, type: 'text', x: 0, y: row * 200, w: 640, h: 40, data: { text: l.text }, style: { fontSize: 24, bold: true } }); row += .4; continue; } nodes.push({ id: 'n_' + nodes.length, type: 'sticky', x: col * 200, y: row * 200, w: 180, h: 180, data: { text: l.text }, style: { fill: ['cheese-soft', 'sea-soft', 'matcha-soft', 'taro-soft'][nodes.length % 4] } }); if (++col > 3) { col = 0; row++; } }
  return { nodes, edges: [] };
}
/** 換成 to 之後的欄位。keep：以前當過這種、而且內容沒有改過，就拿原本的回來；fresh＝不管，照現在的內容重排 */
export function convertFields(note, to, { fresh = false } = {}) {
  const own = Object.fromEntries(OWN.filter((k) => has(note[k])).map((k) => [k, note[k]])), forms = { ...(note.forms || {}) }, sig = sigOf(note.blocks), old = forms[to];
  // 從哪一種換來的，就把那一種原本的樣子收好；沒改過內容的話保留更早的那一份來源
  forms[note.type] = { blocks: note.blocks || [], own, sig, as: note.formOf && note.formOf.sig === sig ? note.formOf.from : null };
  const clear = Object.fromEntries(OWN.filter((k) => k !== 'info' && has(note[k])).map((k) => [k, null]));
  // 現在的內容就是由 to 換過來、一個字沒改：原樣還回去
  if (old && !fresh && note.formOf?.from === to && note.formOf.sig === sig) return { type: to, ...clear, ...old.own, blocks: old.blocks, forms, formOf: null, back: true };
  const made = (TO[to] || ((n, bs) => ({ blocks: bs })))(note, plainForm(note)), blocks = made.blocks.length ? made.blocks : [para()];
  return { type: to, ...clear, ...made, blocks, forms, formOf: { from: note.type, sig: sigOf(blocks) } };
}
/** 換回去時，原本那一份還在、但現在的內容改過了：要問人用哪一份 */
export const canRestore = (note, to) => !!note.forms?.[to] && !(note.formOf?.from === to && note.formOf.sig === sigOf(note.blocks));
export const restoreFields = (note, to) => { const old = note.forms[to], next = convertFields(note, to, { fresh: true }); return { ...next, ...Object.fromEntries(OWN.map((k) => [k, old.own[k] ?? null]).filter(([k, v]) => v !== null || has(note[k]))), blocks: old.blocks, formOf: null }; };
