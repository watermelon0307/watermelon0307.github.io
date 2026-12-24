// 話裡提到的是哪一個：頁、資料表、欄位、選項、畫面上的元件。每一條規則都從這裡找，才不會各找各的。
import { list, walkApp } from '../../../../genesis/spec.mjs';
import { ownTables, mainTable } from '../pages.mjs';
import { same, splitNouns } from '../words.mjs';
import { sameSense } from '../alike.mjs';

export const quote = (s) => `「${s}」`;
export const CUT = /(拿掉|刪掉|刪除|移除|去掉|不要|不用|不需要|取消|砍掉|藏起來|隱藏|拿走)/;
export const bare = (s) => String(s || '').replace(/[「」『』"'“”]/g, '').trim();
export const clean = (s) => bare(s).replace(/^(?:一|個|的|這個|那個|整個)+/, '').replace(/(?:這一?頁|那一?頁|頁面|分頁|的?欄位|這一?欄|功能|的?按鈕|這個|頁)$/, '').trim();
export const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const mainPages = (spec) => spec.pages.filter((p) => !p.of);
export const homePage = (spec) => spec.pages.find((p) => p.id === spec.start) || mainPages(spec)[0] || spec.pages[0];
const told = (p) => p.title && !p.title.includes('{{');

/** 一個詞 → { kind:'page'|'table'|'title'|'field'|'option'|'node', o, name, table?, field? } */
export function find(spec, word) {
  const w = clean(word); if (!w) return null; if (/^(?:首頁|第一頁|主頁)的?$/.test(String(word).trim())) { const p = homePage(spec); return { kind: 'page', o: p, name: p.title }; }
  const eq = (x) => x && (same(x, w) || (w.length > 1 && same(clean(x), w))), page = (p) => ({ kind: 'page', o: p, name: p.title }), exact = spec.pages.find((x) => eq(x.title)); if (exact) return page(exact);
  for (const t of ownTables(spec)) { if (eq(t.name)) return { kind: 'table', o: t, name: t.name }; const f = t.fields.find((x) => eq(x.name)); if (f) return { kind: 'field', o: f, table: t, name: f.name }; if (eq(t.titleName)) return { kind: 'title', o: t, table: t, name: t.titleName }; }
  const op = optionOf(spec, w); if (op) return op;
  // 「統計」就是「收藏統計」；反過來「每週收藏整理」不是「收藏」那一頁，多出來的字要是空話才算
  const near = w.length > 1 && spec.pages.find((x) => told(x) && (x.title.includes(w) || (w.includes(x.title) && /^(?:我的|那個|這個|那|這|的|頁|畫面)*$/.test(w.replace(x.title, ''))))); if (near) return page(near);
  let node = null; walkApp(spec, (n) => { if (node) return false; const s = n.props || {}; if ([s.text, s.title, s.label].some((x) => typeof x === 'string' && eq(x))) node = n; return !node; }); if (node) return { kind: 'node', o: node, name: w };
  const type = [['search', /搜尋/], ['float', /新增鈕|浮動/], ['mascot', /芝芝|吉祥物|貓/], ['calendar', /月曆|日曆/], ['donut', /圓餅圖/], ['bar', /長條圖/]].find(([, re]) => re.test(w))?.[0]; if (type) { walkApp(spec, (n) => { if (!node && n.type === type) node = n; return !node; }); if (node) return { kind: 'node', o: node, name: w }; } return null;
}
export const choosable = (f) => ['select', 'multi', 'status'].includes(f.type) && Array.isArray(f.options);
/** 選項的名字 → 它在哪個欄位。先看主角那張表 */
export function optionOf(spec, w, only) { const main = mainTable(spec); for (const t of [main, ...ownTables(spec).filter((x) => x !== main)].filter(Boolean)) for (const f of t.fields) if (choosable(f) && (!only || f.id === only)) { const o = f.options.find((x) => same(x.name, w)); if (o) return { kind: 'option', o, field: f, table: t, name: o.name }; } return null; }
const SCORE = /分數|星星|評價|打分|星等|幾分|滿分|分制|顆星/;
/** 句子裡有提到的欄位，名字最長的先；沒寫名字但說法是同一個意思的也算 */
export function fieldIn(spec, s, test = () => true) {
  const main = mainTable(spec), tables = [main, ...ownTables(spec).filter((x) => x !== main)].filter(Boolean); let best = null;
  for (const t of tables) for (const f of t.fields) { const at = s.indexOf(f.name); if (at >= 0 && test(f) && (!best || f.name.length > best.f.name.length)) best = { t, f, at, name: f.name }; } if (best) return best;
  // 「狀態」在每個應用叫的不一樣（進度、階段）；沒有同名的，就是有「算完成」的那一欄
  if (/狀態|階段/.test(s)) for (const t of tables) { const f = t.fields.find((x) => choosable(x) && x.type !== 'multi' && x.options.some((o) => o.done) && test(x)); if (f) return { t, f, at: s.search(/狀態|階段/), name: s.match(/狀態|階段/)[0] }; }
  if (SCORE.test(s)) for (const t of tables) { const f = t.fields.find((x) => x.type === 'rating' && test(x)); if (f) return { t, f, at: s.search(SCORE), name: s.match(SCORE)[0] }; } return null;
}
/** 一個詞就是在講某個欄位（分數＝評分） */
export function fieldNamed(spec, word) { const w = clean(word), x = find(spec, w); if (x?.kind === 'field') return { t: x.table, f: x.o }; for (const t of ownTables(spec)) { const f = t.fields.find((y) => sameSense(y.name, w, t)); if (f) return { t, f }; } return null; }
export const tableIn = (spec, s) => ownTables(spec).find((t) => s.includes(t.name)) || mainTable(spec);
/** 照著畫的那一塊：這張表在畫面上的清單或卡片牆 */
export const homeList = (spec, t) => { let hit = null; walkApp(spec, (n, i) => { if (!hit && ['cards', 'list', 'repeat', 'table'].includes(n.type) && n.data?.table === t.id) hit = { n, ...i }; return !hit; }); return hit; };
/** 說要放在哪一頁：首頁、講到名字的那一頁；沒說就是 null */
export function pageIn(spec, s) { if (/首頁|第一頁|主頁|一打開|最上面/.test(s)) return homePage(spec); return mainPages(spec).filter((p) => told(p) && s.includes(p.title)).sort((a, b) => b.title.length - a.title.length)[0] || (/統計|分析|圖表|報表/.test(s) ? mainPages(spec).find((p) => told(p) && /統計|分析|圖表|報表|回頭看/.test(p.title)) : null) || null; }
const HEADS = ['heading', 'hero', 'banner', 'stats', 'text', 'image', 'mascot'], numeric = (n) => n.type === 'grid' && list(n.children).length > 0 && n.children.every((c) => c.type === 'stat');
/** 新的東西插在大標、數字後面，清單前面 */
export const slot = (page) => { const l = list(page.children), i = l.findIndex((n) => !HEADS.includes(n.type) && !numeric(n) && !(n.type === 'row' && list(n.children).some((c) => c.type === 'heading'))); return i < 0 ? l.length : i; };
export const statGrid = (page) => list(page.children).find(numeric) || null;
/** 單筆頁裡，欄位表前面的位置 */
export const beforeForm = (page) => { const i = list(page.children).findIndex((n) => ['detail', 'tabs', 'fold', 'form'].includes(n.type)); return i < 0 ? undefined : i; };
export const nounsOf = (s) => splitNouns(bare(s)).map((x) => x.replace(/^(?:叫做?|名叫|是(?!否)|有(?!沒)|一個|一種|個|好幾張|很多張|多張|幾張|好幾個|很多個)+(?=.)/, '').replace(/(?:這?(?:一)?個)?(?:選項|選擇)$/, '').replace(/(?:等等?|之類的?|啦|喔|呢|吧|了|就好)$/, '').trim()).filter(Boolean);
