// Portable project data contains no copy of any linked file or memo.
// Every change, including a drag, re-enters this validator on the host.
export const limits=Object.freeze({cards:60,links:120,bytes:131072,title:72,body:5000,tags:5,cols:11,rows:9});
export const invalid=(code='invalid_project',status=400)=>Object.assign(new Error(code),{code,status});
export function need(test,code,status){if(!test)throw invalid(code,status);}
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
export const record=o=>o&&typeof o==='object'&&!Array.isArray(o);
export const fields=(o,keys)=>record(o)&&Object.keys(o).length===keys.length&&keys.every(k=>own(o,k));
export const docID=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{12,64}$/.test(id);
export const memoID=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,96}$/.test(id);
export const hashOK=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const single=/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u;
const ctrl=/[\0-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/u;
export const real=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
const line=(v,len,blank=false)=>typeof v==='string'&&v.length<=len&&(blank||v.trim())&&!single.test(v);
const isText=(s,len)=>typeof s==='string'&&s.length<=len&&!ctrl.test(s);
const schema=['id','kind','slot','color','phase','tags'];
export const fold=v=>v.normalize('NFKC').toLowerCase().trim();
const slots=limits.cols*limits.rows;
export const origin=(slots-1)/2;
export const position=slot=>[slot%limits.cols,Math.floor(slot/limits.cols)];
export function spare(book,around=origin){
  const used=new Set(book.cards.map(c=>c.slot)),[cx,cy]=position(around);
  let score=Infinity,slot=0;
  for(let i=0;i<slots;i++){
    if(used.has(i))continue;
    const [x,y]=position(i),a=x-cx,b=y-cy;
    // Start in the middle. Place the next idea beside its parent.
    const s=(a*a+b*b)*100+(a<0?2:0)+(b!==0?5:0)+(b<0?2:0);
    if(s<score){score=s;slot=i;}
  }
  return slot;
}
const normalizeCard=(c,ids,used,sources)=>{
  need(record(c)&&docID(c.id)&&!ids.has(c.id)&&real(c.slot,0,slots-1)&&!used.has(c.slot));
  need(real(c.color,0,5)&&real(c.phase,0,2)&&Array.isArray(c.tags)&&c.tags.length<=limits.tags);
  const tags=Array.from(c.tags);
  need(tags.every(s=>line(s,18)&&s.trim()===s&&!/[#,，]/.test(s))&&new Set(tags.map(fold)).size===tags.length);
  ids.add(c.id);used.add(c.slot);
  const card={id:c.id,kind:c.kind,slot:c.slot,color:c.color,phase:c.phase,tags};
  if(c.kind==='card'){
    need(fields(c,[...schema,'title','text'])&&line(c.title,limits.title)&&c.title.trim()===c.title&&isText(c.text,limits.body));
    return {...card,title:c.title,text:c.text};
  }
  need(fields(c,[...schema,'ref','digest'])&&hashOK(c.digest));
  need((c.kind==='memo'&&memoID(c.ref))||(c.kind==='file'&&docID(c.ref)));
  const key=c.kind+':'+c.ref;
  need(!sources.has(key),'source_exists',409);sources.add(key);
  return {...card,ref:c.ref,digest:c.digest};
};
export const empty=()=>({v:1,cards:[],links:[]});
export function validate(data){
  need(record(data)&&data.v===1,'newer_project',409);
  need(fields(data,['v','cards','links'])&&Array.isArray(data.cards)&&Array.isArray(data.links));
  need(data.cards.length<=limits.cards&&data.links.length<=limits.links,'project_full',409);
  const ids=new Set(),slots=new Set(),sources=new Set(),edges=new Set();
  const cards=Array.from(data.cards,c=>normalizeCard(c,ids,slots,sources));
  const links=Array.from(data.links,e=>{
    need(fields(e,['from','to','label'])&&ids.has(e.from)&&ids.has(e.to)&&e.from!==e.to&&line(e.label,24,true));
    const edge=e.from+':'+e.to;
    need(!edges.has(edge),'link_exists',409);edges.add(edge);
    return {from:e.from,to:e.to,label:e.label};
  });
  const project={v:1,cards,links};
  need(new TextEncoder().encode(JSON.stringify(project)).length<=limits.bytes,'project_full',409);
  return project;
}
export function unpack(text){
  let data;
  try{data=JSON.parse(text);}catch{throw invalid('newer_project',409);}
  return validate(data);
}
export function move(project,id,slot){
  const original=project.cards.find(c=>c.id===id);
  need(original&&real(slot,0,slots-1));
  return {...project,cards:project.cards.map(c=>c.id===id?{...c,slot}:c.slot===slot?{...c,slot:original.slot}:c)};
}
export function without(project,id){
  return {...project,cards:project.cards.filter(c=>c.id!==id),links:project.links.filter(e=>e.from!==id&&e.to!==id)};
}
export function change(project,card){
  return {...project,cards:project.cards.some(c=>c.id===card.id)?
    project.cards.map(c=>c.id===card.id?card:c):[...project.cards,card]};
}
