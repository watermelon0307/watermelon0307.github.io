// Local Auth, Realtime and serialized PostgreSQL reads. Delay the
// first response or a cold world book import. The fast pass
// uses a counting inference adapter. LOCAL_GENERATION uses the local LLM.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {account,openPeer,running} from './isolated.mjs'
import {until} from '../casebook-test/web.mjs'
import {withLocalEdge} from '../casebook-test/loopback.mjs'

const base=process.env.LOCAL_SUPABASE_URL
assert.match(base||'',/^http:\/\/127\.0\.0\.1:\d+$/)
const live=process.env.LOCAL_GENERATION==='1',mode=process.env.PRACTICE_MODE||'peer'
const late=mode==='late',book=mode==='book'
assert.ok(!live||!late,'The mid-generation barrier is only part of the counting test')
const name='阿澄',key='followup-seat',charId='test_sail'
assert(['peer','owner','several','recall','revoke','elsewhere','twin','late','initialGone','solo','book','again','overlap','concurrent'].includes(mode))

async function run(lab){
  const a=await account('小文'),b=await account('小文'),c=await account('小文')
  for(const account of [b,c]){
    await a.rpc('request',{p_code:account.me.code})
    const list=await account.rpc('requests')
    await account.rpc('respond',{p_id:list.incoming[0].id,p_accept:true})
  }
  const {room}=await a.rpc('group_create',{p_name:'三個人的手作社',p_ids:[b.me.id,c.me.id]})
  const args={p_room:room}
  for(const u of [a,c])await u.rpc('guest_set',{...args,p_key:key,p_name:name})
  let {epoch}=await a.rpc('ai',args)
  if(book){
    const saved=await a.rpc('book_save',{...args,p_expected:epoch,p_book:'週六在美術室。',p_topics:[
      {keys:['補充'],body:'手作社的旗子是淺紫色。'},
      {keys:['盆栽'],body:'向日葵每週澆水。'}
    ]})
    assert(saved.changed&&!saved.enabled)
    epoch=saved.epoch
  }
  for(const u of [a,b,c])await u.rpc('ai',{...args,p_consent:true,p_expected:epoch})
  const p=await openPeer(a,Number(process.env.DIRECT_WIDTH||390),{exactViewport:true})
  const posts=[],claims=[],errors=[]
  let release,go,second=false,waiting=false
  const interrupted=['recall','revoke','initialGone'].includes(mode)
  const again=new Promise(r=>go=r)
  const gate=new Promise(r=>release=r)
  let first
  try{
    p.on('request',r=>{
      if(r.method()==='POST' && r.url().endsWith('/rpc/warmth_link_send_checked'))posts.push(r.postDataJSON())
    })
    const user=mode==='owner'?a:b
    const secondAsk=['again','overlap','concurrent'].includes(mode)
    const tie=secondAsk?'文仔':user===a?'文姐':'阿文'
    await p.evaluate(async ({room,key,name,charId,id,second,live,tie,late})=>{
      const e=YWVecMemApp,{db}=e,now=Date.now()
      db.setSetting('yw:initMode','none')
      db.setSetting('angel:sim',false)
      const data={persona:'喜歡摺紙船的手作社美術組員，口吻簡短。',relation:'PRIVATE_RELATION',speech:{length:'short',notes:'PRIVATE_TONE'},proactiveOff:true}
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",charId,name,JSON.stringify(data),now,now)
      const cast=WarmthGuests.roomPeers(await WarmthLink.room(room))
      const ties=Object.fromEntries(cast.filter(x=>!x.bot).map(x=>[x.key,x.me?'帶你入社的搭檔，叫「文姐」':x.id===second?'新同學，叫「阿文」':'鄰班同學，叫「文仔」']))
      const cfg={charId,key,name,every:false,away:false}
      if(!WarmthGuests.localProfile(id,room,cfg,{wpm:0,style:'用繁體中文。',ties}))throw Error('no local profile')
      localStorage.setItem('warmth.link.guest.'+id,JSON.stringify({[room]:cfg}))
      window.generations=[]
      if(!live)e.llm.get=()=>({name:'local-inference-counter',stream:async r=>{
        generations.push([r.system,...r.messages.map(x=>x.content)].join('\n'))
        if(late&&generations.length===1)await new Promise(resolve=>{window.finishFirst=resolve})
        return /怎麼叫我/.test(generations.at(-1))?tie:'我喜歡用藍紙摺船。'
      }})
      await WarmthGuests.sync()
    },{room,key,name,charId,id:a.me.id,second:b.me.id,live,tie,late})
    await p.waitForFunction(([r,c,e,k])=>WarmthGuests.roomContext(r,c,e,[])?.key===k,[room,charId,epoch,key])
    if(book)await p.route(/\/os\/link-book\.mjs(?:\?.*)?$/,async route=>{
      waiting=true
      await gate
      await route.continue()
    })
    await p.route(base+'/rest/v1/rpc/warmth_link_begin_turn',async route=>{
      if(route.request().method()!=='POST')return route.continue()
      try{
        const req=route.request().postDataJSON()
        if(mode==='concurrent'&&!claims.length){waiting=true;await gate}
        const actual=await route.fetch({maxRedirects:0,timeout:15000})
        assert.equal(actual.status(),200)
        const data=await actual.json()
        claims.push({req,claimed:data?.claimed,lines:data?.lines?.map(r=>r.id)})
        if(claims.length===1){
          assert.ok(data.claimed)
          if(!book&&mode!=='concurrent'){waiting=true;await gate}
        }
        if(claims.length===2 && interrupted){
          assert.ok(data.claimed)
          second=true
          await again
        }
        await route.fulfill({response:actual})
      }catch(e){
        if(!interrupted||!second||!/abort|interception|closed|handled|invalid request/i.test(e.message))errors.push(e)
        await route.abort().catch(()=>{})
      }
    })
    const directed=(to,body)=>user.rpc('direct_guest',{...args,p_owner:to.me.id,p_key:key,p_body:body,p_epoch:epoch,p_client_id:randomUUID()})
    const say=(u,p_body)=>u.rpc('send',{...args,p_kind:'text',p_body,p_client_id:randomUUID()})
    const read=async()=> (await user.rpc('messages',{...args,p_after:first.id})).messages.filter(x=>x.kind==='bot')
    const arrived=m=>p.waitForFunction(([r,c,e,id])=>Number.isInteger(WarmthGuests.roomContext(r,c,e,[])?.authors[id]),[room,charId,epoch,m.id],{timeout:18000})
    first=await directed(a,'阿澄，週六手作社要摺紙船。')
    await until(()=>waiting||errors.length>0)
    if(errors.length)throw errors[0]
    let last=first,invitation=first
    if(mode==='several')last=await say(user,'紙船的名字是晨霧。')
    if(secondAsk){
      invitation=await c.rpc('direct_guest',{...args,p_owner:a.me.id,p_key:key,p_body:'也問我一下，你平常怎麼叫我？',p_epoch:epoch,p_client_id:randomUUID()})
      last=mode==='overlap'?await say(c,'補充一下，你平常怎麼叫我？'):invitation
      await arrived(last)
    }else if(mode!=='solo'){
      last=mode==='elsewhere'?await directed(c,'給另一組的問題。'):await say(mode==='twin'?c:user,'補充一下，你平常怎麼叫我？')
      await arrived(last)
    }
    assert.equal(claims.length,mode==='concurrent'?0:1)
    if(claims.length)assert.equal(claims[0].lines.at(-1),first.id)
    const count=async()=>live?lab.requests.length:p.evaluate(()=>generations.length)
    assert.equal(await count(),0)
    const start=Date.now()
    release()
    if(interrupted){
      await until(()=>second||errors.length>0,16000)
      if(errors.length)throw errors[0]
      const revoke=mode==='revoke',id=mode==='initialGone'?first.id:last.id
      if(revoke)await c.rpc('ai',{...args,p_consent:false,p_expected:epoch})
      else await user.rpc('recall',{p_id:id})
      await p.waitForFunction(({room,charId,epoch,id,revoke})=>{
        const context=WarmthGuests.roomContext(room,charId,epoch,[])
        return revoke?!context:!!context&&context.authors[id]===undefined
      },{room,charId,epoch,id,revoke},{timeout:16000})
      go()
      await p.waitForFunction(room=>!WarmthGuests.typing(room),room)
      assert.equal(await count(),0)
      assert.equal(claims.length,2)
      assert.equal(posts.length,0)
      assert.equal((await read()).length,0)
      assert.equal(a.errors,0)
      assert.equal(errors.length,0)
      console.log('✓',mode,'while the refreshed claim was in flight. No generation or group post')
      return
    }
    if(late){
      await p.waitForFunction(()=>!!window.finishFirst)
      assert.equal(await count(),1)
      last=await say(user,'藍色紙，還有你平常怎麼叫我？')
      await arrived(last)
      await p.evaluate(()=>finishFirst())
    }
    await until(async()=>posts.length>0||errors.length>0,live?93000:18000)
    if(errors.length)throw errors[0]
    await until(async()=>(await read()).length>0)
    const rows=await read(),elapsed=Date.now()-start
    const prompts=live?lab.requests.map(x=>JSON.stringify(x.messages)):await p.evaluate(()=>generations)
    const grouped=mode!=='solo'&&mode!=='twin'&&mode!=='elsewhere',fresh=grouped||mode==='twin'
    console.log('Turn',mode,live?'local model':'counting adapter',{reads:claims.length,models:prompts.length,writes:posts.length,elapsed})
    assert.equal(prompts.length,late?2:1)
    assert.equal(claims.length,late?3:fresh&&mode!=='concurrent'?2:1)
    assert.equal(posts.length,1)
    assert.equal(rows.length,1)
    assert.equal(rows[0].sender,a.me.id)
    assert.equal(rows[0].meta.answered,invitation.id)
    assert.equal(posts[0].p_origin,first.id)
    assert.equal(posts[0].p_trigger,late?last.id:invitation.id)
    assert.equal(posts[0].p_seen,fresh?last.id:first.id)
    assert.equal(claims.at(-1).lines.at(-1),fresh?last.id:first.id)
    for(const [i,attempt] of claims.entries()){
      assert.deepEqual(attempt.req,{p_room:room,p_key:key,p_epoch:epoch,p_origin:first.id,p_trigger:i===2&&late?last.id:first.id})
      assert.equal(attempt.claimed,true)
    }
    const prompt=prompts.at(-1)
    if(late){
      assert.doesNotMatch(prompts[0],/藍色紙/)
      assert.match(prompt,/藍色紙/)
    }
    assert.match(prompt,/摺紙船/)
    for(const field of ['PRIVATE_',room,a.me.id,b.me.id,c.me.id,key,epoch,'另一組的問題'])assert(!prompt.includes(field),'private or unrelated content')
    if(book){
      assert.match(prompt,/週六在美術室/)
      assert.match(prompt,/手作社的旗子是淺紫色/)
      assert.doesNotMatch(prompt,/向日葵/)
    }
    if(mode==='twin'){
      assert.doesNotMatch(prompt,/怎麼叫我/)
      assert.match(rows[0].body,/摺船/)
    }
    if(grouped){
      assert.match(prompt,/怎麼叫我/)
      assert(prompt.includes(tie))
      assert(rows[0].body.includes(tie))
      if(mode==='several')assert.match(prompt,/晨霧/)
    }
    assert(a.joins>0)
    assert.equal(a.errors,0)
    console.log('✓ Consented message IDs, correct speaker, invitation and checked copy')
  }finally{
    go()
    release()
    for(const browser of running)await browser.close()
  }
}
if(live)await withLocalEdge(run)
else await run()
