// The same foreground social drawer in a new profile and after an offline upgrade.
// Only the role definitions, starting schedules and simulated time are fixtures.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {enterAngel} from './core-visit.mjs';
import {join} from 'node:path';
const H=3600000,dir=process.env.OUTING_SHOTS;
const one='lf_book_1',two='lf_book_2';
export async function verifyOutings(page,base,reboot){
  const dialogue=process.env.OFFLINE_DIALOGUE==='1';
  const {now,first,second,poem}=await page.evaluate(async({one,two,H,dialogue})=>{
    const db=YWVecMemApp.db;
    for(const [id,name] of [[one,'晴子'],[two,'小禾']]){
      angelAdd(id,{likes:['閱讀'],...(dialogue?{privacyLock:{phone:false}}:{})});
      db.run('UPDATE characters SET name=? WHERE id=?',name,id);
      await api('characters/'+id+'/state');
    }
    db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'");
    await api('an/tick',{syncOnly:true,sync:true});
    await api('an/cfg',{participate:true,freq:'high',ai:false,quiet:{on:false}});
    const {id}=await api('an/community',{name:'湖畔讀書會',topic:'閱讀',members:[one,two]});
    const invite=(title,text,t)=>api('an/post',{community:id,title,text,event:true,startsAt:sim.now+t,durationMin:60,vis:'public'});
    const first=await invite('交換一本詩集','把想分享的詩集帶來。',H/2);
    const second=await invite('湖邊的散文課','在湖邊讀一段散文。',H*2);
    sim.now+=H*3;
    return {now:sim.now,first:first.event,second:second.event,poem:first.id};
  },{one,two,H,dialogue});
  await page.waitForFunction(({now,one,two})=>YWVecMemApp.db.get("SELECT COUNT(*) n FROM inner_state WHERE character_id IN (?,?) AND updated_at=?",one,two,now).n===2,{now,one,two},{timeout:45000});
  const visits=()=>page.evaluate(({first,second})=>YWVecMemApp.db.all("SELECT account,peer FROM an_visits WHERE event IN (?,?) ORDER BY arrived_at,account",first,second),{first,second});
  const records=await visits();
  assert.deepEqual(records,[{account:one,peer:two},{account:two,peer:one},{account:one,peer:two},{account:two,peer:one}]);
  const get=id=>page.evaluate(id=>api('characters/'+id+'/life/social'),id);
  const initial=await get(one);
  assert.deepEqual(initial.items,[]);
  assert.deepEqual(initial.sources,['club']);
  assert(initial.first && !initial.enabled && initial.token);
  const send=(id,body,suffix='')=>page.evaluate(async({id,body,suffix})=>{
    const r=await fetch('/api/characters/'+id+'/life/social'+suffix,{method:suffix?'POST':'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    return {status:r.status,data:await r.json()};
  },{id,body,suffix});
  const yes={on:true,history:true,token:initial.token};
  assert.equal((await send(two,yes)).status,409,'no grant for another character');
  assert.equal((await send(one,{...yes,on:1})).status,400);
  assert.equal((await send(one,{...yes,peer:two})).status,400);
  assert(!(await get(one)).enabled);
  const frame=()=>page.frameLocator('iframe[src*="LifeFile.html"]').last();
  const open=async()=>{
    await page.evaluate(id=>{sessionStorage.setItem('warmth.life.char',id);WarmthOS.nav('LifeFile.html');},one);
    await frame().locator('[data-a=out-open]').waitFor({timeout:15000});
  };
  const f=frame(),sheet=f.locator('.lf-out'),out=a=>f.locator('[data-a="out-'+a+'"]');
  const close=async()=>{await f.locator('#lf-sheet-x').click();await f.locator('#lf-sheet').waitFor({state:'hidden'});assert.equal(await sheet.count(),0);};
  const change=async who=>{
    await f.locator('#lf-who').click();
    await f.locator('[data-a=pick][data-id="'+who+'"]').click();
    await f.locator('#lf-cover h2').filter({hasText:who===one?'晴子':'小禾'}).waitFor();
  };
  const shot=async name=>{
    await sheet.waitFor({timeout:7000});
    await f.locator('#lf-sheet.on').waitFor();
    await f.locator('#lf-sheet-b').evaluate(async el=>{
      await Promise.all(el.parentElement.getAnimations().map(a=>a.finished.catch(()=>{})));
      await document.fonts.ready;
    });
    assert(await f.locator('#lf-sheet-b').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'overflow at '+name);
    for(const box of await f.locator('.lf-out :is(button,summary):visible').all())
      assert(await box.evaluate(el=>el.offsetWidth>=44 && el.offsetHeight>=44),'touch size '+name);
    if(dir){
      await mkdir(dir,{recursive:true});
      await page.screenshot({path:join(dir,'out-'+name+'.png'),animations:'disabled',scale:'css'});
    }
  };
  await open();
  assert.equal(await sheet.count(),0);
  if(dir)await shotEntry(page,dir);
  await out('open').click();
  await out('history').waitFor({timeout:7000}).catch(async e=>{console.error('opening',await sheet.textContent());throw e;});
  assert(!/小禾|散文課/.test(await sheet.innerText()));
  await shot('prompt');
  await out('history').click();
  await out('source').first().waitFor({timeout:7000}).catch(async e=>{console.error('enabling',await sheet.textContent());throw e;});
  assert.equal(await out('source').count(),2);
  assert.equal(await f.locator('.lf-out-peer').count(),0);
  assert.equal((await send(one,yes)).status,409,'the original second confirmation expired');
  await shot('solo');
  await close();
  await change(two);
  await out('open').click();
  await out('history').click();
  await sheet.getByText(/期間第 2 次/).waitFor({timeout:7000});
  await close();
  await change(one);
  await out('open').click();
  await sheet.getByText(/期間第 2 次/).waitFor({timeout:7000});
  await shot('both');
  const apiView=await get(one);
  assert.deepEqual(apiView.items.map(x=>[x.title,x.peer.name,x.peer.meeting]),[['湖邊的散文課','小禾',2],['交換一本詩集','小禾',1]]);
  for(const q of [one,two,first,second,'PRIVATE_','帶來。','讀一段'])assert(!JSON.stringify(apiView).includes(q));
  assert.equal((await send(one,{token:apiView.token,index:9},'/source')).status,409);
  assert.equal((await send(two,{token:apiView.token,index:0},'/source')).status,409);
  await f.locator('.lf-out [data-filter=again]').click();
  assert.equal(await out('source').count(),1);
  assert.match(await sheet.textContent(),/散文課/);
  await shot('again');
  await f.locator('.lf-out [data-filter=all]').click();
  await f.locator('.lf-out-rights summary').click();
  await shot('permissions');
  await f.locator('.lf-out-rights summary').click();
  await out('source').last().click();
  await enterAngel(page,!reboot,{kind:'post',id:poem});
  const angel=page.frameLocator('.wos-win.top.ready[data-page="Angel"] iframe');
  await angel.getByText('把想分享的詩集帶來。',{exact:true}).last().waitFor({timeout:15000});
  assert.equal(await angel.locator('article[data-full][data-post="'+poem+'"]').count(),1);
  assert.equal(await sheet.count(),0);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('an:open')),null);
  if(dir)await page.screenshot({path:join(dir,'out-source.png'),animations:'disabled',scale:'css'});
  await page.evaluate(()=>WarmthOS.home());
  await page.waitForFunction(()=>!WarmthOS.depth && !document.querySelector('.wos-moving,.wos-slash'));
  assert.equal(await page.evaluate(()=>sim.calls),0);
  if(dialogue){
    // The application still runs without network. Inject an isolated, local
    // model only for a single explicit call, then destroy that browser state.
    const generated=await page.evaluate(async one=>{
      const path='characters/'+one;
      await api('proactive',{aiChats:true},'PUT');
      const links=await api(path+'/phone/links');
      await api(path+'/phone/links',{token:links.links[0].token,on:true},'PUT');
      const read=await api(path+'/life/social'),index=0;
      let calls=0;
      sim.model={name:'local-test',model:'offline',async stream(){
        ++calls;
        return JSON.stringify({A1:'新書的書籤是藍色的。',B1:'偏深還是淺？',A2:'像淺色的海水。',B2:'那跟封面很配。'});
      }};
      const preview=await api(path+'/life/social/preview',{token:read.token,index});
      const r=await api(path+'/life/social/generate',{token:preview.token,index});
      return {calls,state:r.state};
    },one);
    assert.deepEqual(generated,{calls:1,state:'saved'});
  }
  await page.evaluate(()=>__yuwenLocal.flush());
  if(reboot)await reboot();
  else await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady,null,{timeout:45000});
  await page.evaluate(now=>{
    window.sim={now,calls:0};
    YWVecMemApp.now=()=>new Date(sim.now);
    YWVecMemApp.llm.get=()=>({name:'forbidden',stream(){sim.calls++;throw Error('unexpected model');}});
    window.api=async (path,body)=>{
      const r=await fetch('/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
      if(!r.ok)throw Error(path+' '+r.status);
      return r.json();
    };
  },now);
  assert.equal((await send(one,{token:apiView.token,index:0},'/source')).status,409,'in-memory tokens never survive restart');
  assert.deepEqual(await visits(),records);
  await open();
  await out('open').click();
  await sheet.getByText(/期間第 2 次/).waitFor({timeout:6500});
  if(dialogue){
    await out('topic').first().click();
    await out('read').waitFor({timeout:6000});
    assert.equal(await out('generate').count(),0);
    await out('read').click();
    await sheet.getByText('新書的書籤是藍色的。',{exact:true}).waitFor();
    assert.equal(await f.locator('.lf-out-lines li').count(),4);
    await out('back').click();
    await out('source').first().waitFor();
  }
  const saved=await get(two);
  assert(saved.enabled && !saved.first);
  const before=await get(one);
  await page.evaluate(t=>{sim.now+=t;},6*60000);
  assert.equal((await send(one,{token:before.token,on:false,history:false})).status,409,'5 minute expiry');
  const old=await get(two);
  assert.equal((await send(two,{token:old.token,on:false,history:false})).status,200);
  await f.locator('.lf-out-peer').first().waitFor({state:'detached',timeout:5000});
  await out('source').first().waitFor({timeout:6000});
  assert(!/小禾/.test(await sheet.textContent()),'revocation must drop the name while still open');
  if(dialogue){
    assert.deepEqual(await page.evaluate(async ids=>Promise.all(ids.map(async id=>
      (await api('characters/'+id+'/phone/chatlog')).chats.length)),[one,two]),[0,0]);
    console.log('PASS cold read of one saved meeting without network, model or stale approval. Both phones honor revocation.');
  }
  const later=await get(two);
  assert(!later.enabled && !later.first);
  assert.equal((await send(two,{token:later.token,on:true,history:true})).status,409);
  assert.equal((await send(two,{token:later.token,on:true,history:false})).status,200);
  assert.deepEqual((await get(two)).items,[]);
  const token=(await get(one)).token;
  await page.evaluate(()=>api('an/cfg',{participate:false}));
  await out('angel').waitFor({timeout:6500});
  assert.equal((await send(one,{token,index:0},'/source')).status,409);
  assert.doesNotMatch(await sheet.innerText(),/散文課|詩集|小禾/);
  await shot('withdrawn');
  await f.locator('.lf-out-rights summary').click();
  await out('off').click();
  await f.locator('.lf-out-head span').filter({hasText:'已關閉'}).waitFor({timeout:5000});
  assert(!(await get(one)).enabled);
  assert.deepEqual(await visits(),records);
  assert.equal(await page.evaluate(()=>sim.calls),0);
  console.log('PASS',page.viewportSize()?.width,'live SQLite, 2 × 2 visits, filters, checked original post, cold restart, withdrawal and no new model calls');
}
async function shotEntry(page,dir){
  await mkdir(dir,{recursive:true});
  await page.screenshot({path:join(dir,'out-entry.png'),animations:'disabled',scale:'css'});
}
