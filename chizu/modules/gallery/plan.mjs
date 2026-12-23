// 自動佈展：挑哪些、怎麼分區、每件多大。純函式。
// 一件 = { ref, title, ratio, score(0–100 或 null), fav, words, tags, by, year, place, date, photo }
export const WAYS = [{ v: 'score', label: '依喜歡的程度' }, { v: 'tag', label: '依標籤' }, { v: 'by', label: '依作者' }, { v: 'place', label: '依地點' }, { v: 'year', label: '依年份' }, { v: 'none', label: '不分區' }];
const weight = (w) => (w.fav ? 34 : 0) + (w.score ?? 45) + (w.words ? 14 : 0), BEAT = ['m', 's', 's'];
/** 一區裡每一件的大小：最喜歡的最大，其他中、小、小輪流；小的一定兩件一組，牆上才疊得起來 */
export function sizes(list) {
  if (!list.length) return []; const out = Array(list.length).fill(''), rank = list.map((w, i) => [weight(w), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map((x) => x[1]); out[rank[0]] = 'xl'; if (list.length > 5) out[rank[1]] = 'l'; if (list.length > 11) out[rank[2]] = 'l';
  let k = 0; list.forEach((_, i) => { if (out[i]) k = 0; else out[i] = BEAT[k++ % 3]; }); for (let i = 0; i < out.length; i++) if (out[i] === 's') { if (out[i + 1] === 's') i++; else out[i] = 'm'; } return out;
}
/** 太多件時：最愛和寫過字的先留，其他照順序平均抽 */
export function pick(list, max = 48) { if (list.length <= max) return list; const keep = new Set([...list].sort((a, b) => weight(b) - weight(a)).slice(0, Math.floor(max * 0.6))), rest = list.filter((w) => !keep.has(w)), n = max - keep.size; for (let i = 0; i < n; i++) keep.add(rest[Math.floor((i * rest.length) / n)]); return list.filter((w) => keep.has(w)); }
const OTHER = '還有這些', bundle = (list, keyOf, sort) => { const m = new Map(), rest = []; for (const w of list) { const k = keyOf(w); if (k) (m.get(k) || m.set(k, []).get(k)).push(w); else rest.push(w); } let g = [...m].map(([title, works]) => ({ title, works })); if (sort) g.sort(sort); else { rest.push(...g.filter((x) => x.works.length < 2).flatMap((x) => x.works)); g = g.filter((x) => x.works.length > 1).sort((a, b) => b.works.length - a.works.length); } return rest.length ? [...g, { title: OTHER, works: list.filter((w) => rest.includes(w)) }] : g; };
const LIKE = [['最喜歡的', (w) => w.fav || w.score >= 90], ['很喜歡', (w) => w.score >= 70], ['看過了', () => true]];
export function split(list, way) {
  if (way === 'score') return LIKE.reduce(([left, out], [title, ok]) => { const works = left.filter(ok); return [left.filter((w) => !works.includes(w)), works.length ? [...out, { title, works }] : out]; }, [list, []])[1];
  if (way === 'tag') { const n = {}; for (const w of list) for (const t of w.tags || []) n[t] = (n[t] || 0) + 1; return bundle(list, (w) => [...(w.tags || [])].sort((a, b) => n[b] - n[a])[0]); }
  if (way === 'by') return bundle(list, (w) => w.by); if (way === 'place') return bundle(list, (w) => w.place); if (way === 'year') return bundle(list, (w) => (w.date ? w.date.slice(0, 4) + ' 年' : w.year ? w.year + ' 年' : ''), (a, b) => (a.title < b.title ? -1 : 1)); return [{ title: '', works: list }];
}
const fine = (g, n) => g.length > 1 && g.length < 8 && (g.find((x) => x.title === OTHER)?.works.length || 0) <= n * 0.4 && g.filter((x) => x.works.length < 2).length <= 1;
/** way='auto'：照片先試地點再試年份，收藏先試標籤再試喜歡的程度；分得太碎就不分 */
export function plan(list, { way = 'auto', max = 48 } = {}) {
  const l = pick(list, max), tries = l.filter((w) => w.photo).length > l.length / 2 ? ['place', 'year', 'tag'] : ['tag', 'score', 'by']; const g = way === 'auto' ? (l.length > 5 && tries.map((t) => split(l, t)).find((x) => fine(x, l.length))) || [{ title: '', works: l }] : split(l, way); return g.map((s) => { const z = sizes(s.works); return { title: s.title, text: '', items: s.works.map((w, i) => ({ ref: w.ref, size: z[i] })) }; });
}
/** 前言：只寫真的數得出來的事 */
export function foreword(list, unit = '件') {
  const n = list.length, photo = list.filter((w) => w.photo).length === n, dates = list.map((w) => w.date).filter(Boolean).sort(), places = [...new Set(list.map((w) => w.place).filter(Boolean))], best = list.filter((w) => w.score >= 90 || (w.fav && !w.photo)).slice(0, 2), old = list.filter((w) => w.year).sort((a, b) => a.year - b.year)[0], y = (d) => +d.slice(0, 4); const out = [`這裡有 ${n} ${unit}`];
  if (photo) { if (dates.length && y(dates[0]) !== y(dates.at(-1))) out[0] += `，從 ${y(dates[0])} 年到 ${y(dates.at(-1))} 年`; if (places.length) out.push(`在${places.slice(0, 4).join('、')}${places.length > 4 ? `等 ${places.length} 個地方` : ''}拍的`); } else { if (old && n > 3) out.push(`最早的是 ${old.year} 年的《${old.title}》`); if (best.length) out.push(`最喜歡${best.map((w) => `《${w.title}》`).join('和')}`); } return out.join('。') + '。';
}
