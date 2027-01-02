// Real private profile, shared groups and Undo, using a disposable local database.
import {localBrowser} from '../check/browser-fixture.mjs';
import assert from 'node:assert/strict';
const {page,srv,base,browser}=await localBrowser(process.env.CONTACT_PHONE==='1'?{width:320,height:692}:{width:1080,height:770},[],{
  mobileTouch:true,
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
  await page.evaluate(()=>{
    const Q=YWQuick, db=YWVecMemApp.db, at=Date.now(), book={};
    db.tx(()=>{
      for(let i=0;i<157;i++){
        const id='person'+i;
        db.run('INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES (?,?,?,?,?,?)',
          id,'成員'+i,'custom',JSON.stringify(i===1 ? {blocked:{at}} : {relation:'同學'}),at+i,at);
        book[id]={grp:i===4?'OC':'收藏',rk:i===6?'Long-Name'.repeat(8):'暱稱'+i,
          tags:[[i===2?'山茶花':'園藝']],sig:{t:'簽名'+i}};
      }
    });
    book.unlisted={grp:'收藏',rk:'留在名冊'};
    const {chars,cfg,local}=Q.KEYS;
    localStorage.setItem(chars,JSON.stringify(book));
    localStorage.setItem(cfg,JSON.stringify({keep:'桌面'}));
    const get=Storage.prototype.getItem,set=Storage.prototype.setItem;
    const m=window.changes={reads:0,writes:0,settings:0,blocked:null};
    Storage.prototype.getItem=function(k){
      if(k===chars)m.reads++;
      return get.call(this,k);
    };
    Storage.prototype.setItem=function(k,v){
      if(k===m.blocked)throw new DOMException('full','QuotaExceededError');
      if(k===chars)m.writes++;
      if(k===cfg)m.settings++;
      return set.call(this,k,v);
    };
    m.keys={chars,cfg,local};
    m.raw=()=>[chars,cfg].map(k=>get.call(localStorage,k));
    m.initial=m.raw();
    WarmthOS.nav('Settings.dc.html#friends/group');
  });
  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready iframe[src*="Settings.dc.html"]')?.contentDocument?.querySelector('.me-gm button'));
  const f=page.frames().find(f=>f.url().includes('Settings.dc.html'));
  const scope=f.locator('.me-pane[data-pane=friends]');
  const group=scope.locator('.me-gh').first();
  const input=scope.locator('.me-gf input');
  const error=scope.locator('.me-gf [role=alert]');
  const open=async()=>{await group.click();await input.waitFor()};
  const block=key=>page.evaluate(k=>{changes.blocked=changes.keys[k]||null},key);
  const counts=await f.evaluate(()=>{
    const node=document.querySelector('.me-pane[data-pane=friends]'), m=top.changes;
    node.querySelector('[data-t=all]').click();
    const field=node.querySelector('input[type=search]');
    m.reads=0;
    field.value='山茶花';field.dispatchEvent(new Event('input'));
    const found=[...node.querySelectorAll('.me-frow')].map(n=>n.dataset.id), search=m.reads;
    m.reads=0;
    node.querySelector('[data-t=group]').click();
    const displayed=node.querySelectorAll('.me-gm button').length;
    return {search,found,displayed,reads:m.reads};
  });
  console.log('contacts',JSON.stringify(counts));
  assert.deepEqual(counts.found,['person2']);
  assert.ok(counts.reads<=5 && counts.search<=5 && counts.displayed<=25,'mounted or re-read an entire group');
  const pager=scope.locator('.me-members').first();
  const next=pager.getByRole('button',{name:'下一頁成員'}), prev=pager.getByRole('button',{name:'上一頁成員'});
  assert.equal(await prev.isDisabled(),true);
  const seen=[];
  for (let i=0;i<7;i++){
    seen.push(...await scope.locator('.me-gm').first().locator('button > span:last-child').allTextContents());
    if (i<6) await next.click();
  }
  assert.equal(new Set(seen).size,155);
  assert.equal(seen.includes('暱稱1'),false);
  assert.equal(await next.isDisabled(),true);
  await prev.click();
  assert.match(await pager.innerText(),/121.*144.*155/s);
  await open();
  const change=name=>f.evaluate(value=>{
    const m=top.changes, form=document.querySelector('.me-gf');
    m.writes=m.settings=0;
    form.querySelector('input').value=value;
    form.querySelector('button[type="submit"]').click();
    const Q=top.YWQuick;
    return [m.writes,m.settings,Q.groups()[0][0],Object.values(Q.chars()).filter(c=>c.grp===value).length];
  },name);
  for(const key of ['chars','cfg']){
    await block(key);
    await change('未儲存');
    assert.ok(await error.innerText());
    assert.equal(await page.evaluate(()=>JSON.stringify(changes.raw())===JSON.stringify(changes.initial)),true,'partial rename');
  }
  await block('');
  assert.deepEqual(await change('茶會'),[1,1,'茶會',157]);
  assert.deepEqual(await page.evaluate(()=>[YWQuick.char('person1').grp,YWQuick.char('unlisted').grp,
    YWQuick.char('person4').grp,YWQuick.char('person2').sig.t,JSON.parse(changes.raw()[1]).keep]),['茶會','茶會','OC','簽名2','桌面']);
  const del=scope.locator('.me-gf .me-btn.bad');
  const undo=f.locator('.dk-snack button');
  await open();
  await block('cfg');
  await del.click();
  assert.ok(await error.innerText());
  assert.equal(await page.evaluate(()=>YWQuick.char('person1').grp),'茶會');
  assert.equal(await undo.count(),0);
  await block('');
  await del.click();
  await undo.waitFor();
  await undo.focus();
  assert.equal(await page.evaluate(()=>YWQuick.setChar('person2',{rk:'較新的備註'},'備註')),true);
  await undo.click();
  await undo.waitFor({state:'detached'});
  assert.deepEqual(await page.evaluate(()=>[YWQuick.char('person2').rk,YWQuick.char('person2').grp,
    YWQuick.char('person1').grp,YWQuick.char('unlisted').grp,YWQuick.groups()[0][0]]),['較新的備註','茶會','茶會','茶會','茶會']);
  // Logging is optional. Local history can run out of space before synced keys.
  await open();await block('local');await del.click();await undo.click();
  await undo.waitFor({state:'detached'});
  assert.equal(await page.evaluate(()=>YWQuick.char('person1').grp),'茶會');
  await block('');
  await open();
  await page.evaluate(()=>{const Q=YWQuick,g=Q.groups();Q.editGroups(g,[...g,['新分組','#123456']]);});
  await change('不能覆蓋');
  assert.match(await error.innerText(),/分組已變更/);
  assert.equal(await page.evaluate(()=>YWQuick.groups().at(-1)[0]),'新分組');
  await scope.locator('.me-gf .me-act button:not(.p):not(.bad)').click();
  await open();await del.click();
  await undo.focus();
  await page.evaluate(()=>YWQuick.moveGroup(['person2'],'OC'));
  await undo.click();
  assert.deepEqual(await page.evaluate(()=>[YWQuick.groups()[0][0],YWQuick.char('person2').grp,YWQuick.char('person2').rk]),['OC','OC','較新的備註']);
  assert.deepEqual(errors,[]);
  console.log('✓ Contact pages, tags, blocked and hidden members, single-write edits, quota rollback, Undo and stale groups');
} finally {await browser.close();srv.close()}
