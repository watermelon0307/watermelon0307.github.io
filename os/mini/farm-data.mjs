// 像素農場的目錄與時間。不碰畫面、不碰網路。
//
// 生長由伺服器算（20270323_warmth_link_mini_pets.sql）；這裡用同一套公式算「現在長到哪裡」，請傳 store.now()。
// CROPS、TRADES 跟 SQL 裡的 warmth_link__farm_crop、warmth_link__farm_trade 一樣，mini-pets.sql.test.mjs 會比對。

/** hours 幾小時熟；again 摘完再等幾小時（0＝要重種）；n 一格收幾個；months 哪幾個月能種；free＝種子本來就有 */
export const CROPS = {
  turnip: { name: '蕪菁', hours: 4, again: 0, n: 1, months: [3, 4, 5], free: true },
  carrot: { name: '胡蘿蔔', hours: 6, again: 0, n: 1, months: [9, 10, 11, 12, 1, 2, 3, 4, 5], free: true },
  potato: { name: '馬鈴薯', hours: 8, again: 0, n: 2, months: [2, 3, 4, 5], free: false },
  strawberry: { name: '草莓', hours: 12, again: 8, n: 2, months: [12, 1, 2, 3, 4], free: false },
  tulip: { name: '鬱金香', hours: 10, again: 0, n: 1, months: [3, 4, 5], free: false },
  tomato: { name: '番茄', hours: 10, again: 8, n: 2, months: [6, 7, 8, 9], free: true },
  eggplant: { name: '茄子', hours: 12, again: 8, n: 1, months: [6, 7, 8, 9, 10, 11], free: true },
  corn: { name: '玉米', hours: 16, again: 0, n: 2, months: [6, 7, 8], free: false },
  melon: { name: '西瓜', hours: 24, again: 0, n: 1, months: [6, 7, 8], free: false },
  sunflower: { name: '向日葵', hours: 14, again: 0, n: 1, months: [6, 7, 8, 9], free: false },
  sweetpotato: { name: '地瓜', hours: 8, again: 0, n: 2, months: [9, 10, 11], free: true },
  pumpkin: { name: '南瓜', hours: 24, again: 0, n: 1, months: [9, 10, 11], free: false },
  grape: { name: '葡萄', hours: 16, again: 12, n: 2, months: [8, 9, 10, 11], free: false },
  spinach: { name: '菠菜', hours: 4, again: 0, n: 1, months: [12, 1, 2, 3], free: true },
  daikon: { name: '白蘿蔔', hours: 8, again: 0, n: 1, months: [11, 12, 1, 2], free: true },
  cabbage: { name: '高麗菜', hours: 12, again: 0, n: 1, months: [12, 1, 2, 3, 4], free: false },
  snowdrop: { name: '雪花蓮', hours: 14, again: 0, n: 1, months: [12, 1, 2], free: false }
};
const T = (what, k, name, n, most, need) => ({ key: what + '-' + k, what, k, name, n, most, need });
export const TRADES = [
  T('seed', 'potato', '馬鈴薯', 1, 1, { turnip: 6 }), T('seed', 'tulip', '鬱金香', 1, 1, { turnip: 8 }), T('seed', 'strawberry', '草莓', 1, 1, { carrot: 8 }), T('seed', 'cabbage', '高麗菜', 1, 1, { spinach: 6 }), T('seed', 'snowdrop', '雪花蓮', 1, 1, { daikon: 6 }),
  T('seed', 'corn', '玉米', 1, 1, { tomato: 8 }), T('seed', 'sunflower', '向日葵', 1, 1, { eggplant: 6 }), T('seed', 'melon', '西瓜', 1, 1, { tomato: 8, eggplant: 4 }), T('seed', 'pumpkin', '南瓜', 1, 1, { sweetpotato: 8 }), T('seed', 'grape', '葡萄', 1, 1, { eggplant: 8 }),
  T('food', 'biscuit', '胡蘿蔔餅', 2, 99, { carrot: 2 }), T('food', 'fish', '小魚乾', 2, 99, { daikon: 2 }), T('food', 'soup', '蔬菜湯', 2, 99, { cabbage: 1, carrot: 1 }), T('food', 'jam', '草莓醬', 2, 99, { strawberry: 3 }), T('food', 'popcorn', '爆米花', 2, 99, { corn: 2 }), T('food', 'pudding', '南瓜布丁', 2, 99, { pumpkin: 1 }),
  T('deco', 'scarecrow', '稻草人', 1, 1, { carrot: 10 }), T('deco', 'mailbox', '信箱', 1, 1, { spinach: 10 }), T('deco', 'bench', '長椅', 1, 1, { daikon: 12 }), T('deco', 'snowman', '雪人', 1, 1, { snowdrop: 6 }), T('deco', 'lantern', '石燈', 1, 1, { cabbage: 8 }),
  T('deco', 'well', '水井', 1, 1, { potato: 14 }), T('deco', 'flowerbed', '花圃', 1, 1, { tulip: 8 }), T('deco', 'birdhouse', '鳥屋', 1, 1, { eggplant: 12 }), T('deco', 'mill', '風車', 1, 1, { corn: 16 }), T('deco', 'pond', '小池塘', 1, 1, { melon: 6 }),
  T('deco', 'hive', '蜂箱', 1, 1, { sunflower: 8 }), T('deco', 'cart', '手推車', 1, 1, { sweetpotato: 14 }), T('deco', 'swing', '鞦韆', 1, 1, { grape: 12 }), T('deco', 'jack', '南瓜燈', 1, 1, { pumpkin: 4 }),
  T('home', 'haystool', '乾草凳', 1, 4, { carrot: 6 }), T('home', 'cratecase', '木箱櫃', 1, 2, { turnip: 10 }), T('home', 'daikonpillow', '白蘿蔔抱枕', 1, 4, { daikon: 8 }), T('home', 'berrypouf', '草莓坐墊', 1, 4, { strawberry: 8 }), T('home', 'cabbagebed', '高麗菜窩', 1, 2, { cabbage: 6 }),
  T('home', 'snowglobe', '雪花玻璃罩', 1, 2, { snowdrop: 5 }), T('home', 'tulipwreath', '乾燥花圈', 1, 2, { tulip: 6 }), T('home', 'cornlamp', '玉米燈', 1, 2, { corn: 10 }), T('home', 'melonrug', '西瓜地墊', 1, 2, { melon: 4 }), T('home', 'sunpot', '向日葵盆栽', 1, 2, { sunflower: 5 }),
  T('home', 'pumpkinseat', '南瓜凳', 1, 4, { pumpkin: 4 }), T('home', 'grapelights', '葡萄串燈', 1, 2, { grape: 8 }),
  T('wear', 'straw', '草帽', 1, 1, { spinach: 8 }), T('wear', 'sunpin', '向日葵髮夾', 1, 1, { sunflower: 3 }), T('wear', 'pumpkinhat', '南瓜帽', 1, 1, { pumpkin: 2 })
];
export const FOOD_NAMES = { meal: '飼料', ...Object.fromEntries(TRADES.filter((t) => t.what === 'food').map((t) => [t.k, t.name])), ...Object.fromEntries(Object.entries(CROPS).map(([k, c]) => [k, c.name])) };
export const COLS = 6;                                                          // 一排六格
export const SIZES = [[0, 12], [10, 18], [30, 24], [60, 30], [100, 36]];        // 一共收了幾個 → 田有幾格
const H = 3600000;
/** 長了多少毫秒：澆過水的那段算兩倍（跟 warmth_link__farm_grown 一樣） */
export const grown = (d, now) => d.base + Math.max(0, now - d.at) + Math.max(0, Math.min(now, d.wet) - d.at);
export const need = (d) => (CROPS[d.crop]?.hours || 1) * H;
/** 一格田現在的樣子 { stage 0–4, part 0–1, ripe, wet, left 還要幾毫秒 } */
export function look(d, now) {
  const all = need(d), g = Math.min(all, grown(d, now)), part = g / all, ripe = g >= all, wet = Math.max(0, d.wet - now), rest = all - g;
  return { part, ripe, wet: wet > 0, dry: wet <= 3 * H, left: ripe ? 0 : rest <= wet * 2 ? rest / 2 : rest - wet, stage: ripe ? 4 : part < .12 ? 0 : part < .4 ? 1 : part < .72 ? 2 : 3 };
}
export const monthAt = (tz, now) => { try { return +new Intl.DateTimeFormat('en-US', { timeZone: tz, month: 'numeric' }).format(now); } catch { return new Date(now).getMonth() + 1; } };
export const SEASONS = ['春', '夏', '秋', '冬'];
export const seasonOf = (month) => (month >= 3 && month <= 5 ? 0 : month >= 6 && month <= 8 ? 1 : month >= 9 && month <= 11 ? 2 : 3);
/** 還要多久，短短的：3 小時、40 分 */
export const span = (ms) => (ms <= 0 ? '好了' : ms < H ? Math.max(1, Math.ceil(ms / 60000)) + ' 分' : ms < 10 * H ? (Math.round(ms / H * 2) / 2 + '').replace('.5', ' 小時半').replace(/^(\d+)$/, '$1 小時') : Math.round(ms / H) + ' 小時');
