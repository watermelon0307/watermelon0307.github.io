// Three independent browser profiles share only a loopback cloud fixture.
// Exercise the actual Account iframe and controller, including their ownership boundary.
import assert from 'node:assert/strict';
import { localBrowser } from '../check/browser-fixture.mjs';
import Tycoon from '../../os/tycoon-engine.js';
import { cloud, mockCloud } from './local-cloud.mjs';
import EN from '../../os/eternal-engine.js';
const {browser,base,srv}=await localBrowser({width:390,height:844},['--disable-3d-apis']);
const db=cloud(),errors=[],owner='00000000-0000-4000-8000-000000000916';
const choice=(p,name)=>p.locator('#ywcl [data-a="'+name+'"]').last();
const games={
  CardClub:'warmth.cardclub.live',CatPanic:'warmth.catpanic.live',
  Werewolf:'warmth.werewolf.live',EternalNight:'warmth.eternal.live',
  Hop:'warmth.hop.v1',DrawParty:'warmth.drawparty.studio'
};
const records=page=>page.evaluate(keys=>Object.fromEntries(
  Object.entries(keys).map(([game,key])=>[game,JSON.parse(localStorage.getItem(key))])
),games);
async function openDevice(name,width,height) {
  const ctx=await browser.newContext({serviceWorkers:'block',locale:'zh-TW',viewport:{width,height},hasTouch:true,isMobile:true});
  const network={app:true};
  const pause=await mockCloud(ctx,base,db,network);
  await ctx.route(base+'/sync-test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="margin:0"></body>'}));
  await ctx.route(base+'/api/home/summary**',r=>r.fulfill({json:{chars:1,convs:1,last:1,fresh:false}}));
  const p=await ctx.newPage();
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(8000);
  await p.goto(base+'/sync-test');
  await p.evaluate(({owner,name,games})=>{
    window.YOWEN_AUTH_CONFIG={supabaseUrl:location.origin};
    localStorage.setItem('yowen_session',JSON.stringify({id:owner}));
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({user:{id:owner},refresh_token:'fixture'}));
    localStorage.setItem('warmth.cloud.dev',JSON.stringify({name,id:'dev-'+name}));
    localStorage.setItem('warmth.local.test',name);
    localStorage.setItem('yw.device.v1',name);
    localStorage.setItem('warmth.profile',JSON.stringify({from:name}));
    if(name!=='iPhone') for(const k of Object.values(games))localStorage.setItem(k,JSON.stringify({from:name}));
    if(name==='iPhone'){
      localStorage.setItem('warmth.werewolf.settings',JSON.stringify({sfx:false,d3:false,anim:'skip'}));
      localStorage.setItem('warmth.eternal.settings',JSON.stringify({sfx:false,anim:'off',pace:3,voice:false,amb:false,ai:'quick'}));
      localStorage.setItem('warmth.local.hop.hand','left');
      localStorage.setItem('warmth.local.hop.display','flat');
      localStorage.setItem('warmth.local.forumGuest.v1','test-private-device-only');
    }
    const user={id:owner,email:'test@example.invalid',nick:'冬日旅人'};
    window.YowenID={provider:()=>({user:async()=>user,updateProfile:({nick})=>new Promise(resolve=>{
      window.finishName=()=>resolve({...user,nick});
    })}),
      mode:'supabase',status:()=>({signedIn:true}),accessToken:async()=>'.'+btoa(JSON.stringify({sub:owner}))+'.'};
    window.__yuwenLocal={files:new Map([['sqlite:main',new TextEncoder().encode(name)]]),flush:async()=>{},
      put:async(k,v)=>__yuwenLocal.files.set(k,v),restoreFiles:async files=>{
        __yuwenLocal.files=new Map(files);
        sessionStorage.setItem('restored',new TextDecoder().decode(__yuwenLocal.files.get('sqlite:main')));
      }};
  },{owner,name,games});
  await p.addScriptTag({url:base+'/yw-idn.js'});
  await p.addScriptTag({url:base+'/yw-cloud-save.js'});
  await p.evaluate(()=>{
    const f=document.createElement('iframe'); f.src='/os/Account.dc.html';
    f.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0';
    const win=document.createElement('div');
    win.className='wos-win top ready'; win.dataset.page='Account';
    win.append(f); document.body.append(win);
  });
  const account=p.frameLocator('iframe').first();
  const button=a=>account.locator('[data-a="'+a+'"]');
  await button('send').waitFor();
  await p.evaluate(()=>YWCloud.syncNow());
  const state=()=>p.evaluate(()=>YWCloud.status());
  return {ctx,p,account,button,state,network,pause};
}

