// 看資料長什麼樣子，建議用哪種圖，而且每個建議都說得出理由。純函式，不碰畫面。
import { toNumber, isNum, shortNumber } from './format.mjs';
import { readDates, DAY } from './time.mjs';
import { groupRows, plainName } from './data.mjs';
import { minuteOf } from './wheel-day.mjs';
import { valueAxis, extent, tidy } from './scale.mjs';

/** 圖表種類：選單、圖示、一句話說明。type 就是 <Chart type> 和筆記 chart 區塊的 chartType */
export const CHART_TYPES = [
  { type: 'line', name: '折線圖', icon: 'chart-line', hint: '看變化' }, { type: 'bar', name: '長條圖', icon: 'chart-column', hint: '比大小' }, { type: 'hbar', name: '橫條圖', icon: 'chart-bar', hint: '比大小，名稱很長時好讀' },
  { type: 'stacked', name: '堆疊長條', icon: 'layers', hint: '總量和裡面的組成' }, { type: 'area', name: '堆疊面積', icon: 'trending-up', hint: '組成怎麼隨時間變' }, { type: 'donut', name: '圓環圖', icon: 'chart-pie', hint: '各占多少，六塊以內' },
  { type: 'calendar', name: '日曆熱力圖', icon: 'calendar-days', hint: '一整年的習慣' }, { type: 'matrix', name: '熱力矩陣', icon: 'layout-grid', hint: '兩個分類交叉看' }, { type: 'scatter', name: '散布圖', icon: 'chart-scatter', hint: '兩個數字有沒有關係' },
  { type: 'radar', name: '雷達圖', icon: 'radar', hint: '幾個面向一起比' }, { type: 'treemap', name: '矩形樹圖', icon: 'layout-dashboard', hint: '項目很多時看份量' }, { type: 'funnel', name: '漏斗圖', icon: 'funnel', hint: '每一步剩多少' },
  { type: 'sankey', name: '流向圖', icon: 'workflow', hint: '從哪裡來、到哪裡去' }, { type: 'gauge', name: '儀表', icon: 'gauge', hint: '一個數字落在哪一段' }, { type: 'ring', name: '進度環', icon: 'circle-dashed', hint: '離目標還有多遠' },
  { type: 'stat', name: '數字', icon: 'hash', hint: '只看一個數字' }, { type: 'wheel', name: '一天 24 小時', icon: 'clock', hint: '一天怎麼過，哪裡還空著' }
];
const INFO = Object.fromEntries(CHART_TYPES.map((c) => [c.type, c]));

/* ---- 欄位是什麼型態 ---- */

const KIND = {
  number: 'number integer int float double decimal count progress rating score 數字 數值 評分 進度', money: 'money currency price amount 金額 貨幣', percent: 'percent percentage ratio 百分比', duration: 'duration minutes 時長 時間長度',
  date: 'date datetime timestamp day month year created updated created_time last_edited_time due deadline 日期 日期時間', time: 'time clock 時刻', category: 'category select single_select status enum option person people relation user priority checkbox boolean bool 選項 單選 狀態 人員 關聯 勾選 分類',
  multi: 'multi multi_select multiselect tags labels 多選 標籤', text: 'text title string rich_text longtext url email phone file image 文字 標題 網址'
};
const kindOf = (type) => { const t = String(type || '').toLowerCase().replace(/[-\s]/g, '_'); return Object.keys(KIND).find((k) => k === t || KIND[k].split(' ').includes(t)) || null; };
// 平均才有意義的數字：體重、分數、溫度加起來沒有意義
const AVERAGE = /體重|體脂|身高|分數|成績|評分|溫度|心率|心跳|血壓|血糖|平均|單價|匯率|百分|比例|率$|weight|score|rate|rating|temp|average|avg|price|bpm/i;
const ID = /^(id|key|編號|序號|第幾筆|index|no\.?)$/i;
const FROM = /^(from|source|來源|從|起點)$/i, TO = /^(to|target|去向|流向|到|終點)$/i, START = /^(start|startat|begin|開始|開始時間)$/i, END = /^(end|endat|finish|結束|結束時間)$/i, STEP = /階段|步驟|漏斗|stage|step|funnel/i, NAME = /^(name|title|label|名稱|標題|項目|事情)$/i;

