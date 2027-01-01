// The first turn must not open the vector database if SQLite proves
// there is no possible source. Reuse neither a result nor an empty flag.
import assert from 'node:assert/strict'
import {withPromptFixture} from './prompt-fixture.mjs'

await withPromptFixture(async page=>{
  const measures=await page.evaluate(async()=>{
    const app=YWVecMemApp, {db}=app, mem=YWVecMem, {id,at}=promptTest
    mem.setCfg({mode:'local'})
    const peer='other_reader', owners=[id,peer,'fallback','unread']
    for(const cid of owners){
      if(cid!==id)db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom','{}',?,?)",cid,'閱讀者',at,at)
      db.run("INSERT INTO conversations(id,type,title,members,settings,last_message_at,last_read_at,created_at) VALUES(?,'direct','閱讀',?,'{}',?,?,?)",
        'room_'+cid,JSON.stringify([cid]),at,at,at)
    }
    const input='那棵楓樹旁的藍色小屋'
    const message=(who,mid,created,content=input)=>db.run(
      "INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,'user','text',?,'{}',?)",
      mid,'room_'+who,content,created)
    const remember=(who,mid,line)=>db.run("INSERT INTO memories(id,character_id,kind,content,created_at) VALUES(?,?,'event',?,?)",
      mid,who,line,at-6000)
    for(const cid of owners)message(cid,'new_'+cid,at)
    remember(peer,'their-line','去年散步到楓樹旁的藍色小屋，門口放了一只橘色雨傘。')
    let scans=0
    const transaction=IDBDatabase.prototype.transaction, get=db.get
    IDBDatabase.prototype.transaction=function(...args){
      if(this.name.includes('warmth-vecmem'))scans++
      return transaction.apply(this,args)
    }
    const ask=async(who,createdAt=at)=>{
      let valid, select
      const start=scans
      const result=await mem.note(app,{id:who},{type:'direct',id:'room_'+who,settings:{}},
        [{sender:'user',kind:'text',id:'new_'+who,content:input,createdAt}],
        {onReady:(v,s)=>{valid=v;select=s},timeout:15000})
      if(!valid?.()||select().text!==result)throw Error('missing validation after recall')
      return {reads:scans-start,picked:select().evidence.map(x=>x.id),visible:!!result}
    }
    try{
      const first=await ask(id)
      const empty=mem.lastNote(id)
      if(!empty||empty.lines.length||!empty.sources.includes('new_'+id))throw Error('empty turn did not supersede prior evidence')
      const again=await ask(id)
      const other=await ask(peer)
      remember(id,'mine','我們去過的楓樹旁的藍色小屋，屋頂有綠色星星。')
      const updated=await ask(id)
      // An older original message requires consulting the existing
      // index even if there are no memories and it contains no vectors.
      message('unread','old_message',at-1,'楓樹旁的藍色小屋是觀察站。')
      const earlier=await ask('unread')
      await mem.rebuild('unread')
      const fromIndex=await ask('unread')
      // Empty turns do not get to override the user's memory preference.
      mem.setEnabled(id,false)
      const hidden=await mem.note(app,{id},{type:'direct',id:'room_'+id,settings:{}},
        [{sender:'user',kind:'text',id:'new_'+id,content:input,createdAt:at}])
      if(hidden || mem.lastNote(id))throw Error('disabled memory was visible')
      db.get=function(sql,...args){
        if(sql.includes('empty_recall'))throw Error('fixture cannot prove emptiness')
        return get.call(this,sql,...args)
      }
      const fallback=await ask('fallback')
      return {first,again,other,updated,earlier,fromIndex,fallback}
    }finally{
      db.get=get
      IDBDatabase.prototype.transaction=transaction
    }
  })
  console.log('recall source checks',JSON.stringify(measures))
  for(const key of ['first','again'])assert.deepEqual(measures[key],{reads:0,picked:[],visible:false})
  assert.deepEqual(measures.other.picked,['their-line'])
  assert.deepEqual(measures.updated.picked,['mine'])
  assert.deepEqual(measures.fromIndex.picked,['old_message'])
  assert.ok(measures.earlier.reads>0 && measures.fallback.reads>0)
})
