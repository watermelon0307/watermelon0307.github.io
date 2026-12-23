// 鎖屏：真的外殼、真的設定頁、真的雜湊。
// 預設關閉不多載檔案 → 設定（畫兩次、密保）→ 重新整理不鎖、重新打開會鎖 → 錯太多次要等 → 數字密碼與鍵盤 →
// 來電與鬧鐘露得出來、通話縮小後蓋回來 → 離開超過時間、手動上鎖 → 三條忘記的出路都不刪資料 → 檔案載不到也進得去。
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {localBrowser} from './browser-fixture.mjs';
const width=+(process.env.LOCK_WIDTH||390),height=+(process.env.LOCK_HEIGHT||(width>700?1100:844)),tone=process.env.LOCK_TONE||'',shots=process.env.LOCK_SHOTS;
let block=false;
const {browser,context,page:first,base,srv}=await localBrowser({width,height},[],{serve:async(q,r)=>{ if(block&&/lock-screen\.js/.test(q.url)){r.writeHead(503).end();return true;} return false; }});
let page=first;
const errors=[],asked=[];
const watch=p=>{p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>asked.push(r.url()));};watch(page);
const shot=async n=>{if(!shots)return;await mkdir(shots,{recursive:true});await page.waitForTimeout(900);await page.screenshot({path:shots+'/lock-'+n+'-'+width+(height<width?'x'+height:'')+(tone?'-'+tone:'')+'.png'});};
const frame=async p=>(await page.locator('.wos-win[data-page="'+p+'"] iframe').last().elementHandle({timeout:20000})).contentFrame();
const K='warmth.local.screenlock.v1',ST='warmth.local.screenlock.st';
await context.addInitScript(tone=>{
  if(top!==self||location.protocol==='about:')return;
  Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
  if(!sessionStorage.getItem('warmth.intro.session')&&!localStorage.getItem('test.intro'))sessionStorage.setItem('warmth.intro.session','1');
  const o={'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.livewall':'off','warmth.install.hint':'1',yowen_session:JSON.stringify({id:'lock_home',login:'lock',nick:'小雨'})};
  if(tone)o['warmth.ui.tone']=tone;
  for(const [k,v] of Object.entries(o))localStorage.setItem(k,v);
},tone);
const boot=async(p,locked)=>{await p.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  if(locked)await p.locator('#wos-lock .lk-pat,#wos-lock .lk-pin').waitFor({timeout:30000});
  await p.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady&&WarmthOS.visible,null,{timeout:60000});};
/** 在一塊圖案板上照順序畫 */
const draw=async(host,seq)=>{const pts=[];for(const i of seq){const b=await host.locator('.lk-dot').nth(i).boundingBox();pts.push([b.x+b.width/2,b.y+b.height/2]);}
  await page.mouse.move(...pts[0]);await page.mouse.down();for(const p of pts.slice(1))await page.mouse.move(...p,{steps:8});await page.mouse.up();};
