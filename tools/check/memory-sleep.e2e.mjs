import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
await withAngel(async page=>{
  const front=name=>page.waitForFunction(name=>WarmthOS.current===name &&
    document.querySelector('.wos-win.top.ready')?.dataset.page===name &&
    !document.querySelector('.wos-moving,.wos-slash'),name);
  await page.evaluate(()=>{
    const {db}=YWVecMemApp, time=Date.now();
    for(const who of ['april','may']){
      db.run("INSERT INTO characters(id,kind,name,data,created_at,updated_at) VALUES(?,'custom',?,?,?,?)",
        who,who,JSON.stringify({proactiveOff:true}),time,time);
      db.run('INSERT INTO memories(id,character_id,content,source,created_at) VALUES(?,?,?,\'user\',?)',who,who,'初版 '+who,time);
    }
    sessionStorage.setItem('warmth.memory.char','april');
    window.change=(n,who='april')=>{
      db.run('UPDATE memories SET content=? WHERE id=?','更新 '+n,who);
      YWVecMemApp.bus.publish({type:'memory_change',characterId:who});
    };
    WarmthOS.nav('Memory.html',{});
  });
  await front('Memory');
  const hall=page.frames().find(f=>f.url().includes('/os/Memory.html'));
  await hall.waitForFunction(()=>window.MM?.S.active[0]?.id==='april' && !MM.S.loading);
  await hall.evaluate(()=>{
    const read=WOS.api;
    const jobs=window.probe={calls:0,aborted:0,held:[]};
    WOS.api=async(path,opt)=>{
      if(!path.endsWith('/memories?all=1&view=hall'))return read(path,opt);
      jobs.calls++;
      if(jobs.hold){
        jobs.hold=false;
        const res=await read(path,opt);
        opt?.signal?.addEventListener('abort',()=>jobs.aborted++,{once:true});
        await new Promise(resolve=>jobs.held.push(resolve));
        return res; // This reader deliberately returns after cancellation.
      }
      return read(path,opt);
    };
    MM.go('gallery');
  });
  const state=()=>hall.evaluate(()=>({calls:probe.calls,aborted:probe.aborted,text:MM.S.active[0]?.content,loading:MM.S.loading,stale:MM.S.error}));
  const cover=async()=>{
    await page.evaluate(()=>{WarmthOS.nav('Settings.dc.html',{});});
    await front('Settings');
    await hall.waitForFunction(()=>document.documentElement.classList.contains('wos-covered'));
  };
  const wake=async()=>{
    await page.evaluate(()=>{WarmthOS.back();});
    await front('Memory');
  };
  const loaded=n=>hall.waitForFunction(n=>!MM.S.loading && MM.S.active[0]?.content==='更新 '+n,n);
  await hall.waitForFunction(()=>window.MM3D && document.getElementById('mstage'));
  await hall.evaluate(()=>{
    const close=MM3D.unmount,open=MM3D.mount;
    probe.parks=0; probe.attaches=0;
    MM3D.unmount=function(){probe.parks++;return close.apply(this,arguments)};
    MM3D.mount=function(){probe.attaches++;return open.apply(this,arguments)};
  });
  await cover();
  assert.deepEqual(await hall.evaluate(()=>[probe.parks,probe.attaches,!!document.querySelector('#mstage canvas')]),[1,0,false]);
  await wake();
  await hall.waitForFunction(()=>probe.attaches===1);
  assert.deepEqual(await hall.evaluate(()=>[probe.parks,probe.attaches,MM.S.view,probe.calls]),[1,1,'gallery',0]);
  await cover();
  await page.evaluate(()=>{for(let i=1;i<=20;i++)change(i);});
  await page.waitForTimeout(680);
  await page.evaluate(()=>change(21));
  await page.waitForTimeout(630);
  const asleep=await state();
  await wake();
  await loaded(21);
  const resumed=await state();
  console.log(JSON.stringify({asleep,resumed}));
  assert.deepEqual(asleep,{calls:0,aborted:0,text:'初版 april',loading:false,stale:''});
  assert.deepEqual(resumed,{calls:1,aborted:0,text:'更新 21',loading:false,stale:''});
  assert.equal(await hall.evaluate(()=>MM.S.view),'gallery');
  // Editing another character cannot wake this viewer.
  await page.evaluate(()=>change(22,'may'));
  await page.waitForTimeout(540);
  assert.deepEqual(await state(),resumed);

  await hall.evaluate(()=>{probe.hold=true;top.change(23);});
  await hall.waitForFunction(()=>probe.held.length===1);
  await cover();
  await hall.waitForFunction(()=>probe.aborted===1 && !MM.S.loading);
  await page.evaluate(()=>change(24));
  await wake();
  await loaded(24);
  await hall.evaluate(()=>probe.held.shift()());
  assert.deepEqual(await state(),{calls:3,aborted:1,text:'更新 24',loading:false,stale:''});

  // A load started by an explicit action supersedes a pending automatic
  // read. The late completion must neither roll back data nor reset input.
  const query=hall.locator('#mq');
  await query.fill('更新');
  await hall.evaluate(()=>{probe.hold=true;top.change(25);});
  await hall.waitForFunction(()=>probe.held.length===1);
  await hall.evaluate(async()=>{
    const {db}=top.YWVecMemApp;
    db.run("UPDATE memories SET content='更新 26' WHERE id='april'");
    await MM.reload();
    probe.held.shift()();
  });
  await loaded(26);
  assert.equal(await query.inputValue(),'更新');
  assert.deepEqual(await state(),{calls:5,aborted:2,text:'更新 26',loading:false,stale:''});
  // Lock the session while hidden. No delayed event or resume can restore it.
  await cover();
  await page.evaluate(()=>{change(27);document.dispatchEvent(new CustomEvent('yowen:logout'));});
  await hall.waitForFunction(()=>MM.S.revoked);
  await hall.evaluate(()=>window.dispatchEvent(new Event('wos:uncover')));
  await page.waitForTimeout(520);
  assert.deepEqual(await hall.evaluate(()=>[probe.calls,MM.S.list.length,MM.S.ch,MM.S.lookup.size]),[5,0,null,0]);
  console.log('Memory • suspended behind another app, one foreground read, no stale edits, logout');
});
