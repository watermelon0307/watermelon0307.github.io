import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source=readFileSync(new URL('../../yw-idn.js',import.meta.url),'utf8');
const main='33333333-3333-4333-8333-333333333333';
const side='44444444-4444-4444-8444-444444444444';
const userA='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const userB='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const identity=acct=>({acct,origin:main,active:main,list:[{identity_id:main,status:'active'},
  {identity_id:side,nickname:'小號',status:'active'}]});
function makeStorage(){
  const entries=new Map(), session=new Map(), dbs=new Set(),calls=[];
  function auth(user,writeMirror=true,nested=false){
    if(!user){
      entries.delete('yowen_supabase_auth_v1');
      if(writeMirror)entries.delete('yowen_session');
      return;
    }
    const session={user:{id:user},access_token:'test-token'};
    entries.set('yowen_supabase_auth_v1',JSON.stringify(nested?{currentSession:session}:session));
    if(writeMirror)entries.set('yowen_session',JSON.stringify({id:user,nick:'測試'}));
  }
  function open(failMarker=false){
    class Storage {
      constructor(m){this.entries=m;}
      get length(){return this.entries.size;}
      getItem(k){return this.entries.get(String(k))??null;}
      setItem(k,v){if(failMarker)throw Error('QuotaExceededError');this.entries.set(String(k),String(v));}
      removeItem(k){this.entries.delete(String(k));}
      clear(){this.entries.clear();}
      key(i){return [...this.entries.keys()][i]??null;}
    }
    class IDBFactory {
      open(n){dbs.add(n);return n;}
      deleteDatabase(n){dbs.delete(n);}
      async databases(){return Array.from(dbs,name=>({name,version:1}));}
    }
    const listeners=new Map(),w={Storage,IDBFactory,indexedDB:new IDBFactory(),localStorage:new Storage(entries),
      sessionStorage:new Storage(session),StorageEvent:class { constructor(type,init){Object.assign(this,init,{type});} },
      addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,new Set());listeners.get(type).add(fn);},
      removeEventListener(type,fn){listeners.get(type)?.delete(fn);},
      emit(k){for(const f of listeners.get('storage')||[])f({type:'storage',key:k,storageArea:w.localStorage});},
      document:{},YOWEN_AUTH_CONFIG:{supabaseUrl:'https://server.invalid'}, fetch(...args){calls.push(args);throw Error('unexpected');}
    };
    w.window=w.top=w;
    const page=vm.runInNewContext(source+'\n;window',w);
    return page;
  }
  return {open,entries,session,auth,dbs,calls};
}
const keys=s=>Array.from({length:s.length},(_,i)=>s.key(i)).sort();
const dbNames=async w=>(await w.indexedDB.databases()).map(x=>x.name).sort();
const store=makeStorage();
const {entries,auth,open}=store;
auth(userA);
entries.set('warmth.notes','甲的便箋');
entries.set('warmth.coins','542');
entries.set('warmth.local.chatsync','舊版等待確認');
entries.set('yw.idn', JSON.stringify(identity(userA)));
entries.set('warmth.lang','zh-Hant');
entries.set('idn:'+side+':warmth.notes','小號的便箋');
store.dbs.add('anima');
store.dbs.add('anima~'+side);
const a=open(),l=a.localStorage;
a.sessionStorage.setItem('warmth.memory.char','只有甲');
a.sessionStorage.setItem('warmth.intro.session','1');
assert.equal(l.getItem('warmth.notes'),'甲的便箋');
assert.deepEqual(await dbNames(a),['anima']);
assert.equal(a.indexedDB.open('anima'),'anima');
assert.equal(l.getItem('warmth.coins'),'542');
const before=keys(l);
assert.equal(before.filter(k=>k.includes('warmth.notes')).length,1);
auth(userB,false,true); // Supabase switches before the UI session mirror catches up.
const b=open(),m=b.localStorage;
if(process.env.ACCOUNT_BASELINE){
  console.log(JSON.stringify({otherNotes:m.getItem('warmth.notes')!==null,
    otherBalance:m.getItem('warmth.coins')!==null,otherDb:b.indexedDB.open('anima')==='anima',
    otherSession:b.sessionStorage.getItem('warmth.memory.char')!==null,otherQueue:m.getItem('warmth.local.chatsync')!==null}));
  process.exit(0);
}
assert.equal(m.getItem('warmth.notes'),null);
assert.equal(m.getItem('warmth.local.chatsync'),null);
assert.equal(m.getItem('warmth.coins'),null);
assert.equal(m.getItem('yowen_session'),null);
assert.equal(m.getItem('yw.idn'),null);
assert.equal(b.YWIdn.state(),null);
assert.equal(m.getItem('warmth.lang'),'zh-Hant');
assert.equal(b.sessionStorage.getItem('warmth.memory.char'),null);
assert.equal(b.sessionStorage.getItem('warmth.intro.session'),'1');
assert.equal(a.YWIdn.isCurrent(),false);
assert.equal(Object.keys(a.YWIdn.exportLocal(main)).length,0);
assert.equal(Object.keys(b.YWIdn.exportLocal(side)).length,0);
assert.equal(await b.YWIdn.purgeLocal(side),0);
assert.equal(b.YWIdn.isCurrent(),true);
assert.equal(a.YWIdn.online(),false);
await assert.rejects(a.YWIdn.rpc('list'),e=>e.code==='IDN_AUTH');
assert.equal(store.calls.length,0);
auth(userB);
m.setItem('warmth.notes','乙的便箋');
m.setItem('warmth.coins','7');
m.setItem('warmth.mem.eyes.role','乙的角色');
m.setItem('yw.idn.draft','乙的草稿');
b.sessionStorage.setItem('warmth.memory.char','只有乙');
const raw=[...entries.keys()].find(k=>entries.get(k)==='乙的便箋');
assert.ok(raw && !keys(m).includes(raw) && keys(m).includes('warmth.notes'));
assert.equal(l.getItem(raw),null);
assert.deepEqual(await dbNames(b),[]);
assert.notEqual(b.indexedDB.open('anima'),'anima');
assert.deepEqual(await dbNames(b),['anima']);
const recvA=[],recvB=[];
const handle=e=>recvB.push(e.key);
a.addEventListener('storage',e=>recvA.push(e.key));
b.addEventListener('storage',handle);
for(const k of [raw,'warmth.notes','warmth.lang']){a.emit(k);b.emit(k);}
assert.deepEqual(recvA,['warmth.notes','warmth.lang']);
assert.deepEqual(recvB,['warmth.notes','warmth.lang']);
b.removeEventListener('storage',handle);
b.emit(raw);
assert.equal(recvB.length,2);
const b2=open();
assert.equal(b2.localStorage.getItem('warmth.notes'),'乙的便箋');
assert.equal(b2.sessionStorage.getItem('warmth.memory.char'),'只有乙');
m.clear();
assert.equal(m.getItem('warmth.notes'),null);
assert.equal(m.getItem('warmth.coins'),'7');
b.indexedDB.deleteDatabase('anima');
assert.deepEqual(await dbNames(b),[]);
auth(null);
const guest=open();
assert.equal(guest.localStorage.getItem('warmth.notes'),null);
assert.equal(guest.localStorage.getItem('warmth.coins'),null);
assert.deepEqual(await dbNames(guest),[]);
auth(userA);
const old=open();
assert.deepEqual(keys(old.localStorage),before);
assert.equal(old.localStorage.getItem('warmth.notes'),'甲的便箋');
assert.equal(old.localStorage.getItem('warmth.coins'),'542');
assert.equal(old.localStorage.getItem('yw.idn.draft'),null);
assert.deepEqual(await dbNames(old),['anima']);
assert.equal(old.sessionStorage.getItem('warmth.memory.char'),'只有甲');
const state=identity(userA);state.active=side;
entries.set('yw.idn',JSON.stringify(state));
const alt=open();
assert.equal(alt.YWIdn.scope,side);
assert.equal(alt.localStorage.getItem('warmth.notes'),'小號的便箋');
assert.equal(alt.localStorage.getItem('warmth.coins'),'542');
assert.equal(alt.sessionStorage.getItem('warmth.memory.char'),null);
assert.equal(JSON.parse(alt.localStorage.getItem('yowen_session')).nick,'小號');
assert.equal(alt.YWIdn.exportLocal(main)['warmth.notes'],'甲的便箋');
assert.equal(alt.YWIdn.exportLocal(side)['warmth.notes'],'小號的便箋');
assert.deepEqual(await dbNames(alt),['anima']);
assert.equal(alt.indexedDB.open('anima'),'anima~'+side);
// Run the actual identity download handler with a synthetic filename and blob.
// Never print an exported identity (even the sample one) on a failed check.
{
  const identityJs=readFileSync(new URL('../../os/identity.js',import.meta.url),'utf8');
  const fn=identityJs.match(/^  function exportId\(d\) \{[\s\S]*?^  \}/m)?.[0];
  assert.ok(fn);
  const files=[], statuses=[];
  const save=vm.runInNewContext(fn+'\n;exportId',{
    I:alt.YWIdn,Blob,URL:{createObjectURL:b=>{files.push(b);return 'blob:sample';}},
    document:{createElement:()=>({click(){},remove(){}}),body:{appendChild(){}}},
    pad:n=>n,setTimeout(){},toast:(_,status)=>statuses.push(status)
  });
  const marker='fixture-private-value',target=alt.localStorage;
  const keys=['warmth.ocr','warmth.connect.servers','warmth.connect.perms','warmth.mcp.flows',
    'warmth.ncm.cloud','warmth.ncm.auth','warmth.sing.server','warmth.gallery.pin','warmth.archive.lock.v1',
    'warmth.local.mcp-account.another.warmth.connect.servers','warmth.local.remote-grants.here',
    'warmth.cycle.share','warmth.cycle.v1bak','warmth.cloud.sync','warmth.session',
    'yw.device.id','yw.device.v1','yw.push.v1','yw.percept.v1','yw.screen.v1','yw.screen.pending',
    'yw.android.notifApps','yw.inbox.h','yw_phone_v1','yw.phonetools.v1','yw_mcp_agent_v1'];
  for(const k of keys)target.setItem(k,marker);
  const rec={identity_id:side,handle:'fixture',nickname:'保留暱稱',
    pin_hash:marker,unlock_token:marker,req_id:marker,secret:marker,access_token:marker};
  const day='2026-02-03',img='warmth.cycle.img.'+day;
  const diary={v:2,days:{[day]:{text:'已寫的日誌',img:true}},periods:[],privacy:{pin:marker},ai:{chars:{[marker]:true}}};
  target.setItem('warmth.cycle',JSON.stringify(diary));
  target.setItem(img,'data:image/png;base64,QQ==');
  target.setItem(img+'.000000000000000000000000',marker);
  target.setItem('warmth.tokens','配色偏好');
  const origin={...rec,identity_id:main};
  entries.set('warmth.ocr',marker);
  for(const id of [main,side]){
    const copy=alt.YWIdn.exportLocal(id);
    assert.deepEqual(keys.filter(k=>Object.hasOwn(copy,k)),[]);
    assert.ok(!JSON.stringify(copy).includes(marker));
  }
  save(origin);
  save(rec);
  assert.deepEqual(statuses,['ok','ok']);
  for(const item of files)assert.ok(!(await item.text()).includes(marker));
  const original=JSON.parse(await files[0].text()),result=JSON.parse(await files[1].text());
  assert.equal(result.format,'warmth-identity');
  assert.equal(result.identity.nickname,rec.nickname);
  assert.equal(original.local['warmth.notes'],'甲的便箋');
  assert.equal(result.local['warmth.notes'],'小號的便箋');
  assert.equal(result.local['warmth.tokens'],'配色偏好');
  assert.equal(result.local['warmth.cycle'],undefined);
  assert.equal(result.local[img],undefined);
  for(const k of keys)assert.ok(target.getItem(k)===marker,'export changed a source record');
  assert.ok(target.getItem('warmth.cycle')===JSON.stringify(diary));
  diary.privacy.pin='';
  target.setItem('warmth.cycle',JSON.stringify(diary));
  save(rec);
  const raw=await files[2].text();
  assert.ok(!raw.includes(marker));
  const local=JSON.parse(raw).local;
  assert.equal(JSON.parse(local['warmth.cycle']).days[day].text,'已寫的日誌');
  assert.equal(local[img],target.getItem(img));
  for(const input of ['{','false','{"v":1,"pin":"locked"}','{"v":3,"privacy":{}}']){
    target.setItem('warmth.cycle',input);
    assert.ok(!Object.keys(alt.YWIdn.exportLocal(side)).some(k=>k.startsWith('warmth.cycle')));
  }
  const originalExport=alt.YWIdn.exportLocal;
  alt.YWIdn.exportLocal=()=>{throw Error('storage unavailable');};
  try{save(rec);}finally{alt.YWIdn.exportLocal=originalExport;}
  assert.equal(files.length,3);
  assert.equal(statuses.at(-1),'bad');
  console.log('✓ 主副身分 JSON 分離，金鑰、授權和已上鎖的月汐資料未匯出，讀取失敗不會下載空白存檔');
}
// A local-only profile predating the first login cannot be reassigned to
// that account. Subsequent guest and authenticated data both survive reloads.
const visitor=makeStorage();
const anon=visitor.open();
anon.localStorage.setItem('warmth.notes','匿名便箋');
anon.sessionStorage.setItem('warmth.memory.char','匿名角色');
anon.indexedDB.open('anima');
visitor.auth(userA);
anon.localStorage.setItem('yw.idn',JSON.stringify(identity(userB)));
const signed=visitor.open();
assert.equal(signed.YWIdn.state(),null);
assert.equal(signed.localStorage.getItem('warmth.notes'),null);
assert.equal(signed.sessionStorage.getItem('warmth.memory.char'),null);
assert.deepEqual(await dbNames(signed),[]);
signed.localStorage.setItem('warmth.notes','帳號專用');
visitor.auth('');
assert.equal(visitor.open().localStorage.getItem('warmth.notes'),'匿名便箋');
assert.deepEqual(await dbNames(visitor.open()),['anima']);
visitor.auth(userA);
assert.equal(visitor.open().localStorage.getItem('warmth.notes'),'帳號專用');
// One login page can span a guest session and OTP verification. Only the
// current account and identity may read or save the name card.
{
  const kiosk=makeStorage(), gate=kiosk.open();
  const profile='warmth.profile', ticket='warmth.session';
  gate.localStorage.setItem(profile,JSON.stringify({name:'本機訪客'}));
  assert.equal(gate.YWIdn.loginStorage(userA),null);
  kiosk.auth(userA,false,true);
  assert.equal(gate.YWIdn.loginStorage(userB),null);
  const first=gate.YWIdn.loginStorage(userA);
  assert.equal(first.value(profile),null);
  const picture={name:'小樹',preset:'leaf'};
  first.value(profile,picture);
  first.value(ticket,{user:{name:'小樹'}});
  assert.equal(first.value('warmth.notes','不屬於開場的欄位'),null);
  assert.equal(kiosk.open().localStorage.getItem(profile),JSON.stringify(picture));
  assert.equal(kiosk.open().localStorage.getItem('warmth.notes'),null);
  kiosk.auth(userB);
  assert.equal(first.current(),false);
  assert.equal(first.value(profile),null);
  assert.equal(first.value(profile,{name:'已過期'}),null);
  const second=gate.YWIdn.loginStorage(userB);
  assert.equal(second.value(profile),null);
  assert.equal(second.value(ticket),null);
  second.value(profile,{name:'海風',preset:'moon'});
  const other=identity(userB);
  other.active=side;
  kiosk.open().localStorage.setItem('yw.idn',JSON.stringify(other));
  assert.equal(second.current(),false);
  assert.equal(second.value(profile,null),null);
  const sub=gate.YWIdn.loginStorage(userB);
  assert.equal(sub.value(profile),null);
  sub.value(profile,{name:'月光'});
  assert.equal(JSON.parse(kiosk.open().localStorage.getItem(profile)).name,'月光');
  kiosk.open().localStorage.setItem('yw.idn',JSON.stringify(identity(userB)));
  assert.equal(sub.current(),false);
  assert.equal(gate.YWIdn.loginStorage(userB).value(profile).name,'海風');
  kiosk.auth('');
  assert.equal(gate.YWIdn.loginStorage(userB),null);
  assert.equal(JSON.parse(kiosk.open().localStorage.getItem(profile)).name,'本機訪客');
  kiosk.auth(userA);
  assert.equal(gate.YWIdn.loginStorage(userA).value(profile).name,'小樹');
  assert.equal(gate.YWIdn.loginStorage(userA).value(ticket).user.name,'小樹');
  console.log('✓ 同一登入頁的訪客、兩個帳號與副身分分別保留暱稱和頭像，過期頁面不能寫入');
}
const migration=makeStorage();
migration.entries.set('warmth.cloud.sync',JSON.stringify({uid:userA}));
migration.entries.set('warmth.notes','最初的存檔');
migration.auth(userB);
assert.equal(migration.open().localStorage.getItem('warmth.notes'),null);
migration.auth(userA);
assert.equal(migration.open().localStorage.getItem('warmth.notes'),'最初的存檔');
const full=makeStorage();
full.entries.set('warmth.notes','未確認歸屬');
full.auth(userB);
assert.equal(full.open(true).localStorage.getItem('warmth.notes'),null);
assert.equal(full.entries.get('warmth.notes'),'未確認歸屬');
console.log('account storage ok');
