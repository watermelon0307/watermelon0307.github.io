/* WARMTH CORE · per-profile SQLite outbox. Only the application adapter
   produces events. No generic network, script, model, push or tool delivery.
   The delivery target is a local activity record plus a view invalidation. */
(function (root) {
  'use strict';
  const DAY=86400000, TTL=30*DAY, MAX=2048, VERSION=1;
  const topics=Object.freeze({
    'life.day':     {source:'life',    actor:true, virtual:true},
    'club.visit':   {source:'social',  actor:true, virtual:true},
    'journey.stamp':{source:'journey', actor:true, virtual:true},
    'world.visit':  {source:'social',  actor:true, virtual:true},
    'agenda.change':{source:'agenda',  actor:false},
    'memory.change':{source:'memory',  actor:true},
    'file.change':  {source:'files',   actor:false},
    'table.saved':  {source:'files',   actor:false, virtual:true},
    'stage.saved':  {source:'stage',   actor:false, virtual:true},
    'stage.finished':{source:'stage',  actor:false, virtual:true}
  });
  Object.values(topics).forEach(Object.freeze);
  const sources=Object.freeze([...new Set(Object.values(topics).map(k=>k.source))]);
  const defaults=Object.freeze({life:false,social:false,agenda:false,memory:false,files:false,stage:false});
  const validTime=n=>Number.isSafeInteger(n) && n>0 && n<864e13-DAY;
  const validId=s=>typeof s==='string' && !!s && s.length<=160 && !/[\p{C}\s]/u.test(s);
  const known=t=>typeof t==='string' && Object.hasOwn(topics,t);
  const problem=(status,reason)=>Object.assign(new Error(reason),{status});
  const backoff=[5000,30000,120000];
  const schema=[
    `CREATE TABLE IF NOT EXISTS core_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT, topic TEXT NOT NULL, actor TEXT NOT NULL,
      ref TEXT NOT NULL, created_at INTEGER NOT NULL, due_at INTEGER NOT NULL,
      revision INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL, UNIQUE(topic,actor,ref))`,
    'CREATE INDEX IF NOT EXISTS core_events_due ON core_events(status,due_at,id)',
    'CREATE INDEX IF NOT EXISTS core_events_actor ON core_events(actor,topic)',
    `CREATE TABLE IF NOT EXISTS core_audit (
      event_id INTEGER NOT NULL, revision INTEGER NOT NULL, at INTEGER NOT NULL,
      op TEXT NOT NULL, PRIMARY KEY(event_id,revision))`,
    `CREATE TABLE IF NOT EXISTS core_activity (
      event_id INTEGER PRIMARY KEY, delivered_at INTEGER NOT NULL)`,
    'CREATE INDEX IF NOT EXISTS core_activity_latest ON core_activity(delivered_at,event_id)'
  ];
  const topicNames=src=>Object.keys(topics).filter(k=>topics[k].source===src);
  function install(db) {
    db.tx(()=>{for (const sql of schema) db.run(sql);});
  }
  function open(host) {
    const {db}=host;
    if (typeof host.current!=='function' || typeof host.allowed!=='function' ||
        typeof host.now!=='function') throw problem(503,'missing_adapter');
    const assertCurrent=()=>{
      if (host.current()!==true) throw problem(409,'profile_changed');
      const t=host.now();
      if (!validTime(t)) throw problem(409,'clock');
      return t;
    };
    assertCurrent();
    install(db);
    const key='core.permissions.v1';
    const wake=(privateChange=false)=>{
      try { if(host.current())host.changed?.(privateChange); } catch { /* The receipt is already durable. */ }
    };
    function policy(){
      const stored=db.getSetting(key,null);
      const p={...defaults};
      for (const src of sources) if (typeof stored?.[src]==='boolean') p[src]=stored[src];
      return {version:VERSION,revision:Number.isSafeInteger(stored?.revision)?stored.revision:0,allowed:p};
    }
    function permitted(row,p){
      const type=known(row.topic)&&topics[row.topic];
      if (!type || !p.allowed[type.source] || !validId(row.ref) ||
          (type.actor ? !validId(row.actor) : row.actor!=='')) return false;
      try { return host.current()===true && host.allowed(row.topic,row.actor,row.ref)===true; }
      catch { return false; }
    }
    function forget(where,...args) {
      const ids='SELECT id FROM core_events WHERE '+where;
      db.run('DELETE FROM core_activity WHERE event_id IN ('+ids+')',...args);
      db.run('DELETE FROM core_audit WHERE event_id IN ('+ids+')',...args);
      db.run('DELETE FROM core_events WHERE '+where,...args);
    }
    function configure({source,on,revision}){
      assertCurrent();
      if (!sources.includes(source)||typeof on!=='boolean') throw problem(400,'invalid_policy');
      const result=db.tx(()=>{
        const p=policy();
        if (revision!==p.revision) throw problem(409,'policy_changed');
        if (p.allowed[source]===on) return p;
        const types=topicNames(source);
        // Switching off erases only this log, never a source record. In
        // particular, switching on does not resurrect canceled operations.
        if(!on)forget('topic IN ('+types.map(()=>'?').join(',')+')',...types);
        db.setSetting(key,{...p.allowed,[source]:on,revision:revision+1});
        return policy();
      });
      wake(true); return result;
    }
    function audit(id,rev,at,op) {
      db.run('INSERT INTO core_audit(event_id,revision,at,op) VALUES(?,?,?,?)',id,rev,at,op);
    }
    function lookup(id) {
      return db.get('SELECT * FROM core_events WHERE id=?',id);
    }
    function post(topic,{actor='',ref,delay=0}={}) {
      const at=assertCurrent();
      if (!known(topic) || !validId(ref) || (topics[topic].actor ? !validId(actor) : actor!=='') ||
          !Number.isSafeInteger(delay) || delay<0 || delay>DAY) throw problem(400,'invalid_event');
      if (!permitted({topic,actor,ref},policy())) return null;
      return db.tx(()=>{
        const prior=db.get('SELECT id FROM core_events WHERE topic=? AND actor=? AND ref=?',topic,actor,ref);
        if(prior) return {id:prior.id,duplicate:true};
        // A stalled consumer cannot fill the profile indefinitely. Never
        // evict a live operation or interrupt its originating domain change.
        if(db.get("SELECT 1 FROM core_events WHERE status='pending' LIMIT 1 OFFSET ?",MAX-1)){
          trim(at);
          if(db.get("SELECT 1 FROM core_events WHERE status='pending' LIMIT 1 OFFSET ?",MAX-1))return null;
        }
        db.run("INSERT INTO core_events(topic,actor,ref,created_at,due_at,revision,status) VALUES(?,?,?,?,?,1,'pending')",
          topic,actor,ref,at,at+delay);
        const id=db.get('SELECT last_insert_rowid() AS id').id;
        audit(id,1,at,delay?'scheduled':'created');
        if(id%32===0) trim(at);
        return {id,duplicate:false};
      });
    }
    function trim(at) {
      // Leave due jobs alone under load. Terminal receipts are retained for
      // 30 days, at most 2048 plus the current 32-event maintenance batch.
      const cut=db.get("SELECT id FROM core_events WHERE status<>'pending' ORDER BY id DESC LIMIT 1 OFFSET ?",MAX);
      if(cut || db.get("SELECT 1 FROM core_events WHERE created_at<? LIMIT 1",at-TTL))
        forget("(status<>'pending' AND id<=?) OR created_at<?",cut?.id||0,at-TTL);
    }
    function mark(row,at,op,status,due,attempts) {
      db.run('UPDATE core_events SET status=?,due_at=?,attempts=?,revision=revision+1 WHERE id=? AND revision=?',
        status,due,attempts,row.id,row.revision);
      if (db.get('SELECT changes() AS n').n!==1) throw problem(409,'revision');
      audit(row.id,row.revision+1,at,op);
    }
    function dispatch(id,rev,command) {
      const at=assertCurrent();
      if (!Number.isSafeInteger(id) || id<1 || !Number.isSafeInteger(rev) || rev<1) throw problem(400,'invalid_id');
      const out=db.tx(()=>{
        const r=lookup(id);
        if (!r || !permitted(r,policy()) || r.created_at<at-TTL) throw problem(404,'unavailable');
        if (r.revision!==rev) throw problem(409,'revision');
        if (r.revision>=48 && command!=='cancel') throw problem(409,'limit');
        const can={pending:['cancel','defer','deliver'],failed:['retry','cancel'],done:['replay']};
        if (!Object.hasOwn(can,r.status) || !can[r.status].includes(command)) throw problem(409,'invalid_transition');
        const stop=command==='cancel', later=command==='defer', fresh=command==='replay'||command==='retry';
        mark(r,at,command,stop?'cancelled':'pending',later?at+600000:at,fresh?0:r.attempts);
        return {id:r.id,revision:r.revision+1};
      });
      wake(); return out;
    }
    function drain(limit=6) {
      const at=assertCurrent();
      if (!Number.isSafeInteger(limit)||limit<1||limit>12) throw problem(400,'limit');
      const due=db.all("SELECT * FROM core_events WHERE status='pending' AND due_at<=? ORDER BY due_at,id LIMIT ?",at,limit);
      const deliveries=[];
      let failed=0,stopped=0;
      for (const row of due) {
        assertCurrent();
        try {
          const delivered=db.tx(()=>{
            const r=lookup(row.id);
            if (!r || r.revision!==row.revision || r.status!=='pending') return;
            if (!permitted(r,policy()) || r.created_at<at-TTL) {
              mark(r,at,'revoked','cancelled',at,r.attempts);
              db.run('DELETE FROM core_activity WHERE event_id=?',r.id);
              ++stopped;
              return;
            }
            db.run(`INSERT INTO core_activity(event_id,delivered_at) VALUES(?,?)
              ON CONFLICT(event_id) DO UPDATE SET delivered_at=excluded.delivered_at`,r.id,at);
            mark(r,at,'delivered','done',at,r.attempts+1);
            return {topic:r.topic,id:r.id};
          });
          if (delivered)deliveries.push(delivered);
        } catch {
          // Roll back the projection with its receipt. Only schedule a
          // retry if the same pending generation is still current.
          assertCurrent();
          db.tx(()=>{
            const r=lookup(row.id);
            if (!r || r.revision!==row.revision || r.status!=='pending') return;
            const wait=backoff[r.attempts];
            mark(r,at,wait?'backoff':'failed',wait?'pending':'failed',at+(wait||0),r.attempts+1);
            ++failed;
          });
        }
      }
      if (deliveries.length || failed || stopped)wake();
      for (const d of deliveries) {
        try {
          const r=lookup(d.id);
          if (r && permitted(r,policy()))host.delivered?.(Object.freeze(d));
        } catch { /* Only refresh signals here. No model, network or user action. */ }
      }
      return {delivered:deliveries.length,failed,stopped};
    }
    function list({before=null,source=null,limit=30}={}) {
      const at=assertCurrent(),p=policy(),items=[];
      if ((source!==null && !sources.includes(source)) || (before!==null && (!Number.isSafeInteger(before)||before<1)) ||
          !Number.isSafeInteger(limit)||limit<1||limit>50)throw problem(400,'filter');
      const allowed=Object.keys(topics).filter(t=>p.allowed[topics[t].source] && (!source||topics[t].source===source));
      if (!allowed.length) return {items,before:null,policy:p};
      // Bound both reads and permission checks even if many records have been revoked.
      const rows=db.all(`SELECT e.*,a.delivered_at FROM core_events e LEFT JOIN core_activity a ON a.event_id=e.id
        WHERE e.created_at>=? AND e.created_at<=? AND e.id<? AND e.topic IN (${allowed.map(()=>'?').join(',')})
        ORDER BY e.id DESC LIMIT 121`,at-TTL,at,before||Number.MAX_SAFE_INTEGER,...allowed);
      let next=null;
      for (const r of rows.slice(0,120)) {
        next=r.id;
        if (!permitted(r,p)) continue;
        items.push({id:r.id,topic:r.topic,revision:r.revision,status:r.status,attempts:r.attempts,
          createdAt:r.created_at,dueAt:r.due_at,deliveredAt:r.delivered_at,
          actor:topics[r.topic].actor ? r.actor : null,
          label:topics[r.topic].actor ? String(host.name?.(r.actor)||'').slice(0,48) : ''});
        if (items.length>=limit)break;
      }
      return {items,before:next && next!==rows.at(-1)?.id ? next : null,policy:p};
    }
    // The OS subscribes to approved, committed receipts only. No label,
    // actor, private reference or durable identifier crosses this boundary.
    function latest() {
      const at=assertCurrent(),p=policy();
      if (!sources.some(k=>p.allowed[k]))return null;
      const rows=db.all(`SELECT e.topic,e.actor,e.ref,a.delivered_at
        FROM core_activity a JOIN core_events e ON e.id=a.event_id
        WHERE a.delivered_at<=? AND e.created_at BETWEEN ? AND ? AND e.status='done'
        ORDER BY a.delivered_at DESC,a.event_id DESC LIMIT 24`,at,at-TTL,at);
      const row=rows.find(r=>permitted(r,p));
      return row ? {topic:row.topic,at:row.delivered_at} : null;
    }
    function history(id){
      const now=assertCurrent();
      const row=Number.isSafeInteger(id)&&lookup(id);
      if(!row || !permitted(row,policy()) || row.created_at<now-TTL)throw problem(404,'unavailable');
      return db.all('SELECT at,op,revision FROM core_audit WHERE event_id=? ORDER BY revision',id);
    }
    function revoke(actor){
      assertCurrent();
      if(!validId(actor))throw problem(400,'invalid_actor');
      db.tx(()=>forget('actor=?',actor));
      wake(true);
    }
    return Object.freeze({post,drain,list,latest,history,configure,dispatch,revoke});
  }
  const api=Object.freeze({open,topics,sources});
  if (typeof module==='object' && module.exports)module.exports=api;
  else root.YWCoreEvents=api;
})(globalThis);
