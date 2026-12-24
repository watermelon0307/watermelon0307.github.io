// 打字：字先留在手邊，停一下、點到別處、離開這一頁才存。沒存到（沒有網路）就留在這台裝置，有網路了、或下次打開再存。
//   const t = typing(v, { key: () => 'table.typed.' + id, now: () => 現在的那一筆, old: (k, 那一筆) => 原本的字, like: (k, 原本的字) => 那時候的樣子,
//                         save: async (k, 字, 開始打的時候的樣子) => 沒存到回 false })
//   t.text(k, 原本的字)　t.type(k, 字)　t.flush(k)　t.all()　換到另一筆之後 t.load()
import { cache } from '../../social/net.mjs';

export function typing(v, { key, now, old, like, save, wait = 1500 }) {
  const texts = new Map(), base = new Map(), timers = new Map(), later = (k) => { clearTimeout(timers.get(k)); timers.set(k, setTimeout(() => flush(k), wait)); };
  async function flush(k) {
    clearTimeout(timers.get(k)); if (!texts.has(k)) return; const t = texts.get(k), was = base.get(k), at = key(), box = cache(at); texts.delete(k); base.delete(k);
    const ok = await save(k, t, was), m = { ...box.get() };
    if (ok !== false) { if (k in m) { delete m[k]; if (Object.keys(m).length) box.set(m); else box.drop(); } return; }
    box.set({ ...m, [k]: { t, o: old(k, was) ?? null } }); if (v.alive && at === key() && !texts.has(k)) { texts.set(k, t); base.set(k, was); v.redraw(); }
  }
  const all = () => { for (const k of [...texts.keys()]) flush(k); };
  /** 上次沒存到的字放回來。記得那時候原本寫什麼：這段時間別人改過的話，存的時候兩個都會拿出來看 */
  function load() {
    timers.forEach((t) => clearTimeout(t)); texts.clear(); base.clear(); const box = cache(key()), m = box.get(); if (!m) return; if (!now()) { box.drop(); return; }
    for (const [k, x] of Object.entries(m)) { texts.set(k, x.t); base.set(k, like(k, x.o)); later(k); }
  }
  addEventListener('online', all); v.on(() => { removeEventListener('online', all); all(); }); v.onHide(all); load();
  return { text: (k, o) => texts.get(k) ?? o, type(k, t) { if (!texts.has(k)) base.set(k, now()); texts.set(k, t); later(k); }, flush, all, load };
}
/** 輸入法正在選字：這時候的換行鍵是選字，不是送出（Safari 選完字的那一下只剩 keyCode 229 看得出來） */
export const composing = (e) => e.isComposing || e.keyCode === 229;
export const entered = (e) => e.key === 'Enter' && !composing(e);
/** 兩個人改到同一格：另一份是誰寫的。editor 是最後動過這一筆的人，不一定就是改這一格的人，確定才寫名字。from：我開始改那時候的 ver，不知道就 -1 */
export const writer = ({ room, me }, item, from) => (item.ver === from + 1 && item.editor !== me ? room.nameOf(item.editor) : room.direct ? room.nameOf(room.others[0]?.id) : '別人');
