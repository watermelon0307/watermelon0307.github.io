// 區塊（筆記內容）的共用工具：建立、走訪、取純文字、編號、摺疊、複製。純函式。
//
//   newBlock(type, fields)          新區塊，欄位有預設值
//   toBlocks(陣列)                  外來的 JSON、AI 給的內容 → 一定能用的區塊
//   walk(blocks, fn)                走過每一個區塊（含分欄裡面的）
//   blocksToText(blocks, opts)      看得到的純文字（搜尋、字數、預覽）
//   inlineTokens(content)           行內 Markdown → token（規則在 inline.mjs 開頭）
//   tokensToInline(tokens)          反過來
//   listNumbers(blocks)             有編號清單每一項是第幾
//   hiddenIds(blocks)               收起的摺疊、標題底下該藏起來的區塊
//   outline(blocks)                 標題大綱
//   cloneBlocks(blocks)             複製一份並換新代號（區塊引用一起改）
//   mapAssets(blocks, fn)           把 asset:檔名 換成 blobId 或網址
import { randomId, isSafeHref, isSafeSrc } from './chars.mjs';
import { inlineTokens, inlineText, tokensText } from './inline.mjs';
import { tokensToInline, inlineRuns, sameInline } from './inline-write.mjs';

export { inlineTokens, inlineText, tokensText, tokensToInline, inlineRuns, sameInline };

export const MAX_INDENT = 6;
export const TONES = ['note', 'tip', 'warn', 'idea', 'quote'];
export const newBlockId = () => 'b_' + randomId(8);

// 每次都給新的物件，不然兩個區塊會共用同一個陣列
const DEFAULTS = {
  paragraph: () => ({}),
  heading: () => ({ level: 2 }),
  quote: () => ({}),
  callout: () => ({ tone: 'note' }),
  divider: () => ({}),
  checkbox: () => ({ checked: false }),
  bullet: () => ({}),
  numbered: () => ({}),
  toggle: () => ({ open: true }),
  code: () => ({ lang: '' }),
  terminal: () => ({}),
  json: () => ({}),
  math: () => ({}),
  calc: () => ({}),
  table: () => ({ rows: [['', ''], ['', '']], header: true, align: [], widths: [] }),
  image: () => ({ caption: '', w: 100 }),
  gallery: () => ({ items: [], layout: 'grid' }),
  audio: () => ({ title: '', marks: [] }),
  video: () => ({ title: '', marks: [] }),
  file: () => ({ name: '', size: 0, mime: '' }),
  embed: () => ({ url: '', h: 360 }),
  ref: () => ({ to: null, view: 'card' }),
  synced: () => ({ to: null, blockId: null }),
  dataview: () => ({ source: {}, view: 'table' }),
  chart: () => ({ chartType: 'bar', data: [] }),
  mindmap: () => ({}),
  diagram: () => ({}),
  button: () => ({ label: '', action: null }),
  poll: () => ({ question: '', options: [] }),
  form: () => ({ formId: null }),
  timer: () => ({ seconds: 300 }),
  ai: () => ({ mode: 'summary', prompt: '', result: '' }),
  ink: () => ({ strokes: [], h: 240 }),
  model3d: () => ({ blobId: null }),
  columns: () => ({ cols: [{ w: 50, blocks: [] }, { w: 50, blocks: [] }] }),
  raw: () => ({ format: '' })
};
export const BLOCK_TYPES = Object.keys(DEFAULTS);
export const isBlockType = (t) => Object.prototype.hasOwnProperty.call(DEFAULTS, t);

// content 是行內 Markdown 的類型（可以上粗體、連結）；其餘的 content 是原樣文字
export const RICH_TYPES = new Set(['paragraph', 'heading', 'quote', 'callout', 'checkbox', 'bullet', 'numbered', 'toggle']);
export const LIST_TYPES = new Set(['checkbox', 'bullet', 'numbered', 'toggle']);

const clamp = (n, lo, hi, dflt) => (Number.isFinite(+n) ? Math.min(hi, Math.max(lo, Math.round(+n))) : dflt);

