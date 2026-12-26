// 島嶼這一層：六座島、等級、居民、種子、佈置、季節天氣、節日、每天一個小任務。
// 全部只會往前長：漏掉習慣不會讓植物枯萎、居民離開或島變小。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { shortId } from '../../core/id.mjs';
import { today, hm } from '../../core/time.mjs';
import { earn, takeBack, countOf, buyMore, gift, gifted, got, leaves, owned, buy } from '../../core/leaf.mjs';
import { toLunar } from '../../cal/lunar.mjs';
import { rand } from '../../pixel/grid.mjs';
import { FOLK, HATS } from '../../pixel/folk.mjs';
import { DECO, stageAt } from '../../pixel/deco.mjs';
import { LAND, inside } from '../../pixel/isle.mjs';
import { alive, daysDone, doneOn, isDue, plantOf, stageOf } from './data.mjs';

export const ISLES = [
  { id: 'dawn', name: '晨曦島', desc: '起床、早餐、晨間', icon: 'sunrise', re: /起床|早起|早餐|早上|晨|刷牙|洗臉|摺棉被|摺被|曬太陽|開窗|打開窗|吃藥|維他命/ },
  { id: 'study', name: '知識島', desc: '閱讀、學習、單字', icon: 'book-open', re: /書|閱讀|讀|單字|日文|英文|韓文|外文|語言|學|課|練習題|題目|考|程式|複習|工作/ },
  { id: 'forest', name: '森息島', desc: '飲水、散步、植物', icon: 'trees', re: /水|散步|走路|走走|跑|運動|健身|深蹲|伸展|瑜伽|拉筋|騎車|游泳|植物|盆栽|澆|步/ },
  { id: 'moon', name: '月眠島', desc: '睡眠、休息、睡前日記', icon: 'moon', re: /睡|休息|冥想|呼吸|靜坐|日記|放鬆|關燈|手機|護膚|洗澡|泡澡/ },
  { id: 'muse', name: '靈感島', desc: '繪畫、寫作、音樂', icon: 'palette', re: /畫|寫作|寫字|小說|創作|琴|吉他|音樂|唱|攝影|拍照|手作|編織|設計|剪輯/ },
  { id: 'fluff', name: '絨絨島', desc: '寵物、陪伴與日常', icon: 'paw-print', re: /貓|狗|寵物|兔|鳥|倉鼠|遛|鏟|家人|朋友|打電話|整理|打掃|洗衣|洗碗|家務|房間|記帳|存錢/ }
];
export const ISLE = Object.fromEntries(ISLES.map((x) => [x.id, x]));
export const guessIsle = (t = '') => { for (const id of ['moon', 'dawn', 'fluff', 'muse', 'forest', 'study']) if (ISLE[id].re.test(t)) return id; return 'fluff'; };
export const isleOf = (h) => (ISLE[h.isle] ? h.isle : guessIsle(h.title));
export const habitsOn = (id) => alive().filter((h) => isleOf(h) === id);

// ── 島長多大、島主幾級：看一共做到幾天 ──
const allHabits = () => store.all('habit');
export const isleDays = (id) => allHabits().reduce((n, h) => n + (isleOf(h) === id ? daysDone(h) : 0), 0);
export const sizeOf = (id) => { const n = isleDays(id); return n < 10 ? 0 : n < 45 ? 1 : 2; };
export const totalDays = () => allHabits().reduce((n, h) => n + daysDone(h), 0);
const needOf = (lv) => 3 * (lv - 1) + (lv - 1) * (lv - 2);
export const TITLES = [[1, '剛上岸的人'], [4, '種花的人'], [8, '小島園丁'], [12, '小小島主'], [20, '群島守望者'], [30, '慢慢成島']];
export function levelOf(n = totalDays()) { let lv = 1; while (needOf(lv + 1) <= n) lv++; const a = needOf(lv), b = needOf(lv + 1); return { lv, n, title: TITLES.filter((t) => lv >= t[0]).pop()[1], at: n - a, max: b - a, left: b - n }; }

