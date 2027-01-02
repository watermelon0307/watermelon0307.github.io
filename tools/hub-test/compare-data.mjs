// Compare against a trusted local checkout without contacting any server.
// node --expose-gc tools/hub-test/compare-data.mjs ../warmth-before [rounds]
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {readLibrary} from '../roles/library.mjs'

assert.ok(process.argv[2],'Supply a trusted baseline directory')
const rounds=Number(process.argv[3]||0)
assert.ok(Number.isInteger(rounds)&&rounds>=0&&rounds<=50)
const require=createRequire(import.meta.url)
const before=require(resolve(process.argv[2],'os/hub-data.js'))
const current=require('../../os/hub-data.js')
const {cards}=readLibrary(readFileSync(new URL('../../index.app.js',import.meta.url)))
const official=cards.map(c=>({...c.data,...c}))
const community=cards.map(c=>({id:c.id,name:c.name,fan:c.fan,card:c}))
for(let i=0;i<65536;i+=256){
  const sample=String.fromCharCode(...Array.from({length:256},(_,j)=>i+j))
  assert.equal(current.norm(sample),before.norm(sample))
}
for(const [name,rows] of [['fromOfficial',official],['fromMine',cards],['fromCommunity',community]]){
  for(const item of rows) {
    const expected=before[name](item), actual=current[name](item)
    assert.deepEqual(actual,expected,name+' / '+item.id)
    assert.equal(current.guessMbti(actual),before.guessMbti(expected))
  }
  console.log(name,rows.length,'matched')
}
function measure(D,version,round){
  global.gc?.()
  const start=performance.now(),cpu=process.cpuUsage()
  const result=official.map(x=>D.fromOfficial(x))
  const elapsed=Math.round(performance.now()-start), cost=process.cpuUsage(cpu)
  console.log(JSON.stringify({version,round,elapsed,cpuMs:Math.round((cost.user+cost.system)/1000),
    cards:result.length,text:result.reduce((n,c)=>n+c.text.length,0)}))
}
const pair=[[before,'before'],[current,'current']]
for(let i=1;i<=rounds;i++){
  for(const [D,v] of pair) measure(D,v,i)
  pair.reverse()
}
