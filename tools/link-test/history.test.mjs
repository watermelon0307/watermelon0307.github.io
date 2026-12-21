import test from 'node:test'
import assert from 'node:assert/strict'
import {lookupReader,searchPage,verifyOriginal} from '../../os/finder/link.mjs'

globalThis.self=globalThis
await import('../../os/chat-search.js')
const {fold}=self.WarmthSearch
const room='room-A'
const stamp={joined:'2026-09-12T10:00:00+00:00',cleared:0}
const msg=(id,patch={})=>({id,at:'2026-09-13T10:00:00+00:00',kind:'text',body:'攝影筆記',sender:'alpha',...patch})
function fixture(rows,epoch=stamp){
  const calls=[]
  return {
    calls,
    async read(args){
      calls.push(args)
      const list=rows.filter(m=>!args.p_before||m.id<args.p_before)
      return {...epoch,rows:list.slice(0,100)}
    }
  }
}
const find=(f,args={})=>searchPage({room,read:f.read,fold,summary:m=>m.kind==='image'?'圖片':'訊息',term:'',day:'',filter:'all',...args})
const ids=res=>res.hits.map(m=>m.id)
const stale={code:'STALE'}

test('300 rows per action, 12 hits per page, no duplicate or skipped rows including ties',async()=>{
  const data=Array.from({length:629},(_,i)=>msg(629-i,{body:i<300?'其他文字':'關鍵字'}))
  const f=fixture(data)
  let prev=await find(f,{term:'關鍵字'})
  assert.equal(f.calls.length,3)
  assert.equal(prev.scanned,300)
  assert.equal(prev.next,330)
  assert.equal(prev.hits.length,0)
  const all=[]
  while(prev.next){
    prev=await find(f,{term:'關鍵字',before:prev.next,seat:prev.seat})
    assert.ok(prev.hits.length<=12)
    all.push(...ids(prev))
  }
  assert.deepEqual(all,data.slice(300).map(m=>m.id))
  assert.doesNotMatch(JSON.stringify(f.calls),/關鍵字|p_query/)
})

test('only a time range, room, media type and cursor leave the device',async()=>{
  const f=fixture([msg(8),msg(7,{kind:'voice'}),msg(6,{sender:'beta'}),msg(5,{kind:'bot',author:'AI · 青禾'}),
    msg(4,{kind:'asset',body:'',filename:'Film.TXT'}),msg(3,{kind:'image',body:''}),msg(2,{kind:'bot',sender:'beta',author:'AI · 青禾'})])
  const args={term:'青禾',filter:'bot',sender:'beta',day:'2026-09-13'}
  const original=await find(f,args)
  assert.deepEqual(ids(original),[2])
  assert.deepEqual(f.calls[0],{p_room:room,p_before:null,p_filter:'all',
    p_since:new Date(2026,8,13).toISOString(),p_until:new Date(2026,8,14).toISOString()})
  assert.deepEqual(ids(await find(f,{filter:'human',sender:'alpha'})),[8,7])
  assert.deepEqual(ids(await find(f,{term:'ｆｉｌｍ'})),[4])
  assert.equal((await find(f)).hits.find(x=>x.id===3).text,'圖片')
  await assert.rejects(find(f,{day:'2027-02-29'}),{status:400})
  assert.equal(f.calls.length,4)
})

test('late, normalized hits preserve original text and export no metadata',async()=>{
  const m=msg(1,{body:'🌊'.repeat(760)+'ﾌｨﾙﾑ ＡＢＣ\u0000相片 <img>',meta:{key:'PRIVATE_BODY'},url:'PRIVATE_URL',reply:42})
  const hit=(await find(fixture([m]),{term:'ふぃるむ abc 相片'})).hits[0]
  assert.match(hit.text,/ﾌｨﾙﾑ ＡＢＣ 相片 <img>/)
  assert.ok([...hit.text].length<=98)
  assert.doesNotMatch(JSON.stringify(hit),/PRIVATE_|reply|🌊{60}/u)
  assert.ok(hit.text.isWellFormed())
})

test('clearing, rejoining or receiving corrupt IDs fails closed, also between pages',async()=>{
  const data=Array.from({length:101},(_,i)=>msg(101-i))
  const f=fixture(data), first=await find(f)
  for(const next of [{...stamp,cleared:25},{...stamp,joined:'2026-09-18'},{legacy:true}]){
    await assert.rejects(find(fixture(data,next),{seat:first.seat,before:first.next}),stale)
    let i=0
    await assert.rejects(find({read:async()=>i++?{...next,rows:[msg(1)]}:{...stamp,rows:data.slice(0,100)}},{term:'不存在'}),stale)
  }
  for(const rows of [[msg(0)],[msg(2),msg(2)],[msg(4),msg(5)],[msg(1,{recalled:true})],[msg(2,{at:'bad'})]]){
    await assert.rejects(find(fixture(rows)),stale)
  }
  for(const bad of [{before:0},{before:'23'},{term:'z'.repeat(81)},{filter:'not-valid'}]){
    await assert.rejects(find(f,bad),stale)
  }
})

test('opening requires unchanged room, sender, message ID, type and edit stamp',()=>{
  const m={...msg(21),room,edited:'2026-09-14T12:30:02.123456+00:00'}
  assert.equal(verifyOriginal(m,m,room),m)
  for(const patch of [{room:'room-B'},{sender:'beta'},{id:22},{kind:'bot'},{at:'2026-09-12'},{edited:null},{edited:'2026-09-14T12:30:02.123457Z'},{recalled:true}]){
    assert.throws(()=>verifyOriginal(m,{...m,...patch},room),stale)
  }
})

test('only an explicitly missing projection allows the older reader',async()=>{
  for(const code of ['AUTH','MISSING','LINK_FORBIDDEN','LINK_RATE','NET','HTTP']){
    const calls=[]
    const read=lookupReader(async name=>{calls.push(name);throw Object.assign(Error(),{code})})
    await assert.rejects(find({read}),{code})
    assert.deepEqual(calls,['history_page'])
  }
  const calls=[]
  const read=lookupReader(async(name,args)=>{
    calls.push(name)
    assert.ok(!('p_query' in args))
    if(name==='history_page')throw Object.assign(Error(),{code:'LOOKUP_MISSING'})
    return [msg(1,{sender:null})]
  })
  await assert.rejects(find({read},{sender:'beta'}),{code:'NO_MEMBER'})
  assert.deepEqual(ids(await find({read},{term:'筆記'})),[1])
  assert.deepEqual(calls,['history_page','history','history'])
})

test('an aborted request cannot retry, read another page or draw late text',async()=>{
  for(const missing of [true,false]){
    let calls=0
    const controller=new AbortController()
    const read=lookupReader(async()=>{
      calls++
      controller.abort()
      if(missing)throw Object.assign(Error(),{code:'LOOKUP_MISSING'})
      return {...stamp,rows:[msg(1)]}
    })
    await assert.rejects(find({read},{signal:controller.signal}))
    assert.equal(calls,1)
  }
})
