// 一隻動物的日子。牠現在餓不餓、乾不乾淨、長多大、學會什麼、日記寫什麼，全部從
// 「哪一天來的、誰在什麼時候照顧過、現在幾點」算出來，所以每支手機看到的都一樣，放著不管也不用寫資料。
// 最糟就是鬧彆扭：狀態有底，不會生病，不會不見。
//   pet  { title 名字, data: { k 種類, c 毛色, s 種子, tz 時區, room, bed, toy, nm 取過的名字 [[時間, 名字]…], sum 長期的統計 } }
//   care { parent: 這一隻, data: { a: 做了什麼, v: 用哪個玩具 } }，時間用伺服器記的 made
import { DAY, HOUR, dayOf, hourOf, startOf } from '../farm/sim.mjs';
import { clamp, lerp, seedOf } from './math.mjs';
import { TOYS } from './motion.mjs';

const roll = (...q) => (seedOf(q.join('/')) % 9973) / 9973, pick = (list, ...q) => list[Math.floor(roll(...q) * list.length)];
export const LOW = .12;   // 再久沒人來也只會到這裡
/** full、clean、mood 是幾個小時會從滿的掉到見底；sleep 幾點睡（可以超過 24）；span 幾天長大；young 來的時候幾週大 */
export const KINDS = {
  cat: { name: '貓', it: '牠', full: 15, clean: 130, mood: 42, sleep: [[23.5, 30.5]], span: 240, young: 8, acts: ['餵食', '梳毛', '玩', '散步', '睡覺'] },
  dog: { name: '狗', it: '牠', full: 14, clean: 96, mood: 32, sleep: [[23, 30.5]], span: 300, young: 8, acts: ['餵食', '洗澡', '玩', '散步', '睡覺'] },
  rabbit: { name: '兔子', it: '牠', full: 12, clean: 120, mood: 44, sleep: [[0, 5.5], [13, 15]], span: 150, young: 8, acts: ['餵草', '梳毛', '玩', '散步', '睡覺'] },
  hamster: { name: '倉鼠', it: '牠', full: 15, clean: 96, mood: 46, sleep: [[8.5, 16.5]], span: 45, young: 4, acts: ['餵食', '沙浴', '玩', '探險', '睡覺'] },
  bird: { name: '鳥', it: '牠', full: 13, clean: 84, mood: 32, sleep: [[21, 30]], span: 40, young: 6, acts: ['餵食', '洗澡', '玩', '放飛', '睡覺'] },
  tortoise: { name: '陸龜', it: '牠', full: 38, clean: 150, mood: 64, sleep: [[20.5, 31.5]], span: 900, young: 20, acts: ['餵菜', '泡水', '玩', '散步', '睡覺'] },
  fish: { name: '魚', it: '牠', full: 26, clean: 170, mood: 60, sleep: [[23, 30.5]], span: 300, young: 10, acts: ['餵食', '換水', '玩', '游一圈', '關燈'], ends: [null, ['水濁', '清澈']] },
  plant: { name: '盆栽', it: '它', full: 80, clean: 260, mood: 90, sleep: [[23.5, 29.5]], span: 200, young: 0, acts: ['澆水', '擦葉子', '陪它', '曬太陽', '休息'], ends: [['缺水', '水夠'], ['積灰', '乾淨'], ['沒精神', '舒展'], ['缺光', '光夠']] },
};
export const ACTS = ['eat', 'wash', 'play', 'walk', 'sleep'];
const ENDS = [['餓', '飽'], ['髒', '乾淨'], ['悶', '開心'], ['累', '有精神']];
export const verb = (kind, a) => KINDS[kind].acts[ACTS.indexOf(a)];
/** 睡的地方、盆子、底砂、棲木：都放在 bed 這一格 */
export const NOOKS = {
  cat: [['pad', '圓墊', 1], ['rug', '格紋毛毯', 7], ['basket', '藤籃', 14], ['cot', '小木床', 35]], dog: [['pad', '圓墊', 1], ['rug', '格紋毛毯', 7], ['basket', '藤籃', 14], ['cot', '小木床', 35]],
  rabbit: [['nest', '乾草窩', 1], ['pad', '圓墊', 7], ['rug', '格紋毛毯', 14], ['basket', '藤籃', 35]], hamster: [['nest', '木屑窩', 1], ['pad', '圓墊', 7], ['basket', '藤籃', 14], ['rug', '格紋毛毯', 35]],
  tortoise: [['nest', '乾草窩', 1], ['rug', '格紋毛毯', 7], ['pad', '圓墊', 14], ['basket', '藤籃', 35]], bird: [['oak', '原木棲木', 1], ['birch', '樺木棲木', 7], ['walnut', '胡桃木棲木', 14], ['moss', '苔綠棲木', 35]],
  fish: [['river', '河砂', 1], ['white', '白砂', 7], ['slate', '黑石子', 14], ['coral', '珊瑚砂', 35]], plant: [['terra', '陶盆', 1], ['celadon', '青瓷盆', 7], ['ash', '灰陶盆', 14], ['ink', '墨色盆', 35]],
};
export const ROOMS = [['window', '窗邊', 1], ['tatami', '和室', 21], ['study', '書房', 42], ['balcony', '陽台', 70]];
export const nookWord = (kind) => ({ bird: '棲木', fish: '底砂', plant: '盆子' })[kind] || '窩';

