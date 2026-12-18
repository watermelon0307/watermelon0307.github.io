// Compare a read-only portable database with the active save. Never attach a
// remote file to the live connection or copy SQL, schedules, grants or jobs.
const textId=/^[a-z0-9_-]{12,64}$/i;
const taskId=/^td_[a-z0-9_-]{4,80}$/i;
const forbidden=/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u;
const filename=v=>typeof v==='string' && v && v.length<=100 && v.trim()===v &&
  v.normalize('NFC')===v && !forbidden.test(v) && !/^(?:\.|\.\.)$|[\\/]/.test(v);
const folded=v=>v.normalize('NFKC').toLowerCase();
const validTime=v=>v===null||Number.isSafeInteger(v)&&v>0&&v<8640000000000000;
const utf8=new TextEncoder();
const limit=24*1024*1024;
function check(ok,why='SAVE_CORRUPT') {
  if(!ok)throw Object.assign(new Error(why),{code:why});
}
function text(v,max) {
  return typeof v==='string' && v.length<=max && !/[\u0000\p{Cs}\u202a-\u202e\u2066-\u2069]/u.test(v);
}
function has(db,table) {
  const schema=db.all("SELECT type,name,sql FROM sqlite_schema WHERE name IN ('os_documents','todos','os_merge_receipts') AND type IN ('table','view')");
  const row=schema.find(r=>r.name===table);
  if(!row)return false;
  // No views, virtual tables, generated columns or other computed inputs.
  check(row.type==='table' && /^CREATE TABLE\s/i.test(row.sql) &&
    !db.all('PRAGMA table_xinfo('+table+')').some(r=>r.hidden!==0));
  return true;
}
function bound(db,table,fields,filter) {
  const sizes=fields.map(col=>'coalesce(length(CAST('+col+' AS BLOB)),0)').join('+');
  const totals=db.all('SELECT count(*) AS n,coalesce(sum('+sizes+'),0) AS bytes FROM '+table+filter)[0];
  check(totals.n<=(table==='todos'?5000:2000) && totals.bytes<=limit,'SAVE_MERGE_LIMIT');
}
function list(db,hash,local) {
  const seen=new Set();
  const docs=new Map(),tasks=new Map(),names=new Map(),taken=new Set();
  let skipped=0;
  let bytes=0;
  if(local&&has(db,'os_merge_receipts')){
    for(const r of db.all('SELECT stamp FROM os_merge_receipts'))seen.add(r.stamp);
  }
  if(has(db,'os_documents')){
    bound(db,'os_documents',['id','parent','kind','title','removed'],"");
    bound(db,'os_documents',['body']," WHERE removed IS NULL AND kind='text'");
    // CASE keeps large and non-text contents inside the private database.
    const entries=db.all(`SELECT id,parent,kind,title,removed,
      CASE WHEN kind='text' AND removed IS NULL AND length(CAST(body AS BLOB))<=131072
      THEN body END AS text FROM os_documents ORDER BY id LIMIT 2001`);
    check(entries.length<=2000,'SAVE_MERGE_LIMIT');
    const folders=new Map(entries.map(row=>[row.id,row]));
    const path=row=>{
      const parts=[];
      while(row.parent!==''){
        row=folders.get(row.parent);
        if(!row || row.kind!=='folder'||row.removed!=null || !filename(row.title) || parts.length>=12)return null;
        parts.unshift(row.title);
      }
      return parts;
    };
    for(const r of entries){
      if(local) {
        taken.add(r.id);
        if(r.removed==null && r.parent==='' && filename(r.title))names.set(folded(r.title),r.id);
      }
      if(r.kind!=='text' || r.removed!=null)continue;
      const parents=path(r);
      if(!parents)continue;
      if(typeof r.id!=='string'||!textId.test(r.id)||!filename(r.title)||!text(r.text,131072)){skipped++;continue;}
      bytes+=utf8.encode(r.text).byteLength;
      check(bytes<=limit,'SAVE_MERGE_LIMIT');
      const doc={kind:'text',id:r.id,title:r.title,text:r.text,path:parents};
      doc.stamp=hash(JSON.stringify(['text',doc.id,doc.title,doc.text]));
      docs.set(r.id,doc);
    }
  }
  if(has(db,'todos')){
    bound(db,'todos',['id','title','note','due_at','done_at','created_at']," WHERE created_by='user'");
    if(local)for(const r of db.all('SELECT id FROM todos'))taken.add(r.id);
    const entries=db.all(`SELECT id,title,coalesce(note,'') AS text,due_at AS due,done_at AS done,
       created_at AS created FROM todos WHERE created_by='user' ORDER BY id LIMIT 5001`);
    check(entries.length<=5000,'SAVE_MERGE_LIMIT');
    for(const r of entries) {
      if(!text(r.id,83)||!taskId.test(r.id)||!text(r.title,120)||!r.title.trim()||forbidden.test(r.title)||
        !text(r.text,500)||!validTime(r.due)||!validTime(r.done)||!r.created||!validTime(r.created)){
        skipped++;continue;
      }
      const task={kind:'task',id:r.id,title:r.title,text:r.text,due:r.due,done:r.done,created:r.created};
      task.stamp=hash(JSON.stringify(['task',task.id,task.title,task.text,task.due,task.done]));
      tasks.set(task.id,task);
    }
  }
  return {docs,tasks,names,taken,seen,skipped};
}
function label(title,suffix,max) {
  const characters=Array.from(title);
  while(characters.length && characters.join('').length+suffix.length>max)characters.pop();
  return characters.join('').trimEnd()+suffix;
}
function plan(local,other,rev) {
  const entries=[];
  const used=new Set(local.names.keys());
  const titles=new Map(Array.from(local.tasks.values(),r=>[folded(r.title),r]));
  const copied=new Set();
  let same=0,skipped=other.skipped;
  function avoid(name,known,max,force=false) {
    if(!force&&!known.has(folded(name)))return name;
    let i=0,next;
    do {next=label(name,' (r'+rev+(i?'-'+i:'')+')',max);i++;}while(known.has(folded(next)));
    return next;
  }
  function entry(src,match,target) {
    const conflict=local.taken.has(src.id)||!!match;
    const issued=(src.kind==='text'?'merge_':'td_merge_')+src.stamp.slice(0,40);
    const id=local.taken.has(src.id)||copied.has(src.id)?issued:src.id;
    if(local.taken.has(id)||copied.has(id)){skipped++;return;}
    copied.add(id);
    entries.push({kind:src.kind,remote:src,local:match||null,
      id,stamp:src.stamp,title:target,conflict});
  }
  for(const src of other.docs.values()){
    const match=local.docs.get(src.id)||local.docs.get(local.names.get(folded(src.title)));
    if(local.seen.has(src.stamp)||match?.text===src.text&&match.title===src.title){same++;continue;}
    // Do not undo a local removal or make a trashed ancestor visible.
    if(local.taken.has(src.id)&&!local.docs.has(src.id)){skipped++;continue;}
    const n=avoid(src.title,used,100,!!match);
    used.add(folded(n));
    entry(src,match,n);
  }
  const reserved=new Set(titles.keys());
  for(const src of other.tasks.values()){
    const match=local.tasks.get(src.id)||titles.get(folded(src.title));
    if(local.taken.has(src.id)&&!local.tasks.has(src.id)){skipped++;continue;}
    if(local.seen.has(src.stamp)||match?.title===src.title && match.text===src.text && match.due===src.due && match.done===src.done){same++;continue;}
    const n=avoid(src.title,reserved,120,!!match);
    reserved.add(folded(n));
    entry(src,match,n);
  }
  entries.sort((a,b)=>Number(b.conflict)-Number(a.conflict));
  return {entries,same,skipped};
}

