// 單位換算：長度、面積、體積、重量、溫度、速度、時間、資料量、網速、能量、功率、壓力、角度、油耗，含台灣日常單位。
//
//   convert(3, 'km', 'mi')            → 1.864113576712
//   parseUnit('一坪是幾平方公尺')      → { value:1, from, to, result:3.305785…, text:'1 坪 = 3.30579 平方公尺', … }
//   convertCurrency(100, 32.1)        → 3210（匯率每天都在變，要使用者自己填，這裡不內建）
import { dict } from './dict.mjs';
import { CHINESE_DIGITS, readChinese } from './chinese.mjs';
import { tidy } from './values.mjs';

const CHI = 10 / 33, PING = 400 / 121; // 1 台尺＝10/33 公尺，1 坪＝36 平方台尺
const DAY = 86400, YEAR = 365.2425 * DAY;

/** 每一類：[名稱, 常用（沒說要換成什麼時列出來的）, [[id, 名稱, 符號, 等於幾個基準單位, 別名（空白分開）, 說明?], …]] */
const TABLE = {
  length: ['長度', 'cm m km in ft mi chi', [
    ['nm', '奈米', 'nm', 1e-9, '納米'], ['um', '微米', 'µm', 1e-6, 'um micron'], ['mm', '公釐', 'mm', 1e-3, '毫米 公厘 millimeter'], ['cm', '公分', 'cm', 1e-2, '厘米 centimeter'], ['dm', '公寸', 'dm', 0.1, '分米'],
    ['m', '公尺', 'm', 1, '米 meter metre'], ['km', '公里', 'km', 1000, '千米 kilometer kilometre'], ['in', '英吋', 'in', 0.0254, '吋 英寸 inch inches " ″'], ['ft', '英呎', 'ft', 0.3048, "呎 英尺 foot feet ' ′"], ['yd', '碼', 'yd', 0.9144, 'yard'],
    ['mi', '英里', 'mi', 1609.344, '哩 英哩 mile'], ['nmi', '海里', 'nmi', 1852, '浬 海浬'], ['cun', '台寸', '台寸', CHI / 10, '寸'], ['chi', '台尺', '台尺', CHI, '尺'], ['zhang', '台丈', '台丈', CHI * 10, '丈'],
    ['li', '華里', '華里', 500, '市里 里路'], ['au', '天文單位', 'AU', 149597870700, ''], ['ly', '光年', 'ly', 9460730472580800, 'lightyear'], ['pc', '秒差距', 'pc', 3.0856775814913673e16, 'parsec']
  ]],
  area: ['面積', 'm2 ping ft2 ha jia', [
    ['mm2', '平方公釐', 'mm²', 1e-6, '平方毫米'], ['cm2', '平方公分', 'cm²', 1e-4, '平方厘米'], ['m2', '平方公尺', 'm²', 1, '平方米 平米 sqm'], ['are', '公畝', 'a', 100, 'are'], ['ha', '公頃', 'ha', 1e4, 'hectare'], ['km2', '平方公里', 'km²', 1e6, '平方千米'],
    ['ping', '坪', '坪', PING, ''], ['fen', '分地', '分地', PING * 293.4, '分'], ['jia', '甲', '甲', PING * 2934, '甲地'], ['cai', '才', '才', CHI * CHI, '平方台尺', '玻璃、廣告輸出用的才，等於一平方台尺。'],
    ['mu', '市畝', '市畝', 2000 / 3, '畝'], ['in2', '平方英吋', 'in²', 0.00064516, '平方吋 平方英寸 sqin'], ['ft2', '平方英呎', 'ft²', 0.09290304, '平方呎 平方英尺 sqft'], ['yd2', '平方碼', 'yd²', 0.83612736, 'sqyd'], ['acre', '英畝', 'ac', 4046.8564224, 'acre'], ['mi2', '平方英里', 'mi²', 2589988.110336, '平方哩 平方英哩 sqmi']
  ]],
  volume: ['體積', 'ml l cup tbsp tsp floz gal', [
    ['ml', '毫升', 'mL', 1e-3, 'cc c.c. 西西 公撮 milliliter'], ['dl', '公合', 'dL', 0.1, '分升'], ['l', '公升', 'L', 1, '升 立升 liter litre'], ['kl', '公秉', 'kL', 1000, '千升'], ['mm3', '立方公釐', 'mm³', 1e-6, '立方毫米'], ['cm3', '立方公分', 'cm³', 1e-3, '立方厘米'], ['m3', '立方公尺', 'm³', 1000, '立方米 度水 cbm'],
    ['tsp', '小匙', 'tsp', 0.005, '茶匙 teaspoon', '小匙以 5 毫升計。'], ['tbsp', '大匙', 'tbsp', 0.015, '湯匙 tablespoon', '大匙以 15 毫升計。'], ['cup', '杯', 'cup', 0.24, '量杯', '一杯以 240 毫升計（台灣食譜與營養標示的用法）。'], ['bowl', '碗', '碗', 0.24, '飯碗', '一碗以標準飯碗 240 毫升計，家裡的碗大小不一定。'], ['ricecup', '米杯', '米杯', 0.18, '量米杯', '電鍋附的量米杯以 180 毫升計。'],
    ['gal', '加侖', 'gal', 3.785411784, '美制加侖 gallon', '這是美制加侖；英制加侖比較大，要寫「英制加侖」。'], ['ukgal', '英制加侖', 'UK gal', 4.54609, ''], ['qt', '夸脫', 'qt', 0.946352946, 'quart'], ['pt', '品脫', 'pt', 0.473176473, 'pint'], ['floz', '液盎司', 'fl oz', 0.0295735295625, '液體盎司 盎司 floz oz'], ['bbl', '桶', 'bbl', 158.987294928, '油桶 barrel', '這是原油用的桶，42 加侖。'],
    ['in3', '立方英吋', 'in³', 0.016387064, '立方吋 立方英寸'], ['ft3', '立方英呎', 'ft³', 28.316846592, '立方呎 立方英尺'], ['cuft', '才', '才', 28.316846592, '材積', '貨運算材積的才，以一立方英呎計；有的業者用 27,000 立方公分。'], ['chi3', '立方台尺', '立方台尺', CHI ** 3 * 1000, '']
  ]],
  weight: ['重量', 'g kg jin liang lb oz', [
    ['ug', '微克', 'µg', 1e-6, 'ug mcg'], ['mg', '毫克', 'mg', 1e-3, '公絲'], ['g', '公克', 'g', 1, '克 gram'], ['kg', '公斤', 'kg', 1000, '千克 公斤重 kilo kilogram'], ['t', '公噸', 't', 1e6, '噸 tonne'],
    ['qian', '台錢', '錢', 3.75, '錢'], ['liang', '台兩', '兩', 37.5, '兩'], ['jin', '台斤', '台斤', 600, '斤', '台斤是 600 公克；大陸的市斤是 500 公克。'], ['dan', '擔', '擔', 60000, '台擔'], ['cnjin', '市斤', '市斤', 500, ''],
    ['oz', '盎司', 'oz', 28.349523125, '安士 ounce'], ['lb', '磅', 'lb', 453.59237, '英磅 lbs pound'], ['st', '英石', 'st', 6350.29318, 'stone'], ['ston', '美噸', 'US ton', 907184.74, '短噸'], ['lton', '英噸', 'UK ton', 1016046.9088, '長噸'], ['ct', '克拉', 'ct', 0.2, 'carat'], ['gr', '格令', 'gr', 0.06479891, 'grain']
  ]],
  temperature: ['溫度', 'c f k', [
    ['c', '攝氏度', '°C', 1, 'C 度C 攝氏 度 ° celsius'], ['f', '華氏度', '°F', 5 / 9, 'F 度F 華氏 fahrenheit'], ['k', '克耳文', 'K', 1, '度K 絕對溫度 開爾文 凱氏度 kelvin']
  ]],
  speed: ['速度', 'kmh mps mph kn', [
    ['mps', '公尺每秒', 'm/s', 1, '公尺/秒 米/秒 米每秒 mps'], ['kmh', '公里每小時', 'km/h', 1 / 3.6, '公里/小時 公里/時 公里每時 千米/小時 千米每小時 kph kmh km/hr'], ['mph', '英里每小時', 'mph', 0.44704, '英里/小時 英里/時 哩每小時 mi/h'], ['kn', '節', 'kn', 1852 / 3600, '海里每小時 海里/小時 knot kt'], ['fps', '英呎每秒', 'ft/s', 0.3048, '呎每秒 英尺每秒 英呎/秒'],
    ['mach', '馬赫', 'Mach', 340.294, 'mach', '以攝氏 15 度的海平面音速計。'], ['lightspeed', '倍光速', 'c', 299792458, '光速']
  ]],
  time: ['時間', 's min h day week', [
    ['ns', '奈秒', 'ns', 1e-9, '納秒'], ['us', '微秒', 'µs', 1e-6, 'us'], ['ms', '毫秒', 'ms', 1e-3, 'millisecond'], ['s', '秒', 's', 1, '秒鐘 sec second'], ['min', '分鐘', 'min', 60, '分 minute'], ['ke', '刻', '刻', 900, '刻鐘'], ['h', '小時', 'h', 3600, '時 鐘頭 hr hour'], ['shichen', '時辰', '時辰', 7200, ''],
    ['day', '天', 'd', DAY, '日 d day'], ['week', '週', '週', 7 * DAY, '星期 禮拜 周 week'], ['month', '個月', '個月', YEAR / 12, '月 month', '一個月以平均 30.44 天計。'], ['year', '年', '年', YEAR, 'yr year', '一年以平均 365.2425 天計。'], ['century', '世紀', '世紀', 100 * YEAR, '']
  ]],
  data: ['資料量', 'mb gb mib gib', [
    ['bit', '位元', 'bit', 0.125, 'b 比特'], ['byte', '位元組', 'B', 1, 'bytes 字節'],
    ...[['K', 1], ['M', 2], ['G', 3], ['T', 4], ['P', 5], ['E', 6]].flatMap(([p, i]) => [
      [`${p}b`.toLowerCase(), `${p}B`, `${p}B`, 1000 ** i, `${p}byte ${p}`, `${p}B 是 1000 進位；電腦系統顯示的常是 1024 進位，那要寫 ${p}iB。`], [`${p}ib`.toLowerCase(), `${p}iB`, `${p}iB`, 1024 ** i, ''], [`${p}bit`.toLowerCase(), `${p}b`, `${p}b`, 125 * 1000 ** (i - 1), `${p}bit`]
    ])
  ]],
  bitrate: ['網速', 'mbps mbs', [
    ['bps', 'bps', 'bps', 1, 'bit/s b/s'], ['kbps', 'Kbps', 'Kbps', 1e3, 'Kb/s kbit/s'], ['mbps', 'Mbps', 'Mbps', 1e6, 'Mb/s mbit/s'], ['gbps', 'Gbps', 'Gbps', 1e9, 'Gb/s gbit/s'],
    ['bs', 'B/s', 'B/s', 8, ''], ['kbs', 'KB/s', 'KB/s', 8e3, 'KBps'], ['mbs', 'MB/s', 'MB/s', 8e6, 'MBps'], ['gbs', 'GB/s', 'GB/s', 8e9, 'GBps']
  ]],
  energy: ['能量', 'kj kcal kwh', [
    ['j', '焦耳', 'J', 1, '焦 joule'], ['kj', '千焦', 'kJ', 1e3, '千焦耳'], ['mj', '百萬焦耳', 'MJ', 1e6, ''], ['cal', '卡', 'cal', 4.184, '小卡 卡路里 calorie', '這裡的卡是 cal；食物上寫的熱量通常是大卡（kcal），差 1000 倍。'], ['kcal', '大卡', 'kcal', 4184, '千卡 Cal'],
    ['wh', '瓦時', 'Wh', 3600, ''], ['kwh', '度電', 'kWh', 3.6e6, '千瓦時 度 度的電', '一度電是 1 千瓦用一小時。'], ['btu', '英熱單位', 'BTU', 1055.05585262, ''], ['ev', '電子伏特', 'eV', 1.602176634e-19, '']
  ]],
  power: ['功率', 'w kw ps hp', [
    ['w', '瓦', 'W', 1, '瓦特 watt'], ['kw', '千瓦', 'kW', 1e3, ''], ['mw', '百萬瓦', 'MW', 1e6, ''], ['ps', '馬力', 'PS', 735.49875, '公制馬力 匹 匹馬力'], ['hp', '英制馬力', 'hp', 745.6998715822702, ''], ['btuh', 'BTU/h', 'BTU/h', 1055.05585262 / 3600, 'btuh'], ['kcalh', '大卡每小時', 'kcal/h', 4184 / 3600, '大卡/小時']
  ]],
  pressure: ['壓力', 'kpa bar psi atm mmhg', [
    ['pa', '帕', 'Pa', 1, '帕斯卡'], ['hpa', '百帕', 'hPa', 100, ''], ['kpa', '千帕', 'kPa', 1e3, ''], ['mpa', '百萬帕', 'MPa', 1e6, ''], ['mbar', '毫巴', 'mbar', 100, ''], ['bar', '巴', 'bar', 1e5, ''], ['atm', '大氣壓', 'atm', 101325, '標準大氣壓 大氣壓力'],
    ['mmhg', '毫米汞柱', 'mmHg', 133.322387415, '公釐汞柱 毫米水銀柱'], ['torr', '托', 'Torr', 101325 / 760, ''], ['psi', 'psi', 'psi', 6894.757293168361, '磅每平方英吋 磅/平方英吋 磅'], ['kgcm2', '公斤每平方公分', 'kgf/cm²', 98066.5, '公斤/平方公分 kg/cm2 kgf/cm2'], ['cmh2o', '公分水柱', 'cmH₂O', 98.0665, ''], ['inhg', '英吋汞柱', 'inHg', 3386.388640341, '']
  ]],
  angle: ['角度', 'deg rad turn', [
    ['deg', '度', '°', 1, '° degree'], ['rad', '弧度', 'rad', 180 / Math.PI, '弳 radian'], ['arcmin', '角分', '′', 1 / 60, "分 '"], ['arcsec', '角秒', '″', 1 / 3600, '秒 "'], ['grad', '百分度', 'grad', 0.9, 'gon'], ['turn', '圈', '圈', 360, '轉 周 turn']
  ]],
  fuel: ['油耗', 'kml l100 mpg', [
    ['kml', '公里每公升', 'km/L', 1, '公里/公升 公里/升 公里每升 kmpl'], ['l100', '公升每百公里', 'L/100km', 1, '公升/百公里 升/百公里 公升/100公里'], ['mpg', '英里每加侖', 'mpg', 1.609344 / 3.785411784, '英里/加侖'], ['ukmpg', '英制英里每加侖', 'UK mpg', 1.609344 / 4.54609, '']
  ]]
};
/** 不是單純乘一個倍數的單位：先加減，或是倒數。 */
const SPECIAL = {
  f: { read: (n) => (n - 32) * 5 / 9, write: (n) => n * 9 / 5 + 32 },
  k: { read: (n) => n - 273.15, write: (n) => n + 273.15 },
  l100: { read: (n) => 100 / n, write: (n) => 100 / n }
};
const ZERO = { c: -273.15, f: -459.67, k: 0 }; // 絕對零度

