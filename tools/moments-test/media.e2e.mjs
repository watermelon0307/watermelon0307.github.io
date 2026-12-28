// A local SQLite account, an actual uploaded PNG and two real OS frames.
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
  const outbound=[];
  page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/uploads/'))outbound.push(r.resourceType());});
  await page.addInitScript(()=>{
    if(!location.pathname.endsWith('/Moments.dc.html'))return;
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    const make=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
    window.made=new Set();
    window.freed=new Set();
    URL.createObjectURL=blob=>{
      const url=make(blob);
      if(blob.size===top.fixtureBytes)made.add(url);
      return url;
    };
    URL.revokeObjectURL=url=>{if(made.has(url))freed.add(url);revoke(url);};
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
  await page.evaluate(async()=>{
    const canvas=document.createElement('canvas');
    canvas.width=16;canvas.height=16;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#2076a3';ctx.fillRect(0,0,16,16);
    const data=new FormData();
    data.append('file',await new Promise(done=>canvas.toBlob(done)),'sample.png');
    // The local storage API returns bytes with no Content-Type header.
    window.fixtureBytes=data.get('file').size;
    const up=await fetch('/api/upload',{method:'POST',body:data});
    if(!up.ok)throw Error('upload '+up.status);
    const {url}=await up.json();
    if(!url?.startsWith('/uploads/'))throw Error('missing local reference');
    const r=await fetch('/api/characters',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({name:'藍墨水',avatar:url,data:{age:25,occupation:'校刊編輯'}})});
    const id=(await r.json()).character.id;
    const db=YWVecMemApp.db;
    db.run("INSERT INTO posts(id,author_type,author_id,content,images,created_at) VALUES('photo-fixture','character',?,'今日校刊',?,?)",
      id,JSON.stringify([url]),Date.now());
    window.photo=url;
    window.reads=0;
    const send=window.fetch;
    window.fetch=function(p,o){if(p===photo)reads++;return send.call(this,p,o);};
  });
  await page.evaluate(()=>WarmthOS.nav('Main.dc.html'));
  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page=Main]')&&
    !document.querySelector('.wos-moving,.wos-slash'));
  const main=page.frames().find(f=>f.url().includes('Main.dc.html'));
  const show=()=>main.evaluate(()=>WOS.openNested('Moments'));
  await show();
  await page.waitForFunction(()=>document.querySelector('[data-page=Main] iframe')?.contentDocument
    ?.querySelector('.wos-nest iframe')?.contentWindow?.WOS?.instance()?.__live,null,{timeout:30000});
  const child=page.frames().find(f=>f.url().includes('Moments.dc.html'));
  await child.waitForFunction(()=>WOS.instance().state.data.posts.some(p=>p.srv==='photo-fixture'));
  const selector='article[data-moment] button[aria-label="查看 藍墨水"]';
  await child.locator(selector).first().waitFor({state:'attached'});
  const snap=()=>child.evaluate(async selector=>{
    const avatar=document.querySelector(selector);
    const item=avatar.closest('article');
    const extract=el=>getComputedStyle(el).backgroundImage.match(/blob:[^"')\s]+/)?.[0];
    const id=extract(avatar);
    let decoded=false;
    if(id){
      const img=new Image();img.src=id;
      await img.decode();
      const cv=document.createElement('canvas'),ctx=cv.getContext('2d');
      ctx.drawImage(img,0,0);
      decoded=img.naturalWidth===16&&ctx.getImageData(2,2,1,1).data[2]===163;
    }
    const shared=!!id && Array.from(item.querySelectorAll('*')).some(node=>node!==avatar&&extract(node)===id);
    const persisted=localStorage.getItem('warmth.moments')||'';
    return {reads:top.reads,made:made.size,freed:freed.size,decoded,shared,
      durable:persisted.includes(top.photo)&&!persisted.includes('blob:')};
  },selector);
  await child.waitForTimeout(550);
  const first=await snap();
  const rounds=[];
  for(let i=0;i<5;i++){
    await main.evaluate(()=>WOS.closeNested());
    await child.waitForFunction(()=>document.documentElement.classList.contains('wos-covered'),null,{polling:40});
    await show();
    await child.waitForFunction(()=>!document.documentElement.classList.contains('wos-covered'),null,{polling:40});
    await child.waitForTimeout(500);
    rounds.push(await snap());
  }
  // Build 48 off-screen thumbnails from real uploads. Only the original
  // avatar remains on screen when the budget falls from 96 to 40.
  const photos=await page.evaluate(async()=>{
    const file=await (await fetch(photo)).blob(),urls=[];
    for(let i=0;i<48;i++){
      const form=new FormData();
      form.append('file',file.slice(0,file.size,'image/png'),'sample.png');
      const res=await fetch('/api/upload',{method:'POST',body:form});
      urls.push((await res.json()).url);
    }
    return urls;
  });
  assert.equal(new Set(photos).size,48);
  const measured=await child.evaluate(async urls=>{
    for(const url of urls)await new Promise((done,fail)=>WOS.watchUpload(url,v=>v?done():fail(Error('load'))));
    const before=made.size-freed.size;
    WarmthFluid.save({...WarmthFluid.config,lowMemory:true});
    const low=made.size-freed.size;
    WarmthFluid.save({...WarmthFluid.config,lowMemory:false});
    for(const url of urls)await new Promise((done,fail)=>WOS.watchUpload(url,v=>v?done():fail(Error('reload'))));
    const restored=made.size-freed.size;
    WarmthFluid.save({...WarmthFluid.config,saveData:true});
    return {before,low,restored,saver:made.size-freed.size};
  },photos);
  assert.deepEqual(measured,{before:49,low:40,restored:49,saver:40});
  const visible=await snap();
  assert.ok(visible.decoded && visible.shared && visible.durable);
  const retired=await child.evaluate(()=>{
    top.document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'another-reader'}}));
    return {made:made.size,freed:freed.size};
  });
  const results={first,rounds,retired,httpRequests:outbound.length,errors};
  console.log(JSON.stringify(results));
  if(process.env.MEDIA_OUT)writeFileSync(process.env.MEDIA_OUT,JSON.stringify(results,null,2)+'\n');
  assert.deepEqual(errors,[]);
  assert.ok(first.decoded&&first.shared&&first.durable);
  assert.equal(outbound.length,0);
  assert.equal(first.made,1);
  for(const r of rounds)assert.deepEqual(r,first);
  assert.ok(retired.made>49 && retired.made===retired.freed);
} finally {await context.close();await browser.close();srv.close();}
