// 葉幣：完成習慣、專注、照護時長出來的小葉子，拿去換小島的裝飾、寵物的家具和衣服。
// 只在芝芝裡面用，不能換錢，也和餘溫的虹幣、真實貨幣分開算。沒做到不會扣，只有自己花掉才會少。
//   earn('habit:<id>:2026-12-25', 2, '早睡')　同一個 key 只給一次；undo('…') 取消完成時收回
import { store } from './store.mjs';
import { settings } from './settings.mjs';
import { today } from './time.mjs';

const idOf = (key) => 'leaf_' + String(key).replace(/[^\w-]/g, '_').slice(0, 80);
export const entries = () => store.all('leaf').slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
export const leaves = () => store.all('leaf').reduce((a, x) => a + (x.n || 0), 0);
export const earned = (from, to = today()) => store.where('leaf', (x) => x.n > 0 && x.date >= from && x.date <= to).reduce((a, x) => a + x.n, 0);
export function earn(key, n, why, from = '') {
  const id = idOf(key), o = store.peek(id); if (!(n > 0)) return null; if (o && !o.deletedAt) return null;
  return o ? store.update(id, { deletedAt: null, n }, { label: '得到葉幣' }) : store.create('leaf', { id, title: why, n, from, date: today() }, { label: '得到葉幣' });
}
export const takeBack = (key) => { const o = store.peek(idOf(key)); if (o && !o.deletedAt) store.remove(o.id, { label: '收回葉幣' }); };
/** 換東西。item 要整個芝芝不重複，例如 'room:lamp'、'hat:crown'、'isle:swing' */
export const owned = (item) => { const o = store.get(idOf('own:' + item)); return !!o && !o.deletedAt; };
export function buy(item, cost, name) { if (owned(item)) return true; if (leaves() < cost) return false; const id = idOf('own:' + item), o = store.peek(id); store.tx(`換了「${name}」`, () => { if (o) store.update(id, { deletedAt: null, n: -cost }); else store.create('leaf', { id, title: name, n: -cost, item, from: 'shop', date: today() }); }); return true; }
export const showLeaf = () => settings.get('leaf.on', true);
