// Hold the real WOS bridge at the first roster request, then fail each
// stage separately. Real SQLite data, isolated origin and no model traffic.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

let omit=false;
function instrument(){
  if(!location.pathname.endsWith('/Moments.dc.html'))return;
  const original=WOS.api;
  const audit=window.audit={roster:0,feed:0,writes:0,seed:[]};
  const seen=new MutationObserver(records=>{
    for (const record of records) for(const node of record.addedNodes){
      if(node.nodeType!==1)continue;
      const cards=node.matches('article[data-moment]')?[node]:node.querySelectorAll('article[data-moment]');
      for(const card of cards)if(+card.dataset.moment<=50)audit.seed.push(card.dataset.moment);
    }
  });
  seen.observe(document,{childList:true,subtree:true});
  WOS.api=async function(path,options){
    if(path==='/api/characters'){
      ++audit.roster;
      if(audit.roster===1) {
        await new Promise(resolve=>window.finishFirst=resolve);
        throw Error('fixture roster offline');
      }
    }
    if(path==='/api/feed'){
      ++audit.feed;
      if(audit.feed===1)throw Error('fixture feed offline');
    }
    if(options?.body!==undefined)++audit.writes;
    return original.call(this,path,options);
  };
}
const {browser,page,base,srv}=await localBrowser({width:320,height:568},[],{
  mobileTouch:true,
  serve(req,res,file,type) {
    if(omit && file==='os/moments-live.js') {
      res.writeHead(200,{'content-type':type}).end();
      return true;
    }
    if(file!=='os/bridge.js')return false;
    res.writeHead(200,{'content-type':type}).end(readFileSync(file,'utf8')+'\n;('+instrument+')();');
    return true;
  }
});
try{
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    if(top!==window || location.protocol!=='http:')return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const key of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(key,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.frames.equip',JSON.stringify({chars:{unrelated:{}}}));
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_feed',login:'fixture',nick:'測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
  const role=await page.evaluate(async()=>{
    YWVecMemApp.db.setSetting('angel:sim',false);
    YWVecMemApp.db.setSetting('yw:initMode','none');
    const res=await fetch('/api/characters',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({name:'森青',data:{age:24,occupation:'編輯'}})});
    if(!res.ok)throw Error('creation failed');
    const id=(await res.json()).character.id;
    YWVecMemApp.db.run("INSERT INTO posts(id,author_type,author_id,content,created_at) VALUES('start-feed','character',?,'校刊到囉',?)",id,Date.now());
    return id;
  });
  assert.ok(await page.evaluate(()=>WarmthOS.nav('Moments.dc.html')));
  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page=Moments] iframe')
    ?.contentWindow?.finishFirst,null,{timeout:30000});
  const child=page.frames().find(f=>f.url().includes('/Moments.dc.html'));
  const audit=()=>child.evaluate(()=>audit);
  await child.waitForFunction(()=>!!window.FrameWear);
  const first=await child.evaluate(()=>{
    const i=WOS.instance();
    return {members:i.state.data.groups.flatMap(g=>g.mem).length,people:i.NPCS.length,posts:i.state.data.posts.length,notes:i.state.data.notes.length,
      count:document.querySelectorAll('#dc-root article[data-moment]').length,seen:audit.seed.length,reads:audit.roster};
  });
  console.log('Pending',first);
  assert.deepEqual(first,{members:0,people:0,posts:0,notes:0,count:0,seen:0,reads:1});
  await child.waitForFunction(()=>document.querySelector('.feed-hint')?.textContent.includes('讀取'));
  const skin=async id=>{
    assert.ok(await child.evaluate(id=>WCS.set(id),id));
    await child.waitForFunction(id=>document.documentElement.dataset.chatStyle===id,id);
    await child.evaluate(()=>new Promise(resolve=>{
      requestAnimationFrame(()=>requestAnimationFrame(resolve));
    }));
  };
  const report=()=>child.evaluate(()=>{
    const node=document.querySelector('.feed-notice button')||document.querySelector('.feed-notice');
    if(!node)return 'missing';
    const r=node.getBoundingClientRect(), x=r.x+r.width/2, y=r.y+r.height/2,
      hit=document.elementFromPoint(x,y);
    // yw-hit extends the effective target outside the painted rectangle.
    // Test actual hit detection in the scaled frame, including clipping.
    let target=0;
    while(target<64 && [[0,-1],[0,1],[1,0],[-1,0]].every(([dx,dy])=>
      node.contains(document.elementFromPoint(x+dx*(target+.5),y+dy*(target+.5))))) target++;
    return [document.documentElement.dataset.chatStyle,
      document.getElementById('mroot').classList.contains('wxm-time')||document.getElementById('mroot').classList.contains('som-time'),
      Math.round(y),target*2,!!hit && node.contains(hit),hit?.className?.baseVal||hit?.className||''];
  });
  for(const id of ['green','dusk','ink']){
    await skin(id);
    console.log('Waiting',await report());
    assert.ok(await child.locator('.feed-notice').isVisible(),'Loading in '+id);
  }
  await skin('warmth');
  const failure=async()=>{
    await child.waitForFunction(()=>WOS.instance().state.feedRead==='failed' && document.querySelector('.feed-notice button'));
    assert.ok(await child.evaluate(()=>{
      const button=document.querySelector('.feed-notice button'),r=button.getBoundingClientRect();
      return r.bottom<document.querySelector('#mroot .dock').getBoundingClientRect().top &&
        button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }),'retry must be reachable above dock');
  };
  await child.evaluate(()=>finishFirst());
  await failure();
  for(const id of ['green','dusk','ink']){
    await skin(id);
    console.log('Retry',await report());
    const button=child.locator('.feed-notice button');
    await button.scrollIntoViewIfNeeded();
    const pos=await report();
    console.log('After scroll',pos);
    assert.ok(pos[1] && pos[3]>=44 && pos[4],'Retry in '+id);
  }
  await skin('warmth');
  assert.deepEqual(await audit(),{roster:1,feed:0,seed:[],writes:0});
  await child.evaluate(()=>{
    const button=document.querySelector('.feed-notice button');
    button.click();button.click();
  });
  await failure();
  assert.deepEqual(await audit(),{roster:2,feed:1,seed:[],writes:0});
  assert.equal(await child.evaluate(()=>WOS.instance().__momentFrameId('森青')),role);
  await child.locator('.feed-notice button').tap();
  await child.waitForFunction(()=>WOS.instance().state.feedRead==='' && document.querySelector('#dc-root article[data-moment]')?.textContent.includes('校刊到囉'));
  assert.deepEqual(await audit(),{roster:2,feed:2,seed:[],writes:0});
  await child.waitForFunction(()=>JSON.parse(localStorage.getItem('warmth.moments')||'null')?.posts.some(p=>p.srv==='start-feed'));
  const before=await child.evaluate(()=>localStorage.getItem('warmth.moments'));
  const reload=async()=>{
    const loaded=page.waitForEvent('framenavigated',f=>f===child&&f.url().includes('/Moments.dc.html'));
    await child.evaluate(()=>location.reload());
    await loaded;
  };
  await reload();
  await child.waitForFunction(()=>!!window.finishFirst);
  await child.evaluate(()=>finishFirst());
  await failure();
  assert.ok(await child.evaluate(()=>document.querySelector('#dc-root article[data-moment]')?.textContent.includes('校刊到囉')));
  assert.equal(await child.evaluate(()=>localStorage.getItem('warmth.moments')),before);
  omit=true;
  await reload();
  await child.waitForFunction(()=>document.querySelector('section[role=alert] button') &&
    document.documentElement.dataset.wosRetry==='adapter').catch(async e=>{
      console.error(errors,await child.evaluate(()=>[!!window.__momentsLive,document.documentElement.dataset.wosRetry]));
      throw e;
    });
  assert.equal(await child.locator('section[role=alert] button').count(),2);
  assert.equal(await child.evaluate(()=>localStorage.getItem('warmth.moments')),before);
  omit=false;
  await child.locator('section[role=alert] button').first().tap();
  await child.waitForFunction(()=>!!window.finishFirst && !document.documentElement.dataset.wosRetry);
  assert.deepEqual(errors,[]);
  console.log('PASS Moments startup, failure, retry, retained timeline and missing controller');
}finally{await browser.close();srv.close();}
