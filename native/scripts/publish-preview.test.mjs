// No token, repository or network needed. Exercise GitHub response loss
// independently at draft creation, binary upload and publication.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp, writeFile, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {publishPreview} from './publish-preview.mjs';

const artifact=Buffer.from('local archive only');
const digest='sha256:'+createHash('sha256').update(artifact).digest('hex');
function response(status,data){
  return {status,ok:status>=200 && status<300,json:async()=>structuredClone(data)};
}
async function fixture(t,platform='android'){
  const folder=await mkdtemp(join(tmpdir(),'warmth-preview-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const ios=platform==='ios',file=ios?'warmth-ios-unsigned.ipa':'warmth-android.apk';
  const args={platform,path:join(folder,file),repo:'test/app',ref:'refs/heads/main',
    sha:'a'.repeat(40),run:'123',token:'local-fixture',notes:'說明\n第二行'};
  await writeFile(args.path,artifact);
  const tag=platform+'-b123',title=ios?'iPhone':'Android';
  const draft={tag_name:tag,id:45,target_commitish:args.sha,author:{login:'github-actions[bot]'},
    name:`餘溫 ${title}（第 123 版）`,body:args.notes,draft:true,prerelease:true,assets:[]};
  const asset={name:file,size:artifact.length,digest,state:'uploaded'};
  const x={args,draft,tag,asset,writes:[],reads:0,rows:[],delays:[],faults:{},requests:[],bad:[]};
  const use=async(method,path,init)=>{
    const key=method+' '+path;
    if(key==='GET /git/ref/tags/'+tag)return x.target ? response(200,{object:{type:'commit',sha:x.target}}) : response(404);
    if(key==='GET /releases?per_page=100&page=1'){
      if(x.busy){x.busy--;return response(503);}
      return response(200,x.pages||x.rows);
    }
    if(key==='GET /releases?per_page=100&page=2'&&x.pages)return response(200,x.rows);
    if(key==='GET /releases/45'){
      x.reads++;
      if(x.beforeRead)x.beforeRead(x);
      return response(200,x.rows[0]);
    }
    if(key==='POST /releases'){
      x.writes.push('draft');
      assert.equal(x.rows.length,0);
      const payload=JSON.parse(init.body);
      assert.deepEqual(payload,{tag_name:tag,target_commitish:args.sha,prerelease:true,draft:true,name:draft.name,body:args.notes});
      if(!x.reject)x.rows=[structuredClone(draft)];
      return response(x.reject||x.faults.draft||201,x.rows[0]);
    }
    if(key==='POST /releases/45/assets?name='+file){
      x.writes.push('asset');
      assert.equal(x.rows.length,1);
      assert.ok(x.rows[0].draft);
      assert.deepEqual(x.rows[0].assets,[]);
      const chunks=[];
      for await (const chunk of init.body)chunks.push(chunk);
      assert.deepEqual(Buffer.concat(chunks),artifact);
      assert.equal(init.headers['Content-Length'],String(artifact.length));
      if(!x.skipUpload)x.rows[0].assets=[structuredClone(asset)];
      if(x.faults.disconnect)throw TypeError('fixture dropped connection');
      return response(x.faults.asset||201,asset);
    }
    if(key==='PATCH /releases/45'){
      x.writes.push('publish');
      assert.deepEqual(JSON.parse(init.body),{draft:false,prerelease:true,make_latest:'false'});
      assert.ok(x.rows[0].draft);
      assert.deepEqual(x.rows[0].assets,[asset]);
      x.rows[0].draft=false;
      if(!x.skipTag)x.target=args.sha;
      return response(x.faults.publish||200,x.rows[0]);
    }
    assert.fail('unexpected route '+key);
  };
  x.request=async(url,init)=>{
    x.requests.push(url);
    try{
      const target=new URL(url);
      assert.equal(target.origin,init.duplex?'https://uploads.github.com':'https://api.github.com');
      assert.ok(target.pathname.startsWith('/repos/test/app/'));
      assert.equal(init.redirect,'error');
      assert.equal(init.headers.Authorization,'Bearer local-fixture');
      return await use(init.method,target.pathname.slice(15)+target.search,init);
    }catch(e){if(e.code==='ERR_ASSERTION')x.bad.push(e);throw e;}
  };
  x.run=()=>publishPreview(args,{request:x.request,wait:async t=>x.delays.push(t)});
  t.after(()=>assert.deepEqual(x.bad,[]));
  return x;
}

for (const platform of ['android','ios']) {
  test(platform+' creates, uploads, publishes and reruns without new writes',async t=>{
    const x=await fixture(t,platform);
    const result=await x.run();
    assert.deepEqual(result,{tag:x.tag,id:x.draft.id,bytes:artifact.length,digest});
    assert.deepEqual(x.writes,['draft','asset','publish']);
    assert.equal(x.rows[0].draft,false);
    assert.equal(x.rows[0].prerelease,true);
    x.target=x.args.sha;
    assert.deepEqual(await x.run(),result);
    assert.deepEqual(x.writes,['draft','asset','publish']);
    assert.deepEqual(x.delays,[]);
  });

  test(platform+' confirms persisted draft, upload and publication after HTTP errors',async t=>{
    const x=await fixture(t,platform);
    x.faults={draft:500,asset:502,publish:503};
    assert.equal((await x.run()).digest,digest);
    assert.deepEqual(x.writes,['draft','asset','publish']);
    assert.equal(x.rows[0].draft,false);
  });

  test(platform+' resumes the matching empty draft even if the upload response is lost',async t=>{
    const x=await fixture(t,platform);
    x.pages=Array.from({length:100},(_,i)=>({tag_name:'other-'+i}));
    x.rows=[x.draft];
    x.faults.disconnect=true;
    x.busy=2;
    assert.equal((await x.run()).tag,x.tag);
    assert.deepEqual(x.writes,['asset','publish']);
    assert.deepEqual(x.delays,[1000,2000]);
  });

  test(platform+' recognizes an already uploaded draft',async t=>{
    const x=await fixture(t,platform);
    x.rows=[{...x.draft,assets:[x.asset]}];
    x.target=x.args.sha;
    assert.equal((await x.run()).digest,digest);
    assert.deepEqual(x.writes,['publish']);
  });
}

for (const status of [403,429,500,422]){
  test('create failure '+status+' never reissues the POST',async t=>{
    const x=await fixture(t);
    x.reject=status;
    await assert.rejects(x.run(),new RegExp('HTTP '+status));
    assert.deepEqual(x.writes,['draft']);
    assert.deepEqual(x.rows,[]);
    assert.deepEqual(x.delays,status===403||status===429?[]:[1000,2000,4000]);
  });
}

test('failed upload preserves the draft, then a rerun resumes from upload',async t=>{
  const x=await fixture(t);
  x.faults.asset=500;
  x.skipUpload=true;
  await assert.rejects(x.run(),/HTTP 500/);
  assert.deepEqual(x.writes,['draft','asset']);
  assert.equal(x.rows[0].draft,true);
  x.skipUpload=false;
  assert.equal((await x.run()).digest,digest);
  assert.deepEqual(x.writes,['draft','asset','asset','publish']);
});

test('upload visibility delay does not repeat the upload',async t=>{
  const x=await fixture(t);
  x.faults.asset=422;
  x.beforeRead=({reads,rows,asset})=>{
    if(reads===1)rows[0].assets=[];
    if(reads===2)rows[0].assets=[asset];
  };
  await x.run();
  assert.deepEqual(x.delays,[1000]);
  assert.deepEqual(x.writes,['draft','asset','publish']);
});

for (const [name,change] of Object.entries({
  'two drafts':x=>x.rows.push({...x.draft,id:46}),
  'different commit':x=>x.draft.target_commitish='b'.repeat(40),
  'different tag target':x=>x.target='c'.repeat(40),
  'other publisher':x=>x.draft.author.login='another',
  'different name':x=>x.draft.name='another build',
  'different notes':x=>x.draft.body+='!',
  'stable release':x=>x.draft.prerelease=false,
  'ambiguous draft status':x=>x.draft.draft=null,
  'invalid id':x=>x.draft.id='unknown',
  'empty public release':x=>x.draft.draft=false,
  'unrelated asset':x=>x.draft.assets=[{...x.asset,name:'other.apk'}],
  'multiple assets':x=>x.draft.assets=[x.asset,x.asset],
  'incomplete upload':x=>x.draft.assets=[{...x.asset,state:'starter'}],
  'different digest':x=>x.draft.assets=[{...x.asset,digest:'sha256:'+'1'.repeat(64)}],
  'missing digest':x=>x.draft.assets=[{...x.asset,digest:null}],
  'different size':x=>x.draft.assets=[{...x.asset,size:1}]
})){
  test(name+' cannot be overwritten or published',async t=>{
    const x=await fixture(t);
    x.rows=[x.draft];
    change(x);
    await assert.rejects(x.run());
    assert.deepEqual(x.writes,[]);
  });
}

test('the last read blocks a changed file immediately before publication',async t=>{
  const x=await fixture(t);
  x.rows=[{...x.draft,assets:[{...x.asset}]}];
  x.beforeRead=({rows})=>{rows[0].assets[0].digest='wrong';};
  await assert.rejects(x.run(),/SHA-256/);
  assert.deepEqual(x.writes,[]);
});

test('non-main builds and invalid metadata are refused before any request',async t=>{
  const x=await fixture(t);
  for(const invalid of [{ref:'refs/heads/work'},{platform:'ios'},{run:'0'},{sha:'main'},
    {repo:'test/app/extra'},{token:''},{notes:''},{platform:'constructor'}]){
    await assert.rejects(publishPreview({...x.args,...invalid},{request:x.request}));
  }
  await writeFile(x.args.path,Buffer.alloc(0));
  await assert.rejects(x.run(),/封裝檔/);
  assert.deepEqual(x.requests,[]);
});

test('exhausted read retries keep credentials out of errors',async t=>{
  const x=await fixture(t);
  x.request=async()=>{throw Error(x.args.token);};
  await assert.rejects(x.run(),e=>e.message.includes('HTTP 0')&&!e.message.includes(x.args.token));
  assert.deepEqual(x.delays,[1000,2000]);
  assert.deepEqual(x.writes,[]);
});

test('waits for GitHub to calculate the asset digest',async t=>{
  const x=await fixture(t);
  x.beforeRead=({reads,rows,asset})=>{
    if(reads===1)rows[0].assets[0].digest=null;
    if(reads===2)rows[0].assets[0].digest=asset.digest;
  };
  assert.equal((await x.run()).digest,digest);
  assert.deepEqual(x.delays,[1000]);
  assert.deepEqual(x.writes,['draft','asset','publish']);
});

test('a missing public tag is not reported as a verified release',async t=>{
  const x=await fixture(t);
  x.skipTag=true;
  await assert.rejects(x.run(),/確認已發布標籤/);
  assert.deepEqual(x.writes,['draft','asset','publish']);
  x.target=x.args.sha;
  await x.run();
  assert.deepEqual(x.writes,['draft','asset','publish']);
});

test('streams a real file over loopback, recovers a 500 draft and a dropped upload response',async t=>{
  const x=await fixture(t,'ios');
  const data=Buffer.alloc(2*1024*1024+13,0x4d);
  const sha='sha256:'+createHash('sha256').update(data).digest('hex');
  await writeFile(x.args.path,data);
  let stored=null;
  const errors=[],writes=[];
  const server=createServer(async(req,res)=>{
    try{
      const route=req.method+' '+req.url.slice('/repos/test/app'.length);
      const chunks=[];
      for await(const chunk of req)chunks.push(chunk);
      const body=Buffer.concat(chunks);
      assert.equal(req.headers.authorization,'Bearer local-fixture');
      assert.ok(req.url.startsWith('/repos/test/app/'));
      const json=(status,value)=>{
        res.writeHead(status,{'Content-Type':'application/json'});
        res.end(JSON.stringify(value));
      };
      if(req.method!=='GET')writes.push(route);
      switch(route){
        case 'GET /git/ref/tags/ios-b123':
          return stored?.draft===false?json(200,{object:{type:'commit',sha:x.args.sha}}):json(404,{});
        case 'GET /releases?per_page=100&page=1':
          return json(200,stored?[stored]:[]);
        case 'GET /releases/45':
          return json(200,stored);
        case 'POST /releases':
          assert.equal(stored,null);
          assert.equal(JSON.parse(body).body,x.args.notes);
          stored=structuredClone(x.draft);
          return json(500,{message:'simulated upstream error'});
        case 'POST /releases/45/assets?name=warmth-ios-unsigned.ipa':
          assert.equal(req.headers['content-length'],String(data.length));
          assert.equal(req.headers['content-type'],'application/octet-stream');
          assert.equal(body.length,data.length);
          assert.ok(body.equals(data));
          stored.assets=[{...x.asset,digest:sha,size:body.length}];
          return res.destroy();
        case 'PATCH /releases/45':
          assert.equal(stored.assets[0].digest,sha);
          assert.equal(JSON.parse(body).draft,false);
          stored.draft=false;
          return json(200,stored);
        default:assert.fail(route);
      }
    }catch(e){
      errors.push(e);
      res.destroy();
    }
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections();assert.deepEqual(errors,[]);});
  const base='http://127.0.0.1:'+server.address().port;
  x.request=(url,init)=>{
    const target=new URL(url);
    return fetch(base+target.pathname+target.search,init);
  };
  assert.equal((await x.run()).digest,sha);
  assert.equal(stored.draft,false);
  assert.equal((await x.run()).digest,sha);
  assert.deepEqual(writes,['POST /releases','POST /releases/45/assets?name=warmth-ios-unsigned.ipa','PATCH /releases/45']);
});