// ---------- 有哪些 ----------
/** 圖鑑上那一句 */
export const ABOUT = { cat: '白天睡很多，晚上精神好', dog: '每天都想出門', rabbit: '清晨和傍晚最活潑', hamster: '白天睡，晚上跑一整夜', bird: '天亮就叫，想有人陪', tortoise: '走得慢，喜歡曬太陽', fish: '安安靜靜，看著就舒服', plant: '幾天澆一次水就好' };
/** 每一種有哪幾樣：[毛色, 挑的時候叫什麼, 牠是什麼, 一句話] */
export const COATS = {
  cat: [['tabby', '虎斑', '虎斑貓', '額頭有一個 M，背上的紋路一條一條的。'], ['ginger', '橘色', '橘貓', '十隻裡面有八隻是男生，通常很會吃。'], ['tuxedo', '黑白', '賓士貓', '胸口一片白，像穿了禮服。'], ['calico', '三花', '三花貓', '幾乎都是女生，每一隻的花色都不一樣。'], ['blue', '灰藍', '灰貓', '毛短短密密的，光照過來有一點藍。'], ['white', '白色', '白貓', '全身都白，耳朵裡面是粉紅色。'], ['siamese', '暹羅', '暹羅貓', '臉和腳的顏色比較深，很愛說話。']],
  dog: [['shiba', '柴犬', '柴犬', '尾巴捲在背上，有自己的主意。'], ['formosan', '台灣犬', '台灣犬', '耳朵豎得直直的，跑得快，很會認人。'], ['corgi', '柯基', '柯基', '腳短短的，屁股很圓，本來是趕牛的。'], ['golden', '黃金獵犬', '黃金獵犬', '長大會很大隻，喜歡水，也喜歡每一個人。']],
  rabbit: [['wild', '野兔色', '家兔', '跟草地一樣的顏色，耳朵聽得很遠。'], ['dutch', '荷蘭兔', '荷蘭兔', '臉上一道白，屁股是深色的。'], ['white', '白兔', '白兔', '全身都白，毛很軟。'], ['lop', '垂耳兔', '垂耳兔', '耳朵垂在兩邊，走路會晃。']],
  hamster: [['golden', '黃金鼠', '黃金鼠', '比較大隻，頰囊可以塞下很多東西。'], ['striped', '三線鼠', '三線鼠', '背上一條深色的線，動作很快。'], ['pudding', '布丁鼠', '布丁鼠', '奶油色，摸起來很軟。'], ['silver', '銀狐鼠', '銀狐鼠', '白白的毛，背上一道淺灰。']],
  bird: [['budgie', '綠鸚鵡', '虎皮鸚鵡', '頭上有黑色細紋，整天說個不停。'], ['sky', '藍鸚鵡', '虎皮鸚鵡', '藍色的，很會學口哨。'], ['java', '文鳥', '文鳥', '嘴巴粉紅色，喜歡窩在手心裡。'], ['cockatiel', '玄鳳', '玄鳳鸚鵡', '頭上有冠羽，開心的時候會豎起來。'], ['canary', '金絲雀', '金絲雀', '小小一隻，早上會唱歌。']],
  tortoise: [['hermann', '赫曼', '赫曼陸龜', '殼上黑黃相間，長不大，可以養很久。'], ['redfoot', '紅腿', '紅腿陸龜', '腳上有紅色的鱗，愛吃水果。'], ['sulcata', '蘇卡達', '蘇卡達象龜', '現在只有手掌大，以後會比你想的大很多。']],
  fish: [['red', '紅金魚', '紅金魚', '尾巴很長，看到人會游過來。'], ['sakura', '櫻花', '櫻花金魚', '紅白相間，每一面的花色都不同。'], ['black', '黑金魚', '黑金魚', '黑得發亮，游得慢慢的。'], ['betta', '藍鬥魚', '藍鬥魚', '鰭像紗一樣，喜歡一個人住。'], ['bettared', '紅鬥魚', '紅鬥魚', '鰭張開的時候比身體還大。']],
  plant: [['monstera', '龜背芋', '龜背芋', '長大的葉子會裂開，每一片都不一樣。'], ['snake', '虎尾蘭', '虎尾蘭', '很耐旱，忘記澆水也沒關係。'], ['rubber', '橡皮樹', '橡皮樹', '葉子厚厚亮亮的，要常常擦。']],
};
export const breed = (pet) => (COATS[pet.data.k].find((x) => x[0] === pet.data.c) || COATS[pet.data.k][0])[2];
/** 現在正在做什麼（接在「你」或名字後面） */
export function doing(kind, a, name, toy) {
  const T = TOYS[kind].find((x) => x[0] === toy)?.[1] || '';
  if (a === 'eat') return kind === 'plant' ? `在幫${name}澆水` : `在餵${name}`; if (a === 'pet') return kind === 'fish' ? `在跟${name}打招呼` : `在摸${name}`;
  if (a === 'wash') return { cat: `在幫${name}梳毛`, dog: `在幫${name}洗澡`, rabbit: `在幫${name}梳毛`, hamster: `讓${name}滾沙`, bird: `讓${name}洗澡`, tortoise: `讓${name}泡水`, fish: `在幫${name}換水`, plant: `在幫${name}擦葉子` }[kind];
  if (a === 'play') return kind === 'plant' ? { turn: `在幫${name}轉方向`, mist: `在幫${name}噴水霧`, chime: `幫${name}掛上風鈴` }[toy] : `在跟${name}玩${T}`;
  if (a === 'walk') return { cat: `帶${name}出門了`, dog: `帶${name}出門了`, rabbit: `帶${name}去草地`, hamster: `讓${name}到桌上探險`, bird: `讓${name}飛一圈`, tortoise: `帶${name}曬太陽`, fish: `在看${name}游`, plant: `搬${name}去曬太陽` }[kind];
  return { fish: `幫${name}關了燈`, plant: `拉上了窗簾` }[kind] || `在哄${name}睡覺`;
}

