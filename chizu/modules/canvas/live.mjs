// 同一張畫布開在好幾個視窗時，改動馬上互相傳。只有同一台裝置、同一個瀏覽器；跨裝置要有連線的管道，用 addTransport 接上來就好，這裡不用改。
//   transport = { open(room, onMessage) → { send(message), close() } }
const local = { open(room, got) { if (typeof BroadcastChannel === 'undefined') return null; const ch = new BroadcastChannel('chizu.canvas.' + room); ch.onmessage = (e) => got(e.data); return { send: (m) => ch.postMessage(m), close: () => ch.close() }; } };
const transports = new Set([local]);
export const addTransport = (t) => { transports.add(t); return () => transports.delete(t); };
export const canReachOthers = () => transports.size > 1;

const HELLO = 4000;
/** onPatches(patches) 別人改了；onPeers(幾個別的視窗) */
export function openLive(room, { onPatches, onPeers }) {
  const me = Math.random().toString(36).slice(2), peers = new Map(), links = []; let n = 0;
  const say = (m) => { for (const l of links) { try { l.send({ from: me, ...m }); } catch (e) { console.warn('傳不出去', e); } } };
  const count = () => { const now = Date.now(); for (const [id, t] of peers) if (now - t > HELLO * 3) peers.delete(id); if (peers.size !== n) { n = peers.size; onPeers?.(n); } };
  const got = (m) => { if (!m || m.from === me) return; if (m.kind === 'bye') peers.delete(m.from); else { const known = peers.has(m.from); peers.set(m.from, Date.now()); if (!known && m.kind === 'hello') say({ kind: 'here' }); } count(); if (m.kind === 'patches') onPatches(m.patches); };
  for (const t of transports) { const l = t.open(room, got); if (l) links.push(l); }
  say({ kind: 'hello' }); const beat = setInterval(() => { say({ kind: 'here' }); count(); }, HELLO);
  return { send: (patches) => patches.length && say({ kind: 'patches', patches }), close() { clearInterval(beat); say({ kind: 'bye' }); links.forEach((l) => l.close()); } };
}
