// Real, disposable SQLite and IndexedDB on loopback only.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const errors=[];
let classic=false;
const {browser,page,srv,base}=await localBrowser({width:390,height:844},[],{mobileTouch:true,serve(req,res,path){
  if(classic&&path==='warmth-os.js'){
    res.writeHead(200,{'Content-Type':'text/javascript'}).end(
      'document.documentElement.classList.add("wos-legacy");document.documentElement.classList.remove("wos-boot")');
    return true;
  }
  if(/\.(mp3|aac|wav|ogg|m4a|opus)$/.test(path)){res.writeHead(403).end();return true;}
}});
page.setDefaultTimeout(18000);
page.on('pageerror',e=>{errors.push(e.message);console.log('page error',e.message)});
try{
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_cursor',login:'test',nick:'測試'})
    }))localStorage.setItem(k,v);
  });
  const url=base+'/index.html?from=intro';
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal&&window.WarmthOS?.homeReady&&WarmthOS.visible,null,{timeout:45000});
  const ts=await page.evaluate(async()=>{
    const {db,now}=YWVecMemApp,stamp=now().getTime()-120000;
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    db.tx(()=>{
      for(let r=1;r<=5;r++){
        const id='reader_'+r,cid='room_'+r;
        db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
          id,'會話角色 '+r,JSON.stringify({proactiveOff:true}),stamp,stamp);
        db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
          cid,JSON.stringify([id]),stamp,stamp,stamp-1000);
        for(let j=1;j<=150;j++){
          const tool=(r===2&&j>50&&j<=90)||(r===3&&j>90)||(r===4&&j>30&&j<=90);
          db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,?,?,?)",
            'read_'+r+'_'+j,cid,id,tool?'tool':'text',tool||(r===5&&j>30&&j<=90)?'':'第'+j+'則測試',r===5?0:stamp);
        }
      }
    });
    await __yuwenLocal.flush();
    return stamp;
  });
  await page.evaluate(()=>WarmthOS.nav('Main.dc.html'));
  await page.locator('.wos-win.top.ready iframe[src*="Main.dc.html"]').waitFor({timeout:30000});
  const frame=page.frames().find(f=>f.url().includes('/Main.dc.html'));
  await frame.waitForFunction(()=>!!window.WOS?.instance()?.__live?.keyOfConv?.room_4,null,{timeout:30000});
  const select=async n=>{
    await frame.evaluate(n=>WOS.instance().__openConv('room_'+n),n);
    await frame.waitForFunction(n=>{
      const i=WOS.instance();
      return i.__viewingConv?.()==='room_'+n&&i.__threadLoaded(i.state.who)&&document.querySelector('#draft');
    },n);
  };
  const ids=()=>frame.evaluate(()=>{
    const i=WOS.instance();
    return i.state.threads[i.state.who].map(m=>m.sid);
  });
  const older=()=>frame.evaluate(async()=>{
    const i=WOS.instance();
    return i.__loadOlder(i.state.who,{rejectOnError:true});
  });
  const openStory=async()=>{
    await frame.waitForFunction(()=>!!window.WarmthVN && !!WOS.instance()?.__vn);
    await frame.evaluate(()=>WarmthVN.open());
    await frame.waitForFunction(()=>WarmthVN.active&&document.querySelector('[data-a="log"]'));
    await frame.locator('[data-a="log"]').first().click();
    await frame.locator('.vn-log').waitFor({state:'attached'});
  };
  const readStory=()=>frame.locator('.vn-log p').allTextContents();
  const storyPage=async()=>{
    await frame.locator('.vn-older').click();
    await frame.waitForFunction(()=>document.querySelector('.vn-older')?.textContent!=='載入中…');
    return readStory();
  };
  const nums=(lo,hi=150)=>Array.from({length:hi-lo+1},(_,i)=>i+lo);
  const sids=(room,list)=>list.map(i=>'read_'+room+'_'+i);
  const labels=list=>list.map(i=>'第'+i+'則測試');
  const api=async (room,query)=>frame.evaluate(([n,q])=>WOS.api('/api/conversations/room_'+n+'/messages?'+q),[room,query]);
  assert.equal((await api(1,'limit=-1')).length,0);
  assert.equal((await api(1,'limit=999')).length,100);
  assert.equal((await api(1,'limit=bad')).length,50);
  const before='before='+ts+'&beforeId=read_4_91&limit=50';
  assert.equal((await api(1,before)).length,0,'another conversation cannot supply a cursor');
  assert.equal((await api(4,before)).length,50,'the original tool events remain available');
  assert.deepEqual((await api(4,before+'&view=story')).map(m=>m.id),sids(4,nums(1,30)));

  await select(2);
  assert.deepEqual(await ids(),sids(2,nums(91)));
  assert.equal(await older(),40);
  assert.deepEqual(await ids(),sids(2,[...nums(11,50),...nums(91)]));
  assert.equal(await older(),10);
  assert.deepEqual(await ids(),sids(2,[...nums(1,50),...nums(91)]));
  assert.equal(await older(),0);
  await select(3);
  assert.deepEqual(await ids(),sids(3,nums(31,90)));
  assert.equal(await older(),30);
  assert.deepEqual(await ids(),sids(3,nums(1,90)));
  assert.equal(await older(),0);
  console.log('PASS filtered prefix, filtered middle, scoped cursor, query bounds');

  await select(1);
  await openStory();
  assert.deepEqual(await readStory(),labels(nums(91)));
  // Pause the real response just before delivery, then replace the panel.
  await frame.evaluate(()=>{
    const orig=WOS.api;
    window.reads={count:0,fail:false};
    WOS.api=async function(url,opts){
      if(!url.includes('view=story'))return orig(url,opts);
      const n=++reads.count,rows=await orig(url,opts);
      if(n===1){
        reads.signal=opts.signal;
        await new Promise(resolve=>{reads.resume=resolve});
      }
      if(reads.fail)throw new Error('test: history unavailable');
      return rows;
    };
    const button=document.querySelector('.vn-older');
    button.click();button.click();
  });
  await frame.waitForFunction(()=>!!reads.resume);
  assert.equal(await frame.evaluate(()=>reads.count),1);
  const closeLog=async()=>{
    await frame.evaluate(()=>document.querySelector('.vn-older').closest('.vn-panel').querySelector('[data-p="close"]').click());
    await frame.locator('.vn-log').waitFor({state:'detached'});
  };
  await closeLog();
  assert.equal(await frame.evaluate(()=>reads.signal.aborted),true);
  await frame.locator('[data-a="log"]').first().click();
  await frame.locator('.vn-log').waitFor({state:'attached'});
  await frame.evaluate(async()=>{reads.resume();reads.fail=true;await new Promise(requestAnimationFrame)});
  assert.deepEqual(await readStory(),labels(nums(91)),'no response leaked into the replacement panel');
  assert.deepEqual(await storyPage(),labels(nums(91)));
  assert.equal(await frame.locator('.vn-older').isEnabled(),true);
  assert.match(await frame.locator('.vn-older').textContent(),/再試/);
  const anchor=async()=>frame.evaluate(()=>{
    const p=document.querySelector('.vn-log').closest('.vn-pb');
    return [...p.querySelectorAll('li p')].find(el=>el.textContent==='第91則測試').getBoundingClientRect().top-p.getBoundingClientRect().top;
  });
  await frame.evaluate(()=>{
    reads.fail=false;
    document.querySelector('.vn-log').closest('.vn-pb').scrollTop=0;
  });
  const at=await anchor();
  // Use a finger at the visible control's position. Locator.click() can
  // scroll the target before pointerdown, changing the very offset we test.
  const b=await frame.locator('.vn-older').boundingBox();
  await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  await frame.waitForFunction(()=>document.querySelectorAll('.vn-log p').length===110);
  assert.deepEqual(await readStory(),labels(nums(41)));
  const drift=Math.abs((await anchor())-at);
  assert.ok(drift<3,'backlog anchor drift '+drift);
  assert.deepEqual(await storyPage(),labels(nums(1)));
  assert.equal(await frame.locator('.vn-older').isDisabled(),true);
  await frame.evaluate(()=>WarmthVN.close());
  await frame.locator('.vn-log').waitFor({state:'detached'});
  for(const n of [4,5]){
    await select(n);
    await openStory();
    assert.deepEqual(await readStory(),labels(nums(91)));
    assert.deepEqual(await storyPage(),labels([...nums(1,30),...nums(91)]));
    assert.ok(await frame.locator('.vn-older').isDisabled());
    await frame.evaluate(()=>WarmthVN.close());
    await frame.locator('.vn-log').waitFor({state:'detached'});
    assert.equal(await older(),20);
    assert.equal(await older(),10);
    await frame.evaluate(()=>WOS.instance().__loadThread(WOS.instance().state.who));
    assert.deepEqual(await ids(),sids(n,[...nums(1,30),...nums(91)]),'refresh restores equal-time depth including imported zero timestamps');
  }
  console.log('PASS same-time story, single request, close/retry, filtered pages, anchor drift',drift);
  // Exercise the fallback surface with the same database and routing.
  classic=true;
  await page.goto(url+'#/chat/room_1',{waitUntil:'domcontentloaded'});
  const sc=page.locator('.chat-scroll');
  const classicIds=()=>sc.locator('[data-id]').evaluateAll(nodes=>nodes.map(n=>n.dataset.id));
  const count=(room,n)=>page.waitForFunction(([room,n])=>document.querySelectorAll('.chat-scroll [data-id^="read_'+room+'_"]').length===n,[room,n],{timeout:35000});
  await count(1,50);
  assert.deepEqual(await classicIds(),sids(1,nums(101)));
  await page.waitForFunction(()=>document.querySelector('.chat-scroll').scrollTop>200);
  for(const n of [100,150]){
    const old=await sc.evaluate(el=>{
      el.scrollTop=18;
      const first=el.querySelector('[data-id]');
      const info={id:first.dataset.id,top:first.getBoundingClientRect().top-el.getBoundingClientRect().top};
      for(let j=0;j<4;j++)el.dispatchEvent(new Event('scroll'));
      return info;
    });
    await count(1,n);
    assert.deepEqual(await classicIds(),sids(1,nums(151-n)));
    const shift=await sc.evaluate((el,{id,top})=>{
      const node=el.querySelector('[data-id="'+id+'"]');
      return node.getBoundingClientRect().top-el.getBoundingClientRect().top-top;
    },old);
    assert.ok(Math.abs(shift)<3,'classic anchor shift '+shift);
  }
  await page.goto(url+'#/chat/room_2?m=read_2_3&at='+ts,{waitUntil:'domcontentloaded'});
  await count(2,110);
  assert.deepEqual(await classicIds(),sids(2,[...nums(1,50),...nums(91)]));
  await sc.locator('[data-id="read_2_3"]').waitFor();
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.get(
    "SELECT count(*) AS n FROM messages WHERE conversation_id LIKE 'room_%'"
  ).n),750);
  assert.deepEqual(errors,[]);
  console.log('PASS classic scroll burst, search jump, no lost or duplicate rows');
}finally{await browser.close();srv.close()}
