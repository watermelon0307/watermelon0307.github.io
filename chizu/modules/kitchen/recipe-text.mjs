// 食譜的文字：讀材料與步驟、依人數換算份量、找出要計時的地方、和冰箱比對。純函式。
import { COUNT, NUM, WEIGHT, foodInfo, numberOf } from './foods.mjs';

const SPOON = '大匙|小匙|茶匙|湯匙|匙|量杯|tbsp|tsp|cup|cups|tbsps|tsps|oz|撮|滴|指節|節|小把|小撮';
const UNIT = `${SPOON}|${WEIGHT}|${COUNT}`, LOOSE = '少許|適量|些許|一點點|一點|依喜好|隨意|酌量|不限';
const clean = (s) => s.replace(/[\u3000\t]/g, ' ').replace(/^\s*(?:[-*・•●○◦▪☐✓]|\d+[.、)）])\s*/, '').trim();

/** 「番茄 2 顆」「1/2 顆洋蔥」「鹽 少許」「牛奶 300ml（常溫）」→ { name, qty, max, unit, note } */
export function readIngredient(line) {
  let s = clean(line), note = ''; s = s.replace(/[（(]([^）)]*)[）)]/g, (_, n) => { note = note ? note + '、' + n : n; return ' '; }).trim(); let m;
  const make = (name, qty = null, unit = '', max = null) => ({ name: name.replace(/[：:]\s*$/, '').replace(/^的|的$/g, '').trim(), qty, max, unit: unit || '', note });
  if ((m = new RegExp(`^(.+?)[\\s：:]*(${LOOSE})$`).exec(s)) || (m = new RegExp(`^(${LOOSE})的?\\s*(.+)$`).exec(s))) { const loose = new RegExp(`^(?:${LOOSE})$`).test(m[1]); return { ...make(loose ? m[2] : m[1]), unit: loose ? m[1] : m[2] }; }
  if ((m = new RegExp(`^(${NUM})\\s*(?:[-~～–到至]\\s*(${NUM}))?\\s*(${UNIT})\\s*的?\\s*(.+)$`).exec(s))) return make(m[4], numberOf(m[1]), m[3], numberOf(m[2]));
  if ((m = new RegExp(`^(.+?)[\\s：:]*(?:約\\s*)?(${NUM})\\s*(?:[-~～–到至]\\s*(${NUM}))?\\s*(${UNIT})?(半)?\\s*(.*)$`).exec(s)) && numberOf(m[2]) !== null && (m[4] || /^\d/.test(m[2]))) { if (m[6]) note = [note, m[6]].filter(Boolean).join('、'); return make(m[1], numberOf(m[2]) + (m[5] ? 0.5 : 0), m[4], numberOf(m[3])); }
  return make(s);
}
const HEAD_I = /^(?:所需)?(?:材料|食材|用料|備料|配料|調味料|調味|醬料|醃料|醬汁|ingredients?)(?:清單|準備)?(?:\s*[（(].*[）)])?\s*[：:]?\s*/i, HEAD_S = /^(?:作法|做法|步驟|製作方式|烹調方式|料理步驟|directions?|instructions?|steps?|method)\s*[：:]?\s*/i;
const lines = (t) => String(t).replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
/** 一行寫了好幾樣就拆開；括號裡的頓號不算。「鹽、糖 各 1 小匙」兩樣都是 1 小匙 */
function splitItems(s) {
  const out = ['']; let depth = 0; for (const c of s) { if (/[（(]/.test(c)) depth++; if (/[）)]/.test(c)) depth--; if (!depth && /[、，,;；]/.test(c)) out.push(''); else out[out.length - 1] += c; }
  const each = /^(.+?)\s*各\s*(.+)$/.exec(out.at(-1)), list = each ? [...out.slice(0, -1), each[1]].map((x) => `${x.trim()} ${each[2]}`) : out;
  return list.map((x) => x.trim()).filter(Boolean);
}
/** 步驟寫成一整段時：有編號照編號切，很長的照句子切 */
function splitSteps(s) {
  const marked = s.split(/\s*(?:^|\s)(?=\d+[.、)）]\s*\D)/).map((x) => x.trim()).filter(Boolean); if (marked.length > 1) return marked;
  return s.length > 60 ? s.split(/。\s*/).filter((x) => x.trim()).map((x) => x + '。') : [s];
}
const minutesIn = (s) => { const h = /(\d+(?:\.\d+)?|[一二兩三四五半])\s*個?\s*小時(半)?/.exec(s), m = /(\d+)\s*分/.exec(s); const v = (h ? (numberOf(h[1]) + (h[2] ? 0.5 : 0)) * 60 : 0) + (m ? +m[1] : 0); return v || null; };

