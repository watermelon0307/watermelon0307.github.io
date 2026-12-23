// 農曆、節氣、節日（1900–2100，時區一律 UTC+8）。
import { dayNum, dayStr, toDay, fromDay, weekdayOf, fromMin } from './day.mjs';

// ── 農曆年表 ─────────────────────────────────────────────
// 用查表而不是現場算朔望：農曆是「頒布的曆」，差一秒就會跨過午夜的月份要跟大家手上的日曆一致。
// 每年 5 個十六進位字：最高位＝閏月是否大月，中間 12 位＝正月到臘月是否大月，最後一字＝閏幾月（0＝沒有）。
// 由 JPL DE423 的朔與中氣依 UTC+8 推得；1914、1916、1920 各有一個月以當年頒行的曆書（北京地方時）為準。
const FIRST = 1899, LAST = 2100, FIRST_DAY = dayNum('1899-02-10');
const YEARS =
  '0ab5004bd804ae00a570054d50d2600d95016554056a009ad0055d204ae00a5b60a4d00d2501d2550b5400d6a00ada2095b0' +
  '14977049700a4b00b4b506a5006d401ab5402b6009570052f204970065660d4a00ea5016a9505ad002b60186e3092e01c8d7' +
  '0c9500d4a01d8a60b550056a01a5b4025d0092d00d2b20a9500b55706ca00b5501535504da00a5b014573052b00a9a80e950' +
  '06aa00aea60ab5004b600aae40a570052600f2630d95005b57056a0096d004dd504ad00a4d00d4d40d2500d5580b5400b6a0' +
  '195a6095b0049b00a9740a4b00b27a06a5006d400af460ab600957004af504970064b0074a30ea5006b5805ac00ab60096d5' +
  '092e00c9600d9540d4a00da5007552056a00abb7025d0092d00cab50a9500b4a00baa40ad50055d904ba00a5b015176052b0' +
  '0a9300795406aa00ad5005b5204b600a6e60a4e00d2600ea650d53005aa0076a3096d004afb04ad00a4d01d0b60d2500d520' +
  '0dd450b5a0056d0055b2049b00a5770a4b00aa501b25506d200ada014b6309370049f804970064b0168a60ea5006b201a6c4' +
  '0aae0092e00d2e30c9600d5570d4a00da5005d55056a00a6d0055d4052d00a9b80a9500b4a00b6a60ad50055a00aba40a5b0' +
  '052b00b273069300733706aa00ad5014b5504b600a570054e40d1600e9680d5200daa016aa6056d004ae00a9d40a4d00d150' +
  '0f2520d520';

const STEMS = '甲乙丙丁戊己庚辛壬癸', BRANCHES = '子丑寅卯辰巳午未申酉戌亥', ANIMALS = '鼠牛虎兔龍蛇馬羊猴雞狗豬';
const DIGITS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
export const LUNAR_MONTHS = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '臘月'];
export const LUNAR_DAYS = Array.from({ length: 30 }, (_, i) =>
  i < 10 ? '初' + DIGITS[i] : i < 19 ? '十' + DIGITS[i - 10] : i === 19 ? '二十' : i < 29 ? '廿' + DIGITS[i - 20] : '三十');

const mod = (a, n) => ((a % n) + n) % n;
const ganzhiName = (i) => STEMS[mod(i, 10)] + BRANCHES[mod(i, 12)];
export const lunarMonthName = (month, leap = false) => (leap ? '閏' : '') + LUNAR_MONTHS[month - 1];
export const lunarDayName = (day) => LUNAR_DAYS[day - 1];

function unpack(year) {
  const at = (year - FIRST) * 5, bits = parseInt(YEARS.slice(at, at + 5), 16), leapMonth = bits & 15, months = [];
  for (let m = 1; m <= 12; m++) {
    months.push({ month: m, leap: false, days: bits & (1 << (16 - m)) ? 30 : 29 });
    if (m === leapMonth) months.push({ month: m, leap: true, days: bits & 0x10000 ? 30 : 29 });
  }
  return { leapMonth, months };
}

