import {me} from '../../core/account.mjs';
import {fold} from '../../text/hans.mjs';
import {ask,library,types,sourcePath,changed,checkSnapshot} from './library.mjs';
import {excerpt,intent,passages} from './evidence.mjs';

const home='#/brain';
const describe=doc=>({id:doc.item.id,version:doc.item.version,kind:doc.type,title:doc.title.slice(0,160),...(doc.ref&&{ref:doc.ref})});
const cite=({doc,quote,paragraph,at})=>({...describe(doc),quote,paragraph,at});
const lines=rows=>rows.map(({doc,quote,paragraph},i)=>(i+1)+' · '+doc.title.slice(0,90)+' · 第 '+paragraph+' 段\n'+quote).join('\n\n');

function pointer(list,p){
  const doc=list.find(d=>d.item.id===p.id&&(d.ref||'')===(p.ref||''));
  if(!doc||p.version!==doc.item.version)throw Error(changed);
  // 摘錄編號、版本和內容必須一起相符，模型不能改寫或拼出一段未出現在查詢結果的文字。
  for(const row of passages(doc.text)){
    if(row.at>p.at)break;
    if(row.at===p.at&&row.quote===p.quote)return {...row,doc,id:doc.id};
  }
  throw Error(changed);
}
function picked(a,ctx){
  const list=library(ctx),{question:input}=intent(a.question);
  const rows=a.sources.map(ref=>pointer(list,ref)),result={input,owner:me.value.id,rows};
  checkSnapshot(result,ctx);
  return result;
}
export function preview(name,a,ctx){
  return {text:'新增一般筆記「'+a.title+'」\n'+a.question+'\n\n'+lines(picked(a,ctx).rows)};
}
export async function run(name,a,ctx={}){
  if(name==='knowledge_save'){
    const {save}=await import('./actions.mjs');
    const note=save(picked(a,ctx),a.title,[],ctx);
    return {message:'已建立附出處的筆記',data:{id:note.id},open:'#/notes/'+note.id};
  }
  const docs=library(ctx).filter(doc=>(!a.kind||doc.type===a.kind)&&(!a.ids||a.ids.includes(doc.item.id)));
  if(name==='knowledge_sources'){
    const q=fold((a.query||'').trim());
    const found=docs.filter(d=>!q||fold(d.title+' '+d.group).includes(q)),data=found.slice(0,60).map(describe);
    return {message:'找到 '+found.length+' 份來源\n'+data.slice(0,10).map(x=>types[x.kind]+' · '+x.title).join('\n'),
      count:found.length,data,open:home};
  }
  if(name==='knowledge_passage'){
    const item=pointer(docs,a),{before,after}=excerpt(item.doc,item);
    return {data:{...cite(item),before,after},message:before+item.quote+after,open:sourcePath(item)};
  }
  const {rows}=await ask(a.question,docs,{ctx,signal:ctx.signal,limit:6});
  return {message:rows.length?'相關原文\n'+lines(rows):'找不到相符的原文。',data:rows.map(cite),open:home};
}
