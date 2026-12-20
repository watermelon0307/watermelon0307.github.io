/* Private side of SDK 1. Only the OS (never a package or a character)
   holds a launch key or a review ticket. No dynamic dispatch by method path. */
(function(root){
  'use strict';
  function open(host) {
    const kit=root.YWDevKit;
    const {db,storage}=host;
    const {check,record}=kit;
    const runs=new Map(),counts=new Map();
    const closed='session_closed';
    function clock(){
      check(host.current() && host.writable(),'profile_changed',409);
      const n=host.now();
      check(Number.isSafeInteger(n)&&n>0,'invalid_clock',409);
      return n;
    }
    const stored=k=>{
      const v=storage.getItem(k);
      try{return v?JSON.parse(v):null;}catch{check(false,'changed',409);}
    };
    clock();
    db.run(`CREATE TABLE IF NOT EXISTS os_extension_activity (
      seq INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER NOT NULL, package TEXT NOT NULL,
      version TEXT NOT NULL, digest TEXT NOT NULL, action TEXT NOT NULL, outcome TEXT NOT NULL)`);
    // No title, content, due date, target ID, session or approval token in history.
    function entry(app,action,outcome,now) {
      db.run(`INSERT INTO os_extension_activity(created,package,version,digest,action,outcome)
        VALUES(?,?,?,?,?,?)`,now,app.sdk.id,app.sdk.version,app.pin,action,outcome);
      db.run('DELETE FROM os_extension_activity WHERE seq<=(SELECT max(seq)-400 FROM os_extension_activity)');
    }
    function installed(aid) {
      const key=kit.pinKey(aid);
      const list=stored('warmth.myapps')?.list;
      check(Array.isArray(list)&&list.length<=40,'missing_app',404);
      const m=list.find(a=>a?.id===aid);
      check(m?.sdk && list.filter(a=>a?.id===aid||a?.sdk?.id===m.sdk.id).length===1,'missing_app',404);
      const pkg=kit.stored(m,stored('warmth.myapp.'+aid));
      const pin=host.sha256(kit.serialize(pkg));
      check(pin===m.pin,'changed',409);
      const local=stored(key),source=kit.source(m);
      const enabled=!!(local && (local.source??'')===source && local.pin===pin && local.id===pkg.sdk.id && local.enabled===true &&
        /^[a-f0-9]{32}$/.test(local.generation));
      return {aid,sdk:pkg.sdk,pin,name:pkg.name,enabled,generation:local?.generation||'',key,source};
    }
    function inspect(aid) {
      clock();
      const {name,sdk,pin,enabled,generation,source}=installed(aid);
      return {name,sdk,pin,enabled,generation,...(source?{source}:{})};
    }
    function end(run,now,reason) {
      runs.delete(run.key);
      entry(run,run.pending?.cap||'launch',reason,now);
      run.pending=null;
    }
    function sweep(now) {
      for(const [id,times] of counts)if(times.at(-1)<=now-600000)counts.delete(id);
      for(const r of runs.values()) {
        if(now>=r.expires||now<r.started){end(r,now,'expired');continue;}
        if(r.pending && now>=r.pending.expires) {
          const cap=r.pending.cap;r.pending=null;
          entry(r,cap,'expired',now);
        }
      }
    }
    function verify(p) {
      const app=installed(p.aid);
      check(p.pin===app.pin && app.generation===p.generation,'changed',409);
      return app;
    }
    function enable(p) {
      const now=clock();
      check(record(p,['aid','pin','generation','enabled','source'],['aid','pin','generation','enabled'])&&typeof p.enabled==='boolean','invalid_request');
      const app=verify(p);
      check(!p.enabled || (p.source??'')===app.source,'changed',409);
      const old=stored(app.key);
      if(p.enabled && old?.id===app.sdk.id && old.pin!==app.pin)
        check(kit.compare(app.sdk.version,old.version)>0,'obsolete',409);
      // Rotation invalidates any outstanding tickets before recording access.
      const oldKey=storage.getItem(app.key);
      const val=JSON.stringify({id:app.sdk.id,version:app.sdk.version,pin:app.pin,...(app.source?{source:app.source}:{}),generation:kit.random(),enabled:p.enabled});
      storage.setItem(app.key,val);
      check(storage.getItem(app.key)===val,'storage',409);
      try{
        for(const r of runs.values())if(r.aid===p.aid)end(r,now,'revoked');
        entry(app,'access',p.enabled?'enabled':'disabled',now);
      }
      catch(err){
        if(p.enabled) {
          if(oldKey===null)storage.removeItem(app.key);
          else storage.setItem(app.key,oldKey);
        }
        throw err;
      }finally{host.changed?.();}
      return inspect(p.aid);
    }
    function launch(p) {
      const now=clock();sweep(now);
      check(record(p,['aid','pin','generation','permissions']),'invalid_request');
      const app=verify(p),allowed=p.permissions;
      check(app.enabled,'disabled',409);
      check(Array.isArray(allowed) && allowed.length<=2 && allowed.every(k=>app.sdk.permissions.includes(k)) &&
        new Set(allowed).size===allowed.length,'invalid_permission');
      for(const r of runs.values())if(r.aid===app.aid)end(r,now,'replaced');
      check(runs.size<12,'busy',409);
      const key=kit.random(),expires=now+30*60000;
      const run={...app,key,expires,allowed:[...allowed],started:now,pending:null,last:null};
      entry(app,'launch',allowed.join('+')||'isolated',now);
      runs.set(key,run);
      return {key,expires};
    }
    function authorize(key,now) {
      sweep(now);
      const run=runs.get(key);
      check(run,closed,409);
      try{check(verify(run).enabled,closed,409);}
      catch{end(run,now,'revoked');check(false,closed,409);}
      return run;
    }
    function review(p) {
      const now=clock();
      check(record(p,['key','cap','data']),'invalid_request');
      const run=authorize(p.key,now);
      check(run.allowed.includes(p.cap),'permission_denied',409);
      const data=kit.request(p.cap,p.data,now);
      check(!run.pending,'busy',409);
      const count=db.get(`SELECT count(*) AS n FROM os_extension_activity
        WHERE package=? AND outcome='review' AND created>?`,run.sdk.id,now-600000);
      const recent=(counts.get(run.sdk.id)||[]).filter(t=>t>now-600000);
      check(count.n<12&&recent.length<12,'rate_limit',409);
      const pending={ticket:kit.random(),cap:p.cap,data,
        expires:Math.min(run.expires,now+60000,data.due||Infinity)};
      entry(run,p.cap,'review',now);
      counts.set(run.sdk.id,[...recent,now]);
      run.pending=pending;
      return {...pending,data:{...pending.data}};
    }
    function decide(p) {
      const now=clock();
      check(record(p,['key','ticket','allow'])&&typeof p.allow==='boolean','invalid_request');
      const run=authorize(p.key,now);
      if(run.last && run.last.ticket===p.ticket && run.last.allow===p.allow)
        return {saved:run.last.saved,duplicate:true};
      const stage=run.pending;
      check(stage && stage.ticket===p.ticket && stage.expires>now,'expired',409);
      run.pending=null;
      const {data,cap,ticket}=stage;
      try {
        db.tx(()=>{
          if(p.allow) {
            kit.request(cap,data,now);
            if(cap==='notes.propose')host.writeNote(ticket,data);
            else if(cap==='agenda.propose')host.addReminder(ticket,data);
            else check(false,'permission_denied');
          }
          entry(run,cap,p.allow?'approved':'denied',now);
        });
      } catch(err) {
        entry(run,cap,'failed',now);
        throw err;
      }
      run.last={ticket,allow:p.allow,saved:p.allow};
      return {saved:p.allow};
    }
    function close(p) {
      const now=clock();
      check(record(p,['key']),'invalid_request');
      const run=runs.get(p.key);
      if(run)end(run,now,'closed');
      return {ok:true};
    }
    function log(before) {
      sweep(clock());
      const cursor=before===undefined?Number.MAX_SAFE_INTEGER:Number(before);
      check(Number.isSafeInteger(cursor)&&cursor>0,'invalid_cursor');
      const list=db.all(`SELECT seq,created,package,version,digest,action,outcome
        FROM os_extension_activity WHERE seq<? ORDER BY seq DESC LIMIT 26`,cursor);
      return {rows:list.slice(0,25),next:list.length>25?list[24].seq:null};
    }
    return {inspect,enable,launch,review,decide,close,log};
  }
  const v=Object.freeze({open});
  if(typeof module==='object'&&module.exports)module.exports=v;
  else root.YWExtensions=v;
})(globalThis);
