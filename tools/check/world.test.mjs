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

// 夢境的世界線（2026-12-17）：綁到 A 線的詞條只在 A 線；主線聊天、群聊、B 線都不帶；沒綁的詞條夢裡也不帶
{
  const lineA=entry('lineA','',{constant:true,dream:'dreamA',content:'只屬於 A 線的設定'})
  const lineB=entry('lineB','',{constant:true,dream:'dreamB',content:'只屬於 B 線的設定'})
  const campus=entry('campus','',{constant:true,dreamKind:'campus',content:'每一條校園夢'})
  const plain=entry('plain','',{constant:true,content:'主線的設定'})
  const all=[lineA,lineB,campus,plain]
  const dreamRun=(dream,entries=all,opts={},state={},ctx={})=>select({books:[{enabled:true,entries,...opts}]},{character:'speaker',dream,messages:[{source:'使用者',text:'星港'}],debug:true,...ctx},state)
  const reasonOf=(r,id)=>r.rows.find(x=>x.id===id).reason
  // A 線（校園）：A 的、校園的；沒有 B 的、沒有主線的
  let r=dreamRun({id:'dreamA',kind:'campus'})
  assert.deepEqual(ids(r).sort(),['campus','lineA'])
  assert.equal(reasonOf(r,'lineB'),'綁的是別條世界線')
  assert.equal(reasonOf(r,'plain'),'沒有綁這條世界線')
  // B 線（奇幻）：只有 B 的；A 線的條目不在 B 線的組裝結果裡
  r=dreamRun({id:'dreamB',kind:'fantasy'})
  assert.deepEqual(ids(r),['lineB'])
  assert.ok(!r.active.some(x=>/A 線/.test(x.text)))
  assert.equal(reasonOf(r,'lineA'),'綁的是別條世界線')
  assert.equal(reasonOf(r,'campus'),'綁的是別條世界線')
  // A 線的分支（另一個 id、同一種世界）：只帶「每一條校園夢」，不帶綁 A 的
  assert.deepEqual(ids(dreamRun({id:'branchOfA',kind:'campus'})),['campus'])
  // 主線聊天、群聊（沒有 dream）：綁了世界線的都不帶，沒綁的照舊
  const chat=select({books:[{enabled:true,entries:all}]},{character:'speaker',messages:[{source:'使用者',text:'星港'}],debug:true})
  assert.deepEqual(ids(chat),['plain'])
  assert.equal(reasonOf(chat,'lineA'),'只用在夢境的世界線')
  assert.equal(reasonOf(chat,'campus'),'只用在夢境的世界線')
  const group=select({books:[{enabled:true,conversation:'room',entries:all}]},{character:'',conversation:'room',messages:[{source:'使用者',text:'星港'}]})
  assert.deepEqual(ids(group),['plain'])
  // 遞迴：A 線的詞條引出綁 B 線的詞條，也不會跑進 A 線
  const linkA=entry('linkA','星港',{dream:'dreamA',recursive:true,content:'燈塔'})
  const hopB=entry('hopB','燈塔',{dream:'dreamB',content:'B 線的燈塔'})
  const hopA=entry('hopA','燈塔',{dream:'dreamA',content:'A 線的燈塔'})
  assert.deepEqual(ids(dreamRun({id:'dreamA',kind:'campus'},[linkA,hopB,hopA])),['linkA','hopA'])
  // 別條線留下的持續輪數不能繞過綁定
  assert.deepEqual(ids(dreamRun({id:'dreamB',kind:'fantasy'},[{...linkA,constant:false,sticky:3}],{},{linkA:{left:2}})),[])
  // 角色限定照舊：書限定了別的角色、夢裡也不帶；限定了對話的書在夢裡不帶
  assert.deepEqual(ids(dreamRun({id:'dreamA',kind:'campus'},all,{character:'other'})),[])
  assert.deepEqual(ids(dreamRun({id:'dreamA',kind:'campus'},all,{conversation:'room'})),[])
  // 夢的 id 綁定優先：同時有 dream 和 dreamKind 時只看 id
  assert.deepEqual(ids(dreamRun({id:'other',kind:'campus'},[{...lineA,dreamKind:'campus'}])),[])
  // 字數照樣算預算：超出預算的不帶
  assert.deepEqual(ids(dreamRun({id:'dreamA',kind:'campus'},[lineA],{},{},{})).length,1)
  assert.deepEqual(ids(select({budget:1,books:[{enabled:true,entries:[lineA]}]},{character:'speaker',dream:{id:'dreamA',kind:''},messages:[]})),[])
  // 不是字串的綁定欄位（舊資料、亂填）不算綁定
  assert.deepEqual(ids(select({books:[{enabled:true,entries:[{...plain,dream:7,dreamKind:null}]}]},{character:'speaker',messages:[]})),['plain'])
  console.log('✓ 夢境的世界線：綁到 A 線的條目不會出現在 B 線、主線聊天、群聊；種類綁定、分支、遞迴、持續輪數、角色與預算')
}

