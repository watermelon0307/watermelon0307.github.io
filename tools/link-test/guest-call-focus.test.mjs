import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {runInNewContext} from 'node:vm'
import {sharedDialogue} from './shared.mjs'

const js=await readFile(new URL('../../os/link-dialogue.mjs',import.meta.url),'utf8')
const start=js.indexOf('function ywGuestScene('),end=js.indexOf('// BEGIN shared room dialogue',start)
assert(start>0&&end>start)
const {ywGuestScene:scene,ywLinkHistory:pick}=runInNewContext(
  js.slice(start,end)+await sharedDialogue()+'\n;({ywGuestScene,ywLinkHistory})',{},{timeout:1000})

const self='阿青',key='same-book'
const robot={id:11,text:'我剛讀完上集。',who:self,bot:true,me:true,member:'inviter',guest:key}
const person={id:12,text:'明天讀下一章。',who:'小文',member:'peer',me:false,bot:false}
const target={...person,id:13,reply:11,text:'你平常怎麼叫我？',member:'writer'}
const lines=[robot,person,target]
const cast=['禾老師','夏社長','阿文'].map((nick,i)=>({name:'小文',label:'小文'+(i||''),
  me:i===0,bot:false,tie:(i===2?'新同學':'搭檔')+'，叫「'+nick+'」'}))
const ctx={group:true,key,cast,authors:{12:1,13:2},replies:{13:11}}
const {ownLine,peerFor,cited,nickname,focus}=scene(lines,{},ctx,self)
assert(ownLine(robot))
assert.equal(cited(target),robot)
assert.equal(nickname(target),'阿文')
assert(!peerFor(robot))
for(const patch of [{me:false},{member:null},{bot:false},{guest:''},{guest:'old'},{who:'阿晴'}])
  assert(!ownLine({...robot,...patch}))
assert(!scene(lines,{},null,self).ownLine(robot))
assert(!scene(lines,{},{...ctx,cast:cast.slice(1)},self).ownLine(robot))
assert.match(focus(target),/接引用的話題/)
assert.doesNotMatch(focus(target,true),/接引用的話題|禾老師|夏社長/)

const ref={self,first:robot,peer:peerFor(target),nickname:nickname(target),text:target.text}
const opts={target,anchors:[target,target,undefined],crisis:false,quotedSelf:ref,
  same:x=>x.member===target.member,ours:x=>x.bot&&x.me,quote:cited,speech:x=>x.who+'：'+x.text}
for(const text of [target.text,'阿青，你怎麼稱呼我？','你一般怎么叫我？','What do you usually call me?','我們是什麼關係？']){
  const p=pick(lines,{...opts,quotedSelf:{...ref,text}})
  assert(p.nameOnly||p.bond)
  assert(!p.reask)
  assert.deepEqual([...p.used],[target])
  assert.deepEqual([...p.omitted],[robot,person])
  assert.equal(p.history.length,0)
}
for(const patch of [
  {crisis:true},{ahead:person},{anchors:[person]},{ours:()=>false},{ours:()=>true},
  {directName:ref},{quotedAsk:ref},{previousName:ref},{parallel:x=>x===robot},
  {quote:()=>undefined},{quote:()=>person},{quotedSelf:undefined},
  ...[{first:{...robot}},{first:person},{peer:null},{peer:{}},{nickname:''}].map(x=>({quotedSelf:{...ref,...x}}))
]){
  const p=pick(lines,{...opts,...patch})
  assert(!p.nameOnly&&!p.bond)
  assert(p.used.has(robot))
}
for(const text of ['那我呢？','阿澄，你怎麼叫我？','你怎麼叫我？明天幾點見？','我和他呢？',
  '「你怎麼叫我？」','你怎麼叫我？\n','你怎麼叫我？\u200b','你怎麼叫我？'+' '.repeat(120)+'誰帶你來的？',
  '你怎麼叫她？','這本書裡我們是什麼關係？',null]){
  const p=pick(lines,{...opts,quotedSelf:{...ref,text}})
  assert(!p.nameOnly&&!p.bond,String(text))
  assert(p.used.has(robot))
}
for(const window of [[person,target],[robot,target,person],[robot,person]])
  assert(!pick(window,opts).nameOnly)
console.log('✓ 引用本角色單問稱呼與關係只用當事人。遇到同名、舊卡、複合問題或危機保留原上下文。')
