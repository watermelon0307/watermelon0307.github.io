// Interrupt the IDB factory before the first handle exists. The store,
// profile binding, SQL image, device key and later reads are all real.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {page,browser,base,srv}=await localBrowser();
const errors=[];
page.on('pageerror',e=>errors.push(e.name));
try {
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    const query=new URL(location.href).searchParams;
    const mode=query.get('interrupt'), id=query.get('user');
    for(const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id,login:id,nick:'測試'})
    }))localStorage.setItem(key,value);
    const proto=IDBFactory.prototype,open=proto.open;
    const test=window.probe={mode,count:0,writes:0,created:0,same:true};
    let physical;
    proto.open=function(name,...args) {
      if(!/^yuwen-html(?:~|$)/.test(name)||window.__yuwenLocal)return open.call(this,name,...args);
      if(!physical)physical=name;
      test.same&&=physical===name;
      if((++test.count===1 && mode!=='normal') || mode==='permanent'){
        if(mode==='owner')localStorage.setItem('yowen_session',JSON.stringify({id:'next'}));
        if(mode==='sync')throw new DOMException('closed','InvalidStateError');
        const error=new DOMException('open',({denied:'SecurityError',abort:'AbortError',
          quota:'QuotaExceededError',version:'VersionError'})[mode]||'UnknownError');
        const failed={error};
        setTimeout(()=>failed.onerror?.(new Event('error')),0);
        return failed;
      }
      const req=open.call(this,name,...args);
      req.addEventListener('upgradeneeded',()=>test.created++);
      return req;
    };
    const tx=IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction=function(stores,mode,...args){
      if(this.name===physical && test.mode==='twice' && mode==='readonly' && !window.__yuwenLocal)
        throw new DOMException('scan','InvalidStateError');
      if(this.name===physical&&mode==='readwrite')test.writes++;
      return tx.call(this,stores,mode,...args);
    };
  });

  async function open(mode,ok,count,user='probe'){
    await page.goto(base+'/index.html?from=intro&interrupt='+mode+'&user='+user,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.getElementById('boot')?.dataset.startupFailed==='yes'||
      (window.__yuwenLocal&&window.YWVecMemApp?.db&&window.WarmthOS),null,{timeout:45000});
    const result=await page.evaluate(async()=>{
      const local=window.__yuwenLocal;
      if(local&&!local.ok){
        await local.put('/data/no-write',new Uint8Array([9]));
        await local.flush();
      }
      return {...probe,ok:!!local?.ok,failed:document.getElementById('boot')?.dataset.startupFailed==='yes',
        message:window.YWVecMemApp?.db?.get('SELECT content FROM messages WHERE id=?','open_msg')?.content};
    });
    console.log(mode,result.ok,result.count,result.writes,result.created);
    assert.equal(result.ok,ok,mode);
    assert.equal(result.count,count,mode);
    assert.ok(result.same,mode);
    if(!ok)assert.equal(result.writes,0,mode);
    if(mode==='owner')assert.ok(result.failed);
    return result;
  }
  async function seed(user){
    await open('normal',true,1,user);
    await page.evaluate(async value=>{
      const {db}=YWVecMemApp,at=Date.now()-60000;
      db.tx(()=>{
        db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
          'open_char','曙光',JSON.stringify({proactiveOff:true}),at,at);
        db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
          'open_room','["open_char"]',at,at,at);
        db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,'text',?,?)",
          'open_msg','open_room','open_char',value,at);
      });
      await __yuwenLocal.flush();
    },user);
  }
  await seed('probe');
  for(const mode of ['temporary','sync'])
    assert.equal((await open(mode,true,2)).message,'probe');
  await open('twice',false,2);
  for(const mode of ['permanent','owner','abort','quota','version','denied'])
    await open(mode,false,mode==='permanent'?2:1);
  assert.equal((await open('normal',true,1)).message,'probe');
  await seed('other');
  assert.equal((await open('temporary',true,2,'other')).message,'other');
  // Remove only the synthetic second account's device key. The read
  // still returns its message, but recovery cannot silently replace a key.
  await page.evaluate(async()=>{
    await __yuwenLocal.flush();
    await new Promise((resolve,reject)=>{
      const req=indexedDB.open('yuwen-html');
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const db=req.result,tx=db.transaction('files','readwrite');
        tx.oncomplete=()=>{db.close();resolve();};
        tx.onabort=()=>{db.close();reject(tx.error);};
        tx.objectStore('files').delete('/data/secret.key');
      };
    });
  });
  assert.equal((await open('nokey',false,2,'other')).message,'other');
  assert.equal((await open('temporary',true,2)).message,'probe');
  // A new partition's first failed request must never become a new save.
  const missing=await open('missing',false,2,'absent');
  assert.equal(missing.created,1);
  if(await page.evaluate(()=>typeof indexedDB.databases==='function'))
    assert.equal(await page.evaluate(async()=>(await indexedDB.databases()).some(d=>d.name==='yuwen-html')),false);
  assert.deepEqual(errors,[]);
} finally {await browser.close();srv.close();}
