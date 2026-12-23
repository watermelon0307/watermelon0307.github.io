// The model can suggest a line, never a member ID. These labels live for one
// turn only, so neither a rename nor a duplicate display name moves a message.
const normalized=value=>String(value??'').normalize('NFKC').trim().toLowerCase();
const clean=value=>String(value??'').replace(/[\n\r【】:@＠：]/g,' ').trim().slice(0,36);
const latin=c=>!!c&&/[\p{Script=Latin}\p{N}_]/u.test(c);
export function roster(members,nicknames={},user='') {
  const byId=new Map(members.map(m=>[m.id,m]));
  const reserved=new Map();
  const register=(alias,id)=>{
    const key=normalized(alias);
    if(!key)return;
    if(!reserved.has(key))reserved.set(key,id);
    else if(reserved.get(key)!==id)reserved.set(key,null);
  };
  register(user,null);
  for(const m of byId.values()) {
    register(clean(m.name),m.id);
    register(clean(nicknames?.[m.id]),m.id);
  }
  const labels=new Map(),numbers=new Map();
  for(const m of byId.values()) {
    const name=clean(m.name),nick=clean(nicknames?.[m.id]);
    let label=[name,nick].find(a=>a&&reserved.get(normalized(a))===m.id);
    if(!label) {
      const base=nick||name||'成員',key=normalized(base);
      let k=numbers.get(key)||0;
      do {label=base+'·'+(++k);}while(reserved.has(normalized(label)));
      numbers.set(key,k);
      register(label,m.id);
    }
    labels.set(m.id,label);
  }
  const aliases=[...reserved].sort((a,b)=>b[0].length-a[0].length);
  function mentions(message,explicit) {
    const line=normalized(message),found=new Set();
    for(let i=0;i<line.length;i++){
      const at=line[i]==='@';
      if(!at&&explicit)continue;
      const pos=i+(at?1:0);
      const match=aliases.find(([name])=>line.startsWith(name,pos)&&
        !(latin(name.at(-1))&&latin(line[pos+name.length]))&&
        !(!at&&latin(name[0])&&latin(line[pos-1])));
      if(!match)continue;
      if(match[1])found.add(match[1]);
      i=pos+match[0].length-1;
    }
    return [...found];
  }
  function parse(line,allowed){
    // A missing, ambiguous or forged speaker is not silently reassigned.
    const r=String(line).trim().match(/^【([^】]{1,48})】\s*(.+)$/u) ||
      String(line).trim().match(/^([^：:\n]{1,48})[：:]\s*(.+)$/u);
    if(!r)return null;
    const id=reserved.get(normalized(r[1]));
    if(!id||!allowed.has(id))return null;
    const text=r[2].trim();
    if(!text||/^【[^】]{1,48}】/.test(text))return null;
    // Some providers put a second member or the user behind the correct
    // outer label. A natural colon in dialogue remains valid.
    const inner=text.match(/^([^：:\n]{1,48})[：:]/u);
    if(inner && reserved.has(normalized(inner[1])))return null;
    return {id,text};
  }
  return {
    mentions,parse,label:id=>labels.get(id)||'成員',
    mentionLabel(id) {
      const nick=clean(nicknames?.[id]);
      return nick&&reserved.get(normalized(nick))===id?nick:labels.get(id)||'成員';
    }
  };
}

export function strategy(settings,provider,directed) {
  const own=provider?.ywSrc?.official===false;
  const mode=own&&!directed&&['parallel','chain'].includes(settings.speakerOrder)
    ?settings.speakerOrder:'shared';
  const limit=mode==='parallel'&&settings.parallelism===3?3:mode==='parallel'?2:1;
  return {mode,limit};
}

// A dependent turn is sequential. Independent calls release their slot as
// soon as they finish, even if an earlier member is still generating.
export async function runSpeakers(jobs,limit,signal,work,dependent=false) {
  let next=0;
  const failed=[];
  async function worker(){
    while(!signal.aborted&&next<jobs.length){
      const index=next++;
      try { await work(jobs[index],index); }
      catch(error) {
        if(!signal.aborted)failed.push({index,error});
        if(dependent)return;
      }
    }
  }
  await Promise.all(Array.from({length:Math.min(Math.max(1,limit|0),3,jobs.length)},worker));
  return failed;
}

