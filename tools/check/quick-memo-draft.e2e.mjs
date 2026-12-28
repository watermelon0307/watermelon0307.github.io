// Real nested WARMTH windows, isolated profile, synthetic text on loopback.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,srv,base}=await localBrowser({width:390,height:820},[],{mobileTouch:true});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
async function boot(){
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_quickmemo',login:'local',nick:'測試'})
    }))localStorage.setItem(k,v)
  })
  await enter();
}
async function enter(){
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp?.db&&window.WarmthOS?.homeReady,null,{timeout:45000})
}

const nav='Chizu.html#/notes?view=memo';
async function open(){
  await page.evaluate(p=>WarmthOS.nav(p),nav);
  await page.waitForFunction(()=>document.querySelector('.wos-win.top[data-page="Chizu"] iframe')
    ?.contentDocument?.querySelector('#ch-app iframe')?.contentDocument?.querySelector('.nt-memo input')?.clientHeight);
  const frame=page.frames().find(f=>f.url().includes('/chizu/index.html'));
  const quick=frame.getByRole('textbox',{name:'記一則備忘',exact:true});
  await quick.waitFor();
  return {frame,quick};
}
const marker='未送出分頁文字𠮷';
try {
  await boot();
  let {frame,quick}=await open();
  assert.equal(await frame.evaluate(()=>parent.WOS.localDrafts(true)),true);
  await quick.fill(marker);
  const saved=()=>frame.evaluate(text=>{
    const w=parent, d=w.WOS.chizu.memoDraft;
    const contains=s=>Object.keys(s).some(k=>s.getItem(k)?.includes(text));
    return [contains(w.sessionStorage),contains(w.localStorage),d.read('main')===text,d.read('split'),w.WOS.draftRecovery().items.map(i=>i.kind)];
  },marker);
  assert.deepEqual(await saved(),[true,false,true,'',[]]);
  await frame.evaluate(()=>WOS.open('#/tasks'));
  await frame.locator('.p-tasks .ts-bar').first().waitFor();
  await frame.evaluate(()=>WOS.open('#/notes?view=memo'));
  await quick.waitFor();
  assert.equal(await quick.inputValue(),marker);
  await enter();
  ({frame,quick}=await open());
  assert.equal(await quick.inputValue(),marker);
  assert.deepEqual(await saved(),[true,false,true,'',[]]);
  const notes=()=>frame.evaluate(()=>JSON.parse(parent.localStorage.getItem('warmth.notes')||'{}').notes||[]);
  const before=await notes();

  await quick.evaluate(el=>{
    el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
    el.form.requestSubmit();
    el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}));
  });
  assert.deepEqual(await notes(),before);
  await quick.evaluate(el=>{
    const w=parent, proto=w.Storage.prototype, put=proto.setItem;
    let failed=false;
    try {
      proto.setItem=function(key,value) {
        if(this===w.localStorage && key.endsWith('warmth.notes')){
          failed=true;
          throw new DOMException('quota','QuotaExceededError');
        }
        return put.call(this,key,value);
      };
      el.form.requestSubmit();
    }finally{proto.setItem=put}
    if(!failed)throw Error('沒有測到寫入失敗');
  });
  assert.deepEqual(await notes(),before);
  assert.equal(await quick.inputValue(),marker);
  assert.deepEqual(await saved(),[true,false,true,'',[]]);
  await quick.evaluate(el=>{el.form.requestSubmit();el.form.requestSubmit()});
  assert.equal((await notes()).filter(n=>n.title===marker).length,1);
  assert.equal(await quick.inputValue(),'');
  assert.deepEqual(await saved(),[false,true,false,'',[]]);

  const other='另一則草稿';
  await quick.evaluate((el,other)=>{
    const w=parent, proto=w.Storage.prototype, put=proto.setItem;
    let failed=false;
    try{
      proto.setItem=function(k,v){
        if(this===w.sessionStorage && v===other){failed=true;throw new DOMException('quota','QuotaExceededError')}
        return put.call(this,k,v);
      };
      el.value=other;
      el.dispatchEvent(new Event('input',{bubbles:true}));
    }finally{proto.setItem=put}
    if(!failed)throw Error('沒有測到分頁空間不足');
    if(w.WOS.chizu.memoDraft.read('main')!==other)throw Error('分頁草稿未保留');
    w.dispatchEvent(new Event('focus'));
    if(!Object.keys(w.sessionStorage).some(k=>w.sessionStorage.getItem(k)===other))throw Error('未重試分頁草稿');
  },other);
  const switched=await quick.evaluate(el=>{
    const w=parent, owner=w.localStorage.getItem('yowen_session'), d=w.WOS.chizu.memoDraft;
    const records=w.localStorage.getItem('warmth.notes');
    const snapshot=()=>Object.keys(w.sessionStorage).filter(k=>k.includes('quick-memo')).sort().map(k=>[k,w.sessionStorage.getItem(k)]);
    const keep=JSON.stringify(snapshot());
    w.localStorage.setItem('yowen_session',JSON.stringify({id:'second_test_user'}));
    try{
      d.edit('main','新身分');
      el.form.requestSubmit();
      return [d.current(),d.read('main'),records===w.localStorage.getItem('warmth.notes'),JSON.stringify(snapshot())===keep];
    }finally{w.localStorage.setItem('yowen_session',owner)}
  });
  assert.deepEqual(switched,[false,'',true,true]);
  assert.equal(await quick.inputValue(),other);
  assert.deepEqual(errors,[]);
  console.log('✓ 備忘錄分頁草稿、換頁和重開、輸入法、連按、寫入失敗與重試、身分隔離');
}finally{
  await browser.close();
  srv.close();
}