const filled = (rows, key) => rows.map((r) => r[key]).filter((v) => v != null && v !== '' && !(Array.isArray(v) && !v.length));

function infer(rows, key) {
  const v = filled(rows, key).slice(0, 300);
  if (!v.length) return 'text';
  if (v.every((x) => typeof x === 'boolean')) return 'category';
  if (v.some(Array.isArray)) return 'multi';
  if (!ID.test(key) && v.every((x) => toNumber(x) !== null)) return v.every((x) => typeof x === 'string' && /[%％]\s*$/.test(x)) ? 'percent' : v.every((x) => readDates([x])?.grain === 'year') && /年|year/i.test(key) ? 'date' : 'number';
  const dates = readDates(v);
  if (dates) return dates.grain === 'time' ? 'time' : 'date';
  const kinds = new Set(v.map((x) => (typeof x === 'object' ? x.name ?? x.title ?? JSON.stringify(x) : String(x)))).size;
  // 大多不重複的文字是名稱，會重複的才是分類
  return kinds <= Math.max(3, Math.min(24, v.length * 0.6)) && !(NAME.test(key) && kinds === v.length) ? 'category' : 'text';
}

/** 欄位設定（名字、型態可有可無）→ [{ key, name, kind, format, unit, avg }]；沒給就從資料猜 */
export function readFields(rows, fields) {
  const given = (fields || []).map((f) => (typeof f === 'string' ? { key: f } : { ...f, key: f.key ?? f.id ?? f.name })), keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  // 給的是顯示名稱、資料卻用另一個鍵時，兩個都試
  const list = (given.length ? given.map((f) => ({ ...f, key: keys.includes(f.key) ? f.key : keys.includes(f.name) ? f.name : f.key })) : keys.map((key) => ({ key }))).filter((f) => keys.includes(f.key));
  return list.map((f) => {
    const raw = kindOf(f.type) || infer(rows, f.key), kind = ['money', 'percent', 'duration'].includes(raw) ? 'number' : raw, name = f.name ?? plainName(f.key);
    return { ...f, name, kind, format: f.format || (raw === 'number' || kind !== 'number' ? undefined : raw), avg: f.agg ? f.agg === 'avg' : raw === 'percent' || AVERAGE.test(name) || AVERAGE.test(f.key) };
  });
}

/** 各種寫法 → 物件列：表格（第一列是標題）、{ labels, series }、{ 名稱: 數字 }、一串數字 */
export function toRows(input) {
  if (!input) return [];
  if (!Array.isArray(input)) {
    if (input.labels) { const s = input.series || [{ name: '數值', values: input.values || [] }]; return input.labels.map((l, i) => ({ 名稱: l, ...Object.fromEntries(s.map((q, k) => [q.name ?? `第 ${k + 1} 組`, q.values?.[i] ?? null])) })); }
    return Object.entries(input).map(([k, v]) => ({ 名稱: k, 數值: v }));
  }
  if (!input.length) return [];
  if (Array.isArray(input[0])) {
    const head = input[0].every((c) => c === '' || c == null || toNumber(c) === null) || input[0].slice(1).some((c) => c != null && c !== '' && toNumber(c) === null), body = head ? input.slice(1) : input, used = new Set();
    const names = Array.from({ length: Math.max(...input.map((r) => r.length)) }, (_, i) => { let n = head && input[0][i] != null && input[0][i] !== '' ? String(input[0][i]) : i ? `第 ${i + 1} 欄` : '名稱'; while (used.has(n)) n += '′'; used.add(n); return n; });
    return body.map((r) => Object.fromEntries(names.map((n, i) => [n, r[i] ?? null])));
  }
  return typeof input[0] === 'object' && input[0] ? input.filter((r) => r && typeof r === 'object') : input.map((v) => ({ 數值: v }));
}

/** 次數分布：把一串數字切成整齊的幾段，數每段有幾筆 */
export function histogram(values, count = 8) {
  const v = values.filter(isNum), axis = valueAxis(v, { count, zero: false, integer: v.every(Number.isInteger) }), n = Math.max(1, Math.round((axis.max - axis.min) / axis.step)), bins = Array.from({ length: n }, (_, i) => ({ from: tidy(axis.min + i * axis.step), to: tidy(axis.min + (i + 1) * axis.step), count: 0 }));
  v.forEach((x) => { bins[Math.min(n - 1, Math.floor((x - axis.min) / axis.step + 1e-9))].count++; });
  return bins.map((b) => ({ ...b, name: `${shortNumber(b.from)}–${shortNumber(b.to)}` }));
}

