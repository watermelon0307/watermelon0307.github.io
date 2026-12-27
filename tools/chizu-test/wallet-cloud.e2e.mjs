// 只用隔離瀏覽器與記憶體中的 DAV 回應，沒有真實登入、發送或帳目。
import {createServer} from 'node:http';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({size:'small',path:'/chizu/money.html#/ledger/security'});
  p.setDefaultTimeout(40000);
  await p.waitForSelector('.le-security');
  const button=name=>p.getByRole('button',{name,exact:true}).last(),btn=()=>p.locator('.le-security button').filter({hasText:'WebDAV 加密備份'}).first();
  const calls=[];
  let bytes,filename;
  // WebKit 攔截 PUT 時不一定附帶 Blob。用本機回環服務檢查瀏覽器實際送出的位元組。
  const server=createServer(async(req,res)=>{
    const {method}=req,url=new URL(req.url,'http://127.0.0.1');
    const payload=[];
    for await(const chunk of req) payload.push(chunk);
    const headers={'access-control-allow-methods':'PUT,GET,OPTIONS,PROPFIND','access-control-allow-headers':'authorization,content-type,depth,if-none-match','access-control-allow-origin':'*'};
    if(method==='OPTIONS')return res.writeHead(204,headers).end();
    calls.push({method,path:url.pathname,create:req.headers['if-none-match']});
    if(method==='PUT'){
      bytes=Buffer.concat(payload);filename=url.pathname.split('/').at(-1);
      return res.writeHead(201,headers).end();
    }
    if(method==='PROPFIND'){
      const row=(f='')=>'<'+'d:response><d:href>/dav/account/CheeseMoney/'+f+'</d:href><d:propstat><d:prop><d:getlastmodified>Sun, 27 Dec 2026 12:00:00 GMT</d:getlastmodified><d:getcontentlength>'+bytes.length+'</d:getcontentlength></d:prop></d:propstat></d:response>';
      return res.writeHead(207,{...headers,'content-type':'application/xml'}).end('<d:multistatus xmlns:d="DAV:">'+row()+row(filename)+row('private.csv')+row('other.chizu')+'</d:multistatus>');
    }
    return res.writeHead(200,headers).end(bytes);
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const endpoint='http://127.0.0.1:'+server.address().port+'/dav/';
  try{
  await p.evaluate(async url=>{
    const [C,L,{store}]=await Promise.all(['connect/index','modules/ledger/data','core/store'].map(n=>import('/chizu/'+n+'.mjs')));
    const c=await C.addConnection('webdav',{config:{url,folder:'account',kind:'other',user:'tester'},
      allow:['read','update'],name:'備份測試',secrets:{password:'test-only'},test:false});
    const acc=L.saveAcc(null,{type:'cash',title:'小錢包',now:3200});
    const e=L.save({title:'藍色筆記本',amount:99,category:'shop',account:acc.id});
    const other=store.create('note',{title:'私人筆記'});
    window.fixture={c:C.connection(c.id),e:e.id,acc:acc.id,other:other.id};
  },endpoint);
  await btn().click();
  p.on('pageerror',e=>console.error(e.message));
  const pass='mocked cloud backup phrase',fill=txt=>p.locator('input[aria-label="備份密碼"]').fill(txt);
  const field=p.locator('.le-backup-session');
  await fill(pass);await p.locator('input[aria-label="再輸入一次"]').fill(pass);
  await button('加密並預覽').click();
  await button('確認上傳').waitFor();
  assert.equal(calls.length,0);
  assert.match(await field.innerText(),/2 筆/);
  assert.deepEqual(await overflow(p),[]);
  await button('確認上傳').click();
  await field.waitFor({state:'hidden'});
  assert.equal(calls.length,1);
  assert.equal(calls[0].create,'*');
  assert.match(calls[0].path,/^\/dav\/account\/CheeseMoney\/wallet-[0-9]{8}T[0-9]{6}Z-[a-z2-9]{12}\.chizu$/);
  assert.ok(bytes.length>40);
  assert.doesNotMatch(bytes.toString(),/藍色筆記本|mocked cloud|expense|chizu-ledger|小錢包|私人筆記/);
  await p.evaluate(async()=>{const {store}=await import('/chizu/core/store.mjs');store.remove(fixture.e);store.update(fixture.acc,{title:'新名稱'});});
  await btn().click();await p.getByRole('tab',{name:'查看版本'}).click();
  await button('讀取備份清單').click();
  const choices=field.locator('.le-dav-list button');
  await choices.first().waitFor();
  assert.equal(await choices.count(),1);
  await choices.first().click();
  await fill('different password');await button('打開').click();
  await field.getByRole('alert').waitFor();
  assert.equal(await field.locator('.le-restore-preview').count(),0);
  await fill(pass);await button('打開').click();await button('確認還原').waitFor();
  assert.match(await field.innerText(),/從回收站復原\s*1 筆/);
  assert.match(await field.innerText(),/保留本機版本\s*1 筆/);
  assert.deepEqual(await overflow(p),[]);
  const read=()=>p.evaluate(async()=>{const {store}=await import('/chizu/core/store.mjs');return [!!store.peek(fixture.e).deletedAt,store.get(fixture.acc).title];});
  assert.deepEqual(await read(),[true,'新名稱']);
  await button('確認還原').click();await field.waitFor({state:'hidden'});
  assert.deepEqual(await read(),[false,'新名稱']);
  const checks=await p.evaluate(async()=>{
    const [C,{remote},{settings},{store},Z]=await Promise.all(['connect/index','modules/ledger/backup-dav','core/settings','core/store','modules/ledger/safe'].map(n=>import('/chizu/'+n+'.mjs')));
    const conn=C.connection(fixture.c.id),dav=remote(conn),pass='test sim only';
    const fails=async fn=>{try{await fn();return false;}catch{return true;}};
    const invalid=await fails(()=>dav.read({path:'CheeseMoney/../private.csv'},pass));
    const pending=await dav.prepare(pass,false);
    const old=Z.previewRestore(await Z.openAll(await Z.sealAll(pass),pass));
    store.update(fixture.acc,{title:'其他'});
    const stale=await fails(()=>pending.upload())&&await fails(()=>old.apply());
    const second=await dav.prepare(pass,false);
    await C.updateConnection(conn.id,{allow:['read']});
    const change=await fails(()=>second.upload());
    settings.set('ai.localOnly',true);
    const local=await fails(()=>remote(C.connection(conn.id)).list());
    return {invalid,stale,change,local};
  });
  assert.deepEqual(checks,{invalid:true,stale:true,change:true,local:true});
  assert.deepEqual(calls.map(c=>c.method),['PUT','PROPFIND','GET','GET']);
  assert.deepEqual(p.errors,[]);
  console.log('✓ WebDAV 僅上傳確認的加密版本，還原核對刪除與新版本，權限變更或純本機會阻止傳送');
  }finally{server.close();server.closeAllConnections();}
});
