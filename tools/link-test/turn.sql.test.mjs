// Disposable local PostgreSQL only. No remote database, accounts, model or quota.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
const run=promisify(execFile);
if(!process.env.PGHOST?.startsWith('/')||process.env.PGHOSTADDR||process.env.PGSERVICE){
  console.error('請把 PGHOST 指到測試用的本機 PostgreSQL socket 目錄。');
  process.exit(2);
}
const db='warmth_turn_'+randomUUID().replaceAll('-','');
const sql=async(query,database=db,file)=>{
  const {stdout}=await run('psql',['-X','-v','ON_ERROR_STOP=1','-qAt','-d',database,
    ...(file?['-f',file]:['-c',query])],{timeout:25000,maxBuffer:2**20});
  return stdout.trim();
};
const val=s=>s==null?'null':"'"+String(s).replaceAll("'","''")+"'";
const uid={a:randomUUID(),b:randomUUID(),c:randomUUID(),d:randomUUID()};
async function rpc(user,query){
  const result=await sql(`set request.jwt.claim.sub=${val(uid[user])};set role authenticated;select public.warmth_link_${query}`);
  return result===''?null:JSON.parse(result);
}
await sql('create database '+db+" encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0",'postgres');
try{
  const root=new URL('../../supabase/migrations/',import.meta.url);
  for(const file of [new URL('stub-auth.sql',import.meta.url),...['20270104_warmth_link','20270109_warmth_friends',
    '20270113_warmth_link_away','20270114_warmth_link_turn','20270114_warmth_link_turn'].map(s=>new URL(s+'.sql',root))]){
    await sql('',db,fileURLToPath(file));
  }
  const signature='public.warmth_link_send_turn(uuid,text,text,uuid,bigint,bigint,bigint,text)';
  for(const role of ['anon','service_role','authenticated']){
    assert.equal(await sql(`select has_function_privilege('${role}','${signature}','execute')`),role==='authenticated'?'t':'f');
  }
  console.log('✓ 重複套用遷移，只有已登入的角色可以呼叫');
  await sql('insert into auth.users(id,email) values '+Object.entries(uid).map(([k,v])=>`('${v}','${k}@example.invalid')`).join(','));
  const people={};
  for(const k of Object.keys(uid))people[k]=await rpc(k,`hello('讀者${k}')`);
  let direct;
  for(const k of ['b','c']){
    await rpc('a',`request('${people[k].code}')`);
    const r=await rpc(k,`request('${people.a.code}')`);
    if(k==='b')direct=r.room;
  }
  const group=(await rpc('a',`group_create('讀書會',array['${people.b.id}','${people.c.id}']::uuid[])`)).room;
  for(const who of ['a','b'])await rpc(who,`guest_set('${group}','角色${who}',p_key=>'guest${who}')`);
  const say=(text,room=group,who='c')=>rpc(who,`send('${room}','text',${val(text)})`);
  const start=await say('授權以前');
  const consent=async()=>{
    const scope=await rpc('a',`ai('${group}')`);
    let enabled;
    for(const who of ['a','b','c'])enabled=(await rpc(who,`ai('${group}',true,p_expected=>'${scope.epoch}')`)).enabled;
    assert.equal(enabled,true);
    return scope.epoch;
  };
  const epoch=await consent(),human=(await say('有人讀過這本嗎？')).id;
  const draft=(who='a',fields={})=>{
    const {room=group,key='guest'+who,body='讀過',auth=epoch,origin=human,trigger=origin,seen=trigger,cid=randomUUID()}=fields;
    return rpc(who,'send_turn('+[room,key,body,auth,origin,trigger,seen,cid].map(val).join(',')+')');
  };
  const count=async()=>Number(await sql(`select count(*) from public.warmth_link_messages where room_id='${group}' and kind='bot'`));
  await assert.rejects(draft('d'),/LINK_FORBIDDEN/);
  await assert.rejects(draft('c'),/LINK_FORBIDDEN/);
  await assert.rejects(draft('a',{auth:randomUUID()}),/LINK_FORBIDDEN/);
  await assert.rejects(draft('a',{key:'guestb'}),/LINK_FORBIDDEN/);
  for(const cid of ['',null,'away:1:1','x'.repeat(65)])await assert.rejects(draft('a',{cid}),/LINK_BAD/);
  const foreign=(await say('另一個聊天室',direct,'a')).id;
  for(const fields of [{origin:start.id},{origin:null},{trigger:null},{seen:null},{seen:foreign},{origin:foreign},{seen:human+1000}]){
    assert.equal(await draft('a',fields),null);
  }
  assert.equal(await count(),0);
  console.log('✓ 非成員、沒帶角色、過期授權、錯誤編號、授權前及跨房訊息都不能發言');
  const writers=Array.from({length:16},(_,i)=>({who:i%2?'a':'b',cid:randomUUID()}));
  const replies=await Promise.all(writers.map(w=>draft(w.who,w)));
  const accepted=replies.filter(Boolean);
  assert.equal(accepted.length,1);
  const [one]=accepted,winner=writers[replies.indexOf(one)],other=winner.who==='a'?'b':'a';
  assert.equal(one.meta.key,'guest'+winner.who);
  assert.equal(one.cid,winner.cid);
  assert.equal(await count(),1);
  const receipts=await Promise.all(Array.from({length:8},()=>draft(winner.who,winner)));
  assert.ok(receipts.every(r=>r.id===one.id));
  await assert.rejects(draft(winner.who,{...winner,body:'改成另外一句'}),/LINK_BAD/);
  assert.equal(await draft(winner.who,{origin:one.id}),null);
  console.log(JSON.stringify({writers:writers.length,insertions:await count(),receiptReplays:receipts.length,receiptIds:new Set(receipts.map(x=>x.id)).size}));
  console.log('✓ 兩人 16 次同時傳送只寫入一次，8 次補拿均是同一筆回執');
  const two=await draft(other,{origin:one.id});
  assert.equal(two.kind,'bot');
  assert.equal(await draft(winner.who,{origin:human,trigger:two.id}),null);
  await assert.rejects(draft(winner.who,{origin:two.id}),/LINK_RATE/);
  // Advance only the synthetic database's role cooldown, leaving the SQL limit intact.
  const cool=()=>sql("update public.warmth_link_guests set last_at=now()-interval '1 minute'");
  await cool();
  const three=await draft(winner.who,{origin:two.id});
  const four=await draft(other,{origin:three.id});
  await cool();
  assert.equal(await draft(winner.who,{origin:four.id}),null);
  assert.equal(await count(),4);
  console.log('✓ 伺服器的角色冷卻、同一觸發重複發言及四句上限');
  const old=(await say('第一則')).id,newer=(await say('第二則')).id;
  assert.equal(await draft('a',{origin:old}),null);
  await rpc('c',`recall(${old})`);
  assert.equal(await draft('a',{origin:old,trigger:newer}),null);
  const fresh=await draft('a',{origin:newer});
  assert.equal(fresh.kind,'bot');
  const revoked=(await say('第三則')).id;
  await rpc('b',`ai('${group}',false)`);
  await assert.rejects(draft('b',{origin:revoked}),/LINK_FORBIDDEN/);
  await assert.rejects(draft(winner.who,winner),/LINK_FORBIDDEN/);
  const next=await consent();
  assert.notEqual(next,epoch);
  assert.equal(await draft('a',{origin:revoked,auth:next}),null);
  const cleared=(await say('第四則')).id;
  await rpc('b',`clear('${group}')`);
  assert.equal(await draft('a',{origin:cleared,auth:next}),null);
  assert.equal(await count(),5);
  console.log('✓ 新話、撤回最初那句、撤銷再授權及任一成員清除記錄，原草稿不補送');
}finally{
  await sql('drop database '+db+' with (force)','postgres');
}
