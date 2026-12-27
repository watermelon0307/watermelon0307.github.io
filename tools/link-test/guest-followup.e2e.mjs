// Local Auth, Realtime and serialized PostgreSQL reads. Delay the
// first response or a cold world book import. The fast pass
// uses a counting inference adapter. LOCAL_GENERATION uses the local LLM.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {account,openPeer,running} from './isolated.mjs'
import {until} from './until.mjs'
import {withLocalEdge} from './loopback.mjs'

const base=process.env.LOCAL_SUPABASE_URL
assert.match(base||'',/^http:\/\/127\.0\.0\.1:\d+$/)
const live=process.env.LOCAL_GENERATION==='1',mode=process.env.PRACTICE_MODE||'peer'
const late=['late','prefill','buffered','waitMore','noOutput','drain','lateOwner','lateMore','lateAbort','lateRecall','lateRevoke','lateFail','lateGone'].includes(mode),book=mode==='book'
const streamChunks=process.env.LOCAL_STREAM==='1'
const compareBrief=mode==='tasteFull'||mode==='tasteBrief'
const taste=compareBrief||['tasteMember','tasteOwner','tasteHistory'].includes(mode)
if(taste)assert(live,'Preference scenarios require a local model')
const pairReask=['roleNameAgain','roleNameOwnerAgain'].includes(mode)
const splitRole=['pairRole','pairRoleReverse','pairRoleOwner','pairRoleWrong','pairRoleHalf'].includes(mode)
const wrongPair=mode==='pairRoleWrong'||mode==='pairRoleHalf'||mode==='roleNameWrong'||mode==='roleNameHalf'
const roleName=splitRole||pairReask||wrongPair||mode==='roleNameReverse'||mode==='roleName'||mode==='roleNameOwner'
const bond=roleName||['bond','bondOwner','bondStory','bondNone'].includes(mode)
const invite=['inviter','inviterSelf','inviterPeer','inviterHost','inviterOtherHost','inviterSame'].includes(mode)
const both=['both','bothOwner','bothWrongTime','bothCalendar','bothWrongWeek'].includes(mode)
const filtered=mode==='wrongWeekday'||mode==='afterCancel'||['bothWrongTime','bothCalendar','bothWrongWeek'].includes(mode)
const weekday=both||filtered||['weekday','weekdayOwner','weekdayCancel','calledOff'].includes(mode)
assert(!(filtered||wrongPair)||!live,'conflicting output is a test-only model case')
const clock=weekday||['clock','clockOwner','clockCancel'].includes(mode)
const burst=mode==='burst'
const split=['nameSplit','nameReverse'].includes(mode)
const asksName=mode==='name'||mode==='nameOwner'
const reask=pairReask||['reask','reaskOwner','reaskRole','reaskOther','reaskMore','reaskBaseline'].includes(mode)
const timed=reask||clock||late||invite||bond||taste||asksName
const naming=split||['name','nameOwner','nameMore','nameTopic','nameNone'].includes(mode)
const stopDuring=['noOutput','lateRecall','lateRevoke','lateFail','lateGone'].includes(mode)
assert.ok(!live||!late||mode==='late','Controlled drain tests use a counting adapter')
const name='阿澄',key='followup-seat',charId='test_sail'
assert(reask||clock||taste||late||naming||invite||bond||burst||['peer','owner','several','recall','revoke','elsewhere','twin','late','initialGone','solo','book','again','overlap','concurrent'].includes(mode))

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
  // Before the watcher opens, a different member addresses the role.
  // Both seats have the same display name, as do both invited characters.
  const source=reask?await c.rpc('direct_guest',{...args,p_owner:mode==='reaskOther'?c.me.id:a.me.id,
    p_key:key,p_epoch:epoch,p_body:pairReask?'阿澄，你平常怎麼叫我？我們是什麼關係？':mode==='reaskRole'?'阿澄，我們是什麼關係？':'阿澄，你平常怎麼叫我？',
    p_client_id:randomUUID()}):null
  const p=await openPeer(a,Number(process.env.DIRECT_WIDTH||390),{exactViewport:true})
  const posts=[],claims=[],errors=[]
  const infer=lab?.infer,spans=[]
  if(live&&timed)lab.infer=async(body,signal,onChunk)=>{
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
    const user=['owner','lateOwner','clockOwner','weekdayOwner','bothOwner','reaskOwner','nameOwner','inviterSelf','bondOwner','pairRoleOwner','roleNameOwner','roleNameOwnerAgain','tasteOwner'].includes(mode)?a:b
    const secondAsk=['again','overlap','concurrent'].includes(mode)
    const tie=secondAsk?'文仔':user===a?'文姐':'阿文'
    await p.evaluate(async ({room,key,name,charId,id,second,live,tie,late,mode})=>{
      const e=YWVecMemApp,{db}=e,now=Date.now()
      db.setSetting('yw:initMode','none')
      db.setSetting('angel:sim',false)
      const data={persona:'喜歡摺紙船的手作社美術組員，口吻簡短。',relation:'PRIVATE_RELATION',speech:{length:'short',notes:'PRIVATE_TONE'},proactiveOff:true}
      if(mode==='tasteFull'||mode==='tasteBrief')data.persona=[
        '阿澄是手作社的美術組員，最喜歡摺紙船。口吻簡短，喜歡用紙張來打比方。',
        '從小住在燈塔旁的藍色小屋，每年夏天會去圖書館旁邊的教室教新生摺紙。',
        '第一次去手作社是在春天，繞過開滿杜鵑花的操場，在木頭樓梯轉角看見社團的招募海報。',
        '推開門，前輩遞來一張有金色波紋的方形色紙，從此學會了怎麼讓船底立起來。',
        '社團的工作桌就在窗邊，習慣把工具按照長短排成一列，把裁下的紙條收進小盒子。',
        '做完一件作品就拍張照片，寫下日期，記在藍色封面的筆記本。最愛在船帆上寫天氣。',
        '初次聊天會有些害羞，說起手作就開朗起來。遇到自己不知道的事情會直接說還沒學過。',
        '對手作社的夥伴很熱心，總是把花紋最美的紙片留給第一次來參加體驗的人。'
      ].join('')
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",charId,name,JSON.stringify(data),now,now)
      const cast=WarmthGuests.roomPeers(await WarmthLink.room(room))
      const ties=Object.fromEntries(cast.filter(x=>!x.bot).map(x=>[x.key,x.me?'帶你入社的搭檔，叫「文姐」':x.id===second?'新同學，叫「阿文」':'鄰班同學，叫「文仔」']))
      if(mode==='bondOwner'||mode==='pairRoleOwner'||mode==='roleNameOwner'||mode==='roleNameOwnerAgain')for(const x of cast)if(x.me)ties[x.key]='搭檔，叫「文姐」'
      if(mode==='bondStory')for(const x of cast)if(x.id===second)ties[x.key]='去年一起畫過月臺的同學，叫「阿文」'
      if(mode==='bondNone'||mode==='nameNone')for(const x of cast)if(x.id===second)delete ties[x.key]
      const cfg={charId,key,name,every:false,away:false}
      const brief=mode==='tasteBrief'?{brief:'阿澄是手作社美術組員，最喜歡摺紙船。話少，常用紙張來打比方。'}:{}
      if(mode==='tasteBrief'&&!WarmthGuests.localProfile(id,room+'-elsewhere',cfg,{brief:'只在別群分享的紫藤花'}))throw Error('no alternate role')
      if(!WarmthGuests.localProfile(id,room,cfg,{...brief,wpm:mode==='waitMore'?60:0,style:'用繁體中文。',ties}))throw Error('no local profile')
      localStorage.setItem('warmth.link.guest.'+id,JSON.stringify({[room]:cfg}))
      window.generations=[]
      window.lastGuestAlert=null
      addEventListener('warmth:guest-note',e=>{
        if(e.detail.room===room)window.lastGuestAlert=/略過/.test(e.detail.text)?'filtered':'unavailable'
      })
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
          if(mode==='waitMore'){
            window.finishedDraft=true
            return tie+'，我們先把紙折成兩個三角形吧，我很喜歡在上面畫幾隻海鳥，再寫上日期。'
          }
        }
        if(mode==='waitMore')return tie+'，明天一起帶藍色紙船。'
        if(mode==='reaskRole')return '我們是新同學呀。'
        if(mode==='reaskMore')return tie+'，南門集合。'
        if(mode.startsWith('reask'))return tie+'。'
        if(mode==='clock'||mode==='clockOwner')return tie+'，19:30。'
        if(mode==='bothWrongTime')return tie+'，下週五21:00集合。'
        if(mode==='bothCalendar')return tie+'，下週五19:30，我已更新行事曆。'
        if(mode==='bothWrongWeek')return tie+'，本週五19:30集合。'
        if(mode==='both'||mode==='bothOwner')return tie+'，下週五19:30集合。'
        if(mode==='wrongWeekday')return tie+'，週四集合。'
        if(mode==='afterCancel')return tie+'，週三集合。'
        if(mode==='weekday'||mode==='weekdayOwner')return tie+'，星期三。'
        if(mode==='clockCancel'||mode==='weekdayCancel'||mode==='calledOff')return '你說取消了。'
        if(mode==='roleNameOwnerAgain')return '文姐，我們是搭檔。'
        if(mode==='pairRoleReverse'||mode==='roleNameAgain'||mode==='roleNameReverse')return '我們是新同學，阿文。'
        if(mode==='pairRole'||mode==='roleName')return '阿文，我們是新同學啊。'
        if(mode==='pairRoleOwner'||mode==='roleNameOwner')return '我們是搭檔，文姐。'
        if(mode==='pairRoleWrong'||mode==='roleNameWrong')return '阿文，我們是搭檔。'
        if(mode==='pairRoleHalf'||mode==='roleNameHalf')return '我們是新同學。'
        if(mode==='bondOwner')return '我們是搭檔啊。'
        if(mode==='bond')return '阿文，我們是新同學呀。'
        if(mode==='bondNone')return '今天才在社團裡認識呢。'
        if(mode==='bondStory')return '我們在社團裡畫過月臺。'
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
    const directed=(to,body,reply)=>user.rpc('direct_guest',{...args,p_reply:reply,p_owner:to.me.id,p_key:key,p_body:body,p_epoch:epoch,p_client_id:randomUUID()})
    const say=(u,p_body)=>u.rpc('send',{...args,p_kind:'text',p_body,p_client_id:randomUUID()})
    const read=async()=> (await user.rpc('messages',{...args,p_after:first.id})).messages.filter(x=>x.kind==='bot')
    const arrived=m=>p.waitForFunction(([r,c,e,id])=>Number.isInteger(WarmthGuests.roomContext(r,c,e,[])?.authors[id]),[room,charId,epoch,m.id],{timeout:18000})
    if(reask||clock||naming||invite||bond||mode==='tasteHistory'){
      // The authorized earlier turns are unrelated to the direct question.
      // For ambiguous inviters the entire context should still be retained.
      for(let i=1;i<=6;i++)await say(i%2?c:a,'社團輪值第'+i+'組，聯展集合地點在南門，請把週末的器材清單帶去簽到處。')
    }
    const burstLines=[
      [a,['手作社今天開門','我要去南門','那裡有材料攤位']],
      [b,['我本來約在東門','東門正在施工','我改在北門等']],
      [c,['車站人很多','我等一下去書店','我在書店等你們']]
    ]
    if(burst){
      for(const [writer,parts] of burstLines){
        let last
        for(const part of parts)last=await say(writer,part)
        await arrived(last)
      }
    }
    if(clock){
      await say(user,both?'我改到週一17:20集合。':weekday?'我改到週一集合。':'我改到17:20集合。')
      await say(user===a?b:a,both?'我改到週二18:10集合。':weekday?'我改到週二集合。':'我改到18:10集合。')
      await say(user,both?'我改成 下週五晚上七點半 集合。':weekday?'我改成 週三 集合。':'我改成 19:30 集合。')
      if(mode==='calledOff'||mode==='afterCancel')await say(user,'我取消集合了。')
      if(mode==='clockCancel'||mode==='weekdayCancel')await say(user,'我先取消了。')
      await arrived(await say(c,both?'我改成下週五21:00集合。':weekday?'我改成週四集合。':'我改成21:00集合。'))
    }
    const direct=reask||clock||taste||bond&&!splitRole||burst||invite||naming&&!split&&mode!=='nameMore'
    const identity=['inviterSelf','inviterPeer'].includes(mode)?'阿澄，我是你的邀請人嗎？':
      ['inviterHost','inviterOtherHost'].includes(mode)?'阿澄，群主是你的主人嗎？':'阿澄，誰帶你來的？'
    first=reask?await directed(a,mode==='reaskMore'?'阿澄，那我呢？輪值在哪裡？':'阿澄，那我呢？',source.id):await directed(a,both?'阿澄，我剛才改成哪天幾點集合？':weekday?'阿澄，我剛才改成星期幾集合？':clock?'阿澄，我剛才改成幾點集合？':taste?'阿澄，你最喜歡摺什麼？':
      splitRole?(mode==='pairRoleReverse'?'阿澄，我們是什麼關係？':'阿澄，你平常怎麼叫我？'):
      mode==='roleNameReverse'?'阿澄，你平常怎麼叫我？我們是什麼關係？':roleName?'阿澄，我們是什麼關係？你平常怎麼叫我？':bond?'阿澄，我們是什麼關係？':burst?'阿澄，我剛才改在哪裡等？請只回答地點。':invite?identity:split?(mode==='nameSplit'?'阿澄，輪值在哪？':'阿澄，你平常怎麼叫我？'):direct?(mode==='nameTopic'?'阿澄，輪值在哪？你平常怎麼叫我？':'阿澄，你平常怎麼叫我？'):'阿澄，週六手作社要摺紙船。')
    await until(()=>waiting||errors.length>0)
    if(errors.length)throw errors[0]
    let last=first,invitation=first
    if(mode==='several')last=await say(user,'紙船的名字是晨霧。')
    if(secondAsk){
      invitation=await c.rpc('direct_guest',{...args,p_owner:a.me.id,p_key:key,p_body:'也問我一下，你平常怎麼叫我？',p_epoch:epoch,p_client_id:randomUUID()})
      last=mode==='overlap'?await say(c,'補充一下，你平常怎麼叫我？'):invitation
      await arrived(last)
    }else if(splitRole){
      last=await say(user,mode==='pairRoleReverse'?'補充一下，你平常怎麼叫我？':'還有，我們是什麼關係？')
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
      if(mode==='waitMore'){
        // Let the first complete draft enter the real typing timer first.
        await p.evaluate(()=>finishFirst())
        await p.waitForFunction(()=>window.finishedDraft)
        await p.waitForTimeout(920)
        assert.equal(posts.length,0)
      }
      last=await say(user,'藍色紙，還有你平常怎麼叫我？')
      await arrived(last)
      if(!live&&mode!=='waitMore'){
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
    if(filtered||wrongPair){
      await p.waitForFunction(room=>lastGuestAlert==='filtered'&&!WarmthGuests.typing(room),room,{timeout:18000})
      const prompts=await p.evaluate(()=>generations)
      assert.equal(prompts.length,1)
      assert.equal(claims.length,splitRole?2:1)
      if(splitRole)assert.equal(claims.at(-1).lines.at(-1),last.id)
      assert.equal(posts.length,0)
      assert.equal((await read()).length,0)
      assert.equal(a.errors,0)
      assert.deepEqual(errors,[])
      if(wrongPair){
        assert.match(prompts[0],/提問者：阿文。關係：新同學/)
        assert.doesNotMatch(prompts[0],/怎麼叫我/)
        assert.doesNotMatch(prompts[0],/聯展集合地點|文姐|搭檔/)
      }
      assert.equal(prompts[0].includes('我取消集合了。'),mode==='afterCancel')
      assert.equal(prompts[0].includes('我改成 週三 集合。'),mode==='wrongWeekday')
      assert.equal(prompts[0].includes('我改成 下週五晚上七點半 集合。'),both)
      assert.doesNotMatch(prompts[0],/我改到週一|我改到週二|我改成週四|17:20|18:10|21:00/u)
      console.log('✓',mode,'one model call, no retry, no post, no row in the authorized transcript')
      return
    }
    // A buffered local provider needs two full reads. Give the test
    // room for both 60 s provider windows, without changing any deadlines
    // in the running app or the edge service.
    try{
      await until(async()=>posts.length>0||errors.length>0||live&&(reask||clock||bond||taste||asksName)&&
        await p.evaluate(()=>lastGuestAlert==='filtered'),live?(late?141000:93000):18000)
    }catch(error){
      console.log('Pending turn',JSON.stringify({
        elapsed:Date.now()-start,reads:claims.length,sent:posts.length,
        ...await p.evaluate(room=>({alert:lastGuestAlert,writing:!!WarmthGuests.typing(room),
          visible:!document.hidden}),room)
      }))
      throw error
    }
    if(errors.length)throw errors[0]
    if(live&&(reask||clock||bond||taste||asksName)&&!posts.length)assert.fail('The room did not receive the local rehearsal: '+JSON.stringify(lab.answers.at(-1)).slice(0,220))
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
    if(reask){
      assert.equal(first.reply,source.id)
      const narrow=!['reaskBaseline','reaskOther','reaskMore'].includes(mode)
      if(pairReask){
        assert.equal(first.body,'阿澄，那我呢？')
        assert.match(prompt,/對方詢問你們的關係和稱呼/)
        assert.doesNotMatch(prompt,/那我呢|怎麼叫我/)
      }else assert.match(prompt,/那我呢/)
      assert.match(prompt,/用繁體中文/)
      assert.match(prompt,/一律全年齡/)
      assert.equal(prompt.includes('聯展集合地點'),!narrow)
      assert.ok(prompt.includes(tie))
      if(narrow){
        assert.doesNotMatch(prompt,/文仔|鄰班同學/)
        assert(!prompt.includes(user===a?'阿文':'文姐'))
        if(pairReask){
          assert.ok(rows[0].body.includes(tie))
          assert.equal(user===a,/搭[檔档]/.test(rows[0].body))
          assert.equal(user!==a,/新同[學学]/.test(rows[0].body))
        }else if(mode==='reaskRole'){
          assert.match(prompt,/親口說你們的關係/)
          assert.match(rows[0].body,/新同[學学]/)
        }else{
          assert.match(prompt,/只答這個稱呼一次/)
          assert(rows[0].body.includes(tie))
        }
      }else if(mode==='reaskBaseline')assert.match(prompt,/文仔/)
      console.log('Reasked prompt characters',Array.from(prompt).length,live?rows[0].body:'')
    }
    if(clock){
      const narrow=mode!=='clockCancel'&&mode!=='weekdayCancel'
      assert.equal(prompt.includes('用你的語氣回答對方剛改的時間'),narrow&&mode!=='calledOff')
      assert.equal(prompt.includes('用你的語氣回應這次取消'),mode==='calledOff')
      assert.equal(prompt.split(both?'我改成 下週五晚上七點半 集合。':weekday?'我改成 週三 集合。':'我改成 19:30 集合。').length,mode==='calledOff'?1:2)
      if(mode==='calledOff'){
        assert(prompt.includes('我取消集合了。'))
        assert.match(rows[0].body,/取消/)
      }
      const distractions=both?['17:20','18:10','21:00','週二','週一']:weekday?['週一','週二','週四']:['17:20','18:10','21:00']
      for(const s of [...distractions,'聯展集合地點','我先取消了。'])assert.equal(prompt.includes(s),!narrow,s)
      assert(prompt.includes(tie))
      assert.match(prompt,/一律全年齡/)
      if(narrow&&mode!=='calledOff'){
        assert.match(rows[0].body,both?/下(?:[週周]|星期|[禮礼]拜)五.*(?:19[:：]30|晚上七[點点]半)/:weekday?/(?:[週周]|星期|[禮礼]拜)三/:/19[:：]30|晚上七[點点]半/)
        assert.doesNotMatch(rows[0].body,/17:20|18:10|21:00|文仔|週[一二四]/)
        assert(!rows[0].body.includes(user===a?'阿文':'文姐'))
      }
      if(narrow){
        assert(prompt.includes('對方先說「'))
        assert(!prompt.includes(user===a?'阿文':'文姐'))
        assert.doesNotMatch(prompt,/是AI，由|文仔|私人備註/)
      }
      console.log('Meeting prompt characters',Array.from(prompt).length,live?rows[0].body:'')
    }
    if(burst){
      let last=-1
      for(const [,parts] of burstLines){
        const group='（連發3則）'+parts.map(s=>'「'+s+'」').join('')
        const index=prompt.indexOf(group)
        assert(index>last,'separate burst by verified speaker '+group)
        last=index
        for(const text of parts)assert.equal(prompt.split(text).length,2)
      }
      assert.equal(prompt.split('（連發3則）').length,4)
      assert.match(prompt,/新同學/)
      assert.match(prompt,/阿文/)
      assert.match(prompt,/帶你來的人/)
      if(live){
        assert.match(rows[0].body,/北[門门]/)
        assert.doesNotMatch(rows[0].body,/南[門门]|東門|东门|書店|书店|文姐|文仔/)
      }
      console.log('Three people with the same display name, nine lines kept in order.',live?rows[0].body:'')
    }
    if(taste){
      if(compareBrief){
        assert.doesNotMatch(prompt,/紫藤花/)
        assert.equal(prompt.includes('燈塔旁的藍色小屋'),mode==='tasteFull')
        assert.equal(prompt.includes('話少，常用紙張'),mode==='tasteBrief')
        const z=await p.evaluate(args=>WarmthGuests.pace(...args),[room,a.me.id,key])
        assert.equal(z.count,1)
        assert.equal(z.rate,0)
        assert.equal(z.wpm,Math.round(Array.from(rows[0].body.trim()).length*120000/z.total)/10)
        console.log('Measured turn',mode,JSON.stringify(z))
      }
      const compact=mode!=='tasteHistory'
      assert.equal(prompt.includes('聯展集合地點'),!compact)
      assert.equal(prompt.includes('加個小細節'),compact)
      assert.ok(prompt.includes('最喜歡摺什麼'))
      assert.ok(prompt.includes(tie))
      assert.ok(prompt.includes('用繁體中文'))
      if(compact){
        assert.doesNotMatch(prompt,/鄰班同學|文仔/)
        if(mode==='tasteOwner')assert.doesNotMatch(prompt,/新同學|阿文/)
        else assert.match(prompt,/新同學/)
      }
      assert.match(rows[0].body,/[紙纸]船/)
      assert.doesNotMatch(rows[0].body,/主人|邀請人|鄰班|文仔|提示詞|PRIVATE_/)
      console.log('Character preference',mode,'prompt characters',Array.from(prompt).length,'output',rows[0].body)
    }
    if(bond){
      const compact=roleName||mode==='bond'||mode==='bondOwner'
      assert.match(prompt,roleName?/對方詢問你們的關係和稱呼/:/我們是什麼關係/)
      assert.equal(prompt.includes('聯展集合地點'),!compact)
      assert.equal(prompt.includes('親口說你們的關係'),compact&&!roleName)
      if(compact){
        const expected=user===a?'搭檔':'新同學'
        assert.ok(prompt.includes(expected))
        assert.ok(prompt.includes(tie))
        assert.doesNotMatch(prompt,/鄰班同學|文仔|帶你入社/)
        assert(!prompt.includes(user===a?'阿文':'文姐'))
        assert.ok(rows[0].body.replaceAll('学','學').replaceAll('档','檔').includes(expected))
        if(roleName){
          assert.ok(prompt.includes('提問者：'+tie+'。關係：'+expected))
          assert.doesNotMatch(prompt,/怎麼叫我|小文（成員/)
          if(splitRole){
            assert.notEqual(first.id,last.id)
            assert.doesNotMatch(prompt,/還有，|補充一下|我們是什麼關係/)
          }
          assert.ok(rows[0].body.includes(tie))
          assert(!rows[0].body.includes(user===a?'阿文':'文姐'))
          assert.doesNotMatch(rows[0].body,/主人|邀請人|鄰班|文仔|群內約定/)
        }else assert.doesNotMatch(rows[0].body,/主人|邀請人|鄰班|文仔|群內約定|叫|稱呼|喊/)
      }
      if(mode==='bondStory')assert.match(prompt,/一起畫過月臺/)
      if(mode==='bondNone')assert.doesNotMatch(prompt,/新同學|阿文/)
      console.log('Room relation prompt characters',Array.from(prompt).length,live?rows[0].body:'')
    }
    if(invite){
      const usable=mode!=='inviterSame'
      assert(prompt.includes(identity))
      assert.equal(prompt.includes('聯展集合地點'),!usable,'skip old turns only after a match')
      assert.equal(prompt.includes('只報邀請人的名字'),usable)
      if(usable){
        assert.doesNotMatch(prompt,/鄰班同學|文仔/)
        assert.match(prompt,/只報邀請人的名字「小麥」/)
        if(mode==='inviterSelf')assert.match(prompt,/這位發言人就是邀請人/)
        else assert.match(prompt,/新同學/)
        if(mode==='inviterHost')assert.match(prompt,/群主就是邀請人/)
        if(mode==='inviterOtherHost')assert.match(prompt,/群主並非邀請人/)
        if(mode==='inviterPeer')assert.match(prompt,/這位發言人並非邀請人/)
        assert.match(rows[0].body,/小麥/)
      }
      console.log('Inviter prompt characters',Array.from(prompt).length,live?rows[0].body:'')
    }
    if(naming){
      const focused=asksName
      assert.match(prompt,/怎麼叫我/)
      assert.ok(prompt.includes('聯展集合地點')!==focused,'only an isolated verified address question omits unrelated history')
      if(focused){
        assert.doesNotMatch(prompt,/鄰班同學|文仔/)
        assert.ok(!prompt.includes(user===a?'阿文':'文姐'))
        assert(prompt.includes(tie))
        assert(rows[0].body.includes(tie))
        assert.doesNotMatch(rows[0].body,/主人|群主|邀請人|文仔|PRIVATE_/)
        assert(!rows[0].body.includes(user===a?'阿文':'文姐'))
        if(live){
          await p.waitForFunction(args=>WarmthGuests.pace(...args),[room,a.me.id,key],{timeout:8000})
          const z=await p.evaluate(args=>WarmthGuests.pace(...args),[room,a.me.id,key])
          assert.equal(z.count,1)
          assert.equal(z.rate,0)
          assert.equal(z.wpm,Math.round(Array.from(rows[0].body.trim()).length*120000/z.total)/10)
          if(streamChunks)assert(z.first!==null&&z.first<=z.model&&z.model<=z.total)
          console.log('Measured name',mode,JSON.stringify(z),'answer',rows[0].body)
        }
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
      if(splitRole)assert.match(prompt,/對方詢問你們的關係和稱呼/)
      else assert.match(prompt,/怎麼叫我/)
      assert(prompt.includes(tie))
      assert(rows[0].body.includes(tie))
      if(mode==='several')assert.match(prompt,/晨霧/)
    }
    assert(a.joins>0)
    assert.equal(a.errors,0)
    if(roleName||invite||mode==='late'||mode==='waitMore'||mode==='buffered')await checkPace(p,a,b,room,rows[0],epoch)
    console.log('✓ Consented message IDs, correct speaker, invitation and checked copy')
  }finally{
    if(live&&timed){
      lab.infer=infer
      console.log('Local request timings in ms',JSON.stringify(spans.map(s=>({...s,start:s.start-spans[0].start}))))
    }
    go()
    release()
    for(const browser of running)await browser.close()
  }
}
async function checkPace(p,a,b,room,row,epoch){
  const id=a.me.id,identity=[room,id,key]
  const info=()=>p.evaluate(args=>WarmthGuests.pace(...args),identity)
  await p.waitForFunction(args=>WarmthGuests.pace(...args),identity,{timeout:8000})
  const z=await info()
  assert.equal(z.count,1)
  assert.equal(z.median,z.total)
  if(mode==='waitMore'){
    assert.equal(z.rate,60)
    assert.equal(z.revised,true)
    assert.equal(row.body,'阿文，明天一起帶藍色紙船。')
    const goal=Array.from(row.body).length*200
    assert(z.total>=goal)
    console.log('One typing interval in ms',goal,'delivered',z.total)
  }else assert.equal(z.rate,0)
  assert.equal(z.wpm,Math.round(Array.from(row.body.trim()).length*120000/z.total)/10)
  assert.deepEqual(Object.keys(z).sort(),['count','first','median','model','rate','revised','total','wpm'])
  assert(z.first===null||z.first>=0&&z.first<=z.model)
  if(live&&streamChunks)assert.notEqual(z.first,null)
  if(!live)assert.equal(z.first,null)
  console.log('Local sent metrics',JSON.stringify(z))
  const stored=()=>p.evaluate(([r,u,k])=>WarmthGuests.localProfile(u,r,{charId:'test_sail',key:k}),identity)
  const old=await stored()
  await p.evaluate(()=>WarmthOS.nav('Link.html',{}))
  const frame=p.frameLocator('iframe[src*="Link.html"]').last()
  const q=s=>frame.locator(s)
  const shot=async(label,target)=>{
    const dir=process.env.PRACTICE_SHOTS
    if(!dir||!live||!streamChunks||(!roleName&&mode!=='inviterSelf')||process.env.TABLE_WEBKIT)return
    await target.waitFor({state:'visible',timeout:10000})
    await q('#lktoast.on').waitFor({state:'detached',timeout:6500})
    await target.evaluate(async el=>{
      const doc=el.ownerDocument
      await doc.fonts.ready
      el.scrollIntoView({block:'nearest',inline:'nearest'})
      await Promise.allSettled(doc.getAnimations().filter(a=>a.playState==='running'&&
        a.effect?.getComputedTiming()?.endTime<1500).map(a=>a.finished))
    })
    await mkdir(dir,{recursive:true})
    await p.screenshot({animations:'disabled',scale:'css',path:join(dir,label+'.png')})
  }
  await shot('group',q('#lk-home .lk-row.room[data-id="'+room+'"]'))
  await q('#lk-home .lk-row.room[data-id="'+room+'"]').tap({timeout:16000})
  await q('button[data-a=scope]').filter({hasText:'AI 已授權'}).waitFor({timeout:11000})
  if(roleName){
    const reply=q('.lk-msg[data-id="'+row.id+'"]').last()
    await reply.waitFor({state:'visible',timeout:11000})
    assert((await reply.innerText()).includes(row.body))
    await shot('reply',reply)
  }
  await shot('role',q('.lk-guest[data-owner="'+id+'"]'))
  await q('.lk-guest[data-owner="'+id+'"]').tap({timeout:9000})
  const sheet=q('#lksheet.on'),panel=sheet.locator('[data-guest-pace]')
  await shot('local',sheet.locator('[data-f=profile]'))
  await sheet.locator('[data-f=profile]').tap({timeout:9000})
  if(roleName){
    const ownerTie=sheet.locator('[aria-label="與我的關係和稱呼"]')
    const member=sheet.locator('select[aria-label="選擇群內對象"]')
    const other=sheet.locator('[aria-label="與對方的關係和稱呼"]')
    await ownerTie.waitFor({state:'visible',timeout:11000})
    assert.match(await ownerTie.inputValue(),/搭檔.*文姐/)
    const count=await member.locator('option').count()
    assert.ok(count>=2)
    for(let i=0;i<count;i++){
      await member.selectOption({index:i})
      if((await other.inputValue()).includes('阿文'))break
    }
    assert.match(await other.inputValue(),/新同學.*阿文/)
    await shot('ties',other)
  }
  await shot('rate',panel.locator('summary'))
  await panel.locator('summary').tap({timeout:8000})
  const details=await panel.innerText()
  assert(details.includes(z.wpm+' WPM'))
  assert(details.includes(mode==='waitMore'?'當時設定 60 WPM':'最快'))
  assert(details.includes(z.first===null?'沒有分段輸出時間':'收到模型第一段'))
  for(const x of [row.body,key,room,id,'undefined','NaN'])assert(!details.includes(x))
  assert(await sheet.locator('[data-guest-timing]').isVisible())
  assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+2))
  await shot('detail',panel.locator('[data-pace-clear]'))
  if(mode==='inviterHost'&&!live){
    const variants=[['en','Reply speed','Clear this group’s timings'],['ja','返信速度','このグループの速度記録を消去'],
      ['ko','답장 속도','이 그룹의 속도 기록 지우기'],['zh-Hans','回复速度','清除此群速度记录'],['zh-Hant','回覆速度','清除本群速度紀錄']]
    for(const [lang,label,clear] of variants){
      await sheet.locator('header [data-a=sheet-close]').tap({timeout:6000})
      await sheet.waitFor({state:'hidden'})
      await p.evaluate(s=>{localStorage.setItem('warmth.lang',s);window.WarmthI18n?.setLang(s)},lang)
      await q('.lk-guest[data-owner="'+id+'"]').tap({timeout:8000})
      await sheet.locator('[data-f=profile]').tap({timeout:7000})
      await panel.locator('summary').tap({timeout:7000})
      const rate=sheet.getByLabel(label,{exact:true})
      await rate.selectOption('80',{timeout:7000})
      assert.equal(await rate.inputValue(),'80')
      assert.equal((await info()).rate,0,'the last sample still uses the original speed')
      assert.equal(await panel.locator('[data-pace-clear]').textContent(),clear)
      assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+2))
      assert(!/undefined|NaN/.test(await sheet.locator('[data-pace-box]').innerText()))
      assert.deepEqual(await stored(),old)
      console.log('✓ settings + last local timing',lang)
    }
  }
  const input=sheet.getByLabel('群內說話習慣',{exact:true})
  await input.fill('保留這行尚未儲存的說話習慣。')
  if(mode==='inviterPeer'){
    await b.rpc('ai',{p_room:room,p_consent:false,p_expected:epoch})
    await panel.waitFor({state:'detached',timeout:18000})
    await p.waitForFunction(args=>!WarmthGuests.pace(...args),identity,{timeout:18000})
  }else{
    await panel.locator('[data-pace-clear]').tap({timeout:8000})
    const status=sheet.getByText('已清除本群速度紀錄。',{exact:true})
    await status.waitFor()
    await shot('clear',status)
  }
  assert.equal(await sheet.locator('[data-guest-timing]').count(),0)
  assert.equal(await info(),null)
  assert.equal(await input.inputValue(),'保留這行尚未儲存的說話習慣。')
  assert.deepEqual(await stored(),old)
  console.log('✓ Profile measurements removed without changing saved choices or draft',mode==='inviterPeer'?'revoke':'clear')
}

if(live)await withLocalEdge(run,{cancellable:timed,streamChunks})
else await run()