export class UnitError extends Error { constructor(message) { super(message); this.name = 'UnitError'; } }

// ── 建表 ────────────────────────────────────────────────────
const SIMPLIFIED = Object.fromEntries('两兩 亩畝 仑侖 时時 钟鐘 摄攝 华華 码碼 节節 马馬 气氣 压壓 顷頃 钱錢 担擔 转轉 吨噸 脱脫 纳奈 开開 尔爾 绝絕 对對 温溫 单單 组組 节節 电電 热熱 瓦瓦 汤湯 体體 标標 准準 线線 换換 为為 几幾 么麼 于於 约約 请請 问問 礼禮 个個 负負 点點 万萬 亿億 臺台 担擔 厘釐 当當 当當 总總 过過 这這 边邊'.split(' ').map((p) => [...p]));
/** 全形、上標、㎡ 這類寫法統一，簡體換成繁體，「公厘」與「公釐」視為同一個字。 */
const fold = (text) => String(text).normalize('NFKC').replace(/[\u4e00-\u9fff]/g, (c) => SIMPLIFIED[c] || c).replace(/[’‘`]/g, "'").replace(/[“”]/g, '"');

/** 全部單位 → [{ id, kind, kindName, name, symbol, note }]，照類別排好，可以直接做選單。 */
export const UNITS = [];
/** 類別 → [{ id, name, units:[單位…], common:[常用單位的 id] }]。 */
export const UNIT_KINDS = [];
const BY_ID = new Map(), EXACT = new Map(), LOOSE = new Map();

const push = (map, key, unit) => { const list = map.get(key); if (!list) map.set(key, [unit]); else if (!list.includes(unit)) list.push(unit); };
for (const [kind, [kindName, common, rows]] of Object.entries(TABLE)) {
  const units = rows.map(([id, name, symbol, factor, aliases, note]) => {
    const unit = { id, kind, kindName, name, symbol, factor, ...(note && { note }) };
    BY_ID.set(id, unit);
    for (const a of [name, symbol, ...aliases.split(' ')]) if (a) { push(EXACT, fold(a), unit); push(LOOSE, fold(a).toLowerCase(), unit); }
    return unit;
  });
  UNITS.push(...units);
  UNIT_KINDS.push({ id: kind, name: kindName, units, common: common.split(' ') });
}
const PREFER = dict({ 度: 'c', '°': 'deg', 分: 'min', 秒: 's', 盎司: 'oz', oz: 'oz', 磅: 'lb', 才: 'cai', "'": 'ft', '"': 'in', k: 'k', b: 'byte', m: 'm', mb: 'mb', kb: 'kb', gb: 'gb', tb: 'tb' });
const order = (key, list) => { const first = BY_ID.get(PREFER[key]); return first && list.includes(first) ? [first, ...list.filter((u) => u !== first)] : list; };

/** 一個寫法可能是哪些單位（「度」可以是溫度、角度、度電）；大小寫完全相同的優先，沒有就回空陣列。 */
export function findUnits(text) {
  if (typeof text === 'object' && text) return [text];
  const key = fold(text).trim().replace(/^°\s*(?=[CFK]$)/i, '°'), low = key.toLowerCase(), one = low.replace(/s$/, '');
  if (BY_ID.has(key)) return order(key, [BY_ID.get(key), ...(EXACT.get(key) || [])].filter((u, i, a) => a.indexOf(u) === i));
  const hit = EXACT.get(key) || LOOSE.get(low) || (low.length > 2 && LOOSE.get(one)) || [];
  return order(EXACT.has(key) ? key : low, hit);
}
/** 找單位；同一個寫法有好幾種意思時，用 kind 指定類別。找不到回 null。 */
export const findUnit = (text, kind = null) => findUnits(text).find((u) => !kind || u.kind === kind) || null;

// ── 換算 ────────────────────────────────────────────────────
const toBase = (n, u) => (SPECIAL[u.id] ? SPECIAL[u.id].read(n) : n * u.factor), fromBase = (n, u) => (SPECIAL[u.id] ? SPECIAL[u.id].write(n) : n / u.factor);
const change = (n, a, b) => (a === b ? n : SPECIAL[a.id] || SPECIAL[b.id] ? tidy(fromBase(toBase(n, a), b)) : tidy(n * (a.factor / b.factor)));

/** 兩邊的寫法各有好幾種意思時，挑同一類的那一對。 */
function pair(from, to) {
  const a = findUnits(from), b = findUnits(to);
  if (!a.length || !b.length) throw new UnitError(`不認得單位「${a.length ? to : from}」。`);
  for (const x of a) for (const y of b) if (x.kind === y.kind) return [x, y];
  throw new UnitError(mismatch(a[0], b[0]));
}
function mismatch(a, b) {
  const water = [a.kind, b.kind].sort().join() === 'volume,weight' ? '要知道是什麼東西才能換；水的話，1 公升大約 1 公斤。' : '不能互相換算。';
  return `${a.name}是${a.kindName}，${b.name}是${b.kindName}，${water}`;
}
/** convert(3, 'km', 'mi')。單位可以寫 id、符號或名稱；不認得或不同類會丟 UnitError（message 是白話）。 */
export function convert(value, from, to) {
  const n = typeof value === 'number' ? value : Number(value), [a, b] = pair(from, to);
  if (!Number.isFinite(n)) throw new UnitError('要換算的數量不是數字。');
  if (a.id in ZERO && n < ZERO[a.id]) throw new UnitError(`溫度不會低於絕對零度（${ZERO[a.id]} ${a.symbol}）。`);
  if ((a.id === 'l100' || b.id === 'l100') && n <= 0) throw new UnitError('油耗要大於 0。');
  return change(n, a, b);
}

/** 給人看的數字：千分位，小的留 6 位有效數字，很大很小的用 10 的次方。 */
export function formatAmount(n) {
  const a = Math.abs(n);
  if (a >= 1e15 || (a > 0 && a < 1e-6)) { const [m, e] = n.toExponential(5).split('e'); return `${Number(m)}×10^${Number(e)}`; }
  const s = String(a >= 1000 ? Math.round(n * 100) / 100 : Number(n.toPrecision(6))), [int, frac] = (s.includes('e') ? n.toFixed(12).replace(/0+$/, '') : s).split('.');
  return int.replace(/\B(?=(\d{3})+$)/g, ',') + (frac ? '.' + frac : '');
}
const amountText = (n, unit) => `${formatAmount(n)}${/^[°′″]/.test(unit.symbol) && unit.kind !== 'angle' ? ` ${unit.symbol}` : ` ${unit.name}`}`;

// ── 貨幣：不內建匯率 ────────────────────────────────────────
/** 匯率由使用者自己填：convertCurrency(100, 32.1) → 3210（1 美金＝32.1 元時，100 美金是多少元）。 */
export function convertCurrency(amount, rate) {
  const n = Number(amount), r = Number(rate);
  if (!Number.isFinite(n)) throw new UnitError('金額不是數字。');
  if (rate === null || rate === '' || !Number.isFinite(r) || r <= 0) throw new UnitError('請先填匯率，要是大於 0 的數字，例如 1 美金換 32.1 元就填 32.1。');
  return tidy(n * r);
}
/** 認得的貨幣 → [{ code, name, symbol }]。 */
export const CURRENCIES = [];
const MONEY = new Map();
for (const [code, name, symbol, aliases] of [['TWD', '台幣', 'NT$', '新台幣 元 塊 塊錢 圓 NTD NT$ NT'], ['USD', '美金', 'US$', '美元 美鈔 US$ $'], ['JPY', '日圓', '¥', '日幣 日元 円 ¥ YEN'], ['CNY', '人民幣', '¥', 'RMB'], ['HKD', '港幣', 'HK$', '港元 港紙 HK$'], ['EUR', '歐元', '€', '€'], ['GBP', '英鎊', '£', '£'], ['KRW', '韓元', '₩', '韓幣 韓圜 ₩'], ['AUD', '澳幣', 'A$', '澳元 A$'], ['CAD', '加幣', 'C$', '加元 C$'], ['SGD', '新加坡幣', 'S$', '新幣 S$'], ['THB', '泰銖', '฿', '泰幣 ฿'], ['VND', '越南盾', '₫', '越盾 ₫'], ['MYR', '馬幣', 'RM', '令吉 RM'], ['PHP', '披索', '₱', '菲幣 ₱'], ['IDR', '印尼盾', 'Rp', ''], ['INR', '盧比', '₹', '₹'], ['CHF', '瑞士法郎', 'CHF', '瑞郎'], ['NZD', '紐幣', 'NZ$', '紐元']]) {
  const c = { code, name, symbol, kind: 'currency', kindName: '貨幣', id: code };
  CURRENCIES.push(c);
  for (const a of [code, name, ...aliases.split(' ')]) if (a) MONEY.set(fold(a).toLowerCase(), c);
}

// ── 看懂一句話 ──────────────────────────────────────────────
const NAMES = [...new Set([...LOOSE.keys(), ...MONEY.keys()])].sort((a, b) => b.length - a.length);
const BY_FIRST = new Map();
for (const n of NAMES) push(BY_FIRST, n[0], n);
const LINK = /^(?:換算成|換算為|換算|轉換成|轉換為|轉換|換成|換為|轉成|折合|相當於|等於|換|轉|是|為|=>?|→|->|(?:to|into|in|as|equals?|is)(?![a-z]))/i, ASK = /^(?:多少|幾|什麼|how\s+(?:many|much))/i;
const FILLER = /^(?:[\s,，。.?？!！:：、~～]|請問|請|幫我|把|大約|大概|約|左右|一共|總共|有|會|嗎|呢|啊|的|個|which|what|the|of|a(?![a-z]))/i;
const NUMBER = /^[-−+]?\s*(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?(?:e[+-]?\d+)?|\.\d+)/i;

/** 由左到右讀；讀不懂的地方就停下來，不硬猜。 */
class Reader {
  constructor(text) { this.s = text; }
  take(re) { const m = re.exec(this.s); if (m) this.s = this.s.slice(m[0].length); return m; }
  space() { this.take(/^\s+/); }
  filler() { while (this.take(FILLER)); }
  number() {
    this.space();
    const minus = this.take(/^(?:零下|負)\s*/) ? -1 : 1, m = this.take(NUMBER);
    let n = m ? Number(m[0].replace(/[,\s]/g, '').replace('−', '-')) : this.chinese();
    if (n === null) return null;
    const over = m && this.take(/^\s*[/⁄]\s*(\d+)/), more = !over && m && this.take(/^\s+(\d+)\s*[/⁄]\s*(\d+)/);
    if (over) n /= +over[1]; else if (more) n += more[1] / more[2];
    const big = m && this.take(/^\s*([萬億]|[千百](?![米克瓦卡帕焦]))/);
    if (big) n *= { 百: 100, 千: 1000, 萬: 1e4, 億: 1e8 }[big[1]];
    if (this.take(/^\s*個?半(?!徑)/)) n += 0.5;
    return tidy(n * minus);
  }
  /** 「三兩」的兩是單位、「兩百」的兩是數字：後面接十百千萬，或在最前面時才算數字。 */
  chinese() {
    let i = 0;
    while (i < this.s.length && (this.s[i] === '點' || CHINESE_DIGITS.includes(this.s[i])) && !(this.s[i] === '兩' && i && !/[十百千萬億]/.test(this.s[i + 1] || ''))) i++;
    if (!i && this.s[0] === '半') i = 1;
    for (; i > 0; i--) { const n = readChinese(this.s.slice(0, i)); if (n !== null) { this.s = this.s.slice(i); return n; } }
    return null;
  }
  /** 最長的先比對；英文單位後面不能還有字母，才不會把 meeting 看成 m。 */
  unit() {
    this.space();
    const low = this.s.toLowerCase();
    for (const name of BY_FIRST.get(low[0]) || []) {
      if (!low.startsWith(name)) continue;
      const plural = /[a-z]$/.test(name) && low[name.length] === 's' && !/[a-z]/.test(low[name.length + 1] || '') ? 1 : 0, end = name.length + plural;
      if (/[a-z]$/.test(name) && /[a-z]/.test(low[end] || '')) continue;
      const text = this.s.slice(0, name.length), units = findUnits(text), money = MONEY.get(name);
      this.s = this.s.slice(end);
      return { text, units: money ? [money, ...units] : units };
    }
    return null;
  }
  /** 「5 呎 8 吋」「兩坪半」「2 斤 4 兩」 */
  quantity() {
    const parts = [];
    for (;;) {
      const back = this.s, prefix = parts.length ? null : this.take(/^\s*(NT\$|US\$|HK\$|\$|€|£|¥|₩)/i), n = this.number();
      this.take(/^\s*個(?!月)/);
      const unit = n === null ? null : prefix ? { units: [MONEY.get(prefix[1].toLowerCase())] } : this.unit();
      if (!unit) { this.s = back; break; }
      const half = this.take(/^半(?!徑)/) ? 0.5 : 0;
      parts.push({ n: n + (n < 0 ? -half : half), units: unit.units });
      if (prefix) break;
    }
    return parts.length ? parts : null;
  }
}

/** 「攝氏 30 度」「華氏幾度」「時速 100 公里」「每秒幾公尺」把類別放在前面，先換成單位在後面的寫法。 */
function rephrase(s) {
  const num = '((?:零下|負|-)?\\s*[\\d.,點〇零一二兩三四五六七八九十百]+)', ask = '(幾|多少)', len = '(公里|英里|英哩|海里|公尺|英呎|米)';
  return s.trim().replace(new RegExp(`(攝氏|華氏)\\s*${num}\\s*度?`, 'g'), '$2$1度').replace(new RegExp(`(攝氏|華氏)\\s*${ask}\\s*度`, 'g'), '$2$1度').replace(/度\s*°?\s*([CF])(?![a-z])/gi, '°$1')
    .replace(new RegExp(`(?:時速|每小時)\\s*(?:${num}|${ask})\\s*${len}`, 'g'), (_, n, q, l) => `${n || q}${l}每小時`).replace(new RegExp(`(?:秒速|每秒)\\s*(?:${num}|${ask})\\s*${len}`, 'g'), (_, n, q, l) => `${n || q}${l}每秒`);
}
const PER_HOUR = { km: 'kmh', mi: 'mph', nmi: 'kn', m: 'mps', ft: 'fps' };

/**
 * 看懂「3 公里換英里」「一坪是幾平方公尺」「350F 是幾度C」「幾公分是 1 吋」「5 呎 8 吋」。不是在問單位就回 null。
 * 回 { value, from, to, result, text, others:[{ unit, value, text }], note?, error? }；沒說要換成什麼時 to、result 是 null，看 others。
 * 貨幣要給 rates：{ USD: 32.1, JPY: 0.21 }（每一單位值多少台幣），沒給就回 needsRate:true。
 */
export function parseUnit(text, { rates = null } = {}) {
  const r = new Reader(rephrase(fold(text)));
  if (r.s.length > 120) return null;
  r.filler();
  let parts = r.quantity(), target = null, implied = false;
  if (parts) {
    target = readTarget(r);
  } else { // 「幾公分是 1 吋」「公里換英里」
    const asked = r.take(ASK), first = r.unit();
    if (!first) return null;
    r.filler();
    const linked = r.take(LINK);
    r.filler();
    if (asked) { parts = linked && r.quantity(); target = first; } else if (linked || r.take(ASK)) { parts = [{ n: 1, units: first.units }]; r.take(ASK); r.filler(); target = r.unit(); implied = true; }
    if (!parts || (implied && !target)) return null;
  }
  r.filler();
  if (r.s) return null; // 還有看不懂的字，多半不是在問換算
  return answer(parts, target?.units || null, rates);
}
function readTarget(r) {
  r.filler();
  const linked = r.take(LINK);
  r.filler();
  const asked = r.take(ASK);
  r.filler();
  if (asked && /多少/.test(asked[0]) && r.s[0] === '錢') return null; // 「一斤多少錢」是在問價錢
  const back = r.s, unit = r.unit();
  if (unit && !linked && !asked) r.s = back; // 「3 公里 5」這種不是目標單位
  return linked || asked ? unit : null;
}

function answer(parts, targets, rates) {
  const [from, to] = choose(parts, targets);
  if (!from) { const [a, b] = [parts[0].units[0], (parts.find((p) => !p.units.some((u) => parts[0].units.some((x) => x.kind === u.kind))) || { units: targets || parts[0].units }).units[0]]; return failed(parts[0].n, a, b, mismatch(a, b)); }
  if (from.kind === 'currency') return money(parts[0].n, from, to, rates);
  const list = parts.map((p) => ({ n: p.n, unit: p.units.find((u) => u.kind === from.kind) })), value = tidy(list.reduce((sum, p) => sum + (p.unit === from ? p.n : change(p.n, p.unit, from)), 0));
  const said = list.map((p) => amountText(p.n, p.unit)).join(' ');
  try {
    const result = to && convert(value, from, to), others = (UNIT_KINDS.find((k) => k.id === from.kind).common).map((id) => BY_ID.get(id)).filter((u) => u !== from && u !== to).map((unit) => { const v = convert(value, from, unit); return { unit, value: v, text: amountText(v, unit) }; }).filter((o) => !o.value || (Math.abs(o.value) >= 0.001 && Math.abs(o.value) < 1e7));
    const note = [...list.map((p) => p.unit), to].find((u) => u?.note)?.note;
    return { kind: from.kind, value, from, to: to || null, result: to ? result : null, text: `${said} = ${to ? amountText(result, to) : others.slice(0, 2).map((o) => o.text).join(' = ')}`, others, ...(note && { note }) };
  } catch (e) { if (e instanceof UnitError) return failed(value, from, to || null, e.message); throw e; }
}
const failed = (value, from, to, error) => ({ kind: from.kind, value, from, to, result: null, text: '', others: [], error });
/** 每一段和目標都屬於同一類時，才是大家說的那個意思。「時速 100 公里是幾英里」的英里是英里每小時。 */
function choose(parts, targets) {
  const first = parts[0].units.filter((u) => parts.every((p) => p.units.some((x) => x.kind === u.kind)));
  if (!targets) return [first[0], null];
  for (const a of first) for (const b of targets) if (a.kind === b.kind) return [a, b];
  const speed = first.find((u) => u.kind === 'speed'), length = targets.find((u) => PER_HOUR[u.id]);
  return speed && length ? [speed, BY_ID.get(PER_HOUR[length.id])] : [null, null];
}
function money(value, from, to, rates) {
  const base = { kind: 'currency', value, from, to: to || null, result: null, text: '', others: [] }, rate = (c) => (c.code === 'TWD' ? 1 : Number(rates?.[c.code]) || 0);
  if (!to) return { ...base, error: '要換成哪一種錢？例如「100 美金換台幣」。' };
  if (!rate(from) || !rate(to)) { const c = rate(from) ? to : from; return { ...base, needsRate: true, error: `匯率每天都在變，這裡沒有內建。先填 1 ${c.name}等於多少台幣，再換算。` }; }
  const result = convertCurrency(value, rate(from) / rate(to));
  return { ...base, result, text: `${formatAmount(value)} ${from.name} = ${formatAmount(Math.round(result * 100) / 100)} ${to.name}` };
}
