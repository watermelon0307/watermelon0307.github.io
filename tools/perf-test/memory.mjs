// PERF_ONLY=memory node tools/perf-test/perf.mjs
import assert from 'node:assert/strict';
export async function verifyMemories({p,ch,page,api,errs,shot}) {
  const n=Number(process.env.MEM_COUNT)||2000,baseline=!!process.env.MEM_BASELINE;
  await p.evaluate(({cid,n})=>{
    const db=YWVecMemApp.db,now=Date.now();
    db.run(`WITH RECURSIVE items(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM items WHERE n<?)
      INSERT INTO memories(id,character_id,kind,content,importance,created_at,source)
      SELECT 'mem_bulk_'||n,?,'event','清晨的觀測日誌 第 '||n||' 天',3,?+n,'user' FROM items`,n,cid,now-n-1000);
    db.run("INSERT INTO characters(id,name,data,created_at,updated_at) SELECT 'mem_peer','拾月',data,?,? FROM characters WHERE id=?",now,now,cid);
    // Two source memories were consolidated, and there is an unrelated,
    // inconsistent cross-character back reference in an imported record.
    for(const [i,owner] of [cid,cid,'other'].entries()){
      db.run("INSERT INTO memories(id,character_id,kind,content,importance,created_at,source,retracted_at,superseded_by,fixed_at,fix_kind) VALUES(?,?,'event',?,5,?,'user',?,?,?,'tidy')",
      'mem_test_'+i,owner,'早期手記 '+i,now-n-2000+i,now,'mem_bulk_'+n,now);
    }
    sessionStorage.setItem('warmth.memory.char',cid);
  },{cid:ch.id,n});
  const room=await page(p,'Memory.html');
  await room.waitForFunction(n=>window.MM?.S?.active?.length===n&&!MM.S.loading,n,{timeout:45000});
  const result=await room.evaluate(async()=>{
    const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const start=performance.now();
    MM.go('gallery');
    const sync=performance.now()-start;
    await frame();
    const ms=performance.now()-start;
    const cards=()=>document.querySelectorAll('.mm-list [data-m=mem]').length;
    const mounted=cards(),q=document.getElementById('mq'),samples=[];
    for(const value of ['清晨','日誌','觀測','觀測日','清晨的','第 1','第 123 ','清晨的','日誌','清晨']){
      const t=performance.now();
      q.value=value;q.dispatchEvent(new Event('input',{bubbles:true}));
      const task=performance.now()-t;
      await frame();
      samples.push({task,total:performance.now()-t});
    }
    return {mounted,sync,ms,samples};
  });
  const head='mem_bulk_'+n;
  const detail=async id=>(await api(p,'/api/memories/'+id+'/detail')).body;
  const data=await detail(head);
  const q=(key,f)=>+result.samples.map(x=>x[key]).sort((a,b)=>a-b)[Math.ceil(result.samples.length*f)-1].toFixed(1);
  const stats={n,baseline,mounted:result.mounted,openTask:+result.sync.toFixed(1),openFrames:+result.ms.toFixed(1),
    samples:result.samples.length,filterTask:{p50:q('task',.5),p95:q('task',.95)},filterFrames:{p50:q('total',.5),p95:q('total',.95)},
    previous:data.previous.map(m=>m.id)};
  console.log(JSON.stringify(stats));
  if(baseline)return stats;
  assert.deepEqual(data.previous.map(m=>m.id).sort(),['mem_test_0','mem_test_1']);
  assert.ok(result.mounted>0&&result.mounted<=60);
  const write=(id,body)=>api(p, '/api/memories/'+id,{method:'PUT',body:{characterId:ch.id,...body}});
  assert.equal((await write(head,{fromVersion:'mem_test_2'})).status,409);
  assert.equal((await write(head,{characterId:'other',content:'越界'})).status,404);
  assert.equal((await write(head,{importance:6})).status,400);
  assert.equal((await api(p,'/api/memories/'+head+'/detail?characterId=other')).status,404);
  assert.equal((await api(p,'/api/memories/'+head+'/detail?before=mem_test_2')).status,404);
  const click=async selector=>{
    const el=room.locator(selector).first();
    await el.waitFor({state:'visible',timeout:12000});
    // Dispatch on the current element. An expired-memory refresh may have
    // replaced the element handle between waitFor() and click().
    await room.evaluate(selector=>{
      const b=document.querySelector(selector);
      if(!b || b.disabled) throw new Error('Unavailable control '+selector);
      b.click();
    },selector);
  };
  const open=async id=>{
    await room.evaluate(id=>MM.openMem(id),id);
    await room.waitForFunction(id=>MM.ctx().mem?.id===id,id,{timeout:12000});
  };
  const active=async (content,count)=>room.waitForFunction(({content,count})=>
    !MM.S.loading && MM.S.active.length===count && MM.S.active.some(x=>x.content===content),{content,count},{timeout:25000});
  const find=async content=>room.evaluate(t=>MM.S.active.find(x=>x.content===t),content);
  const ttl=Date.now()+1000*60*60;
  await room.evaluate(({head,ttl})=>{
    localStorage.setItem('warmth.mem.meta.'+MM.S.cid,JSON.stringify({exp:{[head]:ttl,mem_bulk_14:ttl-3000},locks:{mem_bulk_13:true}}));
  },{head,ttl});
  await click('[data-m=memory-page][data-v="1"]');
  assert.ok(await room.evaluate(()=>MM.S.page===1&&document.activeElement.matches('.mm-list .mm-ex')));
  await room.locator('#mq').fill('第 １２３ 天');
  await room.waitForFunction(()=>document.querySelectorAll('.mm-list .mm-ex').length===1);
  assert.equal(await room.locator('.mm-ex').first().getAttribute('data-id'),'mem_bulk_123');
  await room.locator('#mq').fill('沒有這個記憶');
  await room.waitForFunction(()=>document.querySelector('#mm-results .mm-empty'));
  await room.locator('#mq').fill('');
  await room.waitForFunction(()=>document.querySelectorAll('.mm-list .mm-ex').length===24);
  await room.locator('#mq').blur();
  console.log('✓ 分頁、焦點、全形關鍵字和空結果');
  assert.ok(await room.evaluate(()=>document.querySelector('.mm-av').dataset.initial && !document.querySelector('img[src=""]')));
  if(process.env.CHAT_SHOTS) {
    assert.ok(await room.evaluate(()=>{
      const r=window.MM3D?.rt, gem=document.querySelector('.mm-shelfb');
      return (r?.host.classList.contains('on') && getComputedStyle(r.stage.canvas).visibility==='visible') ||
        getComputedStyle(gem,'::before').content!=='none';
    }));
    await shot(p,'記憶展廳');
  }
  await open(head);
  if(process.env.CHAT_SHOTS)await shot(p,'變化紀錄');
  assert.equal(await room.locator('[data-m=restore-version]').count(),2);
  await click('[data-m=restore-version][data-id=mem_test_0]');
  assert.equal(await room.locator('#me-ct').inputValue(),'早期手記 0');
  assert.equal(await room.locator('#me-imp .on').textContent(),'5');
  await click('#me-imp [data-v="4"]');
  if(process.env.CHAT_SHOTS)await shot(p,'取回記憶');
  await room.evaluate(()=>{
    const btn=document.querySelector('[data-m=save-mem]');
    btn.click();btn.click();
  });
  await active('早期手記 0',n);
  const restored=await find('早期手記 0');
  assert.equal(restored.importance,4);
  assert.notEqual(restored.id,'mem_test_0');
  const versions=(await detail(restored.id)).previous;
  assert.deepEqual(versions.map(m=>m.id).sort(),['mem_test_0','mem_test_1',head].sort());
  assert.equal(versions.find(m=>m.id===head).fixKind,'restore');
  const expiry=async id=>room.evaluate(id=>JSON.parse(localStorage.getItem('warmth.mem.meta.'+MM.S.cid)).exp[id],id);
  assert.equal(await expiry(restored.id),ttl);
  assert.equal(await expiry(head),undefined);
  console.log('✓ 套用歷史版、連按儲存、保留目前內容及期限');
  await open(restored.id);
  await click('[data-m=edit]');
  await room.locator('#me-ct').fill('保留表單，等待核對');
  assert.equal((await write(restored.id,{importance:2})).status,200);
  await click('[data-m=save-mem]');
  await room.waitForFunction(()=>document.getElementById('me-error')?.textContent.includes('已變動'));
  assert.equal(await room.locator('#me-ct').inputValue(),'保留表單，等待核對');
  assert.equal((await detail(restored.id)).memory.importance,2);
  await click('[data-m=close]');
  await open(restored.id);
  await click('[data-m=merge]');
  await room.locator('#merge-search').fill('第 １３ 天');
  await room.waitForFunction(()=>document.querySelector('#merge-items [role=status]')?.textContent.includes('沒有可合併'));
  assert.equal((await write('mem_bulk_13',{importance:2})).status,409);
  await room.locator('#merge-search').fill('第 14 天');
  await click('[data-m=merge-choose][data-id=mem_bulk_14]');
  await room.locator('#me-ct').fill('兩段手記的合併版');
  await click('[data-m=save-mem]');
  await active('兩段手記的合併版',n-1);
  const merged=await find('兩段手記的合併版');
  assert.equal(await expiry(merged.id),ttl-3000);
  assert.deepEqual((await detail(merged.id)).previous.map(x=>x.id).sort(),['mem_test_0','mem_test_1',head,restored.id,'mem_bulk_14'].sort());
  console.log('✓ 競爭修改保留草稿，鎖定記憶不參與合併，兩條來源仍可追溯');
  const path='/api/characters/'+encodeURIComponent(ch.id)+'/memories/archive';
  const expids=['mem_bulk_12','mem_bulk_13','mem_bulk_20'];
  await room.evaluate(ids=>{
    const k='warmth.mem.meta.'+MM.S.cid,mt=JSON.parse(localStorage.getItem(k));
    mt.exp[ids[0]]=mt.exp[ids[1]]=Date.now()-300;
    mt.exp[ids[2]]=Date.now()+864e5;
    localStorage.setItem(k,JSON.stringify(mt));
  },expids);
  assert.deepEqual((await api(p,path,{body:{ids:expids}})).body.archived,[expids[0]]);
  assert.deepEqual((await api(p,path,{body:{ids:expids}})).body.archived,[]);
  assert.equal((await api(p,path,{body:{ids:Array(201).fill('x')}})).status,400);
  assert.equal((await api(p,'/api/memories/'+expids[0]+'/restore',{body:{characterId:'other'}})).status,404);
  await room.evaluate(()=>MM.go('time'));
  await click('[data-m=time-page][data-v="1"]');
  assert.equal(await room.locator('.mm-tl .mm-ex').count(),24);
  await room.evaluate(()=>MM.go('stars'));
  await room.locator('[data-m=star-page][data-v="1"]').click();
  assert.ok(await room.evaluate(()=>document.querySelector('.mm-over').offsetHeight+74<=document.getElementById('mstage').offsetTop+2));
  if(process.env.CHAT_SHOTS)await shot(p,'星圖分區');
  assert.ok(await room.evaluate(()=>MM.S.starPage===1));
  await room.evaluate(()=>MM.go('gallery'));
  const deleted=await api(p,'/api/memories/'+merged.id+'?hard=1&characterId='+encodeURIComponent(ch.id),{method:'DELETE'});
  assert.equal(deleted.body.affected,6);
  assert.equal((await api(p,'/api/memories/'+restored.id+'/detail')).status,404);
  assert.equal((await api(p,'/api/memories/mem_test_2/detail?characterId=other')).status,200);
  console.log('✓ 到期批次重放、角色隔離、星圖分區、移除版本樹');
  await checkPrivacyAndRecovery(p,ch.id,room);
  await observeOwnerChange(p,ch.id,room,click);
  assert.deepEqual(errs,[]);
  return stats;
}

