// This file is the complete boundary between a private local file and an
// ANGEL Studio draft. No character references, private notes or paths.
import {groups,models} from '../stage/cues.mjs';
import {fault} from './session.mjs';
import {t} from './strings.mjs';

export const sourceBase='/api/core/studio/sources';
export const same=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
const clean=value=>typeof value==='string'&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value);
function validText(body){
  if(!body||body.format!=='warmth.text/1'||!Array.isArray(body.lines)||body.lines.length<1||body.lines.length>120||
    !body.lines.every(v=>clean(v)&&(!v||v.trim())&&Array.from(v).length<=800)||!body.lines.some(Boolean)||
    Array.from(body.lines.join('\n')).length>8000)throw fault('TEXT');
  return {format:body.format,lines:body.lines.slice()};
}
function project(kind,body){
  if(kind==='text')return validText(body);
  if(kind!=='stage')throw fault('LINK_STUDIO_DOCUMENT');
  try{
    const {script,visual}=globalThis.YWStage.splitProduction(body);
    return body.cues?globalThis.YWStage.production(script,visual):script;
  }catch{throw fault('LINK_STUDIO_DOCUMENT');}
}
export function source(row){
  const {id,kind,title,rev}=row;
  if(!/^[\w-]{12,64}$/.test(id)||typeof title!=='string'||!Number.isInteger(rev)||rev<1)throw fault('missing_file');
  const input=kind==='text'&&typeof row.body==='string'?
    {format:'warmth.text/1',lines:row.body.replace(/\r\n?/g,'\n').split('\n')}:row.script;
  return {id,kind,title,rev,body:project(kind,input)};
}
export async function read(W,id,include=false){
  const data=source(await W.api(sourceBase+'/'+encodeURIComponent(id)+(include?'?cues=1':'')));
  if(!!data.body.cues!==include)throw fault('file_changed');
  if(data.id!==id)throw fault('missing_file');
  return data;
}
export async function recheck(W,s,original,friend){
  const n=s.epoch;
  const peers=await s.peers();
  s.guard(n);
  const found=peers.find(x=>x.id===friend.id);
  if(!found||found.name!==friend.name||found.remark!==friend.remark)throw fault('FRIEND');
  const current=await read(W,original.id,!!original.body.cues);
  s.guard(n);
  if(!same(current,original))throw fault('file_changed');
}
export function invitation(doc,friend,title){
  const name=title.trim();
  if(!name||name.length>60||!clean(name))throw fault('bad_filename');
  return {p_friend:friend.id,p_kind:doc.kind,p_title:name,p_body:project(doc.kind,doc.body)};
}
export async function save(W,s,doc,id,title){
  const data=project(doc.kind,doc.body);
  const n=s.epoch;
  await s.verify(doc);
  s.guard(n);
  const saved=doc.kind==='stage'?
    await W.api('/api/core/stage',{body:{id,title,...(data.cues?globalThis.YWStage.splitProduction(data):{script:data}),rev:0,version:0,cast:[]}}):
    await W.api('/api/core/files',{body:{op:'create',id,title,kind:'text',text:data.lines.join('\n')}});
  s.guard(n);
  if(saved?.id!==id||saved?.rev!==1)throw fault('file_changed');
  return saved;
}

const sets={twilight:'暮色天台',coast:'海岬燈塔',station:'日落車站',library:'深夜書屋',sky:'星河山谷',plain:'素色舞台'};
const moods={neutral:'平常',happy:'開心',angry:'生氣',sad:'難過',surprised:'驚訝',shy:'害羞',relaxed:'放鬆',think:'思考'};
const choices=dict=>Object.entries(dict).map(([value,key])=>({value,name:t(key)}));
const label=(k,i)=>t(k)+' '+(i+1);
const title=(k,path,value,limit,options)=>({label:k,path,value,limit,options});
const block=(name,items,exit)=>({name,items,exit});
// Select from an explicit catalogue. Never traverse a server- or
// markup-supplied JS object path.
export function parts(doc){
  const d=project(doc.kind,doc.body);
  const blocks=[block(t('作品名稱'),[title(t('作品名稱'),'title',doc.title,60)])];
  if(doc.kind==='text'){
    for(let i=0;i<d.lines.length;i+=12){
      const lines=d.lines.slice(i,i+12);
      blocks.push(block(label('段落',i)+' – '+(i+lines.length),lines.map((v,j)=>title(label('段落',i+j),'text.'+(i+j),v,800))));
    }
    return blocks;
  }
  const cast=d.roles.map(x=>({value:x.id,name:x.name}));
  const roles=[{value:'',name:t('旁白')},...cast];
  const scenes=d.scenes.map((x,i)=>({value:x.id,name:label('場景',i)+' · '+x.title}));
  if(d.roles.length)blocks.push(block(t('舞台名'),d.roles.map((x,i)=>title(label('角色',i),'name.'+i,x.name,32))));
  for(const [i,a] of d.scenes.entries()){
    const head=label('場景',i),items=[
      title(head,'scene.'+i,a.title,60),title(t('舞台背景'),'set.'+i,a.set,0,choices(sets))];
    const cue=d.cues?.[a.id];
    if(cue){
      for(const {field,label,options} of groups())
        items.push(title(label,'cue.'+i+'.'+field,cue[field],0,options));
      for(const [j,r] of d.roles.entries())
        items.push(title(label('角色',j)+' · '+r.name,'figure.'+i+'.'+j,cue.figures[r.id],0,models()));
    }
    for(const [j,c] of a.lines.entries()){
      const k=i+'.'+j;
      items.push(title(label('說話者',j),'role.'+k,c.role,0,roles),title(label('情緒',j),'feeling.'+k,c.feeling,0,choices(moods)),
        title(label('台詞',j),'line.'+k,c.text,600));
    }
    for(const [j,c] of a.choices.entries()){
      items.push(title(label('分支選項',j),'caption.'+i+'.'+j,c.caption,72),
        title(label('前往場景',j),'to.'+i+'.'+j,c.to,0,scenes));
    }
    const section=block(head,items,t(a.exit==='choose'?'分支選項':a.exit==='end'?'在此結局':'接下一幕'));
    if(cue)section.proof=i;
    blocks.push(section);
  }
  return blocks;
}
export const display=(field,v=field.value)=>field.options?.find(o=>o.value===v)?.name??(v||t('空行'));
export function fields(doc){
  const all=new Map();
  for(const b of parts(doc))for(const f of b.items)all.set(f.path,{...f,section:b.name});
  return all;
}
export function proposal(doc,field,after){
  const cur=fields(doc).get(field.path);
  if(!cur||field.value!==cur.value)throw fault('LINK_STUDIO_CONFLICT');
  if(typeof after!=='string'||cur.value===after||(!cur.options&&!after.trim()&&(!cur.path.startsWith('text.')||after))||
    (cur.options?!cur.options.some(x=>x.value===after):(cur.path.startsWith('text.')?Array.from(after).length:after.length)>cur.limit)||
    (!cur.path.startsWith('line.')&&!clean(after)))throw fault('LINK_STUDIO_FIELD');
  return {p_id:doc.id,p_base:doc.revision,p_path:cur.path,p_old:cur.value,p_new:after};
}