// ── 季節、時間、天氣、節日 ──
const SEASONS = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
export const season = (d = today()) => { const s = settings.get('isle.season', 'auto'); return s === 'auto' ? SEASONS[+d.slice(5, 7) - 1] : s; };
export const timeNow = (t = hm()) => { const h = +t.slice(0, 2); return h < 5 || h >= 19 ? 'night' : h < 7 ? 'dawn' : h < 17 ? 'day' : 'dusk'; };
/** 島上自己的天氣，每天一種，和外面的天氣無關 */
export const sky = (d = today()) => { if (settings.get('isle.weather', true) === false) return 'sun'; const n = rand('sky' + d)(); return n < 0.15 ? (season(d) === 'winter' ? 'snow' : 'rain') : n < 0.34 ? 'cloud' : 'sun'; };
export const SKY = { sun: '晴天', cloud: '多雲', rain: '下雨', snow: '下雪' };
export const FESTS = [
  { id: 'newyear', name: '跨年', item: 'firework', on: (d) => /-12-3[01]$|-01-01$/.test(d) }, { id: 'lunar', name: '春節', item: 'lantern', on: (d, l) => (l.month === 12 && l.day >= 28) || (l.month === 1 && l.day <= 15) },
  { id: 'sakura', name: '花季', item: 'sakura', on: (d) => d.slice(5) >= '03-20' && d.slice(5) <= '04-10' }, { id: 'boat', name: '端午', item: 'boat', on: (d, l) => l.month === 5 && l.day >= 3 && l.day <= 6 },
  { id: 'moon', name: '中秋', item: 'rabbitmoon', on: (d, l) => l.month === 8 && l.day >= 13 && l.day <= 16 }, { id: 'pumpkin', name: '萬聖節', item: 'pumpkin', on: (d) => d.slice(5) >= '10-24' && d.slice(5) <= '10-31' }, { id: 'xmas', name: '聖誕', item: 'xmas', on: (d) => d.slice(5) >= '12-18' && d.slice(5) <= '12-26' }, { id: 'snow', name: '冬日', item: 'snowman', on: (d) => d.slice(5) >= '01-05' && d.slice(5) <= '02-05' }
];
export const festNow = (d = today()) => { let l = null; try { l = toLunar(d); } catch { /* 超出農曆表的年份 */ } l = l && !l.leap ? l : { month: 0, day: 0 }; return FESTS.find((f) => f.on(d, l)) || null; };
const giftKey = (f, d = today()) => `${f.id}:${f.id === 'newyear' && d.slice(5, 7) === '01' ? +d.slice(0, 4) - 1 : d.slice(0, 4)}`;
export const canTake = (f = festNow()) => !!f && !gifted(giftKey(f));
export const takeGift = (f = festNow()) => f && gift(giftKey(f), 'isle:' + f.item, DECO[f.item].name);

// ── 佈置 ──
const STARTER = {
  dawn: [['cabin', -0.48, -0.5], ['blossom', 0.62, -0.42], ['sunflower', 0.2, -0.42], ['mailbox', -0.12, -0.28], ['bench', 0.5, -0.02]], study: [['library', 0, -0.52], ['pine', -0.72, -0.24], ['books', 0.52, -0.02], ['lamp', 0.58, -0.42], ['bench', -0.5, 0.02]],
  forest: [['tree', -0.62, -0.38], ['tree', 0.56, -0.5], ['pine', -0.18, -0.68], ['pond', 0.32, 0], ['mushroom', -0.42, 0]], moon: [['observatory', 0.28, -0.48], ['hammock', -0.44, -0.2], ['lamp', -0.04, -0.5], ['telescope', 0.7, -0.02]],
  muse: [['studio', -0.38, -0.5], ['piano', 0.38, -0.3], ['sign', 0, -0.2], ['flowers', 0.72, -0.05]], fluff: [['pethouse', 0.36, -0.46], ['bush', -0.62, -0.42], ['picnic', -0.24, -0.02], ['fence', -0.12, -0.64]]
};
const starterOf = (k) => STARTER[k].map(([id, u, v], i) => ({ i: `${k}${i}`, id, u, v })), free = {}; for (const k in STARTER) for (const [id] of STARTER[k]) free[id] = (free[id] || 0) + 1;
export const recOf = (id) => store.get('isle_' + id) || { id: 'isle_' + id, isle: id, items: starterOf(id), spots: {} };
export function saveIsle(id, patch, label = '佈置小島', merge) { const o = store.peek('isle_' + id), p = typeof patch === 'function' ? patch(recOf(id)) : patch; return o ? store.update(o.id, { ...p, deletedAt: null }, { label, ...(merge && { merge }) }) : store.create('isle', { ...recOf(id), title: ISLE[id].name, ...p }, { label }); }
const placed = (id) => ISLES.reduce((n, x) => n + recOf(x.id).items.filter((o) => o.id === id).length, 0);
/** 還沒擺出來的有幾個 */
export const spare = (id) => (free[id] || 0) + countOf('isle:' + id) - placed(id);
export const haveOf = (id) => (free[id] || 0) + countOf('isle:' + id);
export const bag = () => Object.keys(DECO).map((id) => ({ id, n: spare(id) })).filter((x) => x.n > 0);
export const buyDeco = (id) => buyMore('isle:' + id, DECO[id].cost, DECO[id].name);
export function place(isle, id, u = 0, v = 0.1) { if (spare(id) < 1) return null; const i = shortId(); saveIsle(isle, (r) => ({ items: [...r.items, { i, id, u, v }] }), `擺「${DECO[id].name}」`); return i; }
export const moveItem = (isle, i, u, v) => { [u, v] = inside(u, v); return saveIsle(isle, (r) => (r.items.some((x) => x.i === i) ? { items: r.items.map((x) => (x.i === i ? { ...x, u, v } : x)) } : { spots: { ...r.spots, [i]: [u, v] } }), '移動佈置', 'isle' + isle + i); };
export const flipItem = (isle, i) => saveIsle(isle, (r) => ({ items: r.items.map((x) => (x.i === i ? { ...x, f: x.f ? 0 : 1 } : x)) }), '左右翻轉');
export const putAway = (isle, i) => saveIsle(isle, (r) => ({ items: r.items.filter((x) => x.i !== i) }), '收起來');
export const resetIsle = (isle) => saveIsle(isle, () => ({ items: starterOf(isle), spots: {} }), '恢復原本的佈置');

