// 讀商品條碼（EAN-13、EAN-8、UPC-A）：iPhone 的瀏覽器沒有內建讀碼，所以自己從畫面的一條橫線讀。純函式。
// readEan(灰階, 寬, 高) → '4710088412345' | null
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const flip = (s) => [...s].map((c) => (c === '0' ? '1' : '0')).join(''), back = (s) => [...s].reverse().join('');
const WIDTH = (bits) => { const out = []; for (const c of bits) { if (out.length && out.at(-1).c === c) out.at(-1).n++; else out.push({ c, n: 1 }); } return out.map((r) => r.n); };
const SET = { L: L.map(WIDTH), G: L.map((s) => WIDTH(back(flip(s)))), R: L.map((s) => WIDTH(flip(s))) };
const FIRST = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

export function checkDigit(code) { const d = [...code].map(Number), last = d.pop(); const s = d.reverse().reduce((n, v, i) => n + v * (i % 2 ? 1 : 3), 0); return (10 - (s % 10)) % 10 === last; }

/** 一條線 → 黑白相間的寬度，第一格是白的 */
function runsOf(line) {
  const n = line.length, half = Math.max(8, Math.round(n / 24)); let sum = 0; const pre = [0];
  for (const v of line) pre.push(sum += v);
  const runs = []; let dark = false, w = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - half), b = Math.min(n, i + half + 1), mean = (pre[b] - pre[a]) / (b - a), d = line[i] < mean - 3;   // 用附近的平均當門檻，一邊亮一邊暗也讀得到
    if (d === dark) w++; else { runs.push(w); dark = d; w = 1; }
  }
  runs.push(w); return runs;
}
function digit(runs, at, sets) {
  const w = runs.slice(at, at + 4), total = w[0] + w[1] + w[2] + w[3]; if (w.length < 4 || !total) return null;
  let best = null, least = 0.62;
  for (const s of sets) for (let v = 0; v < 10; v++) { const p = SET[s][v]; let e = 0; for (let k = 0; k < 4; k++) e += Math.abs((w[k] * 7) / total - p[k]); if (e < least * 2.2 && (!best || e < best.e)) best = { v, s, e }; }
  return best;
}
const even = (runs, at, n, unit) => { for (let k = 0; k < n; k++) { const w = runs[at + k]; if (!(w > unit * 0.4 && w < unit * 1.9)) return false; } return true; };

function decode(runs, half) {
  const need = 3 + half * 4 + 5 + half * 4 + 3;
  for (let at = 1; at + need <= runs.length; at += 2) {                              // 奇數格是黑的，起始線從黑的開始
    const unit = (runs[at] + runs[at + 1] + runs[at + 2]) / 3; if (!even(runs, at, 3, unit) || runs[at - 1] < unit * 3) continue;
    let p = at + 3, code = '', kinds = '', ok = true;
    for (let k = 0; k < half && ok; k++, p += 4) { const d = digit(runs, p, half === 6 ? ['L', 'G'] : ['L']); if (d) { code += d.v; kinds += d.s; } else ok = false; }
    if (!ok || !even(runs, p, 5, unit)) continue; p += 5;
    for (let k = 0; k < half && ok; k++, p += 4) { const d = digit(runs, p, ['R']); if (d) code += d.v; else ok = false; }
    if (!ok || !even(runs, p, 3, unit)) continue;
    if (half === 6) { const first = FIRST.indexOf(kinds); if (first < 0) continue; code = first + code; }
    if (checkDigit(code)) return code;
  }
  return null;
}
export const readLine = (line) => { const a = runsOf(line), b = runsOf([...line].reverse()); return decode(a, 6) || decode(b, 6) || decode(a, 4) || decode(b, 4); };
/** 從中間往上下看好幾條線；兩條讀出一樣的才算數，反光時比較不會讀錯 */
export function readEan(gray, w, h, lines = 25) {
  const seen = new Map();
  for (let k = 0; k < lines; k++) {
    const y = Math.round(h / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (h / (lines + 2))); if (y < 0 || y >= h) continue;
    const code = readLine(gray.subarray(y * w, y * w + w)); if (!code) continue;
    if (seen.has(code)) return code; seen.set(code, 1);
  }
  return null;
}
