import { store } from '../../core/store.mjs';
import { today } from '../../core/time.mjs';
import { defaultView } from '../../views/source.mjs';
import { normalize, fields } from './model.mjs';

const home = '#/collection';
const shelves = () => store.all('collection', { archived: false }).filter(c => c.system === 'collection' && !c.locked && !c.secret);
export function works() {
  const ids = new Set(shelves().map(c => c.id));
  return store.all('record', { archived: false }).filter(o => ids.has(o.collectionId) && !o.locked && !o.secret);
}
export function findWork(id) {
  const o = works().find(r => r.id === id);
  if (!o) throw new Error('找不到這部作品，請回收藏館確認');
  return o;
}
export function saveWork(id, patch, version) {
  const old = id ? findWork(id) : null;
  if (version && old?.version !== version) throw new Error('作品已更新，請重新開啟再編輯');
  const data = normalize(old, patch, today());
  // 收藏館由多部作品共用。復原第一筆新增時，不應連帶移除後來作品的資料庫。
  const shelf = !old && (shelves()[0] || store.create('collection', {
    title: '收藏館', icon: 'books', system: 'collection', home, fields,
    views: [defaultView({ fields }), defaultView({ fields }, 'board', { group: 'status' })]
  }, { undo: false }));
  return store.tx(old ? '更新作品' : '新增作品', () => {
    if (old) return store.update(id, data);
    return store.create('record', { ...data, home, collectionId: shelf.id, order: works().length + 1 });
  });
}
export function removeWork(id, version) {
  const old = findWork(id);
  if (version && old.version !== version) throw new Error('作品已更新，請重新開啟再編輯');
  return store.remove(id, { label: '移除作品' });
}
