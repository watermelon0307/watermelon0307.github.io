// Isolated Auth + Realtime + PostgREST + PostgreSQL. The network proxy
// only delays or loses an actual HTTP response, never inserts a receipt.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {account,openPeer,running} from './isolated.mjs'
import {until} from '../casebook-test/web.mjs'
import {withLocalEdge} from '../casebook-test/loopback.mjs'

const base=process.env.LOCAL_SUPABASE_URL
assert.match(base||'',/^http:\/\/127\.0\.0\.1:\d+$/)
const mode=process.env.PRACTICE_MODE||'early',live=process.env.LOCAL_GENERATION==='1'
assert(['early','lost','before','withdraw','baseline','double'].includes(mode))
assert(!live||mode==='early')
const key='paper-star',charId='test-paper-star',name='阿澄'
async function run(lab){
  const a=await account('小文'),b=await account('小文'),c=await account('小文')
  for(const person of [b,c]){
    await a.rpc('request',{p_code:person.me.code})
    const list=await person.rpc('requests')
    await person.rpc('respond',{p_id:list.incoming[0].id,p_accept:true})
  }
  const {room}=await a.rpc('group_create',{p_name:'手作社',p_ids:[b.me.id,c.me.id]})
  const args={p_room:room}
  for(const person of [a,c])await person.rpc('guest_set',{...args,p_key:key,p_name:name})
  const {epoch}=await a.rpc('ai',args)
  for(const person of [a,b,c])await person.rpc('ai',{...args,p_expected:epoch,p_consent:true})
  const p=await openPeer(a,Number(process.env.DIRECT_WIDTH||390),{exactViewport:true})
  let release,finished=false,held=false,cut=false,confirmedAt=0,go
  let responses=0,claims=0
  const pending=new Promise(resolve=>release=resolve),errors=[],posts=[]
  const resume=new Promise(resolve=>go=resolve)
  try{
    await p.evaluate(async({id,friend,room,key,name,charId,live})=>{
      const app=YWVecMemApp,{db}=app,now=Date.now()
      db.setSetting('yw:initMode','none')
      db.setSetting('angel:sim',false)
      const data={persona:'手作社的美術組員，喜歡摺紙船，口吻簡短。',proactiveOff:true}
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
        charId,name,JSON.stringify(data),now,now)
      const seats=WarmthGuests.roomPeers(await WarmthLink.room(room))
      const ties=Object.fromEntries(seats.filter(x=>!x.bot).map(x=>[x.key,x.me?'搭檔，叫「文姐」':
        x.id===friend?'新同學，叫「阿文」':'鄰班同學，叫「文仔」']))
      const cfg={charId,key,name,every:false,away:false}
      if(!WarmthGuests.localProfile(id,room,cfg,{ties,wpm:0,style:'用繁體中文。'}))throw Error('no guest profile')
      localStorage.setItem('warmth.link.guest.'+id,JSON.stringify({[room]:cfg}))
      window.counters={generated:0,sent:[],typing:[]}
      for(const event of ['sent','typing'])addEventListener('warmth:guest-'+event,e=>{
        if(e.detail.room===room)counters[event].push(event==='sent'?e.detail.msg.id:!!e.detail.name)
      })
      if(!live)app.llm.get=()=>({name:'local-inference-counter',stream:async ()=>++counters.generated===1?'阿文':'文姐'})
      await WarmthGuests.sync()
    },{id:a.me.id,friend:b.me.id,room,key,name,charId,live})
    const identity=[room,a.me.id,key]
    const context=()=>p.evaluate(([r,c,e])=>!!WarmthGuests.roomContext(r,c,e,[])?.key,[room,charId,epoch])
    await until(context,18000)
    const info=()=>p.evaluate(args=>({pace:WarmthGuests.pace(...args),...counters}),identity)
    const ask=actor=>actor.rpc('direct_guest',{...args,p_owner:a.me.id,p_key:key,p_body:'阿澄，你平常怎麼叫我？',
      p_epoch:epoch,p_client_id:randomUUID()})
    p.on('request',r=>{
      if(r.method()==='POST'&&r.url().endsWith('/rpc/warmth_link_begin_turn'))claims++
    })
    if(mode==='withdraw')await p.route(base+'/rest/v1/rpc/warmth_link_messages',async route=>{
      if(cut&&route.request().method()==='POST')await resume
      await route.continue().catch(()=>{})
    })
    await p.route(base+'/rest/v1/rpc/warmth_link_send_checked',async route=>{
      if(route.request().method()!=='POST')return route.continue()
      const req=route.request().postDataJSON()
      posts.push(req)
      const first=posts.length===1
      if(first&&mode==='before'){
        held=true
        return route.abort('failed')
      }
      try{
        if(first)cut=true
        const server=await route.fetch({timeout:15000,maxRedirects:0})
        assert.equal(server.status(),200)
        const row=await server.json()
        assert.equal(row.cid,req.p_client_id)
        assert.equal(row.room,room)
        assert.equal(row.meta.key,key)
        if(first){
          confirmedAt=Date.now()
          held=true
          if(mode==='lost')return await route.abort('failed')
          await pending
        }
        await route.fulfill({response:server})
        responses++
      }catch(e){errors.push(e);await route.abort().catch(()=>{})}
      finally{if(first)finished=true}
    })
    const first=await ask(b)
    await until(()=>held||errors.length,live?160000:20000)
    if(errors.length)throw errors[0]
    const rows=async()=>(await b.rpc('messages',{...args,p_after:first.id})).messages.filter(x=>x.kind==='bot')
    if(mode==='before'){
      await until(async()=>(await info()).typing.at(-1)===false,7000)
      assert.equal((await rows()).length,0)
    }else if(mode==='withdraw'){
      await c.rpc('ai',{...args,p_expected:epoch,p_consent:false})
      go()
      await until(async()=>!await context(),15000)
      release()
      await until(()=>finished)
      await until(async()=>(await info()).typing.at(-1)===false,15000)
      assert(!await context())
    }else{
      assert.equal((await rows()).length,1)
      if(mode==='baseline'){
        await new Promise(ok=>setTimeout(ok,6500))
        assert.equal((await info()).sent.length,0)
        release()
      }
      await until(async()=>(await info()).sent.length===1,9500)
      const state=await info()
      const delay=Date.now()-confirmedAt
      assert.equal(state.pace.count,1)
      assert.equal(state.typing.at(-1),false)
      assert.equal(responses,mode==='baseline'?1:0)
      const [row]=await rows()
      assert.deepEqual(state.sent,[row.id])
      assert.equal(row.sender,a.me.id)
      assert.match(row.body,/阿文/)
      assert.doesNotMatch(row.body,/文姐|文仔|主人|PRIVATE/)
      assert.equal(row.cid,posts[0].p_client_id)
      console.log('✓',mode,'ms from server row to observation',delay,'measured receipt',JSON.stringify(state.pace),'response count',responses)
      if(mode==='double'){
        const next=await ask(a)
        await until(async()=>(await info()).generated===2,12000)
        assert.equal(finished,false)
        await until(async()=>(await info()).sent.length===2||errors.length,15000)
        if(errors.length)throw errors[0]
        const result=await rows()
        assert.equal(finished,false)
        assert.equal(result.length,2)
        assert.equal(result[1].body,'文姐')
        assert.equal(posts[1].p_origin,next.id)
        assert.notEqual(posts[0].p_client_id,posts[1].p_client_id)
        const gap=Date.parse(result[1].at)-Date.parse(result[0].at)
        assert(gap>=6000,JSON.stringify({gap}))
        console.log('✓ Two independent prompts while first HTTP response pending. Database gap in ms',gap)
      }
      release()
      await until(()=>finished)
    }
    const current=await info(),n=mode==='double'?2:1
    assert.equal(posts.length,n)
    assert.equal(claims,n)
    assert.equal(live?lab.requests.length:current.generated,n)
    assert.equal(current.sent.length,['withdraw','before'].includes(mode)?0:n)
    assert.equal(current.pace?.count||0,current.sent.length)
    assert.equal((await rows()).length,mode==='before'?0:n)
    assert.equal(a.errors,0)
    assert(a.joins>0)
    assert.equal(errors.length,0)
    console.log('✓',mode,claims,'claims',n,'generations',posts.length,'posts',current.sent.length,'confirmations')
  }finally{
    release()
    go()
    for(const browser of running)await browser.close()
  }
}
if(live)await withLocalEdge(run,{cancellable:true,streamChunks:true})
else await run()