// ── 種子：開始一個新習慣得到一顆，種下去跟著往後做到的日子長 ──
export const SEEDS = { spring: [['tulip', '#F3B2B2', '鬱金香'], ['daisy', '#F7D98A', '春菊']], summer: [['daisy', '#FFFDF6', '瑪格麗特'], ['herb', '#C6B6E4', '薰衣草']], autumn: [['berry', '#DE8B5B', '柿子'], ['mini', '#E0A566', '楓樹']], winter: [['lily', '#DDE9F4', '雪花蓮'], ['berry', '#DE6B66', '冬青']] };
export const seedsLeft = () => store.where('seed', (s) => !s.used);
export function sow(isle, [plant, color, name]) { const s = seedsLeft()[0]; if (!s) return null; const i = shortId(); store.tx(`種下「${name}」`, () => { store.update(s.id, { used: i, plant, date: today() }); saveIsle(isle, (r) => ({ items: [...r.items, { i, id: 'seed', plant, color, name, base: totalDays(), at: today(), u: 0.1, v: 0.35 }] })); }); return i; }
export const seedStage = (x) => stageAt(Math.floor((totalDays() - (x.base || 0)) / 2));

// ── 島民：在那座島做到幾天就會搬來，搬來就不會走 ──
const NEED = [1, 12], roster = (id) => Object.keys(FOLK).filter((k) => FOLK[k].at === id);
const ORDER = Object.keys(FOLK);
export const folk = () => store.all('folk').filter((f) => FOLK[f.who]).sort((a, b) => (a.since || '').localeCompare(b.since || '') || ORDER.indexOf(a.who) - ORDER.indexOf(b.who));
export const folkOn = (id) => folk().filter((f) => f.isle === id);
export const nextFolk = (id) => { const n = isleDays(id), i = roster(id).findIndex((k) => !store.get('folk_' + k)); return i < 0 ? null : { who: roster(id)[i], left: Math.max(1, NEED[i] - n) }; };
/** 看看有沒有人要搬來。回傳剛到的 */
export function settle() {
  const come = []; for (const x of ISLES) { const n = isleDays(x.id); roster(x.id).forEach((k, i) => { if ((k === 'sprout' || n >= NEED[i]) && !store.has('folk_' + k)) come.push([k, x.id]); }); }
  if (come.length) store.tx('新的島民', () => come.forEach(([who, isle]) => store.create('folk', { id: 'folk_' + who, title: FOLK[who].name, who, isle, since: today(), bond: 0 }))); return come.filter(([k]) => k !== 'sprout').map(([k]) => store.peek('folk_' + k));
}
export const petFolk = (f) => { const n = f.seen === today() ? f.bond || 0 : (f.bond || 0) + 1; if (f.seen !== today()) store.update(f.id, { seen: today(), bond: n }, { label: `和${f.title}打招呼`, keepTime: true }); return n; };
export const hatOwned = (id) => owned('folk:' + id) || countOf('folk:' + id) > 0;
export const wear = (f, hat) => store.update(f.id, { hat: f.hat === hat ? '' : hat }, { label: `幫${f.title}換打扮` });
export const buyHat = (id) => buy('folk:' + id, HATS[id].cost, HATS[id].name);
const TALK = { dawn: ['早安，今天也慢慢來。', '海風有一點鹹，很好聞。'], day: ['我剛剛看到一隻寄居蟹搬家。', '休息一下也算在做事。', '你種的那株又長高了一點。'], dusk: ['夕陽把沙灘染成橘子色了。', '今天做到哪裡都好。'], night: ['星星出來了，該睡囉。', '晚安，明天島還在這裡。'] };
export function sayOf(f, d = today()) {
  const hs = habitsOn(f.isle), did = hs.filter((h) => doneOn(h, d)), left = hs.filter((h) => isDue(h, d) && !doneOn(h, d)), r = Math.random(), t = timeNow(), l = FOLK[f.who];
  if (r < 0.3 && did.length) return `「${did[Math.floor(Math.random() * did.length)].title}」做到了，我看到了。`; if (r < 0.45 && left.length && t !== 'night') return `「${left[0].title}」想做再做就好。`; if (r < 0.62) return l.line; const sk = sky(d); if (r < 0.72 && sk !== 'sun') return { cloud: '雲厚厚的，很好睡。', rain: '下雨了，植物很高興。', snow: '下雪了，踩起來有聲音。' }[sk]; return TALK[t][Math.floor(Math.random() * TALK[t].length)];
}

