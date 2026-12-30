// The chooser belongs only to the latest tap in a visible Home visit.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
const seen={panel:0,picker:0,style:0,full:0};
let restore;
const held=new Promise(resolve=>{restore=resolve;});
await withAngel(async page=>{
  page.setDefaultTimeout(28000);
  const home=page.frames().find(f=>f.url().includes('/Home.dc.html'));
  const front=name=>page.waitForFunction(name=>WarmthOS.current===name &&
    document.querySelector('.wos-win.top.ready')?.dataset.page===name,name);
  await front('Home');
  const start=()=>home.evaluate(()=>{
    const app=WOS.instance(), job=app.openDesk('sc');
    window.choosing=job;
    return !!job && job===app.openDesk('w');
  });
  const done=()=>home.evaluate(()=>choosing);
  const clean=async()=>{
    assert.equal(await home.locator('.dk,.hl-loading,.hl-wait').count(),0);
    assert.equal(await home.evaluate(()=>!!WOS.instance().state.libOn),false);
  };
  await home.waitForFunction(()=>window.WOS?.instance()?.openDesk);
  assert.deepEqual(seen,{panel:0,picker:0,style:0,full:0});
  const old=await home.evaluate(()=>JSON.stringify(WOS.instance().state.L));
  for(const fault of ['picker','style']){
    assert.equal(await start(),true);
    await done();
    await clean();
    assert.match(await home.locator('.wos-toast').innerText(),/重試/);
    assert.equal(seen[fault],1);
  }
  assert.deepEqual(seen,{panel:1,picker:2,style:1,full:0});
  // A CSS response that arrives after a cross-app jump is reusable code,
  // but should not reopen the panel when Home becomes visible again.
  assert.equal(await start(),true);
  await home.locator('.hl-loading').waitFor();
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html'));
  await front('Settings');
  restore();
  await done();
  await clean();
  await page.evaluate(()=>WarmthOS.home());
  await front('Home');
  await clean();
  assert.equal(await start(),true);
  await done();
  const picker=home.locator('.dk-sheet[role=dialog]');
  await picker.waitFor();
  assert.equal(await picker.count(),1);
  const selected=()=>picker.locator('[role=tab][aria-selected=true]').getAttribute('data-k');
  assert.equal(await selected(),'w');
  const tab=picker.getByRole('tab',{selected:true});
  await tab.focus();
  await tab.press('ArrowLeft');
  assert.equal(await selected(),'sc');
  assert.equal(await home.evaluate(()=>document.activeElement?.dataset.k),'sc');
  assert.equal(await picker.getByRole('tabpanel').count(),1);
  await tab.press('End');
  assert.equal(await selected(),'w');
  await tab.press('Escape');
  await home.locator('.dk').waitFor({state:'detached'});
  assert.deepEqual(seen,{panel:1,picker:2,style:2,full:0});
  assert.equal(await home.evaluate(()=>JSON.stringify(WOS.instance().state.L)),old);
  await clean();
  // The shell can reveal the drawing surface just before notifying the
  // covered frame. A tap then is held for wake. A fully hidden app cannot
  // leave a queued shortcut for the next visit.
  assert.equal(await home.evaluate(async()=>{
    const root=document.documentElement, app=WOS.instance();
    window.dispatchEvent(new Event('wos:cover'));
    root.classList.add('wos-home-obscured');
    const ignored=app.openDesk('w')===undefined;
    root.classList.remove('wos-home-obscured');
    const job=app.openDesk('w'), inside=!!document.querySelector('.dk');
    window.dispatchEvent(new Event('wos:uncover'));
    await job;
    return ignored && !!job && !inside;
  }),true);
  await picker.getByRole('tab',{selected:true}).press('Escape');
  await home.locator('.dk').waitFor({state:'detached'});

  // Use the real Home actions and persistent layout. A toast is scoped to
  // the layout it produced, including changes from another document.
  const snapshots=await home.evaluate(()=>{
    const app=WOS.instance(), key='warmth.home.layout';
    const disk=()=>localStorage.getItem(key), state=()=>app.deskImage(app.state);
    const result={}, initial=state();
    const was=app.deskApply(['sc_focus'],[]);
    result.added=state()!==initial && disk()===state();
    result.reversed=app.deskUndo(was) && state()===initial && disk()===initial;
    result.once=!app.deskUndo(was);
    const first=app.deskApply(['sc_focus'],[]);
    const after=state(), second=app.deskApply(['sc_ledger'],[]);
    const latest=disk();
    result.pending=latest!==after && !app.deskUndo(first) && latest===disk() && latest===state();
    result.last=app.deskUndo(second) && disk()===after;
    const beforeReset=state(), reset=app.deskReset(), owner=WOS.draftOwner;
    const fresh=disk();
    try {
      WOS.draftOwner=()=>owner()+'-other';
      result.owner=!app.deskUndo(reset) && disk()===fresh && state()===fresh;
    } finally { WOS.draftOwner=owner; }
    result.reset=app.deskUndo(reset) && disk()===beforeReset;
    const remote=app.deskReset();
    localStorage.setItem(key,beforeReset);
    result.remote=!app.deskUndo(remote) && disk()===beforeReset && state()===fresh;
    app.myAppsSync({key});
    // Loading a first-run layout also normalizes the hidden-app list.
    const beforeQuota=state();
    result.synced=JSON.stringify(app.state.L)===JSON.stringify(JSON.parse(beforeReset).L) && disk()===beforeReset;
    const method=Storage.prototype.setItem;
    let denied=false, memory;
    try {
      Storage.prototype.setItem=function(k,v){
        if(k===key){denied=true;throw new DOMException('Full','QuotaExceededError');}
        return method.call(this,k,v);
      };
      memory=app.deskReset();
    } finally {Storage.prototype.setItem=method;}
    result.quota=denied && disk()===beforeReset && state()!==beforeQuota && app.deskUndo(memory) && state()===beforeQuota && disk()===beforeQuota;
    return result;
  });
  for(const [check,ok] of Object.entries(snapshots))assert.equal(ok,true,check);
  await home.evaluate(()=>WOS.instance().removeApp('sc_focus'));
  const action=home.locator('.dk-snack button');
  await action.waitFor();
  assert.equal(await action.evaluate(button=>{
    const app=WOS.instance(), saved=()=>localStorage.getItem('warmth.home.layout');
    app.deskApply(['sc_ledger'],[]);
    const last=saved();
    let calls=0;
    const undo=app.deskUndo;
    try {
      app.deskUndo=function(was){calls++;return undo.call(this,was);};
      button.click();button.click();
    } finally {app.deskUndo=undo;}
    return button.disabled && calls===1 && saved()===last && app.deskImage(app.state)===last;
  }),true);
  await home.locator('.wos-toast').filter({hasText:'保留目前的排列'}).waitFor();
},{width:390,height:844},async page=>{
  await page.route(/\/os\/(?:desk\/(?:picker\.mjs|panel\.mjs|desk\.css)|i18n\.js)(?:[?#].*)?$/,async route=>{
    const req=route.request(), path=new URL(req.url()).pathname;
    if(!req.frame().url().includes('/Home.dc.html'))return route.continue();
    const key=path.endsWith('panel.mjs')?'panel':path.endsWith('picker.mjs')?'picker':path.endsWith('i18n.js')?'full':'style';
    const n=++seen[key];
    if((key==='picker'||key==='style')&&n===1)
      return route.fulfill({status:503,body:'offline',headers:{'Cache-Control':'no-store'}});
    if(key==='style' && n===2)await held;
    await route.continue();
  });
},{mobileTouch:true});
console.log('Home chooser • rapid taps, failed script and stylesheet, late response, keyboard, wake, scoped undo and quota recovery');
