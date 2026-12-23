// 帶單位的數量，給算式筆記用：120 元 × 3 個 ＝ 360 元、120 公里 ÷ 2 小時 ＝ 60 公里/小時、1.2 kW × 8 小時 ＝ 9.6 度電。
import { CURRENCIES, findUnits, formatAmount } from './units.mjs';
import { tidy } from './values.mjs';

/** 算不下去的原因；message 直接給使用者看。 */
export class NoteError extends Error { constructor(message, at = null) { super(message); this.name = 'NoteError'; this.at = at; } }

/** units 是 [{ u: 單位, p: 次方 }]，公里/小時就是 公里¹ 小時⁻¹。pct 是百分比，split 是顯示成「1 小時 30 分」。 */
export class Amount {
  constructor(n, units = [], { pct = false, split = false } = {}) { this.n = tidy(n); this.units = units; this.pct = pct; this.split = split; }
  with(n, extra = {}) { return new Amount(n, this.units, { pct: this.pct, split: this.split, ...extra }); }
  get plain() { return !this.units.length; }
}

// ── 單位 ────────────────────────────────────────────────────
const TWD = { ...CURRENCIES[0], name: '元', prefix: '' }, UNIT = (id) => findUnits(id)[0], labels = new Map();
/** 使用者自己發明的單位：個、人、箱、碗飯。 */
export function labelUnit(name) { if (!labels.has(name)) labels.set(name, { id: `label:${name}`, kind: 'label', kindName: '數量', name, symbol: name }); return labels.get(name); }
/** 複合單位拆開來，60 km/h 乘以 2 小時才會變成公里。 */
const SPLIT = { kmh: ['km', 'h'], mps: ['m', 's'], mph: ['mi', 'h'], kn: ['nmi', 'h'], fps: ['ft', 's'], bps: ['bit', 's'], kbps: ['kbit', 's'], mbps: ['mbit', 's'], gbps: ['gbit', 's'], bs: ['byte', 's'], kbs: ['kb', 's'], mbs: ['mb', 's'], gbs: ['gb', 's'], kml: ['km', 'l'], mpg: ['mi', 'gal'] };
export const partsOfUnit = (u, p = 1) => (SPLIT[u.id] ? [{ u: UNIT(SPLIT[u.id][0]), p }, { u: UNIT(SPLIT[u.id][1]), p: -p }] : [{ u, p }]);
/** 錢的單位：「元」和 $ 都當成台幣，顯示時照使用者寫的樣子。 */
export function currencyUnit(unit, sign = '') { return unit.code === 'TWD' ? (sign ? { ...TWD, prefix: sign } : TWD) : unit; }

const SQUARE = { mm: 'mm2', cm: 'cm2', m: 'm2', km: 'km2', in: 'in2', ft: 'ft2', yd: 'yd2', mi: 'mi2', chi: 'cai' }, CUBE = { mm: 'mm3', cm: 'cm3', m: 'm3', in: 'in3', ft: 'ft3', chi: 'chi3' };
const LENGTHS = new Map([...Object.entries(SQUARE).map(([k, v]) => [v, [k, 2]]), ...Object.entries(CUBE).map(([k, v]) => [v, [k, 3]])]);
const factor = (a, b) => a.factor / b.factor;
const sameKind = (a, b) => a.kind === b.kind && (a.kind !== 'currency' || a.code === b.code) && (a.kind !== 'label' || a.id === b.id);
const AFFINE = new Set(['temperature', 'fuel']);