// 不認得的 type 收成 raw（原文保留），不讓整份筆記打不開
export function newBlock(type, fields = {}) {
  if (!isBlockType(type)) {
    const { id, indent, content, ...rest } = fields || {};
    if (/^ext\.[a-z0-9.-]+$/.test(type)) return { ...rest, id: id || newBlockId(), type, content: str(content), indent: clamp(indent, 0, MAX_INDENT, 0) };   // 外掛的區塊原樣留著，裝回來就能再用
    return newBlock('raw', { id, indent, format: String(type || ''), content: typeof content === 'string' && !Object.keys(rest).length ? content : JSON.stringify({ type, content, ...rest }) });
  }
  const b = { id: '', type, content: '', indent: 0, ...DEFAULTS[type]() };
  for (const [k, v] of Object.entries(fields || {})) if (v !== undefined) b[k] = v;
  b.id = b.id || newBlockId();
  b.type = type;
  b.content = String(b.content ?? '');
  b.indent = clamp(b.indent, 0, MAX_INDENT, 0);
  SHAPE[type]?.(b);
  if (b.url || b.href) dropBadUrls(b);
  return b;
}
// 會執行程式的網址（javascript: 之類）不收，畫面那邊就不用每個地方都檢查
function dropBadUrls(b) {
  const ok = b.type === 'embed' ? isSafeHref : b.type === 'file' ? (u) => isSafeHref(u) || /^data:/i.test(u) : isSafeSrc;      // 附件只會被下載，data: 可以
  if (b.url && !ok(b.url)) b.url = '';
  if (b.href && !isSafeHref(b.href)) b.href = '';
}

// 匯入檔與 AI 產生的區塊常常缺欄位或型別不對，整理成畫面可以放心用的形狀
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' ? v : v == null || typeof v === 'object' ? '' : String(v));
const list = (v) => (Array.isArray(v) ? v : []);
const strings = (b, ...keys) => { for (const k of keys) if (typeof b[k] !== 'string') b[k] = str(b[k]); };
const media = (b) => { strings(b, 'title'); b.marks = list(b.marks).filter(isObj); };
const SHAPE = {
  heading: (b) => { b.level = clamp(b.level, 1, 6, 2); },
  callout: (b) => { if (!TONES.includes(b.tone)) b.tone = 'note'; },
  checkbox: (b) => { b.checked = b.checked === true || b.checked === 'true'; },
  toggle: (b) => { b.open = b.open !== false; },
  code: (b) => strings(b, 'lang'),
  table: (b) => {
    const rows = list(b.rows).map((r) => (Array.isArray(r) ? r : isObj(r) ? Object.values(r) : [r]).map(str)), width = Math.max(1, ...rows.map((r) => r.length));
    b.rows = rows.length ? rows.map((r) => (r.length < width ? [...r, ...Array(width - r.length).fill('')] : r)) : [Array(width).fill('')];
    b.header = b.header !== false;
    b.align = list(b.align).map((a) => (a === 'left' || a === 'center' || a === 'right' ? a : null));
    b.widths = list(b.widths).map((w) => (+w > 0 ? +w : 0));
  },
  image: (b) => { strings(b, 'caption'); b.w = clamp(b.w, 5, 100, 100); },
  gallery: (b) => { b.items = list(b.items).map((x) => (typeof x === 'string' ? { url: x, caption: '' } : x)).filter(isObj).map((x) => (x.url && !isSafeSrc(x.url) ? { ...x, url: '' } : x)); },
  audio: media, video: media,
  file: (b) => { strings(b, 'name', 'mime'); b.size = Math.max(0, +b.size || 0); },
  embed: (b) => { strings(b, 'url'); b.h = clamp(b.h, 40, 4000, 360); },
  dataview: (b) => { if (!isObj(b.source)) b.source = {}; },
  chart: (b) => { if (!isObj(b.data)) b.data = list(b.data); },
  button: (b) => { strings(b, 'label'); if (!isObj(b.action) || typeof b.action.tool !== 'string') b.action = null; },
  poll: (b) => { strings(b, 'question'); b.options = list(b.options).map((o) => (isObj(o) ? { ...o, text: str(o.text), votes: Math.max(0, +o.votes || 0) } : { text: str(o), votes: 0 })); },
  timer: (b) => { b.seconds = Math.max(0, Math.round(+b.seconds) || 0); },
  ai: (b) => strings(b, 'mode', 'prompt', 'result'),
  ink: (b) => { b.strokes = list(b.strokes); b.h = clamp(b.h, 40, 8000, 240); },
  columns: (b) => {
    const cols = list(b.cols).filter(isObj);
    b.cols = (cols.length ? cols : [{}, {}]).map((c, _, all) => ({ ...c, w: +c.w > 0 ? +c.w : Math.round(100 / all.length), blocks: list(c.blocks).every(known) ? list(c.blocks) : toBlocks(c.blocks) }));
  },
  raw: (b) => strings(b, 'format')
};
const known = (b) => isObj(b) && isBlockType(b.type) && typeof b.id === 'string' && b.id !== '';

