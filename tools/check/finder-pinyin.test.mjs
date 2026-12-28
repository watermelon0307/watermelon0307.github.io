import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compile,makeIndex} from '../../os/finder/pinyin.mjs'
const data=JSON.parse(readFileSync(new URL('../../os/finder/readings.json',import.meta.url),'utf8'))
const chars=makeIndex(data)
test('readings from the installed IME cover both scripts and ambiguous names',()=>{
  assert.ok(chars.size>=13000)
  for(const [name,term,rank] of [
    ['雨宮 澈','yugongche',4],['雨宫·澈','ygc',3],['雨宮 澈','gongche',2],
    ['雨宮・澈','yg',1],['花音','huayin',4],['長樂','changle',4],
    ['长乐','zhangyue',4],['呂布','lvbu',4],['八月','bayue',4],
    ['張天','hang',0],['雨A宮','yugong',0],['宮雨澈','ygc',0],['EN','en',0]
  ])assert.equal(compile(chars,term)(name),rank,name+' '+term)
  for(const bad of ['','z','*','shu#','z'.repeat(65)])assert.equal(compile(chars,bad),null)
  for(const bad of [{},{version:1,syllables:[]},{version:1,syllables:[['shi','invalid']]}])
    assert.throws(()=>makeIndex(bad))
})
test('sparse syllable offsets match exhaustive readings, without expanding long polyphonic names',()=>{
  const dict=makeIndex({version:1,syllables:[['a','甲乙'],['ab','甲丙'],['ba','乙丙'],['b','丙']]})
  const words=['甲','甲乙','甲甲乙丙丙','丙丙乙乙','乙丙甲','丙乙','丙']
  const all=arr=>arr.reduce((prefix,c)=>prefix.flatMap(p=>dict.get(c).sounds.map(v=>[...p,v])),[[]])
  const expect=(readings,q)=>{
    let r=0
    for(const parts of readings){
      if(parts.join('')===q)return 4
      for(let i=0;i<parts.length;i++)for(let j=i+1;j<=parts.length;j++){
        const slice=parts.slice(i,j)
        if(slice.join('')===q)r=Math.max(r,2)
        if(slice.map(s=>s[0]).join('')===q)r=Math.max(r,slice.length===parts.length?3:1)
      }
    }
    return r
  }
  for(let i=4;i<128;i++){
    const q=i.toString(2).slice(1).replaceAll('1','b').replaceAll('0','a'),match=compile(dict,q)
    for(const title of words)assert.equal(match(title),expect(all([...title]),q),title+' '+q)
  }
  assert.equal(compile(dict,'ab'.repeat(31)+'ba')('甲'.repeat(160)),0)
})
