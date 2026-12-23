// 讀 Apple 健康的匯出檔（export.zip，解開常常超過 1 GB）。不整個放進記憶體：
// 先從檔尾讀壓縮檔的目錄，再一段一段解壓、一段一段算成每天的數字，原始紀錄不留。
import * as umd from '../../../vendor/fflate/fflate.umd.js';
import { atISO, diffDays, today } from '../../core/time.mjs';
const lib = umd.default || globalThis.fflate;

const U = (v, o, n) => (n === 8 ? Number(v.getBigUint64(o, true)) : n === 4 ? v.getUint32(o, true) : v.getUint16(o, true)), view = async (f, a, b) => new DataView(await f.slice(a, b).arrayBuffer()), BIG = 0xffffffff;
const broken = () => new Error('這個壓縮檔不完整，請從「健康」重新匯出一次');
// 只看目錄。檔案大時尺寸與位置會放在 ZIP64 的延伸欄位
export async function entries(file) {
  const tail = await view(file, Math.max(0, file.size - 65600), file.size); let i = tail.byteLength - 22; while (i >= 0 && U(tail, i, 4) !== 0x06054b50) i--; if (i < 0) throw broken();
  let count = U(tail, i + 10, 2), size = U(tail, i + 12, 4), at = U(tail, i + 16, 4);
  if (count === 0xffff || size === BIG || at === BIG) { if (i < 20 || U(tail, i - 20, 4) !== 0x07064b50) throw broken(); const a = U(tail, i - 12, 8), z = await view(file, a, a + 56); count = U(z, 32, 8); size = U(z, 40, 8); at = U(z, 48, 8); }
  const d = await view(file, at, at + size), dec = new TextDecoder(), out = [];
  for (let k = 0, p = 0; k < count && p + 46 <= d.byteLength && U(d, p, 4) === 0x02014b50; k++) {
    const n = U(d, p + 28, 2), x = U(d, p + 30, 2), o = { name: dec.decode(new Uint8Array(d.buffer, p + 46, n)), method: U(d, p + 10, 2), locked: !!(U(d, p + 8, 2) & 1), packed: U(d, p + 20, 4), full: U(d, p + 24, 4), at: U(d, p + 42, 4) };
    for (let e = p + 46 + n; e + 4 <= p + 46 + n + x; e += 4 + U(d, e + 2, 2)) if (U(d, e, 2) === 1) { let q = e + 4; for (const key of ['full', 'packed', 'at']) if (o[key] === BIG) { o[key] = U(d, q, 8); q += 8; } }
    out.push(o); p += 46 + n + x + U(d, p + 32, 2);
  }
  return out;
}
// 主檔名會跟著手機語言變（匯出.xml、export.xml），所以挑最大的那個 XML；_cda.xml 是給醫院系統的另一種格式
export const mainXML = (list) => list.filter((e) => /\.xml$/i.test(e.name) && !/cda\.xml$/i.test(e.name)).sort((a, b) => b.full - a.full)[0] || null;

const PIECE = 128 * 1024, rest = () => new Promise((r) => setTimeout(r));
export async function* textOf(file, entry, { onRead, signal } = {}) {
  let from = 0, size = file.size; if (entry) { const h = await view(file, entry.at, entry.at + 30); if (U(h, 0, 4) !== 0x04034b50) throw broken(); from = entry.at + 30 + U(h, 26, 2) + U(h, 28, 2); size = entry.packed; }
  const get = file.slice(from, from + size).stream().getReader(), dec = new TextDecoder(); let out = [], read = 0, clock = performance.now(); const inf = entry?.method === 8 ? new lib.Inflate((c) => out.push(c)) : null;
  try {
    for (;;) {
      const { done, value } = await get.read(); if (done) break;
      for (let i = 0; i < value.length; i += PIECE) {
        const c = value.subarray(i, i + PIECE); read += c.length; if (inf) { try { inf.push(c, read >= size); } catch { throw broken(); } } else out.push(c);
        for (const b of out) yield dec.decode(b, { stream: true }); out = [];
        if (performance.now() - clock > 40) { onRead?.(read, size); await rest(); clock = performance.now(); if (signal?.aborted) throw new DOMException('取消', 'AbortError'); }
      }
    }
    if (read < size) throw broken(); const end = dec.decode(); if (end) yield end; onRead?.(size, size);
  } finally { get.cancel().catch(() => {}); }
}