// 本來就有先後的分類（星期、時段、季節、選項的順序）照順序排，不要照大小排
const ORDER = ['一二三四五六日天', '早上午,上午,中午,下午,傍晚,晚上,深夜,凌晨', '春夏秋冬', '低中高', '待辦,進行中,完成'].map((s) => (s.includes(',') ? s.split(',') : [...s]));
const bare = (t) => String(t).replace(/^(週|星期|禮拜)/, '').replace(/^早上$/, '早上午').replace(/^(春|夏|秋|冬)[天季]$/, '$1');
function naturalOrder(names, field) {
  const given = field?.options?.map((o) => String(o?.name ?? o?.label ?? o));
  if (given?.length && names.every((n) => given.includes(n) || n === '沒有填')) return (n) => (given.indexOf(n) + 1 || given.length + 1);
  const month = names.map((n) => /^(\d{1,2}) ?月$/.exec(n));
  if (names.length > 1 && month.every(Boolean)) return (n) => parseInt(n, 10);
  const list = names.length > 1 && ORDER.find((o) => names.every((n) => o.includes(bare(n))));
  return list ? (n) => list.indexOf(bare(n)) : null;
}
// 把分組結果的橫軸與序列都照本來的順序排好
function arrange(g, fx, fs) {
  const place = naturalOrder(g.data.map((r) => String(r.x)), fx), turn = fs && naturalOrder(g.series.map((s) => s.name), fs);
  return { ...g, natural: !!place, data: place ? [...g.data].sort((a, b) => place(String(a.x)) - place(String(b.x))) : g.data, series: turn ? [...g.series].sort((a, b) => turn(a.name) - turn(b.name)) : g.series };
}

const BUCKET = { day: '每天', week: '每週', month: '每月', quarter: '每季', year: '每年' };
const bucketFor = (days, grain) => { const list = ['day', 'week', 'month', 'quarter', 'year'], want = days <= 45 ? 0 : days <= 210 ? 1 : days <= 1100 ? 2 : days <= 3300 ? 3 : 4, least = Math.max(0, list.indexOf(grain)); return list[Math.max(want, least)]; };

/* ---- 建議 ---- */

/**
 * autoChart(rows, fields) → [{ chart, name, icon, title, why, score, props }]，最推薦的在最前面；沒資料回傳 []。
 * props 直接給 <Chart type=${chart} ...${props} /> 就能畫。fields 可省略，會從資料猜型態。
 */
