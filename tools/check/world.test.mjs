import assert from 'node:assert/strict'
import {select,insert} from '../../os/world-engine.js'
const entry=(id,keys,opts={})=>({id,title:id,content:id,enabled:true,keys,...opts})
function run(entries,text,opts={},state={}){
  return select({books:[{enabled:true,entries,...opts}],budget:opts.budget},{character:'speaker',messages:[{source:'使用者',text}]},state)
}
const ids=r=>r.active.map(x=>x.id)
const A=entry('a','星港',{content:'劇院',recursive:true})
const B=entry('b','劇院',{content:'星港',recursive:true})
const hidden=entry('secret','',{constant:true,character:'other'})
assert.deepEqual(ids(run([A,B,hidden],'星港')),['a','b'])
assert.deepEqual(ids(run([A,B],'星港',{enabled:false})),[])
assert.deepEqual(ids(run([A,{...B,noIncoming:true}],'星港')),['a'])
assert.deepEqual(ids(run([A,B],'星港',{budget:1})),[])
assert.deepEqual(ids(run([A,{...A,id:'duplicate'}],'星港')),['a'])
assert.deepEqual(ids(run([{...A,exclude:'劇院'}],'星港劇院')),[])
for(const [logic,count] of [['AND ANY',1],['AND ALL',0],['NOT ANY',0],['NOT ALL',1]]){
  assert.equal(run([{...A,secondary:'今天,明天',logic}],'今天星港').active.length,count)
}
const scene=entry('rain','',{conditional:true,weather:'雨',line:'main',chapter:2,after:'18:00'})
const opts={weather:'雨',line:'main',chapter:2,time:'18:30'}
assert.deepEqual(ids(run([scene],'',opts)),['rain'])
for(const change of [{line:'AU'},{weather:'晴'},{chapter:1},{time:'17:30'}]){
  assert.deepEqual(ids(run([scene],'',{...opts,...change})),[])
}
const timer={...A,sticky:2,cooldown:1}
let state={}
for(const [text,count] of [['星港',1],['',1],['星港',0],['星港',1]]){
  const turn=run([timer],text,{},state)
  assert.equal(turn.active.length,count)
  state=turn.next
}
const messages=[{role:'assistant',content:'history'},{role:'user',content:'now'}]
insert(messages,run([A,{...B,position:1}],'星港').active)
assert.deepEqual(messages.map(m=>m.role),['user','assistant','user','user'])
assert.equal(messages.at(-1).content,'now')
assert.equal(run([{...A,keys:'(',regex:true}],'星港').rows[0].reason,'正則格式錯誤')
console.log('World Book · isolation, time, recursion, secondary, budget, cooldown, positions passed')

const debugData={books:[{enabled:true,entries:[
  entry('studio','照片,照相館,照片',{priority:8,sticky:3,recursive:true,content:'顯影'}),
  entry('film','照片',{cooldown:2}),entry('other','照片',{prob:0}),
  entry('linked','顯影'),entry('hidden','照片',{character:'different'})
]}]}
const sample={character:'speaker',messages:[{text:'照相館的照片',source:'使用者'}]}
const traced=select(debugData,{...sample,debug:true})
assert.deepEqual(traced.rows[0].matched,['照片','照相館'])
assert.equal(traced.rows[0].nextLeft,2)
assert.equal(traced.rows[1].nextCool,2)
assert.equal(traced.rows[3].level,1)
assert.deepEqual(traced.warnings,[{word:'照片',count:3}])
assert.deepEqual(traced.rows[4].matched,[])
assert.deepEqual(ids(traced),ids(select(debugData,sample)))
assert.equal(select(debugData,sample).warnings,undefined)
console.log('世界書命中詞、過度觸發、權限與輪次追蹤通過')

import {semanticScores} from '../../os/world-engine.js'
import vectors from '../../os/vecmem.js'
const items=[entry('cat','貓咪',{content:'貓咪和寵物'}),entry('sky','雲朵',{content:'天氣晴朗'}),hidden,
  entry('ai','喵星人',{source:'AI'}),entry('deleted','喵星人',{deleted:true})]
const context={debug:true,character:'speaker',messages:[{source:'使用者',text:'喵星人'}]}
const testResult=select({books:[{enabled:true,entries:items}]},context)
const before=JSON.stringify(testResult)
const scores=semanticScores(testResult.rows,items,context.messages,vectors)
assert.deepEqual([...scores.keys()],['cat','sky'])
assert.ok(scores.get('cat')>scores.get('sky'))
assert.equal(semanticScores(testResult.rows,items,[],vectors).size,0)
assert.equal(semanticScores(testResult.rows,items,context.messages,null).size,0)
assert.equal(JSON.stringify(testResult),before)
console.log('本機語義分數、來源與角色隔離、唯讀預覽通過')
import {recordHits} from '../../os/world-engine.js'
const history=recordHits([],run([A],'星港').active,'turn-1',123)
assert.deepEqual(Object.keys(history[0]).sort(),['at','cost','id','position','turn'])
assert.equal(recordHits(history,run([A],'星港').active,'turn-1').length,1)
assert.equal(recordHits(Array(201).fill(history[0]),[],'turn-2').length,200)