// Persist real selections, cards and a drawing with the same handlers as
// leaving an app. Seed the party round and jumping scores for repeatability.
async function saveGames(a){
  const p=await a.ctx.newPage();
  p.setDefaultTimeout(16000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.emulateMedia({reducedMotion:'reduce'});
  const click=s=>p.locator(s).first().tap(), wait=s=>p.waitForSelector(s);
  const go=name=>p.goto(base+'/os/'+name+'.html');
  const save=key=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const cover=()=>p.evaluate(()=>window.dispatchEvent(new Event('wos:cover')));
  for(const game of ['CardClub','CatPanic']){
    const key=games[game];
    await go(game);
    await click('[data-a=quick]');
    await wait('.hc');
    await cover();
    const hand=await save(key);
    assert(hand.s.players[0].hand.length>0,game+' real hand');
    console.log(game,'stored real hand',hand.s.players[0].hand.length);
  }
  await go('Werewolf');
  await p.waitForFunction(()=>window.WWApp);
  await p.evaluate(()=>{
    WWApp.pace(.05); WWApp.testRole('seer'); WWApp.go('create');
    Object.assign(WWApp.state().create,{boardId:'b12',mode:'play',seat:1,anim:'skip',secs:60});
  });
  await click('[data-a=start]');
  await p.waitForFunction(()=>WWApp.state().run?.opGo||WWApp.state().run?.input,undefined,{timeout:20000});
  await p.evaluate(()=>WWApp.state().run?.opGo?.());
  await wait('#wwconfirm');
  assert.ok(await p.isDisabled('#wwconfirm'));
  await click('[data-a=roster]');
  const targets=p.locator('[data-a=pickid]');
  assert.equal(await targets.count(),11);
  await targets.last().tap();
  await cover();
  assert((await save(games.Werewolf)).ui.turn.picked);
  console.log('Werewolf: saved target');

  const human=1,room={mode:'classic',n:7,speak:60,extra:true,fast:true,anon:false};
  const s=EN.create({n:room.n,mode:room.mode,rules:{fast:true,extra:true,anon:false},seed:499});
  for(let n=0;s.phase!=='pick'&&n<12;n++)assert.ok(EN.apply(s,-1,{t:'timeout'}).ok);
  assert.equal(s.phase,'pick');
  const seats=['星辰','湖光','銀霜','暮雨','羽夜','微光','寒星'].map((name,i)=>({
    id:i===human?'me':String(i),name:i===human?'你':name,kind:i===human?'me':'guest',lv:3,persona:'steady',avatar:''
  }));
  await p.evaluate(([key,live])=>localStorage.setItem(key,JSON.stringify(live)),[games.EternalNight,{room,s,seats,human}]);
  await go('EternalNight');
  await click('[data-a=resume]');
  await wait('.en-act[data-m="pick"]');
  await click('.en-seat[data-i="1"]');
  await click('.en-seat[data-i="3"]');
  await cover();
  assert.deepEqual((await save(games.EternalNight)).turn.sel,[1,3]);
  console.log('EternalNight: selected team');

  await go('Hop');
  await p.waitForFunction(()=>window.__hop?.S?.flat);
  await p.evaluate(()=>{__hop.ST.set.name='藍空';__hop.ST.lv[2]={score:41,stars:2};__hop.ST.stats.jumps=83;__hop.save();});
  assert.equal((await save(games.Hop)).stats.jumps,83);
  console.log('Hop: fixture progress');

  await go('DrawParty');
  await click('[data-s=studio]');
  await wait('.dpc-cv');
  const box=await p.locator('.dpc-cv').boundingBox();
  await p.mouse.move(box.x+box.width*.2,box.y+box.height*.4);
  await p.mouse.down();
  await p.mouse.move(box.x+box.width*.8,box.y+box.height*.7,{steps:18});
  await p.mouse.up();
  await p.waitForFunction(k=>localStorage.getItem(k),games.DrawParty);
  const draw=await save(games.DrawParty);
  assert.ok(draw.draw);
  console.log('DrawParty: actual studio stroke');
  await p.close();
  const expected=await records(a.p);
  for(const [game,item] of Object.entries(expected))assert.ok(item,game+' save');
  return expected;
}

async function resumeGames(b,expected){
  for(const game of Object.keys(games)){
    const g=await b.ctx.newPage();
    g.on('pageerror',e=>errors.push(e.message));
    g.setDefaultTimeout(17000);
    await g.emulateMedia({reducedMotion:'reduce'});
    await g.goto(base+'/os/'+game+'.html'+(game==='DrawParty'?'#studio':''));
    if(!['Hop','DrawParty'].includes(game))await g.locator('[data-a=resume]').first().tap();
    if(game==='CardClub'||game==='CatPanic'){
      await g.waitForSelector('.hc');
      assert.deepEqual(await g.evaluate(x=>window[x].state().run.s.players[0].hand,game),expected[game].s.players[0].hand);
    }else if(game==='Werewolf'){
      await g.waitForSelector('#wwconfirm');
      assert.match(await g.innerText('#wwconfirm'),/12 號/);
    }else if(game==='EternalNight'){
      await g.waitForSelector('[data-a=unpick]');
      assert.deepEqual(await g.evaluate(()=>EternalNight.state().run.sel),[1,3]);
    }else if(game==='Hop'){
      await g.waitForFunction(()=>!!window.__hop?.ST);
      assert.deepEqual(await g.evaluate(()=>[__hop.ST.set.name,__hop.ST.stats.jumps,__hop.ST.lv[2].score]),['藍空',83,41]);
    }else{
      await g.waitForSelector('.dpc-cv');
      const changed=await g.locator('.dpc-cv').evaluate(c=>{
        const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        let result=0;
        for(let i=0;i<data.length;i+=4)if(data[i+3]&&data[i]<164)result++;
        return result;
      });
      assert(changed>10,'visible brush stroke');
    }
    console.log(game,'verified on the new device');
    await g.close();
  }
}

try {
  const a=await openDevice('iPhone',390,844),b=await openDevice('平板',820,1024);
  await a.p.evaluate(()=>document.dispatchEvent(new Event('yowen:authenticated')));
  const expected=await saveGames(a);
  // A first sign-in invitation can arrive over a sheet, or already be
  // showing when the user leaves Home. Neither should block another app.
  await a.button('nick').tap();
  const name=a.account.locator('#nkin');
  await name.fill('海岸旅人');
  const offer=a.p.locator('#ywclt.in [data-a="t-on"]');
  await offer.waitFor({state:'attached',timeout:14000});
  assert.equal(await offer.isVisible(),false,'backup invitation covered the editor');
  assert.equal(await name.evaluate(el=>el.ownerDocument.defaultView.WOS.hasBack()),true,'extra shell back button');
  await a.account.locator('#nkgo').tap({trial:true});
  assert.equal(await name.inputValue(),'海岸旅人');
  await a.account.locator('#acsheet [data-x]').tap();
  const page=id=>a.p.locator('.wos-win.top').evaluate((el,id)=>el.dataset.page=id,id);
  await page('Home');
  await offer.waitFor();
  await page('Tycoon');
  assert.equal(await offer.isVisible(),false);
  await page('Account');
  assert.equal(await offer.isVisible(),false);
  // A real mid-game save must resume on a second device, without copying its GPU preference or thumbnails.
  const S=Tycoon.create({world:'ocean',seed:1,players:[{kind:'human',name:'夏日'},{kind:'ai',name:'墨水'}]});
  assert.ok(Tycoon.act(S,'roll').ok);
  const lot=S.pending.i;
  assert.ok(Tycoon.act(S,'buy').ok);
  await a.p.evaluate(S=>{
    localStorage.setItem('tycoon-v3',JSON.stringify({S,t:Date.now()}));
    localStorage.setItem('tycoon-slot-1',JSON.stringify({S,t:Date.now()}));
    localStorage.setItem('tycoon-thumb-v1-rose','old cached preview');
    localStorage.setItem('warmth.local.tycoon.renderer','"3d"');
  },S);
  await b.button('receive').click();
  await b.account.locator('#actoast').filter({hasText:'尚無雲端存檔'}).waitFor();
  // Reopen the editor while the first save is in flight. A delayed
  // success must not close the new sheet or replace a newer draft.
  await b.button('nick').tap();
  const input=b.account.locator('#nkin'),save=b.account.locator('#nkgo');
  assert.equal(await b.account.locator('#actoast.on').count(),0);
  await input.fill('雲朵');
  await save.tap();
  await b.account.locator('#acsheet [data-x]').tap();
  await b.button('nick').tap();
  await input.fill('保留這份草稿');
  assert.equal(await save.isDisabled(),true);
  await b.p.evaluate(()=>window.finishName());
  await b.p.waitForFunction(()=>JSON.parse(localStorage.getItem('warmth.profile')).name==='雲朵');
  assert.equal(await input.inputValue({timeout:2000}),'保留這份草稿');
  assert.equal(await save.isEnabled(),true);
  assert.equal(await b.account.locator('#actoast.on').count(),0);
  await b.account.getByRole('dialog',{name:'名字'}).waitFor();
  await input.press('Escape');
  await input.waitFor({state:'hidden'});
  assert.equal(db.uploads,0);
  await a.button('send').click();
  await choice(a.p,'enable').waitFor();
  assert.equal(await offer.count(),0,'manual review must retire the outstanding invitation');
  assert.equal(db.uploads,0,'must ask first');
  await choice(a.p,'enable').click();
  await a.p.waitForFunction(()=>YWCloud.status().current);
  assert.equal(db.commits,1);
  for(const size of [[320,568],[568,320],[390,844],[844,390],[820,1180],[1280,768]]){
    await a.p.setViewportSize({width:size[0],height:size[1]});
    await a.account.locator('.ac-move').evaluate(el=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    const ok=await a.account.locator('.ac-move').evaluate(el=>
      el.scrollWidth<=el.clientWidth+1 && [...el.querySelectorAll('.ac-move-actions button')].every(b=>b.offsetHeight>=44));
    assert.ok(ok,'account layout '+size);
    if(process.env.SHOTS)await a.p.screenshot({path:process.env.SHOTS+'/account-'+size[0]+'.png'});
  }
  await b.button('receive').click();
  await choice(b.p,'use-cloud').waitFor();
  assert.equal(db.commits,1,'read-only review');
  assert.equal((await b.state()).on,false);
  await choice(b.p,'later').click();
  assert.equal(await b.p.evaluate(()=>sessionStorage.getItem('restored')),null);
  await b.button('receive').click();
  await choice(b.p,'use-cloud').click();
  assert.equal(await b.p.evaluate(()=>sessionStorage.getItem('restored')),null);
  await Promise.all([b.p.waitForEvent('domcontentloaded'),choice(b.p,'yes').click()]);
  assert.equal(await b.p.evaluate(()=>sessionStorage.getItem('restored')),'iPhone');
  assert.deepEqual(await records(b.p),expected);
  assert.equal(await b.p.evaluate(()=>JSON.parse(localStorage.getItem('warmth.profile')).from),'iPhone');
  assert.deepEqual(await b.p.evaluate(()=>['warmth.local.hop.display','warmth.local.hop.hand','warmth.local.forumGuest.v1'].map(k=>localStorage.getItem(k))),[null,null,null]);
  console.log('All game documents restored exactly, device credentials/preferences stayed local');
  assert.deepEqual(await b.p.evaluate(()=>['warmth.local.test','yw.device.v1'].map(k=>localStorage.getItem(k))),['平板','平板']);
  assert.equal(db.commits,1);
  assert.deepEqual(await b.p.evaluate(()=>[
    JSON.parse(localStorage.getItem('tycoon-slot-1')).S.seed,
    localStorage.getItem('tycoon-thumb-v1-rose'),localStorage.getItem('warmth.local.tycoon.renderer')
  ]),[S.seed,null,null]);
  await b.p.goto(base+'/os/Tycoon.html#board');
  await b.p.locator('[data-a=resume]').click();
  await b.p.locator('[data-a=opt][data-v=end]').waitFor();
  assert.deepEqual(await b.p.evaluate(i=>[__tycoon.S.B.ocean.own[i],__tycoon.S.players[0].cash,
    __tycoon.S.players[0].name,__tycoon.S.r,__tycoon.scene.flat],lot),[0,S.players[0].cash,'夏日',S.r,true]);

  await resumeGames(b,expected);

  const c=await openDevice('桌面',1280,760);
  c.network.offline=true;
  await c.button('receive').click();
  await c.p.waitForFunction(()=>YWCloud.status().state==='error');
  assert.equal(db.commits,1);
  c.network.offline=false;
  const gate=c.pause('warmth_save_list');
  await c.button('receive').click();
  await gate.entered();
  await c.p.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:logout')));
  gate.resume();
  await c.account.getByText('請重新登入').waitFor();
  assert.equal((await c.state()).state,'signedout');
  assert.equal(await c.account.locator('.ac-move,.ac-id').count(),0);
  assert.equal(db.commits,1);
  assert.deepEqual(errors,[]);
  console.log('✓ Account transfer, local privacy, consent, offline and logout on 3 isolated devices, 6 viewport sizes');
}finally{await browser.close();srv.close();}
