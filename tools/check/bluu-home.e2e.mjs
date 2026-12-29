// Real shell, local backend, AI client and Bluu. The outbound provider alone
// is simulated. No external network, credentials, bookings or real users.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';
const width=Number(process.env.WIDTH)||390;
const {page,context,browser,base,srv}=await localBrowser({width,height:width>720?1080:844},['--disable-webgl'],{timezoneId:'Asia/Taipei',mobileTouch:true});
const calls=[],errors=[],screens=process.env.BLUU_SHOTS;
let fr,mode='normal';
const wait=async test=>fr.waitForFunction(test,null,{timeout:45000});
const tap=a=>fr.locator('[data-a="'+a+'"]').first().click();
const send=()=>fr.locator('#modal footer button.wide:visible').click();
const snap=async name=>{
  await fr.evaluate(async()=>{
     await document.fonts.ready;
     const finite=document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity);
     await Promise.allSettled(finite.map(a=>a.finished))
  });
  const dims=await fr.evaluate(()=>[document.documentElement.scrollWidth,innerWidth,document.querySelector('#modal .body')?.scrollWidth||0,document.querySelector('#modal .body')?.clientWidth||0]);
  assert.ok(dims[0]<=dims[1]+1&&dims[2]<=dims[3]+1,'horizontal overflow '+JSON.stringify(dims));
  if(name==='ask'||name==='home'){
    const clear=await fr.evaluate(()=>{
      const box=document.querySelector('#askin')?.form;
      if(!box||!box.offsetHeight)return false;
      const banner=document.querySelector('#toast.on');
      if(!banner)return true;
      const a=box.getBoundingClientRect(),b=banner.getBoundingClientRect();
      return b.bottom<=a.top||b.top>=a.bottom||b.right<=a.left||b.left>=a.right;
    });
    assert.ok(clear,'Saved / undo notice obscures the composer on '+name);
  }
  if(screens)await page.screenshot({path:screens+'/'+width+'-'+name+'.png'});
};
const select=async model=>page.evaluate(m=>{
 const llm=YWVecMem._app().llm;
 const r=llm.save({kind:'openai',preset:'custom',name:'測試服務',baseUrl:'https://planner.invalid/v1',model:m,apiKey:'offline-fixture-for-home'});
 llm.setDefault(r.id);
},model);
page.setDefaultTimeout(48000);
page.on('pageerror',e=>errors.push(e.message.slice(0,220)));
await context.route('https://planner.invalid/**',async route=>{
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
 if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
 const q=route.request().postDataJSON();
 calls.push(q);
 const content=mode==='agent'?JSON.stringify({items:[
   {kind:'agenda',n:'看展',d:'2027-04-13',time:'10:30',steps:['入場券'],url:'https://ignored.invalid'},
   {kind:'chores',n:'收好畫筆',d:'2027-04-13',time:''}
 ]}):mode==='lens'?JSON.stringify({kind:'plant',raw:'龜背芋\n窗邊盆栽'}):mode==='food'?JSON.stringify({items:[{n:'番茄',q:2,u:'顆'}]}):mode==='chef'?JSON.stringify({n:'番茄豆腐小碗',sv:2,cu:'家常',min:5,lv:1,ing:[{n:'番茄',q:1,u:'顆'},{n:'豆腐',q:1,u:'盒'}],tools:['碗'],steps:[{t:'洗淨番茄'},{t:'依包裝標示備妥豆腐'}]}):'今天可以帶一把傘。';
 const choice={index:0,delta:{role:'assistant',content},finish_reason:null};
 const body=q.stream?[choice,{index:0,delta:{},finish_reason:'stop'}].map(x=>'data: '+JSON.stringify({id:'fixture',object:'chat.completion.chunk',model:q.model,choices:[x]})+'\n\n').join('')+'data: [DONE]\n\n':JSON.stringify({model:q.model,choices:[{message:{role:'assistant',content},finish_reason:'stop'}]});
 await route.fulfill({status:200,headers,contentType:q.stream?'text/event-stream':'application/json',body});
});
try {
 await page.addInitScript(()=>{
  if(top===window){
   for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])localStorage.setItem(k,'1');
   localStorage.setItem('warmth.create.auto','off');
   localStorage.setItem('warmth.tutorial',JSON.stringify({steps:{},hints:false}));
   localStorage.setItem('yowen_session',JSON.stringify({id:'u_test',login:'tester',nick:'測試'}));
   sessionStorage.setItem('warmth.intro.session','1');
  }
  // WebKit can inject this fixture twice into the same child frame.
  if(Object.getOwnPropertyDescriptor(window,'YOWEN_AUTH_CONFIG')?.configurable!==false)
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {}},set(){},configurable:false});
 });
 if(process.env.BLUU_TEST_ROOT){
   const {resolve,sep}=await import('node:path');
   const root=resolve(process.env.BLUU_TEST_ROOT);
   await context.route(base+'/bluu/**',route=>{
     const name=new URL(route.request().url()).pathname.slice(6);
     const path=resolve(root,name);
     return path.startsWith(root+sep)?route.fulfill({path}):route.abort()
   })
 }
 await page.goto(base+'/index.html?bluu=home',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.__yuwenLocal&&window.WarmthOS&&window.YWVecMem?._app?.(),null,{timeout:90000});
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('iframe')).some(f=>f.src.includes('Bluu.html')&&f.contentDocument?.getElementById('bw-app')?.contentWindow?.BluuShell?.tripAI),null,{timeout:45000});
 fr=page.frames().find(f=>f.url().includes('/bluu/index.html'));
 await wait(()=>window.BluuShell?.textAI?.current()&&UI.tab==='home'&&window.BluuSpace);
 const run=(cmd)=>fr.evaluate(c=>{const [action,...args]=c.split(':');ACTS[action](...args)},cmd);
 const check=async expression=>assert.ok(await fr.evaluate(expression),expression);
 const request=async()=>{
    await wait(()=>document.querySelector('#helpProvider')?.innerText.includes('kitchen-model'));
    await fr.locator('#modal [name=consent]').check();await send()
 };
 assert.equal(new URL(page.url()).searchParams.has('bluu'),false);
 await check("document.querySelectorAll('#nav button').length===5&&!DB.useDemo&&!Health.records().length");
 await snap('home');
 await check("document.querySelectorAll('#page .leTile').length===4&&!!document.querySelector('#page #askin')");
 await tap('go:apps:tools');
 await check("document.querySelectorAll('#page [data-center]').length===10");
 await snap('centers');
 await tap('apGroup:11');
 await tap('go:days:gardenBook');
 await check("document.querySelectorAll('.btGrid button').length===12");
 await tap('go:apps:tools');
 await tap('leBrowse:desk');
 await check("document.querySelectorAll('#page .dsPaged .dsApp').length>=12");
 await snap('desktop');
 await tap('leBrowse:index');
 await check("document.querySelectorAll('#page [data-center]').length===10");
 await tap('apGroup:6');
 await check(`!document.querySelector('#apResults [data-a="go:apps:tools"]')&&BluuApps.activeList().every(x=>x.act!=='go:apps:tools')`);
 await tap('go:journal');
 await check("UI.tab==='journal'");
 await snap('life');
 await run('lifeBatch');
 await fr.locator('#modal [name=water]').fill('250');
 await fr.locator('#modal [name=habit]').fill('室內整理測試');
 await send();await tap('yes2');
 await wait(()=>Health.records().length===2);
 await run('go:health:timeline');
 await check("document.querySelector('#page').innerText.includes('室內整理測試')");
 await select('kitchen-model');
 await fr.evaluate(()=>{UI.go('ask');Ask.run('午後突然下雨，能怎麼準備？')});
 await tap('helpEdit:1');
 assert.equal(calls.length,0);
 await request();
 await wait(()=>Ask.log.length===3&&Ask.log[2].t.includes('帶一把傘'));
 await snap('ask');
 assert.equal(calls.length,1);
 await fr.evaluate(()=>{UI.go('kitchen','chef');Ch.have='番茄、豆腐'});
 mode='chef';
 await tap('chgo');
 assert.equal(calls.length,1);
 await request();
 await wait(()=>Ch.r?.n==='番茄豆腐小碗'&&!!document.querySelector('#modal [data-a=chefsave]'));
 await check("!DB.all('mine').length&&!DB.all('cooked').length&&Health.records().length===2");
 await snap('chef');
 assert.equal(calls.length,2);
 assert.ok(!JSON.stringify(calls).includes('室內整理測試'));
 assert.ok(JSON.stringify(calls[1]).includes('番茄'));
 assert.ok(!JSON.stringify(calls[1]).includes('突然下雨'));
 await tap('chefsave');
 await check("DB.all('mine').length===1&&BluuActions.last()?.ai===true");
 await fr.evaluate(()=>{Sheet.closeAll();UI.go('kitchen','fridge')});
 await tap('fnew');
 mode='food';
 const image=await fr.evaluate(()=>{
   const canvas=document.createElement('canvas');
   canvas.width=32;canvas.height=32;
   const g=canvas.getContext('2d');g.fillStyle='#eb6047';g.fillRect(0,0,32,32);
   return canvas.toDataURL('image/png').split(',')[1]
 });
 const file={name:'private-source-88.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')};
 const pick=()=>fr.locator('[data-c="fscan:food"]').setInputFiles(file);
 await pick();
 await wait(()=>document.querySelector('.visionPreview')?.naturalWidth===32);
 assert.equal(calls.length,2);
 await fr.evaluate(()=>Sheet.close());
 assert.equal(calls.length,2);
 await pick();await request();
 await wait(()=>document.querySelector('#modal [name=n0]')?.value==='番茄'||!!document.querySelector('#modal .bkError')?.textContent);
 await check("document.querySelector('#modal [name=n0]')?.value==='番茄'&&!DB.all('fridge').length");
 await snap('photo-check');
 await fr.locator('#modal [name=q0]').fill('3');await send();
 await check("DB.all('fridge')[0].q===3&&!DB.all('ledger').length");
 assert.equal(calls.length,3);
 assert.ok(!JSON.stringify(calls[2]).includes('private-source'));
 assert.ok(JSON.stringify(calls[2]).includes('data:image/jpeg;base64,'));
 await fr.evaluate(()=>{Sheet.closeAll(true);UI.go('ask')});
 mode='agent';
 await tap('helpTools');await tap('daAgent');
 await fr.locator('#modal [name=prompt]').fill('四月看展，請安排日程');
 assert.equal(calls.length,3);
 await request();
 await wait(()=>Sheet.top()?.title==='核對生活計畫');
 await check("!BluuDay.all('agenda').length&&!BluuDay.all('chores').length");
 assert.equal(await fr.locator('#modal [name=add]:checked').count(),0);
 await snap('agent');
 await fr.locator('#modal [name=n0]').fill('展場前集合');
 await fr.locator('#modal [name=add]').first().check();
 await send();
 await wait(()=>UI.tab==='days'&&UI.sub==='agenda');
 await check("BluuDay.all('agenda').length===1&&!BluuDay.all('chores').length&&BluuDay.all('agenda')[0].n==='展場前集合'&&!BluuDay.all('agenda')[0].url&&BluuActions.last()?.ai===true");
 assert.equal(calls.length,4);
 assert.ok(JSON.stringify(calls[3]).includes('四月看展')&&!JSON.stringify(calls[3]).includes('突然下雨'));
 mode='lens';
 await fr.evaluate(()=>{Sheet.closeAll(true);UI.go('home')});
 await run('dyLens');
 await fr.locator('#modal input[name=doc]').setInputFiles(file);
 await tap('dlVision');
 await wait(()=>!!document.querySelector('.visionPreview')?.naturalWidth);
 assert.equal(calls.length,4);
 await request();
 await wait(()=>Sheet.top()?.title==='核對辨識結果');
 await check("document.querySelector('#modal [name=kind]').value==='plant'&&!document.querySelector('#modal [name=attach]').checked");
 await snap('lens');
 await send();
 await check("!BluuDay.all('plants').length");
 await fr.locator('#modal [name=n]').fill('窗邊的小盆栽');
 await send();
 await wait(()=>BluuDay.all('plants').length===1);
 await check("!BluuDay.all('plants')[0].photo&&BluuDay.all('plants')[0].n==='窗邊的小盆栽'&&Health.records().length===2");
 assert.equal(calls.length,5);
 assert.ok(JSON.stringify(calls[4]).includes('data:image/jpeg;base64,'));
 assert.ok(!/private-source|室內整理測試|展場前集合/.test(JSON.stringify(calls)));
 assert.deepEqual(errors,[]);
 console.log('PASS life planner, camera, direct home, desktop, ten centers, garden, profiles, batch, timeline, AI text + image transport with isolated provider, opt-in, draft review and saving');
} catch(e) {
 console.error('Failure',page.frames().map(f=>f.url().replace(base,'')),calls.length,errors);
 if(fr)console.error(await fr.evaluate(()=>[UI.tab,UI.sub,document.getElementById('modal')?.innerText?.slice(-420)]).catch(()=>[]));
 if(screens)await page.screenshot({path:screens+'/failed.png'}).catch(()=>{});
 throw e;
} finally {await browser.close();srv.close()}
