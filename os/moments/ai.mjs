// 發布的時候勾了「AI 角色」：把這一則交給朋友圈頁（AI 角色只看得到這台裝置上的 warmth.moments）。
// 只有本人主動勾選的那一則會放進來，而且只有本人寫的內容；好友的動態、留言永遠不會經過這裡。
// 發布器可能開在別的頁（遊戲、好友中心、聊天室），所以先放進 IndexedDB 的待送清單，朋友圈頁打開時收走。
import { vault } from '../social/media.mjs';
import { uid } from '../social/net.mjs';
const key = () => 'moments:ai:' + uid();
/** p：{ fid 伺服器編號（只給 AI 的沒有）, text, imgs:[data URL], story, at } */
export async function handToAI(p) {
  const list = (await vault.get('kv', key())) || []; list.push({ ...p, at: p.at || Date.now() }); await vault.set('kv', key(), list.slice(-20));
  try { new BroadcastChannel('warmth-moments').postMessage('ai'); } catch { /* 下次打開朋友圈再收 */ }
  window.dispatchEvent(new Event('warmth-moments-ai'));
}
let busy = false;
export async function takeForAI(inst) {
  if (busy) return; busy = true;
  try {
    const list = (await vault.get('kv', key())) || []; if (!list.length) return; await vault.set('kv', key(), []);
    for (const p of list) {
      if (p.fid && inst.state.data.posts.some((x) => x.fid === p.fid)) continue;
      const imgs = (p.imgs || []).map((d) => ({ d })), post = { by: 'me', t: p.story ? 'story' : imgs.length ? 'img' : 'text', text: p.text || '', imgs, vis: 0, visK: 'all', grpV: [], men: [], hide: [], likes: [], comments: [], seen: [], style: 'glass', filter: '', stk: '', at: p.at };
      if (p.fid) post.fid = p.fid; if (p.story) post.exp = p.at + 864e5;
      inst.publishPost(post, false, null);
    }
  } finally { busy = false; }
}
export function listen(inst) { const go = () => takeForAI(inst).catch((e) => console.warn('[moments] ai', e)); window.addEventListener('warmth-moments-ai', go); try { const c = new BroadcastChannel('warmth-moments'); c.onmessage = go; } catch { /* 沒有就等下次 */ } go(); return go; }