// 任何來源的陣列 → 一定能用的區塊：字串當成段落、缺的欄位補上、重複的代號換新
export function toBlocks(value) {
  const seen = new Set(), out = [];
  for (const x of list(value)) {
    const deep = isObj(x) && x.type === 'columns' ? { ...x, cols: list(x.cols).filter(isObj).map((c) => ({ ...c, blocks: toBlocks(c.blocks) })) } : x;
    const b = typeof x === 'string' ? newBlock('paragraph', { content: x }) : isObj(x) ? newBlock(x.type || 'paragraph', deep) : null;
    if (!b) continue;
    if (!known(x) || seen.has(b.id)) b.id = newBlockId();
    seen.add(b.id);
    out.push(b);
  }
  return out;
}

// fn(block, { index, list, parent, col, depth })；回 false 不進分欄裡面，回 'stop' 整個停下來。
export function walk(blocks, fn, parent = null, col = -1, depth = 0) {
  const list = blocks || [];
  for (let index = 0; index < list.length; index++) {
    const b = list[index], r = fn(b, { index, list, parent, col, depth });
    if (r === 'stop') return false;
    if (r === false || b.type !== 'columns') continue;
    for (let c = 0; c < (b.cols || []).length; c++) if (!walk(b.cols[c].blocks, fn, b, c, depth + 1)) return false;
  }
  return true;
}

// ── 純文字 ──

const stripTags = (s) => s.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1\s*>|<[^>]*>/gi, ' ').replace(/[ \t]+/g, ' ').trim();
const FOOT_DEF = /^\[\^[^\s[\]^]+\]:[ \t]*/, UNSEEN = /^\s*(?:%%[\s\S]*%%|\[(?:\\.|[^[\]\\])+\]:[ \t]*\S+.*)\s*$/;      // 註解、連結定義本來就不會顯示
function ownText(b) {
  if (RICH_TYPES.has(b.type)) return inlineText(FOOT_DEF.test(b.content) ? b.content.replace(FOOT_DEF, '') : b.content);
  switch (b.type) {
    case 'code': case 'terminal': case 'json': case 'math': case 'calc': case 'mindmap': case 'diagram': return b.content || '';
    case 'table': return (b.rows || []).map((r) => r.map((c) => inlineText(c).replace(/\s*\n\s*/g, ' ')).join('\t')).join('\n');
    case 'image': return inlineText(b.caption);
    case 'gallery': return (b.items || []).map((x) => inlineText(x.caption)).filter(Boolean).join('\n');
    case 'audio': case 'video': return [b.title, ...(b.marks || []).map((m) => m.text)].filter(Boolean).join('\n');
    case 'file': return b.name || '';
    case 'button': return b.label || '';
    case 'poll': return [b.question, ...(b.options || []).map((o) => o.text)].filter(Boolean).join('\n');
    case 'ai': return b.result || '';
    case 'embed': return b.title || '';
    case 'raw': return UNSEEN.test(b.content || '') ? '' : /html/i.test(b.format || '') ? stripTags(b.content || '') : b.content || '';
    default: return '';
  }
}

