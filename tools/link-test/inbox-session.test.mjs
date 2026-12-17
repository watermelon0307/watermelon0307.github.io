import assert from 'node:assert/strict';
import {sandbox,deferred,response,checkpoint} from './guest-fixture.mjs';

function create(){
  const x=sandbox(),{win}=x;
  Object.assign(x,{user:'A',hits:[],issue:async()=>x.user,profile:async()=>({nickname:'暱稱'+x.user}),
    async answer(){return response({id:'member-'+x.user});},
    start(){return win.WarmthLink.ready().then(r=>r.me?.id||r.state);},
    change(user){x.user=user;win.WarmthLink.bindInbox();}});
  win.YowenID={mode:'supabase',session:()=>x.user?{id:x.user}:null,accessToken:()=>x.issue()};
  win.WOS={live:true,api:()=>x.profile()};
  win.fetch=async(url,options)=>{
    const method=url.split('warmth_link_')[1],input=JSON.parse(options.body);
    x.hits.push({user:x.user,method,stale:input.p_nick==='暱稱A'&&x.user!=='A'});
    return x.answer(method,input);
  };
  x.load('link-api');
  return x;
}
const data={};
for(const stage of ['token','profile','fetch','return','loggedOut']){
  const x=create(),wait=deferred();
  if(stage==='token')x.issue=()=>wait.promise;
  if(['profile','return'].includes(stage))x.profile=()=>wait.promise;
  if(['fetch','loggedOut'].includes(stage))x.answer=()=>wait.promise;
  const pending=x.start();await checkpoint();
  const early=x.hits.length;
  x.change(stage==='loggedOut'?'':'B');
  if(stage==='return')x.change('A');
  x.profile=async()=>({nickname:'暱稱'+x.user});
  x.issue=async()=>x.user;
  x.answer=async()=>response({id:'member-'+x.user});
  const fresh=await x.start();
  wait.resolve(stage==='token'?'A':stage==='profile'||stage==='return'?{nickname:'暱稱A'}:response({id:'member-A'}));
  const previous=await pending;
  const L=x.win.WarmthLink;
  data[stage]={early,fresh,previous,member:L.me()?.id||'',calls:x.hits.length,foreign:x.hits.some(r=>r.stale)};
}
{
  const x=create(),wait=deferred(),L=x.win.WarmthLink;
  await x.start();
  x.answer=()=>wait.promise;
  const result=L.rpc('messages',{p_room:'books'}).then(()=>true,()=>false);
  await checkpoint();
  x.change('B');x.change('A');
  wait.resolve(response({messages:[]}));
  data.legacyResult=await result;
}
{
  const x=create(),L=x.win.WarmthLink;
  const same=await Promise.all(Array.from({length:10},()=>x.start()));
  x.user='B';   // A room cannot rebind itself. Only the inbox calls bindInbox().
  const owner=L.me()?.id||'',wrong=await x.start();
  const sent=await L.rpc('messages',{}).then(()=>true,()=>false);
  data.cache={same:same.every(s=>s==='member-A'),calls:x.hits.length,owner,wrong,sent};
}
console.log(JSON.stringify(data));
for(const key of ['token','profile','fetch','return','loggedOut']){
  const r=data[key];
  const member=key==='return'?'member-A':key==='loggedOut'?'':'member-B';
  assert.equal(r.fresh,member||'signedOut',key+' new session');
  assert.equal(r.early,+['fetch','loggedOut'].includes(key));
  assert.equal(r.member,member,key+' cached profile');
  assert.equal(r.previous,'signedOut',key+' old result');
  assert.equal(r.calls,r.early+Number(!!member),key+' obsolete network call');
  assert.equal(r.foreign,false,key+' stale nickname');
}
assert.equal(data.legacyResult,false);
assert.deepEqual(data.cache,{same:true,calls:1,owner:'',wrong:'signedOut',sent:false});
console.log('✓ 暱稱與名片僅限同一登入階段，舊請求不能清除新名片，十次同時開啟共用一次讀取');