// 每年的月份與起始日先攤開，之後查一天只要往下數幾個月
const TABLE = [];
{
  let n = FIRST_DAY;
  for (let y = FIRST; y <= LAST; y++) {
    const { leapMonth, months } = unpack(y), first = n;
    for (const m of months) { m.first = n; n += m.days; }
    TABLE.push({ year: y, leapMonth, months, first, end: n });
  }
}
const yearInfo = (year) => TABLE[year - FIRST];

/** 西曆 'YYYY-MM-DD' → 農曆；超出 1899-02-10～2101-01-28 或不是日期回 null。monthDays＝這個月有幾天（29／30）。 */
export function toLunar(date) {
  const n = dayNum(date);
  if (!(n >= FIRST_DAY && n < TABLE[TABLE.length - 1].end)) return null;
  let i = Math.min(+date.slice(0, 4), LAST) - FIRST;
  while (TABLE[i].first > n) i--;
  const { year, months } = TABLE[i];
  const m = months.find((x) => n < x.first + x.days), day = n - m.first + 1;
  return {
    year, month: m.month, day, leap: m.leap, monthName: lunarMonthName(m.month, m.leap), dayName: LUNAR_DAYS[day - 1],
    ganzhi: ganzhiName(year - 4), zodiac: ANIMALS[mod(year - 4, 12)], monthDays: m.days
  };
}

/** 農曆 → 西曆 'YYYY-MM-DD'；沒有這一天（小月的三十、那年沒有的閏月、超出範圍）回 null。 */
export function fromLunar({ year, month, day, leap = false } = {}) {
  const m = yearInfo(year)?.months.find((x) => x.month === month && x.leap === !!leap);
  return m && Number.isInteger(day) && day >= 1 && day <= m.days ? dayStr(m.first + day - 1) : null;
}

/** 整個農曆年的樣子，給農曆日期選擇器用；範圍外回 null。 */
export function lunarYear(year) {
  const t = yearInfo(year);
  if (!t) return null;
  return {
    year, ganzhi: ganzhiName(year - 4), zodiac: ANIMALS[mod(year - 4, 12)], leapMonth: t.leapMonth, start: dayStr(t.first), end: dayStr(t.end - 1),
    months: t.months.map((m) => ({ month: m.month, leap: m.leap, name: lunarMonthName(m.month, m.leap), days: m.days, start: dayStr(m.first) }))
  };
}

/** '2026-12-24' → '冬月十六'；{ year: true } → '丙午年冬月十六'。範圍外回空字串。 */
export function lunarText(date, { year = false } = {}) {
  const l = toLunar(date);
  return l ? (year ? l.ganzhi + '年' : '') + l.monthName + l.dayName : '';
}

