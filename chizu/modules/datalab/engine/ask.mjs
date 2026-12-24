// 把一句話變成步驟（離線規則）。只認欄名、欄裡常見的值和常用的說法；聽不懂的字會交回去，讓畫面說清楚哪裡沒聽懂。
//   readAsk('每個月吃飯花多少', cols, now) → { steps, look, left, lack } 或 null。left 是沒聽懂的字，lack 是這份資料沒有的東西（「日期」）
// look：{ type:'bar'|'line'|'donut'|'scatter'|'number'|'table', x, y, split }，要怎麼畫。
import { chineseNumber } from '../../../nl/index.mjs';
import { FNS, PARTS } from './steps.mjs';

const PART_WORDS = [['weekday', /星期幾|禮拜幾|週幾|每個?星期[一二三四五六日]?(?!的)|平日|假日/], ['hour', /幾點|哪個時段|每(個)?小時|時段/], ['month', /每一?個?月(份)?|各月(份)?|按月|逐月|哪一?個?月(份)?|月份/], ['week', /每個?(週|周|星期|禮拜)|逐週|哪一?個?(週|周|星期|禮拜)(?!幾)/], ['quarter', /每(一)?季|各季|哪一季/], ['year', /每(一)?年|各年|逐年|哪一年|歷年/], ['day', /每(一)?天|每日|逐日|哪一?天/]];
const FN_WORDS = [['avg', /平均(值|數(?!量))?|均值/], ['median', /中位數|中間值/], ['distinct', /有幾種|幾種|不同的?|不重複的?/], ['count', /幾筆|多少筆|筆數|幾次|多少次|次數|出現|幾個(?!月)|多少個|數量有?多少|有幾列|幾人|多少人/], ['sum', /加總|總和|總共|總計|合計|一共|全部|總額|總數|花了?多少(錢)?|多少錢|賺了?多少|是多少|多少/]];
const TOP = /最(高|大|多|貴|長|重|好|熱門|常見?)/, LOW = /最(低|小|少|便宜|短|輕|差|冷門)/;
const NUM = '([\\d,.]+(?:萬|千|億|k)?|[零〇一二兩三四五六七八九十百千萬億]+)', readN = (s) => { const t = String(s).replace(/,/g, ''), m = /^([\d.]+)(萬|千|億|k)?$/i.exec(t); return m ? +m[1] * ({ 萬: 1e4, 千: 1e3, 億: 1e8, k: 1e3 }[m[2]] || 1) : chineseNumber(t); };
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), two = (n) => String(n).padStart(2, '0');
// 沒有意思的字，留下來也不算聽不懂
const FILLER = /最近|目前|現在|[的了嗎呢吧啊喔是在有和與跟及或跟把被給我你想要看請問幫告訴一下知道哪個些各每個按照依據分別來算算看畫成圖表長條折線圓餅比較關係趨勢變化走勢占比比例排名排行前後名筆元塊錢？?！!。,，、：:\s「」『』()（）％%~～到至從這那份資料裡面中出現花費用多少怎麼樣為什麼如何做做成]/g;

const MONEY = /金額|費|價|收入|支出|營收|銷售|花|分數|成績|時數|數量|amount|price|total|cost|sales|score/i;

// 沒說是哪一欄時，從動詞猜：賣得最好看售出，花最多看金額
const HINTS = [[/熱銷|銷量|賣得?|賣出/, /售|銷|賣|數量|qty|sold|sales/i], [/賺了?|營收|進帳/, /營收|收入|利潤|毛利|金額|revenue|income/i], [/花了?|貴/, /金額|花費|支出|費用|價|cost|amount/i]];
const hintOf = (text, nums) => { for (const [word, col] of HINTS) { const c = word.test(text) && nums.find((x) => col.test(x.name)); if (c) return { c, word }; } return null; };
/** 「單價乘以數量」→ 先多算一欄，再拿那一欄統計 */
function product(q, nums) { const m = /\s*(乘以|乘上|乘|×|\*)\s*/.exec(q); if (!m) return null; const a = namesIn(q.slice(0, m.index), nums).hit.at(-1), b = namesIn(q.slice(m.index + m[0].length), nums).hit[0]; if (!a || !b || b.at > 2) return null; return { from: a.at, to: m.index + m[0].length + b.at + b.w.length, step: { op: 'compute', name: `${a.c.name}×${b.c.name}`, formula: `{${a.c.name}} * {${b.c.name}}` } }; }