// ---------- 時間 ----------
export { DAY, HOUR, dayOf, hourOf, startOf };
/** 一起過了第幾天（來的那天算第一天） */
export const days = (pet, now) => Math.max(1, dayOf(now, pet.data.tz) - dayOf(pet.made, pet.data.tz) + 1);
export const partOf = (h) => (h < 5 ? '半夜' : h < 8 ? '清晨' : h < 11 ? '早上' : h < 14 ? '中午' : h < 18 ? '下午' : h < 19.5 ? '傍晚' : h < 23 ? '晚上' : '半夜');
const within = (h, [a, b]) => (h >= a && h < b) || (h + 24 >= a && h + 24 < b);
/** 照顧的人習慣很晚或很早，牠的作息會跟著挪 */
const shift = (pet) => (pet.data.sum?.hab?.late ? 1.5 : pet.data.sum?.hab?.early ? -1 : 0);
/** 今天哪幾段在睡覺：[[幾點, 幾點]…]，跨過半夜的切成兩段 */
export const naps = (pet) => { const s = shift(pet); return KINDS[pet.data.k].sleep.flatMap(([a, b]) => { a += s; b += s; const o = []; for (const q of [-24, 0, 24]) { const x = Math.max(0, a + q), y = Math.min(24, b + q); if (y > x) o.push([x, y]); } return o; }).sort((a, b) => a[0] - b[0]); };
const night = (pet, t) => { const h = hourOf(t, pet.data.tz) - shift(pet); return KINDS[pet.data.k].sleep.some((r) => within(((h % 24) + 24) % 24, r)); };

// ---------- 現在的狀態 ----------
const GIVE = { eat: { full: .75, mood: .05 }, wash: { clean: 1, mood: .05 }, play: { mood: .46, rest: -.1, clean: -.03 }, walk: { mood: .36, rest: -.15, clean: -.06, full: -.05 }, sleep: { mood: .03 }, pet: { mood: .12 } };
/** 紀錄由舊到新。只要最近三週的就夠了：再早的早就掉到底了 */
export const mine = (pet, all) => all.filter((x) => x.parent === pet.id).sort((a, b) => a.made - b.made);
export function feel(pet, list, now) {
  const K = KINDS[pet.data.k], plant = pet.data.k === 'plant', from = Math.max(pet.made, now - 21 * DAY), v = pet.made >= from ? { full: .5, clean: .92, mood: .55 } : { full: LOW, clean: LOW, mood: LOW }, rate = { full: K.full, clean: K.clean, mood: K.mood }; let t = from; const fall = (to) => { const dt = Math.max(0, to - t) / HOUR; for (const k in v) v[k] = Math.max(LOW, v[k] - dt / rate[k]); t = Math.max(t, to); };
  const seen = list.filter((x) => x.made >= from && x.made <= now + 6e4); for (const x of seen) { fall(Math.min(x.made, now)); const g = GIVE[x.data.a]; if (!g) continue; for (const k in v) if (g[k]) v[k] = clamp(v[k] + g[k], LOW, 1); } fall(now);
  // 精神：半小時一格往前推，睡著的時候補回來。盆栽看的是曬了多少太陽
  let rest = plant ? .6 : .7; const slot = HOUR / 2, start = Math.max(pet.made, Math.floor((now - (plant ? 8 : 2.5) * DAY) / slot) * slot), last = [...seen].reverse().find((x) => x.data.a !== 'pet'), naps = seen.filter((x) => x.data.a === 'sleep').map((x) => x.made); let i = seen.findIndex((x) => x.made >= start); if (i < 0) i = seen.length;
  for (let q = start; q < now; q += slot) { const end = Math.min(now, q + slot), dt = (end - q) / HOUR; while (i < seen.length && seen[i].made < end) { const a = seen[i++].data.a; if (plant ? a === 'walk' : GIVE[a]?.rest) rest = clamp(rest + (plant ? .7 : GIVE[a].rest), LOW, 1); } if (plant) rest = Math.max(LOW, rest - dt / 110); else rest = night(pet, q) || naps.some((n) => q >= n - slot && q < n + NAP) ? Math.min(1, rest + dt / 6.5) : Math.max(LOW, rest - dt / 24); }
  const nap = last?.data.a === 'sleep' && now - last.made < NAP, up = last && last.data.a !== 'sleep' && now - last.made < 12 * 6e4, asleep = nap || (!up && night(pet, now)), since = now - (seen.at(-1)?.made ?? pet.made);
  return { ...v, rest, asleep, since, sulk: !asleep && since > 30 * HOUR && Math.min(v.full, v.mood) < .2, last: last || null, happy: (v.full + v.clean + v.mood * 2 + rest) / 5 };
}
const NAP = 50 * 6e4;
/** 現在最想要什麼 */
export function wants(s) { if (s.asleep) return null; const q = [['eat', s.full / .45], ['wash', s.clean / .34], ['play', s.mood / .42], ['sleep', s.rest / .26]].sort((a, b) => a[1] - b[1])[0]; return q[1] < 1 ? q[0] : null; }
/** 要不要記一筆：吃飽了、剛洗過就不用再記，動作還是會演 */
export function counts(a, s, list, now) { if (a === 'eat') return s.full < .9; if (a === 'wash') return s.clean < .94; if (a === 'sleep') return !s.asleep || s.last?.data.a !== 'sleep'; const x = [...list].reverse().find((q) => q.data.a === a); return !x || now - x.made > (a === 'pet' ? 3 * HOUR : 10 * 6e4); }
export const scales = (kind, s) => { const e = KINDS[kind].ends || []; return [s.full, s.clean, s.mood, s.rest].map((v, i) => { const [lo, hi] = e[i] || ENDS[i], k = clamp((v - LOW) / (1 - LOW)); return { lo, hi, v: k, say: k > .8 ? hi : k > .55 ? '還算' + hi : k > .3 ? '有點' + lo : lo }; }); };

