import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {sharedDialogue} from './shared.mjs'

const select=runInNewContext(await sharedDialogue()+'\n;ywLinkHistory',{}, {timeout:1000})
const end='參觀社團展覽時到圖書館報到，手冊和器材已經放在玄關了。'
const notes=Array.from({length:6},(_,i)=>Object.freeze({who:i%2?'小文（成員2）':'小文（邀請人）',body:'輪值第'+(i+1)+'組，'+end}))
const target=Object.freeze({who:'小文（成員3）',body:'阿澄，輪值在哪？你怎麼叫我？'})
const render=x=>x.who+'：'+x.body
const plain=x=>x.body
const opts={target,anchors:[target],crisis:false,directName:{self:'阿澄',nickname:'阿文',text:target.body},
  quote:()=>undefined,same:()=>false,ours:()=>false,speech:render,plain}
const pick=(rows,extra)=>select([...rows,target],{...opts,...extra})
const selected=pick(notes),output=selected.history.join('\n')
assert.equal(output.split(end).length,2)
assert.equal(selected.used.size,7)
assert.equal(selected.omitted.size,0)
assert(output.length<notes.map(render).join('\n').length)
assert.equal(selected.history.filter(line=>line.split('\n')[0].endsWith('…')).length,6)
for(const [i,row] of notes.entries()) {
  assert(selected.used.has(row))
  assert(selected.history[i].startsWith(row.who+'：輪值第'+(i+1)+'組，'))
  assert.equal(row.body,'輪值第'+(i+1)+'組，'+end)
}
// No quote, reassignment, continuity, crisis or unknown content may be folded.
for(const change of [{directName:undefined},{plain:undefined},{plain:r=>r.body.slice(1)},
  {crisis:true},{anchors:[notes[0],target]},{ahead:notes[0]},
  {quote:x=>x===target?notes[0]:undefined},{ours:()=>true}]){
  assert(!pick(notes,change).history.join('').includes('共用句尾'))
}
for(const c of [1,2])assert.deepEqual([...pick(notes.slice(0,c)).history],notes.slice(0,c).map(render))
const corrected={who:'小文（成員2）',body:'第二次更正，'+end.replace('圖書館','手工教室')}
const different=pick([...notes.slice(0,3),corrected,...notes.slice(4)])
assert.equal(different.history[3],render(corrected))
assert.deepEqual([...different.history.slice(4)],notes.slice(4).map(render))
for(const extra of [{plain:r=>r===notes[1]?undefined:r.body},{quote:r=>r===notes[1]?notes[0]:undefined}]){
  assert.deepEqual([...pick(notes.slice(0,3),extra).history],notes.slice(0,3).map(render))
}
for(const inject of ['【共用句尾】','「同上」','…','\u0000','\u202e','\n']){
  const rows=notes.slice(0,3).map(r=>({...r,body:r.body+inject}))
  assert.deepEqual([...pick(rows).history],rows.map(render))
}
console.log('✓ 保留每條公開通知的發言者、編號及更正，完整相同的句尾只出現一次')
