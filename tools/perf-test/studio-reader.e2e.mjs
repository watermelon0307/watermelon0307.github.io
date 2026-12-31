// Real shell, real local SQLite. Isolated invented roles and messages. No provider, permissions or production data.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const errors=[];
const {browser,context,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
const count=Number(process.env.ROSTER_SIZE)||500;
try{
  page.setDefaultTimeout(25000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1','warmth.studio.hint.v1'])
      localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_views',login:'fixture',nick:'測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
  await page.evaluate(n=>{
    const {db,now}=YWVecMemApp,at=now().getTime()-n*100-1000;
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    db.tx(()=>{
      for(let i=0;i<n;i++){
        const id='tester'+i, name='讀書會'+String(i).padStart(3,'0');
        const data=JSON.stringify({occupation:'插畫師',persona:'雲層上的書店'+i,relation:'社團夥伴',
          speech:{notes:'平穩',catchphrases:['走吧']},background:'霧'.repeat(160),proactiveOff:true});
        db.run("INSERT INTO characters(id,name,kind,avatar,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?,?)",
          id,name,'data:image/png;base64,'+'A'.repeat(320),data,at+i,at+i);
        db.run("INSERT INTO conversations(id,type,members,settings,created_at,last_message_at,last_read_at) VALUES(?,'direct',?,?,?,?,?)",
          'r'+i,JSON.stringify([id]),JSON.stringify({wall:'private-wall'.repeat(85)}),at+i*100,at+i*100+9,at+i*100+9);
        for(const j of i===n-1?[1,2,3,4,5]:[1])db.run(
          "INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,'text',?,'{}',?)",
          't'+i+'_'+j,'r'+i,j%2?id:'user','書籤'+i+'_'+j,at+i*100+j);
      }
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES('passer','路人','npc','{}',?,?)",at,at);
      db.run("INSERT INTO conversations(id,type,members,settings,created_at,last_message_at) VALUES('branch','direct','[\"tester0\"]','{\"branchOf\":\"r0\"}',?,?)",at,at+n*100+7);
    });
    const raw=window.fetch;
    window.reads=[];
    window.model=[];
    window.fetch=async function(path,options){
      if(typeof path!=='string')return raw.apply(this,arguments);
      if(/^\/api\/ai\//.test(path)){
        model.push({path,body:options?.body});
        return new Response('{"error":"本機測試停止"}',{status:503});
      }
      if(!/^\/api\/(?:characters|conversations)(?:[\/?]|$)/.test(path))return raw.apply(this,arguments);
      const row={path,ms:performance.now()};
      reads.push(row);
      const resp=await raw.apply(this,arguments);
      const data=await resp.clone().text();
      row.bytes=new TextEncoder().encode(data).length;
      row.ms=Math.round((performance.now()-row.ms)*100)/100;
      row.private=/private-wall|data:image|雲層上的書店|書籤/.test(data);
      row.code=resp.status;
      return resp;
    };
  },count);
  const home=async()=>{
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>!WarmthOS.depth && !document.querySelector('.wos-moving,.wos-slash'));
  };
  const launch=async (name,hash='')=>{
    await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
    await page.evaluate(u=>{reads.length=0;WarmthOS.nav(u)},name+'.dc.html'+hash);
    await page.locator('.wos-win.top.ready[data-page='+name+'] iframe').waitFor();
    const f=page.frames().find(f=>f.url().includes('/'+name+'.dc.html'));
    await f.waitForFunction(({name,n})=>{
      const inst=window.WOS?.instance?.();
      if(!inst)return false;
      if(name==='Mood')return /^讀書會/.test(inst.state.ta?.name);
      const obj=inst[{Clock:'WHO',Photos:'WHO',Notes:'TAS',Closet:'CHARS',Messages:'CT',Studio:'CHARS'}[name]];
      return obj && Object.hasOwn(obj,'ctester'+(n-1));
    },{name,n:count}).catch(async e=>{
      console.log(name,await page.evaluate(()=>reads),errors,await f.evaluate(()=>[!!window.WOS?.instance?.(),location.pathname,document.body.innerText.slice(0,80)]));
      throw e;
    });
    return f;
  };
  const f=await launch('Studio','#bubble');
  const ready=async frame=>frame.waitForFunction(()=>WOS.instance().state.slide===0 && !!document.querySelector('[data-studio-excerpt]') && top.WarmthOS.studioVisible(window));
  await ready(f);
  const hint=f.locator('.hintnote button').filter({hasText:'知道了'});
  if(await hint.isVisible())await hint.click();
  const u=f.locator('button[data-studio-excerpt]');
  const verify=async (fn,arg)=>f.waitForFunction(fn,arg,{timeout:9000});
  const readout=async()=>f.evaluate(()=>({
    key:WOS.instance().state.bindWho,
    slot:WOS.instance().renderVals().roster.actor,
    screen:WOS.instance().state.pane,slide:WOS.instance().state.slide,
    live:!!WOS.instance()._excerpt,toast:WOS.instance().state.toast,
    row:document.querySelector('[data-studio-excerpt]')?.outerHTML.slice(0,220),
    preview:document.querySelector('[data-msgs]')?.textContent.slice(0,200),
    visible:top.WarmthOS.studioVisible(window), active:top.YWVecMemApp.db.raw.inboxObservers?.size,
    exceptions:window.except
  }));
  if(count>12){
    // offsetHeight alone misses the 390-point canvas transform. Check
    // the actual hit rectangles at both portrait and landscape scales.
    for(const [width,height] of [[320,568],[568,320],[390,844]]){
      await page.setViewportSize({width,height});
      await f.waitForFunction(w=>innerWidth===w,width);
      await f.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      const targets=await f.evaluate(()=>{
        const panel=document.getElementById('sdpanel'),strip=document.querySelector('.st-people');
        const sizes=[...document.querySelectorAll('.st-people input, .st-people button, .st-excerpt button')].map(el=>{
          const box=el.getBoundingClientRect();
          return [box.width,box.height];
        });
        return {sizes,overflow:Math.max(panel.scrollWidth-panel.clientWidth,strip.scrollWidth-strip.clientWidth)};
      });
      console.log('touch',width,height,JSON.stringify(targets));
      assert.equal(targets.sizes.length,4);
      assert.ok(targets.sizes.every(([w,h])=>w>=44&&h>=44));
      assert.ok(targets.overflow<=1);
    }
  }
  const last=count-1;
  const topActor='tester'+last;
  const rows=await page.evaluate(()=>reads.filter(r=>r.path!=='/api/characters?view=labels'));
  assert.deepEqual(rows.map(r=>r.path),['/api/characters?view=studio']);
  assert.equal(rows[0].private,false);
  assert.equal((await readout()).slot,topActor);
  assert.ok(!(await readout()).preview.includes('書籤'));
  assert.ok(await f.locator('[data-studio-rail] button').count()<=13);
  await u.evaluate(el=>el.click()); // programmatic click cannot grant permission
  assert.equal((await readout()).live,false);
  await page.evaluate(n=>{
    const {db,now}=YWVecMemApp, at=now().getTime();
    db.tx(()=>{
      for(const [k,meta,sender,kind,deleted] of [
        ['h','{"hidden":true}','user'],['r','{"recalled":true}','user'],['d','{}','user','text',at],
        ['f','{}','tester1'],['g','{}','user','thinking'],['c','{','user'],['n','{}','user','voice']
      ])db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at,deleted_at) VALUES(?,?,?,?,?,?,?,?)",
         'private_'+k,'r'+n,sender,kind||'text','不應展示'+k,meta,at,deleted??null);
      db.run("UPDATE messages SET content=? WHERE id=?",'<think>不應展示</think>書籤'+n+'_1[[隱藏]]','t'+n+'_1');
    });
  },last);
  const click=async()=>{
    await u.click();
    await verify(()=>!!WOS.instance()._excerpt).catch(async e=>{console.log(await readout(),errors);throw e});
  };
  const clear=async()=>{
    await verify(()=>!WOS.instance()._excerpt && !/書籤|不應展示/.test(document.body.innerText) &&
      !/書籤|不應展示/.test(document.getElementById('sdzoom').textContent));
  };
  const snap=async suffix=>{
    if(process.env.STUDIO_SHOT)await page.screenshot({path:process.env.STUDIO_SHOT+'-'+suffix+'.png'});
  };
  await f.waitForFunction(()=>!WOS.instance().state.toast);
  const tips=page.getByRole('button',{name:'知道了',exact:true});
  if(await tips.first().isVisible())await tips.first().click();
  await snap('initial');
  await click();
  await snap('read');
  assert.deepEqual(await f.evaluate(()=>WOS.instance()._excerpt.rows),[1,2,3,4,5].map(j=>({mine:j%2===0,text:'書籤'+last+'_'+j})));
  assert.deepEqual(await f.locator('#sdpv [data-msgs] .pv-bub').allTextContents(),[1,2,3,4,5].map(j=>'書籤'+last+'_'+j));
  assert.doesNotMatch(await f.evaluate(()=>JSON.stringify(WOS.instance().state)),/書籤|不應展示/);
  assert.doesNotMatch(await f.evaluate(()=>JSON.stringify(localStorage)),/書籤|不應展示/);
  await f.locator('.pv-zoom').click();
  await verify(()=>document.querySelector('#sdzoom').textContent.includes('書籤'));
  await page.evaluate(n=>YWVecMemApp.db.run("UPDATE messages SET meta=? WHERE id=?",'{"recalled":true}','t'+n+'_1'),last);
  await clear();
  await click();
  assert.equal((await readout()).preview.includes('書籤'+last+'_1'),false);
  await u.click();
  await clear();
  await click();
  await f.locator('button[aria-label="下一頁角色"]').click();
  await clear();
  assert.equal((await f.locator('[data-studio-rail] button').nth(1).innerText()).split('\n').at(-1),'讀書會'+String(last-12).padStart(3,'0'));
  await f.locator('input[aria-label="搜尋角色"]').fill('讀書會000');
  await verify(()=>document.querySelectorAll('[data-studio-rail] button').length===2);
  await f.locator('[data-studio-rail] button').last().click();
  await verify(()=>WOS.instance().state.bindWho==='ctester0');
  await click();
  assert.equal((await readout()).preview.includes('書籤0_1'),true);
  await f.locator('[data-studio-rail] button').first().click();
  await clear();
  await f.locator('input[aria-label="搜尋角色"]').fill('');
  await click();
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('wos:lock',{detail:{locked:true}})));
  await clear();
  await click();
  await f.evaluate(()=>window.dispatchEvent(new CustomEvent('wos:cover')));
  // The frame's own animation clock is intentionally suspended when covered.
  await page.waitForFunction(()=>{
    const frame=document.querySelector('iframe[src*="Studio.dc.html"]')?.contentWindow;
    return frame && !frame.WOS.instance()._excerpt &&
      !frame.document.querySelector('[data-msgs]').textContent.includes('書籤');
  },null,{timeout:5000}).catch(async e=>{console.log('covered',await readout());throw e});
  await f.evaluate(()=>window.dispatchEvent(new CustomEvent('wos:uncover')));
  await f.evaluate(()=>WOS.instance().go('scheme'));
  await verify(()=>WOS.instance().state.pane==='scheme' && document.querySelector('.st-people'));
  assert.equal(await f.evaluate(()=>WOS.instance().renderVals().chatBinds.length),12);
  await f.locator('input[aria-label="搜尋角色"]').fill('讀書會001');
  await verify(()=>WOS.instance().renderVals().chatBinds.length===1);
  await f.locator('button').filter({hasText:/^調整$/}).last().click();
  await verify(()=>WOS.instance().state.bindWho==='ctester1');
  await click();
  await f.evaluate(()=>{window.closedCheck='open'; window.addEventListener('wos:closing',()=>{window.closedCheck=WOS.instance()._excerpt || /書籤/.test(document.querySelector('[data-msgs]').textContent)?'leaked':'cleared'},{once:true})});
  await home();
  if(!f.isDetached()){
    await page.waitForFunction(()=>!document.querySelector('.wos-moving'));
    assert.equal(await f.evaluate(()=>window.closedCheck),'cleared','clear before the outgoing frame is parked');
    const hidden=await f.evaluate(()=>[!!WOS.instance()?._excerpt,!!document.querySelector('.wos-parked'),!!document.querySelector('.wos-covered'),
      document.querySelector('[data-msgs]')?.textContent.includes('書籤'),document.querySelector('#sdzoom').textContent.includes('書籤')]);
    assert.deepEqual([hidden[0],hidden[3],hidden[4]],[false,false,false],'no private text in a parked shell '+hidden);
  }
  console.log('PASS Studio, '+count+' roles, '+rows[0].bytes+' bytes. Consent, 5 ordered excerpts, revocation, zoom, paging, search, return.');
  assert.deepEqual(await page.evaluate(()=>model),[]);
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
  await new Promise(resolve=>{srv.close(resolve);srv.closeAllConnections?.()});
}
