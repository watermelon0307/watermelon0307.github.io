// Time actual prompt assembly, from SQLite to a disposable local capture.
// No request leaves the fixture. Never log prompts, names or memory content.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser();
const errors=[];
const size=Number(process.env.RECALL_ROWS||4000);
const turns=Number(process.env.RECALL_TURNS||5);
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
    window.memProbe={Ul,Xn,zA,sc,ywRecallRows,ywResident,Gm,jfA,ec,Of,ywPMProfile,ywMindFixNote};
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
  const results=await page.evaluate(async ({size,turns})=>{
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
    const all=db.all.bind(db);
    db.all=(sql,...args)=>{
      const start=performance.now(),r=all(sql,...args);
      if(window.timings && /\bmemories\b/.test(sql)) {
        timings.db=(timings.db||0)+performance.now()-start;
        timings.count=(timings.count||0)+r.length;
      }
      return r;
    };
    for(let i=0;i<turns;i++){
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,'user','text',?,'{}',?)",
        'turn_'+i,room,'還記得雪杉讀書會嗎？',e.now().getTime());
      window.timings={started:performance.now()};
      await f.Ul(e,{live:true,conv:f.Xn(db,room),character:f.zA(db,cid),allowActions:false});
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
    return answer.map(row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,typeof v==='number'?Math.round(v*10)/10:v])));
  },{size,turns});
  console.log(JSON.stringify({size,results}));
  assert.equal(results.length,turns);
  assert(results.every(x=>x.pinned&&x.found));
  assert.deepEqual(errors,[]);
} finally {await browser.close();srv.close();}
