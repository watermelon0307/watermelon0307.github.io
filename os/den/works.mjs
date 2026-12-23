// 作品對照表：把「進擊的巨人／進撃の巨人／Attack on Titan／AOT」認成同一部。坑單、辨識、匹配、共同坑單都用這一支。
//
//   await loadWorks();                       // 第一次用之前（約 270 KB，傳輸時壓縮成 100 KB 左右，之後都在記憶體）
//   find('小圓')                             // → { work, exact, many } 或 null；many＝同名的其他作品（動畫和漫畫同名時要問人）
//   suggest('魔法少', { cats:['anime'] })    // → 打字時的提示 [work…]
//   keyOf({ title, cat })                    // → 'w:madoka@anime' 或 't:正規化的名字@anime'；伺服器用它對照兩個人的作品
//   work＝{ id, title, ja, en, alt:[…], cat, sub, topic, year, series }
//
// 一定要成立的事：
// · 只放事實：名稱、別名、分類、年份、同系列。沒有簡介、沒有圖片、沒有抄別人的資料庫。年份不確定就是 0。
// · 不同改編是不同的一筆（@ 後面的大類不一樣），不會自動合併；同系列用 series 連起來。
// · 不確定就說不確定：find 找不到就回 null，不猜最像的；最像的只放在 suggest 給人挑。
import { FROM, TO, KANJI } from './data/han.mjs';

