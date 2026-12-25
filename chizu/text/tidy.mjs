// 排版：只動空格、標點和清單格式，不換任何一個字。在裝置上就能做，不用模型。
//   tidyText('使用iPhone拍照,很清楚')  → '使用 iPhone 拍照，很清楚'
//   tidyBlocks(blocks)               → { blocks, n }　n 是動了幾處
// 程式碼、連結、公式、標籤、[[筆記連結]] 原樣留著：改了就連不到了。
import { inlineTokens, tokensToInline, newBlock } from '../fmt/blocks.mjs';

const H = '\\u3400-\\u9fff\\uf900-\\ufaff', FULL = { ',': '，', ';': '；', ':': '：', '!': '！', '?': '？' };
const RULES = [
  [/[ \t\u00a0]{2,}/g, ' '],
  [new RegExp(`"([^"\\n]*[${H}][^"\\n]*)"`, 'g'), '「$1」'],
  [new RegExp(`([${H}」』）》】])\\s*(?:\\.{3,}|。{2,}|…+)`, 'g'), '$1……'],
  [new RegExp(`([${H}」』）》】])[ ]*([,;:!?])[ ]*(?=$|[${H}「『（《【A-Za-z0-9])`, 'g'), (_, a, p) => a + FULL[p]],
  [new RegExp(`([${H}」』）》】])[ ]*([!?])`, 'g'), (_, a, p) => a + FULL[p]],
  [new RegExp(`([${H}」』）》】])\\.(?=$|\\s|[${H}])`, 'g'), '$1。'],
  [new RegExp(`\\(([^()\\n]*[${H}][^()\\n]*)\\)`, 'g'), '（$1）'],
  // 中文和英文之間空一格。只有數字的不動（12月25日、3點），這樣才像平常寫的
  [new RegExp(`([${H}]?)([A-Za-z0-9][A-Za-z0-9+#&'’/_.-]*)(?=([${H}]?))`, 'g'), (m, a, w, b) => (/[A-Za-z]/.test(w) ? `${a}${a ? ' ' : ''}${w}${b ? ' ' : ''}` : m)],
  [/[ \t]+(?=[，。！？；：、）」』》】])/g, ''],
  [/([，。！？；：、（「『《【])[ \t]+/g, '$1']
];
export const tidyText = (s) => RULES.reduce((t, [re, to]) => t.replace(re, to), String(s));

const KEEP = new Set(['code', 'math', 'wiki', 'tag', 'ref', 'link', 'url', 'image', 'html', 'footnote']);
const soft = (l, last) => l.map((t, i) => (KEEP.has(t.t) ? t : t.children ? { ...t, children: soft(t.children) } : t.t === 'text' ? { ...t, text: ((s) => (last && i === l.length - 1 ? s.replace(/[ \t]+$/, '') : s))(tidyText(t.text)) } : t));
export function tidyInline(content) {
  if (!content || !content.trim()) return content || ''; const tokens = inlineTokens(content), next = tokensToInline(soft(tokens, true));
  return next === tokensToInline(tokens) ? content : next;                          // 只是寫法不同、內容一樣就不算改
}

const MARK = [[/^\s*[-*•‧・–▪●○]\s+(?=\S)/, 'bullet'], [/^\s*[•‧・▪●]\s*(?=\S)/, 'bullet'], [/^\s*(?:\[\s?\]|□|☐)\s*(?=\S)/, 'checkbox'], [/^\s*(?:\[[xX]\]|☑|✅|✔️?)\s*(?=\S)/, 'checked']], NUM = /^\s*(\d{1,2})\s*[.、)）]\s*(?=\S)/, blank = (b) => b?.type === 'paragraph' && !(b.content || '').trim();
const TEXTY = new Set(['paragraph', 'heading', 'quote', 'callout', 'checkbox', 'bullet', 'numbered', 'toggle']);
export function tidyBlocks(list) {
  let n = 0; const out = [], src = [];
  // 一段裡面換行寫成清單的，先拆開
  for (const b of list || []) { const lines = b.type === 'paragraph' ? (b.content || '').split('\n') : []; if (lines.length > 1 && lines.filter((l) => MARK.some(([re]) => re.test(l)) || NUM.test(l)).length >= 2) { lines.forEach((content, i) => src.push(i ? newBlock('paragraph', { content, ...(b.indent && { indent: b.indent }) }) : { ...b, content })); n++; } else src.push(b); }
  const numbered = (i) => { const at = (j) => (src[j]?.type === 'paragraph' ? +(NUM.exec(src[j].content || '')?.[1] || 0) : 0), v = at(i); return v > 0 && (at(i + 1) === v + 1 || at(i - 1) === v - 1); };
  src.forEach((b, i) => {
    if (b.type === 'columns') { const cols = b.cols.map((c) => { const r = tidyBlocks(c.blocks); n += r.n; return { ...c, blocks: r.blocks }; }); out.push({ ...b, cols }); return; }
    if (blank(b)) { if (!out.length || blank(out.at(-1))) { n++; return; } out.push(b); return; }
    if (!TEXTY.has(b.type) || typeof b.content !== 'string') { out.push(b); return; }
    let x = b; if (b.type === 'paragraph') {
      const hit = MARK.find(([re]) => re.test(b.content)); if (hit) x = { ...b, type: hit[1] === 'checked' ? 'checkbox' : hit[1], content: b.content.replace(hit[0], ''), ...(hit[1] !== 'bullet' && { checked: hit[1] === 'checked' }) };
      else if (numbered(i)) x = { ...b, type: 'numbered', content: b.content.replace(NUM, '') };
      else { const m = /^\s*(#{1,4})\s+(\S.*)$/.exec(b.content) || /^\s*()\*\*([^*\n]{1,24})\*\*[：:]?\s*$/.exec(b.content), after = src.slice(i + 1).find((k) => !blank(k)); if (m && after && after.type !== 'heading') x = { ...b, type: 'heading', level: m[1].length || 2, content: m[2].replace(/[：:]$/, '') }; }
    }
    const content = tidyInline(x.content); if (x !== b || content !== b.content) n++; out.push(content === x.content ? x : { ...x, content });
  });
  while (out.length > 1 && blank(out.at(-1))) { out.pop(); n++; }
  return { blocks: out.length ? out : list || [], n };
}
