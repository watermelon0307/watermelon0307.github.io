// Home persistence, using the real mounted launcher in a disposable account.
// No production network, account, model or external storage.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page,browser,base,srv}=await localBrowser({width:390,height:844});
const errors=[];
page.on('pageerror',e=>errors.push(e.name));
const baseline=process.env.STATE_BASELINE==='1';
try {
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    if(sessionStorage.getItem('fixture-launcher'))return;
    sessionStorage.setItem('fixture-launcher','1');
    for(const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      'warmth.home.duo':'1','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'desk_fixture',login:'fixture',nick:'測試'}),
      'warmth.home.widgets':JSON.stringify({v:1,seq:7,list:[
        {id:'w5',k:'clock',sz:'s',p:0},{id:'w6',k:'note',sz:'s',p:0,c:{text:'初稿'}}]})
    }))localStorage.setItem(key,value);
  });
  page.setDefaultTimeout(20000);
  async function open(){
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.WarmthOS?.homeReady && WarmthOS.visible);
    const frame=page.frames().find(f=>f.url().includes('/Home.dc.html'));
    assert.ok(frame);
    await frame.waitForFunction(()=>window.WOS?.instance()?.canHoldMenu && document.querySelector('#hmroot'));
    return frame;
  }
  let home=await open();
  const harness=async()=>home.evaluate(()=>{
    const i=WOS.instance(), L='warmth.home.layout', W='warmth.home.widgets';
    const read=k=>JSON.parse(localStorage.getItem(k)),write=(k,obj)=>localStorage.setItem(k,JSON.stringify(obj));
    const note=()=>read(W)?.list?.find(x=>x.id==='w6')?.c?.text;
    const stateNote=()=>i.state.wl.find(x=>x.id==='w6')?.c?.text;
    const press=name=>window.dispatchEvent(new PageTransitionEvent(name,{persisted:true}));
    const turn=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const settle=async()=>{await turn();await new Promise(resolve=>setTimeout(resolve,310))};
    window.testDesk={i,L,W,read,write,note,stateNote,press,turn,settle};
  });
  await harness();
  const plus=async()=>{
    await home.waitForFunction(()=>window.WOS?.instance()?.openDesk);
    await home.evaluate(()=>WOS.instance().openDesk('sc'));
    const area=home.locator('.dk-recovery');
    await area.waitFor();
    return area;
  };
  const dismissed=()=>home.locator('.dk').waitFor({state:'detached'});
  const snapshot=await home.evaluate(async()=>{
    const {i,L,W,read,write,note,stateNote,press,turn,settle}=testDesk;
    const test={initial:stateNote()};
    i.saveLay(i.state.L);
    const raw=Storage.prototype.setItem;
    let n=0;
    try {
      Storage.prototype.setItem=function(k,v){
        if(k===W)n++;
        return raw.call(this,k,v);
      };
      for(let k=0;k<40;k++)i.wCfg('w6',{text:'輸入'+k});
      i.wSt('w6',{r:18});
      i.wCfg('w6',{text:'最後一筆'});
      test.before=note();
      press('pagehide');
      test.exit=note();
      test.style=read(W).list.find(x=>x.id==='w6')?.st?.r;
      press('pageshow');
      await settle();
      test.writes=n;
      i.wCfg('w6',{text:'進入背景'});
      document.dispatchEvent(new Event('wos:covered'));
      test.cover=note();
      document.dispatchEvent(new Event('wos:uncovered'));
      i.wSave(i.state.wl);
      test.total=n;
    }finally{Storage.prototype.setItem=raw;}
    return test;
  });
  assert.deepEqual(snapshot,{initial:'初稿',before:'初稿',exit:'最後一筆',style:18,writes:1,cover:'進入背景',total:2});
  home=await open(); await harness();
  assert.equal(await home.evaluate(()=>testDesk.stateNote()),'進入背景');
  console.log('✓ Coalesced 42 inputs, flushed before cover and pagehide, kept state after reload');
  const denied=await home.evaluate(async()=>{
    const {i,L,W,note,stateNote,settle,read}=testDesk;
    const before=[L,W].map(k=>localStorage.getItem(k));
    const prototype=Storage.prototype, raw=prototype.setItem;
    const seen=[];
    try {
      prototype.setItem=function(k,v){
        if(k===L||k===W){
          seen.push(k);
          if(seen.length===2)throw new DOMException('full','QuotaExceededError');
        }
        return raw.call(this,k,v);
      };
      i.wCfg('w6',{text:'新便條'});
      i.saveLay({...i.state.L,dock:i.state.L.dock.slice().reverse()},i.state.F,i.state.lib,i.state.fseq+1);
    }finally{prototype.setItem=raw;}
    return {rolled:before.every((v,j)=>localStorage.getItem([L,W][j])===v),
      writes:seen.length,why:i._deskProblem,note:note(),local:stateNote()};
  });
  assert.deepEqual(denied,{rolled:true,writes:3,why:'storage',note:'進入背景',local:'新便條'});
  let area=await plus();
  await area.getByText('重試儲存').click();
  await dismissed();
  assert.equal(await home.evaluate(()=>testDesk.note()),'新便條');
  console.log('✓ Second key failed. First write rolled back. Retry saved both.');
  // A new snapshot between keypress and flush must also win without an event.
  const stale=await home.evaluate(async()=>{
    const {i,W,read,write,note,stateNote,settle}=testDesk;
    i.wCfg('w6',{text:'這個視窗'});
    const fresh=read(W);
    fresh.list.find(x=>x.id==='w6').c.text='另一頁的修改';
    write(W,fresh);
    await settle();
    return {note:note(),state:stateNote(),why:i._deskProblem};
  });
  assert.deepEqual(stale,{note:'另一頁的修改',state:'這個視窗',why:'conflict'});
  area=await plus();
  await area.getByText('重新讀取').click();
  await area.getByText('取消').click();
  assert.equal(await home.evaluate(()=>testDesk.stateNote()),'這個視窗');
  const [download]=await Promise.all([page.waitForEvent('download'),area.getByText('下載目前排列').click()]);
  assert.equal(download.suggestedFilename(),'warmth-home.json');
  const bytes=await (await import('node:fs/promises')).readFile(await download.path(),'utf8');
  const content=JSON.parse(bytes);
  assert.equal(content.widgets.list.find(x=>x.id==='w6').c.text,'這個視窗');
  assert.equal(content.layout.v,1);
  assert.doesNotMatch(bytes,/fixture|session|另一頁的修改/);
  await download.delete();
  await area.getByText('重新讀取').click();
  await area.getByText('重新讀取').click();
  await dismissed();
  assert.equal(await home.evaluate(()=>testDesk.stateNote()),'另一頁的修改');
  console.log('✓ Conflict preserved both versions. Explicit download and reload with cancel.');
  const owner=await home.evaluate(async()=>{
    const {i,L,W,read,write,note,press,settle,stateNote}=testDesk;
    const w=read(W);
    w.seq=120;
    w.list.find(x=>x.id==='w6').c.text='已同步';
    write(W,w);
    window.dispatchEvent(new StorageEvent('storage',{key:W}));
    const synced=stateNote(), seq=i.state.wseq;
    const original=WOS.draftOwner;
    const before=localStorage.getItem(L);
    i.wCfg('w6',{text:'切換測試'});
    try{
      WOS.draftOwner=()=>original()+'-different';
      i.saveLay({...i.state.L,dock:[]});
      press('pagehide');
      await settle();
      press('pageshow');
    }finally{WOS.draftOwner=original;}
    await settle();
    return {synced,seq,note:note(),keepLayout:localStorage.getItem(L)===before};
  });
  assert.deepEqual(owner,{synced:'已同步',seq:120,note:'已同步',keepLayout:true});
  console.log('✓ Synced widget sequence and rejected delayed edits after an account switch');
  // Settings reflect presence, not every unrelated widget edit. A failed
  // setting write must leave both the list and its switch on the old value.
  home=await open(); await harness();
  const flags=await home.evaluate(()=>{
    const {i,L,W,read,write}=testDesk, K='warmth.widgets';
    const raw=Storage.prototype.setItem;
    const keys=[K,L,W];
    const before=keys.map(k=>localStorage.getItem(k));
    let denied=0;
    try{
      Storage.prototype.setItem=function(k,v){
        if(k===K){denied++;throw new DOMException('full','QuotaExceededError');}
        return raw.call(this,k,v);
      };
      i.wAdd('status','s');
    }finally{Storage.prototype.setItem=raw;}
    const rolled=keys.every((k,j)=>localStorage.getItem(k)===before[j]);
    const failed=i._deskProblem;
    const saved=i.writeDesktop({});
    const active=read(K)?.status && read(W).list.some(x=>x.k==='status');
    const prior=localStorage.getItem(K);
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=10;
    const img=canvas.toDataURL('image/png');
    const photo=i.wAdd('photo','s',{img,frame:'polaroid',cap:'本機預覽'});
    const captured=read(W).list.find(x=>x.k==='photo')?.c;
    const unchanged=prior===localStorage.getItem(K);
    // An unfinished drag must not be applied to an intervening edit.
    const layout=read(L);
    const remote={...layout,fseq:layout.fseq+2};
    write(L,remote);
    const blocked=!i.wCfg('w6',{text:'過期輸入'},true) && i._deskProblem==='conflict';
    return {denied,rolled,saved,failed,active,photo,caption:captured?.cap,oneStep:captured?.img===img,
      unchanged,blocked,note:testDesk.note(),remote:read(L).fseq===remote.fseq};
  });
  assert.deepEqual(flags,{denied:1,rolled:true,saved:true,failed:'storage',active:true,photo:true,
    caption:'本機預覽',oneStep:true,unchanged:true,blocked:true,note:'已同步',remote:true});
  console.log('✓ Paired the setting switch with its widget. A photo is persisted in one step.');
  // Local edits win only when there is no conflicting newer disk value.
  home=await open(); await harness();
  const cross=await home.evaluate(async()=>{
    const {i,L,W,read,write,stateNote,note,settle}=testDesk;
    i.setState({edit:true,wed:'w6'});
    i.wCfg('w6',{text:'編輯中'});
    const p=read(W);
    p.list.find(x=>x.id==='w6').c.text='外部修改';
    write(W,p);
    window.dispatchEvent(new StorageEvent('storage',{key:W}));
    const pending=i._wsPending;
    await settle();
    const local=stateNote(),remote=note(),conflict=i._deskProblem;
    const ok=i.reloadDesktop();
    return {pending,local,remote,conflict,ok,after:stateNote(),editing:i.state.edit};
  });
  assert.deepEqual(cross,{pending:null,local:'編輯中',remote:'外部修改',conflict:'conflict',ok:true,after:'外部修改',editing:false});
  console.log('✓ Pending editing preserved when the storage event arrives first');
  const malformed=await home.evaluate(()=>{
    const {i,L,W,read,write}=testDesk;
    const raw=read(L), wd=read(W);
    const result=[];
    for(const [x,y] of [
      [{...raw,v:99},wd],[{...raw,sc:99},wd],[{...raw,lib:'abc'},wd],
      [{...raw,F:{invalid:{apps:'abc'}}},wd],[raw,{...wd,v:99}],
      [raw,{v:1,list:[{id:'test',k:'toString'}]}],[raw,{v:1,list:[null]}],
      [raw,{...wd,list:[...wd.list,wd.list[0]]}]
    ]){
      write(L,x);write(W,y);
      i.loadLay();
      i.saveLay(i.state.L);i.wSave(i.state.wl);
      result.push(i._deskProblem==='format' && localStorage.getItem(L)===JSON.stringify(x) &&
        localStorage.getItem(W)===JSON.stringify(y));
    }
    write(W,wd);
    localStorage.setItem(L,'{"corrupt"');
    return result;
  });
  assert.ok(malformed.every(Boolean));
  home=await open(); await harness();
  area=await plus();
  await area.getByText('重新讀取').click();
  assert.equal(await home.evaluate(()=>localStorage.getItem(testDesk.L)),'{"corrupt"');
  assert.equal(await home.evaluate(()=>testDesk.note()),'外部修改');
  assert.ok(await area.evaluate(el=>el===document.activeElement || el.contains(document.activeElement)));
  await page.keyboard.press('Escape');
  await dismissed();
  assert.deepEqual(errors,[]);
  console.log('✓ Unknown, malformed and future data kept byte-for-byte. Launcher remains usable.');
}finally{await browser.close();srv.close()}
