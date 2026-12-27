import { canShareWithAI, canLeave } from '../../core/registry.mjs';
import { today } from '../../core/time.mjs';
import { snapshot } from '../../core/versions.mjs';
import { findWork, works, saveWork, removeWork } from './data.mjs';
import { normalize, selectWorks, fields, stateOf, typeOf } from './model.mjs';

function allowed(o, ctx) {
  if (ctx.source !== 'ai') return true;
  return ctx.local ? canLeave(o) : canShareWithAI(o, ctx.grants);
}
// 同名作品只在單位能唯一辨識時才配對，避免把改編影集的進度寫回原作。
export function matchProgress(title, progress, unit) {
  const found = works().filter(o => canLeave(o) && o.title === title.trim() && typeOf(o.props.media).unit === unit);
  if (found.length !== 1) return null;
  return { args: { id: found[0].id, progress }, score: 0.99 };
}
function target(id, ctx) {
  const o = findWork(id);
  if (!allowed(o, ctx)) throw new Error('請先允許芝芝讀取這部作品');
  return o;
}
const value = (o, k) => {
  if (k === 'title') return o.title;
  if (k === 'tags') return o.tags.join('、');
  const v = o.props[k];
  if (k === 'media') return typeOf(v).label;
  if (k === 'status') return stateOf(v).label;
  if (k === 'favorite') return v ? '是' : '否';
  return String(v ?? '');
};
// 只接受登錄過的欄位，不能從工具傳入封面識別碼或改變資料歸屬。
const patchOf = args => Object.fromEntries(fields.filter(f => f.id !== 'finished' && args[f.id] != null)
  .map(f => [f.id, args[f.id]]));
export function preview(args, ctx = {}) {
  const old = target(args.id, ctx);
  if (ctx.remove) return '移到垃圾桶：' + old.title;
  const next = normalize(old, patchOf(args), today());
  return fields.map(f => ({ title: f.name, before: value(old, f.id), after: value(next, f.id) }))
    .filter(d => d.before !== d.after);
}
export async function run(action, args, ctx = {}) {
  const home = '#/collection';
  if (action === 'list') {
    const rows = selectWorks(works().filter(o => allowed(o, ctx)), args);
    return { message: '找到 ' + rows.length + ' 部作品', open: home,
      data: rows.slice(0, 50).map(({ id, title, props, tags }) => ({ id, title, tags, ...patchOf(props), finished: props.finished })) };
  }
  const old = action === 'add' ? null : target(args.id, ctx);
  if (old) await snapshot(old.id, '芝芝修改前');
  if (action === 'remove') {
    removeWork(old.id, old.version);
    return { message: '已移到垃圾桶', ids: [old.id], open: home };
  }
  const o = saveWork(old?.id, patchOf(args), old?.version);
  return { message: old ? '已更新作品' : '已加入收藏館', ids: [o.id], data: { id: o.id }, open: home + '/' + o.id };
}