// ── 節氣 ────────────────────────────────────────────────
// 太陽視黃經：VSOP87D 地球級數截到 5e-8 弧度，加章動、光行差與歲差率修正；和 JPL DE423 相比 1900–2100 誤差在 4 秒內。
// 每三個數一項：振幅（1e-8 弧度）、相位、頻率（每千年）。
const EARTH_L = [
  [
    175347045.7,0,0, 3341656.5,4.66926,6283.0758, 34894.3,4.6261,12566.1517, 3497.1,2.74412,5753.3849, 3417.6,2.82887,3.5231, 3135.9,3.62767,77713.7715,
    2676.2,4.41808,7860.4194, 2342.7,6.13516,3930.2097, 1324.3,0.74246,11506.7698, 1273.2,2.0371,529.691, 1199.2,1.10963,1577.3435,
    990.3,5.23268,5884.9268, 901.9,2.04505,26.2983, 857.2,3.50849,398.149, 779.8,1.17883,5223.6939, 753.1,2.53339,5507.5532, 505.3,4.58293,18849.2275,
    492.4,4.20507,775.5226, 356.7,2.91954,0.0673, 317.1,5.84902,11790.6291, 284.1,1.89869,796.298, 271,0.31489,10977.0788, 242.8,0.34481,5486.7778,
    206.2,4.80647,2544.3144, 205.4,1.86948,5573.1428, 202.3,2.45768,6069.7768, 155.5,0.83306,213.2991, 132.2,3.41118,2942.4634, 126.2,1.08303,20.7754,
    115.1,0.64545,0.9803, 102.9,0.636,4694.003, 101.9,0.97569,15720.8388, 101.7,4.2668,7.1135, 99.2,6.20993,2146.1654, 97.6,0.68101,155.4204,
    85.8,5.98323,161000.6857, 85.1,1.29871,6275.9623, 84.7,3.6708,71430.6956, 79.6,1.80791,17260.1547, 78.8,3.03698,12036.4607, 74.7,1.75509,5088.6288,
    73.9,3.50319,3154.6871, 73.5,4.67927,801.8209, 69.6,0.83298,9437.7629, 62.4,3.97764,8827.3903, 61.1,1.8184,7084.8968, 57,2.7843,6286.599,
    56.1,4.38695,14143.4952, 55.6,3.47006,6279.5527, 52,0.18915,12139.5535, 51.6,1.33283,1748.0164, 51.1,0.28307,5856.4777, 49,0.48735,1194.447,
    41,5.36817,8429.2413, 40.9,2.39851,19651.0485, 39.2,6.16833,10447.3878, 36.8,6.04134,10213.2855, 36.6,2.56955,1059.3819, 36,1.70876,2352.8662,
    35.6,1.77597,6812.7668, 33.3,0.59309,17789.8456, 30.4,0.44294,83996.8473, 30,2.73975,1349.8674, 25.4,3.16471,4690.4798, 24.7,0.21485,3.5904,
    23.7,0.48474,8031.0923, 23.6,2.06528,3340.6124, 22.8,5.22198,4705.7323, 21.9,5.55594,553.5694, 21.4,1.42564,16730.4637, 21.1,4.14825,951.7184,
    20.3,0.37134,283.8593, 19.9,5.22208,12168.0027, 19.9,5.7747,6309.3742, 19.1,3.8222,23581.2582, 18.9,5.38627,149854.4001, 17.9,2.21491,13367.9726,
    17.5,4.56053,135.0651, 16.2,5.98838,11769.8537, 15.1,4.19567,6256.7775, 14.4,4.19315,242.7286, 14.3,3.72355,38.0277, 14,4.40138,6681.2249,
    13.6,1.88934,7632.9433, 12.5,1.13052,5.5229, 12.1,2.6223,955.5997, 12,1.00351,632.7837, 11.3,0.17739,4164.312, 10.8,0.32735,103.0928,
    10.5,0.93872,11926.2544, 10.5,5.3591,1592.596, 10.3,6.19983,6438.4962, 10,6.02915,5746.2713, 9.8,0.99947,11371.7047, 9.8,5.24414,27511.4679,
    9.4,2.62414,5760.4984, 9.2,0.48344,522.5774, 9.2,4.57139,4292.3308, 9,5.33686,6386.1686, 8.6,4.16538,7058.5985, 8.4,3.29947,7234.7943,
    8.4,4.53903,25132.3034, 8.1,6.11228,4732.0306, 8.1,6.27053,426.5982, 8,5.82145,28.4492, 7.9,0.9959,5643.1786, 7.8,2.95729,23013.5395,
    7.7,3.12142,7238.6756, 7.6,3.97383,11499.6562, 7.3,4.38582,316.3919, 7.3,0.60653,11513.8833, 7.2,3.99832,74.7816, 7.1,0.32258,263.0839,
    6.8,5.91133,90955.5517, 6.6,3.66475,17298.1823, 6.5,5.79073,18073.7049, 6.3,4.71725,6836.6453, 6.2,1.45823,233141.3144, 6.1,1.07495,19804.8273,
    6,3.32051,6283.0085, 6,2.87641,6283.1432, 5.5,2.45153,12352.8526, 5.4,5.39199,419.4846, 5.3,0.38218,31441.6776, 5.2,4.06504,6208.2943,
    5.1,2.36063,10973.5557
  ],
  [
    628331966747.5,0,0, 206058.9,2.67823,6283.0758, 4303.4,2.63513,12566.1517, 425.3,1.59047,3.5231, 119.3,5.79557,26.2983, 109,2.96618,1577.3435,
    93.5,2.59213,18849.2275, 72.1,1.13846,529.691, 67.8,1.87472,398.149, 67.3,4.40918,5507.5532, 59,2.88797,5223.6939, 56,2.17472,155.4204
  ],
  [
    52918.9,0,0, 8719.8,1.0721,6283.0758
  ]
];
const EARTH_R = [100013989, 0, 0, 1670700, 3.09846, 6283.0758, 13956, 3.05525, 12566.1517, 3084, 5.19847, 77713.7715];
// 章動主要項：平近點角 l、l'、F、D、Ω 的倍數與係數（角秒）
const NUTATION = [
  [0, 0, 0, 0, 1, -17.2064], [0, 0, 2, -2, 2, -1.3171], [0, 0, 2, 0, 2, -0.2276], [0, 0, 0, 0, 2, 0.2075], [0, 1, 0, 0, 0, 0.1476], [1, 0, 0, 0, 0, 0.0711],
  [0, 1, 2, -2, 2, -0.0517], [0, 0, 2, 0, 1, -0.0387], [1, 0, 2, 0, 2, -0.0301], [0, -1, 2, -2, 2, 0.0216], [-1, 0, 0, 2, 0, 0.0157], [0, 0, 2, -2, 1, 0.0128]
];
const DEG = Math.PI / 180, ARCSEC = DEG / 3600, TROPICAL = 365.2422, J2000 = 2451545;

