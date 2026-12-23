// 一頁前後兩份文字差在哪裡。變動提醒和「檢查原文」共用。
const numbers = (s) => s.replace(/[\d,.:]+/g, '0'), clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
/** 前後兩份文字差在哪裡 → { added:[], removed:[], summary } 或 null（沒有差別）。words：只在意這些字；loose：只有數字變的不算 */
export async function compare(before, after, { words = [], loose = true } = {}) {
  const { diffLines } = await import('../../text/diff.mjs'), d = diffLines(before, after), pick = (op) => d.filter((x) => x.op === op).flatMap((x) => x.text.split('\n')).map((x) => x.trim()).filter(Boolean); let added = pick('add'), removed = pick('del');
  if (loose) { const a = new Set(added.map(numbers)), r = new Set(removed.map(numbers)); added = added.filter((x) => !r.has(numbers(x))); removed = removed.filter((x) => !a.has(numbers(x))); }
  if (words.length) { const hit = (x) => words.some((w) => x.toLowerCase().includes(w.toLowerCase())); added = added.filter(hit); removed = removed.filter(hit); } if (!added.length && !removed.length) return null;
  return { added, removed, summary: [added.length && `多了：${clip(added.join(' '), 90)}`, removed.length && `少了：${clip(removed.join(' '), 60)}`].filter(Boolean).join('\n') };
}
