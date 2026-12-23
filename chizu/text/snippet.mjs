// 搜尋結果的片段：挑出最能說明「為什麼找到這份」的一小段原文，並標出該亮起來的字。
import { fold } from './hans.mjs';

const WIDTH = 72, LEAD = 18, MAX_TEXT_HITS = 3, MAX_SPOTS = 240;
const isAscii = (c) => c !== undefined && /[a-z0-9]/.test(c);

// 英文要整個單字才算，「cat」不要亮在 concatenate 中間
function occurrences(f, needle, limit = 40) {
  const out = [], word = isAscii(needle[0]) || isAscii(needle[needle.length - 1]);
  for (let at = f.indexOf(needle); at >= 0 && out.length < limit; at = f.indexOf(needle, at + needle.length)) {
    const end = at + needle.length;
    if (word && ((isAscii(needle[0]) && isAscii(f[at - 1])) || (isAscii(needle[needle.length - 1]) && isAscii(f[end])))) continue;
    out.push([at, end]);
  }
  return out;
}

// 每一組詞先找原本打的字，再找這份文件真正命中的寫法，都沒有才看其他寫法與線索。
function spotsIn(f, groups, used, exact) {
  const out = [];
  exact.forEach((text, i) => { for (const [a, b] of occurrences(f, text)) out.push([a, b, -1 - i]); });
  groups.forEach((g, i) => {
    const order = [g.word, g.forms[used[i]]?.text, ...g.forms.map((x) => x.text)].filter(Boolean);
    let found = [];
    for (const text of new Set(order)) if ((found = occurrences(f, text)).length) break;
    if (!found.length) for (const c of g.cues) found.push(...occurrences(f, c, 3));
    for (const [a, b] of found) out.push([a, b, i]);
  });
  // 重疊的只留最長的
  out.sort((x, y) => x[0] - y[0] || y[1] - x[1]);
  const clean = [];
  for (const s of out) if (!clean.length || s[0] >= clean[clean.length - 1][1]) clean.push(s);
  return clean.slice(0, MAX_SPOTS);
}

// 片段從一句或一行的開頭開始最好讀；太遠就直接從前面幾個字切。
function windowFrom(text, spots) {
  const first = spots[0][0], last = spots[spots.length - 1][1];
  let from = Math.max(0, first - LEAD);
  for (let i = first - 1; i >= Math.max(0, first - LEAD * 1.6); i--) if (/[\n。！？!?；;]/.test(text[i])) { from = i + 1; break; }
  while (from < first && /\s/.test(text[from])) from++;
  let to = Math.min(text.length, Math.max(last, from + WIDTH));
  for (let i = Math.max(last, from + 24); i < to; i++) if (/[\n。！？!?]/.test(text[i])) { to = text[i] === '\n' ? i : i + 1; break; }
  if (/[\udc00-\udfff]/.test(text[from] || '')) from--;                                        // 不要從表情符號中間切開
  if (/[\ud800-\udbff]/.test(text[to - 1] || '')) to++;
  return [from, to];
}

// 「負面」「想像」接在一起時亮成一塊，跳回原文也是整段選起來
function joined(spots) {
  const out = [];
  for (const [a, b] of spots) { const last = out[out.length - 1]; if (last && last[1] === a) last[1] = b; else out.push([a, b]); }
  return out;
}
function hitAt(text, field, spots) {
  const [from, to] = windowFrom(text, spots), head = from > 0 && !/[\n。！？!?；;]\s*$/.test(text.slice(Math.max(0, from - 3), from)) ? '…' : '', tail = to < text.length && !/[\n。！？!?]/.test(text[to - 1] + (text[to] || '')) ? '…' : '';
  const snippet = head + text.slice(from, to).replace(/[\n\t\r]/g, ' ') + tail, shift = head.length - from;
  const marks = joined(spots.filter((s) => s[1] <= to));
  return { field, from: marks[0][0], to: marks[0][1], snippet, marks: marks.map(([a, b]) => [a + shift, b + shift]) };
}

// 選一小段範圍內湊到最多不同詞的位置；第二、三段優先補還沒出現過的詞。
// 貼上一大段來找時，命中的那一塊可能比整個片段還長，所以第一個一定要收（j === i）。
function bestWindows(spots) {
  const out = [], shown = new Set();
  let left = spots;
  while (left.length && out.length < MAX_TEXT_HITS) {
    let best = null, top = -1;
    for (let i = 0; i < left.length; i++) {
      const inside = [], kinds = new Set();
      for (let j = i; j < left.length && (j === i || left[j][1] - left[i][0] <= WIDTH - LEAD); j++) { inside.push(left[j]); kinds.add(left[j][2]); }
      let value = 0;
      for (const k of kinds) value += (shown.has(k) ? 0.2 : 1) * (k < 0 ? 2 : 1);
      if (value > top + 0.001) { top = value; best = inside; }
    }
    if (out.length && ![...best].some((s) => !shown.has(s[2]))) break;
    out.push(best);
    best.forEach((s) => shown.add(s[2]));
    left = left.filter((s) => s[1] <= best[0][0] - WIDTH / 2 || s[0] >= best[best.length - 1][1] + WIDTH / 2);
  }
  return out;
}

export function findHits(doc, groups, used, exact) {
  const hits = [], title = joined(spotsIn(fold(doc.title), groups, used, exact));
  if (title.length) hits.push({ field: 'title', from: title[0][0], to: title[0][1], snippet: doc.title, marks: title });
  for (const tag of doc.tags) {
    const s = joined(spotsIn(fold(tag), groups, used, exact));
    if (s.length) hits.push({ field: 'tags', from: s[0][0], to: s[0][1], snippet: tag, marks: s });
  }
  for (const w of bestWindows(spotsIn(fold(doc.text), groups, used, exact))) hits.push(hitAt(doc.text, 'text', w));
  return hits;
}