// All records, provider responses and storage faults live only in this test context.
async function checkPrivacyAndRecovery(p,cid,room) {
  const result=await p.evaluate(async cid=>{
    const context=YWVecMemApp,{db,llm}=context, get=llm.get, now=context.now;
    const call=async (path,body,method='POST')=>{
      const res=await fetch('/api/'+path,{method:body?method:'GET',
        headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined});
      return {status:res.status,data:await res.json()};
    };
    const base='characters/'+cid, tidy=base+'/memories/tidy',root='memories/',earlier='mem_long_';
    const ts=Date.now()-10000;
    db.tx(()=>{
      // More than one page, including tied timestamps.
      for(let i=0;i<64;i++)db.run(`INSERT INTO memories(id,character_id,kind,content,importance,created_at,source,retracted_at,superseded_by,fixed_at)
        VALUES(?,?,'event',?,5,?,'user',?,?,?)`,earlier+i,cid,'日誌 '+i,ts,ts,'mem_bulk_16',ts+1);
    });
    const page1=(await call(root+'mem_bulk_16/detail')).data;
    const page2=(await call(root+'mem_bulk_16/detail?before='+page1.previous[0].id)).data;
    const history=[page1.previous.length,page1.hasMore,page2.previous.length,page2.hasMore,new Set([...page1.previous,...page2.previous].map(r=>r.id)).size];
    const m=await call(root+'mem_bulk_21/detail'), original=m.data.memory;
    const opts={recipient:'mem_peer',characterId:cid,original,confirmed:true};
    const share=(more={})=>call(root+'mem_bulk_21/share',{...opts,...more});
    const disabled=await share();
    const setShare=on=>call(base,{data:{memoryPrefs:{share:on}}},'PUT');
    await setShare(true);
    const missing=await share({confirmed:false});
    const wrong=await share({original:{...original,content:'已過期'}});
    const one=await share(), replay=await share();
    await setShare(false);
    const revoked=await share();
    const peer=db.all("SELECT * FROM memories WHERE character_id='mem_peer'");
    const shared=[disabled.status,missing.status,wrong.status,one.status,replay.data.duplicate,revoked.status,peer.length,
      peer[0]?.content===original.content,peer[0]?.source_message_id,peer[0]?.source_quote];
    // Only these two unprotected, most recent rows may be joined.
    for(const [i,id] of ['mem_bulk_13','mem_bulk_24','mem_bulk_25'].entries()){
      db.run("UPDATE memories SET pinned=1,created_at=?,content=? WHERE id=?",ts+5000-i,'手寫卡片 '+id,id);
    }
    const prompts=[];
    llm.get=()=>({name:'fixture',stream:async ({messages})=>{
      prompts.push(messages[0].content);
      return JSON.stringify({merges:[{refs:['m1','m2'],content:'手寫卡片合輯'}]});
    }});
    const plan=async()=>(await call(tidy,{})).data;
    const apply=x=>call(tidy+'/apply',{planId:x.planId,accept:x.items.map(i=>i.id)});
    const tally=()=>db.get("SELECT count(*) n FROM memories WHERE character_id=? AND retracted_at IS NULL",cid).n;
    const before=tally();
    try{
      const a=await plan();
      if(a.items?.[0]?.mems?.length!==2) throw new Error('整理清單沒有取得兩筆來源 '+String(a.error||''));
      const bad=a.items[0].mems[1];
      if(bad!=='mem_bulk_25')throw new Error('整理範圍錯誤');
      // sql.js export may reopen the DB and drop TEMP triggers between calls.
      // Fail the second source update within the actual SQLite transaction.
      const run=db.run;
      let failed, hits=0;
      try {
        db.run=function(sql,...args){
          if(sql.includes("fix_kind = 'tidy'") && ++hits===2) throw new Error('simulated exhausted storage');
          return run.call(this,sql,...args);
        };
        failed=await apply(a);
        if(hits!==2)throw new Error('測試未覆蓋第二筆更新');
      } finally { db.run=run; }
      const afterRollback=tally();
      const b=await plan();
      db.run("UPDATE memories SET importance=1 WHERE id='mem_bulk_24'");
      const conflict=await apply(b);
      const c=await plan();
      const t=now.call(context).getTime();
      context.now=()=>new Date(t+31*60000);
      const expired=await apply(c);
      context.now=now;
      const d=await plan();
      const done=await apply(d), again=await apply(d);
      const first=done.data.replacements?.[0]?.to;
      const after=first?(await call(root+first+'/detail')).data:null;
      return {history,shared,tidy:[
        !prompts.some(v=>v.includes('mem_bulk_13')),prompts.every(v=>(v.match(/^- \[m\d+\]/gm)||[]).length<=80),
        failed.data.done,failed.data.skipped?.length,before===afterRollback,
        conflict.data.done,expired.status,done.data.done,again.status,after?.previous.length,tally()===before-1
      ]};
    } finally {
      llm.get=get;context.now=now;
    }
  },cid);
  assert.deepEqual(result.history,[50,true,14,false,64]);
  assert.deepEqual(result.shared,[403,403,409,200,true,403,1,true,null,null]);
  assert.deepEqual(result.tidy,[true,true,0,1,true,0,400,1,400,2,true]);
  console.log('✓ 版本游標、分享逐次確認與撤銷、整理限量、過期與交易回滾');
  const retry=await room.evaluate(async()=>{
    const real=WOS.api;
    const key='warmth.mem.meta.'+MM.S.cid;
    const mt=JSON.parse(localStorage.getItem(key));
    const due='mem_bulk_28';
    mt.exp[due]=Date.now()-1000;
    localStorage.setItem(key,JSON.stringify(mt));
    try {
      WOS.api=(path,options)=>path.endsWith('/memories/archive')?Promise.reject(new Error('測試封存中斷')):real(path,options);
      await MM.reload();
      await new Promise(r=>requestAnimationFrame(r));
      const preserved=!!JSON.parse(localStorage.getItem(key)).exp[due]&&!MM.byId(due)?.retracted;
      WOS.api=(path,options)=>path.endsWith('/memories?all=1&view=hall')?Promise.reject(new Error('測試讀取中斷')):real(path,options);
      await MM.reload();
      const canRetry=!!document.querySelector('[data-m=retry-load]');
      return {preserved,canRetry};
    }finally{WOS.api=real;}
  });
  assert.deepEqual(retry,{preserved:true,canRetry:true});
  await room.evaluate(()=>document.querySelector('[data-m=retry-load]').click());
  await room.waitForFunction(()=>!MM.S.error&&!MM.S.loading&&MM.byId('mem_bulk_28')?.retracted);
  console.log('✓ 封存中斷保留期限，讀取異常可重試');
}


