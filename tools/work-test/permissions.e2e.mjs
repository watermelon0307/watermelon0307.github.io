// Real SQLite picker on a disposable local profile. No external calls.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
await withAngel(async page=>{
  page.setDefaultTimeout(16000);
  const sample=await page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    db.tx(()=>{
      for(let i=0;i<500;i++) {
        const flags={privateNote:'PRIVATE'.repeat(80),proactiveOff:true};
        if(i===1)flags.blocked=true;
        if(i===2)flags.blockedMe={until:sim.now+86400000};
        if(i===3)flags.sandbox=true;
        if(i===5)flags.memoryPrefs={longTerm:false};
        if(i===6)flags.blockedMe={until:sim.now-1000};
        db.run("INSERT INTO characters(id,kind,name,avatar,data,created_at,updated_at) VALUES(?,?,?,?,?,?,?)",
          'pick_'+i,i===4?'npc':'custom','聯絡人 '+i,'PRIVATE_AVATAR',JSON.stringify(flags),sim.now+i,sim.now);
      }
    });
    const ref='core/files/folder_for_picks';
    await api('core/files',{op:'create',id:'folder_for_picks',parent:'',kind:'folder',title:'共享目錄',text:''});
    await api('core/files',{op:'create',id:'table_for_picks',parent:'',kind:'table',title:'航海日誌',text:'剛好抵達'});
    await api(ref+'/sharing',{actor:'pick_0',mode:'r'});
    db.run('UPDATE characters SET data=? WHERE id=?',JSON.stringify({blocked:true}),'pick_0');
    const all=await api('characters');
    const before=new TextEncoder().encode(JSON.stringify(all)).length;
    const projected=await api(ref+'/sharing?view=picker');
    const after=new TextEncoder().encode(JSON.stringify(projected)).length;
    const memory=await api('core/files/table_for_picks/recipients');
    const who=s=>s.people.filter(c=>/^pick_[0-6]$/.test(c.id)).map(c=>[c.id,!!c.revokeOnly]);
    const valid=projected.people.find(c=>c.id==='pick_6');
    const base={tree:projected.tree,stamp:'',scope:projected.scope,name:valid.name,created:valid.created};
    window.setGrant=async(expected,mode='w')=>{
      const r=await fetch('/api/'+ref+'/sharing',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({actor:'pick_6',mode,expected})});
      return [r.status,(await r.json()).error];
    };
    const stale=await Promise.all([setGrant({...base,name:'過期名稱'}),setGrant({...base,created:0}),setGrant({...base,scope:'other'})]);
    if((await api('core/workspace/pick_6')).items.length)throw Error('Stale form granted access');
    // File versions must report only the visible authors without a second
    // character call. The standard file payload remains unchanged.
    await api(ref+'/sharing',{actor:'pick_6',mode:'w'});
    const doc=await api('core/workspace/pick_6',{op:'create',path:'共享目錄/作者.md',
      id:'picked_author',text:'文字內容',confirmed:true});
    const detail=await api('core/files/'+doc.id+'?view=history');
    if(Object.keys(detail.authors).length!==1||detail.authors.pick_6!=='聯絡人 6')throw Error('Wrong byline');
    if((await api('core/files/'+doc.id)).authors)throw Error('Unrelated file consumer received bylines');
    await api(ref+'/sharing',{actor:'pick_6',mode:''});
    window.grantReads=0;
    const request=window.fetch;
    window.fetch=function(url,init){
      const path=String(url?.url||url);
      if(/\/api\/characters$/.test(path))grantReads++;
      return request.apply(this,arguments);
    };
    return {before,after,stale,memory:who(memory),folder:who(projected),
      secrets:/PRIVATE|wallet|avatar|memoryPrefs|剛好抵達/.test(JSON.stringify([projected,memory]))};
  });
  assert.ok(sample.after*4<sample.before);
  assert.equal(sample.secrets,false);
  assert.deepEqual(sample.folder,[['pick_0',true],['pick_5',false],['pick_6',false]]);
  assert.deepEqual(sample.memory,[['pick_6',false]]);
  assert.deepEqual(sample.stale,[[409,'role_permission'],[409,'role_permission'],[409,'profile_changed']]);
  console.log('PASS 500 roles, UTF-8 payload',sample.before,'->',sample.after,'bytes, visibility, identity and scope');
  await page.evaluate(()=>WarmthOS.nav('Files.html',{}));
  const frame=page.frameLocator('iframe[src*="Files.html"]').last();
  const op=key=>frame.locator('[data-op="'+key+'"]').first();
  const idle=()=>frame.locator('#files[aria-busy=false]').waitFor({state:'attached'});
  const pick=i=>frame.locator('.grants select[data-actor="pick_'+i+'"]');
  const q=frame.locator('#share-query');
  await frame.locator('.document[data-id=folder_for_picks]').click();
  await op('share').click();
  await q.waitFor();
  await idle();
  assert.equal(await frame.locator('.grants select').count(),32);
  assert.equal(await pick(0).inputValue(),'r');
  const blocked=await pick(0).evaluate(s=>[...s.options].map(o=>[o.value,o.disabled]));
  assert.deepEqual(blocked,[['',false],['r',true],['w',true]]);
  await pick(0).selectOption('');
  await idle();
  assert.equal(await pick(0).inputValue(),'');
  assert.equal(await page.evaluate(async()=>(await api('core/files/folder_for_picks/sharing')).grants.length),0);
  await op('share-next').click();
  await op('share-prev').waitFor();
  await op('share-prev').click();
  await idle();
  // NFKC normalization, literal search and Enter cannot submit a generic file form.
  await q.fill('聯絡人 ４９９');
  await q.press('Enter');
  await pick(499).waitFor();
  assert.equal(await frame.locator('.grants select').count(),1);
  const doc=page.frames().find(x=>x.url().includes('/Files.html'));
  await doc.evaluate(()=>{
    const send=WOS.api;
    WOS.api=async function(p,o){
      if(p.endsWith('/sharing')&&o?.body)await new Promise(resolve=>window.release=resolve);
      return send.apply(this,arguments);
    };
  });
  await pick(499).selectOption('r');
  await doc.waitForFunction(()=>!!window.release);
  assert.equal(await q.isDisabled(),true);
  await doc.evaluate(()=>release());
  await idle();
  assert.equal(await pick(499).inputValue(),'r');
  await page.evaluate(()=>api('core/files/folder_for_picks/sharing',{actor:'pick_499',mode:''}));
  await pick(499).selectOption('w');
  await doc.waitForFunction(()=>document.querySelector('#share-choices')?.disabled);
  await doc.evaluate(()=>release());
  await idle();
  await frame.locator('#failure.error').waitFor();
  assert.equal(await pick(499).inputValue(),'');
  assert.equal(await page.evaluate(async()=>(await api('core/workspace/pick_499')).items.length),0);
  assert.equal(await page.evaluate(()=>grantReads),0);
  assert.equal(await page.evaluate(()=>sim.calls),0);
  console.log('PASS paged grant panel, explicit revocation, busy lock and stale response reload');
},{width:390,height:844});
