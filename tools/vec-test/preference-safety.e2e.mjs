// Real settings panel, per-character vector index, SQLite and reload.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,srv,base}=await localBrowser({width:320,height:568});
const errors=[],remote=[];
const paths={roles:'warmth.vec.on',source:'warmth.vec.cfg'};
try {
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/\/(embeddings|chat\/completions)(?:[?#]|$)/.test(r.url()))remote.push(r.method());});
  await page.addInitScript(origin=>{
    if(window!==top || location.origin!==origin)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'vector_policy',login:'tester',nick:'測試'})
    }))localStorage.setItem(k,v);
  },new URL(base).origin);
  async function boot(){
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMem?._app()&&window.WarmthOS?.homeReady,null,{timeout:60000});
  }
  async function control(){
    await page.evaluate(()=>{
      sessionStorage.setItem('warmth.memory.char','mira');
      WarmthOS.nav('Memory.html',{});
    });
    const f=page.frameLocator('iframe[src*="Memory.html"]').last();
    await f.locator('#mshore').waitFor({state:'attached',timeout:45000});
    const frame=page.frames().find(x=>x.url().includes('/os/Memory.html'));
    await frame.waitForFunction(()=>window.MM?.S?.cid==='mira' && !MM.S.loading);
    await frame.evaluate(()=>MM.go('control',false));
    await frame.locator('#mvec [data-vm=on]').waitFor();
    return frame;
  }
  await boot();
  const before=await page.evaluate(async paths=>{
    const V=YWVecMem, {db}=V._app(), now=Date.now()-60000;
    db.setSetting('yw:initMode','none');db.setSetting('angel:sim',false);
    V.setCfg({mode:'auto'});
    for(const id of ['mira','another']){
      db.run('INSERT INTO characters(id,name,data,created_at,updated_at) VALUES(?,?,?,?,?)',id,id,
        JSON.stringify({proactiveOff:true,memoryPrefs:{longTerm:true}}),now,now);
      db.run("INSERT INTO conversations(id,type,members,settings,created_at) VALUES(?,'direct',?,'{}',?)",
        'room_'+id,JSON.stringify([id]),now);
    }
    db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES('message','room_mira','user','text',?,?)",
      '植物園裡的黃花風鈴木開花了',now+1);
    V.setEnabled('another',false);
    await V.rebuild('mira');
    return {rows:(await V.search('mira','黃花風鈴木')).filter(x=>x.type==='msg').map(x=>x.id),roles:localStorage.getItem(paths.roles)};
  },paths);
  assert.deepEqual(before.rows,['message']);
  let f=await control();
  const tap=s=>f.locator('#mvec '+s).click({timeout:15000});
  const state=()=>page.evaluate(async()=>{
    const V=YWVecMem;
    const hits=await V.search('mira','黃花風鈴木');
    // The memory hall can separately index a first-chat milestone. Verify
    // the original message by id and every type of hit while paused.
    const rows=V.enabled('mira') ? hits.filter(x=>x.type==='msg').map(x=>x.id) : hits.length;
    return [V.enabled('mira'),V.enabled('another'),V.cfg().mode,rows];
  });
  await page.evaluate(paths=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(this===localStorage && k===paths.roles)throw new DOMException('full','QuotaExceededError');
      if(this===localStorage && k===paths.source)return;
      return write.call(this,k,v);
    };
  },paths);
  await tap('[data-vm=on]');
  assert.deepEqual(await state(),[false,false,'auto',0]);
  assert.equal(await f.locator('[data-vm=on]').getAttribute('aria-checked'),'false');
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),paths.roles),before.roles);
  await tap('[data-vm=mode][data-v=local]');
  assert.deepEqual(await state(),[false,false,'local',0]);
  assert.match(await f.innerText('#mv-pending'),/這個分頁/);
  const count=await page.evaluate(()=>YWVecMem.count('mira'));
  assert.ok(count.total>0,'a pause retains the original index');
  await boot();
  assert.deepEqual(await state(),[false,false,'local',0]);
  f=await control();
  await tap('[data-vm=save-pause]');
  await f.locator('#mv-pending').waitFor({state:'detached'});
  assert.deepEqual(await state(),[false,false,'local',0]);
  assert.deepEqual(await page.evaluate(p=>[
    JSON.parse(localStorage.getItem(p.roles)).off,JSON.parse(localStorage.getItem(p.source)).mode
  ],paths),[{mira:1,another:1},'local']);
  await tap('[data-vm=on]');
  assert.deepEqual(await state(),[true,false,'local',before.rows]);
  assert.deepEqual(remote,[]);
  assert.deepEqual(errors,[]);
  console.log('✓ 320px 權限開關、兩種寫入故障、立即停止、重開、重試、原記錄可查，外部請求數',remote.length);
}finally{
  await browser.close();
  srv.close();
}
