// Measure reads on the real startup path. The fixture uses a clean loopback
// browser. No real saves, external requests, clock overrides or mocked storage.
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

let baseline=process.env.FILES_BASELINE==='1';
const reference=process.env.FILES_REFERENCE;
const served=[];
let pass=0;
const builds=reference?[readFileSync(reference),readFileSync(new URL('../../index.app.js',import.meta.url))]:null;
const html=reference&&readFileSync(new URL('../../index.html',import.meta.url),'utf8');
const {page,browser,base,srv}=await localBrowser(undefined,[],{serve(req,res){
  if(!reference)return false;
  const path=req.url.split('?')[0];
  if(path==='/index.html'){
    // WebKit can retain a preloaded module across document navigations.
    // Give both tags the same unique release URL on each comparison load.
    const id=(++pass).toString(16).padStart(20,'0');
    res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'});
    res.end(html.replaceAll(/index\.app\.js\?v=[0-9a-f]+/g,'index.app.js?v='+id));
    return true;
  }
  if(path==='/index.app.js'){
    served.push(baseline);
    res.writeHead(200,{'content-type':'application/javascript','cache-control':'no-store'});
    res.end(builds[baseline?0:1]);
    return true;
  }
  return false;
}});
const runs=Number(process.env.FILES_RUNS||2);
const faults=process.env.FILES_FAULTS!=='0';
const errors=[];
page.on('pageerror',err=>errors.push(err.message));
const report={engine:browser.version(),baseline,reads:[],faults:[],errors};
try {
  if(reference){
    report.bundleHashes=builds.map(b=>createHash('sha256').update(b).digest('hex'));
    assert.notEqual(report.bundleHashes[0],report.bundleHashes[1]);
  }
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for (const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'test',nick:'測試'})
    })) localStorage.setItem(k,v);

    // Exercise exact boundaries of all seven ranges, including the extra
    // callbacks needed when a batch ends exactly on a closed upper bound.
    const keys=['/data/','/data/\uffff','sqlite:','sqlite:\uffff',
                'sqlite:\uffff-last','/data/\uffff-after','!before','zz/after'];
    for(let i=1;i<=53;i++)keys.push('sqlite:test-'+String(i).padStart(2,'0'));
    for(let i=0;i<4096;i++)keys.push((i<128?'/data/tts/':'/uploads/test/')+String(i).padStart(4,'0'));
    const size=i=>i===1?0:i>=166&&i<174?512*1024:4096+(i%3);
    function bytes(i){
      const a=new Uint8Array(size(i));
      a.fill(i%251);
      if(a.length){a[0]=i>>>8;a[1]=i&255;a[a.length-1]=255-(i%251);}
      return a;
    }
    window.fixture={keys,size,bytes};
    const mode=sessionStorage.getItem('fixtureMode')||'native';
    const proto=IDBObjectStore.prototype;
    const seen=new WeakSet();
    const stat=window.readStats={mode,transactions:0,requests:0,callbacks:0,records:0,maxBatch:0,methods:{},aborted:false,writes:0};
    if(mode==='pair'||mode==='cursor'||mode==='mismatch'||mode==='abort-pair')proto.getAllRecords=undefined;
    if(mode==='cursor'||mode==='abort-cursor'){
      proto.getAllRecords=undefined;
      proto.getAllKeys=undefined;
    }
    // Abort the cheap, final handle check after a successful full scan.
    if(mode==='confirm'){
      const count=proto.count;
      proto.count=function(key){
        const tx=this.transaction;
        const r=count.apply(this,arguments);
        if(!window.__yuwenLocal&&this.name==='files'&&tx.db.name.includes('yuwen-html')&&
           key==='sqlite:/data/yuwen.db'&&!stat.aborted){
          r.addEventListener('success',()=>{stat.aborted=true;tx.abort();},{once:true});
        }
        return r;
      };
    }
    for(const method of ['getAllRecords','getAllKeys','getAll','openCursor','put','delete','clear']){
      const orig=proto[method];
      if(typeof orig!=='function')continue;
      proto[method]=function(...args){
        const tx=this.transaction;
        if(this.name!=='files'||!tx.db.name.includes('yuwen-html'))return orig.apply(this,args);
        if(tx.mode!=='readonly'){
          if(stat.aborted||stat.mismatch)stat.writes++;
          return orig.apply(this,args);
        }
        if(window.__yuwenLocal)return orig.apply(this,args);
        const query=method==='getAllRecords'?args[0]?.query:args[0];
        if(!(query instanceof IDBKeyRange))return orig.apply(this,args);
        if(!seen.has(tx)){seen.add(tx);stat.transactions++;}
        stat.start??=performance.now();
        stat.requests++;
        stat.methods[method]=(stat.methods[method]||0)+1;
        const request=orig.apply(this,args);
        request.addEventListener('success',()=>{
          const rows=request.result;
          // A second writer queued during the SQL range must never interleave
          // with /data/. Neither synthetic file exists in the old snapshot.
          if(mode==='coherent'&&!stat.queued&&query.lower==='sqlite:'){
            stat.queued=true;
            const change=tx.db.transaction('files','readwrite');
            const store=change.objectStore('files');
            store.add(new Uint8Array([11]),'sqlite:test-arrival');
            store.add(new Uint8Array([12]),'/data/test-arrival');
            change.oncomplete=()=>{stat.changed=true;};
          }
          const count=method==='openCursor'?Number(!!rows):rows.length;
          stat.callbacks++;
          stat.maxBatch=Math.max(stat.maxBatch,count);
          if(method!=='getAllKeys')stat.records+=count;
          if(!stat.aborted&&((stat.records>310&&mode.startsWith('abort'))||
              (mode==='late-abort'&&query.lower==='sqlite:\uffff'&&query.lowerOpen&&method!=='getAllKeys'))){
            stat.aborted=true;
            tx.abort();
          }
          // An inconsistent pair must not enable future writes.
          if(mode==='mismatch'&&stat.records>310&&method==='getAllKeys'&&rows.length&&!stat.mismatch){
            stat.mismatch=true;
            rows.pop();
          }
          stat.end=performance.now();
        });
        return request;
      };
    }
    let local;
    Object.defineProperty(window,'__yuwenLocal',{configurable:true,get(){return local;},set(v){
      stat.ready=performance.now();
      local=v;
    }});
  });
  async function open(mode){
    if(mode)await page.evaluate(mode=>sessionStorage.setItem('fixtureMode',mode),mode);
    served.length=0;
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded',timeout:60000});
    await page.waitForFunction(()=>window.__yuwenLocal&&window.YWVecMemApp?.db&&window.WarmthOS,null,{timeout:45000});
    if(reference)assert.ok(served.length && served.every(value=>value===baseline),'expected selected startup bundle');
  }
  await open();
  report.fixture=await page.evaluate(async()=>{
    if(!__yuwenLocal.ok)throw Error('new save unavailable');
    const db=YWVecMemApp.db,t=Date.now();
    db.run("INSERT INTO characters(id,name,avatar,kind,pinned,data,created_at,updated_at) VALUES(?,?,?,'custom',0,?,?,?)",
           'file_probe','存檔角色','','{"persona":"保留設定"}',t,t);
    db.setSetting('file_probe',{value:'保留資料'});
    await __yuwenLocal.flush();
    const {keys,size,bytes}=fixture;
    await new Promise((resolve,reject)=>{
      const req=indexedDB.open('yuwen-html',1);
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const db=req.result,tx=db.transaction('files','readwrite'),s=tx.objectStore('files');
        tx.oncomplete=()=>{db.close();resolve();};
        tx.onabort=()=>{db.close();reject(tx.error);};
        keys.forEach((k,i)=>{
          const a=bytes(i);
          s.add(i%2?a:a.buffer,k);
        });
      };
    });
    return {count:keys.length,bytes:keys.reduce((s,k,i)=>s+size(i),0),native:typeof IDBObjectStore.prototype.getAllRecords==='function'};
  });
  async function read(mode){
    await open(mode);
    const result=await page.evaluate(async()=>{
      if(!__yuwenLocal.ok)throw Error('save is read-only');
      const {db}=YWVecMemApp;
      const who=db.get('SELECT name,data FROM characters WHERE id=?','file_probe');
      if(who?.name!=='存檔角色'||JSON.parse(who.data).persona!=='保留設定'||db.getSetting('file_probe')?.value!=='保留資料')throw Error('lost SQL data');
      const {keys,bytes}=fixture,files=__yuwenLocal.files;
      const expected=new Set(keys);
      const order=Array.from(files.keys()).filter(k=>expected.has(k));
      const rank=k=>k>='sqlite:'&&k<='sqlite:\uffff'?0:k>='/data/'&&k<='/data/\uffff'?1:2;
      const ordered=keys.slice().sort((a,b)=>rank(a)-rank(b)||(a<b?-1:a>b?1:0));
      if(order.some((k,i)=>k!==ordered[i])||order.length!==keys.length)throw Error('wrong range ordering or lost key');
      keys.forEach((k,i)=>{
        const got=files.get(k),want=bytes(i);
        if(!(got instanceof Uint8Array)||got.length!==want.length)throw Error('invalid value '+k);
        for(let j=0;j<want.length;j++)if(got[j]!==want[j])throw Error('different bytes '+k);
      });
      const {start,end,ready,...stat}=readStats;
      await __yuwenLocal.flush();
      return {...stat,readMs:+(end-start).toFixed(1),localReadyMs:+ready.toFixed(1)};
    });
    assert.ok(result.records>=report.fixture.count);
    assert.ok(result.readMs>0);
    if(!baseline)assert.equal(result.transactions,1,'all file ranges belong to one snapshot');
    if((baseline && result.methods.openCursor)||mode==='cursor')assert.ok(result.methods.openCursor);
    else {
      assert.ok(result.maxBatch>1&&result.maxBatch<=64);
      assert.ok(result.callbacks<250);
      if(mode==='pair'||!report.fixture.native){
        assert.ok(result.methods.getAllKeys);
        assert.equal(result.methods.getAllKeys,result.methods.getAll);
      }
      else assert.ok(result.methods.getAllRecords);
    }
    console.log(mode,result.readMs,result.localReadyMs,result.records,result.callbacks,result.transactions);
    report.reads.push({baseline,...result});
  }
  if(reference){
    for(let i=0;i<runs;i++){
      for(const old of (i%2?[false,true]:[true,false])){
        baseline=old;
        await read('native');
      }
    }
    baseline=false;
  }else{
    for(let i=0;i<runs;i++)await read('native');
  }
  if(!baseline&&faults){
    await read('pair');
    await read('cursor');
    for(const mode of ['abort','abort-pair','abort-cursor','late-abort','mismatch','confirm']){
      await open(mode);
      const failure=await page.evaluate(async()=>{
        if(__yuwenLocal.ok)throw Error('partial reads allowed writes');
        await __yuwenLocal.put('sqlite:test-01',new Uint8Array([9]));
        await __yuwenLocal.flush();
        const {mode,aborted,mismatch=false,writes}=readStats;
        return {mode,aborted,mismatch,writes};
      });
      assert.ok(failure.aborted||failure.mismatch);
      assert.equal(failure.writes,0);
      report.faults.push(failure);
      await read('native');
    }
    await read('coherent');
    await page.waitForFunction(()=>readStats.changed);
    const arrivals=()=>page.evaluate(()=>['sqlite:test-arrival','/data/test-arrival']
      .map(key=>__yuwenLocal.files.get(key)?.[0]??null));
    assert.deepEqual(await arrivals(),[null,null],'new data was mixed with the old SQL snapshot');
    await read('native');
    assert.deepEqual(await arrivals(),[11,12],'the following open sees both new files');
  }
  assert.deepEqual(errors,[]);
  if(process.env.FILES_OUT)writeFileSync(process.env.FILES_OUT,JSON.stringify(report,null,2)+'\n');
}finally{await browser.close();srv.close();}