/** 日期範圍的說法 → 一個條件 */
function when(q, c, now) {
  const [y, m] = [+now.slice(0, 4), +now.slice(5, 7)], ago = (k) => { const n = y * 12 + m - 1 - k; return `${Math.floor(n / 12)}-${two((n % 12) + 1)}`; }, is = (value) => ({ col: c.name, is: 'is', value }); let r;
  if ((r = /(\d{4})\s*[年/-]\s*(\d{1,2})\s*月?/.exec(q))) return [r[0], is(`${r[1]}-${two(r[2])}`)]; if ((r = /(\d{4})\s*年/.exec(q))) return [r[0], is(r[1])];
  if ((r = /(這|本|當)個?月/.exec(q))) return [r[0], is(ago(0))]; if ((r = /上個?月/.exec(q))) return [r[0], is(ago(1))]; if ((r = /今年/.exec(q))) return [r[0], is(String(y))]; if ((r = /去年/.exec(q))) return [r[0], is(String(y - 1))]; if ((r = /(最近|近|過去)(\d+|[一二兩三四五六七八九十]+)個?(天|週|月)/.exec(q))) { const n = readN(r[2]); if (r[3] === '月') return [r[0], { col: c.name, is: '>=', value: ago(n - 1) }]; const d = new Date(now.slice(0, 10) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - n * (r[3] === '週' ? 7 : 1) + 1); return [r[0], { col: c.name, is: '>=', value: d.toISOString().slice(0, 10) }]; }
  if ((r = /(\d{1,2}|[一二三四五六七八九十]{1,2})月(份)?/.exec(q)) && !/每個?$/.test(q.slice(0, r.index))) { const n = readN(r[1]); if (n >= 1 && n <= 12) { const has = (yy) => c.max && `${yy}-${two(n)}` <= c.max.slice(0, 7) && `${yy}-${two(n)}` >= c.min.slice(0, 7), yy = has(y) ? y : has(y - 1) ? y - 1 : +(c.max || now).slice(0, 4); return [r[0], is(`${yy}-${two(n)}`)]; } }
  return null;
}
/** 欄名：完整的先對，再試去掉「金額／名稱」這類尾巴 */
function namesIn(q, cols) {
  const hit = [], byLen = [...cols].sort((a, b) => b.name.length - a.name.length); let rest = q; for (const c of byLen) { const full = c.name.replace(/[（(].*?[)）]/g, '').trim(); for (const w of [c.name, full, full.length > 2 ? full.replace(/(名稱|編號|日期|金額|時間|類別|欄)$/, '') : ''].filter((x, i, a) => x && x.length > 1 - +(x.length === 1 && c.name.length === 1) && a.indexOf(x) === i)) { const i = rest.toLowerCase().indexOf(w.toLowerCase()); if (i >= 0) { hit.push({ c, at: i, w }); rest = rest.slice(0, i) + '\u0001'.repeat(w.length) + rest.slice(i + w.length); break; } } } return { hit: hit.sort((a, b) => a.at - b.at), rest };
}

// 「哪個月」「誰」「哪家」沒有直接說欄名，但聽得出是在問哪一欄
const PART_COL = { month: /月/, week: /週|周|星期|禮拜/, weekday: /星期|禮拜|週幾|周幾/, quarter: /季/, year: /年(?!齡|紀)/, hour: /時段|幾點/, day: /日期|日子|天/ };
const ASKED = [[/(?:哪|每|各)一?[家間](?:店家?|商家)?|哪個店/, /店|商家|門市|通路/], [/誰|(?:哪|每|各)一?[個位](?:人|同學|客人|員工)/, /姓名|名字|人|會員|客戶|顧客|業務|同學|學生|員工/], [/哪(?:裡|邊|個地方)|(?:每|各)個?(?:地方|地區)/, /地點|地區|城市|縣市|區域|地方/], [/(?:哪|每|各)一?[種類]/, /分類|類別|種類|類型/], [/(?:哪|每)一?[樣項件](?:東西|商品)?|(?:什麼|哪個)(?:東西|商品)/, /品名|商品|品項|項目|產品/]];
/** → { re, col }；問的是月份、這份資料卻沒有日期也沒有那一欄 → { re, lack }；都不是回 null */
function axisOf(q, cols) {
  if (!cols.some((c) => c.type === 'date')) for (const [part, re] of PART_WORDS) if (re.test(q)) { const col = cols.find((c) => PART_COL[part]?.test(c.name)); return col ? { re, col } : { re, lack: '日期' }; }
  for (const [re, name] of ASKED) { const col = re.test(q) && cols.find((c) => c.type === 'text' && name.test(c.name)); if (col) return { re, col }; }
  return null;
}

