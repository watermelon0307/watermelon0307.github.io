// Keep both questions when the second line is a verified supplement.
// Never join adjacent turns on their display names or message wording.
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {sharedDialogue} from './shared.mjs'
const {ywLinkHistory:select,ywLinkTurn:turn}=runInNewContext(
  await sharedDialogue()+'\n;({ywLinkHistory,ywLinkTurn})',{},{timeout:1000})
const self='阿澄',nickname='阿文',who='小文'
const render=x=>x.who+'：'+x.body
for(const [question,second,place] of [
  ['阿澄，輪值在哪？','補充一下，你平常怎麼叫我？',true],
  ['阿澄，你平時都怎麼稱呼我？','還有，明天在哪集合？',true],
  ['@阿澄 What do you call me?', 'Where do we meet?',true],
  ['阿澄，怎么称呼我？','几点见？',false]
]){
  const first=Object.freeze({who,body:question,seat:2})
  const target=Object.freeze({who,body:second,seat:2})
  const note=Object.freeze({who,body:'星期六上午在南門。',seat:3})
  const opts={target,anchors:[first,first],crisis:false,previousName:{self,nickname,first,text:first.body},
    quote:()=>undefined,same:x=>x.seat===target.seat,ours:()=>false,speech:render,plain:x=>x.body}
  const rows=[note,first,target]
  for(const lead of [rows,[...Array.from({length:14},()=>({who,seat:1,body:'abc'.repeat(60)})),...rows]]){
    const {history,used,previousQuestion,nameOnly}=select(lead,opts)
    assert.equal(previousQuestion,first.body)
    assert(!nameOnly)
    assert(used.has(note)&&used.has(first)&&used.has(target))
    assert(history.includes(render(note)))
    assert(!history.includes(render(first))&&!history.includes(render(target)))
    const {pr,address}=turn({self,nickname,previousQuestion,history,mine:who,focus:'新同學',others:[],target:who,message:second})
    assert(address.asked && address.mixed)
    for(const text of [question,second,note.body])assert.equal(pr.split(text).length,2,text)
    assert.equal(pr.includes('問的是地點'),place)
  }
  for(const extra of [{previousName:undefined},{previousName:{...opts.previousName,nickname:''}},
    {crisis:true},{same:()=>false},{anchors:[first,note]},{ahead:note},
    {quote:x=>x===target?note:undefined},{quote:x=>x===first?note:undefined},
    {ours:x=>x===first},{plain:()=>undefined}]){
    const selected=select(rows,{...opts,...extra})
    assert(!selected.previousQuestion)
    assert(selected.history.includes(render(first)))
  }
  for(const other of [[first,note,target],[first,target,note],[target]]){
    assert(!select(other,opts).previousQuestion)
  }
  for(const text of ['我問小夏，你怎麼叫我？','週六一起去。','「你怎麼叫我？」','不要說我的暱稱。','你怎麼叫我？\n在哪？','x'.repeat(61)+'？']){
    const next=select(rows,{...opts,previousName:{...opts.previousName,text}})
    assert(!next.previousQuestion,text)
  }
}
console.log('✓ Same-seat invitation and supplement preserve both questions and never merge other people, quotations or crisis turns')
