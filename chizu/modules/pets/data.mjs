// Mofutopia 的資料與算法。
//   pet       { title 名字, nick, species, breed, sex, neutered, birth, home 到家日, … , look 像素造型, room { theme, items }, vet, insurer, photo, docs }
//   petlog    { petId, type, date, time, value, what, note, by, planId, slot, foodId, photos }　每一件做過的事
//   petplan   { petId, type, title, times:['08:00'] 每天 ｜ every:{ n, unit } + next 週期, days, start, end, dose, clinic, who, note, paused }
//   petfood petreport petmoment petdevice 見各自的檔案。花費記在收支（expense.petId），不另存一份。
// 沒有紀錄就是「未記錄」：這裡只整理事實，不推測健康狀態，也沒有任何因為沒登入、沒記而扣分的東西。
import * as ledger from '../ledger/data.mjs';
import { isOn } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today, addDays, addMonths, diffDays, hm, mins, weekday, daysOf } from '../../core/time.mjs';
import { earn, takeBack } from '../../core/leaf.mjs';
import { SPECIES } from '../../pixel/kinds.mjs';

export { SPECIES };
export const KIND_ICON = { cat: 'cat', dog: 'dog', rabbit: 'rabbit', hamster: 'rat', guinea: 'rat', chinchilla: 'squirrel', hedgehog: 'squirrel', glider: 'squirrel', ferret: 'squirrel', bird: 'bird', gecko: 'worm', turtle: 'turtle', fish: 'fish', other: 'paw-print' };
const T = (id, name, icon, group, tint, more) => ({ id, name, icon, group, tint, ...more });
export const TYPES = [
  T('feed', '餵食', 'utensils', 'day', 'caramel', { unit: 'g', done: '吃過了' }), T('water', '飲水', 'droplets', 'day', 'sea', { unit: 'ml', done: '換好了' }), T('weight', '體重', 'scale', 'day', 'taro', { unit: 'kg' }), T('appetite', '食慾', 'soup', 'day', 'caramel', { opts: ['吃很少', '比平常少', '正常', '胃口好'] }),
  T('toilet', '排泄', 'toilet', 'day', 'cocoa', { opts: ['大便', '小便', '大小便'], opts2: ['成形', '偏軟', '稀', '偏乾', '有異狀'] }), T('sleep', '睡眠', 'moon', 'day', 'taro', { unit: '分鐘' }), T('play', '玩耍', 'activity', 'day', 'matcha', { unit: '分鐘' }), T('walk', '散步', 'footprints', 'day', 'matcha', { unit: '分鐘' }),
  T('temp', '體溫', 'thermometer', 'health', 'strawberry', { unit: '°C' }), T('symptom', '症狀', 'clipboard-list', 'health', 'strawberry', { opts: ['輕微', '明顯', '嚴重'] }), T('med', '用藥', 'pill', 'health', 'strawberry', { done: '餵好了' }), T('vaccine', '疫苗', 'syringe', 'health', 'sea', { done: '打好了' }),
  T('wormin', '體內驅蟲', 'tablets', 'health', 'taro', { done: '完成' }), T('wormout', '體外驅蟲', 'shield', 'health', 'taro', { done: '完成' }), T('checkup', '健康檢查', 'microscope', 'health', 'sea', { done: '檢查好了' }), T('visit', '就醫', 'stethoscope', 'health', 'strawberry', { done: '看完了' }),
  T('bath', '洗澡', 'bath', 'care', 'sea'), T('nail', '剪指甲', 'scissors', 'care', 'caramel'), T('brush', '梳毛', 'brush', 'care', 'taro'), T('teeth', '刷牙', 'smile', 'care', 'sea'), T('ear', '清潔耳朵', 'ear', 'care', 'caramel'), T('litter', '清理貓砂', 'trash-2', 'care', 'cocoa'), T('cage', '籠舍清潔', 'house', 'care', 'matcha'), T('fountain', '飲水機清潔', 'filter', 'care', 'sea'), T('toy', '玩具清潔', 'toy-brick', 'care', 'caramel'), T('groom', '美容', 'sparkles', 'care', 'strawberry'), T('other', '其他照護', 'paw-print', 'care', 'gray')
];
export const TYPE = Object.fromEntries(TYPES.map((t) => [t.id, t]));
export const CARE = TYPES.filter((t) => t.group === 'care').map((t) => t.id), MEDICAL = ['vaccine', 'wormin', 'wormout', 'med', 'checkup', 'visit'];
export const FOODS = ['乾糧', '濕糧', '主食罐', '副食罐', '鮮食', '凍乾', '零食', '營養品', '處方飼料'];
const FIT = { litter: ['cat', 'rabbit', 'ferret', 'chinchilla'], cage: ['rabbit', 'hamster', 'guinea', 'chinchilla', 'hedgehog', 'glider', 'ferret', 'bird', 'gecko', 'turtle', 'fish'], walk: ['dog'], brush: ['cat', 'dog', 'rabbit', 'guinea', 'ferret', 'chinchilla'], teeth: ['cat', 'dog', 'ferret'], ear: ['cat', 'dog', 'rabbit', 'ferret'], bath: ['cat', 'dog', 'ferret', 'turtle', 'hedgehog'], nail: ['cat', 'dog', 'rabbit', 'hamster', 'guinea', 'hedgehog', 'ferret', 'bird', 'glider'], fountain: ['cat', 'dog'], groom: ['cat', 'dog', 'rabbit'] };
/** 這種動物通常用得到的放前面；其他的還是選得到 */
export const fits = (type, p) => !FIT[type] || p?.species === 'other' || FIT[type].includes(p?.species);

