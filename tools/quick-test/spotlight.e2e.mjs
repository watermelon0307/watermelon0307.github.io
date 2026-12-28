// Real loopback app, guest SQLite and per-identity local storage. No model, account or external requests.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const count=Number(process.env.SPOT_ROWS||80), observe=process.env.SPOT_COMPARE==='1';
assert(Number.isInteger(count)&&count>=50&&count<=5000);
const {srv,browser,page,base}=await localBrowser();
const errors=[];
try{
  let assets=0;
  if(!observe&&process.env.SPOT_TIMING!=='1'){
    await page.route(/\/os\/finder\/shortcuts\.mjs(?:\?.*)?$/,route=>{
      if(new URL(route.request().url()).origin!==base)return route.abort();
      if(++assets===1)return route.fulfill({status:503,contentType:'text/javascript',body:''});
      return route.continue();
    });
  }
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const key of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1']) localStorage.setItem(key,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'profile_local',login:'demo',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady);
  await page.waitForFunction(()=>window.YWQuickHub&&window.YWVecMemApp);
  const scan=await page.evaluate(async count=>{
    const {db,now}=YWVecMemApp, t=now().getTime(), table={};
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    const data=JSON.stringify({proactiveOff:true,persona:'不在搜尋傳輸的獨立設定'.repeat(50)});
    db.tx(()=>{
      for(let n=0;n<count;++n){
        const id='probe_role_'+n;
        db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
          id,'訪客 '+n,data,t+n,t+n);
        table[id]={rk:'讀者 '+n,desc:'桌邊的植物',tags:[['觀察組','#223311']],al:['備註'+n],sig:{t:'書頁 '+n}};
        db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
          'spot_'+n,JSON.stringify([id]),t+n,t+n,t+n);
      }
      Object.assign(table['probe_role_'+(count-1)],{rk:'サクラＡ',al:['書籤','繡球花','海邊的印記']});
    });
    localStorage.setItem(YWQuick.KEYS.chars,JSON.stringify(table));
    await __yuwenLocal.flush();
    const full=await (await fetch('/api/characters')).text(), labels=await (await fetch('/api/characters?view=labels')).text();
    const bytes=s=>new TextEncoder().encode(s).length;
    const orig=Storage.prototype.getItem;
    const state=window.probe={reads:0,calls:[],full:bytes(full)};
    const read=db.all;
    state.sql={passes:0,largest:0,total:0,slowest:0};
    db.all=function(sql,...args){
      if(!window.firstInput||window.firstResult||!sql.includes('FROM characters')||!sql.includes('AS flags'))
        return read.apply(this,arguments);
      const begin=performance.now(),rows=read.call(this,sql,...args);
      const ms=+(performance.now()-begin).toFixed(1);
      state.sql.passes++;
      state.sql.largest=Math.max(state.sql.largest,rows.length);
      state.sql.total=+(state.sql.total+ms).toFixed(1);
      state.sql.slowest=Math.max(ms,state.sql.slowest);
      return rows;
    };
    Storage.prototype.getItem=function(k){
      if(String(k).endsWith(YWQuick.KEYS.chars))state.reads++;
      return orig.apply(this,arguments);
    };
    const tapped=window.fetch;
    window.fetch=function(url,init){
      if(typeof url==='string'&&/^\/api\/characters(\?|$)/.test(url))state.calls.push(url);
      if(url==='/api/core/find'){
        const op=JSON.parse(init.body).op;
        state.calls.push(op);
        return tapped.apply(this,arguments).then(async res=>{
          if(op==='shortcuts'){
            const str=await res.clone().text();
            const records=JSON.parse(str).items;
            state.projection=Math.round(performance.now()-window.firstInput); state.size=bytes(str);state.rows=records?.length;
            state.safe=!!records?.every(row=>Object.keys(row).sort().join()==='id,name,room');
          }
          return res;
        });
      }
      return tapped.apply(this,arguments);
    };
    YWQuickHub.spot();
    return {summaryOnly:!labels.includes('獨立設定')&&JSON.parse(labels).every(r=>Object.keys(r).sort().join()==='id,name'),
      rich:full.includes('獨立設定')};
  },count);
  assert.ok(scan.rich&&scan.summaryOnly);
  const panel=page.locator('.yq-spot.in');
  const input=panel.locator('input[role=combobox]');
  await input.waitFor();
  if(!observe&&process.env.SPOT_TIMING!=='1'){
    await panel.locator('[data-q=load]').click();
    await panel.locator('.yq-sl .yq-li').first().waitFor();
    assert.equal(assets,2);
  }
  const empty=await page.evaluate(()=>({calls:probe.calls.slice(),reads:probe.reads}));
  const key='海邊的印記';
  await input.evaluate(el=>{
    el.addEventListener('input',()=>{
      window.firstInput=performance.now();
      const list=el.closest('.yq-spot').querySelector('.yq-sl');
      const observer=new MutationObserver(()=>{
        if(!list.textContent.includes('サクラ'))return;
        observer.disconnect();
        window.firstResult=Math.round(performance.now()-firstInput);
      });
      observer.observe(list,{childList:true});
    },{capture:true,once:true});
  });
  await input.fill(key);
  await panel.getByRole('option',{name:/サクラ/}).waitFor();
  const timing=await page.evaluate(async key=>{
    const input=document.querySelector('.yq-spot.in input'), log=[];
    const firstResult=window.firstResult;
    const reads=probe.reads;
    let changes=0;
    const list=document.querySelector('.yq-spot.in .yq-sl');
    const obs=new MutationObserver(ms=>{changes+=ms.length});
    obs.observe(list,{childList:true});
    const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const keys=[key,'印記','植物','123','訪客 2','觀察組','書籤','讀者','備註0'];
    for(let i=1;i<=27;i++){
      await tick();
      const start=performance.now();
      input.value=keys[i%keys.length];
      input.dispatchEvent(new Event('input',{bubbles:true}));
      await tick();
      log.push(performance.now()-start);
    }
    const inputUpdates=changes;
    const keep=list.firstElementChild;
    const begin=performance.now();
    for(let j=0;j<12;j++)
      input.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));
    const arrows=performance.now()-begin;
    await tick();
    obs.disconnect();
    log.sort((a,b)=>a-b);
    return {...probe,firstResult,reads,typingReads:probe.reads-reads,updates:inputUpdates,arrows:+arrows.toFixed(1),
      replaced:keep!==list.firstElementChild,arrowUpdates:changes-inputUpdates,
      p50:+log[13].toFixed(1),p95:+log[25].toFixed(1),max:+log[26].toFixed(1)};
  },key);
  console.log('Spotlight',JSON.stringify({count,empty,...timing}));
  if(!observe){
    assert.deepEqual(empty.calls,[]);
    assert.deepEqual(timing.calls,['shortcuts']);
    assert.ok(timing.sql.passes && timing.sql.largest<=512,'bounded directory reads');
    assert.ok(timing.safe);
    assert.equal(timing.rows,count);
    assert.ok(timing.reads<=3);
    // The independent, once-per-minute mute expiry scan may overlap this pass.
    assert.ok(timing.typingReads<=1);
    assert.equal(timing.replaced,false);
    assert.equal(timing.arrowUpdates,0);
    if(process.env.SPOT_TIMING!=='1'){
      const turn=async term=>{
        await input.fill(term);
        await page.waitForFunction(term=>document.querySelector('.yq-spot.in .yq-sl')?.textContent.includes('「'+term+'」'),term);
      };
      const who=()=>panel.locator('[role=option]').filter({hasText:'サクラ'});
      await turn('さくらa');
      await who().waitFor();
      await turn('书签');
      await who().waitFor();
      await turn('書頁 '+(count-1));
      await who().waitFor();
      await input.fill('');
      await page.waitForFunction(()=>document.querySelector('.yq-spot.in .yq-sl')?.textContent.includes('常用'));
      await input.evaluate(el=>{
        el.dispatchEvent(new Event('compositionstart',{bubbles:true}));
        el.value='⼈';
        el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}));
        for(const key of ['Enter','Escape']){
          el.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,isComposing:true}));
        }
      });
      assert.ok(await input.isVisible());
      assert.equal(await page.evaluate(()=>probe.calls.length),1);
      await input.evaluate((el,key)=>{
        el.value=key;el.dispatchEvent(new Event('compositionend',{bubbles:true}));
      },key);
      await who().waitFor();
      const check=await page.evaluate(async()=>{
        const {db,now}=YWVecMemApp,t=now().getTime();
        const restricted=[
          [{blocked:true}],[{blockedMe:{until:t+86400000}}],[{sandbox:true}],[{rel:{hidden:true}}],
          [{rel:{unfriend:true}}],[{rel:{restrict:{dm:false}}}],[{rel:{pause:{autoResume:false}}}],
          [{},{quiet:true}],[{},{locked:true}],[{},{archived:true}],[{},{hidden:true}],[{},{deleted:true}],
          [{},{branchOf:'not-a-primary'}],[{},{mode:'novel'}]
        ];
        db.tx(()=>{
          restricted.forEach(([data,opts={}],n)=>{
            const id='private_'+n;
            db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
              id,'不列入快搜'+n,JSON.stringify({proactiveOff:true,...data}),t,t);
            db.run("INSERT INTO conversations(id,type,title,members,settings,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?,?)",
              'sealed_'+n,JSON.stringify([id]),JSON.stringify(opts),t,t,t);
          });
        });
        const lookup=body=>fetch('/api/core/find',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
        const res=await lookup({op:'shortcuts'});
        const {items}=await res.json();
        const hidden=await (await lookup({op:'shortcuts',id:'private_8'})).json();
        const bad=await lookup({op:'shortcuts',extra:true});
        return {shown:items.filter(x=>x.id.startsWith('private_')),hidden,bad:bad.status,policy:res.headers.get('Cache-Control')};
      });
      assert.deepEqual(check,{shown:[],hidden:{items:[]},bad:400,policy:'private, no-store'});
      await who().waitFor();
      const lock=val=>page.evaluate(([n,val])=>YWVecMemApp.db.run('UPDATE conversations SET settings=? WHERE id=?',
        JSON.stringify(val?{locked:true}:{}),'spot_'+n),[count-1,val]);
      await lock(true);
      await who().waitFor({state:'hidden'});
      await page.waitForFunction(()=>document.querySelector('.yq-spot.in .yq-sl')?.getAttribute('aria-busy')==='false');
      await lock(false);
      await who().waitFor();
      await page.evaluate(n=>YWQuick.setChar('probe_role_'+n,{rk:'新春葉'}),count-1);
      await panel.locator('[role=option]:has(.yq-av)').filter({hasText:'新春葉'}).waitFor();
      await input.press('Escape');
      assert.equal(await page.evaluate(()=>YWVecMemApp.db.raw.directoryListeners?.size),0);
      await page.evaluate(()=>{
        const orig=window.fetch;
        window.fetch=function(url,init){
          if(url==='/api/core/find' && JSON.parse(init.body).op==='shortcuts'){
            if(window.offlineProbe)return Promise.resolve(new Response('{}',{status:503}));
            if(window.holdProbe){
              window.blockedSignal=init.signal;
              return new Promise(resolve=>{window.continueProbe=()=>resolve(orig.apply(this,arguments));});
            }
          }
          return orig.apply(this,arguments);
        };
        window.offlineProbe=true;
        YWQuickHub.spot();
      });
      await turn('新春葉');
      await panel.locator('[data-q=retry]').waitFor();
      await page.evaluate(()=>{window.offlineProbe=false;window.holdProbe=true;});
      await panel.locator('[data-q=retry]').click();
      await page.waitForFunction(()=>window.continueProbe);
      await input.press('ArrowDown');
      const selected=()=>input.evaluate(el=>document.getElementById(el.getAttribute('aria-activedescendant'))?.textContent);
      const keep=await selected();
      assert.ok(keep);
      await page.evaluate(()=>{window.holdProbe=false;window.continueProbe();window.continueProbe=null;});
      await panel.locator('[role=option]:has(.yq-av)').filter({hasText:'新春葉'}).waitFor();
      assert.equal(await selected(),keep,'late results preserve the logical selection');
      await input.fill('');
      await page.waitForFunction(()=>document.querySelector('.yq-spot.in .yq-sl')?.textContent.includes('常用'));
      await page.evaluate(()=>{window.holdProbe=true;});
      await turn('新春葉');
      await page.waitForFunction(()=>window.continueProbe);
      await page.evaluate(()=>{
        document.dispatchEvent(new CustomEvent('yw:owner-leaving'));
        window.holdProbe=false;window.continueProbe();
      });
      assert.equal(await page.evaluate(()=>window.blockedSignal.aborted),true);
      assert.equal(await page.locator('.yq-spot input').count(),0);
      assert.equal(await page.evaluate(()=>YWVecMemApp.db.raw.directoryListeners?.size),0);
      await page.evaluate(()=>{
        const original=YWIdn.isCurrent;
        YWIdn.isCurrent=()=>false;
        try{YWQuickHub.spot();}finally{YWIdn.isCurrent=original;}
      });
      assert.equal(await page.locator('.yq-spot input').count(),0);
      console.log('Width, kana, Hans, IME, 14 visibility states, live locks, rename, recovery, abort, owner guard');
      await page.evaluate(()=>YWQuickHub.spot());
      await turn('Ｎｏｔｅｓ');
      await panel.getByRole('option',{name:'備忘錄',exact:true}).waitFor();
      assert.equal(await page.evaluate(()=>WarmthOS.launchListed('Settings.dc.html#look')),false);
      await turn('外觀與主題');
      await panel.getByRole('option',{name:'外觀與主題',exact:true}).click();
      await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page=Settings] iframe')?.contentWindow?.location.hash==='#look');
      await page.evaluate(()=>YWQuickHub.spot());
      await turn('Ｗｉｄｇｅｔｓ');
      await panel.getByRole('option',{name:'桌面小組件',exact:true}).click();
      await page.waitForFunction(()=>WarmthOS.current==='Widgets'&&document.querySelector('.wos-win.top.ready[data-page=Widgets] iframe'));
      await page.evaluate(()=>YWQuickHub.spot());
      await turn('新春葉');
      await panel.locator('[role=option]:has(.yq-av)').filter({hasText:'新春葉'}).click();
      await page.waitForFunction(n=>{
        const w=document.querySelector('.wos-win.top.ready[data-page=Main] iframe')?.contentWindow;
        return w?.WOS?.instance?.()?.__viewingConv?.()==='spot_'+n;
      },count-1,{timeout:35000});
      assert.equal(assets,2,'reuse the successfully retried module on every reopen');
      console.log('Confirmed search → appearance settings → Widgets → original direct conversation');
    }
    assert.deepEqual(errors,[]);
  }
}finally{
  await browser.close();
  srv.close();
}
