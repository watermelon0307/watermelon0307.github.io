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
  const dims=await fr.evaluate(()=>[document.documentElement.scrollWidth,innerWidth,document.querySelector('#modal .body')?.scrollWidth||0,document.querySelector('#modal .body')?.clientWidth||0]);
  assert.ok(dims[0]<=dims[1]+1&&dims[2]<=dims[3]+1,'horizontal overflow '+JSON.stringify(dims));
  if(screens)await page.screenshot({path:screens+'/'+width+'-'+name+'.png'});
};
const select=async model=>page.evaluate(m=>{
 const llm=YWVecMem._app().llm;
 const r=llm.save({kind:'openai',preset:'custom',name:'測試服務',baseUrl:'https://planner.invalid/v1',model:m,apiKey:'offline-fixture-for-planner'});
 llm.setDefault(r.id);
},model);
const all=()=>fr.evaluate(()=>BluuTravel.list().map(p=>p.stops.map(s=>s.n)));
page.setDefaultTimeout(48000);
page.on('pageerror',e=>errors.push(e.message.slice(0,220)));
await context.route('https://planner.invalid/**',async route=>{
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
 if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
 const q=route.request().postDataJSON();
 calls.push(q);
 const d=q.messages.find(x=>x.role==='user').content;
 const s=typeof d==='string'?d:d[0].text;
 const input=JSON.parse(s.split('\n').find(x=>x.startsWith('{"cities":')));
 const days=input.days.map(x=>({day:x.day,stops:[
  {time:'09:00',name:mode==='other'?'白川散步':'公園散步',kind:'自然風景',minutes:60,lat:0,lng:0},
  {time:'09:20',name:'時間衝突',kind:'其他',minutes:30},
  {time:'11:00',name:'<img onerror=bad()>',kind:'其他',minutes:5},
  {time:'13:10',name:'https://unsafe.invalid',kind:'其他',minutes:50},
  {time:'15:30',name:mode==='other'?'京都水族館':'上野公園',kind:'自由探索',minutes:70},
  ...(mode==='other'?[{time:'18:30',name:'Kyoto Aquarium',minutes:30}]:[]),
 ]}));
 if(mode==='nearby'){
  for(const [i,day]of days.entries()){
   day.stops=input.days[i].candidates.slice(0,2).map((name,k)=>({name,time:k?'14:00':'09:00',minutes:60}));
  }
  days[1].stops.push({name:'경복궁',time:'16:00',minutes:60});
 }
 if(mode==='hold')return;
 const content=mode==='other'?days.flatMap(x=>x.stops.map(s=>[x.day,s.time,s.minutes,s.name,s.kind].join('|'))).join('\n'):mode==='bad'?'???':'json\n```json\n'+JSON.stringify({days})+'\n```';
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
 await page.goto(base+'/index.html?bluu=travel',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.__yuwenLocal&&window.WarmthOS&&window.YWVecMem?._app?.(),null,{timeout:90000});
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('iframe')).some(f=>f.src.includes('Bluu.html')&&f.contentDocument?.getElementById('bw-app')?.contentWindow?.BluuShell?.tripAI),null,{timeout:45000});
 fr=page.frames().find(f=>f.url().includes('/bluu/index.html'));
 await wait(()=>window.BluuShell.tripAI.current()&&UI.tab==='travel'&&document.querySelector('[data-a=trNewAI]'));
 console.log('OS → journal ready');
 // Travel can start while the full ingredient mesh pack is still cold.
 assert.ok(await fr.evaluate(()=>!!window.BluuTravelLandmarks?.Tokyo&&!BluuPacks.ready('platter')&&!window.BluuLandmarks));
 await select('model-one');
 await snap('journal');
 await tap('trNewAI');
 const fill=async(k,v)=>fr.locator('#modal [name='+k+']').fill(v);
 assert.equal(await fr.locator('[name=mode]').inputValue(),'online');
 await fill('dest','東京、京都');await fill('start','2027-11-01');await fill('end','2027-11-02');
 await fill('name','私密代號 A41');await fill('must','我的私人景點');
 await fr.locator('details summary').filter({hasText:'出發地'}).click();
 await fill('needs','保留備註 888');await fill('origin','私人出發城市');
 await send();
 await wait(()=>document.querySelector('.trAiModel')?.textContent.includes('model-one'));
 await fill('request','想看展，傍晚散步');
 await snap('consent');
 assert.equal(calls.length,0);
 // Submit while the textarea still has focus. Losing focus used to
 // replace the button label mid-click on WebKit. Never retry this click.
 await fr.locator('[name=request]').focus();
 await send();
 await wait(()=>Sheet.top()?.trip?.mode==='online'||document.querySelector('.trAiStatus')?.textContent.includes('失敗'));
 assert.equal(calls.length,1);assert.equal(calls[0].model,'model-one');
 const data=JSON.stringify(calls[0]);
 assert.ok(!/A41|保留備註|2027-11-01|私人出發城市|我的私人景點|offline-fixture-for-planner/.test(data));
 assert.ok(/想看展，傍晚散步/.test(data)&&/東京/.test(data)&&/京都/.test(data));
 assert.deepEqual(await all(),[]);
 await snap('draft');
 assert.ok(await fr.evaluate(()=>Sheet.top().trip.stops.every(x=>!/(時間衝突|unsafe|img onerror)/.test(x.n))));
 await tap('trConfirm');
 await wait(()=>UI.sub==='book');
 assert.equal((await all()).length,1);
 assert.ok((await all())[0].includes('上野公園')&&(await all())[0].includes('我的私人景點'));
 console.log('Provider transport, privacy, parsed draft and explicit confirmation OK');
 const before=await fr.evaluate(()=>{
   const t=BluuTravel,p=BluuJournal.work(),d=p.end;
   p.stops.push(t.slot(d,'13:30','PrivateStop',35,'其他'),t.slot(d,'19:45','PrivateBooking',45,'美食',{booking:true,auto:true}));
   p.files.push({id:'demo',n:'privateDocument',type:'event',d,t:'19:45'});
   BluuJournal.store(p);BluuJournal.state(p).day=1;BluuJournal.go('route',p);
   return BluuJournal.work();
 });
 await tap('trPlanAI:day');
 await wait(()=>document.querySelector('.trAiModel')?.textContent.includes('model-one'));
 assert.equal(await fr.locator('[name=range]').inputValue(),'day');
 await snap('day');
 await fill('request','下午四點到京都水族館');
 await select('model-two');
 await send();
 await wait(()=>document.querySelector('.trAiStatus')?.textContent.includes('更換'));
 assert.equal(calls.length,1,'do not send after a provider change');
 await tap('trAiRefresh');
 await wait(()=>document.querySelector('.trAiModel')?.textContent.includes('model-two'));
 assert.equal(await fr.locator('[name=request]').inputValue(),'下午四點到京都水族館');
 mode='bad';
 await send();
 await wait(()=>document.querySelector('.trAiStatus')?.textContent.includes('格式'));
 assert.equal(calls.length,2);
 assert.equal(calls.at(-1).model,'model-two');
 assert.ok(!/privateDocument|PrivateStop|PrivateBooking|我的私人景點|出發城市|2027-11/.test(JSON.stringify(calls[1])));
 assert.deepEqual(await fr.evaluate(()=>BluuJournal.work()),before);
 console.log('Changed model stopped before dispatch, invalid response rejected');
 mode='hold';
 await send();
 await wait(()=>document.querySelector('.trAiStatus')?.textContent.includes('正在'));
 await page.waitForTimeout(600);
 await tap('trAiCancel');
 await wait(()=>document.querySelector('.trAiStatus')?.textContent.includes('停止'));
 assert.deepEqual(await fr.evaluate(()=>BluuJournal.work()),before);
 mode='other';
 await send();
 await wait(()=>Sheet.top()?.kind==='plan');
 assert.equal(await fr.evaluate(()=>Sheet.top().opt.dayCount),1);
 assert.deepEqual(await fr.evaluate(()=>BluuJournal.work()),before);
 const names=await fr.locator('.trDraftRow b').allTextContents();
 assert.ok(names.includes('京都水族館')&&!names.includes('Kyoto Aquarium'));
 assert.match(await fr.locator('.trAiCheck').textContent(),/重複景點/);
 await snap('compare');
 const depth=await fr.evaluate(()=>history.length);
 await tap('trAdopt');
 await wait(()=>!Sheet.top()||Sheet.top()?.title==='一起更新手帳');
 if(await fr.evaluate(()=>!!Sheet.top()))await send();
 await wait(()=>!Sheet.top()&&BluuJournal.work().history[0]?.n==='AI 安排前');
 const after=await fr.evaluate(()=>BluuJournal.work());
 const returned=await fr.evaluate(()=>{
   const p=BluuJournal.work();
   return [history.length,BluuJournal.current(p),document.getElementById('layout').inert]
 });
 assert.deepEqual(returned,[depth,before.end,false],'edit stays on the day and releases the background');
 assert.deepEqual(after.history[0].stops,before.stops);
 assert.deepEqual(after.stops.filter(s=>s.d===before.start),before.stops.filter(s=>s.d===before.start));
 assert.deepEqual(after.files,before.files);
 assert.ok(['京都水族館','PrivateStop','PrivateBooking','我的私人景點'].every(n=>after.stops.some(x=>x.n===n)));
 assert.ok(!after.stops.some(s=>s.d===after.end&&s.n==='上野公園'));
 const aquarium=after.stops.find(x=>x.n==='京都水族館');
 assert.ok(aquarium.lat>34&&aquarium.lat<35.1&&aquarium.lng>135&&aquarium.lng<136&&aquarium.pin);
 assert.ok(after.stops.filter(x=>x.ai).every(x=>x.lat!==0&&x.lng!==0&&!x.ride));
 assert.ok(!after.stops.some(x=>x.n==='Kyoto Aquarium'));
 console.log('Two separate atlases, matching within a city, no invented coordinates or connections');
 const osCalendar=await fr.evaluate(()=>BluuChizu.options('travel').find(x=>x.caption==='京都水族館')?.data);
 assert.ok(osCalendar&&osCalendar.date===after.end&&osCalendar.time==='16:00'&&osCalendar.zone==='Asia/Tokyo');
 assert.ok(!JSON.stringify(osCalendar).includes('Private'));
 console.log('Kept requested time and timezone for optional Chizu calendar');
 console.log('Cancel, compare, selected day, history, reservations OK');
 await tap('trPlanAI:day');
 await wait(()=>document.querySelector('.trAiModel')?.textContent.includes('model-two'));
 await tap('trAiSetup');
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('iframe')).some(f=>f.src.includes('/os/AI.')&&f.contentWindow?.WOS?.live&&f.contentDocument?.getElementById('airoot')));
 const settings=page.frames().find(f=>f.url().includes('/os/AI.'));
 await wait(()=>window.BluuShell.covered);
 await select('model-three');
 await settings.locator('[data-act=back]').first().click();
 await wait(()=>document.querySelector('.trAiModel')?.textContent.includes('model-three'));
 await fr.evaluate(()=>Sheet.closeAll());
 await fr.evaluate(()=>ACTS.trPlanAsk());
 await fill('q','幫我安排京都行程');
 await tap('sub:trTalk');
 await wait(()=>document.querySelector('[name=request]')?.value==='幫我安排京都行程');
 assert.deepEqual(await fr.evaluate(()=>BluuJournal.work()),after);
 const nQuestions=calls.length;
 await wait(()=>document.querySelector('.trAiModel')?.textContent.includes('model-three'));
 await tap('trAiSetup');
 await wait(()=>window.BluuShell.covered);
 await select('model-four');
 const reopened=page.frames().find(f=>f.url().includes('/os/AI.'));
 await reopened.locator('[data-act=back]').first().click();
 await wait(()=>document.querySelector('.trAiModel')?.textContent.includes('model-four'));
 assert.equal(await fr.locator('[name=request]').inputValue(),'','private text cleared on cover');
 assert.equal(calls.length,nQuestions);
 await fr.evaluate(()=>Sheet.closeAll());
 // A city and dates are enough. Confirm exactly the suggested public
 // names shown in the sheet, without exposing data from an earlier trip.
 await fr.evaluate(()=>ACTS.trNewAI());
 await fill('dest','首爾');await fill('start','2027-04-11');await fill('end','2027-04-12');
 await send();
 await wait(()=>document.querySelector('.trAiModel')?.textContent.includes('model-four'));
 const summary=fr.locator('.trAiShare');
 await wait(()=>document.querySelector('.trAiShare')?.textContent.includes('參考景點'));
 if(!await summary.locator('details').evaluate(el=>el.open))await summary.locator('summary').click();
 const visible=await summary.innerText();
 assert.ok(visible.includes('景福宮')&&visible.includes('第 2 天'));
 await fill('request','我有其他安排');
 assert.ok(!(await summary.textContent()).includes('參考景點'));
 await fill('request','');
 assert.equal(calls.length,nQuestions);
 mode='nearby';
 await send();
 await wait(()=>Sheet.top()?.trip?.mode==='online');
 assert.equal(calls.length,nQuestions+1);
 const msg=calls.at(-1).messages.find(x=>x.role==='user').content;
 const details=JSON.parse((typeof msg==='string'?msg:msg[0].text).split('\n').find(x=>x.startsWith('{"cities":')));
 const choices=details.days.flatMap(x=>x.candidates);
 assert.ok(choices.length>=4&&new Set(choices).size===choices.length);
 assert.ok(choices.every(x=>typeof x==='string'&&visible.includes(x)));
 assert.ok(!/2027-04-|Private|私人|京都|東京/.test(JSON.stringify(details)));
 assert.equal(await fr.locator('.trDraftRow').count(),4);
 assert.match(await fr.locator('.trAiCheck').textContent(),/其他天已安排/);
 assert.ok(await fr.evaluate(()=>Sheet.top().trip.stops.every(x=>x.pin&&x.ai)));
 assert.deepEqual(await fr.evaluate(()=>BluuJournal.work()),after);
 await fr.evaluate(()=>Sheet.closeAll());
 console.log('City and dates only, distinct public suggestions, no cross-day duplicate');
 await page.evaluate(()=>{YWVecMem._app().llm.forceMock=true});
 const prev=calls.length;
 await tap('trPlanAI:day');
 await wait(()=>document.querySelector('.trAiStatus')?.textContent.includes('尚未設定'));
 assert.ok(!(await fr.locator('#modal footer button.wide').isVisible()));
 assert.equal(calls.length,prev);
 console.log('Settings, unchanged plan and private journal prompt OK');
 // Opening an older assistant reply must never reuse the latest question.
 // The original wording (including dates and names) stays on this device
 // unless the user selects it. Check the actual outgoing request body.
 await page.evaluate(()=>{YWVecMem._app().llm.forceMock=false});
 await select('model-five');
 const initialTrips=await all();
 const first='請幫我安排從台北到東京 2027/04/03 至 2027/04/04 的行程，兩人，私人備註西風草稿';
 const second='請安排首爾三天兩夜的旅行，私人備註北風草稿';
 await fr.evaluate(([a,b])=>{
    Sheet.closeAll();UI.go('ask');Ask.run(a);Ask.run(b);
 },[first,second]);
 const planCard=fr.locator('[data-a=trAskAI]');
 await wait(()=>document.querySelectorAll('[data-a=trAskAI]').length>=2);
 await planCard.nth(0).click();
 assert.equal(await fr.locator('#modal [name=dest]').inputValue(),'東京');
 assert.equal(await fr.locator('#modal [name=size]').inputValue(),'2');
 assert.equal(await fr.locator('#modal [name=end]').inputValue(),'2027-04-04');
 await send();
 await wait(()=>document.querySelector('.trAiModel')?.textContent.includes('model-five'));
 const include=fr.locator('#modal [name=shareRequest]');
 assert.equal(await fr.locator('#modal [name=request]').inputValue(),first);
 assert.ok(!await include.isChecked());
 await include.check();await include.uncheck();
 assert.equal(calls.length,prev);
 mode='nearby';
 await snap('chat-local');
 await send();
 await wait(()=>Sheet.top()?.trip?.mode==='online');
 assert.equal(calls.length,prev+1);
 const sent=()=>{
   const q=calls.at(-1).messages.find(x=>x.role==='user').content;
   return JSON.parse((typeof q==='string'?q:q[0].text).split('\n').find(x=>x.startsWith('{"cities":')))
 };
 assert.deepEqual(sent().cities,['東京']);
 assert.ok(!('request' in sent())&&!('people' in sent()));
 assert.doesNotMatch(JSON.stringify(calls.at(-1)),/台北|首爾|私人備註|2027[/-]04/);
 assert.deepEqual(await all(),initialTrips);
 await fr.evaluate(()=>{Sheet.closeAll();UI.go('ask')});
 await planCard.nth(1).click();
 assert.equal(await fr.locator('#modal [name=dest]').inputValue(),'首爾');
 await fill('start','2028-02-28');
 assert.equal(await fr.locator('#modal [name=end]').inputValue(),'2028-03-01');
 await send();
 await wait(()=>document.querySelector('.trAiModel')?.textContent.includes('model-five'));
 assert.equal(await fr.locator('#modal [name=request]').inputValue(),second);
 assert.ok(!await include.isChecked());
 await fill('request','只想看展覽');
 await include.check();
 assert.equal(calls.length,prev+1);
 mode='normal';
 await snap('chat-consent');
 await send();
 await wait(()=>Sheet.top()?.trip?.mode==='online');
 assert.equal(calls.length,prev+2);
 assert.deepEqual(sent().cities,['首爾']);
 assert.equal(sent().request,'只想看展覽');
 assert.doesNotMatch(JSON.stringify(calls.at(-1)),/私人備註|2028[/-]02|西風草稿|北風草稿/);
 assert.deepEqual(await all(),initialTrips);
 assert.deepEqual(errors,[]);
 console.log('Two cards, one request per approval, local text omitted and edited text shared OK');
 // Changing models while reviewing a new trip preserves the city and dates.
 // The old question and spend/attachment permissions must not reappear.
 await fr.evaluate(()=>{Sheet.closeAll();UI.go('ask');Ask.run('請安排東京 2027/11/03 到 2027/11/04 的旅行，順路看展覽')});
 await planCard.last().click();
 await send();
 await wait(()=>document.querySelector('.trAiModel')?.textContent.includes('model-five'));
 await include.check();
 await fr.locator('#modal [name=budget]').check();
 await tap('trAiSetup');
 await wait(()=>window.BluuShell.covered);
 await select('model-six');
 await page.frames().find(f=>f.url().includes('/os/AI.')).locator('[data-act=back]').first().click();
 await wait(()=>document.querySelector('.trAiModel')?.textContent.includes('model-six'));
 assert.equal(await fr.locator('#modal [name=request]').inputValue(),'');
 assert.ok(!await fr.locator('#modal [name=budget]').isChecked());
 assert.equal(await include.count(),0);
 await fr.locator('#modal header [data-a=close]').click();
 assert.equal(await fr.locator('#modal [name=dest]').inputValue(),'東京');
 assert.equal(await fr.locator('#modal [name=end]').inputValue(),'2027-11-04');
 assert.equal(calls.length,prev+2);
 assert.deepEqual(await all(),initialTrips);
 assert.deepEqual(errors,[]);
 assert.ok(await fr.evaluate(async()=>{
   await BluuPacks.load('platter');
   return !!window.BluuLandmarks?.strawberry&&!!window.BluuTravelLandmarks?.Tokyo;
 }));
 assert.deepEqual(errors,[]);
 console.log('Restored city and dates from a new trip after provider setup without resending text OK');
} catch (e) {
 console.error('Failure',page.frames().map(f=>f.url().replace(base,'')),calls.length,errors);
 if(fr)console.error(await fr.evaluate(()=>[UI.tab,UI.sub,document.getElementById('modal')?.innerText?.slice(-550)]).catch(()=>[]));
 if(screens)await page.screenshot({path:screens+'/failed.png'}).catch(()=>{});
 throw e;
} finally {await browser.close();srv.close()}
