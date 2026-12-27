import { canLeave, canShareWithAI } from '../../core/registry.mjs';
export const visible=(o,ctx)=>!!o&&!o.deletedAt&&!o.archived&&!o.secret&&!o.locked&&
  (ctx?.source!=='ai'||o.builtin||(ctx.local?canLeave(o):canShareWithAI(o,ctx.grants)));
export function target(o,ctx){
  if(!visible(o,ctx))throw Error('目前無法存取這筆紀錄。');
  return o;
}
export function result(rows,path,describe){
  const data=rows.slice(0,50);
  return {message:data.length?data.slice(0,12).map(describe).join('\n')+(rows.length>12?`\n另有 ${rows.length-12} 筆`:''):'沒有符合的紀錄。',data,open:path};
}