// ---------- 一筆一筆算 ----------
const SPORT = { Running: '跑步', Walking: '走路', Cycling: '騎車', Swimming: '游泳', Yoga: '瑜伽', TraditionalStrengthTraining: '重訓', FunctionalStrengthTraining: '重訓', HighIntensityIntervalTraining: '間歇訓練', Hiking: '爬山', Elliptical: '橢圓機', Rowing: '划船', Pilates: '皮拉提斯', Badminton: '羽球', Basketball: '籃球', Tennis: '網球', TableTennis: '桌球', CoreTraining: '核心訓練', JumpRope: '跳繩', StairClimbing: '爬樓梯', SocialDance: '跳舞', CardioDance: '跳舞' };
const get = (a, k) => { const i = a.indexOf(` ${k}="`); if (i < 0) return ''; const s = i + k.length + 3; return a.slice(s, a.indexOf('"', s)); };
const iso = (s) => `${s.slice(0, 10)}T${s.slice(11, 19)}${s.slice(20, 23)}:${s.slice(23, 25)}`, KG = { kg: 1, g: 0.001, lb: 0.45359237, st: 6.35029318 }, ML = { mL: 1, L: 1000, fl_oz_us: 29.5735, fl_oz_imp: 28.4131, cup_us: 236.588 };
export function tally() {
  const T = { steps: new Map(), rest: new Map(), beat: new Map(), weight: new Map(), temp: [], sys: new Map(), dia: new Map(), sleep: [], water: [], flow: new Map(), sport: [] }; let tail = '', n = 0;
  const TAKE = {
    // 手機和手錶會各記一份，先分開加，最後同一天取多的那一份，不會算兩次
    StepCount: (a) => { const d = get(a, 'startDate').slice(0, 10), src = get(a, 'sourceName'), v = +get(a, 'value'), m = T.steps.get(d) || T.steps.set(d, new Map()).get(d); if (v > 0) m.set(src, (m.get(src) || 0) + v); },
    BodyMass: (a) => { const s = get(a, 'startDate'), v = +get(a, 'value') * (KG[get(a, 'unit')] || 1), d = s.slice(0, 10); if (v && !(T.weight.get(d)?.at > iso(s))) T.weight.set(d, { at: iso(s), value: +v.toFixed(1) }); },
    BodyTemperature: (a) => { const v = +get(a, 'value'), c = get(a, 'unit') === 'degF' ? ((v - 32) * 5) / 9 : v; if (c > 30 && c < 45) T.temp.push({ at: iso(get(a, 'startDate')), value: +c.toFixed(1) }); },
    RestingHeartRate: (a) => { T.rest.set(get(a, 'startDate').slice(0, 10), Math.round(+get(a, 'value'))); },
    HeartRate: (a) => { const d = get(a, 'startDate').slice(0, 10), b = T.beat.get(d) || [0, 0]; b[0] += +get(a, 'value') || 0; b[1]++; T.beat.set(d, b); },
    BloodPressureSystolic: (a) => { T.sys.set(get(a, 'startDate'), Math.round(+get(a, 'value'))); }, BloodPressureDiastolic: (a) => { T.dia.set(get(a, 'startDate'), Math.round(+get(a, 'value'))); },
    DietaryWater: (a) => { const v = Math.round(+get(a, 'value') * (ML[get(a, 'unit')] || 1)); if (v >= 10) T.water.push({ at: iso(get(a, 'startDate')), value: v }); },
    SleepAnalysis: (a) => { const v = get(a, 'value'); T.sleep.push({ s: iso(get(a, 'startDate')), e: iso(get(a, 'endDate')), k: /InBed/.test(v) ? 'bed' : /Awake/.test(v) ? 'awake' : 'asleep', src: get(a, 'sourceName') }); },
    MenstrualFlow: (a) => { const v = get(a, 'value'); if (!/None$/.test(v)) T.flow.set(get(a, 'startDate').slice(0, 10), /Light$/.test(v) ? 'light' : /Heavy$/.test(v) ? 'heavy' : /Medium$/.test(v) ? 'medium' : null); }
  };
  const take = (tag, a) => { n++; if (tag === 'Workout') { const u = get(a, 'durationUnit'), m = Math.round(+get(a, 'duration') * (u === 's' ? 1 / 60 : u === 'hr' ? 60 : 1)); if (m >= 1) T.sport.push({ at: iso(get(a, 'startDate')), value: Math.min(1440, m), note: SPORT[get(a, 'workoutActivityType').replace('HKWorkoutActivityType', '')] || '' }); return; } TAKE[get(a, 'type').replace(/^HK\w+?TypeIdentifier/, '')]?.(a); };
  const RE = /<(Record|Workout)(\s[^>]*)>/g;
  return {
    feed(text) { const s = tail + text; let end = 0, m; RE.lastIndex = 0; while ((m = RE.exec(s))) { end = RE.lastIndex; take(m[1], m[2]); } const lt = s.lastIndexOf('<'); tail = lt >= end && s.indexOf('>', lt) < 0 ? s.slice(lt) : ''; },
    get count() { return n; }, finish: () => groups(T)
  };
}

