// 看過的動態和人，整頁共用一份：動態流、單獨一則、個人的那一頁、互動消息看的是同一筆，在哪裡改都一起變。
// 內容一律照伺服器回來的放；這裡不判斷誰看得到誰。
import { rpc, uid, uuid, cache, prefs, me, pid, maybe } from '../social/net.mjs';
import { faces } from '../social/media.mjs';

let owner = '', posts = new Map(), people = new Map(); const ears = new Set();
const mine = () => { if (owner !== uid()) { owner = uid(); posts = new Map(); people = new Map(); count = { notes: 0, fresh: false }; } };   // 換帳號就重來
export const post = (id) => (mine(), posts.get(id) || null);
export const person = (id) => (mine(), people.get(id) || (id === pid() ? me() : null) || { id, nickname: '' });
/** on((種類, 編號) => …)：'post' 有一則變了、'new' 我發了一則、'gone' 沒了、'count' 紅點變了。回傳取消 */
export const on = (fn) => { ears.add(fn); return () => ears.delete(fn); };
const tell = (what, id) => { for (const fn of [...ears]) fn(what, id); };

// 留言一次只給最後幾則：前面已經讀到的留著，這一段裡沒回來的就是刪掉了
const weave = (old, next, total) => (!old?.length || !next.length || next.length >= total ? next : [...old.filter((c) => c.n < next[0].n), ...next]);
/** 收下伺服器給的 { post | posts, people }，回傳那幾則 */
export async function take(r) {
  const who = uid(), list = r.posts || (r.post ? [r.post] : []), ps = Object.values(r.people || {}); await faces.fill(ps.filter((p) => p.face)); if (who !== uid()) return []; mine();
  for (const p of ps) { const old = people.get(p.id); people.set(p.id, p.face || !old ? p : { ...p, face: old.face, avatar: old.avatar }); }
  for (const x of list) { x.said = weave(posts.get(x.id)?.said, x.said || [], x.talks); posts.set(x.id, x); }
  for (const x of list) tell('post', x.id); return list;
}
/** 上次留在這台裝置上的那一頁：先給人看，伺服器的來了再換；已經讀過比較新的就不蓋 */
export async function recall(r) { mine(); const list = (r.posts || []).filter((x) => !posts.has(x.id)); await take({ posts: list, people: Object.fromEntries(Object.entries(r.people || {}).filter(([id]) => !people.has(id))) }); return (r.posts || []).map((x) => x.id); }
/** 這台裝置上有沒有上次的那一頁：連不上的時候也能先看 */
export const kept = () => !!cache('feed').get()?.posts?.length;
/** 要留的那一頁：頭像另外存在 IndexedDB，這裡不重複放 */
export const page1 = (r) => ({ posts: r.posts, people: Object.fromEntries(Object.entries(r.people || {}).map(([id, p]) => [id, { ...p, avatar: undefined }])) });
/** 往上讀更早的留言 */
export async function earlier(id) {
  const p = post(id), r = await rpc('moment_talk', { p_id: id, p_before: p.said[0]?.n ?? null, p_known: await faces.known() }); await take({ people: r.people });
  const now = post(id); if (now) { const had = new Set(now.said.map((c) => c.id)); posts.set(id, { ...now, said: [...r.said.filter((c) => !had.has(c.id)), ...now.said] }); tell('post', id); } return r.said.length;
}
const forget = (id) => { posts.delete(id); tell('gone', id); };
export const load = async (id) => { try { return (await take(await rpc('moment', { p_id: id, p_known: await faces.known() })))[0]; } catch (e) { if (e.code === 'LINK_NOT_FOUND' && posts.has(id)) forget(id); throw e; } };
export const page = async (o) => { const r = await rpc('moments', { p_opts: o, p_known: await faces.known() }); return { ...r, posts: await take(r) }; };

// ---------- 會改東西的 ----------
/** 先照按下去的樣子顯示，伺服器不答應就變回來 */
async function early(id, next, call) {
  const old = post(id); if (old && next) { posts.set(id, { ...old, ...next(old) }); tell('post', id); }
  try { return (await take(await call()))[0]; } catch (e) { if (old && next && posts.has(id)) { posts.set(id, old); tell('post', id); } if (e.code === 'LINK_NOT_FOUND') forget(id); throw e; }
}
const swap = (list, was, now) => { const m = pid(), out = list.map((x) => (x.k === was ? { ...x, n: x.n - 1, who: x.who.filter((i) => i !== m) } : x)).filter((x) => x.n > 0); if (!now) return out; const hit = out.find((x) => x.k === now); return hit ? out.map((x) => (x === hit ? { ...x, n: x.n + 1, who: [...x.who, m] } : x)) : [...out, { k: now, n: 1, who: [m] }]; };
export const react = (id, kind) => early(id, (p) => ({ mine: kind, reacts: swap(p.reacts, p.mine, kind) }), () => rpc('moment_react', { p_id: id, p_kind: kind }));
export const vote = (id, picks) => early(id, null, () => rpc('moment_vote', { p_id: id, p_picks: picks }));
export const say = (id, key, text, reply) => early(id, null, () => rpc('moment_say', { p_moment: id, p_id: key, p_text: text, p_reply: reply || null }));
export async function unsay(id, comment, back = false) { const r = await rpc('moment_unsay', { p_id: comment, p_back: back }); if (r.post) await take(r); else if (post(id)) await load(id).catch(() => {}); }
export const edit = (id, patch) => early(id, null, () => rpc('moment_edit', { p_id: id, p_patch: patch }));
/** key 由寫的那一頁拿著：斷線再按一次還是同一則 */
export async function publish(key, data) { const r = await rpc('moment_post', { p_id: key, p_data: data }), [p] = await take(r); tell('new', p.id); return { post: p, reach: r.reach }; }
export async function drop(id) { await rpc('moment_drop', { p_id: id }); forget(id); }
/** 看得到的人變了（不看誰、開放給誰）：動態流重新讀一次 */
export const shake = () => tell('shake');
export async function undrop(id) { await rpc('moment_drop', { p_id: id, p_back: true }); const p = await load(id); tell('new', id); return p; }

// ---------- 紅點 ----------
let count = { notes: 0, fresh: false };
export const counts = () => (mine(), count);
export async function recount() { const who = uid(), r = await maybe(rpc('moment_badge'), null); if (r && who === uid() && (r.notes !== count.notes || r.fresh !== count.fresh)) { count = r; tell('count'); } return count; }
export const seen = (what) => { const next = { ...count, ...(what === 'notes' ? { notes: 0 } : { fresh: false }) }; if (next.notes !== count.notes || next.fresh !== count.fresh) { count = next; tell('count'); } };

// ---------- 我的設定：prefs 的 moments ----------
/** { who, tags, people } 預設給誰看；days 只顯示最近幾天（null 全部）；strangers 陌生人能不能看公開的 */
export const rules = () => ({ who: 'friends', tags: [], people: [], days: null, strangers: true, ...(prefs.peek('moments') || {}) });
export const setRules = (patch) => prefs.set('moments', { ...rules(), ...patch }, 0);
export { uuid, cache };
