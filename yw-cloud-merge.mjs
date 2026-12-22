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
// A copied directory has a new local ID. Link it to the source only by a
// fingerprint so Trash still hides new cloud children while the copy is held.
const origin=(hash,id)=>hash(JSON.stringify(['tree',id]));
function list(db,hash,local) {
  const seen=new Set(),links=[];
  const docs=new Map(),tasks=new Map(),names=new Map(),taken=new Set();
  const dirs=new Map(),chains=new Map(),parents=new Set();
  let skipped=0;
  let bytes=0;
  if(local&&has(db,'os_merge_receipts')){
    for(const r of db.all('SELECT stamp,category,target FROM os_merge_receipts')){
      if(r.category==='tree')links.push(r);
      else seen.add(r.stamp);
    }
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
    check(folders.size===entries.length);
    for (const row of entries)parents.add(row.parent);
    const path=row=>{
      const parts=[];
      while(row.parent!==''){
        row=folders.get(row.parent);
        if(!row || row.kind!=='folder' || row.removed!=null || typeof row.id!=='string' ||
          !textId.test(row.id) || !filename(row.title) || parts.length>=12)return null;
        parts.unshift(row.id);
      }
      return parts;
    };
    for(const r of entries){
      if(local) {
        taken.add(r.id);
        if(r.removed==null && r.parent==='' && filename(r.title))names.set(folded(r.title),r.id);
      }
      if(r.removed!=null||!['text','folder'].includes(r.kind))continue;
      const chain=path(r);
      if(!chain)continue;
      const route=chain.map(id=>folders.get(id).title);
      if(r.kind==='folder'){
        if(chain.length>=12 || typeof r.id!=='string'||!textId.test(r.id)||!filename(r.title))continue;
        const dir={kind:'folder',id:r.id,title:r.title,text:'',path:route};
        dir.stamp=hash(JSON.stringify(['folder',dir.id,dir.title]));
        dirs.set(r.id,dir);
        chains.set(r.id,[...chain,r.id]);
        continue;
      }
      if(typeof r.id!=='string'||!textId.test(r.id)||!filename(r.title)||!text(r.text,131072)){skipped++;continue;}
      bytes+=utf8.encode(r.text).byteLength;
      check(bytes<=limit,'SAVE_MERGE_LIMIT');
      const doc={kind:'text',id:r.id,title:r.title,text:r.text,path:route};
      chains.set(r.id,chain);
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
  const held=new Set(links.filter(r=>taken.has(r.target)&&!dirs.has(r.target)).map(r=>r.stamp.split('.')[0]));
  const linked=new Set(links.map(r=>r.target));
  return {docs,tasks,names,taken,seen,skipped,dirs,chains,parents,held,linked};
}
// A historical preview is limited to the same live user items on all three
// sides. A later schema can add privacy flags, so do not infer visibility
// from an older subset of the columns. A primary key precludes duplicate IDs.
const columns={
  os_documents:new Set(['id','parent','kind','title','title_key','rev','updated','removed','size','body']),
  todos:new Set(['id','title','note','due_at','done_at','created_by','created_at'])
};
function historySchema(db) {
  for(const table of Object.keys(columns))if(has(db,table)){
    const fields=db.all('PRAGMA table_xinfo('+table+')');
    check(fields.length===columns[table].size&&fields.every(r=>
      columns[table].has(r.name)&&r.pk===(r.name==='id'?1:0)),'SAVE_OLD');
  }
}

// Only these sets survive closing the latest, read-only database. No old
// or new chat, document body or task note is needed to compute eligibility.
export function historyScope(db) {
  historySchema(db);
  const files=new Set(),folders=new Set(),tasks=new Map();
  if(has(db,'os_documents')){
    bound(db,'os_documents',['id','parent','kind','title','removed'],'');
    const rows=db.all(`SELECT id,parent,kind,title FROM os_documents
      WHERE removed IS NULL AND kind IN ('text','folder') LIMIT 2001`);
    const live=new Map(rows.map(r=>[r.id,r]));
    check(live.size===rows.length&&rows.length<=2000,'SAVE_MERGE_LIMIT');
    const valid=r=>r&&typeof r.id==='string'&&textId.test(r.id)&&filename(r.title);
    for(const item of rows){
      if(!valid(item))continue;
      let r=item,depth=Number(item.kind==='folder');
      while(r.parent!==''){
        r=live.get(r.parent);
        if(!valid(r)||r.kind!=='folder'||++depth>12){r=null;break;}
      }
      if(r)(item.kind==='folder'?folders:files).add(item.id);
    }
  }
  if(has(db,'todos')){
    bound(db,'todos',['id','created_at']," WHERE created_by='user'");
    for(const t of db.all("SELECT id,created_at FROM todos WHERE created_by='user' LIMIT 5001")){
      if(typeof t.id!=='string'||!taskId.test(t.id)||t.id.startsWith('td_note_')||
          !t.created_at||!validTime(t.created_at))continue;
      tasks.set(t.id,t.created_at);
    }
  }
  return {files,folders,tasks};
}

function label(title,suffix,max) {
  const characters=Array.from(title);
  while(characters.length && characters.join('').length+suffix.length>max)characters.pop();
  return characters.join('').trimEnd()+suffix;
}

// Reserve names per destination, even for unchecked rows. Checking a second
// item must never rename an item the user has already reviewed.
function namePool(keys,max,rev) {
  const used=new Set(keys),nextIndex=new Map();
  return (name,force=false)=>{
    const key=folded(name);
    if(!force&&!used.has(key)){used.add(key);return name;}
    let i=nextIndex.get(key)||0,next;
    do {next=label(name,' (r'+rev+(i?'-'+i:'')+')',max);i++;}while(used.has(folded(next)));
    used.add(folded(next));
    nextIndex.set(key,i);
    return next;
  };
}
function plan(local,other,rev,hash,tree,history) {
  const entries=[];
  const titles=new Map(Array.from(local.tasks.values(),r=>[folded(r.title),r]));
  const copied=new Set(),folders=new Map();
  const names=new Map([['',namePool(local.names.keys(),100,rev)]]);
  const taskTitle=namePool(titles.keys(),120,rev);
  let same=0,skipped=other.skipped;
  // Never restore a local removal implicitly. A new cloud child with its own
  // ID can also belong to a directory that was sent to Trash on this device.
  const blocked=new Set();
  for(const id of other.dirs.keys()){
    if(local.taken.has(id)&&!local.dirs.has(id)||local.held.size&&local.held.has(origin(hash,id)))blocked.add(id);
  }
  function visible(chain) {
    return chain.every(id=>!blocked.has(id));
  }
  function branch(chain) {
    if(!tree)return [];
    let parent='';
    return chain.map(source=>{
      if(!folders.has(source)){
        const src=other.dirs.get(source);
        const title=names.get(parent)(src.title);
        // New directories only. Do not adopt existing folders or reveal
        // local orphans with a dangling parent reference.
        let id,n=0;
        do {
          id='merge_dir_'+hash(JSON.stringify([rev,source,parent,n++])).slice(0,40);
          check(n<=10000,'SAVE_MERGE_LIMIT');
        }while(local.taken.has(id)||local.parents.has(id)||local.linked.has(id)||copied.has(id)||other.chains.has(id));
        copied.add(id);
        names.set(id,namePool([],100,rev));
        folders.set(source,{id,title,parent,renamed:title!==src.title,origin:origin(hash,source)});
      }
      const result=folders.get(source);
      parent=result.id;
      return result;
    });
  }
  function entry(src,match,chain=[]) {
    // A second copy gets a new identity but keeps the event duration and
    // the private prefix used by role tools and auto-subscription feeds.
    const meeting=src.kind==='task' && /^td_note_meet_(15|30|45|60|90|120|150|180)_/.exec(src.id);
    // A historical draft may contain text removed before sharing was
    // enabled. Even opting into a date cannot grant readers new access.
    const prefix=history?'td_note_restore_':meeting?meeting[0]+'merge_':
      src.id.startsWith('td_note_')?'td_note_merge_':'td_merge_';
    const issued=(src.kind==='text'?'merge_':prefix)+src.stamp.slice(0,40);
    const id=local.taken.has(src.id)||copied.has(src.id)?issued:src.id;
    if(local.taken.has(id)||copied.has(id)){skipped++;return;}
    copied.add(id);
    const path=branch(chain);
    const title=src.kind==='task'?taskTitle(src.title,!!match):
      names.get(path.at(-1)?.id||'')(src.title,!path.length&&!!match);
    const conflict=local.taken.has(src.id)||!!match||title!==src.title||path.some(d=>d.renamed);
    entries.push({kind:src.kind,remote:src,local:match||null,
      id,stamp:src.stamp,title,conflict,branch:path});
  }
  for(const src of other.docs.values()){
    const chain=other.chains.get(src.id);
    if(history&&(!local.docs.has(src.id)||!history.files.has(src.id)||
        !chain.every(id=>local.dirs.has(id)&&history.folders.has(id)))){
      skipped++;continue;
    }
    if(!visible(chain)||local.taken.has(src.id)&&!local.docs.has(src.id)){skipped++;continue;}
    const match=local.docs.get(src.id)||(!(tree&&chain.length)&&local.docs.get(local.names.get(folded(src.title))));
    if(local.seen.has(src.stamp)||match?.text===src.text&&match.title===src.title){same++;continue;}
    entry(src,match,chain);
  }
  if(tree)for(const src of other.dirs.values()){
    // A folder containing only private, unsupported or trashed items is not
    // empty. Never use its name to advertise those items in the picker.
    if(other.parents.has(src.id))continue;
    const chain=other.chains.get(src.id);
    if(!visible(chain)){skipped++;continue;}
    if(local.seen.has(src.stamp)||local.dirs.has(src.id)){same++;continue;}
    const path=branch(chain);
    const {id,title}=path.at(-1);
    entries.push({kind:'folder',remote:src,local:null,id,stamp:src.stamp,title,
      conflict:path.some(d=>d.renamed),branch:path});
  }
  for(const src of other.tasks.values()){
    if(history&&(src.id.startsWith('td_note_')||local.tasks.get(src.id)?.created!==src.created||
        history.tasks.get(src.id)!==src.created)){
      skipped++;continue;
    }
    const match=local.tasks.get(src.id)||titles.get(folded(src.title));
    if(local.taken.has(src.id)&&!local.tasks.has(src.id)){skipped++;continue;}
    if(local.seen.has(src.stamp)||match?.title===src.title && match.text===src.text && match.due===src.due && match.done===src.done){same++;continue;}
    entry(src,match);
  }
  entries.sort((a,b)=>Number(b.conflict)-Number(a.conflict));
  return {entries,same,skipped};
}

// File and task receipt keys deliberately keep their original format. Bind
// folder placement to this preview separately, including every target ID.
function signature(v,hash) {
  const folders=new Map();
  for(const r of v.entries)for(const d of r.branch)folders.set(d.id,d);
  return hash(JSON.stringify([Array.from(folders.values()),v.entries.map(r=>[
    r.stamp,r.local?.stamp,r.local?.path,r.id,r.title,r.conflict,r.branch.at(-1)?.id
  ])]));
}
function present({entries,same,skipped}) {
  const copy=r=>r?{...r,path:r.path?.slice()}:null;
  return {entries:entries.map(r=>({...r,remote:copy(r.remote),local:copy(r.local),
    branch:r.branch.map(({id,parent,title})=>({id,parent,title}))})),same,skipped};
}

export function compare(host,remote,rev,history=null) {
  const {db,hash}=host;
  check(Number.isSafeInteger(rev)&&rev>0);
  check(host.current(),'SAVE_STALE');
  if(history){historySchema(remote);historySchema(db);}
  const other=list(remote,hash,false);
  const local=list(db,hash,true);
  const flat=plan(local,other,rev,hash,false,history);
  const nested=!history&&other.dirs.size?plan(local,other,rev,hash,true):null;
  return review(host,rev,flat,nested,history,tree=>{
    if(history)historySchema(db);
    return plan(list(db,hash,true),other,rev,hash,tree,history);
  });
}

// A selected historical excerpt becomes a new ordinary text file. Share
// the transaction, naming rules, receipt and limits of the file picker.
// No reading of unrelated local task notes or file contents is required.
export function reviewExcerpts(host,rev,rows){
  const {db,hash}=host;
  check(Number.isSafeInteger(rev)&&rev>0);
  check(host.current(),'SAVE_STALE');
  function build(){
    const names=[],taken=new Set(),seen=new Set(),entries=[];
    if(has(db,'os_documents')){
      bound(db,'os_documents',['id','parent','title','removed'],'');
      for(const r of db.all("SELECT id,parent,title_key,removed FROM os_documents")){
        taken.add(r.id);
        if(r.parent===''&&r.removed===null)names.push(r.title_key);
      }
    }
    if(has(db,'os_merge_receipts')){
      const items=db.all("SELECT stamp FROM os_merge_receipts WHERE category='excerpt' LIMIT 20001");
      check(items.length<=20000,'SAVE_MERGE_LIMIT');
      for(const row of items)seen.add(row.stamp);
    }
    const name=namePool(names,100,rev);
    let same=0;
    for(const row of rows()){
      const {remote,local,stamp}=row;
      const id='copy_'+stamp.slice(0,40);
      if(seen.has(stamp)||taken.has(id)){same++;continue;}
      taken.add(id);
      entries.push({kind:'text',id,stamp,title:name(row.name),remote,local,conflict:true,branch:[]});
    }
    return {entries,same,skipped:0};
  }
  return review(host,rev,build(),null,true,build,true);
}
function review(host,rev,flat,nested,history,refresh,excerpts=false) {
  const {db,hash}=host;
  const sig=signature(flat,hash);
  const treeSig=nested?.entries.some(r=>r.branch.length)?signature(nested,hash):null;
  let used=false;
  function recheck(tree) {
    const fresh=refresh(tree);
    check(signature(fresh,hash)===(tree?treeSig:sig),'SAVE_STALE');
    return fresh;
  }
  function current() {
    if(used||!host.current())return false;
    try {recheck(false);return true;} catch {return false;}
  }
  function apply(stamps,tree=false,dates=false) {
    check(!used&&host.current()&&(tree===false||tree===true&&treeSig),'SAVE_STALE');
    check(Array.isArray(stamps)&&stamps.length>0&&stamps.length<=50&&new Set(stamps).size===stamps.length,'SAVE_MERGE_LIMIT');
    check(dates===false||history&&!excerpts&&dates===true,'SAVE_STALE');
    const fresh=recheck(tree);
    const wanted=new Set(stamps);
    const picked=fresh.entries.filter(r=>wanted.has(r.stamp));
    check(picked.length===stamps.length,'SAVE_STALE');
    const dirs=new Map();
    for(const r of picked)for(const d of r.branch)dirs.set(d.id,d);
    const writes=dirs.size+picked.filter(r=>r.kind!=='folder').length;
    check(writes<=50&&picked.reduce((n,r)=>n+utf8.encode(r.remote.text).length,0)<=2*1024*1024,'SAVE_MERGE_LIMIT');
    const now=host.now();
    used=true;
    const result=db.tx(()=>{
      db.run(`CREATE TABLE IF NOT EXISTS os_merge_receipts(
        stamp TEXT PRIMARY KEY, category TEXT NOT NULL, target TEXT NOT NULL, revision INTEGER NOT NULL, created INTEGER NOT NULL)`);
      let files=0,tasks=0;
      const record=(stamp,kind,id)=>db.run(
        'INSERT INTO os_merge_receipts(stamp,category,target,revision,created) VALUES(?,?,?,?,?)',stamp,kind,id,rev,now);
      for(const {id,parent,title,origin} of dirs.values()){
        check(host.current(),'SAVE_STALE');
        host.file({op:'create',id,parent,title,kind:'folder'});
        record(origin+'.'+id,'tree',id);
      }
      for(const row of picked) {
        const {remote:r,id,title}=row;
        check(host.current(),'SAVE_STALE');
        record(r.stamp,excerpts?'excerpt':r.kind,id);
        if(r.kind==='text'){
          host.file({op:'create',id,title,kind:'text',parent:row.branch.at(-1)?.id||'',text:r.text});
          files++;
        }else if(r.kind==='task'){
          db.run("INSERT INTO todos(id,title,note,due_at,done_at,created_by,created_at) VALUES(?,?,?,?,?,'user',?)",
            id,title,r.text,history&&!dates?null:r.due,r.done,r.created);
          tasks++;
        }
      }
      check(host.current(),'SAVE_STALE');
      return dirs.size?{files,tasks,folders:dirs.size}:{files,tasks};
    });
    // Notification subscribers cannot roll back the transaction.
    try{host.changed?.(result);}catch{/* refresh on next load */}
    return result;
  }
  return {...present(flat),tree:treeSig?present(nested):null,apply,...(history?{current}:{})};
}