// ---------- 長大 ----------
/** 0 剛來、1 長大了：一開始長得快 */
export const grown = (kind, d) => 1 - (1 - clamp((d - 1) / KINDS[kind].span)) ** 2.2;
const SIZE = { tabby: [900, 4400], ginger: [950, 4900], tuxedo: [900, 4500], calico: [820, 3900], blue: [980, 5100], white: [860, 4200], siamese: [800, 3800], shiba: [2200, 9600], corgi: [2500, 11800], formosan: [2700, 14500], golden: [4600, 29500], wild: [420, 1500], dutch: [500, 2100], lop: [520, 2000], rabbitwhite: [600, 2600], hamgolden: [42, 132], striped: [38, 116], pudding: [40, 121], silver: [36, 104], budgie: [27, 38], sky: [28, 39], java: [17, 25], cockatiel: [62, 95], canary: [15, 22], hermann: [60, 1400], redfoot: [80, 3600], sulcata: [90, 8200], red: [45, 138], sakura: [46, 142], black: [44, 130], betta: [33, 62], bettared: [33, 61], monstera: [22, 68], snake: [20, 62], rubber: [24, 96] };
const sizeKey = (k, c) => (k === 'rabbit' && c === 'white' ? 'rabbitwhite' : k === 'hamster' && c === 'golden' ? 'hamgolden' : c);
/** 剛來的時候和長大以後各多大 */
export const sizeOf = (k, c) => SIZE[sizeKey(k, c)] || [1, 2];
/** 那一天多重（魚是身長、盆栽是高度）。照顧得好會重一點點 */
export function weigh(pet, d) { const { k, c, sum } = pet.data, [a, b] = sizeOf(k, c), w = Math.floor((d - 1) / 7), care = w ? sum?.wk?.[Math.min(w, sum.wk.length) - 1] ?? .6 : .55; return lerp(a, b, grown(k, d)) * (k === 'fish' || k === 'plant' ? 1 : 1 + (care - .55) * .1 + (roll(pet.id, w) - .5) * .02); }
export const usual = (pet, d) => { const { k, c } = pet.data, [a, b] = sizeOf(k, c), m = lerp(a, b, grown(k, d)); return [m * .9, m * 1.1]; };
export function measure(kind, v) { if (kind === 'fish') return (v / 10).toFixed(1) + ' 公分'; if (kind === 'plant') return Math.round(v) + ' 公分'; return v < 1000 ? Math.round(v) + ' 公克' : (v / 1000).toFixed(1) + ' 公斤'; }
export const sizeWord = (kind) => ({ fish: '身長', plant: '高度' })[kind] || '體重';
export function ageText(pet, now) { const K = KINDS[pet.data.k], d = days(pet, now) - 1, w = K.young + Math.floor(d / 7); if (pet.data.k === 'plant') return d < 1 ? '今天剛種下' : `種了 ${d} 天`; if (w < 12) return w + ' 週大'; const m = Math.floor((K.young * 7 + d) / 30.4); return m < 24 ? m + ' 個月大' : `${Math.floor(m / 12)} 歲` + (m % 12 ? ` ${m % 12} 個月` : ''); }

