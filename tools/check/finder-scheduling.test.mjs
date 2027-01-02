// Use a synthetic clock and a bounded message range. Browser suites cover
// the production SQLite queries; this exercises deterministic cancellation.
import test from 'node:test'
import assert from 'node:assert/strict'
import {openFinder} from '../../os/finder/catalog.mjs'

function scan({count,ms=0,action}){
  const raw={findRevision:1}
  const ac=new AbortController()
  const turns=[],reads=[]
  let owner=true,now=0,minted=0,cursor=count+1
  const db={
    raw,
    all(sql){
      if(sql.includes('FROM characters'))return [{id:'a',name:'小禾',created_at:1,flags:'[]'}]
      if(sql.includes('FROM conversations'))return [{id:'r',members:'["a"]',created_at:1,flags:''}]
      assert.fail('Expected no positive hits')
    },
    get(sql,term,channels,position,limit){
      assert.match(sql,/yw_page_match/)
      assert.equal(term,'遠方')
      assert.deepEqual(JSON.parse(channels),['r'])
      assert.equal(position,reads.length?cursor:Number.MAX_SAFE_INTEGER)
      reads.push(limit)
      const n=Math.min(limit,cursor-1)
      cursor-=n
      now+=typeof ms==='number'?ms:ms(reads.length)
      return {n,first:cursor,possible:0}
    }
  }
  const finder=openFinder({db,fold:s=>s,hash:s=>s,token:()=>String(++minted).padStart(40,'0'),
    now:()=>42,clock:()=>now,current:()=>owner,
    async yield(fast,ordered){
      turns.push({now,fast,ordered})
      if(action==='cancel')ac.abort()
      if(action==='switch')owner=false
      if(action==='write')raw.findRevision++
    }
  })
  return {run:()=>finder({op:'search',group:'messages',q:'遠方'},ac.signal),
    turns,reads,counters:()=>({minted,cursor})}
}

test('short scans need no timer, slow final reads must see cancellation and profile changes before issuing tickets',async()=>{
  const fast=scan({count:5,ms:1})
  assert.deepEqual((await fast.run()).items,[])
  assert.deepEqual(fast.turns,[])
  for(const action of ['cancel','switch','write']){
    const late=scan({count:11,ms:19,action})
    await assert.rejects(late.run(),{status:409})
    assert.deepEqual(late.counters(),{minted:0,cursor:1})
    assert.deepEqual(late.turns,[{now:19,fast:false,ordered:true}])
  }
})

test('long scans bound consecutive high-priority tasks and keep a contiguous cursor',async()=>{
  const query=scan({count:100000,ms:6})
  const page=await query.run()
  assert.deepEqual(page.items,[])
  assert.equal(page.more,null)
  assert.equal(query.counters().cursor,1)
  const timers=query.turns.filter(x=>!x.fast)
  assert.ok(timers.length>10)
  assert.equal(timers[0].now,6)
  assert.equal(timers[0].ordered,true)
  assert.equal(timers.at(-1).ordered,true)
  for(let i=1;i<timers.length;i++)assert.ok(timers[i].now-timers[i-1].now<=22)
  assert.ok(query.turns.some(x=>x.fast))
})
