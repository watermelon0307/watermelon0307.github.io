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
    '20270113_warmth_link_away','20270114_warmth_link_turn','20270114_warmth_link_turn',
    '20270115_warmth_link_away_guard','20270116_warmth_link_circle','20270116_warmth_link_circle',
    '20270119_warmth_link_begin','20270119_warmth_link_begin'].map(s=>new URL(s+'.sql',root))]){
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
  const begin=(who='a',fields={})=>{
    const {room=group,key='guest'+who,auth=epoch,origin=human,trigger=origin}=fields;
    return rpc(who,'begin_turn('+[room,key,auth,origin,trigger].map(val).join(',')+')');
  };
  const lease='warmth_link_private.foreground_turns';
  for(const role of ['anon','service_role','authenticated']){
    assert.equal(await sql(`select has_function_privilege('${role}','public.warmth_link_begin_turn(uuid,text,uuid,bigint,bigint)','execute')`),role==='authenticated'?'t':'f');
    assert.equal(await sql(`select has_table_privilege('${role}','${lease}','select,insert,update,delete')`),'f');
  }
  await assert.rejects(begin('d'),/LINK_FORBIDDEN/);
  await assert.rejects(begin('c'),/LINK_FORBIDDEN/);
  await assert.rejects(begin('a',{key:'guestb'}),/LINK_FORBIDDEN/);
  await assert.rejects(begin('a',{auth:randomUUID()}),/LINK_FORBIDDEN/);
  for(const fields of [{origin:start.id},{origin:null},{trigger:null},{origin:foreign},{trigger:foreign},{origin:human+123}]){
    assert.deepEqual(await begin('a',fields),{skip:true});
  }
  const race=await Promise.all(Array.from({length:16},()=>begin()));
  assert.equal(race.filter(x=>x.claimed===true).length,1);
  for(const result of race.filter(x=>!x.claimed))assert.deepEqual(result,{skip:true});
  const ticket=race.find(x=>x.claimed);
  assert.deepEqual(ticket,{...await rpc('a',`ai('${group}',p_context=>true)`),claimed:true});
  assert.equal((await begin('b')).claimed,true);
  assert.equal(await sql('select count(*) from '+lease),'2');
  assert.equal(await sql('select count(*) from public.warmth_friend_cards'),'0');
  await sql(`update ${lease} set expires_at=now()-interval '1 second' where owner_id='${people.a.id}'`);
  assert.equal((await begin()).claimed,true);
  assert.deepEqual(await begin('b'),{skip:true});
  console.log('✓ 同一群同一段對話下 16 個並行請求只回傳一份生成資料，其他角色和到期接手各自獨立');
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
  assert.deepEqual(await begin(winner.who),{skip:true});
  assert.equal((await begin(other,{trigger:one.id})).claimed,true);
  assert.deepEqual(await begin(other,{origin:one.id}),{skip:true});
  const two=await draft(other,{origin:one.id});
  assert.equal(two.kind,'bot');
  assert.equal(await draft(winner.who,{origin:human,trigger:two.id}),null);
  // 冷卻只有六秒，機器忙的時候走到這裡已經過了：確認剛才那兩句都記下了時間，再撥回「剛剛說完」
  assert.equal(await sql('select count(*) from public.warmth_link_guests where last_at is not null'),'2');
  await sql('update public.warmth_link_guests set last_at=now() where last_at is not null');
  await assert.rejects(draft(winner.who,{origin:two.id}),/LINK_RATE/);
  // Advance only the synthetic database's role cooldown, leaving the SQL limit intact.
  const cool=()=>sql("update public.warmth_link_guests set last_at=now()-interval '1 minute'");
  await cool();
  const three=await draft(winner.who,{origin:two.id});
  const four=await draft(other,{origin:three.id});
  await cool();
  assert.equal(await draft(winner.who,{origin:four.id}),null);
  assert.deepEqual(await begin(winner.who,{origin:four.id}),{skip:true});
  assert.equal(await count(),4);
  console.log('✓ 伺服器的角色冷卻、同一觸發重複發言及四句上限');
  const old=(await say('第一則')).id,newer=(await say('第二則')).id;
  assert.equal(await draft('a',{origin:old}),null);
  await rpc('c',`recall(${old})`);
  assert.equal(await draft('a',{origin:old,trigger:newer}),null);
  assert.deepEqual(await begin('a',{origin:old,trigger:newer}),{skip:true});
  const fresh=await draft('a',{origin:newer});
  assert.equal(fresh.kind,'bot');
  const revoked=(await say('第三則')).id;
  await rpc('b',`ai('${group}',false)`);
  await assert.rejects(begin('b',{origin:revoked}),/LINK_FORBIDDEN/);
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
  // 說話對象和代答的群內補充。與前面相同的房間、角色和授權。
  for(const [name,allowed] of [
    ['send_checked(uuid,text,text,uuid,bigint,bigint,bigint,text,text)','authenticated'],
    ['guest_profile(uuid,text,uuid,jsonb)','authenticated'],
    ['_circle_lines(uuid,uuid,uuid,bigint,boolean,jsonb)',null],
    ['_away_claim(uuid,uuid,bigint,uuid,boolean)','service_role']
  ])for(const role of ['anon','service_role','authenticated']){
    const can=await sql(`select has_function_privilege('${role}','public.warmth_link_${name}','execute')`);
    assert.equal(can,role===allowed?'t':'f',name+' '+role);
  }
  const scope=(who='b',context=false)=>rpc(who,`ai('${group}',p_context=>${context})`);
  const room=await rpc('b',`room('${group}')`);
  const seat=k=>room.members.find(x=>x.id===people[k].id);
  const tie=(k,note,guest)=>({member:people[k].id,joined:seat(k).joined_at,tie:note,guest});
  const own=tie('b','我的社團搭檔'),host=tie('a','編輯學長'),peer=tie('c','書友'),bot=tie('a','配音搭檔','guesta');
  const profile={style:'喜歡引一句詩',ties:[own,host,peer,bot],ignore:'私下稱呼'};
  const profileCall=(data,auth=next,who='b',key='guestb')=>rpc(who,`guest_profile('${group}',${val(key)},${val(auth)},${data?val(JSON.stringify(data)):'null'})`);
  const card=(persona='愛讀新詩')=>rpc('b',`guest_card('${group}','guestb',${val(persona)},false)`);
  assert.equal((await scope()).shared,false);
  await assert.rejects(profileCall(profile),/LINK_GONE|LINK_FORBIDDEN/);
  await card();
  await assert.rejects(profileCall(profile,epoch),/LINK_FORBIDDEN/);
  for(const who of ['a','c','d'])await assert.rejects(profileCall(profile,next,who),/LINK_GONE|LINK_FORBIDDEN/);
  for(const data of [{},[],{...profile,style:'一'.repeat(181)},{...profile,ties:[peer,peer]},
    {...profile,ties:[{...peer,joined:'2020'}]},{...profile,ties:[{...host,guest:'guestb'}]},
    {...profile,ties:[{...own,guest:'guestb'}]},{...profile,ties:[{...host,tie:'人'.repeat(81)}]}]){
    await assert.rejects(profileCall(data),/LINK_BAD|LINK_GONE|LINK_TOO_BIG/);
  }
  assert.deepEqual(await profileCall(profile),{shared:true});
  assert.equal((await scope()).shared,true);
  const revision=async()=>(await rpc('c',`room('${group}')`)).rev;
  const r1=await revision();
  await card();assert.equal(await revision(),r1);
  await rpc('b',`guest_card('${group}','guestb','愛讀新詩',true)`);
  assert.ok((await revision())>r1);
  assert.equal((await scope('c')).guests.find(g=>g.key==='guestb').every,true);
  await card();
  assert.equal((await scope('c')).guests.find(g=>g.key==='guestb').every,false);
  assert.equal((await scope()).shared,true);
  assert.equal((await scope('c')).shared,false);
  for(const who of ['a','b','c']){
    const visible=[await scope(who),await rpc(who,`guest_cards('${group}')`),await rpc(who,`room('${group}')`)];
    assert.doesNotMatch(JSON.stringify(visible),/新詩|搭檔|學長|書友|引一句|私下稱呼/);
  }
  console.log('✓ 代答補充只限本人手動寫入，核對群組、加入時間、角色和授權，不向群友公開');
  await cool();
  const older=(await say('作品在這裡',group,'a')).id;
  const current=(await rpc('c',`send('${group}','text','角色a，你讀過了嗎？','{"reply":${older}}')`)).id;
  const view=await scope('a',true);
  assert.match(view.stamp,/^[0-9a-f]{64}$/);
  assert.equal(view.lines.at(-1).member,people.c.id);
  assert.equal(view.lines.at(-1).reply,older);
  assert.equal(view.lines.at(-2).host,true);
  const checked=(stamp,cid=randomUUID(),user='a',key='guesta',auth=next)=>rpc(user,
    'send_checked('+[group,key,'看過了',auth,current,current,current,cid,stamp].map(val).join(',')+')');
  await assert.rejects(checked(view.stamp,randomUUID(),'c'),/LINK_FORBIDDEN/);
  await assert.rejects(checked(view.stamp,randomUUID(),'a','guestb'),/LINK_FORBIDDEN/);
  await assert.rejects(checked(view.stamp,randomUUID(),'a','guesta',epoch),/LINK_FORBIDDEN/);
  for(const stamp of [null,'','0'.repeat(64)])assert.deepEqual(await checked(stamp),{stale:true});
  await rpc('a',`manage(${older},'edit','詩集在這裡')`);
  assert.deepEqual(await checked(view.stamp),{stale:true});
  const revised=await scope('a',true);
  assert.notEqual(view.stamp,revised.stamp);
  const cid=randomUUID(),batch=await Promise.all(Array.from({length:8},()=>checked(revised.stamp,cid)));
  assert.ok(batch[0].id&&batch.every(r=>r.id===batch[0].id));
  assert.deepEqual(await checked(revised.stamp),{stale:true});
  const last=(await say('角色b，你也讀過嗎？')).id;
  assert.equal((await checked(revised.stamp,cid)).id,batch[0].id);
  console.log('✓ 上下文任一行被編輯便擋下舊稿，8 次相同請求只產生 1 個回執');
  await sql(`update public.warmth_link_guests set last_at=clock_timestamp()-interval '4 seconds' where owner_id='${people.a.id}'`);
  const nextAttempt=await rpc('a','send_checked('+[group,'guesta','還沒滿六秒',next,last,last,last,randomUUID(),(await scope('a',true)).stamp].map(val).join(',')+')');
  assert.ok(nextAttempt.retryMs>0&&nextAttempt.retryMs<=2020,'接手舊裝置只需等剩餘的冷卻');
  await cool();
  const claim=async()=>JSON.parse(await sql(`set role service_role;select public.warmth_link__away_claim('${group}','${people.b.id}',${last},'${uid.c}')`));
  const post=async x=>JSON.parse(await sql(`set role service_role;select public.warmth_link__away_post('${group}','${people.b.id}','${x.token}','舊稿',${last},${last},'${x.epoch}')`));
  const cloud=await claim();
  assert.ok(cloud.token);
  assert.deepEqual(await begin('b',{origin:last,auth:cloud.epoch}),{skip:true},'離線代答尚未完成，不重複叫模型');
  assert.equal(cloud.style,profile.style);
  assert.equal(cloud.owner_tie,own.tie);
  assert.equal(cloud.owner_host,false);
  assert.equal(cloud.lines.find(x=>x.host).tie,host.tie);
  const guest=cloud.lines.find(x=>x.bot);
  assert.equal(guest.tie,bot.tie);
  assert.equal(guest.by,cloud.lines.find(x=>x.host).who);
  assert.equal(cloud.lines.at(-1).tie,peer.tie);
  assert.equal(cloud.lines.find(x=>x.id===current).reply,older);
  for(const id of Object.values(people).map(x=>x.id))assert.ok(!JSON.stringify(cloud.lines).includes(id));
  assert.doesNotMatch(JSON.stringify(cloud),/私下稱呼/);
  await profileCall(profile);
  assert.ok((await claim()).again,'重送原設定不能丟掉正在代答的回合');
  await profileCall({...profile,style:'改用短句'});
  assert.equal((await post(cloud)).skip,'lost');
  const otherClaim=await claim();
  assert.equal(otherClaim.style,'改用短句');
  assert.deepEqual(await profileCall(null,null),{shared:false});
  assert.equal((await post(otherClaim)).skip,'lost');
  assert.equal((await scope()).shared,false);
  await profileCall(profile);
  await card('另一份設定');
  assert.equal((await scope()).shared,false);
  await profileCall(profile);
  await card(null);
  assert.equal((await scope()).shared,false);
  await card();
  await profileCall(profile);
  await rpc('c',`ai('${group}',false)`);
  assert.equal((await scope()).shared,false);
  await assert.rejects(profileCall(profile),/LINK_FORBIDDEN/);
  await consent();
  assert.equal((await scope()).shared,false);
  assert.equal(await sql(`select count(*) from public.warmth_friend_cards where group_role is not null or role_epoch is not null`),'0');
  console.log('✓ 代答逐句區分邀請人、群主、其他成員及 AI，變更與清除立即作廢舊稿，重新授權不復活');
}finally{
  await sql('drop database '+db+' with (force)','postgres');
}
