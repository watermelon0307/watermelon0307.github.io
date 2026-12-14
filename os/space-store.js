/* WARMTH 3D SPACE · 房間存檔（localStorage 'warmth.space.v1'）。
   {
     v: 1, room: 'ocean', atlasRoom: '', atlasLabels: true, atlasLinks: {}, time: 'auto' | 'day' | 'night', weather: 'clear' | 'rain' | 'snow' | 'storm' | 'fog',
     roof: false, sound: true, start: 'phone' | 'room' | 'atlas'（開機後先進哪裡）,
     rooms: { ocean: { layout: { 家具id: { x, z, y, ry, on } }, wall: '色票id', floor: '色票id', frame: '窗框id', light: true, fed: 次數 } },
     collect: [ 解鎖的特殊家具／擺件 id ]
   } */
const KEY = 'warmth.space.v1';
const DEF = { v: 1, room: 'ocean', atlasRoom: '', atlasLabels: true, atlasLinks: {}, time: 'auto', weather: 'clear', roof: false, sound: true, start: 'phone', rooms: {}, collect: [] };
let state = null, timer = 0;

function read() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && typeof s === 'object') return Object.assign({}, DEF, s, { rooms: s.rooms && typeof s.rooms === 'object' && !Array.isArray(s.rooms) ? s.rooms : {} });
  } catch (e) { /* 壞掉的存檔就當沒有 */ }
  return JSON.parse(JSON.stringify(DEF));
}
export function get() { if (!state) state = read(); return state; }
export function save(now) {
  clearTimeout(timer);
  const run = () => { timer = 0; try { localStorage.setItem(KEY, JSON.stringify(get())); } catch (e) { /* 空間滿了或被擋：房間照常運作，只是不存 */ } };
  if (now) run(); else timer = setTimeout(run, 250);
}
export function set(patch) { Object.assign(get(), patch); save(); return state; }
export function roomState(id) {
  const s = get();
  if (!s.rooms[id] || typeof s.rooms[id] !== 'object') s.rooms[id] = { layout: {}, wall: '', floor: '', frame: '', light: true, fed: 0 };
  return s.rooms[id];
}
export function resetRoom(id) { get().rooms[id] = { layout: {}, wall: '', floor: '', frame: '', light: true, fed: 0 }; save(); return roomState(id); }
export function unlock(id) { const s = get(); if (s.collect.indexOf(id) < 0) { s.collect.push(id); save(); return true; } return false; }
// A clean, cached view must not replace newer settings written by another view.
window.addEventListener('pagehide', () => { if (timer) save(true); });
window.addEventListener('storage', (e) => {
  if (e.key !== KEY || !state) return;
  // Space keeps live references to its room and layout while Atlas covers it.
  const updated = read();
  if (JSON.stringify(updated.rooms) === JSON.stringify(state.rooms)) updated.rooms = state.rooms;
  Object.assign(state, updated);
});
