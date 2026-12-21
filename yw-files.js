/* WARMTH OS virtual documents. Inside the current SQLite save. Not a device
   filesystem, network share, cloud tool or implicit model context. */
(function(root){
  'use strict';
  const ID=/^[a-z0-9_-]{12,64}$/i;
  const limit=128*1024,capacity=16*1024*1024,items=2000,depth=12;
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
      doc TEXT PRIMARY KEY, base INTEGER NOT NULL, visual TEXT NOT NULL, slots TEXT NOT NULL, size INTEGER NOT NULL)`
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
      WHERE removed IS NULL AND kind IN ('text','folder','knowledge','stage')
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
      return {items:found.slice(cursor,cursor+pages),dir,total:found.length,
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
      return {...row,body:source.body,at:source.updated,reading:source.rev,history};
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
            require(row.kind==='text','read_only',409);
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
    return Object.freeze({visible,listing,stageTitles,read,write,checkCapacity,commitScript,commitKnowledge,source,catalog,recentTitles,tableCatalog,tableArchive});
  }
  root.YWFiles=Object.freeze({open,findTitles});
})(typeof globalThis!=='undefined'?globalThis:this);
