// 把純文字看成一行一行的結構（標題、清單、核取方塊、表格、程式碼…）。
// 標題、摘要、抽待辦、抽名詞解釋都要先知道「這一行是什麼」，所以集中在這裡，位置一律對回原文。

const FENCE = /^\s*(```|~~~)/;
const HEADING = /^\s{0,3}(#{1,6})\s+/;
const TODO = /^(\s*)(?:[-*+•・]\s*)?\[( |x|X|v|V|✓|✔)\]\s*/;
const TODO_BOX = /^(\s*)([☐□▢◻⬜☑✅✔✓☒])\uFE0F?\s*/;
const BULLET = /^(\s*)(?:[-*+–—]\s+|[•·・‧●○◦▪▸►➤■◆◇★☆]\s*)/;
const NUMBERED = /^(\s*)(?:[（(]?\d{1,3}(?:[)）、]\s*|[.．](?=\D|$)\s*)|[（(][一二三四五六七八九十]{1,3}[)）]\s*|[一二三四五六七八九十]{1,3}[、.．]\s*|[①-⑳]\s*)/;
const QUOTE = /^\s*>\s?/;
const TABLE = /^\s*\|.*\|\s*$/;
const TABLE_RULE = /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const RULE = /^\s*(?:-{3,}|\*{3,}|_{3,}|[═─—]{2,}|={3,})\s*$/;

// 「\|」是儲存格裡的直線，不是分隔；先換成不會出現的字再切
const cellsOf = (line) => line.trim().replace(/\\\|/g, '\0').replace(/^\||\|$/g, '').split('|').map((c) => c.replace(/\0/g, '|').trim());

function classify(line) {
  let m;
  if (!line.trim()) return { kind: 'blank' };
  if ((m = HEADING.exec(line))) return { kind: 'heading', skip: m[0].length, level: m[1].length };
  if (TABLE_RULE.test(line) && line.includes('|')) return { kind: 'tablerule' };
  if (RULE.test(line)) return { kind: 'rule' };
  if ((m = TODO.exec(line))) return { kind: 'todo', skip: m[0].length, indent: m[1].length, checked: m[2] !== ' ' };
  if ((m = TODO_BOX.exec(line))) return { kind: 'todo', skip: m[0].length, indent: m[1].length, checked: '☑✅✔✓☒'.includes(m[2]) };
  if (TABLE.test(line)) return { kind: 'table' };
  if ((m = NUMBERED.exec(line)) && line.length > m[0].length) return { kind: 'number', skip: m[0].length, indent: m[1].length };
  if ((m = BULLET.exec(line)) && line.length > m[0].length) return { kind: 'bullet', skip: m[0].length, indent: m[1].length };
  if ((m = QUOTE.exec(line))) return { kind: 'quote', skip: m[0].length };
  return { kind: 'text', skip: /^\s*/.exec(line)[0].length };
}

// 從試算表貼過來的是用 tab 分欄，連續兩行以上、欄數相同才當成表格。
function markTabTables(lines) {
  for (let i = 0; i < lines.length; i++) {
    const n = lines[i].kind === 'text' ? lines[i].raw.split('\t').length : 0;
    if (n < 2) continue;
    let j = i;
    while (j < lines.length && lines[j].kind === 'text' && lines[j].raw.split('\t').length === n) j++;
    if (j - i > 1) for (let k = i; k < j; k++) { lines[k].kind = 'table'; lines[k].cells = lines[k].raw.split('\t').map((c) => c.trim()); }
    i = j;
  }
}

// → [{ kind, from, to, start, content, raw, indent, level?, checked?, cells? }]；from–to 是整行，start 是去掉記號後的內容起點
export function parseLines(text) {
  const src = String(text ?? ''), out = [];
  let pos = 0, fence = null, meta = /^---\s*\n[\s\S]*?\n---\s*(?:\n|$)/.test(src);
  for (const rawLine of src.split('\n')) {
    const raw = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    const from = pos, to = pos + raw.length;
    pos += rawLine.length + 1;
    let info;
    const f = FENCE.exec(raw);
    if (meta) { info = { kind: 'meta' }; if (from > 0 && /^---\s*$/.test(raw)) meta = false; }
    else if (fence) { info = { kind: 'code' }; if (f && f[1] === fence) fence = null; }
    else if (f) { info = { kind: 'code' }; fence = f[1]; }
    else info = classify(raw);
    const start = from + (info.skip || 0);
    const line = { kind: info.kind, from, to, start, content: raw.slice(info.skip || 0), raw, indent: info.indent || 0 };
    if (info.level) line.level = info.level;
    if (info.checked !== undefined) line.checked = info.checked;
    if (info.kind === 'table') line.cells = cellsOf(raw);
    out.push(line);
  }
  markTabTables(out);
  return out;
}

export const isListKind = (k) => k === 'bullet' || k === 'number' || k === 'todo';

// 去掉行內 Markdown 記號，只留讀得到的字（給標題、摘要、待辦名稱這類「顯示用」的文字）。
export function plain(text) {
  return String(text ?? '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[\[([^\]|#]*)(?:#([^\]|]*))?(?:\|([^\]]*))?\]\]/g, (_, name, head, alias) => alias || name || head || '')
    .replace(/\[([^\]]+)\]\((?:[^()\s]|\([^()]*\))*(?:\s+"[^"]*")?\)/g, '$1')
    .replace(/\[([^\]]+)\]\{[^}]*\}/g, '$1')
    .replace(/\(\(b_[\w-]+\)\)/g, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(\*\*|__)(\S(?:[\s\S]*?\S)?)\1/g, '$2')
    .replace(/(^|[^\w*])\*(\S(?:[^*]*?\S)?)\*(?!\w)/g, '$1$2')
    .replace(/~~(\S(?:[\s\S]*?\S)?)~~/g, '$1')
    .replace(/==(\S(?:[\s\S]*?\S)?)==/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .trim();
}
