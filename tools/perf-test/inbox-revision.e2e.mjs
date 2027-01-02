// Disposable local chat database, no model calls. Only public, synthetic roles.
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
  const result=await page.evaluate(async()=>{
    const {db}=YWVecMemApp,t=Date.now(),personal=JSON.stringify({persona:'筆記'.repeat(1100)});
    const role=i=>'test_p_'+i;
    function room(id,i,type='direct'){
      db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,?,'',?,?,?,?)",
        id,type,JSON.stringify([role(i)]),t,t-2000,t-2500);
    }
    db.tx(()=>{
      for(let i=0;i<149;i++){
        db.run('INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES (?,?,?,?,?,?)',
          role(i),'夥伴 '+i,'custom',personal,t+i,t+i);
        if(i<132)room('ch_'+i,i);
      }
      room('ch_group',141,'group');
    });
    const query=async since=>{
      const res=await fetch('/api/characters?view=inbox'+(since?'&since='+encodeURIComponent(since):''));
      if(!res.ok)throw Error('inbox '+res.status);
      const bytes=await res.arrayBuffer(),{unchanged,rows,revision}=JSON.parse(new TextDecoder().decode(bytes));
      const visible=(rows||[]).filter(r=>r.id.startsWith('test_p_'));
      return {bytes:bytes.byteLength,unchanged:!!unchanged,revision,n:visible.length,
        name:visible.find(r=>r.id===role(0))?.name,
        first:visible.some(r=>r.id===role(1)),second:visible.some(r=>r.id===role(144)),
        hidden:visible.some(r=>r.id===role(22))};
    };
    const start=await query();
    const check=async()=>query(start.revision);
    const same=[await check()];
    db.run("UPDATE conversations SET last_read_at=? WHERE id='ch_0'",t);
    same.push(await check());
    db.run("UPDATE conversations SET pinned=1,last_message_at=? WHERE id='ch_1'",t+10);
    same.push(await check());
    db.run("UPDATE conversations SET settings=? WHERE id='ch_0'",JSON.stringify({voiceMessages:false}));
    same.push(await check());
    db.run("UPDATE conversations SET members=? WHERE id='ch_group'",JSON.stringify([role(137)]));
    same.push(await check());
    room('duplicate',3);
    same.push(await check());
    db.run("DELETE FROM conversations WHERE id='duplicate'");
    same.push(await check());
    const missing=await query('not-a-saved-revision');
    db.run("UPDATE conversations SET members=? WHERE id='ch_1'",JSON.stringify([role(144)]));
    const swapped=await check();
    const repeat=await query(swapped.revision);
    db.run("UPDATE characters SET name='改名之後' WHERE id=?",role(0));
    const renamed=await query(swapped.revision);
    db.run("UPDATE characters SET data=? WHERE id=?",JSON.stringify({rel:{hidden:true}}),role(22));
    const blocked=await query(renamed.revision);
    db.run("UPDATE conversations SET type='group' WHERE id='ch_1'");
    const removed=await query(blocked.revision);
    room('rejoin',1);
    const added=await query(removed.revision);
    db.run("UPDATE conversations SET last_read_at=? WHERE id='ch_0'",t+200);
    const resumed=await query(added.revision);
    return {start,same,missing,swapped,repeat,renamed,blocked,removed,added,resumed};
  });
  const {start,same,missing,swapped,repeat,renamed,blocked,removed,added,resumed}=result;
  console.log(JSON.stringify({browser:browser.version(),first:start.bytes,bytes:same.map(s=>s.bytes),after:resumed.bytes}));
  assert.equal(start.n,132);
  assert.ok(start.first && !start.second && start.hidden);
  assert.ok(!missing.unchanged && missing.n===start.n);
  assert.equal(swapped.n,132);
  assert.ok(!swapped.first && swapped.second);
  assert.equal(swapped.revision,repeat.revision);
  assert.equal(repeat.unchanged,true);
  assert.equal(renamed.name,'改名之後');
  assert.ok(blocked.n===131 && !blocked.hidden);
  assert.ok(removed.n===130 && !removed.second);
  assert.ok(added.n===131 && added.first);
  assert.deepEqual(errors,[]);
  for(const read of same){
    assert.equal(read.revision,start.revision);
    assert.ok(read.unchanged && !read.n && read.bytes<100);
  }
  assert.ok(resumed.unchanged && resumed.revision===added.revision);
  console.log('✓ 已讀、置頂、聊天室設定和分支不重傳角色內容。等量換人、改名、隱藏、移除和加入都會更新');
}finally{await browser.close();srv.close();}
