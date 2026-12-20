// Exercise real user-scoped Auth, PostgREST and Storage in a throwaway
// installation only. No service credentials or actual user photos.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {createAccount} from './live-devices.mjs';
const api=process.env.LOCAL_SUPABASE_URL,key=process.env.LOCAL_ANON_KEY;
assert.match(api,/^http:\/\/127\.0\.0\.1:\d+$/);
const auth=await createAccount(),owner=auth.first,second=await auth.signIn();
const outsider=(await createAccount()).first;
const root=auth.id+'/origin/album/',bucket='/storage/v1/object/warmth-saves/';
const hash=x=>createHash('sha256').update(x).digest('hex');
async function request(session,url,{body,method='POST',extra={}}={}){
  const headers={apikey:key,'content-type':'application/json',...extra};
  if(session)headers.Authorization='Bearer '+session.access_token;
  const r=await fetch(api+url,{method,redirect:'error',headers,body:typeof body==='string'?body:JSON.stringify(body)});
  const value=await r.json().catch(()=>null);
  return {ok:r.ok,status:r.status,value};
}
const rpc=(u,name,data)=>request(u,'/rest/v1/rpc/warmth_album_'+name,{body:data});
const put=(f,text,u=owner,upsert=false)=>request(u,bucket+root+f,{body:text,extra:{'x-upsert':String(upsert)}});
const get=(f,u=owner)=>request(u,bucket.replace('/object/','/object/authenticated/')+root+f,{method:'GET'});
const del=paths=>request(owner,bucket.slice(0,-1),{method:'DELETE',body:{prefixes:paths.map(f=>root+f)}});
async function accept(p){
  const r=await p;assert.equal(r.ok,true,r.status+' '+String(r.value?.message||'').slice(0,90));return r.value;
}
async function deny(p,key){
  const r=await p;assert.equal(r.ok,false,'expected rejection');if(key)assert.match(r.value.message,key);
}
const shape=(id,refs=[])=>JSON.stringify({v:2,photos:[],albums:[],id,refs});
const file=v=>'v2/m/'+hash(v);
const stage=async(id,refs)=>{
  const body=shape(id,refs),f=file(body);
  await accept(put(f,body));
  return f;
};
const state=(u=owner)=>accept(rpc(u,'state',{p_scope:'origin'}));
const commit=(u,p_expected,p_file,p_refs=[],extra={})=>rpc(u,'commit',{p_scope:'origin',p_expected,p_file,p_refs,...extra});

await deny(rpc(null,'state',{p_scope:'origin'}));
await deny(rpc(owner,'state',{p_scope:randomUUID()}));
await deny(request(owner,'/rest/v1/warmth_album_versions?select=rev',{method:'GET'}));
assert.equal((await state()).head.token,'empty');
const legacy='manifest.json',src='o/'+hash('{"v":1}'),original=JSON.stringify({v:1,photos:[{id:'first',osha:src.slice(2)}]});
await accept(put(legacy,original));
await accept(put(src,'{"v":1}'));
const before=await state();
assert.match(before.head.token,/^legacy:/);
assert.equal(before.head.bytes,Buffer.byteLength(original));
const preserved=file(original);
await accept(put(preserved,original));
await deny(get(legacy,outsider));
await deny(put(preserved,original,outsider));
const a=await stage(1,[src]);
const upgrade={p_legacy_file:preserved,p_legacy_refs:[src]};
await deny(commit(owner,'empty',a,[src],upgrade),/ALBUM_STALE/);
await deny(commit(owner,before.head.token,a,[src]),/ALBUM_BAD/);
await deny(commit(owner,before.head.token,a,['o/'+hash('missing')],upgrade),/ALBUM_MISSING/);
await deny(commit(owner,before.head.token,a,[root+src],upgrade),/ALBUM_BAD/);
assert.deepEqual(await state(),before);
const success=await accept(commit(owner,before.head.token,a,[src],upgrade));
assert.equal(success.rev,1);
assert.equal((await accept(commit(second,before.head.token,a,[src],upgrade))).status,'unchanged');
assert.deepEqual((await state()).versions.map(x=>x.rev),[1,0]);
assert.equal((await state(outsider)).head.token,'empty');
await deny(commit(outsider,'empty',a,[src]),/ALBUM_MISSING/);
assert.deepEqual(await accept(get(preserved)),JSON.parse(original));
await deny(put(legacy,'{"v":1,"photos":[]}',owner,true));
await deny(get(legacy));
await deny(put(a,'{"new":"bad"}',owner,true));
await deny(put(src,'{}',owner,true));
assert.deepEqual(await accept(get(a)),JSON.parse(shape(1,[src])));
await del([a,preserved,src]);
for(const f of [a,preserved,src])await accept(get(f));
console.log('✓ owner-only scope, complete imports, immutable legacy backup, retained contents, stale or incomplete saves rejected');

const files=[await stage('a'),await stage('b')];
const results=await Promise.all(files.map((f,i)=>commit(i?owner:second,success.token,f)));
assert.equal(results.filter(x=>x.ok).length,1);
assert.match(results.find(x=>!x.ok).value.message,/ALBUM_STALE/);
const selected=files[results.findIndex(x=>x.ok)];
assert.equal((await state()).head.file,selected);
for(let n=3;n<=6;n++)await accept(commit(owner,'rev:'+(n-1),await stage(n)));
assert.deepEqual((await state()).versions.map(v=>v.rev),[6,5,4,3,2,1]);
await del([src,a]);
for(const f of [src,a])await accept(get(f));
await accept(commit(owner,'rev:6',await stage(7)));
assert.deepEqual((await state()).versions.map(v=>v.rev),[7,6,5,4,3,2]);
await del([a,selected,src]);
for(const f of [src,a])await deny(get(f));
await accept(get(selected));
// The additional policy never changes ordinary cloud files.
const path=bucket+auth.id+'/origin/b/'+hash('ordinary');
await accept(request(owner,path,{body:'{}'}));
await accept(request(owner,path,{body:'{"updated":1}',extra:{'x-upsert':'true'}}));
await deny(request(outsider,path,{body:'{}',extra:{'x-upsert':'true'}}));
console.log('✓ two-session CAS, six revisions, history retention, cleanup and ordinary cloud data');
