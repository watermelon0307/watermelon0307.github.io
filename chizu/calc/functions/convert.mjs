// CONVERT：先認 Excel 的單位代號（大小寫有分別），認不得再用中文和日常單位的對照表。
import { define } from './registry.mjs';
import { findUnits, convert } from '../units.mjs';
import { tidy } from '../values.mjs';
import { fail } from './shared.mjs';

const INCH = 0.0254, FOOT = 0.3048, MILE = 1609.344, SEA_MILE = 1852, YEAR = 31557600, LIGHT_YEAR = 9460730472580800, PICA = INCH / 72, ANGSTROM = 1e-10, POUND = 453.59237, PINT = 4.73176473e-4;
/** 種類 → { 代號: 換成基本單位的倍數 }；名字後面有 * 的可以加 k、c、m 這類公制前綴。 */
const TABLE = {
  mass: { 'g*': 1, sg: 14593.902937206, lbm: POUND, 'u*': 1.66053906660e-24, ozm: POUND / 16, grain: POUND / 7000, 'cwt|shweight': POUND * 100, 'uk_cwt|lcwt|hweight': POUND * 112, stone: POUND * 14, ton: POUND * 2000, 'uk_ton|LTON|brton': POUND * 2240 },
  length: { 'm*': 1, mi: MILE, Nmi: SEA_MILE, in: INCH, ft: FOOT, yd: FOOT * 3, 'ang*': ANGSTROM, ell: 1.143, 'ly*': LIGHT_YEAR, 'parsec|pc*': 30856775814913673, 'Picapt|Pica': PICA, pica: INCH / 6, survey_mi: 6336000 / 3937 },
  time: { yr: YEAR, 'day|d': 86400, hr: 3600, 'mn|min': 60, 'sec|s*': 1 },
  pressure: { 'Pa|p*': 1, 'atm|at*': 101325, 'mmHg*': 133.322, psi: 6894.757293168361, Torr: 101325 / 760 },
  force: { 'N*': 1, 'dyn|dy*': 1e-5, lbf: 4.4482216152605, 'pond*': 9.80665e-3 },
  energy: { 'J*': 1, 'e*': 1e-7, 'c*': 4.184, 'cal*': 4.1868, 'eV|ev*': 1.602176634e-19, 'HPh|hh': 2684519.537696172, 'Wh|wh*': 3600, flb: 1.3558179483314, 'BTU|btu': 1055.05585262 },
  power: { 'HP|h': 745.69987158227, PS: 735.49875, 'W|w*': 1 },
  magnetism: { 'T*': 1, 'ga*': 1e-4 },
  volume: {
    tsp: PINT / 96, tspm: 5e-6, tbs: PINT / 32, oz: PINT / 16, cup: PINT / 2, 'pt|us_pt': PINT, uk_pt: 5.6826125e-4, qt: PINT * 2, uk_qt: 1.1365225e-3, gal: PINT * 8, uk_gal: 4.54609e-3, 'l|L|lt*': 1e-3, 'ang3|ang^3': ANGSTROM ** 3, barrel: PINT * 336, bushel: 0.03523907016688,
    'ft3|ft^3': FOOT ** 3, 'in3|in^3': INCH ** 3, 'ly3|ly^3': LIGHT_YEAR ** 3, 'm3|m^3': 1, 'mi3|mi^3': MILE ** 3, 'yd3|yd^3': (FOOT * 3) ** 3, 'Nmi3|Nmi^3': SEA_MILE ** 3, 'Picapt3|Picapt^3|Pica3|Pica^3': PICA ** 3, 'GRT|regton': 100 * FOOT ** 3, MTON: 40 * FOOT ** 3
  },
  area: { uk_acre: 4046.8564224, us_acre: 4046.872609874252, 'ang2|ang^2': ANGSTROM ** 2, 'ar*': 100, 'ft2|ft^2': FOOT ** 2, ha: 1e4, 'in2|in^2': INCH ** 2, 'ly2|ly^2': LIGHT_YEAR ** 2, 'm2|m^2': 1, Morgen: 2500, 'mi2|mi^2': MILE ** 2, 'Nmi2|Nmi^2': SEA_MILE ** 2, 'Picapt2|Picapt^2|Pica2|Pica^2': PICA ** 2, 'yd2|yd^2': (FOOT * 3) ** 2 },
  information: { 'bit*': 1, 'byte*': 8 },
  speed: { admkn: 0.514773333333333, kn: SEA_MILE / 3600, 'm/h|m/hr*': 1 / 3600, 'm/s|m/sec*': 1, mph: MILE / 3600 },
  temperature: { 'C|cel': 1, 'F|fah': 1, 'K|kel': 1, Rank: 1, Reau: 1 } // 倍數用不到，換算看 CELSIUS
};
const PREFIX = { Y: 24, Z: 21, E: 18, P: 15, T: 12, G: 9, M: 6, k: 3, h: 2, da: 1, e: 1, d: -1, c: -2, m: -3, u: -6, n: -9, p: -12, f: -15, a: -18, z: -21, y: -24 };
const BINARY = { ki: 1, Mi: 2, Gi: 3, Ti: 4, Pi: 5, Ei: 6, Zi: 7, Yi: 8 };
/** 溫度不是乘一個倍數就好：[換成攝氏, 從攝氏換回來]。 */
const CELSIUS = {
  C: [(x) => x, (c) => c], F: [(x) => (x - 32) / 1.8, (c) => c * 1.8 + 32], K: [(x) => x - 273.15, (c) => c + 273.15],
  Rank: [(x) => x / 1.8 - 273.15, (c) => (c + 273.15) * 1.8], Reau: [(x) => x * 1.25, (c) => c * 0.8]
};
const HEAT = { cel: 'C', fah: 'F', kel: 'K' };

