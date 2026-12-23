// 播放畫面、演講者視窗、手機遙控器之間傳話。同一台電腦的兩個視窗用 BroadcastChannel；手機用裝置直連，不經過伺服器。
//   播放畫面說的：{ t:'state', i, step, … }　別人說的：{ t:'hello' }、{ t:'cmd', do:'next' }
import { signal } from '../../core/lib.mjs';
export const remotes = signal([]);                                                    // 連著的手機
const takers = new Set(); let lastState = null;
const tell = (list, m) => { const s = JSON.stringify(m); for (const r of list) if (r.ch.readyState === 'open') r.ch.send(s); };
export function openLink(id, take) {
  const bc = typeof BroadcastChannel === 'function' ? new BroadcastChannel('chizu-slides-' + id) : null, one = (m) => { bc?.postMessage(m); take(m); };
  if (bc) bc.onmessage = (e) => { if (e.data?.t === 'state') { lastState = e.data; tell(remotes.peek(), e.data); } take(e.data); }; takers.add(one);
  return { send(m) { if (m.t === 'state') { lastState = m; tell(remotes.peek(), m); } bc?.postMessage(m); }, close() { bc?.close(); takers.delete(one); } };
}
const OK = ['next', 'prev', 'black', 'restart'];
/** 手機連上了：它按的鍵傳給正在播放的畫面，播放到哪也告訴它 */
export function addRemote(ch, close, name = '手機') {
  const r = { ch, name, stop: () => { remotes.value = remotes.peek().filter((x) => x !== r); close(); } }; remotes.value = [...remotes.peek(), r];
  ch.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.t === 'cmd' && OK.includes(m.do)) takers.forEach((f) => f({ t: 'cmd', do: m.do })); else if (m.t === 'hello') tell([r], lastState || { t: 'idle' }); };
  ch.addEventListener('close', r.stop); tell([r], lastState || { t: 'idle' }); return r;
}
export const endState = () => { lastState = null; tell(remotes.peek(), { t: 'idle' }); };
