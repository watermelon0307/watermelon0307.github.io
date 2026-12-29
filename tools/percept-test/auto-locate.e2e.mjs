// 自動定位：在真的外殼走一遍。沒打開不碰定位；三個地方是同一個開關；天氣跟著走、自己選的不被蓋；
// 拒絕／逾時／離線；開放的 TA 直接用、沒開放的照舊先問；關掉清空；換身分互不相見。
// 模型與天氣服務是假的，位置是測試座標，不連外。SHOT=資料夾 會留截圖。
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const SHOT=process.env.SHOT||'';
const AT={beijing:[39.904211,116.407394],chengdu:[30.572815,104.066803],taipei:[25.032969,121.565418],sea:[20.123456,130.654321]};
const MIN=6e4,H=3600;
const {browser,context,page,base,srv}=await localBrowser({width:390,height:844},[],{timezoneId:'Asia/Shanghai'});
const errors=[],sent=[]; page.on('pageerror',e=>errors.push(e.message));
async function until(fn,what,ms=20000){const t=Date.now();let v;while(Date.now()-t<ms){try{v=await fn();}catch{v=null;}if(v)return v;await new Promise(r=>setTimeout(r,120));}throw Error('等不到：'+what);}
const hour=Math.floor(Date.now()/1000/H)*H,day=Math.floor(hour/86400)*86400,days=v=>Array(7).fill(v),hours=v=>Array(48).fill(v);
const sky={current:{time:hour,temperature_2m:9.4,apparent_temperature:8,relative_humidity_2m:60,is_day:1,precipitation:0,weather_code:2,cloud_cover:50,wind_speed_10m:8,wind_gusts_10m:12},utc_offset_seconds:28800,
  hourly:{time:hours(0).map((_,i)=>hour+(i-3)*H),temperature_2m:hours(9),precipitation_probability:hours(10),precipitation:hours(0),weather_code:hours(2),is_day:hours(1)},
  daily:{time:days(0).map((_,i)=>day+i*86400),weather_code:days(2),temperature_2m_max:days(12),temperature_2m_min:days(4),precipitation_probability_max:days(10),sunrise:days(0).map((_,i)=>day+i*86400),sunset:days(0).map((_,i)=>day+i*86400+36000),uv_index_max:days(3)}};