// ── 寵物 ──
export const pets = () => store.all('pet', { archived: false }).slice().sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.createdAt.localeCompare(b.createdAt));
export const past = () => store.where('pet', (p) => p.archived);
export const current = () => { const l = pets(), id = settings.get('pets.now'); return l.find((p) => p.id === id) || l[0] || null; };
export const setCurrent = (id) => settings.set('pets.now', id);
export const nameOf = (p) => p?.title || '毛孩';
export const canEdit = (p) => p?.role !== 'view';
export function ageOf(p, on = today()) { if (!p?.birth || p.birth > on) return ''; const [y, m, d] = p.birth.split('-').map(Number), [Y, M, D] = on.split('-').map(Number); let n = (Y - y) * 12 + M - m - (D < d ? 1 : 0); if (n < 0) n = 0; const a = Math.floor(n / 12), b = n % 12; return n < 1 ? `${diffDays(p.birth, on)} 天` : a ? `${a} 歲${b ? ` ${b} 個月` : ''}` : `${b} 個月`; }
/** 相伴第幾天：到家那天是第 1 天；離開之後停在那一天 */
export const daysWith = (p, on = today()) => (p?.home && p.home <= on ? diffDays(p.home, p.passed && p.passed < on ? p.passed : on) + 1 : 0);
export const lineOf = (p) => [p?.breed || SPECIES[p?.species]?.name, ageOf(p, p?.passed || today())].filter(Boolean).join('・');
export const isBirthday = (p, on = today()) => !!p?.birth && !p.passed && p.birth.slice(5) === on.slice(5) && p.birth < on;
export function nextYearly(md, on = today()) { const y = +on.slice(0, 4), a = `${y}-${md}`; return a >= on ? a : `${y + 1}-${md}`; }

// ── 誰記的 ──
export const people = () => settings.get('pets.people', []);
export const me = () => settings.get('pets.me', '') || '我';
export const helpers = () => people().filter((x) => !x.until || x.until >= today());

