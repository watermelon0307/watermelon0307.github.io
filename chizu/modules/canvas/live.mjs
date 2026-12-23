// 同一張畫布有別人也開著時，改動馬上互相傳。同一台裝置的別的視窗走 BroadcastChannel；另一台裝置由 together.mjs 連好之後用 addTransport 接上來。
//   transport = { device?:是不是另一台, open(room, onMessage) → { send(message), close() } | null }
import { signal } from '../../core/lib.mjs';

const local = { open(room, got) { if (typeof BroadcastChannel === 'undefined') return null; const ch = new BroadcastChannel('chizu.canvas.' + room); ch.onmessage = (e) => got(e.data); return { send: (m) => ch.postMessage(m), close: () => ch.close() }; } };
const transports = new Set([local]), rooms = new Set(), HELLO = 4000;
/** 正在和哪一台一起畫：{ id, name, stop() }，沒有就是 null */
export const pair = signal(null);

function join(r, t) {
  const l = t.open(r.id, (m) => r.got(m, t)); if (!l) return; r.links.set(t, l); try { l.send({ from: r.me, kind: 'hello' }); } catch (e) { console.warn('傳不出去', e); }
}
/** 接上一條新的管道，已經打開的畫布馬上用得到 → 拿掉它的函式 */
export function addTransport(t) { transports.add(t); for (const r of rooms) join(r, t); return () => { transports.delete(t); for (const r of rooms) { r.links.get(t)?.close(); r.links.delete(t); r.forget(t); } }; }
export const isOpen = (id) => [...rooms].some((r) => r.id === id);
/** 另一台傳來的圖片存好了：叫打開的畫布重畫用到它的物件 */
export const blobCame = (blobId) => { for (const r of rooms) r.onBlob?.(blobId); };

/** onPatches(patches, 是不是另一台) 別人改了；onPeers(這台還有幾個視窗)；onCursor(誰, {x,y}|null) 另一台的游標 */
export function openLive(id, { onPatches, onPeers, onCursor, onBlob }) {
  const me = Math.random().toString(36).slice(2), peers = new Map(); let n = 0, moved = 0;
  const say = (m, only) => { for (const [t, l] of r.links) { if (only && !only(t)) continue; try { l.send({ from: me, ...m }); } catch (e) { console.warn('傳不出去', e); } } };
  const count = () => { const now = Date.now(); for (const [who, p] of peers) if (now - p.at > HELLO * 3) { peers.delete(who); onCursor?.(who, null); } const windows = [...peers.values()].filter((p) => !p.t.device).length; if (windows !== n) { n = windows; onPeers?.(n); } };
  const got = (m, t) => {
    if (!m || m.from === me) return; const known = peers.has(m.from);
    if (m.kind === 'bye') { peers.delete(m.from); onCursor?.(m.from, null); } else { peers.set(m.from, { at: Date.now(), t }); if (!known && m.kind === 'hello') say({ kind: 'here' }); }
    count(); if (m.kind === 'patches') onPatches(m.patches, !!t.device); else if (m.kind === 'at') onCursor?.(m.from, m.p);
  };
  const r = { id, me, links: new Map(), got, onBlob, forget: (t) => { for (const [who, p] of peers) if (p.t === t) { peers.delete(who); onCursor?.(who, null); } count(); } };
  rooms.add(r); for (const t of transports) join(r, t);
  const beat = setInterval(() => { say({ kind: 'here' }); count(); }, HELLO);
  return {
    send: (patches) => patches.length && say({ kind: 'patches', patches }),
    point(p) { const now = performance.now(); if (p && now - moved < 60) return; moved = now; say({ kind: 'at', p }, (t) => t.device); },
    close() { clearInterval(beat); say({ kind: 'bye' }); rooms.delete(r); for (const l of r.links.values()) l.close(); }
  };
}
