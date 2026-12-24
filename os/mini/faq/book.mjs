// 問答手冊的整理：編號、分類、回答的順序、搜尋。不碰畫面（單元測試：tools/link-test/m1.test.mjs）。
// 問題（kind 'ask'）的 data：cat 分類、pics 照片、pin 釘在最前面、best 正解是哪一則回答；state 'done'＝有正解
const early = (a, b) => a.made - b.made || (a.id < b.id ? -1 : 1);
export const ups = (x) => (x.marks || []).reduce((n, m) => n + (m.k === 'up' ? 1 : 0), 0);
export const catOf = (x) => String(x.data.cat || '').trim();
/** 每一題的號碼：先問的在前面，第一題是 1 */
export const numbers = (asks) => new Map([...asks].sort(early).map((x, i) => [x.id, i + 1]));
/** 回答照用處排：正解、覺得有用的人多、先寫的 */
export const useful = (ask, replies) => [...replies].sort((a, b) => (b.id === ask.data.best) - (a.id === ask.data.best) || ups(b) - ups(a) || early(a, b));
/** 哪一題有哪些回答：Map(問題 → 排好的回答) */
export function answers(asks, replies) { const by = new Map(asks.map((x) => [x.id, []])); for (const r of replies) by.get(r.parent)?.push(r); for (const x of asks) by.set(x.id, useful(x, by.get(x.id))); return by; }
/** 所有的分類：[名字, 幾題]，題數多的在前面 */
export function cats(asks) { const m = new Map(); for (const x of [...asks].sort(early)) { const c = catOf(x); if (c) m.set(c, (m.get(c) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]); }
/** 每一類固定一個顏色，照出現的先後排，標籤和目錄才對得起來：Map(分類 → 't0'…) */
export function tones(asks) { const out = new Map(), set = [0, 2, 5, 4, 1, 3, 6, 7]; for (const x of [...asks].sort(early)) { const c = catOf(x); if (c && !out.has(c)) out.set(c, 't' + set[out.size % set.length]); } return out; }
/** 目錄：[{ key, title, cat, rows }]。一題只出現一次：釘著的、還沒有人答的、然後照分類 */
export function contents(asks, by) {
  const left = [...asks].sort(early), take = (f) => { const out = left.filter(f); for (const x of out) left.splice(left.indexOf(x), 1); return out; }, out = [], add = (key, title, rows, cat = null) => rows.length && out.push({ key, title, rows, cat });
  add('pin', '先看這些', take((x) => x.data.pin)); add('open', '等人回答', take((x) => !by.get(x.id)?.length).reverse());
  for (const [c] of cats(left)) add('c:' + c, c, take((x) => catOf(x) === c), c);
  add('rest', out.some((g) => g.cat) ? '其他' : '目錄', left.splice(0)); return out;
}
const flat = (t) => String(t || '').normalize('NFKC').toLowerCase();
export const words = (q) => flat(q).split(/\s+/).filter(Boolean).slice(0, 8);
/** 搜尋題目、補充、回答和分類；每個字都要找得到。題目就有的排前面。回傳 [{ x, text 顯示哪一段 }] */
export function search(asks, by, q) {
  const w = words(q); if (!w.length) return []; const out = [];
  for (const x of [...asks].sort(early)) {
    const texts = [x.title, x.body, ...(by.get(x.id) || []).map((r) => r.body)], all = flat(texts.join('\n') + '\n' + catOf(x)); if (!w.every((k) => all.includes(k))) continue;
    const head = w.filter((k) => flat(x.title).includes(k)).length, i = texts.findIndex((t, n) => n && w.some((k) => flat(t).includes(k))); out.push({ x, head, text: i > 0 ? cut(texts[i], w) : '' });
  }
  return out.sort((a, b) => b.head - a.head);
}
/** 換行接成一段：中文接中文不留空格 */
export const flow = (t) => String(t || '').replace(/(\S)[^\S\n]*\n\s*/g, (m, c) => c + (/[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFF60]/.test(c) ? '' : ' ')).replace(/\s+/g, ' ').trim();
/** 從一大段裡切出有關鍵字的那一截 */
export function cut(text, w, room = 14) { const t = flow(text), at = Math.min(...w.map((k) => flat(t).indexOf(k)).filter((i) => i >= 0), t.length); return (at > room ? '…' + t.slice(at - room) : t).slice(0, 160); }
/** 拆成 [{ t, on 是不是關鍵字 }]，畫面用螢光筆標起來 */
export function marked(text, w) {
  const t = String(text), low = t.toLowerCase(), hit = []; for (const k of w) for (let i = low.indexOf(k); i >= 0; i = low.indexOf(k, i + k.length)) hit.push([i, i + k.length]);
  hit.sort((a, b) => a[0] - b[0]); const out = []; let at = 0; for (const [a, b] of hit) { if (b <= at) continue; if (a > at) out.push({ t: t.slice(at, a) }); out.push({ t: t.slice(Math.max(a, at), b), on: true }); at = b; } if (at < t.length) out.push({ t: t.slice(at) }); return out;
}
/** 整本印成文字 */
export function print(title, asks, by, nameOf) {
  const no = numbers(asks), say = (x) => { const l = by.get(x.id) || []; return no.get(x.id) + '. ' + x.title + (x.body ? '\n' + x.body : '') + (l.length ? '\n' + l.map((r) => (r.id === x.data.best ? '正解：' : '答：') + (r.body || '（只有照片）') + '（' + nameOf(r.author) + '）').join('\n') : '\n（還沒有人答）'); };
  return title + ' 問答手冊\n\n' + contents(asks, by).map((g) => '【' + g.title + '】\n' + g.rows.map(say).join('\n\n')).join('\n\n\n') + '\n';
}