// ── 紀錄 ──
const byTime = (a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '') || a.createdAt.localeCompare(b.createdAt);
export const logs = (petId, { type, from, to } = {}) => store.where('petlog', (o) => o.petId === petId && (!type || (Array.isArray(type) ? type.includes(o.type) : o.type === type)) && (!from || o.date >= from) && (!to || o.date <= to)).sort(byTime);
export const last = (petId, type) => logs(petId, { type }).at(-1) || null;
export function log(petId, type, o = {}) {
  const p = store.peek(petId), t = TYPE[type]; if (!p || !t) throw new Error('找不到這隻寵物'); if (!canEdit(p)) throw new Error('這份檔案是唯讀的');
  const date = o.date || today(); return store.tx(`${nameOf(p)}：${t.name}`, () => {
    const l = store.create('petlog', { by: me(), time: date === today() ? hm() : null, ...o, petId, type, date, title: `${nameOf(p)} ${t.name}` });
    if (l.foodId) { const f = store.peek(l.foodId); if (f && f.left != null && l.value) store.update(f.id, { left: Math.max(0, +(f.left - l.value).toFixed(1)) }); } return l;
  });
}
export function dropLog(id) { const o = store.peek(id); if (!o) return; store.tx('刪除紀錄', () => { store.remove(id); if (o.foodId && o.value) { const f = store.peek(o.foodId); if (f?.left != null) store.update(f.id, { left: +(f.left + o.value).toFixed(1) }); } }); }
const FACE = { appetite: 'opts', toilet: 'opts', symptom: 'opts' };
export function say(o) {
  const t = TYPE[o.type]; if (!t) return ''; const v = o.value;
  if (o.type === 'feed') return [o.what || o.food, v ? `${v} g` : ''].filter(Boolean).join(' '); if (o.type === 'walk') return [v && `${v} 分鐘`, o.km && `${o.km} 公里`, o.what].filter(Boolean).join('・');
  if (o.type === 'symptom') return [o.what, t.opts[(v || 1) - 1]].filter(Boolean).join('・'); if (o.type === 'toilet') return [t.opts[v], t.opts2[o.state]].filter(Boolean).join('・'); if (FACE[o.type]) return t.opts[v] || '';
  return [v != null && v !== '' && t.unit ? `${v} ${t.unit}` : '', o.what].filter(Boolean).join('・');
}
export const feedsOn = (petId, d = today()) => logs(petId, { type: 'feed', from: d, to: d });
export const sumOf = (l) => l.reduce((a, o) => a + (+o.value || 0), 0);

// ── 照護計畫 ──
export const UNITS = { day: '天', week: '週', month: '個月', year: '年' };
export const everyText = (p) => (p.times?.length && !p.every ? (p.days?.length ? '每週' + p.days.map((d) => '一二三四五六日'[d - 1]).join('、') : '每天') : p.every ? (p.every.n === 1 ? { day: '每天', week: '每週', month: '每月', year: '每年' }[p.every.unit] : `每 ${p.every.n} ${UNITS[p.every.unit]}`) : '一次');
export const addEvery = (d, e) => (!e ? null : e.unit === 'day' ? addDays(d, e.n) : e.unit === 'week' ? addDays(d, e.n * 7) : addMonths(d, e.n * (e.unit === 'year' ? 12 : 1)));
export const plans = (petId, { all } = {}) => store.where('petplan', (p) => (!petId || p.petId === petId) && (all || !p.paused));
const daily = (p) => p.times?.length > 0 && !p.every && !p.once;
export const runsOn = (p, d) => (daily(p) ? (!p.start || p.start <= d) && (!p.end || p.end >= d) && (!p.days?.length || p.days.includes(weekday(d))) : p.next === d);
const slotOf = (d, t) => `${d} ${t || ''}`.trim();
const logOf = (p, d, t) => store.where('petlog', (o) => o.planId === p.id && o.slot === slotOf(d, t))[0] || null;
/** 某一天該做的事：[{ plan, date, time, log, state }]　state：done 完成、skip 這次不做、wait 還沒、check 時間過了還沒確認 */
export function dueOn(petId, d = today()) {
  const now = hm(), out = [], T0 = today(); for (const p of plans(petId)) {
    if (daily(p)) { if (runsOn(p, d)) for (const t of p.times) { const l = logOf(p, d, t); out.push({ plan: p, date: d, time: t, log: l, state: l ? (l.skip ? 'skip' : 'done') : d < T0 || (d === T0 && t < now) ? 'check' : 'wait' }); } continue; }
    const l = logOf(p, d, p.time); if (l) out.push({ plan: p, date: d, time: p.time || null, log: l, state: l.skip ? 'skip' : 'done' }); else if (p.next && (p.next === d || (d === T0 && p.next < d))) out.push({ plan: p, date: p.next, time: p.time || null, log: null, state: p.next < T0 ? 'check' : 'wait' });
    else if (!l && d === T0) { const done = store.where('petlog', (o) => o.planId === p.id && o.date === d)[0]; if (done) out.push({ plan: p, date: done.slot?.slice(0, 10) || d, time: p.time || null, log: done, state: done.skip ? 'skip' : 'done' }); }
  }
  return out.sort((a, b) => (a.time || '99').localeCompare(b.time || '99') || a.plan.title.localeCompare(b.plan.title));
}
/** 漏掉的用藥：最近幾天排了、卻沒有任何確認。只列事實，要不要補請問獸醫 */
export function missed(petId, days = 3) { const T0 = today(); return plans(petId).filter((p) => p.type === 'med' && daily(p)).flatMap((p) => daysOf(addDays(T0, -days), addDays(T0, -1)).filter((d) => d >= p.createdAt.slice(0, 10)).flatMap((d) => (runsOn(p, d) ? p.times.filter((t) => !logOf(p, d, t)).map((t) => ({ plan: p, date: d, time: t, log: null, state: 'miss' })) : []))); }
/** 接下來的週期照護，最近的在前 */
export const upcoming = (petId, n = 400) => { const T0 = today(); return plans(petId).filter((p) => !daily(p) && p.next && diffDays(T0, p.next) <= n).map((plan) => ({ plan, date: plan.next, left: diffDays(T0, plan.next) })).sort((a, b) => a.date.localeCompare(b.date)); };
/** 勾一下。已經有人做過就把那一筆交回去，不會記兩次（共同照顧時很重要） */
export function finish({ plan, date, time }, o = {}) {
  const had = logOf(plan, date, time); if (had) return { log: had, had: true }; const T0 = today();
  const l = store.tx(o.skip ? `這次不做「${plan.title}」` : `完成「${plan.title}」`, () => {
    const on = o.date || (daily(plan) ? date : T0), x = log(plan.petId, plan.type, { value: plan.value ?? null, what: plan.type === 'feed' ? plan.food || plan.title : ['med', 'vaccine', 'wormin', 'wormout'].includes(plan.type) ? [plan.title, plan.dose].filter(Boolean).join(' ') : plan.title === TYPE[plan.type]?.name ? '' : plan.title, foodId: plan.foodId || null, ...o, date: on, time: on === T0 ? hm() : time || null, planId: plan.id, slot: slotOf(date, time) });
    if (!daily(plan)) store.update(plan.id, { next: addEvery(on, plan.every) }); if (!o.skip) earn(`pet:${plan.id}:${slotOf(date, time)}`, 1, plan.title, 'pets'); return x;
  }); return { log: l };
}
export function unfinish({ plan, date, time, log: l }) { if (!l) return; store.tx('取消完成', () => { dropLog(l.id); takeBack(`pet:${plan.id}:${slotOf(date, time)}`); if (!daily(plan)) store.update(plan.id, { next: date }); }); }
export const savePlan = (id, v, petId) => { const p = v.title ? v : { ...v, title: TYPE[v.type].name }; return id ? store.update(id, p, { label: `改「${p.title}」` }) : store.create('petplan', { ...p, petId }, { label: `排「${p.title}」` }); };

