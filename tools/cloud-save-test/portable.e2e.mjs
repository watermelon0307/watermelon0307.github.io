// Exercise actual JSON downloads, SQLite, cloud uploads and account-scoped
// IndexedDB. All strings are synthetic. No credential leaves this process.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {localBrowser} from '../check/browser-fixture.mjs';
import {cloud} from './local-cloud.mjs';
import {chooseCloud,device,sync} from './local-app.mjs';

const world=await localBrowser();
const report={engine:world.browser.version(),errors:[],checks:[]};
const server=cloud();
const open=name=>device(world,report.errors,server,name);
const pass=label=>{report.checks.push(label);console.log('✓',label);};

async function configure(d,label,portable){
  return d.page.evaluate(async ({label,portable})=>{
    const {llm,db,box}=YWVecMemApp;
    const key='fixture-model-'+label;
    const current=db.getSetting('providers',[])[0];
    const provider=llm.save({id:current?.id,kind:'openai',name:'Private '+label,
      model:'model',baseUrl:'https://fixture.invalid/model?token=fixture-url-'+label,apiKey:key});
    db.setSetting('default_provider',provider.id);
    db.setSetting('image_gen',{apiKey:box.encrypt('fixture-image-'+label),model:'fixture-image-model'});
    db.setSetting('mcp_servers',[{id:'local',token:box.encrypt('fixture-tool-'+label),
      url:'https://fixture.invalid/mcp?token=fixture-mcp-'+label,enabled:false}]);
    db.setSetting('voice_keys',{elevenlabsKey:box.encrypt('fixture-voice-'+label)});
    db.setSetting('calendar_token','fixture-calendar-'+label);
    if (portable) db.setSetting('portable-note',portable);
    await __yuwenLocal.flush();
    return {main:db.raw.key,encrypted:db.getSetting('providers',[])[0].apiKey};
  },{label,portable});
}
async function local(d,label,note){
  // Send only a Boolean to Node. Never log a service configuration on failure.
  const ok=await d.page.evaluate(({label,note})=>{
    const {llm,db,box}=YWVecMemApp;
    const providers=llm.configs();
    return db.getSetting('portable-note','')===note &&
      providers.length===1 && providers[0].apiKey==='fixture-model-'+label &&
      providers[0].id===db.getSetting('default_provider',null) &&
      box.decrypt(db.getSetting('image_gen',{}).apiKey)==='fixture-image-'+label &&
      box.decrypt(db.getSetting('mcp_servers',[])[0]?.token)==='fixture-tool-'+label &&
      box.decrypt(db.getSetting('voice_keys',{}).elevenlabsKey)==='fixture-voice-'+label &&
      db.getSetting('calendar_token',null)==='fixture-calendar-'+label;
  },{label,note});
  assert.ok(ok,'expected device-specific credentials and shared note');
}
async function download(d){
  const [file]=await Promise.all([d.page.waitForEvent('download'),d.page.evaluate(()=>__yuwenLocal.backup())]);
  const bundle=JSON.parse((await readFile(await file.path())).toString());
  assert.equal(bundle.app,'yuwen-html');
  return bundle;
}
function clean(entries,encrypted){
  assert.ok(entries.length>0);
  const raw=Buffer.concat(entries.map(([,bytes])=>bytes));
  const flags={
    keyFile:entries.some(([path])=>path.endsWith('/secret.key')),
    serviceConfig:raw.includes('fixture-url-')||raw.includes('fixture-mcp-')||raw.includes('fixture-calendar-'),
    plaintext:raw.includes('fixture-model-'),
    rawSensing:raw.includes('fixture-sensing-'),
    ciphertext:raw.includes(encrypted),
    note:raw.includes('reading-club')
  };
  assert.deepEqual(flags,{keyFile:false,serviceConfig:false,plaintext:false,rawSensing:false,ciphertext:false,note:true});
}
const unpack=bundle=>Object.entries(bundle.files).map(([k,v])=>[k,Buffer.from(v,'base64')]);
async function reopen(d){
  await d.page.reload({waitUntil:'domcontentloaded'});
  await d.attach();
}
async function restore(d,bundle){
  const p=d.page;
  const picker=p.waitForEvent('filechooser');
  await p.evaluate(()=>{void __yuwenLocal.restore();});
  p.once('dialog',async dialog=>{
    if(dialog.type()==='confirm')await dialog.accept();
    else await dialog.dismiss();
  });
  const event=await picker;
  await Promise.all([p.waitForEvent('domcontentloaded'),event.setFiles({
    name:'offline-fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bundle))
  })]);
  await d.attach();
}
// Recreate the old layout, including a real ciphertext produced by this
// isolated profile. Never import values from any installed profile or file.
async function legacyFile(d,bundle,main){
  const old=structuredClone(bundle);
  const legacy=await d.page.evaluate(({main,body})=>{
    const {db}=YWVecMemApp;
    const sql=new db.raw.db.constructor(Uint8Array.fromBase64(body));
    try{
      for(const key of ['providers','default_provider','mcp_servers','calendar_token','image_gen','voice_keys']){
        sql.run('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)',[key,JSON.stringify(db.getSetting(key))]);
      }
      sql.run('INSERT INTO push_subs(endpoint,data,created_at) VALUES(?,?,?)',
        ['https://fixture.invalid/push','{"auth":"fixture-subscription"}',1]);
      for (const [id,type,payload] of [
        ['old-wake','percept',JSON.stringify({wakeId:'w1',note:'fixture-sensing-location',events:[{text:'fixture-sensing-weather'}]})],
        ['bad-wake','percept','fixture-sensing-malformed'],
        ['nested-wake','percept',JSON.stringify({wakeId:{text:'fixture-sensing-nested'}})],
        ['text-wake','percept',JSON.stringify({wakeId:'w fixture-sensing-not-an-id'})],
        ['nul-wake','percept',JSON.stringify({wakeId:'w12\u0000fixture-sensing-invisible'})],
        ['other','reminder',JSON.stringify({reason:'reading-club'})]
      ]) sql.run("INSERT INTO jobs(id,type,run_at,payload,status,created_at) VALUES(?,?,0,?,'done',0)",[id,type,payload]);
      const [key,bytes]=[...__yuwenLocal.files].find(([path])=>path.endsWith('/secret.key'));
      return {[main]:sql.export().toBase64(),[key]:bytes.toBase64()};
    } finally {sql.close();}
  },{main,body:old.files[main]});
  Object.assign(old.files,legacy);
  return old;
}
async function migration(d,legacy,seed){
  const p=d.page;
  const pageURL=world.base+'/index.html?from=intro';
  // Replace this throwaway profile's file store with an old installation.
  await p.evaluate(async files=>{
    await __yuwenLocal.flush();
    __yuwenLocal.halt();
    await new Promise((resolve,reject)=>{
      const open=indexedDB.open('yuwen-html');
      open.onerror=()=>reject(open.error);
      open.onsuccess=()=>{
        const db=open.result,tx=db.transaction('files','readwrite'),s=tx.objectStore('files');
        tx.onabort=()=>reject(tx.error);
        tx.oncomplete=()=>{db.close();resolve();};
        s.clear();
        for(const [path,body] of Object.entries(files))s.put(Uint8Array.fromBase64(body),path);
      };
    });
    sessionStorage.setItem('fail-upgrade','1');
  },legacy.files);
  await p.addInitScript(()=>{
    if(window!==top || sessionStorage.getItem('fail-upgrade')!=='1')return;
    const proto=IDBObjectStore.prototype,original=proto.put;
    window.releaseWrites=()=>{proto.put=original;sessionStorage.removeItem('fail-upgrade');};
    proto.put=function(value,key){
      const result=original.call(this,value,key);
      if(this.name==='files' && Array.isArray(key) && key[0]==='yw:device-settings'){
        this.transaction.abort();
        window.aborted=true;
      }
      return result;
    };
  });
  await p.goto(pageURL,{waitUntil:'domcontentloaded'});
  await d.attach();
  await p.waitForFunction(()=>window.aborted && YWVecMemApp.db.raw.saveFailed);
  const persisted=()=>p.evaluate(main=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('yuwen-html');
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result,tx=db.transaction('files'),s=tx.objectStore('files');
      const raw=s.get(main),device=s.get(['yw:device-settings',main]);
      tx.onabort=()=>reject(tx.error);
      tx.oncomplete=()=>{
        db.close();
        const text=new TextDecoder().decode(raw.result);
        resolve({device:!!device.result,legacy:text.includes('fixture-url-'),push:text.includes('fixture-subscription')});
      };
    };
  }),seed.main);
  assert.deepEqual(await persisted(),{device:false,legacy:true,push:true});
  await local(d,'A','reading-club');
  clean(unpack(await download(d)),seed.encrypted);
  pass('interrupted migration keeps old SQLite intact and still allows a safe file download');
  await p.evaluate(async()=>{releaseWrites();await __yuwenLocal.flush();});
  assert.deepEqual(await persisted(),{device:true,legacy:false,push:false});
  await reopen(d);
  await local(d,'A','reading-club');
  assert.equal(await p.evaluate(()=>YWVecMemApp.db.getSetting('push:subscriptions',[]).length),1);
  clean(unpack(await download(d)),seed.encrypted);
  pass('retry migrates the service settings and push subscription atomically across a restart');
}
try {
  const a=await open('A'),b=await open('B');
  const seed=await configure(a,'A','reading-club');
  await configure(b,'B','other-note');
  await reopen(a);
  await local(a,'A','reading-club');
  pass('device credentials survive reload and decrypt locally');
  const bundle=await download(a);
  clean(unpack(bundle),seed.encrypted);
  const old=await legacyFile(a,bundle,seed.main);
  pass('download contains the note without the device key, provider fields or encrypted credentials');
  assert.equal(await sync(a.page),'idle');
  clean(server.meta.manifest.files.map(f=>{
    const blob=server.blobs.get(f.h+(f.z?'.gz':''));
    return [f.p,f.z?gunzipSync(blob):blob];
  }),seed.encrypted);
  pass('decompressed cloud payload omits the same device settings');
  await configure(a,'A2');
  assert.equal(await sync(a.page),'idle');
  assert.equal(server.commits,1,'rotating a device key must not publish a revision');
  await local(a,'A2','reading-club');
  pass('changing only device credentials does not upload a second snapshot');
  assert.equal(await sync(b.page),'wait');
  await chooseCloud(b);
  await local(b,'B','reading-club');
  assert.equal(await sync(b.page),'idle');
  assert.equal(server.commits,1);
  pass('cloud restore keeps the receiving device credentials and has a stable signature');
  await configure(b,'B2','second-note');
  await restore(b,bundle);
  await local(b,'B2','reading-club');
  pass('JSON file restore preserves the receiving device configuration');
  await restore(b,old);
  await local(b,'B2','reading-club');
  assert.equal(await b.page.evaluate(()=>YWVecMemApp.db.getSetting('push:subscriptions',[]).length),0);
  clean(unpack(await download(b)),seed.encrypted);
  pass('legacy import cannot replace this device’s providers, decryption key or push settings');
  assert.deepEqual(await b.page.evaluate(()=>YWVecMemApp.db.all(
    "SELECT id,payload FROM jobs WHERE id IN ('old-wake','bad-wake','nested-wake','text-wake','nul-wake','other') ORDER BY id"
  ).map(row=>[row.id,JSON.parse(row.payload)])), [
    ['bad-wake',{wakeId:null}],['nested-wake',{wakeId:null}],['nul-wake',{wakeId:null}],
    ['old-wake',{wakeId:'w1'}],['other',{reason:'reading-club'}],['text-wake',{wakeId:null}]
  ]);
  pass('old sensing jobs retain only the local wake ID and preserve unrelated reminders');
  await b.page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    try{
      db.tx(()=>{
        db.setSetting('providers',[]);
        db.setSetting('portable-note','rollback');
        throw Error('cancelled');
      });
    }catch{}
    await __yuwenLocal.flush();
  });
  await reopen(b);
  await local(b,'B2','reading-club');
  pass('transaction rollback covers both device and portable settings');
  await migration(a,old,seed);
  // A second database might not have been opened (and migrated) this boot.
  await a.page.evaluate(bytes=>{
    __yuwenLocal.files.set('sqlite:/data/auxiliary.db',Uint8Array.fromBase64(bytes));
  },old.files[seed.main]);
  const secondary=await download(a);
  clean(unpack(secondary),seed.encrypted);
  assert.ok(secondary.files['sqlite:/data/auxiliary.db']);
  pass('a dormant legacy SQLite file is cleaned without losing the file');
  assert.deepEqual(report.errors,[]);
  if(process.env.PORTABLE_OUT)await writeFile(process.env.PORTABLE_OUT,JSON.stringify(report,null,2)+'\n');
  console.log(report.checks.length,'portable backup checks passed');
} finally {
  await world.browser.close();
  world.srv.close();
}
