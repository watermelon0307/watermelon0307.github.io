// 芝芝 AI（os/Chizu.html）：每個入口都打得開並回得來、說一句話帶進芝芝、返回一步一步退、夜間一致、舊圖示換成一個
// 跑法：node tools/chizu-test/hub.e2e.mjs（分批同時跑：hub.e2e.mjs 1/2、2/2）
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
const part=process.argv[2]?.split('/').map(Number);
await withAngel(async page=>{
  const frame=async name=>{for (let i=0;i<150;i++) {const f=page.frames().find(x=>x.url().includes('/'+name));if (f) return f;await page.waitForTimeout(100);}throw Error('沒有打開 '+name);};
  const top=()=>page.evaluate(()=>{const f=document.querySelector('.wos-win.top iframe');return f?new URL(f.contentWindow.location.href).pathname.split('/').pop():'';});
  const until=async(want,why)=>{for (let i=0;i<120;i++) {if (await top()===want) return;await page.waitForTimeout(100);}assert.equal(await top(),want,why);};
  await page.evaluate(()=>{localStorage.setItem('warmth.connect.servers',JSON.stringify([{id:'a1',name:'甲',url:'https://a.example/mcp',on:true,tools:[]},{id:'b1',name:'乙',url:'https://b.example/mcp',on:true,err:'過期',tools:[]}]));WarmthOS.nav('Chizu.html');});
  const f=await frame('Chizu.html');await f.waitForSelector('#ch-ask');
  const go=await f.$$eval('[data-go]',l=>l.map(b=>b.dataset.go)),cz=await f.$$eval('[data-cz]',l=>l.map(b=>b.dataset.cz));
  for (const p of ['Workspace.html','Developer.html','Connect.html','GitHub.html','Files.html','AI.html','Flow.html']) assert.ok(go.includes(p),p);
  if (!part||part[0]===1) {
    assert.equal(await f.textContent('[data-live=mcp]'),'已接上 1 個，1 個要重連');
    assert.equal(page.frames().some(x=>x.url().includes('/chizu/index.html')),false,'還沒用到芝芝就不載入');
    for (const u of go) {
      const file=u.split('#')[0];await f.evaluate(h=>WOS.go(h),u);await until(file,u);await page.waitForTimeout(400);
      for (let i=0;i<4&&await top()!=='Chizu.html';i++) {await page.evaluate(()=>WarmthOS.back());await page.waitForTimeout(700);}
      await until('Chizu.html','從 '+u+' 回來');
    }
  }
  if (!part||part[0]===part[1]) {
    // 說一句話：只放進輸入框，不會自己送出
    await f.fill('#ch-ask','幫我排這週');await f.press('#ch-ask','Enter');const c=await frame('chizu/index.html');
    await c.waitForFunction(()=>document.querySelector('.ch textarea')?.value==='幫我排這週');assert.equal(await c.evaluate(()=>document.querySelectorAll('.ch-m, .ch-msg').length),0);
    const back=async()=>{await page.evaluate(()=>WarmthOS.back());await page.waitForTimeout(700);},shut=()=>f.evaluate(()=>document.getElementById('ch-app').hidden);
    await back();assert.equal(await shut(),true,'在進來的那一頁按返回：回到芝芝 AI');assert.equal(await top(),'Chizu.html');
    for (const u of cz) {   // 每個入口都是做好的頁面，沒有「還在熟成」
      await f.evaluate(h=>WOS.chizu.open(h),u);await c.waitForFunction(id=>location.hash.startsWith(id),u.startsWith('#/ai/')?'#/a':u);await page.waitForTimeout(350);
      assert.equal(await c.evaluate(()=>/還在熟成|收起來了/.test(document.querySelector('.sh-pane').textContent)),false,u);
    }
    await f.evaluate(()=>WOS.chizu.open('#/today'));await page.waitForTimeout(500);await c.evaluate(()=>{location.hash='#/notes';});await page.waitForTimeout(500);await c.evaluate(()=>{location.hash='#/tasks';});await page.waitForTimeout(500);
    await back();assert.equal(await c.evaluate(()=>location.hash),'#/notes');await back();assert.equal(await c.evaluate(()=>location.hash),'#/today');assert.equal(await shut(),false);
    await c.click('[aria-label=回餘溫]');await page.waitForTimeout(300);assert.equal(await shut(),true);
    // 夜間：芝芝跟著餘溫
    assert.equal(await c.evaluate(()=>document.documentElement.dataset.mode),'light');await page.evaluate(()=>localStorage.setItem('warmth.ui.tone','night'));await c.waitForFunction(()=>document.documentElement.dataset.mode==='dark');
    // 深連結
    await page.evaluate(()=>WarmthOS.nav('Chizu.html#/tasks'));await page.waitForTimeout(900);assert.equal(await (await frame('Chizu.html')).evaluate(()=>document.getElementById('ch-app').hidden),false);
    // 舊桌面的圖示只留一個新的
    await page.evaluate(()=>{WarmthOS.home();localStorage.setItem('warmth.home.layout',JSON.stringify({v:1,L:{pages:[['workspace','notes','developer']],dock:['chat','connect']},F:{},lib:[],fseq:0}));});
    const home=await frame('Home.dc.html');await home.evaluate(()=>location.reload()).catch(()=>{});await page.waitForTimeout(1500);
    const h=await frame('Home.dc.html');await h.waitForSelector('[data-app=chizu]');
    assert.deepEqual(await h.evaluate(()=>['chizu','workspace','developer','connect'].map(k=>document.querySelectorAll('[data-app='+k+']').length)),[1,0,0,0]);
  }
},{width:390,height:844});
console.log('chizu hub e2e ok');