// ---------- 說一句現在的樣子 ----------
const SAY = {
  asleep: { cat: '睡著了，尾巴蓋著鼻子。', dog: '睡著了，腳偶爾動一下，像在夢裡跑。', rabbit: '耳朵貼著背睡著了。', hamster: '縮成一團睡著了，傍晚才會起來跑。', bird: '把頭埋進羽毛裡睡了。', tortoise: '頭縮進殼裡睡了。', fish: '燈關了，停在石頭旁邊休息。', plant: '夜裡安靜地長。' },
  sulk: { cat: '好久沒有人來，背對著你坐著。', dog: '等了好久，不太想回頭看你。', rabbit: '好久沒有人來，趴著不動。', hamster: '好久沒有人來，不太想理人。', bird: '好久沒人跟牠說話，轉過身去了。', tortoise: '好久沒有人來，慢慢把臉別開。', fish: '好久沒有人來，待在底下不太游。', plant: '好久沒有人來，葉子都垂下來了。' },
  eat: { cat: '餓了，一直看著碗。', dog: '餓了，把碗往你這邊推。', rabbit: '草吃完了，在碗邊等。', hamster: '頰囊空空的，在找種子。', bird: '杯子見底了，一直敲。', tortoise: '伸長脖子在找菜葉。', fish: '浮到水面上找吃的。', plant: '土乾了，葉子有點垂。' },
  wash: { cat: '毛有點打結，想有人梳一梳。', dog: '身上都是灰，一直抓癢。', rabbit: '掉了一些毛，該梳一梳了。', hamster: '毛有點油，想滾一滾沙。', bird: '羽毛髒了，對著水杯拍翅膀。', tortoise: '殼上沾了一層土。', fish: '水有點濁，該換一點了。', plant: '葉子上積了一層灰。' },
  play: { cat: '有點無聊，盯著窗外看。', dog: '有點悶，把球放在你腳邊。', rabbit: '閒著沒事，在啃碗的邊。', hamster: '睡飽了，在碗旁邊轉來轉去。', bird: '一直叫，想有人陪。', tortoise: '在屋裡慢慢繞圈，有點無聊。', fish: '在同一個角落來回游。', plant: '好幾天沒有人看它了。' },
  sleep: { cat: '眼睛快閉上了。', dog: '打了好幾個哈欠。', rabbit: '趴下來，耳朵放鬆了。', hamster: '玩累了，眼睛瞇著。', bird: '縮起一隻腳，快睡了。', tortoise: '不太想動，要休息了。', fish: '游得很慢，該關燈了。', plant: '這幾天曬的太陽不太夠。' },
  just: {
    eat: { cat: '剛吃飽，在舔嘴巴。', dog: '剛吃飽，又把碗舔了一遍。', rabbit: '剛吃完草，嘴邊還沾著一根。', hamster: '頰囊塞得鼓鼓的。', bird: '剛吃完，在棲木上擦嘴。', tortoise: '剛吃完菜，嘴角綠綠的。', fish: '剛吃過，在找有沒有漏掉的。', plant: '剛喝過水，葉子慢慢挺起來。' }, wash: { cat: '剛梳過，毛亮亮的，自己又舔了一遍。', dog: '剛洗好，聞起來很香。', rabbit: '剛梳過，毛蓬蓬的。', hamster: '剛滾過沙，毛變得很鬆。', bird: '剛洗完澡，羽毛還沒全乾。', tortoise: '剛泡過水，殼的花紋很清楚。', fish: '剛換過水，游得很起勁。', plant: '葉子剛擦過，亮亮的。' },
    play: { cat: '剛玩過，還在找玩具在哪裡。', dog: '剛玩過，喘著氣看你。', rabbit: '剛玩過，原地跳了一下。', hamster: '剛跑完，肚子起起伏伏的。', bird: '剛玩過，叫得很大聲。', tortoise: '剛動一動，正在休息。', fish: '剛玩過，還跟著手指走。', plant: '剛有人陪過它。' }, walk: { cat: '剛從外面回來，身上有太陽的味道。', dog: '剛散步回來，尾巴還在搖。', rabbit: '剛跑過草地，很滿足。', hamster: '剛巡完整張桌子。', bird: '剛飛了一圈，停下來理毛。', tortoise: '剛曬過太陽，殼暖暖的。', fish: '剛游了一大圈。', plant: '剛曬過太陽，葉子朝著窗戶。' }, sleep: {}, pet: { cat: '剛被摸過，喉嚨還在呼嚕。', dog: '剛被摸過，把頭湊過來還要。', rabbit: '剛被摸過，磨了磨牙，很舒服。', hamster: '剛被摸過，乖乖沒有跑開。', bird: '剛被摸過，歪著頭看你。', tortoise: '剛被摸過，脖子伸得長長的。', fish: '認得你的手指了。', plant: '葉子還在輕輕晃。' },
  },
  good: { cat: ['坐著看窗外，尾巴尖動一動。', '把腳收在肚子下面，瞇著眼睛。', '心情不錯，走過來蹭了一下。'], dog: ['趴在地上，眼睛跟著你走。', '心情很好，尾巴一直搖。', '坐得好好的，在等你說話。'], rabbit: ['伸直後腿趴著，很放鬆。', '鼻子一直動，在聞今天的味道。', '站起來張望了一下。'], hamster: ['在整理臉上的毛。', '站起來聞了聞空氣。', '忙著把東西搬來搬去。'], bird: ['在棲木上輕輕唱了幾聲。', '歪著頭看你。', '把羽毛一根一根理好。'], tortoise: ['慢慢眨了一下眼睛。', '伸著脖子看窗戶。', '走了三步，停下來想了想。'], fish: ['悠悠地繞了一圈。', '停在水草旁邊，鰭輕輕搧。', '跟著光慢慢游。'], plant: ['葉子朝著窗戶伸過去。', '安靜地長著。', '新葉又鬆開了一點。'] },
};
export function say(pet, s, now) { const k = pet.data.k; if (s.asleep) return SAY.asleep[k]; if (s.sulk) return SAY.sulk[k]; const w = wants(s); if (s.last && now - s.last.made < 25 * 6e4 && SAY.just[s.last.data.a]?.[k] && (!w || w === 'sleep')) return SAY.just[s.last.data.a][k]; return w ? SAY[w][k] : pick(SAY.good[k], pet.id, Math.floor(now / (3 * HOUR))); }
/** 牠現在不想：不記，只說一句 */
export const NAH = { eat: { fish: '還有飼料沒吃完，等一下再餵。', plant: '土還是濕的，先不用澆。', _: '還很飽，聞一聞就走開了。' }, wash: { fish: '水還很清，不用換。', plant: '葉子很乾淨。', _: '才剛弄乾淨，不用再洗。' } };
export const nah = (kind, a) => NAH[a]?.[kind] || NAH[a]?._ || '';

