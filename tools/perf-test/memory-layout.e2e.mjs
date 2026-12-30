import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
await withAngel(async page=>{
  const front=name=>page.waitForFunction(name=>WarmthOS.current===name &&
    document.querySelector('.wos-win.top.ready')?.dataset.page===name &&
    !document.querySelector('.wos-moving,.wos-slash'),name);
  await page.evaluate(()=>{
    const {db}=YWVecMemApp, time=Date.now();
    for(const who of ['april','may']){
      db.run("INSERT INTO characters(id,kind,name,data,created_at,updated_at) VALUES(?,'custom',?,?,?,?)",
        who,who,JSON.stringify({proactiveOff:true}),time,time);
      for(let i=0;i<101;i++)db.run("INSERT INTO memories(id,character_id,content,source,created_at) VALUES(?,?,?,'user',?)",
        who+i,who,(who==='april'?'單車筆記':'私人備忘')+i+'一起登山讀書'.repeat(32),time-i*30000);
    }
    sessionStorage.setItem('warmth.memory.char','april');
    WarmthOS.nav('Memory.html',{});
  });
  await front('Memory');
  const hall=page.frames().find(f=>f.url().includes('/os/Memory.html'));
  await hall.waitForFunction(()=>window.MM?.S.active.length && !MM.S.loading);
  await hall.waitForFunction(()=>window.MM3D);
  await hall.evaluate(()=>MM3D.useLite());
  await hall.waitForFunction(()=>window.MM3DLite);
  assert.equal(await hall.evaluate(()=>MM.S.active.length),101);
  const cover=async()=>{
    await page.evaluate(()=>{WarmthOS.nav('Settings.dc.html',{});});
    await front('Settings');
    await hall.waitForFunction(()=>document.documentElement.classList.contains('wos-covered'));
  };
  const wake=async()=>{
    await page.evaluate(()=>{WarmthOS.back();});
    await front('Memory');
  };
  await hall.evaluate(()=>{
    const Native=window.Worker;
    const p=window.layoutProbe={made:0,sent:0,done:0,cancelled:0,rendered:0,hold:true,fail:false};
    window.Worker=class extends Native{
      constructor(url,options){
        const target=options?.name==='WarmthMemoryLayout';
        if(target){
          p.made++;
          if(p.fail)throw new Error('Worker blocked for this test');
        }
        super(url,options);
        this.target=target;
        if(target)this.addEventListener('message',()=>p.done++);
      }
      terminate(){if(this.target)p.cancelled++;super.terminate();}
      postMessage(message,...rest){
        if(this.target){
          p.sent++;
          p.count=message.rows.length;
          p.isolated=message.rows.every(row=>Object.keys(row).sort().join()==='at,cat,seed,text' &&
            row.text.startsWith('單車筆記')) && !/april|may|私人備忘/.test(JSON.stringify(message));
          if(p.hold)return;
        }
        super.postMessage(message,...rest);
      }
    };
    const mount=MM3DLite.mount;
    MM3DLite.mount=function(el,mode,graph,...rest){
      if(mode==='stars'){
        p.rendered++;
        p.n=graph.positions.length;
        p.edges=graph.edges.length;
        const fingerprint=JSON.stringify([graph.edges,graph.positions]);
        if(!window.firstLayout)window.firstLayout=fingerprint;
        p.same=fingerprint===window.firstLayout;
      }
      return mount.call(this,el,mode,graph,...rest);
    };
    MM.go('stars');
  });
  const view=()=>hall.evaluate(()=>layoutProbe);
  await hall.waitForFunction(()=>layoutProbe.sent===1);
  await cover();
  const hidden=await view();
  assert.equal(hidden.cancelled,1);
  assert.equal(hidden.rendered,0);
  await hall.evaluate(()=>{layoutProbe.hold=false;});
  await wake();
  await hall.waitForFunction(()=>layoutProbe.rendered===1);
  const drawn=await view();
  console.log('Worker results',drawn);
  assert.equal(drawn.made,2);
  assert.equal(drawn.done,1);
  assert.equal(drawn.cancelled,2);
  assert.equal(drawn.count,96);
  assert.equal(drawn.n,96);
  assert.equal(drawn.isolated,true);
  assert.ok(drawn.edges>0);
  await cover(); await wake();
  await hall.waitForFunction(()=>layoutProbe.rendered===2);
  assert.deepEqual(await view(),{...drawn,rendered:2});
  await hall.evaluate(()=>{layoutProbe.fail=true; MM.render();});
  await hall.waitForFunction(()=>layoutProbe.rendered===3);
  const local=await view();
  assert.deepEqual(local,{...drawn,made:3,fail:true,rendered:3});
  await hall.evaluate(()=>{ MM.S.starPage=1; MM.render(); });
  await hall.waitForFunction(()=>layoutProbe.rendered===4);
  const last=await view();
  assert.equal(last.n,5);
  assert.equal(last.made,3);
  assert.equal(last.same,false);
  console.log('✓ 96 cards, worker cancellation, foreground reuse, exact fallback and independent last page');
},{width:390,height:810});