// opts.markers：加上「1.」「•」「☐」與縮排，給人看的；不給就只有內容。opts.sep：區塊之間接什麼（預設換行）
export function blocksToText(blocks, { markers = false, sep = '\n' } = {}) {
  const out = [], nums = markers ? listNumbers(blocks) : null;
  walk(blocks, (b) => {
    if (b.type === 'columns') return;
    const text = ownText(b);
    if (!text && !(markers && LIST_TYPES.has(b.type))) return;
    if (!markers) { out.push(text); return; }
    const mark = { bullet: '• ', numbered: (nums.get(b.id) || 1) + '. ', checkbox: b.checked ? '☑ ' : '☐ ', toggle: '▸ ' }[b.type] || '';
    const pad = '  '.repeat(b.indent || 0);
    out.push(pad + (mark + text).replace(/\n/g, '\n' + pad));
  });
  return out.join(sep);
}

// ── 清單編號、摺疊、大綱 ──

// 同一層連續的編號往下數；中間隔了別種區塊就重新開始，除非那一項自己寫了 start
export function listNumbers(blocks) {
  const out = new Map();
  const run = (list) => {
    let counts = [];
    for (const b of list || []) {
      const d = b.indent || 0;
      if (b.type === 'numbered') { counts.length = d + 1; counts[d] = b.start != null ? +b.start : (counts[d] ?? 0) + 1; out.set(b.id, counts[d]); }
      else counts = counts.slice(0, d);
      if (b.type === 'columns') for (const c of b.cols || []) run(c.blocks);
    }
  };
  run(blocks);
  return out;
}

// 這個區塊的「裡面」到第幾個為止（不含）：縮排更深的都算
export function childEnd(blocks, i) {
  const d = blocks[i].indent || 0;
  let j = i + 1;
  while (j < blocks.length && (blocks[j].indent || 0) > d) j++;
  return j;
}
export function hiddenIds(blocks) {
  const out = new Set();
  const run = (list) => {
    for (let i = 0; i < (list || []).length; i++) {
      const b = list[i];
      let end = i;
      if (b.type === 'toggle' && b.open === false) end = childEnd(list, i);
      else if (b.type === 'heading' && b.folded) for (end = i + 1; end < list.length && !((list[end].type === 'heading' && list[end].level <= b.level) || (list[end].indent || 0) < (b.indent || 0)); end++);
      for (let j = i + 1; j < end; j++) out.add(list[j].id);
      if (b.type === 'columns') for (const c of b.cols || []) run(c.blocks);
    }
  };
  run(blocks);
  return out;
}
export function outline(blocks) {
  const out = [];
  walk(blocks, (b) => { if (b.type === 'heading') out.push({ id: b.id, level: b.level, text: inlineText(b.content).replace(/\s*\n\s*/g, ' ') }); });
  return out;
}

// ── 複製、附件 ──

const copyValue = (v) => (Array.isArray(v) ? v.map(copyValue) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copyValue(x)])) : v);

export function cloneBlocks(blocks) {
  const ids = new Map(), out = copyValue(blocks || []);
  walk(out, (b) => { const id = newBlockId(); ids.set(b.id, id); b.id = id; });
  const swap = (s) => (typeof s === 'string' && s.includes('((b_') ? s.replace(/\(\((b_[A-Za-z0-9_-]{1,64})\)\)/g, (all, id) => (ids.has(id) ? `((${ids.get(id)}))` : all)) : s);
  walk(out, (b) => { if (RICH_TYPES.has(b.type)) b.content = swap(b.content); else if (b.type === 'table') b.rows = b.rows.map((r) => r.map(swap)); });
  return out;
}

// 匯入的圖片、附件一開始寫成 url:'asset:檔名'；存進 blob 之後用這個換掉。
// fn(檔名, 區塊或相簿項目) 回 blobId 字串、{ blobId }、{ url }，或 null（找不到，保留原樣）
export function mapAssets(blocks, fn) {
  const one = (x) => {
    if (typeof x.url !== 'string' || !x.url.startsWith('asset:')) return x;
    const got = fn(x.url.slice(6), x);
    if (!got) return x;
    const { url, ...rest } = x;
    return typeof got === 'string' ? { ...rest, blobId: got } : { ...rest, ...got };
  };
  return (blocks || []).map((b) => {
    if (b.type === 'columns') return { ...b, cols: b.cols.map((c) => ({ ...c, blocks: mapAssets(c.blocks, fn) })) };
    if (b.type === 'gallery') return { ...b, items: (b.items || []).map(one) };
    return one(b);
  });
}