export function lines(onLine) {
  let tail='',done=false;
  return {
    push(chunk) {
      if(done||!chunk)return;
      const pieces=(tail+chunk).split('\n');
      tail=pieces.pop();
      for(const piece of pieces)onLine(piece,false);
    },
    end(interrupted=false){
      if(done)return;
      done=true;
      if(tail.trim())onLine(tail,interrupted);
      tail='';
    }
  };
}

export function repeated() {
  const exact=new Set(),long=new Set();
  return (id,text)=>{
    const key=normalized(text).replace(/\s+/gu,' ');
    const near=key.replace(/[\p{P}\s]/gu,'');
    if(exact.has(id+'\n'+key)||(near.length>=12&&long.has(near)))return true;
    exact.add(id+'\n'+key);
    if(near.length>=12)long.add(near);
    return false;
  };
}

// Only authorized rows enter this function. Give relevant older events a
// chance to surface, keep recent context and render the selection in order.
export function groupFacts(rows,query,rank) {
  const unique=new Map();
  for(const row of rows){
    const key=normalized(row.text).replace(/\s+/gu,' ');
    if(!key)continue;
    const prior=unique.get(key);
    if(prior&&prior.src!=='ai'&&row.src==='ai')continue;
    unique.delete(key);
    unique.set(key,row);
  }
  const all=[...unique.values()];
  if(all.length<=14||!rank||!query?.trim())return all.slice(-14);
  const docs=all.map((row,i)=>({id:String(i),content:row.text.slice(0,160),
    createdAt:Number(row.at)||0,importance:row.src==='ai'?1:3}));
  const top=rank(docs,query.slice(-500),{limit:6,lexicalOnly:true}).slice(0,6);
  const keep=new Set(top.map(x=>Number(x.id)));
  for(let i=all.length-1;i>=0&&keep.size<14;i--)keep.add(i);
  return all.filter((_,i)=>keep.has(i));
}

// Start a local role group from a single, explicitly bounded set of choices.
// Role eligibility, relationships, timestamps, history and the group number
// come from the owning database after the request is validated.
function invalid(message='請重新確認群組資料',status=400){
  throw Object.assign(new Error(message),{status,groupSetup:true});
}
function obj(v,keys) {
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))invalid();
  return v;
}
function field(v,max) {
  if(typeof v!=='string'||v.length>max||/[\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]/.test(v))invalid();
  return v.trim();
}
const flag=(v,fallback)=>v===undefined?fallback:typeof v==='boolean'?v:invalid();
const one=(v,options)=>v===undefined?options[0]:options.includes(v)?v:invalid();
export function groupStart(raw) {
  const {operationId,members,title,opening='',relations=[],setup={},expected}=obj(raw,
    ['operationId','members','title','opening','relations','setup','owner','expected']);
  if(operationId!==undefined&&(typeof operationId!=='string'||!/^[\w-]{12,80}$/.test(operationId)))invalid();
  if(!Array.isArray(members)||members.length<2||members.length>12||
    !members.every(id=>typeof id==='string'&&id.length<=128&&id.length>0&&!/[\s\x00-\x1f]/.test(id))||
    new Set(members).size!==members.length)invalid('請選擇 2 至 12 位不同的角色');
  if(expected!==undefined&&(!Array.isArray(expected)||expected.length!==members.length||
    !expected.every(pair=>Array.isArray(pair)&&pair.length===2&&typeof pair[0]==='string'&&
      pair[0].length<=512&&Number.isSafeInteger(pair[1]))))invalid();
  const s=obj(setup,['type','intro','tags','theme','themeOwn','privacy','speakMode','sharedMemory',
    'avatar','rules','world','activity','roomTies']);
  const type=one(s.type,['private','community','classroom','family','game','story','work','secret']);
  const mode=one(s.speakMode,['natural','turns','mention','story']);
  if(opening!==''&&(!members.includes(opening)||mode==='mention'||mode==='turns'&&opening!==members[0]||!operationId))
    invalid('請重新選擇開場的成員');
  let avatar=null;
  if(s.avatar!=null){
    const a=obj(s.avatar,['emoji','image']);
    if(Object.keys(a).length!==1)invalid();
    if(typeof a.image==='string'&&/^\/uploads\/[\w.-]{1,240}$/.test(a.image)&&!['/uploads/.','/uploads/..'].includes(a.image))avatar={image:a.image};
    else if(typeof a.emoji==='string'&&a.emoji.trim())avatar={emoji:field(a.emoji,32)};
    else invalid();
  }
  const tags=s.tags??[];
  if(!Array.isArray(tags)||tags.length>8)invalid();
  const activity=obj(s.activity??{},['enabled','time']);
  const scheduled=flag(activity.enabled,false);
  if(scheduled&&(typeof activity.time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(activity.time)))
    invalid('請確認每日活動時間');
  const settings={
    type,intro:field(s.intro??'',160),tags:[...new Set(tags.map(x=>field(x,36)).filter(Boolean))],
    theme:one(s.theme,['mist','sage','rose','night','sand']),privacy:one(s.privacy,['private','apply','public']),
    speakMode:mode,sharedMemory:flag(s.sharedMemory,true),avatar,roomTies:roomTies(s.roomTies??[],members),
    rules:field(s.rules??'',300),world:type==='story'||mode==='story'?field(s.world??'',600):'',
    activity:scheduled?{enabled:true,time:activity.time}:{enabled:false}
  };
  if(s.themeOwn!==undefined)settings.themeOwn=flag(s.themeOwn,false);   // 這個群用自己的顏色，不跟著聊天主題
  // Legacy group creation also lets the user seed a first relationship.
  // Validate the full cast and every pair before touching the global graph.
  if(!Array.isArray(relations)||relations.length>66)invalid();
  const seen=new Set();
  const links=relations.map(item=>{
    const {a,b,text}=obj(item,['a','b','text']);
    const pair=JSON.stringify([a,b].sort());
    if(!members.includes(a)||!members.includes(b)||a===b||seen.has(pair))invalid();
    seen.add(pair);
    const line=field(text,200);
    if(!line)invalid();
    return {a,b,text:line};
  });
  return {operationId,members:[...members],title:field(title??'',256)||'新群組',opening,links,settings,expected};
}

