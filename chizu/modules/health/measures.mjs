// 可以開關的量測：名稱、單位、能填的範圍，以及「和你平常不一樣」的判斷。範圍只擋打錯，不代表正常值。
export const MEASURES = {
  weight: { name: '體重', unit: '公斤', icon: 'weight', min: 2, max: 400, step: 0.1, digits: 1, room: 1.5, start: 55 },
  temp: { name: '體溫', unit: '°C', icon: 'thermometer', min: 33, max: 43, step: 0.1, digits: 1, room: 0.6, start: 36.5 },
  bp: { name: '血壓', unit: 'mmHg', icon: 'heart-pulse', two: ['收縮壓（高的）', '舒張壓（低的）'], min: 40, max: 280, step: 1, digits: 0, room: 15, start: 120, start2: 80 },
  pulse: { name: '心率', unit: '次／分', icon: 'activity', min: 25, max: 250, step: 1, digits: 0, room: 15, start: 72 },
  steps: { name: '步數', unit: '步', icon: 'footprints', min: 0, max: 200000, step: 500, digits: 0, daily: true, bar: true, start: 5000 },
  mood: { name: '心情', unit: '', icon: 'smile', scale: true, min: 1, max: 5, step: 1, digits: 0, start: 3 },
  sport: { name: '運動', unit: '分鐘', icon: 'dumbbell', min: 1, max: 1440, step: 5, digits: 0, bar: true, what: true, start: 30 }
};
export const TYPES = Object.keys(MEASURES);
export const FACES = [{ v: 1, label: '很低落', icon: 'annoyed' }, { v: 2, label: '不太好', icon: 'frown' }, { v: 3, label: '普通', icon: 'meh' }, { v: 4, label: '不錯', icon: 'smile' }, { v: 5, label: '很好', icon: 'laugh' }];
export const faceOf = (v) => FACES.find((f) => f.v === Math.round(v)) || FACES[2];
export const shown = (type, o) => { const m = MEASURES[type]; if (o?.value == null) return ''; if (m.scale) return faceOf(o.value).label; if (m.two) return `${o.value}/${o.value2 ?? '–'}`; return Number(o.value).toLocaleString('en-US', { maximumFractionDigits: m.digits }); };
export const withUnit = (type, o) => `${shown(type, o)}${MEASURES[type].unit ? ' ' + MEASURES[type].unit : ''}`;
// 填錯時講清楚能填多少，不要默默改掉
export function read(type, raw, raw2) {
  const m = MEASURES[type]; if (!m) throw new Error('沒有這種紀錄'); const num = (v) => (v === '' || v == null ? NaN : Number(String(v).replace(/[，,\s]/g, '')));
  const ok = (v, label) => { if (!Number.isFinite(v)) throw new Error(`${label}要填數字`); if (v < m.min || v > m.max) throw new Error(`${label}填 ${m.min} 到 ${m.max.toLocaleString('en-US')} 之間，現在是 ${v}`); return +v.toFixed(m.digits); };
  if (!m.two) return { value: ok(num(raw), m.name) }; const a = ok(num(raw), '收縮壓'), b = ok(num(raw2), '舒張壓'); if (b >= a) throw new Error('收縮壓要比舒張壓高，看一下是不是填反了'); return { value: a, value2: b };
}

// 只跟自己以前比：至少 8 筆才說話，範圍取平均 ± 2.5 個標準差、最少留 room 的空間
export function odd(values, room, need = 8) {
  const l = values.filter(Number.isFinite), last = l.at(-1), before = l.slice(-31, -1); if (before.length < need) return null;
  const m = before.reduce((a, b) => a + b, 0) / before.length, sd = Math.sqrt(before.reduce((s, v) => s + (v - m) ** 2, 0) / before.length), w = Math.max(room, sd * 2.5); return Math.abs(last - m) > w ? { value: last, lo: Math.min(...before), hi: Math.max(...before) } : null;
}
export function oddMeasure(type, list) {
  const m = MEASURES[type]; if (!m || m.bar || m.scale) return null; const a = odd(list.map((o) => o.value), m.room), b = m.two && odd(list.map((o) => o.value2), m.room), last = list.at(-1); if (!a && !b) return null;
  const f = (n) => n.toLocaleString('en-US', { maximumFractionDigits: m.digits }), r = a || b; return { id: last.id, date: last.date, text: `${m.name} ${withUnit(type, last)}`, usual: m.two ? `平常${a ? '收縮壓' : '舒張壓'}多半在 ${f(r.lo)}–${f(r.hi)}` : `平常多半在 ${f(r.lo)}–${f(r.hi)}` };
}
