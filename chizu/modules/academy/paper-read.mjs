// 把考卷的文字切成一題一題。題號要照順序往上數才算，內文裡的年份、數量才不會被當成題號。
const NO = /^\s*(?:第\s*)?[(（【]?\s*(\d{1,3})\s*(?:[.．、:：)）】]|題[:：、.．]?|(?=\s\S))\s*/;
/** → [{ no, text }]；切不出來回空陣列 */
export function splitPaper(text) {
  const out = []; let cur = null, last = 0;
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim(); if (!line) continue; const m = line.match(NO), n = m ? +m[1] : 0, clear = m && /[.．、:：)）】題]/.test(m[0]);
    const next = m && line.length > m[0].length && (clear ? !last || (n > last && n <= last + 5) || (n === 1 && last > 1) : n === last + 1);
    if (next) { cur = { no: n, text: line.slice(m[0].length) }; out.push(cur); last = n; } else if (cur) cur.text += '\n' + line;
  }
  return out.map((q) => ({ ...q, text: q.text.trim() })).filter((q) => q.text.length > 1);
}
export const checkPrompt = (text) => `下面是一份考卷的文字，可能包含學生寫的答案和老師的批改。一題一筆列出來，輸出 { "items": [{ "no": 題號, "q": "題目，選項一起照抄", "given": "學生的答案，看不出來就空字串", "answer": "正確答案", "right": 學生答對是 true、答錯是 false、看不出來是 null, "why": "為什麼是這個答案，繁體中文，一到兩句", "topic": "這一題在考什麼，不超過 8 個字" }] }。題目不要改寫，也不要自己加題目；正確答案拿不準時，在 why 開頭寫「不確定：」。\n\n考卷：\n${text}`;
/** 模型列出來的題目要真的在考卷裡，自己編的丟掉 */
export function checkItems(d, text) {
  const s = (x) => String(x ?? '').trim(), flat = (x) => x.replace(/[\s\p{P}\p{S}]+/gu, ''), body = flat(text), list = Array.isArray(d?.items) ? d.items : Array.isArray(d) ? d : [];
  return list.map((x, i) => ({ no: +x?.no || i + 1, text: s(x?.q), given: s(x?.given), answer: s(x?.answer), right: typeof x?.right === 'boolean' ? x.right : null, why: s(x?.why), topic: s(x?.topic).slice(0, 12) })).filter((x) => x.text && body.includes(flat(x.text).slice(0, 10)));
}
