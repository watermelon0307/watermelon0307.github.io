// 圖上的一句話常常被折成兩行。照行讀會把日期和事情拆開，所以先把折行接回來。
const ENDS = /[。！？!?；;：:]\s*$/;
const LIST =
  /^\s*(?:[-•‧·▪●○◦□☐✓✔*]|\d{1,2}\s*[.、)）:：/／月-]|[（(][一二三四五六七八九十\d]{1,2}[)）]|[一二三四五六七八九十]{1,2}、|(?:星期|週|周|禮拜)[一二三四五六日天]|[今明後][天晚早]|(?:上午|下午|早上|中午|晚上|凌晨)|[^\s，。]{1,5}[：:])/;
const DATE_END =
  /(?:\d{1,2}\s*[日號号]|\d{1,2}\s*[/／]\s*\d{1,2})\s*(?:[（(](?:星期|週|周)?[一二三四五六日天][)）])?\s*$/;
const TIME_START = /^\s*(?:上午|下午|早上|中午|晚上|凌晨|\d{1,2}\s*[:：點点])/;
const CELLS = /\u3000/; // 引擎用全形空白隔開表格的欄
const LATIN_END = /[A-Za-z0-9,.)%'"”’]\s*$/;
const OPEN_END = /(?:,|\b(?:a|an|the|and|or|of|to|for|with|in|on|at|by|from|is|are|be))\s*$/i;
const right = (r) => r.box.x + r.box.w;

function follows(a, b, rows) {
  if (!b.text.trim() || ENDS.test(a.text)) return false;
  if (DATE_END.test(a.text) && TIME_START.test(b.text)) return true;
  if (!a.box || !b.box || LIST.test(b.text) || CELLS.test(a.text + b.text)) return false;
  if (LATIN_END.test(a.text) && /^\s*[A-Z]/.test(b.text) && !OPEN_END.test(a.text)) return false; // 英文折行很少剛好從大寫開始
  const h = Math.min(a.box.h, b.box.h);
  if (a.box.w < h * 13) return false; // 很短的一行是清單、招牌、字幕，不是折行
  if (Math.max(a.box.h, b.box.h) > h * 1.4) return false; // 標題和內文的字不一樣大
  const gap = b.box.y - a.box.y - a.box.h;
  const indent = a.box.x - b.box.x; // 段落第一行可以縮兩個字
  if (gap < -h * 0.5 || gap > h * 1.3 || indent < -h * 0.8 || indent > h * 2.6) return false;
  const column = rows.filter((r) => r.box && Math.abs(r.box.x - b.box.x) < h * 2.6);
  return right(a) > Math.max(...column.map(right)) - h * 2.2; // 上一行寫到底了，才是折行
}
const glue = (a, b) => (LATIN_END.test(a) && /^\s*[A-Za-z0-9(“"'$]/.test(b) ? ' ' : '');
const bare = (s) => String(s).replace(/\s/g, '');

/** 文字 → 接回折行的文字。lines 是 readText 給的（有位置）；文字被改過、對不起來時只看字判斷 */
export function unwrap(text, lines) {
  const known = lines?.length && bare(lines.map((l) => l.text).join('')) === bare(text);
  const rows = known
    ? lines
    : String(text)
        .split('\n')
        .map((t) => ({ text: t }));
  const out = [];
  rows.forEach((r, i) => {
    if (i && follows(rows[i - 1], r, rows))
      out[out.length - 1] = out.at(-1).trimEnd() + glue(out.at(-1), r.text) + r.text.trim();
    else out.push(r.text);
  });
  return out.join('\n');
}
