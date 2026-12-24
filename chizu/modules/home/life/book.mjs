// 生活七樣（廚房、衣櫃、收納盒、花園、寵物、家、旅行）共用的資料存取。
// 一種東西是一個 collection（system＝模組 id、part＝哪一種），每一筆是 record，所以資料庫、搜尋、同步、匯出都認得。
//   const foods = defineBook({ system, part, title, icon, color, home, fields, views })
//   foods.all()　foods.get(id)　foods.peek(id)　foods.add(資料, { label })　foods.save(id, 改了的欄位, { label })　foods.drop(ids)　foods.table()→資料庫頁的網址
// 讀出來是攤平的：{ id, title, …欄位, …more 裡的東西, raw }。欄位表裡有的存進 props（資料庫看得到），沒有的放 more（照顧紀錄這類一長串的）。
import { store } from '../../../core/store.mjs';

const TOP = new Set(['title', 'icon', 'color', 'cover', 'tags', 'links', 'order', 'archived', 'pinned', 'sample', 'blocks']);
const NONE = [];

export const field = (id, name, type, more) => ({ id, name, type, ...more });
export const option = (id, name, color = 'gray') => ({ id, name, color });

export function defineBook({ system, part, title, icon, color, home = '#/' + system, fields, views }) {
  const own = new Set(fields.map((f) => f.id)), flat = new WeakMap();
  let memo = { src: null, home: null, list: NONE };
  const find = () => store.all('collection').find((c) => c.system === system && c.part === part) || null;

  function read(r) {
    if (!r) return null;
    let x = flat.get(r);
    if (!x) flat.set(r, x = { ...r.more, ...r.props, id: r.id, title: r.title, icon: r.icon, color: r.color, tags: r.tags || NONE, links: r.links || NONE, order: r.order || 0, archived: r.archived, createdAt: r.createdAt, updatedAt: r.updatedAt, raw: r });
    return x;
  }
  // 選項也會長：後來多出來的種類補在後面，使用者自己改過的名字、顏色不動
  const more = (f) => { const want = fields.find((x) => x.id === f.id)?.options, lost = Array.isArray(want) && Array.isArray(f.options) ? want.filter((o) => !f.options.some((x) => x.id === o.id)) : NONE; return lost.length ? { ...f, options: [...f.options, ...lost] } : f; };
  /** 沒有就建一個；之後版本多了欄位，也補進使用者已經有的那一個。為了範例建的標成範例，清掉範例時才會一起清；自己放了東西就不算範例了 */
  function ensure(sample) {
    const c = find();
    if (!c) return store.create('collection', { title, system, part, icon, color, home, fields, views: views || [{ id: 'all', type: 'table', name: '全部' }], ...(sample && { sample: true }) }, { undo: false, label: `建立「${title}」` });
    if (c.sample && !sample) store.update(c.id, { sample: false }, { undo: false, keepTime: true });
    const have = new Set((c.fields || NONE).map((f) => f.id)), missing = fields.filter((f) => !have.has(f.id)), now = (c.fields || NONE).map(more), grown = now.some((f, i) => f !== c.fields[i]);
    return missing.length || grown ? store.update(c.id, { fields: [...now, ...missing] }, { undo: false, keepTime: true }) : c;
  }
  function split(data, old) {
    const top = {}, props = { ...old?.props }, more = { ...old?.more };
    for (const [k, v] of Object.entries(data)) { if (v === undefined || k === 'id' || k === 'raw') continue; if (TOP.has(k)) top[k] = v; else if (own.has(k)) props[k] = v; else more[k] = v; }
    return { ...top, props, more };
  }
  const mine = (r) => (r && !r.deletedAt && r.collectionId === find()?.id ? r : null);

  return {
    system, part, fields, home, find, ensure, read,
    /** 全部（不含封存）；資料沒變時回同一個陣列 */
    all() {
      const src = store.all('record', { archived: false }), id = find()?.id || null;
      if (memo.src !== src || memo.home !== id) memo = { src, home: id, list: id ? src.filter((r) => r.collectionId === id).map(read) : NONE };
      return memo.list;
    },
    get: (id) => read(mine(id ? store.get(id) : null)),
    peek: (id) => read(mine(id ? store.peek(id) : null)),
    add(data, { label, sample } = {}) {
      const c = ensure(sample);
      return read(store.create('record', { collectionId: c.id, home, ...split(data), ...(sample && { sample: true }) }, { label: label || `新增「${data.title || title}」` }));
    },
    save(id, patch, { label, merge, undo } = {}) {
      const old = store.peek(id); if (!old) return null;
      return read(store.update(id, split(patch, old), { label: label || `修改「${old.title || title}」`, merge, undo }));
    },
    drop: (ids, label) => store.remove(ids, { label: label || '刪除' }),
    table: () => '#/database/' + ensure().id
  };
}
