// 地點：座標 → 最近的城市名稱（離線），文字 → 大概的座標。
const geo = () => import('../../../os/travel/geo.mjs');
let table = null;
export const cityList = async () => (table ||= await (await geo()).cities());
export async function nearCity(lat, lng, max = 45) {
  const { km } = await geo(), list = await cityList(); let best = null, d = max;
  for (const c of list) { if (Math.abs(c.lat - lat) > 1.2) continue; const n = km({ lat, lng }, c); if (n < d) { d = n; best = c; } }
  return best?.zh || null;
}
/** 使用者打的地名 → { name, lat, lng }；認不出城市就只有名字 */
export async function spotFrom(text) {
  const name = String(text || '').trim().slice(0, 40); if (!name) return null;
  const { guessCity } = await import('../../views/more-geo.mjs'), c = guessCity(name, await cityList().catch(() => [])); return c ? { name, lat: c.lat, lng: c.lng, about: true } : { name };
}
export async function suggestPlaces(q) { const { findCities } = await import('../../views/more-geo.mjs'); return findCities((await cityList()).filter((c) => !c.spot), q, 8); }