// 夢境問世界書的後端路由（index.app.js 的 POST /api/world-studio/dream）：抽出真的程式，用假的資料庫跑
{
  const {readFileSync}=await import('node:fs')
  const src=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8')
  const head='i.post("/api/world-studio/dream", '
  const at=src.indexOf(head)
  assert.ok(at>0,'找不到 /api/world-studio/dream 路由')
  const end=src.indexOf('\n  }),',at)
  const body=src.slice(at+head.length,end+4).replace('import("./os/world-engine.js")','import('+JSON.stringify(new URL('../../os/world-engine.js',import.meta.url).href)+')')
  const studio={revision:7,budget:2048,books:[
    {id:'b1',enabled:true,entries:[
      entry('lineA','',{constant:true,dream:'dreamA',content:'只屬於 A 線'}),
      entry('lineB','',{constant:true,dream:'dreamB',content:'只屬於 B 線'}),
      entry('campus','校園',{dreamKind:'campus',content:'校園夢的設定'}),
      entry('plain','',{constant:true,content:'主線的設定'}),
      entry('offA','',{constant:true,dream:'dreamA',enabled:false}),
      entry('gone','',{constant:true,dream:'dreamA',deleted:true})]},
    {id:'b2',enabled:true,character:'other',entries:[entry('otherA','',{constant:true,dream:'dreamA'})]},
    {id:'b3',enabled:true,conversation:'room',entries:[entry('roomA','',{constant:true,dream:'dreamA'})]},
    {id:'b4',enabled:false,entries:[entry('draftA','',{constant:true,dream:'dreamA'})]}]}
  const writes=[]
  const A={db:{get:(sql,k)=>k==='world.studio'?{value:JSON.stringify(studio)}:undefined,setSetting:(k)=>writes.push(k)}}
  const lines={dreamA:{cid:'speaker',kind:'campus'},dreamB:{cid:'speaker',kind:'fantasy'},none:{cid:'speaker',kind:''}}
  let epoch=1
  const library=src.slice(src.indexOf('function ywTurnLibrary('),src.indexOf('async function Ul('))
  const handler=new Function('A','ywDreamDB','ywSessionOwner','Go','ywFileEpoch','ywBurstCurrent','ywRoleRequest',
    library+'\nreturn ('+body+')')(A,()=>({binding:id=>lines[id]}),()=>'u1',()=>epoch,1,()=>true,()=>()=>true)
  const call=async q=>{let out;await handler({req:{json:async()=>q},json:(o,s)=>(out={o,s:s||200})});return out}
  const msgs=[{r:'u',t:'我們在校園'},{r:'a',t:'嗯'}]
  let r=await call({characterId:'speaker',dreamId:'dreamA',kind:'campus',messages:msgs,state:{}})
  assert.equal(r.s,200)
  assert.deepEqual(r.o.entries.map(x=>x.id).sort(),['campus','lineA'])
  assert.equal(r.o.bound,2)
  assert.ok(r.o.entries.every(x=>x.title&&x.content))
  r=await call({characterId:'speaker',dreamId:'dreamB',kind:'fantasy',messages:msgs,state:{}})
  assert.deepEqual(r.o.entries.map(x=>x.id),['lineB'])
  assert.ok(!JSON.stringify(r.o).includes('只屬於 A 線'))
  r=await call({characterId:'speaker',dreamId:'dreamA',kind:'campus',peek:true})
  assert.equal(r.o.bound,2)
  assert.deepEqual(r.o.entries,[])
  assert.deepEqual(r.o.titles.sort(),['campus','lineA'])
  for (const bad of [{characterId:'other'},{kind:'fantasy'},{dreamId:'missing'},{dreamId:'dreamB'}]) {
    for (const peek of [true,false]){
      const denied=await call({characterId:'speaker',dreamId:'dreamA',kind:'campus',peek,messages:msgs,...bad})
      assert.equal(denied.s,409)
      assert.doesNotMatch(JSON.stringify(denied.o),/只屬|校園|entries|titles/)
    }
  }
  const late=call({characterId:'speaker',dreamId:'dreamA',kind:'campus',messages:msgs})
  epoch++
  assert.equal((await late).s,409)
  const swap=call({characterId:'speaker',dreamId:'dreamA',kind:'campus',messages:msgs})
  // Same revision after restore, with different entries while the worker loads.
  await Promise.resolve()
  await Promise.resolve()
  studio.books[0].enabled=false
  assert.equal((await swap).s,409)
  studio.books[0].enabled=true
  lines.dreamA={cid:'other',kind:''}
  r=await call({characterId:'other',dreamId:'dreamA',kind:'',messages:msgs})
  assert.deepEqual(r.o.entries.map(x=>x.id).sort(),['lineA','otherA'])
  assert.equal((await call({characterId:'speaker'})).s,400)
  assert.equal((await call({dreamId:'dreamA'})).s,400)
  assert.equal((await call({characterId:'speaker',dreamId:'x'.repeat(81)})).s,400)
  r=await call({characterId:'speaker',dreamId:'none',kind:'',messages:msgs})
  assert.equal(r.o.bound,0)
  assert.deepEqual(r.o.entries,[])
  assert.deepEqual(writes,[])
  console.log('✓ 夢境問世界書的路由：只回這條線／這種世界的、角色與對話限定照舊、peek 只數、不寫任何設定')
}
