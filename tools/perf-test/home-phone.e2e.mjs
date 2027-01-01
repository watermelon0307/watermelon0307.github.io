// Exercise the real Home dialer and roster in an isolated account with real SQLite and IndexedDB.
// No provider, network, existing profile or production data is required.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,context,page,base,srv}=await localBrowser();
try {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
    }))localStorage.setItem(key,value);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
  const baseline=process.env.PHONE_BASELINE==='1';
  await page.evaluate(async()=>{
    const {db,now}=YWVecMemApp,at=now().getTime();
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    db.tx(()=>{
      for (let i=0;i<500;i++) {
        const id=i===0?'aa012345678901':i===1?'bb012345678901':'phone_'+i;
        const name=i<2?'同名'+i:i<4?'同名角色':'讀書會成員'+String(i).padStart(3,'0');
        db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
          id,name,JSON.stringify({presence:'讀書中',proactiveOff:true}),at+i,at+i);
      }
    });
    await __yuwenLocal.flush();
  });
  await page.addInitScript(()=>{
    if (window!==top) return;
    let original=window.fetch;
    window.phoneQueries={};
    Object.defineProperty(window,'fetch',{configurable:true,get(){return original;},set(f){
      original=function measured(url,options){
        const path=typeof url==='string'?url:url?.url;
        if (window.__yuwenLocal && original===measured && path?.includes('/api/characters?view=')) {
          const kind=new URL(path,location.href).searchParams.get('view');
          phoneQueries[kind]=(phoneQueries[kind]||0)+1;
        }
        return f.apply(this,arguments);
      };
    }});
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000})
    .catch(async e=>{console.log(errors,await page.evaluate(()=>[location.pathname,!!window.WarmthOS?.homeReady,window.WarmthOS?.visible,phoneQueries,document.body.innerText.slice(0,65)]));throw e;});
  const frame=page.frames().find(f=>f.url().includes('/Home.dc.html'));
  const wait=fn=>frame.waitForFunction(fn,null,{timeout:12000});
  await wait(()=>!!window.WOS?.instance()?.wosPhone);
  const initial=await frame.evaluate(()=>Object.keys(WOS.instance().WHO).length);
  if (!baseline) {
    // A weather-only desktop has no use for contact data. Even a burst
    // of role changes just invalidates the view until a consumer opens.
    await page.evaluate(()=>{
      for(let i=0;i<16;i++) YWVecMemApp.bus.publish({type:'refresh',scope:'characters:phone_'+i});
    });
    await page.waitForTimeout(160);
    assert.equal(initial,0);
    assert.equal(await frame.locator('#dc-root [data-wk-capsule="ph-tabs"]').count(),0);
    assert.equal(await page.evaluate(()=>phoneQueries.phone||0),0);
    assert.equal(await frame.locator('#dc-root [data-home-contacts]').count(),0);
    await frame.evaluate(()=>WOS.instance().setState({phone:true,tab:'recent'}));
  }
  await wait(()=>Object.keys(WOS.instance()?.WHO||{}).length>=499);
  await frame.evaluate(()=>{
    const api=WOS.api,inst=WOS.instance();
    window.phoneProbe={renders:0,calls:[],api};
    const render=inst.renderVals;
    inst.renderVals=function(...args) { phoneProbe.renders++; return render.apply(this,args); };
    WOS.api=async function(path,opts){
      if (path==='/api/calls') {
        phoneProbe.calls.push(opts.body.characterId);
        throw new Error('本機攔截，未建立通話');
      }
      return api.apply(this,arguments);
    };
  });
  const total=()=>frame.evaluate(()=>document.querySelectorAll('#dc-root *').length);
  const rows=()=>frame.locator('#dc-root [aria-label^="撥給 "]').count();
  const result={queries:await page.evaluate(()=>phoneQueries),nodes:await total(),hidden:await rows(),
    contacts:await frame.evaluate(()=>Object.keys(WOS.instance().WHO).length)};
  console.log(JSON.stringify(result));
  if(!baseline) {
    assert.equal(await frame.locator('#dc-root [data-home-contacts]').count(),1);
    assert.equal(await frame.locator('#dc-root [data-wk-capsule="ph-tabs"]').count(),1);
    assert.equal(await frame.locator('#dc-root #cvroot').count(),1);
    // A stream of character events while the dialer is covered should not
    // cause a projected read and 500 slot rebuilds per event.
    await frame.evaluate(()=>{
      const api=WOS.api, i=WOS.instance();
      phoneProbe.roster={reads:0,answers:0,old:i.WHO,revision:i.wosPhone.revision};
      WOS.api=async function (path) {
        if (path!=='/api/characters?view=phone') return api.apply(this,arguments);
        phoneProbe.roster.reads++;
        const rows=await api.apply(this,arguments);
        phoneProbe.roster.answers++;
        return rows;
      };
      dispatchEvent(new Event('wos:cover'));
    });
    const signals=()=>page.evaluate(()=>{
      const {bus}=YWVecMemApp;
      for(let i=0;i<12;i++) bus.publish({type:'refresh',scope:'characters:phone_'+(i+10)});
    });
    const roster=()=>frame.evaluate(()=>{
      const i=WOS.instance(), r=phoneProbe.roster;
      return {reads:r.reads,rebuilds:i.wosPhone.revision-r.revision,same:r.old===i.WHO};
    });
    await signals();
    await page.waitForTimeout(160);
    result.covered=await roster();
    console.log('covered',result.covered);
    assert.deepEqual(result.covered,{reads:0,rebuilds:0,same:true});
    await frame.evaluate(()=>dispatchEvent(new Event('wos:uncover')));
    await wait(()=>phoneProbe.roster.answers>0);
    await signals();
    await wait(()=>phoneProbe.roster.answers>=2);
    await page.waitForTimeout(100);
    result.bursts=await roster();
    assert.deepEqual(result.bursts,{reads:2,rebuilds:0,same:true});
    await page.evaluate(()=>{
      const {db}=YWVecMemApp;
      db.run("UPDATE characters SET data=? WHERE id='phone_11'",JSON.stringify({presence:'離線',proactiveOff:true}));
    });
    await signals();
    await wait(()=>Object.values(WOS.instance().WHO).some(c=>c.status==='離線'));
    assert.deepEqual(await roster(),{reads:3,rebuilds:1,same:false});
  }
  await frame.evaluate(()=>WOS.instance().setState({phone:true,tab:'recent'}));
  await frame.getByRole('button',{name:'聯絡人',exact:true}).click({timeout:8000});
  await wait(()=>WOS.instance().state.tab==='contacts');
  const first=frame.locator('#dc-root [aria-label="撥給 同名0"]');
  await first.waitFor({state:'attached'});
  result.openRows=await rows();
  if (baseline) {
    // The former overflow:hidden list cannot always be reached with a pointer.
    await first.evaluate(b=>b.click());
    await wait(()=>phoneProbe.calls.length===1);
  } else {
    assert.equal(result.contacts,500);
    assert.equal(result.queries.phone,1);
    assert.equal(result.queries.contacts,undefined);
    assert.equal(result.hidden,0);
    assert.ok(result.openRows>0 && result.openRows<=19);
    const list=frame.getByRole('list',{name:'餘溫聯絡人'});
    const field=frame.getByRole('searchbox',{name:'搜尋聯絡人'});
    await first.click({timeout:6000});
    await wait(()=>phoneProbe.calls.length===1 && !WOS.instance().state.call);
    const second=frame.locator('#dc-root [aria-label="撥給 同名1"]');
    await second.click();
    await wait(()=>phoneProbe.calls.length===2 && !WOS.instance().state.call);
    await second.press('End');
    await wait(()=>document.activeElement?.getAttribute('aria-label')==='撥給 讀書會成員499');
    assert.ok(await rows()<=19);
    await field.fill('讀書會成員３０');
    await wait(()=>document.querySelector('[data-phone-name]')?.textContent==='讀書會成員300');
    assert.equal(await rows(),10);
    await field.fill('不存在的角色');
    assert.equal(await rows(),0);
    await frame.getByText('找不到聯絡人',{exact:true}).waitFor();
    await field.clear();
    result.scroll=await list.evaluate(async el=>{
      const values=[],before=phoneProbe.renders;
      const stop=el.scrollHeight-el.clientHeight;
      for (let i=0;i<=32;i++) {
        el.scrollTop=i*stop/32;
        for (let f=0;f<2;f++) await new Promise(requestAnimationFrame);
        values.push(el.querySelectorAll('[data-phone-index]').length);
      }
      return {max:Math.max(...values),min:Math.min(...values),renders:phoneProbe.renders-before,
        bottom:el.lastElementChild.lastElementChild?.dataset.phoneIndex,top:el.scrollTop};
    });
    console.log(JSON.stringify(result.scroll));
    assert.equal(result.scroll.bottom,'499');
    assert.ok(result.scroll.max<=19 && result.scroll.min>=5);
    assert.ok(result.scroll.renders<=2);
    await frame.getByRole('button',{name:'最近通話',exact:true}).click();
    await wait(()=>!document.querySelector('#dc-root [data-phone-index]'));
    await frame.getByRole('button',{name:'聯絡人',exact:true}).click();
    await wait(()=>document.querySelector('#dc-root [data-phone-index="499"]'));
    assert.equal(await list.evaluate(el=>el.scrollTop),result.scroll.top);
    // A rapid return cancels retirement. A settled close releases the
    // dialler tree but retains the user's current view in this one frame.
    const closePhone=()=>frame.getByRole('button',{name:'回主畫面',exact:true}).click();
    const reopen=()=>frame.evaluate(()=>WOS.instance().setState({phone:true}));
    await closePhone();
    await wait(()=>!WOS.instance().state.phone && WOS.instance()._phoneExit);
    await reopen();
    await wait(()=>WOS.instance().state.phone && !WOS.instance()._phoneExit);
    assert.equal(await list.evaluate(el=>el.scrollTop),result.scroll.top);
    await closePhone();
    await wait(()=>!document.querySelector('#dc-root [data-home-contacts]')&&!WOS.instance().phoneList);
    const prior=await frame.evaluate(()=>phoneProbe.roster.reads);
    await page.evaluate(()=>{
      for(let i=0;i<16;i++) YWVecMemApp.bus.publish({type:'refresh',scope:'characters:phone_'+i});
    });
    await page.waitForTimeout(150);
    assert.equal(await frame.evaluate(()=>phoneProbe.roster.reads),prior);
    await reopen();
    await frame.waitForFunction(n=>phoneProbe.roster.reads===n+1 && phoneProbe.roster.answers===n+1,prior);
    assert.equal(await frame.evaluate(()=>phoneProbe.roster.reads),prior+1);
    await wait(()=>document.querySelector('#dc-root [data-phone-index="499"]'));
    assert.equal(await list.evaluate(el=>el.scrollTop),result.scroll.top);
    await field.fill('同名角色');
    await closePhone();
    await wait(()=>!document.querySelector('#dc-root [data-home-contacts]'));
    await reopen();
    await wait(()=>document.querySelector('#dc-root [data-phone-index]'));
    assert.equal(await field.inputValue(),'同名角色');
    assert.equal(await rows(),2);
    console.log('PASS demand mount, rapid reopen, release and restore with scroll and filter');
    const twins=frame.locator('[data-phone-call][aria-label="撥給 同名角色"]');
    assert.equal(await twins.count(),2);
    await twins.nth(1).click();
    await wait(()=>phoneProbe.calls.length===3 && !WOS.instance().state.call);
    await field.fill('同名0');
    await frame.locator('[data-phone-index="0"] button').first().click();
    await wait(()=>!!WOS.instance().state.contact);
    await frame.evaluate(()=>{
      const api=WOS.api;
      WOS.api=async function(path,opts){
        if(path!=='/api/characters?view=phone') return api.apply(this,arguments);
        if(phoneProbe.fail) { phoneProbe.fail=false;throw Error('暫時無法讀取'); }
        const rows=await api.apply(this,arguments);
        if(!phoneProbe.held){
          phoneProbe.held=opts.signal;
          await new Promise(r=>phoneProbe.release=r);
        }
        return rows;
      };
    });
    const refresh=()=>page.evaluate(()=>YWVecMemApp.bus.publish({type:'refresh',scope:'characters'}));
    await refresh();
    await wait(()=>!!phoneProbe.release);
    assert.equal(await frame.evaluate(()=>{
      const i=WOS.instance();
      i.dialOut(i.state.contact);
      return !!i.state.call;
    }),false,'cannot dial a stale contact while the refresh is pending');
    await page.evaluate(()=>{
      const {db,bus}=YWVecMemApp;
      db.run("DELETE FROM characters WHERE id='aa012345678901'");
      db.run("UPDATE characters SET name='新稱呼' WHERE id='bb012345678901'");
      bus.publish({type:'refresh',scope:'characters:bb012345678901'});
    });
    await wait(()=>!WOS.instance().state.contact && WOS.instance().wosPhone.rows.size===499);
    await frame.evaluate(async()=>{phoneProbe.release();await new Promise(requestAnimationFrame);});
    result.stale=await frame.evaluate(()=>({cancelled:phoneProbe.held.aborted,count:WOS.instance().wosPhone.rows.size,
      duplicate:Object.values(WOS.instance().WHO).some(c=>c.who==='同名0')}));
    assert.deepEqual(result.stale,{cancelled:true,count:499,duplicate:false});
    await field.fill('新稱呼');
    const current=frame.locator('[data-phone-call][aria-label="撥給 新稱呼"]');
    await current.waitFor();
    await frame.evaluate(()=>phoneProbe.fail=true);
    await refresh();
    const retry=frame.locator('#dc-root [data-phone-retry]');
    await retry.waitFor();
    assert.equal(await rows(),1);
    await retry.click();
    await retry.waitFor({state:'hidden'});
    await current.click();
    await wait(()=>phoneProbe.calls.length===4 && !WOS.instance().state.call);
    result.recovered=true;
    // Use local receipts only. A normal cancellation can clean up its
    // own transient marker; after revocation the next read must not start.
    await frame.evaluate(()=>{
      const api=WOS.api;
      const state=window.receipts={log:[],n:0,holds:[]};
      WOS.api=async function(path,opts){
        if (path==='/api/calls') {
          const i=++state.n;
          state.log.push('dial'+i);
          if (i===1 || i===3) await new Promise(r=>state.holds[i]={resolve:r,signal:opts.signal});
          return {call:{id:'fake'+i}};
        }
        if (/^\/api\/calls\/fake\d\/end$/.test(path)) {
          state.log.push('end'+path.at(-5));
          return {};
        }
        if(path==='/api/conversations') {
          state.log.push('conversations');
          if (state.n===2) await new Promise(r=>state.holds[2]={resolve:r,signal:opts.signal});
          return [{id:'test',type:'direct',members:['bb012345678901']}];
        }
        if(path==='/api/conversations/test/messages?limit=8') {
          state.log.push('messages');
          return [{id:'other',kind:'call',meta:{callId:'other'}},{id:'transient',kind:'call',meta:{callId:'fake1'}}];
        }
        if(path.startsWith('/api/messages/') && opts?.method==='DELETE') {
          state.log.push('remove:'+path.slice('/api/messages/'.length));
          return {};
        }
        return api.apply(this,arguments);
      };
    });
    const park=async()=>{
      await frame.evaluate(()=>window.dispatchEvent(new Event('wos:park')));
      await wait(()=>!WOS.instance().state.call && document.documentElement.classList.contains('wos-parked'));
      await frame.evaluate(()=>window.dispatchEvent(new Event('wos:unpark')));
      await wait(()=>!document.documentElement.classList.contains('wos-parked'));
    };
    const clickDial=()=>frame.evaluate(()=>document.querySelector('#dc-root [data-phone-call]').click());
    await clickDial();
    await wait(()=>!!receipts.holds[1]);
    await park();
    await frame.evaluate(()=>receipts.holds[1].resolve());
    await wait(()=>receipts.log.includes('remove:transient'));
    await clickDial();
    await wait(()=>receipts.n===2);
    await park();
    await wait(()=>!!receipts.holds[2]);
    await clickDial();
    await wait(()=>!!receipts.holds[3]);
    await park();
    // Switch account inside the same task as the last dial. The local
    // ring delay must be cancelled before a request reaches the API.
    await frame.evaluate(()=>{
      document.querySelector('#dc-root [data-phone-call]').click();
      if (!WOS.instance().state.call) throw Error('未開始響鈴');
      WOS.instance().setState({dial:'1234',qtext:'private draft'});
      WOS.instance().later(60,()=>WOS.instance().setState({sent:{t:'late'}}));
      top.document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'next'}}));
    });
    await wait(()=>WOS.instance().wosPhone.status==='closed' && !WOS.instance().state.call);
    await page.waitForTimeout(950);
    assert.equal(await rows(),0);
    assert.equal(await frame.locator('#dc-root [data-home-contacts]').count(),0);
    assert.deepEqual(await frame.evaluate(()=>{
      const inst=WOS.instance();
      return [inst.state.dial,inst.state.qtext,inst.state.sent,inst._phoneSaved,
        !!inst.phoneList,inst.timers.size];
    }),['','',null,null,false,0]);
    assert.deepEqual(await frame.evaluate(()=>[Object.keys(WOS.instance().WHO).length,WOS.instance().wosPhone.rows.size]),[0,0]);
    result.cancelledReads=await frame.evaluate(async()=>{
      const stopped=receipts.holds.slice(2).map(h=>h.signal.aborted);
      receipts.holds[2].resolve();receipts.holds[3].resolve();
      await new Promise(requestAnimationFrame);
      return {stopped,log:receipts.log};
    });
    assert.deepEqual(result.cancelledReads,{stopped:[true,true],log:[
      'dial1','end1','conversations','messages','remove:transient','dial2','end2','conversations','dial3'
    ]});
    result.ownerCleared=true;
  }
  result.called=await frame.evaluate(()=>phoneProbe.calls);
  result.errors=errors;
  console.log(JSON.stringify(result));
  if(process.env.PHONE_OUT) writeFileSync(process.env.PHONE_OUT,JSON.stringify(result,null,2)+'\n');
  assert.deepEqual(errors,[]);
  if(!baseline)assert.deepEqual(result.called,['aa012345678901','bb012345678901','phone_3','bb012345678901']);
} finally {await context.close();await browser.close();srv.close();}
