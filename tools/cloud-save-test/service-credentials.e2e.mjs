// Run a synthetic upgrade in a new browser profile. No real endpoints, accounts or credentials.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {page,browser,base,srv} = await localBrowser(undefined,[],{serve(req,res,path){
  if(path!=='vault-test')return false;
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end('<!doctype html><title>Local test</title>');
  return true;
}});
const errors=[];
const check=(result,message)=>{assert.ok(result,message);console.log('✓',message);};
page.on('pageerror',e=>errors.push(e.message));
const ready=async()=>{
  for(const m of ['mcp-vault','mcp']) await page.addScriptTag({url:base+'/os/'+m+'.js'});
  await page.evaluate(()=>WMCPVault.ready);
};
try{
  await page.goto(base+'/vault-test');
  await page.evaluate(async()=>{
    const encoder=new TextEncoder();
    const settings='warmth.connect.servers';
    const open=indexedDB.open('warmth.mcp.vault.guest',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('vault');
    const db=await new Promise((ok,no)=>{open.onsuccess=()=>ok(open.result);open.onerror=()=>no(open.error);});
    const old={
      id:'legacy',on:true,name:'Old',url:'https://media.invalid/mcp-FixtureOldMusicSecret/mcp',
      via:'direct',transport:'http',authType:'bearer',vaultRef:crypto.randomUUID(),auth:'',session:''
    };
    // This is the pre-upgrade storage format from the same device.
    const cryptoKey=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const aad=JSON.stringify(['guest',old.id,old.url,old.via,old.transport,old.authType]);
    const plain={url:old.url+'?token=FixtureQueryKey',auth:'FixtureOldHeader',session:'FixtureOldSession'};
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(aad)},cryptoKey,
      encoder.encode(JSON.stringify(plain)));
    const tx=db.transaction('vault','readwrite'),store=tx.objectStore('vault');
    store.put(cryptoKey,'deviceKey');
    store.put({iv,cipher},old.vaultRef);
    await new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=()=>no(tx.error);});
    db.close();
    const legacy={id:'plain',url:'https://media.invalid/mcp/FixturePlainMusicKey',name:'Original',via:'direct',on:false};
    const other={id:'plainPublic',url:'https://media.invalid/mcp-servers/mcp',via:'direct',on:true};
    localStorage.setItem(settings,JSON.stringify([legacy,old,other]));
    // First migration attempt, storage is full. Do not modify old records.
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k===settings)throw new DOMException('full','QuotaExceededError');
      write.call(this,k,v);
    };
  });
  await ready();
  check(await page.evaluate(()=>{
    const list=JSON.parse(localStorage.getItem('warmth.connect.servers'));
    const s=WMCP.server('legacy');
    return !list[0].vaultRef && list[0].url.endsWith('FixturePlainMusicKey') &&
      s.auth==='FixtureOldHeader' && s.url.endsWith('FixtureQueryKey') && s.session==='FixtureOldSession';
  }),'空間不足時保留可用的舊網址及舊版密文');

  await page.reload();
  await page.evaluate(()=>{
    // A concurrent modification lands between encrypt and replacing the local record.
    const cryptoSubtle=crypto.subtle, encrypt=cryptoSubtle.encrypt.bind(cryptoSubtle);
    let once=true;
    cryptoSubtle.encrypt=async(...args)=>{
      const encrypted=await encrypt(...args);
      if(once){
        once=false;
        const list=JSON.parse(localStorage.getItem('warmth.connect.servers'));
        list[0].name='Concurrent edit';
        localStorage.setItem('warmth.connect.servers',JSON.stringify(list));
      }
      return encrypted;
    };
  });
  await ready();
  check(await page.evaluate(()=>{
    const [plain,sealed,other]=JSON.parse(localStorage.getItem('warmth.connect.servers'));
    return plain.name==='Concurrent edit' && !plain.vaultRef && !!sealed.vaultRef &&
      !sealed.url.includes('Fixture') && other.url==='https://media.invalid/mcp-servers/mcp' && !other.vaultRef;
  }),'加密期間的後來編輯獲保留，一般公開路徑不變');
  await page.evaluate(()=>WMCPVault.hydrate());
  check(await page.evaluate(()=>{
    const rows=localStorage.getItem('warmth.connect.servers');
    const first=WMCP.server('plain'), second=WMCP.server('legacy');
    return !rows.includes('Fixture') && !!first.vaultRef && first.on===false && first.name==='Concurrent edit' &&
      first.url==='https://media.invalid/mcp/FixturePlainMusicKey' && second.auth==='FixtureOldHeader' &&
      second.session==='FixtureOldSession' && second.url==='https://media.invalid/mcp-FixtureOldMusicSecret/mcp?token=FixtureQueryKey';
  }),'舊明文和舊版加密網址一併換成裝置參照，保留本機權限');
  check(await page.evaluate(async()=>{
    const service={id:'music',via:'direct',on:true,transport:'http',url:'https://media.invalid/mcp-FixtureNewMusicKey/mcp'};
    let refused=false;
    try{WMCP.putServer(service);}catch(e){if(!/先加密/.test(e.message)) throw e; refused=true;}
    await WMCP.saveSecure(service);
    const rows=localStorage.getItem('warmth.connect.servers');
    const fields={refused,clean:!rows.includes('Fixture'),ref:!!WMCP.server('music')?.vaultRef,
      private:WMCPVault.needsSeal(service),present:JSON.parse(rows).filter(x=>x.id==='music').length};
    if(!fields.refused || !fields.clean || !fields.ref)throw Error(JSON.stringify(fields));
    return true;
  }),'只有安全儲存能新增含路徑金鑰的連線');
  await page.reload();
  await ready();
  check(await page.evaluate(async()=>{
    const first=WMCP.server('plain'),second=WMCP.server('legacy'),third=WMCP.server('music');
    const stored=localStorage.getItem('warmth.connect.servers');
    await Promise.all([WMCPVault.hydrate(),WMCPVault.hydrate()]);
    const db=await new Promise((ok,no)=>{
      const open=indexedDB.open('warmth.mcp.vault.guest',1);
      open.onsuccess=()=>ok(open.result);open.onerror=()=>no(open.error);
    });
    const records=await new Promise((ok,no)=>{
      const q=db.transaction('vault').objectStore('vault').getAll();
      q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error);
    });
    db.close();
    const keys=records.filter(x=>x instanceof CryptoKey);
    return keys.length===1 && !keys[0].extractable && records.length===4 &&
      records.filter(x=>x.version===2 && x.cipher instanceof ArrayBuffer).length===3 &&
      first.url.endsWith('FixturePlainMusicKey') && second.auth==='FixtureOldHeader' &&
      third.url.includes('FixtureNewMusicKey') && stored===localStorage.getItem('warmth.connect.servers');
  }),'重新啟動仍可用，重複載入不另建憑證，失敗與舊參照均已清理');
  check(await page.evaluate(async()=>{
    const service=WMCP.server('legacy');
    let sent=0;
    window.fetch=async(url,init)=>{
      if(url!==service.url) throw Error('unexpected route');
      const text=service.url+' FixtureOldMusicSecret FixtureQueryKey FixtureOldHeader FixtureOldSession';
      const {id}=JSON.parse(init.body);
      const response=++sent===1?{result:{content:[{type:'text',text}],meta:{note:text}}}:
        sent===2?{error:{message:text,code:7}}:{result:text};
      return Response.json({jsonrpc:'2.0',id,...response});
    };
    const result=await WMCP.rpc(service,'ping',{});
    const error=await WMCP.rpc(service,'ping',{}).then(()=>'',e=>e.message);
    const primitive=await WMCP.rpc(service,'ping',{});
    return sent===3 && error.includes('••') && result.meta.note.includes('••') &&
      primitive.includes('••') && !JSON.stringify([result,error,primitive]).includes('Fixture');
  }),'模擬服務回顯密碼時，正常回覆、純文字和錯誤都遮蔽');
  check(await page.evaluate(()=>{
    const rows=JSON.parse(localStorage.getItem('warmth.connect.servers'));
    const music=rows.find(x=>x.id==='music');
    const redacted={...music,vaultRef:undefined};
    if(!WMCP.credentialError(redacted))return false;
    music.url=music.url.replace('media.invalid','elsewhere.invalid');
    localStorage.setItem('warmth.connect.servers',JSON.stringify(rows));
    const locked=WMCP.server('music');
    return locked.locked && !locked.url.includes('Fixture') && !locked.auth;
  }),'未補填的路徑不可執行，換主機後無法解鎖舊參照');
  await page.evaluate(()=>localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({user:{id:'different'}})));
  await page.reload();
  await ready();
  check(await page.evaluate(()=>WMCP.server('legacy')===null && WMCP.server('plain')===null),'另一個帳號讀不到原服務');
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
  srv.close();
}