/** 貼上的一整段食譜 → { title, serves, minutes, items, steps, found }。看不出材料或步驟時 found 會是 false */
export function readRecipe(text) {
  const out = { title: '', serves: null, minutes: null, items: [], steps: [] }; let part = '';
  for (const raw of lines(text)) {
    const l = clean(raw), serves = /(\d+|[一二兩三四五六七八十]+)\s*(?:[-~到]\s*\d+\s*)?人份?/.exec(l);
    if (serves && !out.serves) out.serves = numberOf(serves[1]);
    if (/時間|分鐘|小時/.test(l) && l.length < 26 && part !== 'steps' && !out.minutes) { const n = minutesIn(l); if (n) { out.minutes = n; if (!readIngredient(l).unit || /時間/.test(l)) continue; } }
    if (HEAD_I.test(l)) { part = 'items'; const rest = l.replace(HEAD_I, ''); if (rest) out.items.push(...splitItems(rest)); continue; }
    if (HEAD_S.test(l)) { part = 'steps'; const rest = l.replace(HEAD_S, ''); if (rest) out.steps.push(...splitSteps(rest)); continue; }
    if (part === 'items') { if (/人份$/.test(l) && l.length < 8) continue; out.items.push(...splitItems(l)); continue; }
    if (part === 'steps') { out.steps.push(l); continue; }
    if (!out.title) { out.title = l.replace(/[（(]?\d+\s*人份?[）)]?/, '').replace(/^#+\s*/, '').replace(/的?(?:食譜|作法|做法)$/, '').trim(); continue; }
    const i = readIngredient(l); if ((i.qty !== null || i.unit) && l.length < 24) out.items.push(l); else if (out.items.length) out.steps.push(l);
  }
  out.items = out.items.map(readIngredient).filter((i) => i.name && i.name.length < 30); out.steps = out.steps.map((s) => s.replace(/^\s*(?:步驟|step)?\s*[一二三四五六七八九十\d]+\s*[.、:：)）]\s*/i, '').trim()).filter(Boolean);
  return { ...out, found: out.items.length > 0 && out.steps.length > 0 };
}
/** 寫成可以貼給別人的文字 */
export const recipeText = (r, serves = r.serves) => [`${r.title}（${serves || 2} 人份${r.minutes ? `，約 ${r.minutes} 分鐘` : ''}）`, '', '材料', ...r.items.map((i) => `・${i.name} ${amount(i, (serves || r.serves || 1) / (r.serves || 1))}`.trimEnd()), '', '作法', ...r.steps.map((s, i) => `${i + 1}. ${s}`)].join('\n');

// ---------- 份量 ----------
const FINE = new RegExp(`^(?:${WEIGHT}|cc)$`, 'i'), PARTS = [[0, ''], [0.25, '1/4'], [1 / 3, '1/3'], [0.5, '1/2'], [2 / 3, '2/3'], [0.75, '3/4'], [1, '']];
/** 1.5 → 「1 又 1/2」；克與毫升取整數 */
export function qtyText(n, unit = '') {
  if (n === null || n === undefined) return '';
  if (FINE.test(unit)) return n < 10 ? String(Math.round(n * 10) / 10) : String(n < 100 ? Math.round(n) : Math.round(n / 5) * 5);
  const whole = Math.floor(n), near = PARTS.reduce((a, b) => (Math.abs(b[0] - (n - whole)) < Math.abs(a[0] - (n - whole)) ? b : a)), base = whole + (near[0] === 1 ? 1 : 0);
  return near[1] ? (base ? `${base} 又 ${near[1]}` : near[1]) : String(base || (n > 0 ? '1/4' : 0));
}
export const amount = (i, k = 1) => (i.qty === null || i.qty === undefined ? i.unit || '' : `${qtyText(i.qty * k, i.unit)}${i.max ? `–${qtyText(i.max * k, i.unit)}` : ''} ${i.unit}`.trim());

/** 步驟裡寫到的時間：「小火煮 10 分鐘」→ [{ label:'10 分鐘', seconds:600, at, end }]；「3–5 分鐘」先提醒早的那個 */
export function timersIn(step) {
  const re = new RegExp(`(${NUM})\\s*(?:[-~～–到至]\\s*(${NUM}))?\\s*(個半|個)?\\s*(小時半|小時|分鐘半|分鐘|分半|秒鐘|秒)`, 'g'), out = []; let m;
  while ((m = re.exec(step))) { const n = numberOf(m[1]); if (!n) continue; const half = /半/.test((m[3] || '') + m[4]) ? 0.5 : 0, base = /小時/.test(m[4]) ? 3600 : /秒/.test(m[4]) ? 1 : 60; out.push({ label: m[0].replace(/\s+/g, ' '), seconds: Math.round((n + half) * base), at: m.index, end: m.index + m[0].length }); }
  return out;
}

// ---------- 和冰箱比對 ----------
export const STAPLES = ['鹽', '糖', '油', '水', '胡椒', '醬油', '米酒', '醋', '太白粉', '香油', '熱水', '冰水', '開水', '沙拉油', '橄欖油', '胡椒粉', '白胡椒粉', '黑胡椒', '砂糖'];
const SAME = [['番茄', '西紅柿', '牛番茄', '小番茄'], ['蛋', '雞蛋', '全蛋', '蛋液', '蛋黃', '蛋白', '土雞蛋'], ['蔥', '青蔥', '蔥花', '蔥段', '蔥絲'], ['蒜', '大蒜', '蒜頭', '蒜末', '蒜片', '蒜泥', '蒜瓣'], ['薑', '薑片', '薑絲', '老薑', '嫩薑', '薑末'], ['白飯', '飯', '剩飯', '隔夜飯'], ['馬鈴薯', '洋芋', '土豆'], ['紅蘿蔔', '胡蘿蔔'], ['花椰菜', '青花菜', '綠花椰', '西蘭花'], ['玉米', '玉米粒', '甜玉米', '玉米罐頭'], ['起司', '乳酪', '起司片', '乳酪絲', '起司粉'], ['吐司', '土司'], ['牛奶', '鮮奶', '鮮乳'], ['九層塔', '羅勒'], ['蛤蜊', '蛤蠣'], ['豆腐', '嫩豆腐', '板豆腐']];
const FAMILY = [['雞肉', /雞(?!蛋|粉|湯|汁)/], ['豬肉', /豬|五花|梅花肉|里肌|排骨|絞肉|肉絲|肉片/], ['牛肉', /牛(?!奶|番茄|蒡|油)/], ['魚', /魚(?!丸|板|露)|鮭|鯛|鱈|鯖/], ['蝦', /蝦(?!米|餅)/], ['菇', /菇|木耳/], ['青菜', /菠菜|空心菜|地瓜葉|小白菜|青江菜|油菜|芥藍|莧菜|A菜|水蓮|青菜/], ['麵條', /麵(?!包|粉|筋|線)/]];
const bare = (s) => String(s || '').replace(/^(?:新鮮|有機|冷凍|切好的|大|小|中|嫩|熟|無鹽|去骨|去皮|帶皮|水煮|市售)+/, '').replace(/[（(].*$/, '').trim();
const canon = (s) => { const b = bare(s), g = SAME.find((l) => l.includes(b)); return g ? g[0] : b; };
/** 食譜要的這樣，家裡這樣算不算有：「蛋」＝「雞蛋」；食譜只寫「雞肉」時雞胸、雞腿都算 */
export function sameFood(need, have) {
  const a = canon(need), b = canon(have); if (!a || !b) return false; if (a === b) return true;
  const ia = foodInfo(a), ib = foodInfo(b); if (ia.name && ib.name && ia.aisle !== ib.aisle) return false;                 // 番茄和番茄醬、牛奶和牛奶糖不是同一樣
  if (ia.name && ib.name && ia.name !== ib.name && !ib.name.includes(ia.name) && !ia.name.includes(ib.name)) { const f = FAMILY.find(([n]) => n === a); return !!f && f[1].test(b); }
  if ((b.includes(a) && a.length > 1) || (a.includes(b) && b.length > 1)) return true;
  const f = FAMILY.find(([n]) => n === a); return !!f && f[1].test(b);
}
export const isStaple = (name, own = STAPLES) => own.some((s) => canon(name) === canon(s));
/** → { have:[{ item, food }], miss:[item], staple:[item], ratio, soon:[food] }。foods 要照到期日排好，快過期的先用 */
export function compare(recipe, foods, { staples = STAPLES, soonBy = null } = {}) {
  const have = [], miss = [], staple = [];
  for (const item of recipe.items || []) { const food = foods.find((f) => sameFood(item.name, f.title)); if (food) have.push({ item, food }); else if (isStaple(item.name, staples)) staple.push(item); else miss.push(item); }
  const n = have.length + miss.length; return { have, miss, staple, ratio: n ? have.length / n : 0, soon: soonBy ? have.map((h) => h.food).filter((f) => f.expire && f.expire <= soonBy) : [] };
}
/** 用現有的東西能煮什麼：缺得少、用得到快過期的排前面 */
export function whatToCook(recipes, foods, opts = {}) {
  return recipes.map((recipe) => ({ recipe, ...compare(recipe, foods, opts) })).filter((r) => r.have.length).sort((a, b) => score(b) - score(a) || (a.recipe.minutes || 99) - (b.recipe.minutes || 99));
}
const score = (r) => r.ratio * 2 + Math.min(r.soon.length, 3) * 0.35 - Math.min(r.miss.length, 6) * 0.16;

/** 菜單 → 要買的：同樣的材料加在一起，冰箱有的先扣掉 */
export function needFor(plans, foods, { staples = STAPLES } = {}) {
  const need = new Map();
  for (const { recipe, serves } of plans) for (const i of recipe.items || []) {
    if (isStaple(i.name, staples)) continue; const key = canon(i.name), k = (serves || recipe.serves || 1) / (recipe.serves || 1), x = need.get(key) || { name: bare(i.name) || i.name, parts: [], for: [] };
    if (i.qty !== null && i.qty !== undefined) { const p = x.parts.find((y) => y.unit === i.unit); if (p) p.qty += (i.max || i.qty) * k; else x.parts.push({ qty: (i.max || i.qty) * k, unit: i.unit }); }
    if (!x.for.includes(recipe.title)) x.for.push(recipe.title); need.set(key, x);
  }
  const out = [], home = [];
  for (const x of need.values()) { const food = foods.find((f) => sameFood(x.name, f.title)), text = x.parts.map((p) => `${qtyText(p.qty, p.unit)} ${p.unit}`.trim()).join('＋'); (food ? home : out).push({ name: x.name, amount: text, for: x.for, food }); }
  return { buy: out, home };
}