// ── 主題 ──
export const land = () => { const t = settings.get('isle.land', 'milk'); return LAND[t] ? t : 'milk'; };
export const landOwned = (id) => LAND[id].free || owned('land:' + id);
export const buyLand = (id) => buy('land:' + id, LAND[id].cost, LAND[id].name);
export { LAND, leaves };

// ── 隨機小任務：一天一個，不喜歡就換 ──
export const TASKS = [['喝一杯溫水', 'forest'], ['打開窗戶五分鐘', 'dawn'], ['丟掉三樣用不到的東西', 'fluff'], ['傳訊息給一個想念的人', 'fluff'], ['看一頁書', 'study'], ['畫一個今天看到的東西', 'muse'], ['出門走到下一個路口', 'forest'], ['把水杯洗乾淨', 'dawn'], ['聽一首很久沒聽的歌', 'muse'], ['站起來伸展一下', 'forest'], ['寫一件今天的好事', 'moon'], ['擦一下桌面', 'fluff'], ['幫植物澆水', 'forest'], ['拍一張天空', 'muse'], ['提早十分鐘躺下', 'moon'], ['把手機放遠十分鐘', 'moon'], ['學一個新單字', 'study'], ['摺一件衣服', 'fluff'], ['吃一份水果', 'dawn'], ['閉上眼睛深呼吸五次', 'moon'], ['整理一個資料夾', 'study'], ['清掉十封信', 'study'], ['摸摸家裡的毛孩', 'fluff'], ['寫三行字給未來的自己', 'muse'], ['曬五分鐘太陽', 'dawn'], ['把明天要用的東西放好', 'moon'], ['換一條乾淨的毛巾', 'dawn'], ['記下一個想做的點子', 'muse'], ['走樓梯一次', 'forest'], ['跟自己說聲辛苦了', 'moon']].map(([title, isle], i) => ({ i, title, isle }));
export function draw(d = today()) { const s = settings.get('habits.draw', {}), n = s.d === d ? s.n || 0 : 0, r = rand('draw' + d), order = TASKS.map((x) => [r(), x]).sort((a, b) => a[0] - b[0]); return { ...order[n % TASKS.length][1], n, d, done: got('draw:' + d) }; }
export const redraw = () => { const x = draw(); settings.set('habits.draw', { d: x.d, n: x.n + 1 }); };
export const didDraw = (on) => { const x = draw(); if (on) earn('draw:' + x.d, 2, x.title, 'habits'); else takeBack('draw:' + x.d); };

// ── 給畫面用的一座島 ──
const SLOT = [[-0.6, 0.44], [-0.34, 0.6], [-0.06, 0.72], [0.22, 0.7], [0.48, 0.56], [0.7, 0.34], [-0.8, 0.16], [-0.2, 0.42], [0.08, 0.5], [0.34, 0.36], [-0.46, 0.28], [0.84, 0.08], [-0.02, 0.3], [0.58, 0.24]];
export function modelOf(id, d = today()) {
  const r = recOf(id), hs = habitsOn(id); let k = 0;
  return { isle: id, size: sizeOf(id), theme: land(), items: r.items.map((x) => (x.id === 'seed' ? { ...x, stage: seedStage(x) } : x)), plants: hs.map((h) => { const [u, v] = r.spots?.[h.id] || SLOT[k++ % SLOT.length]; return { i: h.id, kind: plantOf(h), color: h.color, stage: stageOf(h).i, u, v, name: h.title, done: doneOn(h, d) }; }), folk: folkOn(id).map((f) => ({ who: f.who, hat: f.hat, name: f.title, id: f.id })) };
}
