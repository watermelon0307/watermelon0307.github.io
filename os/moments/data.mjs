// 真人朋友圈的資料：時間線、限時動態、通知、讚與留言。畫面都從這裡拿，也都從這裡改。
//
// 一定要成立的事：
// · 好友寫的內容只留在這台裝置的小快取（warmth.acct.social.*）與記憶體：不進 warmth.moments（那一份會上傳雲端存檔）、不給 AI。
// · 誰看得到由伺服器決定。這裡拿到什麼就畫什麼，不猜「還有別人」。
// · 先改畫面再送出；失敗就改回來，並把錯誤丟給畫面說明。
import { rpc, maybe, cache, watch, uuid, pid, uid } from '../social/net.mjs';
import { faces, mediaURL } from '../social/media.mjs';
import { contacts } from '../social/share.mjs';

const store = cache('moments', 900000);
const subs = new Set();
/** 現在知道的全部。ids 是時間線的順序（新到舊）；state：idle｜ok｜old（只有上次的）｜missing（伺服器還沒有）｜out（沒登入） */
export const S = { state: 'idle', people: new Map(), rows: new Map(), ids: [], next: null, stories: [], badge: { notes: 0, feed: null, stories: false }, desk: null, error: null };
export const on = (fn) => { subs.add(fn); return () => subs.delete(fn); };
let telling = 0;
const tell = () => { if (telling) return; telling = 1; queueMicrotask(() => { telling = 0; for (const f of [...subs]) { try { f(); } catch (e) { console.warn('[moments]', e); } } }); };
/** 一個人：{ id, nickname, remark, avatar }；不認得的給一個空的，畫面會寫「旅人」 */
export const who = (id) => S.people.get(id) || { id };
/** 我的編號。離線打開、還沒問到名片時用上次記下來的，才不會把自己的動態當成別人的 */
export const meId = () => pid() || S.me || '';
export const mine = (m) => !!m && m.by === meId();
export const row = (id) => S.rows.get(Number(id)) || S.stories.find((x) => x.id === Number(id)) || null;

/** 其他回傳裡帶著的人（陣列或 { 編號: 人 }）也記下來，畫面才寫得出名字 */
export const meet = (people) => learn(Array.isArray(people) ? Object.fromEntries(people.map(({ id, ...p }) => [id, p])) : people);
async function learn(people) {
  const list = Object.entries(people || {}).map(([id, p]) => ({ id, ...p })); if (!list.length) return;
  const had = new Map(list.map((p) => [p.id, S.people.get(p.id)?.avatar])); await faces.fill(list);
  for (const p of list) S.people.set(p.id, { ...p, avatar: p.avatar || had.get(p.id) || '' });
}
const keep = (m) => { const old = S.rows.get(m.id); S.rows.set(m.id, { ...(old || {}), ...m, text: m.type === 'article' && !m.text && old?.text ? old.text : m.text }); return S.rows.get(m.id); };
const save = () => store.set({ rows: S.ids.slice(0, 40).map((id) => S.rows.get(id)).filter(Boolean).map((m) => (m.type === 'article' ? { ...m, text: '' } : m)), people: Object.fromEntries([...S.people].map(([k, p]) => [k, { nickname: p.nickname, remark: p.remark, face: p.face }])), next: S.next, badge: S.badge, me: meId() });