export function autoChart(input, fields) {
  const rows = toRows(input);
  if (!rows.length) return [];
  const all = readFields(rows, fields), of = (...k) => all.filter((f) => k.includes(f.kind)), nums = of('number').filter((f) => !ID.test(f.key)), dates = of('date'), cats = of('category', 'multi'), texts = of('text'), out = [];
  const say = (f) => ({ format: f.format, unit: f.unit }), kinds = (f) => new Set(filled(rows, f.key).flat().map(String)).size, add = (chart, score, title, why, props) => out.push({ chart, name: INFO[chart].name, icon: INFO[chart].icon, title, why, score, props: { title, ...props } });
  const pack = (g) => ({ data: g.data, x: g.x, y: undefined, series: g.series, note: g.note || undefined }), agg = (f) => (f.avg ? 'avg' : 'sum'), label = all.find((f) => NAME.test(f.key) || NAME.test(f.name)) || texts[0];
  const plus = (f) => !f.avg && filled(rows, f.key).every((v) => !(toNumber(v) < 0));

  // 一看欄位名就知道的兩種
  const from = all.find((f) => FROM.test(f.key) || FROM.test(f.name)), to = all.find((f) => TO.test(f.key) || TO.test(f.name));
  if (from && to && nums.length) add('sankey', 96, nums[0].name === '數值' ? '流向' : `${nums[0].name}的流向`, '有起點、終點和數量，看得出怎麼分配', { links: rows.map((r) => ({ from: r[from.key], to: r[to.key], value: r[nums[0].key] })), ...say(nums[0]) });
  const start = all.find((f) => START.test(f.key) || START.test(f.name)), end = all.find((f) => END.test(f.key) || END.test(f.name));
  if (start && end && rows.length <= 60 && rows.some((r) => minuteOf(r[start.key]) != null)) add('wheel', 94, '一天的行程', '有開始和結束時間，排成一天 24 小時', { items: rows.map((r, i) => ({ ...r, id: r.id ?? i, start: r[start.key], end: r[end.key], title: label ? r[label.key] : '' })), now: false });

  const day = dates[0], found = day && readDates(filled(rows, day.key));
  if (found) byDate();
  if ((cats.length || label) && !(from && to && nums.length)) byName();
  if (cats.length > 1) crossed();
  if (nums.length > 1) pairs();
  if (nums.length && !day) alone();
  return out.sort((a, b) => b.score - a.score).filter((s, i, list) => list.findIndex((q) => q.chart === s.chart) === i);

  function byDate() {
    const [lo, hi] = extent(found.ts), days = (hi - lo) / DAY, grain = found.grain === 'minute' ? 'day' : found.grain, bucket = bucketFor(days, grain), once = new Set(found.ts).size === found.ts.length, every = BUCKET[bucket], split = cats.find((c) => { const k = kinds(c); return k >= 2 && k <= 6; });
    if (!nums.length) {
      add('bar', 84, `${every}幾筆`, '有日期沒有數字，先數每段時間有幾筆', pack(groupRows(rows, { x: day.key, bucket })));
      if (days >= 60) add('calendar', 80, `${day.name}分布`, '時間拉得夠長，看得出哪些日子比較多', { ...calendar(null), unit: '筆' });
      return;
    }
    const f = nums[0], near = alike(nums).slice(0, 4);
    // 一天一筆就照原樣畫；很多筆才併成每週、每月
    const raw = once && found.ts.length <= 400, props = raw ? { data: rows, x: day.key, series: near.map((n) => ({ key: n.key, name: n.name })) } : pack(groupRows(rows, { x: day.key, y: f.key, agg: agg(f), bucket })), points = raw ? found.ts.length : groupRows(rows, { x: day.key, bucket }).data.length, title = raw ? near.map((n) => n.name).join('與') : `${every}${f.avg ? '平均' : ''}${f.name}`;
    add('line', points < 2 ? 30 : f.avg || points > 14 || near.length > 1 ? 92 : 82, title, '有日期和數字，看得出怎麼變', { ...props, ...say(f) });
    if (!f.avg && points <= 62) add('bar', points <= 14 ? 90 : 78, title, '每段時間的量，用長條比較好比', { ...props, ...say(f) });
    if (split && plus(f)) { const g = pack(groupRows(rows, { x: day.key, y: f.key, agg: 'sum', split: split.key, bucket })), t = `${every}${f.name}，依${split.name}`; add('stacked', 86, t, `看總量，也看${split.name}的組成`, { ...g, ...say(f) }); if (points >= 6) add('area', 74, t, '看組成怎麼隨時間變', { ...g, ...say(f) }); }
    if (days >= 60 && found.ts.length >= 30 && plus(f)) add('calendar', 72, `每天${f.name}`, '一整年攤開，看得出習慣和空白', { ...calendar(f), ...say(f) });
  }
  function calendar(f) { return { data: rows, x: day.key, y: f ? f.key : () => 1, agg: f ? agg(f) : 'count' }; }

  function byName() {
    const c = [...cats].sort((a, b) => (kinds(a) < 2 ? 1 : 0) - (kinds(b) < 2 ? 1 : 0))[0] || label, k = kinds(c), f = nums[0];
    if (c.kind === 'text' && !f) return;
    const near = f && k === rows.length ? alike(nums).slice(0, 4) : [], several = near.length > 1, plainC = NAME.test(c.name) ? '' : c.name, title = !f ? `各${plainC || '項目'}有幾筆` : several ? near.map((n) => n.name).join('、') : plainC ? `各${plainC}的${f.avg ? '平均' : ''}${f.name}` : f.name === '數值' ? undefined : f.name, unit = f ? say(f) : { unit: '筆' }, base = day ? -14 : 0;
    const how = f ? { x: c.key, y: f.key, agg: agg(f) } : { x: c.key }, whole = arrange(groupRows(rows, how), c), flat = whole.data.map((r) => ({ name: r.x, value: r[whole.series[0].key] })), good = !f || plus(f), long = flat.some((r) => String(r.name).length > 5);
    if (f && STEP.test(c.name + c.key) && k <= 8) { const g = groupRows(rows, { ...how, sort: 'none' }); add('funnel', 91 + base, title, '有步驟，看得出在哪一步掉最多', { data: g.data.map((r) => ({ name: r.x, value: r[g.series[0].key] })), ...unit }); }
    const bars = several ? { data: rows, x: c.key, series: near.map((n) => ({ key: n.key, name: n.name })) } : pack(whole.natural ? whole : groupRows(rows, { ...how, limit: 12 }));
    add(!whole.natural && (k > 6 || long) ? 'hbar' : 'bar', 88 + base, title, k > 12 && good ? '項目很多，先看最大的幾個' : '有分類和數字，比大小', { ...bars, ...unit });
    if (good && k >= 2 && !several) add('donut', (k <= 6 ? 80 : 58) + base, title, k <= 6 ? '項目不多，看得出各占多少' : '看前幾名占多少，其餘併成其他', { data: flat, ...unit });
    if (good && k > 8 && !several) add('treemap', 68 + base, title, '項目很多，用面積看份量', { data: flat, ...unit });
  }
  // 單位一樣、大小差不多的數字才能畫在同一條軸上
  function alike(list) { const top = (n) => Math.max(0, ...filled(rows, n.key).map((v) => Math.abs(toNumber(v) || 0))), f = list[0]; return list.filter((n) => n.format === f.format && n.unit === f.unit && n.avg === f.avg && top(n) / (top(f) || 1) > 0.04 && top(n) / (top(f) || 1) < 25); }

  function crossed() {
    const [a, b] = [...cats].sort((p, q) => kinds(q) - kinds(p)), f = nums[0], how = f ? { y: f.key, agg: agg(f) } : {};
    if (kinds(b) < 2 || kinds(a) > 40 || (from && to && nums.length)) return;
    const g = arrange(groupRows(rows, { x: a.key, split: b.key, ...how }), a, b), t = `${a.name}與${b.name}${f ? '的' + f.name : ''}`, unit = f ? say(f) : { unit: '筆' };
    if (kinds(b) <= 8 && (!f || plus(f))) add('stacked', 73, t, `看每個${a.name}裡面${b.name}的組成`, { ...pack(g), ...unit });
    add('matrix', 70, t, '兩個分類交叉，看哪一格最多', { data: g.data, x: 'x', series: g.series, ...unit });
  }

  function pairs() {
    const [a, b, c] = nums, group = cats.find((q) => kinds(q) >= 2 && kinds(q) <= 6);
    if (rows.length >= 6) add('scatter', rows.length < 12 ? 60 : day || (group && kinds(group) < rows.length / 3) ? 76 : 90, `${a.name}與${b.name}`, '兩個數字放一起，看有沒有關係', { data: rows, x: a.key, y: b.key, xName: a.name, yName: b.name, xFormat: a.format, xUnit: a.unit, ...say(b), size: c && plus(c) ? c.key : undefined, sizeName: c?.name, sizeFormat: c?.format, sizeUnit: c?.unit, group: group?.key, label: label?.key, trend: !group });
    if (alike(nums).length >= 3 && rows.length <= 4 && !day) add('radar', rows.length <= 3 ? 90 : 78, '各面向比較', '面向多、對象少，一眼看出哪裡突出', { data: alike(nums).map((n) => ({ name: n.name, ...Object.fromEntries(rows.map((r, i) => [label ? String(r[label.key]) : `第 ${i + 1} 筆`, toNumber(r[n.key])])) })) });
  }

  function alone() {
    const f = nums[0], v = filled(rows, f.key).map(toNumber);
    if (rows.length === 1) { add('stat', 95, f.name, '只有一個數字，直接寫出來最清楚', { label: f.name, title: undefined, value: v[0], ...say(f) }); return; }
    if (cats.length || label || nums.length > 1) return;
    if (v.length >= 8) add('bar', 70, `${f.name}的分布`, '看大部分落在哪一段', { data: histogram(v).map((b) => ({ name: b.name, 筆數: b.count })), unit: '筆' });
    add('line', v.length >= 8 ? 66 : 80, f.name, '照順序看變化', { data: v, ...say(f) });
  }
}
