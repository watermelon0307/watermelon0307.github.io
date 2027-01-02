// Disposable local chat database, no model calls. Scope, rollback and idempotence for inbox read receipts.
import {localBrowser} from '../check/browser-fixture.mjs';
import assert from 'node:assert/strict';
const {page,srv,base,browser}=await localBrowser({width:370,height:740},[],{
  serve(req,res,path){
    if(/\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(path)){res.writeHead(410);res.end();return true;}
  }
});
page.setDefaultTimeout(75000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message.slice(0,96)));
try{
  await page.addInitScript(theme=>{
    if(top!==window||location.protocol!=='http:')return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const key of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(key,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme,quality:'low',sound:false}));
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.livewall','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_live',login:'live',nick:'測試'}));
    Object.defineProperty(navigator,'deviceMemory',{value:8});
  },'abyss');
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const stats=await page.evaluate(async()=>{
    const app=YWVecMemApp, {db,bus}=app, before=Date.now()-10000, future=before+100000;
    const cases=['normal','future','private','removed','group','changed','no-messages','wrong','active','branch'];
    const batch=cases.map(id=>({id,actor:'a_'+id,last:id==='no-messages'?null:'msg_'+id,unread:1}));
    db.tx(()=>{
      for(const {id,actor,last} of batch){
        const rel={hidden:id==='private',unfriend:id==='removed'};
        db.run('INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES (?,?,?,?,?,?)',
          actor,'同學','custom',JSON.stringify({rel}),before,before);
        db.run('INSERT INTO conversations(id,type,title,members,settings,last_read_at,last_message_at,created_at) VALUES(?,?,?,?,?,0,?,?)',
          id,id==='group'?'group':'direct','',JSON.stringify([actor]),id==='branch'?JSON.stringify({branchOf:'normal'}):'{}',before,before);
        if(last) db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,'text','私密訊息',?)",
          last,id,actor,id==='future'?future:before);
      }
      // A new message with the same timestamp still has a different ID.
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES('next','changed','a_changed','text','新訊息',?)",before);
    });
    batch.find(r=>r.id==='wrong').actor='a_normal';
    // The old preview belongs to another reply variant.
    batch.find(r=>r.id==='active').last='retired';
    const send=async rooms=>{
      const res=await fetch('/api/conversations/read-batch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rooms})});
      const json=await res.json().catch(()=>null);
      return {status:res.status,result:json?.applied?.sort(),private:JSON.stringify(json).includes('私密訊息'),cache:res.headers.get('cache-control')};
    };
    const events=[],run=db.run,emit=bus.publish;
    let fail=true,writes=0;
    const timestamps=()=>Object.fromEntries(db.all("SELECT id,last_read_at t FROM conversations WHERE id IN (SELECT value FROM json_each(?))",JSON.stringify(cases)).map(r=>[r.id,r.t]));
    bus.publish=function(ev){
      if(ev.type==='inbox_read')events.push({room:ev.conversationId,depth:db.txDepth});
      return emit.call(this,ev);
    };
    db.run=function(sql,...args){
      const res=run.call(this,sql,...args);
      if(/UPDATE\s+conversations\s+SET\s+last_read_at/i.test(sql)){
        writes++;
        if(fail)throw new Error('controlled batch failure');
      }
      return res;
    };
    try{
      const invalid=[];
      for(const input of [null,[],[{}],Array(513).fill(batch[0]),[batch[0],batch[0]],[{...batch[0],unread:-1}],
          [{...batch[0],last:{}}],[{...batch[0],id:'bad\0key'}]]){
        invalid.push((await send(input)).status);
      }
      const failed=await send(batch).catch(()=>({status:500}));
      const rolledBack={marks:timestamps(),events:events.length,writes};
      fail=false;
      const saved=await send(batch), marks=timestamps(), retry=await send(batch);
      return {failed,invalid,rolledBack,saved,marks,retry,writes,events,same:JSON.stringify(marks)===JSON.stringify(timestamps()),future};
    }finally{db.run=run;bus.publish=emit;}
  });
  const {failed,invalid,rolledBack,saved,marks,retry,writes,events,same,future}=stats;
  console.log(JSON.stringify({browser:browser.version(),failed:failed.status,invalid,rolledBack,saved,retry,writes,events,same}));
  assert.ok(invalid.every(status=>status===400));
  assert.ok(failed.status>=400 && rolledBack.events===0 && rolledBack.writes===1);
  assert.ok(Object.values(rolledBack.marks).every(t=>t===0));
  assert.deepEqual(saved.result,['branch','future','no-messages','normal']);
  assert.equal(saved.private,false);
  assert.equal(saved.cache,'private, no-store');
  assert.equal(marks.future,future);
  assert.deepEqual(Object.keys(marks).filter(k=>marks[k]>0).sort(),['branch','future','normal']);
  assert.deepEqual(retry,saved);
  assert.ok(same && writes===2);
  assert.ok(events.every(ev=>ev.depth===0));
  assert.deepEqual(events.map(ev=>ev.room).sort(),['branch','future','normal']);
  assert.deepEqual(errors,[]);
  console.log('✓ 只標記指定對話及分支，故障回滾不發事件，再試不重複。新訊息、錯誤角色和隱藏對話保留');
}finally{await browser.close();srv.close();}