// ---------- 日記 ----------
const NOTE = {
  eat: { cat: ['餵了飯，碗舔得很乾淨', '倒了一碗飼料，牠邊吃邊出聲', '餵了牠，吃到一半還回頭看了一眼'], dog: ['餵了飯，不到一分鐘就吃完', '餵了牠，吃完還把碗推著走', '倒了飼料，牠坐好等到說可以才吃'], rabbit: ['添了一把草，牠從最長的那根開始吃', '餵了草，吃得沙沙響', '給了牠新的乾草，先聞了很久'], hamster: ['給了一把種子，全部塞進頰囊', '餵了牠，坐著一顆一顆剝', '添了種子，牠偷偷藏了幾顆'], bird: ['添了飼料，殼丟得到處都是', '餵了牠，吃兩口就抬頭看一下', '換了新的飼料，牠很快就發現了'], tortoise: ['給了一片菜葉，牠吃了十分鐘', '餵了菜，嘴邊染綠了', '放了菜葉，牠很慢但一直走過來'], fish: ['撒了一點飼料，牠很快就游上來', '餵了牠，把浮著的都吃光了', '餵了一小撮，牠在水面等著'], plant: ['澆了水，土慢慢變深', '幫它澆水，葉柄挺起來了', '澆了一次水，盤子裡的也倒掉了'] },
  wash: { cat: ['幫牠梳毛，梳下來一小團', '梳了毛，牠自己又舔了一遍'], dog: ['幫牠洗澡，甩得到處都是水', '洗了澡，泡泡沾在鼻子上'], rabbit: ['幫牠梳毛，梳到背的時候閉上眼睛', '梳了毛，掉下來的可以再做一隻'], hamster: ['準備了沙，牠滾了好幾圈', '讓牠洗沙浴，出來毛都蓬了'], bird: ['放了一盆水，牠洗得很開心', '幫牠準備洗澡水，羽毛濕到飛不動'], tortoise: ['讓牠泡溫水，頭伸得長長的', '幫牠刷了刷殼，花紋都出來了'], fish: ['換了一半的水，看得到最後面了', '換了水，牠繞著新水游'], plant: ['把葉子一片一片擦過', '擦了葉子，看得到反光'] },
  walk: { cat: ['帶牠出門，走到一半坐下來看鳥', '出去走了一圈，牠聞了每一棵樹'], dog: ['帶牠散步，走到牠不想回家', '出去走了一圈，牠跟三隻狗打了招呼'], rabbit: ['讓牠在草地上跑，跳得很高', '帶牠出去，牠在草裡趴了一下'], hamster: ['讓牠在桌上走走，巡了兩圈', '放牠出來探險，每樣東西都要聞'], bird: ['放牠飛了兩圈，自己回到棲木', '打開門讓牠飛，牠停在畫框上看了一下'], tortoise: ['帶牠曬太陽，走了五步就停下來', '出去走走，牠對一朵小花很有興趣'], fish: ['陪牠游了一圈又一圈', '跟著牠從這頭走到那頭'], plant: ['把它搬到有太陽的地方', '讓它曬了一下午'] },
  sleep: { fish: ['幫牠關了燈', '關燈以後，牠停在石頭旁邊'], plant: ['拉上窗簾讓它休息', '把燈調暗了'], bird: ['蓋上布，牠把頭埋進羽毛裡', '把燈關小，牠縮起一隻腳睡了'], _: ['陪牠到睡著', '把牠放到窩裡，沒多久就睡了', '哄牠睡，牠翻了一次身'] },
  pet: { fish: ['把手指貼在玻璃上，牠跟著游'], plant: ['摸了摸葉子'], bird: ['摸了牠的頭，牠閉上眼睛'], tortoise: ['摸了牠的脖子，牠沒有縮回去'], _: ['摸了牠很久', '摸了牠的背，牠靠過來'] },
};
const TOY = { feather: ['拿逗貓棒陪牠玩，跳了好幾次才抓到', '玩逗貓棒，牠趴低了很久才撲'], yarn: ['跟牠玩毛線球，滾到櫃子底下', '玩毛線球，線散了一半'], box: ['給了牠一個紙箱，牠在裡面不肯出來', '玩躲紙箱，只露出耳朵'], fetch: ['丟球給牠撿，丟幾次撿幾次', '玩丟球，牠撿回來卻不想給'], tug: ['跟牠拔河，最後讓牠贏', '玩拔河繩，牠一步都不讓'], frisbee: ['玩飛盤，跳起來接住了', '丟飛盤，有一次接到又掉了'], willow: ['跟牠玩柳編球，推過來推過去', '玩柳編球，牠用頭頂著走'], tunnel: ['玩鑽隧道，從另一頭探出頭來', '玩隧道，牠進去以後待了一下才出來'], wheel: ['看牠跑滾輪，跑得很專心', '陪牠跑滾輪，停下來喘了一下又跑'], wood: ['玩木球，推得比自己還快', '跟牠玩木球，滾到桌邊接住了'], bell: ['玩鈴鐺，牠敲了又敲', '陪牠玩鈴鐺，牠學會自己搖'], bead: ['跟牠玩小木球，在棲木上推來推去', '玩小木球，掉下去牠還低頭看'], hoop: ['讓牠盪鞦韆，盪得很穩', '玩圓環鞦韆，牠站著不肯下來'], flower: ['給了牠一朵蒲公英，兩口就沒了', '用蒲公英逗牠，牠走得比平常快'], slabs: ['陪牠曬石板，牠把腳都伸出來', '讓牠爬石板，爬上去就不動了'], bubbles: ['開了氣泡石，牠在泡泡裡穿來穿去', '玩氣泡，牠追著泡泡往上游'], moss: ['放了水草球，牠一直用嘴去頂', '玩水草球，頂到水面又沉下來'], arch: ['看牠穿過沉木，一次都沒撞到', '陪牠穿拱門，穿了好幾趟'], turn: ['幫它轉了一圈，讓另一面也見見光', '把它轉過來，葉子換了方向'], mist: ['噴了一點水霧，葉子上都是小水珠', '幫它噴霧，看起來很舒服'], chime: ['掛上風鈴，風一吹葉子也跟著動', '陪它聽了一會兒風鈴'] };
const phrase = (kind, x, i) => { const a = x.data.a, L = a === 'play' ? TOY[x.data.v] || TOY[TOYS[kind][0][0]] : NOTE[a]?.[kind] || NOTE[a]?._; return L ? pick(L, x.id, i) : ''; };
/** 紀錄留多久（伺服器會清掉更早的）。再往前的日子只寫量體重、換房間這些算得出來的事 */
export const KEEP = 117;
/** 那一天的日記：從紀錄寫出來的，每一句都是真的發生過的事。call(pid) 是那個人的名字 */
export function page(pet, list, day, now, call) {
  const { tz, k } = pet.data, K = KINDS[k], n = day - dayOf(pet.made, tz) + 1, today = day === dayOf(now, tz), out = [], ev = list.filter((x) => dayOf(x.made, tz) === day); if (n < 1) return out;
  if (n === 1) out.push(`今天來到這裡。${pick({ plant: ['選了窗邊的位置。'], fish: ['先把整個缸游了一遍。'], bird: ['站在棲木上，看了每一個角落。'] }[k] || ['先躲了一下，後來自己走出來。', '每個角落都聞過一遍。'], pet.id)}`); (pet.data.nm || []).forEach(([t, name], i) => { if (dayOf(t, tz) === day) out.push(i ? `改名叫${name}。` : `有名字了，叫做${name}。`); });
  const used = new Set(); let lines = 0, part = ''; for (let i = 0; i < ev.length && lines < 7; i++) { const x = ev[i]; if (used.has(x.id)) continue; const same = ev.filter((y, j) => j > i && y.data.a === x.data.a && y.made - x.made < 20 * 6e4), who = [...new Set([x.author, ...same.map((y) => y.author)])]; same.forEach((y) => used.add(y.id)); const text = phrase(k, x, 0); if (!text) continue; const p = partOf(hourOf(x.made, tz)), head = p === part ? '' : p + '，'; part = p; out.push(`${head}${who.length > 1 ? who.map(call).join('和') + '一起' : call(x.author)}${text}。`); lines++; }
  if (ev.length > 9) out.push(`今天有人陪了${K.it} ${ev.length} 次。`); if (!ev.length && !today && n > 1 && now - startOf(day, tz) < KEEP * DAY) out.push(pick({ plant: ['今天沒有人來。它自己曬了一下太陽。'], fish: ['今天沒有人來。牠沿著玻璃游了很久。'], bird: ['今天沒有人來。牠對著窗戶叫了幾聲。'] }[k] || ['今天沒有人來。牠在窗邊睡了大半天。', '今天沒有人來。牠把碗聞了好幾次。'], pet.id, day));
  if (n > 1 && (n - 1) % 7 === 0) { const a = weigh(pet, n), b = weigh(pet, n - 7), d = a - b; out.push(`量了一下，${sizeWord(k)} ${measure(k, a)}${measure(k, a) === measure(k, b) ? '，跟上週差不多' : d > 0 ? '，比上週多了一點' : '，比上週少了一點'}。`); }
  for (const [list0, word] of [[TOYS[k], '玩具'], [NOOKS[k], nookWord(k)], [ROOMS, '房間']]) for (const [, name, d] of list0) if (d === n && d > 1) out.push(`一起過了 ${n} 天，多了新的${word}，${name}。`); for (const [id, d] of Object.entries(pet.data.sum?.hab || {})) if (d === day) out.push(habitText(pet, id)); return out;
}

