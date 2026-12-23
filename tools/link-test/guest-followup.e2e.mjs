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
const late=['late','prefill','buffered','noOutput','drain','lateOwner','lateMore','lateAbort','lateRecall','lateRevoke','lateFail','lateGone'].includes(mode),book=mode==='book'
const streamChunks=process.env.LOCAL_STREAM==='1'
const invite=['inviter','inviterSelf','inviterPeer','inviterHost','inviterOtherHost','inviterSame'].includes(mode)
const split=['nameSplit','nameReverse'].includes(mode)
const naming=split||['name','nameOwner','nameMore','nameTopic','nameNone'].includes(mode)
const stopDuring=['noOutput','lateRecall','lateRevoke','lateFail','lateGone'].includes(mode)
assert.ok(!live||!late||mode==='late','Controlled drain tests use a counting adapter')
const name='阿澄',key='followup-seat',charId='test_sail'
assert(late||naming||invite||['peer','owner','several','recall','revoke','elsewhere','twin','late','initialGone','solo','book','again','overlap','concurrent'].includes(mode))

async function run(lab){
  const a=await account(invite && mode!=='inviterSame'?'小麥':'小文'),b=await account('小文'),c=await account('小文')
  const host=mode==='inviterOtherHost'?b:a,guests=host===a?[b,c]:[a,c]
  for(const account of guests){
    await host.rpc('request',{p_code:account.me.code})
    const list=await account.rpc('requests')
    await account.rpc('respond',{p_id:list.incoming[0].id,p_accept:true})
  }
  const {room}=await host.rpc('group_create',{p_name:'三個人的手作社',p_ids:guests.map(u=>u.me.id)})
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
  const infer=lab?.infer,spans=[]
  if(live&&late)lab.infer=async(body,signal,onChunk)=>{
    const stats={start:Date.now(),first:null,stop:null,ms:null}
    spans.push(stats)
    const abort=()=>{stats.stop=Date.now()-stats.start}
    signal.addEventListener('abort',abort,{once:true})
    if(signal.aborted)abort()
    const piece=onChunk&&((data)=>{
      stats.first??=Date.now()-stats.start
      onChunk(data)
    })
    try{return await infer(body,signal,piece)}
    finally{
      stats.ms=Date.now()-stats.start
      signal.removeEventListener('abort',abort)
    }
  }
  let release,go,second=false,waiting=false
  const interrupted=['recall','revoke','initialGone'].includes(mode)
  const again=new Promise(r=>go=r)
  const gate=new Promise(r=>release=r)
  let first
  try{
    p.on('request',r=>{
      if(r.method()==='POST' && r.url().endsWith('/rpc/warmth_link_send_checked'))posts.push(r.postDataJSON())
    })
    const user=['owner','lateOwner','nameOwner','inviterSelf'].includes(mode)?a:b
    const secondAsk=['again','overlap','concurrent'].includes(mode)
    const tie=secondAsk?'文仔':user===a?'文姐':'阿文'
    await p.evaluate(async ({room,key,name,charId,id,second,live,tie,late,mode})=>{
      const e=YWVecMemApp,{db}=e,now=Date.now()
      db.setSetting('yw:initMode','none')
      db.setSetting('angel:sim',false)
      const data={persona:'喜歡摺紙船的手作社美術組員，口吻簡短。',relation:'PRIVATE_RELATION',speech:{length:'short',notes:'PRIVATE_TONE'},proactiveOff:true}
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",charId,name,JSON.stringify(data),now,now)
      const cast=WarmthGuests.roomPeers(await WarmthLink.room(room))
      const ties=Object.fromEntries(cast.filter(x=>!x.bot).map(x=>[x.key,x.me?'帶你入社的搭檔，叫「文姐」':x.id===second?'新同學，叫「阿文」':'鄰班同學，叫「文仔」']))
      if(mode==='nameNone')for(const x of cast)if(x.id===second)delete ties[x.key]
      const cfg={charId,key,name,every:false,away:false}
      if(!WarmthGuests.localProfile(id,room,cfg,{wpm:0,style:'用繁體中文。',ties}))throw Error('no local profile')
      localStorage.setItem('warmth.link.guest.'+id,JSON.stringify({[room]:cfg}))
      window.generations=[]
      if(!live)e.llm.get=()=>({name:'local-inference-counter',stream:async (r,onText)=>{
        generations.push([r.system,...r.messages.map(x=>x.content)].join('\n'))
        if(late&&generations.length===1){
          window.firstAborted=false
          r.signal.addEventListener('abort',()=>{window.firstAborted=true},{once:true})
          window.startOutput=()=>onText?.('準')
          onText?.(' ')
          if(!['prefill','buffered','noOutput'].includes(mode))startOutput()
          await new Promise(resolve=>{window.finishFirst=resolve})
          if(mode==='lateAbort')throw new DOMException('Stopped','AbortError')
          if(mode==='lateFail')throw Error('provider refused')
          if(mode==='noOutput')throw Error('upstream_timeout')
          if(mode==='drain')return '絕對不能送出的舊稿。'
        }
        if(mode.startsWith('inviter'))return mode==='inviterSame'?'是小文帶我來的。':'是小麥帶我來的。'
        if(['nameTopic','nameSplit','nameReverse'].includes(mode))return tie+'，南門集合。'
        return /怎麼叫我/.test(generations.at(-1))?tie:'我喜歡用藍紙摺船。'
      }})
      await WarmthGuests.sync()
    },{room,key,name,charId,id:a.me.id,second:b.me.id,live,tie,late,mode})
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
    if(naming||invite){
      // The authorized earlier turns are unrelated to the direct question.
      // For ambiguous inviters the entire context should still be retained.
      for(let i=1;i<=6;i++)await say(i%2?c:a,'社團輪值第'+i+'組，聯展集合地點在南門，請把週末的器材清單帶去簽到處。')
    }
    const direct=invite||naming&&!split&&mode!=='nameMore'
    const identity=['inviterSelf','inviterPeer'].includes(mode)?'阿澄，我是你的邀請人嗎？':
      ['inviterHost','inviterOtherHost'].includes(mode)?'阿澄，群主是你的主人嗎？':'阿澄，誰帶你來的？'
    first=await directed(a,invite?identity:split?(mode==='nameSplit'?'阿澄，輪值在哪？':'阿澄，你平常怎麼叫我？'):direct?(mode==='nameTopic'?'阿澄，輪值在哪？你平常怎麼叫我？':'阿澄，你平常怎麼叫我？'):'阿澄，週六手作社要摺紙船。')
    await until(()=>waiting||errors.length>0)
    if(errors.length)throw errors[0]
    let last=first,invitation=first
    if(mode==='several')last=await say(user,'紙船的名字是晨霧。')
    if(secondAsk){
      invitation=await c.rpc('direct_guest',{...args,p_owner:a.me.id,p_key:key,p_body:'也問我一下，你平常怎麼叫我？',p_epoch:epoch,p_client_id:randomUUID()})
      last=mode==='overlap'?await say(c,'補充一下，你平常怎麼叫我？'):invitation
      await arrived(last)
    }else if(mode!=='solo'&&!direct){
      last=mode==='elsewhere'?await directed(c,'給另一組的問題。'):await say(mode==='twin'?c:user,mode==='nameReverse'?'補充一下，輪值在哪？':'補充一下，你平常怎麼叫我？')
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
      if(live){
        await until(async()=>await count()===1,30000)
        await p.waitForTimeout(1500)
      }else await p.waitForFunction(()=>!!window.finishFirst)
      assert.equal(await count(),1)
      last=await say(user,'藍色紙，還有你平常怎麼叫我？')
      await arrived(last)
      if(!live){
        if(['prefill','buffered','noOutput'].includes(mode)){
          assert.equal(await p.evaluate(()=>firstAborted),false)
          assert.equal(claims.length,2)
          if(mode==='prefill')await p.evaluate(()=>startOutput())
        }
        if(mode!=='buffered'&&mode!=='noOutput')await p.waitForFunction(()=>firstAborted,null,{timeout:4000})
        if(mode==='lateMore'){
          last=await say(user,'摺紙船也要寫名字，你平常怎麼叫我？')
          await arrived(last)
        }
        if(mode==='lateRevoke')await c.rpc('ai',{...args,p_consent:false,p_expected:epoch})
        if(['lateRecall','lateGone'].includes(mode)){
          await user.rpc('recall',{p_id:mode==='lateGone'?first.id:last.id})
        }
        if(stopDuring&&!['lateFail','noOutput'].includes(mode))await p.waitForFunction(([room,charId,epoch,id,mode])=>{
          const current=WarmthGuests.roomContext(room,charId,epoch,[])
          return mode==='lateRevoke'?!current:!!current&&current.authors[id]===undefined
        },[room,charId,epoch,mode==='lateGone'?first.id:last.id,mode],{timeout:15000})
        assert.equal(await count(),1,'still draining the old stream')
        assert.equal(claims.length,2)
        assert.equal(posts.length,0)
        await p.evaluate(()=>finishFirst())
        if(stopDuring){
          await p.waitForFunction(room=>!WarmthGuests.typing(room),room)
          assert.equal(await count(),1)
          assert.equal(posts.length,0)
          assert.equal((await read()).length,0)
          assert.equal(errors.length,0)
          assert.equal(a.errors,0)
          console.log('✓',mode,'during stream cancellation. No new generation or post')
          return
        }
      }
    }
    // A buffered local provider needs two full reads. Give the test
    // room for both 60 s provider windows, without changing any deadlines
    // in the running app or the edge service.
    await until(async()=>posts.length>0||errors.length>0,live?(late?141000:93000):18000)
    if(errors.length)throw errors[0]
    await until(async()=>(await read()).length>0)
    const rows=await read(),elapsed=Date.now()-start
    const prompts=live?lab.requests.map(x=>JSON.stringify(x.messages)):await p.evaluate(()=>generations)
    const grouped=!direct&&mode!=='solo'&&mode!=='twin'&&mode!=='elsewhere',fresh=grouped||mode==='twin'
    console.log('Turn',mode,live?'local model':'counting adapter',{reads:claims.length,models:prompts.length,writes:posts.length,elapsed})
    assert.equal(prompts.length,late?2:1)
    assert.equal(claims.length,late?3:fresh&&mode!=='concurrent'?2:1)
    if(live&&late){
      const [old,current]=spans
      if(streamChunks){
        assert(old.first!=null&&current.first!=null,'both providers started output')
        assert(current.start>=old.start+old.first,'do not overlap prompt evaluation')
        assert(old.stop!==null||lab.answers.length===2)
      }else{
        assert.equal(lab.answers.length,2,'a buffered model produced both complete answers')
        assert(current.start>=old.start+old.ms,'the first request finished before the next one')
      }
    }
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
    if(invite){
      const usable=mode!=='inviterSame'
      assert(prompt.includes(identity))
      assert.equal(prompt.includes('聯展集合地點'),!usable,'skip old turns only after a match')
      assert.equal(prompt.includes('只說這個名字和這件事'),usable)
      if(usable){
        assert.doesNotMatch(prompt,/鄰班同學|文仔/)
        if(mode==='inviterSelf')assert.match(prompt,/這位發言人就是帶你來的人/)
        else assert.match(prompt,/新同學/)
        if(mode==='inviterHost')assert.match(prompt,/群主就是帶你來的人/)
        if(mode==='inviterOtherHost')assert.match(prompt,/群主並非帶你來的人/)
        if(mode==='inviterPeer')assert.match(prompt,/這位發言人並非帶你來的人/)
        assert.match(rows[0].body,/小麥/)
      }
      console.log('Inviter prompt characters',Array.from(prompt).length,live?rows[0].body:'')
    }
    if(naming){
      const focused=mode==='name'||mode==='nameOwner'
      assert.match(prompt,/怎麼叫我/)
      assert.ok(prompt.includes('聯展集合地點')!==focused,'only an isolated verified address question omits unrelated history')
      if(focused){
        assert.doesNotMatch(prompt,/鄰班同學|文仔/)
        assert.ok(!prompt.includes(user===a?'阿文':'文姐'))
        assert(prompt.includes(tie))
        assert(rows[0].body.includes(tie))
      }
      if(split){
        assert.match(prompt,/連續問的兩句/)
        for(const phrase of ['輪值在哪？','你平常怎麼叫我？'])assert.equal(prompt.split(phrase).length,2)
      }
      if(split||mode==='nameTopic'){
        assert.match(prompt,/直接回答另一個問題/)
        assert.equal(prompt.split('聯展集合地點').length,2)
        for(let i=1;i<=6;i++)assert.ok(prompt.includes('輪值第'+i+'組'))
        assert.doesNotMatch(prompt,/只答這個稱呼/)
        // Fixed synthetic dialogue only. Include the model's output in a
        // failing assertion so the exact repetition can be reproduced.
        assert.equal(rows[0].body.split(tie).length,2,'verified form of address once '+
          JSON.stringify([live?lab.answers.at(-1):null,rows[0].body]).slice(0,300))
        assert.match(rows[0].body,/南[門门]/u)
        assert.doesNotMatch(rows[0].body,/文姐|文仔/u)
      }
      if(mode==='nameNone')assert(!prompt.includes('阿文'))
      if(mode==='nameMore')assert(prompt.includes('週六手作社'))
      console.log('Name prompt characters',Array.from(prompt).length)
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
    if(live&&late){
      lab.infer=infer
      console.log('Local request timings in ms',JSON.stringify(spans.map(s=>({...s,start:s.start-spans[0].start}))))
    }
    go()
    release()
    for(const browser of running)await browser.close()
  }
}
if(live)await withLocalEdge(run,{cancellable:late,streamChunks})
else await run()
