// Use the real tablet profile, contact picker, SQLite and owner lifecycle.
import {localBrowser} from '../check/browser-fixture.mjs';
import assert from 'node:assert/strict';
const {page,srv,base,browser}=await localBrowser({width:1080,height:770},[],{
  serve(req,res,path){
    if(/\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(path)){res.writeHead(410);res.end();return true;}
  }
});
page.setDefaultTimeout(75000);
const errors=[];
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
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const total=await page.evaluate(async()=>{
    const db=YWVecMemApp.db,at=Date.now();
    // Large, local-only avatars. Opening a single contact never needs the rest.
    const photo='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36"><!--'+'x'.repeat(4500)+'--><rect width="36" height="36" fill="green"/></svg>');
    for(let i=0;i<500;i++)db.run("insert into characters(id,name,kind,data,avatar,created_at,updated_at) values(?,?,?,?,?,?,?)",
      'person'+i,'朋友'+i,i===4?'npc':'custom',JSON.stringify({persona:'不要傳到設定頁'.repeat(55),relation:'同學',
        blocked:i===3?{at:30,reason:'private-blocked-reason'}:null}),photo,at+i,at);
    const old=await (await fetch('/api/characters')).text();
    const q=window.profileTest={full:0,settings:[],rows:[],batches:[],legacy:false};
    const real=window.fetch.bind(window);
    window.fetch=async(input,init)=>{
      const url=new URL(input?.url||input,location.href);
      if(url.pathname==='/api/proactive' && url.searchParams.get('view')!=='count'){
        const method=init?.method||input?.method||'GET';
        const result=await real(input,init);
        const src=await result.clone().text();
        const x=JSON.parse(src);
        q.settings.push({method,view:url.searchParams.get('view'),size:src.length,chars:x.chars?.length,fields:Object.keys(x.chars?.[0]||{}).sort()});
        if(q.hold && method==='PUT'){
          q.hold=false;
          await new Promise(res=>q.release=res);
        }
        return result;
      }
      if(url.pathname!=='/api/characters')return real(input,init);
      if(!url.search)q.full++;
      const view=url.searchParams.get('view');
      if(view!=='friend-cards')return real(input,init);
      const batch=url.searchParams.getAll('avatar');
      if(batch.length)q.batches.push(batch);
      if(q.fail){q.fail=false;return new Response('{}',{status:503});}
      const result=await real(q.legacy?'/api/characters':input,init);
      if(!batch.length){
        const source=await result.clone().text();
        const {revision,unchanged,rows}=JSON.parse(source);
        q.rows.push({revision,unchanged,n:rows?.length,bytes:new TextEncoder().encode(source).length,
          containsSecret:/不要傳到設定頁|private-blocked-reason|data:image|persona|wallet/.test(source)});
        if(q.wait){
          q.wait=false;
          await new Promise(resolve=>{q.held={resolve,signal:init.signal};});
        }
      }
      return result;
    };
    return new TextEncoder().encode(old).length;
  });
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html'));
  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready iframe[src*="Settings.dc.html"]')?.contentDocument?.querySelector('#stmain .me-pane.sh-on[data-pane=profile] .me-pf'));
  const f=page.frames().find(f=>f.url().includes('Settings.dc.html'));
  const metrics=()=>page.evaluate(()=>({full:profileTest.full,rows:profileTest.rows,pictures:profileTest.batches.flat().length,longest:Math.max(0,...profileTest.batches.map(a=>a.length))}));
  const friends=f.locator('.me-pane[data-pane=friends]');
  const search=friends.locator('input[type=search]');
  const enter=()=>f.locator('.sh-cat[data-cat="friends"]').click();
  const row=id=>friends.locator('.me-frow[data-id="person'+id+'"]');
  const ready=el=>el.first().waitFor({state:'visible',timeout:8500});
  const update=()=>page.evaluate(()=>YWVecMemApp.bus.publish({type:'refresh',scope:'characters'}));
  await page.waitForTimeout(490);
  const start=await metrics();
  await enter();
  await ready(row(0));
  await ready(row(0).locator('img'));
  await page.waitForTimeout(290);
  const after=await metrics();
  const mounted=await friends.locator('.me-frow').count();
  console.log({total,profile:start.full,full:after.full,mounted,photos:after.pictures});
  assert.equal(start.full,0);
  assert.equal(start.rows.length,0,'profile with no visitors should never need cards');
  assert.equal(after.full,0);
  assert.ok(mounted<=48);
  assert.ok(after.pictures>0 && after.pictures<45 && after.longest<=24);
  assert.ok(after.rows[0].bytes<total/30);
  assert.equal(after.rows[0].containsSecret,false);
  assert.equal(await row(3).count(),0);
  assert.equal(await row(4).count(),0);
  assert.match(await row(0).innerText(),/同學/);
  await row(0).focus();
  await page.keyboard.press('End');
  await ready(row(499));
  assert.equal(await f.evaluate(()=>document.activeElement.dataset.id),'person499');
  await page.keyboard.press('Home');
  await ready(row(0));
  assert.equal(await f.evaluate(()=>document.activeElement.dataset.id),'person0');
  await f.evaluate(()=>{const sc=document.querySelector('#stmain');sc.scrollTop=sc.scrollHeight/2;});
  await ready(row(252));
  await ready(row(252).locator('img'));
  assert.ok(await friends.locator('.me-frow').count()<=48);
  await page.evaluate(()=>{YWVecMemApp.db.run("UPDATE characters SET name='改名朋友' WHERE id='person252'");});
  await update();
  await ready(friends.getByText('改名朋友',{exact:true}));
  await search.fill('朋友407');
  await ready(row(407));
  assert.equal(await friends.locator('.me-frow').count(),1);
  await f.evaluate(()=>dispatchEvent(new Event('wos:cover')));
  await f.evaluate(()=>dispatchEvent(new Event('wos:uncover')));
  await page.waitForTimeout(220);
  assert.equal(await search.inputValue(),'朋友407','a covered child must not reset search');
  await ready(row(407));
  await row(407).click();
  const permission=f.locator('.ms [data-p=msg] [role=switch]');
  await ready(permission);
  assert.equal(await permission.getAttribute('aria-checked'),'true');
  const get=await page.evaluate(()=>profileTest.settings.at(-1));
  assert.equal(get.chars,1);
  assert.deepEqual(get.fields,['allow','callOff','id','videoOff']);
  await page.evaluate(()=>{profileTest.hold=true;});
  await permission.evaluate(b=>{b.click();b.click();});
  await page.waitForFunction(()=>profileTest.release,null,{timeout:7000});
  await page.evaluate(()=>profileTest.release());
  await f.waitForFunction(()=>document.querySelector('.ms [data-p=msg] [role=switch]')?.getAttribute('aria-checked')==='false');
  await page.waitForTimeout(310);
  const receipts=await page.evaluate(()=>profileTest.settings.filter(x=>x.method==='PUT'));
  assert.equal(receipts.length,1);
  assert.equal(receipts[0].chars,1);
  assert.ok(receipts[0].size<160);
  assert.equal(await page.evaluate(()=>JSON.parse(YWVecMemApp.db.get("SELECT data FROM characters WHERE id='person407'").data).proactiveOff),true);
  await permission.press('Escape');
  await search.fill('');
  await ready(row(0));
  await friends.locator('[data-t=black]').click();
  await ready(row(3));
  await friends.locator('[data-t=all]').click();
  await ready(row(0));
  await f.evaluate(()=>dispatchEvent(new Event('wos:cover')));
  const hidden=await metrics();
  await update();
  await page.waitForTimeout(300);
  assert.equal((await metrics()).rows.length,hidden.rows.length);
  await f.evaluate(()=>dispatchEvent(new Event('wos:uncover')));
  await page.waitForFunction(n=>profileTest.rows.length>n,hidden.rows.length);
  assert.equal((await metrics()).rows.at(-1).unchanged,true);
  await page.evaluate(()=>{
    localStorage.setItem('warmth.moments',JSON.stringify({posts:[{id:81,by:'me',seen:['cperson80','cperson3','cperson4','old-key']}]}));
    dispatchEvent(new Event('yw-user-changed'));
  });
  await f.locator('[data-a=n-visits] b').filter({hasText:/^2$/}).waitFor();
  await f.locator('[data-a=n-visits]').click();
  const visitors=f.locator('.me-pane.sh-on [data-c=visits]');
  await ready(visitors.getByText('朋友80',{exact:true}));
  assert.equal(await visitors.locator('.me-frow').count(),2);
  assert.equal((await metrics()).full,0);
  await enter();
  await ready(row(0));
  const invalid=await page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    const body=JSON.stringify({chars:[{id:'person0',allow:false}]});
    const res=await fetch('/api/proactive?view=friend&actor=person1',{method:'PUT',headers:{'content-type':'application/json'},body});
    const held=await fetch('/api/characters?view=friend-cards&since=stale&avatar=person0');
    return [res.status,held.status,!!JSON.parse(db.get("SELECT data FROM characters WHERE id='person0'").data).proactiveOff];
  });
  assert.deepEqual(invalid,[400,409,false]);
  // A temporary failure keeps the last visible list. A previous engine
  // returning full rows is accepted, but only the displayed fields are used.
  await page.evaluate(()=>{profileTest.fail=true;});
  await update();
  await page.waitForFunction(()=>!profileTest.fail);
  await ready(row(0));
  await page.evaluate(()=>{
    profileTest.legacy=true;
    YWVecMemApp.db.run("UPDATE characters SET name='舊版好友' WHERE id='person0'");
  });
  await update();
  await ready(friends.getByText('舊版好友',{exact:true}));
  await page.evaluate(()=>{profileTest.legacy=false;profileTest.wait=true;});
  await update();
  await page.waitForFunction(()=>profileTest.held);
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'next'}})));
  await f.waitForFunction(()=>!document.querySelector('.me-frow'));
  assert.equal(await page.evaluate(()=>{const h=profileTest.held;h.resolve();return h.signal.aborted;}),true);
  await page.waitForTimeout(300);
  assert.equal(await f.locator('.me-frow').count(),0);
  assert.deepEqual(errors,[]);
  console.log('tablet/profile/search/window/owner',JSON.stringify(after));
}finally{await browser.close();srv.close()}
