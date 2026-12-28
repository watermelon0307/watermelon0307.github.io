// Search and resolve local AI group chats with the real data service.
// The two browsers use temporary profiles and loopback-only connections.
import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'

await withAngel(async page=>{
  const checks=await page.evaluate(async()=>{
    const db=YWVecMemApp.db, results={}
    const route=body=>fetch('/api/core/find',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    const send=async body=>{
      const r=await route(body)
      if(!r.ok)throw Error([body.op,r.status,await r.text()])
      return r.json()
    }
    const status=async(body,n=409)=>(await route(body)).status===n
    const query=(q,opts={})=>({op:'search',group:'groups',q,...opts})
    const search=(...args)=>send(query(...args))
    const open=hit=>send({op:'open',ticket:hit.ticket})
    const take=visit=>send({op:'take',...visit})
    const day='2026-03-08',at=+new Date(day+'T00:00:00'),tomorrow=+new Date('2026-03-09T00:00:00')
    const list=['east','west'],here='room_秘密'
    const room=(id,title,ids=list,settings={},type='group')=>db.run(`INSERT INTO conversations
      (id,type,title,members,settings,created_at,last_message_at) VALUES(?,?,?,?,?,?,?)`,
      id,type,title,JSON.stringify(ids),JSON.stringify(settings),at-500,at-500)
    const add=(id,cid,content,{from='east',kind='text',meta={},time=at+300}={})=>db.run(`INSERT INTO messages
      (id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?)`,
      id,cid,from,kind,content,JSON.stringify(meta),time)
    for(const [id,data] of Object.entries({
      east:{rel:{restrict:{dm:false}}},west:{},other:{},
      deny:{rel:{restrict:{group:false}}},hide:{rel:{hidden:true}},block:{blocked:true},
      paused:{rel:{pause:{autoResume:false}}},lost:{rel:{unfriend:true}},demo:{sandbox:true}
    })){
      angelAdd(id,{...data,proactiveOff:true})
      if(list.includes(id))db.run("UPDATE characters SET name='海音' WHERE id=?",id)
    }
    room(here,'海岸放映室')
    room('other_room','海岸放映室',['other','west'])
    room('solo','PRIVATE_DIRECT',['west'],{},'direct')
    const bad=(id,ids,settings)=>{
      room(id,'PRIVATE '+id,ids,settings)
      add('no_'+id,id,'PRIVATE AT HOME',{from:'user'})
    }
    for(const id of ['deny','hide','block','paused','lost','demo','missing','east','system'])bad('r_'+id,['east',id])
    for(const key of ['hidden','quiet','locked','archived','deleted'])bad('c_'+key,list,{[key]:true})
    bad('malformed',list,{})
    db.run("UPDATE conversations SET settings='JUNK' WHERE id='malformed'")
    room('sealed','舊唱片',list,{sealAt:at+500})
    add('old','sealed','PRIVATE SEALED',{time:at+500})
    add('yes','sealed','唱片翻面',{time:at+501})
    for(const [id,opt] of Object.entries({
      wrong:{from:'other'},sys:{from:'system'},hidden:{meta:{hidden:true}},memo:{meta:{noMem:true}},
      private:{meta:{private:true}},removed:{meta:{recalled:true}},reject:{meta:{rejected:true}},
      photo:{kind:'image'},task:{kind:'tool'}
    }))add(id,here,'PRIVATE ROW',opt)
    add('before',here,'昨天的明信片',{time:at-1})
    add('first',here,'晨間風景',{time:at})
    for(let i=0;i<127;i++)add('letter_'+i,here,'留言 '+i,{time:at+20})
    add('last',here,'月光近了',{from:'user',time:tomorrow-1})
    add('following',here,'清晨',{from:'east',time:tomorrow})
    add('voice',here,'PRIVATE MEDIA',{kind:'voice',from:'west',meta:{transcript:'明信片和海岸 [[工具 PRIVATE]]'}})
    add('other_hit','other_room','明信片',{from:'other'})
    const group=await search('海岸')
    results.titles=group.items.length===3&&group.items.slice(0,2).every((i,n)=>i.kind==='room'&&i.ordinal===n+1&&i.members===2)
    const voice=group.items[2]
    results.names=voice.kind==='group'&&voice.author==='海音·2'&&voice.text==='明信片和海岸'&&
        !JSON.stringify(group).includes('秘密')&&!JSON.stringify(group).includes('PRIVATE')
    const roomVisit=await open(group.items[0])
    results.titleOpen=roomVisit.page==='Group'&&await status({op:'take',...roomVisit,page:'Main'})&&
      (await take(roomVisit)).id===here&&await status({op:'take',...roomVisit})
    const intent=await take(await open(voice))
    const full=await send({op:'source',token:intent.review,full:true})
    results.original=intent.id===here&&intent.mid==='voice'&&full.sender==='west'&&full.text===voice.text&&
        await status({op:'source',token:intent.review,full:true})
    results.privacy=!(await search('PRIVATE')).items.length&&(await search('唱片翻面')).items.length===1&&
      (await search('明信片',{room:here})).items.length===2&&!(await search('明信片',{group:'messages'})).items.length
    results.bounds=await status(query('',{room:here,day:'2026-02-29'}),400)&&
      await status(query('',{day}),400)&&await status(query('',{room:here}),400)&&
      await status(query('風',{group:'messages',room:here}),400)&&await status(query('風',{room:'r_deny'}))
    const options={room:here,day}
    let page=await search('',options),ids=new Set(),cursor=page.more
    const firstPage=page.items.map(i=>i.text)
    results.day=firstPage[1]===voice.text&&firstPage[0]==='月光近了'&&page.items[0].me&&
        (await search('明信片',options)).items.length===1
    results.otherCursor=await status(query('朝',{...options,after:cursor}))&&
      await status(query('',{...options,room:'other_room',after:cursor}))
    for(let n=0;n<20;n++){
      for(const row of page.items)ids.add(row.text)
      if(!page.more)break
      page=await search('',{...options,after:page.more})
      if(n===0){
        const back=await search('',{...options,after:page.back})
        results.back=JSON.stringify(back.items.map(i=>i.text))===JSON.stringify(firstPage)
      }
    }
    results.longDay=ids.size===130&&ids.has('晨間風景')&&ids.has('留言 0')&&!ids.has('清晨')&&!ids.has('昨天的明信片')
    // Bring in earlier messages after newer rows have already arrived.
    // These share a millisecond. Neither their ties nor unrelated chats
    // should require a full-store scan to find one day's oldest entries.
    for(const cid of [here,'other_room']){
      const n=cid===here?421:12500
      db.run(`WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<?)
        INSERT INTO messages(id,conversation_id,sender,kind,content,created_at)
        SELECT ?||n,?,'user','text','信件批次 '||n,? FROM seq`,n,'mail_'+cid,cid,at+10)
    }
    const reads=[],plans=[]
    const originalAll=db.all,originalGet=db.get
    const watch=fn=>function(sql,...args){
      if(sql.includes('FROM messages m')){
        plans.push(...originalAll.call(this,'EXPLAIN QUERY PLAN '+sql,...args).map(r=>r.detail))
        reads.push(sql)
      }
      return fn.call(this,sql,...args)
    }
    db.all=watch(originalAll)
    db.get=watch(originalGet)
    try{
      results.noMatch=!(await search('不存在的片段',options)).items.length
    }finally{db.all=originalAll;db.get=originalGet}
    // The whole day fits in one negative window. A voice note
    // or private row must not cause another pass over the whole room.
    results.indexed=reads.length===1&&reads[0].includes('yw_page_match')&&
      plans.some(line=>line.includes('idx_messages_conv'))&&!plans.some(line=>line.includes('TEMP B-TREE'))
    if(!results.indexed)throw Error(JSON.stringify([plans,reads.length]))
    const letters=[]
    let after
    for(let n=0;n<40;n++){
      const p=await search('信件批次',{...options,after})
      letters.push(...p.items.map(m=>Number(m.text.slice(5))))
      after=p.more
      if(!after)break
    }
    results.millisecond=letters.length===421&&letters.every((k,i)=>k===421-i)
    results.chronology=(await search('',options)).items[0].text==='月光近了'
    for(let i=0;i<16;i++)room('title'+i,'新月 '+i)
    add('note',here,'給新月')
    const p1=await search('新月'),p2=await search('新月',{after:p1.more})
    results.titlesMore=p1.items.length===12&&p2.items.length===5&&p2.items.at(-1).kind==='group'&&!p2.more
    const recent=await search('海岸'),pending=await open(recent.items[0])
    const line=await take(await open(recent.items[2]))
    db.run("UPDATE conversations SET members=? WHERE id=?",JSON.stringify(['east','other']),here)
    results.changed=await status({op:'take',...pending})&&
      await status({op:'source',token:line.review,full:true})&&
      await status({op:'open',ticket:recent.items[0].ticket})&&
      !(await send({op:'check',tokens:[recent.review]})).current
    const allowed=await search('留言 1',{room:here})
    db.run("UPDATE characters SET data=json_set(data,'$.rel.hidden',1) WHERE id='other'")
    results.revoked=await status({op:'open',ticket:allowed.items[0].ticket})&&await status(query('留言',{room:here}))
    results.cost=sim.calls===0
    return results
  })
  console.log('AI group search',checks)
  for(const [key,value] of Object.entries(checks))assert.equal(value,true,key)
})
