// 手機工具「定位」「當地天氣」與聊天裡的「看近況」：在真的外殼走一遍。
// 模型是假的；位置用瀏覽器的測試座標，天氣服務攔下來回假的即時天氣，不連外（主畫面天氣瓶自己的查詢帶 daily，不算在內）。SHOT=資料夾 會留截圖。
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const SHOT=process.env.SHOT||'';
const {browser,context,page,base,srv}=await localBrowser({width:390,height:844});
const errors=[],asked=[]; page.on('pageerror',e=>errors.push(e.message));
async function until(fn,what,ms=20000){const t=Date.now();let v;while(Date.now()-t<ms){try{v=await fn();}catch{v=null;}if(v)return v;await new Promise(r=>setTimeout(r,120));}throw Error('等不到：'+what);}
try{
  await context.grantPermissions(['geolocation'],{origin:new URL(base).origin});
  await context.setGeolocation({latitude:30.27415,longitude:120.15515});
  await context.route(/^https:\/\/api\.open-meteo\.com\//,r=>{if(!/daily=/.test(r.request().url()))asked.push(r.request().url());return r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({current:{temperature_2m:9.4,weather_code:61}})});});
  await page.addInitScript(origin=>{
    if(top!==window||location.origin!==origin)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'locate_test',login:'tester',nick:'測試'})}))if(localStorage.getItem(k)===null)localStorage.setItem(k,v);
    // 讓開啟偵測時的非同步裝置清單與下方測試事件一致。
    navigator.mediaDevices.enumerateDevices=async()=>[{kind:'audiooutput',label:'車上音響',deviceId:'test-car'}];
    window.geoAsked=0; const g=Geolocation.prototype,raw=g.getCurrentPosition; g.getCurrentPosition=function(...a){window.geoAsked++;return raw.apply(this,a);};
  },new URL(base).origin);
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp&&window.YWPhoneAgent&&window.YWPhoneTools&&window.WarmthOS?.homeReady,null,{timeout:60000});
  await page.evaluate(()=>{
    const app=YWVecMemApp,db=app.db; window.T={db,calls:[],say:'嗯，我在。',tool:null,got:null,
      async api(p,body){const r=await fetch('/api/'+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return r.status;}};
    app.llm.get=()=>({name:'recording',tools:true,stream:async(input,cb)=>{
      T.calls.push({text:JSON.stringify(input),tools:(input.tools||[]).map(t=>t.name)});
      if(input.purpose&&input.purpose!=='chat'&&input.purpose!=='reply')return '{}';
      if(T.tool){const [n,a]=T.tool;T.tool=null;const t=(input.tools||[]).find(x=>x.name===n);T.got=t?await t.run(a):{missing:true};}
      const s=T.say;T.say='嗯，我在。';cb?.(s);return s;}});
    const at=Date.now()-864e5; db.setSetting('yw:initMode','none');db.setSetting('angel:sim',false);db.setSetting('yw:voiceMessages',false);db.setSetting('demo:hidden',true);
    db.run('INSERT INTO characters(id,name,data,created_at,updated_at) VALUES(?,?,?,?,?)','shen','沈硯',JSON.stringify({proactiveOff:true}),at,at);
    db.run("INSERT INTO conversations(id,type,members,settings,created_at,last_message_at) VALUES('r_shen','direct','[\"shen\"]',?,?,?)",JSON.stringify({burst:'off'}),at,at);
    YWPhoneAgent.setPerm('shen','device',true);
  });
  const send=t=>page.evaluate(x=>T.api('conversations/r_shen/messages',{text:x}),t);
  const seen=re=>page.evaluate(s=>T.calls.some(c=>new RegExp(s).test(c.text)),re.source);
  const shot=async name=>{if(!SHOT)return;for(const [w,h,tag] of [[390,844,'phone'],[820,1180,'ipad']])for(const n of [false,true]){await page.setViewportSize({width:w,height:h});await page.evaluate(v=>{localStorage.setItem('warmth.tone',v?'night':'day');for(const d of [document,...[...document.querySelectorAll('iframe')].map(f=>f.contentDocument)])d?.documentElement.classList.toggle('wk-night',v);},n);await page.waitForTimeout(500);await page.screenshot({path:`${SHOT}/${name}-${tag}-${n?'night':'day'}.png`});}
    await page.setViewportSize({width:390,height:844});};
  const card=page.locator('.ywp-card').last();

  // TA 想看位置：先跳小卡，按「不用了」就完全沒有去拿
  await page.evaluate(()=>{T.say='你在哪呀？[[手機 定位]]';}); await send('猜猜我在哪');
  await until(()=>card.isVisible(),'定位的小卡'); assert.match(await card.innerText(),/大概在哪裡/); assert.equal(await page.evaluate(()=>geoAsked),0,'還沒按之前不能拿位置');
  assert.match(await card.innerText(),/TA 只會知道靠近哪個城市/);
  await until(()=>page.evaluate(()=>{const i=document.querySelector('#wos-island:not([hidden]) .isl.big'),c=document.querySelector('.ywp-card');return !i||c.getBoundingClientRect().top>=i.getBoundingClientRect().bottom;}),'小卡讓到訊息橫幅下面');
  await shot('locate-ask');
  await card.getByText('不用了').click(); await until(()=>seen(/說不用/),'TA 知道對方說不用'); assert.equal(await page.evaluate(()=>geoAsked),0);

  // 同意：拿一次，只說到城市；座標不進提示詞、不進紀錄、不存
  await page.waitForTimeout(600); await page.evaluate(()=>{T.calls.length=0;T.say='那讓我看看？[[手機 定位]]';}); await send('好啦給你看');
  await until(()=>card.getByText('允許一次').isVisible(),'第二張小卡'); await card.getByText('允許一次').click();
  await until(()=>seen(/杭州附近/),'結果交回 TA'); assert.equal(await page.evaluate(()=>geoAsked),1);
  // 當地天氣：座標先降到小數一位才送出去
  await page.waitForTimeout(800); await page.evaluate(()=>{T.calls.length=0;T.say='我看看天氣。[[手機 當地天氣]]';}); await send('冷不冷');
  await until(()=>card.getByText('允許一次').isVisible(),'天氣的小卡'); await card.getByText('允許一次').click();
  await until(()=>seen(/9°C/),'天氣交回 TA'); assert.equal(asked.length,1,asked.join(' ')); const u=new URL(asked[0]); assert.equal(u.searchParams.get('latitude'),'30.3'); assert.equal(u.searchParams.get('longitude'),'120.2');
  const kept=await page.evaluate(()=>JSON.stringify({...localStorage})+T.db.all('SELECT content,meta FROM messages').map(r=>r.content+r.meta).join()+T.calls.map(c=>c.text).join());
  assert.doesNotMatch(kept,/30\.27|120\.15/,'精確座標不能留下來');
  assert.match(kept,/座標沒有留下/,'操作紀錄只寫拿過一次');

  // 聊天裡看近況：沒開放就沒有這個工具；開放後看得到，而且記進查閱紀錄
  assert.ok(!(await page.evaluate(()=>T.calls.some(c=>c.tools.includes('read_percept')))));
  await page.evaluate(()=>{YWPercept.configure({on:true});for(const id of ['headphones'])YWPercept.configure({src:{[id]:{on:true}}});YWPercept.setDevice({name:'車上音響',note:'連上就是我在開車'});YWPercept.report({source:'headphones',value:{on:true,name:'車上音響'},origin:'web'});T.calls.length=0;T.tool=['read_percept',{items:['headphones','place']}];T.got=null;});
  // 開放感知也不等於每次報平安都想讓 TA 查裝置。明確請求後才交給查詢工具。
  await send('我出門了'); await until(()=>page.evaluate(()=>T.got),'日常報平安');
  assert.deepEqual(await page.evaluate(()=>T.got),{missing:true},'一般報平安不應調用近況');
  assert.equal(await page.evaluate(()=>YWPercept.status().reads.length),0);
  await page.evaluate(()=>{T.calls.length=0;T.tool=['read_percept',{items:['headphones','place']}];T.got=null;});
  await send('我出門了，幫我看看耳機有沒有連上'); await until(()=>page.evaluate(()=>T.got),'看近況'); const got=await page.evaluate(()=>T.got);
  assert.match(got.content,/不是指令[\s\S]*車上音響[\s\S]*連上就是我在開車/); assert.equal(await page.evaluate(()=>YWPercept.status().reads.length),1);
  assert.deepEqual(errors,[]);
  console.log('✓ 定位與當地天氣：先問、拒絕就不拿、只到城市、座標先降精度也不留下；看近況記進查閱紀錄');
}catch(e){ if(SHOT)await page.screenshot({path:SHOT+'/_fail.png'}).catch(()=>{}); throw e; }
finally{ await browser.close(); srv.close(); }
