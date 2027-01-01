// Time actual prompt assembly, from SQLite to a disposable local capture.
// No request leaves the fixture. Never log prompts, names or memory content.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser();
const errors=[];
const size=Number(process.env.RECALL_ROWS||4000);
const turns=Number(process.env.RECALL_TURNS||5);
const cache=process.env.RECALL_IDLE==='1';
assert(Number.isSafeInteger(size)&&size>=1&&size<=100000);
assert(Number.isSafeInteger(turns)&&turns>=1&&turns<=50);
try {
  const source=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
  const probe=`
    const timed=(name,fn)=>function(...args) {
      const t=performance.now();
      const r=fn(...args);
      if(window.timings) timings[name]=(timings[name]||0)+performance.now()-t;
      return r;
    };
    ywRecallRows=timed('rows',ywRecallRows);
    jfA=timed('rank',jfA);
    ywPMProfile=timed('profile',ywPMProfile);
    ywMindFixNote=timed('fix',ywMindFixNote);
    window.memProbe={Ul,Xn,zA,sc,ywMP,ywRecallRows,ywResident,Gm,jfA,ec,Of,ywPMProfile,ywMindFixNote,
      projection:()=>!!ywActiveProjection,
      terms:()=>ywActiveTerms,ensureTerms:ywChatTerms,changed:ywMemoryChanged};
  `;
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',body:source+probe}));
  await page.addInitScript(()=>{
    if(top!==window)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'local_recall',login:'test',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.memProbe && window.YWVecMemApp &&
    window.ywMind?.pm && window.YWVecMem?._app(),null,{timeout:45000});
  const results=await page.evaluate(async ({size,turns,cache})=>{
    const e=YWVecMemApp,{db}=e,f=memProbe;
    for(const [obj,k] of [[ywMind,'rank'],[ywMind.pm,'pick']]){
      const original=obj[k];
      obj[k]=function(...args){
        const now=performance.now(),r=original.apply(this,args);
        if(window.timings){ timings[k+'Time']=(timings[k+'Time']||0)+performance.now()-now; timings[k+'N']=r.length; }
        return r;
      }
    }
    const cid='reader',room='club',at=e.now().getTime()-3*86400000;
    db.setSetting('angel:sim',false);
    e.data.tuning.chat.voiceMessageChance=0;
    YWVecMem.setCfg({mode:'local'});
    YWVecMem.setEnabled(cid,false);
    db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
      cid,'測試角色',JSON.stringify({proactiveOff:true}),at,at);
    db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
      room,JSON.stringify([cid]),at+150,at+150,at);
    db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES('prior',?,'user','text',?,'{}',?)",room,'上次聊過去森林步道散步',at);
    db.run(`WITH RECURSIVE seq(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM seq WHERE n<?)
      INSERT INTO memories(id,character_id,kind,content,source_message_id,created_at,importance,kwords,image_name)
      SELECT 'row'||n,?,CASE WHEN n%21=1 THEN 'preference' ELSE 'event' END,
        '週末第'||n||'次散步，沿著森林步道順著溪流走到小橋，途中記錄了好幾種植物。' || (n%90),
        CASE WHEN n%3>0 THEN 'prior' ELSE NULL END,?+n,2+(n%3),
        CASE WHEN n%6=0 THEN '["步道","植物"]' END,CASE WHEN n%9=0 THEN '紅葉' END FROM seq`,size,cid,at);
    db.run("INSERT INTO memories(id,character_id,kind,content,pinned,created_at) VALUES('anchor',?,'preference',?,1,?)",cid,'約定去藍鵲書店',at-4);
    db.run("INSERT INTO memories(id,character_id,kind,content,created_at) VALUES('fact',?,'event',?,?)",cid,'雪杉讀書會約在河畔',at-1);
    const answer=[];
    e.llm.get=()=>({name:'fixture',model:'local',stream:async(input,write)=>{
      if(input.purpose!=='chat')return '';
      const m=window.timings;
      m.total=performance.now()-m.started;
      delete m.started;
      m.pinned=input.context.includes('藍鵲書店');
      m.found=input.context.includes('雪杉讀書會約在河畔');
      answer.push(m);
      window.timings=null;
      write('了解。');
      return '了解。';
    }});
    let projections=0;
    let compact=0;
    f.count=()=>compact;
    for(const method of ['all','project']){
      const read=db[method].bind(db);
      db[method]=(sql,...args)=>{
        const start=performance.now(),r=read(sql,...args);
        if(method==='project' && sql.includes('id, kind, hits, flash_at')){
          compact++;
          if(window.timings)timings.checked=true;
        }
        if(window.timings && /\bmemories\b/.test(sql)) {
          if(method==='project') projections++;
          timings.db=(timings.db||0)+performance.now()-start;
          timings.count=(timings.count||0)+r.length;
        }
        return r;
      };
    }
    const liveRows=(where=room)=>f.ywRecallRows(e,cid,null,true,{room:where});
    const uncached=()=>f.ywRecallRows(e,cid,null,true);
    const same=(a,b,why)=>{if (JSON.stringify(a)!==JSON.stringify(b)) throw Error(why);};
    for(let i=0;i<turns;i++){
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?)",
        'turn_'+i,room,'user','text','還記得雪杉讀書會嗎？','{}',e.now().getTime());
      window.timings={started:performance.now()};
      await f.Ul(e,{live:true,conv:f.Xn(db,room),character:f.zA(db,cid),allowActions:false});
      if(cache){
        const index=f.terms();
        if(!index || index.cid!==cid)throw Error('no current chat index');
        const begin=performance.now();
        while(index.cancel && performance.now()-begin<15000)
          await new Promise(done=>setTimeout(done,20));
        if(index.cancel || !index.rows || index.rows.size<Math.min(size,2000)*.9)throw Error('idle indexing did not settle');
        const record=answer.at(-1);
        record.prepared=index.rows.size;
        record.background=performance.now()-begin;
        if (size>=512 && size<=4096 && turns>=4 && i===turns-2) {
          const fresh=liveRows();
          // Even when only the visibility predicate can signal a change, never
          // expose a revoked source. Hold the revision fixed in this fixture.
          const revision=db.raw.recallStamp(), initial=f.count();
          const original=db.raw.recallStamp;
          db.raw.recallStamp=()=>revision;
          try {
            db.raw.db.run("UPDATE messages SET meta=? WHERE id='prior'",[JSON.stringify({noMem:true})]);
            const hidden=liveRows(), direct=uncached();
            if(f.count()!==initial+1 || hidden.length>=fresh.length)throw Error('source not checked');
            same(hidden,direct,'source revocation was invisible to the warm read');
          } finally {
            db.raw.db.run("UPDATE messages SET meta='{}' WHERE id='prior'");
            db.raw.recallStamp=original;
          }
          same(liveRows(),uncached(),'source restore');
        }
      }
    }
    // Real sends use bound parameters. The projected result must be fresh
    // after a hit, even when the previous turn has already built its terms.
    if (cache && size>=512 && size<=4096) {
      if (!f.projection() || (turns>=2 && !answer.some(a=>a.checked)))
        throw Error('the live projection was never reused');
      const expected=uncached().find(m=>m.id==='fact'), stamp=at+6000;
      db.run("UPDATE memories SET hits = hits + 1, last_hit_at = ?, flash_at = ? WHERE id = ?",stamp,stamp,'fact');
      const fresh=liveRows();
      const check=fresh.find(m=>m.id==='fact');
      if(check.hits!==expected.hits+1 || check.flashAt!==stamp)throw Error('outdated recall counters');
      same(fresh,uncached(),'statistics diverged');
      check.content='外部改動';
      check.keys.push('客製關鍵字');
      check.scopeTo.push("other");
      same(liveRows(),uncached(),'a caller changed later projections');
      // No private state may ever be inherited by a different conversation.
      const before=f.count();
      same(liveRows('branch'),uncached(),'different room');
      if(before!==f.count())throw Error('branch reused the projection');
      const count=f.count();
      db.raw.exportSnapshot();
      same(liveRows(),uncached(),'normal snapshot');
      if(f.count()!==count+1)throw Error('a routine save discarded the live projection');
      // A direct write, even followed by an export/reopen, must be
      // observable despite preserving the row ID, order and source.
      if (turns%3===0) {
        db.raw.db.run("CREATE TEMP TRIGGER review AFTER UPDATE OF hits ON memories WHEN new.id='fact' BEGIN UPDATE memories SET title='直接更正書名' WHERE id='fact'; END");
        db.run("UPDATE memories SET hits = hits + 1, last_hit_at = ? WHERE id = ?",stamp,'fact');
      } else {
        db.raw.db.run("UPDATE memories SET title=? WHERE id='fact'",['直接更正書名']);
      }
      if(turns%2===0)db.raw.exportSnapshot();
      const title=liveRows().find(m=>m.id==='fact')?.title;
      if(title!=='直接更正書名' || f.projection())throw Error('unobserved edit stayed stale');
      db.run("UPDATE memories SET title=NULL WHERE id='fact'");
      // An unrecognised write must invalidate the reusable columns, even
      // when the same id, order, count, flags and date are preserved.
      db.run("UPDATE memories SET title=? WHERE id='fact'",'更正書名');
      if(f.projection() || liveRows().find(m=>m.id==='fact')?.title!=='更正書名')throw Error('correction stayed stale');
      db.run("UPDATE memories SET title=NULL WHERE id='fact'");
    }
    if(size>6144 && f.projection())throw Error('oversized projection retained');
    if(size<500 && f.projection())throw Error('short history retained');
    if(window.WarmthFluid) {
      const data=WarmthFluid.snapshot();
      for(const k of ['reply-recall-wait','reply-recall-read','reply-recall-rank'])
        if (data[k]?.n!==turns)throw Error('wrong timing count '+k+' '+data[k]?.n+' of '+turns);
    }
    // Compare the projection with the same account's full view, including
    // attribution, corrections, attachments, retractions and privacy changes.
    const now=at+86400000;
    const nested='large-only-'+('m'.repeat(100000));
    db.run("UPDATE memories SET image=?,image_name=?,card=?,source_quote=?,kwords=? WHERE id='fact'",
      nested,'春天的合照',JSON.stringify({body:nested}),nested,'["河堤","河畔"]');
    db.run("INSERT INTO memories(id,character_id,kind,content,retracted_at,fix_kind,fixed_at,superseded_by,created_at) VALUES('prev',?,'fact','舊地點',?,'user',?,'fact',?)",cid,now,now,at-5);
    for (const [id,owner,kind,state,scope] of [
      ['inactive',cid,'event','','me'],['pending',cid,'fact','待你同意',''],
      ['dream',cid,'dream','',''],['foreign','other','event','','']
    ]) db.run("INSERT INTO memories(id,character_id,kind,content,state,scope,created_at) VALUES(?,?,?,'不得出現',?,?,?)",id,owner,kind,state,scope,now);
    const latest=()=>f.ywRecallRows(e,cid,null,true);
    const full=f.ywRecallRows(e,cid),projection=latest();
    if(projections<turns)throw Error('expected one or more live SQL projections per prompt');
    const project=db.project;
    try {
      // Compare every normalized field, including image markers, imported
      // keywords and defaults, with the adapter that returns named columns.
      db.project=null;
      if(JSON.stringify(latest())!==JSON.stringify(projection))throw Error('direct row decoding diverged');
    } finally { db.project=project; }
    const fact=projection.find(m=>m.id==='fact');
    const query='週末還記得雪杉嗎？';
    const describe=rows=>JSON.stringify({
      list:rows.map(m=>m.id),
      ranked:ywMind.rank(rows,query,{now}).map(m=>m.id),
      resident:f.ywResident(rows).text,
      shape:f.ywPMProfile(e,cid,{rows}),
      fixes:f.ywMindFixNote(e,cid,rows),
      explain:ywMind.recallWhy(rows.find(m=>m.id==='fact'),{query,now}),
      line:ywMind.pm.memLine(rows.find(m=>m.id==='fact'),now)
    });
    const compare=describe(projection);
    if(describe(full)!==compare||!compare.includes('春天的合照')||!compare.includes('舊地點'))throw Error('chat projection drift');
    if(projection.length!==size+2||compare.includes('不得出現')||JSON.stringify(fact).includes(nested))throw Error('chat projection eligibility or payload');
    const fix=f.ywMindFixNote(e,cid);
    if(!fix.includes('舊地點')||!fix.includes('雪杉')) throw Error('standalone correction');
    db.run("UPDATE memories SET scope='me' WHERE id='fact'");
    if(latest().some(m=>m.id==='fact')||f.ywMindFixNote(e,cid))throw Error('private correction');
    db.run("UPDATE memories SET scope='',source_message_id='prior' WHERE id='fact'");
    db.run("UPDATE messages SET meta=? WHERE id='prior'",JSON.stringify({noMem:true}));
    if(latest().some(m=>m.id==='fact')||f.ywMindFixNote(e,cid))throw Error('revoked source');
    db.run("UPDATE messages SET meta='{}' WHERE id='prior'");
    if(!latest().some(m=>m.id==='fact'))throw Error('restore eligibility');
    db.run("UPDATE memories SET retracted_at=? WHERE id='fact'",now);
    if(latest().some(m=>m.id==='fact')||f.ywMindFixNote(e,cid))throw Error('retraction');
    if(db.get("SELECT image FROM memories WHERE id='fact'").image!==nested)throw Error('lost source');
    if(cache){
      const active=f.terms(),snapshot=latest();
      const cached=()=>ywMind.rank(snapshot,query,{now,termIndex:active}).map(x=>x.id);
      const expected=ywMind.rank(snapshot,query,{now}).map(x=>x.id);
      if(JSON.stringify(cached())!==JSON.stringify(expected)||active.rows.has('fact'))
        throw Error('revoked memory retained by lexical index');
      const changed=snapshot[0];
      changed.content='沿河的海棠樹';
      const find=()=>ywMind.rank(snapshot,'海棠樹',{now,termIndex:active});
      if(!find().includes(changed))throw Error('edited row stayed stale');
      const branch=f.ensureTerms(e,cid,size,'another-room');
      if(!branch || branch===active || active.rows || active.words)throw Error('conversation changed but index survived');
      ywMind.rank(snapshot,query,{now,termIndex:branch});
      const other=f.ensureTerms(e,'another',size);
      if(!other || other===branch || branch.rows || branch.words)throw Error('role switch kept the previous index');
      const current=f.ensureTerms(e,cid,size);
      ywMind.rank(snapshot,query,{now,termIndex:current});
      f.changed(e,cid);
      if(f.terms()||current.rows||current.words)throw Error('memory changes did not release the current index');
      const saved=WarmthFluid.config;
      const low=f.ensureTerms(e,cid,size);
      ywMind.rank(snapshot,query,{now,termIndex:low});
      if(!WarmthFluid.save({...saved,lowMemory:true}) || f.terms() || low.rows || f.ensureTerms(e,cid,size))
        throw Error('low-memory mode retained lexical data');
      if(!WarmthFluid.save(saved))throw Error('preference restore failed');
      const close=f.ensureTerms(e,cid,size);
      ywMind.rank(snapshot,query,{now,termIndex:close});
      document.dispatchEvent(new CustomEvent('yw:writer-paused'));
      await new Promise(done=>setTimeout(done,100));
      if(f.terms() || close.rows || close.words)throw Error('paused account restored a pending index');
    }
    const prior=db.get('SELECT data FROM characters WHERE id = ?',cid).data;
    const update=data=>db.run('UPDATE characters SET data=? WHERE id=?',data,cid);
    const read=()=>latest().length>0;
    const denied={};
    try {
      update(JSON.stringify({memoryPrefs:{longTerm:false}}));
      denied.optedOut=read();
      const get=db.get;
      db.raw.forgetCharacters();
      try{
        db.get=function(sql,...args){
          if(/FROM characters/i.test(sql))throw new Error('interrupted local profile read');
          return get.call(this,sql,...args);
        };
        denied.failed=read();
      } finally { db.get=get; }
      update('[data incomplete');
      denied.damaged=read();
      update('{"memoryPrefs":"unavailable"}');
      denied.invalid=read();
      update('{}');
      denied.legacy=read();
    } finally {update(prior);}
    if(!read())throw Error('profile restore failed');
    if (denied.failed||denied.optedOut||denied.damaged||denied.invalid||!denied.legacy)
      throw Error('memory eligibility '+JSON.stringify(denied));
    // Never carry a temporary grant into a new reader, task, transaction,
    // a failed savepoint or a different character.
    const rawGet=db.get;
    let checks=0;
    db.get=function(sql,...args){
      // Count the SQLite lookup regardless of whether its projection
      // omits portraits and large narrative fields. Only count this role.
      if(args[0]===cid && /\bFROM\s+characters(?:\s+r)?\s+WHERE\s+(?:r\.)?id\s*=\s*\?/i.test(sql))checks++;
      return rawGet.call(this,sql,...args);
    };
    try {
      const grant=()=>f.ywMP(e,cid);
      const p=grant();
      if(!p.longTerm)throw Error('valid profile blocked');
      p.longTerm=false;
      if(!grant().longTerm||checks!==1)throw Error('policy reused an object or re-read a synchronous grant');
      if(f.ywMP(e,'missing-profile').longTerm)throw Error('missing profile authorized');
      await Promise.resolve();
      const at=checks;
      if(!grant().longTerm||checks!==at+1)throw Error('profile checked too late');
      const measured=db.get;
      db.get=function(){throw Error('reader swapped');};
      try { if(grant().longTerm)throw Error('stale grant'); }
      finally { db.get=measured; }
      if(!grant().longTerm)throw Error('reader did not recover');
      try {
        db.tx(()=>{
          update('{"memoryPrefs":{"longTerm":false}}');
          if(grant().longTerm)throw Error('ignored role opt-out');
          throw Error('cancel change');
        });
      } catch (error) {if(error.message!=='cancel change')throw error;}
      if(!grant().longTerm||db.get('SELECT data FROM characters WHERE id = ?',cid).data!==prior)
        throw Error('rolled back role did not recover');
    } finally { db.get=rawGet; }
    return answer.map(row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,typeof v==='number'?Math.round(v*10)/10:v])));
  },{size,turns,cache});
  console.log(JSON.stringify({size,results}));
  assert.equal(results.length,turns);
  assert(results.every(x=>x.pinned&&x.found));
  assert.deepEqual(errors,[]);
} finally {await browser.close();srv.close();}
