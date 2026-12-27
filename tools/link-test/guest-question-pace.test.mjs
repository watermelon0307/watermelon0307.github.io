// The app's active-room projection is the only input. No server clock
// comparison with this phone, no model and no profile storage.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {test} from 'node:test'
const source=readFileSync(new URL('../../os/link.js',import.meta.url),'utf8')
const code=['directedPairs','seatFor','directReady','directSource','followTarget','questionPace','paceCopy','trackQuestion','questionUnconfirmed','questionFailed'].map(name=>{
  const fn=source.match(new RegExp('^  function '+name+'\\([^\\n]+\\{[\\s\\S]*?^  \\}','m'))
  assert(fn,name)
  return fn[0]
}).join('\n')
const S={me:{id:'author'}}
let lang='zh-Hant'
let generation=0,paints=0,hidden=false
const L={loginGuard(){ const id=generation; return ()=>id===generation },hidden:()=>hidden}
const api=runInNewContext(code+'\n;({directedPairs,questionPace,followTarget,paceCopy,trackQuestion,questionUnconfirmed,questionFailed})',
  {S,L,W:null,top:()=>({v:'chat'}),paintList:()=>paints++,TOPW:{WarmthI18n:{lang:()=>lang}}},{timeout:1000})
const setup=()=>{
  const seat={owner:'host',key:'same',name:'芽'},twin={...seat,owner:'other'}
  const q={kind:'text',id:1,sender:'author',room:'books',meta:{to_guest:{...seat}},
    at:'2026-12-01T17:00:00.079001+08:00',body:'下次去哪？'}
  const a={kind:'bot',id:3,sender:'host',room:'books',meta:{answered:1,key:'same',name:'芽'},
    at:'2026-12-01T09:00:02.079Z',body:' 茶屋🍵見！ '}
  const b={...a,id:2,sender:'other',body:'另一位也叫芽。'}
  const C={id:'books',msgs:[q,b,a],scope:{enabled:true,consent:true,guests:[seat,twin],epoch:'new'},
    mem:{host:{},other:{},author:{}},info:{kind:'group',me:{id:'author'},guests:[seat,twin]}}
  const select=row=>api.questionPace(C,row,api.directedPairs(C.id,C.msgs))
  return {C,q,a,b,select}
}

test('two directions use one checked pair, including emoji and explicit UTC offsets',()=>{
  const {C,q,a,b,select}=setup()
  for (const row of [q,a]){
    assert.deepEqual({...select(row)},{ms:2000,wpm:30})
    assert.equal(api.followTarget(C,row,api.directedPairs(C.id,C.msgs)).owner,'host')
  }
  assert.equal(select(b),undefined)
  assert.equal(select({...q}),undefined)
  q.at='2026-12-01T09:00:00.579Z'
  a.body='🌳'.repeat(10)
  assert.deepEqual({...select(q)},{ms:1500,wpm:80})
  q.at='2026-12-01T09:00:00.079Z'
  assert.deepEqual({...select(a)},{ms:2000,wpm:60})
  a.at='2026-12-01T09:00:00.080Z'
  assert.equal(select(a).ms,1)
})

test('no intervals for other authors, invalid grants, wrong room, superseded seats, edits or missing receipts',()=>{
  for(const change of [
    ({q})=>q.sender='peer', ({q})=>q.room='other', ({C})=>C.info.me.id='other',
    ({C})=>C.info.kind='direct', ({C})=>C.mem.host.blocked=true, ({C})=>delete C.mem.host,
    ({C})=>C.info.guests.splice(0,1), ({C})=>C.scope.guests=[], ({C})=>C.scope.consent=false,
    ({C})=>C.scope.enabled=false, ({C})=>C.scope.epoch=null, ({C})=>C.scope.unverified=true,
    ({C})=>C.refreshError=true, ({C})=>C.scope=null, ({C})=>C.msgs.reverse(),
    ({q})=>q.meta.to_guest.key='replaced', ({a})=>a.meta.key='replaced',
    ({a})=>a.meta.name='renamed', ({a})=>delete a.meta.answered, ({a})=>a.sender='other',
    ({a})=>a.body='  ', ({a})=>a.body=123, ({a})=>a.at='2026-12-01T09:00:02.079',
    ({q})=>q.at=0, ({q})=>q.at='2026-12-01T09:00:02.079Z', ({q})=>q.at='2026-12-02T09:00:00Z',
    ({a})=>a.at='2026-21-56T09:00:02Z',({a})=>a.at=null,
    ...['q','a'].flatMap(which=>['edited','recalled','pending'].map(field=>x=>x[which][field]=true))
  ]){
    const data=setup()
    change(data)
    for(const row of [data.q,data.a])assert.equal(data.select(row),undefined,String(change))
  }
})

test('only a confirmed send in this room and login can display the local note',()=>{
  const receipt={room:'books',id:1}
  for(const mode of ['none','answered','renewed','edited','recalled','blocked','epoch','disabled','other','changed','hidden','unverified','outside']){
    paints=0
    const {C,q,a}=setup()
    if(mode!=='answered')C.msgs=[q]
    api.trackQuestion(C,q)
    if(mode==='renewed')generation++
    if(mode==='edited')q.edited='2026-12-02'
    if(mode==='recalled')q.recalled=true
    if(mode==='blocked')C.mem.host.blocked=true
    if(mode==='epoch')C.scope.epoch='next'
    if(mode==='disabled')C.scope.consent=false
    if(mode==='other')q.sender='other'
    if(mode==='changed')C.info.guests=[]
    if(mode==='unverified')C.scope.unverified=true
    hidden=mode==='hidden'
    for(let i=0;i<2;i++)api.questionFailed(C,mode==='outside'?{...receipt,room:'elsewhere'}:receipt)
    const pair=api.directedPairs(C.id,C.msgs).get(q.id)
    assert.equal(api.questionUnconfirmed(C,q,pair),mode==='none',mode)
    assert.equal(paints,mode==='none'?1:0,mode)
    hidden=false
    if(mode==='none'){
      assert.equal(api.questionUnconfirmed(C,q,a),false)
      assert.equal(C.askedHere.size,0)
      api.questionFailed(C,receipt)
      assert.equal(paints,1)
    }
  }
})

test('do not retain text, old questions, pending sends or another member’s receipts',()=>{
  const {C,q}=setup()
  for(let id=1;id<=40;id++)api.trackQuestion(C,{...q,id})
  assert.equal(C.askedHere.size,32)
  assert.equal(C.askedHere.has(1),false)
  for(const change of [{sender:'other'},{kind:'bot'},{pending:true},{edited:'changed'},{recalled:true},{meta:{}},{room:'different'}])
    api.trackQuestion(C,{...q,...change})
  assert.equal(C.askedHere.has(1),false)
  assert(!JSON.stringify([...C.askedHere]).includes(q.body))
})

test('pace labels use the same five locales as the character’s speed settings',()=>{
  const names=new Set()
  for(lang of ['zh-Hant','zh-Hans','ja','ko','en']){
    const view=api.paceCopy()
    for(const key of ['replyTime','interval','estimate','between','unavailable','unconfirmed','unit','ms','sec'])
      assert(view[key]?.trim(),lang+' '+key)
    names.add(view.replyTime)
  }
  assert.equal(names.size,5)
  lang='unknown'
  assert.equal(api.paceCopy().replyTime,'這次回覆用時')
})