function series(terms, t) {
  let sum = 0;
  for (let i = 0; i < terms.length; i += 3) sum += terms[i] * Math.cos(terms[i + 1] + terms[i + 2] * t);
  return sum * 1e-8;
}

function sunLongitude(jde) {
  const T = (jde - J2000) / 36525, t = T / 10;
  const mean = series(EARTH_L[0], t) + t * (series(EARTH_L[1], t) + t * series(EARTH_L[2], t)) + Math.PI;
  const args = [134.963403 + 477198.867561 * T, 357.529109 + 35999.050291 * T, 93.272091 + 483202.017458 * T, 297.850195 + 445267.111447 * T, 125.044555 - 1934.136262 * T];
  let psi = 0;
  for (const c of NUTATION) psi += c[5] * Math.sin(DEG * (c[0] * args[0] + c[1] * args[1] + c[2] * args[2] + c[3] * args[3] + c[4] * args[4]));
  return mean + (psi - 0.0903 - 0.29965 * T - 20.4898 / series(EARTH_R, t)) * ARCSEC;
}

// 地球時減世界時（秒）。2025 年以前是實測；之後自轉快慢無法預知，取近年走勢外推，2100 年的不確定度約一分鐘。
const DELTA_T = [
  1900, -2.8, 1905, 3.9, 1910, 10.5, 1915, 17.2, 1920, 21.2, 1925, 23.6, 1930, 24, 1935, 23.9, 1940, 24.3, 1945, 26.8, 1950, 29.1, 1955, 31.1, 1960, 33.2, 1965, 35.7,
  1970, 40.2, 1975, 45.5, 1980, 50.5, 1985, 54.3, 1990, 56.9, 1995, 60.8, 2000, 63.8, 2005, 64.7, 2010, 66.1, 2015, 67.6, 2020, 69.4, 2025, 69.1, 2050, 77, 2101, 105
];
function deltaT(jd) {
  const y = 2000 + (jd - J2000) / 365.25;
  let i = 0;
  while (i < DELTA_T.length - 4 && DELTA_T[i + 2] <= y) i += 2;
  return DELTA_T[i + 1] + ((y - DELTA_T[i]) * (DELTA_T[i + 3] - DELTA_T[i + 1])) / (DELTA_T[i + 2] - DELTA_T[i]);
}

export const SOLAR_TERMS = ['小寒', '大寒', '立春', '雨水', '驚蟄', '春分', '清明', '穀雨', '立夏', '小滿', '芒種', '夏至', '小暑', '大暑', '立秋', '處暑', '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪', '冬至'];

