// 搜尋的索引詞怎麼切：中日韓文字取相鄰兩個字，英文數字取整個單字。加入索引和查詢用同一套切法，才對得起來。
// 傳進來的文字都要先折疊過（見 hans.mjs）。

const SEP = 0, WORD = 1, CJK = 2;
const CLASS = new Uint8Array(65536);
for (let c = 0; c < 0x2e80; c++) if (/[\p{L}\p{N}]/u.test(String.fromCharCode(c))) CLASS[c] = WORD;
for (const [a, b] of [[0x3005, 0x3007], [0x3041, 0x3096], [0x30a1, 0x30fa], [0x30fc, 0x30fe], [0x3105, 0x312f], [0x3400, 0x4dbf], [0x4e00, 0x9fff], [0xac00, 0xd7a3], [0xd800, 0xdfff], [0xf900, 0xfaff]]) for (let c = a; c <= b; c++) CLASS[c] = CJK; // 代理對也算：剛好兩個單位一個字，表情符號因此也搜得到

export const END = '\0'; // 一段文字的最後一個字補這個當第二個字，查單一個字時才不會漏掉它
const MAX_LEN = 32;      // 再長多半是金鑰、雜湊、網址參數，收進來只會撐大索引

// 每個索引詞呼叫一次 fn(詞, 是不是英文數字單字)
export function eachTerm(f, fn, pair) {
  const n = f.length;
  let digits = false;
  for (let i = 0; i < n;) {
    const c = CLASS[f.charCodeAt(i)];
    if (c === SEP) { i++; continue; }
    let j = i + 1;
    while (j < n && CLASS[f.charCodeAt(j)] === c) j++;
    // 批次建立內文索引時，可直接使用兩個字元碼。和字串版一樣，要保留尾端的空字元。
    if (c === CJK && pair) {
      for (let k = i; k < j; k++) pair(f.charCodeAt(k), k + 1 < j ? f.charCodeAt(k + 1) : 0);
    } else if (c === CJK) for (let k = i; k < j; k++) fn(k + 1 < j ? f.substr(k, 2) : f[k] + END, false);
    else {
      const w = f.slice(i, j), next = f[j];
      if (w.length <= MAX_LEN) fn(w, true);
      if ((next === '+' && f[j + 1] === '+') || (next === '#' && w.length === 1)) fn(w + (next === '#' ? '#' : '++'), true); // C++、C#
      if ((next === '-' || next === ',') && f.charCodeAt(j - 1) < 58 && f.charCodeAt(j + 1) < 58) digits = true;
    }
    i = j;
  }
  // 0912-345-678、38,420：連起來打也要找得到
  if (digits) for (const m of f.matchAll(/\d{1,4}(?:[-,]\d{2,4})+/g)) fn(m[0].replace(/[-,]/g, ''), true);
}

// 一個詞或一串字 → 查詢條件 { keys:[要同時有的索引詞], head?:單一個字, text, weight, sure }；切不出東西回 null。
// sure＝索引查到就等於真的出現；不是 sure 的要再打開原文確認有沒有連在一起。
export function formOf(text, weight = 1) {
  if (text.length === 1 && CLASS[text.charCodeAt(0)] === CJK) return { head: text, keys: [], text, weight, sure: true };
  const keys = new Set();
  eachTerm(text, (key) => { if (key[1] !== END) keys.add(key); }); // 收尾記號不能要求：原文那個字後面可能還接著別的字
  return keys.size ? { keys: [...keys], text, weight, sure: keys.size === 1 && keys.has(text) } : null;
}
