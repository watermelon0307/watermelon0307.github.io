// 查詢全部使用同一組應用與資料列權限。工具不接受外部程式碼，也不代替使用者回復或啟用版本。
import {canLeave,titleOf} from '../../core/registry.mjs';
import {toolAllows} from '../../core/app-access.mjs';
import {store} from '../../core/store.mjs';
import * as G from './lookups.mjs';

const S=title=>({type:'string',title});
const O=(properties={},required=[])=>({type:'object',properties,required});
const read=(name,title,icon,desc,params,run)=>({name,title,icon,perm:'read',keywords:'Genesis 自訂應用 '+title,desc,params,run});
const allowed=(o,ctx)=>toolAllows(o,ctx)&&(!ctx?.source||ctx.source==='user'||canLeave(o));
const current=(name,ctx)=>{
  const apps=G.apps().filter(o=>allowed(o,ctx));
  const byId=apps.find(a=>a.id===name);
  if(byId)return byId;
  const hits=apps.filter(a=>titleOf(a)===name);
  if(hits.length!==1)throw Error(hits.length?'有同名應用，請用應用編號。':'沒有可讀取的應用。');
  return hits[0];
};
const tables=(app,ctx)=>G.tablesOf(app).filter(t=>t.appId===app.id&&allowed(t,ctx));
const rows=(t,ctx)=>store.all('record').filter(o=>o.collectionId===t.id&&allowed(o,ctx));
const route=a=>'#/genesis/'+a.id;
const design=({id,title,tables,home})=>({id,title,tables:tables.map(t=>({
  title:t.title,main:t.main,fields:t.fields.map(([name,type])=>({name,type}))
})),cards:home.map(([type,,opts])=>({type,title:opts.title}))});
const app=S('應用名稱或編號'),one=O({app},['app']);
const range=n=>Math.max(0,Math.trunc(n)||0);

export const inspectTools=[
  read('search_app_templates','搜尋應用範本','search','依分類、功能與欄位搜尋可在裝置上建立的空白範本，每次 12 份。',
    O({query:S('關鍵字'),topic:S('分類'),offset:{type:'integer',title:'略過幾份',minimum:0}}),async({query,topic,offset})=>{
      const [{groupOf,matching},{IDEAS}]=await Promise.all([import('./library.mjs'),import('./ideas.mjs')]);
      const list=matching(IDEAS,String(query||'').slice(0,120),String(topic||''));
      const data=list.slice(range(offset),range(offset)+12).map(i=>({id:i.id,title:i.title,topic:groupOf(i),desc:i.desc}));
      return {message:'符合 '+list.length+' 份。'+data.map(i=>i.title).join('、'),data,total:list.length,open:'#/genesis'};
    }),
  read('preview_app_template','預覽應用範本','app-window','用範本名稱或編號看資料表、欄位和首頁卡片，並提供設計頁。',O({template:S('範本名稱或編號')},['template']),async({template})=>{
    const {IDEAS}=await import('./ideas.mjs');
    const i=IDEAS.find(x=>x.id===template||x.title===template);
    if(!i)throw Error('找不到這份範本。');
    return {message:i.title+' · '+i.desc,data:design(i),open:'#/genesis?use='+encodeURIComponent(i.id)};
  }),
  read('validate_app_idea','隔離測試應用想法','shield-check','先在裝置產生設計，在隔離的空白環境檢查新增、搜尋、編輯、刪除及關聯。測試後不會安裝。',O({idea:S('想法與欄位')},['idea']),async({idea},ctx)=>{
    const text=String(idea||'').trim().slice(0,600);
    if(!text)throw Error('請說明想做的應用。');
    const {clean,byRules}=await import('./plan.mjs');
    const p=clean(byRules(text));
    const {preflight}=await import('./trial.mjs');
    const result=await preflight(p,ctx?.signal);
    return {message:'「'+p.title+'」的 '+result.tables+' 份表格、'+result.cards+' 張卡片通過測試。',data:{...design(p),tested:result},open:'#/genesis?idea='+encodeURIComponent(text)};
  }),
  read('inspect_app_versions','查詢應用版本','history','列出啟用的應用設計版本時間與資料表數，回復需要在應用內操作。',one,async({app},ctx)=>{
    const a=current(app,ctx);
    const data=(a.designHistory||[]).map(({at,manual,design})=>({at,manual,tables:design.tables.length,cards:design.app.cards?.length||0}));
    return {message:titleOf(a)+' 已保存 '+data.length+' 個版本。',data,open:route(a)};
  }),
  read('inspect_app_schema','查看應用關聯','list-tree','查看應用中資料表、關聯方向、單選多選及版面，不顯示資料列。',one,async({app},ctx)=>{
    const a=current(app,ctx),available=tables(a,ctx);
    const data=available.map(t=>({id:t.id,title:titleOf(t),views:t.views.map(v=>v.type),
      relations:t.fields.flatMap(f=>{
        const to=available.find(c=>c.id===f.relation?.collectionId);
        return to?[{name:f.name,target:titleOf(to),many:f.relation.many!==false}]:[];
      })
    }));
    return {message:titleOf(a)+' 有 '+data.length+' 份表格。',data,open:route(a)};
  }),
  read('summarize_app','統計應用資料','chart-column','計算每份表格可讀筆數與勾選進度，數字欄分別統計總和、平均值、最小值和最大值。排除空值、公式及關聯。',one,async({app},ctx)=>{
    const a=current(app,ctx);
    const data=tables(a,ctx).map(t=>{
      const list=rows(t,ctx),stats=[];
      for(const f of t.fields){
        if(f.type==='check')stats.push({field:f.name,done:list.filter(o=>o.props?.[f.id]===true).length});
        if(!['number','currency','duration','rating','percent'].includes(f.type))continue;
        let n=0,sum=0,min=Infinity,max=-Infinity;
        for(const r of list){
          const v=r.props?.[f.id];if(!Number.isFinite(v))continue;
          n++;sum+=v;min=Math.min(min,v);max=Math.max(max,v);
        }
        if(n&&Number.isFinite(sum))stats.push({field:f.name,type:f.type,currency:f.currency,n,min,max,
          sum:+sum.toFixed(6),average:+(sum/n).toFixed(6)});
      }
      return {title:titleOf(t),count:list.length,stats};
    });
    return {message:data.map(t=>t.title+' '+t.count+' 筆').join('、')||'還沒有資料。',data,open:route(a)};
  })
];
