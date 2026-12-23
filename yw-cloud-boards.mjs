// A two-way comparison of layout metadata. The two saves do not necessarily
// share an ancestor, even if they have the same revision number.
const valid=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,24}$/.test(id);
function check(ok,code='SAVE_STALE'){
  if(!ok)throw Object.assign(new Error(code),{code});
}
function json(text){
  try{return JSON.parse(text);}catch{check(false,'SAVE_CORRUPT');}
}
function deskIds(list){
  check(Array.isArray(list)&&list.length>=2&&list.length<=4,'SAVE_CORRUPT');
  const ids=list.map(d=>d?.id);
  check(ids.every(valid)&&new Set(ids).size===ids.length,'SAVE_CORRUPT');
  return ids;
}
// Dropping a virtual desktop may leave its SQLite record behind. Only take
// IDs from the owner's active directory. Do not bring over names or windows.
export function boardDirectory(data,owner){
  check(typeof owner==='string'&&owner.length);
  const key='warmth.vdesk.v1.'+encodeURIComponent(owner);
  if(!Object.hasOwn(data,key))return ['d1','d2'];
  const raw=data[key];
  check(typeof raw==='string'&&raw.length<=1024*1024,'SAVE_CORRUPT');
  const value=json(raw);
  check(value?.v===1,'SAVE_OLD');
  const ids=deskIds(value.desks);
  check(ids.includes(value.active),'SAVE_CORRUPT');
  return ids;
}
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function fields(o){
  return o&&typeof o==='object'&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype;
}
// Cloud-only cards are opt-in. A missing cloud card never deletes one here.
// Reuse the local editor's size and ordering rules with an empty common base.
export function propose(core,entry,choices){
  const here=core.layout(entry.here.items),cloud=core.layout(entry.cloud.items);
  const old=new Map(here.map(x=>[x.kind,x.size]));
  const changes=cloud.filter(x=>old.get(x.kind)!==x.size).map(x=>({
    kind:x.kind,here:old.get(x.kind)||null,cloud:x.size
  }));
  check(fields(choices)&&Object.entries(choices).every(([k,v])=>
    (v==='draft'||v==='saved')&&(k==='order'||changes.some(x=>x.kind===k))));
  const included=cloud.filter(x=>old.has(x.kind)||choices[x.kind]==='saved');
  const {items,order}=core.combine([],here,included,choices);
  check(!choices.order||order);
  const waiting=changes.some(x=>!Object.hasOwn(choices,x.kind))||order&&!choices.order;
  return {changes,order,items:waiting?null:items,ready:!waiting&&!!items&&!equal(here,items)};
}
export function compareBoards(host,remote,ids){
  const {core,owner}=host;
  check(typeof core?.clean==='function'&&typeof core?.combine==='function','SAVE_OLD');
  check(host.current());
  const ctx=host.desks();
  check(ctx?.owner===owner&&owner);
  const directory=deskIds(ctx.desks);
  check(directory.includes(ctx.active));
  // Fixed query, bounded result, no user-provided SQL. The caller closes
  // this read-only database before a choice can be made.
  const rows=remote.all("SELECT substr(value,1,65537) AS value FROM settings WHERE key='core.widgets.v1' LIMIT 2");
  check(rows.length<=1,'SAVE_CORRUPT');
  let boards=[];
  if(rows.length){
    const raw=rows[0].value;
    check(typeof raw==='string'&&raw.length<=65536,'SAVE_CORRUPT');
    const doc=json(raw);
    check(doc?.version===1,'SAVE_OLD');
    try{boards=core.clean(doc).boards;}catch{check(false,'SAVE_CORRUPT');}
  }
  // Metadata-only host: even an already granted preview cannot read local
  // tasks or files here. Device permissions and shortcuts have no setter.
  const service=core.open({db:host.db,current:host.current,desks:host.desks,now:()=>0,
    storage:{getItem:()=>null},changed:host.changed});
  const entries=[];
  for(const {id,name} of ctx.desks){
    const cloud=boards.find(x=>x.id===id);
    if(!cloud||!ids.includes(id))continue;
    const here=service.read(id,false).board;
    entries.push({id,name:String(name).slice(0,32),here,cloud,active:id===ctx.active});
  }
  let released=false;
  function current(){
    if(released||!host.current())return false;
    try{
      const now=host.desks();
      if(now?.owner!==owner||now.active!==ctx.active||!equal(directory,deskIds(now.desks)))return false;
      return entries.every(x=>now.desks.some(d=>d.id===x.id&&String(d.name).slice(0,32)===x.name)&&
        equal(service.read(x.id,false).board,x.here));
    }catch{return false;}
  }
  function apply(selection){
    check(current()&&fields(selection)&&Object.keys(selection).length===2&&valid(selection.desk));
    const entry=entries.find(x=>x.id===selection.desk);
    check(entry);
    const plan=propose(core,entry,selection.choices);
    check(plan.ready&&current());
    const next=service.write({op:'layout',desk:entry.id,revision:entry.here.revision,
      before:entry.here.items,items:plan.items}).board;
    released=true;
    return {name:entry.name,items:next.items,revision:next.revision};
  }
  // Keep the reviewed source snapshots private, including after UI redraw.
  return {entries:JSON.parse(JSON.stringify(entries)),current,apply,release(){released=true;}};
}
