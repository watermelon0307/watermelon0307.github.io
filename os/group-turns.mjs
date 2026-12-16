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
