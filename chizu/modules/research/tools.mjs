import {localOnly} from '../../ai/providers.mjs';
import {today} from '../../core/time.mjs';
import {result} from '../living/util.mjs';
import {origin,evidence,topicTitle,excerpts,cite,documentText,matrix} from './model.mjs';
import {list,current,create,addSources,putQuote} from './data.mjs';

const path='#/research/';
const find=(d,id)=>d.sources.find(x=>x.id===id);
function change(name,a,ctx){
  if(name==='research_create'){
    const title=topicTitle(a.question);
    return {label:title,apply:()=>create(title)};
  }
  if(name==='research_search'){
    if(localOnly())throw Error('純本機模式已關閉網路搜尋。');
    if(!a.query.trim()||a.query.length>180)throw Error('請填寫簡短搜尋詞。');
    return {label:'送到中文維基百科、Crossref 的搜尋詞「'+a.query+'」'};
  }
  const d=current(a.id,null,ctx);
  if(name==='research_add_source'){
    const row=origin(a,'preview',today());
    return {label:[d.title,row.title,row.url,row.author,row.text.slice(0,240)].filter(Boolean).join('\n'),apply:()=>{addSources(d,[row],ctx);return d;}};
  }
  const s=find(d,a.sid),quote=evidence(s,a,'preview');
  return {label:[d.title,s.title,quote.topic,quote.stance,quote.quote,quote.note].join('\n'),apply:()=>{putQuote(d,a.sid,a,null,ctx);return d;}};
}
export const preview=(name,a,ctx)=>({text:name==='research_search'?'只搜尋公開資料':'更新研究',items:[{title:change(name,a,ctx).label,icon:'flask'}]});
export async function run(name,a,ctx){
  if(name==='research_search'){
    change(name,a,ctx);
    const {discover}=await import('./catalog.mjs');
    const {rows,failed}=await discover(['wiki','crossref'],a.query,ctx?.signal);
    const data=rows.map(s=>({...s,text:s.text.slice(0,480)}));
    const titles=rows.map((r,i)=>`[${i+1}] ${r.title} · ${r.format} ${r.url}`).join('\n');
    return {message:(titles||'沒有找到資料。')+(failed.length?'\n暫時無法讀取 '+failed.join('、'):''),data,open:'#/research'};
  }
  if(name==='research_list'){
    const q=String(a.query||'').trim().toLowerCase();
    return result(list(ctx).filter(x=>x.title.toLowerCase().includes(q)).map(x=>({id:x.id,title:x.title,sources:x.sources.length,evidence:x.evidence.length})),
      '#/research',x=>x.title+' · '+x.sources+' 份來源');
  }
  if(['research_create','research_add_source','research_add_quote'].includes(name)){
    const d=change(name,a,ctx).apply();
    return {message:'已儲存到「'+d.title+'」',ids:[d.id],open:path+d.id};
  }
  const d=current(a.id,null,ctx),open=path+d.id;
  if(name==='research_sources')return result(d.sources.map(s=>({sid:s.id,title:s.title,textLength:s.text.length,url:s.url,citation:cite(s)})),open,x=>x.citation);
  if(name==='research_find'){
    if(!a.query.trim())throw Error('請填寫關鍵字。');
    return result(d.sources.flatMap(s=>excerpts(s.text,a.query,220,3).map(quote=>({sid:s.id,title:s.title,quote}))),open,x=>x.title+' · '+x.quote);
  }
  if(name==='research_matrix')return result(matrix(d).flatMap(g=>g.rows),open+'?tab=compare',x=>x.topic+' · '+x.stance+' ['+x.index+'] '+x.quote);
  return {message:documentText(d).slice(0,12000),open:open+'?tab=report'};
}
