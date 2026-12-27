// 兩個隔離儲存區，資料只流向本機測試用的記憶體 WebDAV。
import {createServer} from 'node:http';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {gunzipSync,gzipSync} from 'node:zlib';
import {keyFrom,b64,lock,openJSON} from '../../chizu/modules/sync/pack.mjs';
import {withBrowser,overflow} from './browser.mjs';

const files=new Map(),calls=[];
let tag=0;
// 這一組使用已建立的資料夾。首次建立空間的情境另見 sync.test.mjs。
const keys={};
for(const room of ['public','private','new']){
  const info={app:'chizu',format:1};
  if(room!=='public'){
    const salt=crypto.getRandomValues(new Uint8Array(16));
    const key=keys[room]=await keyFrom('unique test phrase',salt);
    info.salt=b64(salt);info.check=b64(await lock(new TextEncoder().encode('chizu'),key));
  }
  files.set('/'+room+'/chizu.json',{b:Buffer.from(JSON.stringify(info)),tag:String(++tag)});
}
const server=createServer(async(req,res)=>{
  const body=[];
  for await(const b of req)body.push(b);
  const headers={'access-control-allow-origin':'*','access-control-allow-methods':'PUT,GET,DELETE,OPTIONS,MKCOL,PROPFIND','access-control-allow-headers':'authorization,content-type,depth'};
  const send=(code,data='')=>res.writeHead(code,headers).end(data);
  const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
  if(req.method==='OPTIONS')return send(204);
  if(req.headers.authorization!=='Basic '+Buffer.from('test:only-local').toString('base64'))return send(401);
  calls.push(req.method+' '+path);
  if(req.method==='MKCOL')return send(201);
  if(req.method==='PUT'){files.set(path,{b:Buffer.concat(body),tag:String(++tag)});return send(201);}
  if(req.method==='GET')return files.has(path)?send(200,files.get(path).b):send(404);
  if(req.method==='DELETE'){files.delete(path);return send(204);}
  const names=[...files.keys()].filter(k=>k.startsWith(path)&&!k.slice(path.length).includes('/'));
  return send(207,`<?xml version="1.0"?><D:multistatus xmlns:D="DAV:">${names.map(k=>`
    <D:response><D:href>${k}</D:href><D:propstat><D:prop>
    <D:getetag>${files.get(k).tag}</D:getetag><D:getcontentlength>${files.get(k).b.length}</D:getcontentlength>
    <D:resourcetype/></D:prop></D:propstat></D:response>`).join('')}</D:multistatus>`);
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port;
try{
  await withBrowser(async({open})=>{
    const start=async(size,dark=false)=>{
      const p=await open({size,dark,path:'/chizu/#/sync'});
      p.setDefaultTimeout(35000);
      await p.waitForSelector('.sy');
      await p.evaluate(async()=>{
        const [Y,L,K,{store},{settings},{blobs},{db}]=await Promise.all(['modules/sync/run','modules/ledger/data','modules/ledger/lock','core/store','core/settings','core/blobs','core/db'].map(n=>import('/chizu/'+n+'.mjs')));
        await K.ready;
        settings.set('sync.auto',false);
        Object.assign(window,{w:{Y,L,K,store,settings,blobs,db}});
      });
      return p;
    };
    const connect=(p,room,encrypt=true)=>p.evaluate(async({url,encrypt})=>{
      const {Y}=w;
      return Y.connect({type:'dav',url,user:'test'},{secret:'only-local',pass:encrypt?'unique test phrase':''});
    },{url:base+'/'+room+'/',encrypt});
    const refresh=p=>p.evaluate(()=>w.Y.sync());
    const wait=p=>p.waitForFunction(()=>!w.Y.state.value.busy&&!w.Y.state.value.error&&w.settings.peek('sync.last')?.wallet==='synced');
    const button=p=>p.getByRole('switch',{name:'起司錢包同步'});
    const turnOn=async p=>{
      await button(p).click();
      await p.getByRole('button',{name:'開啟並同步',exact:true}).last().click();
      await wait(p);
    };
    const a=await start('phone');
    const ids=await a.evaluate(async()=>{
      const {store,L,settings,blobs}=w;
      L.changeBase('CNY');
      const img=await blobs.put(new Blob(['private image'],{type:'image/png'}),{private:true});
      const cash=L.saveAcc(null,{title:'日常零用',type:'cash',now:1300});
      const tx=L.save({type:'out',account:cash.id,title:'小金庫雨傘',amount:36,receipt:img,category:'shop'});
      const note=store.create('note',{title:'獨立記事'});
      const bud=L.setBudget('all',7000);
      store.create('fund',{title:'一趟旅行',goal:20000,logs:[{at:tx.date,n:8500}]});
      settings.set('ledger.veil',true);
      await store.flush();
      return {cash:cash.id,tx:tx.id,bud:bud.id,note:note.id,img};
    });

    await connect(a,'public',false);
    const ordinary=[...files].find(([k])=>k.startsWith('/public/devices/'));
    const text=gunzipSync(ordinary[1].b).toString();
    assert.ok(text.includes('獨立記事'));
    for(const v of [ids.cash,ids.tx,ids.img,'小金庫雨傘','一趟旅行','ledger.currency'])assert.ok(!text.includes(v),v);
    assert.ok(!calls.some(line=>line.includes('/wallet/')||line.includes('/files/')));
    assert.equal(await button(a).count(),0);
    assert.ok(await a.evaluate(()=>{
      const {Y,settings}=w;
      try{Y.setWallet(true,Y.target(),settings.peek('sync.last'));return false;}catch{return true;}
    }));
    // 舊版混合清單仍保留，新的普通清單連錢包刪除標記也不應送出。
    const legacy=JSON.parse(text);
    const old=await a.evaluate(async ids=>{
      const {store,db}=w,st=await db.kvGet('sync:state'),o=store.peek(ids.cash);
      const vv={legacy:1};
      delete st.split;st.meta[o.id]={vv,k:'old'};st.base[o.id]=[{vv,o}];await db.kvSet('sync:state',st);
      return {id:o.id,vv,o};
    },ids);
    legacy.items.push(old);delete legacy.scope;
    const previous={b:gzipSync(JSON.stringify(legacy)),tag:String(++tag)};
    files.set(ordinary[0],previous);
    await refresh(a);await refresh(a);
    assert.equal(files.get(ordinary[0]),previous);
    const pair=[...files].filter(([k])=>k.startsWith('/public/devices/')&&k!==ordinary[0]);
    assert.equal(pair.length,1);assert.ok(!gunzipSync(pair[0][1].b).toString().includes(ids.cash));
    assert.equal((await connect(a,'private')).wallet,'off');
    await button(a).click();
    await a.getByRole('button',{name:'取消',exact:true}).last().click();
    await refresh(a);
    assert.ok(!calls.some(line=>line.includes('/wallet/')));
    await turnOn(a);
    const snap=[...files.keys()].find(k=>k.startsWith('/private/wallet/devices/'));
    assert.ok(snap);
    const photo='/private/wallet/files/'+ids.img;
    assert.ok(files.has(photo));
    assert.ok(!files.has('/private/files/'+ids.img));
    for(const f of [snap,photo]){
      const bytes=files.get(f).b;
      assert.equal(bytes.subarray(0,3).toString('hex'),'435a31');
      assert.ok(!bytes.includes('private image')&&!bytes.includes('小金庫雨傘'));
    }
    assert.deepEqual(await overflow(a),[]);

    const data=await openJSON(files.get(snap).b,keys.private);
    assert.ok(!JSON.stringify(data).includes('ledger.veil'));
    assert.ok(!data.items.some(x=>x.id===ids.note));
    const b=await start('small',true);
    const req=calls.length;
    await connect(b,'private');
    assert.ok(!calls.slice(req).some(line=>line.includes('/wallet/')));
    const local=(p,id)=>p.evaluate(id=>w.store.peek(id),id);
    assert.equal((await local(b,ids.note)).title,'獨立記事');
    assert.equal(await local(b,ids.cash),null);
    await turnOn(b);
    assert.equal((await local(b,ids.tx)).title,'小金庫雨傘');
    assert.deepEqual(await b.evaluate(async({cash,img})=>{
      const {L,store,blobs,db}=w;
      return [L.base(),L.balance(store.peek(cash)),L.budgetOf('all').left,L.fundOf(L.funds()[0]).have,
        L.veiled(),await (await blobs.blob(img)).text(),(await db.get('blobs',img)).private];
    },ids),['CNY',1264,6964,8500,false,'private image',true]);
    assert.deepEqual(await overflow(b),[]);
    await button(b).click();
    const off=calls.length;
    const change=(p,n)=>p.evaluate(n=>{w.L.setBudget('all',n);},n);
    await change(b,7900);await refresh(b);
    assert.ok(!calls.slice(off).some(line=>line.includes('/wallet/')));
    await refresh(a);
    assert.equal((await local(a,ids.bud)).amount,7000);
    await turnOn(b);await refresh(a);
    assert.equal((await local(a,ids.bud)).amount,7900);
    await a.evaluate(async()=>{await w.K.setPin('1847');w.K.close();});
    await change(b,8350);await refresh(b);
    const paused=calls.length;
    assert.equal((await refresh(a)).wallet,'locked');
    assert.ok(!calls.slice(paused).some(line=>line.includes('/wallet/')));
    assert.equal((await local(a,ids.bud)).amount,7900);
    await a.evaluate(async()=>{await w.K.tryPin('1847');});await refresh(a);
    assert.equal((await local(a,ids.bud)).amount,8350);
    // 切換前的試連線不能先替換舊憑證。驗證失敗後還是可以用原先的授權。
    const denied=[],offset=a.errors.length;
    const track=response=>{
      if(response.status()===401)denied.push(response.url());
    };
    a.on('response',track);
    const keep=await a.evaluate(async()=>{
      const {settings,Y,db}=w;
      const before=Y.target(),grant=settings.peek('sync.wallet'),id=await db.kvGet('sync:dev');
      const url=new URL('../new/',before.url).href;
      let refused=0;
      for(const pair of [{secret:'wrong',pass:'wrong'},{secret:'only-local',pass:'wrong'}]){
        try{await Y.connect({type:'dav',url,user:'test'},pair);}
        catch{refused++;}
      }
      return [refused,Y.target()===before,settings.peek('sync.wallet')===grant,(await db.kvGet('sync:dev'))===id];
    });
    a.off('response',track);
    assert.deepEqual(denied,[base+'/new/chizu.json']);
    // Chromium 與 WebKit 也可能將測試要求的這一次 401 記入主控台。
    const authErrors=a.errors.splice(offset);
    assert.ok(authErrors.length<=1&&authErrors.every(msg=>/401.*Unauthorized/i.test(msg)),authErrors.join(' '));
    assert.deepEqual(keep,[2,true,true,true]);
    assert.equal((await refresh(a)).wallet,'synced');

    // 確認過一筆時又有另一台移除第二筆，必須讓人看過新份數，再重新確認。
    const extra=await b.evaluate(cash=>[12,16].map(amount=>w.L.save({
      type:'out',account:cash,title:'模擬重複',category:'shop',amount
    }).id),ids.cash);
    await refresh(b);await refresh(a);
    const remove=(page,id)=>page.evaluate(id=>w.store.destroy(id),id);
    const review=(page,use='none')=>page.evaluate(async use=>{
      const {Y}=w;
      try{await Y.sync({walletSure:use==='last'?w.lastProof:use==='any'});return [];}
      catch(err){
        w.lastProof=err.proof;
        return [err.many,err.money,!!err.proof];
      }
    },use);
    const accept=async page=>{
      await page.getByRole('button',{name:'看怎麼辦',exact:true}).click();
      await page.getByRole('button',{name:'照樣同步',exact:true}).click();
      await wait(page);
    };
    assert.equal(await remove(b,extra[0]),1);
    assert.deepEqual(await review(b,'any'),[1,true,true]);
    await accept(b);
    assert.deepEqual(await review(a),[1,true,true]);
    assert.ok(await local(a,extra[0]));
    assert.equal(await remove(b,extra[1]),1);
    assert.deepEqual(await review(b),[1,true,true]);
    await accept(b);
    assert.deepEqual(await review(a,'last'),[2,true,true]);
    for(const id of extra)assert.ok(await local(a,id));
    await accept(a);
    for(const id of extra)assert.equal(await local(a,id),null);
    await refresh(b);
    assert.equal((await local(b,ids.tx)).title,'小金庫雨傘');
    // 兩台離線改同一筆，先保留各自版本。一般同步頁不得出現帳目內容。
    const edit=(page,amount,note)=>page.evaluate(([id,amount,note])=>w.store.update(id,{amount,note}),[ids.tx,amount,note]);
    await edit(a,52,'第一台修改');await edit(b,63,'第二台修改');
    await refresh(a);
    const requiresChoice=page=>page.evaluate(async()=>{
      try{await w.Y.sync();return false;}catch(e){return !!e.money&&!!e.notice;}
    });
    assert.ok(await requiresChoice(b));
    assert.equal((await local(b,ids.tx)).amount,63);
    assert.doesNotMatch(await b.locator('.sy-now').innerText(),/小金庫雨傘|第二台修改|第一台修改|¥/);
    const show=()=>b.getByRole('button',{name:'比對版本',exact:true}).click();
    await show();
    const dialog=b.locator('.sy-compare');
    await dialog.waitFor();
    const save=dialog.getByRole('button',{name:'保留選擇並同步'});
    assert.ok(await save.isDisabled());
    assert.deepEqual(await overflow(b),[]);
    await dialog.getByRole('button',{name:'取消',exact:true}).click();
    await dialog.waitFor({state:'detached'});
    assert.equal((await local(b,ids.tx)).amount,63);
    await show();
    await dialog.locator('label').filter({hasText:'第一台修改'}).click();
    await edit(a,75,'已更新的金額');await refresh(a);
    await save.click();
    await dialog.waitFor({state:'detached'});
    await b.waitForFunction(()=>!!w.Y.state.peek().error?.notice);
    assert.equal((await local(b,ids.tx)).amount,63);
    await show();
    await dialog.locator('label').filter({hasText:'已更新的金額'}).click();
    assert.match(await dialog.innerText(),/¥75/);
    await save.click();await wait(b);
    await refresh(a);
    for(const page of [a,b]){
      const fresh=await local(page,ids.tx);
      assert.equal(fresh.amount,75);assert.equal(fresh.note,'已更新的金額');
    }
    const original=files.get(snap);
    const before=calls.length;
    assert.equal((await connect(a,'new')).wallet,'off');
    assert.ok(!calls.slice(before).some(line=>line.includes('/wallet/')));
    assert.equal(files.get(snap),original);
    assert.equal((await local(a,ids.bud)).amount,8350);
    assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
    console.log('一般清單不含金融資料、雙端獨立授權、加密收據、鎖定暫停、保留憑證、刪除確認、跨裝置版本比對及切換空間通過');
  });
}finally{server.close();server.closeAllConnections();}
