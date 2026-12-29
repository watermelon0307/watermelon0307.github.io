// 本機虛構帳號與測試服務。直接檢查送出的請求、撤權後的顯示與朗讀。
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async({open})=>{
  const p = await open({size:'phone',path:'/chizu/#/today',reduced:true,fixedTime:'2026-12-31T10:00:00+08:00'});
  p.setDefaultTimeout(30000);
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  const requests=[];
  let hold;
  await p.route('**/brief-test/chat/completions',async route=>{
    requests.push(JSON.stringify(route.request().postDataJSON().messages));
    const text = requests.at(-1).includes('拆成 3 到') ? '["讀一行","寫重點","檢查"]' : '重寫測試 '+requests.length+'。還有下一句。';
    if (hold) await hold;
    await route.fulfill({json:{choices:[{message:{role:'assistant',content:text},finish_reason:'stop'}]}}).catch(()=>{});
  });
  await p.evaluate(async()=>{
    const {settings} = await import('./core/settings.mjs'), {store}=await import('./core/store.mjs');
    const {setRead,areaOf,setKind}=await import('./core/privacy.mjs');
    const {today,atISO}=await import('./core/time.mjs'), day=today();
    settings.set('ai.providers',[{id:'test',name:'測試連線',base:location.origin+'/brief-test',type:'openai',model:'example',tools:false}]);
    settings.set('ai.default','test');
    settings.load({'today.brief':{date:day,text:'舊版不明來源'}});
    setRead(areaOf('plan'),'ask');setRead(areaOf('know'),'off');setKind('task',false);
    store.create('inbox',{state:'new',title:'私人靈感'});
    store.create('task',{title:'一般待辦',due:day});
    store.create('task',{title:'鎖定任務',due:day,locked:true});
    const projectId = store.create('project',{title:'未公開',secret:true}).id;
    store.create('task',{title:'子項也隱藏',due:day,projectId});
    const calendarId = store.create('calendar',{title:'私人圖層',secret:true}).id;
    const add = (title,a,b,extra) => store.create('event',{title,startAt:atISO(day,a),endAt:atISO(day,b),status:'scheduled',...extra});
    add('已經結束','08:00','09:00');
    add('鎖定行程','11:00','11:30',{secret:true});
    add('圖層裡的活動','13:00','13:15',{calendarId});
    add('下午活動','14:00','15:00');
  });
  const line=p.locator('.td-ask-t p').first();
  await line.filter({hasText:'下午活動'}).waitFor();
  assert.match(await line.innerText(),/1 項待辦、1 個日程/);
  assert.doesNotMatch(await line.innerText(),/鎖定行程|未公開|私人圖層|舊版不明來源/);
  const ctx=await p.evaluate(async()=> (await import('./ai/place.mjs')).place.peek().text());
  assert.match(ctx,/下午活動/);
  assert.doesNotMatch(ctx,/待辦|鎖定|圖層|靈感/);
  const menu = async label=>{
    await p.getByRole('button',{name:'首頁的更多'}).click();
    await p.getByText(label,{exact:true}).last().click();
  };
  const brief=async()=>p.evaluate(async()=> (await import('./modules/today/brief.mjs')).saved()?.text||null);
  const mode=s=>p.evaluate(async s=>{
    const {setRead,areaOf}=await import('./core/privacy.mjs');
    setRead(areaOf('plan'),s);
  },s);
  const waitIdle=async()=>{
    await p.waitForFunction(async()=>!(await import('./modules/today/brief.mjs')).rewriting.peek());
  };
  const approve=p.getByRole('button',{name:'同意這一次',exact:true});
  await menu('請芝芝重寫簡報');
  await approve.waitFor();
  assert.equal(requests.length,0);
  await p.getByRole('button',{name:'取消',exact:true}).last().click();
  await waitIdle();
  assert.equal(requests.length,0);
  await menu('請芝芝重寫簡報');
  await approve.click();
  await line.filter({hasText:'重寫測試 1'}).waitFor();
  assert.equal(requests.length,1);
  assert.match(requests[0],/下午活動/);
  assert.doesNotMatch(requests[0],/一般待辦|子項|鎖定|靈感|圖層|已經結束/);
  assert.doesNotMatch(await p.evaluate(()=>localStorage.getItem('chizu.settings')||''),/重寫測試|舊版不明來源/);
  await p.evaluate(async()=>{
    window.spoken=[];window.cancels=0;
    Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
      getVoices:()=>[{name:'裝置',lang:'zh-TW',localService:true}],
      speak:u=>window.spoken.push(u.text),
      cancel:()=>window.cancels++
    }});
    Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:class {constructor(text){this.text=text}}});
    const b=await import('./modules/today/brief.mjs');
    void b.readAloud();
  });
  await p.waitForFunction(()=>window.spoken.length>0);
  const count=await p.evaluate(()=>window.cancels);
  await mode('off');
  await p.waitForFunction(n=>window.cancels>n,count);
  assert.equal(await brief(),null);
  assert.deepEqual(await p.evaluate(()=>window.spoken),['重寫測試 1。']);
  await mode('allow');
  assert.equal(await brief(),null);
  await line.filter({hasText:'下午活動'}).waitFor();
  console.log('✓ 本機首頁、模型簡報和朗讀分別套用可見範圍，取消、撤權和恢復權限都不帶回舊文字');
  // 指定待辦才提供給寫作模型。未開放、選本機或該項已上鎖都不發出請求。
  const steps=async title=>p.evaluate(async title=>{
    const {store}=await import('./core/store.mjs');
    const {stepsFor}=await import('./modules/tasks/tools.mjs');
    const task=store.all('task').find(t=>t.title===title);
    window.pendingSteps=stepsFor(task).catch(e=>({error:e.message}));
  },title);
  const result=async()=>p.evaluate(()=>window.pendingSteps);
  await steps('一般待辦');
  assert.equal((await result()).by,'rule');
  await p.evaluate(async()=>{
    const {setKind}=await import('./core/privacy.mjs');
    setKind('task',true);
  });
  await mode('ask');
  for (const title of ['鎖定任務','子項也隱藏']) {
    await steps(title);
    assert.equal((await result()).by,'rule');
  }
  await steps('一般待辦');
  await p.getByRole('button',{name:'只用本機建議',exact:true}).click();
  assert.equal((await result()).by,'rule');
  assert.equal(requests.length,1);
  await steps('一般待辦');
  await approve.click();
  assert.deepEqual(await result(),{by:'ai',list:['讀一行','寫重點','檢查']});
  assert.equal(requests.length,2);
  assert.doesNotMatch(requests[1],/下午活動|鎖定任務|私人靈感|子項/);
  assert.match(requests[1],/一般待辦/);
  await mode('allow');
  let done;
  hold=new Promise(resolve=>{done=resolve});
  try {
    const got=p.waitForRequest('**/brief-test/chat/completions');
    await steps('一般待辦');
    await got;
    await p.evaluate(async()=> (await import('./core/privacy.mjs')).setKind('task',false));
  } finally {done();hold=null;}
  assert.ok((await result()).error);
  assert.equal(requests.length,3);
  console.log('✓ 拆解待辦可選擇本機處理，只提供單項，權限中途收回即取消');
  for(const what of ['revoke','edit','provider','stop','account']) {
    let release;
    hold = new Promise(resolve=>{release=resolve});
    try {
      const got=p.waitForRequest('**/brief-test/chat/completions');
      await menu('請芝芝重寫簡報');
      await got;
      if(what==='stop') await menu('停止重寫簡報');
      else await p.evaluate(async what=>{
        const {settings}=await import('./core/settings.mjs');
        const {store}=await import('./core/store.mjs');
        const {me}=await import('./core/account.mjs');
        const {setRead,areaOf}=await import('./core/privacy.mjs');
        if(what==='revoke')setRead(areaOf('plan'),'off');
        if(what==='provider')settings.set('ai.providers',x=>[{...x[0],model:'changed'}]);
        if(what==='edit')store.update(store.all('event').find(e=>e.title==='下午活動').id,{title:'新的活動'});
        if(what==='account')me.value={...me.peek(),id:'second-test'};
      },what);
    } finally {release();hold=null;}
    await waitIdle();
    assert.equal(await brief(),null,what);
    if(what==='revoke')await mode('allow');
  }
  assert.equal(requests.length,8);
  assert.deepEqual(p.errors,[]);
  assert.deepEqual(await overflow(p),[]);
  console.log('✓ 延遲回覆時關閉讀取、改動資料、切換模型、停止重寫或切換帳號，都不保存結果');
});
