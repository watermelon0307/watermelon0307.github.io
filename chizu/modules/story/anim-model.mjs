// 動畫時間軸的計算（純函式）。
// 圖層 { id, name, type:'pic'|'who'|'shape'|'text'|'cels', …, w, h, keys:[{ t 秒, x, y, s 縮放, r 度, o 透明度, e 緩動 }], cels:[{ id, t, ink, img }], hide }
// 一個關鍵影格就是「這個時間點擺成這樣」；兩個之間照緩動補出來。cels 是逐格手繪：每一張撐到下一張出現。
export const EASES = [['smooth', '自然'], ['in', '慢慢開始'], ['out', '慢慢停下'], ['line', '等速'], ['back', '超過再回來'], ['bounce', '彈跳'], ['hold', '不補間']];
const CURVE = {
  line: (p) => p, in: (p) => p * p * p, out: (p) => 1 - (1 - p) ** 3, smooth: (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2), back: (p) => 1 + 2.70158 * (p - 1) ** 3 + 1.70158 * (p - 1) ** 2, hold: (p) => (p >= 1 ? 1 : 0),
  bounce: (p) => { const n = 7.5625, d = 2.75; if (p < 1 / d) return n * p * p; if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75; if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375; return n * (p -= 2.625 / d) * p + 0.984375; }
};
export const ease = (name, p) => (CURVE[name] || CURVE.smooth)(Math.min(1, Math.max(0, p)));
export const REST = { x: 0, y: 0, s: 1, r: 0, o: 1 }, PROPS = Object.keys(REST);
const sorted = (keys) => [...(keys || [])].sort((a, b) => a.t - b.t), near = (a, b) => Math.abs(a - b) < 0.021;
export function poseAt(layer, t) {
  const keys = sorted(layer.keys); if (!keys.length) return { ...REST, x: layer.x ?? 0, y: layer.y ?? 0 }; if (t <= keys[0].t) return pose(keys[0]); const last = keys.at(-1); if (t >= last.t) return pose(last);
  const i = keys.findIndex((k) => k.t > t), a = keys[i - 1], b = keys[i], p = ease(b.e, (t - a.t) / (b.t - a.t)), A = pose(a), B = pose(b); return Object.fromEntries(PROPS.map((k) => [k, A[k] + (B[k] - A[k]) * p]));
}
const pose = (k) => Object.fromEntries(PROPS.map((p) => [p, Number.isFinite(k[p]) ? k[p] : REST[p]]));
export const keyAt = (layer, t) => (layer.keys || []).find((k) => near(k.t, t)) || null;
/** 在這個時間擺成這樣：已經有就改，沒有就照現在的樣子補一個 */
export function putKey(layer, t, change) { const old = keyAt(layer, t), k = { ...(old || { t, e: 'smooth', ...poseAt(layer, t) }), ...change }; return { ...layer, keys: sorted([...(layer.keys || []).filter((x) => x !== old), k]) }; }
export const dropKey = (layer, t) => ({ ...layer, keys: (layer.keys || []).filter((k) => !near(k.t, t)) });
export const moveKey = (layer, from, to) => { const k = keyAt(layer, from); return k ? { ...layer, keys: sorted([...layer.keys.filter((x) => x !== k && !near(x.t, to)), { ...k, t: to }]) } : layer; };
export const celAt = (layer, t) => sorted(layer.cels).filter((c) => c.t <= t + 0.001).at(-1) || null;
/** 洋蔥皮：前一個和後一個的樣子 */
export function onion(layer, t) { if (layer.type === 'cels') { const list = sorted(layer.cels), cur = celAt(layer, t), i = list.indexOf(cur); return { before: list[i - 1] || null, after: list[i + 1] || null }; } const keys = sorted(layer.keys); return { before: [...keys].reverse().find((k) => k.t < t - 0.02) || null, after: keys.find((k) => k.t > t + 0.02) || null }; }
export const snap = (t, fps) => Math.round(Math.round(t * fps) * (1000 / fps)) / 1000;
/** 存成 GIF 時要抽哪些時間點：瀏覽器播 GIF 每格最短 20 毫秒，用 50 分之一秒的倍數才不會變慢 */
export function gifTimes(length, fps) { const step = Math.max(2, Math.round(100 / Math.min(25, fps))) / 100, n = Math.max(1, Math.round(length / step)); return { ms: step * 1000, times: Array.from({ length: n }, (_, i) => Math.round(i * step * 1000) / 1000) }; }
