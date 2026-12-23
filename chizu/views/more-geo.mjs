// 地圖視圖的算法：麥卡托投影、鏡頭、把靠太近的點併成一個、從地名認出是哪個城市。純函式，不連外。
export const RAD = Math.PI / 180, MAXLAT = 84;
export const toX = (lng) => lng * RAD, toY = (lat) => -Math.log(Math.tan(Math.PI / 4 + (Math.max(-MAXLAT, Math.min(MAXLAT, lat)) * RAD) / 2));
export const toLng = (x) => ((((x / RAD + 180) % 360) + 360) % 360) - 180, toLat = (y) => (2 * Math.atan(Math.exp(-y)) - Math.PI / 2) / RAD;
export const hasSpot = (v) => !!v && Number.isFinite(v.lat) && Number.isFinite(v.lng) && Math.abs(v.lat) <= 90;

/** cam = { x, y, s }：畫面中央的投影座標與一弧度幾個像素 */
export const project = (cam, w, h, lng, lat) => { let dx = toX(lng) - cam.x; if (dx > Math.PI) dx -= 2 * Math.PI; else if (dx < -Math.PI) dx += 2 * Math.PI; return [w / 2 + dx * cam.s, h / 2 + (toY(lat) - cam.y) * cam.s]; };
export const unproject = (cam, w, h, px, py) => ({ lng: toLng(cam.x + (px - w / 2) / cam.s), lat: toLat(cam.y + (py - h / 2) / cam.s) });
export const MIN_S = 60, MAX_S = 60000;
/** 不讓地圖上下露出空白；左右可以一直轉 */
export function clampCam(cam, w, h) {
  const least = Math.max(MIN_S, h / (2 * toY(-MAXLAT))), s = Math.max(least, Math.min(MAX_S, cam.s)), room = Math.max(0, toY(-MAXLAT) - h / 2 / s); let x = cam.x; if (x > Math.PI) x -= 2 * Math.PI; if (x < -Math.PI) x += 2 * Math.PI;
  return { x, y: Math.max(-room, Math.min(room, cam.y)), s };
}
/** 以畫面上的 (px, py) 為準縮放 k 倍，那一點不動 */
export function zoomAt(cam, w, h, px, py, k) { const next = clampCam({ ...cam, s: cam.s * k }, w, h), ax = cam.x + (px - w / 2) / cam.s, ay = cam.y + (py - h / 2) / cam.s; return clampCam({ s: next.s, x: ax - (px - w / 2) / next.s, y: ay - (py - h / 2) / next.s }, w, h); }
/** 剛好看到全部的點。跨過換日線時，從最大的空隙切開才不會繞地球一圈 */
export function fitCam(spots, w, h, pad = 64) {
  if (!spots.length) return clampCam({ x: toX(121), y: toY(23.7), s: Math.min(w, h) * 0.9 }, w, h);
  const xs = spots.map((p) => toX(p.lng)).sort((a, b) => a - b), ys = spots.map((p) => toY(p.lat)); let gap = xs[0] + 2 * Math.PI - xs.at(-1), start = xs[0]; for (let i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] > gap) { gap = xs[i] - xs[i - 1]; start = xs[i]; }
  const wide = 2 * Math.PI - gap, top = Math.min(...ys), tall = Math.max(...ys) - top, s = Math.min((w - pad * 2) / Math.max(wide, 1e-6), (h - pad * 2) / Math.max(tall, 1e-6), 2600);
  return clampCam({ x: start + wide / 2, y: top + tall / 2, s: Math.max(40, s) }, w, h);
}
/** 靠太近的併成一個：[{ x, y, list:[點] }] */
export function cluster(dots, size = 40) {
  const out = []; for (const d of dots) { const near = out.find((c) => Math.abs(c.x - d.x) < size && Math.abs(c.y - d.y) < size); if (near) near.list.push(d); else out.push({ x: d.x, y: d.y, list: [d] }); } return out;
}

const plain = (s) => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/臺/g, '台').replace(/[\s·・'’.\-（）()，,]/g, '');
/** 沒有座標的地點文字：認得出城市就放在那個城市（只是大概）。先找完全一樣的，再找寫在裡面最長的那個 */
export function guessCity(text, cities) {
  const t = plain(text); if (t.length < 2) return null; let best = null, len = 0;
  for (const c of cities) for (const raw of [c.zh, c.hans, c.en]) { const n = plain(raw).replace(/[市]$/, ''); if (n.length < 2) continue; if (t === n || t === n + '市') return c; const latin = /^[a-z]+$/.test(n); if ((latin ? n.length > 4 : true) && t.includes(n) && (n.length > len || (n.length === len && c.size > (best?.size ?? -1)))) { best = c; len = n.length; } }
  return best;
}
export function nearestCity(cities, lat, lng) { let best = null, d = Infinity; for (const c of cities) { const dx = (c.lng - lng) * Math.cos(lat * RAD), dy = c.lat - lat, q = dx * dx + dy * dy; if (q < d) { d = q; best = c; } } return d < 1 ? best : null; }
export function findCities(cities, q, limit = 30) { const t = plain(q); if (!t) return cities.filter((c) => c.size >= 8).slice(0, limit); return cities.filter((c) => [c.zh, c.hans, c.en].some((n) => plain(n).includes(t))).sort((a, b) => plain(b.zh).startsWith(t) - plain(a.zh).startsWith(t) || b.size - a.size).slice(0, limit); }
