// 上鎖的本子。鎖是把內容遮起來（清單、搜尋、今日、芝芝都看不到），不是加密；密碼只留雜湊在這台裝置，和上鎖的空間用同一套。
import { signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { setPin, checkPin, dropPin, hasPin } from '../spaces/guard.mjs';

const opened = signal(new Set());
export const isShut = (book) => !!book?.lock && !opened.value.has(book.id);
export const openBook = (id) => { opened.value = new Set([...opened.peek(), id]); };
export const shutBook = (id) => { opened.value = new Set([...opened.peek()].filter((x) => x !== id)); };
export const shutAll = () => { if (opened.peek().size) opened.value = new Set(); };
/** 上鎖或打開鎖時，裡面每一頁都要跟著標成私密，別的功能才不會露出內容 */
export function markBook(id, lock) {
  store.tx(lock ? '手帳上鎖' : '手帳不再上鎖', () => { store.update(id, { lock }); for (const p of store.all('journal')) if (p.bookId === id && !!p.secret !== lock) store.update(p.id, { secret: lock }, { keepTime: true }); }, { undo: false });
}
export { setPin, checkPin, dropPin, hasPin };