// ── 體重 ──
export const weights = (petId, from) => { const m = new Map(); for (const o of logs(petId, { type: 'weight', from })) if (o.value) m.set(o.date, +o.value); return [...m].map(([date, value]) => ({ date, value })); };
/** 和上一次、和一個月前比：只說差多少，不說好壞 */
export function weightNote(petId) { const l = weights(petId); if (l.length < 2) return null; const a = l.at(-1), old = l.filter((x) => diffDays(x.date, a.date) <= 45 && x.date !== a.date)[0] || l.at(-2), d = +(a.value - old.value).toFixed(2), pct = Math.abs(d / old.value) * 100; return { from: old, now: a, diff: d, pct: +pct.toFixed(1), big: pct >= 5 }; }

// ── 食品櫃 ──
export const foods = (petId) => store.where('petfood', (f) => !petId || !f.petIds?.length || f.petIds.includes(petId));
/** 一天大概吃多少：看最近兩週用這一包的紀錄，少於三天就不估 */
export function daysLeft(f) { if (f.left == null) return null; const T0 = today(), l = store.where('petlog', (o) => o.foodId === f.id && o.date > addDays(T0, -14) && o.value); const ds = new Set(l.map((o) => o.date)); if (ds.size < 3) return null; const a = l.map((o) => o.date).sort()[0], per = sumOf(l) / (diffDays(a, T0) + 1); return per ? Math.floor(f.left / per) : null; }
export const lowFood = (f) => f.left != null && ((f.low && f.left <= f.low) || (f.total && !f.low && f.left <= f.total * 0.15));