/** 先把上次的內容放出來（離線、還沒連上時也有東西看） */
export async function recall() {
  if (S.ids.length) return; const old = store.get(); if (!old || S.ids.length) return;
  S.me = old.me; await learn(old.people); if (S.ids.length) return;
  old.rows.forEach((m) => S.rows.set(m.id, m)); S.ids = old.rows.map((m) => m.id); S.badge = old.badge || S.badge; S.state = 'old'; tell();
}
// 讀到一半自己改了東西（發布、讚、留言、刪除）：回來的那一份是改之前的，放上去會把剛做的事蓋掉。改動都從 send 走，讀的人就知道要重讀
let edits = 0; const doing = new Set();
const send = (fn, args) => { edits++; const p = rpc(fn, args).finally(() => { doing.delete(p); edits++; }); doing.add(p); return p; };
const settled = () => Promise.allSettled([...doing]);
/** 最新的一頁。拿到的範圍裡少了的，就是被刪掉或不給看了 */
export async function pull(again = 0) {
  const me = uid(), known = await faces.known(); if (!pid()) await window.WarmthLink?.ready?.().catch(() => {});
  const at = edits;
  try {
    const [r, st, b] = await Promise.all([rpc('moments', { p_known: known }), maybe(rpc('moment_stories', { p_known: known }), { list: [], people: {} }), maybe(rpc('moment_badge'), S.badge), maybe(rpc('moment_desk'), null).then((x) => { S.desk = x; }).catch(() => {})]);
    if (me !== uid()) return; if ((at !== edits || doing.size) && !(again > 3)) { await settled(); return pull((+again || 0) + 1); }
    await learn(r.people); await learn(st.people);
    const got = r.list.map(keep).map((m) => m.id), low = r.next ?? 0;
    const rest = r.next ? S.ids.filter((id) => id < low) : [];
    S.ids.filter((id) => !got.includes(id) && !rest.includes(id)).forEach((id) => S.rows.delete(id));
    S.ids = [...got, ...rest]; if (!rest.length) S.next = r.next;
    S.stories = st.list; S.badge = b; S.state = 'ok'; S.error = null; save(); tell();
  } catch (e) {
    if (me !== uid()) return; S.error = e; S.state = e.code === 'MISSING' ? 'missing' : e.code === 'AUTH' || e.code === 'LINK_AUTH' ? 'out' : S.ids.length ? 'old' : 'idle'; tell(); throw e;
  }
}
let paging = null;
export function more() {
  if (!S.next || paging) return paging || Promise.resolve();
  return (paging = (async () => { const r = await rpc('moments', { p_before: S.next, p_known: await faces.known() }); await learn(r.people); const got = r.list.map(keep).map((m) => m.id).filter((id) => !S.ids.includes(id)); S.ids.push(...got); S.next = r.next; tell(); })().finally(() => { paging = null; }));
}
let watcher = null;
/** 開始盯著（朋友圈開著的時候）；回傳停止 */
export function start() {
  let live = true; recall().then(() => { if (live && !watcher) watcher = watch(['moment', 'friends', 'contacts'], pull, { first: true }); });
  return () => { live = false; watcher?.stop(); watcher = null; };
}
export const soon = () => (watcher ? watcher.now() : pull().catch(() => {}));

// ---------- 某個人的、單則、收藏、過期的、通知 ----------
const page = async (r) => { await learn(r.people); return { ...r, list: r.list.map((m) => (m.lost ? m : keep(m))) }; };
export const of = async (user, before) => page(await rpc('moments', { p_who: user, p_before: before ?? null, p_known: await faces.known() }));
export const kept = async (before) => page(await rpc('moment_kept', { p_before: before ?? null, p_known: await faces.known() }));
export const old = async (before) => { const r = await rpc('moment_old', { p_before: before ?? null }); await learn(r.people); return r; };
export async function one(id, msg, again) { const known = await faces.known(), at = edits, r = await rpc('moment', { p_id: Number(id), p_msg: msg ?? null, p_known: known }); if (at !== edits && !again) { await settled(); return one(id, msg, true); } await learn(r.people); const { people, ...m } = r; keep(m); tell(); return S.rows.get(m.id); }
export async function notes(before) { const r = await rpc('moment_notes', { p_before: before ?? null, p_known: await faces.known() }); await learn(r.people); return r; }
export async function views(id) { const r = await rpc('moment_views', { p_id: id, p_known: await faces.known() }); await learn(r.people); return r.list; }
export async function read(feed, note) { if (note != null) S.badge = { ...S.badge, notes: 0 }; if (feed != null) S.badge = { ...S.badge, feed: null }; tell(); await maybe(send('moment_read', { p_feed: feed ?? null, p_note: note ?? null }), null).catch(() => {}); }
export function seen(ids) { const fresh = S.stories.filter((x) => ids.includes(x.id) && !x.seen); if (!fresh.length) return; fresh.forEach((x) => { x.seen = true; }); S.badge = { ...S.badge, stories: S.stories.some((x) => !x.seen) }; tell(); send('moment_seen', { p_ids: fresh.map((x) => x.id) }).catch(() => {}); }

