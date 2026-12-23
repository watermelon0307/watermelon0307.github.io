// 閱讀清單的規則：讀到哪、哪一段會被雷。只有計算，不碰畫面。測試在 tools/social-test/mini-trips.test.mjs。
//   book  title · state ''|'done' · data { author, pages（沒有＝用百分比）, cover, year, pace（見 pace.mjs）, done 哪天一起讀完 }
//         標記 want 想讀 · page { n 讀到第幾頁／幾 %, d 讀完那天（讀完才有） } · score { n 1–5, t 一句話 }
//   note  畫線或短評：parent＝book、body 畫的那一段（或整段短評）、data { p 第幾頁／幾 %, q 是不是畫線, say 畫線旁邊寫的話 }
// 一定要成立的事：頁碼超過我的進度，內容就不放進畫面；自己按「看」才給。
export const val = (x, kind, p) => (x?.marks || []).find((m) => m.k === kind && m.p === p)?.v ?? null;
export const total = (x) => x.data.pages || 100;
export const unit = (x) => (x.data.pages ? '頁' : '%');
export const finished = (x, p) => !!val(x, 'page', p)?.d;
export const page = (x, p) => (finished(x, p) ? total(x) : Math.min(total(x), Math.max(0, val(x, 'page', p)?.n || 0)));
export const part = (x, p) => page(x, p) / total(x);
export const spot = (x, n) => (x.data.pages ? 'p.' + n : n + '%');
/** 對我來說在哪一堆：want 想讀、now 在讀、done 讀完 */
export function pile(x, me, direct) {
  if (finished(x, me) || (x.state === 'done' && direct)) return 'done';
  return page(x, me) > 0 || x.data.pace || (direct && (x.marks || []).some((m) => m.k === 'page' && m.v?.n > 0)) ? 'now' : 'want';
}
export const spoils = (x, note, me) => note.author !== me && !finished(x, me) && (note.data.p || 0) > page(x, me);
/** 頁碼軸：段落和每個人的書籤照頁碼排在一起。同一頁時，書籤排在段落後面（那一頁已經讀過了） */
export function axis(x, notes, people) {
  return [...notes.map((n) => ({ at: n.data.p || 0, n })), ...people.filter((p) => page(x, p.id) > 0 && !finished(x, p.id)).map((p) => ({ at: page(x, p.id), who: p }))].sort((a, b) => a.at - b.at || !!a.who - !!b.who || (a.n && b.n ? a.n.made - b.n.made : 0));
}
/** 書背：越厚的書越寬，高度照編號排，同一本永遠一樣 */
export function spine(x) { let a = 7; for (const c of String(x.id)) a = (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0; const n = x.data.pages || 240; return { w: Math.round(Math.min(50, Math.max(28, 22 + n / 18))), h: 148 + (a % 5) * 8 }; }
