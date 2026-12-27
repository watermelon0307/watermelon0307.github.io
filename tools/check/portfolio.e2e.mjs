// 「我的空間」作品集＋「我的」App 的名片：真的 App、真的 SQLite、真的相簿／畫室／筆記／我的 App 資料。
// 挑四種作品 → 排序 → 儲存；預設只有自己；訪客預覽照同一套規則；原件不見或上鎖照實說；名片讀同一份；點回原件。
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {localBrowser} from './browser-fixture.mjs';
const width=+(process.env.WORKS_WIDTH||390),tone=process.env.WORKS_TONE||'';
const {browser,page,base,srv}=await localBrowser({width,height:width>700?1100:844});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const shot=async name=>{if(!process.env.WORKS_SHOTS)return;await mkdir(process.env.WORKS_SHOTS,{recursive:true});await page.waitForTimeout(700);await page.screenshot({path:process.env.WORKS_SHOTS+'/works-'+name+'-'+width+(tone?'-'+tone:'')+'.png'});};
const frame=async p=>(await page.locator('.wos-win[data-page="'+p+'"] iframe').last().elementHandle({timeout:20000})).contentFrame();
const space=()=>page.evaluate(async()=>(await(await fetch('/api/an/space')).json()).space);
const secret='PRIVATE_NOTE_BODY';
try{
  await page.addInitScript(tone=>{
    if(top!==self)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    const o={'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.livewall':'off',
      yowen_session:JSON.stringify({id:'works_home',login:'works',nick:'小雨'})};
    if(tone)o['warmth.ui.tone']=tone;
    for(const [k,v] of Object.entries(o))localStorage.setItem(k,v);
  },tone);
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady&&WarmthOS.visible&&window.YWVecMemApp,null,{timeout:45000});
  const home=await frame('Home');
  await home.evaluate(async secret=>{
    await new Promise((res,rej)=>{const s=document.createElement('script');s.src='album-store.js';s.onload=res;s.onerror=rej;document.head.appendChild(s);});
    const pic=(w,h,f)=>new Promise(r=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);c.toBlob(r,'image/png');});
    const sky=(a,b,c,sun)=>(g,w,h)=>{const l=g.createLinearGradient(0,0,0,h);l.addColorStop(0,a);l.addColorStop(.6,b);l.addColorStop(1,c);g.fillStyle=l;g.fillRect(0,0,w,h);g.fillStyle=sun;g.beginPath();g.arc(w*.66,h*.42,h*.08,0,7);g.fill();g.fillStyle='rgba(20,30,50,.55)';g.beginPath();g.moveTo(0,h);for(let x=0;x<=w;x+=6)g.lineTo(x,h*(.72+.06*Math.sin(x/70)+.03*Math.sin(x/23)));g.lineTo(w,h);g.fill();};
    const A=WarmthAlbum,t=Date.now();
    await A.add(await pic(900,700,sky('#35506f','#e9a27a','#f7d9b0','#fff3d6')),{id:'ph1',note:'傍晚的河堤',at:t-864e5});
    await A.add(await pic(700,900,sky('#8fb7c9','#d6e6e4','#f3efe2','#ffffff')),{id:'ph2',note:'清晨第一班車',at:t-2*864e5});
    await A.add(await pic(800,800,sky('#1e2440','#58508c','#d48aa6','#ffe9f0')),{id:'ph3',note:'TA 畫的夜空',ai:true,at:t-3*864e5});
    await A.add(await pic(500,500,sky('#000','#f00','#f00','#f00')),{id:'phx',note:'PRIVATE_PHOTO',priv:true});
    const thumb=await new Promise(async r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(await pic(360,300,(g,w,h)=>{g.fillStyle='#faf6ec';g.fillRect(0,0,w,h);for(let i=0;i<7;i++){g.strokeStyle=['#c96f5b','#5f86a6','#7ba08a','#e0b25c'][i%4];g.lineWidth=16-i;g.lineCap='round';g.beginPath();g.moveTo(40+i*12,250-i*10);g.bezierCurveTo(100,40+i*22,230,280-i*20,320-i*10,60+i*18);g.stroke();}}));});
    await new Promise((res,rej)=>{const q=indexedDB.open('lumina-art-studio',1);q.onupgradeneeded=()=>{q.result.createObjectStore('meta',{keyPath:'id'});q.result.createObjectStore('data');};q.onerror=rej;q.onsuccess=()=>{const x=q.result.transaction('meta','readwrite');x.objectStore('meta').put({id:'wk1',name:'風經過的樣子',mode:'paint',kind:'illust',w:900,h:750,updated:t,created:t,thumb});x.objectStore('meta').put({id:'wk2',name:'丟掉的',mode:'paint',trash:1,updated:t});x.oncomplete=()=>{q.result.close();res();};};});
    localStorage.setItem('warmth.notes',JSON.stringify({v:2,notes:[{id:'nt1',title:'在雨天寫的一封信',at:t,blocks:[{t:'p',v:'今天的雨下得很慢，像有人在窗外一句一句唸著什麼。'},{t:'p',v:'我把燈調暗，聽了很久。'}]},{id:'nt2',title:'祕密',lock:true,at:t,blocks:[{t:'p',v:secret}]}]}));
    localStorage.setItem('warmth.myapps',JSON.stringify({v:1,list:[{id:'app1',name:'散步計時器',emoji:'🌿',color:'#6FA08C',desc:'記下每一次散步走了多久。',at:t}]}));
  },secret);
  // 沒有登入雲端時也有「我的」帳號；先整理一次 ANGEL.NET，再寫一段簡介
  await page.evaluate(async()=>{ await fetch('/api/an/tick',{method:'POST',headers:{'content-type':'application/json'},body:'{}'}); const s=(await(await fetch('/api/an/space')).json()).space;
    await fetch('/api/an/space',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({rev:s.rev,bio:'喜歡河堤、舊相機和下雨天。',handle:'rainy_walk',interests:['攝影','散步','爵士樂'],cover:{kind:'color',i:2}})}); });

  // 名片：個人主頁最上面、讀同一份
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html#profile',{}));
  let m=await frame('Settings');
  await m.locator('.me-pf').getByText('rainy_walk').waitFor({timeout:20000});
  const first=await m.evaluate(()=>{const c=document.querySelector('.me-pf'),b=c.getBoundingClientRect();return {next:c.getBoundingClientRect().top<document.querySelector('.me-pane[data-pane=profile] .row').getBoundingClientRect().top,h:b.height,w:b.width,text:c.innerText,likes:document.querySelector('.me-pane[data-pane=profile] .row [class=rs]')&&document.querySelector('.me-pane[data-pane=profile]').innerText,over:document.documentElement.scrollWidth>innerWidth};});
  assert.ok(first.next&&first.h>=120&&!first.over,'名片在個人資料上面 '+JSON.stringify(first));assert.match(first.text,/河堤/);assert.match(first.likes,/攝影/);
  await shot('card');
  // 未取得時名片先帶到聊天組合包。從應用中心取得後，回到原本名片再打開作品集。
  await m.locator('.me-pf').getByRole('button').click();
  const market=await frame('Market');
  await market.locator('#mk-talkpack [data-bi="get"]').click();
  await market.locator('#mk-talkpack [data-bi="del"]').waitFor();
  await page.evaluate(()=>WarmthOS.back());
  await page.locator('.wos-win.top[data-page="Settings"] iframe').waitFor();
  m=await frame('Settings');
  await m.locator('.me-pf').getByRole('button').click();
  let f=await frame('Angel');
  await f.locator('[data-blk="works"] [data-op="works"]').waitFor({timeout:20000});
  assert.match(await f.locator('[data-blk="works"]').innerText(),/預設只有你自己看得到/);
  assert.equal(await f.evaluate(()=>!!window.WarmthAlbum||!!AN.works),false,'還沒挑過就不載入相簿和作品集程式');
  await shot('empty');

  // 挑：四個來源；私密、上鎖、丟掉的都不列
  await f.locator('[data-blk="works"] [data-op="works"]').click();
  await f.locator('[data-add="photo"]').click();
  await f.locator('.an-wk-o').first().waitFor();
  assert.deepEqual(await f.locator('.an-wk-o').evaluateAll(a=>a.map(x=>x.dataset.id)),['ph1','ph2','ph3']);
  assert.match(await f.locator('.an-wk-o[data-id="ph3"]').innerText(),/AI 生成/);
  for(const id of ['ph1','ph2','ph3'])await f.locator('.an-wk-o[data-id="'+id+'"]').click();
  assert.match(await f.locator('[data-c]').innerText(),/3 \/ 12/);
  await f.waitForFunction(()=>document.querySelectorAll('.an-wk-o img').length===3);
  await shot('pick');
  await f.locator('[data-ok]').click();
  for(const [k,id,n] of [['paint','wk1',1],['note','nt1',1],['app','app1',1]]){
    await f.locator('[data-add="'+k+'"]').click();await f.locator('.an-wk-o').first().waitFor();
    assert.equal(await f.locator('.an-wk-o').count(),n,k);assert.ok(!(await f.locator('#ansheet').innerText()).includes(secret));
    await f.locator('.an-wk-o[data-id="'+id+'"]').click();await f.locator('[data-ok]').click();
  }
  await f.waitForFunction(()=>/6 \/ 12/.test(document.querySelector('[data-n]')?.textContent)&&!/讀取中/.test(document.querySelector('[data-list]').innerText));
  assert.equal(await f.locator('[data-vis="private"]').getAttribute('aria-checked'),'true','預設只有自己');
  await f.locator('.an-wk-row').nth(3).locator('[data-mv="-1"]').click();   // 畫作往前一格
  const sizes=await f.evaluate(()=>{const b=document.querySelector('#ansheet .an-sh-b');return {small:[...b.querySelectorAll('button')].filter(x=>x.offsetParent&&(x.offsetHeight<40||x.offsetWidth<40)).map(x=>x.outerHTML.slice(0,80)),over:b.scrollWidth>b.clientWidth+1};});
  assert.deepEqual(sizes,{small:[],over:false});
  await shot('edit');
  await f.locator('#ansheet [data-save]').click();
  await f.waitForFunction(()=>document.querySelectorAll('[data-works] .an-wk-t').length===6);
  const want=[['photo','ph1'],['photo','ph2'],['paint','wk1'],['photo','ph3'],['note','nt1'],['app','app1']].map(([k,id])=>({k,id}));
  assert.deepEqual((await space()).works,{vis:'private',items:want});
  await f.waitForFunction(()=>document.querySelectorAll('[data-works] .an-wk-pic img').length===4);
  await f.evaluate(()=>document.querySelector('[data-blk=works]').scrollIntoView({block:'start'}));
  await shot('grid');
  console.log('✓ 挑四種作品、排序、儲存；私密照片、上鎖筆記、廢紙簍的畫都不列');

  // 訪客預覽：只有自己 → 一件都不給；改熟人 → 熟人看得到、公開訪客看不到
  await f.locator('[data-op="preview"]').click();
  await f.locator('[data-wkhid]').waitFor();
  assert.match(await f.locator('[data-wkhid]').innerText(),/6 件是「只有自己」/);assert.equal(await f.locator('.an-wk-t').count(),0);
  await page.evaluate(async()=>{const s=(await(await fetch('/api/an/space')).json()).space;await fetch('/api/an/space',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({rev:s.rev,works:{vis:'friends'}})});});
  await f.locator('[data-op="pv"][data-as="friends"]').click();
  await f.waitForFunction(()=>document.querySelectorAll('[data-works="pv"] .an-wk-t').length===6);
  await f.evaluate(()=>document.querySelector('[data-works]').scrollIntoView({block:'center'}));
  await shot('preview');
  await f.locator('.an-wk-t').first().click();await f.locator('.an-wk-big img').waitFor();
  assert.equal(await f.locator('#ansheet [data-go]').count(),0,'預覽唯讀');
  await f.locator('#ansheet .an-sh-h [data-a="close"]').click();
  await f.locator('[data-op="pv"][data-as="public"]').click();await f.locator('[data-wkhid]').waitFor();
  assert.equal(await f.locator('.an-wk-t').count(),0);
  await f.locator('[data-op="endpv"]').click();
  await f.waitForFunction(()=>document.querySelectorAll('[data-works="own"] .an-wk-t').length===6);
  console.log('✓ 訪客預覽：只有自己不給、熟人看得到、公開訪客看不到，唯讀');

  // 原件上鎖、刪掉：照實說；自己的清單不會默默少掉
  await f.evaluate(async()=>{await WarmthAlbum.patch(['ph2'],p=>{p.priv=true;});localStorage.setItem('warmth.notes',JSON.stringify({v:2,notes:[]}));document.dispatchEvent(new CustomEvent('wos:shown'));});
  await f.waitForFunction(()=>document.querySelectorAll('[data-works="own"] .an-wk-t.gone').length===2);
  assert.match(await f.locator('.an-wk-t.gone').first().innerText(),/上鎖/);assert.match(await f.locator('.an-wk-t.gone').last().innerText(),/不在這台裝置/);
  assert.equal((await space()).works.items.length,6);
  await shot('gone');

  // 點回原件：相簿直接打開那一張
  await f.locator('.an-wk-t[data-w="0"]').click();await f.locator('#ansheet [data-go]').click();
  const al=await frame('Album');await al.locator('.vw img[data-vi="ph1"]').waitFor({timeout:20000});
  console.log('✓ 原件上鎖、刪掉照實說；點回相簿直接看那一張');
  // 名片的件數跟著同一份
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html#profile',{}));
  m=await frame('Settings');await m.waitForFunction(()=>/6 件作品/.test(document.querySelector('.me-pf')?.innerText||''),null,{timeout:8000});await shot('card-works');
  console.log('✓ 名片讀同一份');
  assert.deepEqual(errors,[]);
  console.log('PASS portfolio '+width+(tone?' '+tone:''));
}catch(e){if(process.env.WORKS_SHOTS)await page.screenshot({path:process.env.WORKS_SHOTS+'/works-fail-'+width+'.png'}).catch(()=>{});throw e;}
finally{await browser.close();srv.close?.();}
