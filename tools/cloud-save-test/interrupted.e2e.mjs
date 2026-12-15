// Real IndexedDB read abort after the local database is loaded. Verify
// recovery controls in front of the OS, not just their DOM visibility.
import {strict as assert} from 'node:assert';
import {writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page,browser,base,srv}=await localBrowser();
const baseline=process.env.NOTICE_BASELINE==='1';
const report={baseline,engine:browser.version(),views:[],checks:[],errors:[]};
page.on('pageerror',e=>report.errors.push(e.message));
try{
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_supabase_auth_v1:JSON.stringify({user:{id:'u_test'},refresh_token:'fixture-only'}),
      yowen_session:JSON.stringify({id:'u_test',login:'test',nick:'測試'})
    }))localStorage.setItem(k,v);
    const fault=sessionStorage.getItem('fault');
    if(fault==='denied'){
      const open=IDBFactory.prototype.open;
      IDBFactory.prototype.open=function(name,...args){
        if(/^yuwen-html(?:~|$)/.test(name))throw new DOMException('storage denied','SecurityError');
        return open.call(this,name,...args);
      };
    }
    if(fault==='abort'){
      const proto=IDBObjectStore.prototype;
      for(const name of ['openCursor','getAllRecords','getAllKeys']){
        const read=proto[name];
        if(!read)continue;
        proto[name]=function(...args){
          const request=read.apply(this,args);
          const range=name==='getAllRecords'?args[0]?.query:args[0];
          if(!window.__yuwenLocal&&this.name==='files'&&range?.lower==='/data/\uffff'&&range.lowerOpen){
            this.transaction.abort();
            window.readAborted=true;
          }
          return request;
        };
      }
    }
  });
  const url=base+'/index.html?from=intro';
  async function ready(){
    await page.waitForFunction(()=>window.__yuwenLocal&&window.YWVecMemApp?.db&&document.querySelector('.wos-win.top.ready iframe')&&!document.querySelector('.wos-moving'),null,{timeout:45000});
  }
  async function enter(fault){
    if(fault)await page.evaluate(key=>sessionStorage.setItem('fault',key),fault);
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await ready();
    assert.equal(await page.evaluate(()=>__yuwenLocal.ok),!fault);
    if(fault==='abort')assert.equal(await page.evaluate(()=>window.readAborted),true);
  }
  await enter();
  await page.evaluate(async()=>{
    const {db}=YWVecMemApp,t=Date.now();
    db.run("INSERT INTO characters(id,name,avatar,kind,pinned,data,created_at,updated_at) VALUES(?,?,?,'custom',0,'{}',?,?)",
      'notice_probe','備份角色','',t,t);
    await __yuwenLocal.flush();
    await __yuwenLocal.backupNow();
    db.run('UPDATE characters SET name=? WHERE id=?','新版角色','notice_probe');
    await __yuwenLocal.flush();
  });
  const banner=page.locator('.yw-banner');
  async function measure(fault){
    await banner.waitFor();
    for(const width of [320,390,820,1365]){
      await page.setViewportSize({width,height:width>800?960:740});
      const result=await banner.evaluate(async el=>{
        await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok())));
        const controls=[...el.querySelectorAll('span,button')];
        return {width:innerWidth,overflow:el.scrollWidth>el.clientWidth||el.getBoundingClientRect().bottom>innerHeight,
          reachable:controls.map(b=>{
            const {x,y,width,height}=b.getBoundingClientRect();
            const hit=document.elementFromPoint(x+width/2,y+height/2);
            return b.contains(hit);
          })};
      });
      report.views.push({fault,...result});
      if(!baseline)assert.ok(result.reachable.every(Boolean)&&!result.overflow,JSON.stringify(result));
    }
    await page.setViewportSize({width:390,height:844});
    if(fault==='abort'&&process.env.NOTICE_PNG)await page.screenshot({path:process.env.NOTICE_PNG});
  }
  async function dialog(button,pattern,accept=false){
    const prompt=page.waitForEvent('dialog').then(async d=>{
      const text=d.message();
      if(accept)await d.accept();else await d.dismiss();
      return text;
    });
    const [text]=await Promise.all([prompt,button.click()]);
    assert.match(text,pattern);
  }
  await enter('abort');
  await measure('abort');
  console.log(report.views);
  const actions=banner.locator('button[data-i]');
  if(!baseline){
    assert.match(await banner.innerText(),/讀取中斷/);
    await dialog(actions.first(),/尚未保存/);
    assert.ok(await banner.isVisible());
    report.checks.push('cancel retry keeps the warning');
    const before=await page.evaluate(async()=>(await __yuwenLocal.backups()).map(m=>m.id));
    assert.ok(before.some(x=>x.startsWith('manual|')));
    await actions.nth(1).click();
    const sheet=page.locator('#yw-bk');
    await sheet.locator('[data-a=now]').waitFor();
    assert.ok(await sheet.locator('[data-a=now]').isDisabled());
    assert.match(await sheet.innerText(),/無法先備份/);
    await dialog(sheet.locator('[data-a=exp]'),/不完整/);
    await dialog(sheet.locator('[data-a=r]').first(),/無法先備份/);
    assert.deepEqual(await page.evaluate(async()=>(await __yuwenLocal.backups()).map(m=>m.id)),before);
    assert.equal(await page.evaluate(()=>YWVecMemApp.db.get('SELECT name FROM characters WHERE id=?','notice_probe').name),'新版角色');
    report.checks.push('read-only recovery warns before partial export and restore, cancellation preserves saved versions');
    await sheet.locator('[data-a=x]').click();
    await enter('abort');
    await page.evaluate(()=>sessionStorage.removeItem('fault'));
    await Promise.all([page.waitForEvent('domcontentloaded'),dialog(actions.first(),/尚未保存/,true)]);
    await ready();
    assert.equal(await page.evaluate(()=>__yuwenLocal.ok),true);
    assert.equal(await page.evaluate(()=>YWVecMemApp.db.get('SELECT name FROM characters WHERE id=?','notice_probe').name),'新版角色');
    assert.equal(await banner.count(),0);
    report.checks.push('confirmed retry loads latest role');
  }
  await enter('denied');
  await measure('denied');
  if(!baseline){
    assert.match(await banner.innerText(),/不能保存資料/);
    await banner.locator('button[aria-label=關閉]').click();
    assert.equal(await banner.count(),0);
    report.checks.push('storage access failure has a distinct dismissible warning');
  }
  assert.deepEqual(report.errors,[]);
  console.log('controls accessible',report.views.map(x=>x.reachable.every(Boolean)));
  if(process.env.NOTICE_OUT)writeFileSync(process.env.NOTICE_OUT,JSON.stringify(report,null,2)+'\n');
}finally{await browser.close();srv.close();}
