// 真實網頁、本機 SQLite、虛構角色、無外部網路。先驗證唯讀輸出，再按開手機。
import {withAngel} from './angel-fixture.mjs';
import assert from 'node:assert/strict';

const viewport=process.env.PHONE_DESKTOP?{width:1440,height:960}:{width:390,height:844};
await withAngel(async page=>{
  const sample=await page.evaluate(async()=>{
    const db=YWVecMemApp.db,now=sim.now;
    window.directory=()=>api('characters/a/phone/contacts');
    window.activity=()=>api('characters/a/phone/activity');
    for(const id of ['a','b','c','d','e','f'])angelAdd(id,{privacyLock:{phone:id==='a'}});
    angelAdd('young',{growth:{enabled:true},privacyLock:{phone:false}});
    const locked=[await directory(),await activity()];
    const gated=await api('characters/young/phone/contacts');
    await api('characters/a',{data:{privacyLock:{phone:false}}},'PUT');
    db.run("UPDATE characters SET name='杉 & <楓>' WHERE id='b'");
    db.run("UPDATE characters SET name='阿笙' WHERE id='c'");
    await api('an/tick',{syncOnly:true,sync:true});
    db.tx(()=>{
      for(const id of ['b','c','e','f'])db.run("INSERT INTO relations(a,b,description) VALUES('a',?,'PRIVATE_RELATION')",id);
      for(const id of ['c','d'])db.run("INSERT INTO social_friends(a,b,status,from_id,note,created_at,updated_at) VALUES('a',?,?,'a','PRIVATE_NOTE',?,?)",
        id,id==='c'?'friends':'pending',now,now);
      db.run("UPDATE an_accounts SET active=0 WHERE id='f'");
      db.run("INSERT INTO an_ties(a,b,follow,fam,coop,src,updated_at) VALUES('a','d',1,.6,.3,'world',?)",now);
      for(const [id,vis,kind,gen,deleted,delta] of [
        ['visible','public','post','sys',0,0],['friends','friends','post','ai',0,-1000],
        ['self','private','post','ai',0,-2000],['story','public','story','ai',0,-3000],
        ['old','public','post','ai',0,-7*864e5],['removed','public','post','ai',1,-4000],
        ['future','public','post','ai',0,20000],['example','public','post','sample',0,-5000]
      ])db.run("INSERT INTO an_posts(id,author,kind,text,gen,vis,deleted,created_at) VALUES(?,'a',?,'PRIVATE_ANGEL',?,?,?,?)",id,kind,gen,vis,deleted,now+delta);
      for(const gen of ['ai','mock'])db.run("INSERT INTO posts(id,author_type,author_id,content,gen,created_at) VALUES(?,'character','a','PRIVATE_MOMENT',?,?)",gen,gen,now-1000);
      const settings={listenHist:[{at:now-2000,songs:['PRIVATE_SONG']},{at:now-3000,songs:[]},{at:now-7*864e5,songs:['PRIVATE_OLD']}]};
      db.run("INSERT INTO conversations(id,type,members,settings,created_at) VALUES('direct-a','direct',?,?,?)",JSON.stringify(['a']),JSON.stringify(settings),now);
    });
    await api('an/block',{target:'e',kind:'mute'});
    // 不產生或刷新模型資料，連讀兩次都不應有寫入。
    const run=db.run,changes=[],calls=sim.calls;
    db.run=function(sql,...args){
      changes.push(sql.slice(0,72));
      return run.call(this,sql,...args);
    };
    try{
      const contacts=await directory(),history=await activity();
      await directory();await activity();
      return {locked,gated,contacts,history,now,changes,extra:sim.calls-calls};
    } finally {db.run=run;}
  });
  for(const x of sample.locked){
    assert.equal(x.locked,true);
    assert.deepEqual(Object.keys(x).sort(),['locked','privacy']);
  }
  assert.equal(sample.gated.gate?.feature,'chatlog',JSON.stringify(sample.gated));
  assert.deepEqual(sample.contacts,{contacts:[{name:'阿笙',source:'friend'},{name:'杉 & <楓>',source:'relation'}]});
  assert.deepEqual(sample.history,{items:[{app:'angel',at:sample.now},{app:'moments',at:sample.now-1000},{app:'music',at:sample.now-2000}]});
  assert.doesNotMatch(JSON.stringify(sample),/PRIVATE_/);
  assert.equal(sample.extra,0);
  assert.deepEqual(sample.changes,[]);
  console.log('PASS locked, growth gate, confirmed peers, privacy projection, 7 calendar days, zero writes and model calls');

  await page.evaluate(()=>{
    sessionStorage.setItem('warmth.taphone.char','a');
    WarmthOS.nav('TaPhone.html?c=a',{});
  });
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('iframe')).some(f=>f.contentDocument?.querySelector('#tpview')));
  const f=page.frames().find(f=>f.url().includes('/TaPhone.html'));
  const click=s=>f.locator(s).first().click({timeout:9000});
  const waitText=(text,visible=true)=>f.waitForFunction(([text,visible])=>document.querySelector('#tpbody')?.innerText.includes(text)===visible,[text,visible]);
  const read=()=>f.locator('#tproot').textContent();
  await click('.tp-row[data-a="directory"]');
  await waitText('阿笙');
  assert.match(await read(),/杉 & <楓>/);
  await page.evaluate(()=>api('an/block',{target:'c',kind:'block'}));
  await waitText('阿笙',false);
  await waitText('杉 & <楓>');
  await page.evaluate(()=>api('characters/b/block',{on:true}));
  await waitText('沒有可顯示的聯絡人');
  assert.doesNotMatch(await read(),/阿笙|杉|PRIVATE_/);
  await page.evaluate(()=>api('an/block',{target:'c',kind:'none'}));
  await waitText('阿笙');
  await click('[data-a="directory"][data-t="activity"]');
  await waitText('一起聽');
  assert.match(await read(),/ANGEL.NET · 公開發文/);
  assert.match(await read(),/朋友圈 · 發布動態/);
  assert.doesNotMatch(await read(),/PRIVATE_|阿笙/);
  assert.ok(await f.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
    document.querySelector('#tpbody').scrollWidth<=document.querySelector('#tpbody').clientWidth+1));
  console.log('PASS',viewport.width,'direct block, ANGEL block and undo, escaped names, in-app history only');

  await f.evaluate(()=>{
    const api=WOS.api;
    WOS.api=(path,...args)=>{
      if(!path.endsWith('/contacts'))return api(path,...args);
      WOS.api=api;
      return api(path,...args).then(data=>new Promise(done=>{window.resumeDirectory=()=>done(data);}));
    };
  });
  await click('[data-a="directory"][data-t="contacts"]');
  await f.waitForFunction(()=>!!window.resumeDirectory);
  await page.evaluate(()=>api('characters/a/privacy/revoke',{target:'phone'}));
  await f.waitForSelector('.tp-lock');
  await f.evaluate(async()=>{resumeDirectory();await new Promise(requestAnimationFrame);});
  assert.doesNotMatch(await read(),/阿笙|杉|PRIVATE_|一起聽/);
  assert.equal(await f.locator('[data-a="directory"]').count(),0);
  const after=await page.evaluate(async()=>[await directory(),await activity()]);
  assert.ok(after.every(x=>x.locked && !x.items && !x.contacts));
  console.log('PASS late reply cannot repopulate the locked phone');
},viewport);