const to = [...TO], fold = new Map([...FROM].map((c, i) => [c, to[i]]));
for (let k = [...KANJI], i = 0; i < k.length; i += 2) fold.set(k[i], k[i + 1]);
const kana = (c) => { const n = c.codePointAt(0); return n >= 0x30a1 && n <= 0x30f6 ? String.fromCodePoint(n - 0x60) : c; };
/** 正規化：全半形、大小寫、繁簡日漢字、片假名平假名、標點、空白、裝飾符號都拿掉。只拿來比對 */
export function norm(s) {
  const t = String(s ?? '').normalize('NFKC').toLowerCase().replace(/&/g, 'and').replace(/[\u0300-\u036f]/g, '');
  let o = ''; for (const c of t) { const k = fold.get(c) || kana(c); if (/[\p{L}\p{N}ー]/u.test(k) && !/[ーｰ]/.test(k)) o += k; }
  return o || t.replace(/\s+/g, '');
}
/** 一個字換一個字：全形轉半形、小寫、繁簡日漢字換成同一個。長度不變，辨識時拿來找「看過、想看」這種字 */
export const soft = (s) => { let o = ''; for (const c of String(s ?? '')) { const t = c.normalize('NFKC').toLowerCase(), k = t.length === c.length ? t : c; o += fold.get(k) || k; } return o; };
const CN = '一二三四五六七八九十';
const SEASON = [/\s*[（(【\[]?\s*第\s*([0-9０-９]{1,2}|[一二三四五六七八九十])\s*[季期部]\s*[）)】\]]?\s*$/u, /\s*[（(]?\s*(?:season|s)\s*([0-9]{1,2})\s*[）)]?\s*$/iu, /\s*([0-9]{1,2})(?:st|nd|rd|th)\s+season\s*$/iu, /\s*([0-9０-９]{1,2})\s*期\s*$/u];
/** 「孤獨搖滾 第二季」→ { base:'孤獨搖滾', season:2 }。沒有寫季數 season 是 0 */
export function season(title) {
  const t = String(title ?? '').trim();
  for (const re of SEASON) { const m = re.exec(t); if (m && m.index > 0) { const x = m[1].normalize('NFKC'), n = CN.indexOf(x) >= 0 ? CN.indexOf(x) + 1 : +x; if (n > 0) return { base: t.slice(0, m.index).trim(), season: n }; } }
  return { base: t, season: 0 };
}
// 使用者常寫的外框：《》「」、編號、項目符號
export const bare = (s) => String(s ?? '').trim().replace(/^[\s\-–—*•・●○◆◇■□▪️☆★✓✔☐☑☒✅◻◽▢♡♥➤►▶>#]+/u, '').replace(/^\(?\d{1,3}[.)、．:：]\s*/u, '').replace(/^[《「『〈"“'](.+)[》」』〉"”']$/u, '$1').trim();

let all = [], byId = new Map(), names = new Map(), rows = [], loading = null;
/** 換上一份資料（測試、辨識組要加自己的資料時用 addWorks） */
export function useWorks(list) { all = []; byId = new Map(); names = new Map(); rows = []; return addWorks(list); }
export function addWorks(list) {
  for (const r of list) {
    const [id, zh, ja, en, alt, kind, topic, year, series] = r, [cat, sub] = String(kind).split('/');
    if (byId.has(id)) continue;
    const w = { id, title: zh, ja, en, alt, cat, sub: sub || '', topic, year, series };
    all.push(w); byId.set(id, w);
    const seen = new Set();
    for (const [i, n] of [zh, ja, en, ...alt].entries()) { const k = norm(n); if (!k || seen.has(k)) continue; seen.add(k); if (!names.has(k)) names.set(k, []); names.get(k).push(w); rows.push([k, w, i]); }
  }
  return all.length;
}
export function loadWorks() {
  return (loading ||= (async () => {
    const url = new URL('./data/works.json', import.meta.url);
    const list = url.protocol === 'file:' ? JSON.parse(await (await import('node:fs/promises')).readFile(url, 'utf8')) : await fetch(url).then((r) => { if (!r.ok) throw new Error('作品對照表載不到'); return r.json(); });
    addWorks(list); return all;
  })().catch((e) => { loading = null; throw e; }));
}
export const works = () => all;
/** 正規化的名字 → [作品…]（辨識組在一段話裡找名字用；只讀） */
export const nameIndex = () => names;
export const workById = (id) => byId.get(id) || null;
/** 同系列的其他作品 */
/** 對照表裡的系列代號（aot…）不是給人看的；使用者自己寫的系列名才回傳 */
export const seriesName = (s) => (s && !all.some((x) => x.series === s) ? s : '');
export const kin = (id) => { const w = byId.get(id); return w?.series ? all.filter((x) => x.series === w.series && x.id !== id) : []; };

/** 名字完全對得上（正規化之後）才算找到。cat 給了就先挑那一類；同名但沒有那一類時照樣回，exact 是 false，要讓人確認 */
export function find(title, cat = '') {
  const t = bare(title), s = season(t); let list = names.get(norm(t)), n = 0;
  if (!list && s.season) { list = names.get(norm(s.base)); n = s.season; }
  if (!list?.length) return null;
  const same = cat ? list.filter((w) => w.cat === cat) : list, work = same[0] || list[0];
  return { work, exact: list.length === 1 ? !cat || same.length > 0 : same.length === 1, many: list.filter((w) => w !== work), season: n };
}
/** 打字提示：開頭符合的在前，名字裡有的在後；cats 只看這幾類，沒給就全部 */
export function suggest(q, { cats, limit = 8, skip } = {}) {
  const k = norm(bare(q)); if (!k || (k.length < 2 && /^[a-z0-9]$/.test(k))) return [];
  const best = new Map();
  for (const [n, w, i] of rows) {
    if (skip?.has(w.id)) continue;
    const at = n.indexOf(k); if (at < 0) continue;
    const p = (n === k ? 0 : at === 0 ? 20 : 50) + Math.min(18, n.length - k.length) + (i ? 2 : 0) + (cats?.length && !cats.includes(w.cat) ? 40 : 0);
    if (!best.has(w) || best.get(w) > p) best.set(w, p);
  }
  return [...best].sort((a, b) => a[1] - b[1] || (b[0].year || 0) - (a[0].year || 0)).slice(0, limit).map((x) => x[0]);
}
/** 兩個人、兩份坑單對照用的鍵。對照表認得就用編號，不認得就用正規化的名字（同樣寫法還是對得上） */
export function keyOf({ title, cat = '', work } = {}) {
  const t = String(title ?? '').trim(); if (!t) return '';
  const hit = work ? { work: byId.get(work) } : find(t, cat), c = cat || hit?.work?.cat || 'other';
  // 不同大類的同名作品（動畫版、漫畫版）在對照表裡只有一筆時，還是同一個編號：@ 後面分得出來
  return (hit?.work ? 'w:' + hit.work.id : 't:' + [...norm(season(bare(t)).base)].slice(0, 120).join('')) + '@' + c;
}
export const baseKey = (key) => String(key || '').split('@')[0];