export function compare(host,remote,rev) {
  const {db,hash}=host;
  check(Number.isSafeInteger(rev)&&rev>0);
  check(host.current(),'SAVE_STALE');
  const other=list(remote,hash,false);
  const build=()=>plan(list(db,hash,true),other,rev);
  const first=build();
  const view=v=>hash(JSON.stringify(v.entries.map(r=>[r.stamp,r.local?.stamp,r.local?.path,r.id,r.title,r.conflict])));
  const sig=view(first);
  let used=false;
  function apply(stamps) {
    check(!used && host.current(),'SAVE_STALE');
    check(Array.isArray(stamps)&&stamps.length>0&&stamps.length<=50&&new Set(stamps).size===stamps.length,'SAVE_MERGE_LIMIT');
    const fresh=build();
    check(view(fresh)===sig,'SAVE_STALE');
    const picked=fresh.entries.filter(r=>stamps.includes(r.stamp));
    check(picked.length===stamps.length,'SAVE_STALE');
    check(picked.reduce((n,r)=>n+utf8.encode(r.remote.text).length,0)<=2*1024*1024,'SAVE_MERGE_LIMIT');
    const now=host.now();
    used=true;
    const result=db.tx(()=>{
      db.run(`CREATE TABLE IF NOT EXISTS os_merge_receipts(
        stamp TEXT PRIMARY KEY, category TEXT NOT NULL, target TEXT NOT NULL, revision INTEGER NOT NULL, created INTEGER NOT NULL)`);
      let files=0,tasks=0;
      for(const row of picked) {
        const {remote:r,id,title}=row;
        check(host.current(),'SAVE_STALE');
        db.run('INSERT INTO os_merge_receipts(stamp,category,target,revision,created) VALUES(?,?,?,?,?)',
          r.stamp,r.kind,id,rev,now);
        if(r.kind==='text'){
          host.file({op:'create',id,title,kind:'text',text:r.text});
          files++;
        }else{
          db.run("INSERT INTO todos(id,title,note,due_at,done_at,created_by,created_at) VALUES(?,?,?,?,?,'user',?)",
            id,title,r.text,r.due,r.done,r.created);
          tasks++;
        }
      }
      check(host.current(),'SAVE_STALE');
      return {files,tasks};
    });
    // Notification subscribers cannot roll back the transaction.
    try{host.changed?.(result);}catch{/* refresh on next load */}
    return result;
  }
  // Copies for rendering. UI cannot supply or mutate the actual commit data.
  return {...first,entries:first.entries.map(r=>({...r,remote:{...r.remote,path:r.remote.path?.slice()},local:r.local?{...r.local,path:r.local.path?.slice()}:null})),apply};
}