// 第 i 個節氣的時刻，換成 UTC+8 的「1970 起第幾天（含小數）」
function termMoment(year, i) {
  const target = (285 + i * 15) * DEG;
  let jde = toDay(year, 1, 5) + 2440588 + i * 15.2184;
  for (let k = 0; k < 8; k++) {
    const gap = target - sunLongitude(jde), step = Math.atan2(Math.sin(gap), Math.cos(gap)) / (2 * Math.PI) * TROPICAL;
    jde += step;
    if (Math.abs(step) < 1e-6) break;
  }
  return jde - 2440587.5 - deltaT(jde) / 86400 + 8 / 24;
}

function termEntry(year, i) {
  const at = termMoment(year, i), day = Math.floor(at);
  // 四捨五入到分鐘時不能跨到隔天：日期以真正的時刻為準
  const min = Math.min(1439, Math.round((at - day) * 1440)), date = dayStr(day), time = fromMin(min);
  return { name: SOLAR_TERMS[i], date, time, at: `${date}T${time}:00+08:00` };
}

const termCache = new Map();
function termsOf(year) {
  if (!Number.isInteger(year) || year < 1900 || year > LAST) return [];
  let list = termCache.get(year);
  if (!list) termCache.set(year, (list = SOLAR_TERMS.map((_, i) => termEntry(year, i))));
  return list;
}

/** 某西曆年的 24 節氣，照日期排：[{ name, date, time, at }]，時刻是台北時間、到分鐘。1900–2100 以外回空陣列。 */
export const solarTerms = (year) => termsOf(year).map((t) => ({ ...t }));

/** 這天是哪個節氣；不是節氣回 null。 */
export function solarTerm(date) {
  const n = dayNum(date);
  if (Number.isNaN(n)) return null;
  // 每個月固定兩個節氣，落在 3～9 日與 18～24 日，其他日子不用算
  const { y, m, d } = fromDay(n);
  if (d < 3 || (d > 9 && d < 18) || d > 24) return null;
  const t = termsOf(y)[(m - 1) * 2 + (d < 15 ? 0 : 1)];
  return t?.date === dayStr(n) ? t.name : null;
}

// ── 干支曆（黃曆用）────────────────────────────────────────
const JIAZI_DAY = dayNum('2000-01-07');
/** 年柱、月柱、日柱：年以立春、月以節為界（和農曆年月不同，黃曆與八字用這套）。1901–2100。 */
export function pillars(date) {
  const n = dayNum(date);
  if (Number.isNaN(n)) return null;
  const { y, m } = fromDay(n), terms = termsOf(y), day = dayStr(n);
  if (!terms.length) return null;
  const passed = day >= terms[(m - 1) * 2].date, year = y - (day < terms[2].date ? 1 : 0);
  return { year: ganzhiName(year - 4), month: ganzhiName((y - 1900) * 12 + m + (passed ? 12 : 11)), day: ganzhiName(n - JIAZI_DAY) };
}

// ── 節日 ────────────────────────────────────────────────
const nthWeekday = (y, m, w, nth) => {
  const first = toDay(y, m, 1);
  return first + mod(w - weekdayOf(first), 7) + (nth - 1) * 7;
};
const easter = (y) => {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30;
  const i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 19 * l) / 433), month = Math.floor((h + l - 7 * m + 90) / 25);
  return toDay(y, month, (h + l - 7 * m + 33 * month + 19) % 32);
};