// 共用索引仍區分大小寫、來源與深度，遞迴訊息也不能沿用原訊息的命中值。
{
  const entries=[
    entry('first','STAR',{recursive:true,content:'next',source:'使用者'}),
    entry('case','STAR',{sensitive:true}),
    entry('source','star',{source:'角色'}),
    entry('short','star',{scan:1}),
    entry('chain','NEXT'),
    entry('hidden','STAR',{character:'unrelated'})
  ]
  const ctx={debug:true,character:'speaker',messages:[{source:'使用者',text:'star'},{source:'角色',text:'hello'}]}
  const data={books:[{enabled:true,entries}]}
  const result=select(data,ctx)
  assert.deepEqual(ids(result),['first','chain'])
  assert.deepEqual(result.active.map(r=>r.matched),[['STAR'],['NEXT']])
  entries[0].enabled=false
  assert.deepEqual(ids(select(data,ctx)),[])
  ctx.messages[1].text='STAR'
  assert.deepEqual(ids(select(data,ctx)),['case','source','short'])
}

// No cross-book recursive links. Identical group labels in unrelated books
// cannot suppress a valid hit, and a stale sticky counter cannot bypass a gate.
{
  const data={books:[
    {id:'left',chapter:1,enabled:true,conversation:'one',entries:[{...A,group:'scene'},B]},
    {id:'right',enabled:true,entries:[entry('leak','劇院'),entry('local','星港',{group:'scene'})]}
  ]}
  const ctx={character:'speaker',conversation:'one',messages:[{source:'使用者',text:'星港'}]}
  assert.deepEqual(ids(select(data,ctx)),['a','b','local'])
  assert.deepEqual(ids(select(data,{...ctx,conversation:'two'},{b:{left:5}})),['local'])
  assert.deepEqual(ids(run([{...A,chapter:2}],'星港',{chapter:'invalid'})),[])
  assert.deepEqual(ids(run([{...A,chapter:'invalid'}],'星港',{chapter:7})),[])
}
{
  const {createRequire}=await import('node:module')
  const vectors=createRequire(import.meta.url)('../../os/vecmem.js')
  const old=globalThis.YWVecMem
  const calls=[]
  globalThis.YWVecMem={...vectors,embedLocal(text){calls.push(text);return vectors.embedLocal(text)}}
  try{
    const dog=entry('dog','小狗',{semantic:true,content:'草地上的足印',chapter:1})
    const book={chapter:1}
    assert.deepEqual(ids(run([dog],'狗狗',book)),['dog'])
    assert.ok(calls.includes('小狗') && calls.includes('狗狗') && !calls.includes(dog.content))
    assert.deepEqual(ids(run([dog],'星球',book)),[])
    for(const opts of [{semantic:false},{threshold:95},{exclude:'狗狗'},{source:'AI'},{sensitive:true},{regex:true},{secondary:'太空'}])
      assert.deepEqual(ids(run([{...dog,...opts}],'狗狗',book)),[])
    calls.length=0
    assert.deepEqual(ids(run([dog],'狗狗',{chapter:0})),[])
    assert.deepEqual(ids(run([dog],'狗狗',{...book,character:'other'})),[])
    assert.equal(calls.length,0)
  }finally{
    if(old)globalThis.YWVecMem=old
    else delete globalThis.YWVecMem
  }
}
console.log('跨書遞迴隔離、對話範圍、異常章節、語義門檻與排除規則通過')

// Exact Latin names without changing legacy substring rules.
{
  const exact=entry('exact','Ann,X-2',{whole:true})
  const loose=entry('loose','Ann')
  assert.deepEqual(ids(run([exact,loose],'Anna 看過 X-20')),['loose'])
  assert.deepEqual(ids(run([exact],'來找Ａｎｎ了')),['exact'])
  assert.deepEqual(ids(run([exact],'X-2。')),['exact'])
  assert.deepEqual(ids(run([{...exact,sensitive:true}],'ann')),[])
  assert.deepEqual(ids(run([{...exact,exclude:'VIP'}],'Ann 遇到 VIPER')),['exact'])
  assert.deepEqual(ids(run([{...exact,secondary:'VIP'}],'Ann 遇到 VIPER')),[])
  assert.deepEqual(ids(run([{...exact,chapter:2}],'Ann',{chapter:1})),[])
  console.log('✓ 世界書完整匹配、舊版相容、別名、全形、排除詞與章節限制')
}