// ---------- 習慣：從照顧的方式學來的 ----------
const clock = (h) => (h === 0 ? '半夜十二點' : partOf(h) + (h % 12 || 12) + '點');
const HABIT = {
  meal: (k, S) => (k === 'plant' ? `習慣${clock(S.meal)}左右喝水。` : `${clock(S.meal)}左右會自己到碗旁邊等。`), toy: (k, S) => { const t = TOYS[k].find((x) => x[0] === S.fav); return k === 'plant' ? `最常有人幫它${{ turn: '轉方向', mist: '噴水霧', chime: '掛風鈴' }[S.fav]}。` : `最喜歡${t?.[1] || '玩具'}，一拿出來就過來。`; },
  walk: (k) => ({ cat: '知道牽繩是什麼意思，會先走到門口。', dog: '聽到牽繩的聲音就跑到門口。', rabbit: '看到門打開會先站起來看。', hamster: '桌上的路都記得了。', bird: '飛完會自己回到棲木上。', tortoise: '有太陽的時候會往門口走。', fish: '有人走過來就跟著游。', plant: '葉子都朝著有太陽的那一邊。' })[k],
  wash: (k) => ({ fish: '換水的時候不躲了。', plant: '葉子一直很乾淨。', bird: '看到水盆就自己跳進去。', cat: '聽到梳子的聲音會自己過來。', rabbit: '梳毛的時候不躲了。' })[k] || '習慣洗澡了，不再躲。', sleep: (k) => (k === 'plant' || k === 'fish' ? '關燈以後很快就安靜下來。' : '要有人陪才肯睡。'), pet: (k) => ({ plant: '有人靠近，葉子就輕輕動。', fish: '認得你們的手指。' })[k] || '很黏人，看到你們就靠過來。', both: (k) => (k === 'plant' ? '兩個人都來的日子，長得特別好。' : '你們都來的那天最放鬆。'), late: () => '跟著你們變成夜貓子，比較晚睡。', early: () => '天一亮就醒，等你們起床。',
};
export const habitText = (pet, id) => HABIT[id]?.(pet.data.k, pet.data.sum || {}) || '';
/** 把已經過完的日子加進統計。同樣的紀錄一定算出同樣的結果，誰來寫都一樣；沒有新的日子就回傳 null */
export function tally(pet, list, now) {
  const { tz } = pet.data, first = dayOf(pet.made, tz), old = pet.data.sum || null, upto = dayOf(now, tz) - 1; let d = old ? old.d + 1 : first; if (d > upto) return null;
  const S = { d: 0, n: {}, by: {}, hr: Array(24).fill(0), toy: {}, wk: [], both: 0, late: 0, soon: 0, hab: {}, meal: 0, fav: '', ...structuredClone(old || {}) }; d = Math.max(d, upto - KEEP);
  for (; d <= upto; d++) {
    const ev = list.filter((x) => dayOf(x.made, tz) === d), who = new Set(); for (const x of ev) { const { a, v } = x.data, h = Math.floor(hourOf(x.made, tz)); S.n[a] = (S.n[a] || 0) + 1; S.by[x.author] = (S.by[x.author] || 0) + 1; who.add(x.author); if (a === 'eat') S.hr[h]++; if (a === 'play' && v) S.toy[v] = (S.toy[v] || 0) + 1; if (h >= 23 || h < 4) S.late++; if (h >= 4 && h < 7) S.soon++; } if (who.size > 1) S.both++; S.d = d;
    const n = d - first + 1; if (n % 7 === 0) { let sum = 0; for (let i = 0; i < 14; i++) sum += feel(pet, list, startOf(d - 6, tz) + (i + 1) * 12 * HOUR).full; if (S.wk.length < 520) S.wk.push(Math.round(sum / 14 * 100) / 100); }
    // 學會了什麼：第一次達到的那天記下來，之後就不會忘
    const learn = (id, ok) => { if (ok && !(id in S.hab)) S.hab[id] = d; }, all = Object.values(S.n).reduce((q, x) => q + x, 0), eats = S.n.eat || 0, best = S.hr.map((x, i) => x + S.hr[(i + 1) % 24]), top = best.indexOf(Math.max(...best)), fav = Object.entries(S.toy).sort((x, y) => y[1] - x[1])[0]; if (!('meal' in S.hab) && eats >= 8 && best[top] / eats >= .45) { S.meal = S.hr[top] >= S.hr[(top + 1) % 24] ? top : (top + 1) % 24; learn('meal', true); } if (!('toy' in S.hab) && fav && fav[1] >= 6 && fav[1] / S.n.play >= .5) { S.fav = fav[0]; learn('toy', true); }
    learn('walk', (S.n.walk || 0) >= 8); learn('wash', (S.n.wash || 0) >= 5); learn('sleep', (S.n.sleep || 0) >= 7); learn('pet', (S.n.pet || 0) >= 8); learn('both', S.both >= 7); learn('late', S.late >= 8 && S.late / all > .3 && !('early' in S.hab)); learn('early', S.soon >= 8 && S.soon / all > .3 && !('late' in S.hab));
  }
  const by = Object.entries(S.by).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)); if (by.length > 40) S.by = Object.fromEntries(by.slice(0, 40)); return S;   // 大群組：只留最常來的
}
/** 快到平常吃飯的時間，牠會先去碗旁邊坐著 */
export const waiting = (pet, s, now) => { const S = pet.data.sum; if (!('meal' in (S?.hab || {})) || s.asleep || s.sulk || s.full > .75) return false; const h = hourOf(now, pet.data.tz), d = Math.abs(((h - S.meal - .4 + 36) % 24) - 12); return d < .8; };
/** 已經有的和下一個會有的 */
export const owned = (list, d) => list.filter((x) => x[2] <= d), coming = (list, d) => list.filter((x) => x[2] > d);

