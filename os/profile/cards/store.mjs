// 我的名片：這台裝置上留一份，畫面先有東西再更新。新的、存檔、刪除、代碼都從這裡走，每個畫面看到的才會一樣。
// 沒存到雲端的修改放在 prefs 的 draft:card:<編號>（連不上的時候才有），下次打開清單會補存。
import { rpc, cache, fresh, prefs, uuid, me } from '../../social/net.mjs';
import { KINDS, LIMIT, purposeOf } from './words.mjs';

const box = cache('cards', 500000), DRAFT = 'draft:card:';
/** 名片上印得出來的部分；誰看得到、代碼、主名片另外存 */
export const BODY = ['purpose', 'title', 'alt', 'line', 'template', 'ink', 'fields', 'photo', 'crop'];
export const bodyOf = (c) => Object.fromEntries(BODY.map((k) => [k, c[k] ?? null]));
export const same = (a, b) => JSON.stringify(bodyOf(a)) === JSON.stringify(bodyOf(b));

export const draftOf = (id) => prefs.peek(DRAFT + id);
export const setDraft = (id, v) => { if (v || draftOf(id)) prefs.set(DRAFT + id, v, 2500); };
/** 還沒存到的修改蓋上去；離線時做的新名片（ver 是 0）接在最後，才不會看起來像不見了 */
const lay = (d) => d && { ...d, cards: [...d.cards.map((c) => { const x = draftOf(c.id); return x ? { ...c, ...x.body } : c; }), ...Object.entries(prefs.list(DRAFT)).filter(([k, x]) => !x.ver && !d.cards.some((c) => c.id === k.slice(DRAFT.length))).map(([k, x]) => ({ ...start(x.body.purpose), ...x.body, id: k.slice(DRAFT.length) }))] };

/** 剛剛存的新名片：回到清單時停在那一張 */
export const last = { id: '' };
/** 上次的清單（馬上有） */
export const peek = () => lay(box.get());
export const load = (paint = () => {}) => fresh(box, () => rpc('cards'), (d, old, e) => paint(lay(d), old, e)).then(lay);
/** 一張改了：清單裡的那一張跟著換。at 是新的一張要排在哪一張後面 */
export function put(card, at) {
  const d = box.get() || { cards: [], max: 20, keeping: 0 }, i = d.cards.findIndex((c) => c.id === card.id), j = d.cards.findIndex((c) => c.id === at);
  if (card.main) d.cards.forEach((c) => { c.main = false; });
  if (i >= 0) d.cards[i] = card; else d.cards.splice(j < 0 ? d.cards.length : j + 1, 0, card);
  box.set(d); return card;
}

/** 新的一張，還沒存：名字和一句話先用自己的資料，其他欄位空著等人填 */
export function start(purpose) {
  const p = me(), T = purposeOf(purpose), cut = (t, n) => [...String(t || '')].slice(0, n).join('');
  return { id: uuid(), purpose, title: cut(p?.nickname, LIMIT.name), alt: '', line: cut(p?.sign, LIMIT.line), template: T.look[0], ink: T.look[1], fields: T.fields.map(([k, l]) => ({ k, l, v: structuredClone(KINDS[k][2]) })), photo: null, crop: {}, code: null, at: new Date().toISOString(), mine: true, who: 'friends', tags: [], people: [], main: false, keeps: 0, ver: 0 };
}
/** 存一張：patch 是要改的部分；ver 有給就會檢查別的裝置有沒有先改過（錯誤代碼 LINK_STALE） */
export const save = async (id, patch, ver) => put(await rpc('card_save', { p_id: id, p_data: patch, ...(ver ? { p_ver: ver } : {}) }), patch.after);
export const twin = (c) => save(uuid(), { ...bodyOf(c), after: c.id });
export async function drop(id) {
  const r = await rpc('card_drop', { p_id: id }), d = box.get(); setDraft(id, null);
  if (d) { d.cards = d.cards.filter((c) => c.id !== id); if (r.main) d.cards.forEach((c) => { c.main = c.id === r.main; }); box.set(d); }
}
export const restore = async (id) => { await rpc('card_restore', { p_id: id }); return load(); };
/** on 打開、new 換一組、off 關掉 */
export const code = async (id, action) => put(await rpc('card_code', { p_id: id, p_action: action }));

/** 正在編輯的那一張自己會存，補存的時候跳過 */
export const editing = new Set();
/** 上次沒存到雲端的補存。跟別的裝置衝突的留著，打開那一張的時候再問 */
export async function catchUp() {
  for (const [k, x] of Object.entries(prefs.list(DRAFT))) { const id = k.slice(DRAFT.length); if (editing.has(id)) continue; try { await save(id, { ...x.body, done: true }, x.ver); setDraft(id, null); } catch (e) { if (e.code === 'LINK_NOT_FOUND') setDraft(id, null); if (e.code === 'NET') return; } }
}
addEventListener('online', () => { catchUp().catch(() => {}); });
