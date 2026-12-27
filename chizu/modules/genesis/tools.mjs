// 自訂應用的工具：做一個、列出來、改一改。裡面的資料用資料庫的工具（find_records、add_records…）。
import { toolAllows } from '../../core/app-access.mjs';
import { store } from '../../core/store.mjs';
import {inspectTools} from './inspect.mjs';
import { titleOf,canLeave } from '../../core/registry.mjs';
import {apps,tablesOf} from './lookups.mjs';

const S = (title, more) => ({ type: 'string', title, ...more }), O = (properties, required) => ({ type: 'object', properties, ...(required && { required }) });
const find = (q,ctx) => { const l = apps().filter(o=>toolAllows(o,ctx,true)), t = String(q || '').trim(), hit = l.find((a) => a.id === t || titleOf(a) === t) || l.find((a) => t && titleOf(a).includes(t)) || (l.length === 1 && !t ? l[0] : null); if (!hit) throw new Error(t ? `沒有叫「${t}」的應用` : '要改哪一個應用？'); return hit; };
const say = (p) => p.tables.map((t) => `${t.title}（${[t.main, ...t.fields.map((f) => f[0])].join('、')}）`).join('；');
export const genesisTools = [
  ...inspectTools,
  { name: 'create_app', title: '做一個應用', icon: 'wand-sparkles', perm: 'create', keywords: '自訂應用 App 工具 系統 設計', desc: '照使用者的想法做一個自己的小應用：有首頁、幾份資料和常用的看法。idea 寫清楚要記什麼、要有哪些欄位，例如「記錄植物，要有品種、位置、上次澆水、照片」。', params: O({ idea: S('想法') }, ['idea']),
    match(text) { const m = /^(?:請|麻煩)?(?:芝芝[，,]?)?(?:幫我|替我)?(?:做|設計|建立?|弄)(?:一個|個)\s*(.+(?:應用|app|小工具|系統)(?:[，,。].*)?)$/is.exec(text.trim()); return m ? { args: { idea: m[1] }, score: 0.88 } : null; },
    async preview({ idea }) { const {byRules}=await import('./plan.mjs'),p=byRules(idea); return `做「${p.title}」：${say(p)}`; },
    async run({ idea },ctx={}) {
      const G=await import('./plan.mjs'),p=G.byRules(idea);
      const {preflight}=await import('./trial.mjs');
      await preflight(p,ctx.signal);
      if(ctx.source!=='user'){
        const {confirm}=await import('../../core/ui.mjs');
        const ok=await confirm({title:'啟用「'+p.title+'」？',text:'隔離測試已通過。會建立空白應用和以下欄位。\n'+say(p),ok:'啟用應用'});
        if(!ok||ctx.signal?.aborted)throw Error('已取消啟用。');
      }
      const id=G.build(p); return { message: `「${p.title}」做好了：${say(p)}`, ids: [id], open: '#/genesis/' + id }; } },
  { name: 'list_apps', title: '看自訂應用', icon: 'layout-grid', perm: 'read', keywords: '我的應用', desc: '列出使用者自己做的應用，和裡面每一份資料的欄位。', params: O({}), async run(_,ctx) { const l = apps().filter(o=>toolAllows(o,ctx)); return { message: l.length ? l.map((a) => `- ${titleOf(a)}：${tablesOf(a).filter(t=>toolAllows(t,ctx)&&(!ctx?.source||ctx.source==='user'||canLeave(t))).map(titleOf).join('、')}`).join('\n') : '還沒有自己做的應用', data: l.map((a) => ({ id: a.id, title: titleOf(a), tables: tablesOf(a).filter(t=>toolAllows(t,ctx)&&(!ctx?.source||ctx.source==='user'||canLeave(t))).map((c) => ({ id: c.id, title: titleOf(c), fields: c.fields.map((f) => f.name) })) })), open: '#/genesis' }; } },
  { name: 'change_app', title: '改應用', icon: 'pencil', perm: 'update', keywords: '加欄位 加一頁 改名', desc: '改一個自訂應用：加欄位（「加欄位：價格、照片」）、加一頁（「加一頁花費，要有金額、日期」）、改名（「改名叫貓咪日記」）。不會刪東西。', params: O({ app: S('哪一個應用'), change: S('要改什麼') }, ['change']),
    async run({ app, change },ctx) {
      const G=await import('./plan.mjs');
      if(ctx?.signal?.aborted)throw Error('已停止');
      const a = find(app,ctx), c = G.readChange(a, change); if (!c) throw new Error('看不懂要改什麼，可以說「加欄位：價格」或「加一頁花費」'); G.applyChange(a.id, c); return { message: [c.rename && `改名為「${c.rename}」`, c.table && `加了一頁「${c.table.title}」`, c.fields?.length && `「${titleOf(store.peek(c.cid))}」加了${c.fields.map((f) => f[0]).join('、')}`].filter(Boolean).join('；'), ids: [a.id], open: '#/genesis/' + a.id }; } }
];