const L=()=>page.locator('#wos-lock');
const locked=()=>page.evaluate(()=>document.documentElement.classList.contains('wos-locked'));
const hiddenBelow=()=>page.evaluate(()=>{const l=document.getElementById('wos-layer');return getComputedStyle(l).opacity==='0'&&l.inert;});
/** 鎖著時畫圖案；預設是數字的話先切過去 */
const open=async seq=>{await L().locator('.lk-panel').waitFor();const m=L().locator('[data-m="pat"][aria-pressed="false"]');if(await m.count())await m.click();await draw(L(),seq);};
const gone=()=>page.waitForFunction(()=>!document.getElementById('wos-lock')&&!document.documentElement.classList.contains('wos-locked'));
const PAT=[0,1,2,4,6,7,8],BAD=[0,3,6,7];
try{
  await boot(page);
  assert.ok(!asked.some(u=>/lock-(screen|setup)/.test(u)),'沒開鎖屏不多載檔案');
  assert.equal(await page.evaluate(()=>!!window.WarmthLock),false);
  await page.evaluate(()=>{localStorage.setItem('warmth.notes','{"keep":"MY_NOTE"}');});
  console.log('✓ 預設關閉，一個檔案都不多載');

  // 設定 → 這台裝置與資料 → 鎖屏
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html#device',{}));
  let f=await frame('Settings');
  await f.locator('[data-wos="screenlock"]').click({timeout:20000});
  f=await frame('LockScreen');
  await f.locator('[data-k="start"]').waitFor();
  assert.match(await f.locator('#lsmain').innerText(),/不是資料加密/);assert.match(await f.locator('#lsmain').innerText(),/等 24 小時/);
  assert.equal(await f.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await shot('setup-off');
  await f.locator('[data-k="start"]').click();
  await draw(f,[0,1,2]);await f.getByText('至少連 4 個點',{exact:true}).waitFor();await page.waitForTimeout(1000);
  await shot('setup-draw');
  await draw(f,PAT);await f.getByText('再畫一次').waitFor();
  await draw(f,BAD);await f.getByText('和剛才不一樣').waitFor();await page.waitForTimeout(1000);
  await draw(f,PAT);
  await f.locator('input[name=q]').fill('第一次看海的地方');await f.locator('input[name=a]').fill('Ａ 灣');
  await shot('setup-question');
  await f.locator('form .ls-btn').click();
  await f.locator('[data-k="go"]').waitFor();assert.equal(await page.evaluate(k=>localStorage.getItem(k),K),null,'最後一步之前還沒打開');
  await shot('setup-go');
  await f.locator('[data-k="go"]').click();await f.locator('[data-k="now"]').waitFor();
  const raw=await page.evaluate(k=>localStorage.getItem(k),K);
  assert.ok(raw&&!raw.includes('0-1-2')&&!raw.includes('灣'),'只存雜湊');assert.equal(JSON.parse(raw).pat.i,600000);
  assert.equal(await locked(),false);
  await shot('setup-on');
  console.log('✓ 設定：先說清楚、兩次一樣才算、最後一步才打開，存的只有加鹽雜湊');

  // 加數字密碼（剛剛才設好，不重問）
  await f.locator('[data-k="pin"]').click();
  for(const c of '1234')await page.keyboard.press(c);await page.keyboard.press('Enter');await f.getByText('這組太好猜').waitFor();
  for(const n of [1,2])for(const c of '482913Enter'.match(/\d|Enter/g))await page.keyboard.press(c);
  await f.locator('#lsflow').waitFor({state:'hidden'});
  assert.ok(await page.evaluate(k=>{const r=JSON.parse(localStorage.getItem(k));return r.pin&&r.pat&&r.main==='pin';},K));

  // 重新整理（剛剛還開著）：不鎖。重新打開：鎖
  await page.evaluate(()=>history.replaceState(null,'','?from=intro'));await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthLock?.shell&&window.WarmthOS?.homeReady,null,{timeout:60000});
  assert.equal(await locked(),false,'重新整理不鎖');
  await page.close();page=await context.newPage();page.setDefaultTimeout(12000);watch(page);
  await boot(page,true);
  assert.ok(await locked());assert.ok(await hiddenBelow());
  assert.equal(await L().locator('.lk-pin').count(),1);
  await page.waitForTimeout(1300);await shot('pin');
  await page.keyboard.press('Tab');assert.ok(await page.evaluate(()=>document.getElementById('wos-lock').contains(document.activeElement)),'Tab 只在鎖屏裡');
  await L().locator('.lk-panel').focus();
  for(const c of '482913')await page.keyboard.press(c);await page.keyboard.press('Enter');await gone();
  assert.equal(await page.evaluate(()=>document.getElementById('wos-layer').inert),false);
  console.log('✓ 重新整理不鎖、重新打開就鎖；鍵盤輸入數字解鎖');

  // 控制中心手動上鎖 → 圖案，錯 5 次要等
  await page.evaluate(()=>WarmthNotify.open('c'));await page.locator('[data-a="lock"]').waitFor();await shot('control');await page.locator('[data-a="lock"]').click();
  await L().waitFor();assert.equal(await page.evaluate(()=>WarmthNotify.open('n')),false,'鎖著時拉不開通知中心');
  await L().locator('[data-m="pat"]').click();await shot('pattern');
  { const pts=[];for(const i of PAT.slice(0,5)){const b=await L().locator('.lk-dot').nth(i).boundingBox();pts.push([b.x+b.width/2,b.y+b.height/2]);}
    await page.mouse.move(...pts[0]);await page.mouse.down();for(const p of pts.slice(1))await page.mouse.move(...p,{steps:6});await page.mouse.move(pts[4][0]+30,pts[4][1]+24);await shot('drawing');await page.mouse.up();await L().getByText('不對').waitFor(); }
  for(let i=0;i<4;i++){await page.waitForTimeout(1000);await draw(L(),BAD);await page.waitForFunction(n=>JSON.parse(localStorage.getItem('warmth.local.screenlock.st')||'{}').n===n,i+2);}
  await L().getByText(/後再試/).waitFor();await shot('wait');
  await draw(L(),PAT);await page.waitForTimeout(400);assert.ok(await locked(),'等的時候畫對也不開');
  await page.evaluate(k=>{const s=JSON.parse(localStorage.getItem(k));s.u=Date.now()-1;localStorage.setItem(k,JSON.stringify(s));},ST);
  await L().getByText('畫出你的圖案').waitFor();await draw(L(),PAT);await gone();
  assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'{}').n||0,ST),0);
  console.log('✓ 錯 5 次要等，等完畫對就開，次數清掉');

  // 外殼開著對話框或全螢幕時上鎖：它們在瀏覽器的最上層，要讓開；解開後對話框放回原樣，寫到一半的字還在
  await page.waitForTimeout(600);
  await page.evaluate(()=>{const d=document.createElement('dialog');d.id='t-dlg';d.innerHTML='<input>PRIVATE_DIALOG<button id="t-fs">全螢幕</button>';window.__closed=0;d.onclose=()=>__closed++;document.body.append(d);d.showModal();d.querySelector('input').value='寫到一半';document.getElementById('t-fs').onclick=()=>d.querySelector('input').requestFullscreen();});
  await page.locator('#t-fs').click();await page.waitForFunction(()=>!!document.fullscreenElement);
  await page.evaluate(()=>WarmthOS.screenLock.now());await page.waitForFunction(()=>!document.fullscreenElement);
  assert.equal(await page.evaluate(()=>document.getElementById('t-dlg').matches(':modal')),false,'對話框不能擋住鎖屏');
  await page.evaluate(()=>document.documentElement.classList.replace('wos-on','wos-oncall'));await page.waitForFunction(()=>!document.documentElement.classList.contains('wos-locked'));
  assert.ok(await page.locator('#t-dlg').isHidden(),'通話中還沒解鎖，對話框不能跑出來');await page.evaluate(()=>document.documentElement.classList.replace('wos-oncall','wos-on'));await page.waitForFunction(()=>document.documentElement.classList.contains('wos-locked'));
  // Face ID 還沒回來時照樣能畫；核對圖案的時候按 Face ID，輸入板不能壞掉
  await page.evaluate(k=>{const r=JSON.parse(localStorage.getItem(k));r.bio={id:btoa('x')};localStorage.setItem(k,JSON.stringify(r));navigator.credentials.get=()=>new Promise((_,no)=>setTimeout(()=>no(new Error('cancel')),200));},K);
  await open(PAT);await gone();await page.waitForTimeout(600);
  assert.deepEqual(await page.evaluate(()=>{const d=document.getElementById('t-dlg'),r=[d.matches(':modal'),d.querySelector('input').value,__closed];d.close();d.remove();return r;}),[true,'寫到一半',0]);
  await page.evaluate(()=>WarmthOS.screenLock.now());await L().locator('[data-m="bio"]').waitFor();{const m=L().locator('[data-m="pat"][aria-pressed="false"]');if(await m.count())await m.click();}
  await draw(L(),BAD);await L().locator('[data-m="bio"]').click();await page.waitForTimeout(2200);assert.equal(await L().locator('.lk-pat.off').count(),0,'輸入板不能停在按不動');
  await L().locator('[data-m="bio"]').click();await draw(L(),PAT);await gone();
  await page.evaluate(k=>{const r=JSON.parse(localStorage.getItem(k));delete r.bio;localStorage.setItem(k,JSON.stringify(r));},K);await page.waitForTimeout(600);
  console.log('✓ 對話框、全螢幕不會蓋住鎖屏；系統驗證和圖案同時來也不會卡住');

  // 來電、鬧鐘、求助
  await page.evaluate(()=>WarmthOS.screenLock.now());
  await L().locator('[data-k="help"]').click();assert.ok(await L().locator('.lk-lines a[href^="tel:"]').count()>=4);await shot('help');
  await L().locator('[data-k="close"]').click();
  await page.evaluate(()=>{const d=new Date(),r=YWPhoneAgent.clock.add({h:d.getHours(),m:d.getMinutes(),label:'起床',rep:[]}),k='warmth.clock.alarms.v1',s=JSON.parse(localStorage.getItem(k));s.list.find(x=>x.id===r.alarm.id).at=Date.now()-72e5;localStorage.setItem(k,JSON.stringify(s));});
  await page.locator('.ywp-alarm.on').waitFor({timeout:40000});
  const top=await page.evaluate(()=>{const b=[...document.querySelectorAll('.ywp-alarm button')].map(x=>{const r=x.getBoundingClientRect(),h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return x.contains(h);});return b.length>0&&b.every(Boolean);});assert.ok(top,'鬧鐘按得到');
  await shot('alarm');await page.locator('.ywp-alarm').getByRole('button',{name:'關掉'}).click();await page.locator('.ywp-alarm').waitFor({state:'detached'});
  // 訊息預覽不露出來；來電看得到、接得起來、縮小後鎖屏蓋回來
  await page.evaluate(()=>WarmthIsland.note('PRIVATE_NOTE_TEXT'));await page.waitForTimeout(400);assert.ok(!(await page.locator('#wos-island').innerText()).includes('PRIVATE'));
  await page.evaluate(async()=>{const r=await(await fetch('/api/characters',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'小雪',data:{opening:'你好。',persona:'冷淡但很照顧人。'}})})).json(),c=r.character;const x=await fetch('/api/characters/'+c.id+'/call-me',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});if(!x.ok)throw Error('call '+x.status);});
  const ans=page.locator('#wos-island [data-a="answer"]');await ans.waitFor({timeout:15000});await page.waitForTimeout(500);await shot('call');
  assert.ok(await ans.evaluate(b=>{const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),'接聽鍵按得到');
  { let hit=false;for(let i=0;i<24&&!hit;i++){await page.keyboard.press('Tab');const w=await page.evaluate(()=>{const a=document.activeElement;return a.closest('#wos-island [data-a="answer"]')?'answer':a.closest('#wos-island,#wos-lock')?'in':'out';});assert.notEqual(w,'out');hit=w==='answer';}assert.ok(hit,'鍵盤走得到接聽鍵'); }
  await ans.click();await page.waitForFunction(()=>/^#\/call\//.test(location.hash)&&!document.documentElement.classList.contains('wos-locked'));
  assert.ok(await L().isHidden(),'通話畫面不被擋');await page.waitForTimeout(900);await shot('oncall');
  await page.locator('.wos-pill').click();await page.waitForFunction(()=>document.documentElement.classList.contains('wos-locked'));assert.ok(await L().isVisible());assert.ok(await hiddenBelow(),'縮小通話後還是鎖著');
  await page.evaluate(async()=>{const id=location.hash.split('/')[2];await fetch('/api/calls/'+id+'/end',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});location.hash='#/';});
  console.log('✓ 鎖著時：求助專線、鬧鐘、來電露得出來，訊息內容不露，通話縮小後蓋回來');

  // 離開多久才鎖
  await open(PAT);await gone();
  const away=async(min,ms)=>{await page.evaluate(([k,m])=>{const r=JSON.parse(localStorage.getItem(k));r.away=m;localStorage.setItem(k,JSON.stringify(r));},[K,min]);
    await page.evaluate(ms=>{const now=Date.now;Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));Date.now=()=>now()+ms;Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'));Date.now=now;},ms);await page.waitForTimeout(80);return locked();};
  assert.equal(await away(5,60000),false);assert.equal(await away(-1,864e5),false);assert.equal(await away(5,300001),true);await open(PAT);await gone();
  assert.equal(await away(0,0),true);
  console.log('✓ 離開超過設定的時間才鎖');

  // 忘記：密保 → 只拿掉鎖屏
  await L().locator('[data-k="forgot"]').click();assert.match(await L().locator('.lk-sheet').innerText(),/都不會動/);await shot('forgot');
  await L().locator('[data-k="way-qa"]').click();await L().locator('input[name=a]').fill('北灣');await L().locator('form .lk-btn').click();await L().getByText('答案不對').waitFor();
  await L().locator('input[name=a]').fill(' a  灣 ');await shot('answer');await L().locator('form .lk-btn').click();await L().getByText('鎖屏拿掉了').waitFor();await shot('off');
  const kept=()=>page.evaluate(([k,s])=>[localStorage.getItem(k),localStorage.getItem(s),localStorage.getItem('warmth.notes')],[K,ST]);
  assert.deepEqual(await kept(),[null,null,'{"keep":"MY_NOTE"}']);await L().locator('[data-k="later"]').click();await gone();

  // 忘記：等 24 小時。中間正常解鎖就取消；時間到才打開
  const arm=async()=>{await page.evaluate(([k,v])=>localStorage.setItem(k,v),[K,JSON.stringify({...JSON.parse(raw),qa:undefined})]);await page.evaluate(()=>WarmthOS.screenLock.now());await L().waitFor();};
  await arm();await L().locator('[data-k="forgot"]').click();assert.equal(await L().locator('[data-k="way-qa"]').count(),0);
  await L().locator('[data-k="way-wait"]').click();await L().locator('[data-k="askgo"]').click();await L().getByText(/已申請解除，還要/).waitFor();await shot('asked');
  await open(PAT);await gone();assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'{}').ask||0,ST),0,'正常解鎖就取消申請');
  await page.evaluate(()=>WarmthOS.screenLock.now());await page.evaluate(k=>{const s=JSON.parse(localStorage.getItem(k)||'{}');s.ask=Date.now()-86400000+90000;localStorage.setItem(k,JSON.stringify(s));},ST);
  assert.ok(await page.evaluate(()=>WarmthLock.askLeft()>0));await page.evaluate(k=>{const s=JSON.parse(localStorage.getItem(k));s.ask=Date.now()-86400001;localStorage.setItem(k,JSON.stringify(s));},ST);
  await L().locator('.lk-asked button').click();await L().getByText('鎖屏拿掉了').waitFor();assert.deepEqual(await kept(),[null,null,'{"keep":"MY_NOTE"}']);await L().locator('[data-k="later"]').click();await gone();

  // 忘記：重新驗證帳號。只認開鎖屏時的那個帳號，別人的帳號連登入都不送
  await page.evaluate(()=>{const real=YowenID;window.__logins=[];window.YowenID={...real,mode:'supabase',session:()=>({id:'u1',login:'rain@example.com'}),provider:async()=>({loginPassword:async x=>{__logins.push(x.target);if(x.password!=='right-pass')throw Error('郵箱或密碼不對');return {id:'u1'};}})};});
  await arm();await L().locator('[data-k="forgot"]').click();await L().locator('[data-k="way-acct"]').click();
  await L().locator('input[name=m]').fill('other@example.com');await L().locator('input[name=p]').fill('right-pass');await L().locator('form .lk-btn').click();await L().getByText('這不是開鎖屏時的那個帳號').waitFor();
  await L().locator('input[name=m]').fill('rain@example.com');await L().locator('input[name=p]').fill('nope');await L().locator('form .lk-btn').click();await L().getByText('郵箱或密碼不對').waitFor();await shot('account');
  await L().locator('input[name=p]').fill('right-pass');await L().locator('form .lk-btn').click();await L().getByText('鎖屏拿掉了').waitFor();
  assert.deepEqual(await page.evaluate(()=>__logins),['rain@example.com','rain@example.com']);assert.deepEqual(await kept(),[null,null,'{"keep":"MY_NOTE"}']);await L().locator('[data-k="later"]').click();await gone();
  console.log('✓ 三條忘記的出路都只拿掉鎖屏，資料還在');

  // 直接開單一頁面：回外殼從鎖屏進來
  await arm();const lone=await context.newPage();await lone.goto(base+'/os/Notes.dc.html',{waitUntil:'commit'}).catch(()=>{});await lone.waitForURL(u=>!u.pathname.startsWith('/os/'));await lone.close();await open(PAT);await gone();
  // 開場：鎖著時先不播，解鎖後才播
  await page.evaluate(([k,v])=>{localStorage.setItem(k,v);localStorage.setItem('test.intro','1');localStorage.setItem('warmth.intro.pick','1');},[K,raw]);await page.close();
  page=await context.newPage();page.setDefaultTimeout(12000);watch(page);await page.goto(base+'/index.html?x=1',{waitUntil:'domcontentloaded'});await L().locator('.lk-pat').waitFor({timeout:30000});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady&&WarmthOS.visible,null,{timeout:60000});await page.waitForTimeout(1200);
  assert.equal(await page.locator('.wos-opening.front').count(),0);await open(PAT);await gone();await page.locator('.wos-opening.front').waitFor({state:'attached'});
  await page.evaluate(()=>localStorage.removeItem('test.intro'));await page.close();

  // 鎖屏的檔案載不到：先請人重試，再不行就放行
  block=true;page=await context.newPage();page.setDefaultTimeout(20000);await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.getByText('鎖屏沒有載入').waitFor({timeout:30000});assert.ok(await locked());assert.equal(await page.getByRole('button',{name:'先進去'}).count(),0);await shot('loadfail');
  await page.getByRole('button',{name:'再試一次'}).click();await page.getByRole('button',{name:'先進去'}).click();assert.equal(await locked(),false);
  block=false;assert.ok(await page.evaluate(k=>!!localStorage.getItem(k),K),'設定還在，下次照樣鎖');
  console.log('✓ 開場等解鎖後才播；檔案載不到也不會把人關在外面');
  // Face ID／指紋：用瀏覽器的虛擬驗證器走一遍真的註冊與驗證（要在 localhost，IP 位址不能用）
  await page.close();page=await context.newPage();page.setDefaultTimeout(12000);watch(page);const home=base.replace('127.0.0.1','localhost');
  await context.route(home+'/**',r=>r.continue());
  const cdp=await context.newCDPSession(page);await cdp.send('WebAuthn.enable');
  const {authenticatorId}=await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
  await page.goto(home+'/index.html?from=intro',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.WarmthOS?.homeReady&&WarmthOS.visible,null,{timeout:60000});
  await page.evaluate(([k,v])=>localStorage.setItem(k,v),[K,raw]);await page.evaluate(()=>WarmthOS.nav('LockScreen.html',{}));f=await frame('LockScreen');
  await f.locator('[data-k="bio"]').click();await f.getByText('先確認是你').waitFor();await draw(f,BAD);await f.getByText('不對，再試一次').waitFor();await page.waitForTimeout(1000);await draw(f,PAT);
  await f.getByRole('button',{name:'用這台裝置驗證'}).click();await f.locator('[data-k="bio"][aria-checked="true"]').waitFor();
  await f.locator('[data-k="now"]').click();await L().locator('[data-m="bio"]').waitFor();await shot('bio');
  await cdp.send('WebAuthn.setUserVerified',{authenticatorId,isUserVerified:false});await L().locator('[data-m="bio"]').click();await L().getByText('沒有通過').waitFor();assert.ok(await locked());
  await cdp.send('WebAuthn.setUserVerified',{authenticatorId,isUserVerified:true});await L().locator('[data-m="bio"]').click();await gone();
  // 關掉要先確認；關掉之後鍵都拿掉
  f=await frame('LockScreen');await f.locator('[data-k="off"]').click();if(await f.getByText('先確認是你').count())await draw(f,PAT);await f.locator('[data-k="start"]').waitFor();
  assert.deepEqual(await page.evaluate(([k,s])=>[localStorage.getItem(k),localStorage.getItem(s)],[K,ST]),[null,null]);
  console.log('✓ 系統驗證：註冊、沒通過不開、通過才開；關掉鎖屏全部拿掉');
  assert.deepEqual(errors.filter(e=>!/WebGL|webgl|YowenID/.test(e)),[]);
}catch(e){ console.log('URL',page.url());if(shots)await page.screenshot({path:shots+'/fail.png'}).catch(()=>{});console.log(errors.slice(0,5));throw e;}
finally{await browser.close();srv.close();}
console.log('PASS lock-screen',width);