// 日期寫法：on [月, 日]、lunar [農曆月, 日]（日用負數從月底倒數）、term 節氣名、nth [月, 星期, 第幾個]、calc 函式。
// 排前面的先顯示；quiet 的只給「某某節是哪天」查，不出現在日曆格子上。
export const FESTIVALS = [
  { name: '春節', lunar: [1, 1], aliases: ['過年', '農曆新年', '農曆年', '農曆過年', '舊曆年', '大年初一', '年初一', '正月初一', 'Chinese New Year', 'Lunar New Year', 'Spring Festival'] },
  { name: '除夕', lunar: [12, -1], aliases: ['除夕夜', '大年夜', "Chinese New Year's Eve", "Lunar New Year's Eve"] },
  { name: '小年夜', lunar: [12, -2], aliases: [] },
  { name: '元宵節', lunar: [1, 15], aliases: ['元宵', '小過年', '上元節', 'Lantern Festival'] },
  { name: '清明節', term: '清明', aliases: ['清明', '掃墓節', '民族掃墓節', 'Qingming', 'Tomb Sweeping Day'] },
  { name: '端午節', lunar: [5, 5], aliases: ['端午', '端陽節', '肉粽節', 'Dragon Boat Festival'] },
  { name: '七夕', lunar: [7, 7], aliases: ['七夕節', '七夕情人節', '中國情人節', '農曆情人節'] },
  { name: '中元節', lunar: [7, 15], aliases: ['中元', '中元普渡', '普渡', 'Ghost Festival'] },
  { name: '中秋節', lunar: [8, 15], aliases: ['中秋', 'Mid-Autumn Festival', 'Moon Festival'] },
  { name: '重陽節', lunar: [9, 9], aliases: ['重陽', '敬老節'] },
  { name: '冬至', term: '冬至', aliases: ['冬至節', '冬節', 'Winter Solstice'] },
  { name: '元旦', on: [1, 1], aliases: ['開國紀念日', '國曆新年', '新曆年', "New Year's Day"] },
  { name: '情人節', on: [2, 14], aliases: ['西洋情人節', "Valentine's Day", 'Valentine'] },
  { name: '和平紀念日', on: [2, 28], aliases: ['228', '二二八', '228 和平紀念日', '二二八和平紀念日', '228 紀念日', '二二八紀念日'] },
  { name: '兒童節', on: [4, 4], aliases: ['婦幼節', "Children's Day"] },
  { name: '勞動節', on: [5, 1], aliases: ['五一', '五一勞動節', 'Labor Day', 'Labour Day', 'May Day'] },
  { name: '母親節', nth: [5, 7, 2], aliases: ['媽媽節', "Mother's Day"] },
  { name: '父親節', on: [8, 8], aliases: ['爸爸節', '八八節', '88 節', "Father's Day"] },
  { name: '教師節', on: [9, 28], aliases: ['老師節', '孔子誕辰', '孔子誕辰紀念日', "Teachers' Day"] },
  { name: '國慶日', on: [10, 10], aliases: ['國慶', '國慶節', '雙十節', '雙十', '雙十國慶', 'National Day', 'Double Tenth'] },
  { name: '光復節', on: [10, 25], aliases: ['臺灣光復節'] },
  { name: '萬聖節', on: [10, 31], aliases: ['萬聖夜', '萬聖節前夕', 'Halloween'] },
  { name: '聖誕節', on: [12, 25], aliases: ['聖誕', '耶誕節', '耶誕', 'Christmas', 'Christmas Day', 'Xmas'] },
  { name: '平安夜', on: [12, 24], aliases: ['聖誕夜', '耶誕夜', 'Christmas Eve'] },
  { name: '跨年夜', on: [12, 31], aliases: ['跨年', "New Year's Eve"] },
  { name: '白色情人節', on: [3, 14], aliases: ['White Day'] },
  { name: '婦女節', on: [3, 8], aliases: ['國際婦女節', '三八婦女節', "Women's Day", "International Women's Day"] },
  { name: '植樹節', on: [3, 12], aliases: [] },
  { name: '愚人節', on: [4, 1], aliases: ["April Fools' Day", 'April Fools'] },
  { name: '軍人節', on: [9, 3], aliases: [] },
  { name: '天公生', lunar: [1, 9], aliases: ['天公誕'] },
  { name: '頭牙', lunar: [2, 2], aliases: ['土地公生', '土地公生日'] },
  { name: '媽祖生', lunar: [3, 23], aliases: ['媽祖誕辰', '媽祖生日'] },
  { name: '佛誕日', lunar: [4, 8], aliases: ['浴佛節', '佛誕', '佛誕節'] },
  { name: '臘八', lunar: [12, 8], aliases: ['臘八節'] },
  { name: '尾牙', lunar: [12, 16], aliases: [] },
  { name: '祖父母節', nth: [8, 7, 4], quiet: true, aliases: [] },
  { name: '感恩節', nth: [11, 4, 4], quiet: true, aliases: ['Thanksgiving', 'Thanksgiving Day'] },
  { name: '復活節', calc: easter, quiet: true, aliases: ['Easter'] },
  { name: '地球日', on: [4, 22], quiet: true, aliases: ['世界地球日', 'Earth Day'] },
  { name: '行憲紀念日', on: [12, 25], quiet: true, aliases: [] }
];

