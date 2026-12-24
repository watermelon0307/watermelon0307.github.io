// 剛刪掉的：伺服器會留三十天，但它只說「這個不在了」，所以刪的時候在這台裝置上記一下是什麼，之後還能放回來。
// 共享筆記、檔案庫都用。一筆：{ i:編號, t:名字, n:連底下的一共幾個, at, …自己要記的 }
import { cache } from '../../social/net.mjs';

const DAYS = 30 * 864e5;
export function bin(app) {
  const c = cache('mini.bin.' + app.key + '.' + app.room.id), read = () => (c.get() || []).filter((x) => Date.now() - x.at < DAYS && !app.store.get(x.i));
  return {
    list: read,
    add(...xs) { const ids = new Set(xs.map((x) => x.i)); c.set([...xs.map((x) => ({ ...x, at: Date.now() })), ...read().filter((x) => !ids.has(x.i))].slice(0, 120)); },
    forget(...ids) { c.set(read().filter((x) => !ids.includes(x.i))); },
    /** 放回來。已經超過三十天、或別人清掉了，就從清單拿掉並說明 */
    async back(id) { try { await app.store.restore(id); } catch (e) { if (e.code === 'LINK_GONE') this.forget(id); throw e; } if (!app.store.get(id)) { this.forget(id); throw new Error('這個已經清掉了，放不回來。'); } this.forget(id); }
  };
}