// ---------- 整理成要存的紀錄 ----------
const day = (s) => s.slice(0, 10), ms = Date.parse, MIN = 60000;
const union = (l) => { let sum = 0, end = -Infinity; for (const x of l) { const a = Math.max(ms(x.s), end), b = ms(x.e); if (b > a) { sum += b - a; end = b; } } return sum; };
// 睡眠是很多小段：同一個來源、間隔 3 小時以內算同一覺；同一天醒來的留最長的當晚上，其他是午睡
export function nightsOf(list) {
  const bySrc = new Map(); for (const x of list) if (ms(x.e) > ms(x.s)) bySrc.set(x.src, [...(bySrc.get(x.src) || []), x]); const all = [];
  for (const l of bySrc.values()) { l.sort((a, b) => ms(a.s) - ms(b.s)); let cur = []; const flush = () => { if (!cur.length) return; const real = cur.filter((x) => x.k === 'asleep'), bed = cur.filter((x) => x.k === 'bed'), use = real.length ? real : bed; if (use.length) { const s = use[0].s, e = use.reduce((m, x) => (ms(x.e) > ms(m) ? x.e : m), use[0].e), total = Math.round((ms(e) - ms(s)) / MIN), awake = real.length ? Math.max(0, total - Math.round(union(real) / MIN)) : 0; all.push({ start: s, end: e, staged: real.length > 0, awake, value: total - awake, wakes: cur.filter((x) => x.k === 'awake' && ms(x.e) - ms(x.s) >= 3 * MIN && ms(x.s) > ms(s) && ms(x.e) < ms(e)).length, bed: bed[0] && ms(bed[0].s) < ms(s) ? bed[0].s : null, up: bed.length && ms(bed.at(-1).e) > ms(e) ? bed.at(-1).e : null }); } cur = []; }; let end = -Infinity; for (const x of l) { if (ms(x.s) - end > 180 * MIN) flush(); cur.push(x); end = Math.max(end, ms(x.e)); } flush(); }
  const byDay = new Map(); for (const x of all) if (x.value >= 10 && x.value <= 1200) byDay.set(day(x.end), [...(byDay.get(day(x.end)) || []), x]); const nights = [], naps = [];
  for (const [date, l] of byDay) { l.sort((a, b) => b.staged - a.staged || b.value - a.value); const main = l[0], { staged, ...keep } = main; if (main.value < 180 && +main.start.slice(11, 13) >= 10 && +main.start.slice(11, 13) < 20) { naps.push({ date, start: main.start, end: main.end, value: main.value }); continue; } nights.push({ date, ...keep }); for (const x of l.slice(1)) if (x.staged && (ms(x.start) >= ms(main.end) || ms(x.end) <= ms(main.start)) && !naps.some((p) => p.date === date && ms(p.start) < ms(x.end) && ms(x.start) < ms(p.end))) naps.push({ date, start: x.start, end: x.end, value: x.value }); }
  return { nights, naps };
}
export function periodsOf(days, now = today()) { const l = [...days].sort(), out = []; for (const d of l) { const p = out.at(-1); if (p && diffDays(p.end, d) <= 2) p.end = d; else out.push({ date: d, end: d }); } const last = out.at(-1); if (last && diffDays(last.end, now) <= 1) last.end = null; return out; }
function groups(T) {
  const G = (id, label, icon, unit, list) => ({ id, label, icon, unit, list: list.sort((a, b) => (a.date < b.date ? -1 : 1)) }), M = (type, l) => l.map((x) => ({ type, date: day(x.at), ...x })), { nights, naps } = nightsOf(T.sleep), beat = new Map([...T.beat].map(([d, [s, n]]) => [d, { value: Math.round(s / n), note: '當天平均' }]));
  for (const [d, value] of T.rest) beat.set(d, { value, note: '安靜時' });
  return [
    G('sleep', '睡眠', 'moon', '晚', [...nights.map((x) => ({ type: 'sleep', quality: null, dream: '', marks: [], note: '', ...x })), ...naps.map((x) => ({ type: 'nap', ...x }))]), G('steps', '步數', 'footprints', '天', [...T.steps].map(([date, m]) => ({ type: 'steps', date, at: null, value: Math.round(Math.max(...m.values())), note: '' })).filter((x) => x.value > 0 && x.value <= 200000)),
    G('weight', '體重', 'weight', '天', [...T.weight].map(([date, x]) => ({ type: 'weight', date, note: '', ...x }))), G('pulse', '心率', 'activity', '天', [...beat].map(([date, x]) => ({ type: 'pulse', date, at: atISO(date, '12:00'), ...x })).filter((x) => x.value >= 25 && x.value <= 250)),
    G('bp', '血壓', 'heart-pulse', '筆', [...T.sys].filter(([k]) => T.dia.has(k)).map(([k, value]) => ({ type: 'bp', date: day(k), at: iso(k), value, value2: T.dia.get(k), note: '' }))), G('temp', '體溫', 'thermometer', '筆', M('temp', T.temp).map((x) => ({ note: '', ...x }))), G('water', '喝水', 'glass-water', '筆', M('water', T.water)),
    G('cycle', '經期', 'calendar-heart', '次', [...periodsOf(T.flow.keys()).map((p) => ({ type: 'period', ...p })), ...[...T.flow].filter(([, f]) => f).map(([date, flow]) => ({ type: 'cycle', date, flow, symptoms: [], mood: [], pain: null, meds: '', note: '' }))]), G('sport', '運動', 'dumbbell', '次', M('sport', T.sport))
  ].filter((g) => g.list.length);
}
export async function readApple(file, { onRead, signal } = {}) {
  let entry = null; if (!/\.xml$/i.test(file.name)) { entry = mainXML(await entries(file)); if (!entry) throw new Error('這個壓縮檔裡沒有「健康」的紀錄。在 iPhone 的健康 App，點右上角的頭像，最下面「匯出所有健康資料」。'); if (entry.locked || ![0, 8].includes(entry.method)) throw new Error('這個壓縮檔打不開，請用「健康」原本匯出的檔案'); }
  const t = tally(); for await (const s of textOf(file, entry, { onRead, signal })) t.feed(s); const list = t.finish(); if (!list.length) throw new Error(t.count ? '這份檔案裡沒有芝芝認得的紀錄' : '這不是「健康」匯出的檔案'); return { source: 'apple', title: 'Apple 健康', groups: list };
}