/** 乘除之後整理單位：可以相消的先消掉，長度乘長度變面積，沒有物理意義的就留主要的那個。 */
function tidyUnits(n, list) {
  const out = [];
  const lengths = list.filter(({ u }) => u.kind === 'length' || LENGTHS.has(u.id)).length > 1;
  for (let { u, p } of list) {
    if (lengths && LENGTHS.has(u.id)) { const [base, k] = LENGTHS.get(u.id); u = UNIT(base); p *= k; }
    const old = out.find((x) => sameKind(x.u, u) && (Math.sign(x.p) !== Math.sign(p) || u.kind === 'length'));
    if (old) { if (u !== old.u && u.factor) n *= factor(u, old.u) ** p; old.p += p; if (!old.p) out.splice(out.indexOf(old), 1); } else out.push({ u, p });
  }
  return [n, out.map(({ u, p }) => (u.kind === 'length' && p === 2 && SQUARE[u.id] ? { u: UNIT(SQUARE[u.id]), p: 1 } : u.kind === 'length' && p === 3 && CUBE[u.id] ? { u: UNIT(CUBE[u.id]), p: 1 } : { u, p }))];
}
/** 功率乘時間是用電量；錢乘上別的還是錢；其他情況留左邊的單位，「8 小時 × 5 天」才會是 40 小時。 */
function keepMain(n, list) {
  const up = list.filter((x) => x.p > 0), down = list.filter((x) => x.p < 0);
  if (up.length < 2) return [n, up.length ? list : down.filter((x) => x.u.kind !== 'label')];
  const power = up.find((x) => x.u.kind === 'power'), time = up.find((x) => x.u.kind === 'time');
  if (power && time) return [n * power.u.factor * time.u.factor / 3.6e6, [{ u: UNIT('kwh'), p: 1 }, ...down]];
  const main = up.find((x) => x.u.kind === 'currency') || up.find((x) => x.u.kind !== 'label') || up[0];
  return [n, [main, ...down]];
}
const settle = (n, list, opt) => { const [a, units] = tidyUnits(n, list), [b, main] = keepMain(a, units); return new Amount(b, main, opt); };

// ── 四則 ────────────────────────────────────────────────────
export const unitText = (units) => {
  const name = ({ u, p }) => u.name + (Math.abs(p) === 1 ? '' : Math.abs(p)), up = units.filter((x) => x.p > 0).map(name), down = units.filter((x) => x.p < 0).map(name);
  return up.join('·') + (down.length ? '/' + down.join('/') : '');
};
/** 換成另一組單位要乘多少；種類不同回 null。rates 是使用者自己寫的「1 箱 = 12 瓶」。 */
function ratio(from, to, rates) {
  if (from.length !== to.length) return bridge(from, to, rates);
  const rest = [...to];
  let k = 1;
  for (const { u, p } of from) {
    const i = rest.findIndex((x) => x.p === p && sameKind(x.u, u));
    if (i < 0) return bridge(from, to, rates);
    if (u.factor && rest[i].u !== u) k *= factor(u, rest[i].u) ** p;
    rest.splice(i, 1);
  }
  return k;
}
function bridge(from, to, rates) {
  if (from.length !== 1 || to.length !== 1 || from[0].p !== 1 || to[0].p !== 1 || !rates) return null;
  const seen = new Set(), walk = (u, k) => {
    if (sameKind(u, to[0].u)) return k * (u.factor && to[0].u.factor ? factor(u, to[0].u) : 1);
    if (seen.has(u.id)) return null;
    seen.add(u.id);
    for (const { a, b, rate } of rates) {
      const near = sameKind(u, a) ? [b, rate * (u.factor ? factor(u, a) : 1)] : sameKind(u, b) ? [a, (u.factor ? factor(u, b) : 1) / rate] : null, hit = near && walk(near[0], k * near[1]);
      if (hit !== null && hit !== undefined) return hit;
    }
    return null;
  };
  return walk(from[0].u, 1);
}
const isTemperature = (units) => units.length === 1 && AFFINE.has(units[0].u.kind);

/** 換單位；兩邊沒有關係就丟 NoteError。 */
export function convertAmount(a, units, rates, convert) {
  if (a.plain) return new Amount(a.n, units);
  if (isTemperature(a.units) && isTemperature(units) && sameKind(a.units[0].u, units[0].u)) return new Amount(convert(a.n, a.units[0].u, units[0].u), units);
  const k = ratio(a.units, units, rates);
  if (k === null) {
    const [x, y] = [a.units[0].u, units[0].u];
    if (x.kind === 'currency' && y.kind === 'currency') throw new NoteError(`還不知道匯率。先寫一行「1 ${x.code === 'TWD' ? y.name : x.name} = 多少 ${x.code === 'TWD' ? x.name : y.name}」。`);
    throw new NoteError(`${unitText(a.units)}沒辦法換成${unitText(units)}。`);
  }
  return new Amount(a.n * k, units);
}

