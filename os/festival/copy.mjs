// Only the performed path is available to this exporter. Exclude viewer
// identifiers, ballots and unperformed branches even from a director's copy.
import {lines} from './rill.mjs';
import {t} from './strings.mjs';
import {uuid} from '../shared/uuid.mjs';
import {fault} from './session.mjs';

export const base='/api/core/stage';
export async function localSource(W,id,include=false){
  const copy=await W.api(base+'/'+encodeURIComponent(id)+'/festival'+(include?'?cues=1':''));
  if(copy.id!==id||!!copy.script?.cues!==include)throw fault('STALE');
  globalThis.YWStage.splitProduction(copy.script);
  return copy;
}
export async function reviewed(W,source){
  let copy;
  try{copy=await localSource(W,source.id,!!source.script.cues);}
  catch{throw fault('STALE');}
  if(copy.id!==source.id||copy.rev!==source.rev||copy.title!==source.title||
     JSON.stringify(copy.script)!==JSON.stringify(source.script))throw fault('STALE');
}

export function pages(show,labels){
  if(show?.phase!=='ended'||!show.frames.length)throw fault('STALE');
  const limit=128*1024,encode=new TextEncoder();
  const title='Festival '+show.number+' · '+show.work.title.replace(/[\\/]/g,' ');
  const heading=[title,show.work.credit,labels.rights,labels.date].join('\n');
  const result=[];
  let words=heading,bytes=encode.encode(heading).length;
  const add=()=>result.push({id:uuid(),op:'create',kind:'text',title,text:words});
  for(const x of show.frames){
    const fields=['','','· '+x.pos+'   '+x.title,(x.speaker||labels.narration)+'\n'+x.text];
    for(const p of x.signals||[])fields.push('ANGEL Live · '+t('漣漣')+'　'+t(lines[p.line]));
    if(Number.isInteger(x.chosen)&&x.choices[x.chosen])fields.push('→ '+x.choices[x.chosen]);
    const next=fields.join('\n'),size=encode.encode(next).length;
    if(bytes+size>limit){add();words=heading;bytes=encode.encode(heading).length;}
    if(bytes+size>limit)throw fault('LINK_TOO_BIG');
    words+=next;bytes+=size;
  }
  add();
  if(result.length>1)for(const [i,page] of result.entries())page.title+=' · '+(i+1);
  return result;
}
