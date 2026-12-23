// 把各種來源的資料整理成同一種樣子：資料庫的列、筆記表格、試算表貼上的文字、單純一串數字。純函式。
import { toNumber, isNum } from './format.mjs';
import { readDates, addUnit, floorUnit, longDate, sameYear, toWall, parts } from './time.mjs';
import { sum } from './scale.mjs';

const X_KEYS = ['date', 'day', 'week', 'month', 'quarter', 'year', 'time', 'at', 'x', 'label', 'name', 'title', 'category', 'key', '日期', '時間', '月份', '名稱', '分類', '項目'];
const Y_KEYS = ['value', 'y', 'count', 'amount', 'total', '數值', '數量', '金額'];
export const AGG_NAME = { sum: '合計', avg: '平均', max: '最大值', min: '最小值', last: '最後一筆', count: '筆數', median: '中位數' };

export function aggregate(values, how = 'sum') {
  const v = values.filter(isNum);
  if (how === 'count') return v.length;
  if (!v.length) return null;
  if (how === 'avg') return sum(v) / v.length;
  if (how === 'max') return Math.max(...v);
  if (how === 'min') return Math.min(...v);
  if (how === 'last') return v[v.length - 1];
  if (how === 'median') { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  return sum(v);
}

const isRow = (r) => r && typeof r === 'object' && !Array.isArray(r) && !(r instanceof Date);
const read = (row, key) => (typeof key === 'function' ? key(row) : row?.[key]);
// 沒給名字時，常見的英文欄名換成看得懂的說法
const PLAIN = {
  value: '數值', y: '數值', count: '次數', amount: '金額', total: '合計', price: '單價', cost: '花費', score: '分數', weight: '體重', steps: '步數', minutes: '分鐘', hours: '小時', duration: '時間', size: '大小',
  date: '日期', day: '日期', time: '時間', at: '時間', week: '週', month: '月份', quarter: '季', year: '年份', name: '名稱', title: '名稱', label: '名稱', category: '分類', type: '種類', status: '狀態', tag: '標籤', tags: '標籤', group: '分組', from: '來源', to: '去向', source: '來源', target: '去向'
};
export const plainName = (k) => PLAIN[k] ?? String(k);
const nameOf = (k) => (typeof k === 'function' ? '數值' : plainName(k));
const asDefs = (list) => (Array.isArray(list) ? list : [list]).map((s) => (typeof s === 'string' || typeof s === 'function' ? { key: s, name: nameOf(s) } : { ...s, key: s.key ?? s.id ?? s.name, name: s.name ?? nameOf(s.key ?? s.id ?? 'value') }));

// 哪一欄是橫軸：常見的欄名優先，其次是第一個「不是數字」的欄位
function guessX(rows) {
  const keys = Object.keys(rows[0]);
  return X_KEYS.find((k) => keys.includes(k)) ?? keys.find((k) => rows.some((r) => r[k] != null && r[k] !== '' && toNumber(r[k]) === null)) ?? null;
}
function guessY(rows, x) {
  const keys = Object.keys(rows[0]).filter((k) => k !== x), one = Y_KEYS.find((k) => keys.includes(k));
  if (one) return [one];
  return keys.filter((k) => { const v = rows.map((r) => r[k]).filter((c) => c != null && c !== ''); return v.length && v.every((c) => typeof c !== 'boolean' && toNumber(c) !== null); });
}

// 表格（第一列是標題）→ labels + series；沒有標題列就自己編號
function fromTable(table) {
  const first = table[0], header = first.some((c, i) => i && c != null && c !== '' && toNumber(c) === null) || (first.length > 1 && first.slice(1).every((c) => toWall(c)?.grain === 'year') && table.length > 1 && !toWall(table[1][0]));
  const rows = header ? table.slice(1) : table, n = Math.max(0, ...table.map((r) => r.length));
  if (n === 1) return { labels: rows.map((_, i) => i + 1), series: [{ name: header ? String(first[0]) : '數值', values: rows.map((r) => r[0]) }] };
  return { labels: rows.map((r) => r[0]), series: Array.from({ length: n - 1 }, (_, i) => ({ name: header ? String(first[i + 1] ?? '') || `第 ${i + 1} 欄` : n === 2 ? '數值' : `第 ${i + 1} 欄`, values: rows.map((r) => r[i + 1]) })) };
}

// 各種寫法 → { xs 原始橫軸值, defs 序列設定, cols 數字, rows 原始列, loose 來自物件列（可能重複） }
function gather({ data, labels, x, y, series }) {
  if (data && !Array.isArray(data) && (data.series || data.values)) { labels = data.labels; series = data.series || [{ name: data.name || '數值', values: data.values }]; data = null; }
  // { 房租: 14500, 吃飯: 8420 } 這種最簡單的寫法
  if (data && typeof data === 'object' && !Array.isArray(data)) data = Object.entries(data).map(([name, value]) => ({ name, value }));
  if (Array.isArray(data) && Array.isArray(data[0]) && !series) { const t = fromTable(data); labels = t.labels; series = t.series; data = null; }
  if (series?.some?.((s) => s && typeof s === 'object' && Array.isArray(s.values))) {
    const n = Math.max(labels?.length || 0, ...series.map((s) => s.values?.length || 0)), xs = Array.from({ length: n }, (_, i) => labels?.[i] ?? i + 1);
    return { xs, defs: series.map((s, i) => ({ ...s, key: s.key ?? s.id ?? s.name ?? i, name: s.name ?? `第 ${i + 1} 組` })), cols: series.map((s) => xs.map((_, i) => s.values?.[i])), rows: null, loose: false };
  }
  const list = Array.isArray(data) ? data : [];
  if (!list.length) return { xs: [], defs: series ? asDefs(series) : [], cols: [], rows: null, loose: false };
  if (!list.some(isRow)) return { xs: labels || list.map((_, i) => i + 1), defs: [{ key: 'value', name: typeof y === 'string' ? y : '數值' }], cols: [list], rows: null, loose: false };
  const rows = list.filter(isRow), xKey = x ?? guessX(rows), defs = asDefs(series ?? y ?? guessY(rows, xKey));
  return { xs: rows.map((r, i) => (xKey == null ? i + 1 : read(r, xKey))), defs, cols: defs.map((d) => rows.map((r) => read(r, d.key))), rows, loose: true };
}

const DAYISH = { day: 'day', week: 'week', month: 'month', quarter: 'quarter', year: 'year', hour: 'hour' };

// 同一個橫軸值有好幾筆：合併成一筆（並回報，畫面要講清楚是合計還是平均）
function merge(keys, cols, rows, agg) {
  const at = new Map(), order = [];
  keys.forEach((k, i) => { if (!at.has(k)) { at.set(k, []); order.push(k); } at.get(k).push(i); });
  if (order.length === keys.length) return null;
  return { order, cols: cols.map((c) => order.map((k) => aggregate(at.get(k).map((i) => c[i]), agg))), rows: rows && order.map((k) => at.get(k).map((i) => rows[i])) };
}

/**
 * 直角座標圖共用的資料整理。
 * 回傳 { kind:'time'|'number'|'category', grain, ts, xs, labels, long, n, series:[{ id, name, slot, values, …原設定 }], rows, note, percent }
 */
export function cartesian(p, { numeric = false, mergeNames = true } = {}) {
  const g = gather(p), agg = p.agg || 'sum';
  const cols = g.cols.map((c) => c.map(toNumber)), blank = g.xs.map((v) => v == null || v === '');
  // 橫軸是空的列沒有地方可畫，拿掉並說明，不要默默塞到第一格
  const keep = g.xs.map((_, i) => i).filter((i) => !blank[i]), pickCols = (c) => keep.map((i) => c[i]);
  let xs = pickCols(g.xs), vals = cols.map(pickCols), rows = g.rows ? pickCols(g.rows) : null, notes = blank.some(Boolean) ? [`有 ${blank.filter(Boolean).length} 筆沒有${p.xName || '日期或名稱'}，沒有畫進來`] : [];
  const dates = p.xType === 'category' || p.xType === 'number' ? null : readDates(xs);
  const nums = !dates && (p.xType === 'number' || numeric) ? xs.map(toNumber) : null;
  let kind = 'category', ts = null, grain = null;
  if (dates) {
    kind = 'time'; ts = dates.ts; grain = p.every && RANK[p.every] > RANK[dates.grain] ? p.every : dates.grain;
    if (p.every && p.every !== 'hour') ts = ts.map((t) => floorUnit(t, DAYISH[p.every] || 'day'));
    const m = merge(ts, vals, rows, agg);
    if (m) { ts = m.order; vals = m.cols; rows = m.rows; notes.push(`同一${{ time: '時刻', minute: '時刻', day: '天', week: '週', month: '個月', quarter: '季', year: '年' }[grain]}有好幾筆，顯示${AGG_NAME[agg]}`); }
    const by = ts.map((_, i) => i).sort((a, b) => ts[a] - ts[b]);
    ts = by.map((i) => ts[i]); vals = vals.map((c) => by.map((i) => c[i])); rows = rows && by.map((i) => rows[i]);
    if (p.every) ({ ts, vals, rows } = fill(ts, vals, rows, p.every));
    xs = ts;
  } else if (nums && nums.every(isNum) && new Set(nums).size > 1) {
    kind = 'number';
    const by = nums.map((_, i) => i).sort((a, b) => nums[a] - nums[b]);
    xs = by.map((i) => nums[i]); vals = vals.map((c) => by.map((i) => c[i])); rows = rows && by.map((i) => rows[i]);
  } else if (g.loose && mergeNames) {
    const m = merge(xs.map(String), vals, rows, agg);
    if (m) { xs = m.order; vals = m.cols; rows = m.rows; notes.push(`同名的有好幾筆，顯示${AGG_NAME[agg]}`); }
  }
  const oneYear = ts && sameYear(ts), long = ts ? ts.map((t) => longDate(t, grain, !oneYear)) : xs.map(String);
  return {
    kind, grain, ts, xs, long, labels: ts ? long : xs.map(String), n: xs.length, rows, note: notes.join('；'),
    percent: g.cols.length > 0 && g.cols.every((c) => c.some((v) => typeof v === 'string') && c.every((v) => v == null || v === '' || /[%％]\s*$/.test(String(v)))),
    series: g.defs.map((d, i) => ({ ...d, id: d.id ?? String(typeof d.key === 'function' ? i : d.key), slot: d.muted ? -1 : i < 8 ? i : -1, values: vals[i] || [] }))
  };
}
const RANK = { time: 0, minute: 1, hour: 1, day: 2, week: 3, month: 4, quarter: 5, year: 6 };

// 應該每天都有一筆的資料，把沒有的日子補成缺值，線才會斷開、長條才會留空格
function fill(ts, vals, rows, every) {
  const out = [], at = new Map(ts.map((t, i) => [t, i]));
  for (let t = ts[0], i = 0; t <= ts[ts.length - 1] && i < 4000; i++) { out.push(t); t = addUnit(t, DAYISH[every] || 'day', 1); }
  // 補出來的格子沒有涵蓋到原本的點（例如時刻不整齊）就維持原樣，不能弄丟資料
  if (!ts.every((t) => out.includes(t))) return { ts, vals, rows };
  return { ts: out, vals: vals.map((c) => out.map((t) => (at.has(t) ? c[at.get(t)] : null))), rows: rows && out.map((t) => (at.has(t) ? rows[at.get(t)] : null)) };
}

// 超過上限的序列併成「其他」：第九種顏色跟前面的分不開，不如誠實合併
export function foldSeries(series, max = 8) {
  if (series.length <= max) return series;
  const total = new Map(series.map((s) => [s, Math.abs(sum(s.values))]));
  const top = new Set([...series].sort((a, b) => total.get(b) - total.get(a)).slice(0, max - 1)), rest = series.filter((s) => !top.has(s));
  const kept = series.filter((s) => top.has(s)).map((s, i) => ({ ...s, slot: s.color ? s.slot : i }));
  return [...kept, { id: '__rest', name: `其他（${rest.length} 項）`, slot: -1, values: series[0].values.map((_, i) => aggregate(rest.map((s) => s.values[i]))), folded: rest.map((s) => s.name) }];
}

// 第一列是欄名（['分類', '金額']）的表格：拿掉標題列，不要當成一筆壞資料
const headed = (rows) => rows.length > 1 && Array.isArray(rows[0]) && typeof rows[0][1] === 'string' && rows[0][1].trim() !== '' && toNumber(rows[0][1]) === null && rows.slice(1).some((r) => toNumber(r?.[1]) !== null);

// [{ name, value }]、{ 名稱: 數字 }、[['名稱', 數字]]、物件列＋欄位名 → 一致的項目清單；同名的加總
export function items(p, { negative = false } = {}) {
  let { data } = p;
  if (data && !Array.isArray(data) && typeof data === 'object') data = data.labels ? data.labels.map((l, i) => ({ name: l, value: (data.values || data.series?.[0]?.values || [])[i] })) : Object.entries(data).map(([name, value]) => ({ name, value }));
  const all = Array.isArray(data) ? data : [], src = headed(all) ? all.slice(1) : all, rows = src.filter(isRow), xKey = p.x ?? p.name, yKey = p.y ?? p.value;
  // 沒指定欄位、欄名也不常見時，用第一個文字欄和第一個數字欄
  const spareX = rows.length && xKey == null ? guessX(rows) : null, spareY = rows.length && yKey == null ? guessY(rows, spareX ?? xKey) : [];
  const list = src.map((d, i) => (Array.isArray(d) ? { name: d[0], value: d[1], raw: d } : isRow(d) ? { ...d, name: read(d, xKey ?? ['name', 'label', 'title', 'key'].find((k) => d[k] != null) ?? spareX), value: read(d, yKey ?? Y_KEYS.find((k) => d[k] != null) ?? spareY[0]), raw: d } : { name: `第 ${i + 1} 項`, value: d, raw: d }));
  const out = new Map(), notes = spareY.length > 1 ? [`只畫「${plainName(spareY[0])}」這一欄`] : [];
  let bad = 0;
  for (const d of list) {
    const v = toNumber(d.value), name = d.name == null || d.name === '' ? '沒有名稱' : String(d.name);
    if (v === null || (!negative && v < 0)) { bad++; continue; }
    const had = out.get(name);
    if (had) { had.value += v; had.raws.push(d.raw); } else out.set(name, { ...d, id: d.id ?? name, name, value: v, raws: [d.raw] });
  }
  if (bad) notes.push(`有 ${bad} 筆${negative ? '沒有數字' : '沒有數字或是負數'}，沒有算進來`);
  return { list: [...out.values()], note: notes.join('；') };
}

/** 資料庫圖表用的分組彙總：把一列一列的紀錄變成圖表要的樣子。
 *  groupRows(rows, { x, y, agg, split, bucket, limit, sort }) → { data, x, series, note }
 *  x／y／split 是欄位名或函式；y 不給就是算筆數；bucket：day week month quarter year（日期欄位才有用）。 */
export function groupRows(rows, { x, y, agg = y == null ? 'count' : 'sum', split, bucket, limit = 0, sort } = {}) {
  const groups = new Map(), names = new Map(), several = (v) => (Array.isArray(v) ? (v.length ? v : [null]) : [v]);
  let skipped = 0;
  for (const row of rows || []) {
    for (const rawX of several(read(row, x))) {
      let k = rawX == null || rawX === '' ? '沒有填' : typeof rawX === 'object' && !(rawX instanceof Date) ? rawX.name ?? rawX.title ?? rawX.label ?? String(rawX) : rawX;
      if (bucket) { const w = toWall(rawX); if (!w) { skipped++; continue; } k = bucketKey(w.t, bucket); }
      if (typeof k === 'boolean') k = k ? '是' : '否';
      if (!groups.has(k)) groups.set(k, new Map());
      for (const rawS of split ? several(read(row, split)) : ['數值']) {
        const s = rawS == null || rawS === '' ? '沒有填' : typeof rawS === 'object' ? rawS.name ?? rawS.title ?? String(rawS) : typeof rawS === 'boolean' ? (rawS ? '是' : '否') : String(rawS), v = y == null ? 1 : toNumber(read(row, y));
        names.set(s, (names.get(s) || 0) + 1);
        if (!groups.get(k).has(s)) groups.get(k).set(s, []);
        groups.get(k).get(s).push(v);
      }
    }
  }
  const cols = [...names.keys()].sort((a, b) => names.get(b) - names.get(a));
  let data = [...groups].map(([k, m]) => ({ x: k, ...Object.fromEntries(cols.map((c) => [c, m.has(c) ? aggregate(m.get(c), agg) : agg === 'count' || agg === 'sum' ? 0 : null])) }));
  const total = (r) => sum(cols.map((c) => r[c]));
  if (bucket) data.sort((a, b) => (String(a.x) < String(b.x) ? -1 : 1));
  else if (sort !== 'none') data.sort((a, b) => (sort === 'asc' ? total(a) - total(b) : total(b) - total(a)));
  if (limit && !bucket && data.length > limit && (agg === 'sum' || agg === 'count')) { const rest = data.slice(limit - 1); data = [...data.slice(0, limit - 1), { x: `其他（${rest.length} 項）`, ...Object.fromEntries(cols.map((c) => [c, sum(rest.map((r) => r[c]))])) }]; }
  return { data, x: 'x', series: cols.map((c) => ({ key: c, name: split ? c : AGG_NAME[agg] })), note: skipped ? `有 ${skipped} 筆沒有日期，沒有算進來` : '' };
}
function bucketKey(t, unit) {
  const p = parts(floorUnit(t, unit)), two = (n) => String(n).padStart(2, '0');
  return unit === 'year' ? String(p.y) : unit === 'quarter' ? `${p.y}-Q${Math.floor((p.m - 1) / 3) + 1}` : unit === 'month' ? `${p.y}-${two(p.m)}` : `${p.y}-${two(p.m)}-${two(p.d)}`;
}