const isTime = (a) => a.units.length === 1 && a.units[0].p === 1 && a.units[0].u.kind === 'time';
export function add(a, b, sign, rates) {
  if (b.pct && !a.pct) return a.with(a.n * (1 + sign * b.n)); // 1200 + 5% 是「加上它的 5%」
  if (a.pct !== b.pct && !b.plain) throw new NoteError('百分比和有單位的數字不能這樣加減。');
  if (b.plain) return a.with(a.n + sign * b.n);
  if (a.plain) return new Amount(a.n + sign * b.n, b.units, { split: b.split });
  const k = isTemperature(a.units) && sameKind(a.units[0].u, b.units[0].u) ? 1 : ratio(b.units, a.units, rates);
  if (k === null) {
    if ([...a.units, ...b.units].every((x) => x.u.kind === 'label')) return new Amount(a.n + sign * b.n);
    if (a.units[0].u.kind === 'currency' && b.units[0].u.kind === 'currency') return a.with(a.n + sign * convertAmount(b, a.units, rates).n);
    throw new NoteError(`${unitText(a.units)}和${unitText(b.units)}不能相${sign > 0 ? '加' : '減'}。`);
  }
  return a.with(a.n + sign * b.n * k, { split: a.split || b.split || (isTime(a) && a.units[0].u !== b.units[0].u) });
}
export function multiply(a, b) {
  if (a.pct && b.pct) return a.with(a.n * b.n);
  return settle(a.n * b.n, [...a.units, ...b.units], { split: a.split || b.split });
}
export function divide(a, b) {
  if (b.n === 0) throw new NoteError('除數是 0，算不出來。');
  if (a.pct && !b.pct && b.plain) return a.with(a.n / b.n);
  return settle(a.n / b.n, [...a.units, ...b.units.map(({ u, p }) => ({ u, p: -p }))], { split: a.split && b.plain });
}
export function power(a, b) {
  if (!b.plain) throw new NoteError('次方要是單純的數字。');
  const n = a.n ** b.n;
  if (!Number.isFinite(n)) throw new NoteError('算出來的數字太大，或沒有這種次方。');
  if (a.plain || !Number.isInteger(b.n) || b.n < 1) return new Amount(n);
  const [k, units] = tidyUnits(n, a.units.map(({ u, p }) => ({ u, p: p * b.n })));
  return new Amount(k, units);
}

// ── 顯示 ────────────────────────────────────────────────────
/** 最多 10 位有效數字、小數 6 位；錢最多到小數 2 位。 */
export function numberText(n, money = false) {
  const a = Math.abs(n), places = money ? 2 : Math.max(0, Math.min(6, 10 - Math.ceil(Math.log10(Math.max(1, a)))));
  if (a >= 1e15 || (a > 0 && a < 1e-6)) return formatAmount(n);
  const s = (Math.round(n * 10 ** places) / 10 ** places || 0).toFixed(places).replace(/\.?0+$/, places ? '' : '$&') || '0', [int, frac] = s.split('.');
  return int.replace(/\B(?=(\d{3})+$)/g, ',') + (frac ? '.' + frac : '');
}
function clockWords(seconds) {
  const total = Math.round(Math.abs(seconds)), d = Math.floor(total / 86400), h = Math.floor(total / 3600) % 24, m = Math.floor(total / 60) % 60, s = total % 60;
  const words = [[d, '天'], [h, '小時'], [m, '分'], [s, '秒']].filter(([n]) => n).map(([n, u]) => `${n} ${u}`);
  return (seconds < 0 ? '-' : '') + (words.join(' ') || '0 分');
}
export function amountText(a) {
  if (a.pct) return `${numberText(tidy(a.n * 100))}%`;
  if (a.plain) return numberText(a.n);
  if (a.split && isTime(a)) return clockWords(a.n * a.units[0].u.factor);
  const main = a.units[0].u, money = main.kind === 'currency';
  if (main.prefix && a.units.length === 1) return `${a.n < 0 ? '-' : ''}${main.prefix}${numberText(Math.abs(a.n), true)}`;
  const name = main.kind === 'temperature' ? main.symbol : unitText(a.units);
  return numberText(a.n, money) + (name[0] === '/' ? '' : ' ') + name;
}
