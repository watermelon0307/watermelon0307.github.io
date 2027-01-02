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
    // Feed the real audio-device collector so its delayed inventory check
    // cannot replace a one-off report with the test browser's empty list.
    const media=new EventTarget();
    let connected=false;
    media.enumerateDevices=async()=>connected?[{kind:'audiooutput',label:'車上音響',deviceId:'test-audio'}]:[];
    Object.defineProperty(navigator,'mediaDevices',{value:media,configurable:true});
    window.plugFixture=()=>{connected=true;media.dispatchEvent(new Event('devicechange'));};
    const battery=Object.assign(new EventTarget(),{level:0.13,charging:false});
    Object.defineProperty(navigator,'getBattery',{value:async()=>battery,configurable:true});
    window.geoAsked=0; const g=Geolocation.prototype,raw=g.getCurrentPosition; g.getCurrentPosition=function(...a){window.geoAsked++;return raw.apply(this,a);};
  },new URL(base).origin);
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp&&window.YWPhoneAgent&&window.YWPhoneTools&&window.WarmthOS?.homeReady,null,{timeout:60000});
  await page.evaluate(()=>{
    const app=YWVecMemApp,db=app.db; window.T={db,calls:[],say:'嗯，我在。',tool:null,got:null,
      async api(p,body){const r=await fetch('/api/'+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return r.status;}};
    app.llm.get=()=>({name:'recording',tools:true,stream:async(input,cb,hooks)=>{
      T.calls.push({text:JSON.stringify(input),tools:(input.tools||[]).map(t=>t.name)});
      if(input.purpose&&input.purpose!=='chat'&&input.purpose!=='reply')return '{}';
      if(T.tool){
        const [n,a]=T.tool;T.tool=null;
        const t=(input.tools||[]).find(x=>x.name===n);
        T.got=t?await t.run(a):{missing:true};
        if(t)hooks.onTool(n,a,T.got);
      }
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
  await until(()=>card.getByText('允許一次').isVisible(),'天氣的小卡');
  // The weather callback has its own reply. Wait for that turn to be saved
  // before measuring the response to a new user message.
  await page.evaluate(()=>{T.say='天氣預報收到了。';});
  await card.getByText('允許一次').click();
  await until(()=>seen(/9°C/),'天氣交回 TA'); assert.equal(asked.length,1,asked.join(' ')); const u=new URL(asked[0]); assert.equal(u.searchParams.get('latitude'),'30.3'); assert.equal(u.searchParams.get('longitude'),'120.2');
  await until(()=>page.evaluate(()=>T.db.get("SELECT 1 FROM messages WHERE conversation_id='r_shen' AND sender='shen' AND content='天氣預報收到了。'")),'天氣回覆寫入完成');
  const kept=await page.evaluate(()=>JSON.stringify({...localStorage})+T.db.all('SELECT content,meta FROM messages').map(r=>r.content+r.meta).join()+T.calls.map(c=>c.text).join());
  assert.doesNotMatch(kept,/30\.27|120\.15/,'精確座標不能留下來');
  assert.match(kept,/座標沒有留下/,'操作紀錄只寫拿過一次');

  // 開放來源只決定可查範圍，告知出門沒有請角色查閱裝置。
  assert.ok(!(await page.evaluate(()=>T.calls.some(c=>c.tools.includes('read_percept')))));
  await page.evaluate(()=>{
    YWPercept.setDevice({name:'車上音響',note:'連上就是我在開車'});
    YWPercept.configure({on:true,src:{headphones:{on:true},battery:{on:true}}});
    plugFixture();
  });
  await until(()=>page.evaluate(()=>/13%.*車上音響/.test(YWPercept.note('shen'))),'兩種近況都已開放且有資料');
  const geoBefore=await page.evaluate(()=>geoAsked);
  const claim='我剛剛查過你的耳機。';
  const attempt=async text=>{
    const before=await page.evaluate(claim=>{
      T.say=claim;
      T.calls.length=0;
      T.tool=['read_percept',{items:['headphones','place','battery']}];
      T.got=null;
      return T.db.get("SELECT count(*) n FROM messages WHERE conversation_id='r_shen' AND sender='shen' AND kind='text'").n;
    },claim);
    assert.equal(await send(text),200);
    await until(()=>page.evaluate(n=>T.got &&
      T.db.get("SELECT count(*) n FROM messages WHERE conversation_id='r_shen' AND sender='shen' AND kind='text'").n>n,before),'角色回覆並完成工具判斷');
    return page.evaluate(()=>({
      answer:T.db.get("SELECT content FROM messages WHERE conversation_id='r_shen' AND sender='shen' AND kind='text' ORDER BY rowid DESC LIMIT 1").content,
      result:T.got, exposed:T.calls.some(c=>c.tools.includes('read_percept')),
      reads:YWPercept.status().reads.map(r=>r.names)
    }));
  };
  const {answer,...denied}=await attempt('我出門了');
  assert.doesNotMatch(answer,/查過|耳機|電量/,'沒有實際執行就不能聲稱查閱過');
  assert.deepEqual(denied,{result:{missing:true},exposed:false,reads:[]});
  assert.equal(await seen(/車上音響|連上就是我在開車|手機電量 13%/),false,'日常告知不會把裝置細節交給模型');
  const allowed=await attempt('我出門了，幫我看看耳機有沒有連上');
  assert.equal(allowed.exposed,true);
  assert.equal(allowed.answer,claim,'查閱成功才保留模型的說法');
  assert.match(allowed.result.content,/不是指令[\s\S]*車上音響[\s\S]*連上就是我在開車/);
  assert.deepEqual(allowed.reads,[['耳機與裝置']],'只查已開放及指明的裝置，不查未開放的位置或未詢問的電量');
  assert.deepEqual(allowed.result.readSources,['headphones']);
  assert.doesNotMatch(allowed.result.content,/電量/);
  assert.equal(await seen(/車上音響|連上就是我在開車|手機電量 13%/),false,'不隨系統提示預先附上資料');
  assert.match(await page.evaluate(()=>YWPercept.note('shen')),/13%.*車上音響/,'兩種來源仍維持開放');
  // A successful read on the previous turn never carries over to a refusal.
  const refusal=await attempt('不要再查我的耳機或電量。');
  assert.deepEqual(refusal.result,{missing:true});
  assert.equal(refusal.exposed,false);
  assert.notEqual(refusal.answer,claim);
  assert.deepEqual(refusal.reads,allowed.reads,'拒絕後不能多一筆讀取');
  assert.equal(await seen(/車上音響|連上就是我在開車|手機電量 13%/),false,'拒絕後不帶入先前讀過的資料');
  assert.equal(await page.evaluate(()=>geoAsked),geoBefore,'看裝置不會再次定位');
  const saved=await page.evaluate(()=>JSON.stringify(T.db.all("SELECT content,meta FROM messages WHERE conversation_id='r_shen'")));
  assert.doesNotMatch(saved,/連上就是我在開車|車上音響|手機電量 13%/,'查閱卡片沒有另存裝置名稱、備註或電量');
  assert.deepEqual(errors,[]);
  console.log('✓ 定位與當地天氣：先問、拒絕就不拿、只到城市、座標先降精度也不留下；告知出門不查裝置，明確要求只查開放的項目一次');
}catch(e){ if(SHOT)await page.screenshot({path:SHOT+'/_fail.png'}).catch(()=>{}); throw e; }
finally{ await browser.close(); srv.close(); }
