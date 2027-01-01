// Real SQLite turn builders with a loopback transport. Count full row
// reads only up to model dispatch. Never log a prompt, avatar or user row.
import assert from 'node:assert/strict'
import {withPromptFixture} from './prompt-fixture.mjs'

await withPromptFixture(async(page,baseline)=>{
  const report=await page.evaluate(async()=>{
    const e=YWVecMemApp,{db}=e,f=promptTest,{id,at}=f
    db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'")
    const avatar='data:image/png;base64,'+'A'.repeat(900000)
    const detail={name:'紙張研究室',gender:'未標記',birthday:'2000-01-03',occupation:'書籍設計師',
      personality:'細心謹慎',about:'愛逛書店',meetStory:'在夏天書展偶遇'}
    const prefs={...db.getSetting('user',{}),...detail,homeBackground:'data:image/jpeg;base64,'+'B'.repeat(250000)}
    const set=(nickname,speechStyle)=>db.setSetting('user',{...prefs,avatar,nickname,speechStyle})
    const text={follow:'跟隨測試甲',neutral:'中性測試乙',taiwan:'用詞測試丙'}
    e.data.tuning.speech={default:'neutral',styles:text}
    const nick='北方書店'
    const people=[id]
    for(let n=1;n<6;n++){
      people.push('other_'+n)
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
        people.at(-1),'同學'+n,JSON.stringify({proactiveOff:true}),at,at)
    }
    const enter=(key,members,settings={})=>db.run("INSERT INTO conversations(id,type,title,members,settings,last_message_at,last_read_at,created_at) VALUES(?,?,?,?,?,?,?,?)",
      key,members.length===1?'direct':'group','閱讀',JSON.stringify(members),JSON.stringify(settings),at,at,at)
    const stats=[]
    let reading=null
    const get=db.get
    db.get=function(sql,...args){
      const result=get.call(this,sql,...args)
      if(reading){
        if(args[0]==='user'){
          reading.queries++
          if(result?.value?.length>=avatar.length)reading.reads++
          reading.units+=Object.values(result??{}).reduce((n,v)=>n+(typeof v==='string'?v.length:0),0)
        }
        if(sql.startsWith('SELECT title,members,settings FROM conversations WHERE'))reading.rooms++
      }
      return result
    }
    const run=async(kind,who,style,task,mutate)=>{
      const row={kind,queries:0,units:0,reads:0,rooms:0,calls:0}
      e.llm.get=()=>({name:'offline',model:'local',stream:async(body,push)=>{
        if(!['chat','call'].includes(body.purpose))return ''
        if(reading){
          reading=null
          row.ready=Math.round((performance.now()-start)*10)/10
        }
        row.calls++
        const system=String(body.system)
        row.persona=system.includes('曉嵐')&&system.includes(who)
        if(kind==='call'||kind==='direct') row.fields=Object.values(detail).map(s=>system.includes(s))
        row.tone=system.includes(text[style])
        row.private=!system.includes('data:image/png')&&(kind!=='alias'||!system.includes(nick))
        mutate?.()
        const answer=kind==='direct'||kind==='call'?'看看短篇集。':'【曉嵐】先看窗邊那排。'
        push?.(answer+'\n')
        return answer
      }})
      const start=performance.now()
      reading=row
      const out=await task()
      reading=null
      row.delivered=kind==='call'?!!out:out.some(m=>m.sender===id)
      stats.push(row)
    }
    set(nick,'taiwan')
    enter('one',[id])
    for(const [who,style] of [[nick,'taiwan'],['新書架','follow']]){
      set(who,style)
      f.Et(e,{conversationId:'one',sender:'user',content:'哪本書好？'})
      await run('direct',who,style,()=>f.Ul(e,{conv:f.Xn(db,'one'),character:f.zA(db,id),live:true,allowActions:false}))
    }
    set(nick,'neutral')
    const entry={id:'call_shelf',characterId:id,kind:'user',transcript:[{who:'user',text:'選好了嗎？'}]}
    await run('call',nick,'neutral',()=>f.OJ(e,entry,entry.transcript[0].text,{}))
    for(const kind of ['shared','alias','rename','removed','source']){
      const alias=kind==='alias'?'小組長':''
      set(nick,'neutral')
      enter(kind,people,alias?{myNick:alias}:{})
      const latest=f.Et(e,{conversationId:kind,sender:'user',content:'大家一起選本書吧'})
      const change=()=>{
        if(kind==='rename')set('另一位','follow')
        if(kind==='removed')db.run("UPDATE conversations SET members=? WHERE id=?",JSON.stringify(people.slice(1)),kind)
        if(kind==='source')db.run('UPDATE messages SET deleted_at=? WHERE id=?',Date.now(),latest.id)
      }
      await run(kind,alias||nick,'neutral',()=>f.ywGroupTurn(e,f.Xn(db,kind),{sourceId:latest.id},new AbortController(),f.ywSessionOwner()),change)
    }
    for(const kind of ['stop','name','speech','settings','role']){
      set(nick,'neutral')
      const key='before_'+kind
      enter(key,people)
      const latest=f.Et(e,{conversationId:key,sender:'user',content:'一起讀短篇集吧'})
      const ctrl=new AbortController(),publish=e.bus.publish
      let calls=0,changed=0
      const typing=new Set()
      e.llm.get=()=>({name:'offline',model:'local',stream:async()=>{calls++;return ''}})
      e.bus.publish=function(ev){
        if(ev.type==='typing'&&ev.conversationId===key){
          if(ev.on)typing.add(ev.sender)
          else typing.delete(ev.sender)
          if(ev.on&&!changed){
            changed++
            if(kind==='stop')ctrl.abort()
            if(kind==='name')set('換了稱呼','neutral')
            if(kind==='speech')set(nick,'taiwan')
            if(kind==='settings')db.run('UPDATE conversations SET settings=? WHERE id=?',JSON.stringify({myNick:'另一位'}),key)
            if(kind==='role')db.run('UPDATE characters SET name=? WHERE id=?','換名字',id)
          }
        }
        return publish.call(this,ev)
      }
      try{
        await f.ywGroupTurn(e,f.Xn(db,key),{sourceId:latest.id},ctrl,f.ywSessionOwner())
        if(!changed||calls||typing.size)throw Error(kind+' stale request or typing '+[changed,calls,typing.size])
      }finally{e.bus.publish=publish}
    }
    return stats
  })
  console.log('profile at transport',JSON.stringify(report))
  for(const item of report){
    assert.equal(item.calls,1,item.kind)
    if(item.fields)assert.ok(item.fields.every(Boolean),item.kind+' missing profile fields '+item.fields.join(','))
    assert.equal(item.persona&&item.tone&&item.private,true,item.kind)
    assert.equal(item.delivered,!['rename','source','removed'].includes(item.kind),item.kind)
    if(!baseline){
      const group=!['direct','call'].includes(item.kind)
      assert.equal(item.reads,0,item.kind+' returned the entire profile before dispatch')
      assert.ok(item.queries>0&&item.queries<=(group?2:4),item.kind+' repeated user lookup')
      assert.ok(item.units<4096,item.kind+' crossed the SQLite boundary with artwork')
      if(group)assert.ok(item.rooms<=3,'room checked more than once per stage')
    }
  }
})
