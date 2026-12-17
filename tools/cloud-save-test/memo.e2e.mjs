// The cloud is an in-memory fixture. Everything from the message handler
// through the portable SQLite image to the restored reader is production code.
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {localBrowser} from '../check/browser-fixture.mjs';
import {cloud} from './local-cloud.mjs';
import {chooseCloud,device,sync} from './local-app.mjs';

const {browser,base,srv}=await localBrowser();
const errors=[],server=cloud(),devices=[];
async function open(name){
  const d=await device({browser,base},errors,server,name,'\nwindow.selectionLab={ywRecallRows,ywTidyCands};');
  devices.push(d);
  return d;
}
async function acquire(d){
  const p=d.page;
  const time=await p.evaluate(()=>{
    window.nextSyncState='';
    YWCloud.syncNow().then(()=>window.nextSyncState=YWCloud.status().state);
    return performance.timeOrigin;
  });
  await p.waitForFunction(time=>performance.timeOrigin!==time||!!window.nextSyncState,time);
  if(await p.evaluate(time=>performance.timeOrigin!==time,time)){
    await d.attach();
    return;
  }
  assert.equal(await p.evaluate(()=>nextSyncState),'wait');
  await chooseCloud(d);
}
const snapshot=p=>p.evaluate(()=>{
  const a=YWVecMemApp,{db}=a;
  const inputRows=db.all("SELECT message_id,conversation_id FROM memory_inputs ORDER BY message_id");
  const lines=db.all("SELECT content,meta FROM messages WHERE conversation_id='books' ORDER BY created_at");
  return {inputs:inputRows.map(r=>r.message_id),room:inputRows.every(r=>r.conversation_id==='books'),
    count:db.get("SELECT count(*) n FROM memories WHERE character_id='reader'").n,
    active:selectionLab.ywRecallRows(a,'reader').length,tidy:selectionLab.ywTidyCands(a,'reader').mems.length,
    original:lines.map(r=>r.content).join('|')==='下次一起去圖書館|借一本生態圖鑑',
    excluded:lines.map(r=>!!JSON.parse(r.meta).noMem),
    rev:JSON.parse(localStorage.getItem('warmth.cloud.sync')||'{}').rev};
});
const expected=(rev,active,second,first=false)=>({
  rev,active,tidy:active,count:first?0:1,inputs:first?[]:['first','second'],room:true,original:true,excluded:[first,second]
});
try{
  const a=await open('A'),b=await open('B');
  const input=await a.page.evaluate(async()=>{
    const app=YWVecMemApp,{db}=app,t=app.now().getTime()-5000;
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    app.llm.get=()=>({name:'mock'});
    db.tx(()=>{
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES('reader','閱讀者','custom',?,?,?)",JSON.stringify({proactiveOff:true}),t,t);
      db.run("INSERT INTO conversations(id,type,members,settings,created_at) VALUES('books','direct',?, '{}',?)",JSON.stringify(['reader']),t);
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES('first','books','user','text','下次一起去圖書館',?)",t+1);
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES('second','books','reader','text','借一本生態圖鑑',?)",t+2);
    });
    const post=body=>fetch('/api/conversations/books/memorize',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}).then(r=>r.json());
    const ids=['first','second'],preview=await post({ids});
    const payload={ids,draftId:preview.draftId,save:true,items:[{content:'和閱讀者一起借書',kind:'event',importance:3}]};
    const {saved}=await post(payload);
    await __yuwenLocal.flush();
    return {payload,id:saved[0].id};
  });
  assert.match(input.payload.draftId,/^[a-f0-9]{32}$/);
  assert.equal(await sync(a.page),'idle');
  assert.deepEqual(await snapshot(a.page),expected(1,1,false));
  const firstRevision=structuredClone(server.meta);
  for(const buf of server.blobs.values()){
    const bytes=buf[0]===31&&buf[1]===139?gunzipSync(buf):buf;
    assert.ok(!bytes.includes(input.payload.draftId),'draft ID must not travel in cloud data');
  }
  await acquire(b);
  assert.deepEqual(await snapshot(b.page),expected(1,1,false));
  const denied=await b.page.evaluate(payload=>fetch('/api/conversations/books/memorize',{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)
  }).then(r=>r.status),input.payload);
  assert.equal(denied,409,'a different profile cannot reuse a preview');
  b.link.offline=true;
  const flag=await b.page.evaluate(async()=>{
    const res=await fetch('/api/messages/second/flag',{method:'POST',headers:{'content-type':'application/json'},body:'{"noMem":true}'});
    await __yuwenLocal.flush();
    return res.status;
  });
  assert.equal(flag,200);
  assert.deepEqual(await snapshot(b.page),expected(1,0,true));
  assert.equal(await sync(b.page),'error');
  assert.equal(server.meta.rev,1);
  assert.deepEqual(await snapshot(a.page),expected(1,1,false));
  b.link.offline=false;
  server.loseReceipt=true;
  assert.equal(await sync(b.page),'error');
  assert.equal(server.meta.rev,2);
  assert.equal(await sync(b.page),'idle');
  assert.equal(server.commits,2);
  await acquire(a);
  for(const d of [a,b])assert.deepEqual(await snapshot(d.page),expected(2,0,true));
  const current=server.meta;
  server.meta=firstRevision;
  assert.equal(await sync(a.page),'error');
  assert.deepEqual(await snapshot(a.page),expected(2,0,true));
  server.meta=current;
  assert.equal(await sync(a.page),'idle');
  const erased=await a.page.evaluate(id=>fetch('/api/memories/'+id+'?hard=1&characterId=reader',{method:'DELETE'}).then(r=>r.status),input.id);
  assert.equal(erased,200);
  assert.deepEqual(await snapshot(a.page),expected(2,0,true,true));
  assert.equal(await sync(a.page),'idle');
  assert.equal(server.commits,3);
  await acquire(b);
  const c=await open('C');
  await acquire(c);
  for(const d of [a,b,c])assert.deepEqual(await snapshot(d.page),expected(3,0,true,true));
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({browser:browser.version(),profiles:devices.length,commits:server.commits,denied,erased,restored:await snapshot(c.page)}));
  console.log('✓ 三個獨立裝置還原完整出處，草稿編號留在原裝置，離線排除、回執遺失和舊版回傳均不重複提交');
}finally{
  for(const d of devices)await d.ctx.close();
  await browser.close();
  srv.close();
}