// ── 花費：在收支裡，這裡只是看其中寵物的部分 ──
export const COSTS = [['food', '食品零食', 'bone', 'caramel'], ['medical', '醫療保健', 'stethoscope', 'strawberry'], ['daily', '生活用品', 'package-open', 'sea'], ['groom', '美容清潔', 'bath', 'taro'], ['toy', '玩具娛樂', 'toy-brick', 'matcha'], ['other', '其他', 'shapes', 'gray']];
// 寵物帳本只使用未分冊的個人收支，不跨入獨立、共享、上鎖或專案帳本。
export const walletReady=()=>isOn('ledger')&&!ledger.veiled();
const visible=e=>e?.kind==='expense'&&ledger.readable(e)&&!e.archived&&!e.bookId&&!e.split&&!e.locked&&!e.secret&&!e.private&&
  !ledger.isPoint(e.currency)&&e.type!=='move'&&(!e.account||!ledger.accOf(e.account)?.hide);
export const petExpense=e=>walletReady()&&visible(e)&&!!(e.petId||e.petCat||e.category==='pet');
export function costs(petId,from,to){
  if(!walletReady())return [];
  const list=[];
  for(const e of store.all('expense',{archived:false})){
    if(from&&e.date<from||to&&e.date>to||!visible(e))continue;
    // 退款沿用原支出的寵物與用途，不當成保險理賠。
    const original=e.refundOf&&e.refundOf!=='external'?store.get(e.refundOf):null;
    const base=original||e;
    if(!petExpense(base)||petId&&base.petId&&base.petId!==petId)continue;
    list.push(original?{...e,petId:base.petId,petCat:base.petCat,payer:base.payer}:e);
  }
  return list;
}
export function saveCost(input){
  const old=input.id&&store.peek(input.id);
  if(!walletReady()||input.id&&(!petExpense(old)||!ledger.editable(old)))throw Error('請先在起司錢包核對這筆交易。');
  if(!input.amount||input.amount!==ledger.round(input.amount,input.currency))throw Error('請核對金額和幣別的小數位數');
  return ledger.save(input);
}

// ── 手帳 ──
export const FIRSTS = ['第一次回家', '第一次洗澡', '第一次散步', '第一次學會指令', '第一次見到雪', '第一次過生日', '第一次看醫生', '第一次交朋友'];
export const moments = (petId) => store.where('petmoment', (m) => m.petId === petId).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
export const photosOf = (petId, from, to) => [...moments(petId).flatMap((m) => (m.photos || []).map((id) => ({ id, date: m.date, m }))), ...logs(petId).flatMap((l) => (l.photos || []).map((id) => ({ id, date: l.date, l })))].filter((x) => (!from || x.date >= from) && (!to || x.date <= to)).sort((a, b) => b.date.localeCompare(a.date));
/** 每日一張：同一天看到的都是同一張 */
export function photoOfDay(petId) { const l = photosOf(petId); if (!l.length) return null; let n = 7; for (const c of today() + petId) n = (n * 31 + c.charCodeAt(0)) >>> 0; return l[n % l.length]; }

// ── 這一週：有幾筆就說幾筆，沒有就是「未記錄」 ──
export function week(petId, from, to = addDays(from, 6)) {
  const L = logs(petId, { from, to }), of = (t) => L.filter((o) => (Array.isArray(t) ? t.includes(o.type) : o.type === t) && !o.skip), days = daysOf(from, to), W = of('weight'), ph = photosOf(petId, from, to), was = weights(petId).filter((x) => x.date < from).at(-1), F = of('feed'), end = to < today() ? to : today();
  return { from, to, feed: F.length, feedG: sumOf(F), kinds: [...new Set(F.map((o) => o.what || o.food).filter(Boolean))], water: of('water').length, waterMl: sumOf(of('water')), care: of(CARE).length, act: sumOf(of(['play', 'walk'])), actN: of(['play', 'walk']).length, weight: W.at(-1)?.value ?? null, weightWas: W.length > 1 ? W[0].value : was?.value ?? null, med: of(MEDICAL), sym: of('symptom'), photos: ph, moments: moments(petId).filter((m) => m.date >= from && m.date <= to), cost: costs(petId, from, to).filter((e) => (e.type !== 'in' || e.refundOf) && e.petId === petId), feedDays: days.filter((d) => d <= end).map((d) => ({ d, n: F.filter((o) => o.date === d).length })), next: upcoming(petId).filter((x) => x.date > to).slice(0, 3), total: L.length };
}
export { hm, mins };