// ---------- 一起取名字 ----------
/** 還沒定的提議：[{ text, who, at }]。上一次定下來以前的都不算；兩個人說的一樣就定了 */
export function ideas(pet, said) {
  const since = pet.data.nm?.at(-1)?.[0] || 0, all = new Map(); for (const m of [...said].sort((a, b) => a.at - b.at)) { const text = String(m.v || '').trim(); if (!text || m.at <= since || text === pet.title) continue; const x = all.get(text) || { text, who: [], at: m.at }; x.who.push(m.p); if (x.who.length === 2) x.at2 = m.at; all.set(text, x); } return [...all.values()];
}
/** 可以定下來了嗎？誰來算都一樣，兩支手機同時寫也不會打架 */
export function agreed(pet, said, people) { const x = ideas(pet, said).filter((q) => q.who.length >= Math.min(2, people)).sort((a, b) => (a.at2 || a.at) - (b.at2 || b.at))[0]; return x ? { title: x.text, data: { nm: [...(pet.data.nm || []), [x.at2 || x.at, x.text]].slice(-8) } } : null; }
/** 現在怎麼叫牠：還沒定之前，只有一個提議就先用那個 */
export function callIt(pet, said = []) { if (pet.title) return pet.title; const q = ideas(pet, said); return q.length === 1 ? q[0].text : pet.data.k === 'plant' ? '還沒取名的盆栽' : `還沒取名的${KINDS[pet.data.k].name}`; }