try{
  await context.grantPermissions(['geolocation'],{origin:new URL(base).origin});
  await context.route(/open-meteo\.com/,r=>{const u=r.request().url();sent.push(u);
    return r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(/geocoding/.test(u)?{results:[{name:'東京',country:'日本',latitude:35.6895,longitude:139.6917}]}:sky)});});
  await page.addInitScript(origin=>{
    if(location.origin!==origin)return;
    // 每一頁（含 iframe）的定位都算在外層：有人偷問也數得到
    const g=Geolocation.prototype,raw=g.getCurrentPosition;
    g.getCurrentPosition=function(ok,no,opt){top.geoAsked=(top.geoAsked||0)+1;const m=top.geoMode;if(m==='deny')return setTimeout(()=>no({code:1}),30);if(m==='timeout')return setTimeout(()=>no({code:3}),30);if(m==='hold'){top.geoHeld=()=>raw.call(this,ok,no,{...opt,maximumAge:0});return;}return raw.call(this,ok,no,{...opt,maximumAge:0});};   // 測試在幾秒內換好幾座城市，不要拿瀏覽器的快取
    g.watchPosition=function(){top.geoWatched=(top.geoWatched||0)+1;return 1;};
    if(top!==window)return;
    window.geoAsked=0; window.geoWatched=0; window.geoMode=sessionStorage.getItem('geoMode')||'';
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    // Switching profiles signs in for this test. The signed-in home can
    // display a bulletin before navigation. Its own flow has a separate
    // test in tools/link-test/notice.e2e.mjs.
    sessionStorage.setItem('warmth.notice.shown','1');
    for(const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'autoloc_test',login:'tester',nick:'測試'})}))if(localStorage.getItem(k)===null)localStorage.setItem(k,v);
  },new URL(base).origin);
  const boot=async()=>{
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp&&window.YWPhoneAgent&&window.YWPhoneTools&&window.YWLocate&&window.WarmthOS?.homeReady&&WarmthOS.visible,null,{timeout:60000});
  };
  const frame=n=>until(()=>page.frames().find(f=>f.url().includes(n)),n);
  const state=()=>page.evaluate(()=>YWLocate.state()), asked=()=>page.evaluate(()=>geoAsked);
  const go=async n=>{await page.evaluate(x=>WarmthOS.nav(x,{}),n);return frame(n);};
  const at=async k=>context.setGeolocation({latitude:AT[k][0],longitude:AT[k][1]});
  const mode=m=>page.evaluate(x=>{geoMode=x;},m);
  // 回到前景：把上次更新往前推，再派一次可見事件（不用真的等半小時）
  const back=async min=>{await page.evaluate(m=>{const k='warmth.local.locate.v1',d=JSON.parse(localStorage.getItem(k));if(d.at)d.at-=m*6e4;if(d.errAt)d.errAt-=m*6e4;if(d.next)d.next.at-=m*6e4;localStorage.setItem(k,JSON.stringify(d));document.dispatchEvent(new Event('visibilitychange'));},min);
    await page.waitForTimeout(400);await until(async()=>!(await state()).busy,'定位結束');};
  const shot=async(name,sizes=[[390,844]])=>{if(!SHOT)return;for(const [w,h] of sizes){await page.setViewportSize({width:w,height:h});await page.waitForTimeout(900);await page.screenshot({path:`${SHOT}/${name}-${w}.png`});}await page.setViewportSize({width:390,height:844});await page.waitForTimeout(500);};
  await at('beijing'); await boot(); let home=await frame('Home.dc');

  // 1. 沒打開：系統早就允許過，也只把提示縮成一點，不碰定位
  await until(()=>home.locator('.wxlh').isVisible(),'主畫面的小提示'); await until(async()=>/用目前城市/.test(await home.locator('.wxlh').innerText()),'早就允許過的提示'); assert.match(await home.locator('.wxh').first().innerText(),/依時區/);
  await page.waitForTimeout(3500); await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  let wx=await go('Weather.html'); await wx.locator('#wx-place').click(); await wx.locator('#wx-loc-panel .wk-switch').first().waitFor();
  assert.equal(await wx.locator('#wx-loc-panel .wk-switch').first().getAttribute('aria-checked'),'false');
  assert.equal(await wx.evaluate(()=>{const p=document.querySelector('#wx-loc-panel').getBoundingClientRect(),q=document.querySelector('#wx-q').getBoundingClientRect();return p.bottom<=q.top+1;}),true,'自動定位在選城市的最上面');
  let sense=await go('Percept.html'); await sense.locator('#locPanel .wk-switch').first().waitFor();
  assert.equal(await asked(),0,'沒打開之前不能碰定位'); assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.local.locate.v1')),null);

  // 2. 主畫面一次點開；三個地方同步；東西只留到約略
  await page.evaluate(()=>WarmthOS.goHome?WarmthOS.goHome():WarmthOS.nav('Home.dc.html',{})); home=await frame('Home.dc');
  await home.locator('.wxlh button').first().click();
  await until(async()=>(await state()).city?.name==='北京','北京'); assert.equal(await asked(),1);
  assert.match(await home.locator('.yl-now').innerText(),/北京[\s\S]*剛剛更新/); assert.match(await home.locator('.wxct').first().innerText(),/^北京/); assert.equal(await home.locator('.wxlh').count(),0);
  for(const b of await home.locator('.yl button:visible').all()){const r=await b.evaluate(e=>{const s=getComputedStyle(e,'::after'),x=e.getBoundingClientRect(),g=/^-/.test(s.top)&&s.position==='absolute'?-2*parseFloat(s.top):0;return [e.dataset.yl,x.width+g,x.height+g];});if(r[0]!=='on'&&r[0]!=='ta')assert.ok(r[1]>=40&&r[2]>=40,r.join(' '));}
  const tap=await home.locator('.yl .wk-switch').first().evaluate(e=>{const r=e.getBoundingClientRect(),y=r.top+r.height/2;let up=0,dn=0;while(document.elementFromPoint(r.left+r.width/2,y-up)===e)up++;while(document.elementFromPoint(r.left+r.width/2,y+dn)===e)dn++;return up+dn;});assert.ok(tap>=40,'開關按得到的高度 '+tap);
  await home.locator('.yl-sheet .wk-round').click();
  sense=await go('Percept.html'); await until(async()=>await sense.locator('#locPanel .wk-switch').first().getAttribute('aria-checked')==='true','感知同步'); assert.match(await sense.locator('#locPanel').innerText(),/北京/);
  wx=await go('Weather.html'); await until(async()=>/北京/.test(await wx.locator('#wx-place').innerText()),'天氣瓶在北京'); assert.match(await wx.locator('#wx-loc').innerText(),/自動定位/);

  // 3. 30 分鐘內不更新；超過才更新一次；離線、逾時、拒絕都沿用上次並標明
  await at('chengdu'); await back(20); assert.equal(await asked(),1); await back(15); assert.equal(await asked(),2); assert.equal((await state()).city.name,'成都'); await until(async()=>/成都/.test(await wx.locator('#wx-place').innerText()),'換到成都');
  await context.setOffline(true); await back(60); assert.equal(await asked(),2); assert.deepEqual([(await state()).err,(await state()).city.name],['offline','成都']); assert.match(await wx.locator('#wx-loc').innerText(),/沿用 1 小時前的城市/);
  await context.setOffline(false); await until(async()=>!(await state()).err,'網路回來就補'); assert.equal(await asked(),3);
  await mode('timeout'); await back(31); assert.equal((await state()).err,'timeout'); await back(5); assert.equal(await asked(),4,'剛逾時不馬上再試');
  await mode('deny'); await back(10); assert.equal((await state()).err,'denied'); const n=await asked(); sense=await go('Percept.html');
  await until(()=>sense.locator('.yl-help').isVisible(),'怎麼打開權限'); assert.match(await sense.locator('#locPanel').innerText(),/沒有定位權限，沿用[\s\S]*iPhone／iPad[\s\S]*Android/); await shot('denied',[[390,844],[320,700],[820,1180]]);
  await sense.locator('[data-yl="again"]').click(); await until(async()=>await asked()===n+1,'她自己按才再問');
  await context.clearPermissions(); await back(90); await back(90); assert.equal(await asked(),n+1,'被拒絕後不自己重問');
  await context.grantPermissions(['geolocation'],{origin:new URL(base).origin}); await mode('');
  // 兩個地方同時按，也只有一個請求
  await mode('hold'); await page.evaluate(()=>{YWLocate.refresh({user:true});YWLocate.refresh({user:true});YWLocate.maybe('back');for(let i=0;i<6;i++)document.dispatchEvent(new Event('visibilitychange'));}); assert.equal(await asked(),n+2,'連續回前景也只有一個'); await page.evaluate(()=>{geoMode='';geoHeld();}); await until(async()=>!(await state()).busy&&!(await state()).err,'拿到');

  // 4. 自己選城市：固定那座、不被蓋；一鍵跟回去、一鍵換回
  wx=await go('Weather.html'); if(!await wx.locator('#wx-q').isVisible())await wx.locator('#wx-place').click();
  await wx.locator('#wx-q').fill('東京'); await wx.locator('#wx-q').press('Enter'); await wx.locator('#wx-results').getByText('東京').first().click();
  await until(async()=>/東京/.test(await wx.locator('#wx-place').innerText()),'固定東京'); assert.match(await wx.locator('#wx-loc').innerText(),/自動定位對天氣暫停/); assert.equal((await state()).on,true);
  await at('beijing'); await back(31); assert.equal((await state()).city.name,'北京'); assert.match(await wx.locator('#wx-place').innerText(),/東京/,'自己選的不被蓋');
  await wx.locator('#wx-place').click(); await wx.locator('[data-yl="follow"]').waitFor(); await shot('weather-pinned',[[390,844],[320,700],[820,1180]]);
  await wx.locator('[data-yl="follow"]').click(); await until(async()=>/北京/.test(await wx.locator('#wx-place').innerText()),'跟著目前城市');
  assert.match(await wx.locator('[data-yl="mine"]').innerText(),/換回「東京」/); await shot('weather-own'); await wx.locator('[data-yl="mine"]').click(); await until(async()=>/東京/.test(await wx.locator('#wx-place').innerText()),'換回原來那座');
  await wx.locator('[data-yl="follow"]').click(); assert.match(await page.evaluate(()=>localStorage.getItem('warmth.bottle.v1')),/東京/); assert.doesNotMatch(await page.evaluate(()=>localStorage.getItem('warmth.bottle.v1')),/北京|located/,'會同步的那份不能有定位的城市');

  // 5. TA：預設沒有人知道；只開放給沈硯
  await page.evaluate(()=>{
    const app=YWVecMemApp,db=app.db; window.T={db,calls:[],say:'嗯。',tool:null,got:null,async api(p,body){return (await fetch('/api/'+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})).status;}};
    app.llm.get=()=>({name:'recording',tools:true,stream:async(input,cb)=>{T.calls.push({text:JSON.stringify(input),purpose:input.purpose||''});if(input.purpose&&input.purpose!=='chat'&&input.purpose!=='reply')return '{}';
      if(T.tool){const [n,a]=T.tool;T.tool=null;const t=(input.tools||[]).find(x=>x.name===n);T.got=t?await t.run(a):{missing:true};}
      const s=T.say;T.say='嗯。';cb?.(s);return s;}});
    const t=Date.now()-864e5; db.setSetting('yw:initMode','none');db.setSetting('angel:sim',false);db.setSetting('yw:voiceMessages',false);db.setSetting('demo:hidden',true);
    for(const [id,n] of [['shen','沈硯'],['yu','小雨']]){db.run('INSERT INTO characters(id,name,data,created_at,updated_at) VALUES(?,?,?,?,?)',id,n,JSON.stringify({proactiveOff:true}),t,t);YWPhoneAgent.setPerm(id,'device',true);}
    for(const [id,who,s] of [['r_shen','shen',{burst:'off'}],['r_yu','yu',{burst:'off'}],['r_iso','shen',{burst:'off',noRecall:true}]])db.run("INSERT INTO conversations(id,type,members,settings,created_at,last_message_at) VALUES(?,'direct',?,?,?,?)",id,JSON.stringify([who]),JSON.stringify(s),t,t);
  });
  assert.equal(await page.evaluate(()=>YWPercept.settings().src.city?.on===true),false,'預設關');
  sense=await go('Percept.html'); await sense.locator('[data-yl="ta"]').click(); assert.equal(await page.evaluate(()=>YWLocate.openTo('shen')),false,'還沒選人，誰都不知道');
  await sense.locator('.yl-chip',{hasText:'沈硯'}).click(); await until(()=>page.evaluate(()=>YWLocate.openTo('shen')&&!YWLocate.openTo('yu')),'只有沈硯'); assert.match(await sense.locator('#locPanel').innerText(),/沈硯知道/); await shot('shared',[[390,844],[320,700],[820,1180]]);
  const send=(room,t)=>page.evaluate(([r,x])=>T.api('conversations/'+r+'/messages',{text:x}),[room,t]);
  const turn=async(room,say,text)=>{await page.evaluate(s=>{T.calls.length=0;T.say=s;},say);await send(room,text);};
  const texts=()=>page.evaluate(()=>T.calls.map(c=>c.text).join('\n')), cards=()=>page.locator('.ywp-card').count(), card=page.locator('.ywp-card').last();
  let before=await asked();
  await turn('r_shen','我看看。[[手機 定位]]','你猜我在哪'); await until(async()=>/使用者現在[^"]*北京|在北京/.test((await page.evaluate(()=>T.calls.slice(1).map(c=>c.text).join('\n')))),'沈硯直接知道'); assert.equal(await cards(),0,'開放的角色不跳小卡');
  await page.waitForTimeout(800); let k=sent.length; await turn('r_shen','我看看。[[手機 當地天氣]]','冷嗎'); await until(async()=>/9°C/.test(await texts()),'當地天氣'); assert.equal(await cards(),0);
  { const u=new URL(sent.slice(k).find(x=>!/daily=/.test(x))); assert.deepEqual([u.searchParams.get('latitude'),u.searchParams.get('longitude')],['39.9','116.4']); }
  await page.waitForTimeout(800); k=sent.length; await page.evaluate(()=>{T.tool=['get_weather',{}];T.got=null;}); await send('r_shen','天氣如何'); await until(()=>page.evaluate(()=>T.got),'get_weather');
  assert.match(await page.evaluate(()=>JSON.stringify(T.got)),/北京/); assert.ok(sent.slice(k).every(x=>!/geocoding/.test(x)),'有座標就不用查地名');
  assert.equal(await asked(),before,'開放的角色用同一份結果，不另外定位');
  assert.ok(await page.evaluate(()=>YWPercept.status().reads.filter(r=>r.who==='沈硯').length)>=3,'每次用都記進角色查閱紀錄');
  await page.evaluate(()=>{YWPercept.configure({src:{city:{on:false}}});}); assert.equal(await page.evaluate(()=>YWLocate.openTo('shen')||YWPercept.cityFor('shen')),'','在感知關掉就收回');
  await page.evaluate(()=>YWPercept.configure({src:{city:{on:true}}})); assert.equal(await page.evaluate(()=>YWPercept.cityFor('shen')),'北京','在感知的清單裡打開也一樣');
  // 沒開放的小雨、完全隔離的聊天室：照舊每次先問
  await page.waitForTimeout(800); await turn('r_yu','在哪呀？[[手機 定位]]','嗨'); await until(()=>card.isVisible(),'小雨要先問'); assert.doesNotMatch(await texts(),/北京/); await card.getByText('不用了').click(); await until(async()=>await cards()===0||!(await card.isVisible()),'小卡收起');
  await page.waitForTimeout(800); await turn('r_iso','在哪呀？[[手機 定位]]','嗨'); await until(()=>card.isVisible(),'隔離的聊天室要先問'); assert.doesNotMatch(await texts(),/北京/,'隔離的聊天室不帶進去'); await card.getByText('不用了').click(); await page.waitForTimeout(600);
  assert.equal(await asked(),before,'按了不用就沒有去拿');
  // 到了新城市：剛到不說，待了半小時才成一件事
  const wakes=()=>page.evaluate(()=>YWPercept.status().wakes.flatMap(w=>w.lines).filter(l=>/已經在/.test(l)).length+YWPercept.status().pending.filter(p=>p.source==='city').length);
  const w0=await wakes(); await at('taipei'); await back(31); assert.equal((await state()).city.name,'台北'); assert.equal(await wakes(),w0,'剛到還不說'); await back(31); assert.equal(await wakes(),w0+1,'待了半小時才說'); await back(31); assert.equal(await wakes(),w0+1,'不重複');
  await at('sea'); await back(31); assert.equal((await state()).city.name,'目前位置附近'); assert.equal((await state()).city.vague,true);

  // 6. 什麼都沒有留下精確座標；沒有一直開著的定位
  const kept=await page.evaluate(()=>JSON.stringify({...localStorage})+JSON.stringify(YWPercept.status())+T.db.all('SELECT content,meta FROM messages').map(r=>r.content+r.meta).join()+T.calls.map(c=>c.text).join())+sent.join();
  for(const [a,b] of Object.values(AT))for(const v of [a,b]){const s=String(v);assert.ok(!kept.includes(s.slice(0,s.indexOf('.')+4)),'精確座標留下來了 '+s);}
  assert.equal(await page.evaluate(()=>geoWatched),0);

  // 7. 換身分：另一個身分看不到、也沒打開；回來還在。重新開 App 會在前景自動更新
  const idn=who=>page.evaluate(id=>{const L=[{identity_id:'main',is_primary:true,is_origin:true,status:'active',nickname:'主'},{identity_id:'side',status:'active',nickname:'副'}];localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({user:{id:'autoloc_test'},access_token:'local-only',expires_at:Math.floor(Date.now()/1000)+864e3}));YWIdn.raw.set('yw.idn',JSON.stringify({acct:'autoloc_test',active:id,primary:'main',origin:'main',list:L,prefs:{}}));},who);
  await at('beijing'); await idn('side'); await boot(); await page.waitForTimeout(3500);
  assert.equal(await page.evaluate(()=>YWIdn.active()?.identity_id),'side'); assert.deepEqual([(await state()).on,(await state()).city],[false,null],'副身分看不到'); assert.equal(await asked(),0);
  await idn('main'); await boot(); await until(async()=>(await state()).on&&(await state()).city,'主身分還在');
  await back(31); await until(async()=>(await state()).city.name==='北京','重開後更新');

  // 8. 關掉：城市、座標、快取、感知的城市都不留；天氣回到自己選的那座
  sense=await go('Percept.html'); await sense.locator('#locPanel [data-yl="on"]').click(); await until(async()=>!(await state()).on,'關掉');
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.local.locate.v1'))),{v:1,on:false,follow:false,hintOff:true});
  assert.equal(await page.evaluate(()=>YWPercept.settings().src.city.on),false); assert.equal(await page.evaluate(()=>YWPercept.cityFor('shen')),'');
  assert.ok(!/"39\.90,116\.40"/.test(await page.evaluate(()=>localStorage.getItem('warmth.bottle.wx')||'')),'那座城市的天氣快取也清掉');
  wx=await go('Weather.html'); await until(async()=>/東京/.test(await wx.locator('#wx-place').innerText()),'回到東京');
  const last=await asked(); await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange'))); await page.waitForTimeout(400); assert.equal(await asked(),last,'關了就不再定位');
  // 9. 打開又馬上關：還沒回來的位置和天氣都不留。拿不到位置時，主畫面照實寫城市是用時區猜的
  await page.evaluate(()=>{geoMode='hold';YWLocate.enable();}); await page.evaluate(()=>{YWLocate.disable();geoMode='';geoHeld();}); await page.waitForTimeout(1200);
  assert.deepEqual([(await state()).on,(await state()).city],[false,null]); assert.ok(!/"39\.90,116\.40"/.test(await page.evaluate(()=>localStorage.getItem('warmth.bottle.wx')||'')));
  await mode('deny'); await page.evaluate(()=>{const d=JSON.parse(localStorage.getItem('warmth.bottle.v1'));d.city=null;localStorage.setItem('warmth.bottle.v1',JSON.stringify(d));return YWLocate.enable();});
  await page.evaluate(()=>WarmthOS.goHome?WarmthOS.goHome():WarmthOS.nav('Home.dc.html',{})); home=await frame('Home.dc');
  await until(async()=>/^北京 · 依時區/.test(await home.locator('.wxct').first().innerText()),'拿不到位置時標明是猜的'); assert.equal(await home.locator('.wxlh').count(),0);
  assert.deepEqual(errors,[]);
  console.log('✓ 自動定位：沒打開不碰；一次點開三處同步；30 分鐘；拒絕／逾時／離線沿用上次；自己選的不被蓋；開放的 TA 直接用、其他照舊問；隔離與換身分不外流；關掉清空');
}catch(e){ if(SHOT)await page.screenshot({path:SHOT+'/_fail.png'}).catch(()=>{}); console.error('頁面錯誤',errors); throw e; }
finally{ await browser.close(); srv.close(); }
