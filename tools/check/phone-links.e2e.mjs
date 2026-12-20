// A real, shared, opt-in club event drives a two-way phone permission.
// All data is fictional and local to the test context.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {withAngel} from './angel-fixture.mjs';
const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const start='e.scheduler.start(5e3)';
assert.equal(source.split(start).length,2);
const body=source.replace(start,'(window.lifeStep=ywSoulStep)');
const width=Number(process.env.PHONE_WIDTH)||390;
const size=width>800?{width,height:930}:{width,height:width<370?690:844};
await withAngel(async page=>{
  page.setDefaultTimeout(14000);
  const snapshot=await page.evaluate(async()=>{
    const app=YWVecMemApp,{db}=app,t=sim.now;
    db.setSetting('social:roster',{off:[],npc:[]});
    for(const id of ['tracer','painter']){
      angelAdd(id,{privacyLock:{phone:false},likes:['閱讀']});
      db.run("UPDATE characters SET name=? WHERE id=?",id==='tracer'?'晴':'森川',id);
      const date=db.get("SELECT date FROM daily WHERE ref=? AND kind='schedule'",id).date;
      db.run("INSERT INTO daily(date,kind,ref,data) VALUES(?,'phone',?,?)",date,id,
        JSON.stringify({date,memos:[],searches:[],playlist:[],src:'ai'}));
      db.run("INSERT INTO daily(date,kind,ref,data) VALUES(?,'phone_extra',?,?)",date,id,
        JSON.stringify({date,npc:[],ledger:[],photos:[],src:{npc:'ai',ledger:'ai',photos:'ai'}}));
      await api('characters/'+id+'/state');
    }
    window.book=(who='tracer')=>api('characters/'+who+'/phone/links');
    window.chat=(who='tracer')=>api('characters/'+who+'/phone/chatlog');
    window.readExtras=(who='tracer')=>api('characters/'+who+'/phone/extras');
    await api('an/tick',{syncOnly:true,sync:true});
    await api('an/cfg',{ai:false,freq:'normal',participate:true});
    const club=await api('an/community',{name:'讀書會',topic:'閱讀',members:['tracer','painter']});
    const event=(await api('an/post',{event:true,community:club.id,vis:'public',title:'PRIVATE_EVENT',text:'PRIVATE_DETAILS',
      startsAt:t+18e5,durationMin:60})).event;
    const planned=await book();
    sim.now+=36e5;
    for(const id of ['tracer','painter'])lifeStep(app,id,sim.now);
    const visits=db.all("SELECT account,peer,arrived_at,until_at FROM an_visits");
    await api('proactive',{aiChats:true},'PUT');
    window.pairRequests=[];
    sim.model={name:'fixture',model:'local',async stream(q){
      pairRequests.push(q);
      return JSON.stringify({A1:'新書的封面畫著小火車。',B1:'會經過那座燈塔嗎？',A2:'會，最後一站就是燈塔。',B2:'我想畫那個車站。'});
    }};
    const locked=(await readExtras()).chats;
    return {planned,visits,locked,before:await book(),reverse:await book('painter'),calls:pairRequests.length};
  });
  assert.equal(snapshot.planned.links.length,0);
  assert.equal(snapshot.visits.length,2);
  assert.equal(snapshot.before?.links.length,1,JSON.stringify(snapshot));
  assert.equal(snapshot.before.links[0].source,'meeting');
  assert.equal(snapshot.before.links[0].enabled,false);
  assert.equal(snapshot.reverse.links[0].enabled,false);
  assert.equal(snapshot.locked.length,0);
  assert.equal(snapshot.calls,0);
  assert.doesNotMatch(JSON.stringify(snapshot.before),/PRIVATE_|painter|tracer|event_/);
  console.log('PASS planned attendance is insufficient. A verified shared visit alone creates no chat.');
  await page.evaluate(()=>{
    sessionStorage.setItem('warmth.taphone.char','tracer');
    WarmthOS.nav('TaPhone.html?c=tracer',{});
  });
  const tp=page.frameLocator('iframe[src*="TaPhone.html"]').last();
  const click=selector=>tp.locator(selector).first().click();
  const wait=(word,on=true)=>tp.getByText(word,{exact:true}).first().waitFor({state:on?'visible':'hidden'});
  const shots=async label=>{
    const overflow=await tp.locator('#tpbody').evaluate(el=>el.scrollWidth-el.clientWidth);
    assert.ok(overflow<=1,'overflow '+overflow);
    if(process.env.PHONE_SHOTS)await page.screenshot({path:join(process.env.PHONE_SHOTS,label+'.png'),scale:'css',animations:'disabled'});
  };
  await click('.tp-row[data-a="directory"]');
  await click('[data-t="links"]');
  await wait('未允許');
  await click('[data-a="link-confirm"]');
  await shots('accept');
  await click('[data-a="link-cancel"]');
  assert.equal((await page.evaluate(()=>book())).links[0].enabled,false);
  await click('[data-a="link-confirm"]');
  await click('[data-a="link-save"]');
  await wait('已允許');
  assert.equal(await page.evaluate(()=>pairRequests.length),0);
  const allowed=await page.evaluate(async()=>{
    const reverse=await book('painter');
    const [gen,also]=await Promise.all([readExtras(),readExtras('painter')]);
    return {reverse,gen:gen.chats,other:also.chats,now:await book(),calls:pairRequests.length,
      request:JSON.stringify(pairRequests[0]?.messages)};
  });
  assert.equal(allowed.reverse.links[0].enabled,true);
  assert.equal(allowed.calls,1);
  assert.doesNotMatch(allowed.request,/PRIVATE_|tracer|painter|phone-link/);
  assert.match(allowed.request,/只在公開活動相遇/);
  assert.equal(allowed.gen[0]?.id,allowed.other[0]?.id);
  assert.equal(allowed.now.links[0].count,1);
  await tp.getByText(/共 1 段/).first().waitFor();
  await shots('history');
  await click('[data-a="home"]');
  await click('[data-a="app"][data-id="chatlog"]');
  await click('[data-a="sub"]');
  const line=tp.locator('.tp-thread li').filter({hasText:'新書的封面畫著小火車。'}).first();
  await line.waitFor();
  assert.equal(await tp.locator('.tp-thread li.me').count(),2);
  assert.equal(await tp.locator('.tp-thread li.them').count(),2);
  await shots('thread');
  await page.evaluate(()=>api('an/block',{target:'painter',kind:'mute'}));
  await line.waitFor({state:'hidden'});
  assert.equal((await page.evaluate(()=>chat())).chats.length,0);
  await page.evaluate(()=>api('an/block',{target:'painter',kind:'none'}));
  await tp.locator('[data-a="sub"]').first().waitFor();
  await tp.locator('#tpview').evaluate(()=>{
    const orig=WOS.api;
    WOS.api=async(path,...args)=>{
      const r=await orig(path,...args);
      if(path.endsWith('/phone/chatlog') && r.chats?.length && !window.holding){
        window.holding=true;
        await new Promise(ok=>{window.releaseChat=ok;});
      }
      return r;
    };
  });
  await click('[data-a="home"]');
  await click('[data-a="app"][data-id="chatlog"]');
  await tp.locator('#tpview').evaluate(async()=>{
    for(let n=0;n<60&&!window.releaseChat;n++)await new Promise(ok=>requestAnimationFrame(ok));
    if(!window.releaseChat)throw Error('missing held response');
  });
  await page.evaluate(()=>api('an/cfg',{participate:false}));
  await tp.getByText('目前沒有可查看的對話。').first().waitFor();
  await tp.locator('#tpview').evaluate(()=>window.releaseChat());
  const after=await page.evaluate(async token=>{
    const response=await fetch('/api/characters/tracer/phone/links',{method:'PUT',
      body:JSON.stringify({token,on:false}),headers:{'Content-Type':'application/json'}});
    sim.now+=60000;
    await api('an/cfg',{participate:true});
    return {response:response.status,entries:(await book()).links,others:(await chat('painter')).chats,
      count:YWVecMemApp.db.get('SELECT count(*) n FROM ai_chats').n,calls:pairRequests.length};
  },allowed.now.links[0].token);
  assert.deepEqual(after,{response:409,entries:[],others:[],count:1,calls:1});
  assert.doesNotMatch(await tp.locator('#tpview').textContent(),/封面畫著小火車|畫那個車站|森川|PRIVATE_/);
  console.log('PASS',width,'two-sided approval, cancel, linked history, one generation, revocation, stale token and late response.');
},size,page=>page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',body})));