// ---------- 改變 ----------
const both = (id, fn) => { const m = S.rows.get(id); if (m) S.rows.set(id, { ...m, ...fn(m) }); S.stories = S.stories.map((x) => (x.id === id ? { ...x, ...fn(x) } : x)); tell(); };
export async function like(id, onNow) {
  const m = row(id); if (!m) return; const me = meId(), was = { liked: m.liked, likes: m.likes }, want = onNow ?? !m.liked;
  both(id, (x) => ({ liked: want, likes: want ? [...x.likes.filter((k) => k !== me), me] : x.likes.filter((k) => k !== me) }));
  try { const r = await send('moment_like', { p_id: id, p_on: want }); both(id, () => ({ liked: r.liked, likes: r.likes })); } catch (e) { both(id, () => was); throw e; }
}
/** 留言。to＝回覆哪一則留言（編號） */
export async function say(id, text, to) {
  const tmp = -Date.now(), src = row(id)?.comments.find((c) => c.id === to), key = uuid();
  both(id, (x) => ({ comments: [...x.comments, { id: tmp, by: meId(), to: src && src.by !== meId() ? src.by : undefined, text, at: new Date().toISOString(), wait: true }] }));
  try { const c = await send('moment_say', { p_id: id, p_text: text, p_to: to ?? null, p_key: key }); both(id, (x) => ({ comments: x.comments.filter((y) => y.id !== c.id).map((y) => (y.id === tmp ? c : y)) })); return c; } catch (e) { both(id, (x) => ({ comments: x.comments.filter((y) => y.id !== tmp) })); throw e; }
}
export async function unsay(id, comment) { const was = row(id)?.comments; both(id, (x) => ({ comments: x.comments.filter((y) => y.id !== comment) })); try { await send('moment_unsay', { p_comment: comment }); } catch (e) { if (was) both(id, () => ({ comments: was })); throw e; } }
export async function keepIt(id, yes) { both(id, () => ({ kept: yes })); try { await send('moment_keep', { p_id: id, p_on: yes }); } catch (e) { both(id, () => ({ kept: !yes })); throw e; } }
const lift = (id) => { S.ids = S.ids.filter((x) => x !== id); S.stories = S.stories.filter((x) => x.id !== id); tell(); };
export async function hide(id, yes = true) { await send('moment_hide', { p_id: id, p_on: yes }); if (yes) lift(id); else await pull(); }
export async function drop(id, back = false) { await send('moment_drop', { p_id: id, p_back: back }); if (back) await pull(); else { lift(id); save(); } }
export async function report(id, reason, note, comment) { await send('moment_report', { p_id: id, p_reason: reason, p_note: note || '', p_comment: comment ?? null }); if (comment) both(id, (x) => ({ comments: x.comments.filter((y) => y.id !== comment) })); else lift(id); }
/** 發布。key 讓斷線重送不會變兩則 */
export async function post(p) { const m = await send('moment_post', { p }); await self(); if (m.until) S.stories = [...S.stories.filter((x) => x.id !== m.id), { ...m, seen: true }]; else { keep(m); S.ids = [m.id, ...S.ids.filter((x) => x !== m.id)]; } save(); tell(); return m; }
export async function edit(id, p) { const m = await send('moment_edit', { p_id: id, p }); keep(m); save(); tell(); return m; }
/** 會改到一則動態的其他動作（投票、回答…）：伺服器回傳那一則，直接換上。put=false＝回傳的不是動態 */
export async function call(fn, args, put = true) { const r = await (/^joints?$/.test(fn) ? rpc : send)(fn, args); if (!put || !r?.id || !r.type) return r; await learn(r.people); const { people, ...m } = r; keep(m); save(); tell(); return S.rows.get(m.id); }
export const url = (f) => mediaURL(f.id);
async function self() { const me = window.WarmthLink?.me?.(); if (me && !S.people.get(me.id)) S.people.set(me.id, { id: me.id, nickname: me.nickname, remark: '', avatar: me.avatar || '' }); }

// ---------- 誰看得到 ----------
/** 我的好友與標籤；allow＝已經開放他看我的動態 */
export async function circle(paint) {
  const shape = (c) => ({ friends: c.friends, tags: c.tags, allow: new Set(c.friends.filter((f) => f.see_me).map((f) => f.id)) });
  return shape(await contacts(paint && ((c) => paint(shape(c)))));
}
export async function allow(add, off = []) { await rpc('moment_allow', { p_on: add, p_off: off }); }
/** 這個範圍實際上有哪些好友看得到；wait＝指定了、但還沒開放的 */
export function reach(aim, c) {
  if (!c) return { see: [], wait: [] };
  if (aim.see === 'private') return { see: [], wait: [] };
  const ids = new Set(aim.see_ids || []), hit = (f) => ids.has(f.id) || f.tags.some((t) => ids.has(t));
  const want = c.friends.filter((f) => (aim.see === 'picked' || aim.see === 'tags' ? hit(f) : aim.see === 'except' ? !hit(f) : true));
  if (aim.see === 'public') return { see: want, wait: [] };
  return { see: want.filter((f) => c.allow.has(f.id)), wait: want.filter((f) => !c.allow.has(f.id)) };
}
export const SEE = { public: '公開', friends: '好友', tags: '指定標籤', picked: '指定好友', except: '部分好友', private: '僅自己可見' };
