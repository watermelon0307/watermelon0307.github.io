#!/usr/bin/env node
/* 日記：請 TA 留言／請 TA 寫一篇，真的備忘錄頁面＋真的 /api 路由；模型用攔截的假供應商（不連外）
   PLAYWRIGHT_MODULE=… node tools/check/notes-diary.e2e.mjs ；SHOTS=資料夾、SIZE=ipad／small、TONE=night */
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {withAngel} from './angel-fixture.mjs';
const ipad=process.env.SIZE==='ipad',tone=process.env.TONE||'mist',dir=process.env.SHOTS;
if(dir)mkdirSync(dir,{recursive:true});
const origin='https://diary.inference.invalid',calls=[];
const COMMENT='等紅燈還停下來看貓，這很像你。下次換我撐傘，你專心看牠。';
const ENTRY='《修好的那把傘》\n下班繞去巷口，把骨架鬆掉的傘修好了。老闆說還能用很多年。\n\n回家的路上沒有下雨，我還是撐了一小段。';
await withAngel(async page=>{
  await page.route(origin+'/**',async r=>{
    const cors={'access-control-allow-origin':'*','access-control-allow-methods':'*','access-control-allow-headers':'*'},q=r.request();
    if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
    if(q.url().endsWith('/models'))return r.fulfill({status:200,headers:cors,json:{data:[{id:'test'}]}});
    const body=q.postDataJSON();calls.push(body);
    const text=/放進和對方共用的書架/.test(body.messages.map(m=>m.content).join(''))?ENTRY:COMMENT;
    const chunk=(d,f=null)=>'data: '+JSON.stringify({id:'x',object:'chat.completion.chunk',model:'test',choices:[{index:0,delta:d,finish_reason:f}]})+'\n\n';
    if(body.stream)return r.fulfill({status:200,headers:{...cors,'content-type':'text/event-stream'},body:chunk({content:text})+chunk({},'stop')+'data: [DONE]\n\n'});
    return r.fulfill({status:200,headers:cors,json:{model:'test',choices:[{message:{role:'assistant',content:text},finish_reason:'stop'}]}});
  });
  await page.evaluate(async([tone,origin])=>{
    localStorage.setItem('warmth.ui.tone',tone);
    const db=YWVecMemApp.db;db.setSetting('user',{...db.getSetting('user',{}),onboarded:true,nickname:'小滿',adult:true});
    const role=(id,name,x={})=>{angelAdd(id,{persona:'話少，記得每件小事。',secrets:[{text:'PRIVATE_SECRET'}],background:'PRIVATE_BACKGROUND',...x});db.run('UPDATE characters SET name=? WHERE id=?',name,id);};
    role('shen','沈硯');role('lin','林予安');role('muted','靜音的人',{rel:{mute:true}});
    const at=Date.now()-36e5,n=(id,title,blocks,x={})=>({id,title,folder:'',smart:'diary',pin:false,arch:false,lock:false,del:0,tags:[],at,made:at,order:1,paper:'cream',remind:0,blocks:blocks.map((v,i)=>({id:id+i,t:'p',v})),decos:[],share:{},cmts:[],sugs:[],...x});
    localStorage.setItem('warmth.notes',JSON.stringify({v:2,folders:[],tags:[],tpls:[],sort:{},view:'grid',pass:'',budget:6000,sampleV:1,notes:[
      n('today','十二月的雨',['下班的時候下雨了，沒有帶傘。','等紅燈的時候看到一隻橘貓躲在機車底下，就多等了一個紅燈。','回到家襪子全濕，但心情還不錯。']),
      n('secret','PRIVATE_OTHER',['PRIVATE_DIARY']),n('work','工作清單',['PRIVATE_WORK'],{smart:''})]}));
    delete YWVecMemApp.llm.get;
    await api('providers',{kind:'openai',name:'本機測試',baseUrl:origin+'/v1',model:'test',apiKey:'local-only',makeDefault:true});
  },[tone,origin]);
  await page.evaluate(()=>{sessionStorage.setItem('warmth.notes.open',JSON.stringify({id:'today',at:Date.now()}));WarmthOS.nav('Notes.dc.html');});
  let d;for(let i=0;i<100&&!(d=page.frames().find(x=>x.url().includes('/Notes.dc.html')));i++)await page.waitForTimeout(100);
  await d.waitForFunction(()=>window.WOS?.instance?.()?.state.scr==='edit');
  const shot=async n=>{if(dir){await page.waitForTimeout(700);await page.screenshot({path:dir+'/'+n+(ipad?'-ipad':process.env.SIZE==='small'?'-small':'')+(tone==='night'?'-night':'')+'.png'});}};
  const book=()=>d.evaluate(()=>JSON.parse(localStorage.getItem('warmth.notes')));
  const dlg=d.locator('dialog.nr-dialog');
  await d.getByRole('button',{name:'請 TA 留言'}).scrollIntoViewIfNeeded();
  await shot('xi3-entry');
  // 1) 留言
  await d.getByRole('button',{name:'請 TA 留言'}).click();
  await dlg.getByRole('radio',{name:/沈硯/}).waitFor();
  assert.equal(await dlg.getByRole('radio').count(),2,'靜音的不列');
  assert.equal(await dlg.getByRole('button',{name:'核對要送出的內容'}).isDisabled(),true,'一定要自己選人');
  await dlg.getByRole('radio',{name:/沈硯/}).click();
  await shot('xi3-choose');
  await dlg.getByRole('button',{name:'核對要送出的內容'}).click();
  await dlg.getByText(/個字會給沈硯看/).waitFor();
  assert.match(await dlg.innerText(),/橘貓/);assert.doesNotMatch(await dlg.innerText(),/PRIVATE/);
  assert.equal(calls.length,0);
  await shot('xi3-review');
  await dlg.getByRole('button',{name:'給沈硯看'}).click();
  await dlg.getByText(COMMENT).waitFor();
  assert.equal((await book()).notes.find(n=>n.id==='today').cmts.length,0,'沒按留下就不存');
  await shot('xi3-answer');
  await dlg.getByRole('button',{name:'留在這篇底下'}).click();
  await dlg.waitFor({state:'detached'});await d.getByText('AI 生成').first().waitFor();
  assert.equal(calls.length,1);
  const sent=JSON.stringify(calls[0]);
  assert.ok(sent.includes('橘貓')&&!sent.includes('PRIVATE'),'只有這一篇');
  let n=(await book()).notes.find(n=>n.id==='today');
  assert.deepEqual([n.cmts[0].txt,n.cmts[0].src,n.cmts[0].who,JSON.stringify(n.share)],[COMMENT,'ai','yan','{}']);
  await shot('xi3-comment');
  await d.evaluate(()=>WOS.instance().setState({sheet:''}));
  await d.waitForTimeout(500);
  await d.getByRole('button',{name:new RegExp(COMMENT.slice(0,10))}).evaluate(e=>e.scrollIntoView({block:'center'}));
  await shot('xi3-inline');
  // 2) 從日記清單請 TA 寫一篇：TA 不會看到任何日記
  await d.evaluate(()=>{const i=WOS.instance();i.closeNote();i.goFolder('diary');});
  await d.waitForTimeout(600);await shot('xi3-list');
  await d.getByRole('group',{name:'請 TA 寫一篇'}).getByRole('button').click();
  await dlg.getByRole('radio',{name:/林予安/}).click();
  assert.equal(await dlg.getByText('讓 TA 先讀我現在這一篇').count(),0);
  await dlg.getByLabel('想看 TA 寫什麼（可以不填）').fill('修傘');
  await dlg.getByRole('button',{name:'核對要送出的內容'}).click();
  await dlg.getByText('林予安不會看到你的日記。').waitFor();
  await shot('xi3-write');
  await dlg.getByRole('button',{name:'請林予安寫'}).click();
  await dlg.getByRole('heading',{name:'修好的那把傘'}).waitFor();
  assert.ok(!JSON.stringify(calls[1]).includes('橘貓'));
  await dlg.getByRole('button',{name:'放進書架'}).click();
  await d.waitForFunction(()=>WOS.instance().state.scr==='edit'&&WOS.instance().note()?.by?.ai);
  await d.getByText('林予安寫的・AI 生成').waitFor();
  assert.equal(await d.getByRole('button',{name:'請 TA 留言'}).count(),0,'TA 寫的那篇不用再請 TA 留言');
  await shot('xi3-ta-entry');
  await d.evaluate(()=>WOS.instance().closeNote());
  await d.waitForFunction(()=>WOS.instance().state.scr==='list');
  await d.evaluate(()=>document.querySelectorAll('*').forEach(e=>{if(e.scrollTop)e.scrollTop=0;}));
  await shot('xi3-shelf');
  // 3) 角色的記憶與聊天沒有多出東西
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.get("SELECT COUNT(*) n FROM messages").n),0);
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.get("SELECT COUNT(*) n FROM memories").n),0);
  // 4) 一般筆記沒有這個入口；留言可以刪
  await d.evaluate(()=>WOS.instance().openNote('work'));
  await d.waitForTimeout(300);assert.equal(await d.getByRole('group',{name:'請 TA 一起寫'}).count(),0);
  await d.evaluate(()=>{const i=WOS.instance();i.closeNote();i.openNote('today');i.setState({sheet:'cmts'});});
  await d.getByRole('button',{name:'刪掉這則留言'}).click();
  await d.waitForFunction(()=>!WOS.instance().note().cmts.length);
  console.log('notes-diary e2e: OK '+tone+(ipad?' ipad':' phone'));
},ipad?{width:820,height:1180}:process.env.SIZE==='small'?{width:320,height:640}:{width:390,height:844});