export function readAsk(text, cols, now = new Date().toISOString()) {
  let q = String(text || '').trim(); if (!q || !cols.length) return null; const eat = (s, re) => s.replace(re, (m) => '\u0001'.repeat(m.length)), nums = cols.filter((c) => c.type === 'number'), dates = cols.filter((c) => c.type === 'date'), cats = cols.filter((c) => c.type === 'text' || c.type === 'bool'), filters = [];
  // 1. 數字條件：「金額超過 500」「500 以上」
  const about = (i) => { const near = namesIn(q.slice(0, i), nums).hit.at(-1); return near?.c || nums[0]; };
  const CMP = [[new RegExp(`(?:介於|在)?\\s*${NUM}\\s*(?:到|至|~|～|-)\\s*${NUM}(?:\\s*(?:元|塊|之間|的))`), (m) => ({ is: 'between', value: readN(m[1]), to: readN(m[2]) })], [new RegExp(`(?:大於或?等於|至少|不低於|>=)\\s*${NUM}|${NUM}\\s*(?:元|塊)?以上`), (m) => ({ is: '>=', value: readN(m[1] ?? m[2]) })], [new RegExp(`(?:小於或?等於|最多|不超過|<=)\\s*${NUM}|${NUM}\\s*(?:元|塊)?以下`), (m) => ({ is: '<=', value: readN(m[1] ?? m[2]) })], [new RegExp(`(?:大於|超過|高於|多於|>)\\s*${NUM}`), (m) => ({ is: '>', value: readN(m[1]) })], [new RegExp(`(?:小於|低於|少於|不到|不足|<)\\s*${NUM}`), (m) => ({ is: '<', value: readN(m[1]) })]];
  if (nums.length) for (const [re, make] of CMP) { const m = re.exec(q); if (!m) continue; const w = make(m); if (w.value === null || Number.isNaN(w.value)) continue; const c = about(m.index); filters.push({ col: c.name, ...w }); q = eat(q, re); }
  // 2. 前幾名
  let limit = 0; const lm = /(?:前|最(?:高|大|多|貴|低|小|少|便宜|長|短|重|輕)的?)\s*(\d+|[一二兩三四五六七八九十]+)\s*(?:名|筆|個|大|項|位|列)?|(?:top)\s*(\d+)/i.exec(q); if (lm) { limit = readN(lm[1] ?? lm[2]) || 0; if (/^前|^top/i.test(lm[0])) q = eat(q, new RegExp(esc(lm[0]))); else q = q.replace(lm[0], lm[0].replace(/\s*(\d+|[一二兩三四五六七八九十]+)\s*(名|筆|個|大|項|位|列)?$/, '\u0001')); }
  // 3. 欄裡的值：「吃飯」→ 分類是吃飯；前面有「除了／不含」就是排除
  for (const c of cats) { const got = []; let not = false; for (const { v } of [...(c.top || [])].filter((x) => typeof x.v === 'string' && x.v.length > 1).sort((a, b) => b.v.length - a.v.length)) { const i = q.toLowerCase().indexOf(v.toLowerCase()); if (i < 0) continue; const k = i + v.length, before = q.slice(Math.max(0, i - 3), i); if (/除了|不含|排除|不算|扣掉|沒有$/.test(before)) not = true; got.push(v); q = q.slice(0, i) + '\u0001'.repeat(k - i) + q.slice(k); } if (got.length) filters.push({ col: c.name, is: not ? 'not' : 'is', value: got.length > 1 ? got : got[0] }); } if (filters.some((w) => w.is === 'not')) q = eat(q, /除了|不含|排除|不算|扣掉|以外/g);
  // 4. 切日期的刻度要先認，「每個月」才不會被當成幾月
  let part = null; for (const [k, re] of PART_WORDS) if (dates.length && re.test(q)) { part = k; q = eat(q, re); break; } const trend = /趨勢|變化|走勢|成長/.test(q);
  if (dates.length) { const near = namesIn(q, dates).hit[0]?.c || dates[0], w = when(q, near, now); if (w) { filters.push(w[1]); q = q.replace(w[0], '\u0001'); } }
  const axis = axisOf(q, cols); if (axis) q = eat(q, axis.re);
  // 5. 算法
  const fnHit = FN_WORDS.find(([, re]) => re.test(q)), top = TOP.test(q), low = LOW.test(q); for (const [, re] of FN_WORDS) q = eat(q, re); const share = /占比|比例|佔比|百分比|佔|占/.test(text), relate = /關係|相關|關聯|影響/.test(text); let fn = fnHit?.[0]; q = eat(eat(q, TOP), LOW);
  const times = product(q, nums); if (times) q = q.slice(0, times.from) + '\u0001'.repeat(times.to - times.from) + q.slice(times.to); const hint = times || namesIn(q, nums).hit.length ? null : hintOf(q, nums); if (hint) q = eat(q, hint.word);
  const { hit, rest } = namesIn(q, cols), nHit = hit.filter((h) => h.c.type === 'number'), gHit = hit.filter((h) => h.c.type !== 'number' && !(h.c.type === 'date' && !part && !trend)), left = rest.replace(/\u0001/g, '').replace(FILLER, ''), where = [...(filters.length ? [{ op: 'filter', where: filters }] : []), ...(times ? [times.step] : [])], out = (steps, look) => ({ steps: [...where, ...steps], look, left, ...(axis?.lack && { lack: axis.lack }) });

  if (fn === 'count' && (hint || nHit.length) && !/筆|列|次/.test(text)) fn = 'sum';                       // 「賣出幾個」要加起來，不是數有幾列
  if (relate && nHit.length > 1) return out([], { type: 'scatter', x: nHit[0].c.name, y: nHit[1].c.name });
  const money = (times && { name: times.step.name, type: 'number' }) || nHit[0]?.c || (fn === 'count' || fn === 'distinct' ? null : hint?.c) || (fn === 'count' || fn === 'distinct' ? null : nums.find((c) => MONEY.test(c.name)) || nums.find((c) => !c.unique && c !== axis?.col)), byCol = [...(axis?.col ? [{ col: axis.col.name }] : []), ...gHit.filter((h) => h.c.type !== 'date' && h.c !== axis?.col).map((h) => ({ col: h.c.name }))], bare = !times && !nHit.length && !gHit.length && !axis?.col && !part && !trend && !filters.length && !fn && !top && !low; if (bare) return null;
  if (part || trend) { const c = hit.find((h) => h.c.type === 'date')?.c || dates[0]; if (c) { const by = part || (c.days <= 62 ? 'day' : c.days <= 1500 ? 'month' : 'year'); byCol.unshift({ col: c.name, by }); } }
  // 「分類有幾種」問的是分類自己，不是照分類分組
  if (fn === 'distinct' && byCol.length && !part) { const c = byCol.pop(); const v = { col: c.col, fn: 'distinct' }; return out([{ op: 'group', by: byCol, values: [v] }], { type: byCol.length ? 'bar' : 'number' }); }
  // 「金額最高的 5 筆」：不分組，直接排那幾列；「哪個分類最多」：分組再排
  if (!byCol.length && (top || low || limit) && money && !fn) return out([{ op: 'sort', by: [{ col: money.name, desc: !low }] }, { op: 'limit', n: limit || 5 }], { type: 'table', rank: money.name });
  fn ||= money ? (/分數|成績|評分|溫度|體重|價格|單價|年齡|率|score|rating|age/i.test(money.name) && byCol.length ? 'avg' : 'sum') : 'count';
  const value = fn === 'count' || !money ? { fn: 'count' } : { col: money.name, fn }, steps = [{ op: 'group', by: byCol.slice(0, 2), values: [value] }], name = value.fn === 'count' ? '筆數' : `${value.col}（${FNS[value.fn]}）`; if (!byCol.length) return out(steps, { type: 'number' });
  const timed = !!byCol[0].by && !['weekday', 'hour'].includes(byCol[0].by); if (!timed && !byCol[0].by) steps.push({ op: 'sort', by: [{ col: name, desc: !low }] }); if (limit && byCol.length === 1) { if (timed || byCol[0].by) steps.push({ op: 'sort', by: [{ col: name, desc: !low }] }); steps.push({ op: 'limit', n: limit }); }
  return out(steps, { type: share && byCol.length === 1 ? 'donut' : timed && !limit ? 'line' : 'bar', ...(low ? { low: true } : {}) });
}

/** 看這份資料能問什麼，給幾個點一下就有答案的問題 */
export function ideas(cols) {
  const nums = cols.filter((c) => c.type === 'number' && !/編號|代號|序號|^id$|_id$|年$/i.test(c.name)), num = nums.find((c) => MONEY.test(c.name)) || nums[0], cat = cols.filter((c) => c.category && c.distinct <= 30).sort((a, b) => /類|別|種/.test(b.name) - /類|別|種/.test(a.name))[0], day = cols.find((c) => c.type === 'date'), avg = num && /分數|成績|評分|率|價格|單價|年齡|溫度/.test(num.name), out = [];
  if (num && cat) out.push(`每個${cat.name}的${num.name}${avg ? '平均' : '總和'}`); if (num && day) out.push(day.days > 62 ? `每個月的${num.name}${avg ? '平均' : '總和'}` : `每天的${num.name}${avg ? '平均' : '總和'}`); if (num) out.push(`${num.name}最高的 5 筆`); if (cat) out.push(`${cat.name}的比例`); if (!num && day) out.push(`每個月有幾筆`); return [...new Set(out)].slice(0, 4);
}
export { PARTS };
