/* WARMTH OS virtual documents. Inside the current SQLite save. Not a device
   filesystem, network share, cloud tool or implicit model context.
   A folder is private until its owner shares it with one character (os_shares).
   os/ws-tools.js asks for the owner's confirmation before every write. */
(function(root){
  'use strict';
  const ID=/^[a-z0-9_-]{12,64}$/i;
  const limit=128*1024,capacity=16*1024*1024,items=2000,depth=12;
  // Binary originals live next to other uploads, not in the SQLite file.
  // The row keeps a small JSON receipt so versions, trash and backup work.
  const assetLimit=8*1024*1024,assetCapacity=24*1024*1024;
  const assetUrl=/^\/uploads\/wf_[a-z0-9_]{6,80}\.[a-z0-9]{1,8}$/i;
  const encoder=new TextEncoder();
  function require(ok,reason='invalid_file',status=400) {
    if (!ok) throw Object.assign(new Error(reason),{status});
  }
  function normalized(raw) {
    require(typeof raw==='string','bad_filename');
    const title=raw.normalize('NFC').trim();
    require(title.length>0 && title.length<=100 && !/^(?:\.|\.\.)$|[\\/\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(title),'bad_filename');
    return {title,key:title.normalize('NFKC').toLowerCase()};
  }
  const valid=id=>typeof id==='string'&&ID.test(id);
  const fields='id,parent,kind,title,rev,updated,removed,size';
  const schema=[
    `CREATE TABLE IF NOT EXISTS os_documents (
      id TEXT PRIMARY KEY, parent TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, title_key TEXT NOT NULL,
      rev INTEGER NOT NULL, updated INTEGER NOT NULL, removed INTEGER, size INTEGER NOT NULL, body TEXT NOT NULL)`,
    'CREATE UNIQUE INDEX IF NOT EXISTS os_doc_name ON os_documents(parent,title_key) WHERE removed IS NULL',
    'CREATE INDEX IF NOT EXISTS os_doc_updated ON os_documents(removed,updated)',
    `CREATE TABLE IF NOT EXISTS os_revisions (
      doc TEXT NOT NULL, rev INTEGER NOT NULL, updated INTEGER NOT NULL, size INTEGER NOT NULL,
      body TEXT NOT NULL, PRIMARY KEY(doc,rev))`,
    `CREATE TABLE IF NOT EXISTS os_stage (
      doc TEXT PRIMARY KEY, castings TEXT NOT NULL, position TEXT NOT NULL, last TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS os_stage_story (
      doc TEXT PRIMARY KEY, base INTEGER NOT NULL, visual TEXT NOT NULL, slots TEXT NOT NULL, size INTEGER NOT NULL)`,
    // Folder grants, one row per character. Absent means not shared. 'x' is an
    // exception inside a shared parent. Older releases ignore both tables.
    `CREATE TABLE IF NOT EXISTS os_shares (
      dir TEXT NOT NULL, actor TEXT NOT NULL, mode TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(dir,actor))`,
    'CREATE INDEX IF NOT EXISTS os_shares_actor ON os_shares(actor,dir)',
    `CREATE TABLE IF NOT EXISTS os_edits (
      doc TEXT NOT NULL, rev INTEGER NOT NULL, actor TEXT NOT NULL, PRIMARY KEY(doc,rev))`
  ];
  // Compute visibility by walking ancestors, not by copying a privacy flag
  // onto each descendant. A trashed parent immediately hides the subtree.
  function ancestors(id,lookup) {
    const dirs=[];
    while(id) {
      const row=lookup(id);
      if (!row || row.kind!=='folder' || row.removed!=null || dirs.length>=depth) return null;
      dirs.push(row);
      id=row.parent;
    }
    return dirs.reverse();
  }
  // Searchable metadata only. Respect every ancestor, including moves
  // to the trash, and never read document text, attachments or revisions.
  function findTitles({db,current},id) {
    require(current()===true,'profile_changed',409);
    // A first Home search must not create the virtual file tables or
    // invalidate concurrent character/message searches for this profile.
    if(!db.get("SELECT 1 FROM sqlite_master WHERE type='table' AND name='os_documents'"))return [];
    require(id===undefined||valid(id));
    const rows=db.all(`SELECT ${fields} FROM os_documents
      WHERE removed IS NULL AND kind IN ('text','folder','knowledge','stage','file')
      ORDER BY updated DESC,id LIMIT ${items}`);
    const index=new Map(rows.map(r=>[r.id,r]));
    const found=[];
    for(const row of rows){
      if(id!==undefined&&row.id!==id)continue;
      const chain=ancestors(row.parent,key=>index.get(key));
      if (!chain)continue;
      found.push({id:row.id,kind:row.kind,rev:row.rev,title:row.title,updated:row.updated,
        parent:row.parent,dir:chain.at(-1)?.title||''});
    }
    return found;
  }
  // ---------- What one character may see ----------
  // Resolved from the live tree on every call. Nothing is copied to children,
  // so moving a folder out of a shared project ends the access immediately.
  const sharedKinds=['folder','text','table','file'];
  const actorId=id=>typeof id==='string'&&/^[\w:.-]{1,80}$/.test(id);
  function walk(chain,grants) {
    let mode='',start=0;
    chain.forEach((dir,i)=>{
      const own=grants.get(dir.id);
      if (own===undefined)return;
      const next=own==='x'?'':own;
      if (!mode&&next)start=i;
      mode=next;
    });
    return mode?{mode,start}:null;
  }
  function project(db,actor) {
    if (!actorId(actor))return [];
    const grants=new Map(db.all('SELECT dir,mode FROM os_shares WHERE actor=?',actor).map(g=>[g.dir,g.mode]));
    if (!grants.size)return [];
    const rows=db.all('SELECT '+fields+' FROM os_documents WHERE removed IS NULL ORDER BY title_key,id LIMIT '+items);
    const index=new Map(rows.map(r=>[r.id,r])),names=new Map(),found=[];
    for (const row of rows) {
      if (!sharedKinds.includes(row.kind))continue;
      const chain=ancestors(row.parent,id=>index.get(id));
      if (!chain)continue;
      if (row.kind==='folder')chain.push(row);
      const hit=walk(chain,grants);
      if (hit)found.push({row,mode:hit.mode,chain:chain.slice(hit.start)});
    }
    // Two shared folders may have the same title under different parents.
    // Never print the private parent to tell them apart.
    const roots=new Map(found.map(f=>[f.chain[0].id,f.chain[0].title]));
    for (const id of [...roots.keys()].sort()) {
      const title=roots.get(id),same=[...names.values()];
      let name=title,n=2;
      while(same.includes(name))name=title+' ('+n+++')';
      names.set(id,name);
    }
    return found.map(({row,mode,chain})=>({id:row.id,kind:row.kind,title:row.title,rev:row.rev,updated:row.updated,size:row.size,
      mode:row.kind==='table'?'r':mode,top:row.id===chain[0].id,
      path:[names.get(chain[0].id),...chain.slice(1).map(d=>d.title),...(row.kind==='folder'?[]:[row.title])].join('/')}));
  }
  // Used on every chat turn, before any file page has been opened.
  function shared({db,current},actor) {
    require(current()===true,'profile_changed',409);
    if (db.all("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('os_documents','os_shares')").length<2)return [];
    return project(db,actor);
  }
  // Every upload still referenced by a live, trashed or older version.
  function assets(db) {
    if (db.all("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('os_documents','os_revisions')").length<2)return new Set();
    return new Set(db.all(`SELECT json_extract(body,'$.url') AS url FROM os_documents WHERE kind='file' AND json_valid(body)
      UNION SELECT json_extract(r.body,'$.url') FROM os_revisions r JOIN os_documents d ON d.id=r.doc
      WHERE d.kind='file' AND json_valid(r.body)`).map(r=>r.url).filter(Boolean));
  }
  function open(host) {
    const {db}=host;
    function clock() {
      require(host.current()===true,'profile_changed',409);
      const now=host.now();
      require(Number.isSafeInteger(now)&&now>0,'invalid_clock',409);
      return now;
    }
    clock();
    db.tx(()=>{for (const statement of schema)db.run(statement);});
    const one=id=>db.get('SELECT '+fields+' FROM os_documents WHERE id=?',id);
    const usage=()=>db.get(`SELECT (SELECT count(*) FROM os_documents) AS count,
      coalesce((SELECT sum(size) FROM os_documents),0)+coalesce((SELECT sum(size) FROM os_revisions),0)+
      coalesce((SELECT sum(size) FROM os_stage_story),0) AS bytes`);
    function checkCapacity(){
      clock();
      require(usage().bytes<=capacity,'out_of_space',409);
    }
    const path=(id,lookup=one)=>ancestors(id,lookup);
    function visible(id,topic) {
      clock();
      const row=valid(id)&&one(id);
      return !!row && row.removed==null && (topic!=='table.saved'||row.kind==='table') &&
        (!topic?.startsWith('stage.')||row.kind==='stage') && !!path(row.parent);
    }
    function listing({parent='',q='',trash=false,cursor=0,folders=false,stage=false,writing=false}={}) {
      clock();
      require(typeof q==='string'&&q.length<=120 && (parent===''||valid(parent)) &&
        Number.isSafeInteger(cursor)&&cursor>=0&&cursor<=items);
      const all=db.all('SELECT '+fields+' FROM os_documents ORDER BY updated DESC,id LIMIT '+items);
      const index=new Map(all.map(d=>[d.id,d]));
      const get=k=>index.get(k);
      const dir=path(parent,get);
      require(dir,'missing_file',404);
      const term=q.trim().normalize('NFKC').toLowerCase();
      const found=[],pages=folders?items:50;
      for (const r of all) {
        if (folders && r.kind!=='folder' || stage && r.kind!=='stage')continue;
        if (writing && !['text','stage'].includes(r.kind))continue;
        if (trash) {
          if (r.removed==null)continue;
        } else {
          if (r.removed!=null || (!term&&!folders&&!stage&&!writing&&r.parent!==parent)) continue;
          if ((term||folders||stage||writing) && !path(r.parent,get))continue;
        }
        if (term&&!r.title.normalize('NFKC').toLowerCase().includes(term))continue;
        found.push(r);
      }
      const {count,bytes}=usage();
      // The row of an uploaded file is only a receipt. Show the file's own size.
      const shown=found.slice(cursor,cursor+pages).map(r=>r.kind!=='file'?r:{...r,
        size:db.get("SELECT json_extract(body,'$.bytes') AS n FROM os_documents WHERE id=? AND json_valid(body)",r.id)?.n||0});
      // How many characters can reach each folder right now, grants from a
      // parent and exceptions included. Never only the rows on the folder.
      const grants=new Map(),shares={},reach=chain=>[...grants.values()].filter(own=>walk(chain,own)).length;
      for (const g of db.all('SELECT dir,actor,mode FROM os_shares')) {
        if (!grants.has(g.actor))grants.set(g.actor,new Map());
        grants.get(g.actor).set(g.dir,g.mode);
      }
      if (grants.size&&!trash)for (const r of [...(dir.length?[dir.at(-1)]:[]),...shown]) {
        const chain=r.kind==='folder'&&path(r.id,get),n=chain?reach(chain):0;
        if (n)shares[r.id]=n;
      }
      const inherited=!!dir.length&&!db.get('SELECT 1 FROM os_shares WHERE dir=?',dir.at(-1).id);
      return {items:shown,dir,inherited,total:found.length,shares,assets:stored(),assetCapacity,assetLimit,
        next:found.length>cursor+pages?cursor+pages:null,count,bytes,capacity,limit};
    }
    function read(id,rev=0) {
      clock();
      require(valid(id)&&Number.isSafeInteger(rev)&&rev>=0);
      const row=one(id);
      require(row && row.removed==null && path(row.parent),'missing_file',404);
      const source=rev && rev!==row.rev?db.get('SELECT body,rev,updated FROM os_revisions WHERE doc=? AND rev=?',id,rev):
        db.get('SELECT body,rev,updated FROM os_documents WHERE id=?',id);
      require(source,'missing_file',404);
      const history=db.all('SELECT rev,updated,size FROM os_revisions WHERE doc=? ORDER BY rev DESC LIMIT 50',id);
      const edits=Object.fromEntries(db.all('SELECT rev,actor FROM os_edits WHERE doc=?',id).map(e=>[e.rev,e.actor]));
      return {...row,body:source.body,at:source.updated,reading:source.rev,history,edits};
    }
    function height(id) {
      const rows=db.all(`WITH RECURSIVE dirs(id,seq) AS (
        SELECT ?,1 UNION ALL SELECT d.id,dirs.seq+1 FROM os_documents d JOIN dirs ON d.parent=dirs.id
        WHERE d.kind='folder' AND d.removed IS NULL AND dirs.seq<=?
      ) SELECT max(seq) n FROM dirs`,id,depth);
      return rows[0].n;
    }
    function destination(parent,id,isFolder) {
      require(parent===''||valid(parent));
      const dir=path(parent);
      require(dir && !dir.some(x=>x.id===id),'invalid_folder',409);
      if (isFolder) require(dir.length+height(id)<=depth,'folder_depth',409);
    }
    function space(body,newFile=false) {
      require(typeof body==='string'&&body.length<=limit&&!body.includes('\u0000'),'too_large');
      const size=encoder.encode(body).byteLength, u=usage();
      require(size<=limit,'too_large');
      require(u.bytes+size<=capacity&&(!newFile||u.count<items),'out_of_space',409);
      return size;
    }
    function unique(parent,key,id) {
      require(!db.get('SELECT 1 FROM os_documents WHERE parent=? AND title_key=? AND id<>? AND removed IS NULL',parent,key,id),'name_conflict',409);
    }
    function write(body) {
      const now=clock();
      const {op,id,rev}=body;
      require(valid(id));
      const result=db.tx(()=>{
        const row=one(id);
        if (op==='create') {
          const {kind,parent='',text=''}=body,{title,key}=normalized(body.title);
          require(['text','folder','table'].includes(kind) && (kind!=='folder'||!text) && (kind!=='table'||!!text));
          if (row) {
            require(row.rev===1 && row.parent===parent && row.kind===kind && row.title===title &&
              visible(id) && db.get('SELECT body FROM os_documents WHERE id=?',id).body===text,'file_changed',409);
            return {...row,duplicate:true};
          }
          const size=space(text,true);
          destination(parent,id,kind==='folder');
          unique(parent,key,id);
          db.run('INSERT INTO os_documents(id,parent,kind,title,title_key,rev,updated,size,body) VALUES(?,?,?,?,?,1,?,?,?)',
            id,parent,kind,title,key,now,size,text);
        } else {
          require(row,'missing_file',404);
          require(row.rev===rev,'file_changed',409);
          if (op==='restore'||op==='purge') require(row.removed!=null,'file_changed',409);
          else require(row.removed==null && path(row.parent),'missing_file',404);
          if (op==='purge') {
            require(body.confirm===row.title,'confirm_required');
            require(!db.get('SELECT 1 FROM os_documents WHERE parent=? LIMIT 1',id),'not_empty',409);
            if (row.kind==='stage'){
              db.run('DELETE FROM os_stage_story WHERE doc=?',id);
              db.run('DELETE FROM os_stage WHERE doc=?',id);
            }
            db.run('DELETE FROM os_revisions WHERE doc=?',id);
            db.run('DELETE FROM os_shares WHERE dir=?',id);
            db.run('DELETE FROM os_edits WHERE doc=?',id);
            db.run('DELETE FROM os_documents WHERE id=?',id);
            return {id,purged:true};
          }
          if (op==='trash') db.run('UPDATE os_documents SET removed=? WHERE id=?',now,id);
          else if (['move','rename','restore'].includes(op)) {
            const parent=op==='rename'?row.parent:op==='restore'&&body.parent===undefined?row.parent:body.parent;
            const {title,key}=normalized(op==='move'?row.title:body.title??row.title);
            destination(parent,id,row.kind==='folder');
            unique(parent,key,id);
            db.run('UPDATE os_documents SET removed=NULL,title=?,title_key=?,parent=? WHERE id=?',title,key,parent,id);
          } else if (op==='edit'||op==='revert') {
            require(row.kind==='text'||row.kind==='file'&&op==='revert','read_only',409);
            const text=op==='revert'?read(id,body.at).body:body.text;
            const size=space(text);
            if (text===db.get('SELECT body FROM os_documents WHERE id=?',id).body) return {...row,duplicate:true};
            db.run(`INSERT INTO os_revisions(doc,rev,updated,size,body)
              SELECT id,rev,updated,size,body FROM os_documents WHERE id=?`,id);
            db.run('UPDATE os_documents SET body=?,size=? WHERE id=?',text,size,id);
          } else require(false);
          db.run('UPDATE os_documents SET rev=rev+1,updated=? WHERE id=?',now,id);
        }
        clock();
        return one(id);
      });
      if (!result.duplicate) {
        try { host.changed?.(result,op); } catch { /* already durable */ }
      }
      return result;
    }
    // ---------- Binary files ----------
    // The caller has already stored the bytes. `src` is the plain content a
    // generated document was built from, so it can be read and rebuilt.
    const stored=()=>db.get(`SELECT coalesce((SELECT sum(json_extract(body,'$.bytes')) FROM os_documents WHERE kind='file' AND json_valid(body)),0)+
      coalesce((SELECT sum(json_extract(r.body,'$.bytes')) FROM os_revisions r JOIN os_documents d ON d.id=r.doc
        WHERE d.kind='file' AND json_valid(r.body)),0) AS n`).n;
    function receipt(asset) {
      require(asset&&assetUrl.test(asset.url)&&Number.isSafeInteger(asset.bytes)&&asset.bytes>0);
      require(asset.bytes<=assetLimit,'too_large');
      require(asset.src===undefined||typeof asset.src==='string'&&asset.src.length<=60000,'too_large');
      return JSON.stringify({v:1,url:asset.url,bytes:asset.bytes,
        mime:/^[\w.+-]{1,60}\/[\w.+-]{1,90}$/.test(asset.mime||'')?asset.mime:'application/octet-stream',
        ext:/^[a-z0-9]{1,8}$/.test(asset.ext||'')?asset.ext:'bin',...(asset.src!==undefined?{src:asset.src}:{})});
    }
    function commitFile({id,parent='',title,rev=0,asset}) {
      const now=clock(),text=receipt(asset),name=normalized(title);
      require(valid(id)&&Number.isSafeInteger(rev)&&rev>=0);
      const result=db.tx(()=>{
        const row=one(id);
        require(stored()+asset.bytes<=assetCapacity,'asset_space',409);
        if (!row) {
          require(!rev,'missing_file',404);
          const size=space(text,true);
          destination(parent,id,false);
          unique(parent,name.key,id);
          db.run("INSERT INTO os_documents(id,parent,kind,title,title_key,rev,updated,size,body) VALUES(?,?,'file',?,?,1,?,?,?)",
            id,parent,name.title,name.key,now,size,text);
        } else {
          require(row.kind==='file'&&row.removed==null&&path(row.parent),'missing_file',404);
          require(row.rev===rev,'file_changed',409);
          const size=space(text);
          db.run(`INSERT INTO os_revisions(doc,rev,updated,size,body)
            SELECT id,rev,updated,size,body FROM os_documents WHERE id=?`,id);
          db.run('UPDATE os_documents SET body=?,size=?,rev=rev+1,updated=? WHERE id=?',text,size,now,id);
        }
        clock();
        return one(id);
      });
      try { host.changed?.(result,'file'); } catch { /* already durable */ }
      return result;
    }
    // ---------- Sharing a folder with a character ----------
    function sharing(id) {
      clock();
      const row=valid(id)&&one(id);
      require(row&&row.kind==='folder'&&row.removed==null,'missing_file',404);
      const chain=path(row.parent);
      require(chain,'missing_file',404);
      const dirs=[...chain,row],actors=new Map();
      // A move or rename changes what was approved. Track grants separately
      // per actor so two independent choices can still be saved in either order.
      for (const dir of dirs) {
        for (const g of db.all('SELECT actor,mode,updated FROM os_shares WHERE dir=?',dir.id)) {
          let grant=actors.get(g.actor);
          if (!grant)actors.set(g.actor,grant={actor:g.actor,versions:[]});
          grant.versions.push([dir.id,g.mode,g.updated]);
          grant.mode=g.mode==='x'?'':g.mode;
          grant.from=dir.id===id||!grant.mode?'':dir.title;
        }
      }
      return {id,title:row.title,tree:JSON.stringify(dirs.map(d=>[d.id,d.rev])),
        grants:[...actors.values()].map(({actor,mode,from,versions})=>({
          actor,mode,...(from?{from}:{}),stamp:JSON.stringify(versions)
        }))};
    }
    function share({id,actor,mode,expected}) {
      const now=clock();
      require(actorId(actor)&&['','r','w'].includes(mode));
      const result=db.tx(()=>{
        const row=valid(id)&&one(id),chain=row&&path(row.parent);
        require(row&&row.kind==='folder'&&row.removed==null&&chain,'missing_file',404);
        if (expected!==undefined) {
          const before=sharing(id);
          const prior=before.grants.find(g=>g.actor===actor);
          require(expected?.tree===before.tree && expected.stamp===(prior?.stamp||''),'file_changed',409);
        }
        db.run('DELETE FROM os_shares WHERE dir=? AND actor=?',id,actor);
        const grants=new Map(db.all('SELECT dir,mode FROM os_shares WHERE actor=?',actor).map(g=>[g.dir,g.mode]));
        const inherited=walk(chain,grants)?.mode||'';
        if (mode!==inherited)db.run('INSERT INTO os_shares(dir,actor,mode,updated) VALUES(?,?,?,?)',id,actor,mode||'x',now);
        return sharing(id);
      });
      try { host.changed?.({id,rev:0,kind:'folder'},'share'); } catch { /* already durable */ }
      return result;
    }
    const forget=actor=>{db.run('DELETE FROM os_shares WHERE actor=?',actor);};
    // ---------- The character's side ----------
    // Paths start at the shared folder. Errors never say whether something
    // exists outside of it.
    const clean=p=>String(p??'').split('/').map(x=>x.normalize('NFKC').trim().toLowerCase()).filter(Boolean).join('/');
    function find(view,at) {
      const key=clean(at);
      return view.find(v=>clean(v.path)===key||v.id===at);
    }
    function agentList(actor,at='') {
      clock();
      const view=project(db,actor);
      if (!clean(at))return {items:view.slice(0,200),total:view.length};
      const dir=find(view,at);
      require(dir&&dir.kind==='folder','missing_file',404);
      const inside=view.filter(v=>v!==dir&&v.path.startsWith(dir.path+'/'));
      return {items:inside.slice(0,200),total:inside.length,dir};
    }
    function agentRead(actor,at) {
      clock();
      const hit=find(project(db,actor),at);
      require(hit&&hit.kind!=='folder','missing_file',404);
      return {...hit,body:db.get('SELECT body FROM os_documents WHERE id=?',hit.id).body};
    }
    // Where a new item would go. Only an existing, editable shared folder.
    function agentPlace(actor,at) {
      clock();
      const view=project(db,actor),parts=String(at??'').split('/').map(x=>x.trim()).filter(Boolean);
      const {title}=normalized(parts.pop()??'');
      const dir=find(view,parts.join('/'));
      require(parts.length&&dir&&dir.kind==='folder','missing_file',404);
      require(dir.mode==='w','read_only',409);
      return {parent:dir.id,rev:dir.rev,title,path:dir.path+'/'+title};
    }
    // A path displayed on a confirmation card is not an identity. A newer
    // file or folder can have exactly the same path and revision. Compare the
    // selected IDs and the live view before using any previously read text.
    function agentCheck(actor,refs) {
      clock();
      if (!actorId(actor)||!Array.isArray(refs)||refs.length>2)return false;
      if (!refs.length)return true;
      const view=project(db,actor),byId=new Map(view.map(item=>[item.id,item]));
      return refs.every(ref=>{
        if (!ref||typeof ref.path!=='string')return false;
        if (ref.op==='list') {
          if (!Number.isSafeInteger(ref.total)||ref.total<0||
              !Array.isArray(ref.items)||ref.items.length!==Math.min(ref.total,200))return false;
          const dir=ref.path&&byId.get(ref.id);
          if (ref.path && !(dir?.path===ref.path && dir.kind==='folder'))return false;
          const children=ref.path ? view.filter(item=>item.path.startsWith(ref.path+'/')) : view;
          return ref.total===children.length && ref.items.every((entry,index)=>{
            const item=children[index];
            return !!entry && item.id===entry.id && item.path===entry.path && item.mode===entry.mode;
          });
        }
        if (ref.op==='place') {
          const dir=byId.get(ref.parent);
          return dir?.kind==='folder' && dir.mode==='w' && dir.rev===ref.rev &&
            dir.path===ref.path.slice(0,ref.path.lastIndexOf('/')) &&
            find(view,dir.path)?.id===dir.id;
        }
        const hit=byId.get(ref.id);
        return !!hit && hit.path===ref.path && hit.rev===ref.rev &&
          (ref.op==='read'||ref.op==='edit' && hit.mode==='w' && find(view,ref.path)?.id===hit.id);
      });
    }
    function checkedTarget(actor,body) {
      if (!Object.hasOwn(body,'workspace'))return;
      const refs=body.workspace?.refs;
      require(agentCheck(actor,refs),'file_changed',409);
      require(typeof body.path==='string','file_changed',409);
      if (!body.path.includes('/') && body.op==null) {
        require(!refs.length && body.rev==null && inboxCurrent(body.workspace.inbox),'file_changed',409);
        return;
      }
      require(!body.workspace.inbox,'file_changed',409);
      const ref=refs[0];
      const editing=body.op==='edit'||(body.op==null&&body.rev!=null);
      require(refs.length===1 && ref.path===body.path &&
        (editing?ref.op==='edit'&&ref.rev===body.rev:ref.op==='place'),'file_changed',409);
    }
    function agentWrite(actor,body) {
      clock();
      // The confirmation card belongs to the shell. This flag only stops a
      // forgotten check, it isn't proof of consent on its own.
      require(body.confirmed===true,'confirm_required',409);
      checkedTarget(actor,body);
      let row;
      if (body.op==='edit') {
        const hit=find(project(db,actor),body.path);
        require(hit,'missing_file',404);
        require(hit.kind==='text'&&hit.mode==='w','read_only',409);
        row=write({op:'edit',id:hit.id,rev:body.rev,text:body.text});
      } else {
        require(body.op==='create'||body.op==='mkdir');
        const {parent,title}=agentPlace(actor,body.path);
        row=write({op:'create',kind:body.op==='mkdir'?'folder':'text',id:body.id,parent,title,text:body.op==='mkdir'?'':body.text});
      }
      if (!row.duplicate)signed(row,actor);
      return {id:row.id,title:row.title,rev:row.rev};
    }
    // A document the character just made. A path without a folder goes to one
    // ordinary, unshared folder. An editable generated file gets a new version.
    const inbox='TA 做的文件';
    // A user can later share the inbox with another character. Keep private
    // deliveries out of shared folders and pin the location on the review.
    function agentInbox() {
      clock();
      for(let i=1;i<200;i++) {
        const name=i===1?inbox:inbox+' ('+i+')';
        const hit=db.get("SELECT id,kind,title,rev FROM os_documents WHERE parent='' AND title_key=? AND removed IS NULL",normalized(name).key);
        if(!hit)return {id:'',title:name,rev:0};
        if(hit.kind==='folder'&&!db.get("SELECT 1 FROM os_shares WHERE dir=? AND mode IN ('r','w') LIMIT 1",hit.id))
          return {id:hit.id,title:hit.title,rev:hit.rev};
      }
      require(false,'name_conflict',409);
    }
    function inboxCurrent(before) {
      if (!before)return false;
      const after=agentInbox();
      return before.id===after.id && before.rev===after.rev && before.title===after.title;
    }
    function agentAsset(actor,body) {
      clock();
      require(body.confirmed===true,'confirm_required',409);
      require(actorId(actor)&&typeof body.path==='string');
      if (body.workspace)require(body.op==null,'file_changed',409);
      checkedTarget(actor,body);
      const inside=body.path.includes('/'),hit=inside&&find(project(db,actor),body.path);
      const editable=hit&&hit.kind==='file'&&JSON.parse(db.get('SELECT body FROM os_documents WHERE id=?',hit.id).body).src!==undefined;
      if (body.workspace && body.rev!=null)require(editable,'file_changed',409);
      if (editable) {
        require(hit.mode==='w','read_only',409);
        const row=commitFile({id:hit.id,title:hit.title,rev:body.rev,asset:body.asset});
        signed(row,actor);
        return {id:row.id,title:row.title,rev:row.rev,path:hit.path};
      }
      let place;
      if (inside)place=agentPlace(actor,body.path);
      else {
        const {title}=normalized(body.path);
        let dir=agentInbox();
        if (!dir.id)dir=write({op:'create',kind:'folder',id:body.id+'_dir',parent:'',title:dir.title,text:''});
        place={parent:dir.id,title,path:dir.title+'/'+title};
      }
      const title=free(place.parent,place.title);
      const row=commitFile({id:body.id,parent:place.parent,title,asset:body.asset});
      signed(row,actor);
      return {id:row.id,title:row.title,rev:row.rev,path:place.path.slice(0,-place.title.length)+title};
    }
    // First free name, "report (2).docx" style.
    function free(parent,title) {
      const dot=title.lastIndexOf('.'),stem=dot>0?title.slice(0,dot):title,ext=dot>0?title.slice(dot):'';
      for (let n=1;n<200;n++) {
        const next=n===1?title:stem+' ('+n+')'+ext;
        if (!db.get('SELECT 1 FROM os_documents WHERE parent=? AND title_key=? AND removed IS NULL',parent,normalized(next).key))return next;
      }
      require(false,'name_conflict',409);
    }
    function signed(row,actor) {
      if (actorId(actor))db.run('INSERT OR REPLACE INTO os_edits(doc,rev,actor) VALUES(?,?,?)',row.id,row.rev,actor);
    }
    // Typed documents share the path, capacity, revision and trash rules.
    // Only typed adapters below can choose the stored kind. The public
    // write API cannot edit a structured document as generic text.
    function commitTyped(kind,{id,title,text,rev},direction) {
      const now=clock();
      require(valid(id)&&typeof direction==='function'&&Number.isSafeInteger(rev)&&rev>=0);
      const name=normalized(title);
      const result=db.tx(()=>{
        const row=one(id);
        if (!row) {
          require(!rev,'missing_file',404);
          const size=space(text,true);
          unique('',name.key,id);
          db.run("INSERT INTO os_documents(id,parent,kind,title,title_key,rev,updated,size,body) VALUES(?,'',?,?,?,1,?,?,?)",
            id,kind,name.title,name.key,now,size,text);
          direction(null,false);
        } else {
          require(row.kind===kind&&row.removed==null&&path(row.parent),'missing_file',404);
          const same=db.get('SELECT body FROM os_documents WHERE id=?',id).body===text;
          const exact=same && row.title===name.title;
          require(row.rev===rev || (exact&&row.rev===rev+1),'file_changed',409);
          const changed=direction(row,same);
          if (!changed&&exact)return {...row,duplicate:true};
          require(row.rev===rev,'file_changed',409);
          unique(row.parent,name.key,id);
          if (!same) {
            const size=space(text);
            db.run(`INSERT INTO os_revisions(doc,rev,updated,size,body)
              SELECT id,rev,updated,size,body FROM os_documents WHERE id=?`,id);
            db.run('UPDATE os_documents SET body=?,size=? WHERE id=?',text,size,id);
          }
          db.run('UPDATE os_documents SET rev=rev+1,updated=?,title=?,title_key=? WHERE id=?',
            now,name.title,name.key,id);
        }
        clock();
        return one(id);
      });
      if (!result.duplicate) {
        try { host.changed?.(result,kind==='stage'?'script':'knowledge'); } catch { /* already durable */ }
      }
      return result;
    }
    const commitScript=(data,direction)=>commitTyped('stage',data,direction);
    const commitKnowledge=data=>commitTyped('knowledge',data,()=>false);
    // A knowledge reference may resolve only the current, visible text.
    // No historical body, directory path or non-text payload leaves here.
    function source(id) {
      clock();
      require(valid(id));
      const row=one(id);
      if (!row || row.kind!=='text' || row.removed!=null || !path(row.parent)) return null;
      return db.get("SELECT id,title,rev,body FROM os_documents WHERE id=? AND length(CAST(body AS BLOB))<=?",id,limit)||null;
    }
    function stageTitles(ids) {
      clock();
      require(ids instanceof Set && ids.size<=items);
      const rows=db.all("SELECT id,kind,parent,removed FROM os_documents WHERE kind='folder' LIMIT "+items);
      const dirs=new Map(rows.map(row=>[row.id,row]));
      const matches=db.all(`SELECT id,title,rev,parent FROM os_documents WHERE kind='stage'
        AND removed IS NULL AND id IN (SELECT value FROM json_each(?)) ORDER BY title_key,id`,
        JSON.stringify(Array.from(ids)));
      return matches.filter(row=>path(row.parent,id=>dirs.get(id))).map(({id,title,rev})=>({id,title,rev}));
    }
    function recentTitles(kind) {
      clock();
      require(['table','stage','text'].includes(kind));
      const rows=db.all('SELECT id,parent,kind,removed,updated FROM os_documents ORDER BY updated DESC,id LIMIT '+items);
      const index=new Map(rows.map(d=>[d.id,d])),get=id=>index.get(id);
      const recent=[];
      for(const row of rows) {
        if(row.kind!==kind||row.removed!=null||!path(row.parent,get))continue;
        recent.push({title:one(row.id).title,at:row.updated});
        if(recent.length===4)break;
      }
      return recent;
    }
    // Only titles for the requested document type. The Agent picker is
    // permanently restricted to Table, regardless of caller-provided fields.
    function catalog(kind,q='',cursor=0) {
      clock();
      require(['table','knowledge','text'].includes(kind));
      require(typeof q==='string'&&q.length<=120&&Number.isSafeInteger(cursor)&&cursor>=0&&cursor<=items);
      const term=q.trim().normalize('NFKC').toLowerCase();
      const rows=db.all("SELECT "+fields+" FROM os_documents WHERE kind IN ('folder',?) ORDER BY updated DESC,id LIMIT "+items,kind);
      const index=new Map(rows.map(d=>[d.id,d])),get=id=>index.get(id);
      const found=rows.filter(r=>r.kind===kind&&r.removed==null&&path(r.parent,get)&&
        (!term||r.title.normalize('NFKC').toLowerCase().includes(term)));
      return {items:found.slice(cursor,cursor+30).map(({id,title,rev,updated,size})=>({id,title,rev,updated,size})),
        next:cursor+30<found.length?cursor+30:null};
    }
    const tableCatalog=(q,cursor)=>catalog('table',q,cursor);
    function tableArchive(sources) {
      clock();
      require(Array.isArray(sources)&&sources.length>=1&&sources.length<=4);
      const seen=new Set();
      return db.tx(()=>{
        const items=sources.map(source=>{
          require(valid(source?.id)&&!seen.has(source.id)&&Number.isSafeInteger(source.rev)&&source.rev>=1);
          seen.add(source.id);
          const row=one(source.id);
          require(row&&row.kind==='table'&&row.removed==null&&path(row.parent),'missing_file',404);
          require(row.rev===source.rev,'file_changed',409);
          const {body}=db.get("SELECT body FROM os_documents WHERE id=? AND kind='table'",row.id);
          require(typeof body==='string'&&encoder.encode(body).length<=limit,'invalid_file');
          return {id:row.id,title:row.title,rev:row.rev,body};
        });
        clock();
        return {items};
      });
    }
    return Object.freeze({sharing,share,forget,commitFile,signed,agentList,agentRead,agentPlace,agentCheck,agentInbox,inboxCurrent,agentWrite,agentAsset,free,visible,listing,stageTitles,read,write,checkCapacity,commitScript,commitKnowledge,source,catalog,recentTitles,tableCatalog,tableArchive});
  }
  root.YWFiles=Object.freeze({open,findTitles,shared,assets,assetLimit});
})(typeof globalThis!=='undefined'?globalThis:this);
