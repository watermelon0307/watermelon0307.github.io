// 拼貼、共同週報、回憶冊的測試材料：在頁面裡畫幾張像照片的圖，放進聊天室的共享空間和相冊。
import { randomUUID } from 'node:crypto';
/** 'sea' 'road' 'table' 'field' 'night' 'window' → [{ data, w, h }] */
export const shots = (page, names) => page.evaluate((names) => {
  const paint = { sea: [960, 720, '#e8b38c', '#6f8fb0', '#3f5f7d'], road: [1080, 640, '#e6a07e', '#8a6d55', '#55565e'], table: [900, 900, '#cdb79a', '#f3efe6', '#b9523f'], field: [960, 720, '#cfdcd6', '#8bab78', '#c9628a'], night: [720, 960, '#1c2338', '#2c3452', '#e2a35c'], window: [800, 1000, '#d9e2c4', '#8c6f5c', '#2e2a2c'] };
  return names.map((name, n) => { const [w, h, a, b, c] = paint[name], cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); let s = 7 + n * 13; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, a); k.addColorStop(.55, b); k.addColorStop(1, c); g.fillStyle = k; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) { g.globalAlpha = .1 + r() * .3; g.fillStyle = [a, b, c, '#fff'][i % 4]; g.beginPath(); g.ellipse(r() * w, h * (.35 + r() * .6), 8 + r() * 60, 4 + r() * 24, 0, 0, 7); g.fill(); }
    return { name, data: cv.toDataURL('image/jpeg', .84), w, h }; });
}, names);
export async function blob(who, room, shot) { const id = randomUUID(); await who.rpc('mini_blob_put', { p_room: room, p_id: id, p_data: shot.data, p_name: 'photo.jpg' }); return { b: id, w: shot.w, h: shot.h, name: shot.name }; }
export const put = async (who, room, app, kind, item, id = randomUUID(), ver = null) => (await who.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: id, p_item: item, p_ver: ver })).item;
export const mark = (who, id, kind, value = true) => who.rpc('mini_mark', { p_id: id, p_kind: kind, p_value: value });
export const items = async (who, room, app) => (await who.rpc('mini', { p_room: room, p_app: app, p_since: 0 })).items;
/** 一本相冊，兩個人輪流放照片 */
export async function album(a, b, room, page, names, title = '十一月去花蓮', day = '2026-11-14') {
  const al = await put(a, room, 'album', 'album', { title }), out = [];
  for (const [i, s] of (await shots(page, names)).entries()) { const who = i % 2 ? b : a, p = await blob(who, room, s); await put(who, room, 'album', 'photo', { parent: al.id, title: '', data: { blob: p.b, w: p.w, h: p.h, taken: day + 'T' + String(9 + i).padStart(2, '0') + ':20', by: who.me.id } }); out.push(p); }
  return { album: al, photos: out };
}
/** 等到條件成立（預設 8 秒），回傳那個值 */
export async function until(fn, what, ms = 8000) { const t = Date.now(); let last; for (;;) { try { last = await fn(); if (last) return last; } catch (e) { last = e.message; } if (Date.now() - t > ms) throw new Error('等不到：' + what + '（' + JSON.stringify(last)?.slice(0, 200) + '）'); await new Promise((r) => setTimeout(r, 120)); } }