async function observeOwnerChange(p,cid,room,click) {
  await room.evaluate(()=>{
    const native=WOS.api;
    window.delayedObservations=[];
    window.restoreObservations=()=>WOS.api=native;
    WOS.api=(path,opt)=>path!=='/api/ai/design'?native(path,opt):new Promise(resolve=>{
      delayedObservations.push({signal:opt.signal,resolve:()=>resolve({text:JSON.stringify({
        fields:{now:{text:'過期的角色觀察',sources:['M1'],certainty:'confirmed'}}})})});
    });
    MM.go('eyes');
  });
  await room.waitForFunction(()=>document.querySelector('.mm-obs'));
  assert.equal(await room.evaluate(()=>delayedObservations.length),0);
  assert.equal(await room.locator('.mm-obs .mm-tag.ok').count(),0);
  await p.evaluate(async cid=>{
    const {db}=YWVecMemApp;
    db.run("UPDATE memories SET importance=5,content=? WHERE character_id=? AND retracted_at IS NULL AND id LIKE 'mem_bulk_%' AND CAST(substr(id,10) AS INT)<=160",'驗證文字'.repeat(120),cid);
    const result=await fetch('/api/facts/location?characterId='+encodeURIComponent(cid),{
      method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({value:'小山村',scope:'character'})});
    if(!result.ok) throw new Error('測試近況寫入失敗');
    db.run("INSERT OR REPLACE INTO character_fact_suggestions(character_id,slot,value,suggested_at) VALUES(?,'job',?,?)",cid,'未確認建議',Date.now());
  },cid);
  await room.evaluate(()=>MM.reload());
  await room.evaluate(()=>{
    const native=WOS.api;
    window.endBudgetCheck=()=>{WOS.api=native;};
    WOS.api=(path,opt)=>{
      if(path!=='/api/ai/design')return native(path,opt);
      window.budgetPrompt=opt.body.prompt;
      return Promise.resolve({text:JSON.stringify({fields:{
        now:{text:'觀測紀錄',sources:['M1','M1'],certainty:'confirmed'},
        life:{text:'引用超出預算的資料',sources:['M1','M59']},
        values:{text:'引用缺少的資料',sources:['constructor']}}})});
    };
  });
  p.once('dialog',d=>d.accept());
  await click('[data-m=eyes-gen]');
  await room.waitForFunction(()=>MM.exportObservations()?.versions[0].by==='ai');
  const evidence=await room.evaluate(()=>{
    const v=MM.exportObservations().versions[0],s=budgetPrompt;
    const cited=v.fields.now.sources[0],source=MM.S.lookup.get(cited);
    MM.S.lookup.delete(cited);
    const hidden=!MM.exportObservations().versions[0].fields.now;
    MM.S.lookup.set(cited,source);
    endBudgetCheck();
    return [s.length<=3900, s.includes('小山村'), !s.includes('未確認建議'), v.basis===(s.match(/^M\d+｜/gm)||[]).length,
      !v.fields.life && !v.fields.values, v.fields.now.certainty,v.fields.now.sources.length, hidden];
  });
  assert.deepEqual(evidence,[true,true,true,true,true,'inferred',1,true]);
  console.log('✓ 模型輸入上限、排除未確認個資、引文核對、移除來源後不匯出相關印象');
  p.once('dialog',d=>d.accept());
  await click('[data-m=eyes-gen]');
  await room.waitForFunction(()=>delayedObservations.length===1);
  await click('[data-m=who]');
  await click('[data-m=pick-char][data-id=mem_peer]');
  await room.waitForFunction(()=>MM.S.cid==='mem_peer'&&!MM.S.loading);
  const retained=await room.evaluate(async cid=>{
    const [task]=delayedObservations;
    task.resolve();
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    restoreObservations();
    const inputs=[localStorage.getItem('warmth.mem.eyes.'+cid),localStorage.getItem('warmth.mem.eyes.mem_peer'),document.body.textContent];
    return [task.signal.aborted,...inputs.map(v=>!!v?.includes('過期的角色觀察'))];
  },cid);
  assert.deepEqual(retained,[true,false,false,false]);
  await room.evaluate(()=>{
    MM.go('gallery');
    top.document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'different-account'}}));
  });
  assert.ok(await room.evaluate(()=>MM.S.revoked && !MM.S.list.length && !MM.S.cid && !MM.S.chars.length &&
    !document.querySelector('.mm-ex') && document.getElementById('mview').textContent.includes('帳號已切換')));
  console.log('✓ 本機印象預設、推測標記、角色切換取消與帳號切換清除畫面');
}
