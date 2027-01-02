// Local profile and the real call-me route. Decline in the Island.
// No speech provider, microphone, connection to another person or payments.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,context,page,base,srv}=await localBrowser({width:320,height:568});
try {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ui.tone':'night',
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
    }))localStorage.setItem(key,value);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
  const home=page.frames().find(f=>f.url().includes('/Home.dc.html'));
  const wait=fn=>home.waitForFunction(fn,null,{timeout:15000,polling:60});
  await page.evaluate(()=>{
    const app=YWVecMemApp,db=app.db,at=app.now().getTime();
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    for(const [id,name] of [['invite_a','名字 <em>甲</em>'],['invite_b','另一位']]){
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
        id,name,JSON.stringify({proactiveOff:true}),at,at);
    }
    window.inviteCount=0;
    app.llm.get=()=>({name:'invite-test',stream(){window.inviteCount++;throw Error('Unexpected model call');}});
    window.inviteRows=()=>db.all("SELECT data FROM collection WHERE kind='call' ORDER BY created_at")
      .map(r=>JSON.parse(r.data)).filter(r=>r.characterId.startsWith('invite_'));
  });
  await wait(()=>!!WOS.instance()?.wosPhone);
  await home.evaluate(()=>{
    const api=WOS.api;
    window.invites=[];
    WOS.api=function(path,opts){
      if(path.endsWith('/call-me'))invites.push(path);
      return api.apply(this,arguments);
    };
    WOS.instance().setState({phone:true,tab:'recent'});
  });
  await wait(()=>WOS.instance().wosPhone.canDial() && WOS.instance().wosPhone.rows.size>=2);
  const request=home.locator('button').filter({hasText:'等他來電'}).first();
  const contact=home.locator('button').filter({hasText:'請他打來'}).first();
  const prompt=home.locator('dialog[data-phone-invite]');
  const accept=prompt.locator('[data-confirm]');
  const tap=loc=>loc.evaluate(el=>el.click());
  const open=async id=>{
    await home.evaluate(id=>{
      const i=WOS.instance();
      const [k]=[...i.wosPhone.rows].find(([,r])=>r.id===id);
      i.setState({contact:k});
    },id);
    await contact.waitFor({timeout:12000});
    await tap(contact);
  };
  await tap(request);
  await tap(request);
  await page.waitForTimeout(240);
  assert.equal(await prompt.count(),1,'The toolbar must offer a named, cancellable invitation');
  assert.match(await prompt.textContent(),/接聽/);
  assert.match(await prompt.textContent(),/邀請角色來電/);
  const size=await prompt.evaluate(el=>{
    const inside=control=>{
      const box=control.getBoundingClientRect(), style=getComputedStyle(control);
      return box.width>=44 && box.height>=44 && box.left>=0 && box.right<=innerWidth
        && box.top>=0 && box.bottom<=innerHeight && style.color!==style.backgroundColor
        && document.elementFromPoint(box.left+box.width/2,box.top+box.height/2)===control;
    };
    return [document.documentElement.classList.contains('wk-night'),el.scrollWidth<=el.clientWidth,
      ...[...el.querySelectorAll('button')].map(inside)];
  });
  assert.deepEqual(size,[true,true,true,true],'Night mode on a 320px screen');
  await prompt.locator('[data-dismiss]').click({timeout:4000});
  await prompt.waitFor({state:'detached'});
  assert.deepEqual(await home.evaluate(()=>invites),[]);
  await open('invite_a');
  await prompt.waitFor();
  assert.match(await prompt.textContent(),/名字 <em>甲<\/em>/);
  assert.equal(await prompt.locator('em').count(),0);
  await accept.evaluate(el=>{el.click();el.click();});
  await wait(()=>top.inviteRows()[0]?.status==='ringing');
  assert.deepEqual(await home.evaluate(()=>invites),['/api/characters/invite_a/call-me']);
  assert.equal(await home.evaluate(()=>WOS.instance().state.call),null);
  assert.deepEqual(await page.evaluate(()=>inviteRows().map(c=>[c.characterId,c.kind,c.transcript.length])),[['invite_a','proactive',0]]);
  const caller=page.locator('#wos-island .isl-v:not(.out) [data-a="decline"]');
  await caller.waitFor({timeout:15000});
  const duplicate=await page.evaluate(async()=>{
    const r=await fetch('/api/characters/invite_b/call-me',{method:'POST',body:JSON.stringify({fromHome:true})});
    return r.status;
  });
  assert.equal(duplicate,409);
  await tap(caller);
  await wait(()=>top.inviteRows()[0].status==='declined');
  // A permission change after opening the sheet takes precedence.
  await open('invite_b');
  await page.evaluate(()=>YWVecMemApp.db.run('UPDATE characters SET data=? WHERE id=?',
    JSON.stringify({proactiveOff:true,rel:{restrict:{voice:false}}}),'invite_b'));
  await tap(accept);
  await wait(()=>!!document.querySelector('dialog[data-phone-invite] [role="alert"]')?.textContent);
  assert.equal(await page.evaluate(()=>inviteRows().length),1);
  await tap(prompt.locator('[data-dismiss]'));
  await open('invite_a');
  const stale=await accept.elementHandle();
  await home.evaluate(()=>window.dispatchEvent(new Event('wos:cover')));
  await prompt.waitFor({state:'detached'});
  await stale.evaluate(el=>el.click());
  await stale.dispose();
  await home.evaluate(()=>window.dispatchEvent(new Event('wos:uncover')));
  await wait(()=>WOS.instance().wosPhone.canDial());
  await open('invite_a');
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'moved'}})));
  await prompt.waitFor({state:'detached'});
  assert.equal(await home.evaluate(()=>invites.length),2);
  assert.equal(await page.evaluate(()=>inviteCount),0);
  assert.deepEqual(errors,[]);
  console.log('✓ Desktop callback confirmation, one invitation, real decline, permission revocation, cover and owner change');
} finally {await context.close();await browser.close();srv.close();}
