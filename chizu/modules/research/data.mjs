import { store } from '../../core/store.mjs';
import { today } from '../../core/time.mjs';
import { shortId } from '../../core/id.mjs';
import { visible } from '../living/util.mjs';
import { origin,include,topicTitle,evidence } from './model.mjs';

const id=()=>shortId(12);
export const list=ctx=>store.all('research',{archived:false}).filter(o=>visible(o,ctx)).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
export function current(ref,version,ctx){
  const o=store.get(ref);
  if(o?.kind!=='research'||!visible(o,ctx))throw Error('找不到可使用的研究。');
  if(version!=null&&o.version!==version)throw Error('研究已有修改，請重新開啟。');
  return o;
}
export function create(title){
  return store.create('research',{title:topicTitle(title),sources:[],evidence:[],report:[]},{label:'建立研究'});
}
export function change(d,patch,label='修改研究',ctx){
  current(d.id,d.version,ctx);
  return store.update(d.id,{report:[],...patch},{label});
}
export function addSources(d,items,ctx){
  const sources=include(d.sources,items.map(s=>origin(s,id(),today())));
  if(sources.length===d.sources.length)throw Error('這些來源已經加入了。');
  change(d,{sources},'加入研究來源',ctx);return sources.length-d.sources.length;
}
export function revise(d,source,data){
  const edited=origin(data,source.id,source.retrieved);
  const others=d.sources.filter(s=>s.id!==source.id);
  if(include(others,[edited]).length!==d.sources.length)throw Error('已有相同來源。');
  const notes=d.evidence.map(x=>x.sid===source.id?evidence(edited,x,x.id):x);
  change(d,{sources:d.sources.map(s=>s.id===source.id?edited:s),evidence:notes},'修改來源');
}
export function putQuote(d,sid,x,previous,ctx){
  const s=d.sources.find(s=>s.id===sid);
  const row=evidence(s,x,previous?.id||id());
  if(d.evidence.some(e=>e.id!==row.id&&e.sid===sid&&e.quote===row.quote&&e.topic===row.topic))throw Error('這個項目已經收錄相同引文。');
  const values=previous?d.evidence.map(e=>e.id===row.id?row:e):[...d.evidence,row];
  if(values.length>120)throw Error('請分成另一份研究再整理。');
  change(d,{evidence:values},'記下引文',ctx);
}
