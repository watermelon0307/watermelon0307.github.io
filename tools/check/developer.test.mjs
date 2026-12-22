import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,rm,mkdtemp} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import kit from '../../yw-sdk.js';
import server from '../../yw-extensions.js';
import demo from '../../os/developer/example.mjs';
import '../../yw-files.js';

const folder=fileURLToPath(new URL('../warmth-sdk/',import.meta.url));
const sha256=v=>createHash('sha256').update(v).digest('hex');
const note={title:'葉子',text:'午後的色票 SECRET_87'};
const aid='app537',pin=await kit.digest(demo);
const noteCap='notes.propose',agenda='agenda.propose';
globalThis.YWDevKit=kit;
function fixture(t) {
  const raw=new DatabaseSync(':memory:');
  t.after(()=>raw.close());
  let count=0;
  const db={
    get:(q,...params)=>raw.prepare(q).get(...params),all:(q,...params)=>raw.prepare(q).all(...params),
    run:(q,...params)=>raw.prepare(q).run(...params),
    tx(fn) {
      const name='txn'+(++count);
      raw.exec('SAVEPOINT '+name);
      try{const v=fn();raw.exec('RELEASE '+name);return v;}
      catch(err){raw.exec('ROLLBACK TO '+name+'; RELEASE '+name);throw err;}
    }
  };
  const state={current:true,write:true,time:Date.now(),agenda:[],bad:false};
  const settings=new Map();
  const storage={getItem:k=>settings.get(k)??null,setItem:(k,v)=>settings.set(k,v),removeItem:k=>settings.delete(k)};
  const put=(k,v)=>storage.setItem(k,JSON.stringify(v));
  const host={db,storage,sha256,current:()=>state.current,writable:()=>state.write,now:()=>state.time};
  const files=YWFiles.open(host);
  host.writeNote=(id,record)=>{
    files.write({...record,id:'sdk_'+id,op:'create',kind:'text'});
    if(state.bad)throw Error('full');
  };
  host.addReminder=(id,data)=>state.agenda.push({id,...data});
  const {name,icon,html,description,author,sdk}=demo;
  put('warmth.myapps',{v:1,list:[{id:aid,sdk,pin,name,author,...icon,desc:description}]});
  const body={sdk,html,pin};
  put('warmth.myapp.'+aid,body);
  const svc=server.open(host);
  const enable=(enabled=true)=>svc.enable({aid,pin,enabled,generation:svc.inspect(aid).generation});
  const launch=(permissions=sdk.permissions)=>svc.launch({aid,pin,permissions,generation:svc.inspect(aid).generation});
  const review=(key,data=note,cap=noteCap)=>svc.review({key,cap,data});
  const rowCount=()=>db.get('SELECT count(*) AS n FROM os_documents').n;
  return {db,host,state,put,body,files,svc,enable,launch,review,rowCount};
}

