// 矛盾：同一個主張正反都有證據，或不同來源說的數字對不起來。只標出來給人看，不判斷誰對。純函式。
const UNIT = { '%': '%', '％': '%', percent: '%', 倍: '倍', 年: '年', year: '年', 個月: '個月', month: '個月', 週: '週', 周: '週', week: '週', 天: '天', 日: '天', day: '天', 小時: '小時', hour: '小時', 分鐘: '分鐘', minute: '分鐘', 秒: '秒', second: '秒', 公里: '公里', km: '公里', 公尺: '公尺', 公分: '公分', cm: '公分', 公斤: '公斤', kg: '公斤', 公克: '公克', 毫克: '毫克', mg: '毫克', 噸: '噸', 公升: '公升', 元: '元', 美元: '美元', 人: '人', 次: '次', 度: '度', 歲: '歲' }, BIG = { 千: 1e3, 萬: 1e4, 億: 1e8, million: 1e6, billion: 1e9 };
const RE = /(第\s*)?(\d[\d,]*(?:\.\d+)?)\s*(千|萬|億|million|billion)?\s*(%|％|percent|成|倍|個月|小時|分鐘|公里|公尺|公分|公斤|公克|毫克|公升|美元|years?|months?|weeks?|days?|hours?|minutes?|seconds?|km|cm|kg|mg|年|週|周|天|日|秒|噸|元|人|次|度|歲)(?![a-z])/gi, ZH = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
/** 一句話裡帶單位的數字 → [{ n, unit, text }]。年份、日期、第幾次不算 */
export function numbersIn(raw) {
  const s = String(raw || ''), out = []; for (const m of s.matchAll(RE)) { const [text, nth, num, big, u] = m, unit = u.toLowerCase(), v = parseFloat(num.replace(/,/g, '')) * (BIG[big] || 1); if (nth || (unit === '年' && !big && /^\d{3,4}$/.test(num)) || (unit === '日' && /月\s*$/.test(s.slice(0, m.index)))) continue; out.push(unit === '成' ? { n: v * 10, unit: '%', text: text.trim() } : { n: v, unit: UNIT[unit] || UNIT[unit.replace(/s$/, '')] || unit, text: text.trim() }); }
  for (const m of s.matchAll(/([一二兩三四五六七八九])成(?!為|立|功|長|本|分|年|人|員|績|果|熟|品|交|名)/g)) out.push({ n: ZH[m[1]] * 10, unit: '%', text: m[0] }); return out;
}
/** 掛在同一個主張上的證據 → [{ type:'sides', for, against } | { type:'number', unit, items:[{ id, sourceId, text, n }] }] */
export function clashesOf(list) {
  const out = [], pro = list.filter((e) => e.stance === 'for').length, con = list.filter((e) => e.stance === 'against').length; if (pro && con) out.push({ type: 'sides', for: pro, against: con });
  const by = new Map(); for (const e of list) { const nums = numbersIn(e.quote || e.note), seen = new Map(); for (const x of nums) seen.set(x.unit, seen.has(x.unit) ? null : x); for (const [unit, x] of seen) if (x) (by.get(unit) || by.set(unit, []).get(unit)).push({ id: e.id, sourceId: e.sourceId, text: x.text, n: x.n }); }   // 一句裡同單位的數字有兩個以上，分不出在說哪一個，不比
  for (const [unit, items] of by) { const max = Math.max(...items.map((x) => x.n)), min = Math.min(...items.map((x) => x.n)); if (new Set(items.map((x) => x.sourceId)).size > 1 && max - min > Math.abs(max) * 0.05) out.push({ type: 'number', unit, items }); } return out;
}
