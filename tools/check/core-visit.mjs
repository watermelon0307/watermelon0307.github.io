import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';

// Use the regular app center flow for a new profile. The event token must
// survive the detour. An offline upgrade can also start with an installed pack.
export async function enterAngel(page,required=false,target=null){
  await page.waitForFunction(()=>document.querySelector(
    '.wos-win.top.ready:is([data-page="Market"],[data-page="Angel"])') &&
    !document.querySelector('.wos-moving,.wos-slash'),null,{timeout:20000});
  const market=page.locator('.wos-win.top.ready[data-page="Market"]');
  if(!await market.count()) {
    assert.ok(!required,'A fresh profile must visit the app center');
    return;
  }
  const pack=market.frameLocator('iframe').locator('#mk-talkpack');
  const open=pack.locator('.mk-pack-a button').filter({hasText:'ANGEL.NET'});
  await open.waitFor();
  assert.ok(await open.isDisabled());
  const token=await page.evaluate(()=>sessionStorage.getItem('an:open'));
  const pending=JSON.parse(token);
  if(target){
    assert.ok(pending?.owner && Number.isFinite(pending.t),'valid handoff for the active user');
    assert.equal(pending[target.kind],target.id,'the selected item must survive acquisition');
  }else assert.ok(pending?.visit);
  await pack.locator('[data-bi="get"]').click();
  await pack.locator('[data-bi="del"]').waitFor();
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('an:open')),token);
  await open.click();
  await page.waitForFunction(()=>!!document.querySelector('.wos-win.top.ready[data-page="Angel"]') &&
    !document.querySelector('.wos-moving,.wos-slash'),null,{timeout:20000});
}