export function firstSettings(input,id,people,kind,created,now){
  const s=structuredClone(input.settings);
  if(s.activity.enabled){
    const [h,m]=s.activity.time.split(':').map(Number);
    // Enabling a schedule is prospective. Don't run an earlier slot a
    // second time as soon as the newly created room becomes visible.
    const due=new Date(now.getFullYear(),now.getMonth(),now.getDate(),h,m);
    s.activity.lastDay=now>=due?now.toDateString():'';
  }
  let h=2166136261;
  for(let i=0;i<id.length;i++){h^=id.charCodeAt(i);h=Math.imul(h,16777619);}
  s.number=String(10000000+(h>>>0)%89999999);
  s.groupMemory=s.sharedMemory?[{id:'gm'+created.toString(36),kind:'history',
    text:'群組建立（'+kind+'），成員：'+people.map(p=>p.name).join('、'),at:created,src:'system'}]:[];
  return s;
}

// Changes affecting an in-flight reply should discard it. Reading the last
// message and recounting unread rows on every model chunk is unnecessary.
export function dialogueKey(title,members,cfg) {
  return JSON.stringify([title,members,cfg.sealAt,cfg.myNick,cfg.type,cfg.speakMode,
    cfg.nicknames,cfg.titles,cfg.roles,cfg.muted,cfg.quietMembers,cfg.intro,cfg.tags,cfg.world,cfg.rules,
    cfg.announcement,cfg.announcements,cfg.chapterId,cfg.joinedAt,cfg.roomTies,cfg.sharedMemory!==false,
    cfg.sharedMemory!==false?cfg.groupMemory:undefined]);
}

// A request that represents several people may only use their common past.
// Never mutate the account owner's copy of a thread to restrict model input.
export function sharedHistory(group,ids){
  const s=group.settings||{};
  if(!s.joinedAt)return group;
  const joins=ids.map(id=>s.joinedAt[id]).filter(x=>Number.isSafeInteger(x?.after)&&x.after>0);
  if(!joins.length)return group;
  const after=Math.max(...joins.map(x=>x.after));
  const clock=Math.max(...joins.map(x=>Number(x.clock)||0));
  const sealAt=Math.max(after,Number(s.sealAt)||0);
  // Message pins must *also* pass the query against a live, visible source.
  // Summaries and hand-written notes pre-dating a new member are held back.
  const groupMemory=Array.isArray(s.groupMemory)?s.groupMemory.filter(x=>
    x?.mid!=null||Number(x?.at)>clock):[];
  return {...group,settings:{...s,sealAt,groupMemory}};
}