test('CLI produces the same package and fingerprint, refuses to replace a previous build',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'warmth-sdk-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const file=join(dir,'app.json');
  const run=(...args)=>JSON.parse(execFileSync(process.execPath,[join(folder,'validate.mjs'),...args],
    {stdio:['ignore','pipe','pipe'],encoding:'utf8'}));
  const pack=()=>run('pack',join(folder,'demo/app.json'),join(folder,'demo/index.html'),file);
  assert.equal(pack().sha256,pin);
  assert.deepEqual(kit.parse(await readFile(file,'utf8')),demo);
  assert.deepEqual(kit.parse(await readFile(join(folder,'ink.warmth-app.json'),'utf8')),demo);
  assert.equal(run(file).sha256,pin);
  assert.equal(pin,sha256(kit.serialize(demo)));
  assert.equal(pin,await kit.digest({...demo,html:demo.html.replaceAll('\n','\r\n')}));
  assert.throws(pack,/EEXIST/);
  assert.throws(()=>run(file,'--after',file),/obsolete/);
});
test('strict version, API, UTF-8, metadata and capability validation',()=>{
  for(const m of [{api:0},{api:2},{id:'x'},{id:'../App'},{version:'01.2.3'},{version:'1e2.0.0'},
    {permissions:[agenda,agenda]},{permissions:['files.read']},{permissions:['mcp.call']},{keys:true}])
    assert.throws(()=>kit.normalize({...demo,sdk:{...demo.sdk,...m}}));
  for(const m of [{html:'葉'.repeat(50001)},{html:' '},{html:'x\ud800'},{schemaVersion:2},{url:'x'},
    {name:'x\u202e'},{name:'x\0'},{icon:{color:'red'}}])assert.throws(()=>kit.normalize({...demo,...m}));
  assert.equal(kit.compare('1.10.0','1.9.99'),1);
  assert.equal(kit.compare('0.0.1','0.1.1'),-1);
  assert.equal(kit.compare('2.0.0','2.0.0'),0);
  assert.throws(()=>kit.parse(' '.repeat(400001)),/package_limit/);
  assert.throws(()=>kit.parse('{'),/invalid_json/);
});
test('freshly synced package stays off, wrong digest and old device generation are rejected',t=>{
  const {svc,enable,launch}=fixture(t);
  assert(!svc.inspect(aid).enabled);
  assert.throws(launch,/disabled/);
  assert.throws(()=>svc.enable({aid,pin:'0'.repeat(64),generation:'',enabled:true}),/changed/);
  const a=enable();
  assert(a.enabled);
  assert.throws(()=>launch(['memory.read']),/invalid_permission/);
  enable(false);
  assert.throws(()=>svc.launch({aid,pin,generation:a.generation,permissions:[]}),/changed/);
  assert(!svc.inspect(aid).enabled);
});
test('empty grants and arbitrary dispatch have no target access',t=>{
  const {svc,enable,launch,review,rowCount}=fixture(t);
  enable();
  let {key}=launch([]);
  assert.throws(()=>review(key),/permission_denied/);
  key=launch([noteCap]).key;
  assert.throws(()=>review(key,note,'agent.execute'),/permission_denied/);
  for(const data of [{...note,op:'update'},{...note,id:'supplied'},{...note,title:'..'},{...note,text:'x\u202e'},
    {...note,text:'A'.repeat(8001)},{...note,text:''},null,[]])
    assert.throws(()=>review(key,data),/invalid_request/);
  assert.throws(()=>svc.review({key,data:note,cap:noteCap,user:'wrong'}),/invalid_request/);
  assert.equal(rowCount(),0);
});
test('immutable review and exact-once file creation, original name wins',t=>{
  const {svc,enable,launch,review,rowCount,db}=fixture(t);
  enable();const {key}=launch(),req={...note};
  const p=review(key,req);
  req.text='changed';p.data.title='changed';
  const cmd={key,ticket:p.ticket,allow:true};
  assert.throws(()=>review(key),/busy/);
  assert.throws(()=>svc.decide({...cmd,title:'other'}),/invalid_request/);
  assert.throws(()=>svc.decide({...cmd,ticket:kit.random()}),/expired/);
  assert.deepEqual(svc.decide(cmd),{saved:true});
  assert.deepEqual(svc.decide(cmd),{saved:true,duplicate:true});
  assert.throws(()=>svc.decide({...cmd,allow:false}),/expired/);
  const dupe=review(key,{...note,text:'next'});
  assert.throws(()=>svc.decide({...cmd,ticket:dupe.ticket}),/name_conflict/);
  assert.equal(rowCount(),1);
  assert.deepEqual({...db.get('SELECT title,body FROM os_documents')},{title:note.title,body:note.text});
  assert(!JSON.stringify(svc.log()).includes('SECRET_87'));
  assert.equal(svc.log().rows[0].outcome,'failed');
});
test('a failed transaction leaves no new document or reusable ticket',t=>{
  const {svc,enable,launch,review,rowCount,state}=fixture(t);
  enable();const {key}=launch(),{ticket}=review(key);
  state.bad=true;
  assert.throws(()=>svc.decide({key,ticket,allow:true}),/full/);
  state.bad=false;assert.equal(rowCount(),0);
  assert.throws(()=>svc.decide({key,ticket,allow:true}),/expired/);
});
test('close, revoke, upgrade, replacement, timeout, source change and owner switch cancel approvals',t=>{
  for(const mode of ['close','disable','replace','expire','timeout','body','profile','readonly','hash','restart']){
    const {svc,enable,launch,review,rowCount,body,put,state,host}=fixture(t);
    enable();const {key}=launch(),{ticket}=review(key);
    if(mode==='close')svc.close({key});
    if(mode==='disable'){enable(false);enable();}
    if(mode==='replace')launch();
    if(mode==='expire')state.time+=60000;
    if(mode==='timeout')state.time+=30*60000;
    if(mode==='body')put('warmth.myapp.'+aid,{...body,html:'Changed'});
    if(mode==='hash')put('warmth.myapp.'+aid,{...body,pin:'0'.repeat(64)});
    if(mode==='profile')state.current=false;
    if(mode==='readonly')state.write=false;
    const test=mode==='restart'?server.open(host):svc;
    assert.throws(()=>test.decide({key,ticket,allow:true}),/session_closed|expired|profile_changed/,mode);
    assert.equal(rowCount(),0);
  }
});
test('future reminder only, declined review cannot be recycled',t=>{
  const {svc,enable,launch,review,state}=fixture(t);
  enable();const {key}=launch();
  const tomorrow=state.time+86400000;
  for(const due of [tomorrow+.1,'123',state.time-1,state.time+367*86400000])
    assert.throws(()=>review(key,{title:'看畫展',due},agenda),/invalid_request/);
  const due={title:'看畫展',due:tomorrow};
  const no=review(key,due,agenda);
  assert.equal(svc.decide({key,ticket:no.ticket,allow:false}).saved,false);
  assert.throws(()=>svc.decide({key,ticket:no.ticket,allow:true}),/expired/);
  assert.equal(state.agenda.length,0);
  const ok=review(key,due,agenda);
  svc.decide({key,ticket:ok.ticket,allow:true});
  svc.decide({key,ticket:ok.ticket,allow:true});
  assert.equal(state.agenda.length,1);
});
test('budget applies across launches, bounded private history pages, no input in logs',t=>{
  const {svc,enable,launch,review,state,db,host}=fixture(t);
  enable();
  for(let i=0;i<12;i++){
    const {key}=launch(),{ticket}=review(key);
    svc.decide({key,ticket,allow:false});
  }
  const {key}=launch();
  assert.throws(()=>review(key),/rate_limit/);
  const other=server.open(host),nextKey=other.launch({aid,pin,generation:svc.inspect(aid).generation,permissions:[noteCap]}).key;
  assert.throws(()=>other.review({key:nextKey,cap:noteCap,data:note}),/rate_limit/);
  state.time+=600001;review(key);
  svc.close({key});
  for(let i=0;i<201;i++)svc.close({key:launch().key});
  assert.equal(db.get('SELECT count(*) AS n FROM os_extension_activity').n,400);
  const first=svc.log(),second=svc.log(first.next);
  assert.equal(first.rows.length,25);assert.equal(second.rows.length,25);
  assert(first.rows.at(-1).seq>second.rows[0].seq);
  assert(!JSON.stringify(first).includes(key));
});