// Two same-title posts are intentional. A search or the most recent item is
// not evidence of which published invitation the receipt originally tracked.
export async function verifyVisitLinks(page){
  const dir=process.env.VISIT_SHOTS;
  if(dir)await mkdir(dir,{recursive:true});
  const setup=await page.evaluate(async()=>{
    const db=YWVecMemApp.db,id='receipt_reader';
    const log=await api('core/events');
    if(!log.policy.allowed.social)await api('core/permissions',{source:'social',on:true,revision:log.policy.revision},'PUT');
    angelAdd(id,{likes:['閱讀']});
    db.run('UPDATE characters SET name=? WHERE id=?','晴子',id);
    await api('characters/'+id+'/state');
    await api('an/tick',{syncOnly:true,sync:true});
    await api('an/cfg',{participate:true,world:false,freq:'high',ai:false,quiet:{on:false}});
    const club=await api('an/community',{name:'紙頁讀書會',topic:'閱讀',members:[id]});
    const post=(text,t)=>api('an/post',{community:club.id,event:true,vis:'public',title:'交換一本詩集',
      text,startsAt:sim.now+t,durationMin:60});
    const first=await post('在書籤背面寫下一句你喜歡的詩。',18e5);
    const second=await post('第二場讀詩會，從窗邊的風聲開始。',72e5);
    sim.now+=108e5;
    if(window.visitLab)visitLab.ywSoulStep(YWVecMemApp,id,sim.now);
    return {id,first:first.id,second:second.id};
  });
  await page.waitForFunction(id=>YWVecMemApp.db.get("SELECT COUNT(*) n FROM an_visits WHERE account=?",id).n===2,setup.id,{timeout:45000});
  const receipts=await page.evaluate(async id=>{
    const {items}=await api('core/events?source=social');
    return items.filter(row=>row.actor===id && row.topic==='club.visit');
  },setup.id);
  assert.equal(receipts.length,2);
  assert.doesNotMatch(JSON.stringify(receipts),/PRIVATE_|交換一本|書籤|風聲|post|ref|ap_/);
  const [second,first]=receipts;
  assert(first.visitedAt<second.visitedAt && first.createdAt===second.createdAt);
  const ready=async name=>page.waitForFunction(name=>document.querySelector('.wos-win.top.ready[data-page="'+name+'"]') &&
    !document.querySelector('.wos-moving,.wos-slash'),name,{timeout:20000});
  const nav=async name=>{
    await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
    await page.evaluate(name=>WarmthOS.nav(name+'.html'),name);
    await ready(name);
  };
  const shot=async label=>{if(dir)await page.screenshot({path:join(dir,label+'.png'),animations:'disabled',scale:'css'});};
  const frame=name=>page.frameLocator('.wos-win.top.ready[data-page="'+name+'"] iframe').last();
  const hub=frame('Universe'), angel=frame('Angel');
  const card=row=>hub.locator('article[data-id="'+row.id+'"]');
  const open=row=>card(row).locator('[data-cmd=open]');
  const original=(id)=>angel.locator(':is(#ansheet,#anaside) .an-post[data-post="'+id+'"]').first();
  await nav('Universe');
  await open(first).waitFor({timeout:15000});
  await shot('consent');
  await hub.locator('#sources').selectOption('social');
  await card(first).waitFor();
  assert.match(await open(first).innerText(),/查看活動原文/);
  assert.doesNotMatch(await hub.locator('main').innerText(),/PRIVATE_|交換一本|書籤|風聲/);
  for(const row of [first,second]){
    assert.equal(await card(row).locator('time').nth(1).getAttribute('datetime'),new Date(row.visitedAt).toISOString());
    assert.match(await card(row).locator('time').nth(1).innerText(),/出席時間/);
  }
  await open(first).scrollIntoViewIfNeeded();
  assert(await hub.locator('main').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await shot('inbox');
  await page.evaluate(()=>sessionStorage.setItem('an:compose','draft-must-stay'));
  await open(first).click();
  await hub.getByText(/有待開啟的內容/).waitFor({timeout:6000});
  assert.equal(await page.evaluate(()=>{
    const val=sessionStorage.getItem('an:compose');
    sessionStorage.removeItem('an:compose');
    return val;
  }),'draft-must-stay');
  await open(first).click();
  await enterAngel(page);
  await ready('Angel');
  await original(setup.first).waitFor({timeout:9500}).catch(async err=>{
    console.error('open source',await angel.locator('#ansheet,#anaside').allTextContents());throw err;
  });
  assert.match(await original(setup.first).innerText(),/書籤/);
  assert.equal(await original(setup.second).count(),0);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('an:open')),null);
  await shot('first');
  await nav('Universe');
  await open(second).click();
  await ready('Angel');
  await original(setup.second).waitFor({timeout:9500});
  assert.match(await original(setup.second).innerText(),/風聲/);
  assert.equal(await original(setup.first).count(),0);
  await shot('second');
  // Deliver the earlier visit after it has fallen off the first page.
  // The other 40 rows come from actual, separately authorized calendar saves.
  const hidden=await page.evaluate(async first=>{
    const {policy}=await api('core/events');
    if(!policy.allowed.agenda)await api('core/permissions',{source:'agenda',on:true,revision:policy.revision},'PUT');
    for(let i=0;i<40;++i){
      sim.now+=1;
      const tasks=['整理讀書會筆記','修訂畫展手冊','練習素描','去圖書館還書'];
      await api('todos',{title:tasks[i%4],due:new Date(sim.now+36e5*(20+i*22)).toISOString(),eventKey:i.toString(16).padStart(32,'0')});
    }
    const {items}=await api('core/events');
    const current=(await api('core/events?source=social')).items.find(r=>r.id===first.id);
    await api('core/events/'+current.id,{revision:current.revision,command:current.status==='done'?'replay':'deliver'});
    return [items.length,items.some(r=>r.id===first.id)];
  },first);
  assert.deepEqual(hidden,[30,false]);
  await page.waitForFunction(id=>!!YWVecMemApp.db.get("SELECT 1 FROM core_activity WHERE event_id=?",id),first.id);
  const outside=await page.evaluate(()=>api('core/activity'));
  assert.deepEqual(Object.keys(outside),['recent']);
  assert.deepEqual(Object.keys(outside.recent).sort(),['at','topic']);
  assert.equal(outside.recent.topic,'club.visit');
  const ws=frame('Workspace'),recent=ws.locator('#ws-receipt');
  await nav('Workspace');
  await recent.waitFor();
  assert.doesNotMatch(await recent.innerText(),/晴子|PRIVATE_|交換一本|書籤|風聲|修訂畫展/);
  await shot('workspace');
  const openRecent=async()=>{
    await recent.click();
    await ready('Universe');
    const chosen=card(first);
    await chosen.locator('.picked').waitFor({timeout:9000});
    assert.equal(await chosen.getAttribute('data-picked'),'true');
    assert.equal(await hub.locator('article[data-picked]').count(),1);
    assert.equal(await hub.locator('article').first().getAttribute('data-id'),String(first.id));
    assert(await chosen.evaluate(el=>{
      const r=el.getBoundingClientRect(),m=el.closest('main'),c=m.getBoundingClientRect();
      return r.top<c.bottom && r.bottom>c.top && m.scrollWidth<=m.clientWidth+1;
    }));
    assert.equal(await page.evaluate(()=>top[Symbol.for('warmth.core.receipt.v1')]),undefined);
    assert.equal(await page.evaluate(()=>[...Object.values(localStorage),...Object.values(sessionStorage)]
      .some(v=>/receipt_[0-9a-f]{40}/.test(String(v)))),false);
    return chosen;
  };
  const chosen=await openRecent();
  await shot('picked');
  await chosen.locator('[data-cmd=latest]').click();
  await hub.locator('article[data-picked]').waitFor({state:'detached'});
  await hub.locator('article').nth(29).waitFor();
  assert.equal(await card(first).count(),0);
  await nav('Workspace');
  await openRecent();
  await open(first).click();
  await ready('Angel');
  await original(setup.first).waitFor({timeout:6500}).catch(async err=>{
    console.error('workspace return',await angel.locator('body').evaluate(()=>({
      classes:document.documentElement.className,panels:[AN.sheetEl,AN.aside].map(el=>el.innerText?.slice(0,110)),
      storage:!!sessionStorage.getItem('an:open'),profile:AN.W.isCurrentProfile?.(),
      shell:[...top.document.querySelectorAll('.wos-win')].map(w=>w.dataset.page+':'+w.className)
    })));
    throw err;
  });
  await nav('Universe');
  await hub.locator('#sources').selectOption('social');
  await card(first).waitFor();
  page.once('dialog',d=>d.accept());
  await hub.locator('#permissions [data-cmd=social][aria-checked=true]').click();
  await hub.locator('#permissions [data-cmd=social][aria-checked=false]').waitFor();
  await hub.locator('#notice').getByText(/還沒有可顯示的紀錄/).waitFor();
  await hub.locator('main').evaluate(el=>el.scrollTop=0);
  assert.equal(await hub.locator('article').count(),0);
  await shot('withdraw');
  const result=await page.evaluate(async({id})=>{
    const {db}=YWVecMemApp;
    const view=await api('characters/'+id+'/life/social');
    const stats={count:db.get('SELECT COUNT(*) n FROM an_visits WHERE account=?',id).n,
      enabled:view.enabled,peer:db.get('SELECT COUNT(*) n FROM ai_chats WHERE a=? OR b=?',id,id).n,
      terms:db.get("SELECT COUNT(*) n FROM an_visits WHERE account='me' AND event IN (SELECT event FROM an_visits WHERE account=?)",id).n,
      pending:sessionStorage.getItem('an:open'),calls:sim.calls};
    WarmthOS.home();
    return stats;
  },setup);
  assert.deepEqual(result,{count:2,enabled:false,peer:0,terms:0,pending:null,calls:0});
  await page.waitForFunction(()=>!WarmthOS.depth && !document.querySelector('.wos-moving,.wos-slash'));
  console.log('PASS',page.viewportSize()?.width,'same-title invitations, draft kept, no implied attendance or phone grants. Workspace → original across 40 newer calendar changes and back.');
}
