// Run on an isolated PostgreSQL socket with the production group migrations.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

await withRoomDatabase('20270305_warmth_link_questions.sql', async ({ db, person, one, session, load }) => {
  const host = await person('小文'), a = await person('小文'), b = await person('小文')
  const stranger = await person('小文')
  const other = await session(host)
  for (const guest of [a,b]) {
    await host.call('request', guest.code)
    const {incoming} = await guest.call('requests')
    await guest.call('respond', incoming[0].id, true)
  }
  const {room} = await host.call('group_create','社團小書房',[a.id,b.id])
  const name='阿澄', key='same-key'
  for (const u of [a,b]) await u.call('guest_set',room,name,null,key)
  const {epoch}=await host.call('ai',room)
  const pair=(who,batch,change={})=>{
    const row={room,epoch,batch,first:a.id,firstKey:key,left:'手作社準備什麼？',second:b.id,secondKey:key,right:'園藝社帶什麼？',...change}
    return who.call('direct_pair',row.room,row.epoch,row.batch,row.first,row.firstKey,row.left,row.second,row.secondKey,row.right)
  }
  const count=()=>one(db,"select count(*)::int v from public.warmth_link_messages where room_id=$1 and kind='text'",room)
  await load()
  await load()
  const proc='public.warmth_link_direct_pair(uuid,uuid,text,uuid,text,text,uuid,text,text)'
  for (const role of ['anon','service_role','authenticated']) {
    assert.equal(await one(db,"select has_function_privilege($1,$2,'execute') v",role,proc),role==='authenticated')
  }
  await assert.rejects(pair(host,randomUUID()),/LINK_FORBIDDEN/)
  for(const u of [host,a,b]) await u.call('ai',room,true,null,false,epoch)
  await assert.rejects(pair(stranger,randomUUID()),/LINK_/)
  for(const edits of [
    {second:a.id},{first:null},{second:null},{secondKey:'missing'},
    {firstKey:'missing'},{second:stranger.id},{epoch:randomUUID()},
    {batch:'bad'},{batch:null},{batch:'x'.repeat(49)},{batch:'old:message:1'},
    {right:null},{left:''},{right:' \n\t '},{left:'x'.repeat(301)},{right:'花'.repeat(301)},
    {right:'準備\u202E什麼？'},{left:'\u2066嗨'},{right:'\u200B\u200C\u200D\uFE0F'},
    {right:'\u3000\uFEFF\u00A0'},{left:'\u009F字'},{left:'\ud83c\udf38'.repeat(301)}
  ])await assert.rejects(pair(host,randomUUID(),edits),/LINK_/)
  assert.equal(await count(),0,'a failed second question leaves no first row')
  const batch=randomUUID()
  const [first,second]=await Promise.all([pair(host,batch),pair(other,batch)])
  assert.deepEqual(first,second,'concurrent tabs receive the same pair')
  assert.equal(await count(),2)
  const [left,right]=first
  assert.ok(left.id<right.id)
  for(const [index,u] of [a,b].entries()){
    const m=first[index]
    assert.deepEqual(m.meta.to_guest,{owner:u.id,key,name})
    assert.equal(m.sender,host.id)
    assert.equal(m.cid,'pair:'+batch+':'+(index+1))
    assert.equal(m.room,room)
  }
  for(const change of [{left:'不同問題'},{right:'改過的問題'},{first:b.id,second:a.id}])
    await assert.rejects(pair(host,batch,change),/LINK_BAD/)
  assert.equal(await count(),2)
  const begin=(u,m)=>u.call('begin_turn',room,key,epoch,m.id,m.id)
  const [ca,cb]=await Promise.all([begin(a,left),begin(b,right)])
  for(const [turn,i] of [[ca,0],[cb,1]]){
    assert.ok(turn.claimed)
    assert.deepEqual(turn.lines.slice(-2).map(m=>m.to_me),[i===0,i===1])
  }
  const say=(u,m,turn,text)=>u.call('send_checked',room,key,text,epoch,m.id,m.id,turn.lines.at(-1).id,randomUUID(),turn.stamp)
  const rb=await say(b,right,cb,'我帶小盆栽。')
  const ra=await say(a,left,ca,'我帶色紙！')
  assert.equal(rb.meta.answered,right.id)
  assert.equal(ra.meta.answered,left.id)
  assert.deepEqual(await pair(host,batch),first)
  assert.ok(!(await begin(a,left)).claimed)
  assert.ok(!(await begin(b,right)).claimed)
  await host.call('recall',right.id)
  await assert.rejects(pair(host,batch),/LINK_BAD/)
  assert.equal(await count(),2)
  console.log('✓ 同名同代號、雙分頁重試、兩位同時取得回合、反序回覆與撤回')
  const flowers='🌸'.repeat(300)
  const [flower,lines]=await pair(host,randomUUID(),{left:flowers,right:'紙船\n⛵\t一起摺嗎？'})
  assert.equal(flower.body,flowers)
  assert.equal(lines.body,'紙船\n⛵\t一起摺嗎？')
  // A rate rejection at the second insert rolls back the first insert.
  const present=await one(db,"select count(*)::int v from public.warmth_link_messages where sender_id=$1 and kind<>'system' and created_at>clock_timestamp()-interval '1 minute'",host.id)
  for(let i=present;i<29;i++)await host.call('send',room,'text','一般訊息 '+i,{},randomUUID())
  const before=await count()
  await assert.rejects(pair(host,randomUUID()),/LINK_RATE/)
  assert.equal(await count(),before)
  await host.call('ai',room,false,null,false,epoch)
  await assert.rejects(pair(host,randomUUID()),/LINK_FORBIDDEN/)
  assert.equal(await count(),before)
  console.log('✓ 第二則達到頻率上限時整組取消，撤回授權後不發送')
})
