// 包含哪些字：常用字表用瀏覽器內建的解碼器排出來，不用另外放一份清單
const from = (label, rows) => { const out = []; let d; try { d = new TextDecoder(label); } catch { return ''; } for (const [a, b, trails] of rows) for (let hi = a; hi <= b; hi++) for (const [x, y] of trails) for (let lo = x; lo <= y; lo++) { const c = d.decode(new Uint8Array([hi, lo])); if (c.length === 1 && c !== '\ufffd' && c >= '\u4e00') out.push(c); } return out.join(''); };
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCharCode(a + i)).join('');
let memo = null;
export function sets() {
  return (memo ||= [
    { id: 'tw', name: '繁體常用字', text: from('big5', [[0xa4, 0xc5, [[0x40, 0x7e], [0xa1, 0xfe]]], [0xc6, 0xc6, [[0x40, 0x7e]]]]) },
    { id: 'zhuyin', name: '注音', text: range(0x3105, 0x3129) + 'ˊˇˋ˙' }, { id: 'punct', name: '全形標點', text: '，。、；：？！「」『』（）《》〈〉【】…—～・' }, { id: 'latin', name: '英文與數字', text: range(0x21, 0x7e) },
    { id: 'jp', name: '日文假名', text: range(0x3041, 0x3093) + range(0x30a1, 0x30f6) }, { id: 'cn', name: '簡體常用字', text: from('gbk', [[0xb0, 0xd6, [[0xa1, 0xfe]]], [0xd7, 0xd7, [[0xa1, 0xf9]]]]) }
  ]);
}
export const coverOf = (has) => sets().map(({ id, text }) => { let n = 0; for (const c of text) if (has(c.codePointAt(0))) n++; return { id, n, of: text.length }; });
export const missingIn = (text, has) => [...new Set(String(text))].filter((c) => c.trim() && !has(c.codePointAt(0)));

// 看不懂檔案時用畫的：同一個字墊在兩種後備字體上，畫出來一樣就代表這套字體自己有
export function drawnHas(family) {
  const c = Object.assign(document.createElement('canvas'), { width: 36, height: 36 }), ctx = c.getContext('2d', { willReadFrequently: true }), memo = new Map(), shot = (ch, back) => { ctx.clearRect(0, 0, 36, 36); ctx.font = `26px '${family}', ${back}`; ctx.fillText(ch, 2, 28); return ctx.getImageData(0, 0, 36, 36).data; };
  return (cp) => { if (memo.has(cp)) return memo.get(cp); const ch = String.fromCodePoint(cp), a = shot(ch, 'serif'), b = shot(ch, 'sans-serif'); let same = true, ink = 0; for (let i = 3; i < a.length; i += 4) { if (a[i] !== b[i]) { same = false; break; } ink += a[i]; } const ok = same && ink > 0; memo.set(cp, ok); return ok; };
}
