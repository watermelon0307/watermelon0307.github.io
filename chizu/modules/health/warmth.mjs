// 從《餘溫》的月汐帶進來：使用者按了才讀，只讀不改，先給預覽。
// 不能呼叫月汐自己的載入函式：它看到舊格式會順手改寫。這裡自己讀，兩種格式都認。親密紀錄和照片不讀。
const KEY = 'warmth.cycle', FLOW = { none: 'none', light: 'light', medium: 'medium', heavy: 'heavy', spot: 'spot', 1: 'light', 2: 'medium', 3: 'heavy' }, OLD_PAIN = { 1: 3, 2: 5, 3: 8 }, OLD_MOOD = { hap: 'happy', cal: 'calm', anx: 'anxious', irr: 'irritable' }, QUALITY = { great: 'good', ok: 'ok', poor: 'bad', wake: 'bad' }, DATE = /^\d{4}-\d{2}-\d{2}$/, TIME = /^\d{1,2}:\d{2}$/;
export function pinHash(p) { let h = 7; const s = 'warmth-cycle:' + p; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003; return 'h' + h; }
export function readWarmth(raw) {
  if (raw === undefined) { try { raw = localStorage.getItem(KEY); } catch { raw = null; } } if (!raw) return { state: 'none' };
  let d; try { d = JSON.parse(raw); } catch { return { state: 'broken' }; } if (!d || typeof d !== 'object') return { state: 'broken' };
  const pin = d.privacy?.pin || (typeof d.pin === 'string' ? d.pin : ''); return pin ? { state: 'locked', open: (code) => (pinHash(code) === pin || code === pin ? d : null) } : { state: 'ok', data: d };
}
const hhmm = (t) => (TIME.test(t || '') ? t.padStart(5, '0') : null), arr = (v) => (Array.isArray(v) ? v : v ? [v] : []);
export function warmthPlan(d, { cup, place, asleep, atISO, today }) {
  const names = new Map(arr(d.custom).map((c) => [c.k, c.n])), ps = arr(d.periods).map((p) => ({ date: p.s || p.start, end: p.e || p.end || null })).filter((p) => DATE.test(p.date || '') && p.date <= today).map((p) => ({ type: 'period', date: p.date, end: DATE.test(p.end || '') && p.end >= p.date ? p.end : null }));
  const cycle = [], sleep = [], water = [], weight = [], temp = [];
  for (const [date, r] of Object.entries(d.days || {})) {
    if (!DATE.test(date) || date > today || !r || typeof r !== 'object') continue; const pain = typeof r.pain === 'number' ? (d.v >= 2 ? r.pain : OLD_PAIN[r.pain] ?? null) : null;
    const day = { type: 'cycle', date, flow: FLOW[r.flow] || null, symptoms: arr(r.sym).filter((s) => s !== 'none').map((s) => names.get(s) || s), mood: arr(r.mood || r.moods).map((m) => OLD_MOOD[m] || m), pain, meds: String(r.meds || r.med || ''), note: String(r.note || '') }; if (day.flow || day.symptoms.length || day.mood.length || pain != null || day.meds || day.note) cycle.push(day);
    const a = hhmm(r.bed), b = hhmm(r.wake); if (a && b && a !== b) { const t = place(date, { start: a, end: b }), value = asleep(t); if (value > 0 && value <= 1200) sleep.push({ type: 'sleep', date, ...t, value, wakes: +r.wakes || 0, awake: 0, quality: QUALITY[r.sleepQ] || null, dream: '', marks: [], note: '' }); }
    if (+r.water > 0) water.push({ type: 'water', date, at: atISO(date, '12:00'), value: Math.min(5000, Math.round(+r.water * cup)) }); if (+r.w > 2 && +r.w < 400) weight.push({ type: 'weight', date, at: atISO(date, '12:00'), value: +(+r.w).toFixed(1), note: '' }); if (+r.t > 33 && +r.t < 43) temp.push({ type: 'temp', date, at: atISO(date, '08:00'), value: +(+r.t).toFixed(2), note: '' });
  }
  const G = (id, label, icon, unit, list, note) => ({ id, label, icon, unit, note, list: list.sort((x, y) => (x.date < y.date ? -1 : 1)) });
  return { source: 'warmth', title: '餘溫的月汐', groups: [G('period', '經期', 'calendar-heart', '次', ps), G('cycle', '當天的狀況', 'notebook-pen', '天', cycle), G('sleep', '睡眠', 'moon', '晚', sleep), G('water', '喝水', 'glass-water', '天', water, `月汐只記幾杯，一杯當 ${cup} ml`), G('weight', '體重', 'weight', '天', weight), G('temp', '體溫', 'thermometer', '天', temp)].filter((g) => g.list.length) };
}