const CODES = new Map();
for (const [kind, list] of Object.entries(TABLE)) for (const [names, factor] of Object.entries(list)) for (const name of names.replace('*', '').split('|')) CODES.set(name, { kind, factor, metric: names.endsWith('*') });

/** 代號 → { kind, factor }；沒有這個代號回 null。km² 這種帶次方的，前綴也要跟著平方。 */
function lookUp(code) {
  const exact = CODES.get(code);
  if (exact) return exact;
  for (const size of [2, 1]) {
    const head = code.slice(0, size), unit = CODES.get(code.slice(size));
    if (!unit) continue;
    if (unit.kind === 'information' && Object.hasOwn(BINARY, head)) return { kind: unit.kind, factor: unit.factor * 1024 ** BINARY[head] };
    if (!Object.hasOwn(PREFIX, head)) continue;
    const power = /^m\^?([23])$/.exec(code.slice(size))?.[1];
    if (unit.metric || power) return { kind: unit.kind, factor: unit.factor * 10 ** (PREFIX[head] * (power || 1)) };
  }
  return null;
}
export const isExcelUnit = (code) => !!lookUp(code);

function change(x, from, to) {
  const a = lookUp(from), b = lookUp(to);
  if (a && b && a.kind === b.kind) return a.kind === 'temperature' ? tidy(CELSIUS[HEAT[to] || to][1](CELSIUS[HEAT[from] || from][0](x))) : a.factor === b.factor ? x : x * a.factor / b.factor;
  const left = findUnits(from), right = findUnits(to), pair = left.flatMap((p) => right.filter((q) => q.kind === p.kind).map((q) => [p, q]))[0];
  if (pair) return convert(x, pair[0].id, pair[1].id);
  if (!a && !left.length) fail('#N/A', `認不得單位「${from}」。`);
  if (!b && !right.length) fail('#N/A', `認不得單位「${to}」。`);
  return fail('#N/A', `「${from}」和「${to}」是不同種類的單位，不能互換。`);
}

define('數學', [
  ['CONVERT', '數字, 原本單位, 新單位', '換單位，可以寫 km、mi、kg，也可以寫 坪、台斤、公里', 'ROUND(CONVERT(30, "坪", "平方公尺"), 2)', '99.17', 'nss', change]
]);
