// Adapt only the accepted path into a new linear, editable script. Explicitly
// project public prose and staging, never copy notes, suggestions or cast IDs.
import {path} from './turns.mjs';
import {t} from './strings.mjs';

const stage=globalThis.YWStage;
const limit=condition=>{if(!condition)throw Error('too_large');};
const cut=(text,length)=>text.slice(0,length).replace(/[\uD800-\uDBFF]$/u,'');
const caption=(name,n)=>cut(String(name||'').replace(/[\r\n\t]+/gu,' ').trim(),n).trim();
const canon=name=>name.normalize('NFKC').toLowerCase();

function* segments(text){
  limit(text.length<=stage.max.bytes);
  while(text.length>600){
    const chunk=cut(text,600);
    let end=chunk.length;
    // Prefer a natural pause, retaining punctuation, quotation marks and spaces.
    for(const match of chunk.matchAll(/[。！？.!?\n][」』”’）】"']*\s*/gu)){
      const candidate=match.index+match[0].length;
      if(candidate>=300)end=candidate;
    }
    if(!text.slice(0,end).trim()||!text.slice(end).trim()){
      // A pathological whitespace-only overflow cannot form a playable cue.
      end=chunk.length;
      limit(text.slice(0,end).trim()&&text.slice(end).trim());
    }
    yield text.slice(0,end);
    text=text.slice(end);
  }
  if(text.trim())yield text;
}

export function adapt(log,title){
  const roles=[],scenes=[],bySpeaker=new Map(),used=new Set();
  const defaults={player:t('玩家'),actor:t('角色')};
  function speaker({kind,who,state}){
    if(!Object.hasOwn(defaults,kind))throw Error('bad_scene');
    if(kind==='actor'&&['旁白','Narrator','ナレーション','내레이션',t('旁白')].includes(who)&&who!==state.role)return '';
    const label=who.trim()||defaults[kind];
    const key=kind+'/'+label;
    if(bySpeaker.has(key))return bySpeaker.get(key);
    limit(roles.length<stage.max.roles);
    const stem=caption(label,32);
    let name=stem;
    for(let n=2;used.has(canon(name));n++)name=caption(stem,28)+' '+n;
    used.add(canon(name));
    const id=roles.some(r=>r.id===kind)?kind+'-'+(roles.length+1):kind;
    roles.push({id,name,part:''});bySpeaker.set(key,id);
    return id;
  }
  let frame,previous='',count=0;
  for(const item of path(log)){
    if(item.kind==='setup'||!item.text.trim())continue;
    const {state}=item;
    const role=speaker(item),feeling=item.kind==='player'?'neutral':state.feeling;
    const heading=caption(state.title,60)||caption(title,60)||t('未命名');
    const time=caption(state.time,60);
    const signature=JSON.stringify([state.set,heading,time]);
    for(const text of segments(item.text)){
      limit(++count<=stage.max.cues);
      if(!frame||signature!==previous||frame.lines.length>=stage.max.lines){
        limit(scenes.length<stage.max.scenes);
        if(frame)frame.exit='next';
        frame={id:'scene-'+(scenes.length+1),set:state.set,
          title:time?caption(heading+' · '+time,60):heading,lines:[],exit:'end',choices:[]};
        scenes.push(frame);previous=signature;
      }
      frame.lines.push({role,feeling,text});
    }
  }
  if(!count)throw Error('empty_scene');
  return stage.script({format:stage.format,roles,scenes},true);
}
