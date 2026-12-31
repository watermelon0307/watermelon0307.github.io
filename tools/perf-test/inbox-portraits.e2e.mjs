// Isolated SQL + local upload store. No model or external account.
import {localBrowser} from '../check/browser-fixture.mjs';
import assert from 'node:assert/strict';
const {page,srv,base,browser}=await localBrowser({width:370,height:740},[],{
  serve(req,res,path){
    if(/\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(path)){res.writeHead(410);res.end();return true;}
  }
});
page.setDefaultTimeout(75000);
const errors=[],remote=[];
page.on('request',req=>{if(req.url().includes('/uploads/face-test-'))remote.push(req.url().split('/').pop());});
page.on('pageerror',e=>errors.push(e.message.slice(0,96)));
try{
  await page.addInitScript(theme=>{
    if(top!==window||location.protocol!=='http:')return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const key of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(key,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme,quality:'low',sound:false}));
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.livewall','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_live',login:'live',nick:'測試'}));
    Object.defineProperty(navigator,'deviceMemory',{value:8});
  },'abyss');
  await page.addInitScript(()=>{
    if(window===top)return;
    const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
    const urls=new Set();
    window.__avatarInspector={urls,created:0,released:0};
    URL.createObjectURL=(...args)=>{const url=create(...args);++__avatarInspector.created;urls.add(url);return url;};
    URL.revokeObjectURL=url=>{if(urls.delete(url))++__avatarInspector.released;revoke(url);};
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  await page.evaluate(async({total,chats})=>{
    const {db}=YWVecMemApp,at=Date.now();
    const bytes=new Uint8Array(await (await fetch('/os/art/bluu-192.webp')).arrayBuffer());
    db.tx(()=>{
      for(let i=0;i<total;i++){
        const avatar='/uploads/face-test-'+i+'.webp';
        __yuwenLocal.files.set('/data'+avatar,bytes);
        const data={persona:'彩虹'+i+' '+('繪圖'.repeat(250)),relation:'同學',tagline:'速寫',growth:{enabled:false}};
        if(i===6)data.rel={hidden:true};
        if(i===8)data.rel={unfriend:true};
        db.run("insert into characters(id,name,kind,avatar,data,created_at,updated_at) values(?,?,?,?,?,?,?)",
          'p'+i,'角色'+i,i===3?'npc':'custom',i===137?location.origin+avatar+'?size=64':i===57?'http://[':avatar,JSON.stringify(data),at-i,at);
        if(i<chats)db.run("insert into conversations(id,type,members,last_message_at,created_at) values(?,'direct',?,?,?)",
          'dm'+i,JSON.stringify(['p'+i]),at+i+1,at-i);
      }
    });
    const real=window.fetch;
    const t=window.tally={cards:[],photos:[],messages:0,aborted:[]};
    const show=new Promise(resolve=>{window.releasePhotos=resolve;});
    window.fetch=async function(input,opts) {
      const path=String(input?.url||input),url=new URL(path,location.href);
      const picture=path.match(/^\/uploads\/face-test-(\d+)\.webp$/);
      if(picture){
        const n=Number(picture[1]);
        t.photos.push(n);
        opts?.signal?.addEventListener('abort',()=>t.aborted.push(n),{once:true});
        await show;
        if(t.hold){
          t.hold=false;
          // Real local bytes, deliberately late completion after the account switch.
          const response=await real.call(this,input,opts);
          await new Promise(resume=>{window.heldPortrait={resume,signal:opts?.signal};});
          return response;
        }
      }
      if(url.pathname==='/api/conversations' && url.searchParams.has('latest')) t.messages++;
      if(url.pathname!=='/api/characters')return real.call(this,input,opts);
      const r=await real.call(this,input,opts);
      const text=await r.clone().text();
      const value=JSON.parse(text);
      const rows=Array.isArray(value)?value:value.rows||[];
      t.cards.push({url:url.search,bytes:new TextEncoder().encode(text).length,n:rows.length,
        npc:rows.some(c=>c.id==='p3'),off:rows.filter(c=>c.id==='p6'||c.id==='p8'||Number(c.id?.slice(1))>=chats).length});
      return r;
    };

  },{total:500,chats:140});
  await page.evaluate(()=>WarmthOS.nav('Main.dc.html'));
  const el=page.locator('.wos-win.top.ready iframe[src*="Main.dc.html"]');
  await el.waitFor();
  const f=page.frames().find(f=>f.url().includes('/Main.dc.html'));
  await f.waitForFunction(()=>WOS.instance()?.__live?.keyOfConv?.dm9 && document.querySelector('[data-wx="open"]'));
  const read=()=>page.evaluate(()=>tally);
  const paint=()=>f.waitForFunction(()=>[...document.querySelectorAll('[data-wx="open"] img[data-wos-portrait]')]
    .some(img=>img.src.startsWith('blob:') && img.naturalWidth>0));
  const scroll=ratio=>f.evaluate(ratio=>{
    const sc=document.querySelector('[data-wx="open"]').closest('.wx-scroll');
    sc.scrollTop=sc.scrollHeight*ratio;
  },ratio);
  const burst=()=>page.evaluate(()=>{
    for(let i=0;i<6;i++)YWVecMemApp.bus.publish({type:'refresh',scope:'conversations'});
  });
  const reload=()=>f.evaluate(()=>WOS.instance().__live.reload());
  // Replace real, visible rows while their first bytes are still pending.
  // New thumbnails should share the in-flight reads. They must not paint
  // until observed, or carry any data over to a new account.
  await page.waitForFunction(()=>tally.photos.length>1);
  await f.waitForFunction(()=>!!window.WXM?.kit);
  await f.evaluate(async()=>{
    WXM.kit.repaint();
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())));
  });
  const detached=await page.evaluate(()=>{releasePhotos();return tally.aborted.slice()});
  await paint();
  const initial=await read(),first=initial.cards[0];
  console.log('visible first reads, unique, aborted',initial.photos.length,new Set(initial.photos).size,detached.length);
  assert.equal(initial.cards.length,1);
  assert.equal(first.url,'?view=inbox');
  assert.equal(first.n,138);
  assert.ok(first.npc);
  assert.equal(first.off,0);
  assert.ok(initial.photos.length>0 && initial.photos.length<30);
  assert.equal(new Set(initial.photos).size,initial.photos.length);
  assert.deepEqual(await f.evaluate(()=>{
    const {charOf,keyOfConv}=WOS.instance().__live;
    const c=charOf[keyOfConv.dm3];
    return [Object.keys(charOf).length,c.id,c.data.persona,c.data.relation];
  }),[138,'p3','彩虹3 '+'繪圖'.repeat(250),'同學']);
  assert.deepEqual(await f.evaluate(()=>{
    const inst=WOS.instance(),l=inst.__live;
    return [inst.CH[l.keyOfConv.dm57].pic,inst.CH[l.keyOfConv.dm137].pic,
      WOS.portraitSource('../uploads/face-test-137.webp'),WOS.portraitSource('/uploads/.broken')];
  }),['','','/uploads/face-test-137.webp','']);
  await reload();
  const next=await read();
  assert.equal(next.cards.length,2);
  assert.ok(next.cards[1].url.includes('&since='));
  assert.ok(next.cards[1].bytes<100 && !next.cards[1].n);
  // 138 visible conversations share a virtual window. A typing update changes
  // the slot HTML without changing the outer list. It must not steal the pointer.
  await page.addStyleTag({content:'#wos-island{display:none!important}'});
  const live=f.locator('.wf-slot .wxm-sw').nth(1);
  await live.waitFor();
  const rect=await live.boundingBox(),y=rect.y+rect.height/2;
  const frames=()=>f.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  await live.evaluate(el=>{
    window.testSwipeRow=el;
    el.addEventListener('pointerdown',e=>window.testPointerId=e.pointerId,{once:true});
  });
  await page.mouse.move(rect.x+.77*rect.width,y);
  await page.mouse.down();
  await page.mouse.move(rect.x+.41*rect.width,y);
  await frames();
  const key=await live.getAttribute('data-k');
  const visible=await f.locator('.wf-slot').count();
  assert.ok(visible>=2 && visible<32);
  await f.evaluate(key=>{
    if(!testSwipeRow.hasPointerCapture(testPointerId))throw Error('pointer not captured');
    WOS.instance().setState({typing:key});
  },key);
  await frames();
  await frames();
  const kept=await f.evaluate(()=>testSwipeRow.isConnected && testSwipeRow.hasPointerCapture(testPointerId));
  await page.mouse.move(rect.x+.15*rect.width,y);
  await page.mouse.up();
  await frames();
  assert.equal(kept,true,'virtual window lost its captured row');
  assert.equal(await f.locator('.wxm-acts').count(),1);
  assert.equal(await live.getAttribute('data-k'),key);
  assert.match(await live.innerText(),/輸入中/);
  await f.evaluate(key=>{
    // Move the conversation to the top. A stale action at slot #2 must close.
    const inst=WOS.instance();
    inst.__live.convOf[key].lastMessageAt=Date.now()+60000;
    inst.setState({typing:null});
  },key);
  await f.waitForFunction(key=>{
    const row=document.querySelectorAll('.wf-slot [data-wx="open"]')[1];
    return row && row.dataset.k!==key;
  },key,{timeout:6000});
  assert.equal(await f.locator('.wxm-acts').count(),0);
  assert.notEqual(await live.getAttribute('data-k'),key);
  await f.evaluate(()=>{delete window.testPointerId;delete window.testSwipeRow});
  console.log('✓ virtualized swipe retains capture while typing and cancels after reorder',visible);
  await scroll(.5);
  await page.waitForFunction(()=>tally.photos.some(i=>i>=55 && i<=83));
  await paint();
  assert.ok((await read()).photos.length<60);
  console.log('direct profiles, visible portraits, unchanged revision',first.n,initial.photos.length,first.bytes,next.cards[1].bytes);

  await f.evaluate(()=>dispatchEvent(new Event('wos:cover')));
  await burst();
  await page.waitForTimeout(240);
  assert.equal((await read()).messages,next.messages);
  await f.evaluate(()=>dispatchEvent(new Event('wos:uncover')));
  await page.waitForFunction(n=>tally.cards.length>n,next.cards.length);
  await paint();
  await page.waitForTimeout(180);
  const resumed=await read();
  assert.equal(resumed.messages,next.messages+1);
  assert.equal(resumed.cards.length,next.cards.length+1);

  await page.evaluate(()=>YWVecMemApp.db.run("UPDATE characters SET name='新角色' WHERE id='p10'"));
  await burst();
  await f.waitForFunction(()=>{
    const l=WOS.instance().__live;
    return l.charOf[l.keyOfConv.dm10]?.name==='新角色';
  });
  await page.waitForTimeout(180);
  const changed=await read();
  assert.equal(changed.messages,resumed.messages+1);
  assert.equal(changed.cards.length,resumed.cards.length+1);
  assert.equal(changed.cards.at(-1).n,138);
  // A change to membership alone must invalidate the roster too.
  await page.evaluate(()=>YWVecMemApp.db.run("UPDATE conversations SET members=? WHERE id='dm12'",JSON.stringify(['p456'])));
  await reload();
  assert.deepEqual(await f.evaluate(()=>{
    const l=WOS.instance().__live;
    return [l.charOf[l.keyOfConv.dm12].id,Object.values(l.charOf).some(x=>x.id==='p12')];
  }),['p456',false]);
  console.log('hidden refreshes deferred, foreground burst coalesced, character and conversation writes invalidate');

  await page.evaluate(()=>{tally.hold=true;});
  await scroll(1);
  await page.waitForFunction(()=>!!window.heldPortrait);
  const before=(await read()).messages;
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'next'}})));
  await page.waitForFunction(()=>heldPortrait.signal?.aborted);
  await page.evaluate(()=>heldPortrait.resume());
  await burst();
  await reload();
  await page.waitForTimeout(240);
  assert.equal((await read()).messages,before);
  assert.deepEqual(await f.evaluate(()=>[
    __avatarInspector.urls.size,document.querySelectorAll('img[data-wos-portrait][src]').length,
    [...document.querySelectorAll('[data-wx="open"]')].some(el=>el.offsetWidth)
  ]),[0,0,false]);
  assert.deepEqual(remote,[]);
  assert.deepEqual(errors,[]);
  console.log('all local portrait URLs released, stale reads cancelled, no upload path sent to the network');
}finally{await browser.close();srv.close();}
