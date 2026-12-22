#!/usr/bin/env node
/* 密碼日記本（os/Diary.dc.html）：真的 App、拋棄式資料、只連本機
   PLAYWRIGHT_MODULE=… node tools/check/diary-vault.e2e.mjs
   SHOTS=資料夾 另存截圖；SIZE=ipad 平板、SIZE=small 320 寬；TONE=night 夜色 */
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {withAngel} from './angel-fixture.mjs';
const ipad=process.env.SIZE==='ipad',tone=process.env.TONE||'mist',dir=process.env.SHOTS;
if(dir)mkdirSync(dir,{recursive:true});
const SECRET='沒有人知道的那句話';
await withAngel(async page=>{
  await page.evaluate(([tone,secret])=>{
    localStorage.setItem('warmth.ui.tone',tone);
    const app=YWVecMemApp,db=app.db;db.setSetting('user',{...db.getSetting('user',{}),onboarded:true,nickname:'小滿',adult:true});
    const pg=(id,t)=>({id,paper:'washi',rule:'line',pp:{},items:[{id:id+'k',k:'ink',strokes:[]},{id:id+'t',k:'text',x:170,y:120,w:260,h:80,s:1,r:0,t,fs:16,c:'#333',font:'inherit'}]});
    localStorage.setItem('warmth.diary',JSON.stringify({v:1,moods:{},favs:[],assets:[],sampleV:1,cfg:{},books:[
      {id:'old',title:'舊的私人手帳',sub:'',theme:'jirai',cat:'私人手帳',charm:'cross',ribbon:'#f59',bind:'ring',priv:true,pin:'0427',pg:0,created:1,opened:1,versions:[],pages:[pg('p1','舊的內容')]},
      {id:'pub',title:'日常',sub:'',theme:'strawberry',cat:'生活日記',charm:'berry',ribbon:'#f59',bind:'ring',priv:false,pin:'',pg:0,created:1,opened:1,versions:[],pages:[pg('p2','公開的內容')]}]}));
  },[tone,SECRET]);
  await page.evaluate(()=>WarmthOS.nav('Diary.dc.html'));
  let d;for(let i=0;i<100&&!(d=page.frames().find(x=>x.url().includes('/Diary.dc.html')));i++)await page.waitForTimeout(100);
  await d.waitForFunction(()=>window.WOS?.instance?.()?.newVault);
  const disk=()=>d.evaluate(()=>localStorage.getItem('warmth.diary')),st=()=>d.evaluate(()=>{const s=WOS.instance().state;return{view:s.view,sheet:s.sheet,bid:s.bid,toast:s.toast};});
  const shot=async n=>{if(dir){await page.waitForTimeout(900);await page.screenshot({path:dir+'/'+n+(ipad?'-ipad':process.env.SIZE==='small'?'-small':'')+(tone==='night'?'-night':'')+'.png'});}};
  const pad=async p=>{for(const c of p)await d.locator('.pad button',{hasText:new RegExp('^'+c+'$')}).click();};
  const book=t=>d.locator('.slot',{hasText:t});
  const saved=()=>d.waitForFunction(()=>WOS.instance().state.saved==='saved'&&!WOS.instance()._svBusy);

  // 1) 舊的明文密碼換成雜湊，照樣開得了
  await d.waitForFunction(()=>{const b=JSON.parse(localStorage.getItem('warmth.diary')).books.find(x=>x.id==='old');return b.pin===''&&b.pinh;});
  assert.ok(!(await disk()).includes('0427'),'舊密碼不再明文存');
  await book('舊的私人手帳').locator('.bk3').click();
  await pad('1111');await d.waitForFunction(()=>WOS.instance().state.toast==='密碼不對');await d.waitForFunction(()=>!WOS.instance().state.pin);
  await pad('0427');
  await d.waitForFunction(()=>WOS.instance().state.view==='book'&&WOS.instance().state.bid==='old');
  await d.getByRole('alertdialog').getByText('4 位數密碼').waitFor();
  await d.getByRole('alertdialog').getByRole('button',{name:'去設定'}).click();
  await d.getByRole('dialog',{name:'封面工作室'}).waitFor();
  // 2) 升級成 6 位數加密
  const p1=d.getByLabel('6 位數密碼',{exact:true}),p2=d.getByLabel('再輸入一次密碼'),save=d.getByRole('button',{name:'儲存',exact:true});
  const toast=t=>d.waitForFunction(t=>String(WOS.instance().state.toast||'').includes(t),t);
  await p1.fill('123456');await p2.fill('123456');await save.click();await toast('太好猜');
  await p1.fill('483920');await p2.fill('483921');await save.click();await toast('不一樣');
  await p2.fill('483920');await save.click();await toast('救不回來');
  await d.getByRole('checkbox',{name:'我知道忘記密碼就救不回來'}).click();await save.click();
  await d.getByRole('alertdialog').getByText('已經加密').waitFor();
  await d.getByRole('alertdialog').getByRole('button',{name:'知道了'}).click();
  let j=JSON.parse(await disk()),o=j.books.find(x=>x.id==='old');
  assert.ok(o.vault&&!o.pinh&&o.pin===''&&o.pages.length===0&&o.np===1);
  assert.ok(!(await disk()).includes('舊的內容'));assert.ok((await disk()).includes('公開的內容'));
  await d.getByRole('button',{name:'回到書架'}).click();
  await d.waitForFunction(()=>!Object.keys(WOS.instance()._vk).length);
  // 3) 新的密碼日記本
  await d.getByRole('button',{name:/新的密碼日記本/}).click();
  await shot('xi4-new-top');
  await d.getByLabel('書名').fill('只給自己');
  await p1.fill('704182');await p2.fill('704182');await d.getByRole('checkbox',{name:/救不回來/}).click();
  await d.getByRole('checkbox',{name:/救不回來/}).evaluate(e=>e.scrollIntoView({block:'end'}));
  await shot('xi4-new');
  await save.click();
  await d.waitForFunction(()=>WOS.instance().state.view==='book'&&WOS.instance().vaultOpen());
  assert.equal(await d.evaluate(()=>document.documentElement.hasAttribute('data-yw-private')),true);
  assert.equal(await d.evaluate(()=>WOS.instance().state.kbc.learn),false,'鍵盤不學裡面的字');
  await d.evaluate(secret=>{const i=WOS.instance(),t=i.page().items.filter(x=>x.k==='text').pop();i.editText(t.id);i.setState({kb:Object.assign({},i.state.kb,{native:true,on:false})});},SECRET);
  await d.locator('#kbnat').fill(SECRET+'。'+'今天走了很遠的路。'.repeat(8));
  await shot('xi4-write');
  await d.evaluate(()=>WOS.instance().doneText());
  await d.waitForTimeout(800);await saved();
  assert.ok(!(await disk()).includes(SECRET.slice(0,6)));
  await shot('xi4-page');
  assert.ok(!(await d.evaluate(()=>JSON.stringify(Object.assign({},localStorage)))).includes(SECRET.slice(0,6)),'整個 localStorage 都沒有');
  assert.ok(!(await page.evaluate(()=>JSON.stringify(sim.calls||[]))).includes(SECRET.slice(0,6)));
  // 匯出前講清楚沒有加密
  await d.getByRole('button',{name:'手帳選項'}).click();await d.getByRole('button',{name:'匯出與備份'}).click();
  await d.getByRole('dialog',{name:'匯出與備份'}).getByText('沒有加密').waitFor();
  await d.evaluate(()=>WOS.instance().setState({sheet:''}));
  // 4) 鎖上、錯的密碼、重新打開 App 後還在
  await d.getByRole('button',{name:'手帳選項'}).click();await d.getByRole('button',{name:'現在鎖上'}).click();
  await d.waitForFunction(()=>WOS.instance().state.view==='shelf'&&!Object.keys(WOS.instance()._vk).length);
  const mem=await d.evaluate(()=>{const i=WOS.instance();return JSON.stringify({b:i.state.data,h:i.state.hist,f:i.state.fut,t:i.state.txt});});
  assert.ok(!mem.includes(SECRET.slice(0,6)),'鎖上後記憶體裡也清掉');
  assert.equal(await d.evaluate(()=>WOS.instance().state.kbc.learn!==false),true);
  await shot('xi4-shelf');
  await d.evaluate(()=>location.reload());await page.waitForTimeout(500);
  await d.waitForFunction(()=>window.WOS?.instance?.()?.newVault);
  await book('只給自己').getByRole('button',{name:'選項'}).click();
  assert.equal(await d.getByRole('button',{name:'複製這本手帳'}).count(),0,'鎖著不能複製');
  await d.locator('.sheet').getByRole('button',{name:'打開'}).click();
  await d.locator('.pin i').nth(5).waitFor();
  await pad('111');await shot('xi4-pin');await pad('222');await toast('密碼不對');await d.waitForFunction(()=>!WOS.instance().state.pin);
  await pad('704182');
  await d.waitForFunction(()=>WOS.instance().state.view==='book');
  assert.match(await d.evaluate(()=>JSON.stringify(WOS.instance().page())),new RegExp(SECRET));
  // 5) 存進去失敗（空間不夠）：換密碼退回原本，不會壞
  const before=await disk();
  await d.evaluate(()=>{Storage.prototype.__s=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='warmth.diary')throw new DOMException('x','QuotaExceededError');return this.__s(k,v);};});
  await d.evaluate(async()=>{const i=WOS.instance();i.setState({cv:Object.assign(i.coverDraft(i.state.bid),{chg:true,p1:'918273',p2:'918273',ack:true}),sheet:'cover'});await new Promise(r=>setTimeout(r,60));await i.saveCover();});
  await toast('沒有改成');
  await d.evaluate(()=>{Storage.prototype.setItem=Storage.prototype.__s;});
  assert.equal(await disk(),before);
  // 6) 取消密碼：內容回到一般手帳
  await d.evaluate(async()=>{const i=WOS.instance();i.setState({cv:Object.assign(i.coverDraft(i.state.bid),{priv:false}),sheet:'cover'});await new Promise(r=>setTimeout(r,60));await i.saveCover();});
  await saved();j=JSON.parse(await disk());o=j.books.find(x=>x.title==='只給自己');
  assert.ok(!o.vault&&!o.priv&&JSON.stringify(o.pages).includes(SECRET));
  // 7) 升級過的舊手帳，用新密碼開得了、內容還在
  await d.getByRole('button',{name:'回到書架'}).click();
  await d.waitForFunction(()=>WOS.instance().state.view==='shelf');
  await book('舊的私人手帳').locator('.bk3').click();await pad('483920');
  await d.waitForFunction(()=>WOS.instance().state.view==='book');
  assert.match(await d.evaluate(()=>JSON.stringify(WOS.instance().page())),/舊的內容/);
  // 8) 離開超過一分鐘就鎖
  await d.evaluate(()=>{const i=WOS.instance();i.onHide(true);i._hidAt-=61000;i.onHide(false);});
  await d.waitForFunction(()=>WOS.instance().state.view==='shelf'&&!Object.keys(WOS.instance()._vk).length);
  assert.equal(await d.evaluate(()=>document.documentElement.hasAttribute('data-yw-private')),false);
  // 9) 在書架上解開來改密碼，放著超過一分鐘自動鎖上：設定那張單子要一起收掉，再存也不能把內容換成空的
  await d.waitForFunction(()=>!WOS.instance()._locking);
  await book('舊的私人手帳').getByRole('button',{name:'選項'}).click();await d.getByRole('button',{name:'編輯封面與密碼'}).click();
  await pad('483920');await d.getByRole('dialog',{name:'封面工作室'}).waitFor();
  const kept=await disk();
  for(const patch of [{chg:true,p1:'918273',p2:'918273',ack:true},{priv:false}]){
    const stale=await d.evaluate(patch=>Object.assign(WOS.instance().coverDraft('old'),patch),patch);
    await d.evaluate(()=>{const i=WOS.instance();i.onHide(true);i._hidAt=Date.now()-61000;i.onHide(false);});
    await d.waitForFunction(()=>!Object.keys(WOS.instance()._vk).length&&!WOS.instance()._locking);
    assert.equal((await st()).sheet,'','鎖上時設定也收掉');
    await d.evaluate(async cv=>{const i=WOS.instance();i.setState({cv,sheet:'cover'});await new Promise(r=>setTimeout(r,60));await i.saveCover();},stale);
    await d.waitForTimeout(900);
    const now=JSON.parse(await disk()).books.find(x=>x.id==='old'),was=JSON.parse(kept).books.find(x=>x.id==='old');
    assert.deepEqual(now.vault,was.vault,'鎖著的時候不能換密碼或取消密碼');assert.equal(now.np,1);
    await d.evaluate(()=>WOS.instance().setState({sheet:'',cv:null}));
  }
  // 10) 開著的時候換了帳號：金鑰丟掉，解開的內容也不能再寫回去
  await book('舊的私人手帳').locator('.bk3').click();await pad('483920');await d.waitForFunction(()=>WOS.instance().state.view==='book');
  await d.evaluate(()=>{WOS.instance()._vk={};return WOS.instance().flush();});
  assert.ok(!(await disk()).includes('舊的內容'));assert.ok(JSON.parse(await disk()).books.find(x=>x.id==='old').vault);
  console.log('diary-vault e2e: OK '+tone+(ipad?' ipad':' phone'));
},ipad?{width:820,height:1180}:process.env.SIZE==='small'?{width:320,height:640}:{width:390,height:844});