export function casting(current,request) {
  const {members,ifMembers,expected}=request;
  if(!Array.isArray(members)||members.length<2||members.length>Math.max(current.length,12)||
    members.some(x=>typeof x!=='string'||!x||x.length>128)||new Set(members).size!==members.length)
    invalid('請選擇 2 至 12 位不同的角色');
  const same=JSON.stringify(current)===JSON.stringify(members);
  if(!same&&ifMembers!==undefined&&JSON.stringify(current)!==JSON.stringify(ifMembers))
    throw Object.assign(new Error('成員名單有更新，請重新確認'),{status:409,groupSetup:true});
  if(expected!==undefined&&(!Array.isArray(expected)||expected.length!==members.length||
    !expected.every(pair=>pair===null||Array.isArray(pair)&&pair.length===2&&typeof pair[0]==='string'&&Number.isSafeInteger(pair[1]))))
    invalid();
  return {same,added:members.filter(x=>!current.includes(x)),left:current.filter(x=>!members.includes(x))};
}

export function recastSettings(group,members,added,after,clock,notice){
  const s={...group.settings};
  const retained=k=>members.includes(k)&&!added.includes(k);
  for(const key of ['nicknames','titles','roles','joinedAt']){
    if(s[key])s[key]=Object.fromEntries(Object.entries(s[key]).filter(([k])=>retained(k)));
  }
  if(Array.isArray(s.muted))s.muted=s.muted.filter(retained);
  if(Array.isArray(s.quietMembers))s.quietMembers=s.quietMembers.filter(retained);
  const speaks=(cfg,id)=>!cfg?.muted?.includes?.(id)&&!cfg?.quietMembers?.includes?.(id);
  if(Array.isArray(s.roomTies))s.roomTies=s.roomTies.filter(x=>x&&retained(x.from)&&(x.to==='user'||retained(x.to)));
  if(added.length)s.joinedAt={...s.joinedAt,...Object.fromEntries(added.map(id=>[id,{after,clock}]))};
  // Keep the next speaker's place when somebody leaves ahead of them.
  const active=group.members.filter(id=>speaks(group.settings,id));
  const k=Math.max(0,Number(s.turnIdx)||0)%Math.max(1,active.length);
  const next=[...active.slice(k),...active.slice(0,k)].find(retained);
  s.turnIdx=Math.max(0,members.filter(id=>speaks(s,id)).indexOf(next));
  const prior=Array.isArray(s.groupMemory)?s.groupMemory:[];
  if(s.sharedMemory!==false&&notice&&prior.length<200)
    s.groupMemory=[...prior,{id:'gm'+after.toString(36),kind:'history',text:notice,at:clock,src:'system'}];
  return s;
}

// A one-way relationship in this room. The reciprocal relationship, if
// present, has its own description. It is never inferred or copied out.
export function roomTies(rows,members) {
  if(!Array.isArray(rows)||rows.length>144)invalid('請核對群內關係');
  const used=new Set();
  return rows.map(raw=>{
    const {from,to,relation,address}=obj(raw,['from','to','relation','address']);
    const key=JSON.stringify([from,to]);
    if(!members.includes(from)||from==='user'||from===to||to!=='user'&&!members.includes(to)||used.has(key))
      invalid('請選擇不同的成員，且同一方向只能設定一次');
    const text=field(relation??'',160),name=field(address??'',24);
    if(!text&&!name||/[\r\n]/.test(text+name)||/[【】]/.test(name))invalid('請填寫關係或稱呼');
    used.add(key);
    return {from,to,relation:text,address:name};
  });
}

export function speakerTies(ties,id,existing,allowed,label) {
  const visible=new Map(existing.filter(x=>allowed.has(x.id)).map(x=>[x.id,{...x,name:label(x.id)}]));
  let owner=null;
  if(Array.isArray(ties))for(const tie of ties){
    if(tie?.from!==id||tie.to===id)continue;
    if(tie.to==='user'){owner=tie;continue;}
    if(!allowed.has(tie.to))continue;
    const name=label(tie.to);
    const description=[tie.relation||visible.get(tie.to)?.description,tie.address&&'只對'+name+'稱呼「'+tie.address+'」']
      .filter(Boolean).join('，');
    if(description)visible.set(tie.to,{id:tie.to,name,description});
  }
  return {owner,relations:[...visible.values()]};
}
