import { defineModule, titleOf, kindInfo, routeOf } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { fmtRelDay, dateOf } from '../../core/time.mjs';
import { go } from '../../core/router.mjs';

import { dead as visible } from './data.mjs';
// 私人紀錄由各模組自己管理復原和權限。
const dead = () => visible().filter(o=>!o.secret&&!kindInfo(o.kind).private), find = (q) => { const s = String(q || '').trim().toLowerCase(); return s ? dead().filter((o) => o.id === q || titleOf(o).toLowerCase().includes(s)) : []; };
export default defineModule({
  id: 'trash', name: '垃圾桶', en: 'Trash', icon: 'trash', group: 'system', order: 6, required: true, base: import.meta.url, desc: '刪掉的東西先放在這裡', keywords: '刪除 回收站',
  tools: [
    { name: 'list_trash', title: '看垃圾桶', perm: 'read', keywords: '刪掉的 找回', desc: '列出垃圾桶裡的東西，可以用關鍵字找。', params: { type: 'object', properties: { query: { type: 'string', title: '關鍵字' } } }, match: (t) => (/(垃圾桶(裡|裡面)?(有什麼|有哪些)|(剛|剛剛|最近)?刪(了|掉)(什麼|哪些))/.test(t) ? { args: {}, score: 0.94 } : null),
      run({ query }) { const l = (query ? find(query) : dead()).slice(0, 40); return { message: l.length ? `垃圾桶裡有：\n${l.slice(0, 12).map((o) => `- ${kindInfo(o.kind).name}：${titleOf(o)}（${fmtRelDay(dateOf(o.deletedAt))}刪的）`).join('\n')}${l.length > 12 ? `\n還有 ${l.length - 12} 樣` : ''}` : query ? `垃圾桶裡沒有「${query}」` : '垃圾桶是空的', data: l.map((o) => ({ id: o.id, 種類: kindInfo(o.kind).name, 標題: titleOf(o), 刪除時間: o.deletedAt })), open: '#/trash' }; } },
    { name: 'restore_from_trash', title: '從垃圾桶放回', icon: 'undo-2', perm: 'create', keywords: '救回 找回 還原', desc: '把刪掉的東西放回原本的地方。', params: { type: 'object', properties: { target: { type: 'string', title: '哪一個', description: '名字或編號' } }, required: ['target'] }, brief: (a) => titleOf(find(a.target)[0]) || a.target,
      match(t) { const m = /^(?:幫我)?(?:把)?「?(.+?)」?(?:從垃圾桶)?(?:救回來|找回來|放回來|撿回來)[。.]?$/.exec(t.trim()); return m && find(m[1])[0] ? { args: { target: find(m[1])[0].id }, score: 0.95 } : null; },
      run({ target }) { const o = find(target)[0]; if (!o) throw new Error(`垃圾桶裡沒有「${target}」`); store.restore([o.id]); return { message: `「${titleOf(o)}」放回去了`, ids: [o.id], open: routeOf(o) }; } }
  ],
  commands: [{ id: 'trash.open', title: '垃圾桶', icon: 'trash', keywords: '刪掉 找回 救回 復原', run: () => go('#/trash') }],
  onBoot() { setTimeout(() => import('./data.mjs').then((d) => d.auto()), 20000); }
});
