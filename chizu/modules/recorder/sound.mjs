// 聲音的計算：音量拉平、跳過安靜、還能錄多久、剪完之後時間怎麼挪。純函式，沒有畫面。

export const RATE = { normal: 64000, high: 128000 };                               // 每秒幾個位元：一般說話夠清楚；高音質給音樂、訪談

/** 還能錄多久（秒）。收尾時要把整段再寫一次，所以只算一半；留一點給其他資料 */
export function roomFor({ used = 0, quota = 0 } = {}, bps = RATE.normal) { return quota ? Math.max(0, (quota - used - 30e6) / 2 / (bps / 8)) : Infinity; }
export function roomText(s) {
  if (!Number.isFinite(s)) return ''; const h = s / 3600; if (s < 60) return '空間快滿了';
  return h >= 100 ? '還能錄 100 小時以上' : h >= 1 ? `還能錄約 ${h < 10 ? Math.round(h * 2) / 2 : Math.round(h)} 小時` : `還能錄約 ${Math.floor(s / 60)} 分鐘`;
}

/**
 * 音量拉平：小聲的拉上來、大聲的壓下去。沒人說話的地方不放大，底噪才不會跟著變大。
 * 回傳一個函式，一段一段餵進去；前一段最後的音量會接著用，接縫聽不出來。
 */
export function leveler(rate, { target = 0.11, most = 8 } = {}) {
  const step = Math.round(rate * 0.05), reach = 15; let last = 1;
  return (data) => {
    const n = Math.ceil(data.length / step), rms = new Float32Array(n); if (!n) return data;
    for (let i = 0; i < n; i++) { let s = 0; const a = i * step, b = Math.min(data.length, a + step); for (let k = a; k < b; k++) s += data[k] * data[k]; rms[i] = Math.sqrt(s / (b - a)); }
    const sorted = Float32Array.from(rms).sort(), low = sorted[Math.floor(n * 0.15)], high = sorted[Math.floor(n * 0.92)], gate = Math.max(0.0015, Math.min(low * 5, high * 0.25));                  // 比底噪大五倍才算在說話；整段都在說話時，看最大聲的四分之一
    // 前後各 0.75 秒一起看「說話時多大聲」，才不會一個字忽大忽小
    const sum = new Float64Array(n + 1), cnt = new Uint32Array(n + 1); for (let i = 0; i < n; i++) { const on = rms[i] > gate; sum[i + 1] = sum[i] + (on ? rms[i] : 0); cnt[i + 1] = cnt[i] + (on ? 1 : 0); }
    const gain = new Float32Array(n + 1); let g = last;
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - reach), b = Math.min(n, i + reach + 1), c = cnt[b] - cnt[a], want = c ? Math.min(most, Math.max(0.35, target / ((sum[b] - sum[a]) / c))) : 1; g += (want - g) * (c ? 0.3 : 0.05); gain[i] = g; } gain[n] = g; last = g;
    const out = new Float32Array(data.length);
    for (let i = 0; i < data.length; i++) { const p = i / step, k = Math.floor(p), x = data[i] * (gain[k] + (gain[Math.min(n, k + 1)] - gain[k]) * (p - k)), m = Math.abs(x); out[i] = m > 0.8 ? Math.sign(x) * (0.8 + 0.18 * Math.tanh((m - 0.8) / 0.18)) : x; }
    return out;
  };
}

/** 播到 t 秒時，如果正好在長長的安靜裡，該跳到哪裡；不用跳回 null。頭尾各留一點，才不會切到字 */
export function skipTo(quiet, t, { head = 0.35, tail = 0.2 } = {}) {
  let a = 0, b = quiet.length - 1; while (a <= b) { const m = (a + b) >> 1, [x, y] = quiet[m]; if (t < x) b = m - 1; else if (t > y) a = m + 1; else return t >= x + head && y - tail - t > 0.25 ? y - tail : null; } return null;
}
export const savedBy = (quiet, { head = 0.35, tail = 0.2 } = {}) => quiet.reduce((s, [a, b]) => s + Math.max(0, b - a - head - tail), 0);

const r2 = (n) => Math.round(n * 100) / 100;
/** 只留 from～to：標記、逐字稿、重點的時間跟著挪，留不到的拿掉 */
export function keepPart(o, from, to) {
  const inside = (t) => t >= from - 0.05 && t < to, move = (x) => ({ ...x, t: r2(Math.max(0, x.t - from)) });
  const out = { marks: (o.marks || []).filter((m) => inside(m.t)).map(move), transcript: (o.transcript || []).filter((l) => (l.end ?? l.t) > from && l.t < to).map((l) => ({ ...move(l), end: r2(Math.min(to, l.end ?? l.t) - from) })) };
  if (o.chapters?.length) out.chapters = o.chapters.filter((c) => inside(c.t)).map(move); return out;
}
/** 好幾段接在一起：後面的往後挪。每段的開頭留一個標記，知道原本是哪一段 */
export function mergeParts(list) {
  let at = 0; const marks = [], transcript = [];
  for (const o of list) { const by = at, move = (x) => ({ ...x, t: r2(x.t + by), ...(x.end !== undefined && { end: r2(x.end + by) }) }); marks.push({ t: r2(by), text: o.title }, ...(o.marks || []).map(move)); transcript.push(...(o.transcript || []).map(move)); at += o.duration || 0; }
  return { marks, transcript, duration: r2(at) };
}