const dateRule = (f, y) => {
  if (f.on) return [toDay(y, f.on[0], f.on[1])];
  if (f.nth) return [nthWeekday(y, f.nth[0], f.nth[1], f.nth[2])];
  if (f.term) return termsOf(y).filter((t) => t.name === f.term).map((t) => dayNum(t.date));
  if (f.calc) return [f.calc(y)];
  // 農曆臘月的節日可能落在隔年一月，所以前一個農曆年也要看；同一個西曆年也可能遇到兩次
  return [y - 1, y].map((ly) => {
    const m = yearInfo(ly)?.months.find((x) => x.month === f.lunar[0] && !x.leap);
    return m ? m.first + (f.lunar[1] > 0 ? f.lunar[1] - 1 : m.days + f.lunar[1]) : NaN;
  }).filter((n) => fromDay(n).y === y);
};

const dayCache = new Map();
function festivalDays(year) {
  let map = dayCache.get(year);
  if (!map) {
    map = new Map();
    for (const f of FESTIVALS) if (!f.quiet) for (const n of dateRule(f, year)) map.set(n, [...(map.get(n) ?? []), f.name]);
    dayCache.set(year, map);
  }
  return map;
}

/** 這天的節日名稱（台灣說法），重要的排前面；沒有回空陣列。農曆與節氣型節日限 1900–2100。 */
export function festivals(date) {
  const n = dayNum(date);
  return Number.isNaN(n) ? [] : [...(festivalDays(fromDay(n).y).get(n) ?? [])];
}

// 台／臺、簡體、大小寫與空白都不該讓人查不到節日
const VARIANTS = { 台: '臺', 节: '節', 阳: '陽', 国: '國', 庆: '慶', 圣: '聖', 万: '萬', 劳: '勞', 动: '動', 儿: '兒', 妇: '婦', 师: '師', 军: '軍', 树: '樹', 亲: '親', 腊: '臘', 诞: '誕', 农: '農', 历: '曆', 过: '過', 妈: '媽', 复: '復', 纪: '紀', 湾: '灣', 头: '頭', 旧: '舊', 开: '開', 扫: '掃' };
const plain = (s) => String(s ?? '').toLowerCase().replace(/[\s'’·・]/g, '').replace(/[㐀-鿿]/g, (c) => VARIANTS[c] ?? c);
const byName = new Map();
for (const f of FESTIVALS) for (const n of [f.name, ...f.aliases]) byName.set(plain(n), f);

/** 名稱或別名（中秋、中秋節、耶誕、228、Christmas…）→ 正式名稱；不認得回 null。 */
export const festivalName = (name) => byName.get(plain(name))?.name ?? null;

/** 某西曆年裡這個節日的日期；不認得、那年沒有（例如臘八可能落在隔年）回 null。 */
export function festivalDate(name, year) {
  const f = byName.get(plain(name));
  if (!f || !Number.isInteger(year)) return null;
  const n = dateRule(f, year)[0];
  return n === undefined || Number.isNaN(n) ? null : dayStr(n);
}

/** 從 from（含當天）往後，下一次這個節日的日期；找不到回 null。 */
export function nextFestival(name, from) {
  const f = byName.get(plain(name)), start = dayNum(from);
  if (!f || Number.isNaN(start)) return null;
  const y = fromDay(start).y;
  for (let i = 0; i <= 2; i++) for (const n of dateRule(f, y + i)) if (n >= start) return dayStr(n);
  return null;
}
