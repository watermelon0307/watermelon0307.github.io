// 模擬多條規則共用來源與條件，時間僅作本機前後對照。
import assert from 'node:assert/strict'
import {select} from '../../os/world-engine.js'
const entries=Array.from({length:600},(_,i)=>({
  id:String(i),title:'詞條'+i,enabled:true,content:'內容'+i,scan:40,
  keys:'zone-'+i+'!,星港'+i+'!',exclude:'暴雨,封鎖',secondary:'signal',order:i
}))
const messages=Array.from({length:40},(_,i)=>({
  source:i%2?'角色':'使用者',text:'City 夜景 '.repeat(90)+(i===39?'SIGNAL Zone-401!':'')
}))
const data={books:[{enabled:true,entries}]},ctx={messages}
const samples=[]
for(let i=0;i<9;i++){
  const start=performance.now()
  const result=select(data,ctx)
  samples.push(performance.now()-start)
  assert.deepEqual(result.active.map(x=>x.id),['401'])
}
console.log('600 entries / 40 messages, 9 runs median ms',samples.sort((a,b)=>a-b)[4].toFixed(2))
entries[401].enabled=false
assert.equal(select(data,ctx).active.length,0)
entries[1].keys='Zone-401!'
assert.equal(select(data,ctx).active[0].id,'1')
messages[39].text='Signal Zone-401! 封鎖'
assert.equal(select(data,ctx).active.length,0)