test('synced publisher changes never inherit device consent, even at the same package digest',async t=>{
  const {default:S}=await import('../../yw-release.js');
  const {svc,host,put,body,enable,launch,review}=fixture(t);
  const issuer=await S.issuer('test account');
  const a=await S.sign(demo,issuer,'original',await S.newKey());
  const b=await S.sign(demo,issuer,'original',await S.newKey());
  const list=JSON.parse(host.storage.getItem('warmth.myapps'));
  enable(true);
  const first=launch();
  list.list[0].seal=a.seal;
  put('warmth.myapps',list);
  assert.throws(()=>svc.inspect(aid),/changed/);
  put('warmth.myapp.'+aid,{...body,seal:a.seal});
  const before=svc.inspect(aid);
  assert.equal(before.enabled,false);
  assert.throws(()=>review(first.key),/session_closed/);
  assert.throws(()=>enable(true),/changed/);
  svc.enable({aid,pin,generation:before.generation,source:before.source,enabled:true});
  const second=launch();
  list.list[0].seal=b.seal;
  put('warmth.myapps',list);
  put('warmth.myapp.'+aid,{...body,seal:b.seal});
  assert.equal(svc.inspect(aid).enabled,false);
  assert.throws(()=>review(second.key),/session_closed/);
  assert.throws(()=>launch(),/disabled/);
  delete list.list[0].seal;put('warmth.myapps',list);put('warmth.myapp.'+aid,body);
  assert.equal(svc.inspect(aid).enabled,false);
});
